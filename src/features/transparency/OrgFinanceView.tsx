import { useMemo, useState } from 'react';
import {
  Banknote,
  Check,
  Download,
  FileText,
  Lock,
  Wallet,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuStatCard } from '../../components';
import { formatCop, formatUsdc } from '../../domain';
import { MilestoneStatusBadge } from '../shared/MilestoneStatusBadge';
import { useAppData } from '../shared/useAppData';

export interface OrgFinanceViewProps {
  onOpenEvidence: (milestoneId?: string) => void;
}

function escapeCsvCell(value: string | number): string {
  const text = String(value);
  if (/[",\n;]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function OrgFinanceView({ onOpenEvidence }: OrgFinanceViewProps) {
  const app = useAppData();
  const campaign = app.campaigns.activeCampaign;
  const summary = app.transparency.summary;
  const [exported, setExported] = useState(false);

  const milestones = useMemo(
    () => [...campaign.milestones].sort((a, b) => a.order - b.order),
    [campaign.milestones],
  );

  const handleExportCsv = () => {
    const lines: Array<Array<string | number>> = [
      ['Tipo', 'Concepto', 'Monto COP', 'Monto USDC', 'Estado'],
      ['Campaña', campaign.title, campaign.goalCop, campaign.goalUsdc, campaign.status],
      ['Resumen', 'Meta', summary.goalCop, summary.goalUsdc, 'ACTIVE'],
      ['Resumen', 'Recaudado', summary.totalRaisedCop, summary.totalRaisedUsdc, ''],
      ['Resumen', 'Liberado', summary.totalReleasedCop, summary.totalReleasedUsdc, ''],
      ['Resumen', 'En custodia', summary.totalInCustodyCop, summary.totalInCustodyUsdc, ''],
      ['Resumen', 'Faltante', summary.missingCop, summary.missingUsdc, ''],
      ...milestones.map((milestone) => [
        'Hito',
        `Hito ${milestone.order}: ${milestone.title}`,
        milestone.amountCop,
        milestone.amountUsdc,
        milestone.status,
      ]),
    ];
    const csv = `\uFEFF${lines
      .map((row) => row.map(escapeCsvCell).join(';'))
      .join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `reporte-contable-${campaign.id}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    setExported(true);
    window.setTimeout(() => setExported(false), 2200);
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
            TABLERO FINANCIERO
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[32px]">
            Presupuesto y ejecución
          </h1>
          <p className="mt-1 text-sm text-neu-muted">{campaign.title}</p>
        </div>

        <NeuButton
          variant="primary"
          leadingIcon={exported ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
          onClick={handleExportCsv}
        >
          {exported ? 'Reporte descargado' : 'Exportar reporte contable (CSV)'}
        </NeuButton>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <NeuStatCard
          icon={<Wallet className="h-4 w-4" />}
          label="Entradas comprometidas"
          value={formatCop(summary.totalRaisedCop)}
          hint={`${formatUsdc(summary.totalRaisedUsdc)} · ${summary.percentRaised}% de la meta`}
        />
        <NeuStatCard
          icon={<Banknote className="h-4 w-4" />}
          label="Recibido en tesorería"
          value={formatCop(summary.totalReleasedCop)}
          hint={`${formatUsdc(summary.totalReleasedUsdc)} entregados a la organización`}
        />
        <NeuStatCard
          icon={<Lock className="h-4 w-4" />}
          label="Retenido en escrow"
          value={formatCop(summary.totalInCustodyCop)}
          hint={`${formatUsdc(summary.totalInCustodyUsdc)} protegidos hasta completar hitos`}
        />
      </div>

      <NeuCard padding="none" className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neu-outline px-5 py-4">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-neu-primary-strong" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-neu-ink">
              Presupuesto vs. ejecutado por hito
            </h2>
          </div>
          <span className="text-xs text-neu-muted">
            1 USDC = {formatCop(summary.rateCopPerUsdc)} COP
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="neu-table w-full text-left">
            <thead>
              <tr>
                <th scope="col">Hito</th>
                <th scope="col">Presupuesto</th>
                <th scope="col">Estado</th>
                <th scope="col">Factura privada</th>
                <th scope="col" className="text-right">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody>
              {milestones.map((milestone, index) => {
                const invoiceBadge =
                  milestone.status === 'RELEASED'
                    ? { label: 'Soporte verificado', tone: 'success' as const }
                    : milestone.status === 'IN_REVIEW'
                      ? { label: 'Soporte en revisión', tone: 'warning' as const }
                      : { label: 'Factura pendiente', tone: 'locked' as const };
                const actionLabel =
                  index === 0 ? 'Ver soporte' : index === 1 ? 'Ver envío' : 'Subir factura';

                return (
                  <tr key={milestone.id}>
                    <th scope="row" className="align-top">
                      <span className="block whitespace-normal">
                        Hito {milestone.order}: {milestone.title}
                      </span>
                      <span className="mt-1 block whitespace-normal text-xs font-normal text-neu-muted">
                        {milestone.deliverable}
                      </span>
                    </th>
                    <td className="align-top">
                      <span className="block font-semibold text-neu-ink">
                        {formatCop(milestone.amountCop)}
                      </span>
                      <span className="text-xs text-neu-muted">
                        {formatUsdc(milestone.amountUsdc)}
                      </span>
                    </td>
                    <td className="align-top">
                      <MilestoneStatusBadge status={milestone.status} />
                    </td>
                    <td className="align-top">
                      <NeuBadge tone={invoiceBadge.tone}>{invoiceBadge.label}</NeuBadge>
                    </td>
                    <td className="align-top text-right">
                      <NeuButton
                        variant="secondary"
                        size="sm"
                        onClick={() => onOpenEvidence(milestone.id)}
                      >
                        {actionLabel}
                      </NeuButton>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </NeuCard>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <NeuCard padding="sm" className="p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
            Saldo por recaudar
          </p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-neu-ink">
            {formatCop(summary.missingCop)}
          </p>
          <p className="text-xs text-neu-muted">
            {formatUsdc(summary.missingUsdc)} para completar la meta de {formatCop(summary.goalCop)}
          </p>
        </NeuCard>
        <NeuCard padding="sm" className="p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
            En revisión
          </p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-neu-ink">
            {formatCop(summary.inReviewCop)}
          </p>
          <p className="text-xs text-neu-muted">
            {formatUsdc(summary.inReviewUsdc)} esperando revisión de evidencia
          </p>
        </NeuCard>
      </div>
    </div>
  );
}
