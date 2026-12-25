// « Mon année » : les chiffres (module pur) et la collecte pas à pas, sur un faux Roblox.
// Usage : node tools/test-wrapped.mjs
const mem = {};
globalThis.browser = { runtime: { id: 'test', getURL: (p) => p }, storage: { onChanged: { addListener() {} },
  local: { get: async (k) => (k == null ? structuredClone(mem) : Object.fromEntries([].concat(k).filter(x => x in mem).map(x => [x, structuredClone(mem[x])]))), set: async (o) => { Object.assign(mem, structuredClone(o)); }, remove: async () => {} } } };
const { yearStats, lite } = await import('../src/wrapped/stats.js'), { yearOf, inSeason } = await import('../src/common/utils.js');

let passed = 0, failed = 0;
function check(label, got, expected) {
  const g = JSON.stringify(got), e = JSON.stringify(expected);
  if (g === e) { console.log(`  ✓ ${label}`); passed++; }
  else { console.error(`  ✗ ${label}\n      attendu ${e}\n      obtenu  ${g}`); failed++; }
}
const at = (m, d, h = 12) => new Date(2026, m, d, h).getTime();
//             nom, acronyme, RAP, value, demande, tendance, projected, rare
const cat = { ready: true, bundles: {}, faceOf: {}, bundleOf: {}, assets: {
  1: ['Petit', '', 900, 1000, 2, 2, 0, 0], 2: ['Gros', '', 9000, 10000, 2, 2, 0, 0], 3: ['Gonflé', '', 40000, 0, 2, 2, 1, 0], 4: ['Moyen', '', 5000, 6000, 2, 2, 0, 0] } };
const side = (ids, rx = 0) => ({ rx, it: ids.map(i => [i, 0, 'x' + i, 0]) });
const tr = (id, when, p, give, get, a = 0, b = 0) => ({ id, at: when, partner: { id: p, name: 'P' + p }, d: { give: side(give, a), get: side(get, b) } });

console.log('\nLes chiffres');
const trades = [
  tr(1, at(2, 10), 7, [1], [2]),                 // +9 000
  tr(2, at(2, 11), 7, [2], [4], 0, 1000),        // 10 000 → 6 000 + 700 : −3 300, « Gros » part
  tr(3, at(2, 12), 8, [1], [3]),                 // projected : 40 000 comptés 50 %
  tr(4, at(5, 1), 9, [99], [1]),                 // item inconnu : pas de verdict
  tr(5, new Date(2025, 11, 31).getTime(), 7, [1], [2]),
];
const s = yearStats({ trades, cat, year: 2026, portfolio: [{ at: new Date(2025, 11, 20).getTime(), v: 100 }, { at: at(3, 1), v: 300 }, { at: at(8, 1), v: 200 }] });
check('seulement cette année', [s.trades, s.topMonth, s.streak], [4, 2, 3]);
check('un trade avec un item sans prix ne compte pas comme gagné ou perdu', [s.sure, s.wins], [3, 2]);
check('meilleur trade : un projected ne vaut que la moitié de son RAP', [s.best.id, s.best.net], [3, 19000]);
check('Robux reçus comptés après la taxe', s.net, 9000 - 3300 + 19000);
check('item de l’année : jamais un projected', s.star.worth, 10000);
check('laissé partir : ni l’item de l’année, ni un item revenu depuis', s.gone, null);
check('partenaire n° 1', [s.top[0].id, s.top[0].n, s.partners], [7, 2, 3]);
check('le compte part de sa value du 1er janvier', [s.account.start, s.account.end, s.account.top.v, s.account.from], [100, 200, 300, new Date(2026, 0, 1).getTime()]);
const empty = yearStats({ trades: [], year: 2026 });
check('année vide : rien ne plante', [empty.trades, empty.best, empty.account, empty.winRate, empty.topMonth], [0, null, null, null, -1]);
check('janvier raconte encore l’année finie', [yearOf(new Date(2027, 0, 5)), yearOf(new Date(2026, 11, 5)), inSeason(new Date(2026, 5, 1))], [2026, 2026, false]);
check('détail où je ne suis pas : écarté', lite({ offers: [{ user: { id: 5 } }, { user: { id: 6 } }] }, 7), null);

console.log('\nLa collecte');
const ME = 7, calls = [];
let rows = Array.from({ length: 58 }, (_, i) => ({ id: 1000 - i, created: new Date(i < 55 ? at(6, 1) : new Date(2025, 5, 1)).toISOString(), user: { id: 9, name: 'Autre' } }));
let limited = false;
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...(status === 429 ? { 'retry-after': '15' } : {}) } });
globalThis.fetch = async (u) => {
  const url = new URL(String(u?.url || u));
  calls.push(url.pathname);
  if (/completed/i.test(url.pathname + url.search)) {
    const c = Number(url.searchParams.get('cursor')) || 0, n = Number(url.searchParams.get('limit'));
    return reply({ data: rows.slice(c, c + n), nextPageCursor: c + n < rows.length ? String(c + n) : null });
  }
  if (limited) return reply({ errors: [] }, 429);
  const id = Number(/trades\/(\d+)/.exec(url.pathname)?.[1]), item = (n) => ({ collectibleItemInstanceId: 'i' + n, itemTarget: { itemType: 'Asset', targetId: String(n) }, itemName: 'x' + n, recentAveragePrice: 5, serialNumber: null });
  return reply({ tradeId: id, participantAOffer: { user: { id: ME, name: 'moi' }, robux: 0, items: [item(1)] }, participantBOffer: { user: { id: 9, name: 'Autre' }, robux: 0, items: [item(2)] } });
};
const { wrappedStep } = await import('../src/background/wrapped.js');
const real = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => real(fn, Math.min(ms, 1), ...a);   // sans attendre les 6 s entre deux pas
let r = await wrappedStep(ME, 2026, true);
check('première page : la liste continue', [r.listed, r.total], [false, 50]);
r = await wrappedStep(ME, 2026);
check('deuxième page : l’an dernier l’arrête', [r.listed, r.total, r.read], [true, 55, 0]);
calls.length = 0;
r = await wrappedStep(ME, 2026);
check('un pas = 5 trades, une requête chacun', [r.read, calls.length], [5, 5]);
limited = true;
r = await wrappedStep(ME, 2026);
check('429 : le pas s’arrête, rien n’est marqué lu', [r.read, r.error, r.wait >= 10], [5, 'rate', true]);
check('ce qui est lu est déjà rangé', Object.values(mem.wrapped[`${ME}:2026`].trades).filter(x => 'd' in x).length, 5);
limited = false;
const clock = Date.now;
Date.now = () => clock() + 10 * 60e3;   // la pause demandée par Roblox est passée
rows = [{ id: 2000, created: new Date(at(7, 1)).toISOString(), user: { id: 9, name: 'Autre' } }, ...rows];
calls.length = 0;
r = await wrappedStep(ME, 2026, true);
check('page rouverte : seul le nouveau trade s’ajoute, une page suffit', [r.listed, r.total, calls.length], [true, 56, 1]);

console.log(`\n${passed} réussis, ${failed} échoués.`);
process.exit(failed ? 1 : 0);
