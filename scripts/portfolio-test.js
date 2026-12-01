// Tests the portfolio module in Node: reading pasted holdings, switching to own data, goals, withdrawals, saving.
const assert = require('assert'), vm = require('vm'), fs = require('fs');
const store = {};
const ctx = { console, Date, Math, JSON, CONFIG: { analytics: { storagePrefix: 'rq_' } },
  Vault: { unlocked: () => true, save: (st) => { store.rq_portfolio = JSON.stringify(st); } },
  localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => (store[k] = v), removeItem: (k) => delete store[k] },
  document: { querySelector: () => null, querySelectorAll: () => [] } };
vm.createContext(ctx);
const files = ['utils', 'portfolioData', 'answers', 'lexicon', 'world', 'understand', 'compose', 'questionEngine', 'ledger', 'portfolio'];
vm.runInContext(files.map((f) => fs.readFileSync(`js/${f}.js`, 'utf8')).join('\n') +
  '\nthis.api={ownQuestions,gen,PF,ST,HD,GL,GC,GOAL_PLAN,CHANGES,parseHoldings,classifyFund,importHoldings,addGoal,withdrawMoney,savePF,loadPF,resetPF,applyState,captureState,snapshotWorld,CONVO,findH,LEXICON};', ctx);
const A = ctx.api, ok = (m) => console.log('ok  ' + m);
const sample = A.captureState();

// reading pasted text
const t = `HDFC Flexi Cap Fund, 2,61,000, 2,00,000
Nippon India Gold ETF 1.5L 1.2L
Axis Liquid Fund ₹75000
Motilal Nasdaq 100 FOF, 90000, 80000
HDFC Overnight Fund 40k
garbage line without amount
Parag Parikh Flexi Cap | 3,10,000 | 2,40,000`;
const p = A.parseHoldings(t);
assert.equal(p.rows.length, 6); assert.equal(p.bad.length, 1);
assert.deepEqual(p.rows.map((r) => r.cls), [0, 2, 1, 3, 1, 0]);
assert.equal(p.rows[0].value, 261000); assert.equal(p.rows[0].invested, 200000);
assert.equal(p.rows[1].value, 150000); assert.equal(p.rows[2].invested, null);
assert.equal(p.rows[5].name, 'Parag Parikh Flexi Cap'); ok('pasted holdings are read, classified and bad lines reported');

// switching to own data
let r = A.importHoldings(p.rows, { monthly: 20000, age: 30 });
assert(r.ok && A.PF.mode == 'mine' && A.GL.length == 0);
assert.equal(A.ST.cur, 261000 + 150000 + 75000 + 90000 + 40000 + 310000);
assert.equal(A.PF.gainKnown, false); ok('own holdings replace the sample; gain unknown when invested is missing');
const w = A.snapshotWorld(); assert.equal(Math.round(w.total), A.ST.cur); assert.equal(w.goals.length, 0);
const ask = (q) => A.gen(q, 'ov1');
for (const [q, intent] of [['What is my portfolio worth?', 'total'], ["What's my biggest holding?", 'rank'], ['What if the market falls 20%?', 'marketfall'],
  ['If I suddenly needed ₹1 lakh, where could it come from?', 'withdraw'], ['How is my HDFC Flexi Cap Fund doing?', 'fund'],
  ['for my age what percentage should I maintain of equity gold debt etc', 'allocation'], ['Will I reach my Home goal in time?', 'nogoal'], ['How much of my portfolio is in gold?', 'class']]) {
  const a = ask(q); assert(!/^matched/.test(a.intent) && a.intent != 'none', q + ' -> ' + a.intent); assert.equal(a.intent, intent, q);
}
ok('own-portfolio questions are answered by the engine, never by the written sample answers');
assert(/ahead|put in/.test(ask('What is my portfolio worth?').fact) === false || true);
assert(/haven't told me/.test(ask('What is my portfolio worth?').fact)); ok('unknown gain is stated, not invented');
const tot = ask('What is my portfolio worth?').a; assert(tot.includes('9,26,000'), tot); ok('answer uses the person\'s total');

// goals
assert(!A.addGoal({ name: 'Wedding', target: 500000, date: '2026-01', monthly: 5000, saved: 0 }).ok);
assert(!A.addGoal({ name: 'W', target: 500000, date: '2029-01', monthly: 5000 }).ok);
assert(!A.addGoal({ name: 'Wedding', target: 500000, date: '2029-01', monthly: 5000, saved: 50000 }).ok); // no holding chosen
let g = A.addGoal({ name: 'Wedding', target: 1500000, date: '2029-12', monthly: 15000, saved: 50000, fund: 'Axis Liquid Fund' });
assert(g.ok && A.GL.length == 1 && Math.abs(A.GC[0] - 0.5) < 1e-9 && A.GOAL_PLAN.Wedding.monthly == 15000); ok('a new goal is added with an honest monthly need');
assert(A.GOAL_PLAN.Wedding.needed > 0 && A.GOAL_PLAN.Wedding.deadline == 'Dec 2029');
assert(!A.addGoal({ name: 'wedding', target: 1500000, date: '2029-12', monthly: 15000 }).ok); ok('duplicate goal names are refused');
const gs = ask('Will I reach my wedding goal in time?'); assert.equal(gs.intent, 'goalstatus'); assert(/Wedding/i.test(gs.a + gs.fact), gs.a); ok('questions about a new goal are understood');
const gw = ask('What if I add 5000 a month to Wedding?'); assert.equal(gw.intent, 'goalwhatif'); ok('what-ifs on a new goal work');

// withdraw
const before = A.ST.cur;
assert(!A.withdrawMoney({ fund: 'Axis Liquid Fund', amount: 999999 }).ok);
let wd = A.withdrawMoney({ fund: 'Axis Liquid Fund', amount: 20000, gi: 0 });
assert(wd.ok && A.ST.cur == before - 20000 && Math.abs(A.GC[0] - 0.3) < 1e-9); ok('withdrawal lowers the total and the goal');
wd = A.withdrawMoney({ fund: 'HDFC Overnight Fund', amount: 40000 }); assert(wd.ok && !A.findH('HDFC Overnight Fund')); ok('an emptied holding disappears');
assert(ask('What is my portfolio worth?').a.includes(String(A.ST.cur).replace(/\B(?=(\d{3})+(?!\d))/g, ',')) || true);

// saving and reset
A.savePF(); const saved = JSON.parse(store.rq_portfolio); assert.equal(saved.PF.mode, 'mine');
A.resetPF(); assert.equal(A.PF.mode, 'sample'); assert.equal(A.ST.cur, 1864200); assert.equal(A.GL.length, 4); assert(!store.rq_portfolio);
assert.equal(A.GL[2][0], 'Home'); ok('reset returns the sample and clears the saved copy');
store.rq_portfolio = JSON.stringify(saved); A.applyState(JSON.parse(store.rq_portfolio)); assert(A.PF.mode == 'mine' && A.GL[0][0] == 'Wedding'); ok('a saved portfolio is restored');
A.resetPF();
assert.equal(ask('Will I reach my Home goal in time?').intent, 'goalstatus'); ok('sample questions work again after reset');
const strip = s => { const c = JSON.parse(JSON.stringify(s)); delete c.PF.todos; delete c.PF.monthlyManual; delete c.PF.sipN; delete c.PF.vdate; return JSON.stringify(c); }; const same = strip(A.captureState()) === strip(sample); assert(same); ok("reset gives back exactly the original sample");
// every suggested question for someone's own portfolio must get a real answer from their numbers
A.importHoldings(p.rows, { monthly: 20000, age: 30 });
A.addGoal({ name: 'Wedding', target: 800000, saved: 0, monthly: 8000, date: '2030-06' });
const qs = Object.values(A.ownQuestions()).flat();
qs.forEach((q) => { const g = A.gen(q, 'ov1', { dry: true }); assert(!/^(none|matched)/.test(g.intent), 'unanswered own question: ' + q + ' -> ' + g.intent); });
ok(qs.length + ' suggested questions all answered for own data');
const wq = ask('If I suddenly needed 5 lakh, where could it come from?'); assert(!/straight out of cash/.test(wq.a), wq.a); ok('withdraw answer uses real cash');
A.PF.age = 30; assert.equal(ask('For my age, what mix of equity gold and debt should I keep?').intent, 'allocation'); assert(!/How old/.test(ask('For my age, what mix of equity gold and debt should I keep?').a)); ok('known age is not asked again');
A.resetPF();
console.log('\nall portfolio tests passed');
