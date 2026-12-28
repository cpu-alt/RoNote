// Tests de la contribution au réseau Neuronal (background/neuronal.js) : ce qui
// part, une seule fois, et rien quand l'option ou la permission manque.
// Aucun réseau (fetch simulé). Usage : node tools/test-neuronal.mjs
const store = new Map();
const session = new Map();
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
let granted = true;
globalThis.chrome = {
  storage: {
    local: {
      async get(keys) {
        const o = {};
        for (const k of [].concat(keys)) if (store.has(k)) o[k] = clone(store.get(k));
        return o;
      },
      async set(obj) { for (const [k, v] of Object.entries(obj)) store.set(k, clone(v)); }
    },
    session: {
      async get(k) { return Object.fromEntries([k].flat().filter(x => session.has(x)).map(x => [x, clone(session.get(x))])); },
      async set(obj) { for (const [k, v] of Object.entries(obj)) session.set(k, clone(v)); }
    }
  },
  runtime: { getManifest: () => ({ version: '2.17.0' }) },
  permissions: { contains: async () => granted }
};

let posts = [];
let status = 200;
globalThis.fetch = async (url, init = {}) => {
  posts.push({ url: String(url), body: JSON.parse(init.body || 'null'), headers: init.headers, credentials: init.credentials });
  return new Response('{}', { status: responder ? responder(posts.at(-1)) : status });
};
let responder = null;

const { tradeReport, shareWithNeuronal, neuronalLookup, neuronalExternal, holdFor, noteInventory, shareInventories } = await import('../src/background/neuronal.js');

let passed = 0, failed = 0;
const check = (label, ok) => { if (ok) { passed++; console.log('  ✓ ' + label); } else { failed++; console.error('  ✗ ' + label); } };

const detail = (id, robuxMine = 0, robuxTheirs = 0) => ({
  id, created: '2026-10-30T12:00:00Z', status: 'Completed',
  offers: [
    { user: { id: 1, name: 'me' }, robux: robuxMine,
      userAssets: [{ id: 9001, assetId: 1365767, bundleId: 0, serialNumber: 42, name: 'Valkyrie Helm' }] },
    { user: { id: 77, name: 'bob' }, robux: robuxTheirs,
      userAssets: [{ id: 'guid-x', assetId: 0, bundleId: 5, serialNumber: null, name: 'Face' }] }
  ]
});
const settings = { neuronalShare: true };
const me = { id: 1, name: 'me', displayName: 'Me' };

console.log('\nLe rapport d\'un trade');
{
  const r = tradeReport(detail(500, 0, 1200), 1, Date.UTC(2026, 9, 31) );
  check('vu du compte qui envoie', r.gave.items[0].assetId === 1365767 && r.got.items[0].bundleId === 5);
  check('Robux de chaque côté, bruts', r.gave.robux === 0 && r.got.robux === 1200);
  check('userAssetId et série gardés', r.gave.items[0].uaid === 9001 && r.gave.items[0].serial === 42);
  check('un GUID v2 ne passe pas pour un userAssetId', r.got.items[0].uaid === null);
  check('partenaire identifié', r.partner.id === 77 && r.partner.name === 'bob');
  check('dates en secondes', r.created === Date.parse('2026-10-30T12:00:00Z') / 1000 && r.seen === Date.UTC(2026, 9, 31) / 1000);
  const scraped = detail(501); scraped.offers[1].user.id = -1;
  check('trade sans id du partenaire : pas de rapport', tradeReport(scraped, 1) === null);
  check('compte absent du trade : pas de rapport', tradeReport(detail(502), 999) === null);
}

console.log('\nUn passage avec l\'option active');
{
  store.clear(); posts = []; status = 200;
  const details = { 500: detail(500, 0, 1200), 501: detail(501) };
  const res = await shareWithNeuronal({ settings, me, completed: [500, 501, 502], detailOf: (id) => details[id] || null, portfolio: { v: 100000, r: 80000 } });
  check('présence puis trades', posts.map(p => p.url.split('/').pop()).join(',') === 'presence,trades');
  check('présence : compte et valeur', posts[0].body.user.id === 1 && posts[0].body.value === 100000 && posts[0].body.version === '2.17.0');
  check('seuls les trades déjà en cache partent', res.n === 2 && posts[1].body.trades.map(t => t.id).join(',') === '500,501');
  check('sans cookie, avec l\'en-tête X-RoNote', posts.every(p => p.credentials === 'omit' && p.headers['X-RoNote'] === '2.17.0'));

  posts = [];
  await shareWithNeuronal({ settings, me, completed: [500, 501], detailOf: (id) => details[id] || null });
  check('au passage suivant, rien ne repart', posts.length === 0);

  details[503] = detail(503, 300, 0);
  await shareWithNeuronal({ settings, me, completed: [503, 500, 501], detailOf: (id) => details[id] || null });
  check('un nouveau trade part seul, sans présence', posts.length === 1 && posts[0].body.trades.length === 1 && posts[0].body.trades[0].id === 503);
}

console.log('\nLes trades avant la présence (28 déc.)');
{
  store.clear(); posts = []; status = 200;
  const H = 3600e3, t0 = Date.now(), names = () => posts.map(p => p.url.split('/').pop()).join(',');
  await shareWithNeuronal({ settings, me, completed: [], detailOf: () => null, now: t0 });
  check('toute première présence : tout de suite', names() === 'presence');
  posts = [];
  const nuit = { settings, me, completed: [700], detailOf: () => detail(700), now: t0 + 8 * H };
  await shareWithNeuronal({ ...nuit, completed: [], completedAt: t0 });
  check('liste pas relue depuis la veille : la présence attend', names() === '');
  await shareWithNeuronal({ ...nuit, detailOf: () => null });
  check('un trade pas encore lisible : la présence attend', names() === '');
  await shareWithNeuronal(nuit);
  check('au réveil : le trade de la nuit, puis la présence', names() === 'trades,presence');
  posts = [];
  await shareWithNeuronal({ ...nuit, now: t0 + 9 * H });
  check('puis plus rien avant six heures', names() === '');
  await shareWithNeuronal({ ...nuit, completed: [701], detailOf: () => null, now: t0 + 20 * H });
  check('un trade illisible retient la présence', names() === '');
  await shareWithNeuronal({ ...nuit, completed: [701], detailOf: () => null, now: t0 + 20 * H + 31 * 60e3 });
  check('un trade illisible mais pas plus d\'une demi-heure', names() === 'presence');
}

console.log('\nLa fiche gardée en cache après un envoi');
{
  store.clear(); posts = []; status = 200;
  await neuronalLookup('player', 77, { neuronalLookup: true });
  await neuronalLookup('player', 5, { neuronalLookup: true });
  posts = [];
  await neuronalLookup('player', 77, { neuronalLookup: true });
  check('avant : la fiche du partenaire vient du cache', posts.length === 0);
  await shareWithNeuronal({ settings, me, completed: [600], detailOf: () => detail(600) });
  const keys = Object.keys(session.get('neuronalCache') || {});
  check('après : celle du partenaire est oubliée', !keys.includes('player:77'));
  check('les autres fiches restent', keys.includes('player:5'));
}

console.log('\nLa page neuronal.live/ronote parle à l\'extension');
{
  const site = { origin: 'https://neuronal.live', url: 'https://neuronal.live/ronote' };
  let opened = null;
  const open = async (hash) => { opened = hash; };
  granted = true;
  const hi = await neuronalExternal({ type: 'ronote:hello' }, site, { neuronalShare: true }, open);
  check('hello : version et contribution active', hi.version === '2.17.0' && hi.share === true);
  const off = await neuronalExternal({ type: 'ronote:hello' }, site, { neuronalShare: false }, open);
  check('hello : option coupée → share false', off.share === false);
  granted = false;
  const noPerm = await neuronalExternal({ type: 'ronote:hello' }, site, { neuronalShare: true }, open);
  check('hello : permission absente → share false', noPerm.share === false);
  granted = true;
  const ok = await neuronalExternal({ type: 'ronote:open', section: 'neuronal' }, site, {}, open);
  check('open : réglages ouverts sur la section Neuronal', ok.ok === true && opened === 's-neuronal');
  opened = null;
  const evil = await neuronalExternal({ type: 'ronote:open', section: 'neuronal' }, { origin: 'https://neuronal.live.evil.com' }, {}, open);
  check('une autre origine reste sans réponse', evil === null && opened === null);
  const http = await neuronalExternal({ type: 'ronote:hello' }, { url: 'http://neuronal.live/ronote' }, {}, open);
  check('http:// refusé (repli sur sender.url)', http === null);
  check('message inconnu : sans réponse', await neuronalExternal({ type: 'ronote:decline' }, site, {}, open) === null);
}

console.log('\nRoute absente, option ou permission coupée');
{
  store.clear(); posts = []; status = 404;
  const now = Date.now();
  const r = await shareWithNeuronal({ settings, me, completed: [500], detailOf: () => detail(500), now });
  check('404 : pause de plusieurs heures', r.why === 'unavailable' && store.get('neuronalShare').holdUntil >= now + 5 * 3600e3);
  posts = [];
  await shareWithNeuronal({ settings, me, completed: [500], detailOf: () => detail(500), now: now + 60e3 });
  check('pendant la pause, aucune requête', posts.length === 0);

  store.clear(); posts = []; status = 200;
  await shareWithNeuronal({ settings: { neuronalShare: false }, me, completed: [500], detailOf: () => detail(500) });
  check('option coupée : rien', posts.length === 0);
  granted = false;
  await shareWithNeuronal({ settings, me, completed: [500], detailOf: () => detail(500) });
  check('permission absente : rien', posts.length === 0);
  granted = true;
}

{
  // 8 novembre : le lien Rolimon's d'une tuile suit `roli` (/bundle/ d'un visage ou d'un bundle)
  const { nwTilesHtml } = await import('../src/popup/nwcard.js');
  const face = nwTilesHtml([{ id: 494291269, name: 'Super Super Happy Face', value: 1, thumb: 'https://tr.rbxcdn.com/x', roli: 'https://www.rolimons.com/bundle/158380697314856' }]);
  check('tuile : vignette affichée', face.includes('<img src="https://tr.rbxcdn.com/x"'));
  const bundle = nwTilesHtml([{ id: 939596, name: 'The Jade Catseye', value: 1, roli: 'https://www.rolimons.com/bundle/939596' }]);
  check('tuile bundle : page /bundle/', bundle.includes('data-open="https://www.rolimons.com/bundle/939596"'));
  const piege = nwTilesHtml([{ id: 7, name: 'x', roli: 'https://evil.example/item/7' }]);
  check('tuile : lien étranger ignoré', piege.includes('data-open="https://www.rolimons.com/item/7"') && !piege.includes('evil'));
  const ancien = nwTilesHtml([{ id: 7, name: 'x' }]);
  check('tuile sans roli (ancien serveur) : /item/<id>', ancien.includes('data-open="https://www.rolimons.com/item/7"'));
}

{
  // Le quota de Neuronal (30/min par IP) : on compte avant d'envoyer, et un 429 fait taire tout le monde.
  const { rateBudget, ratePause, rateReset } = await import('../src/background/neuronal.js');
  rateReset();
  const t0 = 1e12;
  let low = 0; while (rateBudget(true, t0)) low++;
  check('décorations de page : 20 par minute', low === 20);
  let more = 0; while (rateBudget(false, t0)) more++;
  check('ce que l’utilisateur ouvre garde sa marge (28 en tout)', low + more === 28);
  check('une minute plus tard, ça repart', rateBudget(false, t0 + 60e3));
  rateReset();
  ratePause({ headers: { get: () => '600' } }, t0);
  check('après un 429 : rien avant la fin du Retry-After', !rateBudget(false, t0 + 599e3) && rateBudget(false, t0 + 600e3));
  rateReset();
}

console.log('\nLot refusé, trades sans détail, pannes');
{
  store.clear(); session.clear(); posts = []; status = 200;
  // Le trade 705 est mal formé : le site refuse tout lot qui le contient.
  responder = (p) => p.url.endsWith('/trades') && p.body.trades.some(t => t.id === 705) ? 422 : 200;
  const ids = [701, 702, 703, 704, 705, 706, 707, 708];
  const r = await shareWithNeuronal({ settings, me, completed: ids, detailOf: (id) => detail(id) });
  const sentIds = store.get('neuronalShare').sent['1'];
  check('lot refusé : les 7 bons trades partent quand même', r.n === 7 && r.dropped === 1);
  check('le trade refusé seul est abandonné (pas renvoyé)', sentIds.includes(705) && sentIds.length === 8);
  check('découpe bornée (10 requêtes trades au plus)', posts.filter(p => p.url.endsWith('/trades')).length <= 10);
  responder = null;

  store.clear(); posts = [];
  let reads = 0;
  const fetchDetail = async (id) => { reads++; return detail(id); };
  await shareWithNeuronal({ settings, me, completed: [801, 802, 803, 804], detailOf: () => null, fetchDetail });
  check('sans détail en cache : 2 relus par passage', reads === 2 && store.get('neuronalShare').sent['1'].length === 2);
  await shareWithNeuronal({ settings, me, completed: [801, 802, 803, 804], detailOf: () => null, fetchDetail });
  check('passage suivant : les 2 autres, aucun relu deux fois', reads === 4 && store.get('neuronalShare').sent['1'].length === 4);

  store.clear(); posts = [];
  const many = Array.from({ length: 60 }, (_, i) => 900 + i);
  await shareWithNeuronal({ settings, me, completed: many, detailOf: (id) => detail(id) });
  check('retard : 2 lots de 25 dans le même passage', store.get('neuronalShare').sent['1'].length === 50 && posts.filter(p => p.url.endsWith('/trades')).length === 2);

  check('panne : 1 min, puis 2, 5, 10', [1, 2, 3, 4, 9].map(f => holdFor({ hold: 600e3 }, f) / 60e3).join() === '1,2,5,10,10');
  check('429 : toujours 10 min', holdFor({ hold: 600e3, why: 'limited' }, 1) === 600e3);
  check('route absente : 6 h', holdFor({ hold: 6 * 3600e3 }, 1) === 6 * 3600e3);
}

console.log('\nTrades que Roblox ne connaît plus');
{
  store.clear(); posts = []; status = 200;
  const read = [];
  const fetchDetail = async (id) => { read.push(id); if (id < 903) throw Object.assign(new Error('x'), { status: id === 901 ? 404 : 400 }); if (id === 903) throw new Error('réseau'); return detail(id); };
  const go = () => shareWithNeuronal({ settings, me, completed: [901, 902, 903, 904], detailOf: () => null, fetchDetail });
  await go(); await go();
  check('deux trades morts ne bloquent pas les suivants', read.join() === '901,902,903,904' && posts.at(-1).body.trades[0].id === 904);
  await go();
  check('une panne réseau, elle, est réessayée', read.slice(4).join() === '903');
}

console.log('\nInventaires déjà lus');
{
  store.clear(); session.clear(); posts = []; status = 200;
  const now = Date.UTC(2026, 11, 26), on = { neuronalShare: true, neuronalShareInv: true };
  const inv = [{ assetId: 10 }, { assetId: 10 }, { bundleId: 5, assetId: 0 }];
  // Le Mass send en lit plusieurs à la fois : aucun ne se perd
  await Promise.all([77, 78, 1].map(uid => noteInventory(uid, inv, now)));
  await shareInventories({ settings: { neuronalShare: true }, me, now });
  await shareInventories({ settings: { neuronalShareInv: true }, me, now });
  check('sans les deux options : rien', posts.length === 0);
  const r = await shareInventories({ settings: on, me, now });
  const body = posts[0]?.body;
  check('un envoi groupé, sans mon compte ni mon inventaire', r.n === 2 && posts.length === 1 && posts[0].url.endsWith('/inventory')
    && JSON.stringify(Object.keys(body)) === '["inventories"]' && !body.inventories.some(i => i.user === 1));
  check('items comptés, bundles compris', JSON.stringify(body.inventories[0]) === JSON.stringify({ user: 77, at: now / 1000, items: { 5: 1, 10: 2 } }));
  posts = [];
  await noteInventory(77, inv, now + 6 * 60e3); await noteInventory(79, inv, now + 60e3);
  await shareInventories({ settings: on, me, now: now + 2 * 60e3 });
  check('pas plus d\'un envoi toutes les 5 min', posts.length === 0);
  await shareInventories({ settings: on, me, now: now + 6 * 60e3 });
  check('un joueur déjà envoyé attend une heure', posts.length === 1 && posts[0].body.inventories.map(i => i.user).join() === '79');
  status = 503; posts = [];
  await noteInventory(80, inv, now + 20 * 60e3);
  await shareInventories({ settings: on, me, now: now + 20 * 60e3 });
  await shareInventories({ settings: on, me, now: now + 40 * 60e3 });
  check('route coupée : une requête puis 6 h de pause', posts.length === 1);
  status = 200; posts = [];
  await shareInventories({ settings: on, me, now: now + 7 * 3600e3 });
  check('une lecture trop vieille ne part jamais', posts.length === 0);
  // Le corps reste sous les 64 Ko du site
  store.clear(); session.clear();
  const big = Array.from({ length: 900 }, (_, i) => ({ assetId: 100000000000000 + i }));
  for (let u = 100; u < 160; u++) await noteInventory(u, big, now + u);
  await noteInventory(200, Array.from({ length: 1001 }, (_, i) => ({ assetId: i + 1 })), now);
  await shareInventories({ settings: on, me, now: now + 60e3 });
  check('40 joueurs au plus en attente, moins de 64 Ko par envoi', Object.keys(session.get('neuronalInv').buf).length === 38
    && posts[0].body.inventories.length === 2 && JSON.stringify(posts[0].body).length < 64000);
}

console.log(`\n${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
