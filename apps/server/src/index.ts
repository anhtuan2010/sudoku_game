import http from "node:http";

import {
  eraseCellSchema,
  gameDecisionSchema,
  matchmakingSchema,
  roomCreateSchema,
  roomJoinSchema,
  sessionResumeSchema,
  setValueSchema,
  spectateRoomSchema,
  toggleNoteSchema,
  type ClientToServerEvents,
  type NotificationPayload,
  type ServerToClientEvents,
  type SessionResumeInput,
} from "@competitive-sudoku/shared";
import cors from "cors";
import express from "express";
import { Server } from "socket.io";
import { ZodError } from "zod";

import { config } from "./config.js";
import { MatchManager } from "./match-manager.js";

const app = express();
const server = http.createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
  cors: {
    origin: config.clientOrigin,
    credentials: true,
  },
});

const manager = new MatchManager();

app.use(
  cors({
    origin: config.clientOrigin,
    credentials: true,
  }),
);
app.use(express.json());

app.get("/health", (_request, response) => {
  response.json({
    ok: true,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.post("/api/rooms", (request, response) => {
  try {
    const payload = roomCreateSchema.parse(request.body);
    const ticket = manager.createRoom(payload);
    broadcastRoom(ticket.roomCode);
    response.status(201).json(ticket);
  } catch (error) {
    respondWithError(error, response);
  }
});

app.post("/api/rooms/join", (request, response) => {
  try {
    const payload = roomJoinSchema.parse(request.body);
    const ticket = manager.joinRoom(payload);
    broadcastRoom(ticket.roomCode);
    response.status(201).json(ticket);
  } catch (error) {
    respondWithError(error, response);
  }
});

app.post("/api/matchmaking", (request, response) => {
  try {
    const payload = matchmakingSchema.parse(request.body);
    const ticket = manager.findMatch(payload);
    broadcastRoom(ticket.roomCode);
    response.status(201).json(ticket);
  } catch (error) {
    respondWithError(error, response);
  }
});

app.post("/api/rooms/spectate", (request, response) => {
  try {
    const payload = spectateRoomSchema.parse(request.body);
    const ticket = manager.spectateRoom(payload);
    broadcastRoom(ticket.roomCode);
    response.status(201).json(ticket);
  } catch (error) {
    respondWithError(error, response);
  }
});

io.on("connection", (socket) => {
  socket.on("session:resume", (incoming: unknown) => {
    try {
      const payload = sessionResumeSchema.parse(incoming);
      const result = manager.attachSocket(payload, socket.id);
      broadcastRoom(result.roomCode);
      dispatchNotifications(result.roomCode, result.notifications);
    } catch (error) {
      emitSocketError(socket.id, error);
    }
  });

  socket.on("game:set-value", (incoming: unknown) => {
    runMutation(socket.id, incoming, setValueSchema.parse, (session, payload) =>
      manager.setValue(session, payload),
    );
  });

  socket.on("game:toggle-note", (incoming: unknown) => {
    runMutation(socket.id, incoming, toggleNoteSchema.parse, (session, payload) =>
      manager.toggleNote(session, payload),
    );
  });

  socket.on("game:erase-cell", (incoming: unknown) => {
    runMutation(socket.id, incoming, eraseCellSchema.parse, (session, payload) =>
      manager.eraseCell(session, payload),
    );
  });

  socket.on("game:undo", () => {
    try {
      const session = getSocketSession(socket.id);
      const result = manager.undo(session);
      broadcastRoom(result.roomCode);
      dispatchNotifications(result.roomCode, result.notifications);
    } catch (error) {
      emitSocketError(socket.id, error);
    }
  });

  socket.on("game:win-decision", (incoming: unknown) => {
    runMutation(socket.id, incoming, gameDecisionSchema.parse, (session, payload) =>
      manager.resolveDecision(session, payload),
    );
  });

  socket.on("game:restart", () => {
    try {
      const session = getSocketSession(socket.id);
      const result = manager.restart(session);
      broadcastRoom(result.roomCode);
      dispatchNotifications(result.roomCode, result.notifications);
    } catch (error) {
      emitSocketError(socket.id, error);
    }
  });

  socket.on("disconnect", () => {
    const result = manager.detachSocket(socket.id);
    if (!result) {
      return;
    }

    broadcastRoom(result.roomCode);
    dispatchNotifications(result.roomCode, result.notifications);
  });
});

server.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`Sudoku server listening on port ${config.port}`);
});

function getSocketSession(socketId: string): SessionResumeInput {
  const entry = manager.getSessionForSocket(socketId);
  if (!entry) {
    throw new Error("Realtime session has not been established.");
  }

  return entry;
}

function broadcastRoom(roomCode: string): void {
  const targets = manager.getSocketTargets(roomCode);
  for (const target of targets) {
    const payload = manager.buildSnapshot({
      roomCode,
      sessionToken: target.sessionToken,
    });
    io.to(target.socketId).emit("match:snapshot", payload);
  }
}

function dispatchNotifications(
  roomCode: string,
  notifications: Array<{ payload: NotificationPayload; sessionTokens?: string[] }>,
): void {
  for (const notification of notifications) {
    const socketIds = manager.getNotificationTargets(roomCode, notification.sessionTokens);
    for (const socketId of socketIds) {
      io.to(socketId).emit("match:notification", notification.payload);
    }
  }
}

function emitSocketError(socketId: string, error: unknown): void {
  io.to(socketId).emit("session:error", {
    message: error instanceof Error ? error.message : "Unknown realtime error.",
  });
}

function runMutation<TInput>(
  socketId: string,
  incoming: unknown,
  parser: (value: unknown) => TInput,
  handler: (session: SessionResumeInput, payload: TInput) => { roomCode: string; notifications: Array<{ payload: NotificationPayload; sessionTokens?: string[] }> },
): void {
  try {
    const session = getSocketSession(socketId);
    const payload = parser(incoming);
    const result = handler(session, payload);
    broadcastRoom(result.roomCode);
    dispatchNotifications(result.roomCode, result.notifications);
  } catch (error) {
    emitSocketError(socketId, error);
  }
}

function respondWithError(error: unknown, response: express.Response): void {
  if (error instanceof ZodError) {
    response.status(400).json({
      message: error.issues[0]?.message ?? "Invalid request.",
    });
    return;
  }

  response.status(400).json({
    message: error instanceof Error ? error.message : "Unknown server error.",
  });
}
