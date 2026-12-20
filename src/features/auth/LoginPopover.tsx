import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ChevronDown, LogIn, LogOut } from 'lucide-react';
import { cn } from '../../components/cn';
import { NeuButton } from '../../components/NeuButton';
import {
  DEMO_CREDENTIALS,
  type DemoAccessRole,
  type DemoSession,
  type PrivateAccessRole,
} from '../shared/useAppData';

export interface LoginPopoverProps {
  onLogin?: (session: DemoSession) => void;
  onLogout?: () => void;
  onSwitchToPublic?: () => void;
  className?: string;
}

const ROLE_OPTIONS: Array<{ value: DemoAccessRole; label: string }> = [
  { value: 'publico', label: 'Público' },
  { value: 'organizacion', label: 'Organización' },
  { value: 'administracion', label: 'Administración' },
];

function roleLabel(role: DemoAccessRole): string {
  return ROLE_OPTIONS.find((option) => option.value === role)?.label ?? 'Público';
}

function isPrivateRole(role: DemoAccessRole): role is PrivateAccessRole {
  return role === 'organizacion' || role === 'administracion';
}

const FIELD_CLASS =
  'mt-1 h-10 w-full rounded-[4px] border border-neu-outline bg-neu-bg px-3 text-sm text-neu-ink placeholder:text-neu-muted';

/** Demo role switcher next to the wallet action. No real authentication yet. */
export function LoginPopover({
  onLogin,
  onLogout,
  onSwitchToPublic,
  className,
}: LoginPopoverProps) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<DemoSession | null>(null);
  const [selectedRole, setSelectedRole] = useState<DemoAccessRole>('publico');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();
  const roleId = useId();
  const emailId = useId();
  const passwordId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const toggleOpen = () => {
    if (!open) {
      const nextRole: DemoAccessRole = session?.role ?? 'publico';
      setSelectedRole(nextRole);
      setError(null);
      if (isPrivateRole(nextRole)) {
        const credentials = DEMO_CREDENTIALS[nextRole];
        setEmail(session?.email ?? credentials.email);
        setPassword(credentials.password);
      } else {
        setEmail('');
        setPassword('');
      }
    }
    setOpen((current) => !current);
  };

  const returnToPublic = () => {
    const wasAuthenticated = session !== null;
    setSession(null);
    setSelectedRole('publico');
    setEmail('');
    setPassword('');
    setError(null);
    setOpen(false);
    if (wasAuthenticated) {
      onLogout?.();
    }
    onSwitchToPublic?.();
  };

  const handleRoleChange = (nextRole: DemoAccessRole) => {
    if (nextRole === 'publico') {
      returnToPublic();
      return;
    }
    setSelectedRole(nextRole);
    setError(null);
    const credentials = DEMO_CREDENTIALS[nextRole];
    setEmail(credentials.email);
    setPassword(credentials.password);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isPrivateRole(selectedRole)) {
      returnToPublic();
      return;
    }
    if (!email.trim() || !password.trim()) {
      setError('Completa el correo y la clave demo.');
      return;
    }
    const nextSession: DemoSession = { role: selectedRole, email: email.trim() };
    setSession(nextSession);
    setError(null);
    setOpen(false);
    onLogin?.(nextSession);
  };

  const handleLogout = () => {
    setSession(null);
    setSelectedRole('publico');
    setEmail('');
    setPassword('');
    setError(null);
    setOpen(false);
    onLogout?.();
    onSwitchToPublic?.();
    triggerRef.current?.focus();
  };

  return (
    <div ref={containerRef} className={cn('relative inline-flex', className)}>
      <NeuButton
        ref={triggerRef}
        variant="secondary"
        size="sm"
        className="h-10 whitespace-nowrap"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={
          session
            ? `Sesión demo: ${roleLabel(session.role)}. Abrir menú de acceso`
            : 'Abrir acceso demo'
        }
        trailingIcon={<ChevronDown className="h-4 w-4" aria-hidden="true" />}
        onClick={toggleOpen}
      >
        {session ? roleLabel(session.role) : 'Acceder'}
      </NeuButton>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Acceso demo"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(20rem,calc(100vw-2rem))] rounded-[6px] border border-neu-outline bg-neu-surface p-4 text-left text-neu-ink"
        >
          <p className="font-display text-sm font-bold text-neu-ink">Acceso demo</p>
          <p className="mt-0.5 text-xs text-neu-muted">
            Elige un rol para recorrer la plataforma.
          </p>

          {session ? (
            <div className="mt-3 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3 text-sm">
              <p className="font-semibold text-neu-ink">{roleLabel(session.role)}</p>
              <p className="mt-0.5 break-all text-xs text-neu-muted">{session.email}</p>
            </div>
          ) : null}

          <div className="mt-3">
            <label htmlFor={roleId} className="block text-xs font-semibold text-neu-ink">
              Rol
            </label>
            <select
              id={roleId}
              value={selectedRole}
              onChange={(event) => handleRoleChange(event.target.value as DemoAccessRole)}
              className={FIELD_CLASS}
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {selectedRole !== 'publico' ? (
            <form className="mt-3 space-y-3" onSubmit={handleSubmit} noValidate>
              <div>
                <label htmlFor={emailId} className="block text-xs font-semibold text-neu-ink">
                  Correo demo
                </label>
                <input
                  id={emailId}
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (error) {
                      setError(null);
                    }
                  }}
                  autoComplete="off"
                  className={FIELD_CLASS}
                />
              </div>
              <div>
                <label htmlFor={passwordId} className="block text-xs font-semibold text-neu-ink">
                  Clave demo
                </label>
                <input
                  id={passwordId}
                  type="text"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (error) {
                      setError(null);
                    }
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  className={cn(FIELD_CLASS, 'font-mono')}
                />
              </div>
              {error ? (
                <p role="alert" className="text-xs font-medium text-neu-error">
                  {error}
                </p>
              ) : null}
              <NeuButton
                type="submit"
                variant="primary"
                fullWidth
                leadingIcon={<LogIn className="h-4 w-4" aria-hidden="true" />}
              >
                Iniciar sesión
              </NeuButton>
            </form>
          ) : (
            <p className="mt-3 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3 text-xs text-neu-muted">
              Estás en la vista pública. Elige Organización o Administración para ver las
              credenciales demo.
            </p>
          )}

          {session ? (
            <NeuButton
              variant="secondary"
              fullWidth
              className="mt-3"
              leadingIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
              onClick={handleLogout}
            >
              Cerrar sesión
            </NeuButton>
          ) : null}

          <p className="mt-3 border-t border-neu-outline pt-3 text-[11px] leading-4 text-neu-muted">
            Acceso demo — listo para conectar Supabase Auth
          </p>
        </div>
      ) : null}
    </div>
  );
}
