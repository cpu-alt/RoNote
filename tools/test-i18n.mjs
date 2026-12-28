// Traductions : tout texte du code a son anglais, et chaque autre langue (common/lang/*.json) suit l'anglais. Couvre tout src/, y compris
// les textes passés par une fonction intermédiaire (repérés à leur {variable}).
// Usage : node tools/test-i18n.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { dictFor, LANGS } from '../src/common/i18n.js';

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
const files = walk(SRC).filter(f => !/i18n\.js$|[\\/]flow[\\/]|changelog\.js$/.test(f));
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
const others = Object.keys(LANGS).filter(l => l !== 'fr' && l !== 'en');
for (const l of others) {
  const words = JSON.parse(readFileSync(join(SRC, 'common/lang', `${l}.json`), 'utf8'));
  check(`${LANGS[l]} : toutes les phrases traduites`, Object.keys(en).filter(k => !words[k]), []);
  check(`${LANGS[l]} : mêmes {variables} que le français, rien de trop`, Object.keys(words).filter(k => !(k in en) || vars(words[k]) !== vars(k)), []);
}

// Sur roblox.com : chaque L(français, anglais) des scripts de contenu, trous remplis par un nombre, a sa traduction.
globalThis.document = { documentElement: { lang: 'en' } };
for (const f of ['lang-more', 'lang-de']) (0, eval)(readFileSync(join(SRC, `content/${f}.js`), 'utf8'));
const PAIR = new RegExp(`(?<![\\w.$])L\\(\\s*(?:${STR}|\`[^\`]*\`)\\s*,\\s*(?:'((?:[^'\\\\\\n]|\\\\.)*)'|"((?:[^"\\\\\\n]|\\\\.)*)"|\`([^\`]*)\`)`, 'g'), said = new Set();
for (const f of files.filter(f => /[\\/]content[\\/]/.test(f))) for (const m of readFileSync(f, 'utf8').matchAll(PAIR)) {
  const s = m[5] != null ? m[5].replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '7') : unwrap(m[3] ?? m[4]);
  if (/[a-z]{3}/i.test(s) && !s.includes('$')) said.add(s);
}
for (const l of others.filter(l => l !== 'de')) {
  document.documentElement.lang = l;
  // Les mots gardés en anglais sont dans le dictionnaire de départ : RoNoteWords ne les répète pas.
  const same = /^(Trade|Value|RAP|Studio|Item|Limiteds?|Rolimon|RoNote|Discord|Robux|Proof|Demand|Total|Premium|Elite|Online|Offline|Mass send|Trade ads?|Deal|Neuronal|Serial|Avatar|Outfit|Upgrade|Downgrade|Trend|Status|Normal|Reset|Volume|Projected|Hold|Emotes?|Store|Popup|Best price|Unique items|Limited|Profit|Global|Bio|Chat|Terrible|Items|Trades|Owners|Top (limiteds|projected|owners)|USD|Watchlist|Link|Rank|Account|Stop|In Studio|77 ago)$|^(RoNote|Trade|Value|RAP|Rolimon)\b/i;
  check(`${LANGS[l]} : les ${said.size} phrases de RoNote sur Roblox`, [...said].filter(s => globalThis.RoNoteDE(s) === s && !same.test(s)), []);
}
document.documentElement.lang = 'pt-br';
check('une phrase à trous : le nombre reste, le reste est traduit', [globalThis.RoNoteDE('3d ago'), globalThis.RoNoteDE('Trade with @Yuki'), globalThis.RoNoteDE('zzz 3')].map(s => [s.includes('ago') || s.includes('with'), /3|Yuki/.test(s)]), [[false, true], [false, true], [false, true]]);
const deep = globalThis.RoNoteDeep({ a: 'Yesterday', b: ['Today'], c: (n) => `${n} days`, d: 4 });
check('RoNoteDeep : textes, listes et fonctions', [deep.a !== 'Yesterday', deep.b[0] !== 'Today', deep.c(5) !== '5 days' && deep.c(5).includes('5'), deep.d], [true, true, true, 4]);
delete globalThis.document;

console.log(`\n${passed} réussis, ${failed} échoués.`);
process.exit(failed ? 1 : 0);
