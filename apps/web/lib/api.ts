import type {
  MatchmakingInput,
  RoomCreateInput,
  RoomJoinInput,
  SessionTicket,
  SpectateRoomInput,
} from "@competitive-sudoku/shared";

import { SERVER_URL } from "./config";

async function postJson<TResponse, TBody>(path: string, body: TBody): Promise<TResponse> {
  const response = await fetch(`${SERVER_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(data?.message ?? "Request failed.");
  }

  return (await response.json()) as TResponse;
}

export const api = {
  createRoom(input: RoomCreateInput) {
    return postJson<SessionTicket, RoomCreateInput>("/api/rooms", input);
  },
  joinRoom(input: RoomJoinInput) {
    return postJson<SessionTicket, RoomJoinInput>("/api/rooms/join", input);
  },
  quickMatch(input: MatchmakingInput) {
    return postJson<SessionTicket, MatchmakingInput>("/api/matchmaking", input);
  },
  spectateRoom(input: SpectateRoomInput) {
    return postJson<SessionTicket, SpectateRoomInput>("/api/rooms/spectate", input);
  },
};
