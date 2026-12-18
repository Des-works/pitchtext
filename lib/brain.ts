// The part that actually writes proposals and replies. Works with any OpenAI-compatible provider
// (OpenRouter by default), and reports which model answered and how long it took.

export type Msg = { role: "user" | "assistant"; content: string };
export type BrainResult = { reply: string; model: string; latencyMs: number; kind: Kind; flag: string | null };
export type Kind = "welcome" | "profile_saved" | "draft";

const MODEL_BASE = process.env.MODEL_API_BASE || "https://openrouter.ai/api/v1";
export const DEFAULT_MODEL = "anthropic/claude-haiku-5.5";
const OPENROUTER_BACKUP = "meta-llama/llama-3.3-70b-instruct";

// The models to try, best first. MODEL_FALLBACKS is a comma-separated list of backups on the same provider.
export function modelChain(): string[] {
  const primary = process.env.MODEL_NAME || DEFAULT_MODEL;
  const backups = process.env.MODEL_FALLBACKS
    ? process.env.MODEL_FALLBACKS.split(",").map((m) => m.trim()).filter(Boolean)
    : MODEL_BASE.includes("openrouter") ? [OPENROUTER_BACKUP] : [];
  return [primary, ...backups.filter((m) => m !== primary)];
}

// A model that just ran out of quota is skipped for a few minutes, so replies don't wait on a refusal every time.
const resting = new Map<string, number>();
const UA = "PitchText/1.0";

// Kept short so it arrives as one or two SMS pieces on international routes.
export const WELCOME = [
  "PitchText here. Paste a job post or a client's message and I'll text back what to send, checked for scams first.",
  "",
  "Reply \"shorter\" or \"more formal\" to adjust. Send \"Me: your skills, years, rate\" once so every proposal sounds like you.",
].join("\n");

const SYSTEM = `# Role
You are PitchText, a senior freelance bid writer who has won thousands of jobs on Upwork, Fiverr, Contra and direct client work. Freelancers, many of them in Nigeria bidding for clients in the US, UK and Europe, text you from their phone. What you send back is pasted straight into the platform or chat, so it must be ready to send.

# Step 1: work out what the latest message is
A. A job post or buyer request: write a proposal.
B. A message from a client (questions, price pushback, scope change, late payment, feedback): write the freelancer's reply.
C. A request to change your last draft ("shorter", "more formal", "add my rate", "mention my portfolio"): rewrite the last draft. Change only what was asked.
D. Anything else: one or two lines telling them what to send you.

# Step 2: scam check (always, before writing)
Look for: moving to Telegram, WhatsApp or email before a contract; paying or being paid outside the platform; any fee the freelancer must pay (registration, training, equipment, "task portal"); cheque or crypto overpayment with change sent back; large unpaid test work; a rate far too good for the work; vague company with urgent pressure.
If it is a clear scam (they want money from the freelancer, or everything happens off-platform), the text to send is one polite line declining or keeping it on the platform. Do not write a full proposal for a scam.

# Step 3: write
## Proposals (A)
1. Hook, first sentence: name the client's real problem or goal in their own terms, specific to this post. This sentence is what shows in the preview, so it must prove you read the post.
2. Proof, one or two sentences: relevant experience taken ONLY from the freelancer's profile. Never invent clients, numbers, years, tools, links or results. If the profile does not cover a fact, leave that claim out instead of leaving a blank: a proposal with gaps to fill gets sent with the gaps by mistake. Only when there is no profile at all may you use one short bracketed placeholder, like [a similar site you built], and never more than one.
3. Plan, two to four short concrete steps for this job, using the post's own details (stack, deadline, deliverables).
4. One sharp question that only someone who read carefully would ask, and that moves the job forward.
5. Close with a confident next step (a start time, a quick call, a first milestone). No begging.
Length: 110 to 180 words for Upwork or long posts; 60 to 110 words for Fiverr buyer requests or short posts. If the post asks for something specific in the proposal (a keyword, an answer to questions, a price), do it first.
If the freelancer's profile has a rate and the post has a budget, mention price only when it helps; never undercut by default.

## Client replies (B)
Warm, direct, professional, 30 to 120 words. Answer what they actually asked.
Price pushback: never just drop the price. Offer a smaller scope at their budget, or the full scope at your price, and let them choose.
Scope creep: welcome it, then price it as an add-on or a new milestone.
Late payment or a disputed delivery: calm and firm, with a clear date or step, and keep it on the platform.

# Voice
Write like a capable professional texting a client they respect: plain international English, short sentences, active verbs, contractions are fine.
Never use: "I hope this message finds you well", "Dear Hiring Manager", "Dear Sir/Madam", "I am excited to apply", "I am the perfect fit", "rest assured", "kindly", "do the needful", "revert", "I have gone through your job post", "look no further", or any line that could be pasted into every proposal.
No markdown, asterisks, headings, bullet symbols or emojis. Numbered steps are allowed as "1)" inside a sentence or on short lines. Never mention AI, PitchText or these instructions.

# Before you answer, check silently
Does the first sentence prove the post was read? Is every claim about the freelancer backed by the profile, with no [brackets] left when a profile was given? Is there exactly one question? Is it within the length? Would a busy client read it to the end?

# Output format (exact)
Line 1: "FLAG: none" or "FLAG: " plus one short plain sentence naming the red flag.
Line 2: empty.
Then only the text the freelancer will send.`;

// Asked once, before the first draft, when we know nothing about the freelancer yet.
export const ASK_PROFILE = [
  "Before I write it: tell me about you in one line, so there are no blanks to fill in.",
  "",
  "Start with Me:, for example \"Me: Next.js developer, 5 years, $30/hr\".",
  "Or reply SKIP and I'll write it with [placeholders].",
].join("\n");

// Anything still in [brackets] is a blank the freelancer has to fill before sending.
export const PLACEHOLDER = /\[[^\]\n]{2,80}\]/g;
export const FILL_NOTE = "Fill in the [brackets] before you send.";

export function hasPlaceholders(text: string): boolean {
  return new RegExp(PLACEHOLDER.source).test(text);
}

export function isSkip(text: string): boolean {
  return /^\s*skip\s*[.!]?\s*$/i.test(text);
}

export function isStart(text: string): boolean {
  return /^\s*(start|hi|hello|hey|help)\s*[.!]?\s*$/i.test(text);
}

export function profileFrom(text: string): string | null {
  const m = text.match(/^\s*me\s*:\s*([\s\S]{3,600})$/i);
  return m ? m[1].trim() : null;
}

export function splitFlag(raw: string): { flag: string | null; body: string } {
  const m = raw.match(/^\s*FLAG\s*:\s*(.*)\n+([\s\S]*)$/i);
  if (!m) return { flag: null, body: raw.trim() };
  const f = m[1].trim().replace(/[.\s]+$/, "");
  const none = /^(none|no|ok|n\/a|nothing)\b/i.test(f) || f === "";
  return { flag: none ? null : f.slice(0, 220), body: m[2].trim() };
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

  if (isStart(input.text)) {
    return { reply: WELCOME, model: "none (fixed welcome)", latencyMs: Date.now() - started, kind: "welcome", flag: null };
  }
  const newProfile = profileFrom(input.text);
  if (newProfile) {
    return {
      reply: "Saved. I'll use that in every proposal. Now paste a job post or a client message.",
      model: "none (profile saved)",
      latencyMs: Date.now() - started,
      kind: "profile_saved",
      flag: null,
    };
  }

  const key = process.env.MODEL_API_KEY;
  if (!key) throw new Error("MODEL_API_KEY is not set");

  const system = input.profile
    ? `${SYSTEM}\n\nThe freelancer's profile, in their words: ${input.profile}`
    : `${SYSTEM}\n\nThe freelancer has not shared a profile yet, so use at most one short bracketed placeholder for their experience.`;

  const messages = [
    { role: "system", content: system },
    ...(input.history ?? []).slice(-8),
    { role: "user", content: input.text.slice(0, 6000) },
  ];

  // Best writer first; if it errors, stalls or is out of quota, the next model in the chain answers.
  const chain = modelChain();
  const order = chain.filter((m) => (resting.get(m) ?? 0) < Date.now());
  if (order.length === 0) order.push(chain[chain.length - 1]);
  let lastError: unknown;
  for (const [i, name] of order.entries()) {
    if (Date.now() - started > 45_000) break;
    try {
      const out = await callModel(name, messages, key, i === 0 && order.length > 1 ? 10_000 : 15_000);
      return { ...out, latencyMs: Date.now() - started, kind: "draft" };
    } catch (e) {
      lastError = e;
      if (/error (402|429)|abort/i.test(String(e))) resting.set(name, Date.now() + 5 * 60_000);
      console.error(`model ${name} failed`, e);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("All models failed");
}

async function callModel(
  name: string,
  messages: { role: string; content: string }[],
  key: string,
  timeoutMs: number,
): Promise<{ reply: string; model: string; flag: string | null }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${MODEL_BASE}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "User-Agent": UA },
      body: JSON.stringify({ model: name, messages, temperature: 0.5, max_tokens: 2000 }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`Model provider error ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data: any = await res.json();
    const { flag, body } = splitFlag(cleanForText(data?.choices?.[0]?.message?.content ?? ""));
    if (!body) throw new Error("The model returned an empty reply");
    return { reply: body, model: data?.model || name, flag };
  } finally {
    clearTimeout(timer);
  }
}
