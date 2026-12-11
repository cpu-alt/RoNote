/**
 * ==========================================================================
 *  LES FONDS DU STUDIO FLEX
 * --------------------------------------------------------------------------
 *  Trois familles, une seule interface `{ animated, period, draw(g, w, h, t),
 *  seek?(t), play?(), pause?() }` :
 *    - les photos et les vidéos fournies (src/assets/flex/, choisies par
 *      MYd le 7 déc. ; les GIF d'origine, 44 Mo, sont devenus des WebM de 2 Mo) ;
 *    - les fonds dessinés ici (refaits le 10 déc. : Club, Or, Holo, Fumée, Soie,
 *      Hyperespace, Équaliseur ; Nuit et Studio sont fixes ; Néon retiré le 11 déc.) ;
 *    - l'image, le GIF ou la vidéo importés par l'utilisateur (library.js, IndexedDB).
 *
 *  Un fond dessiné est une fonction du temps t ∈ [0, 1[ qui boucle exactement
 *  (t = 1 redonne t = 0 : chaque mouvement fait un nombre entier de tours),
 *  ce qui donne une vidéo ou un GIF sans saut. Une vidéo boucle sur sa durée.
 * ==========================================================================
 */
const TAU = Math.PI * 2;
const asset = (file) => new URL(`../assets/flex/${file}`, import.meta.url).href;   // marche aussi hors extension (aperçus)

/** Dans l'ordre de la galerie. Le premier est le fond par défaut. */
export const GALLERY = [
  { id: 'cash', name: 'Cash', photo: 'cash.webp', thumb: 'thumbs/cash.webp' },
  { id: 'stacks', name: 'Liasses', video: 'bill.webm', thumb: 'thumbs/bill.webp' },
  { id: 'golden', name: 'Golden hour', photo: 'golden.webp', thumb: 'thumbs/golden.webp' },
  { id: 'blimp', name: 'Dirigeable', video: 'blimp.webm', thumb: 'thumbs/blimp.webp' },
  { id: 'midnight', name: 'Minuit', photo: 'midnight.webp', thumb: 'thumbs/midnight.webp' },
  { id: 'rooftop', name: 'Rooftop', video: 'rooftop.webm', thumb: 'thumbs/rooftop.webp' },
  // 10 déc. : les fonds dessinés refaits. Les identifiants gardés (gold, aurora, carbon) sont ceux que citent les
  // looks du Studio Avatar et les réglages déjà enregistrés. 11 déc. : Néon (synthwave) retiré, MYd n'en était pas
  // fan ; un réglage qui le cite revient au fond par défaut.
  { id: 'lasers', name: 'Club', paint: 'lasers', period: 4000 },
  { id: 'gold', name: 'Or', paint: 'gold', period: 8000 },
  { id: 'holo', name: 'Holo', paint: 'holo', period: 8000 },
  { id: 'carbon', name: 'Fumée', paint: 'smoke', period: 10000 },
  { id: 'aurora', name: 'Soie', paint: 'silk', period: 9000 },
  { id: 'warp', name: 'Hyperespace', paint: 'warp', period: 5000 },
  { id: 'eq', name: 'Équaliseur', paint: 'eq', period: 4000 },
  { id: 'night', name: 'Nuit', paint: 'night' },
  { id: 'studio', name: 'Studio', paint: 'studio' }
];
export const DEFAULT_BG = GALLERY[0].id;

/* ------------------------------ fonds dessinés ---------------------------- */

// Pseudo-hasard stable : les mêmes formes à chaque image, donc une boucle propre.
function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.ceil(w)), height: Math.max(1, Math.ceil(h)) });

/** Ce qui ne bouge pas (une ville, un velours), dessiné une fois par fond et par taille. */
const layers = new Map();
function layer(key, w, h, draw) {
  const k = `${key}:${Math.round(w)}x${Math.round(h)}`;
  if (!layers.has(k)) {
    if (layers.size > 24) layers.clear();
    const c = canvas(w, h);
    c.data = draw(c.getContext('2d'), w, h);
    layers.set(k, c);
  }
  return layers.get(k);
}

/** Une lueur ronde (une poussière d'or, une lampe), dessinée une fois par couleur. */
const sprites = new Map();
function glow(rgb) {
  if (!sprites.has(rgb)) {
    const c = canvas(64, 64), x = c.getContext('2d'), f = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, `rgba(${rgb},1)`); f.addColorStop(0.25, `rgba(${rgb},.55)`); f.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = f; x.fillRect(0, 0, 64, 64);
    sprites.set(rgb, c);
  }
  return sprites.get(rgb);
}
/** Un éclat à quatre branches, l'étincelle d'un diamant. */
function glint() {
  if (!sprites.has('glint')) {
    const c = canvas(96, 96), x = c.getContext('2d');
    x.translate(48, 48);
    for (const rot of [0, Math.PI / 2]) {
      x.save(); x.rotate(rot);
      const f = x.createLinearGradient(-48, 0, 48, 0);
      f.addColorStop(0, 'rgba(255,240,200,0)'); f.addColorStop(0.5, 'rgba(255,250,235,1)'); f.addColorStop(1, 'rgba(255,240,200,0)');
      x.fillStyle = f; x.beginPath(); x.moveTo(-48, 0); x.lineTo(0, -2.2); x.lineTo(48, 0); x.lineTo(0, 2.2); x.fill();
      x.restore();
    }
    x.drawImage(glow('255,236,190'), -14, -14, 28, 28);
    sprites.set('glint', c);
  }
  return sprites.get('glint');
}

/**
 * Un champ continu (soie, fumée, chrome) : calculé sur une petite grille de 96 de large, puis agrandi
 * par le lissage du navigateur, ce qui le rend doux et ne coûte presque rien (~10 000 points par image).
 * `fn(x, y, a, ar)` rend 0..1, x ∈ [0, Z], y ∈ [0, ar = Z·h/w], a = l'angle du temps (un tour par boucle) ;
 * la couleur vient d'une rampe de 256 teintes.
 */
const fields = new Map();
function field(g, w, h, t, key, stops, fn) {
  const fw = 96, fh = Math.max(8, Math.round(fw * h / w));
  let f = fields.get(key);
  if (!f) {
    const r = canvas(256, 1), rx = r.getContext('2d'), grad = rx.createLinearGradient(0, 0, 256, 0);
    for (const [p, c] of stops) grad.addColorStop(p, c);
    rx.fillStyle = grad; rx.fillRect(0, 0, 256, 1);
    f = { ramp: rx.getImageData(0, 0, 256, 1).data, sizes: new Map() };
    fields.set(key, f);
  }
  let s = f.sizes.get(fh);
  if (!s) {
    const c = canvas(fw, fh), x = c.getContext('2d'), b = canvas(fw, fh), bx = b.getContext('2d');
    s = { c, x, b, bx, img: x.createImageData(fw, fh) }; f.sizes.set(fh, s);
  }
  const d = s.img.data, R = f.ramp, a = t * TAU, Z = 2.6, ar = h / w * Z;    // Z : combien de plis tiennent dans la largeur
  for (let j = 0, p = 0; j < fh; j++) {
    const y = (j + 0.5) / fh * ar;
    for (let i = 0; i < fw; i++, p += 4) {
      const v = fn((i + 0.5) / fw * Z, y, a, ar);
      const k = (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255) | 0) * 4;
      d[p] = R[k]; d[p + 1] = R[k + 1]; d[p + 2] = R[k + 2]; d[p + 3] = 255;
    }
  }
  s.x.putImageData(s.img, 0, 0);
  // Un flou d'un point avant d'agrandir : sans lui, l'agrandissement trace des arêtes en croix là où ça contraste.
  s.bx.filter = 'none'; s.bx.drawImage(s.c, 0, 0);
  s.bx.filter = 'blur(1px)'; s.bx.drawImage(s.c, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(s.b, 0, 0, w, h);
}
const sin = Math.sin;

const DUST = (() => { const r = seeded(4242); return Array.from({ length: 120 }, () => ({ x: r(), y: r(), z: r(), laps: r() < 0.6 ? 1 : 2, ph: r() * TAU })); })();
const GLINTS = (() => { const r = seeded(808); return Array.from({ length: 11 }, () => ({ x: r(), y: r(), z: r(), k: 1 + (r() * 3 | 0), ph: r() * TAU })); })();
/** Le niveau d'une bande de l'équaliseur (0 = basses, au centre ; 1 = aigus, aux bords) à l'instant t. 8 temps par tour :
 *  kick sur 1 et 3 (et 3 et 4 du second pas), caisse sur 2 et 4, charleys en doubles croches. */
function eqLevel(f, t) {
  const a = t * TAU, b = t * 8, beat = b % 1, n = Math.floor(b) % 8;
  const kick = [0, 4, 6].includes(n) ? Math.exp(-beat * 4.5) : n === 2 ? 0.7 * Math.exp(-beat * 4.5) : 0;
  const snare = n % 4 === 2 ? Math.exp(-beat * 6) : 0;
  const hat = Math.exp(-((t * 32) % 1) * 7) * (0.55 + 0.45 * (Math.floor(t * 32) % 2));
  const lo = (1 - f) ** 2, mid = Math.exp(-((f - 0.45) ** 2) / 0.05), hi = f ** 1.6;
  const v = 0.2 + 0.18 * (0.5 + 0.5 * sin(a * 3 + f * 9)) + 0.75 * kick * lo + 0.55 * snare * mid + 0.45 * hat * hi
    + 0.12 * (0.5 + 0.5 * sin(a * 5 - f * 14));
  return Math.min(1, v);
}
const STARS = (() => { const r = seeded(91); return Array.from({ length: 240 }, () => ({ ang: r() * TAU, z: r(), laps: r() < 0.7 ? 1 : 2, tint: r() })); })();

const PAINTS = {
  /** La toile de fond d'un studio photo : un gris qui s'assombrit vers le sol, un projecteur au centre. Fixe. */
  studio(g, w, h) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#3d4350'); bg.addColorStop(0.55, '#262a33'); bg.addColorStop(1, '#121419');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const r = Math.max(w, h) * 0.62, spot = g.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, r);
    spot.addColorStop(0, 'rgba(255,255,255,.2)'); spot.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = spot; g.fillRect(0, 0, w, h);
  },
  /** Le fond RoNote : nuit profonde, deux halos, fine grille. Fixe. */
  night(g, w, h) {
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0d1530'); bg.addColorStop(1, '#05080f');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (const [cx, cy, r, c] of [[w * 0.85, h * 0.1, w * 0.6, '#3b82f640'], [w * 0.08, h * 0.85, w * 0.5, '#7c3aed26']]) {
      const f = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      f.addColorStop(0, c); f.addColorStop(1, c.slice(0, 7) + '00');
      g.fillStyle = f; g.fillRect(0, 0, w, h);
    }
    const step = Math.max(8, w / 22);
    g.strokeStyle = 'rgba(255,255,255,.035)'; g.lineWidth = 1;
    g.beginPath();
    for (let x = 0; x <= w; x += step) { g.moveTo(x, 0); g.lineTo(x, h); }
    for (let y = 0; y <= h; y += step) { g.moveTo(0, y); g.lineTo(w, y); }
    g.stroke();
  },

  /** Club : des lasers qui balaient une salle enfumée, un stroboscope sur chaque temps (8 par tour). */
  lasers(g, w, h, t) {
    const a = t * TAU, beat = (t * 8) % 1, kick = Math.exp(-beat * 6);
    g.drawImage(layer('club', w, h, (x) => {
      x.fillStyle = '#040208'; x.fillRect(0, 0, w, h);
      for (const [cx, cy, r, c] of [[0.3, 0.35, 0.8, '90,40,180'], [0.75, 0.6, 0.7, '20,80,200'], [0.5, 1, 0.6, '200,30,140']]) {
        const f = x.createRadialGradient(cx * w, cy * h, 0, cx * w, cy * h, r * Math.max(w, h));
        f.addColorStop(0, `rgba(${c},.28)`); f.addColorStop(1, `rgba(${c},0)`);
        x.fillStyle = f; x.fillRect(0, 0, w, h);
      }
    }), 0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    const COLORS = ['57,255,150', '56,214,255', '255,61,208'], L = Math.hypot(w, h) * 1.1;
    const beam = (x0, y0, ang, rgb, amp) => {
      const sp = 0.016, f = g.createLinearGradient(x0, y0, x0 + Math.cos(ang) * L, y0 + Math.sin(ang) * L);
      f.addColorStop(0, `rgba(${rgb},${0.7 * amp})`); f.addColorStop(0.6, `rgba(${rgb},${0.12 * amp})`); f.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = f; g.beginPath(); g.moveTo(x0, y0);
      g.lineTo(x0 + Math.cos(ang - sp) * L, y0 + Math.sin(ang - sp) * L);
      g.lineTo(x0 + Math.cos(ang + sp) * L, y0 + Math.sin(ang + sp) * L); g.fill();
    };
    const amp = 0.55 + 0.45 * kick;
    for (let i = 0; i < 7; i++) {
      const x0 = w * (i + 0.5) / 7, k = 1 + (i % 2);
      beam(x0, h * 1.01, -Math.PI / 2 + sin(a * k + i * 0.9) * 0.6, COLORS[i % 3], amp);
    }
    for (const [x0, dir] of [[0, 1], [w, -1]]) {   // deux lyres en haut, qui se croisent
      for (let i = 0; i < 3; i++) beam(x0, -h * 0.01, Math.PI / 2 - dir * (0.5 + 0.35 * sin(a + i * 0.7 + (dir > 0 ? 0 : Math.PI))), COLORS[(i + 1) % 3], amp * 0.8);
    }
    const lamp = w * 0.03;                                // les projecteurs au sol
    for (let i = 0; i < 7; i++) g.drawImage(glow(COLORS[i % 3]), w * (i + 0.5) / 7 - lamp, h - lamp, lamp * 2, lamp * 2);
    g.globalCompositeOperation = 'source-over';
    if (kick > 0.4) { g.fillStyle = `rgba(255,255,255,${(kick - 0.4) * 0.12})`; g.fillRect(0, 0, w, h); }
  },

  /** Or : un velours sombre, une poussière d'or qui monte, des éclats de diamant, un reflet qui passe. */
  gold(g, w, h, t) {
    g.drawImage(layer('gold', w, h, (x) => {
      const f = x.createRadialGradient(w * 0.35, h * 0.25, 0, w * 0.5, h * 0.5, Math.max(w, h));
      f.addColorStop(0, '#2b1a07'); f.addColorStop(0.45, '#120a03'); f.addColorStop(1, '#030201');
      x.fillStyle = f; x.fillRect(0, 0, w, h);
    }), 0, 0, w, h);
    const a = t * TAU, s0 = Math.min(w, h) * 0.05;
    // Le reflet part et finit hors de l'image : la boucle ne saute pas.
    const band = w * 0.4, x = -band * 2 - h + t * (w + band * 4 + 2 * h);
    const sh = g.createLinearGradient(x - band, 0, x + band, h * 0.5);
    sh.addColorStop(0, 'rgba(255,200,110,0)'); sh.addColorStop(0.5, 'rgba(255,205,120,.12)'); sh.addColorStop(1, 'rgba(255,200,110,0)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    const dust = glow('255,190,80');
    for (const d of DUST) {
      const s = s0 * (0.12 + d.z * d.z * 0.9);
      const y = (1 - ((d.y + t * d.laps) % 1)) * (h + 2 * s) - s;
      const x = d.x * w + sin(a * d.laps + d.ph) * s0 * 0.8;
      g.globalAlpha = (0.25 + 0.5 * (1 - d.z)) * (0.7 + 0.3 * sin(a * 3 + d.ph));
      g.drawImage(dust, x - s, y - s, s * 2, s * 2);
    }
    g.globalAlpha = 1;
    for (const p of GLINTS) {
      const f = Math.max(0, sin(a * p.k + p.ph)) ** 10;
      if (f < 0.02) continue;
      const s = s0 * (1 + p.z * 1.6) * f;
      g.drawImage(glint(), p.x * w - s, p.y * h - s, s * 2, s * 2);
    }
    g.globalCompositeOperation = 'source-over';
  },

  /** Soie : des plis de satin bleu nuit qui ondulent sous une lumière froide. */
  silk(g, w, h, t) {
    field(g, w, h, t, 'silk', [[0, '#01030b'], [0.35, '#081a4d'], [0.62, '#2a5cf0'], [0.82, '#8fb8ff'], [1, '#eef4ff']], (x, y, a) => {
      const q = sin(y * 3 + a) * 0.9 + sin(x * 2.2 - a + 1.1) * 0.7;
      const fold = 0.5 + 0.5 * sin((x * 1.3 + y * 0.9) * 6.5 + q * 2.1 + a);
      const light = 0.5 + 0.5 * sin(x * 2.4 - y * 1.6 - a + 0.5);
      return 0.12 + fold ** 1.3 * (0.35 + 0.65 * light);
    });
  },

  /** Fumée : une fumée violette qui monte et s'enroule, éclairée par en dessous. */
  smoke(g, w, h, t) {
    field(g, w, h, t, 'smoke', [[0, '#030205'], [0.3, '#140822'], [0.55, '#45135e'], [0.78, '#b02f8f'], [0.93, '#ff8fcf'], [1, '#ffe3f4']], (x0, y0, a, ar) => {
      const x = x0 * 0.7, y = y0 * 0.7;                    // des volutes plus larges que les plis de la soie
      const q = sin(x * 4.2 + y * 1.3 + a) + sin(y * 3.1 - a * 2 + 1.7);
      const r = sin(x * 2.7 - a + 0.6) + sin(y * 5.3 + x * 1.1 + a + 2.4);
      const v = 0.5 + 0.25 * (sin(x * 3.4 + q * 1.5 - a) + sin(y * 2.6 + r * 1.3 + a));
      return v ** 1.5 * (0.8 + 0.3 * (y0 / ar));
    });
  },

  /** Holo : du chrome liquide aux reflets irisés, façon pochette hyperpop. */
  holo(g, w, h, t) {
    field(g, w, h, t, 'holo', [[0, '#0c0c14'], [0.16, '#4f5366'], [0.3, '#f2f4ff'], [0.4, '#ffb0e4'], [0.52, '#8ae6ff'], [0.64, '#c8b4ff'], [0.78, '#3a3d4e'], [1, '#0c0c14']], (x, y, a) => {
      const q = sin(x * 3.1 + a) + sin(y * 2.4 - a + 1.2);
      const r = sin(y * 3.6 + a * 2 + 0.4) + sin(x * 2.2 - a + 2.2);
      const v = 0.5 + 0.25 * (sin(x * 2.6 + q * 1.7 + a) + sin(y * 2.1 + r * 1.5 - a));
      return (v * 1.7) % 1;                                // la rampe boucle sur elle-même : les bandes du chrome
    });
  },

  /**
   * Hyperespace (refait le 11 déc.) : un tunnel. Des anneaux qui filent vers nous, des étoiles en traînées (un halo
   * large et un trait net, en lumière additive), une lueur au point de fuite et un reflet horizontal d'objectif,
   * un léger roulis, et un saut lumineux à chaque tour. Tout revient un nombre entier de fois par tour.
   */
  warp(g, w, h, t) {
    const cx = w / 2, cy = h / 2, R = Math.hypot(w, h) / 2, a = t * TAU, u = R / 600;
    const jump = Math.exp(-((t + 0.04) % 1) * 22);                // le saut : un éclair au début de chaque tour
    g.drawImage(layer('warp', w, h, (x) => {                      // l'espace et ses nébuleuses, une fois par taille
      x.fillStyle = '#01020a'; x.fillRect(0, 0, w, h);
      for (const [px, py, rr, rgb] of [[0.3, 0.35, 0.7, '90,60,255'], [0.72, 0.62, 0.65, '0,170,255'], [0.5, 0.5, 0.4, '200,80,255']]) {
        const f = x.createRadialGradient(px * w, py * h, 0, px * w, py * h, rr * R);
        f.addColorStop(0, `rgba(${rgb},.16)`); f.addColorStop(1, `rgba(${rgb},0)`);
        x.fillStyle = f; x.fillRect(0, 0, w, h);
      }
    }), 0, 0, w, h);
    g.save();
    g.translate(cx, cy); g.rotate(0.08 * sin(a));               // le roulis
    g.globalCompositeOperation = 'lighter';
    // Les anneaux du tunnel : 9 profondeurs qui avancent d'un cran par tour.
    for (let i = 0; i < 9; i++) {
      const z = (i / 9 + t) % 1, r = R * 0.03 / (1.03 - z);
      if (r > R * 1.3) continue;
      const al = Math.min(1, z * 3) * (1 - z) * 0.5;
      g.strokeStyle = `rgba(${i % 2 ? '120,90,255' : '60,200,255'},${al.toFixed(3)})`;
      g.lineWidth = (0.6 + z * z * 8) * u;
      g.beginPath(); g.ellipse(0, 0, r * 1.15, r, 0, 0, TAU); g.stroke();
    }
    // Les étoiles : la traîne s'allonge avec la vitesse (z), et au saut.
    g.lineCap = 'round';
    for (const s of STARS) {
      const z = (s.z + t * s.laps) % 1, r1 = R * 0.05 / (1.05 - z), r0 = r1 * (1 - (0.22 + 0.5 * jump) * z);
      const c = Math.cos(s.ang), sn = Math.sin(s.ang), al = Math.min(1, z * 2.2);
      const rgb = s.tint < 0.6 ? '225,235,255' : s.tint < 0.82 ? '120,220,255' : '190,140,255';
      g.strokeStyle = `rgba(${rgb},${(al * 0.22).toFixed(3)})`; g.lineWidth = (2 + z * z * 9) * u;
      g.beginPath(); g.moveTo(c * r0, sn * r0); g.lineTo(c * r1, sn * r1); g.stroke();
      g.strokeStyle = `rgba(${rgb},${al.toFixed(3)})`; g.lineWidth = (0.5 + z * z * 2.6) * u;
      g.stroke();
    }
    g.lineCap = 'butt';
    // Le point de fuite qui respire, et le reflet horizontal de l'objectif.
    const core = 0.55 + 0.25 * sin(a * 2) + jump * 0.6;
    g.drawImage(glow('170,190,255'), -R * 0.22 * core, -R * 0.22 * core, R * 0.44 * core, R * 0.44 * core);
    const flare = g.createLinearGradient(-R, 0, R, 0);
    flare.addColorStop(0, 'rgba(80,160,255,0)'); flare.addColorStop(0.5, `rgba(190,220,255,${(0.35 + 0.2 * sin(a * 2) + jump * 0.5).toFixed(3)})`); flare.addColorStop(1, 'rgba(80,160,255,0)');
    g.fillStyle = flare; g.fillRect(-R, -1.4 * u, R * 2, 2.8 * u);
    g.restore();
    if (jump > 0.02) { g.fillStyle = `rgba(200,215,255,${(jump * 0.35).toFixed(3)})`; g.fillRect(0, 0, w, h); }
  },

  /**
   * Équaliseur (refait le 11 déc.) : un spectre en miroir autour du centre, en blocs LED. Les basses (au milieu)
   * frappent sur le kick, les médiums sur la caisse claire, les aigus (aux bords) sur les charleys. Des crêtes
   * blanches qui retombent avec la gravité, une onde de choc à chaque kick, et un halo (le spectre flouté en petit,
   * agrandi en lumière additive). 8 temps par tour ; tout est une fonction du temps, donc la boucle est exacte.
   */
  eq(g, w, h, t) {
    const a = t * TAU, beat = (t * 8) % 1, kick = Math.exp(-beat * 5), cy = h * 0.5;
    g.drawImage(layer('eq', w, h, (x) => {
      x.fillStyle = '#04030a'; x.fillRect(0, 0, w, h);
      const f = x.createRadialGradient(w / 2, cy, 0, w / 2, cy, w * 0.75);
      f.addColorStop(0, 'rgba(70,40,200,.28)'); f.addColorStop(1, 'rgba(70,40,200,0)');
      x.fillStyle = f; x.fillRect(0, 0, w, h);
    }), 0, 0, w, h);
    const halo = g.createRadialGradient(w / 2, cy, 0, w / 2, cy, w * 0.6);
    halo.addColorStop(0, `rgba(255,60,200,${(0.1 + kick * 0.22).toFixed(3)})`); halo.addColorStop(1, 'rgba(255,60,200,0)');
    g.fillStyle = halo; g.fillRect(0, 0, w, h);
    // L'onde de choc du kick.
    g.strokeStyle = `rgba(150,200,255,${(kick * 0.45).toFixed(3)})`; g.lineWidth = Math.max(1, w * 0.004 * kick);
    g.beginPath(); g.ellipse(w / 2, cy, w * (0.08 + beat * 0.5), h * (0.05 + beat * 0.32), 0, 0, TAU); g.stroke();

    const N = 22, bw = w / (N * 2 + 2), H = h * 0.36, cell = Math.max(3, H / 16), level = (i, tt) => eqLevel(i / (N - 1), tt);
    const bars = [];
    for (let i = 0; i < N; i++) {
      const v = level(i, t);
      let peak = v;                                               // la crête : le plus haut des instants passés, moins la chute
      for (let k = 1; k <= 10; k++) peak = Math.max(peak, level(i, (t - k * 0.006 + 1) % 1) - 220 * (k * 0.006) ** 2);
      bars.push([v, peak]);
    }
    const fill = g.createLinearGradient(0, cy - H, 0, cy + H);
    fill.addColorStop(0, '#ff3fd0'); fill.addColorStop(0.3, '#8b5cff'); fill.addColorStop(0.5, '#2fe0ff');
    fill.addColorStop(0.7, '#8b5cff'); fill.addColorStop(1, '#ff3fd0');
    const path = new Path2D();
    bars.forEach(([v], i) => {
      const cells = Math.max(1, Math.round(v * H / cell));
      for (const side of [-1, 1]) {
        const x = w / 2 + side * (i + 0.5) * bw - bw * 0.36;
        for (let c = 0; c < cells; c++) {
          const y = c * cell + cell * 0.18;
          path.rect(x, cy - y - cell * 0.64, bw * 0.72, cell * 0.64);   // au-dessus du centre
          path.rect(x, cy + y, bw * 0.72, cell * 0.64);                  // et son miroir dessous
        }
      }
    });
    // Le halo : le même spectre en petit, flouté, puis agrandi en lumière.
    const b = layer('eq-bloom', w / 8, h / 8, () => null), bx = b.getContext('2d');
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.clearRect(0, 0, b.width, b.height);
    bx.filter = 'blur(2px)'; bx.scale(1 / 8, 1 / 8); bx.fillStyle = fill; bx.fill(path); bx.filter = 'none';
    g.fillStyle = fill; g.fill(path);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55 + kick * 0.35;
    g.imageSmoothingEnabled = true; g.drawImage(b, 0, 0, w, h); g.restore();
    g.fillStyle = 'rgba(255,255,255,.92)';
    bars.forEach(([, p], i) => {
      const y = Math.round(p * H / cell) * cell + cell * 0.9;
      for (const side of [-1, 1]) {
        const x = w / 2 + side * (i + 0.5) * bw - bw * 0.36;
        g.fillRect(x, cy - y - cell * 0.3, bw * 0.72, cell * 0.3);
        g.fillRect(x, cy + y, bw * 0.72, cell * 0.3);
      }
    });
  }
};

/* --------------------------------- sources -------------------------------- */

export function cover(g, src, sw, sh, w, h) {
  if (!sw || !sh) return;
  const k = Math.max(w / sw, h / sh), dw = sw * k, dh = sh * k;
  g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

const loadImg = (src) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('image')); i.src = src; });

function still(img) {
  return { animated: false, period: 0, kind: 'photo', draw: (g, w, h) => cover(g, img, img.naturalWidth || img.width, img.naturalHeight || img.height, w, h) };
}

/** Une vidéo muette en boucle. `seek(t)` la cale pour un export image par image. */
async function videoSource(url) {
  // En mémoire (blob) : un blob se parcourt toujours. Servie par un serveur sans requêtes partielles,
  // la vidéo ne se laisse pas déplacer (seekable vide) et le GIF répétait la même image.
  if (!/^(blob|data):/.test(url)) url = URL.createObjectURL(await (await fetch(url)).blob());
  const v = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', src: url });
  v.setAttribute('muted', '');
  await new Promise((ok, ko) => {
    v.addEventListener('loadeddata', ok, { once: true });
    v.addEventListener('error', () => ko(new Error('video')), { once: true });
  });
  const period = Math.max(500, (v.duration || 4) * 1000);
  return {
    animated: true, period, kind: 'video', video: v,
    draw: (g, w, h) => cover(g, v, v.videoWidth, v.videoHeight, w, h),
    play: () => v.play().catch(() => {}),
    pause: () => v.pause(),
    seek: (t) => new Promise((ok) => {
      const at = Math.min(v.duration - 0.001, Math.max(0, t * v.duration));
      if (Math.abs(v.currentTime - at) < 0.001) return ok();
      v.addEventListener('seeked', () => ok(), { once: true });
      setTimeout(ok, 1500);                         // jamais bloqué si `seeked` ne vient pas
      v.currentTime = at;
    }),
    dispose: () => { v.pause(); v.removeAttribute('src'); v.load(); if (url.startsWith('blob:')) URL.revokeObjectURL(url); }
  };
}

/** Les images d'un GIF importé, avec leur durée (ImageDecoder ; sans lui, la première image). */
async function gifSource(bytes) {
  const dec = new ImageDecoder({ data: bytes, type: 'image/gif' });
  await dec.tracks.ready;
  const count = Math.min(dec.tracks.selectedTrack?.frameCount || 1, 150);
  if (count < 2) { dec.close(); return null; }
  const frames = [];
  let total = 0;
  for (let i = 0; i < count && total < 8000; i++) {
    const { image } = await dec.decode({ frameIndex: i });
    const ms = Math.max(20, (image.duration || 100000) / 1000);
    frames.push({ bitmap: await createImageBitmap(image), until: (total += ms) });
    image.close();
  }
  dec.close();
  return {
    animated: true, period: total, kind: 'gif',
    draw(g, w, h, t) {
      const at = t * total;
      const f = frames.find(x => at < x.until) || frames[frames.length - 1];
      cover(g, f.bitmap, f.bitmap.width, f.bitmap.height, w, h);
    },
    dispose: () => frames.forEach(f => f.bitmap.close?.())
  };
}

/**
 * Le fond prêt à dessiner. `choice` : { id } d'un fond de la galerie, ou
 * { id: 'custom', data } (data: URL d'une image, d'un GIF ou d'une vidéo).
 */
export async function loadBackground(choice) {
  const def = GALLERY.find(b => b.id === choice?.id);
  if (def?.paint) {
    const paint = PAINTS[def.paint];
    return def.period
      ? { animated: true, period: def.period, kind: 'paint', draw: (g, w, h, t) => paint(g, w, h, t) }
      : { animated: false, period: 0, kind: 'paint', draw: (g, w, h) => paint(g, w, h, 0) };
  }
  if (def?.photo) return still(await loadImg(asset(def.photo)));
  if (def?.video) return videoSource(asset(def.video));
  // Un import : une adresse blob: de la bibliothèque (son type à côté), ou une data: URL d'avant le 10 déc.
  const data = typeof choice?.data === 'string' ? choice.data : '';
  const type = choice?.type || data.match(/^data:([^;,]+)/)?.[1] || '';
  // La vidéo a sa propre adresse : videoSource la libère en partant, celle de la bibliothèque doit rester.
  if (/^video\//.test(type)) return videoSource(URL.createObjectURL(await (await fetch(data)).blob()));
  if (type === 'image/gif' && 'ImageDecoder' in globalThis) {
    const anim = await gifSource(await (await fetch(data)).arrayBuffer()).catch(() => null);
    if (anim) return anim;
  }
  if (/^image\//.test(type)) return still(await loadImg(data));
  return loadBackground({ id: 'night' });
}

/** L'adresse d'un fond fourni (pour les vignettes de la galerie). */
export const assetUrl = asset;
export const paintOf = (id) => PAINTS[GALLERY.find(b => b.id === id)?.paint];

/* ------------------------------- composition ------------------------------ */

let soft = null;
/** Le fond en tout petit puis agrandi : un flou très large qui ne coûte presque rien. */
function softCopy(src, t, w, h) {
  soft ||= document.createElement('canvas');
  const sw = Math.max(16, Math.round(w / 14)), sh = Math.max(16, Math.round(h / 14));
  if (soft.width !== sw || soft.height !== sh) Object.assign(soft, { width: sw, height: sh });
  const g = soft.getContext('2d');
  g.filter = 'blur(1.4px)';
  src.draw(g, sw, sh, t);
  g.filter = 'none';
  return soft;
}

/**
 * Une image de la carte : le fond (flouté au besoin), le voile qui garde les
 * chiffres lisibles, des panneaux de verre dépoli sous les blocs de la carte,
 * puis la carte elle-même (dessinée sur fond transparent).
 *
 * @param look   { dim: 0-90, blur: 0-20 }
 * @param glass  [{ x, y, w, h, r }] en pixels de `fg`
 */
export function compose(out, fg, src, t, look = {}, glass = []) {
  const g = out.getContext('2d');
  const w = out.width, h = out.height, k = w / 1200;
  g.save();
  g.clearRect(0, 0, w, h);
  if (look.blur > 0) {
    g.filter = `blur(${(look.blur * k).toFixed(1)}px)`;
    const grow = 1 + look.blur / 80;                   // le flou mange les bords : on déborde un peu
    g.translate(w / 2, h / 2); g.scale(grow, grow); g.translate(-w / 2, -h / 2);
    src.draw(g, w, h, t);
    g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none';
  } else src.draw(g, w, h, t);

  const a = Math.min(0.92, Math.max(0, (look.dim ?? 45) / 100));
  const veil = g.createLinearGradient(0, 0, 0, h);
  veil.addColorStop(0, `rgba(4,6,12,${Math.min(1, a + 0.16)})`);   // plus sombre en haut et en bas : là sont les textes
  veil.addColorStop(0.5, `rgba(4,6,12,${a * 0.55})`);
  veil.addColorStop(1, `rgba(4,6,12,${Math.min(1, a + 0.18)})`);
  g.fillStyle = veil; g.fillRect(0, 0, w, h);

  if (glass.length) {
    const s = w / fg.width, frosted = softCopy(src, t, w, h);
    g.save();
    g.beginPath();
    for (const r of glass) g.roundRect(r.x * s, r.y * s, r.w * s, r.h * s, r.r * s);
    g.clip();
    g.imageSmoothingQuality = 'high';
    g.drawImage(frosted, 0, 0, w, h);
    g.fillStyle = 'rgba(8,11,20,.58)'; g.fillRect(0, 0, w, h);   // un verre un peu plus sombre : les chiffres restent lisibles sur une photo chargée
    g.restore();
  }
  g.imageSmoothingQuality = 'high';   // la carte (2×) réduite pour la vidéo ou le GIF : sinon les textes crénellent
  g.drawImage(fg, 0, 0, w, h);
  g.restore();
}
