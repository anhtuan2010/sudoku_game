import { randomBytes, randomUUID } from "node:crypto";

import type {
  EraseCellInput,
  GameDecisionInput,
  MatchResultSnapshot,
  MatchSnapshot,
  NotificationPayload,
  PlayerSnapshot,
  QueueMode,
  RoomCreateInput,
  RoomJoinInput,
  SessionResumeInput,
  SessionRole,
  SessionTicket,
  SetValueInput,
  SpectateRoomInput,
  ToggleNoteInput,
} from "@competitive-sudoku/shared";
import {
  MAX_MISTAKES,
  normalizeRoomCode,
} from "@competitive-sudoku/shared";
import {
  cellKey,
  cloneMatrix,
  countFilledCells,
  createMatrix,
  generateSudokuPuzzle,
  type GridSize,
} from "@competitive-sudoku/shared";
import type {
  Difficulty,
  MatchStatus,
  PlayerStatus,
  RoomSettings,
  SudokuPuzzle,
} from "@competitive-sudoku/shared";

type ParticipantId = string;

interface HistoryEntry {
  row: number;
  col: number;
  previousValue: number;
  nextValue: number;
  previousNotes: number[];
  nextNotes: number[];
  previousInvalid: boolean;
  nextInvalid: boolean;
}

interface PlayerState {
  id: ParticipantId;
  name: string;
  seat: 0 | 1;
  sessionToken: string;
  board: number[][];
  notes: Set<number>[][];
  history: HistoryEntry[];
  invalidCells: Set<string>;
  mistakes: number;
  status: PlayerStatus;
  socketIds: Set<string>;
  disconnected: boolean;
  failedAt: number | null;
  solvedAt: number | null;
}

interface SpectatorState {
  id: ParticipantId;
  name: string;
  sessionToken: string;
  socketIds: Set<string>;
  disconnected: boolean;
}

interface MatchState {
  roomCode: string;
  settings: RoomSettings;
  queueMode: QueueMode;
  puzzle: SudokuPuzzle;
  players: PlayerState[];
  spectators: SpectatorState[];
  status: MatchStatus;
  pendingDecisionForPlayerId: string | null;
  startedAt: number | null;
  finishedAt: number | null;
  opponentBoardsVisible: boolean;
  result: MatchResultSnapshot | null;
}

interface SessionLocator {
  roomCode: string;
  role: SessionRole;
  sessionToken: string;
}

interface NotificationDispatch {
  payload: NotificationPayload;
  sessionTokens?: string[];
}

interface MutationResult {
  roomCode: string;
  notifications: NotificationDispatch[];
}

function cloneNotes(notes: Set<number>[][]): number[][][] {
  return notes.map((row) => row.map((noteSet) => [...noteSet].sort((left, right) => left - right)));
}

function createPlayerState(
  name: string,
  seat: 0 | 1,
  puzzle: SudokuPuzzle,
): PlayerState {
  return {
    id: randomUUID(),
    name,
    seat,
    sessionToken: randomBytes(18).toString("hex"),
    board: cloneMatrix(puzzle.givens),
    notes: createMatrix(puzzle.size, () => new Set<number>()),
    history: [],
    invalidCells: new Set<string>(),
    mistakes: 0,
    status: "waiting",
    socketIds: new Set<string>(),
    disconnected: false,
    failedAt: null,
    solvedAt: null,
  };
}

function createSpectatorState(name: string): SpectatorState {
  return {
    id: randomUUID(),
    name,
    sessionToken: randomBytes(18).toString("hex"),
    socketIds: new Set<string>(),
    disconnected: false,
  };
}

function elapsedForPlayer(match: MatchState, player: PlayerState): number {
  if (!match.startedAt) {
    return 0;
  }

  const finishedAt = player.solvedAt ?? player.failedAt ?? match.finishedAt ?? Date.now();
  return Math.max(0, finishedAt - match.startedAt);
}

function defaultRoomSettings(gridSize: GridSize, difficulty: Difficulty, queueMode: QueueMode): RoomSettings {
  return {
    gridSize,
    difficulty,
    queueMode,
  };
}

export class MatchManager {
  private matches = new Map<string, MatchState>();
  private socketSessions = new Map<string, SessionLocator>();
  private queueRooms = new Map<string, string>();

  createRoom(input: RoomCreateInput): SessionTicket {
    const settings = defaultRoomSettings(
      input.settings.gridSize,
      input.settings.difficulty,
      input.settings.queueMode,
    );
    const roomCode = this.generateRoomCode();
    const puzzle = generateSudokuPuzzle(settings.gridSize, settings.difficulty);
    const host = createPlayerState(input.name, 0, puzzle);
    const match: MatchState = {
      roomCode,
      settings,
      queueMode: settings.queueMode,
      puzzle,
      players: [host],
      spectators: [],
      status: "waiting",
      pendingDecisionForPlayerId: null,
      startedAt: null,
      finishedAt: null,
      opponentBoardsVisible: false,
      result: null,
    };

    this.matches.set(roomCode, match);

    if (settings.queueMode === "matchmaking") {
      this.queueRooms.set(this.queueKey(settings), roomCode);
    }

    return {
      roomCode,
      role: "player",
      sessionToken: host.sessionToken,
      playerId: host.id,
      seat: host.seat,
      settings,
    };
  }

  joinRoom(input: RoomJoinInput): SessionTicket {
    const roomCode = normalizeRoomCode(input.roomCode);
    const match = this.matches.get(roomCode);
    if (!match) {
      throw new Error("Room not found.");
    }
    if (match.players.length >= 2) {
      throw new Error("Room is already full.");
    }
    if (match.status !== "waiting") {
      throw new Error("This room is no longer accepting new players.");
    }

    const player = createPlayerState(input.name, 1, match.puzzle);
    match.players.push(player);
    this.startMatch(match);

    return {
      roomCode,
      role: "player",
      sessionToken: player.sessionToken,
      playerId: player.id,
      seat: player.seat,
      settings: match.settings,
    };
  }

  findMatch(input: RoomCreateInput): SessionTicket {
    const settings = defaultRoomSettings(
      input.settings.gridSize,
      input.settings.difficulty,
      "matchmaking",
    );
    const queueKey = this.queueKey(settings);
    const queuedRoom = this.queueRooms.get(queueKey);

    if (!queuedRoom) {
      return this.createRoom({
        ...input,
        settings,
      });
    }

    const ticket = this.joinRoom({
      name: input.name,
      roomCode: queuedRoom,
    });

    this.queueRooms.delete(queueKey);
    return ticket;
  }

  spectateRoom(input: SpectateRoomInput): SessionTicket {
    const roomCode = normalizeRoomCode(input.roomCode);
    const match = this.matches.get(roomCode);
    if (!match) {
      throw new Error("Room not found.");
    }

    const spectator = createSpectatorState(input.name);
    match.spectators.push(spectator);

    return {
      roomCode,
      role: "spectator",
      sessionToken: spectator.sessionToken,
      settings: match.settings,
    };
  }

  attachSocket(payload: SessionResumeInput, socketId: string): MutationResult {
    const previousLocator = this.socketSessions.get(socketId);
    if (previousLocator) {
      this.detachSocket(socketId);
    }

    const roomCode = normalizeRoomCode(payload.roomCode);
    const match = this.matches.get(roomCode);
    if (!match) {
      throw new Error("Room not found.");
    }

    const player = match.players.find((entry) => entry.sessionToken === payload.sessionToken);
    if (player) {
      player.socketIds.add(socketId);
      player.disconnected = false;
      this.socketSessions.set(socketId, {
        roomCode,
        role: "player",
        sessionToken: player.sessionToken,
      });

      return {
        roomCode,
        notifications: [
          {
            payload: {
              level: "info",
              title: "Session ready",
              message: "Realtime sync established.",
            },
            sessionTokens: [player.sessionToken],
          },
        ],
      };
    }

    const spectator = match.spectators.find((entry) => entry.sessionToken === payload.sessionToken);
    if (!spectator) {
      throw new Error("Session token is invalid for this room.");
    }

    spectator.socketIds.add(socketId);
    spectator.disconnected = false;
    this.socketSessions.set(socketId, {
      roomCode,
      role: "spectator",
      sessionToken: spectator.sessionToken,
    });

    return {
      roomCode,
      notifications: [],
    };
  }

  detachSocket(socketId: string): MutationResult | null {
    const locator = this.socketSessions.get(socketId);
    if (!locator) {
      return null;
    }

    this.socketSessions.delete(socketId);
    const match = this.matches.get(locator.roomCode);
    if (!match) {
      return null;
    }

    if (locator.role === "player") {
      const player = match.players.find((entry) => entry.sessionToken === locator.sessionToken);
      if (!player) {
        return null;
      }

      player.socketIds.delete(socketId);
      player.disconnected = player.socketIds.size === 0;

      if (!player.disconnected) {
        return null;
      }

      return {
        roomCode: match.roomCode,
        notifications: [
          {
            payload: {
              level: "warning",
              title: "Player disconnected",
              message: `${player.name} disconnected. Their session can still reconnect.`,
            },
          },
        ],
      };
    }

    const spectator = match.spectators.find((entry) => entry.sessionToken === locator.sessionToken);
    if (!spectator) {
      return null;
    }

    spectator.socketIds.delete(socketId);
    spectator.disconnected = spectator.socketIds.size === 0;
    return {
      roomCode: match.roomCode,
      notifications: [],
    };
  }

  setValue(session: SessionResumeInput, payload: SetValueInput): MutationResult {
    const { match, player } = this.requireActivePlayer(session);
    this.assertPosition(match.puzzle.size, payload.row, payload.col);
    if (match.puzzle.givens[payload.row][payload.col] !== 0) {
      throw new Error("Given cells cannot be edited.");
    }

    const previousValue = player.board[payload.row][payload.col];
    const previousNotes = [...player.notes[payload.row][payload.col]].sort((left, right) => left - right);
    const key = cellKey(payload.row, payload.col);
    const previousInvalid = player.invalidCells.has(key);

    if (previousValue === payload.value && player.notes[payload.row][payload.col].size === 0) {
      return {
        roomCode: match.roomCode,
        notifications: [],
      };
    }

    player.board[payload.row][payload.col] = payload.value;
    player.notes[payload.row][payload.col].clear();

    const expectedValue = match.puzzle.solution[payload.row][payload.col];
    let nextInvalid = false;
    const notifications: NotificationDispatch[] = [];

    if (payload.value !== expectedValue) {
      player.invalidCells.add(key);
      nextInvalid = true;
      player.mistakes += 1;

      notifications.push({
        payload: {
          level: "warning",
          title: "Mistake",
          message: `${player.name} made mistake ${player.mistakes} of ${MAX_MISTAKES + 1}.`,
        },
      });
    } else {
      player.invalidCells.delete(key);
    }

    player.history.push({
      row: payload.row,
      col: payload.col,
      previousValue,
      nextValue: payload.value,
      previousNotes,
      nextNotes: [],
      previousInvalid,
      nextInvalid,
    });

    if (player.mistakes > MAX_MISTAKES) {
      player.status = "failed";
      player.failedAt = Date.now();
      notifications.push(...this.applyFailure(match, player));
      return {
        roomCode: match.roomCode,
        notifications,
      };
    }

    if (this.isSolved(match, player)) {
      player.status = "solved";
      player.solvedAt = Date.now();
      this.finishMatch(match, {
        winnerPlayerId: player.id,
        loserPlayerId: this.otherPlayer(match, player)?.id ?? null,
        isDraw: false,
        reason: "solved",
      });
      notifications.push({
        payload: {
          level: "success",
          title: "Puzzle solved",
          message: `${player.name} solved the board first.`,
        },
      });
    }

    return {
      roomCode: match.roomCode,
      notifications,
    };
  }

  toggleNote(session: SessionResumeInput, payload: ToggleNoteInput): MutationResult {
    const { match, player } = this.requireActivePlayer(session);
    this.assertPosition(match.puzzle.size, payload.row, payload.col);
    if (match.puzzle.givens[payload.row][payload.col] !== 0) {
      throw new Error("Given cells cannot be edited.");
    }
    if (player.board[payload.row][payload.col] !== 0) {
      throw new Error("Clear the value before editing notes.");
    }

    const noteSet = player.notes[payload.row][payload.col];
    const previousNotes = [...noteSet].sort((left, right) => left - right);

    if (noteSet.has(payload.value)) {
      noteSet.delete(payload.value);
    } else {
      noteSet.add(payload.value);
    }

    player.history.push({
      row: payload.row,
      col: payload.col,
      previousValue: 0,
      nextValue: 0,
      previousNotes,
      nextNotes: [...noteSet].sort((left, right) => left - right),
      previousInvalid: false,
      nextInvalid: false,
    });

    return {
      roomCode: match.roomCode,
      notifications: [],
    };
  }

  eraseCell(session: SessionResumeInput, payload: EraseCellInput): MutationResult {
    const { match, player } = this.requireActivePlayer(session);
    this.assertPosition(match.puzzle.size, payload.row, payload.col);
    if (match.puzzle.givens[payload.row][payload.col] !== 0) {
      throw new Error("Given cells cannot be edited.");
    }

    const key = cellKey(payload.row, payload.col);
    const previousValue = player.board[payload.row][payload.col];
    const previousNotes = [...player.notes[payload.row][payload.col]].sort((left, right) => left - right);
    const previousInvalid = player.invalidCells.has(key);

    if (previousValue === 0 && previousNotes.length === 0) {
      return {
        roomCode: match.roomCode,
        notifications: [],
      };
    }

    player.board[payload.row][payload.col] = 0;
    player.notes[payload.row][payload.col].clear();
    player.invalidCells.delete(key);

    player.history.push({
      row: payload.row,
      col: payload.col,
      previousValue,
      nextValue: 0,
      previousNotes,
      nextNotes: [],
      previousInvalid,
      nextInvalid: false,
    });

    return {
      roomCode: match.roomCode,
      notifications: [],
    };
  }

  undo(session: SessionResumeInput): MutationResult {
    const { match, player } = this.requireActivePlayer(session);
    const entry = player.history.pop();
    if (!entry) {
      return {
        roomCode: match.roomCode,
        notifications: [],
      };
    }

    player.board[entry.row][entry.col] = entry.previousValue;
    player.notes[entry.row][entry.col] = new Set(entry.previousNotes);

    const key = cellKey(entry.row, entry.col);
    if (entry.previousInvalid) {
      player.invalidCells.add(key);
    } else {
      player.invalidCells.delete(key);
    }

    return {
      roomCode: match.roomCode,
      notifications: [],
    };
  }

  restart(session: SessionResumeInput): MutationResult {
    const match = this.requireMatch(session.roomCode);
    const player = this.requirePlayer(match, session.sessionToken);

    if (match.status !== "finished") {
      throw new Error("Restart is only available after the match finishes.");
    }

    if (match.players.length < 2) {
      throw new Error("Both players must still be in the room to restart.");
    }

    this.resetMatch(match);

    return {
      roomCode: match.roomCode,
      notifications: [
        {
          payload: {
            level: "info",
            title: "New round started",
            message: `${player.name} started a rematch with a fresh puzzle.`,
          },
        },
      ],
    };
  }

  resolveDecision(session: SessionResumeInput, payload: GameDecisionInput): MutationResult {
    const match = this.requireMatch(session.roomCode);
    const player = this.requirePlayer(match, session.sessionToken);
    if (match.status !== "awaiting-decision" || match.pendingDecisionForPlayerId !== player.id) {
      throw new Error("There is no pending decision for this player.");
    }

    const failedPlayer = match.players.find((entry) => entry.status === "failed");
    if (!failedPlayer) {
      throw new Error("No failed opponent is waiting on a decision.");
    }

    const notifications: NotificationDispatch[] = [];
    if (payload.decision === "accept") {
      this.finishMatch(match, {
        winnerPlayerId: player.id,
        loserPlayerId: failedPlayer.id,
        isDraw: false,
        reason: "accepted-win",
      });
      notifications.push({
        payload: {
          level: "success",
          title: "Win accepted",
          message: `${player.name} accepted the win after ${failedPlayer.name} exceeded the mistake limit.`,
        },
      });
    } else {
      match.status = "active";
      match.pendingDecisionForPlayerId = null;
      match.opponentBoardsVisible = true;
      notifications.push({
        payload: {
          level: "info",
          title: "Continue playing",
          message: `${player.name} chose to keep solving.`,
        },
      });
    }

    return {
      roomCode: match.roomCode,
      notifications,
    };
  }

  buildSnapshot(session: SessionResumeInput): MatchSnapshot {
    const roomCode = normalizeRoomCode(session.roomCode);
    const match = this.requireMatch(roomCode);
    const player = match.players.find((entry) => entry.sessionToken === session.sessionToken);
    const role: SessionRole = player ? "player" : "spectator";
    const viewerToken = session.sessionToken;

    return {
      roomCode: match.roomCode,
      role,
      roomStatus: match.status,
      queueMode: match.queueMode,
      opponentBoardsVisible: role === "spectator" ? true : match.opponentBoardsVisible,
      restartAvailable: role === "player" && match.status === "finished",
      puzzle: {
        id: match.puzzle.id,
        size: match.puzzle.size,
        boxSize: match.puzzle.boxSize,
        difficulty: match.puzzle.difficulty,
        symbols: match.puzzle.symbols,
        givens: cloneMatrix(match.puzzle.givens),
        givensCount: match.puzzle.givensCount,
      },
      solutionBoard: match.status === "finished" ? cloneMatrix(match.puzzle.solution) : null,
      players: [...match.players]
        .sort((left, right) => left.seat - right.seat)
        .map((entry) => this.serializePlayer(match, entry, viewerToken, role)),
      yourPlayerId: player?.id ?? null,
      pendingDecisionForPlayerId: match.pendingDecisionForPlayerId,
      canAcceptWin: match.pendingDecisionForPlayerId !== null && match.pendingDecisionForPlayerId === player?.id,
      canContinue: match.pendingDecisionForPlayerId !== null && match.pendingDecisionForPlayerId === player?.id,
      startedAt: match.startedAt ? new Date(match.startedAt).toISOString() : null,
      finishedAt: match.finishedAt ? new Date(match.finishedAt).toISOString() : null,
      spectatorCount: match.spectators.length,
      result: match.result,
    };
  }

  getMatch(roomCode: string): MatchState | null {
    return this.matches.get(normalizeRoomCode(roomCode)) ?? null;
  }

  getSocketTargets(roomCode: string): Array<{ socketId: string; sessionToken: string }> {
    const match = this.requireMatch(roomCode);
    const targets: Array<{ socketId: string; sessionToken: string }> = [];

    for (const player of match.players) {
      for (const socketId of player.socketIds) {
        targets.push({
          socketId,
          sessionToken: player.sessionToken,
        });
      }
    }

    for (const spectator of match.spectators) {
      for (const socketId of spectator.socketIds) {
        targets.push({
          socketId,
          sessionToken: spectator.sessionToken,
        });
      }
    }

    return targets;
  }

  getSessionForSocket(socketId: string): SessionResumeInput | null {
    const locator = this.socketSessions.get(socketId);
    if (!locator) {
      return null;
    }

    return {
      roomCode: locator.roomCode,
      sessionToken: locator.sessionToken,
    };
  }

  getNotificationTargets(roomCode: string, sessionTokens?: string[]): string[] {
    const match = this.requireMatch(roomCode);
    if (!sessionTokens || sessionTokens.length === 0) {
      return this.getSocketTargets(roomCode).map((target) => target.socketId);
    }

    const allow = new Set(sessionTokens);
    const socketIds: string[] = [];
    for (const player of match.players) {
      if (!allow.has(player.sessionToken)) {
        continue;
      }

      socketIds.push(...player.socketIds);
    }
    for (const spectator of match.spectators) {
      if (!allow.has(spectator.sessionToken)) {
        continue;
      }

      socketIds.push(...spectator.socketIds);
    }
    return socketIds;
  }

  private generateRoomCode(): string {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let roomCode = "";
    do {
      roomCode = Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
    } while (this.matches.has(roomCode));
    return roomCode;
  }

  private queueKey(settings: RoomSettings): string {
    return `${settings.gridSize}:${settings.difficulty}`;
  }

  private startMatch(match: MatchState): void {
    match.status = "active";
    match.startedAt = Date.now();
    match.finishedAt = null;
    match.result = null;
    match.pendingDecisionForPlayerId = null;
    match.opponentBoardsVisible = false;
    for (const player of match.players) {
      player.status = "active";
    }

    if (match.queueMode === "matchmaking") {
      this.queueRooms.delete(this.queueKey(match.settings));
    }
  }

  private requireMatch(roomCode: string): MatchState {
    const match = this.matches.get(normalizeRoomCode(roomCode));
    if (!match) {
      throw new Error("Room not found.");
    }
    return match;
  }

  private requirePlayer(match: MatchState, sessionToken: string): PlayerState {
    const player = match.players.find((entry) => entry.sessionToken === sessionToken);
    if (!player) {
      throw new Error("Player session not found.");
    }
    return player;
  }

  private requireActivePlayer(session: SessionResumeInput): { match: MatchState; player: PlayerState } {
    const match = this.requireMatch(session.roomCode);
    const player = this.requirePlayer(match, session.sessionToken);

    if (match.status !== "active") {
      throw new Error("The match is not accepting board actions right now.");
    }
    if (player.status !== "active") {
      throw new Error("This player cannot act anymore.");
    }

    return { match, player };
  }

  private otherPlayer(match: MatchState, player: PlayerState): PlayerState | null {
    return match.players.find((entry) => entry.id !== player.id) ?? null;
  }

  private serializePlayer(
    match: MatchState,
    player: PlayerState,
    viewerToken: string,
    viewerRole: SessionRole,
  ): PlayerSnapshot {
    const isViewer = player.sessionToken === viewerToken;
    const boardVisible = viewerRole === "spectator" || isViewer || match.opponentBoardsVisible;

    return {
      id: player.id,
      name: player.name,
      seat: player.seat,
      status: player.status,
      mistakes: player.mistakes,
      maxMistakes: MAX_MISTAKES,
      filledCells: countFilledCells(player.board),
      progress: Number(
        (countFilledCells(player.board) / (match.puzzle.size * match.puzzle.size)).toFixed(3),
      ),
      elapsedMs: elapsedForPlayer(match, player),
      board: boardVisible ? cloneMatrix(player.board) : cloneMatrix(match.puzzle.givens),
      boardVisible,
      invalidCells: boardVisible ? [...player.invalidCells] : [],
      disconnected: player.disconnected,
      remainingCounts: isViewer ? this.getRemainingCounts(match, player) : undefined,
      notes: isViewer ? cloneNotes(player.notes) : undefined,
      historyDepth: isViewer ? player.history.length : undefined,
    };
  }

  private isSolved(match: MatchState, player: PlayerState): boolean {
    for (let row = 0; row < match.puzzle.size; row += 1) {
      for (let col = 0; col < match.puzzle.size; col += 1) {
        if (player.board[row][col] !== match.puzzle.solution[row][col]) {
          return false;
        }
      }
    }
    return true;
  }

  private applyFailure(match: MatchState, failedPlayer: PlayerState): NotificationDispatch[] {
    const opponent = this.otherPlayer(match, failedPlayer);
    if (!opponent) {
      this.finishMatch(match, {
        winnerPlayerId: null,
        loserPlayerId: null,
        isDraw: true,
        reason: "double-fail",
      });
      return [
        {
          payload: {
            level: "error",
            title: "Draw",
            message: "The only active player failed before the match was fully established.",
          },
        },
      ];
    }

    if (opponent.status === "failed") {
      this.finishMatch(match, {
        winnerPlayerId: null,
        loserPlayerId: null,
        isDraw: true,
        reason: "double-fail",
      });
      return [
        {
          payload: {
            level: "warning",
            title: "Draw",
            message: "Both players exceeded the mistake limit.",
          },
        },
      ];
    }

    match.status = "awaiting-decision";
    match.pendingDecisionForPlayerId = opponent.id;

    return [
      {
        payload: {
          level: "error",
          title: "Player eliminated",
          message: `${failedPlayer.name} exceeded the mistake limit.`,
        },
      },
      {
        payload: {
          level: "info",
          title: "Decision required",
          message: `${opponent.name} can accept the win now or continue solving.`,
        },
        sessionTokens: [opponent.sessionToken],
      },
    ];
  }

  private finishMatch(match: MatchState, result: MatchResultSnapshot): void {
    match.status = "finished";
    match.pendingDecisionForPlayerId = null;
    match.opponentBoardsVisible = true;
    match.result = result;
    match.finishedAt = Date.now();
  }

  private getRemainingCounts(match: MatchState, player: PlayerState): number[] {
    const remaining = Array.from({ length: match.puzzle.size }, () => 0);

    for (let row = 0; row < match.puzzle.size; row += 1) {
      for (let col = 0; col < match.puzzle.size; col += 1) {
        const expectedValue = match.puzzle.solution[row][col];
        if (player.board[row][col] !== expectedValue) {
          remaining[expectedValue - 1] += 1;
        }
      }
    }

    return remaining;
  }

  private resetMatch(match: MatchState): void {
    const puzzle = generateSudokuPuzzle(match.settings.gridSize, match.settings.difficulty);
    match.puzzle = puzzle;
    match.result = null;
    match.finishedAt = null;
    match.pendingDecisionForPlayerId = null;
    match.opponentBoardsVisible = false;

    for (const player of match.players) {
      player.board = cloneMatrix(puzzle.givens);
      player.notes = createMatrix(puzzle.size, () => new Set<number>());
      player.history = [];
      player.invalidCells = new Set<string>();
      player.mistakes = 0;
      player.failedAt = null;
      player.solvedAt = null;
      player.status = "active";
    }

    this.startMatch(match);
  }

  private assertPosition(size: number, row: number, col: number): void {
    if (row < 0 || row >= size || col < 0 || col >= size) {
      throw new Error("Cell position is out of bounds.");
    }
  }
}
