/* Entry point. */
/* The passcode box: create a passcode the first time, enter it afterwards. */
function setupPasscodeUI() {
  const ex = Vault.exists();
  $('#minetitle').textContent = ex ? 'Unlock my portfolio' : 'My own portfolio';
  $('#pcl').firstChild.textContent = ex ? 'Enter your passcode' : 'Choose a passcode';
  $('#pc2l').hidden = ex;
  $('#pcx').hidden = !ex;
  $('#pcr').hidden = false;
  $('#pch').textContent = ex ? 'Your portfolio is saved, locked, on this device.' : 'Use 4 or more characters. I cannot reset it. If you forget it, the data on this device cannot be opened, so keep a backup file.';
  const show = () => { $('#pcb').hidden = ($('input[name=pm]:checked') || {}).value != 'mine'; if (!$('#pcb').hidden) $('#pc1').focus(); };
  $$('input[name=pm]').forEach((r) => r.addEventListener('change', show));
  $('#pc1').addEventListener('keydown', (e) => e.key == 'Enter' && ex && $('#go2').click());
  $('#pc2').addEventListener('keydown', (e) => e.key == 'Enter' && $('#go2').click());
  $('#pcx').onclick = () => {
    if ($('#pcx').dataset.sure != '1') { $('#pcx').dataset.sure = '1'; $('#pcx').textContent = 'Tap again to erase everything on this device'; return; }
    Vault.wipe();
    location.reload();
  };
  $('#pcr').onclick = () => $('#pcf').click();
  $('#pcf').onchange = () => {
    const f = $('#pcf').files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => {
      let o = null;
      try { o = JSON.parse(String(rd.result)); } catch (e) {}
      if (!Vault.validBackup(o)) return pcErr('That is not one of my backup files.');
      if (!$('#pc1').value) return pcErr('Type the passcode that the backup was made with, then choose the file again.');
      const r = await Vault.unlock($('#pc1').value, o);
      if (!r.ok) return pcErr('That passcode does not open this backup.');
      Vault.replaceWith(o);
      logEvent('Backup Restored', 's2');
      enterWithVaultResult(r);
    };
    rd.readAsText(f);
  };
  show();
}
setupPasscodeUI();
renderAll();
if (typeof refreshBenchmarks == 'function') refreshBenchmarks();
if (location.hash == '#admin') admin();
else {
  let ses = null;
  try { ses = JSON.parse(localStorage.getItem('rq_session') || 'null'); } catch (e) {}
  if (ses && ses.P && ses.S) {
    P = ses.P;
    S = { ...ses.S, build: CONFIG.version };
    if (ses.stage == 3) resumeWorkspace();
    else show(2);
  } else show(1);
}
async function resumeWorkspace() {
  let mode = 'sample';
  try { mode = sessionStorage.getItem('rq_mode') || 'sample'; } catch (e) {}
  if (mode == 'mine') {
    const r = Vault.ok() ? await Vault.resume() : { ok: false };
    if (!r.ok) {
      /* a new tab or a locked session: ask for the passcode again */
      $('input[name=pm][value=mine]').checked = true;
      $('input[name=pm][value=mine]').dispatchEvent(new Event('change'));
      return show(2);
    }
    if (r.state && r.state.PF && r.state.PF.mode == 'mine') applyState(r.state);
    enterWorkspace('applied', true);
  } else enterWorkspace('sample', true);
  const [v, a] = RQ_VIEW || ['home', null];
  if (v == 'fund' && !(a && findH(a))) showView('inv');
  else showView(v, a || undefined);
}
