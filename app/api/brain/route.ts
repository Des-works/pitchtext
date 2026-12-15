import { isStart, profileFrom, think, type Msg } from "../../../lib/brain.ts";
import { clientIp, json, preflight } from "../../../lib/http.ts";
import { checkBudget, checkIp, limitMessage } from "../../../lib/limits.ts";
import { redact } from "../../../lib/redact.ts";
import { addTurn } from "../../../lib/store.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Browser tester: same brain as the phone number. Stateless; the caller can pass prior turns.
// Accepts a few common field names so external testers can call it without special casing.
export async function POST(req: Request) {
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "Send JSON like {\"message\": \"...\"}" }, 400);
  }
  const text = String(body.message ?? body.text ?? body.input ?? body.prompt ?? "").trim();
  if (!text) return json({ error: "Missing message" }, 400);

  try {
    const ipVerdict = await checkIp(clientIp(req));
    if (ipVerdict !== "ok") return json({ error: limitMessage(ipVerdict), limited: ipVerdict }, 429);
    const usesModel = !isStart(text) && !profileFrom(text);
    if (usesModel) {
      const budget = await checkBudget();
      if (budget !== "ok") return json({ error: limitMessage(budget), limited: budget }, 429);
    }
  } catch (e) {
    console.error("limit check failed", e);
  }

  const history: Msg[] = Array.isArray(body.history)
    ? body.history
        .filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
        .slice(-8)
    : [];
  const profile = typeof body.profile === "string" ? body.profile.slice(0, 600) : null;

  try {
    const r = await think({ text, history, profile });
    await addTurn({
      at: new Date().toISOString(),
      channel: "web",
      user: redact(text),
      reply: redact(r.reply),
      model: r.model,
      latencyMs: r.latencyMs,
      flag: r.flag,
    }).catch((e) => console.error("addTurn failed", e));
    return json({ reply: r.reply, text: r.reply, model: r.model, latency_ms: r.latencyMs, kind: r.kind, flag: r.flag });
  } catch (e) {
    console.error("brain failed", e);
    return json({ error: "The writer is busy, try again in a moment." }, 502);
  }
}

export const OPTIONS = preflight;
