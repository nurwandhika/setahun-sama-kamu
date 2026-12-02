import { webcrypto } from 'node:crypto';

export const MAGIC = new TextEncoder().encode('GIFTv001');
export const ITERATIONS = 600_000;
export const HEADER_LENGTH = 37;
export const MAX_ENVELOPE_BYTES = 20 * 1024 * 1024;

export function inspectEnvelope(input) {
  const bytes = new Uint8Array(input);
  if (bytes.length < HEADER_LENGTH + 16 || bytes.length > MAX_ENVELOPE_BYTES ||
      !MAGIC.every((value, index) => bytes[index] === value) || bytes[8] > 1) {
    throw new Error('Invalid encrypted package.');
  }
  return {
    fixture: bytes[8] === 1,
    header: bytes.slice(0, HEADER_LENGTH),
    salt: bytes.slice(9, 25),
    iv: bytes.slice(25, 37),
    ciphertext: bytes.slice(HEADER_LENGTH),
  };
}

async function deriveKey(passphrase, salt, usage) {
  const material = await webcrypto.subtle.importKey(
    'raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey'],
  );
  return webcrypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, [usage],
  );
}

export async function encryptPayload(payload, passphrase, fixture = false) {
  const header = new Uint8Array(HEADER_LENGTH);
  header.set(MAGIC);
  header[8] = fixture ? 1 : 0;
  header.set(webcrypto.getRandomValues(new Uint8Array(16)), 9);
  header.set(webcrypto.getRandomValues(new Uint8Array(12)), 25);
  const key = await deriveKey(passphrase, header.slice(9, 25), 'encrypt');
  const encrypted = await webcrypto.subtle.encrypt(
    { name: 'AES-GCM', iv: header.slice(25, 37), additionalData: header, tagLength: 128 },
    key, new TextEncoder().encode(JSON.stringify(payload)),
  );
  const output = new Uint8Array(HEADER_LENGTH + encrypted.byteLength);
  output.set(header);
  output.set(new Uint8Array(encrypted), HEADER_LENGTH);
  inspectEnvelope(output);
  return output;
}

export async function decryptPayload(bytes, passphrase) {
  const envelope = inspectEnvelope(bytes);
  const key = await deriveKey(passphrase, envelope.salt, 'decrypt');
  const decrypted = await webcrypto.subtle.decrypt(
    { name: 'AES-GCM', iv: envelope.iv, additionalData: envelope.header, tagLength: 128 },
    key, envelope.ciphertext,
  );
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decrypted));
}
