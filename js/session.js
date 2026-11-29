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
    name: $('#nm').value.trim(),
    phone: $('#ph').value.trim(),
    segment: CONFIG.research.segments[+$('input[name=sg]:checked').value],
    segmentIndex: +$('input[name=sg]:checked').value + 1,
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
  logParticipant(P);
  logSessionStart(S);
  logEvent('Consent Accepted');
  logEvent('Participant Registered', ' ', { m: { segment: P.segmentIndex } });
  show(2);
  logEvent('Landing Viewed');
};
$('#go2').onclick = () => {
  logEvent('Portfolio Opened');
  show(3);
  dashT = Date.now();
  logEvent('Dashboard Loaded');
  setTimeout(() => {
    $$('.bar div').forEach((b) => (b.style.width = b.dataset.w + '%'));
    $('#line').classList.add('in');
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
};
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
