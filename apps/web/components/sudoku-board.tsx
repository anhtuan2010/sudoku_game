"use client";

import { cellKey, valueToSymbol } from "@competitive-sudoku/shared";

import { cn } from "@/lib/utils";

interface SelectedCell {
  row: number;
  col: number;
}

interface SudokuBoardProps {
  size: 9 | 16;
  boxSize: number;
  givens: number[][];
  board: number[][];
  notes?: number[][][];
  invalidCells: string[];
  selectedCell: SelectedCell | null;
  highlightedValue?: number | null;
  interactive?: boolean;
  compact?: boolean;
  onSelect?: (row: number, col: number) => void;
}

function isRelatedCell(
  selectedCell: SelectedCell | null,
  row: number,
  col: number,
  boxSize: number,
): boolean {
  if (!selectedCell) {
    return false;
  }

  const inSameBox =
    Math.floor(selectedCell.row / boxSize) === Math.floor(row / boxSize) &&
    Math.floor(selectedCell.col / boxSize) === Math.floor(col / boxSize);

  return (
    selectedCell.row === row ||
    selectedCell.col === col ||
    inSameBox
  );
}

export function SudokuBoard({
  size,
  boxSize,
  givens,
  board,
  notes,
  invalidCells,
  selectedCell,
  highlightedValue = null,
  interactive = false,
  compact = false,
  onSelect,
}: SudokuBoardProps) {
  const invalidSet = new Set(invalidCells);
  const noteColumns = size === 9 ? "grid-cols-3" : "grid-cols-4";
  const minWidth = compact ? (size === 9 ? "min(100%, 18rem)" : "min(100%, 20rem)") : size === 9 ? "min(100%, 38rem)" : "min(100%, 48rem)";

  return (
    <div className="overflow-auto rounded-[2rem] border border-slate-900/8 bg-white/50 p-3 shadow-inner dark:border-white/10 dark:bg-slate-950/35">
      <div
        className="mx-auto grid gap-0 rounded-[1.5rem] border border-slate-900/10 bg-white/80 shadow-lg dark:border-white/10 dark:bg-slate-950/80"
        style={{
          gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
          width: minWidth,
        }}
      >
        {Array.from({ length: size }, (_, row) =>
          Array.from({ length: size }, (_, col) => {
            const givenValue = givens[row][col];
            const cellValue = board[row][col];
            const key = cellKey(row, col);
            const isGiven = givenValue !== 0;
            const isSelected = selectedCell?.row === row && selectedCell?.col === col;
            const isRelated = isRelatedCell(selectedCell, row, col, boxSize);
            const isInvalid = invalidSet.has(key);
            const isValueHighlighted = highlightedValue !== null && cellValue === highlightedValue;
            const cellNotes = notes?.[row]?.[col] ?? [];
            const showNotes = !isGiven && cellValue === 0 && cellNotes.length > 0;
            const textClass = compact
              ? size === 9
                ? "text-sm"
                : "text-[0.7rem]"
              : size === 9
                ? "text-xl md:text-2xl"
                : "text-sm md:text-base";

            const borderStyle = {
              borderTopWidth: row % boxSize === 0 ? 2 : 1,
              borderLeftWidth: col % boxSize === 0 ? 2 : 1,
              borderRightWidth: col === size - 1 ? 2 : (col + 1) % boxSize === 0 ? 2 : 1,
              borderBottomWidth: row === size - 1 ? 2 : (row + 1) % boxSize === 0 ? 2 : 1,
            } as const;
            const backgroundTone = isInvalid
              ? "bg-red-500/14"
              : isSelected
                ? "bg-[#7ea6ff] dark:bg-[#6f96ef]"
                : isValueHighlighted && isRelated
                  ? "bg-[#7ea6ff] dark:bg-[#678fe7]"
                  : isValueHighlighted
                    ? "bg-[#8db1ff] dark:bg-[#6b95eb]"
                    : isRelated
                      ? "bg-[#e2e8f5] dark:bg-slate-600/72"
                      : isGiven
                        ? "bg-slate-900/8 dark:bg-white/8"
                        : "";

            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelect?.(row, col)}
                className={cn(
                  "relative aspect-square border border-slate-900/10 transition",
                  compact ? "min-h-7 min-w-7" : size === 9 ? "min-h-10 min-w-10 md:min-h-14 md:min-w-14" : "min-h-8 min-w-8 md:min-h-10 md:min-w-10",
                  interactive && "cursor-pointer",
                  !interactive && "cursor-default",
                  backgroundTone,
                  isSelected && "z-10 ring-2 ring-inset ring-blue-700 dark:ring-blue-200",
                  !isSelected && isValueHighlighted && "ring-1 ring-inset ring-blue-600/95 dark:ring-blue-300/80",
                  isInvalid && "text-red-700 dark:text-red-200",
                )}
                style={borderStyle}
              >
                <div className="flex h-full w-full items-center justify-center">
                  {showNotes ? (
                    <div className={cn("grid h-full w-full place-items-center p-1 text-[0.52rem] text-slate-500 dark:text-slate-400", noteColumns, compact && "text-[0.4rem]")}>
                      {Array.from({ length: size }, (_, index) => index + 1).map((value) => (
                        <span
                          key={value}
                          className={cn(
                            "leading-none",
                            cellNotes.includes(value) ? "opacity-100" : "opacity-0",
                          )}
                        >
                          {valueToSymbol(size, value)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span
                      className={cn(
                        "font-semibold",
                        textClass,
                        isGiven && "font-black",
                        !isGiven && !isInvalid && "text-slate-700 dark:text-slate-100",
                      )}
                    >
                      {cellValue ? valueToSymbol(size, cellValue) : ""}
                    </span>
                  )}
                </div>
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}
