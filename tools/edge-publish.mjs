// Envoie un zip sur Edge Add-ons et le soumet à la review : node tools/edge-publish.mjs dist/ronote-chrome-v2.23.0.zip
// Variables : EDGE_PRODUCT_ID, EDGE_CLIENT_ID, EDGE_API_KEY (docs/publication-edge.md). L'API ne sait que mettre à jour une fiche existante.
import { readFileSync } from 'node:fs';

const { EDGE_PRODUCT_ID: product, EDGE_CLIENT_ID: client, EDGE_API_KEY: key } = process.env;
const root = `${process.env.EDGE_API || 'https://api.addons.microsoftedge.microsoft.com'}/v1/products/${product}/submissions`;
const pause = Number(process.env.EDGE_PAUSE_MS || 5000);
// Microsoft veut des notes à chaque envoi, 2 000 caractères au plus.
const notes = readFileSync(new URL('../docs/notes-reviewer-edge.txt', import.meta.url), 'utf8').trim();
const headers = { Authorization: `ApiKey ${key}`, 'X-ClientID': client };

async function call(what, url, init = {}) {
  const r = await fetch(url, { ...init, headers: { ...headers, ...init.headers } });
  if (r.status === 401 || r.status === 403) throw new Error(`${what} : clé refusée (${r.status}). Elle a sans doute expiré : en créer une dans Partner Center › Publish API, puis mettre à jour EDGE_API_KEY.`);
  if (!r.ok) throw new Error(`${what} : ${r.status} ${(await r.text()).slice(0, 500)}`);
  return r;
}

/** Lance une opération, puis attend sa fin : Microsoft répond 202 avec son id dans `Location`. */
async function run(what, url, operations, init) {
  const id = (await call(what, url, { method: 'POST', ...init })).headers.get('location')?.split('/').pop();
  if (!id) throw new Error(`${what} : pas d'identifiant d'opération dans la réponse.`);
  for (let i = 0; i < 60; i++) {
    const s = await (await call(what, `${operations}/${id}`)).json();
    if (s.status === 'Succeeded') return console.log(`${what} : fait.`);
    if (s.status === 'Failed') throw new Error(`${what} : ${s.errorCode || ''} ${s.message || ''} ${JSON.stringify(s.errors || [])}`);
    await new Promise(r => setTimeout(r, pause));
  }
  throw new Error(`${what} : toujours en cours, à vérifier dans Partner Center.`);
}

try {
  if (!product || !client || !key || !process.argv[2]) throw new Error('Il manque EDGE_PRODUCT_ID, EDGE_CLIENT_ID, EDGE_API_KEY ou le chemin du zip.');
  await run('Envoi du paquet', `${root}/draft/package`, `${root}/draft/package/operations`,
    { body: readFileSync(process.argv[2]), headers: { 'Content-Type': 'application/zip' } });
  await run('Soumission', root, `${root}/operations`,
    { body: JSON.stringify({ notes }), headers: { 'Content-Type': 'application/json' } });
} catch (e) {
  console.error(`::error::Edge Add-ons, ${e.message}`);
  process.exitCode = 1;
}
