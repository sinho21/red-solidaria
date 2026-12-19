/**
 * Mock seed data for the real Renova case.
 *
 * Campaign: "Tambores y sonido" — $1,000,000 COP split into three milestones
 * ($500,000 + $250,000 + $250,000). All records are off-chain UI fixtures; the
 * only technical references that could travel on-chain are UUIDs, amounts,
 * milestone statuses and SHA-256 hashes.
 */

import { copToUsdc } from './currency';
import type {
  Campaign,
  Donation,
  Milestone,
  MilestoneEvidence,
  SealStatus,
  TrainingModule,
  TransparencySummary,
} from './types';

export const SEED_ORGANIZATION_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
export const SEED_CAMPAIGN_ID = 'c9a1f4e2-7b3d-4f6a-9c21-8d5e0b7a4f10';

export const SEED_SEAL: SealStatus = {
  state: 'ISSUED',
  issuedAt: '2026-11-18T15:40:00.000Z',
  txHash: '4f8c2a1d9e7b3f6c0a5d8e2b7c4f1a9d6e3b8c5f2a7d0e4b9c1f6a3d8e5b2c7f',
};

export const SEED_TRAINING_MODULES: TrainingModule[] = [
  {
    id: 'marketing-digital',
    title: 'Marketing Digital',
    description: 'Portafolio, redes y comunicación del colectivo.',
    status: 'COMPLETED',
    completedAt: '2026-10-02T14:00:00.000Z',
  },
  {
    id: 'formulacion',
    title: 'Formulación',
    description: 'Diseño de proyectos y presupuesto por hitos.',
    status: 'COMPLETED',
    completedAt: '2026-10-16T14:00:00.000Z',
  },
  {
    id: 'contabilidad',
    title: 'Contabilidad',
    description: 'Registro claro de ingresos, gastos y evidencias.',
    status: 'COMPLETED',
    completedAt: '2026-10-30T14:00:00.000Z',
  },
];

export const SEED_EVIDENCE: MilestoneEvidence = {
  id: 'b7c6d5e4-f3a2-4b1c-9d8e-7f6a5b4c3d2e',
  milestoneId: 'e2f3a4b5-c6d7-4e8f-9a01-2b3c4d5e6f70',
  storagePath:
    'evidence/c9a1f4e2-7b3d-4f6a-9c21-8d5e0b7a4f10/e2f3a4b5-c6d7-4e8f-9a01-2b3c4d5e6f70/factura_tambores_hito2.pdf',
  fileName: 'factura_tambores_hito2.pdf',
  mimeType: 'application/pdf',
  sha256Hash: 'a8f4c2e19b7d3f605a1c8e4b2d7f9a3c6e0b5d8f2a4c7e1b9d3f6a0c5e8b2d4f',
  aiReview: {
    verdict: 'MATCH',
    summary: 'Factura legible y monto coherente con el Hito 2.',
    checkedAt: '2026-12-12T16:20:00.000Z',
  },
  uploadedAt: '2026-12-12T16:05:00.000Z',
  reviewedAt: '2026-12-12T16:20:00.000Z',
  reviewerId: 'f0e1d2c3-b4a5-4968-8778-99aabbccddee',
};

export const SEED_MILESTONES: Milestone[] = [
  {
    id: 'd1e2f3a4-b5c6-4d7e-8f90-1a2b3c4d5e6f',
    campaignId: SEED_CAMPAIGN_ID,
    order: 1,
    title: 'Hito 1',
    deliverable: 'Compra de instrumentos y adecuación del espacio de ensayo.',
    amountCop: 500_000,
    amountUsdc: copToUsdc(500_000),
    status: 'RELEASED',
    releasedAt: '2026-11-28T18:10:00.000Z',
    txHash: '9b2e5c7a1f4d8e3b6c0a9f2d5e8b1c4a7d3f6e9b2c5a8d1f4e7b0c3a6d9f2e5b',
  },
  {
    id: 'e2f3a4b5-c6d7-4e8f-9a01-2b3c4d5e6f70',
    campaignId: SEED_CAMPAIGN_ID,
    order: 2,
    title: 'Hito 2',
    deliverable: 'Ensayos, vestuario y presentación comunitaria.',
    amountCop: 250_000,
    amountUsdc: copToUsdc(250_000),
    status: 'IN_REVIEW',
    evidenceId: SEED_EVIDENCE.id,
  },
  {
    id: 'f3a4b5c6-d7e8-4f90-a1b2-3c4d5e6f7081',
    campaignId: SEED_CAMPAIGN_ID,
    order: 3,
    title: 'Hito 3',
    deliverable: 'Cierre, informe de resultados y devolución a la comunidad.',
    amountCop: 250_000,
    amountUsdc: copToUsdc(250_000),
    status: 'LOCKED',
  },
];

export const SEED_CAMPAIGN: Campaign = {
  id: SEED_CAMPAIGN_ID,
  organizationId: SEED_ORGANIZATION_ID,
  organizationName: 'Colectivo Tambores y sonido',
  title: 'Tambores y sonido',
  summary: 'Colectivo infantil de danza y reciclaje',
  location: 'Atlántico, Colombia',
  goalCop: 1_000_000,
  goalUsdc: copToUsdc(1_000_000),
  raisedCop: 750_000,
  raisedUsdc: copToUsdc(750_000),
  status: 'ACTIVE',
  seal: SEED_SEAL,
  milestones: SEED_MILESTONES,
  createdAt: '2026-11-20T13:00:00.000Z',
};

export const SEED_DONATIONS: Donation[] = [
  {
    id: '7a6b5c4d-3e2f-4a1b-8c9d-0e1f2a3b4c5d',
    campaignId: SEED_CAMPAIGN_ID,
    donorAlias: 'Amigo de Renova',
    amountCop: 100_000,
    amountUsdc: copToUsdc(100_000),
    txHash: '2c5a8d1f4e7b0c3a6d9f2e5b8c1a4d7f0e3b6c9a2d5f8e1b4c7a0d3f6e9b2c5a',
    certificateId: 'cert-2026-0001',
    createdAt: '2026-12-01T17:30:00.000Z',
  },
];

export const SEED_TRANSPARENCY_SUMMARY: TransparencySummary = {
  totalRaisedCop: 1_000_000,
  totalRaisedUsdc: copToUsdc(1_000_000),
  totalReleasedCop: 500_000,
  totalReleasedUsdc: copToUsdc(500_000),
  totalInCustodyCop: 500_000,
  totalInCustodyUsdc: copToUsdc(500_000),
  activeCampaigns: 1,
  releasedMilestones: 1,
};
