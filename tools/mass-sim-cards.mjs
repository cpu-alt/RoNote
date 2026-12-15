// Banc du Mass send, série 3 : la carte PNG postée sur Discord à chaque trade simulé.
// Dessine la VRAIE carte (background/sim-card.js) dans Chrome sans fenêtre, avec les vraies vignettes Roblox,
// sur les trades simulés des séries 1 et 2 (rapports de .mass-sim-cache/) et sur des cas limites fabriqués
// (4 contre 4, noms très longs, emoji, @everyone, vignettes absentes, gros chiffres, perte). Contrôle chaque image
// (PNG valide, dimensions, poids sous la limite Discord), puis la poste sur le webhook de test, comme l'extension.
// Rien n'est envoyé à Roblox : seules des lectures publiques de vignettes, et le webhook.
// Usage : node tools/mass-sim-cards.mjs [sans-discord]
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

try {
  for (const l of readFileSync(new URL('../.strat-test.env', import.meta.url), 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*(RONOTE_TEST_\w+)\s*=\s*(.+?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch { /* l'environnement seul */ }
const HOOK = process.argv.includes('sans-discord') ? '' : (process.env.RONOTE_TEST_WEBHOOK || '');
globalThis.chrome = { storage: { local: { get: async () => ({}), set: async () => {} } }, runtime: {} };
const { simMessage, postHook } = await import('../src/common/mass-sims.js');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const CACHE = new URL('../.mass-sim-cache/', import.meta.url);
const OUT = new URL('cartes/', CACHE);
if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });

/* Les trades : ceux des rapports, plus les cas limites. */
const reports = ['report.json', 'report-2.json'].map(f => { try { return JSON.parse(readFileSync(new URL(f, CACHE), 'utf8')); } catch { return null; } }).filter(Boolean);
if (!reports.length) { console.error('Pas de rapport : lance d’abord npm run mass-sim.'); process.exit(1); }
const real = [];
for (const r of reports) for (const res of r.results) for (const e of (res.entries || []).slice(0, 2)) real.push({ label: res.name, e });
const pick = [];
const sizes = new Set();
for (const x of real) {                       // des tailles différentes d'abord, puis quelques autres
  const k = `${x.e.items.give.length}x${x.e.items.get.length}`;
  if (!sizes.has(k)) { sizes.add(k); pick.push(x); }
}
for (const x of real) if (pick.length < 14 && !pick.includes(x)) pick.push(x);

const big = (n, v, r, extra = {}) => ({ n, v, r, ...extra });
const EDGE = [
  ['Cas limite · 4 contre 4, gros chiffres', { uid: 1, name: 'Builderman', items: {
    give: [big('Dominus Frigidus', 12_500_000, 11_900_000), big('Violet Valkyrie', 1_350_000, 1_200_000), big('Sparkle Time Fedora', 2_400_000, 2_300_000), big('Clockwork’s Shades', 160_000, 150_000)],
    get: [big('Dominus Empyreus', 18_000_000, 17_400_000), big('Red Sparkle Time Fedora', 800_000, 760_000), big('Purple Sparkle Time Fedora', 640_000, 600_000), big('Midnight Shades', 48_000, 45_000, { p: 1 })] } }],
  ['Cas limite · noms très longs, emoji, @everyone', { uid: 2, name: '@everyone 🎉 un pseudo vraiment très très long qui ne tient pas', items: {
    give: [big('Unbelievably Long Limited Hat Name That Never Ends In Any Layout Whatsoever', 12_000, 11_000)],
    get: [big('🔥 Fire 🔥 Emoji Hat', 13_000, 12_500), big('@here **gras** `code` _ital_', 900, 870)] } }],
  ['Cas limite · vignettes absentes', { uid: 3, name: 'Sans vignettes', items: {
    give: [big('Item inconnu A', 5_000, 4_800)], get: [big('Item inconnu B', 5_600, 5_500), big('Item inconnu C', 400, 380)] } }],
  ['Cas limite · perte nette et value nulle', { uid: 4, name: 'Perte', items: {
    give: [big('Gros item', 50_000, 48_000)], get: [big('Petit item', 0, 3_000)] } }],
  ['Cas limite · 1 contre 1, chiffres égaux', { uid: 5, name: 'Égal', items: { give: [big('A', 1_000, 1_000)], get: [big('B', 1_000, 1_000)] } }]
].map(([label, e]) => ({ label, e: { ...e, at: Date.now() }, edge: true }));

/* Les vignettes, comme le service worker (catalogue de vignettes Roblox, lecture publique). */
async function thumbs(list) {
  const ids = list.map(i => i.b ? null : Number(i.l || i.a) || null);
  const want = [...new Set(ids.filter(Boolean))];
  const map = new Map();
  if (want.length) {
    const r = await fetch(`https://thumbnails.roblox.com/v1/assets?assetIds=${want.join(',')}&size=110x110&format=Png&isCircular=false`).then(r => r.json()).catch(() => null);
    for (const t of r?.data || []) if (t.state === 'Completed') map.set(t.targetId, t.imageUrl);
  }
  const bundles = [...new Set(list.map(i => Number(i.b) || null).filter(Boolean))];
  if (bundles.length) {
    const r = await fetch(`https://thumbnails.roblox.com/v1/bundles/thumbnails?bundleIds=${bundles.join(',')}&size=150x150&format=Png&isCircular=false`).then(r => r.json()).catch(() => null);
    for (const t of r?.data || []) if (t.state === 'Completed') map.set('b' + t.targetId, t.imageUrl);
  }
  return list.map((i, k) => (i.b ? map.get('b' + Number(i.b)) : map.get(ids[k])) || null);
}

/* Chrome sans fenêtre, la page du banc. */
const PORT = 8794;
const CHROME = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
const profile = mkdtempSync(join(tmpdir(), 'ronote-cards-'));
const server = spawn('python', [fileURLToPath(new URL('./serve.py', import.meta.url)), String(PORT)], { stdio: 'ignore' });
await sleep(600);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0',
  `--user-data-dir=${profile}`, `http://127.0.0.1:${PORT}/tools/mass-sim-card.html`], { stdio: 'ignore' });

const problems = [];
let posted = 0;
try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  const debug = readFileSync(portFile, 'utf8').split('\n')[0];
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    page = (await fetch(`http://127.0.0.1:${debug}/json`).then(r => r.json())).find(p => p.url.includes('mass-sim-card.html'));
    if (!page) await sleep(100);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
  let id = 0;
  const evaluate = (expression) => new Promise(ok => {
    const mine = ++id;
    const on = (e) => { const m = JSON.parse(e.data); if (m.id === mine) { ws.removeEventListener('message', on); ok(m.result); } };
    ws.addEventListener('message', on);
    ws.send(JSON.stringify({ id: mine, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  for (let i = 0; i < 100 && (await evaluate('document.title'))?.result?.value !== 'prêt'; i++) await sleep(100);

  const all = [...pick, ...EDGE];
  console.log(`${all.length} cartes : ${pick.length} trades simulés des séries 1 et 2, ${EDGE.length} cas limites.`);
  for (const [k, x] of all.entries()) {
    const urls = x.edge && x.label.includes('absentes') ? { give: [], get: [] }
      : { give: await thumbs(x.e.items.give), get: await thumbs(x.e.items.get) };
    const res = await evaluate(`draw(${JSON.stringify(JSON.stringify({ e: x.e, name: x.label, urls }))})`);
    const raw = res?.result?.value;
    if (!raw) { problems.push(`${x.label} : dessin raté (${res?.exceptionDetails?.exception?.description || 'rien'})`); continue; }
    const { b64, w, h, type } = JSON.parse(raw);
    const buf = Buffer.from(b64, 'base64');
    const bad = [];
    if (type !== 'image/png' || buf.subarray(1, 4).toString() !== 'PNG') bad.push('pas un PNG');
    if (w !== 2000) bad.push(`largeur ${w}`);
    const rows = Math.max(x.e.items.give.length, x.e.items.get.length);
    if (h !== (150 + 36 + rows * 80 + 50 + 170 + 56) * 2) bad.push(`hauteur ${h} pour ${rows} ligne(s)`);
    if (buf.length > 8 * 1024 * 1024) bad.push(`${Math.round(buf.length / 1024)} Ko : trop lourd pour Discord`);
    const thumbsFound = [...urls.give, ...urls.get].filter(Boolean).length;
    const file = new URL(`carte-${String(k + 1).padStart(2, '0')}.png`, OUT);
    writeFileSync(file, buf);
    const body = simMessage(x.e, x.label, true);
    if (JSON.stringify(body.allowed_mentions) !== '{"parse":[]}') bad.push('mentions Discord pas coupées');
    for (const b of bad) problems.push(`${x.label} : ${b}`);
    console.log(`${bad.length ? '✗' : '✓'} ${x.label} · ${x.e.items.give.length} contre ${x.e.items.get.length} · ${w}×${h} · ${Math.round(buf.length / 1024)} Ko · ${thumbsFound} vignette(s)`);
    if (HOOK) {
      await sleep(1200);
      const ok = await postHook(HOOK, body, fetch, new Blob([buf], { type: 'image/png' }));
      if (ok) posted++; else problems.push(`${x.label} : Discord a refusé la carte`);
    }
  }
  ws.close();
} finally {
  chrome.kill(); server.kill();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
}
const verdict = problems.length ? `⚠️ ${problems.length} problème(s)` : '✅ Toutes les cartes sont conformes';
console.log(`\n${verdict} · ${posted} postée(s) sur Discord${problems.length ? '\n' + problems.join('\n') : ''}`);
if (HOOK) await postHook(HOOK, { username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: '🧪 Banc du Mass send · série 3 : cartes PNG',
  color: problems.length ? 0xf0565e : 0x3fbf7f, description: `${verdict} · ${posted} carte(s) postée(s)\n${problems.join('\n')}`.slice(0, 4000) }] });
process.exit(problems.length ? 1 : 0);
