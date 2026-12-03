import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { encryptPayload } from '../../scripts/lib/envelope.mjs';
import { SYNTHETIC_KEY, SYNTHETIC_CHAPTER_TWO, createSyntheticGift } from '../fixtures/chapter-two.mjs';
import { validChapterTwo, type ChapterTwoContent } from '../../src/chapter-two-data.ts';
import { PACKING_BOARD, solvePacking, movePackingPiece, packingMoveTarget, type PackingMove } from '../../src/packing-game.ts';

const realPayload = process.env.GIFT_E2E_REAL === '1';
let chapter: ChapterTwoContent;
let key: string;
let encrypted: Buffer;

test.beforeAll(async () => {
  // CI and ordinary QA stay local; a reviewed release can explicitly opt in to live checks.
  if (process.env.GIFT_E2E_URL && !/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//.test(process.env.GIFT_E2E_URL)
    && process.env.GIFT_E2E_ALLOW_REMOTE !== '1') {
    throw new Error('Remote chapter verification requires explicit opt-in.');
  }
  if (realPayload) {
    key = (await readFile(new URL('../../.private/passphrase.txt', import.meta.url), 'utf8')).trim();
    const review = JSON.parse(await readFile(new URL('../../.private/chat/review.json', import.meta.url), 'utf8'));
    chapter = review.chapter2;
  } else {
    key = SYNTHETIC_KEY;
    chapter = SYNTHETIC_CHAPTER_TWO;
    encrypted = Buffer.from(await encryptPayload(await createSyntheticGift(), key, true));
  }
  if (!validChapterTwo(chapter)) throw new Error('The local test chapter did not pass schema validation.');
});

test.beforeEach(async ({ page }) => {
  if (!realPayload) await page.route('**/gift.bin', route => route.fulfill({ body: encrypted, contentType: 'application/octet-stream' }));
});

async function activate(page: Page, selector: string) {
  const element = page.locator(selector);
  if (test.info().project.use.hasTouch) await element.tap();
  else {
    for (let attempt = 0; attempt < 80 && !await element.evaluate(node => node === document.activeElement); attempt += 1) {
      await page.keyboard.press('Tab');
    }
    expect(await element.evaluate(node => node === document.activeElement)).toBe(true);
    await page.keyboard.press('Enter');
  }
}

async function unlock(page: Page) {
  // Keep the secret out of Playwright fill action logs and browser artifacts.
  await page.evaluate(value => {
    const input = document.querySelector<HTMLInputElement>('#password')!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, key);
  await activate(page, '#unlock-form button[type="submit"]');
  await expect(page.locator('#unlock-form')).toHaveCount(0);
}

async function state(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('gift-arcade-v1')!));
}

async function chapterOneState(page: Page) {
  return page.evaluate(() => localStorage.getItem('gift-progress-v2'));
}

async function layout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  const controls = await page.locator('button:visible').evaluateAll(elements => elements.map(element => {
    const box = element.getBoundingClientRect();
    return { left: box.left, right: box.right, width: box.width, height: box.height, viewport: innerWidth };
  }));
  for (const control of controls) {
    expect(control.left).toBeGreaterThanOrEqual(-1);
    expect(control.right).toBeLessThanOrEqual(control.viewport + 1);
    expect(control.width).toBeGreaterThan(0);
    expect(control.height).toBeGreaterThanOrEqual(40);
  }
}

function answerIds(round: ChapterTwoContent['words']['rounds'][number]): number[] {
  const used: number[] = [];
  for (const word of round.answer) used.push(round.chips.findIndex((chip, index) => chip === word && !used.includes(index)));
  return used;
}

async function storeArtifact(page: Page, activity: number) {
  expect((await state(page)).done[activity]).toBe(true);
  await expect(page.locator('#arcade-store')).toBeVisible();
  await layout(page);
  await activate(page, '#arcade-store');
  await expect(page.locator('[data-activity]')).toHaveCount(5);
}

async function makePackingMove(page: Page, move: PackingMove) {
  const before = (await state(page)).pack;
  const target = packingMoveTarget(PACKING_BOARD, before, move);
  if (target === null) throw new Error('Test attempted an invalid packing move.');
  await activate(page, `[data-pack-cell="${before[move.piece]}"]`);
  await expect(page.locator(`[data-pack-cell="${target}"]`)).toHaveClass(/reachable/);
  await activate(page, `[data-pack-cell="${target}"]`);
  expect((await state(page)).pack).toEqual(movePackingPiece(PACKING_BOARD, before, move));
}

function isNumericProgress(value: unknown): boolean {
  if (value === null || typeof value === 'boolean' || typeof value === 'number') return true;
  if (Array.isArray(value)) return value.every(isNumericProgress);
  if (value && typeof value === 'object') return Object.values(value).every(isNumericProgress);
  return false;
}

test('five different activities work by touch or keyboard, with wrong answers and resume', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const requests: string[] = [], runtimeErrors: boolean[] = [];
  page.on('request', request => requests.push(request.url()));
  page.on('pageerror', () => runtimeErrors.push(true));
  await page.goto('./');
  await expect(page.locator('#open-chapter-two')).toHaveCount(0);
  await expect(page.locator('img, audio')).toHaveCount(0);
  await unlock(page);
  const originalChapter = await chapterOneState(page);
  await activate(page, '#open-chapter-two');
  await expect(page.locator('[data-activity]')).toHaveCount(5);
  await layout(page);

  await activate(page, '[data-activity="0"]');
  await activate(page, '#arcade-word-submit');
  expect((await state(page)).wordRevealed).toBe(false);
  const wrongWord = chapter.words.rounds[0].chips.findIndex(word => word !== chapter.words.rounds[0].answer[0]);
  if (wrongWord >= 0) await activate(page, `[data-word-chip="${wrongWord}"]`);
  await activate(page, '#arcade-word-hint');
  expect((await state(page)).wordSlots).toEqual(answerIds(chapter.words.rounds[0]).slice(0, 1));
  await activate(page, '[data-word-slot="0"]');
  expect((await state(page)).wordSlots).toEqual([]);
  for (let round = 0; round < chapter.words.rounds.length; round += 1) {
    const ids = answerIds(chapter.words.rounds[round]);
    await activate(page, `[data-word-chip="${ids[0]}"]`);
    if (round === 0) {
      await page.reload();
      await expect(page.locator('#unlock-form')).toBeVisible();
      await unlock(page);
      expect((await state(page)).wordSlots).toEqual(ids.slice(0, 1));
    }
    for (const id of ids.slice(1)) await activate(page, `[data-word-chip="${id}"]`);
    await layout(page);
    await activate(page, '#arcade-word-submit');
    expect((await state(page)).wordRevealed).toBe(true);
    await activate(page, '#arcade-word-next');
  }
  await storeArtifact(page, 0);

  await activate(page, '[data-activity="1"]');
  for (let round = 0; round < chapter.sort.cards.length; round += 1) {
    const card = chapter.sort.cards[round];
    const choice = (card.answer + 1) % (card.mode === 'count' ? 3 : 2);
    await activate(page, `[data-sort-choice="${choice}"]`);
    expect((await state(page)).sortChoices[round]).toBe(choice);
    await expect(page.locator('.arcade-bar-row')).toHaveCount(card.mode === 'count' ? 2 : 0);
    await layout(page);
    await activate(page, '#arcade-sort-next');
  }
  await storeArtifact(page, 1);

  await activate(page, '[data-activity="2"]');
  for (let round = 0; round < chapter.story.scenes.length; round += 1) {
    const scene = chapter.story.scenes[round];
    await activate(page, `[data-story-choice="${(scene.answer + 1) % scene.choices.length}"]`);
    expect((await state(page)).storyRevealed).toBe(false);
    await layout(page);
    if (round === 0) await activate(page, '#arcade-story-reveal');
    else await activate(page, `[data-story-choice="${scene.answer}"]`);
    expect((await state(page)).storyRevealed).toBe(true);
    await activate(page, '#arcade-story-next');
  }
  await storeArtifact(page, 2);

  await activate(page, '[data-activity="3"]');
  await layout(page);
  for (const wall of PACKING_BOARD.walls) await expect(page.locator(`[data-pack-cell="${wall}"]`)).toBeDisabled();
  await activate(page, '[data-pack-cell="15"]');
  expect((await state(page)).pack).toEqual(PACKING_BOARD.initial);
  const solution = solvePacking(PACKING_BOARD, PACKING_BOARD.initial)!;
  await makePackingMove(page, solution[0]);
  await activate(page, '#arcade-pack-undo');
  expect((await state(page)).pack).toEqual(PACKING_BOARD.initial);
  await expect(page.locator('#arcade-pack-undo')).toBeDisabled();
  await makePackingMove(page, solution[0]);
  await activate(page, '#arcade-pack-reset');
  expect((await state(page)).pack).toEqual(PACKING_BOARD.initial);
  await activate(page, '#arcade-pack-hint');
  const partial = (await state(page)).pack;
  expect(partial).toEqual(movePackingPiece(PACKING_BOARD, PACKING_BOARD.initial, solution[0]));
  await page.reload();
  await unlock(page);
  expect((await state(page)).pack).toEqual(partial);
  for (const move of solvePacking(PACKING_BOARD, partial)!) await makePackingMove(page, move);
  await activate(page, '#arcade-pack-done');
  await storeArtifact(page, 3);

  await activate(page, '[data-activity="4"]');
  await layout(page);
  for (let repeat = 0; repeat < 2; repeat += 1) {
    await activate(page, '[data-clue="0"]');
    await expect(page.locator('dialog')).toBeVisible();
    expect((await state(page)).archiveSeen[0]).toBe(true);
    await activate(page, '.arcade-dialog-close');
  }
  // Deliberately mismatch every item: the final note must still be accessible.
  for (let slot = 0; slot < 3; slot += 1) {
    await activate(page, `[data-archive-item="${(slot + 1) % 3}"]`);
    await activate(page, `[data-archive-slot="${slot}"]`);
  }
  expect((await state(page)).archiveSlots).toEqual([1, 2, 0]);
  await activate(page, '[data-archive-slot="0"]');
  expect((await state(page)).archiveSlots).toEqual([-1, 2, 0]);
  await activate(page, '[data-archive-slot="0"]');
  await activate(page, '#arcade-archive-finish');
  await expect(page.locator('.arcade-note h1')).toHaveCount(1);
  await expect(page.locator('#arcade-final-drawer')).toBeVisible();
  expect((await state(page)).done).toEqual([true, true, true, true, true]);
  await layout(page);
  await activate(page, '#arcade-final-drawer');
  await activate(page, '#arcade-chapter-one');
  expect(await chapterOneState(page)).toBe(originalChapter);
  await activate(page, '#open-chapter-two');
  await activate(page, '#arcade-lock');
  await expect(page.locator('#unlock-form')).toBeVisible();
  await expect(page.locator('.chapter-two, .arcade-memory, dialog, img')).toHaveCount(0);
  await expect(page).toHaveTitle('Buka hadiah');
  await page.reload();
  await unlock(page);
  expect((await state(page)).done).toEqual([true, true, true, true, true]);
  await expect(page.locator('[data-activity]')).toHaveCount(5);
  expect(isNumericProgress(await state(page))).toBe(true);
  expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(['gift-arcade-v1', 'gift-progress-v2', 'gift-view-v1']);
  const origin = new URL(page.url()).origin;
  expect(requests.filter(url => /^https?:/.test(url) && new URL(url).origin !== origin)).toEqual([]);
  expect(requests.filter(url => /^https?:/.test(url) && /\.(?:jpe?g|png|webp|heic|mp3|wav)(?:\?|$)/i.test(url))).toEqual([]);
  expect(runtimeErrors).toEqual([]);
});

test('skip, replay, reduced motion, relock and chapter-only reset remain usable', async ({ page }) => {
  await page.goto('./');
  await unlock(page);
  const originalChapter = await chapterOneState(page);
  await activate(page, '#open-chapter-two');
  await activate(page, '[data-activity="4"]');
  await activate(page, '[data-clue="2"]');
  await expect(page.locator('dialog')).toBeVisible();
  await activate(page, '.arcade-dialog-close');
  await activate(page, '#arcade-skip');
  await expect(page.locator('#arcade-final-drawer')).toBeVisible();
  expect((await state(page)).done).toEqual([false, false, false, false, true]);
  await activate(page, '#arcade-final-drawer');
  for (let activity = 0; activity < 4; activity += 1) {
    await activate(page, `[data-activity="${activity}"]`);
    await activate(page, '#arcade-skip');
    await storeArtifact(page, activity);
  }
  expect((await state(page)).done).toEqual([true, true, true, true, true]);
  await activate(page, '[data-activity="0"]');
  expect((await state(page)).wordSlots).toEqual([]);
  await activate(page, '#arcade-word-hint');
  const savedSlots = (await state(page)).wordSlots;
  await activate(page, '#arcade-lock');
  await expect(page.locator('#unlock-form')).toBeVisible();
  await unlock(page);
  expect((await state(page)).screen).toBe(1);
  expect((await state(page)).wordSlots).toEqual(savedSlots);
  expect(await page.locator('.arcade-word-slot').first().evaluate(element => getComputedStyle(element).animationName)).toBe('none');
  await activate(page, '#arcade-back');
  await activate(page, '#arcade-reset');
  await expect(page.locator('#arcade-confirm-reset')).toBeVisible();
  await activate(page, '.arcade-dialog-close');
  expect((await state(page)).done).toEqual([true, true, true, true, true]);
  await activate(page, '#arcade-reset');
  await activate(page, '#arcade-confirm-reset');
  expect((await state(page)).done).toEqual([false, false, false, false, false]);
  expect((await state(page)).screen).toBe(0);
  expect((await state(page)).pack).toEqual(PACKING_BOARD.initial);
  expect((await state(page)).wordSlots).toEqual([]);
  expect((await state(page)).sortChoices).toEqual([]);
  expect((await state(page)).archiveSlots).toEqual([-1, -1, -1]);
  await layout(page);
  await activate(page, '#arcade-chapter-one');
  expect(await chapterOneState(page)).toBe(originalChapter);
  await expect(page.locator('#start')).toBeVisible();
});

test('reset dialogs close and reopen in the same event turn without duplicate controls', async ({ page }) => {
  await page.goto('./');
  await unlock(page);
  await activate(page, '#open-chapter-two');
  await activate(page, '#arcade-reset');
  await expect(page.locator('#arcade-confirm-reset')).toHaveCount(1);
  const reopened = await page.evaluate(() => {
    // Keep both clicks in one event turn: a queued native close event must not
    // leave the dismissed dialog around when the next one is inserted.
    document.querySelector<HTMLButtonElement>('.arcade-dialog-close')!.click();
    document.querySelector<HTMLButtonElement>('#arcade-reset')!.click();
    return {
      dialogs: document.querySelectorAll('dialog').length,
      confirmations: document.querySelectorAll('#arcade-confirm-reset').length,
    };
  });
  expect(reopened).toEqual({ dialogs: 1, confirmations: 1 });
  const confirmed = await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('#arcade-confirm-reset')!.click();
    return {
      dialogs: document.querySelectorAll('dialog').length,
      confirmations: document.querySelectorAll('#arcade-confirm-reset').length,
    };
  });
  expect(confirmed).toEqual({ dialogs: 0, confirmations: 0 });
  expect((await state(page)).done).toEqual([false, false, false, false, false]);
  await expect(page.locator('[data-activity]')).toHaveCount(5);
});
