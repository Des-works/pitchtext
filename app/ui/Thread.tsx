"use client";

import { useEffect, useRef, useState } from "react";

type Bubble = { from: "me" | "them"; text: string; meta?: string };
type Hist = { role: "user" | "assistant"; content: string };

const SAMPLE =
  "Looking for a developer to build a booking page for my salon in Lagos. Clients should pick a service, a time slot and pay a deposit. Need it in 2 weeks, budget $300.";

export default function Thread() {
  const [bubbles, setBubbles] = useState<Bubble[]>([
    { from: "them", text: "Paste a job post or a client's message. I'll write what you should send back." },
  ]);
  const [history, setHistory] = useState<Hist[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [bubbles, busy]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setDraft("");
    setBubbles((b) => [...b, { from: "me", text: message }]);
    setBusy(true);
    try {
      const res = await fetch("/api/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      const seconds = (data.latency_ms / 1000).toFixed(1);
      setBubbles((b) => [...b, { from: "them", text: data.reply, meta: `${data.model}, ${seconds}s` }]);
      if (data.kind === "draft") {
        setHistory((h) => [...h, { role: "user" as const, content: message }, { role: "assistant" as const, content: data.reply }].slice(-8));
      }
    } catch (e) {
      setBubbles((b) => [...b, { from: "them", text: (e as Error).message, meta: "not sent" }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="phone" aria-label="Try PitchText in your browser">
      <div className="phone-top">
        <span className="avatar" aria-hidden="true">P</span>
        <span className="who">PitchText</span>
      </div>

      <div className="msgs" ref={scroller} aria-live="polite">
        {bubbles.map((b, i) => (
          <div key={i} className={`row ${b.from}`}>
            <p className="bubble">{b.text}</p>
            {b.meta ? <p className="meta">{b.meta}</p> : null}
          </div>
        ))}
        {busy ? (
          <div className="row them">
            <p className="bubble typing" aria-label="Writing">
              <span />
              <span />
              <span />
            </p>
          </div>
        ) : null}
      </div>

      {bubbles.length === 1 ? (
        <button className="sample" type="button" onClick={() => send(SAMPLE)}>
          Try a sample job post
        </button>
      ) : null}

      <form
        className="compose"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <label htmlFor="msg" className="sr-only">
          Message
        </label>
        <textarea
          id="msg"
          rows={1}
          value={draft}
          placeholder="Paste a job post"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(draft);
            }
          }}
        />
        <button type="submit" disabled={busy || !draft.trim()} aria-label="Send">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>
    </div>
  );
}
