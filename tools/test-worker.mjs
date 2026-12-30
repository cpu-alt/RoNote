// Tests du service worker réel dans un faux navigateur : écritures concurrentes,
// arrêt sur limite de débit, réveil qui ne relance pas une vérification trop tôt.
// Aucun réseau (fetch simulé). Usage : node tools/test-worker.mjs
const store = new Map();
// Comme Chrome : ce qui revient du stockage a ses clés triées (c'est ce qui trompait « n'écrire que si ça change »).
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])])) : v);
const clone = (v) => (v === undefined ? undefined : sortKeys(JSON.parse(JSON.stringify(v))));
const listeners = {};
const ev = (name) => ({ addListener: (fn) => { (listeners[name] ||= []).push(fn); } });

globalThis.chrome = {
  storage: {
    local: {
      async get(keys) {
        const ks = keys == null ? [...store.keys()] : Array.isArray(keys) ? keys : [keys];
        const o = {};
        for (const k of ks) if (store.has(k)) o[k] = clone(store.get(k));
        return o;
      },
      async set(obj) { for (const [k, v] of Object.entries(obj)) store.set(k, clone(v)); },
      async remove(keys) { for (const k of [].concat(keys)) store.delete(k); }
    },
    onChanged: ev('storage')
  },
  runtime: {
    onInstalled: ev('installed'), onStartup: ev('startup'), onMessage: ev('message'),
    getURL: (p) => 'chrome-extension://x/' + p, getManifest: () => ({ version: '2.10.0' }),
    sendMessage: async () => ({})
  },
  alarms: { create: async () => {}, clear: async () => true, onAlarm: ev('alarm') },
  notifications: {
    create: async (id) => id, clear: async () => true,
    onClicked: ev('nclick'), onButtonClicked: ev('nbtn'), onClosed: ev('nclosed')
  },
  action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {}, setBadgeTextColor: async () => {},
    setPopup: async () => {}, onClicked: { addListener() {} } },
  declarativeNetRequest: { updateSessionRules: async () => {} },
  permissions: { contains: async () => true, onAdded: ev('padded'), onRemoved: ev('premoved') },
  tabs: { query: async () => [] }
};

let passed = 0, failed = 0;
const check = (label, ok) => { if (ok) { passed++; console.log('  ✓ ' + label); } else { failed++; console.error('  ✗ ' + label); } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, ms = 15000) {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) return false; await sleep(20); }
  return true;
}

let calls = [];
let bodies = [];
let route = null;
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  calls.push((init.method || 'GET') + ' ' + url);
  if (init.body) bodies.push([url, init.body]);
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const custom = route && await route(url, json, init);
  if (custom) return custom;
  if (url.includes('/users/authenticated')) return json({ id: 1, name: 'me', displayName: 'me' });
  if (url.includes('/decline')) return json({});
  if (/\/trades\/(Inbound|Outbound|Completed|Inactive)\?/.test(url)) return json({ data: [] });
  if (url.includes('/inbound/count')) return json({ count: 0 });
  return json({}, 404);
};

const seeded = () => Object.fromEntries(['inbound', 'outbound', 'completed', 'inactive']
  .map(k => [k, { seen: [], newest: 0, seededAt: 1, belowMark: 0 }]));
function preset(state = {}) {
  store.clear();
  store.set('settings', { enabled: true, useRolimons: false, trackPortfolio: false, desktopNotifications: false, sound: false, pollSeconds: 30, pollV: 2 });
  store.set('state', { userId: 1, userName: 'me', meCheckedAt: Date.now(), ...state });
  store.set('streams', seeded());
  calls = [];
}
const SW = new URL('../src/background/service-worker.js', import.meta.url).href;

console.log('\nUn suivi et un refus demandés pendant une vérification');
{
  preset();
  let release;
  const gate = new Promise(r => { release = r; });
  route = async (url) => { if (/\/trades\/Inbound\?/.test(url)) await gate; return null; };
  await import(SW + '?run=1');
  const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));

  check('la vérification est bien en cours (liste Inbound demandée)', await waitFor(() => calls.some(c => c.includes('/trades/Inbound?'))));
  const tr = await send({ type: 'ronote:track', tradeId: 555, on: true, partner: { id: 9 } });
  check('le suivi répond tout de suite', !!tr?.tracked?.[555]);
  const de = await send({ type: 'ronote:decline', tradeId: 777, kind: 'inbound', partner: 'bob', partnerId: 9 });
  check('le refus répond tout de suite', de?.ok === true);
  // Roblox freine : le délai demandé remonte au popup, et rien n'est renvoyé depuis un onglet.
  const before = route, tabsQuery = globalThis.chrome.tabs.query;
  let relays = 0;
  globalThis.chrome.tabs.query = async () => { relays++; return []; };
  route = async (url, ...rest) => (url.includes('/trades/778/decline') ? new Response('{"errors":[{"code":0,"message":"Too many requests"}]}', { status: 429, headers: { 'retry-after': '7' } }) : before(url, ...rest));
  const n429 = calls.length, slow = await send({ type: 'ronote:decline', tradeId: 778, kind: 'inbound' });
  check('un refus freiné rend le statut et le délai de Roblox', slow?.status === 429 && slow.retryAfter === 7 && !slow.ok);
  check('un refus freiné ne part qu\'une fois', calls.slice(n429).filter(c => c.includes('/778/decline')).length === 1 && relays === 0);
  route = async (url, ...rest) => (/\/trades\/779\/accept|\/trades\/send/.test(url) ? new Response('{"errors":[{"code":0,"message":"Too many requests"}]}', { status: 429, headers: { 'retry-after': '9' } }) : before(url, ...rest));
  const nAct = calls.length, acc = await send({ type: 'ronote:accept', tradeId: 779, partnerId: 9 });
  const uid = '0e07e2fe-1919-4200-a856-7b85e5591d35', sentNew = await send({ type: 'ronote:send-trade', partnerId: 9, give: [uid], get: [uid] });
  check('accepter ou envoyer, freiné : le délai de Roblox, et un seul envoi chacun', [acc, sentNew].every(r => r?.status === 429 && r.retryAfter === 9) && calls.slice(nAct).filter(c => /accept|trades\/send/.test(c)).length === 2);
  route = before; globalThis.chrome.tabs.query = tabsQuery;
  release();
  check('la vérification se termine', await waitFor(() => (store.get('state')?.lastOkAt || 0) > 0));
  await sleep(100);
  const st = store.get('state'), streams = store.get('streams');
  check('le suivi a survécu à l\'écriture de la vérification', !!st.tracked?.[555]);
  check('le refus reste marqué vu (Inactive)', streams.inactive.seen.includes(777));
  check('le refus reste marqué vu (Completed)', streams.completed.seen.includes(777));
  check('l\'ancienne table des clics n\'est plus dans state', !('notifMap' in st));
  route = null;
}

console.log('\nLimite de débit pendant une vérification');
{
  preset();
  route = async (url, json) => (/\/trades\/Inactive\?/.test(url) ? json({}, 429) : null);
  await import(SW + '?run=2');
  check('la pause est posée', await waitFor(() => (store.get('state')?.backoffUntil || 0) > Date.now()));
  await sleep(200);
  const lists = calls.filter(c => /\/trades\/(Inbound|Outbound|Completed)\?/.test(c));
  check('aucune autre liste demandée après le refus', lists.length === 0);
  check('l\'erreur est retenue', store.get('state')?.lastError?.status === 429);
  route = null;
}

console.log('\nRéveil du worker juste après une vérification');
{
  preset({ lastPollAt: Date.now() - 5000 });
  await import(SW + '?run=3');
  await sleep(600);
  check('aucun appel : la cadence de 30 s est respectée', calls.length === 0);
}

console.log('\nAccepter un trade reçu, puis une vérification exigée par Roblox');
{
  preset({ inboundCount: 2, snapshot: { inbound: [{ tradeId: 888 }, { tradeId: 889 }], outbound: [] } });
  let challenge = false;
  route = async (url, json) => {
    if (!url.includes('/accept')) return null;
    return challenge ? json({ errors: [{ code: 0, message: 'Challenge is required to authorize the request' }] }, 403) : json({});
  };
  await import(SW + '?run=4');
  const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
  const ok = await send({ type: 'ronote:accept', tradeId: 888, partner: 'bob', partnerId: 9 });
  check('l\'acceptation répond ok', ok?.ok === true);
  check('Roblox reçoit bien un POST /accept', calls.some(c => /^POST .*\/trades\/888\/accept$/.test(c)));
  const st = store.get('state'), streams = store.get('streams');
  check('le trade accepté sort de la liste des reçus', !st.snapshot.inbound.some(t => t.tradeId === 888));
  check('le compteur des reçus baisse', st.inboundCount === 1);
  check('le trade accepté reste à découvrir (Completed) : son alerte partira une fois conclu', !streams.completed.seen.includes(888));
  check('le flux Inactive reste libre : un rejet de Roblox sera signalé', !streams.inactive.seen.includes(888));
  challenge = true;
  const ch = await send({ type: 'ronote:accept', tradeId: 889 });
  check('une vérification exigée est signalée comme telle', ch?.challenge === true && !ch.ok);
  check('le trade non accepté reste dans la liste', store.get('state').snapshot.inbound.some(t => t.tradeId === 889));
  route = null;
}

console.log('\nChangement de compte sur roblox.com pendant que l\'identité est en cache');
{
  // Le compte 1 est connu et vérifié il y a peu ; le navigateur est désormais
  // connecté au compte 2, dont les trades reçus sont tous inconnus du compte 1.
  preset({ lastPollAt: 0 });
  const now = new Date().toISOString();
  const theirs = [101, 102, 103].map(id => ({ id, status: 'Open', created: now, user: { id: 50 + id, name: 'p' + id } }));
  route = async (url, json) => {
    if (url.includes('/users/authenticated')) return json({ id: 2, name: 'alt', displayName: 'Alt' });
    if (/\/trades\/Inbound\?/.test(url)) return json({ data: theirs });
    return null;
  };
  await import(SW + '?run=5');
  check('le changement de compte est détecté', await waitFor(() => Number(store.get('state')?.userId) === 2));
  await sleep(200);
  const hist = store.get('history') || [];
  check('aucun trade du nouveau compte ne part en notification ni au journal', !hist.some(h => [101, 102, 103].includes(h.tradeId)));
  check('le nouveau compte rejoint la liste des comptes', (store.get('state').accounts || []).some(a => a.id === 2 && a.name === 'alt'));
  check('les flux de l\'ancien compte sont oubliés', !Object.values(store.get('streams') || {}).some(s => s.seen?.length && !s.seen.some(id => id >= 101)));
  route = null;
}

console.log('\nContre-offre envoyée depuis le popup');
{
  preset({ inboundCount: 1, snapshot: { inbound: [{ tradeId: 777001 }], outbound: [] } });
  bodies = [];
  route = async (url, json) => (url.includes('/counter') ? json({ id: 999 }) : null);
  await import(SW + '?run=6');
  const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
  const res = await send({ type: 'ronote:counter', tradeId: 777001, partnerId: 42, partner: 'bob',
    give: ['0000000b-0000-4000-8000-000000000000', '0000000c-0000-4000-8000-000000000000'], get: ['00000015-0000-4000-8000-000000000000'], giveRobux: 0, getRobux: 500, giveValue: 1000, getValue: 1200, pct: 20 });
  check('la contre-offre répond ok', res?.ok === true);
  const sent = bodies.find(([u]) => /\/v2\/trades\/777001\/counter$/.test(u));
  const body = sent ? JSON.parse(sent[1]) : null;
  check('Roblox (v2) reçoit mon offre et la sienne, en exemplaires v2',
    JSON.stringify(body) === JSON.stringify({ senderOffer: { userId: 1, robux: 0, collectibleItemInstanceIds: ['0000000b-0000-4000-8000-000000000000', '0000000c-0000-4000-8000-000000000000'] },
      recipientOffer: { userId: 42, robux: 500, collectibleItemInstanceIds: ['00000015-0000-4000-8000-000000000000'] } }));
  check('le trade d\'origine sort des reçus', !store.get('state').snapshot.inbound.length && store.get('state').inboundCount === 0);
  check('le journal note la contre-offre', (store.get('history') || []).some(h => h.kind === 'countered_by_me' && h.tradeId === 777001));
  const empty = await send({ type: 'ronote:counter', tradeId: 777002, partnerId: 42, give: ['0000000b-0000-4000-8000-000000000000'], get: [] });
  const legacy = await send({ type: 'ronote:counter', tradeId: 777004, partnerId: 42, give: [11], get: ['00000015-0000-4000-8000-000000000000'] });
  check('un identifiant v1 (numérique) est refusé avant Roblox', !!legacy?.error && !bodies.some(([u]) => u.includes('777004')));
  check('une contre-offre sans rien demander est refusée avant Roblox', !!empty?.error && !bodies.some(([u]) => u.includes('777002')));
  route = null;
}

console.log('\nInventaires de la contre-offre');
{
  // Les blocs d'avant simulent des 429 : la cadence apprise tombe au plancher et le seau est vide. Sans
  // cette remise à zéro, chaque appel attend des secondes et dépasse le cache d'une minute testé plus bas.
  (await import(new URL('../src/common/api.js', import.meta.url).href)).clearRateHolds();
  preset({ inboundCount: 1, snapshot: { inbound: [{ tradeId: 777003 }], outbound: [] } });
  calls = [];
  // L'inventaire v2 (tradableItems) : un objet par groupe, chaque exemplaire dedans, visages compris.
  route = async (url, json) => {
    if (url.includes('/v2/users/1/tradableItems')) return json({ items: [
      { itemTarget: { itemType: 'Asset', targetId: '100' }, instances: [{ collectibleItemInstanceId: '0000000b-0000-4000-8000-000000000000', itemTarget: { itemType: 'Asset', targetId: '100' }, itemName: 'A' }, { collectibleItemInstanceId: '0000000c-0000-4000-8000-000000000000', itemTarget: { itemType: 'Asset', targetId: '100' }, itemName: 'A' }] },
      { itemTarget: { itemType: 'Bundle', targetId: '77' }, instances: [{ collectibleItemInstanceId: '0000000d-0000-4000-8000-000000000000', itemTarget: { itemType: 'Bundle', targetId: '77' }, itemName: 'Face' }] }
    ], nextPageCursor: null });
    if (url.includes('/v2/users/42/tradableItems')) {
      if (url.includes('cursor=')) return json({ errors: [{ message: 'InternalServerError' }] }, 503);
      return json({ items: [{ instances: [{ collectibleItemInstanceId: '00000015-0000-4000-8000-000000000000', itemTarget: { itemType: 'Asset', targetId: '200' }, itemName: 'B' }] }], nextPageCursor: 'p2' });
    }
    return null;
  };
  const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
  const msg = { type: 'ronote:counter-load', tradeId: 777003, partnerId: 42,
    give: [{ uaid: 'v2-instance', assetId: 500, name: 'C' }], get: [{ uaid: 61, assetId: 600 }] };
  const res = await send(msg);
  check('les doublons sont deux exemplaires distincts', res?.me?.items?.filter(i => i.assetId === 100).length === 2);
  check('un visage (bundle) est dans l’inventaire, avec son exemplaire v2', res?.me?.items?.some(i => i.bundleId === 77 && i.uaid === '0000000d-0000-4000-8000-000000000000'));
  check('une page perdue (503, 429) garde les objets déjà lus, inventaire marqué incomplet',
    res?.them?.items?.some(i => i.uaid === '00000015-0000-4000-8000-000000000000') && res.them.complete === false && res.them.partial === true);
  const mine = () => calls.filter(c => c.includes('/v2/users/1/tradableItems')).length;
  const before = mine();
  await send(msg);
  check('rouvert dans la minute : mon inventaire vient du cache', mine() === before);
  check('un inventaire incomplet n’est pas gardé en cache', calls.filter(c => c.includes('/v2/users/42/tradableItems') && !c.includes('cursor=')).length >= 2);
  route = null;
}

console.log('\nLe son dit la qualité du trade');
{
  const { soundFor } = await import(new URL('../src/background/notifier.js', import.meta.url).href);
  const S = { soundByQuality: true, sounds: { inbound: 'chime', accepted: 'success', error: 'alert' } };
  const ev = (kind, pctMain, extra = {}) => ({ kind, analysis: { pctMain, ...extra } });
  check('très bon trade reçu : la note la plus claire', soundFor('inbound', [ev('inbound', 40)], S) === 'grade:transpose:5:chime');
  check('très mauvais : la plus sombre', soundFor('inbound', [ev('inbound', -60)], S) === 'grade:transpose:1:chime');
  check('équilibré : la note du milieu', soundFor('inbound', [ev('counter', 1)], S) === 'grade:transpose:3:chime');
  check('plusieurs reçus dans le passage : le meilleur l\'emporte', soundFor('inbound', [ev('inbound', -12), ev('inbound', 8)], S) === 'grade:transpose:4:chime');
  check('trade conclu : noté aussi', soundFor('accepted', [ev('completed', -10)], S) === 'grade:transpose:2:success');
  check('sans cote : le son choisi', soundFor('inbound', [ev('inbound', 0, { incomplete: true })], S) === 'chime');
  check('une erreur Roblox garde son son', soundFor('error', [ev('trade_error', 50)], S) === 'alert');
  check('sons « retombe / brille » : leur note', soundFor('inbound', [ev('inbound', 40)], { ...S, gradeSound: 'mood' }) === 'grade:mood:5:chime');
  check('sons « qui grandit » : leur note', soundFor('inbound', [ev('inbound', -60)], { ...S, gradeSound: 'grow' }) === 'grade:grow:1:chime');
  check('la note part du son de la ligne', soundFor('inbound', [ev('inbound', 40)], { ...S, sounds: { inbound: 'coins' } }) === 'grade:transpose:5:coins');
  check('option coupée : le son choisi', soundFor('inbound', [ev('inbound', 40)], { ...S, soundByQuality: false }) === 'chime');
  check('famille muette : reste muette', soundFor('inbound', [ev('inbound', 40)], { ...S, sounds: { inbound: 'none' } }) === 'none');
  // 12 déc. : +40 % sur un trade de 2 000, c'est +800 : un petit gain, la note du milieu.
  check('petit gain (sous smallWin) : la note du milieu',
    soundFor('inbound', [ev('inbound', 40, { mainGet: 2800, mainGive: 2000, deltaMain: 800 })], { ...S, smallWin: 1000 }) === 'grade:transpose:3:chime');
  // Gagnant seulement grâce à un projected sans value : il ne sonne plus « très bon ».
  const trap = { pctMain: 40, mainGet: 14000, mainGive: 10000, deltaMain: 4000, basis: 'value', basisField: 'value',
    get: { items: [{ name: 'P', value: 10000, projected: true, noValue: true }, { name: 'V', value: 4000 }] } };
  check('projected reçu compté à moitié : piège, note sombre', soundFor('inbound', [{ kind: 'inbound', analysis: trap }], { ...S, projectedKeep: 50 }) === 'grade:transpose:2:chime');
  check('projected compté en entier : comme avant', soundFor('inbound', [{ kind: 'inbound', analysis: trap }], { ...S, projectedKeep: 100 }) === 'grade:transpose:5:chime');
}

console.log('\nNotifications refaites (12 déc.) : filtres, ventes, deals');
{
  const { passesFilters } = await import(new URL('../src/common/filters.js', import.meta.url).href);
  const { tradeScore } = await import(new URL('../src/common/notif-score.js', import.meta.url).href);
  const { newSales } = await import(new URL('../src/background/sales.js', import.meta.url).href);
  const { dealHits, dealSig } = await import(new URL('../src/background/deal-alerts.js', import.meta.url).href);
  const a = (mainGet, mainGive, items = []) => ({ mainGet, mainGive, deltaMain: mainGet - mainGive, pctMain: (mainGet - mainGive) / mainGive * 100,
    basis: 'value', basisField: 'value', get: { items } });
  const card = (an) => ({ kind: 'inbound', partner: { id: 5 }, analysis: an });
  check('gain minimum : +800 filtré à 1 000', !passesFilters(card(a(2800, 2000)), { minGainValue: 1000 }).ok);
  check('gain minimum : +3 000 passe', passesFilters(card(a(13000, 10000)), { minGainValue: 1000 }).ok);
  const proj = a(14000, 10000, [{ name: 'P', value: 10000, projected: true, noValue: true }, { name: 'V', value: 4000 }]);
  check('trades gagnants seulement : un gain qui ne tient qu’au projected est filtré', !passesFilters(card(proj), { onlyWins: true, projectedKeep: 50 }).ok);
  check('un projected AVEC value Rolimon’s compte en entier', tradeScore(a(14000, 10000, [{ name: 'P', value: 10000, projected: true }]), { projectedKeep: 0 }).cut === 0);
  check('en base RAP, un projected coté reste corrigé', tradeScore({ ...proj, basis: 'rap', basisField: 'rap',
    get: { items: [{ name: 'P', rap: 10000, value: 10000, projected: true }] } }, { projectedKeep: 50 }).cut === 5000);
  const s = tradeScore(proj, { projectedKeep: 50 });
  check('le piège est nommé, avec le projected', s.trap && s.verdict.label === 'Piège projected' && s.traps[0] === 'P');
  check('petit gain : libellé à part', tradeScore(a(2800, 2000), { smallWin: 1000 }).verdict.label === 'Petit gain');

  const cat = { assets: { 100: ['Limited A', '', 5000, 6000, 2, 2, 0, 0, 0] } };
  const sale = (h, id, amount, type = 'Asset') => ({ idHash: h, isPending: true, agent: { name: 'buyer' }, details: { id, name: 'N' + id, type }, currency: { amount } });
  const got = newSales([sale('x3', 100, 3500), sale('x2', 100, 3400), sale('x1', 999, 2)], [], cat, 'limited');
  check('ventes : un limited, deux exemplaires regroupés, l’UGC ignoré', got.length === 1 && got[0].count === 2 && got[0].amount === 6900);
  check('ventes : mode « toutes » garde l’UGC', newSales([sale('x1', 999, 2)], [], cat, 'all').length === 1);
  check('ventes : une vente déjà vue ne revient pas', newSales([sale('x3', 100, 3500)], ['x3'], cat, 'limited').length === 0);

  // Le quota des ventes est à part (12 déc. : cinq appels d'affilée suffisent au 429, les trades passent encore).
  const api = await import(new URL('../src/common/api.js', import.meta.url).href);
  const rateBefore = api.rateLimits()['roblox.com'];
  route = (url, json) => url.includes('transaction-records') ? json({ errors: [] }, 429) : null;
  const err = await api.getSales(1).catch(e => e);
  route = null;
  check('ventes limitées (429) : l’erreur remonte, la cadence de Roblox ne bouge pas',
    err?.isRate === true && api.rateLimits()['roblox.com'] === rateBefore);
  const t429 = Date.now();
  await api.getInboundCount().catch(() => 0);
  check('… et les trades ne sont pas mis en pause', Date.now() - t429 < 1000);

  const now = Date.now();
  const deal = (key, o) => ({ key, name: key, kind: 'asset', id: 1, bp: 7000, value: 10000, rap: 9000, dealValue: 30, dealRap: 22, at: now, projected: false, ...o });
  const set = { dealMinPct: 20, dealMinValue: 1000, dealMaxPrice: 0, dealSkipProjected: true };
  const prev = { sig: dealSig(set), seen: {}, alerted: {} };
  const hitsOf = (items, s = set, p = prev) => dealHits(items, s, p, now).hits;
  check('deal : −30 % sous la value sonne', hitsOf([deal('a')]).length === 1);
  check('deal : projected ignoré', hitsOf([deal('a', { projected: true })]).length === 0);
  check('deal : au-dessus du prix maximum ignoré', hitsOf([deal('a')], { ...set, dealMaxPrice: 5000 }).length === 0);
  check('deal : première lecture, la photo sans sonner', hitsOf([deal('a')], set, null).length === 0);
  check('deal : critères changés, la photo sans rafale', hitsOf([deal('a')], { ...set, dealMinPct: 10 }).length === 0);
  check('deal : déjà là à la lecture d’avant, silencieux (même si son RAP a bougé)', hitsOf([deal('a', { rap: 9500 })], set, { ...prev, seen: { a: 7000 } }).length === 0);
  check('deal : déjà là mais moins cher, ressonne', hitsOf([deal('a', { bp: 6500 })], set, { ...prev, seen: { a: 7000 } }).length === 1);
  check('deal : sous-coupé d’1 R$, silencieux', hitsOf([deal('a', { bp: 6999 })], set, { ...prev, seen: { a: 7000 } }).length === 0);
  check('deal : déjà sonné au même prix (sorti puis revenu), silencieux', hitsOf([deal('a')], set, { ...prev, alerted: { a: { bp: 7000, at: now - 1e3 } } }).length === 0);
  check('deal : sonné il y a 7 h, ressonne', hitsOf([deal('a')], set, { ...prev, alerted: { a: { bp: 7000, at: now - 7 * 3600e3 } } }).length === 1);
  check('deal : sans value, jugé sur le RAP', hitsOf([deal('a', { value: 0, dealValue: null, dealRap: 25 })])[0]?.ref === 'rap');
}

console.log('\n« Contribuer » : le popup fermé sur la demande de permission');
{
  preset();
  await import(SW + '?run=join');
  const fire = (origins) => Promise.all((listeners.padded || []).map(fn => fn({ origins })));
  const read = () => store.get('settings') || {};

  store.set('settings', { ...read(), neuronalJoinAt: Date.now() - 5e3 });
  await fire(['https://www.example.com/*']);
  check('une autre permission ne vaut pas réponse', !read().neuronalShare);
  await fire(['https://neuronal.live/*']);
  check('le worker active la contribution à la place du popup',
    read().neuronalShare === true && read().neuronalLookup === true && read().neuronalAsked === true && !read().neuronalJoinAt);

  store.set('settings', { ...read(), neuronalShare: false, neuronalAsked: false, neuronalJoinAt: Date.now() - 10 * 60e3 });
  await fire(['https://neuronal.live/*']);
  check('un clic trop ancien ne compte plus', !read().neuronalShare);
  store.set('settings', { ...read(), neuronalJoinAt: 0 });
  await fire(['https://neuronal.live/*']);
  check('permission accordée depuis les réglages : la case décide seule', !read().neuronalShare);
}

console.log('\nContre-offre : la vérification en deux étapes, du défi au trade rejoué');
{
  preset({ inboundCount: 1, snapshot: { inbound: [{ tradeId: 777 }], outbound: [] } });
  const meta = btoa(JSON.stringify({ userId: 1, challengeId: 'interne-1', actionType: 'Generic' }));
  const envois = [];
  route = async (url, json, init) => {
    if (url.includes('/trades/777/counter')) {
      const h = init.headers || {};
      envois.push(h);
      if (!h['rblx-challenge-id']) return new Response('{}', { status: 403, headers: {
        'rblx-challenge-id': 'defi-1', 'rblx-challenge-type': 'twostepverification', 'rblx-challenge-metadata': meta } });
      return json({ id: 778 });
    }
    if (url.includes('/configuration')) return json({ primaryMediaType: 'Authenticator' });
    if (url.includes('/authenticator/verify')) return json({ verificationToken: 'jeton-1' });
    if (url.includes('/challenge/v1/continue')) return json({});
    return null;
  };
  await import(SW + '?run=2sv');
  const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
  const uuid = (n) => `0000000${n}-0000-4000-8000-000000000000`;
  const r1 = await send({ type: 'ronote:counter', tradeId: 777, partnerId: 9, give: [uuid(1)], get: [uuid(2)] });
  check('le défi demande le code de l\'application', r1?.twoStep?.media === 'authenticator' && !!r1.twoStep.key);
  const r2 = await send({ type: 'ronote:2sv', key: r1?.twoStep?.key, code: '123456' });
  check('après le code, la contre-offre part', r2?.ok === true);
  check('elle est rejouée UNE fois (le jeton ne sert qu\'une fois)', envois.length === 2);
  const h = envois[1] || {};
  check('le rejeu porte le défi résolu', h['rblx-challenge-id'] === 'defi-1' && h['rblx-challenge-type'] === 'twostepverification'
    && JSON.parse(atob(h['rblx-challenge-metadata'] || 'e30=')).verificationToken === 'jeton-1');
  check('aucun en-tête interne ne part chez Roblox', !('_via' in h));

  // Code accepté, mais Roblox refuse le trade rejoué : l'erreur dit que le code n'y est pour rien.
  route = async (url, json, init) => {
    if (url.includes('/trades/777/counter')) {
      if (!(init.headers || {})['rblx-challenge-id']) return new Response('{}', { status: 403, headers: {
        'rblx-challenge-id': 'defi-2', 'rblx-challenge-type': 'twostepverification', 'rblx-challenge-metadata': meta } });
      return new Response(JSON.stringify({ errors: [{ code: 16, message: 'Trade value ratio is not sufficient' }] }), { status: 400 });
    }
    if (url.includes('/configuration')) return json({ primaryMediaType: 'Authenticator' });
    if (url.includes('/authenticator/verify')) return json({ verificationToken: 'jeton-2' });
    if (url.includes('/challenge/v1/continue')) return json({});
    return null;
  };
  const r3 = await send({ type: 'ronote:counter', tradeId: 777, partnerId: 9, give: [uuid(1)], get: [uuid(2)] });
  const r4 = await send({ type: 'ronote:2sv', key: r3?.twoStep?.key, code: '000000' });
  check('code bon, trade refusé : le motif de Roblox, marqué « le code est bon »',
    r4?.codeOk === true && r4.error === 'Trade value ratio is not sufficient' && !r4.badCode);
  const r5 = await send({ type: 'ronote:2sv', key: 'inconnue', code: '000000' });
  check('vérification expirée : pas de « code bon »', r5?.error === 'expired' && !r5.codeOk);
  route = null;
}

console.log('\nPréchargement des inventaires au survol');
{
  preset();
  route = async (url, json) => (url.includes('/tradableItems') ? json({ items: [], nextPageCursor: null }) : null);
  await import(SW + '?run=warm');
  const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
  await send({ type: 'ronote:inv-warm', partnerId: 9 });
  await sleep(50);
  const lus = calls.filter(c => c.includes('/tradableItems')).length;
  check('le survol lit les deux inventaires', lus === 2);
  await send({ type: 'ronote:counter-load', partnerId: 9 });
  check('l\'éditeur les reprend sans relire Roblox', calls.filter(c => c.includes('/tradableItems')).length === lus);
  route = null;
}

console.log('\nNouveau trade composé dans le popup');
{
  preset();
  route = async (url, json) => (url.endsWith('/v2/trades/send') ? json({ id: 4242 }) : null);
  await import(SW + '?run=send');
  const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
  const uuid = (n) => `0000000${n}-0000-4000-8000-000000000000`;
  const r = await send({ type: 'ronote:send-trade', partnerId: 9, partner: 'bob', give: [uuid(1)], get: [uuid(2)], giveValue: 10, getValue: 12,
    giveItems: [{ uaid: uuid(1), assetId: 1028606, name: 'Red Baseball Cap' }], getItems: [{ uaid: uuid(2), assetId: 1028720, name: 'Viking Helm' }] });
  check('le trade part par POST /v2/trades/send', r?.ok === true && calls.some(c => c === 'POST https://trades.roblox.com/v2/trades/send'));
  check('son numéro revient', r.tradeId === 4242);
  check('il n’est pas marqué vu : le passage suivant le suit (contre-offre liée, suivi auto)', !(store.get('streams')?.outbound?.seen || []).includes(4242));
  const ligne = (store.get('state')?.snapshot?.outbound || []).find(t => t.tradeId === 4242);
  check('… et il est DANS les « Envoyés » tout de suite, avec son partenaire', !!ligne?.pending && ligne.partner?.id === 9);
  check('la carte du trade revient avec la réponse : rien à relire chez Roblox',
    r.card?.tradeId === 4242 && r.card.kind === 'outbound' && r.card.partner?.id === 9 && r.card.analysis?.give?.items?.length === 1 && r.card.analysis?.get?.items?.length === 1);
  const lecturesDetail = calls.filter(c => /trades\/4242(?:$|[?/])/.test(c)).length;
  const h = await send({ type: 'ronote:hydrate', ids: [4242], kind: 'outbound' });
  check('le popup rouvert la retrouve sans lire son détail', h?.cards?.[0]?.tradeId === 4242
    && calls.filter(c => /trades\/4242(?:$|[?/])/.test(c)).length === lecturesDetail);
  const avant = calls.length;
  await sleep(1700);
  check("une vérification part 1,5 s après l'envoi, sans attendre la cadence", calls.length > avant);
  const vide = await send({ type: 'ronote:send-trade', partnerId: 9, give: [], get: [uuid(2)] });
  check('un trade sans rien de mon côté est refusé avant Roblox', !!vide?.error);
  route = null;
}

console.log('\nNouveau trade : la vérification des trades de Roblox (code 23, 4 déc.)');
{
  preset();
  const envois = [];
  let redeem = null, verify = null, generate = 0;
  route = async (url, json, init) => {
    if (url.endsWith('/v2/trades/send')) {
      envois.push(init.headers || {});
      return redeem ? json({ tradeId: 5151 }) : json({ errors: [{ code: 23, message: 'Trade friction encountered.' }] }, 403);
    }
    if (url.endsWith('/trade-friction/two-step-verification/generate')) { generate++; return json('defi-trade-1'); }
    if (url.includes('/configuration')) return json({ primaryMediaType: 'Authenticator' });
    if (url.includes('/authenticator/verify')) { verify = JSON.parse(init.body); return json({ verificationToken: 'jeton-t' }); }
    if (url.endsWith('/trade-friction/two-step-verification/redeem')) { redeem = JSON.parse(init.body); return json(true); }
    return null;
  };
  await import(SW + '?run=friction');
  const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
  const uuid = (n) => `0000000${n}-0000-4000-8000-000000000000`;
  const r1 = await send({ type: 'ronote:send-trade', partnerId: 9, partner: 'bob', give: [uuid(1)], get: [uuid(2)] });
  check('le code 23 ouvre la saisie du code, pas une erreur', r1?.twoStep?.media === 'authenticator' && !r1.error);
  check('Roblox ouvre le défi des trades une seule fois', generate === 1);
  check('le refus n’est pas renvoyé depuis un onglet (il vaut pour le compte)', envois.length === 1);
  const again = await send({ type: 'ronote:2sv', key: r1?.twoStep?.key, resend: true });
  check('renvoyer le code garde le même défi', again?.ok === true && generate === 1);
  const r2 = await send({ type: 'ronote:2sv', key: r1?.twoStep?.key, code: '123456' });
  check('le code est vérifié pour une action « ItemTrade » sur le défi des trades', verify?.actionType === 'ItemTrade' && verify?.challengeId === 'defi-trade-1');
  check('le jeton est échangé chez Roblox (redeem)', redeem?.challengeToken === 'defi-trade-1' && redeem?.verificationToken === 'jeton-t');
  check('puis le trade repart, et son numéro (tradeId) revient', r2?.ok === true && r2.tradeId === 5151 && envois.length === 2);
  route = null;
}

console.log('\nLe code 2FA : gardé, partagé, retenté, et la photo du compte (23 déc.)');
{
  preset();
  const mem = new Map();
  chrome.storage.session = {
    async get(k) { return k === null ? Object.fromEntries([...mem].map(([x, v]) => [x, clone(v)])) : mem.has(k) ? { [k]: clone(mem.get(k)) } : {}; },
    async set(o) { for (const [k, v] of Object.entries(o)) mem.set(k, clone(v)); },
    async remove(ks) { for (const k of [].concat(ks)) mem.delete(k); }
  };
  let generate = 0, verify = 0, verified = false, head = 'https://tr.rbxcdn.com/avant';
  const heads = [];
  route = async (url, json) => {
    if (url.endsWith('/v2/trades/send')) return verified ? json({ tradeId: 7000 + calls.length }) : json({ errors: [{ code: 23, message: 'Trade friction encountered.' }] }, 403);
    if (url.endsWith('/two-step-verification/generate')) return json('defi-' + (++generate));
    if (url.includes('/configuration')) return json({ primaryMediaType: 'Authenticator' });
    if (url.includes('/authenticator/verify')) { verify++; return json({ verificationToken: 'j' }); }
    if (url.endsWith('/two-step-verification/redeem')) { verified = true; return json(true); }
    if (url.includes('/avatar-headshot')) { heads.push(url); return json({ data: [{ targetId: 1, state: 'Completed', imageUrl: head }] }); }
    return null;
  };
  await import(SW + '?run=2fa-garde');
  let send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
  const uuid = (n) => `0000000${n}-0000-4000-8000-000000000000`;
  const trade = { type: 'ronote:send-trade', partnerId: 9, partner: 'bob', give: [uuid(1)], get: [uuid(2)] };
  const r1 = await send(trade), r2 = await send(trade);
  check('deux trades refusés : chacun garde sa demande', !!r1?.twoStep?.key && !!r2?.twoStep?.key);
  await import(SW + '?run=2fa-reveil');            // Chrome a endormi le service worker, puis l'a relancé
  const r3 = await send({ type: 'ronote:2sv', key: r1.twoStep.key, code: '123456' });
  check('le worker s’est endormi pendant la saisie : le code passe quand même', r3?.ok === true && verify === 1);
  const r4 = await send({ type: 'ronote:2sv', key: r2.twoStep.key, auto: true });
  check('l’autre trade part sans second code', r4?.ok === true && verify === 1);

  verified = false; mem.delete('twoStepOk');
  const r5 = await send(trade), k5 = 'twoStep:' + r5.twoStep.key, before = generate;
  mem.set(k5, { ...mem.get(k5), at: Date.now() - 20 * 60e3, openedAt: Date.now() - 20 * 60e3 });
  const r6 = await send({ type: 'ronote:2sv', key: r5.twoStep.key, code: '123456' });
  check('défi vieux de 20 min : rouvert, le même code suffit', r6?.ok === true && generate === before + 1);

  verified = false; mem.delete('twoStepOk');
  const r7 = await send(trade);
  check('rien de déverrouillé : la demande reste ouverte', (await send({ type: 'ronote:2sv', key: r7.twoStep.key, auto: true }))?.locked === true);
  mem.set('autoCodeOpen:1', { secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', at: Date.now(), until: 0 });
  check('déverrouillé ailleurs : elle se termine seule', (await send({ type: 'ronote:2sv', key: r7.twoStep.key, auto: true }))?.ok === true);
  verified = false; mem.delete('twoStepOk');
  const v = verify, both = await Promise.all([send(trade), send(trade)]);
  check('deux trades ensemble, clé ouverte : un seul code pour les deux', both.every(r => r?.ok) && verify === v + 1);

  const T = await import('../src/background/twostep.js');
  let refus = 1; const waits = [], ancien = route;
  route = async (url, json, init) => (url.includes('/authenticator/verify') && refus-- > 0 ? json({ errors: [{ code: 10 }] }, 400) : ancien(url, json, init));
  const ch = () => ({ id: 'x', type: 'tradefriction', meta: { userId: 1, challengeId: 'c', actionType: 'ItemTrade' } });
  await T.autoFinish(ch(), 'authenticator', 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', async (ms) => { waits.push(ms); });
  check('code automatique refusé : retenté avec le suivant', waits.length === 1 && waits[0] <= 30250);
  refus = 2;
  const ko = await T.autoFinish(ch(), 'authenticator', 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', async () => {}).catch(e => e);
  check('… une seule fois : au second refus, on demande à la main', ko?.badCode === true && refus === 0);
  route = ancien;

  // Les workers des essais d'avant vivent encore ici (un seul dans Chrome) : leurs passages occupaient la file de requêtes.
  store.set('settings', { ...store.get('settings'), enabled: false });
  head = 'https://tr.rbxcdn.com/apres';
  await send({ type: 'ronote:avatars' });
  check('à l’ouverture du popup, la photo du compte est relue', store.get('state')?.userAvatar === head);
  const n = heads.length;
  await send({ type: 'ronote:avatars' });
  check('… sans redemander à chaque ouverture', heads.length === n);
  head = 'https://tr.rbxcdn.com/encore';
  await send({ type: 'ronote:avatar-changed' });
  check('avatar changé sur Roblox : la nouvelle photo arrive en quelques secondes', await waitFor(() => store.get('state')?.userAvatar === head, 9000));
  delete chrome.storage.session;
  route = null;
}

console.log('\nNouveau trade : Roblox répond 200 mais bloque le compte (restriction économique)');
{
  preset();
  route = async (url, json) => (url.endsWith('/v2/trades/send') ? json({ FailureReason: 'TradeLimitExceeded', ExpirationTimeInMinutes: 90 }) : null);
  await import(SW + '?run=restriction');
  const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
  const uuid = (n) => `0000000${n}-0000-4000-8000-000000000000`;
  const r = await send({ type: 'ronote:send-trade', partnerId: 9, give: [uuid(1)], get: [uuid(2)] });
  check('ce n’est pas un succès', !r?.ok && /TradeLimitExceeded/.test(r?.error || '') && /2 h/.test(r.error));
  check('aucun trade fantôme : ni numéro ni carte « Envoyés »', !r?.tradeId && !r?.card && !r?.state);
  route = null;
}

console.log('\nÉcriture relayée par un onglet roblox.com : l’en-tête signé par le site');
{
  preset();
  const vus = [];
  route = async (url, json, init) => {
    if (!url.endsWith('/v2/trades/send')) return null;
    const h = init.headers || {};
    vus.push(h);
    return h['x-bound-auth-token'] ? json({ tradeId: 6262 }) : json({ errors: [{ code: 0, message: 'Unauthorized' }] }, 401);
  };
  const worlds = [];
  const before = { tabs: chrome.tabs, scripting: chrome.scripting };
  chrome.tabs = { query: async () => [{ id: 7 }] };
  chrome.scripting = { executeScript: async ({ func, args, world }) => { if (String(args[0]).endsWith('/v2/trades/send')) worlds.push(world); return [{ result: await func(...args) }]; } };
  globalThis.document = { documentElement: {}, querySelector: () => ({ dataset: { token: 'csrf-page' } }) };
  globalThis.CoreRobloxUtilities = { boundAuthTokensHttpUtil: {
    buildConfigBoundAuthToken: async (cfg) => ({ ...cfg, headers: { 'x-bound-auth-token': `v1|${cfg.method}|signé` } }) } };
  await import(SW + '?run=relay-bat');
  const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
  const uuid = (n) => `0000000${n}-0000-4000-8000-000000000000`;
  const r = await send({ type: 'ronote:send-trade', partnerId: 9, give: [uuid(1)], get: [uuid(2)] });
  check('le relais s’exécute dans le monde de la page', worlds[0] === 'MAIN');
  const relay = vus.find(h => h['x-bound-auth-token']);
  check('il joint l’en-tête que le site a signé, et le jeton CSRF de la page', relay?.['x-bound-auth-token'] === 'v1|POST|signé' && relay['x-csrf-token'] === 'csrf-page');
  check('le trade part par l’onglet', r?.ok === true && r.via === 'onglet' && r.tradeId === 6262);
  const avant = vus.length;
  const r2 = await send({ type: 'ronote:send-trade', partnerId: 9, give: [uuid(1)], get: [uuid(2)] });
  check('le trade suivant part tout de suite par l’onglet : plus d’envoi direct voué à l’échec',
    r2?.ok === true && r2.via === 'onglet' && vus.length === avant + 1 && !!vus.at(-1)['x-bound-auth-token']);
  Object.assign(chrome, before);
  delete globalThis.document; delete globalThis.CoreRobloxUtilities;
  route = null;
}

console.log('\nPortefeuille : installation fraîche, compte que Rolimon\'s n\'a jamais scanné');
{
  (await import(new URL('../src/common/api.js', import.meta.url).href)).clearRateHolds();
  const { readFileSync } = await import('node:fs');
  const fx = (f) => JSON.parse(readFileSync(new URL('./fixtures/' + f, import.meta.url), 'utf8'));
  store.clear();
  // Rien n'a encore tourné : pas de `state`, donc pas d'identité. `enabled: false` : seul le popup demande le calcul.
  store.set('settings', { enabled: false, useRolimons: true, trackPortfolio: true, desktopNotifications: false, sound: false });
  calls = [];
  let scanned = false;
  const inst = (n, id) => ({ collectibleItemInstanceId: `000000${n}0-0000-4000-8000-000000000000`, itemTarget: { itemType: 'Asset', targetId: String(id) }, itemName: 'x' });
  route = async (url, json) => {
    if (url.includes('/items/v3/itemdetails')) return json(fx('rolimons-v3-itemdetails.json'));
    if (url.includes('/items/v1/itemdetails')) return json(fx('rolimons-itemdetails.json'));
    // Les réponses de l'API de Rolimon's relevées le 12 déc. : compte jamais scanné (la lecture lance le scan), puis scanné.
    if (url.includes('/playerinfo/1')) return json(scanned
      ? { success: true, name: 'me', value: 9000, rap: 8000, rank: 1234, privacy_enabled: false, terminated: false, last_scan: 1797066701 }
      : { success: true, name: 'me', value: null, rap: null, rank: null, privacy_enabled: false, terminated: false, stats_updated: null, last_scan: null });
    if (url.includes('/playerassets/1')) return json({ success: true, playerTerminated: false, playerPrivacyEnabled: false, playerId: 1,
      chartNominalScanTime: 1797033600, playerAssets: scanned ? { 1028606: [1, 2], 1028720: [3] } : {} });
    if (url.includes('/v2/users/1/tradableItems')) return json({ items: [
      { itemTarget: { itemType: 'Asset', targetId: '1028606' }, instances: [inst(1, 1028606), inst(2, 1028606)] },
      { itemTarget: { itemType: 'Asset', targetId: '1028720' }, instances: [inst(3, 1028720)] }], nextPageCursor: null });
    if (url.includes('rolimons.com/player/')) return new Response('', { status: 404 });
    return null;
  };
  await import(SW + '?run=fresh');
  const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
  const r1 = await send({ type: 'ronote:portfolio' });
  const total = (r1?.report?.items || []).reduce((s, i) => s + i.total, 0);
  check('le calcul répond sans attendre le premier passage (identité lue sur place)', !r1?.error && Number(r1?.report?.userId) === 1);
  check('jamais scanné : le portefeuille vient de l\'inventaire Roblox, estimé', r1?.report?.own === true && r1.report.estimated === true);
  check('les objets sont listés avec leurs quantités', r1?.report?.items?.length === 2 && r1.report.countedItems === 3);
  check('le solde affiché est leur total, pas 0', total > 0 && r1?.state?.portfolioLast?.v === total);
  check('Rolimon\'s sera redemandé dans 5 min, pas 30', Date.now() - (r1?.state?.portfolioAt || 0) > 20 * 60e3);
  const own = () => calls.filter(c => c.includes('/v2/users/1/tradableItems')).length;
  const before = own();
  scanned = true;
  const r2 = await send({ type: 'ronote:portfolio' });
  check('une fois scanné : le chiffre officiel de Rolimon\'s prend le relais', !r2?.report?.own && !r2.report.estimated
    && r2.state.portfolioLast.v === 9000 && r2.state.portfolioRank === 1234);
  check('et l\'inventaire Roblox n\'est plus relu', own() === before);
  // La page d'historique ne répond pas (404) : 5 min après le premier échec, 10 après le second.
  const wait = (st) => Math.round((st.historyFetchedAt + 3 * 3600e3 - Date.now()) / 60e3);
  check('page d\'historique injoignable : le délai double à chaque échec',
    r1?.state?.historyFails === 1 && wait(r1.state) === 5 && r2?.state?.historyFails === 2 && wait(r2.state) === 10);
  route = null;
}

console.log('\nLes notes jouent vraiment, pour chaque son et chaque famille');
{
  const { playToneInPage, gradeTone, GRADE_STYLES, TONE_NAMES } = await import(new URL('../src/common/tones.js', import.meta.url).href);
  // Un faux WebAudio : on compte les notes et on vérifie leurs fréquences.
  let notes = [], bad = 0;
  const param = () => ({ setValueAtTime: (v) => { if (!(v > 0) || !isFinite(v)) bad++; }, exponentialRampToValueAtTime: (v) => { if (!(v > 0) || !isFinite(v)) bad++; } });
  globalThis.window = { AudioContext: class { constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
    createOscillator() { const o = { frequency: param(), connect() {}, start() {}, stop() {} }; notes.push(o); return o; }
    createGain() { return { gain: param(), connect() {} }; } close() {} } };
  const count = (name) => { notes = []; return playToneInPage(name, 0.6) ? notes.length : -1; };
  let ok = true;
  for (const base of TONE_NAMES) for (const style of GRADE_STYLES) for (let n = 1; n <= 5; n++) if (count(gradeTone(n, style, base)) < 1) ok = false;
  check('chaque son × famille × note joue au moins une note', ok);
  check('aucune fréquence ni volume invalide', bad === 0);
  check('note 3 = le son tel quel', count(gradeTone(3, 'grow', 'coins')) === count('coins'));
  check('qui grandit : très bon a plus de notes que très mauvais', count(gradeTone(5, 'grow', 'ping')) > count(gradeTone(1, 'grow', 'ping')));
  delete globalThis.window;
}

console.log('\nUn trade reçu n’attend pas le reste (28 déc.)');
{
  const api = await import(new URL('../src/common/api.js', import.meta.url).href);
  const { withDefaults } = await import(new URL('../src/common/state.js', import.meta.url).href);
  const them = { id: 9, name: 'bob', displayName: 'bob' }, me = { id: 1 };
  const row = (id, status, age) => ({ id, user: them, status, isActive: status === 'Open', created: new Date(Date.now() - age).toISOString() });
  const item = (assetId) => [{ id: assetId, assetId, name: 'I' + assetId, recentAveragePrice: 100 }];
  let countered = false, chat = 0;
  preset();
  store.set('settings', { ...store.get('settings'), desktopNotifications: true, pollSeconds: 5 });
  const shown = [];
  const create = chrome.notifications.create;
  chrome.notifications.create = async (id) => { shown.push(id); return id; };
  route = async (url, json) => {
    if (url.includes('thumbnails')) return new Response('{}', { status: 429, headers: { 'retry-after': '30' } });
    if (url.includes('platform-chat-api')) { chat++; await sleep(20000); }
    if (/\/trades\/Outbound\?/.test(url)) return json({ data: countered ? [] : [row(555, 'Open', 6e4)] });
    if (/\/trades\/Inactive\?/.test(url)) return json({ data: countered ? [row(555, 'Countered', 6e4)] : [] });
    if (/\/trades\/Inbound\?/.test(url)) return json({ data: countered ? [row(777, 'Open', 0)] : [] });
    if (/v1\/trades\/777/.test(url)) return json({ ...row(777, 'Open', 0), offers: [{ user: me, robux: 0, userAssets: item(11) }, { user: them, robux: 0, userAssets: item(12) }] });
    return null;
  };
  await import(SW + '?run=vite');
  await waitFor(() => chat > 0);                  // la première vérification est finie, les messages traînent
  api.getUserHeadshot(4242).catch(() => {});      // et Roblox vient de refuser une photo pour 30 s
  await waitFor(() => api.rateHolds().thumbs > 20000);
  countered = true;
  const t0 = Date.now();
  const got = await waitFor(() => shown.some(id => id.endsWith(':777')), 12000);
  check(`photos refusées et messages lents : le trade est annoncé à la vérification suivante (${((Date.now() - t0) / 1000).toFixed(1)} s)`, got && Date.now() - t0 < 9000);
  check('à 5 s, une contre-offre est annoncée comme telle', shown.includes('ronote:counter:777') && !shown.includes('ronote:inbound:777'));
  chrome.notifications.create = create;
  route = null;
  api.clearRateHolds();
  check('cadence : le 30 s d’office passe à 10 s, un choix reste', [withDefaults({ pollSeconds: 30 }), withDefaults({ pollSeconds: 60 }), withDefaults({ pollSeconds: 30, pollV: 2 })].map(s => s.pollSeconds).join() === '10,60,30');
}

console.log('\nUn contributeur sans alerte « trade terminé » (28 déc.)');
{
  preset();
  store.set('settings', { ...store.get('settings'), desktopNotifications: true, watchCompleted: false, neuronalShare: true, useRolimons: true, trackPortfolio: true });
  store.set('neuronalShare', { presence: { 1: Date.now() - 8 * 3600e3 } });
  const shown = [], create = chrome.notifications.create;
  chrome.notifications.create = async (id) => { shown.push(id); return id; };
  calls = []; bodies = [];
  const them = { id: 9, name: 'bob', displayName: 'bob' };
  const row = { id: 888, user: them, status: 'Completed', isActive: false, created: new Date().toISOString() };
  const item = (id) => [{ id, assetId: id, name: 'I' + id, recentAveragePrice: 100 }];
  let slow = false;
  route = async (url, json) => {
    if (/\/trades\/Completed\?/.test(url)) return json({ data: [row] });
    if (/v1\/trades\/888/.test(url)) return json({ ...row, offers: [{ user: { id: 1 }, robux: 0, userAssets: item(11) }, { user: them, robux: 50, userAssets: item(12) }] });
    if (/rolimons\.com\/(player|playerapi|players)/.test(url) || url.includes('/assets/collectibles')) { slow = true; await sleep(6000); return json({}, 500); }
    if (url.includes('/ext/v1/')) return json({ ok: true });
    return null;
  };
  await import(SW + '?run=contrib');
  const sent = () => bodies.filter(([u]) => /ext\/v1\/(trades|presence)$/.test(u));
  check('le trade puis la présence partent', await waitFor(() => sent().length >= 2, 10000) && sent().map(([u]) => u.split('/').pop()).join(',') === 'trades,presence');
  check('sans attendre Rolimon’s', !slow || calls.findIndex(c => c.includes('/ext/v1/trades')) < calls.findIndex(c => /rolimons\.com\/(player|playerapi|players)/.test(c) || c.includes('/assets/collectibles')));
  const t = JSON.parse(sent()[0]?.[1] || '{}').trades?.[0];
  check('exemplaires exacts (uaid) et Robux de chaque côté', t?.id === 888 && t.gave.items[0].uaid === 11 && t.got.items[0].uaid === 12 && t.got.robux === 50);
  check('ni alerte ni journal', !shown.some(id => id.endsWith(':888')) && !(store.get('history') || []).some(h => h.tradeId === 888));
  chrome.notifications.create = create;
  route = null;
}

console.log(`\n${passed} réussis, ${failed} échoués.`);
process.exit(failed ? 1 : 0);
