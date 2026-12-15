import { DEFAULT_MODEL } from "../../../lib/brain.ts";
import { json, preflight } from "../../../lib/http.ts";

export const dynamic = "force-dynamic";

export function GET() {
  return json({
    ok: true,
    service: "pitchtext",
    linq_number_set: Boolean(process.env.LINQ_NUMBER),
    model: process.env.MODEL_NAME || DEFAULT_MODEL,
    time: new Date().toISOString(),
  });
}

export const OPTIONS = preflight;
