export const SIZE_TO_BOX: Record<9 | 16, number> = {
  9: 3,
  16: 4,
};

export const SYMBOLS_BY_SIZE: Record<9 | 16, string[]> = {
  9: ["1", "2", "3", "4", "5", "6", "7", "8", "9"],
  16: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B", "C", "D", "E", "F", "G"],
};

export function createMatrix<T>(size: number, createValue: () => T): T[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, createValue));
}

export function cloneMatrix<T>(matrix: T[][]): T[][] {
  return matrix.map((row) => [...row]);
}

export function matrixToFlat(matrix: number[][]): Uint8Array {
  return Uint8Array.from(matrix.flat());
}

export function flatToMatrix(flat: ArrayLike<number>, size: number): number[][] {
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => Number(flat[row * size + col] ?? 0)),
  );
}

export function countFilledCells(matrix: number[][]): number {
  let total = 0;
  for (const row of matrix) {
    for (const value of row) {
      if (value !== 0) {
        total += 1;
      }
    }
  }
  return total;
}

export function getBoxIndex(row: number, col: number, size: 9 | 16): number {
  const boxSize = SIZE_TO_BOX[size];
  return Math.floor(row / boxSize) * boxSize + Math.floor(col / boxSize);
}

export function randomize<T>(input: readonly T[]): T[] {
  const copy = [...input];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

export function cellKey(row: number, col: number): string {
  return `${row}:${col}`;
}

export function valueToSymbol(size: 9 | 16, value: number): string {
  return SYMBOLS_BY_SIZE[size][value - 1] ?? "";
}

export function symbolToValue(size: 9 | 16, symbol: string): number | null {
  const normalized = symbol.trim().toUpperCase();
  const value = SYMBOLS_BY_SIZE[size].indexOf(normalized);
  return value === -1 ? null : value + 1;
}
