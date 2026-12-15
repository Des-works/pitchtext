"use client";

import { useEffect, useState } from "react";

type Turn = { at: string; channel: "linq" | "web"; user: string; reply: string; model: string; latency_ms: number };

function ago(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export default function Feed() {
  const [turns, setTurns] = useState<Turn[] | null>(null);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const r = await fetch("/api/turns", { cache: "no-store" });
        const d = await r.json();
        if (alive) setTurns(d.turns ?? []);
      } catch {
        if (alive) setTurns((t) => t ?? []);
      }
    }
    load();
    const id = setInterval(load, 8000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (turns === null) return <p className="feed-empty">Loading the latest exchanges.</p>;
  if (turns.length === 0)
    return <p className="feed-empty">Nothing yet. Send the first job post and it shows up here.</p>;

  return (
    <ul className="feed">
      {turns.map((t, i) => (
        <li key={`${t.at}-${i}`}>
          <p className="feed-when">
            {t.channel === "linq" ? "By text" : "On the web"}, {ago(t.at)}
          </p>
          <p className="feed-in">{t.user}</p>
          <p className="feed-out">{t.reply}</p>
          <p className="feed-model">
            {t.model}, {(t.latency_ms / 1000).toFixed(1)}s
          </p>
        </li>
      ))}
    </ul>
  );
}
