import { ArrowRight, CircleCheck, Heart, Leaf, Lock, ShieldCheck } from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuProgress, NeuStatCard } from '../../components';
import { formatCop, formatUsdc, type Campaign, type TransparencySummary } from '../../domain';

export interface HomeViewProps {
  campaign: Campaign;
  summary: TransparencySummary;
  onOpenCampaign: () => void;
  onDonate: () => void;
  onOpenTransparency: () => void;
  onRequestOrganizationAccess: () => void;
}

function usdcNumber(amount: number): string {
  return formatUsdc(amount).replace(/\s*USDC$/i, '');
}

function HeroIllustration() {
  return (
    <svg
      viewBox="0 0 320 240"
      role="img"
      aria-labelledby="hero-illustration-title"
      className="h-auto w-full max-w-[340px]"
    >
      <title id="hero-illustration-title">
        Proyectos sociales y economía circular verificable
      </title>
      <rect x="8" y="8" width="304" height="224" rx="6" fill="#FAFBF9" stroke="#0B3D2E" strokeWidth="1.5" />
      <circle cx="252" cy="62" r="34" fill="#BFEAD7" stroke="#0B3D2E" strokeWidth="1.5" />
      <path
        d="M125 132c0-26 16-45 35-45s35 19 35 45v50h-70v-50Z"
        fill="#0F5E57"
        stroke="#0B3D2E"
        strokeWidth="1.5"
      />
      <ellipse cx="160" cy="132" rx="35" ry="13" fill="#FEF3C7" stroke="#0B3D2E" strokeWidth="1.5" />
      <path d="M125 155h70M125 172h70" stroke="#FAFBF9" strokeWidth="2" opacity="0.65" />
      <path
        d="M78 164c14-3 23 4 34 4M242 164c-14-3-23 4-34 4"
        fill="none"
        stroke="#0F5E57"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M42 194c18-48 44-70 78-82-8 30-30 58-78 82Zm22-20c27-8 47-22 61-43"
        fill="#D1FAE5"
        stroke="#0B3D2E"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M196 96c17-6 30-1 43 9M202 78c15-5 26-1 36 7"
        fill="none"
        stroke="#0F5E57"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="94" cy="92" r="7" fill="#F59E0B" stroke="#0B3D2E" strokeWidth="1.5" />
      <circle cx="224" cy="136" r="5" fill="#BFEAD7" stroke="#0B3D2E" strokeWidth="1.5" />
      <path d="M40 46h44M40 58h28" stroke="#0B3D2E" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function HomeView({
  campaign,
  summary,
  onOpenCampaign,
  onDonate,
  onOpenTransparency,
  onRequestOrganizationAccess,
}: HomeViewProps) {
  const hasCampaign = Boolean(campaign.id);
  const sealIssued = campaign.seal.state === 'ISSUED';
  const percentRaised =
    campaign.goalCop > 0 ? Math.round((campaign.raisedCop / campaign.goalCop) * 100) : 0;
  const shortTitle = campaign.title.split(' — ')[0] || campaign.title;
  const campaignSubtitle = [campaign.location, campaign.organizationName]
    .filter(Boolean)
    .join(' · ');

  const scrollToFeatured = () => {
    if (typeof document === 'undefined') {
      return;
    }
    document
      .getElementById('campaign-featured')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-8 md:py-12">
      <section className="overflow-hidden rounded-[6px] border border-[#0B3D2E] bg-[#BFEAD7] text-[#062F26]">
        <div className="grid items-stretch md:grid-cols-[1.15fr_0.85fr]">
          <div className="flex flex-col justify-center gap-5 p-7 md:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0B3D2E]/80">
              Programa Renova · Fundación Reciclando Sonrisas
            </p>
            <h1 className="max-w-2xl font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-[#062F26] md:text-5xl">
              De la capacitación al financiamiento verificable
            </h1>
            <p className="max-w-xl text-base leading-7 text-[#062F26]/90">
              Apoya proyectos sociales con seguimiento claro: cada aporte se libera cuando se
              comprueba cada avance.
            </p>
            <div className="flex flex-wrap gap-3">
              <NeuButton
                variant="primary"
                size="lg"
                trailingIcon={<ArrowRight className="h-4 w-4" />}
                onClick={scrollToFeatured}
              >
                Explorar proyectos
              </NeuButton>
              <NeuButton
                variant="secondary"
                size="lg"
                onClick={onRequestOrganizationAccess}
              >
                Postular organización
              </NeuButton>
            </div>
          </div>
          <div className="flex items-center justify-center border-t border-[#0B3D2E] bg-[#FAFBF9] p-6 md:border-l md:border-t-0">
            <HeroIllustration />
          </div>
        </div>
      </section>

      <section id="campaign-featured" className="mt-8 scroll-mt-24">
        {hasCampaign ? (
          <NeuCard padding="lg">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-neu-muted">
                  Proyecto destacado
                </p>
                <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink">
                  {shortTitle}
                </h2>
                {campaignSubtitle ? (
                  <p className="mt-1 text-sm text-neu-muted">{campaignSubtitle}</p>
                ) : null}
              </div>
              {sealIssued ? (
                <NeuBadge tone="success" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                  Sello Renova Verificado ✓
                </NeuBadge>
              ) : (
                <NeuBadge tone="warning">
                  {campaign.seal.state === 'PENDING' ? 'Sello en verificación' : 'Sello pendiente'}
                </NeuBadge>
              )}
            </div>

            <div className="mt-7 flex flex-wrap items-end justify-between gap-3">
              <p className="font-display text-3xl font-bold tabular-nums tracking-tight text-neu-ink md:text-4xl">
                {formatCop(campaign.raisedCop)} COP{' '}
                <span className="font-sans text-base font-medium text-neu-muted">recaudados</span>
              </p>
              <p className="text-sm font-medium tabular-nums text-neu-muted">
                Meta {formatCop(campaign.goalCop)} COP ({formatUsdc(campaign.goalUsdc)})
              </p>
            </div>

            <NeuProgress
              value={campaign.raisedCop}
              max={campaign.goalCop}
              label={`${percentRaised}% recaudado`}
              valueLabel={`${usdcNumber(campaign.raisedUsdc)} / ${formatUsdc(campaign.goalUsdc)}`}
              className="mt-3"
            />

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <NeuButton
                variant="primary"
                size="lg"
                leadingIcon={<Heart className="h-4 w-4" />}
                onClick={onDonate}
              >
                Donar ahora
              </NeuButton>
              <NeuButton variant="secondary" size="lg" onClick={onOpenCampaign}>
                Ver hitos de pago
              </NeuButton>
            </div>
          </NeuCard>
        ) : (
          <NeuCard padding="lg">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-neu-muted">
              Proyectos publicados
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-neu-ink">
              Aún no hay campañas activas publicadas
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-neu-muted">
              Cuando una organización del Programa Renova publique su campaña con hitos
              verificables aparecerá aquí.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <NeuButton variant="primary" size="lg" onClick={onRequestOrganizationAccess}>
                Postular organización
              </NeuButton>
              <NeuButton variant="secondary" size="lg" onClick={onOpenTransparency}>
                Ver tablero público
              </NeuButton>
            </div>
          </NeuCard>
        )}
      </section>

      <section aria-label="Resumen de transparencia" className="mt-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <NeuStatCard
            icon={<Lock className="h-4 w-4" />}
            label="En custodia protegida"
            value={formatCop(summary.totalInCustodyCop)}
            hint="Se libera al comprobar cada hito"
          />
          <NeuStatCard
            icon={<CircleCheck className="h-4 w-4" />}
            label="Hitos liberados"
            value={summary.releasedMilestones}
          />
          <NeuStatCard
            icon={<Leaf className="h-4 w-4" />}
            label="Proyectos activos"
            value={summary.activeCampaigns}
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-neu-outline pt-4">
          <p className="text-sm text-neu-muted">
            Consulta cada movimiento y comprobante en el tablero público.
          </p>
          <button
            type="button"
            onClick={onOpenTransparency}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border-0 bg-transparent px-1 py-1 text-sm font-semibold text-neu-primary-strong transition-colors hover:underline"
          >
            Ver tablero público de transparencia →
          </button>
        </div>
      </section>
    </div>
  );
}
