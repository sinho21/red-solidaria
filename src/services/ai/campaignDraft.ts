/**
 * AI campaign drafting assistant.
 *
 * Given a public title and a COP goal, proposes a one-line summary and exactly
 * three milestones. The demo split mirrors the seed case (50% / 25% / 25%) and
 * always sums the goal exactly; USDC equivalents come from the domain currency
 * helpers so the UI never shows a mismatched conversion.
 *
 * Real calls reuse `VITE_AI_REVIEW_ENDPOINT` with `task: 'campaign-draft'`;
 * missing endpoint, demo mode or a failed request fall back to the deterministic
 * proposal with `isSimulated: true`.
 */

import { copToUsdc } from '../../domain/currency';
import {
  defaultAiFetch,
  getAiEndpoint,
  isAiDemoMode,
  isHttpUrl,
  isRecord,
  postAiJson,
  toFiniteNumber,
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

const ALLOWED_INPUT_KEYS = ['title', 'goalCop', 'focus', 'location', 'organizationId'] as const;
const MILESTONE_COUNT = 3;
const GOAL_SPLIT = [0.5, 0.25, 0.25] as const;
const MAX_TITLE_LENGTH = 120;
const MAX_DELIVERABLE_LENGTH = 160;
const DEFAULT_TIMEOUT_MS = 15_000;

export class CampaignDraftError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CampaignDraftError';
  }
}

export interface CampaignDraftInput {
  /** Public campaign title. Keep it free of names or contact details. */
  title: string;
  /** Fundraising goal in COP. Split into three positive milestones. */
  goalCop: number;
  /** Optional public focus, e.g. "danza y reciclaje". */
  focus?: string;
  /** Optional public location, e.g. "Atlántico, Colombia". */
  location?: string;
  /** Optional organization UUID (technical reference only). */
  organizationId?: string;
}

export interface CampaignDraftMilestone {
  order: number;
  title: string;
  deliverable: string;
  amountCop: number;
  amountUsdc: number;
}

export interface CampaignDraft {
  summary: string;
  milestones: CampaignDraftMilestone[];
  isSimulated: boolean;
  source: AiSource;
  generatedAt: string;
  /** Count of emails/phones/documents redacted before the call. */
  redactions: number;
  fallbackReason?: string;
}

export interface CampaignDraftService {
  draftCampaign(input: CampaignDraftInput): Promise<CampaignDraft>;
}

export interface CampaignDraftOptions {
  endpoint?: string | null;
  demoMode?: boolean;
  fetchImpl?: AiFetch;
  timeoutMs?: number;
  now?: () => Date;
}

const MILESTONE_BLUEPRINT: ReadonlyArray<{ title: string; deliverable: string }> = [
  {
    title: 'Hito 1 — Preparación',
    deliverable: 'Compra de insumos y adecuación del espacio para iniciar el proyecto.',
  },
  {
    title: 'Hito 2 — Ejecución',
    deliverable: 'Actividades centrales con la comunidad y registro de evidencias del avance.',
  },
  {
    title: 'Hito 3 — Cierre',
    deliverable: 'Informe de resultados, devolución a la comunidad y rendición de cuentas.',
  },
];

/** Splits a COP goal into the seed distribution, keeping the exact total. */
export function splitGoalCop(goalCop: number): number[] {
  const total = Math.max(Math.round(goalCop), 0);
  const first = Math.round(total * GOAL_SPLIT[0]);
  const second = Math.round(total * GOAL_SPLIT[1]);
  const third = total - first - second;
  return [first, second, third];
}

function normalizeAmounts(amounts: number[], goalCop: number): number[] {
  const total = amounts.reduce((sum, value) => sum + value, 0);
  if (!Number.isFinite(total) || total <= 0) {
    return splitGoalCop(goalCop);
  }
  const scaled = amounts.map((value) => Math.round((value / total) * goalCop));
  const drift = goalCop - scaled.reduce((sum, value) => sum + value, 0);
  scaled[scaled.length - 1] = (scaled[scaled.length - 1] ?? 0) + drift;
  if (scaled.some((value) => value < 1)) {
    return splitGoalCop(goalCop);
  }
  return scaled;
}

function readAmountCop(value: unknown): number | null {
  if (!isRecord(value)) {
    return null;
  }
  for (const key of ['amountCop', 'amount_cop', 'montoCop', 'amount', 'budgetCop']) {
    const amount = toFiniteNumber(value[key]);
    if (amount !== null && amount > 0) {
      return amount;
    }
  }
  return null;
}

function readText(value: unknown, keys: readonly string[], maxLength: number): string | null {
  if (!isRecord(value)) {
    return null;
  }
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === 'string') {
      const cleaned = oneLine(candidate, maxLength);
      if (cleaned.length > 0) {
        return cleaned;
      }
    }
  }
  return null;
}

function buildMilestones(goalCop: number, raw: unknown[]): CampaignDraftMilestone[] {
  const patches = raw.slice(0, MILESTONE_COUNT);
  const providedAmounts = patches.map((patch) => readAmountCop(patch));
  const amounts = providedAmounts.every((value): value is number => value !== null)
    ? normalizeAmounts(providedAmounts, goalCop)
    : splitGoalCop(goalCop);

  return MILESTONE_BLUEPRINT.map((blueprint, index) => {
    const patch = patches[index];
    const amountCop = amounts[index] ?? 0;
    return {
      order: index + 1,
      title: readText(patch, ['title', 'name', 'titulo'], MAX_TITLE_LENGTH) ?? blueprint.title,
      deliverable:
        readText(patch, ['deliverable', 'description', 'entregable'], MAX_DELIVERABLE_LENGTH)
        ?? blueprint.deliverable,
      amountCop,
      amountUsdc: copToUsdc(amountCop),
    };
  });
}

function buildDemoSummary(title: string, focus: string | null): string {
  const subject = focus ?? 'fortalecimiento comunitario';
  return oneLine(`${title}: ${subject} en 3 hitos con evidencia verificable por hito.`);
}

function pickMilestones(record: Record<string, unknown> | null): unknown[] {
  if (!record) {
    return [];
  }
  for (const key of ['milestones', 'hitos', 'items']) {
    const value = record[key];
    if (Array.isArray(value)) {
      return value;
    }
  }
  return [];
}

function validateInput(input: CampaignDraftInput): void {
  if (input == null || typeof input !== 'object') {
    throw new CampaignDraftError('Campaign draft input is required.');
  }
  const record = input as unknown as Record<string, unknown>;
  assertNoPersonalDataKeys(record, 'campaign draft input');
  assertAllowedKeys(record, ALLOWED_INPUT_KEYS, 'campaign draft input');

  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (title.length < 3) {
    throw new CampaignDraftError('campaign draft requires a title of at least 3 characters.');
  }
  if (title.length > MAX_TITLE_LENGTH) {
    throw new CampaignDraftError(
      `campaign draft title must have at most ${MAX_TITLE_LENGTH} characters.`,
    );
  }

  if (
    typeof input.goalCop !== 'number'
    || !Number.isFinite(input.goalCop)
    || input.goalCop < MILESTONE_COUNT
  ) {
    throw new CampaignDraftError(
      `campaign draft goalCop must be a number of at least ${MILESTONE_COUNT} COP.`,
    );
  }

  for (const key of ['focus', 'location'] as const) {
    const value = input[key];
    if (value !== undefined && typeof value !== 'string') {
      throw new CampaignDraftError(`${key} must be a string when provided.`);
    }
  }

  if (input.organizationId !== undefined) {
    if (
      typeof input.organizationId !== 'string'
      || input.organizationId.trim().length === 0
    ) {
      throw new CampaignDraftError('organizationId must be a non-empty string when provided.');
    }
  }
}

export class HttpCampaignDraftService implements CampaignDraftService {
  private readonly endpoint: string | null;
  private readonly demoMode: boolean;
  private readonly fetchImpl: AiFetch;
  private readonly timeoutMs: number;
  private readonly now: () => Date;

  constructor(options: CampaignDraftOptions = {}) {
    this.endpoint = options.endpoint === undefined ? getAiEndpoint() : options.endpoint;
    this.demoMode = options.demoMode ?? isAiDemoMode();
    this.fetchImpl = options.fetchImpl ?? defaultAiFetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.now = options.now ?? (() => new Date());
  }

  async draftCampaign(input: CampaignDraftInput): Promise<CampaignDraft> {
    validateInput(input);

    const goalCop = Math.round(input.goalCop);
    const sanitizedTitle = sanitizeAiText(input.title.trim());
    const sanitizedFocus = sanitizeAiText(input.focus?.trim() ?? '');
    const sanitizedLocation = sanitizeAiText(input.location?.trim() ?? '');
    const redactions =
      sanitizedTitle.redactions + sanitizedFocus.redactions + sanitizedLocation.redactions;

    const focus = sanitizedFocus.text.trim() || null;
    const endpoint = this.endpoint && isHttpUrl(this.endpoint) ? this.endpoint : null;

    if (this.demoMode || !endpoint) {
      return this.simulate(sanitizedTitle.text, focus, goalCop, redactions, {
        reason: this.demoMode ? 'Demo mode is enabled.' : 'VITE_AI_REVIEW_ENDPOINT is not configured.',
      });
    }

    try {
      const response = await postAiJson(
        this.fetchImpl,
        endpoint,
        {
          task: 'campaign-draft',
          title: sanitizedTitle.text,
          goalCop,
          focus,
          location: sanitizedLocation.text.trim() || null,
          organizationId: input.organizationId?.trim() ?? null,
          milestonesRequested: MILESTONE_COUNT,
        },
        this.timeoutMs,
      );
      if (!response.ok) {
        throw new CampaignDraftError(
          `AI campaign draft endpoint failed with status ${response.status}.`,
        );
      }

      const record = unwrapJsonRecord(response.body);
      const summary = record
        ? readText(record, ['summary', 'resumen', 'message'], MAX_DELIVERABLE_LENGTH)
        : null;
      if (!summary) {
        throw new CampaignDraftError('AI campaign draft endpoint did not return a summary.');
      }

      return {
        summary,
        milestones: buildMilestones(goalCop, pickMilestones(record)),
        isSimulated: false,
        source: 'remote',
        generatedAt: this.now().toISOString(),
        redactions,
      };
    } catch (error) {
      if (error instanceof AiPrivacyError) {
        throw error;
      }
      return this.simulate(sanitizedTitle.text, focus, goalCop, redactions, {
        reason: error instanceof Error ? error.message : 'AI campaign draft request failed.',
      });
    }
  }

  private simulate(
    title: string,
    focus: string | null,
    goalCop: number,
    redactions: number,
    options: { reason: string },
  ): CampaignDraft {
    return {
      summary: buildDemoSummary(title, focus),
      milestones: buildMilestones(goalCop, []),
      isSimulated: true,
      source: 'simulated',
      generatedAt: this.now().toISOString(),
      redactions,
      fallbackReason: options.reason,
    };
  }
}

export function createCampaignDraftService(
  options?: CampaignDraftOptions,
): HttpCampaignDraftService {
  return new HttpCampaignDraftService(options);
}
