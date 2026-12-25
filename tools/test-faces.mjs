// Les photos de profil que Roblox laisse en plan (content/faces.js). Usage : node tools/test-faces.mjs
import { readFileSync } from 'node:fs'; import vm from 'node:vm';
let passed = 0, failed = 0;
const check = (l, ok) => { if (ok) { passed++; console.log('  ✓ ' + l); } else { failed++; console.error('  ✗ ' + l); } };
const photo = (id) => {
  const el = { id, stuck: true, bg: '', dataset: {}, closest: () => ({ href: `https://www.roblox.com/users/${el.id}/profile` }), matches: () => el.stuck,
    style: { setProperty: (_, v) => { el.bg = v; }, removeProperty: () => { el.bg = ''; } } };
  return el;
};
const els = [photo('11'), photo('22'), photo('22')], asked = [], faces = { 11: 'https://tr.rbxcdn.com/a/11', 22: 'https://evil.example/x' };
const ctx = vm.createContext({ Date, Map, Set, Infinity, location: { pathname: '/fr/trades' }, __rnFacesTest: {},
  document: { querySelectorAll: (s) => s === '[data-rn-face]' ? els.filter(e => e.dataset.rnFace) : els.filter(e => e.stuck) },
  chrome: { runtime: { id: 'x', sendMessage: async (m) => { asked.push(m.ids.join()); return { faces }; } } } });
vm.runInContext(readFileSync(new URL('../src/content/faces.js', import.meta.url), 'utf8'), ctx);
const { update } = ctx.__rnFacesTest;
await update(1000);
check('toute la page en une demande, chaque joueur une fois', asked.join('|') === '11,22');
check('la photo est posée, une adresse hors de Roblox jamais', els[0].bg.includes('/a/11') && !els[1].bg);
await update(2000);
check('pas prête : on attend avant de redemander', asked.length === 1);
faces[22] = 'https://tr.rbxcdn.com/b/22'; await update(4500);
check('puis seulement celle qui manque', asked[1] === '22' && els[1].bg.includes('/b/22') && els[2].bg.includes('/b/22'));
els[0].id = '22'; await update(5000);
check('ligne réutilisée pour un autre joueur : la bonne photo, sans requête', els[0].bg.includes('/b/22') && asked.length === 2);
els[0].stuck = false; await update(6000);
check('Roblox a enfin chargé la sienne : la nôtre s’en va', !els[0].bg);
els.push(photo('33')); ctx.location.pathname = '/home'; await update(7000);
check('hors de la page des trades : rien', asked.length === 2);
console.log(`\n${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
