/*
 * The transaction ledger: every buy and sell, with its date, quantity, price and charges.
 * Holdings, invested amount, value, gain and XIRR are all calculated from it, so nothing is stored twice.
 * Other parts of the app still change HD (the holdings by class); syncLedger() turns any difference into a
 * dated transaction, so the ledger stays the record and HD stays a view of it.
 * Pure data and maths: nothing here touches the page.
 */
const LEDGER = []; // {id, date:'YYYY-MM-DD'|null, type:'buy'|'sell'|'open', name, cls, qty, price, charges, amount, invested, note}
const LASTP = {}; // latest price per unit by holding name, from the last transaction or one the person gives
const DAY = 864e5;
const isoDate = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const toT = (iso) => (iso ? Date.parse(iso + 'T00:00:00Z') : null);
let txSeq = 0;
const newTxId = () => 't' + Date.now().toString(36) + (txSeq++).toString(36);

/* XIRR: the yearly rate at which dated money in and out balances. Null when it cannot be worked out honestly. */
function xirr(flows) {
  const f = flows.filter((x) => x.t != null && isFinite(x.v) && x.v != 0);
  if (!f.some((x) => x.v < 0) || !f.some((x) => x.v > 0)) return null;
  const t0 = Math.min(...f.map((x) => x.t));
  if ((Math.max(...f.map((x) => x.t)) - t0) / DAY < 60) return null; // under two months, an annual rate means nothing
  const npv = (r) => f.reduce((s, x) => s + x.v / Math.pow(1 + r, (x.t - t0) / (365 * DAY)), 0);
  let lo = -0.95,
    hi = 10;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    npv(lo) * npv(mid) <= 0 ? (hi = mid) : (lo = mid);
  }
  return (lo + hi) / 2;
}

const txOrder = (a, b) => (a.date || '') < (b.date || '') ? -1 : (a.date || '') > (b.date || '') ? 1 : 0;
/* Everything the app needs to know about each holding, worked out from the ledger (average-cost method). */
function holdingsFromLedger(today) {
  const t = today || new Date(),
    byName = new Map();
  LEDGER.slice().sort(txOrder).forEach((x) => {
    if (!byName.has(x.name)) byName.set(x.name, { name: x.name, cls: x.cls, qty: 0, cost: 0, txs: [], undated: false, gainKnown: true });
    byName.get(x.name).txs.push(x);
  });
  const out = [];
  byName.forEach((h) => {
    const last = h.txs.slice().reverse().find((x) => x.type != 'open' && x.price > 0);
    h.price = LASTP[h.name] > 0 ? LASTP[h.name] : last ? last.price : 1;
    h.txs.forEach((x) => {
      if (x.type == 'open') {
        h.qty += x.amount / h.price;
        h.cost += x.invested == null ? x.amount : x.invested;
        if (x.invested == null) h.gainKnown = false;
        if (!x.date) h.undated = true;
      } else if (x.type == 'buy') {
        h.qty += x.qty;
        h.cost += x.qty * x.price + (x.charges || 0);
      } else if (h.qty > 0) {
        const frac = Math.min(1, x.qty / h.qty);
        h.cost -= h.cost * frac;
        h.qty -= x.qty;
      }
    });
    h.qty = Math.max(0, h.qty);
    h.value = h.qty * h.price;
    h.invested = Math.max(0, h.cost);
    h.avgPrice = h.qty > 0 ? h.invested / h.qty : 0;
    h.flows = holdingFlows(h, t);
    h.xirr = h.undated ? null : xirr(h.flows);
    if (h.qty > 1e-9 || h.value > 0.5) out.push(h);
  });
  return out;
}
function holdingFlows(h, t) {
  const f = [];
  h.txs.forEach((x) => {
    if (x.type == 'open') {
      if (x.date && x.invested != null) f.push({ t: toT(x.date), v: -x.invested });
    } else if (x.type == 'buy') f.push({ t: toT(x.date), v: -(x.qty * x.price + (x.charges || 0)) });
    else f.push({ t: toT(x.date), v: x.qty * x.price - (x.charges || 0) });
  });
  const now = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
  if (h.value > 0.5) f.push({ t: now, v: h.value });
  return f;
}
function portfolioXirr(hs) {
  hs = hs || holdingsFromLedger();
  if (!hs.length || hs.some((h) => h.undated || !h.gainKnown)) return null;
  return xirr(hs.flatMap((h) => h.flows));
}

/* Make HD (holdings by class, in lakh) a view of the ledger. Own portfolios also take their totals from it. */
/*
 * Which buys are SIPs. Nobody has to say: a run of at least three buys of one investment, about a month apart and about
 * the same amount, is a SIP. A buy the broker already labelled SIP counts too. One-off buys are never counted.
 */
const medianOf = (a) => { const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
function sipSeries(entries, todayIso) {
  const by = {}, out = [];
  (entries || []).filter((x) => x.type == 'buy' && x.date).forEach((x) => (by[x.name] = by[x.name] || []).push({ id: x.id, date: x.date, amt: x.qty * x.price, flagged: !!x.sip }));
  Object.keys(by).forEach((name) => {
    const b = by[name].sort((p, q) => (p.date < q.date ? -1 : p.date > q.date ? 1 : 0)), chains = [];
    let chain = [b[0]];
    for (let i = 1; i < b.length; i++) {
      const gap = daysBetween(chain[chain.length - 1].date, b[i].date), med = medianOf(chain.map((c) => c.amt));
      if (gap >= 20 && gap <= 40 && Math.abs(b[i].amt - med) <= 0.2 * med) chain.push(b[i]);
      else { chains.push(chain); chain = [b[i]]; }
    }
    chains.push(chain);
    chains.filter((c) => c.length >= 3 || (c.length >= 2 && c.every((x) => x.flagged))).forEach((c) => {
      const last = c[c.length - 1].date;
      out.push({ name, n: c.length, first: c[0].date, last, amount: Math.round(medianOf(c.slice(-6).map((x) => x.amt))), active: daysBetween(last, todayIso) <= 45, ids: c.map((x) => x.id) });
    });
  });
  return out;
}
const sipIdSet = (entries, todayIso) => new Set(sipSeries(entries, todayIso).flatMap((s) => s.ids));
/* The fixed monthly investing: what the SIPs that are still running put in each month. One-off buys are left out. */
function autoMonthly() {
  const act = sipSeries(LEDGER, isoDate(new Date())).filter((s) => s.active);
  return { amount: Math.round(act.reduce((a, s) => a + s.amount, 0) / 10) * 10, n: act.length };
}
function deriveFromLedger() {
  /* Undo a per-unit price wrongly applied to a fund that only has amounts (no units). */
  if (typeof PF !== 'undefined' && PF && PF.vsrc && typeof LEDGER !== 'undefined')
    Object.keys(PF.vsrc).forEach((n) => {
      const b = LEDGER.filter((x) => x.name == n && x.type != 'sell');
      if (PF.vsrc[n] == 'amfi' && b.length && b.every((x) => x.amt)) { delete LASTP[n]; delete PF.vsrc[n]; if (PF.vdate) delete PF.vdate[n]; }
    });
  const hs = holdingsFromLedger();
  HD.forEach((c) => (c.length = 0));
  hs.forEach((h) => HD[h.cls].push([h.name, h.value / 1e5, 0, h.gainKnown ? h.invested / 1e5 : null]));
  if (typeof ownMode == 'function' && ownMode()) {
    ST.cur = Math.round(hs.reduce((a, h) => a + h.value, 0));
    ST.inv = Math.round(hs.reduce((a, h) => a + h.invested, 0));
    PF.gainKnown = hs.every((h) => h.gainKnown);
    if (!PF.monthlyManual) {
      const am = autoMonthly();
      MONTHLY_INVESTING = am.amount;
      STATIC_STATS.monthly = am.amount ? fmt(am.amount) : '–';
      PF.sipN = am.n;
    }
  }
  const x = portfolioXirr(hs);
  STATIC_STATS.xirr = x == null ? '–' : (x * 100).toFixed(1) + '%';
}

/* Anything that changed HD directly becomes a dated transaction, so the ledger always explains the holdings. */
function syncLedger(note) {
  if (!LEDGER.length) return;
  const have = new Map(holdingsFromLedger().map((h) => [h.name, h])),
    today = isoDate(new Date());
  const seen = new Set();
  HD.forEach((c, ci) =>
    c.forEach((h) => {
      seen.add(h[0]);
      const cur = have.get(h[0]),
        want = h[1] * 1e5,
        diff = want - (cur ? cur.value : 0);
      if (Math.abs(diff) < 0.5) return;
      const price = cur ? cur.price : 1;
      if (!(h[0] in LASTP) && !cur) LASTP[h[0]] = price;
      LEDGER.push({ id: newTxId(), date: today, type: diff > 0 ? 'buy' : 'sell', name: h[0], cls: ci, qty: Math.abs(diff) / price, price, charges: 0, note: note || 'Added in the app' });
    }),
  );
  have.forEach((cur, name) => {
    if (!seen.has(name) && cur.value > 0.5)
      LEDGER.push({ id: newTxId(), date: today, type: 'sell', name, cls: cur.cls, qty: cur.qty, price: cur.price, charges: 0, note: 'Removed in the app' });
  });
}

/* A believable sample ledger: monthly buys over the last 40 months that add up to the sample holdings. */
function sampleLedger() {
  const N = 40,
    now = new Date(),
    G = [1.26, 1.08, 1.34, 1.24, 1.02],
    rows = [];
  HD.forEach((c, ci) =>
    c.forEach((h, i) => {
      const v = h[1] * 1e5,
        g = ci == 0 ? G[0] + ((i * 7) % 5) * 0.025 - 0.04 : G[ci];
      rows.push({ name: h[0], ci, v, g });
    }),
  );
  const target = ST.inv || rows.reduce((a, r) => a + r.v / r.g, 0),
    k = target / rows.reduce((a, r) => a + r.v / r.g, 0);
  rows.forEach((r) => {
    const inv = (r.v / r.g) * k,
      G2 = Math.max(0.6, r.v / inv),
      a = inv / N;
    const buys = [];
    for (let i = 0; i < N; i++) {
      const w = 2 * (1 - i / (N - 1)),
        inv1 = 1 + (G2 - 1) * w; // 1 / (price then, relative to price now)
      const d = new Date(now.getFullYear(), now.getMonth() - (N - i), 5);
      buys.push({ d, rel: Math.max(0.2, inv1) });
    }
    const P0 = 20 + ([...r.name].reduce((x, ch) => (x * 31 + ch.charCodeAt(0)) % 9973, 7) % 580);
    LASTP[r.name] = P0;
    buys.forEach((b) => LEDGER.push({ id: newTxId(), date: isoDate(b.d), type: 'buy', name: r.name, cls: r.ci, qty: (a * b.rel) / P0, price: P0 / b.rel, charges: 0, note: 'Sample transaction' }));
  });
}
function ensureLedger() {
  if (LEDGER.length || !HD.some((c) => c.length)) return;
  if (typeof ownMode == 'function' && ownMode()) ledgerFromHoldings();
  else sampleLedger();
}
/* Holdings with no purchase dates (typed in or saved by an earlier version): one opening balance each. */
function ledgerFromHoldings() {
  HD.forEach((c, ci) =>
    c.forEach((h) => LEDGER.push({ id: newTxId(), date: null, type: 'open', name: h[0], cls: ci, amount: h[1] * 1e5, invested: h[3] == null ? null : h[3] * 1e5, note: 'Opening balance' })),
  );
}

/* What the portfolio was worth, and what had been put in, at the end of a past day. Prices are the latest transaction price
   on or before that day, so the history is an estimate that sharpens with more transactions. */
function snapshotAt(iso, only) {
  const by = new Map();
  LEDGER.filter((x) => (!x.date || x.date <= iso) && (!only || x.name == only)).sort(txOrder).forEach((x) => {
    const h = by.get(x.name) || { qty: 0, cost: 0, price: LASTP[x.name] > 0 ? LASTP[x.name] : 1 };
    by.set(x.name, h);
    if (x.type == 'open') {
      h.qty += x.amount / h.price;
      h.cost += x.invested == null ? x.amount : x.invested;
    } else if (x.type == 'buy') {
      h.price = x.price;
      h.qty += x.qty;
      h.cost += x.qty * x.price + (x.charges || 0);
    } else if (h.qty > 0) {
      h.price = x.price;
      h.cost -= h.cost * Math.min(1, x.qty / h.qty);
      h.qty = Math.max(0, h.qty - x.qty);
    }
  });
  let value = 0, invested = 0;
  by.forEach((h) => { value += h.qty * h.price; invested += Math.max(0, h.cost); });
  return { value, invested };
}
