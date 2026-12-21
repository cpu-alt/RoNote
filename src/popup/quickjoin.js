/**
 * ==========================================================================
 *  JEUX RAPIDES, DANS LE PIED DU POPUP (1er déc.)
 * --------------------------------------------------------------------------
 *  Trois emplacements : un clic ouvre la page du jeu et le lance une fois
 *  (content/hook.js, `?rnplay=`), comme son bouton Play. « + » ajoute le jeu de l'onglet ouvert s'il est
 *  sur une page de jeu Roblox, sinon demande un lien ou un ID. Le nom et
 *  l'icône sont lus une seule fois, à l'ajout, puis gardés dans les réglages
 *  (`quickJoins`) : rien n'est redemandé à l'ouverture du popup.
 * ==========================================================================
 */
import { B } from '../common/shim.js';
import { t } from '../common/i18n.js';
import { ic } from '../common/icons.js';
import { escapeHtml } from '../common/utils.js';
import { send } from '../common/ui.js';

export const QUICK_MAX = 3;

/** Un ID de place depuis un lien de jeu Roblox ou un nombre tapé tel quel. */
export function placeIdOf(text) {
  const s = String(text || '').trim();
  const m = /roblox\.com\/(?:[a-z-]+\/)?games\/(\d+)/i.exec(s) || /placeId=(\d+)/i.exec(s) || /^(\d{3,})$/.exec(s);
  return m ? Number(m[1]) : 0;
}

let box = null, rail = null, getSettings = null, lastSig = '', railOpen = false;
const listNow = () => (getSettings()?.quickJoins || []).slice(0, QUICK_MAX);
const thumbOf = (g) => (g.thumb ? `<img src="${escapeHtml(g.thumb)}" alt="">` : `<b>${escapeHtml(String(g.name || '#' + g.placeId).slice(0, 2))}</b>`);

function slotHtml(g, n) {
  if (!g) return `<button class="qj-slot add" data-qj-add="${n}" title="${escapeHtml(t('Ajouter un jeu à rejoindre en un clic'))}">${ic('plus')}</button>`;
  const name = escapeHtml(g.name || '#' + g.placeId);
  return `<span class="qj-wrap"><button class="qj-slot" data-qj-play="${Number(g.placeId)}" title="${escapeHtml(t('Rejoindre {name}', { name: g.name || '#' + g.placeId }))}" aria-label="${name}">
      ${g.thumb ? `<img src="${escapeHtml(g.thumb)}" alt="">` : `<b>${name.slice(0, 2)}</b>`}</button>
    <button class="qj-del" data-qj-del="${n}" title="${escapeHtml(t('Retirer {name}', { name: g.name || '#' + g.placeId }))}">${ic('x')}</button></span>`;
}

/**
 * 13 déc. : les mêmes jeux sur le rail (`railEl`, maquette N4). Aucun : un « + ». Un seul : sa vignette, un clic le
 * lance. Plusieurs : un carré de mini-vignettes. Le carré (ou le « + » du jeu seul) ouvre à côté du rail une
 * fenêtre où l'on choisit, ajoute ou retire. Le pied garde ses emplacements quand le rail n'est pas là (< 400 px).
 */
function cellHtml(g, n) {
  const name = g.name || '#' + g.placeId;
  return `<span class="qj-wrap qj-cell"><button class="qj-slot" data-qj-play="${Number(g.placeId)}" title="${escapeHtml(t('Rejoindre {name}', { name }))}">${thumbOf(g)}</button>
    <small>${escapeHtml(name)}</small><button class="qj-del" data-qj-del="${n}" title="${escapeHtml(t('Retirer {name}', { name }))}">${ic('x')}</button></span>`;
}
function renderRail(list) {
  if (!rail) return;
  const label = escapeHtml(t('Jeux favoris')), addTip = escapeHtml(t('Ajouter un jeu à rejoindre en un clic'));
  const opener = (cls, inner) => `<button class="${cls}" data-qj-open title="${label}" aria-label="${label}" aria-expanded="${railOpen}">${inner}</button>`;
  const head = !list.length
    ? `<button class="qj-slot add qj-solo" data-qj-add="0" title="${addTip}">${ic('plus')}</button>`
    : list.length === 1
      ? `<span class="qj-wrap"><button class="qj-slot qj-solo" data-qj-play="${Number(list[0].placeId)}" title="${escapeHtml(t('Rejoindre {name}', { name: list[0].name || '#' + list[0].placeId }))}">${thumbOf(list[0])}</button>${opener('qj-more', ic('plus'))}</span>`
      : opener('qj-folder', list.map(g => `<i>${thumbOf(g)}</i>`).join(''));
  rail.innerHTML = head + (railOpen ? `<div class="qj-box" role="dialog" aria-label="${label}"><div class="qj-box-h">${label}</div><div class="qj-grid">
      ${list.map(cellHtml).join('')}
      ${list.length < QUICK_MAX ? `<span class="qj-cell"><button class="qj-slot add" data-qj-add="${list.length}" title="${addTip}">${ic('plus')}</button><small>${t('Ajouter')}</small></span>` : ''}
    </div></div>` : '');
  const pane = rail.querySelector('.qj-box');
  // À hauteur du carré, sans sortir de la fenêtre.
  if (pane) pane.style.top = Math.max(8, Math.min(rail.getBoundingClientRect().top - 16, innerHeight - pane.offsetHeight - 8)) + 'px';
}
const railOutside = (e) => { if (!rail.contains(e.target)) setRailOpen(false); };
const railEscape = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setRailOpen(false); } };
function setRailOpen(on) {
  if (railOpen === on) return;
  railOpen = on;
  renderRail(listNow());
  const act = on ? 'addEventListener' : 'removeEventListener';
  document[act]('pointerdown', railOutside);
  document[act]('keydown', railEscape, true);
}

/** Redessine les emplacements si la liste a changé. `settingsOf()` rend les réglages à jour. */
export function renderQuickJoins(el, settingsOf, railEl = null) {
  box = el; getSettings = settingsOf; rail = railEl || rail;
  const list = (settingsOf()?.quickJoins || []).slice(0, QUICK_MAX);
  const sig = JSON.stringify(list);
  if (sig === lastSig && el.childElementCount) return;
  lastSig = sig;
  el.innerHTML = Array.from({ length: QUICK_MAX }, (_, n) => slotHtml(list[n], n)).join('');
  renderRail(list);
  fillThumbs(list);
  for (const host of [el, rail]) if (host && !host.dataset.bound) { host.dataset.bound = '1'; host.addEventListener('click', onClick); }
}

/** Un jeu sans image (les jeux mis d'office) : son nom et son image lus une fois, puis gardés. Un essai par ouverture du popup. */
let thumbsTried = false;
async function fillThumbs(list) {
  if (thumbsTried || !list.some(g => !g.thumb)) return;
  thumbsTried = true;
  const found = new Map();
  await Promise.all(list.filter(g => !g.thumb).map(async (g) => {
    const info = await send({ type: 'ronote:place-info', placeId: Number(g.placeId) }).catch(() => null);
    if (info?.thumb) found.set(Number(g.placeId), { name: String(info.name || g.name || '').slice(0, 60), thumb: info.thumb });
  }));
  // Sur la liste du moment : un jeu ajouté ou retiré pendant la lecture n'est pas écrasé.
  if (found.size) await save((getSettings()?.quickJoins || []).map(g => (!g.thumb && found.has(Number(g.placeId)) ? { ...g, ...found.get(Number(g.placeId)) } : g)));
}

async function save(list) {
  const res = await send({ type: 'ronote:settings', patch: { quickJoins: list } }).catch(() => null);
  if (res?.settings) Object.assign(getSettings(), { quickJoins: res.settings.quickJoins });
  renderQuickJoins(box, getSettings);
}

async function add(placeId, slot) {
  const info = await send({ type: 'ronote:place-info', placeId }).catch(() => null);
  const list = [...(getSettings()?.quickJoins || [])].filter(g => Number(g.placeId) !== placeId);
  const g = { placeId, name: String(info?.name || '').slice(0, 60), thumb: info?.thumb || '' };
  list.splice(Math.min(slot, list.length), 0, g);
  await save(list.slice(0, QUICK_MAX));
}

/** Le petit champ « lien ou ID » : dans la fenêtre des jeux quand le rail est là, sinon au-dessus du pied. */
function ask(slot) {
  if (rail?.offsetParent) setRailOpen(true);
  const host = rail?.querySelector('.qj-box') || box.parentElement;
  host.querySelector('.qj-pop')?.remove();
  const pop = document.createElement('form');
  pop.className = 'qj-pop';
  pop.innerHTML = `<input type="text" placeholder="${escapeHtml(t('Lien du jeu ou ID de place'))}" aria-label="${escapeHtml(t('Lien du jeu ou ID de place'))}" autocomplete="off" spellcheck="false">
    <button type="submit">${t('Ajouter')}</button><span class="qj-err" role="alert"></span>`;
  host.appendChild(pop);
  const input = pop.querySelector('input');
  input.focus();
  pop.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = placeIdOf(input.value);
    if (!id) { pop.querySelector('.qj-err').textContent = t('Colle le lien d\'un jeu Roblox (roblox.com/games/…) ou son ID.'); return; }
    pop.querySelector('button').disabled = true;
    await add(id, slot);
    pop.remove();
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); pop.remove(); } });
  // Un clic ailleurs referme le champ.
  const off = (e) => { if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener('pointerdown', off); } };
  setTimeout(() => document.addEventListener('pointerdown', off), 0);
}

async function onClick(e) {
  const el = e.target.closest('button');
  if (!el) return;
  // Par le service worker : la page du jeu, lancée une seule fois (jamais /games/start, qu'un rechargement relancerait).
  if (el.dataset.qjOpen !== undefined) { setRailOpen(!railOpen); return; }
  if (el.dataset.qjPlay) { send({ type: 'ronote:play-game', placeId: Number(el.dataset.qjPlay) }).catch(() => {}); setRailOpen(false); return; }
  if (el.dataset.qjDel) {
    const list = [...(getSettings()?.quickJoins || [])];
    list.splice(Number(el.dataset.qjDel), 1);
    await save(list);
    return;
  }
  if (el.dataset.qjAdd !== undefined) {
    // L'onglet ouvert est un jeu Roblox : il est ajouté tout de suite.
    const [tab] = await B.tabs.query({ active: true, currentWindow: true }).catch(() => []);
    const id = placeIdOf(tab?.url);
    if (id) { el.disabled = true; await add(id, Number(el.dataset.qjAdd)); } else ask(Number(el.dataset.qjAdd));
  }
}
