/**
 * ==========================================================================
 *  ROBLOX PLUS FLUIDE (24 décembre)
 * --------------------------------------------------------------------------
 *  Trois réglages, chacun à part :
 *   - robloxPrefetch   la page d'un lien se télécharge pendant que la souris est
 *     dessus (Speculation Rules, « prefetch » : le HTML seulement, aucun script
 *     de la page n'est exécuté). Chrome et Edge ; ailleurs, rien ne se passe ;
 *   - robloxLazyRender les cartes du catalogue hors de l'écran ne sont pas
 *     dessinées (content-visibility) ;
 *   - robloxLight      ni animations, ni flous, ni vidéos qui démarrent seules.
 *
 *  Économe : un lien n'est préchargé qu'après HOVER_MS, une fois par PREFETCH_TTL,
 *  PREFETCH_MAX par minute au plus, et jamais en mode économie de données.
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnSmooth) return;
  globalThis.__rnSmooth = true;

  const HOVER_MS = 120, PREFETCH_TTL = 4 * 60e3, PREFETCH_MAX = 12;
  // Des pages qu'un GET ne fait qu'afficher : jamais une déconnexion, un achat ou une redirection de compte.
  const PAGES = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:home|charts|trades|transactions|catalog|bundles|games|groups|communities|users\/\d+\/(?:profile|inventory|trade)|my\/avatar)(?:\/|$)/i;
  // La page des jeux n'y gagne rien (mesuré le 24/12, 1 000 vignettes) : le catalogue seulement.
  const LAZY = `.item-cards-stackable .item-card-container{content-visibility:auto;contain-intrinsic-size:auto 160px auto 300px;overflow-clip-margin:40px}`;
  // Une durée infime et non nulle : les scripts qui attendent la fin d'une animation la reçoivent toujours.
  const LIGHT = `*,*::before,*::after{animation-duration:.001s!important;animation-delay:0s!important;animation-iteration-count:1!important;
    transition-duration:.001s!important;transition-delay:0s!important;scroll-behavior:auto!important;backdrop-filter:none!important}`;

  let on = {};
  const style = document.createElement('style');
  style.dataset.rn = 'smooth';
  function apply(settings) {
    on = { prefetch: settings?.robloxPrefetch !== false, lazy: settings?.robloxLazyRender !== false, light: !!settings?.robloxLight };
    style.textContent = (on.lazy ? LAZY : '') + (on.light ? LIGHT : '');
    if (!style.isConnected) (document.head || document.documentElement).append(style);
    if (on.light) for (const v of document.querySelectorAll('video')) hush(v);
  }

  /* ------------------------------ préchargement ------------------------------ */
  const canPrefetch = !!globalThis.HTMLScriptElement?.supports?.('speculationrules');
  const done = new Map();          // adresse -> heure du préchargement
  let timer = 0, over = null;

  /** L'adresse à précharger pour ce lien, ou '' (autre site, page sensible, même page, déjà fait, trop à la fois). */
  function target(a, now = Date.now()) {
    let u;
    try { u = new URL(a.href, location.href); } catch { return ''; }
    if (u.origin !== location.origin || !PAGES.test(u.pathname) || (a.target && a.target !== '_self') || a.hasAttribute('download')) return '';
    if (u.pathname === location.pathname && u.search === location.search) return '';
    u.hash = '';
    for (const [k, at] of done) if (now - at > PREFETCH_TTL) done.delete(k);
    if (done.has(u.href) || [...done.values()].filter(at => now - at < 60e3).length >= PREFETCH_MAX) return '';
    return u.href;
  }

  function prefetch(a) {
    const url = target(a);
    if (!url || navigator.connection?.saveData) return;
    done.set(url, Date.now());
    const s = document.createElement('script');
    s.type = 'speculationrules';
    s.textContent = JSON.stringify({ prefetch: [{ urls: [url], eagerness: 'immediate' }] });
    document.head.append(s);
    setTimeout(() => s.remove(), PREFETCH_TTL);
  }

  if (canPrefetch) document.addEventListener('pointerover', (e) => {
    const a = e.target.closest?.('a[href]') || null;
    if (a === over) return;
    over = a;
    clearTimeout(timer);
    if (a && on.prefetch && e.pointerType === 'mouse') timer = setTimeout(() => prefetch(a), HOVER_MS);
  }, { passive: true, capture: true });

  /* --------------------------------- vidéos ---------------------------------- */
  const chosen = new WeakSet();    // lancées par un vrai clic : on n'y touche plus
  let gestureAt = 0;
  const gesture = () => { gestureAt = Date.now(); };
  addEventListener('pointerdown', gesture, { passive: true, capture: true });
  addEventListener('keydown', gesture, { passive: true, capture: true });
  function hush(v) {
    if (chosen.has(v)) return;
    if (Date.now() - gestureAt < 1000) chosen.add(v);
    else v.pause();
  }
  document.addEventListener('play', (e) => { if (on.light && e.target?.tagName === 'VIDEO') hush(e.target); }, true);

  if (globalThis.__rnSmoothTest) globalThis.__rnSmoothTest.target = target;
  B.storage?.local?.get('settings').then(({ settings }) => apply(settings)).catch(() => {});
  B.storage?.onChanged?.addListener((c, area) => { if (area === 'local' && c.settings) apply(c.settings.newValue); });
})();
