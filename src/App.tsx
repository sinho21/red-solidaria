import { useEffect, useState } from 'react';
import { ArrowRight, CircleCheck, Clock, Eye, Lock, ShieldCheck } from 'lucide-react';
import {
  NeuBadge,
  NeuButton,
  NeuCard,
  NeuProgress,
  TopNavBar,
} from './components';
import {
  SEED_CAMPAIGN,
  SEED_MILESTONES,
  formatCop,
  formatCopWithUsdc,
  progressRatio,
  type MilestoneStatus,
  type Role,
} from './domain';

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

function MilestoneBadge({ status }: { status: MilestoneStatus }) {
  switch (status) {
    case 'RELEASED':
      return (
        <NeuBadge tone="success" icon={<CircleCheck className="h-3.5 w-3.5" />}>
          Liberado
        </NeuBadge>
      );
    case 'IN_REVIEW':
      return (
        <NeuBadge tone="warning" icon={<Clock className="h-3.5 w-3.5" />}>
          En revisión
        </NeuBadge>
      );
    case 'LOCKED':
      return (
        <NeuBadge tone="locked" icon={<Lock className="h-3.5 w-3.5" />}>
          Protegido
        </NeuBadge>
      );
  }
}

export default function App() {
  const [role, setRole] = useState<Role>('donante');
  const [walletConnected, setWalletConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [theme, setTheme] = useState<Theme>(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const handleConnectWallet = () => {
    setConnecting(true);
    window.setTimeout(() => {
      setConnecting(false);
      setWalletConnected(true);
    }, 700);
  };

  return (
    <div className="min-h-screen">
      <TopNavBar
        role={role}
        onRoleChange={setRole}
        walletConnected={walletConnected}
        walletAddress={walletConnected ? 'GD...7F2A · Stellar Testnet' : null}
        connecting={connecting}
        onConnectWallet={handleConnectWallet}
        onDisconnectWallet={() => setWalletConnected(false)}
        theme={theme}
        onToggleTheme={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}
      />

      <main className="mx-auto w-full max-w-[1040px] px-6 py-10 md:py-14">
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neu-muted">
            Slice 0A · Sistema de diseño
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-4xl">
            Base visual de Red Solidaria
          </h1>
          <p className="mt-3 max-w-2xl text-neu-muted">
            Primitivas de Neumorfismo 2.0 listas para construir las pantallas del programa
            Renova con calma, claridad y transparencia.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <NeuCard padding="lg">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-neu-muted">
                  {SEED_CAMPAIGN.organizationName}
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-neu-ink">
                  {SEED_CAMPAIGN.title}
                </h2>
                <p className="mt-1 text-sm text-neu-muted">
                  {SEED_CAMPAIGN.summary} · {SEED_CAMPAIGN.location}
                </p>
              </div>
              <NeuBadge tone="brand" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                Sello Renova
              </NeuBadge>
            </div>

            <div className="mt-7">
              <NeuProgress
                value={SEED_CAMPAIGN.raisedCop}
                max={SEED_CAMPAIGN.goalCop}
                label="Recaudado"
                valueLabel={formatCop(SEED_CAMPAIGN.raisedCop)}
                secondaryLabel={`Meta ${formatCopWithUsdc(SEED_CAMPAIGN.goalCop)}`}
              />
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <NeuButton
                variant="primary"
                trailingIcon={<ArrowRight className="h-4 w-4" />}
              >
                Ver proyecto
              </NeuButton>
              <NeuButton variant="secondary" leadingIcon={<Eye className="h-4 w-4" />}>
                Tablero público
              </NeuButton>
            </div>
          </NeuCard>

          <NeuCard variant="inset" padding="md" className="flex flex-col justify-between gap-5">
            <div>
              <h3 className="font-display text-lg font-semibold text-neu-ink">
                Estados de hito
              </h3>
              <p className="mt-1 text-sm text-neu-muted">
                Cada avance se libera solo cuando la fundación aprueba su evidencia.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <NeuBadge tone="success" icon={<CircleCheck className="h-3.5 w-3.5" />}>
                Liberado
              </NeuBadge>
              <NeuBadge tone="warning" icon={<Clock className="h-3.5 w-3.5" />}>
                En revisión
              </NeuBadge>
              <NeuBadge tone="locked" icon={<Lock className="h-3.5 w-3.5" />}>
                Protegido
              </NeuBadge>
            </div>
            <p className="flex items-center gap-2 text-xs text-neu-muted">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Sin datos personales en blockchain.
            </p>
          </NeuCard>
        </div>

        <section className="mt-6" aria-labelledby="milestones-heading">
          <h2
            id="milestones-heading"
            className="mb-3 font-display text-lg font-semibold text-neu-ink"
          >
            Hitos de la campaña semilla
          </h2>
          <div className="grid gap-3">
            {SEED_MILESTONES.map((milestone) => (
              <NeuCard
                key={milestone.id}
                padding="md"
                className="flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <p className="text-sm font-medium text-neu-muted">{milestone.title}</p>
                  <p className="font-display text-lg font-semibold tabular-nums text-neu-ink">
                    {formatCop(milestone.amountCop)}
                  </p>
                </div>
                <MilestoneBadge status={milestone.status} />
              </NeuCard>
            ))}
          </div>
        </section>

        <p className="mt-8 text-xs text-neu-muted">
          Progreso de la campaña:{' '}
          {Math.round(progressRatio(SEED_CAMPAIGN.raisedCop, SEED_CAMPAIGN.goalCop) * 100)}%
        </p>
      </main>
    </div>
  );
}
