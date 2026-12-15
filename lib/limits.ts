// Spending guards. Every model call passes through here so one person, one browser or a sudden crowd
// can't run up the model bill. Limits can be changed with env vars without a code change.

import { overLimit } from "./kv.ts";

const n = (v: string | undefined, d: number) => (v && Number(v) > 0 ? Number(v) : d);

export const LIMITS = {
  perNumberPerMinute: n(process.env.LIMIT_TEXT_PER_MIN, 5),
  perNumberPerDay: n(process.env.LIMIT_TEXT_PER_DAY, 40),
  perIpPerMinute: n(process.env.LIMIT_WEB_PER_MIN, 3),
  perIpPerDay: n(process.env.LIMIT_WEB_PER_DAY, 30),
  modelCallsPerDay: n(process.env.LIMIT_MODEL_PER_DAY, 1500),
};

export type Verdict = "ok" | "minute" | "day" | "budget";

const today = () => new Date().toISOString().slice(0, 10);

export async function checkPerson(personHash: string): Promise<Verdict> {
  if (await overLimit(`rl:t:m:${personHash}`, LIMITS.perNumberPerMinute, 60)) return "minute";
  if (await overLimit(`rl:t:d:${personHash}:${today()}`, LIMITS.perNumberPerDay, 86_400)) return "day";
  return "ok";
}

export async function checkIp(ip: string): Promise<Verdict> {
  if (await overLimit(`rl:w:m:${ip}`, LIMITS.perIpPerMinute, 60)) return "minute";
  if (await overLimit(`rl:w:d:${ip}:${today()}`, LIMITS.perIpPerDay, 86_400)) return "day";
  return "ok";
}

// Counted only for messages that actually reach the model.
export async function checkBudget(): Promise<Verdict> {
  return (await overLimit(`rl:model:${today()}`, LIMITS.modelCallsPerDay, 86_400)) ? "budget" : "ok";
}

export function limitMessage(v: Verdict): string {
  if (v === "minute") return "You're sending fast. Give me a minute, then send it again.";
  if (v === "day") return "That's today's limit for your number. Send it again tomorrow and I'll write it.";
  return "I'm at capacity for today. Please try again tomorrow.";
}
