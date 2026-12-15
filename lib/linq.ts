import { createHmac, timingSafeEqual } from "node:crypto";

const API_BASE = process.env.LINQ_API_BASE || "https://api.linqapp.com/api/partner";
const UA = "PitchText/1.0";
const MAX_SKEW_SECONDS = 5 * 60;

export type Inbound = { eventId: string; chatId: string; sender: string; text: string };

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// Linq signs webhooks Standard Webhooks style: HMAC-SHA256 over "{id}.{timestamp}.{rawBody}",
// key = base64-decoded secret after the "whsec_" prefix, signature sent as "v1,<base64>".
// Older deliveries also carry X-Webhook-Signature (hex HMAC over "{timestamp}.{rawBody}").
export function verifyWebhook(
  rawBody: string,
  headers: Headers,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!secret) return false;

  const id = headers.get("webhook-id");
  const ts = headers.get("webhook-timestamp");
  const sigHeader = headers.get("webhook-signature");
  if (id && ts && sigHeader) {
    if (Math.abs(nowSeconds - Number(ts)) > MAX_SKEW_SECONDS) return false;
    const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
    const expected = createHmac("sha256", key).update(`${id}.${ts}.${rawBody}`).digest("base64");
    return sigHeader
      .split(" ")
      .map((s) => s.trim())
      .filter((s) => s.startsWith("v1,"))
      .some((s) => safeEqual(s.slice(3), expected));
  }

  const legacyTs = headers.get("x-webhook-timestamp");
  const legacySig = headers.get("x-webhook-signature");
  if (legacyTs && legacySig) {
    if (Math.abs(nowSeconds - Number(legacyTs)) > MAX_SKEW_SECONDS) return false;
    const expected = createHmac("sha256", secret).update(`${legacyTs}.${rawBody}`).digest("hex");
    return safeEqual(legacySig.trim().toLowerCase(), expected);
  }
  return false;
}

function handleOf(v: unknown): string | undefined {
  if (typeof v === "string") return v;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    const h = o.handle ?? o.value ?? o.address ?? o.phone_number ?? o.id;
    return typeof h === "string" ? h : undefined;
  }
  return undefined;
}

// Accepts both the 2026-02-03 payload (data.chat.id, data.sender_handle, data.parts, data.direction)
// and the older 2025-01-01 one (data.chat_id, data.from, data.message.parts, data.is_from_me).
export function parseInbound(body: any): Inbound | null {
  if (!body || body.event_type !== "message.received") return null;
  const d = body.data ?? {};
  const direction = d.direction ?? (d.is_from_me ? "outbound" : "inbound");
  if (direction !== "inbound") return null;

  const chatId = d.chat?.id ?? d.chat_id;
  const sender = handleOf(d.sender_handle) ?? handleOf(d.from_handle) ?? handleOf(d.from);
  const parts: any[] = d.parts ?? d.message?.parts ?? [];
  const text = parts
    .filter((p) => p && p.type === "text")
    .map((p) => String(p.value ?? p.text ?? ""))
    .join("\n")
    .trim();

  if (!chatId || !sender || !text) return null;
  return { eventId: String(body.event_id ?? `${chatId}:${d.id ?? Date.now()}`), chatId: String(chatId), sender, text };
}

export async function sendToChat(chatId: string, text: string): Promise<void> {
  const key = process.env.LINQ_API_KEY;
  if (!key) throw new Error("LINQ_API_KEY is not set");
  const res = await fetch(`${API_BASE}/v3/chats/${encodeURIComponent(chatId)}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "User-Agent": UA,
    },
    body: JSON.stringify({ message: { parts: [{ type: "text", value: text }] } }),
  });
  if (!res.ok) {
    throw new Error(`Linq send failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  }
}
