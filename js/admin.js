/* Researcher view (open the site with #admin): metrics, per-participant answers, exports. */
// ---- Researcher metrics: open this page with #admin
function admin() {
  show(5);
  const E = readLocal('events'),
    Ss = readLocal('sessions'),
    Pt = readLocal('participants'),
    F = readLocal('feedback');
  const by = (t) => E.filter((e) => e.eventType == t),
    cnt = (a) => a.reduce((m, x) => ((m[x] = (m[x] || 0) + 1), m), {}),
    top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0],
    avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const f = (ms) => (ms ? (ms / 1000).toFixed(1) + 's' : '–'),
    sub = by('Question Submitted'),
    bc = by('Bubble Clicked');
  const firsts = by('First Bubble Click').map((e) => e.metadata.ms),
    subS = new Set(sub.map((e) => e.sessionId)),
    edS = new Set(sub.filter((e) => e.metadata.edited).map((e) => e.sessionId));
  const t = (x) => (x ? x[0] + ' (' + x[1] + ')' : '–'),
    drops = cnt(Ss.filter((s) => !s.completed).map((s) => s.lastScreen || 's1'));
  const M = [
    ['Participants', Pt.length],
    [
      'Completion rate',
      Ss.length ? Math.round((100 * Ss.filter((s) => s.completed).length) / Ss.length) + '%' : '–',
    ],
    ['Avg session duration', f(avg(Ss.filter((s) => s.duration).map((s) => s.duration)))],
    ['Drop-off screen', t(top(drops))],
    ['Dashboard load → first bubble click', f(avg(firsts))],
    ['Bubbles clicked', bc.length],
    ['Bubbles edited', by('Bubble Edited').length],
    ['Typed questions we couldn’t answer', by('Custom Question Unanswered').length],
    ['% who edit before submitting', subS.size ? Math.round((100 * edS.size) / subS.size) + '%' : '–'],
    ['Avg question length', Math.round(avg(sub.map((e) => (e.editedQuestion || '').length))) + ' chars'],
    ['Most edited bubble', t(top(cnt(by('Bubble Edited').map((e) => e.originalBubble))))],
    ['Most clicked section', t(top(cnt(bc.map((e) => e.section))))],
    [
      'Most clicked related question',
      t(top(cnt(by('Related Question Clicked').map((e) => e.metadata.label)))),
    ],
    ['Avg time reading answers', f(avg(by('Answer Read').map((e) => e.metadata.ms)))],
    ['Avg likelihood to use (1–5)', avg(F.filter((x) => x.rating).map((x) => x.rating)).toFixed(1)],
    ['Avg trust in answers (1–5)', F.filter((x) => x.trust).length ? avg(F.filter((x) => x.trust).map((x) => x.trust)).toFixed(1) : '–'],
    [
      'Most common use case',
      t(top(cnt(F.flatMap((x) => (x.useCases ? String(x.useCases).split('; ') : []))))),
    ],
  ];
  $('#adm').innerHTML =
    '<h1>Research metrics</h1><p>Computed from locally stored events in this browser. With Firebase configured, the same data is written to Firestore.</p><div class="g">' +
    M.map((m) => `<div class="card"><small class="sub">${m[0]}</small><b>${m[1]}</b></div>`).join('') +
    '</div>';
}
const csv = (rows, cols) =>
  [cols.join(',')]
    .concat(
      rows.map((r) =>
        cols
          .map((c) => {
            let v = r[c];
            if (v && typeof v == 'object') v = JSON.stringify(v);
            v = v == null ? '' : String(v);
            return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
          })
          .join(','),
      ),
    )
    .join('\n');
async function dl(name, text) {
  try {
    const d = await window.claude.use('downloads');
    if (!d) {
      alert('Downloads are not available in this view. Use Copy all instead.');
      return;
    }
    await d.save({ filename: name, data: text });
  } catch (e) {
    if (!e || e.code != 'declined') alert('Download did not complete. Use Copy all instead.');
  }
}
function adminExtra() {
  const Pt = readLocal('participants'),
    Ss = readLocal('sessions'),
    F = readLocal('feedback'),
    E = readLocal('events');
  const all = () => JSON.stringify({ participants: Pt, sessions: Ss, events: E, feedback: F }, null, 2);
  const rows = Pt.map((p) => {
    const s = Ss.find((x) => x.participantId == p.participantId) || {},
      fb = F.find((x) => x.participantId == p.participantId),
      n = E.filter((e) => e.participantId == p.participantId && e.eventType == 'Bubble Clicked').length;
    return `<details class="card" style="margin-top:12px"><summary style="cursor:pointer;font-weight:600">${esc(p.name)} <span class="sub">· segment ${p.segmentIndex} · ${s.completed ? 'completed' : 'not completed'} · ${n} bubbles clicked${fb ? ` · would use: ${fb.rating}/5${fb.trust ? ' · trust: ' + fb.trust + '/5' : ''}` : ''}</span></summary>
  <p class="sub" style="margin-top:10px">${esc(p.phone)}</p><p class="sub">${esc(p.segment)}</p>
  ${
    fb
      ? [
          ['Would use it', fb.useCases + (fb.useCaseOther ? ' (' + fb.useCaseOther + ')' : '')],
          ['Why trust / doubt', fb.trustWhy],
          ['Question still wanted answered', fb.wantedAnswer],
          ['Needed before using with own portfolio', fb.needsBeforeUse],
          ['Why (likelihood)', fb.reason],
        ]
          .map(
            (q) =>
              `<div class="why"><div style="display:block"><span>${q[0]}</span><b style="display:block;text-align:left;font-weight:500;margin-top:4px">${esc(q[1]) || '–'}</b></div></div>`,
          )
          .join('')
      : '<p class="sub">No feedback submitted.</p>'
  }</details>`;
  }).join('');
  $('#adm').insertAdjacentHTML(
    'beforeend',
    `<h2 style="margin-top:44px;font-size:22px">Export</h2><p>Everything stored in this browser.</p>
 <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn ghost" id="x1">Download all (JSON)</button><button class="btn ghost" id="x2">Download events (CSV)</button><button class="btn ghost" id="x3">Download feedback (CSV)</button><button class="btn ghost" id="x4">Copy all (JSON)</button></div>
 <h2 style="margin-top:44px;font-size:22px">Participants and answers</h2>${rows || '<p>No participants recorded in this browser yet.</p>'}`,
  );
  $('#x1').onclick = () => dl('research-data.json', all(), 'application/json');
  $('#x2').onclick = () =>
    dl(
      'events.csv',
      csv(E, [
        'eventId',
        'sessionId',
        'participantId',
        'timestamp',
        'eventType',
        'section',
        'originalBubble',
        'editedQuestion',
        'timeFromDashboardOpen',
        'metadata',
      ]),
      'text/csv',
    );
  $('#x3').onclick = () =>
    dl(
      'feedback.csv',
      csv(F, [
        'participantId',
        'rating',
        'useCases',
        'useCaseOther',
        'trust',
        'trustWhy',
        'wantedAnswer',
        'needsBeforeUse',
        'reason',
        'questionsAsked',
        'typedQuestions',
        'submittedAt',
      ]),
      'text/csv',
    );
  $('#x4').onclick = () => {
    const b = $('#x4');
    try {
      navigator.clipboard.writeText(all()).then(
        () => (b.textContent = 'Copied'),
        () => (b.textContent = 'Copy blocked, use download'),
      );
    } catch (e) {
      b.textContent = 'Copy blocked, use download';
    }
  };
}
const admin0 = admin;
admin = function () {
  admin0();
  adminExtra();
};
addEventListener('hashchange', () => {
  if (location.hash == '#admin') admin();
});
