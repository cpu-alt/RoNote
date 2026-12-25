/**
 * MON ANNÉE : LES TITRES
 *
 * Chaque titre mesure un trait de l'année. `is` rend [mesure, seuil, chiffre montré, item] : sous le seuil, le titre n'est
 * pas gagné ; au-dessus, plus la mesure le dépasse, plus il passe devant. `w` départage : un trait rare vaut plus qu'un
 * trait courant. Les textes sont dans scenes.js (`styleText`).
 */
const share = (n, of) => (of ? n / of : 0);
const pct = (x) => Math.round(x * 100);

const RULES = {
  untouchable: { w: 1.5, is: (s) => [s.sure >= 20 ? s.winRate : 0, 90, s.winRate] },
  sniper:      { w: 1.1, is: (s) => [s.sure >= 10 ? s.winRate : 0, 70, s.winRate] },
  generous:    { w: 1,   is: (s) => [s.sure >= 10 ? 100 - s.winRate : 0, 68, 100 - s.winRate] },
  upgrader:    { w: 1,   is: (s, y) => [y.up, 0.5, pct(y.up)] },
  downgrader:  { w: 1,   is: (s, y) => [y.down, 0.45, pct(y.down)] },
  duelist:     { w: 1,   is: (s, y) => [y.duel, 0.4, pct(y.duel)] },
  mover:       { w: 1.1, is: (s, y) => [y.size, 5.5, Math.round(y.size)] },
  machine:     { w: 1.5, is: (s) => [s.trades, 1000, s.trades] },
  marathon:    { w: 1,   is: (s) => [s.trades < 1000 ? s.trades : 0, 300, s.trades] },
  metronome:   { w: 1.2, is: (s) => [s.days.length, 180, s.days.length] },
  unstoppable: { w: 1.1, is: (s) => [s.streak, 14, s.streak] },
  sprinter:    { w: 1.1, is: (s) => [s.topDay?.n || 0, 20, s.topDay?.n || 0] },
  comet:       { w: 1,   is: (s) => { const x = share(Math.max(...s.months), s.trades); return [s.trades >= 20 ? x : 0, 0.4, pct(x)]; } },
  night:       { w: 1.2, is: (s) => { const x = share(s.hours.slice(0, 6).reduce((a, b) => a + b, 0), s.trades); return [s.trades >= 20 ? x : 0, 0.25, pct(x)]; } },
  early:       { w: 1.2, is: (s) => { const x = share(s.hours.slice(6, 10).reduce((a, b) => a + b, 0), s.trades); return [s.trades >= 20 ? x : 0, 0.25, pct(x)]; } },
  weekend:     { w: 1,   is: (s) => { const x = share(s.week[0] + s.week[6], s.trades); return [s.trades >= 20 ? x : 0, 0.45, pct(x)]; } },
  loyal:       { w: 1.1, is: (s) => { const n = s.top[0]?.n || 0; return [s.trades >= 10 ? share(n, s.trades) : 0, 0.25, n]; } },
  explorer:    { w: 1,   is: (s) => [s.trades >= 20 ? share(s.partners, s.trades) : 0, 0.92, s.partners] },
  flipper:     { w: 1.2, is: (s, y) => [y.quick, 0.3, pct(y.quick)] },
  collector:   { w: 1,   is: (s, y) => [y.kept, 0.7, pct(y.kept)] },
  devotee:     { w: 1.1, is: (s, y) => [s.read >= 10 && s.regular ? share(s.regular.n, s.read) : 0, 0.3, s.regular?.n || 0, s.regular?.item.name] },
  whale:       { w: 1.4, is: (s) => [s.star?.worth || 0, 1e6, s.star?.worth || 0] },
  rare:        { w: 1.3, is: (s, y) => [y.rare, 0.15, y.rareN] },
  curator:     { w: 1,   is: (s, y) => [y.wanted, 0.5, pct(y.wanted)] },
  daredevil:   { w: 1.1, is: (s, y) => [y.soft, 0.3, pct(y.soft)] },
  banker:      { w: 1.1, is: (s, y) => [y.adds, 0.3, pct(y.adds)] },
  negotiator:  { w: 1.1, is: (s, y) => [y.asks, 0.3, pct(y.asks)] },
  rocket:      { w: 1.3, is: (s) => { const a = s.account, x = a?.start ? a.end / a.start : 0; return [x, 1.6, pct(x - 1)]; } },
  phoenix:     { w: 1.4, is: (s) => { const x = comeback(s.account); return [x, 1.4, pct(x - 1)]; } }
};
/** Quand aucun trait ne ressort. */
const PLAIN = (s) => ({ id: s.trades < 10 ? 'patient' : 'balanced', n: s.trades });

/** Tous les titres : la roue les fait défiler. */
export const STYLES = [...Object.keys(RULES), 'patient', 'balanced'];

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

/** Les titres gagnés, le plus marqué d'abord, cinq au plus : [{ id, n, item? }]. Jamais vide. */
export function stylesOf(s, rated) {
  const y = habits(s, rated);
  const won = Object.entries(RULES).map(([id, { w, is }]) => {
    const [x, min, n, item] = is(s, y);
    return { id, n, ...(item ? { item } : {}), score: x >= min ? Math.min(2, x / min) * w : 0 };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
  // « L'Intouchable » dit déjà « Le Sniper ».
  const list = won.filter(x => x.id !== 'sniper' || !won.some(o => o.id === 'untouchable')).slice(0, 5).map(({ score, ...x }) => x);
  return list.length ? list : [PLAIN(s)];
}
