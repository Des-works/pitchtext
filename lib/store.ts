// All state lives in Redis (Upstash via Vercel). Nothing here is public except what the API routes choose to show.
//   chat:<personHash>  -> recent history + saved profile for one person (raw text, never public), kept 30 days
//   turns              -> newest-first list of redacted exchanges for the public feed, capped at 50
//   stat:*             -> running totals for the page
//   ev:<eventId>       -> marks a Linq webhook event as handled (deliveries can repeat), kept 1 day

import { cmd, pipeline } from "./kv.ts";
import type { Msg } from "./brain.ts";

// pending: a job post held while we ask for the profile; askedProfile: we only ask once.
export type ChatState = { profile: string | null; history: Msg[]; pending?: string | null; askedProfile?: boolean };
export type Turn = {
  at: string;
  channel: "linq" | "web";
  user: string;
  reply: string;
  model: string;
  latencyMs: number;
  flag?: string | null;
};
export type Stats = { replies: number; flagged: number; avgMs: number | null; byText: number };

const DAY = 86_400;

export async function loadChat(personHash: string): Promise<ChatState> {
  const raw = (await cmd("GET", `chat:${personHash}`)) as string | null;
  return raw ? (JSON.parse(raw) as ChatState) : { profile: null, history: [] };
}

export async function saveChat(personHash: string, state: ChatState): Promise<void> {
  const trimmed = {
    profile: state.profile,
    history: state.history.slice(-12),
    pending: state.pending ?? null,
    askedProfile: state.askedProfile ?? false,
  };
  await cmd("SET", `chat:${personHash}`, JSON.stringify(trimmed), "EX", 30 * DAY);
}

export async function addTurn(turn: Turn): Promise<void> {
  const ms = Math.max(0, Math.round(turn.latencyMs || 0));
  const real = turn.model !== "error" && !turn.model.startsWith("none");
  const ops: (string | number)[][] = [
    ["LPUSH", "turns", JSON.stringify(turn)],
    ["LTRIM", "turns", 0, 49],
    ["INCR", "stat:replies"],
  ];
  if (turn.channel === "linq") ops.push(["INCR", "stat:text"]);
  if (turn.flag) ops.push(["INCR", "stat:flagged"]);
  if (real && ms > 0) ops.push(["INCRBY", "stat:ms", ms], ["INCR", "stat:mscount"]);
  await pipeline(ops);
}

export async function latestTurns(n = 5): Promise<Turn[]> {
  const rows = ((await cmd("LRANGE", "turns", 0, n - 1)) as string[] | null) ?? [];
  return rows.map((r) => JSON.parse(r) as Turn);
}

export async function stats(): Promise<Stats> {
  const v = ((await cmd("MGET", "stat:replies", "stat:text", "stat:flagged", "stat:ms", "stat:mscount")) as (string | null)[]).map(
    (x) => Number(x ?? 0),
  );
  const [replies, byText, flagged, ms, count] = v;
  return { replies, byText, flagged, avgMs: count ? Math.round(ms / count) : null };
}

// Returns true the first time an event is seen, false on a repeat delivery.
export async function claimEvent(eventId: string): Promise<boolean> {
  return (await cmd("SET", `ev:${eventId}`, "1", "NX", "EX", DAY)) === "OK";
}
