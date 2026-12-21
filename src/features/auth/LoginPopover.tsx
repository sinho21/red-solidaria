import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ChevronDown, LogIn, LogOut, UserPlus } from 'lucide-react';
import { cn } from '../../components/cn';
import { NeuButton } from '../../components/NeuButton';
import {
  DEMO_CREDENTIALS,
  useAppData,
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

type AuthMode = 'login' | 'signup';
type SignupProfileType = 'donor' | 'organization';

/** Supabase Auth access with a small demo fallback only when VITE_DEMO_MODE=true. */
export function LoginPopover({
  onLogin,
  onLogout,
  onSwitchToPublic,
  className,
}: LoginPopoverProps) {
  const app = useAppData();
  const session = app.auth.session;
  const liveMode = app.auth.isConfigured && !app.auth.isDemoMode;

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [selectedRole, setSelectedRole] = useState<DemoAccessRole>('organizacion');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [profileType, setProfileType] = useState<SignupProfileType>('donor');
  const [organizationName, setOrganizationName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();
  const roleId = useId();
  const emailId = useId();
  const passwordId = useId();
  const nameId = useId();
  const profileTypeId = useId();
  const organizationId = useId();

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

  const resetMessages = () => {
    setError(null);
    setNotice(null);
  };

  const toggleOpen = () => {
    if (!open) {
      resetMessages();
      setMode('login');
      if (!liveMode) {
        const nextRole: DemoAccessRole =
          session && isPrivateRole(session.role) ? session.role : 'organizacion';
        setSelectedRole(nextRole);
        const credentials = DEMO_CREDENTIALS[nextRole];
        setEmail(session?.email ?? credentials.email);
        setPassword(credentials.password);
      } else {
        setEmail(session?.email ?? '');
        setPassword('');
      }
    }
    setOpen((current) => !current);
  };

  const returnToPublic = () => {
    const wasAuthenticated = session !== null;
    setSelectedRole('publico');
    setEmail('');
    setPassword('');
    resetMessages();
    setOpen(false);
    if (wasAuthenticated) {
      void app.auth.logout();
      onLogout?.();
    }
    onSwitchToPublic?.();
  };

  const handleDemoRoleChange = (nextRole: DemoAccessRole) => {
    setSelectedRole(nextRole);
    resetMessages();
    if (nextRole === 'publico') {
      setEmail('');
      setPassword('');
      return;
    }
    const credentials = DEMO_CREDENTIALS[nextRole];
    setEmail(credentials.email);
    setPassword(credentials.password);
  };

  const completeLogin = (nextSession: DemoSession) => {
    setOpen(false);
    resetMessages();
    onLogin?.(nextSession);
  };

  const handleLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    resetMessages();

    if (!liveMode) {
      if (!isPrivateRole(selectedRole)) {
        returnToPublic();
        return;
      }
      if (!email.trim() || !password.trim()) {
        setError('Completa el correo y la clave demo.');
        return;
      }
      app.auth.login(selectedRole, email.trim());
      completeLogin({ role: selectedRole, email: email.trim() });
      return;
    }

    if (!email.trim() || !password.trim()) {
      setError('Ingresa tu correo y contraseña.');
      return;
    }
    setSubmitting(true);
    try {
      const nextSession = await app.auth.loginWithPassword(email.trim(), password);
      completeLogin(nextSession);
    } catch (err) {
      setError(
        err instanceof Error
          ? `No pudimos iniciar sesión: ${err.message}`
          : 'No pudimos iniciar sesión. Revisa tus credenciales.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    resetMessages();
    if (!fullName.trim()) {
      setError('Ingresa tu nombre.');
      return;
    }
    if (!email.trim()) {
      setError('Ingresa tu correo electrónico.');
      return;
    }
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (profileType === 'organization' && !organizationName.trim()) {
      setError('Ingresa el nombre de tu organización o colectivo.');
      return;
    }
    if (!liveMode) {
      setError(
        'El registro real requiere Supabase configurado y VITE_DEMO_MODE=false. En modo demo usa el acceso demo.',
      );
      return;
    }
    setSubmitting(true);
    try {
      const result = await app.auth.signUpAccount({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        role: profileType,
        ...(profileType === 'organization'
          ? { organizationName: organizationName.trim() }
          : {}),
      });
      if (result.needsEmailConfirmation || !result.session) {
        setNotice(
          'Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión.',
        );
        setMode('login');
        setPassword('');
        return;
      }
      completeLogin(result.session);
    } catch (err) {
      setError(
        err instanceof Error
          ? `No pudimos crear la cuenta: ${err.message}`
          : 'No pudimos crear la cuenta. Intenta de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    setSelectedRole('publico');
    setEmail('');
    setPassword('');
    setFullName('');
    setOrganizationName('');
    setProfileType('donor');
    resetMessages();
    setOpen(false);
    void app.auth.logout();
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
            ? `Sesión: ${roleLabel(session.role)}. Abrir menú de acceso`
            : 'Abrir menú de acceso'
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
          aria-label="Acceso"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(22rem,calc(100vw-2rem))] rounded-[6px] border border-neu-outline bg-neu-surface p-4 text-left text-neu-ink"
        >
          {session ? (
            <div className="mb-3 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3 text-sm">
              <p className="font-semibold text-neu-ink">{roleLabel(session.role)}</p>
              {session.fullName ? (
                <p className="mt-0.5 text-xs text-neu-muted">{session.fullName}</p>
              ) : null}
              <p className="mt-0.5 break-all text-xs text-neu-muted">{session.email}</p>
            </div>
          ) : null}

          <div
            role="tablist"
            aria-label="Opciones de acceso"
            className="grid grid-cols-2 gap-1 rounded-[4px] border border-neu-outline bg-neu-surface-inset p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                resetMessages();
              }}
              className={cn(
                'rounded-[3px] px-2 py-1.5 text-xs font-semibold transition-colors',
                mode === 'login'
                  ? 'bg-neu-surface text-neu-ink'
                  : 'text-neu-muted hover:text-neu-ink',
              )}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                resetMessages();
              }}
              className={cn(
                'rounded-[3px] px-2 py-1.5 text-xs font-semibold transition-colors',
                mode === 'signup'
                  ? 'bg-neu-surface text-neu-ink'
                  : 'text-neu-muted hover:text-neu-ink',
              )}
            >
              Crear cuenta
            </button>
          </div>

          {mode === 'login' ? (
            <form className="mt-3 space-y-3" onSubmit={handleLoginSubmit} noValidate>
              {!liveMode ? (
                <>
                  <div>
                    <label
                      htmlFor={roleId}
                      className="block text-xs font-semibold text-neu-ink"
                    >
                      Rol demo
                    </label>
                    <select
                      id={roleId}
                      value={selectedRole}
                      onChange={(event) =>
                        handleDemoRoleChange(event.target.value as DemoAccessRole)
                      }
                      className={FIELD_CLASS}
                    >
                      {ROLE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="rounded-[4px] border border-neu-outline bg-neu-surface-inset p-2 text-[11px] leading-4 text-neu-muted">
                    Modo demo activo: elige un rol para recorrer la plataforma. El registro real
                    se habilita con Supabase y VITE_DEMO_MODE=false.
                  </p>
                </>
              ) : null}

              {liveMode || selectedRole !== 'publico' ? (
                <>
                  <div>
                    <label
                      htmlFor={emailId}
                      className="block text-xs font-semibold text-neu-ink"
                    >
                      Correo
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
                      autoComplete="email"
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={passwordId}
                      className="block text-xs font-semibold text-neu-ink"
                    >
                      Contraseña
                    </label>
                    <input
                      id={passwordId}
                      type="password"
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        if (error) {
                          setError(null);
                        }
                      }}
                      autoComplete={liveMode ? 'current-password' : 'off'}
                      className={FIELD_CLASS}
                    />
                  </div>
                  {error ? (
                    <p role="alert" className="text-xs font-medium text-neu-error">
                      {error}
                    </p>
                  ) : null}
                  {notice ? (
                    <p
                      role="status"
                      className="rounded-[4px] border border-neu-outline bg-neu-surface-inset p-2 text-xs text-neu-ink"
                    >
                      {notice}
                    </p>
                  ) : null}
                  <NeuButton
                    type="submit"
                    variant="primary"
                    fullWidth
                    loading={submitting}
                    leadingIcon={<LogIn className="h-4 w-4" aria-hidden="true" />}
                  >
                    Iniciar sesión
                  </NeuButton>
                </>
              ) : (
                <p className="rounded-[4px] border border-neu-outline bg-neu-surface-inset p-3 text-xs text-neu-muted">
                  Estás en la vista pública. Elige Organización o Administración para ver las
                  credenciales demo.
                </p>
              )}
            </form>
          ) : (
            <form className="mt-3 space-y-3" onSubmit={handleSignupSubmit} noValidate>
              <div>
                <label htmlFor={nameId} className="block text-xs font-semibold text-neu-ink">
                  Nombre
                </label>
                <input
                  id={nameId}
                  type="text"
                  value={fullName}
                  onChange={(event) => {
                    setFullName(event.target.value);
                    if (error) {
                      setError(null);
                    }
                  }}
                  autoComplete="name"
                  className={FIELD_CLASS}
                />
              </div>
              <div>
                <label htmlFor={emailId} className="block text-xs font-semibold text-neu-ink">
                  Correo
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
                  autoComplete="email"
                  className={FIELD_CLASS}
                  disabled={submitting}
                />
              </div>
              <div>
                <label
                  htmlFor={passwordId}
                  className="block text-xs font-semibold text-neu-ink"
                >
                  Contraseña
                </label>
                <input
                  id={passwordId}
                  type="password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (error) {
                      setError(null);
                    }
                  }}
                  autoComplete="new-password"
                  className={FIELD_CLASS}
                />
              </div>
              <div>
                <label
                  htmlFor={profileTypeId}
                  className="block text-xs font-semibold text-neu-ink"
                >
                  Tipo de perfil
                </label>
                <select
                  id={profileTypeId}
                  value={profileType}
                  onChange={(event) => {
                    setProfileType(event.target.value as SignupProfileType);
                    if (error) {
                      setError(null);
                    }
                  }}
                  className={FIELD_CLASS}
                >
                  <option value="donor">Donante</option>
                  <option value="organization">Organización</option>
                </select>
              </div>
              {profileType === 'organization' ? (
                <div>
                  <label
                    htmlFor={organizationId}
                    className="block text-xs font-semibold text-neu-ink"
                  >
                    Nombre del colectivo u organización
                  </label>
                  <input
                    id={organizationId}
                    type="text"
                    value={organizationName}
                    onChange={(event) => {
                      setOrganizationName(event.target.value);
                      if (error) {
                        setError(null);
                      }
                    }}
                    autoComplete="organization"
                    className={FIELD_CLASS}
                  />
                </div>
              ) : null}
              {error ? (
                <p role="alert" className="text-xs font-medium text-neu-error">
                  {error}
                </p>
              ) : null}
              {notice ? (
                <p
                  role="status"
                  className="rounded-[4px] border border-neu-outline bg-neu-surface-inset p-2 text-xs text-neu-ink"
                >
                  {notice}
                </p>
              ) : null}
              <NeuButton
                type="submit"
                variant="primary"
                fullWidth
                loading={submitting}
                leadingIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
              >
                Crear cuenta
              </NeuButton>
            </form>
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
            {liveMode
              ? 'Acceso con Supabase Auth. El registro público solo permite Donante u Organización.'
              : 'Modo demo activo. Configura VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY y VITE_DEMO_MODE=false para acceso real.'}
          </p>
        </div>
      ) : null}
    </div>
  );
}
