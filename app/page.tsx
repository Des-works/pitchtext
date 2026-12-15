import Script from "next/script";
import QRCode from "qrcode";
import { DEFAULT_MODEL } from "../lib/brain";
import DemoPhone from "./ui/DemoPhone";
import { LiveLine, Tally } from "./ui/Live";
import Tester from "./ui/Tester";

export const dynamic = "force-dynamic";

// "?&body=" opens a prefilled text on both iPhone and Android.
const smsLink = (n: string) => `sms:${n}?&body=START`;

function pretty(n: string) {
  const d = n.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) return `+1 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
  return n;
}

export default async function Home() {
  const number = process.env.LINQ_NUMBER || "";
  const model = process.env.MODEL_NAME || DEFAULT_MODEL;
  const repo = process.env.GITHUB_URL || "";
  const counter = process.env.MS_COUNTER_SRC || "";
  const qr = number
    ? await QRCode.toString(smsLink(number), { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0e1a33", light: "#ffffff" } })
    : "";

  return (
    <>
      <header className="night">
        <div className="wrap topbar">
          <span className="wordmark">PitchText</span>
          {number ? (
            <a className="nav-num" href={smsLink(number)}>
              {pretty(number)}
            </a>
          ) : null}
        </div>

        <div className="wrap hero">
          <div className="pitch">
            <h1>
              <span className="h-sent">Text it the job.</span>
              <span className="h-got">Get back the proposal.</span>
            </h1>
            <p className="lede">
              Paste a job from Upwork, Fiverr or anywhere into a text. A proposal you can send comes back in seconds,
              checked for scams first. Paste a client&apos;s message and you get your reply.
            </p>

            {number ? (
              <>
                <div className="cta">
                  <a className="btn-primary" href={smsLink(number)}>
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                      <path
                        d="M12 3.5c-5 0-9 3.3-9 7.4 0 2.3 1.3 4.4 3.3 5.8-.2 1.3-.8 2.5-1.8 3.4 1.9-.1 3.6-.8 4.9-1.9.8.2 1.7.3 2.6.3 5 0 9-3.3 9-7.5S17 3.5 12 3.5Z"
                        fill="currentColor"
                      />
                    </svg>
                    Start in Messages
                  </a>
                  <a className="btn-link" href="#try">
                    Try it in your browser
                  </a>
                </div>
                <div className="qr">
                  <span className="qr-code" dangerouslySetInnerHTML={{ __html: qr }} aria-hidden="true" />
                  <span className="qr-note">
                    On a laptop? Scan with your phone&apos;s camera to open Messages with START ready to send.
                  </span>
                </div>
              </>
            ) : (
              <p className="start-off">The number goes live shortly. Try it below.</p>
            )}
            <Tally />
          </div>

          <DemoPhone />
        </div>
      </header>

      <main>
        <section className="wrap live" aria-labelledby="live-title">
          <div className="sec-head">
            <h2 id="live-title">Live from the line</h2>
            <p>
              The last five exchanges, by text and on this page. Names, numbers, emails and links are removed before
              anything is stored.
            </p>
          </div>
          <LiveLine />
        </section>

        <section className="wrap try" id="try" aria-labelledby="try-title">
          <div className="sec-head">
            <h2 id="try-title">Try it on a real job</h2>
            <p>Same writer as the phone number. Paste a post, tap a sample, then make it shorter or more formal.</p>
          </div>
          <Tester />
        </section>

        <section className="wrap steps" aria-labelledby="steps-title">
          <h2 id="steps-title">How it works by text</h2>
          <ol className="step-list">
            <li>
              <p className="step-say">You send</p>
              <p className="b-mini me">START</p>
              <p className="step-note">You get a short welcome and the three things it can do.</p>
            </li>
            <li>
              <p className="step-say">You send, once</p>
              <p className="b-mini me">Me: Next.js developer, 5 years, $35/hr</p>
              <p className="step-note">Every proposal after this uses your real skills and rate. Nothing is invented.</p>
            </li>
            <li>
              <p className="step-say">You paste</p>
              <p className="b-mini me">Any job post or client message</p>
              <p className="step-note">Scam check first, then a proposal or reply you can paste straight back.</p>
            </li>
            <li>
              <p className="step-say">You adjust</p>
              <p className="b-mini me">shorter</p>
              <p className="step-note">Or &ldquo;more formal&rdquo;, or &ldquo;add my rate&rdquo;. It rewrites the last draft.</p>
            </li>
          </ol>
        </section>

        <section className="wrap catches" aria-labelledby="catch-title">
          <h2 id="catch-title">Why the scam check</h2>
          <p className="catch-lede">
            A lot of freelancers here learn these the expensive way. PitchText reads every post for them before it
            writes a word.
          </p>
          <ul className="catch-list">
            <li>Moving you to Telegram, WhatsApp or email before there&apos;s a contract</li>
            <li>Paying, or being paid, outside the platform</li>
            <li>A registration, training or equipment fee to get the work</li>
            <li>Cheque or crypto overpayments that ask for change back</li>
            <li>Big unpaid &ldquo;test tasks&rdquo;, or a rate far too good for the work</li>
          </ul>
        </section>
      </main>

      <footer className="wrap foot">
        <p>
          Proposals are written by <code>{model}</code>, with lighter models as backup. Every reply shows which model wrote it and how long it took. Phone
          numbers never leave the server; we keep a one-way hash.
        </p>
        <p>
          Built for Merry Shipmas 2026, Linq challenge.
          {repo ? (
            <>
              {" "}
              <a href={repo}>Source on GitHub</a>.
            </>
          ) : null}
        </p>
      </footer>

      {counter ? <Script src={counter} strategy="afterInteractive" /> : null}
    </>
  );
}
