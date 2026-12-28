/**
 * La page de trades simulée de la démo publique (demo-trade.html).
 *
 * Mêmes joueurs et mêmes trades reçus que le popup de démonstration (popup.js, promo=1), vraies cotes et vraies
 * vignettes des fixtures. Seul le service worker est simulé : le lecteur de page, l'analyse, le bandeau et les
 * badges sont les vrais scripts de RoNote.
 */
const ROOT = new URL('../../', location.href).href;   // lu avant que l'adresse ne devienne /trades
// `?seul=1` (demo-extra.js) : ni barre ni boutons, la page dit sa hauteur, et la liste reçoit elle aussi sa colonne d'écarts. Réglages et
// fond de page viennent du stockage du cadre parent : un thème choisi à côté s'applique ici.
const ALONE = new URLSearchParams(location.search).has('seul') && parent !== window && parent.__ronoteMock;
const roli = await import('../../src/common/roli.js');
const { pageDetail, analyzePage, findByName } = await import('../../src/common/page-trade.js');
const { resolveItem } = await import('../../src/common/analysis.js');
const { INBOUND } = await import('./demo-offers.js');
const json = (p) => fetch(ROOT + 'tools/fixtures/' + p).then(r => r.json());
const [rawV3, rawV1, thumbs] = await Promise.all([
  json('rolimons-v3-itemdetails.json'), json('rolimons-itemdetails.json'), json('thumbs.json')]);
const catalog = { ...roli.mergeSources(roli.parseItems(rawV3), roli.parseItems(rawV1)), ratio: 1.6, changes: {}, ready: true, ts: Date.now(), stale: false };

const byName = new Map(Object.entries(catalog.assets).map(([id, e]) => [roli.readEntry(e).name.trim(), id]));
const item = (name, id = byName.get(name)) => {
  const r = id && catalog.assets[id] ? roli.readEntry(catalog.assets[id]) : null;
  if (!r) throw new Error('demo item missing from the catalogue: ' + name);
  return { id, name, rap: r.rap };
};
const ME = 1234567890;
const TRADES = INBOUND.map((t, k) => ({ ...t, id: 9001 + k, robux: t.robux || 0, ago: t.minutes < 60 ? t.minutes + ' min ago' : Math.floor(t.minutes / 60) + ' h ago', give: t.give.map(n => item(n)), get: t.get.map(n => item(n)) }));

const fmt = n => n.toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const card = (i) => `<li><div class="item-card-container"><a class="item-card-link" href="/catalog/${i.id}/x">
  <div class="item-card-thumb-container"><span class="thumbnail-2d-container" thumbnail-target-id="${i.id}"><img alt="" src="${esc(thumbs[i.id] || '')}"></span></div>
  <div class="item-card-caption"><div class="item-card-name">${esc(i.name)}</div>
  <div class="item-card-price"><span class="icon-robux-16x16"></span><span class="text-robux">${fmt(i.rap)}</span></div></div></a></div></li>`;
const line = (label, n) => `<div class="robux-line"><span class="text-lead">${label}</span><span class="robux-line-amount"><span class="icon-robux-16x16"></span><span class="text-robux-lg robux-line-value">${fmt(n)}</span></span></div>`;
const rap = list => list.reduce((s, i) => s + i.rap, 0);
const offer = (id, title, list, robux = 0) => `<div class="trade-list-detail-offer" id="${id}">
  <div class="trade-list-detail-offer-header"><h3>${title}</h3></div><ul class="hlist">${list.map(card).join('')}</ul>
  <div class="robux-lines">${robux ? line('Robux Offered (After 30% fee):', Math.floor(robux * .7)) : ''}${line('Total Value:', rap(list) + robux)}</div></div>`;

const rows = document.getElementById('rows'), stage = document.getElementById('stage'), note = document.getElementById('note');
document.getElementById('me-face').src = thumbs['u' + ME] || '';
let cur = null;
function show(t) {
  cur = t;
  if (!t) { rows.innerHTML = ''; stage.innerHTML = '<p class="text-label">No open trades left. Reload the page to start again.</p>'; return; }
  rows.innerHTML = TRADES.map(x => `<div class="trade-row${x === t ? ' selected' : ''}" tradeid="${x.id}">${ALONE ? `<a href="/users/${x.who[0]}/profile">` : ''}<img alt="" src="${esc(thumbs['u' + x.who[0]] || '')}">${ALONE ? '</a>' : ''}
    <div class="trade-row-details"><div class="text-lead">${x.who[1]}</div><span class="text-label">Open</span><span class="trade-sent-date">${ALONE ? new Date().toLocaleDateString('en-US') : x.ago}</span></div></div>`).join('');
  stage.innerHTML = `<div class="trades-header-nowrap"><h3 class="paired-name"><span>Trade with</span> <span>${t.who[1]}</span> <span>@${t.who[1].toLowerCase()}</span></h3></div>
    <div class="trade-offer-divider"></div>${offer('give-offer', 'Items you will give', t.give)}
    <div class="trade-offer-divider"></div>${offer('get-offer', 'Items you will receive', t.get, t.robux)}`;
  note.textContent = '';
}
rows.addEventListener('click', (e) => { const r = e.target.closest('.trade-row'); if (r) show(TRADES.find(t => String(t.id) === r.getAttribute('tradeid'))); });
// Page simulée : aucun lien ne quitte la démo, aucun bouton n'agit sur un vrai compte.
addEventListener('click', (e) => {
  if (e.target.closest('a[href]')) e.preventDefault();
  const b = e.target.closest('.trade-buttons button');
  if (!b || !cur) return;
  const act = b.textContent.trim().toLowerCase(), t = cur;
  if (act === 'counter' && parent !== window) { parent.postMessage({ ronoteDemo: { nav: 'counter', who: t.who[0] } }, location.origin); return; }   // l'éditeur de RoNote, dans le popup
  if (act === 'counter') { note.textContent = 'Simulated page: on Roblox, this would open the counter-offer.'; return; }
  // Accepter ou refuser : le trade quitte la liste, et la page qui embarque la démo en fait une notification.
  TRADES.splice(TRADES.indexOf(t), 1);
  show(TRADES[0] || null);
  note.textContent = `Simulated: trade with ${t.who[1]} ${act === 'accept' ? 'accepted' : 'declined'}. Nothing was sent to Roblox.`;
  if (parent !== window) parent.postMessage({ ronoteDemo: { event: { type: act, who: t.who[1], face: thumbs['u' + t.who[0]] || null,
    delta: rap(t.get) + Math.floor(t.robux * .7) - rap(t.give), unit: 'RAP' } } }, location.origin);
}, true);

/** Un trade de la liste, évalué comme le popup le ferait. */
const evaluated = (t) => {
  const side = (role, list, robux) => ({ role, robux, rapTotal: rap(list) + Math.floor(robux * .7), robuxNet: false, items: list.map(i => ({ assetId: Number(i.id), name: i.name, rap: i.rap })) });
  const page = { sides: [side('give', t.give, 0), side('get', t.get, t.robux)] };
  return { tradeId: t.id, analysis: analyzePage(page, pageDetail(page, null), catalog) };
};
globalThis.chrome = { ...(ALONE && { storage: { onChanged: ALONE.storage.onChanged, local: { set: async () => {}, get: async (k) => (k === 'state'
  ? { state: { snapshot: { inbound: TRADES.map(t => ({ tradeId: t.id, partner: { name: t.who[1], displayName: t.who[1] } })) } } } : ALONE.storage.local.get(k)) } } }),
  runtime: { id: 'demo', getURL: path => ROOT + 'src/' + path, sendMessage: async (msg) => {
  const { type, page, items } = msg || {};
  if (type === 'ronote:hydrate') return { cards: TRADES.filter(t => msg.ids.includes(t.id)).map(evaluated) };
  if (type === 'ronote:item-values') {
    return { ready: true, items: items.map(i => {
      let ids = { assetId: i.assetId, bundleId: i.bundleId };
      if (!ids.assetId && !ids.bundleId) for (const n of (i.names?.length ? i.names : [i.name])) { const h = findByName(n, catalog); if (h) { ids = h; break; } }
      if (!ids.assetId && !ids.bundleId) return { key: i.key, known: false };
      const it = resolveItem({ ...ids, recentAveragePrice: i.rap || 0 }, catalog);
      return { key: i.key, known: true, value: !it.noValue && !it.unknown ? it.value : null, projected: !!it.projected };
    }) };
  }
  if (!page) return {};   // réglages, premium, proof, chat chanceux : le visiteur n'est connecté à rien
  const detail = pageDetail(page, null);
  return { analysis: detail ? analyzePage(page, detail, catalog) : null };
} } };

show(TRADES[0]);
history.replaceState(null, '', '/trades?demo');
for (const file of [...(ALONE ? ['page-bg.js', 'list-look.js'] : []), 'tradedom.js', 'projected-badge.js', 'delta-banner.js', 'trade-delta.js', ...(ALONE ? ['trade-list.js'] : [])]) {
  await new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = ROOT + 'src/content/' + file; s.onload = resolve; s.onerror = reject; document.head.append(s); });
}
if (ALONE) {
  document.documentElement.classList.add('seul');
  new ResizeObserver(() => parent.postMessage({ hauteur: Math.ceil(document.querySelector('main').getBoundingClientRect().height) }, location.origin)).observe(document.querySelector('main'));
}
