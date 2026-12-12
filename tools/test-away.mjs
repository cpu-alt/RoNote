// Rallumage après une absence (12 déc.) : un récap au lieu d'une rafale de notifications. Le vrai service worker
// dans un faux navigateur, un processus par cas (un worker resté en vie fausserait le suivant).
// Usage : node tools/test-away.mjs absent | present
const store = new Map();
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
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
}

console.log(`\n${passed} réussis, ${failed} échoués.`);
process.exit(failed ? 1 : 0);
