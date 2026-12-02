/** Public, content-free route rules. Coordinates are one-based [row, column]. */
export type Cell = [number, number];
export type BlockedEdge = [Cell, Cell];

export interface Board {
  size: number;
  checkpoints: Cell[];
  blockedEdges: BlockedEdge[];
  solution: Cell[];
}

export const BOARDS: Board[] = [
  {
    size: 4,
    checkpoints: [[2, 1], [2, 3], [4, 2], [3, 4], [1, 3]],
    blockedEdges: [],
    solution: [[2, 1], [1, 1], [1, 2], [2, 2], [2, 3], [3, 3], [3, 2], [3, 1], [4, 1], [4, 2], [4, 3], [4, 4], [3, 4], [2, 4], [1, 4], [1, 3]],
  },
  {
    size: 5,
    checkpoints: [[5, 3], [5, 5], [2, 4], [2, 3], [2, 1], [5, 2], [3, 3]],
    blockedEdges: [[[3, 4], [4, 4]]],
    solution: [[5, 3], [4, 3], [4, 4], [5, 4], [5, 5], [4, 5], [3, 5], [3, 4], [2, 4], [2, 5], [1, 5], [1, 4], [1, 3], [2, 3], [2, 2], [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [5, 2], [4, 2], [3, 2], [3, 3]],
  },
];

export function sameCell(a: Cell, b: Cell): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

function inBounds(board: Board, cell: Cell): boolean {
  return Array.isArray(cell) && cell.length === 2 && cell.every((coordinate) =>
    Number.isInteger(coordinate) && coordinate >= 1 && coordinate <= board.size);
}

function adjacent(a: Cell, b: Cell): boolean {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
}

function blocked(board: Board, a: Cell, b: Cell): boolean {
  return board.blockedEdges.some(([from, to]) =>
    (sameCell(from, a) && sameCell(to, b)) || (sameCell(from, b) && sameCell(to, a)));
}

/** A valid prefix must follow checkpoints in order and leave the final one last. */
export function validPath(board: Board, path: Cell[]): boolean {
  if (!Array.isArray(path) || path.length > board.size ** 2) return false;
  if (path.length === 0) return true;
  if (!inBounds(board, path[0]) || !sameCell(path[0], board.checkpoints[0])) return false;
  const seen = new Set<number>();
  let nextCheckpoint = 0;
  for (let index = 0; index < path.length; index += 1) {
    const cell = path[index];
    if (!inBounds(board, cell)) return false;
    const key = (cell[0] - 1) * board.size + cell[1] - 1;
    if (seen.has(key)) return false;
    seen.add(key);
    if (index > 0 && (!adjacent(path[index - 1], cell) || blocked(board, path[index - 1], cell))) return false;
    const checkpoint = board.checkpoints.findIndex((point) => sameCell(point, cell));
    if (checkpoint !== -1) {
      if (checkpoint !== nextCheckpoint) return false;
      if (checkpoint === board.checkpoints.length - 1 && index !== board.size ** 2 - 1) return false;
      nextCheckpoint += 1;
    }
  }
  return true;
}

export function isSolved(board: Board, path: Cell[]): boolean {
  return path.length === board.size ** 2 && validPath(board, path)
    && sameCell(path[path.length - 1], board.checkpoints[board.checkpoints.length - 1]);
}

/** Add one orthogonal move, or drag back one step. Invalid moves preserve identity. */
export function extendPath(board: Board, path: Cell[], cell: Cell): Cell[] {
  if (!inBounds(board, cell) || !validPath(board, path)) return path;
  if (path.length > 0 && sameCell(path[path.length - 1], cell)) return path;
  if (path.length > 1 && sameCell(path[path.length - 2], cell)) return path.slice(0, -1);
  const candidate = [...path, cell];
  return validPath(board, candidate) ? candidate : path;
}

/** Fill cells missed between pointer events, without inventing a diagonal corner. */
export function extendTowardCell(board: Board, path: Cell[], target: Cell): Cell[] {
  if (!inBounds(board, target)) return path;
  if (path.length === 0) return extendPath(board, path, target);
  const start = path[path.length - 1];
  if (start[0] !== target[0] && start[1] !== target[1]) return path;
  const dr = Math.sign(target[0] - start[0]);
  const dc = Math.sign(target[1] - start[1]);
  const distance = Math.abs(target[0] - start[0]) + Math.abs(target[1] - start[1]);
  let result = path;
  for (let step = 1; step <= distance; step += 1) {
    const candidate = extendPath(board, result, [start[0] + dr * step, start[1] + dc * step]);
    if (candidate === result) break;
    result = candidate;
  }
  return result;
}

/** Repair a detour to the fixture prefix, then show just one additional move. */
export function hintPath(board: Board, path: Cell[]): Cell[] {
  let prefixLength = 0;
  while (prefixLength < path.length && prefixLength < board.solution.length
    && sameCell(path[prefixLength], board.solution[prefixLength])) prefixLength += 1;
  return board.solution.slice(0, Math.min(prefixLength + 1, board.solution.length))
    .map(([row, column]) => [row, column]);
}

/** Exhaustive independent search: the fixture is deliberately never consulted. */
export function enumerateSolutions(board: Board): Cell[][] {
  const count = board.size ** 2;
  const cells: Cell[] = Array.from({ length: count }, (_, index) => [Math.floor(index / board.size) + 1, index % board.size + 1]);
  const id = ([row, column]: Cell) => (row - 1) * board.size + column - 1;
  const checkpoints = board.checkpoints.map(id);
  const checkpointAt = new Map(checkpoints.map((cell, index) => [cell, index]));
  const neighbors = cells.map((cell) => cells.flatMap((other, index) =>
    adjacent(cell, other) && !blocked(board, cell, other) ? [index] : []));
  const visited = new Set<number>();
  const route: number[] = [];
  const solutions: Cell[][] = [];

  function search(current: number, nextCheckpoint: number): void {
    const checkpoint = checkpointAt.get(current);
    if (checkpoint !== undefined) {
      if (checkpoint !== nextCheckpoint) return;
      if (checkpoint === checkpoints.length - 1 && route.length !== count - 1) return;
      nextCheckpoint += 1;
    }
    visited.add(current);
    route.push(current);
    if (route.length === count) {
      if (current === checkpoints[checkpoints.length - 1] && nextCheckpoint === checkpoints.length) {
        solutions.push(route.map((index) => [...cells[index]] as Cell));
      }
    } else {
      // Every unvisited cell must remain reachable from the current tip.
      const reachable = new Set([current]);
      const queue = [current];
      for (let index = 0; index < queue.length; index += 1) {
        for (const neighbor of neighbors[queue[index]]) {
          if (!visited.has(neighbor) && !reachable.has(neighbor)) {
            reachable.add(neighbor);
            queue.push(neighbor);
          }
        }
      }
      if (reachable.size === count - route.length + 1) {
        for (const next of neighbors[current]) {
          if (!visited.has(next)) search(next, nextCheckpoint);
        }
      }
    }
    route.pop();
    visited.delete(current);
  }

  search(checkpoints[0], 0);
  return solutions;
}
