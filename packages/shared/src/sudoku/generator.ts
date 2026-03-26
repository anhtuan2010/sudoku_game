import { countSolutions } from "./solver.js";
import type { Difficulty, GridSize, SudokuPuzzle } from "./index.js";
import {
  countFilledCells,
  flatToMatrix,
  matrixToFlat,
  randomize,
  SIZE_TO_BOX,
  SYMBOLS_BY_SIZE,
} from "./utils.js";

const TARGET_CLUES: Record<GridSize, Record<Difficulty, number>> = {
  9: {
    easy: 42,
    medium: 36,
    hard: 31,
    expert: 27,
    extreme: 23,
  },
  16: {
    easy: 170,
    medium: 154,
    hard: 138,
    expert: 122,
    extreme: 110,
  },
};

function randomId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.randomUUID) {
    return cryptoApi.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function generateSolvedBoard(size: GridSize): number[][] {
  const boxSize = SIZE_TO_BOX[size];
  const groups = randomize(Array.from({ length: boxSize }, (_, index) => index));
  const rows = groups.flatMap((group) =>
    randomize(Array.from({ length: boxSize }, (_, index) => group * boxSize + index)),
  );
  const cols = randomize(Array.from({ length: boxSize }, (_, index) => index)).flatMap((group) =>
    randomize(Array.from({ length: boxSize }, (_, index) => group * boxSize + index)),
  );
  const values = randomize(Array.from({ length: size }, (_, index) => index + 1));

  return Array.from({ length: size }, (_, rowIndex) =>
    Array.from({ length: size }, (_, colIndex) => {
      const row = rows[rowIndex];
      const col = cols[colIndex];
      const valueIndex =
        (boxSize * (row % boxSize) + Math.floor(row / boxSize) + col) % size;
      return values[valueIndex];
    }),
  );
}

function removeCells(solution: number[][], size: GridSize, difficulty: Difficulty): number[][] {
  const targetClues = TARGET_CLUES[size][difficulty];
  const puzzle = solution.map((row) => [...row]);
  const flatPuzzle = matrixToFlat(puzzle);
  const indices = randomize(Array.from({ length: size * size }, (_, index) => index));

  for (const index of indices) {
    if (countFilledCells(flatToMatrix(flatPuzzle, size)) <= targetClues) {
      break;
    }

    const previousValue = flatPuzzle[index];
    flatPuzzle[index] = 0;
    const candidate = flatToMatrix(flatPuzzle, size);

    if (countSolutions(candidate, size, 2) !== 1) {
      flatPuzzle[index] = previousValue;
    }
  }

  return flatToMatrix(flatPuzzle, size);
}

export function generateSudokuPuzzle(size: GridSize, difficulty: Difficulty): SudokuPuzzle {
  const startedAt = performance.now();
  const solution = generateSolvedBoard(size);
  const givens = removeCells(solution, size, difficulty);

  return {
    id: randomId(),
    size,
    boxSize: SIZE_TO_BOX[size],
    difficulty,
    symbols: SYMBOLS_BY_SIZE[size],
    givens,
    solution,
    givensCount: countFilledCells(givens),
    generationMs: Math.round(performance.now() - startedAt),
  };
}
