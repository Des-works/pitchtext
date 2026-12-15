import { json, preflight } from "../../../lib/http.ts";
import { stats } from "../../../lib/store.ts";

export const dynamic = "force-dynamic";

// Running totals for the public page: replies written, how many came by text, scams flagged, average speed.
export async function GET() {
  try {
    const s = await stats();
    return json({ replies: s.replies, by_text: s.byText, flagged: s.flagged, avg_ms: s.avgMs }, 200, 15);
  } catch (e) {
    console.error("stats failed", e);
    return json({ replies: null, by_text: null, flagged: null, avg_ms: null, error: "unavailable" });
  }
}

export const OPTIONS = preflight;
