/**
 * Pure SHA-256 helpers backed by the Web Crypto API.
 * The 64-char lowercase hex output matches the `milestone_evidences.sha256_hash`
 * check constraint and is the only file reference allowed on-chain.
 */

const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;

export function isSha256Hex(value: unknown): value is string {
  return typeof value === 'string' && SHA256_HEX_PATTERN.test(value);
}

export function assertSha256Hex(value: unknown, label = 'hash'): string {
  if (!isSha256Hex(value)) {
    throw new Error(`${label} must be a lowercase 64-character SHA-256 hex string.`);
  }
  return value;
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is not available in this environment.');
  }
  return subtle;
}

function toHex(bytes: Uint8Array): string {
  let hex = '';
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

function toBytes(input: BufferSource): Uint8Array {
  if (input instanceof Uint8Array) {
    return input;
  }
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  return new Uint8Array(input);
}

/** SHA-256 of a UTF-8 string or binary buffer, as 64 lowercase hex chars. */
export async function sha256Hex(input: string | BufferSource): Promise<string> {
  const subtle = getSubtle();
  const source = typeof input === 'string' ? new TextEncoder().encode(input) : input;

  // Copy into a fresh ArrayBuffer so SharedArrayBuffer-backed views are accepted.
  const view = toBytes(source);
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  const digest = await subtle.digest('SHA-256', copy.buffer as ArrayBuffer);
  return toHex(new Uint8Array(digest));
}

/** SHA-256 of a browser File/Blob, as 64 lowercase hex chars. */
export async function sha256FileHex(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  return sha256Hex(buffer);
}
