/*
 * Review (the deeper audit), the transaction calendar, and the goal what-if.
 * The history is built from the transaction ledger, so it needs dated transactions to say anything.
 */
let rvMonths = 12,
  calY = new Date().getFullYear(),
  calM = new Date().getMonth(),
  calDay = null;
const pad = (n) => String(n).padStart(2, '0');
const monthEnd = (y, m) => y + '-' + pad(m + 1) + '-' + pad(new Date(y, m + 1, 0).getDate());

function historySeries(months) {
  const dated = LEDGER.filter((x) => x.date).map((x) => x.date).sort();
  if (!dated.length) return [];
  const now = new Date(),
    first = new Date(dated[0] + 'T00:00:00Z');
  let y = first.getUTCFullYear(),
    m = first.getUTCMonth();
  const pts = [];
  while (y < now.getFullYear() || (y == now.getFullYear() && m <= now.getMonth())) {
    const iso = y == now.getFullYear() && m == now.getMonth() ? isoDate(now) : monthEnd(y, m);
    pts.push({ label: MON[m] + (m == 0 || !pts.length ? ' ' + String(y).slice(2) : ''), iso, ...snapshotAt(iso) });
    if (++m > 11) (m = 0), y++;
  }
  const hs = holdingsFromLedger();
  pts[pts.length - 1].value = hs.reduce((a, h) => a + h.value, 0); // today is the real value
  pts[pts.length - 1].invested = hs.reduce((a, h) => a + h.invested, 0);
  return months ? pts.slice(-(months + 1)) : pts;
}
function attentionHTML(items) {
  return items.length
    ? items.map((it) => `<div class="ci look"><i></i><div><b>${esc(it.title)}</b><span>${esc(it.text)}</span><button class="sb" type="button" data-go="${it.go}"${it.arg ? ` data-arg="${esc(it.arg)}"` : ''}>${esc(it.label)}</button></div></div>`).join('')
    : '<div class="ci ok"><i></i><div><b>Nothing stands out</b><span>No goal is behind, the mix is within range, and no fund is flagged.</span></div></div>';
}
/* ---------- Review: what happened, in plain numbers ---------- */
const sgn = (n) => (n >= 0 ? '+' : '−') + fmtL(Math.abs(n));
function periodCalc(S, nm, hs) {
  const ent = LEDGER.filter((x) => x.date && (!nm || x.name == nm)).sort(txOrder),
    start = S ? snapshotAt(S, nm).value : 0,
    flows = [];
  let added = 0;
  ent.filter((x) => !S || x.date > S).forEach((x) => {
    if (x.type == 'buy') { const a = x.qty * x.price + (x.charges || 0); added += a; flows.push({ t: toT(x.date), v: -a, d: x.date }); }
    else if (x.type == 'sell') { const a = x.qty * x.price - (x.charges || 0); added -= a; flows.push({ t: toT(x.date), v: a, d: x.date }); }
    else if (x.type == 'open') { const a = x.invested == null ? x.amount : x.invested; added += a; flows.push({ t: toT(x.date), v: -a, d: x.date }); }
  });
  const end = hs.filter((h) => !nm || h.name == nm).reduce((t, h) => t + h.value, 0), today = isoDate(new Date()),
    all = (start > 0 ? [{ t: toT(S), v: -start, d: S }] : []).concat(flows);
  return { start, added, end, gain: end - start - added, flows: all, today, xirr: xirr(all.concat([{ t: toT(today), v: end }])) };
}
/* The same money, put into the Nifty 50 on the same days. Example numbers in the sample, real prices on your own portfolio. */
async function niftyIf(c) {
  const spent = c.start + c.added;
  if (!c.flows.length || !(spent > 0)) return null;
  let end;
  if (!ownMode()) {
    end = c.flows.reduce((t, f) => t + -f.v * Math.pow(1.12, (toT(c.today) - f.t) / (365 * DAY)), 0);
  } else {
    const { navs } = await loadNavs(BENCHES.nifty50.fixed.code);
    let units = 0;
    for (const f of c.flows) { const n = navAt(navs, f.d, 10); if (!n) return null; units += -f.v / n[1]; }
    end = units * navs[navs.length - 1][1];
  }
  return { gain: end - spent, xirr: xirr(c.flows.concat([{ t: toT(c.today), v: end }])) };
}
function habitHTML(months) {
  const planned = MONTHLY_INVESTING || 0, now = new Date();
  if (!(planned > 0)) return '';
  const firstKey = LEDGER.filter((x) => x.date).map((x) => x.date).sort()[0].slice(0, 7), n = Math.min(12, Math.max(3, months || 12)), cells = [];
  for (let i = n; i >= 1; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1), key = d.getFullYear() + '-' + pad(d.getMonth() + 1);
    const got = LEDGER.filter((x) => x.type == 'buy' && x.date && x.date.startsWith(key)).reduce((t, x) => t + x.qty * x.price, 0);
    if (key < firstKey) continue;
    cells.push({ key, m: MON[d.getMonth()], y: d.getFullYear(), hit: got >= planned * 0.75, got });
  }
  if (!cells.length) return '';
  const hit = cells.filter((c) => c.hit).length, missed = cells.filter((c) => !c.hit);
  return `<h3 class="mh" style="margin-top:18px">Did you stick to your plan?</h3>
  <p class="rvl">You plan to put in <b>${fmt(planned)}</b> a month. You did it in <b>${hit} of ${cells.length} month${cells.length == 1 ? '' : 's'}</b>.</p>
  <div class="hab">${cells.map((c) => `<span class="${c.hit ? 'y' : 'n'}" title="${c.m} ${c.y}: ${fmt(Math.round(c.got))}"><i></i>${c.m[0]}</span>`).join('')}</div>
  ${missed.length ? `<p class="hint2">Short in: ${missed.map((c) => c.m + ' ' + c.y).join(', ')}.</p>` : ''}`;
}
let rvTok = 0;
function renderReview() {
  const el = $('#rv');
  if (!el) return;
  if (typeof renderForecast == 'function') renderForecast();
  $$('#rvp button').forEach((b) => b.classList.toggle('on', +b.dataset.p == rvMonths));
  const dated = LEDGER.filter((x) => x.date).map((x) => x.date).sort(), hs = holdingsFromLedger();
  if (!dated.length || LEDGER.some((x) => !x.date) || hs.some((h) => h.undated || !h.gainKnown)) {
    $('#rvsub').textContent = 'Needs dated transactions';
    el.innerHTML = '<div class="empty"><b>Not enough history yet</b><span>The review needs a date on every transaction. Use the spreadsheet template, upload your order history, or add transactions with dates.</span></div>';
    return;
  }
  const today = new Date(), first = dated[0];
  let S = null, label;
  if (rvMonths) { const d = isoDate(new Date(today.getFullYear(), today.getMonth() - rvMonths, today.getDate())); if (d > first) S = d; }
  label = S ? ({ 3: 'in the last 3 months', 6: 'in the last 6 months', 12: 'in the last year', 36: 'in the last 3 years' }[rvMonths]) : 'since you started';
  const c = periodCalc(S, null, hs);
  $('#rvsub').textContent = `${fdate(S || first)} to ${fdate(isoDate(today))}`;
  const rows = hs.map((h) => ({ n: h.name, g: periodCalc(S, h.name, hs).gain })).sort((a, b) => b.g - a.g),
    list = rows.length > 6 ? rows.slice(0, 4).concat(rows.slice(-2)) : rows;
  el.innerHTML = `<div class="rvbig ${c.gain >= 0 ? 'g' : 'r'}">${sgn(c.gain)}</div>
    <div class="rvl">you ${c.gain >= 0 ? 'gained' : 'lost'} ${label}</div>
    <div class="rvx">${c.xirr == null ? 'Yearly rate (XIRR): needs at least 2 months of dated transactions' : `<b>${pctS(c.xirr)} a year</b> (XIRR)`}</div>
    <div class="mini"><span>${S ? 'Worth at the start' : 'Worth at the start'}</span><b>${fmtL(c.start)}</b></div>
    <div class="mini"><span>You ${c.added >= 0 ? 'added' : 'took out'}</span><b>${c.added >= 0 ? '+' : '−'}${fmtL(Math.abs(c.added))}</b></div>
    <div class="mini"><span>Market ${c.gain >= 0 ? 'gain' : 'loss'}</span><b class="${c.gain >= 0 ? 'g' : 'r'}">${sgn(c.gain)}</b></div>
    <div class="mini"><span><b>Worth now</b></span><b>${fmtL(c.end)}</b></div>
    ${S ? '<p class="hint2">Worth at the start is worked out from the prices in your own transactions.</p>' : ''}
    <h3 class="mh" style="margin-top:18px">Against the Nifty 50</h3>
    <div id="rvn" class="rvl">Checking…</div>
    ${rows.length ? `<h3 class="mh" style="margin-top:18px">What earned the most</h3>${list.map((r) => `<div class="mini"><span>${esc(r.n)}</span><b class="${r.g >= 0 ? 'g' : 'r'}">${sgn(r.g)}</b></div>`).join('')}` : ''}
    ${habitHTML(rvMonths)}`;
  const tok = ++rvTok;
  niftyIf(c).then((n) => {
    if (tok != rvTok || !$('#rvn')) return;
    $('#rvn').innerHTML = !n ? 'No Nifty 50 prices could be loaded right now.' :
      `If the same money had gone into the Nifty 50 on the same days, you would have <b>${sgn(n.gain)}</b>${n.xirr == null ? '' : ` (${pctS(n.xirr)} a year)`}. You are <b class="${c.gain - n.gain >= 0 ? 'g' : 'r'}">${c.gain - n.gain >= 0 ? 'ahead by' : 'behind by'} ${fmtL(Math.abs(c.gain - n.gain))}</b>.${ownMode() ? '' : ' <span class="hint2">Example only.</span>'}`;
  }).catch(() => { if (tok == rvTok && $('#rvn')) $('#rvn').textContent = 'Could not reach the price service. Try again on a normal browser with internet.'; });
  renderCalendar();
}
$$('#rvp button').forEach((b) => (b.onclick = () => ((rvMonths = +b.dataset.p), logEvent('Review Period', 'Review', { m: { months: rvMonths } }), renderReview())));

/* ---------- Calendar ---------- */
function renderCalendar() {
  const el = $('#cal');
  if (!el) return;
  const by = {};
  LEDGER.filter((x) => x.date).forEach((x) => (by[x.date] = (by[x.date] || []).concat(x)));
  if (!renderCalendar.init) {
    renderCalendar.init = true;
    const last = Object.keys(by).sort().pop();
    if (last && !Object.keys(by).some((d) => d.startsWith(calY + '-' + pad(calM + 1)))) (calY = +last.slice(0, 4)), (calM = +last.slice(5, 7) - 1);
  }
  const first = new Date(calY, calM, 1),
    lead = (first.getDay() + 6) % 7,
    days = new Date(calY, calM + 1, 0).getDate(),
    today = isoDate(new Date());
  let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<div class="cd h">${d}</div>`).join('') + '<div class="cd"></div>'.repeat(lead);
  for (let d = 1; d <= days; d++) {
    const iso = calY + '-' + pad(calM + 1) + '-' + pad(d),
      t = by[iso];
    cells += `<button type="button" class="cd${t ? ' has' : ''}${iso == today ? ' today' : ''}${calDay == iso ? ' sel' : ''}" data-d="${iso}" aria-label="${d} ${MON[calM]}${t ? ', ' + t.length + ' transaction' + (t.length > 1 ? 's' : '') : ''}">${d}${t ? `<i class="${t.some((x) => x.type == 'sell') ? 's' : 'b'}"></i>` : ''}</button>`;
  }
  const sel = calDay && by[calDay];
  el.innerHTML = `<div class="calh">${MON[calM]} ${calY}</div><div class="calg">${cells}</div>${calDay ? `<div class="caldet"><b>${fdate(calDay)}</b>${sel ? sel.map((x) => `<div class="mini"><span>${x.type == 'sell' ? 'Sold' : x.type == 'buy' ? 'Bought' : 'Added'} ${esc(x.name)}</span><b>${x.type == 'open' ? fmt(Math.round(x.amount)) : +x.qty.toFixed(3) + ' × ' + priceS(x.price)}</b></div>`).join('') : '<span class="hint2">No transactions this day.</span>'}</div>` : ''}`;
  el.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => ((calDay = calDay == b.dataset.d ? null : b.dataset.d), renderCalendar())));
}
const calStep = (n) => {
  calM += n;
  if (calM < 0) (calM = 11), calY--;
  if (calM > 11) (calM = 0), calY++;
  calDay = null;
  renderCalendar();
};
$('#calp').onclick = () => calStep(-1);
$('#caln').onclick = () => calStep(1);

/* ---------- Goals: reach it sooner, and what extra money would do ---------- */
let wiGoal = 0,
  wiMonthly = null,
  wiTouched = false;
const addMonths = (n) => {
  const d = new Date(PORTFOLIO_AS_OF.getFullYear(), PORTFOLIO_AS_OF.getMonth() + n, 1);
  return MONTH_NAMES[d.getMonth()] + ' ' + d.getFullYear();
};
const monthsWord = (n) => (n >= 24 ? `${Math.floor(n / 12)} years${n % 12 ? ' ' + (n % 12) + ' months' : ''}` : n + ' month' + (n == 1 ? '' : 's'));
function renderWhatIf() {
  const el = $('#wi');
  if (!el) return;
  if (!GL.length) {
    el.innerHTML = '<div class="empty"><b>No goals yet</b><span>Add a goal and you can see what a different monthly amount does to it.</span><button class="sb p" data-open="goal">Add a goal</button></div>';
    return;
  }
  if (wiGoal >= GL.length) wiGoal = 0;
  const g = GL[wiGoal],
    plan = GOAL_PLAN[g[0]] || {},
    saved = GC[wiGoal] * 1e5,
    target = GT[wiGoal] * 1e5,
    base = plan.monthly || 0;
  if (!wiTouched || wiMonthly == null) wiMonthly = base;
  const maxM = Math.max(50000, Math.round(((plan.needed || base) * 2.5) / 1000) * 1000),
    n0 = monthsAtMonthly(saved, target, base),
    n1 = monthsAtMonthly(saved, target, wiMonthly),
    dl = monthsToDate(ymOfLabel(plan.deadline || g[4])),
    when = (n) => (n >= 600 ? 'not in 50 years' : addMonths(n)),
    gap = (n) => (!dl || n >= 600 ? '' : n == dl ? 'On time' : n < dl ? monthsWord(dl - n) + ' early' : monthsWord(n - dl) + ' late'),
    gcls = (n) => (!dl || n >= 600 ? '' : n <= dl ? 'g' : 'r');
  el.innerHTML = `<div class="seg wide" role="group" aria-label="Goal">${GL.map((x, i) => `<button type="button" data-g="${i}" class="${i == wiGoal ? 'on' : ''}">${esc(x[0])}</button>`).join('')}</div>
    <p class="wires" style="margin:10px 0 0">Goal: <b>${fmtL(target)}</b> by <b>${esc(plan.deadline || g[4])}</b></p>
    <label class="sl">Try a new monthly amount: <b>${fmt(wiMonthly)}</b><input id="wim" type="range" min="0" max="${maxM}" step="500" value="${Math.min(wiMonthly, maxM)}"></label>
    <div class="wicmp"><div><small>Now: ${fmt(base)} a month</small><b>${when(n0)}</b><span class="${gcls(n0)}">${gap(n0)}</span></div>
    <div class="${wiMonthly != base ? 'new' : ''}"><small>New: ${fmt(wiMonthly)} a month</small><b>${when(n1)}</b><span class="${gcls(n1)}">${gap(n1)}</span></div></div>
    <p class="hint2">Assumes ${ASSUMED_RETURN * 100}% growth a year. This is a guess, not a promise.</p>
    ${wiMonthly != base ? `<div class="mact" style="justify-content:flex-start"><button class="sb p" type="button" id="wiact">Use ${fmt(wiMonthly)} a month</button></div>` : ''}
    <h3 class="mh" style="margin-top:18px">I have extra money</h3>
    <div class="agef"><input id="wix" inputmode="numeric" placeholder="₹ amount, like 50000" aria-label="Extra money" style="width:min(260px,100%)"><button class="sb p" id="wixg" type="button">Which goal does it help?</button></div><div id="wixr"></div>`;
  el.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => ((wiGoal = +b.dataset.g), (wiTouched = false), renderWhatIf())));
  const sl = $('#wim');
  sl.oninput = () => {
    wiMonthly = +sl.value;
    wiTouched = true;
    renderWhatIf();
    const s2 = $('#wim');
    s2.focus();
    clearTimeout(renderWhatIf.t);
    renderWhatIf.t = setTimeout(() => logEvent('What If Adjusted', 'Goals', { m: { bandK: Math.round(wiMonthly / 1000) } }), 700);
  };
  const act = $('#wiact');
  if (act)
    act.onclick = () => {
      const snap = JSON.stringify(captureState()),
        r = editGoal(wiGoal, { target: GT[wiGoal] * 1e5, date: ymOfLabel(plan.deadline || g[4]), monthly: wiMonthly });
      if (!r.ok) return cbMsg(esc(r.error));
      undoS = snap;
      pend = null;
      wiTouched = false;
      renderAll();
      banner(`<b>${esc(g[0])}</b> is now ${fmt(wiMonthly)} a month. I added a to-do on Home. Change it in your app.`, false);
      logEvent('Plan Changed', 'Goals', { m: { goalIndex: wiGoal } });
    };
  $('#wixg').onclick = () => {
    const x = num($('#wix').value),
      out = $('#wixr');
    if (!(x >= 500)) return (out.innerHTML = '<p class="err">Enter an amount of at least ₹500.</p>');
    const rows = GL.map((gg, i) => {
      const p = GOAL_PLAN[gg[0]] || {},
        s = GC[i] * 1e5,
        t = GT[i] * 1e5,
        a = monthsAtMonthly(s, t, p.monthly || 0),
        b = monthsAtMonthly(Math.min(t - 1, s + x), t, p.monthly || 0);
      return { name: gg[0], sooner: a - b, now: a, after: b };
    }).sort((a, b) => b.sooner - a.sooner);
    out.innerHTML = `<div class="opt2"><b>${rows[0].sooner > 0 ? esc(rows[0].name) + ' gains the most' : 'No goal finishes much sooner'}</b><ul>${rows.map((r) => `<li>${esc(r.name)}: ${r.sooner > 0 ? monthsWord(r.sooner) + ' sooner' : 'no change'}</li>`).join('')}</ul><small>This is for a one-time amount. It is information, not advice.</small></div>`;
    logEvent('Extra Money Asked', 'Goals');
  };
}
function ymOfLabel(label) {
  const [mn, y] = String(label).split(' ');
  if (!y) return mn + '-12';
  return y + '-' + pad(MONTH_NAMES.indexOf(mn) + 1);
}
