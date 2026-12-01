/* Docked feedback panel with autosave. */
let askedN = 0,
  typedN = 0,
  rate = 0,
  trust = 0,
  svStarted = false,
  svWas = false,
  svOpen = innerWidth >= 1100,
  svT;
const USES = [
  'Before making an investment',
  'While reviewing my portfolio',
  'Before withdrawing money',
  'While planning a financial goal',
  'After hearing market news',
  'I wouldn’t use it',
];
const L4 = ['Definitely wouldn’t', 'Probably wouldn’t', 'Not sure', 'Probably would', 'Definitely would'];
const sc = (id, q, L) =>
  `<label class="f">${q}</label><div class="sc2" id="${id}">${L.map((x, i) => `<button type="button" data-v="${i + 1}"><b>${i + 1}</b>${x}</button>`).join('')}</div>`;
const stars = (id, q) =>
  `<label class="f">${q}</label><div class="stars" id="${id}" role="radiogroup">${[1, 2, 3, 4, 5].map((i) => `<button type="button" data-v="${i}" aria-label="${i} of 5">★</button>`).join('')}</div><div class="sub" style="display:flex;justify-content:space-between;font-size:11px"><span>Didn’t trust</span><span>Fully trusted</span></div>`;
const tx = (id, q, h) =>
  `<label class="f">${q}${h ? `<span class="sub" style="display:block;font-weight:400">${h}</span>` : ''}<textarea id="${id}"></textarea></label>`;
$('#svp').innerHTML =
  `<div class="rail"><i></i><span>Share your feedback</span></div><div class="in"><div class="hd"><div><h2>Your thoughts</h2><p>Answer as you go. The workspace stays fully visible.</p></div><button id="svx" aria-label="Collapse feedback">‹</button></div>
<div class="body"><label class="f">About you: which statement best describes you today?</label><div class="chks" id="sgq">${CONFIG.research.segments.map((t, i) => `<label><input type="radio" name="sgq" value="${i}">${t}</label>`).join('')}</div>
<label class="f">1. When would you use something like this?</label><div class="chks" id="uses">${USES.map((u, i) => `<label><input type="checkbox" value="${u}">${u}</label>`).join('')}<label><input type="checkbox" value="Other" id="uo">Other</label><input type="text" id="uot" placeholder="Other…" style="display:none"></div>
${stars('st', '2. How much did you trust the answers?')}${tx('f2', 'What made you trust or doubt them?')}${tx('f3', '3. What question did you still want answered?')}${tx('f4', '4. What would this need before you’d use it with your own portfolio?')}${sc('sc4', '5. If this worked with your own portfolio, how likely are you to use it before making an investment?', L4)}${tx('f5', 'Why?')}</div>
<div class="ft"><div class="pg" id="pg"></div><button class="btn" id="sub" disabled>Submit feedback</button></div></div>`;
function updateGate() {}
const useList = () => $$('#uses input[type=checkbox]:checked').map((c) => c.value);
function layout() {
  $('#svp').classList.toggle('col', !svOpen);
  $('#dash').classList.toggle('svo', svOpen);
  $('#dash').classList.toggle('svc', !svOpen);
}
const phone = () => innerWidth <= 720;
function setSv(o, why) {
  svOpen = o;
  svWas = false;
  layout();
  logEvent(o ? 'Feedback Panel Opened' : 'Feedback Panel Collapsed', '', { m: { via: why } });
}
function prog() {
  const n =
    (useList().length ? 1 : 0) +
    ($('input[name=sgq]:checked') ? 1 : 0) +
    (trust ? 1 : 0) +
    ['f2', 'f3', 'f4', 'f5'].filter((k) => $('#' + k).value.trim()).length +
    (rate ? 1 : 0);
  $('#pg').textContent = n + ' of 8 answered' + (rate ? '' : ' · question 5 is required');
  $('#sub').disabled = !rate;
}
function draft(final) {
  const u = useList(),
    d = {
      participantId: P.participantId,
      segment: ($('input[name=sgq]:checked') ? CONFIG.research.segments[+$('input[name=sgq]:checked').value] : null),
      segmentIndex: ($('input[name=sgq]:checked') ? +$('input[name=sgq]:checked').value + 1 : null),
      useCases: u.join('; '),
      useCaseOther: u.includes('Other') ? $('#uot').value : '',
      trust: trust || null,
      trustWhy: $('#f2').value,
      wantedAnswer: $('#f3').value,
      needsBeforeUse: $('#f4').value,
      rating: rate || null,
      reason: $('#f5').value,
      questionsAsked: askedN,
      typedQuestions: typedN,
      build: CONFIG.version,
      updatedAt: Date.now(),
    };
  if (final) {
    d.submittedAt = Date.now();
    d.final = true;
  }
  logFeedback(d);
}
function touch() {
  if (!svStarted) {
    svStarted = true;
    logEvent('Feedback Started');
  }
  clearTimeout(svT);
  svT = setTimeout(() => draft(false), 800);
  prog();
}
['f2', 'f3', 'f4', 'f5', 'uot'].forEach((k) => $('#' + k).addEventListener('input', touch));
$$('#sgq input').forEach((r) => (r.onchange = touch));
$$('#uses input[type=checkbox]').forEach(
  (c) =>
    (c.onchange = () => {
      $('#uot').style.display = $('#uo').checked ? '' : 'none';
      touch();
    }),
);
const bind = (id, cb) =>
  $$('#' + id + ' button').forEach(
    (b) =>
      (b.onclick = () => {
        cb(+b.dataset.v);
        $$('#' + id + ' button').forEach((x) => x.classList.toggle('on', x == b));
        touch();
      }),
  );
bind('sc4', (v) => (rate = v));
bind('st', (v) => {
  trust = v;
  $$('#st button').forEach((x) => x.classList.toggle('lit', +x.dataset.v <= v));
});
$('#svx').onclick = (e) => {
  e.stopPropagation();
  setSv(false, 'button');
};
$('#svp').addEventListener('click', () => {
  if (!svOpen && !phone()) setSv(true, 'rail');
});
$('#fin').onclick = () => {
  if (typeof closeMenu == 'function') closeMenu();
  if (!svOpen) setSv(true, 'topbar');
  else {
    $('#svp .body').scrollTo({ top: 0, behavior: 'smooth' });
  }
};
$('#sub').onclick = () => {
  if (!rate) return;
  logEvent('Finish Clicked');
  draft(true);
  logEvent('Feedback Submitted', ' ', {
    m: { rating: rate, trust: trust || null, questionsAsked: askedN },
  });
  endSession(true);
  show(4);
};
prog();
layout();
