import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARDS, validPath, isSolved, extendPath, extendTowardCell, hintPath, enumerateSolutions } from '../src/game.ts';

for (const board of BOARDS) {
  test(`${board.size}×${board.size} fixture solves and every prefix is valid`, () => {
    for (let length = 0; length <= board.solution.length; length += 1) {
      const prefix = board.solution.slice(0, length);
      assert.equal(validPath(board, prefix), true);
      assert.equal(isSolved(board, prefix), length === board.solution.length);
    }
  });

  test(`${board.size}×${board.size} independently enumerates exactly one solution`, () => {
    // Changing the fixture cannot affect the search or validator.
    const independentBoard = { ...board, solution: [] };
    const solutions = enumerateSolutions(independentBoard);
    assert.equal(solutions.length, 1);
    assert.deepEqual(solutions[0], board.solution);
    assert.equal(isSolved(independentBoard, solutions[0]), true);
  });
}

test('validator rejects illegal starts, duplicates, diagonals, jumps and boundaries', () => {
  const board = BOARDS[0];
  for (const path of [
    [[1, 1]],
    [[2, 1], [1, 1], [2, 1]],
    [[2, 1], [1, 2]],
    [[2, 1], [2, 3]],
    [[2, 1], [2, 0]],
    [[2, 1], [2.5, 1]],
    [[2, 1], null],
  ]) assert.equal(validPath(board, path), false);
});

test('checkpoint order is enforced and the final cell cannot be entered early', () => {
  const board = BOARDS[0];
  assert.equal(validPath(board, [[2, 1], [3, 1], [4, 1], [4, 2]]), false);
  assert.equal(validPath(board, [[2, 1], [1, 1], [1, 2], [1, 3]]), false);
  const allEarlierCheckpoints = { size: 2, checkpoints: [[1, 1], [1, 2]], blockedEdges: [], solution: [] };
  assert.equal(validPath(allEarlierCheckpoints, [[1, 1], [1, 2]]), false);
  assert.equal(isSolved(allEarlierCheckpoints, [[1, 1], [2, 1], [2, 2], [1, 2]]), true);
});

test('wall is impassable in both directions', () => {
  const board = BOARDS[1];
  assert.equal(validPath(board, [[5, 3], [4, 3], [4, 4], [3, 4]]), false);
  const reversed = { ...board, checkpoints: [[3, 4], [1, 1]] };
  assert.equal(validPath(reversed, [[3, 4], [4, 4]]), false);
});

test('tap extends, backward drag undoes, and invalid moves preserve the path', () => {
  const board = BOARDS[0];
  const start = extendPath(board, [], [2, 1]);
  assert.deepEqual(start, [[2, 1]]);
  assert.equal(extendPath(board, start, [2, 3]), start);
  const firstMove = extendPath(board, start, [1, 1]);
  assert.deepEqual(firstMove, [[2, 1], [1, 1]]);
  assert.deepEqual(extendPath(board, firstMove, [2, 1]), start);
  assert.equal(extendPath(board, firstMove, [1, 1]), firstMove);
  assert.equal(extendPath(board, firstMove, [2, 2]), firstMove);
});

test('fast straight drags register intermediate cells and can undo across them', () => {
  const board = { size: 4, checkpoints: [[1, 1], [4, 4]], blockedEdges: [], solution: [] };
  const path = extendTowardCell(board, [[1, 1]], [1, 4]);
  assert.deepEqual(path, [[1, 1], [1, 2], [1, 3], [1, 4]]);
  assert.deepEqual(extendTowardCell(board, path, [1, 1]), [[1, 1]]);
  assert.equal(extendTowardCell(board, path, [3, 2]), path);
  const withWall = { ...board, blockedEdges: [[[1, 2], [1, 3]]] };
  assert.deepEqual(extendTowardCell(withWall, [[1, 1]], [1, 4]), [[1, 1], [1, 2]]);
});

test('one-step hints rewind a wrong turn and do not skip any fixture step', () => {
  const board = BOARDS[0];
  assert.deepEqual(hintPath(board, []), board.solution.slice(0, 1));
  const wrongTurn = [[2, 1], [3, 1], [4, 1]];
  assert.equal(validPath(board, wrongTurn), true);
  assert.deepEqual(hintPath(board, wrongTurn), board.solution.slice(0, 2));
  assert.deepEqual(hintPath(board, board.solution.slice(0, 5)), board.solution.slice(0, 6));
  assert.deepEqual(hintPath(board, board.solution), board.solution);
});
