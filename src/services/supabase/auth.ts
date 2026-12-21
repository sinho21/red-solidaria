/**
 * Supabase Auth adapter for Red Solidaria.
 *
 * Authentication and role resolution always come from Supabase (`auth.users`
 * plus the private `profiles` table). Roles are never trusted from client
 * metadata: `profiles.role` is the source of truth and is read through RLS.
 *
 * When Supabase env credentials are missing, `getSession()` resolves to `null`
 * and mutating calls throw a typed `SupabaseNotConfiguredError` so callers can
 * decide whether to fall back to demo mode.
 */

import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import type { Role } from '../../domain/types';
import {
  getSupabaseClient,
  requireSupabaseClient,
  SupabaseNotConfiguredError,
} from './client';

type ProfileRole = 'organization' | 'foundation_admin' | 'donor';

interface ProfileRow {
  id: string;
  role: ProfileRole | null;
  organization_id: string | null;
  full_name: string | null;
}

export interface AuthProfile {
  id: string;
  role: Role;
  organizationId: string | null;
  fullName: string | null;
}

export interface AuthSession {
  userId: string;
  email: string | null;
  profile: AuthProfile;
}

export type SignUpRole = 'donor' | 'organization';

export interface SignUpInput {
  email: string;
  password: string;
  fullName?: string;
  /** Public self-registration only allows donor or organization. */
  role?: SignUpRole;
  /** Required when role is 'organization'. */
  organizationName?: string;
}

export interface SupabaseAuthService {
  /** True when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are present. */
  isConfigured(): boolean;
  /** Current session with its private profile, or `null`. Never throws offline. */
  getSession(): Promise<AuthSession | null>;
  signIn(email: string, password: string): Promise<AuthSession>;
  /**
   * Creates a Supabase Auth user. New users always start as `donor`; elevated
   * roles are assigned by the foundation via the service role, never client-side.
   * Returns `null` when email confirmation is pending.
   */
  signUp(input: SignUpInput): Promise<AuthSession | null>;
  signOut(): Promise<void>;
  onAuthStateChange(callback: (session: AuthSession | null) => void): () => void;
  getProfile(userId: string): Promise<AuthProfile | null>;
}

function mapProfileRole(raw: ProfileRole | string | null | undefined): Role {
  switch ((raw ?? '').toLowerCase()) {
    case 'organization':
      return 'organizacion';
    case 'foundation_admin':
      return 'fundacion_admin';
    default:
      return 'donante';
  }
}

function fallbackProfile(user: User): AuthProfile {
  return {
    id: user.id,
    role: 'donante',
    organizationId: null,
    fullName:
      typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : null,
  };
}

function mapProfileRow(row: ProfileRow): AuthProfile {
  return {
    id: row.id,
    role: mapProfileRole(row.role),
    organizationId: row.organization_id ?? null,
    fullName: row.full_name ?? null,
  };
}

function assertEmailPassword(email: string, password: string): void {
  if (!email.trim()) {
    throw new Error('Ingresa tu correo electrónico.');
  }
  if (!password) {
    throw new Error('Ingresa tu contraseña.');
  }
}

export class SupabaseAuthAdapter implements SupabaseAuthService {
  private readonly clientOverride: SupabaseClient | null | undefined;

  constructor(client?: SupabaseClient | null) {
    this.clientOverride = client;
  }

  private resolveClient(): SupabaseClient | null {
    if (this.clientOverride !== undefined) {
      return this.clientOverride;
    }
    return getSupabaseClient();
  }

  private requireClient(): SupabaseClient {
    if (this.clientOverride !== undefined) {
      if (this.clientOverride === null) {
        throw new SupabaseNotConfiguredError();
      }
      return this.clientOverride;
    }
    return requireSupabaseClient();
  }

  isConfigured(): boolean {
    return this.resolveClient() !== null;
  }

  async getProfile(userId: string): Promise<AuthProfile | null> {
    const client = this.resolveClient();
    if (!client) {
      return null;
    }
    const { data, error } = await client
      .from('profiles')
      .select('id, role, organization_id, full_name')
      .eq('id', userId)
      .maybeSingle();
    if (error) {
      throw new Error(`getProfile failed: ${error.message}`);
    }
    return data ? mapProfileRow(data as unknown as ProfileRow) : null;
  }

  private async resolveSession(session: Session | null): Promise<AuthSession | null> {
    if (!session?.user) {
      return null;
    }
    let profile: AuthProfile | null = null;
    try {
      profile = await this.getProfile(session.user.id);
    } catch {
      profile = null;
    }
    return {
      userId: session.user.id,
      email: session.user.email ?? null,
      profile: profile ?? fallbackProfile(session.user),
    };
  }

  async getSession(): Promise<AuthSession | null> {
    const client = this.resolveClient();
    if (!client) {
      return null;
    }
    const { data, error } = await client.auth.getSession();
    if (error) {
      throw new Error(`getSession failed: ${error.message}`);
    }
    return this.resolveSession(data.session ?? null);
  }

  async signIn(email: string, password: string): Promise<AuthSession> {
    assertEmailPassword(email, password);
    const client = this.requireClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(`signIn failed: ${error.message}`);
    }
    const resolved = await this.resolveSession(data.session ?? null);
    if (!resolved) {
      throw new Error('signIn returned no active session.');
    }
    return resolved;
  }

  async signUp(input: SignUpInput): Promise<AuthSession | null> {
    assertEmailPassword(input.email, input.password);
    const role: SignUpRole = input.role === 'organization' ? 'organization' : 'donor';
    const fullName = input.fullName?.trim();
    const organizationName = input.organizationName?.trim();
    if (role === 'organization' && !organizationName) {
      throw new Error('Ingresa el nombre de tu organización o colectivo.');
    }
    const client = this.requireClient();
    const metadata: Record<string, string> = {};
    if (fullName) {
      metadata.full_name = fullName;
    }
    metadata.signup_role = role;
    if (role === 'organization' && organizationName) {
      metadata.organization_name = organizationName;
    }
    const { data, error } = await client.auth.signUp({
      email: input.email.trim(),
      password: input.password,
      options: { data: metadata },
    });
    if (error) {
      throw new Error(`signUp failed: ${error.message}`);
    }

    // The DB trigger creates the profile (and organization) for every auth user.
    // This idempotent RPC also covers databases where the trigger predates 0005
    // and only runs when Supabase returned an active session.
    if (data.session) {
      const { error: profileError } = await client.rpc('complete_signup_profile', {
        p_role: role,
        p_organization_name: role === 'organization' ? organizationName : null,
      });
      if (profileError) {
        throw new Error(`signUp profile setup failed: ${profileError.message}`);
      }
    }
    return this.resolveSession(data.session ?? null);
  }

  async signOut(): Promise<void> {
    const client = this.resolveClient();
    if (!client) {
      return;
    }
    const { error } = await client.auth.signOut();
    if (error) {
      throw new Error(`signOut failed: ${error.message}`);
    }
  }

  onAuthStateChange(callback: (session: AuthSession | null) => void): () => void {
    const client = this.resolveClient();
    if (!client) {
      return () => undefined;
    }
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      void this.resolveSession(session)
        .then((resolved) => callback(resolved))
        .catch(() => callback(null));
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }
}

export function createSupabaseAuthService(client?: SupabaseClient | null): SupabaseAuthAdapter {
  return new SupabaseAuthAdapter(client);
}
