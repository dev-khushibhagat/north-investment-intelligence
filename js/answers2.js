/*
 * More answers that all work the same way: many ways of asking, one answer card.
 * Market moves, what to invest next, idle money, concentration, "what if I had no equity", and the forecast.
 */
const CLS_RET = [12, 7, 8, 11, 9]; // assumed yearly returns by type, in the order of AL. Assumptions, not predictions.
const CLS_KEYS = [/equity|equities|stocks?|shares?|nifty|sensex|market/i, /debt|bonds?/i, /gold|silver|metals?/i, /international|global|overseas|\bus\b/i, /real estate|reit/i];
PATTERNS.unshift(
  { kind: 'forecast', re: /forecast|project(ion|ed)?\b|where (will|would|could) (my )?(investments?|portfolio|money) be|how much (will|would|could) (my )?(portfolio|money|investments?) (be|grow|become|worth)|(after|in) \d+ (years?|yrs?).*(roi|return|inflation|worth)|(roi|return).*(inflation)|inflation.*(years?|portfolio|roi)/i },
  { kind: 'noclass', re: /(what if|without|if i (don.?t|do not|did not|didn.?t) (have|hold|own)|if i had no|no) (any )?(equity|equities|stocks?|gold|metals?|debt|bonds?|international|real estate|reit)\b|(remove|drop|exclude|sell all) (my )?(equity|gold|debt)/i },
  { kind: 'conc', re: /too (dependent|reliant|exposed|concentrated)|over ?(dependent|reliant|exposed|concentrated)|concentrat|all (my )?eggs|one type of investment|single (asset|fund|stock)|depend(ent|ing|s)? on (one|a single)|too much (reliance|dependence)/i },
  { kind: 'idle', re: /\bidle\b|sitting (idle|unused|around)|lying (idle|around)|unused (money|cash)|not (working|earning)|doing nothing|cash.*(sitting|lying)/i },
  { kind: 'next', re: /what (should|do) i (invest|buy|put (money )?(in|into)) (in )?next|where should i invest next|next (month|investment)|what to invest (in )?next/i },
  { kind: 'market', re: /(how|what).{0,25}(has|have|had|did|is|are|were|was)\b.{0,30}(gold|equity|equities|stocks?|markets?|nifty|sensex|debt|bonds?).{0,40}(moved|move|performed|performing|done|impact|been|doing|return|affected|changed)|(gold|equity|equities|stock markets?|nifty|sensex).{0,30}(last|past) (\d+|six|one|three|few|twelve) (months?|years?|weeks?|yrs?)/i },
);
const _pa = patternAnswer;
patternAnswer = function (q) {
  const r = _pa(q);
  if (!r) return null;
  const s = String(q), c = r.calc;
  const emEx = (c.exclude || []).some((i) => GL[i] && /emergency/i.test(GL[i][0]));
  c.urgent = /urgent|medical|hospital|suddenly|immediate|accident|surgery|asap/i.test(s) || (!emEx && /emergency/i.test(s));
  if (['forecast', 'noclass', 'conc', 'idle', 'next', 'market'].includes(c.kind)) {
    const y = /(\d+(?:\.\d+)?)\s*(?:years?|yrs?)/i.exec(s), m = /(\d+(?:\.\d+)?)\s*(?:months?)/i.exec(s), pc = /(\d+(?:\.\d+)?)\s*%/.exec(s);
    c.years = y ? +y[1] : 0; c.months = m ? +m[1] : /\bsix\b/i.test(s) ? 6 : /\bthree\b/i.test(s) ? 3 : /\b(one|a) year\b|twelve months/i.test(s) ? 12 : 0; c.roi = pc ? +pc[1] : 0;
    c.ci = Math.max(0, CLS_KEYS.findIndex((re) => re.test(s)));
    c.cls = CLS_KEYS.findIndex((re) => re.test(s));
    const t = { forecast: 'Where could your investments be?', noclass: 'What if you had none of it?', conc: 'How spread out are you?', idle: 'Money not working for a goal', next: 'What to invest in next', market: 'How it has moved' };
    r.a = t[c.kind]; r.intent = 'pattern-' + c.kind;
  }
  return r;
};

/* ---- forecast ---- */
function fcast(v0, m, rPct, inflPct, n) {
  const rm = Math.pow(1 + rPct / 100, 1 / 12) - 1, N = Math.round(n * 12);
  const fv = v0 * Math.pow(1 + rm, N) + (rm ? (m * (Math.pow(1 + rm, N) - 1)) / rm : m * N);
  const inv = v0 + m * N;
  return { fv, real: fv / Math.pow(1 + inflPct / 100, n), inv, gain: fv - inv };
}
function forecastHTML(d) {
  const T = mixStatus()[0] ? mixStatus()[0].total : 0;
  return `<div class="wc fcw"><div class="ans">Today you hold <b>${fmt(Math.round(T))}</b> and put in <b>${fmt(MONTHLY_INVESTING || 0)}</b> a month.</div>
  <div class="fcg"><label class="f">Years<input data-f="n" inputmode="decimal" value="${d.years || 10}"></label><label class="f">Return a year %<input data-f="r" inputmode="decimal" value="${d.roi || 10}"></label><label class="f">Inflation a year %<input data-f="i" inputmode="decimal" value="${d.infl || 6}"></label><label class="f">Monthly ₹<input data-f="m" inputmode="numeric" value="${Math.round(d.monthly == null ? MONTHLY_INVESTING || 0 : d.monthly)}"></label></div>
  <div class="wcout" data-fo aria-live="polite"></div></div>`;
}
function forecastBind(root) {
  const g = (k) => parseFloat(root.querySelector(`[data-f=${k}]`).value) || 0, out = root.querySelector('[data-fo]');
  const run = () => {
    const T = mixStatus()[0] ? mixStatus()[0].total : 0, n = g('n'), r = g('r'), i = g('i'), m = g('m');
    if (!(n > 0 && n <= 60)) { out.innerHTML = '<p class="err">Years should be between 1 and 60.</p>'; return; }
    const a = fcast(T, m, r, i, n), b = fcast(T, 0, r, i, n);
    out.innerHTML = `<div class="wcres"><b>In ${n} year${n == 1 ? '' : 's'} you could have ${fmtL(a.fv)}</b><br>That is about <b>${fmtL(a.real)}</b> in today's money, after ${i}% inflation a year.</div>
      <div class="mini"><span>You put in (what you hold now + monthly)</span><b>${fmtL(a.inv)}</b></div>
      <div class="mini"><span>Growth at ${r}% a year</span><b class="g">+${fmtL(a.gain)}</b></div>
      <div class="mini"><span>If you stop adding money today</span><b>${fmtL(b.fv)} (${fmtL(b.real)} in today's money)</b></div>
      <p class="hint2">A guess, not a promise. Real returns go up and down every year.</p>`;
  };
  root.querySelectorAll('input').forEach((el) => el.addEventListener('input', run));
  run();
}
function renderForecast() {
  const el = $('#fc');
  if (!el) return;
  if (!el.dataset.on) { el.innerHTML = forecastHTML({}); el.dataset.on = '1'; forecastBind(el); }
  else { const T = el.querySelector('.ans'); if (T) T.innerHTML = `Today you hold <b>${fmt(Math.round(mixStatus()[0] ? mixStatus()[0].total : 0))}</b> and put in <b>${fmt(MONTHLY_INVESTING || 0)}</b> a month.`; el.querySelector('input[data-f=m]'); }
}

/* ---- the answer cards ---- */
const _ph = patHTML, _pb = patBind;
patHTML = function (c) {
  if (!['forecast', 'noclass', 'conc', 'idle', 'next', 'market'].includes(c.kind)) return _ph(c);
  if (c.kind == 'forecast') return forecastHTML({ years: c.years, roi: c.roi });
  if (c.kind == 'next') return `<div class="wc">${monthlyBlock() || '<div class="wcres"><b>Your mix is on target.</b><br>Keep investing in your usual split.</div>'}<p class="hint2">Have extra money as well? Ask “I have extra money”.</p></div>`;
  if (c.kind == 'conc') return concHTML();
  if (c.kind == 'idle') return idleHTML();
  if (c.kind == 'noclass') return nocHTML(c);
  return `<div class="wc"><div class="wcout" data-mk>Checking…</div></div>`;
};
patBind = function (turn, c) {
  if (!['forecast', 'noclass', 'conc', 'idle', 'next', 'market'].includes(c.kind)) return _pb(turn, c);
  const root = turn.querySelector('.wc');
  if (c.kind == 'forecast') forecastBind(root);
  else if (c.kind == 'next') bindRebalance(root);
  else if (c.kind == 'market') marketFill(root.querySelector('[data-mk]'), c);
  else if (c.kind == 'idle') root.querySelectorAll('[data-ask]').forEach((b) => (b.onclick = () => submitCB(b.dataset.ask, 'text')));
};
function concHTML() {
  const rows = mixStatus().filter((r) => r.value > 0).sort((a, b) => b.share - a.share), hs = holdingsFromLedger().slice().sort((a, b) => b.value - a.value), T = rows[0] ? rows[0].total : 1;
  const top = rows[0], f1 = hs[0], f1p = f1 ? (f1.value / T) * 100 : 0, lvl = top.share > 60 || f1p > 30 ? 'Yes, quite' : top.share > 45 || f1p > 20 ? 'A little' : 'Not really';
  return `<div class="wc"><div class="wcres"><b>${lvl}.</b> ${esc(top.name)} is <b>${Math.round(top.share)}%</b> of your money${f1 ? `, and your biggest single holding, ${esc(f1.name)}, is <b>${Math.round(f1p)}%</b>` : ''}.</div>
    ${rows.slice(0, 5).map((r) => `<div class="mini"><span>${esc(r.name)}</span><b>${Math.round(r.share)}%</b></div>`).join('')}
    ${hs.slice(0, 3).map((h) => `<div class="mini"><span>${esc(h.name)}</span><b>${Math.round((h.value / T) * 100)}%</b></div>`).join('')}
    <p class="hint2">A common rule of thumb: be careful if one type is over 60% or one fund is over 30%. This is only a guide.</p></div>`;
}
function idleHTML() {
  const fr = freeFunds().sort((a, b) => b.amt - a.amt), tot = fr.reduce((a, f) => a + f.amt, 0), liq = holdingsFromLedger().filter((h) => /liquid|overnight|savings|money market/i.test(h.name)), liqT = liq.reduce((a, h) => a + h.value, 0);
  const em = GL.findIndex((g) => /emergency/i.test(g[0]));
  return `<div class="wc"><div class="wcres">${tot >= 1000 ? `<b>${fmt(Math.round(tot))}</b> is not set aside for any goal.` : '<b>Nothing is idle.</b> All your money is set aside for a goal.'}</div>
    ${fr.slice(0, 5).map((f) => `<div class="mini"><span>${esc(f.name)}</span><b>${fmt(Math.round(f.amt))}</b></div>`).join('')}
    ${liqT >= 1000 ? `<p class="hint2">${fmt(Math.round(liqT))} sits in liquid or overnight funds, which are meant for short-term needs${em >= 0 ? ` (your Emergency goal is ${fmtL(GT[em] * 1e5)})` : ''}. They earn less than longer-term funds.</p>` : ''}
    ${tot >= 1000 ? `<div class="wcbtn"><button type="button" class="sb p" data-ask="where should I invest ${Math.round(tot / 1000) * 1000}">Where could it go?</button></div>` : ''}</div>`;
}
function nocHTML(c) {
  const rows = mixStatus(), ci = c.cls >= 0 ? c.cls : 0, T = rows[0] ? rows[0].total : 0, name = AL[ci][0];
  if (!T || !rows[ci] || rows[ci].value <= 0) return `<div class="wc"><div class="wcres">You do not hold any ${esc(name)} right now.</div></div>`;
  const to = ci == 1 ? 0 : 1, toName = AL[to][0], w = rows.map((r) => r.value / T), ret = (arr) => arr.reduce((a, x, i) => a + x * CLS_RET[i], 0);
  const w2 = w.slice(); w2[to] += w2[ci]; w2[ci] = 0;
  const r1 = ret(w), r2 = ret(w2), n = c.years || 10, a = T * Math.pow(1 + r1 / 100, n), b = T * Math.pow(1 + r2 / 100, n);
  return `<div class="wc"><div class="wcres">If you held no ${esc(name)} and put that ${fmt(Math.round(rows[ci].value))} into ${esc(toName)} instead:</div>
    <div class="mini"><span>Expected growth a year now</span><b>${r1.toFixed(1)}%</b></div>
    <div class="mini"><span>Without ${esc(name)}</span><b>${r2.toFixed(1)}%</b></div>
    <div class="mini"><span>Value after ${n} years now</span><b>${fmtL(a)}</b></div>
    <div class="mini"><span>Value after ${n} years without</span><b>${fmtL(b)}</b></div>
    <div class="mini"><span>Difference</span><b class="${b >= a ? 'g' : 'r'}">${b >= a ? '+' : '−'}${fmtL(Math.abs(b - a))}</b></div>
    <p class="hint2">Assumed yearly returns: ${AL.map((x, i) => x[0] + ' ' + CLS_RET[i] + '%').join(', ')}. These are guesses, not predictions. Your money would also swing less or more year to year.</p></div>`;
}
async function marketFill(el, c) {
  const months = c.months || 6, ci = c.cls >= 0 ? c.cls : 0, name = AL[ci][0], hs = holdingsFromLedger().filter((h) => h.cls == ci);
  const S = isoDate(new Date(new Date().getFullYear(), new Date().getMonth() - months, new Date().getDate()));
  let mine = '';
  if (hs.length && LEDGER.every((x) => x.date)) {
    const rows = hs.map((h) => periodCalc(S, h.name, holdingsFromLedger())), start = rows.reduce((a, r) => a + r.start, 0), add = rows.reduce((a, r) => a + r.added, 0), gain = rows.reduce((a, r) => a + r.gain, 0), base = start + add / 2;
    if (base > 0) mine = `<div class="mini"><span>Your ${esc(name)} holdings</span><b class="${gain >= 0 ? 'g' : 'r'}">${gain >= 0 ? '+' : '−'}${fmtL(Math.abs(gain))} (${pctS(gain / base)})</b></div>`;
  }
  let mkt = '';
  if (!ownMode()) mkt = `<div class="mini"><span>${ci == 2 ? 'Gold' : 'Nifty 50'} over ${months} months</span><b>${ci == 2 ? '+9.4%' : '+6.1%'}</b></div><p class="hint2">Example numbers for the sample.</p>`;
  else if (ci == 0 || ci == 2) {
    try {
      let code = ci == 0 ? BENCHES.nifty50.fixed.code : +localStorage.getItem('rq_goldcode');
      if (!code) { const l = (await searchFunds('Gold Fund')).filter((x) => /gold/i.test(x.name) && /growth/i.test(x.name) && !/idcw|dividend/i.test(x.name)); code = (l.find((x) => /direct/i.test(x.name)) || l[0] || {}).code; if (code) localStorage.setItem('rq_goldcode', code); }
      const { navs, name: nm } = await loadNavs(code), end = navs[navs.length - 1], st = navAt(navs, S, 12);
      mkt = end && st ? `<div class="mini"><span>${ci == 0 ? 'Nifty 50' : 'Gold'} over ${months} months</span><b class="${end[1] >= st[1] ? 'g' : 'r'}">${pctS(end[1] / st[1] - 1)}</b></div><p class="hint2">${fdate(st[0])} to ${fdate(end[0])}, using the price of ${esc(nm)}.</p>` : '<p class="hint2">Not enough price history to compare.</p>';
    } catch (e) { mkt = '<p class="hint2">I could not load market prices right now. Check your internet and try again.</p>'; }
  } else mkt = `<p class="hint2">I do not have a price source for ${esc(name)} yet. Your own holdings are shown above.</p>`;
  el.innerHTML = `<div class="wcres"><b>${esc(name)}, last ${months} months</b></div>${mine}${mkt}`;
}
