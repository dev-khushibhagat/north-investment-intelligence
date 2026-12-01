/*
 * The forms: add money, take money out, add a goal, use your own holdings, reset.
 * Every form checks its input, shows the problem next to the field, and changes the whole page when it succeeds.
 * Nothing typed here leaves the browser. Analytics get counts only when the portfolio is the person's own.
 */
let modalEl = null,
  lastFocus = null,
  shownMode = null;
const today = () => new Date();
const ymNext = (add) => {
  const d = today();
  d.setMonth(d.getMonth() + add);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
};
const opts = (arr, blank) =>
  (blank ? `<option value="">${blank}</option>` : '') + arr.map((x, i) => `<option value="${esc(String(x.v === undefined ? x : x.v))}">${esc(String(x.t === undefined ? x : x.t))}</option>`).join('');
const goalOpts = (blank) => opts(GL.map((g, i) => ({ v: i, t: g[0] })), blank);

function closeModal() {
  if (!modalEl) return;
  modalEl.remove();
  modalEl = null;
  document.removeEventListener('keydown', escClose);
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
function escClose(e) {
  if (e.key == 'Escape') closeModal();
}
function openModal(title, body, name) {
  closeModal();
  lastFocus = document.activeElement;
  modalEl = document.createElement('div');
  modalEl.className = 'mback';
  modalEl.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><button class="x" type="button" aria-label="Close">✕</button><h3>${esc(title)}</h3>${body}</div>`;
  document.body.appendChild(modalEl);
  modalEl.querySelector('.x').onclick = closeModal;
  modalEl.onclick = (e) => {
    if (e.target == modalEl) closeModal();
  };
  document.addEventListener('keydown', escClose);
  const first = modalEl.querySelector('input,select,textarea');
  if (first) first.focus();
  logEvent('Modal Opened', 'Actions', { m: { name } });
  return modalEl;
}
const err = (m, msg) => {
  const e = m.querySelector('.err');
  e.textContent = msg || '';
  e.hidden = !msg;
};
const num = (v) => +String(v || '').replace(/[₹,\s]/g, '');

/* ---------- Add money ---------- */
function openAdd() {
  const m = openModal(
    'Add money',
    `<p class="hint">Money you put in today. Everything on the page updates.</p>
    <label class="f">Amount (₹)<input name="amt" inputmode="numeric" placeholder="20000" autocomplete="off"></label>
    <label class="f">Which goal is it for?<select name="goal">${goalOpts('Not for a goal')}</select></label>
    <label class="f">Which holding?<select name="fund">${opts(fundList(), 'Choose a holding')}</select></label>
    <p class="err" role="alert" hidden></p>
    <div class="mact"><button class="sb" data-m="preview" type="button">Preview first</button><button class="sb p" data-m="now" type="button">Add it</button></div>`,
    'add',
  );
  m.querySelectorAll('[data-m]').forEach(
    (b) =>
      (b.onclick = () => {
        const amt = num(m.querySelector('[name=amt]').value),
          gv = m.querySelector('[name=goal]').value,
          fund = m.querySelector('[name=fund]').value;
        if (!(amt >= 100)) return err(m, 'Enter an amount of at least ₹100.');
        if (amt > 1e9) return err(m, 'That amount looks too large.');
        closeModal();
        doAdd(gv === '' ? -1 : +gv, amt, fund || null, b.dataset.m, 'form');
      }),
  );
}

/* ---------- Take money out ---------- */
function openWithdraw() {
  if (!fundList().length) return openModal('Take money out', '<div class="empty"><b>Nothing to take out yet</b><span>Add money or import your holdings first.</span></div>', 'withdraw');
  const m = openModal(
    'Take money out',
    `<p class="hint">Money you took out, or plan to. It leaves the holding you pick.</p>
    <label class="f">Amount (₹)<input name="amt" inputmode="numeric" placeholder="5000" autocomplete="off"></label>
    <label class="f">From which holding?<select name="fund">${opts(HD.flat().map((h) => ({ v: h[0], t: h[0] + ' · ' + fmtL(h[1] * 1e5) })))}</select></label>
    <label class="f">Counts against a goal?<select name="goal">${goalOpts('No goal')}</select></label>
    <p class="err" role="alert" hidden></p>
    <div class="mact"><button class="sb p" data-m="go" type="button">Take it out</button></div>`,
    'withdraw',
  );
  m.querySelector('[data-m]').onclick = () => {
    const gv = m.querySelector('[name=goal]').value,
      o = { amount: num(m.querySelector('[name=amt]').value), fund: m.querySelector('[name=fund]').value, gi: gv === '' ? -1 : +gv };
    const snap = JSON.stringify(captureState()),
      r = withdrawMoney(o);
    if (!r.ok) return err(m, r.error);
    restore(snap); // apply through the normal path so undo and the banner work
    const done = doWithdraw(o, 'form');
    if (done.ok) closeModal();
  };
}

/* ---------- New goal ---------- */
function openGoal() {
  const m = openModal(
    'New goal',
    `<p class="hint">Something you are saving towards. I will work out the monthly amount that gets you there.</p>
    <label class="f">Goal name<input name="name" placeholder="Wedding, Bike, Laptop" autocomplete="off" maxlength="40"></label>
    <div class="two"><label class="f">Target (₹)<input name="target" inputmode="numeric" placeholder="500000" autocomplete="off"></label>
    <label class="f">Target month<input name="date" type="month" min="${ymNext(1)}" value="${ymNext(36)}"></label></div>
    <div class="two"><label class="f">Saved so far (₹)<input name="saved" inputmode="numeric" placeholder="0" autocomplete="off"></label>
    <label class="f">Saving each month (₹)<input name="monthly" inputmode="numeric" placeholder="10000" autocomplete="off"></label></div>
    <label class="f" id="gf" hidden>Where is the saved money?<select name="fund">${opts(fundList(), 'Choose a holding')}</select></label>
    <p class="err" role="alert" hidden></p>
    <div class="mact"><button class="sb p" data-m="go" type="button">Add goal</button></div>`,
    'goal',
  );
  const saved = m.querySelector('[name=saved]');
  saved.oninput = () => (m.querySelector('#gf').hidden = !(num(saved.value) > 0));
  m.querySelector('[data-m]').onclick = () => {
    const f = (n) => m.querySelector(`[name=${n}]`).value,
      o = { name: f('name'), target: num(f('target')), saved: num(f('saved')), monthly: num(f('monthly')), date: f('date'), fund: f('fund') };
    if (!o.date) return err(m, 'Pick a target month.');
    const snap = JSON.stringify(captureState()),
      r = addGoal(o);
    if (!r.ok) return err(m, r.error);
    undoS = snap;
    pend = null;
    closeModal();
    renderAll();
    banner(
      `<b>Goal added:</b> ${esc(o.name)}. ${r.behind ? `It needs about <b>${fmt(Math.round(r.needed / 100) * 100)}</b> a month to finish on time, so it starts behind.` : 'Your monthly saving is enough to finish on time.'}`,
      false,
    );
    logEvent('Goal Added', 'Goals', { m: { behind: r.behind, own: ownMode() } });
    const el = $('#g' + r.index);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
}

/* ---------- Use my own holdings ---------- */
const EXAMPLE = 'Parag Parikh Flexi Cap Fund 3.2 lakh invested 2.6 lakh\nHDFC Nifty 50 Index Fund 1.5 lakh invested 1.3 lakh\nSBI Gold Fund 60000\nLiquid Fund 80000';
function openImport() {
  const m = openModal(
    'Use my own holdings',
    `<div class="priv"><b>Stays on your device.</b> What you type is saved only in this browser. It is never uploaded, and the research data records counts, not fund names or amounts.</div>
    <div class="priv" style="border-left-color:var(--acc)"><b>Fastest: upload your broker's order history.</b> In Groww, download your order history (Excel). Upload it here as it is, with no changes. I find the columns, ignore rejected orders, and work out which buys are SIPs. Then upload your holdings file too, so I can show today's value.
      <div class="mact" style="justify-content:flex-start;margin:8px 0"><button class="sb p" data-m="csv" type="button">Upload order history or holdings</button></div>
      <p class="hint2"><b>Or use my template</b> for small portfolios, or for anything your broker does not export.</p>
      <ol class="how"><li>Download the template and open it in Excel or Google Sheets.</li><li>Delete my example rows and add yours. One row for each buy, SIP or sell.</li><li>Save it as .csv and upload it here.</li></ol>
      <p class="hint2"><b>Shares:</b> fill Quantity and Price.<br><b>SIPs and mutual funds with only an amount:</b> fill Amount and leave Quantity and Price empty.<br><b>Today's value:</b> add one row per fund with Type = Value and today's value in Amount. Your app shows this number. Without it I cannot show the real gain.</p>
      <div class="mact" style="justify-content:flex-start;margin-top:8px"><button class="sb" data-m="tpl" type="button">Download the template</button><input type="file" id="csvf" accept=".xlsx,.csv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></div><div id="csvr"></div>${ownMode() ? '<label class="chk" style="display:block;margin-top:8px;font-size:13px"><input type="checkbox" id="repl"> Replace everything I have with this file (otherwise I add only the new orders)</label>' : ''}</div>
    <p class="hint">Or, quicker but without dates: one holding per line with its name, what it is worth now, and (if you know it) what you put in.</p>
    <textarea name="txt" rows="6" placeholder="Parag Parikh Flexi Cap 3.2 lakh invested 2.6 lakh&#10;SBI Gold Fund 60000&#10;Savings account 80000" aria-label="Your holdings"></textarea>
    <div class="two"><label class="f">Your age (optional)<input name="age" inputmode="numeric" placeholder="28" maxlength="2"></label>
    <label class="f">Invested each month (₹, optional; worked out from your file if blank)<input name="monthly" inputmode="numeric" placeholder="15000"></label></div>
    <p class="err" role="alert" hidden></p><div id="pv"></div>
    <div class="mact"><button class="sb" data-m="ex" type="button">Fill an example</button><button class="sb" data-m="read" type="button">Read it</button><button class="sb p" data-m="use" type="button" disabled>Use these</button></div>`,
    'import',
  );
  const txt = m.querySelector('[name=txt]'),
    use = m.querySelector('[data-m=use]');
  let rows = [], txVals = [], valsOnly = null,
    txRows = null;
  const read = () => {
    txRows = null;
    const r = parseHoldings(txt.value);
    rows = r.rows;
    if (!rows.length) {
      use.disabled = true;
      m.querySelector('#pv').innerHTML = '';
      return err(m, 'I could not find an amount. Write each line like: Fund name 50000, or Fund name 2.5 lakh.');
    }
    err(m, [r.bad && r.bad.length ? `I skipped ${r.bad.length} line${r.bad.length == 1 ? '' : 's'} with no amount.` : '', r.skipped && r.skipped.length ? `Bank balances and cash are not tracked, so I left out: ${r.skipped.join(', ')}.` : ''].filter(Boolean).join(' '));
    use.disabled = false;
    m.querySelector('#pv').innerHTML =
      `<div class="pvt">${rows.map((x) => `<div><span>${esc(x.name)}<small>${CLASS_NAMES[x.cls]}</small></span><b>${fmtL(x.value)}</b></div>`).join('')}<div class="tot"><span>Total</span><b>${fmtL(rows.reduce((a, x) => a + x.value, 0))}</b></div></div>`;
  };
  m.querySelector('[data-m=ex]').onclick = () => {
    txt.value = EXAMPLE;
    read();
  };
  m.querySelector('[data-m=read]').onclick = read;
  txt.oninput = () => (use.disabled = true);
  m.querySelector('[data-m=tpl]').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([TX_TEMPLATE], { type: 'text/csv' }));
    a.download = 'my-investments-template.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    logEvent('Template Downloaded', 'Setup');
  };
  const fileIn = m.querySelector('#csvf');
  m.querySelector('[data-m=csv]').onclick = () => fileIn.click();
  fileIn.onchange = () => {
    const f = fileIn.files[0];
    if (!f) return;
    const box = m.querySelector('#csvr');
    (async () => {
      let table;
      try {
        if (/\.xlsx$/i.test(f.name)) {
          if (typeof DecompressionStream == 'undefined') throw new Error('This browser cannot open Excel files. Save the sheet as CSV and upload that.');
          table = await readXlsx(await f.arrayBuffer());
        } else table = splitCsv((await f.text()).replace(/^\uFEFF/, ''));
      } catch (e) { box.innerHTML = `<p class="err">${esc(e.message || 'I could not read that file.')}</p>`; return; }
      const r = parseTable(table);
      valsOnly = null;
      if (r.holdingsMode) {
        txRows = null;
        if (!ownMode()) { box.innerHTML = '<p class="err">This looks like a holdings file. Upload your order history first, then this file.</p>'; use.disabled = true; return; }
        valsOnly = r.values;
        use.disabled = !r.values.length;
        box.innerHTML = r.values.length ? `<p class="hint2"><b>Today's value for ${r.values.length} investment${r.values.length == 1 ? '' : 's'}.</b> Tap "Use these" to update the ones you already have.</p>` : '<p class="err">I could not find the current value or closing price columns in this file.</p>';
        use.textContent = 'Use these values';
        return;
      }
      use.textContent = 'Use these';
      txRows = r.rows.length ? r.rows : null;
      txVals = r.values || [];
      rows = [];
      use.disabled = !txRows;
      m.querySelector('#pv').innerHTML = '';
      const names = new Set(r.rows.map((x) => normName(x.name))),
        ds = r.rows.map((x) => x.date).sort(),
        sips = typeof sipSeries == 'function' ? sipSeries(r.rows.map((x, i) => ({ ...x, id: i })), isoDate(new Date())) : [],
        act = sips.filter((x) => x.active);
      box.innerHTML =
        (r.rows.length ? `<p class="hint2"><b>${r.rows.length} orders</b> across ${names.size} investment${names.size == 1 ? '' : 's'}, from ${fdate(ds[0])} to ${fdate(ds[ds.length - 1])}.${sips.length ? `<br><b>${sips.length} SIP${sips.length == 1 ? '' : 's'} found</b>${act.length ? `, ${act.length} still running (about ${fmt(act.reduce((a, x) => a + x.amount, 0))} a month)` : ''}. Other buys are counted as one-off.` : '<br>No SIPs found. All buys are counted as one-off.'}</p>` : '') +
        (r.errors.length ? `<p class="err">${r.errors.slice(0, 4).map((e) => esc(e.msg)).join('<br>')}${r.errors.length > 4 ? `<br>and ${r.errors.length - 4} more.` : ''}${r.rows.length ? '<br>These rows will be skipped.' : ''}</p>` : '') +
        (r.warnings && r.warnings.length ? `<p class="hint2">${r.warnings.slice(0, 4).map((e) => esc(e)).join('<br>')}${r.warnings.length > 4 ? `<br>and ${r.warnings.length - 4} more.` : ''}</p>` : '');
      logEvent('CSV Read', 'Setup', { m: { rows: r.rows.length, errors: r.errors.length, xlsx: /\.xlsx$/i.test(f.name) } });
    })();
  };
  use.onclick = () => {
    if (valsOnly) {
      const snap = JSON.stringify(captureState()), r = applyValues(valsOnly);
      undoS = snap; pend = null; closeModal(); renderAll(); savePF();
      banner(`<b>Updated today's value</b> for ${r.n} of ${r.total} investments${r.n < r.total ? '. The rest did not match a name you already have' : ''}.`, false);
      logEvent('Values Imported', 'Setup', { m: { matched: r.n, total: r.total } });
      return;
    }
    const age = Math.round(num(m.querySelector('[name=age]').value)),
      monthlyTxt = m.querySelector('[name=monthly]').value.trim(),
      monthly = num(monthlyTxt);
    if (m.querySelector('[name=age]').value && !(age >= 18 && age < 90)) return err(m, 'Age should be between 18 and 89, or leave it blank.');
    if (txRows && ownMode() && !(m.querySelector('#repl') || {}).checked) {
      const snap = JSON.stringify(captureState()), r = mergeTransactions(txRows, txVals);
      undoS = snap; pend = null; closeModal(); renderAll(); savePF();
      banner(`<b>Added ${r.added} new order${r.added == 1 ? '' : 's'}.</b>${r.skipped ? ` ${r.skipped} were already there.` : ''}`, false);
      logEvent('Orders Merged', 'Setup', { m: { added: r.added, skipped: r.skipped } });
      return;
    }
    const r = txRows ? importTransactions(txRows, { age: age || 0, monthly: monthlyTxt ? monthly : undefined }, txVals) : importHoldings(rows, { monthly, age: age || 0 });
    if (!r.ok) return err(m, r.error);
    closeModal();
    undoS = null;
    pend = null;
    $('#ub').hidden = true;
    renderAll();
    savePF();
    if (typeof refreshBenchmarks == 'function') refreshBenchmarks();
    logEvent('Holdings Imported', 'Setup', { m: { count: r.count, withGain: PF.gainKnown, age: !!age, file: !!txRows } });
    banner(`<b>Done.</b> The page now shows your ${r.count} holding${r.count == 1 ? '' : 's'}. Add a goal next, or ask a question.`, false);
    $('#ubu').remove();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
}

/* ---------- Reset ---------- */
function openReset() {
  const m = openModal(
    'Go back to the sample portfolio?',
    `<p class="hint">This clears everything you added or imported in this browser and restores the sample numbers.</p>
    <div class="mact"><button class="sb" data-m="no" type="button">Keep mine</button><button class="sb p" data-m="yes" type="button">Reset</button></div>`,
    'reset',
  );
  m.querySelector('[data-m=no]').onclick = closeModal;
  m.querySelector('[data-m=yes]').onclick = () => {
    closeModal();
    resetPF();
    undoS = null;
    pend = null;
    $('#ub').hidden = true;
    logEvent('Portfolio Reset', 'Actions');
    renderAll();
  };
}

/* ---------- Wiring ---------- */
/* ---------- Add a transaction (the same record the voice and typed bar create) ---------- */
function addTx(t) {
  const name = String(t.name || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2) return { ok: false, error: 'Which investment is it?' };
  let est = false;
  if (!(t.qty > 0) && !(t.price > 0) && t.amount > 0) {
    const e0 = holdingsFromLedger().find((h) => h.name.toLowerCase() == name.toLowerCase());
    if (!e0) return { ok: false, error: 'For an investment I do not have yet, I need the units and the price.' };
    t = { ...t, price: e0.price, qty: t.amount / e0.price };
    est = true;
  }
  if (!(t.qty > 0)) return { ok: false, error: 'Quantity should be more than zero.' };
  if (!(t.price > 0)) return { ok: false, error: 'Price per unit should be more than zero.' };
  if (!/^\d{4}-\d\d-\d\d$/.test(t.date || '') || isNaN(Date.parse(t.date))) return { ok: false, error: 'Enter a valid date.' };
  if (t.date > isoDate(new Date())) return { ok: false, error: 'That date is in the future.' };
  const charges = Math.max(0, +t.charges || 0);
  const ex = holdingsFromLedger().find((h) => h.name.toLowerCase() == name.toLowerCase());
  if (t.type == 'sell' && (!ex || t.qty > ex.qty + 1e-9)) return { ok: false, error: ex ? `You hold ${+ex.qty.toFixed(3)} of ${ex.name}, so you can't sell ${t.qty}.` : `You don't hold ${name}.` };
  const recent = Date.parse(t.date) > Date.now() - 14 * 864e5;
  if (ex && recent && (t.price / ex.price < 0.5 || t.price / ex.price > 2))
    return { ok: false, error: `The latest price I have for ${ex.name} is ${priceS(ex.price)}. ${priceS(t.price)} looks like a typo. Check the price per unit.` };
  const before = holdingsFromLedger(),
    v0 = before.reduce((a, h) => a + h.value, 0),
    i0 = before.reduce((a, h) => a + h.invested, 0);
  const nm = ex ? ex.name : name,
    latest = LEDGER.filter((x) => x.name == nm && x.date).reduce((m, x) => (x.date > m ? x.date : m), '');
  LEDGER.push({ id: newTxId(), date: t.date, type: t.type, name: nm, cls: ex ? ex.cls : t.cls != null ? t.cls : classifyFund(nm), qty: +t.qty, price: +t.price, charges, est, note: t.note || (est ? 'Amount only; units estimated at the latest price' : 'Added by you') });
  if (!est && (!latest || t.date >= latest)) LASTP[nm] = +t.price;
  deriveFromLedger();
  if (!ownMode()) {
    const after = holdingsFromLedger();
    ST.cur += Math.round(after.reduce((a, h) => a + h.value, 0) - v0);
    ST.inv += Math.round(after.reduce((a, h) => a + h.invested, 0) - i0);
  }
  CHANGES.unshift({ id: 'u' + Date.now(), title: `${t.type == 'buy' ? 'Bought' : 'Sold'} ${+(+t.qty).toFixed(3)} ${nm}`, text: `At ${priceS(+t.price)}${charges ? ' with ' + fmt(charges) + ' charges' : ''}, on ${fdate(t.date)}.`, effect: `Effect: portfolio is now ${fmt(ST.cur)}` });
  return { ok: true, name: nm };
}
function openTx(pre) {
  const t0 = typeof pre == 'object' && pre ? pre : { name: pre || '' },
    fund = t0.name;
  const m = openModal(
    'Add a transaction',
    `<p class="hint">One buy or sell, like a row in your Excel sheet.</p>
    <div class="two"><label class="f">Date<input name="date" type="date" value="${t0.date || isoDate(new Date())}" max="${isoDate(new Date())}"></label>
    <label class="f">Type<select name="type"><option value="buy"${t0.type == 'buy' || !t0.type ? ' selected' : ''}>Buy</option><option value="sell"${t0.type == 'sell' ? ' selected' : ''}>Sell</option></select></label></div>
    <label class="f">Investment name<input name="name" list="fl" value="${esc(fund || '')}" placeholder="Parag Parikh Flexi Cap, Tata Motors" autocomplete="off"><datalist id="fl">${fundList().map((n) => `<option value="${esc(n)}">`).join('')}</datalist></label>
    <div class="two"><label class="f">Quantity (units or shares)<input name="qty" inputmode="decimal" placeholder="100" value="${t0.qty || ''}"></label>
    <label class="f">Price per unit (₹)<input name="price" inputmode="decimal" placeholder="40.90" value="${t0.price || ''}"></label></div>
    <label class="f">Or just the amount invested (₹), like a SIP<input name="amount" inputmode="decimal" placeholder="5000" value=""></label>
    <p class="hint2">Mutual fund apps often show only the amount. Leave quantity and price empty and I will estimate the units from the latest price.</p>
    <label class="f">Charges and taxes (₹, optional)<input name="charges" inputmode="decimal" placeholder="50" value="${t0.charges || ''}"></label>
    <p class="hint" id="ttot"></p><p class="err" role="alert" hidden></p>
    <div class="mact"><button class="sb p" data-m="go" type="button">Save transaction</button></div>`,
    'tx',
  );
  const f = (n) => m.querySelector(`[name=${n}]`),
    upd = () => {
      const q = num(f('qty').value),
        p = num(f('price').value),
        c = num(f('charges').value);
      m.querySelector('#ttot').textContent = q > 0 && p > 0 ? `Total: ${fmt(Math.round(q * p + (f('type').value == 'buy' ? c : -c)))}` : '';
    };
  ['qty', 'price', 'charges', 'type'].forEach((n) => f(n).addEventListener('input', upd));
  upd();
  m.querySelector('[data-m]').onclick = () => {
    const snap = JSON.stringify(captureState());
    const r = addTx({ date: f('date').value, type: f('type').value, name: f('name').value, qty: num(f('qty').value), price: num(f('price').value), amount: num(f('amount').value), charges: num(f('charges').value) });
    if (!r.ok) return err(m, r.error);
    undoS = snap;
    pend = null;
    closeModal();
    renderAll();
    banner(`<b>Saved.</b> ${esc(r.name)} and every number that depends on it have updated.`, false);
    logEvent('Transaction Added', 'Investments', { m: { type: f('type').value, own: ownMode(), via: 'form' } });
  };
}
/* ---------- Target mix ---------- */
function openTarget() {
  const cur = PF.target;
  const m = openModal(
    'Your target mix',
    `<p class="hint">Pick the risk level that fits you. It fills in a target mix, and you can edit any number. I will tell you when your portfolio drifts more than ${DRIFT} points from it.</p>
    <div class="mact" style="justify-content:flex-start;margin:0 0 12px" id="rk">${Object.keys(RISK).map((k) => `<button class="sb${PF.risk == k ? ' p' : ''}" type="button" data-r="${k}">${RISK[k].label}</button>`).join('')}</div>
    <div class="two" style="grid-template-columns:repeat(5,1fr)">${CLASS_NAMES.map((n, i) => `<label class="f">${n} %<input name="t${i}" inputmode="numeric" value="${Math.round(cur[i])}"></label>`).join('')}</div>
    <p class="hint" id="tsum"></p><p class="err" role="alert" hidden></p>
    <div class="mact"><button class="sb p" data-m="go" type="button">Save target</button></div>`,
    'target',
  );
  const vals = () => CLASS_NAMES.map((_, i) => num(m.querySelector(`[name=t${i}]`).value)),
    sum = () => {
      const t = vals().reduce((a, b) => a + b, 0);
      m.querySelector('#tsum').textContent = `Adds up to ${Math.round(t)}%`;
      m.querySelector('#tsum').style.color = Math.abs(t - 100) < 0.5 ? '' : 'var(--bad)';
    };
  m.querySelectorAll('[name^=t]').forEach((i) => i.addEventListener('input', sum));
  m.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => { RISK[b.dataset.r].mix.forEach((v, i) => (m.querySelector(`[name=t${i}]`).value = v)); m.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('p', x == b)); m.dataset.risk = b.dataset.r; sum(); }));
  sum();
  m.querySelector('[data-m=go]').onclick = () => {
    const v = vals(), preset = Object.keys(RISK).find((k) => RISK[k].mix.every((x, i) => x == v[i]));
    const r = setTarget(preset || 'custom', v);
    if (!r.ok) return err(m, r.error);
    closeModal();
    renderAll();
    savePF();
    logEvent('Target Mix Set', 'Investments', { m: { risk: PF.risk } });
  };
}

/* ---------- Edit or remove a goal ---------- */
function openEditGoal(i, opt) {
  const g = GL[i], p = GOAL_PLAN[g[0]];
  const sugg = opt && opt.suggest && p.needed ? Math.ceil(p.needed / 500) * 500 : Math.round(p.monthly || 0);
  const ymOf = (label) => { const [mn, y] = label.split(' '); return y + '-' + String(MONTH_NAMES.indexOf(mn) + 1).padStart(2, '0'); };
  const m = openModal(
    'Edit ' + g[0],
    `<div class="two"><label class="f">Target (₹)<input name="target" inputmode="numeric" value="${Math.round(GT[i] * 1e5)}"></label>
    <label class="f">Target month<input name="date" type="month" min="${ymNext(1)}" value="${ymOf(g[4])}"></label></div>
    <label class="f">Saving each month (₹)<input name="monthly" inputmode="numeric" value="${sugg}"></label>
    ${opt && opt.suggest && p.needed ? `<p class="hint2">You save ${fmt(p.monthly || 0)} a month now. You need about ${fmt(p.needed)} a month to finish on time. I filled in a round number. You can change it.</p>` : ''}
    <div id="split" class="hint2"></div>
    <p class="hint">${fmtL(GC[i] * 1e5)} is saved so far, held in ${g[5].length ? g[5].map((h) => esc(h[0])).join(', ') : 'nothing yet'}.</p>
    <p class="err" role="alert" hidden></p>
    <div class="mact">${opt && opt.suggest ? '' : '<button class="sb" data-m="del" type="button">Remove goal</button>'}<button class="sb p" data-m="go" type="button">Save changes</button></div>`,
    'editgoal',
  );
  const f = (n) => m.querySelector(`[name=${n}]`).value;
  const showSplit = () => {
    const nv = num(f('monthly')), sp = splitMonthly(i, nv), el = m.querySelector('#split');
    el.innerHTML = nv >= 500 && Math.round(nv) != Math.round(p.monthly || 0) && sp.length > 1 ? `<b>Split by what each fund holds now:</b><br>${sp.map((x) => `${esc(x.name)}: ${fmt(x.amt)}`).join('<br>')}` : '';
  };
  m.querySelector('[name=monthly]').addEventListener('input', showSplit);
  showSplit();
  m.querySelector('[data-m=go]').onclick = () => {
    const snap = JSON.stringify(captureState()), r = editGoal(i, { target: num(f('target')), date: f('date'), monthly: num(f('monthly')) });
    if (!r.ok) return err(m, r.error);
    undoS = snap; pend = null; closeModal(); renderAll();
    banner(`<b>Goal updated:</b> ${esc(g[0])}. ${r.behind ? `It needs about <b>${fmt(Math.round(r.needed / 100) * 100)}</b> a month to finish on time.` : 'Your monthly saving is enough to finish on time.'}${r.changed ? ' I added a to-do on Home so you remember to change it in your app.' : ''}`, false);
    logEvent('Goal Edited', 'Goals', { m: { behind: r.behind } });
  };
  const delb = m.querySelector('[data-m=del]');
  if (delb) delb.onclick = () => {
    const snap = JSON.stringify(captureState()), name = g[0];
    deleteGoal(i); undoS = snap; pend = null; closeModal(); renderAll();
    banner(`<b>Removed goal ${esc(name)}.</b> Nothing was sold; the money stays in your investments.`, false);
    logEvent('Goal Removed', 'Goals');
  };
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-edit]');
  if (b) { e.preventDefault(); e.stopPropagation(); openEditGoal(+b.dataset.edit); }
}, true);
const OPEN = { target: openTarget, tx: (b) => openTx(b && b.dataset.fund), add: openAdd, withdraw: openWithdraw, goal: openGoal, import: openImport, reset: openReset };
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-open]');
  if (b && OPEN[b.dataset.open]) {
    e.preventDefault();
    OPEN[b.dataset.open](b);
  }
});
function applyModeUI() {
  const own = ownMode();
  const tag = $('#modetag');
  if (tag) {
    tag.textContent = own ? 'Your own holdings · saved on this device' : 'Sample data';
    tag.classList.toggle('own', own);
  }
  const imp = $('#a-import');
  if (imp) imp.textContent = own ? 'Edit my holdings' : 'Use my own holdings';
  const rs = $('#a-reset');
  if (rs) rs.hidden = false;
  const mode = own ? 'mine' : 'sample';
  if (shownMode !== mode) {
    shownMode = mode;
    if (typeof buildBubbles == 'function') buildBubbles();
  }
}
function savedOwnExists() {
  try {
    const o = JSON.parse(localStorage.getItem(storeKey()) || 'null');
    return !!(o && o.PF && o.PF.mode == 'mine');
  } catch (e) {
    return false;
  }
}
/* Come back to a saved portfolio of your own; the sample is never restored, so research sessions start clean. */
function restoreOwn() {
  try {
    const raw = localStorage.getItem(storeKey());
    if (!raw) return;
    const o = JSON.parse(raw);
    if (o && o.PF && o.PF.mode == 'mine') applyState(o);
  } catch (e) {
    /* start from the sample */
  }
}

$('#a-out').onclick = () => { Vault.lock(); try { localStorage.removeItem('rq_session'); sessionStorage.removeItem('rq_view'); sessionStorage.removeItem('rq_mode'); } catch (e) {} location.reload(); };
$('#a-lock').onclick = () => { Vault.lock(); try { sessionStorage.removeItem('rq_view'); } catch (e) {} location.reload(); };

/* ---------- Your data stays here: backup, restore, delete, and a plain explanation ---------- */
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
$('#a-bak').onclick = async () => {
  closeMenu();
  if (!ownMode() || !Vault.unlocked()) return banner('A backup is for your own portfolio. Open your own portfolio first.', false);
  savePF();
  await Vault.flush();
  const t = Vault.exportText();
  if (!t) return banner('There is nothing saved to back up yet.', false);
  download('my-portfolio-backup.json', t);
  logEvent('Backup Downloaded', 'Menu');
  banner('<b>Backup saved.</b> The file is locked with your passcode. Keep it somewhere safe.', false);
};
$('#a-rst').onclick = () => {
  closeMenu();
  const m = openModal('Restore from a backup', `<p class="hint">Choose a backup file and type the passcode it was made with. This replaces what is saved on this device.</p>
    <label class="f">Backup file<input type="file" name="bf" accept=".json,application/json"></label>
    <label class="f">Its passcode<input type="password" name="bp" autocomplete="off"></label>
    <p class="err" role="alert" hidden></p><div class="mact"><button class="sb p" data-m="go" type="button">Restore</button></div>`, 'restore');
  m.querySelector('[data-m=go]').onclick = async () => {
    const f = m.querySelector('[name=bf]').files[0], pw = m.querySelector('[name=bp]').value;
    if (!f || !pw) return err(m, 'Choose the file and type its passcode.');
    let o = null;
    try { o = JSON.parse(await f.text()); } catch (e) {}
    if (!Vault.validBackup(o)) return err(m, 'That is not one of my backup files.');
    const r = await Vault.unlock(pw, o);
    if (!r.ok) return err(m, 'That passcode does not open this backup.');
    Vault.replaceWith(o);
    if (r.state && r.state.PF) applyState(r.state);
    closeModal(); undoS = null; pend = null; renderAll(); savePF();
    if (typeof refreshBenchmarks == 'function') refreshBenchmarks();
    banner('<b>Restored.</b> Your portfolio is back on this device.', false);
    logEvent('Backup Restored', 'Menu');
  };
};
$('#a-del').onclick = () => {
  closeMenu();
  const m = openModal('Delete all my data', `<p class="hint">This erases your portfolio, your passcode and everything saved by this product on this device. It cannot be undone. A backup file you saved earlier is not affected.</p>
    <div class="mact"><button class="sb" data-m="no" type="button">Keep it</button><button class="sb p" data-m="go" type="button">Delete everything</button></div>`, 'delete');
  m.querySelector('[data-m=no]').onclick = closeModal;
  m.querySelector('[data-m=go]').onclick = () => { logEvent('Data Deleted', 'Menu'); Vault.wipe(); location.reload(); };
};
$('#a-priv').onclick = () => {
  closeMenu();
  openModal('Where my data is stored', `<p><b>On this device only.</b> Your holdings, goals and transactions are saved in this browser, locked with your passcode. They are never uploaded.</p>
    <p><b>What is sent out:</b> anonymous counts, like which screens were opened. Never fund names, amounts or units. If you link a fund to compare it with its benchmark, its name or scheme code is sent to the public price service, and never your amounts.</p>
    <p><b>If you forget the passcode,</b> I cannot open the data. Keep a backup file (menu, Back up my data).</p>
    <p><b>Other phones and laptops</b> do not see this data. Restore a backup file there to carry it over.</p>
    <p><b>Clearing your browser data</b> also deletes it, so back up now and then.</p>`, 'priv');
};

/* ---------- Update today's value of one holding (for funds where the app shows only a value) ---------- */
function openValue(name) {
  const h = holdingsFromLedger().find((x) => x.name == name);
  if (!h) return;
  const m = openModal(
    'Today’s value of ' + h.name,
    `<p class="hint">Open your broker or fund app, and type the current value of this holding. I use it to work out your gain and XIRR.</p>
    <label class="f">Current value (₹)<input name="val" inputmode="numeric" placeholder="${Math.round(h.value)}" value=""></label>
    <p class="hint2">Now I have ${fmt(Math.round(h.value))}. You put in ${fmt(Math.round(h.invested))}.</p>
    <p class="err" role="alert" hidden></p>
    <div class="mact"><button class="sb p" data-m="go" type="button">Save value</button></div>`,
    'value',
  );
  m.querySelector('[data-m=go]').onclick = () => {
    const v = num(m.querySelector('[name=val]').value);
    if (!(v > 0)) return err(m, 'Enter the current value, like 52000.');
    const snap = JSON.stringify(captureState());
    LASTP[name] = v / h.qty;
    PF.vdate = { ...(PF.vdate || {}), [name]: isoDate(new Date()) };
    PF.vsrc = { ...(PF.vsrc || {}), [name]: 'you' };
    deriveFromLedger();
    undoS = snap; pend = null; closeModal(); renderAll();
    banner(`<b>${esc(name)}</b> is now valued at ${fmt(Math.round(v))}.`, false);
    logEvent('Value Updated', 'Fund detail');
  };
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-val]');
  if (b) { e.preventDefault(); openValue(b.dataset.val); }
});

/* ---------- Refresh today's prices ---------- */
async function doRefreshPrices() {
  if (!ownMode()) return banner('Prices can be refreshed for your own portfolio. The sample uses made-up funds.', false);
  banner('Fetching today\'s prices…', false);
  const snap = JSON.stringify(captureState());
  const r = await refreshPrices();
  undoS = snap; pend = null; renderAll(); savePF();
  if (typeof refreshBenchmarks == 'function') refreshBenchmarks();
  banner(r.updated ? `<b>Updated ${r.updated} fund${r.updated == 1 ? '' : 's'}</b> to the latest price${r.asOf ? ' (' + fdate(r.asOf) + ')' : ''}.${r.manual.length ? ` ${r.manual.length} need a value from you (shares and ETFs, or names I could not match): open each one and tap "Update today's value".` : ''}` : `I could not get prices${r.failed ? ' just now. If you opened this in a preview window, open it in your normal browser' : ''}. Open each fund and tap "Update today's value" instead.`, false);
  logEvent('Prices Refreshed', 'Funds', { m: { updated: r.updated, manual: r.manual.length, failed: r.failed } });
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-refresh]')) { e.preventDefault(); closeMenu(); doRefreshPrices(); } });
