/*
 * Turns a sentence like "bought 100 Tata shares at 40.9 with 50 rs GST" into a transaction to confirm.
 * Pure text handling, no page: it never saves anything, it only proposes. The person confirms before it is recorded.
 */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad2 = (n) => String(n).padStart(2, '0');
const isoOf = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const NOISE = /\b(shares?|stocks?|units?|of|the|in|my|some|a|an|worth|each|per|apiece|rate|price|nav|at|for|rupees?|rs)\b/g;

function parseTx(raw, holdings, today) {
  today = today || new Date();
  let s = ' ' + String(raw).toLowerCase().replace(/(\d),(\d)/g, '$1$2').replace(/₹/g, ' rs ').replace(/\s+/g, ' ') + ' ';
  const verb = /\b(bought|buy|purchased|purchase)\b/.exec(s) ? 'buy' : /\b(sold|sell)\b/.exec(s) ? 'sell' : null;
  if (!verb || /\?\s*$/.test(String(raw).trim())) return null;
  // date
  let date = isoOf(today),
    m;
  if (/\bday before yesterday\b/.test(s)) (date = isoOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 2))), (s = s.replace(/day before yesterday/, ' '));
  else if (/\byesterday\b/.test(s)) (date = isoOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1))), (s = s.replace(/yesterday/, ' '));
  else if ((m = new RegExp(`\\b(?:on )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MONTHS.join('|')})[a-z]*(?: (\\d{4}))?\\b`).exec(s)) || (m = new RegExp(`\\b(?:on )?(${MONTHS.join('|')})[a-z]* (\\d{1,2})(?:st|nd|rd|th)?(?: (\\d{4}))?\\b`).exec(s))) {
    const day = +(/^\d/.test(m[1]) ? m[1] : m[2]),
      mon = MONTHS.indexOf(/^\d/.test(m[1]) ? m[2] : m[1]);
    let y = m[3] ? +m[3] : today.getFullYear();
    let d = new Date(y, mon, day);
    if (!m[3] && d > today) d = new Date(y - 1, mon, day);
    date = isoOf(d);
    s = s.replace(m[0], ' ');
  }
  s = s.replace(/\btoday\b/, ' ');
  // charges
  let charges = 0;
  const cw = '(?:gst|charges?|brokerage|fees?|taxes|tax|stt|commission)';
  const num = '(\\d+(?:\\.\\d+)?)';
  if ((m = new RegExp(`${num}\\s*(?:rs|rupees)?\\s*(?:as |in |of )?${cw}`).exec(s))) (charges = +m[1]), (s = s.replace(m[0], ' '));
  else if ((m = new RegExp(`${cw}\\s*(?:of|is|was|:)?\\s*(?:rs\\s*)?${num}`).exec(s))) (charges = +m[1]), (s = s.replace(m[0], ' '));
  s = s.replace(/\b(with|plus|and|including)\b\s*(?=\s*$)/g, ' ');
  // price
  let price = null;
  if ((m = new RegExp(`(?:\\bat\\b|@|\\brate(?: of)?\\b|\\bprice(?: of)?\\b|\\bnav(?: of)?\\b)\\s*(?:rs\\s*)?${num}(?:\\s*(?:rs|rupees))?`).exec(s))) {
    price = +m[1];
    var priceAt = m.index;
    s = s.replace(m[0], ' | ');
  }
  // quantity: first number after the verb
  const after = s.slice(s.search(/\b(bought|buy|purchased|purchase|sold|sell)\b/));
  const q = new RegExp(`${num}\\s*(?:shares?|stocks?|units?)?`).exec(after.replace(/^\S+/, ' '));
  if (!q || !price) return null;
  const qty = +q[1];
  let rest = after.replace(/^\S+/, ' ').replace(q[0], ' ').split('|')[0].replace(NOISE, ' ').replace(/[^a-z0-9&.\- ]/g, ' ').replace(/\s+/g, ' ').trim();
  const name = rest.replace(/\b(rs|rupees?)\b/g, '').trim();
  if (!(qty > 0) || !(price > 0)) return null;
  // match against what the person already holds
  const toks = name.replace(/\b(ltd|limited|fund|inc)\b/g, '').split(' ').filter((t) => t.length > 1);
  let candidates = [];
  if (toks.length) {
    const hs = holdings || [];
    const exact = hs.filter((h) => h.toLowerCase() == name);
    candidates = exact.length ? exact : hs.filter((h) => toks.every((t) => h.toLowerCase().includes(t)));
  }
  const titled = name.split(' ').filter(Boolean).map((w) => (w.length <= 3 && /^[a-z]+$/.test(w) && /^(sbi|hdfc|icici|uti|etf|fof|bse|nse|lic|tcs|itc)$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ');
  return { type: verb, qty, price, charges, date, name: candidates.length == 1 ? candidates[0] : titled, candidates, isNew: !candidates.length, spoken: titled };
}

/* ---------- The spreadsheet template ---------- */
const TX_HEADERS = ['Date', 'Type', 'Name', 'Quantity', 'Price', 'Amount', 'Charges'];
const TX_TEMPLATE = TX_HEADERS.join(',') + `
2025-04-05,Buy,Parag Parikh Flexi Cap Fund,25.4,78.50,,0
2025-05-05,Buy,Parag Parikh Flexi Cap Fund,24.8,80.60,,0
2025-06-10,Buy,Tata Motors,100,40.90,,50
2025-09-02,Sell,Tata Motors,40,55.00,,35
2025-04-05,SIP,HDFC Nifty 50 Index Fund,,,5000,0
2025-05-05,SIP,HDFC Nifty 50 Index Fund,,,5000,0
2025-06-05,SIP,HDFC Nifty 50 Index Fund,,,5000,0
2026-11-30,Value,HDFC Nifty 50 Index Fund,,,16850,
2026-11-30,Value,Parag Parikh Flexi Cap Fund,,,5100,
`;
function splitCsv(text) {
  const first = text.split(/\r?\n/).find((l) => l.trim()) || '',
    d = [',', '\t', ';'].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [],
    cell = '',
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c == '"' && text[i + 1] == '"') (cell += '"'), i++;
      else if (c == '"') q = false;
      else cell += c;
    } else if (c == '"') q = true;
    else if (c == d) (row.push(cell), (cell = ''));
    else if (c == '\n' || c == '\r') {
      if (c == '\r' && text[i + 1] == '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
function toIsoDate(s) {
  s = String(s).trim();
  let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) return `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`;
  if ((m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(s))) return `${m[3]}-${pad2(m[2])}-${pad2(m[1])}`; // day first, as in India
  if ((m = new RegExp(`^(\\d{1,2})[ \\-]?(${MONTHS.join('|')})[a-z]*[ ,\\-]*(\\d{4})$`, 'i').exec(s))) return `${m[3]}-${pad2(MONTHS.indexOf(m[2].toLowerCase()) + 1)}-${pad2(m[1])}`;
  return null;
}
const HEAD_ALIASES = {
  date: /^(date|trade date|transaction date|purchase date|executed at|execution date|execution time|order date|order execution time|date & time|date and time|trade time|nav date)$/i,
  type: /^(type|buy\/sell|side|transaction type|trade type|order type|action|transaction)$/i,
  name: /^(name|fund|fund name|scheme|scheme name|stock|stock name|security|security name|company|company name|symbol|instrument|investment|holding|scheme name & plan)$/i,
  qty: /^(quantity|qty|units|shares|no\.? of units|units allotted|number of units|quantity \/ units)$/i,
  price: /^(price|rate|nav|price per unit|price per share|avg price|avg\. price|executed price|trade price|purchase nav|nav \(rs\.?\)|nav \(₹\))$/i,
  amount: /^(amount|amount invested|invested|total|total amount|value|net amount|invested amount|transaction amount|order value|buy value|total value|amount \(rs\.?\)|amount \(₹\))$/i,
  status: /^(status|order status|transaction status)$/i,
  charges: /^(charges|fees|brokerage|gst|tax|taxes|charges and taxes|stamp duty|total charges)$/i,
  // holdings statements
  curValue: /^(current value|market value|closing value|present value|current amount|closing balance value|value at close)$/i,
  curPrice: /^(closing price|ltp|current price|current nav|latest nav|market price|last price|closing nav)$/i,
};
const normName = (n) => String(n || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
const serialToIso = (n) => new Date(Math.round((n - 25569) * 864e5)).toISOString().slice(0, 10);
const BUY_T = /^(b|buy|bought|purchase|purchased|sip|invest|invested|additional purchase|new purchase|systematic investment( plan)?|sip purchase|switch[ -]?in|purchase - sip|purchase \(sip\)|sip instalment|installment)$/;
const SELL_T = /^(s|sell|sold|redeem|redemption|redeemed|withdraw|withdrawal|switch[ -]?out|swp|systematic withdrawal|sale)$/;
const SKIP_T = /dividend|idcw|stamp|tax|charge|reversal|reject|cancel|bonus|split|interest|segregat|nominee|address/;
const OK_STATUS = /(execut|success|complet|allot|process|confirm|settled|done|filled)/i;
/* A table of rows (from a CSV or an Excel sheet) -> transactions, today's values, and notes. Finds the header row itself. */
function parseTable(all) {
  const errors = [], rows = [], values = [], warnings = [];
  all = (all || []).filter((r) => r && r.some((c) => String(c == null ? '' : c).trim()));
  if (!all.length) return { rows, errors: [{ line: 0, msg: 'The file is empty.' }], values, warnings };
  // the header is the first row, within the top 40, that names at least two known columns
  let hi = -1, col = {};
  for (let i = 0; i < Math.min(all.length, 40) && hi < 0; i++) {
    const heads = all[i].map((h) => String(h == null ? '' : h).trim()), c = {};
    Object.keys(HEAD_ALIASES).forEach((k) => (c[k] = heads.findIndex((h) => HEAD_ALIASES[k].test(h))));
    const known = Object.keys(c).filter((k) => c[k] >= 0).length;
    if (known >= 3 && c.name >= 0) { hi = i; col = c; }
  }
  if (hi < 0) return { rows, errors: [{ line: 1, msg: 'I could not find the column names. The first row should be: ' + TX_HEADERS.join(', ') + '. Or upload your broker\'s order history file as it is.' }], values, warnings };
  const holdingsMode = col.date < 0 && col.type < 0;
  if (!holdingsMode && (col.date < 0 || col.type < 0)) return { rows, errors: [{ line: hi + 1, msg: 'I could not find these columns: ' + [col.date < 0 ? 'Date' : '', col.type < 0 ? 'Type' : ''].filter(Boolean).join(', ') + '.' }], values, warnings };
  if (!holdingsMode && col.qty < 0 && col.amount < 0) return { rows, errors: [{ line: hi + 1, msg: 'I could not find Amount (or Quantity and Price) columns.' }], values, warnings };
  let skippedStatus = 0, skippedOther = 0;
  all.slice(hi + 1).forEach((r, i) => {
    const line = hi + i + 2,
      get = (k) => (col[k] >= 0 && r[col[k]] != null ? String(r[col[k]]).trim() : ''),
      n = (k) => (get(k) ? parseFloat(get(k).replace(/[₹,\s]|rs\.?/gi, '')) : NaN),
      name = get('name').replace(/\s+/g, ' ');
    if (holdingsMode) {
      if (name.length < 2 || /^total/i.test(name)) return;
      const cv = n('curValue'), px = n('curPrice'), q = n('qty');
      const v = cv > 0 ? cv : px > 0 && q > 0 ? px * q : NaN;
      if (v > 0) values.push({ name, date: null, value: v });
      return;
    }
    if (col.status >= 0 && get('status') && !OK_STATUS.test(get('status'))) return void skippedStatus++;
    const ty = get('type').toLowerCase().replace(/\s+/g, ' ').trim(), isVal = /^(value|current value|valuation|today)$/.test(ty);
    let ds = get('date');
    if (/^\d{5}(\.\d+)?$/.test(ds)) ds = serialToIso(parseFloat(ds));
    ds = ds.replace(/[ T]\d{1,2}:\d{2}.*$/, '');
    const date = ds ? toIsoDate(ds) : isVal ? 'today' : null,
      type = isVal ? 'value' : BUY_T.test(ty) ? 'buy' : SELL_T.test(ty) ? 'sell' : null;
    if (!type && SKIP_T.test(ty)) return void skippedOther++;
    let qty = n('qty'), price = n('price'), amount = n('amount');
    const charges = get('charges') ? n('charges') : 0;
    let amountOnly = false;
    if (type && type != 'value') {
      if (qty > 0 && price > 0) {}
      else if (qty > 0 && amount > 0) price = amount / qty;
      else if (price > 0 && amount > 0) qty = amount / price;
      else if (amount > 0) { qty = amount; price = 1; amountOnly = true; }
    }
    const bad = !date ? 'the date is not readable (use 2025-04-05 or 05-04-2025)' : !type ? 'the type should be Buy, SIP, Sell or Value' : name.length < 2 ? 'the name is missing' : type == 'value' ? (!(amount > 0) ? 'a Value row needs the current value in the Amount column' : null) : !(qty > 0) || !(price > 0) ? 'give either Quantity and Price, or just the Amount' : isNaN(charges) || charges < 0 ? 'the charges should be a number' : null;
    if (bad) return errors.push({ line, msg: 'Row ' + line + ': ' + bad + '.' });
    if (type == 'value') return values.push({ name, date: date == 'today' ? null : date, value: amount });
    rows.push({ date, type, name, qty, price, charges, amountOnly, sip: /sip|systematic/.test(ty) });
  });
  if (skippedStatus) warnings.push(`${skippedStatus} order${skippedStatus == 1 ? '' : 's'} that did not complete (rejected, cancelled or pending) ${skippedStatus == 1 ? 'was' : 'were'} left out.`);
  if (skippedOther) warnings.push(`${skippedOther} row${skippedOther == 1 ? '' : 's'} like dividends or charges ${skippedOther == 1 ? 'was' : 'were'} left out.`);
  // one style per fund: units and price, or amount only
  const style = {}, nameOf = {};
  rows.forEach((x) => { const k = normName(x.name); nameOf[k] = nameOf[k] || x.name; (style[k] = style[k] || new Set()).add(x.amountOnly ? 'amt' : 'units'); });
  Object.keys(style).forEach((k) => { if (style[k].size > 1) errors.push({ line: 0, msg: `${nameOf[k]}: some rows have units and price and some have only an amount. Use one style for each fund.` }); });
  if (!holdingsMode) {
    values.forEach((v) => { if (!style[normName(v.name)]) warnings.push(`A Value row for ${v.name} was ignored because it has no Buy or Sell rows.`); });
    const noVal = Object.keys(style).filter((k) => !values.some((v) => normName(v.name) == k));
    if (noVal.length) warnings.push(noVal.length > 3 ? `${noVal.length} investments have no today's value yet, so I used your last price. Upload your holdings file, or use "Update today's value" on each fund.` : noVal.map((k) => style[k].has('amt') ? `${nameOf[k]}: no Value row, so I used the amount you put in as today's value. Add a Value row to see the real gain.` : `${nameOf[k]}: no Value row, so I used the last price you entered as today's price.`).join(' '));
  }
  // a sell can never be bigger than what was held that day
  const held = {};
  rows.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.type == 'buy' ? -1 : 1)).forEach((x) => {
    const k = normName(x.name);
    held[k] = (held[k] || 0) + (x.type == 'buy' ? x.qty : -x.qty);
    if (held[k] < -1e-9) {
      errors.push({ line: 0, msg: `${x.name}: you sell ${+x.qty.toFixed(3)} on ${x.date} but only held ${+(held[k] + x.qty).toFixed(3)} by then. An older order may be missing from the file.` });
      held[k] = 0;
    }
  });
  return { rows, errors, values, warnings, holdingsMode };
}
function parseTxCsv(text) {
  return parseTable(splitCsv(String(text).replace(/^﻿/, '')));
}

/*
 * "Step up my Home SIP by 2000" / "change wedding sip to 15000".
 * Pure: returns { goal, mode: 'to'|'by', amount, sign } or null. goals is a list of goal names.
 */
/* "moved 50000 from Metals to Debt" / "switch 20k from Flexi Cap to Liquid Fund" */
function parseSwitch(text) {
  const raw = String(text || '');
  if (/\?\s*$/.test(raw.trim())) return null;
  if (!/\b(moved|move|shifted|shift|switched|switch|transferred|transfer|rebalanced|rebalance)\b/i.test(raw)) return null;
  const m = /\bfrom\s+(.+?)\s+(?:in)?to\s+(.+?)\s*$/i.exec(raw.replace(/\s+/g, ' '));
  if (!m) return null;
  const head = raw.slice(0, raw.toLowerCase().indexOf(' from ')), A = typeof amts == 'function' ? amts(head + ' ' + raw) : [];
  const amt = A[0];
  if (!(amt > 0)) return null;
  return { amt, from: m[1].replace(/[.,!]+$/, ''), to: m[2].replace(/[.,!]+$/, '') };
}
/* "extend my home goal deadline to March 2033", "push travel to 2031", "move house goal by 6 months" */
function parseDeadline(text, goals, current) {
  const s = String(text || '').toLowerCase();
  if (/\b(bought|sold|buy|sell|purchased|added|invested|withdrew|redeemed)\b/.test(s)) return null;
  if (!/(extend|postpone|push|move|delay|shift|change|set|update|reschedule|bring|advance|shorten|deadline|target date|end date|timeline|by the end of)/.test(s)) return null;
  if (!/(deadline|target date|end date|date|timeline|goal|extend|postpone|push|delay|reschedule)/.test(s)) return null;
  const MN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const hit = (goals || []).filter((g) => s.includes(String(g).toLowerCase()));
  const goal = hit.length == 1 ? hit[0] : (goals || []).length == 1 ? goals[0] : null;
  const base = { goal, ambiguous: hit.length != 1 && (goals || []).length != 1 };
  let m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?,?\s+(?:of\s+)?(20\d\d)\b/.exec(s);
  if (m) return { ...base, ym: m[2] + '-' + String(MN.indexOf(m[1].slice(0, 3)) + 1).padStart(2, '0') };
  m = /\b(20\d\d)\b/.exec(s.replace(/₹\s?[\d,]+/g, ''));
  if (m && +m[1] >= 2026 && +m[1] <= 2070 && /(to|till|until|by|in|for)\s+(the end of\s+)?(20\d\d)/.test(s)) return { ...base, year: +m[1] };
  m = /\b(?:by|for|with)\s+(\d+(?:\.\d+)?)\s*(months?|years?|yrs?)\b/.exec(s);
  if (m && /(extend|postpone|push|delay|shift|move|advance|shorten|bring)/.test(s)) {
    const n = Math.round(parseFloat(m[1]) * (/^m/.test(m[2]) ? 1 : 12)), back = /(shorten|advance|bring|earlier|forward)/.test(s);
    return { ...base, months: back ? -n : n };
  }
  return null;
}
function parseStepUp(text, goals) {
  const s = String(text || '').toLowerCase();
  if (/\b(bought|sold|buy|sell|purchased)\b/.test(s)) return null;
  if (!/\bsip\b|monthly (saving|savings|amount|investment|contribution)|\bper month\b/.test(s)) return null;
  const verb = /(step ?up|increase|raise|boost|hike|reduce|lower|decrease|cut|change|set|make|update|bump)/.exec(s);
  if (!verb) return null;
  const sign = /(reduce|lower|decrease|cut)/.test(s) ? -1 : 1;
  const m = /\b(to|by|at)\b\s*(?:rs\.?|rupees|₹)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lakhs|l)?\b/.exec(s);
  if (!m) return null;
  let amount = parseFloat(m[2].replace(/,/g, ''));
  const u = m[3];
  if (u == 'k' || u == 'thousand') amount *= 1e3;
  else if (u) amount *= 1e5;
  if (!(amount > 0)) return null;
  const hit = (goals || []).filter((g) => s.includes(g.toLowerCase()));
  const goal = hit.length == 1 ? hit[0] : (goals || []).length == 1 ? goals[0] : null;
  return { goal, mode: m[1] == 'by' ? 'by' : 'to', amount, sign, ambiguous: hit.length != 1 && (goals || []).length != 1 };
}
