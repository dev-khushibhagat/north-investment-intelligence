/* "Tell me what you did" updates, what-if previews with undo, the composer bar and voice input. */
function restore(sn) {
  applyState(JSON.parse(sn));
  renderAll();
}
let undoS = null,
  pend = null;
function banner(html, preview) {
  const b = $('#ub');
  b.hidden = false;
  b.innerHTML = `<div>${html}</div><div class="bt">${preview ? '<button class="sb p" id="ubk">I’ve done this</button>' : ''}<button class="sb" id="ubu">Undo</button>${preview ? '' : '<button class="sb p" id="ubo">OK</button>'}</div>`;
  $('#ubu').onclick = undo;
  clearTimeout(banner.t);
  if (!preview) {
    $('#ubo').onclick = () => (b.hidden = true);
  }
  if (preview) $('#ubk').onclick = keep;
}
function undo() {
  if (!undoS) return;
  restore(undoS);
  $('#ub').hidden = true;
  logEvent(pend ? 'Preview Undone' : 'Update Undone', 'Updates');
  undoS = null;
  pend = null;
  if (typeof renderChanges == 'function') renderChanges();
}
function keep() {
  if (!pend) return;
  pend = null;
  savePF();
  logEvent('Preview Kept', 'Updates');
  const b = $('#ub');
  b.querySelector('div').innerHTML = '<b>Saved.</b> This is now part of your portfolio.';
  $('#ubk').remove();
  b.querySelector('.bt').insertAdjacentHTML('beforeend', '<button class="sb p" id="ubo">OK</button>');
  $('#ubo').onclick = () => (b.hidden = true);
  clearTimeout(banner.t);
  banner.t = setTimeout(() => (b.hidden = true), 5000);
}
function doAdd(gi, amt, fund, mode, via) {
  if (!fund && (gi < 0 || !GL[gi][5].length)) {
    return cbMsg(`Which holding did the ${fmt(amt)} go into?`, fundList().slice(0, 8).map((n) => ({ l: esc(n), f: () => (($('#cbm').hidden = true), doAdd(gi, amt, n, mode, via)) })));
  }
  if (pend) restore(pend.snap);
  const snap = JSON.stringify(captureState()),
    aL = amt / 1e5;
  undoS = snap;
  if (gi >= 0) {
    GC[gi] += aL;
    const gh = GL[gi][5];
    if (fund) {
      const h = gh.find((x) => x[0].toLowerCase() == fund.toLowerCase());
      if (h) h[1] += aL;
      else gh.push([fund, aL, 0]);
      const f = findH(fund);
      if (f && f[0].toLowerCase() == fund.toLowerCase()) {
        f[1] += aL;
        if (f[3] != null) f[3] += aL;
      } else HD[classifyFund(fund)].push([fund, aL, 0, aL]);
    } else if (gh.length) {
      const tot = gh.reduce((a, h) => a + h[1], 0);
      gh.forEach((h) => {
        const sh = (aL * h[1]) / tot;
        h[1] += sh;
        const f = findH(h[0]);
        if (f) {
          f[1] += sh;
          if (f[3] != null) f[3] += sh;
        }
        else HD[classifyFund(h[0])].push([h[0], sh, 0]);
      });
    }
  } else {
    const f = findH(fund || '');
    if (f && (!fund || f[0].toLowerCase() == fund.toLowerCase() || fund.length > 3)) {
      f[1] += aL;
      if (f[3] != null) f[3] += aL;
    } else HD[classifyFund(fund)].push([fund, aL, 0, aL]);
  }
  ST.cur += amt;
  ST.inv += amt;
  const nm = gi >= 0 ? GL[gi][0] : 'General investments',
    pc = gi >= 0 ? Math.round((GC[gi] / GT[gi]) * 100) : null,
    pre = mode == 'preview';
  CHANGES.unshift({
    id: 'u' + Date.now(),
    title: `${pre ? 'Preview: ' : 'Today: '}${fmt(amt)} added to ${gi >= 0 ? nm : fund || nm}`,
    text: fund ? 'Into ' + fund + '.' : gi >= 0 ? 'Added to what ' + nm + ' already holds.' : 'Not tied to a goal.',
    effect: gi >= 0 ? nm + ' is now ' + pc + '% funded' : 'Effect: portfolio is now ' + fmt(ST.cur),
  });
  pend = pre ? { snap } : null; // set first: a preview is not saved until it is kept
  renderAll();
  const msg =
    gi >= 0
      ? `${nm} is now <b>${pc}%</b> funded (${fmtL(GC[gi] * 1e5)} of ₹${GL[gi][2]}).`
      : `Your portfolio is now <b>${fmt(ST.cur)}</b>.`;
  banner(
    `${pre ? '<b>Preview:</b> ' : '<b>Updated:</b> '}${fmt(amt)} added to ${gi >= 0 ? nm + (fund ? ' (' + fund + ')' : '') : fund || nm}. ${msg}`,
    pre,
  );
  const first = $('#chs .ch');
  if (first) {
    first.classList.add('hot');
    setTimeout(() => first.classList.remove('hot'), 3500);
  }
  [gi >= 0 ? '#g' + gi : null, '#st-cur', '#donut'].forEach((sel) => {
    const e = sel && $(sel);
    if (e) {
      e.classList.remove('flash');
      void e.getBoundingClientRect;
      e.classList.add('flash');
      setTimeout(() => e.classList.remove('flash'), 2000);
    }
  });
  logEvent(pre ? 'Preview Applied' : 'Portfolio Updated', 'Updates', {
    m: ownMode() ? { via, own: true } : { goal: nm, amount: amt, fund: fund || null, via },
  });
}
/* Taking money out: asks which holding when the message doesn't say. */
function doWithdraw(o, via) {
  const snap = JSON.stringify(captureState());
  const r = withdrawMoney(o);
  if (!r.ok) return r;
  undoS = snap;
  pend = null;
  renderAll();
  banner(`<b>Updated:</b> ${fmt(o.amount)} taken out of ${r.fund}. Your portfolio is now <b>${fmt(ST.cur)}</b>.`, false);
  logEvent('Money Withdrawn', 'Updates', { m: ownMode() ? { via, own: true } : { amount: o.amount, fund: r.fund, via } });
  return r;
}
function cbMsg(html, chips) {
  const m = $('#cbm');
  m.hidden = false;
  m.innerHTML =
    html +
    (chips
      ? '<div class="chips" style="margin-top:10px">' +
        chips.map((c, i) => `<button class="chip" data-c="${i}">${c.l}</button>`).join('') +
        '</div>'
      : '');
  if (chips) $$('#cbm .chip').forEach((b) => (b.onclick = () => chips[+b.dataset.c].f()));
  clearTimeout(cbMsg.t);
  if (!chips) cbMsg.t = setTimeout(() => (m.hidden = true), 9000);
}
function parseUpd(text) {
  const A = amts(text);
  let gi = -1;
  for (const [re, i] of LEXICON.goals)
    if (re.test(text.toLowerCase())) {
      gi = i;
      break;
    }
  const m =
    /((?:icici|hdfc|sbi|axis|nippon|kotak|uti|mirae|parag|motilal)[a-z .&-]*?(?:liquid|index|flexi ?cap|bond|gold|debt|equity|short duration|etf|fund)(?: fund)?)/i.exec(
      text,
    );
  let fund = null;
  if (m) {
    fund = m[1]
      .trim()
      .replace(/\s+/g, ' ')
      .split(' ')
      .map((w) =>
        /^(icici|hdfc|sbi|uti|etf)$/i.test(w)
          ? w.toUpperCase()
          : w[0].toUpperCase() + w.slice(1).toLowerCase(),
      )
      .join(' ');
    if (!/(fund|etf)$/i.test(fund)) fund += ' Fund';
  }
  const known = entitiesIn(text.toLowerCase()).funds[0];
  if (known) fund = known.name;
  return { amt: A.length ? Math.max(...A) : 0, gi, fund };
}
/* A transaction heard or typed: show exactly what was understood and record it only when the person confirms. */
function confirmTx(t, via) {
  const choose = (name) => {
    t.name = name;
    t.candidates = [name];
    confirmTx(t, via);
  };
  if (t.candidates.length > 1)
    return cbMsg(`Which holding is “${esc(t.spoken)}”?`, t.candidates.slice(0, 6).map((n) => ({ l: esc(n), f: () => choose(n) })).concat([{ l: 'A new one', f: () => choose(t.spoken) }]));
  const total = Math.round(t.qty * t.price + (t.type == 'buy' ? t.charges : -t.charges));
  cbMsg(
    `I heard: <b>${t.type == 'buy' ? 'Buy' : 'Sell'}</b> ${+t.qty.toFixed(3)} × <b>${esc(t.name)}</b>${t.isNew && t.candidates.length == 0 ? ' (new investment)' : ''} at ${priceS(t.price)}${t.charges ? ', charges ' + fmt(t.charges) : ''}, on ${fdate(t.date)}. Total ${fmt(total)}.`,
    [
      {
        l: 'Save it',
        f: () => {
          const snap = JSON.stringify(captureState()),
            r = addTx(t);
          if (!r.ok) return cbMsg(esc(r.error), [{ l: 'Edit it', f: () => (($('#cbm').hidden = true), openTx(t)) }]);
          undoS = snap;
          pend = null;
          renderAll();
          banner(`<b>Saved.</b> ${esc(r.name)} and every number that depends on it have updated.`, false);
          cbMsg('Saved. Everything is updated.');
          logEvent('Transaction Added', 'Composer', { m: { type: t.type, own: ownMode(), via } });
        },
      },
      { l: 'Edit it', f: () => (($('#cbm').hidden = true), openTx(t)) },
      { l: 'Cancel', f: () => ($('#cbm').hidden = true) },
    ],
  );
}
function confirmStepUp(su, via) {
  if (!su.goal)
    return cbMsg('Which goal is the monthly amount for?', GL.map((g) => ({ l: esc(g[0]), f: () => confirmStepUp({ ...su, goal: g[0], ambiguous: false }, via) })));
  const i = GL.findIndex((g) => g[0] == su.goal), p = GOAL_PLAN[su.goal] || {}, cur = p.monthly || 0,
    nv = su.mode == 'by' ? Math.max(0, cur + su.sign * su.amount) : su.amount;
  cbMsg(`I heard: change the monthly amount for <b>${esc(su.goal)}</b> from ${fmt(cur)} to <b>${fmt(nv)}</b>. I will add a to-do to change it in your app.`, [
    { l: 'Save it', f: () => {
      const snap = JSON.stringify(captureState()), r = editGoal(i, { target: GT[i] * 1e5, date: ymOfLabel(p.deadline || GL[i][4]), monthly: nv });
      if (!r.ok) return cbMsg(esc(r.error));
      undoS = snap; pend = null; renderAll();
      banner(`<b>${esc(su.goal)}</b> is now ${fmt(nv)} a month. A to-do is on Home to change it in your app.`, false);
      cbMsg('Done. Check Home for your to-do.');
      logEvent('Plan Changed', 'Composer', { m: { via } });
    } },
    { l: 'Cancel', f: () => ($('#cbm').hidden = true) },
  ]);
}
/* Which holdings does a spoken name mean? A fund name first, else a whole type (Equity, Debt, Metals...). */
const CLS_WORDS = [/\b(equity|equities|stocks?|shares?)\b/i, /\b(debt|bonds?)\b/i, /\b(metals?|gold|silver)\b/i, /\b(international|global|overseas|us)\b/i, /\b(real estate|reit|reits)\b/i];
function matchSide(str) {
  const hs = holdingsFromLedger().slice().sort((a, b) => b.value - a.value), q = String(str).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((x) => x.length >= 3 && !/^(fund|the|plan|direct|growth)$/.test(x));
  const byName = q.length ? hs.filter((h) => q.every((t) => h.name.toLowerCase().includes(t))) : [];
  if (byName.length) return { list: byName, cls: byName[0].cls };
  const ci = CLS_WORDS.findIndex((re) => re.test(str));
  return ci >= 0 ? { list: hs.filter((h) => h.cls == ci), cls: ci } : { list: [], cls: -1 };
}
function confirmSwitch(sw, via) {
  const pick = (side, label) => {
    if (sw[side + 'Name']) return true;
    const r = matchSide(sw[side]);
    if (!r.list.length) { cbMsg(`I could not find “${esc(sw[side])}” in your holdings. Say the fund name or a type like Equity or Debt.`); return false; }
    sw[side + 'Cls'] = r.cls;
    if (r.list.length == 1) { sw[side + 'Name'] = r.list[0].name; return true; }
    cbMsg(`Which fund ${label}?`, r.list.slice(0, 6).map((h) => ({ l: esc(h.name), f: () => { sw[side + 'Name'] = h.name; confirmSwitch(sw, via); } })));
    return false;
  };
  if (!pick('from', 'do you take it from') || !pick('to', 'does it go into')) return;
  if (sw.fromName == sw.toName) return cbMsg('That is the same fund on both sides.');
  cbMsg(`I heard: move <b>${fmt(sw.amt)}</b> from <b>${esc(sw.fromName)}</b> to <b>${esc(sw.toName)}</b>, today. I will record one sell and one buy.`, [
    { l: 'Save it', f: () => {
      const snap = JSON.stringify(captureState()), d = isoDate(new Date());
      const a = addTx({ type: 'sell', name: sw.fromName, amount: sw.amt, date: d, note: 'Moved to ' + sw.toName }), b = a.ok ? addTx({ type: 'buy', name: sw.toName, amount: sw.amt, date: d, note: 'Moved from ' + sw.fromName }) : a;
      if (!a.ok || !b.ok) { applyState(JSON.parse(snap)); renderAll(); return cbMsg(esc((a.ok ? b : a).error)); }
      const cn = (i) => (AL[i] ? AL[i][0] : ''), key = `from ${cn(sw.fromCls)} to ${cn(sw.toCls)}`;
      CHANGES.unshift({ id: 'u' + Date.now(), title: `Moved ${fmt(sw.amt)} from ${sw.fromName} to ${sw.toName}`, text: `One sell and one buy, on ${fdate(d)}.`, effect: `Effect: portfolio is now ${fmt(ST.cur)}` });
      /* Tick off the matching line of a rebalancing to-do. */
      PF.todos = (PF.todos || []).map((t) => (t.kind == 'rebalance' && t.lines ? { ...t, lines: t.lines.filter((l) => !l.includes(key)) } : t)).filter((t) => t.kind != 'rebalance' || !t.moves || (t.lines || []).length);
      undoS = snap; pend = null; savePF(); renderAll();
      banner(`<b>Saved.</b> ${fmt(sw.amt)} moved from ${esc(sw.fromName)} to ${esc(sw.toName)}.`, false);
      cbMsg('Saved. Everything is updated.');
      logEvent('Money Moved', 'Composer', { m: { via, own: ownMode() } });
    } },
    { l: 'Cancel', f: () => ($('#cbm').hidden = true) },
  ]);
}
function confirmDeadline(dl, via) {
  if (!dl.goal)
    return cbMsg('Which goal is the new date for?', GL.map((g) => ({ l: esc(g[0]), f: () => confirmDeadline({ ...dl, goal: g[0], ambiguous: false }, via) })));
  const i = GL.findIndex((g) => g[0] == dl.goal), p = GOAL_PLAN[dl.goal] || {}, old = ymOfLabel(p.deadline || GL[i][4]);
  let [y, mo] = old.split('-').map(Number);
  if (dl.ym) [y, mo] = dl.ym.split('-').map(Number);
  else if (dl.year) y = dl.year;
  else { const t = y * 12 + (mo - 1) + dl.months; y = Math.floor(t / 12); mo = (t % 12) + 1; }
  const ym = y + '-' + String(mo).padStart(2, '0'), label = monthLabel2(y, mo - 1);
  cbMsg(`I heard: change the date for <b>${esc(dl.goal)}</b> from ${esc(GL[i][4])} to <b>${esc(label)}</b>. Your monthly amount stays the same.`, [
    { l: 'Save it', f: () => {
      const snap = JSON.stringify(captureState()), r = editGoal(i, { target: GT[i] * 1e5, date: ym, monthly: p.monthly || 500 });
      if (!r.ok) return cbMsg(esc(r.error));
      undoS = snap; pend = null; renderAll();
      const g = GOAL_PLAN[dl.goal] || {};
      banner(`<b>${esc(dl.goal)}</b> is now due ${esc(label)}. ` + (r.behind ? `It needs about ${fmt(g.needed)} a month, so you are still short.` : 'Your monthly amount is enough.'), false);
      cbMsg('Done. Check your goal on Home.');
      logEvent('Plan Changed', 'Composer', { m: { via, kind: 'deadline' } });
    } },
    { l: 'Cancel', f: () => ($('#cbm').hidden = true) },
  ]);
}
function submitCB(text, via) {
  text = text.trim();
  if (!text) return;
  $('#cbi').value = '';
  logEvent('Portfolio Update Submitted', 'Composer', { e: ownMode() ? null : text, m: { via, length: text.length } });
  const sw = typeof parseSwitch == 'function' ? parseSwitch(text) : null;
  if (sw) return confirmSwitch(sw, via);
  const dl = typeof parseDeadline == 'function' ? parseDeadline(text, GL.map((g) => g[0])) : null;
  if (dl) return confirmDeadline(dl, via);
  const su = typeof parseStepUp == 'function' ? parseStepUp(text, GL.map((g) => g[0])) : null;
  if (su) return confirmStepUp(su, via);
  const tx = parseTx(text, fundList(), new Date());
  if (tx) return confirmTx(tx, via);
  const p = parseUpd(text);
  if (/\b(withdrew|withdrawn|redeemed|sold|took out|spent)\b/i.test(text) && p.amt && !/\?\s*$/.test(text)) {
    const go = (fundName) => {
      const r = doWithdraw({ amount: p.amt, fund: fundName, gi: p.gi }, via);
      cbMsg(r.ok ? `Done. ${fmt(p.amt)} is out of ${r.fund} and everything is updated.` : esc(r.error));
    };
    if (p.fund && findH(p.fund)) return go(findH(p.fund)[0]);
    cbMsg(
      `Which holding did the ${fmt(p.amt)} come out of?`,
      fundList()
        .slice(0, 8)
        .map((n) => ({ l: esc(n), f: () => ($('#cbm').hidden = true, go(n)) })),
    );
    return;
  }
  const asking = /\b(withdraw|take out|take|remove|spare|pull|can i|could i|should i|how much|what if)\b/i.test(text) && !/\b(withdrew|took|removed|pulled)\b/i.test(text);
  const isQ = typeof patternAnswer == 'function' && !!patternAnswer(text);
  if (p.amt && (p.gi >= 0 || p.fund) && !asking && !isQ && !/\?\s*$/.test(text)) {
    if (p.gi < 0 && !p.fund) {
      cbMsg(
        `Which goal is the ${fmt(p.amt)} for?`,
        GL.map((g, i) => ({
          l: g[0],
          f: () => {
            $('#cbm').hidden = true;
            doAdd(i, p.amt, p.fund, 'told', via);
            cbMsg(
              `Done. I've added ${fmt(p.amt)} to ${g[0]}${p.fund ? ' (' + p.fund + ')' : ''} and updated everything that depends on it.`,
            );
          },
        })),
      );
      return;
    }
    doAdd(p.gi, p.amt, p.fund, 'told', via);
    cbMsg(
      `Done. I've added ${fmt(p.amt)} to ${p.gi >= 0 ? GL[p.gi][0] : p.fund}${p.gi >= 0 && p.fund ? ' (' + p.fund + ')' : ''} and updated everything that depends on it.`,
    );
    return;
  }
  const g = gen(text, 'ov1');
  askedN++;
  typedN++;
  updateGate();
  logEvent('Question Submitted', 'Composer', {
    e: ownMode() ? null : text,
    m: { edited: true, length: text.length, intent: g.intent, via: 'composer' },
  });
  $('#cbm').hidden = true;
  openAns('ov1', text, g.sec || 'Portfolio Overview', 0, g);
}
const CB_PLACE = 'Ask, or tell me what you did';
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, recTimer = 0, micAsk = false;
function micBlockMsg(code) {
  const where = `${location.protocol == 'file:' ? 'This page is opened as a file. ' : ''}`;
  if (code == 'NotFoundError' || code == 'audio-capture') return 'I can’t find a microphone on this device. Please type it instead.';
  return where + 'The browser is not letting this page use the microphone. Tap the icon left of the web address (lock or sliders), open Site settings, set Microphone to Allow, then reload the page. If you opened this as a file, use the website link instead. You can also use the mic on your keyboard.' + (code ? ` (${esc(code)})` : '');
}
/* Put the mic and the box back to normal, whatever state the browser left the recogniser in. */
function micReset() {
  clearTimeout(recTimer);
  if (rec) { rec.onresult = rec.onerror = rec.onend = null; try { rec.abort(); } catch (e) {} }
  rec = null;
  $('#mic').classList.remove('on');
  $('#mic').setAttribute('aria-pressed', 'false');
  $('#cbi').placeholder = CB_PLACE;
  growCB();
}
function sendCB() {
  const v = $('#cbi').value;
  micReset();
  submitCB(v, 'text');
}
$('#cbs').onclick = sendCB;
const growCB = () => { const t = $('#cbi'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 112) + 'px'; };
$('#cbi').addEventListener('input', growCB);
$('#cbi').addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key == 'Enter' && !e.shiftKey) { e.preventDefault(); sendCB(); setTimeout(growCB, 0); }
});
if (!SR) {
  $('#mic').style.display = 'none';
} else
  $('#mic').onclick = async () => {
    if (location.protocol == 'file:' || !window.isSecureContext) {
      cbMsg('Voice does not work when this page is opened as a file (for example from WhatsApp). Open the website link instead, or tap the mic on your keyboard.');
      return;
    }
    if (rec) {
      /* Second tap: stop listening. If the phone never says it has stopped, reset by force after a moment. */
      const r = rec, v = $('#cbi').value.trim();
      micReset();
      if (v) { logEvent('Voice Input Used', 'Composer', { e: v }); submitCB(v, 'voice'); }
      return;
    }
    if (micAsk) return;
    micAsk = true;
    try {
      /* Ask for the microphone first, so the browser shows its permission box (or tells us exactly why not). */
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach((t) => t.stop()); }
    } catch (e) { micAsk = false; cbMsg(micBlockMsg(e && e.name)); return; }
    micAsk = false;
    try {
      const r = new SR();
      rec = r;
      r.lang = CONFIG.research.speechLang;
      r.interimResults = true;
      r.continuous = false;
      logEvent('Voice Input Started', 'Composer');
      $('#mic').classList.add('on');
      $('#mic').setAttribute('aria-pressed', 'true');
      $('#cbi').placeholder = 'Listening…';
      r.onresult = (e) => {
        if (rec !== r) return;
        let tx = '';
        for (const x of e.results) tx += x[0].transcript;
        $('#cbi').value = tx;
      };
      r.onerror = (e) => {
        if (rec !== r) return;
        const c = (e && e.error) || '';
        micReset();
        if (c == 'aborted') return;
        cbMsg(
          c == 'not-allowed' || c == 'service-not-allowed'
            ? micBlockMsg(c)
            : c == 'audio-capture'
            ? 'I can’t find a microphone on this device. Please type it instead.'
            : c == 'network'
            ? 'Voice needs an internet connection. Please type it instead.'
            : 'I couldn’t hear you. Try again, or type it instead.',
        );
      };
      r.onend = () => {
        if (rec !== r) return;
        const v = $('#cbi').value.trim(), heard = v && $('#cbi').placeholder == 'Listening…' ? v : '';
        micReset();
        if (heard) { logEvent('Voice Input Used', 'Composer', { e: heard }); submitCB(heard, 'voice'); }
        else if (!v) cbMsg('I couldn’t hear you. Try again, or type it instead.');
      };
      r.start();
      /* Safety net: never stay "listening" for more than 20 seconds. */
      recTimer = setTimeout(() => { if (rec === r) { try { r.stop(); } catch (e) {} setTimeout(() => rec === r && micReset(), 1500); } }, 20000);
    } catch (e) {
      micReset();
      cbMsg('Voice is not available here. Please type it instead.');
    }
  };


/* ---- "How much can I take out of this goal?" calculator ---- */
function wcCalc(gi, w) {
  const name = GL[gi][0], saved = GC[gi] * 1e5, target = GT[gi] * 1e5, plan = GOAL_PLAN[name] || {}, monthly = plan.monthly || 0,
    ym = ymOfLabel(GL[gi][4]), n = monthsToDate(ym), left = saved - w;
  const gr = growth(Math.max(1, n)), needed = Math.max(0, (target - left * gr.grow) / gr.annuity), needRound = Math.ceil(needed / 100) * 100;
  const m2 = monthsAtMonthly(left, target, monthly), onTime = needRound <= monthly || m2 <= n;
  const d = new Date(PORTFOLIO_AS_OF.getFullYear(), PORTFOLIO_AS_OF.getMonth() + m2, 1),
    newYm = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const mid = Math.ceil((monthly + (needRound - monthly) / 2) / 100) * 100, m3 = monthsAtMonthly(left, target, mid), d3 = new Date(PORTFOLIO_AS_OF.getFullYear(), PORTFOLIO_AS_OF.getMonth() + m3, 1);
  return { mid, midLabel: monthLabel2(d3.getFullYear(), d3.getMonth()), midYm: d3.getFullYear() + '-' + String(d3.getMonth() + 1).padStart(2, '0'), midLater: Math.max(0, m3 - n), name, saved, target, monthly, left, needRound, onTime, later: Math.max(0, m2 - n), newYm, newLabel: monthLabel2(d.getFullYear(), d.getMonth()), deadline: GL[gi][4], ym };
}
function wcHTML(c) {
  if (c.kind) return patHTML(c);
  const g = wcCalc(c.gi, 0);
  return `<div class="wc"><div class="ans">${esc(g.name)}: your target is <b>${fmtL(g.target)}</b> by <b>${esc(g.deadline)}</b>. You have saved <b>${fmt(g.saved)}</b> and you put in <b>${fmt(g.monthly)}</b> a month.</div>
  <label class="f" style="margin-top:14px">How much do you want to take out?</label>
  <div class="wcin"><span>₹</span><input inputmode="numeric" placeholder="for example 50000" value="${c.amount ? Math.round(c.amount) : ''}"><button type="button" class="sb p">Show</button></div>
  <div class="wcout" aria-live="polite"></div></div>`;
}
function wcBind(turn, c) {
  if (c.kind) return patBind(turn, c);
  const root = turn.querySelector('.wc'), inp = root.querySelector('input'), out = root.querySelector('.wcout');
  const show = () => {
    const w = Math.round(parseFloat(inp.value.replace(/[^\d.]/g, '')) || 0), g = wcCalc(c.gi, 0);
    if (!(w > 0)) { out.innerHTML = ''; return; }
    if (w > g.saved) { out.innerHTML = `<p class="err">You only have ${fmt(g.saved)} in ${esc(g.name)}.</p>`; return; }
    const r = wcCalc(c.gi, w);
    out.innerHTML = `<div class="wcres"><b>You will have ${fmt(r.left)} left.</b><br>Your target stays ${fmtL(r.target)} by ${esc(r.deadline)}.</div>
    ${r.onTime
      ? `<p class="wcopt">You can still finish by ${esc(r.deadline)} with your ${fmt(r.monthly)} a month.</p>`
      : `<label class="wcopt"><input type="radio" name="wco${c.gi}" value="a" checked><span> Save <b>${fmt(r.needRound)}</b> a month (now ${fmt(r.monthly)}) and still finish by ${esc(r.deadline)}.</span></label>
         <label class="wcopt"><input type="radio" name="wco${c.gi}" value="b"><span> Keep <b>${fmt(r.monthly)}</b> a month and finish in <b>${esc(r.newLabel)}</b> (${r.later} month${r.later == 1 ? '' : 's'} later).</span></label>
         <label class="wcopt"><input type="radio" name="wco${c.gi}" value="c"><span> A bit of both: save <b>${fmt(r.mid)}</b> a month and finish in <b>${esc(r.midLabel)}</b> (${r.midLater} month${r.midLater == 1 ? '' : 's'} later).</span></label>`}
    <div class="wcbtn"><button type="button" class="sb p" data-t="take">Take out ${fmt(w)}</button><button type="button" class="sb" data-t="keep">Keep it</button></div>`;
    out.querySelector('[data-t=keep]').onclick = () => { out.innerHTML = '<p class="wcres">Okay. Nothing has changed.</p>'; };
    out.querySelector('[data-t=take]').onclick = () => {
      const pick = (out.querySelector('input[type=radio]:checked') || {}).value, gl = GL[c.gi], snap = JSON.stringify(captureState());
      let left = w, took = 0;
      const before = gl[5].map((h) => [h, h[1]]), gc0 = GC[c.gi], taken = [];
      for (const h of gl[5].slice()) {
        const f = findH(h[0]), cap = Math.min(left, Math.round(h[1] * 1e5), f ? Math.round(f[1] * 1e5) : 0);
        if (cap >= 100) { const rr = withdrawMoney({ amount: cap, fund: h[0], gi: c.gi }); if (!rr.ok) { out.innerHTML = `<p class="err">${esc(rr.error)}</p>`; applyState(JSON.parse(snap)); renderAll(); return; } left -= cap; took += cap; taken.push([h, cap]); }
      }
      if (left > 1) { out.innerHTML = `<p class="err">Only ${fmt(took)} of this goal can be taken out of the holdings it sits in. Try a smaller amount.</p>`; applyState(JSON.parse(snap)); renderAll(); return; }
      /* Take out exactly what was asked from this goal, whatever other goals sharing the same funds did. */
      before.forEach(([h, v]) => { const t = taken.find((x) => x[0] == h); h[1] = Math.max(0, v - (t ? t[1] / 1e5 : 0)); });
      GC[c.gi] = Math.max(0, gc0 - w / 1e5);
      const i = GL.indexOf(gl), cur = wcCalc(i, 0);
      const e = editGoal(i, pick == 'b' ? { target: r.target, date: r.newYm, monthly: r.monthly } : pick == 'c' ? { target: r.target, date: r.midYm, monthly: r.mid } : { target: r.target, date: r.ym, monthly: r.onTime ? r.monthly : r.needRound });
      undoS = snap; pend = null; renderAll();
      banner(`<b>Updated:</b> ${fmt(w)} taken out of ${esc(r.name)}.` + (e.ok ? '' : ' ' + esc(e.error)), false);
      out.innerHTML = `<p class="wcres"><b>Done.</b> ${fmt(w)} is out of ${esc(r.name)}. ${pick == 'b' ? `It now finishes in ${esc(r.newLabel)}.` : pick == 'c' ? `It now finishes in ${esc(r.midLabel)}. Raise the monthly amount to ${fmt(r.mid)}: there is a to-do on Home.` : r.onTime ? '' : `Raise the monthly amount to ${fmt(r.needRound)}: there is a to-do on Home.`}</p>`;
      logEvent('Money Withdrawn', 'Drawer', { m: { via: 'calculator' } });
    };
  };
  root.querySelector('.wcin button').onclick = show;
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key == 'Enter') show(); });
  if (inp.value) show(); else setTimeout(() => inp.focus(), 350);
}


/* ---- Question patterns: many ways of asking, one answer ---- */
const PATTERNS = [
  { kind: 'mix', re: /(asset )?allocation|allocated|balanced|re-?balanc|diversif|\b(my |the )?(mix|spread)\b|how (have|am|do) i (been )?(investing|invested)|where is my money (invested|going)|on track.*(mix|allocation|portfolio|target)|(equity|debt|gold|metals?|international).*(percent|%|share|proportion)|(percent|proportion|share).*(equity|debt|gold|metals?|international)|too much (in )?(equity|debt|gold|stocks?)|(over|under)\s?weight|am i (too|over|under)|investing (correctly|right|properly)|(right|correct|proper) segments?|portfolio (health|check)/i },
  { kind: 'withdraw', re: /withdraw|take (some |my )?(money |funds? )?out|pull (some )?(money )?out|redeem|cash (it )?out|liquidate|sell (some|something)|need (some )?(money|cash|funds)|raise (some )?cash|how much (can|could|may) i (spend|use|take|spare)|spare (money|cash)|emergency (use|need)|where (will|would|could|can|should) (it|the money|that|i (take|pull|get|withdraw))\b.*\b(come|from|pull|take|withdraw)|where .*\b(come from|pull from|withdraw from|take it from)|(suddenly|urgently|immediately) (need|require)|(need|needed|require[ds]?)\s+(₹|rs\.?\s?)?\d[\d,.]*\s?(k|l|lakh|lakhs|lacs?|cr|crore)?\b(?!.*\b(invest|save|add)\b)|\burgent/i },
  { kind: 'extra', re: /(extra|spare|surplus|bonus|windfall|lump ?sum|unused|diwali|festival|festive|gift|inheritance|refund|incentive|hike|arrears)|one.?time (investment|invest|money|amount|deposit)|(got|received|have|has come|came|earned)\s+(some |an? )?(extra|bonus|windfall|lump|money|cash)|where (should|to|can|do|could) i (extra )?(invest|put|park)|what (should|do|can|could) i do with (my |this |the )?(\w+ )?(extra|money|bonus|cash)|what should i invest in next|if i invest\s*(₹|rs\.?)?\s?\d.*(where|help)|invest (my |the )?(extra|bonus|spare)|put (my |the )?extra/i },
];
function patternAnswer(q) {
  const s = String(q || '');
  if (/\b(withdrew|sold|bought|added|invested|deposited|paid|credited|saved|put in|topped up)\b/i.test(s) || /\bmoved\b.*\bfrom\b/i.test(s)) return null;
  const low = s.toLowerCase(), exclude = [];
  (typeof LEXICON != 'undefined' ? LEXICON.goals : []).forEach(([re, gi]) => {
    const m = re.exec(low); if (!m) return;
    const before = low.slice(Math.max(0, m.index - 45), m.index), after = low.slice(m.index, m.index + m[0].length + 25);
    if (/(don'?t|do not|dont|not|never|won'?t|avoid|without|except|excluding|other than|apart from|rather than|instead of|leave|skip|no)\b[^.?!]{0,40}$/.test(before) || /^[^.?!]*\b(untouched|excluded|off limits)/.test(after)) exclude.push(gi);
  });
  const goalNamed = (typeof LEXICON != 'undefined' ? LEXICON.goals : []).some(([re, gi]) => re.test(low) && !exclude.includes(gi));
  const hit = PATTERNS.find((p) => p.re.test(s));
  if (!hit) return null;
  if (hit.kind == 'withdraw' && goalNamed) return null; /* a named goal gets the goal calculator */
  const NW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5 }, wm = /\b(one|two|three|four|five|six|seven|eight|nine|ten|half( a)?)\s+(lakh|lac|lakhs|thousand|crore)\b/i.exec(s);
  const amount = (amts(s) || [])[0] || (wm ? NW[wm[1].toLowerCase().split(' ')[0]] * ({ lakh: 1e5, lakhs: 1e5, lac: 1e5, thousand: 1e3, crore: 1e7 }[wm[3].toLowerCase()]) : 0);
  const titles = { mix: 'Your mix against your target', withdraw: 'How much do you want to take out?', extra: 'How much extra money do you have?' };
  return { q, intent: 'pattern-' + hit.kind, sec: 'Where My Money Is', a: titles[hit.kind], calc: { kind: hit.kind, amount, exclude }, r: [] };
}
function pwPlan(amt) {
  const rows = mixStatus(), T = rows[0] ? rows[0].total : 0, hs = holdingsFromLedger();
  if (!(amt > 0) || amt > T) return null;
  const left = T - amt, over = rows.map((r) => Math.max(0, r.value - (r.target / 100) * left)), S = over.reduce((a, b) => a + b, 0);
  const take = rows.map((r, i) => (S >= amt ? (over[i] * amt) / S : over[i] + ((amt - S) * (r.value - over[i])) / Math.max(1, T - S)));
  const lines = [];
  rows.forEach((r, i) => {
    if (take[i] < 100) return;
    let rem = Math.round(take[i] / 100) * 100;
    hs.filter((h) => h.cls == r.i).sort((a, b) => b.value - a.value).forEach((h) => { const a = Math.min(rem, Math.floor(h.value / 100) * 100); if (a >= 100) { lines.push({ cls: r.name, fund: h.name, amt: a }); rem -= a; } });
  });
  const after = rows.map((r, i) => ({ name: r.name, pct: ((r.value - take[i]) / left) * 100, target: r.target }));
  return { left, lines, after, sum: lines.reduce((a, l) => a + l.amt, 0) };
}
function exPlan(amt) {
  const rows = mixStatus(), T = rows[0] ? rows[0].total : 0, hs = holdingsFromLedger();
  if (!(amt > 0) || !T) return null;
  const tg = rows.map((r) => r.target / 100), tS = tg.reduce((a, b) => a + b, 0) || 1,
    need = rows.map((r, i) => Math.max(0, tg[i] * (T + amt) - r.value)), S = need.reduce((a, b) => a + b, 0),
    put = need.map((x, i) => (S >= amt ? (x * amt) / S : x + ((amt - S) * tg[i]) / tS));
  const lines = rows.map((r, i) => ({ cls: r.name, amt: Math.round(put[i] / 100) * 100, fund: (hs.filter((h) => h.cls == r.i).sort((a, b) => b.value - a.value)[0] || {}).name })).filter((l) => l.amt >= 500);
  const behind = GL.map((g, i) => ({ n: g[0], need: ((GOAL_PLAN[g[0]] || {}).needed || 0) - ((GOAL_PLAN[g[0]] || {}).monthly || 0) })).filter((g) => g.need > 500 && g.n != 'Retirement');
  return { lines, behind };
}
function patHTML(c) {
  if (c.kind == 'mix') return `<div class="wc"><div class="ans">Your mix against your target</div>${mixCardHTML(true)}</div>`;
  const q = c.kind == 'withdraw' ? 'How much do you want to take out of your investments?' : 'How much extra money do you have?';
  return `<div class="wc"><div class="ans">${c.kind == 'withdraw' ? `You hold about <b>${fmt(Math.round(mixStatus()[0] ? mixStatus()[0].total : 0))}</b> in total.` : 'I will show where it can go to bring your mix back to your target.'}</div>
  <label class="f" style="margin-top:14px">${q}</label>
  <div class="wcin"><span>₹</span><input inputmode="numeric" placeholder="for example 50000" value="${c.amount ? Math.round(c.amount) : ''}"><button type="button" class="sb p">Show</button></div>
  <div class="wcout" aria-live="polite"></div></div>`;
}
function patBind(turn, c) {
  const root = turn.querySelector('.wc');
  if (c.kind == 'mix') { bindRebalance(root); return; }
  const inp = root.querySelector('input'), out = root.querySelector('.wcout');
  const show = () => {
    const amt = Math.round(parseFloat(inp.value.replace(/[^\d.]/g, '')) || 0);
    if (!(amt > 0)) { out.innerHTML = ''; return; }
    if (c.kind == 'withdraw') {
      const T = mixStatus()[0] ? mixStatus()[0].total : 0;
      if (amt > T) { out.innerHTML = `<p class="err">That is more than you hold (${fmt(Math.round(T))}).</p>`; return; }
      const free = freeFunds(), freeTot = free.reduce((a, f) => a + f.amt, 0);
      const rows = GL.map((g, gi) => ({ gi, n: g[0] })).filter((x) => x.n != 'Retirement').map((x) => {
        const g = wcCalc(x.gi, 0);
        if (amt > g.saved) return { ...x, short: true, saved: g.saved, cost: 1e12 };
        const r = wcCalc(x.gi, amt);
        return { ...x, r, cost: r.onTime ? 0 : r.needRound - r.monthly };
      }).sort((a, b) => a.cost - b.cost);
      out.innerHTML = `<div class="wcres"><b>Here is where ${fmt(amt)} can come from, and what it costs you.</b></div>
        ${freeTot >= amt ? `<div class="wcrow"><div><b>Money not set aside for a goal</b><span>${fmt(Math.round(freeTot))} is free. Nothing changes.</span></div><button type="button" class="sb p" data-free="1">Choose</button></div>` : ''}
        ${rows.map((x) => `<div class="wcrow"><div><b>${esc(x.n)}</b><span>${x.short ? `Only ${fmt(Math.round(x.saved))} saved. Not enough.` : x.r.onTime ? 'Safe. Nothing changes: it still finishes on time.' : `Save <b>${fmt(x.r.needRound)}</b> a month (now ${fmt(x.r.monthly)}), or finish <b>${esc(x.r.newLabel)}</b> (${x.r.later} month${x.r.later == 1 ? '' : 's'} later), or a bit of both.`}</span></div>${x.short ? '' : `<button type="button" class="sb${x.cost == 0 ? ' p' : ''}" data-gi="${x.gi}">Choose</button>`}</div>`).join('')}
        <p class="hint2">Retirement is left out: money taken from it costs the most later. Best first.</p><div class="wcsub"></div>`;
      const sub = out.querySelector('.wcsub');
      out.querySelectorAll('[data-gi]').forEach((b) => (b.onclick = () => { sub.innerHTML = wcHTML({ gi: +b.dataset.gi, amount: amt }); wcBind(sub, { gi: +b.dataset.gi, amount: amt }); sub.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }));
      const fb = out.querySelector('[data-free]');
      if (fb) fb.onclick = () => {
        let rem = amt; const snap = JSON.stringify(captureState());
        for (const f of free.sort((a, b) => b.amt - a.amt)) { const t = Math.min(rem, Math.floor(f.amt / 100) * 100); if (t >= 100) { const r = withdrawMoney({ amount: t, fund: f.name, gi: -1 }); if (!r.ok) { applyState(JSON.parse(snap)); renderAll(); sub.innerHTML = `<p class="err">${esc(r.error)}</p>`; return; } rem -= t; } if (rem < 1) break; }
        undoS = snap; pend = null; renderAll(); banner(`<b>Updated:</b> ${fmt(amt)} taken out. Your portfolio is now <b>${fmt(ST.cur)}</b>.`, false);
        sub.innerHTML = `<p class="wcres"><b>Done.</b> ${fmt(amt)} is out.</p>`; logEvent('Money Withdrawn', 'Drawer', { m: { via: 'pattern-free' } });
      };
    } else {
      const p = exPlan(amt);
      if (!p || !p.lines.length) { out.innerHTML = '<p class="wcres">Your mix is already close to target. Any of your usual funds is fine.</p>'; return; }
      out.innerHTML = `<div class="wcres"><b>To bring your mix back to target, put the ${fmt(amt)} here:</b></div>
        <ul class="tdl">${p.lines.map((l) => `<li>${esc(l.cls)}: ${fmt(l.amt)}${l.fund ? ' (for example ' + esc(l.fund) + ')' : ''}</li>`).join('')}</ul>
        ${p.behind.length ? `<p class="hint2">Or put it towards a goal that is behind: ${p.behind.slice(0, 2).map((g) => esc(g.n) + ' (short ' + fmt(Math.round(g.need / 100) * 100) + ' a month)').join(', ')}. Use “I have extra money” on the Goals page.</p>` : ''}
        <div class="wcbtn"><button type="button" class="sb p" data-t="todo">Add to my to-dos</button></div>`;
      out.querySelector('[data-t=todo]').onclick = () => {
        addReminder(`Invest your extra ${fmt(amt)} like this in your broker app. Then tell me, for example: “added ${p.lines[0].amt} to ${p.lines[0].fund || p.lines[0].cls}”.`, 'rebalance', { key: 'rb-extra', lines: p.lines.map((l) => `${l.cls}: ${fmt(l.amt)}${l.fund ? ' (' + l.fund + ')' : ''}`) });
        renderAll(); banner('<b>Added.</b> It is in your to-do list on Home.', false);
      };
    }
  };
  root.querySelector('.wcin button').onclick = show;
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key == 'Enter') show(); });
  if (inp.value) show(); else setTimeout(() => inp.focus(), 350);
}

/* Money in each holding that no goal has claimed. */
function freeFunds() {
  const claimed = {};
  GL.forEach((g) => g[5].forEach((h) => { const f = findH(h[0]); if (f) claimed[f[0]] = (claimed[f[0]] || 0) + h[1] * 1e5; }));
  return holdingsFromLedger().map((h) => ({ name: h.name, amt: Math.max(0, h.value - (claimed[h.name] || 0)) })).filter((f) => f.amt >= 100);
}
