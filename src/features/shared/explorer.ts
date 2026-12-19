const STELLAR_TESTNET_EXPLORER_BASE = 'https://stellar.expert/explorer/testnet';

/** Build a Stellar Expert Testnet link for a transaction hash. */
export function getStellarTestnetTxUrl(txHash: string): string {
  return `${STELLAR_TESTNET_EXPLORER_BASE}/tx/${encodeURIComponent(txHash)}`;
}
