/**
 * ==========================================================================
 *  LA BORDURE DE LA CARTE (11 déc.)
 * --------------------------------------------------------------------------
 *  Le fin liseré intérieur de la carte (10 px du bord, coins de 30), en
 *  plusieurs styles et trois épaisseurs. Une première version posait de gros
 *  cadres (Chroma épais, carte à collectionner…) : MYd les trouvait « gros,
 *  moches » ; il voulait « une petite bordure agréable », la bordure de base,
 *  mais qu'on puisse modifier.
 *
 *  Le Studio la trace sur l'image finie (render, flex.js) ; les cartes ne la
 *  dessinent plus elles-mêmes. Tout est une fonction de `tt` ∈ [0, 1[ qui
 *  boucle exactement ; l'image fixe est prise à `tt` = 0.
 * ==========================================================================
 */
const TAU = Math.PI * 2;

/** Dans l'ordre du panneau. `moves` : la bordure s'anime (l'aperçu tourne alors en boucle). */
export const EDGES = [
  { id: 'tone', name: 'Résultat' },
  { id: 'glass', name: 'Verre' },
  { id: 'gold', name: 'Or' },
  { id: 'chroma', name: 'Chroma', moves: true },
  { id: 'spark', name: 'Éclat', moves: true },
  { id: 'none', name: 'Aucune' }
];
/** L'épaisseur, en pixels d'une carte de 1200 de large ; « normale » est celle d'avant. */
export const EDGE_W = { thin: 1.25, normal: 2, bold: 3.25 };
export const edgeOf = (id) => EDGES.find(e => e.id === id) || EDGES[0];

const hex = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
const perimeter = (w, h, r) => 2 * (w + h) - (8 - TAU) * r;

/**
 * Trace la bordure `id` sur le rectangle arrondi (x, y, w, h, r), d'épaisseur `lw` (en pixels du canvas).
 * `tone` : la couleur du résultat (vert, rouge, gris).
 */
export function strokeEdge(g, { x, y, w, h, r }, lw, tt, id, tone = '#3d8eff') {
  if (id === 'none' || lw <= 0) return;
  g.save();
  g.lineWidth = lw;
  const path = () => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const diag = (stops) => { const f = g.createLinearGradient(x, y, x + w, y + h); stops.forEach(([p, c]) => f.addColorStop(p, c)); return f; };
  if (id === 'glass') {
    g.strokeStyle = diag([[0, 'rgba(255,255,255,.6)'], [0.5, 'rgba(255,255,255,.14)'], [1, 'rgba(255,255,255,.4)']]);
    path(); g.stroke();
  } else if (id === 'gold') {
    g.strokeStyle = diag([[0, '#f7e3a1'], [0.3, '#b08a2e'], [0.55, '#fff3c9'], [0.8, '#9c7a26'], [1, '#f3d98b']]);
    path(); g.stroke();
  } else if (id === 'chroma') {
    // Un arc-en-ciel discret qui tourne d'un tour par boucle (tt % 1 : t = 1 retombe pile sur t = 0).
    const f = g.createConicGradient((tt % 1) * TAU, x + w / 2, y + h / 2);
    for (let i = 0; i <= 12; i++) f.addColorStop(i / 12, `hsla(${i * 30},90%,70%,.95)`);
    g.strokeStyle = f; path(); g.stroke();
  } else if (id === 'spark') {
    // Le liseré du résultat, plus doux, et une comète de lumière qui en fait le tour une fois par boucle.
    g.strokeStyle = hex(tone, 0.4); path(); g.stroke();
    const P = perimeter(w, h, r);
    g.setLineDash([P * 0.14, P * 0.86]); g.lineDashOffset = -(tt % 1) * P;
    g.lineCap = 'round'; g.lineWidth = lw * 1.4;
    g.shadowColor = tone; g.shadowBlur = lw * 6;
    g.strokeStyle = 'rgba(255,255,255,.95)'; path(); g.stroke();
  } else {
    g.strokeStyle = diag([[0, hex(tone, 0.95)], [0.5, hex(tone, 0.2)], [1, hex(tone, 0.55)]]);
    path(); g.stroke();
  }
  g.restore();
}

/** La bordure à sa place sur une carte : 10 px du bord, coins de 30, en unités d'une carte de `cardW` de large. */
export function cardEdge(out, cardW, tt, id, width, tone) {
  if (!(cardW > 0)) return;                          // la carte n'est pas encore dessinée (le fond arrive avant elle)
  const u = out.width / cardW;
  strokeEdge(out.getContext('2d'), { x: 10 * u, y: 10 * u, w: out.width - 20 * u, h: out.height - 20 * u, r: 30 * u }, (EDGE_W[width] || EDGE_W.normal) * u, tt, id, tone);
}
