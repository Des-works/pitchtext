"use client";

import { useEffect, useState } from "react";
import Blanks from "./Blanks";

type Turn = {
  at: string;
  channel: "linq" | "web";
  user: string;
  reply: string;
  model: string;
  latency_ms: number;
  flag: string | null;
};
type Stats = { replies: number | null; by_text: number | null; flagged: number | null; avg_ms: number | null };

function ago(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

function usePoll<T>(url: string, every: number): T | null {
  const [data, setData] = useState<T | null>(null);
  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const r = await fetch(url, { cache: "no-store" });
        const d = await r.json();
        if (alive) setData(d);
      } catch {
        /* keep the last good value */
      }
    }
    load();
    const id = setInterval(load, every);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [url, every]);
  return data;
}

// One sentence of running totals, counted from every stored exchange.
export function Tally() {
  const s = usePoll<Stats>("/api/stats", 20000);
  if (!s || !s.replies) return null;
  const secs = s.avg_ms ? (s.avg_ms / 1000).toFixed(1) : null;
  return (
    <p className="tally" aria-live="polite">
      So far <strong>{s.replies.toLocaleString()}</strong> {s.replies === 1 ? "reply" : "replies"} written
      {s.by_text ? (
        <>
          , <strong>{s.by_text}</strong> by text
        </>
      ) : null}
      {secs ? (
        <>
          , in <strong>{secs}s</strong> on average
        </>
      ) : null}
      {s.flagged ? (
        <>
          , and <strong>{s.flagged}</strong> {s.flagged === 1 ? "scam" : "scams"} caught
        </>
      ) : null}
      .
    </p>
  );
}

// The last five exchanges, redacted when stored, drifting past slowly.
export function LiveLine() {
  const d = usePoll<{ turns: Turn[] }>("/api/turns", 8000);
  const turns = d?.turns ?? null;

  if (turns === null) return <p className="live-empty">Loading the latest exchanges.</p>;
  if (turns.length === 0) return <p className="live-empty">Quiet right now. Send the first job post and it lands here.</p>;

  const loop = turns.length >= 3 ? [...turns, ...turns] : turns;
  return (
    <div className={`rail${turns.length >= 3 ? " moving" : ""}`}>
      <ul className="rail-track">
        {loop.map((t, i) => (
          <li key={`${t.at}-${i}`} className="card" aria-hidden={i >= turns.length ? true : undefined}>
            <p className="card-when">
              <span className={`chan ${t.channel}`}>{t.channel === "linq" ? "By text" : "On the web"}</span> {ago(t.at)}
            </p>
            <p className="card-in">{t.user}</p>
            {t.flag ? <p className="card-flag">Flagged: {t.flag}</p> : null}
            <p className="card-out">
              <span>
                <Blanks text={t.reply} />
              </span>
            </p>
            <p className="card-meta">
              {t.model}, {(t.latency_ms / 1000).toFixed(1)}s
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
