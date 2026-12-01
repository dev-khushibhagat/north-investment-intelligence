// Tests the ledger in Node: XIRR against known answers, holdings from transactions, sync with HD.
const assert = require('assert'), vm = require('vm'), fs = require('fs');
const ctx = { console, Date, Math, JSON, CONFIG: { analytics: { storagePrefix: 'rq_' } },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { querySelector: () => null, querySelectorAll: () => [] } };
vm.createContext(ctx);
const files = ['utils', 'portfolioData', 'ledger'];
vm.runInContext(files.map((f) => fs.readFileSync(`js/${f}.js`, 'utf8')).join('\n') + '\nthis.api={xirr,LEDGER,LASTP,HD,ST,STATIC_STATS,holdingsFromLedger,portfolioXirr,deriveFromLedger,syncLedger,sampleLedger,ensureLedger,toT};', ctx);
const A = ctx.api, ok = (m) => console.log('ok  ' + m);
const near = (a, b, tol, m) => assert(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`);

// XIRR: 1,00,000 in, 1,10,000 out exactly one year later is 10%
near(A.xirr([{ t: A.toT('2025-01-01'), v: -100000 }, { t: A.toT('2026-01-01'), v: 110000 }]), 0.10, 0.0005, 'one-year 10%'); ok('xirr: ₹1L becoming ₹1.1L in a year is 10%');
// monthly SIP of 10,000 for 12 months, worth 1.3L a year after the first: well above the 8% simple view
const fl = []; for (let m = 0; m < 12; m++) fl.push({ t: A.toT(`2025-${String(m + 1).padStart(2, '0')}-01`), v: -10000 });
fl.push({ t: A.toT('2026-01-01'), v: 130000 });
const x = A.xirr(fl); assert(x > 0.14 && x < 0.2, 'sip xirr ' + x); ok('xirr: a monthly SIP gives about ' + (x * 100).toFixed(1) + '% against 8.3% simple');
assert.equal(A.xirr([{ t: 0, v: -1 }]), null); assert.equal(A.xirr([{ t: A.toT('2026-01-01'), v: -100 }, { t: A.toT('2026-01-20'), v: 120 }]), null); ok('xirr: refuses a single flow and under two months');
// loss
near(A.xirr([{ t: A.toT('2024-01-01'), v: -100000 }, { t: A.toT('2026-01-01'), v: 81000 }]), -0.10, 0.002, 'loss'); ok('xirr: a loss comes out negative');

// sample ledger reproduces the sample holdings and invested total
const before = JSON.stringify(A.HD.map((c) => c.map((h) => [h[0], h[1]]))), inv0 = A.ST.inv, cur0 = A.ST.cur;
A.ensureLedger(); assert(A.LEDGER.length > 100);
const hs = A.holdingsFromLedger();
assert.equal(hs.length, 14);
hs.forEach((h) => { const want = A.HD.flat().find((r) => r[0] == h.name)[1] * 1e5; near(h.value, want, 1, h.name); });
near(hs.reduce((a, h) => a + h.invested, 0), inv0, 5, 'invested total'); ok('sample ledger adds up to the sample holdings and invested total');
const px = A.portfolioXirr(hs); assert(px > 0.05 && px < 0.35, 'sample xirr ' + px); ok('sample portfolio XIRR is ' + (px * 100).toFixed(1) + '%');
A.deriveFromLedger(); assert.equal(JSON.stringify(A.HD.map((c) => c.map((h) => [h[0], h[1]]))).length > 10, true); assert.equal(A.ST.inv, inv0); assert.equal(A.ST.cur, cur0); ok('deriving holdings leaves sample totals alone');
near(JSON.parse(before).flat().reduce((a, r) => a + r[1], 0), A.HD.flat().reduce((a, r) => a + r[1], 0), 1e-6, 'HD preserved'); 

// a change to HD becomes a dated transaction
const n0 = A.LEDGER.length; A.HD[0][0][1] += 0.2; A.syncLedger(); assert.equal(A.LEDGER.length, n0 + 1);
const t = A.LEDGER[A.LEDGER.length - 1]; assert(t.type == 'buy' && Math.abs(t.qty * t.price - 20000) < 1 && /^\d{4}-\d\d-\d\d$/.test(t.date)); ok('money added becomes a dated buy of the right amount');
A.HD[0][0][1] -= 0.1; A.syncLedger(); assert.equal(A.LEDGER[A.LEDGER.length - 1].type, 'sell'); ok('money taken out becomes a sell');
const h0 = A.holdingsFromLedger().find((h) => h.name == A.HD[0][0][0]); near(h0.value, A.HD[0][0][1] * 1e5, 1, 'value after sync');

// own holdings with no dates: value known, XIRR honestly unavailable
A.LEDGER.length = 0;
A.LEDGER.push({ id: 'a', date: null, type: 'open', name: 'X Fund', cls: 0, amount: 100000, invested: 80000, note: 'Opening balance' });
let h = A.holdingsFromLedger()[0]; assert.equal(h.xirr, null); near(h.value, 100000, 0.01, 'v'); near(h.invested, 80000, 0.01, 'i'); assert.equal(A.portfolioXirr(), null); ok('undated holdings show value and gain but no XIRR');
// then a dated buy with a real price rescales the opening balance to the new price
A.LEDGER.push({ id: 'b', date: '2026-10-01', type: 'buy', name: 'X Fund', cls: 0, qty: 10, price: 50, charges: 5 });
A.LASTP['X Fund'] = 50; h = A.holdingsFromLedger()[0]; near(h.qty, 100000 / 50 + 10, 1e-6, 'qty'); near(h.invested, 80000 + 505, 1e-6, 'cost'); ok('a real-price buy after an opening balance keeps quantity and cost right');
// average cost on a sell
A.LEDGER.length = 0; A.LASTP['Y'] = 20;
A.LEDGER.push({ id: 'c', date: '2025-01-01', type: 'buy', name: 'Y', cls: 0, qty: 100, price: 10, charges: 0 }, { id: 'd', date: '2025-06-01', type: 'sell', name: 'Y', cls: 0, qty: 40, price: 15, charges: 0 });
h = A.holdingsFromLedger()[0]; near(h.qty, 60, 1e-9, 'qty'); near(h.invested, 600, 1e-9, 'avg-cost'); near(h.value, 1200, 1e-9, 'value'); assert(h.xirr > 0); ok('a sell uses average cost: 60 units left at cost ₹600');
console.log('\nall ledger tests passed');
