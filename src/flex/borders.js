/**
 * ==========================================================================
 *  LA BORDURE DE LA CARTE (11 déc.)
 * --------------------------------------------------------------------------
 *  Le fin liseré intérieur de la carte (10 px du bord, coins de 30), en
 *  plusieurs styles et trois épaisseurs. Une première version posait de gros
 *  cadres : MYd les trouvait « gros, moches » ; il voulait « une petite
 *  bordure agréable », puis « que ça soit vraiment waouh ». Le trait reste
 *  fin ; ce qui impressionne, c'est la lumière :
 *    - chaque style a sa matière (lueur douce, double filet de verre, or poli,
 *      irisé qui change avec la lumière) ;
 *    - une lumière accroche la bordure (un reflet de métal poli qui file sur le trait) et
 *      éclaire doucement le bord de la carte de son côté. Dans l'aperçu elle
 *      suit la souris ; en vidéo et en GIF elle fait le tour de la carte une
 *      fois par boucle ; l'image fixe la prend en haut à gauche.
 *
 *  Le Studio la trace sur l'image finie (render, flex.js) ; les cartes ne la
 *  dessinent plus elles-mêmes. Tout est une fonction de `tt` ∈ [0, 1[ (et de
 *  l'angle de la lumière) qui boucle exactement.
 * ==========================================================================
 */
const TAU = Math.PI * 2;

/** Dans l'ordre du panneau. */
export const EDGES = [
  { id: 'tone', name: 'Résultat' },
  { id: 'glass', name: 'Verre' },
  { id: 'gold', name: 'Or' },
  { id: 'holo', name: 'Holo' },
  { id: 'chroma', name: 'Chroma' },
  { id: 'spark', name: 'Éclat' },
  { id: 'none', name: 'Aucune' }
];
/** L'épaisseur, en pixels d'une carte de 1200 de large ; « normale » est celle d'avant. */
export const EDGE_W = { thin: 1.25, normal: 2, bold: 3.25 };
export const edgeOf = (id) => EDGES.find(e => e.id === id) || EDGES[0];
/** La lumière quand personne ne la tient : en haut à gauche à tt = 0, un tour par boucle. */
export const autoLight = (tt) => -0.75 * Math.PI + (tt % 1) * TAU;

const hex = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
const perimeter = (w, h, r) => 2 * (w + h) - (8 - TAU) * r;

/**
 * Trace la bordure `id` sur le rectangle arrondi (x, y, w, h, r), d'épaisseur `lw` (en pixels du canvas).
 * `tone` : la couleur du résultat ; `light` : l'angle de la lumière (radians, sens des aiguilles, 0 = à droite),
 * `autoLight(tt)` si absent.
 */
export function strokeEdge(g, { x, y, w, h, r }, lw, tt, id, tone = '#3d8eff', light = autoLight(tt)) {
  if (id === 'none' || lw <= 0) return;
  const cx = x + w / 2, cy = y + h / 2;
  const path = () => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const diag = (stops) => { const f = g.createLinearGradient(x, y, x + w, y + h); stops.forEach(([p, c]) => f.addColorStop(p, c)); return f; };
  const conic = (start, stops) => { const f = g.createConicGradient(start, cx, cy); stops.forEach(([p, c]) => f.addColorStop(p, c)); return f; };
  const rainbow = (start, l, a) => conic(start, Array.from({ length: 13 }, (_, i) => [i / 12, `hsla(${i * 30},90%,${l}%,${a})`]));
  /** Un trait avec sa lueur : une large bande pâle dessous, le trait net dessus. */
  const glowStroke = (style, halo, haloW = 4) => {
    g.save(); g.globalAlpha = halo; g.lineWidth = lw * haloW; g.strokeStyle = style; path(); g.stroke(); g.restore();
    g.lineWidth = lw; g.strokeStyle = style; path(); g.stroke();
  };
  g.save();
  g.lineJoin = 'round';

  // 1. Le trait, dans sa matière.
  let warm = '255,255,255';                                   // la couleur du reflet
  if (id === 'glass') {
    // Deux filets : le bord du verre, net, et son épaisseur, un trait plus pâle juste à l'intérieur.
    g.lineWidth = lw; g.strokeStyle = diag([[0, 'rgba(255,255,255,.75)'], [0.5, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,.5)']]); path(); g.stroke();
    const k = lw * 2.6;
    g.lineWidth = Math.max(0.75, lw * 0.5); g.strokeStyle = 'rgba(255,255,255,.16)';
    g.beginPath(); g.roundRect(x + k, y + k, w - 2 * k, h - 2 * k, Math.max(0, r - k)); g.stroke();
  } else if (id === 'gold') {
    const gold = diag([[0, '#f7e3a1'], [0.25, '#b08a2e'], [0.5, '#fff3c9'], [0.75, '#9c7a26'], [1, '#f3d98b']]);
    glowStroke(gold, 0.16, 3.5);
    warm = '255,236,180';
  } else if (id === 'holo') {
    // L'irisé d'une carte holographique : des pastels qui glissent le long du trait quand la lumière tourne.
    const foil = conic(light * 1.6, Array.from({ length: 9 }, (_, i) => [i / 8, ['#ffd1f0', '#c7b8ff', '#a8e6ff', '#c6ffe0', '#fff2b0', '#ffd1f0', '#c7b8ff', '#a8e6ff', '#ffd1f0'][i]]));
    glowStroke(foil, 0.2, 3.5);
  } else if (id === 'chroma') {
    glowStroke(rainbow((tt % 1) * TAU, 70, 0.95), 0.22, 4);
  } else if (id === 'spark') {
    // Le liseré du résultat, adouci, et une comète de lumière qui en fait le tour une fois par boucle.
    g.lineWidth = lw; g.strokeStyle = hex(tone, 0.4); path(); g.stroke();
    const P = perimeter(w, h, r);
    g.save();
    g.setLineDash([P * 0.14, P * 0.86]); g.lineDashOffset = -(tt % 1) * P;
    g.lineCap = 'round'; g.lineWidth = lw * 1.4;
    g.shadowColor = tone; g.shadowBlur = lw * 7;
    g.strokeStyle = 'rgba(255,255,255,.95)'; path(); g.stroke();
    g.restore();
  } else {
    glowStroke(diag([[0, hex(tone, 0.95)], [0.5, hex(tone, 0.2)], [1, hex(tone, 0.6)]]), 0.18, 4);
  }

  // 2. La lumière. Le point du bord qu'elle touche : sur le rectangle, puis ramené sur l'arrondi s'il tombe dans un coin.
  const c = Math.cos(light), s = Math.sin(light);
  const reach = Math.min((w / 2) / Math.max(Math.abs(c), 1e-6), (h / 2) / Math.max(Math.abs(s), 1e-6));
  let px = cx + c * reach, py = cy + s * reach;
  const kx = Math.min(Math.max(px, x + r), x + w - r), ky = Math.min(Math.max(py, y + r), y + h - r);
  if (kx !== px && ky !== py) { const d = Math.hypot(px - kx, py - ky) || 1; px = kx + (px - kx) / d * r; py = ky + (py - ky) / d * r; }

  // Elle éclaire le bord de la carte de son côté (un halo doux, en lumière additive, dans la carte)…
  const R = Math.min(w, h) * 0.5;
  g.save();
  path(); g.clip();
  g.globalCompositeOperation = 'lighter';
  const bleed = g.createRadialGradient(px, py, 0, px, py, R);
  bleed.addColorStop(0, `rgba(${warm},.16)`); bleed.addColorStop(0.4, `rgba(${warm},.05)`); bleed.addColorStop(1, `rgba(${warm},0)`);
  g.fillStyle = bleed; g.fillRect(px - R, py - R, R * 2, R * 2);
  g.restore();

  // … et accroche le trait comme sur du métal poli (11 déc. : une étincelle à quatre branches, « un peu nulle »
  // pour MYd, a laissé place à ceci). Pas de rayons : un reflet large et doux qui épouse la courbe du trait, un point
  // chaud net en son milieu, et une lueur étirée le long du bord.
  const sweep = (span, alpha, width, blur) => {
    g.lineWidth = width; g.shadowBlur = blur;
    g.strokeStyle = conic(light - span * Math.PI, [[0, `rgba(${warm},0)`], [span / 2, `rgba(${warm},${alpha})`], [span, `rgba(${warm},0)`], [1, `rgba(${warm},0)`]]);
    path(); g.stroke();
  };
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.shadowColor = `rgba(${warm},.9)`;
  sweep(0.24, 0.55, lw * 1.4, lw * 10);                          // le reflet, large et doux (~85°)
  sweep(0.045, 1, lw * 1.1, lw * 3);                             // le point chaud (~16°)
  // La lueur étirée : une ellipse le long de la tangente au point touché (la normale va du coin arrondi, ou du bord, vers lui).
  const nx = px - Math.min(Math.max(px, x + r), x + w - r), ny = py - Math.min(Math.max(py, y + r), y + h - r);
  g.shadowBlur = 0;
  g.translate(px, py); g.rotate(Math.atan2(ny, nx) + Math.PI / 2); g.scale(1, 0.2);
  const G = lw * 18, glare = g.createRadialGradient(0, 0, 0, 0, 0, G);
  glare.addColorStop(0, 'rgba(255,255,255,.5)'); glare.addColorStop(0.35, `rgba(${warm},.16)`); glare.addColorStop(1, `rgba(${warm},0)`);
  g.fillStyle = glare; g.fillRect(-G, -G, G * 2, G * 2);
  g.restore();

  g.restore();
}

/** La bordure à sa place sur une carte : 10 px du bord, coins de 30, en unités d'une carte de `cardW` de large. */
export function cardEdge(out, cardW, tt, id, width, tone, light) {
  if (!(cardW > 0)) return;                          // la carte n'est pas encore dessinée (le fond arrive avant elle)
  const u = out.width / cardW;
  strokeEdge(out.getContext('2d'), { x: 10 * u, y: 10 * u, w: out.width - 20 * u, h: out.height - 20 * u, r: 30 * u },
    (EDGE_W[width] || EDGE_W.normal) * u, tt, id, tone, light ?? autoLight(tt));
}
