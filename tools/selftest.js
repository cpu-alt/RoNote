/**
 * ==========================================================================
 *  AUTO-TESTS : a ouvrir dans un navigateur
 * --------------------------------------------------------------------------
 *      python tools/serve.py        puis  http://127.0.0.1:8777/tools/selftest.html
 *
 *  Charger reellement les modules dans un navigateur verifie d'un coup ce
 *  qu'aucun outil externe n'est installe pour verifier ici : la syntaxe, les
 *  imports, et le comportement. Un module qui ne compile pas fait echouer
 *  l'import, donc le test.
 *
 *  Les jeux d'essai sont de VRAIES reponses d'API, pas des maquettes :
 *  c'est le seul moyen de detecter qu'un renommage de champ cote Roblox ou
 *  Rolimon's casse silencieusement l'evaluation.
 * ==========================================================================
 */

/* --- faux `chrome`, avant tout import : shim.js le lit au chargement ----- */
const store = {};
globalThis.chrome = {
  storage: {
    local: {
      get: async (k) => {
        const keys = k == null ? Object.keys(store) : (Array.isArray(k) ? k : [k]);
        const out = {};
        for (const key of keys) if (key in store) out[key] = store[key];
        return out;
      },
      set: async (obj) => { Object.assign(store, obj); }
    }
  },
  runtime: {
    getURL: (p) => p,
    onMessage: { addListener() {} },
    onInstalled: { addListener() {} },
    onStartup: { addListener() {} },
    sendMessage: async () => ({}),
    getContexts: async () => []
  },
  notifications: {
    create: async () => 'id', clear: async () => {},
    onClicked: { addListener() {} }, onButtonClicked: { addListener() {} },
    onClosed: { addListener() {} }
  },
  alarms: { onAlarm: { addListener() {} }, clear: async () => {}, create: async () => {} },
  action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {}, setPopup: async () => {}, onClicked: { addListener() {} } },
  tabs: { query: async () => [], create: async () => {}, update: async () => {} },
  scripting: { executeScript: async () => [] },
  declarativeNetRequest: { updateSessionRules: async () => {} }
};

const out = document.getElementById('out');
let pass = 0, fail = 0;

const line = (cls, txt) => {
  const d = document.createElement('div');
  d.className = 'l ' + cls;
  d.textContent = txt;
  out.appendChild(d);
};
const group = (t) => { const h = document.createElement('h2'); h.textContent = t; out.appendChild(h); };
const info = (t) => line('info', '  ' + t);

function check(label, got, expected) {
  const g = JSON.stringify(got), e = JSON.stringify(expected);
  if (g === e) { pass++; line('ok', '✓ ' + label); }
  else { fail++; line('ko', `✗ ${label}\n      attendu ${e}\n      obtenu  ${g}`); }
}
function truthy(label, v) { check(label, !!v, true); }

const json = (p) => fetch(p).then(r => r.json());

/* ======================================================================== */

try {
  const roli = await import('../src/common/roli.js');
  const apiMod = await import('../src/common/api.js');
  const analysis = await import('../src/common/analysis.js');
  const portfolio = await import('../src/common/portfolio.js');
  const filters = await import('../src/common/filters.js');
  const thumbs = await import('../src/common/thumbs.js');
  await import('../src/common/proof-merge.js');   // proof de plusieurs trades : la syntaxe chargée pour de vrai
  await import('../src/common/projected-estimate.js');   // vrai prix d'un projected (Elite)
  const streams = await import('../src/background/streams.js');
  const tracker = await import('../src/background/tracker.js');
  await import('../src/background/alerts.js');
  const utils = await import('../src/common/utils.js');
  await import('../src/common/defaults.js');
  await import('../src/common/state.js');
  await import('../src/common/send-window.js');
  await import('../src/common/filters.js');
  await import('../src/common/tones.js');
  await import('../src/common/totp.js');
  await import('../src/background/twostep.js');
  await import('../src/background/profit.js');
  await import('../src/avatar/rbxm.js');
  await import('../src/avatar/mesh.js');
  await import('../src/avatar/engine.js');
  await import('../src/avatar/item.js');
  await import('../src/avatar/outfit.js');
  await import('../src/avatar/stylist.js');
  await import('../src/background/cabine.js');
  {
    const { inCart, cost } = await import('../src/cabine/caisse.js'), it = (x) => ({ price: 5, lowestPrice: 5, itemRestrictions: [], ...x });
    check('caisse : ce que le panier de Roblox accepte', [it(), it({ price: 0, lowestPrice: 0 }), it({ collectibleItemId: 'x', itemRestrictions: ['Collectible'] })].map(inCart), [true, true, true]);
    check('caisse : ce qu\'il refuse', [undefined, { itemRestrictions: [] }, it({ isOffSale: true }), it({ saleLocationType: 'ExperiencesDevApiOnly' }), it({ itemRestrictions: ['LimitedUnique'] })].map(inCart), [false, false, false, false, false]);
    check('caisse : vendu en jeu, prix de revente', cost(it({ saleLocationType: 'ExperiencesDevApiOnly', hasResellers: true, lowestResalePrice: 9 })), 9);
  }
  await import('../src/common/qr.js');
  await import('../src/common/pwfield.js');
  await import('../src/background/notifier.js');
  await import('../src/background/cards.js');
  // Charges pour leur seule syntaxe : une apostrophe mal echappee dans l'un
  // d'eux tue la page qui l'importe, et rien d'autre ne le verrait. La liste
  // est tenue a jour par tools/check.py, qui refuse un module absent d'ici.
  await import('../src/common/shim.js');
  await import('../src/common/ui.js');
  await import('../src/common/icons.js');
  await import('../src/common/player.js');
  await import('../src/common/changelog.js');
  await import('../src/common/revalue.js');
  await import('../src/common/counter-match.js');
  const { morph } = await import('../src/common/fluid.js');
  const box = document.createElement('div');
  morph(box, '<ul><li><img src="data:,">a</li><li>b</li></ul><input value="x">');
  const img = box.querySelector('img'), li2 = box.querySelectorAll('li')[1];
  box.querySelector('input').value = 'tapé';
  morph(box, '<ul><li class="on"><img src="data:,">a</li><li>c</li><li>d</li></ul><input value="y">');
  check('morph : même résultat qu’un innerHTML', box.innerHTML, '<ul><li class="on"><img src="data:,">a</li><li>c</li><li>d</li></ul><input value="y">');
  check('morph : les nœuds inchangés restent (vignette, ligne)', [box.querySelector('img') === img, box.querySelectorAll('li')[1] === li2], [true, true]);
  check('morph : la valeur d’un champ suit le gabarit', box.querySelector('input').value, 'y');
  morph(box, '<ul><li>a</li></ul>');
  check('morph : le surplus disparaît', box.innerHTML, '<ul><li>a</li></ul>');
  await import('../src/background/neuronal.js');
  await import('../src/background/premium.js');
  await import('../src/background/tradeads.js');
  await import('../src/background/proof.js');
  await import('../src/background/sent.js');
  await import('../src/background/update.js');      // « mise à jour disponible »
  await import('../src/common/flags.js');          // ce que le paquet contient (release sans Mass send)
  await import('../src/common/mass.js');            // mass send : le moteur pur
  await import('../src/background/mass.js');        // mass send : l'envoi
  await import('../src/mass/mass.js');              // mass send : la page
  await import('../src/mass/guide.js');             // mass send : le guide (textes)
  await import('../src/common/mass-sims.js');       // mass send : les trades simulés (texte, webhook Discord)
  await import('../src/background/sim-card.js');    // mass send : la carte image d'un trade simulé (Discord)
  await import('../src/mass/flow/canvas.js');       // mass send : la toile React Flow (construite par Vite)
  await import('../src/options/capture.js');
  await import('../src/welcome/welcome.js');
  await import('../src/popup/twostep.js');
  await import('../src/popup/autocode-quick.js');     // le cadenas du popup : le code 2FA en un clic
  await import('../src/common/autocode-beside.js');   // activer le code 2FA à côté de Roblox
  await import('../src/options/autocode.js');         // l'assistant du code 2FA (réglages, barre latérale)

  group('Une icône par thème');
  {
    const { THEMES } = await import('../src/options/themes.js'), files = THEMES.flatMap(x => ['.svg', '-16.png', '-32.png'].map(end => `../src/icons/${x.ui}${end}`));
    check('aucune ne manque', (await Promise.all(files.map(async f => (await fetch(f)).ok ? '' : f))).filter(Boolean), []);
  }

  group('Oreilles de Neko');
  {
    await import('../src/common/ears.js');
    const c = Object.assign(document.createElement('canvas'), { width: 80, height: 80 }), g = c.getContext('2d');
    check('photo vide : pas de couleur', rnEars.coat(c), null);
    g.fillStyle = '#3c78f0'; g.fillRect(0, 0, 80, 34); g.fillStyle = '#e03030'; g.fillRect(0, 44, 80, 36);
    check('elles prennent la couleur du haut de la photo, pas celle des habits', rnEars.coat(c).map(Math.round), [60, 120, 240]);
  }

  group('Curseurs');
  {
    await import('../src/common/cursors.js');
    const drawn = await Promise.all(Object.keys(rnCursor.sets).map(async ui => {
      const all = [...rnCursor(ui).matchAll(/url\("(data:[^"]+)"\) (\d+) (\d+)/g)];
      const good = await Promise.all(all.map(([, url, x, y]) => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth === 32 && x < 32 && y < 32); i.onerror = () => r(false); i.src = url; })));
      return good.filter(Boolean).length;
    }));
    check('dix dessins lisibles par thème, leur point actif dedans', drawn, Array(6).fill(10));
    check('un thème sans dessin garde la souris du système', rnCursor('classic'), '');
  }

  group('Modules');
  line('ok', '✓ tous les modules se chargent (syntaxe + imports)');
  pass++;

  /* ------------------------- catalogue Rolimon's ------------------------ */
  group("Catalogue Rolimon's");
  const rawV3 = await json('./fixtures/rolimons-v3-itemdetails.json');
  const rawV1 = await json('./fixtures/rolimons-itemdetails.json');
  const v3 = roli.parseItems(rawV3);
  const v1 = roli.parseItems(rawV1);

  truthy('v3 : assets lus', Object.keys(v3.assets).length > 2000);
  truthy('v3 : bundles lus', Object.keys(v3.bundles).length > 100);
  truthy('v1 : items lus', Object.keys(v1.assets).length > 2000);
  info(`${Object.keys(v3.assets).length} assets, ${Object.keys(v3.bundles).length} bundles, ${Object.keys(v1.assets).length} en v1`);

  // v3 a laisse tomber la colonne « hyped » : `rare` est la DERNIERE colonne,
  // pas l'indice 9. Se tromper la-dessus fait passer un objet rare pour banal.
  const dc3 = roli.readEntry(v3.assets['1031429']);   // Domino Crown
  const dc1 = roli.readEntry(v1.assets['1031429']);
  check('Domino Crown : value identique v1/v3', dc3.value, dc1.value);
  check('Domino Crown : rare detecte en v3 (9 colonnes)', dc3.rare, true);
  check('Domino Crown : rare detecte en v1 (10 colonnes)', dc1.rare, true);
  const jc = roli.readEntry(v3.assets['1037673']);    // Jester's Cap
  check("Jester's Cap : projected", jc.projected, true);
  check("Jester's Cap : pas de value publiee -> retombe sur le RAP", [jc.noValue, jc.value], [true, jc.rap]);

  /* ---------------------------- pont visages ---------------------------- */
  group('Pont visage ↔ bundle');
  const cat = roli.mergeSources(v3, v1);
  const bridged = Object.keys(cat.faceOf).length;
  truthy(`${bridged} bundles rapproches de leur ancien visage`, bridged >= 150);
  check('The Dog Whisperer : bundle -> ancien asset',
    cat.faceOf['160001924154932'], '34764447');
  check('The Dog Whisperer : ancien asset -> bundle',
    cat.bundleOf['34764447'], '160001924154932');
  // « Zip It! » existe en visage (24126147) ET en chapeau (100931472).
  // Restreindre la recherche aux assets que v3 a retires evite le faux positif.
  check('Zip It! : rapproche du VISAGE, pas du chapeau',
    cat.faceOf['265775141751850'], '24126147');
  // Un bundle qui n'a jamais ete un visage ne doit etre rapproche de rien.
  check('The Jade Catseye : aucun ancien visage', cat.faceOf['939596'], undefined);
  check('le bundle reste cote malgre tout',
    roli.readEntry(cat.bundles['939596']).value > 0, true);

  /* --------------------- normalisation d'un trade v2 -------------------- */
  group('Detail de trade : schema v2 (bundles)');
  // Reponse conforme au schema officiel de trades.roblox.com v2 : c'est celui
  // que Roblox sert des qu'un trade contient un bundle, donc un visage.
  const rawTrade = {
    tradeId: 2645140139823455,
    status: 'Open',
    participantAOffer: {
      user: { id: 1, name: 'Moi', displayName: 'Moi' },
      robux: 0,
      items: [{
        collectibleItemInstanceId: 'a1b2',
        itemTarget: { itemType: 'Asset', targetId: '1031429' },
        itemName: 'Domino Crown', serialNumber: null, recentAveragePrice: 5726071
      }]
    },
    participantBOffer: {
      user: { id: 2, name: 'Bob', displayName: 'Bob' },
      robux: 1000,
      items: [{
        collectibleItemInstanceId: 'c3d4',
        itemTarget: { itemType: 'Bundle', targetId: '160001924154932' },
        itemName: 'The Dog Whisperer', serialNumber: 12, recentAveragePrice: 64766
      }]
    }
  };
  const d2 = apiMod.normalizeTradeDetail(rawTrade, { created: '2026-01-01T00:00:00Z' });
  check('deux offres reconnues', d2.offers.length, 2);
  check('un asset garde son assetId',
    [d2.offers[0].userAssets[0].assetId, d2.offers[0].userAssets[0].bundleId], [1031429, 0]);
  // LE bug corrige : sans lecture de `itemTarget`, ces deux nombres valaient 0
  // et TOUS les objets du trade perdaient leur cote et leur vignette.
  check('un bundle est reconnu comme bundle',
    [d2.offers[1].userAssets[0].assetId, d2.offers[1].userAssets[0].bundleId],
    [0, 160001924154932]);
  check('serie conservee', d2.offers[1].userAssets[0].serialNumber, 12);
  check("l'identifiant d'exemplaire n'est jamais pris pour un assetId",
    d2.offers[1].userAssets[0].id, 'c3d4');
  check('date reprise de la liste des trades', d2.created, '2026-01-01T00:00:00Z');

  // v1 : `id` est le userAssetId. Le prendre pour un assetId cassait tout.
  const d1 = apiMod.normalizeTradeDetail({
    id: 42, created: 'x', status: 'Open',
    offers: [
      { user: { id: 1 }, robux: 0, userAssets: [{ id: 99999, assetId: 1031429, name: 'Domino Crown', recentAveragePrice: 100 }] },
      { user: { id: 2 }, robux: 0, userAssets: [] }
    ]
  });
  check('v1 : assetId lu, id ignore',
    [d1.offers[0].userAssets[0].assetId, d1.offers[0].userAssets[0].id], [1031429, 99999]);

  /* ------------------------ resolution d'un objet ----------------------- */
  group("Resolution d'un objet");
  const ctx = { ...cat, ratio: 1.6, changes: {}, ready: true };
  const face = analysis.resolveItem(d2.offers[1].userAssets[0], ctx);
  check('visage : reconnu comme bundle', face.isBundle, true);
  check('visage : ancien asset retrouve', face.legacyAssetId, 34764447);
  truthy('visage : cote trouvee', face.value > 0);
  check('visage : cote issue du bundle', face.source, 'bundle');
  check('visage : vignette = ancienne image plate en premier',
    analysis.thumbKeysFor(face)[0], 'a:34764447');

  // Un identifiant de bundle arrivant dans le champ assetId (v2 « Unknown »)
  // doit quand meme etre reconnu.
  const viaAsset = analysis.resolveItem(
    { assetId: 160001924154932, name: '', recentAveragePrice: 0 }, ctx);
  check('bundle glisse dans assetId : reconnu quand meme', !!viaAsset.legacyAssetId, true);

  // Et l'ancien asset d'un visage (pages, vieux caches) doit mener au bundle.
  const legacy = analysis.resolveItem({ assetId: 34764447, name: '' }, ctx);
  check('ancien asset de visage -> bundle', legacy.bundleId, 160001924154932);

  const hat = analysis.resolveItem({ assetId: 1031429, name: '', recentAveragePrice: 5726071 }, ctx);
  check('chapeau ordinaire : pas un visage', hat.legacyAssetId, 0);
  check('chapeau : value Rolimon\'s prioritaire sur le RAP', hat.value, 24000000);

  const nobody = analysis.resolveItem({ assetId: 999999999, name: 'Inconnu' }, ctx);
  check('objet inconnu : marque sans cote, jamais valorise a 0',
    [nobody.unknown, nobody.value], [true, 0]);

  /* ----------------------------- analyse -------------------------------- */
  group('Analyse du trade');
  const a = analysis.analyze(d2, 1, ctx, null, null, { valueBasis: 'value', robuxTax: true });
  check('base = value', a.basis, 'value');
  // Robux recus : 1000 bruts, 700 nets des 30 % preleves par Roblox.
  check('Robux recus comptes nets de taxe', a.get.robuxNet, 700);
  check('taxe signalee', [a.robuxTaxed, a.robuxLost], [true, 300]);
  check('total donne = value du Domino Crown', a.give.value, 24000000);
  check('total recu = value du visage + Robux nets', a.get.value, 55000 + 700);
  truthy('verdict tres defavorable', analysis.verdict(a).tone === 'loss');

  // Un objet sans cote ne doit jamais valoir zero en silence.
  const dPart = apiMod.normalizeTradeDetail({
    id: 7, status: 'Open',
    offers: [
      { user: { id: 1 }, robux: 0, userAssets: [{ assetId: 1031429, name: 'DC', recentAveragePrice: 5726071 }] },
      { user: { id: 2 }, robux: 0, userAssets: [{ assetId: 999999999, name: 'Nouveaute', recentAveragePrice: 0 }] }
    ]
  });
  const aPart = analysis.analyze(dPart, 1, ctx, null, null, { valueBasis: 'value' });
  check('objet sans cote -> ecart non calculable', [aPart.incomplete, aPart.unknownCount], [true, 1]);
  check('verdict = sans cote', analysis.verdict(aPart).tone, 'unknown');
  check("un trade incomplet n'est jamais filtre",
    filters.passesFilters({ kind: 'inbound', analysis: aPart, partner: { id: 2 } },
      { onlyWins: true, minGainPercent: 50, ignoredUsers: [] }).ok, true);

  check('assets a resoudre par le catalogue', analysis.unresolvedAssetIds(dPart, ctx), [999999999]);
  check('assets a completer par le RAP officiel',
    analysis.missingValueAssetIds(dPart, ctx), [999999999]);

  /* ---------------------------- portefeuille ---------------------------- */
  group('Portefeuille (donnees reelles anonymisees)');
  const fx = await json('./fixtures/portfolio-sample.json');
  const rep = portfolio.fromRolimons(portfolio.emptyReport(fx.userId), fx.playerinfo,
    { counts: fx.playerassets, holds: [] }, cat);
  info(`Rolimon's annonce ${fx.playerinfo.value.toLocaleString('fr-FR')}`);
  check("valeur : celle de Rolimon's, sans correction", rep.value, fx.expected.value);
  check('chaque visage liste une fois, sous son bundle',
    rep.items.filter(i => i.faceAssetId).reduce((s, i) => s + i.count, 0), fx.expected.faces);
  check('aucun ancien exemplaire de visage liste en plus',
    Object.keys(rep.holdings).filter(k => k.startsWith('a:') && cat.bundleOf?.[k.slice(2)]).length, 0);
  check('chaque ligne sait quelle vignette demander',
    portfolio.portfolioThumbKeys(rep).every(k => k.length > 0), true);

  /* ------------------------------ vignettes ----------------------------- */
  group('Vignettes');
  check('cle asset / bundle', [thumbs.assetKey(12), thumbs.bundleKey(12)], ['a:12', 'b:12']);
  check('objet sans identifiant : aucune cle', analysis.thumbKeysFor({}), []);

  /* --------------------------- anti-doublon ----------------------------- */
  group('Anti-doublon et suivi');
  const st = {};
  streams.markSeen(st, 'inbound', [5]);
  check('markSeen sur un flux inexistant ne casse rien', st.inbound, undefined);
  st.inbound = { seen: [3], seededAt: 1 };
  streams.markSeen(st, 'inbound', [7, 3]);
  check('markSeen : ids uniques, les derniers marques en tete', st.inbound.seen, [7, 3]);
  check('statut normalise', ['Rejected due to an error', 'countered', 'COMPLETED'].map(tracker.normStatus),
    ['RejectedDueToError', 'Countered', 'Completed']);

  /* ------------------------- synchro entre appareils --------------------- */
  group('Synchro');
  const sync = await import('../src/common/sync.js');
  const base = { lang: 'fr', syncDevices: true, neuronalShare: true,
    favUsers: [{ id: 7, name: 'a', at: 1, thumb: 'https://t.rbxcdn.com/x', thumbAt: 2 }] };
  const part = sync.syncablePart(base);
  check('synchro : consentement Neuronal et option restent locaux', ['syncDevices', 'neuronalShare'].filter(k => k in part), []);
  check('synchro : vignettes retirees', part.favUsers, [{ id: 7, name: 'a', at: 1 }]);
  const merged = sync.mergeIncoming({ ...base, syncDevices: true, neuronalShare: false }, { ...part, lang: 'en', neuronalShare: true });
  check("synchro : reglage recu adopte, consentement d'ici garde", [merged.lang, merged.neuronalShare], ['en', false]);
  check("synchro : vignette d'ici remise", merged.favUsers[0].thumb, 'https://t.rbxcdn.com/x');
  check('synchro : même valeur, clés dans un autre ordre', sync.stable({ b: 1, a: [2, { d: 1, c: 0 }] }), sync.stable({ a: [2, { c: 0, d: 1 }], b: 1 }));

  group('Watchlist');
  const wl = await import('../src/background/watchlist.js');
  const wp = wl.pricesOf([{ id: 5, itemType: 'Asset', lowestResalePrice: 900 }, { id: 6, itemType: 'Bundle', lowestPrice: 50 }]);
  check('watchlist : prix par clé', wp, { a5: 900, b6: 50 });
  const wlist = [{ id: 5, kind: 'asset', name: 'x' }, { id: 6, kind: 'bundle', name: 'y' }];
  check('watchlist : première lecture, pas d’alerte', wl.movesOf(wlist, wp, {}).length, 0);
  check('watchlist : petit écart (moins d’un quart du RAP), silencieux', wl.movesOf(wlist, { a5: 850 }, { a5: { ref: 900 } }, { a5: 1000 }).length, 0);
  check('watchlist : baisse nette, alerte avec le %', wl.movesOf(wlist, { a5: 600 }, { a5: { ref: 900 } }, { a5: 1000 }).map(m => [m.id, m.ref, m.pct]), [[5, 900, -33]]);
  check('watchlist : hausse nette aussi', wl.movesOf(wlist, { a5: 1200 }, { a5: { ref: 900 } }, { a5: 1000 }).length, 1);
  check('watchlist : personne en vente, silencieux', wl.movesOf(wlist, { a5: 0 }, { a5: { ref: 900 } }, { a5: 1000 }).length, 0);
  check('watchlist : seuil réglé à 10 %, le petit écart sonne', wl.movesOf(wlist, { a5: 800 }, { a5: { ref: 900 } }, { a5: 1000 }, 0.1).length, 1);
  check('watchlist : une vente déduite du RAP', wl.salesOf(wlist, { a5: 1050 }, { a5: { rap: 1000 } }).map(s => [s.id, s.price]), [[5, 1500]]);
  check('watchlist : RAP inchangé ou première lecture, pas de vente', wl.salesOf(wlist, { a5: 1000, b6: 40 }, { a5: { rap: 1000 } }).length, 0);
  check('watchlist : sans RAP, jugé sur le prix d’avant', wl.movesOf(wlist, { b6: 30 }, { b6: { ref: 50 } }).length, 1);
  const msg = await import('../src/background/messages.js');
  const conv = (id, mid, from, unread) => ({ id, type: 'one_to_one', unread_message_count: unread,
    user_data: { [from]: { combined_name: 'Bob (@bob)' } }, preview_message: { id: mid, sender_user_id: from, content: 'yo' } });
  const convs = [conv('c1', 'm1', 7, 2), conv('c2', 'm2', 1, 1), conv('c3', 'm3', 8, 0)];
  check('messages : non lu, venu de l’autre', msg.unreadMessages(convs, {}, 1).map(h => [h.convId, h.name, h.unread]), [['c1', 'Bob (@bob)', 2]]);
  check('messages : déjà notifié, pas deux fois', msg.unreadMessages(convs, msg.lastIds(convs), 1).length, 0);
  check('messages : nouveau message, nouvelle alerte', msg.unreadMessages([conv('c1', 'm9', 7, 3)], msg.lastIds(convs), 1).length, 1);
  check('messages : sortie de la liste puis revenue, pas de 2e alerte', msg.unreadMessages(convs, msg.lastIds([conv('c9', 'm8', 7, 1)], msg.lastIds(convs)), 1).length, 0);
  const old = conv('c4', 'm4', 7, 1); old.preview_message.created_at = new Date(Date.now() - 90 * 864e5).toISOString();
  check('messages : écrit avant que RoNote surveille, pas d’alerte', msg.unreadMessages([old], {}, 1, Date.now() - 864e5).length, 0);
  check('messages : reçu PC éteint, alerte au rallumage', msg.unreadMessages([old], {}, 1, Date.now() - 100 * 864e5).length, 1);
  const wlPopup = await import('../src/popup/watchlist.js');
  check('watchlist : le popup se charge', typeof wlPopup.renderWatchlist, 'function');

  group("Deals Rolimon's");
  const rd = await import('../src/background/roli-deals.js');
  const rdItems = rd.itemsOf({ activity: { '1:5': ['A', 100, 80, 100, 1, 5], '2:7': ['B', 100, 0, 50, 2, 7] },
    details: { '1:5': ['A', 100, 80, 'a', null, 120, 120, null, null, 'u'], '2:7': ['B', 50, 0, 'b', null, null, 50, null, null, null] } });
  check("deals Rolimon's : remise RAP et value", rd.dealOf(rdItems['1:5']), { rap: 20, value: 33 });
  rd.applyActivity(rdItems, [[200, 0, 5, 1, 60], [50, 1, 5, 1, 999]]);
  check("deals Rolimon's : changement récent appliqué, ancien ignoré", [rdItems['1:5'].bp, rdItems['1:5'].rap], [60, 100]);
  const da = await import('../src/background/deal-alerts.js');
  const rdNow = Date.now();
  const daSet = { dealMinPct: 20, dealMinValue: 50, dealSkipProjected: true };
  check("deals Rolimon's : alerte sous la remise minimum", da.dealHits([{ key: 'k', bp: 70, value: 100, rap: 90, dealValue: 30, dealRap: 22 }],
    daSet, { sig: da.dealSig(daSet), seen: {}, alerted: {} }, rdNow).hits.map(h => h.off), [30]);

  group('Notifications : ventes et jugement');
  const sales = await import('../src/background/sales.js');
  check('ventes : une vente neuve d’un item hors catalogue, mode « toutes »', sales.newSales([{ idHash: 'h', details: { id: 9, name: 'U', type: 'Asset' }, currency: { amount: 5 } }], [], null, 'all').length, 1);
  const ns = await import('../src/common/notif-score.js');
  check('jugement : petit gain', ns.tradeScore({ pctMain: 40, mainGet: 1400, mainGive: 1000, deltaMain: 400, get: { items: [] } }, { smallWin: 1000 }).small, true);
  const rdPop = await import('../src/popup/roli-deals.js');
  const rdList = [{ name: 'A', dealRap: 25, dealValue: 5, at: 1, bp: 10 }, { name: 'B', dealRap: 5, dealValue: 40, at: 2, bp: 20, projected: true }];
  check("deals Rolimon's : filtre de remise et projected cachés", rdPop.shownOf(rdList, { basis: 'rap', min: 10, sort: 'deal', proj: false }).map(x => x.name), ['A']);
  check("deals Rolimon's : base value", rdPop.shownOf(rdList, { basis: 'value', min: 10, sort: 'deal', proj: true }).map(x => x.name), ['B']);

  /* --------------------------- sons et reglages -------------------------- */
  group('Sons');
  const tones = await import('../src/common/tones.js');
  const defaults = await import('../src/common/defaults.js');
  const stateMod = await import('../src/common/state.js');
  check('chaque sonnerie proposee a un motif',
    Object.keys(defaults.SOUNDS).filter(k => k !== 'none' && !tones.TONE_NAMES.includes(k)), []);
  check('chaque famille d\'evenement a un son par defaut',
    Object.keys(defaults.DEFAULTS.sounds).sort(), [...defaults.SOUND_GROUPS].sort());
  check('trade complete / accepte -> famille « accepte »',
    ['completed', 'outbound_accepted'].map(defaults.soundGroupOf), ['accepted', 'accepted']);
  check('refuse, contre, expire -> une seule famille',
    ['outbound_declined', 'outbound_countered', 'outbound_expired'].map(defaults.soundGroupOf),
    ['declined', 'declined', 'declined']);
  check('erreur Roblox -> famille « erreur »', defaults.soundGroupOf('trade_error'), 'error');
  check('objet reevalue -> sa propre famille', defaults.soundGroupOf('revalued'), 'revalued');
  check('type inconnu -> comme un trade recu', defaults.soundGroupOf('zzz'), 'inbound');
  // Migration : l'ancienne sonnerie unique devient celle des trades recus.
  store.settings = { soundName: 'coins' };
  const migrated = await stateMod.getSettings();
  check('migration soundName -> sounds.inbound', [migrated.sounds.inbound, migrated.sounds.accepted], ['coins', 'success']);
  await stateMod.saveSettings({ sounds: { error: 'down' } });
  const patched = await stateMod.getSettings();
  check('un son modifie ne touche pas les autres',
    [patched.sounds.inbound, patched.sounds.error], ['coins', 'down']);
  delete store.settings;

  // Les ids Roblox ne sont pas croissants : un id plus petit que tous les
  // autres peut etre un trade tout neuf. Seul un trade cree bien avant le plus
  // recent connu est ecarte : et compte, pour le diagnostic.
  {
    const T = Date.parse('2026-09-10T10:00:00Z');
    const iso = (min) => new Date(T + min * 60000).toISOString();
    const st2 = { inbound: { seen: [10], newest: T, seededAt: 1 } };
    const realFetch2 = globalThis.fetch;
    globalThis.fetch = async () => ({
      ok: true, status: 200, headers: { get: () => null },
      json: async () => ({ data: [{ id: 3, created: iso(2) }, { id: 10, created: iso(0) }, { id: 1, created: iso(-180) }] })
    });
    let r2 = null;
    try { r2 = await streams.pollStream('inbound', st2); } finally { globalThis.fetch = realFetch2; }
    check('id plus petit mais trade recent : detecte ; ancien trade qui remonte : ecarte mais compte',
      [r2.fresh.map(x => x.id), st2.inbound.belowMark], [[3], 1]);
  }

  /* -------------------------------- langues ----------------------------- */
  group('Langues');
  const i18n = await import('../src/common/i18n.js');

  i18n.setLang('fr');
  check('francais : la phrase source passe telle quelle',
    i18n.t('Vous donnez'), 'Vous donnez');
  check('substitution', i18n.t('Détail des {n} objets', { n: 5 }), 'Détail des 5 objets');

  i18n.setLang('en');
  check('anglais : traduit', i18n.t('Vous donnez'), 'You give');
  check('anglais : substitution', i18n.t('Détail des {n} objets', { n: 5 }), '5 items in detail');
  check('pluriel', [i18n.p(1, '{n} objet', '{n} objets'), i18n.p(3, '{n} objet', '{n} objets')],
    ['1 item', '3 items']);
  // Une phrase absente du dictionnaire retombe sur le francais : degrade,
  // jamais illisible : c'est tout l'interet de ne pas utiliser de cles.
  check('phrase inconnue : repli sur le francais',
    i18n.t('Une phrase jamais traduite'), 'Une phrase jamais traduite');
  check('resolveLang', [i18n.resolveLang('fr'), i18n.resolveLang('en'), i18n.resolveLang('de'), i18n.resolveLang('pt'), i18n.resolveLang('zz')],
    ['fr', 'en', 'de', 'pt', i18n.resolveLang('auto')]);

  // Les autres langues, chargées à la demande (leur contenu : tools/test-i18n.mjs).
  i18n.setLang('pt');
  check('langue pas encore chargée : anglais, pas français', i18n.t('Vous donnez'), 'You give');
  await i18n.loadLang('pt'); await i18n.loadLang('de');
  check('langues chargées : traduites', ['pt', 'de'].map(l => { i18n.setLang(l); return ![ 'You give', 'Vous donnez' ].includes(i18n.t('Vous donnez')); }), [true, true]);
  i18n.setLang('fr');

  /* Couverture : toute phrase passee a t() doit exister en anglais, sinon
     l'interface se retrouve a moitie traduite sans que personne ne le voie. */
  const SOURCES = [
    '../src/popup/popup.js', '../src/options/options.js',
    '../src/background/notifier.js', '../src/background/service-worker.js',
    '../src/common/utils.js', '../src/welcome/welcome.js', '../src/popup/twostep.js',
    '../src/options/autocode.js', '../src/popup/autocode-quick.js', '../src/popup/tsv-window.js'
  ];
  const CALL = /\bt\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;
  const unwrap = (raw) => raw.replace(/\\(['"\\])/g, '$1').replace(/\\n/g, '\n');
  const missingT = new Set();
  let calls = 0;
  for (const src of SOURCES) {
    const code = await fetch(src).then(r => r.text());
    for (const m of code.matchAll(CALL)) {
      const fr = unwrap(m[1] ?? m[2] ?? '');
      if (!fr || !/[A-Za-zÀ-ÿ]/.test(fr)) continue;
      calls++;
      i18n.setLang('en');
      if (i18n.t(fr) === fr && fr !== i18n.t(fr, null)) continue;
      if (i18n.t(fr) === fr) missingT.add(fr);
    }
  }
  i18n.setLang('fr');
  // Quelques mots sont identiques dans les deux langues : ils sont bien dans
  // le dictionnaire, la comparaison ne peut simplement pas les distinguer.
  // Certaines phrases sont identiques dans les deux langues : elles SONT dans
  // le dictionnaire, la comparaison ne peut simplement pas les distinguer.
  const SAME = new Set(['Value', 'RAP', 'Prudent', 'Excellent', 'Projected', 'RARE',
    'projected', 'rare', 'value', 'Notifications', 'Maintenance', 'Test',
    'Volume', 'Ping', '1 minute', '2 minutes', '5 minutes', '15 min',
    'Value {v}', 'RAP {v}', 'Value {a} vs RAP {b}', 'Total value', 'proj',
    'Français', 'English', 'Deutsch', 'Español', 'Português (Brasil)', 'Italiano', 'Bahasa Indonesia', 'bundles', 'Volume', 'Notifications', 'Ping', 'Flex', 'Popup', 'Format', 'Style', 'Interface', 'Neuronal', 'Discord', 'GitHub',
    'Deals', 'Premium', 'Pause', 'Trades', 'My items', 'Trade ads', 'Watchlist', "Rolimon's", 'Trading',
    'Values', 'Values {ago}', 'Value changes', 'Style', 'Upgrade', 'Downgrade', 'vs RAP', 'vs value', 'Best price', 'RoUtility', 'Menu', 'Mass send', 'Liquid Glass', 'Graphite']);
  const reallyMissing = [...missingT].filter(x => !SAME.has(x));
  check(`${calls} appels a t() : tous traduits en anglais`, reallyMissing, []);

  /* Meme controle sur les pages ecrites en dur, que traduit translateDom. */
  const PAGES = ['../src/options/options.html', '../src/popup/popup.html'];
  const IGNORE = /^(RoNote|×|-|↗|✕|⇄|⟳|⏸|▶|⚙|📌|\d[\d\s.,:%+-]*)$/;
  const missingDom = [];
  for (const page of PAGES) {
    const html = await fetch(page).then(r => r.text());
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const key = n.nodeValue.trim();
      if (!key || IGNORE.test(key) || !/[A-Za-zÀ-ÿ]/.test(key)) continue;
      i18n.setLang('en');
      if (i18n.t(key) === key && !SAME.has(key)) missingDom.push(page.split('/').pop() + ' → ' + key);
    }
  }
  i18n.setLang('fr');
  check('textes des pages HTML : tous traduits', missingDom, []);

  /* --------------------- refus / annulation d'un trade ------------------ */
  group("Agir sur un trade");
  check('declineTrade est exporte', typeof apiMod.declineTrade, 'function');
  // Le meme endpoint sert dans les deux sens : Roblox n'expose pas de « cancel ».
  let rejected = null;
  try { await apiMod.declineTrade('abc'); } catch (e) { rejected = e.message; }
  check('identifiant invalide refuse avant tout appel reseau',
    rejected, 'identifiant de trade invalide');

  /* --------------------------- trades suivis ---------------------------- */
  group('Trades suivis');
  {
    // Le cas qui tenait la limite de debit allumee : des trades suivis tombes
    // hors de la page Outbound (100 entrees) mais toujours ouverts. Ils
    // redevenaient « a verifier » a chaque passage, six par six, sans fin.
    const tracked = {};
    for (let i = 1; i <= 19; i++) tracked[String(1000 + i)] = { at: Date.now(), auto: true };
    let calls = 0;
    const open = async () => { calls++; return { status: 'Open' }; };

    await tracker.resolveTracked(tracked, new Set(), open);
    check('premier passage : six details au plus', calls, 6);

    calls = 0;
    await tracker.resolveTracked(tracked, new Set(), open);
    check('passage suivant : les six deja vus ne sont pas redemandes', calls, 6);

    calls = 0;
    await tracker.resolveTracked(tracked, new Set(), open);
    await tracker.resolveTracked(tracked, new Set(), open);
    check('les dix-neuf finissent par passer, puis plus rien', calls, 7);

    calls = 0;
    await tracker.resolveTracked(tracked, new Set(), open);
    check('tant que le delai court, aucun appel', calls, 0);

    // Dix minutes plus tard, le tour reprend.
    const later = Date.now() + tracker.TRACK_RECHECK + 1000;
    calls = 0;
    await tracker.resolveTracked(tracked, new Set(), open, { now: later });
    check('le delai passe, la verification reprend', calls, 6);

    // Un suivi pose tout seul s'abandonne au bout d'une semaine ; une epingle
    // posee a la main garde son mois.
    const vieux = {
      4001: { at: Date.now() - 8 * 864e5, auto: true },
      4002: { at: Date.now() - 8 * 864e5, auto: false },
      4003: { at: Date.now() - 40 * 864e5, auto: false }
    };
    await tracker.resolveTracked(vieux, new Set(), async () => ({ status: 'Open' }));
    check('un suivi automatique de huit jours est abandonne', Object.keys(vieux).sort(), ['4002']);

    // Une issue definitive remonte telle quelle : c'est l'appelant qui retire
    // le suivi et notifie.
    const one = { 2001: { at: Date.now(), auto: true } };
    const res = await tracker.resolveTracked(one, new Set(), async () => ({ status: 'Declined' }));
    check('une issue definitive est rendue', res.map(r => r.status), ['Declined']);
    // Un trade encore dans la liste Outbound n'est jamais interroge.
    let asked = 0;
    await tracker.resolveTracked({ 3001: { at: Date.now() } }, new Set([3001]),
      async () => { asked++; return { status: 'Open' }; });
    check('un trade encore dans la liste ne coute aucun appel', asked, 0);
  }

  /* ------------------------ garde-fou de debit -------------------------- */
  group('Garde-fou de debit');
  // Roblox compte par IP : ce qui sort passe par une porte, une par hote. Un
  // 429 la ferme pour tout le monde, sinon chaque appel suivant va le chercher.
  {
    const realFetch = globalThis.fetch;
    let running = 0, peak = 0;
    globalThis.fetch = async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise(r => setTimeout(r, 15));
      running--;
      return new Response(JSON.stringify({ success: true, name: 'x' }), { status: 200 });
    };
    try {
      await Promise.all(Array.from({ length: 10 }, (_, i) => apiMod.getPlayerInfo(1000 + i)));
      check("Rolimon's : jamais plus de 2 appels en meme temps", peak, 2);

      globalThis.fetch = async () => new Response('{}', { status: 429, headers: { 'retry-after': '30' } });
      let first = null;
      try { await apiMod.getPlayerInfo(2001); } catch (e) { first = e; }
      check('429 : le service refusant est nomme', first?.source, "Rolimon's");
      check('429 : le delai demande est conserve', first?.retryAfter, 30);
      check("429 : la porte de Rolimon's est fermee", apiMod.rateHolds()['rolimons.com'] > 25000, true);
      // Le plafond de cadence apprend du refus : divise par deux, jamais sous
      // son plancher. C'est ce qui evite d'y retourner au meme rythme.
      check('429 : le plafond de cadence est divise par deux', apiMod.rateLimits()['rolimons.com'], 6);
      check("429 : celle de Roblox reste ouverte", apiMod.rateHolds()['roblox.com'] || 0, 0);

      let calls = 0;
      globalThis.fetch = async () => { calls++; return new Response('{}', { status: 200 }); };
      let second = null;
      try { await apiMod.getPlayerInfo(2002); } catch (e) { second = e; }
      check('pendant la pause : refus immediat', second?.status, 429);
      check('pendant la pause : aucun appel reseau de plus', calls, 0);
    } finally {
      globalThis.fetch = realFetch;
      apiMod.clearRateHolds();
    }
    check('les portes se rouvrent', apiMod.rateHolds()['rolimons.com'], 0);
    check('le plafond de cadence repart de son maximum', apiMod.rateLimits()['rolimons.com'], 12);
  }

  /* --------------------- demarrage du service worker -------------------- */
  group('Service worker');
  // L'importer le fait vraiment demarrer : c'est le seul moyen de verifier
  // que le graphe de modules complet s'evalue sans exception. Le reseau est
  // coupe pendant l'import pour ne rien appeler chez Roblox.
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('reseau coupe pendant le test'); };
  try {
    await import('../src/background/service-worker.js');
    pass++; line('ok', '✓ le service worker demarre sans exception');
  } catch (e) {
    fail++; line('ko', '✗ le service worker refuse de demarrer : ' + (e?.message || e));
  } finally {
    globalThis.fetch = realFetch;
  }

  /* -------------------- lecture de la page des trades -------------------- */
  group('Lecture de la page des trades');
  // `content/tradedom.js` n'est PAS un module : sur roblox.com, la politique
  // de securite interdit a un script de contenu de charger quoi que ce soit
  // (voir l'entete du fichier). On le charge donc comme le navigateur le fait,
  // en script classique, puis on lit le point de rendez-vous qu'il installe.
  await new Promise((ok, ko) => {
    const el = document.createElement('script');
    el.src = '../src/content/tradedom.js';
    el.onload = ok;
    el.onerror = () => ko(new Error('content/tradedom.js introuvable'));
    document.head.appendChild(el);
  });
  const dom = globalThis.RoNoteDom;

  // Un vrai DOM, hors ecran : c'est le seul moyen de verifier un lecteur de
  // page. Il n'imite pas les classes de Roblox : justement parce que le
  // lecteur ne doit s'appuyer sur aucune.
  const stage = document.createElement('div');
  stage.style.cssText = 'position:absolute;left:-9999px;top:0;width:800px';
  document.body.appendChild(stage);

  const objet = (id) => `<div class="c"><a href="/catalog/${id}/objet">objet ${id}</a></div>`;
  const colonne = (uid, ids, robux = '') => `<div class="offer">
      <a href="/users/${uid}/profile">@joueur${uid}</a>
      <div class="items">${ids.map(objet).join('')}</div>
      ${robux ? `<div class="robux-amount">${robux}</div>` : ''}
    </div>`;

  stage.innerHTML = `<div class="trade">${colonne(7, [11, 12], '1 500')}${colonne(9, [21])}</div>`;
  let page = dom.readTradePage();
  check('deux colonnes lues', [page.ok, page.sides.length], [true, 2]);
  check('les objets de chaque colonne',
    page.sides.map(s => s.items.map(i => i.assetId)), [[11, 12], [21]]);
  check('le proprietaire de chaque colonne', page.sides.map(s => s.userIds), [[7], [9]]);
  check('les Robux affiches sont releves tels quels', page.sides[0].robuxText, '1 500');

  // Le piege : un inventaire ouvert a cote du trade. Prendre le trade entier
  // pour une colonne et l'inventaire pour l'autre donnerait un « gain »
  // calcule sur des objets qui ne sont pas dans l'echange.
  const inventaire = document.createElement('div');
  inventaire.innerHTML = [31, 32, 33].map(objet).join('');
  stage.appendChild(inventaire);
  check('inventaire ouvert : on renonce au lieu de melanger',
    dom.readTradePage().ok, false);
  inventaire.remove();
  check('inventaire referme : la lecture repart', dom.readTradePage().ok, true);

  // Mise en page degradee : aucun profil cite. La structure seule doit encore
  // separer les deux colonnes, sinon le panneau disparait pour rien.
  stage.innerHTML = `<div class="trade">
    <div class="offer"><div class="items">${[11, 12].map(objet).join('')}</div></div>
    <div class="offer"><div class="items">${objet(21)}</div></div></div>`;
  check('sans profil cite, la structure suffit',
    dom.readTradePage().sides.map(s => s.items.length), [2, 1]);

  // Ce que RoNote ecrit sous un objet ne doit jamais devenir son nom.
  stage.innerHTML = `<div class="trade">${colonne(7, [11])}${colonne(9, [21])}</div>`;
  const avant = dom.readTradePage();
  const ajout = document.createElement('div');
  ajout.dataset.rn = '1';
  ajout.textContent = '400 000 RAP 372k';
  avant.sides[0].items[0].link.appendChild(ajout);
  const apres = dom.readTradePage();
  check('le nom lu ignore ce que RoNote a ajoute',
    apres.sides[0].items[0].name, avant.sides[0].items[0].name);
  check('la signature ne bouge pas non plus',
    dom.signatureOf(apres), dom.signatureOf(avant));

  group('Bandeaux : page sans profils, montants du site');
  stage.innerHTML = await (await fetch('./fixtures/trade-page.html')).text();
  const live = dom.readTradePage();
  check('les titres identifient les offres sans profils', live.sides.map(s => s.role), ['give', 'get']);
  check('liens image et nom : un seul exemplaire par carte', live.sides.map(s => s.items.length), [3, 3]);
  check('RAP des six cartes lu sur la page', live.sides.map(s => s.items.map(i => i.rap)), [[1423,3930,1758],[466,7942,560]]);
  check('totaux de la capture lus sur le site', live.sides.map(s => s.rapTotal), [7111,9591]);
  check('436 Robux deja nets, pas le RAP du premier objet', [live.sides[1].robux, live.sides[1].robuxNet], [436,true]);
  const instant = dom.visibleAnalysis(live);
  check('RAP immediat sans service worker : +2480', instant.get.rap - instant.give.rap, 2480);
  const pageTools = await import('../src/common/page-trade.js');
  const flat = dom.plain(live);
  const pd = pageTools.pageDetail(flat, null);
  check('analyse possible sans liens de profil ni compte en cache', !!pd, true);
  const catalog = {ready:true, assets: Object.fromEntries([101,102,103,201,202,203].map((id,i) =>
    [id, ['test','',100,[1500,4000,1800,500,8000,600][i],0,0,0,0]]))};
  const calculated = pageTools.analyzePage(flat, pd, catalog);
  check('RAP du site prioritaire sur un RAP catalogue different', calculated.deltaRap, 2480);
  check('Value enrichie par catalogue + Robux nets une seule fois', calculated.deltaValue, 2236);
  check('RAP reste disponible si Rolimons est indisponible', pageTools.analyzePage(flat,pd,null).rapAvailable, true);
  const beforeAmount = dom.signatureOf(live);
  stage.querySelector('#get-total').textContent = '10,000';
  check('changer seulement un montant invalide la signature', dom.signatureOf(dom.readTradePage()) !== beforeAmount, true);
  stage.querySelector('#give-offer h3').textContent = 'Items you would have given';
  stage.querySelector('#get-offer h3').textContent = 'Items you would have received';
  const inactive = dom.readTradePage();
  check('Closed / Inactive : les titres conditionnels identifient les offres', inactive.sides.map(s=>s.role), ['give','get']);
  check('Closed / Inactive : evaluation sans profils', !!pageTools.pageDetail(dom.plain(inactive),null), true);
  check('Value par carte conserve l’ordre des IDs du DOM', calculated.pageItems.map(s=>s.map(i=>[i.assetId,i.value])),
    [[[101,1500],[102,4000],[103,1800]],[[201,500],[202,8000],[203,600]]]);
  const unvalued = pageTools.analyzePage(flat,pd,{ready:true,assets:{}});
  check('pas de RAP presente comme Value sous un objet non cote', unvalued.pageItems.flat().every(i=>i.value===null), true);
  const blind = JSON.parse(JSON.stringify(flat));
  blind.sides[1].items[0].rap = null;                  // RAP illisible sur la page
  const blindCat = { ...catalog, assets: { ...catalog.assets } };
  delete blindCat.assets[201];                          // absent de Rolimon's (UGC)
  const blindDetail = pageTools.pageDetail(blind, null);
  const noRap = pageTools.analyzePage(blind, blindDetail, blindCat);
  check('objet sans cote ni RAP lisible : Value absente, et on dit lequel',
    [noRap.valueAvailable, noRap.valueMissing, noRap.missingNames.length], [false, 'items', 1]);
  const rescued = pageTools.analyzePage(blind, blindDetail, blindCat, null, { extra: { 201: 466 } });
  check('le RAP economy de Roblox comble le trou : Value affichee', [rescued.valueAvailable, rescued.deltaValue], [true, 2236 - 500 + 466]);
  // Un trade deja releve par les listes : reconnu a ses objets, sans titres.
  const known = { id: 77, offers: [
    { user: { id: 1234567890 }, robux: 0, userAssets: [101, 102, 103].map(assetId => ({ assetId, recentAveragePrice: 1000 })) },
    { user: { id: 42 }, robux: 0, userAssets: [201, 202, 203].map(assetId => ({ assetId, recentAveragePrice: 2000 })) }
  ] };
  const untitled = JSON.parse(JSON.stringify(blind));
  for (const side of untitled.sides) side.role = '';
  check('sans titres ni profils, pas de sens : aucune analyse', pageTools.pageDetail(untitled, 1234567890), null);
  const reversed = { ...known, offers: [...known.offers].reverse() };
  const recognized = pageTools.capturedForPage(untitled, reversed, 1234567890);
  check('trade connu reconnu a ses objets, dans le bon sens', recognized?.sides.map(s => s.role), ['give', 'get']);
  const viaKnown = pageTools.analyzePage(recognized, pageTools.pageDetail(recognized, 1234567890), blindCat, reversed);
  check('son RAP comble l objet illisible et absent de Rolimons', viaKnown.valueAvailable, true);
  const projCat = { ready: true, assets: { ...catalog.assets, 202: [...catalog.assets[202]] } };
  projCat.assets[202][6] = 1;                          // PROJ
  const proj = pageTools.analyzePage(flat, pd, projCat);
  check('objet projected signale sous sa carte, et lui seul',
    proj.pageItems.flat().filter(i => i.projected).map(i => i.assetId), [202]);
  check('sans table Rolimons, aucun projected invente',
    pageTools.analyzePage(flat, pd, null).pageItems.flat().every(i => i.projected === null), true);
  group('Page de creation d\'un trade');
  const liveMarkup = stage.innerHTML;
  stage.innerHTML = await (await fetch('./fixtures/trade-new-page.html')).text();
  const draft = dom.readTradePage();
  check('les paniers, pas les inventaires', [draft.ok, draft.composer, draft.sides.map(s => s.role)], [true, true, ['give', 'get']]);
  check('un objet par panier, lu dans le panier', draft.sides.map(s => s.items.map(i => i.assetId)), [[101], [201]]);
  check('totaux des paniers', draft.sides.map(s => s.rapTotal), [3814, 3003]);
  const draftPd = pageTools.pageDetail(dom.plain(draft), null);
  check('analyse du trade en preparation', pageTools.analyzePage(dom.plain(draft), draftPd, null).deltaRap, 3003 - 3814);
  stage.querySelector('#request-basket .slots').innerHTML = '';
  stage.querySelector('#request-total').textContent = '0';
  check('panier encore vide : RAP quand meme calculable',
    !!pageTools.pageDetail(dom.plain(dom.readTradePage()), null), true);
  // Paniers en lignes (nom + montant), sans lien vers le catalogue.
  stage.innerHTML = await (await fetch('./fixtures/trade-new-rows.html')).text();
  const rows = dom.readTradePage();
  check('lignes sans lien : objets lus par leur nom',
    rows.sides.map(s => s.items.map(i => [i.name, i.rap])),
    [[['Signature Kicks', 657]], [['Snow Leopard Fedora', 1485], ['Snow Leopard Fedora', 1485]]]);
  check('champ Robux vide : 0, totaux lus', [rows.sides.map(s => s.robux), rows.sides.map(s => s.rapTotal)], [[0, 0], [657, 2970]]);
  const nameCat = { ready: true, ts: 1, assets: {
    111: ['Signature Kicks', '', 657, 800, 0, 0, 0, 0],
    222: ['Snow Leopard Fedora', '', 1485, 1600, 0, 0, 1, 0],
    333: ['Perfectly Legitimate Business Hat', '', 3814, 4000, 0, 0, 0, 0]
  } };
  const named = pageTools.resolveNames(dom.plain(rows), nameCat);
  check('noms rapproches de la table Rolimons', named.sides.map(s => s.items.map(i => i.assetId)), [[111], [222, 222]]);
  const namedA = pageTools.analyzePage(named, pageTools.pageDetail(named, null), nameCat);
  check('Value du trade en preparation, doublon compte deux fois', [namedA.valueAvailable, namedA.deltaValue], [true, 3200 - 800]);
  check('projected reconnu sur un objet lu par son nom', namedA.pageItems[1].map(i => [i.name, i.projected]),
    [['Snow Leopard Fedora', true], ['Snow Leopard Fedora', true]]);
  const cutName = pageTools.resolveNames({ composer: true, sides: [{ items: [{ name: 'Perfectly Legitimate…' }] }] }, nameCat);
  check('nom tronque : reconnu s il est seul a commencer ainsi', cutName.sides[0].items[0].assetId, 333);
  const stranger = JSON.parse(JSON.stringify(dom.plain(rows)));
  stranger.sides[0].items[0].name = 'Objet Inconnu';
  stranger.sides[0].items[0].names = ['Objet Inconnu'];
  const strangerR = pageTools.resolveNames(stranger, nameCat);
  const strangerA = pageTools.analyzePage(strangerR, pageTools.pageDetail(strangerR, null), nameCat);
  check('objet absent de Rolimons (UGC) : compte a son RAP, sans Value affichee sous lui',
    [strangerA.valueAvailable, strangerA.deltaValue, strangerA.pageItems[0][0].value], [true, 3200 - 657, null]);
  // Au plus proche des captures : grille, cartes a hauteur fixe, deux images, aucun lien.
  stage.innerHTML = await (await fetch('./fixtures/trade-new-real.html')).text();
  const real = dom.readTradePage();
  check('page reelle : les deux paniers', [real.ok, real.composer, real.sides.map(s => s.items.map(i => i.name))],
    [true, true, [['Signature Kicks'], ['Snow Leopard Fedora']]]);
  check('page reelle : les deux lignes Total Value sont reperees', real.sides.map(s => !!s.totalLabel), [true, true]);
  check('page reelle : inventaires reperes', !!real.inventories, true);
  check('page reelle : joueur et titre identifies pour le raccourci Rolimons',
    [real.partnerId, !!real.tradeHeading], [123456789, true]);
  const realInv = dom.inventoryItems(real.sides.map(s => s.root));
  check('inventaires : une carte par objet, malgre deux images par carte',
    realInv.map(i => i.name), ['Signature Kicks', 'Camoface', 'Snow Leopard Fedora', 'Snow Leopard Fedora', 'Goldrow', 'White Ninja Headband of t…']);
  check('inventaires : « Holding » jamais pris pour un nom, RAP et son element lus',
    realInv.map(i => [i.rap, !!i.priceEl && i.priceEl.textContent]), [[657, '657'], [7563, '7563'], [1496, '1496'], [1496, '1496'], [293, '293'], [1742, '1742']]);

  // Les ajouts de RoPro et de RoValk, tels que relevés dans la page (26 déc.) : la lecture ne doit pas bouger d'un chiffre.
  group('Avec RoPro et RoValk sur la même page');
  const others = globalThis.RoNoteOthers;
  let poses = 0;
  const envahir = () => {
    poses = 0;
    for (const card of stage.querySelectorAll('.item-card-container,.item-card,.card,.tile')) {
      const price = card.querySelector('.item-card-price,[class*="robux" i]') || [...card.querySelectorAll('*')].find(e => /^[\d,]+$/.test(e.textContent.trim()))?.parentElement;
      if (!price) continue;
      poses++;
      price.insertAdjacentHTML('beforeend', '<br><span class="icon icon-rolimons"></span><span class="valueSpan text-robux">410</span>');
      card.insertAdjacentHTML('beforeend', '<div class="flagBox"><div class="projected-flag"><img alt="Projected"></div></div>'
        + '<div class="item-card-price" data-ropro-card-line="value"><span class="ropro-rolimons-icon"></span><span class="text-robux">410</span></div>'
        + '<span class="limited-icon-container" data-ropro-card-line="demand"><div class="demand-tooltip-text">4.0</div><span>#</span></span>');
      card.querySelector('a[href*="/catalog/"]')?.insertAdjacentHTML('afterbegin', '<span data-ropro-card-line="demand">4.0 #</span>');
    }
    for (const total of stage.querySelectorAll('.robux-line-amount,#get-total,#give-total'))
      total.insertAdjacentHTML('beforeend', '<br><span class="icon-rolimons"></span><span class="valueSpan text-robux-lg">410</span>');
    stage.insertAdjacentHTML('beforeend', '<div class="tradeinfocard"><a href="/catalog/999/x">Fiche RoPro</a></div>');
  };
  const lue = () => { const p = dom.readTradePage(); return p.ok ? [dom.plain(p), dom.signatureOf(p)] : p; };
  stage.innerHTML = liveMarkup;
  const seule = lue();
  envahir();
  check('trade ouvert : mêmes objets, RAP et totaux', [lue(), poses > 0], [seule, true]);
  stage.innerHTML = await (await fetch('./fixtures/trade-detail.html')).text();
  const modele = stage.querySelector('#card').textContent;
  const poser = (sel, list) => { stage.querySelector(sel).innerHTML = list.map(([i, n, r]) => modele.replaceAll('{id}', i).replace('{name}', n).replace('{rap}', r)).join(''); };
  poser('#give-items', [[101, 'Alpha Hood', '850'], [102, 'Beta Crown', '580']]);
  poser('#get-items', [[201, 'Gamma Visor', '930']]);
  const petits = lue();
  check('RAP sous 1 000 lus', petits[0].sides.map(s => s.items.map(i => i.rap)), [[850, 580], [930]]);
  envahir();
  check('930 suivi de leur 410 reste 930, jamais 930 410', [lue(), poses], [petits, 3]);
  check('la carte de Roblox n\'est pas prise pour un ajout', others.alien(stage.querySelector('.item-card-name')), false);
  stage.innerHTML = await (await fetch('./fixtures/trade-new-real.html')).text();
  const editeur = lue(), inventaire2 = dom.inventoryItems(dom.readTradePage().sides.map(s => s.root)).map(i => [i.name, i.rap]);
  for (const el of [...stage.querySelectorAll('*')].filter(e => !e.childElementCount && /^\d{3,}$/.test(e.textContent.trim())))
    el.insertAdjacentHTML('afterend', '<span class="ropro-rolimons-icon"></span><span class="text-robux">410</span><span class="valueSpan text-robux">410</span>');
  check('éditeur de trade : mêmes paniers', lue(), editeur);
  check('éditeur de trade : mêmes inventaires', dom.inventoryItems(dom.readTradePage().sides.map(s => s.root)).map(i => [i.name, i.rap]), inventaire2);
  stage.innerHTML = liveMarkup;

  const hidden = document.createElement('div');
  hidden.style.display = 'none'; hidden.innerHTML = stage.innerHTML; stage.prepend(hidden);
  check('un autre onglet masque ne fausse pas le decoupage des offres',dom.readTradePage().sides.map(s=>s.items.length),[3,3]);
  stage.remove();

  /* ------------------------------- format ------------------------------- */
  group('Formats');
  // Les nombres s'ecrivent comme Roblox, dans les deux langues : virgule pour
  // les milliers, point pour la decimale, jamais d'espace. Et un pourcentage
  // au-dela de 100 perd sa decimale.
  for (const lang of ['fr', 'en']) {
    i18n.setLang(lang);
    check(`nombres compacts (${lang})`, [utils.fmtNum(1500), utils.fmtNum(2400000), utils.fmtNum(24000)], ['1.5k', '2.4M', '24k']);
    check(`nombres complets (${lang})`, [utils.fmtFull(1836950), utils.fmtSigned(-23330000, true)], ['1,836,950', '\u221223,330,000']);
    check(`pourcentages (${lang})`, [utils.fmtPct(12.96), utils.fmtPct(-93.4), utils.fmtPct(3482.14), utils.fmtPct(0)],
      ['+13%', '\u221293.4%', '+3,482%', '0%']);
  }
  i18n.setLang('fr');
  check('ecart signe', utils.fmtSigned(-1500), '−1.5k');
  check('heures silencieuses a cheval sur minuit',
    utils.inQuietHours({ enabled: true, start: '23:00', end: '08:00' }, new Date(2026, 0, 1, 2, 0)), true);

  // Le popup charge ses trades trois par trois : jamais plus, et aucun oublie.
  {
    let running = 0, peak = 0;
    const done = [];
    await utils.eachLimit([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise(r => setTimeout(r, 5));
      done.push(n);
      running--;
    });
    check('chargement en parallele : jamais plus de 3 a la fois', peak, 3);
    check('chargement en parallele : chaque trade traite une fois', done.sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7]);
  }

  // --- Bilan du mois : un trade vu deux fois ne compte qu'une fois, et un
  //     écart de moins de 1 % est un trade égal.
  {
    const recap = await import('../src/popup/recap.js');
    const at = (d) => new Date(2026, 8, d, 12).getTime();   // septembre 2026
    const history = [
      { at: at(2), kind: 'completed', tradeId: 1, give: 1000, get: 1500, pct: 50 },
      { at: at(2), kind: 'outbound_accepted', tradeId: 1, give: 1000, get: 1500, pct: 50 },
      { at: at(5), kind: 'completed', tradeId: 2, give: 2000, get: 1600, pct: -20 },
      { at: at(9), kind: 'outbound_accepted', tradeId: 3, give: 1000, get: 1005, pct: 0.5 },
      { at: at(9), kind: 'inbound', tradeId: 4 },
      { at: at(10), kind: 'revalued' },
      { at: new Date(2026, 7, 30).getTime(), kind: 'completed', tradeId: 5, give: 1, get: 999, pct: 99800 }
    ];
    const wallet = [{ at: new Date(2026, 7, 31).getTime(), v: 100000 }, { at: at(20), v: 110000 }];
    const s = recap.recapStats(history, wallet, 2026, 8);
    check('bilan : trades du mois, sans doublon', [s.trades, s.wins, s.losses, s.evens], [3, 1, 1, 1]);
    check('bilan : value gagnée et meilleur trade', [s.net, s.best?.net, s.winRate], [105, 500, 33]);
    check('bilan : offres, réévaluations, value du compte', [s.received, s.revals, s.walletStart, s.walletEnd], [1, 1, 100000, 110000]);
    const months = recap.recapMonths(history, wallet);
    check('bilan : mois proposés, du plus récent au plus ancien', months[months.length - 1], [2026, 7]);
  }

  // --- Thèmes : chaque thème se reconnaît, et un fichier importé ne règle
  //     que l'apparence.
  {
    const themes = await import('../src/options/themes.js');
    check('thèmes : chacun a son interface et rien que des réglages connus', themes.THEMES.map(th => [th.ui, Object.keys(th.settings).every(k => themes.THEME_KEYS.includes(k))]), [['glass', true], ['void', true], ['neko', true], ['neuronal', true], ['classic', true], ['y2017', true], ['retro', true]]);
    const scenes = await import('../src/options/scenes.js'), box = document.body.appendChild(document.createElement('div'));
    box.innerHTML = '<button class="live" style="width:200px;height:100px"></button>'; scenes.playScenes(box);
    const tile = box.firstChild, r = tile.getBoundingClientRect();
    tile.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + 50, clientY: r.top + 20 }));
    check('thèmes : la lumière d’une tuile vivante suit la souris', [tile.style.getPropertyValue('--px'), tile.style.getPropertyValue('--py')], ['50px', '20px']);
    box.remove();
    const file = themes.themeFromFile({ kind: 'ronote-theme', name: 'Test', settings: { bannerGain: '#00ff00', enabled: false, bannerSize: 3 },
      pageBgImage: 'javascript:alert(1)' });
    check('thèmes : import limité à l\'apparence, image refusée', [file.settings, file.pageBgImage], [{ bannerGain: '#00ff00' }, '']);
    const { FONDS, FOND_KEYS, shelve } = await import('../src/options/fond.js'), pics = Array.from({ length: 9 }, (_, i) => `data:image/png;base64,${i}`);
    check('arrière-plan : la bibliothèque sans double, huit au plus, la dernière devant', [shelve(pics.slice(0, 8), pics[8]).length, shelve(pics.slice(0, 3), pics[2]), shelve(['javascript:1'], pics[0])], [8, [pics[2], pics[0], pics[1]], [pics[0]]]);
    check('arrière-plan : changer de thème n’y touche pas, un thème exporté l’emporte', [themes.THEMES.some(th => Object.keys(th.settings).some(k => k.startsWith('pageBg'))), FOND_KEYS.every(k => themes.THEME_KEYS.includes(k)), FONDS.length], [false, true, 8]);
    check('thèmes : un autre fichier est refusé', themes.themeFromFile({ settings: {} }), null);
    await import('../src/common/glass-core.js');
    await import('../src/common/glass.js');
    check('verre : distance et direction du bord (côté, coin arrondi, dehors)', [globalThis.rnGlass.edge(3, 50, 200, 100, 20), globalThis.rnGlass.edge(20, 0, 200, 100, 20), globalThis.rnGlass.edge(1, 1, 200, 100, 20)[0] < 0],
      [[3, -1, 0], [0, 0, -1], true]);
    const s = { x: 0, v: 0 }; let top = 0, n = 0;
    while (globalThis.rnGlass.spring(s, 1, 17, .42, .016) && n++ < 500) top = Math.max(top, s.x);
    check('verre : le ressort dépasse sa cible, puis s’y pose pour de bon', [top > 1.1 && top < 1.4, s.x, s.v, n < 90], [true, 1, 0, true]);
    const off = new OfflineAudioContext(1, 9600, 48000); let loud = 0, end = 0;
    globalThis.rnGlass.bubble(off, globalThis.rnGlass.outlet(off), 'down', .5);
    (await off.startRendering()).getChannelData(0).forEach((v, i) => { loud = Math.max(loud, Math.abs(v)); if (Math.abs(v) > .001) end = i / 48; });
    check('verre : le bruit de l’appui reste à peine audible et très court', [loud > .005 && loud < .05, end < 90], [true, true]);
    const far = new OfflineAudioContext(1, 57600, 48000); let peak = 0, tail = 0;
    globalThis.rnGlass.bubble(far, globalThis.rnGlass.outlet(far, true), 'down', .5, true);
    (await far.startRendering()).getChannelData(0).forEach((v, i) => { peak = Math.max(peak, Math.abs(v)); if (i > 14400) tail = Math.max(tail, Math.abs(v)); });
    check('void : le bruit reste aussi bas, et laisse un écho plus faible encore', [peak > .005 && peak < .05, tail > 0 && tail < peak / 4], [true, true]);
    const lens = globalThis.rnGlass.lenses(), pair = [0, 1].map(() => { const e = document.body.appendChild(document.createElement('i')); e.style.cssText = 'display:block;width:90px;height:40px;border-radius:12px'; lens.add(e); return e; });
    check('verre : deux vitres de même taille partagent la même lentille, tout part à l’arrêt', [new Set(pair.map(e => e.style.getPropertyValue('--gl-lens'))).size, (lens.stop(), pair.map(e => e.style.getPropertyValue('--gl-lens')).join(''))], [1, '']);
    pair.forEach(e => e.remove());
    // src/common/skin.js : script classique, dans sa propre page.
    const f = document.createElement('iframe');
    document.body.append(f);
    const d = f.contentDocument, was = localStorage.rnSkin, wait = (ok) => new Promise(r => { let n = 0; const id = setInterval(() => { if (ok() || ++n > 40) { clearInterval(id); r(!!ok()); } }, 50); });
    const seen = () => [d.documentElement.dataset.matter ?? null, d.documentElement.dataset.skin ?? null, [...d.querySelectorAll('link')].filter(l => !l.disabled).map(l => l.href.split('/').pop()).join()];
    d.body.innerHTML = '<div id="rail"><button class="tab active" style="width:40px;height:30px"></button></div><div id="list"></div>';
    const sk = d.createElement('script'); sk.src = new URL('../src/common/skin.js', import.meta.url).href; sk.dataset.page = 'popup';
    await new Promise(r => { sk.onload = r; d.head.append(sk); });
    const wear = f.contentWindow.rnSkin, looks = [];
    for (const ui of ['glass', 'void', 'retro', 'y2017', 'neko', 'classic', 'nimporte']) { wear(ui, 'nimporte'); looks.push(seen()); }
    check('thèmes : chacun a sa matière et ses feuilles, un inconnu donne Neuronal', looks, [[null, 'glass', 'glass.css'], ['void', 'glass', 'glass.css,void.css'], ['retro', null, 'clair.css,retro.css'], ['y2017', null, 'clair.css,y2017.css'], ['neko', null, 'clair.css,neko.css'], ['classic', null, 'classic.css'], ['neuronal', null, 'synapse.css']]);
    // Cinq choix d'affilée : seul le moteur du dernier tourne.
    const net = await wait(() => d.querySelector('.syn')), left = !!d.querySelector('.gl-drop');
    wear('retro'); const drop = await wait(() => d.querySelector('.gl-drop')); wear('classic'); const plain = await wait(() => !d.querySelector('.gl-drop'));
    check('thèmes : un moteur à la fois', [net, left, drop, plain, !!d.querySelector('.syn')], [true, false, true, true, false]);
    const neko = await import('../src/common/neko.js'); neko.start();
    document.dispatchEvent(new PointerEvent('pointerdown', { clientX: 20, clientY: 20 }));
    const paws = document.querySelectorAll('.nk-paw:not(.nk-heart)').length; neko.stop();
    check('neko : une patte par clic, plus rien à l’arrêt', [paws, document.querySelectorAll('.nk-paw').length], [matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1, 0]);
    const { grow, look } = await import('../src/common/synapse.js'), tree = grow(300), flat = look(tree, .3, .18);
    check('neuronal : un seul arbre, huit branches, tout dans la boule', [tree.length, tree[0].kids.length, tree.every((n, i) => !i || n.up < i && tree[n.up].kids.includes(i)), tree.every(n => Math.hypot(n.x, n.y, n.z) <= 1.0001), flat.every(p => p.every(Number.isFinite))], [300, 8, true, true, true]);
    f.remove(); if (was === undefined) delete localStorage.rnSkin; else localStorage.rnSkin = was;
    await import('../src/popup/coinflip.js');
    await import('../src/popup/profiles.js');
    await import('../src/popup/deals.js');
    await import('../src/popup/myitems.js'); await import('../src/popup/sellmany.js');
    await import('../src/popup/tradeads.js');
    await import('../src/popup/nwcard.js');
    await import('../src/popup/itemfilter.js');
    {
      // Le panneau des filtres survit au redessin : même élément, état recopié sur place ; forme changée = remplacé, mais resté ouvert.
      const fp = await import('../src/popup/filterpanel.js');
      const view = (on, extra = '') => `<div class="pf-head"><div class="pf-bar">${fp.filterToggle(on ? 1 : 0)}</div>` +
        fp.filterPanel('t', '3', on ? 1 : 0, 'data-x-reset', `<button aria-checked="${on}">a</button>${extra}`) + '</div><div class="pf-list"></div>';
      const box = document.createElement('div');
      document.body.append(box);
      box.innerHTML = view(false);
      box.querySelector('.fp-tog').click();
      const first = box.querySelector('.fp'), chip = first.querySelector('[aria-checked]');
      fp.swap(box, view(true));
      const kept = box.querySelector('.fp') === first && chip.isConnected;
      fp.swap(box, view(true, '<i></i>'));
      check('filtres : la feuille ouverte survit au redessin', [first.classList.contains('open'), kept, chip.getAttribute('aria-checked'), first.querySelector('.fp-reset').disabled,
        box.querySelector('.fp') !== first, box.querySelector('.fp').classList.contains('open'), box.querySelector('.fp-tog').getAttribute('aria-expanded')],
        [true, true, 'true', false, true, true, 'true']);
      box.remove();
    }
    await import('../src/popup/lock.js');
    await import('../src/options/premium.js');
    await import('../src/popup/overlay.js');
    await import('../src/flex/cards.js');
    const av = await import('../src/flex/avatar.js'), a3 = await import('../src/flex/avatar3d.js');
    const sq = document.createElement('canvas'); Object.assign(sq, { width: 108, height: 108 });
    check('studio avatar : miniature carrée, rien de prêt sans planter', [av.size(), typeof a3.cameraFor, av.draw(sq, 0).glass.length], [{ W: 1080, H: 1080 }, 'function', 0]);
    // Mon année : chaque scène dessinée, une année vide comprise.
    await import('../src/background/wrapped.js');
    const yStats = await import('../src/wrapped/stats.js'), yScenes = await import('../src/wrapped/scenes.js');
    const yTrades = Array.from({ length: 12 }, (_, i) => ({ id: i, at: new Date(2026, 2, 1 + (i >> 1)).getTime(), partner: { id: 5, name: 'Un' }, d: { give: { rx: 0, it: [[i % 2 ? 1 : 3 + (i >> 2), 0, 'A', 100]] }, get: { rx: 10, it: [[2, 0, 'B', 900, i + 69, 0]] } } }));
    await import('../src/wrapped/music.js'); await import('../src/wrapped/styles.js'); await import('../src/wrapped/badges.js'); const yMelt = (await import('../src/wrapped/noel.js')).melt(120, 30, 4);
    const yData = (trades, portfolio, tx) => ({ ...yStats.yearStats({ trades, portfolio, year: 2026 }), robux: yStats.robuxYear(tx, null), net: tx ? { rank: 412, players: 9000, reach: 5, network: 9, since: 1774733446 } : null, roli: tx ? yStats.roliYear({ ads: 40, rank: 3, badges: ['value_1m', 'own_5_noob', 'badge_inconnu', 'own_lucky_cat_uaid'].map(id => ({ id, title: id, img: '', at: new Date(2026, 3, 1).getTime() })) }, 2026) : null, show: true, me: { name: '<b>moi', created: 0, img: '' },
      myAds: tx ? [{ offer: [{ name: '<i>A', worth: 900, img: '' }], items: [{ name: 'B', worth: 0, img: '' }], tags: ['adds'], robux: 50 }, { offer: [{ name: 'B', worth: 0, img: '' }], items: [], tags: ['any'], robux: 0 }] : [] });
    const yOne = yData(yTrades, [{ at: new Date(2026, 1, 1).getTime(), v: 10 }, { at: new Date(2026, 3, 1).getTime(), v: 90 }], { purchasesTotal: -40 }), yList = yScenes.playlist(yOne), yBox = document.createElement('div');
    const yBad = yList.filter((x) => { yBox.innerHTML = yScenes.sceneHtml(x.id, yOne); return !yBox.textContent.trim() || /undefined|NaN|\[object/.test(yBox.innerHTML) || yBox.querySelector('b b') || !yScenes.sayScene(x.id, yOne); });
    check('mon année : chaque scène se dessine, deux sur une année vide, jamais deux fonds pareils de suite',
      [yBad.map(x => x.id), yList.length, yScenes.playlist(yData([], [])).map(x => x.id), yList.some((x, i) => i && x.room === yList[i - 1].room)], [[], 16, ['intro', 'final'], false]);
    check('mon année : départ sans attendre les détails', [yScenes.playlist(yOne, true).map(x => x.id).slice(-1)[0], yScenes.playlist({ ...yOne, read: 0 }).some(x => x.id === 'best')], ['badges', false]);
    check('mon année : la neige fondue reste dans son cadre', [/NaN|undefined/.test(yMelt), Math.max(...yMelt.match(/-?[\d.]+/g).map(Number)) <= 120], [false, true]);
    check('mon année : la carte à partager', (await import('../src/wrapped/card.js')).drawCard(yOne, null, null).height, 1350);
    const fw = await import('../src/flex/wallet.js');
    const day = 864e5, t0 = Date.UTC(2026, 8, 24);
    const pf = Array.from({ length: 60 }, (_, i) => ({ at: t0 - (59 - i) * day, v: 1000 + i * 10, r: 900, n: 5 }));
    check('flex : 1m part du même jour du mois précédent', new Date(fw.rangeStart(pf, '1m')).toISOString().slice(0, 10), '2026-08-24');
    const wc = fw.walletFlexData(pf, { portfolioRank: 42 }, { range: '1w', series: ['v'] }, false);
    check('flex : la carte suit la période (gain sur 7 jours)', [wc.change.d, wc.tiles.map(x => x[1])], [70, [900, 42, 5]]);
    const counter = await import('../src/popup/counter.js');
    check('contre-offre : rien d\'ouvert au chargement', counter.counterOpen(), false);
    const proof = await import('../src/background/proof.js');
    check('proof : l\'écart dit op ou lb', [proof.gapNote(82000, 90000), proof.gapNote(90000, 82000), proof.gapNote(5, 5)], [' (8k op)', ' (8k lb)', '']);
    check('proof : values à la Rolimons', [proof.shortValue(62316), proof.shortValue(1250000), proof.shortValue(950)], ['62.3k', '1.3M', '950']);
    check('proof : le nom propre (acronyme, sinon catalogue, sinon page nettoyée)',
      [proof.itemLabel({ assetId: 5, name: '#21#21Fortune Teller35728' }, { assets: { 5: ['Fortune Teller', 'FT', 1, 1] } }),
        proof.itemLabel({ assetId: 6, name: 'x' }, { assets: { 6: ['Crimson Starface', '', 1, 1] } }),
        proof.itemLabel({ assetId: 7, name: '#812#812Bunny Ears' }, { assets: {} })], ['Fortune Teller (FT)', 'Crimson Starface', 'Bunny Ears']);
    check('proof : les cinq champs pré-remplis', proof.proofDefaults({ labels: [['Brighteyes Summer Vacation Leftovers'], ['Black Iron Commando (BIC)', 'Catching Snowflakes (CS)', '250 Robux']],
      values: [62316, 63927], sender: 'blizzardnest', receiver: 'Marshal_l', date: '11/12/2026' }),
      { items: 'Brighteyes Summer Vacation Leftovers / Black Iron Commando (BIC), Catching Snowflakes (CS), 250 Robux', values: '62.3k vs 63.9k (1.6k op)', sender: 'blizzardnest', receiver: 'Marshal_l', date: '11/12/2026' });
  }

  // --- Courbes : échantillonnage, modèle commun, lissage sans dépassement.
  {
    const chart = await import('../src/popup/chart.js');
    const many = Array.from({ length: 1000 }, (_, i) => ({ at: i, v: i }));
    const few = chart.downsample(many);
    check('courbes : échantillon borné, premier et dernier gardés', [few.length, few[0].at, few[few.length - 1].at], [220, 0, 999]);
    const pts = [{ at: 0, v: 100, n: 10 }, { at: 1, v: 150, n: 10 }, { at: 2, v: 150, n: 12 }];
    const defs = { v: { money: true }, n: { money: false } };
    const m = chart.chartModel(pts, ['v', 'n'], defs);
    check('courbes : Robux et objets mêlés passent en %', [m.percent, m.lines[0].vals, m.lines[1].vals], [true, [0, 50, 50], [0, 0, 20]]);
    // Un palier (150 → 150) reste plat : aucune ordonnée de contrôle au-dessus de lui.
    const ys = chart.smoothPath([[0, 100], [1, 50], [2, 50]]).match(/-?\d+\.\d/g).map(Number).filter((_, i) => i % 2);
    check('courbes : le lissage ne dépasse jamais les relevés', Math.min(...ys) >= 50, true);
    check('courbes : séries valides, jamais aucune', [chart.orderedSeries(['n', 'x'], defs), chart.orderedSeries([], defs)], [['n'], ['v']]);
  }

  // --- Objectif : progression, rythme sur 30 jours, et verdict.
  {
    const goals = await import('../src/popup/goal.js');
    const now = new Date(2026, 8, 24).getTime(), day = 864e5;
    const series = [{ at: now - 60 * day, v: 900000 }, { at: now - 30 * day, v: 1000000 }, { at: now, v: 1300000 }];
    const p = goals.goalProgress({ kind: 'value', target: 2000000, deadline: now + 50 * day }, series, 1300000, now);
    check('objectif : progression et reste', [Math.round(p.pct), p.remaining, p.daysLeft], [65, 700000, 50]);
    check('objectif : rythme sur 30 j et rythme nécessaire', [Math.round(p.pace), Math.round(p.needed), p.status], [10000, 14000, 'behind']);
    const item = goals.goalProgress({ kind: 'item', item: { value: 1000000 } }, series, 1300000, now);
    check('objectif : un objet déjà à portée est atteint', [item.status, item.pct, item.remaining], ['done', 100, 0]);
    const late = goals.goalProgress({ kind: 'value', target: 2e6, deadline: now - day }, series, 1300000, now);
    check('objectif : date dépassée', late.status, 'late');
  }

  // --- GIF : ce que l'encodeur écrit, le navigateur le relit.
  {
    const { GifEncoder } = await import('../src/flex/gif.js');
    const c = Object.assign(document.createElement('canvas'), { width: 40, height: 30 });
    const g = c.getContext('2d', { willReadFrequently: true });
    // La 4e image ne change que la moitié gauche : la droite doit rester celle de la 3e (pixels transparents).
    const frames = ['#ff0000', '#00c000', '#2050ff'].map(col => { g.fillStyle = col; g.fillRect(0, 0, 40, 30); return g.getImageData(0, 0, 40, 30); });
    g.fillStyle = '#ffd000'; g.fillRect(0, 0, 20, 30); frames.push(g.getImageData(0, 0, 40, 30));
    const enc = new GifEncoder(40, 30);
    enc.palette(frames);
    for (const f of frames) await enc.add(f, 120);
    const bytes = new Uint8Array(await enc.finish().arrayBuffer());
    check('gif : en-tête et fin de fichier', [String.fromCharCode(...bytes.slice(0, 6)), bytes[bytes.length - 1]], ['GIF89a', 0x3B]);
    const img = new Image();
    // `load` plutôt que decode() : dans un onglet en arrière-plan, decode() peut attendre indéfiniment.
    await new Promise((ok, ko) => {
      img.onload = ok; img.onerror = () => ko(new Error('gif illisible'));
      setTimeout(() => ko(new Error('gif : chargement trop long')), 5000);
      img.src = URL.createObjectURL(new Blob([bytes], { type: 'image/gif' }));
    });
    g.clearRect(0, 0, 40, 30); g.drawImage(img, 0, 0);
    const px = [...g.getImageData(20, 15, 1, 1).data].slice(0, 3).map(v => Math.round(v / 32));
    check('gif : relu par le navigateur, première image rouge', [img.width, img.height, px], [40, 30, [8, 0, 0]]);
    if ('ImageDecoder' in globalThis) {
      const dec = new ImageDecoder({ data: bytes, type: 'image/gif' });
      await dec.tracks.ready;
      check('gif : quatre images', dec.tracks.selectedTrack.frameCount, 4);
      const { image } = await dec.decode({ frameIndex: 3 });
      g.clearRect(0, 0, 40, 30); g.drawImage(image, 0, 0); image.close();
      const at = (x) => [...g.getImageData(x, 15, 1, 1).data].slice(0, 3).map(v => Math.round(v / 32));
      check('gif : seul ce qui change est réécrit', [at(5), at(35)], [[8, 7, 0], [1, 3, 8]]);
    }
  }

  // --- MP4 (11 déc.) : 10 images encodées par WebCodecs, rangées par mp4.js, relues par le navigateur.
  {
    const { muxMp4 } = await import('../src/flex/mp4.js');
    const cfg = { codec: 'avc1.42E01E', width: 64, height: 48, bitrate: 1e6, framerate: 10, avc: { format: 'avc' } };
    if (globalThis.VideoEncoder && (await VideoEncoder.isConfigSupported(cfg).catch(() => null))?.supported) {
      const c = Object.assign(document.createElement('canvas'), { width: 64, height: 48 }), g = c.getContext('2d');
      const samples = [];
      let description = null;
      const enc = new VideoEncoder({
        output: (chunk, meta) => {
          if (meta?.decoderConfig?.description) description = new Uint8Array(meta.decoderConfig.description);
          const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d);
          samples.push({ data: d, dur: 100, key: chunk.type === 'key' });
        },
        error: () => {},
      });
      enc.configure(cfg);
      for (let i = 0; i < 10; i++) {
        g.fillStyle = i < 5 ? '#ff0000' : '#0040ff'; g.fillRect(0, 0, 64, 48);
        const fr = new VideoFrame(c, { timestamp: i * 1e5, duration: 1e5 });
        enc.encode(fr, { keyFrame: i === 0 }); fr.close();
      }
      await enc.flush(); enc.close();
      const blob = muxMp4([{ kind: 'video', width: 64, height: 48, timescale: 1000, description, samples }]);
      const v = document.createElement('video');
      v.muted = true;
      await new Promise((ok, ko) => {
        v.onloadeddata = ok; v.onerror = () => ko(new Error('mp4 illisible'));
        setTimeout(() => ko(new Error('mp4 : chargement trop long')), 5000);
        v.src = URL.createObjectURL(blob);
      });
      check('mp4 : relu par le navigateur, taille et durée', [v.videoWidth, v.videoHeight, Math.round(v.duration * 10)], [64, 48, 10]);
      // Juste après le chargement, Chrome peut montrer une image décodée en avance : on cherche l'instant voulu.
      const at = async (sec) => {
        v.currentTime = sec;
        await new Promise(ok => { v.onseeked = ok; });
        g.drawImage(v, 0, 0);
        return [...g.getImageData(32, 24, 1, 1).data].slice(0, 3).map(x => Math.round(x / 64));
      };
      check('mp4 : les images dans l\'ordre (rouge puis bleu)', [await at(0.05), await at(0.75)], [[4, 0, 0], [0, 1, 4]]);
    }
  }

  // --- Bordure (11 déc.) : un fin liseré au bord de la carte, le centre intact, t = 1 redonne t = 0.
  {
    const { EDGES, cardEdge } = await import('../src/flex/borders.js');
    const { tradeGrade } = await import('../src/flex/cards.js');
    const mk = () => { const c = Object.assign(document.createElement('canvas'), { width: 240, height: 200 }), g = c.getContext('2d'); g.fillStyle = '#000000'; g.fillRect(0, 0, 240, 200); return c; };
    const px = (c, x, y) => [...c.getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3);
    const none = mk(); cardEdge(none, 240, 0, 'none', 'normal', '#3ee6a0');
    check('bordure : Aucune ne touche pas à l\'image', none.toDataURL(), mk().toDataURL());
    const bad = [], black = px(mk(), 120, 100).join();   // le noir lu ici n'est pas toujours 0,0,0 (gestion des couleurs)
    for (const e of EDGES.filter(x => x.id !== 'none')) {
      const c = mk(); cardEdge(c, 240, 0.5, e.id, 'bold', '#3ee6a0');
      if (px(c, 120, 10).join() === black && px(c, 120, 190).join() === black) bad.push(e.id);   // rien sur le liseré
      if (px(c, 120, 100).join() !== black) bad.push(e.id + ' (centre)');
      const a = mk(), z = mk(); cardEdge(a, 240, 0, e.id, 'normal', '#3ee6a0'); cardEdge(z, 240, 1, e.id, 'normal', '#3ee6a0');
      if (a.toDataURL() !== z.toDataURL()) bad.push(e.id + ' (boucle)');
    }
    check('bordures : un liseré au bord, le centre intact, t = 1 redonne t = 0', bad, []);
    const side = (value) => ({ value, rap: value });
    check('note du trade : S+, A, C, F, rien sans value', [tradeGrade([side(100), side(150)], 'value')?.letter, tradeGrade([side(100), side(112)], 'value')?.letter,
      tradeGrade([side(100), side(101)], 'value')?.letter, tradeGrade([side(100), side(70)], 'value')?.letter, tradeGrade([side(NaN), side(70)], 'value')], ['S+', 'A', 'C', 'F', null]);
  }

  // --- Fonds animés : t = 1 redonne t = 0, sinon la vidéo ou le GIF sauterait à chaque tour.
  {
    const fb = await import('../src/flex/backgrounds.js');
    const fg = Object.assign(document.createElement('canvas'), { width: 60, height: 75 });
    const a = Object.assign(document.createElement('canvas'), { width: 60, height: 75 });
    const b = Object.assign(document.createElement('canvas'), { width: 60, height: 75 });
    const same = [];
    for (const def of fb.GALLERY.filter(x => x.paint && x.period)) {
      const bg = await fb.loadBackground({ id: def.id });
      fb.compose(a, fg, bg, 0); fb.compose(b, fg, bg, 1);
      const da = a.getContext('2d').getImageData(0, 0, 60, 75).data, db = b.getContext('2d').getImageData(0, 0, 60, 75).data;
      let diff = 0;
      for (let i = 0; i < da.length; i++) diff = Math.max(diff, Math.abs(da[i] - db[i]));
      same.push(diff <= 2);
    }
    check('fonds animés : chacun boucle sans saut', same, same.map(() => true));
  }

  // --- 10 déc. : la bibliothèque du Studio garde chaque import, et en retire un sur demande.
  {
    const lib = await import('../src/flex/library.js');
    const it = await lib.addLib('sound', new Blob(['x'], { type: 'audio/mpeg' }), 'essai.mp3');
    check('bibliothèque : rangé, sans extension', (await lib.listLib('sound')).find(x => x.id === it.id)?.name, 'essai');
    await lib.removeLib(it.id);
    check('bibliothèque : retiré', (await lib.listLib('sound')).some(x => x.id === it.id), false);
  }

  // --- 1er déc. : les événements du jour ne sont jamais coupés (compteurs de l'accueil), et les jeux rapides.
  {
    const { keepWithToday } = await import('../src/common/state.js');
    const now = new Date(2026, 11, 1, 18, 0);
    const today = Array.from({ length: 150 }, (_, i) => ({ at: now.getTime() - i * 60e3 }));
    const old = Array.from({ length: 200 }, (_, i) => ({ at: new Date(2026, 10, 30, 12).getTime() - i * 60e3 }));
    check("journal : les 150 événements des dernières 24 h gardés malgré 100", keepWithToday([...today, ...old], 100, now).length, 150);
    check('journal : sinon la limite', keepWithToday(old, 100, now).length, 100);
    const { placeIdOf } = await import('../src/popup/quickjoin.js');
    check('jeu : lien', placeIdOf('https://www.roblox.com/games/920587237/Adopt-Me'), 920587237);
    check('jeu : lien localisé', placeIdOf('https://www.roblox.com/fr/games/606849621/Jailbreak'), 606849621);
    check('jeu : ID seul', placeIdOf(' 1818 '), 1818);
    check('jeu : lien de lancement', placeIdOf('https://www.roblox.com/games/start?placeId=4924922222'), 4924922222);
    check('jeu : texte refusé', placeIdOf('adopt me'), 0);
    const { diffRu } = await import('../src/common/roli.js');
    check('RoUtility : une value qui bouge de 10 % est relevée', diffRu({ 1: 100, 2: 100 }, { 1: 110, 2: 101 }, 5), { 'a:1': { from: 100, to: 110, pct: 10, at: 5 } });
    check('RoUtility : rien sans table précédente', diffRu(null, { 1: 110 }, 5), {});
    const vc = await import('../src/popup/vchanges.js');
    const rows = [{ id: 1, name: 'Valk', acronym: 'VV', from: 10, to: 12, owned: 1 }, { id: 2, name: 'Dom', acronym: 'DE', from: 10, to: 8, owned: 0 }];
    check('value changes : hausses', vc.shownOf(rows, 'up').map(x => x.id), [1]);
    check('value changes : baisses', vc.shownOf(rows, 'down').map(x => x.id), [2]);
    check('value changes : à moi', vc.shownOf(rows, 'mine').map(x => x.id), [1]);
    check('value changes : initiales', vc.shownOf(rows, 'all', 'de').map(x => x.id), [2]);
    const tk = await import('../src/popup/tracked.js');
    check('tracker : ventes et achats ensemble', tk.eventsOf([{ kind: 'trade' }, { kind: 'sold' }, { kind: 'bought' }, { kind: 'value' }], 'market').map(x => x.kind), ['sold', 'bought']);
    check('tracker : 22 h UTC pendant 4 h, à Paris l’hiver', tk.localSpan(22, 4, -60), ['23:00', '3:00']);
    check('tracker : une heure et demie de décalage en Inde', tk.localSpan(20, 4, -330), ['1:30', '5:30']);
  }

  group("Trade ads de Rolimon's : le joueur à côté du pseudo");
  {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;top:0;left:0;width:1000px;height:600px';   // à l'écran : le script ne demande rien ailleurs
    f.src = 'preview/rolimons-ads.html';
    document.body.append(f);
    await new Promise(r => { f.onload = r; });
    const w = f.contentWindow, d = f.contentDocument, read = (s = '.rn-ad') => [...d.querySelectorAll(s)].map(x => x.textContent.trim());
    const wait = (n) => new Promise((r) => { const t0 = Date.now(), i = setInterval(() => { if (w.asked.length >= n && !w.pending || Date.now() - t0 > 6000) { clearInterval(i); r(); } }, 50); });
    await wait(3);
    check('trade ads, value et RAP de chaque joueur à l’écran', read(), ['Trade Ads 1,284 Value 412,500 RAP 398,120', 'Trade Ads 613 Value 96,000 RAP 91,000', 'Trade Ads 37 Value 7,300,000 RAP 9,628,560']);
    check('dernière connexion et rang', read('.rn-ad-sub'), ['· Online now · Rank #11,204', '· Last online 1 hour ago', '· Last online 3 days ago · Rank #912']);
    check('rien de demandé hors de l’écran ; un joueur lu il y a plus d’une heure passe après les inconnus', w.asked, [1, 2, 6]);
    w.page2();
    await wait(5);
    check('nouvelle page d’annonces : inventaire privé marqué, joueur déjà lu pas redemandé', [read(), w.asked],
      [['Trade Ads 20,417 Value 128,450,000 RAP 1', 'Trade Ads 5 Value - RAP -', 'Trade Ads 1,284 Value 412,500 RAP 398,120'], [1, 2, 6, 4, 3]]);
    f.remove();
  }

  group('Page Transactions : le même item sur une ligne');
  {
    const f = document.createElement('iframe');
    f.style.cssText = 'width:1000px;height:600px';
    f.src = 'preview/transactions.html';
    document.body.append(f);
    await new Promise(r => { f.onload = r; });
    const wait = (ok) => new Promise((r) => { const t0 = Date.now(), i = setInterval(() => { if (ok() || Date.now() - t0 > 4000) { clearInterval(i); r(); } }, 50); });
    const d = f.contentDocument, shown = () => [...d.querySelectorAll('table.transactions td.amount')].filter(x => x.offsetParent && !x.closest('.rn-day')).map(x => x.innerText.replace(/[^\d,K+-]/g, ''));
    await wait(() => d.querySelector('[data-rn-go]'));
    [...d.querySelectorAll('[data-rn-go]')].find(x => x.textContent.startsWith('Sales')).click();
    await wait(() => d.querySelector('.rn-times') && d.querySelector('.transaction-num-items-dropdown .active')?.textContent.startsWith('100'));
    check('transactions : montants additionnés ; en attente, autre jour ou montant abrégé restent à part', shown(), ['1,204', '1', '2', '5,590', '4', '1K+', '1K+']);
    const cal = () => d.querySelector('.rn-cal-now')?.textContent || '', days = () => f.contentWindow.saved?.salesDays.days || {}, year = f.contentWindow.year;
    await wait(() => cal().includes('last 12 months') && Object.keys(days()).length === 365 && !/\d\+ /.test(d.querySelector('.section table').innerText));
    const back = (k) => { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((t - new Date(k + 'T00:00:00')) / 864e5); };
    check('calendrier : 365 jours, chacun le sien', [Object.keys(days()).length, Object.entries(days()).every(([k, v]) => String(v) === String(year[back(k)]))], [365, true]);
    const heads = [...d.querySelectorAll('tr.rn-day')].map(x => x.innerText.replace(/[^\w,+ ]+/g, ' ').trim());
    check('transactions : un titre par jour ; un jour coupé par la page prend son vrai total au calendrier', heads, ['Today 5 transactions 1,207', `Yesterday ${year[1][0]} transactions ${year[1][1]}`]);
    d.querySelector('.rn-times').click();
    check('transactions : ×N rouvre chaque ligne', shown().length, 9);
    const cell = [...d.querySelectorAll('.rn-cal-grid button')].find(x => back(x.dataset.day) === 3);
    cell.click();
    await wait(() => d.querySelector('.rn-cal .rn-day'));
    check('calendrier : un jour ouvert a toutes ses ventes, au-delà de 100, et cache la liste de Roblox', [d.querySelectorAll('.rn-cal tr[data-rn-band]').length, !!d.querySelector('.section').offsetParent], [year[3][0], false]);
    cell.click();
    check('calendrier : un second clic rend la liste', [d.querySelectorAll('.rn-cal table').length, !!d.querySelector('.section').offsetParent], [0, true]);
    f.contentWindow.change(false);
    await wait(() => !d.querySelector('[data-rn-band]'));
    check('transactions : réglage coupé, le tableau de Roblox est intact', [shown().length, d.querySelectorAll('#transactions-web-app [data-rn], [data-rn-days]').length], [10, 0]);
    f.remove();
  }
} catch (e) {
  fail++;
  const pre = document.createElement('pre');
  pre.textContent = 'ERREUR FATALE\n' + (e?.stack || e);
  out.appendChild(pre);
}

const sum = document.getElementById('sum');
sum.textContent = fail ? `${fail} ECHEC(S) · ${pass} ok` : `TOUT PASSE · ${pass} tests`;
sum.style.color = fail ? '#ff5f66' : '#2fd070';
document.title = (fail ? `KO ${fail}` : `OK ${pass}`) + ', RoNote';
