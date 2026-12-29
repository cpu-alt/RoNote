import { B } from '../common/shim.js';
import { serialQueue } from '../common/utils.js';

/**
 * La file des alertes de trade (29 déc.).
 *
 * Une alerte vivait en mémoire entre sa découverte et son affichage : le détail du trade refusé par Roblox, le worker
 * endormi, et elle arrivait une demi-minute plus tard, ou jamais si le trade avait quitté la liste entre-temps. Elle est
 * maintenant écrite ici AVANT que le trade soit marqué « vu », et n'en sort qu'une fois montrée et notée au journal.
 *
 * alerts : { wait: [alerte], done: { [id de notification]: heure } }
 * alerte : { id, uid, kind, t, pid, at, counterTo, round, label, extra, mute, holdUntil, shown, tries, nextAt }
 */
const KEY = 'alerts';
const DONE_CAP = 300;
const queue = serialQueue();

export const alertId = (kind, tradeId) => `ronote:${kind}:${Number(tradeId)}`;

async function read() {
  const { [KEY]: box } = await B.storage.local.get(KEY);
  return { wait: Array.isArray(box?.wait) ? box.wait : [], done: box?.done || {} };
}

/** `fn(box)` renvoie false si rien n'a changé : un passage sans nouveauté n'écrit rien. */
const edit = (fn) => queue(async () => {
  const box = await read();
  if (fn(box) === false) return;
  const done = Object.entries(box.done).sort((a, b) => b[1] - a[1]).slice(0, DONE_CAP);
  await B.storage.local.set({ [KEY]: { wait: box.wait, done: Object.fromEntries(done) } });
});

/** Les alertes d'un passage entrent dans la file. Une alerte déjà montrée ou déjà en attente n'y rentre pas deux fois. */
export const queueAlerts = (list) => (list.length ? edit((box) => {
  const known = new Set(box.wait.map(a => a.id));
  const fresh = list.filter(a => !box.done[a.id] && !known.has(a.id));
  if (!fresh.length) return false;
  box.wait.push(...fresh);
}) : Promise.resolve());

export const waitingAlerts = () => queue(async () => (await read()).wait);

/** Après un essai d'affichage : `settled` = finies, `changed` = { id: champs à garder }. */
export const settleAlerts = (settled, changed = {}) => edit((box) => {
  if (!settled.length && !Object.keys(changed).length) return false;
  const over = new Set(settled);
  for (const id of settled) box.done[id] = Date.now();
  box.wait = box.wait.filter(a => !over.has(a.id)).map(a => (changed[a.id] ? { ...a, ...changed[a.id] } : a));
});

/** La contre-offre est là : « ton trade a été contré », encore en attente, ne dirait rien de plus. */
export const dropCountered = (ids) => (ids.size ? edit((box) => {
  const kept = box.wait.filter(a => !(a.kind === 'outbound_countered' && ids.has(Number(a.t?.id))));
  if (kept.length === box.wait.length) return false;
  box.wait = kept;
}) : Promise.resolve());

export const clearAlerts = () => queue(() => B.storage.local.remove(KEY));
