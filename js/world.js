/*
 * A read-only model of the live portfolio, plus helpers that answer "what if" on a copy of it.
 * Renderers in compose.js read from snapshotWorld(); they never touch the dashboard state directly.
 */
function classOf(n) {
  n = n.toLowerCase();
  if (/reit|real estate|invit/.test(n)) return 4;
  if (/gold|silver|metal/.test(n)) return 2;
  if (/international|global|\bus\b|nasdaq|s&p|overseas/.test(n)) return 3;
  if (/liquid|debt|bond|duration|gilt|money market|overnight/.test(n)) return 1;
  return 0;
}
function findH(n) {
  n = n.toLowerCase();
  let r = null;
  HD.forEach((c) =>
    c.forEach((h) => {
      const x = h[0].toLowerCase();
      if (!r && (x.includes(n) || n.includes(x))) r = h;
    }),
  );
  return r;
}

/* ---- Helpers ---- */
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = (monthsFromNow) => {
  const d = new Date(
    PORTFOLIO_AS_OF.getFullYear(),
    PORTFOLIO_AS_OF.getMonth() + Math.round(monthsFromNow),
    1,
  );
  return MONTH_NAMES[d.getMonth()] + ' ' + d.getFullYear();
};
const classValue = (i) => HD[i].reduce((sum, h) => sum + h[1], 0) * 1e5;
const totalValue = () => HD.reduce((sum, c, i) => sum + classValue(i), 0);
const span = (months) => (months < 24 ? Math.round(months) + ' months' : (months / 12).toFixed(1) + ' years');
const percent = (x) => (x < 10 ? String(+x.toFixed(1)) : Math.round(x)) + '%';
const plural = (n, word) => n + ' ' + word + (n == 1 ? '' : 's');
function soon(amt) {
  const m = amt / GOAL_PLAN.Home.monthly;
  if (m < 1) return plural(Math.max(1, Math.round(m * 4.3)), 'week');
  return plural(Math.round(m), 'month');
}
const SIMPLE = (q, k, a, intent) => ({ q, a, r: [k].concat((ANS[k] ? ANS[k].r : []).slice(0, 2)), intent });

// Months until a goal finishes if the monthly saving is `pace`, scaled to what is still left to save.
function monthsToFinish(gi, pace) {
  const plan = GOAL_PLAN[GL[gi][0]];
  if (!plan || !pace) return Infinity;
  const remaining = Math.max(GT[gi] - GC[gi], 0);
  return plan.monthsAtPace * (remaining / plan.baseRemaining) * (plan.monthly / pace);
}
function goalSnapshot(gi) {
  const g = GL[gi],
    plan = GOAL_PLAN[g[0]],
    remaining = Math.max(GT[gi] - GC[gi], 0);
  return { g, plan, remaining, pct: g[3], months: monthsToFinish(gi, plan.monthly) };
}

const sumOf = (list, pick) => list.reduce((total, item) => total + pick(item), 0);

function snapshotWorld() {
  const classes = AL.map((a, i) => {
    const funds = HD[i].map((h) => ({ name: h[0], value: h[1] * 1e5, cls: i }));
    return { i, name: a[0], funds, value: sumOf(funds, (f) => f.value), gain: CLASS_GAINS[a[0]] || 0 };
  });
  const total = sumOf(classes, (c) => c.value);
  classes.forEach((c) => (c.share = (c.value / total) * 100));
  const goals = GL.map((g, i) => {
    const plan = GOAL_PLAN[g[0]];
    return {
      i,
      name: g[0],
      current: GC[i] * 1e5,
      target: GT[i] * 1e5,
      remaining: Math.max(GT[i] - GC[i], 0) * 1e5,
      progress: g[3],
      monthly: plan.monthly,
      needed: plan.needed,
      deadline: plan.deadline,
      funds: g[5].map((h) => ({ name: h[0], value: h[1] * 1e5, cls: classOf(h[0]) })),
      months: monthsToFinish(i, plan.monthly),
    };
  });
  return { total, invested: ST.inv, classes, goals, monthly: MONTHLY_INVESTING };
}

/* Scenario effects: each takes the world and returns a changed copy. Add a new "what if" by adding one here. */
const SCENARIO_EFFECTS = {
  // Shares fall by pct in the given asset classes. Goals lose the part of their money held in those classes.
  fall(world, { pct, classes = [0, 3] }) {
    const w = JSON.parse(JSON.stringify(world));
    w.classes.forEach((c) => {
      if (!classes.includes(c.i)) return;
      c.funds.forEach((f) => (f.value *= 1 - pct / 100));
      c.value = sumOf(c.funds, (f) => f.value);
    });
    w.goals.forEach((g) => {
      const lost = sumOf(
        g.funds.filter((f) => classes.includes(f.cls)),
        (f) => (f.value * pct) / 100,
      );
      g.lost = lost;
      g.current -= lost;
      g.progress = Math.round((g.current / g.target) * 100);
    });
    w.total = sumOf(w.classes, (c) => c.value);
    w.classes.forEach((c) => (c.share = (c.value / w.total) * 100));
    return w;
  },
  // A one-off amount goes into an asset class.
  lumpIntoClass(world, { amount, cls }) {
    const w = JSON.parse(JSON.stringify(world));
    w.classes[cls].value += amount;
    w.classes[cls].funds[0].value += amount;
    w.total += amount;
    w.classes.forEach((c) => (c.share = (c.value / w.total) * 100));
    return w;
  },
};
const applyScenario = (world, type, params) =>
  SCENARIO_EFFECTS[type] ? SCENARIO_EFFECTS[type](world, params) : world;
