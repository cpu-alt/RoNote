/**
 * ==========================================================================
 *  WATCHLIST : LES ITEMS QUE JE VEUX (26 novembre)
 * --------------------------------------------------------------------------
 *  Des items que je suis. 14 déc. (MYd : « fais juste comme Discord ») : plus de
 *  prix cible. Une alerte part quand le best price BOUGE nettement, à la hausse
 *  comme à la baisse, comme les salons de suivi de Neuronal : l'écart, rapporté
 *  au RAP, doit atteindre 0,25 (MOVE_MIN, `ratio_min_delta` côté Discord). Il est
 *  mesuré depuis le prix de la dernière alerte (`ref`), pas depuis la lecture
 *  d'avant : une lente dérive finit par sonner, un yoyo de quelques Robux jamais.
 *  Le seuil se règle (`watchMoveMin`, en % du RAP).
 *  Et chaque VENTE de l'item : le RAP du catalogue Rolimon's (déjà en cache) a
 *  bougé. Roblox le recalcule à chaque vente, RAP' = RAP + (prix − RAP) / 10 :
 *  le prix de la vente s'en déduit, ≈ RAP + 10 × (RAP' − RAP). Deux réglages,
 *  `watchPriceAlerts` et `watchSaleAlerts`.
 *  Aucun serveur : le
 *  meilleur prix vient du catalogue Roblox (`catalog/items/details`, UNE
 *  requête pour toute la liste, 120 items au plus), lu au plus toutes les
 *  2 minutes, et seulement quand la liste n'est pas vide. Value et RAP
 *  viennent du catalogue Rolimon's déjà en cache.
 *
 *  La liste vit dans les réglages (`watchList`) : elle suit donc la synchro
 *  entre appareils. Les prix lus restent locaux (`watchPrices`).
 * ==========================================================================
 */
import { B, safe } from '../common/shim.js';
import { getCatalogDetails } from '../common/api.js';
import { notifyWatch, playSoundsFor } from './notifier.js';
import { premiumHas } from './premium.js';
import { notePrices } from './neuronal.js';
import { t } from '../common/i18n.js';
import { inQuietHours } from '../common/utils.js';
import { getCatalog } from '../common/roli.js';
import { resolveItem } from '../common/analysis.js';

export const WATCH_MAX = 60;
export const WATCH_FREE = 3;                 // 26 nov. : au-delà, Insider ou Elite (premiumHas('watchlist'))
const EVERY = 2 * 60 * 1000;
const MOVE_MIN = 0.25;                  // écart minimal par défaut, en RAP (comme `ratio_min_delta` sur Discord)
const KEY = 'watchPrices';

export const watchKey = (w) => `${w.kind === 'bundle' ? 'b' : 'a'}${w.id}`;
export const watchUrl = (w) => w.kind === 'bundle' ? `https://www.roblox.com/bundles/${w.id}` : `https://www.roblox.com/catalog/${w.id}`;

/** Les meilleurs prix d'une réponse du catalogue, par clé de la watchlist. Exposé pour les tests. */
export function pricesOf(data) {
  const out = {};
  for (const d of data || []) {
    const kind = d.itemType === 'Bundle' ? 'bundle' : 'asset';
    const bp = Number(d.lowestResalePrice ?? d.lowestPrice) || 0;
    out[watchKey({ kind, id: d.id })] = bp;
  }
  return out;
}

/**
 * Les items dont le best price a bougé d'au moins MOVE_MIN × RAP depuis la dernière
 * alerte (`ref`). Sans RAP connu, l'écart est rapporté à `ref` lui-même. Personne
 * en vente (0) ne sonne pas et garde la référence. Exposé pour les tests.
 */
export function movesOf(list, prices, prev, raps = {}, min = MOVE_MIN) {
  const moves = [];
  for (const w of list) {
    const k = watchKey(w), bp = prices[k], ref = prev[k]?.ref || 0;
    if (!(bp > 0) || !(ref > 0) || bp === ref) continue;
    const base = raps[k] > 0 ? raps[k] : ref;
    if (Math.abs(bp - ref) / base < min) continue;
    moves.push({ ...w, bp, ref, pct: Math.round((bp / ref - 1) * 100) });
  }
  return moves;
}

export async function readWatchPrices() {
  const { [KEY]: s } = await B.storage.local.get(KEY);
  return s && typeof s === 'object' ? { checkedAt: s.checkedAt || 0, items: s.items || {} } : { checkedAt: 0, items: {} };
}

/**
 * Les ventes depuis la lecture d'avant : le RAP a bougé. `price` = le prix déduit de la
 * formule de Roblox (une seule vente supposée). Rien à la première lecture. Exposé pour les tests.
 */
export function salesOf(list, raps, prev) {
  const sales = [];
  for (const w of list) {
    const k = watchKey(w), now = raps[k] || 0, before = prev[k]?.rap || 0;
    if (!(now > 0) || !(before > 0) || now === before) continue;
    sales.push({ ...w, rap: now, rapBefore: before, price: Math.max(1, Math.round(before + 10 * (now - before))) });
  }
  return sales;
}

let running = null;
/** Relit les prix si c'est l'heure (ou `force`), et alerte quand un best price a nettement bougé. */
export function checkWatchlist(settings, { force = false, full } = {}) {
  if (!(settings?.watchList || []).length) return readWatchPrices();
  running = running || (async () => {
    try {
      // Sans premium, seuls les 3 premiers items sont surveillés (les autres restent dans la liste).
      const list = settings.watchList.slice(0, (full ?? await premiumHas('watchlist')) ? WATCH_MAX : WATCH_FREE);
      const stored = await readWatchPrices();
      if (!force && Date.now() - stored.checkedAt < EVERY) return stored;
      const prices = pricesOf(await getCatalogDetails(list.map(w => ({ itemType: w.kind === 'bundle' ? 'Bundle' : 'Asset', id: Number(w.id) }))));
      const now = Date.now();
      notePrices(prices, now, !!settings.neuronalShare).catch(() => {});   // contribution Neuronal : envoyés plus tard, regroupés
      const cat = await safe(() => getCatalog(settings), null);   // déjà en cache : aucune requête de plus
      const raps = {};
      if (cat) for (const w of list) raps[watchKey(w)] = resolveItem(w.kind === 'bundle' ? { bundleId: w.id } : { assetId: w.id }, cat)?.rap || 0;
      const min = Math.min(1, Math.max(0.05, (Number(settings.watchMoveMin) || 25) / 100));
      const moves = settings.watchPriceAlerts === false ? [] : movesOf(list, prices, stored.items, raps, min);
      const sales = settings.watchSaleAlerts === false ? [] : salesOf(list, raps, stored.items);
      const items = {};
      for (const w of list) {
        const k = watchKey(w), p = stored.items[k] || {}, bp = prices[k] ?? p.bp ?? 0;
        const moved = moves.some(m => watchKey(m) === k);
        items[k] = { bp, at: now, ref: moved || !(p.ref > 0) ? (bp || p.ref || 0) : p.ref, rap: raps[k] || p.rap || 0 };
      }
      const next = { checkedAt: now, items };
      await B.storage.local.set({ [KEY]: next });
      // Heures silencieuses : comme les trades et les messages (« notifier quand même » les laisse passer).
      const quiet = inQuietHours(settings.quietHours) && !settings.quietHours?.stillNotify;
      // Le son de la ligne « watchlist » (Réglages › Alertes), une fois par passage ; jamais pendant les heures silencieuses.
      if ((moves.length || sales.length) && !inQuietHours(settings.quietHours)) await safe(() => playSoundsFor([{ kind: 'watch' }], settings));
      if (settings.desktopNotifications !== false && !quiet) {
        for (const m of moves) {
          await safe(() => notifyWatch(t('{name} : {a} → {n} R$', { name: m.name, a: m.ref.toLocaleString('en-US'), n: m.bp.toLocaleString('en-US') }),
            m.bp < m.ref ? t('Best price en baisse de {p} % : clique pour l\'ouvrir sur Roblox.', { p: -m.pct })
              : t('Best price en hausse de {p} % : clique pour l\'ouvrir sur Roblox.', { p: m.pct }), watchUrl(m)));
        }
        for (const s of sales) {
          await safe(() => notifyWatch(t('{name} vendu ≈ {n} R$', { name: s.name, n: s.price.toLocaleString('en-US') }),
            t('RAP {a} → {b} : clique pour l\'ouvrir sur Roblox.', { a: s.rapBefore.toLocaleString('en-US'), b: s.rap.toLocaleString('en-US') }), watchUrl(s)));
        }
      }
      return next;
    } finally { running = null; }
  })();
  return running;
}
