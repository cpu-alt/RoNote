/**
 * ==========================================================================
 *  MISE À JOUR DISPONIBLE (4 déc.)
 * --------------------------------------------------------------------------
 *  Installé depuis un store, RoNote se met à jour tout seul… mais le
 *  navigateur attend que l'extension soit au repos pour l'appliquer : tant
 *  qu'un onglet Roblox ou le popup est ouvert, l'ancienne version reste.
 *  On le dit, avec un bouton « Installer maintenant » (runtime.reload).
 *
 *    store (Chrome, Edge, Firefox) : `onUpdateAvailable` = la nouvelle
 *      version est téléchargée et attend ; `requestUpdateCheck` (Chrome)
 *      la fait chercher sans attendre le passage du navigateur (au plus
 *      une fois par heure : le navigateur répond « throttled » sinon).
 *    zip GitHub (mode développeur) : rien ne se met à jour tout seul. On lit
 *      la dernière release publique (api.github.com, au plus toutes les 6 h,
 *      aucune donnée envoyée) et on propose de la télécharger.
 *
 *  `updateInfo` en storage.local : { version, ready, manual, url, at }.
 * ==========================================================================
 */
import { B, safe } from '../common/shim.js';
import { isNewer } from '../common/changelog.js';

export const KEY = 'updateInfo';
export const RELEASES_API = 'https://api.github.com/repos/cpu-alt/RoNote/releases/latest';
export const RELEASES_PAGE = 'https://github.com/cpu-alt/RoNote/releases/latest';
const STORE_EVERY = 60 * 60e3;
const GITHUB_EVERY = 6 * 60 * 60e3;
const LAST = 'updateCheckedAt';

const current = () => B.runtime.getManifest().version;

async function save(info) {
  if (!info) { await B.storage.local.remove(KEY); return null; }
  await B.storage.local.set({ [KEY]: info });
  return info;
}

/** Ce que le popup affiche ; une info périmée (version déjà installée) s'efface. */
export async function updateInfo() {
  const info = (await B.storage.local.get(KEY))?.[KEY] || null;
  if (info && !isNewer(info.version, current())) return save(null);
  return info;
}

/** Le navigateur a téléchargé la nouvelle version : elle n'attend plus qu'un redémarrage de l'extension. */
export function onUpdateAvailable(details) {
  const v = String(details?.version || '');
  if (v && isNewer(v, current())) return save({ version: v, ready: true, manual: false, url: null, at: Date.now() });
  return null;
}

/** Zip GitHub ou dossier chargé à la main : pas de mise à jour automatique. */
async function isManualInstall() {
  const self = await safe(() => B.management?.getSelf?.(), null);
  return self?.installType === 'development';
}

/**
 * Cherche une version plus récente. `force` passe outre le délai entre deux
 * recherches (le bouton du popup). Renvoie l'info à afficher, ou null.
 */
export async function checkForUpdate({ force = false, now = Date.now(), fetcher = globalThis.fetch } = {}) {
  const known = await updateInfo();
  if (known?.ready) return known;
  const last = (await B.storage.local.get(LAST))?.[LAST] || 0;
  const manual = await isManualInstall();
  if (!force && now - last < (manual ? GITHUB_EVERY : STORE_EVERY)) return known;
  await B.storage.local.set({ [LAST]: now });

  if (manual) {
    try {
      const r = await fetcher(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' }, credentials: 'omit', cache: 'no-store' });
      if (!r.ok) return known;
      const j = await r.json();
      const v = String(j?.tag_name || '').replace(/^v/i, '');
      if (/^\d+\.\d+\.\d+$/.test(v) && isNewer(v, current())) {
        return save({ version: v, ready: false, manual: true, url: String(j.html_url || RELEASES_PAGE), at: now });
      }
    } catch { /* hors ligne : on réessaiera */ }
    return known;
  }
  if (typeof B.runtime.requestUpdateCheck !== 'function') return known;   // Firefox : onUpdateAvailable suffit
  const res = await safe(() => B.runtime.requestUpdateCheck(), null);
  // Chrome rend { status, version } (promesse) ; les anciennes versions passaient un tableau au rappel.
  const status = res?.status ?? res?.[0];
  const version = res?.version ?? res?.[1]?.version;
  if (status === 'update_available' && version && isNewer(version, current())) {
    return save({ version: String(version), ready: false, manual: false, url: null, at: now });
  }
  return known;
}

/** « Installer maintenant » : redémarre l'extension sur la version téléchargée. */
export async function installNow() {
  const info = await updateInfo();
  if (!info) return { error: 'none' };
  if (info.manual) {
    await safe(() => B.tabs.create({ url: info.url || RELEASES_PAGE }));
    return { opened: true };
  }
  if (!info.ready) {
    // Encore en téléchargement : une nouvelle recherche le relance, l'événement suivra.
    await checkForUpdate({ force: true });
    return { pending: true };
  }
  setTimeout(() => B.runtime.reload(), 150);   // laisse la réponse partir avant le redémarrage
  return { reloading: true };
}
