"use client";

import { Eraser, RotateCcw, StickyNote } from "lucide-react";

import { cn } from "@/lib/utils";

interface KeypadProps {
  symbols: string[];
  notesMode: boolean;
  disabled: boolean;
  activeValue?: number | null;
  remainingCounts?: number[];
  onValueSelect: (value: number) => void;
  onUndo: () => void;
  onErase: () => void;
  onToggleNotes: () => void;
}

export function Keypad({
  symbols,
  notesMode,
  disabled,
  activeValue = null,
  remainingCounts = [],
  onValueSelect,
  onUndo,
  onErase,
  onToggleNotes,
}: KeypadProps) {
  const desktopGridColumns = symbols.length <= 9 ? "sm:grid-cols-5" : "sm:grid-cols-4";

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <button
          type="button"
          disabled={disabled}
          onClick={onToggleNotes}
          className={cn(
            "button-secondary gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:gap-2 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm",
            disabled && "cursor-not-allowed opacity-50",
            notesMode && "border-orange-500/40 bg-orange-500/12 text-orange-700 dark:text-orange-200",
          )}
        >
          <StickyNote className="h-4 w-4" />
          Notes
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={onUndo}
          className={cn(
            "button-secondary gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:gap-2 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm",
            disabled && "cursor-not-allowed opacity-50",
          )}
        >
          <RotateCcw className="h-4 w-4" />
          Undo
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={onErase}
          className={cn(
            "button-secondary gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:gap-2 sm:rounded-2xl sm:px-4 sm:py-3 sm:text-sm",
            disabled && "cursor-not-allowed opacity-50",
          )}
        >
          <Eraser className="h-4 w-4" />
          Erase
        </button>
      </div>

      <div className={cn("flex gap-2 overflow-x-auto pb-1 sm:grid sm:gap-3 sm:overflow-visible sm:pb-0", desktopGridColumns)}>
        {symbols.map((symbol, index) => (
          (() => {
            const value = index + 1;
            const isActive = activeValue === value;
            const remaining = remainingCounts[index];

            return (
          <button
            key={symbol}
            type="button"
            disabled={disabled}
            onClick={() => onValueSelect(value)}
            className={cn(
              "min-w-[3.1rem] flex-shrink-0 rounded-xl border px-2 py-2.5 transition sm:min-w-0 sm:rounded-2xl sm:px-3 sm:py-3",
              disabled
                ? "cursor-not-allowed border-slate-300/60 bg-slate-200/50 text-slate-400 dark:border-slate-700/60 dark:bg-slate-900/50 dark:text-slate-600"
                : "border-slate-300/70 bg-white/70 hover:-translate-y-0.5 hover:border-orange-400/50 hover:bg-orange-500/8 dark:border-slate-700/70 dark:bg-slate-950/50",
              !disabled && isActive && "border-sky-500/50 bg-sky-500/12 text-sky-700 dark:text-sky-200",
            )}
          >
            <div className="flex flex-col items-center justify-center gap-1">
              <span className="text-base font-semibold sm:text-lg">{symbol}</span>
              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 sm:text-xs">
                {remaining ?? "\u2014"}
              </span>
            </div>
          </button>
            );
          })()
        ))}
      </div>
    </div>
  );
}
