/** Public photo-puzzle rules. Tile ids describe positions in a three-by-three grid. */
export const INITIAL_SWAPS: number[][] = [
  [1, 0, 2, 3, 7, 5, 6, 4, 8],
  [0, 1, 5, 3, 4, 2, 8, 7, 6],
  [3, 1, 2, 0, 8, 5, 7, 6, 4],
];

export const MISSING_TILES = [1, 4, 7];

export function isPermutation(tiles: unknown): tiles is number[] {
  return Array.isArray(tiles) && tiles.length === 9 && new Set(tiles).size === 9
    && Array.from(tiles).every(tile => Number.isInteger(tile) && tile >= 0 && tile < 9);
}

export function photoSolved(tiles: number[]): boolean {
  return isPermutation(tiles) && tiles.every((tile, position) => tile === position);
}

/** Invalid positions or a repeated selection leave the original array untouched. */
export function swapTiles(tiles: number[], a: number, b: number): number[] {
  if (!isPermutation(tiles) || !Number.isInteger(a) || !Number.isInteger(b)
    || a < 0 || a >= 9 || b < 0 || b >= 9 || a === b) return tiles;
  const result = [...tiles];
  [result[a], result[b]] = [result[b], result[a]];
  return result;
}

/** Place one incorrect tile at its correct position with exactly one swap. */
export function photoHint(tiles: number[]): number[] {
  if (!isPermutation(tiles)) return tiles;
  const position = tiles.findIndex((tile, index) => tile !== index);
  return position === -1 ? tiles : swapTiles(tiles, position, tiles.indexOf(position));
}

export function validPlacement(placed: unknown): placed is number[] {
  return Array.isArray(placed) && placed.length <= MISSING_TILES.length
    && new Set(placed).size === placed.length
    && Array.from(placed).every(piece => Number.isInteger(piece) && MISSING_TILES.includes(piece));
}

/** A wrong match has no penalty and changes no state. */
export function placePiece(placed: number[], piece: number, slot: number): number[] {
  if (!validPlacement(placed) || !Number.isInteger(piece) || piece !== slot
    || !MISSING_TILES.includes(piece) || placed.includes(piece)) return placed;
  return [...placed, piece];
}

export function completionSolved(placed: number[]): boolean {
  return validPlacement(placed) && placed.length === MISSING_TILES.length;
}

/** Fill only the first remaining gap; solved or corrupt state stays untouched. */
export function completionHint(placed: number[]): number[] {
  if (!validPlacement(placed)) return placed;
  const piece = MISSING_TILES.find(tile => !placed.includes(tile));
  return piece === undefined ? placed : placePiece(placed, piece, piece);
}
