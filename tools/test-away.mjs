// Rallumage après une absence (12 déc.) : un récap au lieu d'une rafale de notifications. Le vrai service worker
// dans un faux navigateur, un processus par cas (un worker resté en vie fausserait le suivant).
// Usage : node tools/test-away.mjs absent | present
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
  store.set('settings', { enabled: true, useRolimons: false, trackPortfolio: false, desktopNotifications: false, sound: false });
  store.set('state', { userId: 1, userName: 'me', meCheckedAt: Date.now(), ...state });
  store.set('streams', seeded());
  calls = [];
}
const SW = new URL('../src/background/service-worker.js', import.meta.url).href;

const CASE = process.argv[2] || 'absent';
if (CASE === 'cache') {
  // Le cache des trades, une clé par trade (12 déc.) : reprise de l'ancienne clé unique, oubli, changement de compte.
  console.log('\nLe cache des trades, une clé par trade');
  preset();
  const rec = (id, ago = 0) => ({ at: Date.now() - ago, sig: 'x', detail: { id }, card: { tradeId: id } });
  store.set('details', { 1: rec(1), 2: rec(2, 1000), 3: rec(3, 8 * 864e5) });
  const cards = await import('../src/background/cards.js');
  await cards.loadDetailCache();
  await cards.saveDetailCache();
  check('l\'ancienne clé est reprise fiche par fiche, puis effacée',
    store.has('dc:1') && store.has('dc:2') && !store.has('details') && JSON.stringify(store.get('detailIds')) === '[1,2]');
  check('une fiche de plus de 7 jours n\'est pas reprise', !store.has('dc:3') && !cards.cachedDetail(3));
  const written = [];
  const set = chrome.storage.local.set;
  chrome.storage.local.set = async (obj) => { written.push(...Object.keys(obj)); return set(obj); };
  await cards.saveDetailCache();
  check('rien de changé : rien d\'écrit', !written.length);
  await cards.forgetCard(1);
  check('un trade oublié perd sa clé, l\'index suit, l\'autre fiche n\'est pas réécrite',
    !store.has('dc:1') && JSON.stringify(store.get('detailIds')) === '[2]' && !written.includes('dc:2'));
  chrome.storage.local.set = set;
  await cards.resetCards();
  check('changement de compte : plus aucune fiche ni index', ![...store.keys()].some(k => k.startsWith('dc:') || k === 'detailIds'));
  console.log(`\n${passed} réussis, ${failed} échoués.`);
  process.exit(failed ? 1 : 0);
}

if (CASE === 'pulse') {
  // Un passage sans nouveauté n'écrit que le pouls (~60 octets), plus l'état complet (~35 Ko).
  console.log('\nLe pouls à part');
  preset({ lastOkAt: 1, lastPollAt: 1, inboundCount: 2, snapshot: { inbound: [], completed: [], outbound: [], at: 1 } });
  const { getState, setState } = await import('../src/common/state.js');
  const written = [];
  const set = chrome.storage.local.set;
  chrome.storage.local.set = async (obj) => { written.push(Object.keys(obj).sort().join('+')); return set(obj); };
  const st = await getState();
  st.lastPollAt = st.lastOkAt = 5; st.snapshot = { ...st.snapshot, at: 5 };
  await setState(st);
  check('passage sans nouveauté : seul le pouls est écrit', written.join() === 'pulse' && store.get('state').lastOkAt === 1);
  const back = await getState();
  check('relu : les heures du pouls sont là', back.lastOkAt === 5 && back.lastPollAt === 5 && back.inboundCount === 2);
  back.inboundCount = 3; back.lastOkAt = 6;
  await setState(back);
  check('un vrai changement écrit l\'état complet, avec le pouls', written.at(-1) === 'pulse+state' && store.get('state').inboundCount === 3);
  console.log(`\n${passed} réussis, ${failed} échoués.`);
  process.exit(failed ? 1 : 0);
}

console.log(`\nRallumage : ${CASE}`);
{
  preset({ lastOkAt: CASE === 'absent' ? Date.now() - 3 * 3600e3 : Date.now() - 20e3, lastPollAt: 0 });
  store.set('settings', { ...store.get('settings'), desktopNotifications: true });
  const shown = [];
  chrome.notifications.create = async (id) => { shown.push(id); return id; };
  const now = new Date().toISOString();
  const theirs = [301, 302, 303, 304].map(id => ({ id, status: 'Open', created: now, user: { id: 50 + id, name: 'p' + id } }));
  const detail = (id) => ({ id, status: 'Open', created: now, user: { id: 50 + id, name: 'p' + id }, offers: [
    { user: { id: 1, name: 'me' }, robux: 0, userAssets: [{ id: 9000 + id, assetId: 1000, name: 'Mine', recentAveragePrice: 1000 }] },
    { user: { id: 50 + id, name: 'p' + id }, robux: 0, userAssets: [{ id: 8000 + id, assetId: 2000, name: 'Theirs', recentAveragePrice: id === 302 ? 5000 : 1100 }] }] });
  route = async (url, json) => {
    if (/\/trades\/Inbound\?/.test(url)) return json({ data: theirs });
    const m = /\/trades\/(30[1-4])$/.exec(url);
    return m ? json(detail(Number(m[1]))) : null;
  };
  await import(SW);
  await waitFor(() => shown.length >= (CASE === 'absent' ? 2 : 4), 20000);
  await sleep(300);
  const away = shown.filter(id => id.startsWith('ronote:away:')).length;
  const each = shown.filter(id => id.startsWith('ronote:inbound:'));
  check('les 4 trades sont au journal, notifiés', (store.get('history') || []).filter(h => h.kind === 'inbound' && h.notified).length === 4);
  if (CASE === 'absent') check('absent 3 h : une notification récap, plus le meilleur trade (+400 %) à part, rien d\'autre',
    away === 1 && each.length === 1 && each[0] === 'ronote:inbound:302');
  else check('présent : les 4 trades notifiés un par un, pas de récap', away === 0 && each.length === 4);
  // Puis un passage sans nouveauté : rien que le pouls.
  const written = [];
  const set = chrome.storage.local.set;
  chrome.storage.local.set = async (obj) => { written.push(...Object.keys(obj)); return set(obj); };
  await sleep(3100);   // deux passages à moins de 3 s l'un de l'autre sont fusionnés
  await new Promise(res => listeners.message.at(-1)({ type: 'ronote:refresh' }, {}, res));
  check('passage suivant, sans nouveauté : le pouls est écrit, pas l\'état complet',
    written.includes('pulse') && !written.includes('state'), written.join(','));
  chrome.storage.local.set = set;
}

console.log(`\n${passed} réussis, ${failed} échoués.`);
process.exit(failed ? 1 : 0);
