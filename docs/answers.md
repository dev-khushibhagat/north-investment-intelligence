# Adding or editing an answer

Written answers live in `js/answers.js`. Each entry:

```js
key: {
  q:   'Question',
  a:   'Answer: ONE short sentence',
  fact:'The consequence or fact behind it: one short sentence',
  nx:  'Suggested next action: one short sentence',
  why: [['Label', 'Value']],            // Evidence, tucked under "See the numbers"
  vis: ['hold', { i: 2 }],              // Supporting data: alloc | hold | goal | perf | chg | water | bars | progress
  acts:[{ l: 'Put ₹20,000 in Home', gi: 2, amt: 20000 }],   // optional preview buttons
  r:   ['otherKey', 'anotherKey'],      // Related questions
  hi:  ['#sg2']                         // optional: what to highlight on the dashboard
}
```

Then list the key in `SEC` (which card it belongs to) and attach it to a card by adding it to that card's `data-b` list in `index.html`.

Answers that need live numbers are functions in `js/questionEngine.js` (for example `goalStatusAnswer`). They return the same shape. All fictional numbers they use come from `js/portfolioData.js`.

The drawer keeps the whole conversation. Older turns fold up to the question and its one-line answer. `gen()` in `questionEngine.js` also remembers the previous answer, so short follow-ups such as "30L in 5 years", "and for Travel?" or "what about 3 months" are read in context.
