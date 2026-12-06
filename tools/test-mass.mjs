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

// Un scénario relié dans l'ordre donné (les sources vers le Compte), comme un ancien scénario migré.
const build = (spec) => M.ensureGraph({ id: 'f', name: 'f', blocks: spec.map(([type, over]) => ({ ...M.newBlock(type), ...(over || {}) })) });
const idOf = (f, type) => f.blocks.find(b => b.type === type).id;

console.log('Assemblage des blocs');
{
  const f = M.starterFlow();
  const errs = M.validateFlow(f).filter(p => p.level === 'error');
  check('un scénario neuf est relié et signale ce qui manque (items à donner, joueurs de la liste)', errs.length === 2 && f.links.length === f.blocks.length - 1);
  f.blocks.find(b => b.type === 'give').items = [{ uaid: 'u1' }];
  f.blocks.find(b => b.type === 'list').users = [{ id: 5, name: 'X' }];
  check('rempli, il se lance', M.isRunnable(f));

  const cut = M.disconnect(f, idOf(f, 'give'), idOf(f, 'request'));
  check('une liaison coupée : les blocs d\'après ne comptent plus, le lancement est refusé',
    !M.isRunnable(cut) && M.validateFlow(cut).some(p => p.block === idOf(f, 'request') && p.level === 'error'));
  check('… et la relier de nouveau suffit', M.isRunnable(M.connect(cut, idOf(f, 'give'), idOf(f, 'request'))));

  check('liaison à contresens des étapes : refusée, avec le nom des blocs',
    M.linkProblem(f, idOf(f, 'request'), idOf(f, 'give'))?.vars?.prev === M.BLOCKS.request.title);
  check('une source ne reçoit pas de liaison', !!M.linkProblem(f, idOf(f, 'account'), idOf(f, 'list')));
  check('le Rythme termine la chaîne : pas de sortie', !!M.linkProblem(f, idOf(f, 'pace'), idOf(f, 'margin')));
  const loop = { ...f, links: [...f.links.filter(l => l.from !== idOf(f, 'margin')), { from: idOf(f, 'margin'), to: idOf(f, 'pace') }] };
  check('une boucle est refusée', !!M.linkProblem(loop, idOf(f, 'pace'), idOf(f, 'give')) );

  const extra = { ...f, blocks: [...f.blocks, { ...M.newBlock('strategy'), kind: 'flip' }] };
  check('un bloc posé mais pas relié : prévenu et ignoré', M.isRunnable(extra)
    && M.validateFlow(extra).some(p => p.level === 'warn' && p.msg.includes('non relié')) && M.compileFlow(extra).strategy === 'standard');
  const dem = extra.blocks.at(-1).id;
  const linked = M.connect(M.connect(extra, idOf(f, 'give'), dem), dem, idOf(f, 'request'));
  check('relié entre deux blocs, il compte (une sortie mène à un seul bloc)', M.isRunnable(linked) && M.compileFlow(linked).strategy === 'flip'
    && M.chainOf(linked).map(b => b.type).join() === 'account,give,strategy,request,margin,pace');
  const gone = M.removeBlock(linked, dem);
  check('retirer un bloc recoud la chaîne', M.isRunnable(gone) && M.chainOf(gone).length === 5);

  const two = { ...f, blocks: [...f.blocks, { ...M.newBlock('discovery'), tiers: ['rookie'] }] };
  const both = M.connect(two, two.blocks.at(-1).id, idOf(f, 'account'));
  check('plusieurs sources entrent dans le même bloc', M.compileFlow(both).targets.map(t => t.source).join() === 'list,discovery');

  const twice = { ...f, blocks: [...f.blocks, M.newBlock('pace')] };
  check('deux blocs Rythme : refusé', !M.isRunnable(twice));
  const owned = structuredClone(f);
  owned.blocks.find(b => b.type === 'request').mode = 'owned';
  check('« l\'item qu\'il possède » sans source par item : refusé', !M.isRunnable(owned));

  const old = { id: 'o', name: 'ancien', blocks: [M.newBlock('account'), M.newBlock('give'), { ...M.newBlock('owners'), items: [{ id: 5 }] }, M.newBlock('request'), M.newBlock('pace')] };
  old.blocks[1].items = [{ uaid: 'u1' }];
  const mig = M.ensureGraph(old);
  check('un scénario d\'avant la toile est relié tout seul, et placé', M.isRunnable(mig) && mig.blocks.every(b => Number.isFinite(b.x) && Number.isFinite(b.y)));
  check('ranger ne touche pas aux liaisons', JSON.stringify(M.tidy(mig).links) === JSON.stringify(mig.links));
  for (const k of Object.keys(M.TEMPLATES)) {
    const tf = M.fromTemplate(k);
    const only = M.validateFlow(tf).filter(p => p.level === 'error').map(p => p.msg);
    check(`modèle « ${k} » : bien assemblé (seuls les choix d'items manquent)`,
      only.every(m => /Choisis|Ajoute au moins un joueur/.test(m)) && tf.links.length);
  }
}

console.log('Sources');
{
  const fs = await import('node:fs');
  const A = await import('../src/common/api.js');
  const copies = A.parseItemCopies(fs.readFileSync(new URL('./fixtures/rolimons-item-copies.html', import.meta.url), 'utf8'));
  check('registre Rolimon\'s : les copies et leur owner sont lues (vraie page)', copies.length >= 40 && copies.every(c => c.uaid && c.online >= 0));
  const now = Math.max(...copies.map(c => c.online)) + 3600e3;
  const recent = M.pickRecentOwners(copies, { days: 30, held: 0, max: 10 }, now);
  const onlineOf = (id) => Math.max(...copies.filter(c => c.id === id).map(c => c.online));
  check('derniers owners actifs : du plus récemment en ligne au moins récent, un joueur une fois',
    recent.length > 0 && recent.every((u, i) => !i || onlineOf(recent[i - 1].id) >= onlineOf(u.id)) && new Set(recent.map(u => u.id)).size === recent.length);
  check('… seulement ceux vus en ligne depuis N jours', recent.every(u => onlineOf(u.id) >= now - 30 * 86400e3));
  check('… et jamais le compte Roblox ni un owner caché', !M.pickRecentOwners([{ id: 1, online: now }, { id: 0, online: now }], { days: 1, held: 0, max: 5 }, now).length);
  const profs = [{ id: 1, tier: 'rookie', value: 5e3, at: 3 }, { id: 2, tier: 'ghost', value: 2e6, at: 2 }, { id: 3, tier: 'veteran', value: 6e5, at: 1, storage: true }];
  const pick = (o) => M.pickProfiles(profs, { tiers: [], min: 0, noStorage: false, max: 50, ...o }).map(x => x.id).join();
  check('Profile discovery : filtre par palier', pick({ tiers: ['rookie', 'ghost'] }) === '1,2');
  check('Profile discovery : valeur minimale et comptes de stockage', pick({ min: 1e5 }) === '2,3' && pick({ min: 1e5, noStorage: true }) === '2');
}

console.log('Calcul d\'une offre');
const cfgOf = (over = {}) => M.compileFlow(build([
  ['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
  ['give', { items: (over.give || ['g1', 'g2', 'g3']).map(uaid => ({ uaid })) }],
  ['request', over.request || {}], ['margin', over.margin || { min: 5, max: 30 }], ...(over.extra || []), ['pace']
]));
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
  const noProj = M.planOffer(mine, [item('t5', 104, 1100, { projected: true })], cfgOf({ request: { noProjected: true } }));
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
const ready = () => build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'], ['give', { items: [{ uaid: 'g1' }, { uaid: 'g2' }] }],
  ['request'], ['margin'], ['pace', { maxTrades: 2 }]]);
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

  await R.controlJob('stop', d4, clock); await R.controlJob('clear', d4, clock); store.delete('massSent');
  const asked = [];
  const d5 = deps({
    copies: async (id) => { asked.push(id); return [{ id: 21, name: 'a', online: Date.now() - 3600e3 }, { id: 22, name: 'b', online: Date.now() - 90 * 86400e3 }]; },
    profiles: async () => [{ id: 31, tier: 'rookie', value: 2e5, at: 2 }, { id: 32, tier: 'expert', value: 2e5, at: 1 }]
  });
  const mixed = build([['rolimons', { items: [{ id: 100, name: 'T' }], days: 7 }], ['discovery', { tiers: ['rookie'] }], ['account'],
    ['give', { items: [{ uaid: 'g1' }, { uaid: 'g2' }] }], ['request'], ['margin'], ['pace', { maxTrades: 5 }]]);
  const pv5 = await R.previewFlow(mixed, d5, 5, clock);
  const who = pv5.log.filter(e => e.uid).map(e => e.uid);
  check('sources Rolimon\'s et Profile discovery : seuls les owners actifs et le bon palier sont contactés', asked.join() === '100' && who.join() === '21,31');
  const d6 = deps({ copies: async () => { throw new Error('page Rolimon\'s illisible'); }, profiles: async () => [{ id: 31, tier: 'rookie', at: 1 }] });
  const pv6 = await R.previewFlow(mixed, d6, 5, clock);
  check('une source qui casse est passée, les autres continuent', pv6.log.some(e => e.kind === 'error') && pv6.log.some(e => e.uid === 31));
}

console.log('\nItems donnés « Tout mon inventaire », anciens blocs convertis, source Trade ads');
{
  const base = (give) => build([['list', { users: [{ id: 5 }] }], ['account'], give, ['request'], ['margin'], ['pace']]);
  const rnd = base(['give', { mode: 'all', except: [{ uaid: 'g1' }], max: 2 }]);
  check('« Tout mon inventaire » se lance sans liste d\'items', M.isRunnable(rnd));
  const none = build([['list', { users: [{ id: 5 }] }], ['account'], ['request']]);
  check('sans Items donnés : il manque le bloc', M.validateFlow(none).some(p => p.msg === 'Il manque le bloc « {name} »' && p.vars.name === 'Items donnés'));

  const cfg = M.compileFlow(rnd);
  check('compilé : tirage dans l\'inventaire, exclusions par uaid', cfg.give.mode === 'random' && cfg.give.except.join() === 'g1' && cfg.give.max === 2);
  const mine = Array.from({ length: 30 }, (_, n) => item('g' + n, n + 1, 1000 + n * 10));
  let seeded = 7; const rand = () => ((seeded = (seeded * 16807) % 2147483647) / 2147483647);
  const pools = [M.givePool(mine, cfg, rand), M.givePool(mine, cfg, rand)];
  check('le tirage ne prend jamais une exclusion, 12 items au plus', pools.every(p => p.length === M.POOL_CAP && !p.some(i => i.uaid === 'g1')));
  check('deux joueurs, deux tirages différents', pools[0].map(i => i.uaid).join() !== pools[1].map(i => i.uaid).join());
  const plan = M.planOffer([item('g1', 1, 1000), item('g2', 2, 1000)], [item('t', 100, 1150)], cfg);
  check('une offre se monte avec le reste de l\'inventaire', !plan.skip && plan.give.every(i => i.uaid !== 'g1'));

  const smart = base(['give', { mode: 'smart' }]);
  check('le mode Smart (bientôt) ne se lance pas', !M.isRunnable(smart) && M.validateFlow(smart).some(p => /bientôt/.test(p.msg)));

  // Un scénario enregistré avant 2.19.11, avec ses liaisons : les petits blocs deviennent des réglages.
  const ids = ['s', 'a', 'r', 'b', 'q', 'm', 'd', 'v', 'x', 'p'];
  const types = ['list', 'account', 'random', 'basis', 'request', 'margin', 'demand', 'range', 'exclude', 'pace'];
  const old = { id: 'o', name: 'o', blocks: types.map((type, i) => ({ id: ids[i], type, x: 0, y: 0 })), links: [] };
  Object.assign(old.blocks[0], { users: [{ id: 5 }] });
  Object.assign(old.blocks[2], { except: [{ uaid: 'g1' }], max: 3 });
  Object.assign(old.blocks[3], { kind: 'rap' });
  Object.assign(old.blocks[4], { mode: 'best', max: 2 });
  Object.assign(old.blocks[5], { min: 5, max: 30 });
  Object.assign(old.blocks[6], { min: 4 });
  Object.assign(old.blocks[7], { min: 1000, max: 9000 });
  Object.assign(old.blocks[8], { projected: false, rare: true, falling: true });
  Object.assign(old.blocks[9], { delay: 60, maxTrades: 25, skipDays: 7 });
  old.links = [['s', 'a'], ['a', 'r'], ['r', 'b'], ['b', 'q'], ['q', 'm'], ['m', 'd'], ['d', 'v'], ['v', 'x'], ['x', 'p']].map(([from, to]) => ({ from, to }));
  const mig = M.ensureGraph(old);
  check('ancien scénario : la chaîne est recousue sans les blocs fusionnés',
    M.chainOf(mig).map(b => b.type).join() === 'account,give,strategy,request,margin,pace' && M.isRunnable(mig));
  const mc = M.compileFlow(mig);
  check('… et ses réglages sont gardés (aléatoire, base RAP, demande, fourchette, exclusions)',
    mc.give.mode === 'random' && mc.give.except.join() === 'g1' && mc.give.max === 3 && mc.basis === 'rap'
    && mc.filters.minDemand === 4 && mc.filters.minValue === 1000 && mc.filters.maxValue === 9000
    && !mc.filters.noProjected && mc.filters.noRare && mc.filters.noFalling);
  const legacy = M.ensureGraph({ id: 'l', name: 'l', blocks: [{ id: 'a', type: 'account' }, { id: 'g', type: 'give', mode: 'pool', items: [{ uaid: 'u' }], max: 2 }, { id: 'q', type: 'request', mode: 'best', max: 2 }] });
  check('un scénario sans ancien bloc ne change pas : il reçoit encore ce qu\'il recevait (projecteds compris)',
    !M.compileFlow(legacy).filters.noProjected && M.compileFlow(legacy).filters.minDemand === -1);
  check('un bloc Items demandés neuf refuse les projecteds par défaut', M.compileFlow(M.starterFlow()).filters.noProjected);

  // Forme de /ext/v1/deals telle que l'onglet Deals la lit (voir tools/preview/popup.js).
  const now = 1_700_000_000;
  const it = (id, value) => ({ id, name: 'I' + id, value, n: 1 });
  const data = { deals: [
    { id: 1, at: now - 60, user: { id: 31, name: 'a' }, grade: 'S', get: [it(3, 71000)], get_value: 71000 },
    { id: 2, at: now - 30, user: { id: 32, name: 'b' }, grade: 'B', get: [it(8, 4900)], get_value: 4900 },
    { id: 3, at: now - 10, user: { id: 31, name: 'a' }, grade: 'A', get: [it(5, 60000)], get_value: 60000 }
  ], robux: [{ id: 4, at: now, user: { id: 34, name: 'c' }, get: [it(9, 20000)], value: 20000 }] };
  const src = (o) => M.compileFlow(build([['deals', o], ['account'], ['give', { mode: 'all' }], ['request'], ['margin'], ['pace']])).targets[0];
  const top = M.pickDeals(data, src({}));
  check('Trade ads : les auteurs du plus récent au plus ancien, un joueur une fois, sans les ventes Robux', top.map(u => u.id).join() === '31,32');
  check('ce que l\'auteur offre devient l\'item à lui demander', top[0].wanted.join() === 'a5');
  check('palier et valeur minimale filtrent, les ventes Robux entrent si cochées',
    M.pickDeals(data, src({ grades: ['S'] })).map(u => u.id).join() === '31'
    && M.pickDeals(data, src({ min: 10e3, robux: true })).map(u => u.id).join() === '34,31');
  const data2 = { deals: [
    { id: 5, at: now - 5, user: { id: 41, name: 'x' }, grade: 'A', get: [it(3, 71000), it(6, 9000)], give: [it(20, 50000)], get_value: 80000 },
    { id: 6, at: now - 4, user: { id: 42, name: 'y' }, grade: 'A', get: [it(7, 9000)], give: [it(21, 8000)], get_value: 9000 }
  ], robux: [{ id: 7, at: now, user: { id: 43, name: 'z' }, get: [it(3, 71000)], value: 71000 }] };
  const byOffer = M.pickDeals(data2, src({ offers: [{ id: 3, name: 'I3' }], robux: true }));
  check('« Il propose » : seulement les annonces qui offrent cet item, et on ne lui demande que lui',
    byOffer.map(u => u.id).join() === '43,41' && byOffer.find(u => u.id === 41).wanted.join() === 'a3');
  check('« Il demande » : seulement les annonces qui veulent cet item (les ventes Robux n’en demandent aucun)',
    M.pickDeals(data2, src({ wants: [{ id: 21, name: 'I21' }], robux: true })).map(u => u.id).join() === '42');
  const owned = build([['deals'], ['account'], ['give', { mode: 'all' }], ['request', { mode: 'owned' }], ['margin'], ['pace']]);
  check('« L\'item qu\'il possède » accepte la source Trade ads', !M.validateFlow(owned).some(p => /source par item/.test(p.msg)));
  const dd = deps({ deals: async () => data });
  const pv = await R.previewFlow(owned, dd, 5, () => 1e12);
  check('aperçu : les auteurs des annonces sont lus comme cibles', pv.log.some(e => e.uid === 31));
}

console.log(`\n${passed} réussis, ${failed} échoué(s)`);
if (failed) process.exit(1);
