/*
 * Everything the engine knows about HOW people phrase questions, as data.
 * To teach it a new phrasing, add a cue here. No other file needs to change.
 *
 * A question is read as three things:
 *   subject   what it is about (a goal, an asset class, a fund, or the whole portfolio)
 *   ask       what the person wants to know about it (status, gain, share, finish date...)
 *   scenario  an optional "what if" (skip months, add money, market falls, withdraw...)
 */
const LEXICON = {
  // Words that point at a subject. Fund names are added automatically from the portfolio data.
  goals: [
    [/travel|trip|vacation|holiday/, 0],
    [/emergency|rainy/, 1],
    [/home|house|flat|apartment|down ?payment/, 2],
    [/retire|pension/, 3],
  ],
  classes: [
    [/\bequit|\bstocks?\b|mutual fund/, 0],
    [/\bdebt|\bbonds?\b|liquid|overnight/, 1],
    [/\bgold|silver|metals?\b/, 2],
    [/international|abroad|overseas|foreign|outside india|\bus\b|global/, 3],
    [/\breit|real estate/, 4],
  ],
  // What is being asked. Each cue adds its weight; the highest total wins.
  asks: {
    status: [
      [
        /\b(will|can|am) i\b|on track|in time|on time|enough|behind|ahead|how is|how are|how far|status|progress|reach|doing/,
        2,
      ],
    ],
    value: [[/how much (do i have|is|are|money|have i got)|worth|balance|value|holding/, 2]],
    share: [[/\bshare\b|percent|proportion|how much of|allocation|weight|out of my|\d\s?%\s?of/, 2]],
    gain: [
      [/made|earn|profit|gain|returns?\b|grown|growth|appreciat|performance|performing|how is .* doing/, 2],
    ],
    finish: [[/\bwhen\b|finish|complete|done by|\bdate\b|how long|how soon/, 2]],
    needed: [[/(each|every|per|a) month|monthly|step ?up|how much more|required|need to save/, 2]],
    why: [[/\bwhy\b|how come|reason|what (caused|made)|explain/, 3]],
    list: [
      [
        /which (funds?|investments?)|what are|list|show me|holdings|made up|composition|breakdown|invested in|inside/,
        2,
      ],
    ],
    rank: [
      [
        /biggest|largest|top\b|best|worst|smallest|least|most|highest|lowest|closest|furthest|behind|attention|first/,
        2,
      ],
    ],
    compare: [
      [/\bvs\b|versus|compare|compared|difference between|bigger|smaller|better than|more than|less than/, 3],
    ],
    advice: [
      [/should i|recommend|suggest|advise|rebalanc|book (some |the )?profit|\bsell\b|\bbuy\b|switch/, 3],
    ],
    allocation: [
      [
        /for my age|\bmy age\b|age.*(equity|gold|debt|allocation|mix|split)|asset allocation|ideal (mix|allocation|split)|(what|how much).*(percent|%|proportion|split|mix).*(maintain|keep|hold|should)|how should i (split|divide|allocate)|should (my|the|i)\b.*(mix|split|allocation)|(mix|split|allocation).*\bshould\b/,
        6,
      ],
    ],
    capacity: [
      [
        /how much (can|could|may) i (safely |still )?(remove|withdraw|take|spare|spend|pull|draw|use)|how much .*(remove|spare|take out|withdraw)/,
        4,
      ],
    ],
    inflation: [[/inflation|purchasing power|real value|today'?s (money|terms|rupees)/, 5]],
    monthly: [
      [
        /(how much|what).*(invest|put|save|sip).*(month|each|every)|monthly (sip|investment|saving)|my sip/,
        5,
      ],
    ],
    total: [
      [
        /\btotal\b|net worth|portfolio value|current value|how much (am i worth|do i have)\b|portfolio worth/,
        2,
      ],
    ],
  },
  // When two asks tie, the earlier one wins.
  askPriority: [
    'allocation',
    'capacity',
    'compare',
    'rank',
    'why',
    'advice',
    'inflation',
    'monthly',
    'needed',
    'finish',
    'gain',
    'share',
    'total',
    'value',
    'list',
    'status',
  ],
  // "What if" cues.
  scenarios: {
    withdraw:
      /withdraw|redeem|\bpull|take\b[^.?]{0,15}\bout|remove|\bspare\b|\bspend\b|liquidat|cash out|come from|need(ed)? \S+ (urgently|suddenly)/,
    fall: /(fall|drop|crash|decline|correction|plunge|tank)/,
    fallContext: /(market|shares?|stocks?|equity|nifty|sensex|\d\s?%)/,
    skip: /\b(skip|miss|pause|stop|delay|don'?t|do not|not|without)\b[^.?]*\b(invest|sip|contribut|put|deposit|saving|month)/,
    monthly: /a month|per month|monthly|each month|\/month|every month/,
    addMore: /what if|add|increase|extra|more|raise|bump|top ?up/,
    lump: /invest|put|add|deposit|park|today|now|one go|lump/,
    plan: /corpus|education|tuition|college|wedding|down ?payment|save (up )?for|goal|reach|build|create|target|instead|make it/,
    portfolioTarget: /portfolio|reach|hit|worth|become|grow|cross|get to/,
  },
  // Which written answer explains "why" for a subject. Add a row to cover a new "why" question.
  explainers: {
    class: { 0: 'eqq', 1: 'dbt', 2: 'al2' },
    goal: { 0: 'trv', 1: 'emg', 2: 'hw', 3: 'ret' },
    portfolio: 'pf1',
  },
  // Words ignored when comparing a typed question to the written ones.
  stopwords:
    'the a an i my me is are do does of to in on and or it that this what how if for will can be am at by with have has actually'.split(
      ' ',
    ),
  // Starts of messages that lean on the previous answer.
  followUpStarts: /^(and|what about|how about|then|so|ok|okay|also|what if|same|but)\b/,
};
