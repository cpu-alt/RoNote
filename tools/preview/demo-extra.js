/**
 * Un morceau de RoNote en direct (demo-extra.html) : la vraie page de l'extension (Réglages, Studio Flex, Mon année) ou le vrai
 * script de page (trade, vente rapide), nourri par un faux service worker, et rien autour de la fonction montrée.
 */
const ROOT = new URL('../../', location.href).href;   // lu avant que l'adresse ne devienne /catalog
const q = new URLSearchParams(location.search), view = q.get('v');
const bg = /^[0-9a-f]{6}$/.test(q.get('bg') || '') ? q.get('bg') : '0f1012';
const tell = (o) => parent !== window && parent.postMessage({ ronoteDemo: o }, location.origin);
const { DEFAULTS } = await import('../../src/common/defaults.js');
const { inlineImages } = await import('./demo-image.js');

const mem = { settings: { ...structuredClone(DEFAULTS), lang: 'en' } }, listeners = [];
const set = async (o) => {
  const changes = {};
  for (const [k, v] of Object.entries(o)) { changes[k] = { oldValue: mem[k], newValue: v }; mem[k] = v; }
  listeners.forEach(fn => { try { fn(changes, 'local'); } catch { /* un cadre refermé */ } });
};
const answers = {
  'ronote:get': () => ({ settings: mem.settings, state: { userName: 'DemoTrader', userLogin: 'DemoTrader', userId: 1234567890, lastOkAt: Date.now() }, history: [], counts: {}, newest: {}, belowMark: {} }),
  'ronote:settings': async ({ patch = {} }) => {
    const next = { ...mem.settings };
    for (const [k, v] of Object.entries(patch)) next[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...next[k], ...v } : v;
    await set({ settings: next });
    return { settings: next };
  },
  'ronote:history': () => ({ history: [] }),
  'ronote:premium-status': () => ({ signedIn: false, permission: true })
};
const area = { get: async (k) => (k == null ? { ...mem } : Object.fromEntries([k].flat().filter(x => x in mem).map(x => [x, mem[x]]))), set, remove: async (k) => { for (const x of [k].flat()) delete mem[x]; } };
const mock = globalThis.__ronoteMock = {
  runtime: { id: 'demo', getURL: p => ROOT + 'src/' + p, getManifest: () => ({ version: '' }), sendMessage: async (m) => await answers[m?.type]?.(m) ?? {} },
  storage: { local: area, sync: area, session: area, onChanged: { addListener: fn => listeners.push(fn) } },
  tabs: { create: async () => {}, query: async () => [] }, permissions: { contains: async () => true, request: async () => true, remove: async () => true }
};
globalThis.chrome = mock;   // avant tout module de RoNote : shim.js le lit en se chargeant
const json = (p) => fetch(ROOT + 'tools/fixtures/' + p).then(r => r.json());

/** Une page de l'extension dans son cadre, écrite comme le fait demo.html : même origine, `chrome` posé avant ses scripts. */
async function page(path, { css = '', before, wide } = {}) {
  const base = ROOT + 'src/' + path, html = await fetch(base).then(r => r.text());
  const f = Object.assign(document.createElement('iframe'), { id: path.split('/')[0], title: 'RoNote' });
  if (wide) fit(f, wide, 0); else document.body.append(f);
  f.contentWindow.chrome = mock;
  before?.(f.contentWindow);
  const d = f.contentDocument;
  d.open(); d.write(html.replace('<head>', `<head><base href="${base}"><style>${css}</style>`)); d.close();
  return f;
}
const until = async (test) => { for (let i = 0; i < 200 && !test(); i++) await new Promise(r => setTimeout(r, 50)); return test(); };

/** Des Réglages, ne garder que ces blocs : leurs ancêtres perdent leur habillage, le reste disparaît. Le cadre prend leur hauteur. */
async function options(keep, css = '') {
  const f = await page('options/options.html', { css: `html{color-scheme:dark}html,body{height:auto!important;min-height:0!important;overflow:hidden!important;background:none!important}
    [data-garde=non]{display:none!important}
    [data-garde=chemin]{display:block!important;columns:auto!important;margin:0!important;padding:0!important;width:auto!important;max-width:none!important;min-height:0!important;border:0!important;background:none!important;box-shadow:none!important;transform:none!important;animation:none!important}${css}` });
  const d = f.contentDocument;
  await until(() => d.querySelector('#themes .theme') && d.querySelector('#snd-inbound option') && d.querySelector('main .gblock'));
  const kept = keep.map(s => d.querySelector(s));
  for (const el of kept) {
    el.dataset.garde = 'tout';
    for (let p = el.parentElement; p; p = p.parentElement) { p.dataset.garde = 'chemin'; p.hidden = false; }
  }
  for (const p of d.querySelectorAll('[data-garde=chemin]')) if (p !== d.documentElement) for (const c of p.children) if (!c.dataset.garde) c.dataset.garde = 'non';
  new ResizeObserver(() => { f.style.height = Math.ceil(d.body.getBoundingClientRect().height) + 'px'; }).observe(d.body);
}
/** Un cadre qui garde ses vraies proportions : dessiné à `wide` px au moins (`narrow` sur un téléphone), et assez large pour que `tall` px de
 *  haut y tiennent, puis réduit à la place offerte. */
function fit(f, wide, narrow, tall = 0) {
  const box = Object.assign(document.createElement('div'), { id: 'page' });
  document.documentElement.classList.add('plein');
  document.body.append(box); box.append(f);
  new ResizeObserver(() => {
    const w = box.clientWidth, v = w >= 620 ? Math.max(wide, w, w * tall / box.clientHeight) : Math.max(narrow, w), k = w / v;
    if (w) Object.assign(f.style, { width: v + 'px', height: Math.ceil(box.clientHeight / k) + 'px', transform: `scale(${k})` });
  }).observe(box);
  return f;
}
/** La page de trades simulée ; les thèmes choisis à côté s'y appliquent (elle lit le même stockage). Ce qu'elle dit remonte au site. */
function trade() {
  const f = fit(Object.assign(document.createElement('iframe'), { title: 'A Roblox trades page with RoNote', src: `./demo-trade.html?bg=${bg}` }), 1000, 480, 700);   // 700 : un trade entier, boutons compris
  addEventListener('message', e => {
    if (e.source === f.contentWindow && e.data?.ronoteDemo) tell(e.data.ronoteDemo);
    else if (e.source === parent && e.origin === location.origin && e.data?.ronoteDemo?.show) f.contentWindow.postMessage(e.data, location.origin);
  });
  return until(() => f.contentDocument?.querySelector('.ronote-lb'));
}
async function studio(job, chrome = mock) {
  document.documentElement.classList.add('plein');
  const f = await page('flex/flex.html', { wide: 1120, css: '#close,.keys{display:none!important}', before: w => { w.chrome = chrome; w.__RONOTE_FLEX_JOB = job; } });
  await until(() => f.contentDocument.querySelector('#tilt.ready'));
}

const VIEWS = {
  values: trade,
  // Les thèmes en une bande basse, et dessous la page qu'ils changent : le nouveau s'y répand depuis la pastille cliquée.
  async look() {
    document.body.className = 'look';
    await options(['#themes'], `#themes{display:flex!important;gap:8px;overflow-x:auto;scrollbar-width:none;padding:3px}#themes .theme{flex:1 0 104px;gap:5px;padding:4px 4px 6px;border-radius:12px}#themes :is(small,.th-badge){display:none}
      #themes .th-sw{height:40px;border-radius:9px}#themes .th-pill{gap:6px;padding:2px 6px;font-size:10.5px;white-space:nowrap}#themes .th-name{justify-content:center;font-size:12.5px}`);
    await trade();
    const f = document.getElementById('options'), d = f.contentDocument, page = document.getElementById('page');
    let going = false, real = false;
    d.addEventListener('click', async (e) => {
      const b = e.target.closest?.('button[data-theme]');
      if (going && !real) { e.stopPropagation(); return; }
      if (!b || real || b.getAttribute('aria-pressed') === 'true' || !document.startViewTransition || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      e.stopPropagation();
      going = true;
      const c = b.getBoundingClientRect(), o = f.getBoundingClientRect(), p = page.getBoundingClientRect(), id = b.dataset.theme;
      const x = o.left + c.left + c.width / 2 - p.left, y = o.top + c.top + c.height / 2 - p.top;
      for (const [k, v] of [['--x', x], ['--y', y], ['--far', Math.hypot(Math.max(x, p.width - x), p.height - y) + 160]]) document.documentElement.style.setProperty(k, Math.round(v) + 'px');
      const t = document.startViewTransition(async () => {
        real = true; b.click(); real = false;   // le vrai clic, celui des Réglages
        await until(() => d.querySelector(`.theme[data-theme="${id}"][aria-pressed="true"]`));
        await new Promise(r => setTimeout(r, 90));   // le bandeau et la colonne d'écarts se repeignent
      });
      await t.finished.catch(() => {});
      going = false;
    }, true);
  },
  // Le son et la notification vont ensemble : écouter une note fait arriver un trade qui la mérite. L'affichage suit le système choisi.
  async alerts() {
    const [{ playToneInPage, gradeTone }, { tradeScore }, { INBOUND }, { catalogue, weigh, notice }] = await Promise.all([
      import('../../src/common/tones.js'), import('../../src/common/notif-score.js'), import('./demo-offers.js'), import('./demo-notice.js')]);
    const { catalog, thumbs, trade } = await catalogue(json);
    // Un trade par note, jugé par RoNote : un lowball, une petite perte, un échange équilibré, un bon downgrade, une très bonne offre.
    const [valk, midnight, quiet] = INBOUND.map(t => t.who);
    const offers = [{ who: quiet, give: ['Super Super Happy Face'], get: ['Supa Fly Cap'] }, INBOUND[2],
      { who: midnight, give: ['Pretty Pretty Princess'], get: ['Black Iron Horns', 'Blizzard Beast Mode'] }, INBOUND[0], { who: valk, give: ['Playful Vampire'], get: ['Supa Fly Cap'] }]
      .map(offer => { const analysis = weigh(trade(offer), catalog); return { offer, analysis, grade: tradeScore(analysis, mem.settings).grade }; });
    const ring = async (grade) => {
      const { offer, analysis } = offers.find(o => o.grade === grade) || offers[3], [id, who] = offer.who;
      tell({ event: { type: 'received', who, face: thumbs['u' + id] || null, offer, notice: await notice({ kind: 'inbound', who, analysis }) } });
      return playToneInPage(gradeTone(grade, mem.settings.gradeSound, mem.settings.sounds.inbound), mem.settings.volume);
    };
    answers['ronote:play'] = ({ sound }) => { const g = /^grade:\w+:(\d)/.exec(sound); return g ? ring(Number(g[1])) : { ok: playToneInPage(sound, mem.settings.volume) }; };
    answers['ronote:test'] = () => ring(4);
    document.body.insertAdjacentHTML('afterbegin', `<div class="os"><div><b>A real desktop notification</b><small>It comes from your browser, even with Roblox closed. Pick a system to get one.</small></div><div class="sys">${
      [['win', 'Windows', '<path d="M3 4.500 10.500 3.500v8H3zM12 3.300 21 2v9.500h-9zM3 13h7.500v8L3 20zM12 13h9v9.500l-9-1.300z" fill="currentColor"/>'],
        ['mac', 'macOS', '<path d="M9 9V6.500A2.500 2.500 0 1 0 6.500 9H9zm0 0v6m0-6h6m-6 6v2.500A2.500 2.500 0 1 1 6.500 15H9zm0 0h6m0-6V6.500A2.500 2.500 0 1 1 17.500 9H15zm0 0v6m0 0h2.500a2.500 2.500 0 1 1-2.500 2.500V15z" fill="none" stroke="currentColor" stroke-width="1.800"/>'],
        ['linux', 'Linux', '<path d="m5 6 6 6-6 6M13 18h7" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>']]
        .map(([k, n, svg]) => `<button type="button" data-os="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg>${n}</button>`).join('')}</div></div>`);
    document.querySelector('.sys').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tell({ os: b.dataset.os }); ring(4); } });
    await options(['#s-notif .snd-master', '#s-notif .ev:has(#watchInbound)', '#s-notif .ev-sub:has(.grade-pick)'], 'body[data-garde]{max-width:760px!important}[data-garde=tout] small a{display:none}.snd-master{gap:14px}@media (max-width:560px){.snd-master small{display:none!important}}');
  },
  // Ouvert d'ailleurs dans la page (le popup, le trophée d'un trade terminé), le site laisse sa demande dans `ronoteJob` : c'est elle qu'on
  // montre. Portefeuille et mois se calculent sur le compte du popup, qu'on lui emprunte. Sinon, un trade gagnant de la démo.
  async flex() {
    const asked = parent !== window && parent.ronoteJob;
    if (asked) {
      parent.ronoteJob = null;
      const popup = Array.from({ length: parent.length }, (_, i) => parent[i]).find(w => w.__ronoteMock?.demoOpen)?.__ronoteMock;
      return studio({ ...asked, at: Date.now(), ...(asked.trade && { trade: { ...asked.trade, images: await inlineImages(asked.trade.images || []) } }) },
        asked.kind !== 'trade' && popup ? { ...popup, storage: { ...popup.storage, onChanged: mock.storage.onChanged } } : mock);
    }
    const [{ INBOUND }, { catalogue }] = await Promise.all([import('./demo-offers.js'), import('./demo-notice.js')]);
    const { thumbs, trade } = await catalogue(json), t = trade(INBOUND[0]), sum = (l, k) => l.reduce((s, i) => s + i[k], 0);
    const sides = ['give', 'get'].map(role => ({ role, robux: 0, rap: sum(t[role], 'rap'), value: sum(t[role], 'value'), items: t[role] }));
    return studio({ kind: 'trade', at: Date.now(), trade: { sides, images: await inlineImages(sides.flatMap(s => s.items).map(i => thumbs[i.id] || '')) } });
  },
  async year() {
    const [st, sample, { yearOf }, { badgeTitle }, { PARTNERS }, thumbs] = await Promise.all([import('../../src/wrapped/stats.js'), import('./wrapped-data.js'),
      import('../../src/common/utils.js'), import('../../src/wrapped/badges.js'), import('./demo-offers.js'), json('thumbs.json')]);
    const Y = yearOf(), cat = sample.flexCat, trades = sample.flexTrades(Y, st.lite);
    for (const x of trades) x.partner.name = PARTNERS[x.partner.id - 100]?.[1] || 'trader_' + x.partner.id;
    const d = st.yearStats({ trades, cat, portfolio: sample.flexWallet(Y), year: Y, px: sample.flexPx(Y) });
    d.robux = st.robuxYear(sample.flexTx, cat);
    d.roli = st.roliYear(sample.flexRoli(Y), Y);
    d.roli.badges = d.roli.badges.map(b => ({ ...b, title: badgeTitle(b.id), rank: -1, img: '' }));
    d.net = { rank: 7, players: 71000, partners: 51, reach: 9160, network: 214000, since: Date.UTC(Y, 2, 28) / 1000 };
    const img = (id) => thumbs[id] || '';
    [d.best, d.worst, d.huge].filter(Boolean).flatMap(x => [...x.give, ...x.get]).concat([...d.vault.list, d.serials?.low, d.serials?.fun, d.regular?.item, d.flash?.item, d.robux.like].filter(Boolean))
      .forEach(x => { x.img = img((x.key || x.thumbs[0].replace(':', '')).slice(1)); });
    const ad = (id) => ({ name: cat.assets[id][0], worth: cat.assets[id][3], img: img(id) });
    d.myAds = sample.flexAds.map(a => ({ ...a, offer: a.offer.map(ad), items: a.items.map(ad) }));
    d.top.forEach(p => { const u = PARTNERS.find(x => x[1] === p.name); if (u) p.img = img('u' + u[0]); });
    d.me = { id: 1234567890, name: 'DemoTrader', created: Date.UTC(2017, 4, 2), img: '' };   // un compte inventé : pas d'avatar en pied
    answers['ronote:wrapped'] = () => ({ listed: true, total: trades.length, read: trades.length, wait: 0, error: '' });
    answers['ronote:wrapped-prices'] = () => ({ got: 1, settled: true, done: true, wait: 0 });
    answers['ronote:wrapped-data'] = () => structuredClone(d);
    document.documentElement.className = 'plein';
    const f = await page('wrapped/wrapped.html', { css: '#close{display:none!important}', before: w => {
      const real = w.fetch.bind(w);   // le compte est inventé : pas de modèle 3D à demander à Roblox
      w.fetch = (u, o) => (String(u).includes('/avatar-3d') ? Promise.resolve(new Response('{"state":"Blocked"}')) : real(u, o));
    } });
    f.contentWindow.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopImmediatePropagation(); }, true);   // Échap fermerait l'onglet
    await until(() => f.contentDocument.body?.dataset.step === 'play');
  },
  async sell() {
    const mine = Array.from({ length: 11 }, (_, i) => ({ instance: 'c' + i, serial: null, on: i === 1, price: i === 1 ? 3550 : 0 }));
    answers['ronote:sale-copies'] = () => ({ quote: { fee: 30, minFee: 1, floor: 10, best: 3596, owned: 12, held: 1, rap: 3542, copies: mine.map(c => ({ ...c })) } });
    const sell = async (m) => {
      await new Promise(r => setTimeout(r, 300));
      const hit = mine.filter(c => m.only.includes(c.instance));
      hit.forEach(c => { c.on = !m.off; c.price = m.off ? 0 : m.price; });
      return { ok: true, total: hit.length };
    };
    mock.runtime.sendMessage = async (m) => (answers[m.type] || (m.only ? sell : () => ({})))(m);
    const thumbs = await json('thumbs.json');
    // La page d'un objet, aux tailles de Roblox : l'aperçu, le nom, le prix. RoNote pose son panneau au-dessus de la liste des exemplaires.
    document.body.className = 'item';
    document.body.insertAdjacentHTML('afterbegin', `<div class="fiche"><img alt="" src="${thumbs['19027209'] || ''}"><div><h1>Perfectly Legitimate Business Hat</h1><p>By <b>Roblox</b></p>
      <dl><dt>Best Price</dt><dd>3,596 R$</dd><dt>Owned</dt><dd>12 copies</dd></dl></div></div>`);
    document.body.insertAdjacentHTML('beforeend', '<p class="aussi">Different items to sell? <button type="button">Bulk sell</button> lists them all at once, from the popup.</p>');
    document.querySelector('.aussi button').addEventListener('click', () => tell({ nav: 'bulk' }));
    document.querySelector('.fiche').insertAdjacentHTML('afterend', `<div id="item-details-limited-inventory-container"><div class="item-details-limited-inventory">${'<div class="item-details-limited-inventory-row"></div>'.repeat(11)}</div></div>`);
    history.replaceState(null, '', '/catalog/19027209/Perfectly-Legitimate-Business-Hat');
    // « Roblox's list » rouvre la liste de Roblox et peut recharger la page : ni l'une ni l'autre n'existe ici.
    const sheet = new CSSStyleSheet(), attach = Element.prototype.attachShadow;
    sheet.replaceSync('[data-native]{display:none!important}');
    Element.prototype.attachShadow = function (o) { const root = attach.call(this, o); root.adoptedStyleSheets = [sheet]; return root; };
    await new Promise((ok, ko) => document.head.append(Object.assign(document.createElement('script'), { src: ROOT + 'src/content/item-sell.js', onload: ok, onerror: ko })));
    await until(() => document.querySelector('#item-details-limited-inventory-container').previousElementSibling);
  }
};
if (Object.hasOwn(VIEWS, view)) {
  await VIEWS[view]();
  if (!document.documentElement.className) new ResizeObserver(() => tell({ height: Math.ceil(document.body.getBoundingClientRect().height) })).observe(document.body);
  tell({ ready: true });
}
