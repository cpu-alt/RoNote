/**
 * ==========================================================================
 *  LES CADRES DU STUDIO FLEX (11 déc.)
 * --------------------------------------------------------------------------
 *  MYd : « plein de cadres, un cadre chroma, un cadre comme les cartes à
 *  collectionner ». Un cadre se pose sur l'image finie (fond + carte) : la
 *  carte est réduite dans la fenêtre du cadre (même proportion, rien ne
 *  sort du cadre), puis la matière du cadre est peinte autour.
 *
 *  Tout est une fonction de `tt` ∈ [0, 1[ qui boucle exactement (la vidéo et
 *  le GIF n'ont pas de saut) ; l'image fixe est prise à `tt` = 0.
 *  `info` : { tone (la couleur du résultat), stars (0 à 5, la rareté d'un trade) }.
 * ==========================================================================
 */
import { FONT } from './cards.js';

const TAU = Math.PI * 2;

/** Dans l'ordre du panneau. `w` : l'épaisseur, en part de la largeur ; `moves` : le cadre s'anime. */
export const BORDERS = [
  { id: 'line', name: 'Liseré', w: 0 },
  { id: 'chroma', name: 'Chroma', w: 0.026, moves: true },
  { id: 'tcg', name: 'Collection', w: 0.044, moves: true },
  { id: 'gold', name: 'Or', w: 0.032, moves: true },
  { id: 'holo', name: 'Holo', w: 0.03, moves: true },
  { id: 'onyx', name: 'Onyx', w: 0.03 },
  { id: 'glow', name: 'Lueur', w: 0.022, moves: true }
];
export const borderOf = (id) => BORDERS.find(b => b.id === id) || BORDERS[0];

/** Le chemin du cadre seul (le tour moins la fenêtre), à remplir ou à découper en `evenodd`. */
function ring(W, H, win) {
  const p = new Path2D();
  p.rect(0, 0, W, H);
  p.roundRect(win.x, win.y, win.w, win.h, win.r);
  return p;
}
/** Une bande de lumière en biais, à la position `k` (0 → 1 la fait traverser). */
function sweep(g, W, H, k, a, width = 0.22) {
  const x = -W * 0.5 + k * W * 2, f = g.createLinearGradient(x - W * width, 0, x + W * width, H * 0.5);
  f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(0.5, `rgba(255,255,255,${a})`); f.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = f; g.fillRect(0, 0, W, H);
}
/** Un arc-en-ciel de 360°, saturé ou pastel. */
function rainbow(f, light = 62, sat = 95, alpha = 1) {
  for (let i = 0; i <= 12; i++) f.addColorStop(i / 12, `hsla(${i * 30},${sat}%,${light}%,${alpha})`);
  return f;
}
/** Des bandes irisées en biais, de largeur `band`, qui glissent d'une bande par tour (l'arc-en-ciel finit où il
 *  commence : elles se raccordent, et la boucle aussi). */
function stripes(g, W, H, tt, band, alpha, angle = -0.5) {
  const D = Math.hypot(W, H) / 2;
  g.save();
  g.translate(W / 2, H / 2); g.rotate(angle);
  for (let x0 = -D - band + (tt % 1) * band; x0 < D; x0 += band) {   // tt % 1 : t = 1 retombe pile sur t = 0
    g.fillStyle = rainbow(g.createLinearGradient(x0, 0, x0 + band, 0), 60, 100, alpha);
    g.fillRect(x0, -D, band + 1, 2 * D);
  }
  g.restore();
}
function star(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}

/**
 * Chaque cadre : `base` peint la matière sur tout le canvas (la carte la recouvre ensuite dans la fenêtre),
 * `over` ce qui passe par-dessus (filets, reflets, ornements). `u` = 1 pour une carte de 1200 px de large.
 */
const PAINT = {
  /** Chroma : un arc-en-ciel qui tourne autour de la carte, un filet sombre et un filet clair. */
  chroma: {
    base(g, W, H, u, tt) {
      const f = rainbow(g.createConicGradient(tt * TAU, W / 2, H / 2), 64);
      g.fillStyle = f; g.fillRect(0, 0, W, H);
    },
    over(g, W, H, u, tt, win) {
      g.save(); g.clip(ring(W, H, win), 'evenodd');
      const v = g.createLinearGradient(0, 0, 0, H);
      v.addColorStop(0, 'rgba(255,255,255,.35)'); v.addColorStop(0.5, 'rgba(255,255,255,0)'); v.addColorStop(1, 'rgba(0,0,0,.25)');
      g.fillStyle = v; g.fillRect(0, 0, W, H);
      g.restore();
      g.lineWidth = 2.5 * u; g.strokeStyle = 'rgba(0,0,0,.55)';
      g.beginPath(); g.roundRect(win.x, win.y, win.w, win.h, win.r); g.stroke();
      g.lineWidth = 1.5 * u; g.strokeStyle = 'rgba(255,255,255,.55)';
      g.strokeRect(0.75 * u, 0.75 * u, W - 1.5 * u, H - 1.5 * u);
    }
  },

  /**
   * Collection : la carte à collectionner. Un cadre jaune doré épais, un filet argent autour de la fenêtre, un film
   * holographique qui irise la carte en biais et se déplace, la rareté en étoiles dans le bas du cadre.
   */
  tcg: {
    base(g, W, H) {
      const f = g.createLinearGradient(0, 0, W, H);
      f.addColorStop(0, '#fbe36d'); f.addColorStop(0.3, '#e9bb25'); f.addColorStop(0.55, '#fff0a0'); f.addColorStop(0.8, '#d9a514'); f.addColorStop(1, '#f6d34e');
      g.fillStyle = f; g.fillRect(0, 0, W, H);
    },
    over(g, W, H, u, tt, win, info) {
      // Le film holo sur la carte : de fines bandes irisées en biais, en lumière douce et discrètes (la carte reste
      // lisible), qui glissent d'une bande par tour : la boucle se raccorde.
      g.save();
      g.beginPath(); g.roundRect(win.x, win.y, win.w, win.h, win.r); g.clip();
      g.globalCompositeOperation = 'soft-light';
      stripes(g, W, H, tt, W * 0.42, 0.22);
      g.globalCompositeOperation = 'source-over';
      sweep(g, W, H, (tt * 1.5) % 1.5, 0.12);
      g.restore();
      // Les filets : argent autour de la fenêtre, brun sombre au bord du cadre.
      g.lineWidth = 4 * u;
      const sil = g.createLinearGradient(0, 0, W, H);
      sil.addColorStop(0, '#f4f6fa'); sil.addColorStop(0.5, '#9aa3b5'); sil.addColorStop(1, '#e8ebf2');
      g.strokeStyle = sil; g.beginPath(); g.roundRect(win.x - 2 * u, win.y - 2 * u, win.w + 4 * u, win.h + 4 * u, win.r + 2 * u); g.stroke();
      g.lineWidth = 2 * u; g.strokeStyle = 'rgba(90,60,0,.45)';
      g.strokeRect(5 * u, 5 * u, W - 10 * u, H - 10 * u);
      // Le pied du cadre : la marque à gauche, la rareté à droite.
      const by = win.y + win.h + (H - win.y - win.h) / 2;
      g.font = `800 ${Math.round(13 * u)}px ${FONT}`; g.textBaseline = 'middle'; g.fillStyle = 'rgba(70,45,0,.8)';
      if ('letterSpacing' in g) g.letterSpacing = `${2 * u}px`;
      g.fillText('RONOTE · FLEX', win.x + 14 * u, by + u);
      if ('letterSpacing' in g) g.letterSpacing = '0px';
      const n = info.stars || 0;
      for (let i = 0; i < n; i++) {
        star(g, win.x + win.w - 16 * u - i * 22 * u, by, 8.5 * u);
        g.fillStyle = '#fffbe6'; g.fill(); g.lineWidth = 1.6 * u; g.strokeStyle = 'rgba(90,60,0,.7)'; g.stroke();
      }
    }
  },

  /** Or : de l'or poli, deux filets, quatre ornements en losange, un éclat qui file le long du cadre. */
  gold: {
    base(g, W, H) {
      const f = g.createLinearGradient(0, 0, W, H);
      [[0, '#7a5a14'], [0.18, '#f9e08b'], [0.35, '#b8860b'], [0.52, '#fff1b8'], [0.7, '#8a6512'], [0.86, '#e9c45a'], [1, '#6e4f0f']].forEach(([p, c]) => f.addColorStop(p, c));
      g.fillStyle = f; g.fillRect(0, 0, W, H);
    },
    over(g, W, H, u, tt, win) {
      const T = win.x;
      g.save(); g.clip(ring(W, H, win), 'evenodd');
      sweep(g, W, H, (tt * 1.5) % 1.5, 0.55, 0.08);       // de k = 0 à 1,5 : hors du cadre aux deux bouts du tour
      g.restore();
      g.lineWidth = 3 * u; g.strokeStyle = '#3d2a05';
      g.beginPath(); g.roundRect(win.x, win.y, win.w, win.h, win.r); g.stroke();
      g.lineWidth = 1.2 * u; g.strokeStyle = 'rgba(255,240,190,.9)';
      g.beginPath(); g.roundRect(T * 0.4, T * 0.4, W - T * 0.8, H - T * 0.8, win.r + T * 0.5); g.stroke();
      for (const [x, y] of [[T / 2, T / 2], [W - T / 2, T / 2], [T / 2, H - T / 2], [W - T / 2, H - T / 2]]) {
        g.save(); g.translate(x, y); g.rotate(Math.PI / 4);
        const s = T * 0.62, d = g.createLinearGradient(-s, -s, s, s);
        d.addColorStop(0, '#fffbe6'); d.addColorStop(0.5, '#d4a017'); d.addColorStop(1, '#5c4209');
        g.fillStyle = d; g.fillRect(-s / 2, -s / 2, s, s);
        g.lineWidth = 1.2 * u; g.strokeStyle = '#3d2a05'; g.strokeRect(-s / 2, -s / 2, s, s);
        g.restore();
      }
    }
  },

  /** Holo : de l'argent irisé, l'arc-en-ciel qui glisse dans le métal, un léger voile irisé sur la carte. */
  holo: {
    base(g, W, H, u, tt) {
      const f = g.createLinearGradient(0, 0, W, H);
      f.addColorStop(0, '#c9ced8'); f.addColorStop(0.35, '#f5f7fb'); f.addColorStop(0.6, '#9aa3b5'); f.addColorStop(1, '#e8ebf2');
      g.fillStyle = f; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'overlay';
      stripes(g, W, H, tt, W * 0.7, 0.75, 0.6);
      g.globalCompositeOperation = 'source-over';
    },
    over(g, W, H, u, tt, win) {
      g.save();
      g.beginPath(); g.roundRect(win.x, win.y, win.w, win.h, win.r); g.clip();
      g.globalCompositeOperation = 'soft-light';
      stripes(g, W, H, tt, W * 0.7, 0.16, 0.6);
      g.restore();
      g.lineWidth = 2 * u; g.strokeStyle = 'rgba(30,34,48,.6)';
      g.beginPath(); g.roundRect(win.x, win.y, win.w, win.h, win.r); g.stroke();
    }
  },

  /** Onyx : un noir mat, un filet d'or fin à mi-cadre. Sobre et cher. */
  onyx: {
    base(g, W, H) {
      const f = g.createLinearGradient(0, 0, W, H);
      f.addColorStop(0, '#1c1e25'); f.addColorStop(0.5, '#0a0b0f'); f.addColorStop(1, '#16181e');
      g.fillStyle = f; g.fillRect(0, 0, W, H);
    },
    over(g, W, H, u, tt, win) {
      const T = win.x;
      const gold = g.createLinearGradient(0, 0, W, H);
      gold.addColorStop(0, '#f3d98b'); gold.addColorStop(0.5, '#b08a2e'); gold.addColorStop(1, '#f3d98b');
      g.lineWidth = 1.5 * u; g.strokeStyle = gold;
      g.beginPath(); g.roundRect(T * 0.45, T * 0.45, W - T * 0.9, H - T * 0.9, win.r + T * 0.55); g.stroke();
      g.lineWidth = 1 * u; g.strokeStyle = 'rgba(255,255,255,.14)';
      g.beginPath(); g.roundRect(win.x, win.y, win.w, win.h, win.r); g.stroke();
    }
  },

  /** Lueur : un tube de lumière à la couleur du résultat, qui respire deux fois par boucle, sur un cadre sombre. */
  glow: {
    base(g, W, H) { g.fillStyle = '#06070b'; g.fillRect(0, 0, W, H); },
    over(g, W, H, u, tt, win, info) {
      const tone = info.tone || '#3d8eff', a = 0.7 + 0.3 * Math.sin(tt * TAU * 2);
      g.save();
      g.globalAlpha = a;
      g.shadowColor = tone; g.shadowBlur = 22 * u;
      g.lineWidth = 4 * u; g.strokeStyle = tone;
      g.beginPath(); g.roundRect(win.x - 1 * u, win.y - 1 * u, win.w + 2 * u, win.h + 2 * u, win.r + 1 * u); g.stroke();
      g.shadowBlur = 8 * u; g.lineWidth = 1.5 * u; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke();
      g.restore();
    }
  }
};

const copy = document.createElement('canvas');

/**
 * Pose le cadre `id` sur l'image finie `out` (en place). `thick` grossit le cadre (les vignettes du panneau).
 * Ne fait rien pour « Liseré » : c'est le liseré que la carte dessine déjà.
 */
export function frameCard(out, id, tt, info = {}, thick = 1) {
  const b = borderOf(id), paint = PAINT[b.id];
  if (!b.w || !paint) return;
  const W = out.width, H = out.height, u = W / 1200, T = Math.round(W * b.w * thick);
  if (copy.width !== W || copy.height !== H) Object.assign(copy, { width: W, height: H });
  const c = copy.getContext('2d');
  c.clearRect(0, 0, W, H); c.drawImage(out, 0, 0);
  // La carte garde sa proportion : la fenêtre est la plus grande qui laisse T de cadre de chaque côté.
  const k = Math.min((W - 2 * T) / W, (H - 2 * T) / H), win = { w: W * k, h: H * k, r: Math.max(6, 22 * u * k) };
  win.x = (W - win.w) / 2; win.y = (H - win.h) / 2;
  const g = out.getContext('2d');
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, H);
  paint.base(g, W, H, u, tt, info);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 10 * u;          // la carte est posée un peu en creux dans le cadre
  g.beginPath(); g.roundRect(win.x, win.y, win.w, win.h, win.r); g.fillStyle = '#0b0d12'; g.fill();
  g.shadowColor = 'transparent';
  g.clip();
  g.imageSmoothingQuality = 'high';
  g.drawImage(copy, win.x, win.y, win.w, win.h);
  g.restore();
  paint.over?.(g, W, H, u, tt, win, info);
  g.restore();
}
