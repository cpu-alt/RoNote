import { B, safe } from './shim.js';

/*
 * Synchronisation entre appareils (option `syncDevices`), par le stockage
 * synchronisé du navigateur (compte Google / Microsoft / Firefox) : aucun
 * serveur de RoNote ni de Neuronal n'est utilisé.
 *
 * Refaite le 8 déc. L'ancienne copiait TOUS les réglages en un bloc découpé
 * en morceaux, « le dernier qui écrit gagne » :
 *   - un PC resté éteint qui changeait un réglage renvoyait tout son vieux
 *     bloc et écrasait ce qui avait changé ailleurs ;
 *   - le repère arrivait parfois avant les morceaux : l'autre PC adoptait les
 *     anciens réglages et ignorait ensuite les bons ;
 *   - un changement fait juste avant que le service worker s'endorme ne
 *     partait jamais.
 *
 * Maintenant, UN RÉGLAGE = UNE CLÉ (`cfg:<nom>` = { v, at }) : le navigateur
 * synchronise chaque clé d'un bloc, rien ne peut arriver à moitié, et deux PC
 * qui changent deux réglages différents gardent les deux. Pour un même réglage,
 * le plus récent gagne, daté par une horloge hybride (`at` = max(heure, plus
 * grande date déjà vue + 1)) : un changement fait APRÈS avoir reçu celui d'un
 * autre PC passe devant, même si les horloges des PC ne sont pas d'accord.
 * Ici, `cfgStamps` garde la date de chaque réglage, écrite DANS LA MÊME
 * écriture que les réglages ; `cfgDirty` dit qu'il reste quelque chose à
 * envoyer (repris au réveil suivant si le service worker s'est endormi).
 *
 * Notifications : chaque appareil écrit SA clé (`notif:<appareil>`), plus de
 * table commune que deux PC réécriraient en même temps.
 *
 * Restent propres à chaque appareil : le consentement Neuronal (la permission
 * est donnée navigateur par navigateur) et l'option de synchro elle-même.
 *
 * 14 déc. : ce qui voyage se choisit, appareil par appareil (`syncSettings`,
 * `syncLists`, `syncNotifs`, vrais par défaut : un appareil mis à jour garde
 * exactement l'ancien comportement). Rien ne change dans le format : une
 * catégorie coupée n'est simplement ni envoyée ni adoptée ici, et un PC resté en
 * ancienne version continue d'écrire et de lire les mêmes clés `cfg:`.
 */

export const LOCAL_ONLY = ['syncDevices', 'syncSettings', 'syncLists', 'syncNotifs',
  'neuronalLookup', 'neuronalShare', 'neuronalShareInv', 'neuronalAsked', 'neuronalJoinAt'];
const USER_LISTS = ['ignoredUsers', 'favUsers', 'laterUsers'];
export const FIELD = 'cfg:';
const NOTIF = 'notif:';
const NOTIF_KEEP = 3 * 60 * 60 * 1000;
const NOTIF_CAP = 60;                     // ~60 octets chacun : bien sous les 8 Ko d'une clé
// L'ancienne synchro (jusqu'à la 2.19.12) : lue une fois pour ne rien perdre, puis effacée.
const LEGACY_META = 'cfgMeta', LEGACY_NOTIF = 'notifSync', LEGACY_MAX = 12;

const area = () => B.storage?.sync || null;

// Mémorisé en promesse : deux appels au premier réveil ne créent pas deux identifiants.
let devicePromise = null, deviceArea = null;
function myDevice() {
  if (devicePromise && deviceArea === B.storage.local) return devicePromise;
  deviceArea = B.storage.local;
  devicePromise = (async () => {
    const { deviceId: id } = await B.storage.local.get('deviceId');
    if (id) return id;
    const fresh = Math.random().toString(36).slice(2, 12);
    await B.storage.local.set({ deviceId: fresh });
    return fresh;
  })();
  devicePromise.catch(() => { devicePromise = null; });
  return devicePromise;
}

/** La part des réglages qui voyage : sans les clés locales ni les vignettes. */
export function syncablePart(settings) {
  const out = {};
  const lists = settings?.syncLists !== false, plain = settings?.syncSettings !== false;
  for (const [k, v] of Object.entries(settings || {})) {
    if (LOCAL_ONLY.includes(k)) continue;
    if (k in LISTS ? !lists : !plain) continue;
    out[k] = USER_LISTS.includes(k) && Array.isArray(v)
      ? v.map(u => ({ id: u.id, name: u.name, ...(u.at ? { at: u.at } : {}) }))
      : v;
  }
  return out;
}

/** Réglages reçus d'un autre appareil, posés sur ceux d'ici (clés locales et vignettes gardées). */
export function mergeIncoming(local, incoming) {
  const next = { ...local, ...incoming };
  for (const k of LOCAL_ONLY) if (local && k in local) next[k] = local[k];
  for (const k of USER_LISTS) {
    if (!Array.isArray(next[k])) continue;
    const mine = new Map((local?.[k] || []).map(u => [Number(u.id), u]));
    next[k] = next[k].map(u => {
      const m = mine.get(Number(u.id));
      return m?.thumb ? { ...u, thumb: m.thumb, ...(m.thumbAt ? { thumbAt: m.thumbAt } : {}) } : u;
    });
  }
  return next;
}

/** JSON aux clés triées : deux appareils qui ont la même valeur la voient égale. */
export function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}

/** La date d'un changement fait ici : jamais avant une date déjà vue (horloge hybride). */
export const nextStamp = (clock = 0, now = Date.now()) => Math.max(now, (Number(clock) || 0) + 1);

/**
 * Les dates des réglages changés entre `cur` et `next` (seulement la part qui voyage : une vignette
 * rafraîchie ne date pas la liste, sinon elle passerait devant un ajout fait sur un autre PC).
 */
export function stampChanges(cur, next, stamps = {}, clock = 0, now = Date.now()) {
  const a = syncablePart(cur), b = syncablePart(next), out = { ...stamps };
  const at = nextStamp(clock, now);
  let changed = false;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (stable(a[k]) !== stable(b[k])) { out[k] = at; changed = true; }
  }
  return { stamps: out, clock: changed ? at : Number(clock) || 0, changed };
}

/* Les listes (joueurs favoris, ignorés, plus tard, Watchlist) se fusionnent élément par élément :
   un ajout sur un PC et un autre ajout sur un autre PC restent tous les deux, un retrait se propage.
   Fusion à trois : `base` est la dernière version LUE identique ici et dans la synchro. Elle n'avance pas
   quand on envoie : si un autre PC écrit au même instant (la synchro garde la dernière écriture), notre
   ajout est encore vu comme « à nous » au tour suivant et renvoyé. Au pire un retrait revient, jamais
   un ajout ne se perd. */
export const LISTS = { ignoredUsers: u => String(u?.id), favUsers: u => String(u?.id), laterUsers: u => String(u?.id),
  watchList: w => `${w?.kind}:${w?.id}` };

export function merge3(idOf, base, local, remote, localWins) {
  const index = (l) => new Map((Array.isArray(l) ? l : []).map(e => [idOf(e), e]));
  const B = index(base), L = index(local), R = index(remote), out = [], seen = new Set();
  for (const e of [...(Array.isArray(local) ? local : []), ...(Array.isArray(remote) ? remote : [])]) {
    const id = idOf(e);
    if (seen.has(id)) continue;
    seen.add(id);
    const b = B.get(id), l = L.get(id), r = R.get(id);
    const lMoved = stable(l) !== stable(b), rMoved = stable(r) !== stable(b);
    const v = !lMoved ? r : !rMoved ? l : (localWins ? l : r);     // changé des deux côtés : le plus récent
    if (v !== undefined) out.push(v);
  }
  return out;
}
const sameItems = (a, b) => stable([...(a || [])].map(stable).sort()) === stable([...(b || [])].map(stable).sort());

/**
 * Le cœur, sans stockage (testé dans tools/test-sync.mjs).
 * local  : la part qui voyage des réglages d'ici ; stamps : { réglage: date } ;
 * remote : { réglage: { v, at } | { pending } } lu dans la synchro ; joined : cet appareil a déjà lu la synchro ;
 * base   : { liste: dernière version commune }.
 * Un appareil qui rejoint adopte ce que la synchro a (ses listes s'y ajoutent). Égalité de date et valeurs
 * différentes (rarissime) : la valeur la plus « grande » gagne des deux côtés, pour que les deux PC décident pareil.
 * Un réglage dont la synchro n'a reçu qu'une partie (`pending`) n'est ni adopté ni renvoyé : on attend la suite.
 * @returns { adopt, push: { réglage: { v, at } }, stamps, clock, base }
 */
export function reconcile(local, stamps, remote, joined, clock = 0, base = {}) {
  const adopt = {}, push = {}, out = { ...stamps }, nb = { ...base };
  let maxAt = Number(clock) || 0;
  for (const r of Object.values(remote)) if (r && Number(r.at) > maxAt) maxAt = Number(r.at);
  for (const k of Object.keys(local)) {
    const l = local[k], r = remote[k];
    if (r?.pending) continue;
    const mine = joined ? Number(stamps[k]) || 0 : -1;
    if (r && stable(r.v) === stable(l)) { out[k] = Math.max(mine, Number(r.at) || 0); if (k in LISTS) nb[k] = r.v; continue; }
    const theirs = r ? Number(r.at) || 0 : -Infinity;
    if (r && k in LISTS) {
      const merged = merge3(LISTS[k], joined ? base[k] || [] : [], l, r.v, mine > theirs);
      if (sameItems(merged, r.v)) { adopt[k] = r.v; out[k] = theirs; nb[k] = r.v; continue; }
      // Les deux côtés ont bougé : la fusion, adoptée ici et envoyée, datée après tout ce qu'on a vu.
      const at = nextStamp(Math.max(maxAt, mine));
      maxAt = at;
      if (!sameItems(merged, l)) adopt[k] = merged;
      out[k] = at;
      push[k] = { v: merged, at };
      continue;
    }
    const theyWin = r && (theirs > mine || (theirs === mine && stable(r.v) > stable(l)));
    if (theyWin) { adopt[k] = r.v; out[k] = theirs; if (k in LISTS) nb[k] = r.v; continue; }
    const at = Math.max(mine, 0);
    out[k] = at;
    push[k] = { v: l, at };
  }
  return { adopt, push, stamps: out, clock: maxAt, base: nb };
}

/* ------------------------- lecture et écriture ------------------------- */

const ITEM_BYTES = 8000;                  // le navigateur refuse une clé de plus de 8 192 octets (clé + JSON, en UTF-8)
const PART = 7000;                        // un morceau de valeur compressée (base64 : 1 caractère = 1 octet)
const MAX_PARTS = 12;
const bytes = (key, item) => new TextEncoder().encode(key + JSON.stringify(item)).length;

async function deflate(str) {
  const s = new Blob([str]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const u8 = new Uint8Array(await new Response(s).arrayBuffer());
  let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function inflate(b64) {
  const u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(s).text();
}
/** Empreinte d'un texte (FNV-1a) : un réglage découpé n'est lu que si tous ses morceaux sont ceux du même envoi. */
export function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
const partKey = (key, i) => `${key}#${i}`;

/**
 * Une valeur prête pour la synchro, en clés à écrire : en clair, compressée, ou compressée et découpée
 * (une très longue liste de joueurs). null si elle ne tient même pas en 12 morceaux.
 */
export async function encodeItem(key, v, at) {
  const plain = { v, at };
  if (bytes(key, plain) <= ITEM_BYTES) return { [key]: plain };
  const z = await deflate(JSON.stringify(v));
  if (bytes(key, { z, at }) <= ITEM_BYTES) return { [key]: { z, at } };
  const n = Math.ceil(z.length / PART);
  if (n > MAX_PARTS) return null;
  const out = { [key]: { zp: n, h: fnv(z), at } };
  for (let i = 0; i < n; i++) out[partKey(key, i)] = z.slice(i * PART, (i + 1) * PART);
  return out;
}

/** Une valeur lue : { v, at }, { pending } (morceaux pas encore tous arrivés) ou null (illisible). */
export async function decodeItem(item, parts = {}, key = '') {
  if (!item || typeof item !== 'object' || !Number.isFinite(Number(item.at))) return null;
  const at = Number(item.at);
  if ('v' in item) return { v: item.v, at };
  let z = item.z;
  if (Number(item.zp) > 0) {
    z = Array.from({ length: Math.min(Number(item.zp), MAX_PARTS) }, (_, i) => parts[partKey(key, i)] ?? '').join('');
    if (fnv(z) !== item.h) return { pending: true, at };
  }
  if (typeof z !== 'string') return null;
  try { return { v: JSON.parse(await inflate(z)), at }; } catch { return null; }
}

const LEGACY_KEYS = [LEGACY_META, LEGACY_NOTIF, ...Array.from({ length: LEGACY_MAX }, (_, i) => 'cfg' + i)];

/** Ce que la synchro contient : { fields, legacy (l'ancien format, à convertir), legacyLeft (restes à effacer) }. */
async function readRemote(keys) {
  const s = area();
  const got = await s.get([...keys.map(k => FIELD + k), LEGACY_META]);
  const partKeys = [];
  for (const k of keys) {
    const h = got[FIELD + k];
    if (Number(h?.zp) > 0) for (let i = 0; i < Math.min(Number(h.zp), MAX_PARTS); i++) partKeys.push(partKey(FIELD + k, i));
  }
  const parts = partKeys.length ? await s.get(partKeys) : {};
  const fields = {}, prevParts = {};
  for (const k of keys) {
    if (Number(got[FIELD + k]?.zp) > 0) prevParts[k] = Math.min(Number(got[FIELD + k].zp), MAX_PARTS);
    const d = await decodeItem(got[FIELD + k], parts, FIELD + k);
    if (d) fields[k] = d;
  }
  const hasLegacy = !!got[LEGACY_META]?.n;
  if (Object.keys(fields).length || !hasLegacy) return { fields, prevParts, legacy: false, legacyLeft: hasLegacy };
  // Rien au nouveau format, l'ancien est là : son bloc, daté de sa dernière écriture.
  const meta = got[LEGACY_META];
  const old = await s.get(Array.from({ length: Math.min(meta.n, LEGACY_MAX) }, (_, i) => 'cfg' + i));
  try {
    const blob = JSON.parse(Array.from({ length: meta.n }, (_, i) => old['cfg' + i] || '').join(''));
    for (const k of keys) if (k in blob) fields[k] = { v: blob[k], at: Number(meta.at) || 0 };
  } catch { /* morceaux incomplets : on repart de ce qu'il y a ici */ }
  return { fields, prevParts, legacy: true, legacyLeft: true };
}

// Une seule opération sur les réglages à la fois dans ce service worker : un changement fait
// pendant une synchro n'est jamais écrasé par elle (state.js passe par le même verrou).
let chain = Promise.resolve();
export function settingsLock(fn) {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}

/**
 * Envoie les réglages ; rend ceux que la synchro a refusés. Tout d'un coup d'abord ; si le navigateur
 * refuse (quota), réglage par réglage : un réglage trop gros ne bloque jamais les autres.
 */
async function send(s, push, prevParts = {}) {
  const groups = [], failed = [];
  for (const [k, { v, at }] of Object.entries(push)) {
    const keys = await encodeItem(FIELD + k, v, at);
    if (keys) groups.push([k, keys]); else failed.push(k);
  }
  try {
    await s.set(Object.assign({}, ...groups.map(([, keys]) => keys)));
  } catch {
    for (const [k, keys] of groups) { try { await s.set(keys); } catch { failed.push(k); } }
  }
  // Les morceaux d'une valeur qui en a maintenant moins (ou plus du tout) : retirés.
  const stale = [];
  for (const [k, keys] of groups) {
    if (failed.includes(k)) continue;
    for (let i = Object.keys(keys).length - 1; i < (prevParts[k] || 0); i++) stale.push(partKey(FIELD + k, i));
  }
  if (stale.length) await safe(() => s.remove(stale));
  return failed;
}

/**
 * Synchronise maintenant : adopte ce qui a changé ailleurs, envoie ce qui a changé ici.
 * `clean` : withDefaults(sanitizeSettings(x)) de state.js. Rend les réglages adoptés, ou null.
 */
export function syncNow(clean) {
  return settingsLock(async () => {
    const s = area();
    const got = await B.storage.local.get(['settings', 'cfgStamps', 'cfgClock', 'cfgBase', 'syncJoined', 'cfgDirty']);
    const settings = got.settings && clean(got.settings);
    if (!s || !settings?.syncDevices) return null;
    const local = syncablePart(settings);
    const { fields, prevParts, legacy, legacyLeft } = await readRemote(Object.keys(local));
    const r = reconcile(local, got.cfgStamps || {}, fields, !!got.syncJoined, got.cfgClock, got.cfgBase || {});
    // L'ancien format se convertit en entier : chaque réglage reçoit sa clé.
    if (legacy) for (const k of Object.keys(local)) if (!(k in r.push)) r.push[k] = { v: k in r.adopt ? r.adopt[k] : local[k], at: r.stamps[k] || 0 };
    const adopted = Object.keys(r.adopt).length ? clean(mergeIncoming(settings, r.adopt)) : null;
    const pushing = Object.keys(r.push).length > 0;
    // D'abord ici, en une écriture (réglages, dates, version commune lue), puis vers la synchro.
    await B.storage.local.set({ ...(adopted ? { settings: adopted } : {}), cfgStamps: r.stamps, cfgClock: r.clock,
      cfgBase: r.base, syncJoined: true, ...(pushing ? { cfgDirty: true } : {}) });
    if (pushing) {
      const failed = await send(s, r.push, prevParts);
      // Un refus laisse `cfgDirty` : on réessaie au réveil suivant.
      await B.storage.local.set({ cfgDirty: failed.length > 0 });
      if (failed.length) console.warn('[RoNote] synchro : refusés par la synchro du navigateur, gardés ici :', failed.join(', '));
    } else if (got.cfgDirty) await B.storage.local.set({ cfgDirty: false });   // plus aucun écart : rien à renvoyer
    // Restes de l'ancien format (un PC encore en ancienne version les réécrit) : ils mangeraient le quota.
    if (legacyLeft && (legacy ? pushing : true)) await safe(() => s.remove(LEGACY_KEYS));
    return adopted;
  });
}

let pushTimer = null;
/** Écritures groupées : un curseur déplacé écrit une fois, pas cinquante (quota de 120 / min). */
export function schedulePush(settings, clean) {
  if (!area() || !settings?.syncDevices) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { safe(() => syncNow(clean)); }, 1500);
}

/** Synchro coupée : à la réactivation, cet appareil relira d'abord la synchro. */
export function leaveSync() {
  return safe(() => B.storage.local.remove(LEAVE_KEYS));
}
export const LEAVE_KEYS = ['syncJoined', 'cfgDirty', 'cfgBase'];

/** Un réglage changé sur un autre appareil (ou l'ancien format) vient d'arriver. */
export const isSettingsChange = (changes, areaName) =>
  areaName === 'sync' && Object.keys(changes).some(k => k.startsWith(FIELD) || k === LEGACY_META);

/* ---------------------------- notifications ---------------------------- */

const myNotifKey = async () => NOTIF + await myDevice();

function trimNotifs(map, now = Date.now()) {
  const kept = Object.entries(map || {}).filter(([, v]) => now - (v?.at || 0) < NOTIF_KEEP)
    .sort((a, b) => b[1].at - a[1].at).slice(0, NOTIF_CAP);
  return Object.fromEntries(kept);
}

/** Toutes les clés de notifications : { appareil: { id: { at, done } } }. */
async function readAllNotifs() {
  const s = area();
  if (!s) return {};
  const all = await s.get(null);
  const out = {};
  for (const [k, v] of Object.entries(all || {})) if (k.startsWith(NOTIF) && v && typeof v === 'object') out[k.slice(NOTIF.length)] = v;
  return out;
}

/** Les notifications déjà montrées par un AUTRE appareil : id → fermée ou cliquée là-bas. */
export async function notifiedElsewhere(settings) {
  if (!settings?.syncDevices || settings.syncNotifs === false) return new Map();
  const all = await safe(readAllNotifs, {});
  const me = await myDevice(), now = Date.now(), out = new Map();
  for (const [dev, map] of Object.entries(all)) {
    if (dev === me) continue;
    for (const [id, v] of Object.entries(map)) if (now - (v?.at || 0) < NOTIF_KEEP) out.set(id, !!v.done || !!out.get(id));
  }
  return out;
}

// Lire, changer, réécrire sa clé : un appel à la fois, sinon deux fermetures simultanées en perdraient une.
let notifChain = Promise.resolve();
/** Note des notifications montrées (done = fermées ou cliquées) pour les autres appareils. */
export function shareNotifs(ids, settings, done = false) {
  const run = notifChain.then(() => writeNotifs(ids, settings, done));
  notifChain = run.catch(() => {});
  return run;
}
async function writeNotifs(ids, settings, done) {
  const s = area();
  if (!s || !settings?.syncDevices || settings.syncNotifs === false || !ids.length) return;
  const key = await myNotifKey();
  const { [key]: mine } = await s.get(key);
  const map = mine && typeof mine === 'object' ? mine : {};
  const now = Date.now();
  for (const id of ids) map[id] = { at: now, ...(done ? { done: 1 } : {}) };
  await safe(() => s.set({ [key]: trimNotifs(map, now) }));
  // Les clés des appareils qui n'ont rien noté depuis 3 h ne servent plus (un PC parti) : on fait le ménage.
  const all = await safe(readAllNotifs, {});
  const stale = Object.entries(all).filter(([, m]) => !Object.keys(trimNotifs(m, now)).length).map(([dev]) => NOTIF + dev);
  if (stale.length) await safe(() => s.remove(stale));
}

/** Ids fermés sur un autre appareil depuis le dernier changement : à retirer de l'écran d'ici. */
export async function closedElsewhere(changes, areaName) {
  if (areaName !== 'sync') return [];
  const me = await myDevice(), out = [];
  for (const [k, ch] of Object.entries(changes)) {
    if (!k.startsWith(NOTIF) || k === NOTIF + me) continue;
    const before = ch.oldValue || {};
    for (const [id, v] of Object.entries(ch.newValue || {})) if (v?.done && !before[id]?.done) out.push(id);
  }
  return out;
}
