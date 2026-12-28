/**
 * ==========================================================================
 *  NEURONAL : CE QUE LE RÉSEAU SAIT D'UN JOUEUR OU D'UN OBJET
 * --------------------------------------------------------------------------
 *  Lu à l'ouverture d'une fiche du popup (joueur ou objet), et seulement si
 *  l'option `neuronalLookup` est cochée ET que la permission optionnelle sur
 *  neuronal.live est accordée. Sinon, rien ne part.
 *
 *  La route /ext/v1 du bot (Neuronal, 18qbf) ne fait que LIRE sa base : aucun
 *  joueur n'entre dans le réseau parce qu'on l'a regardé. Seul l'identifiant
 *  demandé voyage, sans cookie (`credentials: 'omit'`). L'en-tête `X-RoNote`
 *  est exigé par la garde du site, qui limite sans jamais bannir.
 *
 *  LE MOINS DE REQUÊTES POSSIBLE
 *  - Une fiche n'est lue qu'au clic, jamais en avance.
 *  - Les réponses sont gardées comme le serveur les garde (10 min pour un
 *    joueur ou un objet connu, 30 min pour un inconnu, 1 min pour un échec),
 *    dans `storage.session` : le service worker s'endort après 30 s sans
 *    rien faire, un cache en mémoire seule repartait vide à chaque réveil.
 *    `storage.session` vit jusqu'à la fermeture du navigateur, sans disque.
 *  - Deux ouvertures de la même fiche pendant la lecture partagent la requête.
 * ==========================================================================
 */
import { B, IS_FIREFOX } from '../common/shim.js';
import { NEURONAL } from '../common/defaults.js';
import { premiumHeaders, premiumRetry } from './premium.js';

const KNOWN_MS = 10 * 60e3;
const UNKNOWN_MS = 30 * 60e3;
const FAIL_MS = 60e3;
const LOCKED_MS = 15e3;      // réservé aux abonnés : relu vite après une connexion ailleurs
const STORE_KEY = 'neuronalCache';
const STORE_MAX = 300;
const pending = new Map();   // 'player:123' -> Promise de la lecture en cours
let memo = null;             // { 'player:123': { until, value } }, copie de storage.session

/**
 * LES LIMITES DE NEURONAL SUR /ext/ (09b_garde_web.py, ronote_garde) : 30 requêtes par minute et par IP,
 * 200 fiches différentes par heure et par IP, 60 par minute et par abonné. Au-delà : 429 avec
 * Retry-After (10 s, ou 10 min pour les fiches), jamais de bannissement. Sans compteur ici, les
 * décorations des pages Roblox (projected) pouvaient tout prendre, et l'onglet ouvert ensuite tombait
 * sur « Trop de demandes ». On compte donc avant d'envoyer : les décorations s'arrêtent à RATE_LOW pour
 * laisser de la marge à ce que l'utilisateur ouvre, et après un 429 plus rien ne part avant la fin de
 * la pause annoncée. Compteur en mémoire : un worker réveillé repart de zéro, au pire un refus de plus.
 */
const RATE_WIN = 60e3, RATE_MAX = 28, RATE_LOW = 20;
let rateSent = [], ratePausedUntil = 0;
/** La requête peut-elle partir ? `low` : une décoration de page, qui cède la place. Exporté pour le test. */
export function rateBudget(low = false, now = Date.now()) {
  if (now < ratePausedUntil) return false;
  rateSent = rateSent.filter(t => now - t < RATE_WIN);
  if (rateSent.length >= (low ? RATE_LOW : RATE_MAX)) return false;
  rateSent.push(now);
  return true;
}
/** Neuronal a dit 429 : plus rien jusqu'à la fin de la pause qu'il annonce (une minute s'il ne dit rien). */
export function ratePause(res, now = Date.now()) {
  ratePausedUntil = now + Math.min(900, Number(res?.headers?.get?.('retry-after')) || 60) * 1000;
}
/** Remise à zéro, pour les tests. */
export function rateReset() { rateSent = []; ratePausedUntil = 0; }

async function cache() {
  if (memo) return memo;
  const got = await B.storage.session?.get(STORE_KEY).catch(() => null);
  memo = got?.[STORE_KEY] || {};
  return memo;
}

// Les grandes listes (Profils : jusqu'à 140 ko ; Deals) ne vont pas dans storage.session :
// chaque écriture y recopie TOUT le cache. Gardées en mémoire seulement ; un worker
// réveillé les relit, et le cache HTTP du navigateur (ETag → 304) rend ça presque gratuit.
// Best prices (tous les limiteds) et Deals par période en font partie : ils y étaient réécrits chaque minute.
const VOLATILE = /^(profiles:|deals\d*$|demand$|bestprices$|tracked$)/;

/** Ce qui est déjà en mémoire pour `key` (même périmé), sans requête : le sommaire Premium du popup. */
export async function neuronalPeek(key) { return (await cache())[key]?.value || null; }

async function remember(key, value, ttl) {
  if (value?.limited) return;   // le compteur (rateBudget) refuse déjà sans réseau pendant la pause : rien à garder
  const m = await cache();
  m[key] = { until: Date.now() + ttl, value };
  if (VOLATILE.test(key)) return;
  const keys = Object.keys(m);
  if (keys.length > STORE_MAX) {
    const now = Date.now();
    for (const k of keys) if (m[k].until <= now) delete m[k];
    for (const k of Object.keys(m).slice(0, Math.max(0, Object.keys(m).length - STORE_MAX))) delete m[k];
  }
  await persist(m);
}

function persist(m) {
  const kept = {};
  for (const k in m) if (!VOLATILE.test(k)) kept[k] = m[k];
  return B.storage.session?.set({ [STORE_KEY]: kept }).catch(() => {});
}

async function forget(keys) {
  const m = await cache();
  let hit = false;
  for (const k of keys) if (k in m) { delete m[k]; hit = true; }
  if (hit) await persist(m);
}

async function fetchOne(kind, id, path = `${kind}/${id}`, retried = false) {
  // Les projected décorent les pages : priorité basse. Un nouvel essai après 401 est déjà compté.
  if (!retried && !rateBudget(kind === 'projected')) return { limited: true };
  try {
    const res = await fetch(NEURONAL.api + path, { signal: AbortSignal.timeout(15000),
      // RoNote premium (premium.js) : le jeton de l'abonné, que Neuronal vérifie à chaque appel.
      // La table de demande est la même pour tous : elle part sans jeton.
      headers: { 'X-RoNote': B.runtime.getManifest?.().version || '1', ...(path === 'demand' ? {} : await premiumHeaders()) },
      credentials: 'omit',
      // Revalidées (ETag → 304) : le cache HTTP gardait la table de demande 1 h après un changement du
      // serveur, et une fiche oubliée (trade arrivé, `forget`) revenait de lui, périmée, pendant 10 à 30 min.
      // Le TTL de RoNote reste celui qui décide quand demander : ceci ne coûte qu'un 304.
      ...(path === 'demand' || kind === 'player' || kind === 'item' ? { cache: 'no-cache' } : {})
    });
    // 401 / 403 : réservé aux abonnés (pas connecté, plus d'abonnement, compte Roblox à vérifier).
    if (res.status === 401 || res.status === 403) {
      const body = await res.json().catch(() => ({}));
      if (res.status === 401 && !retried && await premiumRetry(body.error)) return fetchOne(kind, id, path, true);
      return { locked: body.error || 'login', subscribeUrl: body.subscribe_url || '', needs: body.needs || [] };
    }
    // 404 : la route n'est pas encore déployée sur le site ; 503 : elle y est, coupée.
    if (res.status === 404 || res.status === 503) return { unavailable: true };
    if (res.status === 429) { ratePause(res); return { limited: true }; }
    if (!res.ok) return { error: 'HTTP ' + res.status };
    return { data: await res.json() };
  } catch (e) {
    return { error: String(e?.message || e) };
  }
}

/**
 * Les items surveillés (18 nov.) : le filtre Profile discovery « RoNote » du membre sur Discord, lu ou
 * écrit tel quel (jamais gardé : c'est un réglage, il doit être juste). `set` : { items: [ids], side }.
 */
export async function neuronalWatch(set = null, retried = false) {
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  if (!granted) return { off: true };
  if (!set) return fetchOne('watch', 0, 'watch');
  if (!retried && !rateBudget()) return { limited: true };
  try {
    const res = await fetch(NEURONAL.api + 'watch', { signal: AbortSignal.timeout(15000),
      method: 'POST', credentials: 'omit',
      headers: { 'Content-Type': 'application/json', 'X-RoNote': B.runtime.getManifest?.().version || '1', ...(await premiumHeaders()) },
      body: JSON.stringify({ items: (set.items || []).slice(0, 20).map(Number).filter(Boolean), side: set.side || 'any' })
    });
    if (res.status === 401 && !retried) {
      const body = await res.json().catch(() => ({}));
      if (await premiumRetry(body.error)) return neuronalWatch(set, true);
      return { locked: body.error || 'login' };
    }
    if (res.status === 403) return { locked: (await res.json().catch(() => ({}))).error || 'subscribe' };
    if (res.status === 409) return { full: true };
    if (!res.ok) return { error: 'HTTP ' + res.status };
    return { data: await res.json() };
  } catch (e) {
    return { error: String(e?.message || e) };
  }
}

/**
 * Tracker (26 déc.) : les comptes suivis du membre Elite. `set` null → l'état (gardé 1 min) ; sinon { do: 'add', player },
 * { do: 'remove', id } ou { do: 'pref', id, key, on }, et la réponse est le nouvel état. `refused` : la raison du serveur.
 */
export async function neuronalTracked(set = null, retried = false) {
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  if (!granted) return { off: true };
  if (!set) {
    const hit = (await cache()).tracked;
    if (hit && hit.until > Date.now()) return hit.value;
    const value = await fetchOne('tracked', 0, 'tracked');
    await remember('tracked', value, value.data ? 60e3 : value.locked ? LOCKED_MS : 10e3);
    return value;
  }
  if (!retried && !rateBudget()) return { limited: true };
  try {
    // L'ajout lit le compte et son inventaire chez Roblox : plus long que les autres.
    const res = await fetch(NEURONAL.api + 'tracked', { signal: AbortSignal.timeout(45000), method: 'POST', credentials: 'omit',
      headers: { 'Content-Type': 'application/json', 'X-RoNote': B.runtime.getManifest?.().version || '1', ...(await premiumHeaders()) },
      body: JSON.stringify(set) });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401 && !retried && await premiumRetry(body.error)) return neuronalTracked(set, true);
    if (res.status === 401 || res.status === 403) return { locked: body.error || 'login', subscribeUrl: body.subscribe_url || '' };
    if (!res.ok) { if (res.status === 429 && !body.error) ratePause(res); return { refused: body.error || 'busy' }; }
    await remember('tracked', { data: body }, 60e3);
    return { data: body };
  } catch (e) {
    await forget(['tracked']);   // réponse perdue : l'action a pu passer, l'état est à relire
    return { error: String(e?.message || e) };
  }
}

/**
 * RoOp dans le chat de Roblox (29 nov.) : `text` null → les commandes (GET), sinon la commande rejouée
 * par Neuronal (POST). Premium : Neuronal refuse sans accès, la réponse le dit (`locked`).
 */
export async function neuronalRoop(text = null, retried = false) {
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  if (!granted) return { off: true };
  if (text == null) return fetchOne('roop', 0, 'roop');
  if (!retried && !rateBudget()) return { limited: true };
  try {
    const res = await fetch(NEURONAL.api + 'roop', { signal: AbortSignal.timeout(15000),
      method: 'POST', credentials: 'omit',
      headers: { 'Content-Type': 'application/json', 'X-RoNote': B.runtime.getManifest?.().version || '1', ...(await premiumHeaders()) },
      body: JSON.stringify({ text: String(text).slice(0, 300) })
    });
    if (res.status === 401 || res.status === 403) {
      const body = await res.json().catch(() => ({}));
      if (res.status === 401 && !retried && await premiumRetry(body.error)) return neuronalRoop(text, true);
      return { locked: body.error || 'login', subscribeUrl: body.subscribe_url || '' };
    }
    if (res.status === 404 || res.status === 503) return { unavailable: true };
    if (res.status === 429) {
      const busy = (await res.json().catch(() => ({}))).error === 'busy';   // une commande tourne déjà : pas une limite
      if (!busy) ratePause(res);
      return { [busy ? 'busy' : 'limited']: true };
    }
    if (!res.ok) return { error: 'HTTP ' + res.status };
    return { data: await res.json() };
  } catch (e) {
    return { error: String(e?.message || e) };
  }
}

/** Connexion, déconnexion premium : les réponses gardées (refus compris) ne valent plus. */
export async function neuronalForget() {
  memo = {};
  await B.storage.session?.set({ [STORE_KEY]: {} }).catch(() => {});
}

/**
 * `{ data }` (la fiche, `data.known` dit si le réseau la connaît), `{ off }`
 * (option ou permission absente), `{ unavailable }` (route absente ou coupée
 * côté site), `{ limited }` (débit dépassé) ou `{ error }`.
 */
export async function neuronalLookup(kind, id, settings) {
  id = Number(id);
  if ((kind !== 'player' && kind !== 'item') || !(id > 0)) return { error: 'bad request' };
  if (!settings?.neuronalLookup) return { off: true };
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  if (!granted) return { off: true, permission: false };

  const key = kind + ':' + id;
  const hit = (await cache())[key];
  if (hit && hit.until > Date.now()) return hit.value;
  if (pending.has(key)) return pending.get(key);

  const run = fetchOne(kind, id).then(async (value) => {
    const ttl = value.data ? (value.data.known ? KNOWN_MS : UNKNOWN_MS) : value.locked ? LOCKED_MS : FAIL_MS;
    await remember(key, value, ttl);
    return value;
  }).finally(() => pending.delete(key));
  pending.set(key, run);
  return run;
}

/**
 * Les derniers trades prouvés d'un joueur, pour le cadre de son profil Roblox
 * (RoNote premium Insider / Elite, vérifié par Neuronal). Gardés 5 min.
 * `{ data: { recent } }`, `{ locked }`, `{ off }` (pas d'accès à neuronal.live), …
 */
const PLAYER_TRADES_MS = 5 * 60e3;
export async function neuronalPlayerTrades(id) {
  id = Number(id);
  if (!(id > 0)) return { error: 'bad request' };
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  if (!granted) return { off: true };
  const key = 'ptrades:' + id;
  const hit = (await cache())[key];
  if (hit && hit.until > Date.now()) return hit.value;
  if (pending.has(key)) return pending.get(key);
  const run = fetchOne('player', id, `player/${id}/trades`).then(async (value) => {
    await remember(key, value, value.data ? PLAYER_TRADES_MS : value.locked ? LOCKED_MS : FAIL_MS);
    return value;
  }).finally(() => pending.delete(key));
  pending.set(key, run);
  return run;
}

/**
 * L'année d'un joueur vue du réseau, pour « Mon année » : `{ data: { known, trades, rank, players, partners, reach,
 * since } }`. Mêmes conditions que les fiches : sans l'option `neuronalLookup`, rien ne part.
 */
export async function neuronalYear(id, year, settings) {
  if (!settings?.neuronalLookup || !(await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false))) return { off: true };
  const key = `year:${id}:${year}`, hit = (await cache())[key];
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await fetchOne('year', id, `player/${Number(id)}/year?y=${Number(year)}`);
  await remember(key, value, value.data ? 60 * 60e3 : 10 * 60e3);
  return value;
}

/**
 * Les fiches Profile discovery (onglet Profils du popup) : `kind` = 'classic'
 * (annonces Rolimon's) ou 'neuronal' (joueurs vus trader, palier « ghost »
 * compris), `tier` = un palier ou rien. Mêmes conditions que les fiches ;
 * gardées 2 min, comme le serveur. Rien n'est lu tant que l'onglet est fermé.
 */
const PROFILES_MS = 2 * 60e3;
export async function neuronalProfiles(kind, tier, settings) {
  if (kind !== 'classic' && kind !== 'neuronal') return { error: 'bad request' };
  tier = /^[a-z]{3,12}$/.test(tier || '') ? tier : '';
  if (!settings?.neuronalLookup) return { off: true };
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  if (!granted) return { off: true, permission: false };

  const key = `profiles:${kind}:${tier}`;
  const hit = (await cache())[key];
  if (hit && hit.until > Date.now()) return hit.value;
  if (pending.has(key)) return pending.get(key);
  const run = fetchOne('profiles', 0, `profiles?kind=${kind}${tier ? '&tier=' + tier : ''}`).then(async (value) => {
    await remember(key, value, value.data ? PROFILES_MS : FAIL_MS);
    return value;
  }).finally(() => pending.delete(key));
  pending.set(key, run);
  return run;
}

/**
 * Le Deal Sniper (onglet Deals du popup) : `/ext/v1/deals`, la même liste pour
 * tout le monde, gardée 60 s comme sur le serveur. Mêmes conditions que les fiches.
 */
const DEALS_MS = 60e3;
/** Une liste commune à tous (Deals, best prices), gardée `ms` ici comme sur le serveur. */
async function sharedList(settings, key, path, ms) {
  if (!settings?.neuronalLookup) return { off: true };
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  if (!granted) return { off: true, permission: false };
  const hit = (await cache())[key];
  if (hit && hit.until > Date.now()) return hit.value;
  if (pending.has(key)) return pending.get(key);
  const run = fetchOne(path.split('?')[0], 0, path).then(async (value) => {
    await remember(key, value, value.data ? ms : FAIL_MS);
    return value;
  }).finally(() => pending.delete(key));
  pending.set(key, run);
  return run;
}

export const neuronalDeals = (settings, minutes = 0) =>
  sharedList(settings, minutes ? 'deals' + minutes : 'deals', minutes ? 'deals?minutes=' + minutes : 'deals', DEALS_MS);

/**
 * 24 nov. : le best price de chaque limited (`/ext/v1/bestprices`, Insider/Elite), pour l'onglet
 * « Mes items » : le popup le croise avec l'inventaire et le RAP qu'il a déjà. Gardé 60 s.
 */
export const neuronalBestPrices = (settings) => sharedList(settings, 'bestprices', 'bestprices', 60e3);
/** Les bots de trade que Neuronal connaît (`/ext/v1/bots`, la même liste pour tous) : gardés 1 h. */
export const neuronalBots = (settings) => sharedList(settings, 'bots', 'bots', 3600e3);

/**
 * 27 nov. : le Lowball / Fair / Max de `/projected check` (`/ext/v1/projected?ids=`, Elite), pour que
 * l'extension suggère exactement ce que dit Discord. Gardé 5 min par item, comme sur le serveur.
 * Rend `{ items: { id: {low, fair, high, rap, confidence, source} | null } }`, ou `{ locked }`,
 * `{ off }`, `{ unavailable }`, `{ error }` : le worker retombe alors sur son propre calcul.
 */
const PROJ_MS = 5 * 60e3, PROJ_DOWN_MS = 10 * 60e3;
const projMemo = new Map();
let projDown = null;            // { at, value } : Neuronal absent, refusé ou en panne, pas redemandé avant 10 min
export async function neuronalProjected(ids, now = Date.now()) {
  ids = [...new Set((ids || []).map(Number).filter(n => n > 0))].slice(0, 12);
  if (!ids.length) return { items: {} };
  if (projDown && now - projDown.at < PROJ_DOWN_MS) return projDown.value;
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  if (!granted) return { off: true };
  const items = {}, todo = [];
  for (const id of ids) {
    const hit = projMemo.get(id);
    if (hit && now - hit.at < PROJ_MS) items[id] = hit.value; else todo.push(id);
  }
  if (todo.length) {
    const r = await fetchOne('projected', 0, 'projected?ids=' + todo.join(','));
    // Un refus du compteur local (`limited`, aucune requête partie) ne dit rien de Neuronal : pas 10 min de coupure.
    if (!r.data) { if (!r.limited) projDown = { at: now, value: r }; return r; }
    projDown = null;
    for (const id of todo) {
      const v = r.data.items?.[id] ?? null;
      items[id] = v;
      projMemo.set(id, { at: now, value: v });
    }
    if (projMemo.size > 500) projMemo.delete(projMemo.keys().next().value);
  }
  return { items };
}

/**
 * La demande des objets (`/ext/v1/demand`) : le classement de Neuronal par trades sur
 * 30 jours, une note sur 5 par objet, la même table pour tout le monde. Gardée 1 h
 * comme sur le serveur ; un worker réveillé la relit (ETag → 304). Mêmes conditions
 * que les fiches. Renvoie la table ou null.
 */
const DEMAND_MS = 60 * 60e3;
export async function neuronalDemand(settings) {
  if (!settings?.neuronalLookup) return null;
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  if (!granted) return null;
  const key = 'demand';
  const hit = (await cache())[key];
  if (hit && hit.until > Date.now()) return hit.value.data || null;
  if (!pending.has(key)) {
    pending.set(key, fetchOne('demand', 0, 'demand').then(async (value) => {
      await remember(key, value, value.data ? DEMAND_MS : FAIL_MS);
      return value;
    }).finally(() => pending.delete(key)));
  }
  // Passée d'une heure : l'ancienne table sert pendant que la neuve se charge.
  if (hit?.value?.data) { pending.get(key).catch(() => {}); return hit.value.data; }
  return (await pending.get(key)).data || null;
}

/* ==========================================================================
 *  CONTRIBUER AU RÉSEAU : CE QUE RONOTE ENVOIE DE LUI-MÊME
 * --------------------------------------------------------------------------
 *  Option `neuronalShare`, coupée par défaut, même permission que les fiches.
 *  Deux choses partent (les inventaires des autres ont leur propre option, plus bas) :
 *   - la PRÉSENCE du compte (id, pseudo, version, valeur du portefeuille) :
 *     le site le montre sur sa carte avec le cadre des joueurs RoNote ;
 *   - ses TRADES TERMINÉS, tels que Roblox les a rendus : exemplaires exacts
 *     (userAssetId, série) et Robux de chaque côté. Le réseau les déduit sinon
 *     des inventaires, sans jamais voir les Robux, et se trompe parfois.
 *
 *  PRESQUE AUCUNE REQUÊTE DE PLUS VERS ROBLOX : les trades dont le détail est
 *  déjà en cache (lu pour la notification ou le popup) partent tels quels ; il
 *  en manque un, il est relu, 2 par passage au plus, puis plus jamais. Au repos,
 *  rien ne part : la présence toutes les 6 h, les trades une fois chacun.
 * ==========================================================================
 */
const SHARE_KEY = 'neuronalShare';
const PRESENCE_EVERY = 6 * 60 * 60e3;
const PRESENCE_LATE = 30 * 60e3;       // une présence due attend que tous les trades soient dits, pas plus
const LIST_FRESH = 60e3;              // la liste des trades terminés vient d'être lue
const SHARE_BATCH = 25;
const SENT_CAP = 500;                 // ids déjà envoyés retenus par compte
const HOLD_FAIL = 10 * 60e3;          // réseau en panne, débit dépassé
const HOLD_ABSENT = 6 * 60 * 60e3;    // route pas encore ouverte (404 / 503)

const side = (o) => ({
  robux: Math.max(0, Math.floor(Number(o?.robux) || 0)),
  items: (o?.userAssets || []).map(it => ({
    uaid: /^[1-9]\d*$/.test(String(it.id ?? '')) ? Number(it.id) : null,
    assetId: Number(it.assetId) || 0,
    bundleId: Number(it.bundleId) || 0,
    serial: Number(it.serialNumber) || null,
    name: it.name || ''
  })).filter(it => it.assetId || it.bundleId)
});

/**
 * Un trade terminé, vu du compte qui l'envoie. null quand le détail ne dit pas
 * qui est qui (trade relu sur la page, sans id du partenaire) : le réseau ne
 * saurait pas où le placer.
 */
export function tradeReport(detail, myId, seenAt = Date.now()) {
  const offers = detail?.offers || [];
  const mine = offers.find(o => Number(o.user?.id) === Number(myId));
  const theirs = offers.find(o => o !== mine);
  const partnerId = Number(theirs?.user?.id) || 0;
  if (!mine || !(partnerId > 0) || !(Number(detail.id) > 0)) return null;
  const gave = side(mine), got = side(theirs);
  if (!gave.items.length && !got.items.length && !gave.robux && !got.robux) return null;
  const created = Date.parse(detail.created || '') || null;
  return {
    id: Number(detail.id),
    created: created ? Math.floor(created / 1000) : null,
    seen: Math.floor(seenAt / 1000),
    partner: { id: partnerId, name: theirs.user?.name || '' },
    gave, got
  };
}

async function post(path, body) {
  try {
    const res = await fetch(NEURONAL.api + path, { signal: AbortSignal.timeout(15000),
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-RoNote': B.runtime.getManifest?.().version || '1' },
      credentials: 'omit',
      body: JSON.stringify(body)
    });
    if (res.ok) return { ok: true };
    if (res.status === 404 || res.status === 503) return { hold: HOLD_ABSENT, why: 'unavailable' };
    if (res.status === 429) return { hold: HOLD_FAIL, why: 'limited' };
    // 400 / 422 : le site refuse ce lot tel quel ; le renvoyer ne changerait rien.
    if (res.status >= 400 && res.status < 500) return { rejected: true, why: 'HTTP ' + res.status };
    return { hold: HOLD_FAIL, why: 'HTTP ' + res.status };
  } catch (e) {
    return { hold: HOLD_FAIL, why: String(e?.message || e) };
  }
}

export async function shareStatus() {
  const got = await B.storage.local.get(SHARE_KEY).catch(() => null);
  return got?.[SHARE_KEY] || {};
}

const MAX_FETCH = 2;                  // trades terminés relus chez Roblox par passage, faute de détail en cache
const MAX_BATCHES = 2;                // lots de 25 par passage quand du retard s'est accumulé
const MAX_POSTS = 10;                 // requêtes vers Neuronal par passage, découpe des lots refusés comprise
const BACKOFF = [60e3, 2 * 60e3, 5 * 60e3, HOLD_FAIL];   // panne : 1, 2, 5 puis 10 min

/** La pause après un échec : progressive pour une panne, longue pour une route absente. Exposé pour les tests. */
export function holdFor(r, fails) {
  if (r.hold === HOLD_FAIL && r.why !== 'limited') return BACKOFF[Math.min(Math.max(0, fails - 1), BACKOFF.length - 1)];
  return r.hold;
}

/**
 * Appelé à la fin de chaque vérification. `completed` : les trades terminés
 * de la liste (ids), `detailOf(id)` : leur détail s'il est déjà en cache,
 * `fetchDetail(id)` (facultatif) : le relire chez Roblox, MAX_FETCH par passage au plus.
 * `completedAt` : quand la liste a été lue.
 *
 * LES TRADES D'ABORD, LA PRÉSENCE ENSUITE (28 déc.). Pour Neuronal, un compte qui se montre sans avoir dit un trade
 * dit « ce n'en était pas un » : le trade que le bot avait trouvé est annulé. Au réveil du navigateur, la présence
 * partait avant les trades de la nuit. Elle attend maintenant une liste fraîche et plus rien à envoyer. Seule la
 * toute première part devant : elle donne le pseudo du compte, et rien d'avant elle n'est jugé.
 */
export async function shareWithNeuronal({ settings, me, completed = [], detailOf, fetchDetail = null, portfolio = null, now = Date.now(), completedAt = now }) {
  if (!settings?.neuronalShare || !(Number(me?.id) > 0)) return { off: true };
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  if (!granted) return { off: true, permission: false };

  const meta = await shareStatus();
  if (meta.holdUntil > now) return { held: true };
  const uid = String(me.id);
  const sent = new Set(meta.sent?.[uid] || []);
  const save = async (last) => {
    meta.last = { at: now, ...last };
    meta.sent = { [uid]: [...sent].slice(-SENT_CAP) };   // l'ancien compte n'a plus rien à envoyer
    await B.storage.local.set({ [SHARE_KEY]: meta }).catch(() => {});
  };
  const fail = (r) => {
    meta.fails = (meta.fails || 0) + 1;
    if (r.hold) meta.holdUntil = now + holdFor(r, meta.fails);
    return save({ ok: false, why: r.why, total: sent.size });
  };

  const presence = async () => {
    const r = await post('presence', {
      user: { id: Number(me.id), name: me.name || '', displayName: me.displayName || '' },
      version: B.runtime.getManifest?.().version || '',
      value: portfolio?.v || null, rap: portfolio?.r || null
    });
    if (!r.ok && !r.rejected) { await fail(r); return r; }
    meta.presence = { [uid]: now };
    delete meta.waiting;
    return null;
  };
  const shown = meta.presence?.[uid] || 0;
  if (!shown) { const down = await presence(); if (down) return down; }
  // Due, et rien à taire : la liste vient d'être lue et tous ses trades sont dits (ou l'attente a assez duré).
  const presenceDue = () => {
    if (!shown || now - shown < PRESENCE_EVERY || now - completedAt >= LIST_FRESH) return false;
    if (completed.every(id => !(Number(id) > 0) || sent.has(Number(id)))) return true;
    meta.waiting ||= now;                              // compté d'ici, pas de la dernière présence : le navigateur a pu dormir
    return now - meta.waiting >= PRESENCE_LATE;
  };

  // Les trades à envoyer : d'abord ceux déjà en cache (aucune requête), puis
  // quelques-uns relus chez Roblox. Un trade sans rapport possible (partenaire
  // inconnu) est noté une fois pour toutes : il ne sera plus jamais relu.
  const reports = [];
  const cap = SHARE_BATCH * MAX_BATCHES;
  let fetched = 0, skipped = 0;
  for (const raw of completed) {
    const id = Number(raw);
    if (!(id > 0) || sent.has(id) || reports.length >= cap) continue;
    let d = detailOf(id);
    if (!d && fetchDetail && fetched < MAX_FETCH) {
      fetched++;
      // Roblox ne connaît plus ce trade (400, 404) : noté, sinon deux trades morts prendraient les deux relectures à chaque passage.
      d = await fetchDetail(id).catch((e) => { if (e?.status === 400 || e?.status === 404) { sent.add(id); skipped++; } return null; });
    }
    if (!d) continue;
    const rep = tradeReport(d, me.id, now);
    if (rep) reports.push(rep); else { sent.add(id); skipped++; }
  }
  if (!reports.length) {
    if (presenceDue()) { const down = await presence(); if (down) return down; }
    // Rien de neuf : pas de réécriture (jusqu'à 500 ids, diffusés à chaque onglet) à chaque passage, au plus toutes les 10 min.
    const same = !skipped && meta.last?.ok && meta.last.total === sent.size && meta.presence?.[uid] !== now && meta.waiting !== now && now - (meta.last.at || 0) < 10 * 60e3;
    if (!same) { meta.fails = 0; await save({ ok: true, n: 0, total: sent.size }); }
    return { ok: true, n: 0 };
  }

  // Lots de 25. Un lot refusé (400/422) est coupé en deux et renvoyé : un seul
  // trade mal formé ne fait plus perdre les 24 autres. Seul un trade refusé
  // tout seul est abandonné ; ce qui n'a pas pu partir reste pour le passage suivant.
  let posts = 0, accepted = 0, dropped = 0, failure = null;
  const accept = (list) => { for (const rep of list) sent.add(rep.id); };
  async function send(list) {
    if (failure || posts >= MAX_POSTS) return;
    posts++;
    const r = await post('trades', { reporter: Number(me.id), trades: list });
    if (r.ok) { accept(list); accepted += list.length; return; }
    if (!r.rejected) { failure = r; return; }
    if (list.length === 1) { accept(list); dropped++; return; }
    const half = Math.ceil(list.length / 2);
    await send(list.slice(0, half));
    await send(list.slice(half));
  }
  for (let i = 0; i < reports.length && !failure && posts < MAX_POSTS; i += SHARE_BATCH) await send(reports.slice(i, i + SHARE_BATCH));

  // Le site vide sa fiche des deux joueurs à l'arrivée d'un trade : la copie
  // gardée ici (10 min) suit, sinon la fiche ouverte juste après restait l'ancienne.
  const done = reports.filter(rep => sent.has(rep.id));
  if (accepted) await forget(['player:' + me.id, ...done.map(rep => 'player:' + rep.partner.id)]);
  if (failure && !accepted && !dropped) { await fail(failure); return failure; }
  if (failure) { meta.fails = (meta.fails || 0) + 1; if (failure.hold) meta.holdUntil = now + holdFor(failure, meta.fails); }
  else {
    meta.fails = 0;
    if (presenceDue()) { const down = await presence(); if (down) return down; }
  }
  await save({ ok: !dropped && !failure, n: accepted, dropped, total: sent.size, why: failure?.why || (dropped ? 'rejected' : undefined) });
  return { ok: !failure && !dropped, n: accepted, dropped };
}

/* ==========================================================================
 *  LES INVENTAIRES DÉJÀ LUS : UN INDICE POUR LE RÉSEAU (26 déc.)
 * --------------------------------------------------------------------------
 *  L'éditeur de trade et le Mass send lisent l'inventaire échangeable d'autres
 *  joueurs. Avec `neuronalShareInv` (à part, en plus de la contribution), leur
 *  contenu part vers Neuronal, sans aucune requête de plus vers Roblox :
 *  { joueur, heure, item: nombre }. Ni le compte, ni SON inventaire. Neuronal
 *  compare à sa dernière photo et ne garde rien : un joueur dont des items sont
 *  partis et d'autres arrivés est revérifié tout de suite, au lieu d'attendre
 *  son tour, jusqu'à sept jours pour un joueur calme.
 *  (Les best prices, envoyés de la 2.19.13 à la 2.21, ne partent plus : le
 *  serveur relit tous les prix toutes les deux minutes.)
 * ==========================================================================
 */
const INV_KEY = 'neuronalInv';                // storage.session : { buf: { joueur: {at, items} }, sent: { joueur: at } }
const INV_META = 'neuronalInvMeta';           // storage.local : pause, dernier envoi
const INV_EVERY = 5 * 60e3;
const INV_SAME = 60 * 60e3;                   // un joueur déjà envoyé : pas renvoyé avant une heure
const INV_KEEP = 50 * 60e3;                   // plus vieux : le site le refuse (1 h)
const INV_MAX = 40;                           // joueurs par envoi, et gardés en attente
const INV_ENTRIES = 2000;                     // items par envoi : ~50 Ko, le site en accepte 64
const INV_ITEMS = 1000;                       // items différents par joueur
let invChain = Promise.resolve();             // le Mass send lit plusieurs inventaires à la fois : une écriture après l'autre

const invState = async () => {
  const s = (await B.storage.session?.get(INV_KEY).catch(() => null))?.[INV_KEY];
  return { buf: s?.buf || {}, sent: s?.sent || {} };
};
const invEdit = (fn) => (invChain = invChain.then(async () => {
  const s = await invState();
  if (fn(s) !== false) await B.storage.session?.set({ [INV_KEY]: s });
}).catch(() => {}));

/** Note l'inventaire complet d'un autre joueur (`items` de getTradableItems). */
export function noteInventory(userId, items, now = Date.now()) {
  const uid = Number(userId), count = {};
  for (const it of items || []) {
    const id = Number(it.bundleId) || Number(it.assetId);
    if (id > 0) count[id] = (count[id] || 0) + 1;
  }
  const n = Object.keys(count).length;
  if (!(uid > 0) || !n || n > INV_ITEMS) return Promise.resolve();
  return invEdit((s) => {
    if (now - (s.sent[uid] || 0) < INV_SAME) return false;
    delete s.buf[uid];
    s.buf[uid] = { at: Math.floor(now / 1000), items: count };
    const old = Object.keys(s.buf).sort((a, b) => s.buf[a].at - s.buf[b].at);
    for (const k of old.slice(0, Math.max(0, old.length - INV_MAX))) delete s.buf[k];
  });
}

export async function shareInventories({ settings, me, now = Date.now() }) {
  if (!settings?.neuronalShare || !settings?.neuronalShareInv) return { off: true };
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  if (!granted) return { off: true, permission: false };
  const meta = (await B.storage.local.get(INV_META).catch(() => null))?.[INV_META] || {};
  if (meta.holdUntil > now || now - (meta.at || 0) < INV_EVERY) return { held: true };
  await invChain;
  const { buf } = await invState();
  const inventories = [];
  let entries = 0;
  for (const [uid, v] of Object.entries(buf)) {
    if (Number(uid) === Number(me?.id) || now - v.at * 1000 > INV_KEEP) continue;
    const n = Object.keys(v.items).length;
    if (entries + n > INV_ENTRIES) continue;          // le reste part au passage suivant
    entries += n;
    inventories.push({ user: Number(uid), at: v.at, items: v.items });
  }
  if (!inventories.length) return { ok: true, n: 0 };
  const r = await post('inventory', { inventories });
  if (!r.ok && !r.rejected) {
    await B.storage.local.set({ [INV_META]: { at: meta.at || 0, holdUntil: now + r.hold } }).catch(() => {});
    return r;
  }
  await invEdit((s) => {
    for (const { user, at } of inventories) { if (s.buf[user]?.at === at) delete s.buf[user]; s.sent[user] = now; }
    for (const k of Object.keys(s.buf)) if (Number(k) === Number(me?.id) || now - s.buf[k].at * 1000 > INV_KEEP) delete s.buf[k];
    for (const k of Object.keys(s.sent)) if (now - s.sent[k] >= INV_SAME) delete s.sent[k];
  });
  await B.storage.local.set({ [INV_META]: { at: now } }).catch(() => {});
  return { ok: !!r.ok, n: inventories.length };
}

/* ==========================================================================
 *  LA PAGE neuronal.live/ronote PARLE À L'EXTENSION
 * --------------------------------------------------------------------------
 *  Chrome seulement (`externally_connectable` dans le manifeste) : la page
 *  demande si RoNote est installé et contribue, ou ouvre ses réglages. Seule
 *  l'origine https://neuronal.live est écoutée ; tout autre message reste sans
 *  réponse. Firefox n'a pas cette messagerie : content/neuronal-hello.js.
 * ==========================================================================
 */
const SITE_ORIGIN = new URL(NEURONAL.api).origin;

const fromSite = (sender) => {
  if (sender?.origin) return sender.origin === SITE_ORIGIN;
  try { return new URL(sender?.url || '').origin === SITE_ORIGIN; } catch { return false; }
};

/** La contribution part-elle vraiment ? L'option ET la permission. */
export async function shareActive(settings) {
  if (!settings?.neuronalShare) return false;
  return !!await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
}

/**
 * Réponse à un message de la page, ou null pour ne rien répondre.
 * `openSettings(hash)` ouvre la page de réglages sur une section.
 */
export async function neuronalExternal(msg, sender, settings, openSettings) {
  if (!fromSite(sender)) return null;
  if (msg?.type === 'ronote:hello') {
    return { version: B.runtime.getManifest?.().version || '', share: await shareActive(settings) };
  }
  if (msg?.type === 'ronote:open' && msg.section === 'neuronal') {
    await openSettings('s-neuronal');
    return { ok: true };
  }
  return null;
}

/**
 * Firefox : content/neuronal-hello.js n'est déclaré nulle part dans le
 * manifeste : il y rendrait neuronal.live obligatoire à l'installation. Il est
 * enregistré ici quand la permission optionnelle est accordée, retiré quand
 * elle est rendue (au démarrage et à chaque changement de permission).
 */
const HELLO_ID = 'ronote-neuronal-hello';
export async function syncHelloScript() {
  const sc = B.scripting;
  if (!IS_FIREFOX || !sc?.registerContentScripts) return;
  const granted = await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false);
  const have = (await sc.getRegisteredContentScripts({ ids: [HELLO_ID] }).catch(() => [])).length > 0;
  if (granted && !have) {
    await sc.registerContentScripts([{
      id: HELLO_ID, matches: ['https://neuronal.live/ronote*'],
      js: ['content/neuronal-hello.js'], runAt: 'document_idle'
    }]).catch(() => {});
  } else if (!granted && have) {
    await sc.unregisterContentScripts({ ids: [HELLO_ID] }).catch(() => {});
  }
}
