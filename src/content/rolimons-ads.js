/**
 * ==========================================================================
 *  LE JOUEUR DERRIÈRE CHAQUE TRADE AD, SUR ROLIMON'S (28 décembre)
 * --------------------------------------------------------------------------
 *  rolimons.com/trades et /itemtrades/<item> : à côté du pseudo, combien de
 *  trade ads ce joueur a publiées et sa value, avec les couleurs du site.
 *
 *  Économe : Rolimon's bannit vite une IP trop gourmande. Une demande à la
 *  fois, seulement pour les annonces restées à l'écran, gardée 6 h par le
 *  worker (`adPlayers`) ; la cadence est celle de tout RoNote (common/api.js).
 *  Réglage `rolimonsAds` (actif d'office).
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnRoliAds) return;
  globalThis.__rnRoliAds = true;

  const TTL = 6 * 3600e3, DWELL = 400, WAIT = 20e3, WAIT_MAX = 5 * 60e3;   // TTL : AD_PLAYER_TTL du worker
  const lang = (navigator.language || '').slice(0, 2).toLowerCase();
  const PRIVATE = { fr: 'Inventaire privé', de: 'Privates Inventar' }[lang] || 'Private inventory';
  const n = (x) => Math.round(x).toLocaleString('en-US');       // comme le reste de la page

  const known = new Map();        // joueur -> { ads, value, rap, private }
  const seen = new Map();         // annonce à l'écran -> depuis quand
  let busy = false, wait = 0, timer = 0;

  const nameOf = (card) => card.querySelector('a.ad_creator_name');
  const idOf = (card) => Number(/\/player\/(\d+)/.exec(nameOf(card)?.getAttribute('href') || '')?.[1]) || 0;

  function draw(card) {
    const p = known.get(idOf(card)), name = nameOf(card);
    if (!p || !name || name.parentElement.querySelector('.rn-ad')) return;
    const box = document.createElement('span');
    box.className = 'rn-ad';
    for (const [label, value, cls] of [['Trade Ads', n(p.ads), ''], ['Value', p.value > 0 ? n(p.value) : '-', 'v']]) {
      const b = document.createElement('b');
      b.className = cls; b.textContent = value;
      box.append(label, ' ', b, ' ');
    }
    box.title = p.private ? PRIVATE : p.rap > 0 ? `RAP ${n(p.rap)}` : '';
    name.after(box);
  }

  /** La plus haute annonce à l'écran, là depuis un instant, dont on ne sait rien encore. */
  function next() {
    const now = Date.now();
    return [...seen].filter(([c, at]) => c.isConnected && now - at >= DWELL && idOf(c) && !known.has(idOf(c)))
      .map(([c]) => c).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
  }

  const later = (ms) => { clearTimeout(timer); timer = setTimeout(pump, ms); };
  async function pump() {
    if (busy || document.hidden) return;                         // le retour sur l'onglet relance
    const card = next();
    if (!card) { wait = 0; return; }
    const id = idOf(card);
    busy = true;
    const r = await Promise.resolve().then(() => B.runtime.sendMessage({ type: 'ronote:ad-player', userId: id })).catch(() => null);
    busy = false;
    if (!r || r.off) return;                                     // RoNote rechargé, ou Rolimon's coupé
    if (!r.player) { wait = Math.min(WAIT_MAX, wait * 2 || WAIT); return later(wait); }
    wait = 0;
    known.set(id, r.player);
    for (const c of document.querySelectorAll('.mix_item')) if (idOf(c) === id) draw(c);
    later(0);
  }

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) seen.set(e.target, Date.now()); else seen.delete(e.target);
    if (!wait) later(DWELL);
  });
  const watched = new WeakSet();
  function scan() {
    for (const c of seen.keys()) if (!c.isConnected) seen.delete(c);
    for (const c of document.querySelectorAll('.mix_item')) {
      if (watched.has(c) || !nameOf(c)) continue;
      watched.add(c); draw(c); io.observe(c);
    }
  }

  B.storage.local.get(['settings', 'adPlayers']).then(({ settings, adPlayers }) => {
    if (settings?.rolimonsAds === false || settings?.useRolimons === false) return;
    for (const [id, e] of Object.entries(adPlayers || {})) if (Date.now() - e.at < TTL) known.set(Number(id), e.player);
    const css = document.createElement('style');
    css.textContent = `.rn-ad{margin-left:12px;font-size:12.45px;line-height:0;color:#aaa;white-space:nowrap}
      .rn-ad b{font-size:13.5px;font-weight:700;color:#e9ecef;margin:0 7px 0 2px}.rn-ad b.v{color:#5bc0de;margin-right:0}`;
    document.head.append(css);
    let t = 0;
    // Rolimon's recrée ses annonces à chaque page, filtre ou rafraîchissement : on relève les nouvelles, groupées.
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 100); }).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) later(wait || DWELL); });
    scan();
  }).catch(() => {});
})();
