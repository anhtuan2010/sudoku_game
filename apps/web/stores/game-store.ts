"use client";

import type {
  MatchSnapshot,
  NotificationPayload,
  RoomSettings,
  SessionTicket,
  WinDecision,
} from "@competitive-sudoku/shared";
import { normalizeRoomCode } from "@competitive-sudoku/shared";
import { create } from "zustand";

import { api } from "@/lib/api";
import {
  getLastName,
  getSession,
  getSoundPreference,
  getThemePreference,
  saveSession,
  setSoundPreference,
  setThemePreference,
  type StoredSession,
  type ThemePreference,
} from "@/lib/session";
import { getSocket } from "@/lib/socket";

type ConnectionState = "idle" | "connecting" | "connected" | "disconnected";

interface ToastMessage extends NotificationPayload {
  id: string;
}

interface SelectedCell {
  row: number;
  col: number;
}

interface GameStore {
  hydrated: boolean;
  playerName: string;
  theme: ThemePreference;
  soundEnabled: boolean;
  notesMode: boolean;
  selectedCell: SelectedCell | null;
  currentSession: StoredSession | null;
  snapshot: MatchSnapshot | null;
  lastSnapshotAt: number | null;
  connectionState: ConnectionState;
  loading: boolean;
  error: string | null;
  toasts: ToastMessage[];
  bootstrap: () => void;
  setPlayerName: (name: string) => void;
  setTheme: (theme: ThemePreference) => void;
  toggleTheme: () => void;
  toggleSound: () => void;
  toggleNotesMode: () => void;
  setSelectedCell: (cell: SelectedCell | null) => void;
  dismissToast: (id: string) => void;
  createPrivateRoom: (settings: RoomSettings) => Promise<StoredSession>;
  joinPrivateRoom: (roomCode: string) => Promise<StoredSession>;
  quickMatch: (settings: RoomSettings) => Promise<StoredSession>;
  spectateRoom: (roomCode: string) => Promise<StoredSession>;
  resumeRoom: (roomCode: string) => void;
  applySelectedValue: (value: number) => void;
  eraseSelectedCell: () => void;
  undoMove: () => void;
  resolveWinDecision: (decision: WinDecision) => void;
  restartMatch: () => void;
}

let socketBound = false;

function applyTheme(theme: ThemePreference): void {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.classList.toggle("dark", theme === "dark");
}

function toastId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function enqueueToast(
  set: (partial: Partial<GameStore> | ((state: GameStore) => Partial<GameStore>)) => void,
  payload: NotificationPayload,
): void {
  const id = toastId();
  set((state) => ({
    toasts: [...state.toasts, { ...payload, id }],
  }));

  if (typeof window !== "undefined") {
    window.setTimeout(() => {
      useGameStore.getState().dismissToast(id);
    }, 4800);
  }
}

function requireName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 2) {
    throw new Error("Enter a player name with at least 2 characters.");
  }

  return trimmed;
}

function getCurrentPlayer(snapshot: MatchSnapshot): (typeof snapshot.players)[number] | null {
  return snapshot.players.find((entry) => entry.id === snapshot.yourPlayerId) ?? null;
}

function issueTicket(
  set: (partial: Partial<GameStore> | ((state: GameStore) => Partial<GameStore>)) => void,
  get: () => GameStore,
  promise: Promise<SessionTicket>,
): Promise<StoredSession> {
  set({
    loading: true,
    error: null,
  });

  return promise
    .then((ticket) => {
      const stored = saveSession(ticket, requireName(get().playerName));
      set({
        currentSession: stored,
        snapshot: null,
        selectedCell: null,
        notesMode: false,
        loading: false,
      });
      return stored;
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Unknown request error.";
      set({
        loading: false,
        error: message,
      });
      enqueueToast(set, {
        level: "error",
        title: "Request failed",
        message,
      });
      throw error;
    });
}

function ensureSocketBindings(
  set: (partial: Partial<GameStore> | ((state: GameStore) => Partial<GameStore>)) => void,
  get: () => GameStore,
): void {
  if (socketBound) {
    return;
  }

  const socket = getSocket();
  socketBound = true;

  socket.on("connect", () => {
    set({
      connectionState: "connected",
      error: null,
    });

    const session = get().currentSession;
    if (session) {
      socket.emit("session:resume", {
        roomCode: session.roomCode,
        sessionToken: session.sessionToken,
      });
    }
  });

  socket.on("disconnect", () => {
    set({
      connectionState: "disconnected",
    });
  });

  socket.on("match:snapshot", (snapshot) => {
    const activeSession = get().currentSession;
    if (!activeSession || normalizeRoomCode(activeSession.roomCode) !== normalizeRoomCode(snapshot.roomCode)) {
      return;
    }

    set((state) => ({
      snapshot,
      lastSnapshotAt: Date.now(),
      error: null,
      ...(state.snapshot?.puzzle.id !== snapshot.puzzle.id
        ? {
            selectedCell: null,
            notesMode: false,
          }
        : {}),
    }));
  });

  socket.on("match:notification", (notification) => {
    enqueueToast(set, notification);
  });

  socket.on("session:error", (payload) => {
    set({
      error: payload.message,
    });
    enqueueToast(set, {
      level: "error",
      title: "Realtime error",
      message: payload.message,
    });
  });
}

export const useGameStore = create<GameStore>((set, get) => ({
  hydrated: false,
  playerName: "",
  theme: "light",
  soundEnabled: true,
  notesMode: false,
  selectedCell: null,
  currentSession: null,
  snapshot: null,
  lastSnapshotAt: null,
  connectionState: "idle",
  loading: false,
  error: null,
  toasts: [],
  bootstrap: () => {
    if (get().hydrated) {
      return;
    }

    const theme = getThemePreference();
    applyTheme(theme);
    set({
      hydrated: true,
      playerName: getLastName(),
      theme,
      soundEnabled: getSoundPreference(),
    });
    ensureSocketBindings(set, get);
  },
  setPlayerName: (name) => {
    set({
      playerName: name,
    });
  },
  setTheme: (theme) => {
    applyTheme(theme);
    setThemePreference(theme);
    set({
      theme,
    });
  },
  toggleTheme: () => {
    const nextTheme = get().theme === "light" ? "dark" : "light";
    applyTheme(nextTheme);
    setThemePreference(nextTheme);
    set({
      theme: nextTheme,
    });
  },
  toggleSound: () => {
    const enabled = !get().soundEnabled;
    setSoundPreference(enabled);
    set({
      soundEnabled: enabled,
    });
  },
  toggleNotesMode: () => {
    set((state) => ({
      notesMode: !state.notesMode,
    }));
  },
  setSelectedCell: (cell) => {
    set({
      selectedCell: cell,
    });
  },
  dismissToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== id),
    }));
  },
  createPrivateRoom: async (settings) => {
    const name = requireName(get().playerName);
    return issueTicket(
      set,
      get,
      api.createRoom({
        name,
        settings: {
          ...settings,
          queueMode: "room",
        },
      }),
    );
  },
  joinPrivateRoom: async (roomCode) => {
    const name = requireName(get().playerName);
    return issueTicket(
      set,
      get,
      api.joinRoom({
        name,
        roomCode: normalizeRoomCode(roomCode),
      }),
    );
  },
  quickMatch: async (settings) => {
    const name = requireName(get().playerName);
    return issueTicket(
      set,
      get,
      api.quickMatch({
        name,
        settings: {
          ...settings,
          queueMode: "matchmaking",
        },
      }),
    );
  },
  spectateRoom: async (roomCode) => {
    const name = get().playerName.trim() || "Spectator";
    return issueTicket(
      set,
      get,
      api.spectateRoom({
        name,
        roomCode: normalizeRoomCode(roomCode),
      }),
    );
  },
  resumeRoom: (roomCode) => {
    const normalizedRoomCode = normalizeRoomCode(roomCode);
    const session = getSession(normalizedRoomCode);
    if (!session) {
      const message = "No saved session was found for this room. Join or spectate from the lobby first.";
      set({
        currentSession: null,
        snapshot: null,
        error: message,
      });
      return;
    }

    set({
      currentSession: session,
      snapshot: null,
      error: null,
      connectionState: "connecting",
      selectedCell: null,
      notesMode: false,
    });

    const socket = getSocket();
    ensureSocketBindings(set, get);

    if (!socket.connected) {
      socket.connect();
      return;
    }

    socket.emit("session:resume", {
      roomCode: session.roomCode,
      sessionToken: session.sessionToken,
    });
  },
  applySelectedValue: (value) => {
    const { currentSession, selectedCell, notesMode, snapshot } = get();
    if (!currentSession || !selectedCell || !snapshot || snapshot.role !== "player") {
      return;
    }

    const player = getCurrentPlayer(snapshot);
    if (!player || snapshot.roomStatus !== "active" || player.status !== "active") {
      return;
    }

    if (snapshot.puzzle.givens[selectedCell.row][selectedCell.col] !== 0) {
      return;
    }

    const socket = getSocket();
    if (notesMode && player.board[selectedCell.row][selectedCell.col] === 0) {
      socket.emit("game:toggle-note", {
        row: selectedCell.row,
        col: selectedCell.col,
        value,
      });
      return;
    }

    socket.emit("game:set-value", {
      row: selectedCell.row,
      col: selectedCell.col,
      value,
    });
  },
  eraseSelectedCell: () => {
    const { currentSession, selectedCell, snapshot } = get();
    if (!currentSession || !selectedCell || !snapshot || snapshot.role !== "player") {
      return;
    }

    const player = getCurrentPlayer(snapshot);
    if (!player || snapshot.roomStatus !== "active" || player.status !== "active") {
      return;
    }

    if (snapshot.puzzle.givens[selectedCell.row][selectedCell.col] !== 0) {
      return;
    }

    getSocket().emit("game:erase-cell", {
      row: selectedCell.row,
      col: selectedCell.col,
    });
  },
  undoMove: () => {
    const { snapshot } = get();
    if (!snapshot || snapshot.role !== "player") {
      return;
    }

    const player = getCurrentPlayer(snapshot);
    if (!player || snapshot.roomStatus !== "active" || player.status !== "active") {
      return;
    }

    getSocket().emit("game:undo");
  },
  resolveWinDecision: (decision) => {
    const { snapshot } = get();
    if (!snapshot || snapshot.role !== "player") {
      return;
    }

    if (!snapshot.canAcceptWin && !snapshot.canContinue) {
      return;
    }

    getSocket().emit("game:win-decision", {
      decision,
    });
  },
  restartMatch: () => {
    const { snapshot } = get();
    if (!snapshot || snapshot.role !== "player" || !snapshot.restartAvailable) {
      return;
    }

    getSocket().emit("game:restart");
  },
}));
