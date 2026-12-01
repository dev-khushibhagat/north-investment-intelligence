// Runs the question engine in Node (no browser) against a list of questions.
// Each case: [question, expected intent]. A case may be a conversation: later turns lean on earlier ones.
// Add a line when you add a lexicon cue or a renderer.
const vm = require('vm');
const fs = require('fs');
const ctx = { console, Date, Math, JSON, document: { querySelector: () => null, querySelectorAll: () => [] } };
vm.createContext(ctx);
const files = ['utils', 'portfolioData', 'answers', 'lexicon', 'world', 'understand', 'compose', 'questionEngine', 'ledger', 'portfolio'];
vm.runInContext(files.map((f) => fs.readFileSync(`js/${f}.js`, 'utf8')).join('\n') + '\nthis.gen = gen; this.CONVO = CONVO;', ctx);

const conversations = [
  [['Will I reach my Home goal in time?', 'goalstatus'], ['30L in 5 yrs', 'goalplan'], ['what about 7 years', 'goalplan'], ['and for Travel?', 'goalplan']],
  [['I want to save for a house', 'needmore'], ['30L', 'needmore'], ['5 years', 'goalplan']],
  [['What if I add 5000 a month to Home?', 'goalwhatif'], ['and Travel?', 'goalwhatif'], ['what about 7000', 'goalwhatif']],
  [["If I don't invest 5000 next month, how is my portfolio going to get affected?", 'skipcontribution'], ['what about 3 months', 'skipcontribution']],
  [['What if the market falls 20%?', 'marketfall'], ['what about 30%', 'marketfall']],
  [['Will I reach my retirement goal in time?', 'goalstatus'], ['what if I add 3000 a month', 'goalstatus']],
  [['How much have I made from gold?', 'classgain']],
  [["What's my biggest holding?", 'rank']],
  [['Which goal is closest to being done?', 'rank']],
  [['How much do I need each month for Emergency?', 'goalstatus']],
  [['What if the market drops 15%, what happens to my Home goal?', 'goalfall']],
  [['Compare Home and Travel', 'compare']],
  [['Is Gold bigger than Equity?', 'compare']],
  [['How much of my portfolio is in debt?', 'class']],
  [['Why is debt smaller?', 'explain:dbt']],
  [['What happens to gold\'s share if I put 50,000 in it?', 'classlump']],
  [['How is my Flexi Cap fund doing?', 'fund']],
  [['What if I put 20000 in travel?', 'goallump']],
  [['If I need 50,000 where does it come from?', 'withdraw']],
  [['Should I sell some gold?', 'advice']],
  [['How does inflation affect my retirement goal?', 'inflation']],
  [['How much do I invest each month?', 'monthly']],
  [['When will my portfolio reach 25 lakh?', 'portfoliotarget']],
  [['What is my portfolio worth?', 'total']],
  [['how much can I remove from travel fund next month to still have enough for travel next to next month', 'goalwithdraw']],
  [['Can I take 30k out of Travel next month?', 'goalwithdraw'], ['what about 10k', 'goalwithdraw']],
  [['how much can I withdraw from my retirement fund', 'goalwithdraw']],
  [['for my age what percentage should I maintain of equity gold debt etc', 'allocation'], ['32', 'allocation'], ['and if I were 55', 'allocation']],
  [['I am 32, what should my equity gold and debt mix be?', 'allocation']],
  [['What if I invest 10k a month for 5 years?', 'cashflow'], ['what about 8 years', 'cashflow']],
  [['What if I withdraw 20,000 a month for 10 years?', 'cashflow']],
  [['how much can I withdraw without hurting my goals', 'freemoney']],
  [['asdf qwerty', 'none'], ["what's the weather today", 'none']],
];

let failed = 0;
for (const turns of conversations) {
  vm.runInContext('CONVO.last = null', ctx);
  for (const [q, expected] of turns) {
    const got = vm.runInContext(`gen(${JSON.stringify(q)}, 'ov1').intent`, ctx);
    const ok = got === expected;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${q}  ->  ${got}${ok ? '' : '  (expected ' + expected + ')'}`);
  }
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
