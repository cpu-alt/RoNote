/**
 * MON ANNÉE : LES STYLES
 *
 * Chaque style mesure un trait de l'année. `is` rend [mesure, seuil, chiffre montré] : sous le seuil, il n'est pas
 * retenu ; au-dessus, plus la mesure le dépasse, plus il passe devant. `w` départage : un trait rare vaut plus qu'un
 * trait courant. Les textes sont dans scenes.js (`styleText`).
 */
const share = (n, of) => (of ? n / of : 0);
const pct = (x) => Math.round(x * 100);
const part = (s, slots, min) => { const x = share(slots.reduce((a, b) => a + b, 0), s.trades); return [s.trades >= 20 ? x : 0, min, pct(x)]; };

const RULES = {
  sniper:     { w: 1.3, is: (s) => [s.sure >= 10 ? s.winRate : 0, 70, s.winRate] },
  upgrader:   { w: 1.1, is: (s, y) => [y.up, 0.45, pct(y.up)] },
  downgrader: { w: 1.1, is: (s, y) => [y.down, 0.45, pct(y.down)] },
  swapper:    { w: 1,   is: (s, y) => [y.duel, 0.4, pct(y.duel)] },
  stacker:    { w: 1.1, is: (s, y) => [y.size, 5.5, Math.round(y.size)] },
  grinder:    { w: 1.1, is: (s) => [s.trades, 300, s.trades] },
  daily:      { w: 1.1, is: (s) => [s.days.length, 180, s.days.length] },
  flipper:    { w: 1.2, is: (s, y) => [y.quick, 0.3, pct(y.quick)] },
  holder:     { w: 1,   is: (s, y) => [y.kept, 0.7, pct(y.kept)] },
  night:      { w: 1.1, is: (s) => part(s, s.hours.slice(0, 6), 0.25) },
  early:      { w: 1.1, is: (s) => part(s, s.hours.slice(6, 10), 0.25) },
  weekend:    { w: 1,   is: (s) => part(s, [s.week[0], s.week[6]], 0.45) },
  duo:        { w: 1,   is: (s) => { const n = s.top[0]?.n || 0; return [s.trades >= 10 ? share(n, s.trades) : 0, 0.25, n]; } },
  networker:  { w: 1,   is: (s) => [s.trades >= 20 ? share(s.partners, s.trades) : 0, 0.9, s.partners] },
  hightier:   { w: 1.3, is: (s) => [s.star?.price || 0, 1e6, s.star?.price || 0] },
  rares:      { w: 1.2, is: (s, y) => [y.rare, 0.15, y.rareN] },
  demand:     { w: 1,   is: (s, y) => [y.wanted, 0.5, pct(y.wanted)] },
  risk:       { w: 1,   is: (s, y) => [y.soft, 0.3, pct(y.soft)] },
  adder:      { w: 1,   is: (s, y) => [y.adds, 0.3, pct(y.adds)] },
  negotiator: { w: 1,   is: (s, y) => [y.asks, 0.3, pct(y.asks)] },
  growth:     { w: 1.2, is: (s) => { const a = s.account, x = a?.start ? a.end / a.start : 0; return [x, 1.5, pct(x - 1)]; } },
  comeback:   { w: 1.3, is: (s) => { const x = comeback(s.account); return [x, 1.4, pct(x - 1)]; } }
};
/** Quand aucun trait ne ressort. */
const PLAIN = (s) => ({ id: s.trades < 10 ? 'selective' : 'allround', n: s.trades });

export const STYLES = [...Object.keys(RULES), 'selective', 'allround'];

/** La plus belle remontée du compte après une chute d'au moins 20 % : fin / creux. 0 : pas de chute. */
function comeback(a) {
  if (!a) return 0;
  let high = 0, low = Infinity;
  for (const p of a.curve) {
    if (p.v > high && low === Infinity) high = p.v;
    if (p.v < high * 0.8) low = Math.min(low, p.v);
  }
  return low < Infinity && a.end >= high * 0.95 ? a.end / low : 0;
}

/** Ce que les détails des trades disent en plus, sur au moins dix trades. */
function habits(s, rated) {
  const y = { up: 0, down: 0, duel: 0, size: 0, quick: 0, kept: 0, rare: 0, rareN: 0, wanted: 0, soft: 0, adds: 0, asks: 0 };
  if (rated.length < 10) return y;
  const swaps = rated.filter(x => x.give.length && x.get.length), of = (f) => share(swaps.filter(f).length, swaps.length);
  y.up = of(x => x.give.length > x.get.length); y.down = of(x => x.give.length < x.get.length); y.duel = of(x => x.give.length === 1 && x.get.length === 1);
  y.size = share(rated.reduce((n, x) => n + x.give.length + x.get.length, 0), rated.length);
  y.adds = share(rated.filter(x => x.giveRobux > 0).length, rated.length); y.asks = share(rated.filter(x => x.getRobux > 0).length, rated.length);

  const got = rated.flatMap(x => x.get.map(i => ({ ...i, at: x.at }))), wait = new Map();
  y.rareN = got.filter(i => i.rare).length;
  y.rare = share(y.rareN, got.length); y.wanted = share(got.filter(i => i.demand >= 3).length, got.length); y.soft = share(got.filter(i => i.soft).length, got.length);
  // Reçu puis reparti : une copie rendue compte pour une reçue, la plus ancienne d'abord.
  let left = 0, quick = 0;
  for (const x of rated) {
    for (const i of x.give) { const since = wait.get(i.key)?.shift(); if (since != null) { left++; if (x.at - since < 864e5) quick++; } }
    for (const i of x.get) wait.set(i.key, [...(wait.get(i.key) || []), x.at]);
  }
  y.quick = share(quick, got.length); y.kept = share(got.length - left, got.length);
  return y;
}

/** Les styles retenus, le plus marqué d'abord, cinq au plus : [{ id, n }]. Jamais vide. */
export function stylesOf(s, rated) {
  const y = habits(s, rated);
  const won = Object.entries(RULES).map(([id, { w, is }]) => {
    const [x, min, n] = is(s, y);
    return { id, n, score: x >= min ? Math.min(2, x / min) * w : 0 };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
  const list = won.slice(0, 5).map(({ score, ...x }) => x);
  return list.length ? list : [PLAIN(s)];
}
