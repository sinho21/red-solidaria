import { CircleCheck, HandHeart, Moon, Sun, Wallet } from 'lucide-react';
import { ROLES, ROLE_LABELS, type Role } from '../domain';
import { NeuButton } from './NeuButton';
import { SimulationBadge } from './SimulationBadge';
import { cn } from './cn';

export interface TopNavBarProps {
  role: Role;
  onRoleChange: (role: Role) => void;
  /** Optional in-app brand navigation; falls back to a normal link when omitted. */
  onBrandClick?: () => void;
  walletConnected?: boolean;
  walletAddress?: string | null;
  connecting?: boolean;
  onConnectWallet: () => void;
  onDisconnectWallet?: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  isDemoMode?: boolean;
  isSimulated?: boolean;
  className?: string;
}

/** Minimal flat top navigation: brand, role selector and wallet action. */
export function TopNavBar({
  role,
  onRoleChange,
  onBrandClick,
  walletConnected = false,
  walletAddress,
  connecting = false,
  onConnectWallet,
  onDisconnectWallet,
  theme = 'light',
  onToggleTheme,
  isDemoMode = false,
  isSimulated = false,
  className,
}: TopNavBarProps) {
  const isDark = theme === 'dark';

  const handleWalletClick = () => {
    if (walletConnected) {
      onDisconnectWallet?.();
      return;
    }
    onConnectWallet();
  };

  return (
    <header className={cn('neu-nav', className)}>
      <div className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-x-4 gap-y-3 px-6 py-4 md:grid md:grid-cols-[1fr_auto_1fr] md:items-center">
        {onBrandClick ? (
          <button
            type="button"
            onClick={onBrandClick}
            aria-label="Red Solidaria — Inicio"
            className="inline-flex cursor-pointer items-center gap-3 justify-self-start rounded-[4px] border-0 bg-transparent p-0 text-left"
          >
            <span className="neu-nav__logo-mark">
              <HandHeart className="h-5 w-5" strokeWidth={2.1} aria-hidden="true" />
            </span>
            <span className="neu-nav__brand hidden sm:inline">Red Solidaria</span>
          </button>
        ) : (
          <a
            href="/"
            aria-label="Red Solidaria — Inicio"
            className="inline-flex items-center gap-3 justify-self-start rounded-[4px]"
          >
            <span className="neu-nav__logo-mark">
              <HandHeart className="h-5 w-5" strokeWidth={2.1} aria-hidden="true" />
            </span>
            <span className="neu-nav__brand hidden sm:inline">Red Solidaria</span>
          </a>
        )}

        <div className="order-3 flex w-full flex-wrap items-center justify-center gap-3 md:order-none md:w-auto md:justify-self-center">
          <div className="neu-segmented" role="group" aria-label="Seleccionar rol">
            {ROLES.map((option) => (
              <button
                key={option}
                type="button"
                className="neu-segmented__option"
                aria-pressed={role === option}
                onClick={() => onRoleChange(option)}
              >
                {ROLE_LABELS[option]}
              </button>
            ))}
          </div>

          <SimulationBadge
            isDemoMode={isDemoMode}
            isSimulated={isSimulated}
            className="hidden lg:inline-flex"
          />
        </div>

        <div className="flex items-center gap-2 justify-self-end">
          {onToggleTheme ? (
            <NeuButton
              variant="ghost"
              size="icon"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Activar modo claro' : 'Activar modo oscuro'}
              title={isDark ? 'Modo claro' : 'Modo oscuro'}
            >
              {isDark ? (
                <Sun className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5" aria-hidden="true" />
              )}
            </NeuButton>
          ) : null}

          <NeuButton
            variant="secondary"
            size="sm"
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
            {connecting ? 'Conectando…' : walletConnected ? 'Wallet conectada' : 'Conectar Wallet'}
          </NeuButton>
        </div>
      </div>
    </header>
  );
}
