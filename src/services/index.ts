import { DEFAULT_USDC_TO_COP_RATE, resolveUsdcToCopRate } from '../domain/currency';
import { InMemoryDataRepository } from './memoryRepository';
import {
  createSupabaseRepository,
  isSupabaseConfigured as checkSupabaseConfiguration,
  type RedSolidariaRepository,
} from './supabase';
import { getStellarConfig, readEnvString } from './stellar/config';
import { createEscrowService } from './stellar/escrow';
import { createSealService } from './stellar/seal';
import { createWalletService } from './stellar/wallet';

export const isDemoMode = getStellarConfig().demoMode;
export const isSupabaseConfigured = checkSupabaseConfiguration();

export const repository: RedSolidariaRepository = isSupabaseConfigured
  ? createSupabaseRepository()
  : new InMemoryDataRepository();

export const walletService = createWalletService({ demoMode: isDemoMode });
export const escrowService = createEscrowService({ demoMode: isDemoMode });
export const sealService = createSealService({
  demoMode: isDemoMode,
  persistence: repository,
});

const configuredRate = readEnvString('VITE_USDC_TO_COP_RATE');
export const usdcToCopRate = resolveUsdcToCopRate(
  configuredRate === undefined ? DEFAULT_USDC_TO_COP_RATE : Number(configuredRate),
);

export const isSimulated =
  repository.isSimulated || isDemoMode || escrowService.isSimulated();
