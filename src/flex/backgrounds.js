/**
 * ==========================================================================
 *  LES FONDS DU STUDIO FLEX
 * --------------------------------------------------------------------------
 *  Trois familles, une seule interface `{ animated, period, draw(g, w, h, t),
 *  seek?(t), play?(), pause?() }` :
 *    - les photos et les vidéos fournies (src/assets/flex/, choisies par
 *      MYd le 7 déc. ; les GIF d'origine, 44 Mo, sont devenus des WebM de 2 Mo) ;
 *    - les fonds dessinés ici (Terminal et R$ sont propres à RoNote, inspirés
 *      d'une image en caractères ASCII ; Aurore, Synthwave et Nuit viennent de
 *      l'ancien popup/flexbg.js) ;
 *    - l'image, le GIF ou la vidéo importés par l'utilisateur (flexBgCustom).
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
  { id: 'terminal', name: 'Terminal', paint: 'terminal', period: 8000 },
  { id: 'ascii', name: 'R$', paint: 'ascii', period: 6000 },
  { id: 'aurora', name: 'Aurore', paint: 'aurora', period: 6000 },
  { id: 'synthwave', name: 'Synthwave', paint: 'grid', period: 4000 },
  { id: 'coins', name: 'Pluie de R$', paint: 'coins', period: 5000 },
  { id: 'gold', name: 'Or', paint: 'bokeh', period: 9000 },
  { id: 'carbon', name: 'Carbone', paint: 'carbon', period: 6000 },
  { id: 'night', name: 'Nuit', paint: 'night' },
  { id: 'studio', name: 'Studio', paint: 'studio' }
];
export const DEFAULT_BG = GALLERY[0].id;

/* ------------------------------ fonds dessinés ---------------------------- */

// Pseudo-hasard stable : les mêmes formes à chaque image, donc une boucle propre.
function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const hash = (a, b, c = 0) => {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

/** « R$ » en grand, une fois par taille : sa couverture cellule par cellule. */
const masks = new Map();
function glyphMask(cols, rows) {
  const key = cols + 'x' + rows;
  if (masks.has(key)) return masks.get(key);
  const c = Object.assign(document.createElement('canvas'), { width: cols, height: rows });
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${Math.round(rows * 0.78)}px "Onest", system-ui, sans-serif`;
  g.fillText('R$', cols / 2, rows * 0.54);
  const px = g.getImageData(0, 0, cols, rows).data;
  const out = new Float32Array(cols * rows);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4 + 3] / 255;
  masks.set(key, out);
  return out;
}

/** Le fond « R$ » : sa matrice de points et ses caractères (blancs, et bleus pour la pluie), une fois par taille. */
const atlases = new Map();
function asciiAtlas(w, h, cell, rows) {
  const key = `${w}x${h}`;
  if (atlases.has(key)) return atlases.get(key);
  const dots = Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) });
  const d = dots.getContext('2d');
  d.fillStyle = 'rgba(255,255,255,.07)';
  for (let j = 0; j < rows; j++) for (let i = 0; i < 72; i++) d.fillRect((i + 0.5) * cell - 0.6, (j + 0.5) * cell - 0.6, 1.2, 1.2);
  const size = Math.max(4, Math.ceil(cell * 1.2));
  const sprites = (color) => [...'$X10>%'].map(ch => {
    const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), x = c.getContext('2d');
    x.font = `700 ${Math.round(cell * 0.86)}px ui-monospace, Consolas, monospace`;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
    x.fillText(ch, size / 2, size / 2);
    return c;
  });
  const out = { dots, size, white: sprites('rgb(235,240,255)'), rain: sprites('rgb(140,170,255)') };
  if (atlases.size > 6) atlases.clear();                   // tailles d'aperçu, d'export, de vignette : peu nombreuses
  atlases.set(key, out);
  return out;
}

// Les pièces de « Pluie de R$ » et les bulles d'« Or » : tirées une fois, les mêmes à chaque image.
const COINS = (() => { const r = seeded(777); return Array.from({ length: 34 }, () => ({ x: r(), y: r(), z: r(), laps: 1 + (r() * 2 | 0), spin: 1 + (r() * 3 | 0), ph: r() * TAU, sway: r() * TAU })); })();
const BOKEH = (() => { const r = seeded(4242); return Array.from({ length: 42 }, () => ({ x: r(), y: r(), z: r(), laps: r() < 0.5 ? 1 : 2, ph: r() * TAU, hue: r() })); })();

/** La trame du carbone, une fois par taille de maille. */
const weaves = new Map();
function weave(g, cell) {
  const key = Math.round(cell);
  if (weaves.has(key)) return weaves.get(key);
  const c = Object.assign(document.createElement('canvas'), { width: key * 2, height: key * 2 });
  const x = c.getContext('2d');
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const along = (i + j) % 2 === 0;                     // une case sur deux : fibres dans l'autre sens
    const f = along ? x.createLinearGradient(i * key, 0, i * key + key, 0) : x.createLinearGradient(0, j * key, 0, j * key + key);
    f.addColorStop(0, '#101319'); f.addColorStop(0.5, '#2e3542'); f.addColorStop(1, '#101319');
    x.fillStyle = f; x.fillRect(i * key, j * key, key, key);
  }
  const pat = g.createPattern(c, 'repeat');
  weaves.set(key, pat);
  return pat;
}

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

  /**
   * Terminal : l'écran d'un trader qui joue les gros bras. Un bandeau de cours
   * qui défile, des bougies qui avancent (la série est périodique : 48 bougies
   * puis elle recommence), une moyenne mobile, le dernier cours qui pulse.
   */
  terminal(g, w, h, t) {
    g.fillStyle = '#030807'; g.fillRect(0, 0, w, h);
    const halo = g.createRadialGradient(w * 0.6, h * 0.55, 0, w * 0.6, h * 0.55, w * 0.75);
    halo.addColorStop(0, 'rgba(22,163,74,.16)'); halo.addColorStop(1, 'rgba(22,163,74,0)');
    g.fillStyle = halo; g.fillRect(0, 0, w, h);
    const u = w / 100;                                   // l'unité : 1 % de la largeur
    const mono = (s, wt = 600) => `${wt} ${s}px ui-monospace, "Cascadia Mono", Consolas, monospace`;

    // La série : une marche au hasard rendue périodique (la dérive est retirée).
    const N = 48, rnd = seeded(1337), raw = [0];
    for (let i = 1; i <= N; i++) raw.push(raw[i - 1] + (rnd() - 0.47) * 2);
    const drift = raw[N] / N;
    const close = raw.slice(0, N).map((v, i) => v - drift * i);
    const candle = (i) => {
      const k = ((i % N) + N) % N, o = close[(k + N - 1) % N], c = close[k];
      return { o, c, hi: Math.max(o, c) + 0.2 + hash(k, 1) * 0.9, lo: Math.min(o, c) - 0.2 - hash(k, 2) * 0.9 };
    };
    const lo = Math.min(...close) - 1.6, hi = Math.max(...close) + 1.6;

    // La zone du graphique et sa grille.
    const x0 = 4 * u, x1 = w - 13 * u, y0 = h * 0.2, y1 = h * 0.86;
    g.strokeStyle = 'rgba(74,222,128,.07)'; g.lineWidth = 1; g.beginPath();
    for (let i = 0; i <= 6; i++) { const y = y0 + (y1 - y0) * i / 6; g.moveTo(x0, y); g.lineTo(x1, y); }
    for (let i = 0; i <= 8; i++) { const x = x0 + (x1 - x0) * i / 8; g.moveTo(x, y0); g.lineTo(x, y1); }
    g.stroke();
    const V = 30, cw = (x1 - x0) / V, shift = t * N, base = Math.floor(shift), frac = shift - base;
    const Y = (v) => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    g.save(); g.beginPath(); g.rect(x0, y0 - 4, x1 - x0, y1 - y0 + 8); g.clip();
    const avg = [];
    for (let i = -1; i <= V + 1; i++) {
      const c = candle(base + i), x = x0 + (i - frac + 0.5) * cw, up = c.c >= c.o;
      g.strokeStyle = g.fillStyle = up ? '#22c55e' : '#ef4444';
      g.lineWidth = Math.max(1, cw * 0.08);
      g.beginPath(); g.moveTo(x, Y(c.hi)); g.lineTo(x, Y(c.lo)); g.stroke();
      const top = Y(Math.max(c.o, c.c)), bh = Math.max(1.5, Math.abs(Y(c.o) - Y(c.c)));
      g.globalAlpha = up ? 0.9 : 0.85; g.fillRect(x - cw * 0.32, top, cw * 0.64, bh); g.globalAlpha = 1;
      let s = 0; for (let k = 0; k < 6; k++) s += candle(base + i - k).c;
      avg.push([x, Y(s / 6)]);
    }
    g.strokeStyle = 'rgba(250,204,21,.75)'; g.lineWidth = Math.max(1.2, u * 0.22); g.lineJoin = 'round';
    g.beginPath(); avg.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    g.restore();

    // Le dernier cours : une étiquette sur l'axe, un point qui pulse (4 pulsations par tour).
    const last = candle(base + V - 1), lastUp = last.c >= last.o;
    const ly = Y(last.c), lx = x0 + (V - 1 - frac + 0.5) * cw;
    const pulse = 0.5 + 0.5 * Math.sin(t * TAU * 4);
    g.fillStyle = lastUp ? `rgba(34,197,94,${0.18 + pulse * 0.22})` : `rgba(239,68,68,${0.18 + pulse * 0.22})`;
    g.beginPath(); g.arc(lx, ly, u * (0.9 + pulse * 0.9), 0, TAU); g.fill();
    g.setLineDash([u * 0.4, u * 0.5]); g.strokeStyle = lastUp ? 'rgba(34,197,94,.55)' : 'rgba(239,68,68,.55)';
    g.lineWidth = 1; g.beginPath(); g.moveTo(x0, ly); g.lineTo(x1, ly); g.stroke(); g.setLineDash([]);
    g.fillStyle = lastUp ? '#16a34a' : '#dc2626';
    g.beginPath(); g.roundRect(x1 + u * 0.8, ly - u * 1.4, u * 10, u * 2.8, u * 0.5); g.fill();
    g.fillStyle = '#fff'; g.font = mono(Math.round(u * 1.6), 700); g.textBaseline = 'middle';
    g.fillText((48210 + last.c * 310).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ','), x1 + u * 1.6, ly + 1);

    // L'axe de droite.
    g.fillStyle = 'rgba(134,239,172,.45)'; g.font = mono(Math.round(u * 1.25), 600);
    for (let i = 0; i <= 6; i++) {
      const v = hi - (hi - lo) * i / 6, y = y0 + (y1 - y0) * i / 6;
      if (Math.abs(y - ly) > u * 2) g.fillText((48210 + v * 310).toFixed(0), x1 + u * 1.6, y);
    }

    // Tout en haut, une fine bande (au-dessus de la marque de la carte) : LIVE qui clignote, puis les cours qui défilent.
    const band = Math.max(14, h * 0.045), mid = band / 2;
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, w, band);
    g.fillStyle = 'rgba(74,222,128,.25)'; g.fillRect(0, band, w, 1);
    g.textBaseline = 'middle';
    const TAPE = [['DOMINO', 4.2], ['VALK', -1.3], ['SPARKLE', 8.9], ['BIC', 2.1], ['FT', -0.6], ['CWHP', 12.4], ['SSHF', -3.8], ['DUSK', 1.7], ['GOLDEN', 6.3], ['R$', 0.4]];
    g.font = mono(Math.round(band * 0.5), 700);
    const items = TAPE.map(([s, p]) => [`${s} ${p > 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(1)}%`, p]);
    const widths = items.map(([s]) => g.measureText(s).width + u * 4);
    const L = widths.reduce((a, b) => a + b, 0);
    const left = u * 9;                                   // la place de « ● LIVE »
    g.save(); g.beginPath(); g.rect(left, 0, w - left, band); g.clip();
    let x = left - t * L;
    while (x < w) {
      items.forEach(([s, p], i) => {
        if (x + widths[i] > left && x < w) { g.fillStyle = p > 0 ? '#4ade80' : '#f87171'; g.fillText(s, x, mid); }
        x += widths[i];
      });
    }
    g.restore();
    g.fillStyle = `rgba(239,68,68,${Math.sin(t * TAU * 4) > 0 ? 1 : 0.3})`;
    g.beginPath(); g.arc(u * 2.2, mid, band * 0.14, 0, TAU); g.fill();
    g.fillStyle = '#f87171'; g.font = mono(Math.round(band * 0.5), 800);
    g.fillText('LIVE', u * 3.4, mid);
    g.textBaseline = 'alphabetic';

    // Lignes de balayage et coins sombres : l'écran cathodique.
    g.fillStyle = 'rgba(0,0,0,.18)';
    for (let y = 0; y < h; y += Math.max(2, Math.round(h / 240))) g.fillRect(0, y, w, 1);
    const vig = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,.7)');
    g.fillStyle = vig; g.fillRect(0, 0, w, h);
  },

  /**
   * R$ : un « R$ » géant fait de caractères ($ X 1 0 >) sur une matrice de
   * points, traversé par une vague de lumière ; quelques cellules en bleu.
   * Autour, une pluie de caractères discrète. Tout tourne un nombre entier de fois.
   */
  ascii(g, w, h, t) {
    g.fillStyle = '#020306'; g.fillRect(0, 0, w, h);
    const cols = 72, cell = w / cols, rows = Math.ceil(h / cell);
    const mask = glyphMask(cols, rows), A = asciiAtlas(w, h, cell, rows);
    const flick = Math.floor(t * 12) % 12;                // les caractères changent 12 fois par tour
    g.drawImage(A.dots, 0, 0);                             // la matrice de points, dessinée une fois
    // 8 déc. (MYd : « ça fait bugger tout ») : ~7 000 fillText par image bloquaient la page (11 images/s).
    // Les caractères sont des vignettes déjà dessinées, l'intensité passe par globalAlpha, une couleur par passe.
    const sq = cell * 0.84, half = cell * 0.42, gw = A.size, gh = A.size / 2;
    const passes = [[], [], []];                           // carrés bleus, carrés blancs, caractères [x, y, a, sprite]
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = (i + 0.5) * cell, y = (j + 0.5) * cell, m = mask[j * cols + i];
        if (m > 0.35) {
          const wave = 0.5 + 0.5 * Math.sin(TAU * (t * 2 - i / cols * 1.4 - j / rows * 0.6));
          const r = hash(i, j, flick);
          if (r < 0.1) passes[0].push(x, y, 0.55 + wave * 0.45, 0);
          else if (r < 0.22) passes[1].push(x, y, 0.5 + wave * 0.5, 0);
          else passes[2].push(x, y, (0.35 + wave * 0.65) * Math.min(1, m * 1.3), A.white[Math.floor(hash(i, j, flick + 99) * A.white.length)]);
        } else {
          // La pluie : chaque colonne descend un nombre entier de fois par tour.
          const speed = 1 + Math.floor(hash(i, 7) * 2), head = (hash(i, 3) + t * speed) % 1;
          const d = (head * (rows + 12) - j + rows + 12) % (rows + 12);
          if (d < 8 && hash(i, 5) < 0.45) passes[2].push(x, y, (1 - d / 8) * 0.35, A.rain[Math.floor(hash(i, j, flick) * A.rain.length)]);
        }
      }
    }
    const a0 = g.globalAlpha;
    for (const [k, color] of [[0, 'rgb(61,123,255)'], [1, 'rgb(235,240,255)']]) {
      g.fillStyle = color;
      const q = passes[k];
      for (let n = 0; n < q.length; n += 4) { g.globalAlpha = a0 * q[n + 2]; g.fillRect(q[n] - half, q[n + 1] - half, sq, sq); }
    }
    const q = passes[2];
    for (let n = 0; n < q.length; n += 4) { g.globalAlpha = a0 * q[n + 2]; g.drawImage(q[n + 3], q[n] - gh, q[n + 1] - gh, gw, gw); }
    g.globalAlpha = a0;
  },

  aurora(g, w, h, t) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#040a1c'); bg.addColorStop(1, '#0a0620');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (const [color, phase] of [['#2fd07055', 0], ['#4d9fff55', 1.7], ['#b05cff44', 3.4]]) {
      g.beginPath();
      for (let x = 0; x <= w; x += Math.max(4, w / 100)) {
        const y = h * 0.42 + Math.sin(x / w * TAU * 1.5 + t * TAU + phase) * h * 0.12 + Math.sin(x / w * TAU * 3 - t * TAU * 2 + phase) * h * 0.04;
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.lineTo(w, h * 0.9); g.lineTo(0, h * 0.9); g.closePath();
      const f = g.createLinearGradient(0, h * 0.25, 0, h * 0.9);
      f.addColorStop(0, color); f.addColorStop(1, color.slice(0, 7) + '00');
      g.fillStyle = f; g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  },

  /** Pluie de R$ : des pièces dorées qui tombent en tournant, sur trois plans. */
  coins(g, w, h, t) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#04130d'); bg.addColorStop(1, '#020806');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const halo = g.createRadialGradient(w / 2, h * 0.35, 0, w / 2, h * 0.35, w * 0.7);
    halo.addColorStop(0, 'rgba(47,208,112,.18)'); halo.addColorStop(1, 'rgba(47,208,112,0)');
    g.fillStyle = halo; g.fillRect(0, 0, w, h);
    const base = Math.min(w, h) * 0.05;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    // Du plus loin au plus près : les petites pièces pâles derrière.
    for (const c of [...COINS].sort((a, b) => a.z - b.z)) {
      const r = base * (0.45 + c.z * 0.9);
      const y = (((c.y + t * c.laps) % 1) * (h + 4 * r)) - 2 * r;   // un nombre entier de chutes par boucle
      const x = c.x * w + Math.sin(t * TAU + c.sway) * r * 0.6;
      const flip = Math.cos(t * TAU * c.spin + c.ph);                  // la pièce tourne sur elle-même
      const sx = Math.max(0.08, Math.abs(flip));
      g.save(); g.translate(x, y); g.scale(sx, 1);
      g.globalAlpha = 0.35 + c.z * 0.65;
      const face = g.createLinearGradient(-r, -r, r, r);
      face.addColorStop(0, flip > 0 ? '#ffe58a' : '#f5c542'); face.addColorStop(0.55, '#e0a52a'); face.addColorStop(1, '#8a5a12');
      g.fillStyle = face; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,240,190,.55)'; g.lineWidth = r * 0.12; g.beginPath(); g.arc(0, 0, r * 0.78, 0, TAU); g.stroke();
      if (sx > 0.45) { g.fillStyle = 'rgba(110,64,8,.85)'; g.font = `900 ${Math.round(r * 0.8)}px "Onest", system-ui, sans-serif`; g.fillText('R$', 0, r * 0.05); }
      g.restore();
    }
    g.globalAlpha = 1; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  },

  /** Or : des bulles de lumière dorée qui montent lentement, un fond de velours. */
  bokeh(g, w, h, t) {
    const bg = g.createRadialGradient(w * 0.3, h * 0.2, 0, w * 0.5, h * 0.5, Math.max(w, h));
    bg.addColorStop(0, '#2a1a06'); bg.addColorStop(0.5, '#120b04'); bg.addColorStop(1, '#050302');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    const base = Math.min(w, h) * 0.09;
    for (const b of BOKEH) {
      const r = base * (0.3 + b.z * 1.1);
      const y = (1 - ((b.y + t * b.laps) % 1)) * (h + 2 * r) - r;       // elles montent, en boucle
      const x = b.x * w + Math.sin(t * TAU * b.laps + b.ph) * r * 0.5;
      const a = (0.1 + (1 - b.z) * 0.22) * (0.75 + 0.25 * Math.sin(t * TAU * 2 + b.ph));
      const col = b.hue < 0.7 ? '255,196,92' : '255,140,60';
      const f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, `rgba(${col},${a})`); f.addColorStop(0.7, `rgba(${col},${a * 0.8})`); f.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  },

  /** Carbone : une trame de fibre, un reflet qui la traverse, un liseré bleu. */
  carbon(g, w, h, t) {
    g.fillStyle = weave(g, Math.max(6, w / 90)); g.fillRect(0, 0, w, h);
    const v = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    // Le reflet part et finit hors de l'image : la boucle ne saute pas.
    const band = w * 0.35, x = -band * 2 - h + t * (w + band * 4 + 2 * h);   // + h : le reflet est en biais, une carte en hauteur le garderait visible
    const s = g.createLinearGradient(x - band, 0, x + band, h * 0.4);
    s.addColorStop(0, 'rgba(160,200,255,0)'); s.addColorStop(0.5, 'rgba(170,205,255,.26)'); s.addColorStop(1, 'rgba(160,200,255,0)');
    g.fillStyle = s; g.fillRect(0, 0, w, h);
    const edge = g.createLinearGradient(0, 0, w, 0);
    const p = (t * 2) % 1;
    const on = Math.sin(p * Math.PI) * 0.9;              // s'éteint aux deux bouts : pas de saut quand il repart
    edge.addColorStop(0, 'rgba(77,159,255,0)'); edge.addColorStop(Math.max(0.001, p * 0.999), `rgba(77,159,255,${on})`); edge.addColorStop(1, 'rgba(77,159,255,0)');
    g.fillStyle = edge; g.fillRect(0, h - Math.max(2, h * 0.004), w, Math.max(2, h * 0.004));
  },

  grid(g, w, h, t) {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#06021a'); sky.addColorStop(0.55, '#1a0638'); sky.addColorStop(1, '#05010f');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const hy = h * 0.52, k = w / 1080;
    const sun = g.createLinearGradient(0, hy - w * 0.3, 0, hy);
    sun.addColorStop(0, '#ffd166'); sun.addColorStop(1, '#ff3d9a');
    g.save(); g.beginPath(); g.arc(w / 2, hy, w * 0.26, Math.PI, 0); g.clip();
    g.fillStyle = sun; g.fillRect(0, 0, w, hy);
    g.fillStyle = '#1a0638';
    for (let i = 0; i < 6; i++) g.fillRect(0, hy - (18 + i * 26) * k, w, (3 + i * 1.6) * k);
    g.restore();
    g.strokeStyle = '#ff3d9aaa'; g.lineWidth = Math.max(1, 2 * k);
    for (let i = -16; i <= 16; i++) { g.beginPath(); g.moveTo(w / 2 + i * 14 * k, hy); g.lineTo(w / 2 + i * w * 0.14, h); g.stroke(); }
    for (let n = 0; n < 12; n++) {
      const p = (n + t) / 12;                           // les lignes avancent vers nous, en boucle
      if (p >= 1) continue;
      const y = hy + Math.pow(p, 2.2) * (h - hy);
      g.strokeStyle = `rgba(0,229,255,${p * 0.75})`;   // née invisible à l'horizon : pas de saut à la boucle
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    }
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
  const data = choice?.id === 'custom' && typeof choice.data === 'string' ? choice.data : '';
  if (/^data:video\//.test(data)) return videoSource(URL.createObjectURL(await (await fetch(data)).blob()));
  if (/^data:image\/gif/.test(data) && 'ImageDecoder' in globalThis) {
    const anim = await gifSource(await (await fetch(data)).arrayBuffer()).catch(() => null);
    if (anim) return anim;
  }
  if (/^data:image\//.test(data)) return still(await loadImg(data));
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
