/**
 * MON ANNÉE : LES CHIFFRES (module pur, tools/test-wrapped.mjs)
 *
 * Roblox ne dit pas ce que valait un item le jour du trade ; la page Rolimon's de l'item, si (`px`, lu par
 * background/wrapped.js). Un trade dont tous les items qui comptent ont leur prix du jour est jugé dessus (`dated`) ;
 * les autres le sont aux values d'aujourd'hui, et la page dit toujours lequel des deux elle montre.
 */
import { resolveItem, netRobux, thumbKeysFor } from '../common/analysis.js';
import { stylesOf } from './styles.js';

export const yearRange = (y) => [new Date(y, 0, 1).getTime(), new Date(y + 1, 0, 1).getTime()];

/** Un trade réduit à ce qui sert ici. null : le détail ne dit pas quel côté est le mien. */
export function lite(detail, myId) {
  const offers = detail?.offers || [], mine = offers.find(o => Number(o.user?.id) === Number(myId));
  const theirs = offers.find(o => o !== mine);
  if (!mine || !theirs) return null;
  const side = (o) => ({ rx: o.robux || 0, it: (o.userAssets || []).map(i => [i.assetId || 0, i.bundleId || 0, i.name || '', i.recentAveragePrice || 0, Number(i.serialNumber) || 0, i.stock || 0]) });
  return { give: side(mine), get: side(theirs) };
}

const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
const maxBy = (list, f) => list.reduce((b, x) => (b == null || f(x) > f(b) ? x : b), null);
const median = (l) => { const x = [...l].sort((a, b) => a - b); return x[x.length >> 1] || 0; };
const top = (list, f, n) => [...list].sort((a, b) => f(b) - f(a)).slice(0, n);
const MINOR = 0.04;          // un item sous 4 % de son côté ne change pas le verdict : sa value d'aujourd'hui suffit

/**
 * Le prix d'un item à une date, d'après ses relevés [[ms, value, rap]] triés. 0 : on ne sait pas. Sans value, c'est son
 * RAP, mais ramené à son niveau habituel s'il était gonflé ce jour-là (un projected ne vaut pas son RAP).
 */
export function priceAt(points, at) {
  if (!points?.length || at < points[0][0] - 45 * 864e5) return 0;
  let i = 0;
  while (i + 1 < points.length && points[i + 1][0] <= at) i++;
  const [, v, r] = points[i], usual = median(points.map(p => p[2]).filter(Boolean));
  return v || (usual && r > usual * 1.5 ? usual : r);
}

/** 69, 1337, 777… */
export const funSerial = (n) => [67, 69, 404, 420, 1234, 1337, 6969].includes(n) || /^(\d)\1{2,}$/.test(String(n));

const dayKey = (at) => { const d = new Date(at); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const nextDay = (at) => { const d = new Date(at); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); };

/**
 * @param trades     [{ id, at, partner: { id, name }, d: lite() | null }]
 * @param cat        le catalogue Rolimon's (ou null)
 * @param portfolio  la courbe du compte, [{ at, v }]
 * @param px         { page Rolimon's: relevés | 0 } (0 : pas d'historique)
 * @param keep       ce que compte un projected sans value, en % de son RAP (réglage `projectedKeep`)
 * @param owned      l'inventaire d'aujourd'hui (api.getTradableItems) : ce qui a été acheté n'est dans aucun trade
 * @param bought     mes achats en Robux, [[ms, assetId, bundleId, nom]] : même ce qui a été revendu depuis
 */
export function yearStats({ trades, cat = null, portfolio = [], year, keep = 50, px = {}, owned = [], bought = [] }) {
  const [from, to] = yearRange(year);
  const list = trades.filter(x => x.at >= from && x.at < to).sort((a, b) => a.at - b.at);

  const months = Array(12).fill(0), hours = Array(24).fill(0), week = Array(7).fill(0), perDay = new Map(), partners = new Map();
  for (const x of list) {
    const when = new Date(x.at);
    months[when.getMonth()]++; hours[when.getHours()]++; week[when.getDay()]++;
    const k = dayKey(x.at);
    perDay.set(k, (perDay.get(k) || 0) + 1);
    if (x.partner?.id) {
      const w = partners.get(x.partner.id) || { id: x.partner.id, name: x.partner.name || '', n: 0 };
      w.n++; w.name ||= x.partner.name || '';
      partners.set(x.partner.id, w);
    }
  }
  const days = [...perDay].map(([at, n]) => ({ at, n }));
  let streak = 0, run = 0, prev = 0, pause = 0;
  for (const { at } of days) { if (prev) pause = Math.max(pause, Math.round((at - prev) / 864e5) - 1); run = prev && nextDay(prev) === at ? run + 1 : 1; prev = at; streak = Math.max(streak, run); }

  // --- les items, pour les trades dont le détail est lu ---
  const read = (at) => ([assetId, bundleId, name, rap, serial = 0, stock = 0]) => {
    const r = resolveItem({ assetId, bundleId, name }, cat);
    // Le RAP gardé avec le trade ne sert que si Rolimon's ne connaît pas l'item (limiteds UGC).
    const full = r.value || rap, pid = r.legacyAssetId || r.assetId || r.bundleId, listed = !!(cat?.assets?.[pid] || cat?.bundles?.[pid]);
    // `soft` : un prix à ne pas croire sur parole, un projected sans value ou un limited que Rolimon's ne suit pas.
    const soft = r.noValue && (r.projected || (!!cat?.ready && !listed));   // Rolimon's coupé : tout est au RAP, rien n'est écarté
    const day = Math.round(priceAt(px[pid], at));
    return { price: day || Math.round(full), known: day > 0, cap: Math.max(full, r.rap), key: r.bundleId ? 'b' + r.bundleId : 'a' + (r.legacyAssetId || r.assetId), name: r.name, serial, stock, worth: Math.round(soft ? full * keep / 100 : full), day, pid: listed ? pid : 0, soft, rare: r.rare, demand: r.demand, thumbs: thumbKeysFor(r) };
  };
  const rated = [];
  for (const x of list) {
    if (!x.d) continue;
    const give = x.d.give.it.map(read(x.at)), get = x.d.get.it.map(read(x.at));
    const g = sum(give, i => i.worth) + x.d.give.rx, r = sum(get, i => i.worth) + netRobux(x.d.get.rx);
    // Les items qui comptent, et ceux dont il manque le prix du jour.
    const heavy = [...give.filter(i => i.worth >= g * MINOR), ...get.filter(i => i.worth >= r * MINOR)], missing = heavy.filter(i => !i.day);
    const dated = heavy.length > 0 && !missing.length, now = r - g;
    if (dated) for (const i of [...give, ...get]) i.day ||= i.worth;
    const dg = dated ? sum(give, i => i.day) + x.d.give.rx : g, dr = dated ? sum(get, i => i.day) + netRobux(x.d.get.rx) : r;
    rated.push({ id: x.id, at: x.at, partner: x.partner, give, get, giveRobux: x.d.give.rx, getRobux: x.d.get.rx, g: dg, r: dr, net: dr - dg, now, dated,
      need: missing.map(i => i.pid).filter(id => id && !(id in px)), pct: dg > 0 ? (dr - dg) / dg * 100 : 0, blind: [...give, ...get].some(i => !i.worth) });
  }
  // Un trade se juge seulement si chaque côté a au moins un item, tous avec un prix.
  const sure = rated.filter(x => !x.blind && x.give.length && x.get.length && x.g > 0 && x.r > 0);
  // Pour un titre de « plus beau », rien qui tienne surtout à des prix douteux.
  const firm = sure.filter(x => sum([...x.give, ...x.get].filter(i => i.soft), i => i.worth) <= 0.2 * Math.min(x.g, x.r));
  const gains = firm.filter(x => x.net > 0), losses = firm.filter(x => x.net < 0);
  const best = maxBy(gains, x => x.net), worst = maxBy(losses, x => -x.net), huge = maxBy(firm, x => x.g + x.r);
  const wins = sure.filter(x => x.pct > 1).length;

  const received = rated.flatMap(x => x.get.map(i => ({ ...i, at: x.at }))).filter(i => i.worth && !i.soft);
  const given = rated.flatMap(x => x.give.map(i => ({ ...i, at: x.at }))).filter(i => i.worth && !i.soft);
  // Tout ce que j'ai eu dans l'année : reçu, donné (il fallait bien l'avoir), acheté, ou toujours là. Chacun à son prix de ce jour-là.
  const now = Date.now(), firmly = (l) => l.filter(i => i.worth && !i.soft);
  const buys = bought.filter(b => b[0] >= from && b[0] < to).map(([at, ...b]) => ({ ...read(at)([...b, 0]), at, how: 'buy' }));
  const still = now < to ? owned.map(o => ({ ...read(now)([o.assetId, o.bundleId, o.name, o.recentAveragePrice]), at: now, how: 'own' })) : [];
  const held = [...received.map(i => ({ ...i, how: 'got' })), ...firmly(buys), ...given.map(i => ({ ...i, how: 'gave' })), ...firmly(still)];
  const best1 = new Map();
  for (const i of held) if (!(best1.get(i.key)?.price >= i.price)) best1.set(i.key, i);
  const vault = { n: new Set([...rated.flatMap(x => [...x.get, ...x.give]), ...buys, ...still].map(i => i.key)).size, list: top([...best1.values()], i => i.price, 7) }, star = vault.list[0] || null;
  // Les serials reçus : le plus petit, et un numéro qui fait sourire.
  const numbered = rated.flatMap(x => x.get.filter(i => i.serial > 0).map(i => ({ ...i, at: x.at }))), low = maxBy(numbered, i => -i.serial);
  const serials = low && { low, fun: numbered.find(i => i.key + i.serial !== low.key + low.serial && funSerial(i.serial)) || null, small: new Set(numbered.filter(i => i.serial < 100).map(i => i.key + i.serial)).size };

  // L'habitué : l'item passé le plus souvent entre tes mains. L'éclair : reçu, puis reparti le plus vite.
  const seen = new Map(), since = new Map();
  for (const x of rated) for (const i of [...x.give, ...x.get]) { const e = seen.get(i.key) || { item: i, n: 0 }; e.n++; seen.set(i.key, e); }
  const often = maxBy([...seen.values()], e => e.n), regular = often?.n > 2 ? { item: { ...often.item }, n: often.n } : null;
  let flash = null;
  for (const x of rated) {
    for (const i of x.give) {
      const got = since.get(i.key);
      if (got && x.at > got && i.key !== regular?.item.key && (!flash || x.at - got < flash.ms)) flash = { item: { ...i }, ms: x.at - got };
      since.delete(i.key);
    }
    for (const i of x.get) since.set(i.key, x.at);
  }
  const inTrades = { given: sum(rated, x => x.giveRobux), got: sum(rated, x => x.getRobux), tax: sum(rated, x => x.getRobux - netRobux(x.getRobux)) };

  // Les prix du jour à aller chercher : d'abord ceux des finalistes, puis ceux des plus gros items de l'année (un trade
  // sous-estimé aujourd'hui, parce que l'item a baissé depuis, peut alors remonter).
  const finalists = [...top(gains, x => x.net, 6), ...top(losses, x => -x.net, 4), ...top(firm, x => x.g + x.r, 3)];
  const heaviest = top(firm, x => x.g + x.r, 60);
  // Les plus gros items passés entre tes mains : un item tombé de 450k à 300k n'est grand qu'à son prix d'alors.
  const biggest = top(held.filter(i => i.how !== 'own' && i.pid), i => i.cap, 40).filter(i => !(i.pid in px)).map(i => i.pid), first = new Set(top(held.filter(i => i.how !== 'own' && i.pid), i => i.cap, 12).map(i => i.pid));
  const need = [...new Set([...biggest.filter(k => first.has(k)), ...finalists.flatMap(x => x.need), ...biggest, ...heaviest.flatMap(x => x.need)])];
  const settled = finalists.every(x => !x.need.length) && !biggest.some(k => first.has(k));

  // --- la courbe du compte : le dernier point d'avant l'année sert de départ ---
  const pts = portfolio.filter(p => p.v > 0).sort((a, b) => a.at - b.at);
  const inYear = pts.filter(p => p.at >= from && p.at < to), before = pts.filter(p => p.at < from).pop();
  const curve = [...(before && inYear.length ? [{ at: from, v: before.v }] : []), ...inYear.map(p => ({ at: p.at, v: p.v }))];
  const account = curve.length > 1 ? { curve: thin(curve, 160), start: curve[0].v, end: curve[curve.length - 1].v,
    from: curve[0].at, top: maxBy(curve, p => p.v) } : null;

  const mates = [...partners.values()].sort((a, b) => b.n - a.n);
  const stats = {
    year, trades: list.length, read: rated.length, months, topMonth: list.length ? months.indexOf(Math.max(...months)) : -1,
    hours, week, pause, days, topDay: maxBy(days, d => d.n), streak, partners: mates.length, top: mates.slice(0, 3), crowd: mates.slice(0, 40), again: mates.filter(m => m.n > 1).length,
    items: sum(rated, x => x.give.length + x.get.length), moved: sum(rated, x => x.r),
    wins, sure: sure.length, winRate: sure.length ? Math.round(wins / sure.length * 100) : null, net: sum(sure, x => x.net),
    best, worst, huge, need, settled, star, vault, serials, regular, flash, inTrades, account, biggest: Math.max(0, ...rated.map(x => x.give.length + x.get.length))
  };
  const styles = list.length ? stylesOf(stats, rated) : [];
  return { ...stats, styles, style: styles[0] || null };
}

/**
 * Les Robux des douze derniers mois, d'après le résumé des transactions de Roblox. Une ligne inconnue ou à zéro n'est
 * pas montrée. `like` : le même montant dépensé, en limiteds que tout le monde connaît.
 */
export function robuxYear(tx, cat) {
  if (!tx) return null;
  const v = (k) => Math.abs(Number(tx[k]) || 0);
  const out = [['buy', v('purchasesTotal')], ['trade', v('tradeSystemCostsTotal')], ['ads', v('adSpendTotal')], ['group', v('individualToGroupTotal')]];
  const inn = [['bought', v('currencyPurchasesTotal')], ['sale', v('salesTotal')], ['trade', v('tradeSystemEarningsTotal')], ['premium', v('premiumStipendsTotal') + v('subscriptionsTotal')], ['group', v('groupPayoutsTotal')], ['affiliate', v('affiliateSalesTotal') + v('premiumPayoutsTotal')]];
  const spent = v('outgoingRobuxTotal') || sum(out, x => x[1]), earned = v('incomingRobuxTotal') || sum(inn, x => x[1]);
  if (!spent && !earned) return null;
  const clean = (l) => l.filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const known = [1365767, 1029025, 11748356, 1235488, 20573078, 48545806, 21070012].map(id => resolveItem({ assetId: id }, cat))
    .filter(i => i.value > 0 && spent / i.value >= 1.5).sort((a, b) => b.value - a.value)[0];
  return { spent, earned, out: clean(out), inn: clean(inn), like: known ? { name: known.name, n: Math.floor(spent / known.value), thumbs: thumbKeysFor(known) } : null };
}

/** Ce que Rolimon's publie sur le joueur. Les annonces et le rang sont ceux de toujours ; un badge a sa date. */
export function roliYear(info, year) {
  if (!info || !(info.ads || info.rank || info.badges?.length)) return null;
  const [from, to] = yearRange(year);
  return { ads: info.ads, rank: info.rank, total: info.badges.length, badges: info.badges.filter(b => b.at >= from && b.at < to).sort((a, b) => b.at - a.at) };
}

/** `n` points au plus, le premier, le dernier et le sommet toujours gardés. */
function thin(pts, n) {
  if (pts.length <= n) return pts;
  const top = maxBy(pts, p => p.v), step = (pts.length - 1) / (n - 1);
  const keep = new Set([top]);
  for (let i = 0; i < n; i++) keep.add(pts[Math.round(i * step)]);
  return pts.filter(p => keep.has(p));
}
