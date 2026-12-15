// Strips personal details before anything is shown publicly (/api/turns, the live feed).
// Phone numbers and raw sender handles never leave the server; this covers what people type.

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL = /\b(?:https?:\/\/|www\.)\S+/gi;
const PHONE = /\+?\d[\d\s().-]{6,}\d/g;
const HANDLE = /(^|[\s(])@[A-Za-z0-9_.]{2,}/g;
const NAME_INTRO = /\b([Mm]y name is|I am|I'm|[Tt]his is|[Hh]i,? I'm)\s+[A-Z][a-z]+\b(?:\s+[A-Z][a-z]+\b)?/g;
const SIGN_OFF = /\b(Regards|Thanks|Thank you|Best|Cheers|Sincerely|Warm regards),?(\s*\n\s*|\s+)[A-Z][a-z]+\b(?:\s+[A-Z][a-z]+\b)?/g;

export function redact(text: string, maxLen = 280): string {
  const clean = text
    .replace(EMAIL, "[email]")
    .replace(URL, "[link]")
    .replace(PHONE, "[number]")
    .replace(HANDLE, "$1[handle]")
    .replace(NAME_INTRO, "$1 [name]")
    .replace(SIGN_OFF, "$1$2[name]")
    .trim();
  return clean.length > maxLen ? clean.slice(0, maxLen - 1).trimEnd() + "…" : clean;
}
