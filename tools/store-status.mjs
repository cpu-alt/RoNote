// L'état de RoNote sur les stores, en lecture seule : `gh workflow run stores.yml`, puis lire le journal.
// L'API publique de Mozilla ne montre que la version publiée ; avec les clés du compte, elle montre aussi
// celles qui attendent leur validation. Rien n'est envoyé ni modifié.
import { createHmac, randomUUID } from 'node:crypto';

const { AMO_JWT_ISSUER: iss, AMO_JWT_SECRET: secret } = process.env;
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
function jwt() {
  const iat = Math.floor(Date.now() / 1000), body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss, jti: randomUUID(), iat, exp: iat + 60 })}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}
async function amo(path) {
  const r = await fetch(`https://addons.mozilla.org/api/v5/addons/${path}`, { headers: { Authorization: `JWT ${jwt()}` } });
  if (!r.ok) throw new Error(`Mozilla ${path} : HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

if (!iss || !secret) throw new Error('AMO_JWT_ISSUER et AMO_JWT_SECRET manquants');
const addon = await amo('addon/ronote/');
console.log(`Firefox : add-on ${addon.status}, publié ${addon.current_version?.version ?? 'aucune version'}, désactivé : ${addon.is_disabled}`);
const { results } = await amo('addon/ronote/versions/?filter=all_with_unlisted&page_size=25');
for (const v of results) {
  console.log(`  ${v.version.padEnd(9)} ${v.channel.padEnd(8)} ${v.file.status.padEnd(11)} envoyée ${v.file.created.slice(0, 16)}  validée ${v.reviewed?.slice(0, 16) ?? '-'}  sources : ${v.source ? 'oui' : 'non'}  Firefox ${v.compatibility?.firefox?.min ?? '?'}+`);
}
