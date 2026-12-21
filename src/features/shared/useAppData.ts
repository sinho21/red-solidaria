import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type {
  AdminDonation as DomainAdminDonation,
  AiReviewResult,
  Campaign,
  CreateEscrowInput,
  Donation,
  EscrowAuditRecord,
  EscrowHandle,
  EscrowSnapshot,
  MilestoneEvidence,
  MilestoneStatus,
  ReleaseMilestoneInput,
  ReleaseMilestoneResult,
  Role,
  SaveCampaignInput,
  SealStatus,
  TrainingModule,
  TransparencySummary,
  WalletConnection,
} from '../../domain';
import {
  ai as aiFacade,
  auth as authFacade,
  data as dataFacade,
  escrow as escrowFacade,
  fx as fxFacade,
  hash as hashFacade,
  isDemoMode,
  isSimulated as serviceIsSimulated,
  isSupabaseConfigured,
  seal as sealFacade,
  wallet as walletFacade,
  type AuthSession,
  type SignUpInput,
} from '../../services';

export const DEFAULT_USDC_TO_COP_RATE = fxFacade.fallbackRate;
export const DEMO_WALLET_ADDRESS =
  'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

export type DemoAccessRole = 'publico' | 'organizacion' | 'administracion';
export type PrivateAccessRole = Exclude<DemoAccessRole, 'publico'>;

export interface DemoSession {
  role: DemoAccessRole;
  email: string;
  userId?: string;
  fullName?: string | null;
  organizationId?: string | null;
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

function accessRoleFromDomainRole(role: Role): DemoAccessRole {
  if (role === 'organizacion') {
    return 'organizacion';
  }
  if (role === 'fundacion_admin') {
    return 'administracion';
  }
  return 'publico';
}

function authSessionToDemoSession(session: AuthSession): DemoSession {
  return {
    role: accessRoleFromDomainRole(session.profile.role),
    email: session.email ?? '',
    userId: session.userId,
    fullName: session.profile.fullName,
    organizationId: session.profile.organizationId,
  };
}

export interface AppAuthData {
  readonly isSimulated: boolean;
  readonly session: DemoSession | null;
  readonly realSession: AuthSession | null;
  readonly accessRole: DemoAccessRole;
  readonly isAuthenticated: boolean;
  readonly demoAccounts: typeof DEMO_CREDENTIALS;
  readonly isConfigured: boolean;
  readonly isDemoMode: boolean;
  readonly login: (role: PrivateAccessRole, email?: string) => void;
  readonly loginWithPassword: (email: string, password: string) => Promise<DemoSession>;
  readonly signUpAccount: (input: SignUpInput) => Promise<{
    session: DemoSession | null;
    needsEmailConfirmation: boolean;
  }>;
  readonly logout: () => Promise<void>;
  readonly signOutAndClear: () => Promise<void>;
}

export interface AppCampaignsData {
  readonly isSimulated: boolean;
  readonly items: Campaign[];
  readonly activeCampaign: Campaign;
  readonly byId: Record<string, Campaign>;
  readonly findById: (id: string) => Campaign | null;
  readonly saveCampaign: (input: SaveCampaignInput) => Promise<Campaign>;
  readonly refresh: () => Promise<void>;
}

export interface AppTrainingData {
  readonly isSimulated: boolean;
  readonly organizationId: string;
  readonly modules: TrainingModule[];
  readonly completedCount: number;
  readonly totalCount: number;
  readonly completed: boolean;
  readonly completeModule: (moduleId: TrainingModule['id']) => Promise<TrainingModule>;
}

export interface AppEvidenceData {
  readonly isSimulated: boolean;
  readonly items: MilestoneEvidence[];
  readonly current: MilestoneEvidence;
  readonly byMilestoneId: Record<string, MilestoneEvidence>;
  readonly submitEvidence: (input: {
    campaignId: string;
    milestoneId: string;
    file: File | Blob;
    fileName?: string;
  }) => Promise<MilestoneEvidence>;
}

export interface AdminDonation extends Donation {
  donorAlias: string;
  status: 'CONFIRMED' | 'PENDING';
  kycStatus: 'VERIFIED' | 'PENDING';
  certificateStatus: 'ISSUED' | 'PENDING';
}

export interface AppDonationsAdminData {
  readonly isSimulated: boolean;
  readonly items: AdminDonation[];
  readonly totalCop: number;
  readonly totalUsdc: number;
  readonly pendingKycCount: number;
  readonly issuedCertificatesCount: number;
  readonly approveKyc: (donationId: string) => Promise<void>;
  readonly issueCertificate: (donationId: string) => Promise<void>;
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
  readonly isSimulated: boolean;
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
  readonly isSimulated: boolean;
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
  readonly isSimulated: boolean;
  readonly summary: AppTransparencySummary;
  readonly rateCopPerUsdc: number;
}

export interface AppWalletData {
  readonly isSimulated: boolean;
  readonly connected: boolean;
  readonly connecting: boolean;
  readonly address: string | null;
  readonly network: 'TESTNET' | 'PUBLIC';
  readonly connect: () => Promise<WalletConnection>;
  readonly disconnect: () => Promise<void>;
  readonly getState: () => {
    readonly connected: boolean;
    readonly address: string | null;
    readonly network: 'TESTNET' | 'PUBLIC';
  };
}

export interface AppEscrowData {
  readonly isSimulated: boolean;
  readonly simulationReason?: string | null;
  readonly snapshot: EscrowSnapshot;
  readonly createEscrow: (input: CreateEscrowInput) => Promise<EscrowHandle>;
  readonly releaseMilestone: (input: ReleaseMilestoneInput) => Promise<ReleaseMilestoneResult>;
  readonly getEscrow: (campaignId: string) => Promise<EscrowSnapshot | null>;
}

export interface AppSealData extends SealStatus {
  readonly isSimulated: boolean;
  readonly organizationId: string;
  readonly getExplorerUrl: (txHash: string) => string | null;
  readonly issueSeal: (organizationId: string) => Promise<SealStatus>;
}

export interface AppAiData {
  readonly isSimulated: boolean;
  readonly analyzeEvidence: (evidenceId: string) => Promise<AiReviewResult>;
  readonly assistCampaignForm: (prompt: string) => Promise<{ readonly suggestion: string }>;
}

export type Sha256File = ((file: File) => Promise<string>) & {
  readonly isSimulated: boolean;
};

export interface UseAppDataResult {
  readonly isSimulated: boolean;
  readonly loading: boolean;
  readonly error: string | null;
  readonly clearError: () => void;
  readonly refresh: () => Promise<void>;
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

/* -------------------------------------------------------------------------- */
/* Safe fallbacks                                                             */
/* -------------------------------------------------------------------------- */

const EMPTY_CAMPAIGN: Campaign = {
  id: '',
  organizationId: '',
  organizationName: '',
  title: 'Sin campañas todavía',
  summary: '',
  location: '',
  goalCop: 0,
  goalUsdc: 0,
  raisedCop: 0,
  raisedUsdc: 0,
  status: 'DRAFT',
  seal: { state: 'LOCKED' },
  milestones: [],
  createdAt: new Date(0).toISOString(),
};

const EMPTY_EVIDENCE: MilestoneEvidence = {
  id: '',
  milestoneId: '',
  storagePath: '',
  fileName: '',
  mimeType: 'application/octet-stream',
  sha256Hash: '',
  uploadedAt: '',
};

function roundUsdc(amount: number): number {
  return Math.round((Number.isFinite(amount) ? amount : 0) * 100) / 100;
}

function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return `${fallback}: ${error.message}`;
  }
  return fallback;
}

function readEscrowSimulationState(): { isSimulated: boolean; simulationReason: string | null } {
  const facade = escrowFacade as unknown as {
    isSimulated?: boolean | (() => boolean);
    getSimulationReason?: () => string | null;
  };
  let isSimulated = serviceIsSimulated;
  if (typeof facade.isSimulated === 'function') {
    try {
      isSimulated = Boolean(facade.isSimulated.call(facade));
    } catch {
      isSimulated = serviceIsSimulated;
    }
  } else if (typeof facade.isSimulated === 'boolean') {
    isSimulated = facade.isSimulated;
  }
  let simulationReason: string | null = null;
  if (typeof facade.getSimulationReason === 'function') {
    try {
      simulationReason = facade.getSimulationReason();
    } catch {
      simulationReason = null;
    }
  }
  return { isSimulated, simulationReason };
}

/* -------------------------------------------------------------------------- */
/* Shared external store (all useAppData() consumers stay in sync)            */
/* -------------------------------------------------------------------------- */

interface StoreWallet {
  connected: boolean;
  address: string | null;
  network: 'TESTNET' | 'PUBLIC';
  isSimulated: boolean;
  connecting: boolean;
}

interface AppStoreState {
  campaigns: Campaign[];
  transparency: TransparencySummary | null;
  organizations: AdminOrganization[];
  trainingModules: TrainingModule[];
  trainingOrganizationId: string;
  evidences: MilestoneEvidence[];
  donationsAdmin: AdminDonation[];
  escrowAudit: EscrowAuditRecord[];
  seal: SealStatus | null;
  sealOrganizationId: string;
  rate: number;
  realSession: AuthSession | null;
  demoSession: DemoSession | null;
  wallet: StoreWallet;
  loading: boolean;
  error: string | null;
}

const INITIAL_WALLET: StoreWallet = {
  connected: false,
  address: null,
  network: 'TESTNET',
  isSimulated: serviceIsSimulated,
  connecting: false,
};

let storeState: AppStoreState = {
  campaigns: [],
  transparency: null,
  organizations: [],
  trainingModules: [],
  trainingOrganizationId: '',
  evidences: [],
  donationsAdmin: [],
  escrowAudit: [],
  seal: null,
  sealOrganizationId: '',
  rate: fxFacade.fallbackRate,
  realSession: null,
  demoSession: null,
  wallet: INITIAL_WALLET,
  loading: false,
  error: null,
};

const listeners = new Set<() => void>();

function setStoreState(patch: Partial<AppStoreState>): void {
  storeState = { ...storeState, ...patch };
  for (const listener of listeners) {
    listener();
  }
}

function subscribeStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getStoreSnapshot(): AppStoreState {
  return storeState;
}

let storeInitialized = false;
let inflightRefresh: Promise<void> | null = null;
let queuedRefresh = false;
let authListenerAttached = false;

/**
 * Private tables (`donations`, `milestone_evidences`) are protected by RLS.
 * Public visitors must never query them: Postgres answers `permission denied`
 * and that error used to break the whole public dashboard.
 */
function resolvePrivateDataAccess(): {
  donations: boolean;
  evidences: boolean;
  organizations: boolean;
  training: boolean;
} {
  if (isDemoMode) {
    // Demo mode uses InMemoryDataRepository: private data lives in memory, no RLS.
    return { donations: true, evidences: true, organizations: true, training: true };
  }
  if (!isSupabaseConfigured) {
    return { donations: false, evidences: false, organizations: false, training: false };
  }
  const role = storeState.realSession?.profile.role ?? null;
  const isPrivileged = role === 'organizacion' || role === 'fundacion_admin';
  return {
    donations: role === 'fundacion_admin',
    evidences: isPrivileged,
    organizations: role === 'fundacion_admin',
    training: isPrivileged,
  };
}

function mapAdminDonations(rows: DomainAdminDonation[]): AdminDonation[] {
  return rows.map((row) => ({
    id: row.id,
    campaignId: row.campaignId,
    donorAlias: row.donorAlias?.trim() || 'Amigo de Renova',
    amountCop: row.amountCop,
    amountUsdc: row.amountUsdc,
    txHash: row.txHash,
    createdAt: row.createdAt,
    ...(row.certificateId ? { certificateId: row.certificateId } : {}),
    status: row.status === 'CONFIRMED' ? 'CONFIRMED' : 'PENDING',
    kycStatus: row.kycStatus === 'VERIFIED' ? 'VERIFIED' : 'PENDING',
    certificateStatus: row.certificateStatus === 'ISSUED' ? 'ISSUED' : 'PENDING',
  }));
}

export async function refreshAppData(): Promise<void> {
  if (inflightRefresh) {
    // A session change may arrive mid-flight (e.g. auth restore); queue a rerun
    // so private blocks load with the authorized role.
    queuedRefresh = true;
    return inflightRefresh;
  }
  inflightRefresh = (async () => {
    setStoreState({ loading: true });
    try {
      if (!isDemoMode && !isSupabaseConfigured) {
        setStoreState({
          campaigns: [],
          transparency: null,
          organizations: [],
          trainingModules: [],
          trainingOrganizationId: '',
          evidences: [],
          donationsAdmin: [],
          escrowAudit: [],
          seal: null,
          sealOrganizationId: '',
          loading: false,
          error:
            'Supabase no está configurado. Define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para usar el modo real.',
        });
        return;
      }

      // Private blocks are resolved up front from the session snapshot so the
      // public boot path never touches private tables.
      const privateAccess = resolvePrivateDataAccess();
      const [dashboardResult, organizationsResult, auditResult, rateResult] = await Promise.allSettled([
        dataFacade.getDashboard(),
        privateAccess.organizations
          ? dataFacade.getOrganizations()
          : Promise.resolve<AdminOrganization[]>([]),
        dataFacade.getEscrowAudit(),
        fxFacade.getRate(),
      ]);

      // Only the public dashboard is essential; a restricted block must not
      // trigger the global red banner on Inicio.
      if (dashboardResult.status === 'rejected') {
        setStoreState({
          loading: false,
          error: toErrorMessage(
            dashboardResult.reason,
            'No pudimos cargar los datos desde Supabase. Revisa las variables .env o tu conexión.',
          ),
        });
        return;
      }

      const dashboard = dashboardResult.value;
      const organizations =
        organizationsResult.status === 'fulfilled' ? organizationsResult.value : [];
      const audit = auditResult.status === 'fulfilled' ? auditResult.value : [];
      const rateQuote =
        rateResult.status === 'fulfilled'
          ? rateResult.value
          : {
              rate: fxFacade.fallbackRate,
              source: 'default' as const,
              fetchedAt: new Date().toISOString(),
              isSimulated: true,
              cached: false,
            };

      const campaigns = dashboard.campaigns;
      const realRole = storeState.realSession?.profile.role ?? null;
      const organizationId =
        storeState.realSession?.profile.organizationId ||
        (!isDemoMode && realRole === 'organizacion'
          ? ''
          : campaigns[0]?.organizationId || organizations[0]?.id || '');

      let trainingModules: TrainingModule[] = [];
      let seal: SealStatus | null = null;
      if (privateAccess.training && (organizationId || !isDemoMode)) {
        const [modulesResult, sealResult] = await Promise.allSettled([
          dataFacade.getTrainingModules(organizationId),
          organizationId ? dataFacade.getSeal(organizationId) : Promise.resolve(null),
        ]);
        trainingModules = modulesResult.status === 'fulfilled' ? modulesResult.value : [];
        seal = sealResult.status === 'fulfilled' ? sealResult.value : null;
      }

      // Private blocks: fetched only with an authorized session.
      const [donationsResult, evidencesResult] = await Promise.allSettled([
        privateAccess.donations
          ? dataFacade.getDonationsAdmin()
          : Promise.resolve<DomainAdminDonation[]>([]),
        privateAccess.evidences
          ? dataFacade.listEvidences()
          : Promise.resolve<MilestoneEvidence[]>([]),
      ]);
      const donations = donationsResult.status === 'fulfilled' ? donationsResult.value : [];
      const evidences = evidencesResult.status === 'fulfilled' ? evidencesResult.value : [];

      setStoreState({
        campaigns,
        transparency: dashboard.transparency,
        organizations,
        trainingModules,
        trainingOrganizationId: organizationId,
        evidences,
        donationsAdmin: mapAdminDonations(donations),
        escrowAudit: audit,
        seal,
        sealOrganizationId: organizationId,
        rate:
          Number.isFinite(rateQuote.rate) && rateQuote.rate > 0
            ? rateQuote.rate
            : fxFacade.fallbackRate,
        loading: false,
        error: null,
      });
    } catch (error) {
      setStoreState({
        loading: false,
        error: toErrorMessage(
          error,
          'No pudimos cargar los datos desde Supabase. Revisa las variables .env o tu conexión.',
        ),
      });
    } finally {
      inflightRefresh = null;
      if (queuedRefresh) {
        queuedRefresh = false;
        void refreshAppData();
      }
    }
  })();
  return inflightRefresh;
}

function ensureStoreInitialized(): void {
  if (storeInitialized) {
    return;
  }
  storeInitialized = true;
  void refreshAppData();

  if (!authListenerAttached && authFacade.isConfigured()) {
    authListenerAttached = true;
    void authFacade
      .getSession()
      .then((session) => {
        setStoreState({ realSession: session });
        if (session) {
          void refreshAppData();
        }
      })
      .catch(() => undefined);
    authFacade.onAuthStateChange((session) => {
      setStoreState({
        realSession: session,
        ...(session
          ? {}
          : { demoSession: null, donationsAdmin: [], evidences: [], error: null }),
      });
      void refreshAppData();
    });
  }

  void walletFacade
    .getState()
    .then((walletState) => {
      setStoreState({
        wallet: {
          connected: walletState.connected,
          address: walletState.address,
          network: walletState.network,
          isSimulated: walletState.isSimulated,
          connecting: false,
        },
      });
    })
    .catch(() => undefined);
}

/* -------------------------------------------------------------------------- */
/* Exported hash helper                                                       */
/* -------------------------------------------------------------------------- */

/** SHA-256 (hex, no 0x prefix) via the hash service facade. */
export const sha256File: Sha256File = Object.assign(
  (file: File) => hashFacade.sha256File(file),
  { isSimulated: serviceIsSimulated },
);

/* -------------------------------------------------------------------------- */
/* Hook                                                                       */
/* -------------------------------------------------------------------------- */

export function useAppData(): UseAppDataResult {
  const snapshot = useSyncExternalStore(subscribeStore, getStoreSnapshot, getStoreSnapshot);

  useEffect(() => {
    ensureStoreInitialized();
  }, []);

  const clearError = useCallback(() => setStoreState({ error: null }), []);

  const login = useCallback((role: PrivateAccessRole, email?: string) => {
    if (!isDemoMode) {
      return;
    }
    setStoreState({
      demoSession: {
        role,
        email: email?.trim() || DEMO_CREDENTIALS[role].email,
      },
    });
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    setStoreState({
      demoSession: null,
      donationsAdmin: [],
      evidences: [],
      error: null,
    });
    try {
      if (authFacade.isConfigured()) {
        await authFacade.signOut();
      }
    } catch (error) {
      setStoreState({
        realSession: null,
        donationsAdmin: [],
        evidences: [],
        error: toErrorMessage(error, 'No se pudo cerrar la sesión en Supabase.'),
      });
      return;
    }
    setStoreState({
      realSession: null,
      donationsAdmin: [],
      evidences: [],
      error: null,
    });
    void refreshAppData();
  }, []);

  const realDemoSession = useMemo(
    () => (snapshot.realSession ? authSessionToDemoSession(snapshot.realSession) : null),
    [snapshot.realSession],
  );
  const session = snapshot.demoSession ?? realDemoSession;

  const loginWithPassword = useCallback(async (email: string, password: string) => {
    const resolved = await authFacade.signIn(email, password);
    const nextSession = authSessionToDemoSession(resolved);
    setStoreState({ realSession: resolved, demoSession: null });
    void refreshAppData();
    return nextSession;
  }, []);

  const signUpAccount = useCallback(async (input: SignUpInput) => {
    const resolved = await authFacade.signUp(input);
    if (!resolved) {
      return { session: null, needsEmailConfirmation: true };
    }
    const nextSession = authSessionToDemoSession(resolved);
    setStoreState({ realSession: resolved, demoSession: null });
    void refreshAppData();
    return { session: nextSession, needsEmailConfirmation: false };
  }, []);

  const auth = useMemo<AppAuthData>(
    () => ({
      isSimulated: isDemoMode,
      session,
      realSession: snapshot.realSession,
      accessRole: session?.role ?? 'publico',
      isAuthenticated: session !== null,
      demoAccounts: DEMO_CREDENTIALS,
      isConfigured: isSupabaseConfigured,
      isDemoMode,
      login,
      loginWithPassword,
      signUpAccount,
      logout,
      signOutAndClear: logout,
    }),
    [session, snapshot.realSession, login, loginWithPassword, signUpAccount, logout],
  );

  const saveCampaign = useCallback(async (input: SaveCampaignInput) => {
    try {
      const saved = await dataFacade.saveCampaign(input);
      await refreshAppData();
      return saved;
    } catch (error) {
      setStoreState({
        error: toErrorMessage(
          error,
          'No se pudo guardar la campaña. Verifica tu sesión y las políticas RLS.',
        ),
      });
      throw error;
    }
  }, []);

  const refresh = useCallback(async () => {
    await refreshAppData();
  }, []);

  const campaigns = useMemo<AppCampaignsData>(() => {
    const items = snapshot.campaigns;
    const byId = Object.fromEntries(items.map((item) => [item.id, item])) as Record<
      string,
      Campaign
    >;
    const sessionOrgId = snapshot.realSession?.profile.organizationId;
    const isRealOrgUser =
      !isDemoMode && snapshot.realSession?.profile.role === 'organizacion';
    const activeCampaign =
      (sessionOrgId ? items.find((item) => item.organizationId === sessionOrgId) : undefined) ??
      (isRealOrgUser ? EMPTY_CAMPAIGN : items[0] ?? EMPTY_CAMPAIGN);
    return {
      isSimulated: serviceIsSimulated,
      items,
      activeCampaign,
      byId,
      findById: (id: string) => byId[id] ?? null,
      saveCampaign,
      refresh,
    };
  }, [snapshot.campaigns, snapshot.realSession, saveCampaign, refresh]);

  const trainingOrganizationId =
    snapshot.trainingOrganizationId ||
    snapshot.realSession?.profile.organizationId ||
    campaigns.activeCampaign.organizationId ||
    '';

  const completeModule = useCallback(
    async (moduleId: TrainingModule['id']) => {
      if (!trainingOrganizationId) {
        throw new Error('No hay una organización activa para registrar la formación.');
      }
      const completed = await dataFacade.completeTrainingModule(
        trainingOrganizationId,
        moduleId,
      );
      await refreshAppData();
      return completed;
    },
    [trainingOrganizationId],
  );

  const training = useMemo<AppTrainingData>(() => {
    const modules = snapshot.trainingModules;
    const completedCount = modules.filter((module) => module.status === 'COMPLETED').length;
    return {
      isSimulated: serviceIsSimulated,
      organizationId: trainingOrganizationId,
      modules,
      completedCount,
      totalCount: modules.length,
      completed: modules.length > 0 && completedCount === modules.length,
      completeModule,
    };
  }, [snapshot.trainingModules, trainingOrganizationId, completeModule]);

  const submitEvidence = useCallback(
    async (input: {
      campaignId: string;
      milestoneId: string;
      file: File | Blob;
      fileName?: string;
    }) => {
      try {
        const evidence = await dataFacade.submitEvidence(input);
        await refreshAppData();
        return evidence;
      } catch (error) {
        setStoreState({
          error: toErrorMessage(
            error,
            'No se pudo subir la evidencia. Verifica tu sesión y las políticas RLS.',
          ),
        });
        throw error;
      }
    },
    [],
  );

  const evidence = useMemo<AppEvidenceData>(() => {
    const items = snapshot.evidences;
    const byMilestoneId = items.reduce<Record<string, MilestoneEvidence>>((map, item) => {
      if (!map[item.milestoneId]) {
        map[item.milestoneId] = item;
      }
      return map;
    }, {});
    return {
      isSimulated: serviceIsSimulated,
      items,
      current: items[0] ?? EMPTY_EVIDENCE,
      byMilestoneId,
      submitEvidence,
    };
  }, [snapshot.evidences, submitEvidence]);

  const approveKyc = useCallback(async (donationId: string) => {
    try {
      await dataFacade.approveKyc(donationId);
      await refreshAppData();
    } catch (error) {
      setStoreState({ error: toErrorMessage(error, 'No se pudo aprobar el KYC.') });
      throw error;
    }
  }, []);

  const issueCertificate = useCallback(async (donationId: string) => {
    try {
      await dataFacade.issueCertificate(donationId);
      await refreshAppData();
    } catch (error) {
      setStoreState({ error: toErrorMessage(error, 'No se pudo emitir el certificado.') });
      throw error;
    }
  }, []);

  const donationsAdmin = useMemo<AppDonationsAdminData>(() => {
    const items = snapshot.donationsAdmin;
    return {
      isSimulated: serviceIsSimulated,
      items,
      totalCop: items.reduce((total, item) => total + item.amountCop, 0),
      totalUsdc: roundUsdc(items.reduce((total, item) => total + item.amountUsdc, 0)),
      pendingKycCount: items.filter((item) => item.kycStatus === 'PENDING').length,
      issuedCertificatesCount: items.filter((item) => item.certificateStatus === 'ISSUED').length,
      approveKyc,
      issueCertificate,
    };
  }, [snapshot.donationsAdmin, approveKyc, issueCertificate]);

  const organizations = useMemo<AppOrganizationsData>(() => {
    const items = snapshot.organizations;
    return {
      isSimulated: serviceIsSimulated,
      items,
      findById: (id: string) => items.find((item) => item.id === id) ?? null,
    };
  }, [snapshot.organizations]);

  const activeCampaign = campaigns.activeCampaign;

  const transparency = useMemo<AppTransparencyData>(() => {
    const rate = snapshot.rate;
    const goalCop = activeCampaign.goalCop;
    const raisedCop = activeCampaign.raisedCop;
    const releasedMilestones = activeCampaign.milestones.filter(
      (milestone) => milestone.status === 'RELEASED',
    );
    const releasedCop = releasedMilestones.reduce(
      (total, milestone) => total + milestone.amountCop,
      0,
    );
    const inReviewCop = activeCampaign.milestones
      .filter((milestone) => milestone.status === 'IN_REVIEW')
      .reduce((total, milestone) => total + milestone.amountCop, 0);
    const inCustodyCop = Math.max(raisedCop - releasedCop, 0);
    const missingCop = Math.max(goalCop - raisedCop, 0);
    const summary: AppTransparencySummary = {
      totalRaisedCop: raisedCop,
      totalRaisedUsdc: roundUsdc(raisedCop / rate),
      totalReleasedCop: releasedCop,
      totalReleasedUsdc: roundUsdc(releasedCop / rate),
      totalInCustodyCop: inCustodyCop,
      totalInCustodyUsdc: roundUsdc(inCustodyCop / rate),
      activeCampaigns:
        snapshot.transparency?.activeCampaigns ??
        (activeCampaign.status === 'ACTIVE' ? 1 : 0),
      releasedMilestones: releasedMilestones.length,
      goalCop,
      goalUsdc: roundUsdc(goalCop / rate),
      missingCop,
      missingUsdc: roundUsdc(missingCop / rate),
      inReviewCop,
      inReviewUsdc: roundUsdc(inReviewCop / rate),
      percentRaised: goalCop > 0 ? Math.round((raisedCop / goalCop) * 100) : 0,
      rateCopPerUsdc: rate,
    };
    return {
      isSimulated: serviceIsSimulated,
      summary,
      rateCopPerUsdc: rate,
    };
  }, [activeCampaign, snapshot.rate, snapshot.transparency]);

  const escrowAudit = useMemo<AppEscrowAuditData>(() => {
    const items: EscrowAuditItem[] = snapshot.escrowAudit.map((record) => ({
      id: record.id,
      escrowId: record.escrowId,
      campaignId: record.campaignId,
      campaignTitle: record.campaignTitle,
      milestoneId: record.milestoneId,
      milestoneTitle: record.milestoneTitle,
      deliverable: record.deliverable,
      amountCop: record.amountCop,
      amountUsdc: record.amountUsdc,
      status: record.status,
      ...(record.txHash ? { txHash: record.txHash } : {}),
      ...(record.releasedAt ? { releasedAt: record.releasedAt } : {}),
    }));
    const summary = transparency.summary;
    return {
      isSimulated: serviceIsSimulated,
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
  }, [snapshot.escrowAudit, transparency]);

  const sealOrganizationId =
    snapshot.sealOrganizationId ||
    snapshot.realSession?.profile.organizationId ||
    activeCampaign.organizationId ||
    '';

  const seal = useMemo<AppSealData>(
    () => ({
      ...(snapshot.seal ?? { state: 'LOCKED' as const }),
      isSimulated: serviceIsSimulated,
      organizationId: sealOrganizationId,
      getExplorerUrl: (txHash: string) => sealFacade.getExplorerUrl(txHash),
      issueSeal: async (organizationId: string) => {
        try {
          const result = await sealFacade.issueSeal(organizationId);
          const nextSeal: SealStatus = {
            state: result.state,
            ...(result.issuedAt ? { issuedAt: result.issuedAt } : {}),
            ...(result.txHash ? { txHash: result.txHash } : {}),
          };
          await refreshAppData();
          return nextSeal;
        } catch (error) {
          setStoreState({
            error: toErrorMessage(
              error,
              'No se pudo emitir el Sello Renova.',
            ),
          });
          throw error;
        }
      },
    }),
    [snapshot.seal, sealOrganizationId],
  );

  const ai = useMemo<AppAiData>(
    () => ({
      isSimulated: serviceIsSimulated,
      analyzeEvidence: async (evidenceId: string) => {
        try {
          const review = await aiFacade.analyzeEvidence(evidenceId);
          return {
            verdict: review.verdict,
            summary: review.summary,
            checkedAt: review.checkedAt,
          };
        } catch (error) {
          setStoreState({
            error: toErrorMessage(error, 'No se pudo analizar la evidencia con IA.'),
          });
          throw error;
        }
      },
      assistCampaignForm: async (prompt: string) => {
        try {
          const draft = await aiFacade.assistCampaignForm(prompt);
          const suggestion = draft.summary
            ? `${draft.summary} (${draft.milestones.length} hitos sugeridos)`
            : 'Borrador generado sin resumen.';
          return { suggestion };
        } catch (error) {
          setStoreState({
            error: toErrorMessage(error, 'No se pudo generar el borrador con IA.'),
          });
          throw error;
        }
      },
    }),
    [],
  );

  const createEscrow = useCallback(async (input: CreateEscrowInput): Promise<EscrowHandle> => {
    try {
      const result = await escrowFacade.createEscrow(input);
      await refreshAppData();
      return { escrowId: result.escrowId, txHash: result.txHash };
    } catch (error) {
      setStoreState({
        error: toErrorMessage(error, 'No se pudo crear/fondear el escrow.'),
      });
      throw error;
    }
  }, []);

  const releaseMilestone = useCallback(
    async (input: ReleaseMilestoneInput): Promise<ReleaseMilestoneResult> => {
      try {
        const campaign = storeState.campaigns.find((item) => item.id === input.campaignId);
        const demoCampaign =
          isDemoMode && campaign
            ? {
                totalAmountUsdc: campaign.goalUsdc,
                milestones: campaign.milestones.map((item) => ({
                  milestoneId: item.id,
                  amountUsdc: item.amountUsdc,
                  status: item.status,
                })),
              }
            : undefined;
        const inputWithDemoContext = {
          ...input,
          ...(demoCampaign ? { demoCampaign } : {}),
        };
        const result = await escrowFacade.releaseMilestone(inputWithDemoContext);
        await refreshAppData();
        return {
          milestoneId: result.milestoneId,
          status: result.status,
          txHash: result.txHash,
          releasedAt: result.releasedAt,
        };
      } catch (error) {
        setStoreState({
          error: toErrorMessage(error, 'No se pudo liberar el hito.'),
        });
        throw error;
      }
    },
    [],
  );

  const escrowSnapshot = useMemo<EscrowSnapshot>(() => {
    const fundedUsdc = activeCampaign.raisedUsdc;
    const releasedMilestones = activeCampaign.milestones.filter(
      (milestone) => milestone.status === 'RELEASED',
    );
    const releasedUsdc = roundUsdc(
      releasedMilestones.reduce((total, milestone) => total + milestone.amountUsdc, 0),
    );
    return {
      escrowId: activeCampaign.id ? `escrow-${activeCampaign.id}` : '',
      campaignId: activeCampaign.id,
      fundedUsdc,
      releasedUsdc,
      inCustodyUsdc: Math.max(roundUsdc(fundedUsdc - releasedUsdc), 0),
      releasedMilestoneIds: releasedMilestones.map((milestone) => milestone.id),
    };
  }, [activeCampaign]);

  const escrow = useMemo<AppEscrowData>(() => {
    const simulation = readEscrowSimulationState();
    return {
      isSimulated: simulation.isSimulated,
      simulationReason: simulation.simulationReason,
      snapshot: escrowSnapshot,
      createEscrow,
      releaseMilestone,
      getEscrow: async (campaignId: string) => {
        const snapshotResult = await escrowFacade.getEscrow(campaignId);
        if (!snapshotResult) {
          if (isDemoMode && campaignId === escrowSnapshot.campaignId) {
            return escrowSnapshot;
          }
          return null;
        }
        return {
          escrowId: snapshotResult.escrowId,
          campaignId: snapshotResult.campaignId,
          fundedUsdc: snapshotResult.fundedUsdc,
          releasedUsdc: snapshotResult.releasedUsdc,
          inCustodyUsdc: snapshotResult.inCustodyUsdc,
          releasedMilestoneIds: snapshotResult.releasedMilestoneIds,
        };
      },
    };
  }, [
    escrowSnapshot,
    createEscrow,
    releaseMilestone,
    snapshot.wallet.connected,
    snapshot.wallet.address,
  ]);

  const connect = useCallback(async (): Promise<WalletConnection> => {
    setStoreState({
      wallet: { ...storeState.wallet, connecting: true },
    });
    try {
      const connection = await walletFacade.connect();
      setStoreState({
        wallet: {
          connected: true,
          address: connection.address,
          network: connection.network,
          isSimulated: connection.isSimulated,
          connecting: false,
        },
      });
      return { address: connection.address, network: connection.network };
    } catch (error) {
      setStoreState({
        wallet: { ...storeState.wallet, connecting: false },
        error: toErrorMessage(error, 'No se pudo conectar la wallet'),
      });
      throw error;
    }
  }, []);

  const disconnect = useCallback(async () => {
    try {
      await walletFacade.disconnect();
    } catch (error) {
      setStoreState({ error: toErrorMessage(error, 'No se pudo desconectar la wallet.') });
    }
    setStoreState({
      wallet: {
        ...storeState.wallet,
        connected: false,
        address: null,
        connecting: false,
      },
    });
  }, []);

  const wallet = useMemo<AppWalletData>(
    () => ({
      isSimulated: snapshot.wallet.isSimulated,
      connected: snapshot.wallet.connected,
      connecting: snapshot.wallet.connecting,
      address: snapshot.wallet.address,
      network: snapshot.wallet.network,
      connect,
      disconnect,
      getState: () => ({
        connected: snapshot.wallet.connected,
        address: snapshot.wallet.address,
        network: snapshot.wallet.network,
      }),
    }),
    [snapshot.wallet, connect, disconnect],
  );

  const rate = snapshot.rate;

  return useMemo<UseAppDataResult>(
    () => ({
      isSimulated: serviceIsSimulated,
      loading: snapshot.loading,
      error: snapshot.error,
      clearError,
      refresh,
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
      snapshot.loading,
      snapshot.error,
      clearError,
      refresh,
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
