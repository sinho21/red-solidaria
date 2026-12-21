import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FileText,
  Printer,
  ReceiptText,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard } from '../../components';
import { formatCop, formatUsdc } from '../../domain';
import { useAppData, type AdminDonation } from '../shared/useAppData';

export type AdminDonorFilter = 'ALL' | 'KYC_PENDING' | 'CERTIFIED';

export interface AdminDonorsKycViewProps {
  initialFilter?: AdminDonorFilter;
}

interface DonorLocalState {
  kycStatus: AdminDonation['kycStatus'];
  certificateStatus: AdminDonation['certificateStatus'];
  certificateId?: string;
}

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
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function toLocalState(donation: AdminDonation): DonorLocalState {
  return {
    kycStatus: donation.kycStatus,
    certificateStatus: donation.certificateStatus,
    certificateId: donation.certificateId,
  };
}

const FILTERS: Array<{ id: AdminDonorFilter; label: string }> = [
  { id: 'ALL', label: 'Todos' },
  { id: 'KYC_PENDING', label: 'KYC pendiente' },
  { id: 'CERTIFIED', label: 'Con certificado' },
];

export function AdminDonorsKycView({ initialFilter = 'ALL' }: AdminDonorsKycViewProps) {
  const app = useAppData();
  const donations = app.donationsAdmin.items;
  const campaign = app.campaigns.activeCampaign;

  const [states, setStates] = useState<Record<string, DonorLocalState>>(() => {
    const initial: Record<string, DonorLocalState> = {};
    for (const donation of donations) {
      initial[donation.id] = toLocalState(donation);
    }
    return initial;
  });
  const [filter, setFilter] = useState<AdminDonorFilter>(initialFilter);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'warning';
    message: string;
  } | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    if (!previewId) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreviewId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewId]);

  const rows = useMemo(
    () =>
      donations.map((donation, index) => ({
        donation,
        index,
        local: states[donation.id] ?? toLocalState(donation),
      })),
    [donations, states],
  );

  const filteredRows = rows.filter((row) => {
    if (filter === 'KYC_PENDING') {
      return row.local.kycStatus === 'PENDING';
    }
    if (filter === 'CERTIFIED') {
      return row.local.certificateStatus === 'ISSUED';
    }
    return true;
  });

  const previewRow = previewId
    ? rows.find((row) => row.donation.id === previewId) ?? null
    : null;

  const updateDonationState = (donationId: string, patch: Partial<DonorLocalState>) => {
    setStates((current) => ({
      ...current,
      [donationId]: {
        ...(current[donationId] ?? { kycStatus: 'PENDING', certificateStatus: 'PENDING' }),
        ...patch,
      },
    }));
  };

  const handleValidateKyc = async (donation: AdminDonation) => {
    const current = states[donation.id];
    const alreadyVerified = current?.kycStatus === 'VERIFIED';
    try {
      await app.donationsAdmin.approveKyc(donation.id);
      updateDonationState(donation.id, { kycStatus: 'VERIFIED' });
      setFeedback({
        tone: 'success',
        message: alreadyVerified
          ? `KYC/AML de ${donation.donorAlias} ya estaba verificado en la bóveda privada off-chain. No se envió ningún dato personal a Stellar.`
          : `KYC/AML validado para ${donation.donorAlias}. La información fiscal permanece en la bóveda privada off-chain y nunca se envía a Stellar.`,
      });
    } catch {
      setFeedback({
        tone: 'warning',
        message: 'No se pudo validar el KYC en Supabase. Revisa tu sesión de administración.',
      });
    }
  };

  const handleIssueCertificate = async (donation: AdminDonation) => {
    try {
      await app.donationsAdmin.issueCertificate(donation.id);
      const certificateId = donation.certificateId ?? donation.id;
      updateDonationState(donation.id, {
        certificateStatus: 'ISSUED',
        certificateId,
      });
      setFeedback({
        tone: 'success',
        message: `Certificado emitido para ${donation.donorAlias} en la bóveda privada. Ya puedes abrir Ver PDF o imprimirlo.`,
      });
    } catch {
      setFeedback({
        tone: 'warning',
        message: 'No se pudo emitir el certificado en Supabase. Revisa tu sesión de administración.',
      });
    }
  };

  const handleClosePreview = () => setPreviewId(null);

  return (
    <div className="mx-auto w-full max-w-[1220px] px-5 py-8 md:px-8 md:py-10">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
        DONANTES · KYC / AML · CERTIFICADOS
      </p>
      <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[32px]">
        Donantes, KYC y certificados
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-neu-muted">
        Gestiona la validación KYC/AML y la emisión de certificados desde la bóveda privada
        off-chain. Ningún dato fiscal del donante se publica en Stellar.
      </p>

      <div
        role="note"
        className="mt-5 flex items-start gap-3 rounded-[4px] border border-[#0B3D2E] bg-neu-hero p-4 text-sm leading-6 text-neu-hero-ink"
      >
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p>
          <strong className="font-semibold">Privacidad estricta:</strong> Los datos fiscales y KYC
          permanecen exclusivamente en la bóveda privada off-chain. Nunca se envían a Stellar.
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filtrar donantes"
          className="inline-flex flex-wrap gap-1 rounded-[4px] border border-neu-outline bg-neu-surface p-1"
        >
          {FILTERS.map((option) => {
            const active = filter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(option.id)}
                className={
                  active
                    ? 'rounded-[4px] border border-[#0B3D2E] bg-[#BFEAD7] px-3 py-1.5 text-sm font-semibold text-[#062F26]'
                    : 'rounded-[4px] border border-transparent bg-transparent px-3 py-1.5 text-sm font-semibold text-neu-muted transition-colors hover:border-neu-outline hover:bg-neu-surface hover:text-neu-ink'
                }
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-neu-muted">
          <NeuBadge tone="locked">
            {app.donationsAdmin.issuedCertificatesCount} certificado
            {app.donationsAdmin.issuedCertificatesCount === 1 ? '' : 's'} emitido
            {app.donationsAdmin.issuedCertificatesCount === 1 ? '' : 's'}
          </NeuBadge>
          <NeuBadge tone={app.donationsAdmin.pendingKycCount > 0 ? 'warning' : 'success'}>
            {app.donationsAdmin.pendingKycCount} KYC pendiente
            {app.donationsAdmin.pendingKycCount === 1 ? '' : 's'}
          </NeuBadge>
        </div>
      </div>

      {feedback ? (
        <div
          role="status"
          className={
            feedback.tone === 'success'
              ? 'mt-4 flex items-start gap-2 rounded-[4px] border border-neu-success-ink bg-neu-success-soft p-3 text-sm leading-6 text-neu-success-ink'
              : 'mt-4 flex items-start gap-2 rounded-[4px] border border-neu-warning-ink bg-neu-warning-soft p-3 text-sm leading-6 text-neu-warning-ink'
          }
        >
          {feedback.tone === 'success' ? (
            <Check className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <XCircle className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <p>{feedback.message}</p>
        </div>
      ) : null}

      <NeuCard padding="none" className="mt-5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="neu-table w-full min-w-[1050px] text-left">
            <thead>
              <tr>
                <th scope="col">ID interno</th>
                <th scope="col">Donante (off-chain)</th>
                <th scope="col">Aporte</th>
                <th scope="col">KYC/AML</th>
                <th scope="col">Certificado</th>
                <th scope="col" className="text-right">
                  Acción
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map(({ donation, index, local }) => {
                const certificateId = local.certificateId ?? donation.id;
                return (
                  <tr key={donation.id}>
                    <td className="align-top">
                      <span className="block text-xs font-semibold text-neu-muted">
                        #{String(index + 1).padStart(2, '0')}
                      </span>
                      <code
                        title={donation.id}
                        className="mt-0.5 block font-mono text-[11px] text-neu-muted"
                      >
                        {donation.id.slice(0, 8)}…
                      </code>
                    </td>
                    <td className="align-top">
                      <span className="block font-semibold text-neu-ink">
                        {donation.donorAlias}
                      </span>
                      <span className="mt-1 block">
                        <NeuBadge tone="locked">Bóveda privada off-chain</NeuBadge>
                      </span>
                      <span className="mt-1 block text-xs text-neu-muted">
                        Nombre real y datos fiscales nunca salen de Supabase privado
                      </span>
                    </td>
                    <td className="align-top">
                      <span className="block font-semibold tabular-nums text-neu-ink">
                        {formatCop(donation.amountCop)}
                      </span>
                      <span className="block text-xs text-neu-muted">
                        {formatUsdc(donation.amountUsdc)}
                      </span>
                      <span className="mt-1 block text-xs text-neu-muted">
                        {formatDate(donation.createdAt)}
                      </span>
                    </td>
                    <td className="align-top">
                      {local.kycStatus === 'VERIFIED' ? (
                        <NeuBadge tone="success" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                          Verificado
                        </NeuBadge>
                      ) : (
                        <NeuBadge tone="warning">Pendiente</NeuBadge>
                      )}
                      <span className="mt-1 block text-xs text-neu-muted">Estado local KYC/AML</span>
                    </td>
                    <td className="align-top">
                      {local.certificateStatus === 'ISSUED' ? (
                        <>
                          <NeuBadge tone="success" icon={<ReceiptText className="h-3.5 w-3.5" />}>
                            Emitido
                          </NeuBadge>
                          <code className="mt-1 block font-mono text-[11px] text-neu-muted">
                            {certificateId.slice(0, 8)}…
                          </code>
                        </>
                      ) : (
                        <NeuBadge tone="warning">Pendiente</NeuBadge>
                      )}
                    </td>
                    <td className="align-top">
                      <div className="flex flex-wrap justify-end gap-2">
                        <NeuButton
                          variant="secondary"
                          size="sm"
                          leadingIcon={<ShieldCheck className="h-3.5 w-3.5" />}
                          onClick={() => {
                            void handleValidateKyc(donation);
                          }}
                        >
                          Validar KYC
                        </NeuButton>
                        <NeuButton
                          variant="secondary"
                          size="sm"
                          disabled={local.certificateStatus === 'ISSUED'}
                          leadingIcon={<ReceiptText className="h-3.5 w-3.5" />}
                          onClick={() => {
                            void handleIssueCertificate(donation);
                          }}
                        >
                          Emitir Certificado
                        </NeuButton>
                        <NeuButton
                          variant="ghost"
                          size="sm"
                          disabled={local.certificateStatus !== 'ISSUED'}
                          leadingIcon={<FileText className="h-3.5 w-3.5" />}
                          onClick={() => setPreviewId(donation.id)}
                        >
                          Ver PDF
                        </NeuButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-neu-muted">
                    No hay donantes para este filtro.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </NeuCard>

      <p className="mt-4 text-xs leading-5 text-neu-muted">
        Los certificados se generan desde la bóveda privada y llevan solo el alias del donante y
        el monto del aporte. No contienen datos personales on-chain.
      </p>

      {previewRow && previewRow.local.certificateStatus === 'ISSUED' ? (
        <div
          role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3D2E]/60 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              handleClosePreview();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="donor-certificate-title"
            className="print-certificate w-full max-w-lg rounded-[6px] border border-neu-outline bg-neu-surface p-5 text-neu-ink"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-neu-muted">
                  RED SOLIDARIA · CERTIFICADO DE DONACIÓN
                </p>
                <h2
                  id="donor-certificate-title"
                  className="mt-1 font-display text-2xl font-bold tracking-tight text-neu-ink"
                >
                  Certificado de aporte solidario
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClosePreview}
                aria-label="Cerrar resumen del certificado"
                className="no-print inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-neu-outline bg-neu-surface text-neu-ink transition-colors hover:bg-neu-surface-inset"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-4">
              <p className="text-xs text-neu-muted">Certificado No.</p>
              <p className="break-all font-mono text-xs font-semibold text-neu-ink">
                {previewRow.local.certificateId ?? previewRow.donation.id}
              </p>

              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                    Donante (alias off-chain)
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-neu-ink">
                    {previewRow.donation.donorAlias}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                    Fecha del aporte
                  </dt>
                  <dd className="mt-0.5 text-sm text-neu-ink">
                    {formatDate(previewRow.donation.createdAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                    Monto aportado
                  </dt>
                  <dd className="mt-0.5 font-display text-xl font-bold tabular-nums text-neu-ink">
                    {formatCop(previewRow.donation.amountCop)}
                  </dd>
                  <dd className="text-xs text-neu-muted">
                    {formatUsdc(previewRow.donation.amountUsdc)} · tasa fija 1 USDC ={' '}
                    {formatCop(app.usdcToCopRate)} COP
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                    Campaña apoyada
                  </dt>
                  <dd className="mt-0.5 text-sm text-neu-ink">{campaign.title}</dd>
                </div>
              </dl>
            </div>

            <p className="mt-4 text-xs leading-5 text-neu-muted">
              Gracias por fortalecer el trabajo comunitario. Este certificado es un resumen
              privado off-chain; no revela datos personales en Stellar.
            </p>

            <div className="no-print mt-5 flex flex-wrap justify-end gap-2">
              <NeuButton
                variant="secondary"
                leadingIcon={<Printer className="h-4 w-4" />}
                onClick={() => window.print()}
              >
                Imprimir / Guardar PDF
              </NeuButton>
              <NeuButton variant="primary" onClick={handleClosePreview}>
                Cerrar
              </NeuButton>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
