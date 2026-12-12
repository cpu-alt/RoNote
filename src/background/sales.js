/**
 * ==========================================================================
 *  MES VENTES EN NOTIFICATION (12 déc.)
 * --------------------------------------------------------------------------
 *  Roblox ne prévient pas quand un item mis en vente part. RoNote lit la page
 *  « Transactions » (ventes seulement, une requête, au plus une fois par
 *  minute) et notifie chaque vente pas encore vue. Le premier passage, ou un
 *  autre compte, ne fait que prendre la photo (clé `salesSeen`). Rien ne
 *  quitte le navigateur.
 *
 *  `notifySales` : `limited` (défaut) ne garde que les items que Rolimon's
 *  cote, les limiteds ; `all` y ajoute les ventes de créations UGC, qui
 *  peuvent se compter par centaines dans la journée pour un créateur.
 * ==========================================================================
 */
import { B, safe } from '../common/shim.js';
import * as api from '../common/api.js';
import { resolveItem } from '../common/analysis.js';
import { inQuietHours } from '../common/utils.js';
import { notifySale, playSoundsFor } from './notifier.js';
import { t } from '../common/i18n.js';
import { notifiedElsewhere, shareNotifs } from '../common/sync.js';

const KEY = 'salesSeen';
const EVERY = 60 * 1000;
const SEEN_MAX = 200;
const RATE_PAUSE = 4 * 60 * 1000;   // + la minute normale

const urlOf = (d) => d.type === 'Bundle' ? `https://www.roblox.com/bundles/${d.id}` : `https://www.roblox.com/catalog/${d.id}`;

/**
 * Les ventes à notifier, regroupées par item (trois exemplaires vendus d'un coup = une notification ×3).
 * Exposé pour les tests.
 * @param list  réponse de getSales ; @param seen  idHash déjà vus ; @param cat  catalogue Rolimon's
 */
export function newSales(list, seen, cat, mode = 'limited') {
  const known = new Set(seen || []);
  const byItem = new Map();
  for (const s of list || []) {
    const d = s?.details;
    if (!s?.idHash || known.has(s.idHash) || !d?.id || (d.type !== 'Asset' && d.type !== 'Bundle')) continue;
    const item = resolveItem(d.type === 'Bundle' ? { bundleId: d.id } : { assetId: d.id }, cat);
    const limited = (item.value > 0 || item.rap > 0) && !item.unknown;
    if (mode !== 'all' && !limited) continue;
    const key = `${d.type === 'Bundle' ? 'b' : 'a'}${d.id}`;
    const prev = byItem.get(key);
    const amount = Number(s.currency?.amount) || 0;
    if (prev) { prev.count++; prev.amount += amount; prev.pending = prev.pending || !!s.isPending; continue; }
    byItem.set(key, {
      key: `${key}:${s.idHash}`, name: d.name || item.name, amount, count: 1,
      buyer: s.agent?.name || '', pending: !!s.isPending, url: urlOf(d), limited,
      value: limited && !item.noValue ? item.value : 0, rap: limited ? item.rap : 0
    });
  }
  return [...byItem.values()];
}

let lastAt = 0;

/** @returns true si un limited est parti (l'inventaire en cache n'est plus juste). */
export async function checkSales(settings, myId, cat) {
  if (!settings.notifySales || settings.notifySales === 'off' || !myId) return false;
  if (Date.now() - lastAt < EVERY) return false;
  lastAt = Date.now();
  // Cette route a un quota serré (quelques appels d'affilée suffisent au 429) : limitée, on la laisse 5 min.
  const list = await api.getSales(myId).catch((e) => { if (e?.isRate) lastAt += RATE_PAUSE; throw e; });
  const { [KEY]: stored } = await B.storage.local.get(KEY);
  const primed = Number(stored?.me) === Number(myId);
  const seen = primed ? stored.ids || [] : [];
  const hits = primed ? newSales(list, seen, cat, settings.notifySales) : [];
  const ids = [...new Set([...list.map(s => s.idHash).filter(Boolean), ...seen])].slice(0, SEEN_MAX);
  if (!primed || ids.length !== seen.length || ids.some((x, i) => x !== seen[i])) {
    await B.storage.local.set({ [KEY]: { me: Number(myId), ids } });
  }
  // Une création UGC vendue ne change pas l'inventaire de limiteds : pas de quoi vider son cache.
  const soldLimited = hits.some(h => h.limited);
  if (!hits.length || settings.desktopNotifications === false) return soldLimited;
  const quiet = inQuietHours(settings.quietHours);
  if (quiet && !settings.quietHours.stillNotify) return soldLimited;
  // Synchro entre appareils : une vente déjà montrée sur l'autre PC ne sonne pas une deuxième fois ici.
  const elsewhere = await safe(() => notifiedElsewhere(settings), new Set());
  const shown = hits.filter(h => !elsewhere.has(`ronote:sale:${h.key}`));
  if (!shown.length) return soldLimited;
  if (!quiet) safe(() => playSoundsFor([{ kind: 'sale' }], settings));
  const max = Math.max(1, settings.maxNotificationsPerPoll || 5);
  for (const h of shown.slice(0, max)) await safe(() => notifySale(h, settings));
  if (shown.length > max) {
    await safe(() => notifySale({ key: `more:${Date.now()}`, name: t('{n} autres items', { n: shown.length - max }), count: 1,
      amount: shown.slice(max).reduce((s, h) => s + h.amount, 0), buyer: '', pending: true, url: 'https://www.roblox.com/transactions' }, settings));
  }
  await safe(() => shareNotifs(shown.map(h => `ronote:sale:${h.key}`), settings));
  return soldLimited;
}
