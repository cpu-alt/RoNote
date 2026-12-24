/** node tools/test-stylist.mjs : le tirage de tenues (avatar/stylist.js). */
import { roll, sample, tint, near, hueName, family, families, TOPS, BOTTOMS } from '../src/avatar/stylist.js';
let ok = 0, ko = 0;
const check = (what, is) => { is ? ok++ : (ko++, console.error('ECHEC', what)); };
let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const TYPES = [8, 41, 42, 43, 44, 45, 46, 47, 11, 12, 65, 66], WORDS = ['Fire', 'Ice', 'Santa', 'Plain', 'Skull', 'Gold'];
const items = Array.from({ length: 600 }, (_, i) => ({ id: i + 1, type: TYPES[i % 12], name: `${WORDS[Math.floor(i / 12) % 6]} thing ${i}` }));
const colors = new Map(items.filter(a => a.id % 2).map(a => [a.id, tint(...[[230, 30, 30], [40, 80, 230], [15, 15, 15]][a.id % 3])]));
check('couleurs nommées', ['rouge', 'bleu', 'noir', 'blanc', 'vert', 'rose'].join() === [[230, 30, 30], [40, 80, 230], [15, 15, 15], [240, 240, 240], [40, 200, 60], [250, 90, 180]].map(c => hueName(tint(...c))).join());
check('proche et loin', near(tint(230, 30, 30), tint(200, 40, 40)) > .7 && near(tint(230, 30, 30), tint(40, 80, 230)) < .2);
const kinds = new Set(); let recent = new Set(), clean = true, same = 0, last = '';
for (let i = 0; i < 400; i++) {
  const f = roll(items, colors, recent, rnd), ids = f.accs.map(a => a.id);
  if (!ids.length || ids.length > 9 || new Set(ids).size !== ids.length || f.accs.filter(a => a.type === 41).length > 1 || !TOPS.has(f.top.type) || !BOTTOMS.has(f.bottom.type) || (!f.title && !f.color)) clean = false;
  if (ids.join() === last) same++;
  last = ids.join(); recent = new Set(ids); kinds.add(f.title || 'couleur');
}
check('400 tenues portables : 1 à 9 accessoires, pas de doublon, une seule coiffure', clean);
check('jamais deux fois de suite la même', same === 0);
check('thèmes, couleurs et chaos sortent tous', kinds.size >= 6 && kinds.has('couleur') && kinds.has('Habillé dans le noir'));
check('inventaire vide ou minuscule', roll([], new Map(), new Set(), rnd).accs.length === 0 && roll([{ id: 1, type: 8, name: 'x' }], new Map(), new Set(), rnd).accs.length === 1);
check('échantillon : n par emplacement', sample(items, 5, rnd).length === 10 * 5);
check('famille par le nom', ['Tiger - Left Leg', 'Headless Horseman Right Arm', 'Hello Neighbor - Dynamic Head', 'ROBLOX Madness Face - Mood', 'Droid (Recolorable) - Torso', 'George Ezra Boots - Left'].map(family).join() === 'Tiger,Headless Horseman,Hello Neighbor,ROBLOX Madness Face,Droid (Recolorable),George Ezra Boots');
const PART = { 27: 'Torso', 28: 'Right Arm', 29: 'Left Arm', 30: 'Left Leg', 31: 'Right Leg', 79: 'Head', 78: 'Mood', 70: 'Boots - Left', 71: 'Boots - Right' };
let id = 9000;
const bits = ['Tiger', 'Droid', 'Tiger', 'Fire Lord', 'Ghost'].flatMap((n, i) => Object.entries(PART).filter(([k]) => n !== 'Ghost' || k !== '31').map(([k, p]) => ({ id: ++id, type: +k, name: `${n} - ${p}`, at: `2026-0${i + 1}-02T10:00:00Z` })));
check('deux corps du même nom restent deux familles', families(bits).filter(f => f.parts[27]).length === 5);
const mate = new Map(families(bits).flatMap((f, i) => Object.values(f.parts).map(a => [a.id, i])));
let pairs = true, bodies = 0, mixed = 0, faces = 0, feet = 0, torn = 0;
for (let i = 0; i < 600; i++) {
  const f = roll([...items, ...bits], colors, new Set(), rnd), g = Object.fromEntries([...f.body, ...f.head, ...f.shoes].map(a => [a.type, mate.get(a.id)]));
  if (f.body.length && (f.body.length !== 5 || g[28] !== g[29] || g[30] !== g[31])) pairs = false;
  if (f.head.length && (f.head.length !== 2 || g[79] !== g[78])) pairs = false;
  if (f.shoes.length && (f.shoes.length !== 2 || g[70] !== g[71])) pairs = false;
  if (f.body.some(a => a.type > 29 && a.name.startsWith('Ghost'))) torn++;
  bodies += f.body.length > 0; faces += f.head.length > 0; feet += f.shoes.length > 0; mixed += f.body.length > 0 && (g[27] !== g[28] || g[27] !== g[30]);
}
check('jamais un membre, une chaussure ou une tête sans son frère', pairs && !torn);
check('corps entiers, mélangés, têtes et chaussures sortent tous', bodies > 400 && mixed > 40 && mixed < bodies / 2 && faces > 400 && feet > 150);
check('sans corps dans l\'inventaire : on garde celui qui est porté', roll(items, colors, new Set(), rnd).body.length === 0);
console.log(`${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
