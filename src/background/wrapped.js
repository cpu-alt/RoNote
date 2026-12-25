/**
 * MON ANNÉE : LA COLLECTE
 *
 * La liste des trades terminés de l'année (100 par page), puis le détail de chacun, du plus récent au plus ancien.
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
import { lite, robuxYear, yearStats, yearRange } from '../wrapped/stats.js';

const KEY = 'wrapped', READY = 'wrappedReady', GATE = 'trades-v1';
const PAGES = 5, BATCH = 60;
const SLOW = 6, SLOW_GAP = 9000;      // la v2 : 6 trades toutes les 9 s, 40 par minute
const KEEP = 4;                       // comptes × années gardés
const TX_TTL = 60 * 60e3, FRESH = 6 * 60 * 60e3;

const queue = serialQueue();          // la page et la surveillance : un pas à la fois
let slowAt = 0, live = null, unsaved = 0;   // l'année en cours de lecture, écrite un pas sur trois (les onglets écoutent le stockage)

async function load(id) {
  if (live?.id === id) return live.rec;
  const all = (await B.storage.local.get(KEY))[KEY] || {};
  live = { id, rec: all[id] || { at: 0, listed: false, cursor: '', trades: {} } };
  return live.rec;
}
async function save(id, rec) {
  unsaved = 0;
  const all = (await B.storage.local.get(KEY))[KEY] || {};
  await B.storage.local.set({ [KEY]: newestEntries({ ...all, [id]: { ...rec, at: Date.now() } }, KEEP) });
}

/** Quelques pages de la liste. Reprise d'une année déjà lue : on s'arrête au premier trade connu. */
async function listStep(rec, year) {
  const [from, to] = yearRange(year);
  for (let n = 0; n < PAGES && !rec.listed; n++) {
    const page = await api.listTrades('Completed', 100, rec.cursor, GATE), rows = page?.data || [];
    let known = false;
    for (const r of rows) {
      const at = Date.parse(r.created) || 0;
      if (rec.trades[r.id]) known = true;
      else if (at >= from && at < to) rec.trades[r.id] = { at, p: [Number(r.user?.id) || 0, r.user?.name || ''] };
    }
    const older = rows.length > 0 && rows.every(r => (Date.parse(r.created) || 0) < from);
    rec.cursor = page?.nextPageCursor || '';
    if (!rec.cursor || older || (known && rec.whole)) { rec.listed = rec.whole = true; rec.cursor = ''; }
  }
}

/** Un lot de détails. `slow` : ceux que la v1 ne sait pas lire. */
async function detailStep(rec, me, ids, slow) {
  let failure = null;
  await eachLimit(ids, slow ? 3 : 8, async (id) => {
    if (failure) return;
    const x = rec.trades[id];
    try {
      const d = await (slow ? api.getTradeOnce(id) : api.getTradeFast(id));
      if (d) { x.d = lite(d, me) || 0; delete x.b; } else x.b = 1;
    } catch (e) { if (slow && [400, 403, 404].includes(e?.status)) { x.d = 0; delete x.b; } else failure = e; }   // 0 : illisible, pas redemandé
  });
  if (failure) throw failure;
}

const progress = (rec) => {
  const all = Object.values(rec.trades);
  return { listed: rec.listed, total: all.length, read: all.filter(x => 'd' in x).length };
};

/** `fresh` : relire le début de la liste (les trades faits depuis). `patient` : attendre son tour pour la v2. */
export const wrappedStep = (me, year, fresh = false, patient = true) => queue(async () => {
  const id = `${me}:${year}`, rec = await load(id);
  if (fresh) { rec.listed = false; rec.cursor = ''; }
  let wait = 0, error = '';
  try {
    if (!rec.listed) await listStep(rec, year);
    else {
      const todo = Object.entries(rec.trades).filter(([, x]) => !('d' in x)).sort((a, b) => b[1].at - a[1].at);
      const fast = todo.filter(([, x]) => !x.b).slice(0, BATCH).map(([k]) => k), slow = todo.filter(([, x]) => x.b).slice(0, SLOW).map(([k]) => k);
      if (fast.length) await detailStep(rec, me, fast, false);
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
  const now = progress(rec), done = now.listed && now.read === now.total;
  if (++unsaved >= 3 || error || done) await save(id, rec);
  return { ...now, wait, error };
});

/** Un pas de la surveillance, en décembre et janvier. Rien à faire une fois l'année lue, puis un coup d'œil toutes les 6 h. */
export async function wrappedPrepare(me) {
  if (!me || !inSeason()) return;
  const year = yearOf(), id = `${me}:${year}`, ready = (await B.storage.local.get(READY))[READY] || {};
  if (ready.id === id && Date.now() - ready.at < FRESH) return;
  const rec = await load(id), p0 = progress(rec);
  const r = await wrappedStep(me, year, rec.listed && p0.read === p0.total, false);
  if (!r.error && r.listed && r.read === r.total) await B.storage.local.set({ [READY]: { id, at: Date.now() } });
}

/** Les images en 420 px : le cache des vignettes de RoNote est en 150, flou en grand. */
async function pictures(items) {
  const ids = (kind) => [...new Set(items.flatMap(i => i.thumbs).filter(k => k[0] === kind).map(k => Number(k.slice(2))))];
  const [a, b] = await Promise.all([safe(() => api.fetchAssetThumbs(ids('a'), '420x420'), {}), safe(() => api.fetchBundleThumbs(ids('b'), '420x420'), {})]);
  for (const i of items) {
    i.img = i.thumbs.map(k => (k[0] === 'a' ? a : b)?.[k.slice(2)]).find(Boolean) || '';
    delete i.thumbs;
  }
}

/** Les chiffres et les adresses des images : ce que la page dessine. Rien d'incomplet n'est caché : `read` sur `trades`. */
export async function wrappedData(me, year, settings) {
  const rec = await load(`${me}:${year}`);
  const trades = Object.entries(rec.trades).map(([id, x]) => ({ id: Number(id), at: x.at, partner: { id: x.p[0], name: x.p[1] }, d: x.d || null }));
  const cat = await safe(() => getCatalog(settings), null);
  if (!rec.tx || Date.now() - rec.tx.at > TX_TTL) {
    const tx = await safe(() => api.robuxTotals(me), null);
    if (tx) rec.tx = { at: Date.now(), d: tx };
  }
  const s = yearStats({ trades, cat, portfolio: await getPortfolio(), year, keep: settings.projectedKeep ?? 50 });
  s.robux = robuxYear(rec.tx?.d, cat);

  const items = [s.best, s.worst].filter(Boolean).flatMap(x => [...x.give, ...x.get]).concat([s.star, s.gone, s.regular?.item, s.flash?.item, s.robux?.like].filter(Boolean));
  const [, heads, avatar, profile] = await Promise.all([
    pictures([...new Set(items)]),
    safe(() => api.getUserHeadshots(s.top.map(p => p.id)), {}),
    safe(() => api.avatarThumbnail(me, 'avatar'), null),
    safe(() => api.getUserProfile(me), null)
  ]);
  s.top.forEach(p => { p.img = heads?.[p.id] || ''; });
  return { ...s, me: { id: me, name: profile?.name || '', created: profile?.created || 0, img: avatar?.imageUrl || '' } };
}
