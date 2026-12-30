// Test de vitesse : charge l'extension dans un Chrome neuf et mesure, par profil CPU, ce que coûte chaque fichier.
// Usage : node tools/speed.mjs [dossier=dist/chrome] [passages=5] [--only=pages,repos,trades,web] [--json=fichier]
//   pages  : ouverture du popup, des réglages, de Mass send        repos : ce que chaque thème consomme sans qu'on touche à rien
//   trades : la page de trades (banc demo-trade, code de src/)     web   : pages publiques de Roblox, sans compte
// Une partie à la fois sur la machine : deux mesures en même temps se faussent.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2), opts = args.filter(a => a.startsWith('--')), pos = args.filter(a => !a.startsWith('--'));
const DIR = resolve(pos[0] || 'dist/chrome'), RUNS = Number(pos[1]) || 5;
const ONLY = opts.find(o => o.startsWith('--only='))?.slice(7).split(',');
const wants = (part) => !ONLY || ONLY.includes(part);
const JSON_OUT = opts.find(o => o.startsWith('--json='))?.slice(7);
const CHROME = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
if (!CHROME) { console.error('Chrome introuvable : donne son chemin dans CHROME.'); process.exit(2); }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

const profile = mkdtempSync(join(tmpdir(), 'ronote-speed-'));
// Extensions.loadUnpacked n'existe que par le tube, pas par le port de débogage.
const chrome = spawn(CHROME, ['--headless=new', '--no-first-run', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging',
  `--user-data-dir=${profile}`, '--window-size=1400,900', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const wait = new Map(), events = new Set();
let seq = 0, buf = '';
chrome.stdio[4].setEncoding('utf8');
chrome.stdio[4].on('data', (d) => {
  buf += d;
  for (let i; (i = buf.indexOf('\0')) >= 0;) {
    const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
    if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w?.ko(new Error(m.error.message)) : w?.ok(m.result); } else for (const f of events) f(m);
  }
});
const cdp = (method, params = {}, sessionId) => new Promise((ok, ko) => {
  const id = ++seq; wait.set(id, { ok, ko });
  setTimeout(() => { if (wait.delete(id)) ko(new Error(`${method} : sans réponse`)); }, 30e3).unref();
  chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
});
const once = (method, session, ms) => new Promise((ok) => {
  const f = (m) => { if (m.method === method && m.sessionId === session) { events.delete(f); ok(true); } };
  events.add(f); setTimeout(() => { events.delete(f); ok(false); }, ms);
});

/** Temps propre (ms) par fichier de l'extension, et le total de la page. */
function byFile(prof, root) {
  const nodes = new Map(prof.nodes.map(n => [n.id, n])), out = {};
  prof.samples.forEach((s, i) => {
    const url = nodes.get(s)?.callFrame.url || '';
    if (url.startsWith(root)) { const f = url.slice(root.length).split('?')[0]; out[f] = (out[f] || 0) + prof.timeDeltas[i] / 1000; }
  });
  return out;
}
async function open(url, settle) {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  await Promise.all([cdp('Page.enable', {}, s), cdp('Performance.enable', {}, s), cdp('Profiler.enable', {}, s)]);
  await cdp('Profiler.setSamplingInterval', { interval: 200 }, s);
  await cdp('Profiler.start', {}, s);
  const loaded = once('Page.loadEventFired', s, 5e3);
  await cdp('Page.navigate', { url }, s);
  await loaded; await sleep(settle);
  return { s, close: () => cdp('Target.closeTarget', { targetId }) };
}
const metrics = async (s) => Object.fromEntries((await cdp('Performance.getMetrics', {}, s)).metrics.map(x => [x.name, x.value]));
const evaluate = async (s, expression) => (await cdp('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression }, s)).result.value;
async function visit(url, root, settle) {
  const { s, close } = await open(url, settle);
  const files = byFile((await cdp('Profiler.stop', {}, s)).profile, root), m = await metrics(s);
  const nav = await evaluate(s, `({ready:performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd||0,paint:performance.getEntriesByName('first-contentful-paint')[0]?.startTime||0,title:document.title})`);
  await close();
  return { ...nav, script: m.ScriptDuration * 1000, task: m.TaskDuration * 1000, heap: m.JSHeapUsedSize / 1048576, files };
}
const round = (v) => Math.round(v * 10) / 10;
function show(name, runs) {
  const files = {};
  for (const f of new Set(runs.flatMap(r => Object.keys(r.files)))) files[f] = median(runs.map(r => r.files[f] || 0));
  const out = { ronote: round(median(runs.map(r => Object.values(r.files).reduce((a, b) => a + b, 0)))) };
  for (const k of Object.keys(runs[0])) if (typeof runs[0][k] === 'number') out[k] = round(median(runs.map(r => r[k])));
  if (runs[0].title) out.title = runs[0].title;
  out.files = Object.entries(files).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([f, v]) => `${f} ${v.toFixed(1)}`);
  report[name] = out; console.log(name.padEnd(17), JSON.stringify(out));
}

const report = {};
try {
  const { id } = await cdp('Extensions.loadUnpacked', { path: DIR });
  await sleep(1500);
  const ext = `chrome-extension://${id}/`, web = 'https://www.roblox.com/';
  const each = async (list, runs) => { for (const [name, url, root, settle] of list) { const all = []; for (let i = 0; i < runs; i++) all.push(await visit(url, root, settle)); show(name, all); } };
  if (wants('pages')) await each([['popup', ext + 'popup/popup.html', ext, 700], ['options', ext + 'options/options.html', ext, 700], ['mass send', ext + 'mass/mass.html', ext, 900]], RUNS);
  // Au repos : 2 s sans rien toucher, une fois la page posée. `task` = ms de travail par seconde.
  if (wants('repos')) for (const [skin, page] of [['neuronal', 'popup'], ['neuronal', 'options'], ...['classic', 'glass', 'void', 'neko', 'y2017', 'retro'].map(s => [s, 'popup'])]) {
    const w = await open(ext + 'popup/popup.html', 100);
    await evaluate(w.s, `chrome.storage.local.get('settings').then(g => chrome.storage.local.set({ settings: { ...g.settings, uiTheme: '${skin}' } }))`); await w.close();
    const { s, close } = await open(`${ext}${page}/${page}.html`, 1500);
    await cdp('Profiler.stop', {}, s); await cdp('Profiler.start', {}, s);
    const a = await metrics(s); await sleep(2000); const b = await metrics(s);
    show(`repos ${skin} ${page}`, [{ task: (b.TaskDuration - a.TaskDuration) * 500, files: byFile((await cdp('Profiler.stop', {}, s)).profile, ext) }]);
    await close();
  }
  if (wants('trades')) {
    const server = spawn('python', [join(import.meta.dirname, 'serve.py'), '8794'], { stdio: 'ignore' }), root = 'http://127.0.0.1:8794/src/';
    try {
      await sleep(800);
      const all = [];
      for (let i = 0; i < Math.min(RUNS, 3); i++) {
        const { s, close } = await open('http://127.0.0.1:8794/tools/preview/demo-trade.html', 3000);
        await cdp('Profiler.stop', {}, s); await cdp('Profiler.start', {}, s);
        const a = await metrics(s);
        // Quatre trades ouverts à la suite, comme quand on trie ses offres.
        const rows = await evaluate(s, `(async () => { let n = 0; for (const r of [...document.querySelectorAll('.trade-row')].slice(1, 5)) { (r.querySelector('button') || r).click(); n++; await new Promise(k => setTimeout(k, 700)); } return n; })()`);
        const b = await metrics(s);
        all.push({ rows, task: (b.TaskDuration - a.TaskDuration) * 1000, layout: (b.LayoutDuration + b.RecalcStyleDuration - a.LayoutDuration - a.RecalcStyleDuration) * 1000, files: byFile((await cdp('Profiler.stop', {}, s)).profile, root) });
        await close();
      }
      show('4 trades ouverts', all);
    } finally { server.kill(); }
  }
  if (wants('web')) await each([['roblox accueil', web, ext, 1200], ['roblox catalogue', web + 'catalog', ext, 1200], ['roblox item', web + 'catalog/1365767/Valkyrie-Helm', ext, 1200], ['roblox jeu', web + 'games/920587237/Adopt-Me', ext, 1200]], Math.min(RUNS, 3));
  if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(report, null, 1));
} finally {
  chrome.kill(); await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier */ }
}
process.exit(0);
