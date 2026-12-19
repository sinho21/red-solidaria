import { ArrowRight, CircleCheck, Eye, Leaf, ShieldCheck } from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuProgress, NeuStatCard } from '../../components';
import { formatCop, formatUsdc, type Campaign, type TransparencySummary } from '../../domain';

export interface HomeViewProps {
  campaign: Campaign;
  summary: TransparencySummary;
  onOpenCampaign: () => void;
  onOpenTransparency: () => void;
}

export function HomeView({
  campaign,
  summary,
  onOpenCampaign,
  onOpenTransparency,
}: HomeViewProps) {
  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-10 md:py-14">
      <div className="text-center">
        <p className="text-sm font-medium text-neu-muted">
          Programa Renova · Fundación Reciclando Sonrisas
        </p>
        <h1 className="mx-auto mt-4 max-w-3xl font-display text-4xl font-bold leading-[1.15] tracking-tight text-neu-ink md:text-5xl">
          Apoya proyectos reales con total transparencia
        </h1>
      </div>

      <NeuCard padding="lg" className="mx-auto mt-10 max-w-4xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-neu-ink">
              {campaign.title}
            </h2>
            <p className="mt-1 text-neu-muted">
              {campaign.summary} · {campaign.location}
            </p>
          </div>
          <NeuBadge tone="brand" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
            Sello Renova
          </NeuBadge>
        </div>

        <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
          <p className="font-display text-3xl font-bold tabular-nums tracking-tight text-neu-ink md:text-4xl">
            {formatCop(campaign.raisedCop)} COP{' '}
            <span className="font-sans text-base font-medium text-neu-muted">recaudados</span>
          </p>
          <p className="text-sm font-medium text-neu-muted">
            Meta {formatCop(campaign.goalCop)} COP (~{formatUsdc(campaign.goalUsdc)})
          </p>
        </div>

        <NeuProgress value={campaign.raisedCop} max={campaign.goalCop} className="mt-4" />

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onOpenTransparency}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border-0 bg-transparent px-2 py-1 text-sm font-semibold text-neu-muted transition-colors hover:text-neu-ink"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            Tablero público
          </button>

          <NeuButton
            variant="primary"
            size="lg"
            trailingIcon={<ArrowRight className="h-4 w-4" />}
            onClick={onOpenCampaign}
          >
            Ver proyecto
          </NeuButton>
        </div>
      </NeuCard>

      <div className="mx-auto mt-8 grid max-w-4xl gap-4 sm:grid-cols-3">
        <NeuStatCard
          icon={<ShieldCheck className="h-4 w-4" />}
          label="Protegido en escrow"
          value={formatCop(summary.totalInCustodyCop)}
        />
        <NeuStatCard
          icon={<CircleCheck className="h-4 w-4" />}
          label="Hitos liberados"
          value={summary.releasedMilestones}
        />
        <NeuStatCard
          icon={<Leaf className="h-4 w-4" />}
          label="Proyectos activos"
          value={summary.activeCampaigns}
        />
      </div>
    </div>
  );
}
