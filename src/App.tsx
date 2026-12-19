import { useEffect, useState } from 'react';
import { TopNavBar } from './components';
import {
  SEED_EVIDENCE,
  SEED_TRAINING_MODULES,
  type MilestoneEvidence,
  type MilestoneStatus,
  type Role,
} from './domain';
import {
  CampaignDetailView,
  DonationFlow,
  EvidenceView,
  HomeView,
  ROLE_LANDING_VIEW,
  TrainingSealView,
  TransparencyView,
  useDemoState,
  type AppView,
  type EvidenceUploadPayload,
} from './features';

type Theme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'red-solidaria-theme';
/** Slice 2A still runs on local demo data; next slice reads this from services config. */
const IS_DEMO_MODE = true;

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') {
    return 'light';
  }
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') {
    return stored;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const [role, setRole] = useState<Role>('donante');
  const [view, setView] = useState<AppView>(ROLE_LANDING_VIEW.donante);
  const [walletConnected, setWalletConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [theme, setTheme] = useState<Theme>(getInitialTheme);

  const { campaign, summary, recordDonation } = useDemoState();
  const evidenceMilestone =
    campaign.milestones.find((milestone) => milestone.id === SEED_EVIDENCE.milestoneId) ??
    campaign.milestones[0];
  const [evidence, setEvidence] = useState<MilestoneEvidence>(() => ({
    ...SEED_EVIDENCE,
    aiReview: SEED_EVIDENCE.aiReview ? { ...SEED_EVIDENCE.aiReview } : undefined,
  }));
  const [evidenceStatus, setEvidenceStatus] = useState<MilestoneStatus>(
    () => evidenceMilestone?.status ?? 'IN_REVIEW',
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const navigate = (nextView: AppView) => {
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleRoleChange = (nextRole: Role) => {
    setRole(nextRole);
    navigate(ROLE_LANDING_VIEW[nextRole]);
  };

  const handleConnectWallet = () => {
    setConnecting(true);
    window.setTimeout(() => {
      setConnecting(false);
      setWalletConnected(true);
    }, 700);
  };

  const handleUploadEvidence = (payload: EvidenceUploadPayload) => {
    const now = new Date().toISOString();
    const milestoneId = evidenceMilestone?.id ?? SEED_EVIDENCE.milestoneId;
    const nextEvidence: MilestoneEvidence = {
      id:
        typeof globalThis.crypto?.randomUUID === 'function'
          ? globalThis.crypto.randomUUID()
          : `ev-${Date.now()}`,
      milestoneId,
      storagePath: `evidence/${campaign.id}/${milestoneId}/${payload.fileName}`,
      fileName: payload.fileName,
      mimeType: payload.mimeType,
      sha256Hash: payload.sha256Hash,
      aiReview: {
        verdict: 'MATCH',
        summary: 'Archivo legible y monto coherente con el hito.',
        checkedAt: now,
      },
      uploadedAt: now,
    };

    setEvidence(nextEvidence);
    setEvidenceStatus('IN_REVIEW');
  };

  const handleApproveMilestone = () => {
    setEvidence((current) => ({
      ...current,
      reviewedAt: new Date().toISOString(),
    }));
    setEvidenceStatus('RELEASED');
  };

  const handleRequestAdjustment = () => {
    setEvidence((current) => ({
      ...current,
      reviewedAt: new Date().toISOString(),
    }));
    setEvidenceStatus('IN_REVIEW');
  };

  const renderView = () => {
    switch (view) {
      case 'home':
        return (
          <HomeView
            campaign={campaign}
            summary={summary}
            onOpenCampaign={() => navigate('campaign')}
            onOpenTransparency={() => navigate('transparency')}
          />
        );
      case 'training':
        return (
          <TrainingSealView
            organizationName={campaign.organizationName}
            modules={SEED_TRAINING_MODULES}
            seal={campaign.seal}
            onOpenCampaign={() => navigate('campaign')}
            onUploadEvidence={() => navigate('evidence')}
          />
        );
      case 'campaign':
        return (
          <CampaignDetailView
            campaign={campaign}
            onDonate={() => navigate('donation')}
            onOpenTransparency={() => navigate('transparency')}
            onBack={() => navigate(ROLE_LANDING_VIEW[role])}
            onUploadEvidence={
              role === 'organizacion' ? () => navigate('evidence') : undefined
            }
          />
        );
      case 'donation':
        return (
          <DonationFlow
            campaign={campaign}
            onDonate={recordDonation}
            onClose={() => navigate('campaign')}
            onGoHome={() => navigate('home')}
          />
        );
      case 'evidence':
        return (
          <EvidenceView
            role={role}
            campaignTitle={campaign.title}
            milestoneTitle={evidenceMilestone?.title ?? 'Hito 2'}
            milestoneAmountCop={evidenceMilestone?.amountCop ?? 250_000}
            milestoneStatus={evidenceStatus}
            evidence={evidence}
            onUploadEvidence={handleUploadEvidence}
            onApproveMilestone={handleApproveMilestone}
            onRequestAdjustment={handleRequestAdjustment}
            onOpenTransparency={
              role === 'fundacion_admin' ? () => navigate('transparency') : undefined
            }
          />
        );
      case 'transparency':
        return (
          <TransparencyView
            campaign={campaign}
            summary={summary}
            onOpenCampaign={() => navigate('campaign')}
          />
        );
    }
  };

  return (
    <div className="min-h-screen">
      <TopNavBar
        className="no-print"
        role={role}
        onRoleChange={handleRoleChange}
        onBrandClick={() => navigate(ROLE_LANDING_VIEW[role])}
        walletConnected={walletConnected}
        walletAddress={walletConnected ? 'GD...7F2A · Stellar Testnet' : null}
        connecting={connecting}
        onConnectWallet={handleConnectWallet}
        onDisconnectWallet={() => setWalletConnected(false)}
        theme={theme}
        onToggleTheme={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}
        isDemoMode={IS_DEMO_MODE}
      />

      <main>{renderView()}</main>
    </div>
  );
}
