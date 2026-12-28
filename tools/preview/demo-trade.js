/**
 * La page de trades simulée de la démo publique (demo-trade.html) : ses quatre onglets, ses lignes, le trade ouvert, au modèle de Roblox.
 *
 * Mêmes joueurs et mêmes trades reçus que le popup de démonstration (popup.js, promo=1), vraies cotes et vraies
 * vignettes des fixtures. Seul le service worker est simulé : le lecteur de page, l'analyse, le bandeau et les
 * badges sont les vrais scripts de RoNote.
 */
const ROOT = new URL('../../', location.href).href;   // lu avant que l'adresse ne devienne /trades
// Dans un morceau du site (demo-extra.js), réglages et fond de page viennent du stockage du cadre parent : un thème choisi à côté s'applique ici.
const SHARED = parent !== window && parent.__ronoteMock?.storage;
const tell = (o) => parent !== window && parent.postMessage({ ronoteDemo: o }, location.origin);
// Le faux service worker, posé avant les modules de RoNote (shim.js le lit en se chargeant) ; ses réponses sont plus bas.
const mock = globalThis.chrome = { storage: { local: { get: async () => ({}), set: async () => {} } }, runtime: { id: 'demo', getURL: path => ROOT + 'src/' + path } };
const { resolveItem } = await import('../../src/common/analysis.js');
const { pageDetail, analyzePage, findByName } = await import('../../src/common/page-trade.js');
const { INBOUND, OUTBOUND, COMPLETED, PARTNERS } = await import('./demo-offers.js');
const { catalogue, judge, weigh, notice: written, rap } = await import('./demo-notice.js');
const { catalog, thumbs, trade: read } = await catalogue(p => fetch(ROOT + 'tools/fixtures/' + p).then(r => r.json()));

const ME = 1234567890;
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-US');
let nextId = 9001;
const trade = (t, date, status) => ({ id: nextId++, date, status, ...read(t) });
const done = ([give, get], i) => ({ who: PARTNERS[i % PARTNERS.length], give, get });
/** Les listes de Roblox, par le nom que RoNote leur donne ; accepter ou refuser fait passer un trade de l'une à l'autre. */
const LISTS = {
  inbound: INBOUND.map(t => trade(t, day(0), 'Open')), outbound: OUTBOUND.map(t => trade(t, day(0), 'Open')),
  completed: COMPLETED.map((t, i) => trade(done(t, i), day(-Math.ceil(i / 2)), 'Completed')),
  inactive: COMPLETED.slice(3, 8).map(([get, give], i) => trade(done([give, get], i + 2), day(-1 - i), i % 2 ? 'Expired' : 'Declined'))
};
const TABS = { Inbound: 'inbound', Outbound: 'outbound', Completed: 'completed', Inactive: 'inactive' };
const fmt = n => n.toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const card = (i) => `<li class="list-item item-card trade-item-card"><div class="item-card-container"><a class="item-card-link" href="/catalog/${i.id}/x">
  <div class="item-card-thumb-container"><span class="thumbnail-2d-container" thumbnail-target-id="${i.id}"><img alt="" src="${esc(thumbs[i.id] || '')}"></span><span class="limited-icon-container"><svg width="16" height="16" viewBox="0 0 16 16" fill="#fff" aria-hidden="true"><path d="M8 1c.7 4.300 2.700 6.300 7 7-4.300.7-6.300 2.700-7 7-.7-4.300-2.700-6.300-7-7 4.300-.7 6.300-2.700 7-7z"/></svg></span></div>
  <div class="item-card-caption"><div class="item-card-name">${esc(i.name)}</div>
  <div class="item-card-price"><span class="icon-robux-16x16"></span><span class="text-robux">${fmt(i.rap)}</span></div></div></a></div></li>`;
const line = (label, n) => `<div class="robux-line"><span class="text-lead">${label}</span><span class="robux-line-amount"><span class="icon-robux-16x16"></span><span class="text-robux-lg robux-line-value">${fmt(n)}</span></span></div>`;
const offer = (id, title, list, robux = 0) => `<div class="trade-list-detail-offer" id="${id}">
  <h3 class="trade-list-detail-offer-header">${title}</h3><ul class="hlist item-cards">${list.map(card).join('')}</ul>
  <div class="robux-lines">${robux ? line('Robux Offered (After 30% fee):', Math.floor(robux * .7)) : ''}${line('Total Value:', rap(list) + robux)}</div></div>`;

const rows = document.getElementById('rows'), stage = document.getElementById('stage'), note = document.getElementById('note'), chips = document.getElementById('chips');
document.getElementById('me-face').src = thumbs['u' + ME] || '';
const TITLES = { completed: ['Items you gave', 'Items you received'], inactive: ['Items you would have given', 'Items you would have received'] };
let tab = 'Inbound', cur = null, fades = 0;
const say = (text) => { note.textContent = text; clearTimeout(fades); fades = setTimeout(() => { note.textContent = ''; }, 4500); };
const row = (t) => `<div class="trade-row" tradeid="${t.id}" tabindex="0" role="button"><div class="trade-row-divider"></div><div class="trade-row-container"><div class="trade-row-details"><div>
  <div class="avatar avatar-headshot avatar-headshot-sm"><a class="avatar-card-link" href="/users/${t.who[0]}/profile" tabindex="-1"><span class="thumbnail-2d-container avatar-card-image"><img alt="" src="${esc(thumbs['u' + t.who[0]] || '')}"></span></a></div>
  <div class="text-lead"><span class="element">${t.who[1]}</span></div><div class="text-date-hint">${t.status}</div>
  <span class="font-caption-body text-date-hint text trade-sent-date">${t.date}</span></div></div></div></div>`;
/** Ouvre un trade. Les lignes restent en place (seule la choisie change) : la colonne d'écarts de RoNote n'a pas à être reposée. */
function show(t) {
  cur = t || null;
  rows.querySelectorAll('.trade-row').forEach(r => r.classList.toggle('selected', r.getAttribute('tradeid') === String(t?.id)));
  if (!t) { stage.innerHTML = '<p class="text-label" style="padding-top:28px">No trades here. Reload the page to start again.</p>'; return; }
  const kind = TABS[tab], [give, get] = TITLES[kind] || ['Items you will give', 'Items you will receive'];
  const buttons = { inbound: ['Accept', 'Counter', 'Decline'], outbound: ['Counter', 'Decline'] }[kind] || [];
  stage.innerHTML = `<h2 class="trades-header-nowrap font-title"><a class="paired-name" href="/users/${t.who[0]}/profile">Trade with <span class="element">${t.who[1]}</span> <span class="connector">@</span><span class="element">${t.who[1].toLowerCase()}</span></a></h2>
    ${buttons.length ? `<div class="text-label">Expires on ${day(5)}</div>` : ''}
    <div>${offer('give-offer', give, t.give)}${offer('get-offer', get, t.get, t.robux)}</div>
    <div class="trade-buttons">${buttons.map(b => `<button type="button"${b === 'Accept' ? ' class="primary"' : ''}>${b}</button>`).join('')}</div>`;
}
/** L'onglet est dans l'adresse, comme sur Roblox : c'est là que les scripts de RoNote le lisent. */
function open(name, t) {
  tab = name;
  chips.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === name));
  history.replaceState(null, '', '/trades?tab=' + name);
  const list = LISTS[TABS[name]];
  rows.innerHTML = list.map(row).join(''); rows.scrollTop = 0;
  show(t || list[0]);
}
const pick = (e) => { const r = e.target.closest('.trade-row'); if (r) show(LISTS[TABS[tab]].find(t => String(t.id) === r.getAttribute('tradeid'))); };
chips.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(b.dataset.tab); });
rows.addEventListener('click', pick);
rows.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } });
// Page simulée : aucun lien ne quitte la démo, aucun bouton n'agit sur un vrai compte.
addEventListener('click', (e) => {
  if (e.target.closest('a[href]')) e.preventDefault();
  const b = e.target.closest('.trade-buttons button');
  if (!b || !cur) return;
  const act = b.textContent.trim().toLowerCase(), t = cur;
  if (act === 'accept' || act === 'decline') { ask(act, t); return; }
  // « Counter » : l'éditeur de RoNote, dans le popup ; « Send again » (RoNote) ouvrirait une fenêtre de Roblox
  e.stopImmediatePropagation();
  if (act === 'counter' && tab === 'Inbound' && parent !== window) tell({ nav: 'counter', who: t.who[0] });
  else say(`Simulated page: on Roblox, this opens a new trade with ${t.who[1]}.`);
}, true);

/** La question de Roblox avant d'accepter ou de refuser. Échap, la croix et « Cancel » ne font rien. */
const box = document.getElementById('ask');
const ASK = { accept: ['Accept Request', 'Are you sure you want to accept this trade?', 'Accept', 'Items may be held for up to 2 days after trading.'],
  decline: ['Decline Request', 'Are you sure you want to decline this trade?', 'Decline', ''] };
function ask(act, t) {
  const [title, body, yes, foot] = ASK[act];
  box.innerHTML = `<button type="button" class="x" data-no aria-label="Close"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <h2 id="ask-t">${title}</h2><p>${body}</p><div class="duo"><button type="button" class="primary" data-yes>${yes}</button><button type="button" data-no>Cancel</button></div>${foot ? `<small>${foot}</small>` : ''}`;
  box.onclick = (e) => {
    if (e.target === box || e.target.closest('[data-no]')) box.close();   // le fond compte comme la croix
    else if (e.target.closest('[data-yes]')) { box.close(); settle(act, t); }
  };
  box.showModal(); box.focus();   // pas d'anneau sur la croix à l'ouverture
}
const move = (t, from, to, status) => { LISTS[from].splice(LISTS[from].indexOf(t), 1); const moved = { ...t, date: day(0), status }; LISTS[to].unshift(moved); return moved; };
/** Accepté ou refusé : le trade change de liste ; accepté, RoNote en fait une notification, que la page qui embarque la démo affiche. */
async function settle(act, t) {
  const yes = act === 'accept', from = TABS[tab];
  if (!LISTS[from].includes(t)) return;
  const moved = move(t, from, yes ? 'completed' : 'inactive', yes ? 'Completed' : 'Declined');
  rows.querySelector(`[tradeid="${t.id}"]`)?.remove();
  show(LISTS[from][0]);
  say(yes ? 'Successfully accepted. The trade is now being processed by our system.' : 'Successfully declined trade.');
  if (yes) tell({ event: { type: act, who: t.who[1], face: thumbs['u' + t.who[0]] || null, notice: await written({ kind: 'completed', tradeId: t.id, who: t.who[1], analysis: weigh(moved, catalog) }) } });
}
/** Une notification cliquée ailleurs dans la page : le trade dont elle parle, dans la liste où il est arrivé. */
const WAY = { accept: ['inbound', 'Completed'], accepted: ['outbound', 'Completed'], declined: ['outbound', 'Inactive'], received: [null, 'Inbound'] };
addEventListener('message', (e) => {
  const s = e.source === parent && e.origin === location.origin && e.data?.ronoteDemo?.show;
  if (!s || !Object.hasOwn(WAY, s.type)) return;
  const [from, to] = WAY[s.type], same = t => t.who[1] === s.who, t = from && LISTS[from].find(same);
  if (t) move(t, from, TABS[to], to === 'Completed' ? 'Completed' : 'Declined');
  // Une offre annoncée (demo-extra.js, alerts) qui n'est pas dans la liste y arrive, comme sur Roblox.
  const names = (l) => l.map(i => i.name || i).join(), o = s.type === 'received' && s.offer;
  const there = (x) => same(x) && (!o || (names(x.give) === names(o.give) && names(x.get) === names(o.get)));
  if (o && !LISTS.inbound.some(there)) LISTS.inbound.unshift(trade(o, day(0), 'Open'));
  box.close();
  open(to, LISTS[TABS[to]].find(there));
});

const snapshot = () => ({ userId: ME, sentAt: { [ME]: Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i, Date.now() - (i + 1) * 31e5])) },
  snapshot: Object.fromEntries(Object.entries(LISTS).map(([k, l]) => [k, l.map(t => ({ tradeId: t.id, partner: { name: t.who[1], displayName: t.who[1] } }))])) });
Object.assign(mock, { storage: { onChanged: SHARED ? SHARED.onChanged : { addListener() {} }, local: { set: async () => {}, get: async (k) => (k === 'state' ? { state: snapshot() } : SHARED ? SHARED.local.get(k) : {}) } },
  runtime: { id: 'demo', getURL: path => ROOT + 'src/' + path, sendMessage: async (msg) => {
  const { type, page, items } = msg || {};
  if (type === 'ronote:hydrate') return { cards: Object.values(LISTS).flat().filter(t => msg.ids.includes(t.id)).map(t => ({ tradeId: t.id, analysis: judge(t, catalog) })) };
  if (type === 'ronote:flex-open') {   // le trophée d'un trade terminé : le Studio s'ouvre dans la page qui embarque la démo
    if (parent !== window) tell({ nav: 'flex', job: msg.job }); else say('In the extension, this opens the Trade Flex studio.');
    return { ok: true };
  }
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
} } });

open('Inbound');
for (const file of ['page-bg.js', 'list-look.js', 'tradedom.js', 'projected-badge.js', 'delta-banner.js', 'trade-flex.js', 'trade-delta.js', 'trade-list.js', 'send-quota.js']) {
  await new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = ROOT + 'src/content/' + file; s.onload = resolve; s.onerror = reject; document.head.append(s); });
}
