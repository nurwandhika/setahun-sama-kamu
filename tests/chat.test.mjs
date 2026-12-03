import test from 'node:test';
import assert from 'node:assert/strict';
import { countAliases, decodeChatBytes, normalizePhrase, parseChat, TIE_RULE } from '../scripts/lib/chat.mjs';

test('iOS export parses two senders, AM/PM boundaries, multiline and date-order evidence', () => {
  const parsed = parseChat('\ufeff[8/14/25, 12:01:02 AM] Person A: first\nsecond line\n[8/14/25, 12:34:05\u202fPM] Person B: lunch\n[8/15/25, 1:02:03 PM] Person A: afternoon', { senders: ['Person A', 'Person B'] });
  assert.equal(parsed.dateOrder, 'MDY');
  assert.deepEqual(parsed.senders, ['Person A', 'Person B']);
  assert.equal(parsed.records[0].date, '2025-08-14');
  assert.equal(parsed.records[0].time, '00:01:02');
  assert.equal(parsed.records[0].text, 'first\nsecond line');
  assert.equal(parsed.records[0].endLine, 2);
  assert.equal(parsed.records[1].time, '12:34:05');
  assert.equal(parsed.records[2].time, '13:02:03');
});

test('Android DMY dates, system entries, omitted media, forwards and third parties are excluded', () => {
  const parsed = parseChat('14/8/2025, 09:00 - Messages are encrypted\n14/8/2025, 09:01 - Person A: <Media omitted>\n14/8/2025, 09:02 - Person B: Forwarded\nhello\n14/8/2025, 09:03 - Visitor: hello', { senders: ['Person A', 'Person B'] });
  assert.equal(parsed.dateOrder, 'DMY');
  assert.ok(parsed.records[0].excluded.includes('system'));
  assert.ok(parsed.records[1].excluded.includes('omitted-media-or-system'));
  assert.ok(parsed.records[2].excluded.includes('forwarded-or-quoted'));
  assert.ok(parsed.records[3].excluded.includes('third-party'));
  assert.throws(() => parseChat('[8/9/25, 1:00 PM] Person A: ambiguous'));
  assert.throws(() => parseChat('[2/30/25, 1:00 PM] Person A: impossible', { dateOrder: 'MDY' }));
});

test('UTF-8 BOM and UTF-16 export bytes decode without replacement characters', () => {
  assert.equal(decodeChatBytes(Buffer.from('\ufeffhello\r\nworld')), 'hello\nworld');
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('hello\r\nworld', 'utf16le')]);
  assert.equal(decodeChatBytes(utf16), 'hello\nworld');
  assert.throws(() => decodeChatBytes(Uint8Array.from([0xc3, 0x28])));
});

test('reviewed aliases count whole phrases once per eligible message with predeclared ties', () => {
  const senders = ['Person A', 'Person B'];
  const texts = ['snack snack!', 'SNAAACK?', 'snackable', 'a snack.', 'snack', 'snack', 'snack'];
  const records = texts.map((text, index) => ({ sender: senders[index < 4 ? 0 : 1], text, line: index + 1, date: '2025-08-14', excluded: [] }));
  records.push({ sender: 'Person A', text: 'snack', line: 9, date: '2025-08-14', excluded: ['forwarded-or-quoted'] });
  const [result] = countAliases(records, [{ id: 'snack', aliases: ['snack', 'snaaack'] }], senders);
  assert.deepEqual(result.counts, { 'Person A': 3, 'Person B': 3 });
  assert.equal(result.answer, 'tie');
  assert.equal(result.eligible, true);
  assert.equal(result.evidence.length, 6);
  assert.equal(normalizePhrase('Hello,  WORLD!'), 'hello world');
  assert.deepEqual(TIE_RULE, { absoluteDifferenceAtMost: 2, relativeDifferenceAtMost: 0.20, minimumCombinedHits: 5 });
});

test('near-tie boundaries prevent a narrow split from becoming a trick question', () => {
  const count = (a, b) => countAliases([
    ...Array.from({ length: a }, (_, index) => ({ sender: 'Person A', text: 'snack', line: index + 1, excluded: [] })),
    ...Array.from({ length: b }, (_, index) => ({ sender: 'Person B', text: 'snack', line: a + index + 1, excluded: [] })),
  ], [{ id: 'snack', aliases: ['snack'] }], ['Person A', 'Person B'])[0];
  assert.equal(count(6, 5).answer, 'tie');
  assert.equal(count(20, 16).answer, 'tie');
  assert.equal(count(6, 3).answer, 'Person A');
  assert.equal(count(2, 2).eligible, false);
});

test('sensitive-number, money, exact-location, quoted and attachment entries cannot enter counts', () => {
  const parsed = parseChat([
    '[8/14/25, 1:00 PM] Person A: snack harganya 450',
    '[8/14/25, 1:01 PM] Person A: snack alamat lengkap',
    '[8/14/25, 1:02 PM] Person B: Fwd: snack',
    '[8/14/25, 1:03 PM] Person B: <attached: photo.jpg>',
    '[8/14/25, 1:04 PM] Person A: snack',
  ].join('\n'), { senders: ['Person A', 'Person B'] });
  const [counts] = countAliases(parsed.records, [{ id: 'snack', aliases: ['snack'] }], ['Person A', 'Person B']);
  assert.deepEqual(counts.counts, { 'Person A': 1, 'Person B': 0 });
});
