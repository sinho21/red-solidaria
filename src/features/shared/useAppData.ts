import { useCallback, useMemo, useState } from 'react';
import type {
  AiReviewResult,
  Campaign,
  CreateEscrowInput,
  Donation,
  EscrowHandle,
  EscrowSnapshot,
  MilestoneEvidence,
  MilestoneStatus,
  ReleaseMilestoneInput,
  ReleaseMilestoneResult,
  Role,
  SealStatus,
  TrainingModule,
  TransparencySummary,
  WalletConnection,
} from '../../domain';
import {
  SEED_CAMPAIGN,
  SEED_DONATIONS,
  SEED_EVIDENCE,
  SEED_MILESTONES,
  SEED_ORGANIZATION_ID,
  SEED_SEAL,
  SEED_TRAINING_MODULES,
} from '../../domain/mockData';

export const DEFAULT_USDC_TO_COP_RATE = 4_000;
export const DEMO_WALLET_ADDRESS =
  'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

const STELLAR_TESTNET_EXPLORER_BASE = 'https://stellar.expert/explorer/testnet';
const STELLAR_TX_HASH_PATTERN = /^[0-9a-f]{64}$/i;

export type DemoAccessRole = 'publico' | 'organizacion' | 'administracion';
export type PrivateAccessRole = Exclude<DemoAccessRole, 'publico'>;

export interface DemoSession {
  role: PrivateAccessRole;
  email: string;
}

export const DEMO_CREDENTIALS: Record<
  PrivateAccessRole,
  { email: string; password: string }
> = {
  organizacion: { email: 'organizacion@renova.demo', password: 'demo-org-2026' },
  administracion: { email: 'admin@renova.demo', password: 'demo-admin-2026' },
};

export const DEMO_ROLE_TO_DOMAIN_ROLE: Record<DemoAccessRole, Role> = {
  publico: 'donante',
  organizacion: 'organizacion',
  administracion: 'fundacion_admin',
};

export interface AppAuthData {
  readonly isSimulated: true;
  readonly session: DemoSession | null;
  readonly accessRole: DemoAccessRole;
  readonly isAuthenticated: boolean;
  readonly demoAccounts: typeof DEMO_CREDENTIALS;
  readonly login: (role: PrivateAccessRole, email?: string) => void;
  readonly logout: () => void;
}

export interface AppCampaignsData {
  readonly isSimulated: true;
  readonly items: Campaign[];
  readonly activeCampaign: Campaign;
  readonly byId: Record<string, Campaign>;
  readonly findById: (id: string) => Campaign | null;
}

export interface AppTrainingData {
  readonly isSimulated: true;
  readonly organizationId: string;
  readonly modules: TrainingModule[];
  readonly completedCount: number;
  readonly totalCount: number;
  readonly completed: boolean;
}

export interface AppEvidenceData {
  readonly isSimulated: true;
  readonly items: MilestoneEvidence[];
  readonly current: MilestoneEvidence;
  readonly byMilestoneId: Record<string, MilestoneEvidence>;
}

export interface AdminDonation extends Donation {
  donorAlias: string;
  status: 'CONFIRMED' | 'PENDING';
  kycStatus: 'VERIFIED' | 'PENDING';
  certificateStatus: 'ISSUED' | 'PENDING';
}

export interface AppDonationsAdminData {
  readonly isSimulated: true;
  readonly items: AdminDonation[];
  readonly totalCop: number;
  readonly totalUsdc: number;
  readonly pendingKycCount: number;
  readonly issuedCertificatesCount: number;
}

export interface AdminOrganization {
  readonly id: string;
  readonly name: string;
  readonly location: string;
  readonly seal: SealStatus;
  readonly trainingCompleted: number;
  readonly trainingTotal: number;
  readonly activeCampaigns: number;
  readonly status: 'ACTIVE';
}

export interface AppOrganizationsData {
  readonly isSimulated: true;
  readonly items: AdminOrganization[];
  readonly findById: (id: string) => AdminOrganization | null;
}

export interface EscrowAuditItem {
  readonly id: string;
  readonly escrowId: string;
  readonly campaignId: string;
  readonly campaignTitle: string;
  readonly milestoneId: string;
  readonly milestoneTitle: string;
  readonly deliverable: string;
  readonly amountCop: number;
  readonly amountUsdc: number;
  readonly status: MilestoneStatus;
  readonly txHash?: string;
  readonly releasedAt?: string;
}

export interface AppEscrowAuditData {
  readonly isSimulated: true;
  readonly items: EscrowAuditItem[];
  readonly totals: {
    readonly fundedCop: number;
    readonly fundedUsdc: number;
    readonly releasedCop: number;
    readonly releasedUsdc: number;
    readonly inCustodyCop: number;
    readonly inCustodyUsdc: number;
    readonly missingCop: number;
    readonly missingUsdc: number;
  };
}

export interface AppTransparencySummary extends TransparencySummary {
  readonly goalCop: number;
  readonly goalUsdc: number;
  readonly missingCop: number;
  readonly missingUsdc: number;
  readonly inReviewCop: number;
  readonly inReviewUsdc: number;
  readonly percentRaised: number;
  readonly rateCopPerUsdc: number;
}

export interface AppTransparencyData {
  readonly isSimulated: true;
  readonly summary: AppTransparencySummary;
  readonly rateCopPerUsdc: number;
}

export interface AppWalletData {
  readonly isSimulated: true;
  readonly connected: boolean;
  readonly connecting: boolean;
  readonly address: string | null;
  readonly network: 'TESTNET';
  readonly connect: () => Promise<WalletConnection>;
  readonly disconnect: () => Promise<void>;
  readonly getState: () => {
    readonly connected: boolean;
    readonly address: string | null;
    readonly network: 'TESTNET';
  };
}

export interface AppEscrowData {
  readonly isSimulated: true;
  readonly snapshot: EscrowSnapshot;
  readonly createEscrow: (input: CreateEscrowInput) => Promise<EscrowHandle>;
  readonly releaseMilestone: (input: ReleaseMilestoneInput) => Promise<ReleaseMilestoneResult>;
  readonly getEscrow: (campaignId: string) => Promise<EscrowSnapshot | null>;
}

export interface AppSealData extends SealStatus {
  readonly isSimulated: true;
  readonly organizationId: string;
  readonly getExplorerUrl: (txHash: string) => string | null;
  readonly issueSeal: (organizationId: string) => Promise<SealStatus>;
}

export interface AppAiData {
  readonly isSimulated: true;
  readonly analyzeEvidence: (evidenceId: string) => Promise<AiReviewResult>;
  readonly assistCampaignForm: (prompt: string) => Promise<{ readonly suggestion: string }>;
}

export type Sha256File = ((file: File) => Promise<string>) & {
  readonly isSimulated: true;
};

export interface UseAppDataResult {
  readonly isSimulated: true;
  readonly usdcToCopRate: number;
  readonly rateCopPerUsdc: number;
  readonly auth: AppAuthData;
  readonly campaigns: AppCampaignsData;
  readonly training: AppTrainingData;
  readonly evidence: AppEvidenceData;
  readonly donationsAdmin: AppDonationsAdminData;
  readonly organizations: AppOrganizationsData;
  readonly escrowAudit: AppEscrowAuditData;
  readonly transparency: AppTransparencyData;
  readonly wallet: AppWalletData;
  readonly escrow: AppEscrowData;
  readonly seal: AppSealData;
  readonly ai: AppAiData;
  readonly sha256File: Sha256File;
}

function resolveUsdcToCopRate(): number {
  const rawRate = import.meta.env.VITE_USDC_TO_COP_RATE;
  const parsed =
    typeof rawRate === 'string' || typeof rawRate === 'number'
      ? Number(rawRate)
      : Number.NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_USDC_TO_COP_RATE;
}

function roundUsdc(amount: number): number {
  return Math.round((Number.isFinite(amount) ? amount : 0) * 100) / 100;
}

function copToUsdc(cop: number, rate: number): number {
  return roundUsdc(cop / rate);
}

function createSimulatedTxHash(seed: string): string {
  const source = seed || 'red-solidaria-demo';
  let hash = '';
  for (let index = 0; hash.length < 64; index += 1) {
    const value = (source.charCodeAt(index % source.length) * 131 + index * 47 + 19) % 256;
    hash += value.toString(16).padStart(2, '0');
  }
  return hash.slice(0, 64);
}

function getExplorerUrl(txHash: string): string | null {
  const normalized = txHash.trim();
  if (!STELLAR_TX_HASH_PATTERN.test(normalized)) {
    return null;
  }
  return `${STELLAR_TESTNET_EXPLORER_BASE}/tx/${encodeURIComponent(normalized)}`;
}

async function computeSha256File(file: File): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest !== 'function') {
    throw new Error('Web Crypto API no disponible en este entorno.');
  }
  const buffer = await file.arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Local SHA-256 (hex, no 0x prefix) for private evidence files. */
export const sha256File: Sha256File = Object.assign(computeSha256File, {
  isSimulated: true as const,
});

function buildCampaign(rate: number): Campaign {
  return {
    ...SEED_CAMPAIGN,
    goalUsdc: copToUsdc(SEED_CAMPAIGN.goalCop, rate),
    raisedUsdc: copToUsdc(SEED_CAMPAIGN.raisedCop, rate),
    seal: { ...SEED_SEAL },
    milestones: SEED_MILESTONES.map((milestone) => ({
      ...milestone,
      amountUsdc: copToUsdc(milestone.amountCop, rate),
    })),
  };
}

export function useAppData(): UseAppDataResult {
  const rate = useMemo(() => resolveUsdcToCopRate(), []);
  const [session, setSession] = useState<DemoSession | null>(null);
  const [walletState, setWalletState] = useState<{
    connected: boolean;
    address: string | null;
  }>({ connected: false, address: null });

  const login = useCallback((role: PrivateAccessRole, email?: string) => {
    setSession({
      role,
      email: email?.trim() || DEMO_CREDENTIALS[role].email,
    });
  }, []);
  const logout = useCallback(() => setSession(null), []);

  const auth = useMemo<AppAuthData>(
    () => ({
      isSimulated: true,
      session,
      accessRole: session?.role ?? 'publico',
      isAuthenticated: session !== null,
      demoAccounts: DEMO_CREDENTIALS,
      login,
      logout,
    }),
    [session, login, logout],
  );

  const campaign = useMemo<Campaign>(() => buildCampaign(rate), [rate]);
  const campaigns = useMemo<AppCampaignsData>(() => {
    const items = [campaign];
    const byId = Object.fromEntries(items.map((item) => [item.id, item])) as Record<
      string,
      Campaign
    >;
    return {
      isSimulated: true,
      items,
      activeCampaign: campaign,
      byId,
      findById: (id: string) => byId[id] ?? null,
    };
  }, [campaign]);

  const training = useMemo<AppTrainingData>(() => {
    const modules = SEED_TRAINING_MODULES.map((module) => ({ ...module }));
    const completedCount = modules.filter((module) => module.status === 'COMPLETED').length;
    return {
      isSimulated: true,
      organizationId: SEED_ORGANIZATION_ID,
      modules,
      completedCount,
      totalCount: modules.length,
      completed: modules.length > 0 && completedCount === modules.length,
    };
  }, []);

  const evidence = useMemo<AppEvidenceData>(() => {
    const current: MilestoneEvidence = {
      ...SEED_EVIDENCE,
      aiReview: SEED_EVIDENCE.aiReview ? { ...SEED_EVIDENCE.aiReview } : undefined,
    };
    return {
      isSimulated: true,
      items: [current],
      current,
      byMilestoneId: { [current.milestoneId]: current },
    };
  }, []);

  const donationsAdmin = useMemo<AppDonationsAdminData>(() => {
    const items: AdminDonation[] = SEED_DONATIONS.map((donation) => ({
      ...donation,
      amountUsdc: copToUsdc(donation.amountCop, rate),
      donorAlias: donation.donorAlias ?? 'Amigo de Renova',
      status: 'CONFIRMED',
      kycStatus: 'VERIFIED',
      certificateStatus: donation.certificateId ? 'ISSUED' : 'PENDING',
    }));
    return {
      isSimulated: true,
      items,
      totalCop: items.reduce((total, item) => total + item.amountCop, 0),
      totalUsdc: roundUsdc(items.reduce((total, item) => total + item.amountUsdc, 0)),
      pendingKycCount: items.filter((item) => item.kycStatus === 'PENDING').length,
      issuedCertificatesCount: items.filter((item) => item.certificateStatus === 'ISSUED').length,
    };
  }, [rate]);

  const organizations = useMemo<AppOrganizationsData>(() => {
    const organization: AdminOrganization = {
      id: SEED_ORGANIZATION_ID,
      name: SEED_CAMPAIGN.organizationName,
      location: SEED_CAMPAIGN.location,
      seal: { ...SEED_SEAL },
      trainingCompleted: SEED_TRAINING_MODULES.filter(
        (module) => module.status === 'COMPLETED',
      ).length,
      trainingTotal: SEED_TRAINING_MODULES.length,
      activeCampaigns: campaign.status === 'ACTIVE' ? 1 : 0,
      status: 'ACTIVE',
    };
    const items = [organization];
    return {
      isSimulated: true,
      items,
      findById: (id: string) => items.find((item) => item.id === id) ?? null,
    };
  }, [campaign.status]);

  const transparency = useMemo<AppTransparencyData>(() => {
    const goalCop = campaign.goalCop;
    const raisedCop = campaign.raisedCop;
    const releasedCop = campaign.milestones
      .filter((milestone) => milestone.status === 'RELEASED')
      .reduce((total, milestone) => total + milestone.amountCop, 0);
    const inReviewCop = campaign.milestones
      .filter((milestone) => milestone.status === 'IN_REVIEW')
      .reduce((total, milestone) => total + milestone.amountCop, 0);
    const inCustodyCop = Math.max(raisedCop - releasedCop, 0);
    const missingCop = Math.max(goalCop - raisedCop, 0);
    const summary: AppTransparencySummary = {
      totalRaisedCop: raisedCop,
      totalRaisedUsdc: copToUsdc(raisedCop, rate),
      totalReleasedCop: releasedCop,
      totalReleasedUsdc: copToUsdc(releasedCop, rate),
      totalInCustodyCop: inCustodyCop,
      totalInCustodyUsdc: copToUsdc(inCustodyCop, rate),
      activeCampaigns: campaign.status === 'ACTIVE' ? 1 : 0,
      releasedMilestones: campaign.milestones.filter(
        (milestone) => milestone.status === 'RELEASED',
      ).length,
      goalCop,
      goalUsdc: copToUsdc(goalCop, rate),
      missingCop,
      missingUsdc: copToUsdc(missingCop, rate),
      inReviewCop,
      inReviewUsdc: copToUsdc(inReviewCop, rate),
      percentRaised: goalCop > 0 ? Math.round((raisedCop / goalCop) * 100) : 0,
      rateCopPerUsdc: rate,
    };
    return { isSimulated: true, summary, rateCopPerUsdc: rate };
  }, [campaign, rate]);

  const escrowAudit = useMemo<AppEscrowAuditData>(() => {
    const escrowId = `escrow-${campaign.id}`;
    const items: EscrowAuditItem[] = [...campaign.milestones]
      .sort((a, b) => a.order - b.order)
      .map((milestone) => ({
        id: `audit-${milestone.id}`,
        escrowId,
        campaignId: campaign.id,
        campaignTitle: campaign.title,
        milestoneId: milestone.id,
        milestoneTitle: milestone.title,
        deliverable: milestone.deliverable,
        amountCop: milestone.amountCop,
        amountUsdc: milestone.amountUsdc,
        status: milestone.status,
        txHash: milestone.txHash,
        releasedAt: milestone.releasedAt,
      }));
    const summary = transparency.summary;
    return {
      isSimulated: true,
      items,
      totals: {
        fundedCop: summary.totalRaisedCop,
        fundedUsdc: summary.totalRaisedUsdc,
        releasedCop: summary.totalReleasedCop,
        releasedUsdc: summary.totalReleasedUsdc,
        inCustodyCop: summary.totalInCustodyCop,
        inCustodyUsdc: summary.totalInCustodyUsdc,
        missingCop: summary.missingCop,
        missingUsdc: summary.missingUsdc,
      },
    };
  }, [campaign, transparency]);

  const seal = useMemo<AppSealData>(
    () => ({
      ...SEED_SEAL,
      isSimulated: true,
      organizationId: SEED_ORGANIZATION_ID,
      getExplorerUrl,
      issueSeal: async (organizationId: string) => {
        const issuedAt = new Date().toISOString();
        return {
          state: 'ISSUED' as const,
          issuedAt,
          txHash: createSimulatedTxHash(`${organizationId}:${issuedAt}`),
        };
      },
    }),
    [],
  );

  const ai = useMemo<AppAiData>(
    () => ({
      isSimulated: true,
      analyzeEvidence: async (evidenceId: string) => ({
        verdict: 'MATCH',
        summary:
          evidenceId === SEED_EVIDENCE.id && SEED_EVIDENCE.aiReview
            ? SEED_EVIDENCE.aiReview.summary
            : 'Archivo legible y monto coherente con el hito.',
        checkedAt: new Date().toISOString(),
      }),
      assistCampaignForm: async (prompt: string) => ({
        suggestion: prompt.trim()
          ? 'Borrador demo: describe el objetivo, el monto por hito y el destino de los fondos sin incluir datos personales.'
          : 'Escribe una idea breve de la campaña para generar un borrador demo.',
      }),
    }),
    [],
  );

  const escrow = useMemo<AppEscrowData>(() => {
    const snapshot: EscrowSnapshot = {
      escrowId: `escrow-${campaign.id}`,
      campaignId: campaign.id,
      fundedUsdc: transparency.summary.totalRaisedUsdc,
      releasedUsdc: transparency.summary.totalReleasedUsdc,
      inCustodyUsdc: transparency.summary.totalInCustodyUsdc,
      releasedMilestoneIds: campaign.milestones
        .filter((milestone) => milestone.status === 'RELEASED')
        .map((milestone) => milestone.id),
    };
    return {
      isSimulated: true,
      snapshot,
      createEscrow: async (input: CreateEscrowInput) => ({
        escrowId: `escrow-${input.campaignId}`,
        txHash: createSimulatedTxHash(`escrow:${input.campaignId}:${input.totalAmountUsdc}`),
      }),
      releaseMilestone: async (input: ReleaseMilestoneInput) => {
        const releasedAt = new Date().toISOString();
        return {
          milestoneId: input.milestoneId,
          status: 'RELEASED' as const,
          txHash: createSimulatedTxHash(
            `release:${input.campaignId}:${input.milestoneId}:${input.evidenceHash}`,
          ),
          releasedAt,
        };
      },
      getEscrow: async (campaignId: string) =>
        campaignId === snapshot.campaignId ? snapshot : null,
    };
  }, [campaign, transparency]);

  const connect = useCallback(async (): Promise<WalletConnection> => {
    setWalletState({ connected: true, address: DEMO_WALLET_ADDRESS });
    return { address: DEMO_WALLET_ADDRESS, network: 'TESTNET' };
  }, []);
  const disconnect = useCallback(async () => {
    setWalletState({ connected: false, address: null });
  }, []);
  const wallet = useMemo<AppWalletData>(
    () => ({
      isSimulated: true,
      connected: walletState.connected,
      connecting: false,
      address: walletState.address,
      network: 'TESTNET',
      connect,
      disconnect,
      getState: () => ({
        connected: walletState.connected,
        address: walletState.address,
        network: 'TESTNET',
      }),
    }),
    [walletState.connected, walletState.address, connect, disconnect],
  );

  return useMemo<UseAppDataResult>(
    () => ({
      isSimulated: true,
      usdcToCopRate: rate,
      rateCopPerUsdc: rate,
      auth,
      campaigns,
      training,
      evidence,
      donationsAdmin,
      organizations,
      escrowAudit,
      transparency,
      wallet,
      escrow,
      seal,
      ai,
      sha256File,
    }),
    [
      rate,
      auth,
      campaigns,
      training,
      evidence,
      donationsAdmin,
      organizations,
      escrowAudit,
      transparency,
      wallet,
      escrow,
      seal,
      ai,
    ],
  );
}

/** Alias aligned with docs/UI_V2_PLAN.md facade hook name. */
export const useRedSolidaria = useAppData;
