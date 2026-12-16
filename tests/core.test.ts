import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { redact } from "../lib/redact.ts";
import { hashPerson } from "../lib/hash.ts";
import { parseInbound, verifyWebhook } from "../lib/linq.ts";
import { isStart, profileFrom } from "../lib/brain.ts";

test("redact strips emails, phones, links, handles and names", () => {
  const out = redact("Hi I'm Tunde Bello, email tunde@mail.com or +234 803 123 4567, see https://x.io @tunde. Regards, Ada");
  assert.ok(!out.includes("tunde@mail.com"));
  assert.ok(!out.includes("803"));
  assert.ok(!out.includes("https://x.io"));
  assert.ok(!out.includes("@tunde"));
  assert.ok(!out.includes("Tunde Bello"));
  assert.ok(!out.includes("Ada"));
});

test("redact keeps ordinary job text and caps length", () => {
  assert.equal(redact("Need a Django dev for 2 weeks, budget $300"), "Need a Django dev for 2 weeks, budget $300");
  assert.ok(redact("a".repeat(500)).length <= 280);
});

test("hashPerson is stable, case-insensitive and not the raw handle", () => {
  const a = hashPerson("+2348031234567", "s3cret");
  assert.equal(a, hashPerson(" +2348031234567 ", "s3cret"));
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, hashPerson("+2348031234567", "other"));
});

test("verifyWebhook accepts a correct v1 signature and rejects tampering and old timestamps", () => {
  const keyBytes = Buffer.from("test-signing-key-bytes");
  const secret = "whsec_" + keyBytes.toString("base64");
  const body = JSON.stringify({ event_type: "message.received" });
  const now = 1_800_000_000;
  const sig = createHmac("sha256", keyBytes).update(`evt_1.${now}.${body}`).digest("base64");
  const h = (ts: number, s: string) =>
    new Headers({ "webhook-id": "evt_1", "webhook-timestamp": String(ts), "webhook-signature": `v1,${s}` });

  assert.equal(verifyWebhook(body, h(now, sig), secret, now), true);
  assert.equal(verifyWebhook(body + " ", h(now, sig), secret, now), false);
  assert.equal(verifyWebhook(body, h(now - 600, sig), secret, now), false);
  assert.equal(verifyWebhook(body, h(now, sig), "", now), false);
});

test("parseInbound reads the 2026-02-03 payload and ignores outbound", () => {
  const inbound = {
    event_type: "message.received",
    event_id: "evt_9",
    data: { chat: { id: "chat_1" }, direction: "inbound", sender_handle: "+15551234567", parts: [{ type: "text", value: "START" }] },
  };
  assert.deepEqual(parseInbound(inbound), { eventId: "evt_9", chatId: "chat_1", sender: "+15551234567", text: "START" });
  assert.equal(parseInbound({ ...inbound, data: { ...inbound.data, direction: "outbound" } }), null);
  assert.equal(parseInbound({ ...inbound, event_type: "message.sent" }), null);
});

test("parseInbound reads the older 2025-01-01 payload", () => {
  const old = {
    event_type: "message.received",
    event_id: "evt_2",
    data: { chat_id: "chat_2", from: "+15550000000", is_from_me: false, message: { parts: [{ type: "text", value: "hello" }] } },
  };
  assert.deepEqual(parseInbound(old), { eventId: "evt_2", chatId: "chat_2", sender: "+15550000000", text: "hello" });
});

test("START and Me: are recognised", () => {
  assert.equal(isStart("START"), true);
  assert.equal(isStart(" start! "), true);
  assert.equal(isStart("start building my site"), false);
  assert.equal(profileFrom("Me: Django dev, 5 years, $35/hr"), "Django dev, 5 years, $35/hr");
  assert.equal(profileFrom("Here is a job"), null);
});

test("splitFlag separates the scam check from the draft", async () => {
  const { splitFlag } = await import("../lib/brain.ts");
  assert.deepEqual(splitFlag("FLAG: none\n\nHi Sam, here is my plan."), { flag: null, body: "Hi Sam, here is my plan." });
  assert.deepEqual(splitFlag("FLAG: Asks for a $25 registration fee before work starts.\n\nThanks, but I only work through Upwork."), {
    flag: "Asks for a $25 registration fee before work starts",
    body: "Thanks, but I only work through Upwork.",
  });
  assert.deepEqual(splitFlag("Just a reply with no flag line"), { flag: null, body: "Just a reply with no flag line" });
});

test("rate limits allow 5 texts a minute per number, then refuse", async () => {
  const { checkPerson } = await import("../lib/limits.ts");
  for (let i = 0; i < 5; i++) assert.equal(await checkPerson("abc"), "ok");
  assert.equal(await checkPerson("abc"), "minute");
  assert.equal(await checkPerson("someone-else"), "ok");
});

test("store keeps a newest-first feed and running stats", async () => {
  const { addTurn, latestTurns, stats, claimEvent } = await import("../lib/store.ts");
  const base = { channel: "web" as const, user: "u", reply: "r", model: "m" };
  await addTurn({ ...base, at: "2026-12-15T00:00:00Z", latencyMs: 1000 });
  await addTurn({ ...base, at: "2026-12-15T00:01:00Z", latencyMs: 3000, channel: "linq", flag: "fee" });
  const t = await latestTurns(5);
  assert.equal(t[0].at, "2026-12-15T00:01:00Z");
  assert.deepEqual(await stats(), { replies: 2, byText: 1, flagged: 1, avgMs: 2000 });
  assert.equal(await claimEvent("e1"), true);
  assert.equal(await claimEvent("e1"), false);
});

test("modelChain puts the primary first and adds backups from MODEL_FALLBACKS", async () => {
  process.env.MODEL_NAME = "gemini-4-hydrogen";
  process.env.MODEL_FALLBACKS = "gemini-3.5-flash-lite, gemini-3.1-flash-lite,gemini-4-hydrogen";
  const { modelChain } = await import("../lib/brain.ts");
  assert.deepEqual(modelChain(), ["gemini-4-hydrogen", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
  delete process.env.MODEL_NAME;
  delete process.env.MODEL_FALLBACKS;
});

test("redact keeps product names that only start like a name", () => {
  assert.equal(redact("Hi, I'm PitchText. I write proposals."), "Hi, I'm PitchText. I write proposals.");
  assert.ok(!redact("Hi, I'm Tunde, here is my bid").includes("Tunde"));
});

test("SKIP is recognised and the profile question explains Me:", async () => {
  const { isSkip, ASK_PROFILE } = await import("../lib/brain.ts");
  assert.equal(isSkip("skip"), true);
  assert.equal(isSkip(" SKIP. "), true);
  assert.equal(isSkip("skip the intro please"), false);
  assert.ok(ASK_PROFILE.includes("Me:") && ASK_PROFILE.includes("SKIP"));
});

test("placeholders are detected so they can be flagged before sending", async () => {
  const { hasPlaceholders, WELCOME } = await import("../lib/brain.ts");
  assert.equal(hasPlaceholders("I built [a similar booking site] last year."), true);
  assert.equal(hasPlaceholders("I built three booking sites last year."), false);
  assert.ok(WELCOME.length < 320, "welcome should fit in two SMS pieces");
});
