/**
 * Renova Seal adapter (Stellar Testnet certification).
 *
 * Only technical values are accepted: organization UUID, SHA-256 hash and an
 * ISO timestamp. Any extra property (names, emails, IDs, photos...) is rejected
 * so no personal data can leak into the seal transaction or its memo hash.
 */

import type { IssueSealInput, SealService } from '../../domain/adapters';
import type { SealStatus } from '../../domain/types';
import { getStellarConfig, isStellarTxHash, stellarExplorerTxUrl, type StellarNetwork } from './config';
import { assertSha256Hex, sha256Hex } from './hash';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLAIN_SHA256_PATTERN = /^[0-9a-f]{64}$/i;
const ALLOWED_INPUT_KEYS = new Set(['organizationId', 'technicalHash', 'completedAt']);

export type SealIssueResult = SealStatus & {
  isSimulated: boolean;
  explorerUrl?: string;
  persisted?: boolean;
};

export interface SealTxPayload {
  organizationId: string;
  technicalHash: string;
  completedAt: string;
  /** SHA-256 intended as the Stellar memo hash. */
  memoHash: string;
}

/** Optional signer/submitter port for real on-chain issuance. */
export interface SealTxSubmitter {
  submitSealTransaction(payload: SealTxPayload): Promise<{ txHash: string }>;
}

/** Row persistence port; `SupabaseDataRepository` satisfies it structurally. */
export interface SealPersistence {
  getSeal(organizationId: string): Promise<SealStatus | null>;
  issueRenovaSeal(organizationId: string, txHash: string): Promise<SealStatus>;
}

export interface StellarSealServiceOptions {
  demoMode?: boolean;
  network?: StellarNetwork;
  persistence?: SealPersistence;
  submitter?: SealTxSubmitter;
}

export class SealValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SealValidationError';
  }
}

export class SealSubmissionUnavailableError extends Error {
  constructor(message = 'Real seal issuance requires an injected SealTxSubmitter.') {
    super(message);
    this.name = 'SealSubmissionUnavailableError';
  }
}

function assertTechnicalSealInput(input: IssueSealInput): void {
  if (!input || typeof input !== 'object') {
    throw new SealValidationError('Seal input is required.');
  }
  const extraKeys = Object.keys(input as unknown as Record<string, unknown>).filter(
    (key) => !ALLOWED_INPUT_KEYS.has(key),
  );
  if (extraKeys.length > 0) {
    throw new SealValidationError(
      `Seal input must be technical only; remove personal fields: ${extraKeys.join(', ')}.`,
    );
  }
  if (!UUID_PATTERN.test(input.organizationId)) {
    throw new SealValidationError('seal.organizationId must be a valid UUID.');
  }
  try {
    assertSha256Hex(input.technicalHash, 'seal.technicalHash');
    if (
      input.technicalHash.startsWith('0x') ||
      input.technicalHash.startsWith('0X') ||
      !PLAIN_SHA256_PATTERN.test(input.technicalHash)
    ) {
      throw new Error('seal.technicalHash must be a 64-char SHA-256 hex without 0x prefix.');
    }
  } catch (error) {
    throw new SealValidationError(error instanceof Error ? error.message : 'Invalid seal technical hash.');
  }
  if (!Number.isFinite(Date.parse(input.completedAt))) {
    throw new SealValidationError('seal.completedAt must be an ISO date.');
  }
}

/**
 * Deterministic technical memo hash (SHA-256 hex) derived only from public IDs,
 * the technical record hash and its timestamp.
 */
export async function buildSealMemo(input: IssueSealInput): Promise<string> {
  assertTechnicalSealInput(input);
  const memo = await sha256Hex(
    `renova-seal:v1:${input.organizationId}:${input.technicalHash}:${input.completedAt}`,
  );
  return memo.replace(/^0x/i, '').toLowerCase();
}

/** Explorer link only for real Stellar transaction hashes. */
export function sealExplorerUrl(
  txHash: string,
  network: StellarNetwork = getStellarConfig().network,
): string | undefined {
  return isStellarTxHash(txHash) ? stellarExplorerTxUrl(txHash, network) : undefined;
}

export class StellarSealService implements SealService {
  private readonly demoMode: boolean;
  private readonly network: StellarNetwork;
  private readonly persistence?: SealPersistence;
  private readonly submitter?: SealTxSubmitter;

  constructor(options: StellarSealServiceOptions = {}) {
    const config = getStellarConfig();
    this.demoMode = options.demoMode ?? config.demoMode;
    this.network = options.network ?? config.network;
    this.persistence = options.persistence;
    this.submitter = options.submitter;
  }

  async getSeal(organizationId: string): Promise<SealStatus | null> {
    if (!this.persistence) {
      return null;
    }
    return this.persistence.getSeal(organizationId);
  }

  async issueSeal(input: IssueSealInput): Promise<SealIssueResult> {
    if (!this.demoMode && this.submitter) {
      const memoHash = await buildSealMemo(input);
      const { txHash } = await this.submitter.submitSealTransaction({
        organizationId: input.organizationId,
        technicalHash: input.technicalHash,
        completedAt: input.completedAt,
        memoHash,
      });
      if (!isStellarTxHash(txHash)) {
        throw new SealValidationError('Seal transaction submitter returned an invalid Stellar tx hash.');
      }

      let status: SealStatus = { state: 'ISSUED', issuedAt: input.completedAt, txHash };
      let persisted = false;
      if (this.persistence) {
        try {
          status = await this.persistence.issueRenovaSeal(input.organizationId, txHash);
          persisted = true;
        } catch (error) {
          throw new SealSubmissionUnavailableError(
            `El sello se emitió en Stellar Testnet (${txHash}), pero no se pudo guardar en Supabase: ${
              error instanceof Error ? error.message : 'error desconocido'
            }`,
          );
        }
      }
      return {
        ...status,
        isSimulated: false,
        explorerUrl: stellarExplorerTxUrl(txHash, this.network),
        persisted,
      };
    }

    if (!this.demoMode) {
      throw new SealSubmissionUnavailableError(
        'Demo mode is disabled and no SealTxSubmitter is injected; cannot submit the seal transaction.',
      );
    }

    const memoHash = await buildSealMemo(input);
    const demoHash = `DEMO-SEAL-${memoHash.slice(0, 24).toUpperCase()}`;
    let status: SealStatus = { state: 'ISSUED', issuedAt: input.completedAt, txHash: demoHash };
    let persisted = false;
    if (this.persistence) {
      try {
        status = await this.persistence.issueRenovaSeal(input.organizationId, demoHash);
        persisted = true;
      } catch {
        persisted = false;
      }
    }
    return { ...status, isSimulated: true, persisted };
  }
}

export function createSealService(options?: StellarSealServiceOptions): StellarSealService {
  return new StellarSealService(options);
}
