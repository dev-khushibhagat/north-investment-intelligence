/* All fictional portfolio data lives here. Amounts are in lakh unless noted. */
const AL = [
  ['Equity', 46, '--c1'],
  ['Debt', 18, '--c2'],
  ['Metals', 18, '--c3'],
  ['International', 12, '--c4'],
  ['Real estate (REIT)', 0, '--c5'],
];
const HD = [
  [
    ['Nifty 50 Index Fund', 2.61, 14],
    ['Flexi Cap Fund', 2.05, 11],
    ['Nifty Next 50 Index', 1.68, 9],
    ['Midcap 150 Index', 1.31, 7],
    ['Small Cap Fund', 0.93, 5],
  ],
  [
    ['Corporate Bond Fund', 1.49, 8],
    ['Short Duration Fund', 1.12, 6],
    ['Liquid Fund', 0.75, 4],
    ['Overnight Fund', 0.75, 4],
    ['Liquid Reserve', 0.37, 2],
  ],
  [
    ['Gold ETF', 2.61, 14],
    ['Gold Savings Fund', 0.75, 4],
  ],
  [
    ['US Tech Fund', 1.49, 8],
    ['Global Index Fund', 0.75, 4],
  ],
  [],
];
const GL = [
  [
    'Travel',
    '1.2L',
    '2L',
    60,
    'Mar 2027',
    [
      ['Liquid Fund', 0.75, 63],
      ['Short Duration', 0.45, 37],
    ],
  ],
  [
    'Emergency',
    '4.2L',
    '6L',
    70,
    'Dec 2027',
    [
      ['Overnight Fund', 0.75, 18],
      ['Liquid Reserve', 0.37, 9],
      ['Short Duration', 0.67, 16],
      ['Corporate Bond', 0.91, 22],
      ['Gold Savings', 0.75, 18],
      ['Global Index', 0.75, 18],
    ],
  ],
  [
    'Home',
    '6.8L',
    '25L',
    27,
    'Mar 2032',
    [
      ['Nifty 50 Index', 0.8, 12],
      ['Flexi Cap', 1.78, 26],
      ['Corporate Bond', 0.58, 9],
      ['Nifty Next 50', 1.0, 15],
      ['Midcap 150', 0.31, 5],
      ['Small Cap', 0.93, 14],
      ['Gold ETF', 1.4, 19],
    ],
  ],
  [
    'Retirement',
    '5.9L',
    '1Cr',
    6,
    '2056',
    [
      ['Nifty 50 Index', 1.8, 31],
      ['US Tech', 1.49, 25],
      ['Midcap 150', 1.0, 17],
      ['Gold ETF', 0.93, 16],
      ['Nifty Next 50', 0.68, 11],
    ],
  ],
];
const GC = [1.2, 4.2, 6.8, 5.9],
  GT = [2, 6, 25, 100],
  ST = { cur: 1864200, inv: 1492000 };
// Portfolio value by month (₹ lakh), Dec to Nov
const V = [14.1, 14.5, 15.0, 15.5, 16.0, 16.5, 16.9, 17.2, 17.5, 18.0, 18.4, 18.64];
const M = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];

/* Facts the answer engine and the "What's changed" card draw on. All fictional. */
let PORTFOLIO_AS_OF = new Date(2026, 10, 1); // Nov 2026
let MONTHLY_INVESTING = 45000;
const ASSUMED_RETURN = 0.08; // yearly growth assumed in projections, not a promise
const INFLATION_RATE = 0.06; // assumption used for "in today's money" answers
const STATIC_STATS = { xirr: '13.0%', monthly: '₹45,000' };

// Monthly saving per goal today, months to finish at that pace, and the monthly amount
// needed to hit the target date. baseRemaining is the gap (in lakh) those figures were set for.
const GOAL_PLAN = {
  Travel: { monthly: 20000, monthsAtPace: 4, needed: 20000, baseRemaining: 0.8, deadline: 'Mar 2027' },
  Emergency: { monthly: 13700, monthsAtPace: 13, needed: 13846, baseRemaining: 1.8, deadline: 'Dec 2027' },
  Home: { monthly: 11300, monthsAtPace: 86, needed: 18400, baseRemaining: 18.2, deadline: 'Mar 2032' },
  Retirement: { monthly: 0, monthsAtPace: 0, needed: 0, baseRemaining: 94.1, deadline: '2056', years: 29 },
};

const SHARE_HISTORY = {
  Equity: 'It was 49% last quarter.',
  Debt: 'It was 21% last quarter.',
  Gold: 'It was 11% a year ago and 14% in April.',
  International: 'It has stayed close to 12%.',
  Cash: 'It has stayed close to 6%.',
};

// 12-month gains for the funds that moved the portfolio most.
const FUND_GAINS = {
  'Nifty 50 Index Fund': 'about +₹1.4L over 12 months',
  'Gold ETF': 'about +₹0.8L over 12 months (+21%)',
  'US Tech Fund': 'about +₹0.6L over 12 months',
  'Corporate Bond Fund': 'about +₹0.2L over 12 months',
};

// 12-month gains by asset class (₹ lakh).
const CLASS_GAINS = { Equity: 2.2e5, Debt: 0.2e5, Gold: 0.8e5, International: 0.5e5, Cash: 0 };

const CHANGES = [
  {
    id: 'c1',
    title: 'October SIP skipped',
    text: '₹45,000 was not invested that month.',
    effect: 'Effect: Home goal finish pushed back about 4 months',
  },
  {
    id: 'c2',
    title: 'Bought Nifty 50 ETF',
    text: '₹22,500 on 12 Nov, about half the missed SIP.',
    effect: 'Effect: Equity grew by ₹22,500, yet its share still fell from 49% to 46%',
  },
  {
    id: 'c3',
    title: 'Gold up, Debt down',
    text: 'Gold ETF rose 9% while Equity stayed flat.',
    effect: 'Effect: Gold 14% → 18%, Debt 21% → 18%',
  },
  {
    id: 'c4',
    title: 'Portfolio up ₹1.1L',
    text: '₹17.5L → ₹18.6L in 3 months (+6.5%).',
    effect: 'Effect: Mostly from Gold; Equity added little',
  },
];
