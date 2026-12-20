const STELLAR_TX_HASH_PATTERN = /^[0-9a-f]{64}$/i;

/**
 * Return a 64-character lowercase hex hash without `0x` prefix.
 *
 * Demo seed records may use short labels instead of real Stellar hashes; those
 * are expanded deterministically so explorer links and truncated previews stay
 * consistent and never expose a `0x` prefix.
 */
export function normalizeStellarTxHash(txHash: string): string {
  const trimmed = txHash.trim().replace(/^0x/i, '');
  if (STELLAR_TX_HASH_PATTERN.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  const seed = trimmed || 'red-solidaria';
  let stateA = 0x811c9dc5;
  let stateB = 0x9e3779b9;
  let expanded = '';

  for (let round = 0; round < 8; round += 1) {
    for (let index = 0; index < seed.length; index += 1) {
      stateA = Math.imul(stateA ^ seed.charCodeAt(index), 0x01000193) >>> 0;
      stateB = Math.imul(stateB ^ (seed.charCodeAt(index) + round * 31), 0x85ebca6b) >>> 0;
    }
    expanded += stateA.toString(16).padStart(8, '0');
    expanded += stateB.toString(16).padStart(8, '0');
  }

  return expanded.slice(0, 64);
}

/** Shorten a normalized hash for compact on-screen previews. */
export function shortenTxHash(txHash: string, head = 10, tail = 6): string {
  const normalized = normalizeStellarTxHash(txHash);
  return `${normalized.slice(0, head)}…${normalized.slice(-tail)}`;
}
