// Tests the benchmark maths in Node: dates, returns, the label rules.
const assert = require('assert'), vm = require('vm'), fs = require('fs');
const ctx = { console, Date, Math, JSON, localStorage: { getItem: () => null, setItem() {} } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('js/bench.js', 'utf8') + '\nthis.api={cleanNavs,navAt,compareReturns,labelFor,benchKeyFor,minusYears};', ctx);
const A = ctx.api, ok = (m) => console.log('ok  ' + m);
// a daily series from 2022-12-01 to 2026-11-27 growing at a steady yearly rate, in mfapi's newest-first dd-mm-yyyy shape
function series(rate) {
  const out = [], start = Date.UTC(2022, 11, 1), end = Date.UTC(2026, 10, 27);
  for (let t = start; t <= end; t += 864e5) { const d = new Date(t), y = (t - start) / (365 * 864e5);
    out.push({ date: String(d.getUTCDate()).padStart(2, '0') + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + d.getUTCFullYear(), nav: (100 * Math.pow(1 + rate, y)).toFixed(4) }); }
  return out.reverse();
}
const nv = (r) => A.cleanNavs(series(r));
assert.equal(nv(0.1)[0][0], '2022-12-01'); ok('dates are read and sorted oldest first');
let c = A.compareReturns(nv(0.20), nv(0.12));
assert.equal(c.label, 'Ahead'); assert.equal(c.periods.length, 2); assert(Math.abs(c.periods[0].gap - 8) < 0.3, 'gap ' + c.periods[0].gap); ok('a fund 8 points ahead on 1 and 3 years is Ahead (gap ' + c.periods[0].gap.toFixed(1) + ')');
assert.equal(A.compareReturns(nv(0.05), nv(0.12)).label, 'Behind'); ok('7 points behind on both is Behind');
assert.equal(A.compareReturns(nv(0.13), nv(0.12)).label, 'In line'); ok('1 point apart is In line');
assert.equal(A.labelFor([{ years: 1, gap: -5 }, { years: 3, gap: 4 }]).label, 'Mixed'); ok('1 year behind but 3 years ahead is Mixed');
assert.equal(A.labelFor([{ years: 1, gap: -5 }]).label, 'Behind'); assert(/3-year/.test(A.labelFor([{ years: 1, gap: -5 }]).why)); ok('only one year of data still labels, and says so');
assert.equal(A.labelFor([]).label, null); ok('no usable period gives no label');
const young = nv(0.1).filter((r) => r[0] >= '2026-06-01'); assert.equal(A.compareReturns(young, nv(0.1)).label, null); ok('under a year of history gives no label');
// numbers are exactly the NAVs shown
const p = c.periods[0]; assert(Math.abs(((p.fund.to[1] / p.fund.from[1]) - 1) * 100 - p.fund.ret) < 1e-9); ok('the return equals the two NAVs on screen');
assert.equal(A.benchKeyFor({ cls: 0, name: 'Parag Parikh Flexi Cap' }), 'nifty50'); assert.equal(A.benchKeyFor({ cls: 0, name: 'Motilal Midcap 150 Index' }), 'midcap'); assert.equal(A.benchKeyFor({ cls: 2, name: 'SBI Gold' }), 'gold'); assert.equal(A.benchKeyFor({ cls: 1, name: 'Bond' }), null); assert.equal(A.benchKeyFor({ cls: 3, name: 'US Tech' }), 'intl'); ok('benchmarks match the fund type; debt and cash have none');
console.log('\nall benchmark tests passed');
