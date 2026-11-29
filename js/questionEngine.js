/*
 * The answering pipeline for any question, with no hardcoded question list:
 *   1. understand.js   reads the question into a frame { subject, ask, scenario } using lexicon.js
 *   2. world.js        models the live portfolio and applies "what if" changes
 *   3. compose.js      renders the short answer for that frame
 * Questions that are nearly identical to a written answer in answers.js reuse that wording.
 * Anything the pipeline cannot place is logged with its frame, so the lexicon can be extended from real usage.
 */
const CONVO = { last: null };

// Closest written answer by word overlap. Only used when the match is very close.
function nearestWritten(q) {
  const toks = (t) =>
    new Set(
      t
        .toLowerCase()
        .replace(/[^a-z0-9₹ ]/g, ' ')
        .split(/\s+/)
        .filter((w) => w && !LEXICON.stopwords.includes(w)),
    );
  const mine = toks(q);
  let best = null,
    bestScore = 0;
  for (const [key, a] of Object.entries(ANS)) {
    const theirs = toks(a.q),
      common = [...mine].filter((w) => theirs.has(w)).length,
      score = common / (mine.size + theirs.size - common || 1);
    if (score > bestScore) {
      best = key;
      bestScore = score;
    }
  }
  return bestScore >= 0.6 ? best : null;
}

function answerScenario(q, f) {
  const sc = f.scenario,
    sub = f.subject,
    gi = sub && sub.type == 'goal' ? sub.i : -1;
  switch (sc.type) {
    case 'withdraw':
      if (gi >= 0) return goalWithdrawAnswer(q, gi, sc.amount || 0, sc);
      if (f.ask == 'capacity' && !sc.amount) return freeMoneyAnswer(q);
      return withdrawAnswer(q, sc.amount ? [sc.amount] : []);
    case 'cashflow':
      return cashflowAnswer(q, sc.amount, sc.years, sc.sign);
    case 'fall':
      return gi >= 0 ? goalFallAnswer(q, gi, sc.pct) : marketFallAnswer(q, sc.pct);
    case 'skip':
      if (gi >= 0 && GL[gi][0] != 'Retirement')
        return goalWhatIfAnswer(q, gi, `skip ${sc.months || 1} months`, []);
      return skipContributionAnswer(q, `${sc.months || 1} months`, sc.amount ? [sc.amount] : []);
    case 'addMonthly':
      return goalWhatIfAnswer(q, gi >= 0 ? gi : 2, 'add monthly', [sc.amount]);
    case 'lump':
      if (gi >= 0) return goalLumpAnswer(q, gi, sc.amount);
      if (sub && sub.type == 'class') return classLumpAnswer(q, sub.i, sc.amount);
      return newMoneyAnswer(q, [sc.amount]);
    case 'plan': {
      const gGoal = gi >= 0 ? gi : -1;
      return sc.amount && sc.years
        ? goalPlanAnswer(q, sc.amount, sc.years, gGoal)
        : needMoreAnswer(q, sc.amount ? [sc.amount] : [], sc.years || 0);
    }
    case 'portfolioTarget':
      return portfolioTargetAnswer(q, sc.amount);
  }
  return null;
}

function answerAsk(q, f) {
  const sub = f.subject,
    ask = f.ask;
  if (ask == 'allocation') return allocationAnswer(q, f.age);
  if (ask == 'inflation') return inflationAnswer(q);
  if (ask == 'monthly') return monthlyInvestingAnswer(q);
  if (ask == 'compare' && sub && sub.all && sub.all.length > 1) return compareAnswer(q, sub);
  if (ask == 'rank') return rankAnswer(q, f.s, sub);
  if (ask == 'why') return explainAnswer(q, sub);
  if (ask == 'advice') {
    if (sub && sub.type == 'class' && sub.i != 2)
      return Object.assign(describeAnswer(q, sub), {
        a: "I won't tell you to buy or sell. Here's where it stands.",
        fact: classAnswer(q, sub.i).a,
      });
    return sub && sub.type == 'class' ? adviceAnswer(q) : productAskAnswer(q);
  }
  if (!sub) {
    if (ask == 'total') return totalAnswer(q);
    if (ask == 'gain') return Object.assign({}, ANS.ov1, { q, intent: 'matched:ov1', sec: SEC.ov1 });
    if (ask == 'status') return Object.assign({}, ANS.go1, { q, intent: 'matched:go1', sec: SEC.go1 });
    if (ask == 'share' || ask == 'list' || ask == 'value') return portfolioMixAnswer(q);
    return null;
  }
  if (sub.type == 'goal') return goalMetricAnswer(q, sub.i, ask);
  if (sub.type == 'class')
    return ask == 'gain' || (ask == 'status' && /doing|perform/.test(f.s))
      ? classGainAnswer(q, sub.i)
      : classAnswer(q, sub.i);
  return describeAnswer(q, sub);
}

// What the logs keep about a question, so unanswered ones show what the lexicon is missing.
const frameDebug = (f) => ({
  ask: f.ask,
  subject: f.subject ? f.subject.type : null,
  scenario: f.scenario ? f.scenario.type : null,
  scores: f.scores,
});

function gen(q, k) {
  const f = understand(q, CONVO.last);
  let r = null;
  const near = !f.scenario && !f.subject ? nearestWritten(q) : null;
  if (near) r = Object.assign({}, ANS[near], { q, intent: 'matched:' + near, sec: SEC[near] });
  if (!r && f.scenario) r = answerScenario(q, f);
  if (!r) r = answerAsk(q, f);
  if (!r && f.subject) r = describeAnswer(q, f.subject);
  if (!r) {
    r = SIMPLE(q, k, "I can't answer that one yet, but I've noted it down. Try one of these.", 'none');
    r.debug = frameDebug(f);
  } else {
    CONVO.last = { subject: f.subject, ask: f.ask, scenario: f.scenario, age: f.age };
  }
  return r;
}
