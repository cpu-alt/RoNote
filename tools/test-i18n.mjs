// Traductions : tout texte du code a son anglais, et l'allemand suit l'anglais. Couvre tout src/, y compris
// les textes passés par une fonction intermédiaire (repérés à leur {variable}).
// Usage : node tools/test-i18n.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { dictFor } from '../src/common/i18n.js';
import { DE } from '../src/common/i18n-de.js';

let passed = 0, failed = 0;
function check(label, got, expected) {
  const g = JSON.stringify(got), e = JSON.stringify(expected);
  if (g === e) { console.log(`  ✓ ${label}`); passed++; }
  else { console.error(`  ✗ ${label}\n      attendu ${e}\n      obtenu  ${g}`); failed++; }
}

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const walk = (d) => readdirSync(d).flatMap(f => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
});
// Ni les dictionnaires, ni la toile compilée de Mass send (src/mass/flow), ni le journal (bilingue à part).
const files = walk(SRC).filter(f => !/i18n(-de)?\.js$|[\\/]flow[\\/]|changelog\.js$/.test(f));
const en = dictFor('en');
const unwrap = (raw) => raw.replace(/\\(['"\\])/g, '$1').replace(/\\n/g, '\n');
const STR = `'((?:[^'\\\\\\n]|\\\\.)*)'|"((?:[^"\\\\\\n]|\\\\.)*)"`;
const CALL = new RegExp(`(?<![\\w.$])t\\(\\s*(?:${STR})`, 'g');
const LIT = new RegExp(STR, 'g');

console.log('\nTraductions');
const missing = new Set(), templates = new Set();
let calls = 0;
for (const f of files) {
  const where = relative(SRC, f).replace(/\\/g, '/');
  const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const m of code.matchAll(CALL)) {
    const fr = unwrap(m[1] ?? m[2] ?? '');
    if (!/[A-Za-zÀ-ÿ]/.test(fr)) continue;
    calls++;
    if (!(fr in en)) missing.add(`${where} → ${fr}`);
  }
  // Un texte à {variable} qui n'est pas dans le dictionnaire : une phrase passée à t() par une autre fonction
  // (whyText…) et dont la clé a divergé. `${…}` est un gabarit JavaScript, pas une variable de traduction.
  for (const m of code.matchAll(LIT)) {
    const s = unwrap(m[1] ?? m[2] ?? '');
    if (/(?<!\$)\{[a-z]\w*\}/i.test(s) && / /.test(s) && !/\$\{|[<>=;]/.test(s) && !(s in en)) templates.add(`${where} → ${s}`);
  }
}
check(`${calls} appels à t() dans ${files.length} fichiers : tous traduits en anglais`, [...missing], []);
check('les textes à {variable} sont tous dans le dictionnaire', [...templates], []);
const vars = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
check('anglais : mêmes {variables} que le français', Object.keys(en).filter(k => vars(en[k]) !== vars(k)), []);
check('allemand : toutes les phrases traduites', Object.keys(en).filter(k => !(k in DE)), []);
check('allemand : mêmes {variables} que le français', Object.keys(DE).filter(k => vars(DE[k]) !== vars(k)), []);

console.log(`\n${passed} réussis, ${failed} échoués.`);
process.exit(failed ? 1 : 0);
