import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { encryptPayload } from '../../scripts/lib/envelope.mjs';
import { BOARDS, type Cell } from '../../src/game.ts';

// Default QA uses an ephemeral generic fixture. No private assets or key are needed.
// GIFT_E2E_REAL=1 tests the actual package, with the key read only at runtime.
const realPayload = process.env.GIFT_E2E_REAL === '1';
const fixtureKey = 'generic-local-test-fixture-key-never-used-for-real-content';
let fixture: Buffer;
let privateKey: string;

test.beforeAll(async () => {
  if (realPayload) {
    privateKey = (await readFile(new URL('../../.private/passphrase.txt', import.meta.url), 'utf8')).trim();
  } else {
    const photos = await Promise.all(Array.from({ length: 7 }, async (_, index) => ({
      mime: 'image/webp',
      data: (await sharp({ create: { width: 360, height: 480, channels: 3, background: { r: 100 + index * 15, g: 90 + index * 10, b: 70 + index * 8 } } }).webp().toBuffer()).toString('base64'),
      alt: 'Local quality-assurance fixture',
      focalPoint: [50, 50],
    })));
    fixture = Buffer.from(await encryptPayload({
      version: 1,
      content: { title: 'Local fixture', recipient: 'Local fixture', age: 1, closing: 'Local fixture complete.', chapters: ['First fixture', 'Second fixture', 'Third fixture'] },
      photos,
    }, fixtureKey, true));
  }
});

test.beforeEach(async ({ page }) => {
  if (!realPayload) await page.route('**/gift.bin', route => route.fulfill({ body: fixture, contentType: 'application/octet-stream' }));
});

async function openGift(page: Page, wrong = false) {
  // Do not use locator.fill(secret): Playwright action errors can log its value.
  await page.evaluate(value => {
    const input = document.querySelector<HTMLInputElement>('#password')!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, wrong ? 'incorrect-test-key' : realPayload ? privateKey : fixtureKey);
  await page.locator('#unlock-form button[type="submit"]').click();
  if (wrong) await expect(page.locator('#unlock-error')).toContainText('belum cocok');
  else await expect(page.locator('#unlock-form')).toHaveCount(0);
}

async function noOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: document.documentElement.clientWidth }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.view + 1);
  const buttons = await page.locator('button:visible').evaluateAll(elements => elements.map(element => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, width: rect.width, height: rect.height };
  }));
  for (const button of buttons) {
    expect(button.left).toBeGreaterThanOrEqual(-1);
    expect(button.right).toBeLessThanOrEqual(dimensions.view + 1);
    expect(button.width).toBeGreaterThan(0);
    expect(button.height).toBeGreaterThanOrEqual(40);
  }
}

async function tapCell(page: Page, [row, column]: Cell) {
  const cell = page.locator(`[data-row="${row}"][data-col="${column}"]`);
  if (test.info().project.use.hasTouch) await cell.tap();
  else await cell.click();
}

async function imageReady(page: Page) {
  await expect.poll(() => page.locator('.photo-frame img').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0 && image.naturalHeight > 0)).toBe(true);
  expect(await page.locator('.photo-frame img').getAttribute('src')).toMatch(/^blob:/);
  await noOverflow(page);
}

async function progress(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('gift-progress-v1')!));
}

async function dragBetween(page: Page, start: Cell, end: Cell) {
  await page.locator('#board').scrollIntoViewIfNeeded();
  const center = async ([row, column]: Cell) => {
    const rect = await page.locator(`[data-row="${row}"][data-col="${column}"]`).boundingBox();
    if (!rect) throw new Error('Missing board cell.');
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  };
  const a = await center(start), b = await center(end);
  if (test.info().project.use.hasTouch) {
    const session = await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [b] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 1 });
    await page.mouse.up();
  }
}

async function swipePhoto(page: Page, direction: 'left' | 'right') {
  await page.locator('#swipe-zone').scrollIntoViewIfNeeded();
  const rect = (await page.locator('#swipe-zone').boundingBox())!;
  const fromX = rect.x + rect.width * (direction === 'left' ? 0.8 : 0.2);
  const toX = rect.x + rect.width * (direction === 'left' ? 0.2 : 0.8);
  const y = rect.y + Math.min(rect.height / 2, 180);
  if (test.info().project.use.hasTouch) {
    const session = await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fromX, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: toX, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
  } else {
    await page.mouse.move(fromX, y);
    await page.mouse.down();
    await page.mouse.move(toX, y, { steps: 3 });
    await page.mouse.up();
  }
}

test('complete unlocked flow, both boards, photo swap, album and refresh', async ({ page }) => {
  const requests: string[] = [];
  const runtimeErrors: string[] = [];
  page.on('request', request => requests.push(request.url()));
  page.on('pageerror', () => runtimeErrors.push('Browser runtime error'));
  await page.goto('./');
  await expect(page).toHaveTitle('Buka hadiah');
  await expect(page.locator('#unlock-form')).toBeVisible();
  await expect(page.locator('img, audio')).toHaveCount(0);
  await expect(page.locator('.edition')).toHaveText('UNTUK DIBUKA PELAN-PELAN');
  await noOverflow(page);
  await openGift(page, true);
  await expect(page.locator('img')).toHaveCount(0);
  await openGift(page);
  await noOverflow(page);
  await page.locator('#start').click();
  await noOverflow(page);
  for (const cell of BOARDS[0].solution) await tapCell(page, cell);
  await expect(page.locator('#path-count')).toHaveText('16 / 16 kotak');
  await expect(page.locator('#stamp')).toHaveText('TERBUKA');
  await expect(page.locator('#hint')).toBeDisabled();
  await page.locator('#skip').click();
  await imageReady(page);
  await page.locator('#next').click();
  await imageReady(page);
  await page.locator('#next').click();
  await expect(page.locator('.tile')).toHaveCount(9);
  await noOverflow(page);
  for (const index of [0, 1, 4, 7]) await page.locator(`[data-tile="${index}"]`).click();
  await expect(page.locator('.swap-board')).toHaveClass(/solved/);
  await page.locator('#skip').click();
  for (let index = 0; index < 3; index += 1) {
    await imageReady(page);
    await page.locator('#next').click();
  }
  await expect(page.locator('.wall')).toBeVisible();
  await noOverflow(page);
  for (const cell of BOARDS[1].solution) await tapCell(page, cell);
  await expect(page.locator('#path-count')).toHaveText('25 / 25 kotak');
  await expect(page.locator('#stamp')).toHaveText('TERBUKA');
  await page.locator('#skip').click();
  await imageReady(page);
  await page.locator('#next').click();
  await imageReady(page);
  await page.locator('#album').click();
  await imageReady(page);
  await expect(page.locator('#previous')).toBeDisabled();
  await page.locator('#next').click();
  await page.locator('#previous').click();
  await swipePhoto(page, 'left');
  expect((await progress(page)).photo).toBe(1);
  await swipePhoto(page, 'right');
  expect((await progress(page)).photo).toBe(0);
  await page.locator('#full-photo').click();
  await expect(page.locator('dialog')).toBeVisible();
  await expect.poll(() => page.locator('dialog img').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  await page.locator('.close-photo').click();
  await expect(page.locator('dialog')).toHaveCount(0);
  for (let index = 1; index < 7; index += 1) {
    await page.locator('#next').click();
    await imageReady(page);
  }
  await expect(page.locator('#next')).toBeDisabled();
  await page.reload();
  await expect(page).toHaveTitle('Buka hadiah');
  await expect(page.locator('img')).toHaveCount(0);
  await openGift(page);
  await imageReady(page);
  await expect(page.locator('#next')).toBeDisabled();
  expect((await progress(page)).stage).toBe('album');
  expect((await progress(page)).photo).toBe(6);
  const storage = await page.evaluate(() => Object.keys(localStorage));
  expect(storage).toEqual(['gift-progress-v1']);
  const stored = await progress(page);
  expect(Object.keys(stored).sort()).toEqual(['paths', 'photo', 'revealed', 'stage', 'tiles', 'version']);
  const origin = new URL(page.url()).origin;
  expect(requests.filter(url => /^https?:/.test(url) && new URL(url).origin !== origin)).toEqual([]);
  expect(requests.filter(url => /^https?:/.test(url) && /\.(?:jpe?g|png|webp|heic|mp3|wav)(?:\?|$)/i.test(url))).toEqual([]);
  expect(runtimeErrors).toEqual([]);
});

test('illegal moves, keyboard, hints, fast drags, wall, skip and reduced motion', async ({ page }) => {
  await page.goto('./');
  await openGift(page);
  await page.locator('#start').click();
  await tapCell(page, [2, 2]);
  await expect(page.locator('#path-count')).toHaveText('0 / 16 kotak');
  const first = page.locator('[data-row="2"][data-col="1"]');
  await first.focus();
  await first.press('Enter');
  await expect(page.locator('#path-count')).toHaveText('1 / 16 kotak');
  await tapCell(page, [1, 2]);
  await expect(page.locator('#path-count')).toHaveText('1 / 16 kotak');
  await tapCell(page, [3, 1]);
  await tapCell(page, [4, 1]);
  await page.locator('#hint').click();
  expect((await progress(page)).paths[0]).toEqual(BOARDS[0].solution.slice(0, 2));
  await page.locator('#undo').click();
  await expect(page.locator('#path-count')).toHaveText('1 / 16 kotak');
  await page.locator('#reset').click();
  for (const cell of BOARDS[0].solution.slice(0, 6)) await tapCell(page, cell);
  await dragBetween(page, [3, 3], [3, 1]);
  expect((await progress(page)).paths[0]).toEqual(BOARDS[0].solution.slice(0, 8));
  await dragBetween(page, [3, 1], [3, 3]);
  expect((await progress(page)).paths[0]).toEqual(BOARDS[0].solution.slice(0, 6));
  await dragBetween(page, [3, 3], [2, 2]);
  await expect(page.locator('#path-count')).toHaveText('6 / 16 kotak');
  expect(await page.locator('#board').evaluate(element => getComputedStyle(element).touchAction)).toBe('none');
  expect(await page.locator('main').evaluate(element => getComputedStyle(element).touchAction)).toBe('auto');
  expect(await page.locator('.chapter-track span').evaluate(element => getComputedStyle(element).transitionDuration)).toBe('0s');
  expect(await page.locator('#board').evaluate(element => getComputedStyle(element).animationName)).toBe('none');
  await page.reload();
  await expect(page.locator('#unlock-form')).toBeVisible();
  await openGift(page);
  await expect(page.locator('#path-count')).toHaveText('6 / 16 kotak');
  await page.locator('#skip').click();
  await page.locator('#next').click();
  await page.locator('#next').click();
  await page.locator('[data-tile="0"]').click();
  await expect(page.locator('[data-tile="0"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-tile="0"]').click();
  await expect(page.locator('[data-tile="0"]')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#swap-hint').click();
  expect((await progress(page)).tiles).toEqual([0, 1, 2, 3, 7, 5, 6, 4, 8]);
  await page.locator('#swap-reset').click();
  expect((await progress(page)).tiles).toEqual([1, 0, 2, 3, 7, 5, 6, 4, 8]);
  await page.locator('#skip').click();
  for (let index = 0; index < 3; index += 1) await page.locator('#next').click();
  for (const cell of BOARDS[1].solution.slice(0, 3)) await tapCell(page, cell);
  await dragBetween(page, [4, 4], [3, 4]);
  await expect(page.locator('#path-count')).toHaveText('3 / 25 kotak');
  await page.locator('#reset').click();
  await expect(page.locator('#path-count')).toHaveText('0 / 25 kotak');
  await page.locator('#skip').click();
  await imageReady(page);
  await page.locator('#next').click();
  await imageReady(page);
  await page.locator('#lock').click();
  await expect(page.locator('img')).toHaveCount(0);
  await expect(page).toHaveTitle('Buka hadiah');
});
