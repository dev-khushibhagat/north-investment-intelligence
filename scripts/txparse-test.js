const assert = require('assert'), fs = require('fs'), vm = require('vm');
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync('js/txparse.js', 'utf8') + '\nthis.parseTx=parseTx;this.parseTxCsv=parseTxCsv;this.TX_TEMPLATE=TX_TEMPLATE;this.splitCsv=splitCsv;this.parseStepUp=parseStepUp;this.parseTable=parseTable;', ctx);
const P = ctx.parseTx, today = new Date(2026, 10, 30), H = ['Tata Motors', 'Tata Steel', 'Parag Parikh Flexi Cap Fund', 'Nippon India Gold ETF'];
const ok = (m) => console.log('ok  ' + m);
let t = P('bought 100 tata shares at rs40.9 rate each with 50rs gst', H, today);
assert.equal(t.type, 'buy'); assert.equal(t.qty, 100); assert.equal(t.price, 40.9); assert.equal(t.charges, 50); assert.equal(t.candidates.length, 2); assert.equal(t.date, '2026-11-30'); ok('the example sentence: 100 @ 40.9 + 50 GST, "Tata" is ambiguous between two holdings');
t = P('Bought 100 shares of Tata Motors at ₹412.50 with ₹60 brokerage yesterday', H, today);
assert.equal(t.name, 'Tata Motors'); assert.equal(t.price, 412.5); assert.equal(t.charges, 60); assert.equal(t.date, '2026-11-29'); ok('exact holding name, ₹ signs, brokerage and "yesterday"');
t = P('sold 25 units of parag parikh flexi cap at 78.4 on 3 nov', H, today);
assert.equal(t.type, 'sell'); assert.equal(t.qty, 25); assert.equal(t.name, 'Parag Parikh Flexi Cap Fund'); assert.equal(t.date, '2026-11-03'); ok('a sell on a named date, matched to the full fund name');
t = P('purchased 1,000 shares of Zomato @ 250 on Nov 12', H, today);
assert.equal(t.qty, 1000); assert.equal(t.isNew, true); assert.equal(t.name, 'Zomato'); assert.equal(t.date, '2026-11-12'); ok('thousands separators, "@", month-first date, and a new investment');
t = P('bought 10 sbi gold etf units at 62 rupees', H, today); assert.equal(t.name, 'SBI Gold ETF'); ok('new name with an uppercase abbreviation: ' + t.name);
assert.equal(P('bought 20k into my home goal', H, today), null); assert.equal(P('what if I bought 100 shares at 40?', H, today), null); assert.equal(P('how much did I invest', H, today), null); assert.equal(P('bought some tata shares', H, today), null); ok('money added to a goal, questions and incomplete sentences are not read as transactions');
t = P('bought 5 tata motors at 900 on 25 dec', H, today); assert.equal(t.date, '2025-12-25'); ok('a date later in the year means last year');
// the template itself must import cleanly
let r = ctx.parseTxCsv(ctx.TX_TEMPLATE); assert.equal(r.errors.length, 0); assert.equal(r.rows.length, 7); assert.equal(r.rows[2].charges, 50); ok('the downloadable template imports without errors');
r = ctx.parseTxCsv('Date,Scheme Name,Buy/Sell,Units,NAV\n05/04/2025,"Fund, with comma",Purchase,"1,000.5",₹12.5\n3 Nov 2025,Fund X,Redeem,10,15\n');
assert.equal(r.rows.length, 2); assert.equal(r.rows[0].name, 'Fund, with comma'); assert.equal(r.rows[0].qty, 1000.5); assert.equal(r.rows[0].date, '2025-04-05'); assert.equal(r.rows[1].date, '2025-11-03'); assert(r.errors.length == 1 && /only held/.test(r.errors[0].msg)); ok('other header names, quotes, day-first dates, ₹ signs; an impossible sell is reported');
r = ctx.parseTxCsv('Date\tType\tName\tQty\tPrice\n2025-01-01\tBuy\tFund A\t1\t10\nxx\tBuy\tFund A\t1\t10\n2025-01-02\tHold\tFund A\t1\t10'); assert.equal(r.rows.length, 1); assert.equal(r.errors.length, 2); assert(/Row 3/.test(r.errors[0].msg) && /Row 4/.test(r.errors[1].msg)); ok('tab-separated paste works and bad rows are named by row number');
assert(/could not find/.test(ctx.parseTxCsv('foo,bar\n1,2').errors[0].msg)); ok('a file with the wrong headers says which are missing');
console.log('\nall transaction-parser tests passed');
{
  const S = ctx.parseStepUp, G = ['Home', 'Wedding', 'Travel'];
  let r = S('step up my home sip by 2000', G); assert(r && r.goal == 'Home' && r.mode == 'by' && r.amount == 2000 && r.sign == 1); ok('step up by an amount');
  r = S('change wedding sip to 15k', G); assert(r.goal == 'Wedding' && r.mode == 'to' && r.amount == 15000); ok('set to an amount, with k');
  r = S('lower the travel monthly amount by 1,500', G); assert(r.goal == 'Travel' && r.sign == -1 && r.amount == 1500); ok('lower by an amount');
  r = S('increase my sip to 20000', G); assert(r && r.goal === null && r.ambiguous); ok('no goal named with several goals: asks which');
  assert.equal(S('bought 100 tata at 40 sip', G), null); assert.equal(S('how is my home goal doing', G), null); ok('buys and questions are not step-ups');
}
{
  const C = ctx.parseTxCsv;
  let r = C(ctx.TX_TEMPLATE); assert.equal(r.errors.length, 0, JSON.stringify(r.errors)); assert.equal(r.rows.length, 7); assert.equal(r.values.length, 2); assert.equal(r.rows.filter((x) => x.amountOnly).length, 3); ok('the new template reads cleanly: shares, SIP amounts and Value rows');
  r = C('Date,Type,Name,Amount\n2026-01-05,SIP,Fund A,5000\n2026-02-05,SIP,Fund A,5000\n'); assert.equal(r.rows.length, 2); assert(r.warnings.some((w) => /no Value row/.test(w))); ok('SIP with only an amount works, and warns when today\'s value is missing');
  r = C('Date,Type,Name,Quantity,Price,Amount\n2026-01-05,Buy,Fund A,10,50,\n2026-02-05,SIP,Fund A,,,5000\n'); assert(r.errors.some((e) => /one style/.test(e.msg))); ok('mixing units and amount-only rows for one fund is refused');
}

{
  const D = ctx.parseDeadline, G = ['Home', 'Wedding', 'Travel'];
  const t = (name, ok) => { if (!ok) { console.log('FAIL', name); process.exitCode = 1; } else console.log('ok  ' + name); };
  const a = D('extend my home goal deadline to March 2033', G);
  t('deadline: month and year', a && a.goal == 'Home' && a.ym == '2033-03');
  const b = D('push wedding to 2031', G);
  t('deadline: year only', b && b.goal == 'Wedding' && b.year == 2031);
  const c = D('postpone travel by 6 months', G);
  t('deadline: months', c && c.goal == 'Travel' && c.months == 6);
  t('deadline: buying is not a deadline', D('bought 2033 rupees of nifty and extend', G) === null);
  t('deadline: plain amount not a deadline', D('added 5000 to home goal', G) === null);
}
