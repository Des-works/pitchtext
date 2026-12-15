# PitchText

PitchText is a phone number that writes freelance proposals. You text it a job post from Upwork, Fiverr or anywhere else, and a proposal you can paste straight into the platform comes back in iMessage. Text it a message from a client and you get your reply instead. If the draft isn't right, reply "shorter", "more formal" or "add my rate $40/hr" and it rewrites it.

It was built for Merry Shipmas 2026 on the Linq challenge (an AI agent with a real phone number).

## How to use it

1. Text START to the number on the project page.
2. Send one message that starts with "Me:", for example "Me: Django and Next.js developer, 5 years, $35/hr". PitchText saves it and uses it in every proposal, so the drafts sound like you and never invent experience you don't have.
3. Paste a job post or a client message. Reply with what to change if you want another version.

You can also try it without a phone in the chat window on the project page.

## How it works

A text to the Linq number arrives at `POST /api/linq/webhook`. The app checks Linq's signature, answers Linq straight away, and then does the work in the background: it loads that person's recent messages and saved profile, asks the model for a draft, and sends the draft back to the same chat through the Linq API.

The draft is written through any OpenAI-compatible provider. The live app runs on Google's Gemini free tier: `gemini-4-hydrogen` first, then `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` as backups when a model errors or runs out of daily quota. Set it with `MODEL_API_BASE`, `MODEL_API_KEY`, `MODEL_NAME` and `MODEL_FALLBACKS`. Pointing it at OpenRouter with `anthropic/claude-haiku-5.5` works too. Before writing, every message gets a scam check (Telegram moves, upfront fees, off-platform payment, overpayment tricks) and any red flag is sent first. Every reply records which model answered and how long it took, and the page shows both under each message.

State is kept in Redis (Upstash through Vercel): recent history and the saved profile per person, the last 50 redacted exchanges for the live feed, running totals, and a marker per webhook event so repeated deliveries are handled once.

Spending is capped: 5 texts a minute and 40 a day per phone number, 3 a minute and 30 a day per browser, and 1,500 model calls a day overall. All of these can be changed with the `LIMIT_*` variables.

## Privacy

Phone numbers never leave the server and are never stored. Each sender is identified by an HMAC-SHA256 hash of their handle, keyed with `PERSON_HASH_SECRET`. Anything shown publicly has emails, phone numbers, links, @handles and names removed first.

## Public endpoints

| Endpoint | What it does |
|---|---|
| `GET /` | Project page with the START button, the browser tester and the live feed |
| `GET /api/health` | Returns 200 with basic status |
| `GET /api/turns` | The last five exchanges, redacted |
| `POST /api/brain` | The same writer as the phone number. Send `{"message": "..."}`, optionally with `history`; returns the reply, model and latency |
| `POST /api/linq/webhook` | Linq inbound messages (signed) |

## Running it

You need Node 20 or newer.

```
npm install
cp .env.example .env.local   # fill in the values
npm run dev
npm test
```

To deploy, put it on Vercel, link an Upstash Redis database, set the environment variables from `.env.example`, then register the webhook once:

```
APP_URL=https://your-app.vercel.app LINQ_API_KEY=... LINQ_NUMBER=+1... npm run register-webhook
```

The script prints the webhook signing secret. Save it as `LINQ_WEBHOOK_SECRET` and redeploy.

## Licence

MIT.
