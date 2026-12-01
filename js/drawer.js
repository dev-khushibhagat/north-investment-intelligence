/* The answer drawer: four layers (answer, numbers, visual, what next) and related questions. */
let drawerAcc = 0;
function readDone() {
  const ms = drawerAcc + (drawerT ? Date.now() - drawerT : 0);
  if (drawerT || drawerAcc) {
    logEvent('Answer Read', '', {
      m: { ms: Math.min(ms, CONFIG.research.maxAnswerReadMs), capped: ms > CONFIG.research.maxAnswerReadMs },
    });
  }
  drawerT = 0;
  drawerAcc = 0;
}
function segs(h) {
  let o = 0;
  return AL.map((a, i) => {
    const l = a[1] * 3.77,
      s = `<circle class="${i == h ? 'pulse' : ''}" cx="80" cy="80" r="60" fill="none" stroke="var(${a[2]})" stroke-width="${i == h ? 26 : 16}" opacity="${i == h ? 1 : 0.18}" stroke-dasharray="${l - 2} 400" stroke-dashoffset="${-o}" transform="rotate(-90 80 80)"/>`;
    o += l;
    return s;
  }).join('');
}
const VIS = {
  alloc: (p) =>
    `<div style="display:flex;align-items:center;gap:18px"><svg viewBox="0 0 160 160" width="130">${segs(p.i)}</svg><div><b style="font-size:26px">${AL[p.i][1]}%</b><div class="sub">${AL[p.i][0]} · other slices faded</div></div></div>`,
  goal: (p) => {
    const n = p.n || 'Home',
      pc = p.pct || 27,
      tg = p.tg || '₹25L',
      dt = p.dt || 'Mar 2032',
      fin = p.fin === undefined ? 'About Jan 2031' : p.fin,
      x2 = Math.min(360, 10 + 190 / p.pace);
    return `<div class="bar"><div style="width:${pc}%"></div></div><div class="sub">${n} · ${pc}% funded</div><svg viewBox="0 0 380 130" width="100%"><line x1="10" x2="370" y1="20" y2="20" stroke="var(--mut)" stroke-dasharray="4 4"/><text x="372" y="12" text-anchor="end" font-size="10" fill="var(--mut)">Target ${tg}</text><line x1="200" x2="200" y1="20" y2="112" stroke="var(--line)"/><text x="200" y="125" text-anchor="middle" font-size="10" fill="var(--mut)">${dt}</text><path d="M10 110L200 20" stroke="var(--mut)" stroke-width="2" fill="none" stroke-dasharray="2 4"/><path class="draw" d="M10 110L${x2} 20" stroke="var(--acc)" stroke-width="3" fill="none"/><circle cx="${x2}" cy="20" r="4.5" fill="var(--acc)"/>${p.pace < 1 && fin ? `<text x="${x2}" y="38" text-anchor="middle" font-size="10" fill="var(--acc)">${fin}</text>` : ''}</svg><div class="sub">Dotted: pace needed · Solid: pace at ${p.pace < 1 ? 'current saving' : p.lbl || '₹18,200/month'}</div>`;
  },
  perf: (p) => {
    const P = V.map((v, i) => [10 + i * 33, 108 - (v - 14) * 20]),
      d = P.map((q) => q.join(',')).join('L'),
      sg = P.slice(p.a, p.b + 1)
        .map((q) => q.join(','))
        .join('L'),
      m = Math.max(...p.bars.map((b) => b[1]));
    return (
      `<svg viewBox="0 0 380 130" width="100%"><defs><marker id="ar" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--acc)"/></marker></defs><path d="M${d}" fill="none" stroke="var(--line)" stroke-width="2"/><path class="draw" d="M${sg}" fill="none" stroke="var(--acc)" stroke-width="3.5" stroke-linecap="round"/><path d="M${P[p.a][0]} ${P[p.a][1] - 16}L${P[p.b][0]} ${P[p.b][1] - 16}" stroke="var(--acc)" stroke-width="1.5" marker-end="url(#ar)" opacity=".7"/><text x="${P[p.a][0]}" y="126" font-size="10" fill="var(--mut)">${M[p.a]}</text><text x="${P[p.b][0]}" y="126" text-anchor="end" font-size="10" fill="var(--mut)">${M[p.b]}</text></svg>` +
      p.bars
        .map(
          (b) =>
            `<div class="hb"><span>${b[0]}</span><i style="width:${(b[1] / m) * 55}%"></i><b>+₹${b[1]}L</b></div>`,
        )
        .join('')
    );
  },
  hold: (p) =>
    VIS.alloc({ i: p.i }) +
    '<div style="margin-top:12px">' +
    HD[p.i]
      .map(
        (h) =>
          `<div class="hb"><span style="width:120px">${h[0]}</span><i style="width:${(h[2] / AL[p.i][1]) * 35}%"></i><b>${fmtL(h[1] * 1e5)} · ${Math.round(h[2])}%</b></div>`,
      )
      .join('') +
    '</div>',
  chg: (p) =>
    '<div style="display:flex;flex-wrap:wrap;gap:10px">' +
    p.rows
      .map(
        (r) => `<div class="cg"><small>${r[0]}</small><em>${r[1]}</em><u>↓</u><strong>${r[2]}</strong></div>`,
      )
      .join('') +
    '</div>',
  water: (p) => {
    const tot = p.s.reduce((a, s) => a + s[1], 0);
    return (
      p.s
        .map(
          (s, i) =>
            `<div class="wf"><div style="display:flex;justify-content:space-between"><span>${s[0]}</span><b>${fmtL(s[1] * 1e5)}</b></div><div class="bar"><div style="width:${(s[1] / (p.mx || 1.1)) * 100}%"></div></div></div>${i < p.s.length - 1 ? '<div class="ar">↓</div>' : ''}`,
        )
        .join('') + `<div class="sub">Total sourced: ${fmtL(tot * 1e5)}</div>`
    );
  },
  bars: (p) => {
    const val = (r) =>
      p.unit == 'years' ? r[1].toFixed(1) + ' yrs' : p.unit == 'percent' ? Math.round(r[1]) + '%' : p.unit == 'lakh' ? fmtL(r[1]) : fmt(r[1]);
    const m = Math.max(...p.rows.map((r) => r[1]));
    return p.rows
      .map(
        (r) =>
          `<div class="hb"><span style="width:130px">${r[0]}</span><i style="width:${(r[1] / m) * 40}%;${r[0].startsWith('Your') ? 'background:var(--mut)' : ''}"></i><b>${val(r)}</b></div>`,
      )
      .join('');
  },
  progress: (p) =>
    p.goals
      .map(
        (i) =>
          `<div class="wf"><div style="display:flex;justify-content:space-between"><span>${GL[i][0]}</span><b>${GL[i][3]}% · ₹${GL[i][1]} of ₹${GL[i][2]}</b></div><div class="bar"><div style="width:${GL[i][3]}%"></div></div></div>`,
      )
      .join(''),
};
function clearHi() {
  $$('.hot').forEach((e) => e.classList.remove('hot'));
  if ($('#donut')) $('#donut').classList.remove('dim');
  if ($('#pw')) $('#pw').setAttribute('opacity', 0);
  if (curH >= 0 && $('#donut')) {
    $('#donut').classList.add('dim');
    $$('#donut .seg').forEach((s, j) => s.classList.toggle('hot', j == curH));
  }
}
/* One conversation turn: question, a one-line answer, the fact behind it, a small infographic, what next. */
function turnHTML(a, custom) {
  if (a.calc && typeof wcHTML == 'function')
    return `<summary><small>${custom ? 'You asked' : 'Question'}</small><h3>${esc(custom || a.q)}</h3><span class="gist">${esc(a.a)}</span></summary><div class="lay">${wcHTML(a.calc)}</div>`;
  const bits = [`<div class="ans">${esc(a.a)}</div>`];
  if (a.fact) bits.push(`<div class="fact"><small>Why</small>${esc(a.fact)}</div>`);
  if (a.vis) bits.push(`<div class="vis">${VIS[a.vis[0]](a.vis[1])}</div>`);
  if (a.nx)
    bits.push(
      `<div class="next"><small>Next</small>${esc(a.nx)}</div>${a.acts ? `<div class="acts">${a.acts.map((x, i) => `<button class="act" data-a="${i}">${esc(x.l)}</button>`).join('')}</div>` : ''}`,
    );
  if (a.why && a.why.length)
    bits.push(
      `<details class="num"><summary>See the numbers</summary><div class="why">${a.why.map((w) => `<div><span>${esc(w[0])}</span><b>${esc(w[1])}</b></div>`).join('')}</div></details>`,
    );
  // For someone's own portfolio, only offer follow-ups the engine can really answer from their numbers.
  const rel = (a.r || []).filter((r) => ANS[r] && (!ownMode() || /^(?!none|matched)/.test(gen(ANS[r].q, r, { dry: true }).intent)));
  if (rel.length)
    bits.push(
      `<div class="chips">${rel
        .slice(0, 3)
        .map((r) => `<button class="chip" data-r="${r}">${esc(ANS[r].q)}</button>`)
        .join('')}</div>`,
    );
  return (
    `<summary><small>${custom ? 'You asked' : 'Question'}</small><h3>${esc(custom || a.q)}</h3><span class="gist">${esc(a.a)}</span></summary>` +
    bits.map((h, i) => `<div class="lay" style="animation-delay:${i * 0.08}s">${h}</div>`).join('')
  );
}

/* The drawer keeps the whole conversation: older turns fold up to their question and one-line answer. */
function openAns(k, custom, sec, rel, obj) {
  readDone();
  if (!obj && ANS[k] && typeof patternAnswer == 'function') { const pa = patternAnswer(ANS[k].q); if (pa) obj = pa; }
  const a = obj || ANS[k],
    d = $('#drawer'),
    dc = $('#dc');
  if (a.intent == 'none') logEvent('Custom Question Unanswered', sec, { o: k, e: custom, m: a.debug || {} });
  dc.querySelectorAll('details.turn').forEach((t) => (t.open = false));
  const turn = document.createElement('details');
  turn.className = 'turn';
  turn.open = true;
  turn.innerHTML = turnHTML(a, custom);
  turn.querySelectorAll('.chip').forEach(
    (c) =>
      (c.onclick = () => {
        logEvent('Related Question Clicked', SEC[c.dataset.r] || 'Related', {
          o: c.dataset.r,
          m: { label: ANS[c.dataset.r].q },
        });
        const key = c.dataset.r;
        openAns(key, null, SEC[key] || sec, 1, ownMode() ? gen(ANS[key].q, key) : undefined);
      }),
  );
  turn.querySelectorAll('.act').forEach(
    (b) =>
      (b.onclick = () => {
        const x = a.acts[+b.dataset.a];
        doAdd(x.gi, x.amt, null, 'preview', 'drawer');
      }),
  );
  if (a.calc && typeof wcBind == 'function') wcBind(turn, a.calc);
  dc.appendChild(turn);
  d.scrollTo({ top: d.scrollHeight, behavior: 'smooth' });
  if (!d.classList.contains('on')) {
    d.classList.add('on');
    $('#dash').classList.add('open');
    if (svOpen) {
      svWas = true;
      svOpen = false;
      layout();
    }
    logEvent('Drawer Opened', sec, { o: k });
  }
  drawerT = Date.now();
  const cs = a.sec || SEC[k] || sec;
  $$('.card').forEach((c) => c.classList.toggle('hl', c.dataset.sec == cs));
  clearHi();
  (a.hi || []).forEach((s) => {
    $$(s).forEach((e) => e.classList.add('hot'));
    if (s[1] == 's' && $('#donut')) $('#donut').classList.add('dim');
  });
  if (a.per && $('#pw')) {
    const w = $('#pw');
    w.setAttribute('x', 20 + a.per[0] * 50);
    w.setAttribute('width', (a.per[1] - a.per[0]) * 50 + 20);
    w.setAttribute('opacity', 0.12);
  }
  const tg = $$('.card').find((c) => c.dataset.sec == cs);
  if (tg) {
    const r = tg.getBoundingClientRect();
    if (r.top < 70 || r.bottom > innerHeight) tg.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  if (!firstInt) {
    firstInt = true;
    logEvent('Time To First Interaction', '', { m: { ms: Date.now() - dashT } });
  }
}
function closeDrawer() {
  if (!$('#drawer').classList.contains('on')) return;
  readDone();
  $('#drawer').classList.remove('on');
  $('#dash').classList.remove('open');
  if (svWas) {
    svWas = false;
    svOpen = true;
    layout();
  }
  $$('.card').forEach((c) => c.classList.remove('hl'));
  clearHi();
  logEvent('Drawer Closed');
}
$('#dx').onclick = closeDrawer;
document.addEventListener('keydown', (e) => {
  if (e.key == 'Escape' && !e.target.closest('.bub')) closeDrawer();
});
