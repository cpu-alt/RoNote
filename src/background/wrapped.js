/**
 * MON ANNÉE : LA COLLECTE
 *
 * La liste des trades terminés de l'année (100 par page), recoupée avec celle de la v2, puis le détail de chacun, pris à
 * intervalles réguliers dans toute l'année : une lecture en cours en donne déjà une image juste.
 * La v1 de Roblox accepte 500 requêtes par minute (porte `trades-v1`, api.js) ; elle ne sait pas décrire un bundle :
 * ces trades-là passent par la v2, limitée à 50. Un trade terminé ne change plus : il n'est lu qu'une fois.
 *
 * Deux façons d'avancer : la page, un pas après l'autre tant qu'elle est ouverte (`ronote:wrapped`), et la surveillance
 * en décembre et janvier (`wrappedPrepare`), pour que l'année soit déjà lue quand on l'ouvre.
 */
import { B, safe } from '../common/shim.js';
import * as api from '../common/api.js';
import { getCatalog } from '../common/roli.js';
import { getPortfolio } from '../common/state.js';
import { eachLimit, inSeason, newestEntries, serialQueue, sleep, yearOf } from '../common/utils.js';
import { neuronalYear } from './neuronal.js';
import { getConfig as adConfig, robuxFor } from './tradeads.js';
import { badgeTitle, parseBadges } from '../wrapped/badges.js';
import { resolveItem, thumbKeysFor } from '../common/analysis.js';
import { lite, robuxYear, roliYear, yearStats, yearRange } from '../wrapped/stats.js';

const KEY = 'wrapped', READY = 'wrappedReady', GATE = 'trades-v1';
const PAGES = 5, BATCH = 60;
const SLOW = 6, SLOW_GAP = 9000;      // la v2 : 6 trades toutes les 9 s, 40 par minute
const CROSS_GAP = 3000, CROSS_TTL = 12 * 60 * 60e3;   // le recoupement : une page de la v2 toutes les 3 s, deux fois par jour au plus
const KEEP = 4;                       // comptes × années gardés
const PRICES = 70;                    // items dont le prix passé est cherché, au plus : une page Rolimon's chacun, 4 par minute
const BUYS = 10, BUY_GAP = 20e3, BUY_REST = 5 * 60e3, BUY_TTL = 24 * 60 * 60e3;   // les achats : 10 pages de 100 au plus, une à la fois, une fois par jour
const TX_TTL = 60 * 60e3, FRESH = 6 * 60 * 60e3;

const queue = serialQueue();          // la page et la surveillance : un pas à la fois
let slowAt = 0, crossAt = 0, buyAt = 0, live = null, unsaved = 0;   // l'année en cours de lecture, écrite un pas sur trois (les onglets écoutent le stockage)

async function load(id) {
  if (live?.id === id) return live.rec;
  const all = (await B.storage.local.get(KEY))[KEY] || {};
  live = { id, rec: all[id] || { at: 0, listed: false, cursor: '', trades: {} } };
  // Ce qui a été lu avant la version 2 l'est une dernière fois : il y manque les serials, et parfois un côté entier.
  if (live.rec.v !== 2) for (const x of Object.values(live.rec.trades)) delete x.d;
  live.rec.v = 2;
  return live.rec;
}
async function save(id, rec) {
  unsaved = 0;
  const all = (await B.storage.local.get(KEY))[KEY] || {};
  await B.storage.local.set({ [KEY]: newestEntries({ ...all, [id]: { ...rec, at: Date.now() } }, KEEP) });
}

/** Les trades d'une page qui sont de l'année et pas encore connus. Rend vrai si toute la page est plus vieille. */
function take(rec, rows, [from, to]) {
  for (const r of rows) {
    const at = Date.parse(r.created) || 0;
    if (!rec.trades[r.id] && at >= from && at < to) rec.trades[r.id] = { at, p: [Number(r.user?.id) || 0, r.user?.name || ''] };
  }
  return rows.length > 0 && rows.every(r => (Date.parse(r.created) || 0) < from);
}

/**
 * Quelques pages de la liste, relue en entier à chaque fois : elle est triée par date d'ENVOI, donc un trade accepté
 * après coup se glisse loin derrière des trades déjà connus.
 */
async function listStep(rec, year) {
  for (let n = 0; n < PAGES && !rec.listed; n++) {
    const page = await api.listTrades('Completed', 100, rec.cursor, GATE), rows = page?.data || [];
    const older = take(rec, rows, yearRange(year));
    rec.cursor = page?.nextPageCursor || '';
    if (!rec.cursor || older) { rec.listed = true; rec.cursor = ''; }
  }
}

/** Une page de la liste v2 : ce que la v1 aurait oublié. Un refus arrête le recoupement, pas la lecture. */
async function crossStep(rec, year) {
  const x = rec.cross;
  if (x.done || Date.now() - crossAt < CROSS_GAP) return;
  crossAt = Date.now();
  try {
    const page = await api.listTradesV2('Completed', 100, x.cursor), before = Object.keys(rec.trades).length;
    const older = take(rec, page?.data || [], yearRange(year));
    x.found = (x.found || 0) + Object.keys(rec.trades).length - before;
    x.cursor = page?.nextPageCursor || '';
    if (!x.cursor || older) Object.assign(x, { done: true, at: Date.now(), cursor: '' });
  } catch (e) { if (!e?.isRate) Object.assign(x, { done: true, at: Date.now(), cursor: '' }); else crossAt = Date.now() + 30e3; }
}
/** `n` éléments pris à intervalles réguliers. */
const spread = (list, n) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor(i * list.length / n)]));

/** Un lot de détails. `slow` : ceux que la v1 ne sait pas lire. */
async function detailStep(rec, me, ids, slow) {
  let failure = null;
  await eachLimit(ids, slow ? 3 : 8, async (id) => {
    if (failure) return;
    const x = rec.trades[id];
    try {
      const d = await (slow ? api.getTradeOnce(id) : api.getTradeFast(id));
      if (d) { x.d = lite(d, me) || 0; delete x.b; } else x.b = 1;
    } catch (e) { if (slow && [400, 403, 404].includes(e?.status)) { x.d = 0; x.n = (x.n || 0) + 1; delete x.b; } else failure = e; }   // 0 : illisible pour l'instant
  });
  if (failure) throw failure;
}

const progress = (rec) => {
  const all = Object.values(rec.trades);
  return { listed: rec.listed, total: all.length, read: all.filter(x => 'd' in x).length, checked: !!rec.cross?.done };
};

/** `fresh` : relire le début de la liste (les trades faits depuis). `patient` : attendre son tour pour la v2. */
export const wrappedStep = (me, year, fresh = false, patient = true) => queue(async () => {
  const id = `${me}:${year}`, rec = await load(id);
  if (fresh) {
    rec.listed = false; rec.cursor = '';
    for (const x of Object.values(rec.trades)) if (x.d === 0 && (x.n || 0) < 3) { delete x.d; x.b = 1; }   // trois essais, à des moments différents
    for (const k of Object.keys(rec.px || {})) if (!rec.px[k]) delete rec.px[k];   // une page illisible hier l'est peut-être aujourd'hui
  }
  if (!rec.cross || (fresh && rec.cross.done && Date.now() - rec.cross.at > CROSS_TTL)) rec.cross = { cursor: '', done: false };
  let wait = 0, error = '';
  try {
    if (!rec.listed) await listStep(rec, year);
    else {
      const todo = Object.entries(rec.trades).filter(([, x]) => !('d' in x)).sort((a, b) => b[1].at - a[1].at);
      const fast = spread(todo.filter(([, x]) => !x.b), BATCH).map(([k]) => k), slow = todo.filter(([, x]) => x.b).slice(0, SLOW).map(([k]) => k);
      await Promise.all([crossStep(rec, year), fast.length && detailStep(rec, me, fast, false)]);
      if (slow.length) {
        const left = slowAt + SLOW_GAP - Date.now();
        if (left > 0 && patient && !fast.length) await sleep(left);
        if (left <= 0 || (patient && !fast.length)) { slowAt = Date.now(); await detailStep(rec, me, slow, true); }
      }
    }
  } catch (e) {
    wait = Math.min(120, Math.max(5, Number(e?.retryAfter) || 0));
    error = e?.isRate ? 'rate' : e?.isAuth ? 'auth' : 'network';
  }
  const now = progress(rec), done = now.listed && now.read === now.total && now.checked;
  if (++unsaved >= 3 || error || done) await save(id, rec);
  return { ...now, wait: wait || (!done && now.read === now.total ? 2 : 0), error };
});

const tradesOf = (rec) => Object.entries(rec.trades).map(([id, x]) => ({ id: Number(id), at: x.at, partner: { id: x.p[0], name: x.p[1] }, d: x.d || null }));

/** Les relevés d'un item sur l'année, réduits aux changements : [[ms, value, rap]]. */
export function yearPoints(h, [from, to]) {
  const out = [];
  h.t.forEach((at, i) => {
    if (at < from - 20 * 864e5 || at >= to) return;
    const last = out[out.length - 1];
    if (!last || h.v[i] !== last[1] || Math.abs(h.r[i] - last[2]) > last[2] * 0.02) out.push([at, h.v[i], h.r[i]]);
  });
  return out;
}

/** Une page de mes achats en Robux : un item acheté puis revendu n'est ni dans un trade, ni dans l'inventaire. */
async function buyStep(rec, me, [from]) {
  if (!rec.buy || (rec.buy.done && Date.now() - rec.buy.at > BUY_TTL)) rec.buy = { cursor: '', n: 0, it: [], done: false };
  const b = rec.buy;
  if (b.done || Date.now() < buyAt) return;
  buyAt = Date.now() + BUY_GAP;
  try {
    const page = await api.getPurchases(me, b.cursor), rows = page?.data || [];
    for (const { created, details: x } of rows) if (x?.id && (x.type === 'Asset' || x.type === 'Bundle')) b.it.push([Date.parse(created) || 0, x.type === 'Asset' ? x.id : 0, x.type === 'Bundle' ? x.id : 0, x.name || '']);
    b.cursor = page?.nextPageCursor || '';
    b.done = !b.cursor || ++b.n >= BUYS || rows.some(r => Date.parse(r.created) < from);
  } catch (e) { if (e?.isRate) buyAt = Date.now() + BUY_REST; else b.done = true; }
  if (b.done) b.at = Date.now();
}

/**
 * Le prix passé d'UN item, celui qui compte le plus pour les trades mis en avant (stats.js, `need`). `settled` : les
 * finalistes sont jugés au jour du trade ; `done` : plus rien à chercher.
 */
const priceQueue = serialQueue();
export const wrappedPrices = (me, year, settings) => priceQueue(async () => {
  if (!settings.useRolimons) return { got: 0, settled: true, done: true, wait: 0 };
  const id = `${me}:${year}`, rec = await load(id), cat = await safe(() => getCatalog(settings), null);
  rec.px ||= {};
  const look = () => yearStats({ trades: tradesOf(rec), cat, year, keep: settings.projectedKeep ?? 50, px: rec.px, bought: rec.buy?.it });
  await buyStep(rec, me, yearRange(year));
  let s = look(), wait = 0;
  const got = () => Object.keys(rec.px).length;
  if (cat?.ready && s.need.length && (got() < PRICES || !s.settled)) {
    const item = s.need[0];
    try {
      rec.px[item] = yearPoints(await api.getItemHistory(item), yearRange(year));
      if (!rec.px[item].length) rec.px[item] = 0;
    } catch (e) {
      if (e instanceof api.ApiError && [0, 404].includes(e.status)) rec.px[item] = 0;   // pas d'historique dans sa page
      else wait = Math.min(300, Math.max(20, Number(e?.retryAfter) || 0));
    }
    if (!wait) { await save(id, rec); s = look(); }
  } else if (!cat?.ready) wait = 30;
  if (!wait && !rec.buy.done && !s.need.length) wait = Math.ceil(Math.max(1000, buyAt - Date.now()) / 1000);
  if (rec.buy.done && !wait) await save(id, rec);
  return { got: got() + (rec.buy.done ? 1 : 0), settled: s.settled, done: !wait && rec.buy.done && (!s.need.length || (got() >= PRICES && s.settled)), wait };
});

/** Un pas de la surveillance, en décembre et janvier. Rien à faire une fois l'année lue, puis un coup d'œil toutes les 6 h. */
export async function wrappedPrepare(me, settings) {
  if (!me || !inSeason()) return;
  const year = yearOf(), id = `${me}:${year}`, ready = (await B.storage.local.get(READY))[READY] || {};
  if (ready.id === id && Date.now() - ready.at < FRESH) {
    if (!ready.priced && (await wrappedPrices(me, year, settings)).done) await B.storage.local.set({ [READY]: { ...ready, priced: true } });
    return;
  }
  const rec = await load(id), whole = (p) => p.listed && p.read === p.total && p.checked;
  const r = await wrappedStep(me, year, whole(progress(rec)), false);
  if (!r.error && whole(r)) await B.storage.local.set({ [READY]: { id, at: Date.now() } });
}

/** Les images en 420 px : le cache des vignettes de RoNote est en 150, flou en grand. */
const shots = new Map();             // la page relit ses chiffres à chaque scène : une image n'est demandée qu'une fois
async function pictures(items) {
  const ids = (kind) => [...new Set(items.flatMap(i => i.thumbs).filter(k => k[0] === kind).map(k => Number(k.slice(2))))];
  const get = async (kind, read) => {
    const all = ids(kind), need = all.filter(id => !shots.has(kind + id));
    const got = need.length ? await safe(() => read(need, '420x420'), {}) : {};
    for (const id of need) if (got?.[id]) shots.set(kind + id, got[id]);
    return Object.fromEntries(all.map(id => [id, shots.get(kind + id) || '']));
  };
  const [a, b] = await Promise.all([get('a', api.fetchAssetThumbs), get('b', api.fetchBundleThumbs)]);
  for (const i of items) {
    i.img = i.thumbs.map(k => (k[0] === 'a' ? a : b)?.[k.slice(2)]).find(Boolean) || '';
    delete i.thumbs;
  }
}

/** Les badges de l'année avec leur dessin officiel. La page qui les porte est relue une fois par semaine. */
const ART = 'rolibadgeArt';
async function dressBadges(badges) {
  let art = (await B.storage.local.get(ART))[ART];
  if (!art || Date.now() - art.at > 7 * 864e5) {
    const list = parseBadges(await safe(() => api.rolibadgesHtml(), ''));
    if (Object.keys(list).length) { art = { at: Date.now(), list }; await B.storage.local.set({ [ART]: art }); }
  }
  return badges.map(b => { const title = badgeTitle(b.id), a = art?.list[title]; return { ...b, title, rank: a?.rank ?? -1, img: a ? 'data:image/svg+xml,' + encodeURIComponent(a.svg) : '' }; })
    .sort((a, b) => b.rank - a.rank || b.at - a.at);
}

/** Mes vraies annonces, telles que réglées dans RoNote : celle du moment, puis les enregistrées. Aucune : liste vide. */
export function myAds(cfg, cat) {
  const item = (id) => { const r = resolveItem({ assetId: id }, cat); return { name: r.name, worth: r.value, thumbs: thumbKeysFor(r) }; };
  const seen = new Set();
  return [cfg, ...(cfg.saved || []).map(x => x.ad)].filter((a) => {
    const key = JSON.stringify([a?.offer, a?.items, a?.tags]);
    return a?.offer?.length && (a.items?.length || a.tags?.length) && !seen.has(key) && seen.add(key);
  }).slice(0, 3).map(a => ({ offer: a.offer.map(item), items: (a.items || []).map(item), tags: a.tags || [], robux: robuxFor(a.robux, a.offer, a.offer.map(id => ({ id, rap: resolveItem({ assetId: id }, cat).rap }))) }));
}

let people = null;                   // ton profil et les visages du podium
/** Les chiffres et les adresses des images : ce que la page dessine. Rien d'incomplet n'est caché : `read` sur `trades`. */
export async function wrappedData(me, year, settings, owned = []) {
  const rec = await load(`${me}:${year}`);
  const cat = await safe(() => getCatalog(settings), null);
  if (!rec.tx || Date.now() - rec.tx.at > TX_TTL) {
    const tx = await safe(() => api.robuxTotals(me), null);
    if (tx) rec.tx = { at: Date.now(), d: tx };
  }
  const s = yearStats({ trades: tradesOf(rec), cat, portfolio: await getPortfolio(), year, keep: settings.projectedKeep ?? 50, px: rec.px || {}, owned, bought: rec.buy?.it });
  delete s.need;
  s.robux = robuxYear(rec.tx?.d, cat);

  s.myAds = myAds(await safe(() => adConfig(), {}), cat);
  const items = [s.best, s.worst, s.huge].filter(Boolean).flatMap(x => [...x.give, ...x.get]).concat([...s.vault.list, ...s.myAds.flatMap(a => [...a.offer, ...a.items]), s.serials?.low, s.serials?.fun, s.regular?.item, s.flash?.item, s.robux?.like].filter(Boolean));
  const faces = s.crowd.map(p => p.id).join();
  if (people?.key !== me + faces || Date.now() - people.at > 10 * 60e3) people = { key: me + faces, at: Date.now(), got: Promise.all([
    safe(() => api.getUserHeadshots(s.crowd.map(p => p.id)), {}),
    safe(() => api.avatarThumbnail(me, 'avatar'), null),
    safe(() => api.getUserProfile(me), null),
    settings.useRolimons ? safe(() => api.getPlayerInfo(me), null) : null
  ]) };
  const [[heads, avatar, profile, roli]] = await Promise.all([people.got, pictures([...new Set(items)])]);
  s.crowd.forEach(p => { p.img = heads?.[p.id] || ''; });
  const mine = roliYear(roli, year), net = await safe(() => neuronalYear(me, year, settings), null);
  if (mine) mine.badges = await dressBadges(mine.badges);
  return { ...s, roli: mine, net: net?.data?.known ? net.data : null, me: { id: me, name: profile?.name || '', created: profile?.created || 0, img: avatar?.imageUrl || '' } };
}
