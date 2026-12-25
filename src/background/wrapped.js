/**
 * MON ANNÉE : LA COLLECTE
 *
 * La liste des trades terminés de l'année, puis le détail de chacun (une requête par trade). C'est la PAGE qui avance,
 * un pas à la fois (`ronote:wrapped`) : page fermée, tout s'arrête ; rouverte, on reprend où on en était. Un pas
 * demande 5 détails et ne part pas avant 6 s : 50 requêtes par minute au plus, la surveillance des trades garde le
 * reste de la cadence (90, api.js). Un trade terminé ne change plus : il n'est lu qu'une fois.
 */
import { B, safe } from '../common/shim.js';
import * as api from '../common/api.js';
import { getCatalog } from '../common/roli.js';
import { getPortfolio } from '../common/state.js';
import { resolveThumbs, flushThumbs } from '../common/thumbs.js';
import { eachLimit, newestEntries, serialQueue, sleep } from '../common/utils.js';
import { lite, yearStats, yearRange } from '../wrapped/stats.js';

const KEY = 'wrapped';
const PAGE = 50, BATCH = 5, GAP = 6000;
const KEEP = 4;                       // comptes × années gardés

const queue = serialQueue();          // deux onglets ouverts : un pas à la fois
let lastAt = 0, live = null, unsaved = 0;   // l'année en cours de lecture, écrite un pas sur cinq (les onglets écoutent le stockage)

async function load(id) {
  if (live?.id === id) return live.rec;
  const all = (await B.storage.local.get(KEY))[KEY] || {};
  live = { id, rec: all[id] || { at: 0, listed: false, cursor: '', trades: {} } };
  return live.rec;
}
async function save(id, rec) {
  const all = (await B.storage.local.get(KEY))[KEY] || {};
  await B.storage.local.set({ [KEY]: newestEntries({ ...all, [id]: { ...rec, at: Date.now() } }, KEEP) });
}

/** Une page de la liste. Reprise d'une année déjà lue : on s'arrête au premier trade connu. */
async function listStep(rec, year) {
  const [from, to] = yearRange(year);
  const page = await api.listTrades('Completed', PAGE, rec.cursor), rows = page?.data || [];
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

async function detailStep(rec, me, ids) {
  let limited = null;
  await eachLimit(ids, 3, async (id) => {
    if (limited) return;
    const x = rec.trades[id];
    try { x.d = lite(await api.getTradeOnce(id), me) || 0; }
    catch (e) { if ([400, 403, 404].includes(e?.status)) x.d = 0; else limited = e; }   // 0 : illisible, pas redemandé
  });
  if (limited) throw limited;
}

const progress = (rec) => {
  const all = Object.values(rec.trades);
  return { listed: rec.listed, total: all.length, read: all.filter(x => 'd' in x).length };
};

/** `fresh` : l'ouverture de la page, qui relit le début de la liste (les trades faits depuis). */
export const wrappedStep = (me, year, fresh = false) => queue(async () => {
  const id = `${me}:${year}`, rec = await load(id);
  if (fresh) { rec.listed = false; rec.cursor = ''; }
  let wait = 0, error = '';
  try {
    if (!rec.listed) await listStep(rec, year);
    else {
      const todo = Object.keys(rec.trades).filter(k => !('d' in rec.trades[k])).slice(0, BATCH);
      if (todo.length) {
        await sleep(Math.max(0, lastAt + GAP - Date.now()));
        lastAt = Date.now();
        await detailStep(rec, me, todo);
      }
    }
  } catch (e) {
    wait = Math.min(120, Math.max(10, Number(e?.retryAfter) || 0));
    error = e?.isRate ? 'rate' : e?.isAuth ? 'auth' : 'network';
  }
  const now = progress(rec);
  if (++unsaved >= 5 || error || (now.listed && now.read === now.total)) { unsaved = 0; await save(id, rec); }
  return { ...now, wait, error };
});

/** Les chiffres et les adresses des images : ce que la page dessine. */
export async function wrappedData(me, year, settings) {
  const rec = await load(`${me}:${year}`);
  const trades = Object.entries(rec.trades).map(([id, x]) => ({ id: Number(id), at: x.at, partner: { id: x.p[0], name: x.p[1] }, d: x.d || null }));
  const cat = await safe(() => getCatalog(settings), null);
  const s = yearStats({ trades, cat, portfolio: await getPortfolio(), year, keep: settings.projectedKeep ?? 50 });
  // Des trades encore à lire : « le meilleur » de la moitié de l'année n'en est pas un.
  if (Object.values(rec.trades).some(x => !('d' in x))) Object.assign(s, { partial: true, best: null, star: null, gone: null, winRate: null, style: null });

  const items = [...(s.best ? [...s.best.give, ...s.best.get] : []), s.star, s.gone].filter(Boolean);
  const [urls, heads, avatar, profile] = await Promise.all([
    safe(() => resolveThumbs(items.map(i => i.thumbs)), []),
    safe(() => api.getUserHeadshots(s.top.map(p => p.id)), {}),
    safe(() => api.avatarThumbnail(me, 'avatar'), null),
    safe(() => api.getUserProfile(me), null)
  ]);
  items.forEach((i, k) => { i.img = urls?.[k] || ''; delete i.thumbs; });
  s.top.forEach(p => { p.img = heads?.[p.id] || ''; });
  safe(flushThumbs);
  return { ...s, me: { id: me, name: profile?.name || '', created: profile?.created || 0, img: avatar?.imageUrl || '' } };
}
