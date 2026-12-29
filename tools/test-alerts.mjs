// Les alertes de trade de bout en bout : le vrai service worker face à un faux Roblox, un processus par cas.
// Usage : node tools/test-alerts.mjs ancien | attente | seul | freine | accepte | coupe | filtre | appareils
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
  store.set('settings', { enabled: true, useRolimons: false, trackPortfolio: false, desktopNotifications: true, sound: false, pollSeconds: 10, pollV: 2 });
  store.set('state', { userId: 1, userName: 'me', meCheckedAt: Date.now(), ...state });
  store.set('streams', seeded());
  calls = [];
}
const SW = new URL('../src/background/service-worker.js', import.meta.url).href;

/* Un faux Roblox : ses quatre listes, le détail d'un trade, et ce que l'écran a montré. */
const me = { id: 1, name: 'me' }, bob = { id: 9, name: 'bob', displayName: 'bob' };
const HOUR = 3600e3;
const row = (id, status = 'Open', age = 0, user = bob) => ({ id, user, status, isActive: status === 'Open', created: new Date(Date.now() - age).toISOString() });
const item = (assetId, rap) => [{ id: assetId, assetId, name: 'I' + assetId, recentAveragePrice: rap }];
const lists = { Inbound: [], Outbound: [], Completed: [], Inactive: [] };
const status = {};           // trade → son état, pour son détail
let slow = null;             // détail refusé par Roblox (429)
const shown = [], updated = [], cleared = [];
chrome.notifications.create = async (id, o) => { shown.push({ id, at: Date.now(), ...o }); return id; };
chrome.notifications.update = async (id, o) => { updated.push({ id, ...o }); return true; };
chrome.notifications.clear = async (id) => { cleared.push(id); return true; };
route = async (url, json) => {
  const list = /\/trades\/(Inbound|Outbound|Completed|Inactive)\?/.exec(url)?.[1];
  if (list) return json({ data: lists[list] });
  if (url.endsWith('/accept')) return json({});
  const id = Number(/\/v[12]\/trades\/(\d+)$/.exec(url)?.[1]);
  if (id && slow?.(url)) return slow(url);
  return id ? json({ ...row(id, status[id] || 'Open'), offers: [{ user: me, robux: 0, userAssets: item(11, 1000) }, { user: bob, robux: 0, userAssets: item(12, 1500) }] }) : null;
};
const ids = () => shown.map(n => n.id);
const send = (msg) => new Promise(res => listeners.message.at(-1)(msg, {}, res));
const boot = async (run = 1) => { await import(SW + '?run=' + run); await waitFor(() => (store.get('state')?.lastOkAt || 0) > 0); await sleep(150); };
const CASE = process.argv[2];

const CASES = {
  /** Envoyé ce matin, contré ce soir : la liste des inactifs, classée par date de création, ne le montre pas. */
  async ancien() {
    lists.Outbound = [row(500, 'Open', 8 * HOUR), row(501, 'Open', 9 * HOUR, { id: 10, name: 'eve' })];
    await boot();
    lists.Outbound = [lists.Outbound[1]]; status[500] = 'Countered'; lists.Inbound = [row(700)];
    const t0 = Date.now();
    await waitFor(() => shown.length > 0, 14000);
    check(`la contre-offre est annoncée comme telle, au passage suivant (${((Date.now() - t0) / 1000).toFixed(1)} s)`, ids().join() === 'ronote:counter:700');
    check('elle dit à quel trade elle répond et ce qu’elle contient', /#500/.test(shown[0]?.message) && /I12/.test(shown[0]?.message));
    // Le même joueur propose ensuite autre chose : ce n'est plus une contre-offre.
    lists.Inbound = [row(701), ...lists.Inbound];
    await waitFor(() => shown.length > 1, 14000);
    check('son trade suivant est un nouveau trade', ids().at(-1) === 'ronote:inbound:701');
  },
  /** « Contré » se voit avant la contre-offre : une alerte, la bonne. */
  async attente() {
    store.set('state', { ...store.get('state'), tracked: { 500: { at: Date.now(), partner: bob } } });
    lists.Outbound = [row(500, 'Open', HOUR)];
    await boot();
    lists.Outbound = []; lists.Inactive = [row(500, 'Countered', HOUR)]; status[500] = 'Countered';
    await waitFor(() => (store.get('alerts')?.wait || []).length > 0, 14000);
    check('« contré » vu seul : rien à l’écran, la contre-offre est attendue', !shown.length);
    lists.Inbound = [row(700)];
    const t0 = Date.now();
    await waitFor(() => shown.length > 0, 14000);
    check(`elle arrive : relue en quelques secondes (${((Date.now() - t0) / 1000).toFixed(1)} s)`, Date.now() - t0 < 6000);
    await sleep(9000);
    check('une seule alerte pour les deux', ids().join() === 'ronote:counter:700' && !store.get('alerts').wait.length);
  },
  /** La contre-offre ne vient pas (annulée aussitôt) : « contré » part quand même. */
  async seul() {
    store.set('state', { ...store.get('state'), tracked: { 500: { at: Date.now(), partner: bob } } });
    lists.Outbound = [row(500, 'Open', HOUR)];
    await boot();
    lists.Outbound = []; lists.Inactive = [row(500, 'Countered', HOUR)]; status[500] = 'Countered';
    await waitFor(() => shown.length > 0, 30000);
    check('contre-offre jamais venue : « ton trade a été contré »', ids().join() === 'ronote:outbound_countered:500');
  },
  /** Un bundle : la v1 refuse, la v2 est freinée. Ni l'alerte ni les autres listes n'attendent. */
  async freine() {
    await boot();
    const t429 = Date.now();
    slow = (url) => (url.includes('/v1/') ? new Response('{}', { status: 403 })
      : Date.now() - t429 < 16000 ? new Response('{}', { status: 429, headers: { 'retry-after': '12' } }) : null);
    lists.Inbound = [row(700)];
    const t0 = Date.now();
    await waitFor(() => shown.length > 0, 14000);
    check(`détail refusé : l’alerte part quand même (${((Date.now() - t0) / 1000).toFixed(1)} s)`, ids().join() === 'ronote:inbound:700' && Date.now() - t0 < 13000);
    check('aucune pause de la surveillance', !(store.get('state').backoffUntil > Date.now()));
    lists.Completed = [row(800, 'Completed', 2 * HOUR)];
    check('un trade conclu pendant ce temps est annoncé aussi', await waitFor(() => ids().includes('ronote:completed:800'), 14000));
    check('le détail enfin lu complète l’alerte, sans la remontrer', await waitFor(() => updated.some(n => n.id === 'ronote:inbound:700' && /I12/.test(n.message)), 30000)
      && ids().filter(id => id.endsWith(':700')).length === 1);
    await sleep(100);
    const line = (store.get('history') || []).filter(h => h.tradeId === 700);
    check('une seule ligne au journal, avec les chiffres', line.length === 1 && line[0].get === 1500);
  },
  /** Accepté depuis RoNote : « trade complété » arrive, et l'alerte du trade reçu s'en va. */
  async accepte() {
    await boot();
    lists.Inbound = [row(700)];
    await waitFor(() => shown.length > 0, 14000);
    const t0 = Date.now();
    const res = await send({ type: 'ronote:accept', tradeId: 700, partner: 'bob', partnerId: 9 });
    lists.Inbound = []; lists.Completed = [row(700, 'Completed')]; status[700] = 'Completed';
    await waitFor(() => ids().includes('ronote:completed:700'), 14000);
    check(`accepté depuis RoNote : « trade complété » en ${((Date.now() - t0) / 1000).toFixed(1)} s`, res?.ok && ids().includes('ronote:completed:700') && Date.now() - t0 < 6000);
    await sleep(200);
    check('« nouveau trade reçu » quitte l’écran', cleared.includes('ronote:inbound:700'));
    check('une seule ligne au journal pour ce trade conclu', (store.get('history') || []).filter(h => h.tradeId === 700 && h.kind !== 'inbound').length === 1);
  },
  /** Le navigateur a endormi le worker entre la découverte et l'affichage. */
  async coupe() {
    store.set('alerts', { wait: [{ id: 'ronote:completed:700', uid: 1, kind: 'completed', at: Date.now() - 60e3, pid: 9, t: row(700, 'Completed') },
      { id: 'ronote:inbound:1', uid: 2, kind: 'inbound', at: Date.now(), pid: 9, t: row(1) }], done: {} });
    await boot();
    await waitFor(() => shown.length > 0, 5000);
    check('l’alerte en attente est montrée au réveil', ids().includes('ronote:completed:700'));
    check('celle d’un autre compte est jetée', !ids().includes('ronote:inbound:1') && !store.get('alerts').wait.length);
    lists.Completed = [row(700, 'Completed')];
    await sleep(3100);
    await send({ type: 'ronote:refresh' });
    check('et ne se remontre jamais', ids().length === 1);
  },
  /** « Seulement les trades gagnants » : sans les chiffres, on attend un peu avant de décider. */
  async filtre() {
    store.set('settings', { ...store.get('settings'), onlyWins: true, minGainPercent: 80 });
    await boot();
    const t0 = Date.now();
    slow = (url) => (url.includes('/v1/') ? new Response('{}', { status: 403 })
      : Date.now() - t0 < 13000 ? new Response('{}', { status: 503 }) : null);
    lists.Inbound = [row(700)];
    await waitFor(() => (store.get('history') || []).length > 0, 30000);
    check('le détail en retard laisse le filtre décider : pas d’alerte', !shown.length && store.get('history')[0]?.notified === false);
  },
  /** Deux PC synchronisés : montrée là-bas, elle s'affiche ici aussi ; lue là-bas, non. */
  async appareils() {
    const sync = new Map([['notif:autre', { 'ronote:inbound:700': { at: Date.now() }, 'ronote:inbound:701': { at: Date.now(), done: 1 } }]]);
    chrome.storage.sync = { get: async (k) => (k == null ? Object.fromEntries(sync) : Object.fromEntries([].concat(k).filter(x => sync.has(x)).map(x => [x, clone(sync.get(x))]))),
      set: async (o) => { for (const [k, v] of Object.entries(o)) sync.set(k, clone(v)); }, remove: async (k) => { for (const x of [].concat(k)) sync.delete(x); } };
    store.set('settings', { ...store.get('settings'), syncDevices: true });
    lists.Inbound = [];
    await boot();
    lists.Inbound = [row(701), row(700)];
    await waitFor(() => shown.length > 0, 14000);
    await sleep(300);
    check('montrée ailleurs : affichée ici ; fermée ailleurs : rien', ids().join() === 'ronote:inbound:700');
  }
};
console.log(`\nAlertes : ${CASE}`);
preset();
await CASES[CASE]();
console.log(`\n${passed} réussis, ${failed} échoués.`);
process.exit(failed ? 1 : 0);
