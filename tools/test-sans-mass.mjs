// La release sans Mass send (RONOTE_SANS_MASS=1, tools/build.py) : le paquet doit rester chargeable.
// Ce test garde la coquille (tools/release-sans-mass/) alignée sur le vrai module : un export ajouté à
// background/mass.js et utilisé par le worker sans être dans la coquille casserait l'extension publiée.
// Usage : node tools/test-sans-mass.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
let passed = 0, failed = 0;
const check = (label, ok) => { if (ok) { passed++; console.log('  ✓ ' + label); } else { failed++; console.error('  ✗ ' + label); } };
const walk = (dir, out = []) => { for (const e of readdirSync(dir)) { const p = join(dir, e); statSync(p).isDirectory() ? walk(p, out) : out.push(p); } return out; };
const exportsOf = (text) => new Set([...text.matchAll(/^export\s+(?:async\s+)?(?:const|let|function\*?|class)\s+([\w$]+)/gm)].map(m => m[1]));

console.log('Release sans Mass send');
const stub = exportsOf(readFileSync(join(root, 'tools/release-sans-mass/background/mass.js'), 'utf8'));
const SKIP = (rel) => rel.startsWith('mass/') || rel === 'background/mass.js' || rel === 'common/mass.js';
const kept = walk(src).filter(p => /\.(js|html)$/.test(p)).map(p => [relative(src, p).replace(/\\/g, '/'), readFileSync(p, 'utf8')]).filter(([rel]) => !SKIP(rel));

const missing = [], strays = [];
for (const [rel, text] of kept) {
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    const target = join(dirname(rel), m[2]).replace(/\\/g, '/');
    if (target === 'background/mass.js') {
      for (const name of m[1].split(',').map(x => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) if (!stub.has(name)) missing.push(`${rel} : ${name}`);
    } else if (SKIP(target)) strays.push(`${rel} → ${m[2]}`);
  }
  for (const m of text.matchAll(/(?:import\s*\(|from\s*|src=|href=)\s*['"]([^'"]*mass[^'"]*)['"]/g)) {
    const target = join(dirname(rel), m[1]).replace(/\\/g, '/');
    if (target !== 'background/mass.js' && SKIP(target)) strays.push(`${rel} → ${m[1]}`);
  }
}
check('la coquille exporte tout ce que le reste importe de background/mass.js' + (missing.length ? ' (manque : ' + missing.join(', ') + ')' : ''), !missing.length);
check('aucun fichier gardé ne charge un fichier retiré' + (strays.length ? ' (' + [...new Set(strays)].join(', ') + ')' : ''), !strays.length);
check('flags.js : Mass send présent ici, absent dans la coquille',
  /MASS_SEND = true/.test(readFileSync(join(src, 'common/flags.js'), 'utf8')) && /MASS_SEND = false/.test(readFileSync(join(root, 'tools/release-sans-mass/common/flags.js'), 'utf8')));

const popup = readFileSync(join(src, 'popup/popup.js'), 'utf8');
check('sans le drapeau, l\'entrée Mass send du menu est barrée et sans action (aucun data-mm)', /MASS_SEND \? menuWide\('mass'/.test(popup) && /act === 'mass' && MASS_SEND/.test(popup)
  && /mm-off" aria-disabled="true">/.test(popup) && !/mm-off[^`]*data-mm/.test(popup));
const sw = readFileSync(join(src, 'background/service-worker.js'), 'utf8');
check('le worker refuse `ronote:mass` sans le drapeau', /case 'ronote:mass': return MASS_SEND \?/.test(sw));

const { withoutMass, RELEASES } = await import('../src/common/changelog.js');
const sans = withoutMass(RELEASES);
check('nouveautés : plus une ligne ni un titre sur le Mass send, aucune version vide',
  sans.length > 0 && sans.every(r => r.items.length && !/mass send/i.test(JSON.stringify(r))) && RELEASES.some(r => /mass send/i.test(JSON.stringify(r))));

for (const f of ['.github/workflows/release.yml']) check('release.yml construit sans Mass send', /RONOTE_SANS_MASS: '1'/.test(readFileSync(join(root, f), 'utf8')));

console.log(`\n${passed} réussis, ${failed} échoué(s)`);
process.exit(failed ? 1 : 0);
