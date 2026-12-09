/**
 * Un QR code (ISO/IEC 18004), sans bibliothèque : mode octets, correction M (15 %), versions 1 à 10,
 * jusqu'à 213 octets. Sert à mettre la clé 2FA sur le téléphone (lien otpauth://, ~120 octets) :
 * le QR est dessiné ici, la clé ne part vers aucun service.
 * Suit la construction de référence de Nayuki (« QR Code generator library », MIT) ; tools/test-qr.mjs
 * relit chaque QR avec un décodeur écrit à part (format, Reed-Solomon, données).
 */

// Par version : [octets de correction par bloc, [blocs, octets de données par bloc], …] (niveau M).
const BLOCKS = [null,
  [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]],
  [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
export const MAX_VERSION = 10;

// Corps de Galois GF(256), polynôme 0x11D.
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
export const gfMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
export const gfExp = (i) => EXP[i % 255];

/** Les `n` octets de correction Reed-Solomon de `data`. */
export function reedSolomon(data, n) {
  let g = [1];                                   // (x + α^0)(x + α^1)…, coefficients du plus haut degré
  for (let i = 0; i < n; i++) {
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) { next[j] ^= g[j]; next[j + 1] ^= gfMul(g[j], EXP[i]); }
    g = next;
  }
  const r = new Array(n).fill(0);
  for (const d of data) {
    const f = d ^ r.shift();
    r.push(0);
    for (let i = 0; i < n; i++) r[i] ^= gfMul(g[i + 1], f);
  }
  return r;
}

const dataCapacity = (v) => BLOCKS[v].slice(1).reduce((s, [n, k]) => s + n * k, 0);
const countBits = (v) => (v < 10 ? 8 : 16);

/** Les octets du QR de version `v` (données puis correction, entrelacés). */
function codewords(bytes, v) {
  const [ec, ...groups] = BLOCKS[v];
  const sizes = groups.flatMap(([n, k]) => Array(n).fill(k));
  const cap = dataCapacity(v);
  const bits = [];
  const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(0b0100, 4);                                // mode octets
  put(bytes.length, countBits(v));
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap * 8 - bits.length));    // fin
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; data.length < cap; pad ^= 0xec ^ 0x11) data.push(pad);
  const blocks = [];
  let o = 0;
  for (const k of sizes) { const b = data.slice(o, o += k); blocks.push([b, reedSolomon(b, ec)]); }
  const out = [];
  for (let i = 0; i < Math.max(...sizes); i++) for (const [b] of blocks) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < ec; i++) for (const [, e] of blocks) out.push(e[i]);
  return out;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0];
export const QR_MASKS = MASKS;

/** Les 15 bits de format (niveau M = 00, puis le masque), BCH(15,5) masqué par 0x5412. */
export function formatBits(mask) {
  const data = mask;                             // niveau M : 00
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/** Le pénalité d'un masque (ISO 18004, 7.8.3) : le plus bas se lit le mieux. */
function penalty(m) {
  const n = m.length;
  let p = 0, dark = 0;
  for (let pass = 0; pass < 2; pass++) {
    const at = pass ? (i, j) => m[j][i] : (i, j) => m[i][j];
    for (let i = 0; i < n; i++) {
      let run = 1;
      for (let j = 1; j <= n; j++) {
        if (j < n && at(i, j) === at(i, j - 1)) run++;
        else { if (run >= 5) p += run - 2; run = 1; }
      }
      for (let j = 0; j + 11 <= n; j++) {
        const s = Array.from({ length: 11 }, (_, k) => at(i, j + k)).join('');
        if (s === '10111010000' || s === '00001011101') p += 40;
      }
    }
  }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const c = m[y][x];
    if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3;
  }
  for (const row of m) for (const c of row) dark += c;
  return p + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}

/** La matrice du QR de `text` : tableau de lignes de 0 (clair) et 1 (foncé), sans la marge. */
export function qrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text));
  let v = 1;
  while (v <= MAX_VERSION && 4 + countBits(v) + bytes.length * 8 > dataCapacity(v) * 8) v++;
  if (v > MAX_VERSION) throw new Error('QR : texte trop long');
  const size = v * 4 + 17;
  const m = Array.from({ length: size }, () => new Array(size).fill(0));
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, on) => { m[y][x] = on ? 1 : 0; fn[y][x] = true; };

  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }      // lignes de synchronisation
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {                       // repères des coins
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && y >= 0 && x < size && y < size) set(x, y, d !== 2 && d !== 4);
    }
  }
  const al = ALIGN[v], last = al.length - 1;                                             // motifs d'alignement
  al.forEach((cy, i) => al.forEach((cx, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const drawFormat = (mask) => {
    const bits = formatBits(mask), bit = (i) => (bits >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, 1);                         // le module toujours foncé
  };
  drawFormat(0);                                 // réserve la place ; le vrai format vient avec le masque
  if (v >= 7) {
    let rem = v;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (v << 12) | rem;
    for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3), b = Math.floor(i / 3), on = (bits >>> i) & 1; set(a, b, on); set(b, a, on); }
  }

  const cw = codewords(bytes, v);                // en zigzag, deux colonnes à la fois, de bas en haut puis de haut en bas
  let k = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const up = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j, y = up ? size - 1 - vert : vert;
        if (fn[y][x]) continue;
        m[y][x] = k < cw.length * 8 ? (cw[k >>> 3] >>> (7 - (k & 7))) & 1 : 0;
        k++;
      }
    }
  }

  const applyMask = (i) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[i](x, y)) m[y][x] ^= 1; };
  let best = 0, bestScore = Infinity;
  for (let i = 0; i < 8; i++) {
    applyMask(i); drawFormat(i);
    const s = penalty(m);
    if (s < bestScore) { best = i; bestScore = s; }
    applyMask(i);                                // le masque est son propre inverse
  }
  applyMask(best); drawFormat(best);
  return m;
}

/** Le QR de `text` en SVG (marge de 4 modules, foncé sur blanc : les applis lisent mal l'inverse). */
export function qrSvg(text, px = 200) {
  const m = qrMatrix(text), n = m.length + 8;
  let d = '';
  m.forEach((row, y) => row.forEach((c, x) => { if (c) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img">`
    + `<rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
