/*
 * "I need ₹X": which holdings to sell, goal by goal, what each goal pays for it (a bigger monthly amount, a later date, or a bit of both),
 * and an estimate of the tax and exit charges. Estimates only. Not tax advice.
 */
const TAX_NOTE = 'Estimate only, not tax advice. FY 2026-27 rates: equity funds 20% within a year, 12.5% after (above ₹1.25 lakh gains a year); debt funds at your slab; gold and international funds 12.5% after 12 or 24 months, otherwise your slab; plus 4% cess. It assumes your ₹1.25 lakh yearly exemption is unused and ignores surcharge. Exit load is usually about 1% on equity funds within a year: check your fund.';
const slabNow = () => (PF.slab > 0 ? PF.slab : 30);
function taxKind(h) {
  if (h.cls == 0 || h.cls == 4) return { k: 'eq', m: 12 };
  if (h.cls == 1) return { k: 'slab', m: 0 };
  return { k: 'o', m: /etf|bees/i.test(h.name) ? 12 : 24 };
}
/* Units still held, oldest purchase first. */
function lotsOf(h) {
  const lots = [];
  LEDGER.filter((x) => x.name == h.name).slice().sort(txOrder).forEach((x) => {
    if (x.type == 'buy') lots.push({ date: x.date, q: x.qty, c: (x.qty * x.price + (x.charges || 0)) / x.qty });
    else if (x.type == 'open') { const q = x.amount / (h.price || 1); lots.push({ date: x.date, q, c: x.invested == null ? null : x.invested / q }); }
    else { let s = x.qty; while (s > 1e-9 && lots.length) { const t = Math.min(s, lots[0].q); lots[0].q -= t; s -= t; if (lots[0].q < 1e-9) lots.shift(); } }
  });
  return lots;
}
/* Sell `amt` rupees of a holding: the gain, the tax, the exit load. `ex` carries the equity exemption left. */
function sellEstimate(h, amt, ex) {
  const p = h.price, kind = taxKind(h), now = Date.now();
  let units = amt / p, gain = 0, tax = 0, load = 0, oldest = null, unknown = false;
  for (const l of lotsOf(h)) {
    if (units <= 1e-9) break;
    const t = Math.min(units, l.q); units -= t;
    if (l.c == null || !l.date) { unknown = true; continue; }
    const g = t * (p - l.c), days = (now - Date.parse(l.date + 'T00:00:00Z')) / 864e5, long = days > kind.m * 30.4;
    gain += g; if (oldest == null || days > oldest) oldest = days;
    if (g > 0) {
      if (kind.k == 'eq') { if (long) { const used = Math.min(ex.left, g); ex.left -= used; tax += (g - used) * 0.125; } else tax += g * 0.2; }
      else if (kind.k == 'slab') tax += g * slabNow() / 100;
      else tax += long ? g * 0.125 : g * slabNow() / 100;
    }
    if (kind.k == 'eq' && !long) load += t * p * 0.01;
  }
  return { gain, tax: tax * 1.04, load, unknown };
}
/* The most a goal can give up and still finish on time. */
function spareOf(gi) {
  const g = wcCalc(gi, 0); let lo = 0, hi = g.saved - 1;
  if (hi < 1000) return 0;
  for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (wcCalc(gi, mid).onTime) lo = mid; else hi = mid; }
  return Math.floor(lo / 1000) * 1000;
}
function buildPlan(W, urgent, exclude) {
  exclude = exclude || [];
  const hs = holdingsFromLedger(), byName = new Map(hs.map((h) => [h.name, h])), rem = {};
  hs.forEach((h) => (rem[h.name] = h.value));
  const taken = {}, lines = [];
  const take = (gi, h, want) => {
    const a = Math.floor(Math.min(want, rem[h.name]) / 100) * 100;
    if (a < 100) return 0;
    rem[h.name] -= a; taken[gi] = (taken[gi] || 0) + a;
    lines.push({ gi, fund: h.name, amt: a });
    return a;
  };
  const probe = (h) => { const e = sellEstimate(h, Math.min(h.value, 10000), { left: 125000 }); return (e.tax + e.load) / Math.max(1, Math.min(h.value, 10000)); };
  const claims = (gi) => GL[gi][5].map((c) => { const f = findH(c[0]); const h = f && byName.get(f[0]); return h ? { h, claim: c[1] * 1e5 } : null; }).filter(Boolean).sort((a, b) => probe(a.h) - probe(b.h));
  let need = W;
  const goalIdx = GL.map((g, i) => i).filter((i) => GL[i][0] != 'Retirement' && !exclude.includes(i)), em = goalIdx.filter((i) => /emergency/i.test(GL[i][0])), others = goalIdx.filter((i) => !em.includes(i));
  const fromGoal = (gi, limit) => { let got = 0; for (const c of claims(gi)) { if (need <= 0 || got >= limit) break; const a = take(gi, c.h, Math.min(need, limit - got, c.claim - 0)); need -= a; got += a; } return got; };
  if (urgent) em.forEach((gi) => { if (need > 0) fromGoal(gi, Math.min(need, wcCalc(gi, 0).saved)); });
  const free = freeFunds().map((f) => ({ ...f, h: byName.get(f.name) })).filter((f) => f.h).sort((a, b) => probe(a.h) - probe(b.h));
  free.forEach((f) => { if (need > 0) need -= take(-1, f.h, Math.min(need, f.amt)); });
  others.map((gi) => ({ gi, spare: spareOf(gi) })).sort((a, b) => b.spare - a.spare).forEach((x) => { if (need > 0 && x.spare >= 5000) fromGoal(x.gi, Math.min(need, x.spare)); });
  let guard = 0;
  while (need > 100 && guard++ < 8) {
    const pool = (list) => list.map((gi) => { const g = wcCalc(gi, 0), left = g.saved - (taken[gi] || 0), t = Math.min(need, left); if (t < 100) return null; const r = wcCalc(gi, (taken[gi] || 0) + t); return { gi, t, cost: r.needRound - r.monthly + (r.onTime ? 0 : 0) }; }).filter(Boolean).sort((a, b) => a.cost - b.cost);
    let cands = pool(others);
    if (!cands.length && !urgent) cands = pool(em);
    if (!cands.length) break;
    let got = 0;
    for (const c of cands) { got = fromGoal(c.gi, c.t); if (got) break; }
    if (!got && !urgent && !pool(em).length) break;
    if (!got) { const e2 = pool(em).find((c) => fromGoal(c.gi, c.t)); if (!e2) break; }
  }
  if (need > 100) return { short: need, lines, taken };
  const ex = { left: 125000 };
  lines.forEach((l) => { const h = byName.get(l.fund); Object.assign(l, sellEstimate(h, l.amt, ex), { cls: h.cls }); });
  const totTax = lines.reduce((a, l) => a + l.tax, 0), totLoad = lines.reduce((a, l) => a + l.load, 0);
  return { lines, taken, totTax, totLoad, W };
}
const ageText = (d) => (d == null ? '' : d >= 730 ? Math.floor(d / 365) + ' years' : d >= 60 ? Math.round(d / 30) + ' months' : Math.round(d) + ' days');

const _wph = patHTML, _wpb = patBind;
patHTML = function (c) {
  if (c.kind != 'withdraw') return _wph(c);
  const T = mixStatus()[0] ? mixStatus()[0].total : 0;
  return `<div class="wc"><div class="ans">You hold about <b>${fmt(Math.round(T))}</b> in total.</div>
  <label class="f" style="margin-top:14px">How much money do you need?</label>
  <div class="wcin"><span>₹</span><input inputmode="numeric" placeholder="for example 100000" value="${c.amount ? Math.round(c.amount) : ''}"><button type="button" class="sb p">Show plan</button></div>
  <label class="f" style="margin-top:10px">Your tax slab % (for the tax estimate)<input data-slab inputmode="numeric" style="width:90px;margin-left:8px" value="${slabNow()}"></label>
  <div class="wcout" aria-live="polite"></div></div>`;
};
patBind = function (turn, c) {
  if (c.kind != 'withdraw') return _wpb(turn, c);
  const root = turn.querySelector('.wc'), inp = root.querySelector('.wcin input'), out = root.querySelector('.wcout'), slab = root.querySelector('[data-slab]');
  const show = () => {
    const W = Math.round(parseFloat(inp.value.replace(/[^\d.]/g, '')) || 0);
    PF.slab = Math.min(60, Math.max(0, parseFloat(slab.value) || 30));
    if (!(W > 0)) { out.innerHTML = ''; return; }
    const T = mixStatus()[0] ? mixStatus()[0].total : 0;
    if (W > T) { out.innerHTML = `<p class="err">That is more than you hold (${fmt(Math.round(T))}).</p>`; return; }
    const plan = buildPlan(W, !!c.urgent, c.exclude);
    if (plan.short) { out.innerHTML = `<p class="err">I can only find ${fmt(W - plan.short)} outside your Retirement goal. The rest would have to come from Retirement.</p>`; return; }
    const groups = Object.keys(plan.taken).map(Number).sort((a, b) => (a < 0) - (b < 0) || a - b);
    const html = groups.map((gi) => {
      const ls = plan.lines.filter((l) => l.gi == gi), amt = plan.taken[gi], g = gi >= 0 ? wcCalc(gi, amt) : null, name = gi >= 0 ? GL[gi][0] : 'Money not set aside for a goal';
      const isEm = gi >= 0 && /emergency/i.test(name);
      return `<div class="wpg"><div class="wph"><b>${esc(name)}</b><b>${fmt(amt)}</b></div>${isEm ? `<p class="hint2">${c.urgent ? 'This is what an emergency fund is for.' : 'Keep this for real emergencies if you can.'}</p>` : ''}
        ${ls.map((l) => `<div class="wpl"><div><b>Sell ${fmt(l.amt)}</b> of ${esc(l.fund)}</div><small>${l.unknown ? 'I cannot work out the gain for this one.' : `Gain about ${fmt(Math.max(0, Math.round(l.gain)))}`}${l.unknown ? '' : ` · tax about <b>${fmt(Math.round(l.tax))}</b>`}${l.load > 50 ? ` · exit load may be about ${fmt(Math.round(l.load))}` : ' · no exit load expected'}</small></div>`).join('')}
        ${gi < 0 ? '<p class="hint2">Nothing changes for your goals.</p>' : g.onTime ? `<p class="wcopt">${esc(name)} still finishes on time at your ${fmt(g.monthly)} a month. After this it holds ${fmt(Math.round(g.left))}.</p>` : `<p class="hint2">${esc(name)} would hold ${fmt(Math.round(g.left))} (target ${fmtL(g.target)} by ${esc(g.deadline)}). Choose how to make up for it:</p>
          <label class="wcopt"><input type="radio" name="wp${gi}" value="a" checked><span>Save <b>${fmt(g.needRound)}</b> a month (now ${fmt(g.monthly)}) and still finish by ${esc(g.deadline)}.</span></label>
          <label class="wcopt"><input type="radio" name="wp${gi}" value="b"><span>Keep <b>${fmt(g.monthly)}</b> a month and finish in <b>${esc(g.newLabel)}</b> (${g.later} month${g.later == 1 ? '' : 's'} later).</span></label>
          <label class="wcopt"><input type="radio" name="wp${gi}" value="c"><span>A bit of both: <b>${fmt(g.mid)}</b> a month, finish in <b>${esc(g.midLabel)}</b>.</span></label>`}</div>`;
    }).join('');
    out.innerHTML = `<div class="wcres"><b>Here is the plan for ${fmt(W)}.</b>${(c.exclude || []).length ? `<br>Leaving out, as you asked: ${c.exclude.filter((i) => GL[i]).map((i) => esc(GL[i][0])).join(', ')}.` : ''}</div>${html}
      <div class="wcres"><div class="mini"><span>Total taken out</span><b>${fmt(W)}</b></div><div class="mini"><span>Estimated tax</span><b>${fmt(Math.round(plan.totTax))}</b></div><div class="mini"><span>Exit load, if any</span><b>${plan.totLoad > 50 ? '~' + fmt(Math.round(plan.totLoad)) : 'none expected'}</b></div><div class="mini"><span><b>You receive about</b></span><b>${fmt(Math.round(W - plan.totTax - plan.totLoad))}</b></div></div>
      <p class="hint2">${TAX_NOTE}</p>
      <div class="wcbtn"><button type="button" class="sb p" data-t="take">Take out ${fmt(W)}</button><button type="button" class="sb" data-t="keep">Keep it</button></div><div class="wcdone"></div>`;
    out.querySelector('[data-t=keep]').onclick = () => { out.innerHTML = '<p class="wcres">Okay. Nothing has changed.</p>'; };
    out.querySelector('[data-t=take]').onclick = () => {
      const snap = JSON.stringify(captureState()), picks = {}, gl0 = {};
      groups.forEach((gi) => { if (gi >= 0) { picks[gi] = (out.querySelector(`input[name=wp${gi}]:checked`) || {}).value; gl0[gi] = { gc: GC[gi], hs: GL[gi][5].map((h) => [h, h[1]]), g: GL[gi] }; } });
      for (const l of plan.lines) { const r = withdrawMoney({ amount: l.amt, fund: l.fund, gi: l.gi }); if (!r.ok) { applyState(JSON.parse(snap)); renderAll(); out.querySelector('.wcdone').innerHTML = `<p class="err">${esc(r.error)}</p>`; return; } }
      /* Each goal loses exactly what the plan took from it, whatever other goals sharing a fund did. */
      groups.forEach((gi) => { if (gi < 0) return; const o = gl0[gi], t = plan.lines.filter((l) => l.gi == gi); o.hs.forEach(([h, v]) => { const x = t.filter((l) => findH(h[0]) && findH(h[0])[0] == l.fund).reduce((a, l) => a + l.amt, 0); h[1] = Math.max(0, v - x / 1e5); }); GC[gi] = Math.max(0, o.gc - plan.taken[gi] / 1e5); });
      const notes = [];
      groups.forEach((gi) => { if (gi < 0) return; const i = GL.indexOf(gl0[gi].g), r = wcCalc(i, 0), p = picks[gi]; if (r.onTime && !p) return;
        const e = editGoal(i, p == 'b' ? { target: r.target, date: r.newYm, monthly: r.monthly } : p == 'c' ? { target: r.target, date: r.midYm, monthly: r.mid } : { target: r.target, date: r.ym, monthly: r.onTime ? r.monthly : r.needRound });
        notes.push(`${r.name}: ${p == 'b' ? 'now ' + r.newLabel : p == 'c' ? fmt(r.mid) + ' a month, now ' + r.midLabel : r.onTime ? 'still on time' : fmt(r.needRound) + ' a month'}`); });
      CHANGES.unshift({ id: 'u' + Date.now(), title: `Took out ${fmt(W)}`, text: plan.lines.map((l) => `${fmt(l.amt)} from ${l.fund}`).join(', ') + '.', effect: `Estimated tax ${fmt(Math.round(plan.totTax))}.${notes.length ? ' ' + notes.join('; ') + '.' : ''}` });
      if (typeof addReminder == 'function') addReminder(`Sell these units in your broker app to take out ${fmt(W)}.`, 'rebalance', { lines: plan.lines.map((l) => `Sell ${fmt(l.amt)} of ${l.fund}`) });
      undoS = snap; pend = null; savePF(); renderAll();
      banner(`<b>Updated:</b> ${fmt(W)} taken out. Your portfolio is now <b>${fmt(ST.cur)}</b>.`, false);
      out.querySelector('.wcdone').innerHTML = `<p class="wcres"><b>Done.</b> ${fmt(W)} is out. Sell these units in your broker app, then your numbers match.</p>`;
      logEvent('Money Withdrawn', 'Drawer', { m: { via: 'plan' } });
    };
  };
  root.querySelector('.wcin button').onclick = show;
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key == 'Enter') show(); });
  slab.addEventListener('change', show);
  if (inp.value) show(); else setTimeout(() => inp.focus(), 350);
};
