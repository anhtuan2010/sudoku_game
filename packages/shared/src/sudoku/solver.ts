import type { GridSize } from "./index.js";
import { getBoxIndex, matrixToFlat } from "./utils.js";

function bitCount(mask: number): number {
  let count = 0;
  let current = mask;
  while (current !== 0) {
    current &= current - 1;
    count += 1;
  }
  return count;
}

function leastSignificantBit(mask: number): number {
  return mask & -mask;
}

function bitToValue(bit: number): number {
  return Math.log2(bit) + 1;
}

interface SolverState {
  board: Uint8Array;
  rowMasks: Uint32Array;
  colMasks: Uint32Array;
  boxMasks: Uint32Array;
  fullMask: number;
  size: GridSize;
}

function createSolverState(matrix: number[][], size: GridSize): SolverState | null {
  const board = matrixToFlat(matrix);
  const rowMasks = new Uint32Array(size);
  const colMasks = new Uint32Array(size);
  const boxMasks = new Uint32Array(size);
  const fullMask = (1 << size) - 1;

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const value = board[row * size + col];
      if (value === 0) {
        continue;
      }

      const bit = 1 << (value - 1);
      const box = getBoxIndex(row, col, size);
      if ((rowMasks[row] & bit) !== 0 || (colMasks[col] & bit) !== 0 || (boxMasks[box] & bit) !== 0) {
        return null;
      }

      rowMasks[row] |= bit;
      colMasks[col] |= bit;
      boxMasks[box] |= bit;
    }
  }

  return {
    board,
    rowMasks,
    colMasks,
    boxMasks,
    fullMask,
    size,
  };
}

function searchSolutions(state: SolverState, limit: number): number {
  const { board, rowMasks, colMasks, boxMasks, fullMask, size } = state;
  let targetIndex = -1;
  let targetMask = 0;
  let targetCount = Number.POSITIVE_INFINITY;

  for (let index = 0; index < board.length; index += 1) {
    if (board[index] !== 0) {
      continue;
    }

    const row = Math.floor(index / size);
    const col = index % size;
    const box = getBoxIndex(row, col, size);
    const mask = fullMask & ~(rowMasks[row] | colMasks[col] | boxMasks[box]);
    const count = bitCount(mask);

    if (count === 0) {
      return 0;
    }

    if (count < targetCount) {
      targetIndex = index;
      targetMask = mask;
      targetCount = count;
      if (count === 1) {
        break;
      }
    }
  }

  if (targetIndex === -1) {
    return 1;
  }

  const row = Math.floor(targetIndex / size);
  const col = targetIndex % size;
  const box = getBoxIndex(row, col, size);
  let solutions = 0;
  let mask = targetMask;

  while (mask !== 0 && solutions < limit) {
    const bit = leastSignificantBit(mask);
    const value = bitToValue(bit);

    board[targetIndex] = value;
    rowMasks[row] |= bit;
    colMasks[col] |= bit;
    boxMasks[box] |= bit;

    solutions += searchSolutions(state, limit - solutions);

    board[targetIndex] = 0;
    rowMasks[row] &= ~bit;
    colMasks[col] &= ~bit;
    boxMasks[box] &= ~bit;
    mask &= mask - 1;
  }

  return solutions;
}

export function countSolutions(matrix: number[][], size: GridSize, limit = 2): number {
  const state = createSolverState(matrix, size);
  if (!state) {
    return 0;
  }

  return searchSolutions(state, limit);
}

export function hasUniqueSolution(matrix: number[][], size: GridSize): boolean {
  return countSolutions(matrix, size, 2) === 1;
}
