/**
 * ==========================================================================
 *  LES PHOTOS DE PROFIL QUE ROBLOX LAISSE EN PLAN (25 décembre)
 * --------------------------------------------------------------------------
 *  Quand ses serveurs répondent « Pending », la page des trades réessaie un
 *  peu, abandonne, et garde l'icône grise jusqu'au rechargement. Ici : les
 *  photos bloquées de la page sont demandées ensemble au service worker (qui
 *  les garde 1 h), puis posées en fond. Rien n'est ajouté ni déplacé dans la
 *  page : si Roblox finit par charger la sienne, elle passe devant.
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnFaces) return;
  globalThis.__rnFaces = true;

  const PAGE = /^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/trades\/?$/i;
  const STUCK = 'a[href*="/users/"] .thumbnail-2d-container:is(.icon-pending,.icon-broken,.icon-error)';
  const RETRY = [3e3, 10e3, 30e3, 60e3, 120e3];     // Roblox peut mettre un moment à dessiner une photo, puis on n'insiste plus
  const urls = new Map(), tries = new Map();        // id → adresse ; id → { n, at }
  let asking = false;
  const idOf = (el) => /\/users\/(\d+)\//.exec(el.closest('a[href*="/users/"]')?.href + '/')?.[1] || '';

  function clean(el) {
    delete el.dataset.rnFace;
    el.style.removeProperty('background');
  }

  async function update(now = Date.now()) {
    // Une ligne réutilisée pour un autre joueur, ou une photo enfin chargée par Roblox : la nôtre s'en va.
    for (const el of document.querySelectorAll('[data-rn-face]')) if (el.dataset.rnFace !== idOf(el) || !el.matches(STUCK)) clean(el);
    if (!PAGE.test(location.pathname)) return;
    const ask = new Set();
    for (const el of document.querySelectorAll(STUCK)) {
      const id = idOf(el);
      if (!id || el.dataset.rnFace) continue;
      if (urls.has(id)) {
        el.dataset.rnFace = id;
        el.style.setProperty('background', `url("${urls.get(id)}") center/cover no-repeat`, 'important');
      } else if (!(tries.get(id)?.at > now)) ask.add(id);
    }
    if (!ask.size || asking) return;
    asking = true;
    const ids = [...ask].slice(0, 100);
    const got = (await B.runtime.sendMessage({ type: 'ronote:faces', ids }).catch(() => null))?.faces || {};
    asking = false;
    for (const id of ids) {
      if (/^https:\/\/[\w.-]+\.rbxcdn\.com\/[^"\\\s]+$/.test(got[id] || '')) { urls.set(id, got[id]); continue; }
      const n = tries.get(id)?.n || 0;
      tries.set(id, { n: n + 1, at: n < RETRY.length ? now + RETRY[n] : Infinity });
    }
    if (ids.some(id => urls.has(id))) await update(now);
  }

  if (globalThis.__rnFacesTest) { globalThis.__rnFacesTest.update = update; return; }
  const timer = setInterval(() => {
    try { if (!B.runtime?.id) throw 0; } catch { clearInterval(timer); return; }   // extension rechargée : l'ancien script s'arrête
    if (!document.hidden) update().catch(() => {});
  }, 1000);
})();
