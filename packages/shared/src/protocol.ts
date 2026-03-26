import { z } from "zod";

import type { Difficulty, GridSize } from "./sudoku/index.js";

export const MAX_MISTAKES = 3;
export const ROOM_CODE_LENGTH = 6;

export const gridSizeSchema = z.union([z.literal(9), z.literal(16)]);
export const difficultySchema = z.enum([
  "easy",
  "medium",
  "hard",
  "expert",
  "extreme",
]);
export const queueModeSchema = z.enum(["room", "matchmaking"]);
export const sessionRoleSchema = z.enum(["player", "spectator"]);
export const winDecisionSchema = z.enum(["accept", "continue"]);

export const roomSettingsSchema = z.object({
  gridSize: gridSizeSchema,
  difficulty: difficultySchema,
  queueMode: queueModeSchema.default("room"),
});

export const participantNameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters.")
  .max(20, "Name must be at most 20 characters.");

export const roomCreateSchema = z.object({
  name: participantNameSchema,
  settings: roomSettingsSchema,
});

export const roomJoinSchema = z.object({
  name: participantNameSchema,
  roomCode: z
    .string()
    .trim()
    .min(ROOM_CODE_LENGTH)
    .max(ROOM_CODE_LENGTH),
});

export const matchmakingSchema = z.object({
  name: participantNameSchema,
  settings: roomSettingsSchema,
});

export const spectateRoomSchema = z.object({
  name: participantNameSchema.optional().default("Spectator"),
  roomCode: z
    .string()
    .trim()
    .min(ROOM_CODE_LENGTH)
    .max(ROOM_CODE_LENGTH),
});

export const sessionResumeSchema = z.object({
  roomCode: z.string().trim().min(ROOM_CODE_LENGTH).max(ROOM_CODE_LENGTH),
  sessionToken: z.string().trim().min(12),
});

export const boardPositionSchema = z.object({
  row: z.number().int().min(0),
  col: z.number().int().min(0),
});

export const setValueSchema = boardPositionSchema.extend({
  value: z.number().int().min(1).max(16),
});

export const toggleNoteSchema = boardPositionSchema.extend({
  value: z.number().int().min(1).max(16),
});

export const eraseCellSchema = boardPositionSchema;

export const gameDecisionSchema = z.object({
  decision: winDecisionSchema,
});

export type QueueMode = z.infer<typeof queueModeSchema>;
export type SessionRole = z.infer<typeof sessionRoleSchema>;
export type WinDecision = z.infer<typeof winDecisionSchema>;
export type RoomSettings = z.infer<typeof roomSettingsSchema>;
export type RoomCreateInput = z.infer<typeof roomCreateSchema>;
export type RoomJoinInput = z.infer<typeof roomJoinSchema>;
export type MatchmakingInput = z.infer<typeof matchmakingSchema>;
export type SpectateRoomInput = z.infer<typeof spectateRoomSchema>;
export type SessionResumeInput = z.infer<typeof sessionResumeSchema>;
export type SetValueInput = z.infer<typeof setValueSchema>;
export type ToggleNoteInput = z.infer<typeof toggleNoteSchema>;
export type EraseCellInput = z.infer<typeof eraseCellSchema>;
export type GameDecisionInput = z.infer<typeof gameDecisionSchema>;

export interface SessionTicket {
  roomCode: string;
  role: SessionRole;
  sessionToken: string;
  playerId?: string;
  seat?: 0 | 1;
  settings: RoomSettings;
}

export interface PuzzleSnapshot {
  id: string;
  size: GridSize;
  boxSize: number;
  difficulty: Difficulty;
  symbols: string[];
  givens: number[][];
  givensCount: number;
}

export type MatchStatus = "waiting" | "active" | "awaiting-decision" | "finished";
export type PlayerStatus = "waiting" | "active" | "solved" | "failed";

export interface PlayerSnapshot {
  id: string;
  name: string;
  seat: 0 | 1;
  status: PlayerStatus;
  mistakes: number;
  maxMistakes: number;
  filledCells: number;
  progress: number;
  elapsedMs: number;
  board: number[][];
  boardVisible: boolean;
  invalidCells: string[];
  disconnected: boolean;
  remainingCounts?: number[];
  notes?: number[][][];
  historyDepth?: number;
}

export interface MatchResultSnapshot {
  winnerPlayerId: string | null;
  loserPlayerId: string | null;
  isDraw: boolean;
  reason:
    | "solved"
    | "mistakes"
    | "accepted-win"
    | "double-fail"
    | "opponent-disconnected";
}

export interface MatchSnapshot {
  roomCode: string;
  role: SessionRole;
  roomStatus: MatchStatus;
  queueMode: QueueMode;
  opponentBoardsVisible: boolean;
  restartAvailable: boolean;
  puzzle: PuzzleSnapshot;
  solutionBoard: number[][] | null;
  players: PlayerSnapshot[];
  yourPlayerId: string | null;
  pendingDecisionForPlayerId: string | null;
  canAcceptWin: boolean;
  canContinue: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  spectatorCount: number;
  result: MatchResultSnapshot | null;
}

export interface NotificationPayload {
  level: "info" | "success" | "warning" | "error";
  title: string;
  message: string;
}

export interface SocketErrorPayload {
  message: string;
}

export interface ClientToServerEvents {
  "session:resume": (payload: SessionResumeInput) => void;
  "game:set-value": (payload: SetValueInput) => void;
  "game:toggle-note": (payload: ToggleNoteInput) => void;
  "game:erase-cell": (payload: EraseCellInput) => void;
  "game:undo": () => void;
  "game:win-decision": (payload: GameDecisionInput) => void;
  "game:restart": () => void;
}

export interface ServerToClientEvents {
  "match:snapshot": (payload: MatchSnapshot) => void;
  "match:notification": (payload: NotificationPayload) => void;
  "session:error": (payload: SocketErrorPayload) => void;
}

export function normalizeRoomCode(roomCode: string): string {
  return roomCode.trim().toUpperCase();
}
