import { useState } from 'react';
import type { ReactNode } from 'react';
import { CircleCheck, HandHeart, Moon, Sun, Wallet } from 'lucide-react';
import type { Role } from '../../domain';
import { cn } from '../cn';
import { NeuBadge } from '../NeuBadge';
import { NeuButton } from '../NeuButton';
import { LoginPopover } from '../../features/auth/LoginPopover';
import type { DemoSession } from '../../features/shared/useAppData';

export type PublicSection = 'home' | 'campaigns' | 'transparency';

export interface PublicShellProps {
  children: ReactNode;
  activeSection?: PublicSection;
  onNavigate?: (section: PublicSection) => void;
  onBrandClick?: () => void;
  role?: Role;
  onRoleChange?: (role: Role) => void;
  walletConnected?: boolean;
  walletAddress?: string | null;
  connecting?: boolean;
  onConnectWallet?: () => void;
  onDisconnectWallet?: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  isDemoMode?: boolean;
  isSimulated?: boolean;
  onLogin?: (session: DemoSession) => void;
  onLogout?: () => void;
  onPublicView?: () => void;
  className?: string;
}

const PUBLIC_NAV: Array<{ id: PublicSection; label: string }> = [
  { id: 'home', label: 'Inicio' },
  { id: 'campaigns', label: 'Proyectos' },
  { id: 'transparency', label: 'Transparencia' },
];

/** Public editorial shell: brand, public links, access, theme and wallet. */
export function PublicShell({
  children,
  activeSection = 'home',
  onNavigate,
  onBrandClick,
  walletConnected = false,
  walletAddress,
  connecting = false,
  onConnectWallet,
  onDisconnectWallet,
  theme,
  onToggleTheme,
  onLogin,
  onLogout,
  onPublicView,
  className,
}: PublicShellProps) {
  const [localTheme, setLocalTheme] = useState<'light' | 'dark'>('light');
  const currentTheme = theme ?? localTheme;
  const isDark = currentTheme === 'dark';

  const handleToggleTheme = () => {
    if (theme === undefined) {
      const nextTheme = isDark ? 'light' : 'dark';
      setLocalTheme(nextTheme);
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.theme = nextTheme;
      }
    }
    onToggleTheme?.();
  };

  const handleBrandClick = () => {
    if (onBrandClick) {
      onBrandClick();
      return;
    }
    onNavigate?.('home');
  };

  const handleWalletClick = () => {
    if (walletConnected) {
      onDisconnectWallet?.();
      return;
    }
    onConnectWallet?.();
  };

  return (
    <div className={cn('flex min-h-screen flex-col bg-neu-bg text-neu-ink', className)}>
      <header className="no-print sticky top-0 z-40 border-b border-neu-outline bg-neu-bg">
        <div className="mx-auto flex w-full max-w-[1180px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 py-3 lg:flex-nowrap lg:gap-3">
          <button
            type="button"
            onClick={handleBrandClick}
            aria-label="RED SOLIDARIA — Inicio"
            className="inline-flex shrink-0 items-center gap-3 whitespace-nowrap rounded-[4px] bg-transparent p-0 text-left"
          >
            <span className="neu-nav__logo-mark" aria-hidden="true">
              <HandHeart className="h-5 w-5" strokeWidth={2.1} />
            </span>
            <span className="flex flex-col leading-none">
              <span className="font-display text-[15px] font-extrabold uppercase tracking-[0.16em] text-neu-ink">
                RED SOLIDARIA
              </span>
              <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.14em] text-neu-muted">
                Programa Renova
              </span>
            </span>
          </button>

          <nav
            aria-label="Navegación pública"
            className="order-3 flex w-full items-center gap-1 overflow-x-auto lg:order-none lg:mr-auto lg:w-auto lg:overflow-visible"
          >
            {PUBLIC_NAV.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate?.(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'shrink-0 whitespace-nowrap rounded-[4px] border px-3 py-2 text-sm font-semibold transition-colors',
                    isActive
                      ? 'border-neu-outline bg-neu-hero text-neu-hero-ink'
                      : 'border-transparent text-neu-muted hover:border-neu-outline hover:bg-neu-surface hover:text-neu-ink',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-2 lg:ml-0 lg:shrink-0 lg:flex-nowrap lg:gap-3">
            <NeuBadge
              tone="neutral"
              dot
              className="hidden h-10 shrink-0 items-center whitespace-nowrap xl:inline-flex"
            >
              Stellar Testnet
            </NeuBadge>

            <NeuButton
              variant="ghost"
              size="icon"
              className="h-10 shrink-0"
              onClick={handleToggleTheme}
              aria-label={isDark ? 'Activar modo claro' : 'Activar modo oscuro'}
              title={isDark ? 'Modo claro' : 'Modo oscuro'}
            >
              {isDark ? (
                <Sun className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5" aria-hidden="true" />
              )}
            </NeuButton>

            <LoginPopover
              className="shrink-0"
              onLogin={onLogin}
              onLogout={onLogout}
              onSwitchToPublic={onPublicView}
            />

            <NeuButton
              variant="secondary"
              size="sm"
              className="h-10 shrink-0 whitespace-nowrap"
              loading={connecting}
              leadingIcon={
                walletConnected ? (
                  <CircleCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                )
              }
              onClick={handleWalletClick}
              title={walletConnected && walletAddress ? walletAddress : undefined}
              aria-label={
                walletConnected
                  ? 'Wallet conectada. Pulsa para desconectar'
                  : 'Conectar Wallet'
              }
            >
              {connecting
                ? 'Conectando…'
                : walletConnected
                  ? 'Wallet conectada'
                  : 'Conectar Wallet'}
            </NeuButton>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="no-print border-t border-neu-outline bg-neu-surface">
        <div className="mx-auto flex w-full max-w-[1180px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-4 text-xs text-neu-muted">
          <span>© 2026 Red Solidaria · Programa Renova</span>
          <span>Sin datos personales en blockchain · Stellar Testnet</span>
        </div>
      </footer>
    </div>
  );
}
