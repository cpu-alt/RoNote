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
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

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
const store = new Map();
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
globalThis.chrome = {
  storage: {
    local: {
      async get(k) { if (k === null) return Object.fromEntries([...store].map(([a, b]) => [a, clone(b)])); const keys = [].concat(k); return Object.fromEntries(keys.filter(x => store.has(x)).map(x => [x, clone(store.get(x))])); },
      async set(obj) { for (const [k, v] of Object.entries(obj)) store.set(k, clone(v)); },
      async remove(k) { for (const x of [].concat(k)) store.delete(x); }
    },
    session: {
      async get(k) { if (k === null) return {}; return {}; }, async set() {}, async remove() {}
    },
    onChanged: { addListener() {} }
  },
  alarms: { async clear() {}, async create() {} },
  runtime: { getManifest: () => ({ version: 'sim' }) }
};

const M = await import('../src/common/mass.js');
const R = await import('../src/background/mass.js');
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
const roli = await cached('itemdetails.json', 1, () => getJson('https://api.rolimons.com/items/v1/itemdetails'));
const cat = { ready: true, assets: {}, bundles: {} };
for (const [id, d] of Object.entries(roli.items || {})) { const e = normalizeEntry(d); if (e) cat.assets[id] = e; }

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
const ads = (await cached('tradeads.json', 1, () => getJson('https://api.rolimons.com/tradeads/v1/getrecentads')))?.trade_ads || [];
const PEOPLE = [];                // { id, name, ad }
for (const ad of ads) {
  const [, at, uid, name] = ad;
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
    const offer = p.ad[4] || {}, request = p.ad[5] || {};
    const get = (offer.items || []).map(id => ({ id }));
    return { user: { id: p.id, name: p.name }, at: p.at, grade: grades[hash(p.id) % 4],
      get, give: (request.items || []).map(id => ({ id })), get_value: get.reduce((s, i) => s + (cat.assets[i.id]?.value || 0), 0) };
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
    canTrade: async (uid) => { count('canTrade'); return (f.cannot || []).includes(uid) ? false : null; },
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
const tpl = (key, mutate) => { const f = M.fromTemplate(key); mutate?.(f.blocks, (t) => f.blocks.find(b => b.type === t)); return f; };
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
  if (cfg.strategy === 'projected' && cfg.give.mode !== 'fixed' && G.some(i => !i.projected)) bad.push('Projected mass : un item donné non projected');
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
  if (sc.requestOwned) { flow.blocks.find(b => b.type === 'request').mode = 'owned'; Object.assign(cfg, M.compileFlow(flow)); }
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

/* ------------------------------ lancement ------------------------------ */
const todo = S.filter(s => s.flow && (!ONLY || s.name.toLowerCase().includes(ONLY.toLowerCase())));
const skippedSc = S.filter(s => !s.flow).map(s => s.name);
const head = `Inventaire : ${MINE.length} items (${tradable.length} échangeables, ${projs.length} projecteds, ${rapOnly.length} RAP seuls) · ${PEOPLE.length} vrais joueurs (trade ads Rolimon’s), ${[...THEIRS.values()].filter(t => t.private).length} privés`;
console.log(head);
await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: '🧪 Banc de simulation du Mass send : début', color: 0x5b8cff,
  description: `${head}\n${todo.length} scénarios. **Aucun trade n’est envoyé** : l’envoi, l’annulation et toute écriture réseau sont bloqués.`, timestamp: new Date().toISOString() }] });

const results = [];
for (const [k, sc] of todo.entries()) {
  process.stdout.write(`[${k + 1}/${todo.length}] ${sc.name}… `);
  if (!sc.quiet) await discord({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: `▶ ${sc.name}`.slice(0, 256), color: 0x2b2d31 }] });
  let r;
  try { r = await runScenario(sc); } catch (e) { r = { name: sc.name, problems: [`plantage : ${e?.stack || e}`], sims: 0, trades: [] }; }
  results.push(r);
  console.log(`${r.problems.length ? '✗' : '✓'} ${r.sims} trades · ${r.status || ''}${r.reason ? ' (' + r.reason + ')' : ''}${r.problems.length ? '\n    ' + r.problems.slice(0, 8).join('\n    ') : ''}`);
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

writeFileSync(new URL('report.json', CACHE), JSON.stringify({ at: new Date().toISOString(), head, results, violations: VIOL, hookPosts }, null, 1));
process.exit(VIOL.length || failed.length ? 1 : 0);
