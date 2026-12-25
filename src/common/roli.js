import { fetchWithTimeout } from './utils.js';
/**
 * ==========================================================================
 *  LE CATALOGUE ROLIMON'S
 * --------------------------------------------------------------------------
 *  Roblox ne publie qu'un chiffre : le RAP, moyenne des ventes recentes. Il
 *  se manipule (deux complices qui se revendent l'objet), et il ne dit rien
 *  de ce qu'un objet vaut REELLEMENT sur le marche du trade.
 *
 *  La « value » Rolimon's est ce chiffre-la : une cote fixee par une equipe
 *  communautaire, revisee regulierement. C'est elle que lit tout le monde,
 *  c'est donc elle qu'on met en avant : sans jamais cacher le RAP a cote,
 *  parce qu'une cote peut etre contestee et qu'un ecart franc entre les deux
 *  est une information en soi.
 *
 * --------------------------------------------------------------------------
 *  DEUX SOURCES, ET POURQUOI LES DEUX
 *
 *    v3  { assets: {...}, bundles: {...} }   2 405 assets + 160 bundles
 *    v1  { items:  {...} }                   2 514 assets
 *
 *  v3 est la source moderne : c'est la SEULE qui cote les bundles, donc la
 *  seule qui connaisse les visages depuis que Roblox les a convertis en
 *  bundles DynamicHead.
 *
 *  v1 est reste sur l'ancien monde : il cote encore les 158 visages sous leur
 *  ANCIEN identifiant d'asset, ceux que v3 a retires.
 *
 *  Ces 158 asset-la sont exactement le pont dont on a besoin :
 *
 *      v3.bundles[160001924154932] = ["The Dog Whisperer", "DW", 64766, 55000, …]
 *      v1.items  [34764447]        = ["The Dog Whisperer", "DW", 64766, 55000, …]
 *
 *  Meme nom, meme cote. On rapproche donc les deux par le nom, en ne
 *  considerant QUE les assets presents dans v1 et absents de v3 : sur les 160
 *  bundles cotes, 158 trouvent leur ancien visage, zero ambiguite. (Restreindre
 *  au « v1 seul » est ce qui evite le piege « Zip It! », qui existe en visage
 *  24126147 ET en chapeau 100931472.)
 *
 *  Ce pont sert partout :
 *    - la VIGNETTE d'un visage : l'image plate de l'ancien visage, celle que
 *      tout le monde reconnait, plutot que le rendu de tete du bundle ;
 *    - le PORTEFEUILLE : savoir qu'un asset compte par Rolimon's et un bundle
 *      possede sur Roblox sont le meme objet (voir portfolio.js).
 * ==========================================================================
 */
import { B } from './shim.js';

const V3 = 'https://api.rolimons.com/items/v3/itemdetails';
const V1 = 'https://api.rolimons.com/items/v1/itemdetails';

const KEY = 'roli';
const KEY_CHANGES = 'roliChanges';
export const CACHE_VERSION = 4;

// Fraicheur de la table. Une revision de cote chez Rolimon's se voyait
// jusqu'a 3 h plus tard dans les trades. 1er dec. : 15 -> 5 min, les alertes de
// revaluation arrivaient trop tard ; 24 appels par heure pour deux tables (Rolimon's
// garde lui-meme sa reponse ~1 min), loin de sa limite.
const TTL = 5 * 60 * 1000;
const VERY_STALE = 24 * 60 * 60 * 1000;   // au-dela, on ne filtre plus dessus
const CHANGE_WINDOW = 7 * 24 * 60 * 60 * 1000;
const CHANGE_CAP = 4000;
const MIN_CHANGE_PCT = 3;

/* --------------------------- format d'une fiche ------------------------- */

/**
 * Une fiche normalisee, 8 colonnes, identique pour un asset et un bundle.
 * Un tableau plutot qu'un objet : 2 500 fiches en `storage.local`, la
 * difference se compte en centaines de kilo-octets.
 */
export const NAME = 0, ACRO = 1, RAP = 2, VALUE = 3, DEMAND = 4, TREND = 5, PROJ = 6, RARE = 7, RU = 8;   // RU : value RoUtility, posee seulement en mode « les deux »

/** `-1` chez Rolimon's = « non renseigne ». */
const num = (v) => (typeof v === 'number' && v > 0 ? v : 0);
const flag = (v) => (v === 1 ? 1 : 0);
const level = (v) => (typeof v === 'number' && v >= 0 ? v : -1);

/**
 * Les deux versions ne publient pas le meme nombre de colonnes :
 *   v1 (10) [nom, acro, rap, value, valueDefaut, demande, tendance, projete, hype, rare]
 *   v3  (9) [nom, acro, rap, value, valueDefaut, demande, tendance, projete,       rare]
 * v3 a laisse tomber « hype ». `rare` est donc en 9 chez v1 et en 8 chez v3 :
 * on lit la DERNIERE colonne, ce qui vaut pour les deux.
 */
export function normalizeEntry(d) {
  if (!Array.isArray(d) || d.length < 5) return null;
  const rap = num(d[2]);
  const value = num(d[3]);
  if (!rap && !value) return null;      // fiche vide : rien a en tirer
  return [
    String(d[0] ?? ''), String(d[1] ?? ''),
    rap, value,
    level(d[5]), level(d[6]), flag(d[7]), flag(d[d.length - 1])
  ];
}

/** Vue lisible d'une fiche. `noValue` = Rolimon's n'a pas cote l'objet. */
export function readEntry(entry) {
  if (!entry) return null;
  return {
    name: entry[NAME], acronym: entry[ACRO],
    rap: entry[RAP],
    // Convention de tout l'ecosysteme : sans cote publiee, on retombe sur le
    // RAP. `noValue` permet a l'interface de dire que c'est ce qui se passe :     // sur un objet « projected », le RAP est justement le chiffre gonfle.
    value: entry[VALUE] || entry[RAP],
    rawValue: entry[VALUE],
    demand: entry[DEMAND], trend: entry[TREND],
    projected: !!entry[PROJ], rare: !!entry[RARE],
    noValue: !entry[VALUE],
    ru: entry[RU] || 0
  };
}

export const DEMAND_LABEL = ['Terrible', 'Faible', 'Normale', 'Bonne', 'Élevée', 'Très élevée'];
export const TREND_LABEL  = ['En baisse', 'Instable', 'Stable', 'En hausse', 'Fluctuante'];

/* ------------------------------ le pont --------------------------------- */

/** Deux noms comparables : minuscules, sans accent, sans ponctuation. */
export function flatName(name) {
  return String(name ?? '')
    .normalize('NFD').replace(/\p{Mn}/gu, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * bundleId -> ancien assetId du visage, et l'inverse.
 *
 * On ne cherche le nom QUE parmi les assets que v1 cote encore et que v3 a
 * retires : ce sont, par construction, les objets migres vers un bundle. Un
 * nom partage avec un chapeau encore cote en v3 ne peut donc pas polluer.
 */
function buildFaceBridge(v3assets, v3bundles, v1assets) {
  const faceOf = {}, bundleOf = {};
  if (!v1assets) return { faceOf, bundleOf };

  const index = new Map();   // nom aplati -> [assetId]
  for (const id of Object.keys(v1assets)) {
    if (v3assets[id]) continue;                     // toujours cote comme asset : pas un migre
    const key = flatName(v1assets[id][NAME]);
    if (!key) continue;
    const list = index.get(key);
    if (list) list.push(id); else index.set(key, [id]);
  }

  for (const [bundleId, entry] of Object.entries(v3bundles)) {
    const hit = index.get(flatName(entry[NAME]));
    if (!hit || hit.length !== 1) continue;         // ambigu : on s'abstient
    faceOf[bundleId] = hit[0];
    bundleOf[hit[0]] = bundleId;
  }
  return { faceOf, bundleOf };
}

/* ------------------------------ analyse --------------------------------- */

/**
 * Transforme une reponse Rolimon's en tables exploitables.
 * Fonction pure, testee sur des reponses REELLES : c'est le seul moyen de
 * detecter qu'un renommage de champ cote Rolimon's vide la table.
 * @returns {{assets, bundles}|null} : null si la reponse est inutilisable.
 */
export function parseItems(json) {
  if (!json || typeof json !== 'object') return null;

  const read = (raw) => {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [id, d] of Object.entries(raw)) {
      const entry = normalizeEntry(d);
      if (entry) out[id] = entry;
    }
    return out;
  };

  // v3 : { assets, bundles }   v2/v1 : { items }   ancien : { item_details }
  const assets = read(json.assets ?? json.items ?? json.item_details);
  const bundles = read(json.bundles);

  // Une table vide est une panne, pas un resultat : on le fait remonter.
  if (!Object.keys(assets).length && !Object.keys(bundles).length) return null;
  return { assets, bundles };
}

/** Assemble les deux versions en une table unique, pont compris. */
export function mergeSources(v3, v1) {
  const assets = { ...(v3?.assets || {}) };
  const bundles = { ...(v3?.bundles || {}) };
  const v1assets = v1?.assets || null;

  // Les assets que v1 est seul a coter (les visages migres) restent
  // consultables : un trade peut encore designer un objet par son ancien id.
  if (v1assets) for (const [id, e] of Object.entries(v1assets)) if (!assets[id]) assets[id] = e;

  const { faceOf, bundleOf } = buildFaceBridge(v3?.assets || {}, bundles, v1assets);
  return { assets, bundles, faceOf, bundleOf };
}

/* ------------------------ revisions de cote ----------------------------- */

function pruneChanges(store) {
  const cutoff = Date.now() - CHANGE_WINDOW;
  return Object.fromEntries(
    Object.entries(store || {})
      .filter(([, c]) => (c?.at || 0) > cutoff)
      .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
      .slice(0, CHANGE_CAP)
  );
}

/** Cotes qui ont bouge entre deux rafraichissements. */
function diffValues(prev, next, prefix, at) {
  const out = {};
  if (!prev) return out;
  for (const [id, cur] of Object.entries(next)) {
    const old = prev[id];
    if (!old || !old[VALUE] || !cur[VALUE] || old[VALUE] === cur[VALUE]) continue;
    const pct = ((cur[VALUE] - old[VALUE]) / old[VALUE]) * 100;
    if (Math.abs(pct) < MIN_CHANGE_PCT) continue;
    out[prefix + id] = { from: old[VALUE], to: cur[VALUE], pct, at };
  }
  return out;
}

/* ------------------------------ chargement ------------------------------ */

async function fetchJson(url) {
  // La table fait ~300 Ko : on lui laisse un peu plus de temps qu'a un appel ordinaire.
  const r = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 30000);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

let mem = null;       // { ts, table } : evite de relire 300 Ko a chaque appel
let pending = null;   // chargement en cours, partage par les appels simultanes
let failed = null;    // { table, retryAt, delay } : dernier echec de Rolimon's

const RETRY_MIN = 5 * 60 * 1000;    // premier nouvel essai apres un echec
const RETRY_MAX = 30 * 60 * 1000;   // puis de plus en plus espaces, jusqu'a 30 min

const emptyCatalog = (ratio = 1.6) => ({
  assets: {}, bundles: {}, faceOf: {}, bundleOf: {},
  ts: 0, stale: false, veryStale: false, changes: {},
  basis: 'rap', ratio, count: 0, ready: false
});

/**
 * Contexte d'evaluation, servi depuis le cache tant qu'il est frais.
 *
 * `fast` (25 déc.) : pour AFFICHER. Une table de moins de 24 h est rendue tout de suite, et la neuve se
 * charge derrière ; son écriture (`roli`, `routility`) redessine les pages. Sans lui (alertes, Mass send,
 * portefeuille), on attend la table fraîche.
 *
 * @returns {{assets, bundles, faceOf, bundleOf, ts, stale, veryStale,
 *            changes, basis, ratio, count, ready}}
 *   stale : la table servie vient d'un cache perime (Rolimon's injoignable).
 *           On continue a s'en servir : mais on le DIT.
 */
export async function getCatalog(settings, { fast = false } = {}) {
  const ratio = Number(settings?.speculativeRatio) || 1.6;
  const basis = settings?.valueBasis || 'value';
  if (settings && settings.useRolimons === false) return emptyCatalog(ratio);

  if (mem && Date.now() - mem.ts < TTL) return withSource({ ...mem.table, basis, ratio }, settings, fast);
  // Rolimon's vient d'echouer : l'ancienne table sert jusqu'au prochain essai,
  // au lieu de relire 300 Ko et de retelecharger les deux tables a chaque passage.
  if (failed && Date.now() < failed.retryAt) {
    return failed.table.ready ? withSource({ ...failed.table, basis, ratio }, settings, fast) : { ...failed.table, ratio };
  }

  // Au reveil du service worker, la verification et le popup demandent la
  // table au meme instant : une seule lecture de 300 Ko, un seul telechargement.
  if (!pending) pending = loadCatalog().finally(() => { pending = null; });
  if (fast) {
    if (!mem) await readCached();
    if (mem && Date.now() - mem.ts < VERY_STALE) {
      pending.catch(() => {});           // personne ne l'attend ici
      return withSource({ ...mem.table, basis, ratio }, settings, true);
    }
  }
  const table = await pending;
  // Sans table, le calcul retombe sur le RAP : la base choisie n'a plus de sens.
  return table.ready ? withSource({ ...table, basis, ratio }, settings, fast) : { ...table, ratio };
}

/** La table gardée sur le disque, même périmée, en mémoire (`mem`) : un worker réveillé n'attend pas le réseau. */
async function readCached() {
  const got = await B.storage.local.get([KEY, KEY_CHANGES]), c = got[KEY];
  if (mem || c?.v !== CACHE_VERSION || !c.assets || !Object.keys(c.assets).length) return;
  mem = { ts: c.ts, table: {
    assets: c.assets, bundles: c.bundles, faceOf: c.faceOf, bundleOf: c.bundleOf, ts: c.ts, stale: false, veryStale: false,
    changes: pruneChanges(got[KEY_CHANGES]), count: Object.keys(c.assets).length + Object.keys(c.bundles).length, ready: true } };
}

async function loadCatalog() {
  const now = Date.now();
  const got = await B.storage.local.get([KEY, KEY_CHANGES]);
  const cached = got[KEY];
  let changes = pruneChanges(got[KEY_CHANGES]);

  // Une table ecrite par une version anterieure peut etre vide ou mal formee :
  // on ne la reutilise que si elle porte la version courante et contient des cotes.
  const usable = cached?.v === CACHE_VERSION && cached.assets && Object.keys(cached.assets).length > 0;

  const wrap = (t, ts, stale) => ({
    assets: t.assets, bundles: t.bundles, faceOf: t.faceOf, bundleOf: t.bundleOf,
    ts, stale, veryStale: stale && (now - ts) > VERY_STALE,
    changes,
    count: Object.keys(t.assets).length + Object.keys(t.bundles).length,
    ready: true
  });

  if (usable && (now - cached.ts) < TTL) {
    const table = wrap(cached, cached.ts, false);
    // Le cache memoire vieillit avec la TABLE, pas avec le moment de la
    // lecture : sinon une table de 2 h 59 restait servie 3 h de plus.
    mem = { ts: cached.ts, table };
    return table;
  }

  try {
    // Les deux versions en parallele : v3 fait autorite, v1 n'apporte que le
    // pont des visages. Si v1 manque, on perd le pont, pas les cotes.
    const [r3, r1] = await Promise.allSettled([fetchJson(V3), fetchJson(V1)]);
    const v3 = r3.status === 'fulfilled' ? parseItems(r3.value) : null;
    const v1 = r1.status === 'fulfilled' ? parseItems(r1.value) : null;
    if (!v3 && !v1) throw new Error('aucune source de cotes exploitable');

    const table = mergeSources(v3 || { assets: {}, bundles: {} }, v1);
    const at = Date.now();
    changes = pruneChanges({
      ...changes,
      ...diffValues(cached?.assets, table.assets, 'a:', at),
      ...diffValues(cached?.bundles, table.bundles, 'b:', at)
    });

    // En mémoire AVANT l'écriture : elle réveille les pages, qui redemandent aussitôt.
    const out = wrap(table, at, false);
    mem = { ts: at, table: out };
    failed = null;
    await B.storage.local.set({
      [KEY]: { v: CACHE_VERSION, ts: at, ...table },
      [KEY_CHANGES]: changes
    });
    // Tables ecrites par les versions <= 2.0 : ~200 Ko qui ne servent plus.
    await B.storage.local.remove?.(['rolimons', 'rolimonsChanges']);
    return out;
  } catch (e) {
    console.debug("[RoNote] Rolimon's indisponible:", e?.message || e);
    const table = usable ? wrap(cached, cached.ts, true) : { ...emptyCatalog(), stale: true, veryStale: true };
    const delay = failed ? Math.min(RETRY_MAX, failed.delay * 2) : RETRY_MIN;
    failed = { table, delay, retryAt: Date.now() + delay };
    return table;
  }
}

/* ------------------------- values RoUtility ---------------------------- */

/*
 *  Réglage `valueSource` (désactivé par défaut) :
 *    'rolimons'  : Rolimon's seul ;
 *    'routility' : la value RoUtility remplace celle de Rolimon's quand RoUtility la cote ;
 *    'both'      : la value Rolimon's reste le chiffre de calcul, la value RoUtility est
 *                  posee a cote (colonne RU) et chaque vue l'affiche en second.
 *  RoUtility publie { values: { assetId: value } } (CORS ouvert). Les visages
 *  en bundle sont retrouvés par leur ancien asset (le pont faceOf).
 *  Noms, RAP, projected, demande : restent ceux de Rolimon's.
 */
const RU_URL = 'https://routility.io/api/public/values';
const RU_KEY = 'routility';
let ruMem = null;        // { ts, values }
let ruPending = null;
let ruOverlay = null;    // { key, table } : la table recalculée une fois par rafraîchissement
let ruError = '';        // la dernière panne, montrée dans les réglages
const RU_CHANGES = 'routilityChanges';

/** Les values RoUtility qui ont bougé (≥ 3 %), au format des révisions Rolimon's, clés `a:assetId`. */
export function diffRu(prev, next, at) {
  const out = {};
  if (!prev) return out;
  for (const [id, v] of Object.entries(next || {})) {
    const from = num(prev[id]), to = num(v);
    if (!from || !to || from === to) continue;
    const pct = ((to - from) / from) * 100;
    if (Math.abs(pct) >= MIN_CHANGE_PCT) out['a:' + id] = { from, to, pct, at };
  }
  return out;
}

/**
 * Les dernières révisions de values, pour l'onglet Value changes. `routility` : relit RoUtility si sa
 * table a vieilli (seulement si la permission routility.io est accordée, sinon `off`).
 */
export async function valueChanges(source, settings) {
  if (source === 'routility') {
    const allowed = await B.permissions?.contains?.({ origins: ['https://routility.io/*'] }).catch(() => false);
    if (!allowed) return { off: true };
    if (!ruPending) ruPending = loadRoutility().finally(() => { ruPending = null; });
    const ru = await ruPending;
    const changes = pruneChanges((await B.storage.local.get(RU_CHANGES))[RU_CHANGES]);
    return { changes, ts: ru.ts, error: ruError || null };
  }
  const cat = await getCatalog(settings);
  return { changes: cat.changes || {}, ts: cat.ts, off: settings?.useRolimons === false };
}

async function loadRoutility() {
  const now = Date.now();
  if (!ruMem) ruMem = (await B.storage.local.get(RU_KEY))[RU_KEY] || null;
  if (ruMem && now - ruMem.ts < TTL) return ruMem;
  try {
    const values = (await fetchJson(RU_URL))?.values;
    if (!values || typeof values !== 'object' || !Object.keys(values).length) throw new Error('réponse vide');
    // 1er déc. : comme pour Rolimon's, les values qui ont bougé depuis la lecture précédente (onglet Value changes).
    const changes = pruneChanges({ ...(await B.storage.local.get(RU_CHANGES))[RU_CHANGES], ...diffRu(ruMem?.values, values, now) });
    ruMem = { ts: now, values };
    ruError = '';
    await B.storage.local.set({ [RU_KEY]: ruMem, [RU_CHANGES]: changes });
  } catch (e) {
    console.debug('[RoNote] RoUtility indisponible:', e?.message || e);
    ruError = String(e?.message || e);
    // On garde l'ancienne table, et on ne réessaie pas avant 5 min.
    ruMem = { ts: now - TTL + RETRY_MIN, values: ruMem?.values || {} };
  }
  return ruMem;
}

/** Fonction pure : la table Rolimon's avec les values RoUtility appliquées selon `mode`. */
export function applyRoutility(table, values, mode) {
  const pick = (entry, assetId) => {
    const v = num(values?.[assetId]);
    if (!v) return entry;
    const e = entry.slice();
    if (mode === 'both') e[RU] = v; else e[VALUE] = v;
    return e;
  };
  const assets = {}, bundles = {};
  for (const [id, e] of Object.entries(table.assets || {})) assets[id] = pick(e, id);
  for (const [id, e] of Object.entries(table.bundles || {})) bundles[id] = pick(e, table.faceOf?.[id] || id);
  return { ...table, assets, bundles, ru: mode === 'both' };
}

async function withSource(table, settings, fast = false) {
  const mode = settings?.valueSource;
  if (!table.ready || (mode !== 'routility' && mode !== 'both')) return table;
  if (!ruPending) ruPending = loadRoutility().finally(() => { ruPending = null; });
  if (fast && !ruMem) ruMem = (await B.storage.local.get(RU_KEY))[RU_KEY] || null;
  const ru = fast && ruMem ? ruMem : await ruPending;
  const key = `${mode}|${table.ts}|${ru.ts}`;
  if (ruOverlay?.key !== key) ruOverlay = { key, table: applyRoutility(table, ru.values, mode) };
  return { ...ruOverlay.table, basis: table.basis, ratio: table.ratio,
    ruCount: Object.keys(ru.values || {}).length, ruTs: ru.ts, ruError };
}

export const BASIS_SHORT = { value: 'Value', rap: 'RAP', prudent: 'Prudent' };
