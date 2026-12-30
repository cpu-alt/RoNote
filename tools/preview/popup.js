/**
 * Apercu du popup, alimente par un faux service worker.
 *
 * On ne remaquette rien : c'est popup.html / popup.css / popup.js tels quels,
 * avec de vraies cotes Rolimon's et de vraies vignettes du CDN Roblox. Une
 * maquette separee finirait toujours par mentir sur le rendu reel.
 */

const store = {};
globalThis.browser = globalThis.chrome = {
  storage: { local: { get: async () => ({}), set: async () => {} } },
  runtime: { getURL: (p) => p }
};

const roli = await import('../../src/common/roli.js');
const apiMod = await import('../../src/common/api.js');
const analysis = await import('../../src/common/analysis.js');
const playerMod = await import('../../src/common/player.js');
const offers = await import('./demo-offers.js');

const json = (p) => fetch(p).then(r => r.json());
const [rawV3, rawV1, thumbs, fxPortfolio] = await Promise.all([
  json('../fixtures/rolimons-v3-itemdetails.json'),
  json('../fixtures/rolimons-itemdetails.json'),
  json('../fixtures/thumbs.json'),
  json('../fixtures/portfolio-sample.json')
]);

const cat = {
  ...roli.mergeSources(roli.parseItems(rawV3), roli.parseItems(rawV1)),
  ratio: 1.6, changes: {}, ready: true, ts: Date.now(), stale: false
};

// `?ru=1` : le mode « les deux » (value RoUtility à côté), un item sur deux coté autrement par RoUtility.
const RU = new URLSearchParams(location.search).has('ru');
// ?fresh=1 : installation toute fraîche, aucun relevé ; le calcul que le popup demande répond en 1,2 s, estimé
// depuis l'inventaire Roblox. ?fresh=empty : il répond « aucun limited coté ».
const FRESH = new URLSearchParams(location.search).get('fresh');
if (RU) Object.assign(cat, roli.applyRoutility(cat, Object.fromEntries(Object.keys(cat.assets).map((id, n) =>
  [id, Math.round((cat.assets[id][roli.VALUE] || 1000) * (n % 2 ? 1 : 1.08))])), 'both'));

// Une revision de cote recente, pour voir la pastille 🔁.
cat.changes['a:1029025'] = { from: 340000, to: 400000, pct: 17.6, at: Date.now() - 3600e3 };

// `?lang=en` pour voir l'interface traduite sans toucher aux reglages.
const SETTINGS = {
  ...(new URLSearchParams(location.search).get('promo') === '1' ? structuredClone((await import('../../src/common/defaults.js')).DEFAULTS) : {}),   // la démo ouvre la page des réglages : il les lui faut tous
  enabled: true, pollSeconds: 30, valueBasis: 'value', robuxTax: true,
  useRolimons: true, trackPortfolio: true,
  neuronalLookup: true,   // les fiches montrent la section Neuronal (réponses factices plus bas)
  // La question « Rejoindre la carte Neuronal ? » : seulement avec ?join=1 (sinon elle encombre chaque capture).
  neuronalAsked: !new URLSearchParams(location.search).has('join'),
  ignoredUsers: [],
  quickJoins: [],   // sans leurs vignettes, les jeux d'office ne seraient que des initiales dans le rail
  lang: new URLSearchParams(location.search).get('lang') || 'fr'
};

const ME = 1234567890;
const PROMO = new URLSearchParams(location.search).get('promo') === '1';
// Un objet de démo par son nom : vrai identifiant, vraies cotes et vraie vignette, sinon un trader voit tout de suite que c'est faux.
const byName = new Map(Object.entries(cat.assets).map(([id, e]) => [roli.readEntry(e).name.trim(), id]));
const demo = (name, n = 1) => {
  const id = byName.get(name), r = roli.readEntry(cat.assets[id]);
  if (!r) throw new Error('objet de démo absent du catalogue : ' + name);
  return { id: Number(id), name, n, value: r.value, rap: r.rap, thumb: thumbs[id] || '', roli: 'https://www.rolimons.com/item/' + id };
};
const sum = (list, k = 'value') => list.reduce((s, i) => s + i[k] * i.n, 0);
const face = (id) => thumbs['u' + id] || '';
let nextUaid = 900000;
// Un identifiant d'exemplaire v2, comme ceux de Roblox : la contre-offre retrouve l'objet dans les inventaires, et peut partir.
const uuid = (n) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const asset = (id, rap, name, serial = null) =>
  ({ userAssetId: ++nextUaid, assetId: id, name, recentAveragePrice: rap, serialNumber: serial });
const bundle = (id, rap, name, serial = null) =>
  ({ userAssetId: ++nextUaid, itemTarget: { itemType: 'Bundle', targetId: String(id) }, itemName: name, recentAveragePrice: rap, serialNumber: serial });

const thumbFor = (item) => {
  for (const k of analysis.thumbKeysFor(item)) {
    const url = thumbs[k.slice(2)];
    if (url) return url;
  }
  return null;
};

let nextId = 3210000000000000;
function makeCard(kind, partner, mine, theirs, { robuxMine = 0, robuxTheirs = 0, minutes = 5, status = 'Open' } = {}) {
  const id = ++nextId;
  const detail = apiMod.normalizeTradeDetail({
    tradeId: id, status,
    participantAOffer: { user: { id: ME, name: 'DemoTrader', displayName: 'DemoTrader' }, robux: robuxMine, items: mine },
    participantBOffer: { user: partner, robux: robuxTheirs, items: theirs }
  }, { created: new Date(Date.now() - minutes * 60000).toISOString() });

  const a = analysis.analyze(detail, ME, cat, null, null, SETTINGS);
  for (const it of [...a.give.items, ...a.get.items]) { it.thumb = thumbFor(it); it.uaid = uuid(it.uaid); }
  return {
    tradeId: id, kind, partner, headshot: thumbs['u' + partner.id] || null,
    created: detail.created, status, analysis: a, verdict: analysis.verdict(a),
    url: 'https://www.roblox.com/trades?tradeId=' + id
  };
}

const bob   = PROMO ? { id: 26, name: 'ValkFlipper', displayName: 'ValkFlipper' } : { id: 261, name: 'Shedletsky', displayName: 'Shedletsky' };
const alice = PROMO ? { id: 24, name: 'midnight_rap', displayName: 'midnight_rap' } : { id: 1, name: 'Roblox', displayName: 'Roblox' };
const own = (name, serial = null) => { const d = demo(name); return asset(d.id, d.rap, name, serial); };

const promoCard = (kind, { who: [id, name], give, get, robux = 0, minutes, status }) =>
  makeCard(kind, { id, name, displayName: name }, give.map(n => own(n)), get.map(n => own(n)), { robuxTheirs: robux, minutes, status });
const promoDone = (i) => { const [give, get] = offers.COMPLETED[i % offers.COMPLETED.length];
  return promoCard('completed', { who: offers.PARTNERS[i % offers.PARTNERS.length], give, get, minutes: 190 + i * 1130 + (i * 397) % 600, status: 'Completed' }); };

const CARDS = {
  inbound: PROMO ? [
    ...offers.INBOUND.map(o => promoCard(o.counter ? 'counter' : 'inbound', o))
  ] : [
    // Le cas qui ne s'affichait pas du tout avant : des visages des deux cotes.
    makeCard('inbound', bob,
      [bundle(74870047635131, 13601, 'Snowman Face', 88)],
      [bundle(236385495807573, 19100, 'Fawkes Face'),
       bundle(141680612726107, 1940, 'Blue Goof'),
       asset(1048037, 3114, 'Bighead')],
      { robuxTheirs: 2000, minutes: 3 }),
    // Une perte franche, avec un objet projected en face.
    makeCard('counter', alice,
      [asset(1029025, 372080, 'The Classic ROBLOX Fedora', 4412),
       bundle(160001924154932, 64766, 'The Dog Whisperer', 12)],
      [asset(1037673, 24448, "Jester's Cap")], { minutes: 42 }),
    // Un objet qu'aucune table ne connait : ecart non calculable, jamais 0.
    makeCard('inbound', bob,
      [asset(1048037, 3114, 'Bighead')],
      [asset(999999999, 0, 'UGC tout neuf')], { minutes: 130 })
  ],
  outbound: PROMO ? offers.OUTBOUND.map(o => promoCard('outbound', o)) : [
    makeCard('outbound', alice,
      [bundle(141680612726107, 1940, 'Blue Goof')],
      [asset(1048037, 3114, 'Bighead')], { minutes: 900, status: 'Open' })
  ],
  // Une liste PLEINE : c'est le seul cas qui revele les problemes de hauteur,
  // de defilement et de charge (25 cartes, autant que le popup en remonte).
  completed: Array.from({ length: 25 }, (_, i) => PROMO ? promoDone(i) : makeCard('completed', i % 2 ? bob : alice,
    [asset(1048037, 3114, 'Bighead')],
    i % 3 === 0
      ? [bundle(74870047635131, 13601, 'Snowman Face')]
      : [asset(1037673, 24448, "Jester's Cap")],
    { minutes: 2600 + i * 90, status: 'Completed' }))
};

// La suite de « Terminés », au-delà des 25 du relevé : de quoi voir la liste
// se charger page par page en la faisant défiler.
// Roblox met en hold ce qui vient d'être échangé : un trade terminé ne doit pas le marquer.
CARDS.completed[0].analysis?.get?.items?.forEach(i => { i.onHold = true; });
const OLDER_COMPLETED = Array.from({ length: 60 }, (_, i) => PROMO ? promoDone(25 + i) : makeCard('completed', i % 2 ? alice : bob,
  [asset(1048037, 3114, 'Bighead')],
  i % 4 === 0 ? [bundle(74870047635131, 13601, 'Snowman Face')] : [asset(1037673, 24448, "Jester's Cap")],
  { minutes: 2600 + (25 + i) * 90, status: 'Completed' }));

/** Ce que vaut l'inventaire d'un joueur de la démo : le même chiffre sur sa fiche et au bout de sa courbe. */
const worth = (id) => (PROMO && { 24: 371500, 21: 684000, 28: 212400, 22: 158900 }[id]) || 1250400;

const lite = (c) => ({ tradeId: c.tradeId, partner: c.partner, created: c.created, status: c.status });

/* ------------------------------ portefeuille --------------------------- */

const portfolioMod = await import('../../src/common/portfolio.js');
const report = portfolioMod.fromRolimons(portfolioMod.emptyReport(ME), fxPortfolio.playerinfo,
  { counts: fxPortfolio.playerassets, holds: [] }, cat);
report.at = Date.now() - 4 * 60000;

// Deux révisions récentes sur des objets possédés : la tuile « 7 j », les
// pourcentages de la liste et le filtre « Réévalués » ont de quoi s'afficher.
{
  const [a, , b] = portfolioMod.portfolioItems(report.holdings, cat).items;
  cat.changes[a.key] = { from: Math.round(a.value / 1.15), to: a.value, pct: 15, at: Date.now() - 5 * 3600e3 };
  cat.changes[b.key] = { from: Math.round(b.value / 0.92), to: b.value, pct: -8, at: Date.now() - 26 * 3600e3 };
}
Object.assign(report, portfolioMod.portfolioItems(report.holdings, cat));
portfolioMod.attachPortfolioThumbs(report,
  portfolioMod.portfolioThumbKeys(report).map(keys => keys.map(k => thumbs[k.slice(2)]).find(Boolean) || null));

// `promo=1` : même courbe, décalée pour finir en hausse sur 24 h, 7 j et 1 mois
// (captures du Store), et l'accueil annonce la version réelle du manifeste.
const [P1, P2] = PROMO ? [16, 6] : [0, 0];
const series = [];
for (let i = 120; i >= 0; i--) {
  const t = Date.now() - i * 864e5;
  const wave = Math.sin((i + P1) / 9) * 42000 + Math.sin((i + P2) / 3) * 12000;
  series.push({
    at: t, v: 1720000 + (120 - i) * 980 + wave, r: 1690000 + (120 - i) * 820 + wave * .7,
    n: Math.round(184 + (120 - i) * 0.12 + Math.sin(i / 11) * 3)
  });
}
// promo : la courbe aboutit à la valeur du compte, sinon son dernier point fait une marche verticale.
if (PROMO) {
  const end = series[series.length - 1], kv = report.value / end.v, kr = report.rap / end.r;
  for (const p of series) { p.v *= kv; p.r *= kr; }
}

const STATE = {
  userId: ME, userName: 'DemoTrader', userLogin: 'demotrader', enabled: true,
  userAvatar: face(ME) || null,
  // Comptes deja vus sur ce navigateur : le menu du portrait les propose.
  accounts: [
    { id: ME, name: 'demotrader', displayName: 'DemoTrader', avatar: face(ME) || null, at: Date.now() },
    { id: 4242, name: 'demo_alt', displayName: PROMO ? 'DemoAlt' : 'Alt du démo', avatar: face(4242) || null, at: Date.now() - 2 * 864e5 },
    { id: 4343, name: PROMO ? 'demo_vault' : 'mulefarm', displayName: PROMO ? 'DemoVault' : 'mulefarm', avatar: null, at: Date.now() - 9 * 864e5 }
  ],
  inboundCount: CARDS.inbound.length, lastOkAt: Date.now() - 12000, lastError: null,
  // Compteur « Trades envoyés · 24 h » de l'accueil : 37 envois étalés sur la journée.
  sentAt: { [ME]: Object.fromEntries(Array.from({ length: 37 }, (_, i) => [9000 + i, Date.now() - (i * 37 + 20) * 60e3])) },
  tracked: {
    [CARDS.outbound[0].tradeId]: { at: Date.now() },
    // Un suivi dont le trade n'est plus dans les 100 derniers envois : c'est
    // le cas que l'onglet Envoyes montre a part, avec de quoi le desepingler.
    9876543210: { at: Date.now() - 3 * 864e5, partner: { displayName: PROMO ? 'dominoTheo' : 'DemoTrader2' }, auto: true }
  },
  links: {},
  snapshot: {
    at: Date.now() - 12000,
    inbound: CARDS.inbound.map(lite),
    outbound: CARDS.outbound.map(lite),
    completed: CARDS.completed.map(lite)
  },
  valueCount: Object.keys(cat.assets).length + Object.keys(cat.bundles).length,
  valueTs: Date.now() - 42 * 60000, valueStale: false,
  portfolioRank: FRESH ? 0 : report.rank, portfolioPrivate: false, collectibles: FRESH ? 0 : 198,
  portfolioLast: FRESH ? null : { v: report.value, r: report.rap, at: Date.now() }
};

/** promo : le journal raconte les trades qu'on voit dans les listes, avec leurs vrais chiffres. */
const told = (c, kind, more = {}) => ({ at: Date.parse(c.created), kind, tradeId: c.tradeId, partner: c.partner.displayName,
  pct: c.analysis.pctMain, give: c.analysis.give.value, get: c.analysis.get.value, notified: true, ...more });
const HISTORY = PROMO ? [
  { at: Date.now() - 20 * 60000, kind: 'revalued', name: 'Supa Fly Cap', key: 'a:7636350', from: 38000, to: 40000, pct: 5.3, count: 1, delta: 2000, notified: true },
  { at: Date.now() - 20 * 60000, kind: 'revalued', name: '8-Bit Royal Crown', key: 'a:10159600649', from: 37000, to: 35000, pct: -5.4, count: 2, delta: -4000, notified: true },
  told(CARDS.inbound[0], 'inbound'), told(CARDS.inbound[1], 'counter'), told(CARDS.inbound[2], 'inbound'),
  ...CARDS.completed.slice(0, 8).map(c => told(c, 'completed'))
] : [
  // Deux reevaluations d'objets possedes : une hausse, une baisse sur deux exemplaires.
  { at: Date.now() - 20 * 60000, kind: 'revalued', name: 'Domino Crown', key: 'a:1', from: 5000000, to: 5750000, pct: 15, count: 1, delta: 750000, notified: true },
  { at: Date.now() - 20 * 60000, kind: 'revalued', name: "Jester's Cap", key: 'a:2', from: 36000, to: 31500, pct: -12.5, count: 2, delta: -9000, notified: true },
  // Un trade rejete par Roblox : le journal l'ouvre en entier (le trade OLDER_COMPLETED[3], marque en erreur).
  { at: Date.now() - 9 * 60000, kind: 'trade_error', tradeId: OLDER_COMPLETED[3].tradeId, partner: OLDER_COMPLETED[3].partner.displayName, pct: OLDER_COMPLETED[3].analysis?.pctMain ?? null, notified: true },
  { at: Date.now() - 3 * 60000, kind: 'inbound', tradeId: CARDS.inbound[0].tradeId, partner: 'Shedletsky', pct: 18.4, give: 400000, get: 473700, notified: true },
  { at: Date.now() - 42 * 60000, kind: 'counter', tradeId: CARDS.inbound[1].tradeId, partner: 'Roblox', pct: -93.6, give: 413601, get: 24448, notified: false, skipped: 'gain -93.6% < 0%' },
  { at: Date.now() - 130 * 60000, kind: 'inbound', tradeId: CARDS.inbound[2].tradeId, partner: 'Shedletsky', pct: null, unknown: 1, notified: true },
  { at: Date.now() - 2600 * 60000, kind: 'completed', tradeId: CARDS.completed[0].tradeId, partner: 'Shedletsky', pct: 240.4, give: 4000, get: 13601, notified: true }
];

/** Deux mois de trades terminés et d'offres reçues, stables d'un chargement à l'autre. */
function demoMonths() {
  let seed = 42;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const out = [];
  for (let i = 0; i < 60; i++) {
    const at = Date.now() - rnd() * 60 * 864e5;
    const give = Math.round(2000 + rnd() * 60000);
    const pct = (rnd() - 0.38) * 40;
    const kind = rnd() < 0.3 ? 'inbound' : rnd() < 0.5 ? 'outbound_accepted' : 'completed';
    out.push({ at, kind, tradeId: 9e15 + i, partner: PROMO ? offers.PARTNERS[i % offers.PARTNERS.length][1] : 'Demo', give, get: Math.round(give * (1 + pct / 100)), pct, notified: true });
  }
  return out;
}

/**
 * Historique d'objet simulé, au format du service worker : trois ans de
 * relevés, plus denses sur la période récente, avec des révisions de cote.
 * Pseudo-aléatoire mais stable : le même objet donne toujours la même courbe.
 */
function demoItemHistory(itemId) {
  const item = report.items.find(i => i.id === itemId || i.faceAssetId === itemId);
  const target = item?.value || 10000;
  const now = Date.now(), day = 864e5, span = 3 * 365 * day;
  let seed = (itemId % 9973) + 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const out = { t: [], v: [], r: [], p: [], changes: [] };
  let value = Math.round(target * 0.55), rap = value * 0.9;
  for (let at = now - span; at <= now;) {
    const age = now - at;
    const progress = 1 - age / span;
    if (rnd() < (age < 7 * day ? 0.004 : age < 90 * day ? 0.03 : 0.08)) {
      const next = Math.round(target * (0.55 + 0.45 * progress) * (0.93 + rnd() * 0.14));
      if (next !== value) { out.changes.push([at, value, next]); value = next; }
    }
    rap += (value * (0.9 + rnd() * 0.12) - rap) * 0.3;
    out.t.push(at); out.v.push(value); out.r.push(Math.round(rap)); out.p.push(Math.round(rap * (1.03 + rnd() * 0.08)));
    at += age < 7 * day ? 2 * 3600e3 : age < 90 * day ? day : age < 365 * day ? 3 * day : 14 * day;
  }
  if (value !== target) { out.changes.push([now, value, target]); out.v[out.v.length - 1] = target; }
  return out;
}

/* --------------------------- faux service worker ----------------------- */

const PROMO_VERSION = PROMO ? (await json('../../src/manifest.json')).version : null;
const log = document.getElementById('log');
let PENDING_COUNTER = null;
const SLOW = Number(new URLSearchParams(location.search).get('slow')) || 0;
const mockRuntime = {
  getURL: (p) => p,
  getManifest: () => ({ version: PROMO_VERSION || '2.10.0' }),   // l'accueil propose les nouveautés d'une version pas encore vue
  openOptionsPage: () => { if (mockChrome.demoOpen?.('options/options.html')) return; log.textContent = '→ ouverture des réglages'; },
  async sendMessage(msg) {
    switch (msg.type) {
      // ?update=ready (store, prête) ou ?update=github (zip) : la bannière « mise à jour disponible ».
      case 'ronote:update': {
        const u = new URLSearchParams(location.search).get('update');
        if (msg.op === 'install') return { reloading: true };
        return { info: u === 'ready' ? { version: '2.19.6', ready: true, manual: false } : u === 'github' ? { version: '2.19.6', manual: true, url: '#' } : null };
      }
      case 'ronote:get':
      case 'ronote:refresh':
        // ?slow=1500 : un service worker endormi, qui met son temps à répondre.
        if (SLOW) await new Promise(r => setTimeout(r, SLOW));
        return { settings: SETTINGS, state: STATE, history: HISTORY, belowMark: {}, newest: { inbound: Date.parse(CARDS.inbound[0]?.created) || 0 },
          counts: { inbound: CARDS.inbound.length, outbound: CARDS.outbound.length, completed: CARDS.completed.length + OLDER_COMPLETED.length, inactive: 458 }, portfolio: FRESH ? [] : shared(series), report: FRESH ? null : shared(report) };
      case 'ronote:hydrate': {
        const all = [...CARDS.inbound, ...CARDS.outbound, ...CARDS.completed, ...OLDER_COMPLETED];
        await new Promise(r => setTimeout(r, 300));
        const found = all.filter(c => msg.ids.includes(c.tradeId)).map(c => ({ ...c, kind: msg.kind || c.kind,
          status: c === OLDER_COMPLETED[3] ? 'RejectedDueToError' : c.status }));
        return { cards: found, failed: [], links: {}, tracked: STATE.tracked };
      }
      // Démo : dans le premier trade reçu, le deuxième objet demandé n'est plus dans l'inventaire du partenaire.
      case 'ronote:trade-gone':
        return { gone: !PROMO && msg.tradeId === CARDS.inbound[0].tradeId ? [[], [false, true]] : [[], []] };
      case 'ronote:list-more': {
        // Pages de 50, la première recouvrant le relevé, comme l'API Roblox.
        await new Promise(r => setTimeout(r, 400));
        const all = msg.kind === 'completed' ? [...CARDS.completed, ...OLDER_COMPLETED] : (CARDS[msg.kind] || []);
        const start = Number(msg.cursor || 0);
        return { trades: all.slice(start, start + 50).map(lite), cursor: start + 50 < all.length ? String(start + 50) : null };
      }
      case 'ronote:portfolio': {
        if (!FRESH) return { state: STATE, portfolio: shared(series), report: shared(report) };
        await new Promise(r => setTimeout(r, 1200));
        const rep = FRESH === 'empty' ? portfolioMod.emptyReport(ME) : { ...report, estimated: true, own: true, rank: 0, at: Date.now() };
        STATE.portfolioLast = { v: rep.value, r: rep.rap, at: Date.now() };
        return { state: STATE, portfolio: [], report: rep };
      }
      // Objectif du Portefeuille : même recherche que le service worker, sur le vrai catalogue.
      case 'ronote:catalog-search': {
        const flat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
        let ids = msg.ids || [];
        if (!msg.ids) {
          const q = flat(msg.query);
          const hits = [];
          for (const [id, e] of Object.entries(cat.assets)) {
            const r = roli.readEntry(e);
            const name = flat(r?.name), acro = flat(r?.acronym);
            const score = acro === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : -1;
            if (score >= 0) hits.push({ score, value: r.value, id: Number(id) });
          }
          ids = hits.sort((a, b) => a.score - b.score || b.value - a.value).slice(0, 8).map(h => ({ assetId: h.id }));
        }
        const items = ids.map(i => analysis.resolveItem(i, cat)).filter(i => !i.unknown);
        return { ready: true, items: items.map(i => ({ assetId: i.assetId, bundleId: i.bundleId, name: i.name, acronym: i.acronym,
          value: i.value, thumb: thumbs[String(i.assetId)] || null })) };
      }
      // Tout le journal (bilan du mois) : le relevé du popup, plus deux mois de trades terminés.
      case 'ronote:history':
        return { history: [...HISTORY, ...demoMonths()] };
      // Fiches Neuronal : Shedletsky est dans la base, Roblox n'y est pas ; tout objet
      // dont l'identifiant est pair y a des trades, les autres non.
      // Mes items : un best price pour la plupart des objets du portefeuille d'exemple (ratio de x0,8 à x2,4).
      // La vente : un devis (3 copies, dont 1 en hold et 1 déjà en vente, pour « Modifier le prix »), puis une 2SV au premier envoi pour voir la fenêtre du code.
      case 'ronote:sell': {
        await new Promise(r => setTimeout(r, 400));
        if (msg.dry) return { quote: { cid: 'x', fee: 30, minFee: 1, floor: 95, owned: 3, held: 1, onSale: 1, copy: { instance: 'i', product: 'p', serial: null },
          listed: { instance: 'j', product: 'p', serial: null, price: 0 } } };
        return { ok: true, price: msg.price, net: Math.floor(msg.price * 0.7) };
      }
      // La vente en lot : un refus sur sept, une pause de Roblox sur neuf, pour voir chaque état (jamais en promo).
      case 'ronote:sell-prep': return { ok: true };
      case 'ronote:sell-many': {
        await new Promise(r => setTimeout(r, 250));
        if (!PROMO && msg.id % 9 === 4 && !msg.done?.length) return { wait: 2, done: ['i'] };
        return !PROMO && msg.id % 7 === 3 ? { error: 'toutes tes copies sont en hold' } : { ok: true, total: msg.count || 1 };
      }
      case 'ronote:roli-deals': {
        await new Promise(r => setTimeout(r, 200));
        return { at: Date.now(), items: report.items.slice(0, 40).filter(i => i.rap).map((i, n) => {
          const bp = Math.round(i.rap * (0.55 + (n * 37 % 50) / 100));
          return { key: '1:' + i.id, id: i.id, kind: 'asset', name: i.name, thumb: i.thumb, acronym: i.acronym, at: Date.now() - n * 47000,
            bp, rap: i.rap, value: i.value, dealRap: Math.round(100 - bp / i.rap * 100), dealValue: i.value ? Math.round(100 - bp / i.value * 100) : null, projected: n % 9 === 4 };
        }).filter(x => x.dealRap > 0 || x.dealValue > 0) };
      }
      // La watchlist se souvient des ajouts et des retraits, comme la vraie.
      case 'ronote:wl-get': {
        globalThis.__wl ||= report.items.slice(3, PROMO ? 5 : 7).map((i, n) => ({ key: 'a' + i.id, id: i.id, kind: 'asset', name: i.name,
          value: i.value, rap: i.rap, thumb: i.thumb, bp: Math.round(i.rap * [0.9, 1.05, 1.4, 1.2][n]), target: [Math.round(i.rap), Math.round(i.rap), 0, Math.round(i.rap)][n] }));
        return { checkedAt: Date.now(), max: 60, items: globalThis.__wl };
      }
      case 'ronote:wl-set': {
        const { id, name } = msg.item, r = roli.readEntry(cat.assets[id]);
        globalThis.__wl = (globalThis.__wl || []).filter(w => w.id !== id);
        if (!msg.remove && r) globalThis.__wl.push({ key: 'a' + id, id, kind: 'asset', name, value: r.value, rap: r.rap, thumb: thumbs[id] || null, bp: Math.round(r.rap * 0.97), target: 0 });
        return { ok: true };
      }
      // Fiche d'un objet : best price, 5 revendeurs, vrai prix d'un projected (Elite).
      case 'ronote:item-market': {
        const base = 4400 + (Number(msg.id) % 7) * 37;
        return { best: base, resellers: [0, 1, 2, 3, 4].map(n => ({ id: 100 + n, name: ['Simoon68', 'itemnebulous', 'smovvz', 'NikitBros', 'FallenRubies'][n], price: base + n * 150, serial: n % 2 ? 0 : 120 + n * 37 })),
          ...(msg.projected ? { estimate: { fair: 16000, low: 13000, high: 17000, basis: 'neuronal', source: 'pump', pumped: true, sales: 0, rap: 60000 } } : {}) };
      }
      case 'ronote:neuronal-bestprices': {
        await new Promise(r => setTimeout(r, 300));
        const items = report.items;
        const prices = {};
        items.forEach((i, n) => { if (n % 5 !== 4 && i.rap) prices[String(i.id)] = Math.round(i.rap * (0.8 + (n * 37 % 17) / 10)); });
        return { data: { v: 1, at: Date.now() / 1000, prices }, elite: !new URLSearchParams(location.search).has('noelite') };
      }
      case 'ronote:neuronal-profiles': {
        await new Promise(r => setTimeout(r, 300));
        const now = Date.now() / 1000;
        const neuro = msg.kind === 'neuronal';
        const tiers = neuro ? ['ghost', 'rookie', 'novice', 'beginner', 'casual', 'regular', 'active', 'experienced', 'veteran']
          : ['rookie', 'novice', 'beginner', 'casual', 'regular', 'active', 'experienced', 'veteran'];
        const it = demo;
        const last = (gave, got) => ({ id: 1, at: now - 240, gave_items: gave, got_items: got, gave_more: 0, got_more: 0, gave: sum(gave), got: sum(got), parts: 1 });
        const all = [
          { id: 21, name: 'QuietSwapper', ads: 0, tier: 'ghost', at: now - 240, value: 684000, ronote: true, partner: { id: 22, name: PROMO ? 'lunaRoblox' : 'Telamon' }, trade: 1,
            last: { ...last([it('Blue Clockwork Headphones'), it('Scissors')], [it('Valkyrie Helm'), { ...it('Bucket'), gone: !PROMO }]), got_robux: 1200, via_ronote: true } },
          { id: 23, name: 'FirstAdGuy', ads: 1, tier: 'rookie', at: now - 900, value: 232000, roli_verified: true, offering: [it('Supa Fly Cap'), { ...it('Bucket'), hold: '1d 4h' }, it('8-Bit Royal Crown'), it('Rubber Duckie')], wanting: [it('Scissors')] },
          { id: 28, name: 'Laterfdh', ads: 4, tier: 'novice', at: now - 60, value: 54000, roli_verified: false, storage: true, offering: [it('Black Iron Antlers'), { ...it('Adurite Antlers'), hold: true }] },
          { id: 24, name: 'midnight_rap', ads: 4, tier: 'novice', at: now - 3600, value: 371500, partner: { id: 25, name: PROMO ? 'vintageval' : 'Builderman' }, trade: 2 },
          { id: 26, name: 'ValkFlipper', ads: 22, tier: 'casual', at: now - 7200, value: 1240000, ronote: true },
          { id: 27, name: 'shadow_lim', ads: 0, tier: 'ghost', at: now - 10800, value: 98000 }
        ].map(p => ({ ...p, thumb: face(p.id) })).filter(p => tiers.includes(p.tier) && (!msg.tier || p.tier === msg.tier));
        return { data: { v: 1, kind: msg.kind, tier: msg.tier || null, tiers, profiles: all } };
      }
      // Trade ads automatiques : la vraie logique de réglages, trois sites dans trois états.
      case 'ronote:tradeads-get':
      case 'ronote:tradeads-save': {
        const { sanitize, DEFAULTS } = await import('../../src/background/tradeads.js');
        globalThis.__ta = msg.patch ? sanitize(msg.patch, globalThis.__ta) : globalThis.__ta || { ...DEFAULTS,
          log: [{ at: Date.now() - 6e5, site: 'rolimons', result: 'ok' }, { at: Date.now() - 6e5, site: 'routility', result: 'limit' }] };
        if ((top.location.search + location.search).includes('relay') && !globalThis.__taRelaySeen) {   // ?relay : la vue « sur le serveur »
          globalThis.__taRelaySeen = true;
          const n = Date.now();
          Object.assign(globalThis.__ta, { on: true, alea: true, tags: ['any', 'demand', 'upgrade', 'downgrade'], sites: { rolimons: true, routility: true },
            last: { rolimons: n - 9 * 6e4, routility: n - 4 * 6e4 }, sent: { rolimons: Array.from({ length: 31 }, (_, i) => n - i * 26 * 6e4), routility: Array.from({ length: 58 }, (_, i) => n - i * 15 * 6e4) },
            relay: { since: n - 5 * 36e5, until: null, sites: ['rolimons', 'routility'], next: { rolimons: n + 17 * 6e4, routility: n + 11 * 6e4 } } });
        }
        return { cfg: globalThis.__ta, elite: !new URLSearchParams(location.search).has('noelite'), sites: {   // « Sur le serveur » : réservé à Elite
          rolimons: { name: "Rolimon's", login: 'https://www.rolimons.com/tradeads', state: 'unknown', cooldown: 15, daily: 55, on: globalThis.__ta.sites.rolimons },
          routility: { name: 'RoUtility', origin: 'https://routility.io/*', state: 'ok', account: { name: 'DemoTrader' }, on: globalThis.__ta.sites.routility } } };
      }
      case 'ronote:tradeads-login':
        return { ok: true };
      case 'ronote:tradeads-post':
        return { results: {} };
      case 'ronote:tradeads-relay': {   // le serveur met quelques secondes (premier envoi compris) : on voit le chargement
        await new Promise(r => setTimeout(r, 2500));
        const n = Date.now();
        Object.assign(globalThis.__ta, { relay: { since: n, until: null, sites: ['rolimons', 'routility'], next: { rolimons: n + 1571e3, routility: n + 9e5 } },
          last: { rolimons: n, routility: n }, log: [{ at: n, site: 'rolimons', result: 'ok', server: true }, ...globalThis.__ta.log] });
        return { cfg: globalThis.__ta };
      }
      case 'ronote:tradeads-resume':
        await new Promise(r => setTimeout(r, 1200));
        if (globalThis.__ta) globalThis.__ta.relay = null;
        return { cfg: globalThis.__ta };
      // Le Deal Sniper : trois deals de paliers et tailles différents.
      case 'ronote:watch':
        // Le filtre « RoNote » du membre sur Discord : un item, côté « possède », DM actifs
        return msg.set ? { data: { items: (msg.set.items || []).map(id => ({ id, name: '#' + id })), side: msg.set.side, dm: true, max: 5 } }
          : { data: { items: [{ id: demo('Valkyrie Helm').id, name: 'Valkyrie Helm' }], side: 'get', dm: true, max: 5 } };
      case 'ronote:partners':
        // « Déjà tradé avec lui » : deux partenaires connus du journal (un trade conclu, un simple contact)
        return { partners: { 31: { done: 2, sent: 3, received: 1, net: 4200, last: Date.now() - 3 * 86400e3 }, 23: { done: 0, sent: 2, received: 0, net: null, last: Date.now() - 86400e3 } } };
      case 'ronote:tracked': {
        const now = Math.floor(Date.now() / 1000), H = 3600;
        const it = demo;
        const prefs = { trades: true, prix: true, values: true, deblocages: true, bilan: true };
        const gave = [it('Supa Fly Cap'), it('Bucket')], got = [it('Beast Mode')];
        globalThis.__trk ||= { v: 1, used: 1, max: 2, accounts: [
          { id: 42, name: 'DemoTrader', thumb: face(ME), seen: now - 240, mine: true, value: 1284000, rap: 1190000, items: 21, copies: 34, day: 12400, week: 86200,
            curve: [1150, 1162, 1158, 1190, 1201, 1198, 1220, 1262, 1271, 1284], hold: { n: 0, value: 0, next: [] }, habits: null, events: [], prefs: { ...prefs } },
          { id: 31, name: 'ValkFlipper', thumb: face(26), seen: now - 700, mine: false, value: 412000, rap: 398000, items: 12, copies: 15, day: -3100, week: -18400,
            curve: [440, 436, 431, 433, 428, 420, 418, 415, 412], hold: { n: 8, value: 96000, next: [2, 9, 20, 31, 40, 47].map((h, i) => ({ at: now + h * H + 60, item: it(['Valkyrie Helm', 'Bucket', 'Golden Crown', 'Supa Fly Cap', '8-Bit HP Bar', 'Rubber Duckie'][i]) })) },
            habits: { n: 27, per_week: 3.2, gain: -4.5, up: 18, down: 6, even: 3, from: 19, hours: 4, share: 62 }, prefs: { ...prefs, prix: false },
            events: [
              { kind: 'trade', at: now - 2 * H, trade: { id: 1, at: now - 2 * H, partner: { id: 5, name: 'midnight_rap' }, parts: 1, gave_items: gave, got_items: got, gave_more: 0, got_more: 0, gave: sum(gave), got: sum(got), gave_robux: 0, got_robux: 0 } },
              { kind: 'value', at: now - 20 * H, item: it('Black Iron Horns'), from: 110000, to: 120000 },
              { kind: 'sold', at: now - 40 * H, item: it('Rubber Duckie'), price: 7900 },
              // hors promo : un nom interminable et sans cote, pour voir la ligne tenir
              { kind: 'bought', at: now - 60 * H, item: PROMO ? it('8-Bit Tabby Cat') : { id: 8, name: 'Zipper Cap avec un nom vraiment très long pour voir', value: 0, n: 1, thumb: '' }, price: PROMO ? 8200 : null }] }] };
        const T = globalThis.__trk, s = msg.set;
        if (new URLSearchParams(location.search).has('noelite')) return { locked: 'subscribe' };
        if (!globalThis.__trkFull) { globalThis.__trkFull = true; if (new URLSearchParams(location.search).get('trk') === 'vide') T.accounts = [], T.used = 0; }
        if (s) await new Promise(r => setTimeout(r, 300));
        if (s?.do === 'add') return { refused: 'private' };
        if (s?.do === 'pref') T.accounts.find(a => a.id === s.id).prefs[s.key] = s.on;
        if (s?.do === 'remove') { T.accounts = T.accounts.filter(a => a.id !== s.id); T.used = T.accounts.length; }
        return { data: JSON.parse(JSON.stringify(T)) };
      }
      case 'ronote:neuronal-deals': {
        await new Promise(r => setTimeout(r, 250));
        const now = Math.floor(Date.now() / 1000);
        const it = demo;
        const k = (n) => (n < 0 ? '-' : '+') + (Math.abs(n) >= 1000 ? Math.round(Math.abs(n) / 1000) + 'k' : Math.abs(n));
        const deal = (id, ago, user, score, grade, give, get, demand) => {
          const gv = sum(give), tv = sum(get), gr = sum(give, 'rap'), tr = sum(get, 'rap');
          return { id, at: now - ago, user, score, grade, give, get, give_value: gv, get_value: tv, give_rap: gr, get_rap: tr,
            reasons: [[true, `+${Math.round((tv - gv) / gv * 100)}% VALUE`], demand, [tr >= gr, 'RAP ' + k(tr - gr)]].filter(Boolean) };
        };
        const deals = [
          deal(91, 120, { id: 31, name: 'ValkFlipper' }, 86, 'S', [it('Black Iron Horns')], [it('Green Queen of the Night'), it('Playful Vampire'), it('Rubber Duckie')], [true, 'HIGH DEMAND']),
          deal(92, 400, { id: 32, name: 'midnight_rap' }, 68, 'A', [it('8-Bit Royal Crown')], [it('Supa Fly Cap')]),
          deal(93, 1100, { id: 33, name: 'shadow_lim' }, 54, 'B', [it('Golden Crown')], [it('Bucket'), it('Traffic Cone')], [false, 'LOW DEMAND'])
        ];
        const valk = it('Valkyrie Helm'), petits = [it('Bucket'), it('Rubber Duckie')];
        const robux = [
          { id: 94, at: now - 60, user: { id: 34, name: 'cashout_kid' }, get: [valk], value: valk.value, rap: valk.rap, market: Math.round(valk.value * 1.1), demand: 3, only_robux: true },
          { id: 95, at: now - 500, user: { id: 35, name: 'lowball_larry' }, get: petits, value: sum(petits), rap: sum(petits, 'rap'), market: null, demand: 1, only_robux: false }
        ];
        return { data: { v: 1, at: now - 60, min_score: 50, deals, robux } };
      }
      case 'ronote:neuronal': {
        await new Promise(r => setTimeout(r, 450));
        const now = Date.now() / 1000;
        const it = demo;
        const tr = (h, a, b, gave, got, more = 0) => ({ id: h, at: now - h * 3600, a, b, partner: b,
          gave_items: gave, got_items: got, gave_more: more, got_more: 0, gave: sum(gave), got: sum(got), parts: 1 });
        const shed = { id: bob.id, name: bob.name }, x = { id: 11, name: PROMO ? 'vintageval' : 'Builderman' }, y = { id: 12, name: PROMO ? 'lunaRoblox' : 'Telamon' };
        const mine = PROMO && roli.readEntry(cat.assets[msg.id]), self = mine ? it(mine.name.trim()) : { ...it('Supa Fly Cap'), id: Number(msg.id), name: 'Cet objet' };
        if (msg.kind === 'player') {
          if (Number(msg.id) !== bob.id) return { data: { v: 1, id: Number(msg.id), known: false } };
          return { data: { v: 1, id: bob.id, known: true, name: bob.name, bot: false, term: false, depth: 3,
            first_seen: now - 41 * 86400, last_check: now - 600, trades: 37, partners: 21,
            top: [], stats: { judged: 18, net: 412300, won: 11, lost: 6 },
            recent: [
              tr(3, shed, x, [it('Valkyrie Helm')], [it('Blue Clockwork Headphones'), it('Scissors')]),
              tr(26, shed, y, [it('Supa Fly Cap'), it('Bucket', 3)], [it('Super Super Happy Face')], 1)
            ] } };
        }
        if (Number(msg.id) % 2) return { data: { v: 1, id: Number(msg.id), known: false } };
        return { data: { v: 1, id: Number(msg.id), known: true, name: 'Objet', value: 0, projected: false,
          trades: 14, holders: 9, copies: 12,
          top_holders: [{ id: 11, name: x.name, n: 3 }, { id: 12, name: y.name, n: 2 }, { id: bob.id, name: bob.name, n: 1 }],
          recent: [
            tr(5, x, y, [self], [it('Beast Mode')]),
            tr(49, y, shed, [it('Super Super Happy Face')], [{ ...self, n: 2 }])
          ] } };
      }
      case 'ronote:item-history':
        await new Promise(r => setTimeout(r, 350));   // le temps de voir le chargement
        return { history: demoItemHistory(Number(msg.itemId)) };
      case 'ronote:find-user': {   // « Envoyer un trade » : les deux joueurs de l'aperçu, par pseudo ou ID
        const q = String(msg.query || '').trim().toLowerCase();
        const u = [bob, alice, ...(PROMO ? offers.PARTNERS.map(([id, name]) => ({ id, name, thumb: face(id) })) : [])].find(x => x.name.toLowerCase() === q || String(x.id) === q)
          || (PROMO && /^[a-z0-9_]{3,20}$/.test(q) ? { id: 700, name: String(msg.query).trim() } : null);   // n'importe quel pseudo du visiteur : rien ne part
        return u ? { id: u.id, name: u.name, thumb: u.thumb || '' } : { error: 'unknown' };
      }
      case 'ronote:player': {
        // Shedletsky joue ici le compte de 12 jours, pour voir l'alerte « compte
        // récent » ; Roblox, l'inventaire privé.
        await new Promise(r => setTimeout(r, 350));
        const id = Number(msg.userId);
        const who = [bob, alice].find(u => u.id === id) || { id, name: msg.name, displayName: msg.name };
        const priv = !PROMO && id === alice.id, val = worth(id);
        return {
          events: playerMod.historyFor(HISTORY, who),
          profile: { id, name: who.name, displayName: who.displayName, created: priv || PROMO ? Date.parse('2016-02-27') : Date.now() - 12 * 864e5, banned: false, verified: priv },
          roli: { value: priv ? 0 : val, rap: priv ? 0 : Math.round(val * .79), rank: priv ? 0 : 8123, private: priv, terminated: false, lastOnline: Date.now() - 3 * 3600e3 },
          ignored: SETTINGS.ignoredUsers.some(u => Number(u.id) === id),
          rolimons: true
        };
      }
      case 'ronote:player-history': {
        // Roblox (inventaire privé) : pas d'historique, pour voir le message.
        await new Promise(r => setTimeout(r, 600));
        if (!PROMO && Number(msg.userId) === alice.id) return { error: 'HTTP 403' };
        const k = worth(Number(msg.userId)) / series[series.length - 1].v;
        return { points: playerMod.thinSeries(series.map(p => ({ at: p.at, v: Math.round(p.v * k), r: Math.round(p.r * k * 0.8), n: Math.round(p.n * 0.3) }))) };
      }
      case 'ronote:player-faces': {
        // Shedletsky prend l'inventaire réel anonymisé de l'aperçu (fantômes
        // compris) ; Roblox, l'inventaire privé.
        await new Promise(r => setTimeout(r, 500));
        if (!PROMO && Number(msg.userId) === alice.id) {
          return { faces: playerMod.playerFaces({ ...portfolioMod.emptyReport(alice.id), ok: false, private: true, reason: "inventaire privé, Rolimon's ne publie rien" }) };
        }
        return { faces: playerMod.playerFaces(report) };
      }
      // Le Lucky Cat de l'aperçu : la Classic ROBLOX Fedora #4412 du deuxième trade.
      case 'ronote:lucky-cat':
        return { luckyCat: { uaid: 987654321, assetId: 1029025, serial: 4412, name: 'The Classic ROBLOX Fedora', since: Date.now() - 2 * 3600e3 } };
      case 'ronote:mute':
        if (msg.query) Object.assign(msg, { userId: 1000 + SETTINGS.ignoredUsers.length, name: String(msg.query) });   // la page des réglages, par pseudo
        if (!SETTINGS.ignoredUsers.some(u => Number(u.id) === Number(msg.userId))) {
          SETTINGS.ignoredUsers.push({ id: Number(msg.userId), name: msg.name || '' });
        }
        return { settings: SETTINGS };
      case 'ronote:settings-replace': {
        const keep = Object.fromEntries((msg.keep || []).map(k => [k, SETTINGS[k]]));
        Object.assign(SETTINGS, msg.settings || {}, keep);
        storeListeners.forEach(fn => fn({ settings: { oldValue: SETTINGS, newValue: SETTINGS } }, 'local'));
        return { settings: SETTINGS };
      }
      case 'ronote:unmute':
        SETTINGS.ignoredUsers = SETTINGS.ignoredUsers.filter(u => Number(u.id) !== Number(msg.userId));
        return { settings: SETTINGS };
      case 'ronote:settings':
        for (const [k, v] of Object.entries(msg.patch || {})) SETTINGS[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...SETTINGS[k], ...v } : v;
        // Comme le vrai worker, qui écrit les réglages : le popup se redessine.
        storeListeners.forEach(fn => fn({ settings: { oldValue: SETTINGS, newValue: SETTINGS } }, 'local'));
        return { settings: SETTINGS };
      case 'ronote:track': {
        // Comme le worker : un id ou un lot, pose ou retire.
        const ids = Array.isArray(msg.ids) ? msg.ids : [msg.tradeId];
        for (const raw of ids) {
          const id = Number(raw);
          if (!Number.isFinite(id)) continue;
          if (msg.on === false) delete STATE.tracked[id];
          else STATE.tracked[id] = { at: Date.now(), partner: msg.partner || null, auto: false };
        }
        return { tracked: STATE.tracked };
      }
      case 'ronote:decline': {
        // ?frein=1 : Roblox freine un refus sur trois (429, 3 s), pour voir la file et le compte à rebours.
        if (new URLSearchParams(location.search).has('frein') && (globalThis.nixTries = (globalThis.nixTries || 0) + 1) % 3 === 2) return { error: 'Too many requests', status: 429, retryAfter: 3 };
        // On simule ce que fait le service worker : le trade disparait des
        // listes et le compteur baisse. Aucun appel reseau, evidemment.
        demoTell('decline', [...CARDS.inbound, ...CARDS.outbound].find(c => c.tradeId === msg.tradeId));
        for (const kind of ['inbound', 'outbound']) {
          STATE.snapshot[kind] = STATE.snapshot[kind].filter(x => x.tradeId !== msg.tradeId);
          CARDS[kind] = CARDS[kind].filter(c => c.tradeId !== msg.tradeId);
        }
        STATE.inboundCount = STATE.snapshot.inbound.length;
        log.textContent = '→ trade #' + msg.tradeId + ' refusé/annulé (simulation)';
        return { ok: true, via: 'test', state: STATE };
      }
      case 'ronote:forget-account': {
        STATE.accounts = STATE.accounts.filter(a => a.id !== Number(msg.userId) || a.id === STATE.userId);
        return { state: STATE };
      }
      // Les deux inventaires de l'éditeur de contre-offre : les objets du
      // trade, puis des limiteds réels du fixture de portefeuille.
      // Value changes : de vrais items de la table, révisions inventées ; ?ru=0 : RoUtility non autorisé.
      case 'ronote:value-changes': {
        if (msg.source === 'routility' && new URLSearchParams(location.search).get('ru') === '0') return { off: true };
        const ids = Object.keys(fxPortfolio.playerassets).slice(0, 18);
        const now = Date.now();
        return { ts: now - 3 * 60e3, items: ids.map((id, n) => {
          const r = analysis.resolveItem({ assetId: Number(id), recentAveragePrice: 0 }, cat);
          const from = r.value || r.rap || 1000, pct = (n % 3 === 1 ? -1 : 1) * (5 + (n * 7) % 40) * (msg.source === 'routility' ? 0.6 : 1);
          return { key: 'a:' + id, id: Number(id), kind: 'asset', name: r.name, acronym: r.acronym || '', from, to: Math.round(from * (1 + pct / 100)), pct,
            at: now - n * 5 * 3600e3, owned: n % 4 === 0 ? 1 + (n % 3) : 0, thumb: thumbFor(r) };
        }) };
      }
      case 'ronote:place-info': return { placeId: msg.placeId, name: 'Jeu #' + msg.placeId, thumb: '' };
      case 'ronote:counter-load': {
        await new Promise(r => setTimeout(r, 500));
        const card = CARDS.inbound.find(c => c.tradeId === msg.tradeId) || CARDS.inbound.find(c => c.partner.id === Number(msg.partnerId));
        const fromTrade = (items) => items.map(i => ({ uaid: i.uaid, assetId: i.assetId, bundleId: i.bundleId,
          name: i.name, acronym: i.acronym, serial: i.serial, value: i.value, rap: i.rap, prudent: i.prudent,
          unknown: i.unknown, noValue: i.noValue, onHold: false, projected: i.projected, thumb: i.thumb }));
        const extra = (ids, base) => ids.map((id, n) => {
          const r = analysis.resolveItem({ assetId: Number(id), recentAveragePrice: 0 }, cat);
          return { uaid: uuid(base + n), assetId: r.assetId, bundleId: r.bundleId, name: r.name, acronym: r.acronym, serial: null,
            value: r.value, rap: r.rap, prudent: r.prudent, unknown: r.unknown, noValue: r.noValue,
            onHold: n === 2, projected: r.projected, thumb: thumbFor(r) };
        }).filter(i => !i.unknown);
        const ids = Object.keys(fxPortfolio.playerassets);
        return {
          myId: ME,
          // ?blocked=1 : Roblox refuse un trade avec ce joueur (can-trade-with)
          blocked: new URLSearchParams(location.search).has('blocked') ? 'UserCannotTrade' : null,
          me: { items: [...fromTrade(card?.analysis.give.items || []), ...extra(ids.slice(0, 24), 700000)] },
          // Le premier objet demandé manque (inventaire incomplet) : il s'affiche « non vérifié ».
          them: { complete: PROMO, partial: !PROMO, items: [...fromTrade(card?.analysis.get.items.slice(PROMO ? 0 : 1) || []), ...extra(ids.slice(24, 60), 800000)] }
        };
      }
      // ?challenge=1 : Roblox demande le code 2SV ; « 123456 » passe, tout autre code est refusé.
      case 'ronote:2sv': {
        await new Promise(r => setTimeout(r, 500));
        if (msg.resend) return { ok: true };
        if (msg.code !== '123456') return { badCode: true };
        return mockRuntime.sendMessage({ ...PENDING_COUNTER, passed: true });
      }
      case 'ronote:counter': {
        await new Promise(r => setTimeout(r, 400));
        if (new URLSearchParams(location.search).has('challenge') && !msg.passed) {
          PENDING_COUNTER = msg;
          return { twoStep: { key: 'demo', media: new URLSearchParams(location.search).get('challenge') === 'email' ? 'email' : 'authenticator' } };
        }
        const from = CARDS.inbound.find(c => c.tradeId === msg.tradeId);
        CARDS.inbound = CARDS.inbound.filter(c => c !== from);
        const card = sentCard(msg, from?.partner);
        HISTORY.unshift(told(card, 'countered_by_me'));
        log.textContent = '→ contre-offre #' + msg.tradeId + ' : donne ' + msg.give.join(',') + ' + ' + msg.giveRobux
          + ' R$ · demande ' + msg.get.join(',') + ' + ' + msg.getRobux + ' R$ (simulation)';
        return { ok: true, via: 'test', state: STATE, card };
      }
      case 'ronote:send-trade': {
        await new Promise(r => setTimeout(r, 400));
        const card = sentCard(msg);
        HISTORY.unshift(told(card, 'sent_by_me'));
        log.textContent = '→ nouveau trade à ' + msg.partnerId + ' : donne ' + msg.give.join(',') + ' + ' + msg.giveRobux
          + ' R$ · demande ' + msg.get.join(',') + ' + ' + msg.getRobux + ' R$ (simulation)';
        return { ok: true, via: 'test', tradeId: card.tradeId, state: STATE, card };
      }
      case 'ronote:accept': {
        // ?challenge=1 : Roblox exige une vérification en deux étapes, pour voir ce cas.
        if (new URLSearchParams(location.search).has('challenge') && !msg.passed) {
          PENDING_COUNTER = msg;
          log.textContent = '→ trade #' + msg.tradeId + ' : vérification demandée par Roblox (simulation)';
          return { twoStep: { key: 'demo', media: new URLSearchParams(location.search).get('challenge') === 'email' ? 'email' : 'authenticator' } };
        }
        const taken = CARDS.inbound.find(c => c.tradeId === msg.tradeId);
        demoTell('accept', taken);
        CARDS.inbound = CARDS.inbound.filter(c => c !== taken);
        if (taken) CARDS.completed = [{ ...taken, kind: 'completed', status: 'Completed', created: new Date().toISOString() }, ...CARDS.completed];
        relist();
        log.textContent = '→ trade #' + msg.tradeId + ' accepté (simulation)';
        return { ok: true, via: 'test', state: STATE };
      }
      case 'ronote:flex-open':
        mockChrome.demoOpen?.('flex/flex.html', msg.job);
        return { ok: true };
      case 'ronote:wrapped-open':
        mockChrome.demoOpen?.('wrapped/wrapped.html');
        return { ok: true };
      case 'ronote:premium-status': return { signedIn: false, permission: true, roblox: { id: STATE.userId, name: STATE.userLogin } };
      default:
        return {};
    }
  }
};

// Un stockage en mémoire qui prévient ses écouteurs, comme le vrai : ce que
// le popup y range (objectif, …) revient à l'écran.
// Seme comme le vrai stockage : le popup s'affiche depuis lui, sans attendre le worker.
const memory = { settings: SETTINGS, state: STATE, history: HISTORY, portfolio: FRESH ? [] : series, portfolioReport: FRESH ? null : report }, storeListeners = [];
// ?vault=1 : un coffre de code 2FA automatique pour ce compte (clé de démonstration, mot de passe « motdepasse-demo »).
const session = {};
if (new URLSearchParams(location.search).has('vault')) {
  const { seal } = await import('../../src/common/totp.js');
  memory['autoCode:' + STATE.userId] = { box: await seal('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', 'motdepasse-demo'), name: STATE.userLogin, at: Date.now() };
}
const mockChrome = {
  demoListeners: storeListeners,
  runtime: mockRuntime,
  storage: {
    local: {
      get: async (k) => Object.fromEntries((Array.isArray(k) ? k : [k]).filter(x => x in memory).map(x => [x, memory[x]])),
      set: async (obj) => {
        const changes = {};
        for (const [k, v] of Object.entries(obj)) { changes[k] = { oldValue: memory[k], newValue: v }; memory[k] = v; }
        storeListeners.forEach(fn => fn(changes, 'local'));
      },
      remove: async (k) => { for (const x of [k].flat()) delete memory[x]; }
    },
    // La mémoire du navigateur (code 2FA automatique : clé ouverte, drapeau « à côté de Roblox »).
    session: {
      get: async (k) => (k === null ? { ...session } : Object.fromEntries([k].flat().filter(x => x in session).map(x => [x, session[x]]))),
      set: async (obj) => {
        const changes = {};
        for (const [k, v] of Object.entries(obj)) { changes[k] = { oldValue: session[k], newValue: v }; session[k] = v; }
        storeListeners.forEach(fn => fn(changes, 'session'));
      },
      remove: async (k) => {
        const changes = {};
        for (const x of [k].flat()) { if (x in session) changes[x] = { oldValue: session[x] }; delete session[x]; }
        storeListeners.forEach(fn => fn(changes, 'session'));
      }
    },
    onChanged: { addListener: (fn) => storeListeners.push(fn) }
  },
  tabs: { create: ({ url }) => { if (mockChrome.demoOpen?.(url)) return; log.textContent = '→ ouvrirait ' + url; }, query: async () => [] },
  windows: { getCurrent: async () => ({ id: 1 }), create: ({ url }) => { log.textContent = '→ fenêtre ' + url; } },
  sidePanel: { open: async () => { log.textContent += ' + barre latérale'; } },
  // ?deny=1 : la boîte de permission refusée.
  permissions: {
    remove: async () => true,
    request: async () => !new URLSearchParams(location.search).has('deny'),
    contains: async () => true
  }
};
globalThis.__ronoteMock = mockChrome;

// La démo du site (demo.html) : changer de compte pour de bon. Dans l'extension, c'est roblox.com qui bascule et RoNote
// suit le nouveau compte ; ici, chaque compte connu a sa part des trades et du portefeuille de démonstration, pour
// qu'on voie le popup changer : le premier a tout, le deuxième un trade de chaque sorte, le troisième rien.
const ALL_CARDS = { ...CARDS }, ALL_TRACKED = STATE.tracked;
let SHARE = 1;
function shared(x) {
  if (SHARE === 1) return x;
  const cut = (o, keys) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, keys.includes(k) && typeof v === 'number' ? Math.round(v * SHARE) : v]));
  return Array.isArray(x) ? x.map(p => cut(p, ['v', 'r'])) : cut(x, ['value', 'rap']);
}
/** Le relevé et les compteurs, après un trade qui change de liste. */
function relist() {
  Object.assign(STATE.snapshot, { at: Date.now(), ...Object.fromEntries(['inbound', 'outbound', 'completed'].map(k => [k, CARDS[k].map(lite)])) });
  STATE.inboundCount = CARDS.inbound.length;
}
/**
 * Le trade que le visiteur vient d'envoyer : sa carte rejoint les envoyés. Dans la démo du site, le partenaire répond quelques
 * secondes plus tard, comme un vrai : il refuse ce qui lui coûte plus de 10 %, il prend le reste.
 */
function sentCard(msg, partner) {
  const name = msg.partner || 'Player', who = partner || { id: Number(msg.partnerId), name, displayName: name };
  const items = (list) => (list || []).map(i => {
    const rap = analysis.resolveItem({ assetId: i.assetId, bundleId: i.bundleId, recentAveragePrice: 0 }, cat).rap;
    return i.bundleId ? bundle(i.bundleId, rap, i.name, i.serial) : asset(i.assetId, rap, i.name, i.serial);
  });
  const card = makeCard('outbound', who, items(msg.giveItems), items(msg.getItems), { robuxMine: msg.giveRobux, robuxTheirs: msg.getRobux, minutes: 0 });
  CARDS.outbound = [card, ...CARDS.outbound];
  relist();
  if (mockChrome.demoEvent) setTimeout(() => settle(card, !(card.analysis.pctMain > 10)), 6500);
  return card;
}
function settle(c, yes) {
  if (!c || !CARDS.outbound.includes(c)) return false;   // annulé entre-temps
  CARDS.outbound = CARDS.outbound.filter(x => x !== c);
  if (yes) CARDS.completed = [{ ...c, kind: 'completed', status: 'Completed', created: new Date().toISOString() }, ...CARDS.completed];
  relist();
  HISTORY.unshift({ ...told(c, yes ? 'outbound_accepted' : 'outbound_declined'), at: Date.now() });
  demoTell(yes ? 'accepted' : 'declined', c);
  return true;
}
// Ce qui arrive à un trade dans la démo est dit à la page qui l'embarque (demo.html pose `demoEvent`) : elle en fait la
// notification que l'extension enverrait.
const SAID = { accept: 'completed', accepted: 'outbound_accepted', declined: 'outbound_declined', received: 'inbound' };   // un trade qu'on refuse soi-même ne notifie rien
async function demoTell(type, card) {
  if (!card || !mockChrome.demoEvent) return;
  const who = card.partner?.displayName || '';
  const notice = SAID[type] ? await (await import('./demo-notice.js')).notice({ kind: SAID[type], tradeId: card.tradeId, who, analysis: card.analysis }) : null;
  mockChrome.demoEvent({ type, who, face: card.headshot || null, notice });
}
// Un partenaire accepte un trade envoyé, sans que le visiteur ait rien fait : il quitte les envoyés et rejoint les terminés.
mockChrome.demoAccepted = () => settle(CARDS.outbound[0], true);
// La notification d'une offre qui arrive, demandée par la page : rien ne change dans les listes.
mockChrome.demoRing = () => demoTell('received', ALL_CARDS.inbound[0]);
mockChrome.demoSwitch = (id) => {
  const k = STATE.accounts.findIndex(a => a.id === Number(id));
  if (k < 0) return false;
  const a = STATE.accounts[k], n = [Infinity, 1, 0][k] ?? 0;
  SHARE = [1, 0.18, 0.02][k] ?? 0.02;
  for (const kind of ['inbound', 'outbound', 'completed']) CARDS[kind] = ALL_CARDS[kind].slice(-n || ALL_CARDS[kind].length);
  a.at = Date.now();
  Object.assign(STATE, { userId: a.id, userName: a.displayName, userLogin: a.name, userAvatar: a.avatar, inboundCount: CARDS.inbound.length, tracked: k ? {} : ALL_TRACKED,
    snapshot: { at: Date.now(), inbound: CARDS.inbound.map(lite), outbound: CARDS.outbound.map(lite), completed: CARDS.completed.map(lite) },
    portfolioLast: FRESH ? null : { v: Math.round(report.value * SHARE), r: Math.round(report.rap * SHARE), at: Date.now() } });
  return true;
};

/* ------------------------- états pour les captures --------------------- */

// Captures sans clic (Chrome headless) :
//   ?tab=stats&view=grid&metric=r&hidden=1&scroll=320&item=1&lang=en
// Les préférences du portefeuille vivent dans localStorage, que le popup lit
// à son chargement : on les pose avant d'écrire la page. Sans paramètre,
// l'aperçu repart donc toujours des valeurs par défaut.
const shot = new URLSearchParams(location.search);
{
  const prefs = {};
  for (const k of ['view', 'range', 'sort', 'filter']) if (shot.get(k)) prefs[k] = shot.get(k);
  if (shot.get('series')) prefs.series = shot.get('series').split(',');
  if (shot.has('hidden')) prefs.hidden = shot.get('hidden') === '1';
  try { localStorage.setItem('ronote:wallet', JSON.stringify(prefs)); } catch { /* aperçu sans stockage */ }
}

/* ------------------------------ montage -------------------------------- */

const base = new URL('../../src/popup/', location.href).href;
let html = await fetch('../../src/popup/popup.html').then(r => r.text());
html = html
  .replace('<head>', `<head><base href="${base}">
    <script>globalThis.browser = globalThis.chrome = parent.__ronoteMock;<\/script>`);

// `about:blank` est de meme origine : on peut poser le faux `chrome` sur la
// fenetre AVANT d'ecrire le document, donc avant que popup.js ne s'execute.
const frame = document.getElementById('f');
frame.contentWindow.browser = frame.contentWindow.chrome = mockChrome;
const doc = frame.contentDocument;
doc.open();
doc.write(html);
doc.close();

// Le popup fixe sa largeur (rail compris, et la fiche d'un joueur l'élargit) : le cadre suit, comme le fait Chrome.
{
  const fit = () => {
    if (doc.documentElement.classList.contains('in-panel')) return;   // barre latérale : la largeur est celle qu'on lui donne
    const w = doc.body?.offsetWidth || 494;   // 420 + le rail, 800 fiche ouverte
    frame.style.width = frame.parentElement.style.width = w + 'px';
  };
  new frame.contentWindow.MutationObserver(fit).observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] });
}

document.querySelectorAll('button[data-tab]').forEach(b => {
  b.addEventListener('click', () => {
    const el = frame.contentDocument.querySelector(`.tab[data-tab="${b.dataset.tab}"]`);
    el?.click();
  });
});

if (shot.get('tab')) {
  const pdoc = frame.contentDocument;
  const until = async (test) => {
    for (let i = 0; i < 120 && !test(); i++) await new Promise(r => setTimeout(r, 50));
  };
  // popup.js est un module : il ne s'exécute qu'une fois ses imports chargés.
  await until(() => pdoc.getElementById('acct')?.textContent.startsWith('@'));
  pdoc.querySelector(`.tab[data-tab="${shot.get('tab')}"]`)?.click();
  // Le défilement attend que la liste ait du contenu : sinon il retombe à zéro.
  await until(() => pdoc.querySelector('#list .tc-swap, #list .w-hero, #list .h-hero, #list .jr, #list .empty'));
  // `click=sel1|sel2` : clique ces éléments dans l'ordre (un sous-onglet, un filtre), avant le défilement.
  for (const sel of (shot.get('click') || '').split('|').filter(Boolean)) {
    await until(() => pdoc.querySelector(sel));
    pdoc.querySelector(sel)?.click();
    await new Promise(r => setTimeout(r, 400));
  }
  if (shot.get('scroll')) pdoc.getElementById('list').scrollTop = Number(shot.get('scroll'));
  // `scrub=0.6` : simule le survol du graphique à 60 % de sa largeur.
  if (shot.get('scrub')) {
    await until(() => pdoc.getElementById('w-plot'));
    const plot = pdoc.getElementById('w-plot');
    const box = plot.getBoundingClientRect();
    plot.dispatchEvent(new frame.contentWindow.PointerEvent('pointermove', {
      clientX: box.left + box.width * Number(shot.get('scrub')), bubbles: true
    }));
  }
  if (shot.get('item')) pdoc.querySelector('[data-item]')?.click();
  // `trade=1` : ouvre le zoom du premier trade évalué ; `detail=1` : déplie son détail.
  if (shot.get('trade') || shot.get('detail')) {
    await until(() => pdoc.querySelector('.tc-body[data-zoom] .tc-swap'));
    // `trade=2` ouvre le deuxième trade de la liste, `detail=2` déplie le sien.
    const nth = (sel, key) => pdoc.querySelectorAll(sel)[Math.max(1, Number(shot.get(key)) || 1) - 1];
    await until(() => pdoc.querySelectorAll('.tc-body[data-zoom] .tc-swap').length >= Number(shot.get('trade') || shot.get('detail')));
    if (shot.get('detail')) nth('button[data-expand]', 'detail')?.click();
    else nth('.tc-body[data-zoom]', 'trade')?.click();
  }
  // `player=2` : ouvre la fiche du joueur de la deuxième carte.
  if (shot.get('player')) {
    const n = Math.max(1, Number(shot.get('player')) || 1);
    await until(() => pdoc.querySelectorAll('.tc button[data-player]').length >= n);
    pdoc.querySelectorAll('.tc button[data-player]')[n - 1]?.click();
    // `ftab=gone` : ses bundles qu'il n'a plus ; `pscroll=420` : fait défiler la fiche.
    if (shot.get('ftab') || shot.get('pscroll')) {
      await until(() => pdoc.querySelector('#p-body [data-ftab]'));
      if (shot.get('ftab')) pdoc.querySelector(`#p-body [data-ftab="${shot.get('ftab')}"]`)?.click();
      if (shot.get('pscroll')) pdoc.getElementById('p-body').scrollTop = Number(shot.get('pscroll'));
    }
  }
}
