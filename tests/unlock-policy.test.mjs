import test from 'node:test';
import assert from 'node:assert/strict';
import { isCalendarBirthday, readUnlockSecret, unlockKind, unlockSecretNeedles, validateUnlockSecret } from '../scripts/lib/unlock-policy.mjs';
import { decryptPayload, encryptPayload } from '../scripts/lib/envelope.mjs';

const birthdayPolicy = { kind: 'birthday', format: 'DDMMYYYY' };
const syntheticBirthday = '15071997';

test('birthday unlock requires explicit private configuration and keeps the generated default', () => {
  assert.equal(unlockKind(undefined), 'generated');
  assert.equal(unlockKind({ kind: 'generated' }), 'generated');
  assert.equal(unlockKind(birthdayPolicy), 'birthday');
  assert.throws(() => validateUnlockSecret(syntheticBirthday));
  assert.throws(() => validateUnlockSecret(syntheticBirthday, { kind: 'generated' }));
  assert.equal(validateUnlockSecret(syntheticBirthday, birthdayPolicy), 'birthday');
  assert.equal(validateUnlockSecret('synthetic-long-default-key-for-tests-only'), 'generated');
  for (const config of [null, [], {}, { kind: 'birthday' }, { kind: 'birthday', format: 'MMDDYYYY' }, { kind: 'other' }]) {
    assert.throws(() => unlockKind(config));
  }
});

test('birthday values must be eight ASCII digits and real Gregorian calendar dates', () => {
  for (const value of [syntheticBirthday, '29022000', '01010001', '31129999']) assert.equal(isCalendarBirthday(value), true);
  for (const value of ['29021900', '29022001', '31042004', '00012005', '01002005', '01132005',
    '01010000', '1507199', '150719970', '15/07/1997', '１５０７１９９７', ` ${syntheticBirthday}`, `${syntheticBirthday} `]) {
    assert.equal(isCalendarBirthday(value), false);
    assert.throws(() => validateUnlockSecret(value, birthdayPolicy));
  }
});

test('secret files permit a single terminal newline without silently changing secret bytes', () => {
  assert.equal(readUnlockSecret(`${syntheticBirthday}\r\n`), syntheticBirthday);
  assert.equal(readUnlockSecret(`${syntheticBirthday}\n`), syntheticBirthday);
  assert.throws(() => validateUnlockSecret(readUnlockSecret(`${syntheticBirthday}\n\n`), birthdayPolicy));
  assert.throws(() => validateUnlockSecret(readUnlockSecret(` ${syntheticBirthday}\n`), birthdayPolicy));
});

test('birthday privacy needles include whole-date variants but never isolated calendar parts', () => {
  const needles = unlockSecretNeedles(syntheticBirthday, birthdayPolicy);
  for (const value of [syntheticBirthday, '19970715', '15/07/1997', '15-7-1997', '1997-07-15',
    '07/15/1997', '15 juli 1997', '15 july 1997', 'july 15, 1997']) assert.ok(needles.includes(value));
  for (const value of ['15', '07', '7', '1997', 'juli', 'july']) assert.equal(needles.includes(value), false);
});

test('birthday secret uses the same authenticated encryption and rejects a wrong date', async () => {
  const payload = { version: 1, content: { label: 'SYNTHETIC ONLY' }, photos: [] };
  const encrypted = await encryptPayload(payload, syntheticBirthday, true);
  assert.deepEqual(await decryptPayload(encrypted, syntheticBirthday), payload);
  await assert.rejects(decryptPayload(encrypted, '16071997'));
});
