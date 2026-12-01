/*
 * Portfolio state: the sample portfolio or the person's own, how it is saved in this browser,
 * and every way the numbers can change (add money, withdraw, new goal, import holdings).
 * Nothing here touches the page except through renderAll(), so it can be tested in Node.
 * The person's own holdings never leave their browser: analytics sees counts, not names or amounts.
 */
const RISK = {
  cautious: { label: 'Cautious', mix: [25, 60, 10, 5, 0] },
  balanced: { label: 'Balanced', mix: [45, 35, 10, 10, 0] },
  growth: { label: 'Growth', mix: [60, 17, 10, 13, 0] },
}; // Equity, Debt, Metals, International, Real estate (REIT)
const PF = { mode: 'sample', age: 0, gainKnown: true, savedAt: 0, risk: 'balanced', target: RISK.balanced.mix.slice() };
const clone = (x) => JSON.parse(JSON.stringify(x));

/* Everything that makes up a portfolio, so it can be saved, undone and reset. */
function captureState() {
  return clone({
    PF,
    HD,
    LEDGER,
    LASTP,
    GL,
    GC,
    GT,
    ST,
    GOAL_PLAN,
    V,
    M,
    CHANGES,
    monthly: MONTHLY_INVESTING,
    stats: STATIC_STATS,
    asOf: PORTFOLIO_AS_OF.getTime(),
  });
}
ensureLedger();
deriveFromLedger();
const SAMPLE = captureState();

function applyState(o) {
  ['monthlyManual', 'sipN', 'vdate', 'vsrc'].forEach((k) => delete PF[k]);
  Object.assign(PF, o.PF);
  PF.todos = (o.PF && o.PF.todos) || [];
  const swap = (target, src) => (Array.isArray(target) ? target.splice(0, target.length, ...src) : null);
  swap(HD, o.HD);
  LEDGER.splice(0, LEDGER.length, ...(o.LEDGER || []));
  Object.keys(LASTP).forEach((k) => delete LASTP[k]);
  Object.assign(LASTP, o.LASTP || {});
  swap(GL, o.GL);
  swap(GC, o.GC);
  swap(GT, o.GT);
  swap(V, o.V);
  swap(M, o.M);
  swap(CHANGES, o.CHANGES);
  Object.assign(ST, o.ST);
  Object.keys(GOAL_PLAN).forEach((k) => delete GOAL_PLAN[k]);
  Object.assign(GOAL_PLAN, o.GOAL_PLAN);
  Object.assign(STATIC_STATS, o.stats);
  MONTHLY_INVESTING = o.monthly;
  PORTFOLIO_AS_OF = new Date(o.asOf);
  ensureLedger();
  rebuildGoalCues();
}

/* Goal names the question reader should recognise. The four sample goals keep their richer wording. */
const STD_CUES = {
  Travel: /travel|trip|vacation|holiday/,
  Emergency: /emergency|rainy/,
  Home: /home|house|flat|apartment|down ?payment/,
  Retirement: /retire|pension/,
};
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function rebuildGoalCues() {
  LEXICON.goals.length = 0;
  GL.forEach((g, i) => {
    const name = g[0].toLowerCase();
    const words = name.split(/\s+/).filter((w) => w.length > 3);
    const own = new RegExp([reEsc(name)].concat(words.map(reEsc)).join('|'));
    LEXICON.goals.push([STD_CUES[g[0]] || own, i]);
  });
}

/* ---------- Saving in this browser ---------- */
const storeKey = () => CONFIG.analytics.storagePrefix + 'portfolio';
function savePF() {
  if (!ownMode()) return; // the sample is never saved, so it can never overwrite someone's own holdings
  if (!Vault.unlocked()) return; // your own holdings are saved only while unlocked, and only encrypted
  PF.savedAt = Date.now();
  Vault.save(captureState());
}
function loadPF() {
  return false; // the saved portfolio is encrypted; it is opened with the passcode (see vault.js)
}
function resetPF() {
  try {
    localStorage.removeItem(storeKey());
  } catch (e) {
    /* nothing saved */
  }
  applyState(clone(SAMPLE));
}

/* ---------- Reading holdings the person pastes ---------- */
const CLASS_NAMES = ['Equity', 'Debt', 'Metals', 'International', 'Real estate (REIT)'];
/* Bank balances and physical cash are not tracked, so lines like these are skipped when someone pastes holdings. */
const BANK = /savings account|\bcash\b|bank balance|wallet|current account/i;
function classifyFund(name) {
  const n = name.toLowerCase();
  if (/\breit\b|real estate|\binvit\b/.test(n)) return 4;
  if (/gold|silver|metal|\bsgb\b/.test(n)) return 2;
  if (/international|global|\bus\b|nasdaq|s&p|overseas|world|emerging|\bfof\b.*(us|global)|feeder/.test(n)) return 3;
  if (/liquid|debt|bond|duration|gilt|money market|overnight|\bfd\b|fixed|\bppf\b|\bepf\b|credit|floater|treasury|income fund/.test(n))
    return 1;
  return 0;
}
const toNum = (n, unit) => {
  let v = parseFloat(n);
  unit = (unit || '').toLowerCase();
  if (unit == 'k' || unit == 'thousand') v *= 1e3;
  else if (/^l/.test(unit)) v *= 1e5;
  else if (/^cr/.test(unit)) v *= 1e7;
  return v;
};
/* "Name, current value, invested" per line. Commas inside numbers (2,61,000) are fine. */
function parseHoldings(text) {
  const rows = [],
    bad = [],
    skipped = [];
  String(text || '')
    .split(/\r?\n/)
    .forEach((raw) => {
      let line = raw.replace(/(\d),(?=\d)/g, '$1').trim();
      if (!line) return;
      const nums = [];
      const re = /(₹|rs\.?|inr)?\s?(\d+(?:\.\d+)?)\s?(crore|cr|lakhs?|lacs?|thousand|l|k)?\b/gi;
      let m,
        name = line;
      while ((m = re.exec(line))) {
        const v = toNum(m[2], m[3]);
        // Digits inside a fund name ("Nifty 50", "Nasdaq 100") are not amounts: an amount has a unit, a ₹, or is 1000+.
        if (v >= 1000 || m[1] || m[3]) nums.push({ v, at: m.index, len: m[0].length });
      }
      if (!nums.length) return bad.push(raw.trim());
      name = line
        .slice(0, nums[0].at)
        .replace(/[,;|\t:₹-]+$/g, '')
        .replace(/^[\s,;|\t•*\d.)-]+(?=[A-Za-z])/, '')
        .trim();
      if (name.length < 2) return bad.push(raw.trim());
      if (BANK.test(name)) return skipped.push(name);
      rows.push({ name, value: nums[0].v, invested: nums[1] ? nums[1].v : null, cls: classifyFund(name) });
    });
  return { rows, bad, skipped };
}

/* ---------- Switching to the person's own holdings ---------- */
function importHoldings(rows, opts) {
  const clean = rows.filter((r) => r.name && r.value > 0);
  if (!clean.length) return { ok: false, error: 'Add at least one holding with an amount.' };
  const now = new Date();
  HD.length = 0;
  CLASS_NAMES.forEach(() => HD.push([]));
  let cur = 0,
    inv = 0,
    known = true;
  clean.forEach((r) => {
    const exist = HD[r.cls].find((h) => h[0].toLowerCase() == r.name.toLowerCase());
    if (exist) exist[1] += r.value / 1e5;
    else HD[r.cls].push([r.name, r.value / 1e5, 0, r.invested == null ? null : r.invested / 1e5]);
    cur += r.value;
    if (r.invested == null) known = false;
    if (exist) exist[3] = exist[3] == null || r.invested == null ? null : exist[3] + r.invested / 1e5;
    inv += r.invested == null ? r.value : r.invested;
  });
  GL.length = GC.length = GT.length = 0;
  Object.keys(GOAL_PLAN).forEach((k) => delete GOAL_PLAN[k]);
  ST.cur = Math.round(cur);
  ST.inv = Math.round(inv);
  MONTHLY_INVESTING = Math.max(0, Math.round(opts.monthly || 0));
  PF.monthlyManual = true; // pasted holdings have no dates, so the monthly figure is what the person typed
  STATIC_STATS.monthly = MONTHLY_INVESTING ? fmt(MONTHLY_INVESTING) : '–';
  STATIC_STATS.xirr = '–';
  PORTFOLIO_AS_OF = new Date(now.getFullYear(), now.getMonth(), 1);
  const label = now.getDate() + ' ' + MONTH_NAMES[now.getMonth()];
  V.splice(0, V.length, +(cur / 1e5).toFixed(2));
  M.splice(0, M.length, label);
  CHANGES.length = 0;
  CHANGES.push({
    id: 'u' + Date.now(),
    title: 'Portfolio set up',
    text: `${clean.length} holding${clean.length == 1 ? '' : 's'} added.`,
    effect: 'Effect: everything on this page now reflects your numbers',
  });
  Object.assign(PF, { mode: 'mine', gainKnown: known, age: opts.age || 0 });
  LEDGER.length = 0;
  Object.keys(LASTP).forEach((k) => delete LASTP[k]);
  ledgerFromHoldings();
  deriveFromLedger();
  rebuildGoalCues();
  return { ok: true, count: clean.length };
}

/* ---------- Goals ---------- */
const monthLabel2 = (y, m) => MONTH_NAMES[m] + ' ' + y;
function monthsToDate(ym) {
  const m = /^(\d{4})-(\d{2})$/.exec(ym || '');
  if (!m) return NaN;
  return (+m[1] - PORTFOLIO_AS_OF.getFullYear()) * 12 + (+m[2] - 1 - PORTFOLIO_AS_OF.getMonth());
}
const growth = (n) => {
  const r = ASSUMED_RETURN / 12;
  return { grow: Math.pow(1 + r, n), annuity: (Math.pow(1 + r, n) - 1) / r };
};
function monthsAtMonthly(saved, target, monthly) {
  if (saved >= target) return 0;
  for (let n = 1; n <= 600; n++) {
    const g = growth(n);
    if (saved * g.grow + monthly * g.annuity >= target) return n;
  }
  return 600;
}
function addGoal(o) {
  const name = String(o.name || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2) return { ok: false, error: 'Give the goal a name.' };
  if (GL.some((g) => g[0].toLowerCase() == name.toLowerCase()))
    return { ok: false, error: 'You already have a goal with that name.' };
  const target = +o.target,
    saved = Math.max(0, +o.saved || 0),
    monthly = +o.monthly;
  if (!(target >= 10000)) return { ok: false, error: 'The target should be at least ₹10,000.' };
  if (saved >= target) return { ok: false, error: 'The amount already saved is at or above the target.' };
  if (!(monthly >= 500)) return { ok: false, error: 'Monthly saving should be at least ₹500.' };
  const n = monthsToDate(o.date);
  if (!(n >= 1)) return { ok: false, error: 'Pick a target month in the future.' };
  const fund = o.fund ? findH(o.fund) : null;
  if (saved > 0 && !fund) return { ok: false, error: 'Choose which holding the saved money sits in.' };
  if (fund && saved / 1e5 > fund[1] + 1e-9) return { ok: false, error: 'That holding is worth less than the amount you set aside.' };
  const g = growth(n);
  const needed = Math.max(0, (target - saved * g.grow) / g.annuity);
  const [y, mo] = o.date.split('-').map(Number);
  const deadline = monthLabel2(y, mo - 1);
  GL.push([name, fmtL(saved).replace('₹', ''), fmtL(target).replace('₹', ''), 0, deadline, fund ? [[fund[0], saved / 1e5, 0]] : []]);
  GC.push(saved / 1e5);
  GT.push(target / 1e5);
  GOAL_PLAN[name] = {
    monthly,
    monthsAtPace: monthsAtMonthly(saved, target, monthly),
    needed: Math.round(needed / 100) * 100,
    baseRemaining: (target - saved) / 1e5,
    deadline,
  };
  rebuildGoalCues();
  const behind = needed > monthly;
  CHANGES.unshift({
    id: 'u' + Date.now(),
    title: `New goal: ${name}`,
    text: `${fmt(target)} by ${deadline}, saving ${fmt(monthly)} a month.`,
    effect: behind
      ? `Effect: needs about ${fmt(Math.round(needed / 100) * 100)} a month to finish on time, so it starts behind`
      : 'Effect: your monthly saving is enough to finish on time',
  });
  return { ok: true, index: GL.length - 1, needed, behind };
}

/* ---------- Money out ---------- */
function withdrawMoney(o) {
  const amt = +o.amount;
  if (!(amt >= 100)) return { ok: false, error: 'Enter an amount.' };
  const f = findH(o.fund || '');
  if (!f) return { ok: false, error: 'Choose a holding to take it from.' };
  if (amt / 1e5 > f[1] + 1e-9) return { ok: false, error: `${f[0]} is worth ${fmt(f[1] * 1e5)}. You can't take out more than that.` };
  const before = ST.cur;
  if (f[3] != null && f[1] > 0) f[3] = Math.max(0, f[3] * (1 - amt / 1e5 / f[1]));
  f[1] = Math.max(0, f[1] - amt / 1e5);
  let from = null;
  if (o.gi >= 0 && GL[o.gi]) {
    const h = GL[o.gi][5].find((x) => x[0] == f[0]);
    if (h) {
      const take = Math.min(h[1], amt / 1e5);
      h[1] -= take;
      GC[o.gi] = Math.max(0, GC[o.gi] - take);
      from = GL[o.gi][0];
    }
  }
  // Money leaving a holding that goals depend on can't leave those goals holding more than the fund now has.
  GL.forEach((g, i) =>
    g[5].forEach((h) => {
      const fh = findH(h[0]);
      if (fh && fh[0] == f[0] && h[1] > fh[1]) {
        GC[i] = Math.max(0, GC[i] - (h[1] - fh[1]));
        h[1] = fh[1];
      }
    }),
  );
  const invOut = before ? (amt * ST.inv) / before : amt;
  ST.cur = Math.max(0, ST.cur - amt);
  ST.inv = Math.max(0, ST.inv - invOut);
  HD.forEach((c) => {
    for (let i = c.length - 1; i >= 0; i--) if (c[i][1] <= 1e-5) c.splice(i, 1);
  });
  CHANGES.unshift({
    id: 'u' + Date.now(),
    title: `Took out ${fmt(amt)}`,
    text: `From ${f[0]}${from ? ' (counted against ' + from + ')' : ''}.`,
    effect: `Effect: portfolio is now ${fmt(ST.cur)}`,
  });
  return { ok: true, fund: f[0], goal: from };
}

/* The funds a person can pick from, in a stable order. */
const fundList = () => HD.flat().map((h) => h[0]);

/* The suggested questions for someone's own portfolio. Each is answered by the engine from their numbers. */
function ownQuestions() {
  const w = snapshotWorld();
  const topClass = w.classes.slice().sort((a, b) => b.value - a.value)[0];
  const topFund = w.classes.flatMap((c) => c.funds).sort((a, b) => b.value - a.value)[0];
  const goal = GL.length ? GL[0][0] : null;
  return {
    'Portfolio Overview': ['What is my portfolio worth?', 'If I suddenly needed ₹1 lakh, where could it come from?'],
    'Where My Money Is': ["What's my biggest holding?", `How much of my portfolio is in ${topClass ? topClass.name.toLowerCase() : 'equity'}?`],
    'My Goals': goal
      ? [`Will I reach my ${goal} goal in time?`, `What if I add 5000 a month to ${goal}?`]
      : ['If I save 20000 a month for 5 years, what would I have?', 'What if the market falls 20%?'],
    'What’s Changed': ['If I invest 10000 a month for 10 years, what happens?', 'What if I take out 5000 a month for 5 years?'],
    'Portfolio Journey': [topFund ? `How is my ${topFund.name} doing?` : "What's my biggest holding?", 'For my age, what mix of equity, gold and debt should I keep?'],
  };
}

/* ---------- Target mix ---------- */
function setTarget(risk, mix) {
  const m = mix || (RISK[risk] && RISK[risk].mix);
  if (!m || m.length != 5 || m.some((x) => !(x >= 0 && x <= 100))) return { ok: false, error: 'Each percentage should be between 0 and 100.' };
  const sum = m.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 100) > 0.5) return { ok: false, error: `The five percentages add up to ${Math.round(sum)}. They should add up to 100.` };
  PF.risk = RISK[risk] ? risk : 'custom';
  PF.target = m.map(Number);
  return { ok: true };
}
const DRIFT = 5; // points either side of the target before it is worth a look
function mixStatus() {
  const w = snapshotWorld();
  return w.classes.map((c, i) => ({ i, name: c.name, share: c.share, value: c.value, target: PF.target[i], drift: c.share - PF.target[i], off: Math.abs(c.share - PF.target[i]) > DRIFT })).concat([]).map((x) => ({ ...x, total: w.total }));
}
/* Two ways back to the target, as arithmetic on the person's own target. */
function rebalanceOptions() {
  const rows = mixStatus(),
    T = rows[0] ? rows[0].total : 0;
  if (!T) return null;
  const gap = rows.map((r) => ({ name: r.name, i: r.i, delta: (r.target / 100) * T - r.value })); // + means below target
  const over = gap.filter((g) => g.delta < -1).map((g) => ({ ...g, amt: -g.delta })).sort((a, b) => b.amt - a.amt),
    under = gap.filter((g) => g.delta > 1).map((g) => ({ ...g, amt: g.delta })).sort((a, b) => b.amt - a.amt);
  const moves = [];
  const o = over.map((x) => ({ ...x })),
    u = under.map((x) => ({ ...x }));
  while (o.length && u.length) {
    const a = o[0],
      b = u[0],
      amt = Math.min(a.amt, b.amt);
    if (amt >= 500) moves.push({ from: a.name, to: b.name, amt });
    a.amt -= amt;
    b.amt -= amt;
    if (a.amt < 1) o.shift();
    if (b.amt < 1) u.shift();
  }
  // add only: grow the total until the most over-weight class sits at its target share
  const need = rows.filter((r) => r.target > 0).map((r) => r.value / (r.target / 100)),
    T2 = Math.max(T, ...need);
  const adds = rows.map((r) => ({ name: r.name, amt: Math.max(0, (r.target / 100) * T2 - r.value) })).filter((a) => a.amt >= 500);
  return { moves, adds, addTotal: T2 - T };
}

/* Use the monthly money you already invest: what to pause, how much goes where, and for how many months. */
function monthlyRebalance(maxMonths) {
  const rows = mixStatus(), T = rows[0] ? rows[0].total : 0, M = MONTHLY_INVESTING || 0;
  if (!T || !(M > 0)) return null;
  const V = rows.map((r) => r.value), tg = rows.map((r) => r.target / 100), tgS = tg.reduce((a, b) => a + b, 0) || 1;
  const within = (V, t) => V.every((v, i) => Math.abs((v / t) * 100 - rows[i].target) <= DRIFT);
  /* What you usually put in each month, by type: from your running SIPs, else in proportion to what you hold. */
  const usual = rows.map(() => 0), today = isoDate(new Date());
  try { sipSeries(LEDGER, today).filter((x) => x.active).forEach((x) => { const e = LEDGER.find((l) => l.name == x.name); if (e && usual[e.cls] != null) usual[e.cls] += x.amount; }); } catch (e) {}
  if (!usual.some((x) => x > 0)) rows.forEach((r, i) => (usual[i] = (M * r.share) / 100));
  let first = null, n = 0, t = T;
  if (within(V, t)) return { ok: true, M, rows, usual, first: null, months: 0, converged: true };
  const cap = maxMonths || 60;
  while (n < cap && !within(V, t)) {
    const need = V.map((v, i) => Math.max(0, tg[i] * (t + M) - v)), S = need.reduce((a, b) => a + b, 0);
    const alloc = need.map((x, i) => (S >= M ? (x * M) / S : x + ((M - S) * tg[i]) / tgS));
    if (!n) first = alloc.slice();
    alloc.forEach((a, i) => (V[i] += a));
    t += M;
    n++;
  }
  return { ok: true, M, rows, usual, first, months: n, converged: within(V, t) };
}

/* ---------- Editing and removing goals ---------- */
const ymNowS = () => new Date().toISOString().slice(0, 7);
function sipHist(name) {
  const p = GOAL_PLAN[name];
  if (!p) return [];
  if (!p.hist || !p.hist.length) p.hist = [{ ym: ymNowS(), monthly: p.monthly || 0, note: 'Starting amount' }];
  return p.hist;
}
/* Each fund in a goal takes a share of the monthly amount, in proportion to what it holds now. */
function splitMonthly(i, monthly) {
  const hs = GL[i][5].filter((h) => h[1] > 0), tot = hs.reduce((a, h) => a + h[1], 0);
  return tot ? hs.map((h) => ({ name: h[0], amt: Math.round(((monthly * h[1]) / tot) / 100) * 100 })) : [];
}
function editGoal(i, o) {
  if (!GL[i]) return { ok: false, error: 'That goal is no longer there.' };
  const target = +o.target,
    monthly = +o.monthly,
    saved = GC[i] * 1e5;
  if (!(target >= 10000)) return { ok: false, error: 'The target should be at least ₹10,000.' };
  if (saved >= target) return { ok: false, error: 'You have already saved at least that much, so the target should be higher.' };
  if (!(monthly >= 500)) return { ok: false, error: 'Monthly saving should be at least ₹500.' };
  const n = monthsToDate(o.date);
  if (!(n >= 1)) return { ok: false, error: 'Pick a target month in the future.' };
  const g = growth(n),
    needed = Math.max(0, (target - saved * g.grow) / g.annuity),
    [y, mo] = o.date.split('-').map(Number),
    name = GL[i][0];
  GL[i][2] = fmtL(target).replace('₹', '');
  GL[i][4] = monthLabel2(y, mo - 1);
  GT[i] = target / 1e5;
  const oldM = (GOAL_PLAN[name] || {}).monthly || 0;
  sipHist(name);
  let hid = null;
  if (Math.round(oldM) != Math.round(monthly)) {
    hid = 'h' + Date.now();
    GOAL_PLAN[name].hist.push({ id: hid, ym: ymNowS(), monthly, was: oldM, done: false });
    if (typeof addReminder == 'function' && o.remind !== false) {
      const sp = splitMonthly(i, monthly);
      addReminder(`${monthly > oldM ? 'Raise' : 'Lower'} the monthly amount for ${name} to ${fmt(monthly)} in your broker or fund app.`, 'step-up', { lines: sp.length > 1 ? sp.map((x) => `${x.name}: ${fmt(x.amt)} a month`) : sp.length ? [`Put it all in ${sp[0].name}`] : [], hid, goal: name });
    }
  }
  GOAL_PLAN[name] = { ...GOAL_PLAN[name], monthly, monthsAtPace: monthsAtMonthly(saved, target, monthly), needed: Math.round(needed / 100) * 100, baseRemaining: (target - saved) / 1e5, deadline: GL[i][4] };
  CHANGES.unshift({ id: 'u' + Date.now(), title: `Edited goal: ${name}`, text: `${fmt(target)} by ${GL[i][4]}, saving ${fmt(monthly)} a month.`, effect: needed > monthly ? `Effect: needs about ${fmt(Math.round(needed / 100) * 100)} a month, so it is behind` : 'Effect: your monthly saving is enough to finish on time' });
  return { ok: true, behind: needed > monthly, needed, changed: hid != null };
}
function deleteGoal(i) {
  if (!GL[i]) return { ok: false };
  const name = GL[i][0];
  GL.splice(i, 1);
  GC.splice(i, 1);
  GT.splice(i, 1);
  delete GOAL_PLAN[name];
  rebuildGoalCues();
  CHANGES.unshift({ id: 'u' + Date.now(), title: `Removed goal: ${name}`, text: 'The money stays in your investments.', effect: 'Effect: nothing was sold' });
  return { ok: true };
}

/* ---------- Import a full history of buys and sells ---------- */
/* Add orders from a newer file to what is already here. Orders already present (same investment, day, side, units, price) are skipped. */
function mergeTransactions(rows, values) {
  const key = (x) => [normName(x.name), x.date, x.type, +(+x.qty).toFixed(3), +(+x.price).toFixed(2)].join('|');
  const have = new Set(LEDGER.filter((x) => x.date).map(key));
  const nameFor = {};
  holdingsFromLedger().forEach((h) => (nameFor[normName(h.name)] = h.name));
  let added = 0, skipped = 0;
  rows.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).forEach((r) => {
    const k = key(r);
    if (have.has(k)) return void skipped++;
    have.add(k);
    const nm = nameFor[normName(r.name)] || r.name;
    nameFor[normName(r.name)] = nm;
    const ex = LEDGER.find((x) => x.name == nm);
    LEDGER.push({ id: newTxId(), date: r.date, type: r.type, name: nm, cls: ex ? ex.cls : classifyFund(nm), qty: r.qty, price: r.price, charges: r.charges || 0, ...(r.amountOnly ? { amt: true } : {}), ...(r.sip ? { sip: true } : {}), note: 'Imported from your file' });
    const last = LEDGER.filter((x) => x.name == nm && x.date).reduce((m, x) => (x.date > m ? x.date : m), '');
    if (r.date >= last && !r.amountOnly) LASTP[nm] = r.price;
    added++;
  });
  deriveFromLedger();
  const v = applyValues(values || []);
  CHANGES.unshift({ id: 'u' + Date.now(), title: `Added ${added} order${added == 1 ? '' : 's'} from your file`, text: skipped ? `${skipped} were already there and were skipped.` : 'None were there already.', effect: `Effect: portfolio is now ${fmt(ST.cur)}` });
  return { ok: true, added, skipped, valued: v.n };
}
/* Today's values from a holdings statement: sets each matching investment's latest price (value / units held). */
function applyValues(values) {
  let n = 0;
  const hs = holdingsFromLedger();
  PF.vdate = { ...(PF.vdate || {}) };
  (values || []).forEach((v) => {
    const h = hs.find((x) => normName(x.name) == normName(v.name));
    if (h && h.qty > 1e-9 && v.value > 0) { LASTP[h.name] = v.value / h.qty; PF.vdate[h.name] = isoDate(new Date()); PF.vsrc = { ...(PF.vsrc || {}), [h.name]: 'file' }; n++; }
  });
  deriveFromLedger();
  return { n, total: (values || []).length };
}
function importTransactions(rows, opts, values) {
  if (!rows || !rows.length) return { ok: false, error: 'There are no transactions to import.' };
  HD.length = 0;
  CLASS_NAMES.forEach(() => HD.push([]));
  GL.length = GC.length = GT.length = 0;
  Object.keys(GOAL_PLAN).forEach((k) => delete GOAL_PLAN[k]);
  LEDGER.length = 0;
  Object.keys(LASTP).forEach((k) => delete LASTP[k]);
  const canon = {},
    latest = {};
  rows.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).forEach((r) => {
    const k = normName(r.name);
    canon[k] = canon[k] || r.name;
    LEDGER.push({ id: newTxId(), date: r.date, type: r.type, name: canon[k], cls: classifyFund(canon[k]), qty: r.qty, price: r.price, charges: r.charges || 0, ...(r.amountOnly ? { amt: true } : {}), ...(r.sip ? { sip: true } : {}), note: 'Imported from your file' });
    latest[canon[k]] = r.price;
  });
  Object.assign(LASTP, latest);
  /* Today's value of a whole holding, from a Value row, sets the latest price: value divided by the units held. */
  (values || []).slice().sort((a, b) => ((a.date || '9') < (b.date || '9') ? -1 : 1)).forEach((v) => {
    const nm = canon[normName(v.name)];
    if (!nm) return;
    const held = LEDGER.filter((x) => x.name == nm).reduce((a, x) => a + (x.type == 'buy' ? x.qty : x.type == 'sell' ? -x.qty : 0), 0);
    if (held > 1e-9) LASTP[nm] = v.value / held;
  });
  Object.assign(PF, { mode: 'mine', gainKnown: true, age: (opts && opts.age) || 0 });
  deriveFromLedger();
  const now = new Date();
  const given = opts && opts.monthly !== undefined && opts.monthly !== null && opts.monthly !== '' && opts.monthly >= 0;
  PF.monthlyManual = !!given;
  if (given) {
    MONTHLY_INVESTING = Math.round(opts.monthly);
    STATIC_STATS.monthly = MONTHLY_INVESTING ? fmt(MONTHLY_INVESTING) : '–';
  } else deriveFromLedger();
  PORTFOLIO_AS_OF = new Date(now.getFullYear(), now.getMonth(), 1);
  V.splice(0, V.length, +(ST.cur / 1e5).toFixed(2));
  M.splice(0, M.length, now.getDate() + ' ' + MONTH_NAMES[now.getMonth()]);
  CHANGES.length = 0;
  CHANGES.push({ id: 'u' + Date.now(), title: 'Portfolio set up', text: `${rows.length} transactions imported from your file.`, effect: 'Effect: everything on these pages now reflects your numbers' });
  rebuildGoalCues();
  return { ok: true, count: rows.length, investments: new Set(rows.map((r) => normName(r.name))).size, monthly: MONTHLY_INVESTING };
}
