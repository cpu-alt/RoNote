/**
 * ==========================================================================
 *  BILAN DU MOIS : LES CHIFFRES
 * --------------------------------------------------------------------------
 *  Value gagnée sur les trades terminés, taux de victoire, meilleur trade,
 *  évolution du compte, offres reçues. La carte est dessinée par le Studio
 *  Flex (src/flex/cards.js, drawRecap).
 *
 *  Les chiffres viennent du journal (tout le journal, pas les 100 lignes du
 *  popup) et de la courbe Rolimon's du compte. Le journal garde de 100 à
 *  1 000 événements (Réglages) : un mois ancien peut donc être incomplet, ce
 *  que la carte ne prétend pas cacher. Ni pseudo ni identifiant de trade n'y
 *  figure.
 * ==========================================================================
 */

const DONE = new Set(['completed', 'outbound_accepted']);
const EVEN_BAND = 1;   // entre -1 % et +1 % : un trade égal

/** Premier et dernier instant d'un mois (heure locale). */
export const monthRange = (y, m) => [new Date(y, m, 1).getTime(), new Date(y, m + 1, 1).getTime()];

/** Les chiffres d'un mois. `wallet` : la courbe du compte, [{at, v, r, n}]. */
export function recapStats(history, wallet, y, m) {
  const [from, to] = monthRange(y, m);
  const inMonth = (h) => h.at >= from && h.at < to;
  const hist = (history || []).filter(inMonth);

  // Un trade peut apparaître deux fois (terminé vu des deux côtés) : une seule ligne par trade.
  const seen = new Set();
  const trades = [];
  for (const h of hist.sort((a, b) => a.at - b.at)) {
    if (!DONE.has(h.kind) || h.give == null || h.get == null) continue;
    if (h.tradeId && seen.has(h.tradeId)) continue;
    seen.add(h.tradeId);
    const pct = Number.isFinite(h.pct) ? h.pct : (h.give > 0 ? (h.get - h.give) / h.give * 100 : 0);
    trades.push({ at: h.at, net: h.get - h.give, pct, give: h.give, get: h.get });
  }
  const wins = trades.filter(x => x.pct > EVEN_BAND).length;
  const losses = trades.filter(x => x.pct < -EVEN_BAND).length;
  const best = trades.reduce((b, x) => (!b || x.net > b.net ? x : b), null);

  // La value du compte : dernier relevé avant le mois (ou premier du mois), puis dernier du mois.
  const pts = (wallet || []).filter(p => p.v > 0).sort((a, b) => a.at - b.at);
  const before = [...pts].reverse().find(p => p.at < from);
  const during = pts.filter(p => p.at >= from && p.at < to);
  const start = before || during[0] || null;
  const end = during[during.length - 1] || null;
  const curve = [...(before ? [before] : []), ...during];

  return {
    y, m, from, to,
    trades: trades.length, wins, losses, evens: trades.length - wins - losses,
    net: trades.reduce((s, x) => s + x.net, 0),
    winRate: trades.length ? Math.round(wins / trades.length * 100) : null,
    best: best && best.net > 0 ? best : null,
    received: hist.filter(h => h.kind === 'inbound' || h.kind === 'counter').length,
    accepted: hist.filter(h => h.kind === 'outbound_accepted').length,
    declined: hist.filter(h => h.kind === 'declined_by_me' || h.kind === 'outbound_declined').length,
    revals: hist.filter(h => h.kind === 'revalued').length,
    walletStart: start?.v || null,
    walletEnd: end?.v || null,
    curve: curve.map(p => ({ at: p.at, v: p.v }))
  };
}

/** Les mois qu'on peut afficher : du plus ancien relevé au mois en cours. */
export function recapMonths(history, wallet) {
  const ats = [...(history || []).map(h => h.at), ...(wallet || []).map(p => p.at)].filter(Number.isFinite);
  const now = new Date();
  const first = ats.length ? new Date(Math.min(...ats)) : now;
  const out = [];
  for (let d = new Date(now.getFullYear(), now.getMonth(), 1); d >= new Date(first.getFullYear(), first.getMonth(), 1) && out.length < 36;
    d = new Date(d.getFullYear(), d.getMonth() - 1, 1)) out.push([d.getFullYear(), d.getMonth()]);
  return out;
}
