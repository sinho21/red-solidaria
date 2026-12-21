import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard } from '../../components';
import { formatCop, formatUsdc } from '../../domain';
import { copyTextToClipboard } from '../shared/clipboard';
import { MilestoneStatusBadge } from '../shared/MilestoneStatusBadge';
import { useAppData } from '../shared/useAppData';

export interface OrgEvidenceViewProps {
  initialMilestoneId?: string;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const ACCEPT_ATTR = 'application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp';

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function OrgEvidenceView({ initialMilestoneId }: OrgEvidenceViewProps) {
  const app = useAppData();
  const campaign = app.campaigns.activeCampaign;
  const milestones = useMemo(
    () => [...campaign.milestones].sort((a, b) => a.order - b.order),
    [campaign.milestones],
  );

  const defaultMilestoneId = useMemo(() => {
    const preferred = milestones.find((milestone) => milestone.status === 'IN_REVIEW');
    return preferred?.id ?? milestones[0]?.id ?? '';
  }, [milestones]);

  const [selectedMilestoneId, setSelectedMilestoneId] = useState(
    initialMilestoneId && milestones.some((milestone) => milestone.id === initialMilestoneId)
      ? initialMilestoneId
      : defaultMilestoneId,
  );
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [hash, setHash] = useState('');
  const [hashing, setHashing] = useState(false);
  const [hashError, setHashError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hashRequestRef = useRef(0);

  useEffect(() => {
    if (
      initialMilestoneId &&
      milestones.some((milestone) => milestone.id === initialMilestoneId)
    ) {
      setSelectedMilestoneId(initialMilestoneId);
    }
  }, [initialMilestoneId, milestones]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const selectedMilestone =
    milestones.find((milestone) => milestone.id === selectedMilestoneId) ?? milestones[0];
  const existingEvidence = selectedMilestone
    ? app.evidence.byMilestoneId[selectedMilestone.id]
    : undefined;
  const needsAdjustment = existingEvidence?.aiReview?.verdict === 'NEEDS_REVIEW';

  const clearFile = () => {
    hashRequestRef.current += 1;
    setFile(null);
    setHash('');
    setHashError(null);
    setHashing(false);
    setFileError(null);
    setPreviewOpen(false);
    setSubmitted(false);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const handleSelectedFile = (nextFile: File | undefined) => {
    if (!nextFile) return;
    setFileError(null);
    setSubmitted(false);

    if (!ALLOWED_TYPES.has(nextFile.type)) {
      setFileError('Formato no permitido. Sube un PDF, JPG, PNG o WebP.');
      return;
    }
    if (nextFile.size > MAX_FILE_BYTES) {
      setFileError('El archivo supera 10 MB. Elige un archivo más liviano.');
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setFile(nextFile);
    setPreviewUrl(URL.createObjectURL(nextFile));
    setPreviewOpen(false);
    setHash('');
    setHashError(null);
    setHashing(true);

    const requestId = hashRequestRef.current + 1;
    hashRequestRef.current = requestId;
    void app
      .sha256File(nextFile)
      .then((digest) => {
        if (hashRequestRef.current !== requestId) return;
        setHash(digest.replace(/^0x/i, '').toLowerCase());
      })
      .catch(() => {
        if (hashRequestRef.current !== requestId) return;
        setHashError('No se pudo calcular la huella en este navegador.');
      })
      .finally(() => {
        if (hashRequestRef.current === requestId) {
          setHashing(false);
        }
      });
  };

  const handleCopyHash = async () => {
    if (!hash) return;
    const copied = await copyTextToClipboard(hash);
    if (copied) {
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  const handleSubmit = async () => {
    if (!file || !hash || !selectedMilestone || !campaign.id || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setSubmitted(false);
    try {
      await app.evidence.submitEvidence({
        campaignId: campaign.id,
        milestoneId: selectedMilestone.id,
        file,
        fileName: file.name,
      });
      setSubmitted(true);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? `No se pudo enviar la evidencia: ${error.message}`
          : 'No se pudo enviar la evidencia. Intenta de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1040px] px-5 py-8 md:px-8 md:py-10">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
        EVIDENCIAS DE HITO
      </p>
      <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[32px]">
        Subir evidencia privada
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-neu-muted">
        Sube la factura o foto del hito. El archivo se queda en tu espacio privado; solo la huella
        SHA-256 viaja a Stellar.
      </p>

      <NeuCard padding="md" className="mt-6 md:p-6">
        <div role="tablist" aria-label="Hitos de la campaña" className="flex flex-wrap gap-2">
          {milestones.map((milestone) => {
            const isActive = milestone.id === selectedMilestone?.id;
            return (
              <button
                key={milestone.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setSelectedMilestoneId(milestone.id);
                  setSubmitted(false);
                }}
                className={
                  isActive
                    ? 'rounded-[4px] border border-neu-primary-strong bg-neu-hero px-4 py-2 text-sm font-semibold text-neu-hero-ink'
                    : 'rounded-[4px] border border-neu-outline bg-neu-surface px-4 py-2 text-sm font-semibold text-neu-muted hover:bg-neu-surface-inset'
                }
              >
                Hito {milestone.order}
              </button>
            );
          })}
        </div>

        {selectedMilestone ? (
          <div className="mt-5 border-t border-neu-outline pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-neu-muted">
                  Hito {selectedMilestone.order} · Presupuesto prometido
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-neu-ink">
                  {selectedMilestone.title}
                </h2>
                <p className="mt-1 text-sm text-neu-muted">{selectedMilestone.deliverable}</p>
              </div>
              <MilestoneStatusBadge status={selectedMilestone.status} />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                  Presupuesto del hito
                </p>
                <p className="mt-1 font-display text-xl font-bold tabular-nums text-neu-ink">
                  {formatCop(selectedMilestone.amountCop)}
                </p>
                <p className="text-xs text-neu-muted">
                  {formatUsdc(selectedMilestone.amountUsdc)} · tasa fija{' '}
                  {formatCop(app.usdcToCopRate)}
                </p>
              </div>
              <div className="rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                  Último soporte enviado
                </p>
                {existingEvidence ? (
                  <>
                    <p className="mt-1 truncate text-sm font-semibold text-neu-ink">
                      {existingEvidence.fileName}
                    </p>
                    <p className="font-mono text-[11px] text-neu-muted">
                      {existingEvidence.sha256Hash.replace(/^0x/i, '').slice(0, 14)}…
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-neu-muted">Aún no hay archivos para este hito.</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm text-neu-muted">No hay hitos disponibles para esta campaña.</p>
        )}
      </NeuCard>

      <NeuCard padding="md" className="mt-5 md:p-6">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-neu-outline bg-neu-surface-inset text-neu-primary-strong">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-neu-ink">
              Observaciones de ajuste
            </h2>
            {needsAdjustment ? (
              <div className="mt-2">
                <NeuBadge tone="warning">Ajuste solicitado por la fundación</NeuBadge>
                <p className="mt-2 text-sm leading-6 text-neu-muted">
                  {existingEvidence?.aiReview?.summary ??
                    'Revisa el monto y la claridad del soporte antes de enviar una nueva versión.'}
                </p>
              </div>
            ) : (
              <p className="mt-1.5 text-sm leading-6 text-neu-muted">
                Sin observaciones de ajuste por ahora. Si la fundación pide un cambio, aparecerá
                aquí antes de continuar.
              </p>
            )}
            <p className="mt-3 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3 text-xs leading-5 text-neu-muted">
              <strong className="font-semibold text-neu-ink">Aviso de coincidencia:</strong> el
              monto de la factura debe coincidir con el presupuesto del hito (
              {selectedMilestone ? formatCop(selectedMilestone.amountCop) : '$0'}). Revisa
              cantidad, fecha y que el documento sea legible.
            </p>
          </div>
        </div>
      </NeuCard>

      <NeuCard padding="md" className="mt-5 md:p-6">
        <h2 className="font-display text-lg font-bold text-neu-ink">Factura o foto del hito</h2>
        <p className="mt-1 text-xs text-neu-muted">
          PDF, JPG, PNG o WebP · máximo 10 MB · archivo privado
        </p>

        <input
          ref={inputRef}
          id="org-evidence-file"
          type="file"
          accept={ACCEPT_ATTR}
          className="sr-only"
          onChange={(event) => {
            handleSelectedFile(event.target.files?.[0]);
          }}
        />

        {!file ? (
          <div
            className="mt-4 rounded-[4px] border border-dashed border-neu-outline bg-neu-surface-inset p-6 text-center"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              handleSelectedFile(event.dataTransfer.files?.[0]);
            }}
          >
            <Upload className="mx-auto h-6 w-6 text-neu-primary-strong" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-neu-ink">
              Arrastra aquí tu factura o foto
            </p>
            <p className="mt-1 text-xs text-neu-muted">o elige un archivo desde tu dispositivo</p>
            <NeuButton
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => inputRef.current?.click()}
            >
              Elegir archivo
            </NeuButton>
          </div>
        ) : (
          <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-neu-outline bg-neu-surface text-neu-primary-strong">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-neu-ink">{file.name}</p>
                  <p className="text-xs text-neu-muted">
                    {file.type || 'Archivo'} · {formatFileSize(file.size)}
                  </p>
                </div>
              </div>
              <NeuBadge tone="success" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                Privado
              </NeuBadge>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <NeuButton
                variant="secondary"
                size="sm"
                leadingIcon={<Eye className="h-3.5 w-3.5" />}
                disabled={!previewUrl}
                onClick={() => setPreviewOpen((current) => !current)}
              >
                {previewOpen ? 'Ocultar vista previa' : 'Previsualizar'}
              </NeuButton>
              <NeuButton
                variant="secondary"
                size="sm"
                leadingIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => {
                  if (inputRef.current) {
                    inputRef.current.value = '';
                    inputRef.current.click();
                  }
                }}
              >
                Reemplazar
              </NeuButton>
              <NeuButton
                variant="ghost"
                size="sm"
                leadingIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={clearFile}
              >
                Eliminar
              </NeuButton>
            </div>

            {previewOpen && previewUrl ? (
              <div className="mt-4 overflow-hidden rounded-[4px] border border-neu-outline bg-neu-surface">
                {file.type.startsWith('image/') ? (
                  <img
                    src={previewUrl}
                    alt="Vista previa privada del soporte"
                    className="max-h-[380px] w-full object-contain"
                  />
                ) : (
                  <iframe
                    src={previewUrl}
                    title="Vista previa privada del PDF"
                    className="h-[380px] w-full"
                  />
                )}
                <p className="border-t border-neu-outline px-3 py-2 text-[11px] text-neu-muted">
                  Vista previa local. Este archivo no se envía a Stellar.
                </p>
              </div>
            ) : null}

            <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                    Huella SHA-256 generada localmente
                  </p>
                  {hashing ? (
                    <p className="mt-1 text-sm text-neu-muted">Calculando huella…</p>
                  ) : hash ? (
                    <p className="mt-1 break-all font-mono text-xs text-neu-ink">{hash}</p>
                  ) : (
                    <p className="mt-1 text-sm text-neu-error-ink">
                      {hashError ?? 'Huella pendiente'}
                    </p>
                  )}
                </div>
                <NeuButton
                  variant="secondary"
                  size="sm"
                  disabled={!hash || hashing}
                  leadingIcon={
                    copiedHash ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />
                  }
                  onClick={() => {
                    void handleCopyHash();
                  }}
                >
                  {copiedHash ? 'Copiado' : 'Copiar hash'}
                </NeuButton>
              </div>
              <p className="mt-2 text-xs leading-5 text-neu-muted">
                Solo este hash va a Stellar. Nunca la foto ni nombres.
              </p>
            </div>
          </div>
        )}

        {fileError ? (
          <p
            role="alert"
            className="mt-3 rounded-[4px] border border-neu-error-ink bg-neu-error-soft px-3 py-2 text-sm text-neu-error-ink"
          >
            {fileError}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-neu-outline pt-5">
          <p className="text-xs text-neu-muted">
            Al enviar, el archivo queda en custodia privada; la fundación decidirá si pide ajustes.
          </p>
          <NeuButton
            variant="primary"
            disabled={!file || !hash || hashing || submitting}
            loading={submitting}
            onClick={() => {
              void handleSubmit();
            }}
          >
            Enviar evidencia a revisión
          </NeuButton>
        </div>

        {submitError ? (
          <p
            role="alert"
            className="mt-3 rounded-[4px] border border-neu-error-ink bg-neu-error-soft px-3 py-2 text-sm text-neu-error-ink"
          >
            {submitError}
          </p>
        ) : null}

        {submitted ? (
          <div
            role="status"
            className="mt-4 flex items-start gap-3 rounded-[4px] border border-neu-success-ink bg-neu-success-soft p-3 text-sm text-neu-success-ink"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="leading-6">
              Evidencia enviada a revisión. La fundación revisará el archivo privado y solo
              compartimos la huella SHA-256.
            </p>
          </div>
        ) : null}
      </NeuCard>
    </div>
  );
}
