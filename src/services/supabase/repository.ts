/**
 * Supabase implementation of the Red Solidaria `DataRepository` contract.
 *
 * SQL uses English enums whereas `src/domain` uses UI-facing unions; all
 * translation happens in the mappers below. Public reads go through
 * `v_campaign_totals` / `v_transparency_summary`, while donations and
 * evidence files stay private and protected by RLS.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { DataRepository } from '../../domain/adapters';
import type {
  Campaign,
  CampaignStatus,
  Donation,
  Milestone,
  MilestoneEvidence,
  MilestoneStatus,
  SealState,
  SealStatus,
  TrainingModule,
  TrainingModuleId,
  TransparencySummary,
} from '../../domain/types';
import { SupabaseNotConfiguredError, requireSupabaseClient } from './client';
import { assertSha256Hex, sha256FileHex } from '../stellar/hash';

/* -------------------------------------------------------------------------- */
/* Public extras beyond the domain DataRepository contract                    */
/* -------------------------------------------------------------------------- */

export interface EvidenceUploadInput {
  campaignId: string;
  milestoneId: string;
  file: File | Blob;
  fileName?: string;
}

export interface EvidenceUploadResult {
  /** Private bucket path: `{campaign_id}/{milestone_id}/{filename}`. */
  storagePath: string;
  fileName: string;
  mimeType: string;
  /** SHA-256 of the private file; the only file reference allowed on-chain. */
  sha256Hash: string;
  isSimulated: boolean;
}

export interface RedSolidariaRepository extends DataRepository {
  readonly isSimulated: boolean;
  getSeal(organizationId: string): Promise<SealStatus | null>;
  /** Uploads the private original to the `evidences` bucket and returns its hash. */
  uploadEvidenceFile(input: EvidenceUploadInput): Promise<EvidenceUploadResult>;
  /** Foundation admin RPC `certify_donation()`. */
  certifyDonation(donationId: string): Promise<Donation>;
  /** Foundation admin RPC `issue_renova_seal()`. */
  issueRenovaSeal(organizationId: string, txHash: string): Promise<SealStatus>;
}

/* -------------------------------------------------------------------------- */
/* SQL row shapes (snake_case)                                                */
/* -------------------------------------------------------------------------- */

interface OrganizationRow {
  id: string;
  name: string | null;
  seal_status: string | null;
  seal_tx_hash: string | null;
  seal_issued_at: string | null;
}

interface EvidenceRefRow {
  id: string;
  created_at?: string | null;
}

interface MilestoneRow {
  id: string;
  campaign_id: string;
  position: number;
  title: string;
  description: string | null;
  amount_cop: number | string;
  amount_usdc: number | string;
  status: string;
  tx_hash: string | null;
  released_at: string | null;
  created_at: string;
  milestone_evidences?: EvidenceRefRow[] | null;
}

interface CampaignRow {
  id: string;
  organization_id: string;
  title: string;
  description: string | null;
  location?: string | null;
  goal_amount_cop: number | string;
  goal_amount_usdc: number | string;
  status: string;
  created_at: string;
  organizations?: OrganizationRow | OrganizationRow[] | null;
  milestones?: MilestoneRow[] | null;
}

interface CampaignTotalsRow {
  campaign_id: string;
  raised_cop: number | string | null;
  raised_usdc: number | string | null;
  released_cop: number | string | null;
  released_usdc: number | string | null;
  in_custody_cop: number | string | null;
  in_custody_usdc: number | string | null;
}

interface TransparencySummaryViewRow {
  total_raised_cop: number | string | null;
  total_raised_usdc: number | string | null;
  total_released_cop: number | string | null;
  total_released_usdc: number | string | null;
  total_in_custody_cop: number | string | null;
  total_in_custody_usdc: number | string | null;
  active_campaigns: number | string | null;
}

interface TrainingModuleRow {
  id: string;
  position: number;
  title: string;
  description: string | null;
}

interface OrganizationTrainingRow {
  organization_id: string;
  module_id: string;
  status: string;
  completed_at: string | null;
  training_modules?: TrainingModuleRow | TrainingModuleRow[] | null;
}

interface EvidenceRow {
  id: string;
  milestone_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string | null;
  sha256_hash: string;
  ai_review_status: string | null;
  ai_review_summary: string | null;
  created_at: string;
  updated_at: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
}

interface DonationRow {
  id: string;
  campaign_id: string;
  donor_display_name: string | null;
  amount_cop: number | string;
  amount_usdc: number | string;
  tx_hash: string;
  certified: boolean | null;
  created_at: string;
}

/* -------------------------------------------------------------------------- */
/* Constants and helpers                                                      */
/* -------------------------------------------------------------------------- */

const EVIDENCE_BUCKET = 'evidences';

const TRAINING_SLUG_BY_POSITION: Record<number, TrainingModuleId> = {
  1: 'marketing-digital',
  2: 'formulacion',
  3: 'contabilidad',
};

const TRAINING_POSITION_BY_SLUG: Record<TrainingModuleId, number> = {
  'marketing-digital': 1,
  formulacion: 2,
  contabilidad: 3,
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toNumber(value: unknown, fallback = 0): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function firstRow<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value ?? null;
}

function extractSingle<T>(data: unknown): T | null {
  if (Array.isArray(data)) {
    return (data[0] as T | undefined) ?? null;
  }
  return data == null ? null : (data as T);
}

function mapSealState(raw: string | null | undefined): SealState {
  const normalized = (raw ?? 'none').toLowerCase();
  if (normalized === 'issued') {
    return 'ISSUED';
  }
  if (normalized === 'pending') {
    return 'PENDING';
  }
  // `none`, `revoked` and unknown values fall back to LOCKED.
  return 'LOCKED';
}

function mapSealStatus(
  row: Pick<OrganizationRow, 'seal_status' | 'seal_tx_hash' | 'seal_issued_at'> | null | undefined,
): SealStatus {
  const seal: SealStatus = { state: mapSealState(row?.seal_status) };
  if (row?.seal_issued_at) {
    seal.issuedAt = row.seal_issued_at;
  }
  if (row?.seal_tx_hash) {
    seal.txHash = row.seal_tx_hash;
  }
  return seal;
}

function mapCampaignStatus(raw: string): CampaignStatus {
  const normalized = raw.toLowerCase();
  if (normalized === 'active') {
    return 'ACTIVE';
  }
  if (normalized === 'completed' || normalized === 'cancelled') {
    return 'COMPLETED';
  }
  return 'DRAFT';
}

function mapMilestoneStatus(raw: string): MilestoneStatus {
  const normalized = raw.toUpperCase();
  if (normalized === 'RELEASED') {
    return 'RELEASED';
  }
  if (normalized === 'IN_REVIEW') {
    return 'IN_REVIEW';
  }
  // `LOCKED`, `REJECTED` and unknown values require review before release.
  return 'LOCKED';
}

function mapTrainingStatus(raw: string): 'PENDING' | 'COMPLETED' {
  return raw.toLowerCase() === 'completed' ? 'COMPLETED' : 'PENDING';
}

function mapMilestone(row: MilestoneRow): Milestone {
  const evidences = [...(row.milestone_evidences ?? [])].sort((a, b) =>
    (b.created_at ?? '').localeCompare(a.created_at ?? ''),
  );
  const milestone: Milestone = {
    id: row.id,
    campaignId: row.campaign_id,
    order: toNumber(row.position),
    title: row.title,
    deliverable: row.description ?? '',
    amountCop: toNumber(row.amount_cop),
    amountUsdc: toNumber(row.amount_usdc),
    status: mapMilestoneStatus(row.status),
  };
  if (evidences[0]?.id) {
    milestone.evidenceId = evidences[0].id;
  }
  if (row.released_at) {
    milestone.releasedAt = row.released_at;
  }
  if (row.tx_hash) {
    milestone.txHash = row.tx_hash;
  }
  return milestone;
}

function mapCampaign(row: CampaignRow, totals?: CampaignTotalsRow): Campaign {
  const organization = firstRow(row.organizations);
  const milestones = [...(row.milestones ?? [])]
    .sort((a, b) => toNumber(a.position) - toNumber(b.position))
    .map(mapMilestone);

  return {
    id: row.id,
    organizationId: row.organization_id,
    organizationName: organization?.name ?? '',
    title: row.title,
    summary: row.description ?? '',
    location: row.location ?? '',
    goalCop: toNumber(row.goal_amount_cop),
    goalUsdc: toNumber(row.goal_amount_usdc),
    raisedCop: toNumber(totals?.raised_cop),
    raisedUsdc: toNumber(totals?.raised_usdc),
    status: mapCampaignStatus(row.status),
    seal: mapSealStatus(organization),
    milestones,
    createdAt: row.created_at,
  };
}

function mapDonation(row: DonationRow): Donation {
  const donation: Donation = {
    id: row.id,
    campaignId: row.campaign_id,
    amountCop: toNumber(row.amount_cop),
    amountUsdc: toNumber(row.amount_usdc),
    txHash: row.tx_hash,
    createdAt: row.created_at,
  };
  if (row.donor_display_name) {
    donation.donorAlias = row.donor_display_name;
  }
  if (row.certified) {
    // SQL has no separate certificate id; a certified donation is its own id.
    donation.certificateId = row.id;
  }
  return donation;
}

function mapEvidence(row: EvidenceRow): MilestoneEvidence {
  const evidence: MilestoneEvidence = {
    id: row.id,
    milestoneId: row.milestone_id,
    storagePath: row.storage_path,
    fileName: row.file_name,
    mimeType: row.mime_type ?? 'application/octet-stream',
    sha256Hash: row.sha256_hash,
    uploadedAt: row.created_at,
  };

  const aiStatus = (row.ai_review_status ?? '').toUpperCase();
  if ((aiStatus === 'CLEAR' || aiStatus === 'FLAGGED') && row.ai_review_summary) {
    evidence.aiReview = {
      verdict: aiStatus === 'CLEAR' ? 'MATCH' : 'NEEDS_REVIEW',
      summary: row.ai_review_summary,
      checkedAt: row.updated_at ?? row.created_at,
    };
  }
  if (row.reviewed_at) {
    evidence.reviewedAt = row.reviewed_at;
  }
  if (row.reviewed_by) {
    evidence.reviewerId = row.reviewed_by;
  }
  return evidence;
}

/* -------------------------------------------------------------------------- */
/* Repository                                                                 */
/* -------------------------------------------------------------------------- */

export class SupabaseDataRepository implements RedSolidariaRepository {
  readonly isSimulated = false;
  private readonly clientOverride: SupabaseClient | null | undefined;

  constructor(client?: SupabaseClient | null) {
    this.clientOverride = client;
  }

  private resolveClient(): SupabaseClient {
    if (this.clientOverride !== undefined) {
      if (this.clientOverride === null) {
        throw new SupabaseNotConfiguredError();
      }
      return this.clientOverride;
    }
    return requireSupabaseClient();
  }

  async listCampaigns(): Promise<Campaign[]> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase
      .from('campaigns')
      .select(
        '*, organizations(id, name, seal_status, seal_tx_hash, seal_issued_at), milestones(*, milestone_evidences(id, created_at))',
      )
      .order('created_at', { ascending: false });
    if (error) {
      throw new Error(`listCampaigns failed: ${error.message}`);
    }

    const rows = (data ?? []) as unknown as CampaignRow[];
    if (rows.length === 0) {
      return [];
    }

    const { data: totalsData, error: totalsError } = await supabase
      .from('v_campaign_totals')
      .select('campaign_id, raised_cop, raised_usdc, released_cop, released_usdc, in_custody_cop, in_custody_usdc');
    if (totalsError) {
      throw new Error(`listCampaigns totals failed: ${totalsError.message}`);
    }

    const totals = new Map<string, CampaignTotalsRow>();
    for (const total of (totalsData ?? []) as unknown as CampaignTotalsRow[]) {
      totals.set(total.campaign_id, total);
    }
    return rows.map((row) => mapCampaign(row, totals.get(row.id)));
  }

  async getCampaign(campaignId: string): Promise<Campaign | null> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase
      .from('campaigns')
      .select(
        '*, organizations(id, name, seal_status, seal_tx_hash, seal_issued_at), milestones(*, milestone_evidences(id, created_at))',
      )
      .eq('id', campaignId)
      .maybeSingle();
    if (error) {
      throw new Error(`getCampaign failed: ${error.message}`);
    }
    if (!data) {
      return null;
    }

    const { data: totalsData, error: totalsError } = await supabase
      .from('v_campaign_totals')
      .select('campaign_id, raised_cop, raised_usdc, released_cop, released_usdc, in_custody_cop, in_custody_usdc')
      .eq('campaign_id', campaignId)
      .maybeSingle();
    if (totalsError) {
      throw new Error(`getCampaign totals failed: ${totalsError.message}`);
    }

    return mapCampaign(
      data as unknown as CampaignRow,
      (totalsData as unknown as CampaignTotalsRow | null) ?? undefined,
    );
  }

  async listMilestones(campaignId: string): Promise<Milestone[]> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase
      .from('milestones')
      .select('*, milestone_evidences(id, created_at)')
      .eq('campaign_id', campaignId)
      .order('position', { ascending: true });
    if (error) {
      throw new Error(`listMilestones failed: ${error.message}`);
    }
    return ((data ?? []) as unknown as MilestoneRow[]).map(mapMilestone);
  }

  async getMilestone(milestoneId: string): Promise<Milestone | null> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase
      .from('milestones')
      .select('*, milestone_evidences(id, created_at)')
      .eq('id', milestoneId)
      .maybeSingle();
    if (error) {
      throw new Error(`getMilestone failed: ${error.message}`);
    }
    return data ? mapMilestone(data as unknown as MilestoneRow) : null;
  }

  async updateMilestoneStatus(milestoneId: string, status: MilestoneStatus): Promise<Milestone> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase.rpc('set_milestone_status', {
      p_milestone_id: milestoneId,
      p_status: status,
      p_tx_hash: null,
    });
    if (error) {
      throw new Error(`updateMilestoneStatus failed: ${error.message}`);
    }
    const row = extractSingle<MilestoneRow>(data);
    if (!row) {
      throw new Error('updateMilestoneStatus returned no milestone.');
    }
    return mapMilestone(row);
  }

  async listTrainingModules(organizationId: string): Promise<TrainingModule[]> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase
      .from('organization_training')
      .select(
        'organization_id, module_id, status, completed_at, training_modules(id, position, title, description)',
      )
      .eq('organization_id', organizationId);
    if (error) {
      throw new Error(`listTrainingModules failed: ${error.message}`);
    }

    const entries: Array<{ position: number; module: TrainingModule }> = [];
    for (const row of (data ?? []) as unknown as OrganizationTrainingRow[]) {
      const moduleRow = firstRow(row.training_modules);
      if (!moduleRow) {
        continue;
      }
      const slug = TRAINING_SLUG_BY_POSITION[toNumber(moduleRow.position)];
      if (!slug) {
        continue;
      }
      const module: TrainingModule = {
        id: slug,
        title: moduleRow.title,
        description: moduleRow.description ?? '',
        status: mapTrainingStatus(row.status),
      };
      if (row.completed_at) {
        module.completedAt = row.completed_at;
      }
      entries.push({ position: toNumber(moduleRow.position), module });
    }
    return entries.sort((a, b) => a.position - b.position).map((entry) => entry.module);
  }

  async completeTrainingModule(
    organizationId: string,
    moduleId: TrainingModuleId,
  ): Promise<TrainingModule> {
    const supabase = this.resolveClient();
    const position = TRAINING_POSITION_BY_SLUG[moduleId];
    if (!position) {
      throw new Error(`Unknown training module: ${String(moduleId)}`);
    }

    const { data: moduleData, error: moduleError } = await supabase
      .from('training_modules')
      .select('id, position, title, description')
      .eq('position', position)
      .maybeSingle();
    if (moduleError) {
      throw new Error(`completeTrainingModule lookup failed: ${moduleError.message}`);
    }
    const moduleRow = (moduleData as unknown as TrainingModuleRow | null) ?? null;
    if (!moduleRow) {
      throw new Error(`Training module '${moduleId}' is not seeded in training_modules.`);
    }

    const completedAt = new Date().toISOString();
    const { data: saved, error } = await supabase
      .from('organization_training')
      .upsert(
        {
          organization_id: organizationId,
          module_id: moduleRow.id,
          status: 'completed',
          completed_at: completedAt,
        },
        { onConflict: 'organization_id,module_id' },
      )
      .select('completed_at')
      .maybeSingle();
    if (error) {
      throw new Error(`completeTrainingModule failed: ${error.message}`);
    }

    const savedRow = (saved as unknown as { completed_at?: string | null } | null) ?? null;
    return {
      id: moduleId,
      title: moduleRow.title,
      description: moduleRow.description ?? '',
      status: 'COMPLETED',
      completedAt: savedRow?.completed_at ?? completedAt,
    };
  }

  async saveEvidence(evidence: MilestoneEvidence): Promise<MilestoneEvidence> {
    const supabase = this.resolveClient();
    assertSha256Hex(evidence.sha256Hash, 'evidence.sha256Hash');

    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id ?? null;
    const aiStatus = evidence.aiReview
      ? evidence.aiReview.verdict === 'MATCH'
        ? 'CLEAR'
        : 'FLAGGED'
      : 'NOT_REQUESTED';

    const { data, error } = await supabase
      .from('milestone_evidences')
      .insert({
        id: evidence.id,
        milestone_id: evidence.milestoneId,
        storage_path: evidence.storagePath,
        file_name: evidence.fileName,
        mime_type: evidence.mimeType,
        sha256_hash: evidence.sha256Hash,
        submitted_by: userId,
        ai_review_status: aiStatus,
        ai_review_summary: evidence.aiReview?.summary ?? null,
        created_at: evidence.uploadedAt,
        reviewed_at: evidence.reviewedAt ?? null,
        reviewed_by: evidence.reviewerId ?? null,
      })
      .select('*')
      .single();
    if (error) {
      throw new Error(`saveEvidence failed: ${error.message}`);
    }
    return mapEvidence(data as unknown as EvidenceRow);
  }

  async getEvidence(milestoneId: string): Promise<MilestoneEvidence | null> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase
      .from('milestone_evidences')
      .select('*')
      .eq('milestone_id', milestoneId)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error) {
      throw new Error(`getEvidence failed: ${error.message}`);
    }
    const row = ((data ?? []) as unknown as EvidenceRow[])[0];
    return row ? mapEvidence(row) : null;
  }

  async uploadEvidenceFile(input: EvidenceUploadInput): Promise<EvidenceUploadResult> {
    const supabase = this.resolveClient();
    if (!UUID_PATTERN.test(input.campaignId) || !UUID_PATTERN.test(input.milestoneId)) {
      throw new Error('uploadEvidenceFile requires valid campaignId and milestoneId UUIDs.');
    }

    const rawName =
      input.fileName ?? (typeof File !== 'undefined' && input.file instanceof File ? input.file.name : 'evidence.bin');
    const baseName = rawName.split(/[\\/]/).pop() ?? 'evidence.bin';
    const safeName = baseName.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'evidence.bin';
    const storagePath = `${input.campaignId}/${input.milestoneId}/${safeName}`;
    const mimeType = input.file.type || 'application/octet-stream';
    const sha256Hash = await sha256FileHex(input.file);

    const { error } = await supabase.storage.from(EVIDENCE_BUCKET).upload(storagePath, input.file, {
      upsert: false,
      contentType: mimeType,
    });
    if (error) {
      throw new Error(`Evidence upload failed: ${error.message}`);
    }

    return { storagePath, fileName: safeName, mimeType, sha256Hash, isSimulated: false };
  }

  async recordDonation(donation: Donation): Promise<Donation> {
    const supabase = this.resolveClient();
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id ?? null;
    if (!userId) {
      throw new Error(
        'Recording a donation requires an authenticated Supabase session (RLS donor_user_id = auth.uid()).',
      );
    }

    const { data, error } = await supabase
      .from('donations')
      .insert({
        campaign_id: donation.campaignId,
        donor_user_id: userId,
        donor_display_name: donation.donorAlias ?? null,
        amount_cop: donation.amountCop,
        amount_usdc: donation.amountUsdc,
        tx_hash: donation.txHash,
        status: 'PENDING',
        certified: false,
      })
      .select('id, campaign_id, donor_display_name, amount_cop, amount_usdc, tx_hash, certified, created_at')
      .single();
    if (error) {
      throw new Error(`recordDonation failed: ${error.message}`);
    }
    return mapDonation(data as unknown as DonationRow);
  }

  async listDonations(campaignId: string): Promise<Donation[]> {
    const supabase = this.resolveClient();
    // Never select donor_email / donor_user_id: list output is UI-safe.
    const { data, error } = await supabase
      .from('donations')
      .select('id, campaign_id, donor_display_name, amount_cop, amount_usdc, tx_hash, certified, created_at')
      .eq('campaign_id', campaignId)
      .order('created_at', { ascending: false });
    if (error) {
      throw new Error(`listDonations failed: ${error.message}`);
    }
    return ((data ?? []) as unknown as DonationRow[]).map(mapDonation);
  }

  async certifyDonation(donationId: string): Promise<Donation> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase.rpc('certify_donation', { p_donation_id: donationId });
    if (error) {
      throw new Error(`certifyDonation failed: ${error.message}`);
    }
    const row = extractSingle<DonationRow>(data);
    if (!row) {
      throw new Error('certifyDonation returned no donation.');
    }
    return mapDonation(row);
  }

  async getSeal(organizationId: string): Promise<SealStatus | null> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase
      .from('organizations')
      .select('id, name, seal_status, seal_tx_hash, seal_issued_at')
      .eq('id', organizationId)
      .maybeSingle();
    if (error) {
      throw new Error(`getSeal failed: ${error.message}`);
    }
    return data ? mapSealStatus(data as unknown as OrganizationRow) : null;
  }

  async issueRenovaSeal(organizationId: string, txHash: string): Promise<SealStatus> {
    const supabase = this.resolveClient();
    const trimmedHash = txHash.trim();
    if (!trimmedHash) {
      throw new Error('issueRenovaSeal requires a non-empty tx hash.');
    }
    const { data, error } = await supabase.rpc('issue_renova_seal', {
      p_organization_id: organizationId,
      p_tx_hash: trimmedHash,
    });
    if (error) {
      throw new Error(`issueRenovaSeal failed: ${error.message}`);
    }
    const row = extractSingle<OrganizationRow>(data);
    if (!row) {
      throw new Error('issueRenovaSeal returned no organization.');
    }
    return mapSealStatus(row);
  }

  async getTransparencySummary(campaignId?: string): Promise<TransparencySummary> {
    const supabase = this.resolveClient();

    let countQuery = supabase
      .from('milestones')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'RELEASED');
    if (campaignId) {
      countQuery = countQuery.eq('campaign_id', campaignId);
    }
    const { count, error: countError } = await countQuery;
    if (countError) {
      throw new Error(`getTransparencySummary released count failed: ${countError.message}`);
    }
    const releasedMilestones = count ?? 0;

    if (campaignId) {
      const { data, error } = await supabase
        .from('v_campaign_totals')
        .select('campaign_id, raised_cop, raised_usdc, released_cop, released_usdc, in_custody_cop, in_custody_usdc')
        .eq('campaign_id', campaignId)
        .maybeSingle();
      if (error) {
        throw new Error(`getTransparencySummary campaign failed: ${error.message}`);
      }
      const row = (data as unknown as CampaignTotalsRow | null) ?? null;
      return {
        totalRaisedCop: toNumber(row?.raised_cop),
        totalRaisedUsdc: toNumber(row?.raised_usdc),
        totalReleasedCop: toNumber(row?.released_cop),
        totalReleasedUsdc: toNumber(row?.released_usdc),
        totalInCustodyCop: toNumber(row?.in_custody_cop),
        totalInCustodyUsdc: toNumber(row?.in_custody_usdc),
        activeCampaigns: row ? 1 : 0,
        releasedMilestones,
      };
    }

    const { data, error } = await supabase
      .from('v_transparency_summary')
      .select(
        'total_raised_cop, total_raised_usdc, total_released_cop, total_released_usdc, total_in_custody_cop, total_in_custody_usdc, active_campaigns',
      )
      .maybeSingle();
    if (error) {
      throw new Error(`getTransparencySummary failed: ${error.message}`);
    }
    const row = (data as unknown as TransparencySummaryViewRow | null) ?? null;
    return {
      totalRaisedCop: toNumber(row?.total_raised_cop),
      totalRaisedUsdc: toNumber(row?.total_raised_usdc),
      totalReleasedCop: toNumber(row?.total_released_cop),
      totalReleasedUsdc: toNumber(row?.total_released_usdc),
      totalInCustodyCop: toNumber(row?.total_in_custody_cop),
      totalInCustodyUsdc: toNumber(row?.total_in_custody_usdc),
      activeCampaigns: toNumber(row?.active_campaigns),
      releasedMilestones,
    };
  }
}

export function createSupabaseRepository(client?: SupabaseClient | null): SupabaseDataRepository {
  return new SupabaseDataRepository(client);
}
