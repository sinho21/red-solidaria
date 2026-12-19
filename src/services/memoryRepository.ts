import {
  SEED_CAMPAIGN,
  SEED_CAMPAIGN_ID,
  SEED_DONATIONS,
  SEED_EVIDENCE,
  SEED_MILESTONES,
  SEED_ORGANIZATION_ID,
  SEED_SEAL,
  SEED_TRAINING_MODULES,
} from '../domain/mockData';
import type {
  Campaign,
  Donation,
  Milestone,
  MilestoneEvidence,
  MilestoneStatus,
  SealStatus,
  TrainingModule,
  TrainingModuleId,
  TransparencySummary,
} from '../domain/types';
import { assertSha256Hex, sha256FileHex } from './stellar/hash';
import type {
  EvidenceUploadInput,
  EvidenceUploadResult,
  RedSolidariaRepository,
} from './supabase/repository';

type DonationStatus = 'PENDING' | 'CONFIRMED';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function copy<T>(value: T): T {
  return structuredClone(value);
}

function emptySummary(): TransparencySummary {
  return {
    totalRaisedCop: 0,
    totalRaisedUsdc: 0,
    totalReleasedCop: 0,
    totalReleasedUsdc: 0,
    totalInCustodyCop: 0,
    totalInCustodyUsdc: 0,
    activeCampaigns: 0,
    releasedMilestones: 0,
  };
}

export class InMemoryDataRepository implements RedSolidariaRepository {
  readonly isSimulated = true;

  private readonly campaign: Campaign = copy(SEED_CAMPAIGN);
  private readonly milestones: Milestone[] = copy(SEED_MILESTONES);
  private readonly trainingModules: TrainingModule[] = copy(SEED_TRAINING_MODULES);
  private readonly donations: Donation[] = copy(SEED_DONATIONS);
  private readonly donationStatuses = new Map<string, DonationStatus>(
    SEED_DONATIONS.map((donation) => [donation.id, 'CONFIRMED']),
  );
  private readonly evidences = new Map<string, MilestoneEvidence>([
    [SEED_EVIDENCE.milestoneId, copy(SEED_EVIDENCE)],
  ]);
  private seal: SealStatus = copy(SEED_SEAL);

  async listCampaigns(): Promise<Campaign[]> {
    return [this.currentCampaign()];
  }

  async getCampaign(campaignId: string): Promise<Campaign | null> {
    return campaignId === SEED_CAMPAIGN_ID ? this.currentCampaign() : null;
  }

  async listMilestones(campaignId: string): Promise<Milestone[]> {
    if (campaignId !== SEED_CAMPAIGN_ID) {
      return [];
    }
    return copy(this.milestones);
  }

  async getMilestone(milestoneId: string): Promise<Milestone | null> {
    const milestone = this.milestones.find((item) => item.id === milestoneId);
    return milestone ? copy(milestone) : null;
  }

  async updateMilestoneStatus(
    milestoneId: string,
    status: MilestoneStatus,
  ): Promise<Milestone> {
    const milestone = this.milestones.find((item) => item.id === milestoneId);
    if (!milestone) {
      throw new Error(`Milestone not found: ${milestoneId}`);
    }
    milestone.status = status;
    if (status === 'RELEASED') {
      milestone.releasedAt = new Date().toISOString();
    }
    return copy(milestone);
  }

  async listTrainingModules(organizationId: string): Promise<TrainingModule[]> {
    return organizationId === SEED_ORGANIZATION_ID ? copy(this.trainingModules) : [];
  }

  async completeTrainingModule(
    organizationId: string,
    moduleId: TrainingModuleId,
  ): Promise<TrainingModule> {
    if (organizationId !== SEED_ORGANIZATION_ID) {
      throw new Error(`Organization not found: ${organizationId}`);
    }
    const module = this.trainingModules.find((item) => item.id === moduleId);
    if (!module) {
      throw new Error(`Training module not found: ${moduleId}`);
    }
    module.status = 'COMPLETED';
    module.completedAt = new Date().toISOString();
    return copy(module);
  }

  async saveEvidence(evidence: MilestoneEvidence): Promise<MilestoneEvidence> {
    assertSha256Hex(evidence.sha256Hash, 'evidence.sha256Hash');
    if (!this.milestones.some((item) => item.id === evidence.milestoneId)) {
      throw new Error(`Milestone not found: ${evidence.milestoneId}`);
    }
    this.evidences.set(evidence.milestoneId, copy(evidence));
    return copy(evidence);
  }

  async getEvidence(milestoneId: string): Promise<MilestoneEvidence | null> {
    const evidence = this.evidences.get(milestoneId);
    return evidence ? copy(evidence) : null;
  }

  async uploadEvidenceFile(input: EvidenceUploadInput): Promise<EvidenceUploadResult> {
    if (!UUID_PATTERN.test(input.campaignId) || !UUID_PATTERN.test(input.milestoneId)) {
      throw new Error('uploadEvidenceFile requires valid campaignId and milestoneId UUIDs.');
    }
    if (
      input.campaignId !== SEED_CAMPAIGN_ID
      || !this.milestones.some((item) => item.id === input.milestoneId)
    ) {
      throw new Error('The in-memory evidence adapter only supports the seeded campaign.');
    }

    const rawName =
      input.fileName
      ?? (typeof File !== 'undefined' && input.file instanceof File ? input.file.name : 'evidence.bin');
    const baseName = rawName.split(/[\\/]/).pop() ?? 'evidence.bin';
    const fileName = baseName.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
      || 'evidence.bin';
    return {
      storagePath: `simulated/${input.campaignId}/${input.milestoneId}/${fileName}`,
      fileName,
      mimeType: input.file.type || 'application/octet-stream',
      sha256Hash: await sha256FileHex(input.file),
      isSimulated: true,
    };
  }

  async recordDonation(donation: Donation): Promise<Donation> {
    if (this.donations.some((item) => item.id === donation.id)) {
      throw new Error(`Donation already exists: ${donation.id}`);
    }
    const saved = copy(donation);
    this.donations.unshift(saved);
    this.donationStatuses.set(saved.id, 'PENDING');
    return copy(saved);
  }

  async listDonations(campaignId: string): Promise<Donation[]> {
    return copy(this.donations.filter((donation) => donation.campaignId === campaignId));
  }

  async certifyDonation(donationId: string): Promise<Donation> {
    const donation = this.donations.find((item) => item.id === donationId);
    if (!donation) {
      throw new Error(`Donation not found: ${donationId}`);
    }
    donation.certificateId = donation.certificateId ?? donation.id;
    this.donationStatuses.set(donationId, 'CONFIRMED');
    return copy(donation);
  }

  async getSeal(organizationId: string): Promise<SealStatus | null> {
    return organizationId === SEED_ORGANIZATION_ID ? copy(this.seal) : null;
  }

  async issueRenovaSeal(organizationId: string, txHash: string): Promise<SealStatus> {
    if (organizationId !== SEED_ORGANIZATION_ID) {
      throw new Error(`Organization not found: ${organizationId}`);
    }
    if (!txHash.trim()) {
      throw new Error('issueRenovaSeal requires a non-empty tx hash.');
    }
    this.seal = {
      state: 'ISSUED',
      issuedAt: new Date().toISOString(),
      txHash: txHash.trim(),
    };
    return copy(this.seal);
  }

  async getTransparencySummary(campaignId?: string): Promise<TransparencySummary> {
    if (campaignId && campaignId !== SEED_CAMPAIGN_ID) {
      return emptySummary();
    }
    return this.calculateSummary();
  }

  private currentCampaign(): Campaign {
    const summary = this.calculateSummary();
    return {
      ...copy(this.campaign),
      raisedCop: summary.totalRaisedCop,
      raisedUsdc: summary.totalRaisedUsdc,
      seal: copy(this.seal),
      milestones: copy(this.milestones),
    };
  }

  private calculateSummary(): TransparencySummary {
    const confirmedDonations = this.donations.filter(
      (donation) => this.donationStatuses.get(donation.id) === 'CONFIRMED',
    );
    const releasedMilestones = this.milestones.filter(
      (milestone) => milestone.status === 'RELEASED',
    );
    const totalRaisedCop = confirmedDonations.reduce((total, donation) => total + donation.amountCop, 0);
    const totalRaisedUsdc = confirmedDonations.reduce((total, donation) => total + donation.amountUsdc, 0);
    const totalReleasedCop = releasedMilestones.reduce((total, milestone) => total + milestone.amountCop, 0);
    const totalReleasedUsdc = releasedMilestones.reduce((total, milestone) => total + milestone.amountUsdc, 0);

    return {
      totalRaisedCop,
      totalRaisedUsdc,
      totalReleasedCop,
      totalReleasedUsdc,
      totalInCustodyCop: Math.max(totalRaisedCop - totalReleasedCop, 0),
      totalInCustodyUsdc: Math.max(totalRaisedUsdc - totalReleasedUsdc, 0),
      activeCampaigns: this.campaign.status === 'ACTIVE' ? 1 : 0,
      releasedMilestones: releasedMilestones.length,
    };
  }
}
