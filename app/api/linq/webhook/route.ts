import { waitUntil } from "@vercel/functions";
import { profileFrom, think, type BrainResult } from "../../../../lib/brain.ts";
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
  const profile = profileFrom(m.text) ?? state.profile;

  let result: BrainResult;
  try {
    result = await think({ text: m.text, history: state.history, profile });
  } catch (e) {
    console.error("brain failed", e);
    result = {
      reply: "Sorry, I hit a snag writing that one. Send it again in a minute and I'll have another go.",
      model: "error",
      latencyMs: 0,
      kind: "draft",
    };
  }

  await sendToChat(m.chatId, result.reply);

  state.profile = profile;
  if (result.kind === "draft" && result.model !== "error") {
    state.history.push({ role: "user", content: m.text }, { role: "assistant", content: result.reply });
  }
  await saveChat(person, state);
  await addTurn({
    at: new Date().toISOString(),
    channel: "linq",
    user: redact(m.text),
    reply: redact(result.reply),
    model: result.model,
    latencyMs: result.latencyMs,
  });
}
