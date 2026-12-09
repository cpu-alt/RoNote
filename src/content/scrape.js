/**
 * Lit le trade affiche sur la page roblox.com/trades et l'envoie au service
 * worker, qui s'en sert de REPLI quand l'API refuse (403) le detail d'un trade
 * contenant un bundle. Ce qui est a l'ecran est alors la source la plus sure,
 * quelle que soit la maniere dont la page l'a obtenu.
 *
 * La lecture elle-meme est dans `content/tradedom.js`, un lecteur a part
 * pour qu'elle reste testable seule. Ce fichier est declare APRES lui
 * dans le manifeste et le trouve dans le monde isole, sans rien charger : la
 * politique de securite de Roblox refuse le scheme `chrome-extension:`.
 */
(() => {
  // Rien au niveau global : voir content/relay.js. Un `const` de trop ici et
  // c'est ce fichier qui disparait, en silence.
  const B = globalThis.browser ?? globalThis.chrome;
  const dom = globalThis.RoNoteDom;
  if (!dom) {
    console.warn('[RoNote] lecture de la page indisponible : content/tradedom.js non chargé');
    return;
  }

  // Pose sur tout roblox.com (l'application est monopage), actif seulement la
  // ou il y a un trade a lire.
  // Avec ou sans préfixe de langue (/fr/trades), comme trade-delta.js.
  const onTradesPage = () => /^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/trades(?:[/?#]|$)/i.test(location.pathname);

  let lastSent = '';

  function publish() {
    if (!onTradesPage()) return;
    let page;
    try { page = dom.readTradePage(); } catch { return; }
    if (!page.ok || (!page.tradeId && !page.handle)) return;

    const sig = dom.signatureOf(page);
    if (sig === lastSent) return;               // rien de neuf a envoyer
    lastSent = sig;

    const flat = dom.plain(page);
    const trade = {
      tradeId: flat.tradeId,
      handle: flat.handle,
      // Les identifiants de profil accompagnent les colonnes : c'est le
      // service worker, qui seul connait le compte connecte, qui tranche
      // laquelle est la mienne. La position ne le dit pas.
      give: flat.sides[0].items,
      get: flat.sides[1].items,
      userIds: flat.sides.map(s => s.userIds),
      at: Date.now()
    };
    // Extension rechargee : l'appel leve, en synchrone ou dans sa promesse.
    try { Promise.resolve(B.runtime.sendMessage({ type: 'ronote:scraped-trade', trade })).catch(() => {}); } catch { /* ignore */ }
  }

  let timer = null;
  // Les autres pages de Roblox (jeux, avatar) bougent sans arret : hors de la
  // page des trades, une mutation ne coute plus rien.
  const schedule = () => {
    if (!onTradesPage()) return;
    clearTimeout(timer);
    timer = setTimeout(publish, 400);
  };

  // Branché seulement sur /trades (tradedom.js : RoNoteRoute).
  // Les pastilles et bandeaux de RoNote (data-rn) ne changent rien au contenu des trades : ignorés.
  const foreign = (n) => !n.dataset?.rn;
  const mo = new MutationObserver((rs) => { if (rs.some(r => [...r.addedNodes].some(foreign) || [...r.removedNodes].some(foreign))) schedule(); });
  if (globalThis.RoNoteRoute) globalThis.RoNoteRoute.watch(mo, onTradesPage, { childList: true, subtree: true }, schedule);
  else mo.observe(document.documentElement, { childList: true, subtree: true });
  schedule();
})();
