export function createChatFixture() {
  const memory = { date: '2025-06-14', speaker: 'Person A', text: 'Blue paper', kind: 'verbatim', context: 'Synthetic fixture only.' };
  return {
    version: 1, title: 'Fictional drawer', intro: 'Open a paper object.', people: ['Person A', 'Person B'], rangeLabel: 'Synthetic date range only.',
    activities: Array.from({ length: 5 }, (_, index) => ({ title: `Activity ${index}`, blurb: 'A fictional interaction.' })),
    words: { rounds: Array.from({ length: 2 }, () => ({ prompt: 'Choose a paper color.', answer: ['blue'], chips: ['red', 'blue'], memory: { ...memory } })) },
    sort: { tieRule: 'Synthetic tie labels follow the same rule.', cards: Array.from({ length: 3 }, () => ({ mode: 'count', phrase: 'paper', answer: 2, counts: [3, 3], memory: { ...memory } })) },
    story: { scenes: Array.from({ length: 2 }, () => ({ prompt: 'Which folded shape?', choices: ['boat', 'bird'], answer: 0, reply: 'A paper boat unfolds.', memory: { ...memory } })) },
    packing: { intro: 'A fictional packing puzzle.', memory: { ...memory } },
    archive: { items: ['bag', 'case', 'setlist'].map((prop, index) => ({ label: `Object ${index}`, clue: 'A folded paper clue.', connection: 'A synthetic answer.', prop, memory: { ...memory } })), closing: 'A fictional closing note.' },
  };
}
