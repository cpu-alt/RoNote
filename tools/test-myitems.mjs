// Onglet Mes items (popup/myitems.js) : best price / RAP de l'inventaire.
// Usage : node tools/test-myitems.mjs
globalThis.chrome = { storage: { local: { async get() { return {}; }, async set() {} }, onChanged: { addListener() {} } }, runtime: { getURL: (x) => x } };
globalThis.localStorage = { getItem() { return null; }, setItem() {} };
const { rowsOf } = await import('../src/popup/myitems.js');
let passed = 0, failed = 0;
const check = (l, ok) => { if (ok) { passed++; console.log('  ✓ ' + l); } else { failed++; console.error('  ✗ ' + l); } };
const { rows, unlisted } = rowsOf([
  { id: 1, rap: 1000 }, { id: 2, rap: 500 },            // 2 : personne ne le vend
  { id: 30, kind: 'bundle', faceAssetId: 31, rap: 200 }, // un visage : son ancien asset porte le prix
  { id: 4, rap: 0 }                                      // pas de RAP : pas de ratio
], { 1: 1500, 31: 100, 4: 900 });
check('ratio = best price / RAP', rows[0].ratio === 1.5 && rows[0].gain === 500);
check("visage lu par son ancien asset", rows[1]?.bp === 100 && rows[1].ratio === 0.5 && rows[1].gain === -100);
check('sans vente ou sans RAP : comptés à part', rows.length === 2 && unlisted === 2);
const { totalsOf } = await import('../src/popup/myitems.js');
const tot = totalsOf([{ bp: 1500, gain: 500, count: 2 }, { bp: 100, gain: -100 }]);
check('totaux : revente et profit comptent les copies', tot.worth === 3100 && tot.profit === 1000 && tot.above === 1);
check('items non vendus gardés pour « Pas en vente aussi »', rowsOf([{ id: 9, rap: 50, name: 'x' }], {}).idle[0]?.id === 9);
const { saleState } = await import('../src/popup/myitems.js');
check('déjà en vente au best price (ou plus bas) : meilleur prix', saleState({ bp: 1000 }, { price: 1000 }) === 'best' && saleState({ bp: 1000 }, { price: 900 }) === 'best');
check('seul vendeur (best price pas encore vu) : meilleur prix', saleState({ bp: 0 }, { price: 500 }) === 'best');
check('quelqu\'un vend moins cher : dépassé', saleState({ bp: 800 }, { price: 1000 }) === 'beaten');
check('rien mis en vente : on garde Vendre', saleState({ bp: 800 }, undefined) === null);
const { quickPrice, scaleOf } = await import('../src/popup/myitems.js');
check('boutons rapides : −1 R$, −10 %, arrondi vers le bas', quickPrice(1000, 0) === 999 && quickPrice(1000, 10) === 900 && quickPrice(999, 5) === 949);
check('boutons rapides : jamais sous le plancher, rien sans base', quickPrice(100, 20, 95) === 95 && quickPrice(0, 10) === 0);
const sc = scaleOf([{ k: 'rap', n: 100 }, { k: 'bp', n: 200 }, { k: 'value', n: 0 }]);
check('curseur : 30 % sous le plus bas, 20 % au-dessus du plus haut, sans les absents', sc.lo === 70 && sc.hi === 240 && sc.marks.length === 2 && sc.marks[0].at < sc.marks[1].at);
check('curseur : un prix hors bornes reste au bord', sc.at(1) === 0 && sc.at(9999) === 100 && scaleOf([]) === null);
const { resaleNet } = await import('../src/common/api.js');
check('vente : 30 % de frais, 1 R$ minimum', resaleNet(200) === 140 && resaleNet(2) === 1 && resaleNet(1) === 0);
// La vente en lot
const { rulePrice, lotTotals, runJob, shownItems } = await import('../src/popup/sellmany.js');
check('lot : −1 R$ sous le meilleur prix ; seul vendeur, le prix de référence ; RAP ; même prix', rulePrice({ bp: 100, rap: 80 }, 'bp0') === 99 && rulePrice({ bp: 0, rap: 80, value: 90 }, 'bp0') === 90 && rulePrice({ bp: 100, rap: 80 }, 'bp10') === 90 && rulePrice({ rap: 80 }, 'rap') === 80 && rulePrice({ rap: 80 }, 'same', 7) === 7);
const lot = lotTotals([{ r: { rap: 50 }, price: 100, count: 11 }, { r: { rap: 50 }, price: 2, count: 1 }]);
check('lot : toutes les copies, frais compris, ventes à perte comptées', lot.copies === 12 && lot.net === 771 && lot.loss === 1);
check('lot : les petits d’abord', shownItems([{ value: 9 }, { rap: 2 }, { value: 5 }]).map(r => r.value || r.rap).join() === '2,5,9');
const replies = [{ wait: 1, done: ['a'] }, { twoStep: { key: 'k' } }], seenDone = [];
const ran = await runJob({ id: 1 }, { ask: async (m) => { seenDone.push(m.done.join()); return replies.shift(); }, code: async () => ({ ok: true, total: 3 }), wait: async () => {} });
check('lot : reprend après une pause sans refaire les copies passées, puis demande le code', ran.ok && seenDone.join('|') === '|a');
// Roblox de test : 4 copies, une en hold, une déjà en vente.
const api = await import('../src/common/api.js');
const sent = [], hits = []; let refuse = 0, left = '';   // `left` : ce que Roblox dit qu'il reste dans la minute
let copies = [{ collectibleInstanceId: 'h', isHeld: true, saleState: 'OffSale' }, { collectibleInstanceId: 'a', saleState: 'OffSale' }, { collectibleInstanceId: 'b', saleState: 'OnSale', price: 50 }, { collectibleInstanceId: 'c', saleState: 'OffSale' }];
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', ...(left && { 'x-ratelimit-remaining': left, 'x-ratelimit-reset': '40' }) } });
globalThis.fetch = async (u, o = {}) => {
  u = String(u?.url || u); hits.push(u);
  if (u.includes('/items/details')) return json({ data: [{ id: 5, itemType: 'Asset', collectibleItemId: 'cid', lowestResalePrice: 45 }] });
  if (u.includes('get-resale-parameters')) return json({ priceFloor: 10, resalePercentageFee: 30 });
  if (u.includes('resellable-instances')) { const at = Number(new URL(u).searchParams.get('cursor')) || 0; return json({ itemInstances: copies.slice(at, at + 100), nextPageCursor: copies.length > at + 100 ? String(at + 100) : null }); }
  if (/\/resale$/.test(u)) { if (refuse && sent.length >= refuse) return json({}, 429); if (JSON.parse(o.body).isOnSale && JSON.parse(o.body).price < 10) return json({}, 400); sent.push([/instance\/(\w+)/.exec(u)[1], JSON.parse(o.body)]); return json({}); }
  return json({}, 404);
};
const r1 = await api.sellMany(2, 'asset', 5, { price: 40, count: 9 });
check('lot : toutes les copies libres au prix voulu, celle déjà en vente change de prix, jamais celle en hold', r1.total === 3 && sent.map(x => x[0]).join() === 'b,a,c' && sent.every(x => x[1].price === 40 && x[1].isOnSale === true));
sent.length = 0;
await api.sellMany(3, 'asset', 5, { price: 50, count: 2 });
check('lot : une copie déjà au bon prix compte sans être renvoyée', sent.map(x => x[0]).join() === 'a');
sent.length = 0;
await api.sellMany(4, 'asset', 5, { off: true });
check('retirer : seulement ce qui est en vente', sent.length === 1 && sent[0][0] === 'b' && sent[0][1].isOnSale === false);
sent.length = 0;
const low = await api.sellMany(5, 'asset', 5, { price: 3, count: 1 }).catch(e => e);
check('lot : sous le plancher de Roblox, rien ne part', /minimum/.test(low.message) && !sent.length);
await api.sellMany(6, 'asset', 5, { price: 40, only: ['c', 'h'] });
check('copies choisies : seulement elles, jamais une copie en hold', sent.map(x => x[0]).join() === 'c');
sent.length = 0;
await api.sellMany(7, 'asset', 5, { off: true, only: ['a', 'b'] });
check('retirer des copies choisies : seulement celles en vente', sent.map(x => x[0]).join() === 'b' && sent[0][1].isOnSale === false);
sent.length = 0;
// Le parcours de la page Roblox : ouvrir, vendre 11 copies par paquets, relire, tout retirer.
const make = (n, serial) => Array.from({ length: n }, (_, i) => ({ collectibleInstanceId: 'n' + i, collectibleProductId: 'p', saleState: 'OffSale', serialNumber: serial?.[i] ?? null }));
copies = make(11); hits.length = 0;
const seen = await api.recentQuote(50, 'asset', 5); await api.bestResale('asset', 5);
const opened = hits.length;
for (let i = 0; i < 11; i += 4) await api.sellMany(50, 'asset', 5, { price: 44, only: seen.copies.slice(i, i + 4).map(c => c.instance) });
const after = await api.recentQuote(50, 'asset', 5);
check(`11 copies : ${opened} lecture à l’ouverture, puis une requête par copie et pas une de plus`, opened <= 2 && hits.length - opened === 11 && after.copies.every(c => c.on && c.price === 44));
hits.length = 0;
await api.sellMany(50, 'asset', 5, { off: true });
check('tout retirer : une requête par copie, sans relire', hits.length === 11 && hits.every(u => /\/resale$/.test(u)));

copies = make(130); hits.length = 0;
const all130 = await api.recentQuote(51, 'asset', 5);
check('plus de 100 copies : toutes lues', all130.owned === 130 && hits.filter(u => u.includes('resellable')).length === 2);

check('numéros rares : petits, répétés, suites', [1, 100, 777, 1234, 1337].every(api.rareSerial) && ![0, null, 101, 1200, 7778].some(api.rareSerial));
copies = make(4, [7, 4210, 777, 38000]); sent.length = 0;
const num = await api.sellMany(52, 'asset', 5, { price: 40, count: 4 });
check('lot numéroté : les numéros ordinaires partent, du plus grand au plus petit ; les rares sont gardés et nommés', sent.map(x => x[0]).join() === 'n3,n1' && num.total === 2 && num.kept.join() === '7,777');
sent.length = 0;
const back = await api.sellMany(53, 'asset', 5, { price: 40, count: 2, done: ['n3'] });
check('reprise : la copie déjà passée compte, aucune autre n’est ajoutée', sent.map(x => x[0]).join() === 'n1' && back.total === 2 && !back.kept.length);
copies = make(1, [7]); sent.length = 0;
const only7 = await api.sellMany(54, 'asset', 5, { price: 40, count: 1 });
check('un seul exemplaire, au numéro rare : gardé, sans erreur', only7.total === 0 && only7.kept.join() === '7' && !sent.length);
await api.sellMany(54, 'asset', 5, { price: 40, only: ['n0'] });
check('numéro rare choisi exprès : il part', sent.length === 1);

copies = make(3); sent.length = 0; left = '2';
const quota = await api.sellMany(55, 'asset', 5, { price: 40, count: 3 }).catch(e => e);
check('presque au bout du quota : RoNote attend de lui-même, sans aller chercher le refus', quota.isRate && quota.retryAfter > 30 && !sent.length);
api.clearRateHolds(); left = '';
copies = make(3).map((c, i) => ({ ...c, collectibleInstanceId: 'bac'[i], saleState: i ? 'OffSale' : 'OnSale' })); sent.length = 0;
refuse = 1;
const cut = await api.sellMany(8, 'asset', 5, { price: 40, count: 9 }).catch(e => e);
check('lot : freiné en route, on sait quelles copies sont passées', cut.isRate && cut.done.join() === 'b');
console.log(`\n${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
