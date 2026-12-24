/**
 * ==========================================================================
 *  ROUTILITY SANS PUBS (24 décembre)
 * --------------------------------------------------------------------------
 *  Injecté par le service worker (monde MAIN, tout début du chargement) si le
 *  réglage `routilityAdFree` est actif et l'accès à routility.io accordé.
 *  Le site prévoit lui-même le cas « pubs bloquées » (`nitroAdsBlocked`) : ses
 *  emplacements ne sont alors pas dessinés, sans trou. On pose ce drapeau, et
 *  `__ruAds`, sa fonction qui télécharge la régie NitroPay, ne fait plus rien.
 * ==========================================================================
 */
(() => {
  const noop = () => {};
  const fix = (name, value) => {
    try { Object.defineProperty(window, name, { configurable: false, get: () => value, set: noop }); } catch { /* déjà figé */ }
  };
  fix('nitroAdsBlocked', true);
  fix('__ruAds', noop);
  fix('nitroAds', Object.freeze({ createAd: () => new Promise(noop), addUserToken: noop, navigate: noop, queue: [], loaded: false }));
})();
