/* Small shared helpers: DOM shortcuts, ids, escaping and rupee formatting. */
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const esc = (s) =>
  String(s == null ? '' : s).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
function fmt(n) {
  return '₹' + Math.round(n).toLocaleString('en-IN');
}
function fmtL(n) {
  const l = n / 1e5;
  /* Under a lakh, show whole rupees (₹14,000), not a decimal of a lakh. */
  if (Math.abs(n) < 1e5) return (n < 0 ? '−' : '') + '₹' + Math.round(Math.abs(n)).toLocaleString('en-IN');
  if (l >= 100) return '₹' + (l / 100).toFixed(2).replace(/\.?0+$/, '') + 'Cr';
  return '₹' + l.toFixed(2).replace(/\.?0+$/, '') + 'L';
}
function amts(s) {
  s = s.replace(/(\d),(?=\d)/g, '$1');
  const o = [],
    re =
      /(₹|rs\.?|inr)?\s?(\d+(?:\.\d+)?)\s?(crore|cr|lakhs?|lacs?|thousand|l|k)?(?:\s?(rs\.?|rupees?|inr)(?![a-z]))?\b(?!\s?(?:years?|yrs?|months?|%))/gi;
  let m;
  while ((m = re.exec(s))) {
    let n = parseFloat(m[2]),
      u = (m[3] || '').toLowerCase();
    if (u == 'k' || u == 'thousand') n *= 1e3;
    else if (/^l/.test(u)) n *= 1e5;
    else if (/^cr/.test(u)) n *= 1e7;
    else if (n < 1000 && !m[1] && !m[4]) continue;
    o.push(n);
  }
  return o;
}
function yrsOf(s) {
  const m = /(\d+(?:\.\d+)?)\s?(?:years?|yrs?)/i.exec(s);
  return m ? parseFloat(m[1]) : 0;
}
function pmt(target, yrs, rate) {
  const n = yrs * 12,
    r = rate / 12;
  return r ? (target * r) / (Math.pow(1 + r, n) - 1) : target / n;
}
const ptf = (x) => (x < 10 ? x.toFixed(1) : x.toFixed(0));
function fmtR(n) {
  return fmt(Math.round(n / 100) * 100);
}

/* True once the person has replaced the sample with their own holdings. */
const ownMode = () => typeof PF !== 'undefined' && PF.mode == 'mine';
