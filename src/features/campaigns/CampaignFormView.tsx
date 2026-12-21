import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Plus,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuProgress } from '../../components';
import { copToUsdc, formatCop, formatUsdc } from '../../domain';
import { useAppData } from '../shared/useAppData';

export interface CampaignFormViewProps {
  mode?: 'create' | 'edit';
  onDone: () => void;
}

interface MilestoneDraft {
  key: string;
  title: string;
  deliverable: string;
  amountCop: number;
}

function toMilestoneDrafts(
  milestones: Array<{
    id: string;
    order: number;
    title: string;
    deliverable: string;
    amountCop: number;
  }>,
): MilestoneDraft[] {
  return [...milestones]
    .sort((a, b) => a.order - b.order)
    .map((milestone) => ({
      key: milestone.id,
      title: milestone.title,
      deliverable: milestone.deliverable,
      amountCop: milestone.amountCop,
    }));
}

export function CampaignFormView({ mode = 'edit', onDone }: CampaignFormViewProps) {
  const app = useAppData();
  const campaign = app.campaigns.activeCampaign;
  const rate = app.usdcToCopRate;

  const [title, setTitle] = useState(mode === 'create' ? '' : campaign.title);
  const [summaryText, setSummaryText] = useState(mode === 'create' ? '' : campaign.summary);
  const [goalCop, setGoalCop] = useState(campaign.goalCop);
  const [milestones, setMilestones] = useState<MilestoneDraft[]>(() =>
    mode === 'create'
      ? [
          {
            key: 'hito-1',
            title: '',
            deliverable: '',
            amountCop: Math.round(campaign.goalCop * 0.5),
          },
          {
            key: 'hito-2',
            title: '',
            deliverable: '',
            amountCop: Math.round(campaign.goalCop * 0.25),
          },
          {
            key: 'hito-3',
            title: '',
            deliverable: '',
            amountCop: Math.round(campaign.goalCop * 0.25),
          },
        ]
      : toMilestoneDrafts(campaign.milestones),
  );
  const [campaignId, setCampaignId] = useState<string | undefined>(
    mode === 'edit' && campaign.id ? campaign.id : undefined,
  );
  const [feedback, setFeedback] = useState<'draft' | 'published' | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const goalUsdc = useMemo(() => copToUsdc(goalCop, rate), [goalCop, rate]);
  const totalMilestonesCop = useMemo(
    () => milestones.reduce((total, milestone) => total + (Number.isFinite(milestone.amountCop) ? milestone.amountCop : 0), 0),
    [milestones],
  );
  const totalPercent = goalCop > 0 ? (totalMilestonesCop / goalCop) * 100 : 0;
  const roundedPercent = Math.round(totalPercent * 10) / 10;
  const isPercentValid = goalCop > 0 && Math.abs(totalPercent - 100) < 0.05;
  const canPublish =
    isPercentValid &&
    title.trim().length > 0 &&
    summaryText.trim().length > 0 &&
    milestones.length > 0 &&
    milestones.every((milestone) => milestone.title.trim().length > 0 && milestone.amountCop > 0);

  const updateMilestone = (key: string, patch: Partial<MilestoneDraft>) => {
    setFeedback(null);
    setMilestones((current) =>
      current.map((milestone) =>
        milestone.key === key ? { ...milestone, ...patch } : milestone,
      ),
    );
  };

  const addMilestone = () => {
    setFeedback(null);
    setMilestones((current) => [
      ...current,
      {
        key: `hito-${Date.now()}`,
        title: '',
        deliverable: '',
        amountCop: 0,
      },
    ]);
  };

  const removeMilestone = (key: string) => {
    setFeedback(null);
    setMilestones((current) =>
      current.length > 1 ? current.filter((milestone) => milestone.key !== key) : current,
    );
  };

  const handleSave = async (status: 'DRAFT' | 'ACTIVE') => {
    if (saving) {
      return;
    }
    setSaving(true);
    setSaveError(null);
    setFeedback(null);
    try {
      const organizationId =
        campaign.organizationId ||
        app.seal.organizationId ||
        app.auth.realSession?.profile.organizationId ||
        '';
      const existingIds = new Set(campaign.milestones.map((milestone) => milestone.id));
      const saved = await app.campaigns.saveCampaign({
        ...(campaignId ? { id: campaignId } : {}),
        organizationId,
        title,
        summary: summaryText,
        location: campaign.location || 'Atlántico, Colombia',
        goalCop,
        goalUsdc,
        status,
        milestones: milestones.map((milestone, index) => ({
          ...(existingIds.has(milestone.key) ? { id: milestone.key } : {}),
          order: index + 1,
          title: milestone.title,
          deliverable: milestone.deliverable,
          amountCop: milestone.amountCop,
          amountUsdc: copToUsdc(milestone.amountCop, rate),
        })),
      });
      setCampaignId(saved.id);
      setFeedback(status === 'ACTIVE' ? 'published' : 'draft');
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? `No se pudo guardar la campaña: ${error.message}`
          : 'No se pudo guardar la campaña. Intenta de nuevo.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[960px] px-5 py-8 md:px-8 md:py-10">
      <button
        type="button"
        onClick={onDone}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-neu-primary-strong hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Volver a mis campañas
      </button>

      <div className="mt-3">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
          {mode === 'create' ? 'NUEVA CAMPAÑA' : 'EDITAR CAMPAÑA'}
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[32px]">
          {mode === 'create' ? 'Crear campaña' : 'Editar campaña'}
        </h1>
        <p className="mt-1 text-sm text-neu-muted">
          Describe el propósito, define la meta y reparte el presupuesto en hitos que sumen 100%.
        </p>
      </div>

      <div className="mt-6 grid gap-5">
        <NeuCard padding="md" className="md:p-6">
          <h2 className="font-display text-lg font-bold text-neu-ink">Datos de la campaña</h2>

          <div className="mt-4 grid gap-4">
            <label className="grid gap-1.5">
              <span className="text-sm font-semibold text-neu-ink">Título de la campaña</span>
              <input
                type="text"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setFeedback(null);
                }}
                placeholder="Ej. Tambores y sonido"
                className="w-full rounded-[4px] border border-neu-outline bg-neu-surface px-3 py-2.5 text-sm text-neu-ink placeholder:text-neu-muted/70"
              />
            </label>

            <label className="grid gap-1.5">
              <span className="text-sm font-semibold text-neu-ink">Propósito e impacto</span>
              <textarea
                rows={4}
                value={summaryText}
                onChange={(event) => {
                  setSummaryText(event.target.value);
                  setFeedback(null);
                }}
                placeholder="Cuenta qué problema resuelve la campaña y cómo se verá el impacto en la comunidad."
                className="w-full resize-y rounded-[4px] border border-neu-outline bg-neu-surface px-3 py-2.5 text-sm leading-6 text-neu-ink placeholder:text-neu-muted/70"
              />
              <span className="text-xs text-neu-muted">
                No incluyas nombres, cédulas ni fotos de menores en la descripción pública.
              </span>
            </label>

            <label className="grid gap-1.5">
              <span className="text-sm font-semibold text-neu-ink">Meta en pesos colombianos (COP)</span>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={Number.isFinite(goalCop) ? goalCop : 0}
                  onChange={(event) => {
                    setGoalCop(Math.max(0, Number(event.target.value) || 0));
                    setFeedback(null);
                  }}
                  className="neu-amount-input w-full max-w-[260px] rounded-[4px] border border-neu-outline bg-neu-surface px-3 py-2.5 text-sm"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <NeuBadge tone="locked">≈ {formatUsdc(goalUsdc)}</NeuBadge>
                  <span className="text-xs text-neu-muted">
                    1 USDC = {formatCop(rate)} COP
                  </span>
                </div>
              </div>
              <span className="text-xs text-neu-muted">
                Equivalencia automática: {formatCop(goalCop)} ≈ {formatUsdc(goalUsdc)}
              </span>
            </label>
          </div>
        </NeuCard>

        <NeuCard padding="md" className="md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-neu-ink">
                Hitos y presupuesto
              </h2>
              <p className="text-xs text-neu-muted">
                Cada hito debe tener un entregable claro. La suma debe ser 100% de la meta.
              </p>
            </div>
            <NeuBadge tone={isPercentValid ? 'success' : 'warning'}>
              Suma: {Number.isFinite(roundedPercent) ? roundedPercent.toFixed(1) : '0'}%
            </NeuBadge>
          </div>

          <div className="mt-4">
            <NeuProgress
              value={Math.min(Math.max(totalPercent, 0), 100)}
              aria-label="Porcentaje del presupuesto distribuido en hitos"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-neu-muted">
                Distribuido: {formatCop(totalMilestonesCop)} de {formatCop(goalCop)}
              </span>
              {isPercentValid ? (
                <span className="inline-flex items-center gap-1 font-semibold text-neu-success-ink">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Presupuesto completo (100%)
                </span>
              ) : (
                <span className="font-semibold text-neu-warning-ink">
                  {totalMilestonesCop < goalCop
                    ? `Falta ${formatCop(goalCop - totalMilestonesCop)} para llegar al 100%`
                    : `Sobran ${formatCop(totalMilestonesCop - goalCop)} sobre la meta`}
                </span>
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-3">
            {milestones.map((milestone, index) => {
              const milestonePercent =
                goalCop > 0 ? (milestone.amountCop / goalCop) * 100 : 0;
              return (
                <div
                  key={milestone.key}
                  className="rounded-[4px] border border-neu-outline bg-neu-surface-inset p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-neu-ink">Hito {index + 1}</p>
                    <div className="flex items-center gap-2">
                      <NeuBadge tone="neutral">
                        {Number.isFinite(milestonePercent) ? milestonePercent.toFixed(1) : '0'}%
                      </NeuBadge>
                      {milestones.length > 1 ? (
                        <button
                          type="button"
                          aria-label={`Eliminar hito ${index + 1}`}
                          onClick={() => removeMilestone(milestone.key)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-neu-outline bg-neu-surface text-neu-muted hover:text-neu-error-ink"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_170px]">
                    <label className="grid gap-1">
                      <span className="text-xs font-semibold text-neu-muted">
                        Nombre del hito
                      </span>
                      <input
                        type="text"
                        value={milestone.title}
                        onChange={(event) =>
                          updateMilestone(milestone.key, { title: event.target.value })
                        }
                        placeholder="Ej. Tambores artesanales"
                        className="w-full rounded-[4px] border border-neu-outline bg-neu-surface px-3 py-2 text-sm text-neu-ink placeholder:text-neu-muted/70"
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-xs font-semibold text-neu-muted">Entregable</span>
                      <input
                        type="text"
                        value={milestone.deliverable}
                        onChange={(event) =>
                          updateMilestone(milestone.key, { deliverable: event.target.value })
                        }
                        placeholder="Ej. 10 tambores entregados"
                        className="w-full rounded-[4px] border border-neu-outline bg-neu-surface px-3 py-2 text-sm text-neu-ink placeholder:text-neu-muted/70"
                      />
                    </label>
                    <label className="grid gap-1">
                      <span className="text-xs font-semibold text-neu-muted">Monto COP</span>
                      <input
                        type="number"
                        min={0}
                        step={10000}
                        value={Number.isFinite(milestone.amountCop) ? milestone.amountCop : 0}
                        onChange={(event) =>
                          updateMilestone(milestone.key, {
                            amountCop: Math.max(0, Number(event.target.value) || 0),
                          })
                        }
                        className="neu-amount-input w-full rounded-[4px] border border-neu-outline bg-neu-surface px-3 py-2 text-sm"
                      />
                      <span className="text-[11px] text-neu-muted">
                        {formatUsdc(copToUsdc(milestone.amountCop, rate))}
                      </span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          <NeuButton
            variant="secondary"
            size="sm"
            className="mt-4"
            leadingIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={addMilestone}
          >
            Agregar hito
          </NeuButton>
        </NeuCard>

        {saveError ? (
          <p role="alert" className="text-sm font-medium text-neu-error">
            {saveError}
          </p>
        ) : null}

        {feedback ? (
          <div
            role="status"
            className={
              feedback === 'published'
                ? 'flex items-start gap-3 rounded-[4px] border border-neu-success-ink bg-neu-success-soft p-3 text-sm text-neu-success-ink'
                : 'flex items-start gap-3 rounded-[4px] border border-neu-outline bg-neu-surface p-3 text-sm text-neu-ink'
            }
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="leading-6">
              {feedback === 'published'
                ? app.isSimulated
                  ? 'Campaña guardada y publicada en modo simulación. La fundación y los donantes ya pueden verla en la vista pública.'
                  : 'Campaña guardada y publicada en Supabase. La fundación y los donantes ya pueden verla.'
                : 'Borrador guardado en Supabase. Puedes volver más tarde para terminar de ajustar los hitos.'}
            </p>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-neu-muted">
            {isPercentValid
              ? 'Los hitos suman exactamente 100% de la meta.'
              : 'Debes repartir exactamente el 100% de la meta para poder publicar.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <NeuButton
              variant="secondary"
              leadingIcon={<Save className="h-4 w-4" />}
              loading={saving}
              disabled={saving}
              onClick={() => {
                void handleSave('DRAFT');
              }}
            >
              Guardar borrador
            </NeuButton>
            <NeuButton
              variant="primary"
              leadingIcon={<Send className="h-4 w-4" />}
              disabled={!canPublish || saving}
              loading={saving}
              onClick={() => {
                void handleSave('ACTIVE');
              }}
            >
              Publicar campaña en Escrow
            </NeuButton>
          </div>
        </div>
      </div>
    </div>
  );
}
