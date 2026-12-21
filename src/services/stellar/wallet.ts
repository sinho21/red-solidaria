/**
 * Stellar Testnet wallet adapter (Varial / Freighter).
 *
 * Providers are detected defensively from injected browser globals so no extra
 * package is required. When no extension is present, a controlled demo fallback
 * is used only if demo mode is enabled; otherwise a typed error is thrown.
 */

import type { WalletConnection, WalletService } from '../../domain/adapters';
import { getStellarConfig, getStellarNetworkPassphrase, type StellarNetwork } from './config';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null;
}

interface InjectedStellarProvider {
  requestAccess?(): Promise<unknown>;
  getAddress?(): Promise<unknown>;
  getPublicKey?(): Promise<unknown>;
  isConnected?(): Promise<unknown> | unknown;
  getNetwork?(): Promise<unknown>;
  getNetworkDetails?(): Promise<unknown>;
  network?: unknown;
  signTransaction?(
    xdr: string,
    options?: { networkPassphrase?: string; address?: string },
  ): Promise<unknown>;
}

export type WalletConnectionResult = WalletConnection & { isSimulated: boolean };

export interface StellarWalletOptions {
  demoMode?: boolean;
  network?: StellarNetwork;
  demoAddress?: string;
}

/** 56-char placeholder address (prefix G) used only in simulation mode. */
export const DEMO_WALLET_ADDRESS = `G${'DEMO'.repeat(13)}AAA`;

export class WalletUnavailableError extends Error {
  constructor(message = 'No Stellar wallet extension is available.') {
    super(message);
    this.name = 'WalletUnavailableError';
  }
}

const PROVIDER_KEYS = [
  'freighterApi',
  'freighter',
  'freighterWallet',
  'freighterExtension',
  'varial',
  'varialWallet',
  'varialApi',
  'varialWalletApi',
  'varialExtension',
  'stellar',
  'stellarWallet',
  'stellarProvider',
] as const;

/** Extensions may inject their provider shortly after the page loads. */
const DETECTION_TIMEOUT_MS = 800;
const DETECTION_INTERVAL_MS = 50;

function hasAddressOrAccessApi(candidate: UnknownRecord): boolean {
  return (
    typeof candidate.requestAccess === 'function' ||
    typeof candidate.getAddress === 'function' ||
    typeof candidate.getPublicKey === 'function' ||
    typeof candidate.signTransaction === 'function'
  );
}

function isWalletProvider(candidate: unknown): candidate is InjectedStellarProvider {
  if (!isRecord(candidate) || Array.isArray(candidate)) {
    return false;
  }
  if (hasAddressOrAccessApi(candidate)) {
    return true;
  }
  return typeof candidate.isConnected === 'function';
}

function scanInjectedProvider(): InjectedStellarProvider | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const scope = window as unknown as UnknownRecord;
  for (const key of PROVIDER_KEYS) {
    const candidate = scope[key];
    if (isRecord(candidate) && !Array.isArray(candidate) && hasAddressOrAccessApi(candidate)) {
      return candidate as unknown as InjectedStellarProvider;
    }
  }
  for (const key of PROVIDER_KEYS) {
    const candidate = scope[key];
    if (isWalletProvider(candidate)) {
      return candidate;
    }
  }
  return null;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function waitForInjectedProvider(
  timeoutMs = DETECTION_TIMEOUT_MS,
  intervalMs = DETECTION_INTERVAL_MS,
): Promise<InjectedStellarProvider | null> {
  const immediate = scanInjectedProvider();
  if (immediate) {
    return immediate;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await delay(intervalMs);
    const provider = scanInjectedProvider();
    if (provider) {
      return provider;
    }
  }
  return null;
}

function normalizeConnectionFlag(value: unknown): boolean {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    return value.trim().toLowerCase() === 'true';
  }
  if (isRecord(value)) {
    if (typeof value.isConnected === 'boolean') {
      return value.isConnected;
    }
    if (typeof value.connected === 'boolean') {
      return value.connected;
    }
  }
  return false;
}

let extensionBridgePromise: Promise<InjectedStellarProvider | null> | null = null;

/**
 * Modern Varial/Freighter builds talk to the extension through a content
 * script via `window.postMessage`, so nothing appears on `window`. The official
 * SDK wraps that bridge (`isConnected`/`requestAccess`/`getAddress`/...).
 */
function loadExtensionBridge(): Promise<InjectedStellarProvider | null> {
  if (typeof window === 'undefined') {
    return Promise.resolve(null);
  }
  if (!extensionBridgePromise) {
    extensionBridgePromise = import('@stellar/varial-sdk')
      .then((module) => {
        const namespace = module as unknown as UnknownRecord;
        const sdk = (
          isRecord(namespace.default) ? namespace.default : namespace
        ) as UnknownRecord;
        const bridge: InjectedStellarProvider = {};
        if (typeof sdk.isConnected === 'function') {
          bridge.isConnected = () => (sdk.isConnected as () => Promise<unknown>)();
        }
        if (typeof sdk.requestAccess === 'function') {
          bridge.requestAccess = () => (sdk.requestAccess as () => Promise<unknown>)();
        }
        if (typeof sdk.getAddress === 'function') {
          bridge.getAddress = () => (sdk.getAddress as () => Promise<unknown>)();
        }
        if (typeof sdk.getNetwork === 'function') {
          bridge.getNetwork = () => (sdk.getNetwork as () => Promise<unknown>)();
        }
        if (typeof sdk.getNetworkDetails === 'function') {
          bridge.getNetworkDetails = () => (sdk.getNetworkDetails as () => Promise<unknown>)();
        }
        if (typeof sdk.signTransaction === 'function') {
          const sign = sdk.signTransaction as (
            xdr: string,
            options?: { networkPassphrase?: string; address?: string },
          ) => Promise<unknown>;
          bridge.signTransaction = (xdr, options) => sign(xdr, options);
        }
        return Object.keys(bridge).length > 0 ? bridge : null;
      })
      .catch(() => null);
  }
  return extensionBridgePromise;
}

async function isBridgeAvailable(bridge: InjectedStellarProvider): Promise<boolean> {
  if (!bridge.isConnected) {
    return false;
  }
  try {
    return normalizeConnectionFlag(await bridge.isConnected());
  } catch {
    return false;
  }
}

async function detectProvider(): Promise<InjectedStellarProvider | null> {
  const injected = await waitForInjectedProvider();
  if (injected) {
    return injected;
  }
  const bridge = await loadExtensionBridge();
  if (bridge && (await isBridgeAvailable(bridge))) {
    return bridge;
  }
  return null;
}

function extractProviderErrorMessage(value: unknown): string | null {
  if (!isRecord(value)) {
    return null;
  }
  for (const candidate of [value.error, value.message]) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
    if (isRecord(candidate)) {
      const nested = candidate.message ?? candidate.error;
      if (typeof nested === 'string' && nested.trim().length > 0) {
        return nested.trim();
      }
    }
  }
  return null;
}

function normalizeWalletAddress(value: string): string {
  const address = value.trim().toUpperCase();
  if (!/^G[A-Z2-7]{55}$/.test(address)) {
    throw new WalletUnavailableError(
      'La wallet devolvió una dirección de Stellar inválida. Revisa que estés en Testnet.',
    );
  }
  return address;
}

async function readProviderAddress(provider: InjectedStellarProvider): Promise<string> {
  if (provider.getAddress) {
    const result = await provider.getAddress();
    const providerError = extractProviderErrorMessage(result);
    if (providerError) {
      throw new WalletUnavailableError(providerError);
    }
    if (typeof result === 'string' && result.trim().length > 0) {
      return normalizeWalletAddress(result);
    }
    if (isRecord(result) && typeof result.address === 'string' && result.address.trim().length > 0) {
      return normalizeWalletAddress(result.address);
    }
  }
  if (provider.getPublicKey) {
    const result = await provider.getPublicKey();
    const providerError = extractProviderErrorMessage(result);
    if (providerError) {
      throw new WalletUnavailableError(providerError);
    }
    if (typeof result === 'string' && result.trim().length > 0) {
      return normalizeWalletAddress(result);
    }
    if (isRecord(result) && typeof result.publicKey === 'string' && result.publicKey.trim().length > 0) {
      return normalizeWalletAddress(result.publicKey);
    }
  }
  throw new WalletUnavailableError(
    'La wallet no devolvió una dirección pública. Autoriza la conexión en Varial/Freighter.',
  );
}

function normalizeNetworkName(value: unknown): StellarNetwork | null {
  if (typeof value !== 'string') {
    return null;
  }
  const normalized = value.trim().toUpperCase();
  if (
    normalized === 'PUBLIC' ||
    normalized === 'MAINNET' ||
    normalized.includes('PUBLIC GLOBAL STELLAR NETWORK')
  ) {
    return 'PUBLIC';
  }
  if (
    normalized === 'TESTNET' ||
    normalized === 'TEST' ||
    normalized.includes('TEST SDF NETWORK')
  ) {
    return 'TESTNET';
  }
  return null;
}

function pickNetworkFromValue(value: unknown): StellarNetwork | null {
  if (typeof value === 'string') {
    return normalizeNetworkName(value);
  }
  if (!isRecord(value)) {
    return null;
  }
  for (const key of ['network', 'networkPassphrase', 'networkName', 'passphrase']) {
    const found = normalizeNetworkName(value[key]);
    if (found) {
      return found;
    }
  }
  return null;
}

async function readProviderNetwork(
  provider: InjectedStellarProvider,
): Promise<StellarNetwork | null> {
  if (provider.getNetworkDetails) {
    try {
      const details = await provider.getNetworkDetails();
      const found = pickNetworkFromValue(details);
      if (found) {
        return found;
      }
    } catch {
      // Fall through to getNetwork/network property.
    }
  }
  if (provider.getNetwork) {
    try {
      const network = await provider.getNetwork();
      const found = pickNetworkFromValue(network);
      if (found) {
        return found;
      }
    } catch {
      // Fall through to static network property.
    }
  }
  return pickNetworkFromValue(provider.network);
}

async function assertExpectedNetwork(
  provider: InjectedStellarProvider,
  expected: StellarNetwork,
): Promise<void> {
  const detected = await readProviderNetwork(provider);
  if (!detected || detected === expected) {
    return;
  }
  if (expected === 'TESTNET' && detected === 'PUBLIC') {
    throw new WalletUnavailableError(
      'Tu wallet está en Mainnet. Cambia Varial/Freighter a Testnet y vuelve a intentar.',
    );
  }
  if (expected === 'PUBLIC' && detected === 'TESTNET') {
    throw new WalletUnavailableError(
      'Tu wallet está en Testnet. Cambia Varial/Freighter a Mainnet y vuelve a intentar.',
    );
  }
}

function readableWalletError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const message = raw.trim();
  if (!message) {
    return 'No pudimos conectar la wallet. Abre Varial/Freighter e inténtalo de nuevo.';
  }
  if (/user reject|denied|declined|cancel/i.test(message)) {
    return 'Cancelaste la autorización en la wallet. Vuelve a intentar y aprueba la conexión.';
  }
  if (message.startsWith('Tu wallet está en') || message.startsWith('La wallet')) {
    return message;
  }
  return `No pudimos conectar la wallet: ${message}`;
}

function parseSignedXdr(result: unknown): string {
  const providerError = extractProviderErrorMessage(result);
  if (providerError) {
    throw new WalletUnavailableError(providerError);
  }
  if (typeof result === 'string' && result.trim().length > 0) {
    return result.trim();
  }
  if (isRecord(result)) {
    for (const key of ['signedTxXdr', 'signedXdr', 'xdr']) {
      const candidate = result[key];
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        return candidate.trim();
      }
    }
  }
  throw new WalletUnavailableError('La wallet no devolvió una transacción firmada.');
}

export class StellarWalletService implements WalletService {
  private readonly demoMode: boolean;
  private readonly network: StellarNetwork;
  private readonly demoAddress: string;
  private connection: WalletConnectionResult | null = null;
  private provider: InjectedStellarProvider | null = null;
  private resolvedProvider: InjectedStellarProvider | null = null;

  constructor(options: StellarWalletOptions = {}) {
    const config = getStellarConfig();
    this.demoMode = options.demoMode ?? config.demoMode;
    this.network = options.network ?? config.network;
    this.demoAddress = options.demoAddress ?? DEMO_WALLET_ADDRESS;
  }

  async isAvailable(): Promise<boolean> {
    if (this.demoMode) {
      return true;
    }
    return (await this.resolveProvider()) !== null;
  }

  private async resolveProvider(): Promise<InjectedStellarProvider | null> {
    if (this.provider) {
      return this.provider;
    }
    if (this.resolvedProvider) {
      return this.resolvedProvider;
    }
    const detected = await detectProvider();
    if (detected) {
      this.resolvedProvider = detected;
    }
    return detected;
  }

  async connect(): Promise<WalletConnectionResult> {
    const provider = await this.resolveProvider();
    if (provider) {
      try {
        let accessAddress: string | null = null;
        if (provider.requestAccess) {
          const access = await provider.requestAccess();
          const accessError = extractProviderErrorMessage(access);
          if (accessError) {
            throw new WalletUnavailableError(accessError);
          }
          if (typeof access === 'string' && access.trim().length > 0) {
            accessAddress = normalizeWalletAddress(access);
          } else if (isRecord(access)) {
            const candidate = access.address ?? access.publicKey;
            if (typeof candidate === 'string' && candidate.trim().length > 0) {
              accessAddress = normalizeWalletAddress(candidate);
            }
          }
        }
        await assertExpectedNetwork(provider, this.network);
        const address = accessAddress ?? (await readProviderAddress(provider));
        this.provider = provider;
        this.connection = { address, network: this.network, isSimulated: false };
        return this.connection;
      } catch (error) {
        throw new WalletUnavailableError(readableWalletError(error));
      }
    }

    if (this.demoMode) {
      this.provider = null;
      this.connection = { address: this.demoAddress, network: this.network, isSimulated: true };
      return this.connection;
    }

    throw new WalletUnavailableError(
      'No detectamos Varial ni Freighter. Instala la extensión de wallet para Stellar Testnet, recarga la página y vuelve a intentar.',
    );
  }

  async disconnect(): Promise<void> {
    this.connection = null;
    this.provider = null;
    this.resolvedProvider = null;
  }

  async getConnection(): Promise<WalletConnectionResult | null> {
    return this.connection;
  }

  /** True only when the current connection is a demo fallback. */
  isSimulatedConnection(): boolean {
    return this.connection?.isSimulated ?? false;
  }

  /**
   * Sign an XDR transaction with the injected extension (used by Trustless Work
   * escrow flows in real mode).
   */
  async signTransaction(xdr: string): Promise<string> {
    const provider = this.provider ?? (await this.resolveProvider());
    if (!provider) {
      throw new WalletUnavailableError(
        'Signing requires a connected Varial/Freighter extension; demo mode only simulates.',
      );
    }
    if (!provider.signTransaction) {
      throw new WalletUnavailableError(
        'La wallet detectada no permite firmar transacciones. Actualiza Varial/Freighter.',
      );
    }
    try {
      await assertExpectedNetwork(provider, this.network);
      const result = await provider.signTransaction(xdr, {
        networkPassphrase: getStellarNetworkPassphrase(this.network),
        address: this.connection?.address,
      });
      return parseSignedXdr(result);
    } catch (error) {
      throw new WalletUnavailableError(readableWalletError(error));
    }
  }
}

export function createWalletService(options?: StellarWalletOptions): StellarWalletService {
  return new StellarWalletService(options);
}
