import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuStatCard } from '../../components';
import { formatCop, formatUsdc, type MilestoneStatus } from '../../domain';
import { copyTextToClipboard } from '../shared/clipboard';
import { MilestoneStatusBadge } from '../shared/MilestoneStatusBadge';
import { normalizeStellarTxHash } from '../shared/txHash';
import { useAppData, type EscrowAuditItem } from '../shared/useAppData';

interface ContractGroup {
  escrowId: string;
  campaignId: string;
  campaignTitle: string;
  items: EscrowAuditItem[];
}

function statusLabel(status: MilestoneStatus): string {
  switch (status) {
    case 'RELEASED':
      return 'Liberado';
    case 'IN_REVIEW':
      return 'En revisión';
    case 'LOCKED':
      return 'Protegido';
  }
}

function escapeCsvCell(value: string | number): string {
  const text = String(value ?? '');
  return /[",\r\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(filename: string, rows: Array<Array<string | number>>): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return;
  }
  const csv = `\uFEFF${rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')}`;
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

function shortenId(value: string): string {
  if (value.length <= 28) {
    return value;
  }
  return `${value.slice(0, 14)}…${value.slice(-8)}`;
}

export function AdminEscrowsAuditView() {
  const app = useAppData();
  const audit = app.escrowAudit;
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exported, setExported] = useState(false);

  const modeLabel = app.isSimulated ? 'Simulación' : 'Testnet real';

  const groups = useMemo<ContractGroup[]>(() => {
    const map = new Map<string, ContractGroup>();
    for (const item of audit.items) {
      let group = map.get(item.escrowId);
      if (!group) {
        group = {
          escrowId: item.escrowId,
          campaignId: item.campaignId,
          campaignTitle: item.campaignTitle,
          items: [],
        };
        map.set(item.escrowId, group);
      }
      group.items.push(item);
    }
    return Array.from(map.values());
  }, [audit.items]);

  const handleCopyId = async (escrowId: string) => {
    const ok = await copyTextToClipboard(escrowId);
    if (ok) {
      setCopiedId(escrowId);
      window.setTimeout(() => {
        setCopiedId((current) => (current === escrowId ? null : current));
      }, 2000);
    }
  };

  const handleExportCsv = () => {
    const rows: Array<Array<string | number>> = [
      [
        'Campaña / Colectivo',
        'Contrato Escrow',
        'Hito',
        'Entrega',
        'Monto COP',
        'Monto USDC',
        'Estado',
        'En custodia COP',
        'En custodia USDC',
        'Modo',
        'TxHash Stellar',
        'Liberado en',
      ],
      ...groups.flatMap((group) =>
        [...group.items]
          .sort((a, b) => a.milestoneTitle.localeCompare(b.milestoneTitle))
          .map((item) => {
            const txHash = item.txHash ? normalizeStellarTxHash(item.txHash) : '';
            const inCustodyCop = item.status === 'IN_REVIEW' ? item.amountCop : 0;
            const inCustodyUsdc = item.status === 'IN_REVIEW' ? item.amountUsdc : 0;
            return [
              `${group.campaignTitle} · ${group.campaignId}`,
              group.escrowId,
              item.milestoneTitle,
              item.deliverable,
              item.amountCop,
              item.amountUsdc,
              statusLabel(item.status),
              inCustodyCop,
              inCustodyUsdc,
              modeLabel,
              txHash,
              item.releasedAt ?? '',
            ];
          }),
      ),
      [
        'TOTAL GENERAL',
        '',
        '',
        '',
        audit.totals.fundedCop,
        audit.totals.fundedUsdc,
        'Fondeado',
        audit.totals.inCustodyCop,
        audit.totals.inCustodyUsdc,
        modeLabel,
        '',
        '',
      ],
    ];
    downloadCsv('auditoria-escrows-stellar.csv', rows);
    setExported(true);
    window.setTimeout(() => setExported(false), 2200);
  };

  return (
    <div className="mx-auto w-full max-w-[1220px] px-5 py-8 md:px-8 md:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
            ESCROWS · AUDITORÍA GLOBAL
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[32px]">
            Escrows y auditoría
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-neu-muted">
            Seguimiento global de contratos Trustless Work en Stellar Testnet. La auditoría solo
            contiene IDs técnicos, montos, estados y hashes; nunca datos personales.
          </p>
        </div>
        <NeuButton
          variant="primary"
          leadingIcon={exported ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
          onClick={handleExportCsv}
        >
          {exported ? 'Auditoría descargada' : 'Exportar auditoría completa (CSV)'}
        </NeuButton>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <NeuStatCard
          icon={<Wallet className="h-4 w-4" />}
          label="Total fondeado"
          value={formatCop(audit.totals.fundedCop)}
          hint={formatUsdc(audit.totals.fundedUsdc)}
        />
        <NeuStatCard
          icon={<ShieldCheck className="h-4 w-4" />}
          label="Total liberado"
          value={formatCop(audit.totals.releasedCop)}
          hint={formatUsdc(audit.totals.releasedUsdc)}
        />
        <NeuStatCard
          icon={<Wallet className="h-4 w-4" />}
          label="En custodia"
          value={formatCop(audit.totals.inCustodyCop)}
          hint={formatUsdc(audit.totals.inCustodyUsdc)}
        />
        <NeuStatCard
          icon={<ShieldCheck className="h-4 w-4" />}
          label="Faltante por recaudar"
          value={formatCop(audit.totals.missingCop)}
          hint={formatUsdc(audit.totals.missingUsdc)}
        />
      </div>

      <NeuCard padding="none" className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neu-outline px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-neu-ink">
              Contratos Trustless Work
            </h2>
            <p className="mt-0.5 text-xs text-neu-muted">
              Modo actual: {modeLabel} · tasa fija 1 USDC = {formatCop(app.usdcToCopRate)} COP
            </p>
          </div>
          <NeuBadge
            tone={app.isSimulated ? 'warning' : 'success'}
            icon={<ShieldCheck className="h-3.5 w-3.5" />}
          >
            {modeLabel}
          </NeuBadge>
        </div>

        <div className="overflow-x-auto">
          <table className="neu-table w-full min-w-[1080px] text-left">
            <thead>
              <tr>
                <th scope="col">Campaña / Colectivo</th>
                <th scope="col">Contrato (Copiar ID)</th>
                <th scope="col">Estado</th>
                <th scope="col">En custodia</th>
                <th scope="col">Modo (Testnet real / Simulación)</th>
                <th scope="col" className="text-right">
                  Explorador
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => {
                const contractHash = normalizeStellarTxHash(group.escrowId);
                const explorerUrl = app.seal.getExplorerUrl(contractHash);
                const hasReview = group.items.some((item) => item.status === 'IN_REVIEW');
                const allReleased = group.items.every((item) => item.status === 'RELEASED');
                const groupStatusLabel = allReleased
                  ? 'Completado'
                  : hasReview
                    ? 'Activo · En revisión'
                    : 'Activo';
                const groupStatusTone = allReleased
                  ? ('success' as const)
                  : hasReview
                    ? ('warning' as const)
                    : ('neutral' as const);
                const groupCustodyCop = group.items
                  .filter((item) => item.status === 'IN_REVIEW')
                  .reduce((total, item) => total + item.amountCop, 0);
                const groupCustodyUsdc = group.items
                  .filter((item) => item.status === 'IN_REVIEW')
                  .reduce((total, item) => total + item.amountUsdc, 0);
                const releasedCount = group.items.filter(
                  (item) => item.status === 'RELEASED',
                ).length;

                return (
                  <tr key={group.escrowId}>
                    <th scope="row" className="align-top">
                      <span className="block max-w-[260px] whitespace-normal">
                        {group.campaignTitle}
                      </span>
                      <span className="mt-1 block max-w-[260px] whitespace-normal text-xs font-normal text-neu-muted">
                        {group.items.length} hitos · {releasedCount} liberado
                        {releasedCount === 1 ? '' : 's'} · {formatCop(audit.totals.fundedCop)}{' '}
                        fondeados
                      </span>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {group.items.map((item) => (
                          <MilestoneStatusBadge key={item.id} status={item.status} />
                        ))}
                      </div>
                    </th>
                    <td className="align-top">
                      <code
                        title={group.escrowId}
                        className="block break-all font-mono text-[11px] leading-5 text-neu-ink"
                      >
                        {shortenId(group.escrowId)}
                      </code>
                      <NeuButton
                        variant="secondary"
                        size="sm"
                        className="mt-2"
                        leadingIcon={
                          copiedId === group.escrowId ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => {
                          void handleCopyId(group.escrowId);
                        }}
                      >
                        {copiedId === group.escrowId ? 'Copiado' : 'Copiar ID'}
                      </NeuButton>
                    </td>
                    <td className="align-top">
                      <NeuBadge tone={groupStatusTone}>{groupStatusLabel}</NeuBadge>
                      <p className="mt-1 text-xs text-neu-muted">
                        Escrow activo en custodia de la fundación
                      </p>
                    </td>
                    <td className="align-top">
                      <span className="block font-semibold tabular-nums text-neu-ink">
                        {formatCop(groupCustodyCop)}
                      </span>
                      <span className="block text-xs text-neu-muted">
                        {formatUsdc(groupCustodyUsdc)}
                      </span>
                      <span className="mt-1 block text-[11px] text-neu-muted">
                        Total contrato: {formatCop(audit.totals.inCustodyCop)}
                      </span>
                    </td>
                    <td className="align-top">
                      <NeuBadge tone={app.isSimulated ? 'warning' : 'success'}>
                        {modeLabel}
                      </NeuBadge>
                      <p className="mt-1 text-xs text-neu-muted">
                        {app.isSimulated
                          ? 'Datos demo locales; sin transacciones reales'
                          : 'Trustless Work conectado en Stellar Testnet'}
                      </p>
                    </td>
                    <td className="align-top text-right">
                      {explorerUrl ? (
                        <a
                          href={explorerUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 text-sm font-semibold text-neu-primary-strong hover:underline"
                        >
                          Explorer ↗
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-sm text-neu-muted">Sin enlace</span>
                      )}
                      <p className="mt-1 text-[11px] text-neu-muted">
                        Hash sin prefijo 0x
                      </p>
                    </td>
                  </tr>
                );
              })}
              {groups.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-neu-muted">
                    No hay contratos escrow registrados.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </NeuCard>

      <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-neu-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-neu-primary-strong" aria-hidden="true" />
        La exportación CSV contiene únicamente referencias técnicas del escrow. Facturas, nombres
        de donantes y documentos KYC permanecen en la bóveda privada off-chain.
      </p>
    </div>
  );
}
