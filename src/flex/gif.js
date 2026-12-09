/**
 * ==========================================================================
 *  ENCODEUR GIF
 * --------------------------------------------------------------------------
 *  Les navigateurs savent lire un GIF, pas en écrire un. Celui-ci vise une
 *  carte Flex animée propre et légère :
 *
 *  - une palette commune (255 couleurs + 1 transparente) pour toutes les
 *    images, sans scintillement de l'une à l'autre, choisie par coupe médiane
 *    sur 64 niveaux par canal ; chaque couleur est la moyenne des vrais pixels ;
 *  - un tramage ordonné (Bayer 8 × 8) léger : plus de bandes dans les dégradés
 *    et les flous, et un motif fixe, identique d'une image à l'autre ;
 *  - seules les zones qui changent sont réécrites : un pixel resté (presque) le
 *    même devient transparent et laisse voir l'image précédente. Les longues
 *    plages transparentes ne pèsent presque rien une fois compressées (LZW).
 *
 *  Usage :
 *    const enc = new GifEncoder(w, h);
 *    enc.palette(frames);                  // ImageData[] (ou un échantillon), à n'importe quelle taille
 *    // ou enc.palette(null, autre.colors)  : la palette d'un autre encodeur
 *    for (const f of frames) await enc.add(f, delayMs);
 *    const blob = enc.finish();
 * ==========================================================================
 */

const BITS = 6;                       // précision par canal (64 niveaux)
const SIDE = 1 << BITS;
const SHIFT = 8 - BITS;
const binOf = (r, g, b) => ((r >> SHIFT) << (2 * BITS)) | ((g >> SHIFT) << BITS) | (b >> SHIFT);
const COLORS = 255;                   // la 256e est la transparence
const CLEAR = 255;
const DITHER = 14;                    // amplitude du tramage (± 7 niveaux sur 255)
const KEEP = 160;                     // écart (pondéré) sous lequel un pixel ne change pas : ± 4 niveaux environ

// Seuils de Bayer 8 × 8, centrés sur 0, en niveaux.
const BAYER = (() => {
  const m = [[0, 2], [3, 1]];
  let cur = m;
  for (let n = 2; n < 8; n *= 2) {
    const next = Array.from({ length: n * 2 }, () => new Array(n * 2));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = cur[y][x] * 4;
      next[y][x] = v; next[y][x + n] = v + 2; next[y + n][x] = v + 3; next[y + n][x + n] = v + 1;
    }
    cur = next;
  }
  return Int8Array.from(cur.flat(), v => Math.round((v / 64 - 0.5 + 1 / 128) * DITHER));
})();

const dist = (r1, g1, b1, r2, g2, b2) => (r1 - r2) ** 2 * 2 + (g1 - g2) ** 2 * 4 + (b1 - b2) ** 2 * 3;

/** Coupe médiane : jusqu'à `max` couleurs, chacune la moyenne de ses vrais pixels. */
function medianCut(hist, sums, max) {
  const chan = (bin, c) => (bin >> ((2 - c) * BITS)) & (SIDE - 1);
  const boxOf = (bins) => {
    let n = 0, axis = 0, span = -1;
    for (const b of bins) n += hist[b];
    for (let c = 0; c < 3; c++) {
      let lo = SIDE, hi = -1;
      for (const b of bins) { const v = chan(b, c); if (v < lo) lo = v; if (v > hi) hi = v; }
      if (hi - lo > span) { span = hi - lo; axis = c; }
    }
    return { bins, n, axis, span };
  };
  const all = [];
  for (let i = 0; i < hist.length; i++) if (hist[i]) all.push(i);
  if (!all.length) return [[0, 0, 0]];
  const boxes = [boxOf(all)];
  while (boxes.length < max) {
    // La boîte la plus « lourde » (pixels × étendue) : une petite couleur vive garde sa place.
    let bi = -1, best = 0;
    boxes.forEach((box, i) => {
      const score = box.bins.length > 1 ? box.n * (box.span + 1) : 0;
      if (score > best) { best = score; bi = i; }
    });
    if (bi < 0) break;
    const { bins, n, axis } = boxes[bi];
    bins.sort((a, b) => chan(a, axis) - chan(b, axis));
    let acc = 0, cut = 1;
    for (let i = 0; i < bins.length; i++) { acc += hist[bins[i]]; if (acc >= n / 2) { cut = Math.max(1, Math.min(bins.length - 1, i)); break; } }
    boxes.splice(bi, 1, boxOf(bins.slice(0, cut)), boxOf(bins.slice(cut)));
  }
  return boxes.map(({ bins, n }) => {
    let r = 0, g = 0, b = 0;
    for (const bin of bins) { r += sums[bin * 3]; g += sums[bin * 3 + 1]; b += sums[bin * 3 + 2]; }
    return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  });
}

/** Compression LZW du format GIF, codes de longueur variable (table en tableau typé). */
function lzw(indices, minSize) {
  const clear = 1 << minSize, end = clear + 1;
  const out = [];
  let cur = 0, curBits = 0, size = minSize + 1;
  const emit = (code) => {
    cur |= code << curBits; curBits += size;
    while (curBits >= 8) { out.push(cur & 255); cur >>>= 8; curBits -= 8; }
  };
  const table = new Int16Array(4096 << 8).fill(-1);     // [préfixe, octet] → code
  const used = new Int32Array(4096);
  let nUsed = 0, next = end + 1;
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const hit = table[key];
    if (hit >= 0) { prefix = hit; continue; }
    emit(prefix);
    if (next < 4096) {
      table[key] = next++; used[nUsed++] = key;
      if (next > (1 << size) && size < 12) size++;
    } else {
      emit(clear);
      for (let j = 0; j < nUsed; j++) table[used[j]] = -1;
      nUsed = 0; next = end + 1; size = minSize + 1;
    }
    prefix = k;
  }
  emit(prefix);
  emit(end);
  if (curBits > 0) out.push(cur & 255);
  return out;
}

export class GifEncoder {
  constructor(width, height) {
    this.w = width; this.h = height;
    this.parts = [];
    this.colors = null;
    this.lookup = new Int16Array(SIDE * SIDE * SIDE).fill(-1);
    this.shown = null;                 // ce qu'affiche le GIF à cet instant (indices), pour ne réécrire que ce qui change
  }

  /** La palette commune, à partir d'un échantillon des images. */
  palette(frames, colors = null) {
    if (colors) { this.colors = colors; this.header(); return; }
    const hist = new Uint32Array(SIDE * SIDE * SIDE), sums = new Float64Array(SIDE * SIDE * SIDE * 3);
    for (const f of frames) {
      const d = f.data;
      for (let i = 0; i < d.length; i += 4 * 2) {
        const bin = binOf(d[i], d[i + 1], d[i + 2]);
        hist[bin]++; sums[bin * 3] += d[i]; sums[bin * 3 + 1] += d[i + 1]; sums[bin * 3 + 2] += d[i + 2];
      }
    }
    this.colors = medianCut(hist, sums, COLORS);
    while (this.colors.length < 256) this.colors.push([0, 0, 0]);
    this.header();
  }

  /** La couleur de palette la plus proche d'une case (mémorisée). */
  nearest(bin) {
    const hit = this.lookup[bin];
    if (hit >= 0) return hit;
    const step = 255 / (SIDE - 1);
    const r = ((bin >> (2 * BITS)) & (SIDE - 1)) * step, g = ((bin >> BITS) & (SIDE - 1)) * step, b = (bin & (SIDE - 1)) * step;
    let best = 0, d = Infinity;
    for (let i = 0; i < COLORS; i++) {
      const c = this.colors[i], e = dist(c[0], c[1], c[2], r, g, b);
      if (e < d) { d = e; best = i; }
    }
    this.lookup[bin] = best;
    return best;
  }

  header() {
    const { w, h } = this;
    const bytes = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, w & 255, w >> 8, h & 255, h >> 8, 0xF7, 0, 0];
    for (const c of this.colors) bytes.push(c[0], c[1], c[2]);
    // Boucle infinie (extension NETSCAPE2.0).
    bytes.push(0x21, 0xFF, 0x0B, ...[...'NETSCAPE2.0'].map(ch => ch.charCodeAt(0)), 0x03, 0x01, 0, 0, 0);
    this.parts.push(new Uint8Array(bytes));
  }

  /** Ajoute une image (ImageData à la taille de l'encodeur), affichée `delay` ms. */
  async add(frame, delay) {
    const d = frame.data, { w, h, colors } = this, n = w * h;
    const idx = new Uint8Array(n);
    const first = !this.shown;
    if (first) this.shown = new Uint8Array(n);
    const shown = this.shown;
    for (let y = 0, p = 0; y < h; y++) {
      const row = (y & 7) << 3;
      for (let x = 0; x < w; x++, p++) {
        const i = p << 2, r = d[i], g = d[i + 1], b = d[i + 2];
        if (!first) {
          // Presque pareil que ce qui est déjà affiché : on garde l'image précédente (transparent).
          const c = colors[shown[p]];
          if (dist(c[0], c[1], c[2], r, g, b) < KEEP) { idx[p] = CLEAR; continue; }
        }
        const o = BAYER[row | (x & 7)];
        const q = this.nearest(binOf(clamp8(r + o), clamp8(g + o), clamp8(b + o)));
        if (!first && q === shown[p]) { idx[p] = CLEAR; continue; }   // même couleur (tramée) qu'avant : rien à réécrire
        idx[p] = q; shown[p] = q;
      }
    }
    const cs = Math.max(2, Math.round(delay / 10));
    // Disposition 1 (on garde l'image), et transparence sur l'indice 255 après la première.
    const head = [0x21, 0xF9, 0x04, first ? 0x04 : 0x05, cs & 255, cs >> 8, CLEAR, 0,
      0x2C, 0, 0, 0, 0, w & 255, w >> 8, h & 255, h >> 8, 0, 8];
    const data = lzw(idx, 8);
    const blocks = new Uint8Array(data.length + Math.ceil(data.length / 255) + 1);
    let o = 0;
    for (let i = 0; i < data.length; i += 255) {
      const len = Math.min(255, data.length - i);
      blocks[o++] = len;
      for (let j = 0; j < len; j++) blocks[o++] = data[i + j];
    }
    blocks[o] = 0;
    this.parts.push(new Uint8Array(head), blocks);
    await breathe();
  }

  /** Le poids écrit jusqu'ici, en octets. */
  get size() { return this.parts.reduce((n, p) => n + p.length, 0); }

  finish() {
    this.parts.push(new Uint8Array([0x3B]));
    return new Blob(this.parts, { type: 'image/gif' });
  }
}

/**
 * Laisse respirer l'interface entre deux images. Un message plutôt que setTimeout : dans un onglet
 * passé en arrière-plan, setTimeout est freiné à une fois par seconde et l'export durait des minutes.
 */
export const breathe = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });

const clamp8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
