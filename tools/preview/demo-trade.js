/**
 * La page de trades simulée de la démo publique (demo-trade.html).
 *
 * Mêmes joueurs et mêmes trades reçus que le popup de démonstration (popup.js, promo=1), vraies cotes et vraies
 * vignettes des fixtures. Seul le service worker est simulé : le lecteur de page, l'analyse, le bandeau et les
 * badges sont les vrais scripts de RoNote.
 */
const ROOT = new URL('../../', location.href).href;   // lu avant que l'adresse ne devienne /trades
const roli = await import('../../src/common/roli.js');
const { pageDetail, analyzePage, findByName } = await import('../../src/common/page-trade.js');
const { resolveItem } = await import('../../src/common/analysis.js');
const json = (p) => fetch(ROOT + 'tools/fixtures/' + p).then(r => r.json());
const [rawV3, rawV1, thumbs] = await Promise.all([
  json('rolimons-v3-itemdetails.json'), json('rolimons-itemdetails.json'), json('thumbs.json')]);
const catalog = { ...roli.mergeSources(roli.parseItems(rawV3), roli.parseItems(rawV1)), ratio: 1.6, changes: {}, ready: true, ts: Date.now(), stale: false };

const byName = new Map(Object.entries(catalog.assets).map(([id, e]) => [roli.readEntry(e).name, id]));
const item = (name, id = byName.get(name)) => {
  const r = id && catalog.assets[id] ? roli.readEntry(catalog.assets[id]) : null;
  if (!r) throw new Error('demo item missing from the catalogue: ' + name);
  return { id, name, rap: r.rap };
};
const ME = 1234567890;
const TRADES = [
  { id: 9001, who: [26, 'ValkFlipper'], ago: '3 min ago', give: ['Supa Fly Cap', '8-Bit Royal Crown', 'Golden Crown'], get: ['Scissors'], robux: 0 },
  { id: 9002, who: [24, 'midnight_rap'], ago: '42 min ago', give: ['Black Iron Horns'], get: ["Jester's Cap"], robux: 0 },
  { id: 9003, who: [21, 'QuietSwapper'], ago: '2 h ago', give: ['Adurite Antlers'], get: ['Bucket'], robux: 5000 }
].map(t => ({ ...t, give: t.give.map(n => item(n)), get: t.get.map(n => item(n)) }));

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
  rows.innerHTML = TRADES.map(x => `<div class="trade-row${x === t ? ' selected' : ''}" tradeid="${x.id}"><img alt="" src="${esc(thumbs['u' + x.who[0]] || '')}">
    <div class="trade-row-details"><div class="text-lead">${x.who[1]}</div><span class="text-label">Open</span><span class="trade-sent-date">${x.ago}</span></div></div>`).join('');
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
  if (act === 'counter') { note.textContent = 'Simulated page: on Roblox, this would open the counter-offer.'; return; }
  // Accepter ou refuser : le trade quitte la liste, et la page qui embarque la démo en fait une notification.
  TRADES.splice(TRADES.indexOf(t), 1);
  show(TRADES[0] || null);
  note.textContent = `Simulated: trade with ${t.who[1]} ${act === 'accept' ? 'accepted' : 'declined'}. Nothing was sent to Roblox.`;
  if (parent !== window) parent.postMessage({ ronoteDemo: { event: { type: act, who: t.who[1], face: thumbs['u' + t.who[0]] || null,
    delta: rap(t.get) + Math.floor(t.robux * .7) - rap(t.give), unit: 'RAP' } } }, location.origin);
}, true);

globalThis.chrome = { runtime: { id: 'demo', getURL: path => ROOT + 'src/' + path, sendMessage: async (msg) => {
  const { type, page, items } = msg || {};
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
for (const file of ['tradedom.js', 'projected-badge.js', 'delta-banner.js', 'trade-delta.js']) {
  await new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = ROOT + 'src/content/' + file; s.onload = resolve; s.onerror = reject; document.head.append(s); });
}
