import Script from "next/script";
import { DEFAULT_MODEL } from "../lib/brain";
import Feed from "./ui/Feed";
import Thread from "./ui/Thread";

export const dynamic = "force-dynamic";

function smsLink(number: string) {
  // "?&body=" opens a prefilled text on both iPhone and Android.
  return `sms:${number}?&body=START`;
}

export default function Home() {
  const number = process.env.LINQ_NUMBER || "";
  const model = process.env.MODEL_NAME || DEFAULT_MODEL;
  const repo = process.env.GITHUB_URL || "";
  const counter = process.env.MS_COUNTER_SRC || "";

  return (
    <main>
      <section className="hero">
        <div className="pitch">
          <p className="brand">PitchText</p>
          <h1>Text it the job post. Get back the proposal.</h1>
          <p className="lede">
            Paste a job from Upwork, Fiverr or anywhere into a text. A proposal you can send comes back in
            under a minute. Paste a client&apos;s message instead and you get your reply.
          </p>

          {number ? (
            <a className="start" href={smsLink(number)}>
              Text START to {number}
            </a>
          ) : (
            <p className="start start-off">The number goes live shortly. Try it in the phone on this page.</p>
          )}

          <ol className="how">
            <li>Text START to get going.</li>
            <li>Send &ldquo;Me: your skills and rate&rdquo; once, so every proposal sounds like you.</li>
            <li>Paste a job post or a client message. Reply &ldquo;shorter&rdquo; or &ldquo;more formal&rdquo; to adjust it.</li>
          </ol>
        </div>

        <Thread />
      </section>

      <section className="feed-wrap" aria-labelledby="feed-title">
        <h2 id="feed-title">What people are sending right now</h2>
        <p className="feed-note">The last five exchanges, live. Names, numbers, emails and links are removed.</p>
        <Feed />
      </section>

      <footer>
        <p>
          Proposals are written by the open model <code>{model}</code>. Each reply shows which model wrote it and how
          long it took.
        </p>
        <p>
          Built for Merry Shipmas 2026, Linq challenge.
          {repo ? (
            <>
              {" "}
              <a href={repo}>Source code on GitHub</a>.
            </>
          ) : null}{" "}
          Phone numbers stay on our server; we only keep a one-way hash.
        </p>
      </footer>

      {counter ? <Script src={counter} strategy="afterInteractive" /> : null}
    </main>
  );
}
