/**
 * Pure domain types for Red Solidaria.
 *
 * These types are SDK-agnostic and describe both the off-chain UI state and the
 * technical references that may travel on-chain. Personal data (names, emails,
 * national IDs, photos, especially of minors) MUST stay in private Supabase
 * Storage/Postgres and never reach Stellar or Trustless Work.
 */

export type Role = 'organizacion' | 'fundacion_admin' | 'donante';

export const ROLES: readonly Role[] = ['donante', 'organizacion', 'fundacion_admin'];

export const ROLE_LABELS: Record<Role, string> = {
  donante: 'Donante',
  organizacion: 'Organización',
  fundacion_admin: 'Fundación',
};

/* -------------------------------------------------------------------------- */
/* Training & Renova Seal                                                     */
/* -------------------------------------------------------------------------- */

export type TrainingModuleId = 'marketing-digital' | 'formulacion' | 'contabilidad';

export type TrainingModuleStatus = 'PENDING' | 'COMPLETED';

export interface TrainingModule {
  id: TrainingModuleId;
  title: string;
  description: string;
  status: TrainingModuleStatus;
  completedAt?: string;
}

export type SealState = 'LOCKED' | 'PENDING' | 'ISSUED';

/**
 * Renova Seal state. When issued, `txHash` is the public Stellar Testnet
 * transaction hash (technical hash only, no personal data).
 */
export interface SealStatus {
  state: SealState;
  issuedAt?: string;
  txHash?: string;
}

/* -------------------------------------------------------------------------- */
/* Campaigns & milestones                                                     */
/* -------------------------------------------------------------------------- */

export type CampaignStatus = 'DRAFT' | 'ACTIVE' | 'COMPLETED';

export type MilestoneStatus = 'LOCKED' | 'IN_REVIEW' | 'RELEASED';

export interface Campaign {
  id: string;
  organizationId: string;
  organizationName: string;
  title: string;
  summary: string;
  location: string;
  goalCop: number;
  goalUsdc: number;
  raisedCop: number;
  raisedUsdc: number;
  status: CampaignStatus;
  seal: SealStatus;
  milestones: Milestone[];
  createdAt: string;
}

export interface Milestone {
  id: string;
  campaignId: string;
  order: number;
  title: string;
  deliverable: string;
  amountCop: number;
  amountUsdc: number;
  status: MilestoneStatus;
  evidenceId?: string;
  releasedAt?: string;
  /** Public Stellar Testnet transaction hash for the release operation. */
  txHash?: string;
}

/* -------------------------------------------------------------------------- */
/* Donations                                                                  */
/* -------------------------------------------------------------------------- */

export interface Donation {
  id: string;
  campaignId: string;
  /** Optional off-chain alias for the donor. Never stored on-chain. */
  donorAlias?: string;
  amountCop: number;
  amountUsdc: number;
  /** Public Stellar Testnet transaction hash. */
  txHash: string;
  certificateId?: string;
  createdAt: string;
}

/* -------------------------------------------------------------------------- */
/* Evidence                                                                   */
/* -------------------------------------------------------------------------- */

export type AiReviewVerdict = 'MATCH' | 'NEEDS_REVIEW';

export interface AiReviewResult {
  verdict: AiReviewVerdict;
  /** One-line, human-readable summary for the foundation reviewer. */
  summary: string;
  checkedAt: string;
}

export interface MilestoneEvidence {
  id: string;
  milestoneId: string;
  /** Private Supabase Storage path. The original file never goes on-chain. */
  storagePath: string;
  fileName: string;
  mimeType: string;
  /** SHA-256 of the private file. This is the only file reference allowed on-chain. */
  sha256Hash: string;
  aiReview?: AiReviewResult;
  uploadedAt: string;
  reviewedAt?: string;
  reviewerId?: string;
}

/* -------------------------------------------------------------------------- */
/* Public transparency                                                        */
/* -------------------------------------------------------------------------- */

export interface TransparencySummary {
  totalRaisedCop: number;
  totalRaisedUsdc: number;
  totalReleasedCop: number;
  totalReleasedUsdc: number;
  totalInCustodyCop: number;
  totalInCustodyUsdc: number;
  activeCampaigns: number;
  releasedMilestones: number;
}

/* -------------------------------------------------------------------------- */
/* Admin, KYC, certificates and shared integration contracts                  */
/* -------------------------------------------------------------------------- */

export type DonationStatus = 'PENDING' | 'CONFIRMED' | 'REFUNDED';
export type KycStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface AdminDonation extends Donation {
  donorAlias: string;
  status: DonationStatus;
  kycStatus: KycStatus;
  certificateStatus: 'ISSUED' | 'PENDING';
  certificateCode?: string;
}

export interface DonationCertificate {
  id: string;
  donationId: string;
  certificateCode: string;
  campaignId: string;
  amountCop: number;
  amountUsdc: number;
  donationTxHash: string;
  technicalHash: string;
  issuedAt: string;
}

export interface AdminOrganization {
  id: string;
  name: string;
  location: string;
  seal: SealStatus;
  trainingCompleted: number;
  trainingTotal: number;
  activeCampaigns: number;
  status: 'ACTIVE';
}

export interface SaveCampaignMilestoneInput {
  id?: string;
  order: number;
  title: string;
  deliverable: string;
  amountCop: number;
  amountUsdc: number;
}

export interface SaveCampaignInput {
  id?: string;
  organizationId: string;
  title: string;
  summary: string;
  location?: string;
  goalCop: number;
  goalUsdc: number;
  status?: CampaignStatus;
  milestones: SaveCampaignMilestoneInput[];
}

export interface SubmitEvidenceInput {
  campaignId: string;
  milestoneId: string;
  file: File | Blob;
  fileName?: string;
}

export interface ReviewEvidenceInput {
  evidenceId: string;
  decision: 'APPROVED' | 'REJECTED';
  notes: string;
}

export interface EscrowAuditRecord {
  id: string;
  escrowId: string;
  campaignId: string;
  campaignTitle: string;
  milestoneId: string;
  milestoneTitle: string;
  deliverable: string;
  amountCop: number;
  amountUsdc: number;
  status: MilestoneStatus;
  txHash?: string;
  releasedAt?: string;
}
