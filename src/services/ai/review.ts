import {
  createEvidenceReviewService,
  type EvidenceReviewInput,
  type EvidenceReviewOptions,
  type EvidenceReviewResult,
} from './evidenceReview';

export interface AiReviewService {
  reviewEvidence(input: EvidenceReviewInput): Promise<EvidenceReviewResult>;
}

export function createAiReviewService(options?: EvidenceReviewOptions): AiReviewService {
  const service = createEvidenceReviewService(options);
  return {
    reviewEvidence: (input) => service.reviewEvidence(input),
  };
}
