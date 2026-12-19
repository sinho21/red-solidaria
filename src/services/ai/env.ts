/**
 * Internal runtime helpers shared by the AI adapters.
 *
 * Every helper is demo-safe: a missing env var or a malformed value resolves to
 * `null`/`undefined` instead of throwing at import time, so the UI keeps working
 * without `VITE_AI_REVIEW_ENDPOINT` or an internet connection.
 */

/** Where an AI result came from. `simulated` never touches the network. */
export type AiSource = 'remote' | 'simulated';

/** Task discriminator used by the single AI gateway endpoint. */
export type AiTask = 'evidence-review' | 'campaign-draft';

export interface AiHttpResponse {
  status: number;
  ok: boolean;
  body: unknown;
}

export interface AiRequestInit {
  method: string;
  headers: Record<string, string>;
  body: string;
  signal?: AbortSignal;
}

/** Injectable transport port so adapters can be tested without network. */
export type AiFetch = (url: string, init: AiRequestInit) => Promise<AiHttpResponse>;

/** Reads a trimmed string from `import.meta.env`, treating blanks as absent. */
export function readAiEnv(name: string): string | undefined {
  const env = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  const raw = env?.[name];
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Demo mode is enabled by default; only an explicit `VITE_DEMO_MODE=false`
 * turns live calls on. Mirrors `src/services/stellar/config.ts`.
 */
export function isAiDemoMode(): boolean {
  const raw = readAiEnv('VITE_DEMO_MODE');
  return raw === undefined ? true : raw.toLowerCase() !== 'false';
}

/** Shared AI gateway endpoint (`VITE_AI_REVIEW_ENDPOINT`), or `null`. */
export function getAiEndpoint(): string | null {
  return readAiEnv('VITE_AI_REVIEW_ENDPOINT') ?? null;
}

/** Optional live USDC/COP rate endpoint (`VITE_FX_RATE_ENDPOINT`), or `null`. */
export function getFxEndpoint(): string | null {
  return readAiEnv('VITE_FX_RATE_ENDPOINT') ?? null;
}

export function isHttpUrl(value: string): boolean {
  return /^https?:\/\/\S+$/i.test(value.trim());
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Parses a finite number from a JSON value, returning `null` when invalid. */
export function toFiniteNumber(value: unknown): number | null {
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

/**
 * Accepts `{ data: {...} }` / `{ result: {...} }` style envelopes and returns
 * the innermost record, or `null` when the body is not an object.
 */
export function unwrapJsonRecord(body: unknown, depth = 0): Record<string, unknown> | null {
  if (!isRecord(body) || depth > 3) {
    return isRecord(body) ? body : null;
  }
  for (const key of ['data', 'result', 'response']) {
    const nested = body[key];
    if (isRecord(nested)) {
      return unwrapJsonRecord(nested, depth + 1);
    }
  }
  return body;
}

/** Global `fetch` wrapper that never throws on non-JSON bodies. */
export const defaultAiFetch: AiFetch = async (url, init) => {
  const response = await fetch(url, init);
  const text = await response.text();
  let body: unknown = null;
  if (text.length > 0) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, ok: response.ok, body };
};

/** JSON POST with an abort-based timeout; errors bubble up to the adapter. */
export async function postAiJson(
  fetchImpl: AiFetch,
  url: string,
  payload: unknown,
  timeoutMs: number,
): Promise<AiHttpResponse> {
  const controller = typeof AbortController === 'undefined' ? null : new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  if (controller) {
    timer = setTimeout(() => controller.abort(), Math.max(timeoutMs, 1));
  }
  try {
    return await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}
