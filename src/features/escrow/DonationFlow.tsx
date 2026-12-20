import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowLeft,
  CircleCheck,
  Copy,
  Download,
  ExternalLink,
  Lock,
  Wallet,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, SimulationBadge } from '../../components';
import {
  formatCop,
  formatUsdc,
  roundUsdc,
  usdcToCop,
  type Campaign,
  type CreateEscrowInput,
  type Donation,
  type EscrowHandle,
} from '../../domain';
import { copyTextToClipboard } from '../shared/clipboard';
import { normalizeStellarTxHash, shortenTxHash } from '../shared/txHash';

export interface DonationFlowProps {
  campaign: Campaign;
  rate: number;
  initialAmountUsdc?: number;
  isSimulated?: boolean;
  wallet: {
    readonly connected: boolean;
    readonly connect: () => Promise<unknown>;
  };
  escrow: {
    readonly createEscrow: (input: CreateEscrowInput) => Promise<EscrowHandle>;
  };
  getExplorerUrl: (txHash: string) => string | null;
  onBack: () => void;
  onOpenTransparency: () => void;
}

interface DonationReceipt extends Donation {
  donorAlias: string;
  certificateId: string;
  wantsCertificate: boolean;
}

type DonationStage = 'form' | 'processing' | 'success';

const QUICK_AMOUNTS_USDC = [10, 25, 50, 100];
const FIELD_CLASS =
  'mt-1 h-12 w-full rounded-[4px] border border-neu-outline bg-neu-bg px-3 font-display text-2xl font-bold tabular-nums text-neu-ink placeholder:text-neu-muted';

function parseAmount(value: string): number {
  const normalized = value.replace(',', '.').trim();
  if (!normalized) {
    return 0;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function makeCertificateId(now: Date): string {
  const suffix =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 6)
      : String(now.getTime()).slice(-6);
  return `CERT-RS-2026-${suffix.toUpperCase()}`;
}

export function DonationFlow({
  campaign,
  rate,
  initialAmountUsdc,
  isSimulated = false,
  wallet,
  escrow,
  getExplorerUrl,
  onBack,
  onOpenTransparency,
}: DonationFlowProps) {
  const initialAmount =
    initialAmountUsdc !== undefined && initialAmountUsdc > 0
      ? roundUsdc(initialAmountUsdc)
      : 25;
  const [usdcText, setUsdcText] = useState(() => String(initialAmount));
  const [copText, setCopText] = useState(() =>
    String(usdcToCop(initialAmount, rate)),
  );
  const [wantsCertificate, setWantsCertificate] = useState(false);
  const [stage, setStage] = useState<DonationStage>('form');
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<DonationReceipt | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  const parsedUsdc = parseAmount(usdcText);
  const safeAmountUsdc = parsedUsdc > 0 ? roundUsdc(parsedUsdc) : 0;
  const copEquivalent = safeAmountUsdc > 0 ? usdcToCop(safeAmountUsdc, rate) : 0;
  const shortCampaignTitle = campaign.title.split(' — ')[0] || campaign.title;

  const handleUsdcChange = (value: string) => {
    setUsdcText(value);
    if (error) {
      setError(null);
    }
    const parsed = parseAmount(value);
    setCopText(parsed > 0 ? String(usdcToCop(roundUsdc(parsed), rate)) : '');
  };

  const handleCopChange = (value: string) => {
    setCopText(value);
    if (error) {
      setError(null);
    }
    const parsed = parseAmount(value);
    setUsdcText(parsed > 0 ? String(roundUsdc(parsed / rate)) : '');
  };

  const handleChip = (amount: number) => {
    setUsdcText(String(amount));
    setCopText(String(usdcToCop(amount, rate)));
    if (error) {
      setError(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (safeAmountUsdc <= 0) {
      setError('Ingresa un monto mayor a 0 USDC.');
      return;
    }

    setError(null);
    setStage('processing');

    try {
      if (!wallet.connected) {
        await wallet.connect();
      }

      const handle = await escrow.createEscrow({
        campaignId: campaign.id,
        organizationId: campaign.organizationId,
        totalAmountUsdc: safeAmountUsdc,
        milestones: campaign.milestones.map((milestone) => ({
          milestoneId: milestone.id,
          amountUsdc: milestone.amountUsdc,
        })),
      });

      const now = new Date();
      const nextReceipt: DonationReceipt = {
        id:
          typeof globalThis.crypto?.randomUUID === 'function'
            ? `don-${globalThis.crypto.randomUUID()}`
            : `don-${now.getTime()}`,
        campaignId: campaign.id,
        donorAlias: 'Amigo de Renova',
        amountCop: usdcToCop(safeAmountUsdc, rate),
        amountUsdc: safeAmountUsdc,
        txHash: normalizeStellarTxHash(handle.txHash),
        certificateId: makeCertificateId(now),
        createdAt: now.toISOString(),
        wantsCertificate,
      };

      setReceipt(nextReceipt);
      setCopyStatus('idle');
      setStage('success');
    } catch {
      setStage('form');
      setError('No pudimos registrar tu aporte. Intenta de nuevo.');
    }
  };

  const handleCopyHash = async () => {
    if (!receipt) {
      return;
    }
    const copied = await copyTextToClipboard(receipt.txHash);
    setCopyStatus(copied ? 'copied' : 'error');
  };

  if (stage === 'success' && receipt) {
    const formattedDate = new Intl.DateTimeFormat('es-CO', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(receipt.createdAt));
    const explorerUrl = getExplorerUrl(receipt.txHash);
    const shortHash = shortenTxHash(receipt.txHash, 12, 8);

    return (
      <div className="mx-auto w-full max-w-[1040px] px-5 py-8 md:py-12 print:max-w-none print:p-0">
        <div className="no-print mx-auto max-w-3xl space-y-5">
          {isSimulated ? <SimulationBadge isSimulated className="inline-flex" /> : null}

          <div
            role="status"
            className="rounded-[6px] border border-[#0A7B55] bg-[#D1FAE5] p-5 text-[#064E3B]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CircleCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                <p className="font-display text-xl font-bold tracking-tight">
                  ¡Gracias por tu donación!
                </p>
              </div>
              <NeuBadge tone="success">Confirmado on-chain</NeuBadge>
            </div>
            <p className="mt-2 text-sm leading-6">
              Tu aporte ya quedó protegido en el escrow de la campaña.
            </p>
          </div>

          <NeuCard padding="md">
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-neu-muted">Monto aportado</dt>
                <dd className="mt-0.5 font-display text-xl font-bold tabular-nums text-neu-ink">
                  {formatUsdc(receipt.amountUsdc)}
                </dd>
                <dd className="text-xs font-medium tabular-nums text-neu-muted">
                  ≈ {formatCop(receipt.amountCop)} COP
                </dd>
              </div>
              <div>
                <dt className="text-neu-muted">Campaña</dt>
                <dd className="mt-0.5 font-semibold text-neu-ink">{shortCampaignTitle}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-neu-muted">Hash de la transacción</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  <code className="rounded-[4px] border border-neu-outline bg-neu-surface-inset px-2 py-1 font-mono text-xs text-neu-ink">
                    {shortHash}
                  </code>
                  <NeuButton
                    variant="secondary"
                    size="sm"
                    leadingIcon={<Copy className="h-3.5 w-3.5" />}
                    onClick={handleCopyHash}
                  >
                    {copyStatus === 'copied' ? 'Copiado' : 'Copiar'}
                  </NeuButton>
                  {explorerUrl ? (
                    <a
                      href={explorerUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-sm font-semibold text-neu-primary-strong hover:underline"
                    >
                      Ver en Stellar Explorer
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="text-xs text-neu-muted">
                      Stellar Explorer no disponible
                    </span>
                  )}
                </dd>
                {copyStatus === 'error' ? (
                  <p role="alert" className="mt-1 text-xs font-medium text-neu-error">
                    No se pudo copiar el hash.
                  </p>
                ) : null}
              </div>
            </dl>
          </NeuCard>
        </div>

        <NeuCard padding="lg" className="print-certificate mx-auto mt-6 max-w-3xl">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neu-outline pb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-neu-muted">
                Certificado de Donación Solidaria
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-neu-ink">
                Fundación Reciclando Sonrisas · Atlántico
              </h2>
            </div>
            <NeuBadge tone="neutral">Off-chain</NeuBadge>
          </div>

          <div className="mt-5">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-neu-muted">
              N.º de certificado
            </p>
            <p className="mt-1 font-mono text-base font-semibold text-neu-ink">
              {receipt.certificateId}
            </p>
          </div>

          <p className="mt-4 text-base leading-7 text-neu-ink">
            La Fundación Reciclando Sonrisas certifica el aporte de{' '}
            <strong>{receipt.donorAlias}</strong> a la campaña{' '}
            <strong>{shortCampaignTitle}</strong> por{' '}
            <strong className="tabular-nums">{formatUsdc(receipt.amountUsdc)}</strong> (
            <span className="tabular-nums">{formatCop(receipt.amountCop)} COP</span>), recibido el{' '}
            {formattedDate}.
          </p>

          <div className="mt-5 grid gap-3 border-t border-neu-outline pt-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-neu-muted">Monto</p>
              <p className="font-semibold tabular-nums text-neu-ink">
                {formatUsdc(receipt.amountUsdc)} · {formatCop(receipt.amountCop)} COP
              </p>
            </div>
            <div>
              <p className="text-neu-muted">Fecha de emisión</p>
              <p className="font-semibold text-neu-ink">{formattedDate}</p>
            </div>
          </div>

          <p className="mt-5 flex items-start gap-2 border-t border-neu-outline pt-4 text-xs leading-5 text-neu-muted">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Este certificado se gestiona off-chain (fuera de la cadena) y no se registra en
              blockchain. No incluye nombres, correos ni datos personales de menores.
              {receipt.wantsCertificate
                ? ' Lo marcaste para recibirlo fuera de la cadena.'
                : ' Es una vista previa lista para descargar.'}
            </span>
          </p>
        </NeuCard>

        <div className="no-print mx-auto mt-6 flex max-w-3xl flex-col items-center justify-center gap-3 sm:flex-row">
          <NeuButton
            variant="primary"
            size="lg"
            leadingIcon={<Download className="h-4 w-4" />}
            onClick={() => window.print()}
          >
            Descargar Certificado (PDF)
          </NeuButton>
          <NeuButton variant="secondary" size="lg" onClick={onOpenTransparency}>
            Ver tablero público
          </NeuButton>
          <NeuButton variant="ghost" size="lg" onClick={onBack}>
            Volver al proyecto
          </NeuButton>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-5 py-8 md:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            disabled={stage === 'processing'}
            className="inline-flex cursor-pointer items-center gap-2 rounded-[4px] border-0 bg-transparent px-1 py-1 text-sm font-semibold text-neu-muted transition-colors hover:text-neu-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver
          </button>
          {isSimulated ? <SimulationBadge isSimulated className="inline-flex" /> : null}
        </div>

        <NeuCard padding="lg">
          <p className="text-sm font-medium text-neu-muted">{shortCampaignTitle}</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink">
            Donación protegida
          </h1>

          <form className="mt-6" onSubmit={handleSubmit} noValidate>
            <div>
              <p className="text-sm font-semibold text-neu-ink">Montos rápidos</p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {QUICK_AMOUNTS_USDC.map((amount) => {
                  const isSelected = safeAmountUsdc === amount;
                  return (
                    <button
                      key={amount}
                      type="button"
                      aria-pressed={isSelected}
                      disabled={stage === 'processing'}
                      onClick={() => handleChip(amount)}
                      className={
                        isSelected
                          ? 'rounded-[4px] border border-neu-primary-strong bg-neu-hero px-2 py-2 text-sm font-semibold tabular-nums text-neu-hero-ink disabled:cursor-not-allowed disabled:opacity-60'
                          : 'rounded-[4px] border border-neu-outline bg-neu-surface px-2 py-2 text-sm font-semibold tabular-nums text-neu-ink transition-colors hover:border-neu-primary-strong hover:bg-neu-hero hover:text-neu-hero-ink disabled:cursor-not-allowed disabled:opacity-60'
                      }
                    >
                      {amount} USDC
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label htmlFor="donation-usdc" className="block text-sm font-semibold text-neu-ink">
                Monto en USDC
                <input
                  id="donation-usdc"
                  name="amountUsdc"
                  type="text"
                  inputMode="decimal"
                  placeholder="25"
                  value={usdcText}
                  onChange={(event) => handleUsdcChange(event.target.value)}
                  disabled={stage === 'processing'}
                  aria-invalid={Boolean(error) || undefined}
                  aria-describedby="donation-conversion donation-error"
                  className={FIELD_CLASS}
                />
              </label>

              <label htmlFor="donation-cop" className="block text-sm font-semibold text-neu-ink">
                Equivalente en COP
                <input
                  id="donation-cop"
                  name="amountCop"
                  type="text"
                  inputMode="numeric"
                  placeholder="100000"
                  value={copText}
                  onChange={(event) => handleCopChange(event.target.value)}
                  disabled={stage === 'processing'}
                  aria-describedby="donation-conversion"
                  className={FIELD_CLASS}
                />
              </label>
            </div>

            <p
              id="donation-conversion"
              aria-live="polite"
              className="mt-2 text-sm font-medium tabular-nums text-neu-muted"
            >
              {safeAmountUsdc > 0
                ? `${formatUsdc(safeAmountUsdc)} ≈ ${formatCop(copEquivalent)} COP`
                : 'Ingresa un monto para ver la conversión en vivo.'}
            </p>
            {error ? (
              <p id="donation-error" role="alert" className="mt-2 text-sm font-medium text-neu-error">
                {error}
              </p>
            ) : null}

            <label className="mt-5 flex cursor-pointer items-start gap-2.5 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3 text-sm">
              <input
                type="checkbox"
                checked={wantsCertificate}
                onChange={(event) => setWantsCertificate(event.target.checked)}
                disabled={stage === 'processing'}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#0F5E57]"
              />
              <span>
                <span className="font-semibold text-neu-ink">
                  Quiero mi certificado de donación
                </span>
                <span className="mt-0.5 block text-xs leading-5 text-neu-muted">
                  Se gestiona off-chain (fuera de la cadena) y no publica datos personales en
                  blockchain.
                </span>
              </span>
            </label>

            <div className="mt-4 flex items-start gap-2.5 rounded-[4px] border border-neu-outline bg-neu-surface p-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-neu-primary-strong" aria-hidden="true" />
              <p className="text-sm leading-6 text-neu-ink">
                Tu dinero queda en custodia protegida y solo se entrega al comprobar cada avance.
                Sin costos ocultos.
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
              <NeuButton
                type="button"
                variant="secondary"
                size="lg"
                onClick={onBack}
                disabled={stage === 'processing'}
                className="sm:flex-1"
              >
                Cancelar
              </NeuButton>
              <NeuButton
                type="submit"
                variant="primary"
                size="lg"
                loading={stage === 'processing'}
                leadingIcon={<Wallet className="h-4 w-4" />}
                className="sm:flex-[1.4]"
              >
                {stage === 'processing' ? 'Procesando aporte…' : 'Aportar con Wallet Varial'}
              </NeuButton>
            </div>
          </form>
        </NeuCard>
      </div>
    </div>
  );
}
