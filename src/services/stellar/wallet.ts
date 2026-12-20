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
  'varial',
  'varialWallet',
  'varialApi',
  'varialWalletApi',
] as const;

function getInjectedProvider(): InjectedStellarProvider | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const scope = window as unknown as UnknownRecord;
  for (const key of PROVIDER_KEYS) {
    const candidate = scope[key];
    if (!isRecord(candidate)) {
      continue;
    }
    const hasAddress =
      typeof candidate.getAddress === 'function' || typeof candidate.getPublicKey === 'function';
    const hasAccess = typeof candidate.requestAccess === 'function';
    if (hasAddress || hasAccess) {
      return candidate as unknown as InjectedStellarProvider;
    }
  }
  return null;
}

async function readProviderAddress(provider: InjectedStellarProvider): Promise<string> {
  if (provider.getAddress) {
    const result = await provider.getAddress();
    if (typeof result === 'string' && result.trim().length > 0) {
      return result.trim();
    }
    if (isRecord(result) && typeof result.address === 'string' && result.address.trim().length > 0) {
      return result.address.trim();
    }
  }
  if (provider.getPublicKey) {
    const result = await provider.getPublicKey();
    if (typeof result === 'string' && result.trim().length > 0) {
      return result.trim();
    }
  }
  throw new Error('The Stellar wallet did not return a public address.');
}

function parseSignedXdr(result: unknown): string {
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
  throw new Error('The Stellar wallet did not return a signed transaction.');
}

export class StellarWalletService implements WalletService {
  private readonly demoMode: boolean;
  private readonly network: StellarNetwork;
  private readonly demoAddress: string;
  private connection: WalletConnectionResult | null = null;
  private provider: InjectedStellarProvider | null = null;

  constructor(options: StellarWalletOptions = {}) {
    const config = getStellarConfig();
    this.demoMode = options.demoMode ?? config.demoMode;
    this.network = options.network ?? config.network;
    this.demoAddress = options.demoAddress ?? DEMO_WALLET_ADDRESS;
  }

  async isAvailable(): Promise<boolean> {
    return getInjectedProvider() !== null || this.demoMode;
  }

  async connect(): Promise<WalletConnectionResult> {
    const provider = getInjectedProvider();
    if (provider) {
      try {
        if (provider.requestAccess) {
          await provider.requestAccess();
        }
        const address = await readProviderAddress(provider);
        this.provider = provider;
        this.connection = { address, network: this.network, isSimulated: false };
        return this.connection;
      } catch (error) {
        if (!this.demoMode) {
          const reason = error instanceof Error ? error.message : 'unknown error';
          throw new WalletUnavailableError(`Wallet connection failed: ${reason}`);
        }
      }
    }

    if (this.demoMode) {
      this.provider = null;
      this.connection = { address: this.demoAddress, network: this.network, isSimulated: true };
      return this.connection;
    }

    throw new WalletUnavailableError(
      'No Varial/Freighter wallet extension was detected and demo mode is disabled.',
    );
  }

  async disconnect(): Promise<void> {
    this.connection = null;
    this.provider = null;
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
    const provider = this.provider ?? getInjectedProvider();
    if (!provider) {
      throw new WalletUnavailableError(
        'Signing requires a connected Varial/Freighter extension; demo mode only simulates.',
      );
    }
    if (!provider.signTransaction) {
      throw new WalletUnavailableError('The detected wallet does not expose signTransaction.');
    }
    const result = await provider.signTransaction(xdr, {
      networkPassphrase: getStellarNetworkPassphrase(this.network),
      address: this.connection?.address,
    });
    return parseSignedXdr(result);
  }
}

export function createWalletService(options?: StellarWalletOptions): StellarWalletService {
  return new StellarWalletService(options);
}
