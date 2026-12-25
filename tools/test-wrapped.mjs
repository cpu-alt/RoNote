// « Mon année » : les chiffres (module pur) et la collecte pas à pas, sur un faux Roblox.
// Usage : node tools/test-wrapped.mjs
const mem = {};
globalThis.browser = { runtime: { id: 'test', getURL: (p) => p }, storage: { onChanged: { addListener() {} },
  local: { get: async (k) => (k == null ? structuredClone(mem) : Object.fromEntries([].concat(k).filter(x => x in mem).map(x => [x, structuredClone(mem[x])]))), set: async (o) => { Object.assign(mem, structuredClone(o)); }, remove: async () => {} } } };
const { badgeTitle, parseBadges } = await import('../src/wrapped/badges.js'), { pack } = await import('../src/wrapped/scenes.js');
const { STYLES } = await import('../src/wrapped/styles.js');
const { yearStats, robuxYear, roliYear, lite, priceAt } = await import('../src/wrapped/stats.js'), { yearOf, inSeason } = await import('../src/common/utils.js');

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
check('meilleur trade : jamais gagné grâce à un projected', [s.best.id, s.best.net], [1, 9000]);
// « Gros » valait 3 000 le 10 mars : le trade 1 rapportait 2 000 ce jour-là, pas 9 000.
const px = { 1: [[at(0, 2), 1000, 900]], 2: [[at(0, 2), 3000, 2800], [at(4, 1), 10000, 9000]], 4: [[at(0, 2), 9000, 5000]] };
const dated = yearStats({ trades, cat, year: 2026, px });
check('au prix du jour, un autre trade passe devant', [dated.best.id, dated.best.net, dated.best.dated, dated.best.now], [2, 6700, true, -3300]);
check('les prix à chercher : ceux des finalistes, puis plus rien', [s.need.sort(), s.settled, dated.need, dated.settled], [[1, 2, 4], false, [], true]);
check('sans historique (0) : on garde la value d’aujourd’hui, sans redemander', (({ need, best }) => [need, best.id, best.dated])(yearStats({ trades, cat, year: 2026, px: { 1: 0, 2: 0, 4: 0 } })), [[], 1, false]);
check('RAP gonflé ce jour-là : ramené au niveau habituel ; date trop ancienne : inconnu', [priceAt([[1, 0, 100], [2, 0, 110], [3, 0, 900], [4, 0, 105]], 3), priceAt([[at(8, 1), 5, 5]], at(1, 1))], [110, 0]);
check('Robux reçus comptés après la taxe', s.net, 9000 - 3300 + 19000);
check('item de l’année : jamais un projected', [s.star.worth, s.star.how], [10000, 'got']);
// « Moyen » donné quand il valait 50 000 (6 000 aujourd'hui) ; « Gros » acheté, dans aucun trade.
const starOf = (o) => (({ name, price, worth, how, known }) => [name, price, worth, how, known])(yearStats({ cat, year: 2026, ...o }).star);
const onlyGiven = [tr(1, at(2, 10), 7, [4], [1])], bought = [{ assetId: 2, bundleId: 0, name: 'x2', recentAveragePrice: 9000 }], RealNow = Date.now;
check('item de l’année : au prix du jour, même s’il a seulement été donné et qu’il a chuté', starOf({ trades: onlyGiven, px: { 4: [[at(0, 2), 50000, 45000], [at(5, 1), 6000, 5000]] }, owned: bought }), ['x4', 50000, 6000, 'gave', true]);
Date.now = () => at(11, 20);
check('item de l’année : un achat toujours possédé compte', starOf({ trades: onlyGiven, owned: bought }), ['x2', 10000, 10000, 'own', false]);
Date.now = () => new Date(2027, 1, 1).getTime();
check('l’inventaire de l’an prochain ne change pas une année finie', starOf({ trades: onlyGiven, owned: bought })[0], 'x4');
Date.now = RealNow;
check('acheté puis revendu en Robux : compté, à son prix du jour', starOf({ trades: onlyGiven, bought: [[at(1, 1), 2, 0, 'x2'], [new Date(2025, 5, 1).getTime(), 2, 0, 'vieux']], px: { 2: [[at(0, 2), 80000, 70000]] } }), ['x2', 80000, 10000, 'buy', true]);
check('vitrine : chaque item une fois, du plus gros au plus petit ; tous comptés, même sans prix sûr', [s.vault.list.map(i => i.name), s.vault.n], [['x2', 'x4', 'x1'], 5]);
check('partenaire n° 1', [s.top[0].id, s.top[0].n, s.partners], [7, 2, 3]);
check('le compte part de sa value du 1er janvier', [s.account.start, s.account.end, s.account.top.v, s.account.from], [100, 200, 300, new Date(2026, 0, 1).getTime()]);
const empty = yearStats({ trades: [], year: 2026 });
check('année vide : rien ne plante', [empty.trades, empty.best, empty.account, empty.winRate, empty.topMonth], [0, null, null, null, -1]);
check('janvier raconte encore l’année finie', [yearOf(new Date(2027, 0, 5)), yearOf(new Date(2026, 11, 5)), inSeason(new Date(2026, 5, 1))], [2026, 2026, false]);
check('détail où je ne suis pas : écarté', lite({ offers: [{ user: { id: 5 } }, { user: { id: 6 } }] }, 7), null);

check('heures, jours de la semaine, plus longue pause', [s.hours[12], s.week.reduce((a, b) => a + b), s.pause], [4, 4, 80]);
check('pire trade et Robux des trades, taxe comprise', [s.worst.id, s.inTrades], [2, { given: 0, got: 1000, tax: 300 }]);
const back = yearStats({ trades: [tr(1, at(2, 1, 8), 7, [2], [1]), tr(2, at(2, 1, 10), 7, [1], [4]), tr(3, at(2, 2), 7, [2], [1]), tr(4, at(2, 9), 7, [4], [2]), tr(5, at(2, 9, 13), 7, [2], [4])], cat, year: 2026 });
check('l’habitué et le plus pressé ne sont jamais le même item', [back.regular.item.key, back.regular.n, back.flash.item.key], ['a2', 4, 'a1']);
const rx = robuxYear({ purchasesTotal: -500, adSpendTotal: 0, outgoingRobuxTotal: -700, salesTotal: 90 }, cat);
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const styles = (list) => yearStats({ trades: list, cat, year: 2026 }).styles;
check('titres : la nuit et le même partenaire', styles(many(30, i => tr(i, at(i % 9, 1 + i % 27, 2), 7, [1], [1]))).map(x => x.id).sort(), ['duo', 'night', 'swapper']);
check('styles : que des gains, Sniper retenu avec son chiffre', styles(many(25, i => tr(i, at(i % 9, 1 + i, 15), i + 1, [1], [2]))).find(x => x.id === 'sniper'), { id: 'sniper', n: 100 });
check('titres : jamais aucun', [styles([trades[0]])[0].id, STYLES.includes('selective')], ['selective', true]);
const ser = (id, ...l) => { const x = tr(id, at(3, id), 7, [1], l.map(() => 2)); l.forEach((n, i) => { x.d.get.it[i][4] = n; }); return x; };
const sl = yearStats({ trades: [ser(1, 412, 69), ser(2, 0, 7)], cat, year: 2026 }).serials;
check('serials : le plus petit reçu, un numéro qui fait sourire, un serial inconnu ne compte pas', [sl.low.serial, sl.fun.serial, sl.small, yearStats({ trades: [ser(1, 0)], cat, year: 2026 }).serials], [7, 69, 2, null]);
const rb = roliYear({ ads: 9, rank: 4, badges: [{ id: 'a', at: at(1, 1) }, { id: 'b', at: at(5, 1) }, { id: 'c', at: 0 }] }, 2026);
check('RoliBadges : ceux de l’année, le dernier d’abord ; profil illisible : pas d’écran', [rb.badges.map(b => b.id), rb.total, roliYear(null, 2026)], [['b', 'a'], 3, null]);
const page = `<div class="badge_inner_container border_top_legendary"><span class="roli_badge"><svg a='1'><path/></svg></span><div class="badge_title">Boundless Trader</div></div><div class="position-relative badge_inner_container border_top_rare badge_overlay"><div class="checkmark"><svg id="coche"></svg></div><div class="roli_badge"><svg b="2"></svg></div><div class="badge_title">1M+</div></div>`;
check('badges : le dessin officiel et sa rareté, jamais la coche ; un inconnu garde un nom lisible', [parseBadges(page), badgeTitle('create_10000_trade_ads'), badgeTitle('value_1m'), badgeTitle('own_1_new_thing'), parseBadges('')],
  [{ 'Boundless Trader': { svg: "<svg a='1'><path/></svg>", rank: 4 }, '1M+': { svg: '<svg b="2"></svg>', rank: 2 } }, 'Boundless Trader', '1M+', 'New thing', {}]);
const spots = pack([16, 9, 9, 5, 5, 4, 4, 4, 4]);
check('foule : tous placés, dans le cadre, sans se toucher', [spots.length, spots.every(o => o.x - o.r > -0.01 && o.y + o.r < 100.01), spots.some((a, i) => spots.some((b, k) => k > i && Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r))], [9, true, false]);
check('Robux : signes oubliés, lignes à zéro cachées, total déduit s’il manque', [rx.spent, rx.out, rx.earned, rx.like], [700, [['buy', 500]], 90, null]);
check('Robux illisibles : pas d’écran', [robuxYear(null, cat), robuxYear({ inconnu: 5 }, cat)], [null, null]);

console.log('\nLa collecte');
const ME = 7, calls = [];
let rows = Array.from({ length: 780 }, (_, i) => ({ id: 1000 - i, created: new Date(i < 640 ? at(6, 1) - i * 1000 : new Date(2025, 5, 1)).toISOString(), user: { id: 9, name: 'Autre' } }));
let limited = false;
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...(status === 429 ? { 'retry-after': '15' } : {}) } });
globalThis.fetch = async (u) => {
  const url = new URL(String(u?.url || u));
  calls.push(url.pathname);
  if (/completed/i.test(url.pathname + url.search)) {
    const c = Number(url.searchParams.get('cursor')) || 0, n = Number(url.searchParams.get('limit'));
    // Le n° 998 manque à la liste v1 : seule la v2 le connaît.
    const all = url.pathname.startsWith('/v2/') ? rows : rows.filter(x => x.id !== 998);
    return reply({ data: all.slice(c, c + n), nextPageCursor: c + n < all.length ? String(c + n) : null });
  }
  if (/rolimons\.com$/.test(url.hostname) && /^\/item\//.test(url.pathname)) return new Response(`<script>var history_data = ${JSON.stringify({ timestamp: [at(0, 2) / 1000, at(5, 20) / 1000], rap: [40, 80], best_price: [0, 0] })};\nvar value_changes = [];\n</script>`, { status: 200 });
  if (/\/transactions$/.test(url.pathname)) return reply({ data: [{ created: new Date(at(1, 1)).toISOString(), details: { id: 2, name: 'x2', type: 'Asset' } }, { created: new Date(at(1, 1)).toISOString(), details: { id: 3, name: 'pass', type: 'GamePass' } }], nextPageCursor: null });
  if (/transaction-totals/.test(url.pathname)) return reply({ outgoingRobuxTotal: -10, incomingRobuxTotal: 4 });
  if (limited) return reply({ errors: [] }, 429);
  const id = Number(/trades\/(\d+)/.exec(url.pathname)?.[1]);
  if (/\/v1\/trades\//.test(url.pathname)) {
    if (id === 1000) return reply({ errors: [] }, 403);          // un bundle : la v1 ne sait pas le décrire
    const a = (n) => ({ id: n, assetId: n, name: 'x' + n, recentAveragePrice: 5 });
    return reply({ id, offers: [{ user: { id: ME, name: 'moi' }, robux: 0, userAssets: [a(1)] }, { user: { id: 9, name: 'Autre' }, robux: 0, userAssets: [a(2)] }] });
  }
  const item = (n) => ({ collectibleItemInstanceId: 'i' + n, itemTarget: { itemType: 'Asset', targetId: String(n) }, itemName: 'x' + n, recentAveragePrice: 5, serialNumber: null });
  return reply({ tradeId: id, participantAOffer: { user: { id: ME, name: 'moi' }, robux: 0, items: [item(1)] }, participantBOffer: { user: { id: 9, name: 'Autre' }, robux: 0, items: [item(2)] } });
};
const { wrappedStep, wrappedPrepare, wrappedData, wrappedPrices, yearPoints } = await import('../src/background/wrapped.js');
const { myAds } = await import('../src/background/wrapped.js');
const ad = (offer, items, tags) => ({ offer, items, tags, robux: 0 });
check('trade ads : la vraie annonce, puis les enregistrées, sans doublon ni annonce vide', myAds({ ...ad([2], [], ['adds']), saved: [{ ad: ad([2], [], ['adds']) }, { ad: ad([1], [4], []) }, { ad: ad([], [], []) }] }, cat).map(a => [a.offer.map(x => x.worth), a.items.map(x => x.worth), a.tags]),
  [[[10000], [], ['adds']], [[1000], [6000], []]]);
check('trade ads : « Max » montre les Robux qui partent vraiment (la moitié du RAP offert)', myAds({ ...ad([2], [], ['adds']), robux: 1e7 }, cat)[0].robux, 4500);
check('trade ads : rien de réglé, rien d’inventé', myAds({}, cat), []);
const real = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => real(fn, Math.min(ms, 1), ...a);   // sans attendre les 6 s entre deux pas
let r = await wrappedStep(ME, 2026, true);
check('un pas = cinq pages de 100', [r.listed, r.total, calls.length], [false, 500, 5]);
r = await wrappedStep(ME, 2026);
check('la suite s’arrête à l’an dernier', [r.listed, r.total, r.read], [true, 639, 0]);
calls.length = 0;
r = await wrappedStep(ME, 2026);
check('un pas = 60 trades par la v1 ; le bundle attend la v2, et la v2 ajoute le trade oublié', [r.read, r.total, calls.filter(c => c.startsWith('/v1/trades/')).length, calls.filter(c => c.startsWith('/v2/'))], [59, 640, 60, ['/v2/trades/Completed']]);
let d = await wrappedData(ME, 2026, {});
check('lecture en cours : on montre déjà, et on dit sur combien', [d.trades, d.read, d.robux.spent], [640, 59, 10]);
calls.length = 0;
r = await wrappedStep(ME, 2026);
check('le bundle passe par la v2', [r.read, calls.filter(c => c.startsWith('/v2/'))], [120, ['/v2/trades/1000']]);
limited = true;
r = await wrappedStep(ME, 2026);
check('429 : le pas s’arrête, rien n’est marqué lu', [r.read, r.error, r.wait >= 10], [120, 'rate', true]);
check('ce qui est lu est déjà rangé', Object.values(mem.wrapped[`${ME}:2026`].trades).filter(x => 'd' in x).length, 120);
limited = false;
const clock = Date.now;
let ahead = 10 * 60e3;
Date.now = () => clock() + ahead;   // la pause demandée par Roblox est passée
for (let n = 0; n < 12 && r.read < r.total; n++) { ahead += 60e3; r = await wrappedStep(ME, 2026); }
check('640 trades lus en une douzaine de pas', [r.read, r.total], [640, 640]);
rows.splice(320, 0, { id: 500000, created: rows[320].created, user: { id: 9, name: 'Autre' } });   // envoyé avant, accepté après
rows = [{ id: 2000, created: new Date(at(7, 1)).toISOString(), user: { id: 9, name: 'Autre' } }, ...rows];
calls.length = 0;
r = await wrappedStep(ME, 2026, true);
r = await wrappedStep(ME, 2026);
check('page rouverte : la liste est relue en entier, un trade accepté sur le tard ne se perd pas', [r.listed, r.total], [true, 642]);
check('Rolimon’s coupé : aucun prix demandé', (({ done, got }) => [done, got])(await wrappedPrices(ME, 2026, { useRolimons: false })), [true, 0]);
check('relevés d’un item : l’année seulement, et seulement ce qui change', yearPoints({ t: [at(0, 1) - 40 * 864e5, at(0, 5), at(1, 1), at(2, 1)], v: [1, 5, 5, 6], r: [1, 100, 101, 100] }, [at(0, 1, 0), at(11, 31)]), [[at(0, 5), 5, 100], [at(2, 1), 6, 100]]);
const year = yearOf(new Date(Date.now()));
if (inSeason()) {
  calls.length = 0;
  for (let n = 0; n < 30 && !mem.wrappedReady; n++) { ahead += 60e3; await wrappedPrepare(ME, { useRolimons: false }); }
  check('préparée d’avance par la surveillance', mem.wrappedReady?.id, `${ME}:${year}`);
  calls.length = 0;
  await wrappedPrepare(ME, { useRolimons: false });
  await wrappedPrepare(ME, { useRolimons: false });
  check('une fois prête, plus une requête', calls.length, 0);
}

console.log(`\n${passed} réussis, ${failed} échoués.`);
process.exit(failed ? 1 : 0);
