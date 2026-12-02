// Suggestions de trade (common/suggest.js) : fourchette de gain, style, objets fixés, exclusions.
// Usage : node tools/test-suggest.mjs
const { suggestTrades, normalizePreset, presetsOf, BUILTIN_PRESETS, realPrice } = await import('../src/common/suggest.js');
let passed = 0, failed = 0;
const check = (l, ok) => { if (ok) { passed++; console.log('  ✓ ' + l); } else { failed++; console.error('  ✗ ' + l); } };

const it = (uaid, value, extra = {}) => ({ uaid, value, rap: value, prudent: value, ...extra });
const mine = [it('m1', 10000), it('m2', 6000), it('m3', 4000), it('m4', 2500), it('m5', 900), it('mh', 50000, { onHold: true })];
const theirs = [it('t1', 11000), it('t2', 7000), it('t3', 5200), it('t4', 3000), it('tp', 9000, { projected: true }), it('tu', 0, { unknown: true })];
const all = (s) => [...s.give, ...s.get];

const bal = suggestTrades(mine, theirs, BUILTIN_PRESETS[0]);
check('des suggestions trouvées', bal.length > 0);
check('toutes dans la fourchette 0–10 %', bal.every(s => s.pct >= 0 && s.pct <= 10 + 1e-9));
check('jamais un objet en hold, sans cote ou projected', bal.every(s => !all(s).some(i => ['mh', 'tu', 'tp'].includes(i.uaid))));
check('4 objets au plus par côté', bal.every(s => s.give.length <= 4 && s.get.length <= 4));
check('pas deux fois la même suggestion', new Set(bal.map(s => s.give.map(i => i.uaid).join() + '|' + s.get.map(i => i.uaid).join())).size === bal.length);

const up = suggestTrades(mine, theirs, BUILTIN_PRESETS[1]);
check('upgrade : moins d’objets reçus que donnés', up.length > 0 && up.every(s => s.get.length < s.give.length));
const down = suggestTrades(mine, theirs, BUILTIN_PRESETS[2]);
check('downgrade : plus d’objets reçus que donnés', down.length > 0 && down.every(s => s.get.length > s.give.length));

const fixed = suggestTrades(mine, theirs, BUILTIN_PRESETS[0], { fixedGet: [theirs[0]] });
check('un objet voulu (deal) reste dans chaque suggestion', fixed.length > 0 && fixed.every(s => s.get.some(i => i.uaid === 't1')));
check('projected accepté si la config le permet', suggestTrades(mine, theirs, { ...BUILTIN_PRESETS[0], projected: true }).some(s => s.get.some(i => i.uaid === 'tp')));
check('fourchette impossible : aucune suggestion', suggestTrades([it('a', 100000)], [it('b', 10)], BUILTIN_PRESETS[0]).length === 0);
check('la meilleure suggestion est la plus proche de la cible (5 %)', Math.abs(bal[0].pct - 5) <= Math.min(...bal.map(s => Math.abs(s.pct - 5))) + 1.2);

const n = normalizePreset({ min: 40, max: 5, give: 9, style: 'bizarre', name: '' }, 2);
check('config bornée : min ≤ max, 4 objets au plus, style connu, nom par défaut', n.min === 5 && n.max === 40 && n.give === 4 && n.style === 'any' && n.name === 'Config 3');
check('les configs d’office passent avant les tiennes', presetsOf({ tradePresets: [{ id: 'u1', name: 'X' }] }).map(p => p.id).join() === 'balanced,upgrade,downgrade,u1');

// Écouler un projected : prix réel (jamais le RAP gonflé), marge de perte, le projected seul de ton côté.
const pj = it('pj1', 50000, { assetId: 77, projected: true, name: 'Pumped Hat', rap: 50000 });
const pjHold = it('pj2', 30000, { assetId: 78, projected: true, name: 'Held Hat', onHold: true });
const offer = [it('o1', 9000), it('o2', 8500), it('o3', 6000), it('o4', 2000), it('o5', 30000)];
const cfg = { kind: 'projected', lossMin: 5, lossMax: 20, get: 4, items: [] };
const off = suggestTrades([...mine, pj, pjHold], offer, cfg, { prices: { 77: 10000, 78: 10000 } });
check('projected : des suggestions', off.length > 0);
check('projected : seul de ton côté', off.every(s => s.give.length === 1 && s.give[0].uaid === 'pj1'));
check('projected : perte entre 5 et 20 % du PRIX RÉEL (10k), pas du RAP (50k)', off.every(s => s.getValue >= 8000 - 1e-6 && s.getValue <= 9500 + 1e-6));
check('projected : un exemplaire en hold n’est jamais proposé', !off.some(s => s.give[0].uaid === 'pj2'));
check('projected : la perte est donnée', off.every(s => s.offload.loss >= 5 - 1e-9 && s.offload.loss <= 20 + 1e-9));
check('projected : sans prix réel, rien', suggestTrades([pj], offer, cfg, { prices: {} }).length === 0);
check('projected : seulement ceux cochés', suggestTrades([pj], offer, { ...cfg, items: [{ id: 999 }] }, { prices: { 77: 10000 } }).length === 0);
check('prix réel : le tien d’abord', realPrice(12000, { fair: 9000 }, pj).price === 12000);
check('prix réel : puis l’estimation', realPrice(0, { fair: 9000 }, pj).source === 'estimate');
check('prix réel : jamais un RAP gonflé (value = RAP)', realPrice(0, null, { value: 50000, rap: 50000 }).price === 0);
check('prix réel : une vraie value Rolimon’s sous le RAP', realPrice(0, null, { value: 20000, rap: 50000 }).price === 20000);

const big = Array.from({ length: 300 }, (_, k) => it('b' + k, 1000 + k * 37));
const t0 = Date.now();
suggestTrades(big, big.map(x => ({ ...x, uaid: 'o' + x.uaid })), BUILTIN_PRESETS[0]);
check('300 objets de chaque côté : moins de 1,5 s', Date.now() - t0 < 1500);

console.log(`\n${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
