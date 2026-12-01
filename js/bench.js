/*
 * Fund against benchmark, with the proof.
 * NAV history comes from AMFI data through mfapi.in. A fund is compared with an index fund of the same kind over the
 * same dates. A label only appears when every number behind it is on screen; with missing data there is no label.
 * The comparison maths is pure (no page, no network) so it can be tested in Node.
 */
const MFAPI = 'https://api.mfapi.in';
const BAND = 2; // points either side of the benchmark that still counts as "in line"
const BENCHES = {
  nifty50: { label: 'Nifty 50', fixed: { code: 100822, name: 'UTI Nifty 50 Index Fund (as listed by AMFI)' } },
  midcap: { label: 'Nifty Midcap 150', query: 'Nifty Midcap 150 Index Fund', must: /mid\s*cap\s*150/i },
  smallcap: { label: 'Nifty Smallcap 250', query: 'Nifty Smallcap 250 Index Fund', must: /small\s*cap\s*250/i },
  intl: { label: 'Nasdaq 100', query: 'Nasdaq 100 Fund of Fund', must: /nasdaq\s*100/i },
  gold: { label: 'Gold', query: 'Gold ETF', must: /gold/i },
};
/* Which benchmark suits a holding. Null where this version has none (debt, cash), so no label is shown. */
function benchKeyFor(h) {
  if (h.cls == 4 || h.cls == 1) return null;
  if (h.cls == 2) return 'gold';
  if (h.cls == 3 || /nasdaq|s&p|global|overseas|international|\bus\b/i.test(h.name)) return 'intl';
  if (/small\s*cap/i.test(h.name)) return 'smallcap';
  if (/mid\s*cap/i.test(h.name)) return 'midcap';
  return 'nifty50';
}

/* ---- pure maths ---- */
const parseNavDate = (s) => {
  const m = /^(\d\d)-(\d\d)-(\d{4})$/.exec(s);
  return m ? m[3] + '-' + m[2] + '-' + m[1] : null;
};
/* mfapi gives newest first as [{date:'dd-mm-yyyy', nav:'12.34'}]. Returns ascending [['YYYY-MM-DD', nav]]. */
function cleanNavs(data) {
  return (data || [])
    .map((r) => [parseNavDate(r.date), parseFloat(r.nav)])
    .filter((r) => r[0] && r[1] > 0)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
const dayMs = 864e5;
function navAt(navs, iso, maxGapDays) {
  const t = Date.parse(iso);
  let best = null;
  for (let i = navs.length - 1; i >= 0; i--) {
    if (Date.parse(navs[i][0]) <= t) {
      best = navs[i];
      break;
    }
  }
  return best && (t - Date.parse(best[0])) / dayMs <= (maxGapDays || 10) ? best : null;
}
const minusYears = (iso, y) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCFullYear(d.getUTCFullYear() - y);
  return d.toISOString().slice(0, 10);
};
function compareReturns(fund, bench) {
  if (!fund.length || !bench.length) return { periods: [], label: null, why: 'No price history was available.' };
  const end = fund[fund.length - 1][0] < bench[bench.length - 1][0] ? fund[fund.length - 1][0] : bench[bench.length - 1][0];
  const fEnd = navAt(fund, end, 7),
    bEnd = navAt(bench, end, 7),
    periods = [];
  [1, 3].forEach((y) => {
    const s = minusYears(end, y),
      fS = navAt(fund, s),
      bS = navAt(bench, s);
    if (!fEnd || !bEnd || !fS || !bS) return;
    const ann = (a, b) => (Math.pow(b / a, 1 / y) - 1) * 100;
    const fr = ann(fS[1], fEnd[1]),
      br = ann(bS[1], bEnd[1]);
    periods.push({ years: y, fund: { from: fS, to: fEnd, ret: fr }, bench: { from: bS, to: bEnd, ret: br }, gap: fr - br });
  });
  return { end, periods, ...labelFor(periods) };
}
function labelFor(periods) {
  if (!periods.some((p) => p.years == 1)) return { label: null, why: 'Less than a year of price history, so there is not enough data to compare.' };
  const gaps = periods.map((p) => p.gap),
    names = periods.map((p) => p.years + '-year').join(' and ');
  const only = periods.length == 1 ? ' (a 3-year comparison needs 3 years of history)' : '';
  if (gaps.every((g) => g > BAND)) return { label: 'Ahead', why: `Ahead of the benchmark by more than ${BAND} points on ${names}${only}.` };
  if (gaps.every((g) => g < -BAND)) return { label: 'Behind', why: `More than ${BAND} points behind the benchmark on ${names}${only}. Worth a look. It is not a reason to sell.` };
  if (gaps.every((g) => Math.abs(g) <= BAND)) return { label: 'In line', why: `Within ${BAND} points of the benchmark on ${names}${only}.` };
  return { label: 'Mixed', why: `The ${names} comparisons point different ways, so no single label fits. Keep watching.` };
}

/* ---- fetching, with a saved copy so the page still works offline ---- */
const NAVKEY = (code) => (typeof CONFIG != 'undefined' ? CONFIG.analytics.storagePrefix : 'rq_') + 'nav_' + code;
async function getJson(url) {
  const ctl = new AbortController(),
    t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}
async function loadNavs(code) {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(NAVKEY(code)) || 'null');
  } catch (e) {}
  if (saved && Date.now() - saved.at < 12 * 36e5) return { navs: saved.navs, name: saved.name, at: saved.at, cached: true };
  try {
    const j = await getJson(`${MFAPI}/mf/${code}`),
      navs = cleanNavs(j.data),
      cut = minusYears(navs[navs.length - 1][0], 4),
      keep = navs.filter((r) => r[0] >= cut),
      name = (j.meta && j.meta.scheme_name) || String(code),
      at = Date.now();
    try {
      localStorage.setItem(NAVKEY(code), JSON.stringify({ at, name, navs: keep }));
    } catch (e) {}
    return { navs: keep, name, at, cached: false };
  } catch (e) {
    if (saved) return { navs: saved.navs, name: saved.name, at: saved.at, cached: true, stale: true };
    throw e;
  }
}
async function searchFunds(q) {
  const j = await getJson(`${MFAPI}/mf/search?q=${encodeURIComponent(q)}`);
  return (Array.isArray(j) ? j : []).slice(0, 12).map((x) => ({ code: x.schemeCode, name: x.schemeName }));
}
async function resolveBench(key) {
  const b = BENCHES[key];
  if (b.fixed) return b.fixed;
  const list = await searchFunds(b.query),
    ok = list.filter((x) => b.must.test(x.name) && /growth/i.test(x.name) && !/idcw|dividend|payout/i.test(x.name));
  const pick = ok.find((x) => /direct/i.test(x.name)) || ok[0];
  if (!pick) throw new Error('no benchmark found');
  return pick;
}

/* ---- results kept for the session, so Home can use them ---- */
const BENCHRES = {};
async function benchFor(h) {
  const key = benchKeyFor(h),
    link = PF.codes && PF.codes[h.name];
  if (!key) return { status: 'none', why: 'This version compares equity, international and gold funds. Debt and cash show your own numbers only.' };
  if (!link) return { status: 'unlinked', key };
  try {
    const [f, bm] = await Promise.all([loadNavs(link.code), resolveBench(key).then(async (b) => ({ ...(await loadNavs(b.code)), code: b.code, listed: b.name }))]);
    const cmp = compareReturns(f.navs, bm.navs);
    return { status: 'ok', key, cmp, fund: { code: link.code, name: f.name, at: f.at, cached: f.cached, stale: f.stale }, bench: { code: bm.code, name: bm.name, at: bm.at, cached: bm.cached, stale: bm.stale } };
  } catch (e) {
    return { status: 'error', key, why: 'I could not reach the price data just now. No label is shown without the numbers behind it.' };
  }
}
async function refreshBenchmarks() {
  if (typeof ownMode == 'function' && !ownMode()) return;
  const hs = holdingsFromLedger().filter((h) => PF.codes && PF.codes[h.name]);
  for (const h of hs) {
    BENCHRES[h.name] = await benchFor(h);
  }
  if (hs.length && typeof renderAttention == 'function') renderAttention();
  if (hs.length && typeof renderHoldings == 'function') renderHoldings();
}
function benchAttention() {
  return Object.keys(BENCHRES)
    .filter((n) => BENCHRES[n].status == 'ok' && BENCHRES[n].cmp.label == 'Behind' && holdingsFromLedger().some((h) => h.name == n))
    .map((n) => ({ kind: 'fund', title: `${n} is behind its benchmark`, text: BENCHRES[n].cmp.why, go: 'fund', arg: n, label: 'See the proof' }));
}

/* ---- the section on a fund's page ---- */
let benchTok = 0;
function renderBench(h) {
  const el = $('#fbench');
  if (!el) return;
  const tok = ++benchTok;
  el.innerHTML = '<h3 style="margin:26px 0 6px;font-size:16px">Against its benchmark</h3><div id="bn"><p class="hint2">Checking…</p></div>';
  const box = $('#bn');
  if (!ownMode()) {
    const k = benchKeyFor(h);
    box.innerHTML = k
      ? `<div class="bres"><span class="chip2 off" style="font-size:14px">Behind</span><p>Example only. More than ${BAND} points behind ${BENCHES[k].label} in both 1 year and 3 years.</p></div>
        <p class="hint2">This is a sample fund with a made-up name, so these numbers are made up too. With your own holdings, I compare each real fund with <b>${BENCHES[k].label}</b> using public price data, and show the proof.</p>${legendHTML()}`
      : '<p class="hint2">Debt funds are not compared with a market index in this version. You see your own numbers only.</p>';
    return;
  }
  benchFor(h).then((r) => {
    if (tok != benchTok || !$('#bn')) return;
    BENCHRES[h.name] = r;
    if (typeof renderAttention == 'function') renderAttention();
    if (r.status == 'none') return (box.innerHTML = `<p class="hint2">${r.why}</p>`);
    if (r.status == 'unlinked') return linkUI(box, h);
    if (r.status == 'error') return (box.innerHTML = `<p class="hint2">${r.why}</p><button class="sb" type="button" id="bretry">Try again</button> <button class="sb" type="button" id="brelink">Link a different fund</button>`), ($('#bretry').onclick = () => renderBench(h)), ($('#brelink').onclick = () => linkUI(box, h));
    showResult(box, h, r);
  });
}
function linkUI(box, h) {
  const bk = benchKeyFor(h);
  box.innerHTML = `<p class="hint2">${bk ? 'I compare this fund with <b>' + BENCHES[bk].label + '</b>. ' : ''}To compare this with a benchmark I need its real price history. Find the exact fund (check Direct or Regular, and Growth).</p>
    <div class="agef"><input id="lq" style="width:min(380px,100%)" value="${esc(h.name)}" aria-label="Search for the fund"><button class="sb p" type="button" id="lgo">Search</button></div><div id="lres"></div>${legendHTML()}`;
  const run = async () => {
    const res = $('#lres');
    res.innerHTML = '<p class="hint2">Searching…</p>';
    try {
      const list = await searchFunds($('#lq').value);
      res.innerHTML = list.length
        ? list.map((x, i) => `<button class="sb" type="button" data-i="${i}" style="display:block;margin:6px 0;text-align:left">${esc(x.name)}</button>`).join('')
        : '<p class="hint2">No fund found. Try fewer words, like “parag parikh flexi”.</p>';
      res.querySelectorAll('[data-i]').forEach(
        (b) =>
          (b.onclick = () => {
            PF.codes = PF.codes || {};
            PF.codes[h.name] = { code: list[+b.dataset.i].code, name: list[+b.dataset.i].name };
            savePF();
            logEvent('Benchmark Linked', 'Fund detail');
            renderBench(h);
          }),
      );
    } catch (e) {
      res.innerHTML = `<p class="hint2">I could not reach the fund price service (${esc(String((e && e.message) || e))}). Check your connection and try again. If you opened this file inside a preview window, open it in your normal browser or on your Netlify link, because previews often block outside requests.</p>`;
    }
  };
  $('#lgo').onclick = run;
  $('#lq').addEventListener('keydown', (e) => e.key == 'Enter' && run());
}
function legendHTML() {
  return `<div class="legend3"><b>What the labels mean</b><div><span class="chip2 on">Ahead</span> more than ${BAND} points better than the benchmark, in every period</div><div><span class="chip2 on">In line</span> within ${BAND} points, in every period</div><div><span class="chip2 off">Behind</span> more than ${BAND} points worse, in every period</div><div><span class="chip2 off">Mixed</span> better in one period, worse in another</div></div>`;
}
const pt = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1);
function showResult(box, h, r) {
  const c = r.cmp,
    cls = { Ahead: 'on', 'In line': 'on', Behind: 'off', Mixed: 'off' }[c.label] || '';
  const when = (t) => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  box.innerHTML = c.label
    ? `<div class="bres"><span class="chip2 ${cls}" style="font-size:14px">${c.label}</span><p>${esc(c.why)}</p></div>
      <p class="hint2">Compared with <b>${esc(BENCHES[r.key].label)}</b>, using <b>${esc(r.bench.name)}</b>. Your fund: ${esc(r.fund.name)}. <button class="back" id="prf" type="button">Show the proof</button> <button class="back" id="brelink" type="button">Link a different fund</button></p><div id="proof" hidden></div>`
    : `<p class="hint2">${esc(c.why)}</p><button class="back" id="brelink" type="button">Link a different fund</button>`;
  $('#brelink').onclick = () => linkUI(box, h);
  const prf = $('#prf');
  if (!prf) return;
  const rows = c.periods
    .map(
      (p) =>
        `<tr><td>${p.years} year${p.years > 1 ? 's' : ''}${p.years > 1 ? ' (per year)' : ''}</td><td class="n">${p.fund.from[1].toFixed(2)} on ${fdate(p.fund.from[0])}<br>to ${p.fund.to[1].toFixed(2)} on ${fdate(p.fund.to[0])}</td><td class="n">${pt(p.fund.ret)}%</td><td class="n">${p.bench.from[1].toFixed(2)} on ${fdate(p.bench.from[0])}<br>to ${p.bench.to[1].toFixed(2)} on ${fdate(p.bench.to[0])}</td><td class="n">${pt(p.bench.ret)}%</td><td class="n"><b>${pt(p.gap)} points</b></td></tr>`,
    )
    .join('');
  prf.onclick = () => {
    const pr = $('#proof');
    pr.hidden = !pr.hidden;
    prf.textContent = pr.hidden ? 'Show the proof' : 'Hide the proof';
    if (!pr.hidden) logEvent('Proof Opened', 'Fund detail', { m: { label: c.label } });
  };
  $('#proof').innerHTML = `<div class="proof"><div style="overflow-x:auto"><table class="ttab"><thead><tr><th>Period</th><th class="n">Your fund’s NAV</th><th class="n">Return</th><th class="n">Benchmark NAV</th><th class="n">Return</th><th class="n">Gap</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="hint2"><b>Rule:</b> Ahead or Behind means the gap is more than ${BAND} points in every period (1 and 3 years). In line means within ${BAND} points in every period. Anything else is Mixed. With under a year of history there is no label.</p>
    <p class="hint2"><b>Why ${BAND} points:</b> the benchmark here is a regular-plan index fund, and fees differ between plans, so small gaps are not meaningful.</p>
    <p class="hint2"><b>Limits:</b> I use growth-option prices only, so dividends paid out are not counted. The benchmark is an index fund that stands in for the index. Past returns do not predict future returns.</p>
    <p class="hint2"><b>Source:</b> AMFI NAV data through <a href="https://www.mfapi.in" target="_blank" rel="noopener">mfapi.in</a>. Your fund: <a href="${MFAPI}/mf/${r.fund.code}" target="_blank" rel="noopener">scheme ${r.fund.code}</a>. Benchmark: <a href="${MFAPI}/mf/${r.bench.code}" target="_blank" rel="noopener">scheme ${r.bench.code}</a>. Fetched ${when(Math.min(r.fund.at, r.bench.at))}${r.fund.cached || r.bench.cached ? ' (saved copy)' : ''}${r.fund.stale || r.bench.stale ? ', and the live service could not be reached, so this may be out of date' : ''}.</p></div>`;
}

/* ---- today's prices for mutual funds, from the same public AMFI data ---- */
async function latestNav(code) {
  const j = await getJson(`${MFAPI}/mf/${code}/latest`), r = j && j.data && j.data[0];
  if (!r) throw new Error('no price');
  return { nav: parseFloat(r.nav), date: parseNavDate(r.date) };
}
const planless = (n) => normName(String(n).replace(/\b(plan|option)\b/gi, ''));
/* Link a fund to its AMFI scheme only when the name matches exactly once ignoring the words "plan" and "option". Otherwise leave it to the person. */
async function autoLink(h) {
  const list = await searchFunds(h.name),
    hit = list.filter((x) => planless(x.name) == planless(h.name));
  if (hit.length == 1) {
    PF.codes = PF.codes || {};
    PF.codes[h.name] = { code: hit[0].code, name: hit[0].name };
    return true;
  }
  return false;
}
async function refreshPrices() {
  const out = { updated: 0, manual: [], failed: 0, asOf: '' };
  let hs = holdingsFromLedger().filter((h) => h.cls != 4);
  for (const h of hs) {
    try {
      if (!(PF.codes && PF.codes[h.name]) && /fund|plan|growth|direct|scheme/i.test(h.name)) await autoLink(h);
      const link = PF.codes && PF.codes[h.name];
      if (!link) { out.manual.push(h.name); continue; }
      /* Only amounts were entered (no units), so a per-unit price means nothing here. Value must be entered by hand. */
      const buys = LEDGER.filter((x) => x.name == h.name && x.type != 'sell');
      if (buys.length && buys.every((x) => x.amt)) { out.manual.push(h.name); continue; }
      /* An ETF or share is not the same thing as the index fund it is compared with, so never price it from that fund. */
      if (/\b(etf|bees)\b/i.test(h.name) && !/\b(etf|bees)\b/i.test(link.name || '')) { out.manual.push(h.name); continue; }
      const p = await latestNav(link.code);
      if (!(p.nav > 0)) throw new Error('bad price');
      LASTP[h.name] = p.nav;
      PF.vdate = { ...(PF.vdate || {}), [h.name]: p.date || isoDate(new Date()) };
      PF.vsrc = { ...(PF.vsrc || {}), [h.name]: 'amfi' };
      if (p.date && p.date > out.asOf) out.asOf = p.date;
      out.updated++;
    } catch (e) { out.failed++; out.manual.push(h.name); }
  }
  deriveFromLedger();
  return out;
}
