import type { ReactNode } from 'react';
import {
  Award,
  BookOpen,
  ChartColumn,
  CircleCheck,
  ExternalLink,
  FileCheck2,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '../cn';
import { NeuBadge } from '../NeuBadge';

export type OrgSection =
  | 'resumen'
  | 'fortalecimiento'
  | 'sello'
  | 'campanas'
  | 'evidencias'
  | 'financiero';

export interface OrgShellProps {
  children: ReactNode;
  activeSection?: OrgSection;
  onNavigate?: (section: OrgSection) => void;
  onPublicView?: () => void;
  onLogout?: () => void;
  organizationName?: string;
  sealIssued?: boolean;
  className?: string;
}

const ORG_NAV: Array<{ id: OrgSection; label: string; icon: LucideIcon }> = [
  { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
  { id: 'fortalecimiento', label: 'Fortalecimiento', icon: BookOpen },
  { id: 'sello', label: 'Sello Renova', icon: Award },
  { id: 'campanas', label: 'Mis campañas', icon: FolderKanban },
  { id: 'evidencias', label: 'Evidencias', icon: FileCheck2 },
  { id: 'financiero', label: 'Tablero financiero', icon: ChartColumn },
];

/** Light-sidebar shell for organizations. Never includes foundation actions. */
export function OrgShell({
  children,
  activeSection = 'resumen',
  onNavigate,
  onPublicView,
  onLogout,
  organizationName = 'Colectivo Tambores y sonido',
  sealIssued = true,
  className,
}: OrgShellProps) {
  return (
    <div className={cn('flex min-h-screen flex-col bg-neu-bg text-neu-ink md:flex-row', className)}>
      <aside className="w-full border-b border-[#0B3D2E] bg-[#FFFFFF] text-[#0B3D2E] md:flex md:w-[264px] md:shrink-0 md:flex-col md:border-b-0 md:border-r">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0B3D2E] px-4 py-4">
          <div className="min-w-0">
            <p className="font-display text-sm font-extrabold uppercase tracking-[0.14em] text-[#0B3D2E]">
              RED SOLIDARIA
            </p>
            <p className="mt-0.5 truncate text-xs text-[#2C423B]">{organizationName}</p>
          </div>
          <NeuBadge
            tone={sealIssued ? 'success' : 'warning'}
            icon={sealIssued ? <CircleCheck className="h-3.5 w-3.5" /> : undefined}
          >
            {sealIssued ? 'Sello Renova ✓' : 'Sello pendiente'}
          </NeuBadge>
        </div>

        <nav
          aria-label="Panel de organización"
          className="flex items-center gap-1 overflow-x-auto px-3 py-3 md:flex-1 md:flex-col md:items-stretch md:overflow-visible"
        >
          {ORG_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate?.(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 rounded-[4px] border px-3 py-2 text-left text-sm font-semibold transition-colors md:w-full',
                  isActive
                    ? 'border-[#0B3D2E] bg-[#BFEAD7] text-[#062F26]'
                    : 'border-transparent text-[#2C423B] hover:border-[#0B3D2E] hover:bg-[#FAFBF9] hover:text-[#0B3D2E]',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#0B3D2E] px-3 py-3">
          <button
            type="button"
            onClick={onPublicView}
            className="inline-flex w-full shrink-0 items-center gap-2 rounded-[4px] border border-transparent px-3 py-2 text-left text-sm font-semibold text-[#2C423B] transition-colors hover:border-[#0B3D2E] hover:bg-[#FAFBF9] hover:text-[#0B3D2E]"
          >
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            Ver vista pública ↗
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="mt-1 inline-flex w-full shrink-0 items-center gap-2 rounded-[4px] border border-transparent px-3 py-2 text-left text-sm font-semibold text-[#2C423B] transition-colors hover:border-[#0B3D2E] hover:bg-[#FAFBF9] hover:text-[#0B3D2E]"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
