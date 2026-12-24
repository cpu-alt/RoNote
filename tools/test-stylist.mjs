/** node tools/test-stylist.mjs : le tirage de tenues (avatar/stylist.js). */
import { roll, sample, tint, near, hueName, TOPS, BOTTOMS } from '../src/avatar/stylist.js';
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
console.log(`${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
