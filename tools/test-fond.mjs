// L'image de fond partagée entre la page Roblox et la barre latérale (src/content/page-bg.js) : elle ne bouge ni à l'ouverture ni à la fermeture.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert';

const vars = {}, on = {}, sent = [];
let now = 0, timers = [], connect;
const el = () => ({ dataset: {}, style: { setProperty: (k, v) => { vars[k] = v; }, removeProperty: (k) => { delete vars[k]; } }, isConnected: true, append() {}, remove() {}, textContent: '',
  classList: { contains: () => false } });
const event = () => { const f = []; return { addListener: (x) => f.push(x), fire: (...a) => f.forEach(x => x(...a)) }; };
const ctx = { console, Math, Number, Object, innerWidth: 1900, innerHeight: 900, outerWidth: 1916, outerHeight: 1000, devicePixelRatio: 1,
  addEventListener: (k, f) => { on[k] = f; }, setTimeout: (f, ms) => timers.push({ f, at: now + ms }), clearTimeout: (id) => { if (id) timers[id - 1] = null; },
  getComputedStyle: () => ({ backgroundColor: 'rgb(25, 27, 29)' }), MutationObserver: class { observe() {} },
  rnBackdrop: { picture: Boolean, photo: () => '', legible: (s) => s } };
ctx.document = { documentElement: el(), body: el(), head: el(), readyState: 'complete', visibilityState: 'visible', createElement: el, addEventListener() {} };
ctx.chrome = { runtime: { id: 'x', sendMessage: async (m) => sent.push(m.type), onConnect: { addListener: (f) => { connect = f; } } },
  storage: { onChanged: event(), local: { get: async () => ({ pageBgImage: 'img', settings: {}, robloxVeil: '25,27,29' }), set: async () => {} } } };
ctx.globalThis = ctx;
vm.runInNewContext(readFileSync(new URL('../src/content/page-bg.js', import.meta.url), 'utf8'), ctx);
await new Promise(r => setImmediate(r));

const wait = (ms) => { now += ms; timers.forEach((t, i) => { if (t && t.at <= now) { timers[i] = null; t.f(); } }); };
const size = (w, more = {}) => { Object.assign(ctx, { innerWidth: w }, more); on.resize(); };
const panel = () => { const p = { name: 'ronote-beside', got: [], onMessage: event(), onDisconnect: event(), postMessage: (m) => p.got.push(m) }; connect(p); return p; };

assert.equal(vars['--rn-bw'], '1900px'); assert.deepEqual(sent, ['ronote:beside']);
// Ouverture : la barre se présente avant que la page ait fini de rétrécir.
let p = panel();
p.onMessage.fire({ w: 400, h: 860, left: false, asked: false });
assert.equal(p.got[0].w, 1900, 'la barre reçoit tout de suite la taille en place');
size(1700); size(1484); wait(5000);
assert.equal(vars['--rn-bw'], '1900px', "l'ouverture ne bouge pas l'image");
assert.equal(p.got.at(-1).rest, 8, 'ce que le navigateur garde à droite de la barre');
// Élargie : ce que l'une prend, l'autre le perd.
size(1384); p.onMessage.fire({ w: 500, h: 860 }); wait(5000);
assert.equal(vars['--rn-bw'], '1900px');
// La fenêtre change de taille : on suit sans attendre.
size(1000, { outerWidth: 1532 }); assert.equal(vars['--rn-bw'], '1508px');
size(1384, { outerWidth: 1916 }); assert.equal(vars['--rn-bw'], '1892px');
// Fermeture : la page grandit d'abord, le fil casse ensuite.
size(1900); wait(300); p.onDisconnect.fire(); wait(5000);
assert.equal(vars['--rn-bw'], '1892px', 'moins de 24 px : on ne touche à rien');
// Un onglet qui se charge à côté d'une barre ouverte reprend la taille qu'elle affiche.
size(1484, { outerWidth: 1917 }); p = panel(); p.onMessage.fire({ w: 400, h: 860, whole: { w: 1904, h: 900 }, asked: true });
assert.equal(vars['--rn-bw'], '1904px');
// Zoom de la page : la même image, dite en pixels de la page.
size(742, { devicePixelRatio: 2, innerHeight: 450 }); assert.equal(vars['--rn-bw'], '946px');
console.log('Fond partagé : ouverture, largeur, fermeture, nouvel onglet et zoom : OK');
