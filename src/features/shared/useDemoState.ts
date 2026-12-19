import { useCallback, useState } from 'react';
import {
  SEED_CAMPAIGN,
  SEED_DONATIONS,
  SEED_TRANSPARENCY_SUMMARY,
  roundUsdc,
  usdcToCop,
  type Campaign,
  type Donation,
  type TransparencySummary,
} from '../../domain';

/**
 * Temporary local demo state backed by the domain seed data.
 *
 * It never calls Supabase or Stellar. A future integration checkpoint can
 * replace this hook with adapter calls from `src/services/` without changing
 * the feature views.
 */

function createLocalId(prefix: string): string {
  const randomPart =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${randomPart}`;
}

function createMockTxHash(): string {
  const bytes = new Uint8Array(32);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  return '0'.repeat(64);
}

function cloneSeedCampaign(): Campaign {
  return {
    ...SEED_CAMPAIGN,
    milestones: SEED_CAMPAIGN.milestones.map((milestone) => ({ ...milestone })),
  };
}

export interface DemoState {
  campaign: Campaign;
  summary: TransparencySummary;
  donations: Donation[];
  /** Record a local simulated USDC donation and update campaign/summary totals. */
  recordDonation: (amountUsdc: number) => Donation;
}

export function useDemoState(): DemoState {
  const [campaign, setCampaign] = useState<Campaign>(cloneSeedCampaign);
  const [summary, setSummary] = useState<TransparencySummary>(() => ({
    ...SEED_TRANSPARENCY_SUMMARY,
  }));
  const [donations, setDonations] = useState<Donation[]>(() =>
    SEED_DONATIONS.map((donation) => ({ ...donation })),
  );

  const recordDonation = useCallback((amountUsdc: number): Donation => {
    const safeUsdc = roundUsdc(amountUsdc);

    if (!Number.isFinite(safeUsdc) || safeUsdc <= 0) {
      throw new Error('Donation amount must be greater than zero');
    }

    const amountCop = usdcToCop(safeUsdc);
    const now = new Date();
    const donation: Donation = {
      id: createLocalId('don'),
      campaignId: SEED_CAMPAIGN.id,
      donorAlias: 'Amigo de Renova',
      amountCop,
      amountUsdc: safeUsdc,
      txHash: createMockTxHash(),
      certificateId: `RS-${now.getFullYear()}-${String(now.getTime()).slice(-6)}`,
      createdAt: now.toISOString(),
    };

    setCampaign((current) => ({
      ...current,
      raisedCop: current.raisedCop + amountCop,
      raisedUsdc: roundUsdc(current.raisedUsdc + safeUsdc),
    }));

    setSummary((current) => ({
      ...current,
      totalRaisedCop: current.totalRaisedCop + amountCop,
      totalRaisedUsdc: roundUsdc(current.totalRaisedUsdc + safeUsdc),
      totalInCustodyCop: current.totalInCustodyCop + amountCop,
      totalInCustodyUsdc: roundUsdc(current.totalInCustodyUsdc + safeUsdc),
    }));

    setDonations((current) => [...current, donation]);

    return donation;
  }, []);

  return { campaign, summary, donations, recordDonation };
}
