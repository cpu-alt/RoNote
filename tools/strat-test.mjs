// Test stratégique du Mass send, sur de vraies données : mon inventaire public, des joueurs pris dans les trade ads
// récentes de Rolimon's, les values Rolimon's du moment. Chaque stratégie (Projected flip Smart en value, en RAP,
// les deux ; habillé ; Free upgrade ; Projected mass) est calculée par le vrai moteur (common/mass.js planOffer),
// puis son bilan et ses meilleurs trades partent sur un webhook Discord. Rien n'est envoyé à aucun joueur.
//
// Usage : npm run strat [-- joueurs=15]. Réglages : variables d'environnement, ou le fichier `.strat-test.env` à la
// racine (ignoré par git, une ligne CLÉ=valeur) : RONOTE_TEST_USER (mon userId Roblox) et RONOTE_TEST_WEBHOOK (l'URL
// du webhook Discord : Paramètres du salon → Intégrations → Webhooks → Copier l'URL). Sans webhook, tout s'affiche
// dans la console.
import { readFileSync } from 'node:fs';
try {
  for (const l of readFileSync(new URL('../.strat-test.env', import.meta.url), 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*(RONOTE_TEST_\w+)\s*=\s*(.+?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch { /* pas de fichier : l'environnement seul */ }
globalThis.chrome = { storage: { local: { get: async () => ({}), set: async () => {} } }, runtime: {} };
const M = await import('../src/common/mass.js');
const { resolveItem } = await import('../src/common/analysis.js');
const { normalizeEntry } = await import('../src/common/roli.js');
const { simMessage, simNums, postHook, sgn, sgnPct } = await import('../src/common/mass-sims.js');

const ME = Number(process.env.RONOTE_TEST_USER), HOOK = process.env.RONOTE_TEST_WEBHOOK || '';
const PLAYERS = Number(process.argv[2]) || 15, TOP = 3;
if (!ME) { console.error('RONOTE_TEST_USER manquant (ton userId Roblox).'); process.exit(1); }

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function getJson(url, tries = 3) {
  for (let k = 0; ; k++) {
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (r.ok) return r.json();
    if (r.status === 403) return null;                    // inventaire privé
    if (k + 1 >= tries || (r.status !== 429 && r.status < 500)) throw new Error(`${r.status} ${url}`);
    await sleep(3000 * (k + 1));
  }
}

// Les values Rolimon's, au format du catalogue de l'extension (resolveItem).
const roli = await getJson('https://api.rolimons.com/items/v1/itemdetails');
const cat = { ready: true, assets: {}, bundles: {} };
for (const [id, d] of Object.entries(roli.items || {})) { const e = normalizeEntry(d); if (e) cat.assets[id] = e; }

/** Un inventaire public (collectibles v1), évalué comme le fait le moteur ; null s'il est privé. */
async function inventory(uid) {
  const out = [];
  let cursor = '';
  for (let page = 0; page < 10; page++) {
    const j = await getJson(`https://inventory.roblox.com/v1/users/${uid}/assets/collectibles?limit=100&sortOrder=Desc${cursor ? '&cursor=' + cursor : ''}`);
    if (!j) return null;
    for (const a of j.data || []) out.push(resolveItem({ id: String(a.userAssetId), assetId: a.assetId, name: a.name,
      recentAveragePrice: a.recentAveragePrice, serialNumber: a.serialNumber, onHold: a.isOnHold }, cat));
    cursor = j.nextPageCursor || '';
    if (!cursor) break;
    await sleep(400);
  }
  return out;
}

const mine = await inventory(ME);
if (!mine) { console.error('Ton inventaire est privé : rien à tester.'); process.exit(1); }
const projs = mine.filter(i => i.projected && !i.onHold && i.value > 0);

// Les joueurs : les auteurs des trade ads récentes, inventaire public, pas moi.
const ads = (await getJson('https://api.rolimons.com/tradeads/v2/getrecentads'))?.trade_ads || [];   // la v1 tait les annonces à bundle sans visage
const players = [];
for (const { player_id: uid, player_name: name } of ads) {
  if (players.length >= PLAYERS) break;
  if (uid === ME || players.some(p => p.id === uid)) continue;
  const items = await inventory(uid).catch(() => null);
  if (items?.length) players.push({ id: uid, name, items });
  await sleep(500);
}

const pfItems = (on) => projs.map(i => ({ uaid: i.uaid, name: i.name, value: i.value, rap: i.rap, projected: true, aim: 'smart', on }));
const SCENARIOS = [
  ['Projected flip · Smart en value', 'pflip', (g) => { g.items = pfItems('value'); }],
  ['Projected flip · Smart en RAP', 'pflip', (g) => { g.items = pfItems('rap'); }],
  ['Projected flip · Smart value et RAP', 'pflip', (g) => { g.items = pfItems('both'); }],
  ['Projected flip habillé · Smart en value', 'pflipDress', (g) => { g.items = pfItems('value'); }],
  ['Free upgrade', 'freeup', () => {}],
  ['Projected mass', 'projected', (g) => { g.items = projs.map(i => ({ uaid: i.uaid, name: i.name })); }]
];
const side = (list) => list.map(i => ({ n: i.name || '?', v: Number(i.value) || 0, r: Number(i.rap) || Number(i.value) || 0, p: i.projected ? 1 : undefined }));

const report = [];
for (const [label, tpl, fill] of SCENARIOS) {
  const flow = M.fromTemplate(tpl);
  fill(M.findBlock(flow, 'give'));
  const cfg = M.compileFlow(flow);
  const sims = [], skips = {};
  for (const p of players) {
    const plan = M.planOffer(mine, p.items, cfg);
    if (plan.skip) { skips[plan.skip] = (skips[plan.skip] || 0) + 1; continue; }
    sims.push({ uid: p.id, name: p.name, at: Date.now(), items: { give: side(plan.give), get: side(plan.get) } });
  }
  sims.sort((a, b) => simNums(b).dv - simNums(a).dv);
  report.push({ label, sims, skips });
}

const why = (s) => Object.entries(s).map(([k, n]) => `${n} ${M.SKIP_LABEL[k] || k}`).join(' · ') || '—';
const lines = report.map(r => {
  const tot = r.sims.reduce((a, e) => a + simNums(e).dv, 0), rap = r.sims.reduce((a, e) => a + simNums(e).dr, 0);
  return `**${r.label}** : ${r.sims.length}/${players.length} trades · toi ${sgn(tot)} V, ${sgn(rap)} RAP`
    + (r.sims.length ? ` · lui en moyenne ${sgnPct(r.sims.reduce((a, e) => a + simNums(e).theirRap, 0) / r.sims.length)} au RAP` : '')
    + `\n> écartés : ${why(r.skips)}`;
});
const head = `Mon inventaire : ${mine.length} items, ${projs.length} projected(s) · ${players.length} joueurs (trade ads Rolimon's récentes)`;
console.log(head + '\n\n' + lines.join('\n\n'));

if (HOOK) {
  const post = async (body) => { if (!(await postHook(HOOK, body))) throw new Error('Discord a refusé le message'); await sleep(1200); };
  await post({ username: 'RoNote', allowed_mentions: { parse: [] }, embeds: [{ title: 'Test stratégique du Mass send', color: 0x5b8cff,
    description: (head + '\n\n' + lines.join('\n\n')).slice(0, 4096), footer: { text: 'Rien n’est parti vers les joueurs' }, timestamp: new Date().toISOString() }] });
  for (const r of report) for (const e of r.sims.slice(0, TOP)) await post(simMessage(e, r.label));
  console.log('\nPosté sur Discord.');
}
