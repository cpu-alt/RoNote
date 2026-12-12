// Lance tools/selftest.html dans Chrome sans fenêtre et rend le résultat : code de sortie 0 si tout passe.
// En temps réel (pas de --virtual-time-budget, qui faisait tomber le délai du test MP4 avant le décodage).
// Usage : node tools/selftest-run.mjs   (CHROME=chemin pour un autre navigateur Chromium)
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 8793;
const CHROME = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
if (!CHROME) { console.error('Chrome introuvable : donne son chemin dans CHROME.'); process.exit(2); }

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'ronote-selftest-'));
const server = spawn('python', [fileURLToPath(new URL('./serve.py', import.meta.url)), String(PORT)], { stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0',
  `--user-data-dir=${profile}`, `http://127.0.0.1:${PORT}/tools/selftest.html`], { stdio: 'ignore' });

let code = 2;
try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  const debug = readFileSync(portFile, 'utf8').split('\n')[0];
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    page = (await fetch(`http://127.0.0.1:${debug}/json`).then(r => r.json())).find(p => p.url.includes('selftest.html'));
    if (!page) await sleep(100);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
  let id = 0;
  const evaluate = (expression) => new Promise(ok => {
    const mine = ++id;
    const on = (e) => { const m = JSON.parse(e.data); if (m.id === mine) { ws.removeEventListener('message', on); ok(m.result?.result?.value); } };
    ws.addEventListener('message', on);
    ws.send(JSON.stringify({ id: mine, method: 'Runtime.evaluate', params: { expression } }));
  });
  let title = '';
  for (let i = 0; i < 240 && !/^(OK|KO) /.test(title); i++) { await sleep(500); title = await evaluate('document.title') || ''; }
  const lines = String(await evaluate('document.body.innerText')).split('\n').map(l => l.trim());
  lines.forEach((l, i) => { if (/^[✗✘]|ERREUR FATALE/.test(l)) console.log(lines.slice(i, i + 3).join('\n')); });
  console.log(title || 'Pas de résultat au bout de 2 minutes.');
  code = title.startsWith('OK ') ? 0 : 1;
  ws.close();
} finally {
  chrome.kill(); server.kill();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome tient encore un fichier : le dossier temporaire reste */ }
}
process.exit(code);
