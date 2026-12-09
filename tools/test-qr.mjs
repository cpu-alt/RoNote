// Le QR code (src/common/qr.js) : valeurs de référence de la norme, puis chaque QR relu par un
// décodeur écrit à part ici (sa propre carte des zones fixes, son propre zigzag), qui vérifie la
// correction Reed-Solomon de chaque bloc et retrouve le texte d'origine.
import { qrMatrix, reedSolomon, formatBits, gfMul, gfExp, QR_MASKS } from '../src/common/qr.js';

let ok = 0, ko = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { ok++; console.log('  ✓', name); } else { ko++; console.log('  ✗', name, '→', JSON.stringify(got), '≠', JSON.stringify(want)); }
};

// « HELLO WORLD » en 1-M (exemple classique de la norme, données déjà codées) : ses 10 octets de correction.
eq('Reed-Solomon : exemple de référence 1-M',
  reedSolomon([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10),
  [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
// Les 8 chaînes de format du niveau M (table de la norme).
const FORMAT_M = ['101010000010010', '101000100100101', '101111001111100', '101101101001011',
  '100010111111001', '100000011001110', '100111110010111', '100101010100000'];
eq('format : les 8 masques du niveau M', [0, 1, 2, 3, 4, 5, 6, 7].map(i => formatBits(i).toString(2).padStart(15, '0')), FORMAT_M);
const VERSION_INFO = { 7: '000111110010010100', 8: '001000010110111100', 9: '001001101010011001', 10: '001010010011010011' };

/* ------------------------------ le décodeur ------------------------------ */
const BLOCKS = { 1: [10, [1, 16]], 2: [16, [1, 28]], 3: [26, [1, 44]], 4: [18, [2, 32]], 5: [24, [2, 43]], 6: [16, [4, 27]],
  7: [18, [4, 31]], 8: [22, [2, 38], [2, 39]], 9: [22, [3, 36], [2, 37]], 10: [26, [4, 43], [1, 44]] };
const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };

function decode(m) {
  const n = m.length, v = (n - 17) / 4;
  const isFixed = (x, y) => {
    if ((x < 9 && y < 9) || (x >= n - 8 && y < 9) || (x < 9 && y >= n - 8)) return true;       // repères + format
    if (x === 6 || y === 6) return true;                                                         // synchronisation
    if (v >= 7 && ((x < 6 && y >= n - 11 && y < n - 8) || (y < 6 && x >= n - 11 && x < n - 8))) return true;
    const al = ALIGN[v];
    for (const cy of al) for (const cx of al) {
      if ((cx < 9 && cy < 9) || (cx > n - 9 && cy < 9) || (cx < 9 && cy > n - 9)) continue;
      if (Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 2) return true;
    }
    return false;
  };
  // Format, copie autour du repère haut-gauche : bits 14 → 0.
  const fpos = [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0]];
  const fstr = fpos.map(([x, y]) => m[y][x]).join('');
  const fstr2 = [...Array(7)].map((_, i) => m[n - 1 - i][8]).join('') + [...Array(8)].map((_, i) => m[8][n - 8 + i]).join('');
  const mask = FORMAT_M.indexOf(fstr);
  if (mask < 0 || fstr2 !== fstr) throw new Error('format illisible ' + fstr + ' / ' + fstr2);
  if (m[n - 8][8] !== 1) throw new Error('module foncé absent');
  if (v >= 7) {
    // Bloc haut-droit, lu du bit 17 au bit 0.
    let s = '';
    for (let i = 17; i >= 0; i--) s += m[Math.floor(i / 3)][n - 11 + (i % 3)];
    if (s !== VERSION_INFO[v]) throw new Error('version illisible');
  }
  // Zigzag : colonnes deux par deux depuis la droite, en montant puis en descendant.
  const bits = [];
  let dir = -1;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let k = 0; k < n; k++) {
      const y = dir < 0 ? n - 1 - k : k;
      for (const x of [col, col - 1]) if (!isFixed(x, y)) bits.push(m[y][x] ^ (QR_MASKS[mask](x, y) ? 1 : 0));
    }
    dir = -dir;
  }
  const [ec, ...groups] = BLOCKS[v];
  const sizes = groups.flatMap(([c, k]) => Array(c).fill(k));
  const total = sizes.reduce((a, b) => a + b, 0) + ec * sizes.length;
  const bytes = [];
  for (let i = 0; i < total; i++) bytes.push(parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));
  const blocks = sizes.map(() => []);
  let p = 0;
  for (let i = 0; i < Math.max(...sizes); i++) sizes.forEach((s, b) => { if (i < s) blocks[b].push(bytes[p++]); });
  for (let i = 0; i < ec; i++) blocks.forEach(b => b.push(bytes[p++]));
  // Chaque bloc doit s'annuler en α^0 … α^(ec-1) (syndromes nuls).
  for (const b of blocks) for (let i = 0; i < ec; i++) {
    let s = 0;
    for (const c of b) s = gfMul(s, gfExp(i)) ^ c;
    if (s) throw new Error('correction fausse');
  }
  const data = blocks.flatMap((b, i) => b.slice(0, sizes[i]));
  const dbits = data.flatMap(d => [7, 6, 5, 4, 3, 2, 1, 0].map(k => (d >> k) & 1));
  const read = (o, len) => parseInt(dbits.slice(o, o + len).join(''), 2);
  if (read(0, 4) !== 4) throw new Error('pas en mode octets');
  const cb = v < 10 ? 8 : 16, len = read(4, cb);
  return new TextDecoder().decode(new Uint8Array([...Array(len)].map((_, i) => read(4 + cb + i * 8, 8))));
}

const samples = [
  'A',
  'otpauth://totp/Roblox:wars_choing?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Roblox',
  'otpauth://totp/Roblox:un_pseudo_tres_long_20?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Roblox&algorithm=SHA1&digits=6&period=30',
  'é€😀 accents et emoji',
  'x'.repeat(150),
  'y'.repeat(213)
];
for (const s of samples) {
  const m = qrMatrix(s);
  let got;
  try { got = decode(m); } catch (e) { got = 'ERREUR ' + e.message; }
  eq(`relu à l’identique (version ${(m.length - 17) / 4}, ${new TextEncoder().encode(s).length} octets)`, got, s);
}
let threw = false;
try { qrMatrix('z'.repeat(214)); } catch { threw = true; }
eq('trop long : refusé', threw, true);

console.log(`\n${ok} réussis, ${ko} échoués.`);
if (ko) process.exit(1);
