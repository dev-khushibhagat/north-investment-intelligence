/* "Tell me what you did" updates, what-if previews with undo, the composer bar and voice input. */
function restore(sn) {
  const o = JSON.parse(sn);
  HD.length = 0;
  HD.push(...o.HD);
  GL.length = 0;
  GL.push(...o.GL);
  GC.splice(0, GC.length, ...o.GC);
  Object.assign(ST, o.ST);
  renderStats();
  renderAlloc();
  renderGoals(true);
}
let undoS = null,
  pend = null,
  lastCh = null;
function banner(html, preview) {
  const b = $('#ub');
  b.hidden = false;
  b.innerHTML = `<div>${html}</div><div class="bt">${preview ? '<button class="sb p" id="ubk">I’ve done this</button>' : ''}<button class="sb" id="ubu">Undo</button></div>`;
  $('#ubu').onclick = undo;
  if (preview) $('#ubk').onclick = keep;
}
function undo() {
  if (!undoS) return;
  restore(undoS);
  if (lastCh) {
    lastCh.remove();
    lastCh = null;
  }
  $('#ub').hidden = true;
  logEvent(pend ? 'Preview Undone' : 'Update Undone', 'Updates');
  undoS = null;
  pend = null;
}
function keep() {
  if (!pend) return;
  pend = null;
  logEvent('Preview Kept', 'Updates');
  const b = $('#ub');
  b.querySelector('div').innerHTML = '<b>Saved.</b> This is now part of your portfolio.';
  $('#ubk').remove();
}
function doAdd(gi, amt, fund, mode, via) {
  if (pend) {
    restore(pend.snap);
    if (lastCh) {
      lastCh.remove();
      lastCh = null;
    }
  }
  const snap = JSON.stringify({ HD, GL, GC, ST }),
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
      if (f && f[0].toLowerCase() == fund.toLowerCase()) f[1] += aL;
      else HD[classOf(fund)].push([fund, aL, 0]);
    } else {
      const tot = gh.reduce((a, h) => a + h[1], 0);
      gh.forEach((h) => {
        const sh = (aL * h[1]) / tot;
        h[1] += sh;
        const f = findH(h[0]);
        if (f) f[1] += sh;
        else HD[classOf(h[0])].push([h[0], sh, 0]);
      });
    }
  } else HD[4][0][1] += aL;
  ST.cur += amt;
  ST.inv += amt;
  renderStats();
  renderAlloc();
  renderGoals(true);
  const nm = gi >= 0 ? GL[gi][0] : 'Cash',
    pc = gi >= 0 ? GL[gi][3] : null;
  const msg =
    gi >= 0
      ? `${nm} is now <b>${pc}%</b> funded (${fmtL(GC[gi] * 1e5)} of ₹${GL[gi][2]}).`
      : `Your cash is now <b>${fmtL(HD[4].reduce((a, h) => a + h[1], 0) * 1e5)}</b>.`;
  banner(
    `${mode == 'preview' ? '<b>Preview:</b> ' : '<b>Updated:</b> '}${fmt(amt)} added to ${nm}${fund ? ' (' + fund + ')' : ''}. ${msg}`,
    mode == 'preview',
  );
  pend = mode == 'preview' ? { snap } : null;
  const c = document.createElement('div');
  c.className = 'ch hot';
  c.innerHTML = `<strong>${mode == 'preview' ? 'Preview: ' : 'Today: '}${fmt(amt)} added to ${nm}</strong><p>${fund ? 'Into ' + fund + '.' : gi >= 0 ? 'Split across the funds already in ' + nm + '.' : 'Kept as cash.'}</p><em>${gi >= 0 ? nm + ' is now ' + pc + '% funded' : 'Cash is now ' + AL[4][1] + '% of your portfolio'}</em>`;
  const cs = $('.chs');
  if (cs) {
    cs.prepend(c);
    lastCh = c;
    setTimeout(() => c.classList.remove('hot'), 3500);
  }
  [gi >= 0 ? '#g' + gi : null, '#st-cur', '#donut'].forEach((s) => {
    const e = s && $(s);
    if (e) {
      e.classList.remove('flash');
      void e.getBoundingClientRect;
      e.classList.add('flash');
      setTimeout(() => e.classList.remove('flash'), 2000);
    }
  });
  logEvent(mode == 'preview' ? 'Preview Applied' : 'Portfolio Updated', 'Updates', {
    m: { goal: nm, amount: amt, fund: fund || null, via },
  });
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
  return { amt: A.length ? Math.max(...A) : 0, gi, fund };
}
function submitCB(text, via) {
  text = text.trim();
  if (!text) return;
  $('#cbi').value = '';
  logEvent('Portfolio Update Submitted', 'Composer', { e: text, m: { via } });
  const p = parseUpd(text);
  if (/\b(withdrew|redeemed|sold|took out|spent)\b/i.test(text) && p.amt) {
    cbMsg('Got it. I can log money you add to a goal for now. Withdrawals are coming next.');
    logEvent('Update Not Supported', 'Composer', { e: text });
    return;
  }
  if (p.amt && (p.gi >= 0 || p.fund) && !/\?\s*$/.test(text)) {
    if (p.gi < 0) {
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
      `Done. I've added ${fmt(p.amt)} to ${GL[p.gi][0]}${p.fund ? ' (' + p.fund + ')' : ''} and updated everything that depends on it.`,
    );
    return;
  }
  const g = gen(text, 'ov1');
  askedN++;
  typedN++;
  updateGate();
  logEvent('Question Submitted', 'Composer', {
    e: text,
    m: { edited: true, length: text.length, intent: g.intent, via: 'composer' },
  });
  $('#cbm').hidden = true;
  openAns('ov1', text, g.sec || 'Portfolio Overview', 0, g);
}
$('#cbs').onclick = () => submitCB($('#cbi').value, 'text');
$('#cbi').addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key == 'Enter') submitCB($('#cbi').value, 'text');
});
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
if (!SR) $('#mic').style.display = 'none';
else
  $('#mic').onclick = () => {
    if (rec) {
      rec.stop();
      return;
    }
    try {
      rec = new SR();
      rec.lang = CONFIG.research.speechLang;
      rec.interimResults = true;
      rec.continuous = false;
      let fin = '';
      logEvent('Voice Input Started', 'Composer');
      $('#mic').classList.add('on');
      $('#cbi').placeholder = 'Listening…';
      rec.onresult = (e) => {
        let tx = '';
        for (const r of e.results) {
          tx += r[0].transcript;
          if (r.isFinal) fin = tx;
        }
        $('#cbi').value = tx;
      };
      rec.onerror = () => {
        cbMsg("I couldn't hear that. You can type it instead.");
      };
      rec.onend = () => {
        $('#mic').classList.remove('on');
        $('#cbi').placeholder = 'Ask me anything, or tell me what you did today';
        const v = $('#cbi').value.trim();
        rec = null;
        if (v) {
          logEvent('Voice Input Used', 'Composer', { e: v });
          submitCB(v, 'voice');
        }
      };
      rec.start();
    } catch (e) {
      rec = null;
      $('#mic').classList.remove('on');
    }
  };
