/**
 * ==========================================================================
 *  LES DEALS DE ROLIMON'S EN NOTIFICATION (12 déc.)
 * --------------------------------------------------------------------------
 *  Les deals de la vue Rolimon's (roli-deals.js), lus en fond au plus une
 *  fois par minute quand `dealAlerts` est activé. Une alerte pour un limited
 *  qui passe sous mes critères : remise sous la value (le RAP s'il n'a pas de
 *  value), value minimum, prix maximum, jamais un projected par défaut.
 *  En direct (changements toutes les 25 s) avec RoNote premium Deals ; sans,
 *  la page n'est relue que toutes les 15 minutes, comme dans la vue.
 *
 *  Pas de rafale au démarrage : ce qui était déjà en deal avant l'activation
 *  (`since`) ne sonne pas. Le même item ne sonne plus pendant 6 h, sauf
 *  s'il repasse moins cher (clé `dealAlerted`).
 * ==========================================================================
 */
import { B, safe } from '../common/shim.js';
import { inQuietHours } from '../common/utils.js';
import { roliDeals } from './roli-deals.js';
import { notifyDeal, playSoundsFor } from './notifier.js';

const KEY = 'dealAlerted';
const EVERY = 60 * 1000;
const RENOTIFY = 6 * 60 * 60 * 1000;

const urlOf = (it) => it.kind === 'bundle' ? `https://www.roblox.com/bundles/${it.id}` : `https://www.roblox.com/catalog/${it.id}`;

/**
 * Les deals qui méritent une alerte, du plus gros rabais au plus petit. Exposé pour les tests.
 * @param items  liste de roliDeals ; @param prev { since, items: { key: { bp, at } } }
 */
export function dealHits(items, settings, prev, now = Date.now()) {
  const hits = [];
  for (const it of items || []) {
    const ref = it.value > 0 && it.dealValue != null ? 'value' : 'rap';
    const off = ref === 'value' ? it.dealValue : it.dealRap;
    const worth = ref === 'value' ? it.value : it.rap;
    if (!(off >= (settings.dealMinPct || 0)) || !(off > 0) || !(worth >= (settings.dealMinValue || 0))) continue;
    if (settings.dealMaxPrice > 0 && it.bp > settings.dealMaxPrice) continue;
    if (settings.dealSkipProjected !== false && it.projected) continue;
    if (!(it.at > (prev.since || now))) continue;                              // déjà en deal avant l'activation
    const p = prev.items?.[it.key];
    if (p && now - p.at < RENOTIFY && it.bp >= p.bp) continue;                 // déjà sonné, pas moins cher
    hits.push({ ...it, ref, off, worth, url: urlOf(it) });
  }
  return hits.sort((a, b) => b.off - a.off);
}

let lastAt = 0;

export async function checkDealAlerts(settings, cat, live) {
  if (!settings.dealAlerts || !settings.useRolimons) {
    // Coupées : la prochaine activation repartira d'une photo, sans la rafale des deals d'entre-temps.
    if ((await B.storage.local.get(KEY))[KEY]) await B.storage.local.remove(KEY);
    return;
  }
  if (Date.now() - lastAt < EVERY) return;
  lastAt = Date.now();
  const { [KEY]: stored } = await B.storage.local.get(KEY);
  const now = Date.now();
  // Première lecture depuis l'activation : la photo, sans alerte.
  const prev = stored?.since > 0 ? stored : { since: now, items: {} };
  const { items } = await roliDeals(cat, { live });
  const hits = dealHits(items, settings, prev, now);
  const kept = Object.fromEntries(Object.entries(prev.items || {}).filter(([, v]) => now - v.at < RENOTIFY));
  for (const h of hits) kept[h.key] = { bp: h.bp, at: now };
  if (!stored?.since || hits.length || Object.keys(kept).length !== Object.keys(prev.items || {}).length) {
    await B.storage.local.set({ [KEY]: { since: prev.since, items: kept } });
  }
  if (!hits.length || settings.desktopNotifications === false) return;
  const quiet = inQuietHours(settings.quietHours);
  if (quiet && !settings.quietHours.stillNotify) return;
  if (!quiet) safe(() => playSoundsFor([{ kind: 'deal' }], settings));
  const max = Math.max(1, settings.maxNotificationsPerPoll || 5);
  for (const h of hits.slice(0, max)) await safe(() => notifyDeal(h, settings));
}
