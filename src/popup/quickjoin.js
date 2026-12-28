/**
 * ==========================================================================
 *  JEUX FAVORIS (refaits le 29 déc.)
 * --------------------------------------------------------------------------
 *  Sur le rail : un jeu = sa vignette ; plusieurs = un carré de mini-vignettes. Sous 400 px, dans le pied : les trois
 *  premiers. Le carré (ou le « + ») ouvre la fenêtre : chercher un jeu par son nom ou coller son lien, ajouter celui de
 *  l'onglet ouvert ou un favori de Roblox, ranger en glissant, lancer, retirer.
 *  Un clic sur un jeu ouvre sa page et le lance une fois (content/hook.js, `?rnplay=`), comme son bouton Play.
 *
 *  La fenêtre est posée sur <body>, pas dans le rail : son verre ou sa découpe la coupait (invisible en Glass).
 * ==========================================================================
 */
import { B } from '../common/shim.js';
import { t } from '../common/i18n.js';
import { ic } from '../common/icons.js';
import { escapeHtml, fmtNum } from '../common/utils.js';
import { send, REDUCED_MOTION } from '../common/ui.js';
import { QUICK_MAX } from '../common/defaults.js';

const FOOT_MAX = 3;

/** Un ID de place depuis un lien de jeu Roblox ou un nombre tapé tel quel. */
export function placeIdOf(text) {
  const s = String(text || '').trim();
  const m = /roblox\.com\/(?:[a-z-]+\/)?games\/(\d+)/i.exec(s) || /placeId=(\d+)/i.exec(s) || /^(\d{3,})$/.exec(s);
  return m ? Number(m[1]) : 0;
}

/** La liste avec le nom et l'image que Roblox vient de donner. Rien de neuf : la même liste, sans écriture à faire. */
export function refreshed(list, fresh) {
  const by = new Map((fresh || []).map(g => [Number(g.placeId), g]));
  let changed = false;
  const out = list.map((g) => {
    const f = by.get(Number(g.placeId));
    if (!f) return g;
    const n = { ...g, universeId: f.universeId || g.universeId, name: String(f.name || g.name || '').slice(0, 60), thumb: f.thumb || g.thumb };
    if (['universeId', 'name', 'thumb'].every(k => n[k] === g[k])) return g;
    changed = true;
    return n;
  });
  return changed ? out : list;
}

export const sameGame = (a, b) => Number(a.placeId) === Number(b.placeId) || (!!a.universeId && Number(a.universeId) === Number(b.universeId));

let foot = null, rail = null, getSettings = null, lastSig = '';
const listNow = () => (getSettings()?.quickJoins || []).slice(0, QUICK_MAX);
const nameOf = (g) => g.name || '#' + g.placeId;
const ask = (msg) => send({ type: 'ronote:games', ...msg }).then(r => (Array.isArray(r?.games) ? r.games : null), () => null);

/** L'icône posée sur ses initiales : une image absente ou périmée les laisse voir (onArtError). */
const art = (g) => `<b>${escapeHtml([...nameOf(g).replace(/[^\p{L}\p{N}]/gu, '')].slice(0, 2).join('') || '?')}</b>${g.thumb ? `<img src="${escapeHtml(g.thumb)}" alt="" draggable="false">` : ''}`;
const slot = (g, cls = '') => `<button class="qj-slot ${cls}" data-qj-play="${Number(g.placeId)}" title="${escapeHtml(t('Rejoindre {name}', { name: nameOf(g) }))}" aria-label="${escapeHtml(t('Rejoindre {name}', { name: nameOf(g) }))}">${art(g)}</button>`;

function opener(cls, inner, tip) {
  const label = escapeHtml(t(tip || 'Jeux favoris'));
  return `<button class="${cls}" data-qj-open title="${label}" aria-label="${label}" aria-haspopup="dialog" aria-expanded="${!!pane}">${inner}</button>`;
}

function drawHeads(list) {
  const plus = (cls) => opener(cls, ic('plus'), list.length ? '' : 'Ajouter un jeu à rejoindre en un clic');
  foot.innerHTML = list.slice(0, FOOT_MAX).map(g => slot(g)).join('') + plus('qj-slot add');
  if (!rail) return;
  const minis = list.length > 4 ? 3 : 4;
  rail.innerHTML = !list.length ? plus('qj-slot add qj-solo')
    : list.length === 1 ? `<span class="qj-wrap">${slot(list[0], 'qj-solo')}${plus('qj-more')}</span>`
      : opener('qj-folder', list.slice(0, minis).map(g => `<i>${art(g)}</i>`).join('') + (list.length > minis ? `<i>+${list.length - minis}</i>` : ''));
}

/** Redessine le rail et le pied si la liste a changé. `settingsOf()` rend les réglages à jour. */
export function renderQuickJoins(el, settingsOf, railEl = null) {
  foot = el; getSettings = settingsOf; rail = railEl || rail;
  for (const host of [foot, rail]) if (host && !host.dataset.bound) {
    host.dataset.bound = '1';
    host.addEventListener('click', onClick);
    host.addEventListener('error', onArtError, true);
  }
  const list = listNow(), sig = JSON.stringify(list);
  if (sig === lastSig && foot.childElementCount) return;
  lastSig = sig;
  drawHeads(list);
  paint();
  if (list.some(g => !g.thumb)) refresh();   // les jeux d'office arrivent sans image
}

/* Les images de Roblox finissent par changer d'adresse : les initiales, et une relecture. */
function onArtError(e) {
  if (e.target.tagName !== 'IMG') return;
  e.target.remove();
  refresh();
}

/** Nom, image et joueurs en jeu, relus d'un seul message : une minute au moins entre deux lectures. */
const playing = new Map();
let readAt = 0;
async function refresh() {
  if (Date.now() - readAt < 60e3) return;
  readAt = Date.now();
  const fresh = await ask({ list: listNow().map(({ placeId, universeId }) => ({ placeId, universeId })) });
  if (!fresh) return;
  for (const g of fresh) playing.set(g.placeId, g.playing);
  // Sur la liste du moment : un jeu ajouté ou retiré pendant la lecture n'est pas écrasé.
  const now = listNow(), next = refreshed(now, fresh);
  if (next !== now) save(next); else paint();
}

/** Affiché tout de suite, puis enregistré ; refusé, l'ancienne liste revient. */
async function save(list) {
  const before = listNow(), settings = getSettings();
  settings.quickJoins = list;
  renderQuickJoins(foot, getSettings);
  const res = await send({ type: 'ronote:settings', patch: { quickJoins: list } }).catch(() => null);
  if (res?.settings) return;
  getSettings().quickJoins = before;
  renderQuickJoins(foot, getSettings);
  say(escapeHtml(t('RoNote ne répond pas')));
}

/* ------------------------------ la fenêtre ------------------------------ */

let pane = null, query = '', results = null, here = null, favs = null, seq = 0, typing = 0, sayTimer = 0, undo = null, drag = null, dragged = false;
const pool = new Map();   // les jeux proposés à l'écran, par place : ce qu'un clic sur « + » enregistre
const $ = (sel) => pane.querySelector(sel);

const live = (g) => { const n = playing.get(Number(g.placeId)) ?? g.playing; return n === undefined ? '' : `<small class="qj-live">${escapeHtml(t('{n} en jeu', { n: fmtNum(n) }))}</small>`; };

function rowHtml(g, list) {
  pool.set(Number(g.placeId), g);
  const on = list.some(x => sameGame(x, g)), name = nameOf(g);
  return `<button class="qj-row" data-qj-toggle="${Number(g.placeId)}" aria-pressed="${on}" title="${escapeHtml(t(on ? 'Retirer {name}' : 'Ajouter {name}', { name }))}">
    <i class="qj-art">${art(g)}</i><span><b>${escapeHtml(name)}</b>${live(g)}</span><em>${ic(on ? 'check' : 'plus')}</em></button>`;
}
function cellHtml(g) {
  const name = nameOf(g), id = Number(g.placeId);
  return `<div class="qj-cell" data-id="${id}"><button class="qj-play" data-qj-play="${id}" title="${escapeHtml(t('Rejoindre {name}', { name }))}" aria-label="${escapeHtml(t('Rejoindre {name}', { name }))}" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"><i class="qj-art">${art(g)}<u>${ic('play')}</u></i></button>
    <b title="${escapeHtml(name)}">${escapeHtml(name)}</b>${live(g)}<button class="qj-del" data-qj-del="${id}" title="${escapeHtml(t('Retirer {name}', { name }))}" aria-label="${escapeHtml(t('Retirer {name}', { name }))}">${ic('x')}</button></div>`;
}
const GHOSTS = '<div class="qj-row ghost" aria-hidden="true"><i class="qj-art"></i><span><b></b><small></small></span></div>'.repeat(3);
const part = (title, inner) => `<h4>${escapeHtml(t(title))}</h4>${inner}`;

function paint() {
  if (!pane || drag?.on) return;
  const list = listNow(), body = $('.qj-body'), left = (g) => !list.some(x => sameGame(x, g));
  const at = body.contains(document.activeElement) ? document.activeElement.dataset : null;
  $('.qj-count').textContent = `${list.length}/${QUICK_MAX}`;
  body.classList.remove('wait');
  if (query) {
    body.innerHTML = results === null ? GHOSTS : results === 'down' ? `<p>${escapeHtml(t('Roblox ne répond pas, réessaie.'))}</p>`
      : results.map(g => rowHtml(g, list)).join('') || `<p>${escapeHtml(t('Aucun jeu trouvé.'))}</p>`;
  } else {
    const more = (favs || []).filter(left).slice(0, 3);
    body.innerHTML = (here && left(here) ? part('Sur cette page', rowHtml(here, list)) : '')
      + (list.length ? `<div class="qj-grid">${list.map(cellHtml).join('')}</div>` : `<p>${escapeHtml(t('Cherche un jeu, puis rejoins-le en un clic.'))}</p>`)
      + (favs === null ? part('Tes favoris Roblox', GHOSTS) : more.length ? part('Tes favoris Roblox', more.map(g => rowHtml(g, list)).join('')) : '');
  }
  if (at) (['qjPlay', 'qjDel', 'qjToggle'].map(k => at[k] && [...body.querySelectorAll('button')].find(b => b.dataset[k] === at[k])).find(Boolean) || $('input')).focus();
  place();
}

/** À côté du rail, à hauteur de son bouton ; sans rail, au-dessus du pied. Jamais hors de la fenêtre. */
function place() {
  if (!pane) return;
  const side = rail?.getClientRects().length > 0, a = (side ? rail : foot).getBoundingClientRect();
  const x = side ? rail.closest('#rail').getBoundingClientRect().right + 8 : 10;
  pane.style.left = x + 'px';
  pane.style.width = Math.min(side ? 304 : 480, innerWidth - x - 10) + 'px';
  pane.style.maxHeight = Math.min(480, side ? innerHeight - 16 : a.top - 16) + 'px';
  pane.style.top = Math.max(8, side ? Math.min(a.top - 16, innerHeight - pane.offsetHeight - 8) : a.top - 8 - pane.offsetHeight) + 'px';
}

function say(html, ms = 6000) {
  if (!pane) return;
  clearTimeout(sayTimer);
  $('.qj-say').innerHTML = html;
  sayTimer = setTimeout(() => { if (pane) $('.qj-say').textContent = ''; }, ms);
}

const outside = (e) => { if (!pane.contains(e.target) && !e.target.closest?.('[data-qj-open]')) close(); };
const keys = (e) => {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close(true); }
  const cell = e.altKey && pane.contains(e.target) && e.target.closest('.qj-cell'), by = { ArrowLeft: -1, ArrowUp: -3, ArrowRight: 1, ArrowDown: 3 }[e.key];
  if (!cell || !by) return;
  e.preventDefault();
  const list = listNow(), from = list.findIndex(g => Number(g.placeId) === Number(cell.dataset.id)), to = Math.max(0, Math.min(list.length - 1, from + by));
  if (from < 0 || to === from) return;
  list.splice(to, 0, ...list.splice(from, 1));
  save(list);
};
const expanded = () => { for (const b of document.querySelectorAll('[data-qj-open]')) b.setAttribute('aria-expanded', String(!!pane)); };

function close(back = false) {
  if (!pane) return;
  clearTimeout(typing); clearTimeout(sayTimer);
  seq++; drag = null;
  pane.remove();
  pane = null;
  document.removeEventListener('pointerdown', outside);
  document.removeEventListener('keydown', keys, true);
  removeEventListener('resize', place);
  expanded();
  if (back) [...document.querySelectorAll('[data-qj-open]')].find(b => b.getClientRects().length)?.focus();
}

function open() {
  query = ''; results = here = favs = undo = null;
  pool.clear();
  pane = document.createElement('section');
  pane.className = 'qj-box';
  pane.setAttribute('role', 'dialog');
  pane.setAttribute('aria-label', t('Jeux favoris'));
  const hint = escapeHtml(t('Chercher un jeu ou coller un lien'));
  pane.innerHTML = `<div class="qj-top"><b>${escapeHtml(t('Jeux favoris'))}</b><small class="qj-count"></small>
      <button data-qj-close title="${escapeHtml(t('Fermer'))}" aria-label="${escapeHtml(t('Fermer'))}">${ic('x')}</button></div>
    <label class="qj-find">${ic('search')}<input type="text" inputmode="search" placeholder="${hint}" aria-label="${hint}" autocomplete="off" spellcheck="false"></label>
    <div class="qj-body"></div><div class="qj-say" role="status"></div>`;
  pane.addEventListener('click', onClick);
  pane.addEventListener('error', onArtError, true);
  pane.addEventListener('pointerdown', grab);
  const input = $('input');
  input.addEventListener('input', onType);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) $('.qj-row[aria-pressed="false"]')?.click(); });
  document.body.append(pane);
  document.addEventListener('pointerdown', outside);
  document.addEventListener('keydown', keys, true);
  addEventListener('resize', place);
  expanded();
  paint();
  input.focus();
  refresh();
  const mine = pane;
  ask({}).then((g) => { if (pane === mine) { favs = g || []; if (!query) paint(); } });
  B.tabs.query({ active: true, currentWindow: true }).then(async ([tab]) => {
    const placeId = placeIdOf(tab?.url), g = placeId && !listNow().some(x => Number(x.placeId) === placeId) && (await ask({ list: [{ placeId }] }))?.[0];
    if (g && pane === mine) { here = g; if (!query) paint(); }
  }).catch(() => {});
}

function onType(e) {
  query = e.target.value.trim();
  clearTimeout(typing);
  const mine = ++seq;
  if (!query) { results = null; paint(); return; }
  if (results === null) paint(); else $('.qj-body').classList.add('wait');   // les réponses d'avant restent, estompées
  typing = setTimeout(async () => {
    const placeId = placeIdOf(query), q = query;
    let got = placeId ? await ask({ list: [{ placeId }] }) : null;
    if (!got?.length && !/roblox\.com|placeId=/i.test(q)) got = await ask({ q });   // « 2048 » est aussi un nom de jeu
    if (mine !== seq) return;
    results = got || 'down';
    paint();
    $('.qj-body').scrollTop = 0;
  }, 250);
}

function remove(id) {
  const list = listNow(), at = list.findIndex(g => Number(g.placeId) === id);
  if (at < 0) return;
  undo = { at, game: list[at] };
  save(list.filter((_, n) => n !== at));
  say(`<span>${escapeHtml(t('{name} retiré', { name: nameOf(undo.game) }))}</span><button data-qj-undo>${escapeHtml(t('Annuler'))}</button>`);
}

function onClick(e) {
  const el = e.target.closest('button');
  if (!el || dragged) return;
  const d = el.dataset;
  if (d.qjOpen !== undefined) return pane ? close() : open();
  if (d.qjClose !== undefined) return close(true);
  // Par le service worker : la page du jeu, lancée une seule fois (jamais /games/start, qu'un rechargement relancerait).
  if (d.qjPlay) { send({ type: 'ronote:play-game', placeId: Number(d.qjPlay) }).catch(() => {}); return close(); }
  if (d.qjDel) return remove(Number(d.qjDel));
  const list = listNow();
  if (d.qjUndo !== undefined && undo) {
    if (!list.some(x => sameGame(x, undo.game))) { list.splice(undo.at, 0, undo.game); save(list.slice(0, QUICK_MAX)); }
    undo = null;
    return say('');
  }
  if (!d.qjToggle) return;
  const g = pool.get(Number(d.qjToggle)), had = g && list.find(x => sameGame(x, g));
  if (had) return remove(Number(had.placeId));
  if (!g) return;
  if (list.length >= QUICK_MAX) return say(`<span>${escapeHtml(t('{n} jeux au plus : retires-en un.', { n: QUICK_MAX }))}</span>`);
  if (g.playing !== undefined) playing.set(Number(g.placeId), g.playing);
  save([...list, { placeId: g.placeId, universeId: g.universeId, name: String(g.name || '').slice(0, 60), thumb: g.thumb || '' }]);
}

/* Ranger en glissant : la case prise change de place avec celle qu'elle survole, les autres s'écartent. */
function grab(e) {
  const cell = e.button === 0 && e.pointerType !== 'touch' && !e.target.closest('.qj-del') && e.target.closest('.qj-cell');
  if (!cell || listNow().length < 2) return;
  drag = { cell, x: e.clientX, y: e.clientY, on: false, until: 0 };
  const move = (ev) => {
    if (!drag) return;
    if (!drag.on) { if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 6) return; drag.on = true; cell.classList.add('drag'); }
    const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.qj-cell');
    if (!over || over === cell || performance.now() < drag.until) return;
    drag.until = performance.now() + 190;   // le temps qu'elles s'écartent : sinon celle qui passe sous la souris rechange de place
    const cells = [...pane.querySelectorAll('.qj-cell')], was = cells.map(c => c.getBoundingClientRect());
    if (cells.indexOf(over) < cells.indexOf(cell)) over.before(cell); else over.after(cell);
    if (!REDUCED_MOTION) cells.forEach((c, n) => {
      const r = c.getBoundingClientRect(), dx = was[n].left - r.left, dy = was[n].top - r.top;
      if (dx || dy) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2, .8, .3, 1)' });
    });
  };
  const end = () => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    const moved = drag?.on;
    drag = null;
    if (!moved || !pane) return;
    dragged = true; setTimeout(() => { dragged = false; }, 0);   // le clic qui suit ne lance pas le jeu
    const rank = [...pane.querySelectorAll('.qj-cell')].map(c => Number(c.dataset.id)), list = listNow();
    cell.classList.remove('drag');
    save(list.sort((a, b) => rank.indexOf(Number(a.placeId)) - rank.indexOf(Number(b.placeId))));
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
