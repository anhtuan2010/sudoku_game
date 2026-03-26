"use client";

import type { ClientToServerEvents, ServerToClientEvents } from "@competitive-sudoku/shared";
import { io, type Socket } from "socket.io-client";

import { SERVER_URL } from "./config";

let socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;

export function getSocket(): Socket<ServerToClientEvents, ClientToServerEvents> {
  if (socket) {
    return socket;
  }

  socket = io(SERVER_URL, {
    autoConnect: false,
    transports: ["websocket"],
  });

  return socket;
}
