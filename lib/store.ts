// All state lives in one PRIVATE Vercel Blob store. Nothing here is reachable without the server token.
//   chats/<personHash>.json  -> recent history + saved profile for one person (raw text, never public)
//   turns/<reverseTime>-<id>.json -> one redacted exchange, for the public live feed
//   events/<eventId>         -> marks a Linq webhook event as handled (deliveries can repeat)

import { get, head, list, put } from "@vercel/blob";
import type { Msg } from "./brain.ts";

export type ChatState = { profile: string | null; history: Msg[] };
export type Turn = {
  at: string;
  channel: "linq" | "web";
  user: string;
  reply: string;
  model: string;
  latencyMs: number;
};

const OPTS = { access: "private" as const, addRandomSuffix: false, allowOverwrite: true, contentType: "application/json" };

async function readJson<T>(pathname: string): Promise<T | null> {
  const r = await get(pathname, { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return JSON.parse(await new Response(r.stream).text()) as T;
}

export async function loadChat(personHash: string): Promise<ChatState> {
  return (await readJson<ChatState>(`chats/${personHash}.json`)) ?? { profile: null, history: [] };
}

export async function saveChat(personHash: string, state: ChatState): Promise<void> {
  const trimmed = { profile: state.profile, history: state.history.slice(-12) };
  await put(`chats/${personHash}.json`, JSON.stringify(trimmed), OPTS);
}

export async function addTurn(turn: Turn): Promise<void> {
  // Reverse timestamp so a plain prefix listing comes back newest first.
  const rev = String(9_999_999_999_999 - Date.now()).padStart(13, "0");
  const id = Math.random().toString(36).slice(2, 8);
  await put(`turns/${rev}-${id}.json`, JSON.stringify(turn), OPTS);
}

export async function latestTurns(n = 5): Promise<Turn[]> {
  const { blobs } = await list({ prefix: "turns/", limit: n });
  const sorted = blobs.sort((a, b) => a.pathname.localeCompare(b.pathname)).slice(0, n);
  const turns = await Promise.all(sorted.map((b) => readJson<Turn>(b.pathname)));
  return turns.filter((t): t is Turn => t !== null);
}

// Returns true the first time an event is seen, false on a repeat delivery.
export async function claimEvent(eventId: string): Promise<boolean> {
  const pathname = `events/${eventId.replace(/[^A-Za-z0-9_.:-]/g, "_")}`;
  try {
    await head(pathname);
    return false;
  } catch {
    await put(pathname, "1", { ...OPTS, contentType: "text/plain", allowOverwrite: false }).catch(() => {});
    return true;
  }
}
