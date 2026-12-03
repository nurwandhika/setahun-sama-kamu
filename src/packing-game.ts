/** Fictional sliding objects. Anchors are zero-based cells, counted row by row. */
export type PackingState = number[];
export interface PackingPiece {
  id: string;
  offsets: [number, number][];
}
export interface PackingBoard {
  size: number;
  walls: number[];
  pieces: PackingPiece[];
  initial: PackingState;
  targetPiece: number;
  targetAnchor: number;
}
export interface PackingMove { piece: number; to: number; }

export const PACKING_BOARD: PackingBoard = {
  size: 4,
  walls: [3, 7, 11],
  pieces: [
    { id: 'case', offsets: [[0, 0], [0, 1]] },
    { id: 'parcel', offsets: [[0, 0], [1, 0]] },
    { id: 'cup', offsets: [[0, 0]] },
  ],
  initial: [0, 4, 10],
  targetPiece: 0,
  targetAnchor: 14,
};

function cellsAt(board: PackingBoard, anchor: number, piece: number): number[] | null {
  if (!Number.isInteger(piece) || !board.pieces[piece] || !Number.isInteger(anchor)
    || anchor < 0 || anchor >= board.size ** 2) return null;
  const row = Math.floor(anchor / board.size), column = anchor % board.size;
  const coordinates = board.pieces[piece].offsets.map(([dr, dc]) => [row + dr, column + dc]);
  if (coordinates.some(([r, c]) => r < 0 || c < 0 || r >= board.size || c >= board.size)) return null;
  return coordinates.map(([r, c]) => r * board.size + c);
}

/** Occupied cells for rendering, or [] for an invalid piece/anchor. */
export function packingCells(board: PackingBoard, state: PackingState, piece: number): number[] {
  return cellsAt(board, state[piece], piece) ?? [];
}

export function isPackingState(board: PackingBoard, value: unknown): value is PackingState {
  if (!Array.isArray(value) || value.length !== board.pieces.length) return false;
  const occupied = new Set<number>();
  for (let piece = 0; piece < board.pieces.length; piece += 1) {
    const cells = cellsAt(board, value[piece], piece);
    if (!cells || cells.length === 0) return false;
    for (const cell of cells) {
      if (board.walls.includes(cell) || occupied.has(cell)) return false;
      occupied.add(cell);
    }
  }
  return true;
}

/** Move by one orthogonal cell. Bad moves preserve the original array. */
export function movePackingPiece(board: PackingBoard, state: PackingState, move: PackingMove): PackingState {
  if (!isPackingState(board, state) || !Number.isInteger(move.piece) || !board.pieces[move.piece]
    || !Number.isInteger(move.to) || move.to < 0 || move.to >= board.size ** 2) return state;
  const from = state[move.piece];
  const distance = Math.abs(Math.floor(from / board.size) - Math.floor(move.to / board.size))
    + Math.abs(from % board.size - move.to % board.size);
  if (distance !== 1) return state;
  const next = [...state];
  next[move.piece] = move.to;
  return isPackingState(board, next) ? next : state;
}

/** Destination anchors for a selected piece, in a stable order. */
export function legalPackingMoves(board: PackingBoard, state: PackingState, piece: number): number[] {
  if (!isPackingState(board, state) || !Number.isInteger(piece) || !board.pieces[piece]) return [];
  return [-board.size, -1, 1, board.size]
    .map(delta => state[piece] + delta)
    .filter(to => movePackingPiece(board, state, { piece, to }) !== state);
}

/** Empty entering cell to highlight, including when a wide piece overlaps itself. */
export function packingMoveTarget(board: PackingBoard, state: PackingState, move: PackingMove): number | null {
  const next = movePackingPiece(board, state, move);
  if (next === state) return null;
  const previousCells = packingCells(board, state, move.piece);
  return packingCells(board, next, move.piece).find(cell => !previousCells.includes(cell)) ?? null;
}

export function packingSolved(board: PackingBoard, state: PackingState): boolean {
  return isPackingState(board, state) && state[board.targetPiece] === board.targetAnchor;
}

/** Actual breadth-first search, independent of any prerecorded solution. */
export function solvePacking(board: PackingBoard, state: PackingState): PackingMove[] | null {
  if (!isPackingState(board, state)) return null;
  if (packingSolved(board, state)) return [];
  const queue: { state: PackingState; parent: number; move: PackingMove | null }[] = [
    { state, parent: -1, move: null },
  ];
  const visited = new Set([state.join(',')]);
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index].state;
    for (let piece = 0; piece < board.pieces.length; piece += 1) {
      for (const to of legalPackingMoves(board, current, piece)) {
        const move = { piece, to };
        const next = movePackingPiece(board, current, move);
        const key = next.join(',');
        if (visited.has(key)) continue;
        visited.add(key);
        queue.push({ state: next, parent: index, move });
        if (packingSolved(board, next)) {
          const result: PackingMove[] = [];
          for (let step = queue.length - 1; queue[step].parent !== -1; step = queue[step].parent) {
            result.push(queue[step].move!);
          }
          return result.reverse();
        }
      }
    }
  }
  return null;
}

/** The next shortest-path move from the player's current arrangement. */
export function packingHint(board: PackingBoard, state: PackingState): PackingMove | null {
  return solvePacking(board, state)?.[0] ?? null;
}
