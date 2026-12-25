// Petite couche de compatibilite Chrome / Firefox / Edge.
// Chrome MV3 expose `chrome` (promises), Firefox expose `browser` (promises) + `chrome` (callbacks).
export const B = globalThis.browser ?? globalThis.chrome;

export const HAS_OFFSCREEN = !!(globalThis.chrome && chrome.offscreen);
export const IS_FIREFOX = typeof globalThis.browser !== 'undefined'
  && typeof globalThis.browser.runtime?.getBrowserInfo === 'function';

/**
 * Firefox 140+ : ce que l'option va envoyer, à joindre à `permissions.request` (déclaré « optional » dans
 * manifest.firefox.json). Ailleurs la clé est inconnue et ferait échouer la demande : rien. Sans await : le geste se perdrait.
 */
export const dataConsent = (...types) => (IS_FIREFOX && Number(/Firefox\/(\d+)/.exec(navigator.userAgent)?.[1]) >= 140 ? { data_collection: types } : {});

/** Certaines APIs (notifications avec boutons, requireInteraction) n'existent pas partout. */
export async function safe(fn, fallback = null) {
  try { return await fn(); } catch (e) { console.debug('[RoNote] safe():', e?.message || e); return fallback; }
}
