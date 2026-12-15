// Tells Merry Shipmas that a real person texted the Linq number, so it can count unique senders.
// Only the HMAC hash is sent, never the phone number. Configured by env so the exact endpoint
// from the Merry Shipmas checklist can be set without a code change.

export async function reportSender(hashedPersonId: string): Promise<void> {
  const url = process.env.MS_REPORT_URL;
  if (!url) return;
  const headers: Record<string, string> = { "Content-Type": "application/json", "User-Agent": "PitchText/1.0" };
  if (process.env.MS_REPORT_TOKEN) headers.Authorization = `Bearer ${process.env.MS_REPORT_TOKEN}`;
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      project: process.env.MS_PROJECT || "pitchtext",
      channel: "linq",
      hashed_person_id: hashedPersonId,
    }),
  });
  if (!res.ok) console.error("Merry Shipmas report failed", res.status, (await res.text()).slice(0, 200));
}
