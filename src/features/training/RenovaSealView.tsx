import { useState } from 'react';
import {
  Check,
  CircleCheck,
  Clock,
  Copy,
  Download,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard } from '../../components';
import { copyTextToClipboard } from '../shared/clipboard';
import { getStellarTestnetTxUrl } from '../shared/explorer';
import { normalizeStellarTxHash } from '../shared/txHash';
import { useAppData } from '../shared/useAppData';

export interface RenovaSealViewProps {
  onOpenCampaign: () => void;
}

export function RenovaSealView({ onOpenCampaign }: RenovaSealViewProps) {
  const app = useAppData();
  const [copiedHash, setCopiedHash] = useState(false);

  const organizationName = app.campaigns.activeCampaign.organizationName;
  const completedCount = app.training.completedCount;
  const totalCount = app.training.totalCount;
  const trainingComplete = totalCount > 0 && completedCount === totalCount;

  const rawSealHash = app.seal.txHash ?? '';
  const normalizedSealHash = rawSealHash ? normalizeStellarTxHash(rawSealHash) : '';
  const sealExplorerUrl = normalizedSealHash
    ? app.seal.getExplorerUrl(normalizedSealHash) ?? getStellarTestnetTxUrl(normalizedSealHash)
    : null;
  const isIssued = app.seal.state === 'ISSUED';

  const statusLabel = isIssued ? 'Verificado ✓' : 'En formación — faltan 1/3';
  const anonymousId =
    isIssued && normalizedSealHash
      ? `RS-${normalizedSealHash.slice(0, 12).toUpperCase()}`
      : 'Pendiente de emisión';

  const handleCopyHash = async () => {
    if (!normalizedSealHash) return;
    const copied = await copyTextToClipboard(normalizedSealHash);
    if (copied) {
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] px-5 py-8 md:px-8 md:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
            SELLO RENOVA · CREDENCIAL VERIFICABLE
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[34px]">
            Sello Renova
          </h1>
          <p className="mt-1 text-xs text-neu-muted">{organizationName}</p>
        </div>

        <NeuBadge
          tone={isIssued ? 'success' : 'warning'}
          icon={
            isIssued ? (
              <CircleCheck className="h-3.5 w-3.5" />
            ) : (
              <Clock className="h-3.5 w-3.5" />
            )
          }
        >
          {statusLabel}
        </NeuBadge>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <NeuCard padding="md" className="md:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-neu-muted">
                CREDENCIAL EMITIDA
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-neu-ink">
                Sello Renova
              </h2>
            </div>
            <ShieldCheck className="h-8 w-8 shrink-0 text-neu-primary-strong" aria-hidden="true" />
          </div>

          <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-hero p-4 text-sm leading-6 text-neu-hero-ink">
            Credencial anónima registrada en Stellar Testnet. Cero datos personales en blockchain.
          </div>

          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                Estado
              </dt>
              <dd className="mt-1 text-sm font-semibold text-neu-ink">{statusLabel}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                Emisor
              </dt>
              <dd className="mt-1 text-sm font-semibold text-neu-ink">
                Fundación Reciclando Sonrisas
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                ID anónimo
              </dt>
              <dd className="mt-1 truncate font-mono text-sm text-neu-ink" title={anonymousId}>
                {anonymousId}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                Red
              </dt>
              <dd className="mt-1 text-sm font-semibold text-neu-ink">Stellar Testnet</dd>
            </div>
          </dl>

          <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                  Hash de transacción
                </p>
                <p
                  className="mt-1 break-all font-mono text-sm text-neu-ink"
                  title={normalizedSealHash}
                >
                  {isIssued && normalizedSealHash ? normalizedSealHash : 'Sello pendiente'}
                </p>
              </div>
              <NeuButton
                variant="secondary"
                size="sm"
                disabled={!normalizedSealHash}
                leadingIcon={
                  copiedHash ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />
                }
                onClick={() => {
                  void handleCopyHash();
                }}
              >
                {copiedHash ? 'Copiado' : 'Copiar hash'}
              </NeuButton>
            </div>
          </div>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {sealExplorerUrl ? (
              <a
                href={sealExplorerUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="neu-button neu-button--secondary neu-button--full"
              >
                Ver en Stellar Explorer ↗
              </a>
            ) : (
              <NeuButton variant="secondary" fullWidth disabled>
                Ver en Stellar Explorer ↗
              </NeuButton>
            )}

            <NeuButton
              variant="secondary"
              fullWidth
              leadingIcon={<Download className="h-4 w-4" />}
              onClick={() => window.print()}
            >
              Descargar constancia
            </NeuButton>

            <div className="sm:col-span-2">
              <NeuButton variant="primary" fullWidth onClick={onOpenCampaign}>
                + Crear campaña
              </NeuButton>
            </div>
          </div>
        </NeuCard>

        <NeuCard padding="md" className="h-fit md:p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-neu-muted">
            REQUISITOS CUMPLIDOS
          </p>
          <h2 className="mt-1 font-display text-xl font-bold text-neu-ink">
            Checklist del Sello
          </h2>

          <ul className="mt-4 grid gap-2.5 text-sm leading-5 text-neu-ink">
            <li className="flex items-start gap-2">
              {trainingComplete ? (
                <CircleCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-neu-primary-strong"
                  aria-hidden="true"
                />
              ) : (
                <Clock
                  className="mt-0.5 h-4 w-4 shrink-0 text-neu-muted"
                  aria-hidden="true"
                />
              )}
              <span>
                {completedCount}/{totalCount} módulos obligatorios completados
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CircleCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-neu-primary-strong"
                aria-hidden="true"
              />
              <span>Documentos off-chain validados en espacio privado</span>
            </li>
          </ul>

          <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3">
            <p className="flex items-start gap-2 text-xs leading-5 text-neu-muted">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Aviso de privacidad: cero datos personales en blockchain. Solo guardamos huellas
              técnicas SHA-256 y montos; los documentos quedan protegidos con acceso privado.
            </p>
          </div>
        </NeuCard>
      </div>
    </div>
  );
}
