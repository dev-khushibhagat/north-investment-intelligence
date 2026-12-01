/* Participant and session state: start, idle timeout, screen changes, end. */
let P = null,
  S = null,
  dashT = 0,
  firstBub = false,
  firstInt = false,
  drawerT = 0,
  idle,
  ended = false;
function resetIdle() {
  clearTimeout(idle);
  idle = setTimeout(() => {
    logEvent('Session Timeout');
    endSession(false);
  }, CONFIG.research.idleTimeoutMs);
}
function endSession(done) {
  if (!S || (ended && !done)) return;
  ended = true;
  S.endedAt = Date.now();
  S.duration = S.endedAt - S.startedAt;
  S.completed = done;
  logSessionEnd(S);
}
function show(n) {
  $$('.screen').forEach((s) => s.classList.remove('on'));
  $('#s' + n).classList.add('on');
  window.scrollTo(0, 0);
  S && ((S.lastScreen = 's' + n), logSessionUpdate(S));
  logEvent('Screen Viewed', 's' + n);
}
$('#go1').onclick = () => {
  const pid = uid();
  P = {
    participantId: pid,
    name: '',
    phone: '',
    segment: null,
    segmentIndex: null,
    createdAt: Date.now(),
  };
  S = {
    sessionId: uid(),
    participantId: pid,
    startedAt: Date.now(),
    endedAt: null,
    duration: null,
    completed: false,
    build: CONFIG.version,
  };
  try { localStorage.setItem('rq_session', JSON.stringify({ P, S, stage: 2 })); } catch (e) {}
  logParticipant(P);
  logSessionStart(S);
  logEvent('Consent Accepted');
  logEvent('Participant Registered', ' ');
  show(2);
  logEvent('Landing Viewed');
};
function saveStage(stage) {
  try { const o = JSON.parse(localStorage.getItem('rq_session') || 'null'); if (o) localStorage.setItem('rq_session', JSON.stringify({ ...o, stage })); } catch (e) {}
}
$('#go2').onclick = () => {
  if ((($('input[name=pm]:checked') || {}).value) != 'mine') return enterWorkspace('sample', false);
  passcodeGate();
};
const pcErr = (t) => { const e = $('#pce'); e.textContent = t; e.hidden = !t; };
async function enterWithVaultResult(r) {
  if (!r.ok) return pcErr(r.error);
  if (r.state && r.state.PF && r.state.PF.mode == 'mine') {
    applyState(r.state);
    enterWorkspace('applied', false);
  } else enterWorkspace('mine', false);
}
async function passcodeGate() {
  pcErr('');
  if (!Vault.ok()) return pcErr('This browser cannot lock your data, so only the sample is available here.');
  const p1 = $('#pc1').value;
  if (Vault.exists()) return enterWithVaultResult(await Vault.unlock(p1));
  if (p1.length < 4) return pcErr('Use at least 4 characters.');
  if (p1 !== $('#pc2').value) return pcErr('The two passcodes do not match.');
  logEvent('Passcode Created', 's2');
  return enterWithVaultResult(await Vault.create(p1));
}
function enterWorkspace(pmv, resumed) {
  saveStage(3);
  logEvent(resumed ? 'Session Resumed' : 'Portfolio Opened');
  show(3);
  dashT = Date.now();
  logEvent('Dashboard Loaded');
  const pm = pmv ? { value: pmv } : null;
  try { sessionStorage.setItem('rq_mode', pmv == 'sample' ? 'sample' : 'mine'); } catch (e) {}
  if (pmv == 'applied') {
    /* your own portfolio is already open */
  } else if (ownMode()) applyState(clone(SAMPLE));
  renderAll();
  if (pm && pm.value == 'mine' && !ownMode() && typeof openImport == 'function') {
    logEvent('Mode Chosen', 's2', { m: { mode: 'mine' } });
    setTimeout(openImport, 400);
  } else logEvent('Mode Chosen', 's2', { m: { mode: ownMode() ? 'mine-saved' : 'sample' } });
  setTimeout(() => {
    $$('.bar div').forEach((b) => (b.style.width = b.dataset.w + '%'));
    if ($('#line')) $('#line').classList.add('in');
  }, 200);
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting && !e.target._s) {
          e.target._s = 1;
          logEvent('Section Scrolled Into View', e.target.dataset.sec);
        }
      }),
    { threshold: 0.5 },
  );
  $$('.card').forEach((c) => io.observe(c));
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (drawerT) {
      drawerAcc += Date.now() - drawerT;
      drawerT = 0;
    }
    logEvent('Page Hidden');
  } else {
    if ($('#drawer').classList.contains('on') && !drawerT) drawerT = Date.now();
    logEvent('Page Returned');
  }
});
addEventListener('pagehide', () => {
  if (S && !ended) {
    logEvent('Browser Closed');
    endSession(false);
  }
});
