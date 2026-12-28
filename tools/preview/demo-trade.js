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
// Les scripts de RoNote attendent 120 à 300 ms avant de redessiner : utile sur la vraie page, lourde ; ici tout doit suivre le clic.
const wait = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => wait(fn, ms >= 100 && ms <= 300 ? 24 : ms, ...a);
const START = new URLSearchParams(location.search).get('start') || '';
const tell = (o) => parent !== window && parent.postMessage({ ronoteDemo: o }, location.origin);
// Le faux service worker, posé avant les modules de RoNote (shim.js le lit en se chargeant) ; ses réponses sont plus bas.
const mock = globalThis.browser = globalThis.chrome = { storage: { local: { get: async () => ({}), set: async () => {} } }, runtime: { id: 'demo', getURL: path => ROOT + 'src/' + path } };
const { resolveItem } = await import('../../src/common/analysis.js');
const { pageDetail, analyzePage, findByName } = await import('../../src/common/page-trade.js');
const { INBOUND, OUTBOUND, COMPLETED, PARTNERS } = await import('./demo-offers.js');
const { catalogue, judge, weigh, notice: written, rap } = await import('./demo-notice.js');
const { pages } = await import('./demo-pages.js');
const { catalog, thumbs, item, trade: read } = await catalogue(p => fetch(ROOT + 'tools/fixtures/' + p).then(r => r.json()));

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
  tab = name; if (app.hidden || !drop.hidden) leave();
  chips.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === name));
  history.replaceState(null, '', '/trades?tab=' + name);
  const list = LISTS[TABS[name]];
  rows.innerHTML = list.map(row).join(''); rows.scrollTop = 0;
  show(t || list[0]);
}

/* ---- D'une page de Roblox à l'autre : les trades, le profil d'un joueur, la page d'un objet, la fenêtre d'envoi ---- */
const app = document.getElementById('trades-web-app'), other = document.getElementById('autre'), search = document.getElementById('navbar-search-input'), drop = document.getElementById('choix');
const SENT = Array.from({ length: 24 }, (_, i) => Date.now() - (i + 1) * 31e5), hear = [];
const more = pages({ catalog, thumbs, item, card, line, tell, send: offerSent });
function leave() { closeSearch(true); note.textContent = ''; other.innerHTML = ''; other.onclick = other.oninput = other.onkeydown = null; other.hidden = true; app.hidden = false; }
/** Ouvre une adresse de Roblox dans la démo ; `false` si elle n'y existe pas. */
function visit(url) {
  const [, user, page] = /\/users\/(\d+)\/(profile|trade)\b/.exec(url) || [], thing = /\/(?:catalog|item)\/(\d+)/.exec(url)?.[1];
  if (user ? !more.player(user) : !more.known(thing)) return false;
  leave(); app.hidden = true; other.hidden = false; scrollTo(0, 0);
  history.replaceState(null, '', user ? `/users/${user}/${page}` : `/catalog/${thing}/x`);
  if (page === 'trade') { more.compose(other, Number(user)); say('Click an item on each side: RoNote weighs the trade as you build it.'); }
  else other.innerHTML = user ? more.profile(Number(user)) : more.catalogue(thing);
  other.firstElementChild.animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
  globalThis.RoNoteRoute?.recheck();
  return true;
}
/** Le trade composé part : il rejoint les envoyés, le compteur avance, et le joueur répond comme un vrai (il refuse ce qui lui coûte plus de 10 %). */
function offerSent(o) {
  const t = { id: nextId++, date: day(0), status: 'Open', ...o }, robux = o.robux - o.robuxMine;
  LISTS.outbound.unshift(t); SENT.unshift(Date.now());
  hear.forEach(fn => fn({ state: { newValue: snapshot() } }, 'local'));
  open('Outbound', t); say(`Trade sent to ${t.who[1]}. Watch for the answer.`);
  wait(async () => {
    if (!LISTS.outbound.includes(t)) return;
    const analysis = weigh({ ...t, robux }, catalog), yes = !(analysis.pctMain > 10);
    move(t, 'outbound', yes ? 'completed' : 'inactive', yes ? 'Completed' : 'Declined');
    if (!app.hidden && tab === 'Outbound') open('Outbound');
    tell({ event: { type: yes ? 'accepted' : 'declined', who: t.who[1], face: thumbs['u' + t.who[0]] || null, notice: await written({ kind: yes ? 'outbound_accepted' : 'outbound_declined', tradeId: t.id, who: t.who[1], analysis }) } });
  }, 6500);
}
/** Un lien suivi : dans la démo s'il y a sa page ; un objet chez Rolimon's s'ouvre pour de vrai (il existe) ; le reste, on le dit. */
function follow(e, url) {
  if (/^https:\/\/www\.rolimons\.com\/item\/\d+/.test(url)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (!visit(url)) say(/rolimons\.com/.test(url) ? "In the extension, this opens the player's Rolimon's page. The players here are made up." : 'This page is not part of the demo.');
}
// Les liens posés par RoNote sont dans des ombres fermées, et mèneraient à roblox.com : on les suit ici.
const attach = Element.prototype.attachShadow;
Element.prototype.attachShadow = function (o) {
  const root = attach.call(this, o), css = new CSSStyleSheet();
  css.replaceSync('[data-native]{display:none!important}.d[data-on][data-line]{flex-basis:var(--ligne,100%);margin-top:0}');   // « Roblox's list » (vente rapide) rouvrirait une liste qui n'existe pas ici
  root.adoptedStyleSheets = [css];
  root.addEventListener('click', (e) => { const el = e.target.closest('a[href],[data-go]'), a = el?.matches('[data-go=profile]') ? root.querySelector('a[data-go=profile]') : el; if (a?.href) follow(e, a.href); }, true);
  return root;
};

/* La recherche de Roblox : ses choix dès qu'on tape ; quand c'est le pseudo exact d'un joueur, RoNote met sa fiche en tête (search-user.js). */
const IN = [['Marketplace', '/catalog?Keyword='], ['Games', '/discover/?Keyword='], ['People', '/search/users?keyword='], ['Communities', '/search/communities?keyword=']];
let typing = 0;
const typed = () => search.dispatchEvent(new Event('input', { bubbles: true }));
function closeSearch(empty) { clearTimeout(typing); if (empty && search.value) { search.value = ''; typed(); } drop.hidden = true; }
function choices() {
  const q = esc(search.value.trim());
  drop.hidden = false;
  drop.querySelectorAll('.dans').forEach(x => x.remove());
  if (q) drop.insertAdjacentHTML('afterbegin', IN.map(([t, u]) => `<li class="dans"><a href="${u}${encodeURIComponent(search.value.trim())}"><b>${q}</b> in ${t}</a></li>`).join(''));
}
/** Écrit un pseudo lettre à lettre, comme une main. */
function write(name) { clearTimeout(typing); let n = 0; const next = () => { search.value = name.slice(0, ++n); typed(); if (n < name.length) typing = wait(next, 65); }; next(); }
search.addEventListener('input', choices);
search.addEventListener('focus', choices);
search.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSearch(true); search.blur(); } });
drop.querySelector('.essai').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) write(b.textContent); });
addEventListener('pointerdown', (e) => { clearTimeout(typing); if (!e.target.closest('.navbar-search')) closeSearch(false); }, true);

const pick = (e) => { const r = e.target.closest('.trade-row'); if (r) show(LISTS[TABS[tab]].find(t => String(t.id) === r.getAttribute('tradeid'))); };
chips.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(b.dataset.tab); });
rows.addEventListener('click', pick);
rows.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } });
// Page simulée : aucun lien ne quitte la démo, aucun bouton n'agit sur un vrai compte.
addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (a?.closest('#rows, .trade-request-window')) e.preventDefault();   // une ligne ouvre son trade, un objet de l'inventaire entre dans l'offre
  else if (a) { follow(e, a.href); return; }
  if (e.target.closest('[data-back]')) { open(tab, cur); return; }
  if (e.target.closest('[data-bulk]')) { tell({ nav: 'bulk' }); return; }
  if (e.target.closest('[data-off]')) { say('Simulated page: nothing here touches a real account.'); return; }
  const b = e.target.closest('.trade-buttons button');
  if (!b || !cur) return;
  const act = b.textContent.trim().toLowerCase(), t = cur;
  if (act === 'accept' || act === 'decline') { ask(act, t); return; }
  // « Counter » : l'éditeur de RoNote, dans le popup ; « Send again » (RoNote) ouvrirait une fenêtre de Roblox
  e.stopImmediatePropagation();
  if (act === 'counter' && tab === 'Inbound' && parent !== window) tell({ nav: 'counter', who: t.who[0] });
  else visit(`/users/${t.who[0]}/trade`);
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
  if (s?.go) { open('Inbound'); if (s.go === 'search') write('ValkFlipper'); else visit(s.go); return; }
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

const snapshot = () => ({ userId: ME, sentAt: { [ME]: Object.fromEntries(SENT.map((at, i) => [i, at])) },
  snapshot: Object.fromEntries(Object.entries(LISTS).map(([k, l]) => [k, l.map(t => ({ tradeId: t.id, partner: { name: t.who[1], displayName: t.who[1] } }))])) });
Object.assign(mock, { storage: { onChanged: { addListener(fn) { hear.push(fn); SHARED && SHARED.onChanged.addListener(fn); } }, local: { set: async () => {}, get: async (k) => { if (k === 'state') return { state: snapshot() }; const got = SHARED ? await SHARED.local.get(k) : {}; return k === 'settings' ? { ...got, settings: { ...got.settings, ...more.kept() } } : got; } } },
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
  if (more.answers[type]) return more.answers[type](msg);
  if (msg?.only) return more.sell(msg);
  if (!page) return {};   // réglages, premium, proof, chat chanceux : le visiteur n'est connecté à rien
  const detail = pageDetail(page, null);
  return { analysis: detail ? analyzePage(page, detail, catalog) : null };
} } });

open('Inbound');
for (const file of ['page-bg.js', 'list-look.js', 'tradedom.js', 'projected-badge.js', 'delta-banner.js', 'trade-flex.js', 'trade-delta.js', 'trade-list.js', 'send-quota.js', 'item-marks.js', 'search-user.js', 'profile-card.js', 'item-page.js', 'item-sell.js']) {
  await new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = ROOT + 'src/content/' + file; s.onload = resolve; s.onerror = reject; document.head.append(s); });
}
// `?start=search`, `/users/26/profile` ou `/catalog/19027209/x` : par où la démo commence.
{ const start = START; if (start === 'search') wait(() => write('ValkFlipper'), 450); else if (start) visit(start); }
