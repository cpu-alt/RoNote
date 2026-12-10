/**
 * ==========================================================================
 *  LES FONDS DU STUDIO FLEX
 * --------------------------------------------------------------------------
 *  Trois familles, une seule interface `{ animated, period, draw(g, w, h, t),
 *  seek?(t), play?(), pause?() }` :
 *    - les photos et les vidéos fournies (src/assets/flex/, choisies par
 *      MYd le 7 déc. ; les GIF d'origine, 44 Mo, sont devenus des WebM de 2 Mo) ;
 *    - les fonds dessinés ici (refaits le 10 déc. : Néon, Club, Or, Holo, Fumée,
 *      Soie, Hyperespace, Équaliseur ; Nuit et Studio sont fixes) ;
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
  // 10 déc. : les fonds dessinés refaits. Les identifiants gardés (synthwave, gold, aurora, carbon) sont ceux
  // que citent les looks du Studio Avatar et les réglages déjà enregistrés.
  { id: 'synthwave', name: 'Néon', paint: 'city', period: 6000 },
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

/** La ville de Néon : seulement ce qui ne bouge pas. Rend les fenêtres qui clignotent. */
function drawCity(g, w, h) {
  const hy = h * 0.7, u = w / 100, r = seeded(51);
  const sky = g.createLinearGradient(0, 0, 0, hy);
  sky.addColorStop(0, '#04020d'); sky.addColorStop(0.5, '#150a33'); sky.addColorStop(0.85, '#4a1460'); sky.addColorStop(1, '#ff3d8b');
  g.fillStyle = sky; g.fillRect(0, 0, w, hy);
  const sun = g.createRadialGradient(w * 0.5, hy, 0, w * 0.5, hy, w * 0.7);
  sun.addColorStop(0, 'rgba(255,80,160,.55)'); sun.addColorStop(1, 'rgba(255,80,160,0)');
  g.fillStyle = sun; g.fillRect(0, 0, w, hy);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.5})`; g.fillRect(r() * w, r() * hy * 0.5, 1.2, 1.2); }
  const blink = [];
  for (const [far, color] of [[true, '#1d0f3a'], [false, '#06030d']]) {
    for (let x = -u * 2; x < w;) {
      const bw = u * (far ? 3 + r() * 6 : 6 + r() * 9), bh = h * (far ? 0.08 + r() * 0.2 : 0.12 + r() * 0.34);
      g.fillStyle = color; g.fillRect(x, hy - bh, bw, bh + 1);
      if (!far) {
        if (r() < 0.35) { g.fillRect(x + bw * 0.45, hy - bh - u * 3, u * 0.35, u * 3); blink.push([x + bw * 0.47, hy - bh - u * 3, 0]); }
        const cw = u * 0.9, ch = u * 1.4;
        for (let wy = hy - bh + ch; wy < hy - ch; wy += ch * 1.6) {
          for (let wx = x + cw; wx < x + bw - cw; wx += cw * 1.8) {
            const p = r();
            if (p > 0.3) continue;
            g.fillStyle = p < 0.12 ? 'rgba(255,205,120,.85)' : p < 0.22 ? 'rgba(120,230,255,.7)' : 'rgba(255,110,210,.7)';
            g.fillRect(wx, wy, cw, ch * 0.7);
            if (r() < 0.06) blink.push([wx + cw / 2, wy + ch * 0.35, 1]);
          }
        }
      }
      x += bw + (far ? 0 : u * r() * 1.5);
    }
  }
  // La rue mouillée : la ville se reflète, puis s'éteint vers le bas.
  g.fillStyle = '#05030a'; g.fillRect(0, hy, w, h - hy);
  g.save(); g.globalAlpha = 0.35; g.translate(0, hy * 2); g.scale(1, -1);
  g.drawImage(g.canvas, 0, 0, g.canvas.width, Math.ceil(hy), 0, 0, w, hy); g.restore();
  const wet = g.createLinearGradient(0, hy, 0, h);
  wet.addColorStop(0, 'rgba(5,3,10,.2)'); wet.addColorStop(1, 'rgba(5,3,10,.95)');
  g.fillStyle = wet; g.fillRect(0, hy, w, h - hy);
  g.fillStyle = 'rgba(255,90,170,.5)'; g.fillRect(0, hy, w, Math.max(1, h * 0.002));
  return blink;
}
const RAIN = (() => { const r = seeded(303); return Array.from({ length: 170 }, () => ({ x: r(), y: r(), z: r(), laps: 2 + (r() * 3 | 0) })); })();
const DUST = (() => { const r = seeded(4242); return Array.from({ length: 120 }, () => ({ x: r(), y: r(), z: r(), laps: r() < 0.6 ? 1 : 2, ph: r() * TAU })); })();
const GLINTS = (() => { const r = seeded(808); return Array.from({ length: 11 }, () => ({ x: r(), y: r(), z: r(), k: 1 + (r() * 3 | 0), ph: r() * TAU })); })();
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

  /** Néon : une ville la nuit sous la pluie, ses fenêtres et ses antennes qui clignotent, la rue mouillée qui la reflète. */
  city(g, w, h, t) {
    const L = layer('city', w, h, drawCity), a = t * TAU, u = w / 100;
    g.drawImage(L, 0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    const pulse = 0.5 + 0.5 * sin(a * 2);
    const halo = g.createRadialGradient(w / 2, h * 0.7, 0, w / 2, h * 0.7, w * 0.55);
    halo.addColorStop(0, `rgba(255,60,150,${0.12 + pulse * 0.1})`); halo.addColorStop(1, 'rgba(255,60,150,0)');
    g.fillStyle = halo; g.fillRect(0, 0, w, h);
    L.data.forEach(([x, y, win], n) => {
      const on = sin(a * (1 + n % 3) + n * 1.7);
      if (on < 0.2) return;
      const s = u * (win ? 1.6 : 2.2) * on;
      g.drawImage(glow(win ? '255,200,120' : '255,60,90'), x - s, y - s, s * 2, s * 2);
    });
    g.globalCompositeOperation = 'source-over';
    // La pluie : deux plans, un seul tracé chacun ; chaque goutte tombe un nombre entier de fois par tour.
    for (const near of [false, true]) {
      g.beginPath();
      for (const d of RAIN) {
        if ((d.z > 0.7) !== near) continue;
        const len = h * (near ? 0.06 : 0.03);
        const y = ((d.y + t * d.laps) % 1) * (h + len) - len, x = d.x * w + y * 0.12 - h * 0.06;
        g.moveTo(x, y); g.lineTo(x + len * 0.12, y + len);
      }
      g.strokeStyle = near ? 'rgba(200,215,255,.28)' : 'rgba(170,190,255,.16)';
      g.lineWidth = Math.max(1, u * (near ? 0.16 : 0.08)); g.stroke();
    }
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

  /** Hyperespace : les étoiles filent vers nous depuis le centre. Chacune revient un nombre entier de fois par tour. */
  warp(g, w, h, t) {
    g.fillStyle = '#02030a'; g.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, R = Math.hypot(w, h) / 2, a = t * TAU;
    const core = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.5);
    core.addColorStop(0, `rgba(120,140,255,${0.22 + 0.06 * sin(a * 2)})`); core.addColorStop(1, 'rgba(120,140,255,0)');
    g.fillStyle = core; g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    for (const s of STARS) {
      const z = (s.z + t * s.laps) % 1;
      const r1 = 1.6 * R * 0.04 / (1.04 - z), r0 = r1 * (1 - 0.25 * z);   // la traîne s'allonge avec la vitesse ; à z = 1 tout est hors de l'image
      const c = Math.cos(s.ang), sn = Math.sin(s.ang);
      g.strokeStyle = s.tint < 0.75 ? `rgba(225,232,255,${Math.min(1, z * 2.5)})` : `rgba(180,140,255,${Math.min(1, z * 2.5)})`;
      g.lineWidth = 0.6 + z * z * Math.max(2, R / 260);
      g.beginPath(); g.moveTo(cx + c * r0, cy + sn * r0); g.lineTo(cx + c * r1, cy + sn * r1); g.stroke();
    }
    g.lineCap = 'butt';
  },

  /** Équaliseur : des barres qui dansent sur le temps (8 temps par tour), leur reflet sur un sol laqué. */
  eq(g, w, h, t) {
    const a = t * TAU, beat = (t * 8) % 1, kick = Math.exp(-beat * 5);
    g.drawImage(layer('eq', w, h, (x) => {
      x.fillStyle = '#05040c'; x.fillRect(0, 0, w, h);
      const f = x.createRadialGradient(w / 2, h * 0.15, 0, w / 2, h * 0.15, w * 0.8);
      f.addColorStop(0, 'rgba(40,80,220,.3)'); f.addColorStop(1, 'rgba(40,80,220,0)');
      x.fillStyle = f; x.fillRect(0, 0, w, h);
    }), 0, 0, w, h);
    const base = h * 0.64, N = 36, bw = w / N, top = h * 0.34;
    const glowF = g.createRadialGradient(w / 2, base, 0, w / 2, base, w * 0.7);
    glowF.addColorStop(0, `rgba(190,60,255,${0.18 + kick * 0.22})`); glowF.addColorStop(1, 'rgba(190,60,255,0)');
    g.fillStyle = glowF; g.fillRect(0, 0, w, h);
    const fill = g.createLinearGradient(0, base - top, 0, base);
    fill.addColorStop(0, '#ff4fd8'); fill.addColorStop(0.5, '#8b5cff'); fill.addColorStop(1, '#2fd4ff');
    const hs = [];
    for (let i = 0; i < N; i++) {
      const low = 1 - i / N;
      const v = 0.18 + 0.32 * (0.5 + 0.5 * sin(a * 2 + i * 0.45)) + 0.25 * (0.5 + 0.5 * sin(a * 3 - i * 0.8 + 1.3)) + 0.35 * kick * low * low;
      hs.push(Math.min(1, v) * top);
    }
    const r = Math.min(bw * 0.3, 6);
    g.fillStyle = fill; g.beginPath();
    hs.forEach((hh, i) => g.roundRect(i * bw + bw * 0.18, base - hh, bw * 0.64, hh, [r, r, 0, 0]));
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)';
    hs.forEach((hh, i) => g.fillRect(i * bw + bw * 0.18, base - hh - Math.max(3, h * 0.008), bw * 0.64, Math.max(1.5, h * 0.003)));
    g.save(); g.globalAlpha = 0.22; g.translate(0, base * 2); g.scale(1, -1);
    g.fillStyle = fill; g.beginPath();
    hs.forEach((hh, i) => g.rect(i * bw + bw * 0.18, base - hh * 0.6, bw * 0.64, hh * 0.6));
    g.fill(); g.restore();
    const fade = g.createLinearGradient(0, base, 0, h);
    fade.addColorStop(0, 'rgba(5,4,12,0)'); fade.addColorStop(1, 'rgba(5,4,12,.9)');
    g.fillStyle = fade; g.fillRect(0, base, w, h - base);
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
