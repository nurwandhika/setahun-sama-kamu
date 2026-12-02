import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptPayload, encryptPayload, HEADER_LENGTH, inspectEnvelope } from '../scripts/lib/envelope.mjs';

const password = 'test-only-key-never-used-for-a-real-gift-012345';
const payload = { version: 1, content: { label: 'LOCAL TEST FIXTURE' }, photos: [] };

test('authenticated envelope roundtrips through Web Crypto with unique salt and IV', async () => {
  const first = await encryptPayload(payload, password);
  const second = await encryptPayload(payload, password);
  assert.deepEqual(await decryptPayload(first, password), payload);
  assert.equal(inspectEnvelope(first).fixture, false);
  assert.notDeepEqual(first.slice(9, 25), second.slice(9, 25));
  assert.notDeepEqual(first.slice(25, HEADER_LENGTH), second.slice(25, HEADER_LENGTH));
  assert.equal(Buffer.from(first).includes(Buffer.from('LOCAL TEST FIXTURE')), false);
});

test('wrong passwords and tampered ciphertext cannot decrypt', async () => {
  const encrypted = await encryptPayload(payload, password);
  await assert.rejects(decryptPayload(encrypted, 'wrong-key'));
  const modified = encrypted.slice();
  modified[modified.length - 1] ^= 1;
  await assert.rejects(decryptPayload(modified, password));
});

test('fixture flag is authenticated and cannot be changed to a real package', async () => {
  const fixture = await encryptPayload(payload, password, true);
  assert.equal(inspectEnvelope(fixture).fixture, true);
  fixture[8] = 0;
  await assert.rejects(decryptPayload(fixture, password));
});

test('invalid version, mode, truncated and oversized envelopes fail before KDF work', () => {
  assert.throws(() => inspectEnvelope(new Uint8Array(10)));
  const header = new Uint8Array(60);
  header.set(new TextEncoder().encode('GIFTv001'));
  header[8] = 2;
  assert.throws(() => inspectEnvelope(header));
  header[8] = 0;
  header[0] = 0;
  assert.throws(() => inspectEnvelope(header));
  assert.throws(() => inspectEnvelope(new Uint8Array(21 * 1024 * 1024)));
});
