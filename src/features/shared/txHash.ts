const STELLAR_TX_HASH_PATTERN = /^[0-9a-f]{64}$/i;
const DEMO_TX_PREFIX = 'DEMO-';

/**
 * Return a normalized Stellar transaction hash without `0x` prefix.
 *
 * Real Stellar hashes are 64-character hex strings and are lowercased.
 * Demo labels (for example `DEMO-TX-DON-0001`) are NOT expanded or disguised
 * as a fake Stellar hash: they are returned trimmed as-is so the UI can label
 * them honestly as simulated.
 */
export function normalizeStellarTxHash(txHash: string): string {
  const trimmed = txHash.trim();
  if (!trimmed) {
    return '';
  }
  const withoutPrefix = trimmed.replace(/^0x/i, '');
  if (STELLAR_TX_HASH_PATTERN.test(withoutPrefix)) {
    return withoutPrefix.toLowerCase();
  }
  return trimmed;
}

/** True when the label is an explicit demo/simulated transaction marker. */
export function isDemoTxHash(txHash: string): boolean {
  return txHash.trim().toUpperCase().startsWith(DEMO_TX_PREFIX);
}

/** True only for a real 64-character Stellar transaction hash. */
export function isStellarTxHash(txHash: string): boolean {
  return STELLAR_TX_HASH_PATTERN.test(txHash.trim().replace(/^0x/i, ''));
}

/** Shorten a normalized hash/label for compact on-screen previews. */
export function shortenTxHash(txHash: string, head = 10, tail = 6): string {
  const normalized = normalizeStellarTxHash(txHash);
  if (normalized.length <= head + tail + 1) {
    return normalized;
  }
  return `${normalized.slice(0, head)}…${normalized.slice(-tail)}`;
}
