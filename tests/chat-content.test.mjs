import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalChatFields, chapterPrivacyNeedles, sanitizeChapterTwo } from '../scripts/lib/chat-content.mjs';
import { createChatFixture } from './chat-fixture.mjs';

test('chapter sanitizer includes only gameplay fields and drops evidence even when nested', () => {
  const source = createChatFixture();
  source.rawExport = 'NEVER EXPORT PRIVATE TRANSCRIPT';
  source.words.rounds[0].memory.sourceEvidence = 'NEVER EXPORT PRIVATE TRANSCRIPT';
  source.archive.items[0].sourceFilename = 'private-source.zip';
  const chapter = sanitizeChapterTwo(source);
  assert.equal(JSON.stringify(chapter).includes('NEVER EXPORT'), false);
  assert.equal(JSON.stringify(chapter).includes('private-source.zip'), false);
  assert.notEqual(chapter.words.rounds[0].answer, source.words.rounds[0].answer);
  assert.equal(source.rawExport, 'NEVER EXPORT PRIVATE TRANSCRIPT');
});

test('chapter sanitizer rejects malformed content and inconsistent count answers', () => {
  const source = createChatFixture();
  source.words.rounds = [];
  assert.throws(() => sanitizeChapterTwo(source));
  const wrongAnswer = createChatFixture();
  wrongAnswer.sort.cards[0].answer = 0;
  assert.throws(() => sanitizeChapterTwo(wrongAnswer));
  const quote = createChatFixture();
  quote.sort.cards[0] = { mode: 'quote', phrase: 'A fictional quote.', answer: 0, counts: [99, 99], memory: quote.sort.cards[0].memory };
  assert.equal(sanitizeChapterTwo(quote).sort.cards[0].counts, undefined);
});

test('chapter privacy needles include reviewed prose, evidence, people and source names without generic one-word labels', () => {
  const chapter2 = createChatFixture();
  const review = { chapter2, evidence: [{ text: 'A private evidence sentence.', kind: 'verbatim' }],
    source: { archiveBasename: 'synthetic-source.zip', senderMap: { 'Person A': 'Person A', 'You': 'Person B' } }, policy: { extraPrivacyTerms: ['Paperbird'] } };
  const needles = chapterPrivacyNeedles(review);
  for (const expected of ['fictional drawer', 'a private evidence sentence.', 'person a', 'person b', 'synthetic-source.zip', 'paperbird', 'counts:[3,3]']) assert.ok(needles.includes(expected));
  for (const excluded of ['you', 'paper', 'blue', 'verbatim', 'case', 'bag']) assert.equal(needles.includes(excluded), false);
});

test('selected dates and short answer fields are private without blocking generic words or unrelated range metadata', () => {
  const review = { chapter2: createChatFixture(), evidence: [{ date: '2025-06-18' }],
    source: { archiveBasename: 'synthetic-source.zip', rangeStart: '2025-01-01', rangeEnd: '2025-12-31' }, policy: {} };
  const needles = chapterPrivacyNeedles(review);
  for (const expected of ['2025-06-14', '2025-06-18', 'phrase:"paper"', '"phrase":"paper"', 'answer:["blue"]', 'answer:"blue"']) assert.ok(needles.includes(expected));
  for (const excluded of ['2025-01-01', '2025-12-31', 'paper', 'blue']) assert.equal(needles.includes(excluded), false);
  assert.deepEqual(canonicalChatFields('const label = "paper";'), []);
  assert.deepEqual(canonicalChatFields('({ phrase : "paper", "counts" : [ 3,\n 3 ], answer: [\'blue\'] })'), ['phrase:"paper"', 'counts:[3,3]', 'answer:["blue"]']);
  assert.deepEqual(canonicalChatFields('({ \'phrase\' : \'paper\', answer: "blue" })'), ['phrase:"paper"', 'answer:"blue"']);
});
