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

export const SEED_ORGANIZATION_ID = 'a1000000-0000-4000-8000-000000000001';
export const SEED_CAMPAIGN_ID = 'c1000000-0000-4000-8000-000000000001';

export const SEED_SEAL: SealStatus = {
  state: 'ISSUED',
  issuedAt: '2026-11-18T15:40:00.000Z',
  txHash: 'DEMO-SEAL-TX-0001',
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
  milestoneId: 'd1000000-0000-4000-8000-000000000002',
  storagePath:
    'c1000000-0000-4000-8000-000000000001/d1000000-0000-4000-8000-000000000002/factura_tambores_hito2.pdf',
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
    id: 'd1000000-0000-4000-8000-000000000001',
    campaignId: SEED_CAMPAIGN_ID,
    order: 1,
    title: 'Hito 1',
    deliverable: 'Compra de instrumentos y adecuación del espacio de ensayo.',
    amountCop: 500_000,
    amountUsdc: copToUsdc(500_000),
    status: 'RELEASED',
    releasedAt: '2026-11-28T18:10:00.000Z',
    txHash: 'DEMO-TX-M1-0001',
  },
  {
    id: 'd1000000-0000-4000-8000-000000000002',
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
    id: 'd1000000-0000-4000-8000-000000000003',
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
  title: 'Tambores y sonido — Colectivo infantil de danza y reciclaje',
  summary: 'Instrumentos y vestuario hechos con material reciclado para el colectivo infantil de danza.',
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
    id: 'e1000000-0000-4000-8000-000000000001',
    campaignId: SEED_CAMPAIGN_ID,
    amountCop: 500_000,
    amountUsdc: copToUsdc(500_000),
    txHash: 'DEMO-TX-DON-0001',
    certificateId: 'e1000000-0000-4000-8000-000000000001',
    createdAt: '2026-12-01T17:30:00.000Z',
  },
  {
    id: 'e1000000-0000-4000-8000-000000000002',
    campaignId: SEED_CAMPAIGN_ID,
    amountCop: 250_000,
    amountUsdc: copToUsdc(250_000),
    txHash: 'DEMO-TX-DON-0002',
    createdAt: '2026-12-02T17:30:00.000Z',
  },
];

export const SEED_TRANSPARENCY_SUMMARY: TransparencySummary = {
  totalRaisedCop: 750_000,
  totalRaisedUsdc: copToUsdc(750_000),
  totalReleasedCop: 500_000,
  totalReleasedUsdc: copToUsdc(500_000),
  totalInCustodyCop: 250_000,
  totalInCustodyUsdc: copToUsdc(250_000),
  activeCampaigns: 1,
  releasedMilestones: 1,
};
