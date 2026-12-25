// Les values déjà connues s'affichent sans attendre le réseau (common/roli.js, `fast`).
// Usage : node tools/test-values.mjs
const store = {}, calls = [];
globalThis.chrome = { storage: { local: { async get(k) { return Object.fromEntries([].concat(k).filter(x => x in store).map(x => [x, structuredClone(store[x])])); }, async set(o) { Object.assign(store, structuredClone(o)); globalThis.onWrite?.(o); }, async remove() {} }, onChanged: { addListener() {} } }, runtime: { getURL: (x) => x } };
const NET = 300, sleep = (ms) => new Promise(r => setTimeout(r, ms));
let value = 2000, ru = 2100, down = false;
globalThis.fetch = async (u) => {
  calls.push(String(u)); await sleep(NET);
  if (down) return new Response('', { status: 503 });
  return Response.json(String(u).includes('routility') ? { values: { 1: ru } } : { items: { 1: ['Item', '', 900, value, value, 3, 2, -1, -1, -1] } });
};
let passed = 0, failed = 0;
const check = (l, ok) => { if (ok) { passed++; console.log('  ✓ ' + l); } else { failed++; console.error('  ✗ ' + l); } };
const timed = async (f) => { const t = performance.now(); const v = await f(); return [v, performance.now() - t]; };
const old = (min) => { const at = Date.now() - min * 60e3; store.roli = { ...table, ts: at }; store.routility = { ts: at, values: { 1: 1050 } }; };
const load = (n) => import('../src/common/roli.js?' + n);       // un worker réveillé : mémoire vide
const both = { valueSource: 'both' };

let m = await load(1);
const [first, tFirst] = await timed(() => m.getCatalog(both, { fast: true }));
check('toute première fois : rien à montrer, on attend', first.ready && tFirst >= NET);
const table = structuredClone(store.roli); table.assets[1][m.VALUE] = 1000;

old(20); m = await load(2);
const v = (c) => c.assets[1][m.VALUE];
let again = null; globalThis.onWrite = (o) => { if (o.roli) { globalThis.onWrite = null; again = m.getCatalog(both, { fast: true }); } };
const [shown, t] = await timed(() => m.getCatalog(both, { fast: true }));
check(`table de 20 min : l'ancienne value tout de suite (${t.toFixed(0)} ms)`, v(shown) === 1000 && shown.assets[1][m.RU] === 1050 && t < NET / 2);
await sleep(NET + 100);
check('la page réveillée par la nouvelle table reçoit la nouvelle value', again && v(await again) === 2000);
await sleep(NET);
check('RoUtility suit', (await m.getCatalog(both, { fast: true })).assets[1][m.RU] === 2100);

old(20); m = await load(3);
const [strict, tStrict] = await timed(() => m.getCatalog({}));
check('alertes et Mass send : toujours la table fraîche', v(strict) === 2000 && tStrict >= NET);
old(25 * 60); m = await load(4);
check('table de plus de 24 h : jamais montrée sans la rafraîchir', v(await m.getCatalog({}, { fast: true })) === 2000);
old(20); down = true; m = await load(5); calls.length = 0;
await m.getCatalog({}, { fast: true }); await sleep(NET + 100);
const [late, tLate] = await timed(() => m.getCatalog({}, { fast: true }));
check('Rolimon’s en panne : l’ancienne reste, dite périmée, sans réessai à chaque page', v(late) === 1000 && late.stale && tLate < 50 && calls.length === 2);
console.log(`\n${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
