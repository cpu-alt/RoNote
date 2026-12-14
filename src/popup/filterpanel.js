/*
 * ==========================================================================
 *  RoNote · Popup : le panneau des filtres de Profils et de Deals (refait le 13 déc.)
 *  ----------------------------------------------------------------------------
 *  Une feuille qui flotte sous la barre (elle ne pousse plus la liste), qui s'ouvre
 *  et se ferme en douceur, et qui SURVIT aux redessins de la vue : ses puces
 *  changent d'état sur place (leurs transitions jouent), son défilement et ce
 *  qu'on tape dans le champ restent. Sous la barre, une rangée dit les filtres
 *  actifs : un clic en retire un.
 * ==========================================================================
 */
import { t } from '../common/i18n.js';
import { escapeHtml } from '../common/utils.js';
import { ic } from '../common/icons.js';

/** Le bouton de la barre : le nombre de filtres actifs, et un chevron qui se retourne. */
export const filterToggle = (active) =>
  `<button class="fp-tog${active ? ' on' : ''}" aria-expanded="false">${ic('filter')}<span>${t('Filtres')}</span>${active ? `<i>${active}</i>` : ''}${ic('chevron')}</button>`;

/** La feuille : titre, ce que la liste montre, « Réinitialiser » (`resetAttr` : l'attribut que la vue écoute), puis `body`. */
export const filterPanel = (view, count, active, resetAttr, body) =>
  `<div class="fp-anchor"><div class="fp" data-view="${view}" role="group" aria-label="${escapeHtml(t('Filtres'))}">
    <div class="fp-top"><b>${t('Filtres')}</b><span class="fp-n">${count}</span><button class="fp-reset" ${resetAttr}${active ? '' : ' disabled'}>${t('Réinitialiser')}</button></div>
    ${body}</div></div>`;

/** Un interrupteur sur sa ligne : `attr` est ce que la vue écoute au clic. */
export const switchRow = (attr, on, title, sub, tip = '') =>
  `<button class="fp-sw" role="switch" aria-checked="${!!on}" ${attr}${tip ? ` title="${escapeHtml(tip)}"` : ''}><span><b>${title}</b><small>${sub}</small></span><i aria-hidden="true"></i></button>`;

/** Une puce de filtre actif : le même attribut que dans la feuille, donc le même clic le retire. */
export const activeChip = (attr, value, label, cls = '') =>
  `<button class="if-chip fp-chip${cls ? ' ' + cls : ''}" ${attr}="${escapeHtml(String(value))}" title="${escapeHtml(t('Retirer {name}', { name: label }))}"><span>${escapeHtml(label)}</span><b aria-hidden="true">×</b></button>`;

/** La rangée des filtres actifs, sous la barre (rien quand aucun filtre). */
export const activeRow = (chips, resetAttr) =>
  (chips.trim() ? `<div class="fp-on">${chips}<button class="fp-clear" ${resetAttr}>${t('Effacer')}</button></div>` : '');

function setOpen(head, open) {
  const fp = head?.querySelector('.fp');
  if (!fp) return;
  fp.classList.toggle('open', open);
  head.querySelector('.fp-tog')?.setAttribute('aria-expanded', String(open));
  // Jamais plus haute que ce qui reste de la liste : au-delà, la feuille défile.
  if (open) fp.style.maxHeight = Math.max(170, head.parentElement.getBoundingClientRect().bottom - fp.parentElement.getBoundingClientRect().top - 14) + 'px';
}

/** Recopie `neu` sur `old` (attributs, textes des feuilles) sans rien recréer ; faux si la forme a changé. */
function sync(old, neu) {
  const xs = [old, ...old.querySelectorAll('*')], ys = [neu, ...neu.querySelectorAll('*')];
  if (xs.length !== ys.length || xs.some((x, i) => x.tagName !== ys[i].tagName)) return false;
  xs.forEach((x, i) => {
    const y = ys[i];
    for (const a of [...x.attributes]) if (!y.hasAttribute(a.name)) x.removeAttribute(a.name);
    for (const a of y.attributes) if (x.getAttribute(a.name) !== a.value) x.setAttribute(a.name, a.value);
    if (!y.childElementCount && x.textContent !== y.textContent) x.textContent = y.textContent;
  });
  return true;
}

/**
 * Redessine la vue (`root.innerHTML = html`) en gardant la feuille ouverte telle quelle : le même
 * élément est remis en place, puis mis à jour sur place. Fermée, ou d'une autre vue : rien à garder.
 */
export function swap(root, html) {
  const old = root.querySelector('.fp.open');
  const focused = old?.contains(document.activeElement) ? document.activeElement : null;
  const top = old?.scrollTop || 0;
  root.innerHTML = html;
  const neu = root.querySelector('.fp');
  if (!old || !neu || old.dataset.view !== neu.dataset.view) return;
  neu.classList.add('open');
  neu.replaceWith(old);
  void old.offsetHeight;              // l'état d'avant est calculé une fois : les transitions partent de lui
  if (!sync(old, neu)) old.replaceWith(neu);
  const fp = root.querySelector('.fp');
  setOpen(fp.closest('.pf-head'), true);
  fp.scrollTop = top;
  if (focused?.isConnected) focused.focus({ preventScroll: true });
}

// Un seul écouteur pour toutes les vues : le bouton ouvre et ferme, un clic ailleurs ferme.
// Sans page (tests sous Node qui importent profiles.js ou deals.js), rien à écouter.
if (typeof document !== 'undefined') {
document.addEventListener('click', (e) => {
  const tog = e.target.closest?.('.fp-tog');
  if (tog) { setOpen(tog.closest('.pf-head'), tog.getAttribute('aria-expanded') !== 'true'); return; }
  if (!e.target.closest?.('.fp')) document.querySelectorAll('.fp.open').forEach(fp => setOpen(fp.closest('.pf-head'), false));
});
// Échap ferme la feuille (après la liste de suggestions du champ, qui a la priorité) et rend le focus au bouton.
document.addEventListener('keydown', (e) => {
  const fp = e.key === 'Escape' && document.querySelector('.fp.open');
  if (!fp || fp.querySelector('.if-sug:not([hidden])')) return;
  e.stopImmediatePropagation();
  setOpen(fp.closest('.pf-head'), false);
  fp.closest('.pf-head').querySelector('.fp-tog')?.focus();
}, true);
}
