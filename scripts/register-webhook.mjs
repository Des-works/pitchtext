// Registers the app's webhook with Linq so inbound texts reach /api/linq/webhook.
// Usage: APP_URL=https://your-app.vercel.app LINQ_API_KEY=... LINQ_NUMBER=+1... node scripts/register-webhook.mjs
// Prints the signing secret once. Save it as LINQ_WEBHOOK_SECRET; Linq will not show it again.

const { APP_URL, LINQ_API_KEY, LINQ_NUMBER } = process.env;
const base = process.env.LINQ_API_BASE || "https://api.linqapp.com/api/partner";

if (!APP_URL || !LINQ_API_KEY) {
  console.error("Set APP_URL and LINQ_API_KEY first.");
  process.exit(1);
}

const body = {
  target_url: `${APP_URL.replace(/\/$/, "")}/api/linq/webhook?version=2026-02-03`,
  subscribed_events: ["message.received"],
  ...(LINQ_NUMBER ? { phone_numbers: [LINQ_NUMBER] } : {}),
};

const res = await fetch(`${base}/v3/webhook-subscriptions`, {
  method: "POST",
  headers: { Authorization: `Bearer ${LINQ_API_KEY}`, "Content-Type": "application/json", "User-Agent": "PitchText/1.0" },
  body: JSON.stringify(body),
});
const data = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error("Linq refused the subscription:", res.status, JSON.stringify(data));
  process.exit(1);
}
console.log("Webhook registered for", body.target_url);
console.log("LINQ_WEBHOOK_SECRET =", data.signing_secret ?? data.data?.signing_secret ?? "(not in response, check the Linq dashboard)");
