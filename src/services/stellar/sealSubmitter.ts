/**
 * Real Stellar Testnet submitter for the Renova Seal.
 *
 * The seal transaction is built locally as a Stellar XDR v1 envelope with a
 * single `manageData` operation (`renova_seal` = technical memo hash) plus the
 * memo hash itself. The connected browser wallet signs it and Horizon submits
 * it. Only technical values are included: organization UUID, SHA-256 hash and
 * ISO timestamp; no personal data ever reaches the transaction.
 *
 * No Stellar SDK dependency is required: the small XDR encoder, StrKey decoder
 * and CRC16 check live in this file.
 */

import type { StellarNetwork } from './config';
import { assertSha256Hex } from './hash';
import type { SealTxPayload, SealTxSubmitter } from './seal';

export interface SealSignerPort {
  getAddress(): Promise<string | null> | string | null;
  signTransaction(xdr: string): Promise<string>;
}

export interface SealHttpResponse {
  status: number;
  ok: boolean;
  body: unknown;
}

export interface SealHttpInit {
  method: string;
  headers: Record<string, string>;
  body?: string;
}

export type SealFetch = (url: string, init: SealHttpInit) => Promise<SealHttpResponse>;

export interface StellarSealSubmitterOptions {
  network?: StellarNetwork;
  horizonUrl?: string;
  signer: SealSignerPort;
  fetchImpl?: SealFetch;
  /** Transaction fee in stroops (default 100000 = 0.01 XLM). */
  feeStroops?: number;
}

export class SealSubmitterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SealSubmitterError';
  }
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const ED25519_PUBLIC_KEY_VERSION = 6 << 3; // 0x30
const DEFAULT_FEE_STROOPS = 100_000;
const STELLAR_TX_HASH_PATTERN = /^[0-9a-f]{64}$/i;
const PLAIN_SHA256_PATTERN = /^[0-9a-f]{64}$/i;

/** Accept only a plain 64-char SHA-256 hex string (never `0x...`). */
function normalizePlainSha256(value: string, fieldName: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith('0x') || trimmed.startsWith('0X') || !PLAIN_SHA256_PATTERN.test(trimmed)) {
    throw new SealSubmitterError(
      `${fieldName} must be a 64-character SHA-256 hex string without the 0x prefix.`,
    );
  }
  return trimmed.toLowerCase();
}

function horizonUrlFor(network: StellarNetwork): string {
  return network === 'PUBLIC'
    ? 'https://horizon.stellar.org'
    : 'https://horizon-testnet.stellar.org';
}

const defaultFetch: SealFetch = async (url, init) => {
  const response = await fetch(url, init);
  const text = await response.text();
  let body: unknown = null;
  if (text.length > 0) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, ok: response.ok, body };
};

function base32Decode(input: string): Uint8Array {
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of input) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) {
      throw new SealSubmitterError('Invalid base32 character in Stellar address.');
    }
    value = (value << 5) | index;
    bits += 5;
    while (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 0xff);
    }
    value &= (1 << bits) - 1;
  }
  return Uint8Array.from(bytes);
}

function crc16Xmodem(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc & 0xffff;
}

/** Decode a G... Stellar public key into its raw 32-byte ed25519 key. */
export function decodeStellarPublicKey(address: string): Uint8Array {
  const trimmed = address.trim().toUpperCase();
  if (trimmed.length !== 56) {
    throw new SealSubmitterError('Stellar address must be a 56-character G... public key.');
  }
  const decoded = base32Decode(trimmed);
  if (decoded.length !== 35) {
    throw new SealSubmitterError('Stellar address has an invalid decoded length.');
  }
  if (decoded[0] !== ED25519_PUBLIC_KEY_VERSION) {
    throw new SealSubmitterError('Stellar address is not an ed25519 public key.');
  }
  const payload = decoded.slice(0, 33);
  const expectedChecksum = decoded[33] | (decoded[34] << 8);
  if (crc16Xmodem(payload) !== expectedChecksum) {
    throw new SealSubmitterError('Stellar address checksum is invalid.');
  }
  return decoded.slice(1, 33);
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

class XdrWriter {
  private readonly bytes: number[] = [];

  writeUInt32(value: number): void {
    this.bytes.push(
      (value >>> 24) & 0xff,
      (value >>> 16) & 0xff,
      (value >>> 8) & 0xff,
      value & 0xff,
    );
  }

  writeInt64(value: bigint): void {
    const normalized = BigInt.asUintN(64, value);
    for (let shift = 56n; shift >= 0n; shift -= 8n) {
      this.bytes.push(Number((normalized >> shift) & 0xffn));
    }
  }

  private pad(): void {
    while (this.bytes.length % 4 !== 0) {
      this.bytes.push(0);
    }
  }

  writeFixed(data: Uint8Array): void {
    for (const byte of data) {
      this.bytes.push(byte);
    }
    this.pad();
  }

  writeVarOpaque(data: Uint8Array): void {
    this.writeUInt32(data.length);
    this.writeFixed(data);
  }

  writeString(value: string): void {
    this.writeVarOpaque(new TextEncoder().encode(value));
  }

  toUint8Array(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  const btoaFn = (globalThis as unknown as { btoa?: (input: string) => string }).btoa;
  if (typeof btoaFn !== 'function') {
    throw new SealSubmitterError('Base64 encoder is not available in this environment.');
  }
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoaFn(binary);
}

export interface BuildSealXdrInput {
  sourceAddress: string;
  /** Account sequence number already incremented by 1. */
  sequence: bigint;
  /** 64-char lowercase SHA-256 hex. */
  memoHash: string;
  feeStroops?: number;
}

/**
 * Build an unsigned Stellar transaction envelope (base64 XDR):
 * - EnvelopeType ENVELOPE_TYPE_TX (2)
 * - Memo MEMO_HASH = memoHash
 * - One ManageData operation `renova_seal` = 32 raw bytes of memoHash
 */
export function buildSealTransactionXdr(input: BuildSealXdrInput): string {
  const sourceKey = decodeStellarPublicKey(input.sourceAddress);
  assertSha256Hex(input.memoHash, 'seal.memoHash');
  const memoHex = normalizePlainSha256(input.memoHash, 'seal.memoHash');
  const memoBytes = hexToBytes(memoHex);
  const writer = new XdrWriter();

  // TransactionEnvelope discriminator: ENVELOPE_TYPE_TX = 2
  writer.writeUInt32(2);
  // MuxedAccount: KEY_TYPE_ED25519 = 0 + 32-byte key
  writer.writeUInt32(0);
  writer.writeFixed(sourceKey);
  // Transaction.fee (stroops)
  writer.writeUInt32(input.feeStroops ?? DEFAULT_FEE_STROOPS);
  // Transaction.seqNum
  writer.writeInt64(input.sequence);
  // Preconditions: PRECOND_NONE = 0
  writer.writeUInt32(0);
  // Memo: MEMO_HASH = 3 + 32-byte hash
  writer.writeUInt32(3);
  writer.writeFixed(memoBytes);
  // Operations array: one ManageData operation
  writer.writeUInt32(1);
  // Operation.sourceAccount optional pointer: absent = 0
  writer.writeUInt32(0);
  // OperationType: MANAGE_DATA = 10
  writer.writeUInt32(10);
  // ManageDataOp.dataName
  writer.writeString('renova_seal');
  // ManageDataOp.dataValue optional present = 1 + opaque<64>
  writer.writeUInt32(1);
  writer.writeVarOpaque(memoBytes);
  // Transaction.ext v=0
  writer.writeUInt32(0);
  // TransactionV1Envelope.signatures empty array (wallet adds signature)
  writer.writeUInt32(0);

  return bytesToBase64(writer.toUint8Array());
}

function extractErrorMessage(body: unknown): string | null {
  if (typeof body === 'string' && body.trim().length > 0) {
    return body.trim();
  }
  if (typeof body !== 'object' || body === null) {
    return null;
  }
  const record = body as Record<string, unknown>;
  for (const key of ['detail', 'title', 'message', 'error']) {
    const candidate = record[key];
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return null;
}

export class StellarSealSubmitter implements SealTxSubmitter {
  private readonly horizonUrl: string;
  private readonly signer: SealSignerPort;
  private readonly fetchImpl: SealFetch;
  private readonly feeStroops: number;

  constructor(options: StellarSealSubmitterOptions) {
    const network = options.network ?? 'TESTNET';
    this.horizonUrl = (options.horizonUrl ?? horizonUrlFor(network)).replace(/\/+$/, '');
    this.signer = options.signer;
    this.fetchImpl = options.fetchImpl ?? defaultFetch;
    this.feeStroops = options.feeStroops ?? DEFAULT_FEE_STROOPS;
  }

  async submitSealTransaction(payload: SealTxPayload): Promise<{ txHash: string }> {
    assertSha256Hex(payload.memoHash, 'seal.memoHash');
    const memoHash = normalizePlainSha256(payload.memoHash, 'seal.memoHash');
    const address = (await this.signer.getAddress())?.trim();
    if (!address) {
      throw new SealSubmitterError(
        'Para emitir el Sello Renova en Testnet necesitas conectar Varial o Freighter.',
      );
    }
    decodeStellarPublicKey(address);

    const accountBody = await this.request('GET', `/accounts/${encodeURIComponent(address)}`);
    const sequenceValue =
      typeof accountBody === 'object' && accountBody !== null
        ? (accountBody as Record<string, unknown>).sequence
        : undefined;
    let currentSequence: bigint;
    try {
      currentSequence = BigInt(String(sequenceValue));
    } catch {
      throw new SealSubmitterError('Horizon did not return a valid account sequence.');
    }

    const unsignedXdr = buildSealTransactionXdr({
      sourceAddress: address,
      sequence: currentSequence + 1n,
      memoHash,
      feeStroops: this.feeStroops,
    });

    let signedXdr = '';
    try {
      signedXdr = (await this.signer.signTransaction(unsignedXdr)).trim();
    } catch (error) {
      throw new SealSubmitterError(
        `No se pudo firmar el Sello Renova en la wallet: ${
          error instanceof Error ? error.message : 'error desconocido'
        }`,
      );
    }
    if (!signedXdr) {
      throw new SealSubmitterError('La wallet devolvió una transacción firmada vacía.');
    }

    const submitBody = await this.request(
      'POST',
      '/transactions',
      `tx=${encodeURIComponent(signedXdr)}`,
    );
    const record =
      typeof submitBody === 'object' && submitBody !== null
        ? (submitBody as Record<string, unknown>)
        : {};
    if (record.successful === false) {
      throw new SealSubmitterError('Horizon reported the seal transaction as unsuccessful.');
    }
    const hash = typeof record.hash === 'string' ? record.hash.trim() : '';
    if (!STELLAR_TX_HASH_PATTERN.test(hash)) {
      throw new SealSubmitterError('Horizon did not return a valid Stellar transaction hash.');
    }
    return { txHash: hash.toLowerCase() };
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    body?: string,
  ): Promise<unknown> {
    const init: SealHttpInit = {
      method,
      headers: {
        'Content-Type':
          method === 'POST' ? 'application/x-www-form-urlencoded' : 'application/json',
      },
    };
    if (body !== undefined) {
      init.body = body;
    }
    let response: SealHttpResponse;
    try {
      response = await this.fetchImpl(`${this.horizonUrl}${path}`, init);
    } catch (error) {
      throw new SealSubmitterError(
        `Horizon request error: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
    if (!response.ok) {
      if (response.status === 404 && method === 'GET' && path.startsWith('/accounts/')) {
        throw new SealSubmitterError(
          'La cuenta de la wallet no está fondeada en Stellar Testnet. Actívala con XLM de prueba (Friendbot) y vuelve a intentar.',
        );
      }
      const message =
        extractErrorMessage(response.body) ??
        `Horizon respondió con estado ${response.status}.`;
      throw new SealSubmitterError(`Horizon Testnet rechazó la solicitud: ${message}`);
    }
    return response.body;
  }
}

export function createStellarSealSubmitter(
  options: StellarSealSubmitterOptions,
): StellarSealSubmitter {
  return new StellarSealSubmitter(options);
}
