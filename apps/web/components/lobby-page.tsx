"use client";

import type { Difficulty, GridSize, QueueMode, RoomSettings } from "@competitive-sudoku/shared";
import { normalizeRoomCode } from "@competitive-sudoku/shared";
import { ArrowRight, Eye, Rocket, ShieldCheck, Sword, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";

import { ThemeToggle } from "@/components/theme-toggle";
import { ToastStack } from "@/components/toast-stack";
import { cn, titleCase } from "@/lib/utils";
import { useGameStore } from "@/stores/game-store";

type LobbyMode = "create" | "join" | "matchmaking" | "spectate";

const difficulties: Difficulty[] = ["easy", "medium", "hard", "expert", "extreme"];
const gridSizes: GridSize[] = [9, 16];

const modeMeta: Record<
  LobbyMode,
  {
    label: string;
    eyebrow: string;
    description: string;
    icon: typeof Users;
  }
> = {
  create: {
    label: "Private room",
    eyebrow: "Room Code",
    description: "Generate a puzzle now and invite a second player into the same board.",
    icon: Users,
  },
  join: {
    label: "Join room",
    eyebrow: "Direct Entry",
    description: "Use a shared room code and attach to an existing live match.",
    icon: Sword,
  },
  matchmaking: {
    label: "Quick match",
    eyebrow: "Queue",
    description: "Pair with the next player requesting the same board size and difficulty.",
    icon: Rocket,
  },
  spectate: {
    label: "Spectate",
    eyebrow: "Observer",
    description: "Watch both boards update in real time without touching the puzzle.",
    icon: Eye,
  },
};

function settingsFor(gridSize: GridSize, difficulty: Difficulty, queueMode: QueueMode): RoomSettings {
  return {
    gridSize,
    difficulty,
    queueMode,
  };
}

export function LobbyPage() {
  const router = useRouter();
  const bootstrap = useGameStore((state) => state.bootstrap);
  const playerName = useGameStore((state) => state.playerName);
  const setPlayerName = useGameStore((state) => state.setPlayerName);
  const createPrivateRoom = useGameStore((state) => state.createPrivateRoom);
  const joinPrivateRoom = useGameStore((state) => state.joinPrivateRoom);
  const quickMatch = useGameStore((state) => state.quickMatch);
  const spectateRoom = useGameStore((state) => state.spectateRoom);
  const loading = useGameStore((state) => state.loading);
  const error = useGameStore((state) => state.error);

  const [isPending, startTransition] = useTransition();
  const [mode, setMode] = useState<LobbyMode>("create");
  const [gridSize, setGridSize] = useState<GridSize>(9);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [roomCode, setRoomCode] = useState("");

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const submitting = loading || isPending;
  const meta = modeMeta[mode];
  const modeList = useMemo(() => Object.entries(modeMeta) as Array<[LobbyMode, typeof meta]>, []);

  async function handleSubmit(): Promise<void> {
    const normalizedCode = normalizeRoomCode(roomCode);
    if (mode === "join") {
      const ticket = await joinPrivateRoom(normalizedCode);
      router.push(`/room/${ticket.roomCode}`);
      return;
    }

    if (mode === "spectate") {
      const ticket = await spectateRoom(normalizedCode);
      router.push(`/room/${ticket.roomCode}`);
      return;
    }

    if (mode === "matchmaking") {
      const ticket = await quickMatch(settingsFor(gridSize, difficulty, "matchmaking"));
      router.push(`/room/${ticket.roomCode}`);
      return;
    }

    const ticket = await createPrivateRoom(settingsFor(gridSize, difficulty, "room"));
    router.push(`/room/${ticket.roomCode}`);
  }

  return (
    <main className="shell-grid min-h-screen px-4 py-6 sm:px-6 lg:px-10">
      <ToastStack />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="font-display text-2xl font-black tracking-tight">
            Sudoku Duel
          </Link>
          <ThemeToggle />
        </div>

        <section className="grid gap-6 lg:grid-cols-[1.2fr_0.95fr]">
          <div className="panel rounded-[2rem] p-8 sm:p-10">
            <div className="fade-up inline-flex items-center gap-2 rounded-full border border-orange-500/25 bg-orange-500/8 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-orange-700 dark:text-orange-200">
              <ShieldCheck className="h-4 w-4" />
              Authoritative Realtime Sudoku
            </div>

            <div className="mt-8 max-w-2xl space-y-6">
              <h1 className="font-display text-5xl font-black leading-none tracking-tight sm:text-6xl">
                Competitive Sudoku for
                <span className="block text-orange-600 dark:text-orange-300">head-to-head finishes.</span>
              </h1>

              <p className="max-w-xl text-base leading-7 text-slate-700 dark:text-slate-300">
                Two players, one generated board, immediate server-side validation, notes mode, undo, mistake elimination,
                and a result screen the moment the race ends.
              </p>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-3xl border border-slate-900/8 bg-white/65 p-5 dark:border-white/10 dark:bg-slate-950/45">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Frontend</p>
                  <p className="mt-3 font-display text-2xl font-black">Next.js 15</p>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">App Router, Tailwind, Zustand, responsive keypad-first UI.</p>
                </div>
                <div className="rounded-3xl border border-slate-900/8 bg-white/65 p-5 dark:border-white/10 dark:bg-slate-950/45">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Realtime</p>
                  <p className="mt-3 font-display text-2xl font-black">Socket.IO</p>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Room codes, matchmaking, reconnect, spectator sync.</p>
                </div>
                <div className="rounded-3xl border border-slate-900/8 bg-white/65 p-5 dark:border-white/10 dark:bg-slate-950/45">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">Engine</p>
                  <p className="mt-3 font-display text-2xl font-black">Shared TS</p>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">9x9 and 16x16 puzzle generation with uniqueness checks.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="panel-strong rounded-[2rem] p-6 sm:p-8">
            <div className="mb-6">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-slate-500">{meta.eyebrow}</p>
              <div className="mt-3 flex items-center gap-3">
                <div className="rounded-2xl bg-orange-500/12 p-3 text-orange-700 dark:text-orange-200">
                  <meta.icon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-3xl font-black">{meta.label}</h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{meta.description}</p>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {modeList.map(([entryMode, entryMeta]) => (
                <button
                  key={entryMode}
                  type="button"
                  onClick={() => setMode(entryMode)}
                  className={cn(
                    "rounded-2xl border px-4 py-3 text-left transition",
                    mode === entryMode
                      ? "border-orange-500/40 bg-orange-500/10 shadow-[0_16px_40px_rgba(249,115,22,0.14)]"
                      : "border-slate-900/8 bg-white/55 hover:border-orange-400/30 hover:bg-orange-500/6 dark:border-white/10 dark:bg-slate-950/40",
                  )}
                >
                  <p className="text-sm font-semibold">{entryMeta.label}</p>
                  <p className="mt-1 text-xs text-slate-500">{entryMeta.eyebrow}</p>
                </button>
              ))}
            </div>

            <div className="mt-6 space-y-5">
              <label className="block">
                <span className="mb-2 block text-sm font-semibold">Player name</span>
                <input
                  value={playerName}
                  onChange={(event) => setPlayerName(event.target.value)}
                  placeholder="Enter your handle"
                  className="input-shell"
                  maxLength={20}
                />
              </label>

              {(mode === "join" || mode === "spectate") && (
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold">Room code</span>
                  <input
                    value={roomCode}
                    onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
                    placeholder="ABC123"
                    className="input-shell uppercase tracking-[0.3em]"
                    maxLength={6}
                  />
                </label>
              )}

              {(mode === "create" || mode === "matchmaking") && (
                <>
                  <div>
                    <p className="mb-3 text-sm font-semibold">Grid size</p>
                    <div className="grid grid-cols-2 gap-3">
                      {gridSizes.map((entry) => (
                        <button
                          key={entry}
                          type="button"
                          onClick={() => setGridSize(entry)}
                          className={cn(
                            "rounded-2xl border px-4 py-3 text-sm font-semibold transition",
                            gridSize === entry
                              ? "border-orange-500/40 bg-orange-500/10"
                              : "border-slate-900/8 bg-white/55 dark:border-white/10 dark:bg-slate-950/40",
                          )}
                        >
                          {entry} x {entry}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-3 text-sm font-semibold">Difficulty</p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {difficulties.map((entry) => (
                        <button
                          key={entry}
                          type="button"
                          onClick={() => setDifficulty(entry)}
                          className={cn(
                            "rounded-2xl border px-4 py-3 text-sm font-semibold transition",
                            difficulty === entry
                              ? "border-orange-500/40 bg-orange-500/10"
                              : "border-slate-900/8 bg-white/55 dark:border-white/10 dark:bg-slate-950/40",
                          )}
                        >
                          {titleCase(entry)}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {error && <p className="text-sm font-medium text-red-600 dark:text-red-300">{error}</p>}

              <button
                type="button"
                disabled={submitting}
                onClick={() => startTransition(() => void handleSubmit())}
                className="button-primary mt-2 w-full gap-2 rounded-2xl py-4 text-base"
              >
                {submitting ? "Working..." : mode === "spectate" ? "Enter room" : "Continue"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
