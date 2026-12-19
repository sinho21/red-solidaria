/**
 * USDC -> COP exchange rate service.
 *
 * The rate is cached in memory (5 minutes by default) and resolved in this
 * order: live source (injected or `VITE_FX_RATE_ENDPOINT` when demo mode is
 * off) -> `VITE_USDC_TO_COP_RATE` -> domain default (4,000 COP per USDC).
 *
 * The service never throws for network problems: a fallback quote is returned
 * with `isSimulated: true` and `fallbackReason`, so the dual COP/USDC UI always
 * has a value to render.
 */

import { copToUsdc, resolveUsdcToCopRate, usdcToCop } from '../../domain/currency';
import {
  getFxEndpoint,
  isAiDemoMode,
  isHttpUrl,
  isRecord,
  readAiEnv,
  toFiniteNumber,
} from './env';

const DEFAULT_TTL_MS = 5 * 60 * 1_000;

export type FxRateSourceType = 'remote' | 'env' | 'default';

export interface FxRateQuote {
  /** COP per 1 USDC. Always a positive, finite number. */
  rate: number;
  source: FxRateSourceType;
  fetchedAt: string;
  /** True when the rate is not live (configured or default fallback). */
  isSimulated: boolean;
  /** True when the quote came from the in-memory cache. */
  cached: boolean;
  fallbackReason?: string;
}

/** Port for a live rate provider (e.g. an oracle or FX API). */
export type FxRateSource = () => Promise<number>;

export interface FxRateService {
  getRate(): Promise<FxRateQuote>;
  convertUsdcToCop(usdc: number): Promise<number>;
  convertCopToUsdc(cop: number): Promise<number>;
  clearCache(): void;
}

export interface FxRateOptions {
  /** Live source; `null` disables live lookups. */
  source?: FxRateSource | null;
  /** Optional endpoint used to build a source when none is injected. */
  endpoint?: string | null;
  /** Explicit fallback rate; defaults to `VITE_USDC_TO_COP_RATE`. */
  fallbackRate?: number;
  /** Cache lifetime in milliseconds. */
  ttlMs?: number;
  demoMode?: boolean;
  /** Clock in epoch milliseconds (injectable for tests). */
  now?: () => number;
}

export class FxRateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FxRateError';
  }
}

function readEnvRate(): number | null {
  const raw = readAiEnv('VITE_USDC_TO_COP_RATE');
  if (!raw) {
    return null;
  }
  const parsed = Number(raw.replace(/,/g, '.'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function pickRate(value: unknown, depth = 0): number | null {
  if (depth > 3 || value == null) {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const rate = pickRate(item, depth + 1);
      if (rate !== null) {
        return rate;
      }
    }
    return null;
  }
  if (!isRecord(value)) {
    return null;
  }
  for (const key of ['usdcToCop', 'rate', 'cop', 'value', 'price', 'COP']) {
    const rate = toFiniteNumber(value[key]);
    if (rate !== null && rate > 0) {
      return rate;
    }
  }
  for (const key of ['data', 'result', 'rates', 'quote']) {
    if (value[key] !== undefined) {
      const rate = pickRate(value[key], depth + 1);
      if (rate !== null) {
        return rate;
      }
    }
  }
  return null;
}

/** Builds a live source from an HTTP endpoint returning a JSON rate. */
export function createHttpFxRateSource(
  endpoint: string,
  fetchImpl: typeof fetch = fetch,
): FxRateSource {
  return async () => {
    const response = await fetchImpl(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new FxRateError(`FX endpoint failed with status ${response.status}.`);
    }
    const body: unknown = await response.json();
    const rate = pickRate(body);
    if (rate === null) {
      throw new FxRateError('FX endpoint did not return a positive USDC/COP rate.');
    }
    return rate;
  };
}

export class CachedFxRateService implements FxRateService {
  private readonly source: FxRateSource | null;
  private readonly fallbackRate: number;
  private readonly fallbackSource: FxRateSourceType;
  private readonly ttlMs: number;
  private readonly demoMode: boolean;
  private readonly now: () => number;
  private cachedQuote: FxRateQuote | null = null;
  private cachedUntil = 0;
  private inflight: Promise<FxRateQuote> | null = null;

  constructor(options: FxRateOptions = {}) {
    this.demoMode = options.demoMode ?? isAiDemoMode();
    const endpoint = options.endpoint === undefined ? getFxEndpoint() : options.endpoint;
    this.source = options.source === undefined
      ? (endpoint && isHttpUrl(endpoint) ? createHttpFxRateSource(endpoint) : null)
      : options.source;

    const envRate = readEnvRate();
    const configuredRate = options.fallbackRate ?? envRate ?? undefined;
    this.fallbackRate = resolveUsdcToCopRate(configuredRate);
    this.fallbackSource =
      options.fallbackRate !== undefined || envRate !== null ? 'env' : 'default';
    this.ttlMs = Math.max(options.ttlMs ?? DEFAULT_TTL_MS, 0);
    this.now = options.now ?? (() => Date.now());
  }

  async getRate(): Promise<FxRateQuote> {
    const nowMs = this.now();
    if (this.cachedQuote && nowMs < this.cachedUntil) {
      return { ...this.cachedQuote, cached: true };
    }
    if (this.inflight) {
      return this.inflight;
    }

    this.inflight = this.resolveQuote(nowMs);
    try {
      return await this.inflight;
    } finally {
      this.inflight = null;
    }
  }

  async convertUsdcToCop(usdc: number): Promise<number> {
    const { rate } = await this.getRate();
    return usdcToCop(usdc, rate);
  }

  async convertCopToUsdc(cop: number): Promise<number> {
    const { rate } = await this.getRate();
    return copToUsdc(cop, rate);
  }

  clearCache(): void {
    this.cachedQuote = null;
    this.cachedUntil = 0;
    this.inflight = null;
  }

  private async resolveQuote(nowMs: number): Promise<FxRateQuote> {
    const fetchedAt = new Date(nowMs).toISOString();

    if (this.source && !this.demoMode) {
      try {
        const rate = await this.source();
        if (Number.isFinite(rate) && rate > 0) {
          return this.store({
            rate,
            source: 'remote',
            fetchedAt,
            isSimulated: false,
            cached: false,
          }, nowMs);
        }
        return this.storeFallback(nowMs, 'FX source returned an invalid rate.');
      } catch (error) {
        return this.storeFallback(
          nowMs,
          error instanceof Error ? error.message : 'FX source failed.',
        );
      }
    }

    return this.storeFallback(
      nowMs,
      this.demoMode ? 'Demo mode is enabled.' : 'No live FX source is configured.',
    );
  }

  private storeFallback(nowMs: number, reason: string): FxRateQuote {
    return this.store({
      rate: this.fallbackRate,
      source: this.fallbackSource,
      fetchedAt: new Date(nowMs).toISOString(),
      isSimulated: true,
      cached: false,
      fallbackReason: reason,
    }, nowMs);
  }

  private store(quote: FxRateQuote, nowMs: number): FxRateQuote {
    this.cachedQuote = quote;
    this.cachedUntil = nowMs + this.ttlMs;
    return quote;
  }
}

let defaultFxRateService: CachedFxRateService | null = null;

/** Shared instance used by the UI; recreate it after changing env vars. */
export function getFxRateService(): CachedFxRateService {
  defaultFxRateService ??= new CachedFxRateService();
  return defaultFxRateService;
}

export function createFxRateService(options?: FxRateOptions): CachedFxRateService {
  return new CachedFxRateService(options);
}

/** Drops the shared instance (useful for tests or env changes). */
export function resetFxRateService(): void {
  defaultFxRateService?.clearCache();
  defaultFxRateService = null;
}
