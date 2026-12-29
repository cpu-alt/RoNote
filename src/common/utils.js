import { t, locale } from './i18n.js';

/** « 2.18.10 » plus récente que « 2.18.9 » : comparaison chiffre à chiffre, pas en texte. */
export function isNewer(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

/**
 * LES NOMBRES S'ECRIVENT COMME ROBLOX LES ECRIT : 1,836,950, virgule pour
 * les milliers, point pour la decimale, quelle que soit la langue. Le format
 * francais (espaces fines) ressortait avec des espaces tantot larges, tantot
 * doubles selon la police, et jurait avec les nombres de la page juste a cote.
 */
const NUM_LOCALE = 'en-US';
// Un `toLocaleString` avec options recree son formateur a chaque appel : les
// cartes en formatent des dizaines par rendu, on garde donc les deux utiles.
const FORMATS = [0, 1].map(max => new Intl.NumberFormat(NUM_LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: max }));
const FULL = new Intl.NumberFormat(NUM_LOCALE);
const nf = (n, max) => FORMATS[max].format(Number(n));
/**
 * Nombre compact : 1,5k · 24k · 2,4M. Le separateur decimal est celui de la
 * langue : un « 1.5k » au milieu de nombres ecrits « 1 500 » se voit.
 */
export function fmtNum(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return 'N/A';
  const a = Math.abs(n);
  if (a >= 1_000_000) return nf(n / 1_000_000, a >= 10_000_000 ? 0 : 1) + 'M';
  if (a >= 1_000)     return nf(n / 1_000, a >= 10_000 ? 0 : 1) + 'k';
  return String(Math.round(n));
}

/**
 * Pourcentage signe : +12,4% · −93% · +3 482%. Une decimale en dessous de
 * 100 %, aucune au-dela : « +3482.1% » se lit mal et la decimale n'y apporte
 * rien. Meme signe moins que fmtSigned (« − », pas « - »).
 */
export function fmtPct(p) {
  if (p === null || p === undefined || !Number.isFinite(p)) return 'N/A';
  const a = Math.abs(p);
  const body = nf(a, a >= 100 ? 0 : 1);
  return (p < 0 ? '−' : p > 0 ? '+' : '') + body + '%';
}

export function timeAgo(iso) {
  const at = typeof iso === 'number' ? iso : Date.parse(iso);
  if (!at) return '';
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 60) return t('il y a {n}s', { n: Math.floor(s) });
  if (s < 3600) return t('il y a {n} min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('il y a {n} h', { n: Math.floor(s / 3600) });
  return t('il y a {n} j', { n: Math.floor(s / 86400) });
}

/** Delai restant : « dans 3 h ». Vide si la date est passee. */
export function timeUntil(iso) {
  const at = typeof iso === 'number' ? iso : Date.parse(iso);
  if (!at) return '';
  const s = (at - Date.now()) / 1000;
  if (s <= 0) return '';
  if (s < 3600) return t('dans {n} min', { n: Math.max(1, Math.floor(s / 60)) });
  if (s < 86400) return t('dans {n} h', { n: Math.floor(s / 3600) });
  return t('dans {n} j', { n: Math.floor(s / 86400) });
}

/** "23:00" -> 1380 */
function hm(str) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || '').trim());
  if (!m) return null;
  return (+m[1]) * 60 + (+m[2]);
}

/** Gere aussi les plages qui passent minuit (23:00 -> 08:00). */
export function inQuietHours(qh, date = new Date()) {
  if (!qh?.enabled) return false;
  const start = hm(qh.start), end = hm(qh.end);
  if (start === null || end === null) return false;
  const cur = date.getHours() * 60 + date.getMinutes();
  return start <= end ? (cur >= start && cur < end) : (cur >= start || cur < end);
}

export function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
/** Le résultat de `p`, ou `fallback` s'il échoue ou tarde plus de `ms`. */
export const within = (p, ms, fallback = null) => {
  let timer;
  return Promise.race([Promise.resolve(p).catch(() => fallback), new Promise(r => { timer = setTimeout(r, ms, fallback); })])
    .finally(() => clearTimeout(timer));
};

/**
 * JSON aux clés triées, pour COMPARER une valeur en mémoire à sa copie rangée. Chrome et Brave rendent les objets
 * de `storage` avec leurs clés dans l'ordre alphabétique ; en mémoire elles gardent l'ordre d'insertion (un id de
 * trade dépasse 2^32 : ce n'est pas un indice). Un JSON.stringify direct les voyait donc toujours différentes,
 * et « n'écrire que si ça change » réécrivait tout à chaque passage (mesuré dans Brave le 13 déc.).
 */
const sorted = (v) => (Array.isArray(v) ? v.map(sorted)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v);
export const stableJson = (v) => JSON.stringify(sorted(v));

/**
 * Les `cap` entrees les plus recentes d'un objet `{ cle: { at, … } }`. Toutes
 * les petites tables gardees en stockage (trades captes, fiches de joueurs,
 * historiques) se taillent ainsi avant d'etre reecrites.
 */
export function newestEntries(obj, cap) {
  return Object.fromEntries(Object.entries(obj || {})
    .sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0))
    .slice(0, cap));
}

/** Traite `list` avec au plus `limit` taches en meme temps, dans l'ordre de depart. */
export async function eachLimit(list, limit, fn) {
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      await fn(list[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, list.length)) }, worker));
}

/**
 * File d'attente : les taches passees a la fonction rendue s'executent l'une
 * apres l'autre, meme lancees en meme temps. Deux « lire, modifier, ecrire »
 * sur la meme cle de stockage ne s'ecrasent plus.
 */
export function serialQueue() {
  let tail = Promise.resolve();
  return (fn) => {
    const run = tail.then(fn);
    tail = run.catch(() => {});
    return run;
  };
}

/**
 * fetch avec delai maximal. Sans lui, un appel que Roblox ou Rolimon's ne
 * terminait jamais gardait le cycle de verification ouvert indefiniment : et
 * son verrou avec : plus aucune notification jusqu'au redemarrage du worker.
 */
// AbortSignal.timeout (Chrome 103, Firefox 100) reste armé pendant la lecture du corps (res.json()) : l'ancienne
// minuterie s'arrêtait aux en-têtes, une réponse coupée en route pouvait encore bloquer le cycle.
export function fetchWithTimeout(url, init = {}, ms = 20000) {
  const limit = AbortSignal.timeout(ms);
  return fetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, limit]) : limit });
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** Nombre complet, separateurs francais : 1 836 950. */
export function fmtFull(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return 'N/A';
  return FULL.format(Math.round(Number(n)));
}

/** Ecart signe, toujours avec son signe : +12,4k / -3 200. */
export function fmtSigned(n, full = false) {
  const v = Number(n) || 0;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + (full ? fmtFull(Math.abs(v)) : fmtNum(Math.abs(v)));
}

/** Un releve sans date vaut mieux affiche « : » qu'en « Invalid Date ». */
export const fmtDate = (ms) =>
  Number.isFinite(Number(ms)) && Number(ms) > 0
    ? new Date(Number(ms)).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: '2-digit' })
    : 'N/A';

/** Signe du ton a appliquer : win / loss / even. */
export const toneOf = (n, dead = 0) =>
  (n > dead ? 'win' : n < -dead ? 'loss' : 'even');

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/* « Mon année » (src/wrapped/) : ici pour que le popup ne charge pas ses calculs. */
/** En janvier, c'est encore l'année qui vient de finir qu'on raconte. */
export const yearOf = (now = new Date()) => now.getFullYear() - (now.getMonth() === 0 ? 1 : 0);
/** La bannière de l'accueil : décembre et janvier. */
export const inSeason = (now = new Date()) => now.getMonth() === 11 || now.getMonth() === 0;
