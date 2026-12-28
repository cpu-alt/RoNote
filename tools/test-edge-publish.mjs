// tools/edge-publish.mjs contre un faux serveur Microsoft : ordre des appels, en-têtes, refus et clé expirée.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import assert from 'node:assert';

const zip = fileURLToPath(new URL('../package.json', import.meta.url));   // n'importe quel fichier : le faux serveur ne l'ouvre pas
assert.ok(readFileSync(new URL('../docs/notes-reviewer-edge.txt', import.meta.url), 'utf8').length < 2000, 'notes trop longues pour Microsoft');
let seen, mode, polls;
const server = createServer((q, r) => {
  let size = 0;
  q.on('data', d => { size += d.length; }).on('end', () => {
    seen.push(`${q.method} ${q.url}`);
    if (mode === 'key') { r.writeHead(401); return r.end(); }
    assert.equal(q.headers.authorization, 'ApiKey k'); assert.equal(q.headers['x-clientid'], 'c');
    if (q.method === 'POST') { assert.ok(size > 0); r.writeHead(202, { Location: 'op1' }); return r.end(); }
    const publish = !q.url.includes('/package/');
    r.end(JSON.stringify(!publish && polls++ === 0 ? { status: 'InProgress' } : publish && mode === 'refused' ? { status: 'Failed', errorCode: 'InProgressSubmission', message: 'x' } : { status: 'Succeeded' }));
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const go = (m) => new Promise(done => {
  seen = []; mode = m; polls = 0;
  const c = spawn(process.execPath, [fileURLToPath(new URL('edge-publish.mjs', import.meta.url)), zip],
    { env: { ...process.env, EDGE_API: `http://127.0.0.1:${server.address().port}`, EDGE_PAUSE_MS: '5', EDGE_PRODUCT_ID: 'p', EDGE_CLIENT_ID: 'c', EDGE_API_KEY: 'k' } });
  let out = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); c.on('close', code => done({ code, out }));
});
const base = '/v1/products/p/submissions';
let r = await go('ok');
assert.equal(r.code, 0, r.out);
assert.deepEqual(seen, [`POST ${base}/draft/package`, `GET ${base}/draft/package/operations/op1`, `GET ${base}/draft/package/operations/op1`, `POST ${base}`, `GET ${base}/operations/op1`]);
r = await go('refused'); assert.equal(r.code, 1); assert.match(r.out, /InProgressSubmission/);
r = await go('key'); assert.equal(r.code, 1); assert.match(r.out, /expiré/); assert.equal(seen.length, 1);
server.close();
console.log('Edge Add-ons : envoi, soumission, refus et clé expirée : OK');
