/**
 * LA PAGE « TRANSACTIONS », JOUR PAR JOUR (28 déc.) : LA LECTURE
 *
 * Roblox rend 100 lignes par requête, une par vente, et refuse après cinq lectures d'affilée. Un créateur en remplit
 * 100 en quinze heures. Ce qui est lu est donc gardé sur le PC : une visite ne redemande que le nouveau, puis la suite au
 * fil du défilement. Un achat ou une vente garde l'item, jamais le nom de l'autre ; un trade ou un transfert n'a que lui.
 *
 * `segs` : des suites sans trou, la plus récente d'abord. Après une absence, la première page peut ne pas rejoindre ce qui
 * est gardé : elle ouvre une nouvelle suite, qu'on prolonge jusqu'à retrouver l'ancienne. Seule la première s'affiche.
 */
import { B, safe } from '../common/shim.js';
import * as api from '../common/api.js';
import { resolveItem, thumbKeysFor } from '../common/analysis.js';
import { resolveThumbs } from '../common/thumbs.js';
import { serialQueue } from '../common/utils.js';

const CAP = 20000;                                        // shortcut: ~1,5 Mo par compte, au-delà les plus vieilles lignes partent ; à relire par mois si quelqu'un remonte plus loin
const BURST = 4, WINDOW = 60e3, REST = 3 * 60e3;          // 4 lectures par minute, 3 min de repos après un refus
const HEAD_TTL = 60e3, TOTALS_TTL = 10 * 60e3;
const KINDS = ['Sale', 'Purchase', 'TradeRobux', 'CurrencyTransfer', 'GroupPayout', 'CreatorRewardsPayout', 'PremiumStipend', 'CurrencyPurchase', 'PublishingAdvanceRebates', 'CsAdjustment'];
const FRAMES = { Day: 1, Week: 7, Month: 30, Year: 365 };

/** Range une page de Roblox dans l'historique. `more` : la suite de la première suite ; sinon, les plus récentes. */
export function addPage(log, page, more = false) {
  log.segs ||= []; log.names ||= {};
  const rows = [];
  for (const { idHash, created, details, agent, currency } of page?.data || []) {
    const at = Date.parse(created), d = details?.name ? details : agent || {};
    if (!idHash || !at) continue;
    const key = `${d.type}:${d.id || d.name}`;
    log.names[key] = [d.name || '', d.type || '', Number(d.id) || 0, Number(d.imageAssetId) || 0];
    rows.push([idHash, at, key, Number(currency?.amount) || 0]);
  }
  const next = page?.nextPageCursor || '';
  if (more && log.segs[0]) join(log.segs[0], { rows, next });
  else log.segs.unshift({ rows, next });
  // La suite d'avant est rejointe : une seule suite, qui reprend là où l'ancienne s'était arrêtée.
  while (log.segs[1]) {
    const known = new Set(log.segs[1].rows.map(r => r[0]));
    if (log.segs[0].next && !log.segs[0].rows.some(r => known.has(r[0]))) break;
    join(log.segs[0], log.segs[1]);
    log.segs.splice(1, 1);
  }
  let room = CAP;
  log.segs = log.segs.filter((s) => {
    if (s.rows.length > room) { s.rows.length = room; s.next = ''; }
    room -= s.rows.length;
    return s.rows.length || s.next || s === log.segs[0];
  });
  return log;
}
function join(a, b) {
  const known = new Set(a.rows.map(r => r[0]));
  a.rows = [...a.rows, ...b.rows.filter(r => !known.has(r[0]))].sort((x, y) => y[1] - x[1]);
  a.next = b.next;
}

const dayOf = (at) => { const d = new Date(at); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const idsOf = ([, type, id]) => type === 'Bundle' ? { bundleId: id } : type === 'Asset' ? { assetId: id } : null;

/** L'historique depuis `from`, un jour après l'autre, une ligne par item : les limiteds d'abord, puis ce qui pèse le plus. */
export function txDays(log, cat, from = 0) {
  const seg = log?.segs?.[0], days = new Map(), limited = {};
  for (const [, at, key, amount] of seg?.rows || []) {
    if (at < from) break;
    const d = dayOf(at);
    if (!days.has(d)) days.set(d, { day: d, sum: 0, items: new Map() });
    const day = days.get(d), it = day.items.get(key);
    day.sum += amount;
    if (it) { it.n++; it.sum += amount; continue; }
    const name = log.names[key], ids = idsOf(name);
    if (!(key in limited)) { const r = cat && ids && resolveItem(ids, cat); limited[key] = !!r && !r.unknown && (r.value > 0 || r.rap > 0); }
    day.items.set(key, { key, name: name[0], type: name[1], id: name[2], n: 1, sum: amount, limited: limited[key] });
  }
  const out = [...days.values()].map(d => ({ ...d, items: [...d.items.values()].sort((a, b) => b.limited - a.limited || Math.abs(b.sum) - Math.abs(a.sum)) }));
  // Le plus vieux jour n'est peut-être lu qu'à moitié : son total serait faux.
  if (seg?.next && out.length && seg.rows[seg.rows.length - 1][1] >= from) out[out.length - 1].partial = true;
  return out;
}

const queue = serialQueue();
let calls = [], restUntil = 0;
/** Secondes avant la prochaine lecture permise. */
function wait() {
  const now = Date.now();
  calls = calls.filter(t => now - t < WINDOW);
  return Math.ceil(Math.max(0, restUntil - now, calls.length >= BURST ? calls[0] + WINDOW - now : 0) / 1000);
}

/** Minuit, il y a tant de jours : le premier jour d'une période est montré en entier. */
const since = (frame) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - FRAMES[frame]); return d.getTime(); };

const totalsQueue = serialQueue();
/** Les totaux d'une période, toutes les lignes du sommaire de Roblox. Gardés dix minutes ; un refus rend les derniers connus. */
export const txTotals = (me, frame, peek) => totalsQueue(async () => {
  if (!(frame in FRAMES)) return { error: true };
  const key = `tx:${me}:totals`, all = (await B.storage.local.get(key))[key] || {}, had = all[frame];
  if (peek || Date.now() - had?.at < TOTALS_TTL) return { totals: had?.v || null };
  const v = await safe(() => api.robuxTotals(me, frame), null);
  if (!v) return { totals: had?.v || null, error: true };
  all[frame] = { at: Date.now(), v };
  await B.storage.local.set({ [key]: all });
  return { totals: v };
});

/** Un pas : `peek` rend ce qui est gardé sans rien demander, `more` lit la suite, sinon les dernières lignes. */
export const transactions = (me, { kind, frame, more, peek }, cat) => queue(async () => {
  if (!KINDS.includes(kind) || !(frame in FRAMES)) return { error: 'kind' };
  const key = `tx:${me}:${kind}`, log = (await B.storage.local.get(key))[key] || {};
  let error = false, changed = false;
  if (!peek && (more ? log.segs?.[0]?.next : !(Date.now() - log.at < HEAD_TTL)) && !wait()) {
    calls.push(Date.now());
    const cursor = more ? log.segs[0].next : '';
    try {
      addPage(log, await api.getTransactions(me, kind, cursor), !!more);
      if (!more) log.at = Date.now();
      changed = true;
    } catch (e) {
      if (e?.isRate) restUntil = Date.now() + REST;
      else if (e?.status === 400 && cursor) { log.segs = []; log.at = 0; changed = true; }   // curseur périmé : on repart du haut
      else error = true;
    }
  }
  if (changed) await B.storage.local.set({ [key]: log });
  // `read` : les dernières lignes sont bien là ; retenues par le quota, la page les redemandera avant la suite.
  const read = !!log.at && (!!more || Date.now() - log.at < HEAD_TTL);
  const from = since(frame), seg = log.segs?.[0], last = seg?.rows[seg.rows.length - 1];
  return { days: txDays(log, cat, from), read, end: read && (!seg?.next || last?.[1] < from), wait: wait(), error };
});

/** Les images des items d'une liste de clés : { clé: adresse }. */
export async function txThumbs(me, kind, keys) {
  if (!KINDS.includes(kind) || !Array.isArray(keys)) return {};
  const store = `tx:${me}:${kind}`, names = (await B.storage.local.get(store))[store]?.names || {};
  const list = keys.slice(0, 300).filter(k => names[k]);
  const people = list.filter(k => names[k][1] === 'User');
  const [urls, heads] = await Promise.all([
    resolveThumbs(list.map(k => thumbKeysFor(idsOf(names[k]) || { assetId: names[k][3] }))),
    people.length ? api.getUserHeadshots(people.map(k => names[k][2])) : {}
  ]);
  return Object.fromEntries(list.map((k, i) => [k, heads[names[k][2]] && names[k][1] === 'User' ? heads[names[k][2]] : urls[i] || '']));
}
