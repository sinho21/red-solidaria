import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuProgress } from '../../components';
import type { SealStatus } from '../../domain';
import { copyTextToClipboard } from '../shared/clipboard';
import { normalizeStellarTxHash } from '../shared/txHash';
import { useAppData } from '../shared/useAppData';

export function AdminOrganizationsView() {
  const app = useAppData();
  const organizations = app.organizations.items;
  const [selectedId, setSelectedId] = useState(organizations[0]?.id ?? '');
  const [sealResults, setSealResults] = useState<Record<string, SealStatus>>({});
  const [adjustmentRequests, setAdjustmentRequests] = useState<Record<string, boolean>>({});
  const [issuing, setIssuing] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const selected =
    app.organizations.findById(selectedId) ?? organizations[0] ?? null;

  const modules = useMemo(() => app.training.modules, [app.training.modules]);
  const completedModules = modules.filter((module) => module.status === 'COMPLETED').length;

  useEffect(() => {
    setFeedback(null);
    setCopied(false);
  }, [selectedId]);

  const updateSealResult = (orgId: string, result: SealStatus) => {
    setSealResults((current) => ({ ...current, [orgId]: result }));
  };

  const effectiveSeal: SealStatus | null = selected
    ? (sealResults[selected.id] ?? selected.seal)
    : null;
  const sealIssued = effectiveSeal?.state === 'ISSUED';
  const normalizedTxHash = effectiveSeal?.txHash
    ? normalizeStellarTxHash(effectiveSeal.txHash)
    : null;
  const explorerUrl = normalizedTxHash
    ? app.seal.getExplorerUrl(normalizedTxHash)
    : null;

  const handleIssueSeal = async () => {
    if (!selected || issuing) {
      return;
    }
    setIssuing(true);
    setFeedback(null);
    try {
      const result = await app.seal.issueSeal(selected.id);
      updateSealResult(selected.id, result);
      setFeedback({
        tone: 'success',
        message:
          'Sello Renova emitido en Stellar Testnet. Confirmación de privacidad: cero datos personales enviados on-chain; solo UUID técnico de la organización, hash del trámite y fecha.',
      });
    } catch {
      setFeedback({
        tone: 'error',
        message: 'No se pudo emitir el Sello Renova. Intenta de nuevo en unos segundos.',
      });
    } finally {
      setIssuing(false);
    }
  };

  const handleRequestAdjustment = () => {
    if (!selected) {
      return;
    }
    setAdjustmentRequests((current) => ({ ...current, [selected.id]: true }));
    setFeedback({
      tone: 'warning',
      message:
        'Subsanación solicitada. La organización recibirá la observación en su panel privado; Cámara de Comercio y RUT siguen off-chain.',
    });
  };

  const handleCopyHash = async () => {
    if (!normalizedTxHash) {
      return;
    }
    const ok = await copyTextToClipboard(normalizedTxHash);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-8 md:px-8 md:py-10">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
        ORGANIZACIONES · SELLO RENOVA
      </p>
      <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[32px]">
        Organizaciones y Sellos
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-neu-muted">
        Verifica el fortalecimiento completado y emite el Sello Renova en Stellar Testnet. La
        documentación legal de cada organización se consulta solo en la bóveda privada off-chain.
      </p>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <NeuCard padding="none" className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neu-outline px-5 py-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-neu-primary-strong" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-neu-ink">
                  Organizaciones registradas
                </h2>
              </div>
              <span className="text-xs text-neu-muted">
                {organizations.length} organización{organizations.length === 1 ? '' : 'es'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="neu-table w-full min-w-[760px] text-left">
                <thead>
                  <tr>
                    <th scope="col">Organización</th>
                    <th scope="col">Módulos</th>
                    <th scope="col">Cámara / RUT (off-chain)</th>
                    <th scope="col">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {organizations.map((organization) => {
                    const isSelected = organization.id === selected?.id;
                    const seal = sealResults[organization.id] ?? organization.seal;
                    const issued = seal.state === 'ISSUED';
                    const completion =
                      organization.trainingTotal > 0
                        ? (organization.trainingCompleted / organization.trainingTotal) * 100
                        : 0;
                    return (
                      <tr
                        key={organization.id}
                        className={isSelected ? 'bg-neu-surface-inset' : undefined}
                      >
                        <th scope="row" className="align-top">
                          <button
                            type="button"
                            onClick={() => setSelectedId(organization.id)}
                            aria-pressed={isSelected}
                            className="block text-left font-display text-[15px] font-semibold text-neu-ink underline-offset-2 hover:underline"
                          >
                            {organization.name}
                          </button>
                          <span className="mt-1 block whitespace-normal text-xs font-normal text-neu-muted">
                            {organization.location}
                          </span>
                          {isSelected ? (
                            <NeuBadge tone="brand" className="mt-2">
                              Seleccionada
                            </NeuBadge>
                          ) : null}
                        </th>
                        <td className="align-top">
                          <span className="block font-semibold tabular-nums text-neu-ink">
                            {organization.trainingCompleted}/{organization.trainingTotal}
                          </span>
                          <NeuProgress
                            value={organization.trainingCompleted}
                            max={organization.trainingTotal}
                            size="sm"
                            className="mt-2 min-w-[120px]"
                          />
                          <span className="mt-1 block text-xs text-neu-muted">
                            {Math.round(completion)}% completado
                          </span>
                        </td>
                        <td className="align-top">
                          <NeuBadge tone="locked">Off-chain ✓</NeuBadge>
                          <span className="mt-1 block max-w-[210px] whitespace-normal text-xs text-neu-muted">
                            Cámara de Comercio y RUT en bóveda privada, fuera de Stellar
                          </span>
                        </td>
                        <td className="align-top">
                          {issued ? (
                            <NeuBadge tone="success" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                              Sello emitido
                            </NeuBadge>
                          ) : (
                            <NeuBadge tone="warning" icon={<Clock className="h-3.5 w-3.5" />}>
                              Sello pendiente
                            </NeuBadge>
                          )}
                          <span className="mt-1 block text-xs text-neu-muted">
                            {organization.activeCampaigns} campaña activa
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </NeuCard>

          <NeuCard padding="md" className="mt-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-neu-outline bg-neu-surface-inset text-neu-primary-strong">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-neu-ink">
                  Privacidad de documentos legales
                </h2>
                <p className="mt-1 text-sm leading-6 text-neu-muted">
                  Cámara de Comercio, RUT, NIT y certificados de existencia permanecen en la
                  bóveda privada off-chain. Ninguno de estos documentos se escribe en Stellar.
                </p>
              </div>
            </div>
          </NeuCard>
        </div>

        <aside aria-label="Organización seleccionada" className="lg:sticky lg:top-6 lg:self-start">
          <NeuCard padding="md">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-neu-muted">
              Organización seleccionada
            </p>
            {selected ? (
              <>
                <h2 className="mt-1 font-display text-xl font-bold text-neu-ink">
                  {selected.name}
                </h2>
                <p className="mt-0.5 text-sm text-neu-muted">{selected.location}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {sealIssued ? (
                    <NeuBadge tone="success" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                      Sello Renova emitido
                    </NeuBadge>
                  ) : (
                    <NeuBadge tone="warning" icon={<Clock className="h-3.5 w-3.5" />}>
                      Sello por emitir
                    </NeuBadge>
                  )}
                  <NeuBadge tone="locked">Cámara / RUT off-chain</NeuBadge>
                </div>

                <div className="mt-4 border-t border-neu-outline pt-4">
                  <h3 className="text-sm font-semibold text-neu-ink">Checklist de requisitos</h3>
                  <ul className="mt-3 space-y-2.5">
                    {modules.map((module) => {
                      const done = module.status === 'COMPLETED';
                      return (
                        <li key={module.id} className="flex items-start gap-2 text-sm">
                          {done ? (
                            <CheckCircle2
                              className="mt-0.5 h-4 w-4 shrink-0 text-neu-success-ink"
                              aria-hidden="true"
                            />
                          ) : (
                            <Clock
                              className="mt-0.5 h-4 w-4 shrink-0 text-neu-warning-ink"
                              aria-hidden="true"
                            />
                          )}
                          <span className={done ? 'text-neu-ink' : 'text-neu-muted'}>
                            {module.title}{' '}
                            <span className="text-xs text-neu-muted">
                              ({done ? 'completado' : 'pendiente'})
                            </span>
                          </span>
                        </li>
                      );
                    })}
                    <li className="flex items-start gap-2 text-sm">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-neu-success-ink"
                        aria-hidden="true"
                      />
                      <span className="text-neu-ink">
                        Cámara de Comercio y RUT verificados{' '}
                        <span className="text-xs text-neu-muted">(off-chain)</span>
                      </span>
                    </li>
                  </ul>
                  {completedModules < modules.length ? (
                    <p className="mt-2 text-xs leading-5 text-neu-warning-ink">
                      Faltan módulos por completar ({completedModules}/{modules.length}). Puedes
                      emitir el sello igualmente o solicitar subsanación.
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3">
                  <p className="flex items-start gap-2 text-xs leading-5 text-neu-muted">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-neu-warning-ink"
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="font-semibold text-neu-ink">Cero PII on-chain:</strong>{' '}
                      nombres, NIT, documentos, correos o fotos nunca se envían a Stellar. Solo se
                      registra un UUID técnico, el hash del trámite y la fecha.
                    </span>
                  </p>
                </div>

                {normalizedTxHash && sealIssued ? (
                  <div className="mt-4 rounded-[4px] border border-neu-outline bg-neu-surface p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-neu-muted">
                        Hash Stellar (sin 0x)
                      </p>
                      <NeuButton
                        variant="secondary"
                        size="sm"
                        disabled={!normalizedTxHash}
                        leadingIcon={
                          copied ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => {
                          void handleCopyHash();
                        }}
                      >
                        {copied ? 'Copiado' : 'Copiar'}
                      </NeuButton>
                    </div>
                    <p className="mt-1 break-all font-mono text-[11px] leading-5 text-neu-ink">
                      {normalizedTxHash}
                    </p>
                    {explorerUrl ? (
                      <a
                        href={explorerUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-neu-primary-strong hover:underline"
                      >
                        Explorer ↗
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-4 flex flex-col gap-2">
                  <NeuButton
                    variant="primary"
                    fullWidth
                    loading={issuing}
                    leadingIcon={<ShieldCheck className="h-4 w-4" />}
                    onClick={() => {
                      void handleIssueSeal();
                    }}
                  >
                    Emitir Sello Renova en Stellar
                  </NeuButton>
                  <NeuButton
                    variant="secondary"
                    fullWidth
                    disabled={Boolean(adjustmentRequests[selected.id])}
                    leadingIcon={<AlertTriangle className="h-4 w-4" />}
                    onClick={handleRequestAdjustment}
                  >
                    {adjustmentRequests[selected.id]
                      ? 'Subsanación solicitada'
                      : 'Solicitar subsanación'}
                  </NeuButton>
                </div>

                {feedback ? (
                  <div
                    role={feedback.tone === 'error' ? 'alert' : 'status'}
                    className={
                      feedback.tone === 'success'
                        ? 'mt-4 rounded-[4px] border border-neu-success-ink bg-neu-success-soft p-3 text-xs leading-5 text-neu-success-ink'
                        : feedback.tone === 'warning'
                          ? 'mt-4 rounded-[4px] border border-neu-warning-ink bg-neu-warning-soft p-3 text-xs leading-5 text-neu-warning-ink'
                          : 'mt-4 rounded-[4px] border border-neu-error-ink bg-neu-error-soft p-3 text-xs leading-5 text-neu-error-ink'
                    }
                  >
                    {feedback.message}
                  </div>
                ) : null}
              </>
            ) : (
              <p className="mt-2 text-sm text-neu-muted">
                No hay organizaciones registradas para revisar.
              </p>
            )}
          </NeuCard>
        </aside>
      </div>
    </div>
  );
}
