/**
 * Service facade for Red Solidaria (see docs/UI_V2_PLAN.md).
 *
 * The UI must never import Supabase, Stellar SDKs or mock data directly: every
 * read/write goes through this module. Missing env keys resolve to explicit
 * demo-safe fallbacks instead of throwing at import time.
 */

import { DEFAULT_USDC_TO_COP_RATE, resolveUsdcToCopRate } from '../domain/currency';
import type {
  AdminDonation,
  AdminOrganization,
  Campaign,
  Donation,
  DonationCertificate,
  EscrowAuditRecord,
  Milestone,
  MilestoneEvidence,
  MilestoneStatus,
  ReviewEvidenceInput,
  SaveCampaignInput,
  SealStatus,
  SubmitEvidenceInput,
  TrainingModule,
  TrainingModuleId,
  TransparencySummary,
} from '../domain/types';
import type {
  CreateEscrowInput,
  ReleaseMilestoneInput,
  WalletConnection,
} from '../domain/adapters';
import { InMemoryDataRepository } from './memoryRepository';
import {
  createSupabaseAuthService,
  createSupabaseRepository,
  isSupabaseConfigured as checkSupabaseConfiguration,
  type AuthSession,
  type RedSolidariaRepository,
  type SignUpInput,
  type SupabaseAuthService,
} from './supabase';
import { getStellarConfig, isStellarTxHash, readEnvString, stellarExplorerTxUrl } from './stellar/config';
import {
  createEscrowService,
  EscrowError,
  readTrustlessWorkEnvConfig,
  type EscrowHandleResult,
  type EscrowSigner,
  type EscrowSnapshotResult,
  type ReleaseMilestoneOutcome,
  type StellarEscrowService,
} from './stellar/escrow';
import {
  assertSha256Hex,
  isSha256Hex,
  sha256FileHex,
  sha256Hex,
} from './stellar/hash';
import {
  createSealService,
  sealExplorerUrl,
  type SealIssueResult,
  type StellarSealService,
} from './stellar/seal';
import { createStellarSealSubmitter } from './stellar/sealSubmitter';
import { createWalletService, type StellarWalletService } from './stellar/wallet';
import {
  createCampaignDraftService,
  createEvidenceReviewService,
  getFxRateService,
  type CampaignDraft,
  type CampaignDraftInput,
  type EvidenceReviewInput,
  type EvidenceReviewResult,
  type FxRateQuote,
} from './ai';

/* -------------------------------------------------------------------------- */
/* Runtime flags                                                              */
/* -------------------------------------------------------------------------- */

function readDemoModeFlag(): boolean {
  const raw = import.meta.env.VITE_DEMO_MODE;
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return true;
  }
  // Demo-safe default: only an explicit "false" turns live integrations on.
  return raw.trim().toLowerCase() !== 'false';
}

/** True unless `VITE_DEMO_MODE=false`. Shared by every adapter. */
export const isDemoMode = readDemoModeFlag();
export const isSupabaseConfigured = checkSupabaseConfiguration();

// Strict separation:
// - Demo mode (VITE_DEMO_MODE=true): ALWAYS InMemoryDataRepository, even if VITE_SUPABASE_* exist.
// - Real mode (VITE_DEMO_MODE=false): ALWAYS SupabaseDataRepository, never falling back to mockData.
export const repository: RedSolidariaRepository = isDemoMode
  ? new InMemoryDataRepository()
  : createSupabaseRepository();

export const authService: SupabaseAuthService = createSupabaseAuthService();
export const walletService: StellarWalletService = createWalletService({ demoMode: isDemoMode });

/** Latest connected wallet address, used by the escrow signer port in real mode. */
let connectedWalletAddress: string | null = null;

const walletSigner: EscrowSigner = {
  get address() {
    return connectedWalletAddress ?? '';
  },
  signTransaction: (xdr) => walletService.signTransaction(xdr),
};

const trustlessEnvConfig = readTrustlessWorkEnvConfig();
export const escrowService: StellarEscrowService = createEscrowService({
  demoMode: isDemoMode,
  ...trustlessEnvConfig,
  signer: walletSigner,
});

const sealSubmitter = createStellarSealSubmitter({
  network: getStellarConfig().network,
  ...(readEnvString('VITE_STELLAR_HORIZON_URL')
    ? { horizonUrl: readEnvString('VITE_STELLAR_HORIZON_URL') }
    : {}),
  signer: {
    getAddress: async () => (await walletService.getConnection())?.address ?? null,
    signTransaction: (xdr) => walletService.signTransaction(xdr),
  },
});

export const sealService: StellarSealService = createSealService({
  demoMode: isDemoMode,
  persistence: repository,
  submitter: sealSubmitter,
});

const configuredRate = readEnvString('VITE_USDC_TO_COP_RATE');
export const usdcToCopRate = resolveUsdcToCopRate(
  configuredRate === undefined ? DEFAULT_USDC_TO_COP_RATE : Number(configuredRate),
);

export const isSimulated = isDemoMode
  ? true
  : repository.isSimulated || escrowService.isSimulated();

/* -------------------------------------------------------------------------- */
/* Data facade                                                                */
/* -------------------------------------------------------------------------- */

export interface DashboardSnapshot {
  campaigns: Campaign[];
  transparency: TransparencySummary;
}

export interface DataFacade {
  readonly isSimulated: boolean;
  getDashboard(): Promise<DashboardSnapshot>;
  getCampaigns(): Promise<Campaign[]>;
  getCampaignById(campaignId: string): Promise<Campaign | null>;
  saveCampaign(input: SaveCampaignInput): Promise<Campaign>;
  getMilestones(campaignId: string): Promise<Milestone[]>;
  getMilestone(milestoneId: string): Promise<Milestone | null>;
  updateMilestoneStatus(
    milestoneId: string,
    status: MilestoneStatus,
    txHash?: string,
  ): Promise<Milestone>;
  getTrainingModules(organizationId: string): Promise<TrainingModule[]>;
  completeTrainingModule(
    organizationId: string,
    moduleId: TrainingModuleId,
  ): Promise<TrainingModule>;
  getEvidence(milestoneId: string): Promise<MilestoneEvidence | null>;
  listEvidences(campaignId?: string): Promise<MilestoneEvidence[]>;
  submitEvidence(input: SubmitEvidenceInput): Promise<MilestoneEvidence>;
  reviewEvidence(input: ReviewEvidenceInput): Promise<MilestoneEvidence>;
  saveEvidenceAiReview(
    evidenceId: string,
    verdict: 'MATCH' | 'NEEDS_REVIEW',
    summary: string,
  ): Promise<MilestoneEvidence>;
  recordDonation(donation: Donation): Promise<Donation>;
  listDonations(campaignId: string): Promise<Donation[]>;
  getDonationsAdmin(campaignId?: string): Promise<AdminDonation[]>;
  approveKyc(donationId: string): Promise<AdminDonation>;
  issueCertificate(donationId: string): Promise<DonationCertificate>;
  verifyCertificate(certificateCode: string): Promise<DonationCertificate | null>;
  getOrganizations(): Promise<AdminOrganization[]>;
  getEscrowAudit(): Promise<EscrowAuditRecord[]>;
  getTransparency(campaignId?: string): Promise<TransparencySummary>;
  getSeal(organizationId: string): Promise<SealStatus | null>;
  issueRenovaSeal(organizationId: string, txHash: string): Promise<SealStatus>;
}

export const data: DataFacade = {
  get isSimulated() {
    return isSimulated;
  },
  async getDashboard() {
    const [campaigns, transparency] = await Promise.all([
      repository.listCampaigns(),
      repository.getTransparencySummary(),
    ]);
    return { campaigns, transparency };
  },
  getCampaigns: () => repository.listCampaigns(),
  getCampaignById: (campaignId) => repository.getCampaign(campaignId),
  saveCampaign: (input) => repository.saveCampaign(input),
  getMilestones: (campaignId) => repository.listMilestones(campaignId),
  getMilestone: (milestoneId) => repository.getMilestone(milestoneId),
  updateMilestoneStatus: (milestoneId, status, txHash) =>
    repository.updateMilestoneStatus(milestoneId, status, txHash),
  getTrainingModules: (organizationId) => repository.listTrainingModules(organizationId),
  completeTrainingModule: (organizationId, moduleId) =>
    repository.completeTrainingModule(organizationId, moduleId),
  getEvidence: (milestoneId) => repository.getEvidence(milestoneId),
  listEvidences: (campaignId) => repository.listEvidences(campaignId),
  submitEvidence: (input) => repository.submitEvidence(input),
  reviewEvidence: (input) => repository.reviewEvidence(input),
  saveEvidenceAiReview: (evidenceId, verdict, summary) =>
    repository.saveEvidenceAiReview(evidenceId, verdict, summary),
  recordDonation: (donation) => repository.recordDonation(donation),
  listDonations: (campaignId) => repository.listDonations(campaignId),
  getDonationsAdmin: (campaignId) => repository.getDonationsAdmin(campaignId),
  approveKyc: (donationId) => repository.approveKyc(donationId),
  issueCertificate: (donationId) => repository.issueCertificate(donationId),
  verifyCertificate: (certificateCode) => repository.verifyCertificate(certificateCode),
  getOrganizations: () => repository.listOrganizations(),
  getEscrowAudit: () => repository.getEscrowAudit(),
  getTransparency: (campaignId) => repository.getTransparencySummary(campaignId),
  getSeal: (organizationId) => repository.getSeal(organizationId),
  issueRenovaSeal: (organizationId, txHash) =>
    repository.issueRenovaSeal(organizationId, txHash),
};

/* -------------------------------------------------------------------------- */
/* Auth facade                                                                */
/* -------------------------------------------------------------------------- */

export interface AuthFacade extends SupabaseAuthService {
  readonly isSimulated: boolean;
}

const DEMO_AUTH_ERROR =
  'Modo demo activo: la autenticación simulada no llama a Supabase Auth.';

export const auth: AuthFacade = {
  isSimulated: isDemoMode,
  isConfigured: () => (isDemoMode ? false : authService.isConfigured()),
  getSession: () => (isDemoMode ? Promise.resolve(null) : authService.getSession()),
  signIn: (email, password) =>
    isDemoMode ? Promise.reject(new Error(DEMO_AUTH_ERROR)) : authService.signIn(email, password),
  signUp: (input: SignUpInput) =>
    isDemoMode ? Promise.reject(new Error(DEMO_AUTH_ERROR)) : authService.signUp(input),
  signOut: () => (isDemoMode ? Promise.resolve() : authService.signOut()),
  onAuthStateChange: (callback) =>
    isDemoMode ? () => undefined : authService.onAuthStateChange(callback),
  getProfile: (userId) => (isDemoMode ? Promise.resolve(null) : authService.getProfile(userId)),
};

/* -------------------------------------------------------------------------- */
/* Wallet facade                                                              */
/* -------------------------------------------------------------------------- */

export interface WalletStateSnapshot {
  connected: boolean;
  address: string | null;
  network: 'TESTNET' | 'PUBLIC';
  isSimulated: boolean;
}

export interface WalletFacade {
  connect(): Promise<WalletConnection & { isSimulated: boolean }>;
  disconnect(): Promise<void>;
  getConnection(): Promise<(WalletConnection & { isSimulated: boolean }) | null>;
  getState(): Promise<WalletStateSnapshot>;
  isAvailable(): Promise<boolean>;
  isSimulatedConnection(): boolean;
  signTransaction(xdr: string): Promise<string>;
}

export const wallet: WalletFacade = {
  async connect() {
    const connection = await walletService.connect();
    connectedWalletAddress = connection.address;
    return connection;
  },
  async disconnect() {
    await walletService.disconnect();
    connectedWalletAddress = null;
  },
  getConnection: () => walletService.getConnection(),
  async getState() {
    const connection = await walletService.getConnection();
    const network = getStellarConfig().network;
    if (!connection) {
      return { connected: false, address: null, network, isSimulated: isDemoMode };
    }
    return {
      connected: true,
      address: connection.address,
      network: connection.network,
      isSimulated: walletService.isSimulatedConnection(),
    };
  },
  isAvailable: () => walletService.isAvailable(),
  isSimulatedConnection: () => walletService.isSimulatedConnection(),
  signTransaction: (xdr) => walletService.signTransaction(xdr),
};

/* -------------------------------------------------------------------------- */
/* Escrow facade                                                              */
/* -------------------------------------------------------------------------- */

export interface EscrowFacade {
  isSimulated(): boolean;
  createEscrow(input: CreateEscrowInput): Promise<EscrowHandleResult>;
  /** Donation flow alias: creates/funds the campaign multi-release escrow. */
  donate(input: CreateEscrowInput): Promise<EscrowHandleResult>;
  releaseMilestone(input: ReleaseMilestoneInput): Promise<ReleaseMilestoneOutcome>;
  getEscrow(campaignId: string): Promise<EscrowSnapshotResult | null>;
}

export const escrow: EscrowFacade = {
  isSimulated: () => escrowService.isSimulated(),
  createEscrow: (input) => escrowService.createEscrow(input),
  donate: (input) => escrowService.createEscrow(input),
  async releaseMilestone(input) {
    const outcome = await escrowService.releaseMilestone(input);
    // Real releases persist their Stellar tx hash on the milestone row.
    if (!outcome.isSimulated && isStellarTxHash(outcome.txHash)) {
      try {
        await repository.updateMilestoneStatus(
          input.milestoneId,
          'RELEASED',
          outcome.txHash.toLowerCase(),
        );
      } catch (error) {
        throw new EscrowError(
          `Milestone released on Stellar (tx ${outcome.txHash}) but saving the tx hash to Supabase failed: ${
            error instanceof Error ? error.message : 'unknown error'
          }`,
        );
      }
    }
    return outcome;
  },
  getEscrow: (campaignId) => escrowService.getEscrow(campaignId),
};

export type { CreateEscrowInput, ReleaseMilestoneInput };

/* -------------------------------------------------------------------------- */
/* Seal facade                                                                */
/* -------------------------------------------------------------------------- */

export interface SealFacade {
  getSeal(organizationId: string): Promise<SealStatus | null>;
  issueSeal(
    organizationId: string,
    options?: { technicalHash?: string; completedAt?: string },
  ): Promise<SealIssueResult>;
  getExplorerUrl(txHash: string): string | null;
}

export const seal: SealFacade = {
  getSeal: (organizationId) => sealService.getSeal(organizationId),
  async issueSeal(organizationId, options) {
    const completedAt = options?.completedAt ?? new Date().toISOString();
    const technicalHash =
      options?.technicalHash
      ?? (await sha256Hex(`renova-training:${organizationId}:${completedAt}`));
    return sealService.issueSeal({ organizationId, technicalHash, completedAt });
  },
  getExplorerUrl(txHash) {
    const trimmed = txHash.trim().replace(/^0x/i, '');
    if (!isStellarTxHash(trimmed)) {
      return null;
    }
    const normalized = trimmed.toLowerCase();
    return sealExplorerUrl(normalized) ?? stellarExplorerTxUrl(normalized);
  },
};

/* -------------------------------------------------------------------------- */
/* AI facade                                                                  */
/* -------------------------------------------------------------------------- */

export interface AiFacade {
  analyzeEvidence(input: EvidenceReviewInput | string): Promise<EvidenceReviewResult>;
  draftCampaign(input: CampaignDraftInput): Promise<CampaignDraft>;
  assistCampaignForm(prompt: string | CampaignDraftInput): Promise<CampaignDraft>;
}

const evidenceReviewService = createEvidenceReviewService();
const campaignDraftService = createCampaignDraftService();

function extractGoalCop(prompt: string): number {
  const match = prompt.replace(/[.,](?=\d{3}\b)/g, '').match(/\d{4,}/);
  const parsed = match ? Number(match[0]) : Number.NaN;
  return Number.isFinite(parsed) && parsed >= 3 ? parsed : 1_000_000;
}

export const ai: AiFacade = {
  async analyzeEvidence(input) {
    if (typeof input === 'string') {
      const evidenceId = input.trim();
      const evidences = await repository.listEvidences();
      const evidence = evidences.find((item) => item.id === evidenceId);
      if (!evidence) {
        throw new Error(`Evidence not found: ${evidenceId}`);
      }
      const milestone = await repository.getMilestone(evidence.milestoneId);
      const review = await evidenceReviewService.reviewEvidence({
        ...(milestone ? { campaignId: milestone.campaignId } : {}),
        milestoneId: evidence.milestoneId,
        sha256Hash: evidence.sha256Hash,
        fileName: evidence.fileName,
        mimeType: evidence.mimeType,
        ...(milestone ? { expectedAmountCop: milestone.amountCop } : {}),
        ...(milestone ? { expectedAmountUsdc: milestone.amountUsdc } : {}),
      });
      try {
        await repository.saveEvidenceAiReview(evidenceId, review.verdict, review.summary);
      } catch {
        // Persisting the AI note is best-effort; the review result is returned.
      }
      return review;
    }
    return evidenceReviewService.reviewEvidence(input);
  },
  draftCampaign: (input) => campaignDraftService.draftCampaign(input),
  assistCampaignForm: (prompt) => {
    if (typeof prompt !== 'string') {
      return campaignDraftService.draftCampaign(prompt);
    }
    const trimmed = prompt.trim();
    const title = (trimmed.length >= 3 ? trimmed : 'Campaña comunitaria').slice(0, 120);
    return campaignDraftService.draftCampaign({
      title,
      goalCop: extractGoalCop(trimmed),
      focus: trimmed.slice(0, 160),
    });
  },
};

/* -------------------------------------------------------------------------- */
/* Hash facade                                                                */
/* -------------------------------------------------------------------------- */

export interface HashFacade {
  sha256File(file: Blob): Promise<string>;
  sha256Hex(input: string | BufferSource): Promise<string>;
  isSha256Hex(value: unknown): value is string;
  assertSha256Hex(value: unknown, label?: string): string;
}

export const hash: HashFacade = {
  sha256File: (file) => sha256FileHex(file),
  sha256Hex: (input) => sha256Hex(input),
  isSha256Hex,
  assertSha256Hex,
};

/* -------------------------------------------------------------------------- */
/* FX facade                                                                  */
/* -------------------------------------------------------------------------- */

export interface FxFacade {
  getRate(): Promise<FxRateQuote>;
  convertUsdcToCop(usdc: number): Promise<number>;
  convertCopToUsdc(cop: number): Promise<number>;
  clearCache(): void;
  /** Configured fallback rate (VITE_USDC_TO_COP_RATE or 4000). */
  readonly fallbackRate: number;
}

export const fx: FxFacade = {
  getRate: () => getFxRateService().getRate(),
  convertUsdcToCop: (usdc) => getFxRateService().convertUsdcToCop(usdc),
  convertCopToUsdc: (cop) => getFxRateService().convertCopToUsdc(cop),
  clearCache: () => getFxRateService().clearCache(),
  fallbackRate: usdcToCopRate,
};

export type {
  AuthSession,
  CampaignDraft,
  EvidenceReviewResult,
  FxRateQuote,
  SignUpInput,
};
