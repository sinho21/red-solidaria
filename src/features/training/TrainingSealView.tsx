import {
  Calculator,
  CircleCheck,
  Clock,
  ExternalLink,
  FileText,
  Lock,
  Megaphone,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { NeuBadge, NeuCard } from '../../components';
import type { SealStatus, TrainingModule, TrainingModuleId } from '../../domain';
import { getStellarTestnetTxUrl } from '../shared/explorer';

export interface TrainingSealViewProps {
  organizationName: string;
  modules: TrainingModule[];
  seal: SealStatus;
  onOpenCampaign: () => void;
  onUploadEvidence?: () => void;
}

const MODULE_ICONS: Record<TrainingModuleId, LucideIcon> = {
  'marketing-digital': Megaphone,
  formulacion: FileText,
  contabilidad: Calculator,
};

export function TrainingSealView({
  organizationName,
  modules,
  seal,
  onOpenCampaign,
  onUploadEvidence,
}: TrainingSealViewProps) {
  const isIssued = seal.state === 'ISSUED';
  const sealExplorerUrl = seal.txHash ? getStellarTestnetTxUrl(seal.txHash) : null;

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-10 md:py-14">
      <div className="mx-auto max-w-3xl">
        <p className="text-sm font-medium text-neu-muted">{organizationName}</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-4xl">
          Fortalecimiento y Sello Renova
        </h1>

        <div className="mt-8 grid gap-4">
          {modules.length === 0 ? (
            <NeuCard padding="md" className="text-center text-sm text-neu-muted">
              Aún no hay módulos de capacitación disponibles.
            </NeuCard>
          ) : null}
          {modules.map((module) => {
            const ModuleIcon = MODULE_ICONS[module.id];
            const isCompleted = module.status === 'COMPLETED';

            return (
              <NeuCard
                key={module.id}
                padding="md"
                className="flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-neu-surface-inset text-neu-primary-strong shadow-[var(--shadow-neu-inset)]">
                    <ModuleIcon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-lg font-semibold text-neu-ink">
                      {module.title}
                    </p>
                    <p className="mt-0.5 text-sm text-neu-muted">{module.description}</p>
                  </div>
                </div>

                <NeuBadge
                  tone={isCompleted ? 'success' : 'neutral'}
                  icon={
                    isCompleted ? (
                      <CircleCheck className="h-3.5 w-3.5" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )
                  }
                >
                  {isCompleted ? 'Completado' : 'Pendiente'}
                </NeuBadge>
              </NeuCard>
            );
          })}
        </div>

        <NeuCard padding="lg" className="mt-8">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-neu-primary text-neu-on-primary shadow-[var(--shadow-neu-primary)]">
                <ShieldCheck className="h-7 w-7" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-xl font-bold text-neu-ink">Sello Renova</h2>
                <p className="mt-1 text-sm font-semibold text-neu-primary-strong">
                  {isIssued ? 'Habilitada para recibir fondos' : 'En proceso de verificación'}
                </p>
              </div>
            </div>

            {sealExplorerUrl ? (
              <a
                href={sealExplorerUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="neu-button neu-button--secondary neu-button--sm"
                aria-label="Ver verificación del Sello Renova en el explorador (abre en una pestaña nueva)"
              >
                Ver verificación
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-neu-outline/70 pt-4">
            <p className="inline-flex items-center gap-2 text-sm text-neu-muted">
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
              Sin datos personales en blockchain
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <button
                type="button"
                onClick={onOpenCampaign}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-0 bg-transparent px-1 py-0.5 text-sm font-semibold text-neu-primary-strong transition-colors hover:underline"
              >
                Ver campaña activa →
              </button>
              {onUploadEvidence ? (
                <button
                  type="button"
                  onClick={onUploadEvidence}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-0 bg-transparent px-1 py-0.5 text-sm font-semibold text-neu-primary-strong transition-colors hover:underline"
                >
                  Subir evidencia de hito →
                </button>
              ) : null}
            </div>
          </div>
        </NeuCard>
      </div>
    </div>
  );
}
