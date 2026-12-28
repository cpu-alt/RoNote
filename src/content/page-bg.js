/**
 * ==========================================================================
 *  TON IMAGE EN FOND DE ROBLOX
 * --------------------------------------------------------------------------
 *  L'image importée dans Réglages › Apparence (clé de stockage `pageBgImage`,
 *  une data: URL JPEG) posée derrière toutes les pages de roblox.com.
 *
 *  Seul `body` est opaque chez Roblox : on le rend transparent et l'image
 *  vit dans un calque fixe (body::before) derrière le contenu. Un voile de la
 *  couleur du thème par-dessus garde le texte lisible, en clair comme en
 *  sombre ; sa couleur est lue sur la page avant qu'on y touche.
 *
 *  La politique de sécurité de Roblox accepte les images `data:` (img-src),
 *  pas les `blob:` : l'image reste donc en data: URL.
 *
 *  Réglages lus : les `pageBg…` (common/defaults.js). Le calque est dessiné par
 *  `rnBackdrop.photo` (common/skin.js), le même que dans RoNote.
 *
 *  Barre latérale de RoNote ouverte à côté : une seule image pour les deux,
 *  à la taille de la fenêtre entière (`frame`, plus bas).
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnPageBg) return;
  globalThis.__rnPageBg = true;

  let dead = false, image = '', settings = {}, style = null, veil = null, read = false;
  const alive = () => {
    if (dead) return false;
    try { if (B?.runtime?.id) return true; } catch { /* invalidated */ }
    dead = true; style?.remove(); delete document.documentElement.dataset.rnBg; for (const k of ['--rn-bw', '--rn-bh', '--rn-bl']) document.documentElement.style.removeProperty(k);
    return false;
  };

  /** La couleur de fond du thème, lue sans notre propre feuille. */
  function themeColor() {
    if (style) style.disabled = true;
    const c = getComputedStyle(document.body).backgroundColor;
    if (style) style.disabled = false;
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c || '');
    if (m && (m[4] === undefined || Number(m[4]) > 0.5)) return `${m[1]},${m[2]},${m[3]}`;
    return document.body.classList.contains('light-theme') ? '255,255,255' : '25,27,29';
  }

  function apply() {
    if (!alive()) return;
    // `data-rn-bg` : le verre (content/page-glass.js) sait qu'une image est là, et retire son propre fond.
    if (settings.pageBgRoblox === false || !globalThis.rnBackdrop.picture(image)) {
      style?.remove(); delete document.documentElement.dataset.rnBg; whole = null;
      try { wire?.postMessage({}); } catch { /* barre fermée */ }      // plus d'image ici : la barre cadre la sienne seule
      return;
    }
    document.documentElement.dataset.rnBg = '';
    // Avant la fin du HTML, pas de couleur de thème à lire : celle de la dernière visite (`robloxVeil`), pour ne pas montrer
    // la page d'origine d'abord. Relue une fois la page prête, et gardée ensuite.
    if (!read) {
      if (document.body && document.readyState !== 'loading') {
        const color = themeColor();
        read = true;
        if (color !== veil) { veil = color; B.storage.local.set({ robloxVeil: color }).catch(() => {}); }
      } else { document.addEventListener('DOMContentLoaded', apply, { once: true }); if (!veil) return; }
    }
    const color = veil;
    if (!style) { style = document.createElement('style'); style.dataset.rn = 'page-bg'; }
    // La règle, qui porte toute l'image, n'est réécrite que si elle change : sinon le navigateur réanalyserait des centaines de Ko.
    const css = `html body{background:transparent!important}html{--rn-veil:rgb(${color});scrollbar-color:rgba(140,140,150,.6) var(--rn-veil)}html [data-rn=delta][data-plain]{background:color-mix(in srgb,var(--rn-veil) 74%,transparent);border-radius:14px}html body::before{content:"";${globalThis.rnBackdrop.photo(image, globalThis.rnBackdrop.legible(settings, color), `rgb(${color})`)}}`;
    if (style.textContent !== css) style.textContent = css;
    if (!style.isConnected) (document.head || document.documentElement).append(style);
    if (!whole) { frame(); ask(); }
  }

  /* UNE IMAGE POUR DEUX FENÊTRES (28 déc.). La barre latérale découpait la même image à sa façon, à côté de la page. Le calque a maintenant la
     taille des deux réunies, en pixels de l'écran (la page et la barre n'ont pas le même zoom), et chacune en montre son bout. Ouvrir, fermer ou
     élargir la barre ne change pas cette taille : l'image ne bouge pas, on en découvre plus ou moins. D'où l'attente après un
     changement de largeur : la page rétrécit avant que la barre ait eu le temps de se présenter, et ne le dit pas en partant.
     shortcut: barre à gauche, l'image saute une fois à l'ouverture ; à reprendre si on s'en plaint. */
  const GAP = 8, SLACK = 24;                                      // le trait entre les deux ; l'écart qui ne mérite pas de bouger l'image
  let whole = null, side = null, wire = null, seen = '', later = 0;
  const shape = () => `${outerWidth} ${outerHeight} ${devicePixelRatio}`;
  function frame() {
    clearTimeout(later);
    if (!style || document.visibilityState === 'hidden') return;
    const k = devicePixelRatio, w = innerWidth * k + (side ? GAP + side.w : 0), h = Math.max(innerHeight * k, side?.h || 0), css = document.documentElement.style;
    if (!whole || seen !== shape() || Math.abs(whole.w - w) > SLACK || Math.abs(whole.h - h) > SLACK) whole = { w, h };
    seen = shape();
    css.setProperty('--rn-bw', `${whole.w / k}px`); css.setProperty('--rn-bh', `${whole.h / k}px`);
    side?.left ? css.setProperty('--rn-bl', 'auto') : css.removeProperty('--rn-bl');
    tell();
  }
  const ask = () => { try { B.runtime.sendMessage({ type: 'ronote:beside' }).catch(() => {}); } catch { /* extension rechargée */ } };
  addEventListener('pageshow', (e) => { if (e.persisted && whole && !wire && alive()) ask(); });   // retour en arrière : le fil a cassé
  // `rest` : ce que le navigateur garde pour ses marges, à droite de la barre. L'image y passe aussi.
  const tell = () => { try { if (side && style?.isConnected) wire?.postMessage({ ...whole, rest: Math.max(0, whole.w - innerWidth * devicePixelRatio - GAP - side.w) }); } catch { /* barre fermée à l'instant */ } };
  const settle = (ms) => { clearTimeout(later); later = setTimeout(frame, ms); };
  addEventListener('resize', () => { if (whole) seen !== shape() ? frame() : settle(1500); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (whole) frame(); });
  if (alive()) B.runtime.onConnect?.addListener(port => {
    if (port.name !== 'ronote-beside') return;
    wire = port;
    port.onMessage.addListener(m => {
      const first = !side;
      side = m?.w > 0 ? { w: Number(m.w), h: Number(m.h) || 0, left: m.left === true } : null;
      if (!whole) return;
      // Nouvelle page à côté d'une barre déjà ouverte : on reprend la taille qu'elle affiche, sinon on la calcule tout de suite.
      // Page déjà là : la barre vient de s'ouvrir, la place est en train de se faire, l'image d'avant est la bonne.
      if (first && m.asked) { if (m.whole?.w > 0) whole = { w: Number(m.whole.w), h: Number(m.whole.h) }; seen = shape(); frame(); }
      else { if (first) tell(); settle(1500); }
    });
    port.onDisconnect.addListener(() => { if (wire === port) { wire = side = null; if (alive()) settle(1500); } });
  });

  // Le thème du compte (ou celui de RoNote) passe du sombre au clair : le voile suit.
  document.addEventListener('DOMContentLoaded', () => {
    let was = document.body.classList.contains('light-theme');
    new MutationObserver(() => { const is = document.body.classList.contains('light-theme'); if (is !== was) { was = is; read = false; if (style) apply(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }, { once: true });

  if (alive()) B.storage?.local?.get(['pageBgImage', 'settings', 'robloxVeil']).then(got => {
    image = got?.pageBgImage || '';
    settings = got?.settings || {};
    if (/^\d+,\d+,\d+$/.test(got?.robloxVeil || '')) veil = got.robloxVeil;
    apply();
  }).catch(() => {});
  if (alive()) B.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'local' || dead) return;
    if (!changes.pageBgImage && !changes.settings) return;
    if (changes.pageBgImage) image = changes.pageBgImage.newValue || '';
    if (changes.settings) {
      const next = changes.settings.newValue || {};
      const same = Object.keys({ ...next, ...settings }).every(k => !k.startsWith('pageBg') || next[k] === settings[k]);
      if (same && !changes.pageBgImage) { settings = next; return; }
      settings = next;
    }
    apply();
  });
})();
