/**
 * ==========================================================================
 *  LE JOUEUR DERRIÈRE CHAQUE TRADE AD, SUR ROLIMON'S (28 décembre)
 * --------------------------------------------------------------------------
 *  rolimons.com/trades et /itemtrades/<item> : à côté du pseudo, combien de
 *  trade ads ce joueur a publiées, sa value et son RAP ; dessous, sa dernière
 *  connexion (une annonce fraîche peut être postée toute seule par quelqu'un
 *  d'absent depuis des jours) et son rang. Les couleurs sont celles du site.
 *
 *  Économe : Rolimon's bannit vite une IP trop gourmande. Une demande à la
 *  fois, seulement pour les annonces restées à l'écran. Ce qui est connu (24 h)
 *  s'affiche tout de suite ; passé 1 h, il est relu après les inconnus. Le
 *  worker garde le tout (`adPlayers`) ; la cadence est celle de tout RoNote (common/api.js).
 *  Réglage `rolimonsAds` (actif d'office).
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnRoliAds) return;
  globalThis.__rnRoliAds = true;

  const TTL = 3600e3, SHOWN = 24 * 3600e3, DWELL = 400, WAIT = 20e3, WAIT_MAX = 5 * 60e3;   // TTL : AD_PLAYER_TTL du worker
  const lang = (navigator.language || '').slice(0, 2).toLowerCase();
  const PRIVATE = { fr: 'Inventaire privé', de: 'Privates Inventar' }[lang] || 'Private inventory';
  const n = (x) => Math.round(x).toLocaleString('en-US');       // comme le reste de la page

  const known = new Map();        // joueur -> { at, ads, value, rap, rank, online, private }
  const seen = new Map();         // annonce à l'écran -> depuis quand
  let busy = false, wait = 0, timer = 0;

  const nameOf = (card) => card.querySelector('a.ad_creator_name');
  const idOf = (card) => Number(/\/player\/(\d+)/.exec(nameOf(card)?.getAttribute('href') || '')?.[1]) || 0;

  /** « Online now », « Last online 3 days ago » : en anglais, comme l'heure de l'annonce juste avant. */
  function online(at) {
    const m = Math.floor((Date.now() - at) / 6e4);
    if (m < 10) return 'Online now';
    const [x, unit] = m < 60 ? [m, 'minute'] : m < 1440 ? [Math.floor(m / 60), 'hour'] : [Math.floor(m / 1440), 'day'];
    return `Last online ${n(x)} ${unit}${x > 1 ? 's' : ''} ago`;
  }

  function draw(card) {
    const p = known.get(idOf(card)), name = nameOf(card);
    if (!p || !name) return;
    card.querySelectorAll('.rn-ad,.rn-ad-sub').forEach(x => x.remove());
    const box = document.createElement('span');
    box.className = 'rn-ad';
    for (const [label, value, cls] of [['Trade Ads', n(p.ads), ''], ['Value', p.value > 0 ? n(p.value) : '-', 'v'], ['RAP', p.rap > 0 ? n(p.rap) : '-', 'r']]) {
      const b = document.createElement('b');
      b.className = cls; b.textContent = value;
      box.append(label, ' ', b, ' ');
    }
    if (p.private) box.title = PRIVATE;
    name.after(box);
    const sub = document.createElement('span'), on = p.online ? online(p.online) : '';
    sub.className = 'rn-ad-sub';
    for (const x of [on, p.rank > 0 && `Rank #${n(p.rank)}`].filter(Boolean)) {
      const i = document.createElement('span');
      if (x === 'Online now') i.className = 'on';
      i.textContent = x;
      sub.append(' · ', i);
    }
    card.querySelector('.trade-ad-timestamp')?.after(sub);
  }

  /** L'annonce à lire : à l'écran depuis un instant, d'abord un joueur inconnu, puis un déjà lu il y a plus d'une heure. */
  function next() {
    const now = Date.now(), age = (c) => now - (known.get(idOf(c))?.at ?? -Infinity);
    return [...seen].filter(([c, at]) => c.isConnected && now - at >= DWELL && idOf(c) && age(c) > TTL).map(([c]) => c)
      .sort((a, b) => known.has(idOf(a)) - known.has(idOf(b)) || a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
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
    known.set(id, { ...r.player, at: Date.now() });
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
    for (const [id, e] of Object.entries(adPlayers || {})) if (Date.now() - e.at < SHOWN) known.set(Number(id), { ...e.player, at: e.at });
    const css = document.createElement('style');
    css.textContent = `.rn-ad{margin-left:12px;font-size:12.45px;line-height:0;color:#aaa;white-space:nowrap}
      .rn-ad b{font-size:13.5px;font-weight:700;color:#e9ecef;margin:0 7px 0 2px}.rn-ad b.v{color:#5bc0de}.rn-ad b.r{color:#62c462}
      .rn-ad-sub{font-size:12px;color:#63686f;white-space:pre}.rn-ad-sub .on{color:#62c462}`;
    document.head.append(css);
    let t = 0;
    // Rolimon's recrée ses annonces à chaque page, filtre ou rafraîchissement : on relève les nouvelles, groupées.
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 100); }).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) later(wait || DWELL); });
    scan();
  }).catch(() => {});
})();
