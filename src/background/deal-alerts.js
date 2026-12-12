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
 *  Ce qui sonne : un item qui ENTRE dans mes critères depuis la lecture
 *  d'avant, ou qui y redescend moins cher (clé `dealAlerted.seen`). Pas
 *  l'heure du dernier changement : Rolimon's la bouge aussi quand le RAP
 *  change, et un vieux deal sonnait comme neuf. La première lecture, et
 *  chaque changement de critères (`sig`), ne font que prendre la photo :
 *  pas de rafale. Un même item ne ressonne pas avant 6 h, sauf moins cher.
 * ==========================================================================
 */
import { B, safe } from '../common/shim.js';
import { inQuietHours, stableJson } from '../common/utils.js';
import { roliDeals } from './roli-deals.js';
import { notifyDeal, playSoundsFor } from './notifier.js';
import { notifiedElsewhere, shareNotifs } from '../common/sync.js';

const KEY = 'dealAlerted';
const EVERY = 60 * 1000;
const RENOTIFY = 6 * 60 * 60 * 1000;
const DROP = 0.95;

const urlOf = (it) => it.kind === 'bundle' ? `https://www.roblox.com/bundles/${it.id}` : `https://www.roblox.com/catalog/${it.id}`;

/** Les critères : changés, la photo est reprise sans sonner. */
export const dealSig = (s) => [s.dealMinPct, s.dealMinValue, s.dealMaxPrice, s.dealSkipProjected !== false].join('|');

/** Les deals de la liste qui passent mes critères, avec leur remise. Exposé pour les tests. */
export function qualifying(items, settings) {
  const out = [];
  for (const it of items || []) {
    const ref = it.value > 0 && it.dealValue != null ? 'value' : 'rap';
    const off = ref === 'value' ? it.dealValue : it.dealRap;
    const worth = ref === 'value' ? it.value : it.rap;
    if (!(off > 0) || !(off >= (settings.dealMinPct || 0)) || !(worth >= (settings.dealMinValue || 0))) continue;
    if (settings.dealMaxPrice > 0 && it.bp > settings.dealMaxPrice) continue;
    if (settings.dealSkipProjected !== false && it.projected) continue;
    out.push({ ...it, ref, off, worth, url: urlOf(it) });
  }
  return out;
}

/**
 * Les deals qui méritent une alerte, du plus gros rabais au plus petit. Exposé pour les tests.
 * @param prev { sig, seen: { key: bp }, alerted: { key: { bp, at } } } ou null (première lecture)
 */
export function dealHits(items, settings, prev, now = Date.now()) {
  const list = qualifying(items, settings);
  if (!prev || prev.sig !== dealSig(settings)) return { hits: [], list };
  // « Moins cher » = au moins 5 % de moins : un vendeur qui en sous-coupe un autre d'1 R$ n'est pas un nouveau deal.
  const cheaper = (bp, ref) => bp <= ref * DROP;
  const hits = list.filter(it => {
    const was = prev.seen?.[it.key];
    if (was != null && !cheaper(it.bp, was)) return false;                 // déjà là, pas vraiment moins cher
    const a = prev.alerted?.[it.key];
    return !(a && now - a.at < RENOTIFY && !cheaper(it.bp, a.bp));         // déjà sonné, pas vraiment moins cher
  });
  return { hits: hits.sort((a, b) => b.off - a.off), list };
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
  const { [KEY]: prev } = await B.storage.local.get(KEY);
  const now = Date.now();
  const { items } = await roliDeals(cat, { live });
  const { hits, list } = dealHits(items, settings, prev, now);
  const alerted = Object.fromEntries(Object.entries(prev?.alerted || {}).filter(([, v]) => now - v.at < RENOTIFY));
  for (const h of hits) alerted[h.key] = { bp: h.bp, at: now };
  const next = { sig: dealSig(settings), seen: Object.fromEntries(list.map(it => [it.key, it.bp])), alerted };
  if (stableJson(next) !== stableJson(prev)) await B.storage.local.set({ [KEY]: next });
  if (!hits.length || settings.desktopNotifications === false) return;
  const quiet = inQuietHours(settings.quietHours);
  if (quiet && !settings.quietHours.stillNotify) return;
  // Synchro entre appareils : un deal déjà montré sur l'autre PC ne sonne pas une deuxième fois ici.
  const elsewhere = await safe(() => notifiedElsewhere(settings), new Set());
  const shown = hits.filter(h => !elsewhere.has(`ronote:deal:${h.key}:${h.bp}`));
  if (!shown.length) return;
  if (!quiet) safe(() => playSoundsFor([{ kind: 'deal' }], settings));
  const max = Math.max(1, settings.maxNotificationsPerPoll || 5);
  for (const h of shown.slice(0, max)) await safe(() => notifyDeal(h, settings));
  await safe(() => shareNotifs(shown.slice(0, max).map(h => `ronote:deal:${h.key}:${h.bp}`), settings));
}
