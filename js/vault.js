/*
 * The passcode vault. A person's own portfolio is encrypted in this browser with a key made from their passcode
 * (PBKDF2 -> AES-GCM, both built into the browser) and kept only in this browser's storage. Nothing is uploaded.
 * The passcode itself is never stored. A forgotten passcode cannot be recovered, by design.
 */
const Vault = (() => {
  const enc = new TextEncoder(),
    dec = new TextDecoder(),
    ITER = 200000,
    vkey = () => CONFIG.analytics.storagePrefix + 'vault',
    SK = 'rq_k';
  const b64 = (buf) => { let s = ''; new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b))); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const ok = () => !!(window.crypto && crypto.subtle);
  let key = null,
    chain = Promise.resolve();
  const read = () => { try { return JSON.parse(localStorage.getItem(vkey()) || 'null'); } catch (e) { return null; } };
  const write = (o) => localStorage.setItem(vkey(), JSON.stringify(o));
  async function derive(pass, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  }
  async function seal(k, text) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(text))) };
  }
  async function open(k, box) {
    return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, k, unb64(box.ct)));
  }
  const cacheKey = async (k) => { try { sessionStorage.setItem(SK, b64(await crypto.subtle.exportKey('raw', k))); } catch (e) {} };
  return {
    ok,
    exists: () => !!read(),
    hasData: () => { const v = read(); return !!(v && v.data); },
    unlocked: () => !!key,
    /* Make a new vault. If an older unlocked copy of this browser's portfolio exists, it is moved in and removed. */
    async create(pass) {
      const salt = crypto.getRandomValues(new Uint8Array(16)),
        k = await derive(pass, salt),
        v = { v: 1, iter: ITER, salt: b64(salt), check: await seal(k, 'ok'), data: null };
      let legacy = null;
      try { legacy = localStorage.getItem(CONFIG.analytics.storagePrefix + 'portfolio'); } catch (e) {}
      if (legacy) { v.data = await seal(k, legacy); try { localStorage.removeItem(CONFIG.analytics.storagePrefix + 'portfolio'); } catch (e) {} }
      write(v);
      key = k;
      await cacheKey(k);
      return { ok: true, state: legacy ? JSON.parse(legacy) : null };
    },
    async unlock(pass, vault) {
      const v = vault || read();
      if (!v) return { ok: false, error: 'There is nothing saved on this device yet.' };
      try {
        const k = await derive(pass, unb64(v.salt));
        if ((await open(k, v.check)) != 'ok') throw 0;
        const state = v.data ? JSON.parse(await open(k, v.data)) : null;
        key = k;
        await cacheKey(k);
        return { ok: true, state };
      } catch (e) {
        return { ok: false, error: 'That passcode did not open it. Check it and try again.' };
      }
    },
    /* After a refresh in the same tab, the key kept for this tab opens the vault again without asking. */
    async resume() {
      const raw = (() => { try { return sessionStorage.getItem(SK); } catch (e) { return null; } })(),
        v = read();
      if (!raw || !v) return { ok: false };
      try {
        const k = await crypto.subtle.importKey('raw', unb64(raw), 'AES-GCM', true, ['encrypt', 'decrypt']);
        if ((await open(k, v.check)) != 'ok') throw 0;
        key = k;
        return { ok: true, state: v.data ? JSON.parse(await open(k, v.data)) : null };
      } catch (e) { return { ok: false }; }
    },
    /* Saves are queued so they land in order. */
    save(state) {
      if (!key) return Promise.resolve(false);
      const k = key, text = JSON.stringify(state);
      chain = chain.then(async () => { const v = read(); if (!v) return; v.data = await seal(k, text); write(v); }).catch(() => {});
      return chain;
    },
    flush: () => chain,
    lock() { key = null; try { sessionStorage.removeItem(SK); } catch (e) {} },
    exportText() { const v = read(); return v ? JSON.stringify(v) : null; },
    validBackup(o) { return !!(o && o.v == 1 && o.salt && o.check && o.check.iv && o.check.ct); },
    replaceWith(v, k) { write(v); },
    wipe() {
      key = null;
      try {
        localStorage.removeItem(vkey());
        localStorage.removeItem(CONFIG.analytics.storagePrefix + 'portfolio');
        Object.keys(localStorage).filter((x) => x.startsWith(CONFIG.analytics.storagePrefix) && /bench|nav|cache/i.test(x)).forEach((x) => localStorage.removeItem(x));
        sessionStorage.removeItem(SK);
        sessionStorage.removeItem('rq_view');
        sessionStorage.removeItem('rq_mode');
        localStorage.removeItem('rq_session');
      } catch (e) {}
    },
  };
})();
