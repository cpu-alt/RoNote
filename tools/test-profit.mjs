// Le prix de départ de chaque copie (background/profit.js) : demandé une seule fois à Neuronal, gardé,
// et la page Rolimon's pour ce qu'il ne sait pas. Aucun réseau. Usage : node tools/test-profit.mjs
const store = new Map();
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
globalThis.chrome = {
  storage: { local: {
    async get(k) { return store.has(k) ? { [k]: clone(store.get(k)) } : {}; },
    async set(o) { for (const [k, v] of Object.entries(o)) store.set(k, clone(v)); }
  } },
  runtime: { getManifest: () => ({ version: '1' }) },
  permissions: { contains: async () => true }
};
let asked = [], answer = () => [200, {}];
globalThis.fetch = async (_url, init) => {
  const { copies } = JSON.parse(init.body);
  asked.push(copies);
  const [status, body] = answer(copies);
  return new Response(JSON.stringify(body), { status });
};
const { profitBases, profitFromHistory, baseFrom } = await import('../src/background/profit.js');

let failed = 0;
function check(label, got, expected) {
  const ok = JSON.stringify(got) === JSON.stringify(expected);
  console[ok ? 'log' : 'error'](`  ${ok ? '✓' : '✗'} ${label}${ok ? '' : `\n      attendu ${JSON.stringify(expected)}\n      obtenu  ${JSON.stringify(got)}`}`);
  if (!ok) failed++;
}

const copies = Array.from({ length: 301 }, (_, i) => ({ uaid: 'u' + i, display: 1000 + i, at: 5000 + i }));
answer = (c) => [200, { bases: c.map(([id]) => (id === 1000 ? null : [0, id])) }];
let all = await profitBases(copies);
check('par paquets de 300, le temps en secondes', [asked.map(a => a.length), asked[0][0]], [[300, 1], [1000, 5]]);
check("rangé par copie ; l'inconnue reste à lire", [Object.keys(all).length, all.u1, all.u0 ?? null], [300, [5001, 0, 1001, 0], null]);
asked = [];
await profitBases(copies);
check("une seule fois : seule l'inconnue est redemandée", asked, [[[1000, 5]]]);
await profitBases(copies.slice(1, 3));
check('les copies parties sont oubliées', Object.keys(store.get('profitBases')), ['u1', 'u2']);
asked = [];
await profitBases([{ ...copies[1], at: 9_000_000 }]);
check('une copie repartie puis revenue est redemandée', asked, [[[1001, 9000]]]);
answer = () => [429, {}];
check('Neuronal refuse : rien de perdu', Object.keys(await profitBases([{ ...copies[1], at: 9_000_000 }, copies[5]])), ['u1']);

const h = { t: [100, 200, 300], v: [0, 50, 60], r: [10, 20, 30] };
check("la page : dernier relevé avant l'arrivée", baseFrom(h, 250), [250, 50, 20, 0]);
check("arrivée avant le premier relevé : le premier, et on le dit", baseFrom(h, 50), [50, 0, 10, 100]);
check('aucune value dans la page : inconnue, pas zéro', baseFrom({ ...h, v: [0, 0, 0] }, 250), [250, null, 20, 0]);
await Promise.all([profitFromHistory([{ uaid: 'a', at: 250 }], h), profitFromHistory([{ uaid: 'b', at: 350 }], h)]);
check('deux lectures en même temps ne se perdent pas', Object.keys(store.get('profitBases')).sort(), ['a', 'b', 'u1']);
check('page illisible : null', await profitFromHistory([{ uaid: 'c', at: 1 }], undefined), null);
process.exit(failed ? 1 : 0);
