/* Dashboard rendering: stats, allocation donut, goal cards, journey chart and hover thoughts. */
let pinI = -1,
  curH = -1,
  ctxT,
  ctxG;
const leg = $('#leg'),
  CTXA = ['eqq', 'dbt', 'al2', 'intl', 'cash'],
  CTXG = { Travel: 'trv', Emergency: 'emg', Home: 'hw', Retirement: 'ret' };
const legHTML = () =>
  AL.map(
    (a, i) =>
      `<div class="lr" data-i="${i}"><i style="background:var(${a[2]})"></i>${a[0]}<span>${a[1]}%</span></div>`,
  ).join('');
const holdHTML = (i) =>
  `<div class="hh"><b>${AL[i][0]}</b><span>${fmtL(HD[i].reduce((s, h) => s + h[1], 0) * 1e5)} · ${AL[i][1]}% of portfolio</span>${pinI == i ? '<button class="un" data-un="1" aria-label="Close">×</button>' : '<em class="hint">Click the slice to keep this open</em>'}</div>` +
  HD[i]
    .map(
      (h) =>
        `<div class="hr"><div class="tp"><span>${h[0]}</span><b>${fmtL(h[1] * 1e5)} · ${h[2]}%</b></div><div class="bar"><div style="width:${Math.min(100, (h[2] / Math.max(1, AL[i][1])) * 100)}%;background:var(${AL[i][2]})"></div></div></div>`,
    )
    .join('');
function renderChanges() {
  if (!$('#chs')) return;
  $('#chs').innerHTML = CHANGES.map(
    (c, i) =>
      `<div class="ch" id="${c.id}"><strong>${c.title}</strong><p>${c.text}</p><em>${c.effect}</em>${i == 0 && typeof undoS !== 'undefined' && undoS ? '<div><button type="button" class="sb" data-undo="1" style="margin-top:8px">Undo this</button></div>' : ''}</div>`,
  ).join('');
  const ub = $('#chs [data-undo]');
  if (ub) ub.onclick = () => undo();
}
function renderStats() {
  $('#st-xirr').textContent = STATIC_STATS.xirr;
  $('#st-monthly').textContent = STATIC_STATS.monthly;
  $('#st-cur').textContent = fmt(ST.cur);
  $('#st-inv').textContent = ownMode() && !PF.gainKnown ? '–' : fmt(ST.inv);
  const g = ST.cur - ST.inv,
    gk = !(ownMode() && !PF.gainKnown),
    sg = $('#st-gain');
  sg.textContent = gk ? (g >= 0 ? '+' : '−') + fmt(Math.abs(g)) + ' · ' + (ST.inv ? ((Math.abs(g) / ST.inv) * 100).toFixed(1) : '0') + '% overall' : 'Add what you put in to see your gain';
  sg.classList.toggle('g', gk && g >= 0);
  sg.classList.toggle('r', gk && g < 0);
  const un = ownMode() && !PF.gainKnown,
    noX = STATIC_STATS.xirr == '–';
  $('#st-inv-n').textContent = un ? 'Not entered yet' : 'What you put in';
  $('#st-mon-n').textContent = STATIC_STATS.monthly == '–' ? (ownMode() && !PF.monthlyManual ? 'No running SIP found' : 'Not set yet') : ownMode() && !PF.monthlyManual ? `From ${PF.sipN || 0} running SIP${PF.sipN == 1 ? '' : 's'}. One-off buys not counted.` : 'Added each month';
  $('#st-xirr-n').textContent = noX ? 'Needs dated purchases' : 'Counts when money went in';
  const note = $('#statsrc');
  if (note)
    note.textContent = ownMode()
      ? 'Built from the holdings you entered. Saved in this browser only.'
      : 'Sample portfolio with made-up numbers. Add money or use your own holdings to see it change.';
}
function renderAlloc() {
  const tot = HD.reduce((s, c) => s + c.reduce((a, h) => a + h[1], 0), 0) || 1;
  HD.forEach((c, i) => {
    c.forEach((h) => (h[2] = Math.round((h[1] / tot) * 100)));
    AL[i][1] = Math.round((c.reduce((a, h) => a + h[1], 0) / tot) * 100);
  });
  let off = 0;
  if (!$('#donut')) return;
  $('#donut').innerHTML =
    AL.map((a, i) => {
      const len = a[1] * 3.77,
        s = `<circle class="seg" id="sg${i}" cx="80" cy="80" r="60" fill="none" stroke="var(${a[2]})" stroke-width="20" stroke-dasharray="${len - 2} 400" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"><title>${a[0]} ${a[1]}%</title></circle>`;
      off += len;
      return s;
    }).join('') +
    `<text x="80" y="78" text-anchor="middle" font-size="18" font-weight="600" fill="currentColor">${fmtL(ST.cur)}</text><text x="80" y="95" text-anchor="middle" font-size="9" fill="var(--mut)">total value</text>`;
  $$('#donut .seg').forEach((s, i) => {
    s.onmouseenter = () => showH(i);
    s.onclick = () => pin(i);
  });
  leg.innerHTML = curH >= 0 ? holdHTML(curH) : legHTML();
  if (curH >= 0) {
    $('#donut').classList.add('dim');
    $$('#donut .seg').forEach((s, j) => s.classList.toggle('hot', j == curH));
  }
}
function showH(i) {
  if (pinI >= 0 && i != pinI) return;
  if (i == curH) return;
  curH = i;
  leg.innerHTML = holdHTML(i);
  $('#donut').classList.add('dim');
  $$('#donut .seg').forEach((s, j) => s.classList.toggle('hot', j == i));
  logEvent('Allocation Hover', 'Where My Money Is', { m: { item: AL[i][0] } });
  clearTimeout(ctxT);
  ctxT = setTimeout(() => plant('Where My Money Is', CTXA[i]), 700);
}
function hideH() {
  clearTimeout(ctxT);
  if (pinI >= 0 || curH < 0) return;
  curH = -1;
  leg.innerHTML = legHTML();
  $('#donut').classList.remove('dim');
  $$('#donut .seg').forEach((s) => s.classList.remove('hot'));
}
function pin(i) {
  if (pinI == i) {
    unpin();
    return;
  }
  pinI = i;
  curH = -1;
  showH(i);
  clearTimeout(ctxT);
  logEvent('Allocation Pinned', 'Where My Money Is', { m: { item: AL[i][0] } });
  plant('Where My Money Is', CTXA[i]);
}
function unpin() {
  if (pinI < 0) return;
  pinI = -1;
  hideH();
  if (curH >= 0) {
    curH = -1;
    leg.innerHTML = legHTML();
    $('#donut').classList.remove('dim');
    $$('#donut .seg').forEach((s) => s.classList.remove('hot'));
  }
}
if (leg) leg.onmouseover = (e) => {
  const r = e.target.closest('[data-i]');
  if (r) showH(+r.dataset.i);
};
if (leg) leg.onclick = (e) => {
  if (e.target.closest('[data-un]')) {
    unpin();
    return;
  }
  const r = e.target.closest('[data-i]');
  if (r) pin(+r.dataset.i);
};
if ($('.donutrow')) $('.donutrow').onmouseleave = hideH;
document.addEventListener('keydown', (e) => {
  if (e.key == 'Escape' && !e.target.closest('.bub')) unpin();
});
document.addEventListener('click', (e) => {
  if (pinI >= 0 && !e.target.closest('.card[data-sec="Where My Money Is"]') && !e.target.closest('#drawer'))
    unpin();
});
function renderGoals(live) {
  const held = $$('.goal.held').map((g) => g.id);
  GL.forEach((g, i) => {
    g[1] = fmtL(GC[i] * 1e5).replace('₹', '');
    g[3] = Math.round((GC[i] / GT[i]) * 100);
    const tot = g[5].reduce((a, h) => a + h[1], 0);
    g[5].forEach((h) => (h[2] = Math.round((h[1] / tot) * 100)));
  });
  if (!GL.length) {
    $('#goals').innerHTML =
      '<div class="empty"><b>No goals yet</b><span>A goal is something you are saving towards: a trip, a home, a safety net.</span><button class="sb p" data-open="goal">Add your first goal</button></div>';
    return;
  }
  $('#goals').innerHTML = GL.map(
    (g, i) =>
      `<div class="goal${held.includes('g' + i) ? ' held' : ''}" id="g${i}" tabindex="0"><div class="fi"><div class="f1"><strong>${g[0]}</strong><em>₹${g[1]}</em><small>Target ₹${g[2]}</small><div class="bar"><div data-w="${g[3]}"${live ? ` style="width:${g[3]}%"` : ''}></div></div><small>${g[3]}% · by ${g[4]}</small></div><div class="f2"><strong>Held in</strong>${g[5].map((h) => { const f = findH(h[0]); return `<div class="gr${f ? ' lk' : ''}"${f ? ` data-go="fund" data-arg="${esc(f[0])}" title="Open ${esc(f[0])}"` : ''}><span>${h[0]}${f ? ' ›' : ''}</span><b>${fmtL(h[1] * 1e5)} · ${h[2]}%</b></div>`; }).join('')}<button class="sb editg" type="button" data-edit="${i}">Edit goal</button>${typeof sipHistHTML == 'function' ? sipHistHTML(g[0]) : ''}</div></div></div>`,
  ).join('');
  $$('.goal').forEach((g) => {
    const nm = g.querySelector('strong').textContent,
      tog = () => {
        g.classList.toggle('held');
        if (g.classList.contains('held')) {
          clearTimeout(ctxG);
          if (CTXG[nm]) plant('My Goals', CTXG[nm]);
          logEvent('Goal Pinned', 'My Goals', { m: { goal: nm } });
        }
      };
    g.addEventListener('mouseenter', () => {
      clearTimeout(ctxG);
      if (CTXG[nm]) ctxG = setTimeout(() => plant('My Goals', CTXG[nm]), 700);
      logEvent('Goal Flipped', 'My Goals', { m: { goal: nm } });
    });
    g.addEventListener('mouseleave', () => clearTimeout(ctxG));
    g.addEventListener('click', (e) => { if (e.target.closest('.siph')) return; tog(); });
    g.addEventListener('keydown', (e) => {
      if (e.key == 'Enter' || e.key == ' ') {
        e.preventDefault();
        tog();
      }
    });
  });
}
function renderJourney() {
  if (!$('#line')) return;
  V[V.length - 1] = +(ST.cur / 1e5).toFixed(2); // the last point is always today's value
  const lo = Math.min(...V) - 0.4,
    hi = Math.max(...V) + 0.4,
    sc = (v) => 170 - ((v - lo) / (hi - lo || 1)) * 150,
    step = V.length > 1 ? 550 / (V.length - 1) : 0,
    pts = V.map((v, i) => [V.length > 1 ? 30 + i * step : 300, sc(v)]);
  const sub = $('#jsub');
  if (sub)
    sub.textContent = ownMode()
      ? V.length > 1
        ? 'Portfolio value each time you updated it (₹ lakh)'
        : 'Your journey starts today. Each update you make adds a point (₹ lakh).'
      : 'Portfolio value, last 12 months (₹ lakh)';
  const label = (i) => (V.length <= 12 || i % Math.ceil(V.length / 12) == 0 || i == V.length - 1 ? M[i] : '');
  const path = pts.map((p) => p.join(',')).join('L');
  $('#line').innerHTML =
    `<rect id="pw" x="0" y="0" width="0" height="182" rx="8" fill="var(--acc)" opacity="0"/>` +
    (pts.length > 1
      ? `<path class="a" d="M${path}L${pts[pts.length - 1][0]},180L${pts[0][0]},180Z"/><path class="l" d="M${path}"/>`
      : '') +
    pts
      .map(
        (p, i) =>
          `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--acc)"><title>${M[i]}: ${fmtL(V[i] * 1e5)}</title></circle><text x="${p[0]}" y="196" text-anchor="middle">${label(i)}</text>`,
      )
      .join('');
}
/* One call refreshes every card after any change to the portfolio, then saves it in this browser. */
function renderAll() {
  if (typeof syncLedger == 'function') {
    syncLedger();
    deriveFromLedger();
  }
  renderChanges();
  renderStats();
  renderAlloc();
  renderGoals(true);
  renderJourney();
  if (typeof renderHoldings == 'function') renderHoldings();
  if (typeof curView != 'undefined' && curView == 'fund' && typeof renderFund == 'function') renderFund();
  if (typeof renderAttention == 'function') renderAttention();
  if (typeof renderHomeGoals == 'function') renderHomeGoals();
  if (typeof renderTarget == 'function') renderTarget();
  if (typeof renderWhatIf == 'function') renderWhatIf();
  if (typeof renderRecent == 'function') renderRecent();
  if (typeof renderLast == 'function') renderLast();
  if (typeof renderReview == 'function') renderReview();
  if (typeof applyModeUI == 'function') applyModeUI();
  if (typeof pend == 'undefined' || !pend) savePF();
}

renderChanges();
renderStats();
renderAlloc();
renderGoals(false);
renderJourney();
