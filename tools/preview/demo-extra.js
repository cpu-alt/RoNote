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
/** Un cadre qui garde ses vraies proportions : dessiné à `wide` px au moins (`narrow` sur un téléphone), puis réduit à la place offerte. */
function fit(f, wide, narrow) {
  const box = Object.assign(document.createElement('div'), { id: 'page' });
  document.documentElement.classList.add('plein');
  document.body.append(box); box.append(f);
  new ResizeObserver(() => {
    const w = box.clientWidth, v = Math.max(w >= 620 ? wide : narrow, w), k = w / v;
    if (w) Object.assign(f.style, { width: v + 'px', height: Math.ceil(box.clientHeight / k) + 'px', transform: `scale(${k})` });
  }).observe(box);
  return f;
}
/** La page de trades simulée ; les thèmes choisis à côté s'y appliquent (elle lit le même stockage). Ce qu'elle dit remonte au site. */
function trade() {
  const f = fit(Object.assign(document.createElement('iframe'), { title: 'A Roblox trades page with RoNote', src: `./demo-trade.html?bg=${bg}` }), 1000, 480);
  addEventListener('message', e => { if (e.source === f.contentWindow && e.data?.ronoteDemo) tell(e.data.ronoteDemo); });
  return until(() => f.contentDocument?.querySelector('.ronote-lb'));
}
async function studio(job, chrome = mock) {
  document.documentElement.classList.add('plein');
  const f = await page('flex/flex.html', { wide: 1120, css: '#close,.keys{display:none!important}', before: w => { w.chrome = chrome; w.__RONOTE_FLEX_JOB = job; } });
  await until(() => f.contentDocument.querySelector('#tilt.ready'));
}

const VIEWS = {
  values: trade,
  // Les thèmes sur une ligne (une bande qui défile, à l'étroit), et dessous la page qu'ils changent.
  async look() {
    document.body.className = 'look';
    await options(['#themes'], '.themes{display:flex!important;overflow-x:auto;scrollbar-width:none;padding:2px}.theme{flex:1 0 136px}.theme small{font-size:11px}');
    await trade();
  },
  async alerts() {
    const { playToneInPage, gradeTone } = await import('../../src/common/tones.js');
    answers['ronote:play'] = ({ sound }) => ({ ok: playToneInPage(sound, mem.settings.volume) });
    answers['ronote:test'] = () => ({ ok: playToneInPage(gradeTone(5, mem.settings.gradeSound, mem.settings.sounds.inbound), mem.settings.volume) });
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
    const [roli, { INBOUND }, v3, v1, thumbs] = await Promise.all([import('../../src/common/roli.js'), import('./demo-offers.js'),
      json('rolimons-v3-itemdetails.json'), json('rolimons-itemdetails.json'), json('thumbs.json')]);
    const byName = new Map(Object.entries(roli.mergeSources(roli.parseItems(v3), roli.parseItems(v1)).assets).map(([id, e]) => { const r = roli.readEntry(e); return [r.name.trim(), { id, ...r }]; }));
    const t = INBOUND[0], sum = (l, k) => l.reduce((s, i) => s + i[k], 0);
    const sides = ['give', 'get'].map(role => {
      const items = t[role].map(n => byName.get(n)).map(i => ({ id: i.id, name: i.name, rap: i.rap, value: i.value ?? i.rap, projected: !!i.projected }));
      return { role, robux: 0, rap: sum(items, 'rap'), value: sum(items, 'value'), items };
    });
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
    document.body.insertAdjacentHTML('afterbegin', `<div id="item-details-limited-inventory-container"><div class="item-details-limited-inventory">${'<div class="item-details-limited-inventory-row"></div>'.repeat(11)}</div></div>`);
    history.replaceState(null, '', '/catalog/19027209/Perfectly-Legitimate-Business-Hat');
    globalThis.chrome = mock;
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
