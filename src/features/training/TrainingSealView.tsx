import { useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  CircleCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Megaphone,
  Plus,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuProgress } from '../../components';
import type { TrainingModuleId } from '../../domain';
import { copyTextToClipboard } from '../shared/clipboard';
import { getStellarTestnetTxUrl } from '../shared/explorer';
import { normalizeStellarTxHash, shortenTxHash } from '../shared/txHash';
import { useAppData } from '../shared/useAppData';

export interface TrainingSealViewProps {
  onOpenCampaign: () => void;
  onOpenEvidence?: () => void;
}

const MODULE_ICONS: Record<TrainingModuleId, LucideIcon> = {
  'marketing-digital': Megaphone,
  formulacion: FileText,
  contabilidad: Calculator,
};

const MODULE_COPY: Record<
  TrainingModuleId,
  { title: string; description: string; summary: string }
> = {
  'marketing-digital': {
    title: 'Portafolio y Marketing Digital',
    description: 'Presentación ética de impacto comunitario sin exposición de menores.',
    summary:
      'Aprenderás a presentar tu portafolio y tu campaña con lenguaje claro, sin exponer datos personales ni imágenes de niños, niñas y adolescentes. Incluye guía para redes y piezas de comunicación.',
  },
  formulacion: {
    title: 'Formulación de Proyectos',
    description: 'Diseño de presupuesto en 3 hitos verificables ($500k + $250k + $250k).',
    summary:
      'Construirás el propósito, la meta y tres hitos medibles con entregables claros. Practicarás cómo repartir el presupuesto en porcentajes que sumen 100% y cómo justificar cada gasto.',
  },
  contabilidad: {
    title: 'Contabilidad Básica',
    description: 'Soporte de facturas válidas y custodia documental off-chain.',
    summary:
      'Revisarás cómo guardar facturas y soportes en un espacio privado, verificar montos frente al presupuesto del hito y generar una huella SHA-256 local sin subir documentos personales a blockchain.',
  },
};

const REQUIRED_ORDER: TrainingModuleId[] = [
  'marketing-digital',
  'formulacion',
  'contabilidad',
];

export function TrainingSealView({
  onOpenCampaign,
  onOpenEvidence,
}: TrainingSealViewProps) {
  const app = useAppData();
  const [previewInProgress, setPreviewInProgress] = useState(false);
  const [openModuleId, setOpenModuleId] = useState<TrainingModuleId | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  const organizationName = app.campaigns.activeCampaign.organizationName;
  const modules = useMemo(() => {
    const byId = new Map(app.training.modules.map((module) => [module.id, module]));
    return REQUIRED_ORDER.map((id, index) => {
      const source = byId.get(id);
      const copy = MODULE_COPY[id];
      return {
        id,
        order: index + 1,
        title: copy.title,
        description: copy.description,
        summary: copy.summary,
        status: source?.status ?? 'COMPLETED',
      };
    });
  }, [app.training.modules]);

  const completedCount = app.training.completedCount;
  const totalCount = app.training.totalCount;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const rawSealHash = app.seal.txHash ?? '';
  const normalizedSealHash = rawSealHash ? normalizeStellarTxHash(rawSealHash) : '';
  const truncatedHash = normalizedSealHash ? shortenTxHash(normalizedSealHash, 8, 6) : '';
  const sealExplorerUrl = normalizedSealHash
    ? app.seal.getExplorerUrl(normalizedSealHash) ?? getStellarTestnetTxUrl(normalizedSealHash)
    : null;
  const isIssued = app.seal.state === 'ISSUED';

  const handleCopyHash = async () => {
    if (!normalizedSealHash) return;
    const copied = await copyTextToClipboard(normalizedSealHash);
    if (copied) {
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
            RUTA FORMATIVA RENOVA · ORGANIZACIÓN
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[34px]">
            Fortalecimiento y Sello Renova
          </h1>
          <p className="mt-1 text-xs text-neu-muted">{organizationName}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {previewInProgress ? (
            <NeuBadge tone="warning">
              Estado previo: En formación — faltan 1/3
            </NeuBadge>
          ) : (
            <NeuBadge tone="success" icon={<CircleCheck className="h-3.5 w-3.5" />}>
              Formación completa 3/3
            </NeuBadge>
          )}
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-[4px] border border-neu-outline bg-neu-surface px-2.5 py-1.5 text-xs font-semibold text-neu-muted">
            <input
              type="checkbox"
              className="h-3.5 w-3.5 accent-[#0F5E57]"
              checked={previewInProgress}
              onChange={(event) => setPreviewInProgress(event.target.checked)}
            />
            Vista previa en curso
          </label>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <NeuCard padding="md" className="md:p-7">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-bold text-neu-ink">Módulos obligatorios</h2>
            <span className="text-sm font-semibold tabular-nums text-neu-ink">
              {completedCount}/{totalCount} ({percent}%)
            </span>
          </div>
          <NeuProgress value={percent} aria-label="Avance de formación" className="mt-3" />

          <div className="mt-5 grid gap-4">
            {modules.map((module) => {
              const ModuleIcon = MODULE_ICONS[module.id];
              const isPreviewPending = previewInProgress && module.id === 'contabilidad';
              const isPanelOpen = openModuleId === module.id;
              const modulePercent = isPreviewPending ? 70 : 100;

              return (
                <NeuCard key={module.id} padding="sm" className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-neu-outline bg-neu-surface-inset text-neu-primary-strong"
                        aria-hidden="true"
                      >
                        <ModuleIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-neu-ink">
                          {module.order}. {module.title}
                        </h3>
                        <p className="mt-1 text-sm leading-5 text-neu-muted">
                          {module.description}
                        </p>
                      </div>
                    </div>

                    {isPreviewPending ? (
                      <NeuBadge tone="warning" icon={<Clock className="h-3.5 w-3.5" />}>
                        En curso · {modulePercent}%
                      </NeuBadge>
                    ) : (
                      <NeuBadge tone="success" icon={<CircleCheck className="h-3.5 w-3.5" />}>
                        Completado ✓
                      </NeuBadge>
                    )}
                  </div>

                  {isPreviewPending ? (
                    <NeuProgress
                      value={70}
                      label="Contabilidad al 70%"
                      valueLabel="70%"
                      size="sm"
                      className="mt-3"
                    />
                  ) : null}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <NeuButton
                      variant="secondary"
                      size="sm"
                      aria-expanded={isPanelOpen}
                      aria-controls={`module-panel-${module.id}`}
                      onClick={() =>
                        setOpenModuleId((current) => (current === module.id ? null : module.id))
                      }
                    >
                      Ver contenido
                    </NeuButton>
                    <NeuButton
                      variant="secondary"
                      size="sm"
                      onClick={() => onOpenEvidence?.()}
                    >
                      Ver/subir entregable
                    </NeuButton>
                  </div>

                  {isPanelOpen ? (
                    <div
                      id={`module-panel-${module.id}`}
                      className="mt-4 border-t border-neu-outline pt-3"
                    >
                      <p className="text-xs font-bold uppercase tracking-[0.08em] text-neu-muted">
                        Resumen del módulo
                      </p>
                      <p className="mt-1.5 text-sm leading-6 text-neu-muted">{module.summary}</p>
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-neu-primary-strong">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Entregable privado · sin datos personales en blockchain
                      </p>
                    </div>
                  ) : null}
                </NeuCard>
              );
            })}
          </div>
        </NeuCard>

        <NeuCard padding="md" className="h-fit md:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-neu-muted">
                CREDENCIAL EMITIDA
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-neu-ink">
                Sello Renova Verificado ✓
              </h2>
            </div>
            <ShieldCheck className="h-7 w-7 shrink-0 text-neu-primary-strong" aria-hidden="true" />
          </div>

          <div className="mt-4 rounded-[4px] border border-[#0B3D2E] bg-neu-hero p-4 text-sm leading-6 text-neu-hero-ink">
            Credencial anónima registrada en Stellar Testnet. Cero datos personales en blockchain.
          </div>

          <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                  Hash Stellar Testnet
                </p>
                <p className="mt-1 truncate font-mono text-sm text-neu-ink" title={normalizedSealHash}>
                  {isIssued && truncatedHash ? truncatedHash : 'Sello pendiente'}
                </p>
              </div>
              <NeuButton
                variant="secondary"
                size="sm"
                disabled={!normalizedSealHash}
                leadingIcon={copiedHash ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                onClick={() => {
                  void handleCopyHash();
                }}
              >
                {copiedHash ? 'Copiado' : 'Copiar hash'}
              </NeuButton>
            </div>
          </div>

          <div className="mt-4 grid gap-2.5">
            {sealExplorerUrl ? (
              <a
                href={sealExplorerUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="neu-button neu-button--secondary neu-button--full"
              >
                Ver en Stellar Explorer ↗
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : (
              <NeuButton variant="secondary" fullWidth disabled>
                Ver en Stellar Explorer ↗
              </NeuButton>
            )}

            <NeuButton
              variant="secondary"
              fullWidth
              leadingIcon={<Download className="h-4 w-4" />}
              onClick={() => window.print()}
            >
              Descargar constancia
            </NeuButton>

            <NeuButton
              variant="primary"
              fullWidth
              leadingIcon={<Plus className="h-4 w-4" />}
              onClick={onOpenCampaign}
            >
              Crear campaña
            </NeuButton>
          </div>

          <p className="mt-4 text-xs leading-5 text-neu-muted">
            Solo guardamos huellas técnicas y montos en Stellar. Tus documentos y datos de la
            organización quedan en un espacio privado.
          </p>
        </NeuCard>
      </div>
    </div>
  );
}
