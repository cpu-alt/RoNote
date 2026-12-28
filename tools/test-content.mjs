/**
 * LE MONDE ISOLÉ, REPRODUIT À L'IDENTIQUE.
 *
 * Les scripts de contenu d'une même extension ne sont pas des îlots : dans un
 * onglet donné, ils s'exécutent tous dans le MÊME espace global. Deux fichiers
 * qui déclarent `const B` au niveau supérieur, et le second ne s'exécute
 * jamais : « Identifier 'B' has already been declared », le fichier entier est
 * perdu avant sa première ligne, sans que rien ne s'affiche nulle part.
 *
 * C'est exactement ce qui est arrivé : `relay.js` et `scrape.js` déclaraient
 * chacun `const B`. Le second n'a jamais démarré.
 *
 * Ce test charge les fichiers dans UN seul contexte, dans l'ordre du
 * manifeste, comme le navigateur le fait. Une collision de nom le fait tomber.
 *
 * Usage : node tools/test-content.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const src = (f) => readFileSync(join(here, f.includes('/') ? '../src/' : '../src/content/', f), 'utf8');   // common/… : partagé avec le popup
const manifest = JSON.parse(readFileSync(join(here, '../src/manifest.json'), 'utf8'));

let passed = 0, failed = 0;
function check(label, got, expected) {
  const g = JSON.stringify(got), e = JSON.stringify(expected);
  if (g === e) { console.log(`  ✓ ${label}`); passed++; }
  else { console.error(`  ✗ ${label}\n      attendu ${e}\n      obtenu  ${g}`); failed++; }
}

/* ------------------------- un onglet, en toc ---------------------------- */

/** Un élément de page suffisamment complet pour survivre au chargement. */
const node = () => ({
  style: { setProperty() {}, removeProperty() {} }, dataset: {}, className: '', textContent: '', innerText: '',
  children: [], childNodes: [], hidden: false,
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  appendChild() {}, remove() {}, insertAdjacentElement() {},
  addEventListener() {}, removeEventListener() {},
  setAttribute() {}, getAttribute: () => null,
  querySelector: () => null, querySelectorAll: () => [],
  getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 })
});

function tab() {
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    URLSearchParams, JSON, Math, Date, Number, String, Object, Array,
    Promise, Set, Map, RegExp, Error, isNaN, parseInt, parseFloat
  });
  ctx.globalThis = ctx;
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.addEventListener = () => {};
  ctx.innerWidth = 1280;
  ctx.innerHeight = 800;
  ctx.location = {
    pathname: '/trades', search: '?tab=Outbound',
    href: 'https://www.roblox.com/trades?tab=Outbound', origin: 'https://www.roblox.com'
  };
  ctx.navigator = { language: 'fr-FR' };
  ctx.MutationObserver = ctx.IntersectionObserver = class { observe() {} disconnect() {} };
  ctx.CSSStyleSheet = class { replaceSync() {} }; ctx.Element = class { attachShadow() {} };
  ctx.document = {
    ...node(),
    documentElement: node(), body: node(), head: node(),
    createElement: node, createTreeWalker: () => ({ nextNode: () => null }),
    getElementById: () => null
  };
  ctx.chrome = {
    runtime: {
      getURL: (p) => 'chrome-extension://test/' + p,
      getManifest: () => ({ version: manifest.version }),
      sendMessage: async () => ({}),
      onMessage: { addListener() {} }
    },
    storage: { local: { get: async () => ({}), set: async () => {} }, onChanged: { addListener() {} } }
  };
  return ctx;
}

/* ------------------------------ le test --------------------------------- */

// L'ordre du manifeste EST la dépendance : tradedom pose
// `RoNoteLib` / `RoNoteDom`, les autres s'en servent.
const files = (manifest.content_scripts || [])
  .filter(cs => cs.world !== 'MAIN')
  .flatMap(cs => cs.js || [])
  .map(p => p.replace('content/', ''));

console.log('\nTous les scripts de contenu dans un seul espace global');
check('les fichiers viennent du manifeste', files.length > 1, true);

const ctx = tab();
let boom = null;
for (const f of files) {
  try {
    vm.runInContext(src(f), ctx, { filename: f });
    console.log(`  ✓ ${f}`);
    passed++;
  } catch (e) {
    // Une collision de nom se voit ICI, et nulle part ailleurs : dans un
    // navigateur, le fichier est simplement perdu sans un mot.
    console.error(`  ✗ ${f} : ${e?.message || e}`);
    boom = f;
    failed++;
  }
}
check('aucun fichier perdu au chargement', boom, null);

console.log('\nLe point de rendez-vous entre fichiers');
check('content/tradedom.js publie RoNoteDom', typeof ctx.RoNoteDom, 'object');
check('… et rien d\'autre ne fuit', Object.keys(ctx).filter(k => k === 'B' || k === 'PANEL_ID'), []);

console.log('\nOù en est le trade, d\'après le titre des offres');
const phase = (s) => ctx.RoNoteDom.phaseOf(s);
check('terminé : « Items you gave / received »', [phase('Items you gave'), phase('Items you received:')], ['done', 'done']);
check('terminé, en français', [phase('Objets que tu as donnés'), phase('Objets que vous avez reçus')], ['done', 'done']);
check('en cours : « will give », « give », « receive »',
  [phase('Items you will give'), phase('Items you give'), phase('Items you receive')], ['open', 'open', 'open']);
check('tombé à l\'eau : « would have »', [phase('Items you would have given'), phase("Items you would've received")], ['inactive', 'inactive']);
check('autre titre : rien', [phase('Your Offer'), phase('')], ['', '']);

console.log('\nLe nom d\'un objet, sans le serial que Roblox met dans le lien');
const link = (...parts) => ({ querySelector: () => null,
  childNodes: parts.map(t => typeof t === 'string' ? { nodeType: 3, textContent: t } : { nodeType: 1, dataset: t.rn ? { rn: '1' } : {}, textContent: t.text }) });
check('« #75733 » en double avant le nom', ctx.RoNoteDom.nameOf(link({ text: '#75733' }, { text: '#75733' }, 'Blade of Frozen Fury')), 'Blade of Frozen Fury');
check('un nom qui contient « # » plus loin reste entier', ctx.RoNoteDom.nameOf(link('Hat #1 Fan')), 'Hat #1 Fan');
check('notre propre pastille est ignorée', ctx.RoNoteDom.nameOf(link('Crimson Horns', { text: '2 145', rn: true })), 'Crimson Horns');

console.log('\nCharger deux fois de suite ne casse rien');
// Une navigation dans l'application monopage peut faire rejouer un script.
let again = null;
try {
  for (const f of files) vm.runInContext(src(f), ctx, { filename: f });
} catch (e) { again = String(e?.message || e); }
check('second chargement sans collision', again, null);

/* ----------------------- le pont page ↔ extension ----------------------- */

// hook.js tourne dans le monde MAIN, relay.js dans le monde isolé : le premier
// capte le jeton CSRF et les détails de trade que la page reçoit, le second
// les remet au service worker. Ce qui compte : le message ne vise QUE
// l'origine de la page (corrigé en v2.9.1), et le relais refuse tout ce qui
// ne vient pas d'elle.

const ORIGIN = 'https://www.roblox.com';
const flush = () => new Promise(r => setImmediate(r));

/** Un monde MAIN minimal : fetch, XMLHttpRequest, une balise meta, postMessage espionné. */
function mainWorld({ fetchImpl, meta = null } = {}) {
  const posted = [];
  class FakeXHR {
    open() {}
    setRequestHeader() {}
    send() {}
    addEventListener(type, fn) { this['on' + type] = fn; }
  }
  const ctx = vm.createContext({ console, JSON, Promise, String, Number, Array, Object, RegExp, Error });
  ctx.globalThis = ctx;
  ctx.window = ctx;
  ctx.location = { origin: ORIGIN, href: ORIGIN + '/trades' };
  ctx.fetch = fetchImpl;
  ctx.XMLHttpRequest = FakeXHR;
  ctx.document = {
    querySelector: (sel) => (sel === 'meta[name="csrf-token"]' && meta ? { content: meta } : null)
  };
  const heard = [];
  ctx.addEventListener = (type, fn) => { if (type === 'message') heard.push(fn); };
  ctx.postMessage = (data, targetOrigin) =>
    posted.push({ data: JSON.parse(JSON.stringify(data)), targetOrigin });
  vm.runInContext(src('hook.js'), ctx, { filename: 'hook.js' });
  return { ctx, posted, FakeXHR, say: (data) => Promise.all(heard.map(fn => fn({ source: vm.runInContext('window', ctx), data }))) };
}

console.log('\nhook.js : ce que la page laisse passer (monde MAIN)');
{
  const responses = {
    'https://trades.roblox.com/v1/trades/123': { offers: [], status: 'Open' },
    'https://trades.roblox.com/v1/trades/456': { message: 'pas un trade' },
    'https://catalog.roblox.com/v1/items/details': { data: [] }
  };
  const w = mainWorld({
    meta: 'jeton-meta',
    fetchImpl: async (url) => ({ ok: true, clone: () => ({ json: async () => responses[url] }) })
  });

  check('le jeton de la balise meta part au chargement',
    w.posted.map(p => p.data), [{ __ronote: 'csrf', token: 'jeton-meta' }]);

  const pageRes = await w.ctx.fetch('https://catalog.roblox.com/v1/items/details',
    { headers: { 'x-csrf-token': 'jeton-fetch' } });
  await w.ctx.fetch('https://catalog.roblox.com/v1/items/details',
    { headers: { get: (h) => (h === 'x-csrf-token' ? 'jeton-headers' : null) } });
  await w.ctx.fetch('https://trades.roblox.com/v1/trades/123');
  await w.ctx.fetch('https://trades.roblox.com/v1/trades/456');
  await flush(); await flush();

  check('la page reçoit toujours sa propre réponse', typeof pageRes?.clone, 'function');
  check('jeton lu dans les en-têtes d\'un fetch (objet simple ou Headers)',
    w.posted.filter(p => p.data.__ronote === 'csrf').map(p => p.data.token),
    ['jeton-meta', 'jeton-fetch', 'jeton-headers']);
  check('détail capté, et seulement s\'il ressemble à un trade',
    w.posted.filter(p => p.data.__ronote === 'trade-detail').map(p => p.data.tradeId), ['123']);

  const x = new w.FakeXHR();
  x.open('GET', 'https://trades.roblox.com/v2/trades/789');
  x.setRequestHeader('X-CSRF-TOKEN', 'jeton-xhr');
  x.send();
  Object.assign(x, { status: 200, responseType: '', responseText: JSON.stringify({ participantAOffer: {} }) });
  x.onload?.();

  check('XHR : jeton et détail captés aussi',
    w.posted.slice(-2).map(p => [p.data.__ronote, p.data.token || p.data.tradeId]),
    [['csrf', 'jeton-xhr'], ['trade-detail', '789']]);
  check('chaque message vise l\'origine de la page, jamais « * »',
    [...new Set(w.posted.map(p => p.targetOrigin))], [ORIGIN]);
}

console.log('\nhook.js : l\'éditeur d\'avatar (Next.js, morceaux Turbopack) empile jusqu\'à 10 accessoires');
{
  // La forme du module de Roblox (décembre 2026), en plus court : une table de types avec maxNumber,
  // addAssetToAvatar qui garde au plus maxNumber items par type, exportés par e.s([...], id).
  const factory = `e=>{"use strict";
    const b=[{id:8,name:"Hat",maxNumber:3},{id:41,name:"Hair Accessory",maxNumber:1},{id:11,name:"Shirt",maxNumber:1}];
    const I=id=>b.find(t=>t.id===id), N=n=>n==="Hat"||n==="Hair Accessory";
    e.s(["addAssetToAvatar",0,function(e,t){const r={},i=[];for(const a of [e,...t]){const k=a.assetType.id;
      r[k]=(r[k]||0);if(r[k]<I(k).maxNumber){r[k]++;i.push(a)}}return i},
      "getAssetTypeById",0,I,"isAccessoryType",0,N],271333)}`;
  const w = mainWorld();
  w.ctx.location = { origin: ORIGIN, href: ORIGIN + '/fr/my/avatar', pathname: '/fr/my/avatar' };
  Object.assign(w.ctx, { setTimeout, clearTimeout });
  vm.runInContext(src('hook.js'), w.ctx, { filename: 'hook.js' });
  const run = (code) => vm.runInContext(code, w.ctx);
  const other = run('globalThis.autre = e => { e.r = "intact" }');
  run(`(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push([null, 1, ${factory}, 2, autre])`);
  // le runtime : let H=globalThis.TURBOPACK; globalThis.TURBOPACK={push:F}; H.forEach(F)
  run('globalThis.recus=[];let H=globalThis.TURBOPACK;globalThis.TURBOPACK={push:c=>recus.push(c)};H.forEach(c=>recus.push(c))');
  run(`globalThis.TURBOPACK.push([null, 3, ${factory}])`);
  const load = (k) => run(`(() => { const x = {}; recus[${k}][2]({ s: (exp) => { x.add = exp[2]; x.type = exp[5]; } }); return x; })()`);
  const hat = (id) => ({ id, assetType: { id: 8, name: 'Hat' } });
  const hair = (id) => ({ id, assetType: { id: 41, name: 'Hair Accessory' } });
  const shirt = (id) => ({ id, assetType: { id: 11, name: 'Shirt' } });
  const ids = (l) => l.map(a => a.id);
  const avant = load(0), apres = load(1);
  const worn = [hat(1), hat(2), hat(3), shirt(9)];
  check('avant le runtime : un 4e chapeau garde les trois autres', ids(avant.add(hat(4), worn)), [4, 1, 2, 3, 9]);
  check('après le runtime : pareil', ids(apres.add(hat(4), worn)), [4, 1, 2, 3, 9]);
  check('un nouveau shirt remplace toujours l\'ancien', ids(avant.add(shirt(10), worn)), [10, 1, 2, 3]);
  const dix = [hat(11), hat(12), hat(13), hat(14), hat(15), hair(16), hat(17), hat(18), hat(19), hat(20)];
  check('au 11e accessoire, le plus ancien tombe (10 au total, la limite du serveur)',
    ids(avant.add(hat(21), dix)), [21, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  check('la limite de Roblox est remise après l\'appel', avant.type(8).maxNumber, 3);
  check('un autre module passe tel quel', run('recus[0][4]') === other, true);
  check('Array.isArray reste vrai pour le runtime', run('Array.isArray(H)'), true);
  check('un accessoire tombé est annoncé par son nom', w.posted.filter(p => p.data.__ronote === 'avatar-full').length, 1);

  // Retirer et annuler : par le contexte React de l'éditeur, relu à chaque ordre.
  let porte = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' }], refuse = false;
  const set = async (l) => { if (refuse) throw new Error('refusé'); porte = l; };
  const top = { stateNode: {} };
  Object.defineProperty(top.stateNode, 'current', { get: () => ({ child: { memoizedProps: { value: { currentlyWornAssetsList: porte } },
    child: { memoizedProps: { value: { setWearingAssets: set, removeAsset: (a) => set(porte.filter(x => x !== a)), wearAsset: (a) => set([a, ...porte]) } } } } }) });
  w.ctx.document.querySelector = (sel) => (sel === '.avatar-back' ? { __reactFiberx: { return: top } } : null);
  const edit = async (op, l, item) => { await w.say({ __ronote: 'avatar-edit', op, ids: l, item }); return [ids(porte), w.posted.at(-1).data.ok]; };
  check('retirer un item', await edit('remove', [2]), [[1, 3], true]);
  check('annuler le remet', await edit('undo'), [[1, 2, 3], true]);
  check('annuler deux fois : rien', await edit('undo'), [[1, 2, 3], false]);
  check('en retirer plusieurs d\'un coup', await edit('remove', [1, 3]), [[2], true]);
  check('un item pas porté : rien', await edit('remove', [99]), [[2], false]);
  check('mettre un item', await edit('wear', [7], { id: 7, name: 'G', type: 8 }), [[7, 2], true]);
  check('la réponse porte la tenue', w.posted.at(-1).data.worn.map(a => [a.id, a.assetType.id ?? 0]), [[7, 8], [2, 0]]);
  check('déjà porté : rien', await edit('wear', [7], { id: 7, name: 'G', type: 8 }), [[7, 2], false]);
  await Promise.all([edit('wear', [8], { id: 8, name: 'H', type: 8 }), edit('wear', [9], { id: 9, name: 'I', type: 8 })]);
  check('deux clics de suite : les deux sont mis', ids(porte), [9, 8, 7, 2]);
  await edit('remove', [7, 8, 9]);
  refuse = true;
  check('refusé par Roblox : le dit', await edit('remove', [2]), [[2], false]);
  w.ctx.document.querySelector = () => null;
  check('éditeur introuvable : le dit', await edit('undo'), [[2], false]);
  // L'aperçu 3D : dessin lancé au clic, l'éditeur prévenu une fois l'image prête, une tenue déjà vue rendue sans requête.
  {
    const calls = []; let ready = false, refus = 0;
    const rep = (j, status = 200, headers = {}) => new Response(JSON.stringify(j), { status, headers });
    const a = mainWorld({ fetchImpl: async (url, o = {}) => {
      const m = o.method || 'GET'; calls.push(m + ' ' + new URL(url).pathname);
      if (url.endsWith('/avatar/render')) {
        if (!o.headers['x-csrf-token']) return rep({}, 403, { 'x-csrf-token': 'jeton' });
        if (refus) return rep({}, refus);
        const n = JSON.parse(o.body).avatarDefinition.assets.length;
        return rep(ready ? { state: 'Completed', imageUrl: 'cdn/' + n } : { state: 'Pending' });
      }
      if (url.includes('avatar-3d')) return rep(calls.some(c => c.startsWith('PATCH')) ? { state: 'Pending' } : { state: 'Completed', imageUrl: 'cdn/depart' });
      return rep(m === 'GET' ? { avatarModel: { assets: [{ id: 1 }], bodyColors: {}, scales: {}, playerAvatarType: 'R15' } } : {});
    } });
    const delais = [];
    Object.assign(a.ctx, { URL, Response, Date, Map, Set, Math, clearTimeout, setTimeout: (fn, ms) => { delais.push(ms); return setTimeout(fn, ms / 50); },
      location: { origin: ORIGIN, href: ORIGIN + '/my/avatar', pathname: '/my/avatar' } });
    a.ctx.document.querySelector = (s) => (s === '.toggle-three-dee' ? { textContent: '2D' } : null);
    vm.runInContext(src('hook.js'), a.ctx, { filename: 'hook.js' });
    const T3 = 'https://thumbnails.roblox.com/v1/users/avatar-3d?userId=5', V4 = 'https://avatar.roblox.com/v4/avatar';
    const tick = (ms) => new Promise(r => setTimeout(r, ms));
    const save = (l) => a.ctx.fetch(V4, { method: 'PATCH', body: JSON.stringify({ avatarDefinition: { updateAvatarModel: { assets: l } } }) });
    vm.runInContext('globalThis.n=0;globalThis.set=f=>{n=f(n)};globalThis.redemande=()=>window.setTimeout(()=>{set(e=>e+1)},1e3)', a.ctx);
    const voir = async () => (await (await a.ctx.fetch(T3)).json()).imageUrl;
    await a.ctx.fetch(V4 + '?selectionTypes=1'); await tick(5); await voir(); await tick(5);
    save([{ id: 1 }, { id: 2 }]); a.ctx.redemande(); await tick(20);
    check('image pas prête : l\'éditeur garde l\'ancienne', a.ctx.n, 0);
    ready = true; await tick(150);
    check('image prête : il est prévenu', a.ctx.n, 1);
    calls.length = 0;
    check('son modèle est rendu sans requête', [await voir(), calls.length], ['cdn/2', 0]);
    save([{ id: 1 }]); a.ctx.redemande(); await tick(20);
    check('retour à la tenue du départ : immédiat, rien à dessiner', [a.ctx.n, await voir(), calls.filter(c => /render|3d/.test(c)).length], [2, 'cdn/depart', 0]);
    refus = 429; calls.length = 0;
    save([{ id: 1 }, { id: 7 }]); a.ctx.redemande(); await tick(300);
    check('refusé (429) : une seule demande, puis la pause', calls.filter(c => /render/.test(c)).length, 1);
    vm.runInContext('window.setTimeout(()=>{globalThis.autre=1},1000)', a.ctx);
    check('un autre délai de la page n\'est pas touché', delais.at(-1), 1000);
  }
  // Assembler une tenue avec les morceaux déjà vus : chaque accessoire est un triangle à sa hauteur (son numéro).
  {
    const rep = (j) => new Response(typeof j === 'string' ? j : JSON.stringify(j));
    const obj = (ids) => [...ids.map((id, i) => [`Handle${i + 1}`, id]), ['Player1', 0]].map(([g, y], i) =>
      `g ${g}\n\nv 0 ${y} 0 1 1 1 1 \nv 1 ${y} 0 1 1 1 1 \nv 0 ${y} 1 1 1 1 1 \n\nvn 0 1 0\nvn 0 1 0\nvn 0 1 0\n\nvt 0 0\nvt 0 1\nvt 1 0\n\nusemtl ${g}Mtl\nf ${[1, 2, 3].map(k => `${k + i * 3}/${k + i * 3}/${k + i * 3}`).join(' ')} \n`).join('');
    const mtl = (ids) => [...ids.map((id, i) => `newmtl Handle${i + 1}Mtl\nmap_Kd tex${id}\n`), 'newmtl Player1Mtl\nmap_Kd corps\n'].join('\n');
    // Ce que la 3D dessinerait : la texture et la hauteur de chaque face.
    const faces = (o, m) => { const v = [], out = []; let u = ''; for (const l of o.split('\n')) { const p = l.trim().split(/\s+/); if (p[0] === 'v') v.push(p[2]); if (p[0] === 'usemtl') u = p[1]; if (p[0] === 'f') out.push(m.split('newmtl ' + u + '\n')[1].split('\n')[0].slice(7) + '@' + new Set(p.slice(1).map(x => v[x.split('/')[0] - 1])).size + ':' + v[p[1].split('/')[0] - 1]); } return out.sort(); };
    let rendus = 0;
    const a = mainWorld({ fetchImpl: async (url, o = {}) => {
      if (url.endsWith('/avatar/render')) { rendus++; const l = JSON.parse(o.body).avatarDefinition.assets.map(x => x.id).filter(i => i !== 99).sort(); return rep({ state: 'Completed', imageUrl: 'https://t0.rbxcdn.com/J' + l.join('_') }); }
      const f = /rbxcdn\.com\/([JOM])([\d_]*)$/.exec(url);
      if (f) { const l = f[2].split('_').filter(Boolean).map(Number); return rep(f[1] === 'J' ? { obj: 'O' + f[2], mtl: 'M' + f[2], textures: [], camera: { position: { x: 0, y: 0, z: -16 - l.length } } } : f[1] === 'O' ? obj(l) : mtl(l)); }
      if (url.includes('avatar-3d')) return rep({ state: 'Completed', imageUrl: 'https://t0.rbxcdn.com/J11_12' });
      return rep((o.method || 'GET') === 'GET' ? { avatarModel: { assets: [{ id: 99, assetType: { id: 27 } }, { id: 11, assetType: { id: 8 } }, { id: 12, assetType: { id: 8 } }], bodyColors: {}, scales: {}, playerAvatarType: 'R15' } } : {});
    } });
    // Le contexte React de l'éditeur : il donne le type de chaque item porté.
    const worn = [11, 12, 13, 14].map(id => ({ id, assetType: { id: 8 } })), racine = { memoizedProps: { value: { setWearingAssets() {}, removeAsset() {} } }, child: { memoizedProps: { value: { currentlyWornAssetsList: worn } } } };
    racine.stateNode = { current: racine };
    Object.assign(a.ctx, { URL, Response, Date, Map, Set, Math, clearTimeout, setTimeout: (fn, ms) => setTimeout(fn, ms / 50), location: { origin: ORIGIN, href: ORIGIN + '/my/avatar', pathname: '/my/avatar' } });
    a.ctx.document.querySelector = (s) => (s === '.toggle-three-dee' ? { textContent: '2D' } : s === '.avatar-back' ? { __reactFiberX: racine } : null);
    vm.runInContext(src('hook.js'), a.ctx, { filename: 'hook.js' });
    vm.runInContext('globalThis.n=0;globalThis.set=f=>{n=f(n)};globalThis.redemande=()=>window.setTimeout(()=>{set(e=>e+1)},1e3)', a.ctx);
    const tick = (ms) => new Promise(r => setTimeout(r, ms)), V4 = 'https://avatar.roblox.com/v4/avatar', lire = async (u) => (await a.ctx.fetch(u)).text();
    const voir = async () => {
      const j = JSON.parse(await lire(JSON.parse(await lire('https://thumbnails.roblox.com/v1/users/avatar-3d?userId=5')).imageUrl));
      return faces(await lire('https://t3.rbxcdn.com/' + j.obj), await lire('https://t3.rbxcdn.com/' + j.mtl));
    };
    const porter = async (...ids) => { a.ctx.fetch(V4, { method: 'PATCH', body: JSON.stringify({ avatarDefinition: { updateAvatarModel: { assets: [99, ...ids].map(id => ({ id })) } } }) }); a.ctx.redemande(); await tick(120); };
    const attendu = (...ids) => ['corps@1:0', ...ids.map(i => `tex${i}@1:${i}`)].sort();
    await a.ctx.fetch(V4 + '?selectionTypes=1'); await tick(5); await a.ctx.fetch('https://thumbnails.roblox.com/v1/users/avatar-3d?userId=5'); await tick(120);
    await porter(11, 12, 13);
    check('accessoire jamais vu : dessiné par Roblox', [rendus, await voir()], [1, attendu(11, 12, 13)]);
    await porter(11, 12); await porter(11, 12, 14); await porter(12, 14);
    check('un autre, puis un item du départ enlevé : deux dessins de plus', rendus, 3);
    await porter(11, 12, 13, 14);
    check('les deux ensemble : assemblés ici, sans Roblox', [rendus, await voir()], [3, attendu(11, 12, 13, 14)]);
    await porter(12, 13);
    check('un en moins, un en plus : pareil', [rendus, await voir()], [3, attendu(12, 13)]);
    let suite = 'cassée';
    try { suite = await (await a.ctx.fetch(V4, { method: 'PATCH', body: 'pas du JSON' })).text(); } catch { /* le test le dit */ }
    check('un enregistrement de forme inconnue part quand même chez Roblox', suite, '{}');
  }
  const f = mainWorld({ fetchImpl: async () => ({ ok: true }) });
  await f.ctx.fetch('https://avatar.roblox.com/v4/avatar', { method: 'PATCH' });
  await f.ctx.fetch('https://avatar.roblox.com/v4/avatar');
  await flush();
  check('un enregistrement par fetch prévient l\'encart, une lecture non', f.posted.map(p => p.data.__ronote), ['avatar-changed']);
  const page = mainWorld();
  check('hors de /my/avatar : TURBOPACK n\'est pas touché', Object.getOwnPropertyDescriptor(page.ctx, 'TURBOPACK'), undefined);
}
console.log('\nsmooth.js : ce qui se précharge au survol');
{
  const ctx = tab();
  Object.assign(ctx, { URL, WeakSet, __rnSmoothTest: {} });
  ctx.location = { origin: 'https://www.roblox.com', href: 'https://www.roblox.com/fr/catalog', pathname: '/fr/catalog', search: '' };
  vm.runInContext(src('smooth.js'), ctx, { filename: 'smooth.js' });
  const go = (href, attrs = {}) => ctx.__rnSmoothTest.target({ href, target: '', hasAttribute: () => false, ...attrs });
  check('un item, un profil, un jeu, les trades : oui',
    ['/fr/catalog/1/X', '/users/12/profile', '/games/5/Y#z', '/trades'].map(p => go(p).replace('https://www.roblox.com', '')),
    ['/fr/catalog/1/X', '/users/12/profile', '/games/5/Y', '/trades']);
  check('déconnexion, connexion, achat, autre site, même page, nouvel onglet : non',
    [go('/logout'), go('/fr/login'), go('/upgrades/robux'), go('/gamesx/1'), go('https://evil.example/catalog/1'), go('/fr/catalog'), go('/games/6', { target: '_blank' })],
    ['', '', '', '', '', '', '']);
}
console.log('\nrelay.js : le relais n\'écoute que la page elle-même (monde isolé)');
{
  const sent = [];
  let onMessage = null;
  const ctx = tab();
  ctx.addEventListener = (type, fn) => { if (type === 'message') onMessage = fn; };
  ctx.chrome.runtime.sendMessage = async (m) => { sent.push(m); return {}; };
  ctx.document.querySelector = (sel) => (sel === 'meta[name="csrf-token"]' ? { content: 'jeton-meta' } : null);
  vm.runInContext(src('relay.js'), ctx, { filename: 'relay.js' });

  check('le jeton de la page part au chargement', sent.map(m => m.token), ['jeton-meta']);
  check('un écouteur de messages est posé', typeof onMessage, 'function');

  // La fenetre telle que le script la voit : depuis l'exterieur du bac a
  // sable, `ctx` n'est pas le meme objet que le `window` du script.
  const pageWindow = vm.runInContext('window', ctx);
  const deliver = (data, { origin = ORIGIN, source = pageWindow } = {}) => onMessage({ data, origin, source });
  sent.length = 0;
  deliver({ __ronote: 'csrf', token: 'jeton-page' });
  deliver({ __ronote: 'csrf', token: 'jeton-etranger' }, { origin: 'https://evil.example' });
  deliver({ __ronote: 'csrf', token: 'jeton-iframe' }, { source: {} });
  deliver({ __ronote: 'trade-detail', tradeId: '42', detail: { offers: [] } });
  deliver({ __ronote: 'autre', token: 'x' });
  deliver('pas un objet');

  check('seuls les messages de la page, depuis son origine, sont relayés',
    sent.map(m => [m.type, m.token || m.tradeId]),
    [['ronote:csrf', 'jeton-page'], ['ronote:captured-trade', '42']]);
}

console.log(`\n${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
