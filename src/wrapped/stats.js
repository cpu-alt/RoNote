/**
 * MON ANNÉE : LES CHIFFRES (module pur, tools/test-wrapped.mjs)
 *
 * Tout est compté aux values D'AUJOURD'HUI : Roblox ne dit pas ce que valait un item le jour du trade, et l'inventer
 * serait mentir. « Ton plus beau trade » est donc celui qui a le mieux vieilli, et la page l'écrit.
 */
import { resolveItem, netRobux, thumbKeysFor } from '../common/analysis.js';

export const yearRange = (y) => [new Date(y, 0, 1).getTime(), new Date(y + 1, 0, 1).getTime()];

/** Un trade réduit à ce qui sert ici. null : le détail ne dit pas quel côté est le mien. */
export function lite(detail, myId) {
  const offers = detail?.offers || [], mine = offers.find(o => Number(o.user?.id) === Number(myId));
  const theirs = offers.find(o => o !== mine);
  if (!mine || !theirs) return null;
  const side = (o) => ({ rx: o.robux || 0, it: (o.userAssets || []).map(i => [i.assetId || 0, i.bundleId || 0, i.name || '', i.recentAveragePrice || 0]) });
  return { give: side(mine), get: side(theirs) };
}

const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
const maxBy = (list, f) => list.reduce((b, x) => (b == null || f(x) > f(b) ? x : b), null);
const dayKey = (at) => { const d = new Date(at); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const nextDay = (at) => { const d = new Date(at); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); };

/**
 * @param trades     [{ id, at, partner: { id, name }, d: lite() | null }]
 * @param cat        le catalogue Rolimon's (ou null)
 * @param portfolio  la courbe du compte, [{ at, v }]
 * @param keep       ce que compte un projected sans value, en % de son RAP (réglage `projectedKeep`)
 */
export function yearStats({ trades, cat = null, portfolio = [], year, keep = 50 }) {
  const [from, to] = yearRange(year);
  const list = trades.filter(x => x.at >= from && x.at < to).sort((a, b) => a.at - b.at);

  const months = Array(12).fill(0), perDay = new Map(), partners = new Map();
  for (const x of list) {
    months[new Date(x.at).getMonth()]++;
    const k = dayKey(x.at);
    perDay.set(k, (perDay.get(k) || 0) + 1);
    if (x.partner?.id) {
      const w = partners.get(x.partner.id) || { id: x.partner.id, name: x.partner.name || '', n: 0 };
      w.n++; w.name ||= x.partner.name || '';
      partners.set(x.partner.id, w);
    }
  }
  const days = [...perDay].map(([at, n]) => ({ at, n }));
  let streak = 0, run = 0, prev = 0;
  for (const { at } of days) { run = prev && nextDay(prev) === at ? run + 1 : 1; prev = at; streak = Math.max(streak, run); }

  // --- les items, pour les trades dont le détail est lu ---
  const read = ([assetId, bundleId, name, rap]) => {
    const r = resolveItem({ assetId, bundleId, name }, cat);
    // Le RAP gardé avec le trade ne sert que si Rolimon's ne connaît pas l'item (limiteds UGC).
    const full = r.value || rap, soft = r.projected && r.noValue;
    return { key: r.bundleId ? 'b' + r.bundleId : 'a' + (r.legacyAssetId || r.assetId), name: r.name, worth: Math.round(soft ? full * keep / 100 : full), soft, thumbs: thumbKeysFor(r) };
  };
  const rated = [];
  for (const x of list) {
    if (!x.d) continue;
    const give = x.d.give.it.map(read), get = x.d.get.it.map(read);
    const g = sum(give, i => i.worth) + x.d.give.rx, r = sum(get, i => i.worth) + netRobux(x.d.get.rx);
    rated.push({ id: x.id, at: x.at, partner: x.partner, give, get, giveRobux: x.d.give.rx, getRobux: x.d.get.rx, g, r, net: r - g,
      pct: g > 0 ? (r - g) / g * 100 : 0, blind: [...give, ...get].some(i => !i.worth) });
  }
  const sure = rated.filter(x => !x.blind && x.g > 0 && x.r > 0);
  const best = maxBy(sure.filter(x => x.net > 0), x => x.net);
  const wins = sure.filter(x => x.pct > 1).length;

  const received = rated.flatMap(x => x.get.map(i => ({ ...i, at: x.at }))).filter(i => i.worth && !i.soft);
  const given = rated.flatMap(x => x.give.map(i => ({ ...i, at: x.at }))).filter(i => i.worth && !i.soft);
  const star = maxBy(received, i => i.worth);
  // Parti, et jamais revenu depuis dans un trade.
  const gone = maxBy(given.filter(i => i.key !== star?.key && !received.some(r => r.key === i.key && r.at >= i.at)), i => i.worth);

  // --- la courbe du compte : le dernier point d'avant l'année sert de départ ---
  const pts = portfolio.filter(p => p.v > 0).sort((a, b) => a.at - b.at);
  const inYear = pts.filter(p => p.at >= from && p.at < to), before = pts.filter(p => p.at < from).pop();
  const curve = [...(before && inYear.length ? [{ at: from, v: before.v }] : []), ...inYear.map(p => ({ at: p.at, v: p.v }))];
  const account = curve.length > 1 ? { curve: thin(curve, 160), start: curve[0].v, end: curve[curve.length - 1].v,
    from: curve[0].at, top: maxBy(curve, p => p.v) } : null;

  const top = [...partners.values()].sort((a, b) => b.n - a.n);
  const stats = {
    year, trades: list.length, read: rated.length, months, topMonth: list.length ? months.indexOf(Math.max(...months)) : -1,
    days, topDay: maxBy(days, d => d.n), streak, partners: top.length, top: top.slice(0, 3),
    items: sum(rated, x => x.give.length + x.get.length), moved: sum(rated, x => x.r),
    wins, sure: sure.length, winRate: sure.length ? Math.round(wins / sure.length * 100) : null, net: sum(sure, x => x.net),
    best, star, gone, account
  };
  return { ...stats, style: list.length ? styleOf(stats, rated) : null };
}

/** `n` points au plus, le premier, le dernier et le sommet toujours gardés. */
function thin(pts, n) {
  if (pts.length <= n) return pts;
  const top = maxBy(pts, p => p.v), step = (pts.length - 1) / (n - 1);
  const keep = new Set([top]);
  for (let i = 0; i < n; i++) keep.add(pts[Math.round(i * step)]);
  return pts.filter(p => keep.has(p));
}

/** Tous les styles, dans l'ordre où la roulette les fait défiler. */
export const STYLES = ['sniper', 'upgrader', 'downgrader', 'marathon', 'loyal', 'explorer', 'patient', 'balanced'];

/** Le style de trader : le premier trait vraiment marqué. `n` : le chiffre qui le prouve, montré avec. */
export function styleOf(s, rated) {
  const swaps = rated.filter(x => x.give.length && x.get.length), many = s.read >= 10;
  const up = swaps.filter(x => x.give.length > x.get.length).length, down = swaps.filter(x => x.give.length < x.get.length).length;
  const pct = (n) => Math.round(n / swaps.length * 100);
  if (many && s.sure >= 10 && s.winRate >= 70) return { id: 'sniper', n: s.winRate };
  if (s.trades >= 300) return { id: 'marathon', n: s.trades };
  if (many && up / swaps.length >= 0.5) return { id: 'upgrader', n: pct(up) };
  if (many && down / swaps.length >= 0.5) return { id: 'downgrader', n: pct(down) };
  if (s.trades >= 10 && s.top[0]?.n / s.trades >= 0.25) return { id: 'loyal', n: s.top[0].n };
  if (s.trades < 10) return { id: 'patient', n: s.trades };
  if (s.partners / s.trades >= 0.9) return { id: 'explorer', n: s.partners };
  return { id: 'balanced', n: s.trades };
}
