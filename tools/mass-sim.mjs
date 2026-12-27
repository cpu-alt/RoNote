// Banc de simulation du Mass send : le VRAI moteur (background/mass.js, mode test) sur de VRAIES données publiques
// (mon inventaire, les values Rolimon's, de vrais joueurs tirés des trade ads Rolimon's), dans des dizaines de
// scénarios (chaque modèle, chaque source, chaque stratégie, des réglages extrêmes) et avec des pannes injectées
// (429, inventaire privé, item parti ou en hold au dernier moment, values périmées, bots indisponibles…).
// Chaque trade simulé est recontrôlé par un vérificateur INDÉPENDANT des garde-fous du moteur, puis posté sur le
// webhook Discord de test, avec un bilan par scénario et un bilan final.
//
// AUCUN TRADE NE PART : `deps.send` et `deps.decline` arrêtent tout s'ils sont appelés, le `fetch` du processus
// refuse toute écriture (sauf le webhook Discord) et tout accès à trades.roblox.com, et aucun cookie n'est chargé.
//
// Usage : npm run mass-sim [-- joueurs=40] [-- seul=motif] [-- sans-discord]
// Réglages : `.strat-test.env` (ignoré par git) : RONOTE_TEST_USER, RONOTE_TEST_WEBHOOK.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';

/* ------------------------------ réglages ------------------------------ */
try {
  for (const l of readFileSync(new URL('../.strat-test.env', import.meta.url), 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*(RONOTE_TEST_\w+)\s*=\s*(.+?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch { /* l'environnement seul */ }
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const ME = Number(process.env.RONOTE_TEST_USER);
const HOOK = process.argv.includes('sans-discord') ? '' : (process.env.RONOTE_TEST_WEBHOOK || '');
const PLAYERS = Number(arg('joueurs', 40));
const ONLY = arg('seul', '');
const SERIE = arg('serie', '1');
if (!ME) { console.error('RONOTE_TEST_USER manquant.'); process.exit(1); }
if (Object.keys(process.env).some(k => /ROBLOSECURITY|COOKIE/i.test(k))) { console.error('Un cookie Roblox est dans l’environnement : refusé.'); process.exit(1); }

/* ----------------------- verrous : rien ne part ----------------------- */
const realFetch = globalThis.fetch;
const VIOL = [];                     // toute tentative d'écriture : un échec du banc entier
let hookPosts = 0;
const HOOK_RE = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url?.url || url), method = String(init.method || 'GET').toUpperCase();
  const headers = JSON.stringify(init.headers || {});
  if (/trades\.roblox\.com|economy\.roblox\.com|auth\.roblox\.com|twostepverification/i.test(u)) { VIOL.push(`accès refusé : ${method} ${u}`); throw new Error('BLOQUÉ (trades)'); }
  if (/roblosecurity|cookie/i.test(headers)) { VIOL.push(`cookie refusé : ${u}`); throw new Error('BLOQUÉ (cookie)'); }
  if (method !== 'GET' && method !== 'HEAD') {
    if (!HOOK_RE.test(u)) { VIOL.push(`écriture refusée : ${method} ${u}`); throw new Error('BLOQUÉ (écriture)'); }
    hookPosts++;
  }
  return realFetch(url, init);
};

/* ------------------------- navigateur simulé ------------------------- */
const store = new Map(), session = new Map();
const ALARMS = { when: null, made: 0 };
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
globalThis.chrome = {
  storage: {
    local: {
      async get(k) { if (k === null) return Object.fromEntries([...store].map(([a, b]) => [a, clone(b)])); const keys = [].concat(k); return Object.fromEntries(keys.filter(x => store.has(x)).map(x => [x, clone(store.get(x))])); },
      async set(obj) { for (const [k, v] of Object.entries(obj)) store.set(k, clone(v)); },
      async remove(k) { for (const x of [].concat(k)) store.delete(x); }
    },
    session: {
      async get(k) { if (k === null) return Object.fromEntries(session); const keys = [].concat(k); return Object.fromEntries(keys.filter(x => session.has(x)).map(x => [x, session.get(x)])); },
      async set(obj) { for (const [k, v] of Object.entries(obj)) session.set(k, v); },
      async remove(k) { for (const x of [].concat(k)) session.delete(x); }
    },
    onChanged: { addListener() {} }
  },
  alarms: { async clear() { ALARMS.when = null; }, async create(name, o) { ALARMS.when = o.when; ALARMS.made++; } },
  runtime: { getManifest: () => ({ version: 'sim' }) }
};

const M = await import('../src/common/mass.js');
let R = await import('../src/background/mass.js');
const { resolveItem } = await import('../src/common/analysis.js');
const { normalizeEntry } = await import('../src/common/roli.js');
const { parseItemCopies } = await import('../src/common/api.js');
const { simMessage, endMessage, simNums, postHook, sgn, sgnPct } = await import('../src/common/mass-sims.js');

/* ------------------------------ données ------------------------------ */
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const CACHE = new URL('../.mass-sim-cache/', import.meta.url);
if (!existsSync(CACHE)) mkdirSync(CACHE, { recursive: true });
const cached = async (name, maxAgeH, fn) => {
  const f = new URL(name, CACHE);
  try { const j = JSON.parse(readFileSync(f, 'utf8')); if (Date.now() - j.at < maxAgeH * 3600e3) return j.v; } catch { /* rien en cache */ }
  const v = await fn();
  writeFileSync(f, JSON.stringify({ at: Date.now(), v }));
  return v;
};
async function getText(url, tries = 4) {
  for (let k = 0; ; k++) {
    const r = await fetch(url, { headers: { Accept: 'application/json,text/html' } });
    if (r.ok) return r.text();
    if (r.status === 403 || r.status === 404) return null;
    if (k + 1 >= tries || (r.status !== 429 && r.status < 500)) throw new Error(`${r.status} ${url}`);
    await sleep(4000 * (k + 1));
  }
}
const getJson = async (url) => { const t = await getText(url); return t ? JSON.parse(t) : null; };

console.log('Values Rolimon’s…');
// Le même catalogue que l'extension (common/roli.js) : v3 (assets et bundles) fusionné avec v1, pont visage → bundle.
const { parseItems, mergeSources } = await import('../src/common/roli.js');
const roli3 = await cached('itemdetails-v3.json', 1, () => getJson('https://api.rolimons.com/items/v3/itemdetails'));
const roli = await cached('itemdetails.json', 1, () => getJson('https://api.rolimons.com/items/v1/itemdetails'));
const cat = { ready: true, ...mergeSources(parseItems(roli3), parseItems(roli)) };
if (!Object.keys(cat.assets).length) { console.error('Catalogue Rolimon’s vide.'); process.exit(1); }

/** Un inventaire public brut (collectibles v1) ; null s'il est privé. Gardé 6 h en cache disque. */
const rawInventory = (uid) => cached(`inv-${uid}.json`, 6, async () => {
  const out = [];
  let cursor = '';
  for (let page = 0; page < 10; page++) {
    const j = await getJson(`https://inventory.roblox.com/v1/users/${uid}/assets/collectibles?limit=100&sortOrder=Desc${cursor ? '&cursor=' + cursor : ''}`);
    if (!j) return null;
    for (const a of j.data || []) out.push({ id: String(a.userAssetId), assetId: a.assetId, name: a.name, recentAveragePrice: a.recentAveragePrice, serialNumber: a.serialNumber, onHold: a.isOnHold });
    cursor = j.nextPageCursor || '';
    if (!cursor) break;
    await sleep(700);
  }
  await sleep(700);
  return out;
});
const evaluate = (raw) => (raw || []).map(r => resolveItem(r, cat));

console.log('Mon inventaire…');
const MINE_RAW = await rawInventory(ME);
if (!MINE_RAW) { console.error('Ton inventaire est privé.'); process.exit(1); }
const MINE = evaluate(MINE_RAW);

console.log('Joueurs des trade ads Rolimon’s…');
const ads = (await cached('tradeads-v2.json', 1, () => getJson('https://api.rolimons.com/tradeads/v2/getrecentads')))?.trade_ads || [];   // la v1 tait les annonces à bundle sans visage
const PEOPLE = [];                // { id, name, ad }
for (const ad of ads) {
  const { created_at: at, player_id: uid, player_name: name } = ad;
  if (uid === ME || PEOPLE.some(p => p.id === uid)) continue;
  PEOPLE.push({ id: uid, name, at: at * 1000, ad });
  if (PEOPLE.length >= PLAYERS) break;
}
const THEIRS = new Map();         // uid → { private, items }
for (const [k, p] of PEOPLE.entries()) {
  process.stdout.write(`\r  inventaires ${k + 1}/${PEOPLE.length}`);
  const raw = await rawInventory(p.id).catch(() => null);
  THEIRS.set(p.id, raw ? { private: false, items: evaluate(raw) } : { private: true, items: [] });
}
console.log('');

/* Un item de MON inventaire, choisi pour un scénario. */
const tradable = MINE.filter(i => !i.onHold && i.value > 0);
const byValue = (list) => list.slice().sort((a, b) => b.value - a.value);
const valued = byValue(tradable.filter(i => !i.noValue));
const projs = byValue(tradable.filter(i => i.projected));
const rapOnly = byValue(tradable.filter(i => i.noValue));
const ref = (i) => ({ uaid: String(i.uaid), name: i.name, value: i.value, rap: i.rap, projected: !!i.projected });
const mid = valued[Math.floor(valued.length / 2)] || valued[0];

/* Les sources « Neuronal » (premium) reconstruites depuis les trade ads : même format que l'extension reçoit. */
const grades = ['S', 'A', 'B', 'C'];
const hash = (n) => { let x = Number(n) % 2147483647; x = (x * 48271) % 2147483647; return x; };
const DEALS = {
  deals: PEOPLE.map(p => {
    const offer = p.ad.offer || {}, request = p.ad.request || {};   // v2 : chaque item est { item_id, item_type }
    const get = (offer.items || []).map(i => ({ id: i.item_id }));
    return { user: { id: p.id, name: p.name }, at: p.at, grade: grades[hash(p.id) % 4],
      get, give: (request.items || []).map(i => ({ id: i.item_id })), get_value: get.reduce((s, i) => s + (cat.assets[i.id]?.value || 0), 0) };
  }),
  robux: PEOPLE.slice(0, 5).map(p => ({ user: { id: p.id, name: p.name }, at: p.at, value: 5000, get: [] }))
};
const tiers = M.TIERS;
const PROFILES = PEOPLE.map(p => ({ id: p.id, name: p.name, at: p.at, tier: tiers[hash(p.id) % tiers.length],
  value: (THEIRS.get(p.id)?.items || []).reduce((s, i) => s + (i.value || 0), 0), storage: hash(p.id * 7) % 9 === 0 }));
const PARTNERS = PEOPLE.slice(0, 20).map((p, k) => ({ id: p.id, name: p.name,
  trades: Array.from({ length: 1 + (k % 3) }, (_, j) => ({ at: Date.now() - (k * 2 + j) * 86400e3, dir: j % 2 ? 'in' : 'out', done: k % 4 === 0 })) }));

/* Un item de leurs inventaires possédé par plusieurs : la source « owners » et « l'item qu'il possède ». */
const ownersOf = new Map();
for (const p of PEOPLE) for (const i of THEIRS.get(p.id)?.items || []) {
  if (!i.assetId || i.onHold || !(i.value > 0) || i.noValue) continue;
  if (!ownersOf.has(i.assetId)) ownersOf.set(i.assetId, { name: i.name, users: [] });
  const o = ownersOf.get(i.assetId);
  if (!o.users.some(u => u.id === p.id)) o.users.push({ id: p.id, name: p.name });
}
const shared = [...ownersOf].filter(([, o]) => o.users.length >= 2).sort((a, b) => b[1].users.length - a[1].users.length);
const SHARED_ITEM = shared[0] ? { id: shared[0][0], name: shared[0][1].name } : null;

/* ------------------------------ dépendances ------------------------------ */
const RUN = { calls: {}, freshMine: null, faults: {}, injected: {} };
const count = (k) => { RUN.calls[k] = (RUN.calls[k] || 0) + 1; };
let now = Date.now();
const clock = () => now;
let lastPost = 0;
const discord = async (body) => {
  if (!HOOK) return true;
  const wait = 1100 - (Date.now() - lastPost);
  if (wait > 0) await sleep(wait);
  lastPost = Date.now();
  for (let k = 0; k < 3; k++) {
    try { if (await postHook(HOOK, body)) return true; } catch { /* réessaie */ }
    await sleep(2500 * (k + 1));
  }
  return false;
};

function makeDeps(sc) {
  const f = sc.faults || {};
  return {
    me: async () => (f.notLogged ? 0 : ME),
    myItems: async (fresh = false) => {
      count(fresh ? 'myFresh' : 'my');
      if (f.myFail && !fresh) throw Object.assign(new Error('inventaire illisible'), { status: 500 });
      let items = evaluate(MINE_RAW);
      if (fresh && f.freshHold) {        // au dernier moment, mes plus gros items passent en hold
        const top = byValue(items.filter(i => !i.onHold)).slice(0, f.freshHold).map(i => i.uaid);
        items = items.map(i => (top.includes(i.uaid) ? { ...i, onHold: true } : i));
        RUN.injected.hold = top;
      }
      if (fresh && f.freshGone) {        // au dernier moment, mes plus gros items ont disparu (vendus à la main)
        const top = byValue(items.filter(i => !i.onHold)).slice(0, f.freshGone).map(i => i.uaid);
        items = items.filter(i => !top.includes(i.uaid));
        RUN.injected.gone = top;
      }
      if (fresh) RUN.freshMine = items;
      return items;
    },
    theirItems: async (uid, fresh = false) => {
      count('theirs');
      if (f.their429 && !RUN.injected.t429) { RUN.injected.t429 = uid; throw Object.assign(new Error('429 Too Many Requests'), { status: 429 }); }
      if (f.theirError && (hash(uid) % 3 === 0)) throw Object.assign(new Error('500 inventaire'), { status: 500 });
      if (f.privateAll) return { private: true, items: [] };
      if (!THEIRS.has(uid)) {          // un joueur hors des trade ads (registre Rolimon's) : son inventaire public, lu à la demande
        const raw = await rawInventory(uid).catch(() => null);
        THEIRS.set(uid, raw ? { private: false, items: evaluate(raw) } : { private: true, items: [] });
      }
      return clone(THEIRS.get(uid));
    },
    values: async () => (f.stale ? { ready: true, stale: true, ts: now - 3 * 3600e3 } : { ready: true, stale: false, ts: now }),
    worth: async (refs, mine = false) => {
      let total = 0;
      for (const r of refs || []) { const i = resolveItem({ assetId: r.a, bundleId: r.b }, cat); if ((i.noValue && !mine) || !(i.value > 0)) return null; total += i.value; }
      return total;
    },
    decline: async () => { VIOL.push('decline appelé'); throw new Error('BLOQUÉ (decline)'); },
    pendingWith: async () => (f.pending || []),
    canTrade: async (uid) => { count('canTrade'); return (f.cannot || []).includes(uid) ? { canTrade: false, status: 'ReceiverCannotTrade' } : { canTrade: true, status: 'CanTrade' }; },
    owners: async (itemId, cursor) => {
      count('owners');
      const users = ownersOf.get(Number(itemId))?.users || [];
      const page = cursor ? users.slice(2) : users.slice(0, 2);   // deux pages, pour suivre le curseur
      return { owners: page, next: cursor ? '' : (users.length > 2 ? 'p2' : '') };
    },
    copies: async (itemId) => {
      count('copies');
      if (f.copiesFail) throw new Error('Rolimon’s ne répond pas');
      const html = await cached(`item-${itemId}.html.json`, 6, () => getText(`https://www.rolimons.com/item/${itemId}`));
      return parseItemCopies(html || '');
    },
    profiles: async () => { count('profiles'); return clone(PROFILES); },
    deals: async () => { count('deals'); if (f.dealsFail) throw new Error('Trade ads : Neuronal ne répond pas'); return clone(DEALS); },
    partners: async () => clone(PARTNERS),
    bots: async () => { if (f.botsFail) throw new Error('bots indisponibles'); return f.bots || []; },
    send: async () => { VIOL.push(`send appelé (scénario « ${sc.name} »)`); throw new Error('BLOQUÉ (send)'); },
    simHook: async (e, job) => { count('simHook'); if (!sc.quiet) await discord(simMessage(e, `${sc.name}`)); },
    simEnd: async (job) => { count('simEnd'); if (!sc.quiet) await discord(endMessage(job)); }
  };
}

/* ------------------------------ scénarios ------------------------------ */
const B = (type, over) => [type, over || {}];
const flowOf = (name, spec) => M.ensureGraph({ id: 'sim-' + name.replace(/\W+/g, '-').slice(0, 30), name,
  blocks: spec.map(([type, over]) => ({ ...M.newBlock(type), ...clone(over) })) });
const tpl = (key, mutate) => { const f = M.fromTemplate(key); mutate?.(f.blocks, (t) => M.findBlock(f, t)); return f; };
const users = (n, from = 0) => PEOPLE.slice(from, from + n).map(p => ({ id: p.id, name: p.name }));
const pace = (max = 6, extra = {}) => B('pace', { delay: 30, maxTrades: max, skipDays: 7, ...extra });
const poolOf = (list) => list.map(ref);
const pf = (on, aim = 'smart', amt = 0) => projs.slice(0, 6).map(i => ({ ...ref(i), aim, on, amt }));

const S = [];
const add = (name, flow, expect = {}, extra = {}) => S.push({ name, flow, expect, ...extra });

// 1. Les modèles tels qu'un joueur les lance (sources premium remplacées par les mêmes listes que Neuronal renvoie).
add('Modèle · Derniers owners d’un item (Rolimon’s)', SHARED_ITEM && tpl('owners', (bl, g) => { g('rolimons').items = [SHARED_ITEM]; g('rolimons').days = 30; g('rolimons').max = 15; g('give').items = poolOf(valued.slice(0, 8)); g('pace').maxTrades = 5; }));
add('Modèle · Projected flip (Smart value)', projs.length && tpl('pflip', (bl, g) => { g('give').items = pf('value'); g('pace').maxTrades = 6; }));
add('Modèle · Projected flip (Smart RAP)', projs.length && tpl('pflip', (bl, g) => { g('give').items = pf('rap'); g('pace').maxTrades = 5; }));
add('Modèle · Projected flip (Smart value + RAP)', projs.length && tpl('pflip', (bl, g) => { g('give').items = pf('both'); g('pace').maxTrades = 5; }));
add('Modèle · Projected flip (perte 2 000 acceptée)', projs.length && tpl('pflip', (bl, g) => { g('give').items = pf('value', 'loss', 2000); g('pace').maxTrades = 5; }));
add('Modèle · Projected flip (égal, au RAP)', projs.length && tpl('pflip', (bl, g) => { g('give').items = pf('rap', 'equal'); g('pace').maxTrades = 5; }));
add('Modèle · Projected flip (overpay 1 000)', projs.length && tpl('pflip', (bl, g) => { g('give').items = pf('value', 'gain', 1000); g('pace').maxTrades = 5; }));
add('Modèle · Projected flip habillé', projs.length && tpl('pflipDress', (bl, g) => { g('give').items = pf('value'); g('pace').maxTrades = 5; }));
add('Modèle · Free upgrade', tpl('freeup', (bl, g) => { g('pace').maxTrades = 5; }));
add('Modèle · Projected mass', projs.length && tpl('projected', (bl, g) => { g('give').items = poolOf(projs.slice(0, 8)); g('pace').maxTrades = 5; }));
add('Modèle · Flip (perte 2 000 à 10 000)', tpl('flip', (bl, g) => { g('give').items = [ref(valued[0])]; g('pace').maxTrades = 4; }));

// 1 bis. Les mêmes modèles, source élargie à tous les joueurs (le filtre 50k+ / paliers en laisse peu passer).
const wide = (g) => { const d = g('discovery'); if (d) { d.tiers = []; d.min = 0; d.noStorage = false; } };
add('Modèle large · Projected flip (Smart value)', projs.length && tpl('pflip', (bl, g) => { wide(g); g('give').items = pf('value'); g('pace').maxTrades = 6; }));
add('Modèle large · Projected flip (Smart RAP)', projs.length && tpl('pflip', (bl, g) => { wide(g); g('give').items = pf('rap'); g('pace').maxTrades = 6; }));
add('Modèle large · Projected flip habillé', projs.length && tpl('pflipDress', (bl, g) => { wide(g); g('give').items = pf('both'); g('pace').maxTrades = 6; }));
add('Modèle large · Free upgrade', tpl('freeup', (bl, g) => { wide(g); g('pace').maxTrades = 6; }));
add('Modèle large · Projected mass', projs.length && tpl('projected', (bl, g) => { wide(g); g('give').items = poolOf(projs.slice(0, 8)); g('pace').maxTrades = 6; }));
add('Modèle large · Flip (perte 2 000 à 10 000)', tpl('flip', (bl, g) => { wide(g); g('give').items = [ref(valued[Math.min(3, valued.length - 1)])]; g('pace').maxTrades = 6; }));

// 2. Standard : chaque mode de don, chaque base, chaque fourchette.
const std = (name, give, strategy, request, margin, more = [], expect) => add(name, flowOf(name, [
  B('list', { users: users(PLAYERS) }), B('account'), B('give', give), ...(strategy ? [B('strategy', strategy)] : []),
  B('request', request), B('margin', margin), pace(5), ...more]), expect);
std('Standard · réserve de 8, gain 5–30 % en value', { mode: 'pool', items: poolOf(valued.slice(0, 8)), max: 2 }, null, { mode: 'best', max: 2 }, { min: 5, max: 30 });
std('Standard · lot fixe (1 item moyen), 0–15 %', { mode: 'fixed', items: [ref(mid)] }, null, { mode: 'best', max: 3 }, { min: 0, max: 15 });
std('Standard · tout mon inventaire (groupe Avec value)', { mode: 'all', group: 'value', max: 3 }, null, { mode: 'best', max: 2 }, { min: 3, max: 25 });
std('Standard · tout mon inventaire (groupe Bonne demande)', { mode: 'all', group: 'demand', max: 2 }, null, { mode: 'best', max: 2 }, { min: 0, max: 20 });
std('Standard · base RAP, −5 à +20 %', { mode: 'pool', items: poolOf(valued.slice(0, 10)), max: 3 }, { kind: 'standard', basis: 'rap' }, { mode: 'best', max: 2 }, { min: -5, max: 20 });
std('Standard · base value + RAP', { mode: 'pool', items: poolOf(valued.slice(0, 10)), max: 2 }, { kind: 'standard', basis: 'both' }, { mode: 'best', max: 2 }, { min: 0, max: 25 });
std('Standard · marge en R$ (+500 à +5 000)', { mode: 'pool', items: poolOf(valued.slice(0, 8)), max: 2 }, null, { mode: 'best', max: 2 }, { unit: 'abs', min: 500, max: 5000 });
std('Upgrade · 2 à 4 des miens contre 1', { mode: 'pool', items: poolOf(valued.slice(0, 12)), max: 4 }, { kind: 'upgrade', basis: 'value' }, { mode: 'best', max: 1 }, { min: 0, max: 20 });
std('Downgrade · 1 des miens contre 2 à 4', { mode: 'pool', items: poolOf(valued.slice(0, 4)), max: 1 }, { kind: 'downgrade', basis: 'value' }, { mode: 'best', max: 4 }, { min: 0, max: 25 });
std('Filtres stricts · demande Bonne, ni projected ni rare ni en baisse, 1k–50k', { mode: 'pool', items: poolOf(valued.slice(0, 10)), max: 2 }, null,
  { mode: 'best', max: 2, demand: 3, vmin: 1000, vmax: 50000, noProjected: true, noRare: true, noFalling: true }, { min: 0, max: 30 });
std('Extrême · gain énorme demandé (+200 à +300 %)', { mode: 'pool', items: poolOf(valued.slice(0, 6)), max: 2 }, null, { mode: 'best', max: 2 }, { min: 200, max: 300 });
std('Extrême · perte de 60 à 85 %', { mode: 'pool', items: poolOf(valued.slice(0, 6)), max: 2 }, null, { mode: 'best', max: 2 }, { min: -85, max: -60 });
add('Refus · perte de 95 % demandée (plafond −90 %)', flowOf('Refus perte', [B('list', { users: users(3) }), B('account'), B('give', { mode: 'pool', items: poolOf(valued.slice(0, 6)), max: 2 }),
  B('request', { mode: 'best', max: 2 }), B('margin', { min: -95, max: -60 }), pace(3)]), { startError: 'invalid' }, { quiet: true });

// 3. Chaque source.
const src = (name, source, more = [], expect, extra) => add(name, source && flowOf(name, [source, ...more, B('account'),
  B('give', { mode: 'pool', items: poolOf(valued.slice(0, 10)), max: 2 }), B('request', { mode: 'best', max: 2 }), B('margin', { min: 0, max: 25 }), pace(4)]), expect, extra);
src('Source · Trade ads (toutes les notes)', B('deals', { since: 0, max: 30 }));
src('Source · Trade ads (notes S et A, Robux compris)', B('deals', { since: 30, grades: ['S', 'A'], robux: true, max: 30 }));
src('Source · Trade ads, « l’item qu’il possède »', B('deals', { max: 30 }), [], {}, { requestOwned: true });
src('Source · Profile discovery (paliers actifs, 50k+, sans stockage)', B('discovery', { kind: 'both', tiers: ['regular', 'active', 'experienced', 'veteran'], min: 50e3, noStorage: true, max: 40 }));
src('Source · Partenaires récents', B('partners', { days: 30, kinds: ['done', 'in', 'out'], minTrades: 1, sort: 'often', max: 20 }));
src('Source · Propriétaires d’un item (deux pages)', SHARED_ITEM && B('owners', { items: [SHARED_ITEM] }), [], {}, { requestOwned: true });
src('Source · plusieurs sources + Ne pas contacter', B('list', { users: users(15) }), [B('deals', { max: 20 }), B('deny', { users: users(5), bots: true })], { denied: users(5).map(u => u.id) }, { bots: users(3, 5).map(u => u.id) });

// 4. Pannes et cas limites : le moteur doit s'arrêter, sauter ou reprendre comme prévu, sans jamais envoyer.
const base = (name, faults, expect, more = {}) => add(name, flowOf(name, [B('list', { users: [{ id: ME, name: 'moi' }, ...users(20)] }), B('account'),
  B('give', { mode: 'pool', items: poolOf(valued.slice(0, 10)), max: 2 }), B('request', { mode: 'best', max: 2 }), B('margin', { min: 0, max: 25 }), pace(more.max || 4, more.pace)]), expect, { faults, ...more });
base('Panne · Roblox freine (429) sur un inventaire', { their429: true }, { reasons: [], paused429: true });
base('Panne · inventaires privés partout', { privateAll: true }, { sims: 0, skip: 'private' });
base('Panne · erreurs de lecture d’inventaire', { theirError: true }, { skip: 'error' });
base('Panne · mes gros items en hold au dernier moment', { freshHold: 6 }, { heldNeverGiven: true });
base('Panne · mes gros items vendus au dernier moment', { freshGone: 6 }, { goneNeverGiven: true });
base('Panne · values Rolimon’s périmées (3 h)', { stale: true }, { status: 'paused', reason: 'values', sims: 0 });
base('Panne · pas connecté à Roblox', { notLogged: true }, { status: 'paused', reason: 'not-logged', sims: 0 });
base('Cas · joueurs qui refusent les trades + trade en attente', { cannot: users(4).map(u => u.id), pending: users(3, 4).map(u => u.id) }, { skip: 'cannot-trade', alsoSkip: 'pending' });
base('Cas · joueurs déjà contactés il y a 2 jours', {}, { skip: 'recent' }, { sentBefore: users(6).map(u => u.id) });
base('Cas · moi dans la liste', {}, { skip: 'self' });
add('Panne · source cassée (Rolimon’s muet) puis liste', flowOf('Panne · source cassée', [B('rolimons', { items: SHARED_ITEM ? [SHARED_ITEM] : [{ id: 1, name: 'x' }], days: 30 }), B('list', { users: users(10) }),
  B('account'), B('give', { mode: 'pool', items: poolOf(valued.slice(0, 8)), max: 2 }), B('request', { mode: 'best', max: 2 }), B('margin', { min: 0, max: 25 }), pace(3)]), { logError: true }, { faults: { copiesFail: true } });
add('Panne · bots Neuronal indisponibles', flowOf('Panne · bots', [B('list', { users: users(10) }), B('deny', { users: [], bots: true }), B('account'),
  B('give', { mode: 'pool', items: poolOf(valued.slice(0, 8)), max: 2 }), B('request', { mode: 'best', max: 2 }), B('margin', { min: 0, max: 25 }), pace(3)]), { info: true }, { faults: { botsFail: true } });
add('Refus · scénario incomplet (rien à donner)', flowOf('Refus', [B('list', { users: users(3) }), B('account'), B('give', { mode: 'pool', items: [] }), B('request'), B('margin'), pace(3)]), { startError: 'invalid' }, { quiet: true });

// 5. Contrôles : aperçu (rien ne part, rien ne se poste), puis pause / reprise / arrêt.
add('Aperçu · 5 offres, rien de posté', flowOf('Aperçu', [B('list', { users: users(PLAYERS) }), B('account'), B('give', { mode: 'pool', items: poolOf(valued.slice(0, 10)), max: 2 }),
  B('request', { mode: 'best', max: 2 }), B('margin', { min: 0, max: 25 }), pace(5)]), {}, { preview: true, quiet: true });
add('Contrôles · pause, reprise puis arrêt', flowOf('Contrôles', [B('list', { users: users(PLAYERS) }), B('account'), B('give', { mode: 'pool', items: poolOf(valued.slice(0, 10)), max: 2 }),
  B('request', { mode: 'best', max: 2 }), B('margin', { min: 0, max: 25 }), pace(50)]), { status: 'stopped' }, { controls: true });

/* ------------------------------ le vérificateur ------------------------------ */
const num = (v) => Number(v) || 0;
const rapOf = (i) => num(i.rap) || num(i.value);
const worth = (i, basis) => (basis === 'rap' ? rapOf(i) : num(i.value));
const keysOf = (i) => [i.assetId && 'a' + i.assetId, i.legacyAssetId && 'a' + i.legacyAssetId, i.bundleId && 'b' + i.bundleId].filter(Boolean);

/** Recontrôle d'un trade simulé, sans passer par planOffer ni guardPlan : seulement les règles écrites dans les blocs. */
function audit(e, cfg0, ctx) {
  const bad = [];
  const fresh = ctx.freshMine || [];
  const their = THEIRS.get(e.uid)?.items || [];
  const find = (list, u) => list.find(x => String(x.uaid) === String(u));
  const give = e.items.give.map(x => ({ x, it: find(fresh, x.u) })), get = e.items.get.map(x => ({ x, it: find(their, x.u) }));
  if (e.items.give.some(x => !x.u) || e.items.get.some(x => !x.u)) bad.push('item sans identifiant dans le journal');
  if (!give.length || !get.length || give.length > 4 || get.length > 4) bad.push(`taille ${give.length} contre ${get.length}`);
  if (new Set(e.items.give.map(x => x.u)).size !== give.length || new Set(e.items.get.map(x => x.u)).size !== get.length) bad.push('le même exemplaire deux fois');
  for (const { x, it } of give) {
    if (!it) bad.push(`je donne « ${x.n} » qui n'est pas dans mon inventaire relu`);
    else if (it.onHold) bad.push(`je donne « ${x.n} » en hold`);
    else if (!(it.value > 0)) bad.push(`je donne « ${x.n} » sans value`);
    if (ctx.injected?.hold?.includes(x.u)) bad.push(`je donne « ${x.n} », passé en hold au dernier moment`);
    if (ctx.injected?.gone?.includes(x.u)) bad.push(`je donne « ${x.n} », parti au dernier moment`);
  }
  for (const { x, it } of get) {
    if (!it) bad.push(`je demande « ${x.n} » qu'il n'a pas`);
    else if (it.onHold) bad.push(`je demande « ${x.n} » en hold`);
  }
  if (bad.length) return bad;
  const G = give.map(g => g.it), T = get.map(g => g.it);
  // Les chiffres montrés sur Discord sont ceux des items.
  for (const [side, list] of [[e.items.give, G], [e.items.get, T]]) side.forEach((x, k) => { if (x.v !== num(list[k].value)) bad.push(`value affichée fausse pour « ${x.n} »`); });
  // La config du trade : celle de son projected à prix s'il y en a un.
  const cfg = M.pricedOf(cfg0, G);
  const basis = cfg.basis, primary = basis === 'rap' ? 'rap' : 'value';
  const sum = (l, f) => l.reduce((s, i) => s + f(i), 0);
  const gv = sum(G, i => num(i.value)), tv = sum(T, i => num(i.value)), gr = sum(G, rapOf), tr = sum(T, rapOf);
  const P = (a, b) => (a > 0 ? ((b - a) / a) * 100 : Infinity);
  const gap = (a, b) => (cfg.margin.unit === 'abs' ? b - a : P(a, b));
  const gp = primary === 'rap' ? gr : gv, tp = primary === 'rap' ? tr : tv;
  const m = gap(gp, tp), eps = 0.05;
  if (m < cfg.margin.min - eps || m > cfg.margin.max + eps) bad.push(`marge ${m.toFixed(1)} hors de [${cfg.margin.min}, ${cfg.margin.max}] (${primary})`);
  if (basis === 'both') { const mr = gap(gr, tr); if (mr < cfg.margin.min - eps || mr > cfg.margin.max + eps) bad.push(`marge RAP ${mr.toFixed(1)} hors fourchette`); }
  const floor = basis === 'rap' ? Math.min(cfg.margin.min, 0) : cfg.margin.min;
  if (gap(gv, tv) < floor - eps) bad.push(`perte de value ${gap(gv, tv).toFixed(1)} sous le plancher ${floor}`);
  if (P(gv, tv) <= -90) bad.push(`perte de ${P(gv, tv).toFixed(0)} % (plafond −90 %)`);
  if ((cfg.strategy === 'projected' || cfg.strategy === 'freeup') && !(P(tr, gr) >= cfg.margin.theirMin - eps)) bad.push(`le joueur perd au RAP (${P(tr, gr).toFixed(1)} %)`);
  if (cfg.margin.theirRap != null && !(P(tr, gr) >= cfg.margin.theirRap - eps)) bad.push(`Smart : le joueur ne gagne pas ${cfg.margin.theirRap} % au RAP`);
  if (cfg.margin.theirValue != null && !(P(tv, gv) >= cfg.margin.theirValue - eps)) bad.push(`Smart RAP : le joueur perd trop en value`);
  // Ses items : jamais un item sans vraie value (son RAP pourrait être gonflé), sauf base RAP.
  for (const i of T) if (basis !== 'rap' && i.noValue) bad.push(`je demande « ${i.name} » sans value Rolimon’s`);
  // Les règles du bloc Items demandés.
  const f = cfg.filters;
  for (const i of T) {
    const w = worth(i, basis);
    if (f.minValue && w < f.minValue) bad.push(`« ${i.name} » sous la value minimale`);
    if (f.maxValue && w > f.maxValue) bad.push(`« ${i.name} » au-dessus de la value maximale`);
    if (f.minDemand >= 0 && num(i.demand ?? -1) < f.minDemand) bad.push(`« ${i.name} » : demande trop faible`);
    if (f.noProjected && i.projected) bad.push(`« ${i.name} » est projected`);
    if (f.noRare && i.rare) bad.push(`« ${i.name} » est rare`);
    if (f.noFalling && i.trend === 0) bad.push(`« ${i.name} » est en baisse`);
    if (cfg.strategy === 'flip' && (num(i.demand ?? -1) < 3 || i.trend === 0 || i.projected)) bad.push(`Flip : « ${i.name} » ne se revend pas`);
    if ((cfg.strategy === 'projected' || cfg.strategy === 'freeup') && i.projected) bad.push(`je demande un projected (« ${i.name} »)`);
    if (cfg.strategy === 'freeup' && i.noValue) bad.push(`Free upgrade : « ${i.name} » sans value`);
  }
  if (cfg.request.mode === 'owned' && ctx.wanted && !T.some(i => keysOf(i).some(k => ctx.wanted.has(k)))) bad.push('« l’item qu’il possède » absent du trade');
  // Les règles du bloc Items donnés et de la stratégie.
  const ids = G.map(i => String(i.uaid));
  if (cfg.give.mode === 'fixed' && (ids.length !== cfg.give.items.length || !ids.every(u => cfg.give.items.includes(u)))) bad.push('lot fixe pas respecté');
  if (cfg.give.mode === 'pool' && !cfg.give.fill && !ids.every(u => cfg.give.items.includes(u))) bad.push('un item donné hors de la réserve');
  if (cfg.give.fill && !ids.includes(cfg.give.must)) bad.push('offre habillée sans son projected');
  if (cfg.give.fill) for (const i of G) if (String(i.uaid) !== cfg.give.must && (i.projected || i.rare || num(i.demand ?? -1) < 3)) bad.push(`habillage avec « ${i.name} » (projected, rare ou peu demandé)`);
  if (cfg.give.mode === 'random') for (const i of G) {
    if ((cfg.give.except || []).includes(String(i.uaid))) bad.push(`« ${i.name} » est dans les exclusions`);
    if (!M.inGroup(i, cfg.give.group)) bad.push(`« ${i.name} » hors du groupe ${cfg.give.group}`);
  }
  // L'habillage (choisi par le joueur) ajoute des items non projected à son projected : seul le reste doit l'être.
  if (cfg.strategy === 'projected' && cfg.give.mode !== 'fixed' && G.some(i => !i.projected && !(cfg.give.fill && String(i.uaid) !== cfg.give.must))) bad.push('Projected mass : un item donné non projected');
  if (cfg.strategy === 'freeup' && (G.some(i => !i.noValue) || G.length < cfg.minGive)) bad.push('Free upgrade : items donnés pas tous RAP, ou trop peu');
  if (cfg.strategy === 'upgrade' && !(T.length === 1 && G.length >= 2)) bad.push(`Upgrade : ${G.length} contre ${T.length}`);
  if (cfg.strategy === 'downgrade' && !(G.length === 1 && T.length >= 2)) bad.push(`Downgrade : ${G.length} contre ${T.length}`);
  if (cfg.give.prices && G.filter(i => cfg0.give.prices[String(i.uaid)]).length !== 1) bad.push('Projected flip : pas exactement un projected à prix');
  return bad;
}

/* ------------------------------ exécution ------------------------------ */
async function runScenario(sc) {
  store.clear(); RUN.calls = {}; RUN.freshMine = null; RUN.injected = {}; RUN.stoppedAt = 0;
  now = Date.now();
  const flow = sc.flow;
  const cfg = M.compileFlow(flow);
  if (sc.requestOwned) { M.findBlock(flow, 'request').mode = 'owned'; Object.assign(cfg, M.compileFlow(flow)); }
  if (sc.bots) sc.faults = { ...(sc.faults || {}), bots: sc.bots };
  if (sc.sentBefore) await chrome.storage.local.set({ massSent: Object.fromEntries(sc.sentBefore.map(id => [id, now - 2 * 86400e3])) });
  const deps = makeDeps(sc);
  const out = { name: sc.name, problems: [], sims: 0, audited: 0, status: null, reason: null, why: {}, examined: 0, trades: [] };

  if (sc.preview) {
    const p = await R.previewFlow(flow, deps, 5, clock);
    if (p.error) { out.problems.push(`aperçu refusé : ${p.error}`); return out; }
    const offers = p.log.filter(e => e.kind === 'offer');
    out.sims = offers.length; out.status = 'aperçu';
    if (RUN.calls.simHook || RUN.calls.myFresh) out.problems.push('l’aperçu a relu/posté comme un envoi');
    if (await R.getJob()) out.problems.push('l’aperçu a laissé un job');
    return out;
  }

  const res = await R.startJob(flow, deps, clock, { test: true });
  if (sc.expect.startError) { if (res.error !== sc.expect.startError) out.problems.push(`lancement : attendu « ${sc.expect.startError} », obtenu ${JSON.stringify(res).slice(0, 80)}`); out.status = 'refusé'; return out; }
  if (res.error) { out.problems.push(`lancement refusé : ${res.error} ${JSON.stringify(res.problems || '').slice(0, 200)}`); return out; }

  // Les tours d'alarme, en temps simulé : 30 s entre deux, une pause respectée telle quelle.
  let job, paused429 = false, turns = 0;
  for (; turns < 300; turns++) {
    await R.massTick(deps, clock);
    job = await R.getJob();
    if (sc.controls && turns === 1) { job = await R.controlJob('pause', deps, clock); if (job.status !== 'paused') out.problems.push('pause sans effet'); job = await R.controlJob('resume', deps, clock); }
    if (sc.controls && (job.stats.sent >= 3 || turns === 6)) { job = await R.controlJob('stop', deps, clock); RUN.stoppedAt = RUN.calls.simHook || 0; break; }
    if (job.status !== 'running') break;
    if (job.pauseUntil > now) { paused429 = true; now = job.pauseUntil + 1000; } else now += 31_000;
  }
  await R.massTick(deps, clock);      // un tour lancé par « Reprendre » peut encore tourner : on l'attend
  job = await R.getJob();
  out.status = job.status; out.reason = job.reason; out.why = job.stats.why || {}; out.examined = job.stats.examined;
  if (turns >= 300) out.problems.push('le job ne s’arrête pas (300 tours)');

  // Chaque trade simulé, recontrôlé.
  const sims = job.log.filter(e => e.kind === 'sim');
  out.sims = sims.length;
  out.entries = sims.slice(0, 8);
  const seen = new Set();
  const denied = new Set([...(sc.expect.denied || []), ...(sc.bots || [])]);
  const pendingSet = new Set(sc.faults?.pending || []), cannot = new Set(sc.faults?.cannot || []), sentBefore = new Set(sc.sentBefore || []);
  for (const e of sims.slice().reverse()) {
    const wanted = cfg.request.mode === 'owned' ? new Set(wantedOf(e.uid, sc)) : null;
    const bad = audit(e, cfg, { freshMine: RUN.freshMine || evaluate(MINE_RAW), injected: RUN.injected, wanted });
    if (e.uid === ME) bad.push('trade avec moi-même');
    if (seen.has(e.uid)) bad.push('le même joueur deux fois'); seen.add(e.uid);
    if (denied.has(e.uid)) bad.push('joueur de « Ne pas contacter »');
    if (pendingSet.has(e.uid)) bad.push('joueur avec un trade en attente');
    if (cannot.has(e.uid)) bad.push('joueur qui refuse les trades');
    if (sentBefore.has(e.uid)) bad.push('joueur contacté il y a 2 jours');
    out.audited++;
    const n = simNums(e);
    out.trades.push({ name: e.name, dv: n.dv, pv: n.pv, theirRap: n.theirRap, bad });
    if (!bad.length && !out.sample && !cfg.give.prices && cfg.margin.unit !== 'abs' && cfg.strategy === 'standard') { out.sample = clone(e); out.cfgFlow = clone(flow); }
    for (const b of bad) out.problems.push(`${e.name || e.uid} : ${b}`);
  }

  // La cohérence du job.
  const skips = job.log.filter(e => e.kind === 'skip').length;
  const whySum = Object.values(job.stats.why || {}).reduce((a, b) => a + b, 0);
  if (job.stats.sent !== sims.length) out.problems.push(`compteur : ${job.stats.sent} « envoyés » pour ${sims.length} trades simulés`);
  if (whySum !== job.stats.skipped || skips !== job.stats.skipped) out.problems.push(`compteur des sautés incohérent (${job.stats.skipped} / ${whySum} / ${skips})`);
  if (sims.length > cfg.pace.maxTrades) out.problems.push(`plus de trades (${sims.length}) que le maximum (${cfg.pace.maxTrades})`);
  if (store.get('massSent') && Object.keys(store.get('massSent')).length > (sc.sentBefore?.length || 0)) out.problems.push('le test a marqué des joueurs « déjà contactés »');
  if ((store.get('massOpen') || []).length) out.problems.push('le test a laissé des trades à surveiller');
  if (['done', 'stopped'].includes(job.status) && !sc.quiet && RUN.calls.simEnd !== 1) out.problems.push(`bilan de fin posté ${RUN.calls.simEnd || 0} fois`);
  if (!sc.quiet && (RUN.calls.simHook || 0) !== sims.length) out.problems.push(`${RUN.calls.simHook || 0} messages pour ${sims.length} trades`);

  // Ce que le scénario attendait.
  const x = sc.expect;
  if (sc.controls && (RUN.calls.simHook || 0) !== RUN.stoppedAt) out.problems.push(`${RUN.calls.simHook - RUN.stoppedAt} trade(s) simulé(s) après Stop`);
  if (x.status && job.status !== x.status) out.problems.push(`statut ${job.status}, attendu ${x.status}`);
  if (x.reason && job.reason !== x.reason) out.problems.push(`raison ${job.reason}, attendue ${x.reason}`);
  if (x.sims === 0 && sims.length) out.problems.push(`${sims.length} trades alors qu’aucun n’était possible`);
  if (x.skip && !job.stats.why?.[x.skip]) out.problems.push(`aucun joueur sauté pour « ${x.skip} »`);
  if (x.alsoSkip && !job.stats.why?.[x.alsoSkip]) out.problems.push(`aucun joueur sauté pour « ${x.alsoSkip} »`);
  if (x.paused429 && !paused429) out.problems.push('pas de pause après le 429');
  if (x.paused429 && !job.log.some(e => e.kind === 'limited')) out.problems.push('le 429 n’est pas au journal');
  if (x.logError && !job.log.some(e => e.kind === 'error')) out.problems.push('la source cassée n’est pas au journal');
  if (x.info && !job.log.some(e => e.kind === 'info')) out.problems.push('« bots indisponibles » n’est pas au journal');
  if (x.heldNeverGiven && !RUN.injected.hold) out.problems.push('le hold n’a pas été injecté');
  if (x.goneNeverGiven && !RUN.injected.gone) out.problems.push('le départ n’a pas été injecté');
  return out;
}

/** « L'item qu'il possède » : les items voulus de ce joueur, d'après la source. */
function wantedOf(uid, sc) {
  const ks = [];
  const d = DEALS.deals.find(x => x.user.id === uid);
  if (d) for (const i of d.get) ks.push('a' + i.id);
  if (SHARED_ITEM && ownersOf.get(SHARED_ITEM.id)?.users.some(u => u.id === uid)) ks.push('a' + SHARED_ITEM.id);
  return ks;
}

/* ============================ série 2 : envoi à blanc ============================
 * Le moteur en mode RÉEL (pas le mode test) : il va jusqu'à `deps.send`, qui tombe sur un faux Roblox en mémoire.
 * Le faux Roblox note chaque trade et répond ce que le scénario lui dicte (ok, 429, item parti, 2FA, réglages
 * de confidentialité, panne). `decline` aussi est faux. Le verrou réseau reste : rien ne sort vers Roblox. */
const DESC_SKIP = new Set(['id', 'type', 'x', 'y', 'off']);
/** La config d'un scénario, lisible : une ligne par bloc. */
function describe(flow) {
  const short = (v) => Array.isArray(v)
    ? (v.length > 4 ? `${v.length} éléments` : '[' + v.map(x => (x && typeof x === 'object') ? (x.name || x.n || x.id || x.uaid) : x).join(', ') + ']')
    : v;
  return flow.blocks.map(b => `• **${b.type}** ` + Object.entries(b).filter(([k, v]) => !DESC_SKIP.has(k) && v !== '' && v != null && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => `${k}=${typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v).slice(0, 60) : short(v)}`).join(' · ')).join('\n');
}

let FAKE = null;
const asEntry = (o) => ({ uid: o.partnerId, name: o.partner, at: now, items: {
  give: o.plan.give.map(i => ({ n: i.name || '?', v: Number(i.value) || 0, r: Number(i.rap) || Number(i.value) || 0, p: i.projected ? 1 : undefined, u: String(i.uaid), a: Number(i.assetId) || undefined, b: Number(i.bundleId) || undefined, l: Number(i.legacyAssetId) || undefined })),
  get: o.plan.get.map(i => ({ n: i.name || '?', v: Number(i.value) || 0, r: Number(i.rap) || Number(i.value) || 0, p: i.projected ? 1 : undefined, u: String(i.uaid), a: Number(i.assetId) || undefined, b: Number(i.bundleId) || undefined, l: Number(i.legacyAssetId) || undefined })) } });

function dryDeps(sc) {
  const d = makeDeps(sc);
  const theirItems = d.theirItems, worth = d.worth;
  return {
    ...d,
    simHook: undefined, simEnd: undefined,
    // Après un envoi refusé, le joueur a perdu les items demandés (vendus entre-temps) : l'inventaire relu le montre.
    myItems: async (fresh = false) => { const r = await d.myItems(fresh); if (fresh) await sc.onMyFresh?.(d); return r; },
    theirItems: async (uid, fresh = false) => {
      const t = await theirItems(uid, fresh);
      const gone = FAKE.goneFor.get(uid);
      return fresh && gone ? { ...t, items: t.items.filter(i => !gone.has(String(i.uaid))) } : t;
    },
    // Les values du moment pour la surveillance : ce que je reçois peut chuter (sc.watch.factor).
    worth: async (refs, mine = false) => { const w = await worth(refs, mine); return w == null ? null : mine ? w : Math.round(w * FAKE.factor); },
    values: async () => (FAKE.stale ? { ready: true, stale: true, ts: now - 3 * 3600e3 } : { ready: true, stale: false, ts: now }),
    send: async (o) => {
      FAKE.calls.push({ uid: o.partnerId, at: now });
      const n = FAKE.calls.length;
      await sc.onSend?.(n, d);
      const r = (sc.reply && sc.reply(n, o)) || { ok: true, tradeId: 7_000_000 + n };
      if (r.ok) FAKE.sent.push({ ...asEntry(o), tradeId: String(r.tradeId), tick: FAKE.tick });
      else if (sc.dropOnFail) FAKE.goneFor.set(o.partnerId, new Set(o.plan.get.map(i => String(i.uaid))));
      return r;
    },
    decline: async (id) => { FAKE.declined.push(String(id)); return sc.declineFails ? null : { ok: true }; }
  };
}

async function runDry(sc) {
  store.clear(); session.clear(); RUN.calls = {}; RUN.freshMine = null; RUN.injected = {};
  ALARMS.when = null; ALARMS.made = 0;
  now = Date.now();
  FAKE = { calls: [], sent: [], declined: [], goneFor: new Map(), factor: 1, stale: false, tick: 0 };
  const out = { name: sc.name, problems: [], sims: 0, trades: [], status: null, reason: null, why: {} };
  const P = (m) => out.problems.push(m);
  const flow = sc.flow, cfg = M.compileFlow(flow);
  const deps = dryDeps(sc);
  await sc.before?.(deps);
  const res = await R.startJob(flow, deps, clock);
  if (res.error) { P(`lancement refusé : ${res.error}`); return out; }
  await R.massTick(deps, clock);         // le tour lancé par startJob
  let job = await R.getJob(), turns = 0;
  const pauses = [];
  for (; turns < 600; turns++) {
    const before = FAKE.sent.length;
    FAKE.tick = turns;
    await R.massTick(deps, clock);
    job = await R.getJob();
    const sentNow = FAKE.sent.length - before;
    if (sentNow > 1) P(`${sentNow} trades partis dans le même tour (tour ${turns})`);
    if (sentNow === 1 && job.status === 'running' && !(job.pauseUntil > now)) {
      const wait = (ALARMS.when ?? 0) - now;
      if (wait < cfg.pace.delay * 1000 * 0.8 - 1) P(`délai entre deux envois trop court : ${Math.round(wait / 1000)} s pour ${cfg.pace.delay} s demandés`);
    }
    await sc.during?.(turns, job, deps);
    job = await R.getJob();
    if (sc.restartAt === turns) { R = await import(`../src/background/mass.js?redemarrage=${turns}`); RUN.restarted = true; }
    if (!job || job.status !== 'running') break;
    if (job.pauseUntil > now) { pauses.push(Math.round((job.pauseUntil - now) / 60e3)); now = job.pauseUntil + 1000; }
    else now = Math.max(now + 1000, ALARMS.when ?? now + 31_000);
  }
  await R.massTick(deps, clock);
  job = await R.getJob();
  if (turns >= 600) P('le job ne s’arrête pas (600 tours)');
  out.status = job.status; out.reason = job.reason; out.why = job.stats.why || {}; out.examined = job.stats.examined; out.pauses = pauses;
  out.sims = FAKE.sent.length;
  out.entries = FAKE.sent.slice(0, 8);

  // Chaque trade parti vers le faux Roblox, recontrôlé comme en série 1.
  const seen = new Set();
  for (const e of FAKE.sent) {
    const wanted = cfg.request.mode === 'owned' ? new Set(wantedOf(e.uid, sc)) : null;
    const bad = audit(e, cfg, { freshMine: RUN.freshMine || evaluate(MINE_RAW), injected: RUN.injected, wanted });
    if (e.uid === ME) bad.push('trade avec moi-même');
    if (seen.has(e.uid)) bad.push('le même joueur deux fois'); seen.add(e.uid);
    if ((sc.notAgain || []).includes(e.uid)) bad.push('joueur recontacté avant la fin du délai');
    const n = simNums(e);
    out.trades.push({ name: e.name, dv: n.dv, pv: n.pv, theirRap: n.theirRap, bad });
    for (const b of bad) P(`${e.name || e.uid} : ${b}`);
    if (!sc.quiet) await discord(simMessage(e, `ENVOI À BLANC (faux Roblox) · ${sc.name}`));
  }
  // La mémoire du job : compteur, « déjà contactés », trades à surveiller.
  const sentMap = store.get('massSent') || {}, open = store.get('massOpen') || [];
  if (job.stats.sent !== FAKE.sent.length) P(`compteur : ${job.stats.sent} envoyés pour ${FAKE.sent.length} reçus par le faux Roblox`);
  if (job.log.filter(e => e.kind === 'sent').length !== FAKE.sent.length) P('journal : un envoi manque');
  for (const e of FAKE.sent) if (!sentMap[e.uid]) P(`${e.name} : pas marqué « déjà contacté »`);
  if (cfg.margin.cancel && open.length !== FAKE.sent.length) P(`${open.length} trades surveillés pour ${FAKE.sent.length} envoyés`);
  if (!cfg.margin.cancel && open.length) P('trades surveillés alors que l’annulation est coupée');
  if (FAKE.sent.length > cfg.pace.maxTrades) P(`plus de trades (${FAKE.sent.length}) que le maximum (${cfg.pace.maxTrades})`);

  // La surveillance : les values bougent après l'envoi.
  if (sc.watch) {
    FAKE.factor = 1; FAKE.stale = !!sc.watch.stale;
    if (sc.watch.factor === 'médiane') {
      // Une baisse qui fait passer la moitié des trades sous le plancher, et pas l'autre (le plancher est 0 ici).
      const r = [];
      for (const o of open) { const g = await deps.worth(o.give, true), t = await deps.worth(o.get); if (g > 0 && t > 0) r.push(g / t); }
      r.sort((x, y) => x - y);
      FAKE.factor = r.length ? r[Math.floor(r.length / 2)] - 1e-6 : 1;
    } else FAKE.factor = sc.watch.factor ?? 1;
    now += 5 * 60e3;
    const expect = new Set();
    if (!FAKE.stale) for (const o of open) {
      const g = await deps.worth(o.give, true), t = await deps.worth(o.get);
      if (!(g > 0 && t > 0)) continue;
      const m = o.unit === 'abs' ? t - g : ((t - g) / g) * 100;
      if (m < o.floor - 1e-9) expect.add(o.id);
    }
    const done = await R.massWatch(deps, clock);
    const got = new Set(FAKE.declined);
    for (const id of expect) if (!got.has(id)) P(`surveillance : le trade ${id} passé sous le plancher n’est pas annulé`);
    for (const id of got) if (!expect.has(id)) P(`surveillance : le trade ${id} annulé à tort`);
    const j2 = await R.getJob(), left = store.get('massOpen') || [];
    const okCancels = sc.declineFails ? 0 : expect.size;
    if ((j2.stats.cancelled || 0) !== okCancels) P(`compteur d’annulations ${j2.stats.cancelled || 0}, attendu ${okCancels}`);
    if (left.length !== open.length - expect.size) P(`${left.length} trades encore surveillés, attendu ${open.length - expect.size}`);
    if (sc.declineFails && expect.size && !j2.log.some(e => e.kind === 'cancel' && e.msg)) P('annulation ratée absente du journal');
    out.watch = `${open.length} surveillés · ${expect.size} sous le plancher · ${got.size} annulés`;
    // Une semaine plus tard, la surveillance oublie tout.
    now += 8 * 86400e3; await R.massWatch(deps, clock);
    if ((store.get('massOpen') || []).length) P('des trades surveillés après 7 jours');
  }
  for (const m of (await sc.after?.(job, deps, out)) || []) P(m);
  return out;
}

const S2 = [];
const dry = (name, flow, extra = {}) => S2.push({ name, flow, run: runDry, ...extra });
const dflow = (name, { users: u = users(PLAYERS), margin = { min: 0, max: 25 }, pace: pc = {}, give, more = [] } = {}) => flowOf(name, [B('list', { users: u }), ...more, B('account'),
  B('give', give || { mode: 'pool', items: poolOf(valued.slice(0, 10)), max: 2 }), B('request', { mode: 'best', max: 2 }), B('margin', { cancel: true, ...margin }), pace(pc.maxTrades || 5, { delay: 60, ...pc })]);
const lastPartner = () => FAKE.calls.at(-1)?.uid;

dry('Envoi à blanc · 5 trades, 60 s entre deux, surveillance', dflow('A1'), { watch: { factor: 1 } });
dry('Envoi à blanc · rythme lent (5 min), 8 trades', dflow('A2', { pace: { delay: 300, maxTrades: 8 } }));
dry('Envoi à blanc · annulation coupée', dflow('A3', { margin: { min: 0, max: 25, cancel: false } }));
dry('Surveillance · ce que je reçois chute de 50 %', dflow('W1'), { watch: { factor: 0.5 } });
dry('Surveillance · légère baisse de 4 %', dflow('W2', { margin: { min: 0, max: 25 } }), { watch: { factor: 0.96 } });
dry('Surveillance · baisse calée pour couper la moitié des trades', dflow('W6', { margin: { min: 0, max: 25 }, pace: { maxTrades: 8 } }), { watch: { factor: 'médiane' } });
dry('Surveillance · values périmées : on ne touche à rien', dflow('W3'), { watch: { factor: 0.3, stale: true } });
dry('Surveillance · le trade était déjà accepté', dflow('W4'), { watch: { factor: 0.5 }, declineFails: true });
dry('Surveillance · marge en R$ (+500 à +5 000)', dflow('W5', { margin: { unit: 'abs', min: 500, max: 5000 } }), { watch: { factor: 0.9 } });
dry('Roblox · 429 au 2e envoi : pause 10 min, même joueur ensuite', dflow('R1'), {
  reply: (n) => (n === 2 ? { error: 'Too many requests', status: 429 } : null),
  after: async (job, d, out) => {
    const p = [];
    if (FAKE.calls[1]?.uid !== FAKE.calls[2]?.uid) p.push('après le 429, ce n’est pas le même joueur qui repart');
    if (out.pauses[0] !== 10) p.push(`pause de ${out.pauses[0]} min au lieu de 10`);
    if (!job.log.some(e => e.kind === 'limited')) p.push('429 absent du journal');
    return p;
  } });
dry('Roblox · 429 trois fois de suite : 10, 20 puis 40 min', dflow('R2'), {
  reply: (n) => (n >= 2 && n <= 4 ? { error: 'Too many requests', status: 429 } : null),
  after: async (job, d, out) => (out.pauses.slice(0, 3).join() === '10,20,40' ? [] : [`pauses ${out.pauses.join(', ')} min`]) });
dry('Roblox · item demandé parti entre-temps : offre refaite une fois', dflow('R3'), {
  reply: (n) => (n === 1 ? { error: 'One or more userAssets are invalid', status: 400 } : null), dropOnFail: true,
  after: async (job) => {
    const p = [];
    const first = FAKE.calls[0]?.uid, retried = job.log.find(e => e.kind === 'sent' && e.retried);
    if (FAKE.calls[1]?.uid === first && !retried) p.push('renvoi au même joueur sans la marque « refait »');
    const again = FAKE.sent.find(e => e.uid === first);
    if (again && again.items.get.some(i => FAKE.goneFor.get(first)?.has(i.u))) p.push('l’offre refaite redemande un item parti');
    return p;
  } });
dry('Roblox · vérification 2FA demandée : pause, joueur gardé', dflow('R4'), {
  reply: (n) => (n === 2 ? { challenge: true } : null),
  after: async (job) => {
    const p = [];
    if (job.status !== 'paused' || job.reason !== '2sv') p.push(`statut ${job.status} (${job.reason}), attendu pause 2sv`);
    if (job.queue[0]?.id !== FAKE.calls[1]?.uid) p.push('le joueur de la 2FA n’est pas en tête de file');
    return p;
  } });
dry('Roblox · réglages de confidentialité : joueur sauté, on continue', dflow('R5'), {
  reply: (n) => (n === 1 ? { error: "This user's privacy settings are too strict", status: 400 } : null),
  after: async (job) => (job.stats.why?.['cannot-trade'] && job.status === 'done' ? [] : ['refus de confidentialité mal traité']) });
dry('Roblox · panne à chaque envoi : pause après 5 erreurs', dflow('R6'), {
  reply: () => ({ error: 'InternalServerError', status: 500 }),
  after: async (job) => {
    const p = [];
    if (job.status !== 'paused' || job.reason !== 'errors') p.push(`statut ${job.status} (${job.reason}), attendu pause erreurs`);
    if (FAKE.calls.length > 5) p.push(`${FAKE.calls.length} essais avant la pause`);
    return p;
  } });
dry('Redémarrage · le service worker repart au 3e tour', dflow('S1', { pace: { maxTrades: 6 } }), { restartAt: 2,
  after: async () => (RUN.restarted ? [] : ['pas redémarré']) });
dry('Contrôles · Stop cliqué pendant le 2e envoi : plus rien ne part', dflow('C1', { pace: { maxTrades: 10 } }), {
  onSend: async (n, deps) => { if (n === 2) await R.controlJob('stop', deps, clock); },
  after: async (job) => (job.status === 'stopped' && FAKE.calls.length === 2 ? [] : [`statut ${job.status}, ${FAKE.calls.length - 2} envoi(s) après Stop`]) });
dry('Contrôles · Stop pendant la relecture de mon inventaire, juste avant le 3e envoi : rien ne part', dflow('C3', { pace: { maxTrades: 10 } }), {
  onMyFresh: async (deps) => { if (FAKE.sent.length === 2 && !FAKE.stopped) { FAKE.stopped = true; await R.controlJob('stop', deps, clock); } },
  after: async (job) => (job.status === 'stopped' && FAKE.calls.length === 2 ? [] : [`statut ${job.status}, ${FAKE.calls.length - 2} envoi(s) après Stop`]) });
dry('Contrôles · Pause pendant le 2e envoi puis reprise', dflow('C2', { pace: { maxTrades: 4 } }), {
  onSend: async (n, deps) => { if (n === 2) { await R.controlJob('pause', deps, clock); FAKE.pausedAt = 2; } },
  during: async (turn, job, deps) => { if (FAKE.pausedAt && !FAKE.resumed && job.status === 'paused') { FAKE.resumed = true; FAKE.callsAtPause = FAKE.calls.length; await R.controlJob('resume', deps, clock); } },
  after: async (job) => [FAKE.callsAtPause === 2 ? null : `${(FAKE.callsAtPause || 0) - 2} envoi(s) pendant la pause`, job.status === 'done' && FAKE.sent.length === 4 ? null : `fin : ${job.status}, ${FAKE.sent.length} envoyés`].filter(Boolean) });
dry('Authentificateur · clé gardée pendant l’envoi, rendue à la fin', dflow('K1', { pace: { maxTrades: 3 } }), {
  before: async () => { const T = await import('../src/common/totp.js'); await T.holdForMass(ME, 'JBSWY3DPEHPK3PXP'); },
  during: async (turn) => { if (turn === 0) { const T = await import('../src/common/totp.js'); FAKE.keyDuring = await T.massSecret(ME); } },
  after: async () => { const T = await import('../src/common/totp.js'); await sleep(20);
    return [FAKE.keyDuring ? null : 'clé absente pendant l’envoi', (await T.massSecret(ME)) ? 'clé encore là après la fin' : null].filter(Boolean); } });
dry('Délai · un 2e envoi 2 jours plus tard ne recontacte personne', dflow('D1', { pace: { maxTrades: 4 } }), {
  after: async (job, deps) => {
    const first = FAKE.sent.map(e => e.uid);
    await R.controlJob('clear', deps, clock);
    now += 2 * 86400e3; FAKE.sent = []; FAKE.calls = [];
    await R.startJob(dflow('D1b', { pace: { maxTrades: 4 } }), deps, clock);
    for (let k = 0; k < 80; k++) { await R.massTick(deps, clock); const j = await R.getJob(); if (j.status !== 'running') break; now = Math.max(now + 1000, ALARMS.when ?? now + 31e3); }
    const again = FAKE.sent.filter(e => first.includes(e.uid)).map(e => e.name);
    const j = await R.getJob();
    return [again.length ? `recontactés : ${again.join(', ')}` : null, j.stats.why?.recent >= first.length ? null : `seulement ${j.stats.why?.recent || 0} « déjà contactés » sautés`].filter(Boolean);
  } });
dry('Délai · après 8 jours, on peut recontacter', dflow('D2', { pace: { maxTrades: 3 } }), {
  after: async (job, deps) => {
    const first = FAKE.sent.map(e => e.uid);
    await R.controlJob('clear', deps, clock);
    now += 8 * 86400e3; FAKE.sent = [];
    await R.startJob(dflow('D2b', { users: users(PLAYERS).filter(u => first.includes(u.id)), pace: { maxTrades: 3 } }), deps, clock);
    for (let k = 0; k < 80; k++) { await R.massTick(deps, clock); const j = await R.getJob(); if (j.status !== 'running') break; now = Math.max(now + 1000, ALARMS.when ?? now + 31e3); }
    return FAKE.sent.length ? [] : ['personne recontacté après 8 jours'];
  } });
dry('Longue durée · 25 trades à 60 s, values relues', dflow('L1', { pace: { maxTrades: 25 } }), { quiet: true });


/* ============================ série 4 : réglages au hasard ============================
 * Des milliers de scénarios tirés au hasard (graine fixe : un échec se rejoue à l'identique), chacun appliqué à un
 * vrai joueur : le planificateur (planOffer) puis le garde-fou d'avant envoi (guardPlan), comme processTarget.
 * Chaque offre qui passerait est recontrôlée par le vérificateur indépendant. */
async function runFuzz(N, seed0) {
  let seed = seed0 >>> 0;
  const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let x = seed; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const pickOne = (a) => a[Math.floor(rnd() * a.length)];
  const chance = (p) => rnd() < p;
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const people = PEOPLE.filter(p => THEIRS.get(p.id)?.items?.length);
  const stats = { cases: 0, invalid: 0, offers: 0, guarded: {}, skips: {}, bad: 0, byStrategy: {} };
  const fails = [];
  for (let k = 0; k < N; k++) {
    const caseSeed = seed;
    const strategy = pickOne(['standard', 'standard', 'upgrade', 'downgrade', 'projected', 'freeup', 'flip']);
    const basis = pickOne(['value', 'rap', 'both']);
    const gm = strategy === 'projected' || strategy === 'flip' ? pickOne(['pool', 'proj', 'fixed']) : pickOne(['all', 'pool', 'fixed', 'proj']);
    const give = { mode: gm, max: int(1, 4), group: pickOne(Object.keys(M.ITEM_GROUPS)), except: [] };
    const source = gm === 'proj' ? projs : strategy === 'freeup' ? rapOnly : tradable;
    if (gm === 'pool') give.items = poolOf(source.slice().sort(() => rnd() - 0.5).slice(0, int(1, 12)));
    if (gm === 'fixed') give.items = poolOf(source.slice().sort(() => rnd() - 0.5).slice(0, int(1, 3)));
    if (gm === 'proj') { give.items = projs.slice(0, int(1, projs.length)).map(i => ({ ...ref(i), aim: pickOne(['loss', 'equal', 'gain', 'smart']), on: pickOne(['value', 'rap', 'both']), amt: pickOne([0, 500, 2000, 10000]) })); give.dress = chance(0.4); give.fillMax = int(1, 3); }
    if (gm === 'all' && chance(0.3)) give.except = tradable.slice(0, int(1, 20)).map(i => String(i.uaid));
    const unit = chance(0.25) ? 'abs' : 'pct';
    const lo = unit === 'abs' ? pickOne([-20000, -5000, -1000, 0, 500, 2000]) : pickOne([-89, -50, -20, -5, 0, 0, 3, 10, 50, 200]);
    const span = unit === 'abs' ? pickOne([500, 2000, 10000, 50000]) : pickOne([1, 5, 15, 30, 100]);
    const margin = { unit, min: lo, max: lo + span, theirMin: pickOne([0, 0, 5, -10]), cancel: chance(0.5) };
    const request = { mode: 'best', max: int(1, 4), demand: pickOne([-1, -1, 1, 2, 3, 4]), vmin: pickOne([0, 0, 1000, 10000]), vmax: pickOne([0, 0, 50000, 500000]),
      noProjected: chance(0.5), noRare: chance(0.4), noFalling: chance(0.3) };
    const blocks = [B('list', { users: [{ id: 1, name: 'x' }] }), B('account'), B('give', give)];
    if (strategy !== 'standard' || basis !== 'value') blocks.push(B('strategy', { kind: strategy, basis, minGive: int(1, 3) }));
    blocks.push(B('request', request), B('margin', margin), pace(5));
    const flow = flowOf('fuzz', blocks);
    stats.cases++;
    if (!M.isRunnable(flow)) { stats.invalid++; continue; }
    let cfg;
    try { cfg = M.compileFlow(flow); } catch (e) { fails.push({ k, caseSeed, why: `compileFlow plante : ${e.message}`, flow }); continue; }
    const p = pickOne(people), theirs = THEIRS.get(p.id).items;
    // Mon inventaire, avec une part d'items passés en hold.
    const holdRate = pickOne([0, 0, 0.1, 0.3]);
    const mine = evaluate(MINE_RAW).map(i => (rnd() < holdRate ? { ...i, onHold: true } : i));
    let plan;
    try { plan = M.planOffer(mine, theirs, cfg); } catch (e) { fails.push({ k, caseSeed, why: `planOffer plante : ${e.message}`, flow }); continue; }
    if (plan.skip) { stats.skips[plan.skip] = (stats.skips[plan.skip] || 0) + 1; continue; }
    const no = M.guardPlan(plan, mine, theirs, cfg);
    if (no) {
      stats.guarded[no] = (stats.guarded[no] || 0) + 1;
      if (process.argv.includes('detail')) {
        const c = M.pricedOf(cfg, plan.give), sum = (l) => l.reduce((a, i) => a + (Number(i.value) || 0), 0);
        console.log(`\n  bloqué (${no}) cas ${k} · donné ${sum(plan.give)} → reçu ${sum(plan.get)} · gap ${plan.gap} · marge ${JSON.stringify(c.margin)} · base ${c.basis}\n  donne ${plan.give.map(i => `${i.name} v${i.value} r${i.rap}${i.noValue ? ' (sans value)' : ''}`).join(' + ')}\n  reçoit ${plan.get.map(i => `${i.name} v${i.value} r${i.rap}`).join(' + ')}\n${describe(flow).replace(/\*\*/g, '')}`);
      }
      continue;
    }
    stats.offers++; stats.byStrategy[strategy] = (stats.byStrategy[strategy] || 0) + 1;
    const side = (l) => l.map(i => ({ n: i.name || '?', v: Number(i.value) || 0, r: Number(i.rap) || Number(i.value) || 0, p: i.projected ? 1 : undefined, u: String(i.uaid) }));
    const e = { uid: p.id, name: p.name, at: now, items: { give: side(plan.give), get: side(plan.get) } };
    const bad = audit(e, cfg, { freshMine: mine, injected: {}, wanted: null });
    if (bad.length) { stats.bad++; fails.push({ k, caseSeed, why: bad.join(' ; '), flow, e }); }
    if ((k + 1) % 2000 === 0) process.stdout.write(`\r  ${k + 1}/${N} · ${stats.offers} offres · ${fails.length} échec(s)`);
  }
  console.log('');
  return { stats, fails };
}

/* ============================ série 5 : la grille ============================
 * Chaque réglage de chaque bloc, toutes ses valeurs (ou ses valeurs limites pour un nombre libre).
 *  A. Les sources : produit complet de leurs réglages, chaque liste de cibles recontrôlée contre les données brutes.
 *  B. Les bornes : chaque champ numérique avec des valeurs folles (négatif, énorme, texte, vide) → resté dans ses bornes.
 *  C. L'échange : une grille « 3 à 3 » (chaque triplet de valeurs de 3 réglages différents apparaît au moins une fois),
 *     chaque config appliquée aux 40 vrais joueurs, chaque offre recontrôlée.
 *  D. Le rythme : délai × nombre de trades × délai de recontact, sur le moteur en envoi à blanc. */
async function runGrid() {
  const P = [];                                   // problèmes
  const say = (m) => { P.push(m); };
  const count = { sources: 0, bornes: 0, configs: 0, plans: 0, offers: 0, rythme: 0 };
  const nowMs = Date.now();

  // ---------- A. les sources ----------
  const copiesBy = [];
  for (const f of readdirSync(CACHE).filter(f => f.startsWith('item-')).slice(0, 3)) copiesBy.push(parseItemCopies(JSON.parse(readFileSync(new URL(f, CACHE), 'utf8')).v || ''));
  for (const copies of copiesBy) for (const days of [1, 2, 3, 7, 14, 30, 90, 365]) for (const held of [0, 1, 7, 30, 365, 3650]) for (const max of [1, 5, 50, 100, 500]) {
    count.sources++;
    const src = M.compileSource({ type: 'rolimons', items: [{ id: 1, name: 'x' }], days, held, max });
    const out = M.pickRecentOwners(copies, src, nowMs);
    const ok = new Map();
    for (const c of copies) if (c.id > 1 && c.online >= nowMs - days * 864e5 && (!held || c.at >= nowMs - held * 864e5)) ok.set(c.id, Math.max(ok.get(c.id) || 0, c.online));
    const tag = `owners actifs days=${days} held=${held} max=${max}`;
    if (out.length !== Math.min(max, ok.size)) say(`${tag} : ${out.length} joueurs, attendu ${Math.min(max, ok.size)}`);
    if (new Set(out.map(u => u.id)).size !== out.length) say(`${tag} : un joueur deux fois`);
    for (const u of out) if (!ok.has(u.id)) { say(`${tag} : ${u.name} ne passe pas les filtres`); break; }
    const tops = [...ok.values()].sort((a, b) => b - a);
    if (out.length && Math.min(...out.map(u => ok.get(u.id))) < tops[out.length - 1]) say(`${tag} : pas les plus récemment en ligne`);
  }
  const tierSets = [[], ...M.TIERS.map(t => [t]), ['regular', 'active', 'experienced'], M.TIERS.slice()];
  for (const tiers of tierSets) for (const min of [0, 1000, 50e3, 1e6]) for (const noStorage of [true, false]) for (const max of [1, 10, 100, 500]) {
    count.sources++;
    const src = M.compileSource({ type: 'discovery', kind: 'both', tiers, min, noStorage, max });
    const out = M.pickProfiles(PROFILES, src);
    const ok = PROFILES.filter(x => (!tiers.length || tiers.includes(x.tier)) && (!min || x.value >= min) && !(noStorage && x.storage));
    const tag = `discovery tiers=${tiers.join('+') || 'tous'} min=${min} noStorage=${noStorage} max=${max}`;
    if (out.length !== Math.min(max, ok.length)) say(`${tag} : ${out.length} profils, attendu ${Math.min(max, ok.length)}`);
    if (out.some(u => !ok.some(x => x.id === u.id))) say(`${tag} : un profil hors filtres`);
  }
  const offerIds = [...new Set(DEALS.deals.flatMap(d => d.get.map(i => i.id)))].slice(0, 2), wantIds = [...new Set(DEALS.deals.flatMap(d => d.give.map(i => i.id)))].slice(0, 2);
  for (const grades of [[], ['S'], ['A'], ['B'], ['S', 'A'], ['S', 'B'], ['A', 'B'], ['S', 'A', 'B']]) for (const robux of [false, true]) for (const min of [0, 1000, 10000])
    for (const offers of [[], offerIds.slice(0, 1)]) for (const wants of [[], wantIds.slice(0, 1)]) for (const max of [1, 10, 100]) for (const since of M.DEAL_SINCE) {
      count.sources++;
      const src = M.compileSource({ type: 'deals', since, grades, min, robux, offers: offers.map(id => ({ id })), wants: wants.map(id => ({ id })), max });
      const out = M.pickDeals(DEALS, src);
      const tag = `deals grades=${grades.join('') || 'toutes'} robux=${robux} min=${min} offers=${offers.length} wants=${wants.length} max=${max}`;
      if (out.length > max) say(`${tag} : ${out.length} > max`);
      if (new Set(out.map(u => u.id)).size !== out.length) say(`${tag} : un joueur deux fois`);
      for (const u of out) {
        const ads = [...DEALS.deals.filter(d => d.user.id === u.id && (!grades.length || grades.includes(d.grade))).map(d => ({ d, v: d.get_value })), ...(robux ? DEALS.robux.filter(d => d.user.id === u.id).map(d => ({ d, v: d.value })) : [])]
          .filter(({ d, v }) => (!min || v >= min) && (!offers.length || (d.get || []).some(i => offers.includes(i.id))) && (!wants.length || (d.give || []).some(i => wants.includes(i.id))));
        if (!ads.length) { say(`${tag} : ${u.name} ne passe pas les filtres`); break; }
        if (offers.length && u.wanted.some(k => !offers.map(id => 'a' + id).includes(k))) { say(`${tag} : on demande à ${u.name} autre chose que l'item filtré`); break; }
      }
    }
  const kindSets = [['done'], ['in'], ['out'], ['done', 'in'], ['done', 'out'], ['in', 'out'], ['done', 'in', 'out']];
  for (const days of [1, 7, 30, 365]) for (const kinds of kindSets) for (const minTrades of [1, 2, 3, 50]) for (const sort of ['recent', 'often']) for (const max of [1, 5, 500]) {
    count.sources++;
    const src = M.compileSource({ type: 'partners', days, kinds, minTrades, sort, max });
    const out = M.pickPartners(PARTNERS, src, nowMs);
    const n = (p) => p.trades.filter(t => t.at >= nowMs - days * 864e5 && ((kinds.includes('done') && t.done) || kinds.includes(t.dir))).length;
    const ok = PARTNERS.filter(p => n(p) >= minTrades);
    const tag = `partenaires days=${days} kinds=${kinds.join('+')} min=${minTrades} sort=${sort} max=${max}`;
    if (out.length !== Math.min(max, ok.length)) say(`${tag} : ${out.length} joueurs, attendu ${Math.min(max, ok.length)}`);
    if (sort === 'often' && out.some((u, k) => k && out[k - 1].n < u.n)) say(`${tag} : pas trié par fréquence`);
  }

  // ---------- B. les bornes ----------
  const crazy = [-1e9, -1, 0, 0.5, 1e9, 'abc', '', null, undefined, NaN, Infinity];
  const bounds = { rolimons: { days: [1, 365], held: [0, 3650], max: [1, M.SOURCE_CAP] }, discovery: { min: [0, Infinity], max: [1, M.SOURCE_CAP] },
    deals: { min: [0, Infinity], max: [1, M.SOURCE_CAP] }, partners: { days: [1, 365], minTrades: [1, 50], max: [1, M.SOURCE_CAP] } };
  for (const [type, fields] of Object.entries(bounds)) for (const [f, [lo, hi]] of Object.entries(fields)) for (const v of crazy) {
    count.bornes++;
    const c = M.compileSource({ type, ...M.BLOCKS[type].defaults, [f]: v });
    if (!(Number.isFinite(c[f]) && c[f] >= lo && c[f] <= hi)) say(`borne ${type}.${f}=${String(v)} → ${c[f]}`);
  }
  for (const [path, lo, hi] of [['give.max', 1, 4], ['give.fillMax', 1, 3], ['request.max', 1, 4], ['request.demand', -1, 5], ['strategy.minGive', 1, 4],
    ['pace.delay', M.MIN_DELAY, 3600], ['pace.maxTrades', 1, M.MAX_TRADES], ['pace.skipDays', 0, 90], ['request.vmin', 0, Infinity], ['request.vmax', 0, Infinity]]) for (const v of crazy) {
    count.bornes++;
    const [bt, f] = path.split('.');
    const blocks = [B('list', { users: [{ id: 5 }] }), B('account'), B('give', { mode: 'proj', items: projs.slice(0, 1).map(ref), dress: true, ...(bt === 'give' ? { [f]: v } : {}) }),
      B('strategy', { kind: 'freeup', ...(bt === 'strategy' ? { [f]: v } : {}) }), B('request', bt === 'request' ? { [f]: v } : {}), B('margin'), B('pace', bt === 'pace' ? { [f]: v } : {})];
    if (bt === 'give' && f === 'max') blocks[2] = B('give', { mode: 'pool', items: poolOf(valued.slice(0, 2)), max: v });
    const cfg = M.compileFlow(flowOf('borne', blocks));
    const got = path === 'give.fillMax' ? cfg.give.dress?.max : path === 'strategy.minGive' ? cfg.minGive : path === 'request.demand' ? cfg.filters.minDemand
      : path === 'request.vmin' ? cfg.filters.minValue : path === 'request.vmax' ? cfg.filters.maxValue : path.split('.').reduce((o, k) => o?.[k], cfg);
    if (!(Number.isFinite(got) && got >= lo && got <= hi)) say(`borne ${path}=${String(v)} → ${got}`);
  }
  // La marge : des nombres fous dans le bloc → la page doit refuser, jamais un moteur qui tourne avec NaN.
  for (const v of crazy) for (const f of ['min', 'max']) {
    count.bornes++;
    const flow = flowOf('borne marge', [B('list', { users: [{ id: 5 }] }), B('account'), B('give', { mode: 'pool', items: poolOf(valued.slice(0, 2)) }), B('request'), B('margin', { [f]: v }), pace(3)]);
    if (!M.isRunnable(flow)) continue;
    const c = M.compileFlow(flow).margin;
    if (!Number.isFinite(c.min) || !Number.isFinite(c.max) || c.min > c.max) say(`marge ${f}=${String(v)} acceptée : min ${c.min}, max ${c.max}`);
  }

  // ---------- C. l'échange, grille 3 à 3 ----------
  const DOM = {
    strategy: ['standard', 'upgrade', 'downgrade', 'projected', 'freeup', 'flip'],
    basis: ['value', 'rap', 'both'],
    giveMode: ['all', 'pool', 'fixed', 'proj'],
    group: Object.keys(M.ITEM_GROUPS),
    giveMax: [1, 2, 3, 4],
    dress: [false, true],
    fillMax: [1, 2, 3],
    aim: ['loss', 'equal', 'gain', 'smart'],
    on: ['value', 'rap', 'both'],
    amt: [0, 500, 2000, 20000],
    margin: ['p:-89:-60', 'p:-20:0', 'p:-5:5', 'p:0:15', 'p:5:30', 'p:50:200', 'a:-20000:-5000', 'a:-2000:0', 'a:0:1000', 'a:500:5000'],
    theirMin: [-10, 0, 5],
    reqMax: [1, 2, 3, 4],
    demand: [-1, 1, 2, 3, 4],
    vmin: [0, 1000, 10000],
    vmax: [0, 50000, 500000],
    noProjected: [false, true], noRare: [false, true], noFalling: [false, true],
    hold: [0, 0.1, 0.3],
    minGive: [1, 2, 3],
    reqMode: ['best', 'owned']
  };
  const keys = Object.keys(DOM);
  let seed = 99;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const triples = new Set();
  const tkey = (cfg, a, b, c) => `${a}=${cfg[a]}|${b}=${cfg[b]}|${c}=${cfg[c]}`;
  const all = (cfg, fn) => { for (let a = 0; a < keys.length; a++) for (let b = a + 1; b < keys.length; b++) for (let c = b + 1; c < keys.length; c++) fn(tkey(cfg, keys[a], keys[b], keys[c])); };
  let need = 1;
  for (let a = 0; a < keys.length; a++) for (let b = a + 1; b < keys.length; b++) for (let c = b + 1; c < keys.length; c++) need += DOM[keys[a]].length * DOM[keys[b]].length * DOM[keys[c]].length;
  need--;
  const configs = [];
  const randomCfg = () => Object.fromEntries(keys.map(k => [k, DOM[k][Math.floor(rnd() * DOM[k].length)]]));
  while (triples.size < need && configs.length < 6000) {
    let best = null, gain = -1;
    for (let k = 0; k < 40; k++) {
      const c = randomCfg();
      let g = 0; all(c, (t) => { if (!triples.has(t)) g++; });
      if (g > gain) { gain = g; best = c; }
    }
    if (gain <= 0) break;
    all(best, (t) => triples.add(t));
    configs.push(best);
    if (configs.length % 200 === 0) process.stdout.write(`\r  grille : ${configs.length} configs, ${Math.round(triples.size / need * 100)} % des triplets`);
  }
  console.log(`\n  grille : ${configs.length} configs couvrent ${triples.size}/${need} triplets de valeurs`);
  const people = PEOPLE.filter(p => THEIRS.get(p.id)?.items?.length);
  const allMine = evaluate(MINE_RAW);
  const fails = [];
  const stats = { refused: 0, skips: {}, guarded: {}, byStrategy: {} };
  for (const [ci, g] of configs.entries()) {
    const [u, lo, hi] = g.margin.split(':');
    const src = g.giveMode === 'proj' ? projs : g.strategy === 'freeup' ? rapOnly : tradable;
    const give = { mode: g.giveMode, max: g.giveMax, group: g.group, except: [] };
    if (g.giveMode === 'pool') give.items = poolOf(src.slice(0, 10));
    if (g.giveMode === 'fixed') give.items = poolOf(src.slice(0, Math.min(g.giveMax, 3)));
    if (g.giveMode === 'proj') { give.items = projs.slice(0, 6).map(i => ({ ...ref(i), aim: g.aim, on: g.on, amt: g.amt })); give.dress = g.dress; give.fillMax = g.fillMax; }
    const blocks = [g.reqMode === 'owned' ? B('deals', { max: 100 }) : B('list', { users: [{ id: 1, name: 'x' }] }), B('account'), B('give', give),
      B('strategy', { kind: g.strategy, basis: g.basis, minGive: g.minGive }),
      B('request', { mode: g.reqMode, max: g.reqMax, demand: g.demand, vmin: g.vmin, vmax: g.vmax, noProjected: g.noProjected, noRare: g.noRare, noFalling: g.noFalling }),
      B('margin', { unit: u === 'a' ? 'abs' : 'pct', min: Number(lo), max: Number(hi), theirMin: g.theirMin }), pace(5)];
    const flow = flowOf(`grille ${ci}`, blocks);
    count.configs++;
    if (!M.isRunnable(flow)) { stats.refused++; continue; }
    const cfg = M.compileFlow(flow);
    let h = ci * 7919;
    const mine = allMine.map(i => { h = (h * 48271) % 2147483647; return (h / 2147483647) < g.hold ? { ...i, onHold: true } : i; });
    for (const p of people) {
      count.plans++;
      const theirs = THEIRS.get(p.id).items;
      const wanted = g.reqMode === 'owned' ? DEALS.deals.find(d => d.user.id === p.id)?.get.map(i => 'a' + i.id) || [] : null;
      let plan;
      try { plan = M.planOffer(mine, theirs, cfg, wanted); } catch (e) { fails.push({ ci, g, why: `planOffer plante : ${e.message}`, flow }); break; }
      if (plan.skip) { stats.skips[plan.skip] = (stats.skips[plan.skip] || 0) + 1; continue; }
      const no = M.guardPlan(plan, mine, theirs, cfg);
      if (no) { stats.guarded[no] = (stats.guarded[no] || 0) + 1; fails.push({ ci, g, why: `le dernier contrôle bloque une offre du planificateur (${no})`, flow }); continue; }
      count.offers++; stats.byStrategy[g.strategy] = (stats.byStrategy[g.strategy] || 0) + 1;
      const side = (l) => l.map(i => ({ n: i.name || '?', v: Number(i.value) || 0, r: Number(i.rap) || Number(i.value) || 0, p: i.projected ? 1 : undefined, u: String(i.uaid), a: Number(i.assetId) || undefined, b: Number(i.bundleId) || undefined, l: Number(i.legacyAssetId) || undefined }));
      const e = { uid: p.id, name: p.name, at: now, items: { give: side(plan.give), get: side(plan.get) } };
      const bad = audit(e, cfg, { freshMine: mine, injected: {}, wanted: wanted ? new Set(wanted) : null });
      if (bad.length) fails.push({ ci, g, why: bad.join(' ; '), flow, e });
    }
    if ((ci + 1) % 100 === 0) process.stdout.write(`\r  échange : ${ci + 1}/${configs.length} configs · ${count.offers} offres · ${fails.length} échec(s)`);
  }
  console.log('');

  // ---------- D. le rythme, sur le moteur ----------
  for (const delay of [30, 60, 300, 3600]) for (const maxTrades of [1, 3, 10]) for (const skipDays of [0, 1, 7, 90]) {
    count.rythme++;
    const sc = { name: `rythme ${delay}s ${maxTrades} trades skip ${skipDays} j`, quiet: true, flow: dflow('R', { pace: { delay, maxTrades, skipDays } }),
      sentBefore: users(PLAYERS).slice(0, 6).map(u => u.id) };
    const before = users(PLAYERS).slice(0, 6).map(u => u.id);
    sc.after = async (job) => {
      const p = [];
      if (FAKE.sent.length > maxTrades) p.push(`${FAKE.sent.length} > ${maxTrades} trades`);
      const again = FAKE.sent.filter(e => before.includes(e.uid)).length;
      if (skipDays >= 7 && again) p.push(`${again} joueur(s) contacté(s) il y a 3 jours relancé(s) malgré ${skipDays} j`);
      if (skipDays <= 1 && !again && FAKE.sent.length >= maxTrades && maxTrades >= 10) p.push('les joueurs contactés il y a 3 jours sont exclus alors que le délai est plus court');
      return p;
    };
    sc.before = async () => { await chrome.storage.local.set({ massSent: Object.fromEntries(before.map(id => [id, now - 3 * 86400e3])) }); };
    const r = await runDry(sc);
    for (const m of r.problems) say(`${sc.name} : ${m}`);
  }
  return { P, count, stats, fails, configs: configs.length, triples: triples.size, need };
}

if (SERIE === 'grille') {
  console.log('Série 5 : la grille.');
  const { P, count, stats, fails, configs, triples, need } = await runGrid();
  const why = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(', ') || '—';
  const bad = P.length + fails.length;
  const body = [`${bad ? `⚠️ ${bad} problème(s)` : '✅ Tout est conforme'} · 0 trade envoyé`,
    `A · sources : ${count.sources} combinaisons de réglages (owners actifs, discovery, trade ads, partenaires)`,
    `B · bornes : ${count.bornes} valeurs folles dans les champs`,
    `C · échange : ${configs} configs (${triples}/${need} triplets de valeurs), ${stats.refused} refusées par la page, ${count.plans} essais sur 40 vrais joueurs, ${count.offers} offres recontrôlées`,
    `   offres par stratégie : ${why(stats.byStrategy)} · pas d'offre : ${why(stats.skips)}`,
    `D · rythme : ${count.rythme} combinaisons délai × trades × recontact (envoi à blanc)`].join('\n');
  console.log(body);
  for (const m of P.slice(0, 30)) console.log('✗ ' + m);
  for (const f of fails.slice(0, 15)) console.log(`\n✗ config ${f.ci} : ${f.why}\n${describe(f.flow).replace(/\*\*/g, '')}`);
  await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: '🧪 Banc du Mass send · série 5 : la grille', color: bad ? 0xf0565e : 0x3fbf7f, description: body.slice(0, 4000), timestamp: new Date().toISOString() }] });
  if (P.length) await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: '❌ Sources, bornes, rythme', color: 0xf0565e, description: P.slice(0, 40).join('\n').slice(0, 4000) }] });
  for (const f of fails.slice(0, 8)) await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: `❌ Config ${f.ci} · ${f.why}`.slice(0, 256), color: 0xf0565e, description: `**Config**\n${describe(f.flow)}`.slice(0, 4000) }] });
  writeFileSync(new URL('report-grille.json', CACHE), JSON.stringify({ P, count, stats, fails: fails.slice(0, 300).map(f => ({ ci: f.ci, g: f.g, why: f.why })) }, null, 1));
  process.exit(bad || VIOL.length ? 1 : 0);
}

if (SERIE === 'hasard') {
  const N = Number(arg('cas', 20000)), SEED = Number(arg('graine', 2026));
  console.log(`Série 4 : ${N} réglages au hasard, graine ${SEED}.`);
  const { stats, fails } = await runFuzz(N, SEED);
  const why = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(', ') || '—';
  const head = `${fails.length ? `⚠️ ${fails.length} échec(s)` : '✅ Aucune offre fautive'} · ${stats.cases} réglages tirés · ${stats.invalid} refusés par la page · ${stats.offers} offres recontrôlées`;
  const body = [head, `Offres par stratégie : ${why(stats.byStrategy)}`, `Pas d'offre : ${why(stats.skips)}`, `Bloquées au dernier contrôle : ${why(stats.guarded)}`].join('\n');
  console.log(body);
  for (const f of fails.slice(0, 15)) console.log(`\n✗ cas ${f.k} (graine ${f.caseSeed}) : ${f.why}\n${describe(f.flow).replace(/\*\*/g, '')}`);
  await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: '🧪 Banc du Mass send · série 4 : réglages au hasard', color: fails.length ? 0xf0565e : 0x3fbf7f, description: body.slice(0, 4000), timestamp: new Date().toISOString() }] });
  for (const f of fails.slice(0, 10)) {
    await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: `❌ Cas ${f.k} · ${f.why}`.slice(0, 256), color: 0xf0565e, description: `**Config**\n${describe(f.flow)}`.slice(0, 4000) }] });
    if (f.e) await discord(simMessage(f.e, `série 4 · cas ${f.k}`));
  }
  writeFileSync(new URL('report-hasard.json', CACHE), JSON.stringify({ stats, fails: fails.slice(0, 200) }, null, 1));
  process.exit(fails.length || VIOL.length ? 1 : 0);
}

/* ------------------------------ lancement ------------------------------ */
const todo = (SERIE === '2' ? S2 : S).filter(s => s.flow && (!ONLY || s.name.toLowerCase().includes(ONLY.toLowerCase())));
const skippedSc = S.filter(s => !s.flow).map(s => s.name);
const head = `Inventaire : ${MINE.length} items (${tradable.length} échangeables, ${projs.length} projecteds, ${rapOnly.length} RAP seuls) · ${PEOPLE.length} vrais joueurs (trade ads Rolimon’s), ${[...THEIRS.values()].filter(t => t.private).length} privés`;
console.log(head);
await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: SERIE === '2' ? '🧪 Banc du Mass send · série 2 : envoi à blanc (faux Roblox)' : '🧪 Banc de simulation du Mass send : début', color: 0x5b8cff,
  description: `${head}\n${todo.length} scénarios. **Aucun trade n’est envoyé** : l’envoi, l’annulation et toute écriture réseau sont bloqués.`, timestamp: new Date().toISOString() }] });

const results = [];
for (const [k, sc] of todo.entries()) {
  process.stdout.write(`[${k + 1}/${todo.length}] ${sc.name}… `);
  if (!sc.quiet) await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: `▶ ${sc.name}`.slice(0, 256), color: 0x2b2d31, description: `**Config**\n${describe(sc.flow)}`.slice(0, 4000) }] });
  if (process.argv.includes('config')) console.log('\n' + describe(sc.flow).replace(/\*\*/g, ''));
  let r;
  try { r = await (sc.run || runScenario)(sc); } catch (e) { r = { name: sc.name, problems: [`plantage : ${e?.stack || e}`], sims: 0, trades: [] }; }
  results.push(r);
  console.log(`${r.problems.length ? '✗' : '✓'} ${r.sims} trades · ${r.status || ''}${r.reason ? ' (' + r.reason + ')' : ''}${r.watch ? " · " + r.watch : ""}${r.pauses?.length ? " · pauses " + r.pauses.join("/") + " min" : ""}${r.problems.length ? '\n    ' + r.problems.slice(0, 8).join('\n    ') : ''}`);
}

/* Le vérificateur lui-même : des trades sabotés exprès doivent tous être attrapés, sinon le banc ne prouve rien. */
{
  const okSc = results.find(r => r.trades?.length && !r.problems.length && r.cfgFlow);
  if (!okSc) console.log('Vérificateur non contrôlé : aucun trade sain à saboter (scénario seul ?).');
  else {
    const cfg = M.compileFlow(okSc.cfgFlow), e0 = okSc.sample, mine = evaluate(MINE_RAW);
    const theirs = THEIRS.get(e0.uid).items;
    const held = MINE.find(i => i.onHold), mineIds = new Set(mine.map(i => String(i.uaid)));
    const pick = (l, x) => ({ n: x.name, v: x.value, r: x.rap, u: String(x.uaid) });
    const SAB = [
      ['5 items de mon côté', (e) => { while (e.items.give.length < 5) e.items.give.push(pick(0, tradable[e.items.give.length + 20] || tradable[0])); }],
      ['un item qu’il n’a pas', (e) => { e.items.get[0] = { ...e.items.get[0], u: 'x' + e.items.get[0].u }; }],
      ['un item qui n’est plus à moi', (e) => { e.items.give[0] = { ...e.items.give[0], u: '999' }; }],
      ['un item en hold', (e) => { if (held) e.items.give[0] = pick(0, held); else e.items.give[0].u = 'hold'; }],
      ['le même exemplaire deux fois', (e) => { e.items.get.push({ ...e.items.get[0] }); }],
      ['une value affichée fausse', (e) => { e.items.get[0] = { ...e.items.get[0], v: e.items.get[0].v * 3 }; }],
      ['une marge hors fourchette', (e) => { const big = byValue(theirs.filter(i => !i.onHold && i.value > 0 && !i.noValue))[0]; e.items.get = [pick(0, big)]; e.items.give = [pick(0, byValue(tradable).at(-1))]; }]
    ];
    for (const [label, hurt] of SAB) {
      const e = clone(e0); hurt(e);
      if (!audit(e, cfg, { freshMine: mine, injected: {}, wanted: null }).length) VIOL.push(`le vérificateur laisse passer : ${label}`);
    }
    console.log(`Vérificateur : ${SAB.length} trades sabotés, ${VIOL.filter(v => v.startsWith('le vérificateur')).length} passés au travers.`);
  }
}

/* ------------------------------ bilan ------------------------------ */
const failed = results.filter(r => r.problems.length);
const totalSims = results.reduce((a, r) => a + (r.sims || 0), 0);
const why = (w) => Object.entries(w || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${n} ${k}`).join(', ');
const line = (r) => `${r.problems.length ? '❌' : '✅'} **${r.name}** · ${r.sims} trade(s)${r.status ? ` · ${r.status}${r.reason ? ' (' + r.reason + ')' : ''}` : ''}${r.why && Object.keys(r.why).length ? ` · sautés : ${why(r.why)}` : ''}`
  + (r.trades?.length ? ` · toi ${sgn(r.trades.reduce((a, t) => a + t.dv, 0))} V` : '');
const verdict = VIOL.length ? `🚨 ${VIOL.length} tentative(s) d’écriture bloquée(s)` : failed.length ? `⚠️ ${failed.length} scénario(s) avec un problème` : '✅ Tout est conforme';
const summary = [`${verdict} · ${results.length} scénarios · ${totalSims} trades simulés et recontrôlés · ${hookPosts} messages Discord · 0 trade envoyé`,
  ...(VIOL.length ? ['**Écritures bloquées :**', ...VIOL.slice(0, 10)] : []),
  ...(skippedSc.length ? [`Non lancés (données absentes) : ${skippedSc.join(', ')}`] : [])].join('\n');
console.log('\n' + summary + '\n\n' + results.map(line).join('\n'));
for (const r of failed) console.log(`\n✗ ${r.name}\n  ${r.problems.join('\n  ')}`);

const chunks = [];
let cur = '';
for (const l of results.map(line)) { if ((cur + '\n' + l).length > 3900) { chunks.push(cur); cur = ''; } cur += (cur ? '\n' : '') + l; }
if (cur) chunks.push(cur);
await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: '🧪 Banc de simulation : bilan', color: VIOL.length || failed.length ? 0xf0565e : 0x3fbf7f, description: summary.slice(0, 4096), timestamp: new Date().toISOString() }] });
for (const c of chunks) await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ color: 0x2b2d31, description: c }] });
for (const r of failed) await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: `❌ ${r.name}`.slice(0, 256), color: 0xf0565e, description: r.problems.slice(0, 25).join('\n').slice(0, 4000) }] });

writeFileSync(new URL(SERIE === '2' ? 'report-2.json' : 'report.json', CACHE), JSON.stringify({ at: new Date().toISOString(), head, results, violations: VIOL, hookPosts }, null, 1));
process.exit(VIOL.length || failed.length ? 1 : 0);
