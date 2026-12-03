import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PACKING_BOARD, packingCells, isPackingState, movePackingPiece,
  legalPackingMoves, packingMoveTarget, packingSolved, solvePacking, packingHint,
} from '../src/packing-game.ts';

test('packing board has a proven eight-move shortest solution using all three objects', () => {
  const initial = Object.freeze([...PACKING_BOARD.initial]);
  assert.equal(isPackingState(PACKING_BOARD, initial), true);
  assert.equal(packingSolved(PACKING_BOARD, initial), false);
  const solution = solvePacking(PACKING_BOARD, initial);
  assert.ok(solution);
  assert.equal(solution.length, 8);
  assert.equal(new Set(solution.map(move => move.piece)).size, 3);
  let state = initial;
  for (const move of solution) {
    const next = movePackingPiece(PACKING_BOARD, state, move);
    assert.notEqual(next, state);
    assert.equal(isPackingState(PACKING_BOARD, next), true);
    state = Object.freeze(next);
  }
  assert.equal(packingSolved(PACKING_BOARD, state), true);
  assert.deepEqual(packingCells(PACKING_BOARD, state, 0), [14, 15]);
  assert.deepEqual(initial, [0, 4, 10]);
  assert.deepEqual(solvePacking(PACKING_BOARD, state), []);
  assert.equal(packingHint(PACKING_BOARD, state), null);
});

test('board state rejects edges, row wrapping, walls, overlap and malformed storage', () => {
  for (const state of [null, {}, [], [0, 4], [0, 4, 10, 12], [15, 4, 10],
    [-1, 4, 10], [2, 4, 10], [0, 4, 3], [0, 4, 1], [0, 4, 8],
    [0, 4.5, 10], [0, '4', 10], [0, NaN, 10], [0, 4, ,]]) {
    assert.equal(isPackingState(PACKING_BOARD, state), false);
    assert.equal(packingSolved(PACKING_BOARD, state), false);
    assert.equal(solvePacking(PACKING_BOARD, state), null);
  }
});

test('a move slides one cell and rejects jumps, diagonals, walls and other objects', () => {
  const state = Object.freeze([...PACKING_BOARD.initial]);
  assert.deepEqual(legalPackingMoves(PACKING_BOARD, state, 0), [1]);
  assert.deepEqual(legalPackingMoves(PACKING_BOARD, state, 1), [5, 8]);
  assert.deepEqual(legalPackingMoves(PACKING_BOARD, state, 2), [6, 9, 14]);
  const invalidMoves = [
    { piece: 0, to: 0 }, { piece: 0, to: 4 }, { piece: 0, to: 5 },
    { piece: 0, to: 2 }, { piece: 1, to: 3 }, { piece: 2, to: 11 },
    { piece: -1, to: 1 }, { piece: 3, to: 1 }, { piece: 0, to: 0.5 },
    { piece: 0, to: -1 }, { piece: 2, to: 16 }, { piece: 0, to: '1' },
  ];
  for (const move of invalidMoves) assert.equal(movePackingPiece(PACKING_BOARD, state, move), state);
  assert.deepEqual(movePackingPiece(PACKING_BOARD, state, { piece: 0, to: 1 }), [1, 4, 10]);
  assert.deepEqual(state, PACKING_BOARD.initial);
  assert.deepEqual(legalPackingMoves(PACKING_BOARD, state, 9), []);
});

test('highlighted move targets are empty cells rather than an overlapping old anchor', () => {
  const state = PACKING_BOARD.initial;
  assert.equal(packingMoveTarget(PACKING_BOARD, state, { piece: 0, to: 1 }), 2);
  assert.equal(packingMoveTarget(PACKING_BOARD, state, { piece: 1, to: 8 }), 12);
  assert.equal(packingMoveTarget(PACKING_BOARD, state, { piece: 2, to: 6 }), 6);
  assert.equal(packingMoveTarget(PACKING_BOARD, state, { piece: 2, to: 11 }), null);
});

test('hints solve detours from the current arrangement without rewinding player moves', () => {
  let state = [...PACKING_BOARD.initial];
  for (const move of [{ piece: 1, to: 5 }, { piece: 2, to: 14 }, { piece: 0, to: 1 }]) {
    const next = movePackingPiece(PACKING_BOARD, state, move);
    assert.notEqual(next, state);
    state = next;
  }
  const original = [...state];
  const solution = solvePacking(PACKING_BOARD, state);
  assert.ok(solution);
  for (let remaining = solution.length; remaining > 0; remaining -= 1) {
    const hint = packingHint(PACKING_BOARD, Object.freeze(state));
    assert.ok(hint);
    assert.ok(legalPackingMoves(PACKING_BOARD, state, hint.piece).includes(hint.to));
    state = movePackingPiece(PACKING_BOARD, state, hint);
    assert.equal(solvePacking(PACKING_BOARD, state).length, remaining - 1);
  }
  assert.equal(packingSolved(PACKING_BOARD, state), true);
  assert.deepEqual(original, [1, 5, 14]);
});

test('every valid packing arrangement belongs to the same reversible state space', () => {
  const states = [];
  for (let a = 0; a < 16; a += 1) for (let b = 0; b < 16; b += 1) for (let c = 0; c < 16; c += 1) {
    if (isPackingState(PACKING_BOARD, [a, b, c])) states.push([a, b, c]);
  }
  const queue = [[...PACKING_BOARD.initial]], reached = new Set([queue[0].join(',')]);
  for (let index = 0; index < queue.length; index += 1) {
    const state = queue[index];
    for (let piece = 0; piece < 3; piece += 1) for (const to of legalPackingMoves(PACKING_BOARD, state, piece)) {
      const next = movePackingPiece(PACKING_BOARD, state, { piece, to });
      assert.deepEqual(movePackingPiece(PACKING_BOARD, next, { piece, to: state[piece] }), state);
      const key = next.join(',');
      if (!reached.has(key)) { reached.add(key); queue.push(next); }
    }
  }
  assert.equal(states.length, 504);
  assert.equal(reached.size, states.length);
  assert.ok(states.every(state => reached.has(state.join(','))));
});

test('solver reports an unreachable target without inventing a hint', () => {
  const blockedGoal = { ...PACKING_BOARD, targetAnchor: 3 };
  assert.equal(solvePacking(blockedGoal, blockedGoal.initial), null);
  assert.equal(packingHint(blockedGoal, blockedGoal.initial), null);
});
