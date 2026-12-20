/**
 * Trustless Work escrow adapter (USDC on Stellar Testnet).
 *
 * On-chain payloads only carry technical values: campaign/milestone UUIDs,
 * amounts and the evidence `sha256_hash`. When demo mode is on or the Trustless
 * Work API key is missing, every result is an explicit simulation
 * (`isSimulated: true`) that never touches the network.
 */

import type {
  CreateEscrowInput,
  EscrowHandle,
  EscrowService,
  EscrowSnapshot,
  ReleaseMilestoneInput,
  ReleaseMilestoneResult,
} from '../../domain/adapters';
import {
  getStellarConfig,
  getTrustlessWorkBaseUrl,
  readEnvString,
  type StellarNetwork,
} from './config';
import { assertSha256Hex } from './hash';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null;
}

function toNumber(value: unknown, fallback = 0): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function roundAmount(value: number): number {
  return Math.round(value * 1e7) / 1e7;
}

export type EscrowHandleResult = EscrowHandle & { isSimulated: boolean };
export type ReleaseMilestoneOutcome = ReleaseMilestoneResult & {
  isSimulated: boolean;
  /** Hash of the `change-milestone-status` tx that anchored the evidence SHA-256. */
  evidenceTxHash?: string;
};
export type EscrowSnapshotResult = EscrowSnapshot & { isSimulated: boolean };

export interface TrustlessWorkRoles {
  approver: string;
  serviceProvider: string;
  platformAddress: string;
  releaseSigner: string;
  disputeResolver: string;
}

export interface TrustlessWorkTrustline {
  address: string;
  symbol: string;
}

/** Signing port implemented by `StellarWalletService` in real mode. */
export interface EscrowSigner {
  address: string;
  signTransaction(xdr: string): Promise<string>;
}

export interface EscrowHttpResponse {
  status: number;
  ok: boolean;
  body: unknown;
}

export interface EscrowFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

export type EscrowFetch = (url: string, init?: EscrowFetchInit) => Promise<EscrowHttpResponse>;

export interface TrustlessWorkOptions {
  apiKey?: string | null;
  baseUrl?: string;
  network?: StellarNetwork;
  demoMode?: boolean;
  roles?: TrustlessWorkRoles;
  trustline?: TrustlessWorkTrustline;
  platformFee?: number;
  signer?: EscrowSigner;
  fetchImpl?: EscrowFetch;
  /** Optional resolver for an existing contract id by campaign. */
  resolveContractId?: (campaignId: string) => Promise<string | null> | string | null;
  /** Optional resolver for a milestone index inside the deployed escrow. */
  resolveMilestoneIndex?: (
    campaignId: string,
    milestoneId: string,
  ) => Promise<number | null> | number | null;
}

export class EscrowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EscrowError';
  }
}

export class EscrowConfigurationError extends EscrowError {
  constructor(message: string) {
    super(message);
    this.name = 'EscrowConfigurationError';
  }
}

export class EscrowApiError extends EscrowError {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'EscrowApiError';
    this.status = status;
  }
}

interface DemoRelease {
  txHash: string;
  releasedAt: string;
}

interface DemoEscrowTrack {
  escrowId: string;
  campaignId: string;
  fundedUsdc: number;
  releasedUsdc: number;
  inCustodyUsdc: number;
  releasedMilestoneIds: string[];
  milestoneIndex: Map<string, number>;
  releases: Map<string, DemoRelease>;
}

const defaultFetch: EscrowFetch = async (url, init) => {
  const response = await fetch(url, init);
  const text = await response.text();
  let body: unknown = null;
  if (text.length > 0) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, ok: response.ok, body };
};

function pickString(value: unknown, keys: string[], depth = 0): string | null {
  if (depth > 3 || value == null) {
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = pickString(item, keys, depth + 1);
      if (found) {
        return found;
      }
    }
    return null;
  }
  if (!isRecord(value)) {
    return null;
  }
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  for (const nested of ['data', 'result', 'escrow', 'tx']) {
    const candidate = value[nested];
    if (isRecord(candidate) || Array.isArray(candidate)) {
      const found = pickString(candidate, keys, depth + 1);
      if (found) {
        return found;
      }
    }
  }
  return null;
}

function extractErrorMessage(body: unknown): string | null {
  if (typeof body === 'string' && body.trim().length > 0) {
    return body.trim();
  }
  if (!isRecord(body)) {
    return null;
  }
  for (const key of ['message', 'error', 'detail']) {
    const candidate = body[key];
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return null;
}

function collectEscrowRecords(value: unknown, acc: UnknownRecord[], depth: number): void {
  if (depth > 4 || value == null) {
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectEscrowRecords(item, acc, depth + 1);
    }
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  if (Array.isArray(value.milestones)) {
    acc.push(value);
  }
  for (const nested of ['data', 'result', 'escrows', 'results', 'escrow']) {
    if (value[nested] !== undefined) {
      collectEscrowRecords(value[nested], acc, depth + 1);
    }
  }
}

function findEscrowRecord(body: unknown, contractId: string): UnknownRecord | null {
  const records: UnknownRecord[] = [];
  collectEscrowRecords(body, records, 0);
  const match = records.find(
    (record) =>
      record.contractId === contractId ||
      record.contract_id === contractId ||
      record.address === contractId,
  );
  if (match) {
    return match;
  }
  return records.length === 1 ? records[0] : null;
}

export class StellarEscrowService implements EscrowService {
  private readonly apiKey: string | null;
  private readonly baseUrl: string;
  private readonly demoMode: boolean;
  private readonly roles?: TrustlessWorkRoles;
  private readonly trustline?: TrustlessWorkTrustline;
  private readonly platformFee: number;
  private readonly signer?: EscrowSigner;
  private readonly fetchImpl?: EscrowFetch;
  private readonly resolveContractIdOption?: TrustlessWorkOptions['resolveContractId'];
  private readonly resolveMilestoneIndexOption?: TrustlessWorkOptions['resolveMilestoneIndex'];
  private readonly demoEscrows = new Map<string, DemoEscrowTrack>();
  private readonly contractIdsByCampaign = new Map<string, string>();
  private readonly milestoneIndexByCampaign = new Map<string, Map<string, number>>();

  constructor(options: TrustlessWorkOptions = {}) {
    const config = getStellarConfig();
    const network = options.network ?? config.network;
    this.apiKey = options.apiKey ?? config.trustlessWorkApiKey;
    this.baseUrl = (options.baseUrl ?? getTrustlessWorkBaseUrl(network)).replace(/\/+$/, '');
    this.demoMode = options.demoMode ?? config.demoMode;
    this.roles = options.roles;
    this.trustline = options.trustline;
    this.platformFee = options.platformFee ?? 0;
    this.signer = options.signer;
    this.fetchImpl = options.fetchImpl;
    this.resolveContractIdOption = options.resolveContractId;
    this.resolveMilestoneIndexOption = options.resolveMilestoneIndex;
  }

  /** True when results are simulated (demo mode or missing API key). */
  isSimulated(): boolean {
    return this.shouldSimulate();
  }

  private shouldSimulate(): boolean {
    return this.demoMode || !this.apiKey;
  }

  async createEscrow(input: CreateEscrowInput): Promise<EscrowHandleResult> {
    this.validateCreateInput(input);

    if (this.shouldSimulate()) {
      return this.simulateCreateEscrow(input);
    }

    const config = this.requireRealConfig();
    const milestones = input.milestones.map((milestone) => ({
      description: `milestone:${milestone.milestoneId}`,
      amount: milestone.amountUsdc.toString(),
      receiver: config.roles.serviceProvider,
    }));

    const response = await this.request(config.apiKey, 'POST', '/deployer/multi-release', {
      signer: config.signer.address,
      engagementId: input.campaignId,
      title: `Red Solidaria campaign ${input.organizationId.slice(0, 8)}`,
      description: `Milestone escrow for campaign ${input.campaignId}`,
      roles: config.roles,
      platformFee: this.platformFee,
      milestones,
      trustline: [config.trustline],
    });

    const unsignedTransaction = pickString(response, [
      'unsignedTransaction',
      'unsignedXdr',
      'unsignedTransactionXdr',
      'xdr',
    ]);
    if (!unsignedTransaction) {
      throw new EscrowError('Trustless Work did not return an unsigned transaction to deploy the escrow.');
    }

    const txHash = await this.signAndSend(config.apiKey, unsignedTransaction, config.signer);
    const escrowId = pickString(response, ['contractId', 'escrowId', 'contract_id']) ?? txHash;

    const index = new Map<string, number>();
    input.milestones.forEach((milestone, position) => {
      index.set(milestone.milestoneId, position);
    });
    this.contractIdsByCampaign.set(input.campaignId, escrowId);
    this.milestoneIndexByCampaign.set(input.campaignId, index);
    return { escrowId, txHash, isSimulated: false };
  }

  async releaseMilestone(input: ReleaseMilestoneInput): Promise<ReleaseMilestoneOutcome> {
    this.validateReleaseInput(input);

    if (this.shouldSimulate()) {
      return this.simulateReleaseMilestone(input);
    }

    const config = this.requireRealConfig();
    const contractId = await this.resolveContractId(input.campaignId);
    if (!contractId) {
      throw new EscrowConfigurationError(
        `No Trustless Work contract id is known for campaign ${input.campaignId}; deploy the escrow first.`,
      );
    }
    const milestoneIndex = await this.resolveMilestoneIndex(input.campaignId, input.milestoneId);
    if (milestoneIndex === null) {
      throw new EscrowConfigurationError(
        `Milestone index is unknown for ${input.milestoneId}; provide resolveMilestoneIndex or deploy the escrow in this session.`,
      );
    }

    /*
     * Trustless Work V1 multi-release flow:
     * 1) POST /escrow/multi-release/change-milestone-status anchors ONLY the
     *    evidence SHA-256 hex in `newEvidence` (never the private file, name,
     *    storage path or any PII) and marks progress as `completed`.
     * 2) POST /escrow/multi-release/release-milestone-funds releases the
     *    milestone amount to the service provider.
     * Each endpoint returns an unsigned XDR that the connected wallet signs
     * and `/helper/send-transaction` submits before moving to the next step.
     */
    const anchorResponse = await this.request(
      config.apiKey,
      'POST',
      '/escrow/multi-release/change-milestone-status',
      {
        contractId,
        milestoneIndex: String(milestoneIndex),
        newEvidence: input.evidenceHash,
        newStatus: 'completed',
        serviceProvider: config.roles.serviceProvider,
      },
    );
    const anchorUnsignedTransaction = pickString(anchorResponse, [
      'unsignedTransaction',
      'unsignedXdr',
      'unsignedTransactionXdr',
      'xdr',
    ]);
    if (!anchorUnsignedTransaction) {
      throw new EscrowError(
        'Trustless Work did not return an unsigned transaction to anchor the milestone evidence.',
      );
    }
    const evidenceTxHash = await this.signAndSend(
      config.apiKey,
      anchorUnsignedTransaction,
      config.signer,
    );

    const response = await this.request(
      config.apiKey,
      'POST',
      '/escrow/multi-release/release-milestone-funds',
      {
        contractId,
        releaseSigner: config.roles.releaseSigner,
        milestoneIndex: String(milestoneIndex),
      },
    );

    const unsignedTransaction = pickString(response, [
      'unsignedTransaction',
      'unsignedXdr',
      'unsignedTransactionXdr',
      'xdr',
    ]);
    if (!unsignedTransaction) {
      throw new EscrowError('Trustless Work did not return an unsigned transaction to release the milestone.');
    }

    const txHash = await this.signAndSend(config.apiKey, unsignedTransaction, config.signer);
    return {
      milestoneId: input.milestoneId,
      status: 'RELEASED',
      txHash,
      releasedAt: new Date().toISOString(),
      isSimulated: false,
      evidenceTxHash,
    };
  }

  async getEscrow(campaignId: string): Promise<EscrowSnapshotResult | null> {
    if (this.shouldSimulate()) {
      const track = this.demoEscrows.get(campaignId);
      if (!track) {
        return null;
      }
      return {
        escrowId: track.escrowId,
        campaignId: track.campaignId,
        fundedUsdc: track.fundedUsdc,
        releasedUsdc: track.releasedUsdc,
        inCustodyUsdc: track.inCustodyUsdc,
        releasedMilestoneIds: [...track.releasedMilestoneIds],
        isSimulated: true,
      };
    }

    const contractId = await this.resolveContractId(campaignId);
    if (!contractId) {
      return null;
    }
    const config = this.requireRealConfig();
    const params = new URLSearchParams();
    params.append('contractIds[]', contractId);
    params.append('signer', config.signer.address);
    params.append('validateOnChain', 'true');

    const body = await this.request(
      config.apiKey,
      'GET',
      `/helper/get-escrow-by-contract-ids?${params.toString()}`,
    );
    const record = findEscrowRecord(body, contractId);
    if (!record) {
      return null;
    }

    const fundedUsdc = roundAmount(
      toNumber(record.balance ?? record.fundedAmount ?? record.funded ?? record.totalAmount),
    );
    const milestones = Array.isArray(record.milestones) ? record.milestones.filter(isRecord) : [];
    const releasedMilestoneIds: string[] = [];
    let releasedUsdc = 0;
    for (const milestone of milestones) {
      const flags = isRecord(milestone.flags) ? milestone.flags : null;
      const status = typeof milestone.status === 'string' ? milestone.status.toLowerCase() : '';
      const isReleased = milestone.released === true || flags?.released === true || status === 'released';
      if (!isReleased) {
        continue;
      }
      releasedUsdc += toNumber(milestone.amount);
      const id =
        typeof milestone.milestoneId === 'string'
          ? milestone.milestoneId
          : typeof milestone.id === 'string'
            ? milestone.id
            : null;
      if (id) {
        releasedMilestoneIds.push(id);
      }
    }
    if (releasedUsdc === 0) {
      releasedUsdc = toNumber(record.releasedAmount ?? record.released);
    }
    releasedUsdc = roundAmount(releasedUsdc);

    return {
      escrowId: contractId,
      campaignId,
      fundedUsdc,
      releasedUsdc,
      inCustodyUsdc: roundAmount(Math.max(fundedUsdc - releasedUsdc, 0)),
      releasedMilestoneIds,
      isSimulated: false,
    };
  }

  /* ---------------------------------------------------------------------- */
  /* Validation                                                             */
  /* ---------------------------------------------------------------------- */

  private validateCreateInput(input: CreateEscrowInput): void {
    if (!input || typeof input !== 'object') {
      throw new EscrowError('createEscrow input is required.');
    }
    if (!input.campaignId || !input.organizationId) {
      throw new EscrowError('createEscrow requires campaignId and organizationId.');
    }
    if (!Number.isFinite(input.totalAmountUsdc) || input.totalAmountUsdc <= 0) {
      throw new EscrowError('totalAmountUsdc must be greater than zero.');
    }
    if (!Array.isArray(input.milestones) || input.milestones.length === 0) {
      throw new EscrowError('createEscrow requires at least one milestone.');
    }
    let sum = 0;
    for (const milestone of input.milestones) {
      if (!milestone.milestoneId) {
        throw new EscrowError('Each milestone requires a milestoneId.');
      }
      if (!Number.isFinite(milestone.amountUsdc) || milestone.amountUsdc <= 0) {
        throw new EscrowError('Each milestone amountUsdc must be greater than zero.');
      }
      sum += milestone.amountUsdc;
    }
    if (Math.round(sum * 1e7) > Math.round(input.totalAmountUsdc * 1e7)) {
      throw new EscrowError('Milestone amounts cannot exceed totalAmountUsdc.');
    }
  }

  private validateReleaseInput(input: ReleaseMilestoneInput): void {
    if (!input || typeof input !== 'object') {
      throw new EscrowError('releaseMilestone input is required.');
    }
    if (!input.campaignId || !input.milestoneId) {
      throw new EscrowError('releaseMilestone requires campaignId and milestoneId.');
    }
    if (!Number.isFinite(input.amountUsdc) || input.amountUsdc <= 0) {
      throw new EscrowError('releaseMilestone amountUsdc must be greater than zero.');
    }
    try {
      assertSha256Hex(input.evidenceHash, 'releaseMilestone.evidenceHash');
    } catch (error) {
      throw new EscrowError(
        error instanceof Error ? error.message : 'releaseMilestone requires a SHA-256 evidence hash.',
      );
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Simulation (demo-safe)                                                 */
  /* ---------------------------------------------------------------------- */

  private simulateCreateEscrow(input: CreateEscrowInput): EscrowHandleResult {
    const escrowId = `DEMO-ESCROW-${input.campaignId.slice(0, 8).toUpperCase()}`;
    const txHash = `DEMO-TX-DEPLOY-${input.campaignId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16).toUpperCase()}`;
    const milestoneIndex = new Map<string, number>();
    input.milestones.forEach((milestone, position) => {
      milestoneIndex.set(milestone.milestoneId, position);
    });
    const fundedUsdc = roundAmount(input.totalAmountUsdc);
    this.demoEscrows.set(input.campaignId, {
      escrowId,
      campaignId: input.campaignId,
      fundedUsdc,
      releasedUsdc: 0,
      inCustodyUsdc: fundedUsdc,
      releasedMilestoneIds: [],
      milestoneIndex,
      releases: new Map(),
    });
    return { escrowId, txHash, isSimulated: true };
  }

  private simulateReleaseMilestone(input: ReleaseMilestoneInput): ReleaseMilestoneOutcome {
    const track = this.demoEscrows.get(input.campaignId);
    if (!track) {
      throw new EscrowError(
        `No demo escrow found for campaign ${input.campaignId}; call createEscrow first.`,
      );
    }
    if (track.releasedMilestoneIds.includes(input.milestoneId)) {
      throw new EscrowError(`Milestone ${input.milestoneId} was already released in this demo escrow.`);
    }

    const releasedAt = new Date().toISOString();
    const txHash = `DEMO-TX-RELEASE-${input.milestoneId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16).toUpperCase()}`;
    track.releasedMilestoneIds.push(input.milestoneId);
    track.releases.set(input.milestoneId, { txHash, releasedAt });
    track.releasedUsdc = roundAmount(track.releasedUsdc + input.amountUsdc);
    track.inCustodyUsdc = roundAmount(Math.max(track.fundedUsdc - track.releasedUsdc, 0));

    return {
      milestoneId: input.milestoneId,
      status: 'RELEASED',
      txHash,
      releasedAt,
      isSimulated: true,
    };
  }

  /* ---------------------------------------------------------------------- */
  /* Real Trustless Work REST helpers                                       */
  /* ---------------------------------------------------------------------- */

  private requireRealConfig(): {
    apiKey: string;
    roles: TrustlessWorkRoles;
    trustline: TrustlessWorkTrustline;
    signer: EscrowSigner;
  } {
    const { apiKey, roles, trustline, signer } = this;
    const missing: string[] = [];
    if (!apiKey) {
      missing.push('VITE_TRUSTLESS_WORK_API_KEY');
    }
    if (!roles) {
      missing.push(
        'roles (VITE_TRUSTLESS_WORK_APPROVER_ADDRESS, VITE_TRUSTLESS_WORK_SERVICE_PROVIDER_ADDRESS, VITE_TRUSTLESS_WORK_PLATFORM_ADDRESS, VITE_TRUSTLESS_WORK_RELEASE_SIGNER_ADDRESS, VITE_TRUSTLESS_WORK_DISPUTE_RESOLVER_ADDRESS)',
      );
    }
    if (!trustline) {
      missing.push('trustline (VITE_TRUSTLESS_WORK_TRUSTLINE_ADDRESS)');
    }
    if (!signer || !signer.address.trim()) {
      missing.push('signer (connected Varial/Freighter wallet)');
    }
    if (missing.length > 0 || !apiKey || !roles || !trustline || !signer) {
      throw new EscrowConfigurationError(
        `Trustless Work real mode requires: ${missing.join(', ')}. Enable demo mode for a simulated result.`,
      );
    }
    return { apiKey, roles, trustline, signer };
  }

  private async resolveContractId(campaignId: string): Promise<string | null> {
    if (this.resolveContractIdOption) {
      const resolved = await this.resolveContractIdOption(campaignId);
      if (resolved) {
        return resolved;
      }
    }
    return this.contractIdsByCampaign.get(campaignId) ?? null;
  }

  private async resolveMilestoneIndex(
    campaignId: string,
    milestoneId: string,
  ): Promise<number | null> {
    if (this.resolveMilestoneIndexOption) {
      const resolved = await this.resolveMilestoneIndexOption(campaignId, milestoneId);
      if (resolved !== null && resolved !== undefined) {
        return resolved;
      }
    }
    const index = this.milestoneIndexByCampaign.get(campaignId)?.get(milestoneId);
    return index === undefined ? null : index;
  }

  private async signAndSend(apiKey: string, unsignedTransaction: string, signer: EscrowSigner): Promise<string> {
    const signedXdr = (await signer.signTransaction(unsignedTransaction)).trim();
    if (!signedXdr) {
      throw new EscrowError('The wallet returned an empty signed transaction.');
    }
    const response = await this.request(apiKey, 'POST', '/helper/send-transaction', { signedXdr });
    const txHash = pickString(response, ['hash', 'txHash', 'transactionHash', 'stellarTxHash']);
    if (!txHash) {
      throw new EscrowError('Trustless Work did not return a transaction hash.');
    }
    return txHash;
  }

  private async request(
    apiKey: string,
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
  ): Promise<unknown> {
    const fetchImpl = this.fetchImpl ?? defaultFetch;
    const init: EscrowFetchInit = {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
    };
    if (body !== undefined) {
      init.body = JSON.stringify(body);
    }

    let response: EscrowHttpResponse;
    try {
      response = await fetchImpl(`${this.baseUrl}${path}`, init);
    } catch (error) {
      throw new EscrowError(
        `Trustless Work request error: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }

    if (!response.ok) {
      const message =
        extractErrorMessage(response.body) ??
        `Trustless Work request failed with status ${response.status}.`;
      throw new EscrowApiError(response.status, message);
    }
    return response.body;
  }
}

export function createEscrowService(options?: TrustlessWorkOptions): StellarEscrowService {
  return new StellarEscrowService(options);
}

/**
 * Reads optional PUBLIC Trustless Work roles/trustline from `VITE_*` env vars.
 * Only public Stellar addresses are accepted here; never seeds or secrets.
 */
export function readTrustlessWorkEnvConfig(): Pick<TrustlessWorkOptions, 'roles' | 'trustline'> {
  const approver = readEnvString('VITE_TRUSTLESS_WORK_APPROVER_ADDRESS');
  const serviceProvider = readEnvString('VITE_TRUSTLESS_WORK_SERVICE_PROVIDER_ADDRESS');
  const platformAddress = readEnvString('VITE_TRUSTLESS_WORK_PLATFORM_ADDRESS');
  const releaseSigner = readEnvString('VITE_TRUSTLESS_WORK_RELEASE_SIGNER_ADDRESS');
  const disputeResolver = readEnvString('VITE_TRUSTLESS_WORK_DISPUTE_RESOLVER_ADDRESS');
  const trustlineAddress = readEnvString('VITE_TRUSTLESS_WORK_TRUSTLINE_ADDRESS');
  const trustlineSymbol = readEnvString('VITE_TRUSTLESS_WORK_TRUSTLINE_SYMBOL') ?? 'USDC';

  const roles =
    approver && serviceProvider && platformAddress && releaseSigner && disputeResolver
      ? { approver, serviceProvider, platformAddress, releaseSigner, disputeResolver }
      : undefined;
  const trustline = trustlineAddress
    ? { address: trustlineAddress, symbol: trustlineSymbol }
    : undefined;

  return {
    ...(roles ? { roles } : {}),
    ...(trustline ? { trustline } : {}),
  };
}
