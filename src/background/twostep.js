/**
 * Les vérifications en deux étapes en attente, et la réponse automatique (23 déc.).
 * Gardées dans `storage.session` et plus seulement en mémoire : Chrome endort le service worker au bout de
 * 30 s sans activité, le temps de prendre son téléphone, et le défi oublié faisait redemander le code.
 */
import { B } from '../common/shim.js';
import * as api from '../common/api.js';
import { codeNow, secondsLeft, totp, VERIFIED_KEY } from '../common/totp.js';
import { sleep } from '../common/utils.js';

export const TWO_STEP_TTL = 5 * 60e3;      // la vie d'un défi chez Roblox
const KEEP = 60 * 60e3;                    // la nôtre : passé TTL, un défi « trade » est rouvert sans rien redemander
const PREFIX = 'twoStep:';
const memory = new Map();                  // navigateur sans storage.session
const area = () => B.storage?.session || {
  get: async (k) => (k === null ? Object.fromEntries(memory) : memory.has(k) ? { [k]: memory.get(k) } : {}),
  set: async (o) => { for (const [k, v] of Object.entries(o)) memory.set(k, v); },
  remove: async (ks) => { for (const k of [].concat(ks)) memory.delete(k); }
};

/** Garde un défi : { challenge, media, msg, userId, at (demandé à), openedAt (ouvert chez Roblox à) }. */
export async function putPending(key, p) {
  const s = area(), all = await s.get(null);
  const old = Object.keys(all).filter(k => k.startsWith(PREFIX) && Date.now() - all[k].at > KEEP);
  if (old.length) await s.remove(old);
  await s.set({ [PREFIX + key]: p });
}
export async function getPending(key) {
  const k = PREFIX + key, p = (await area().get(k))[k];
  return p && Date.now() - p.at <= KEEP ? p : null;
}
export const dropPending = (key) => area().remove(PREFIX + key);

/* La vérification des trades (code 23) vaut pour le compte : réussie une fois, les autres demandes ouvertes
   avant elle repartent sans second code. */
export const noteVerified = (userId) => area().set({ [VERIFIED_KEY]: { userId: Number(userId), at: Date.now() } });
export async function verifiedSince(userId, at) {
  const v = (await area().get(VERIFIED_KEY))[VERIFIED_KEY];
  return !!v && v.userId === Number(userId) && v.at >= at;
}

/** Répond au défi avec la clé. Un code refusé (déjà servi, ou arrivé trop tard) est retenté UNE fois avec le suivant. */
export async function autoFinish(challenge, media, secret, wait = sleep) {
  try { return await api.twoStepFinish(challenge, media, await codeNow(secret, api.robloxNow)); } catch (e) { if (!e?.badCode) throw e; }
  await wait(secondsLeft(api.robloxNow()) * 1000 + 250);
  return api.twoStepFinish(challenge, media, await totp(secret, api.robloxNow()));
}
