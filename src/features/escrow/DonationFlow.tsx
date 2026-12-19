import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Download, Lock, ShieldCheck, Wallet, X } from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard } from '../../components';
import {
  formatCop,
  formatUsdc,
  roundUsdc,
  usdcToCop,
  type Campaign,
  type Donation,
} from '../../domain';

export interface DonationFlowProps {
  campaign: Campaign;
  onDonate: (amountUsdc: number) => Donation;
  onClose: () => void;
  onGoHome: () => void;
}

type DonationStage = 'form' | 'processing' | 'success';

const PROCESSING_DELAY_MS = 700;

export function DonationFlow({ campaign, onDonate, onClose, onGoHome }: DonationFlowProps) {
  const [amountText, setAmountText] = useState('25');
  const [stage, setStage] = useState<DonationStage>('form');
  const [receipt, setReceipt] = useState<Donation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const processingTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (processingTimer.current !== null) {
        window.clearTimeout(processingTimer.current);
      }
    };
  }, []);

  const parsedAmount = Number(amountText.replace(',', '.'));
  const safeAmountUsdc = Number.isFinite(parsedAmount) && parsedAmount > 0 ? roundUsdc(parsedAmount) : 0;
  const copEquivalent = usdcToCop(safeAmountUsdc);

  const handleAmountChange = (nextValue: string) => {
    setAmountText(nextValue);
    if (error) {
      setError(null);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (safeAmountUsdc <= 0) {
      setError('Ingresa un monto mayor a 0 USDC.');
      return;
    }

    setError(null);
    setStage('processing');

    processingTimer.current = window.setTimeout(() => {
      processingTimer.current = null;
      try {
        const donation = onDonate(safeAmountUsdc);
        setReceipt(donation);
        setStage('success');
      } catch {
        setStage('form');
        setError('No pudimos registrar tu aporte. Intenta de nuevo.');
      }
    }, PROCESSING_DELAY_MS);
  };

  if (stage === 'success' && receipt) {
    const formattedDate = new Intl.DateTimeFormat('es-CO', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(receipt.createdAt));

    return (
      <div className="mx-auto w-full max-w-[1040px] px-6 py-10 md:py-14 print:max-w-none print:p-0">
        <NeuCard padding="lg" className="print-certificate mx-auto max-w-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <NeuBadge tone="brand" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
              Certificado de donación
            </NeuBadge>
            <span className="text-xs font-medium text-neu-muted">
              N.º {receipt.certificateId}
            </span>
          </div>

          <p className="mt-6 text-sm font-medium text-neu-muted">
            Fundación Reciclando Sonrisas · Programa Renova
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink">
            ¡Gracias por tu aporte!
          </h1>
          <p className="mt-2 text-neu-muted">
            Tu apoyo hace posible {campaign.title} y sus próximos avances.
          </p>

          <div className="mt-6 rounded-2xl bg-neu-surface-inset p-5 shadow-[var(--shadow-neu-inset)]">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-neu-muted">
              Aporte recibido
            </p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
              <p className="font-display text-3xl font-bold tabular-nums text-neu-ink">
                {formatUsdc(receipt.amountUsdc)}
              </p>
              <p className="text-sm font-medium tabular-nums text-neu-muted">
                ≈ {formatCop(receipt.amountCop)} COP
              </p>
            </div>
          </div>

          <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-neu-muted">Campaña</dt>
              <dd className="mt-0.5 font-semibold text-neu-ink">{campaign.title}</dd>
            </div>
            <div>
              <dt className="text-neu-muted">Donante</dt>
              <dd className="mt-0.5 font-semibold text-neu-ink">
                {receipt.donorAlias ?? 'Amigo de Renova'}
              </dd>
            </div>
            <div>
              <dt className="text-neu-muted">Fecha</dt>
              <dd className="mt-0.5 font-semibold text-neu-ink">{formattedDate}</dd>
            </div>
            <div>
              <dt className="text-neu-muted">Estado</dt>
              <dd className="mt-0.5 font-semibold text-neu-primary-strong">
                Protegido hasta aprobar cada avance
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex items-start gap-2 border-t border-neu-outline/70 pt-4 text-xs text-neu-muted">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p>
              Certificado emitido por la Fundación Reciclando Sonrisas. Sin datos personales en
              blockchain.
            </p>
          </div>
        </NeuCard>

        <div className="no-print mx-auto mt-6 flex max-w-2xl flex-col items-center justify-center gap-3 sm:flex-row">
          <NeuButton
            variant="primary"
            size="lg"
            leadingIcon={<Download className="h-5 w-5" />}
            onClick={() => window.print()}
          >
            Descargar certificado (PDF)
          </NeuButton>
          <NeuButton variant="secondary" size="lg" onClick={onGoHome}>
            Volver al inicio
          </NeuButton>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-10 md:py-14">
      <NeuCard padding="lg" className="relative mx-auto max-w-xl">
        <button
          type="button"
          onClick={onClose}
          disabled={stage === 'processing'}
          aria-label="Volver al detalle de la campaña"
          className="absolute right-5 top-5 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[color:var(--neu-border-subtle)] bg-neu-surface text-neu-ink shadow-[var(--shadow-neu-raised-sm)] transition-transform hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <p className="pr-12 text-sm font-medium text-neu-muted">{campaign.title}</p>
        <h1 className="mt-1 pr-12 font-display text-2xl font-bold tracking-tight text-neu-ink md:text-3xl">
          Donación protegida
        </h1>

        <form className="mt-6" onSubmit={handleSubmit} noValidate>
          <label htmlFor="donation-amount" className="text-sm font-semibold text-neu-ink">
            Monto de tu aporte (USDC)
          </label>
          <NeuCard
            variant="inset"
            className="mt-2 flex items-center justify-between gap-4 px-5 py-4"
          >
            <input
              id="donation-amount"
              name="amountUsdc"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.5"
              placeholder="25"
              value={amountText}
              onChange={(event) => handleAmountChange(event.target.value)}
              disabled={stage === 'processing'}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={
                error ? 'donation-cop-equivalent donation-error' : 'donation-cop-equivalent'
              }
              className="neu-amount-input w-full font-display text-4xl font-bold tabular-nums tracking-tight"
            />
            <span className="text-lg font-medium text-neu-muted">USDC</span>
          </NeuCard>

          <p
            id="donation-cop-equivalent"
            className="mt-2 text-sm font-medium tabular-nums text-neu-muted"
            aria-live="polite"
          >
            ≈{formatCop(copEquivalent)} COP
          </p>
          {error ? (
            <p id="donation-error" role="alert" className="mt-2 text-sm font-medium text-neu-error">
              {error}
            </p>
          ) : null}

          <NeuCard variant="inset" padding="md" className="mt-5 flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-neu-primary-strong" aria-hidden="true" />
            <p className="text-sm leading-5 text-neu-ink">
              Tu dinero queda protegido y solo se entrega al aprobar cada avance.
            </p>
          </NeuCard>

          <NeuButton
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={stage === 'processing'}
            leadingIcon={<Wallet className="h-4 w-4" />}
            className="mt-6"
          >
            {stage === 'processing' ? 'Procesando aporte…' : 'Aportar con Wallet Varial'}
          </NeuButton>
        </form>
      </NeuCard>
    </div>
  );
}
