/**
 * ==========================================================================
 *  MON PROFIT PAR ITEM, SUR MA PAGE ROLIMON'S (26 novembre)
 * --------------------------------------------------------------------------
 *  Sur rolimons.com/player/<moi> seulement : sous chaque item, depuis quand je
 *  l'ai et ce qu'il a pris (ou perdu) depuis. Tout vient de la page elle-même :
 *  `scanned_player_assets` ([uaid, serial, créé, possédé depuis]) et `item_list`
 *  (value et RAP du moment). Seul le prix de départ de chaque copie est demandé
 *  au worker (background/profit.js), qui le garde pour toujours.
 *
 *  Économe : une demande pour tout l'inventaire ; la page Rolimon's d'un item
 *  n'est lue que si Neuronal ne le connaît pas et que sa carte est affichée.
 *  Réglage `rolimonsProfit` (actif d'office).
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnRoliProfit) return;
  globalThis.__rnRoliProfit = true;

  const pageId = Number((/^\/player\/(\d+)/.exec(location.pathname) || [])[1]);
  if (!pageId) return;

  const fr = (navigator.language || '').toLowerCase().startsWith('fr');
  const de = (navigator.language || '').toLowerCase().startsWith('de');
  const MORE = {
    pt: { profit: 'Lucro', since: 'desde', unknown: 'antes do histórico', then: 'antes', now: 'agora', noData: 'histórico indisponível', noDate: 'data ainda desconhecida', d: 'd' },
    es: { profit: 'Profit', since: 'desde', unknown: 'antes del historial', then: 'entonces', now: 'ahora', noData: 'historial no disponible', noDate: 'fecha aún desconocida', d: 'd' },
    it: { profit: 'Profit', since: 'dal', unknown: 'prima dello storico', then: 'allora', now: 'ora', noData: 'storico non disponibile', noDate: 'data ancora ignota', d: 'g' },
    id: { profit: 'Profit', since: 'sejak', unknown: 'sebelum riwayat', then: 'dulu', now: 'sekarang', noData: 'riwayat tak tersedia', noDate: 'tanggal belum diketahui', d: 'h' }
  }, L = MORE[(navigator.language || '').slice(0, 2).toLowerCase()] ?? (de
    ? { profit: 'Profit', since: 'seit dem', unknown: 'vor dem Verlauf', then: 'damals', now: 'jetzt', noData: 'Verlauf nicht verfügbar', noDate: 'Datum noch unbekannt', d: 'T' }
    : fr
    ? { profit: 'Profit', since: 'depuis le', unknown: "avant l'historique", then: 'alors', now: 'maintenant', noData: 'historique indisponible', noDate: 'date pas encore connue', d: 'j' }
    : { profit: 'Profit', since: 'since', unknown: 'before the history', then: 'then', now: 'now', noData: 'history unavailable', noDate: 'date not known yet', d: 'd' });
  const MARK = 'data-rn-profit';

  /** Une variable JSON posée par la page (`var nom = {…};`, sur une ligne), ou null. */
  function pageVar(name) {
    const re = new RegExp(`\\b${name}\\s*=\\s*(\\{[^\\n]*\\});`);
    for (const s of document.scripts) {
      const m = s.textContent.includes(name) && re.exec(s.textContent);
      if (m) try { return JSON.parse(m[1]); } catch { return null; }
    }
    return null;
  }

  /**
   * Mes items, par le lien de leur carte : { '/item/123': { id, value, rap, copies: [{ uaid, at, display }] } }.
   * Un visage devenu bundle a un lien /bundle/<autre id> (type 2 dans item_list).
   */
  function inventory() {
    const owned = pageVar('scanned_player_assets'), list = pageVar('item_list');
    if (!owned || !list) return null;
    const out = {};
    for (const [id, copies] of Object.entries(owned)) {
      const it = list[id];
      if (!it) continue;
      const display = Number(it[12]) || Number(id);
      out[(it[11] === 2 ? '/bundle/' : '/item/') + display] = {
        id: Number(id), value: Number(it[3]) || 0, rap: Number(it[2]) || 0,
        copies: (copies || []).map(c => ({ uaid: String(c[0]), at: Number(c[3]) || 0, display }))
      };
    }
    return out;
  }

  const short = (n) => {
    const a = Math.abs(n);
    const s = a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k' : String(Math.round(a));
    return (n > 0 ? '+' : n < 0 ? '−' : '') + s;
  };
  const day = (ms) => new Date(ms).toLocaleDateString(fr ? 'fr-FR' : de ? 'de-DE' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' });

  const send = (msg) => Promise.resolve().then(() => B.runtime.sendMessage(msg)).catch(() => null);   // après une mise à jour, sendMessage lève

  let items = null, bases = {};
  const reading = new Map();        // itemId -> lecture de sa page Rolimon's en cours
  /** Les prix de départ que Neuronal n'a pas : la page de l'item, lue par le worker à son rythme. */
  function readPage(it) {
    if (!reading.has(it.id)) {
      const missing = it.copies.filter(c => c.at && !bases[c.uaid]);
      reading.set(it.id, send({ type: 'ronote:profit-page', itemId: it.id, copies: missing })
        .then(r => { Object.assign(bases, r?.bases); return !!r?.bases; })
        .finally(() => reading.delete(it.id)));
    }
    return reading.get(it.id);
  }

  const RETRY = 60e3, TRIES = 5;    // Rolimon's en pause (limite de débit) : on réessaie, la carte reste en attente
  async function decorate(card, tries = 0) {
    const link = [...card.querySelectorAll('a[href]')].map(a => /\/(?:item|bundle)\/\d+/.exec(a.getAttribute('href'))?.[0]).find(Boolean);
    const it = items[link], box = card.querySelector('.item_card_details_container');
    if (!box) return;                                     // la section UGC : aucune date chez Rolimon's
    // Une carte par copie quand les doublons ne sont pas regroupés : seules les copies qu'elle montre comptent.
    const shown = new Set([...card.querySelectorAll('a[href*="/uaid/"]')].map(a => a.getAttribute('href').split('/uaid/')[1]));
    const all = it?.copies || [];                         // arrivé à l'instant : pas encore relevé par Rolimon's
    const mine = all.filter(c => shown.has(c.uaid));
    const copies = (mine.length ? mine : all).filter(c => c.at);
    let line = box.querySelector('.rn-profit');
    if (!line) { line = document.createElement('div'); line.className = 'rn-profit'; box.appendChild(line); }
    const say = (txt) => { line.textContent = txt; line.classList.toggle('na', txt !== '…'); };
    if (!copies.length) return say(L.noDate);
    if (copies.some(c => !bases[c.uaid])) {
      say('…');
      if (!await readPage(it)) {
        if (!card.isConnected) return;
        say(L.noData);
        if (tries < TRIES) setTimeout(() => card.isConnected && decorate(card, tries + 1), RETRY);
        return;
      }
    }
    draw(line, it, copies);
  }

  function draw(line, it, copies) {
    let then = 0, thenRap = 0, before = 0;
    for (const c of copies) {
      const [, v, r, b] = bases[c.uaid];
      then += (v ?? it.value) || r;                       // sans value ce jour-là : son RAP
      thenRap += r;
      before = Math.max(before, b);
    }
    const now = (it.value || it.rap) * copies.length, gain = now - then;
    const pct = then > 0 ? Math.round(gain / then * 100) : null;
    const first = Math.min(...copies.map(c => c.at));
    const head = document.createElement('span');
    head.textContent = `${L.profit} · ${before ? new Date(before).getFullYear() : Math.floor((Date.now() - first) / 864e5) + ' ' + L.d}`;
    const val = document.createElement('b');
    val.className = gain > 0 ? 'up' : gain < 0 ? 'down' : '';
    val.textContent = short(gain) + (pct == null ? '' : ` (${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)} %)`);
    line.classList.remove('na');
    line.replaceChildren(head, val);
    const n = (x) => Math.round(x).toLocaleString('en-US');
    line.title = `${L.since} ${day(first)}${before ? ` (${L.unknown})` : ''}\n${L.then} ${n(then)} → ${L.now} ${n(now)}`
      + `\nRAP ${n(thenRap)} → ${n(it.rap * copies.length)}`;
  }

  let io = null, mo = null;
  function scan() {
    for (const c of document.querySelectorAll(`.mix_item:not([${MARK}])`)) { c.setAttribute(MARK, '1'); io.observe(c); }
  }

  async function start() {
    items = inventory();
    if (!items) return;
    const r = await send({ type: 'ronote:profit-bases', copies: Object.values(items).flatMap(i => i.copies).filter(c => c.at) });
    bases = r?.bases || {};
    const css = document.createElement('style');
    css.textContent = `.rn-profit{display:flex;justify-content:space-between;gap:6px;margin-top:3px;padding-top:3px;border-top:1px solid #ffffff14;font-size:12px;color:#9aa4b2}
      .rn-profit b{font-weight:700;color:#cfd6df}.rn-profit b.up{color:#3fbf7f}.rn-profit b.down{color:#f0565e}.rn-profit.na{opacity:.6;font-size:11px}`;
    document.head.appendChild(css);
    io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); decorate(e.target); }
    }, { rootMargin: '200px' });
    let t = 0;
    // Rolimon's redessine la grille à chaque page, tri ou recherche : on relève les nouvelles cartes, groupées.
    mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 150); });
    mo.observe(document.body, { childList: true, subtree: true });
    scan();
  }

  B.storage.local.get(['state', 'settings']).then(({ state, settings }) => {
    if (settings?.rolimonsProfit === false || settings?.useRolimons === false) return;
    if (Number(state?.userId) !== pageId) return;          // seulement MA page
    return B.runtime.sendMessage({ type: 'ronote:premium-has', feature: 'profit' });   // Insider ou Elite (26 nov.)
  }).then((r) => {
    if (!r?.ok) return;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  }).catch(() => {});
})();
