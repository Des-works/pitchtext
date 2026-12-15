"use client";

import { useEffect, useRef, useState } from "react";

// A scripted replay of real PitchText behaviour, so a visitor sees the whole loop in a few seconds.
type Line =
  | { from: "me"; text: string }
  | { from: "them"; text: string; meta?: string }
  | { from: "flag"; text: string };

const SCRIPT: Line[][] = [
  [
    {
      from: "me",
      text: "Upwork job: Need a Next.js dev to fix our slow Shopify headless checkout. Pages take 6s to load. $300, this week.",
    },
    {
      from: "them",
      text: "Your checkout taking 6 seconds is costing you sales right when buyers are ready to pay. Here's how I'd fix it this week: profile the checkout to find what blocks the first paint, cut and defer the heavy scripts, then cache cart and product calls at the edge. I've done speed work like this on [your similar project]. Quick question: is it slow on mobile, desktop or both? I can start today.",
      meta: "Gemini 4 Hydrogen, 1.3s",
    },
  ],
  [
    {
      from: "me",
      text: "Hi dear, I saw your profile. Text me on Telegram to start. There is a $25 onboarding fee for the task portal.",
    },
    { from: "flag", text: "Heads up: they want a $25 fee and to move you to Telegram. That's a common scam." },
    { from: "them", text: "Thanks for reaching out, but I only take work and payment through Upwork.", meta: "Gemini 4 Hydrogen, 0.9s" },
  ],
  [
    { from: "me", text: "Client says: can you do it for $150 instead?" },
    {
      from: "them",
      text: "I'd love to help, and I hear you on budget. For $150 I can fix the two slowdowns with the biggest payoff and hand you a short list for the rest. The full job stays at $300. Which works better for you?",
      meta: "Gemini 4 Hydrogen, 1.1s",
    },
  ],
  [
    { from: "me", text: "shorter" },
    {
      from: "them",
      text: "For $150 I'll fix the two biggest slowdowns and list the rest. The full job is $300. Which do you prefer?",
      meta: "Gemini 4 Hydrogen, 0.7s",
    },
  ],
];

type Shown = Line & { id: number; full: string };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function DemoPhone() {
  const [shown, setShown] = useState<Shown[]>([]);
  const [typing, setTyping] = useState(false);
  const [fading, setFading] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [shown, typing]);

  useEffect(() => {
    let alive = true;
    let id = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduce) {
      setShown(SCRIPT[0].concat(SCRIPT[1]).map((l) => ({ ...l, id: id++, full: l.text })));
      return;
    }

    async function play() {
      await wait(500);
      while (alive) {
        for (const scene of SCRIPT) {
          for (const line of scene) {
            if (!alive) return;
            if (line.from === "me") {
              await wait(700);
              setShown((s) => [...s, { ...line, id: id++, full: line.text }]);
              await wait(500);
              continue;
            }
            setTyping(true);
            await wait(line.from === "flag" ? 900 : 1300);
            if (!alive) return;
            setTyping(false);
            const words = line.text.split(" ");
            const myId = id++;
            setShown((s) => [...s, { ...line, id: myId, full: line.text, text: "" }]);
            const step = line.from === "flag" ? 45 : 32;
            for (let i = 1; i <= words.length; i++) {
              if (!alive) return;
              const part = words.slice(0, i).join(" ");
              setShown((s) => s.map((x) => (x.id === myId ? { ...x, text: part } : x)));
              await wait(step);
            }
            await wait(line.from === "flag" ? 700 : 400);
          }
          await wait(1800);
        }
        if (!alive) return;
        setFading(true);
        await wait(600);
        setShown([]);
        setFading(false);
      }
    }
    play();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <figure className="device" aria-label="A replay of a PitchText conversation">
      <div className="screen">
        <div className="status" aria-hidden="true">
          <span>2:14</span>
          <span className="status-icons">
            <i />
            <i />
            <i />
          </span>
        </div>
        <div className="convo-top">
          <span className="avatar" aria-hidden="true">
            P
          </span>
          <span className="convo-name">PitchText</span>
          <span className="convo-sub">iMessage</span>
        </div>
        <div className={`stream${fading ? " fading" : ""}`} ref={scroller}>
          {shown.map((l) =>
            l.from === "flag" ? (
              <div key={l.id} className="flag-card" role="note">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="M12 3 2 21h20L12 3Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                  <path d="M12 10v5M12 18v.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                <span>{l.text}</span>
              </div>
            ) : (
              <div key={l.id} className={`b-row ${l.from}`}>
                <p className="b">{l.text || " "}</p>
                {l.from === "them" && l.meta && l.text === l.full ? <p className="b-meta">{l.meta}</p> : null}
              </div>
            ),
          )}
          {typing ? (
            <div className="b-row them">
              <p className="b dots" aria-label="Writing">
                <span />
                <span />
                <span />
              </p>
            </div>
          ) : null}
        </div>
        <div className="fake-compose" aria-hidden="true">
          <span>Text Message</span>
        </div>
      </div>
      <figcaption className="sr-only">
        A job post goes in and a proposal comes back. A scam message gets flagged. A client asks for a lower price and
        gets a reply. Then &ldquo;shorter&rdquo; trims it.
      </figcaption>
    </figure>
  );
}
