/**
 * Réglages › Suggestions de trade, et le panneau ⚙ de l'éditeur de trade (popup/counter.js, `focus`).
 * (1er déc.) Les configurations que « Suggérer » utilise dans
 * l'éditeur de trade (common/suggest.js). Les trois d'office sont montrées pour mémoire ; les tiennes
 * (8 au plus) se créent, se modifient et se suppriment ici. Chaque changement enregistre la liste entière.
 *
 * Deux types : « Trade » (fourchette de gain, style, objets par côté) et « Écouler un projected » (tes
 * projecteds cochés, leur prix réel, ta marge de perte). Tes projecteds viennent du rapport du portefeuille
 * (`ronote:projected-mine`, aucun appel à Roblox), avec l'estimation de leur prix réel pour Elite.
 */
import { t } from './i18n.js';
import { ic } from './icons.js';
import { escapeHtml, fmtNum } from './utils.js';
import { send } from './ui.js';
import { BUILTIN_PRESETS, PRESET_MAX, normalizePreset, realPrice } from './suggest.js';

const STYLES = [['any', 'Peu importe'], ['upgrade', 'Upgrade (moins d’objets reçus)'], ['downgrade', 'Downgrade (plus d’objets reçus)']];
const SOURCE = { manual: 'ton prix', estimate: 'estimation', value: "value Rolimon's" };
const opt = (v, label, cur) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${escapeHtml(label)}</option>`;
const num = (f, v, min, max, step, dis, unit = '') => `<span class="sg-in"><input type="number" data-f="${f}" value="${v}" min="${min}" max="${max}" step="${step}"${dis}>${unit ? `<i>${unit}</i>` : ''}</span>`;

let mine = null;   // { items, elite, noReport } : mes projecteds, lus une fois par page
let asking = false;

function projectedRows(p) {
  if (!mine) return `<div class="sg-pj-note">${t('Lecture de ton inventaire…')}</div>`;
  if (mine.noReport) return `<div class="sg-pj-note">${t('Ton inventaire n’est pas encore relevé : active « Suivre mon portefeuille » dans Valeurs.')}</div>`;
  const chosen = new Map(p.items.map(x => [x.id, x]));
  // Mes projecteds, puis ceux de la config que je n'ai plus (pour pouvoir les retirer).
  const rows = [...mine.items, ...p.items.filter(x => !mine.items.some(i => i.id === x.id)).map(x => ({ id: x.id, name: x.name || '#' + x.id, gone: true }))];
  if (!rows.length) return `<div class="sg-pj-note">${t('Aucun projected dans ton inventaire.')}</div>`;
  return `<div class="sg-pj">${rows.map(i => {
    const c = chosen.get(i.id);
    const auto = realPrice(0, i.estimate, i);
    const real = realPrice(c?.price, i.estimate, i);
    const facts = i.gone ? t('plus dans ton inventaire')
      : `RAP ${fmtNum(i.rap)} · ${real.price ? `${t('réel')} <b>~${fmtNum(real.price)}</b> <em>${t(SOURCE[real.source])}</em>` : `<em class="warn">${t('prix réel inconnu : fixe-le')}</em>`}`;
    return `<label class="sg-pj-row${c ? ' on' : ''}${i.gone ? ' gone' : ''}">
      <input type="checkbox" data-pj="${i.id}" data-name="${escapeHtml(i.name)}"${c ? ' checked' : ''}>
      <span class="sg-pj-img">${i.thumb ? `<img src="${escapeHtml(i.thumb)}" alt="" loading="lazy">` : ic('box')}</span>
      <span class="sg-pj-id"><b>${escapeHtml(i.name)}${i.count > 1 ? ` <small>×${i.count}</small>` : ''}</b><small>${facts}</small></span>
      <span class="sg-in sg-pj-price"><input type="number" data-pj-price="${i.id}" min="0" step="100" value="${c?.price || ''}"
        placeholder="${auto.price ? fmtNum(auto.price) : t('prix')}" aria-label="${escapeHtml(t('Ton prix réel pour {name}', { name: i.name }))}"${c ? '' : ' disabled'}><i>R$</i></span>
    </label>`;
  }).join('')}</div>
  <div class="sg-pj-note">${t('Coche les projecteds à écouler (aucun coché : tous). Laisse le prix vide pour l’estimation, ou fixe le tien.')}${mine.elite ? '' : ' ' + t('L’estimation du prix réel (Neuronal) est réservée à Elite ; sinon, une vraie value Rolimon’s ou ton prix.')}</div>`;
}

function cardHtml(p, n, builtin) {
  const dis = builtin ? ' disabled' : '';
  const name = builtin ? t(p.name) : p.name;
  const pj = p.kind === 'projected';
  const fields = pj
    ? `<label><span>${t('Perte minimum')}</span>${num('lossMin', p.lossMin, 0, 95, 1, dis, '%')}</label>
      <label><span>${t('Perte maximum')}</span>${num('lossMax', p.lossMax, 0, 95, 1, dis, '%')}</label>
      <label><span>${t('Objets reçus (max)')}</span><select data-f="get"${dis}>${[1, 2, 3, 4].map(k => opt(k, k, p.get)).join('')}</select></label>
      <label><span>${t('Value minimum par objet')}</span>${num('minValue', p.minValue, 0, 1e9, 1000, dis)}</label>
      <label class="sg-check"><input type="checkbox" data-f="projected"${p.projected ? ' checked' : ''}${dis}><span>${t('Accepter des projected en retour')}</span></label>`
    : `<label><span>${t('Gain minimum')}</span>${num('min', p.min, -50, 200, 1, dis, '%')}</label>
      <label><span>${t('Gain maximum')}</span>${num('max', p.max, -50, 300, 1, dis, '%')}</label>
      <label class="wide"><span>${t('Style')}</span><select data-f="style"${dis}>${STYLES.map(([v, l]) => opt(v, t(l), p.style)).join('')}</select></label>
      <label><span>${t('Objets donnés (max)')}</span><select data-f="give"${dis}>${[1, 2, 3, 4].map(k => opt(k, k, p.give)).join('')}</select></label>
      <label><span>${t('Objets reçus (max)')}</span><select data-f="get"${dis}>${[1, 2, 3, 4].map(k => opt(k, k, p.get)).join('')}</select></label>
      <label><span>${t('Value minimum par objet')}</span>${num('minValue', p.minValue, 0, 1e9, 1000, dis)}</label>
      <label class="sg-check"><input type="checkbox" data-f="projected"${p.projected ? ' checked' : ''}${dis}><span>${t('Accepter les projected')}</span></label>`;
  return `<div class="sg-card${builtin ? ' builtin' : ''}${pj ? ' pj' : ''}" data-sg="${n}">
    <div class="sg-head">${ic(pj ? 'flame' : 'sparkle')}<input class="sg-name" data-f="name" value="${escapeHtml(name)}" maxlength="30" aria-label="${escapeHtml(t('Nom'))}"${dis}>
      ${builtin ? `<small>${t('d’office')}</small><button class="sg-dup" type="button" data-sg-dup="${escapeHtml(p.id)}" title="${escapeHtml(t('Dupliquer pour la modifier'))}">${ic('copy')} ${t('Dupliquer')}</button>` : `<span class="sg-kind">${t(pj ? 'Écouler un projected' : 'Trade')}</span>
        <button class="sg-x" type="button" data-sg-del="${n}" title="${escapeHtml(t('Supprimer'))}" aria-label="${escapeHtml(t('Supprimer'))}">${ic('x')}</button>`}</div>
    <div class="sg-grid">${fields}</div>
    ${pj ? projectedRows(p) : ''}
  </div>`;
}

/**
 * @param box          où dessiner
 * @param getSettings  les réglages à jour
 * @param save         (patch) => Promise : enregistre les réglages
 * @param opts         { focus: () => id, onCreate: (id) => void } : dans l'éditeur, une seule configuration (celle
 *                     choisie) ; une config créée ou dupliquée y devient la choisie.
 */
export function mountPresets(box, getSettings, save, { focus = null, onCreate = null } = {}) {
  const list = () => (getSettings()?.tradePresets || []).map(normalizePreset);
  // Redessiné à chaque relecture des réglages, sauf pendant une saisie dans la liste (le focus resterait perdu).
  const draw = (force = true) => {
    if (!getSettings()) return;
    if (!force && box.contains(document.activeElement) && document.activeElement.matches('input, select')) return;
    const l = list();
    const room = l.length < PRESET_MAX;
    const id = focus?.();
    const cards = BUILTIN_PRESETS.map((p, n) => [p.id, cardHtml(normalizePreset(p, n), 'b' + n, true)])
      .concat(l.map((p, n) => [p.id, cardHtml(p, n, false)]));
    const shown = focus ? cards.filter(([k]) => k === id).slice(0, 1) : cards;
    box.innerHTML = (shown.length ? shown : cards.slice(0, 1)).map(([, h]) => h).join('')
      + (room ? `<div class="sg-adds"><button class="btn sg-add" type="button" data-sg-add="trade">${ic('plus')} ${t('Configuration de trade')}</button>
          <button class="btn sg-add pj" type="button" data-sg-add="projected">${ic('flame')} ${t('Écouler un projected')}</button></div>` : '');
  };
  const refresh = (force = true) => {
    if (!mine && !asking && list().some(p => p.kind === 'projected')) {
      asking = true;
      send({ type: 'ronote:projected-mine' }).catch(() => null).then((r) => { mine = r?.items ? r : { items: [], noReport: true }; draw(); });
    }
    draw(force);
  };
  const commit = (l, created = null) => save({ tradePresets: l }).then(() => { if (created) onCreate?.(created); refresh(); });
  const fresh = () => 'u' + Date.now().toString(36);

  box.addEventListener('click', (e) => {
    const add = e.target.closest('[data-sg-add]'), del = e.target.closest('[data-sg-del]'), dup = e.target.closest('[data-sg-dup]');
    if (add) {
      const l = list(), pj = add.dataset.sgAdd === 'projected';
      if (l.length >= PRESET_MAX) return;
      const p = normalizePreset(pj
        ? { id: fresh(), kind: 'projected', name: t('Écouler mes projecteds'), lossMin: 5, lossMax: 20, get: 4 }
        : { id: fresh(), name: t('Ma config') + ' ' + (l.length + 1), min: 0, max: 10 }, l.length);
      commit([...l, p], p.id);
    } else if (dup) {                          // une config d'office copiée : la copie, elle, se modifie
      const l = list(), src = BUILTIN_PRESETS.find(b => b.id === dup.dataset.sgDup);
      if (!src || l.length >= PRESET_MAX) return;
      const p = normalizePreset({ ...src, id: fresh(), name: t(src.name) + ' ' + t('(copie)') }, l.length);
      commit([...l, p], p.id);
    } else if (del) {
      const l = list();
      l.splice(Number(del.dataset.sgDel), 1);
      commit(l);
    }
  });
  box.addEventListener('change', (e) => {
    const card = e.target.closest('[data-sg]');
    if (!card || card.classList.contains('builtin')) return;
    const l = list(), n = Number(card.dataset.sg), p = l[n];
    const el = e.target;
    if (el.dataset.pj) {                       // un projected coché ou décoché
      const id = Number(el.dataset.pj);
      p.items = el.checked ? [...p.items.filter(x => x.id !== id), { id, name: el.dataset.name, price: 0 }] : p.items.filter(x => x.id !== id);
    } else if (el.dataset.pjPrice) {           // son prix réel, fixé à la main (vide : l'estimation)
      const id = Number(el.dataset.pjPrice);
      p.items = p.items.map(x => (x.id === id ? { ...x, price: Math.max(0, Math.round(Number(el.value) || 0)) } : x));
    } else if (el.dataset.f) {
      p[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
    } else return;
    l[n] = normalizePreset(p, n);
    commit(l);                                 // redessiné : les valeurs bornées (min ≤ max) s'affichent
  });
  return refresh;
}
