import { json, preflight } from "../../../lib/http.ts";
import { latestTurns } from "../../../lib/store.ts";

export const dynamic = "force-dynamic";

// Last five exchanges, already redacted when they were stored. No phone numbers or handles.
export async function GET() {
  try {
    const turns = await latestTurns(5);
    return json({
      turns: turns.map((t) => ({
        at: t.at,
        channel: t.channel,
        user: t.user,
        reply: t.reply,
        model: t.model,
        latency_ms: t.latencyMs,
        flag: t.flag ?? null,
      })),
    }, 200, 5);
  } catch (e) {
    console.error("turns failed", e);
    return json({ turns: [], error: "unavailable" }, 200);
  }
}

export const OPTIONS = preflight;
