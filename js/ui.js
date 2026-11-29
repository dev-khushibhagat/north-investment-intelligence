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
  $('#chs').innerHTML = CHANGES.map(
    (c) =>
      `<div class="ch" id="${c.id}"><strong>${c.title}</strong><p>${c.text}</p><em>${c.effect}</em></div>`,
  ).join('');
}
function renderStats() {
  $('#st-xirr').textContent = STATIC_STATS.xirr;
  $('#st-monthly').textContent = STATIC_STATS.monthly;
  $('#st-cur').textContent = fmt(ST.cur);
  $('#st-inv').textContent = fmt(ST.inv);
  const g = ST.cur - ST.inv;
  $('#st-gain').textContent = '+' + fmt(g) + ' · ' + ((g / ST.inv) * 100).toFixed(1) + '%';
}
function renderAlloc() {
  const tot = HD.reduce((s, c) => s + c.reduce((a, h) => a + h[1], 0), 0);
  HD.forEach((c, i) => {
    c.forEach((h) => (h[2] = Math.round((h[1] / tot) * 100)));
    AL[i][1] = Math.round((c.reduce((a, h) => a + h[1], 0) / tot) * 100);
  });
  let off = 0;
  $('#donut').innerHTML =
    AL.map((a, i) => {
      const len = a[1] * 3.77,
        s = `<circle class="seg" id="sg${i}" cx="80" cy="80" r="60" fill="none" stroke="var(${a[2]})" stroke-width="20" stroke-dasharray="${len - 2} 400" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"><title>${a[0]} ${a[1]}%</title></circle>`;
      off += len;
      return s;
    }).join('') +
    `<text x="80" y="78" text-anchor="middle" font-size="18" font-weight="600" fill="currentColor">₹${(ST.cur / 1e5).toFixed(1)}L</text><text x="80" y="95" text-anchor="middle" font-size="9" fill="var(--mut)">total value</text>`;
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
leg.onmouseover = (e) => {
  const r = e.target.closest('[data-i]');
  if (r) showH(+r.dataset.i);
};
leg.onclick = (e) => {
  if (e.target.closest('[data-un]')) {
    unpin();
    return;
  }
  const r = e.target.closest('[data-i]');
  if (r) pin(+r.dataset.i);
};
$('.donutrow').onmouseleave = hideH;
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
  $('#goals').innerHTML = GL.map(
    (g, i) =>
      `<div class="goal${held.includes('g' + i) ? ' held' : ''}" id="g${i}" tabindex="0"><div class="fi"><div class="f1"><strong>${g[0]}</strong><em>₹${g[1]}</em><small>Target ₹${g[2]}</small><div class="bar"><div data-w="${g[3]}"${live ? ` style="width:${g[3]}%"` : ''}></div></div><small>${g[3]}% · by ${g[4]}</small></div><div class="f2"><strong>Held in</strong>${g[5].map((h) => `<div class="gr"><span>${h[0]}</span><b>${fmtL(h[1] * 1e5)} · ${h[2]}%</b></div>`).join('')}</div></div></div>`,
  ).join('');
  $$('.goal').forEach((g) => {
    const nm = g.querySelector('strong').textContent,
      tog = () => {
        g.classList.toggle('held');
        if (g.classList.contains('held')) {
          clearTimeout(ctxG);
          plant('My Goals', CTXG[nm]);
          logEvent('Goal Pinned', 'My Goals', { m: { goal: nm } });
        }
      };
    g.addEventListener('mouseenter', () => {
      clearTimeout(ctxG);
      ctxG = setTimeout(() => plant('My Goals', CTXG[nm]), 700);
      logEvent('Goal Flipped', 'My Goals', { m: { goal: nm } });
    });
    g.addEventListener('mouseleave', () => clearTimeout(ctxG));
    g.addEventListener('click', tog);
    g.addEventListener('keydown', (e) => {
      if (e.key == 'Enter' || e.key == ' ') {
        e.preventDefault();
        tog();
      }
    });
  });
}
renderChanges();
renderStats();
renderAlloc();
renderGoals(false);
const pts = V.map((v, i) => [30 + i * 50, 170 - (v - 13.5) * 30]);
$('#line').innerHTML =
  `<rect id="pw" x="0" y="0" width="0" height="182" rx="8" fill="var(--acc)" opacity="0"/><path class="a" d="M${pts.map((p) => p.join(',')).join('L')}L580,180L30,180Z"/><path class="l" d="M${pts.map((p) => p.join(',')).join('L')}"/>` +
  pts
    .map(
      (p, i) =>
        `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--acc)"><title>${M[i]}: ₹${V[i]}L</title></circle><text x="${p[0]}" y="196" text-anchor="middle">${M[i]}</text>`,
    )
    .join('');
