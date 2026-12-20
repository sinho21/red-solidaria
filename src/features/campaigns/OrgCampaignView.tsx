import { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  FileText,
  MapPin,
  Pencil,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuProgress } from '../../components';
import { formatCop, formatUsdc } from '../../domain';
import { MilestoneStatusBadge } from '../shared/MilestoneStatusBadge';
import { useAppData } from '../shared/useAppData';

export interface OrgCampaignViewProps {
  onEditCampaign: () => void;
  onOpenEvidence: (milestoneId?: string) => void;
  onOpenFinancials: () => void;
}

export function OrgCampaignView({
  onEditCampaign,
  onOpenEvidence,
  onOpenFinancials,
}: OrgCampaignViewProps) {
  const app = useAppData();
  const campaign = app.campaigns.activeCampaign;
  const summary = app.transparency.summary;
  const [summaryMilestoneId, setSummaryMilestoneId] = useState<string | null>(null);

  const milestones = useMemo(
    () => [...campaign.milestones].sort((a, b) => a.order - b.order),
    [campaign.milestones],
  );

  const budgetRows = [
    { label: 'Meta', value: formatCop(summary.goalCop) },
    { label: 'Recaudado', value: formatCop(summary.totalRaisedCop) },
    { label: 'Liberado', value: formatCop(summary.totalReleasedCop) },
    { label: 'En custodia', value: formatCop(summary.totalInCustodyCop) },
    { label: 'Faltante', value: formatCop(summary.missingCop) },
  ];

  return (
    <div className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
            GESTIÓN DE CAMPAÑA
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[32px]">
            {campaign.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-neu-muted">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {campaign.location}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              {campaign.status === 'ACTIVE' ? 'Campaña activa en Escrow' : 'Borrador de campaña'}
            </span>
          </div>
        </div>

        <NeuButton
          variant="secondary"
          leadingIcon={<Pencil className="h-4 w-4" />}
          onClick={onEditCampaign}
        >
          Editar campaña
        </NeuButton>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-neu-ink">Hitos de la campaña</h2>
            <span className="text-xs font-semibold tabular-nums text-neu-muted">
              {milestones.length} hitos verificables
            </span>
          </div>

          {milestones.map((milestone, index) => {
            const isFirst = index === 0;
            const isSecond = index === 1;
            const isSummaryOpen = summaryMilestoneId === milestone.id;

            return (
              <NeuCard key={milestone.id} padding="md" className="md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-neu-muted">
                      Hito {milestone.order}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold text-neu-ink">
                      {milestone.title}
                    </h3>
                    <p className="mt-1 text-sm leading-5 text-neu-muted">
                      {milestone.deliverable}
                    </p>
                    <p className="mt-2 text-sm font-semibold tabular-nums text-neu-ink">
                      {formatCop(milestone.amountCop)}{' '}
                      <span className="text-xs font-normal text-neu-muted">
                        ({formatUsdc(milestone.amountUsdc)})
                      </span>
                    </p>
                  </div>
                  <MilestoneStatusBadge status={milestone.status} />
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-neu-outline pt-4">
                  {isFirst ? (
                    <NeuButton
                      variant="secondary"
                      size="sm"
                      leadingIcon={<FileText className="h-3.5 w-3.5" />}
                      aria-expanded={isSummaryOpen}
                      onClick={() =>
                        setSummaryMilestoneId((current) =>
                          current === milestone.id ? null : milestone.id,
                        )
                      }
                    >
                      Ver resumen
                    </NeuButton>
                  ) : null}

                  {isSecond ? (
                    <NeuButton
                      variant="secondary"
                      size="sm"
                      leadingIcon={<FileText className="h-3.5 w-3.5" />}
                      onClick={() => onOpenEvidence(milestone.id)}
                    >
                      Ver evidencia enviada
                    </NeuButton>
                  ) : null}

                  {!isFirst && !isSecond ? (
                    <NeuButton
                      variant="primary"
                      size="sm"
                      leadingIcon={<Upload className="h-3.5 w-3.5" />}
                      onClick={() => onOpenEvidence(milestone.id)}
                    >
                      Subir evidencia / cotización
                    </NeuButton>
                  ) : null}
                </div>

                {isFirst && isSummaryOpen ? (
                  <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3 text-sm text-neu-muted">
                    <p className="inline-flex items-center gap-1.5 font-semibold text-neu-ink">
                      <CheckCircle2 className="h-4 w-4 text-neu-primary-strong" aria-hidden="true" />
                      Resumen del hito
                    </p>
                    <p className="mt-1.5 leading-6">
                      Entregable: {milestone.deliverable}. Presupuesto aprobado:{' '}
                      {formatCop(milestone.amountCop)} ({formatUsdc(milestone.amountUsdc)}). El
                      soporte privado se guarda fuera de blockchain; solo se comparte la huella
                      técnica.
                    </p>
                  </div>
                ) : null}
              </NeuCard>
            );
          })}
        </div>

        <NeuCard padding="md" className="h-fit md:p-5">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-neu-primary-strong" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-neu-ink">
              Estado del presupuesto
            </h2>
          </div>

          <div className="mt-4 flex items-center justify-between text-xs text-neu-muted">
            <span>Avance de recaudo</span>
            <span className="font-semibold tabular-nums text-neu-ink">
              {summary.percentRaised}% · {formatCop(campaign.goalCop)}
            </span>
          </div>
          <NeuProgress value={summary.percentRaised} className="mt-2" />

          <dl className="mt-4 divide-y divide-neu-outline border-y border-neu-outline text-sm">
            {budgetRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-neu-muted">{row.label}</dt>
                <dd className="font-semibold tabular-nums text-neu-ink">{row.value}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-3 text-xs text-neu-muted">
            1 USDC = {formatCop(summary.rateCopPerUsdc)} COP
          </p>

          <NeuButton
            variant="secondary"
            fullWidth
            className="mt-4"
            leadingIcon={<TrendingUp className="h-4 w-4" />}
            onClick={onOpenFinancials}
          >
            Ir a Tablero financiero
          </NeuButton>

          <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3 text-xs leading-5 text-neu-muted">
            <NeuBadge tone="locked">Custodia protegida</NeuBadge>
            <p className="mt-2">
              Los fondos en custodia solo se entregan cuando la fundación completa la revisión de
              la evidencia del hito.
            </p>
          </div>
        </NeuCard>
      </div>
    </div>
  );
}
