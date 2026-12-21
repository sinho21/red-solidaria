import { useState } from 'react';
import {
  ArrowLeft,
  CircleCheck,
  Clock,
  Lock,
  Share2,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuProgress } from '../../components';
import { formatCop, formatUsdc, type Campaign } from '../../domain';
import { copyTextToClipboard } from '../shared/clipboard';
import { MilestoneStatusBadge } from '../shared/MilestoneStatusBadge';
import { normalizeStellarTxHash, shortenTxHash } from '../shared/txHash';

export interface CampaignDetailViewProps {
  campaign: Campaign;
  onDonate: (amountUsdc?: number) => void;
  onOpenTransparency: () => void;
  onBack: () => void;
  getExplorerUrl: (txHash: string) => string | null;
}

const QUICK_AMOUNTS_USDC = [10, 25, 50, 100];

function usdcNumber(amount: number): string {
  return formatUsdc(amount).replace(/\s*USDC$/i, '');
}

function milestoneAmountLabel(amountCop: number, amountUsdc: number): string {
  return `${formatCop(amountCop)} (${formatUsdc(amountUsdc)})`;
}

export function CampaignDetailView({
  campaign,
  onDonate,
  onOpenTransparency,
  onBack,
  getExplorerUrl,
}: CampaignDetailViewProps) {
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const hasCampaign = Boolean(campaign.id);
  const sealIssued = campaign.seal.state === 'ISSUED';
  const milestones = [...campaign.milestones].sort((a, b) => a.order - b.order);
  const percentRaised =
    campaign.goalCop > 0 ? Math.round((campaign.raisedCop / campaign.goalCop) * 100) : 0;
  const shortTitle = campaign.title.split(' — ')[0] || campaign.title;

  if (!hasCampaign) {
    return (
      <div className="mx-auto w-full max-w-[1180px] px-5 py-8 md:py-12">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex cursor-pointer items-center gap-2 rounded-[4px] border-0 bg-transparent px-1 py-1 text-sm font-semibold text-neu-muted transition-colors hover:text-neu-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Volver
        </button>
        <NeuCard padding="lg" className="mt-5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-neu-ink">
            No hay campañas publicadas todavía
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-neu-muted">
            Cuando una organización registre y publique una campaña con hitos verificables,
            podrás consultar su detalle y apoyar desde aquí.
          </p>
        </NeuCard>
      </div>
    );
  }

  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const copied = await copyTextToClipboard(url);
    setShareFeedback(
      copied ? 'Enlace copiado al portapapeles.' : `Copia este enlace: ${url}`,
    );
  };

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-8 md:py-12">
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[4px] border-0 bg-transparent px-1 py-1 text-sm font-semibold text-neu-muted transition-colors hover:text-neu-ink"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver
          </button>

          <NeuCard padding="lg">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-neu-muted">
                  {campaign.organizationName}
                </p>
                <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-4xl">
                  {shortTitle}
                </h1>
                {campaign.location ? (
                  <p className="mt-1 text-sm text-neu-muted">{campaign.location}</p>
                ) : null}
              </div>
              {sealIssued ? (
                <NeuBadge tone="success" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                  Sello Renova ✓
                </NeuBadge>
              ) : (
                <NeuBadge tone="warning">
                  {campaign.seal.state === 'PENDING' ? 'Sello en verificación' : 'Sello pendiente'}
                </NeuBadge>
              )}
            </div>
            <p className="mt-5 text-base leading-7 text-neu-ink">
              {campaign.summary ||
                'Proyecto comunitario financiado por hitos verificables.'}
            </p>
          </NeuCard>

          <section aria-labelledby="deliverables-heading">
            <h2
              id="deliverables-heading"
              className="font-display text-xl font-bold tracking-tight text-neu-ink"
            >
              Entregables verificables
            </h2>
            <p className="mt-1 text-sm text-neu-muted">
              Cada hito se paga solo cuando la fundación revisa y aprueba sus comprobantes.
            </p>

            <div className="mt-4 grid gap-4">
              {milestones.length === 0 ? (
                <NeuCard padding="md" className="text-sm text-neu-muted">
                  Esta campaña aún no tiene hitos publicados.
                </NeuCard>
              ) : null}

              {milestones.map((milestone) => {
                const heading = milestone.title || `Hito ${milestone.order}`;
                const description = milestone.deliverable;
                const txHash = milestone.txHash
                  ? normalizeStellarTxHash(milestone.txHash)
                  : null;
                const explorerUrl = txHash ? getExplorerUrl(txHash) : null;

                return (
                  <NeuCard key={milestone.id} padding="md">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-neu-muted">
                          Hito {milestone.order}
                        </p>
                        <h3 className="mt-1 font-display text-lg font-bold tracking-tight text-neu-ink">
                          {heading}
                        </h3>
                        {description ? (
                          <p className="mt-1 text-sm leading-6 text-neu-muted">
                            {description}
                          </p>
                        ) : null}
                      </div>
                      <p className="shrink-0 font-display text-lg font-bold tabular-nums tracking-tight text-neu-ink">
                        {milestoneAmountLabel(milestone.amountCop, milestone.amountUsdc)}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-neu-outline pt-3">
                      <MilestoneStatusBadge status={milestone.status} />

                      {milestone.status === 'RELEASED' ? (
                        explorerUrl ? (
                          <a
                            href={explorerUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                            title={txHash ? shortenTxHash(txHash) : undefined}
                            className="inline-flex items-center gap-1 text-sm font-semibold text-neu-primary-strong hover:underline"
                          >
                            Ver comprobante on-chain ↗
                          </a>
                        ) : (
                          <span className="text-sm font-semibold text-neu-primary-strong">
                            Ver comprobante on-chain ↗
                          </span>
                        )
                      ) : null}

                      {milestone.status === 'IN_REVIEW' ? (
                        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#78350F]">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          En revisión por la fundación
                        </span>
                      ) : null}

                      {milestone.status === 'LOCKED' ? (
                        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-neu-muted">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Protegido / por recaudar
                        </span>
                      ) : null}
                    </div>
                  </NeuCard>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <NeuCard padding="lg">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-neu-muted">
                Recaudación del proyecto
              </p>
              <p className="mt-2 font-display text-3xl font-bold tabular-nums tracking-tight text-neu-ink">
                {formatCop(campaign.raisedCop)} COP
              </p>
              <p className="mt-1 text-sm text-neu-muted">
                de {formatCop(campaign.goalCop)} COP ({formatUsdc(campaign.goalUsdc)})
              </p>
              <NeuProgress
                value={campaign.raisedCop}
                max={campaign.goalCop}
                label={`${percentRaised}% recaudado`}
                valueLabel={`${usdcNumber(campaign.raisedUsdc)} / ${formatUsdc(campaign.goalUsdc)}`}
                className="mt-4"
              />

              <div className="mt-6">
                <p className="text-sm font-semibold text-neu-ink">Montos rápidos</p>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {QUICK_AMOUNTS_USDC.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => onDonate(amount)}
                      className="rounded-[4px] border border-neu-outline bg-neu-surface px-2 py-2 text-center text-sm font-semibold tabular-nums text-neu-ink transition-colors hover:border-neu-primary-strong hover:bg-neu-hero hover:text-neu-hero-ink"
                    >
                      {amount} <span className="text-xs font-medium">USDC</span>
                    </button>
                  ))}
                </div>
              </div>

              <NeuButton
                variant="primary"
                size="lg"
                fullWidth
                leadingIcon={<Wallet className="h-4 w-4" />}
                className="mt-5"
                onClick={() => onDonate()}
              >
                Donar con Escrow Protegido
              </NeuButton>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <NeuButton
                  variant="secondary"
                  size="sm"
                  leadingIcon={<Share2 className="h-4 w-4" />}
                  onClick={handleShare}
                >
                  Compartir
                </NeuButton>
                <button
                  type="button"
                  onClick={onOpenTransparency}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border-0 bg-transparent px-1 py-1 text-sm font-semibold text-neu-primary-strong transition-colors hover:underline"
                >
                  Ver tablero público
                </button>
              </div>

              {shareFeedback ? (
                <p
                  role="status"
                  className="mt-3 break-all text-xs font-medium text-neu-muted"
                >
                  {shareFeedback}
                </p>
              ) : null}

              <div className="mt-4 flex items-start gap-2 border-t border-neu-outline pt-4 text-xs leading-5 text-neu-muted">
                <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neu-primary-strong" aria-hidden="true" />
                <p>
                  Tu aporte queda en custodia protegida y se libera por hitos comprobados. Sin
                  costos ocultos.
                </p>
              </div>
            </NeuCard>
          </div>
        </aside>
      </div>
    </div>
  );
}
