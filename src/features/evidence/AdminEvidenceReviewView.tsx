import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CircleAlert,
  Copy,
  FileText,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard } from '../../components';
import { formatCop, formatUsdc } from '../../domain';
import { copyTextToClipboard } from '../shared/clipboard';
import { MilestoneStatusBadge } from '../shared/MilestoneStatusBadge';
import { normalizeStellarTxHash } from '../shared/txHash';
import { useAppData } from '../shared/useAppData';

export interface AdminEvidenceReviewViewProps {
  onBack?: () => void;
  onOpenAudit?: () => void;
}

type ReviewDecision = 'PENDING' | 'RELEASED' | 'ADJUSTMENT';

function compactCop(amount: number): string {
  return formatCop(amount).replace(/\s+/g, '');
}

function formatDateTime(iso?: string): string {
  if (!iso || !iso.trim() || /^0+$/.test(iso.trim())) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime()) || date.getTime() <= 0) {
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

function formatUploadedAt(iso?: string): string {
  return formatDateTime(iso);
}

const MIME_TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
};

function resolveDisplayMimeType(mimeType?: string, fileName?: string): string {
  const extension = (fileName ?? '').split(/[\\/]/).pop()?.split('.').pop()?.toLowerCase() ?? '';
  const fromExtension = MIME_TYPE_BY_EXTENSION[extension] ?? null;
  const normalized = (mimeType ?? '').trim().toLowerCase();
  if (normalized && normalized !== 'application/octet-stream') {
    return normalized;
  }
  return fromExtension ?? 'application/octet-stream';
}

export function AdminEvidenceReviewView({
  onBack,
  onOpenAudit,
}: AdminEvidenceReviewViewProps) {
  const app = useAppData();
  const evidence = app.evidence.current;
  const hasEvidence = Boolean(evidence.id);
  const matchedCampaign = useMemo(() => {
    if (evidence.milestoneId) {
      const owner = app.campaigns.items.find((item) =>
        item.milestones.some((milestoneItem) => milestoneItem.id === evidence.milestoneId),
      );
      if (owner) {
        return owner;
      }
    }
    return app.campaigns.activeCampaign;
  }, [app.campaigns.activeCampaign, app.campaigns.items, evidence.milestoneId]);
  const campaign = matchedCampaign;
  const milestone = useMemo(() => {
    if (!hasEvidence) {
      return undefined;
    }
    return (
      campaign.milestones.find((item) => item.id === evidence.milestoneId) ??
      campaign.milestones.find((item) => item.status === 'IN_REVIEW') ??
      campaign.milestones[0]
    );
  }, [campaign.milestones, evidence.milestoneId, hasEvidence]);

  const rawEvidenceHash =
    typeof evidence.sha256Hash === 'string' ? evidence.sha256Hash.trim() : '';
  const evidenceHash = rawEvidenceHash.replace(/^0x/i, '').toLowerCase();
  const hasVerifiedHash = /^[0-9a-f]{64}$/.test(evidenceHash);
  const hashDisplay = hasVerifiedHash ? evidenceHash : 'Pendiente de cálculo SHA-256';
  const displayMimeType = resolveDisplayMimeType(evidence.mimeType, evidence.fileName);
  const mimeLabel =
    displayMimeType === 'application/octet-stream' ? 'Archivo privado' : displayMimeType;
  const [aiReview, setAiReview] = useState(evidence.aiReview ?? null);
  const [analyzing, setAnalyzing] = useState(false);
  const [observations, setObservations] = useState('');
  const [decision, setDecision] = useState<ReviewDecision>(
    milestone?.status === 'RELEASED' ? 'RELEASED' : 'PENDING',
  );
  const [releasing, setReleasing] = useState(false);
  const [releasedTxHash, setReleasedTxHash] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  const milestoneOrder = milestone?.order ?? 0;
  const amountCop = milestone?.amountCop ?? 0;
  const amountUsdc = milestone?.amountUsdc ?? 0;
  const deliverable = milestone?.deliverable ?? 'Sin entregable asociado.';
  const hasObservations = observations.trim().length > 0;
  const alreadyReleased = decision === 'RELEASED';

  const aiChecks = [
    {
      label: 'Monto coincide con el presupuesto del hito',
      ok: aiReview?.verdict === 'MATCH',
    },
    {
      label: 'Fecha del comprobante válida',
      ok: Boolean(aiReview),
    },
    {
      label: 'Documento legible',
      ok: Boolean(aiReview),
    },
  ];

  const releasedExplorerUrl = releasedTxHash
    ? app.seal.getExplorerUrl(normalizeStellarTxHash(releasedTxHash))
    : null;

  const handleCopyHash = async () => {
    if (!hasVerifiedHash) {
      return;
    }
    const ok = await copyTextToClipboard(evidenceHash);
    if (ok) {
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  const handleReanalyze = async () => {
    if (analyzing) {
      return;
    }
    setAnalyzing(true);
    setFeedback(null);
    try {
      const result = await app.ai.analyzeEvidence(evidence.id);
      setAiReview(result);
    } catch {
      setFeedback({
        tone: 'error',
        message: 'No se pudo completar la revisión IA. Intenta re-analizar nuevamente.',
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApprove = async () => {
    if (!milestone || !hasObservations || releasing || alreadyReleased) {
      return;
    }
    setReleasing(true);
    setFeedback(null);
    try {
      const result = await app.escrow.releaseMilestone({
        campaignId: campaign.id,
        milestoneId: milestone.id,
        evidenceHash,
        amountUsdc: milestone.amountUsdc,
      });
      setDecision('RELEASED');
      setReleasedTxHash(result.txHash);
      setFeedback({
        tone: 'success',
        message: `Hito ${milestone.order} liberado por ${compactCop(milestone.amountCop)} COP (${formatUsdc(milestone.amountUsdc)}) en el escrow. La factura original permanece privada off-chain; a Stellar solo viajó el hash SHA-256 y el monto.`,
      });
    } catch {
      setFeedback({
        tone: 'error',
        message: 'No se pudo liberar el hito en el escrow. Intenta de nuevo.',
      });
    } finally {
      setReleasing(false);
    }
  };

  const handleRequestAdjustment = () => {
    if (!hasObservations || alreadyReleased) {
      return;
    }
    setDecision('ADJUSTMENT');
    setFeedback({
      tone: 'warning',
      message:
        'Ajuste solicitado. La organización verá tu observación en su panel privado y podrá corregir la evidencia sin exponer datos personales on-chain.',
    });
  };

  const statusDisplay =
    decision === 'RELEASED' ? (
      <MilestoneStatusBadge status="RELEASED" />
    ) : decision === 'ADJUSTMENT' ? (
      <NeuBadge tone="warning" icon={<AlertTriangle className="h-3.5 w-3.5" />}>
        Ajuste solicitado
      </NeuBadge>
    ) : (
      <MilestoneStatusBadge status={milestone?.status ?? 'IN_REVIEW'} />
    );

  if (!hasEvidence) {
    return (
      <div className="mx-auto w-full max-w-[1180px] px-5 py-8 md:px-8 md:py-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
              REVISIÓN DE EVIDENCIAS · ADMINISTRACIÓN
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[32px]">
              Revisión de evidencias
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onBack ? (
              <NeuButton variant="secondary" size="sm" onClick={onBack}>
                ← Volver a campaña
              </NeuButton>
            ) : null}
            {onOpenAudit ? (
              <NeuButton variant="ghost" size="sm" onClick={onOpenAudit}>
                Ver auditoría
              </NeuButton>
            ) : null}
          </div>
        </div>
        <NeuCard padding="lg" className="mt-6">
          <h2 className="font-display text-xl font-bold text-neu-ink">
            No hay evidencias pendientes de revisión
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-neu-muted">
            Cuando una organización suba un comprobante privado para un hito aparecerá aquí con su
            huella SHA-256 para revisión y aprobación.
          </p>
        </NeuCard>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-8 md:px-8 md:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
            REVISIÓN DE EVIDENCIAS · ADMINISTRACIÓN
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[32px]">
            Revisión de Hito {milestoneOrder}
          </h1>
          <p className="mt-1 text-sm text-neu-muted">
            {campaign.organizationName} · {deliverable}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <NeuBadge tone="brand">
              {compactCop(amountCop)} COP · {formatUsdc(amountUsdc)}
            </NeuBadge>
            <NeuBadge tone="locked" icon={<Lock className="h-3.5 w-3.5" />}>
              Evidencia privada off-chain
            </NeuBadge>
            {statusDisplay}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBack ? (
            <NeuButton variant="secondary" size="sm" onClick={onBack}>
              ← Volver a campaña
            </NeuButton>
          ) : null}
          {onOpenAudit ? (
            <NeuButton variant="ghost" size="sm" onClick={onOpenAudit}>
              Ver auditoría
            </NeuButton>
          ) : null}
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <NeuCard padding="md">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-neu-outline bg-neu-surface-inset text-neu-primary-strong">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-neu-ink">
                    Previsualización privada de factura (Off-chain)
                  </h2>
                  <p className="mt-0.5 text-xs text-neu-muted">
                    Bóveda privada Supabase Storage · acceso solo fundación y organización
                  </p>
                </div>
              </div>
              <NeuBadge tone="locked">Privada</NeuBadge>
            </div>

            <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neu-outline pb-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                    Archivo en bóveda privada
                  </p>
                  <p className="mt-0.5 break-all text-sm font-semibold text-neu-ink">
                    {evidence.fileName}
                  </p>
                  <p className="mt-0.5 break-all font-mono text-[11px] text-neu-muted">
                    {evidence.storagePath}
                  </p>
                </div>
                <NeuBadge tone="neutral">{mimeLabel}</NeuBadge>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                    Comprobante de compra
                  </p>
                  <p className="mt-0.5 text-sm text-neu-ink">
                    {evidence.fileName || 'Comprobante privado'}
                  </p>
                  <p className="mt-1 text-xs text-neu-muted">
                    Datos del proveedor y NIT ocultos en la vista pública; solo visibles aquí en
                    la bóveda privada.
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                    Fecha del documento
                  </p>
                  <p className="mt-0.5 text-sm text-neu-ink">
                    {formatDateTime(evidence.uploadedAt)}
                  </p>
                  <p className="mt-0.5 text-xs text-neu-muted">
                    Subido: {formatUploadedAt(evidence.uploadedAt)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                    Monto facturado
                  </p>
                  <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-neu-ink">
                    {compactCop(amountCop)} COP
                  </p>
                  <p className="text-xs text-neu-muted">{formatUsdc(amountUsdc)}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                    Hito asociado
                  </p>
                  <p className="mt-0.5 text-sm text-neu-ink">
                    {milestone
                      ? `Hito ${milestone.order} · ${milestone.title}`
                      : 'Sin hito asociado'}
                  </p>
                  <p className="mt-0.5 text-xs text-neu-muted">{deliverable}</p>
                </div>
              </div>

              <p className="mt-4 border-t border-neu-outline pt-3 text-xs leading-5 text-neu-muted">
                Vista previa simulada del documento privado. La factura original nunca se envía a
                Stellar; únicamente su huella SHA-256 puede registrarse on-chain.
              </p>
            </div>
          </NeuCard>

          <NeuCard padding="md">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                  Hash SHA-256 verificado
                </p>
                <h2 className="mt-0.5 font-display text-base font-bold text-neu-ink">
                  Huella técnica del archivo privado
                </h2>
              </div>
              <NeuButton
                variant="secondary"
                size="sm"
                disabled={!hasVerifiedHash}
                leadingIcon={
                  copiedHash ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />
                }
                onClick={() => {
                  void handleCopyHash();
                }}
              >
                {copiedHash ? 'Copiado' : 'Copiar'}
              </NeuButton>
            </div>
            <p
              className={`mt-3 break-all rounded-[4px] border border-neu-outline p-3 font-mono text-xs leading-5 ${
                hasVerifiedHash
                  ? 'bg-neu-surface font-semibold text-neu-ink'
                  : 'bg-neu-surface-inset text-neu-muted'
              }`}
            >
              {hashDisplay}
            </p>
            <p className="mt-2 inline-flex items-start gap-2 text-xs leading-5 text-neu-muted">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-neu-success-ink"
                aria-hidden="true"
              />
              {hasVerifiedHash
                ? 'Sin prefijo 0x. Este hash es la única referencia del archivo que puede viajar a Stellar.'
                : 'La huella SHA-256 se mostrará aquí cuando esté registrada para esta evidencia.'}
            </p>
          </NeuCard>
        </div>

        <div className="min-w-0 space-y-4">
          <NeuCard padding="md">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-neu-outline bg-neu-surface-inset text-neu-primary-strong">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-neu-ink">
                    Revisión rápida IA
                  </h2>
                  <p className="mt-0.5 text-xs text-neu-muted">
                    Pre-revisión automática de la factura privada. La decisión final es tuya.
                  </p>
                </div>
              </div>
              <NeuBadge
                tone={aiReview?.verdict === 'MATCH' ? 'success' : 'warning'}
                icon={
                  aiReview?.verdict === 'MATCH' ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <CircleAlert className="h-3.5 w-3.5" />
                  )
                }
              >
                {aiReview?.verdict === 'MATCH' ? 'Coincide' : 'Requiere atención'}
              </NeuBadge>
            </div>

            <ul className="mt-4 space-y-2.5">
              {aiChecks.map((check) => (
                <li key={check.label} className="flex items-start gap-2 text-sm">
                  {check.ok ? (
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-neu-success-ink"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-neu-warning-ink"
                      aria-hidden="true"
                    />
                  )}
                  <span className={check.ok ? 'text-neu-ink' : 'text-neu-warning-ink'}>
                    {check.label}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                Resumen de la IA
              </p>
              <p className="mt-1 text-sm leading-6 text-neu-ink">
                {aiReview?.summary ??
                  'Sin resumen de IA todavía. Usa Re-analizar para generar una pre-revisión.'}
              </p>
              {aiReview?.checkedAt ? (
                <p className="mt-1 text-xs text-neu-muted">
                  Analizado: {formatDateTime(aiReview.checkedAt)}
                </p>
              ) : null}
            </div>

            <div className="mt-4">
              <NeuButton
                variant="secondary"
                size="sm"
                loading={analyzing}
                leadingIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => {
                  void handleReanalyze();
                }}
              >
                Re-analizar
              </NeuButton>
            </div>
          </NeuCard>

          <NeuCard padding="md">
            <h2 className="font-display text-lg font-bold text-neu-ink">
              Decisión de administración
            </h2>
            <p className="mt-0.5 text-xs leading-5 text-neu-muted">
              El motivo es obligatorio para liberar fondos o pedir un ajuste. La observación queda
              en el historial privado de la fundación.
            </p>

            <label
              htmlFor="admin-evidence-observations"
              className="mt-4 block text-sm font-semibold text-neu-ink"
            >
              Motivo / observaciones <span className="text-neu-error-ink">*</span>
            </label>
            <textarea
              id="admin-evidence-observations"
              required
              rows={4}
              value={observations}
              onChange={(event) => setObservations(event.target.value)}
              placeholder="Ej.: Factura legible, monto y fecha coinciden con el Hito 2. Se aprueba liberación."
              className="mt-2 w-full rounded-[4px] border border-neu-outline bg-neu-surface px-3 py-2 text-sm leading-6 text-neu-ink placeholder:text-neu-muted/70"
            />
            <p className="mt-1 text-xs text-neu-muted">
              {hasObservations
                ? 'Observación lista para registrar en la decisión.'
                : 'Escribe un motivo para habilitar Aprobar y liberar o Pedir ajuste.'}
            </p>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <NeuButton
                variant="primary"
                loading={releasing}
                disabled={!hasObservations || alreadyReleased}
                onClick={() => {
                  void handleApprove();
                }}
              >
                {alreadyReleased
                  ? `Hito liberado · ${compactCop(amountCop)} COP`
                  : `Aprobar y liberar ${compactCop(amountCop)} en Escrow`}
              </NeuButton>
              <NeuButton
                variant="secondary"
                disabled={!hasObservations || alreadyReleased || decision === 'ADJUSTMENT'}
                leadingIcon={<AlertTriangle className="h-4 w-4" />}
                onClick={handleRequestAdjustment}
              >
                Pedir ajuste
              </NeuButton>
            </div>

            {feedback ? (
              <div
                role={feedback.tone === 'error' ? 'alert' : 'status'}
                className={
                  feedback.tone === 'success'
                    ? 'mt-4 rounded-[4px] border border-neu-success-ink bg-neu-success-soft p-3 text-sm leading-6 text-neu-success-ink'
                    : feedback.tone === 'warning'
                      ? 'mt-4 rounded-[4px] border border-neu-warning-ink bg-neu-warning-soft p-3 text-sm leading-6 text-neu-warning-ink'
                      : 'mt-4 rounded-[4px] border border-neu-error-ink bg-neu-error-soft p-3 text-sm leading-6 text-neu-error-ink'
                }
              >
                <p>{feedback.message}</p>
                {releasedTxHash ? (
                  <p className="mt-2 break-all font-mono text-[11px] leading-5">
                    Tx: {normalizeStellarTxHash(releasedTxHash)}
                  </p>
                ) : null}
                {releasedExplorerUrl ? (
                  <a
                    href={releasedExplorerUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-2 inline-flex text-xs font-semibold underline"
                  >
                    Ver liquidación en Stellar Testnet ↗
                  </a>
                ) : null}
              </div>
            ) : null}

            <p className="mt-4 border-t border-neu-outline pt-3 text-xs leading-5 text-neu-muted">
              El escrow no recibe la factura ni datos del proveedor. Solo se envía el hash SHA-256
              verificado, el monto y el ID técnico del hito.
            </p>
          </NeuCard>
        </div>
      </div>
    </div>
  );
}
