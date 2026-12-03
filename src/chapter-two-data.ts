export interface MemoryNote {
  date: string;
  speaker: string;
  text: string;
  kind: 'verbatim' | 'paraphrase';
  context: string;
}

export interface ChapterTwoContent {
  version: 1;
  title: string;
  intro: string;
  people: [string, string];
  rangeLabel: string;
  activities: { title: string; blurb: string }[];
  words: { rounds: { prompt: string; answer: string[]; chips: string[]; memory: MemoryNote }[] };
  sort: {
    tieRule: string;
    cards: { mode: 'count' | 'quote'; phrase: string; answer: number; counts?: [number, number]; memory: MemoryNote }[];
  };
  story: { scenes: { prompt: string; choices: string[]; answer: number; reply: string; memory: MemoryNote }[] };
  packing: { intro: string; memory: MemoryNote };
  archive: { items: { label: string; clue: string; connection: string; prop: 'bag' | 'case' | 'setlist'; memory: MemoryNote }[]; closing: string };
}

// Validate an optional chapter before rendering; an older gift remains usable.
export function validChapterTwo(value: unknown): value is ChapterTwoContent {
  if (!value || typeof value !== 'object') return false;
  const v = value as ChapterTwoContent;
  const text = (x: unknown) => typeof x === 'string' && x.trim().length > 0 && x.length <= 4000;
  const note = (x: MemoryNote) => x && [x.date,x.speaker,x.text,x.context].every(text) && ['verbatim','paraphrase'].includes(x.kind);
  return v.version === 1 && [v.title,v.intro,v.rangeLabel].every(text)
    && Array.isArray(v.people) && v.people.length === 2 && v.people.every(text)
    && Array.isArray(v.activities) && v.activities.length === 5 && v.activities.every(x=>x&&text(x.title)&&text(x.blurb))
    && Array.isArray(v.words?.rounds) && v.words.rounds.length === 2 && v.words.rounds.every(x=>x&&text(x.prompt)&&Array.isArray(x.answer)&&x.answer.length>0&&x.answer.length<=8&&x.answer.every(text)&&Array.isArray(x.chips)&&x.chips.length<=12&&x.chips.every(text)&&x.answer.every(word=>x.chips.filter(chip=>chip===word).length>=x.answer.filter(answer=>answer===word).length)&&note(x.memory))
    && text(v.sort?.tieRule) && Array.isArray(v.sort?.cards) && v.sort.cards.length === 3 && v.sort.cards.every(x=>x&&['count','quote'].includes(x.mode)&&text(x.phrase)&&Number.isInteger(x.answer)&&x.answer>=0&&x.answer<=(x.mode==='count'?2:1)&&(x.mode==='quote'||(Array.isArray(x.counts)&&x.counts.length===2&&x.counts.every(n=>Number.isInteger(n)&&n>=0)&&x.counts[0]+x.counts[1]>=5))&&note(x.memory))
    && Array.isArray(v.story?.scenes) && v.story.scenes.length >= 2 && v.story.scenes.length <= 3 && v.story.scenes.every(x=>x&&text(x.prompt)&&text(x.reply)&&Array.isArray(x.choices)&&x.choices.length>=2&&x.choices.length<=3&&x.choices.every(text)&&Number.isInteger(x.answer)&&x.answer>=0&&x.answer<x.choices.length&&note(x.memory))
    && text(v.packing?.intro) && note(v.packing?.memory)
    && text(v.archive?.closing) && Array.isArray(v.archive?.items) && v.archive.items.length===3 && v.archive.items.every(x=>x&&[x.label,x.clue,x.connection].every(text)&&['bag','case','setlist'].includes(x.prop)&&note(x.memory));
}
