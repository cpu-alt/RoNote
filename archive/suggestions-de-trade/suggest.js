/**
 * ==========================================================================
 *  SUGGESTIONS DE TRADE (1er déc.)
 * --------------------------------------------------------------------------
 *  Dans l'éditeur de trade (popup/counter.js), « Suggérer » compose un trade
 *  à partir des deux inventaires déjà chargés, selon une configuration :
 *    - la fourchette de gain voulue (en % de ce que tu donnes) ;
 *    - le style : peu importe, upgrade (tu reçois moins d'objets que tu n'en
 *      donnes), downgrade (tu en reçois plus) ;
 *    - le nombre d'objets par côté (4 au plus, la limite de Roblox) ;
 *    - les projected acceptés ou non, et une value minimum par objet.
 *  Rien ne part : la suggestion remplit l'éditeur, on la vérifie et on
 *  l'envoie (ou « Autre » pour la suivante). Aucune requête réseau ici.
 *
 *  Type « Écouler un projected » : tu choisis tes projecteds et ta marge de perte
 *  (« je suis prêt à perdre entre 5 et 20 % »). Le projected part de ton côté à
 *  son PRIX RÉEL, jamais à son RAP gonflé : le prix que tu fixes, sinon
 *  l'estimation de Neuronal (Lowball/Fair/Max), sinon une vraie value
 *  Rolimon's. Sans prix réel connu, l'item n'est pas proposé.
 *
 *  La recherche : les meilleurs objets de chaque côté (par value), toutes
 *  leurs combinaisons jusqu'à la taille permise, puis pour chaque côté reçu
 *  les côtés donnés dont la somme tombe dans la fourchette (recherche
 *  dichotomique sur les sommes triées). Classées par écart à la cible.
 * ==========================================================================
 */

export const PRESET_MAX = 8;

/** Les configurations toujours là (non modifiables) ; les tiennes viennent après. */
export const BUILTIN_PRESETS = [
  { id: 'balanced', name: 'Équilibré', min: 0, max: 10, style: 'any', give: 4, get: 4, projected: false, minValue: 0 },
  { id: 'upgrade', name: 'Upgrade', min: 0, max: 15, style: 'upgrade', give: 4, get: 2, projected: false, minValue: 0 },
  { id: 'downgrade', name: 'Downgrade', min: 0, max: 15, style: 'downgrade', give: 2, get: 4, projected: false, minValue: 0 }
];

const STYLES = ['any', 'upgrade', 'downgrade'];
const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

/** Une configuration lue des réglages (ou d'un import), bornée. */
export function normalizePreset(p, n = 0) {
  const min = int(p?.min, -50, 200, 0), max = int(p?.max, -50, 300, 10);
  const lossMin = int(p?.lossMin, 0, 95, 0), lossMax = int(p?.lossMax, 0, 95, 20);
  return {
    kind: p?.kind === 'projected' ? 'projected' : 'trade',
    items: (Array.isArray(p?.items) ? p.items : []).filter(x => Number(x?.id) > 0).slice(0, PRESET_MAX)
      .map(x => ({ id: Math.floor(Number(x.id)), name: String(x.name || '').slice(0, 40), price: int(x.price, 0, 1e10, 0) })),
    lossMin: Math.min(lossMin, lossMax), lossMax: Math.max(lossMin, lossMax),
    id: /^[\w-]{1,24}$/.test(String(p?.id || '')) ? String(p.id) : 'p' + n,
    name: String(p?.name || '').trim().slice(0, 30) || 'Config ' + (n + 1),
    min: Math.min(min, max), max: Math.max(min, max),
    style: STYLES.includes(p?.style) ? p.style : 'any',
    give: int(p?.give, 1, 4, 4), get: int(p?.get, 1, 4, 4),
    projected: p?.projected === true,
    minValue: int(p?.minValue, 0, 1e9, 0)
  };
}

export const presetsOf = (settings) => [...BUILTIN_PRESETS, ...(Array.isArray(settings?.tradePresets) ? settings.tradePresets : [])
  .slice(0, PRESET_MAX).map(normalizePreset)];

const POOL = 22;   // objets gardés par côté : C(22,4) = 7 315 combinaisons au plus, quelques ms

/** Toutes les combinaisons de 1 à k objets de `pool` : [{ items, sum }]. */
function combos(pool, k, fixed, fixedSum) {
  const out = [];
  const walk = (start, picked, sum) => {
    if (picked.length) out.push({ items: [...fixed, ...picked], sum: fixedSum + sum });
    if (picked.length + fixed.length >= k) return;
    for (let i = start; i < pool.length; i++) { picked.push(pool[i]); walk(i + 1, picked, sum + pool[i].v); picked.pop(); }
  };
  if (fixed.length) out.push({ items: [...fixed], sum: fixedSum });
  walk(0, [], 0);
  return out;
}

/**
 * Les suggestions, la meilleure d'abord (12 au plus, sans doublon d'objets).
 * @param mine, theirs  les objets des inventaires de l'éditeur ({ uaid, value, rap, prudent, onHold, projected, unknown })
 * @param opts  { basis: 'value'|'rap'|'prudent', fixedGive: [], fixedGet: [] } : les objets déjà posés restent
 */
export function suggestTrades(mine, theirs, preset, { basis = 'value', fixedGive = [], fixedGet = [], prices = {} } = {}) {
  const p = normalizePreset(preset);
  if (p.kind === 'projected') return offloadTrades(mine, theirs, p, { basis, fixedGet, prices });
  const field = basis === 'rap' || basis === 'prudent' ? basis : 'value';
  const val = (i) => Number(i[field]) || 0;
  const usable = (i, fixed) => !fixed.some(f => String(f.uaid) === String(i.uaid)) && !i.onHold && !i.unknown
    && val(i) > 0 && val(i) >= p.minValue && (p.projected || !i.projected);
  const pool = (list, fixed) => (list || []).filter(i => usable(i, fixed)).map(i => ({ i, v: val(i) }))
    .sort((a, b) => b.v - a.v).slice(0, POOL);
  const fixedOf = (list) => list.map(i => ({ i, v: val(i) }));
  const fg = fixedOf(fixedGive), fr = fixedOf(fixedGet);
  const sumOf = (l) => l.reduce((s, x) => s + x.v, 0);
  const gives = combos(pool(mine, fixedGive), p.give, fg, sumOf(fg)).sort((a, b) => a.sum - b.sum);
  const gets = combos(pool(theirs, fixedGet), p.get, fr, sumOf(fr));
  const target = (p.min + p.max) / 2;

  const PER_GET = 3;   // par côté reçu, les côtés donnés les plus proches de la cible : sinon des millions avec 300 objets semblables
  const found = [];
  const fits = (g, giv) => giv.sum > 0 && (p.style !== 'upgrade' || g.items.length < giv.items.length)
    && (p.style !== 'downgrade' || g.items.length > giv.items.length);
  const firstAtLeast = (x) => { let a = 0, b = gives.length; while (a < b) { const m = (a + b) >> 1; if (gives[m].sum < x) a = m + 1; else b = m; } return a; };
  for (const g of gets) {
    // gain = (reçu - donné) / donné ∈ [min, max]  ⇔  donné ∈ [reçu / (1 + max), reçu / (1 + min)]
    const lo = g.sum / (1 + p.max / 100), hi = p.min <= -100 ? Infinity : g.sum / (1 + p.min / 100);
    // On part de la somme idéale (la cible) et on s'en écarte des deux côtés, dans la fourchette.
    let r = firstAtLeast(g.sum / (1 + target / 100)), l = r - 1, kept = 0, steps = 0;
    while (kept < PER_GET && steps++ < 400 && ((l >= 0 && gives[l].sum >= lo) || (r < gives.length && gives[r].sum <= hi))) {
      const left = l >= 0 && gives[l].sum >= lo ? gives[l] : null, right = r < gives.length && gives[r].sum <= hi ? gives[r] : null;
      const giv = !right || (left && g.sum / left.sum - 1 - target / 100 < 1 + target / 100 - g.sum / right.sum) ? (l--, left) : (r++, right);
      if (!fits(g, giv)) continue;
      const pct = ((g.sum - giv.sum) / giv.sum) * 100;
      found.push({ give: giv.items.map(x => x.i), get: g.items.map(x => x.i), giveValue: giv.sum, getValue: g.sum, pct,
        score: Math.abs(pct - target) + 0.6 * (giv.items.length + g.items.length) });
      kept++;
    }
  }
  found.sort((x, y) => x.score - y.score || y.getValue - x.getValue);
  // Des suggestions variées : pas deux fois le même objet reçu en tête de liste.
  const out = [], seen = new Set();
  for (const s of found) {
    const key = s.get.map(i => i.uaid).sort().join() + '|' + s.give.map(i => i.uaid).sort().join();
    const lead = String(s.get[0]?.uaid) + ':' + String(s.give[0]?.uaid);
    if (seen.has(key) || seen.has(lead)) continue;
    seen.add(key); seen.add(lead);
    out.push(s);
    if (out.length >= 12) break;
  }
  return out;
}

/** Le prix réel d'un projected : le tien, sinon l'estimation (Neuronal ou calcul local), sinon une vraie value Rolimon's. */
export function realPrice(manual, estimate, item) {
  if (Number(manual) > 0) return { price: Number(manual), source: 'manual' };
  if (Number(estimate?.fair) > 0) return { price: Number(estimate.fair), source: 'estimate' };
  if (item && !item.noValue && Number(item.value) > 0 && Number(item.value) < Number(item.rap || Infinity)) return { price: Number(item.value), source: 'value' };
  return { price: 0, source: null };
}

/**
 * « Écouler un projected » : un exemplaire de chaque projected choisi (pas en hold), seul de ton côté,
 * compté à son prix réel ; l'autre côté perd entre lossMin et lossMax % de ce prix. `prices` :
 * { assetId: prix réel } (calculé par l'éditeur avec realPrice). Le meilleur de tous les projecteds d'abord.
 */
function offloadTrades(mine, theirs, p, { basis, fixedGet, prices }) {
  const chosen = new Set(p.items.map(x => x.id));
  const copies = new Map();
  for (const i of mine || []) {
    const id = Number(i.assetId);
    if (i.projected && !i.onHold && id && (!chosen.size || chosen.has(id)) && !copies.has(id)) copies.set(id, i);
  }
  const all = [];
  const sub = { ...p, kind: 'trade', min: -p.lossMax, max: -p.lossMin, give: 1, style: 'any' };
  for (const [id, item] of copies) {
    const price = Number(prices?.[id]) || 0;
    if (!price) continue;
    const priced = { ...item, value: price, rap: price, prudent: price };
    for (const s of suggestTrades([], theirs, sub, { basis, fixedGive: [priced], fixedGet })) {
      all.push({ ...s, give: [item], offload: { id, name: item.name, price, loss: -s.pct } });
    }
  }
  return all.sort((x, y) => x.score - y.score || y.getValue - x.getValue).slice(0, 12);
}
