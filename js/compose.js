/*
 * Step 3 of answering: templates. Each renderer turns a result into the short answer shape
 * { a: answer, fact: the consequence, nx: what next, why: detail rows, vis: infographic, r: related }.
 * Renderers read the portfolio through snapshotWorld() and the plan data, never from the question text.
 */
/* ---- Computed answers (all reflect anything the person told the product) ---- */
function adviceAnswer(q) {
  return {
    q,
    intent: 'advice',
    sec: 'Where My Money Is',
    ctx: { ci: 2 },
    a: 'Gold is 18% of your portfolio now, up from 11% a year ago.',
    fact: "If you wanted Gold at 12%, you'd be 6 points over, about ₹1.1L.",
    nx: 'Selling locks in the gain but can cost tax. Holding keeps the upside and the risk.',
    why: [
      ['Gold today', '18%'],
      ['Gold a year ago', '11%'],
      ['If your Gold target were 12%', '6 points over · about ₹1.1L'],
      ['If your Gold target were 15%', '3 points over · about ₹0.6L'],
      ['Equity today', '46% (49% last quarter)'],
    ],
    vis: ['hold', { i: 2 }],
    r: ['al2', 'al1', 'ov2'],
    hi: ['#sg2'],
  };
}

function withdrawAnswer(q, A) {
  const w = snapshotWorld(),
    amt = A[0] || 20000,
    cash = HD[1].filter((h) => /liquid|overnight|money market/i.test(h[0])).reduce((a, h) => a + h[1] * 1e5, 0),
    debt = Math.max(w.classes[1].value - cash, 0),
    rest = w.total - cash - debt;
  const fromCash = Math.min(amt, cash),
    fromDebt = Math.min(Math.max(amt - cash, 0), debt),
    fromEquity = Math.min(Math.max(amt - cash - debt, 0), Math.max(rest, 0)),
    short = Math.max(amt - w.total, 0);
  const a = short
    ? `Not quite: ${fmt(amt)} is more than your whole portfolio of ${fmt(w.total)}.`
    : fromDebt == 0 && fromEquity == 0
      ? `Yes: ${fmt(amt)} comes straight out of your liquid funds.`
      : fromEquity == 0
        ? fromCash > 0
          ? `Liquid funds cover ${fmt(fromCash)}; the other ${fmt(fromDebt)} comes from Debt in a day or two.`
          : `Yes: ${fmt(amt)} comes from Debt in a day or two.`
        : `Liquid and debt funds cover ${fmt(cash + debt)}; the last ${fmt(fromEquity)} would come from your other holdings.`;
  const fact = short
    ? 'Even selling everything would not cover it.'
    : fromDebt == 0 && fromEquity == 0
      ? `Nothing is sold, and liquid funds go from ${percent((cash / w.total) * 100)} to ${percent(((cash - amt) / w.total) * 100)}.`
      : fromEquity == 0
        ? 'Your shares and gold stay where they are.'
        : 'Shares and gold are the slowest to get out of and they move with the market.';
  return {
    q,
    intent: 'withdraw',
    sec: 'Where My Money Is',
    ctx: { amt },
    a,
    fact,
    nx: ownMode()
      ? fromEquity > 0
        ? 'If you can, plan big withdrawals ahead so you are not forced to sell when markets are down.'
        : 'Taking from liquid funds and debt first is quicker and steadier.'
      : fromCash > 0
        ? 'Travel still needs ₹80,000 by March.'
        : 'Take Debt before Equity: it is quicker and steadier.',
    why: [
      ['Liquid funds available', `${fmtL(cash)} · instant`],
      ['Debt funds available', `${fmtL(debt)} · 1–2 days`],
      ['Needed', fmt(amt)],
      ['From liquid funds', fmt(fromCash)],
      ['From Debt', fmt(fromDebt)],
      ['From other holdings', fmt(fromEquity)],
    ],
    vis: [
      'water',
      {
        s: [
          ['Liquid funds', fromCash / 1e5],
          ['Debt', fromDebt / 1e5],
          ['Equity', fromEquity / 1e5],
        ],
        mx: Math.max(fromCash, fromDebt, fromEquity, 1e4) / 1e5,
      },
    ],
    r: ['ov2', 'go1', 'al1'],
    hi: ['#sg4', '#sg1'],
  };
}

function goalPlanAnswer(q, target, years, gi) {
  const p0 = pmt(target, years, 0),
    p6 = pmt(target, years, 0.06),
    p8 = pmt(target, years, 0.08);
  const name = gi >= 0 ? GL[gi][0] : null,
    saving = name && GOAL_PLAN[name] ? GOAL_PLAN[name].monthly : 0;
  return {
    q,
    intent: 'goalplan',
    sec: 'My Goals',
    ctx: { T: target, Y: years, gi },
    a: `${fmtL(target)} in ${plural(years, 'year')} needs about ${fmtR(p8)} a month at 8% growth.`,
    fact:
      name && saving
        ? `That's ${fmtR(p0)} with no growth. You put ${fmt(saving)} a month into ${name} today.`
        : `That's ${fmtR(p0)} with no growth. You invest ${fmt(MONTHLY_INVESTING)} a month in total today.`,
    nx: `Give it ${years + 2} years (about ${fmtR(pmt(target, years + 2, 0.08))} a month) or aim for ${fmtL(target * 0.8)}. Growth rates are assumptions.`,
    why: [
      ['Goal', fmtL(target)],
      ['Time', plural(years, 'year')],
      ['Needed with no growth', fmtR(p0) + '/month'],
      ['Needed at 6% a year', fmtR(p6) + '/month'],
      ['Needed at 8% a year', fmtR(p8) + '/month'],
      ['You invest today (all goals)', fmt(MONTHLY_INVESTING) + '/month'],
    ],
    vis: [
      'bars',
      {
        rows: [
          ['No growth', p0],
          ['At 6% a year', p6],
          ['At 8% a year', p8],
          ['Your total today', MONTHLY_INVESTING],
        ],
      },
    ],
    r: ['go1', 'hm', 'ov1'],
    hi: ['#g2'],
  };
}

function needMoreAnswer(q, A, years) {
  const amount = A.length ? Math.max(...A) : 0;
  return {
    q,
    intent: 'needmore',
    sec: 'My Goals',
    ctx: { A, Y: years },
    a: amount
      ? `Got ${fmtL(amount)}. How many years do you want to take?`
      : years
        ? `Got ${plural(years, 'year')}. What amount are you aiming for?`
        : 'Tell me the amount and the time, like “₹30L in 4 years”.',
    fact: "Then I'll work out the monthly amount it takes.",
    nx: '',
    r: ['go1', 'hm', 'ov1'],
  };
}

function newMoneyAnswer(q, A) {
  const amt = A[0] || 20000,
    share = (amt / totalValue()) * 100;
  return {
    q,
    intent: 'newmoney',
    sec: 'My Goals',
    ctx: { amt },
    a: `${fmt(amt)} would help Home most.`,
    fact: `It brings Home ${soon(amt)} closer. Travel and Emergency are already on track.`,
    nx: 'Pick where it goes and I will preview it.',
    why: [
      ['Share of portfolio', share.toFixed(share < 1 ? 2 : 1) + '%'],
      ['Home', `+${ptf((amt / 25e5) * 100)} pts · ${soon(amt)} sooner`],
      ['Emergency', `+${ptf((amt / 6e5) * 100)} pts · already on track`],
      ['Travel', `+${ptf(Math.min(100, (amt / 2e5) * 100))} pts · already on track`],
      ['Home gap', '₹7,100/month'],
    ],
    vis: ['goal', { pace: 0.64 }],
    acts: [
      { l: `Put ${fmt(amt)} in Home`, gi: 2, amt },
      { l: `Put ${fmt(amt)} in Travel`, gi: 0, amt },
      { l: `Keep ${fmt(amt)} as a general investment`, gi: -1, amt },
    ],
    r: ['go1', 'hm', 'dl'],
    hi: ['#g2', '#g1', '#g0'],
  };
}

// Retirement: what the monthly saving grows to by the target year, and the step-up needed to reach the target.
function retirementProjection(gi, extra) {
  const plan = GOAL_PLAN.Retirement,
    n = plan.years * 12,
    r = ASSUMED_RETURN / 12,
    growth = Math.pow(1 + r, n),
    annuity = (growth - 1) / r;
  const monthly = plan.monthly + (extra || 0),
    target = GT[gi] * 1e5,
    fv = GC[gi] * 1e5 * growth + monthly * annuity;
  const fv10 =
    GC[gi] * 1e5 * Math.pow(1 + 0.1 / 12, n) + monthly * ((Math.pow(1 + 0.1 / 12, n) - 1) / (0.1 / 12));
  return {
    monthly,
    target,
    fv,
    fv10,
    gap: Math.max(target - fv, 0),
    stepUp: Math.max(target - fv, 0) / annuity,
    years: plan.years,
  };
}

function retirementAnswer(q, gi, extra) {
  const p = retirementProjection(gi, extra),
    now = GOAL_PLAN.Retirement.monthly,
    pct = GL[gi][3],
    onTrack = p.gap <= 0;
  const pace = p.monthly ? `${fmt(p.monthly)} a month` : 'nothing new each month';
  return {
    q,
    intent: 'goalstatus',
    sec: 'My Goals',
    ctx: { gi },
    a: extra
      ? `Adding ${fmt(extra)} a month grows Retirement to about ${fmtL(p.fv)} by 2056${onTrack ? ', enough for the target.' : `, still short of ${fmtL(p.target)}.`}`
      : onTrack
        ? `On track: at ${pace} it reaches about ${fmtL(p.fv)} by 2056.`
        : `Not at this pace: with ${pace} it reaches about ${fmtL(p.fv)} by 2056, short of ${fmtL(p.target)}.`,
    fact: extra
      ? onTrack
        ? `At ${ASSUMED_RETURN * 100}% a year growth.`
        : `You'd need about ${fmtR(p.stepUp)} a month more to close the gap. Assumes ${ASSUMED_RETURN * 100}% a year.`
      : onTrack
        ? `Assumes ${ASSUMED_RETURN * 100}% a year growth.`
        : `You'd need about ${fmtR(p.stepUp)} a month${now ? ' more' : ''} to reach ${fmtL(p.target)}. Assumes ${ASSUMED_RETURN * 100}% a year.`,
    nx: now
      ? 'Step-ups made early count for the most.'
      : 'When Travel finishes in March, its ₹20,000 a month frees up, more than enough to cover this.',
    why: [
      ['Saved so far', fmtL(GC[gi] * 1e5) + ' · ' + pct + '%'],
      ['Target', fmtL(p.target) + ' by 2056'],
      ['You add now', p.monthly ? fmt(p.monthly) + '/month' : '₹0/month'],
      [`Grows to at ${ASSUMED_RETURN * 100}% a year`, fmtL(p.fv)],
      ['Grows to at 10% a year', fmtL(p.fv10)],
      ['Gap at this pace', p.gap ? fmtL(p.gap) : 'none'],
      ['Monthly step-up needed', p.stepUp ? fmtR(p.stepUp) : 'none'],
    ],
    vis: ['progress', { goals: [gi] }],
    r: ['go1', 'hm', 'ret'],
    hi: ['#g' + gi],
  };
}

function goalStatusAnswer(q, gi) {
  const { g, plan, remaining, pct, months } = goalSnapshot(gi),
    name = g[0];
  const funded = `${fmtL(GC[gi] * 1e5)} of ${fmtL(GT[gi] * 1e5)}`;
  if (name == 'Retirement') return retirementAnswer(q, gi);
  const onTrack = plan.monthly >= plan.needed * 0.98,
    finish = monthLabel(months),
    tight = finish == plan.deadline;
  return {
    q,
    intent: 'goalstatus',
    sec: 'My Goals',
    ctx: { gi },
    a: onTrack
      ? `${name} is ${pct}% funded and on track for ${plan.deadline}.`
      : `${name} is ${pct}% funded, but finishes around ${finish}, not ${plan.deadline}.`,
    fact: `${funded}. You save ${fmt(plan.monthly)} a month; ${plan.deadline} needs ${fmt(plan.needed)}.`,
    nx: onTrack
      ? tight
        ? `There's no slack: one missed month pushes it past ${plan.deadline}.`
        : 'You have a little room if you miss a month.'
      : `Add about ${fmtR(plan.needed - plan.monthly)} a month to close the gap.`,
    why: [
      ['Funded', pct + '%'],
      ['Still to save', fmtL(remaining * 1e5)],
      ['You save now', fmt(plan.monthly) + '/month'],
      ['Needed for ' + plan.deadline, fmt(plan.needed) + '/month'],
      ['Finishes about', finish],
    ],
    vis: ['progress', { goals: [gi] }],
    r: ['go1', 'hm', 'dl'],
    hi: ['#g' + gi],
  };
}

function goalWhatIfAnswer(q, gi, s, A) {
  const { g, plan, months } = goalSnapshot(gi),
    name = g[0];
  if (name == 'Retirement') {
    const skipWords = /skip|miss|pause|stop|delay/.test(s);
    return skipWords ? null : retirementAnswer(q, gi, A.filter((x) => x >= 500 && x <= 5e5)[0] || 0);
  }
  if (!plan.monthly) return null;
  const skip = /skip|miss|pause|stop|delay/.test(s),
    n = (/(\d+)\s?months?/.exec(s) || [])[1];
  if (skip) {
    const m = n ? +n : 1,
      later = months + m;
    return {
      q,
      intent: 'goalwhatif',
      sec: 'My Goals',
      ctx: { gi, skip: true, months: m },
      a: `Skipping ${plural(m, 'month')} pushes ${name} to about ${monthLabel(later)}.`,
      fact: `It was ${monthLabel(months)}. You'd also miss ${fmt(plan.monthly * m)} of saving.`,
      nx: 'You can catch up later with one larger deposit.',
      why: [
        ['Today', monthLabel(months)],
        ['After skipping ' + m, monthLabel(later)],
        ['Saving missed', fmt(plan.monthly * m)],
        ['Target date', plan.deadline],
      ],
      vis: ['progress', { goals: [gi] }],
      r: ['dl', 'hw', 'go1'],
      hi: ['#g' + gi],
    };
  }
  const extra = A.filter((x) => x >= 500 && x <= 5e5)[0] || 5000,
    pace = plan.monthly + extra,
    newMonths = monthsToFinish(gi, pace),
    sooner = Math.max(Math.round(months - newMonths), 0);
  return {
    q,
    intent: 'goalwhatif',
    sec: 'My Goals',
    ctx: { gi, extra },
    a: `Adding ${fmt(extra)} a month brings ${name} to about ${monthLabel(newMonths)}, ${plural(sooner, 'month')} sooner.`,
    fact: `${fmt(pace)} a month instead of ${fmt(plan.monthly)}. ${plan.deadline} needs ${fmt(plan.needed)}.`,
    nx: 'That money would have to come out of cash or spending.',
    why: [
      ['Now', fmt(plan.monthly) + '/month · ' + monthLabel(months)],
      ['With ' + fmt(extra) + ' more', fmt(pace) + '/month · ' + monthLabel(newMonths)],
      ['Needed for ' + plan.deadline, fmt(plan.needed) + '/month'],
      ['Extra on your ₹45,000', percent((extra / MONTHLY_INVESTING) * 100)],
    ],
    vis: [
      'bars',
      {
        rows: [
          ['Today', plan.monthly],
          ['With extra', pace],
          ['Needed', plan.needed],
        ],
      },
    ],
    acts: [{ l: `Preview ${fmt(extra)} into ${name} this month`, gi, amt: extra }],
    r: ['hm', 'go1', 'dl'],
    hi: ['#g' + gi],
  };
}

function classAnswer(q, ci) {
  const name = AL[ci][0],
    funds = HD[ci],
    val = classValue(ci),
    share = (val / totalValue()) * 100,
    top = funds.slice().sort((a, b) => b[1] - a[1])[0][0];
  return {
    q,
    intent: 'class',
    sec: 'Where My Money Is',
    ctx: { ci },
    a: `${name} is ${percent(share)} of your portfolio: about ${fmtL(val)}.`,
    fact: `${SHARE_HISTORY[name]} Biggest holding: ${top}.`,
    nx:
      ci == 3
        ? 'It also moves with the rupee–dollar rate.'
        : ci == 4
          ? 'Anything above what you might need soon is just waiting.'
          : `Tap the ${name} slice to keep this list open.`,
    why: funds.map((h) => [h[0], `${fmtL(h[1] * 1e5)} · ${h[2]}%`]),
    vis: ['hold', { i: ci }],
    r: ['al1', 'al2', 'ov2'],
    hi: ['#sg' + ci],
  };
}

function fundAnswer(q, s) {
  let found = null;
  HD.forEach((c, ci) =>
    c.forEach((h) => {
      const nm = h[0].toLowerCase(),
        short = nm.replace(/ (index )?fund$| etf$/, '');
      if (!found && (s.includes(nm) || (short.length > 4 && s.includes(short)))) found = { h, ci };
    }),
  );
  if (!found) return null;
  const { h, ci } = found,
    total = totalValue(),
    gain = FUND_GAINS[h[0]];
  const used = GL.filter((g) =>
    g[5].some((x) => x[0].toLowerCase().startsWith(h[0].toLowerCase().split(' ').slice(0, 2).join(' '))),
  ).map((g) => g[0]);
  return {
    q,
    intent: 'fund',
    sec: 'Where My Money Is',
    ctx: { ci },
    a: `You hold ${fmtL(h[1] * 1e5)} in ${h[0]}: ${percent(((h[1] * 1e5) / total) * 100)} of your portfolio.`,
    fact: `${gain ? 'It has added ' + gain + '.' : 'It is part of your ' + AL[ci][0] + ' money.'}${used.length ? ' It also sits inside ' + used.join(' and ') + '.' : ''}`,
    nx: 'I only have totals for this fund, not a comparison with its index.',
    why: [
      ['Held', fmtL(h[1] * 1e5)],
      ['Share of portfolio', percent(((h[1] * 1e5) / total) * 100)],
      ['Asset class', AL[ci][0]],
      [
        '12-month gain',
        gain ? gain.replace('about ', '').replace(' over 12 months', '') : 'not shown for this fund',
      ],
    ],
    vis: ['hold', { i: ci }],
    r: ['pf2', 'pf1', 'al1'],
    hi: ['#sg' + ci],
  };
}

function marketFallAnswer(q, pct) {
  const fall = Math.min(Math.max(pct || 10, 1), 60);
  const eq = classValue(0),
    intl = classValue(3),
    loss = ((eq + intl) * fall) / 100,
    total = totalValue();
  return {
    q,
    intent: 'marketfall',
    sec: 'Where My Money Is',
    ctx: { fall },
    a: `A ${fall}% fall in shares would cost about ${fmtL(loss)}: ${percent((loss / total) * 100)} of your portfolio.`,
    fact: 'Debt and Gold would hold roughly steady, which cushions it.',
    nx: 'Home and Retirement feel it most, and they have years to recover. This is an illustration, not a forecast.',
    why: [
      ['Equity', fmtL((eq * fall) / 100) + ' lower'],
      ['International', fmtL((intl * fall) / 100) + ' lower'],
      ['Share of portfolio', percent((loss / total) * 100)],
      ['New total', fmtL(total - loss)],
    ],
    vis: [
      'bars',
      {
        rows: [
          ['Equity', (eq * fall) / 100],
          ['International', (intl * fall) / 100],
        ],
      },
    ],
    r: ['al1', 'eqq', 'go1'],
    hi: ['#sg0', '#sg3'],
  };
}

function monthlyInvestingAnswer(q) {
  const rows = Object.entries(GOAL_PLAN).filter(([, p]) => p.monthly);
  return {
    q,
    intent: 'monthly',
    sec: 'Portfolio Overview',
    a: `You invest ${fmt(MONTHLY_INVESTING)} a month.`,
    fact:
      rows.map(([n, p]) => `${n} ${fmt(p.monthly)}`).join(', ') + '. Retirement gets nothing new right now.',
    nx: 'When Travel finishes in March, its ₹20,000 is free.',
    why: rows
      .map(([n, p]) => [n, fmt(p.monthly) + ' · ' + Math.round((p.monthly / MONTHLY_INVESTING) * 100) + '%'])
      .concat([['Total', fmt(MONTHLY_INVESTING)]]),
    vis: ['bars', { rows: rows.map(([n, p]) => [n, p.monthly]) }],
    r: ['hm', 'go1', 'hw'],
    hi: ['#g0', '#g1', '#g2'],
  };
}

function portfolioTargetAnswer(q, target) {
  const total = totalValue();
  const sim = (rate) => {
    let v = total,
      m = 0;
    while (v < target && m < 600) {
      v = v * (1 + rate / 12) + MONTHLY_INVESTING;
      m++;
    }
    return m;
  };
  if (target <= total) return null;
  const m0 = sim(0),
    m6 = sim(0.06),
    m8 = sim(0.08),
    m10 = sim(0.1);
  return {
    q,
    intent: 'portfoliotarget',
    sec: 'Portfolio Journey',
    a: `About ${span(m8)} to reach ${fmtL(target)} if your money grows 8% a year.`,
    fact: `${span(m0)} with no growth. That's from ${fmtL(total)} today plus ${fmt(MONTHLY_INVESTING)} a month.`,
    nx: 'Growth rates are assumptions, and a skipped SIP stretches this.',
    why: [
      ['Today', fmtL(total)],
      ['Target', fmtL(target)],
      ['At 6% a year', span(m6)],
      ['At 8% a year', span(m8)],
      ['At 10% a year', span(m10)],
      ['No growth', span(m0)],
    ],
    vis: [
      'bars',
      {
        rows: [
          ['No growth', m0 / 12],
          ['At 6%', m6 / 12],
          ['At 8%', m8 / 12],
          ['At 10%', m10 / 12],
        ],
        unit: 'years',
      },
    ],
    r: ['pf1', 'pf2', 'ov1'],
  };
}

function totalAnswer(q) {
  const gain = ST.cur - ST.inv;
  return {
    q,
    intent: 'total',
    sec: 'Portfolio Journey',
    a: `Your portfolio is worth ${fmt(ST.cur)}.`,
    fact:
      ownMode() && !PF.gainKnown
        ? "You haven't told me what you put in, so I can't show your gain."
        : `You put in ${fmt(ST.inv)}, so you're ${fmt(gain)} ${gain >= 0 ? 'ahead' : 'behind'} (${((gain / ST.inv) * 100).toFixed(1)}%).`,
    nx: ownMode()
      ? 'Each time you add or take out money, this number and your journey update.'
      : 'It is up about ₹1.1L in three months, mostly from Gold.',
    why:
      ownMode() && !PF.gainKnown
        ? [['Current value', fmt(ST.cur)]]
        : [
            ['Current value', fmt(ST.cur)],
            ['You put in', fmt(ST.inv)],
            ['Gain', fmt(gain)],
            ['Return so far', ((gain / ST.inv) * 100).toFixed(1) + '%'],
            ['XIRR', STATIC_STATS.xirr],
          ],
    vis: null,
    r: ['ov1', 'pf1', 'pf2'],
    hi: [],
    per: [8, 11],
  };
}

function skipContributionAnswer(q, s, A) {
  const months = +((/(\d+)\s?months?/.exec(s) || [])[1] || 1);
  const amt = Math.min(A.find((x) => x >= 500 && x <= 5e5) || MONTHLY_INVESTING, MONTHLY_INVESTING);
  const missed = amt * months,
    share = amt / MONTHLY_INVESTING,
    weeks = Math.max(1, Math.round(share * months * 4.3));
  const goals = Object.entries(GOAL_PLAN)
    .filter(([, p]) => p.monthly)
    .map(([name, p]) => [name, p.monthly * share * months]);
  return {
    q,
    intent: 'skipcontribution',
    sec: 'Portfolio Overview',
    ctx: { amt, months },
    a: `Skipping ${fmt(amt)} ${months > 1 ? 'for ' + months + ' months' : 'next month'} lowers your portfolio by ${percent((missed / totalValue()) * 100)}.`,
    fact: `Each goal slips about ${plural(weeks, 'week')}, and Travel has no slack before March.`,
    nx: 'One small miss is easy to recover. Several in a row are not.',
    why: [
      ['Skipped', fmt(missed)],
      ['Share of your monthly ₹45,000', percent(share * 100)],
      ['Each goal slips by about', plural(weeks, 'week')],
    ].concat(goals.map(([n, v]) => ['Short on ' + n, fmt(v)])),
    vis: ['bars', { rows: goals }],
    r: ['ac1', 'dl', 'go1'],
    hi: ['#g0', '#g1', '#g2'],
  };
}

function inflationAnswer(q) {
  const retire = GL.findIndex((g) => g[0] == 'Retirement'),
    years = 29,
    target = GT[retire] * 1e5,
    pct = Math.round(INFLATION_RATE * 100);
  return {
    q,
    intent: 'inflation',
    sec: 'My Goals',
    ctx: { gi: retire },
    a: `${fmtL(target)} in ${years} years buys what about ${fmtL(target / Math.pow(1 + INFLATION_RATE, years))} buys today.`,
    fact: `At ${pct}% inflation, you'd need about ${fmtL(target * Math.pow(1 + INFLATION_RATE, years))} then to match today's ${fmtL(target)}.`,
    nx: 'Worth reviewing the target every few years. The rate is an assumption.',
    why: [
      ['Retirement target', fmtL(target)],
      ['Years away', String(years)],
      ['Assumed inflation', pct + '% a year'],
      ["Worth in today's money", fmtL(target / Math.pow(1 + INFLATION_RATE, years))],
    ],
    vis: ['progress', { goals: [retire] }],
    r: ['ret', 'go1', 'hm'],
    hi: ['#g' + retire],
  };
}

function productAskAnswer(q) {
  return Object.assign({}, ANS.pf2, {
    q,
    intent: 'productask',
    sec: 'Portfolio Journey',
    a: "I won't pick a fund for you. Here's what has worked in your own portfolio.",
    fact: ANS.pf2.a + ' ' + ANS.pf2.fact,
  });
}

/* ---- Generic renderers: they work for any goal, asset class or fund, so new questions need no new code ---- */
function goalMetricAnswer(q, gi, ask) {
  const r = goalStatusAnswer(q, gi),
    g = snapshotWorld().goals[gi];
  if (g.name == 'Retirement' || !ask) return r;
  const finish = monthLabel(g.months);
  if (ask == 'needed')
    r.a = `${g.name} needs ${fmt(g.needed)} a month for ${g.deadline}. You save ${fmt(g.monthly)}.`;
  else if (ask == 'finish') r.a = `${g.name} finishes around ${finish}; the target date is ${g.deadline}.`;
  else if (ask == 'value') r.a = `${g.name} has ${fmtL(g.current)} of ${fmtL(g.target)}: ${g.progress}%.`;
  return r;
}

function goalFallAnswer(q, gi, pct) {
  const w = snapshotWorld(),
    after = applyScenario(w, 'fall', { pct }),
    g = w.goals[gi],
    g2 = after.goals[gi];
  const exposed = g.funds.filter((f) => [0, 3].includes(f.cls)).reduce((s, f) => s + f.value, 0),
    share = g.current ? (exposed / g.current) * 100 : 0;
  return {
    q,
    intent: 'goalfall',
    sec: 'My Goals',
    a:
      g2.lost > 1
        ? `A ${pct}% fall in shares would take ${g.name} down by about ${fmtL(g2.lost)}, from ${g.progress}% to ${g2.progress}% funded.`
        : `A ${pct}% fall in shares would barely touch ${g.name}.`,
    fact:
      share < 1
        ? `${g.name} holds almost nothing that moves with shares.`
        : `${Math.round(share)}% of ${g.name} sits in Equity or international funds.`,
    nx:
      g.name == 'Home' || g.name == 'Retirement'
        ? 'There are years to recover, but a fall near the date would hurt. This is an illustration, not a forecast.'
        : 'Goals this close to their date are mostly in Debt for exactly this reason.',
    why: [
      ['Funded now', `${fmtL(g.current)} · ${g.progress}%`],
      ['Funded after the fall', `${fmtL(g2.current)} · ${g2.progress}%`],
      ['Money in shares', fmtL(exposed)],
    ],
    vis: ['progress', { goals: [gi] }],
    r: ['go1', 'al1', 'hw'],
    hi: ['#g' + gi],
  };
}

function goalLumpAnswer(q, gi, amount) {
  const w = snapshotWorld(),
    g = w.goals[gi];
  if (g.name == 'Retirement') return retirementAnswer(q, gi, 0);
  const faster = Math.max(
    g.months - (monthsToFinish(gi, g.monthly) * Math.max(g.remaining - amount, 0)) / Math.max(g.remaining, 1),
    0,
  );
  return {
    q,
    intent: 'goallump',
    sec: 'My Goals',
    a: `${fmt(amount)} in ${g.name} brings it ${plural(Math.max(Math.round(faster), faster > 0.2 ? 1 : 0), 'month')} closer: ${percent(((g.current + amount) / g.target) * 100)} funded.`,
    fact: `It is ${g.progress}% funded today and finishes around ${monthLabel(g.months)}.`,
    nx: 'Preview it to see the whole dashboard change.',
    why: [
      ['Now', `${fmtL(g.current)} · ${g.progress}%`],
      ['After', `${fmtL(g.current + amount)} · ${percent(((g.current + amount) / g.target) * 100)}`],
    ],
    vis: ['progress', { goals: [gi] }],
    acts: [{ l: `Preview ${fmt(amount)} in ${g.name}`, gi, amt: amount }],
    r: ['go1', 'hm', 'dl'],
    hi: ['#g' + gi],
  };
}

function classLumpAnswer(q, ci, amount) {
  const w = snapshotWorld(),
    after = applyScenario(w, 'lumpIntoClass', { amount, cls: ci }),
    c = w.classes[ci],
    c2 = after.classes[ci];
  return {
    q,
    intent: 'classlump',
    sec: 'Where My Money Is',
    a: `Putting ${fmt(amount)} into ${c.name} takes it from ${percent(c.share)} to ${percent(c2.share)} of your portfolio.`,
    fact: `The other slices shrink a little to make room, with no money sold.`,
    nx:
      ci == 2
        ? 'Gold is already your fastest-growing slice.'
        : 'Check it against the goals that money is meant for.',
    why: [
      [`${c.name} now`, `${fmtL(c.value)} · ${percent(c.share)}`],
      [`${c.name} after`, `${fmtL(c2.value)} · ${percent(c2.share)}`],
    ],
    vis: ['hold', { i: ci }],
    r: ['al1', 'go2', 'ov2'],
    hi: ['#sg' + ci],
  };
}

function classGainAnswer(q, ci) {
  const w = snapshotWorld(),
    c = w.classes[ci],
    all = sumOf(w.classes, (x) => x.gain);
  return {
    q,
    intent: 'classgain',
    sec: 'Portfolio Journey',
    a: c.gain
      ? `${c.name} has added about ${fmtL(c.gain)} over 12 months.`
      : `${c.name} hasn't added anything measurable: it is there for safety, not growth.`,
    fact: c.gain
      ? `That is ${Math.round((c.gain / all) * 100)}% of your total gain of ${fmtL(all)}.`
      : `Your total gain of ${fmtL(all)} came from the other classes.`,
    nx: c.gain
      ? 'Compare it with its share of the portfolio to see whether it is pulling its weight.'
      : 'Liquid and debt funds are your safety net, so this is expected.',
    why: w.classes.map((x) => [x.name, x.gain ? '+' + fmtL(x.gain) : '–']),
    vis: ['bars', { rows: w.classes.filter((x) => x.gain).map((x) => [x.name, x.gain]) }],
    r: ['pf1', 'pf2', 'ov1'],
    hi: ['#sg' + ci],
  };
}

function portfolioMixAnswer(q) {
  const w = snapshotWorld(),
    top = w.classes.slice().sort((a, b) => b.value - a.value)[0];
  return {
    q,
    intent: 'mix',
    sec: 'Where My Money Is',
    a: `${top.name} is your largest slice at ${percent(top.share)}.`,
    fact: w.classes.map((c) => `${c.name} ${percent(c.share)}`).join(', ') + '.',
    nx: 'Tap a slice to see the funds inside it.',
    why: w.classes.map((c) => [c.name, `${fmtL(c.value)} · ${percent(c.share)}`]),
    vis: ['bars', { rows: w.classes.map((c) => [c.name, c.value]) }],
    r: ['al1', 'al2', 'ov2'],
    hi: ['#sg' + top.i],
  };
}

// Ranking: "biggest holding", "closest goal to done", "which asset class made the most".
function rankAnswer(q, s, subject) {
  const w = snapshotWorld(),
    asc = /smallest|least|lowest|worst|fewest/.test(s);
  const type = /\bgoals?\b|closest|furthest|behind|attention/.test(s)
    ? 'goal'
    : /asset class|class(es)?\b|type of invest/.test(s)
      ? 'class'
      : subject && subject.type == 'goal'
        ? 'goal'
        : 'fund';
  const metric =
    /made|gain|earn|return|grew|growth|perform|best|worst/.test(s) && type != 'goal'
      ? 'gain'
      : type == 'goal'
        ? /closest|done|complete|progress|ahead/.test(s)
          ? 'progress'
          : /smallest|biggest|largest|target/.test(s)
            ? 'target'
            : 'gap'
        : 'value';
  let items;
  if (type == 'goal')
    items = w.goals.map((g) => ({
      name: g.name,
      v:
        metric == 'progress'
          ? g.progress
          : metric == 'target'
            ? g.target
            : g.name == 'Retirement'
              ? 0
              : g.needed - g.monthly,
      text:
        metric == 'progress'
          ? g.progress + '% funded'
          : metric == 'target'
            ? fmtL(g.target) + ' target'
            : g.needed - g.monthly > 0
              ? fmtR(g.needed - g.monthly) + ' a month short'
              : 'on pace',
    }));
  else if (type == 'class')
    items = w.classes.map((c) => ({
      name: c.name,
      v: metric == 'gain' ? c.gain : c.value,
      text: metric == 'gain' ? '+' + fmtL(c.gain) : `${fmtL(c.value)} · ${percent(c.share)}`,
    }));
  else
    items = w.classes.flatMap((c) =>
      c.funds.map((f) => ({
        name: f.name,
        v:
          metric == 'gain'
            ? parseFloat((FUND_GAINS[f.name] || '').replace(/[^0-9.]/g, '')) * 1e5 || 0
            : f.value,
        text:
          metric == 'gain'
            ? FUND_GAINS[f.name] || 'no gain figure'
            : `${fmtL(f.value)} · ${percent((f.value / w.total) * 100)}`,
      })),
    );
  items.sort((a, b) => (asc ? a.v - b.v : b.v - a.v));
  const first = items[0],
    label = { goal: 'goal', class: 'asset class', fund: 'holding' }[type];
  const lead =
    {
      progress: `${first.name} is the goal ${asc ? 'furthest from' : 'closest to'} done`,
      gap: `${first.name} is the goal ${asc ? 'most on pace' : 'furthest behind'}`,
      gain: `${first.name} ${asc ? 'earned the least' : 'earned the most'}`,
    }[metric] || `${first.name} is your ${asc ? 'smallest' : 'biggest'} ${label}`;
  return {
    q,
    intent: 'rank',
    sec: type == 'goal' ? 'My Goals' : 'Where My Money Is',
    a: `${lead}: ${first.text}.`,
    fact:
      items
        .slice(1, 3)
        .map((x) => `${x.name}: ${x.text}`)
        .join('. ') + '.',
    nx:
      type == 'goal'
        ? 'Open a goal card to see the funds behind it.'
        : 'Tap a slice to see the funds inside it.',
    why: items.slice(0, 6).map((x) => [x.name, x.text]),
    vis:
      type == 'goal'
        ? ['progress', { goals: items.slice(0, 3).map((x) => w.goals.find((g) => g.name == x.name).i) }]
        : ['bars', { rows: items.slice(0, 4).map((x) => [x.name, Math.max(x.v, 0)]) }],
    r: ['go1', 'al1', 'pf2'],
    hi: type == 'goal' ? ['#g' + w.goals.find((g) => g.name == first.name).i] : [],
  };
}

// Compare two goals, asset classes or funds side by side.
function compareAnswer(q, subject) {
  const w = snapshotWorld(),
    ids = subject.all.slice(0, 2);
  if (subject.type == 'goal') {
    const [a, b] = ids.map((i) => w.goals[i]);
    return {
      q,
      intent: 'compare',
      sec: 'My Goals',
      a: `${a.progress >= b.progress ? a.name : b.name} is further along: ${a.name} ${a.progress}%, ${b.name} ${b.progress}%.`,
      fact: `${a.name} finishes around ${a.monthly ? monthLabel(a.months) : a.deadline}; ${b.name} around ${b.monthly ? monthLabel(b.months) : b.deadline}.`,
      nx: 'The one with the nearer date has less room for a missed month.',
      why: [
        ['Saved', `${a.name} ${fmtL(a.current)} · ${b.name} ${fmtL(b.current)}`],
        ['Target', `${fmtL(a.target)} · ${fmtL(b.target)}`],
        ['Monthly saving', `${fmt(a.monthly)} · ${fmt(b.monthly)}`],
      ],
      vis: ['progress', { goals: ids }],
      r: ['go1', 'hw', 'hm'],
      hi: ids.map((i) => '#g' + i),
    };
  }
  const [a, b] =
    subject.type == 'class'
      ? ids.map((i) => w.classes[i])
      : ids.map((x) => ({
          name: x.name,
          value: HD[x.ci].find((h) => h[0] == x.name)[1] * 1e5,
          share: 0,
          gain: 0,
        }));
  subject.type == 'fund' && [a, b].forEach((x) => (x.share = (x.value / w.total) * 100));
  const bigger = a.value >= b.value ? a : b,
    smaller = bigger === a ? b : a;
  return {
    q,
    intent: 'compare',
    sec: 'Where My Money Is',
    a: `${bigger.name} is bigger: ${fmtL(bigger.value)} (${percent(bigger.share)}) against ${fmtL(smaller.value)} (${percent(smaller.share)}) in ${smaller.name}.`,
    fact: `${bigger.name} is ${(bigger.value / Math.max(smaller.value, 1)).toFixed(1)}× the size of ${smaller.name}.`,
    nx: 'Size is not the same as contribution: ask what each has earned.',
    why: [
      [a.name, `${fmtL(a.value)} · ${percent(a.share)}`],
      [b.name, `${fmtL(b.value)} · ${percent(b.share)}`],
    ],
    vis: [
      'bars',
      {
        rows: [
          [a.name, a.value],
          [b.name, b.value],
        ],
      },
    ],
    r: ['pf2', 'al1', 'pf1'],
    hi: [],
  };
}

// "Why" questions are explained by the written answer registered for that subject in LEXICON.explainers.
function explainAnswer(q, subject) {
  const table = LEXICON.explainers,
    key =
      subject && subject.type != 'fund' && subject.type != 'portfolio'
        ? table[subject.type][subject.i]
        : subject && subject.type == 'portfolio'
          ? table.portfolio
          : table.portfolio;
  return key ? Object.assign({}, ANS[key], { q, intent: 'explain:' + key, sec: SEC[key] }) : null;
}

// The most useful short answer about a subject when the person did not say what they want to know.
function describeAnswer(q, subject) {
  if (subject.type == 'goal') return goalStatusAnswer(q, subject.i);
  if (subject.type == 'class') return classAnswer(q, subject.i);
  if (subject.type == 'fund') return fundAnswer(q, subject.name.toLowerCase());
  return totalAnswer(q);
}

/* ---- Future "what if I take money out / put money in" answers ---- */
const monthsUntil = (label) => {
  const m = /([A-Za-z]{3}) (\d{4})/.exec(label);
  if (!m) return 0;
  return (
    (+m[2] - PORTFOLIO_AS_OF.getFullYear()) * 12 + MONTH_NAMES.indexOf(m[1]) - PORTFOLIO_AS_OF.getMonth()
  );
};
const slip = (m) =>
  m < 1 ? plural(Math.max(1, Math.round(m * 4.3)), 'week') : plural(Math.round(m), 'month');

// How much can come out of a goal, and what taking some out costs: the date it slips to, or the extra saving that holds it.
function goalWithdrawAnswer(q, gi, amount, sc) {
  const g = snapshotWorld().goals[gi],
    name = g.name,
    ahead = (sc && sc.ahead) || 0;
  if (name == 'Retirement') {
    const pr = retirementProjection(gi, 0),
      n = GOAL_PLAN.Retirement.years * 12,
      growth = Math.pow(1 + ASSUMED_RETURN / 12, n),
      w = amount || 1e5;
    return {
      q,
      intent: 'goalwithdraw',
      sec: 'My Goals',
      ctx: { gi },
      a: amount
        ? `Taking ${fmt(w)} out of Retirement now would cost about ${fmtL(w * growth)} at retirement.`
        : `Nothing is spare: Retirement is already ${fmtL(pr.gap)} short of its target.`,
      fact: `Money left in for ${pr.years} years grows about ${(growth).toFixed(1)}×, so every ₹1L taken out now is about ${fmtL(1e5 * growth)} less later.`,
      nx: `To still hit ${fmtL(pr.target)}, the step-up would rise from ${fmtR(pr.stepUp)} to about ${fmtR(pr.stepUp + (w * growth) / (growth > 1 ? (growth - 1) / (ASSUMED_RETURN / 12) : 1))} a month.`,
      why: [
        ['Saved so far', fmtL(g.current)],
        ['Target', fmtL(g.target)],
        ['Projected at this pace', fmtL(pr.fv)],
        ['Taken out', fmt(w)],
        ['Lost by retirement', fmtL(w * growth)],
      ],
      vis: [
        'bars',
        {
          unit: 'lakh',
          rows: [
            ['Today', w],
            ['At retirement', w * growth],
          ],
        },
      ],
      r: ['ret', 'go1', 'hw'],
      hi: ['#g' + gi],
    };
  }
  /* One simple answer: show the goal, ask how much to take out, and work it out right there. */
  return { q, intent: 'goalwithdraw', sec: 'My Goals', ctx: { gi, amount }, hi: ['#g' + gi], a: `${name}: how much do you want to take out?`, calc: { gi, amount: amount || 0 } };
}

function goalWithdrawAnswerOld(q, gi, amount, sc) {
  const g = snapshotWorld().goals[gi], name = g.name, ahead = (sc && sc.ahead) || 0;
  const D = monthsUntil(g.deadline),
    H = (sc && sc.horizon) || D,
    label = sc && sc.horizon ? monthLabel(H) : g.deadline,
    when = ahead ? 'next month' : 'now',
    R = g.remaining,
    months = g.months,
    capacity = Math.max(0, R * (H / months - 1));
  const monthsAfter = (w) => months * ((R + w) / R),
    paceFor = (w) => (H == D ? g.needed * ((R + w) / R) : g.monthly * (monthsAfter(w) / H)),
    spread = H > ahead ? H / (H - ahead) : 1,
    catchUp = (w) => (paceFor(w) - g.monthly) * spread,
    costOf = (w) => (paceFor(w) - paceFor(0)) * spread;
  const behind = months > H * 1.02;
  const base = {
    q,
    intent: 'goalwithdraw',
    sec: 'My Goals',
    ctx: { gi, amount },
    hi: ['#g' + gi],
    r: ['go1', 'dl', 'hm'],
  };
  if (!amount) {
    const t = 10000;
    return Object.assign(base, {
      a:
        capacity >= 1000
          ? `About ${fmtR(capacity)} can come out of ${name} ${when} and it still reaches ${label}.`
          : behind
            ? `Nothing: to be ready by ${label}, ${name} needs ${fmtR(paceFor(0))} a month and you save ${fmt(g.monthly)}.`
            : `Nothing without a trade-off: ${name} is saving exactly what it needs for ${label}.`,
      fact: `Every ${fmt(t)} you take out costs about ${fmtR(costOf(t))} more a month, or delays it by about ${slip(monthsAfter(t) - months)}.`,
      nx: `Tell me an amount, like ${fmtR(t * 2)}, and I'll show the exact cost.`,
      why: [
        ['Saved so far', fmtL(g.current) + ' of ' + fmtL(g.target)],
        ['You save now', fmt(g.monthly) + '/month'],
        ['Needed for ' + label, fmtR(paceFor(0)) + '/month'],
        ['Spare today', fmtR(capacity)],
        ['Cost of ₹10,000 out', `+${fmtR(costOf(t))}/month or ${slip(monthsAfter(t) - months)} later`],
      ],
      vis: [
        'bars',
        {
          rows: [
            ['Spare now', capacity],
            ['Cost of ₹10K out (extra/month)', costOf(t)],
          ],
        },
      ],
    });
  }
  const ok = amount <= capacity,
    extra = Math.max(catchUp(amount), 0);
  return Object.assign(base, {
    a: ok
      ? `Yes: taking ${fmt(amount)} out of ${name} ${when} still leaves it ready by ${label}.`
      : `Taking ${fmt(amount)} out of ${name} ${when} would leave it behind for ${label}.`,
    fact: ok
      ? `It only uses the ${fmtR(capacity)} that ${name} has to spare.`
      : `To still make ${label} you'd save about ${fmtR(g.monthly + extra)} a month instead of ${fmt(g.monthly)}, or let the date slip about ${slip(monthsAfter(amount) - Math.min(months, H))}.`,
    nx: ok
      ? 'That leaves little room for a second withdrawal.'
      : capacity >= 1000
        ? `You could also take less: ${fmtR(capacity)} is the most that keeps the date.`
        : 'Nothing can come out without either saving more each month or accepting a later date.',
    why: [
      ['Saved so far', fmtL(g.current) + ' of ' + fmtL(g.target)],
      ['Taken out ' + when, fmt(amount)],
      ['Spare before the date slips', fmtR(capacity)],
      ['You save now', fmt(g.monthly) + '/month'],
      ['To keep ' + label, fmtR(g.monthly + extra) + '/month'],
    ],
    vis: [
      'bars',
      {
        rows: [
          ['You save now', g.monthly],
          ['Needed after withdrawal', g.monthly + extra],
        ],
      },
    ],
  });
}

// What mix people commonly hold at a given age. A rule of thumb, shown next to the real mix.
function allocationAnswer(q, age) {
  const w = snapshotWorld(),
    sh = (i) => w.classes[i].share,
    mine = { shares: sh(0) + sh(3), gold: sh(2), safe: sh(1) + sh(4) };
  if (!age || age < 18 || age > 90)
    return {
      q,
      intent: 'allocation',
      sec: 'Where My Money Is',
      a: 'It depends on your age. How old are you?',
      fact: `Right now you hold ${percent(mine.shares)} in shares, ${percent(mine.gold)} in gold and ${percent(mine.safe)} in debt.`,
      nx: 'Reply with just your age, like "32".',
      r: ['al1', 'go1', 'ov2'],
    };
  const lo = Math.max(100 - age, 20),
    hi = Math.min(120 - age, 90),
    gold = [5, 15],
    guide = { shares: (lo + hi) / 2, gold: 10 };
  guide.safe = 100 - guide.shares - guide.gold;
  const place = (v, a, b) => (v < a ? 'below' : v > b ? 'above' : 'inside');
  const sP = place(mine.shares, lo, hi),
    gP = place(mine.gold, gold[0], gold[1]);
  const phr = (n, p, r) => (p == 'inside' ? `${n} is inside the range` : `${n} is ${p} it (${r})`);
  return {
    q,
    intent: 'allocation',
    sec: 'Where My Money Is',
    ctx: { age },
    a: `A common rule of thumb at ${age}: about ${lo}–${hi}% in shares, ${gold[0]}–${gold[1]}% in gold, and the rest in debt.`,
    fact: `Yours: ${percent(mine.shares)} shares, ${percent(mine.gold)} gold, ${percent(mine.safe)} debt. Shares ${sP == 'inside' ? 'sit inside the range' : sP + ' the range'}; gold ${gP == 'inside' ? 'sits inside it' : gP + ' it'}.`,
    nx: 'Money needed within 3 years usually sits in debt whatever the age. This is a guide, not advice to change anything.',
    why: [
      ['Rule of thumb', `shares ${100 - age}–${120 - age}% (100 minus age, up to 120 minus age)`],
      ['Shares', `${percent(mine.shares)} yours · ${lo}–${hi}% guide`],
      ['Gold', `${percent(mine.gold)} yours · ${gold[0]}–${gold[1]}% guide`],
      ['Debt', `${percent(mine.safe)} yours · ${Math.round(guide.safe)}% guide`],
      ['Counted as shares', 'Equity and International'],
    ],
    vis: [
      'bars',
      {
        unit: 'percent',
        rows: [
          ['Guide: shares', guide.shares],
          ['Yours: shares', mine.shares],
          ['Guide: gold', guide.gold],
          ['Yours: gold', mine.gold],
          ['Guide: debt', guide.safe],
          ['Yours: debt', mine.safe],
        ],
      },
    ],
    r: ['al1', 'go1', 'ov2'],
    hi: ['#sg0', '#donut'],
  };
}

// "If I invest / withdraw ₹X a month for N years": the whole portfolio, compared with carrying on as now.
function cashflowAnswer(q, amount, years, sign) {
  const n = years * 12,
    r = ASSUMED_RETURN / 12,
    g = Math.pow(1 + r, n),
    ann = (g - 1) / r,
    v0 = totalValue();
  const base = v0 * g + MONTHLY_INVESTING * ann,
    net = MONTHLY_INVESTING + sign * amount,
    end = v0 * g + net * ann;
  let runOut = 0;
  if (end < 0) {
    let v = v0;
    for (let m = 1; m <= n && v > 0; m++) {
      v = v * (1 + r) + net;
      if (v <= 0) runOut = m;
    }
  }
  const word = sign > 0 ? 'investing' : 'withdrawing';
  return {
    q,
    intent: 'cashflow',
    sec: 'Where My Money Is',
    ctx: { amount, years, sign },
    a: runOut
      ? `${sign > 0 ? 'Investing' : 'Withdrawing'} ${fmt(amount)} a month would use up the portfolio in about ${span(runOut)}.`
      : `${sign > 0 ? 'Investing' : 'Withdrawing'} ${fmt(amount)} a month for ${plural(years, 'year')} takes it to about ${fmtL(end)}, ${sign > 0 ? 'about ' + fmtL(end - base) + ' more' : 'about ' + fmtL(base - end) + ' less'} than carrying on as now.`,
    fact: `Carrying on with your ${fmt(MONTHLY_INVESTING)} a month reaches about ${fmtL(base)}. Assumes ${ASSUMED_RETURN * 100}% a year, not a forecast.`,
    nx: sign > 0 ? 'Check it comes from spare income, not from your goals.' : 'Withdrawals early on cost the most, since that money stops growing.',
    why: [
      ['Portfolio today', fmtL(v0)],
      ['Your monthly investing', fmt(MONTHLY_INVESTING)],
      [`With ${word} ${fmt(amount)}`, fmt(net) + ' net a month'],
      [`After ${plural(years, 'year')}`, fmtL(Math.max(end, 0))],
      ['If you carry on as now', fmtL(base)],
    ],
    vis: [
      'bars',
      {
        unit: 'lakh',
        rows: [
          ['Today', v0],
          ['Carry on as now', base],
          ['With this change', Math.max(end, 0)],
        ],
      },
    ],
    r: ['hm', 'ov1', 'go1'],
    hi: ['#st-monthly'],
  };
}

// Portfolio-level "how much can I take out": what is not earmarked for a goal.
function freeMoneyAnswer(q) {
  const w = snapshotWorld(),
    earmarked = sumOf(w.goals, (g) => g.current),
    free = Math.max(w.total - earmarked, 0);
  return {
    q,
    intent: 'freemoney',
    sec: 'Where My Money Is',
    a: `About ${fmtR(free)} isn't set aside for any goal.`,
    fact: `${fmtL(earmarked)} of your ${fmtL(w.total)} is already earmarked for Travel, Emergency, Home and Retirement.`,
    nx: 'Taking more than that means delaying a goal. Name a goal and an amount and I\'ll show the cost.',
    why: [
      ['Portfolio', fmtL(w.total)],
      ...w.goals.map((g) => [g.name, fmtL(g.current)]),
      ['Not earmarked', fmtR(free)],
    ],
    vis: [
      'bars',
      {
        unit: 'lakh',
        rows: [...w.goals.map((g) => [g.name, g.current]), ['Free', free]],
      },
    ],
    r: ['go1', 'ov2', 'al1'],
    hi: ['#goals'],
  };
}
