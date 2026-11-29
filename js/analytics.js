/*
 * Research analytics service. Every record the prototype collects goes through here,
 * and this is the only file that talks to the Google Apps Script endpoint.
 * Records are always kept in localStorage first (used by the #admin page), then
 * posted to the Google Sheet. Failures are swallowed: analytics must never break the UI.
 */
const readLocal = (collection) => {
  try {
    return JSON.parse(localStorage.getItem(CONFIG.analytics.storagePrefix + collection) || '[]');
  } catch (e) {
    return [];
  }
};

function writeLocal(collection, record, key) {
  try {
    let rows = readLocal(collection);
    if (key) rows = rows.filter((row) => row[key] !== record[key]);
    rows.push(record);
    localStorage.setItem(CONFIG.analytics.storagePrefix + collection, JSON.stringify(rows));
  } catch (e) {
    /* storage full or blocked */
  }
}

function sendToSheet(collection, record) {
  const url = CONFIG.analytics.endpoint;
  if (!url) return;
  try {
    fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ col: collection, data: record }),
      keepalive: true,
    }).catch(() => {});
  } catch (e) {
    /* offline or blocked */
  }
}

function store(collection, record, key) {
  writeLocal(collection, record, key);
  sendToSheet(collection, record);
}

const logParticipant = (participant) => store('participants', participant, 'participantId');
const logSessionStart = (session) => store('sessions', session, 'sessionId');
const logSessionUpdate = (session) => store('sessions', session, 'sessionId');
const logSessionEnd = (session) => store('sessions', session, 'sessionId');
const logFeedback = (feedback) => store('feedback', feedback, 'participantId');

function logEvent(eventType, section = '', extra = {}) {
  if (!S) return;
  try {
    store('events', {
      eventId: uid(),
      sessionId: S.sessionId,
      participantId: P.participantId,
      timestamp: Date.now(),
      eventType,
      section,
      originalBubble: extra.o || null,
      editedQuestion: extra.e || null,
      timeFromDashboardOpen: dashT ? Date.now() - dashT : null,
      metadata: extra.m || {},
      build: CONFIG.version,
    });
  } catch (e) {
    /* never block the UI on analytics */
  }
  if (eventType != 'Session Timeout' && eventType != 'Page Hidden') resetIdle();
}
