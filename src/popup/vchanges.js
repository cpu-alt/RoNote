/**
 * ==========================================================================
 *  VALUE CHANGES (1er déc.)
 * --------------------------------------------------------------------------
 *  Les dernières révisions de values, Rolimon's d'office, RoUtility d'un
 *  clic. Rien n'est demandé de plus à Rolimon's : le worker compare chaque
 *  nouvelle table à la précédente (toutes les 5 min) et garde ce qui a bougé
 *  d'au moins 3 %, sur 7 jours (roli.js). Tes objets sont marqués « à toi ».
 *  Rangées par jour ; filtres hausses / baisses / à toi, et recherche.
 * ==========================================================================
 */
import { t, locale } from '../common/i18n.js';
import { fmtNum, escapeHtml, timeAgo } from '../common/utils.js';
import { send } from '../common/ui.js';
import { discoverSwitch } from './deals.js';

const KEY = 'ronote.vchanges';
const SOURCES = [['rolimons', "Rolimon's"], ['routility', 'RoUtility']];
const KINDS = [['all', 'Tous'], ['up', 'Hausses'], ['down', 'Baisses'], ['mine', 'À moi']];

const pick = () => {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* privé */ }
  return {
    source: SOURCES.some(([k]) => k === p.source) ? p.source : 'rolimons',
    kind: KINDS.some(([k]) => k === p.kind) ? p.kind : 'all'
  };
};
const write = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* privé */ } };

let last = {}, query = '', token = 0;   // last[source] = la dernière réponse

/** Ce qui est montré, du plus récent au plus ancien. Exposé pour les tests. */
export function shownOf(items, kind, q = '') {
  q = q.trim().toLowerCase();
  return (items || []).filter(x => (kind === 'up' ? x.to > x.from : kind === 'down' ? x.to < x.from : kind === 'mine' ? x.owned > 0 : true)
    && (!q || x.name.toLowerCase().includes(q) || x.acronym.toLowerCase() === q || String(x.id) === q));
}

/** « Aujourd'hui », « Hier », sinon la date. */
function dayLabel(at) {
  const d = new Date(at), now = new Date();
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  return days === 0 ? t("Aujourd'hui") : days === 1 ? t('Hier') : d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
}

function rowHtml(x) {
  const url = x.kind === 'bundle' ? `https://www.roblox.com/bundles/${x.id}` : `https://www.roblox.com/catalog/${x.id}`;
  const up = x.to > x.from;
  const img = x.thumb ? `<img src="${escapeHtml(x.thumb)}" alt="" width="34" height="34" loading="lazy" decoding="async">`
    : `<span class="nc-ph">${escapeHtml((x.acronym || x.name || '?').slice(0, 2))}</span>`;
  const delta = x.owned ? `<small class="${up ? 'win' : 'loss'}">${up ? '+' : '−'}${fmtNum(Math.abs(x.to - x.from) * x.owned)}</small>` : `<small>${escapeHtml(timeAgo(x.at))}</small>`;
  return `<button class="vc-row${x.owned ? ' mine' : ''}" data-open="${url}" title="${escapeHtml(t('Ouvrir sur Roblox'))}">
    <span class="mi-img">${img}</span>
    <span class="mi-id"><b>${escapeHtml(x.name)}${x.owned ? ` <i class="vc-mine">${t('à toi')}${x.owned > 1 ? ' ×' + x.owned : ''}</i>` : ''}</b>
      <small>${fmtNum(x.from)} <span class="vc-ar">→</span> <b>${fmtNum(x.to)}</b></small></span>
    <span class="mi-num"><b class="vc-pct ${up ? 'up' : 'down'}">${up ? '▲' : '▼'} ${Math.abs(x.pct).toFixed(Math.abs(x.pct) < 10 ? 1 : 0)} %</b>${delta}</span>
  </button>`;
}

function listHtml(items) {
  let day = '', out = '';
  for (const x of items) {
    const d = dayLabel(x.at);
    if (d !== day) { out += `${day ? '</div>' : ''}<div class="vc-day"><span>${escapeHtml(d)}</span></div><div class="mi-list">`; day = d; }
    out += rowHtml(x);
  }
  return out + (day ? '</div>' : '');
}

const chip = (attr, v, label, on) => `<button role="radio" aria-checked="${on}" ${attr}="${v}">${label}</button>`;

function bodyHtml(res, p) {
  if (!res) return `<div class="pf-list">${'<div class="pf-skel"></div>'.repeat(4)}</div>`;
  if (res.off) {
    return p.source === 'routility'
      ? `<div class="empty"><b>${t('RoUtility n’est pas activé')}</b><span>${t('Autorise RoUtility dans Réglages › Valeurs pour suivre ses changements de values.')}</span>
          <button class="pf-opt" data-vc-options>${t('Ouvrir les réglages')}</button></div>`
      : `<div class="empty"><b>${t("Rolimon's est désactivé dans les réglages")}</b></div>`;
  }
  if (!res.items) return `<div class="empty"><b>${t('Values indisponibles')}</b><span>${escapeHtml(res.error || '')}</span></div>`;
  const shown = shownOf(res.items, p.kind, query);
  if (!shown.length) {
    return `<div class="empty"><b>${t('Aucun changement')}</b><span>${res.items.length ? t('Rien ne correspond à ces filtres pour le moment.')
      : t('RoNote relève les changements à chaque lecture des values (toutes les 5 min) : ils apparaîtront ici.')}</span></div>`;
  }
  return listHtml(shown) + `<p class="mi-foot">${t('Relevés par RoNote à chaque lecture des values (toutes les 5 min), à partir de 3 %, sur 7 jours. Un clic ouvre l\'item sur Roblox.')}</p>`;
}

function paint(root) {
  const p = pick();
  const res = last[p.source];
  const box = root.querySelector('[data-vc-q]');
  const typing = box && document.activeElement === box ? box.selectionStart : null;
  const mine = res?.items?.filter(x => x.owned).length || 0;
  root.innerHTML = `<div class="pf-head">${discoverSwitch('vchanges')}
    <div class="pf-bar"><div class="pf-seg vc-src" role="radiogroup" aria-label="${escapeHtml(t('Source'))}">${SOURCES.map(([k, l]) => chip('data-vc-src', k, l, k === p.source)).join('')}</div></div>
    <div class="pf-bar"><div class="pf-seg" role="radiogroup" aria-label="${escapeHtml(t('Filtre'))}">${KINDS.map(([k, l]) =>
      chip('data-vc-kind', k, t(l) + (k === 'mine' && mine ? ` <i class="dl-kn">${mine}</i>` : ''), k === p.kind)).join('')}</div></div>
    <div class="pf-bar dl-search"><input type="search" data-vc-q placeholder="${escapeHtml(t('Chercher un item (nom, initiales ou id)'))}"
      value="${escapeHtml(query)}" aria-label="${escapeHtml(t('Chercher un item'))}" autocomplete="off" spellcheck="false"></div></div>`
    + bodyHtml(res, p);
  if (typing !== null) { const b = root.querySelector('[data-vc-q]'); b?.focus(); b?.setSelectionRange(typing, typing); }
}

async function load(root) {
  const mine = ++token;
  const source = pick().source;
  const res = await send({ type: 'ronote:value-changes', source }).catch(() => null) || { error: 'empty' };
  if (mine !== token || root.dataset.tab !== 'vchanges') return;
  last[source] = res;
  const top = root.scrollTop;
  paint(root);
  root.scrollTop = top;
}

export function renderValueChanges(root, openOptions) {
  if (!root.dataset.vcBound) {
    root.dataset.vcBound = '1';
    root.addEventListener('click', (e) => {
      if (root.dataset.tab !== 'vchanges') return;
      if (e.target.closest('[data-vc-options]')) { openOptions(); return; }
      const el = e.target.closest('[data-vc-src], [data-vc-kind]');
      if (!el) return;
      const p = pick();
      if (el.dataset.vcSrc) p.source = el.dataset.vcSrc; else p.kind = el.dataset.vcKind;
      write(p);
      paint(root);
      root.scrollTop = 0;
      if (el.dataset.vcSrc) load(root);   // l'autre source : relue (gardée par le worker)
    });
    let qTimer = null;
    root.addEventListener('input', (e) => {
      if (root.dataset.tab !== 'vchanges' || !e.target.matches('[data-vc-q]')) return;
      query = e.target.value;
      clearTimeout(qTimer);
      qTimer = setTimeout(() => paint(root), 120);   // redessinée une fois la main levée
    });
  }
  paint(root);
  load(root);
}
