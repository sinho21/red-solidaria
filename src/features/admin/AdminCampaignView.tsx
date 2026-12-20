import { useMemo, useState } from 'react';
import {
  Check,
  CircleCheck,
  Clock,
  Copy,
  ExternalLink,
  FileCheck2,
  FolderKanban,
  Lock,
  Pause,
  Play,
  ReceiptText,
  ShieldCheck,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuStatCard } from '../../components';
import { formatCop, formatUsdc } from '../../domain';
import { copyTextToClipboard } from '../shared/clipboard';
import { MilestoneStatusBadge } from '../shared/MilestoneStatusBadge';
import { normalizeStellarTxHash } from '../shared/txHash';
import { useAppData } from '../shared/useAppData';

export interface AdminCampaignViewProps {
  onOpenEvidence: () => void;
  onOpenAudit: () => void;
}

function compactCop(amount: number): string {
  return formatCop(amount).replace(/\s+/g, '');
}

function formatDateTime(iso?: string): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function AdminCampaignView({
  onOpenEvidence,
  onOpenAudit,
}: AdminCampaignViewProps) {
  const app = useAppData();
  const campaign = app.campaigns.activeCampaign;
  const summary = app.transparency.summary;
  const milestones = useMemo(
    () => [...campaign.milestones].sort((a, b) => a.order - b.order),
    [campaign.milestones],
  );

  const [paused, setPaused] = useState(false);
  const [copiedContract, setCopiedContract] = useState(false);
  const [showReleaseDetail, setShowReleaseDetail] = useState(false);

  const contractId = app.escrow.snapshot.escrowId;
  const contractHash = normalizeStellarTxHash(contractId);
  const contractExplorerUrl = app.seal.getExplorerUrl(contractHash);

  const handleCopyContract = async () => {
    const ok = await copyTextToClipboard(contractId);
    if (ok) {
      setCopiedContract(true);
      window.setTimeout(() => setCopiedContract(false), 2000);
    }
  };

  const milestone1 = milestones.find((milestone) => milestone.order === 1);
  const milestone1Audit = milestone1
    ? app.escrowAudit.items.find((item) => item.milestoneId === milestone1.id)
    : undefined;
  const milestone1TxHash = milestone1Audit?.txHash
    ? normalizeStellarTxHash(milestone1Audit.txHash)
    : milestone1?.txHash
      ? normalizeStellarTxHash(milestone1.txHash)
      : null;
  const milestone1TxUrl = milestone1TxHash
    ? app.seal.getExplorerUrl(milestone1TxHash)
    : null;

  return (
    <div className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
            CAMPAÑA · ADMINISTRACIÓN
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[32px]">
            {campaign.title}
          </h1>
          <p className="mt-1 text-sm text-neu-muted">
            {campaign.organizationName} · {campaign.location}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {paused ? (
              <NeuBadge tone="warning" icon={<Pause className="h-3.5 w-3.5" />}>
                Campaña pausada
              </NeuBadge>
            ) : (
              <NeuBadge tone="success" icon={<CircleCheck className="h-3.5 w-3.5" />}>
                Campaña activa
              </NeuBadge>
            )}
            <NeuBadge tone="locked" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
              Datos personales off-chain
            </NeuBadge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <NeuButton
            variant={paused ? 'primary' : 'secondary'}
            leadingIcon={
              paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />
            }
            onClick={() => setPaused((current) => !current)}
          >
            {paused ? 'Reanudar campaña' : 'Pausar campaña'}
          </NeuButton>
          <NeuButton
            variant="secondary"
            leadingIcon={<ReceiptText className="h-4 w-4" />}
            onClick={onOpenAudit}
          >
            Ver auditoría
          </NeuButton>
        </div>
      </div>

      {paused ? (
        <div
          role="status"
          className="mt-4 rounded-[4px] border border-neu-warning-ink bg-neu-warning-soft px-4 py-3 text-sm leading-6 text-neu-warning-ink"
        >
          Campaña pausada en este panel. No se recomienda liberar nuevos hitos hasta reanudarla;
          las evidencias privadas siguen disponibles para revisión.
        </div>
      ) : null}

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <NeuStatCard
          icon={<FolderKanban className="h-4 w-4" />}
          label="Meta de campaña"
          value={formatCop(campaign.goalCop)}
          hint={formatUsdc(campaign.goalUsdc)}
        />
        <NeuStatCard
          icon={<ReceiptText className="h-4 w-4" />}
          label="Recaudado"
          value={formatCop(summary.totalRaisedCop)}
          hint={`${formatUsdc(summary.totalRaisedUsdc)} · ${summary.percentRaised}% de la meta`}
        />
        <NeuStatCard
          icon={<Lock className="h-4 w-4" />}
          label="En custodia"
          value={formatCop(summary.totalInCustodyCop)}
          hint={formatUsdc(summary.totalInCustodyUsdc)}
        />
      </div>

      <NeuCard padding="md" className="mt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-neu-muted">
              Contrato Escrow Trustless Work (Stellar Testnet)
            </p>
            <p className="mt-1 break-all font-mono text-sm text-neu-ink">{contractId}</p>
            <p className="mt-2 text-xs leading-5 text-neu-muted">
              Referencia técnica del contrato. En Stellar solo se registran IDs técnicos, montos,
              estados e hashes; nunca nombres, documentos ni facturas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <NeuButton
              variant="secondary"
              size="sm"
              leadingIcon={
                copiedContract ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
              onClick={() => {
                void handleCopyContract();
              }}
            >
              {copiedContract ? 'Copiado' : 'Copiar'}
            </NeuButton>
            {contractExplorerUrl ? (
              <a
                href={contractExplorerUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="neu-button neu-button--secondary neu-button--sm no-underline"
              >
                Explorer ↗
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : (
              <span className="neu-button neu-button--secondary neu-button--sm opacity-55">
                Explorer ↗
              </span>
            )}
          </div>
        </div>
      </NeuCard>

      <NeuCard padding="none" className="mt-5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neu-outline px-5 py-4">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-neu-primary-strong" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-neu-ink">
              Hitos y evidencias de la campaña
            </h2>
          </div>
          <span className="text-xs text-neu-muted">
            3 hitos · {formatCop(summary.totalReleasedCop)} liberados
          </span>
        </div>

        <ul className="divide-y divide-neu-outline">
          {milestones.map((milestone) => {
            const isMilestone1 = milestone.order === 1;
            const isMilestone2 = milestone.order === 2;

            return (
              <li key={milestone.id} className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-[4px] border border-neu-outline bg-neu-surface-inset px-2 text-xs font-bold text-neu-ink">
                        {milestone.order}
                      </span>
                      <h3 className="font-display text-base font-bold text-neu-ink">
                        Hito {milestone.order} · {milestone.title}
                      </h3>
                      <MilestoneStatusBadge status={milestone.status} />
                    </div>
                    <p className="mt-1 text-sm text-neu-muted">{milestone.deliverable}</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-neu-ink">
                      {compactCop(milestone.amountCop)} COP · {formatUsdc(milestone.amountUsdc)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                    {isMilestone1 ? (
                      <NeuButton
                        variant="secondary"
                        size="sm"
                        leadingIcon={<FileCheck2 className="h-3.5 w-3.5" />}
                        onClick={() => setShowReleaseDetail((current) => !current)}
                      >
                        Ver comprobante privado y on-chain
                      </NeuButton>
                    ) : null}
                    {isMilestone2 ? (
                      <NeuButton
                        variant="primary"
                        size="sm"
                        leadingIcon={<FileCheck2 className="h-3.5 w-3.5" />}
                        onClick={onOpenEvidence}
                      >
                        Revisar y decidir evidencia →
                      </NeuButton>
                    ) : null}
                    {!isMilestone1 && !isMilestone2 ? (
                      <NeuButton
                        variant="secondary"
                        size="sm"
                        disabled
                        leadingIcon={<Clock className="h-3.5 w-3.5" />}
                      >
                        Esperando fondeo completo
                      </NeuButton>
                    ) : null}
                  </div>
                </div>

                {isMilestone1 && showReleaseDetail ? (
                  <div className="mt-4 grid gap-3 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-4 md:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                        Comprobante privado (off-chain)
                      </p>
                      <p className="mt-1 text-sm font-semibold text-neu-ink">
                        Expediente de ejecución del Hito 1
                      </p>
                      <p className="mt-1 text-xs leading-5 text-neu-muted">
                        Archivo y soportes en la bóveda privada de la fundación. No se publican en
                        Stellar ni contienen datos personales on-chain.
                      </p>
                      <p className="mt-2 text-xs text-neu-muted">
                        Liberado:{' '}
                        <span className="font-medium text-neu-ink">
                          {formatDateTime(milestone.releasedAt ?? milestone1Audit?.releasedAt)}
                        </span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                        Tx de liberación en Stellar Testnet (sin 0x)
                      </p>
                      {milestone1TxHash ? (
                        <>
                          <p className="mt-1 break-all font-mono text-[11px] leading-5 text-neu-ink">
                            {milestone1TxHash}
                          </p>
                          {milestone1TxUrl ? (
                            <a
                              href={milestone1TxUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-neu-primary-strong hover:underline"
                            >
                              Ver comprobante on-chain ↗
                            </a>
                          ) : null}
                        </>
                      ) : (
                        <p className="mt-1 text-xs text-neu-muted">
                          Sin hash técnico disponible.
                        </p>
                      )}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </NeuCard>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-neu-outline bg-neu-surface px-4 py-3">
        <p className="text-xs leading-5 text-neu-muted">
          La evidencia privada del Hito 2 permanece off-chain. Solo la huella SHA-256 se usa como
          referencia técnica al liberar el escrow.
        </p>
        <NeuButton variant="ghost" size="sm" onClick={onOpenEvidence}>
          Ir a revisión de evidencia →
        </NeuButton>
      </div>
    </div>
  );
}
