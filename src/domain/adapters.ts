/**
 * Adapter contracts shared by UI and service implementations.
 *
 * The UI only depends on these interfaces, so real Supabase/Stellar/Trustless
 * Work adapters can be swapped for demo-safe mocks without touching components.
 * Implementations live in `src/services/` and must never require personal data
 * in on-chain payloads.
 */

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
} from './types';

/* -------------------------------------------------------------------------- */
/* Wallet (Varial Wallet on Stellar Testnet)                                  */
/* -------------------------------------------------------------------------- */

export interface WalletConnection {
  /** Public Stellar account address (G...). Never a personal identifier. */
  address: string;
  network: 'TESTNET' | 'PUBLIC';
}

export interface WalletService {
  isAvailable(): Promise<boolean>;
  connect(): Promise<WalletConnection>;
  disconnect(): Promise<void>;
  getConnection(): Promise<WalletConnection | null>;
}

/* -------------------------------------------------------------------------- */
/* Escrow (Trustless Work + USDC Testnet)                                     */
/* -------------------------------------------------------------------------- */

export interface EscrowMilestoneInput {
  milestoneId: string;
  amountUsdc: number;
}

export interface CreateEscrowInput {
  campaignId: string;
  organizationId: string;
  totalAmountUsdc: number;
  milestones: EscrowMilestoneInput[];
}

export interface EscrowHandle {
  escrowId: string;
  txHash: string;
}

export interface ReleaseMilestoneInput {
  campaignId: string;
  milestoneId: string;
  /** SHA-256 of the private evidence file. The only file reference sent on-chain. */
  evidenceHash: string;
  amountUsdc: number;
}

export interface ReleaseMilestoneResult {
  milestoneId: string;
  status: Extract<MilestoneStatus, 'RELEASED'>;
  txHash: string;
  releasedAt: string;
}

export interface EscrowSnapshot {
  escrowId: string;
  campaignId: string;
  fundedUsdc: number;
  releasedUsdc: number;
  inCustodyUsdc: number;
  releasedMilestoneIds: string[];
}

export interface EscrowService {
  createEscrow(input: CreateEscrowInput): Promise<EscrowHandle>;
  releaseMilestone(input: ReleaseMilestoneInput): Promise<ReleaseMilestoneResult>;
  getEscrow(campaignId: string): Promise<EscrowSnapshot | null>;
}

/* -------------------------------------------------------------------------- */
/* Renova Seal (Stellar Testnet certification transaction)                    */
/* -------------------------------------------------------------------------- */

export interface IssueSealInput {
  organizationId: string;
  /** SHA-256 technical hash of the off-chain training record. */
  technicalHash: string;
  completedAt: string;
}

export interface SealService {
  getSeal(organizationId: string): Promise<SealStatus | null>;
  issueSeal(input: IssueSealInput): Promise<SealStatus>;
}

/* -------------------------------------------------------------------------- */
/* Data repository (Supabase Postgres + private Storage)                      */
/* -------------------------------------------------------------------------- */

export interface DataRepository {
  listCampaigns(): Promise<Campaign[]>;
  getCampaign(campaignId: string): Promise<Campaign | null>;
  saveCampaign(input: SaveCampaignInput): Promise<Campaign>;
  listMilestones(campaignId: string): Promise<Milestone[]>;
  getMilestone(milestoneId: string): Promise<Milestone | null>;
  updateMilestoneStatus(
    milestoneId: string,
    status: MilestoneStatus,
    txHash?: string,
  ): Promise<Milestone>;

  listTrainingModules(organizationId: string): Promise<TrainingModule[]>;
  completeTrainingModule(
    organizationId: string,
    moduleId: TrainingModuleId,
  ): Promise<TrainingModule>;

  saveEvidence(evidence: MilestoneEvidence): Promise<MilestoneEvidence>;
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

  listOrganizations(): Promise<AdminOrganization[]>;
  getEscrowAudit(): Promise<EscrowAuditRecord[]>;

  getTransparencySummary(campaignId?: string): Promise<TransparencySummary>;
}
