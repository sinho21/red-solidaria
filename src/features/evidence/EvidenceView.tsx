import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import {
  CircleCheck,
  ClipboardPenLine,
  CloudUpload,
  Eye,
  FileText,
  Lock,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuProgress, cn } from '../../components';
import { formatCop, type MilestoneEvidence, type MilestoneStatus, type Role } from '../../domain';
import { MilestoneStatusBadge } from '../shared/MilestoneStatusBadge';

const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const ACCEPTED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];
const ACCEPTED_FILE_ATTRIBUTE =
  '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp';

export interface EvidenceUploadPayload {
  file: File;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string;
}

export interface EvidenceViewProps {
  role: Role;
  campaignTitle: string;
  milestoneTitle: string;
  milestoneAmountCop: number;
  milestoneStatus: MilestoneStatus;
  evidence?: MilestoneEvidence | null;
  /** Decoupled upload callback ready for `src/services/index.ts` wiring. */
  onUploadEvidence: (payload: EvidenceUploadPayload) => void | Promise<void>;
  onApproveMilestone: () => void | Promise<void>;
  onRequestAdjustment: () => void | Promise<void>;
  onOpenTransparency?: () => void;
  className?: string;
}

type HashState = 'idle' | 'hashing' | 'ready' | 'error';
type ReviewAction = 'approving' | 'adjusting' | null;

function isAcceptedFile(file: File): boolean {
  const mimeType = file.type.toLowerCase();
  if (mimeType) {
    return ACCEPTED_MIME_TYPES.has(mimeType);
  }
  const lowerName = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((extension) => lowerName.endsWith(extension));
}

function resolveMimeType(file: File): string {
  if (file.type) {
    return file.type;
  }
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.pdf')) {
    return 'application/pdf';
  }
  if (lowerName.endsWith('.png')) {
    return 'image/png';
  }
  if (lowerName.endsWith('.webp')) {
    return 'image/webp';
  }
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
    return 'image/jpeg';
  }
  return 'application/octet-stream';
}

function shortenHash(hash: string): string {
  const normalized = hash.trim();
  if (normalized.length <= 12) {
    return normalized;
  }
  return `${normalized.slice(0, 4)}…${normalized.slice(-4)}`;
}

async function computeSha256Hex(file: File): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest !== 'function') {
    throw new Error('Web Crypto is not available');
  }
  const buffer = await file.arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Evidence and approval screen for milestone 2.
 *
 * The component stays decoupled from services and receives data plus callbacks
 * through props, so the next integration slice can wire it to
 * `src/services/index.ts` without rewriting the view.
 */
export function EvidenceView({
  role,
  campaignTitle,
  milestoneTitle,
  milestoneAmountCop,
  milestoneStatus,
  evidence,
  onUploadEvidence,
  onApproveMilestone,
  onRequestAdjustment,
  onOpenTransparency,
  className,
}: EvidenceViewProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [sha256Hash, setSha256Hash] = useState<string | null>(null);
  const [hashState, setHashState] = useState<HashState>('idle');
  const [hashProgress, setHashProgress] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewAction, setReviewAction] = useState<ReviewAction>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const selectionIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const replacePreviewUrl = (nextUrl: string | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  };

  const handleSelectedFile = async (file: File) => {
    setError(null);
    setFeedback(null);

    if (!isAcceptedFile(file)) {
      setError('Solo puedes subir un archivo PDF, JPG, PNG o WEBP.');
      return;
    }
    if (file.size > MAX_EVIDENCE_BYTES) {
      setError('El archivo supera el límite de 10 MB.');
      return;
    }

    const selectionId = selectionIdRef.current + 1;
    selectionIdRef.current = selectionId;
    setSelectedFile(file);
    setSha256Hash(null);
    setHashState('hashing');
    setHashProgress(15);

    const isImage = resolveMimeType(file).toLowerCase().startsWith('image/');
    replacePreviewUrl(isImage ? URL.createObjectURL(file) : null);

    try {
      const hash = await computeSha256Hex(file);
      if (selectionIdRef.current !== selectionId) {
        return;
      }
      setHashProgress(100);
      setSha256Hash(hash);
      setHashState('ready');
    } catch {
      if (selectionIdRef.current !== selectionId) {
        return;
      }
      setHashProgress(0);
      setHashState('error');
      setError('No pudimos generar la huella digital. Intenta de nuevo con otro archivo.');
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) {
      void handleSelectedFile(file);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (!submitting) {
      setDragActive(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragActive(false);
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (submitting) {
      return;
    }
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleSelectedFile(file);
    }
  };

  const handleSubmitEvidence = async () => {
    if (!selectedFile || !sha256Hash || hashState !== 'ready') {
      return;
    }

    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      await onUploadEvidence({
        file: selectedFile,
        fileName: selectedFile.name,
        mimeType: resolveMimeType(selectedFile),
        sizeBytes: selectedFile.size,
        sha256Hash,
      });
      selectionIdRef.current += 1;
      setSelectedFile(null);
      setSha256Hash(null);
      setHashState('idle');
      setHashProgress(0);
      replacePreviewUrl(null);
      setFeedback('Evidencia enviada a revisión.');
    } catch {
      setError('No pudimos enviar la evidencia. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async () => {
    setReviewAction('approving');
    setError(null);
    setFeedback(null);

    try {
      await onApproveMilestone();
      setFeedback('Hito aprobado. El monto quedó liberado para la organización.');
    } catch {
      setError('No pudimos liberar el hito. Intenta de nuevo.');
    } finally {
      setReviewAction(null);
    }
  };

  const handleRequestAdjustment = async () => {
    setReviewAction('adjusting');
    setError(null);
    setFeedback(null);

    try {
      await onRequestAdjustment();
      setFeedback('Pediste un ajuste. La organización podrá corregir la evidencia.');
    } catch {
      setError('No pudimos enviar la solicitud de ajuste. Intenta de nuevo.');
    } finally {
      setReviewAction(null);
    }
  };

  const isOrganization = role === 'organizacion';
  const isFoundation = role === 'fundacion_admin';
  const aiReview = evidence?.aiReview;
  const aiIsMatch = aiReview?.verdict === 'MATCH';
  const aiSummary =
    aiReview?.summary?.trim() ||
    (aiIsMatch
      ? 'El archivo coincide con el hito.'
      : 'Revisa el archivo antes de decidir la liberación.');
  const isReleased = milestoneStatus === 'RELEASED';
  const releaseAmountLabel = formatCop(milestoneAmountCop).replace(/\u00a0/g, '');

  return (
    <div className={cn('mx-auto w-full max-w-[1040px] px-6 py-10 md:py-14', className)}>
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-neu-muted">
              {campaignTitle} · {milestoneTitle}
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-4xl">
              Evidencia y aprobación
            </h1>
          </div>
          <MilestoneStatusBadge status={milestoneStatus} />
        </div>

        {role === 'donante' ? (
          <NeuCard variant="inset" padding="lg" className="mt-8 text-center">
            <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-neu-surface text-neu-primary-strong shadow-[var(--shadow-neu-raised-sm)]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 font-display text-lg font-semibold text-neu-ink">
              Sección privada de evidencia
            </p>
            <p className="mt-1 text-sm text-neu-muted">
              Disponible para organizaciones y la fundación.
            </p>
          </NeuCard>
        ) : null}

        {isOrganization ? (
          <>
            <label
              htmlFor="evidence-file-input"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={cn(
                'mt-8 block cursor-pointer transition-transform',
                submitting && 'cursor-not-allowed opacity-70',
              )}
            >
              <input
                id="evidence-file-input"
                type="file"
                accept={ACCEPTED_FILE_ATTRIBUTE}
                onChange={handleFileInputChange}
                disabled={submitting}
                className="sr-only"
              />
              <NeuCard
                variant="inset"
                padding="lg"
                className={cn(
                  'flex min-h-[200px] flex-col items-center justify-center gap-4 text-center transition-shadow',
                  dragActive && 'ring-2 ring-neu-primary/40',
                )}
              >
                {selectedFile && previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={`Vista previa local de ${selectedFile.name}`}
                    className="h-24 w-24 rounded-2xl object-cover shadow-[var(--shadow-neu-raised-sm)]"
                  />
                ) : (
                  <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-neu-surface text-neu-primary-strong shadow-[var(--shadow-neu-raised-sm)]">
                    {selectedFile ? (
                      <FileText className="h-7 w-7" aria-hidden="true" />
                    ) : (
                      <CloudUpload className="h-7 w-7" aria-hidden="true" />
                    )}
                  </span>
                )}

                <div>
                  <p className="font-display text-lg font-semibold text-neu-ink md:text-xl">
                    {selectedFile
                      ? 'Archivo listo para revisión'
                      : 'Arrastra o sube tu foto o factura (privada)'}
                  </p>
                  <p className="mt-1 text-sm text-neu-muted">
                    {selectedFile
                      ? `${selectedFile.name} · Vista previa local`
                      : 'PDF, JPG, PNG o WEBP · Máximo 10 MB'}
                  </p>
                </div>
              </NeuCard>
            </label>

            {error ? (
              <p role="alert" className="mt-4 text-center text-sm font-medium text-neu-error">
                {error}
              </p>
            ) : null}

            {selectedFile ? (
              <NeuCard padding="md" className="mt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <ShieldCheck
                      className="h-5 w-5 shrink-0 text-neu-primary-strong"
                      aria-hidden="true"
                    />
                    <p className="font-semibold text-neu-ink">
                      Huella digital generada (SHA-256)
                    </p>
                  </div>
                  {sha256Hash ? (
                    <NeuBadge
                      tone="neutral"
                      className="font-mono tabular-nums"
                      title="Huella digital del archivo"
                    >
                      {shortenHash(sha256Hash)}
                    </NeuBadge>
                  ) : (
                    <span className="text-sm font-medium text-neu-muted">
                      {hashState === 'error' ? 'No disponible' : 'Calculando…'}
                    </span>
                  )}
                </div>

                {hashState === 'hashing' ? (
                  <NeuProgress
                    value={hashProgress}
                    max={100}
                    size="sm"
                    label="Generando huella digital"
                    valueLabel="Calculando…"
                    className="mt-3"
                  />
                ) : null}
              </NeuCard>
            ) : null}

            <div className="mx-auto mt-8 w-full max-w-sm">
              <NeuButton
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                disabled={!selectedFile || !sha256Hash || hashState !== 'ready'}
                leadingIcon={<CloudUpload className="h-4 w-4" />}
                onClick={() => void handleSubmitEvidence()}
              >
                {submitting ? 'Enviando evidencia…' : 'Enviar evidencia a revisión'}
              </NeuButton>
            </div>

            {feedback ? (
              <NeuCard
                variant="inset"
                padding="sm"
                role="status"
                className="mt-4 flex items-center justify-center gap-2 text-sm font-medium text-neu-success-ink"
              >
                <CircleCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                {feedback}
              </NeuCard>
            ) : null}
          </>
        ) : null}

        {isFoundation ? (
          evidence ? (
            <>
              <NeuCard
                variant="inset"
                padding="lg"
                className="mt-8 flex min-h-[200px] flex-col items-center justify-center gap-4 text-center"
              >
                <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-neu-surface text-neu-primary-strong shadow-[var(--shadow-neu-raised-sm)]">
                  <CloudUpload className="h-7 w-7" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-display text-lg font-semibold text-neu-ink md:text-xl">
                    Arrastra o sube tu foto o factura (privada)
                  </p>
                  <p className="mt-1 text-sm text-neu-muted">
                    {evidence.fileName} · Guardada de forma privada
                  </p>
                </div>
              </NeuCard>

              <NeuCard padding="md" className="mt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <ShieldCheck
                      className="h-5 w-5 shrink-0 text-neu-primary-strong"
                      aria-hidden="true"
                    />
                    <p className="font-semibold text-neu-ink">
                      Huella digital generada (SHA-256)
                    </p>
                  </div>
                  <NeuBadge
                    tone="neutral"
                    className="font-mono tabular-nums"
                    title="Huella digital de la evidencia"
                  >
                    {shortenHash(evidence.sha256Hash)}
                  </NeuBadge>
                </div>
              </NeuCard>

              <NeuCard padding="md" className="mt-5">
                <div className="flex items-center gap-4">
                  <span
                    className={cn(
                      'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full',
                      aiIsMatch
                        ? 'bg-neu-success-soft text-neu-success-ink'
                        : 'bg-neu-warning-soft text-neu-warning-ink',
                    )}
                  >
                    {aiIsMatch ? (
                      <CircleCheck className="h-6 w-6" aria-hidden="true" />
                    ) : (
                      <TriangleAlert className="h-6 w-6" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-lg font-semibold text-neu-ink">
                      Revisión rápida IA
                    </p>
                    <p className="mt-0.5 text-sm text-neu-muted">{aiSummary}</p>
                  </div>
                </div>
              </NeuCard>

              {error ? (
                <p role="alert" className="mt-4 text-center text-sm font-medium text-neu-error">
                  {error}
                </p>
              ) : null}

              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                <NeuButton
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={reviewAction === 'approving'}
                  disabled={reviewAction !== null || isReleased}
                  leadingIcon={<CircleCheck className="h-5 w-5" />}
                  onClick={() => void handleApprove()}
                >
                  {isReleased
                    ? 'Hito liberado'
                    : `Aprobar y liberar ${releaseAmountLabel}`}
                </NeuButton>
                <NeuButton
                  variant="secondary"
                  size="lg"
                  fullWidth
                  loading={reviewAction === 'adjusting'}
                  disabled={reviewAction !== null || isReleased}
                  leadingIcon={<ClipboardPenLine className="h-4 w-4 text-neu-warning" />}
                  onClick={() => void handleRequestAdjustment()}
                >
                  Pedir ajuste
                </NeuButton>
              </div>

              {feedback ? (
                <NeuCard
                  variant="inset"
                  padding="sm"
                  role="status"
                  className="mt-4 flex items-center justify-center gap-2 text-sm font-medium text-neu-success-ink"
                >
                  <CircleCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {feedback}
                </NeuCard>
              ) : null}
            </>
          ) : (
            <NeuCard variant="inset" padding="lg" className="mt-8 text-center">
              <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-neu-surface text-neu-primary-strong shadow-[var(--shadow-neu-raised-sm)]">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-3 font-display text-lg font-semibold text-neu-ink">
                Aún no hay evidencia para revisar
              </p>
              <p className="mt-1 text-sm text-neu-muted">
                La organización aún no ha enviado la evidencia de este hito.
              </p>
            </NeuCard>
          )
        ) : null}

        {onOpenTransparency ? (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={onOpenTransparency}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border-0 bg-transparent px-2 py-1 text-sm font-semibold text-neu-muted transition-colors hover:text-neu-ink"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              Ver tablero público →
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
