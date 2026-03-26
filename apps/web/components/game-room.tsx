"use client";

import type { MatchSnapshot, NotificationPayload, PlayerSnapshot } from "@competitive-sudoku/shared";
import { normalizeRoomCode, symbolToValue } from "@competitive-sudoku/shared";
import {
  ArrowLeft,
  Copy,
  Crown,
  LockKeyhole,
  Radio,
  RefreshCcw,
  ShieldX,
  Volume2,
  VolumeX,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Keypad } from "@/components/keypad";
import { SudokuBoard } from "@/components/sudoku-board";
import { ThemeToggle } from "@/components/theme-toggle";
import { ToastStack } from "@/components/toast-stack";
import { playNotificationTone } from "@/lib/sound";
import { cn, formatDuration, titleCase } from "@/lib/utils";
import { useGameStore } from "@/stores/game-store";

function useTicker(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(interval);
  }, [intervalMs]);

  return now;
}

function displayElapsed(
  snapshot: MatchSnapshot,
  player: PlayerSnapshot,
  lastSnapshotAt: number | null,
  now: number,
): number {
  if (!lastSnapshotAt || snapshot.roomStatus !== "active" || player.status !== "active") {
    return player.elapsedMs;
  }

  return player.elapsedMs + (now - lastSnapshotAt);
}

function outcomeLabel(snapshot: MatchSnapshot, playerId: string | null): string {
  if (!snapshot.result || !playerId) {
    return "In progress";
  }

  if (snapshot.result.isDraw) {
    return "Draw";
  }

  return snapshot.result.winnerPlayerId === playerId ? "Victory" : "Defeat";
}

function resultReasonLabel(snapshot: MatchSnapshot): string {
  if (!snapshot.result) {
    return "The match is still live.";
  }

  if (snapshot.result.isDraw) {
    return "Both players were eliminated before a valid finish.";
  }

  if (snapshot.result.reason === "accepted-win") {
    return "The surviving player accepted the win after the opponent failed.";
  }

  if (snapshot.result.reason === "mistakes") {
    return "A player crossed the mistake limit.";
  }

  return "The puzzle was solved first and the final board is now revealed to both players.";
}

function resultHeadline(snapshot: MatchSnapshot): string {
  if (!snapshot.result) {
    return "Match in progress";
  }

  if (snapshot.result.isDraw) {
    return "Match drawn";
  }

  const winner = snapshot.players.find((entry) => entry.id === snapshot.result?.winnerPlayerId);
  return winner ? `${winner.name} wins` : "Match finished";
}

function statusTone(player: PlayerSnapshot, snapshot: MatchSnapshot): string {
  if (snapshot.result) {
    if (snapshot.result.isDraw) {
      return "text-amber-600 dark:text-amber-300";
    }

    return snapshot.result.winnerPlayerId === player.id
      ? "text-emerald-600 dark:text-emerald-300"
      : "text-red-600 dark:text-red-300";
  }

  if (player.status === "failed") {
    return "text-red-600 dark:text-red-300";
  }
  if (player.status === "solved") {
    return "text-emerald-600 dark:text-emerald-300";
  }
  return "text-slate-700 dark:text-slate-200";
}

function isEditable(snapshot: MatchSnapshot, player: PlayerSnapshot | null): boolean {
  return Boolean(snapshot.role === "player" && player && snapshot.roomStatus === "active" && player.status === "active");
}

export function GameRoom({ roomCode }: { roomCode: string }) {
  const normalizedRoomCode = normalizeRoomCode(roomCode);
  const bootstrap = useGameStore((state) => state.bootstrap);
  const resumeRoom = useGameStore((state) => state.resumeRoom);
  const snapshot = useGameStore((state) => state.snapshot);
  const currentSession = useGameStore((state) => state.currentSession);
  const selectedCell = useGameStore((state) => state.selectedCell);
  const setSelectedCell = useGameStore((state) => state.setSelectedCell);
  const notesMode = useGameStore((state) => state.notesMode);
  const toggleNotesMode = useGameStore((state) => state.toggleNotesMode);
  const applySelectedValue = useGameStore((state) => state.applySelectedValue);
  const eraseSelectedCell = useGameStore((state) => state.eraseSelectedCell);
  const undoMove = useGameStore((state) => state.undoMove);
  const resolveWinDecision = useGameStore((state) => state.resolveWinDecision);
  const restartMatch = useGameStore((state) => state.restartMatch);
  const connectionState = useGameStore((state) => state.connectionState);
  const error = useGameStore((state) => state.error);
  const lastSnapshotAt = useGameStore((state) => state.lastSnapshotAt);
  const soundEnabled = useGameStore((state) => state.soundEnabled);
  const toggleSound = useGameStore((state) => state.toggleSound);
  const toasts = useGameStore((state) => state.toasts);
  const now = useTicker();
  const [copied, setCopied] = useState(false);
  const [focusedValue, setFocusedValue] = useState<number | null>(null);
  const lastToastId = useRef<string | null>(null);

  useEffect(() => {
    bootstrap();
    resumeRoom(normalizedRoomCode);
  }, [bootstrap, normalizedRoomCode, resumeRoom]);

  useEffect(() => {
    const latestToast = toasts.at(-1);
    if (!latestToast || latestToast.id === lastToastId.current || !soundEnabled) {
      return;
    }

    lastToastId.current = latestToast.id;
    const payload: NotificationPayload = {
      level: latestToast.level,
      title: latestToast.title,
      message: latestToast.message,
    };
    playNotificationTone(payload);
  }, [soundEnabled, toasts]);

  useEffect(() => {
    setFocusedValue(null);
  }, [snapshot?.puzzle.id]);

  useEffect(() => {
    if (!snapshot) {
      return;
    }

    const puzzleSize = snapshot.puzzle.size;

    function onKeyDown(event: KeyboardEvent): void {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) {
        return;
      }

      if (event.key === "Backspace" || event.key === "Delete") {
        event.preventDefault();
        eraseSelectedCell();
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        undoMove();
        return;
      }

      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        toggleNotesMode();
        return;
      }

      const value = symbolToValue(puzzleSize, event.key);
      if (!value) {
        return;
      }

      event.preventDefault();
      setFocusedValue(value);
      applySelectedValue(value);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [applySelectedValue, eraseSelectedCell, snapshot, toggleNotesMode, undoMove]);

  const players = snapshot?.players ?? [];
  const myPlayer = snapshot
    ? snapshot.players.find((entry) => entry.id === snapshot.yourPlayerId) ?? null
    : null;
  const opponent = snapshot
    ? snapshot.players.find((entry) => entry.id !== snapshot.yourPlayerId) ?? null
    : null;
  const canEdit = Boolean(snapshot && isEditable(snapshot, myPlayer));
  const selectedValue =
    myPlayer && selectedCell ? myPlayer.board[selectedCell.row]?.[selectedCell.col] ?? 0 : 0;
  const highlightedValue = focusedValue ?? (selectedValue || null);
  const showOpponentBoard = Boolean(
    snapshot &&
      snapshot.role === "player" &&
      opponent &&
      snapshot.opponentBoardsVisible &&
      opponent.boardVisible,
  );

  function handleSelectCell(row: number, col: number): void {
    setSelectedCell({ row, col });
    const value = myPlayer?.board[row]?.[col] ?? snapshot?.puzzle.givens[row]?.[col] ?? 0;
    setFocusedValue(value || null);
  }

  function handleValueSelect(value: number): void {
    setFocusedValue(value);
    applySelectedValue(value);
  }

  async function handleCopyRoomCode(): Promise<void> {
    await navigator.clipboard.writeText(normalizedRoomCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  if (!snapshot) {
    return (
      <main className="shell-grid min-h-screen px-4 py-6 sm:px-6">
        <ToastStack />
        <div className="mx-auto flex min-h-[80vh] max-w-3xl items-center">
          <div className="panel-strong w-full rounded-[2rem] p-8 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">Room {normalizedRoomCode}</p>
            <h1 className="mt-4 font-display text-4xl font-black">Connecting to live state</h1>
            <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
              {error ?? "Restoring the saved session and opening the realtime channel."}
            </p>
            <div className="mt-8 flex justify-center">
              <Link href="/" className="button-secondary rounded-2xl px-5 py-3">
                Return to lobby
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="shell-grid min-h-screen px-4 py-5 sm:px-6 lg:px-8">
      <ToastStack />

      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6">
        <header className="panel flex flex-col gap-4 rounded-[2rem] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="button-secondary h-11 w-11 rounded-full p-0" aria-label="Back to lobby">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">Room Code</p>
              <div className="mt-1 flex items-center gap-3">
                <h1 className="font-display text-3xl font-black tracking-[0.12em]">{snapshot.roomCode}</h1>
                <button type="button" onClick={() => void handleCopyRoomCode()} className="button-secondary gap-2 rounded-2xl px-3 py-2">
                  <Copy className="h-4 w-4" />
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-full border border-slate-900/8 bg-white/55 px-4 py-2 text-sm font-medium dark:border-white/10 dark:bg-slate-950/45">
              {snapshot.queueMode === "matchmaking" ? "Quick Match" : "Private Room"}
            </div>
            <div className="rounded-full border border-slate-900/8 bg-white/55 px-4 py-2 text-sm font-medium dark:border-white/10 dark:bg-slate-950/45">
              {snapshot.puzzle.size}x{snapshot.puzzle.size} • {titleCase(snapshot.puzzle.difficulty)}
            </div>
            <div className="rounded-full border border-slate-900/8 bg-white/55 px-4 py-2 text-sm font-medium dark:border-white/10 dark:bg-slate-950/45">
              {connectionState}
            </div>
            <button
              type="button"
              onClick={toggleSound}
              className="button-secondary h-11 w-11 rounded-full p-0"
              aria-label="Toggle sound"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <ThemeToggle />
          </div>
        </header>

        {snapshot.result && (
          <section className="panel-strong rounded-[2rem] p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">Match Result</p>
            <div className="mt-3 flex flex-col gap-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div className="inline-flex rounded-full border border-slate-900/8 bg-white/55 px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-600 dark:border-white/10 dark:bg-slate-950/45 dark:text-slate-300">
                    {resultHeadline(snapshot)}
                  </div>
                  <h2 className="mt-3 font-display text-4xl font-black">{outcomeLabel(snapshot, snapshot.yourPlayerId)}</h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{resultReasonLabel(snapshot)}</p>
                </div>
                <div className="flex flex-col items-start gap-3 sm:items-end">
                  <div className="text-sm text-slate-600 dark:text-slate-400">
                    Spectators: {snapshot.spectatorCount}
                  </div>
                  {snapshot.role === "player" && snapshot.restartAvailable && (
                    <button
                      type="button"
                      onClick={restartMatch}
                      className="button-secondary gap-2 rounded-2xl px-4 py-3"
                    >
                      <RefreshCcw className="h-4 w-4" />
                      Play again
                    </button>
                  )}
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {players.map((player) => {
                  const elapsed = displayElapsed(snapshot, player, lastSnapshotAt, now);
                  const solvedAllCells = player.filledCells === snapshot.puzzle.size * snapshot.puzzle.size;
                  return (
                    <div key={`${player.id}-result`} className="rounded-[1.75rem] border border-slate-900/8 bg-white/55 p-4 dark:border-white/10 dark:bg-slate-950/40">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
                            {snapshot.yourPlayerId === player.id ? "You" : player.seat === 0 ? "Seat One" : "Seat Two"}
                          </p>
                          <h3 className={cn("mt-2 font-display text-2xl font-black", statusTone(player, snapshot))}>{player.name}</h3>
                        </div>
                        <div className="rounded-full border border-slate-900/8 bg-white/70 px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] dark:border-white/10 dark:bg-slate-900/70">
                          {snapshot.result?.isDraw
                            ? "Draw"
                            : snapshot.result?.winnerPlayerId === player.id
                              ? "Winner"
                              : "Loser"}
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
                        <div className="rounded-2xl bg-slate-900/5 p-3 dark:bg-white/5">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Time</p>
                          <p className="mt-2 font-semibold">{formatDuration(elapsed)}</p>
                        </div>
                        <div className="rounded-2xl bg-slate-900/5 p-3 dark:bg-white/5">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Mistakes</p>
                          <p className="mt-2 font-semibold">
                            {player.mistakes}/{player.maxMistakes + 1}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-slate-900/5 p-3 dark:bg-white/5">
                          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Board</p>
                          <p className="mt-2 font-semibold">{solvedAllCells ? "Complete" : `${player.filledCells} filled`}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {snapshot.roomStatus === "waiting" && (
          <section className="panel rounded-[2rem] p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">Waiting For Second Player</p>
            <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">
              Share room code <span className="font-semibold">{snapshot.roomCode}</span>. The same generated puzzle is already locked in and
              the timer will start when the second seat connects.
            </p>
          </section>
        )}

        <section className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_380px]">
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              {players.map((player) => {
                const elapsed = displayElapsed(snapshot, player, lastSnapshotAt, now);
                return (
                  <div key={player.id} className="panel rounded-[2rem] p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">
                          {snapshot.yourPlayerId === player.id ? "You" : player.seat === 0 ? "Seat One" : "Seat Two"}
                        </p>
                        <h3 className={cn("mt-2 font-display text-3xl font-black", statusTone(player, snapshot))}>{player.name}</h3>
                      </div>
                      <div className="rounded-full border border-slate-900/8 bg-white/60 px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] dark:border-white/10 dark:bg-slate-950/40">
                        {player.disconnected ? "Disconnected" : player.status}
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-3 gap-3 text-sm">
                      <div className="rounded-2xl bg-white/60 p-3 dark:bg-slate-950/40">
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Time</p>
                        <p className="mt-2 font-semibold">{formatDuration(elapsed)}</p>
                      </div>
                      <div className="rounded-2xl bg-white/60 p-3 dark:bg-slate-950/40">
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Mistakes</p>
                        <p className="mt-2 font-semibold">{player.mistakes}</p>
                      </div>
                      <div className="rounded-2xl bg-white/60 p-3 dark:bg-slate-950/40">
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Filled</p>
                        <p className="mt-2 font-semibold">{player.filledCells}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {snapshot.role === "spectator" ? (
              <div className="grid gap-6 xl:grid-cols-2">
                {players.map((player) => (
                  <section key={player.id} className="panel-strong rounded-[2rem] p-4 sm:p-5">
                    <div className="mb-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Board View</p>
                        <h2 className="mt-1 font-display text-3xl font-black">{player.name}</h2>
                      </div>
                      <div className="rounded-full bg-orange-500/10 px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-orange-700 dark:text-orange-200">
                        Spectator
                      </div>
                    </div>
                    <SudokuBoard
                      size={snapshot.puzzle.size}
                      boxSize={snapshot.puzzle.boxSize}
                      givens={snapshot.puzzle.givens}
                      board={player.board}
                      invalidCells={player.invalidCells}
                      selectedCell={null}
                      compact={snapshot.puzzle.size === 16}
                    />
                  </section>
                ))}
              </div>
            ) : myPlayer ? (
              <section className="panel-strong rounded-[2rem] p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Your Board</p>
                    <h2 className="mt-1 font-display text-3xl font-black">{myPlayer.name}</h2>
                  </div>
                  <div className="rounded-full border border-orange-500/25 bg-orange-500/10 px-4 py-2 text-sm font-semibold text-orange-700 dark:text-orange-200">
                    Notes: {notesMode ? "ON" : "OFF"}
                  </div>
                </div>
                <SudokuBoard
                  size={snapshot.puzzle.size}
                  boxSize={snapshot.puzzle.boxSize}
                  givens={snapshot.puzzle.givens}
                  board={myPlayer.board}
                  notes={myPlayer.notes}
                  invalidCells={myPlayer.invalidCells}
                  selectedCell={selectedCell}
                  highlightedValue={highlightedValue}
                  interactive={canEdit}
                  onSelect={handleSelectCell}
                />
              </section>
            ) : null}

            {snapshot.result && snapshot.solutionBoard && (
              <section className="panel rounded-[2rem] p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Final Result</p>
                    <h2 className="mt-1 font-display text-3xl font-black">Solved Reference Board</h2>
                  </div>
                  <div className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-200">
                    Revealed after match finish
                  </div>
                </div>
                <SudokuBoard
                  size={snapshot.puzzle.size}
                  boxSize={snapshot.puzzle.boxSize}
                  givens={snapshot.puzzle.givens}
                  board={snapshot.solutionBoard}
                  invalidCells={[]}
                  selectedCell={null}
                  compact={snapshot.puzzle.size === 16}
                />
              </section>
            )}
          </div>

          <aside className="space-y-4 sm:space-y-6">
            <section className="panel hidden rounded-[2rem] p-5 sm:block">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">System Design</p>
              <div className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <p>
                  The backend owns the puzzle solution, validates every move, tracks mistake history, and broadcasts per-session snapshots so
                  reconnects and spectators stay consistent.
                </p>
                <p>
                  Simultaneous moves do not conflict because each player has an isolated board reducer on the server, while both views stay in
                  sync inside the same room stream.
                </p>
              </div>
            </section>

            {snapshot.role === "player" && (
              <section className="panel rounded-[2rem] p-4 sm:p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <p className="hidden text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 sm:block">Controls</p>
                    <h2 className="mt-1 font-display text-2xl font-black">Keypad</h2>
                  </div>
                  <div className="rounded-full border border-slate-900/8 bg-white/60 px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] dark:border-white/10 dark:bg-slate-950/40">
                    {canEdit ? "Live" : snapshot.roomStatus}
                  </div>
                </div>

                <p className="mb-4 hidden text-sm text-slate-600 dark:text-slate-400 sm:block">
                  Keyboard: values, <span className="font-semibold">N</span> for notes, <span className="font-semibold">Backspace</span> to erase,
                  <span className="font-semibold"> Ctrl/Cmd+Z</span> to undo.
                </p>
                <p className="mb-4 hidden text-sm text-slate-600 dark:text-slate-400 sm:block">
                  Small numbers under the keypad show how many correct positions are still missing for each symbol.
                </p>

                <Keypad
                  symbols={snapshot.puzzle.symbols}
                  notesMode={notesMode}
                  disabled={!canEdit}
                  activeValue={highlightedValue}
                  remainingCounts={myPlayer?.remainingCounts}
                  onToggleNotes={toggleNotesMode}
                  onUndo={undoMove}
                  onErase={eraseSelectedCell}
                  onValueSelect={handleValueSelect}
                />
              </section>
            )}

            {snapshot.role === "player" && opponent && (
              <section className="panel-strong rounded-[2rem] p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Opponent Board</p>
                    <h2 className="mt-1 font-display text-2xl font-black">{opponent.name}</h2>
                  </div>
                  <div className={cn("text-sm font-semibold", statusTone(opponent, snapshot))}>
                    {showOpponentBoard ? (
                      <span className="inline-flex items-center gap-2">
                        <Radio className="h-4 w-4" />
                        {snapshot.result ? "Final board revealed" : "Live sync unlocked"}
                      </span>
                    ) : snapshot.result?.winnerPlayerId === opponent.id ? (
                      <span className="inline-flex items-center gap-2">
                        <Crown className="h-4 w-4" />
                        Leading finish
                      </span>
                    ) : opponent.status === "failed" ? (
                      <span className="inline-flex items-center gap-2">
                        <ShieldX className="h-4 w-4" />
                        Eliminated
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <LockKeyhole className="h-4 w-4" />
                        Hidden during race
                      </span>
                    )}
                  </div>
                </div>

                {showOpponentBoard ? (
                  <SudokuBoard
                    size={snapshot.puzzle.size}
                    boxSize={snapshot.puzzle.boxSize}
                    givens={snapshot.puzzle.givens}
                    board={opponent.board}
                    invalidCells={opponent.invalidCells}
                    selectedCell={null}
                    compact
                  />
                ) : (
                  <div className="rounded-[1.75rem] border border-dashed border-slate-300/70 bg-white/45 p-6 text-sm text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-300">
                    Opponent progress stays hidden while both players are still racing. It only becomes visible if one player is eliminated and
                    the surviving player chooses <span className="font-semibold">Continue solving</span>.
                  </div>
                )}
              </section>
            )}

            {snapshot.canAcceptWin && (
              <section className="panel-strong rounded-[2rem] p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Opponent Failed</p>
                <h2 className="mt-2 font-display text-3xl font-black">Choose the finish</h2>
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                  Your opponent exceeded the mistake limit. Accept the win now or continue solving to finish on the board.
                </p>
                <div className="mt-5 flex flex-col gap-3">
                  <button type="button" onClick={() => resolveWinDecision("accept")} className="button-primary rounded-2xl py-3">
                    Accept win
                  </button>
                  <button type="button" onClick={() => resolveWinDecision("continue")} className="button-secondary rounded-2xl py-3">
                    Continue solving
                  </button>
                </div>
              </section>
            )}

            <section className="panel rounded-[2rem] p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Session</p>
              <div className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <p>Role: {snapshot.role}</p>
                <p>Status: {snapshot.roomStatus}</p>
                <p>Spectators: {snapshot.spectatorCount}</p>
                <p>Reconnect: supported by saved session token in local storage.</p>
                {currentSession && <p>Identity: {currentSession.name}</p>}
              </div>
            </section>

            {!error ? null : (
              <section className="rounded-[2rem] border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-700 dark:text-red-200">
                {error}
              </section>
            )}
          </aside>
        </section>
      </div>
    </main>
  );
}
