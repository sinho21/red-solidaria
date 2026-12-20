import type { ReactNode } from 'react';
import {
  Building2,
  ClipboardList,
  FileCheck2,
  FolderKanban,
  LogOut,
  ReceiptText,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '../cn';
import { NeuBadge } from '../NeuBadge';

export type AdminSection =
  | 'pendientes'
  | 'organizaciones'
  | 'campanas'
  | 'evidencias'
  | 'donantes'
  | 'certificados'
  | 'escrows';

export interface AdminShellProps {
  children: ReactNode;
  activeSection?: AdminSection;
  onNavigate?: (section: AdminSection) => void;
  onLogout?: () => void;
  foundationName?: string;
  className?: string;
}

const ADMIN_NAV: Array<{ id: AdminSection; label: string; icon: LucideIcon }> = [
  { id: 'pendientes', label: 'Cola de pendientes', icon: ClipboardList },
  { id: 'organizaciones', label: 'Organizaciones y Sellos', icon: Building2 },
  { id: 'campanas', label: 'Campañas', icon: FolderKanban },
  { id: 'evidencias', label: 'Revisión de evidencias', icon: FileCheck2 },
  { id: 'donantes', label: 'Donantes y KYC', icon: Users },
  { id: 'certificados', label: 'Certificados', icon: ReceiptText },
  { id: 'escrows', label: 'Escrows y auditoría', icon: ShieldCheck },
];

/** Dark-sidebar shell for the foundation. Never includes organization actions. */
export function AdminShell({
  children,
  activeSection = 'pendientes',
  onNavigate,
  onLogout,
  foundationName = 'Fundación Reciclando Sonrisas',
  className,
}: AdminShellProps) {
  return (
    <div className={cn('flex min-h-screen flex-col bg-neu-bg text-neu-ink md:flex-row', className)}>
      <aside className="w-full border-b border-[#0B3D2E] bg-[#0B3D2E] text-[#FAFBF9] md:flex md:w-[272px] md:shrink-0 md:flex-col md:border-b-0 md:border-r">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3A544B] px-4 py-4">
          <div className="min-w-0">
            <p className="font-display text-sm font-extrabold uppercase tracking-[0.14em] text-[#FAFBF9]">
              RED SOLIDARIA
            </p>
            <p className="mt-0.5 truncate text-xs text-[#BFEAD7]">{foundationName}</p>
          </div>
          <NeuBadge
            tone="neutral"
            className="border-[#3A544B] bg-[#12211C] text-[#BFEAD7]"
          >
            ADMIN · FUNDACIÓN
          </NeuBadge>
        </div>

        <nav
          aria-label="Panel de administración"
          className="flex items-center gap-1 overflow-x-auto px-3 py-3 md:flex-1 md:flex-col md:items-stretch md:overflow-visible"
        >
          {ADMIN_NAV.map((item) => {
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
                    ? 'border-[#BFEAD7] bg-[#BFEAD7] text-[#062F26]'
                    : 'border-transparent text-[#DCEBE5] hover:border-[#3A544B] hover:bg-[#12211C] hover:text-[#FAFBF9]',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#3A544B] px-3 py-3">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex w-full shrink-0 items-center gap-2 rounded-[4px] border border-transparent px-3 py-2 text-left text-sm font-semibold text-[#DCEBE5] transition-colors hover:border-[#3A544B] hover:bg-[#12211C] hover:text-[#FAFBF9]"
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
