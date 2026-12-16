import { waitUntil } from "@vercel/functions";
import { ASK_PROFILE, FILL_NOTE, hasPlaceholders, isSkip, isStart, profileFrom, think, type BrainResult } from "../../../../lib/brain.ts";
import { checkBudget, checkPerson, limitMessage } from "../../../../lib/limits.ts";
import { cmd } from "../../../../lib/kv.ts";
import { hashPerson } from "../../../../lib/hash.ts";
import { parseInbound, sendToChat, verifyWebhook, type Inbound } from "../../../../lib/linq.ts";
import { redact } from "../../../../lib/redact.ts";
import { reportSender } from "../../../../lib/report.ts";
import { addTurn, claimEvent, loadChat, saveChat } from "../../../../lib/store.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Linq expects a 2xx within 10 seconds, so we acknowledge first and do the work afterwards.
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhook(raw, req.headers, process.env.LINQ_WEBHOOK_SECRET || "")) {
    return new Response("bad signature", { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }
  const inbound = parseInbound(body);
  if (inbound) waitUntil(handle(inbound).catch((e) => console.error("webhook handling failed", e)));
  return new Response("ok", { status: 200 });
}

async function handle(m: Inbound): Promise<void> {
  if (!(await claimEvent(m.eventId))) return;

  const person = hashPerson(m.sender, process.env.PERSON_HASH_SECRET || "");
  reportSender(person).catch((e) => console.error("report failed", e));

  const state = await loadChat(person);
  const newProfile = profileFrom(m.text);
  // A "Me:" line or SKIP that answers our question releases the job post we were holding.
  const releasing = Boolean(state.pending) && (Boolean(newProfile) || isSkip(m.text));
  const usesModel = releasing || (!isStart(m.text) && !newProfile);

  // Spending guards: 5 texts a minute and a daily cap per number, plus a daily cap on model calls overall.
  let verdict = await checkPerson(person).catch(() => "ok" as const);
  if (verdict === "ok" && usesModel) verdict = await checkBudget().catch(() => "ok" as const);
  if (verdict !== "ok") {
    // Tell them once per window, then stay quiet so a flood doesn't become a flood of replies.
    const first = (await cmd("SET", `rl:told:${verdict}:${person}`, "1", "NX", "EX", verdict === "minute" ? 60 : 3600)) === "OK";
    if (first) await sendToChat(m.chatId, limitMessage(verdict));
    return;
  }

  // First real request and we know nothing about them: ask for one line first, hold the post.
  if (usesModel && !releasing && !state.profile && !state.askedProfile) {
    state.askedProfile = true;
    state.pending = m.text;
    await sendToChat(m.chatId, ASK_PROFILE);
    await saveChat(person, state);
    return;
  }

  const profile = newProfile ?? state.profile;
  const text = releasing ? (state.pending as string) : m.text;
  if (releasing) state.pending = null;

  let result: BrainResult;
  try {
    result = await think({ text, history: state.history, profile });
  } catch (e) {
    console.error("brain failed", e);
    result = {
      reply: "Sorry, I hit a snag writing that one. Send it again in a minute and I'll have another go.",
      model: "error",
      latencyMs: 0,
      kind: "draft",
      flag: null,
    };
  }

  // A red flag goes first, on its own line, so it is read before the draft.
  let outgoing = result.flag ? `Heads up: ${result.flag}.\n\n${result.reply}` : result.reply;
  if (result.kind === "draft" && hasPlaceholders(result.reply)) outgoing += `\n\n(${FILL_NOTE})`;
  await sendToChat(m.chatId, outgoing);

  state.profile = profile;
  if (result.kind === "draft" && result.model !== "error") {
    state.history.push({ role: "user", content: text }, { role: "assistant", content: result.reply });
  }
  await saveChat(person, state);
  await addTurn({
    at: new Date().toISOString(),
    channel: "linq",
    user: redact(text),
    reply: redact(result.reply),
    model: result.model,
    latencyMs: result.latencyMs,
    flag: result.flag,
  });
}
