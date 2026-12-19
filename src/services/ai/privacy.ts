/**
 * Zero-PII guardrails for AI payloads.
 *
 * AI calls are the easiest place to leak personal data by accident, so every
 * adapter validates the payload shape, rejects known personal fields and
 * redacts emails / phones / labelled documents before anything leaves the
 * browser. On-chain payloads are unaffected: they only ever carry UUIDs,
 * amounts and SHA-256 hashes.
 */

export class AiPrivacyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiPrivacyError';
  }
}

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

const LABELED_ID_PATTERN =
  /\b(?:c[eé]dula(?:\s+de\s+ciudadan[ií]a)?|cc|documento|tel[eé]fono|telefono|tel|celular|cel|whatsapp)\b\s*[:#-]?\s*([0-9][0-9\s.+-]{5,}|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi;

/** Fields that must never be forwarded to an AI provider. */
const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  'address',
  'beneficiaryDocument',
  'beneficiaryName',
  'birthDate',
  'cedula',
  'documentNumber',
  'donorDocument',
  'donorEmail',
  'donorName',
  'email',
  'firstName',
  'fullName',
  'homeAddress',
  'lastName',
  'minorName',
  'nationalId',
  'phone',
  'phoneNumber',
  'photo',
  'photoUrl',
  'whatsapp',
]);

/** Rejects payloads that carry known personal fields by key. */
export function assertNoPersonalDataKeys(
  input: Record<string, unknown>,
  label = 'payload',
): void {
  const offenders = Object.keys(input).filter((key) => FORBIDDEN_KEYS.has(key));
  if (offenders.length > 0) {
    throw new AiPrivacyError(
      `${label} must not include personal fields: ${offenders.join(', ')}.`,
    );
  }
}

/** Rejects unexpected fields so adapters only forward technical data. */
export function assertAllowedKeys(
  input: Record<string, unknown>,
  allowed: readonly string[],
  label = 'payload',
): void {
  const offenders = Object.keys(input).filter((key) => !allowed.includes(key));
  if (offenders.length > 0) {
    throw new AiPrivacyError(`${label} has unsupported fields: ${offenders.join(', ')}.`);
  }
}

export interface SanitizedAiText {
  text: string;
  redactions: number;
}

/** Redacts emails, phones and labelled document numbers from free text. */
export function sanitizeAiText(value: string): SanitizedAiText {
  let redactions = 0;
  let text = value.replace(EMAIL_PATTERN, () => {
    redactions += 1;
    return '[redacted]';
  });
  text = text.replace(LABELED_ID_PATTERN, (match: string, tail: string) => {
    redactions += 1;
    const label = match.slice(0, match.length - tail.length);
    return `${label}[redacted]`;
  });
  return { text, redactions };
}

/** Collapses whitespace into a single line and caps the length. */
export function oneLine(value: string, maxLength = 140): string {
  const limit = Math.max(1, Math.floor(maxLength));
  const collapsed = value.replace(/\s+/g, ' ').trim();
  if (collapsed.length <= limit) {
    return collapsed;
  }
  return `${collapsed.slice(0, Math.max(limit - 1, 0)).trimEnd()}…`;
}
