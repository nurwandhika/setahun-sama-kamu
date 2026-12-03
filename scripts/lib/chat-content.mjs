import { validChapterTwo } from '../../src/chapter-two-data.ts';
import { TIE_RULE } from './chat.mjs';

const note = value => ({ date: value.date, speaker: value.speaker, text: value.text, kind: value.kind, context: value.context });

/** Copy only reviewed game fields; source evidence and audit metadata never enter a payload. */
export function sanitizeChapterTwo(value) {
  if (!validChapterTwo(value)) throw new Error('Invalid private chapter content.');
  for (const card of value.sort.cards) {
    if (card.mode !== 'count') continue;
    const [a, b] = card.counts;
    const difference = Math.abs(a - b);
    const tie = difference <= TIE_RULE.absoluteDifferenceAtMost || difference / Math.max(a, b) <= TIE_RULE.relativeDifferenceAtMost;
    if (card.answer !== (tie ? 2 : a > b ? 0 : 1)) throw new Error('Private count answer disagrees with the declared tie rule.');
  }
  const chapter = {
    version: 1, title: value.title, intro: value.intro, people: [...value.people], rangeLabel: value.rangeLabel,
    activities: value.activities.map(item => ({ title: item.title, blurb: item.blurb })),
    words: { rounds: value.words.rounds.map(item => ({ prompt: item.prompt, answer: [...item.answer], chips: [...item.chips], memory: note(item.memory) })) },
    sort: { tieRule: value.sort.tieRule, cards: value.sort.cards.map(item => ({ mode: item.mode, phrase: item.phrase,
      answer: item.answer, ...(item.mode === 'count' ? { counts: [...item.counts] } : {}), memory: note(item.memory) })) },
    story: { scenes: value.story.scenes.map(item => ({ prompt: item.prompt, choices: [...item.choices], answer: item.answer, reply: item.reply, memory: note(item.memory) })) },
    packing: { intro: value.packing.intro, memory: note(value.packing.memory) },
    archive: { items: value.archive.items.map(item => ({ label: item.label, clue: item.clue, connection: item.connection, prop: item.prop, memory: note(item.memory) })), closing: value.archive.closing },
  };
  if (!validChapterTwo(chapter)) throw new Error('Invalid sanitized private chapter content.');
  return chapter;
}

export function chapterPrivacyNeedles(review) {
  const values = new Set();
  const fieldValue = (field, value) => {
    const serialized = JSON.stringify(value).toLowerCase();
    values.add(`${field}:${serialized}`);
    values.add(`"${field}":${serialized}`);
  };
  function collect(value) {
    if (typeof value === 'string') {
      const text = value.trim();
      // Short generic UI labels and single-word choices must not become false positives.
      if (text.length >= 8 && /\s/.test(text)) values.add(text.toLowerCase());
      if (/^\d{4}-\d{2}-\d{2}$/.test(text)) values.add(text);
    } else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object') Object.values(value).forEach(collect);
  }
  collect(review.chapter2);
  collect(review.evidence);
  for (const card of review.chapter2?.sort?.cards || []) {
    fieldValue('phrase', card.phrase);
    if (card.mode === 'count') {
      fieldValue('counts', card.counts);
    }
  }
  for (const round of review.chapter2?.words?.rounds || []) {
    fieldValue('answer', round.answer);
    for (const word of round.answer) fieldValue('answer', word);
  }
  const genericPeople = new Set(['you', 'aku', 'kamu', 'keduanya', 'narator', 'narasi game']);
  for (const person of [...Object.keys(review.source?.senderMap || {}), ...Object.values(review.source?.senderMap || {})]) {
    if (typeof person === 'string' && person.length >= 4 && !genericPeople.has(person.toLowerCase())) values.add(person.toLowerCase());
  }
  for (const term of review.policy?.extraPrivacyTerms || []) {
    if (typeof term !== 'string' || term.trim().length < 4) throw new Error('Invalid private privacy term.');
    values.add(term.trim().toLowerCase());
  }
  if (typeof review.source?.archiveBasename !== 'string' || !review.source.archiveBasename.trim()) {
    throw new Error('Missing private archive provenance.');
  }
  values.add(review.source.archiveBasename.toLowerCase());
  return [...values];
}

/** Normalize only private data fields, leaving generic labels outside those fields alone. */
export function canonicalChatFields(text) {
  const fragments = new Set();
  const stringLiteral = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g;
  const normalizeString = token => {
    if (token.startsWith('"')) return JSON.stringify(JSON.parse(token));
    const body = token.slice(1, -1).replace(/\\'/g, "'").replace(/(?<!\\)"/g, '\\"');
    return JSON.stringify(JSON.parse(`"${body}"`));
  };
  const pattern = /(?:"(phrase|answer|counts)"|'(phrase|answer|counts)'|\b(phrase|answer|counts))\s*:\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\[[^\]]*\])/g;
  for (const match of text.matchAll(pattern)) {
    const field = match[1] || match[2] || match[3];
    try {
      const literal = match[4].replace(stringLiteral, normalizeString);
      const value = JSON.parse(literal);
      const valid = field === 'counts'
        ? Array.isArray(value) && value.every(Number.isInteger)
        : typeof value === 'string' || (Array.isArray(value) && value.every(item => typeof item === 'string'));
      if (valid) fragments.add(`${field}:${JSON.stringify(value)}`.toLowerCase());
    } catch { /* Nonliteral application expressions do not contain a published private value. */ }
  }
  return [...fragments];
}
