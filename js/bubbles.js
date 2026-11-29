/* Thought bubbles: contextual ones planted on hover, and the editable question bubbles. */
function plant(secName, key) {
  const w = $('.card[data-sec="' + secName + '"] .bubs');
  if (!w || w.querySelector('.ed')) return;
  const ex = [...w.children].find((x) => x.dataset.k == key);
  if (ex) {
    ex.classList.remove('nudge');
    void ex.offsetWidth;
    ex.classList.add('nudge');
    return;
  }
  w.querySelectorAll('.ctx').forEach((x) => x.remove());
  const b = document.createElement('div');
  b.className = 'bub ctx arrive';
  b.dataset.k = key;
  b.dataset.ctx = '1';
  b.tabIndex = 0;
  b.innerHTML = '💭 <span>' + ANS[key].q + '</span>';
  b.onclick = () => editBub(b);
  b.onkeydown = (e) => {
    if (e.target == b && e.key == 'Enter' && !b.classList.contains('ed')) editBub(b);
  };
  w.prepend(b);
  logEvent('Contextual Thought Shown', secName, { o: key, m: { via: 'hover' } });
}
$$('.bubs').forEach((w) =>
  w.dataset.b.split(',').forEach((k) => {
    const b = document.createElement('div');
    b.className = 'bub';
    b.dataset.k = k;
    b.tabIndex = 0;
    b.innerHTML = '💭 <span>' + ANS[k].q + '</span>';
    b.onclick = () => editBub(b);
    b.onkeydown = (e) => {
      if (e.target == b && e.key == 'Enter' && !b.classList.contains('ed')) editBub(b);
    };
    w.appendChild(b);
  }),
);
function editBub(b) {
  if (b.classList.contains('ed')) return;
  const k = b.dataset.k,
    sec = SEC[k];
  if (!firstBub) {
    firstBub = true;
    logEvent('First Bubble Click', sec, { o: k, m: { ms: Date.now() - dashT, ctx: !!b.dataset.ctx } });
  }
  logEvent('Bubble Clicked', sec, { o: k, m: b.dataset.ctx ? { ctx: true } : {} });
  logEvent('Section Interacted', sec);
  b.classList.remove('arrive', 'nudge');
  b.classList.add('ed');
  b.innerHTML = `<input value="${ANS[k].q.replace(/"/g, '&quot;')}" aria-label="Your question"><button aria-label="Ask">➤</button>`;
  const i = b.querySelector('input');
  i.focus();
  i.select();
  let edited = false;
  i.oninput = () => {
    if (!edited) {
      edited = true;
      logEvent('Bubble Edited', sec, { o: k, e: i.value });
    }
  };
  const send = () => {
    const q = i.value.trim();
    if (!q) return;
    const ch = q !== ANS[k].q;
    const g = ch ? gen(q, k) : null;
    logEvent('Question Submitted', sec, {
      o: k,
      e: q,
      m: { edited: ch, length: q.length, intent: g ? g.intent : null },
    });
    askedN++;
    if (ch) typedN++;
    updateGate();
    b.classList.remove('ed');
    b.innerHTML = '💭 <span>' + ANS[k].q + '</span>';
    b.classList.add('pop');
    setTimeout(() => openAns(k, ch ? q : null, sec, 0, g), 280);
  };
  i.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key == 'Enter') send();
    if (e.key == 'Escape') {
      b.classList.remove('ed');
      b.innerHTML = '💭 <span>' + ANS[k].q + '</span>';
    }
  };
  b.querySelector('button').onclick = (e) => {
    e.stopPropagation();
    send();
  };
}
