import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  AdminShell,
  OrgShell,
  PublicShell,
  type AdminSection,
  type OrgSection,
  type PublicSection,
} from './components';
import type { Role } from './domain';
import { AdminCampaignView } from './features/admin/AdminCampaignView';
import { AdminDashboardView } from './features/admin/AdminDashboardView';
import { AdminDonorsKycView } from './features/admin/AdminDonorsKycView';
import { AdminEscrowsAuditView } from './features/admin/AdminEscrowsAuditView';
import { AdminOrganizationsView } from './features/admin/AdminOrganizationsView';
import { CampaignDetailView } from './features/campaigns/CampaignDetailView';
import { CampaignFormView } from './features/campaigns/CampaignFormView';
import { HomeView } from './features/campaigns/HomeView';
import { OrgCampaignView } from './features/campaigns/OrgCampaignView';
import { DonationFlow } from './features/escrow/DonationFlow';
import { AdminEvidenceReviewView } from './features/evidence/AdminEvidenceReviewView';
import { OrgEvidenceView } from './features/evidence/OrgEvidenceView';
import {
  DEMO_ROLE_TO_DOMAIN_ROLE,
  useAppData,
  type DemoSession,
} from './features/shared/useAppData';
import { OrgFinanceView } from './features/transparency/OrgFinanceView';
import { TransparencyView } from './features/transparency/TransparencyView';
import { RenovaSealView } from './features/training/RenovaSealView';
import { TrainingSealView } from './features/training/TrainingSealView';

type Theme = 'light' | 'dark';
type PublicView = 'home' | 'campaign' | 'donation' | 'transparency';

const THEME_STORAGE_KEY = 'red-solidaria-theme';

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') {
    return 'light';
  }
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') {
    return stored;
  }
  return typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export default function App() {
  const app = useAppData();
  const [role, setRole] = useState<Role>('donante');
  const [publicView, setPublicView] = useState<PublicView>('home');
  const [donationInitialUsdc, setDonationInitialUsdc] = useState(25);
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [orgSection, setOrgSection] = useState<OrgSection>('resumen');
  const [orgShowCampaignForm, setOrgShowCampaignForm] = useState(false);
  const [orgCampaignFormMode, setOrgCampaignFormMode] = useState<'create' | 'edit'>('edit');
  const [orgEvidenceMilestoneId, setOrgEvidenceMilestoneId] = useState<string | undefined>();
  const [orgPreviewPublic, setOrgPreviewPublic] = useState(false);
  const [adminSection, setAdminSection] = useState<AdminSection>('pendientes');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const realSession = app.auth.realSession;
    if (!realSession) {
      return;
    }
    setRole(realSession.profile.role);
    setOrgPreviewPublic(false);
    setOrgSection('resumen');
    setOrgShowCampaignForm(false);
    setAdminSection('pendientes');
    setPublicView('home');
  }, [
    app.auth.realSession?.userId,
    app.auth.realSession?.profile.role,
    app.auth.realSession?.profile.organizationId,
  ]);

  const withErrorBanner = (content: ReactNode) => (
    <>
      {app.error ? (
        <div
          role="alert"
          className="fixed inset-x-3 top-3 z-[100] mx-auto flex max-w-xl items-start justify-between gap-3 rounded-[4px] border border-neu-error-ink bg-neu-error-soft px-4 py-3 text-sm text-neu-error-ink shadow-lg"
        >
          <span>{app.error}</span>
          <button
            type="button"
            onClick={app.clearError}
            className="shrink-0 text-xs font-semibold underline"
          >
            Cerrar
          </button>
        </div>
      ) : null}
      {content}
    </>
  );

  const scrollToTop = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const goToPublicView = (nextView: PublicView) => {
    setPublicView(nextView);
    scrollToTop();
  };

  const openDonation = (amountUsdc = 25) => {
    setDonationInitialUsdc(amountUsdc);
    goToPublicView('donation');
  };

  const handlePublicNavigate = (section: PublicSection) => {
    if (section === 'home') {
      goToPublicView('home');
      return;
    }
    if (section === 'transparency') {
      goToPublicView('transparency');
      return;
    }
    goToPublicView('campaign');
  };

  const handleRoleChange = (nextRole: Role) => {
    setOrgPreviewPublic(false);
    setAdminSection('pendientes');
    if (nextRole === 'donante') {
      void app.auth.logout();
      setRole('donante');
      goToPublicView('home');
      return;
    }
    if (!app.auth.isDemoMode) {
      return;
    }
    app.auth.login(nextRole === 'organizacion' ? 'organizacion' : 'administracion');
    setRole(nextRole);
  };

  const handleLogin = (session: DemoSession) => {
    setRole(DEMO_ROLE_TO_DOMAIN_ROLE[session.role]);
    setOrgPreviewPublic(false);
    setOrgSection('resumen');
    setOrgShowCampaignForm(false);
    setAdminSection('pendientes');
    goToPublicView('home');
  };

  const handleLogout = () => {
    void app.auth.logout();
    setRole('donante');
    setDonationInitialUsdc(25);
    setOrgPreviewPublic(false);
    setOrgSection('resumen');
    setOrgShowCampaignForm(false);
    setOrgEvidenceMilestoneId(undefined);
    setAdminSection('pendientes');
    goToPublicView('home');
    return;
  };

  const handleRequestOrganizationAccess = () => {
    if (typeof document === 'undefined') {
      return;
    }
    const trigger = document.querySelector<HTMLButtonElement>(
      'button[aria-haspopup="dialog"][aria-controls]',
    );
    trigger?.click();
    trigger?.focus();
  };

  const campaign = app.campaigns.activeCampaign;
  const summary = app.transparency.summary;

  const navigateOrg = (section: OrgSection) => {
    setOrgSection(section);
    setOrgShowCampaignForm(false);
    if (section !== 'evidencias') {
      setOrgEvidenceMilestoneId(undefined);
    }
    scrollToTop();
  };

  const openOrgCampaignForm = (mode: 'create' | 'edit') => {
    setOrgCampaignFormMode(mode);
    setOrgShowCampaignForm(true);
    setOrgSection('campanas');
    scrollToTop();
  };

  const openOrgEvidence = (milestoneId?: string) => {
    setOrgEvidenceMilestoneId(milestoneId);
    setOrgSection('evidencias');
    setOrgShowCampaignForm(false);
    scrollToTop();
  };

  const renderOrgContent = () => {
    if (orgSection === 'training') {
      return (
        <TrainingSealView
          onOpenSeal={() => navigateOrg('seal')}
          onOpenEvidence={() => openOrgEvidence()}
        />
      );
    }

    if (orgSection === 'seal') {
      return <RenovaSealView onOpenCampaign={() => openOrgCampaignForm('create')} />;
    }

    if (orgSection === 'evidencias') {
      return (
        <OrgEvidenceView
          key={orgEvidenceMilestoneId ?? 'default'}
          initialMilestoneId={orgEvidenceMilestoneId}
        />
      );
    }

    if (orgSection === 'financiero') {
      return <OrgFinanceView onOpenEvidence={openOrgEvidence} />;
    }

    if (orgSection === 'campanas' && orgShowCampaignForm) {
      return (
        <CampaignFormView
          mode={orgCampaignFormMode}
          onDone={() => {
            setOrgShowCampaignForm(false);
            setOrgSection('campanas');
            scrollToTop();
          }}
        />
      );
    }

    return (
      <OrgCampaignView
        onEditCampaign={() => openOrgCampaignForm('edit')}
        onOpenEvidence={openOrgEvidence}
        onOpenFinancials={() => navigateOrg('financiero')}
      />
    );
  };

  if (role === 'organizacion' && !orgPreviewPublic) {
    return withErrorBanner(
      <OrgShell
        organizationName={
          campaign.organizationName ||
          app.auth.realSession?.profile.fullName ||
          'Mi organización'
        }
        activeSection={orgSection}
        onNavigate={navigateOrg}
        onLogout={handleLogout}
        sealIssued={app.seal.state === 'ISSUED'}
      >
        {renderOrgContent()}
      </OrgShell>,
    );
  }

  const navigateAdmin = (section: AdminSection) => {
    setAdminSection(section);
    scrollToTop();
  };

  const renderAdminContent = () => {
    switch (adminSection) {
      case 'pendientes':
        return (
          <AdminDashboardView
            onOpenEvidence={() => navigateAdmin('evidencias')}
            onOpenOrganizations={() => navigateAdmin('organizaciones')}
            onOpenDonors={() => navigateAdmin('donantes')}
          />
        );
      case 'organizaciones':
        return <AdminOrganizationsView />;
      case 'campanas':
        return (
          <AdminCampaignView
            onOpenEvidence={() => navigateAdmin('evidencias')}
            onOpenAudit={() => navigateAdmin('escrows')}
          />
        );
      case 'evidencias':
        return (
          <AdminEvidenceReviewView
            onBack={() => navigateAdmin('campanas')}
            onOpenAudit={() => navigateAdmin('escrows')}
          />
        );
      case 'donantes':
        return <AdminDonorsKycView key="admin-donantes" initialFilter="ALL" />;
      case 'certificados':
        return <AdminDonorsKycView key="admin-certificados" initialFilter="CERTIFIED" />;
      case 'escrows':
        return <AdminEscrowsAuditView />;
    }
  };

  if (role === 'fundacion_admin') {
    return withErrorBanner(
      <AdminShell
        foundationName="Fundación Reciclando Sonrisas"
        activeSection={adminSection}
        onNavigate={navigateAdmin}
        onLogout={handleLogout}
      >
        {renderAdminContent()}
      </AdminShell>,
    );
  }

  const renderPublicContent = () => {
    if (publicView === 'campaign') {
      return (
        <CampaignDetailView
          campaign={campaign}
          onDonate={(amountUsdc) => openDonation(amountUsdc ?? 25)}
          onOpenTransparency={() => goToPublicView('transparency')}
          onBack={() => goToPublicView('home')}
          getExplorerUrl={app.seal.getExplorerUrl}
        />
      );
    }

    if (publicView === 'donation') {
      return (
        <DonationFlow
          campaign={campaign}
          rate={app.usdcToCopRate}
          initialAmountUsdc={donationInitialUsdc}
          isSimulated={app.isSimulated}
          wallet={app.wallet}
          escrow={app.escrow}
          getExplorerUrl={app.seal.getExplorerUrl}
          onBack={() => goToPublicView('campaign')}
          onOpenTransparency={() => goToPublicView('transparency')}
        />
      );
    }

    if (publicView === 'transparency') {
      return (
        <TransparencyView
          campaign={campaign}
          summary={summary}
          donations={app.donationsAdmin.items}
          onOpenCampaign={() => goToPublicView('campaign')}
          getExplorerUrl={app.seal.getExplorerUrl}
        />
      );
    }

    return (
      <HomeView
        campaign={campaign}
        summary={summary}
        onOpenCampaign={() => goToPublicView('campaign')}
        onDonate={() => openDonation(25)}
        onOpenTransparency={() => goToPublicView('transparency')}
        onRequestOrganizationAccess={handleRequestOrganizationAccess}
      />
    );
  };

  const activeSection: PublicSection =
    publicView === 'home'
      ? 'home'
      : publicView === 'transparency'
        ? 'transparency'
        : 'campaigns';

  return withErrorBanner(
    <PublicShell
      activeSection={activeSection}
      onNavigate={handlePublicNavigate}
      onBrandClick={() => goToPublicView('home')}
      role={orgPreviewPublic ? 'donante' : role}
      onRoleChange={handleRoleChange}
      walletConnected={app.wallet.connected}
      walletAddress={app.wallet.address}
      connecting={app.wallet.connecting}
      onConnectWallet={() => {
        void app.wallet.connect();
      }}
      onDisconnectWallet={() => {
        void app.wallet.disconnect();
      }}
      theme={theme}
      onToggleTheme={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}
      isDemoMode={app.auth.isDemoMode}
      isSimulated={app.isSimulated}
      onLogin={handleLogin}
      onLogout={handleLogout}
      onPublicView={handleLogout}
    >
      {renderPublicContent()}
    </PublicShell>,
  );
}
