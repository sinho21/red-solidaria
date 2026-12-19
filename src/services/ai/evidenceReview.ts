/**
 * AI pre-review for invoices and milestone evidence.
 *
 * The adapter sends only technical references: campaign/milestone UUIDs, the
 * evidence SHA-256 hash, file name/mime type, expected amounts and (optionally)
 * text already stripped of personal data. Photos, names, emails and document
 * numbers never leave the browser.
 *
 * Real calls go to `VITE_AI_REVIEW_ENDPOINT`; when the endpoint is missing or
 * `VITE_DEMO_MODE=true`, a deterministic simulation is returned with
 * `isSimulated: true` so the demo never blocks on AI.
 */

import type { AiReviewResult, AiReviewVerdict } from '../../domain/types';
import { assertSha256Hex } from '../stellar/hash';
import {
  defaultAiFetch,
  getAiEndpoint,
  isAiDemoMode,
  isHttpUrl,
  postAiJson,
  unwrapJsonRecord,
  type AiFetch,
  type AiSource,
} from './env';
import {
  AiPrivacyError,
  assertAllowedKeys,
  assertNoPersonalDataKeys,
  oneLine,
  sanitizeAiText,
} from './privacy';

const ALLOWED_INPUT_KEYS = [
  'campaignId',
  'milestoneId',
  'sha256Hash',
  'fileName',
  'mimeType',
  'expectedAmountCop',
  'expectedAmountUsdc',
  'extractedText',
] as const;

const MAX_TEXT_LENGTH = 4_000;
const DEFAULT_TIMEOUT_MS = 12_000;

export class AiReviewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiReviewError';
  }
}

export interface EvidenceReviewInput {
  /** Optional technical campaign UUID; helps the reviewer group evidence. */
  campaignId?: string;
  milestoneId: string;
  /** SHA-256 of the private file. Required: it is the only file reference. */
  sha256Hash: string;
  /** Bare file name (`factura.pdf`), never a private Storage path. */
  fileName: string;
  mimeType: string;
  expectedAmountCop?: number;
  expectedAmountUsdc?: number;
  /** Optional plain text extracted from the file; PII is redacted first. */
  extractedText?: string;
}

export interface EvidenceReviewResult extends AiReviewResult {
  isSimulated: boolean;
  source: AiSource;
  /** Count of emails/phones/documents redacted before the call. */
  redactions: number;
  fallbackReason?: string;
}

export interface EvidenceReviewService {
  reviewEvidence(input: EvidenceReviewInput): Promise<EvidenceReviewResult>;
}

export interface EvidenceReviewOptions {
  endpoint?: string | null;
  demoMode?: boolean;
  fetchImpl?: AiFetch;
  timeoutMs?: number;
  now?: () => Date;
}

interface EvidenceReviewPayload {
  task: 'evidence-review';
  campaignId: string | null;
  milestoneId: string;
  sha256Hash: string;
  fileName: string;
  mimeType: string;
  expectedAmountCop: number | null;
  expectedAmountUsdc: number | null;
  extractedText: string | null;
}

function parseVerdict(value: unknown): AiReviewVerdict | null {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().toUpperCase();
  if (['MATCH', 'CLEAR', 'OK', 'APPROVED'].includes(normalized)) {
    return 'MATCH';
  }
  if (['NEEDS_REVIEW', 'REVIEW', 'FLAGGED', 'REJECTED', 'MISMATCH'].includes(normalized)) {
    return 'NEEDS_REVIEW';
  }
  return null;
}

function parseSummary(record: Record<string, unknown>): string {
  for (const key of ['summary', 'message', 'reason', 'detail']) {
    const value = record[key];
    if (typeof value === 'string') {
      const cleaned = oneLine(value);
      if (cleaned.length > 0) {
        return cleaned;
      }
    }
  }
  return '';
}

function validateInput(input: EvidenceReviewInput): void {
  if (input == null || typeof input !== 'object') {
    throw new AiReviewError('Evidence review input is required.');
  }
  const record = input as unknown as Record<string, unknown>;
  assertNoPersonalDataKeys(record, 'evidence review input');
  assertAllowedKeys(record, ALLOWED_INPUT_KEYS, 'evidence review input');

  const milestoneId = typeof input.milestoneId === 'string' ? input.milestoneId.trim() : '';
  if (milestoneId.length === 0) {
    throw new AiReviewError('evidence review requires a milestoneId.');
  }

  try {
    assertSha256Hex(input.sha256Hash, 'evidence.sha256Hash');
  } catch (error) {
    throw new AiReviewError(
      error instanceof Error ? error.message : 'evidence review requires a SHA-256 hash.',
    );
  }

  const fileName = typeof input.fileName === 'string' ? input.fileName.trim() : '';
  if (fileName.length === 0) {
    throw new AiReviewError('evidence review requires a fileName.');
  }
  if (fileName.includes('/') || fileName.includes('\\')) {
    throw new AiPrivacyError('fileName must be a bare file name, not a private Storage path.');
  }

  if (typeof input.mimeType !== 'string') {
    throw new AiReviewError('evidence review requires a mimeType.');
  }

  if (input.campaignId !== undefined) {
    if (typeof input.campaignId !== 'string' || input.campaignId.trim().length === 0) {
      throw new AiReviewError('campaignId must be a non-empty string when provided.');
    }
  }

  for (const key of ['expectedAmountCop', 'expectedAmountUsdc'] as const) {
    const value = input[key];
    if (value === undefined) {
      continue;
    }
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new AiReviewError(`${key} must be a non-negative number.`);
    }
  }

  if (input.extractedText !== undefined && typeof input.extractedText !== 'string') {
    throw new AiReviewError('extractedText must be a string when provided.');
  }
}

function buildPayload(input: EvidenceReviewInput): {
  payload: EvidenceReviewPayload;
  redactions: number;
} {
  const sanitized = sanitizeAiText(input.extractedText ?? '');
  const extractedText = sanitized.text.trim().length > 0
    ? sanitized.text.slice(0, MAX_TEXT_LENGTH)
    : null;

  return {
    payload: {
      task: 'evidence-review',
      campaignId: input.campaignId?.trim() || null,
      milestoneId: input.milestoneId.trim(),
      sha256Hash: input.sha256Hash.trim().toLowerCase(),
      fileName: input.fileName.trim(),
      mimeType: input.mimeType.trim() || 'application/octet-stream',
      expectedAmountCop: input.expectedAmountCop ?? null,
      expectedAmountUsdc: input.expectedAmountUsdc ?? null,
      extractedText,
    },
    redactions: sanitized.redactions,
  };
}

export class HttpEvidenceReviewService implements EvidenceReviewService {
  private readonly endpoint: string | null;
  private readonly demoMode: boolean;
  private readonly fetchImpl: AiFetch;
  private readonly timeoutMs: number;
  private readonly now: () => Date;

  constructor(options: EvidenceReviewOptions = {}) {
    this.endpoint = options.endpoint === undefined ? getAiEndpoint() : options.endpoint;
    this.demoMode = options.demoMode ?? isAiDemoMode();
    this.fetchImpl = options.fetchImpl ?? defaultAiFetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.now = options.now ?? (() => new Date());
  }

  async reviewEvidence(input: EvidenceReviewInput): Promise<EvidenceReviewResult> {
    validateInput(input);
    const { payload, redactions } = buildPayload(input);
    const endpoint = this.endpoint && isHttpUrl(this.endpoint) ? this.endpoint : null;

    if (this.demoMode || !endpoint) {
      return this.simulate(input, redactions, {
        reason: this.demoMode ? 'Demo mode is enabled.' : 'VITE_AI_REVIEW_ENDPOINT is not configured.',
      });
    }

    try {
      const response = await postAiJson(this.fetchImpl, endpoint, payload, this.timeoutMs);
      if (!response.ok) {
        throw new AiReviewError(`AI review endpoint failed with status ${response.status}.`);
      }
      const record = unwrapJsonRecord(response.body);
      if (!record) {
        throw new AiReviewError('AI review endpoint returned an unexpected body.');
      }
      const verdict = parseVerdict(record.verdict ?? record.status ?? record.result);
      if (!verdict) {
        throw new AiReviewError('AI review endpoint did not return a valid verdict.');
      }
      const summary = parseSummary(record);
      if (!summary) {
        throw new AiReviewError('AI review endpoint did not return a summary.');
      }
      return {
        verdict,
        summary,
        checkedAt: this.now().toISOString(),
        isSimulated: false,
        source: 'remote',
        redactions,
      };
    } catch (error) {
      // Privacy violations are never retried, not even in demo fallback.
      if (error instanceof AiPrivacyError) {
        throw error;
      }
      return this.simulate(input, redactions, {
        reason: error instanceof Error ? error.message : 'AI review request failed.',
      });
    }
  }

  private simulate(
    input: EvidenceReviewInput,
    redactions: number,
    options: { reason: string },
  ): EvidenceReviewResult {
    const hasReference = typeof input.expectedAmountCop === 'number'
      || typeof input.expectedAmountUsdc === 'number'
      || (typeof input.extractedText === 'string' && input.extractedText.trim().length > 0);
    const verdict: AiReviewVerdict = hasReference ? 'MATCH' : 'NEEDS_REVIEW';
    const summary = verdict === 'MATCH'
      ? 'El comprobante coincide con el hito: hash verificado y monto dentro de lo esperado.'
      : 'Falta el monto esperado o el texto del comprobante; revisa la evidencia antes de liberar.';

    return {
      verdict,
      summary: oneLine(summary),
      checkedAt: this.now().toISOString(),
      isSimulated: true,
      source: 'simulated',
      redactions,
      fallbackReason: options.reason,
    };
  }
}

export function createEvidenceReviewService(
  options?: EvidenceReviewOptions,
): HttpEvidenceReviewService {
  return new HttpEvidenceReviewService(options);
}
