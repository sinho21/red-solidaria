import {
  ArrowLeft,
  CircleCheck,
  Clock,
  Eye,
  Lock,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuProgress, cn } from '../../components';
import { formatCop, formatUsdc, type Campaign, type MilestoneStatus } from '../../domain';
import { MilestoneStatusBadge } from '../shared/MilestoneStatusBadge';

export interface CampaignDetailViewProps {
  campaign: Campaign;
  onDonate: () => void;
  onOpenTransparency: () => void;
  onBack: () => void;
  onUploadEvidence?: () => void;
}

const MILESTONE_ICONS: Record<MilestoneStatus, LucideIcon> = {
  RELEASED: CircleCheck,
  IN_REVIEW: Clock,
  LOCKED: Lock,
};

const MILESTONE_ICON_COLORS: Record<MilestoneStatus, string> = {
  RELEASED: 'text-neu-primary-strong',
  IN_REVIEW: 'text-neu-warning',
  LOCKED: 'text-neu-muted',
};

function formatUsdcValue(amount: number): string {
  return formatUsdc(amount).replace(/\s*USDC$/i, '');
}

export function CampaignDetailView({
  campaign,
  onDonate,
  onOpenTransparency,
  onBack,
  onUploadEvidence,
}: CampaignDetailViewProps) {
  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-8 md:py-12">
      <div className="mx-auto max-w-4xl">
        <button
          type="button"
          onClick={onBack}
          className="mb-5 inline-flex cursor-pointer items-center gap-2 rounded-full border-0 bg-transparent px-1 py-1 text-sm font-semibold text-neu-muted transition-colors hover:text-neu-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Volver
        </button>

        <NeuCard padding="lg">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-neu-ink md:text-4xl">
                {campaign.title}
              </h1>
              <p className="mt-2 text-neu-muted">{campaign.summary}</p>
            </div>
            <NeuBadge tone="brand" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
              Sello Renova
            </NeuBadge>
          </div>

          <div className="mt-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-display text-lg font-semibold tabular-nums text-neu-ink">
                {formatCop(campaign.raisedCop)} / {formatCop(campaign.goalCop)} COP
              </p>
              <p className="text-sm font-medium tabular-nums text-neu-muted">
                {formatUsdcValue(campaign.raisedUsdc)} / {formatUsdc(campaign.goalUsdc)}
              </p>
            </div>
            <NeuProgress value={campaign.raisedCop} max={campaign.goalCop} className="mt-3" />
          </div>
        </NeuCard>

        <div className="mt-5 grid gap-3">
          {campaign.milestones.length === 0 ? (
            <NeuCard padding="md" className="text-center text-sm text-neu-muted">
              Esta campaña aún no tiene hitos publicados.
            </NeuCard>
          ) : null}
          {campaign.milestones.map((milestone) => {
            const MilestoneIcon = MILESTONE_ICONS[milestone.status];

            return (
              <NeuCard
                key={milestone.id}
                padding="md"
                className="flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <span
                    className={cn(
                      'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neu-surface-inset shadow-[var(--shadow-neu-inset)]',
                      MILESTONE_ICON_COLORS[milestone.status],
                    )}
                  >
                    <MilestoneIcon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-neu-muted">{milestone.title}</p>
                    <p className="font-display text-xl font-semibold tabular-nums text-neu-ink">
                      {formatCop(milestone.amountCop)} COP
                    </p>
                  </div>
                </div>

                <MilestoneStatusBadge status={milestone.status} />
              </NeuCard>
            );
          })}
        </div>

        <div className="mt-8 flex flex-col items-center gap-3">
          <NeuButton
            variant="primary"
            size="lg"
            leadingIcon={<ShieldCheck className="h-5 w-5" />}
            onClick={onDonate}
          >
            Donar con Escrow Protegido
          </NeuButton>

          <button
            type="button"
            onClick={onOpenTransparency}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border-0 bg-transparent px-2 py-1 text-sm font-semibold text-neu-muted transition-colors hover:text-neu-ink"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            Ver tablero público
          </button>

          {onUploadEvidence ? (
            <button
              type="button"
              onClick={onUploadEvidence}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-0 bg-transparent px-2 py-1 text-sm font-semibold text-neu-primary-strong transition-colors hover:underline"
            >
              Subir evidencia de hito →
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
