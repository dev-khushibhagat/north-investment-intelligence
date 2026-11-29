# How the engine answers any question

No AI, and no list of questions to match. Every question goes through the same three steps.

```
question ─▶ understand.js ─▶ frame ─▶ compose.js ─▶ short answer
              (lexicon.js)      │        (world.js: the portfolio + what-ifs)
                                └─ remembers the last frame for follow-ups
```

## 1. Read the question into a frame

A frame is `{ subject, ask, scenario }`.

| Part | Meaning | Examples |
| --- | --- | --- |
| **subject** | What it is about. Found automatically from the portfolio: goals, asset classes and every fund name. | Home, Gold, Flexi Cap Fund, the whole portfolio |
| **ask** | What the person wants to know. Scored from cues in `lexicon.js`; the highest score wins. | status, gain, share, finish, needed, why, rank, compare, advice |
| **scenario** | An optional "what if". Detected in `understand.js` and given parameters. | skip 3 months, add ₹5,000 a month, market falls 20%, withdraw ₹50,000, ₹30L in 5 years, put ₹50,000 in Gold |

"How much have I made from gold?" is subject = Gold, ask = gain. "What if the market drops 15%, what happens to my Home goal?" is subject = Home, scenario = fall 15%.

**Follow-ups.** A short message ("what about 7 years", "and for Travel?", "30L") inherits whatever it leaves out from the previous frame: the subject, the ask and the scenario type. A new number fills the slot the scenario was waiting on. If a slot is still missing, the product asks for it.

## 2. Compute from the portfolio

`world.js` builds `snapshotWorld()` from the live data, so answers reflect anything the participant told the product. A scenario is a function in `SCENARIO_EFFECTS` that returns a changed copy of the world, and the answer compares before and after.

## 3. Render a short answer

`compose.js` has one renderer per kind of answer. Every renderer returns the same shape: `a` (one sentence), `fact` (the consequence), `nx` (what next), plus detail rows and a small visual. The generic renderers work for any goal, class or fund, so a new fund or goal added to `portfolioData.js` needs no new code.

If nothing fits, the product says so, shows suggestions, and logs a `Custom Question Unanswered` event with the frame (what it understood, and the scores) so you can see which cue was missing.

## Extending it

| You want to... | Change |
| --- | --- |
| Understand a new way of phrasing | Add a cue in `lexicon.js` |
| Recognise a new subject word (a new goal, a new nickname) | Add a row to `LEXICON.goals` or `LEXICON.classes` |
| Answer a new "why" | Add a written answer in `answers.js` and a row in `LEXICON.explainers` |
| Support a new "what if" | Add a detector in `understand.js`, an effect in `world.js`, a renderer in `compose.js` |
| Add a new kind of ask | Add its cues and priority in `lexicon.js`, then route it in `answerAsk()` in `questionEngine.js` |
| Check nothing broke | Add the question to `scripts/engine-test.js` and run `npm test` |

## Limits

- It understands phrasing through cues, not meaning. A question with none of the cues falls through to "I can't answer that yet".
- It only knows what is in `portfolioData.js`. Benchmarks, tax and anything about a real portfolio need data that is not there.
- The 8% growth and 6% inflation figures are assumptions and are labelled as such in the answers.

## Future "what if" questions (withdraw, invest, mix)

These answer consequences, not arithmetic:

- `goalWithdrawAnswer`: "how much can I take out of Travel next month and still make the date?" Reports the spare amount, then the cost of any amount as extra monthly saving or a later date. `next month` sets when the money moves; `next to next month` / `in N months` sets when the goal must be funded (`timingOf` in understand.js). Retirement shows the growth lost over the remaining years.
- `allocationAnswer`: "what mix for my age?" Uses the rule of thumb shares = 100−age to 120−age %, gold 5–15%, rest debt and cash, shown beside the live mix. Asks for the age if missing; a bare number next turn is taken as the age.
- `cashflowAnswer`: "invest / withdraw ₹X a month for N years" compared with carrying on at today's ₹45,000, at the assumed 8% growth.
- `freeMoneyAnswer`: "how much can I withdraw without hurting goals" = portfolio minus money earmarked for goals.

Cues live in lexicon.js (`allocation`, `capacity` asks; `withdraw` scenario). None of these give buy/sell advice.
