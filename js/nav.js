/* Pages inside the workspace: Home, Investments, Goals, and a fund's own page. One place for what each page shows. */
const RQ_VIEW = (() => { try { return JSON.parse(sessionStorage.getItem('rq_view')); } catch (e) { return null; } })();
let curView = 'home',
  curFund = null;
const VIEWS = { home: 'home', inv: 'inv', goals: 'goals', review: 'review', fund: 'fund' };
function showView(v, arg) {
  if (!VIEWS[v]) v = 'home';
  curView = v;
  try { sessionStorage.setItem('rq_view', JSON.stringify([v, v == 'fund' ? curFund : null])); } catch (e) {}
  if (v == 'fund') curFund = arg || curFund;
  const g = $('#grid');
  g.dataset.v = v;
  $$('#tabs button').forEach((b) => {
    const on = b.dataset.v == (v == 'fund' ? 'inv' : v);
    b.classList.toggle('on', on);
    on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  });
  $$('.card[data-view]').forEach((c) => (c.hidden = !c.dataset.view.split(' ').includes(v)));
  if (v == 'fund' && typeof renderFund == 'function') renderFund();
  window.scrollTo({ top: 0 });
  logEvent('Page Viewed', v, v == 'fund' && !ownMode() ? { m: { fund: curFund } } : {});
}
$$('#tabs button').forEach((b) => (b.onclick = () => showView(b.dataset.v)));
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]');
  if (b) {
    e.preventDefault();
    showView(b.dataset.go, b.dataset.arg);
  }
});
showView('home');

/* The menu behind the three dots */
const menuEl = $('#menu'),
  menuBtn = $('#menub');
const closeMenu = () => {
  menuEl.hidden = true;
  menuBtn.setAttribute('aria-expanded', 'false');
};
menuBtn.onclick = (e) => {
  e.stopPropagation();
  menuEl.hidden = !menuEl.hidden;
  menuBtn.setAttribute('aria-expanded', String(!menuEl.hidden));
};
document.addEventListener('click', (e) => {
  if (!menuEl.hidden && !menuEl.contains(e.target)) closeMenu();
});
menuEl.addEventListener('click', closeMenu);
document.addEventListener('keydown', (e) => e.key == 'Escape' && closeMenu());


/* Phone keyboard: lift the ask bar above it so you can see what you type. */
(function () {
  const vv = window.visualViewport, cb = () => $('#cbi');
  function fit() {
    const kb = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0,
      typing = document.activeElement === cb();
    document.body.classList.toggle('kb', typing && (kb > 80 || (vv && innerHeight - vv.height > 80)));
    document.documentElement.style.setProperty('--kb', kb + 'px');
  }
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  document.addEventListener('focusin', (e) => { if (e.target.id == 'cbi') { setTimeout(fit, 120); setTimeout(fit, 400); } });
  document.addEventListener('focusout', () => setTimeout(fit, 120));
})();

/* Phone Back button closes whatever is open (answer panel, pop-up, feedback sheet, menu) instead of leaving the page. */
(function () {
  const open = () => ($('.mback') ? 'modal' : $('#drawer.on') ? 'drawer' : (innerWidth <= 720 && typeof svOpen != 'undefined' && svOpen) ? 'fb' : !$('#menu').hidden ? 'menu' : '');
  let depth = 0, quiet = false;
  setInterval(() => {
    const o = open();
    if (o && depth == 0) { history.pushState({ rq: 1 }, ''); depth = 1; }
    else if (!o && depth == 1 && !quiet) { depth = 0; quiet = true; history.back(); setTimeout(() => (quiet = false), 300); }
  }, 250);
  window.addEventListener('popstate', () => {
    if (quiet) return;
    const o = open();
    if (!o) { depth = 0; return; }
    depth = 0;
    if (o == 'modal') closeModal();
    else if (o == 'drawer') closeDrawer();
    else if (o == 'menu') closeMenu();
    else if (typeof setSv == 'function') setSv(false, 'button');
  });
})();
