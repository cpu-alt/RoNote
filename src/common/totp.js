/**
 * ==========================================================================
 *  LE CODE 2FA AUTOMATIQUE
 * --------------------------------------------------------------------------
 *  La clé secrète de l'application d'authentification (celle que Roblox
 *  affiche sous le QR code), chiffrée par un mot de passe que RoNote ne
 *  garde jamais : PBKDF2-SHA256 (600 000 tours) → AES-GCM 256. Quand Roblox
 *  demande le code, l'utilisateur tape son mot de passe RoNote, la clé est
 *  déchiffrée le temps de calculer le code (TOTP, RFC 6238 : SHA-1, 6
 *  chiffres, 30 s, comme Google Authenticator), puis oubliée.
 *  Rangé sous `autoCode:<userId>`, un coffre par compte Roblox, dans storage.sync
 *  (« sur tous mes PC ») ou storage.local ; jamais dans l'export des
 *  réglages, jamais envoyé à RoNote, Neuronal ni Roblox.
 * ==========================================================================
 */
import { B } from './shim.js';

const ITER = 600000;
export const MIN_PASSWORD = 12;            // le coffre peut voyager par la synchro du navigateur : il doit tenir face à une attaque hors ligne

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const enc = new TextEncoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** La clé telle que l'utilisateur la colle (espaces, minuscules, ou un lien otpauth://) → base32 propre, ou '' si illisible. */
export function parseSecret(input) {
  let s = String(input || '').trim();
  if (/^otpauth:\/\//i.test(s)) {
    try { s = new URL(s).searchParams.get('secret') || ''; } catch { return ''; }
  }
  s = s.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  // 80 bits au moins (16 caractères) : Roblox en donne 160 (32).
  return s.length >= 16 && [...s].every(c => B32.includes(c)) ? s : '';
}

function base32(s) {
  const out = [];
  let bits = 0, val = 0;
  for (const c of s) {
    val = (val << 5) | B32.indexOf(c); bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}

/** Le code à 6 chiffres de la clé `secret` (base32) à l'instant `now` (ms). */
export async function totp(secret, now = Date.now()) {
  const key = await crypto.subtle.importKey('raw', base32(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const step = new DataView(new ArrayBuffer(8));
  step.setBigUint64(0, BigInt(Math.floor(now / 30000)));
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, step.buffer));
  const o = h[19] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1e6).padStart(6, '0');
}

/** Secondes restantes avant le prochain code. */
export const secondsLeft = (now = Date.now()) => 30 - Math.floor(now / 1000) % 30;

async function derive(password, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Chiffre la clé par le mot de passe. */
export async function seal(secret, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await derive(password, salt, ITER), enc.encode(secret)));
  return { v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

/** La clé, ou null si le mot de passe est faux (AES-GCM refuse de déchiffrer). */
export async function unseal(box, password) {
  try {
    const key = await derive(password, unb64(box.salt), box.iter || ITER);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct));
    return new TextDecoder().decode(pt);
  } catch { return null; }
}

/* ------------------------------ le coffre ------------------------------
   Un coffre par compte Roblox, sous sa propre clé (`autoCode:<userId>`) : deux PC
   qui enregistrent deux comptes en même temps ne s'écrasent pas, et une lecture
   ratée ne peut pas effacer les autres. Il est rangé dans `storage.sync` (« sur
   tous mes PC » : le navigateur le porte, chiffré, à tes autres ordinateurs du
   même compte Google, Microsoft ou Firefox) ou dans `storage.local` (ce PC).
   Enregistrer dans l'un retire de l'autre. */

export const VAULT_PREFIX = 'autoCode:';
const keyOf = (userId) => VAULT_PREFIX + Number(userId);
const sync = () => B.storage?.sync || null;
async function readOne(area, k) {
  try { const v = (await area.get(k))[k]; return v?.box ? v : null; } catch { return null; }
}

/** Les copies du coffre de `userId`, la plus récente d'abord : [{ box, name, at, synced }]. */
async function copiesOf(userId) {
  const k = keyOf(userId);
  const [a, b] = await Promise.all([readOne(B.storage.local, k), sync() ? readOne(sync(), k) : null]);
  return [b && { ...b, synced: true }, a && { ...a, synced: false }].filter(Boolean).sort((x, y) => y.at - x.at);
}

/** Le coffre du compte `userId` : { box, name, at, synced }, ou null. */
export async function vaultOf(userId) {
  return (await copiesOf(userId))[0] || null;
}

/** Range le coffre ; rend true s'il est parti dans le stockage synchronisé (false : ce PC seulement). */
export async function saveVault(userId, name, box, onAllPcs = true) {
  const k = keyOf(userId), entry = { box, name: String(name || ''), at: Date.now() };
  if (onAllPcs && sync()) {
    try {
      await sync().set({ [k]: entry });
      await B.storage.local.remove(k);
      return true;
    } catch { /* quota, synchro du navigateur indisponible : on le garde sur ce PC */ }
  }
  await B.storage.local.set({ [k]: entry });
  if (sync()) await sync().remove(k).catch(() => {});
  return false;
}

/** Tous les coffres, d'ici et de la synchro : [{ userId, name, synced }] (la copie la plus récente de chacun). */
export async function listVaults() {
  const pick = async (area) => { try { return Object.entries(await area.get(null)).filter(([k, v]) => k.startsWith(VAULT_PREFIX) && v?.box); } catch { return []; } };
  const all = [...(await pick(B.storage.local)).map(e => [...e, false]), ...(sync() ? (await pick(sync())).map(e => [...e, true]) : [])];
  const best = new Map();
  for (const [k, v, synced] of all) if (!best.has(k) || v.at > best.get(k).at) best.set(k, { userId: Number(k.slice(VAULT_PREFIX.length)), name: v.name || '', at: v.at, synced, v });
  return [...best.values()];
}

/** Range TOUS les coffres sur tous les PC (true) ou sur ce PC (false). Ils restent chiffrés : aucun mot de
 *  passe n'est demandé, le coffre est déplacé tel quel. Rend le nombre de coffres qui ont bougé. */
export async function placeVaults(onAllPcs) {
  let moved = 0;
  for (const x of await listVaults()) {
    if (x.synced === !!onAllPcs) continue;
    const k = keyOf(x.userId), entry = { box: x.v.box, name: x.v.name, at: x.v.at };
    if (onAllPcs && sync()) {
      try { await sync().set({ [k]: entry }); await B.storage.local.remove(k); moved++; } catch { /* quota : reste ici */ }
    } else {
      await B.storage.local.set({ [k]: entry });
      if (sync()) await sync().remove(k).catch(() => {});
      moved++;
    }
  }
  return moved;
}

/** Efface le coffre de ce PC et de la synchro (et le referme). */
export async function dropVault(userId) {
  const k = keyOf(userId);
  await session()?.remove([OPEN_PREFIX + Number(userId), MASS_PREFIX + Number(userId)]).catch(() => {});
  await B.storage.local.remove(k);
  if (sync()) await sync().remove(k).catch(() => {});
}

/** Le mot de passe → la clé, ou null si le mot de passe est faux. Chaque copie est essayée :
 *  un coffre local, enregistré avec un autre mot de passe, peut côtoyer un plus récent venu de la synchro. */
export async function secretFromPassword(userId, password) {
  for (const v of await copiesOf(userId)) {
    const secret = await unseal(v.box, password);
    if (secret) return secret;
  }
  return null;
}

/** Le code à envoyer maintenant : à moins de 2 s du suivant, on attend celui-là (l'autre expirerait en route). */
export async function codeNow(secret, clock = Date.now) {
  const left = secondsLeft(clock());
  if (left <= 2) await new Promise(r => setTimeout(r, left * 1000 + 150));
  return totp(secret, clock());
}

/** Le mot de passe → la clé ouverte partout où elle sert : RoNote, roblox.com, et l'envoi en cours (`mass`), pour ne le
 *  demander qu'une fois. Rend null si le mot de passe est faux, sinon { secret, open } (`open` : gardée ouverte,
 *  le service worker répond lui-même ; false avec « Non » dans les réglages). */
export async function unlock(userId, password, { mass = false } = {}) {
  const secret = await secretFromPassword(userId, password);
  if (!secret) return null;
  if (mass && await keepChoice() !== 'off') await holdForMass(userId, secret);
  await keepOpen(userId, secret);
  return { secret, open: !!(await openSecret(userId)) };
}

/** Le mot de passe → le code du moment, ou null si le mot de passe est faux. La clé reste ouverte
 *  ensuite si l'utilisateur l'a choisi (« Remplir le code tout seul »). */
export async function codeFromPassword(userId, password) {
  const got = await unlock(userId, password);
  return got && codeNow(got.secret);
}

/* ------------------------- garder déverrouillé -------------------------
   Le mot de passe tapé une fois, la clé reste ouverte dans `storage.session` : en mémoire du navigateur
   seulement (jamais sur le disque), effacée à sa fermeture, lisible par l'extension et pas par les pages.
   Pendant ce temps, le service worker remplit le code tout seul (dans RoNote et sur roblox.com).
   Le choix (`autoCodeKeep`) est propre à ce PC. */
export const KEEP_CHOICES = ['session', '8h', '4h', '1h', '15m', 'off'];
const KEEP_MS = { '8h': 8 * 3600e3, '4h': 4 * 3600e3, '1h': 3600e3, '15m': 15 * 60e3 };
const KEEP_KEY = 'autoCodeKeep';
const SLIDE_KEY = 'autoCodeSlide';
export const OPEN_PREFIX = 'autoCodeOpen:';
export const VERIFIED_KEY = 'twoStepOk';   // storage.session : la dernière vérification des trades réussie (background/twostep.js)
const session = () => B.storage?.session || null;

export async function keepChoice() {
  const { [KEEP_KEY]: v } = await B.storage.local.get(KEEP_KEY).catch(() => ({}));
  return KEEP_CHOICES.includes(v) ? v : 'session';
}
export async function setKeepChoice(v) {
  if (!KEEP_CHOICES.includes(v)) return;
  await B.storage.local.set({ [KEEP_KEY]: v });
  if (v === 'off') await lockAll();
  else {
    // Une durée plus courte s'applique aussi à ce qui est déjà ouvert.
    const s = session();
    const all = s ? await s.get(null).catch(() => ({})) : {};
    for (const [k, o] of Object.entries(all)) {
      if (!k.startsWith(OPEN_PREFIX) || !o?.secret) continue;
      const until = KEEP_MS[v] ? Math.min(o.until || Infinity, (o.at || Date.now()) + KEEP_MS[v]) : (o.until || 0);
      await s.set({ [k]: { ...o, until: Number.isFinite(until) ? until : 0 } });
    }
  }
}
/** Garde la clé ouverte selon le choix ; rien si « off » ou si le navigateur n'a pas de stockage de session. */
export async function keepOpen(userId, secret) {
  const s = session(), choice = await keepChoice();
  if (!s || choice === 'off' || !Number(userId) || !secret) return;
  const at = Date.now();
  await s.set({ [OPEN_PREFIX + Number(userId)]: { secret, at, until: KEEP_MS[choice] ? at + KEEP_MS[choice] : 0 } }).catch(() => {});
}
/** La clé ouverte de ce compte, ou null (fermée, expirée). `until` 0 : jusqu'à la fermeture du navigateur. */
export async function openSecret(userId) {
  const s = session(), k = OPEN_PREFIX + Number(userId);
  if (!s || !Number(userId)) return null;
  const { [k]: o } = await s.get(k).catch(() => ({}));
  if (!o?.secret) return null;
  if (o.until && Date.now() > o.until) { await s.remove(k).catch(() => {}); return null; }
  return o.secret;
}
/** Jusqu'à quand la clé de ce compte reste ouverte : 0 = fermeture du navigateur, null = fermée. */
export async function openUntil(userId) {
  const s = session(), k = OPEN_PREFIX + Number(userId);
  if (!s) return null;
  const { [k]: o } = await s.get(k).catch(() => ({}));
  if (!o?.secret || (o.until && Date.now() > o.until)) return null;
  return o.until || 0;
}
export async function lockAll() {
  const s = session();
  if (!s) return;
  const all = await s.get(null).catch(() => ({}));
  const keys = Object.keys(all).filter(k => k.startsWith(OPEN_PREFIX) || k.startsWith(MASS_PREFIX));
  if (keys.length) await s.remove(keys).catch(() => {});
}
export const canKeepOpen = () => !!session();

/* « Prolonger à chaque code » : chaque code rempli tout seul fait repartir la durée choisie (sans effet sur
   « jusqu'à la fermeture du navigateur »). Seuls les vrais remplissages passent par useOpen, pas l'affichage. */
export async function keepSlide() {
  const { [SLIDE_KEY]: v } = await B.storage.local.get(SLIDE_KEY).catch(() => ({}));
  return v === true;
}
export const setKeepSlide = (on) => B.storage.local.set({ [SLIDE_KEY]: !!on });
export async function useOpen(userId) {
  const secret = await openSecret(userId);
  const ms = secret && await keepSlide() ? KEEP_MS[await keepChoice()] : 0;
  if (ms) {
    const s = session(), k = OPEN_PREFIX + Number(userId), now = Date.now();
    const { [k]: o } = await s.get(k).catch(() => ({}));
    if (o?.secret) await s.set({ [k]: { ...o, at: now, until: now + ms } }).catch(() => {});
  }
  return secret;
}

/* ------------------------- lié à un Mass send -------------------------
   Le bloc « Authentificateur » du Mass send : la clé reste ouverte pour l'envoi, quel que soit le choix
   ci-dessus (il peut durer des heures, et c'est un choix explicite du joueur), mais seulement pour lui :
   le remplissage sur roblox.com ne la voit pas. Même rangement (storage.session, jamais le disque) ;
   rendue à la fin de l'envoi (background/mass.js), par « Verrouiller » ou à la fermeture du navigateur. */
export const MASS_PREFIX = 'autoCodeMass:';
export async function holdForMass(userId, secret) {
  const s = session();
  if (!s || !Number(userId) || !secret) return false;
  await s.set({ [MASS_PREFIX + Number(userId)]: { secret, at: Date.now() } });
  return true;
}
export async function massSecret(userId) {
  const s = session(), k = MASS_PREFIX + Number(userId);
  if (!s || !Number(userId)) return null;
  const { [k]: o } = await s.get(k).catch(() => ({}));
  return o?.secret || null;
}
export async function releaseMass() {
  const s = session();
  if (!s) return;
  const all = await s.get(null).catch(() => ({}));
  const keys = Object.keys(all).filter(k => k.startsWith(MASS_PREFIX));
  if (keys.length) await s.remove(keys).catch(() => {});
}

/** Le lien que lisent les applications d'authentification (Google Authenticator, Authy, Microsoft…) :
 *  le même format que le QR code de Roblox, donc les mêmes codes sur le téléphone. */
export function otpauthUrl(secret, login = '') {
  const label = encodeURIComponent(`Roblox:${String(login || 'Roblox').slice(0, 40)}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=Roblox&algorithm=SHA1&digits=6&period=30`;
}
