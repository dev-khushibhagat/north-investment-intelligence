// Google Apps Script: receives research data and writes it into the spreadsheet this script is attached to.
// One tab per collection (participants, sessions, events, feedback). Sessions/participants/feedback update in place.
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const m = JSON.parse(e.postData.contents), col = m.col, d = m.data;
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(col) || ss.insertSheet(col);
    const KEY = { participants: 'participantId', sessions: 'sessionId', feedback: 'participantId' }[col];
    let head = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0] : [];
    Object.keys(d).forEach(k => { if (head.indexOf(k) < 0) head.push(k); });
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    const row = head.map(h => { const v = d[h]; return v && typeof v === 'object' ? JSON.stringify(v) : (v == null ? '' : v); });
    let r = -1;
    if (KEY && sh.getLastRow() > 1) {
      const ids = sh.getRange(2, head.indexOf(KEY) + 1, sh.getLastRow() - 1, 1).getValues().flat();
      const i = ids.indexOf(d[KEY]);
      if (i >= 0) r = i + 2;
    }
    if (r > 0) {
      const old = sh.getRange(r, 1, 1, head.length).getValues()[0];
      sh.getRange(r, 1, 1, head.length).setValues([row.map((v, i) => v === '' ? old[i] : v)]);
    } else {
      sh.appendRow(row);
    }
  } finally {
    lock.releaseLock();
  }
  return ContentService.createTextOutput('ok');
}
