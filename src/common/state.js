import { B } from './shim.js';
import { DEFAULTS, QUICK_MAX } from './defaults.js';
import { schedulePush, settingsLock, stampChanges, LEAVE_KEYS } from './sync.js';
import { serialQueue, stableJson } from './utils.js';
import { openWindow, pruneSends } from './send-window.js';

const KEY_SETTINGS = 'settings';
const KEY_STATE    = 'state';
const KEY_STREAMS  = 'streams';
const KEY_HISTORY  = 'history';

export const SEEN_CAP = 2000;

/* ------------------------------- reglages ------------------------------ */

/** Reglages stockes, completes des valeurs par defaut et des migrations. */
export function withDefaults(s) {
  const stored = { ...(s || {}) };

  // Migration v1 -> v2 : `watchDeclined` est devenu le suivi des envoyes.
  if (stored.watchDeclined !== undefined && stored.watchOutbound === undefined) {
    stored.watchOutbound = true;
    stored.notifyUntrackedOutbound = !!stored.watchDeclined;
    delete stored.watchDeclined;
  }
  // 28 dec. : 30 s etait la cadence d'office, enregistree chez tout le monde. Un autre choix ne bouge pas.
  if (stored.pollSeconds === 30 && !stored.pollV) stored.pollSeconds = DEFAULTS.pollSeconds;

  // Migration v2 -> v3 : la base « rolimons » s'appelle desormais « value ».
  if (stored.valueBasis === 'rolimons') stored.valueBasis = 'value';

  // Migration v2.8 -> v2.9 : une seule sonnerie (`soundName`) devient un son
  // par famille d'evenement ; l'ancienne devient celle des trades recus.
  const sounds = { ...DEFAULTS.sounds, ...(stored.sounds || {}) };
  if (stored.soundName && !stored.sounds?.inbound) sounds.inbound = stored.soundName;

  return {
    ...DEFAULTS,
    ...stored,
    sounds,
    quietHours: { ...DEFAULTS.quietHours, ...(stored.quietHours || {}) },
    notifyOutbound: { ...DEFAULTS.notifyOutbound, ...(stored.notifyOutbound || {}) },
    ignoredUsers: Array.isArray(stored.ignoredUsers) ? stored.ignoredUsers : [],
    favUsers: Array.isArray(stored.favUsers) ? stored.favUsers : [],
    laterUsers: Array.isArray(stored.laterUsers) ? stored.laterUsers : [],
    watchList: Array.isArray(stored.watchList) ? stored.watchList : [],
    quickJoins: Array.isArray(stored.quickJoins) ? stored.quickJoins : DEFAULTS.quickJoins.map(g => ({ ...g })),
    pinnedTools: Array.isArray(stored.pinnedTools) ? stored.pinnedTools : []
  };
}

/**
 * Un fichier de reglages importe, reduit a ce que RoNote connait : chaque cle
 * doit exister dans DEFAULTS et garder son type. Le reste est ignore sans
 * bruit, pour qu'un vieux fichier ou un fichier retouche ne casse rien.
 */
export function sanitizeSettings(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, def] of Object.entries(DEFAULTS)) {
    const v = raw[k];
    if (v === undefined || v === null) continue;
    if (k === 'watchList') {
      if (Array.isArray(v)) {
        out[k] = v.filter(w => Number(w?.id) > 0).slice(0, 60).map(w => ({ id: Number(w.id), kind: w.kind === 'bundle' ? 'bundle' : 'asset',
          name: String(w.name || '').slice(0, 60), target: Math.max(0, Math.floor(Number(w.target) || 0)) }));
      }
    } else if (k === 'pinnedTools') {
      if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string' && /^[a-z]{2,12}$/.test(x)).slice(0, 4);
    } else if (k === 'quickJoins') {
      if (Array.isArray(v)) {
        out[k] = v.filter(g => Number(g?.placeId) > 0).slice(0, QUICK_MAX).map(g => ({ placeId: Number(g.placeId), ...(Number(g.universeId) > 0 ? { universeId: Number(g.universeId) } : {}), name: String(g.name || '').slice(0, 60),
          thumb: /^https:\/\/[\w.-]+\.rbxcdn\.com\//.test(g.thumb || '') ? String(g.thumb).slice(0, 300) : '' }));
      }
    } else if (k === 'ignoredUsers' || k === 'favUsers' || k === 'laterUsers') {
      if (Array.isArray(v)) {
        out[k] = v.filter(u => Number(u?.id) > 0)
          .map(u => ({ id: Number(u.id), name: String(u.name || '').slice(0, 40), ...(Number(u.at) > 0 ? { at: Number(u.at) } : {}),
            ...(/^https:\/\/[\w.-]+\.rbxcdn\.com\//.test(u.thumb || '') ? { thumb: String(u.thumb).slice(0, 300), ...(Number(u.thumbAt) > 0 ? { thumbAt: Number(u.thumbAt) } : {}) } : {}) }));
      }
    } else if (typeof def === 'object' && !Array.isArray(def)) {
      if (typeof v !== 'object' || Array.isArray(v)) continue;
      const sub = {};
      for (const [sk, sd] of Object.entries(def)) if (typeof v[sk] === typeof sd) sub[sk] = v[sk];
      out[k] = sub;
    } else if (typeof v === typeof def && (typeof v !== 'number' || Number.isFinite(v))) {
      out[k] = typeof v === 'string' ? v.slice(0, 40) : v;
    }
  }
  return out;
}

/** Les réglages tels que RoNote les garde : nettoyés et complétés des défauts. */
export const cleanSettings = (raw) => withDefaults(sanitizeSettings(raw));

/**
 * Écrit les réglages et, dans la MÊME écriture, la date de chaque réglage changé (sync.js) :
 * un service worker endormi entre les deux laisserait un changement sans date, que la
 * synchro prendrait pour plus vieux que celui d'un autre PC et défairait.
 */
async function writeSettings(make) {
  return settingsLock(async () => {
    const got = await B.storage.local.get([KEY_SETTINGS, 'cfgStamps', 'cfgClock']);
    const cur = withDefaults(got[KEY_SETTINGS]);
    const next = make(cur);
    if (next === cur) return cur;
    const st = stampChanges(cur, next, got.cfgStamps || {}, got.cfgClock);
    await B.storage.local.set({ [KEY_SETTINGS]: next, cfgStamps: st.stamps, cfgClock: st.clock,
      ...(st.changed && next.syncDevices ? { cfgDirty: true } : {}) });
    // La synchro coupée ici (l'option, une remise à zéro, un import) : à la réactivation, cet appareil
    // rejoindra (la synchro gagne), au lieu d'imposer partout des réglages remis à zéro.
    if (cur.syncDevices && !next.syncDevices) await B.storage.local.remove(LEAVE_KEYS);
    if (st.changed) schedulePush(next, cleanSettings);
    return next;
  });
}

/** Remplace tous les reglages (import, remise a zero), completes des defauts. */
export function replaceSettings(raw) {
  return writeSettings(() => cleanSettings(raw));
}

export async function getSettings() {
  const { [KEY_SETTINGS]: s } = await B.storage.local.get(KEY_SETTINGS);
  return withDefaults(s);
}

/** `patch` : les réglages à changer, ou une fonction (réglages actuels → changements, ou null pour rien),
 *  lue sous le verrou : un ajout reçu d'un autre PC entre la lecture et l'écriture n'est pas défait. */
export function saveSettings(patch) {
  return writeSettings((cur) => {
    if (typeof patch === 'function') patch = patch(cur);
    if (!patch) return cur;
    const next = { ...cur, ...patch };
    if (patch?.notifyOutbound) next.notifyOutbound = { ...cur.notifyOutbound, ...patch.notifyOutbound };
    if (patch?.quietHours) next.quietHours = { ...cur.quietHours, ...patch.quietHours };
    if (patch?.sounds) next.sounds = { ...cur.sounds, ...patch.sounds };
    return next;
  });
}

/* --------------------------------- etat -------------------------------- */

/**
 * state = petit objet volatil, reecrit quand il change :
 *   userId, userName, meCheckedAt, inboundCount, lastPollAt, lastOkAt,
 *   lastError, backoffUntil, backoffWhy,
 *   tracked      : { [tradeId]: {at, partner, auto, counterTo, round, checkedAt} }
 *   counterHints : { [partnerId]: {fromOutbound, at, round, notified} }
 *   myCounters   : { [partnerId]: {fromInbound, at, round} }
 *   links        : { [tradeId]: {counterTo, round, at} }
 *   snapshot
 *
 * Les ensembles d'ids (gros, quasi immuables) vivent dans une cle separee :
 * on evite ainsi de reecrire des milliers d'ids toutes les 30 secondes. La
 * table des clics sur les notifications aussi (voir notifier.js).
 */
export function withStateDefaults(st) {
  return {
    userId: null, userName: null, meCheckedAt: 0,
    inboundCount: 0,
    lastPollAt: 0, lastOkAt: 0, lastError: null, backoffUntil: 0, backoffWhy: '', rateHits: 0,
    tracked: {}, counterHints: {}, myCounters: {}, links: {},
    snapshot: { inbound: [], completed: [], outbound: [], at: 0 },
    ...(st || {})
  };
}

/* Trades envoyés, face à la limite de Roblox (send-window.js), qu'il n'affiche nulle part. */
export { SEND_LIMIT } from './send-window.js';
const DAY_MS = 864e5;

const recent = (map, now) => Object.fromEntries(Object.entries(map || {}).filter(([, t]) => now - t < DAY_MS));

/** Retient l'envoi `id` (créé à `at`) dans `st.sentAt[uid]`, qui garde la fenêtre en cours et celle d'avant.
 *  Une contre-offre (`noteCounterSent`) n'y entre pas : la limite de Roblox ne la compte pas (MYd, 8 déc.). */
export function noteSent(st, uid, id, at = Date.now(), now = Date.now()) {
  if (!uid || !id || !(now - at < DAY_MS)) return;
  if (st.sentCounters?.[uid]?.[id]) return;
  const all = st.sentAt ||= {};
  if (all[uid]?.[id]) return;
  all[uid] = pruneSends({ ...all[uid], [id]: at });
}

/** `id` est une contre-offre que j'ai faite : retirée du compteur, et gardée de côté pour que la liste
 *  Outbound, où elle apparaît comme un envoi, ne la remette pas dedans. */
export function noteCounterSent(st, uid, id, at = Date.now(), now = Date.now()) {
  if (!uid || !id) return;
  const all = st.sentCounters ||= {};
  const mine = recent(all[uid], now);
  mine[id] ??= Math.min(at, now);
  all[uid] = mine;
  if (st.sentAt?.[uid]) delete st.sentAt[uid][id];
}

/** Les heures des envois du compte connecté, de la plus ancienne à la plus récente. */
export const sentTimes = (st) => Object.values(st?.sentAt?.[st?.userId] || {}).sort((a, b) => a - b);
/** Celles que Roblox compte en ce moment : tout revient 24 h après la première. */
export const sentWindow = (st, now = Date.now()) => openWindow(sentTimes(st), now);

/** Les envois d'avant ce que RoNote avait noté, relus une fois (sent.js) : ils disent où commence la fenêtre. */
export function addPastSends(st, uid, past) {
  const cur = st.sentAt?.[uid] || {}, from = Math.min(Date.now(), ...Object.values(cur));
  const old = Object.entries(past).filter(([id, at]) => at < from && !st.sentCounters?.[uid]?.[id]);
  (st.sentAt ||= {})[uid] = pruneSends({ ...Object.fromEntries(old), ...cur });
  (st.sentRead ||= {})[uid] = Date.now();
}

/**
 * LE POULS À PART (12 déc.). `state` pèse ~35 Ko (snapshot, liens, suivis) et était réécrit à chaque passage,
 * toutes les 10 s chez MYd, alors que seules ses deux heures bougeaient : 35 Ko écrits, autant envoyés à chaque
 * onglet roblox.com (pastille des envois) et un redessin complet du popup et des réglages, six fois par minute.
 * Les heures du passage vivent maintenant dans `pulse` (~60 octets) ; `state` n'est écrit que s'il change
 * vraiment. getState les remet ensemble : les lecteurs ne voient pas la différence.
 */
const KEY_PULSE = 'pulse';
const PULSE = ['lastPollAt', 'lastOkAt'];
let stateSignature = null;
// snapshot.at suit chaque passage aussi : seul son « déjà photographié » (non nul) compte pour les lecteurs.
const stateSig = (st) => stableJson({ ...st, lastPollAt: 0, lastOkAt: 0, snapshot: { ...st.snapshot, at: !!st.snapshot?.at } });

/** Les heures du pouls posées sur l'état rangé (la plus récente gagne : `state` peut venir d'une version d'avant). */
export function withPulse(st, pulse) {
  const out = withStateDefaults(st);
  for (const k of PULSE) out[k] = Math.max(Number(out[k]) || 0, Number(pulse?.[k]) || 0);
  return out;
}

export async function getState() {
  const { [KEY_STATE]: st, [KEY_PULSE]: pulse } = await B.storage.local.get([KEY_STATE, KEY_PULSE]);
  const out = withPulse(st, pulse);
  const { streams, notifMap, ...rest } = out;
  stateSignature = stateSig(rest);
  return out;
}

export async function setState(state) {
  // Les flux ont leur propre cle ; `notifMap` y vivait avant d'avoir la sienne.
  const { streams, notifMap, ...rest } = state;
  const sig = stateSig(rest);
  const write = { [KEY_PULSE]: Object.fromEntries(PULSE.map(k => [k, Number(state[k]) || 0])) };
  if (sig !== stateSignature) write[KEY_STATE] = rest;
  await B.storage.local.set(write);
  stateSignature = sig;
  return state;
}

/* -------------------------------- flux --------------------------------- */

let streamsSignature = null;

/**
 * Signature bon marche des flux. Comparer un JSON complet (des milliers d'ids)
 * a chaque verification coutait plus cher que l'ecriture qu'on cherchait a
 * eviter. Le haut de la fenetre suffit : un id ajoute y entre toujours, meme
 * quand la liste, pleine, garde la meme longueur.
 */
const SIGNATURE_IDS = 120;

function signatureOf(streams) {
  return Object.keys(streams).sort().map(k => {
    const s = streams[k] || {};
    return `${k}:${s.newest || 0}:${s.belowMark || 0}:${s.seen?.length || 0}:${s.seededAt || 0}:`
      + (s.seen || []).slice(0, SIGNATURE_IDS).join(',');
  }).join('|');
}

export async function getStreams() {
  let { [KEY_STREAMS]: streams } = await B.storage.local.get(KEY_STREAMS);

  // Migration v1 -> v2 : les flux etaient stockes dans `state.streams`.
  if (!streams) {
    const { [KEY_STATE]: st } = await B.storage.local.get(KEY_STATE);
    if (st?.streams) {
      streams = st.streams;
      await B.storage.local.set({ [KEY_STREAMS]: streams });
    }
  }
  streams = streams || {};
  streamsSignature = signatureOf(streams);
  return streams;
}

/** N'ecrit que si quelque chose a reellement change. @returns true si ecrit */
export async function saveStreams(streams) {
  const sig = signatureOf(streams);
  if (sig === streamsSignature) return false;
  streamsSignature = sig;
  await B.storage.local.set({ [KEY_STREAMS]: streams });
  return true;
}

/* ---------------------------- portefeuille ------------------------------ */

const KEY_PORTFOLIO = 'portfolio';

export async function getPortfolio() {
  const { [KEY_PORTFOLIO]: p } = await B.storage.local.get(KEY_PORTFOLIO);
  return Array.isArray(p) ? p : [];
}

/**
 * Serie complete telle que publiee par Rolimon's. On la stocke telle quelle :
 * c'est la meme donnee que leur graphique, il n'y a rien a reconstruire.
 */
export async function savePortfolio(points) {
  await B.storage.local.set({ [KEY_PORTFOLIO]: points });
  return points.length;
}

/* ------------------------- rapport du portefeuille ---------------------- */

const KEY_REPORT = 'portfolioReport';

export async function getPortfolioReport() {
  const { [KEY_REPORT]: r } = await B.storage.local.get(KEY_REPORT);
  return r && typeof r === 'object' ? r : null;
}

export async function savePortfolioReport(report) {
  await B.storage.local.set({ [KEY_REPORT]: report });
  return report;
}

/* ------------------------------ historique ------------------------------ */

export async function getHistory() {
  const { [KEY_HISTORY]: h } = await B.storage.local.get(KEY_HISTORY);
  return Array.isArray(h) ? h : [];
}

/**
 * 1er déc. : les événements des dernières 24 h (le journal est du plus récent au plus ancien) ne sont jamais
 * coupés : les compteurs de l'accueil les comptent. Avant, un journal de 100 ou 300
 * événements (trades filtrés et réévaluations compris) perdait les trades du matin dès l'après-midi.
 */
export function keepWithToday(hist, limit, now = new Date()) {
  // 13 déc. : 24 h glissantes, plus « depuis minuit » : les compteurs de l'accueil portent sur 24 h.
  const since = now.getTime() - DAY_MS;
  let n = 0;
  while (n < hist.length && hist[n]?.at >= since) n++;
  return hist.slice(0, Math.max(limit, n));
}

// Le passage et les actions du popup (accepter, contrer, envoyer) écrivent le journal en même temps :
// à la file, sinon une des deux entrées disparaissait (lire, modifier, écrire).
const historyWrites = serialQueue();
export function pushHistory(entries, limit = DEFAULTS.historyLimit, trim = false) {
  if (!entries?.length && !trim) return Promise.resolve();
  return historyWrites(async () => {
    const hist = await getHistory();
    await B.storage.local.set({ [KEY_HISTORY]: keepWithToday([...entries, ...hist], limit) });
  });
}

export function clearHistory() {
  return historyWrites(() => B.storage.local.set({ [KEY_HISTORY]: [] }));
}
