/*
 * Step 1 of answering: read a question into a frame.
 *   subject   { type: 'goal' | 'class' | 'fund' | 'portfolio', i, ... }  what it is about
 *   ask       'status' | 'gain' | 'share' | ...                           what the person wants to know
 *   scenario  { type: 'skip' | 'fall' | 'addMonthly' | ..., ...params }   an optional "what if"
 * Cues come from lexicon.js and entities come from the portfolio itself, so a new fund or goal is
 * recognised automatically. Short follow-ups inherit whatever they leave out from the previous frame.
 */
function entitiesIn(s) {
  const goals = LEXICON.goals.filter(([re]) => re.test(s)).map(([, i]) => i);
  const classes = LEXICON.classes.filter(([re]) => re.test(s)).map(([, i]) => i);
  const funds = [];
  HD.forEach((c, ci) =>
    c.forEach((h) => {
      const full = h[0].toLowerCase(),
        words = full.split(' ');
      const names = [full, full.replace(/ (index )?fund$| etf$/, ''), words.slice(0, 2).join(' ')].filter(
        (n) => n.length > 5,
      );
      if (names.some((n) => s.includes(n))) funds.push({ ci, name: h[0] });
    }),
  );
  return { goals, classes, funds };
}

function scoreAsk(s) {
  const scores = {};
  for (const [ask, cues] of Object.entries(LEXICON.asks)) {
    const total = cues.reduce((sum, [re, weight]) => sum + (re.test(s) ? weight : 0), 0);
    if (total) scores[ask] = total;
  }
  let best = null;
  for (const ask of LEXICON.askPriority) if (scores[ask] && (!best || scores[ask] > scores[best])) best = ask;
  return { best, scores };
}

// "next month" = when the money moves; "next to next month" / "in 3 months" = when the goal must be funded.
function timingOf(s) {
  let horizon = 0;
  const s2 = s.replace(/next to next month|month after next|in (two|2) months/, () => ((horizon = 2), '@@'));
  const m = /in (\d+) months/.exec(s2);
  if (m) horizon = +m[1];
  return { ahead: /next month/.test(s2) ? 1 : 0, horizon };
}

function detectScenario(s, nums, ents) {
  const L = LEXICON.scenarios,
    { A, Y, months, pct } = nums;
  const amount = A.find((x) => x >= 500 && x <= 5e7);
  // "invest / withdraw ₹X a month for N years" about the whole portfolio.
  const monthlyAmount = A.find((x) => x >= 500 && x <= 5e5);
  if (
    monthlyAmount &&
    Y > 0 &&
    Y <= 50 &&
    L.monthly.test(s) &&
    !ents.goals.length &&
    /(invest|put|add|save|sip|withdraw|take out|remove|spend|draw|pull)\s*(about |around )?(₹|rs\.?\s?)?\d/.test(s)
  )
    return {
      type: 'cashflow',
      amount: monthlyAmount,
      years: Y,
      sign: /withdraw|take out|remove|spend|draw|pull/.test(s) ? -1 : 1,
    };
  if (L.withdraw.test(s)) return Object.assign({ type: 'withdraw', amount: A[0] }, timingOf(s));
  if (L.fall.test(s) && L.fallContext.test(s)) return { type: 'fall', pct: pct || 10 };
  if (L.skip.test(s) && (months || !A.length || /invest|sip|contribut/.test(s)))
    return { type: 'skip', months: months || 1, amount: amount };
  if (
    A.length &&
    Y > 0 &&
    Y <= 40 &&
    (L.plan.test(s) || s.split(/\s+/).length <= 9) &&
    !/invest|put|add|deposit/.test(s)
  )
    return { type: 'plan', amount: Math.max(...A), years: Y };
  if (!Y && A.some((x) => x > ST.cur * 1.05) && L.portfolioTarget.test(s))
    return { type: 'portfolioTarget', amount: A.find((x) => x > ST.cur * 1.05) };
  if (amount && L.monthly.test(s) && L.addMore.test(s)) return { type: 'addMonthly', amount };
  if (amount && L.lump.test(s)) return { type: 'lump', amount };
  if (!(ents.goals.length && /\bgoals?\b/.test(s)) && L.plan.test(s) && /corpus|education|tuition|college|wedding|down ?payment|save (up )?for/.test(s))
    return { type: 'plan', amount: A.length ? Math.max(...A) : 0, years: Y };
  return null;
}

function pickSubject(ents) {
  if (ents.funds.length)
    return { type: 'fund', ci: ents.funds[0].ci, name: ents.funds[0].name, all: ents.funds };
  if (ents.goals.length) return { type: 'goal', i: ents.goals[0], all: ents.goals };
  if (ents.classes.length) return { type: 'class', i: ents.classes[0], all: ents.classes };
  return null;
}

// Put a new number into the slot the previous scenario was waiting on.
function mergeScenario(prev, nums) {
  const next = Object.assign({}, prev),
    { A, Y, months, pct } = nums,
    amount = A.find((x) => x >= 500);
  if (prev.type == 'skip') {
    if (months) next.months = months;
    else if (amount) next.amount = amount;
  } else if (prev.type == 'fall') {
    if (pct) next.pct = pct;
  } else if (prev.type == 'plan' || prev.type == 'cashflow') {
    if (amount) next.amount = amount;
    if (Y) next.years = Y;
  } else if (amount) next.amount = amount;
  return next;
}

function understand(q, prev) {
  const s = q.toLowerCase(),
    A = amts(q),
    Y = yrsOf(q);
  const ageM =
    /(?:\bi am|\bi'm|\bage[d]?|\bturning)\s*(\d{2})\b/.exec(s) || /\b(\d{2})\s*(?:years? old|yrs? old|y\/o)/.exec(s);
  const nums = {
    age: ageM ? +ageM[1] : 0,
    A,
    Y: ageM && /old|y\/o/.test(ageM[0]) ? 0 : Y,
    months: +((/(\d+)\s?months?/.exec(s) || [])[1] || 0),
    pct: +((/(\d+(?:\.\d+)?)\s?%/.exec(s) || [])[1] || 0),
  };
  const ents = entitiesIn(s);
  let scenario = detectScenario(s, nums, ents),
    subject = pickSubject(ents);
  const { best, scores } = scoreAsk(s);
  let ask = best;
  if (!ask && prev && prev.ask == 'allocation' && /^\D*\d{2}\D*$/.test(s) && s.split(/\s+/).length <= 6) {
    ask = 'allocation';
    nums.age = nums.age || +(/(\d{2})/.exec(s)[1]);
  }
  if (ask == 'compare' && !(subject && subject.all && subject.all.length > 1))
    ask = LEXICON.askPriority.find((a) => a != 'compare' && scores[a]) || null;
  const strongRank =
    /biggest|largest|top\b|best|worst|smallest|least|most|highest|lowest|closest|furthest/.test(s);
  if (ask == 'rank' && subject && !strongRank && !(subject.all && subject.all.length > 1))
    ask = scores.status ? 'status' : null;
  const words = s.trim().split(/\s+/).length,
    hasNumber = A.length || nums.months || nums.pct || Y;
  const followUp =
    !!prev &&
    words <= 8 &&
    (LEXICON.followUpStarts.test(s) ||
      (!ask && !scenario && (hasNumber || subject)) ||
      (!subject && /\b(it|that|this|there|same|them)\b/.test(s)));
  let inherited = false;
  if (followUp) {
    if (!subject && prev.subject) {
      subject = prev.subject;
      inherited = true;
    }
    if (!scenario && prev.scenario && (hasNumber || subject !== prev.subject)) {
      scenario = mergeScenario(prev.scenario, nums);
      inherited = true;
    } else if (scenario && prev.scenario && scenario.type == prev.scenario.type)
      scenario = Object.assign({}, prev.scenario, scenario);
    if (!ask && !scenario && prev.ask) {
      ask = prev.ask == 'rank' && subject !== prev.subject ? 'status' : prev.ask;
      inherited = true;
    }
  } else if (scenario && prev && prev.scenario && scenario.type == 'plan' && prev.scenario.type == 'plan') {
    scenario = Object.assign({}, prev.scenario, scenario);
  }
  if (
    scenario &&
    scenario.type == 'plan' &&
    !subject &&
    prev &&
    prev.subject &&
    prev.subject.type == 'goal'
  ) {
    subject = prev.subject;
    inherited = true;
  }
  const age = nums.age || (ask == 'allocation' && prev && prev.age) || 0;
  return { q, s, ask, scores, subject, scenario, ents, nums, inherited, age };
}
