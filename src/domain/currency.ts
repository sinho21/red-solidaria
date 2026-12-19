/**
 * USDC <-> COP conversion helpers.
 *
 * The rate is configurable through `VITE_USDC_TO_COP_RATE` (see `.env.example`)
 * and defaults to 4,000 COP per USDC for the demo. Helpers never depend on an
 * SDK and return safe values when the input is invalid.
 */

export const DEFAULT_USDC_TO_COP_RATE = 4_000;

export const USDC_DECIMALS = 2;

/** Resolve a positive conversion rate, falling back to the default. */
export function resolveUsdcToCopRate(rate?: number): number {
  return typeof rate === 'number' && Number.isFinite(rate) && rate > 0
    ? rate
    : DEFAULT_USDC_TO_COP_RATE;
}

/** Round a USDC amount to the token precision (2 decimals). */
export function roundUsdc(amount: number): number {
  if (!Number.isFinite(amount)) {
    return 0;
  }
  const factor = 10 ** USDC_DECIMALS;
  return Math.round(amount * factor) / factor;
}

/** Convert COP to USDC using the configured rate. */
export function copToUsdc(cop: number, rate?: number): number {
  if (!Number.isFinite(cop)) {
    return 0;
  }
  return roundUsdc(cop / resolveUsdcToCopRate(rate));
}

/** Convert USDC to COP using the configured rate (whole pesos). */
export function usdcToCop(usdc: number, rate?: number): number {
  if (!Number.isFinite(usdc)) {
    return 0;
  }
  return Math.round(usdc * resolveUsdcToCopRate(rate));
}

/** Format a COP amount with Colombian thousands separators, e.g. `$1.000.000`. */
export function formatCop(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(safeAmount);
}

/** Format a USDC amount with up to 2 decimals and the token suffix. */
export function formatUsdc(amount: number): string {
  const safeAmount = roundUsdc(Number.isFinite(amount) ? amount : 0);
  const formatted = new Intl.NumberFormat('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: USDC_DECIMALS,
  }).format(safeAmount);
  return `${formatted} USDC`;
}

/** Format a COP amount with its clear USDC equivalent, e.g. `$1.000.000 (~250 USDC)`. */
export function formatCopWithUsdc(cop: number, rate?: number): string {
  return `${formatCop(cop)} (~${formatUsdc(copToUsdc(cop, rate))})`;
}

/** Progress ratio in the 0..1 range, safe for empty or invalid targets. */
export function progressRatio(current: number, target: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(target) || target <= 0) {
    return 0;
  }
  return Math.min(Math.max(current / target, 0), 1);
}
