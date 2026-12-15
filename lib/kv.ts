// Tiny Redis client over the Upstash REST API (what Vercel's Redis integration provides).
// No SDK: one fetch per pipeline. Without credentials it falls back to an in-memory store,
// which is fine for local runs and tests but does not survive between serverless instances.

type Cmd = (string | number)[];

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

export const kvConfigured = () => Boolean(URL_ && TOKEN);

export async function pipeline(cmds: Cmd[]): Promise<unknown[]> {
  if (!kvConfigured()) return cmds.map(memory);
  const res = await fetch(`${URL_}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds.map((c) => c.map(String))),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Redis error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  return out.map((r) => {
    if (r.error) throw new Error(`Redis: ${r.error}`);
    return r.result;
  });
}

export async function cmd(...c: Cmd): Promise<unknown> {
  return (await pipeline([c]))[0];
}

// ---------- in-memory fallback (covers only the commands this app uses) ----------
const mem = new Map<string, { v: string | string[]; exp: number }>();
function live(k: string) {
  const e = mem.get(k);
  if (e && e.exp && e.exp < Date.now()) {
    mem.delete(k);
    return undefined;
  }
  return e;
}
export function memory(c: Cmd): unknown {
  const [name, key, ...a] = c.map(String);
  const op = name.toUpperCase();
  const e = live(key);
  switch (op) {
    case "GET":
      return e && typeof e.v === "string" ? e.v : null;
    case "MGET":
      return [key, ...a].map((k) => {
        const x = live(k);
        return x && typeof x.v === "string" ? x.v : null;
      });
    case "SET": {
      const nx = a.includes("NX");
      if (nx && e) return null;
      const exIdx = a.indexOf("EX");
      const exp = exIdx >= 0 ? Date.now() + Number(a[exIdx + 1]) * 1000 : 0;
      mem.set(key, { v: a[0], exp });
      return "OK";
    }
    case "INCR":
    case "INCRBY": {
      const n = Number(e && typeof e.v === "string" ? e.v : 0) + (op === "INCR" ? 1 : Number(a[0]));
      mem.set(key, { v: String(n), exp: e?.exp ?? 0 });
      return n;
    }
    case "EXPIRE": {
      if (!e) return 0;
      if (a.includes("NX") && e.exp) return 0;
      e.exp = Date.now() + Number(a[0]) * 1000;
      return 1;
    }
    case "LPUSH": {
      const list = e && Array.isArray(e.v) ? e.v : [];
      list.unshift(...a.slice().reverse());
      mem.set(key, { v: list, exp: e?.exp ?? 0 });
      return list.length;
    }
    case "LTRIM": {
      if (e && Array.isArray(e.v)) e.v = e.v.slice(Number(a[0]), Number(a[1]) + 1);
      return "OK";
    }
    case "LRANGE": {
      if (!e || !Array.isArray(e.v)) return [];
      const end = Number(a[1]);
      return e.v.slice(Number(a[0]), end < 0 ? undefined : end + 1);
    }
    default:
      throw new Error(`memory kv: ${op} not supported`);
  }
}

// Fixed-window counter. Returns true when this call is over the limit.
export async function overLimit(key: string, max: number, windowSec: number): Promise<boolean> {
  const [count] = (await pipeline([
    ["INCR", key],
    ["EXPIRE", key, windowSec, "NX"],
  ])) as [number, number];
  return Number(count) > max;
}
