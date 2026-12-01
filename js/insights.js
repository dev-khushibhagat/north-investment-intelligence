/*
 * The cards added from user feedback: a holdings list with fund detail, a check-up of plain
 * observations, and a forecast. Everything is computed from the live portfolio, so each card
 * changes when the person adds money, takes money out or adds a goal.
 */

/* ---------- Investments: every holding, worked out from the transaction ledger ---------- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fdate = (iso) => (iso ? +iso.slice(8) + ' ' + MON[+iso.slice(5, 7) - 1] + ' ' + iso.slice(0, 4) : 'Date not known');
const pctS = (x) => (x == null ? '–' : (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(1) + '%');
const gainS = (v, inv, known) => (known === false ? '–' : (v - inv >= 0 ? '+' : '−') + fmtL(Math.abs(v - inv)));
const priceS = (p) => '₹' + (p >= 100 ? p.toFixed(0) : p.toFixed(2));
const openCls = new Set();
function renderHoldings() {
  const el = $('#hold');
  if (!el) return;
  const all = holdingsFromLedger(),
    tot = all.reduce((a, h) => a + h.value, 0) || 1,
    px = portfolioXirr(all);
  $('#holdsub').textContent = all.length ? `Tap a group to open it, then a fund for its transactions.` : 'Add a transaction to start.';
  if (!all.length) {
    el.innerHTML = '<div class="empty"><b>No investments yet</b><span>Add a transaction or import your holdings.</span></div>';
    return;
  }
  const flat = [];
  el.innerHTML =
    AL.map((cl, ci) => {
      const hs = all.filter((h) => h.cls == ci).sort((a, b) => b.value - a.value);
      if (!hs.length) return '';
      const val = hs.reduce((a, h) => a + h.value, 0),
        inv = hs.reduce((a, h) => a + h.invested, 0),
        known = hs.every((h) => h.gainKnown);
      return `<details class="grp" data-c="${ci}"${openCls.has(ci) ? ' open' : ''}><summary><i style="background:var(${cl[2]})"></i><span class="gn">${cl[0]}<small>${hs.length} investment${hs.length == 1 ? '' : 's'} · ${((val * 100) / tot).toFixed(0)}% of portfolio</small></span><span class="gv">${fmtL(val)}<small>${known ? gainS(val, inv, true) : ''}</small></span></summary>${hs
        .map((h) => {
          flat.push(h.name);
          return `<button type="button" class="hrow2" data-i="${flat.length - 1}"><span class="hn">${esc(h.name)}<small>${h.gainKnown ? gainS(h.value, h.invested, true) + ' · ' : ''}${((h.value * 100) / tot).toFixed(1)}%</small>${benchChip(h)}</span><span class="n k3">${fmtL(h.value)}</span><span class="n k5" title="${h.xirr == null ? 'Needs purchase dates and at least two months of history' : 'Yearly rate from your dated transactions'}">${pctS(h.xirr)}<small>XIRR</small></span></button>`;
        })
        .join('')}</details>`;
    }).join('') + `<p class="hint2">Portfolio XIRR ${px == null ? '–, it needs a purchase date for every investment' : pctS(px) + ' a year'}.</p>`;
  el.querySelectorAll('details.grp').forEach((d) => d.addEventListener('toggle', () => (d.open ? openCls.add(+d.dataset.c) : openCls.delete(+d.dataset.c))));
  el.querySelectorAll('.hrow2').forEach(
    (b) =>
      (b.onclick = () => {
        const name = flat[+b.dataset.i];
        logEvent('Holding Opened', 'Investments', { m: ownMode() ? { own: true } : { fund: name } });
        showView('fund', name);
      }),
  );
}

/* ---------- One fund's own page ---------- */
let txAll = false;
function renderFund() {
  const el = $('#fund');
  if (!el) return;
  const h = holdingsFromLedger().find((x) => x.name == curFund);
  if (!h) {
    el.innerHTML = '<button class="back" type="button" data-go="inv">← Investments</button><div class="empty"><b>This investment is no longer in your portfolio.</b></div>';
    return;
  }
  const sipIds = sipIdSet(h.txs, isoDate(new Date())),
    mySip = sipSeries(h.txs, isoDate(new Date())).filter((x) => x.active)[0],
    txs = h.txs.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    shown = txAll ? txs : txs.slice(0, 8),
    g = h.value - h.invested,
    amtOnly = h.txs.some((x) => x.amt),
    row = (x) => {
      const gross = x.type == 'open' ? x.amount : x.qty * x.price,
        tot = Math.round(gross + (x.type == 'buy' ? x.charges || 0 : -(x.charges || 0))),
        e = x.est ? '≈ ' : '';
      return `<tr><td>${fdate(x.date)}</td><td class="${x.type}">${x.type == 'buy' ? (x.est || x.amt || sipIds.has(x.id) ? 'SIP' : 'Buy') : x.type == 'sell' ? 'Sell' : 'Opening balance'}</td><td class="n"><b>${fmt(tot)}</b></td><td class="n">${x.type == 'open' || x.amt ? '–' : e + +x.qty.toFixed(3)}</td><td class="n">${x.type == 'open' || x.amt ? '–' : e + priceS(x.price)}</td><td class="n">${x.charges ? fmt(x.charges) : '–'}</td></tr>`;
    };
  el.innerHTML = `<button class="back" type="button" data-go="inv">← Investments</button>
    <div class="rowh"><div><h2>${esc(h.name)}</h2><div class="sub">${AL[h.cls][0]}</div></div>
    <div class="mact" style="margin:0">${ownMode() ? `<button class="sb" type="button" data-val="${esc(h.name)}">Update today’s value</button>` : ''}<button class="sb" type="button" data-open="tx" data-fund="${esc(h.name)}">＋ Add transaction</button></div></div>
    ${ownMode() && amtOnly && Math.abs(h.value - h.invested) < 1 && !(PF.vdate && PF.vdate[h.name]) ? '<p class="hint2" style="color:var(--bad)">I do not have today’s value for this fund yet, so the gain shows as zero. Tap “Update today’s value” and type what your app shows.</p>' : ''}
    ${ownMode() ? (() => { const pi = priceInfo(h); return `<p class="hint2"${pi.stale ? ' style="color:var(--bad)"' : ''}><b>Price as of ${pi.asOf ? fdate(pi.asOf) : 'unknown'}</b>${pi.how ? ' · ' + pi.how : ''}.${pi.stale ? ' This may be old. Tap “Update today’s value”' + (benchKeyFor(h) && /fund|plan/i.test(h.name) ? ' or “Refresh prices”' : '') + '.' : ''}</p>`; })() : ''}
    <div class="kv"><div><small>Current value</small><b>${fmtL(h.value)}</b></div>
    <div><small>Invested</small><b>${h.gainKnown ? fmtL(h.invested) : '–'}</b></div>
    <div><small>Gain</small><b class="${g >= 0 ? 'g' : 'r'}">${h.gainKnown ? (g >= 0 ? '+' : '−') + fmtL(Math.abs(g)) + ' · ' + pctS(h.invested ? g / h.invested : 0) : '–'}</b></div>
    <div><small>XIRR (your timing)</small><b>${pctS(h.xirr)}</b></div>
    ${amtOnly ? '' : `<div><small>Units held</small><b>${+h.qty.toFixed(3)}</b></div>`}
    ${amtOnly ? '' : `<div><small>Average cost</small><b>${h.gainKnown && h.qty ? priceS(h.avgPrice) : '–'}</b></div>`}
    ${amtOnly ? '' : `<div><small>Latest price</small><b>${priceS(h.price)}</b></div>`}</div>
    ${h.xirr == null ? '<p class="hint2">XIRR needs a date for each purchase and at least two months of history.</p>' : ''}
    ${mySip ? `<p class="hint2">Running SIP: about ${fmt(mySip.amount)} a month since ${fdate(mySip.first)}. I worked this out from your buys. It is not a setting.</p>` : ''}
    <h3 style="margin:22px 0 6px;font-size:16px">Transactions</h3>
    <div style="overflow-x:auto"><table class="ttab"><thead><tr><th>Date</th><th>Type</th><th class="n">Amount</th><th class="n">Units</th><th class="n">Price</th><th class="n">Charges</th></tr></thead><tbody>${shown.map(row).join('')}</tbody></table></div>
    ${txs.length > 8 ? `<button class="sb" id="txmore" type="button" style="margin-top:10px">${txAll ? 'Show fewer' : 'Show all ' + txs.length}</button>` : ''}
    ${txs.some((x) => x.est) ? '<p class="hint2">≈ means you gave only the amount, so units and price are estimated from the latest price. Amount and XIRR are not affected.</p>' : ''}
    <div id="fbench"></div>`;
  const more = $('#txmore');
  if (more) more.onclick = () => ((txAll = !txAll), renderFund());
  if (typeof renderBench == 'function') renderBench(h);
}

/* ---------- Needs your attention: every item carries its reason ---------- */
function attentionItems() {
  const w = snapshotWorld(),
    out = [];
  if (!w.total) return out;
  mixStatus().filter((r) => r.off).forEach((r) =>
    out.push({
      kind: 'mix',
      title: `${r.name} is ${Math.round(Math.abs(r.drift))} points ${r.drift > 0 ? 'above' : 'below'} your target`,
      text: `${Math.round(r.share)}% of your portfolio now, against your ${Math.round(r.target)}% ${PF.risk == 'custom' ? '' : RISK[PF.risk].label.toLowerCase() + ' '}target.`,
      go: 'inv',
      label: 'See the options',
    }),
  );
  if (typeof benchAttention == 'function') out.push(...benchAttention());
  return out;
}
function addReminder(text, kind, extra) {
  PF.todos = (PF.todos || []).concat({ id: 'td' + Date.now() + Math.floor(Math.random() * 99), text, kind: kind || 'todo', at: Date.now(), ...(extra || {}) });
  savePF();
}
function renderAttention() {
  const el = $('#att');
  if (!el) return;
  const items = attentionItems(),
    tdel = $('#todos'),
    todos = (PF.todos || []).map((t) => `<div class="ci todo"><i></i><div><b>${t.kind == 'step-up' || t.kind == 'rebalance' ? 'Do this in your broker app' : 'To do'}</b><span>${esc(t.text)}</span>${(t.lines || []).length ? `<ul class="tdl">${t.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}<div class="mact" style="justify-content:flex-start;margin:6px 0 0"><button class="sb p" type="button" data-td="${t.id}" data-do="done">I did it</button><button class="sb" type="button" data-td="${t.id}" data-do="drop">Dismiss</button></div></div></div>`).join('');
  if (tdel) {
    tdel.innerHTML = todos;
    tdel.closest('.card').style.display = todos ? '' : 'none';
  }
  el.innerHTML = (items.length
    ? items
        .map(
          (it, i) =>
            `<div class="ci look"><i></i><div><b>${esc(it.title)}</b><span>${esc(it.text)}</span><button class="sb" type="button" data-go="${it.go}"${it.arg ? ` data-arg="${esc(it.arg)}"` : ''} data-log="${it.kind}">${esc(it.label)}</button></div></div>`,
        )
        .join('')
    : `<div class="ci ok"><i></i><div><b>Nothing else needs a look</b><span>Your mix is within ${DRIFT} points of your target and no fund is clearly behind its benchmark.</span></div></div>`);
  (tdel || el).querySelectorAll('[data-td]').forEach((b) => (b.onclick = () => {
    const td = (PF.todos || []).find((t) => t.id == b.dataset.td);
    if (td && td.hid && b.dataset.do == 'done' && GOAL_PLAN[td.goal]) (GOAL_PLAN[td.goal].hist || []).forEach((h) => { if (h.id == td.hid) { h.done = true; h.doneAt = ymNowS(); } });
    if (td && td.kind == 'rebalance' && b.dataset.do == 'done') CHANGES.unshift({ id: 'u' + Date.now(), title: 'Rebalancing done', text: [td.text].concat(td.lines || []).join(' '), effect: 'Tell me the buys and sells so the numbers update, for example “moved ₹50,000 from Metals to Debt”.' });
    PF.todos = (PF.todos || []).filter((t) => t.id != b.dataset.td);
    savePF();
    logEvent(b.dataset.do == 'done' ? 'Todo Done' : 'Todo Dismissed', 'Home');
    renderAll();
  }));
  el.querySelectorAll('[data-log]').forEach((b) => b.addEventListener('click', () => logEvent('Attention Item Opened', 'Home', { m: { kind: b.dataset.log } })));
}

/* Next month's money, split to bring the mix back: what to pause, how much where, for how long. */
function monthlyBlock() {
  const r = monthlyRebalance();
  if (!r || !r.first) return '';
  const r100 = (x) => Math.round(x / 100) * 100, end = new Date(PORTFOLIO_AS_OF.getFullYear(), PORTFOLIO_AS_OF.getMonth() + r.months, 1);
  const rows = r.rows.map((x, i) => ({ n: x.name, u: r100(r.usual[i]), f: r.first[i] < r.M * 0.03 ? 0 : r100(r.first[i]) })).filter((x) => x.u > 0 || x.f > 0);
  return `<div class="opt2"><b>Best way: change where your monthly ${fmt(r.M)} goes</b>
    <table class="mtab"><tr><th></th><th>Usually</th><th>Next month</th></tr>${rows.map((x) => `<tr><td>${esc(x.n)}</td><td>${fmt(x.u)}</td><td>${x.f == 0 ? '<b class="r">Pause</b>' : '<b>' + fmt(x.f) + '</b>'}</td></tr>`).join('')}</table>
    <div class="mact" style="justify-content:flex-start;margin:8px 0"><button class="sb p" type="button" data-rbtodo="monthly">Add to my to-dos</button></div><p class="hint2">${r.converged ? `Do this for about <b>${r.months} month${r.months == 1 ? '' : 's'}</b> (until ${MONTH_NAMES[end.getMonth()]} ${end.getFullYear()}). Then go back to your usual split.` : `With your monthly money alone this would take more than ${Math.floor(r.months / 12)} years. Move some money as well (below), or invest more each month.`}</p></div>`;
}

/* ---------- Target mix: two thin bars and what is off ---------- */
function mixCardHTML(open) {
  const rows = mixStatus().filter((r) => r.share > 0.4 || r.target > 0),
    opt = rebalanceOptions(),
    off = rows.filter((r) => r.off),
    nOff = off.length;
  return `<p class="mixsum ${nOff ? 'warn' : 'ok'}">${nOff ? `${nOff} of ${rows.length} types are away from your target.` : 'Your mix is on target.'}</p>
    <div class="mixlist">${rows.map((r) => {
      const d = Math.round(r.share - r.target), isOff = r.off;
      return `<div class="mrow"><div class="mtop"><b>${r.name}</b><span>${Math.round(r.share)}% <small>of your money · target ${Math.round(r.target)}%</small></span></div>
        <div class="mbar"><i style="width:${Math.min(100, r.share)}%;background:var(${AL[r.i][2]})"></i><u style="left:${Math.min(100, r.target)}%"></u></div>
        <div class="mnote ${isOff ? 'off' : 'on'}">${isOff ? (d > 0 ? `${d} points too much` : `${-d} points too little`) : 'On target'}</div></div>`;
    }).join('')}</div>
    ${opt && (opt.moves.length || opt.adds.length) && off.length ? `<details class="opts"${open ? ' open' : ''}><summary>Ways back to your target</summary>
        ${monthlyBlock()}
        ${opt.moves.length ? `<div class="opt2"><b>Or move money you already have</b> <small>(do all of these together)</small><ul>${opt.moves.map((m) => `<li>About ${fmt(Math.round(m.amt / 100) * 100)} from ${m.from} to ${m.to}</li>`).join('')}</ul><div class="mact" style="justify-content:flex-start;margin:8px 0"><button class="sb p" type="button" data-rbtodo="moves">Add to my to-dos</button></div></div>` : ''}
        ${opt.adds.length ? `<div class="opt2"><b>Or, if you have extra lump-sum money</b><ul>${opt.adds.map((a) => `<li>About ${fmt(Math.round(a.amt / 100) * 100)} to ${a.name}</li>`).join('')}</ul></div>` : ''}
        <p class="hint2">Pick one way, not all. This is only maths on your target and it ignores market moves, so check this page again each month. It is not advice. Record what you do with “Add a transaction”.</p></details>` : ''}`;
}
function bindRebalance(el) {
  el.querySelectorAll('[data-rbtodo]').forEach((b) => (b.onclick = () => {
    if (b.dataset.rbtodo == 'monthly') {
      const r = monthlyRebalance(); if (!r || !r.first) return;
      const r100 = (x) => Math.round(x / 100) * 100, lines = r.rows.map((x, i) => ({ n: x.name, f: r.first[i] < r.M * 0.03 ? 0 : r100(r.first[i]), u: r100(r.usual[i]) })).filter((x) => x.f > 0 || x.u > 0).map((x) => (x.f == 0 ? `Pause ${x.n}` : `${x.n}: ${fmt(x.f)}`));
      PF.todos = (PF.todos || []).filter((t) => t.key != 'rb-monthly');
      addReminder(`Next month, split your ${fmt(r.M)} like this in your broker app (for about ${r.months} month${r.months == 1 ? '' : 's'}). Then record your buys as usual.`, 'rebalance', { key: 'rb-monthly', lines });
    } else {
      const o = rebalanceOptions(); if (!o) return;
      PF.todos = (PF.todos || []).filter((t) => t.key != 'rb-moves');
      addReminder('Move this money. Then tell me here, for example: “moved ' + fmt(Math.round(o.moves[0].amt / 100) * 100).replace('₹', '') + ' from ' + o.moves[0].from + ' to ' + o.moves[0].to + '”.', 'rebalance', { key: 'rb-moves', moves: true, lines: o.moves.map((m) => `Move ${fmt(Math.round(m.amt / 100) * 100)} from ${m.from} to ${m.to}`) });
    }
    logEvent('Rebalance Todo Added', 'Funds');
    renderAll();
    banner('<b>Added.</b> It is in your to-do list on Home.', false);
  }));
}
function renderTarget() {
  const el = $('#tgt');
  if (!el) return;
  $('#tgsub').textContent = `${PF.risk == 'custom' ? 'Your own target' : RISK[PF.risk].label + ' target'}, flagged beyond ${DRIFT} points.`;
  el.innerHTML = mixCardHTML(false);
  bindRebalance(el);
}

/* ---------- Home: when it was last updated, and the latest entries ---------- */
function renderLast() {
  const el = $('#lastupd');
  if (!el) return;
  const dated = LEDGER.filter((x) => x.date).map((x) => x.date).sort();
  if (!dated.length) {
    el.innerHTML = '<span class="stale">No transaction dates yet. Add transactions to see when you last updated.</span>';
    return;
  }
  const last = dated[dated.length - 1],
    days = Math.floor((Date.now() - Date.parse(last + 'T00:00:00Z')) / 864e5);
  el.innerHTML = `<span class="${days > 30 ? 'stale' : ''}">Last transaction: ${days <= 0 ? 'today' : days == 1 ? 'yesterday' : days + ' days ago'} (${fdate(last)}).${days > 30 ? ' Forgot to add anything?' : ''}</span>`;
}
function renderRecent() {
  const el = $('#rec');
  if (!el) return;
  const items = LEDGER.filter((x) => x.date).slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 4);
  el.innerHTML = items.length
    ? items.map((x) => `<div class="ci"><i style="background:var(${x.type == 'sell' ? '--bad' : '--good'})"></i><div><b>${x.type == 'sell' ? 'Sold' : x.type == 'buy' ? 'Bought' : 'Added'} ${esc(x.name)}</b><span>${fdate(x.date)}${x.type == 'open' ? '' : ' · ' + +x.qty.toFixed(3) + ' at ' + priceS(x.price)}</span></div></div>`).join('')
    : '<div class="empty"><b>Nothing recorded yet</b><span>Say or type what you bought or sold, and it appears here.</span></div>';
}


/* ---------- Home: each goal in one line, with the step-up button right there ---------- */
function renderHomeGoals() {
  const el = $('#hgoals');
  if (!el) return;
  if (!GL.length) { el.innerHTML = '<div class="empty"><b>No goals yet</b><span>A goal is something you save towards: a trip, a home, a safety net.</span><button class="sb p" data-open="goal">Add your first goal</button></div>'; return; }
  el.innerHTML = GL.map((g, i) => {
    const p = GOAL_PLAN[g[0]] || {}, dated = !isNaN(monthsToDate(ymOfLabel(p.deadline || g[4]))), short = p.needed && p.monthly && p.needed > p.monthly * 1.02 ? Math.round((p.needed - p.monthly) / 100) * 100 : 0;
    return `<div class="hg"><div class="hgt"><b>${esc(g[0])}</b><span>₹${g[1]} of ₹${g[2]} · by ${esc(g[4])}</span></div><div class="bar"><div style="width:${g[3]}%"></div></div>
      <div class="hgs">${!dated ? '<span class="mut">Long-term goal</span>' : short ? `<span class="bad">Short by ${fmt(short)} a month</span><button class="sb p" type="button" data-step="${i}">Step up</button>` : '<span class="good">On track at ' + fmt(p.monthly || 0) + ' a month</span>'}</div></div>`;
  }).join('');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-step]');
  if (b) { e.preventDefault(); openEditGoal(+b.dataset.step, { suggest: true }); }
});

/* Monthly saving history for a goal: how the SIP changed over the months and years. */
function sipHistHTML(name) {
  const h = typeof sipHist == 'function' ? sipHist(name) : [];
  if (!h.length) return '';
  const row = (x) => { const [y, m] = x.ym.split('-'); const dlt = x.was != null ? x.monthly - x.was : 0;
    return `<div><span>${MON[+m - 1]} ${y}${x.was != null ? (x.done ? ' · done in app' : ' · to do in app') : ' · start'}</span><b>${fmt(x.monthly)}${x.was != null ? ` <small class="${dlt >= 0 ? 'g' : 'r'}">${dlt >= 0 ? '+' : '−'}${fmt(Math.abs(dlt))}</small>` : ''}</b></div>`; };
  return `<details class="siph"><summary>Monthly saving history (${h.length})</summary>${h.slice().reverse().map(row).join('')}</details>`;
}

/* A small label under a fund in the list: how it compares with its benchmark, or what is missing. */
function benchChip(h) {
  if (typeof benchKeyFor != 'function') return '';
  const k = benchKeyFor(h);
  if (!k) return '';
  const r = typeof BENCHRES != 'undefined' ? BENCHRES[h.name] : null;
  if (r && r.status == 'ok' && r.cmp.label) return `<small><span class="chip2 ${{ Ahead: 'on', 'In line': 'on' }[r.cmp.label] || 'off'}">${r.cmp.label}</span> vs ${BENCHES[k].label}</small>`;
  return ownMode() ? `<small class="mut">vs ${BENCHES[k].label}: open to compare</small>` : `<small class="mut">vs ${BENCHES[k].label}</small>`;
}

/* When was this investment last priced, and where did the price come from? Shown so nobody mistakes an old price for today's. */
function priceInfo(h) {
  const vd = PF.vdate && PF.vdate[h.name], src = PF.vsrc && PF.vsrc[h.name];
  const priced = (h.txs || []).filter((x) => x.date && !x.amt && !x.est && x.type != 'open').map((x) => x.date).sort().pop();
  const asOf = vd || priced || null,
    how = vd ? ({ amfi: 'public AMFI price', file: 'your holdings file', you: 'value you entered' }[src] || 'value you entered') : priced ? 'price from your last order' : '';
  const days = asOf ? Math.floor((Date.now() - Date.parse(asOf + 'T00:00:00Z')) / 864e5) : null;
  return { asOf, how, days, stale: days == null || days > 7 };
}
