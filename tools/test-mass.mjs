// Tests du mass send : l'assemblage des blocs (common/mass.js), le calcul d'une offre dans la
// fourchette de profit, et l'envoi (background/mass.js) : un trade par tour, les joueurs déjà
// contactés sautés, pause sur 429 et sur la vérification en deux étapes, l'aperçu n'envoie rien.
// Aucun réseau : les dépendances sont simulées. Usage : node tools/test-mass.mjs
const store = new Map();
// Comme le vrai chrome.storage : une copie, aux clés rangées par ordre alphabétique (ce qui a caché deux bugs jusqu'au 19 déc.).
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v), (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(n => [n, x[n]])) : x)));
const alarms = new Map();
globalThis.chrome = {
  storage: { local: {
    async get(k) { return store.has(k) ? { [k]: clone(store.get(k)) } : {}; },
    async set(obj) { for (const [k, v] of Object.entries(obj)) store.set(k, clone(v)); },
    async remove(k) { store.delete(k); }
  }, session: {
    // la mémoire du navigateur : la clé liée par le bloc Authentificateur (totp.js holdForMass)
    async get(k) { return k === null ? Object.fromEntries([...store].filter(([x]) => x.startsWith('autoCodeMass:'))) : store.has(k) ? { [k]: clone(store.get(k)) } : {}; },
    async set(obj) { for (const [k, v] of Object.entries(obj)) store.set(k, clone(v)); },
    async remove(k) { for (const x of [].concat(k)) store.delete(x); }
  } },
  alarms: { async get(n) { return alarms.get(n); }, async clear(n) { alarms.delete(n); }, async create(n, o) { alarms.set(n, o); } },
  runtime: { getManifest: () => ({ version: '9.9.9' }) }
};

const M = await import('../src/common/mass.js');
const R = await import('../src/background/mass.js');

let passed = 0, failed = 0;
const check = (label, ok) => { if (ok) { passed++; console.log('  ✓ ' + label); } else { failed++; console.error('  ✗ ' + label); } };

const item = (uaid, assetId, value, extra = {}) => ({ uaid, assetId, name: 'I' + assetId, value, rap: extra.rap ?? value, demand: 3, trend: 2, ...extra });

// Un scénario relié dans l'ordre donné (les sources vers le Compte), comme un ancien scénario migré.
const build = (spec) => M.ensureGraph({ id: 'f', name: 'f', blocks: spec.map(([type, over]) => ({ ...M.newBlock(type), ...(over || {}) })) });
// Un bloc, et l'id du bloc posé qui le tient (le Compte pour l'Authentificateur).
const blk = (f, type) => M.findBlock(f, type);
const idOf = (f, type) => M.ownerId(blk(f, type).id);

console.log('Assemblage des blocs');
{
  // Un bloc que ce code ne connaît pas (page plus récente que le service worker) : signalé, sans plantage.
  const u = build([['list'], ['account'], ['give', { items: [{ uaid: 'u1' }] }], ['strategy'], ['request'], ['pace']]);
  u.blocks.find(b => b.type === 'pace').type = 'futur';
  let probs = null; try { probs = M.validateFlow(u); } catch { /* plantage */ }
  check('un bloc inconnu sur la chaîne est signalé au lieu de faire planter la validation', !!probs?.some(p => p.msg === 'Bloc inconnu'));

  // Trade composé : le trade écrit à la main, envoyé tel quel (items + Robux), sans Items demandés ni calcul de profit.
  const co = build([['rolimons'], ['account'], ['compose', { items: [{ uaid: 'm1' }], robux: 500, wants: [{ id: 200 }, { id: 300 }] }], ['pace']]);
  check('Trade composé : prêt sans Items demandés, la source Rolimons prend ses items', M.validateFlow(co).filter(p => p.level === 'error').length === 0);
  const ccfg = M.compileFlow(co);
  check('Trade composé : la source sans item vise les items demandés', JSON.stringify(ccfg.targets[0].items?.map(i => i.id)) === '[200,300]');
  const mineC = [item('m1', 100, 5000), item('m2', 101, 9000)];
  const theirsC = [item('t1', 200, 1000), item('t2', 300, 800), item('t3', 300, 800)];
  const pc = M.planOffer(mineC, theirsC, ccfg);
  check('Trade composé : exactement mes items, une copie de chaque item demandé, et les Robux',
    pc.composed && pc.give.map(i => i.uaid).join() === 'm1' && pc.get.map(i => i.uaid).join() === 't1,t2' && pc.giveRobux === 500 && pc.getRobux === 0);
  check('Trade composé : le garde-fou ne bloque pas une perte voulue', M.guardPlan(pc, mineC, theirsC, ccfg) === null);
  check('Trade composé : sauté s’il n’a pas tout ce que je demande', M.planOffer(mineC, [theirsC[0]], ccfg).skip === 'missing');
  check('Trade composé : sauté si mon item est en hold', M.planOffer([{ ...mineC[0], onHold: true }], theirsC, ccfg).skip === 'no-give');
  const empty = build([['list', { users: [{ id: 5 }] }], ['account'], ['compose'], ['pace']]);
  check('Trade composé vide : il manque un item de chaque côté', M.validateFlow(empty).filter(p => p.level === 'error').length === 2);

  const f = M.starterFlow();
  const errs = M.validateFlow(f).filter(p => p.level === 'error');
  check('un scénario neuf est relié et signale ce qui manque (items à donner, joueurs de la liste)', errs.length === 2 && f.links.length === f.blocks.length - 1);
  blk(f, 'give').items = [{ uaid: 'u1' }];
  blk(f, 'list').users = [{ id: 5, name: 'X' }];
  check('rempli, il se lance', M.isRunnable(f));
  check('l’offre est faite de ses blocs, à la suite sur la chaîne (maquette D)',
    M.chainOf(f).map(b => b.type).join() === 'account,give,request,margin,pace' && M.activeBlocks(f).map(b => b.type).join() === 'list,account,give,request,margin,pace');

  const off = idOf(f, 'give');
  const cut = M.disconnect(f, idOf(f, 'account'), off);
  check('une liaison coupée : Items donnés ne compte plus, le lancement est refusé',
    !M.isRunnable(cut) && M.validateFlow(cut).some(p => p.block === off && p.level === 'error'));
  check('… et la relier de nouveau suffit', M.isRunnable(M.connect(cut, idOf(f, 'account'), off)));

  check('liaison à contresens des étapes : refusée, avec le nom des blocs', M.linkProblem(f, off, idOf(f, 'account'))?.vars?.prev === M.BLOCKS.give.title);
  check('une source ne reçoit pas de liaison', !!M.linkProblem(f, idOf(f, 'account'), idOf(f, 'list')));
  check('le Rythme termine la chaîne : pas de sortie', !!M.linkProblem(f, idOf(f, 'pace'), off));

  const extra = { ...f, blocks: [...f.blocks, { ...M.newBlock('fallback'), kinds: ['downgrade'] }] };
  check('un bloc posé mais pas relié : prévenu et ignoré', M.isRunnable(extra)
    && M.validateFlow(extra).some(p => p.level === 'warn' && p.msg.includes('pas branché')) && !M.compileFlow(extra).then);
  const fbid = extra.blocks.at(-1).id;
  check('le Repli ne se relie pas à la chaîne : il se branche sur un « Sinon »', !!M.linkProblem(extra, off, fbid) && !M.linkProblem(extra, off, fbid, true));
  const linked = M.connect(extra, off, fbid, true);
  check('branché sur le « Sinon » d’Items donnés, il compte, et la chaîne ne bouge pas', M.isRunnable(linked) && M.compileFlow(linked).then?.length === 1
    && M.chainOf(linked).map(b => b.type).join() === 'account,give,request,margin,pace' && !M.validateFlow(linked).some(p => p.msg.includes('non relié')));
  const gone = M.removeBlock(linked, idOf(f, 'request'));
  check('retirer un bloc recoud la chaîne', M.chainOf(gone).map(b => b.type).join() === 'account,give,margin,pace');

  // Les « Sinon » : un bloc branché sur le haut d'un autre le remplace quand aucune offre n'est trouvée.
  const mg2 = { ...M.newBlock('margin'), min: -5, max: 60 }, co2 = { ...M.newBlock('compose'), items: [{ uaid: 'u9' }], wants: [{ id: 300 }] }, rq2 = M.newBlock('request');
  const base = { ...f, blocks: [...f.blocks, mg2, co2, rq2] };
  check('« Sinon » : un bloc du même genre, hors de la chaîne', !M.linkProblem(base, idOf(f, 'margin'), mg2.id, true) && !M.linkProblem(base, off, co2.id, true)
    && !!M.linkProblem(base, off, mg2.id, true) && !!M.linkProblem(base, off, idOf(f, 'request'), true) && !!M.linkProblem(base, idOf(f, 'account'), mg2.id, true));
  const alt = M.connect(M.connect(M.connect(base, idOf(f, 'margin'), mg2.id, true), off, co2.id, true), co2.id, fbid2(base), true);
  function fbid2(g) { const b = { ...M.newBlock('fallback'), kinds: ['freeup'] }; g.blocks.push(b); return b.id; }
  const ac = M.compileFlow(alt);
  check('« Sinon » : chaque remplaçant donne un essai, dans l’ordre de la chaîne puis de la branche',
    M.altsOf(alt).map(a => a.root.type + '>' + a.block.type).join() === 'give>compose,give>fallback,margin>margin'
    && ac.then.length === 3 && !!ac.then[0].compose && ac.then[1].strategy === 'freeup' && ac.then[2].margin.min === -5 && ac.then[2].give.items.join() === 'u1' && ac.margin.min === 5);
  check('« Sinon » : la chaîne et ce qu’elle envoie d’abord ne changent pas', M.sameCfg({ ...ac, then: undefined }, M.compileFlow(f)) && M.isRunnable(alt));
  const mineA = [item('u1', 100, 5000), item('u9', 109, 400)], theirsA = [item('t1', 300, 450)];
  const pa = M.planOffer(mineA, theirsA, ac);
  check('« Sinon » : l’offre calculée ne trouve rien, le trade écrit à la main part à sa place', pa.composed && pa.alt === 1 && pa.altKind === 'fixed' && pa.give[0].uaid === 'u9');
  check('« Sinon » : quand la chaîne trouve, elle passe d’abord', !M.planOffer(mineA, [item('t2', 200, 5600)], ac).alt);
  const badAlt = structuredClone(alt); badAlt.blocks.find(b => b.id === co2.id).items = [];
  check('« Sinon » : un remplaçant mal réglé bloque le lancement, sur son bloc', M.validateFlow(badAlt).some(p => p.level === 'error' && p.block === co2.id) && !M.isRunnable(badAlt));
  const noMid = M.removeBlock(alt, co2.id);
  check('« Sinon » : retirer un remplaçant relie le suivant à sa place', M.altsOf(noMid).map(a => a.root.type + '>' + a.block.type).join() === 'give>fallback,margin>margin');
  const twoGive = M.connect(M.connect({ ...f, blocks: [...f.blocks, rq2] }, idOf(f, 'request'), rq2.id), rq2.id, idOf(f, 'margin'));
  check('deux Items demandés à la suite sur la chaîne : refusé (le second va sur un « Sinon »)', !M.isRunnable(twoGive));
  const tidied = M.tidy(alt), at = (id) => tidied.blocks.find(b => b.id === id);
  check('ranger empile les remplaçants au-dessus de leur bloc', at(co2.id).y < at(off).y && at(co2.id).x === at(off).x && at(alt.blocks.at(-1).id).y < at(co2.id).y
    && JSON.stringify(tidied.links) === JSON.stringify(alt.links));

  const two = { ...f, blocks: [...f.blocks, { ...M.newBlock('discovery'), tiers: ['rookie'] }] };
  const both = M.connect(two, two.blocks.at(-1).id, idOf(f, 'account'));
  const auth = build([['list', { users: [{ id: 5 }] }], ['account'], ['auth'], ['give', { items: [{ uaid: 'u1' }] }], ['request'], ['pace']]);
  check('Authentificateur : un ancien bloc devient le 2FA du Compte et passe dans les réglages compilés',
    M.isRunnable(auth) && M.chainOf(auth).map(b => b.type).join() === 'account,give,request,pace' && blk(auth, 'account').twofa === true
    && M.compileFlow(auth).auth === true && M.compileFlow(M.starterFlow()).auth === false);
  check('plusieurs sources entrent dans le même bloc', M.compileFlow(both).targets.map(t => t.source).join() === 'list,discovery');

  // 19 déc. : l'Offre unique du 18 déc. redevient ses blocs, sans changer ce que l'envoi lit ; un Repli de la chaîne passe sur un « Sinon ».
  const offer = (kind, bag, fbk) => M.ensureGraph(JSON.parse(JSON.stringify({ id: 'o', name: 'o', blocks: [{ id: 'l', type: 'list', x: 40, y: 60, users: [{ id: 5 }] }, { id: 'a', type: 'account', x: 370, y: 60 },
    { id: 'of', type: 'offer', x: 700, y: 60, kind, [kind]: bag }, ...(fbk ? [{ id: 'fb', type: 'fallback', x: 1030, y: 60, kinds: fbk }] : []), { id: 'p', type: 'pace', x: 1360, y: 60, delay: 60, maxTrades: 25, skipDays: 7 }],
    links: [{ from: 'l', to: 'a' }, { from: 'a', to: 'of' }, ...(fbk ? [{ from: 'of', to: 'fb' }, { from: 'fb', to: 'p' }] : [{ from: 'of', to: 'p' }])] })));
  const calc = offer('calc', { give: { mode: 'pool', items: [{ uaid: 'u1' }], max: 3 }, strategy: { kind: 'projected' }, request: { mode: 'best', max: 2, noRare: true }, margin: { unit: 'pct', min: 7, max: 22 } }, ['freeup']);
  const cc = M.compileFlow(calc);
  check('ancienne Offre calculée : quatre blocs sur la chaîne, ses réglages gardés', M.chainOf(calc).map(b => b.type).join() === 'account,give,strategy,request,margin,pace'
    && M.isRunnable(calc) && cc.give.items.join() === 'u1' && cc.give.max === 3 && cc.strategy === 'projected' && cc.filters.noRare && cc.margin.min === 7 && cc.margin.max === 22);
  check('… son Repli passe sur le « Sinon » de la Stratégie, au-dessus', M.altsOf(calc).map(a => a.root.type + '>' + a.block.type).join() === 'strategy>fallback' && cc.then?.length === 1
    && blk(calc, 'fallback').y < blk(calc, 'strategy').y && calc.blocks.find(b => b.id === 'p').x > blk(calc, 'margin').x);
  const fixed = offer('fixed', { compose: { items: [{ uaid: 'm1' }], wants: [{ id: 200 }], robux: 10 } }, ['freeup']);
  check('ancienne Offre en Trade fixe : un Trade composé, et le Repli qu’elle ignorait reste à part', M.chainOf(fixed).map(b => b.type).join() === 'account,compose,pace'
    && M.isRunnable(fixed) && M.compileFlow(fixed).compose.robux === 10 && !M.compileFlow(fixed).then && !M.altsOf(fixed).length);
  check('ancienne Offre Flip jamais ouverte : ses blocs de départ (Mes projecteds, Flip)', blk(offer('flip'), 'give').mode === 'proj' && blk(offer('flip'), 'strategy').kind === 'flip');

  const twice = { ...f, blocks: [...f.blocks, M.newBlock('pace')] };
  check('deux blocs Rythme : refusé', !M.isRunnable(twice));
  const owned = structuredClone(f);
  blk(owned, 'request').mode = 'owned';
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
      only.every(m => /Choisis|Ajoute au moins un (joueur|de tes items|item à demander)/.test(m)) && tf.links.length);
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
  // Rien dans la fourchette : le journal dit l'offre la plus proche (2 000 contre 1 800 = −10 %, il faut de 5 % à 30 %).
  const far = M.planOffer([item('g1', 1, 2000)], [item('t9', 109, 1800)], cfgOf({ give: ['g1'] }));
  check('aucune offre : la plus proche et la fourchette sont rendues', far.skip === 'no-match' && far.why === 'range' && far.near?.m === -10 && far.near.min === 5);
  // Le même item des deux côtés ne sert à rien, même entouré d'autres items (1 300 contre 1 400 passait avant).
  const twin = [item('g1', 7, 1000), item('g2', 2, 300)], cg = cfgOf({ give: ['g1', 'g2'] });
  check('jamais le même item des deux côtés : sauté s’il n’y a que ça', M.planOffer(twin, [item('t1', 7, 1000), item('t2', 8, 400)], cg).skip === 'no-match');
  const other = M.planOffer(twin, [item('t1', 7, 1000), item('t2', 8, 400), item('t3', 9, 1100)], cg);
  check('… et une autre offre est prise quand elle existe', !other.skip && !other.give.some(x => other.get.some(y => y.assetId === x.assetId)));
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
  check('le trade parti est compté dans son jour (panneau Stats)', Object.values((await chrome.storage.local.get('massDays')).massDays || {}).reduce((a, n) => a + n, 0) === 1);
  check('le tour suivant attend le délai (alarme posée)', alarms.has(R.ALARM) && alarms.get(R.ALARM).when > now);
  now += 120e3; await R.massTick(d, clock);
  const job = await R.getJob();
  check('inventaire privé sauté, page suivante lue, arrêt au nombre de trades', d.sent.join() === '11,12' && job.status === 'done' && job.stats.sent === 2);
  check('le journal garde chaque envoi avec sa marge', job.log.filter(e => e.kind === 'sent').every(e => Number.isFinite(e.margin)));
  check('… et de quoi montrer l’image de chaque item (ses identifiants, des deux côtés)', job.log.filter(e => e.kind === 'sent').every(e =>
    e.gi?.length === e.give.length && e.ti?.length === e.get.length && [...e.gi, ...e.ti].every(r => r.a > 0 || r.b > 0)));

  await R.controlJob('clear', d, clock);
  {
    // Le scénario modifié en route : l'envoi prend les nouveaux réglages ; compteurs et page de la source inchangée restent.
    const du = deps(), f = ready();
    await R.startJob(f, du, clock);
    await new Promise(res => setTimeout(res, 10));
    const before = await R.getJob();
    f.blocks.find(b => b.type === 'pace').maxTrades = 5;
    const u = await R.updateJob(f, clock);
    const after = await R.getJob();
    // « Annuler » remet le scénario comme l'envoi le connaît : l'envoi garde donc le scénario qu'il suit, au lancement puis à chaque mise à jour.
    // La marque d'un scénario (icône ou image d'item) est gardée à l'enregistrement ; toute autre valeur est refusée.
    check('marque du scénario : icône et image https gardées, le reste refusé', (await R.saveFlow({ ...f, id: 'mk1', mark: 'star' })).mark === 'star'
      && (await R.saveFlow({ ...f, id: 'mk1', mark: 'https://tr.rbxcdn.com/a/150/150/Hat/Png' })).mark.startsWith('https://tr.')
      && !('mark' in await R.saveFlow({ ...f, id: 'mk1', mark: 'javascript:alert(1)' })) && !('mark' in await R.saveFlow({ ...f, id: 'mk1', mark: 'https://a.b/"x' })));
    await R.deleteFlow('mk1');
    // chrome.storage rend les clés triées : l'envoi relu du stockage ne doit pas passer pour « modifié ».
    const abc = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, abc(v[k])])) : Array.isArray(v) ? v.map(abc) : v);
    check('réglages relus du stockage (clés triées) : pas « modifié »', JSON.stringify(abc(after.cfg)) !== JSON.stringify(M.compileFlow(f)) && M.sameCfg(M.compileFlow(f), abc(after.cfg)));
    check('… et un vrai changement se voit toujours', !M.sameCfg(M.compileFlow(f), { ...abc(after.cfg), pace: { ...after.cfg.pace, maxTrades: 6 } }));
    check('l’envoi garde le scénario qu’il suit', before.flow?.id === f.id && M.sameCfg(M.compileFlow(after.flow), after.cfg));
    check('modifié en route : nouveaux réglages, compteurs et page de la source gardés', u.ok && after.cfg.pace.maxTrades === 5
      && after.stats.examined === before.stats.examined && JSON.stringify(after.src) === JSON.stringify(before.src) && after.status === 'running');
    check('un autre scénario ne change pas l\'envoi en cours', (await R.updateJob({ ...f, id: 'autre' }, clock)).error === 'gone');
    await R.controlJob('stop', du, clock); await R.controlJob('clear', du, clock);
  }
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

  const T = await import('../src/common/totp.js');
  await T.holdForMass(7, 'JBSWY3DPEHPK3PXP');
  check('la clé liée par le bloc Authentificateur est là pendant l\'envoi', await T.massSecret(7) === 'JBSWY3DPEHPK3PXP');
  await R.controlJob('stop', d3, clock); await R.controlJob('clear', d3, clock);
  await new Promise(res => setTimeout(res, 5));
  store.delete('massLimitUntil');   // la pause de Roblox vaut pour le compte : le test suivant repart sans elle
  check('envoi arrêté : la clé liée est rendue', await T.massSecret(7) === null);
  const d4 = deps({ send: async () => ({ challenge: true }) });
  await R.startJob(ready(), d4, clock);
  await new Promise(res => setTimeout(res, 10));
  const j4 = await R.getJob();
  check('vérification en deux étapes : le job se met en pause', j4.status === 'paused' && j4.reason === '2sv');
  check('pas d\'alarme pendant une pause', !alarms.has(R.ALARM));
  const again = await R.startJob(ready(), d4, clock, { slots: 2 });
  check('un scénario mal assemblé ne se lance pas', (await R.startJob(M.starterFlow(), d4, clock)).error === 'invalid');
  check('un envoi en pause garde sa place : le même scénario ne se relance pas par-dessus', again.error === 'same' && (await R.getJob()).id === j4.id);

  await R.controlJob('stop', d4, clock); await R.controlJob('clear', d4, clock); store.delete('massSent');
  {
    // 100 trades sur 24 h : rien n'est tenté, l'envoi reste en cours et repasse quand la plus vieille place revient.
    const full = Array.from({ length: 100 }, (_, k) => now - 20 * 3600e3 + k * 1000);
    const dq = deps({ sent24: async () => full });
    await R.startJob(ready(), dq, clock);
    await new Promise(res => setTimeout(res, 10));
    const jq = await R.getJob();
    check('limite Roblox atteinte : aucun envoi, l’envoi attend la place qui revient', dq.sent.length === 0 && jq.status === 'running' && jq.quota
      && jq.pauseUntil === full[0] + 864e5 + 60e3 && alarms.get(R.ALARM)?.when === jq.pauseUntil);
    await R.controlJob('stop', dq, clock); await R.controlJob('clear', dq, clock); store.delete('massSent');
  }
  {
    // 23 déc. : 15 trades par heure et 2 min entre deux trades, pour tout le compte (autre envoi et trades à la main compris).
    const go = async (sent24, pace = {}) => {
      const f = ready(); Object.assign(f.blocks.find(b => b.type === 'pace'), pace);
      const dr = deps({ sent24: async () => sent24 });
      await R.startJob(f, dr, clock);
      await new Promise(res => setTimeout(res, 10));
      const j = await R.getJob();
      await R.controlJob('stop', dr, clock); await R.controlJob('clear', dr, clock); store.delete('massSent');
      return { n: dr.sent.length, j };
    };
    const hour = Array.from({ length: 15 }, (_, k) => now - 50 * 60e3 + k * 120e3);
    const full = await go(hour), more = await go(hour, { hourMax: 20 }), close = await go([now - 30e3]), free = await go([now - 200e3]);
    check('15 trades dans l’heure : l’envoi attend la place qui revient', full.n === 0 && full.j.status === 'running' && full.j.quota?.hour === 15 && full.j.pauseUntil === hour[0] + 3600e3 + 1000);
    check('… 20 par heure réglés : il part', more.n === 1);
    check('un trade parti il y a 30 s : le suivant attend, même d’un autre envoi', close.n === 0 && close.j.nextAt === now - 30e3 + 96e3 && free.n === 1);
    // 27 déc. : sans Insider ni Elite, 50 offres du Mass send par 24 h ; une place revient quand la plus vieille sort.
    const capped = async (count, free) => {
      store.set('massSent', Object.fromEntries(Array.from({ length: count }, (_, k) => [900000 + k, now - 20 * 3600e3 + k * 1000])));
      const dr = deps({ freeCap: async () => free });
      await R.startJob(ready(), dr, clock);
      await new Promise(res => setTimeout(res, 10));
      const j = await R.getJob();
      await R.controlJob('stop', dr, clock); await R.controlJob('clear', dr, clock); store.delete('massSent');
      return { n: dr.sent.length, j };
    };
    const atCap = await capped(50, true), under = await capped(49, true), paid = await capped(50, false);
    check('gratuit : 50 offres par 24 h, puis il attend la place qui revient', atCap.n === 0 && atCap.j.quota?.free === 50 && atCap.j.pauseUntil === now - 20 * 3600e3 + 864e5 + 60_000);
    check('… sous 50 il part, et Insider ou Elite n’ont pas ce plafond', under.n === 1 && paid.n === 1);
    const old = M.ensureGraph({ ...ready(), blocks: ready().blocks.map(b => (b.type === 'pace' ? { ...b, delay: 60 } : b)) });
    check('ancien scénario à 60 s : remonté à 2 min', old.blocks.find(b => b.type === 'pace').delay === 120 && M.compileFlow(old).pace.delay === 120);
  }
  {
    const dr = deps();
    await R.startJob(ready(), dr, clock);
    await new Promise(res => setTimeout(res, 10));
    const at = alarms.get(R.ALARM).when;
    await R.rearmJobs(clock);
    const kept = alarms.get(R.ALARM).when === at;
    alarms.delete(R.ALARM);
    await R.rearmJobs(clock);
    check('alarme perdue à une mise à jour : reposée à la même heure, une alarme en place reste', kept && alarms.get(R.ALARM)?.when === at);
    await R.controlJob('stop', dr, clock); await R.controlJob('clear', dr, clock); store.delete('massSent');
    await R.rearmJobs(clock);
    check('… rien pour un envoi arrêté', !alarms.has(R.ALARM));
  }
  {
    // Bloc Limites (20 déc.) : un plafond sur 24 h plus bas que celui de Roblox, et une durée maximale.
    const lim = (pace) => build([['list', { users: [{ id: 21, name: 'a' }, { id: 22, name: 'b' }] }], ['account'], ['give', { items: [{ uaid: 'g1' }, { uaid: 'g2' }] }], ['request'], ['margin'], ['pace', pace]]);
    const cp = M.compileFlow(lim({ dayMax: 40, maxHours: 8 })).pace, cd = M.compileFlow(lim({})).pace;
    check('Limites : plafond sur 24 h et durée compilés, absents tant qu’ils ne sont pas réglés', cp.dayMax === 40 && cp.hours === 8 && !('dayMax' in cd) && !('hours' in cd)
      && !('dayMax' in M.compileFlow(lim({ dayMax: 100, maxHours: 0 })).pace));
    const some = Array.from({ length: 40 }, (_, k) => now - 20 * 3600e3 + k * 1000);
    const dl = deps({ sent24: async () => some });
    await R.startJob(lim({ dayMax: 40 }), dl, clock);
    await new Promise(res => setTimeout(res, 10));
    const jl = await R.getJob();
    check('… ton plafond atteint (40 sur 24 h) : rien ne part, l’envoi attend la place qui revient', dl.sent.length === 0 && jl.status === 'running' && jl.quota === 40 && jl.pauseUntil === some[0] + 864e5 + 60e3);
    await R.controlJob('stop', dl, clock); await R.controlJob('clear', dl, clock); store.delete('massSent');
    const dh = deps({});
    let t = now;
    await R.startJob(lim({ maxHours: 1, delay: 30 }), dh, () => t);
    await new Promise(res => setTimeout(res, 10));
    const sentBefore = dh.sent.length;
    t = now + 3600e3 + 1000;
    await R.massTick(dh, () => t);
    const jh = await R.getJob();
    check('… durée atteinte : l’envoi se termine sans rien envoyer de plus', sentBefore === 1 && dh.sent.length === 1 && jh.status === 'done' && jh.reason === 'time');
    await R.controlJob('clear', dh, () => t); store.delete('massSent');
  }
  {
    const watchFlow = build([['discovery', { watch: true }], ['account'], ['give', { items: [{ uaid: 'g1' }, { uaid: 'g2' }] }],
      ['request'], ['margin'], ['pace', { maxTrades: 5 }]]);
    const dw = deps({ profiles: async () => [] });
    const de = deps({ profiles: async () => [{ id: 31, at: 2 }, { id: 32, at: 1 }] });
    await R.startJob(build([['discovery'], ['account'], ['give', { items: [{ uaid: 'g1' }, { uaid: 'g2' }] }], ['request'], ['margin'], ['pace', { maxTrades: 1 }]]), de, clock);
    await new Promise(res => setTimeout(res, 10));
    const je = await R.getJob();
    check('en continu : le nombre de trades du Rythme ne termine pas l’envoi', je.stats.sent === 1 && je.status === 'running');
    await R.controlJob('stop', de, clock); await R.controlJob('clear', de, clock); store.delete('massSent');
    await R.startJob(watchFlow, dw, clock);
    await new Promise(res => setTimeout(res, 10));
    const jw = await R.getJob();
    check('Profile discovery en continu, personne de neuf : l’envoi reste en cours et repasse plus tard', jw.status === 'running' && jw.waitUntil > now && alarms.get(R.ALARM)?.when >= jw.waitUntil);
    await R.controlJob('stop', dw, clock); await R.controlJob('clear', dw, clock); store.delete('massSent');
  }
  // 16 déc. : sans code automatique, une fenêtre demande le code ; validé, le trade compte et l'envoi reprend.
  const windows = [];
  const d4b = deps({ send: async () => ({ twoStep: { key: 'k1', media: 'authenticator', userId: 1 } }), askCode: async (job) => { windows.push(job.tsv.key); } });
  await R.startJob(ready(), d4b, clock);
  await new Promise(res => setTimeout(res, 10));
  check('2FA sans code automatique : une fenêtre s\'ouvre avec le défi', windows.join() === 'k1' && (await R.twoStepWaiting('k1'))?.reason === '2sv');
  const j4b = await R.twoStepDone('k1', { ok: true, tradeId: 911 }, d4b, clock);
  check('code validé : le trade compte, la cible quitte la file, l\'envoi reprend', j4b.status === 'running' && j4b.stats.sent === 1 && j4b.queue[0]?.id !== 11 && j4b.log[0].kind === 'sent' && !j4b.tsv);
  check('le défi validé n\'attend plus rien', await R.twoStepWaiting('k1') === null);
  await R.controlJob('stop', d4b, clock); await R.controlJob('clear', d4b, clock); store.delete('massSent');
  await R.startJob(ready(), d4b, clock);
  await new Promise(res => setTimeout(res, 10));
  await R.controlJob('stop', d4b, clock);
  check('envoi arrêté avant le code : son défi n\'attend plus (le trade ne partira pas)', await R.twoStepWaiting('k1') === null);
  await R.controlJob('clear', d4b, clock); store.delete('massSent');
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
  const none = build([['list', { users: [{ id: 5 }] }], ['account'], ['pace']]);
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

console.log('\nGarde-fous : contrôle avant envoi, values, trades envoyés surveillés');
{
  const cfgOf2 = (over = {}) => M.compileFlow(build([['list', { users: [{ id: 5 }] }], ['account'], ['give', { items: [{ uaid: 'g1' }, { uaid: 'g2' }] }],
    ...(over.strategy ? [['strategy', over.strategy]] : []), ['request'], ['margin', over.margin || {}], ['pace']]));
  const cfg = cfgOf2();
  const mine = [item('g1', 1, 1000), item('g2', 2, 500)];
  const theirs = [item('t1', 100, 1150)];
  const plan = M.planOffer(mine, theirs, cfg);
  check('une offre normale passe le contrôle', !plan.skip && M.guardPlan(plan, mine, theirs, cfg) === null);
  check('mon item parti depuis le cache : refusé', M.guardPlan(plan, [item('g2', 2, 500)], theirs, cfg) === 'my-gone');
  check('mon item passé en hold : refusé', M.guardPlan(plan, [item('g1', 1, 1000, { onHold: true }), item('g2', 2, 500)], theirs, cfg) === 'my-hold');
  check('son item parti ou en hold : refusé', M.guardPlan(plan, mine, [item('t1', 100, 1150, { onHold: true })], cfg) === 'their-gone');
  check('value tombée entre le calcul et l\'envoi : refusé', M.guardPlan(plan, mine, [item('t1', 100, 800)], cfg) === 'value-loss');

  const unv = M.planOffer(mine, [item('t2', 101, 1150, { noValue: true })], cfg);
  check('un item sans value Rolimon\'s (chiffre = RAP) ne se demande pas', unv.skip === 'no-candidates');
  check('… sauf en base RAP', !M.planOffer(mine, [item('t2', 101, 1150, { noValue: true })], cfgOf2({ strategy: { basis: 'rap' } })).skip);

  // Égal au RAP, mais −10 000 en value : la base RAP ne protégeait pas la value.
  const rapCfg = cfgOf2({ strategy: { basis: 'rap' }, margin: { min: 0, max: 30 } });
  const big = [item('g1', 1, 30000, { rap: 20000 })];
  check('base RAP : un trade égal au RAP qui perd 10 000 en value ne part pas',
    M.planOffer(big, [item('t3', 102, 20000, { rap: 21000 })], rapCfg).skip === 'no-match');
  check('base RAP : sans perte de value, il part', !M.planOffer(big, [item('t3', 102, 31000, { rap: 21000 })], rapCfg).skip);
}
{
  let now = 2e12;
  const clock = () => now;
  const one = () => build([['list', { users: [{ id: 11 }, { id: 12 }] }], ['account'], ['give', { items: [{ uaid: 'g1' }, { uaid: 'g2' }] }],
    ['request'], ['margin'], ['pace', { maxTrades: 5 }]]);
  const reset = async (d) => { await R.controlJob('stop', d, clock); await R.controlJob('clear', d, clock); store.delete('massSent'); store.delete('massOpen'); store.delete('massLimitUntil'); };

  // Le cache dit g1 libre ; relu juste avant l'envoi, g1 est en hold : l'offre se remonte sans lui.
  const asked = [];
  const d1 = deps({
    myItems: async (fresh) => { asked.push(!!fresh); return fresh ? [item('g1', 1, 1000, { onHold: true }), item('g2', 2, 1000)] : [item('g1', 1, 1000), item('g2', 2, 1000)]; },
    theirItems: async (uid) => ({ items: [item('t' + uid, 100, 1150)] }),
    send: async (o) => { d1.plans.push(o.plan); d1.sent.push(o.partnerId); return { ok: true, tradeId: 900 + o.partnerId }; }
  });
  d1.plans = [];
  await reset(d1);
  await R.startJob(one(), d1, clock);
  await new Promise(res => setTimeout(res, 10));
  check('inventaire relu juste avant l\'envoi', asked.includes(true));
  check('un item passé en hold depuis le cache ne part jamais', d1.plans.length === 1 && d1.plans[0].give.every(i => i.uaid !== 'g1'));
  check('le trade envoyé est surveillé', (store.get('massOpen') || []).some(o => o.id === '911'));

  // Les values montent de mon côté : le trade envoyé devient perdant, il est annulé.
  const declined = [];
  let mul = 1;
  const dw = { values: async () => ({ ready: true, stale: false, ts: now }), worth: async (refs) => refs.reduce((n, r) => n + (r.a === 100 ? 1150 : 1000 * mul), 0),
    decline: async (id) => { declined.push(id); return { ok: true }; } };
  check('rien ne bouge : rien n\'est annulé', (await R.massWatch(dw, clock)).length === 0 && !declined.length);
  check('values pas prêtes : on ne juge pas', (await R.massWatch({ ...dw, values: async () => ({ ready: false }) }, clock)).length === 0);
  mul = 1.3;
  const done = await R.massWatch(dw, clock);
  const jw = await R.getJob();
  check('devenu perdant : annulé, journalisé, plus surveillé', declined.join() === '911' && done[0].now < 0
    && jw.log.some(e => e.kind === 'cancel' && e.tradeId === '911') && jw.stats.cancelled === 1 && !(store.get('massOpen') || []).length);

  // Rolimon's muet : rien ne part, l'envoi se met en pause.
  const d2 = deps({ values: async () => ({ ready: false, stale: true, ts: 0 }) });
  await reset(d2);
  await R.startJob(one(), d2, clock);
  await new Promise(res => setTimeout(res, 10));
  const j2 = await R.getJob();
  check('sans values Rolimon\'s : pause, aucun envoi', j2.status === 'paused' && j2.reason === 'values' && !d2.sent.length);
  check('… et l\'aperçu le dit', (await R.previewFlow(one(), d2, 5, clock)).error === 'values');
  check('en base RAP, les values ne sont pas exigées',
    (await R.previewFlow(build([['list', { users: [{ id: 11 }] }], ['account'], ['give', { items: [{ uaid: 'g1' }] }], ['strategy', { basis: 'rap' }], ['request'], ['margin'], ['pace']]), d2, 5, clock)).ok);

  // Roblox refuse : son item est parti entre-temps → sauté, pas une panne.
  let gone = false;
  const d3 = deps({
    theirItems: async (uid, fresh) => ({ items: fresh && gone ? [] : [item('t' + uid, 100, 1150)] }),
    send: async () => { gone = true; return { error: 'One or more userAssets are invalid', status: 400 }; }
  });
  await reset(d3);
  await R.startJob(one(), d3, clock);
  await new Promise(res => setTimeout(res, 10));
  const j3 = await R.getJob();
  check('refus de Roblox car son item est parti : sauté, pas compté comme erreur', j3.stats.errors === 0 && j3.log.some(e => e.reason === 'their-gone'));

  // Refus inexpliqués : au deuxième, les items de l'offre sont mis de côté.
  const tried = [];
  const d4 = deps({
    myItems: async () => [item('g1', 1, 1000), item('g2', 2, 1000)],
    theirItems: async (uid) => ({ items: [item('t' + uid, 100, 1150)] }),
    send: async (o) => { tried.push(o.plan.give.map(i => i.uaid).join()); return { error: 'item hold', status: 400 }; }
  });
  await reset(d4);
  await R.startJob(build([['list', { users: [{ id: 11 }, { id: 12 }, { id: 13 }, { id: 14 }] }], ['account'], ['give', { items: [{ uaid: 'g1' }, { uaid: 'g2' }] }],
    ['request', { max: 1 }], ['margin'], ['pace', { maxTrades: 5 }]]), d4, clock);
  await new Promise(res => setTimeout(res, 10));
  const j4 = await R.getJob();
  check('un item qui fait échouer deux envois est mis de côté', !!j4.bad.g1 && tried.length >= 3 && !tried.slice(2).some(x => x.includes('g1')));
  await reset(d4);

  console.log('\nEnvoi plus sobre (7 déc.)');
  // Trades fermés : on le sait avant de lire son inventaire, qui n'est pas demandé.
  const read = [];
  const d5 = deps({ canTrade: async (uid) => uid !== 11, theirItems: async (uid) => { read.push(uid); return { items: [item('t' + uid, 100, 1150)] }; } });
  await reset(d5);
  const pv5 = await R.previewFlow(one(), d5, 5, clock);
  check('trades fermés : sauté avant de lire son inventaire (aperçu compris)', !read.includes(11) && pv5.log.some(e => e.uid === 11 && e.reason === 'cannot-trade'));

  // Un trade de moi attend déjà sa réponse : sauté, sans requête.
  const read6 = [];
  const d6 = deps({ pendingWith: async () => [11], theirItems: async (uid) => { read6.push(uid); return { items: [item('t' + uid, 100, 1150)] }; } });
  await reset(d6);
  await R.startJob(one(), d6, clock);
  await new Promise(res => setTimeout(res, 10));
  const j6 = await R.getJob();
  check('trade déjà en attente avec lui : sauté sans lire son inventaire', !d6.sent.includes(11) && !read6.includes(11) && d6.sent.includes(12));
  check('les raisons de saut sont comptées', j6.stats.why?.pending === 1);
  check('le rythme se mesure sur les envois', (j6.sentAt || []).length === 1);

  // Son item est parti : l'offre est remontée sur son inventaire relu et repart une fois.
  const plans7 = [];
  const d7 = deps({
    theirItems: async (uid, fresh) => ({ items: fresh ? [item('u' + uid, 101, 1150)] : [item('t' + uid, 100, 1150)] }),
    send: async (o) => { plans7.push(o.plan.get.map(i => i.uaid).join()); return plans7.length === 1 ? { error: 'One or more userAssets are invalid', status: 400 } : { ok: true, tradeId: 77 }; }
  });
  await reset(d7);
  await R.startJob(one(), d7, clock);
  await new Promise(res => setTimeout(res, 10));
  const j7 = await R.getJob();
  check('item parti : offre remontée et renvoyée une fois', plans7.join('|') === 't11|u11' && j7.stats.sent === 1 && j7.stats.errors === 0
    && j7.log.some(e => e.kind === 'sent' && e.retried));

  // Refus lié à ses réglages de trade : sauté, pas une panne, mes items ne prennent pas d'échec.
  const d8 = deps({ send: async () => ({ error: "This user's privacy settings are too strict", status: 400 }) });
  await reset(d8);
  await R.startJob(one(), d8, clock);
  await new Promise(res => setTimeout(res, 10));
  const j8 = await R.getJob();
  check('refus « privacy » : sauté (n\'accepte pas les trades), pas compté en erreur', j8.stats.errors === 0 && !Object.keys(j8.fails || {}).length
    && j8.log.some(e => e.reason === 'cannot-trade'));

  // Roblox freine encore : la pause s'allonge (2 puis 5 min), un envoi réussi remet à zéro.
  const d9 = deps({ send: async () => ({ error: 'Too many requests', status: 429 }) });
  await reset(d9);
  await R.startJob(one(), d9, clock);
  await new Promise(res => setTimeout(res, 10));
  const p1 = (await R.getJob()).pauseUntil - now;
  now += p1 + 1000; await R.massTick(d9, clock);
  const j9 = await R.getJob();
  check('429 de suite : pause de 2 min, puis de 5', p1 === 2 * 60e3 && j9.pauseUntil - now === 5 * 60e3 && j9.limits === 2);
  await reset(d9);

  // Arrêté pendant un tour (lecture d'inventaire lente) : rien ne part, et la fin du tour ne relance pas le job.
  let stopped = false;
  const d10 = deps({ theirItems: async (uid) => { if (!stopped) { stopped = true; await R.controlJob('stop', d10, clock); } return { items: [item('t' + uid, 100, 1150)] }; } });
  await R.startJob(one(), d10, clock);
  await new Promise(res => setTimeout(res, 10));
  const j10 = await R.getJob();
  check('arrêté pendant un tour : rien n\'est envoyé et le job reste arrêté', d10.sent.length === 0 && j10.status === 'stopped');
  await reset(d10);
  let paused = false;
  const d11 = deps({ theirItems: async (uid) => { if (!paused) { paused = true; await R.controlJob('pause', d11, clock); } return { items: [item('t' + uid, 100, 1150)] }; } });
  await R.startJob(one(), d11, clock);
  await new Promise(res => setTimeout(res, 10));
  check('mis en pause pendant un tour : rien n\'est envoyé, le joueur attend la reprise', d11.sent.length === 0 && (await R.getJob()).status === 'paused');
  await R.controlJob('resume', d11, clock); await R.massTick(d11, clock);
  check('… et part à la reprise', d11.sent.length === 1);
  await reset(d11);
}

{
  // Base RAP, perte voulue : −89,97 % au RAP mais −90,7 % en value. Le planificateur ne la propose plus (le contrôle
  // d'avant envoi l'aurait bloquée et le joueur était perdu) ; il prend l'offre qui reste sous le plafond.
  const mine = [item('g1', 1, 7000, { rap: 6651 }), item('g2', 2, 7000, { rap: 6338 })];
  const theirs = [item('t1', 100, 1302), item('t2', 101, 1500)];
  const cfg = cfgOf({ give: ['g1', 'g2'], margin: { unit: 'abs', min: -20000, max: -5000 }, extra: [['strategy', { kind: 'standard', basis: 'rap' }]] });
  const p = M.planOffer(mine, theirs, cfg);
  check('plafond de −90 % : le planificateur le respecte aussi en value', p.skip || !M.guardPlan(p, mine, theirs, cfg));
}

console.log('\nFlip : écouler un item avec une perte fixée en R$');
{
  const tpl = M.fromTemplate('flip');
  check('modèle Flip : un lot fixe à choisir, perte comptée en R$', blk(tpl, 'give').mode === 'fixed'
    && blk(tpl, 'margin').unit === 'abs'
    && M.validateFlow(tpl).some(p => p.level === 'error' && p.msg.startsWith('Choisis au moins un item à donner')));

  // L'exemple : un projected à 60 000 (sans value, donc compté à son RAP), contre 45 000 à 50 000.
  const flip = (margin, give = [{ uaid: 'p' }]) => M.compileFlow(build([['list', { users: [{ id: 5 }] }], ['account'], ['give', { mode: 'fixed', items: give }],
    ['strategy', { kind: 'flip', basis: 'value' }], ['request', { max: 4, demand: 3 }], ['margin', margin], ['pace']]));
  const cfg = flip({ unit: 'abs', min: -15000, max: -10000 });
  const mine = [item('p', 1, 60000, { noValue: true, projected: true })];
  const theirs = [item('a', 10, 30000), item('b', 11, 17000), item('c', 12, 20000), item('d', 13, 70000),
    item('e', 14, 47000, { projected: true }), item('f', 15, 48000, { demand: 1 }), item('h', 16, 46000, { noValue: true })];
  const plan = M.planOffer(mine, theirs, cfg);
  check('mon projected sans value peut partir (compté à son RAP)', !plan.skip && plan.give[0].uaid === 'p');
  check('il reçoit entre 45 000 et 50 000', plan.getValue >= 45000 && plan.getValue <= 50000);
  check('rien de projected, peu demandé ou sans value en échange', plan.get.every(i => ['a', 'b', 'c'].includes(i.uaid)));
  check('le journal garde la marge en %, l\'écart en R$ à part', plan.margin === Math.round(M.pct(60000, plan.getValue) * 10) / 10 && plan.gap === plan.getValue - 60000);
  check('le contrôle avant envoi accepte mon item sans value', M.guardPlan(plan, mine, theirs, cfg) === null);
  check('… mais pas un item sans value chez lui', M.guardPlan({ ...plan, get: [theirs[6]] }, mine, theirs, cfg) === 'no-value');
  check('une perte au-delà de −15 000 ne part pas', M.planOffer(mine, [item('a', 10, 44000)], cfg).skip === 'no-match');
  check('un gain au-delà du maximum non plus', M.planOffer(mine, [item('a', 10, 52000)], cfg).skip === 'no-match');
  check('jamais plus de 90 % de perte, même avec un minimum énorme',
    M.planOffer(mine, [item('a', 10, 5000)], flip({ unit: 'abs', min: -1e6, max: 0 })).skip === 'no-match');
  check('le même réglage en % donne la même fourchette', !M.planOffer(mine, theirs, flip({ min: -25, max: -16.7 })).skip);
  check('en R$, la validation ne parle pas de 90 %', !M.validateFlow(build([['list', { users: [{ id: 5 }] }], ['account'], ['give', { mode: 'fixed', items: [{ uaid: 'p' }] }],
    ['request'], ['margin', { unit: 'abs', min: -50000, max: -100 }], ['pace']])).some(p => p.level === 'error'));
}
{
  // Surveillance d'un flip envoyé : le plancher est en R$, mon côté compte à son RAP.
  let now = 3e12;
  const clock = () => now;
  store.set('massOpen', [{ id: '77', at: now, job: 'x', floor: -15000, unit: 'abs', margin: -20, give: [{ a: 1, b: 0 }], get: [{ a: 10, b: 0 }] }]);
  let theirWorth = 48000;
  const mineFlags = [];
  const declined = [];
  const dw = { values: async () => ({ ready: true, stale: false, ts: now }),
    worth: async (refs, mine) => { if (refs[0].a === 1) { mineFlags.push(!!mine); return 60000; } return theirWorth; },
    decline: async (id) => { declined.push(id); return { ok: true }; } };
  check('flip à −12 000 pour un plancher à −15 000 : gardé', (await R.massWatch(dw, clock)).length === 0 && mineFlags.every(Boolean));
  theirWorth = 44000;
  const done = await R.massWatch(dw, clock);
  check('ses items tombent, perte de 16 000 : annulé', declined.join() === '77' && done[0].now === Math.round(M.pct(60000, 44000) * 10) / 10);
}

console.log('\nGroupes d’items : « Tout mon inventaire » limité à un genre');
{
  const all = (group) => M.compileFlow(build([['list', { users: [{ id: 5 }] }], ['account'], ['give', { mode: 'all', max: 1, group }], ['request'], ['margin', { min: -50, max: 500 }], ['pace']]));
  const mine = [item('v', 1, 1000), item('p', 2, 1200, { projected: true }), item('r', 3, 900, { noValue: true }), item('d', 4, 800, { demand: 1 })];
  const pool = (g) => M.givePool(mine, all(g), () => 0.5).map(i => i.uaid).sort().join();
  check('groupe compilé, inconnu = tous', all('projected').give.group === 'projected' && all('nimporte').give.group === 'all' && all(undefined).give.group === 'all');
  check('Projecteds : seulement mes projecteds', pool('projected') === 'p');
  check('RAP seulement : seulement mes items sans value', pool('rap') === 'r');
  check('Avec value : pas les items sans value', pool('value') === 'd,p,v');
  check('Bonne demande : demande 3 et plus', pool('demand') === 'p,r,v');
  check('Tous : tout l’inventaire utilisable', pool('all') === 'd,p,r,v');
  check('une offre se monte depuis le groupe', M.planOffer(mine, [item('t', 9, 1250)], all('projected')).give?.[0]?.uaid === 'p');
}

console.log('\nPartenaires récents : qui compte, période, fréquence, ordre');
{
  const now = 5e12, D = 86400e3;
  const t = (d, dir, done = false) => ({ at: now - d * D, dir, done });
  const journal = [
    { id: 1, name: 'conclu', trades: [t(2, 'in', true)] },
    { id: 2, name: 'recu', trades: [t(1, 'in')] },
    { id: 3, name: 'envoye', trades: [t(0.5, 'out')] },
    { id: 4, name: 'habitue', trades: [t(3, 'in', true), t(10, 'out', true), t(20, 'in')] },
    { id: 5, name: 'vieux', trades: [t(100, 'in', true)] }
  ];
  const src = (over = {}) => M.compileSource({ ...M.newBlock('partners'), ...over });
  const ids = (over) => M.pickPartners(journal, src(over), now).map(p => p.id).join();
  check('par défaut : conclus + reçus, 30 j, plus récents d\'abord (pas les offres envoyées)', ids() === '2,1,4');
  check('« Offres envoyées » ajoute les joueurs contactés', ids({ kinds: ['done', 'in', 'out'] }) === '3,2,1,4');
  check('seulement les trades conclus', ids({ kinds: ['done'] }) === '1,4');
  check('la période compte', ids({ days: 365 }) === '2,1,4,5' && ids({ days: 1 }) === '2');
  check('au moins 2 trades sur la période : les habitués', ids({ minTrades: 2 }) === '4');
  check('les plus fréquents d\'abord', ids({ sort: 'often' }).startsWith('4'));
  check('la limite coupe la liste', ids({ max: 2 }) === '2,1');
  check('un ancien bloc (sans genres) garde tout le journal', M.compileSource({ type: 'partners', days: 30 }).kinds.join() === 'done,in,out');
  check('aucun genre coché : erreur à la validation', M.validateFlow(build([['partners', { kinds: [] }], ['account'], ['give', { mode: 'all' }], ['request'], ['margin'], ['pace']]))
    .some(p => p.level === 'error' && p.msg === 'Choisis au moins un genre de trade'));
}

console.log('\nNe pas contacter : ta liste et les bots de Neuronal');
{
  const spec = (ex) => build([['owners', { items: [{ id: 100, name: 'T' }] }], ['deny', ex], ['account'], ['give', { items: [{ uaid: 'g1' }, { uaid: 'g2' }] }],
    ['request'], ['margin'], ['pace', { maxTrades: 5 }]]);
  const f = spec({ users: [{ id: 12, name: 'nope' }] });
  const cfg = M.compileFlow(f);
  check('le bloc est relié comme une source mais ne donne pas de cibles', cfg.targets.length === 1 && cfg.targets[0].source === 'owners');
  check('il se compile en exclusions (bots gardés par défaut)', JSON.stringify(cfg.exclude) === JSON.stringify({ ids: [12], bots: true }));
  check('seul, il ne compte pas comme une source de cibles', M.validateFlow(build([['deny'], ['account'], ['give', { mode: 'all' }], ['request'], ['margin'], ['pace']]))
    .some(p => p.msg === 'Relie au moins une source de cibles à la chaîne'));
  check('vide et sans les bots : prévenu', M.validateFlow(spec({ users: [], bots: false })).some(p => p.level === 'warn' && p.msg.startsWith('Personne à écarter')));
  check('sans le bloc : pas d’exclusion', M.compileFlow(ready()).exclude === null);

  const job = { cfg, seen: {}, queue: [], log: [], src: cfg.targets.map(t => ({ ...t, at: 0, cursor: '', done: false })) };
  const d = deps({ bots: async () => [13] });
  const got = [];
  for (let t; (t = await R.nextTarget(job, d));) got.push(t.id);
  check('ni ta liste (12) ni un bot (13) ne sont mis en file', got.join() === '1,11,14');
  const job2 = { cfg, seen: {}, queue: [], log: [], src: cfg.targets.map(t => ({ ...t, at: 0, cursor: '', done: false })) };
  const got2 = [];
  for (let t; (t = await R.nextTarget(job2, deps({ bots: async () => { throw new Error('404'); } })));) got2.push(t.id);
  check('liste Neuronal indisponible : ta liste reste écartée, le journal le dit', got2.join() === '1,11,13,14' && job2.log.some(e => e.kind === 'info'));
}

console.log('\nProfile discovery en continu');
{
  const cfg = M.compileFlow(build([['discovery', { watch: true, max: 2 }], ['account'], ['give', { mode: 'all' }], ['request'], ['margin'], ['pace']]));
  check('le réglage « en continu » est compilé', cfg.targets[0].watch === true);
  const dflt = M.compileFlow(build([['discovery'], ['account'], ['give', { mode: 'all' }], ['request'], ['margin'], ['pace']]));
  check('branché à Profile discovery : en continu d’office, et l’envoi sans fin', dflt.targets[0].watch === true && dflt.pace.endless === true);
  check('décoché, ou sans Profile discovery : le nombre de trades vaut', M.compileFlow(build([['discovery', { watch: false }], ['account'], ['give', { mode: 'all' }], ['request'], ['margin'], ['pace']])).pace.endless === false
    && M.compileFlow(ready()).pace.endless === false);
  let list = [{ id: 21, at: 1 }, { id: 22, at: 3 }, { id: 23, at: 2 }];
  const d = deps({ profiles: async () => list });
  const job = { cfg, seen: {}, queue: [], log: [], src: cfg.targets.map(t => ({ ...t, at: 0, cursor: '', done: false })) };
  let now = 1e12;
  const a1 = await R.nextTarget(job, d, now), a2 = await R.nextTarget(job, d, now);
  check('les plus récents d’abord, dans la limite du départ', a1.id === 22 && a2.id === 23);
  const w = await R.nextTarget(job, d, now);
  check('liste vidée : la source attend (2 min) au lieu de finir', w?.wait === now + 120e3 && !job.src[0].done);
  check('… et ne relit pas Neuronal avant l’heure', (await R.nextTarget(job, d, now + 60e3))?.wait === now + 120e3);
  list = [...list, { id: 24, at: 9 }];
  now += 121e3;
  check('un nouveau profil arrive : il est contacté, les anciens jamais deux fois', (await R.nextTarget(job, d, now))?.id === 24);
  const plain = M.compileFlow(build([['discovery', { max: 2, watch: false }], ['account'], ['give', { mode: 'all' }], ['request'], ['margin'], ['pace']]));
  const job2 = { cfg: plain, seen: {}, queue: [], log: [], src: plain.targets.map(t => ({ ...t, at: 0, cursor: '', done: false })) };
  await R.nextTarget(job2, d, now); await R.nextTarget(job2, d, now);
  check('sans « en continu » : la liste vidée, plus de cibles', await R.nextTarget(job2, d, now) === null);
}

console.log('\nListe définie : coller, importer, exporter, nettoyer');
{
  const p = M.parseUserList(`username,userId
1. Builderman
- @Roblox
https://www.roblox.com/users/156/profile
https://www.roblox.com/fr/users/261/profile
  builderman  ,  stickmasterluke ; 1234
bob,999
hé ho !`);
  check('pseudos, @, puces et numéros lus, en-tête CSV sauté', JSON.stringify(p.names) === JSON.stringify(['Builderman', 'Roblox', 'stickmasterluke']));
  check('liens de profil (avec langue), IDs et lignes « pseudo,ID » lus', JSON.stringify(p.ids) === JSON.stringify([{ id: 156, name: '' }, { id: 261, name: '' }, { id: 1234, name: '' }, { id: 999, name: 'bob' }]));
  check('un numéro de liste (« 1. ») n’est pas pris pour l’ID 1', !p.ids.some(u => u.id === 1));
  check('doublons retirés (casse ignorée), le reste signalé illisible, la ponctuation seule ignorée', p.names.length === 3 && JSON.stringify(p.bad) === JSON.stringify(['hé', 'ho']));
  const users = [{ id: 156, name: 'builderman' }, { id: 1, name: 'Roblox' }, { id: 77, name: '' }];
  check('l’export se relit tel quel', JSON.stringify(M.parseUserList(M.formatUserList(users)).ids) === JSON.stringify(users));
  const long = M.parseUserList('@roblox_user_182559943\nroblox_user_182559944,182559944');
  check('pseudo donné d’office par Roblox (plus de 20 caractères)', long.names[0] === 'roblox_user_182559943' && long.ids[0]?.name === 'roblox_user_182559944' && !long.bad.length);
  const j = M.parseUserList('[156, "Roblox", {"id": 1234, "name": "x"}, {"name": "bob"}]');
  check('JSON lu (nombres, pseudos, objets)', j.ids.length === 2 && j.ids[1].name === 'x' && JSON.stringify(j.names) === JSON.stringify(['Roblox', 'bob']));
  check('JSON { users: [...] } lu', M.parseUserList('{"users":[{"id":5,"name":"a"}]}').ids[0]?.id === 5);

  const sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const body = JSON.parse(init.body || '{}');
    sent.push({ url: String(url), body });
    const data = String(url).endsWith('/v1/users')
      ? body.userIds.filter(id => id !== 13).map(id => ({ id, name: 'u' + id }))
      : body.usernames.filter(n => n !== 'ghost').map(n => ({ requestedUsername: n, id: n.length * 1000, name: n.toUpperCase() }));
    return new Response(JSON.stringify({ data }), { status: 200 });
  };
  const api = await import('../src/common/api.js');
  const r = await api.findUsers({ ids: Array.from({ length: 150 }, (_, i) => i + 1), names: ['abc', 'ghost'] });
  check('150 IDs vérifiés en 2 requêtes, les pseudos en 1', sent.length === 3 && sent[0].body.userIds.length === 100 && sent[1].body.userIds.length === 50);
  check('les comptes bannis sont exclus côté Roblox', sent.every(s => s.body.excludeBannedUsers === true));
  check('pseudo actuel rendu, absents listés', r.users.length === 150 && r.users[0].name === 'u1' && r.users.at(-1).name === 'ABC'
    && JSON.stringify(r.missing) === JSON.stringify(['13', 'ghost']));
}

console.log('\nToile : plusieurs blocs à la fois (copier, coller, retirer)');
{
  const f0 = M.starterFlow();
  const acc = idOf(f0, 'account'), off = idOf(f0, 'give'), list = idOf(f0, 'list'), pace = idOf(f0, 'pace');
  const fbb = M.newBlock('fallback');
  const f = M.connect({ ...f0, blocks: [...f0.blocks, fbb] }, off, fbb.id, true);
  const clip = M.copyBlocks(f, [acc, list, off, fbb.id]);
  check('copier laisse le Compte et garde la liaison entre les blocs copiés', clip.blocks.length === 3 && !clip.blocks.some(b => b.type === 'account')
    && clip.links.length === 1 && clip.links[0].from === off && clip.links[0].to === fbb.id && clip.links[0].alt === true);
  clip.blocks.find(b => b.type === 'list').users = [{ id: 1, name: 'a' }];
  check('la copie est détachée du scénario', !f.blocks.find(b => b.id === list).users?.length);
  const r = M.pasteBlocks(f, clip, 40, 40);
  const pasted = r.flow.blocks.find(b => b.id === r.ids[0]);
  check('coller : la source et Items donnés reviennent (le Repli est unique), décalés, avec un nouvel ID',
    r.ids.length === 2 && pasted.type === 'list' && pasted.id !== list && pasted.users[0].name === 'a'
    && pasted.x === f.blocks.find(b => b.id === list).x + 40 && r.skipped.join() === 'fallback');
  const g = M.removeBlocks({ ...f, blocks: f.blocks.filter(b => b.type !== 'list'), links: f.links.filter(l => l.from !== list) }, [acc, off, fbb.id]);
  check('retirer plusieurs blocs garde le Compte et recoud la chaîne', g.blocks.map(b => b.type).join() === 'account,request,margin,pace'
    && g.links.length === 3 && g.links.some(l => l.from === acc && l.to === idOf(f0, 'request')));
  const two = M.pasteBlocks({ ...f, blocks: [f.blocks.find(b => b.id === acc)], links: [] }, M.copyBlocks(f, [off, fbb.id]));
  check('coller deux blocs reliés par un « Sinon » recrée cette liaison entre les copies', two.ids.length === 2 && two.flow.links.length === 1
    && two.flow.links[0].from === two.ids[0] && two.flow.links[0].to === two.ids[1] && two.flow.links[0].alt === true);
}

console.log('\nProjected flip : chaque projected à son prix');
{
  const pf = (items, extra = []) => M.compileFlow(build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
    ['give', { mode: 'proj', items }], ['strategy', { kind: 'flip' }], ['request', { max: 2 }], ...extra, ['pace']]));
  const mine = [item('p1', 1, 10000, { rap: 15000, projected: true }), item('p2', 2, 5000, { rap: 8000, projected: true })];
  const loss = pf([{ uaid: 'p1', aim: 'loss', amt: 2000, on: 'value' }]);
  check('compilé : un projected par trade, sa fourchette en R$', loss.give.max === 1 && loss.give.prices.p1.min === -2000 && loss.give.prices.p1.max === 0 && loss.give.prices.p1.unit === 'abs');
  const a = M.planOffer(mine, [item('t1', 100, 8500), item('t2', 101, 7000)], loss);
  check('perte acceptée : ce projected, seul, et au pire 2 000 de value perdus', !a.skip && a.give.length === 1 && a.give[0].uaid === 'p1' && a.getValue >= 8000 && a.getValue <= 10000);
  check('… pas au-delà : 7 000 seul ne passe pas', M.planOffer(mine, [item('t2', 101, 7000)], loss).skip === 'no-match');
  const eq = pf([{ uaid: 'p1', aim: 'equal', on: 'rap' }]);
  const b = M.planOffer(mine, [item('t3', 102, 14800), item('t4', 103, 13000)], eq);
  check('égal au RAP : à 3 % près du RAP du projected', !b.skip && Math.abs(b.getRap - 15000) <= 450);
  const gain = pf([{ uaid: 'p2', aim: 'gain', amt: 1000, on: 'value' }]);
  check('overpay : au moins 1 000 de plus en value', M.planOffer(mine, [item('t5', 104, 5500)], gain).skip === 'no-match'
    && M.planOffer(mine, [item('t6', 105, 6200)], gain).getValue === 6200);
  const both = pf([{ uaid: 'p1', aim: 'loss', amt: 2000, on: 'value' }, { uaid: 'p2', aim: 'gain', amt: 1000, on: 'value' }]);
  check('plusieurs projecteds : chacun garde son prix', M.planOffer(mine, [item('t6', 105, 6200)], both).give[0].uaid === 'p2'
    && M.planOffer(mine, [item('t1', 100, 8500)], both).give[0].uaid === 'p1');
  const plan = M.planOffer(mine, [item('t1', 100, 8500)], loss);
  check('juste avant l’envoi : le plancher est celui de ce projected', M.guardPlan(plan, mine, [item('t1', 100, 8500)], loss) === null
    && M.guardPlan(plan, mine, [item('t1', 100, 7500)], loss) === 'value-loss');
  const bad = (items) => M.validateFlow(build([['list', { users: [{ id: 1 }] }], ['account'], ['give', { mode: 'proj', items }], ['request'], ['pace']])).filter(x => x.level === 'error').map(x => x.msg || x.text || x.message).join('|');
  check('validation : au moins un projected, et un montant pour une perte ou un overpay', /projecteds/.test(bad([])) && /montant/.test(bad([{ uaid: 'p1', name: 'X', aim: 'loss', amt: 0 }]))
    && !/montant/.test(bad([{ uaid: 'p1', aim: 'equal' }])));
  const lost = [{ ...mine[0], projected: false }, mine[1]], theirs = [item('t6', 105, 6200), item('t1', 100, 8500)];
  check('plus projected : ce projected ne part plus, les autres si', M.planOffer(lost, theirs, both).give[0].uaid === 'p2'
    && M.unprojected(lost, both.give).map(i => i.uaid).join() === 'p1');
  const hand = pf([{ uaid: 'p1', aim: 'loss', amt: 2000, on: 'value', manual: true }]);
  check('ajouté à la main : part sans être projected', hand.give.manual.join() === 'p1' && !M.unprojected(lost, hand.give).length
    && M.planOffer(lost, [item('t1', 100, 8500)], hand).give[0].uaid === 'p1' && !('manual' in loss.give));
  const tpl = M.fromTemplate('pflip');
  check('modèle Projected flip : Mes projecteds, stratégie Flip', M.chainOf(tpl).map(b => b.type).join() === 'account,give,strategy,request,pace'
    && blk(tpl, 'give').mode === 'proj' && blk(tpl, 'strategy').kind === 'flip');
}

console.log('\nProjected flip : Smart, et le mode test');
{
  const pf = (items) => M.compileFlow(build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
    ['give', { mode: 'proj', items }], ['strategy', { kind: 'flip' }], ['request', { max: 1 }], ['pace']]));
  // Mon projected : value 10 000, RAP 15 000. Smart : le plus de value pour moi, lui au moins +5 % au RAP (son RAP ≤ 14 285).
  const mine = [item('p1', 1, 10000, { rap: 15000, projected: true })];
  const smart = pf([{ uaid: 'p1', aim: 'smart' }]);
  const theirs = [item('a', 100, 10500, { rap: 11000 }), item('b', 101, 12500, { rap: 14000 }), item('c', 102, 13500, { rap: 16000 })];
  const s1 = M.planOffer(mine, theirs, smart);
  check('Smart : prend le plus de value pour moi tant qu’il gagne au RAP', !s1.skip && s1.get[0].uaid === 'b');
  check('… et laisse ce qui lui ferait perdre au RAP', M.planOffer(mine, [theirs[2]], smart).skip === 'no-match');
  // Smart en RAP : le plus de RAP pour moi (jusqu'à +40 %), lui voit un trade égal en value (à 3 % près).
  const sRap = M.planOffer(mine, [item('a', 100, 10100, { rap: 16000 }), item('b', 101, 10200, { rap: 19000 }),
    item('c', 102, 12000, { rap: 20000 }), item('d', 103, 10000, { rap: 25000 })], pf([{ uaid: 'p1', aim: 'smart', on: 'rap' }]));
  check('Smart en RAP : le plus de RAP pour moi, à value égale, sans dépasser +40 %', !sRap.skip && sRap.get[0].uaid === 'b');
  // « Value et RAP » resté d'avant : lu comme Smart en value ; le joueur ne perd jamais au RAP (DawetAyu20 : −5,1 %).
  const both = pf([{ uaid: 'p1', aim: 'smart', on: 'both' }]);
  const sb = M.planOffer(mine, [item('e', 104, 10900, { rap: 15100 }), item('f', 105, 12500, { rap: 14000 })], both);
  check('Smart « value et RAP » d’avant : jamais une offre où le joueur perd au RAP', !sb.skip && sb.get[0].uaid === 'f' && sb.theirRap >= 5);
  // Partage du gain : plus à droite, RoNote préfère son gain au RAP, toujours une win en value pour moi.
  const sh = (share) => M.compileFlow(build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
    ['give', { mode: 'proj', share, items: [{ uaid: 'p1', aim: 'smart' }] }], ['strategy', { kind: 'flip' }], ['request', { max: 1 }], ['pace']]));
  const opts = [item('x', 110, 12500, { rap: 14000 }), item('y', 111, 10600, { rap: 10800 })];
  const s0 = M.planOffer(mine, opts, sh(0)), s100 = M.planOffer(mine, opts, sh(100));
  check('partage à 0 : le plus de value pour moi', s0.get[0].uaid === 'x');
  check('partage à 100 : la plus grosse win au RAP pour lui, toujours en gain de value pour moi', s100.get[0].uaid === 'y' && s100.margin >= 0);
  check('… pas de montant à régler', !M.validateFlow(build([['list', { users: [{ id: 1 }] }], ['account'], ['give', { mode: 'proj', items: [{ uaid: 'p1', name: 'X', aim: 'smart' }] }], ['request'], ['pace']]))
    .some(x => x.level === 'error'));

  let now = 2e12;
  const clock = () => now;
  store.clear();
  const posted = [];
  const d = deps({ myItems: async () => mine, theirItems: async (uid) => uid === 13 ? { private: true, items: [] } : { items: [item('t' + uid, 100 + uid, 12500, { rap: 14000 })] },
    simHook: async (e) => { posted.push(e.kind); }, simEnd: async () => { posted.push('end'); } });
  const flow = build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'], ['give', { mode: 'proj', items: [{ uaid: 'p1', aim: 'smart' }] }],
    ['strategy', { kind: 'flip' }], ['request', { max: 1 }], ['pace', { maxTrades: 2 }]]);
  const r = await R.startJob(flow, d, clock, { test: true });
  await new Promise(res => setTimeout(res, 10));
  const job = await R.getJob();
  const sims = job.log.filter(e => e.kind === 'sim');
  check('mode test : rien n’est envoyé', r.ok && job.test && d.sent.length === 0);
  check('… les trades simulés sont gardés, chaque item avec value et RAP', sims.length === 2 && sims[0].items.give[0].v === 10000 && sims[0].items.give[0].r === 15000 && sims[0].items.get[0].v === 12500);
  check('… et comptés jusqu’au nombre de trades, en un tour', job.stats.sent === 2 && job.status === 'done');
  check('… chaque trade simulé part sur Discord, puis le bilan, une fois', posted.join() === 'sim,sim,end');
  const S = await import('../src/common/mass-sims.js');
  check('webhook : seulement une URL de webhook Discord', S.isWebhook('https://discord.com/api/webhooks/123456789012/abcDEF_ghi-jklmnopqrstuvwxyz')
    && !S.isWebhook('https://evil.example/api/webhooks/1/x') && !S.isWebhook('https://discord.com/channels/1/2'));
  const msg = S.simMessage(sims[0], 'Mon test');
  check('le message Discord : aucune mention, les deux côtés, le bilan', msg.allowed_mentions.parse.length === 0 && msg.embeds[0].fields.length === 3
    && /10[\s,.\u202f]?000/.test(msg.embeds[0].fields[0].value) && /\+/.test(msg.embeds[0].fields[2].value));
  const withCard = S.simMessage(sims[0], 'Mon test', true);
  check('avec la carte : l’image jointe porte tout, le texte reste court', withCard.embeds[0].image.url === 'attachment://trade.png' && !withCard.embeds[0].fields);
  let sentInit = null;
  await S.postHook('https://discord.com/api/webhooks/123456789012/abcDEF_ghi-jklmnopqrstuvwxyz', withCard, async (u, init) => { sentInit = init; return { ok: true }; }, new Blob(['png']));
  check('… envoyée en pièce jointe (trade.png)', sentInit.body instanceof FormData && sentInit.body.get('files[0]').name === 'trade.png'
    && JSON.parse(sentInit.body.get('payload_json')).attachments[0].filename === 'trade.png');
  check('… sans URL valide, rien n’est posté', !(await S.postHook('https://evil.example/x', msg, async () => ({ ok: true }))));
  check('… sans laisser de « déjà contacté » ni de surveillance', !Object.keys((await chrome.storage.local.get('massSent')).massSent || {}).length
    && !((await chrome.storage.local.get('massOpen')).massOpen || []).length);
}

console.log('\nReplis : flip de projected, puis Free upgrade, puis Downgrade RAP');
{
  const flow = (then) => M.compileFlow(build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
    ['give', { mode: 'proj', items: [{ uaid: 'p1', aim: 'smart' }] }], ['strategy', { kind: 'flip', then }], ['request', { max: 2 }], ['margin', { min: 5, max: 30 }], ['pace']]));
  // Le projected (value 10 000) ne trouve rien chez lui (un seul item à 2 000) ; mes petits items RAP, si.
  const mine = [item('p1', 1, 10000, { rap: 15000, projected: true }), item('r1', 2, 600, { noValue: true }), item('r2', 3, 700, { noValue: true }),
    item('r3', 4, 500, { noValue: true }), item('big', 5, 5000, { noValue: true })];
  const theirs = [item('t1', 100, 2000, { rap: 1500 })];
  check('sans repli : rien', M.planOffer(mine, theirs, flow([])).skip);
  const f = M.planOffer(mine, theirs, flow(['freeup']), null, () => 0.5);
  check('repli Free upgrade : plusieurs petits items RAP contre son item à value', !f.skip && f.altKind === 'freeup' && f.give.length >= 2
    && f.give.every(i => i.noValue && i.uaid !== 'p1') && f.get[0].uaid === 't1');
  check('… contrôlé sur la config du repli', M.guardPlan(f, mine, theirs, flow(['freeup'])) === null);
  const theirs2 = [item('u1', 101, 2800), item('u2', 102, 2900)];
  const d = M.planOffer(mine, theirs2, flow(['downgrade']), null, () => 0.5);
  check('repli Downgrade RAP : un gros item RAP contre plusieurs items à value', !d.skip && d.altKind === 'downgrade' && d.give.length === 1 && d.give[0].uaid === 'big' && d.get.length === 2);
  check('la stratégie principale passe d’abord quand elle trouve', !M.planOffer(mine, [item('v', 103, 11500, { rap: 12000 })], flow(['freeup'])).alt);

  // 16 déc. : les replis sont un bloc à part. Un ancien `then` de la Stratégie devient ce bloc, relié juste après elle.
  const old = build([['account'], ['give'], ['strategy', { kind: 'flip', then: ['downgrade', 'freeup'] }], ['request'], ['pace']]);
  const fb = blk(old, 'fallback'), st = blk(old, 'strategy');
  check('ancien scénario : le repli devient un bloc Repli, branché sur le « Sinon » de la Stratégie', fb && !('then' in st) && fb.kinds.join() === 'downgrade,freeup'
    && M.chainOf(old).map(b => b.type).join() === 'account,give,strategy,request,pace' && M.altsOf(old)[0]?.root === st && M.altsOf(old)[0]?.block === fb);
  const linked = M.ensureGraph({ id: 'f', name: 'f', blocks: [['account'], ['give'], ['strategy', { kind: 'flip', then: ['freeup'] }], ['request'], ['pace']].map(([t, o]) => ({ ...M.newBlock(t), ...(o || {}) })) });
  check('… comme dans un scénario relié avant', M.chainOf(linked).map(b => b.type).join() === 'account,give,strategy,request,pace' && M.altsOf(linked)[0]?.block.type === 'fallback');
  const tuned = (over) => M.compileFlow(build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
    ['give', { mode: 'proj', items: [{ uaid: 'p1', aim: 'smart' }] }], ['strategy', { kind: 'flip' }], ['fallback', over], ['request', { max: 2 }], ['margin', { min: 5, max: 30 }], ['pace']]));
  const c = tuned({ kinds: ['freeup', 'downgrade'], giveMin: 3, giveMax: 3, getMax: 4, profit: 'own', min: 10, max: 50 });
  check('bloc Repli : ses réglages arrivent au moteur', c.then.length === 2 && c.then[0].minGive === 3 && c.then[0].give.max === 3
    && c.then[1].request.max === 4 && c.then[0].margin.min === 10 && c.then[0].margin.max === 50 && c.margin.min === 5);
  const f3 = M.planOffer(mine, theirs, tuned({ kinds: ['freeup'], giveMin: 3, giveMax: 3 }), null, () => 0.5);
  check('… le Free upgrade du repli donne exactement 3 items RAP', !f3.skip && f3.give.length === 3);
  check('… « comme le bloc Profit » garde la fourchette principale', tuned({ kinds: ['freeup'] }).then[0].margin.min === 5);
}

console.log('\nTrade ads en Smart : ce qu’il demande, ajouté si ça tient');
{
  const flowOf = (companions) => M.compileFlow(build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
    ['give', { mode: 'proj', dress: true, fillMax: 1, companions, items: [{ uaid: 'p1', aim: 'smart' }] }], ['strategy', { kind: 'flip' }], ['request', { max: 1 }], ['pace']]));
  const c = flowOf([{ uaid: 'w' }, { uaid: 'w2' }]);
  const mine = [item('p1', 1, 10000, { rap: 15000, projected: true }), item('w', 50, 1000), item('w2', 51, 9000)];
  const theirs = [item('t', 100, 13000, { rap: 13500 })];
  const p = M.planOffer(mine, theirs, { ...c, asks: ['a50', 'a51'] });
  check('item demandé mais pas coché : jamais ajouté', !M.planOffer(mine, theirs, { ...flowOf([]), asks: ['a50'] }).asked);
  check('l’item demandé qui tient : ajouté ; celui qui ferait perdre : laissé', !p.skip && p.asked === 1 && p.give.some(i => i.uaid === 'w') && !p.give.some(i => i.uaid === 'w2') && p.margin >= -3);
  check('sans annonce : rien d’ajouté', !M.planOffer(mine, theirs, c).asked && M.planOffer(mine, theirs, c).give.length === 1);
  check('la source Trade ads garde ce que l’annonce demande', M.pickDeals({ deals: [{ user: { id: 5, name: 'x' }, get: [{ id: 100 }], give: [{ id: 50 }], get_value: 1, at: 1 }] }, { grades: [], max: 5 })[0].asks[0] === 'a50');
}

{
  const c = M.compileFlow(build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
    ['give', { mode: 'proj', dress: true, fillMax: 'smart', companions: [{ uaid: 'ok' }], items: [{ uaid: 'p1', aim: 'smart' }] }], ['strategy', { kind: 'flip' }], ['request', { max: 2 }], ['pace']]));
  const mine = [item('p1', 1, 10000, { rap: 15000, projected: true }), item('ok', 2, 1000), item('no', 3, 1100), item('no2', 4, 900, { noValue: true })];
  const pl = M.planOffer(mine, [item('t', 100, 11500, { rap: 11800 }), item('t2', 101, 1000)], c);
  check('habillage : seulement les items cochés à côté du projected', !pl.skip && pl.give.every(i => ['p1', 'ok'].includes(i.uaid)));
}

console.log('\nBase du gain');
check('Free upgrade : la base reste la value même si « RAP » était resté coché',
  M.compileFlow(build([['discovery'], ['account'], ['give', { mode: 'all' }], ['strategy', { kind: 'freeup', basis: 'rap' }], ['request'], ['margin'], ['pace']])).basis === 'value');
check('Flip : la base choisie compte', M.compileFlow(build([['discovery'], ['account'], ['give', { mode: 'all' }], ['strategy', { kind: 'flip', basis: 'both' }], ['request'], ['margin'], ['pace']])).basis === 'both');

console.log('\nTri par Rolimon’s avant Roblox');
{
  store.clear();
  const asked = [];
  // 11 : rien chez lui chez Rolimon's ; 12 : une offre possible ; 13 : compte banni ; 14 : pas de scan (null).
  const d = deps({
    canTrade: async (uid) => { asked.push(uid); return true; },
    prescreen: async (uid) => uid === 11 ? { items: [] } : uid === 12 ? { items: [item('r12', 100, 1150)] } : uid === 13 ? { terminated: true } : null
  });
  const pv = await R.previewFlow(ready(), d, 5, () => 1e12);
  const why = Object.fromEntries(pv.log.filter(e => e.uid).map(e => [e.uid, e.reason || e.kind]));
  check('rien ne tombe chez Rolimon’s : écarté sans aucune requête Roblox', why[11] === 'no-candidates' && !asked.includes(11));
  check('compte banni : écarté sans requête Roblox', why[13] === 'terminated' && !asked.includes(13));
  check('une offre possible, ou pas de scan Rolimon’s : contrôlé chez Roblox comme avant', asked.includes(12) && asked.includes(14) && why[12] === 'offer');
  store.clear();
}

console.log('\nStats : ce qui peut encore partir aujourd’hui');
{
  const at = (h, m = 0, day = 16) => new Date(2026, 11, day, h, m).getTime();
  const now = at(20);
  // 98 envois sur 24 h : 3 hier à 21 h (reviennent à 21 h, avant minuit), 95 aujourd'hui à 10 h.
  const sent = [...Array(3).fill(at(21, 0, 15)), ...Array(95).fill(at(10)), at(10, 0, 14)];
  const run = { status: 'running', cfg: { pace: { maxTrades: 25, delay: 600 } }, stats: { sent: 5 }, nextAt: now };
  const r = M.sendRoom(sent, [run, null], now, 100);
  check('limite Roblox : 98 envois sur 24 h (un plus vieux ne compte plus), 2 places libres', r.sent === 98 && r.left === 2);
  // Le délai n'est qu'un minimum : avec un rythme constaté (un trade toutes les 40 min), la prévision le suit.
  const slow = { ...run, sentAt: [now - 80 * 60e3, now - 40 * 60e3, now] };
  check('rythme réel : 40 min entre deux trades constatées, pas les 10 min du délai', M.paceSeen(slow) === 40 * 60e3 && M.paceSeen(run) === 0
    && M.sendRoom([], [slow, null], now, 100).planned === 7 && M.sendRoom([], [run, null], now, 100).planned === 20);
  check('… 3 places reviennent avant minuit : 5 trades au plus aujourd’hui', r.freed === 3 && r.room === 5);
  check('reste à envoyer : 20 ; à 1 trade / 10 min jusqu’à minuit, plafonné par la limite', r.queued === 20 && r.planned === 5);
  check('la prochaine place revient 24 h après le plus vieil envoi', r.nextFree === at(21, 0, 15) + 864e5);
  const idle = M.sendRoom([], [{ ...run, status: 'paused' }, { ...run, test: true }], now, 100);
  check('envoi en pause : compté dans le reste, pas dans le rythme ; un test ne compte pas', idle.queued === 20 && idle.planned === 0 && idle.room === 100);
  check('jour local des envois', M.dayKey(at(23, 59)) === '2026-12-16' && M.dayKey(at(0, 1, 17)) === '2026-12-17');
}

console.log('\nProjected flip habillé');
{
  const pf = (give, max = 4) => M.compileFlow(build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
    ['give', { mode: 'proj', ...give }], ['strategy', { kind: 'flip' }], ['request', { max }], ['pace']]));
  // Projected value 10 000 (RAP 15 000). Accompagnement possible : f1, f2. Écartés : un autre projected, un rare, un item
  // en baisse, un à faible demande, un plus gros que la moitié du projected, un exclu.
  const mine = [item('p1', 1, 10000, { rap: 15000, projected: true }), item('f1', 2, 2000), item('f2', 3, 1500),
    item('p2', 5, 1800, { projected: true }), item('r', 6, 1700, { rare: true }), item('down', 7, 1600, { trend: 0 }),
    item('low', 8, 1400, { demand: 1 }), item('big', 9, 6000), item('ex', 10, 1300)];
  const theirs = [item('a', 100, 4000), item('b', 101, 3500), item('c', 102, 2600), item('d', 103, 1900), item('e', 104, 13500)];
  const equal = { items: [{ uaid: 'p1', aim: 'equal', on: 'value' }] };
  const plain = M.planOffer(mine, theirs, pf(equal));
  check('sans habillage : le projected seul', !plain.skip && plain.give.length === 1 && plain.give[0].uaid === 'p1');
  const dressed = pf({ ...equal, dress: true, except: [{ uaid: 'ex' }], fillMax: 2 });
  const c = M.pricedCfg(dressed, 'p1');
  check('accompagnement choisi par RoNote : ce qui se revend, ni projected, ni rare, ni en baisse, ni trop gros, ni exclu',
    M.fillersFor(mine, c, mine[0]).map(i => i.uaid).join() === 'f1,f2');
  const d = M.planOffer(mine, theirs, dressed);
  const gv = d.give.reduce((n, i) => n + i.value, 0), tv = d.get.reduce((n, i) => n + i.value, 0);
  check('habillée : le projected est toujours dedans, avec de l’accompagnement', !d.skip && d.give.some(i => i.uaid === 'p1') && d.give.length > 1
    && d.give.every(i => ['p1', 'f1', 'f2'].includes(i.uaid)));
  check('… plusieurs items de son côté', d.get.length >= 3);
  check('… et le prix du projected tient sur tout le trade (égal à 3 %)', Math.abs(tv - gv) / gv <= 0.03 + 1e-9);
  check('… le contrôle avant l’envoi lit le prix du projected, où qu’il soit dans le lot',
    M.guardPlan({ ...d, give: [...d.give].reverse() }, mine, theirs, dressed) === null);
  const bare = M.planOffer([mine[0], mine[3], mine[8]], theirs, pf({ ...equal, dress: true, except: [{ uaid: 'ex' }] }));
  check('rien à ajouter : le projected seul, mais son côté garni', !bare.skip && bare.give.length === 1 && bare.get.length >= 2);
  // Habillage obligatoire (19 déc.) : rien à ajouter, le joueur est sauté ; sinon le projected n'est jamais seul.
  const must = { ...equal, dress: true, dressMust: true, except: [{ uaid: 'ex' }], fillMax: 2 };
  check('habillage obligatoire : rien à ajouter, sauté (no-fill)', M.planOffer([mine[0], mine[3], mine[8]], theirs, pf(must)).skip === 'no-fill');
  const md = M.planOffer(mine, theirs, pf(must));
  check('… et avec de quoi habiller, jamais le projected seul', !md.skip && md.give.length > 1 && md.give.some(i => i.uaid === 'p1'));
  check('… sans la case, les réglages compilés ne changent pas (un envoi en cours ne passe pas pour modifié)', !('must' in dressed.give.dress) && !('strictFill' in c.give));
  // Plusieurs fois le même item : l'exemplaire le moins envoyé part, pour qu'un trade accepté n'invalide pas tous les autres.
  const twins = [mine[0], item('c1', 2, 2000), item('c2', 2, 2000)];
  const first = M.planOffer(twins, theirs, pf(must)), copy = first.give.find(i => i.uaid !== 'p1').uaid;
  const next = M.planOffer(twins, theirs, { ...pf(must), used: { [copy]: 1 } });
  check('même item en plusieurs exemplaires : on alterne', first.give.length === 2 && next.give.length === 2 && next.give.find(i => i.uaid !== 'p1').uaid !== copy);
  const held = M.planOffer(mine.map(i => i.uaid === 'p1' ? { ...i, onHold: true } : i), theirs, dressed);
  check('projected en hold : pas d’offre avec l’accompagnement seul', held.skip === 'no-give');
  // Smart (16 déc.) : le nombre choisi par RoNote, des items à value ET des items RAP seulement ; le projected compte à
  // son vrai prix (8 000), pas à son RAP (14 000).
  const sm = [item('p1', 1, 8000, { rap: 14000, projected: true }), item('f1', 2, 2000, { rap: 1800 }), item('f2', 3, 1500),
    item('r1', 4, 3000, { noValue: true, demand: -1, trend: -1 }), item('r2', 5, 2500, { noValue: true, demand: -1, trend: -1 }),
    item('bigr', 6, 8000, { noValue: true, demand: -1, trend: -1 }), item('low', 8, 1400, { demand: 1 })];
  const smartFlow = pf({ items: [{ uaid: 'p1', aim: 'smart', on: 'value' }], dress: true, fillMax: 'smart' });
  const sc = M.pricedCfg(smartFlow, 'p1');
  check('Smart : items à value et items RAP seulement, jamais plus de la moitié du RAP du projected',
    M.fillersFor(sm, sc, sm[0]).map(i => i.uaid).sort().join() === 'f1,f2,r1,r2');
  check('Smart : jusqu’à 3 items ajoutés, sans bonus au nombre', sc.give.max === 4 && sc.margin.spread === false && sc.give.minFill === 1);
  const st = [item('a', 100, 4000, { rap: 3600 }), item('b', 101, 3500, { rap: 3000 }), item('c', 102, 2600, { rap: 2500 }),
    item('d', 103, 1900, { rap: 1700 }), item('e', 104, 9000, { rap: 8500 }), item('g', 105, 6000, { rap: 5200 })];
  const so = M.planOffer(sm, st, smartFlow);
  const sum = (l, k) => l.reduce((n, i) => n + (i[k] || 0), 0);
  check('Smart : le projected avec au moins un item à côté', !so.skip && so.give.some(i => i.uaid === 'p1') && so.give.length >= 2 && so.give.length <= 4);
  check('… le joueur gagne au RAP, moi en value (le projected à son vrai prix)',
    sum(so.get, 'rap') < sum(so.give, 'rap') && sum(so.get, 'value') >= sum(so.give, 'value') * 0.97 - 1e-9);
  check('… le prix du projected tient au contrôle d’avant envoi', M.guardPlan(so, sm, st, smartFlow) === null);
  check('l’ancien accompagnement choisi à la main disparaît du scénario', !M.migrateFlow({ blocks: [{ id: 'g', type: 'give', fill: [{ uaid: 'x' }] }] }).blocks[0].fill);

  // L'Habillage est un bloc, branché sous Items donnés par sa sortie « Avec » (19 déc.).
  const old = build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'], ['give', { mode: 'proj', ...equal, dress: true, dressMust: true, fillMax: 2, except: [{ uaid: 'ex' }] }],
    ['strategy', { kind: 'flip' }], ['request'], ['pace']]);
  const og = blk(old, 'give'), od = blk(old, 'dress');
  check('un ancien habillage devient un bloc Habillage, relié par « Avec »', od && od.must === true && od.fillMax === 2 && od.except.length === 1
    && !('dress' in og) && !('dressMust' in og) && old.links.some(l => l.plus && l.from === og.id && l.to === od.id) && M.dressOf(old, og) === od);
  check('… hors de la chaîne, mais compté parmi les blocs qui servent', !M.chainOf(old).includes(od) && M.usedBlocks(old).includes(od) && !M.validateFlow(old).some(x => x.block === od.id));
  check('… converti une seule fois', M.ensureGraph(old).blocks.filter(b => b.type === 'dress').length === 1);
  // 20 déc. : l'enregistrement perdait le genre des liaisons (« Sinon », « Avec » revenaient en liaisons ordinaires).
  {
    const f0 = build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'], ['give', { mode: 'proj', ...equal, dress: true }], ['strategy', { kind: 'flip' }], ['request'], ['margin'], ['pace']]);
    const fb = M.newBlock('fallback'), m2 = M.newBlock('margin');
    let full = { ...f0, id: 'heal', blocks: [...f0.blocks, fb, m2] };
    full = M.connect(M.connect(full, blk(f0, 'strategy').id, fb.id, true), blk(f0, 'margin').id, m2.id, true);
    const kinds = (f) => f.links.filter(l => l.alt || l.plus).map(l => (l.alt ? 'alt' : 'plus')).sort().join();
    const saved = await R.saveFlow(full);
    check('enregistrer garde les « Sinon » et les « Avec »', kinds(saved) === 'alt,alt,plus' && M.sameCfg(M.compileFlow(saved), M.compileFlow(full)));
    const broken = { ...full, links: full.links.map(l => ({ from: l.from, to: l.to })) };
    const healed = M.ensureGraph(broken);
    check('un scénario enregistré sans le genre de ses liaisons les retrouve : rien n’est « non relié »', kinds(healed) === 'alt,alt,plus'
      && M.sameCfg(M.compileFlow(healed), M.compileFlow(full)) && !M.validateFlow(healed).some(x => /relié/.test(x.msg)) && M.validateFlow(broken).some(x => /relié/.test(x.msg)));
    check('… même si la liaison abîmée passait avant celle de la chaîne', kinds(M.ensureGraph({ ...broken, links: [...broken.links].reverse() })) === 'alt,alt,plus'
      && M.chainOf(M.ensureGraph({ ...broken, links: [...broken.links].reverse() })).length === M.chainOf(full).length);
  }
  const bare2 = build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'], ['give', { mode: 'proj', ...equal }], ['strategy', { kind: 'flip' }], ['request'], ['pace']]);
  const g2 = blk(bare2, 'give'), nd = M.newBlock('dress');
  const withBlock = { ...bare2, blocks: [...bare2.blocks, nd] };
  check('sans liaison « Avec », le bloc posé n’habille rien', !M.compileFlow(withBlock).give.dress);
  check('une liaison ordinaire vers l’Habillage est refusée, « Avec » depuis un autre bloc aussi',
    !!M.linkProblem(withBlock, g2.id, nd.id) && !!M.linkProblem(withBlock, blk(bare2, 'strategy').id, nd.id, 'plus') && !M.linkProblem(withBlock, g2.id, nd.id, 'plus'));
  const linked = M.connect(withBlock, g2.id, nd.id, 'plus');
  const dc = M.compileFlow(linked).give.dress;
  check('branché : l’offre est habillée, sans aucune clé nouvelle tant que rien n’est réglé',
    Object.keys(dc).sort().join() === 'except,max,only,smart' && dc.max === 2 && M.chainOf(linked).length === M.chainOf(bare2).length);
  check('… une seconde liaison « Avec » remplace la première', (() => { const n2 = M.newBlock('dress'); const f = M.connect({ ...linked, blocks: [...linked.blocks, n2] }, g2.id, n2.id, 'plus'); return f.links.filter(l => l.plus).length === 1 && M.dressOf(f, g2).id === n2.id; })());
  check('… le bloc retiré, l’offre repart seule', !M.compileFlow(M.removeBlock(linked, nd.id)).give.dress);
  check('… hors de « Mes projecteds », un avertissement', M.validateFlow({ ...linked, blocks: linked.blocks.map(b => (b.id === g2.id ? { ...b, mode: 'all' } : b)) }).some(x => x.block === nd.id && x.level === 'warn'));
  const tuned = (over, inv = mine) => { const f = { ...linked, blocks: linked.blocks.map(b => (b.id === nd.id ? { ...b, ...over } : b)) }; const cfg = M.compileFlow(f); return { cfg, ids: M.fillersFor(inv, M.pricedCfg(cfg, 'p1'), inv[0]).map(i => i.uaid) }; };
  check('poids 50 % : comme avant (le gros item reste dehors)', !('share' in tuned({ share: 50 }).cfg.give.dress) && !tuned({}).ids.includes('big'));
  check('poids 75 % : le gros item peut partir ; 25 % : plus que les petits', tuned({ share: 75 }).ids.includes('big') && tuned({ share: 25 }).ids.join() === 'f1,f2,ex'
    && tuned({ share: 25, except: [{ uaid: 'f1' }] }).ids.join() === 'f2,ex');
  check('demande Normale : l’item à demande 2 passe ; Élevée : plus aucun des items à demande 3',
    tuned({ demand: 2 }, [...mine, item('d2', 20, 1200, { demand: 2 })]).ids.includes('d2') && !tuned({}, [...mine, item('d2', 20, 1200, { demand: 2 })]).ids.includes('d2') && tuned({ demand: 4 }).ids.length === 0);
  check('demande « Toutes » : même l’item peu demandé et celui en baisse peuvent partir, jamais le rare ni l’autre projected',
    tuned({ demand: -1 }).ids.join() === 'f1,down,f2,low,ex' && tuned({ demand: -1 }).cfg.give.dress.demand === -1);
  check('genre : RAP seulement, ou les deux sans Smart', tuned({ kinds: 'rap' }, sm).ids.sort().join() === 'r1,r2' && tuned({ kinds: 'both' }, sm).ids.sort().join() === 'f1,f2,r1,r2'
    && tuned({}, sm).ids.sort().join() === 'f1,f2' && !('kinds' in tuned({ kinds: 'value' }).cfg.give.dress));
  check('lesquels : les plus petits en tête ; « Au hasard » (le défaut) n’ajoute aucune clé', tuned({ order: 'small' }).ids[0] === 'ex' && tuned({}).ids[0] === 'f1'
    && !('order' in tuned({}).cfg.give.dress) && !('order' in tuned({ order: 'random' }).cfg.give.dress) && tuned({ order: 'top' }).cfg.give.dress.order === 'top');
  // Au hasard (20 déc.) : une main tirée pour chaque joueur parmi tout ce qui convient.
  const rng = (seed) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const lots = [mine[0], ...Array.from({ length: 20 }, (_, k) => item('s' + k, 200 + k, 100 + k)), item('two', 300, 2000)];
  const rc = M.pricedCfg(tuned({}).cfg, 'p1'), tc = M.pricedCfg(tuned({ order: 'top' }).cfg, 'p1');
  const hands = [1, 2, 3, 4, 5, 6].map(k => M.fillersFor(lots, rc, lots[0], rng(k)).map(i => i.uaid).join());
  check('au hasard : une main de quelques items, différente d’un joueur à l’autre', hands.every(h => h.split(',').length === 5) && new Set(hands).size >= 5);
  check('… sans tirage, ou avec « Les plus gros » : toujours les mêmes', M.fillersFor(lots, rc, lots[0]).length === 11 && M.fillersFor(lots, rc, lots[0])[0].uaid === 'two'
    && M.fillersFor(lots, tc, lots[0], rng(1)).map(i => i.uaid).join() === M.fillersFor(lots, tc, lots[0], rng(2)).map(i => i.uaid).join());
  const pvr = M.dressPreview(linked, g2, lots);
  check('… l’aperçu montre tout ce qui convient, pas une main', pvr.random && pvr.total === 21 && pvr.items.length === 21);
  // Un seul item fait tenir l'offre (il faut ~2 000 à côté du projected) : la main ne l'a pas toujours, le repli si.
  const one = [item('t', 500, 12000)];
  const plans = Array.from({ length: 30 }, (_, k) => M.planOffer(lots, one, tuned({}).cfg, null, rng(k + 1)));
  check('… aucune offre avec la main tirée : RoNote réessaie avec tout ce qui convient', plans.every(pl => !pl.skip && pl.give.some(i => i.uaid === 'two') && pl.give.some(i => i.uaid === 'p1')));
  const many2 = [item('t', 500, 10250)];
  const sets = new Set(Array.from({ length: 30 }, (_, k) => M.planOffer(lots, many2, tuned({}).cfg, null, rng(k + 1))).map(pl => pl.skip || pl.give.map(i => i.uaid).sort().join()));
  check('… et d’un joueur à l’autre, l’accompagnement change', sets.size >= 5 && ![...sets].some(x => M.SKIP_LABEL[x]));
  const pv = M.dressPreview(linked, g2, mine);
  check('aperçu : le projected et ce qui peut partir à côté', pv.proj.uaid === 'p1' && pv.items.map(i => i.uaid).join() === 'f1,f2,ex' && M.dressPreview(withBlock, g2, mine) === null);
}

console.log('\nFree upgrade');
{
  const fu = (over = {}) => M.compileFlow(build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
    ['give', { mode: 'all', group: 'rap', max: 4, ...over.give }], ['strategy', { kind: 'freeup', basis: 'value', minGive: over.minGive ?? 2 }],
    ['request', { max: 1 }], ['margin', { min: 5, max: 40, theirMin: 5 }], ['pace']]));
  // Mes items RAP (sans value : value = RAP), un item à value à moi, un projected.
  const rapItem = (u, id, v) => item(u, id, v, { noValue: true });
  const mine = [rapItem('r1', 1, 3000), rapItem('r2', 2, 2500), rapItem('r3', 3, 2000), rapItem('r4', 4, 1500), rapItem('r5', 5, 1200),
    item('v1', 6, 9000), item('pj', 7, 5000, { rap: 9000, projected: true })];
  // Chez lui : value 10 000 pour un RAP 7 000 (la cible idéale), un projected, un item RAP seulement.
  const theirs = [item('t1', 100, 10000, { rap: 7000 }), item('tp', 101, 10000, { rap: 4000, projected: true }), item('tr', 102, 8000, { noValue: true })];
  const p = M.planOffer(mine, theirs, fu());
  const gv = p.give.reduce((n, i) => n + i.value, 0), gr = p.give.reduce((n, i) => n + i.rap, 0);
  check('free upgrade : seulement mes items RAP, au moins 2', !p.skip && p.give.length >= 2 && p.give.every(i => i.uaid.startsWith('r')));
  check('… contre son item à value (ni projected, ni RAP seul)', p.get.length === 1 && p.get[0].uaid === 't1');
  check('… je gagne en value', (10000 - gv) / gv >= 0.05 - 1e-9);
  check('… et lui gagne au RAP (overpay apparent)', (gr - 7000) / 7000 >= 0.05 - 1e-9);
  check('rien qui le fasse gagner au RAP : pas d’offre', M.planOffer(mine, [item('t2', 103, 10000)], fu()).skip === 'no-match');
  const one = M.planOffer([rapItem('big', 9, 7600), ...mine.slice(5)], theirs, fu({ minGive: 1 }));
  check('minimum à 1 : un seul item RAP peut suffire', !one.skip && one.give.length === 1 && one.give[0].uaid === 'big');
  check('minimum à 2 : un seul item RAP ne suffit pas', M.planOffer([rapItem('big', 9, 7600), ...mine.slice(5)], theirs, fu()).skip === 'no-give');
  check('le plafond doit laisser la place au minimum', M.validateFlow(build([['list', { users: [{ id: 1 }] }], ['account'], ['give', { mode: 'all', max: 1 }],
    ['strategy', { kind: 'freeup', minGive: 2 }], ['request'], ['pace']])).some(x => x.level === 'error' && /Free upgrade/.test(x.msg)));
}

console.log('\nRoNote Elite');
{
  check('modèles Elite : ceux qui passent par Neuronal, Projected flip, Free upgrade', Object.keys(M.TEMPLATES).filter(M.eliteTemplate).join() === 'pflip,pflipDress,freeup,projected,flip');
  check('… et ce qui les fait marcher, même monté à la main', M.eliteUses(build([['list'], ['account'], ['give', { mode: 'proj' }], ['request'], ['pace']]))
    && M.eliteUses(build([['list'], ['account'], ['give'], ['strategy', { kind: 'freeup' }], ['request'], ['pace']])));
  check('… le reste reste libre', !M.eliteUses(M.fromTemplate('owners')) && !M.eliteUses(M.fromTemplate('compose'))
    && !M.eliteUses(build([['list'], ['partners'], ['deny', { bots: true }], ['account'], ['give'], ['strategy', { kind: 'upgrade' }], ['request'], ['margin'], ['pace']])));
  check('… les stratégies qui rapportent sont Elite, Standard et Upgrade non', ['projected', 'flip', 'downgrade', 'freeup'].every(kind => M.eliteUses(build([['list'], ['account'], ['give'], ['strategy', { kind }], ['request'], ['pace']])))
    && !['standard', 'upgrade'].some(kind => M.eliteUses(build([['list'], ['account'], ['give'], ['strategy', { kind }], ['request'], ['pace']]))));
  check('… les sources Neuronal sont Elite', M.eliteUses(build([['discovery'], ['account'], ['give'], ['request'], ['pace']]))
    && M.eliteUses(build([['deals'], ['account'], ['give'], ['request'], ['pace']])));
  check('… un bloc débranché ne compte pas', !M.eliteUses({ ...build([['list'], ['account'], ['give'], ['request'], ['pace']]),
    blocks: [...build([['list'], ['account'], ['give'], ['request'], ['pace']]).blocks, { ...M.newBlock('strategy'), id: 'loose', kind: 'freeup' }] }));
}

console.log('\nProjecteds à leur prix : ils tournent');
{
  // Deux projecteds au même prix ; p1 tombe toujours mieux. Sans rotation, p1 partait à tout le monde.
  const mine = [item('p1', 1, 10000, { rap: 15000, projected: true }), item('p2', 2, 10000, { rap: 15000, projected: true })];
  const flow = build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
    ['give', { mode: 'proj', items: [{ uaid: 'p1', aim: 'equal', on: 'value' }, { uaid: 'p2', aim: 'equal', on: 'value' }] }],
    ['strategy', { kind: 'flip' }], ['request', { max: 1 }], ['pace', { maxTrades: 4 }]]);
  const cfg = M.compileFlow(flow);
  const theirs = [item('t', 100, 10000)];
  const first = M.planOffer(mine, theirs, cfg).give[0].uaid;
  check('à égalité d’envois : celui dont le prix tombe le mieux', !!first);
  check('… puis celui qui est le moins parti', M.planOffer(mine, theirs, { ...cfg, used: { [first]: 1 } }).give[0].uaid !== first);
  const three = M.compileFlow(build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'],
    ['give', { mode: 'proj', items: ['p1', 'p2', 'p3'].map(u => ({ uaid: u, aim: 'equal', on: 'value' })) }], ['strategy', { kind: 'flip' }], ['request', { max: 1 }], ['pace']]));
  check('… sans jamais sortir du prix : un projected qui ne colle pas n’est pas pris, même moins envoyé',
    M.planOffer([...mine, item('p3', 3, 30000, { projected: true })], theirs, { ...three, used: { p1: 3, p2: 3 } }).give[0].uaid !== 'p3');
  let now = 4e12;
  const clock = () => now;
  store.clear();
  const d = deps({ myItems: async () => mine, theirItems: async (uid) => (uid === 13 ? { private: true, items: [] } : { items: [item('t' + uid, 100, 10000)] }),
    owners: async () => ({ owners: [11, 12, 14, 15, 16, 17].map(id => ({ id })), next: '' }) });
  await R.startJob(flow, d, clock, { test: true });
  await new Promise(res => setTimeout(res, 10));
  const sims = (await R.getJob()).log.filter(e => e.kind === 'sim').map(e => e.items.give[0].u);
  check('sur un envoi : les deux projecteds partent tour à tour', sims.length === 4 && sims.filter(u => u === 'p1').length === 2 && sims.filter(u => u === 'p2').length === 2);
  // p2 absent : flippé si l'inventaire est complet, inconnu s'il ne l'est pas (Roblox n'a rendu qu'une partie).
  const gone = async (complete) => {
    store.clear();
    await R.startJob(flow, deps({ myItems: async () => Object.assign([mine[0]], complete ? {} : { complete: false }), theirItems: async () => ({ items: [item('t', 100, 10000)] }),
      owners: async () => ({ owners: [{ id: 11 }], next: '' }) }), clock, { test: true });
    await new Promise(res => setTimeout(res, 10));
    return (await R.getJob()).log.some(e => /parti de ton inventaire/.test(e.msg || ''));
  };
  check('un projected parti de l’inventaire : dit une fois, sauf si l’inventaire est incomplet', await gone(true) && !(await gone(false)));
}

console.log('\nAvant chaque envoi : Roblox dit oui');
{
  let now = 5e12;
  const clock = () => now;
  const run = async (canTrade) => {
    store.clear();
    let asked = 0;
    const d = deps({ canTrade: async (uid) => { asked++; return canTrade(uid); } });
    await R.startJob(ready(), d, clock);
    await new Promise(res => setTimeout(res, 10));
    return { d, job: await R.getJob(), asked };
  };
  let r = await run(() => null);
  check('Roblox ne répond pas (deux fois) : rien ne part, le joueur est sauté', r.d.sent.length === 0 && r.job.stats.why['cannot-check'] > 0 && r.asked >= 2);
  let calls = 0;
  r = await run(() => (++calls % 2 ? null : { canTrade: true, status: 'CanTrade' }));
  check('… pas de réponse puis « oui » : le trade part', r.d.sent.length === 1);
  r = await run(() => ({ canTrade: false, status: 'SenderCannotTrade' }));
  check('le refus vient de mon compte : pause, rien ne part, le joueur reste en tête de file', r.d.sent.length === 0 && r.job.status === 'paused' && r.job.reason === 'me-blocked' && r.job.queue[0]?.id === 11);
  r = await run(() => ({ canTrade: false, status: 'ReceiverPrivacySettingsTooRestrictive' }));
  check('le refus vient du joueur : sauté, l’envoi continue', r.d.sent.length === 0 && r.job.status !== 'paused' && r.job.stats.why['cannot-trade'] >= 4);
  r = await run(() => ({ limited: true }));
  check('vérification freinée par Roblox (429) : pause, pas d’envoi à l’aveugle', r.d.sent.length === 0 && r.job.pauseUntil > now);
}

console.log('\nDeux envois en parallèle (RoNote Elite)');
{
  let now = 6e12;
  const clock = () => now;
  store.clear(); alarms.clear();
  const long = (id) => ({ ...build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'], ['give', { items: [{ uaid: 'g1' }, { uaid: 'g2' }] }],
    ['request'], ['margin'], ['pace', { maxTrades: 10 }]]), id, name: id });
  const other = () => long('f2');
  const d = deps({ owners: async () => ({ owners: [11, 12, 14, 15, 16, 17, 18].map(id => ({ id })), next: '' }) });
  const a = await R.startJob(long('f'), d, clock, { slots: 2 });
  await new Promise(res => setTimeout(res, 10));
  check('sans Elite : une seule place', (await R.startJob(other(), d, clock, { slots: 1 })).error === 'busy');
  const b = await R.startJob(other(), d, clock, { slots: 2 });
  await new Promise(res => setTimeout(res, 10));
  check('avec Elite : un 2e scénario part dans le 2e emplacement, avec sa propre alarme', a.job.slot === 0 && b.job?.slot === 1 && alarms.has(R.alarmOf(1)) && alarms.has(R.alarmOf(0)));
  check('… le même joueur n’est pas contacté par les deux envois', d.sent.length === 2 && new Set(d.sent).size === 2);
  check('… pas de 3e place', (await R.startJob(long('f3'), d, clock, { slots: 2 })).error === 'busy');
  // Les tours des deux emplacements ne se mêlent jamais : lancés ensemble, ils passent l'un après l'autre.
  let inside = 0, overlap = false;
  const slow = deps({ owners: d.owners, theirItems: async (uid) => { inside++; if (inside > 1) overlap = true; await new Promise(res => setTimeout(res, 5)); inside--; return { items: [item('t' + uid, 100, 1150)] }; } });
  now += 10 * 60e3;
  await Promise.all([R.massTick(slow, clock, () => 0.5, 0), R.massTick(slow, clock, () => 0.5, 1)]);
  check('… leurs tours passent l’un après l’autre, jamais en même temps', !overlap && slow.sent.length === 2);
  // Roblox freine pendant l'envoi 1 : l'envoi 2 attend aussi (c'est le compte qui est freiné).
  const limited = deps({ owners: d.owners, send: async () => ({ error: 'Too many requests', status: 429 }) });
  now += 10 * 60e3;
  await R.massTick(limited, clock, () => 0.5, 0);
  const until = (await R.getJob(0)).pauseUntil;
  await R.massTick(d, clock, () => 0.5, 1);
  check('… Roblox freine l’un : l’autre fait la même pause', until > now && (await R.getJob(1)).pauseUntil === until && d.sent.length === 2);
  check('… et se contrôlent chacun de leur côté', (await R.controlJob('stop', d, clock, 1)).status === 'stopped' && (await R.getJob(0)).status === 'running');
  // La clé 2FA liée : un envoi qui s'arrête ne la rend pas tant que l'autre (avec Authentificateur) tourne.
  const T = await import('../src/common/totp.js');
  const withAuth = (id) => ({ ...build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'], ['auth'], ['give', { items: [{ uaid: 'g1' }, { uaid: 'g2' }] }],
    ['request'], ['margin'], ['pace', { maxTrades: 10 }]]), id, name: id });
  await R.controlJob('stop', d, clock, 0); await R.controlJob('stop', d, clock, 1);
  await R.controlJob('clear', d, clock, 0); await R.controlJob('clear', d, clock, 1);
  await T.holdForMass(7, 'JBSWY3DPEHPK3PXP');
  await R.startJob(withAuth('A'), d, clock, { slots: 2 }); await R.startJob(withAuth('B'), d, clock, { slots: 2 });
  await new Promise(res => setTimeout(res, 10));
  await R.controlJob('stop', d, clock, 1); await new Promise(res => setTimeout(res, 5));
  const kept = await T.massSecret(7) === 'JBSWY3DPEHPK3PXP';
  await R.controlJob('stop', d, clock, 0); await new Promise(res => setTimeout(res, 5));
  check('… la clé 2FA reste liée tant que l’autre envoi en a besoin, puis est rendue', kept && await T.massSecret(7) === null);
}

console.log('\nMode confirmation (développeur)');
{
  let now = 3e12;
  const clock = () => now;
  const tick = () => R.massTick(d, clock, () => 0.5);
  store.clear();
  let theirs = (uid) => ({ items: [item('t' + uid, 100, 1150)] });
  const d = deps({ theirItems: async (uid) => theirs(uid), sendLog: [] });
  const sendOrig = d.send;
  d.send = async (o) => { d.sendLog.push(o.plan.get.map(i => i.uaid).join()); return sendOrig(o); };
  const r = await R.startJob(ready(), d, clock, { confirm: true });
  await new Promise(res => setTimeout(res, 10));
  let job = await R.getJob();
  check('le premier trade s’arrête avant l’envoi, en pause « à confirmer »', r.ok && d.sent.length === 0 && job.status === 'paused' && job.reason === 'confirm');
  check('… le trade montré : le joueur et chaque item, avec value et RAP', job.ask?.uid === 11 && job.ask.items.give.length > 0 && job.ask.items.get[0].u === 't11');
  check('… « Reprendre » sans valider ne l’envoie pas : il revient à confirmer', (await R.controlJob('resume', d, clock), await new Promise(res => setTimeout(res, 10)), d.sent.length === 0 && (await R.getJob()).reason === 'confirm'));
  await R.controlJob('approve', d, clock); await new Promise(res => setTimeout(res, 10));
  job = await R.getJob();
  check('« Envoyer » : ce trade-là part, l’envoi reprend son rythme', d.sent.join() === '11' && d.sendLog[0] === 't11' && job.status === 'running' && !job.ask);
  now += 120e3; await tick();
  job = await R.getJob();
  check('… et le trade suivant attend à son tour', d.sent.length === 1 && job.reason === 'confirm' && job.ask?.uid === 12);
  // Son inventaire change entre l'affichage et la validation : l'offre remontée lui est remontrée, rien ne part.
  theirs = (uid) => ({ items: [item('n' + uid, 100, 1150)] });
  await R.controlJob('approve', d, clock); await new Promise(res => setTimeout(res, 10));
  job = await R.getJob();
  check('validé, mais l’offre a changé entre-temps : rien ne part, la nouvelle est montrée', d.sent.join() === '11' && job.reason === 'confirm' && job.ask?.uid === 12 && job.ask.items.get[0].u === 'n12');
  await R.controlJob('reject', d, clock); await new Promise(res => setTimeout(res, 10));
  job = await R.getJob();
  check('« Passer » : ce joueur est sauté (noté), on passe au suivant', d.sent.join() === '11' && job.log.some(e => e.uid === 12 && e.reason === 'refused') && job.ask?.uid !== 12);
  check('… une validation ne vaut que pour son trade : aucun envoi sans clic', d.sent.length === 1);
  check('« Envoyer » hors pause à confirmer ne fait rien', (await R.controlJob('stop', d, clock), await R.controlJob('approve', d, clock), (await R.getJob()).status === 'stopped' && d.sent.length === 1));
  // « Tout mon inventaire » se mélange : en mode confirmation, le même joueur donne le même trade, sinon rien ne partirait jamais.
  store.clear(); d.sent.length = 0;
  theirs = (uid) => ({ items: [item('t' + uid, 100, 1150)] });
  const many = Array.from({ length: 40 }, (_, k) => item('m' + k, 10 + k, 900 + k * 7));
  d.myItems = async () => many;
  await R.startJob(build([['owners', { items: [{ id: 100, name: 'T' }] }], ['account'], ['give', { mode: 'all', max: 1 }], ['request'], ['margin', { min: 0, max: 30 }], ['pace', { maxTrades: 1 }]]), d, clock, { confirm: true });
  await new Promise(res => setTimeout(res, 10));
  await R.controlJob('approve', d, clock); await new Promise(res => setTimeout(res, 10));
  check('« Tout mon inventaire » : le trade validé repart à l’identique', d.sent.length === 1 && (await R.getJob()).status === 'done');
}

console.log(`\n${passed} réussis, ${failed} échoué(s)`);
if (failed) process.exit(1);
