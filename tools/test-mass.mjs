// Tests du mass send : l'assemblage des blocs (common/mass.js), le calcul d'une offre dans la
// fourchette de profit, et l'envoi (background/mass.js) : un trade par tour, les joueurs déjà
// contactés sautés, pause sur 429 et sur la vérification en deux étapes, l'aperçu n'envoie rien.
// Aucun réseau : les dépendances sont simulées. Usage : node tools/test-mass.mjs
const store = new Map();
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const alarms = new Map();
globalThis.chrome = {
  storage: { local: {
    async get(k) { return store.has(k) ? { [k]: clone(store.get(k)) } : {}; },
    async set(obj) { for (const [k, v] of Object.entries(obj)) store.set(k, clone(v)); },
    async remove(k) { store.delete(k); }
  } },
  alarms: { async clear(n) { alarms.delete(n); }, async create(n, o) { alarms.set(n, o); } },
  runtime: { getManifest: () => ({ version: '9.9.9' }) }
};

const M = await import('../src/common/mass.js');
const R = await import('../src/background/mass.js');

let passed = 0, failed = 0;
const check = (label, ok) => { if (ok) { passed++; console.log('  ✓ ' + label); } else { failed++; console.error('  ✗ ' + label); } };

const item = (uaid, assetId, value, extra = {}) => ({ uaid, assetId, name: 'I' + assetId, value, rap: extra.rap ?? value, demand: 3, trend: 2, ...extra });

console.log('Assemblage des blocs');
{
  const f = M.starterFlow();
  const errs = M.validateFlow(f).filter(p => p.level === 'error');
  check('un scénario neuf signale ce qui manque (items à donner, item ciblé)', errs.length === 2);
  const give = f.blocks.find(b => b.type === 'give'); give.items = [{ uaid: 'u1' }];
  f.blocks.find(b => b.type === 'owners').items = [{ id: 5, name: 'X' }];
  check('rempli, il se lance', M.isRunnable(f));
  const swapped = { ...f, blocks: [f.blocks[0], f.blocks[3], ...f.blocks.slice(1, 3), ...f.blocks.slice(4)] };
  check('un bloc avant son étape est refusé, avec le nom du bloc', M.validateFlow(swapped).some(p => p.level === 'error' && p.block === f.blocks[1].id && p.vars?.prev === M.BLOCKS.request.title));
  check('« Réordonner » remet la chaîne d\'aplomb', M.isRunnable(M.autoArrange(swapped)));
  const twice = { ...f, blocks: [...f.blocks, M.newBlock('pace')] };
  check('deux blocs Rythme : refusé', !M.isRunnable(twice));
  const owned = { ...f, blocks: f.blocks.filter(b => b.type !== 'owners').concat() };
  owned.blocks.splice(2, 0, { ...M.newBlock('list'), users: [{ id: 9, name: 'z' }] });
  owned.blocks.find(b => b.type === 'request').mode = 'owned';
  check('« l\'item qu\'il possède » sans bloc Propriétaires : refusé', !M.isRunnable(owned));
  for (const k of Object.keys(M.TEMPLATES)) {
    const tf = M.fromTemplate(k);
    const only = M.validateFlow(tf).filter(p => p.level === 'error').map(p => p.msg);
    check(`modèle « ${k} » : bien assemblé (seuls les choix d'items manquent)`,
      only.every(m => /Choisis|Ajoute au moins un joueur/.test(m)));
  }
}

console.log('Calcul d\'une offre');
const cfgOf = (over = {}) => {
  const f = M.starterFlow();
  f.blocks.find(b => b.type === 'give').items = (over.give || ['g1', 'g2', 'g3']).map(uaid => ({ uaid }));
  f.blocks.find(b => b.type === 'owners').items = [{ id: 100, name: 'T' }];
  Object.assign(f.blocks.find(b => b.type === 'margin'), over.margin || { min: 5, max: 30 });
  Object.assign(f.blocks.find(b => b.type === 'request'), over.request || {});
  for (const [type, p] of over.extra || []) f.blocks.splice(f.blocks.length - 1, 0, { ...M.newBlock(type), ...p });
  return M.compileFlow(M.autoArrange(f));
};
{
  const mine = [item('g1', 1, 1000), item('g2', 2, 500), item('g3', 3, 300), item('h', 4, 9999, { onHold: true })];
  const theirs = [item('t1', 100, 1150), item('t2', 101, 5000), item('t3', 102, 200)];
  const p = M.planOffer(mine, theirs, cfgOf());
  check('la marge tombe dans la fourchette', p.margin >= 5 && p.margin <= 30);
  check('un item en hold ne part jamais', !p.give.some(i => i.uaid === 'h'));
  check('au plus 4 items par côté', p.give.length <= 4 && p.get.length <= 4);
  const greedy = M.planOffer(mine, [item('t2', 101, 5000)], cfgOf());
  check('rien dans la fourchette : sauté (no-match)', greedy.skip === 'no-match');
  const owned = M.planOffer(mine, theirs, cfgOf({ request: { mode: 'owned', max: 1 } }), ['a100']);
  check('mode « l\'item qu\'il possède » : seulement cet item', owned.get.length === 1 && owned.get[0].assetId === 100);
  const loss = M.planOffer(mine, [item('t4', 103, 900)], cfgOf({ margin: { min: -15, max: 0 } }));
  check('un profit minimum négatif accepte une perte bornée', !loss.skip && loss.margin >= -15 && loss.margin <= 0);
  const noProj = M.planOffer(mine, [item('t5', 104, 1100, { projected: true })], cfgOf({ extra: [['exclude', { projected: true }]] }));
  check('exclusion des projecteds respectée', noProj.skip === 'no-candidates');
}
{
  // Projected mass : je donne un projected (RAP 3000, value 1000) ; il doit gagner au RAP, moi à la value.
  const mine = [item('p1', 1, 1000, { rap: 3000, projected: true }), item('n1', 2, 1000)];
  const cfg = cfgOf({ give: ['p1', 'n1'], margin: { min: 5, max: 60, theirMin: 0 }, extra: [['strategy', { kind: 'projected' }]] });
  const p = M.planOffer(mine, [item('t1', 100, 1200, { rap: 1300 })], cfg);
  check('Projected mass : seul le projected part', !p.skip && p.give.length === 1 && p.give[0].uaid === 'p1');
  check('Projected mass : le joueur gagne au RAP', p.theirRap >= 0);
  const up = cfgOf({ extra: [['strategy', { kind: 'upgrade' }]], margin: { min: 0, max: 40 } });
  check('Upgrade : au moins deux items donnés pour un seul', JSON.stringify(M.sideSizes(up)) === JSON.stringify({ give: [2], get: [1] }));
}

console.log('Envoi');
const deps = (over = {}) => {
  const sent = [];
  const d = {
    sent,
    me: async () => 1,
    myItems: async () => [item('g1', 1, 1000), item('g2', 2, 500)],
    theirItems: async (uid) => uid === 13 ? { private: true, items: [] } : { items: [item('t' + uid, 100, 1150)] },
    canTrade: async () => true,
    owners: async (id, cursor) => cursor ? { owners: [{ id: 13 }, { id: 14 }], next: '' } : { owners: [{ id: 1 }, { id: 11 }, { id: 12 }], next: 'p2' },
    partners: async () => [],
    send: async (o) => { sent.push(o.partnerId); return { ok: true, tradeId: 900 + o.partnerId }; },
    ...over
  };
  return d;
};
const ready = () => {
  const f = M.starterFlow();
  f.blocks.find(b => b.type === 'give').items = [{ uaid: 'g1' }, { uaid: 'g2' }];
  f.blocks.find(b => b.type === 'owners').items = [{ id: 100, name: 'T' }];
  f.blocks.find(b => b.type === 'pace').maxTrades = 2;
  return f;
};
{
  let now = 1e12;
  const clock = () => now;
  store.clear();
  const d = deps();
  const pv = await R.previewFlow(ready(), d, 5, clock);
  check('l\'aperçu montre des offres sans rien envoyer', pv.ok && pv.log.some(e => e.kind === 'offer') && d.sent.length === 0);
  check('l\'aperçu saute son propre compte', pv.log.some(e => e.uid === 1 && e.reason === 'self'));

  const r = await R.startJob(ready(), d, clock);
  await new Promise(res => setTimeout(res, 10));
  check('un tour envoie UN trade', r.ok && d.sent.length === 1 && d.sent[0] === 11);
  check('le tour suivant attend le délai (alarme posée)', alarms.has(R.ALARM) && alarms.get(R.ALARM).when > now);
  now += 120e3; await R.massTick(d, clock);
  const job = await R.getJob();
  check('inventaire privé sauté, page suivante lue, arrêt au nombre de trades', d.sent.join() === '11,12' && job.status === 'done' && job.stats.sent === 2);
  check('le journal garde chaque envoi avec sa marge', job.log.filter(e => e.kind === 'sent').every(e => Number.isFinite(e.margin)));

  await R.controlJob('clear', d, clock);
  const d2 = deps();
  await R.startJob(ready(), d2, clock);
  await new Promise(res => setTimeout(res, 10));
  check('un joueur déjà contacté récemment n\'est pas relancé', !d2.sent.includes(11) && !d2.sent.includes(12));

  await R.controlJob('stop', d2, clock); await R.controlJob('clear', d2, clock); store.delete('massSent');
  const d3 = deps({ send: async () => ({ error: 'Too many requests', status: 429 }) });
  await R.startJob(ready(), d3, clock);
  await new Promise(res => setTimeout(res, 10));
  const j3 = await R.getJob();
  check('429 : pause de plusieurs minutes, la cible reste en tête de file', j3.status === 'running' && j3.pauseUntil > now && j3.queue[0]?.id === 11);

  await R.controlJob('stop', d3, clock); await R.controlJob('clear', d3, clock);
  const d4 = deps({ send: async () => ({ challenge: true }) });
  await R.startJob(ready(), d4, clock);
  await new Promise(res => setTimeout(res, 10));
  const j4 = await R.getJob();
  check('vérification en deux étapes : le job se met en pause', j4.status === 'paused' && j4.reason === '2sv');
  check('pas d\'alarme pendant une pause', !alarms.has(R.ALARM));
  const busy = await R.startJob(ready(), d4, clock);
  check('un scénario mal assemblé ne se lance pas', (await R.startJob(M.starterFlow(), d4, clock)).error === 'invalid' && !busy.error);
}

console.log(`\n${passed} réussis, ${failed} échoué(s)`);
if (failed) process.exit(1);
