/**
 * ==========================================================================
 *  L'ACCES AUX API ROBLOX
 * --------------------------------------------------------------------------
 *  Transport uniquement : recuperer, normaliser, ne rien interpreter. Les
 *  cotes sont dans roli.js, les vignettes dans thumbs.js, l'analyse dans
 *  analysis.js.
 * ==========================================================================
 */
import { B } from './shim.js';
import { chunk, eachLimit, fetchWithTimeout, sleep } from './utils.js';

const TRADES    = 'https://trades.roblox.com/v1';
const TRADES_V2 = 'https://trades.roblox.com/v2';
const USERS     = 'https://users.roblox.com/v1';
const THUMBS    = 'https://thumbnails.roblox.com/v1';
const ECONOMY   = 'https://economy.roblox.com/v1';
const CATALOG   = 'https://catalog.roblox.com/v1';
const ROLIMONS  = 'https://api.rolimons.com/players/v1';

/** Plafonds imposes par Roblox : les depasser fait echouer TOUT le lot. */
export const ASSET_THUMB_BATCH  = 100;
export const BUNDLE_THUMB_BATCH = 30;

/**
 * Attente maximale tenue sur place apres un 429. Au-dela, l'erreur remonte
 * avec son `retry-after` : c'est au backoff du service worker de l'absorber.
 */
const RETRY_AFTER_MAX = 10000;

/** Vignettes reprises une par une : jamais plus de 4 a la fois. */
const SOLO_THUMB_PARALLEL = 4;

/** Onglets ou rejouer une requete : ceux du site, la ou la session est ouverte. */
const ROBLOX_TABS = 'https://www.roblox.com/*';

/* ====================== garde-fou de debit, par hote ===================== */

/**
 * Roblox compte les requetes par adresse IP, tous ses sous-domaines confondus.
 * Or la verification de fond, le popup qui defile et une fiche joueur ouverte
 * respectaient chacun « sa » limite, sans rien savoir des autres : leurs
 * salves s'additionnaient, et la limite tombait sur celui qui passait la.
 *
 * Tout ce qui sort passe donc par une seule porte, une par hote. Et un 429
 * vaut pour l'hote entier : la porte se ferme pour tout le monde le temps
 * demande, au lieu de laisser chaque appel suivant aller le chercher.
 */
const MAX_INFLIGHT = { 'roblox.com': 5, 'watch': 4, 'trades-v2': 4, 'inventories': 4, 'thumbs': 4, 'trades-v1': 8, 'sales': 2, "rolimons.com": 2, 'www.rolimons.com': 1 };

/**
 * Plafond de cadence, en requetes par minute et par hote.
 *
 * Limiter les appels EN VOL ne limite pas leur nombre dans le temps : cinq a
 * la fois, sans arret, reste une cadence soutenue : et c'est la cadence que
 * Roblox compte. Ni Roblox ni Rolimon's ne publient leurs quotas : on part
 * large, et on apprend. Chaque 429 divise le plafond par deux, jusqu'a un
 * plancher ; apres dix minutes sans refus, il remonte d'un cran.
 */
// 29 nov. (« Rolimon's me met temporairement ban ») : son site bannit l'IP bien avant tout 429.
// Son API à 12/min, ses pages HTML (item 1,7 Mo, deals, Lucky Cat, profil) à 4/min, une à la fois.
const RATE = {
  'roblox.com':       { start: 90, min: 15 },
  // Mesuré le 25 déc. (en-têtes x-ratelimit) : trades v1, liste et détail, 500/min ; trades v2, 50/min. « Mon année »
  // relit tout par la v1, avec sa propre porte ; la surveillance garde le reste.
  'trades-v1':        { start: 470, min: 60 },
  // 28 déc. (« super lent pour recevoir les trades ») : tout Roblox passait par une seule file. Des photos ou des
  // inventaires en cours, et un trade reçu attendait plus de 45 s ; une photo refusée, 35 s. Chaque service a la sienne,
  // comme chez Roblox. `watch` : les listes de trades, leur détail v1 et l'identité, rien d'autre.
  'watch':            { start: 120, min: 40, keep: 0 },
  'trades-v2':        { start: 48, min: 10, keep: 3 },
  'inventories':      { start: 90, min: 15, keep: 3 },
  'thumbs':           { start: 90, min: 15, keep: 3 },
  // Relevé le 25 déc. : la vente (marketplace-sales) a sa limite à elle, 50/min, que la page Roblox entame aussi.
  // Chaque réponse dit ce qui reste : à 3 (`keep`), on attend la minute suivante au lieu de prendre un 429.
  'sales':            { start: 48, min: 10, keep: 3 },
  "rolimons.com":     { start: 12, min: 3 },
  'www.rolimons.com': { start: 4,  min: 1 }
};
const ROLI_HOLD_KEY = 'rolimonsHold';   // la pause survit au sommeil du service worker
const ROLI_BAN = 15 * 60;               // un 403 de Rolimon's = ban de l'IP : 15 min sans rien lui demander
const RATE_RECOVER = 10 * 60 * 1000;

const gates = new Map();

function gateFor(url, as = '') {
  let host = as || 'roblox.com';
  if (!as) try {
    const { hostname: h, pathname: p } = new URL(url);
    host = h === 'www.rolimons.com' ? h : h.endsWith('rolimons.com') ? 'rolimons.com'
      : h === 'thumbnails.roblox.com' ? 'thumbs'
      : h === 'trades.roblox.com' ? (p.endsWith('/tradableItems') ? 'inventories' : p.startsWith('/v2/') ? 'trades-v2' : 'watch')
      : p.endsWith('/users/authenticated') ? 'watch' : 'roblox.com';
  } catch { /* url relative : Roblox */ }
  let g = gates.get(host);
  if (!g) {
    g = {
      host, label: host.endsWith('rolimons.com') ? "Rolimon's" : 'Roblox', roli: host.endsWith('rolimons.com'),
      free: MAX_INFLIGHT[host], queue: [], holdUntil: 0,
      rate: RATE[host].start, tokens: RATE[host].start, filledAt: Date.now(), lastRateHit: 0
    };
    gates.set(host, g);
  }
  return g;
}

/** Remet des jetons dans le seau, au prorata du temps ecoule. */
function refill(g) {
  const now = Date.now();
  g.tokens = Math.min(g.rate, g.tokens + ((now - g.filledAt) / 60000) * g.rate);
  g.filledAt = now;
  if (g.lastRateHit && now - g.lastRateHit > RATE_RECOVER) {
    g.rate = Math.min(RATE[g.host].start, Math.ceil(g.rate * 1.5));
    g.lastRateHit = now;
  }
}

/** Attend son tour dans la cadence. L'attente se compte en secondes, jamais plus. */
async function takeToken(g) {
  for (;;) {
    refill(g);
    if (g.tokens >= 1) { g.tokens -= 1; return; }
    await sleep(Math.max(50, Math.ceil((1 - g.tokens) * (60000 / g.rate))));
  }
}

const take = (g) => (g.free > 0 ? (g.free--, Promise.resolve()) : new Promise(go => g.queue.push(go)));
const give = (g) => { const next = g.queue.shift(); if (next) next(); else g.free++; };

/**
 * Un 429 ferme la porte de son hote : les autres appels n'ont pas a le revivre.
 * Et il apprend quelque chose : le plafond de cadence etait trop haut pour ce
 * compte, a cette heure : on le divise par deux.
 */
function holdBack(url, seconds, as = '') {
  const g = gateFor(url, as);
  const until = Date.now() + Math.max(1, seconds) * 1000;
  g.holdUntil = Math.max(g.holdUntil, until);
  g.rate = Math.max(RATE[g.host].min, Math.floor(g.rate / 2));
  g.tokens = Math.min(g.tokens, g.rate);
  g.lastRateHit = Date.now();
  if (g.roli) {
    // Une seule IP pour l'API et le site : un refus ferme les deux, et la pause est gardée.
    for (const o of gates.values()) if (o.roli) o.holdUntil = Math.max(o.holdUntil, until);
    Promise.resolve().then(() => B.storage.local.set({ [ROLI_HOLD_KEY]: g.holdUntil })).catch(() => {});
  }
}

/** Ce que Roblox dit qu'il reste dans la minute : presque rien, et la porte attend sa remise à zéro. */
function noteQuota(url, res, gate) {
  const left = res.headers?.get?.('x-ratelimit-remaining'), g = gateFor(url, gate);
  if (left && Number(left) < (RATE[g.host].keep ?? 25)) g.holdUntil = Math.max(g.holdUntil, Date.now() + (Number(res.headers.get('x-ratelimit-reset')) || 10) * 1000);
}

/** La pause Rolimon's d'avant le sommeil du service worker, relue une fois par réveil. */
async function restoreHold(g) {
  if (!g.roli || g.restored) return;
  g.restored = true;
  try {
    const until = Number((await B.storage.local.get(ROLI_HOLD_KEY))?.[ROLI_HOLD_KEY]) || 0;
    if (until > Date.now()) g.holdUntil = Math.max(g.holdUntil, until);
  } catch { /* stockage absent (tests) */ }
}

/** Le plafond de cadence appris pour chaque hote, en requetes par minute. */
export function rateLimits() {
  const out = {};
  for (const g of gates.values()) out[g.host] = g.rate;
  return out;
}

/** Ce qui reste d'une pause de debit, par hote. Diagnostic et auto-tests. */
export function rateHolds() {
  const out = {};
  for (const g of gates.values()) out[g.host] = Math.max(0, g.holdUntil - Date.now());
  return out;
}

/** Rouvre les portes. Les auto-tests s'en servent ; ailleurs, les pauses expirent seules. */
export function clearRateHolds() {
  for (const g of gates.values()) {
    g.holdUntil = 0;
    g.rate = RATE[g.host].start;
    g.tokens = g.rate;
    g.lastRateHit = 0;
  }
  Promise.resolve().then(() => B.storage.local.remove(ROLI_HOLD_KEY)).catch(() => {});
}

/**
 * Passe la porte, puis lance la requete. Une pause courte s'attend sur place ;
 * une longue est refusee tout de suite, avec son delai : garder cent appels en
 * file reviendrait a les relacher tous ensemble a la reouverture, et la limite
 * repartirait pour un tour.
 */
async function through(url, run, as = '') {
  const g = gateFor(url, as);
  await restoreHold(g);
  if (g.holdUntil - Date.now() > RETRY_AFTER_MAX) {
    throw new ApiError('HTTP 429', 429, Math.ceil((g.holdUntil - Date.now()) / 1000), g.label);
  }
  await take(g);
  try {
    const wait = g.holdUntil - Date.now();
    if (wait > 0) await sleep(Math.min(wait, RETRY_AFTER_MAX));
    await takeToken(g);
    const r = await run();
    if (g.roli && r?.status === 403) holdBack(url, ROLI_BAN);   // les 429 : chaque appelant les tient déjà
    return r;
  } finally {
    give(g);
  }
}

let csrfToken = '';

/** Jeton preleve sur une page Roblox ouverte (aucune requete supplementaire). */
export function setCsrfToken(t) {
  if (t && t !== csrfToken) csrfToken = String(t);
}
export const hasCsrfToken = () => !!csrfToken;

export class ApiError extends Error {
  constructor(message, status, retryAfter, source = 'Roblox') {
    super(message);
    this.name = 'ApiError';
    this.status = status ?? 0;
    this.retryAfter = retryAfter ?? 0;
    // Qui a refuse : « Roblox » ou « Rolimon's ». Leurs quotas sont distincts,
    // et un message qui accuse le mauvais service envoie chercher au mauvais
    // endroit.
    this.source = source;
  }
  get isAuth() { return this.status === 401 || this.status === 403; }
  get isRate() { return this.status === 429; }
}

/**
 * Repli : si le fetch depuis le service worker n'emporte pas le cookie
 * .ROBLOSECURITY (politiques cookies, conteneurs Firefox...), on relaie la
 * requete depuis un onglet roblox.com deja ouvert, ou l'appel est first-party.
 *
 * `func` s'execute DANS l'onglet et ne voit rien de ce fichier. Un onglet qui
 * repond sans succes passe la main au suivant, sauf avec `firstAnswer` : pour
 * une ecriture, Roblox donnerait la meme reponse depuis n'importe quel onglet.
 */
async function relayInTabs(url, func, { firstAnswer = false, args = [], world = '' } = {}) {
  if (!B.tabs?.query || !B.scripting?.executeScript) return { note: 'relais indisponible' };
  let tabs = [];
  try { tabs = await B.tabs.query({ url: ROBLOX_TABS }); } catch { return { note: 'relais refusé' }; }
  if (!tabs.length) return { note: 'aucun onglet roblox.com ouvert pour le relais' };
  for (const tab of tabs) {
    if (!tab.id || tab.discarded) continue;
    try {
      const inject = (w) => B.scripting.executeScript({ target: { tabId: tab.id }, args: [url, ...args], func, ...(w ? { world: w } : {}) });
      // Un navigateur qui ne connaît pas le monde demandé : le monde isolé, comme avant. Un onglet seulement
      // inaccessible n'est pas réessayé (deux injections ratées par onglet, pour rien).
      const [inj] = await inject(world).catch((e) => (world && /world/i.test(String(e?.message || e)) ? inject('') : Promise.reject(e)));
      if (inj?.result?.ok) return inj.result;
      if (firstAnswer && inj?.result) return { ...inj.result, note: `HTTP ${inj.result.status}` };
    } catch { /* onglet inaccessible, on essaie le suivant */ }
  }
  return { note: 'relais tenté sans succès' };
}

function relayFetch(url) {
  return relayInTabs(url, async (u) => {
    try {
      const r = await fetch(u, { credentials: 'include', headers: { Accept: 'application/json' } });
      return { ok: r.ok, status: r.status, body: await r.text() };
    } catch (e) {
      return { ok: false, status: 0, body: String(e) };
    }
  });
}

// `ownQuota` : une route à son propre quota, plus strict (les ventes, 12 déc.) ; son 429 ne ferme pas la porte de
// tout Roblox ni ne divise sa cadence : la surveillance des trades n'a pas à payer pour elle.
async function apiGet(url, { allowRelay = true, retryOn429 = true, retryOnCsrf = true, relayAnyError = false, ownQuota = false, gate = '' } = {}) {
  let res = null, netErr = null;
  const headers = { Accept: 'application/json' };
  // Roblox rejette certains appels sans jeton, meme en GET.
  if (csrfToken) headers['x-csrf-token'] = csrfToken;
  try {
    res = await through(url, () => fetchWithTimeout(url, { credentials: 'include', headers }), gate);
  } catch (e) {
    // La porte refuse tout de suite pendant une longue pause : c'est deja
    // l'erreur finale, inutile de la rehabiller.
    if (e instanceof ApiError) throw e;
    netErr = e;
  }

  // Roblox renvoie un jeton frais dans l'en-tete quand le notre est perime.
  const fresh = res?.headers?.get?.('x-csrf-token');
  if (fresh && fresh !== csrfToken) {
    csrfToken = fresh;
    // Un jeton perime explique a lui seul le refus : on rejoue une seule fois.
    if (!res.ok && retryOnCsrf) {
      return apiGet(url, { allowRelay, relayAnyError, retryOn429, retryOnCsrf: false, ownQuota, gate });
    }
  }

  // Bientôt au bout du quota annoncé : on attend la minute suivante au lieu d'aller chercher le 429.
  if (res?.ok && gateFor(url, gate).host !== 'roblox.com') noteQuota(url, res, gate);
  if (res?.ok) return res.json();

  // Roblox limite le debit par salves courtes. Une seule attente suffit
  // presque toujours, et evite de perdre un trade pour un 429 passager.
  //
  // Quand Roblox annonce une pause plus longue que RETRY_AFTER_MAX, la tenir
  // ici garderait le cycle de verification ouvert pour rien : on rend la main
  // avec le delai demande, et le service worker pose son backoff dessus.
  if (res?.status === 429 && !ownQuota) {
    const asked = Number(res.headers?.get('retry-after')) || 0;
    const wait = (asked || 1.5) * 1000;
    holdBack(url, asked || 5, gate);
    if (retryOn429 && wait <= RETRY_AFTER_MAX) {
      await sleep(wait);
      return apiGet(url, { allowRelay, relayAnyError, retryOnCsrf, retryOn429: false, gate });
    }
  }

  const status = res?.status ?? 0;
  // `relayAnyError` : pour les appels critiques, on tente le relais quelle que
  // soit l'erreur. Rejouee depuis un onglet roblox.com, la requete est
  // first-party et passe la ou celle du service worker echoue. Jamais sur une
  // limite de debit : rejouer depuis chaque onglet ouvert la prolongerait.
  let relayNote = '';
  if (allowRelay && status !== 429 && (relayAnyError || status === 0 || status === 401 || status === 403)) {
    const relayed = await relayFetch(url);
    if (relayed?.body) {
      try { return JSON.parse(relayed.body); } catch { /* corps illisible */ }
    }
    relayNote = relayed?.note || '';
  }
  const retryAfter = Number(res?.headers?.get('retry-after') || 0);
  const base = netErr ? `Réseau: ${netErr.message}` : `HTTP ${status}`;
  throw new ApiError(relayNote ? `${base} : ${relayNote}` : base, status, retryAfter, gateFor(url).label);
}

/* ============================== identite ================================ */

export function getAuthenticatedUser() {
  return apiGet(`${USERS}/users/authenticated`);
}

export function getInboundCount() {
  return apiGet(`${TRADES}/trades/inbound/count`).then(r => r?.count ?? 0);
}

/** type: Inbound | Outbound | Completed | Inactive */
export function listTrades(type, limit = 25, cursor = '', gate = '', base = TRADES) {
  const q = new URLSearchParams({ limit: String(limit), sortOrder: 'Desc' });
  if (cursor) q.set('cursor', cursor);
  return apiGet(`${base}/trades/${type}?${q}`, { gate });
}
/** La même liste par la v2 (50 par minute) : elle sert à recouper celle de la v1. */
export const listTradesV2 = (type, limit, cursor) => listTrades(type, limit, cursor, '', TRADES_V2);

/* ========================= detail d'un trade ============================ */

/**
 * Retrouve les deux offres d'un trade, quelle que soit la version d'API.
 *
 * v1 : `offers: [ {user, userAssets, robux}, … ]`
 * v2 : `participantAOffer` / `participantBOffer`, deux champs nommes, pas un
 *      tableau, et les objets sont dans `items`. C'est ce format que renvoient
 *      les trades contenant un bundle (donc tous ceux avec un visage).
 */
function findOffers(raw) {
  const direct = raw.offers || raw.tradeOffers || raw.offer || raw.tradeItems;
  if (Array.isArray(direct) && direct.length) return { offers: direct, host: raw };

  const a = raw.participantAOffer ?? raw.participantAOffers ?? raw.offerA ?? raw.senderOffer;
  const b = raw.participantBOffer ?? raw.participantBOffers ?? raw.offerB ?? raw.recipientOffer;
  if (a || b) return { offers: [a, b].filter(Boolean), host: raw };

  for (const key of ['data', 'trade', 'result', 'tradeDetail', 'details']) {
    const inner = raw[key];
    if (inner && typeof inner === 'object') {
      const found = findOffers(inner);
      if (found.offers.length) return found;
    }
  }
  return { offers: [], host: raw };
}

/** L'identite du participant, quel que soit l'emboitement des champs. */
function normalizeUser(o) {
  const u = o.user || o.participant || {};
  return {
    id: Number(u.id ?? u.userId ?? o.userId ?? o.participantId) || 0,
    name: u.name ?? u.username ?? o.username ?? '',
    displayName: u.displayName ?? o.displayName ?? u.name ?? u.username ?? o.username ?? ''
  };
}

/**
 * Un objet d'une offre, quelle que soit la version d'API.
 *
 * C'EST ICI QUE TOUT SE JOUE. Le schema officiel de la v2 :
 *
 *   { collectibleItemInstanceId: "…",
 *     itemTarget: { itemType: "Asset" | "Bundle" | "Unknown", targetId: "160001924154932" },
 *     itemName, serialNumber, originalPrice, recentAveragePrice, assetStock, isOnHold }
 *
 * L'identifiant de l'objet n'est PAS a la racine : il est dans `itemTarget`,
 * et son type y est annonce explicitement. Chercher `assetId` / `bundleId` /
 * `id` a la racine (ce que faisait la version precedente) ne trouvait rien :
 * tous les objets d'un trade contenant un visage ressortaient avec un
 * identifiant nul : donc sans cote et sans vignette, pour le trade ENTIER.
 *
 * Attention aussi a `id` : en v1 c'est le `userAssetId`, l'identifiant de
 * l'EXEMPLAIRE, jamais celui de l'objet. Le prendre comme assetId produit des
 * vignettes cassees et des cotes fantaisistes ; il n'est donc jamais utilise
 * comme repli.
 */
function normalizeItem(it) {
  const target = it.itemTarget || it.target || null;
  const type = String(target?.itemType ?? it.itemType ?? it.type ?? '').toLowerCase();
  const targetId = Number(target?.targetId ?? it.targetId) || 0;

  let assetId = Number(it.assetId ?? it.assetID) || 0;
  let bundleId = Number(it.bundleId ?? it.bundleID) || 0;

  const put = (id) => {
    if (!id) return;
    if (type === 'bundle') bundleId = bundleId || id;
    else if (type === 'asset') assetId = assetId || id;
    // `Unknown` : on ne tranche pas ici. Le resolveur d'objets (analysis.js)
    // essaiera la table des assets PUIS celle des bundles avec le meme id.
    else if (!assetId && !bundleId) assetId = id;
  };
  put(targetId);
  if (!assetId && !bundleId) put(Number(it.itemId) || 0);

  return {
    // Identifiant d'exemplaire : `userAssetId` en v1, GUID en v2.
    id: it.userAssetId ?? it.userAssetID ?? (/^[1-9]\d*$/.test(String(it.id || '')) ? it.id : null) ?? it.collectibleItemInstanceId ?? it.id ?? null,
    assetId,
    bundleId,
    typeHint: type || '',
    name: it.name ?? it.itemName ?? it.assetName ?? '',
    recentAveragePrice: Number(it.recentAveragePrice ?? it.rap ?? 0) || 0,
    originalPrice: Number(it.originalPrice) || 0,
    stock: Number(it.assetStock) || 0,
    serialNumber: it.serialNumber ?? it.serial ?? it.collectibleSerialNumber ?? null,
    onHold: !!it.isOnHold,
    // L'exemplaire exact (UUID v2), même quand `id` est le userAssetId de la v1 : c'est lui que l'inventaire échangeable connaît.
    instanceId: isInstanceId(it.collectibleItemInstanceId) ? String(it.collectibleItemInstanceId) : null
  };
}

/**
 * Normalise le detail d'un trade, v1 comme v2.
 * @param hint  ce que la liste des trades sait deja (date, expiration, statut,
 *              partenaire) : la v2 ne renvoie que `tradeId`, `status` et les
 *              deux offres, sans aucune date.
 */
export function normalizeTradeDetail(raw, hint = null) {
  if (!raw || typeof raw !== 'object') return raw;
  const { offers, host } = findOffers(raw);
  if (!offers.length) return raw;
  // On repart de l'enveloppe qui portait reellement les offres.
  const src = host === raw ? raw : { ...host, ...raw };

  const norm = offers.map(o => {
    const list = o.items || o.userAssets || o.assets || o.userAssetItems
      || o.offerItems || o.collectibles || [];
    return {
      ...o,
      user: normalizeUser(o),
      userAssets: (Array.isArray(list) ? list : []).map(normalizeItem),
      robux: Number(o.robux ?? o.robuxAmount ?? o.robuxOffered ?? 0) || 0
    };
  });

  return {
    ...src,
    id: Number(src.id ?? src.tradeId ?? hint?.tradeId ?? 0) || 0,
    created: src.created ?? src.createdAt ?? src.creationDate ?? hint?.created ?? null,
    expiration: src.expiration ?? src.expiresAt ?? src.expirationDate ?? hint?.expiration ?? null,
    status: src.status ?? src.tradeStatus ?? hint?.status ?? 'Unknown',
    user: src.user ?? hint?.partner ?? null,
    offers: norm
  };
}

const itemCount = (d) => (d?.offers || []).reduce((s, o) => s + (o.userAssets?.length || 0), 0);
const robuxTotal = (d) => (d?.offers || []).reduce((s, o) => s + (o.robux || 0), 0);

/**
 * Detail d'un trade. C'est l'appel le plus critique : sans lui, aucune carte.
 *
 * v1 d'abord : son format porte la date, l'expiration et le partenaire en une
 * seule requete, et il couvre l'immense majorite des trades. Il ne sait
 * cependant pas representer un bundle et refuse (403) les trades qui en
 * contiennent : on bascule alors sur v2, qui les gere.
 *
 * On bascule AUSSI quand v1 repond mais rend un trade vide : un trade sans le
 * moindre objet ni Robux n'existe pas, c'est le signe que v1 a silencieusement
 * laisse tomber ce qu'il ne sait pas decrire.
 *
 * Les deux versions en direct d'abord, le relais par un onglet ensuite. Un
 * relais injecte un script dans chaque onglet Roblox ouvert : relayer le refus
 * de v1 avant meme d'essayer v2 coutait ces injections pour chaque trade a
 * bundle. Seule une version qui a echoue en direct est relayee : un v1 qui
 * repond vide repondrait vide depuis l'onglet aussi.
 */
export async function getTrade(id, hint = null) {
  let v1Result = null;
  const errors = new Map();   // version -> erreur de l'appel direct

  const accept = (base, raw) => {
    const d = normalizeTradeDetail(raw, hint);
    if (itemCount(d) || robuxTotal(d)) return d;
    if (base === TRADES) v1Result = v1Result || d;
    return null;
  };

  for (const base of [TRADES, TRADES_V2]) {
    try {
      const d = accept(base, await apiGet(`${base}/trades/${id}`, { allowRelay: false }));
      if (d) return d;
    } catch (e) {
      if (e?.isRate) throw e;   // limite atteinte : insister la prolongerait
      errors.set(base, e);
    }
  }

  // v1 refuse par construction les trades a bundle : v2 passe alors en premier.
  const order = errors.get(TRADES)?.status === 403 ? [TRADES_V2, TRADES] : [TRADES, TRADES_V2];
  let relayNote = '';
  for (const base of order) {
    if (!errors.has(base)) continue;
    const relayed = await relayFetch(`${base}/trades/${id}`);
    if (!relayed?.body) { relayNote = relayed?.note || relayNote; continue; }
    try {
      const d = accept(base, JSON.parse(relayed.body));
      if (d) return d;
    } catch { /* corps illisible */ }
  }

  if (v1Result) return v1Result;     // v2 muet : on rend ce que v1 a donne
  const first = errors.get(TRADES) || errors.get(TRADES_V2);
  throw relayNote ? new ApiError(`${first.message} : ${relayNote}`, first.status, first.retryAfter) : first;
}

/** Le détail par la v1, dix fois plus large que la v2. null : elle ne sait pas le décrire en entier (un bundle), à relire
 *  par la v2. Un côté sans item en est le signe : on ne peut pas proposer un trade sans item de chaque côté. */
export async function getTradeFast(id) {
  try {
    const d = normalizeTradeDetail(await apiGet(`${TRADES}/trades/${Number(id)}`, { allowRelay: false, retryOn429: false, gate: 'trades-v1' }));
    return d?.offers?.length === 2 && d.offers.every(o => o.userAssets.length) ? d : null;
  } catch (e) {
    if ([400, 403, 404].includes(e?.status)) return null;
    throw e;
  }
}

/** Les Robux entrés et sortis sur les douze derniers mois (page « Transactions », résumé). Quota serré : 5 par minute. */
export function robuxTotals(userId) {
  return apiGet(`https://apis.roblox.com/transaction-records/v1/users/${Number(userId)}/transaction-totals?timeFrame=Year&transactionType=summary`,
    { allowRelay: false, retryOn429: false, ownQuota: true });
}

/** Le détail d'un trade en une requête : la v2 décrit tout, bundles compris. getTrade en coûte deux pour un trade à bundle. */
export async function getTradeOnce(id) {
  const d = normalizeTradeDetail(await apiGet(`${TRADES_V2}/trades/${Number(id)}`, { allowRelay: false, retryOn429: false }));
  return itemCount(d) || robuxTotal(d) ? d : getTrade(id);
}

/**
 * Les exemplaires exacts d'un trade, par joueur : { [userId]: [{ id (UUID v2), assetId, bundleId, serialNumber }] }.
 * Le détail v1 ne donne qu'un userAssetId, que l'inventaire échangeable (v2) ne connaît pas : sans ça, on ne peut
 * dire « parti » que pour l'objet, pas pour CET exemplaire (13 déc.). Une requête, sans relais par un onglet.
 */
export async function getTradeInstances(id) {
  const d = normalizeTradeDetail(await apiGet(`${TRADES_V2}/trades/${Number(id)}`, { allowRelay: false }));
  const out = {};
  for (const o of d?.offers || []) {
    out[o.user.id] = o.userAssets.filter(i => i.instanceId)
      .map(i => ({ id: i.instanceId, assetId: i.assetId, bundleId: i.bundleId, serialNumber: i.serialNumber }));
  }
  return out;
}

/**
 * Teste toute la chaine de recuperation d'un trade et renvoie un rapport brut.
 * Sert a diagnostiquer un trade qui refuse de s'evaluer sans avoir a deviner.
 */
export async function probeTradeDetail(id) {
  const report = [];
  const clean = String(id).replace(/[^0-9]/g, '');
  if (!clean) return [{ etape: 'entrée', erreur: 'identifiant de trade invalide' }];

  for (const [label, base] of [['v1', TRADES], ['v2', TRADES_V2]]) {
    const url = `${base}/trades/${clean}`;
    try {
      const r = await fetch(url, { credentials: 'include', headers: { Accept: 'application/json' } });
      const body = await r.text();
      const line = { etape: `${label} direct`, statut: r.status, extrait: body.slice(0, 260) };
      if (r.ok) {
        try {
          const j = JSON.parse(body);
          line.cles = Object.keys(j).join(', ');
          const n = normalizeTradeDetail(j);
          line.clesOffre = Object.keys(n?.offers?.[0] || {}).join(', ') || '(aucune offre)';
          line.objetsReconnus = itemCount(n);
          const first = n?.offers?.[0]?.userAssets?.[0];
          if (first) line.premierObjet = `assetId=${first.assetId} bundleId=${first.bundleId} « ${first.name} »`;
        } catch { line.cles = '(JSON illisible)'; }
      }
      report.push(line);
    } catch (e) {
      report.push({ etape: `${label} direct`, erreur: String(e?.message || e) });
    }
  }

  for (const [label, base] of [['v1', TRADES], ['v2', TRADES_V2]]) {
    const relayed = await relayFetch(`${base}/trades/${clean}`);
    report.push(relayed?.body
      ? { etape: `${label} via onglet`, statut: relayed.status, extrait: relayed.body.slice(0, 260) }
      : { etape: `${label} via onglet`, note: relayed?.note || 'indisponible' });
  }
  return report;
}

/* ========================= agir sur un trade ============================ */

/**
 * Rejoue une requete depuis un onglet roblox.com ouvert. La page y est
 * first-party : elle a le cookie, le bon `Origin`, et peut aller chercher elle
 * meme un jeton CSRF frais. C'est le chemin le plus fiable pour une ECRITURE.
 *
 * 4 déc. (« on ne peut plus envoyer de trade ») : le site joint désormais à ses
 * écritures sur trades.roblox.com (et presque toutes ses API) l'en-tête
 * `x-bound-auth-token`, signé par une clé liée au navigateur. Le relais tourne
 * donc dans le monde de la page (`MAIN`) et demande cet en-tête au site lui-même
 * (`CoreRobloxUtilities.boundAuthTokensHttpUtil.buildConfigBoundAuthToken`, la
 * fonction que son propre client HTTP appelle) : l'extension ne voit ni ne
 * manipule jamais la clé. Sans cette fonction, l'envoi part comme avant.
 */
function relayPost(url, body = '{}', extra = {}, method = 'POST') {
  return relayInTabs(url, async (u, b, x, m) => {
    const bound = async () => {
      try {
        const util = globalThis.CoreRobloxUtilities?.boundAuthTokensHttpUtil;
        if (typeof util?.buildConfigBoundAuthToken !== 'function') return {};
        const cfg = await util.buildConfigBoundAuthToken({ url: u, method: m, data: b });
        const v = cfg?.headers?.['x-bound-auth-token'];
        return v ? { 'x-bound-auth-token': String(v) } : {};
      } catch { return {}; }
    };
    const send = async (token) => fetch(u, {
      method: m,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...x, ...(await bound()), ...(token ? { 'x-csrf-token': token } : {}) },
      body: b
    });
    try {
      // Le jeton CSRF de la page, s'il y est ; sinon Roblox refuse le premier
      // envoi et joint un jeton frais : c'est le protocole normal, pas une erreur.
      let r = await send(document.querySelector('meta[name="csrf-token"]')?.dataset?.token || '');
      if (r.status === 403) {
        const token = r.headers.get('x-csrf-token');
        if (token) r = await send(token);
      }
      // Vérification en deux étapes exigée : Roblox décrit le défi dans ces en-têtes.
      const ch = ['rblx-challenge-id', 'rblx-challenge-type', 'rblx-challenge-metadata'].map(h => r.headers.get(h) || '');
      return { ok: r.ok, status: r.status, body: await r.text(), ch, wait: Number(r.headers.get('retry-after')) || Number(r.headers.get('x-ratelimit-reset')) || 0 };
    } catch (e) {
      return { ok: false, status: 0, body: String(e) };
    }
  }, { firstAnswer: true, args: [body, extra, method], world: 'MAIN' });
}

/** Le code d'erreur Roblox d'un corps de réponse (`errors[0].code`), ou null. */
const errorCodeOf = (text) => {
  try { const c = JSON.parse(text || '{}')?.errors?.[0]?.code; return Number.isFinite(c) ? c : null; } catch { return null; }
};

/**
 * 4 déc. : le nouvel écran de trade de Roblox demande la vérification en deux étapes par le code
 * d'erreur 23 (`TradeFrictionEncountered`), sans en-têtes `rblx-challenge-*`. Le site appelle
 * alors `trade-friction/two-step-verification/generate` puis `…/redeem` et renvoie le trade.
 */
export const TRADE_FRICTION = 23;
const frictionChallenge = () => ({ id: 'trade-friction', type: 'tradefriction', at: Date.now(), meta: { actionType: 'ItemTrade' } });

/**
 * 4 déc. : Roblox répond 200 SANS créer le trade quand le compte est sous restriction économique
 * (`{ FailureReason, ExpirationTimeInMinutes }`) ; son site l'affiche comme une erreur. Avant, RoNote
 * le prenait pour un succès.
 */
export function economicRestriction(text) {
  let j = null;
  try { j = JSON.parse(text || '{}'); } catch { return null; }
  if (!j || j.FailureReason === undefined || j.ExpirationTimeInMinutes === undefined) return null;
  const hours = Math.max(1, Math.ceil((Number(j.ExpirationTimeInMinutes) || 0) / 60));
  return Object.assign(new ApiError(`Roblox bloque tes trades (${j.FailureReason || 'restriction'}) : encore ${hours > 24 ? `${Math.ceil(hours / 24)} j` : `${hours} h`}`, 403),
    { restriction: String(j.FailureReason || ''), hours });
}

/** Le numéro d'un trade créé : `tradeId` (ce que lit le nouveau site) ou `id` (avant). */
export function createdTradeId(text) {
  try { const j = JSON.parse(text || '{}'); return Number(j?.tradeId ?? j?.id) || null; } catch { return null; }
}

/** Le défi « vérification en deux étapes » d'une réponse Roblox, ou null. */
function readChallenge([id, type, raw] = []) {
  if (!id || !type) return null;
  let meta = {};
  try { meta = JSON.parse(atob(raw || '')); } catch { /* métadonnées illisibles */ }
  return { id, type, meta };
}
const challengeOf = (res) => readChallenge(['rblx-challenge-id', 'rblx-challenge-type', 'rblx-challenge-metadata']
  .map(h => res?.headers?.get?.(h) || ''));

/**
 * 4 déc. : hôtes dont une écriture directe a été refusée (401/403, sans défi) puis acceptée depuis un
 * onglet : il leur manquait l'en-tête signé que seul l'onglet sait joindre. Pour le reste de la session
 * du worker, leurs écritures partent tout de suite par l'onglet : plus de requête vouée à l'échec, ni
 * d'écritures non signées répétées chez Roblox. Sans onglet ouvert, le chemin direct reste tenté.
 */
const tabFirst = new Set();
const hostOf = (url) => { try { return new URL(url).host; } catch { return ''; } };
export const prefersTab = (url) => tabFirst.has(hostOf(url));

/* L'heure de Roblox (l'en-tête Date de ses réponses à nos écritures, jamais prises en cache) : le code 2FA en dépend,
   et un PC décalé donnait des codes toujours refusés. Sous 3 s d'écart, c'est le temps du trajet : ignoré. */
let clockSkew = 0;
function noteClock(res) {
  const at = Date.parse(res?.headers?.get?.('date') || '');
  if (at) clockSkew = Math.abs(at - Date.now()) > 3000 ? at - Date.now() : 0;
}
export const robloxNow = () => Date.now() + clockSkew;

async function apiPost(url, payload = {}, extra = {}, method = 'POST') {
  // `_via` (25 nov.) : une action rejouée après la 2SV repart par le chemin qui a reçu le défi, et UNE fois :
  // le jeton de vérification ne sert qu'une fois, un second envoi (direct puis onglet) en redemandait un.
  const { _via: only, ...hdrs } = extra || {};
  extra = hdrs;
  const body = JSON.stringify(payload);
  const send = async () => {
    const headers = { 'Content-Type': 'application/json', ...extra };
    if (csrfToken) headers['x-csrf-token'] = csrfToken;
    const r = await fetchWithTimeout(url, { method, credentials: 'include', headers, body });
    noteClock(r);
    return r;
  };

  let res = null, netErr = null, relayed = null;
  if (!only && tabFirst.has(hostOf(url))) {
    relayed = await relayPost(url, body, extra, method);
    if (!relayed?.status) relayed = null;          // aucun onglet n'a répondu : le chemin direct, comme avant
  }
  if (!relayed && only !== 'onglet') { try { res = await send(); } catch (e) { netErr = e; } }

  // Jeton perime ou absent : Roblox en renvoie un frais dans l'en-tete du refus.
  const fresh = res?.headers?.get?.('x-csrf-token');
  if (fresh && fresh !== csrfToken) {
    csrfToken = fresh;
    if (!res.ok) { try { res = await send(); } catch (e) { netErr = e; } }
  }
  const sales = url.startsWith(SALES);
  if (sales && res?.ok) noteQuota(url, res, 'sales');
  if (res?.ok) return { ok: true, via: 'direct', body: await res.text().catch(() => '') };
  const pause = Number(res?.headers?.get?.('retry-after')) || Number(res?.headers?.get?.('x-ratelimit-reset')) || 0;
  if (sales && res?.status === 429) {
    const wait = pause || 10;
    holdBack(url, wait, 'sales');
    throw new ApiError('HTTP 429', 429, wait);
  }
  // Un défi dès l'envoi direct : le relais en déclencherait un second, inutile.
  const direct = challengeOf(res);
  if (direct) throw Object.assign(new ApiError('vérification en deux étapes requise', 403), { challenge: { ...direct, via: 'direct' } });
  const directText = res ? await res.clone().text().catch(() => '') : '';
  // La vérification des trades (code 23) vaut pour le compte : la redemander depuis un onglet ne change rien.
  if (errorCodeOf(directText) === TRADE_FRICTION) {
    throw Object.assign(new ApiError('vérification en deux étapes requise', res.status), { code: TRADE_FRICTION, challenge: frictionChallenge() });
  }

  // Le service worker n'a pas toujours le cookie ni le bon Origin. Depuis un
  // onglet Roblox, la requete est indistinguable de celle du site.
  // Freiné (429) : le redemander depuis un onglet compterait double sur la même limite.
  if (!relayed && only !== 'direct' && res?.status !== 429) relayed = await relayPost(url, body, extra, method);
  if (relayed?.ok) {
    if (res?.status === 401 || res?.status === 403) tabFirst.add(hostOf(url));
    return { ok: true, via: 'onglet', body: relayed.body || '' };
  }
  const relCh = readChallenge(relayed?.ch);
  if (relCh) throw Object.assign(new ApiError('vérification en deux étapes requise', 403), { challenge: { ...relCh, via: 'onglet' } });

  let reason = netErr ? `Réseau: ${netErr.message}` : `HTTP ${res?.status ?? 0}`;
  const text = relayed?.body || directText;
  const code = errorCodeOf(text);
  if (code === TRADE_FRICTION) {
    throw Object.assign(new ApiError('vérification en deux étapes requise', relayed?.status || 403), { code, challenge: frictionChallenge() });
  }
  // Roblox explique souvent le refus dans le corps : « Trade is not active »…
  try {
    const msg = JSON.parse(text || '{}')?.errors?.[0]?.message;
    if (msg) reason = msg;
  } catch { /* corps illisible : on garde le statut */ }
  throw Object.assign(new ApiError(reason, relayed?.status || res?.status || 0, relayed?.wait || pause), { code });
}

/* ================ vérification en deux étapes (2SV) ================
 * Le protocole du site Roblox : (1) l'action renvoie 403 avec un défi
 * (`rblx-challenge-*`) ; (2) on lit le mode de vérification du compte et,
 * pour l'e-mail ou le SMS, on demande l'envoi du code ; (3) le code donne un
 * `verificationToken` ; (4) `challenge/v1/continue` valide le défi ; (5) on
 * rejoue l'action avec les en-têtes du défi résolu. */
const TSV = 'https://twostepverification.roblox.com/v1';
const MEDIA = { authenticator: 'authenticator', email: 'email', sms: 'sms' };

/** Prépare la saisie : rend le mode (`authenticator`, `email`, `sms`), ou null si l'extension ne sait pas le passer (clé de sécurité…). */
export async function twoStepStart(ch, userId = 0) {
  if (ch?.type === 'tradefriction') {
    // La vérification des trades (4 déc.) : Roblox ouvre le défi à la demande ; le relancer (« renvoyer le
    // code ») garde le même défi. `ch` est gardé tel quel par le service worker pendant la saisie.
    const me = Number(ch.meta?.userId || userId);
    if (!me) return null;
    if (!ch.meta?.challengeId) {
      const g = await apiPost(`${TRADES}/trade-friction/two-step-verification/generate`, {});
      let cid = '';
      try { const j = JSON.parse(g.body || '""'); cid = typeof j === 'string' ? j : String(j?.challengeId || ''); } catch { /* réponse illisible */ }
      if (!cid) return null;
      ch.meta = { ...ch.meta, challengeId: cid };
    }
    ch.meta = { ...ch.meta, userId: me, actionType: 'ItemTrade' };
  } else if (ch?.type !== 'twostepverification') return null;
  const uid = Number(ch.meta?.userId), cid = ch.meta?.challengeId, actionType = ch.meta?.actionType || 'Generic';
  if (!uid || !cid) return null;
  let media = 'authenticator';
  try {
    const q = new URLSearchParams({ challengeId: cid, actionType });
    const j = await apiGet(`${TSV}/users/${uid}/configuration?${q}`);
    media = String(j?.primaryMediaType || 'Authenticator').toLowerCase();
  } catch { /* configuration illisible : l'application d'authentification est la plus courante */ }
  media = MEDIA[media] || null;
  if (media === 'email' || media === 'sms') await apiPost(`${TSV}/users/${uid}/challenges/${media}/send-code`, { challengeId: cid, actionType });
  return media;
}

/** Le mode principal de la 2SV du compte (`authenticator`, `email`, `sms`), ou null : celui que la fenêtre de Roblox demande d'abord. */
export async function twoStepPrimary(userId) {
  const j = await apiGet(`${TSV}/users/${Number(userId)}/configuration`);
  return MEDIA[String(j?.primaryMediaType || '').toLowerCase()] || null;
}

/** Vérifie le code et valide le défi ; rend les en-têtes à joindre quand on rejoue l'action. */
export async function twoStepFinish(ch, media, code) {
  const uid = Number(ch.meta?.userId), cid = ch.meta?.challengeId, actionType = ch.meta?.actionType || 'Generic';
  const clean = String(code || '').replace(/\D/g, '');
  if (!MEDIA[media] || !clean) throw Object.assign(new ApiError('code invalide', 400), { badCode: true });
  let token = '';
  try {
    const v = await apiPost(`${TSV}/users/${uid}/challenges/${media}/verify`, { challengeId: cid, actionType, code: clean });
    token = JSON.parse(v.body || '{}')?.verificationToken || '';
  } catch (e) {
    // Seul un refus du code est un « mauvais code » : trop d'essais, réseau ou panne de Roblox ne doivent pas
    // faire croire à l'utilisateur que son code (ou sa clé du code automatique) est faux.
    if (e?.status === 429) throw new ApiError('trop d’essais : attends une minute avant de recommencer', 429);
    if (e?.status !== 400 && e?.status !== 403) throw e;
    throw Object.assign(new ApiError('code refusé', e.status), { badCode: true });
  }
  if (!token) throw Object.assign(new ApiError('code refusé', 400), { badCode: true });
  if (ch.type === 'tradefriction') {
    // Le site échange le jeton contre l'autorisation de trader, puis renvoie le trade tel quel : aucun en-tête.
    const r = await apiPost(`${TRADES}/trade-friction/two-step-verification/redeem`, { challengeToken: cid, verificationToken: token });
    if (/^\s*false\s*$/i.test(r.body || '')) throw new ApiError('vérification refusée par Roblox', 403);
    return {};
  }
  const meta = { verificationToken: token, rememberDevice: false, challengeId: cid, actionType };
  await apiPost('https://apis.roblox.com/challenge/v1/continue',
    { challengeId: ch.id, challengeType: ch.type, challengeMetadata: JSON.stringify(meta) });
  return { 'rblx-challenge-id': ch.id, 'rblx-challenge-type': ch.type, 'rblx-challenge-metadata': btoa(JSON.stringify(meta)),
    ...(ch.via ? { _via: ch.via } : {}) };
}

/**
 * Refuse un trade. Le MEME endpoint annule un trade qu'on a envoye : Roblox
 * n'expose pas de « cancel », le site appelle `decline` dans les deux sens.
 * Irreversible cote Roblox : la confirmation se fait dans l'interface.
 */
export function declineTrade(tradeId) {
  const id = String(tradeId).replace(/[^0-9]/g, '');
  if (!id) throw new ApiError('identifiant de trade invalide', 0);
  return apiPost(`${TRADES}/trades/${id}/decline`);
}

/**
 * Accepte un trade reçu. Irreversible cote Roblox : la confirmation se fait
 * dans l'interface (deux clics). Roblox peut exiger une verification en deux
 * etapes avant d'accepter : l'extension ne sait pas la passer, elle le dit
 * (`ApiError#challenge`) et le popup ouvre le trade sur roblox.com.
 */
export async function acceptTrade(tradeId, headers = {}) {
  const id = String(tradeId).replace(/[^0-9]/g, '');
  if (!id) throw new ApiError('identifiant de trade invalide', 0);
  try {
    const res = await apiPost(`${TRADES}/trades/${id}/accept`, {}, headers);
    const blocked = economicRestriction(res.body);
    if (blocked) throw blocked;
    return res;
  } catch (e) {
    if (isChallenge(e)) e.challenge ||= true;
    throw e;
  }
}

/* ===================== mettre un item en vente (24 nov.) =====================
 * Le chemin du site Roblox lui-même (ItemDetailsLimitedInventory.js, lu le 24/11) :
 * les limiteds classiques passent aussi par les collectibles.
 *   1. catalog/v1/catalog/items/details → collectibleItemId ;
 *   2. marketplace-sales …/get-resale-parameters → frais (30 %, 1 R$ mini) et prix plancher ;
 *   3. …/resellable-instances?ownerType=User&ownerId= → mes copies (isHeld, saleState) ;
 *   4. PATCH …/item/{item}/instance/{copie}/resale { price, isOnSale, sellerId, sellerType, collectibleProductId }.
 * La 2SV (« resale-friction ») revient en en-têtes rblx-challenge-* : même parcours qu'accepter un trade.
 */
const SALES = 'https://apis.roblox.com/marketplace-sales/v1/item';

/** Les fiches catalogue de plusieurs items en une requête (120 au plus) : meilleur prix de revente compris (watchlist). */
export async function getCatalogDetails(items) {
  const res = await apiPost(`${CATALOG}/catalog/items/details`, { items: items.slice(0, 120) });
  return JSON.parse(res.body || '{}').data || [];
}

const saleIds = new Map();   // item → identifiant de vente : il ne change jamais
const bests = new Map();     // item → { at, best } : le moins cher en vente
const quotes = new Map();    // compte + item → { at, q } : mes copies, tenues à jour par nos propres envois
const QUOTE_MS = 60 * 1000;
const saleItem = (kind, id) => ({ itemType: kind === 'bundle' ? 'Bundle' : 'Asset', id: Number(id) });
const saleKey = (kind, id) => (kind === 'bundle' ? 'Bundle' : 'Asset') + Number(id);
async function readSaleItems(items) {
  for (let i = 0; i < items.length; i += 120) for (const d of await getCatalogDetails(items.slice(i, i + 120))) {
    if (d.collectibleItemId) saleIds.set(d.itemType + d.id, d.collectibleItemId);
    bests.set(d.itemType + d.id, { at: Date.now(), best: Number(d.lowestResalePrice) || 0 });
  }
}
/** Les identifiants de vente de tout un lot, 120 par requête. */
export const prepareSales = (items) => readSaleItems(items.map(i => saleItem(i.kind, i.id)).filter(i => i.id && !saleIds.has(i.itemType + i.id)));

/** Le moins cher en vente, relu au plus une fois par minute (`fresh` : tout de suite). */
export async function bestResale(kind, id, fresh = false) {
  const k = saleKey(kind, id);
  if (fresh || !(Date.now() - bests.get(k)?.at < QUOTE_MS)) await readSaleItems([saleItem(kind, id)]);
  return bests.get(k)?.best || 0;
}

/** Un numéro qui se vend plus cher que les autres : les 100 premiers, 777, 1234… Jamais vendu avec le lot. Exposé pour les tests. */
export function rareSerial(n) {
  const s = String(n ?? '');
  return Number(n) > 0 && (Number(n) <= 100 || s === '1337' || (s.length > 2 && (/^(\d)\1+$/.test(s) || '123456789'.startsWith(s))));
}
/** Dans quel ordre s'en séparer : les numéros ordinaires d'abord, du plus grand au plus petit. */
const dullFirst = (a, b) => rareSerial(a.serial) - rareSerial(b.serial) || (b.serial || 0) - (a.serial || 0);

/** Ce qu'il faut savoir avant de confirmer : copies vendables, plancher, frais. `params` à false : sans les frais ni le plancher (une requête de moins). */
export async function resaleQuote(userId, kind, id, { params = true } = {}) {
  const uid = Number(userId), iid = Number(id);
  if (!uid || !iid) throw new ApiError('item inconnu', 0);
  await prepareSales([{ kind, id: iid }]);
  const cid = saleIds.get(saleKey(kind, iid));
  if (!cid) throw new ApiError('cet item ne se revend pas', 0);
  const page = (cursor) => apiGet(`${SALES}/${cid}/resellable-instances?${new URLSearchParams({ cursor, ownerType: 'User', ownerId: String(uid), limit: '100' })}`, { gate: 'sales' });
  const [par, inst] = await Promise.all([params ? saleParams(cid) : null, page('')]);
  const all = [...(inst?.itemInstances || [])];
  // Plus de 100 copies : la suite, 1 000 au plus.
  for (let next = inst?.nextPageCursor, n = 1; next && n < 10; n++) { const more = await page(next); all.push(...(more?.itemInstances || [])); next = more?.nextPageCursor; }
  const copies = all.filter(c => !c.isHeld).map(c => ({ instance: c.collectibleInstanceId, product: c.collectibleProductId, serial: c.serialNumber ?? null, rare: rareSerial(c.serialNumber),
    on: c.saleState === 'OnSale', price: Number(c.price ?? c.resalePrice) || 0 }));
  const sold = copies.filter(c => c.on);
  const q = {
    cid, fee: Number(par?.resalePercentageFee) || 30, minFee: Number(par?.minimumFee) || 1, floor: Number(par?.priceFloor) || 0,
    owned: all.length, held: all.length - copies.length, onSale: sold.length,
    copy: copies.filter(c => !c.on).sort(dullFirst)[0] || null, copies,
    // 7 déc. : la copie déjà en vente, pour « Modifier le prix » (son prix si Roblox le donne, sinon 0)
    listed: sold[0] || null
  };
  quotes.set(`${uid}:${saleKey(kind, iid)}`, { at: Date.now(), q, params });
  return q;
}
/** Frais et plancher d'un item, gardés 10 min. */
const paramsOf = new Map();
async function saleParams(cid) {
  const hit = paramsOf.get(cid);
  if (hit && Date.now() - hit.at < 600e3) return hit.v;
  const v = await apiGet(`${SALES}/${cid}/get-resale-parameters`, { gate: 'sales' });
  paramsOf.set(cid, { at: Date.now(), v });
  return v;
}
/** Le devis de moins d'une minute, sinon un neuf : une vente en lot ne relit pas les copies à chaque envoi. */
export function recentQuote(userId, kind, id, { params = true } = {}) {
  const hit = quotes.get(`${Number(userId)}:${saleKey(kind, id)}`);
  return hit && Date.now() - hit.at < QUOTE_MS && (hit.params || !params) ? hit.q : resaleQuote(userId, kind, id, { params });
}

/** Ce que le vendeur touche : le prix moins les frais Roblox. Exposé pour les tests. */
export const resaleNet = (price, fee = 30, minFee = 1) => Math.max(0, price - Math.max(minFee, Math.floor(price * fee / 100)));

/**
 * Met UNE copie en vente à `price`. Re-vérifie tout juste avant (copie libre, plancher).
 * `edit` (7 déc.) : change le prix de la copie DÉJÀ en vente, même PATCH sur cette copie-là.
 */
export async function putOnSale(userId, kind, id, price, headers = {}, edit = false) {
  const p = Math.floor(Number(price));
  const q = await resaleQuote(userId, kind, id);
  const copy = edit ? q.listed : q.copy;
  if (!copy) throw new ApiError(edit ? 'aucune copie en vente' : q.held ? 'toutes tes copies sont en hold' : 'aucune copie à mettre en vente', 0);
  if (!(p >= Math.max(1, q.floor))) throw new ApiError(`prix minimum : ${q.floor} R$`, 0);
  const url = `${SALES}/${q.cid}/instance/${copy.instance}/resale`;
  try {
    await through(url, () => apiPost(url,
      { price: p, isOnSale: true, sellerId: Number(userId), sellerType: 'User', collectibleProductId: copy.product }, headers, 'PATCH'), 'sales');
  } catch (e) {
    if (isChallenge(e)) e.challenge ||= true;
    throw e;
  }
  quotes.delete(`${Number(userId)}:${saleKey(kind, id)}`);
  return { ok: true, price: p, net: resaleNet(p, q.fee, q.minFee), serial: copy.serial, edit: !!edit };
}

/**
 * La vente en lot (25 déc.) : `count` copies du même item à `price`, ou toutes retirées (`off`). Celles déjà en vente
 * d'abord : elles changent de prix. Relançable : une copie déjà au bon prix, ou dans `done`, n'est pas renvoyée ; une
 * erreur porte `done`, pour reprendre après une pause ou un code.
 * `only` : seulement ces copies-là (content/item-sell.js). Sans lui, un numéro rare n'est jamais mis en vente : `kept`.
 * Une requête par copie (Roblox n'en a pas de groupée), plus une pour lire les copies si on ne les connaît pas déjà.
 */
export async function sellMany(userId, kind, id, { price = 0, count = 1, off = false, only = null, done = [], headers = {} } = {}) {
  const p = Math.floor(Number(price)), sent = [...done], key = `${Number(userId)}:${saleKey(kind, id)}`;
  if (!off && !(p >= 1)) throw new ApiError('prix minimum : 1 R$', 0);
  const step = async (run) => {
    try { return await run(); } catch (e) {
      if (isChallenge(e)) e.challenge ||= true;
      if (!e.challenge && !e.isRate) quotes.delete(key);        // une copie vendue ou partie entre-temps : on relira
      e.done = sent; throw e;
    }
  };
  const q = await step(() => recentQuote(userId, kind, id, { params: false }));
  if (!off && p < q.floor) throw new ApiError(`prix minimum : ${q.floor} R$`, 0);
  const want = Math.max(0, Math.floor(Number(count)) || 0);
  let pick, kept = [];
  if (only) pick = q.copies.filter(c => only.includes(c.instance) && (c.on || !off));
  else if (off) pick = q.copies.filter(c => c.on || sent.includes(c.instance));
  else {
    // Celles déjà passées restent dans le compte : une reprise ne va pas en chercher d'autres.
    const line = [...q.copies].sort((a, b) => sent.includes(b.instance) - sent.includes(a.instance) || b.on - a.on || dullFirst(a, b));
    pick = line.filter(c => c.on || !c.rare).slice(0, want);
    kept = pick.length < want ? line.filter(c => !c.on && c.rare).map(c => c.serial).sort((a, b) => a - b) : [];
  }
  if (!pick.length && !off && !kept.length) throw new ApiError(q.held ? 'toutes tes copies sont en hold' : 'aucune copie à mettre en vente', 0);
  for (const c of pick) {
    if (sent.includes(c.instance) || (!off && c.on && c.price === p)) continue;
    const url = `${SALES}/${q.cid}/instance/${c.instance}/resale`;
    try {
      await step(() => through(url, () => apiPost(url,
        { price: off ? c.price : p, isOnSale: !off, sellerId: Number(userId), sellerType: 'User', collectibleProductId: c.product }, headers, 'PATCH'), 'sales'));
    } catch (e) {
      // Refusé : si c'est le prix plancher, le dire clairement (lu seulement dans ce cas).
      const floor = !off && e.status === 400 ? Number((await saleParams(q.cid).catch(() => null))?.priceFloor) || 0 : 0;
      throw p < floor ? Object.assign(new ApiError(`prix minimum : ${floor} R$`, 0), { done: sent }) : e;
    }
    headers = {};                       // un code ne vaut que pour un envoi
    sent.push(c.instance);
    c.on = !off; if (!off) c.price = p;
  }
  return { ok: true, total: pick.length, kept };
}

/** Roblox exige une verification en deux etapes : l'extension ne la passe pas. */
const isChallenge = (e) => e instanceof ApiError && (!!e.challenge || ((e.status === 403 || e.status === 0)
  && /challenge|verif|two.?step|2sv/i.test(e.message)));

/**
 * Contre-offre sur un trade recu, par l'API v2 (celle du site Roblox) : chaque cote
 * est une liste d'exemplaires `collectibleItemInstanceId`, ce qui couvre les visages
 * (bundles) et les limiteds UGC, que la v1 (userAssetIds) ne sait pas envoyer.
 * `give` : mes exemplaires, `get` : ceux du partenaire. Roblox limite chaque cote a
 * 4 objets et refuse lui-meme ce qui ne tient pas (hold, Robux au-dela de la moitie
 * de la valeur) : son message remonte tel quel.
 */
export async function counterTrade(tradeId, { myId, partnerId, give = [], get = [], giveRobux = 0, getRobux = 0 }, headers = {}) {
  return postOffer(String(tradeId).replace(/[^0-9]/g, ''), { myId, partnerId, give, get, giveRobux, getRobux }, headers);
}

/** 25 nov. : un NOUVEAU trade, composé dans le popup, par la même API v2 que la contre-offre. */
export async function sendTrade(offer, headers = {}) {
  return postOffer(null, offer, headers);
}

/** Contre-offre (`id`) ou nouveau trade (`id` null) : les deux côtés en exemplaires v2. */
async function postOffer(id, { myId, partnerId, give = [], get = [], giveRobux = 0, getRobux = 0 }, headers = {}) {
  const ids = (list) => list.map(String).filter(isInstanceId);
  const robux = (n) => Math.max(0, Math.floor(Number(n) || 0));
  if (id === '' || !Number(myId) || !Number(partnerId)) throw new ApiError('contre-offre incomplète', 0);
  const senderOffer = { userId: Number(myId), robux: robux(giveRobux), collectibleItemInstanceIds: ids(give) };
  const recipientOffer = { userId: Number(partnerId), robux: robux(getRobux), collectibleItemInstanceIds: ids(get) };
  if (ids(give).length !== give.length || ids(get).length !== get.length) throw new ApiError('objet non identifié', 0);
  if (!recipientOffer.collectibleItemInstanceIds.length && !recipientOffer.robux) throw new ApiError('demande au moins un objet', 0);
  if (!senderOffer.collectibleItemInstanceIds.length && !senderOffer.robux) throw new ApiError('offre au moins un objet', 0);
  try {
    const res = await apiPost(id ? `${TRADES_V2}/trades/${id}/counter` : `${TRADES_V2}/trades/send`, { senderOffer, recipientOffer }, headers);
    const blocked = economicRestriction(res.body);
    if (blocked) throw blocked;
    return res;
  } catch (e) {
    if (isChallenge(e)) e.challenge ||= true;
    throw e;
  }
}

/**
 * 1er déc. : Roblox accepte-t-il un trade entre moi et ce joueur ? (réglages de trade du joueur,
 * compte limité, moi-même…) `{ canTrade, status }`, gardé 5 min par joueur. Sans réponse : null.
 */
const canTradeCache = new Map();
export async function canTradeWith(userId) {
  const uid = Number(userId);
  const hit = canTradeCache.get(uid);
  if (hit && Date.now() - hit.at < 5 * 60e3) return hit.v;
  try {
    const j = await apiGet(`${TRADES}/users/${uid}/can-trade-with`, { allowRelay: false });
    const v = { canTrade: j?.canTrade !== false, status: String(j?.status || '') };
    capSet(canTradeCache, uid, { at: Date.now(), v });
    return v;
  } catch (e) { return e?.status === 429 ? { limited: true } : null; }   // freiné : le mass send fait une pause au lieu d'envoyer à l'aveugle
}

/**
 * 8 déc. : ce joueur a-t-il Roblox Premium ? Sans Premium, Roblox refuse les Robux de son côté d'un trade
 * (MYd : « impossible d'ajouter des Robux »). L'appel du badge Premium des profils ; true, false, ou null
 * si Roblox ne répond pas (on ne bloque alors rien). En cache 6 h : le Premium change rarement.
 */
// Un Mass send interroge des centaines de joueurs : ces caches mémoire gardent les 500 derniers, pas tous.
const capSet = (m, k, v, cap = 500) => { m.delete(k); if (m.size >= cap) m.delete(m.keys().next().value); m.set(k, v); };
const premiumCache = new Map();
export async function hasPremium(userId) {
  const uid = Number(userId);
  if (!uid) return null;
  const hit = premiumCache.get(uid);
  if (hit && Date.now() - hit.at < 6 * 3600e3) return hit.v;
  try {
    const j = await apiGet(`https://premiumfeatures.roblox.com/v1/users/${uid}/validate-membership`, { allowRelay: false });
    if (typeof j !== 'boolean') return null;
    capSet(premiumCache, uid, { at: Date.now(), v: j });
    return j;
  } catch { return null; }
}

/* 29 déc. : les jeux favoris (popup/quickjoin.js). Tout est public, rien ne demande d'être connecté. */
const GAMES = 'https://games.roblox.com';
const pubGet = (url) => apiGet(url, { allowRelay: false });
const gameId = (x) => (Number.isSafeInteger(Number(x)) && Number(x) > 0 ? Number(x) : 0);

/** Les icônes des jeux, en un appel : universe → adresse. */
async function gameIcons(universeIds) {
  if (!universeIds.length) return new Map();
  const j = await pubGet(`${THUMBS}/games/icons?universeIds=${universeIds.join(',')}&returnPolicy=PlaceHolder&size=150x150&format=Webp&isCircular=false`).catch(() => null);
  return new Map((j?.data || []).filter(d => d.state === 'Completed').map(d => [Number(d.targetId), String(d.imageUrl || '')]));
}

/** Nom, icône et joueurs en jeu, à jour, de quelques jeux `[{placeId, universeId?}]`. Un jeu introuvable n'est pas rendu. */
export async function getGames(list) {
  const want = (await Promise.all((list || []).slice(0, 20).map(async (g) => {
    const placeId = gameId(g?.placeId);
    if (!placeId) return null;
    const universeId = gameId(g.universeId) || gameId((await pubGet(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`).catch(() => null))?.universeId);
    return universeId ? { placeId, universeId } : null;
  }))).filter(Boolean);
  if (!want.length) return [];
  const ids = [...new Set(want.map(g => g.universeId))];
  // Le nom d'origine vient de `develop` : `games` le traduit dans la langue du navigateur (« Échange Hangout » pour Trade Hangout).
  const [j, own, icons] = await Promise.all([pubGet(`${GAMES}/v1/games?universeIds=${ids.join(',')}`),
    pubGet(`https://develop.roblox.com/v1/universes/multiget?ids=${ids.join('&ids=')}`).catch(() => null), gameIcons(ids)]);
  const names = new Map((own?.data || []).map(d => [Number(d.id), String(d.name || '')]));
  const by = new Map((j?.data || []).map(d => [Number(d.id), d]));
  return want.filter(g => by.has(g.universeId)).map(g => ({ ...g, name: names.get(g.universeId) || String(by.get(g.universeId).name || ''),
    playing: Number(by.get(g.universeId).playing) || 0, thumb: icons.get(g.universeId) || '' }));
}

/** Chercher un jeu par son nom, dans l'ordre de la recherche de Roblox, sans les annonces. */
export async function searchGames(text) {
  const q = new URLSearchParams({ searchQuery: String(text).slice(0, 80), pageToken: '', sessionId: crypto.randomUUID(), pageType: 'all' });
  const j = await pubGet(`https://apis.roblox.com/search-api/omni-search?${q}`);
  const found = (j?.searchResults || []).filter(r => r.contentGroupType === 'Game').map(r => r.contents?.[0])
    .filter(c => gameId(c?.rootPlaceId) && gameId(c.universeId) && !c.isSponsored).slice(0, 12);
  return getGames(found.map(c => ({ placeId: c.rootPlaceId, universeId: c.universeId })));
}

/** Les derniers jeux mis en favoris sur Roblox. */
export async function favoriteGames(userId) {
  const j = await pubGet(`${GAMES}/v2/users/${Number(userId)}/favorite/games?limit=10&sortOrder=Desc`);
  return getGames((j?.data || []).map(g => ({ placeId: g.rootPlace?.id, universeId: g.id })));
}

/**
 * 4 déc. (mass send) : les propriétaires d'un item, cent copies par page, les plus récentes
 * d'abord. Il faut être connecté ; un inventaire privé y laisse un propriétaire vide, qu'on
 * saute. Les bundles (visages) et les items au nouveau format n'y répondent pas (400).
 * @returns { owners: [{ id, name }], next }
 */
export async function getItemOwners(assetId, cursor = '') {
  const q = new URLSearchParams({ limit: '100', sortOrder: 'Desc' });
  if (cursor) q.set('cursor', cursor);
  const j = await apiGet(`https://inventory.roblox.com/v2/assets/${Number(assetId)}/owners?${q}`, { allowRelay: false });
  const owners = [];
  for (const row of j?.data || []) {
    const o = row?.owner;
    if (o && Number(o.id) > 0 && (!o.type || o.type === 'User')) owners.push({ id: Number(o.id), name: String(o.name || '') });
  }
  return { owners, next: String(j?.nextPageCursor || '') };
}

/** Un identifiant d'exemplaire v2 (UUID), le seul que l'API v2 accepte. */
export const isInstanceId = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));

const TRADABLE_PAGES = 15;  // 100 objets (avec tous leurs exemplaires) par page, le maximum accepté (200 : refusé) ; au-delà, `complete: false`

/**
 * Les objets echangeables d'un joueur, exemplaire par exemplaire : la liste que
 * l'editeur de trade de Roblox affiche (`/v2/users/{id}/tradableItems`). Elle
 * contient les visages (bundles), les limiteds UGC et chaque doublon, que
 * l'inventaire v1 des collectibles oubliait (mesure le 13/11 : 337 contre 370
 * exemplaires). Inventaire prive : `private`.
 */
export async function getTradableItems(userId) {
  const uid = Number(userId);
  if (!uid) throw new ApiError('joueur inconnu', 0);
  const items = [];
  let cursor = '';
  for (let page = 0; page < TRADABLE_PAGES; page++) {
    const q = new URLSearchParams({ sortBy: 'CreationTime', sortOrder: 'Desc', limit: '100' });
    if (cursor) q.set('cursor', cursor);
    let j;
    try {
      j = await apiGet(`${TRADES_V2}/users/${uid}/tradableItems?${q}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) return { private: true, items: [], complete: false };
      // Une page perdue en route (429, reseau) : on garde ce qu'on a, sans
      // pretendre que l'inventaire est complet.
      if (items.length) return { private: false, items, complete: false, error: String(e?.message || e) };
      throw e;
    }
    for (const group of j?.items || []) {
      for (const it of group.instances || []) {
        const target = it.itemTarget || group.itemTarget || {};
        const targetId = Number(target.targetId) || 0;
        if (!isInstanceId(it.collectibleItemInstanceId) || !targetId) continue;
        const bundle = target.itemType === 'Bundle';
        items.push({
          id: String(it.collectibleItemInstanceId), assetId: bundle ? 0 : targetId, bundleId: bundle ? targetId : 0,
          name: it.itemName || group.itemName || '',
          recentAveragePrice: Number(it.recentAveragePrice ?? group.recentAveragePrice) || 0,
          serialNumber: it.serialNumber ?? null, stock: Number(it.assetStock) || 0, onHold: !!it.isOnHold
        });
      }
    }
    cursor = j?.nextPageCursor || '';
    if (!cursor) break;
  }
  return { private: false, items, complete: !cursor };
}

/* ------------------ petites recherches mises en cache ------------------- */

const LOOKUP_PARALLEL = 4;             // appels simultanes, par recherche
const LOOKUP_RETRY = 30 * 60 * 1000;   // une erreur passagere se retente apres

/**
 * Une reponse par identifiant, gardee en stockage : le RAP de secours d'un
 * objet, le bundle d'un asset. Les deux ont la meme mecanique.
 *
 * Seule une vraie reponse de Roblox (vide, 400, 404) dit « rien ici » : elle
 * est gardee le temps du cache. Une autre erreur n'apprend rien et se retente
 * apres 30 min : la garder aussi longtemps laissait des objets sans cote
 * pendant des jours, un mois pour les bundles. Une limite de debit arrete la
 * recherche sans rien memoriser.
 *
 * @param field  champ stocke ({[field]: valeur, at}), celui des versions precedentes
 */
function cachedLookup({ key, field, ttl, cap, perCall, fetchOne }) {
  let cache = null;
  let loading = null;
  return async function lookup(ids) {
    if (!cache) {
      loading = loading || B.storage.local.get(key).then(got => got?.[key] || {});
      cache = await loading;
    }
    const out = {};
    const now = Date.now();
    const todo = [];
    for (const id of new Set((ids || []).map(Number).filter(Boolean))) {
      const hit = cache[String(id)];
      if (hit && now - hit.at < ttl) {
        if (hit[field] > 0) out[String(id)] = hit[field];
      } else if (todo.length < perCall) {
        todo.push(id);
      }
    }
    if (!todo.length) return out;

    let changed = false;
    let limited = false;
    await eachLimit(todo, LOOKUP_PARALLEL, async (id) => {
      if (limited) return;
      let value = 0;
      let at = now;
      try {
        value = await fetchOne(id);
      } catch (e) {
        if (e?.status === 429) { limited = true; return; }
        if (e?.status !== 400 && e?.status !== 404) at = now - ttl + LOOKUP_RETRY;
      }
      cache[String(id)] = { [field]: value, at };
      changed = true;
      if (value > 0) out[String(id)] = value;
    });
    if (!changed) return out;

    const entries = Object.entries(cache);
    if (entries.length > cap) {
      cache = Object.fromEntries(entries.sort((a, b) => b[1].at - a[1].at).slice(0, cap));
    }
    await B.storage.local.set({ [key]: cache });
    return out;
  };
}

/**
 * RAP officiel d'un objet, via l'API economy. Filet de securite quand ni la
 * reponse du trade ni Rolimon's ne donnent de chiffre : c'est le cas des
 * nouveautes et de certains UGC limiteds.
 * @returns { [assetId]: rap }  (seulement les RAP > 0)
 */
export const getResaleRaps = cachedLookup({
  key: 'resale', field: 'rap',
  ttl: 12 * 60 * 60 * 1000, cap: 800, perCall: 24,
  fetchOne: async (id) => {
    const j = await apiGet(`${ECONOMY}/assets/${id}/resale-data`, { allowRelay: false, retryOn429: false });
    return Number(j?.recentAveragePrice) || 0;
  }
});

/**
 * Ce que le calcul projected lit sur la page item de Rolimon's (projected-estimate.js) :
 * `history_data` (RAP et best price, toutes les 30 min depuis la sortie) ramené à UN
 * point par jour (le dernier RAP, le plus bas best price), et `sales_data` (ventes par jour).
 * 27 nov. : remplace resale-data de Roblox, figé depuis janvier 2025. Temps en secondes.
 * @returns {{ ts, rap, best, salesTs, salesPrice, salesVol }}
 */
export function parseProjectedSource(html) {
  const grab = (name) => {
    const m = new RegExp(`var\\s+${name}\\s*=\\s*(\\{[^\\n]*?\\});`).exec(html);
    if (!m) return null;
    try { return JSON.parse(m[1]); } catch { return null; }
  };
  const hist = grab('history_data');
  if (!Array.isArray(hist?.timestamp) || !hist.timestamp.length) {
    throw new ApiError("historique de l'objet introuvable dans la page Rolimon's", 0);
  }
  const days = new Map();
  hist.timestamp.forEach((t, i) => {
    t = Number(t);
    if (!t) return;
    const d = Math.floor(t / 86400), r = Number(hist.rap?.[i]) || 0, b = Number(hist.best_price?.[i]) || 0;
    const cur = days.get(d) || { t, r: 0, b: 0 };
    if (t >= cur.t) { cur.t = t; if (r > 0) cur.r = r; }
    if (b > 0 && (!cur.b || b < cur.b)) cur.b = b;
    days.set(d, cur);
  });
  const rows = [...days.values()].filter(x => x.r > 0).sort((x, y) => x.t - y.t);
  const sales = grab('sales_data') || {};
  return {
    ts: rows.map(x => x.t), rap: rows.map(x => x.r), best: rows.map(x => x.b),
    salesTs: (sales.timestamp || []).map(Number), salesPrice: (sales.avg_daily_sales_price || []).map(Number),
    salesVol: (sales.sales_volume || []).map(Number)
  };
}

/** La page item Rolimon's d'un projected, lue pour son calcul (le worker garde le résultat). */
export async function getProjectedSource(itemId) {
  return parseProjectedSource(await rolimonsItemHtml(itemId));
}

/**
 * La page item de Rolimon's (~1,7 Mo), lue UNE fois pour tous : la fiche d'un objet en tire
 * son graphique et son vrai prix projected au même moment. La lecture en cours ou faite
 * il y a moins de 2 min est partagée ; une erreur n'est pas gardée.
 */
const itemPages = new Map();
export function rolimonsItemHtml(itemId, now = Date.now()) {
  const id = Number(itemId);
  if (!id) return Promise.reject(new ApiError("identifiant d'objet invalide", 0));
  const hit = itemPages.get(id);
  if (hit && now - hit.at < 120e3) return hit.page;
  const url = `https://www.rolimons.com/item/${id}`;
  const page = through(url, () => fetchWithTimeout(url, { headers: { Accept: 'text/html' } }, 30000)).then(async (r) => {
    if (!r.ok) {
      if (r.status === 429) holdBack(url, Number(r.headers?.get('retry-after')) || 5);
      throw new ApiError('HTTP ' + r.status, r.status, Number(r.headers?.get('retry-after')) || 0, "Rolimon's");
    }
    return r.text();
  });
  page.catch(() => { if (itemPages.get(id)?.page === page) itemPages.delete(id); });
  itemPages.set(id, { at: now, page });
  while (itemPages.size > 6) itemPages.delete(itemPages.keys().next().value);
  return page;
}

/** La page publique des RoliBadges : leurs noms et leurs dessins (wrapped/badges.js). */
export async function rolibadgesHtml() {
  const url = 'https://www.rolimons.com/rolibadges';
  const r = await through(url, () => fetchWithTimeout(url, { headers: { Accept: 'text/html' } }, 30000));
  if (r.ok) return r.text();
  if (r.status === 429) holdBack(url, Number(r.headers?.get('retry-after')) || 5);
  throw new ApiError('HTTP ' + r.status, r.status, Number(r.headers?.get('retry-after')) || 0, "Rolimon's");
}

/**
 * Les revendeurs d'un limited (objet ou bundle), du moins cher au plus cher : le best price et
 * les 5 premiers, pour la fiche d'un objet. 27 nov. : l'ancienne route economy …/resellers rend
 * 410 ; le site Roblox passe par les collectibles (catalog details → collectibleItemId →
 * marketplace-sales …/resellers). Gardés 60 s en mémoire : rouvrir la fiche ne relit rien.
 * @returns {{ best: number, resellers: Array<{id, name, price, serial}> }}
 */
const resellersMemo = new Map();
export async function getResellers(kind, id, now = Date.now()) {
  id = Number(id) || 0;
  const key = (kind === 'bundle' ? 'b' : 'a') + id;
  const hit = resellersMemo.get(key);
  if (hit && now - hit.at < 60e3) return hit.value;
  const det = await apiPost(`${CATALOG}/catalog/items/details`, { items: [{ itemType: kind === 'bundle' ? 'Bundle' : 'Asset', id }] });
  const d = JSON.parse(det.body || '{}').data?.[0] || {};
  let resellers = [];
  if (d.collectibleItemId) {
    const j = await apiGet(`${SALES}/${d.collectibleItemId}/resellers?limit=10`, { allowRelay: false, retryOn429: false });
    resellers = (j?.data || []).map(r => ({
      id: Number(r?.seller?.sellerId ?? r?.seller?.id) || 0, name: String(r?.seller?.name || ''),
      price: Number(r?.price) || 0, serial: Number(r?.serialNumber) || 0
    })).filter(r => r.price > 0).sort((x, y) => x.price - y.price).slice(0, 5);
  }
  const value = { best: resellers[0]?.price || Number(d.lowestResalePrice) || 0, resellers };
  resellersMemo.set(key, { at: now, value });
  if (resellersMemo.size > 50) resellersMemo.delete(resellersMemo.keys().next().value);
  return value;
}

/**
 * assetId -> bundleId, via le catalogue.
 *
 * Sert quand un trade designe un objet par un asset qui n'est que le CONTENU
 * d'un bundle (la tete d'un visage DynamicHead, par exemple) : la cote et la
 * vignette qui comptent sont celles du bundle. Un asset ne change pas de
 * bundle : la reponse se garde 30 jours.
 */
export const resolveBundleIds = cachedLookup({
  key: 'bundleOf', field: 'b',
  ttl: 30 * 24 * 60 * 60 * 1000, cap: 1200, perCall: 24,
  fetchOne: async (id) => {
    const j = await apiGet(`${CATALOG}/assets/${id}/bundles?limit=10`, { allowRelay: false, retryOn429: false });
    return Number(j?.data?.[0]?.id) || 0;
  }
});

/* --------------------------- vignettes brutes --------------------------- */

/**
 * Une reponse de vignette n'est valide que si Roblox a REELLEMENT rendu
 * l'image. Un identifiant inconnu ne provoque pas d'erreur HTTP : il revient
 * avec `state: "Error"` et l'URL d'un carre casse, qui s'afficherait comme une
 * vignette normale si on ne la filtrait pas.
 */
function readThumbs(json, into) {
  let n = 0;
  for (const d of json?.data ?? []) {
    if (d?.state !== 'Completed') continue;
    const url = d.imageUrl;
    if (!url || url.includes('/BrokenImage/')) continue;
    into[String(d.targetId)] = url;
    n++;
  }
  return n;
}

/**
 * Vignettes par lots. Un lot refuse en bloc ne doit pas emporter les autres :
 * on retente objet par objet plutot que de rendre le trade entier sans image.
 */
async function fetchThumbBatches(ids, batch, urlOf) {
  const out = {};
  for (const part of chunk([...new Set(ids.map(Number).filter(Boolean))], batch)) {
    try {
      readThumbs(await apiGet(urlOf(part), { allowRelay: false, retryOn429: false }), out);
    } catch (e) {
      // Une limite de debit vaut pour tout l'hote : reprendre le lot objet par
      // objet multiplierait les appels par sa taille : jusqu'a cent d'un coup,       // et prolongerait la limite au lieu de la passer. On s'arrete la ; les
      // vignettes manquantes reviennent au prochain passage, le trade reste lu.
      if (e?.status === 429) break;
      if (part.length > 1) {
        await eachLimit(part, SOLO_THUMB_PARALLEL, async (id) => {
          try {
            readThumbs(await apiGet(urlOf([id]), { allowRelay: false, retryOn429: false }), out);
          } catch { /* vignette absente : le reste du lot passe quand meme */ }
        });
      }
    }
  }
  return out;
}

/** @returns { [assetId]: url }, les identifiants non rendus sont absents. */
export function fetchAssetThumbs(assetIds, size = '150x150') {
  return fetchThumbBatches(assetIds, ASSET_THUMB_BATCH, (part) =>
    `${THUMBS}/assets?${new URLSearchParams({ assetIds: part.join(','), size, format: 'Png', isCircular: 'false' })}`);
}

/** @returns { [bundleId]: url }, lots de 30 maximum, plafond impose par Roblox. */
export function fetchBundleThumbs(bundleIds, size = '150x150') {
  return fetchThumbBatches(bundleIds, BUNDLE_THUMB_BATCH, (part) =>
    `${THUMBS}/bundles/thumbnails?${new URLSearchParams({ bundleIds: part.join(','), size, format: 'Png' })}`);
}

/**
 * La boutique d'un créateur (articles publiés par ce joueur), 30 par page, du plus
 * récent au plus ancien. Rend { items: [{ id, bundle, name, price, offSale }], next }.
 */
export async function getCreatorItems(userId, cursor = '') {
  const q = new URLSearchParams({ Category: 'All', CreatorType: 'User', CreatorTargetId: String(Number(userId)),
    Limit: '30', SortType: '3' });
  if (cursor) q.set('Cursor', cursor);
  const j = await apiGet(`${CATALOG}/search/items/details?${q}`, { allowRelay: false });
  return {
    items: (j?.data || []).map(d => ({
      id: Number(d.id) || 0, bundle: d.itemType === 'Bundle', name: String(d.name || ''),
      price: Number(d.lowestPrice ?? d.price) || 0, offSale: d.priceStatus === 'Off Sale' || (!d.price && !d.lowestPrice)
    })).filter(i => i.id),
    next: String(j?.nextPageCursor || '')
  };
}

/**
 * Les conversations du chat Roblox, la plus récente d'abord : non-lus, dernier message, noms des
 * participants. Ce que le panneau Chat de roblox.com lit lui-même (une requête, une page).
 */
/**
 * Mes dernières ventes (page « Transactions » de Roblox, 12 déc.), de la plus récente à la plus ancienne :
 * [{ idHash, created, isPending, agent: { id, name }, details: { id, name, type }, currency: { amount } }].
 * `id` y vaut toujours 0 : c'est `idHash` qui identifie une vente.
 */
export async function getSales(userId) {
  const j = await apiGet(`https://apis.roblox.com/transaction-records/v1/users/${Number(userId)}/transactions?limit=25&transactionType=Sale&itemPricingType=PaidAndLimited`,
    { allowRelay: false, retryOn429: false, ownQuota: true });
  return Array.isArray(j?.data) ? j.data : [];
}

/** Une page de mes achats en Robux (même route et même quota serré que les ventes). */
export const getPurchases = (userId, cursor = '') => apiGet(`https://apis.roblox.com/transaction-records/v1/users/${Number(userId)}/transactions?limit=100&transactionType=Purchase&itemPricingType=PaidAndLimited&cursor=${encodeURIComponent(cursor)}`,
  { allowRelay: false, retryOn429: false, ownQuota: true });

export async function getChatConversations() {
  const j = await apiGet('https://apis.roblox.com/platform-chat-api/v1/get-user-conversations?cursor=&pageSize=30', { allowRelay: false });
  return Array.isArray(j?.conversations) ? j.conversations : [];
}

/* Les têtes : une heure en mémoire (un joueur change d'avatar), puis redemandées. `fresh` : tout de suite.
   Une image que Roblox redessine encore, ou un échec, laisse l'ancienne. */
const headshots = new Map();   // id → { url, at }
const HEAD_TTL = 60 * 60e3;
const headKnown = (k) => Date.now() - (headshots.get(k)?.at || 0) < HEAD_TTL;
/** Plusieurs têtes en une seule requête (100 au plus) : celles déjà connues ne sont pas redemandées. */
export async function getUserHeadshots(userIds, fresh = false) {
  const ids = [...new Set((userIds || []).map(String))].slice(0, 100);
  const miss = ids.filter(k => fresh || !headKnown(k));
  if (miss.length) {
    try {
      const q = new URLSearchParams({ userIds: miss.join(','), size: '150x150', format: 'Png', isCircular: 'false' });
      const out = {};
      readThumbs(await apiGet(`${THUMBS}/users/avatar-headshot?${q}`, { allowRelay: false }), out);
      for (const k of miss) if (out[k]) capSet(headshots, k, { url: out[k], at: Date.now() });
    } catch { /* sans tête : le fil montre un rond vide */ }
  }
  return Object.fromEntries(ids.filter(k => headshots.has(k)).map(k => [k, headshots.get(k).url]));
}

export async function getUserHeadshot(userId) {
  return (await getUserHeadshots([userId]))[String(userId)] || null;
}

/* ===================== Studio Avatar (flex/avatar.js, 7 déc.) =====================
 * Les réglages que Roblox garde pour la miniature « corps entier » (type 2) et la tête (type 1) :
 * une emote (la pose), le champ de vision, la rotation et la distance de la caméra. */
const AVATAR = 'https://avatar.roblox.com/v1/avatar';
export const thumbnailCustomizations = () => apiGet(`${AVATAR}/thumbnail-customizations`);
export const equippedEmotes = () => apiGet('https://avatar.roblox.com/v1/emotes');
export const saveThumbnailCustomization = (body) => apiPost(`${AVATAR}/thumbnail-customization`, body);
export const resetThumbnailCustomization = (type) => apiPost(`${AVATAR}/thumbnail-customization/${Number(type)}`, {}, {}, 'DELETE');
export const redrawThumbnail = () => apiPost(`${AVATAR}/redraw-thumbnail`, {});
/** La miniature que Roblox affiche aujourd'hui : `kind` = avatar (corps entier) ou avatar-headshot. */
export async function avatarThumbnail(userId, kind) {
  const size = kind === 'avatar' ? '720x720' : '420x420';
  const q = new URLSearchParams({ userIds: String(Number(userId)), size, format: 'Png', isCircular: 'false' });
  return (await apiGet(`${THUMBS}/users/${kind === 'avatar' ? 'avatar' : 'avatar-headshot'}?${q}`))?.data?.[0] || null;
}
/** L'adresse du JSON 3D de l'avatar (caméra, boîte, empreintes des fichiers), ou son état. */
export const avatar3dMeta = (userId) => apiGet(`${THUMBS}/users/avatar-3d?userId=${Number(userId)}`);
export const assetDetails = (id) => apiGet(`https://economy.roblox.com/v2/assets/${Number(id)}/details`);

/**
 * Profil public d'un joueur, pour sa fiche : la date de creation du compte
 * est le premier indice d'un compte jetable. Aucune session necessaire.
 */
export async function getUserProfile(userId) {
  const id = Number(userId);
  if (!id) throw new ApiError('identifiant de joueur invalide', 0);
  const j = await apiGet(`${USERS}/users/${id}`, { allowRelay: false });
  return {
    id,
    name: j?.name || '',
    displayName: j?.displayName || '',
    created: (j?.created && Date.parse(j.created)) || 0,
    banned: !!j?.isBanned,
    verified: !!j?.hasVerifiedBadge
  };
}

/**
 * Un joueur par son pseudo ou son identifiant, pour l'ignorer a la main.
 * Rend `null` si Roblox ne connait personne sous ce nom.
 */
export async function findUser(query) {
  const q = String(query || '').trim().replace(/^@/, '');
  if (/^\d{1,15}$/.test(q)) {
    const p = await getUserProfile(q).catch(e => { if (e?.status === 404 || e?.status === 400) return null; throw e; });
    return p?.name ? { id: p.id, name: p.name } : null;
  }
  if (!/^[A-Za-z0-9_]{3,40}$/.test(q)) return null;
  const url = `${USERS}/usernames/users`;
  const r = await through(url, () => fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ usernames: [q], excludeBannedUsers: false })
  }));
  if (!r.ok) throw new ApiError('HTTP ' + r.status, r.status, Number(r.headers?.get('retry-after')) || 0, gateFor(url).label);
  const hit = (await r.json())?.data?.[0];
  return hit?.id ? { id: Number(hit.id), name: String(hit.name || q) } : null;
}

/**
 * Des joueurs par lots de 100 (une requête par lot, au lieu d'une par joueur) :
 * les IDs donnent le pseudo actuel, les pseudos donnent l'ID. Les comptes bannis
 * ou supprimés ne reviennent pas : on ne peut pas leur envoyer de trade.
 * Rend `{ users: [{id, name}], missing: [ce qui n'a rien donné] }`.
 */
export async function findUsers({ ids = [], names = [] } = {}) {
  const post = async (url, body) => {
    const r = await through(url, () => fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...body, excludeBannedUsers: true })
    }));
    if (!r.ok) throw new ApiError('HTTP ' + r.status, r.status, Number(r.headers?.get('retry-after')) || 0, gateFor(url).label);
    return (await r.json())?.data || [];
  };
  const users = [], missing = [];
  const idList = [...new Set(ids.map(Number).filter(n => n > 0))];
  for (let i = 0; i < idList.length; i += 100) {
    const part = idList.slice(i, i + 100);
    const got = new Map((await post(`${USERS}/users`, { userIds: part })).map(u => [Number(u.id), String(u.name || '')]));
    for (const id of part) got.has(id) ? users.push({ id, name: got.get(id) }) : missing.push(String(id));
  }
  const nameList = [...new Set(names.map(n => String(n).trim().replace(/^@/, '')).filter(Boolean))];
  for (let i = 0; i < nameList.length; i += 100) {
    const part = nameList.slice(i, i + 100);
    const got = await post(`${USERS}/usernames/users`, { usernames: part });
    const by = new Map(got.map(u => [String(u.requestedUsername || u.name).toLowerCase(), u]));
    for (const n of part) {
      const u = by.get(n.toLowerCase());
      u?.id ? users.push({ id: Number(u.id), name: String(u.name || n) }) : missing.push(n);
    }
  }
  return { users, missing };
}

/**
 * En ligne ou pas : 0 hors ligne, 1 sur le site, 2 en jeu, 3 dans Studio.
 * Pour les joueurs gardés (favoris, « plus tard ») : un seul appel pour tous.
 */
export async function getPresence(userIds) {
  const ids = [...new Set(userIds.map(Number).filter(n => n > 0))].slice(0, 50);
  if (!ids.length) return {};
  const url = 'https://presence.roblox.com/v1/presence/users';
  const send = (token) => through(url, () => fetchWithTimeout(url, {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { 'x-csrf-token': token } : {}) },
    body: JSON.stringify({ userIds: ids })
  }));
  let r = await send(csrfToken);
  const fresh = r.headers?.get?.('x-csrf-token');
  if (r.status === 403 && fresh) { csrfToken = fresh; r = await send(fresh); }
  if (!r.ok) throw new ApiError('HTTP ' + r.status, r.status, 0, gateFor(url).label);
  const out = {};
  for (const p of (await r.json())?.userPresences || []) out[p.userId] = Number(p.userPresenceType) || 0;
  return out;
}

/* ============================== Rolimon's =============================== */

async function rolimons(url, what, retryOn429 = true) {
  const r = await through(url, () => fetchWithTimeout(url, { headers: { Accept: 'application/json' } }));
  if (!r.ok) {
    // Meme regle que pour Roblox : une courte attente si Rolimon's la demande,
    // sinon l'erreur remonte avec son delai et le backoff du worker s'en charge.
    const asked = Number(r.headers?.get('retry-after')) || 0;
    if (r.status === 429) {
      holdBack(url, asked || 5);
      if (retryOn429 && (asked || 1.5) * 1000 <= RETRY_AFTER_MAX) {
        await sleep((asked || 1.5) * 1000);
        return rolimons(url, what, false);
      }
    }
    throw new ApiError('HTTP ' + r.status, r.status, asked, "Rolimon's");
  }
  const j = await r.json();
  if (!j?.success) throw new ApiError(`${what} indisponible chez Rolimon's`, 0, 0, "Rolimon's");
  return j;
}

/* ===================== les Deals de Rolimon's (26 nov.) =====================
 * La page rolimons.com/deals porte tout dans son HTML : `item_activity` (meilleur prix et RAP
 * de chaque limited) et `item_details` (nom, value, vignette). Elle pèse ~730 Ko : on la lit
 * rarement, puis on suit les changements par l'API qu'elle interroge elle-même. */

/** Les deux tables de la page Deals. Exposé pour les tests. */
export function parseDealsPage(html) {
  const grab = (re) => {
    const m = re.exec(html);
    try { return m ? JSON.parse(m[1]) : null; } catch { return null; }
  };
  const activity = grab(/var\s+item_activity\s*=\s*(\{[^\n]*?\});/), details = grab(/var\s+item_details\s*=\s*(\{[^\n]*?\});/);
  if (!activity || !details) throw new ApiError("deals introuvables dans la page Rolimon's", 0);
  return { activity, details };
}

export async function getDealsPage() {
  const url = 'https://www.rolimons.com/deals';
  const r = await through(url, () => fetchWithTimeout(url, { headers: { Accept: 'text/html' } }, 30000));
  if (!r.ok) {
    if (r.status === 429) holdBack(url, Number(r.headers?.get('retry-after')) || 10);
    throw new ApiError('HTTP ' + r.status, r.status, 0, "Rolimon's");
  }
  return parseDealsPage(await r.text());
}

/** Les derniers changements : [horodatage s, 0 = meilleur prix | 1 = RAP, id, 1 = asset | 2 = bundle, prix]. */
export async function getDealActivity() {
  const j = await rolimons('https://api.rolimons.com/market/v2/dealactivity', 'activité des deals');
  return Array.isArray(j.activities) ? j.activities : [];
}

/** Valeur et RAP du compte, tels que Rolimon's les publie sur le profil. */
export async function getPlayerInfo(userId) {
  const j = await rolimons(`${ROLIMONS}/playerinfo/${userId}`, 'profil');
  return {
    at: Date.now(),
    name: j.name || '',
    value: Number(j.value) || 0,
    rap: Number(j.rap) || 0,
    rank: Number(j.rank) || 0,
    scannedAt: Number(j.last_scan) ? Number(j.last_scan) * 1000 : 0,
    private: !!j.privacy_enabled,
    terminated: !!j.terminated,
    lastOnline: Number(j.last_online) ? Number(j.last_online) * 1000 : 0,
    ads: Number(j.num_trade_ads) || 0,
    badges: Object.entries(j.rolibadges || {}).map(([id, at]) => ({ id, at: Number(at) * 1000 || 0 }))
  };
}

/**
 * Le detail de ce que Rolimon's COMPTE dans la valeur d'un joueur :
 *   { [assetId]: [userAssetId, …] }
 * Les visages y figurent sous leur ancien assetId (voir revalue.js).
 */
export async function getPlayerAssets(userId) {
  const j = await rolimons(`${ROLIMONS}/playerassets/${userId}`, 'inventaire');
  const raw = j.playerAssets || {};
  const counts = {}, copies = {};
  for (const [assetId, list] of Object.entries(raw)) {
    counts[assetId] = Array.isArray(list) ? list.length : Number(list) || 0;
    if (Array.isArray(list)) copies[assetId] = list.map(String);
  }
  return {
    counts,
    copies,          // { [assetId]: [userAssetId, …] } : le tri du mass send avant toute requête Roblox

    holds: Array.isArray(j.holds) ? j.holds : [],
    private: !!j.playerPrivacyEnabled,
    terminated: !!j.playerTerminated,
    scannedAt: Number(j.chartNominalScanTime) ? Number(j.chartNominalScanTime) * 1000 : 0
  };
}

/**
 * Historique complet du joueur, tel que Rolimon's l'affiche sur son profil.
 *
 * Il n'existe pas d'endpoint JSON pour cette serie : la page l'embarque dans
 * une variable `chart_data`. On lit donc la page et on extrait cette variable :  * c'est la meme donnee, a la virgule pres, que le graphique du site.
 */
export async function getPlayerHistory(userId) {
  const url = `https://www.rolimons.com/player/${userId}`;
  const r = await through(url, () => fetchWithTimeout(url, { headers: { Accept: 'text/html' } }, 30000));
  if (!r.ok) {
    if (r.status === 429) holdBack(url, Number(r.headers?.get('retry-after')) || 5);
    throw new ApiError('HTTP ' + r.status, r.status, Number(r.headers?.get('retry-after')) || 0, "Rolimon's");
  }
  const html = await r.text();

  const m = /var\s+chart_data\s*=\s*(\{[^\n]*?\});/.exec(html);
  if (!m) throw new ApiError("historique introuvable dans la page Rolimon's", 0);

  let cd;
  try { cd = JSON.parse(m[1]); } catch { throw new ApiError('historique illisible', 0); }

  const t = cd.nominal_scan_time || [];
  const v = cd.value || [], rap = cd.rap || [], n = cd.num_limiteds || [];
  const points = [];
  for (let i = 0; i < t.length; i++) {
    const at = Number(t[i]) * 1000;
    if (!at) continue;
    points.push({ at, v: Number(v[i]) || 0, r: Number(rap[i]) || 0, n: Number(n[i]) || 0 });
  }
  points.sort((x, y) => x.at - y.at);
  return points;
}

/**
 * Seaux de l'historique d'un objet : plus un releve est ancien, plus il est
 * resume.  [age maximal, largeur d'un seau]
 */
const ITEM_BUCKETS = [
  [7 * 864e5, 2 * 3600e3],
  [90 * 864e5, 864e5],
  [365 * 864e5, 3 * 864e5],
  [Infinity, 14 * 864e5]
];

/**
 * Historique d'un objet, tel que sa page Rolimon's le trace.
 *
 * Pas d'endpoint JSON ici non plus : la page embarque `history_data` (RAP et
 * meilleur prix, un releve toutes les 30 min sur la periode recente) et
 * `value_changes`, chaque evenement de la fiche sous la forme
 * [date, type, avant, apres] : le type 1 est la value. La value a une date
 * donnee est donc la derniere revision anterieure.
 *
 * La page pese jusqu'a 1,7 Mo pour 11 000 releves : on ne garde que le dernier
 * releve de chaque seau, quelques centaines de points en tout.
 *
 * @returns {{ t: number[], v: number[], r: number[], p: number[], changes: Array<[number, number, number]> }}
 */
export function parseItemHistory(html, now = Date.now()) {
  const grab = (re) => {
    const m = re.exec(html);
    if (!m) return null;
    try { return JSON.parse(m[1]); } catch { return null; }
  };
  const hist = grab(/var\s+history_data\s*=\s*(\{[^\n]*?\});/);
  if (!Array.isArray(hist?.timestamp) || !hist.timestamp.length) {
    throw new ApiError("historique de l'objet introuvable dans la page Rolimon's", 0);
  }
  const changes = (grab(/var\s+value_changes\s*=\s*(\[[^\n]*?\]);/) || [])
    .filter(c => Array.isArray(c) && c[1] === 1 && Number(c[3]) > 0)
    .map(c => ({ at: Number(c[0]) * 1000, from: Number(c[2]) || 0, to: Number(c[3]) }))
    .sort((a, b) => a.at - b.at);

  const out = { t: [], v: [], r: [], p: [], changes: [] };
  let next = 0;
  let value = changes[0]?.from || 0;
  let lastBucket = '';
  for (let i = 0; i < hist.timestamp.length; i++) {
    const at = Number(hist.timestamp[i]) * 1000;
    if (!at) continue;
    while (next < changes.length && changes[next].at <= at) value = changes[next++].to;
    const width = ITEM_BUCKETS.find(([maxAge]) => now - at < maxAge)[1];
    const bucket = width + ':' + Math.floor(at / width);
    if (bucket !== lastBucket) {
      out.t.push(0); out.v.push(0); out.r.push(0); out.p.push(0);
      lastBucket = bucket;
    }
    const n = out.t.length - 1;
    out.t[n] = at;
    out.v[n] = value;
    out.r[n] = Number(hist.rap?.[i]) || 0;
    out.p[n] = Number(hist.best_price?.[i]) || 0;
  }
  // Une revision posterieure au dernier releve fait deja la cote du moment.
  while (next < changes.length) value = changes[next++].to;
  if (out.v.length) out.v[out.v.length - 1] = value;
  out.changes = changes.filter(c => c.at >= out.t[0]).slice(-80).map(c => [c.at, c.from, c.to]);
  return out;
}

/** Historique d'un objet, lu sur sa page publique Rolimon's (voir parseItemHistory). */
export async function getItemHistory(itemId) {
  return parseItemHistory(await rolimonsItemHtml(itemId));
}

/**
 * Le registre des copies d'un objet, tel que sa page Rolimon's l'embarque :
 * `all_copies_data` (toutes les copies, vide sur les très gros objets) puis
 * `bc_copies_data` (les comptes Premium, toujours là). Des listes parallèles :
 * owner_ids, owner_names, uaids, updated (ms : dernier changement de
 * propriétaire) et last_online (s : dernière connexion vue de l'owner).
 * Un owner caché ou supprimé a un id nul : la copie reste, sans joueur.
 * Sert au mass send (bloc « Derniers owners actifs »).
 *
 * @returns {Array<{ uaid: string, id: number, name: string, at: number, online: number }>}
 */
export function parseItemCopies(html) {
  const out = [];
  const seen = new Set();
  for (const [name, pre] of [['all_copies_data', ''], ['bc_copies_data', 'bc_']]) {
    const m = new RegExp(`var\\s+${name}\\s*=\\s*(\\{[^\\n]*?\\});`).exec(html);
    if (!m) continue;
    let d;
    try { d = JSON.parse(m[1]); } catch { continue; }
    const uaids = d[pre + 'uaids'] || [];
    for (let i = 0; i < uaids.length; i++) {
      const uaid = String(uaids[i] ?? '');
      if (!uaid || seen.has(uaid)) continue;
      seen.add(uaid);
      out.push({
        uaid, id: Number(d.owner_ids?.[i]) || 0, name: String(d.owner_names?.[i] || ''),
        at: Number(d[pre + 'updated']?.[i]) || 0, online: (Number(d[pre + 'last_online']?.[i]) || 0) * 1000
      });
    }
  }
  return out;
}

/** Le registre des copies d'un objet (voir parseItemCopies), lu sur sa page publique Rolimon's. */
export async function getItemCopies(itemId) {
  return parseItemCopies(await rolimonsItemHtml(itemId));
}

/**
 * Le Lucky Cat de Rolimon's : UN exemplaire (un UAID) d'un objet, tiré au sort
 * toutes les 4 à 24 h ; qui le détient gagne un RoliBadge. Pas d'endpoint
 * JSON : la page embarque `lucky_cat_uaid_history`, du plus récent au plus
 * ancien. Le tirage en cours est celui dont l'attribution est la plus récente.
 *
 * @returns {{uaid: number, assetId: number, serial: number|null, name: string, since: number, owner: string} | null}
 */
export function parseLuckyCat(html) {
  const m = /var\s+lucky_cat_uaid_history\s*=\s*(\[[^\n]*?\]);/.exec(html);
  if (!m) return null;
  let list;
  try { list = JSON.parse(m[1]); } catch { return null; }
  const cur = (Array.isArray(list) ? list : [])
    .filter(e => Number(e?.uaid) > 0 && Number(e?.asset_id) > 0)
    .sort((a, b) => Number(b.assignment_time) - Number(a.assignment_time))[0];
  if (!cur) return null;
  return {
    uaid: Number(cur.uaid),
    assetId: Number(cur.asset_id),
    serial: Number(cur.serial) > 0 ? Number(cur.serial) : null,
    name: String(cur.asset_name || ''),
    since: Number(cur.assignment_time) * 1000 || 0,
    owner: String(cur.last_known_owner_name || cur.initial_owner_name || '')
  };
}

export async function getLuckyCat() {
  const url = 'https://www.rolimons.com/luckycat';
  const r = await through(url, () => fetchWithTimeout(url, { headers: { Accept: 'text/html' } }, 20000));
  if (!r.ok) {
    if (r.status === 429) holdBack(url, Number(r.headers?.get('retry-after')) || 5);
    throw new ApiError('HTTP ' + r.status, r.status, Number(r.headers?.get('retry-after')) || 0, "Rolimon's");
  }
  const cat = parseLuckyCat(await r.text());
  if (!cat) throw new ApiError("Lucky Cat introuvable dans la page Rolimon's", 0);
  return cat;
}

/* ================================ liens ================================= */

export const TRADE_URL  = (id) => `https://www.roblox.com/trades?tradeId=${id}`;
export const TAB_URL    = (tab) => `https://www.roblox.com/trades?tab=${tab}`;
export const ASSET_URL  = (id) => `https://www.roblox.com/catalog/${id}`;
export const BUNDLE_URL = (id) => `https://www.roblox.com/bundles/${id}`;
