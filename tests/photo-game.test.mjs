import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_SWAPS, MISSING_TILES, isPermutation, swapTiles, photoSolved, photoHint,
  validPlacement, placePiece, completionSolved, completionHint,
} from '../src/photo-game.ts';

const solved = [0, 1, 2, 3, 4, 5, 6, 7, 8];

test('each photo round has a distinct, valid board solved in two or three swaps', () => {
  const solutions = [
    [[0, 1], [4, 7]],
    [[2, 5], [6, 8]],
    [[0, 3], [4, 8], [6, 7]],
  ];
  assert.equal(new Set(INITIAL_SWAPS.map(board => board.join(','))).size, 3);
  for (let round = 0; round < INITIAL_SWAPS.length; round += 1) {
    const original = [...INITIAL_SWAPS[round]];
    let board = INITIAL_SWAPS[round];
    assert.equal(isPermutation(board), true);
    assert.equal(photoSolved(board), false);
    for (const [a, b] of solutions[round]) board = swapTiles(board, a, b);
    assert.equal(photoSolved(board), true);
    assert.deepEqual(board, solved);
    assert.deepEqual(INITIAL_SWAPS[round], original);
  }
});

test('saved tile state rejects duplicate, missing, fractional, string and sparse values', () => {
  for (const bad of [null, {}, [], [...solved, 9], [0, 1, 2, 3, 4, 5, 6, 7, 7],
    [0, 1, 2, 3, 4, 5, 6, 7, -1], [0, 1, 2, 3, 4, 5, 6, 7, 8.5],
    [0, 1, 2, 3, 4, 5, 6, 7, '8'], [0, 1, 2, 3, 4, 5, 6, 7, NaN],
    [0, 1, 2, 3, 4, 5, 6, 7, ,]]) {
    assert.equal(isPermutation(bad), false);
    assert.equal(photoSolved(bad), false);
  }
});

test('swap exchanges only the selected tiles and leaves its input immutable', () => {
  const board = Object.freeze([...INITIAL_SWAPS[0]]);
  assert.deepEqual(swapTiles(board, 0, 1), [0, 1, 2, 3, 7, 5, 6, 4, 8]);
  for (const [a, b] of [[0, 0], [-1, 2], [2, 9], [0.5, 1], [1, NaN], [1, '2']]) {
    assert.equal(swapTiles(board, a, b), board);
  }
  const corrupt = [0, 0, 2, 3, 4, 5, 6, 7, 8];
  assert.equal(swapTiles(corrupt, 0, 1), corrupt);
});

test('a photo hint performs one swap and repeated hints finish every round', () => {
  for (let round = 0; round < INITIAL_SWAPS.length; round += 1) {
    let board = Object.freeze([...INITIAL_SWAPS[round]]);
    const count = round === 2 ? 3 : 2;
    for (let step = 0; step < count; step += 1) {
      const next = photoHint(board);
      assert.equal(next.filter((tile, index) => tile !== board[index]).length, 2);
      assert.equal(isPermutation(next), true);
      board = Object.freeze(next);
    }
    assert.equal(photoSolved(board), true);
    assert.equal(photoHint(board), board);
  }
  const invalid = [1, 2];
  assert.equal(photoHint(invalid), invalid);
});

test('missing photo pieces accept only the matching gap in any insertion order', () => {
  assert.deepEqual(MISSING_TILES, [1, 4, 7]);
  const initial = Object.freeze([]);
  const first = placePiece(initial, 7, 7);
  assert.deepEqual(first, [7]);
  assert.equal(completionSolved(first), false);
  const second = placePiece(Object.freeze(first), 1, 1);
  const last = placePiece(Object.freeze(second), 4, 4);
  assert.deepEqual(initial, []);
  assert.deepEqual(first, [7]);
  assert.deepEqual(second, [7, 1]);
  assert.equal(completionSolved(last), true);
  assert.equal(placePiece(last, 4, 4), last);
});

test('wrong placements, duplicate pieces and corrupt saved state cause no penalty', () => {
  const placed = Object.freeze([1]);
  for (const [piece, slot] of [[4, 7], [1, 1], [0, 0], [-1, -1], [9, 9], [1.5, 1.5], ['4', '4']]) {
    assert.equal(placePiece(placed, piece, slot), placed);
  }
  for (const bad of [null, {}, [1, 1], [0], [1, 4, 7, 1], ['1'], [1.5], [NaN], Array(1)]) {
    assert.equal(validPlacement(bad), false);
    assert.equal(completionSolved(bad), false);
    assert.equal(placePiece(bad, 4, 4), bad);
    assert.equal(completionHint(bad), bad);
  }
});

test('completion hint fills one remaining gap without changing previous placements', () => {
  const placed = Object.freeze([4]);
  const next = completionHint(placed);
  assert.deepEqual(next, [4, 1]);
  assert.deepEqual(placed, [4]);
  const last = completionHint(Object.freeze(next));
  assert.deepEqual(last, [4, 1, 7]);
  assert.equal(completionSolved(last), true);
  assert.equal(completionHint(last), last);
});
