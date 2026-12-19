import { CircleCheck, ExternalLink, Lock, TrendingUp } from 'lucide-react';
import { NeuCard, NeuStatCard } from '../../components';
import {
  formatCop,
  formatUsdc,
  type Campaign,
  type TransparencySummary,
} from '../../domain';
import { getStellarTestnetTxUrl } from '../shared/explorer';
import { MilestoneStatusBadge } from '../shared/MilestoneStatusBadge';

export interface TransparencyViewProps {
  campaign: Campaign;
  summary: TransparencySummary;
  onOpenCampaign: () => void;
}

export function TransparencyView({ campaign, summary, onOpenCampaign }: TransparencyViewProps) {
  const milestones = [...campaign.milestones].sort((a, b) => a.order - b.order);

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-10 md:py-14">
      <p className="text-sm font-medium text-neu-muted">
        {campaign.title} · Programa Renova
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-4xl">
        Tablero Público de Transparencia
      </h1>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <NeuStatCard
          icon={<TrendingUp className="h-4 w-4" />}
          label="Ingresado"
          value={formatCop(summary.totalRaisedCop)}
        />
        <NeuStatCard
          icon={<CircleCheck className="h-4 w-4" />}
          label="Liberado"
          value={formatCop(summary.totalReleasedCop)}
        />
        <NeuStatCard
          icon={<Lock className="h-4 w-4" />}
          label="En custodia"
          value={formatCop(summary.totalInCustodyCop)}
        />
      </div>

      <NeuCard padding="none" className="mt-8 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="neu-table w-full min-w-[680px] text-left">
            <thead>
              <tr>
                <th scope="col">Hito</th>
                <th scope="col">Monto (COP / USDC)</th>
                <th scope="col">Estado</th>
                <th scope="col" className="text-right">
                  Verificación
                </th>
              </tr>
            </thead>
            <tbody>
              {milestones.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center text-neu-muted">
                    Aún no hay hitos para mostrar.
                  </td>
                </tr>
              ) : null}
              {milestones.map((milestone) => {
                const explorerUrl = milestone.txHash
                  ? getStellarTestnetTxUrl(milestone.txHash)
                  : null;

                return (
                  <tr key={milestone.id}>
                    <th scope="row">{milestone.title}</th>
                    <td className="tabular-nums text-neu-muted">
                      {formatCop(milestone.amountCop)} COP / {formatUsdc(milestone.amountUsdc)}
                    </td>
                    <td>
                      <MilestoneStatusBadge status={milestone.status} />
                    </td>
                    <td className="text-right">
                      {explorerUrl ? (
                        <a
                          href={explorerUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1.5 rounded-full text-sm font-semibold text-neu-primary-strong transition-colors hover:underline"
                          aria-label={`Ver prueba de ${milestone.title} en el explorador (abre en una pestaña nueva)`}
                        >
                          Ver prueba
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-neu-muted opacity-60"
                          aria-disabled="true"
                          title="Disponible cuando se libere el hito"
                        >
                          Ver prueba
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </NeuCard>

      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={onOpenCampaign}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-0 bg-transparent px-2 py-1 text-sm font-semibold text-neu-primary-strong transition-colors hover:underline"
        >
          Ver detalle de la campaña →
        </button>
      </div>

      <p className="mt-10 text-center text-sm text-neu-muted">
        Cero datos personales de donantes, beneficiarios o menores en blockchain.
      </p>
    </div>
  );
}
