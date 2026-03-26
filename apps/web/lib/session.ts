import type { SessionTicket } from "@competitive-sudoku/shared";
import { normalizeRoomCode } from "@competitive-sudoku/shared";

const SESSIONS_KEY = "competitive-sudoku:sessions";
const LAST_NAME_KEY = "competitive-sudoku:last-name";
const THEME_KEY = "competitive-sudoku:theme";
const SOUND_KEY = "competitive-sudoku:sound";

export type ThemePreference = "light" | "dark";

export interface StoredSession extends SessionTicket {
  name: string;
  savedAt: string;
}

function canUseStorage(): boolean {
  return typeof window !== "undefined";
}

function readSessions(): Record<string, StoredSession> {
  if (!canUseStorage()) {
    return {};
  }

  const raw = window.localStorage.getItem(SESSIONS_KEY);
  if (!raw) {
    return {};
  }

  try {
    return JSON.parse(raw) as Record<string, StoredSession>;
  } catch {
    return {};
  }
}

function writeSessions(sessions: Record<string, StoredSession>): void {
  if (!canUseStorage()) {
    return;
  }

  window.localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
}

export function saveSession(ticket: SessionTicket, name: string): StoredSession {
  const roomCode = normalizeRoomCode(ticket.roomCode);
  const stored: StoredSession = {
    ...ticket,
    roomCode,
    name,
    savedAt: new Date().toISOString(),
  };
  const sessions = readSessions();
  sessions[roomCode] = stored;
  writeSessions(sessions);
  window.localStorage.setItem(LAST_NAME_KEY, name);
  return stored;
}

export function getSession(roomCode: string): StoredSession | null {
  const sessions = readSessions();
  return sessions[normalizeRoomCode(roomCode)] ?? null;
}

export function getLastName(): string {
  if (!canUseStorage()) {
    return "";
  }

  return window.localStorage.getItem(LAST_NAME_KEY) ?? "";
}

export function getThemePreference(): ThemePreference {
  if (!canUseStorage()) {
    return "light";
  }

  const value = window.localStorage.getItem(THEME_KEY);
  return value === "dark" ? "dark" : "light";
}

export function setThemePreference(theme: ThemePreference): void {
  if (!canUseStorage()) {
    return;
  }

  window.localStorage.setItem(THEME_KEY, theme);
}

export function getSoundPreference(): boolean {
  if (!canUseStorage()) {
    return true;
  }

  const value = window.localStorage.getItem(SOUND_KEY);
  return value === null ? true : value === "1";
}

export function setSoundPreference(enabled: boolean): void {
  if (!canUseStorage()) {
    return;
  }

  window.localStorage.setItem(SOUND_KEY, enabled ? "1" : "0");
}
