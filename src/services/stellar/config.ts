/**
 * Safe runtime configuration for Stellar/Trustless Work adapters.
 * Every missing env var resolves to a demo-safe default instead of throwing.
 */

export type StellarNetwork = 'TESTNET' | 'PUBLIC';

export interface StellarRuntimeConfig {
  network: StellarNetwork;
  demoMode: boolean;
  trustlessWorkApiKey: string | null;
}

const TRUSTLESS_WORK_TESTNET_URL = 'https://dev.api.trustlesswork.com';
const TRUSTLESS_WORK_MAINNET_URL = 'https://api.trustlesswork.com';

export function readEnvString(name: string): string | undefined {
  const env = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  const raw = env?.[name];
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function getStellarConfig(): StellarRuntimeConfig {
  const rawNetwork = (readEnvString('VITE_STELLAR_NETWORK') ?? 'TESTNET').toUpperCase();
  const network: StellarNetwork = rawNetwork === 'PUBLIC' ? 'PUBLIC' : 'TESTNET';

  const rawDemo = readEnvString('VITE_DEMO_MODE');
  // Demo-safe by default: only an explicit "false" turns simulation off.
  const demoMode = rawDemo === undefined ? true : rawDemo.toLowerCase() !== 'false';

  const trustlessWorkApiKey = readEnvString('VITE_TRUSTLESS_WORK_API_KEY') ?? null;
  return { network, demoMode, trustlessWorkApiKey };
}

export function getTrustlessWorkBaseUrl(network: StellarNetwork): string {
  return network === 'PUBLIC' ? TRUSTLESS_WORK_MAINNET_URL : TRUSTLESS_WORK_TESTNET_URL;
}

export function getStellarNetworkPassphrase(network: StellarNetwork): string {
  return network === 'PUBLIC'
    ? 'Public Global Stellar Network ; September 2015'
    : 'Test SDF Network ; September 2015';
}

export function isStellarTxHash(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/i.test(value);
}

function explorerSegment(network: StellarNetwork): string {
  return network === 'PUBLIC' ? 'public' : 'testnet';
}

export function stellarExplorerTxUrl(
  txHash: string,
  network: StellarNetwork = getStellarConfig().network,
): string {
  return `https://stellar.expert/explorer/${explorerSegment(network)}/tx/${encodeURIComponent(txHash)}`;
}

export function stellarExplorerAccountUrl(
  address: string,
  network: StellarNetwork = getStellarConfig().network,
): string {
  return `https://stellar.expert/explorer/${explorerSegment(network)}/account/${encodeURIComponent(address)}`;
}
