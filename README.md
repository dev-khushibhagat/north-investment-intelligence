# North: Investment Intelligence

**Live prototype:** https://capable-douhua-b1c18a.netlify.app

A user-research prototype that tests a new way to understand an investment portfolio: instead of reading charts and tables, you ask questions and the dashboard answers them, with evidence, in place.

> **This is a user research prototype.** It uses **fictional investment data**. It is **not intended to provide financial advice**, never recommends buying or selling anything, and connects to no brokerage or bank.

## Versions

Each version was put in front of testers or built from their feedback. The git history keeps the real file from each step. Tags mark the tested versions.

| Tag | What it was | What changed because of it |
|---|---|---|
| `v1` | Single `index.html`, fixed set of answers, data sent to a Google Sheet | First round of interviews and feedback |
| `v2` | Feedback side panel beside the workspace, more answers and tracking | Email removed from onboarding; answers shortened; follow-up questions remembered |
| `v3` | Modular folders, rule-based understanding (no AI), five-question feedback, future what-if answers | In progress; not yet tested with users |

Between `v2` and `v3` the history has one commit per working step. Commits before the folder restructure are single-file builds of the app.

## Problem Statement

People do not think about their money as tables. They think: *"Am I on track for the house?"*, *"What happened last month?"*, *"Could I find ₹2 lakh if I needed it?"* Portfolio apps answer none of these directly. The user has to read several screens and do the maths themselves.

## Research Hypothesis

If a dashboard lets people ask their own questions and answers each one in four layers (a direct answer, the reasoning, visual proof on the same screen, and what to consider next), then it will feel more natural than charts alone, and people will understand their portfolio better, **without** feeling they are talking to a chatbot.

## Current Scope

- One fictional portfolio (₹18.6L, four goals) and five dashboard cards.
- 20 written answers for the suggested bubbles, plus a rule-based engine (no AI, no per-question code) that reads any typed question into a subject, an ask and an optional what-if, then computes the answer from the live portfolio. See [docs/engine.md](docs/engine.md).
- A research layer: consent and segmentation, event logging to Google Sheets, and an in-session feedback form.
- **Not in scope yet:** real AI answers, real user portfolios, broker or bank linking. See [Future Work](#future-work).

## Features

- **Thought bubbles**: suggested questions on each card. Click one to ask it, or edit it first.
- **Short answers** in a side drawer: one sentence, the fact behind it, a small infographic and what to do next, with the detailed numbers one tap away. The drawer keeps the whole conversation, and follow-ups like "and for Travel?" or "what about 7 years" are understood in context.
- **Hover and click to explore**: hover a slice of "Where My Money Is" to see the exact funds (click to keep it open). Goal cards flip to show the funds behind them. Hovering plants contextual questions.
- **Ask anything** in the bottom bar. Typed questions are matched to computed answers, for example *"What if I add ₹5,000 a month to Home?"* or *"What if the market falls 20%?"*
- **Tell the product what you did** ("I put ₹20,000 into my Home fund"), by typing or by voice (browsers with the Web Speech API). Everything that depends on it updates, with a preview and undo.
- **Docked feedback panel** that autosaves while the participant explores.
- **Researcher view** at `#admin`: metrics, per-participant answers and exports.

## Technology Stack

| Layer | Choice |
| --- | --- |
| Frontend | HTML, CSS, vanilla JavaScript (no framework, no build step) |
| Research analytics | Google Apps Script web app |
| Data store | Google Sheets (plus localStorage in the participant's browser for the `#admin` view) |
| Hosting | Netlify (static) |

## Folder Structure

```
index.html              Markup for all screens
css/styles.css          All styles
js/
  config.js             Endpoint URL, version, research settings, segmentation options
  utils.js              DOM helpers, escaping, rupee formatting
  analytics.js          The only file that talks to Google Sheets (logParticipant, logSessionStart, logEvent, logFeedback, logSessionEnd)
  portfolioData.js      All fictional portfolio data
  answers.js            Every written answer (question, answer, evidence, visual, next step, related)
  lexicon.js            How people phrase questions, as data (cues, subjects, scenarios)
  world.js              A model of the live portfolio and "what if" effects on a copy of it
  understand.js         Reads a question into subject + ask + scenario, using the conversation so far
  compose.js            Templates that render the short answer
  questionEngine.js     Runs the pipeline and logs what it could not place
  session.js            Participant and session state, idle timeout, screen flow
  ui.js                 Cards: stats, allocation donut, goals, journey chart
  drawer.js             The answer drawer and its visuals
  bubbles.js            Thought bubbles
  updates.js            "Tell me what you did", previews, undo, voice
  feedback.js           Feedback panel with autosave
  admin.js              Researcher metrics and exports
  app.js                Start-up
collect/collect.gs      The Google Apps Script that writes to the Sheet
docs/                   Event catalogue, answer format, data model
scripts/check.js        Syntax check for every script
  scripts/engine-test.js  Runs a list of questions and conversations through the engine (npm test)
assets/                 Static assets (empty for now)
```

Scripts are plain `<script>` tags loaded in dependency order (see the bottom of `index.html`), so the project opens straight from the file system with no tooling.

## How To Run Locally

Either open `index.html` in a browser, or serve the folder:

```bash
git clone <your-repo-url>
cd <repo>
npm start          # serves http://localhost:8080 (needs Node.js)
# or: python3 -m http.server 8080
```

Optional: `npm install` then `npm run format` (Prettier), `npm run check` (syntax check) and `npm test` (question engine tests).

Data always saves to the browser's localStorage. It only reaches Google Sheets if `CONFIG.analytics.endpoint` in `js/config.js` points at your own Apps Script (see below). The endpoint committed in this repo belongs to the original research Sheet. **Replace it with your own before collecting data.**

## How To Deploy

### Google Sheet for research data
1. Create a Google Sheet. Open **Extensions → Apps Script** and paste in `collect/collect.gs`.
2. **Deploy → New deployment → Web app**. Execute as *Me*, access *Anyone*. Copy the web-app URL (ending in `/exec`).
3. Paste that URL into `CONFIG.analytics.endpoint` in `js/config.js`.
4. Each collection (participants, sessions, events, feedback) gets its own tab automatically.

### Netlify
1. Push the repo to GitHub (steps in [docs/github.md](docs/github.md)).
2. In Netlify choose **Add new site → Import an existing project**, pick the repo. Leave the build command empty and set the publish directory to `.` (already set in `netlify.toml`).
3. Deploy. Every push to `main` redeploys.

Or drag the whole folder onto Netlify's **Deploys** page (manual deploy).

## Research Data Being Collected

Participants see the purpose on the first screen. Four collections are written, all documented in [docs/data-model.md](docs/data-model.md):

- **participants**: name, phone number, the segmentation answer, timestamp
- **sessions**: start, end, duration, completed, last screen, prototype version
- **events**: every interaction (bubble clicks and edits, questions typed, drawer opens, time reading each answer, hover and pin, updates, voice use, tab hidden or returned). Catalogue in [docs/events.md](docs/events.md).
- **feedback**: the five end-of-session questions (use cases, trust and why, question still wanted, needs before use, likelihood to use and why), number of questions asked, autosaved

Only the participant's own typed questions are stored, never any real portfolio data, because there is none.

## Known Limitations

- Answers are written or computed, not generated. Questions outside what the engine understands get a "can't answer that yet" reply and are logged as unanswered, which is useful research data.
- Written answers keep quoting the original numbers after a participant updates the portfolio. The computed answers (goal status, what-ifs, market falls, fund lookups) use the live numbers.
- Withdrawals cannot be logged yet.
- Participant data in the Sheet includes names and phone numbers, so keep the Sheet private. The Apps Script endpoint accepts posts from anyone who has the URL.
- Desktop-first. Small screens are kept from breaking but are not designed for.
- The microphone needs a browser with the Web Speech API (Chrome, Edge, Safari).
- The `#admin` view only reads the browser it is opened in. Use the Google Sheet for the full dataset.

## Future Work

- Real AI answers grounded in the participant's own portfolio, behind a small server function that holds the API key.
- Let people enter their own portfolio, then link broker, bank or SMS data.
- A fund-level performance page against benchmarks, and simple forecasting.
- Add and edit goals.
- Move the research layer to a proper backend (for example Firestore) once the sample grows.
