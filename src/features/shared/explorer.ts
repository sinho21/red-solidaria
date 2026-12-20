const STELLAR_TESTNET_EXPLORER_BASE = 'https://stellar.expert/explorer/testnet';
const STELLAR_TX_HASH_PATTERN = /^[0-9a-f]{64}$/i;

/**
 * Build a Stellar Expert Testnet link for a transaction hash.
 *
 * Returns `null` for malformed hashes and for `DEMO-*` labels so the UI never
 * links a simulated transaction to the public explorer.
 */
export function getStellarTestnetTxUrl(txHash: string): string | null {
  const normalizedHash = txHash.trim().replace(/^0x/i, '');
  if (!STELLAR_TX_HASH_PATTERN.test(normalizedHash)) {
    return null;
  }

  return `${STELLAR_TESTNET_EXPLORER_BASE}/tx/${encodeURIComponent(normalizedHash.toLowerCase())}`;
}
