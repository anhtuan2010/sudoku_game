export type GridSize = 9 | 16;
export type Difficulty = "easy" | "medium" | "hard" | "expert" | "extreme";

export interface SudokuPuzzle {
  id: string;
  size: GridSize;
  boxSize: number;
  difficulty: Difficulty;
  symbols: string[];
  givens: number[][];
  solution: number[][];
  givensCount: number;
  generationMs: number;
}

export * from "./generator.js";
export * from "./solver.js";
export * from "./utils.js";
