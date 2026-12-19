/**
 * Safe Supabase browser client.
 *
 * Missing env vars never throw at import time: callers receive `null` from
 * `getSupabaseClient()` and a typed `SupabaseNotConfiguredError` from
 * `requireSupabaseClient()`, so the UI can keep rendering in demo mode.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  configured: boolean;
}

export interface SupabaseEnvInput {
  url?: string;
  anonKey?: string;
}

export class SupabaseNotConfiguredError extends Error {
  constructor(
    message = 'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.',
  ) {
    super(message);
    this.name = 'SupabaseNotConfiguredError';
  }
}

function readEnvString(name: string): string | undefined {
  const env = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  const raw = env?.[name];
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function resolveSupabaseConfig(input?: SupabaseEnvInput): SupabaseConfig {
  const url = (input?.url ?? readEnvString('VITE_SUPABASE_URL') ?? '').trim();
  const anonKey = (input?.anonKey ?? readEnvString('VITE_SUPABASE_ANON_KEY') ?? '').trim();
  const configured = /^https?:\/\/\S+$/i.test(url) && anonKey.length > 0;
  return { url, anonKey, configured };
}

export function isSupabaseConfigured(input?: SupabaseEnvInput): boolean {
  return resolveSupabaseConfig(input).configured;
}

let cachedClient: SupabaseClient | null = null;
let cachedSignature = '';

/**
 * Returns a shared Supabase client, or `null` when env credentials are absent.
 */
export function getSupabaseClient(input?: SupabaseEnvInput): SupabaseClient | null {
  const config = resolveSupabaseConfig(input);
  if (!config.configured) {
    return null;
  }

  const signature = `${config.url}|${config.anonKey}`;
  if (cachedClient && cachedSignature === signature) {
    return cachedClient;
  }

  cachedClient = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedSignature = signature;
  return cachedClient;
}

/** Returns the client or throws a typed error the UI can translate. */
export function requireSupabaseClient(input?: SupabaseEnvInput): SupabaseClient {
  const client = getSupabaseClient(input);
  if (!client) {
    throw new SupabaseNotConfiguredError();
  }
  return client;
}

/** Clears the cached singleton (useful for tests or env changes). */
export function resetSupabaseClient(): void {
  cachedClient = null;
  cachedSignature = '';
}
