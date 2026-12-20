import {
  Award,
  CircleCheck,
  ClipboardList,
  FileCheck2,
  FolderKanban,
  Lock,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { NeuBadge, NeuButton, NeuCard, NeuStatCard } from '../../components';
import { formatCop, formatUsdc } from '../../domain';
import { useAppData } from '../shared/useAppData';

export interface AdminDashboardViewProps {
  onOpenEvidence: () => void;
  onOpenOrganizations: () => void;
  onOpenDonors: () => void;
}

type QueueTone = 'success' | 'warning' | 'locked' | 'neutral' | 'brand';

interface QueueRow {
  id: string;
  typeLabel: string;
  organization: string;
  context: string;
  detail: string;
  statusLabel: string;
  statusTone: QueueTone;
  actionLabel: string;
  onAction: () => void;
}

export function AdminDashboardView({
  onOpenEvidence,
  onOpenOrganizations,
  onOpenDonors,
}: AdminDashboardViewProps) {
  const app = useAppData();
  const campaign = app.campaigns.activeCampaign;
  const summary = app.transparency.summary;
  const organization = app.organizations.items[0];

  const inReviewMilestone = campaign.milestones.find(
    (milestone) => milestone.status === 'IN_REVIEW',
  );
  const evidenceCount = campaign.milestones.filter(
    (milestone) => milestone.status === 'IN_REVIEW',
  ).length;
  const pendingSealsCount = app.organizations.items.filter(
    (item) => item.trainingCompleted >= item.trainingTotal && item.seal.state !== 'ISSUED',
  ).length;
  const activeEscrowsCount = app.campaigns.items.filter(
    (item) => item.status === 'ACTIVE',
  ).length;
  const pendingDonation =
    app.donationsAdmin.items.find((item) => item.kycStatus === 'PENDING') ??
    app.donationsAdmin.items.find((item) => item.certificateStatus === 'PENDING');
  const modulesDone = organization?.trainingCompleted ?? app.training.completedCount;
  const modulesTotal = organization?.trainingTotal ?? app.training.totalCount;
  const sealIssued = (organization?.seal.state ?? app.seal.state) === 'ISSUED';
  const evidence = app.evidence.current;

  const queueRows: QueueRow[] = [
    {
      id: 'evidence-h2',
      typeLabel: 'Evidencia',
      organization: organization?.name ?? campaign.organizationName,
      context: campaign.title,
      detail: inReviewMilestone
        ? `Hito ${inReviewMilestone.order}: ${evidence.fileName} · SHA-256 en bóveda privada`
        : 'Sin evidencias pendientes en la cola',
      statusLabel: inReviewMilestone ? 'En revisión' : 'Al día',
      statusTone: inReviewMilestone ? 'warning' : 'success',
      actionLabel: 'Revisar evidencia →',
      onAction: onOpenEvidence,
    },
    {
      id: 'seal-organization',
      typeLabel: 'Sello Renova',
      organization: organization?.name ?? campaign.organizationName,
      context: `${modulesDone}/${modulesTotal} módulos · Cámara/RUT off-chain`,
      detail: 'Verificación de requisitos y emisión del Sello Renova en Stellar Testnet',
      statusLabel: sealIssued ? 'Emitido' : 'Por emitir',
      statusTone: sealIssued ? 'success' : 'warning',
      actionLabel: 'Emitir Sello →',
      onAction: onOpenOrganizations,
    },
    {
      id: 'donors-kyc',
      typeLabel: 'Donantes / KYC',
      organization: 'Bóveda privada de donantes',
      context: `${app.donationsAdmin.items.length} aportes registrados`,
      detail: pendingDonation
        ? `Certificado pendiente · ${pendingDonation.donorAlias} (dato privado off-chain)`
        : 'KYC/AML y certificados al día en la bóveda privada off-chain',
      statusLabel: pendingDonation ? 'Pendiente' : 'Al día',
      statusTone: pendingDonation ? 'warning' : 'success',
      actionLabel: 'Gestionar →',
      onAction: onOpenDonors,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1180px] px-5 py-8 md:px-8 md:py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-neu-muted">
            ADMINISTRACIÓN · FUNDACIÓN
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-neu-ink md:text-[32px]">
            Cola priorizada de decisiones
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-neu-muted">
            Revisa evidencias, emite sellos y gestiona donantes desde un solo lugar. Los documentos
            y datos personales permanecen en la bóveda privada off-chain.
          </p>
        </div>
        <NeuBadge
          tone="locked"
          icon={<ShieldCheck className="h-3.5 w-3.5" />}
        >
          Datos privados off-chain
        </NeuBadge>
      </div>

      <section aria-label="Indicadores globales" className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <NeuStatCard
          icon={<FileCheck2 className="h-4 w-4" />}
          label="Evidencias por revisar"
          value={evidenceCount}
          hint={`${app.evidence.items.length} archivo privado en bóveda`}
        />
        <NeuStatCard
          icon={<Award className="h-4 w-4" />}
          label="Sellos Renova por emitir"
          value={pendingSealsCount}
          hint={sealIssued ? 'Sello vigente en Stellar' : 'Capacitación completa pendiente'}
        />
        <NeuStatCard
          icon={<FolderKanban className="h-4 w-4" />}
          label="Escrows activos"
          value={activeEscrowsCount}
          hint="Contratos Trustless Work en Testnet"
        />
        <NeuStatCard
          icon={<Lock className="h-4 w-4" />}
          label="Total en custodia"
          value={formatCop(app.escrowAudit.totals.inCustodyCop)}
          hint={`${formatUsdc(app.escrowAudit.totals.inCustodyUsdc)} · tasa fija ${formatCop(app.usdcToCopRate)}`}
        />
      </section>

      {renderContextStrip(
        activeEscrowsCount,
        summary.percentRaised,
        formatCop(app.usdcToCopRate),
      )}

      <NeuCard padding="none" className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neu-outline px-5 py-4">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-neu-primary-strong" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-neu-ink">
              Cola priorizada de decisiones
            </h2>
          </div>
          <span className="text-xs text-neu-muted">
            {queueRows.length} decisiones pendientes de seguimiento
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="neu-table w-full min-w-[880px] text-left">
            <thead>
              <tr>
                <th scope="col">Tipo</th>
                <th scope="col">Organización / Campaña</th>
                <th scope="col">Detalle</th>
                <th scope="col">Estado</th>
                <th scope="col" className="text-right">
                  Acción
                </th>
              </tr>
            </thead>
            <tbody>
              {queueRows.map((row) => (
                <tr key={row.id}>
                  <td className="align-top">
                    <NeuBadge tone="neutral">{row.typeLabel}</NeuBadge>
                  </td>
                  <th scope="row" className="align-top">
                    <span className="block whitespace-normal">{row.organization}</span>
                    <span className="mt-1 block whitespace-normal text-xs font-normal text-neu-muted">
                      {row.context}
                    </span>
                  </th>
                  <td className="align-top text-neu-muted">
                    <span className="block max-w-md whitespace-normal">{row.detail}</span>
                  </td>
                  <td className="align-top">
                    <NeuBadge tone={row.statusTone}>{row.statusLabel}</NeuBadge>
                  </td>
                  <td className="align-top text-right">
                    <NeuButton
                      variant={row.id === 'evidence-h2' ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={row.onAction}
                    >
                      {row.actionLabel}
                    </NeuButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </NeuCard>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 text-xs leading-5 text-neu-muted">
          <CircleCheck className="h-4 w-4 shrink-0 text-neu-success-ink" aria-hidden="true" />
          En Stellar solo viajan UUID técnicos, hashes SHA-256 y montos. Nunca nombres, correos,
          NIT ni facturas.
        </p>
        <NeuButton
          variant="ghost"
          size="sm"
          leadingIcon={<Users className="h-3.5 w-3.5" />}
          onClick={onOpenDonors}
        >
          Ver donantes y KYC
        </NeuButton>
      </div>
    </div>
  );
}

function renderContextStrip(activeEscrows: number, percentRaised: number, rateLabel: string) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[4px] border border-neu-outline bg-neu-surface px-4 py-3 text-xs text-neu-muted">
      <span className="font-semibold text-neu-ink">Campaña activa:</span>
      <span>{activeEscrows} escrow en curso</span>
      <span>{percentRaised}% de la meta recaudada</span>
      <span>Tasa fija: 1 USDC = {rateLabel} COP</span>
    </div>
  );
}
