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
  AdminDonation,
  AdminOrganization,
  Campaign,
  CampaignStatus,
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
  SealState,
  SealStatus,
  SubmitEvidenceInput,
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
  milestone_id?: string;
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
  file_name: string | null;
  mime_type?: string | null;
  sha256_hash?: string | null;
  file_hash?: string | null;
  hash?: string | null;
  ai_review_status: string | null;
  ai_review_summary: string | null;
  created_at?: string | null;
  uploaded_at?: string | null;
  updated_at?: string | null;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
}

interface DonationRow {
  id: string;
  campaign_id: string;
  donor_display_name: string | null;
  amount_cop: number | string;
  amount_usdc: number | string;
  tx_hash: string;
  certified: boolean | null;
  certified_at?: string | null;
  status?: string | null;
  kyc_status?: string | null;
  created_at: string;
}

interface CertificateRow {
  id: string;
  donation_id: string;
  certificate_code: string;
  campaign_id: string;
  amount_cop: number | string;
  amount_usdc: number | string;
  donation_tx_hash: string;
  technical_hash: string;
  issued_at: string;
}

interface PublicCertificateRow {
  certificate_code: string;
  issued_at: string;
  amount_cop: number | string;
  amount_usdc: number | string;
  campaign_id: string;
  campaign_title?: string | null;
  donation_tx_hash: string;
  technical_hash: string;
}

interface OrganizationListRow {
  id: string;
  name: string | null;
  seal_status: string | null;
  seal_tx_hash: string | null;
  seal_issued_at: string | null;
}

/* -------------------------------------------------------------------------- */
/* Constants and helpers                                                      */
/* -------------------------------------------------------------------------- */

const EVIDENCE_BUCKET = 'evidences';

const MIME_TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
};

function resolveEvidenceMimeType(mimeType: unknown, fileName: string | null | undefined): string {
  const extension = (fileName ?? '').split(/[\\/]/).pop()?.split('.').pop()?.toLowerCase() ?? '';
  const fromExtension = MIME_TYPE_BY_EXTENSION[extension] ?? null;
  if (typeof mimeType === 'string') {
    const normalized = mimeType.trim().toLowerCase();
    if (normalized && normalized !== 'application/octet-stream') {
      return normalized;
    }
  }
  return fromExtension ?? 'application/octet-stream';
}

function validTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || /^0+$/.test(trimmed)) {
    return null;
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime()) || date.getTime() <= 0) {
    return null;
  }
  return trimmed;
}

function resolveEvidenceHash(
  row: Pick<EvidenceRow, 'sha256_hash' | 'file_hash' | 'hash'>,
): string {
  for (const candidate of [row.sha256_hash, row.file_hash, row.hash]) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim().replace(/^0x/i, '').toLowerCase();
    }
  }
  return '';
}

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

function mapKycStatus(raw: string | null | undefined): KycStatus {
  const normalized = (raw ?? 'PENDING').toUpperCase();
  if (normalized === 'APPROVED' || normalized === 'VERIFIED') {
    return 'VERIFIED';
  }
  if (normalized === 'REJECTED') {
    return 'REJECTED';
  }
  return 'PENDING';
}

function mapDonationStatus(raw: string | null | undefined): DonationStatus {
  const normalized = (raw ?? 'PENDING').toUpperCase();
  if (normalized === 'CONFIRMED') {
    return 'CONFIRMED';
  }
  if (normalized === 'REFUNDED') {
    return 'REFUNDED';
  }
  return 'PENDING';
}

function mapAdminDonation(
  row: DonationRow,
  certificateCode?: string | null,
): AdminDonation {
  const base = mapDonation(row);
  return {
    ...base,
    donorAlias: row.donor_display_name?.trim() || 'Amigo de Renova',
    status: mapDonationStatus(row.status),
    kycStatus: mapKycStatus(row.kyc_status),
    certificateStatus: row.certified || certificateCode ? 'ISSUED' : 'PENDING',
    ...(certificateCode ? { certificateCode } : {}),
  };
}

function mapCertificate(row: CertificateRow): DonationCertificate {
  return {
    id: row.id,
    donationId: row.donation_id,
    certificateCode: row.certificate_code,
    campaignId: row.campaign_id,
    amountCop: toNumber(row.amount_cop),
    amountUsdc: toNumber(row.amount_usdc),
    donationTxHash: row.donation_tx_hash,
    technicalHash: row.technical_hash,
    issuedAt: row.issued_at,
  };
}

function mapPublicCertificate(row: PublicCertificateRow): DonationCertificate {
  return {
    id: row.certificate_code,
    donationId: '',
    certificateCode: row.certificate_code,
    campaignId: row.campaign_id,
    amountCop: toNumber(row.amount_cop),
    amountUsdc: toNumber(row.amount_usdc),
    donationTxHash: row.donation_tx_hash,
    technicalHash: row.technical_hash,
    issuedAt: row.issued_at,
  };
}

function mapEvidence(row: EvidenceRow): MilestoneEvidence {
  const fileName = row.file_name ?? '';
  const uploadedAt =
    validTimestamp(row.uploaded_at) ??
    validTimestamp(row.created_at) ??
    validTimestamp(row.updated_at) ??
    '';
  const evidence: MilestoneEvidence = {
    id: row.id,
    milestoneId: row.milestone_id,
    storagePath: row.storage_path,
    fileName,
    mimeType: resolveEvidenceMimeType(row.mime_type, fileName),
    sha256Hash: resolveEvidenceHash(row),
    uploadedAt,
  };

  const aiStatus = (row.ai_review_status ?? '').toUpperCase();
  if ((aiStatus === 'CLEAR' || aiStatus === 'FLAGGED') && row.ai_review_summary) {
    evidence.aiReview = {
      verdict: aiStatus === 'CLEAR' ? 'MATCH' : 'NEEDS_REVIEW',
      summary: row.ai_review_summary,
      checkedAt: validTimestamp(row.updated_at) ?? uploadedAt,
    };
  }
  const reviewedAt = validTimestamp(row.reviewed_at);
  if (reviewedAt) {
    evidence.reviewedAt = reviewedAt;
  }
  if (row.reviewed_by) {
    evidence.reviewerId = row.reviewed_by;
  }
  return evidence;
}

/**
 * Reads the authenticated user's role strictly from `public.profiles` (never
 * from client-writable `user_metadata`). Returns `null` when unauthenticated.
 */
async function getAuthenticatedProfile(
  supabase: SupabaseClient,
): Promise<{ userId: string; role: string | null; organizationId: string | null } | null> {
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session?.user) {
      return null;
    }
    const userId = sessionData.session.user.id;
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, organization_id')
      .eq('id', userId)
      .maybeSingle();
    if (profileError || !profile) {
      return { userId, role: null, organizationId: null };
    }
    const row = profile as { role?: string | null; organization_id?: string | null };
    return {
      userId,
      role: typeof row.role === 'string' ? row.role.toLowerCase() : null,
      organizationId: typeof row.organization_id === 'string' ? row.organization_id : null,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves the caller's `organization_id` from `auth.uid()`:
 * first `profiles.organization_id`, then `organizations.owner_id`.
 */
async function resolveOrganizationIdFromAuth(
  supabase: SupabaseClient,
): Promise<{ userId: string; role: string | null; organizationId: string | null } | null> {
  const profile = await getAuthenticatedProfile(supabase);
  if (!profile) {
    return null;
  }
  if (profile.organizationId) {
    return profile;
  }
  try {
    const { data: ownedOrg, error: ownedOrgError } = await supabase
      .from('organizations')
      .select('id')
      .eq('owner_id', profile.userId)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (ownedOrgError || !ownedOrg) {
      return profile;
    }
    return {
      ...profile,
      organizationId: (ownedOrg as { id: string }).id,
    };
  } catch {
    return profile;
  }
}

/**
 * `milestone_evidences` is a private table. Only authenticated foundation
 * admins or organization owners may read it; public visitors get milestones
 * without evidence references instead of a `permission denied` error.
 */
async function hasPrivateEvidenceAccess(supabase: SupabaseClient): Promise<boolean> {
  const profile = await getAuthenticatedProfile(supabase);
  if (!profile) {
    return false;
  }
  return profile.role === 'foundation_admin' || profile.role === 'organization';
}

async function fetchEvidenceRefsByMilestone(
  supabase: SupabaseClient,
  milestoneIds: string[],
): Promise<Map<string, EvidenceRefRow[]>> {
  const map = new Map<string, EvidenceRefRow[]>();
  if (milestoneIds.length === 0) {
    return map;
  }
  try {
    const { data, error } = await supabase
      .from('milestone_evidences')
      .select('id, milestone_id, created_at')
      .in('milestone_id', milestoneIds)
      .order('created_at', { ascending: false });
    if (error) {
      return map;
    }
    for (const row of (data ?? []) as unknown as EvidenceRefRow[]) {
      if (!row.milestone_id) {
        continue;
      }
      const list = map.get(row.milestone_id) ?? [];
      list.push(row);
      map.set(row.milestone_id, list);
    }
  } catch {
    return map;
  }
  return map;
}

async function attachEvidenceRefsToCampaignRows(
  supabase: SupabaseClient,
  rows: CampaignRow[],
): Promise<CampaignRow[]> {
  if (rows.length === 0 || !(await hasPrivateEvidenceAccess(supabase))) {
    return rows;
  }
  const milestoneIds = rows.flatMap((row) => (row.milestones ?? []).map((milestone) => milestone.id));
  if (milestoneIds.length === 0) {
    return rows;
  }
  const refs = await fetchEvidenceRefsByMilestone(supabase, milestoneIds);
  if (refs.size === 0) {
    return rows;
  }
  return rows.map((row) => ({
    ...row,
    milestones: row.milestones?.map((milestone) => ({
      ...milestone,
      milestone_evidences: refs.get(milestone.id) ?? [],
    })),
  }));
}

async function attachEvidenceRefsToMilestoneRows(
  supabase: SupabaseClient,
  rows: MilestoneRow[],
): Promise<MilestoneRow[]> {
  if (rows.length === 0 || !(await hasPrivateEvidenceAccess(supabase))) {
    return rows;
  }
  const refs = await fetchEvidenceRefsByMilestone(
    supabase,
    rows.map((row) => row.id),
  );
  if (refs.size === 0) {
    return rows;
  }
  return rows.map((row) => ({
    ...row,
    milestone_evidences: refs.get(row.id) ?? [],
  }));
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
        '*, organizations(id, name, seal_status, seal_tx_hash, seal_issued_at), milestones(*)',
      )
      .order('created_at', { ascending: false });
    if (error) {
      throw new Error(`listCampaigns failed: ${error.message}`);
    }

    let rows = (data ?? []) as unknown as CampaignRow[];
    if (rows.length === 0) {
      return [];
    }

    rows = await attachEvidenceRefsToCampaignRows(supabase, rows);

    const { data: totalsData, error: totalsError } = await supabase
      .from('v_campaign_totals')
      .select('campaign_id, raised_cop, raised_usdc, released_cop, released_usdc, in_custody_cop, in_custody_usdc');

    const totals = new Map<string, CampaignTotalsRow>();
    if (!totalsError) {
      for (const total of (totalsData ?? []) as unknown as CampaignTotalsRow[]) {
        totals.set(total.campaign_id, total);
      }
    }
    return rows.map((row) => mapCampaign(row, totals.get(row.id)));
  }

  async getCampaign(campaignId: string): Promise<Campaign | null> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase
      .from('campaigns')
      .select(
        '*, organizations(id, name, seal_status, seal_tx_hash, seal_issued_at), milestones(*)',
      )
      .eq('id', campaignId)
      .maybeSingle();
    if (error) {
      throw new Error(`getCampaign failed: ${error.message}`);
    }
    if (!data) {
      return null;
    }

    const [row] = await attachEvidenceRefsToCampaignRows(supabase, [
      data as unknown as CampaignRow,
    ]);

    const { data: totalsData, error: totalsError } = await supabase
      .from('v_campaign_totals')
      .select('campaign_id, raised_cop, raised_usdc, released_cop, released_usdc, in_custody_cop, in_custody_usdc')
      .eq('campaign_id', campaignId)
      .maybeSingle();

    return mapCampaign(
      row ?? (data as unknown as CampaignRow),
      totalsError ? undefined : ((totalsData as unknown as CampaignTotalsRow | null) ?? undefined),
    );
  }

  async listMilestones(campaignId: string): Promise<Milestone[]> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase
      .from('milestones')
      .select('*')
      .eq('campaign_id', campaignId)
      .order('position', { ascending: true });
    if (error) {
      throw new Error(`listMilestones failed: ${error.message}`);
    }
    const rows = await attachEvidenceRefsToMilestoneRows(
      supabase,
      (data ?? []) as unknown as MilestoneRow[],
    );
    return rows.map(mapMilestone);
  }

  async getMilestone(milestoneId: string): Promise<Milestone | null> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase
      .from('milestones')
      .select('*')
      .eq('id', milestoneId)
      .maybeSingle();
    if (error) {
      throw new Error(`getMilestone failed: ${error.message}`);
    }
    if (!data) {
      return null;
    }
    const [row] = await attachEvidenceRefsToMilestoneRows(supabase, [
      data as unknown as MilestoneRow,
    ]);
    return mapMilestone(row ?? (data as unknown as MilestoneRow));
  }

  async updateMilestoneStatus(
    milestoneId: string,
    status: MilestoneStatus,
    txHash?: string,
  ): Promise<Milestone> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase.rpc('set_milestone_status', {
      p_milestone_id: milestoneId,
      p_status: status,
      p_tx_hash: txHash?.trim() || null,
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
    const { data: catalogData, error: catalogError } = await supabase
      .from('training_modules')
      .select('id, position, title, description')
      .order('position', { ascending: true });
    if (catalogError) {
      throw new Error(`listTrainingModules failed: ${catalogError.message}`);
    }
    const catalog = (catalogData ?? []) as unknown as TrainingModuleRow[];
    if (catalog.length === 0) {
      return [];
    }

    const authProfile = await resolveOrganizationIdFromAuth(supabase);
    const effectiveOrgId =
      authProfile?.role === 'foundation_admin' && organizationId
        ? organizationId
        : authProfile?.organizationId ?? '';

    const progressByModuleId = new Map<string, { status: string; completed_at: string | null }>();
    if (
      effectiveOrgId &&
      authProfile &&
      (authProfile.role === 'foundation_admin' || authProfile.role === 'organization')
    ) {
      const { data: progressData, error: progressError } = await supabase
        .from('organization_training')
        .select('organization_id, module_id, status, completed_at')
        .eq('organization_id', effectiveOrgId);
      if (!progressError) {
        for (const row of (progressData ?? []) as unknown as OrganizationTrainingRow[]) {
          progressByModuleId.set(row.module_id, {
            status: row.status,
            completed_at: row.completed_at,
          });
        }
      }
    }

    const modules: TrainingModule[] = [];
    for (const moduleRow of catalog) {
      const slug = TRAINING_SLUG_BY_POSITION[toNumber(moduleRow.position)];
      if (!slug) {
        continue;
      }
      const progress = progressByModuleId.get(moduleRow.id);
      const module: TrainingModule = {
        id: slug,
        title: moduleRow.title,
        description: moduleRow.description ?? '',
        status: progress ? mapTrainingStatus(progress.status) : 'PENDING',
      };
      if (progress?.completed_at) {
        module.completedAt = progress.completed_at;
      }
      modules.push(module);
    }
    return modules;
  }

  async completeTrainingModule(
    organizationId: string,
    moduleId: TrainingModuleId,
  ): Promise<TrainingModule> {
    const supabase = this.resolveClient();
    const authProfile = await resolveOrganizationIdFromAuth(supabase);
    if (!authProfile) {
      throw new Error('Debes iniciar sesión para registrar el avance de formación.');
    }
    const effectiveOrgId =
      authProfile.role === 'foundation_admin' && organizationId
        ? organizationId
        : authProfile.organizationId ?? '';
    if (!effectiveOrgId) {
      throw new Error(
        'Tu cuenta no tiene una organización vinculada para registrar la formación.',
      );
    }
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
          organization_id: effectiveOrgId,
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
    if (!(await hasPrivateEvidenceAccess(supabase))) {
      return null;
    }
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

  async listEvidences(campaignId?: string): Promise<MilestoneEvidence[]> {
    const supabase = this.resolveClient();
    if (!(await hasPrivateEvidenceAccess(supabase))) {
      return [];
    }
    let query = supabase
      .from('milestone_evidences')
      .select('*')
      .order('created_at', { ascending: false });
    if (campaignId) {
      const { data: milestoneRows, error: milestoneError } = await supabase
        .from('milestones')
        .select('id')
        .eq('campaign_id', campaignId);
      if (milestoneError) {
        return [];
      }
      const ids = ((milestoneRows ?? []) as Array<{ id: string }>).map((row) => row.id);
      if (ids.length === 0) {
        return [];
      }
      query = query.in('milestone_id', ids);
    }
    const { data, error } = await query;
    if (error) {
      return [];
    }
    return ((data ?? []) as unknown as EvidenceRow[]).map(mapEvidence);
  }

  async submitEvidence(input: SubmitEvidenceInput): Promise<MilestoneEvidence> {
    const upload = await this.uploadEvidenceFile({
      campaignId: input.campaignId,
      milestoneId: input.milestoneId,
      file: input.file,
      fileName: input.fileName,
    });
    const evidenceId =
      typeof globalThis.crypto?.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : `ev-${Date.now()}`;
    return this.saveEvidence({
      id: evidenceId,
      milestoneId: input.milestoneId,
      storagePath: upload.storagePath,
      fileName: upload.fileName,
      mimeType: upload.mimeType,
      sha256Hash: upload.sha256Hash,
      uploadedAt: new Date().toISOString(),
    });
  }

  async reviewEvidence(input: ReviewEvidenceInput): Promise<MilestoneEvidence> {
    const supabase = this.resolveClient();
    const { data: userData } = await supabase.auth.getUser();
    const reviewerId = userData.user?.id ?? null;
    const { data, error } = await supabase
      .from('milestone_evidences')
      .update({
        review_status: input.decision,
        review_notes: input.notes.trim() || null,
        reviewed_by: reviewerId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', input.evidenceId)
      .select('*')
      .single();
    if (error) {
      throw new Error(`reviewEvidence failed: ${error.message}`);
    }
    return mapEvidence(data as unknown as EvidenceRow);
  }

  async saveEvidenceAiReview(
    evidenceId: string,
    verdict: 'MATCH' | 'NEEDS_REVIEW',
    summary: string,
  ): Promise<MilestoneEvidence> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase
      .from('milestone_evidences')
      .update({
        ai_review_status: verdict === 'MATCH' ? 'CLEAR' : 'FLAGGED',
        ai_review_summary: summary,
      })
      .eq('id', evidenceId)
      .select('*')
      .single();
    if (error) {
      throw new Error(`saveEvidenceAiReview failed: ${error.message}`);
    }
    return mapEvidence(data as unknown as EvidenceRow);
  }

  async saveCampaign(input: SaveCampaignInput): Promise<Campaign> {
    const supabase = this.resolveClient();
    if (!input.title.trim()) {
      throw new Error('saveCampaign requires a title.');
    }
    if (!Number.isFinite(input.goalCop) || input.goalCop <= 0) {
      throw new Error('saveCampaign requires a positive goalCop.');
    }
    if (!Array.isArray(input.milestones) || input.milestones.length === 0) {
      throw new Error('saveCampaign requires at least one milestone.');
    }
    const milestoneSum = input.milestones.reduce(
      (total, milestone) => total + toNumber(milestone.amountCop),
      0,
    );
    if (Math.abs(milestoneSum - input.goalCop) > 1) {
      throw new Error('Milestone amounts must add up to the campaign goal.');
    }

    let campaignId = input.id ?? '';
    if (campaignId) {
      const { error } = await supabase
        .from('campaigns')
        .update({
          title: input.title.trim(),
          description: input.summary.trim(),
          location: input.location?.trim() ?? '',
          goal_amount_cop: input.goalCop,
          goal_amount_usdc: input.goalUsdc,
          ...(input.status ? { status: input.status.toLowerCase() } : {}),
        })
        .eq('id', campaignId);
      if (error) {
        throw new Error(`saveCampaign update failed: ${error.message}`);
      }
    } else {
      const authProfile = await resolveOrganizationIdFromAuth(supabase);
      if (!authProfile) {
        throw new Error('Debes iniciar sesión para crear una campaña.');
      }
      if (!authProfile.organizationId) {
        throw new Error(
          'Tu cuenta no tiene una organización vinculada. Completa el registro de organización primero.',
        );
      }
      const { data, error } = await supabase
        .from('campaigns')
        .insert({
          organization_id: authProfile.organizationId,
          title: input.title.trim(),
          description: input.summary.trim(),
          location: input.location?.trim() ?? '',
          goal_amount_cop: input.goalCop,
          goal_amount_usdc: input.goalUsdc,
          status: (input.status ?? 'ACTIVE').toLowerCase(),
        })
        .select('id')
        .single();
      if (error) {
        throw new Error(`saveCampaign insert failed: ${error.message}`);
      }
      campaignId = (data as unknown as { id: string }).id;
    }

    const { data: existingData, error: existingError } = await supabase
      .from('milestones')
      .select('id, position')
      .eq('campaign_id', campaignId);
    if (existingError) {
      throw new Error(`saveCampaign milestones lookup failed: ${existingError.message}`);
    }
    const existing = (existingData ?? []) as Array<{ id: string; position: number }>;
    const keptIds: string[] = [];
    for (const milestone of input.milestones) {
      const byId = milestone.id ? existing.find((row) => row.id === milestone.id) : undefined;
      const byPosition = existing.find((row) => toNumber(row.position) === milestone.order);
      const target = byId ?? byPosition;
      if (target) {
        keptIds.push(target.id);
        const { error } = await supabase
          .from('milestones')
          .update({
            position: milestone.order,
            title: milestone.title.trim(),
            description: milestone.deliverable.trim(),
            amount_cop: milestone.amountCop,
            amount_usdc: milestone.amountUsdc,
          })
          .eq('id', target.id);
        if (error) {
          throw new Error(`saveCampaign milestone update failed: ${error.message}`);
        }
      } else {
        const { data: inserted, error } = await supabase
          .from('milestones')
          .insert({
            campaign_id: campaignId,
            position: milestone.order,
            title: milestone.title.trim(),
            description: milestone.deliverable.trim(),
            amount_cop: milestone.amountCop,
            amount_usdc: milestone.amountUsdc,
            status: 'LOCKED',
          })
          .select('id')
          .single();
        if (error) {
          throw new Error(`saveCampaign milestone insert failed: ${error.message}`);
        }
        keptIds.push((inserted as unknown as { id: string }).id);
      }
    }
    if (keptIds.length > 0) {
      const { error } = await supabase
        .from('milestones')
        .delete()
        .eq('campaign_id', campaignId)
        .not('id', 'in', `(${keptIds.join(',')})`);
      if (error) {
        throw new Error(`saveCampaign milestone cleanup failed: ${error.message}`);
      }
    }

    const campaign = await this.getCampaign(campaignId);
    if (!campaign) {
      throw new Error('saveCampaign could not reload the saved campaign.');
    }
    return campaign;
  }

  async listOrganizations(): Promise<AdminOrganization[]> {
    const supabase = this.resolveClient();
    const { data: orgData, error: orgError } = await supabase
      .from('organizations')
      .select('id, name, seal_status, seal_tx_hash, seal_issued_at');
    if (orgError) {
      throw new Error(`listOrganizations failed: ${orgError.message}`);
    }
    const orgs = (orgData ?? []) as unknown as OrganizationListRow[];
    if (orgs.length === 0) {
      return [];
    }

    // `organization_training` is private: skip it without an authorized role.
    let trainingRows: Array<{ organization_id: string; status: string }> = [];
    const authProfile = await getAuthenticatedProfile(supabase);
    if (
      authProfile &&
      (authProfile.role === 'foundation_admin' || authProfile.role === 'organization')
    ) {
      try {
        const { data: trainingData, error: trainingError } = await supabase
          .from('organization_training')
          .select('organization_id, status');
        if (!trainingError) {
          trainingRows = (trainingData ?? []) as Array<{
            organization_id: string;
            status: string;
          }>;
        }
      } catch {
        trainingRows = [];
      }
    }

    let trainingTotal = 0;
    try {
      const { data: moduleData, error: moduleError } = await supabase
        .from('training_modules')
        .select('id');
      if (!moduleError) {
        trainingTotal = (moduleData ?? []).length;
      }
    } catch {
      trainingTotal = 0;
    }

    let campaigns: Array<{
      id: string;
      organization_id: string;
      status: string;
      location: string | null;
    }> = [];
    try {
      const { data: campaignData, error: campaignError } = await supabase
        .from('campaigns')
        .select('id, organization_id, status, location');
      if (!campaignError) {
        campaigns = (campaignData ?? []) as Array<{
          id: string;
          organization_id: string;
          status: string;
          location: string | null;
        }>;
      }
    } catch {
      campaigns = [];
    }

    return orgs.map((org) => {
      const completed = trainingRows.filter(
        (row) =>
          row.organization_id === org.id && row.status.toLowerCase() === 'completed',
      ).length;
      const orgCampaigns = campaigns.filter((campaign) => campaign.organization_id === org.id);
      const activeCampaigns = orgCampaigns.filter(
        (campaign) => campaign.status.toLowerCase() === 'active',
      ).length;
      const location = orgCampaigns.find((campaign) => campaign.location)?.location ?? '';
      return {
        id: org.id,
        name: org.name ?? '',
        location,
        seal: mapSealStatus(org),
        trainingCompleted: completed,
        trainingTotal,
        activeCampaigns,
        status: 'ACTIVE' as const,
      };
    });
  }

  async getEscrowAudit(): Promise<EscrowAuditRecord[]> {
    const campaigns = await this.listCampaigns();
    const records: EscrowAuditRecord[] = [];
    for (const campaign of campaigns) {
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

  async getDonationsAdmin(campaignId?: string): Promise<AdminDonation[]> {
    const supabase = this.resolveClient();
    // `donations` is a private table. Only foundation admins may list all rows;
    // unauthenticated visitors and other roles get an empty list (zero permission denied).
    const profile = await getAuthenticatedProfile(supabase);
    if (!profile || profile.role !== 'foundation_admin') {
      return [];
    }
    let query = supabase
      .from('donations')
      .select(
        'id, campaign_id, donor_display_name, amount_cop, amount_usdc, tx_hash, certified, certified_at, status, kyc_status, created_at',
      )
      .order('created_at', { ascending: false });
    if (campaignId) {
      query = query.eq('campaign_id', campaignId);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(`getDonationsAdmin failed: ${error.message}`);
    }
    const rows = (data ?? []) as unknown as DonationRow[];
    const { data: certData, error: certError } = await supabase
      .from('donation_certificates')
      .select('donation_id, certificate_code');
    const certByDonation = new Map<string, string>();
    if (!certError) {
      for (const cert of (certData ?? []) as Array<{
        donation_id: string;
        certificate_code: string;
      }>) {
        certByDonation.set(cert.donation_id, cert.certificate_code);
      }
    }
    return rows.map((row) => mapAdminDonation(row, certByDonation.get(row.id)));
  }

  async approveKyc(donationId: string): Promise<AdminDonation> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase.rpc('approve_donation_kyc', {
      p_donation_id: donationId,
    });
    if (error) {
      throw new Error(`approveKyc failed: ${error.message}`);
    }
    const row = extractSingle<DonationRow>(data);
    if (!row) {
      throw new Error('approveKyc returned no donation.');
    }
    return mapAdminDonation(row);
  }

  async issueCertificate(donationId: string): Promise<DonationCertificate> {
    const supabase = this.resolveClient();
    const { data, error } = await supabase.rpc('issue_donation_certificate', {
      p_donation_id: donationId,
    });
    if (error) {
      throw new Error(`issueCertificate failed: ${error.message}`);
    }
    const row = extractSingle<CertificateRow>(data);
    if (!row) {
      throw new Error('issueCertificate returned no certificate.');
    }
    return mapCertificate(row);
  }

  async verifyCertificate(certificateCode: string): Promise<DonationCertificate | null> {
    const supabase = this.resolveClient();
    const code = certificateCode.trim().toUpperCase();
    if (!code) {
      return null;
    }
    const { data, error } = await supabase
      .from('v_public_donation_certificates')
      .select(
        'certificate_code, issued_at, amount_cop, amount_usdc, campaign_id, campaign_title, donation_tx_hash, technical_hash',
      )
      .eq('certificate_code', code)
      .maybeSingle();
    if (error) {
      throw new Error(`verifyCertificate failed: ${error.message}`);
    }
    return data ? mapPublicCertificate(data as unknown as PublicCertificateRow) : null;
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
    const mimeType = resolveEvidenceMimeType(input.file.type, safeName);
    const sha256Hash = await sha256FileHex(input.file);

    const { error } = await supabase.storage.from(EVIDENCE_BUCKET).upload(storagePath, input.file, {
      upsert: true,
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
    // `donations` is private under RLS: never query without an authorized session.
    const profile = await getAuthenticatedProfile(supabase);
    if (!profile || (profile.role !== 'foundation_admin' && profile.role !== 'donor')) {
      return [];
    }
    // Never select donor_email / donor_user_id: list output is UI-safe.
    let query = supabase
      .from('donations')
      .select('id, campaign_id, donor_display_name, amount_cop, amount_usdc, tx_hash, certified, created_at')
      .eq('campaign_id', campaignId)
      .order('created_at', { ascending: false });
    if (profile.role === 'donor') {
      query = query.eq('donor_user_id', profile.userId);
    }
    const { data, error } = await query;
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
    if (!organizationId.trim()) {
      return null;
    }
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
    const releasedMilestones = countError ? 0 : (count ?? 0);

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
