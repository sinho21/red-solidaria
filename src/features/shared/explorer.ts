const STELLAR_TESTNET_EXPLORER_BASE = 'https://stellar.expert/explorer/testnet';
const STELLAR_TX_HASH_PATTERN = /^[0-9a-f]{64}$/i;

/**
 * Build a Stellar Expert Testnet link for a transaction hash.
 *
 * Returns `null` for malformed hashes so the UI never links to an unverified
 * path. Once Dev B's `stellarExplorerTxUrl` in `src/services/stellar/config.ts`
 * is wired through `src/services/index.ts`, delegate here to avoid duplicating
 * explorer URL logic.
 */
export function getStellarTestnetTxUrl(txHash: string): string | null {
  const normalizedHash = txHash.trim();
  if (!STELLAR_TX_HASH_PATTERN.test(normalizedHash)) {
    return null;
  }

  return `${STELLAR_TESTNET_EXPLORER_BASE}/tx/${encodeURIComponent(normalizedHash)}`;
}
