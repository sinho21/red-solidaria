import {
  SEED_CAMPAIGN,
  SEED_CAMPAIGN_ID,
  SEED_DONATIONS,
  SEED_EVIDENCE,
  SEED_ORGANIZATION_ID,
  SEED_SEAL,
  SEED_TRAINING_MODULES,
} from '../domain/mockData';
import type {
  AdminDonation,
  AdminOrganization,
  Campaign,
  Donation,
  DonationCertificate,
  DonationStatus,
  EscrowAuditRecord,
  KycStatus,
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
import { assertSha256Hex, sha256FileHex, sha256Hex } from './stellar/hash';
import type {
  EvidenceUploadInput,
  EvidenceUploadResult,
  RedSolidariaRepository,
} from './supabase/repository';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SEED_CERTIFICATE_CODE = 'RS-CERT-A1B2C3D4E5F60718';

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

function makeId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export class InMemoryDataRepository implements RedSolidariaRepository {
  readonly isSimulated = true;

  private readonly campaigns: Campaign[] = [copy(SEED_CAMPAIGN)];
  private readonly trainingModules: TrainingModule[] = copy(SEED_TRAINING_MODULES);
  private readonly donations: Donation[] = copy(SEED_DONATIONS);
  private readonly donationStatuses = new Map<string, DonationStatus>(
    SEED_DONATIONS.map((donation) => [donation.id, 'CONFIRMED']),
  );
  private readonly donationKyc = new Map<string, KycStatus>(
    SEED_DONATIONS.map((donation, index) => [
      donation.id,
      index === 0 ? 'VERIFIED' : 'PENDING',
    ]),
  );
  private readonly evidences: MilestoneEvidence[] = [copy(SEED_EVIDENCE)];
  private readonly certificates: DonationCertificate[] = [
    {
      id: 'cert-seed-0001',
      donationId: SEED_DONATIONS[0].id,
      certificateCode: SEED_CERTIFICATE_CODE,
      campaignId: SEED_CAMPAIGN_ID,
      amountCop: SEED_DONATIONS[0].amountCop,
      amountUsdc: SEED_DONATIONS[0].amountUsdc,
      donationTxHash: SEED_DONATIONS[0].txHash,
      technicalHash: 'b'.repeat(64),
      issuedAt: SEED_DONATIONS[0].createdAt,
    },
  ];
  private seal: SealStatus = copy(SEED_SEAL);

  async listCampaigns(): Promise<Campaign[]> {
    return this.campaigns.map((campaign) => this.currentCampaign(campaign));
  }

  async getCampaign(campaignId: string): Promise<Campaign | null> {
    const campaign = this.campaigns.find((item) => item.id === campaignId);
    return campaign ? this.currentCampaign(campaign) : null;
  }

  async saveCampaign(input: SaveCampaignInput): Promise<Campaign> {
    if (!input.title.trim()) {
      throw new Error('saveCampaign requires a title.');
    }
    if (!Number.isFinite(input.goalCop) || input.goalCop <= 0) {
      throw new Error('saveCampaign requires a positive goalCop.');
    }
    if (!Array.isArray(input.milestones) || input.milestones.length === 0) {
      throw new Error('saveCampaign requires at least one milestone.');
    }
    const milestoneSum = input.milestones.reduce((total, item) => total + item.amountCop, 0);
    if (Math.abs(milestoneSum - input.goalCop) > 1) {
      throw new Error('Milestone amounts must add up to the campaign goal.');
    }

    const existing = input.id
      ? this.campaigns.find((campaign) => campaign.id === input.id)
      : undefined;
    const nextMilestones: Milestone[] = [...input.milestones]
      .sort((a, b) => a.order - b.order)
      .map((item) => ({
        id: item.id ?? makeId('milestone'),
        campaignId: existing?.id ?? input.id ?? makeId('campaign'),
        order: item.order,
        title: item.title.trim(),
        deliverable: item.deliverable.trim(),
        amountCop: item.amountCop,
        amountUsdc: item.amountUsdc,
        status: 'LOCKED',
      }));

    if (existing) {
      existing.title = input.title.trim();
      existing.summary = input.summary.trim();
      existing.location = input.location?.trim() ?? existing.location;
      existing.goalCop = input.goalCop;
      existing.goalUsdc = input.goalUsdc;
      if (input.status) {
        existing.status = input.status;
      }
      // Preserve existing milestone status when the id still exists.
      existing.milestones = nextMilestones.map((milestone) => {
        const previous = existing.milestones.find((item) => item.id === milestone.id);
        return previous
          ? {
              ...milestone,
              status: previous.status,
              ...(previous.txHash ? { txHash: previous.txHash } : {}),
              ...(previous.releasedAt ? { releasedAt: previous.releasedAt } : {}),
            }
          : milestone;
      });
      return this.currentCampaign(existing);
    }

    const campaignId = input.id ?? nextMilestones[0].campaignId;
    const organization = await this.listOrganizations();
    const organizationName =
      organization.find((item) => item.id === input.organizationId)?.name
      ?? SEED_CAMPAIGN.organizationName;
    const created: Campaign = {
      id: campaignId,
      organizationId: input.organizationId,
      organizationName,
      title: input.title.trim(),
      summary: input.summary.trim(),
      location: input.location?.trim() || 'Atlántico, Colombia',
      goalCop: input.goalCop,
      goalUsdc: input.goalUsdc,
      raisedCop: 0,
      raisedUsdc: 0,
      status: input.status ?? 'ACTIVE',
      seal: copy(this.seal),
      milestones: nextMilestones.map((milestone) => ({ ...milestone, campaignId })),
      createdAt: new Date().toISOString(),
    };
    this.campaigns.unshift(created);
    return this.currentCampaign(created);
  }

  async listMilestones(campaignId: string): Promise<Milestone[]> {
    const campaign = this.campaigns.find((item) => item.id === campaignId);
    return campaign ? copy(campaign.milestones) : [];
  }

  async getMilestone(milestoneId: string): Promise<Milestone | null> {
    for (const campaign of this.campaigns) {
      const milestone = campaign.milestones.find((item) => item.id === milestoneId);
      if (milestone) {
        return copy(milestone);
      }
    }
    return null;
  }

  async updateMilestoneStatus(
    milestoneId: string,
    status: MilestoneStatus,
    txHash?: string,
  ): Promise<Milestone> {
    const milestone = this.findMilestone(milestoneId);
    if (!milestone) {
      throw new Error(`Milestone not found: ${milestoneId}`);
    }
    milestone.status = status;
    if (txHash?.trim()) {
      milestone.txHash = txHash.trim();
    }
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
    if (!this.findMilestone(evidence.milestoneId)) {
      throw new Error(`Milestone not found: ${evidence.milestoneId}`);
    }
    const index = this.evidences.findIndex((item) => item.id === evidence.id);
    if (index >= 0) {
      this.evidences[index] = copy(evidence);
    } else {
      this.evidences.unshift(copy(evidence));
    }
    return copy(evidence);
  }

  async getEvidence(milestoneId: string): Promise<MilestoneEvidence | null> {
    const evidence = this.evidences.find((item) => item.milestoneId === milestoneId);
    return evidence ? copy(evidence) : null;
  }

  async listEvidences(campaignId?: string): Promise<MilestoneEvidence[]> {
    if (!campaignId) {
      return copy(this.evidences);
    }
    const milestoneIds = new Set(
      (this.campaigns.find((item) => item.id === campaignId)?.milestones ?? []).map(
        (milestone) => milestone.id,
      ),
    );
    return copy(this.evidences.filter((item) => milestoneIds.has(item.milestoneId)));
  }

  async uploadEvidenceFile(input: EvidenceUploadInput): Promise<EvidenceUploadResult> {
    if (!UUID_PATTERN.test(input.campaignId) || !UUID_PATTERN.test(input.milestoneId)) {
      throw new Error('uploadEvidenceFile requires valid campaignId and milestoneId UUIDs.');
    }
    if (
      !this.campaigns.some((item) => item.id === input.campaignId)
      || !this.findMilestone(input.milestoneId)
    ) {
      throw new Error('The in-memory evidence adapter only supports known campaigns and milestones.');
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

  async submitEvidence(input: SubmitEvidenceInput): Promise<MilestoneEvidence> {
    const upload = await this.uploadEvidenceFile({
      campaignId: input.campaignId,
      milestoneId: input.milestoneId,
      file: input.file,
      fileName: input.fileName,
    });
    return this.saveEvidence({
      id: makeId('evidence'),
      milestoneId: input.milestoneId,
      storagePath: upload.storagePath,
      fileName: upload.fileName,
      mimeType: upload.mimeType,
      sha256Hash: upload.sha256Hash,
      uploadedAt: new Date().toISOString(),
    });
  }

  async reviewEvidence(input: ReviewEvidenceInput): Promise<MilestoneEvidence> {
    const evidence = this.evidences.find((item) => item.id === input.evidenceId);
    if (!evidence) {
      throw new Error(`Evidence not found: ${input.evidenceId}`);
    }
    evidence.reviewedAt = new Date().toISOString();
    evidence.reviewerId = 'simulated-admin';
    return copy(evidence);
  }

  async saveEvidenceAiReview(
    evidenceId: string,
    verdict: 'MATCH' | 'NEEDS_REVIEW',
    summary: string,
  ): Promise<MilestoneEvidence> {
    const evidence = this.evidences.find((item) => item.id === evidenceId);
    if (!evidence) {
      throw new Error(`Evidence not found: ${evidenceId}`);
    }
    evidence.aiReview = {
      verdict,
      summary,
      checkedAt: new Date().toISOString(),
    };
    return copy(evidence);
  }

  async recordDonation(donation: Donation): Promise<Donation> {
    if (this.donations.some((item) => item.id === donation.id)) {
      throw new Error(`Donation already exists: ${donation.id}`);
    }
    const saved = copy(donation);
    this.donations.unshift(saved);
    this.donationStatuses.set(saved.id, 'PENDING');
    this.donationKyc.set(saved.id, 'PENDING');
    return copy(saved);
  }

  async listDonations(campaignId: string): Promise<Donation[]> {
    return copy(this.donations.filter((donation) => donation.campaignId === campaignId));
  }

  async getDonationsAdmin(campaignId?: string): Promise<AdminDonation[]> {
    return this.donations
      .filter((donation) => !campaignId || donation.campaignId === campaignId)
      .map((donation) => this.toAdminDonation(donation));
  }

  async approveKyc(donationId: string): Promise<AdminDonation> {
    const donation = this.donations.find((item) => item.id === donationId);
    if (!donation) {
      throw new Error(`Donation not found: ${donationId}`);
    }
    this.donationKyc.set(donationId, 'VERIFIED');
    return this.toAdminDonation(donation);
  }

  async issueCertificate(donationId: string): Promise<DonationCertificate> {
    const donation = this.donations.find((item) => item.id === donationId);
    if (!donation) {
      throw new Error(`Donation not found: ${donationId}`);
    }
    const existing = this.certificates.find((cert) => cert.donationId === donationId);
    if (existing) {
      return copy(existing);
    }
    const technicalHash = await sha256Hex(
      `${donation.id}|${donation.campaignId}|${donation.txHash}|${donation.amountCop}|${donation.amountUsdc}`,
    );
    const certificate: DonationCertificate = {
      id: makeId('cert'),
      donationId: donation.id,
      certificateCode: `RS-CERT-${technicalHash.slice(0, 16).toUpperCase()}`,
      campaignId: donation.campaignId,
      amountCop: donation.amountCop,
      amountUsdc: donation.amountUsdc,
      donationTxHash: donation.txHash,
      technicalHash,
      issuedAt: new Date().toISOString(),
    };
    this.certificates.push(certificate);
    this.donationStatuses.set(donation.id, 'CONFIRMED');
    donation.certificateId = certificate.id;
    return copy(certificate);
  }

  async verifyCertificate(certificateCode: string): Promise<DonationCertificate | null> {
    const code = certificateCode.trim().toUpperCase();
    if (!code) {
      return null;
    }
    const certificate = this.certificates.find((item) => item.certificateCode === code);
    if (!certificate) {
      return null;
    }
    // Public verification never exposes the donation id.
    return { ...copy(certificate), donationId: '' };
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

  async listOrganizations(): Promise<AdminOrganization[]> {
    const completed = this.trainingModules.filter((module) => module.status === 'COMPLETED').length;
    const seedCampaign = this.campaigns.find((item) => item.id === SEED_CAMPAIGN_ID);
    const activeCampaigns = this.campaigns.filter((item) => item.status === 'ACTIVE').length;
    return [
      {
        id: SEED_ORGANIZATION_ID,
        name: seedCampaign?.organizationName ?? SEED_CAMPAIGN.organizationName,
        location: seedCampaign?.location ?? SEED_CAMPAIGN.location,
        seal: copy(this.seal),
        trainingCompleted: completed,
        trainingTotal: this.trainingModules.length,
        activeCampaigns,
        status: 'ACTIVE',
      },
    ];
  }

  async getEscrowAudit(): Promise<EscrowAuditRecord[]> {
    const records: EscrowAuditRecord[] = [];
    for (const campaign of this.campaigns) {
      for (const milestone of campaign.milestones) {
        records.push({
          id: `audit-${milestone.id}`,
          escrowId: `escrow-${campaign.id}`,
          campaignId: campaign.id,
          campaignTitle: campaign.title,
          milestoneId: milestone.id,
          milestoneTitle: milestone.title,
          deliverable: milestone.deliverable,
          amountCop: milestone.amountCop,
          amountUsdc: milestone.amountUsdc,
          status: milestone.status,
          ...(milestone.txHash ? { txHash: milestone.txHash } : {}),
          ...(milestone.releasedAt ? { releasedAt: milestone.releasedAt } : {}),
        });
      }
    }
    return records;
  }

  async getTransparencySummary(campaignId?: string): Promise<TransparencySummary> {
    if (campaignId) {
      const campaign = this.campaigns.find((item) => item.id === campaignId);
      return campaign ? this.calculateSummary(campaign) : emptySummary();
    }
    return this.campaigns.reduce<TransparencySummary>(
      (total, campaign) => {
        const summary = this.calculateSummary(campaign);
        return {
          totalRaisedCop: total.totalRaisedCop + summary.totalRaisedCop,
          totalRaisedUsdc: total.totalRaisedUsdc + summary.totalRaisedUsdc,
          totalReleasedCop: total.totalReleasedCop + summary.totalReleasedCop,
          totalReleasedUsdc: total.totalReleasedUsdc + summary.totalReleasedUsdc,
          totalInCustodyCop: total.totalInCustodyCop + summary.totalInCustodyCop,
          totalInCustodyUsdc: total.totalInCustodyUsdc + summary.totalInCustodyUsdc,
          activeCampaigns: total.activeCampaigns + summary.activeCampaigns,
          releasedMilestones: total.releasedMilestones + summary.releasedMilestones,
        };
      },
      emptySummary(),
    );
  }

  private findMilestone(milestoneId: string): Milestone | undefined {
    for (const campaign of this.campaigns) {
      const milestone = campaign.milestones.find((item) => item.id === milestoneId);
      if (milestone) {
        return milestone;
      }
    }
    return undefined;
  }

  private toAdminDonation(donation: Donation): AdminDonation {
    const certificate = this.certificates.find((cert) => cert.donationId === donation.id);
    return {
      ...copy(donation),
      donorAlias: donation.donorAlias?.trim() || 'Amigo de Renova',
      status: this.donationStatuses.get(donation.id) ?? 'PENDING',
      kycStatus: this.donationKyc.get(donation.id) ?? 'PENDING',
      certificateStatus: certificate ? 'ISSUED' : 'PENDING',
      ...(certificate ? { certificateCode: certificate.certificateCode } : {}),
    };
  }

  private currentCampaign(campaign: Campaign): Campaign {
    const summary = this.calculateSummary(campaign);
    return {
      ...copy(campaign),
      raisedCop: summary.totalRaisedCop,
      raisedUsdc: summary.totalRaisedUsdc,
      seal: campaign.id === SEED_CAMPAIGN_ID ? copy(this.seal) : copy(campaign.seal),
      milestones: copy(campaign.milestones),
    };
  }

  private calculateSummary(campaign: Campaign): TransparencySummary {
    const confirmedDonations = this.donations.filter(
      (donation) =>
        donation.campaignId === campaign.id
        && this.donationStatuses.get(donation.id) === 'CONFIRMED',
    );
    const releasedMilestones = campaign.milestones.filter(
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
      activeCampaigns: campaign.status === 'ACTIVE' ? 1 : 0,
      releasedMilestones: releasedMilestones.length,
    };
  }
}
