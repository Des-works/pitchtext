// The part that actually writes proposals and replies. Works with any OpenAI-compatible provider
// (OpenRouter by default), and reports which model answered and how long it took.

export type Msg = { role: "user" | "assistant"; content: string };
export type BrainResult = { reply: string; model: string; latencyMs: number; kind: Kind };
export type Kind = "welcome" | "profile_saved" | "draft";

const MODEL_BASE = process.env.MODEL_API_BASE || "https://openrouter.ai/api/v1";
export const DEFAULT_MODEL = "meta-llama/llama-3.3-70b-instruct";
const UA = "PitchText/1.0";

export const WELCOME = [
  "Hi, I'm PitchText. I write freelance proposals and client replies for you.",
  "",
  "1. Paste a job post (Upwork, Fiverr, anywhere) and I'll text back a proposal you can send.",
  "2. Paste a client's message and I'll write your reply.",
  "3. Not quite right? Reply \"shorter\", \"more formal\" or \"add my rate $40/hr\".",
  "",
  "Tip: start a text with \"Me:\" once, e.g. \"Me: Django and Next.js developer, 5 years, $35/hr\", and I'll use it in every proposal.",
].join("\n");

const SYSTEM = `You are PitchText, a text-message assistant for freelancers. People text you from their phone.

Work out which of these the latest message is, then do it:
1. A job post. Write a proposal the freelancer can paste straight into the platform.
   - Open with the client's actual problem in your own words, not with "Dear Hiring Manager" or "I hope this finds you well".
   - Show relevant experience using ONLY what the freelancer's profile says. Never invent clients, numbers, years, links or credentials. If the profile is missing something, write a short bracketed placeholder like [one similar project you've done].
   - Give a short, concrete plan (2 to 4 steps) for how you'd do this job.
   - Ask one sharp question that shows you read the post.
   - End with a clear next step. 120 to 200 words.
2. A message from a client. Write the freelancer's reply: warm, professional, concise. Handle scope creep, price pushback, deadlines and late payment politely but firmly.
3. A request to change the last draft ("shorter", "more formal", "add my rate"). Rewrite the last draft accordingly.
4. Anything else. Reply in one or two lines explaining what to send you.

Output only the text the freelancer will send. Plain text for iMessage: no markdown, no asterisks, no headings, no emojis unless the client used them. Never mention that you are an AI.`;

export function isStart(text: string): boolean {
  return /^\s*(start|hi|hello|hey|help)\s*[.!]?\s*$/i.test(text);
}

export function profileFrom(text: string): string | null {
  const m = text.match(/^\s*me\s*:\s*([\s\S]{3,600})$/i);
  return m ? m[1].trim() : null;
}

function cleanForText(s: string): string {
  return s
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[*]\s+/gm, "- ")
    .trim();
}

export async function think(input: {
  text: string;
  history?: Msg[];
  profile?: string | null;
}): Promise<BrainResult> {
  const started = Date.now();
  const model = process.env.MODEL_NAME || DEFAULT_MODEL;

  if (isStart(input.text)) {
    return { reply: WELCOME, model: "none (fixed welcome)", latencyMs: Date.now() - started, kind: "welcome" };
  }
  const newProfile = profileFrom(input.text);
  if (newProfile) {
    return {
      reply: "Saved. I'll use that in every proposal. Now paste a job post or a client message.",
      model: "none (profile saved)",
      latencyMs: Date.now() - started,
      kind: "profile_saved",
    };
  }

  const key = process.env.MODEL_API_KEY;
  if (!key) throw new Error("MODEL_API_KEY is not set");

  const system = input.profile
    ? `${SYSTEM}\n\nThe freelancer's profile, in their words: ${input.profile}`
    : `${SYSTEM}\n\nThe freelancer has not shared a profile yet, so use bracketed placeholders for their experience.`;

  const messages = [
    { role: "system", content: system },
    ...(input.history ?? []).slice(-8),
    { role: "user", content: input.text.slice(0, 6000) },
  ];

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 40_000);
  try {
    const res = await fetch(`${MODEL_BASE}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "User-Agent": UA },
      body: JSON.stringify({ model, messages, temperature: 0.6, max_tokens: 700 }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`Model provider error ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data: any = await res.json();
    const reply = cleanForText(data?.choices?.[0]?.message?.content ?? "");
    if (!reply) throw new Error("The model returned an empty reply");
    return { reply, model: data?.model || model, latencyMs: Date.now() - started, kind: "draft" };
  } finally {
    clearTimeout(timer);
  }
}
