# North: question-led investment intelligence

North is a mobile-first web app that answers the questions people really have about their investments, on their own numbers, and then changes the plan with an undo. Built for the HelloPM Buildathon 2026.

> **Not financial advice.** The sample portfolio is made up. Tax figures are estimates from FY 2026-27 rules with stated assumptions. North never tells you to buy or sell a particular thing and connects to no broker or bank.

## The problem

Rohan, 25, invests every month in mutual funds, US index funds, REITs and gold. His apps show portfolio value, returns and charts. He still asks: *Can I afford my goals? Am I investing enough? What should I change?* Today that means apps, numbers, then Excel, with the meaning missing.

## What North does

1. **Ask in plain words**, by typing or by voice: "I need 1.5 lakh for a family wedding in 3 months. Where can it come from?"
2. **Get a plan on your own holdings.** Fund by fund: what to sell, the gain, estimated tax and exit load, what each goal loses, and three ways to make a goal up (save more a month, finish later, or a bit of both).
3. **Apply it, with a trail.** The portfolio updates, a toast offers Undo, to-dos appear ("Raise Home SIP", "Sell these units in your broker app"), and Recent updates logs every change.

### Why not just ChatGPT

| | ChatGPT | North |
|---|---|---|
| Output | An explanation | A fund-level plan with tax, and a changed portfolio |
| Safety | You copy numbers in by hand | Undo, to-dos, a change log |
| Privacy | Your portfolio goes to a server | Stays on your device |

North is **rule-based, not a language model**, so every number comes from your data, never a guess.

## Features

- **Home:** value, invested, monthly investing, XIRR, to-dos, goals, what needs attention, recent updates.
- **Ask bar:** understands many phrasings (asset allocation, withdraw or need money, extra money or bonus, what-ifs), negation ("not from Travel"), deadline changes ("extend home goal to March 2033") and plain statements of what you did ("added 10k to my debt fund").
- **Withdrawal planner:** amount box, holdings-level plan, goal consequences, tax estimate, apply and undo.
- **Rebalancing from your monthly SIP:** what to pause, how much where, for how many months, recorded as to-dos.
- **Review tab:** rupees gained first, XIRR, comparison with Nifty 50, best and worst holdings, whether you stuck to your plan, and a forecast with returns and inflation.
- **Your own portfolio:** import a Groww order history or holdings file, or add transactions by hand. Prices show when they were last updated.
- **On-device and private:** everything is stored in your browser. Your own data sits behind a passcode (PBKDF2 key, AES-GCM encryption). The sample portfolio needs no login.

## Try it

- Live demo: https://capable-douhua-b1c18a.netlify.app
- Open the sample portfolio and ask: *"I need 1.5 lakh for a family wedding in 3 months."*
- The microphone needs an https page in Chrome, Edge or Safari. It does not work when `index.html` is opened from a file or inside an in-app browser such as WhatsApp.

## Versions

| Tag | What it was | What changed because of it |
|---|---|---|
| v1 | Single `index.html`, fixed set of answers, data sent to a Google Sheet | First round of interviews and feedback |
| v2 | Feedback panel beside the workspace, more answers and tracking | Email removed from onboarding; answers shortened; follow-ups remembered |
| v3 | Modular folders, rule-based understanding (no AI), five-question feedback, what-if answers | Moved from a research prototype toward a product |
| v4 | North: own portfolio with passcode vault, ledger and XIRR, Review tab, goal and withdrawal planner with tax, rebalancing from monthly SIP, voice, undo and change log | Built from testing on real phones and a laptop (see below) |

### What testing changed in v4

- An ETF showed ₹41.06L and +29,126%: price matching fixed for amount-only holdings.
- Mic blocked and the keyboard hiding the ask bar: clear permission prompts, keyboard-aware bar, working Back button.
- "Extend deadline to Mar 2033" was read as ₹2,033: deadlines are read before amounts.
- Asking to withdraw ₹75k took ₹1.6L: exact per-goal take-out, totals now agree.
- "Don't take from Travel" did the opposite: negation is understood.
- The Undo toast vanished too soon: it stays until OK or Undo, and Undo is also in Recent updates.

## Technology

Plain HTML, CSS and vanilla JavaScript. No framework and no build step. Hosted on Netlify as static files. Optional research analytics go through a Google Apps Script web app to a Google Sheet.

## Folder structure

```
index.html              Markup for all screens
css/styles.css          All styles
js/
  config.js             Endpoint URL, version, research settings
  ledger.js             Transactions as the single source of truth, XIRR, SIP inference
  portfolio.js          Holdings, goals, editing goals, withdrawing money, rebalancing
  vault.js              Passcode vault (PBKDF2 + AES-GCM)
  xlsx.js, txparse.js   File import and parsing what you type
  bench.js              Prices and Nifty 50 comparison
  insights.js           Mix against target, to-dos, attention items
  review.js             Review tab and forecast
  wdplan.js             Holdings-level withdrawal plan with tax
  answers2.js           Question patterns, forecast, concentration, idle money, market moves
  questionEngine.js, understand.js, lexicon.js, world.js, compose.js   Rule-based question engine
  updates.js            Ask bar, mic, "tell me what you did", undo, goal take-out calculator
  drawer.js, ui.js, nav.js, panels.js, bubbles.js   Interface
  session.js, feedback.js, analytics.js, admin.js, app.js   Research layer and start-up
collect/collect.gs      Google Apps Script that writes to the Sheet
docs/                   Event catalogue, answer format, data model, engine notes
scripts/                Syntax check and tests (npm test)
```

## Run locally

```
git clone https://github.com/dev-khushibhagat/north-investment-intelligence.git
cd north-investment-intelligence
python3 -m http.server 8080     # then open http://localhost:8080
```

`npm run check` runs a syntax check and `npm test` runs all test suites. Opening `index.html` directly works, except for the microphone.

## Deploy

Drag `index.html`, or the whole folder, onto Netlify's Deploys page. Every push to `main` can also redeploy.

Data always saves in the browser. It reaches Google Sheets only if `CONFIG.analytics.endpoint` in `js/config.js` points at your own Apps Script (steps in `collect/collect.gs`). The endpoint committed here belongs to the original research Sheet; replace it before collecting your own data.

## Known limitations

- Rule-based: questions outside what the engine understands get a "can't answer that yet" reply.
- Tax is an estimate. It assumes your ₹1.25 lakh yearly exemption is unused, ignores surcharge, and assumes an exit load of about 1% on equity funds within a year. Check your own fund and a tax adviser.
- When you enter an amount without units, North estimates units at the latest price.
- Live price and Nifty data come from a public mutual fund API and need an internet connection.
- The Groww parser was built from sample files; a real export may need small adjustments.
- Forget your passcode and your data cannot be recovered. Nothing is stored anywhere else.
- The microphone depends on the browser's speech service and an https page.
- Moves and buys happen in your broker app. North records them and reminds you, but does not place orders.

## Future work

- Push reminders for SIP dates and goal drift.
- Encrypted backup and sync across devices.
- Real AI explanations on top of the rule-based numbers, kept behind a small server function.
- A share button for the sample portfolio.
