import { useState } from 'react';
import {
  CircleCheck,
  Download,
  FileCheck2,
  Lock,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuStatCard } from '../../components';
import {
  formatCop,
  formatUsdc,
  type Campaign,
  type Donation,
  type MilestoneStatus,
} from '../../domain';
import type { AppTransparencySummary } from '../shared/useAppData';
import { MilestoneStatusBadge } from '../shared/MilestoneStatusBadge';
import { normalizeStellarTxHash } from '../shared/txHash';

export interface PublicDonation extends Donation {
  donorAlias?: string;
  status?: 'CONFIRMED' | 'PENDING';
}

export interface TransparencyViewProps {
  campaign: Campaign;
  summary: AppTransparencySummary;
  donations: PublicDonation[];
  onOpenCampaign: () => void;
  getExplorerUrl: (txHash: string) => string | null;
}

type TransparencyTab = 'hitos' | 'aportes' | 'sello';

const TABS: Array<{ id: TransparencyTab; label: string }> = [
  { id: 'hitos', label: 'Hitos' },
  { id: 'aportes', label: 'Aportes anónimos' },
  { id: 'sello', label: 'Sello Renova' },
];

function formatDate(iso?: string): string {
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
  }).format(date);
}

function milestoneStatusLabel(status: MilestoneStatus): string {
  switch (status) {
    case 'RELEASED':
      return 'Liberado';
    case 'IN_REVIEW':
      return 'En revisión';
    case 'LOCKED':
      return 'Protegido';
  }
}

function csvCell(value: string | number): string {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(filename: string, rows: Array<Array<string | number>>): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return;
  }
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function TransparencyView({
  campaign,
  summary,
  donations,
  onOpenCampaign,
  getExplorerUrl,
}: TransparencyViewProps) {
  const [activeTab, setActiveTab] = useState<TransparencyTab>('hitos');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [includeMixed, setIncludeMixed] = useState(false);

  const milestones = [...campaign.milestones].sort((a, b) => a.order - b.order);
  const filteredMilestones = milestones.filter(
    (milestone) => statusFilter === 'ALL' || milestone.status === statusFilter,
  );
  const filteredDonations = donations.filter((donation) => {
    const status = donation.status ?? 'CONFIRMED';
    return statusFilter === 'ALL' || status === statusFilter;
  });
  const sealIssued = campaign.seal.state === 'ISSUED';
  const filteredSeal = sealIssued && (statusFilter === 'ALL' || statusFilter === 'ISSUED');

  const sealHash = campaign.seal.txHash ? normalizeStellarTxHash(campaign.seal.txHash) : null;
  const sealHref = sealHash ? getExplorerUrl(sealHash) : null;
  const showMixedSeal =
    activeTab === 'hitos' && includeMixed && sealIssued && statusFilter === 'ALL';

  const totalGoal = summary.goalCop > 0 ? summary.goalCop : 1;
  const releasedPct = Math.round((summary.totalReleasedCop / totalGoal) * 100);
  const custodyPct = Math.round((summary.totalInCustodyCop / totalGoal) * 100);
  const missingPct = Math.max(0, 100 - releasedPct - custodyPct);
  const percentRaised = summary.percentRaised;

  const statusOptions =
    activeTab === 'hitos'
      ? [
          { value: 'ALL', label: 'Todos los estados' },
          { value: 'RELEASED', label: 'Liberado' },
          { value: 'IN_REVIEW', label: 'En revisión' },
          { value: 'LOCKED', label: 'Protegido' },
        ]
      : activeTab === 'aportes'
        ? [
            { value: 'ALL', label: 'Todos los estados' },
            { value: 'CONFIRMED', label: 'Confirmado' },
            { value: 'PENDING', label: 'Pendiente' },
          ]
        : [
            { value: 'ALL', label: 'Todos los estados' },
            { value: 'ISSUED', label: 'Emitido' },
          ];

  const handleTabChange = (nextTab: TransparencyTab) => {
    setActiveTab(nextTab);
    setStatusFilter('ALL');
  };

  const handleExportCsv = () => {
    if (activeTab === 'hitos') {
      const rows: Array<Array<string | number>> = [
        ['Tipo', 'Referencia', 'Monto COP', 'Monto USDC', 'Estado', 'TxHash'],
        ...filteredMilestones.map((milestone) => [
          'Hito',
          `Hito ${milestone.order} · ${milestone.deliverable}`,
          milestone.amountCop,
          milestone.amountUsdc,
          milestoneStatusLabel(milestone.status),
          milestone.txHash ? normalizeStellarTxHash(milestone.txHash) : '',
        ]),
      ];
      if (showMixedSeal) {
        rows.push([
          'Sello Renova',
          `Emisión del Sello Renova · ${campaign.organizationName}`,
          '',
          '',
          'Emitido',
          sealHash ?? '',
        ]);
      }
      downloadCsv('transparencia-hitos.csv', rows);
      return;
    }

    if (activeTab === 'aportes') {
      const rows: Array<Array<string | number>> = [
        ['Tipo', 'Donante', 'Monto COP', 'Monto USDC', 'Estado', 'TxHash'],
        ...filteredDonations.map((donation) => {
          const status = donation.status ?? 'CONFIRMED';
          return [
            'Aporte anónimo',
            donation.donorAlias ?? 'Amigo de Renova',
            donation.amountCop,
            donation.amountUsdc,
            status === 'CONFIRMED' ? 'Confirmado' : 'Pendiente',
            normalizeStellarTxHash(donation.txHash),
          ];
        }),
      ];
      downloadCsv('transparencia-aportes.csv', rows);
      return;
    }

    const rows: Array<Array<string | number>> = [
      ['Tipo', 'Organización', 'Estado', 'Emitido en', 'TxHash'],
    ];
    if (filteredSeal) {
      rows.push([
        'Sello Renova',
        campaign.organizationName,
        'Emitido',
        campaign.seal.issuedAt ?? '',
        sealHash ?? '',
      ]);
    }
    downloadCsv('transparencia-sello.csv', rows);
  };

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-8 md:py-12">
      <p className="text-sm font-medium text-neu-muted">
        {campaign.title.split(' — ')[0]} · Programa Renova
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-4xl">
        Tablero Público de Transparencia
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-neu-muted">
        Cada aporte, hito y comprobante se puede revisar aquí. Sin datos personales de donantes,
        beneficiarios ni menores en blockchain.
      </p>

      <section aria-label="Resumen financiero" className="mt-7">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NeuStatCard
            icon={<TrendingUp className="h-4 w-4" />}
            label="Ingresado"
            value={formatCop(summary.totalRaisedCop)}
            hint={formatUsdc(summary.totalRaisedUsdc)}
          />
          <NeuStatCard
            icon={<CircleCheck className="h-4 w-4" />}
            label="Liberado"
            value={formatCop(summary.totalReleasedCop)}
            hint={formatUsdc(summary.totalReleasedUsdc)}
          />
          <NeuStatCard
            icon={<Lock className="h-4 w-4" />}
            label="En custodia"
            value={formatCop(summary.totalInCustodyCop)}
            hint={formatUsdc(summary.totalInCustodyUsdc)}
          />
          <NeuStatCard
            icon={<FileCheck2 className="h-4 w-4" />}
            label="Faltante"
            value={formatCop(summary.missingCop)}
            hint={`Meta ${formatCop(summary.goalCop)} (${formatUsdc(summary.goalUsdc)})`}
          />
        </div>
      </section>

      <NeuCard padding="md" className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-neu-ink">Distribución de los fondos</p>
            <p className="text-xs text-neu-muted">
              {percentRaised}% de la meta recaudada · meta {formatCop(summary.goalCop)} COP (
              {formatUsdc(summary.goalUsdc)})
            </p>
          </div>
          <p className="sr-only">
            {releasedPct}% Liberado / {custodyPct}% En custodia / {missingPct}% Faltante
          </p>
        </div>

        <div
          role="img"
          aria-label={`Distribución de fondos: ${releasedPct}% liberado, ${custodyPct}% en custodia, ${missingPct}% faltante`}
          className="mt-4 flex h-6 w-full overflow-hidden rounded-[4px] border border-[#0B3D2E] bg-neu-surface"
        >
          {releasedPct > 0 ? (
            <div
              className="flex items-center justify-center bg-[#0F5E57] text-[11px] font-bold text-[#FAFBF9]"
              style={{ width: `${releasedPct}%` }}
            >
              {releasedPct}%
            </div>
          ) : null}
          {custodyPct > 0 ? (
            <div
              className="flex items-center justify-center border-l border-[#0B3D2E] bg-[#F59E0B] text-[11px] font-bold text-[#1F1300]"
              style={{ width: `${custodyPct}%` }}
            >
              {custodyPct}%
            </div>
          ) : null}
          {missingPct > 0 ? (
            <div
              className="flex items-center justify-center border-l border-[#0B3D2E] bg-[#E2E8F0] text-[11px] font-bold text-[#0B3D2E]"
              style={{ width: `${missingPct}%` }}
            >
              {missingPct}%
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-neu-ink">
          <span className="inline-flex items-center gap-2">
            <span
              className="h-3 w-3 rounded-[2px] border border-[#0B3D2E] bg-[#0F5E57]"
              aria-hidden="true"
            />
            {releasedPct}% Liberado
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              className="h-3 w-3 rounded-[2px] border border-[#0B3D2E] bg-[#F59E0B]"
              aria-hidden="true"
            />
            {custodyPct}% En custodia
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              className="h-3 w-3 rounded-[2px] border border-[#0B3D2E] bg-[#E2E8F0]"
              aria-hidden="true"
            />
            {missingPct}% Faltante
          </span>
        </div>
      </NeuCard>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Secciones de transparencia"
          className="inline-flex flex-wrap gap-1 rounded-[4px] border border-neu-outline bg-neu-surface p-1"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls="transparency-panel"
                onClick={() => handleTabChange(tab.id)}
                className={
                  isActive
                    ? 'rounded-[4px] border border-[#0B3D2E] bg-[#BFEAD7] px-3 py-1.5 text-sm font-semibold text-[#062F26]'
                    : 'rounded-[4px] border border-transparent bg-transparent px-3 py-1.5 text-sm font-semibold text-neu-muted transition-colors hover:border-neu-outline hover:bg-neu-surface hover:text-neu-ink'
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-medium text-neu-muted">
            <span className="sr-only">Filtrar por estado</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filtrar por estado"
              className="h-10 rounded-[4px] border border-neu-outline bg-neu-surface px-3 text-sm font-semibold text-neu-ink"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <NeuButton
            variant="secondary"
            leadingIcon={<Download className="h-4 w-4" />}
            onClick={handleExportCsv}
          >
            Exportar CSV
          </NeuButton>
        </div>
      </div>

      {activeTab === 'hitos' ? (
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-neu-muted">
          <input
            type="checkbox"
            checked={includeMixed}
            onChange={(event) => setIncludeMixed(event.target.checked)}
            className="h-4 w-4 accent-[#0F5E57]"
          />
          Mostrar eventos mixtos (incluye emisión del Sello Renova)
        </label>
      ) : null}

      <NeuCard padding="none" className="mt-4 overflow-hidden">
        <div id="transparency-panel" role="tabpanel" className="overflow-x-auto">
          {activeTab === 'hitos' ? (
            <table className="neu-table w-full min-w-[760px] text-left">
              <thead>
                <tr>
                  <th scope="col">Hito / evento</th>
                  <th scope="col">Monto (COP / USDC)</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="text-right">
                    Comprobante
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredMilestones.map((milestone) => {
                  const txHash = milestone.txHash
                    ? normalizeStellarTxHash(milestone.txHash)
                    : null;
                  const href = txHash ? getExplorerUrl(txHash) : null;
                  return (
                    <tr key={milestone.id}>
                      <th scope="row">
                        <span>Hito {milestone.order}</span>
                        <span className="mt-0.5 block font-sans text-xs font-medium text-neu-muted">
                          {milestone.deliverable}
                        </span>
                      </th>
                      <td className="text-neu-muted">
                        {formatCop(milestone.amountCop)} COP / {formatUsdc(milestone.amountUsdc)}
                      </td>
                      <td>
                        <MilestoneStatusBadge status={milestone.status} />
                      </td>
                      <td className="text-right">
                        {milestone.status === 'RELEASED' && href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer noopener"
                            title={txHash ?? undefined}
                            className="inline-flex items-center gap-1 text-sm font-semibold text-neu-primary-strong hover:underline"
                          >
                            Tx liberación ↗
                          </a>
                        ) : (
                          <span className="text-sm font-medium text-neu-muted">Pendiente</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {showMixedSeal ? (
                  <tr>
                    <th scope="row">
                      <span>Emisión del Sello Renova</span>
                      <span className="mt-0.5 block font-sans text-xs font-medium text-neu-muted">
                        {campaign.organizationName}
                      </span>
                    </th>
                    <td className="text-neu-muted">—</td>
                    <td>
                      <NeuBadge tone="success" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                        Emitido
                      </NeuBadge>
                    </td>
                    <td className="text-right">
                      {sealHref ? (
                        <a
                          href={sealHref}
                          target="_blank"
                          rel="noreferrer noopener"
                          title={sealHash ?? undefined}
                          className="inline-flex items-center gap-1 text-sm font-semibold text-neu-primary-strong hover:underline"
                        >
                          Tx emisión ↗
                        </a>
                      ) : (
                        <span className="text-sm font-medium text-neu-muted">Pendiente</span>
                      )}
                    </td>
                  </tr>
                ) : null}
                {filteredMilestones.length === 0 && !showMixedSeal ? (
                  <tr>
                    <td colSpan={4} className="text-center text-neu-muted">
                      No hay hitos para este filtro.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          ) : null}

          {activeTab === 'aportes' ? (
            <table className="neu-table w-full min-w-[760px] text-left">
              <thead>
                <tr>
                  <th scope="col">Aporte</th>
                  <th scope="col">Monto (COP / USDC)</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="text-right">
                    Comprobante
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredDonations.map((donation, index) => {
                  const status = donation.status ?? 'CONFIRMED';
                  const txHash = normalizeStellarTxHash(donation.txHash);
                  const href = getExplorerUrl(txHash);
                  return (
                    <tr key={donation.id}>
                      <th scope="row">
                        <span>{donation.donorAlias ?? 'Amigo de Renova'}</span>
                        <span className="mt-0.5 block font-sans text-xs font-medium text-neu-muted">
                          Aporte anónimo #{index + 1} · {formatDate(donation.createdAt)}
                        </span>
                      </th>
                      <td className="text-neu-muted">
                        {formatCop(donation.amountCop)} COP / {formatUsdc(donation.amountUsdc)}
                      </td>
                      <td>
                        <NeuBadge tone={status === 'CONFIRMED' ? 'success' : 'warning'}>
                          {status === 'CONFIRMED' ? 'Confirmado' : 'Pendiente'}
                        </NeuBadge>
                      </td>
                      <td className="text-right">
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer noopener"
                            title={txHash}
                            className="inline-flex items-center gap-1 text-sm font-semibold text-neu-primary-strong hover:underline"
                          >
                            Tx depósito ↗
                          </a>
                        ) : (
                          <span className="text-sm font-medium text-neu-muted">Pendiente</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredDonations.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center text-neu-muted">
                      No hay aportes para este filtro.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          ) : null}

          {activeTab === 'sello' ? (
            filteredSeal ? (
              <table className="neu-table w-full min-w-[680px] text-left">
                <thead>
                  <tr>
                    <th scope="col">Organización</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Emitido</th>
                    <th scope="col" className="text-right">
                      Comprobante
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">{campaign.organizationName}</th>
                    <td>
                      <NeuBadge tone="success" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                        Emitido
                      </NeuBadge>
                    </td>
                    <td className="text-neu-muted">{formatDate(campaign.seal.issuedAt)}</td>
                    <td className="text-right">
                      {sealHref ? (
                        <a
                          href={sealHref}
                          target="_blank"
                          rel="noreferrer noopener"
                          title={sealHash ?? undefined}
                          className="inline-flex items-center gap-1 text-sm font-semibold text-neu-primary-strong hover:underline"
                        >
                          Tx emisión ↗
                        </a>
                      ) : (
                        <span className="text-sm font-medium text-neu-muted">Pendiente</span>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <p className="p-6 text-sm text-neu-muted">
                No hay registros del Sello Renova para este filtro.
              </p>
            )
          ) : null}
        </div>
      </NeuCard>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs leading-5 text-neu-muted">
          Los archivos privados y los datos personales nunca se publican en blockchain.
        </p>
        <button
          type="button"
          onClick={onOpenCampaign}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border-0 bg-transparent px-1 py-1 text-sm font-semibold text-neu-primary-strong transition-colors hover:underline"
        >
          Ver detalle de la campaña →
        </button>
      </div>
    </div>
  );
}
