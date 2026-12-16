"use client";

import { useState } from "react";
import Blanks, { hasBlanks } from "./Blanks";

type Hist = { role: "user" | "assistant"; content: string };
type Result = { reply: string; model: string; latency_ms: number; flag: string | null; kind: string };

const SAMPLES = [
  {
    label: "Upwork: salon booking site",
    text: "Looking for a developer to build a booking page for my salon in Lagos. Clients should pick a service, a time slot and pay a deposit. Need it in 2 weeks, budget $300.",
  },
  {
    label: "Fiverr: logo for a food brand",
    text: "I need a logo for my small chin chin and snacks brand called Mama's Crunch. Fun, bold, works on packaging and Instagram. 3 concepts, 2 revisions. Budget $60.",
  },
  {
    label: "Client wants a discount",
    text: "Hi, I like your proposal but $300 is too much. Can you do it for $120? If you're good we'll have more work later.",
  },
  {
    label: "Looks too good",
    text: "Hello dear, we are hiring remote data entry staff, $45/hr, no experience needed. Contact our HR on Telegram @hr_desk and pay the $30 registration fee to get your login.",
  },
];

export default function Tester() {
  const [text, setText] = useState("");
  const [profile, setProfile] = useState("");
  const [history, setHistory] = useState<Hist[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [askFor, setAskFor] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(false);

  async function write(message: string, keepHistory: boolean, skipAsk = false) {
    const m = message.trim();
    if (!m || busy) return;
    // Ask for one line about the freelancer before the first draft, so it comes back without blanks.
    if (!keepHistory && !profile.trim() && !skipped && !skipAsk) {
      setAskFor(m);
      setResult(null);
      setError("");
      return;
    }
    setAskFor(null);
    setBusy(true);
    setError("");
    setCopied(false);
    const hist = keepHistory ? history : [];
    try {
      const r = await fetch("/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: m, history: hist, profile: profile.trim() || undefined }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Something went wrong. Try again.");
      setResult((prev) => (keepHistory ? { ...d, flag: d.flag ?? prev?.flag ?? null } : d));
      if (d.kind === "draft") {
        setHistory([...hist, { role: "user" as const, content: m }, { role: "assistant" as const, content: d.reply }].slice(-8));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.reply);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="tester">
      <form
        className="t-in"
        onSubmit={(e) => {
          e.preventDefault();
          write(text, false);
        }}
      >
        <label htmlFor="job" className="t-label">
          Job post or client message
        </label>
        <textarea
          id="job"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste it here, the same way you'd text it."
          rows={8}
        />
        <div className="chips" role="group" aria-label="Sample messages">
          {SAMPLES.map((s) => (
            <button
              key={s.label}
              type="button"
              className="chip"
              onClick={() => {
                setText(s.text);
                write(s.text, false);
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <label htmlFor="me" className="t-label">
          About you <span className="opt">(optional, same as texting &ldquo;Me:&rdquo;)</span>
        </label>
        <input
          id="me"
          value={profile}
          onChange={(e) => setProfile(e.target.value)}
          placeholder="Next.js and Django developer, 5 years, $35/hr"
        />
        <button className="write" type="submit" disabled={busy || !text.trim()}>
          {busy ? "Writing" : "Write my reply"}
        </button>
      </form>

      <div className="t-out" aria-live="polite">
        {error ? <p className="t-error">{error}</p> : null}
        {askFor && !busy ? (
          <div className="t-ask">
            <p className="t-ask-title">Before it writes: one line about you</p>
            <p className="t-ask-note">Your skills, years and rate, so the proposal comes back with no blanks to fill in.</p>
            <label htmlFor="me-ask" className="sr-only">
              About you
            </label>
            <input
              id="me-ask"
              autoFocus
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
              placeholder="Next.js and Django developer, 5 years, $35/hr"
              onKeyDown={(e) => {
                if (e.key === "Enter" && profile.trim()) write(askFor, false, true);
              }}
            />
            <div className="t-actions">
              <button type="button" className="t-go" disabled={!profile.trim()} onClick={() => write(askFor, false, true)}>
                Write it
              </button>
              <button
                type="button"
                onClick={() => {
                  setSkipped(true);
                  write(askFor, false, true);
                }}
              >
                Skip, use placeholders
              </button>
            </div>
          </div>
        ) : null}
        {!result && !busy && !error && !askFor ? (
          <p className="t-wait">Your proposal or reply appears here, exactly as it would arrive by text.</p>
        ) : null}
        {busy ? (
          <p className="b dots t-dots" aria-label="Writing">
            <span />
            <span />
            <span />
          </p>
        ) : null}
        {result && !busy ? (
          <>
            {result.flag ? (
              <p className="t-flag">
                <strong>Heads up:</strong> {result.flag}.
              </p>
            ) : (
              <p className="t-clear">Scam check: nothing worrying in this one.</p>
            )}
            <p className="t-reply">
              <Blanks text={result.reply} />
            </p>
            {hasBlanks(result.reply) ? (
              <p className="t-fill">Fill in the highlighted [brackets] before you send. Add &ldquo;About you&rdquo; and they go away.</p>
            ) : null}
            <p className="t-meta">
              Written by {result.model} in {(result.latency_ms / 1000).toFixed(1)}s
            </p>
            <div className="t-actions">
              <button type="button" onClick={copy}>
                {copied ? "Copied" : "Copy"}
              </button>
              {result.kind === "draft" ? (
                <>
                  <button type="button" onClick={() => write("shorter", true)}>
                    Shorter
                  </button>
                  <button type="button" onClick={() => write("more formal", true)}>
                    More formal
                  </button>
                </>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
