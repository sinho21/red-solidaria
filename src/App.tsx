import { useEffect, useState } from 'react';
import { TopNavBar } from './components';
import { SEED_TRAINING_MODULES, type Role } from './domain';
import {
  CampaignDetailView,
  DonationFlow,
  HomeView,
  ROLE_LANDING_VIEW,
  TrainingSealView,
  TransparencyView,
  useDemoState,
  type AppView,
} from './features';

type Theme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'red-solidaria-theme';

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
          />
        );
      case 'campaign':
        return (
          <CampaignDetailView
            campaign={campaign}
            onDonate={() => navigate('donation')}
            onOpenTransparency={() => navigate('transparency')}
            onBack={() => navigate(ROLE_LANDING_VIEW[role])}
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
      />

      <main>{renderView()}</main>
    </div>
  );
}
