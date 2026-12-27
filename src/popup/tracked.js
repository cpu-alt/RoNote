/**
 * ==========================================================================
 *  TRACKER (26 déc.) : les comptes suivis du membre (Tracker : 1, Elite : 2)
 * --------------------------------------------------------------------------
 *  Le même suivi que sur Discord (RoOp Tracker), lu dans Neuronal : rien n'est
 *  demandé à Roblox, et un réglage changé ici l'est aussi là-bas.
 *  Une fiche par compte : ce qu'il vaut et sa courbe, ses items en trade hold,
 *  comment il trade (l'heure, s'il paie en plus), puis le fil de ce qui s'est
 *  passé. Les alertes elles-mêmes arrivent sur Discord.
 * ==========================================================================
 */
import { t } from '../common/i18n.js';
import { ic } from '../common/icons.js';
import { fmtNum, fmtSigned, escapeHtml, timeAgo, timeUntil, toneOf } from '../common/utils.js';
import { send } from '../common/ui.js';
import { toolHead, countHtml, acts } from './deals.js';
import { nwTradeLine } from './nwcard.js';
import { lockHtml } from './lock.js';

const PREFS = [['trades', 'Trades et ventes'], ['prix', 'Prix de ses items'], ['values', 'Changements de value'],
  ['deblocages', 'Fins de trade hold'], ['bilan', 'Bilan du jour']];
const KINDS = [['all', 'Tout'], ['trade', 'Trades'], ['market', 'Ventes'], ['value', 'Values']];
const WHY = {
  unknown: 'Aucun joueur Roblox avec ce pseudo.',
  private: "Son inventaire est privé ou vide : il n'y a rien à suivre.",
  already: 'Tu suis déjà ce compte.',
  full: 'Tes places sont prises : arrête un suivi pour en ajouter un autre.',
  dm: 'RoOp Tracker ne peut pas t’écrire : ouvre tes messages privés Discord, puis réessaie.',
  busy: 'Roblox ou Discord ne répond pas. Réessaie dans un instant.',
  rate_limited: 'Trop de demandes. Réessaie dans quelques minutes.',
  not_tracked: 'Ce compte n’est plus suivi.'
};

let last = null;            // la dernière réponse du worker
let picked = 0, kind = 'all', panel = '';   // compte montré, filtre du fil, volet ouvert : 'add', 'prefs' ou 'stop'
let typed = '', note = '', busy = false, token = 0;

/** Le fil filtré : ventes et achats vont ensemble. Exposé pour les tests. */
export const eventsOf = (events, k) => (events || []).filter(e => k === 'all' || (k === 'market' ? e.kind === 'sold' || e.kind === 'bought' : e.kind === k));

/** L'heure locale de début et de fin d'une plage donnée en UTC. Exposé pour les tests. */
export function localSpan(from, hours, offsetMin = new Date().getTimezoneOffset()) {
  const h = (x) => (((x - offsetMin / 60) % 24) + 24) % 24;
  return [h(from), h(from + hours)].map(x => `${Math.floor(x)}:${String(Math.round((x % 1) * 60)).padStart(2, '0')}`);
}

function curveHtml(pts, tone) {
  if (!pts || pts.length < 3) return '';
  const lo = Math.min(...pts), span = Math.max(...pts) - lo || 1;
  const xy = pts.map((v, i) => `${(i / (pts.length - 1) * 100).toFixed(1)},${(26 - (v - lo) / span * 22).toFixed(1)}`).join(' ');
  return `<svg class="tk-curve ${tone}" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="${xy}" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Comment il trade, en deux ou trois phrases courtes. */
function habitsHtml(h) {
  if (!h) return '';
  const rows = [];
  if (h.share) rows.push(['clock', t('Trade surtout entre {a} et {b}', { a: localSpan(h.from, h.hours)[0], b: localSpan(h.from, h.hours)[1] }), t('{p} % de ses trades, à ton heure', { p: h.share })]);
  const up = h.up / h.n, down = h.down / h.n;
  rows.push(['trend-up', t(up >= 0.55 ? 'Il regroupe : plusieurs items contre moins' : down >= 0.55 ? 'Il divise : un item contre plusieurs' : 'Il fait un peu de tout'),
    t('{n} trades en 60 jours, {w} par semaine', { n: h.n, w: h.per_week })]);
  if (h.gain != null) rows.push(['percent', t(h.gain <= -2 ? 'Il paie en plus, {p} % d’habitude' : h.gain >= 2 ? 'Il gagne {p} % par trade d’habitude' : 'Il trade à value égale', { p: Math.abs(h.gain) }), t('trade médian, aux values du jour')]);
  return `<section class="tk-box"><h3>${t('Comment il trade')}</h3>${rows.map(([icon, a, b]) =>
    `<div class="tk-hab">${ic(icon)}<span><b>${escapeHtml(a)}</b><small>${escapeHtml(b)}</small></span></div>`).join('')}</section>`;
}

const img = (it) => it.thumb ? `<img src="${escapeHtml(it.thumb)}" alt="" width="34" height="34" loading="lazy" decoding="async">` : `<span class="nc-ph">${escapeHtml((it.name || '?').slice(0, 2))}</span>`;
const roli = (it) => /^https:\/\/www\.rolimons\.com\/(item|bundle)\/\d+$/.test(it.roli || '') ? it.roli : `https://www.rolimons.com/item/${Number(it.id)}`;

function holdHtml(h) {
  if (!h?.n) return '';
  return `<section class="tk-box"><h3>${t('En trade hold')}<i>${h.n} · ${fmtNum(h.value)}</i></h3><div class="tk-holds">${h.next.map(x =>
    `<button class="tk-hold" data-open="${roli(x.item)}" title="${escapeHtml(x.item.name)}">${img(x.item)}<small>${escapeHtml(timeUntil(x.at * 1000))}</small></button>`).join('')}${
    h.n > h.next.length ? `<span class="nc-more">+${h.n - h.next.length}</span>` : ''}</div></section>`;
}

function eventHtml(e) {
  if (e.kind === 'trade') return nwTradeLine(e.trade);
  const up = e.kind === 'value' ? e.to > e.from : e.kind === 'sold';
  const label = e.kind === 'value' ? `${fmtNum(e.from)} → <b>${fmtNum(e.to)}</b>` : `${t(e.kind === 'sold' ? 'Vendu' : 'Acheté')} · ${escapeHtml(timeAgo(e.at * 1000))}`;
  const right = e.kind === 'value'
    ? `<b class="${up ? 'win' : 'loss'}">${fmtSigned((e.to - e.from) * (e.item.n || 1))}</b><small>${escapeHtml(timeAgo(e.at * 1000))}</small>`
    : `<b>${e.price ? 'R$ ' + fmtNum(e.price) : '?'}</b><small>${e.item.value ? 'Value ' + fmtNum(e.item.value) : t('sans value')}</small>`;
  return `<button class="tk-ev" data-open="${roli(e.item)}"><span class="mi-img">${img(e.item)}</span>
    <span class="mi-id"><b>${escapeHtml(e.item.name)}${e.item.n > 1 ? ` ×${e.item.n}` : ''}</b><small>${label}</small></span><span class="mi-num">${right}</span></button>`;
}

function addHtml(first) {
  const left = (last.data.max || 0) - (last.data.used || 0);
  if (left <= 0) return '';
  if (!first && panel !== 'add') return '';
  return `<form class="tk-add"><input name="player" type="text" maxlength="120" placeholder="${escapeHtml(t('Pseudo, id ou lien du profil'))}" aria-label="${escapeHtml(t('Compte à suivre'))}"
    value="${escapeHtml(typed)}" autocomplete="off" spellcheck="false"${busy ? ' disabled' : ''}><button class="tk-go"${busy ? ' disabled' : ''}>${t(busy ? 'Lecture…' : 'Suivre')}</button></form>`;
}

function accountHtml(a) {
  const tone = a.week == null ? '' : toneOf(a.week);
  const delta = (n, label) => n == null ? '' : `<span class="tk-d ${toneOf(n)}">${fmtSigned(n)} <small>${t(label)}</small></span>`;
  const shown = eventsOf(a.events, kind);
  return `<section class="tk-top">
      <div class="tk-who">${a.thumb ? `<img src="${escapeHtml(a.thumb)}" alt="" width="40" height="40">` : `<span class="nc-ph">${escapeHtml(a.name.slice(0, 2))}</span>`}
        <span><b>${escapeHtml(a.name)}${a.mine ? ` <i class="vc-mine">${t('toi')}</i>` : ''}</b><small>${t('{n} items', { n: a.copies })}${a.seen ? ' · ' + t('lu {ago}', { ago: timeAgo(a.seen * 1000) }) : ''}</small></span>
        <button class="pf-ib" data-tk-panel="prefs" aria-expanded="${panel === 'prefs'}" title="${escapeHtml(t('Alertes Discord'))}" aria-label="${escapeHtml(t('Alertes Discord'))}">${ic('bell')}</button></div>
      <div class="tk-val"><b>${a.value ? fmtNum(a.value) : 'N/A'}</b><small>value</small>${delta(a.day, "aujourd'hui")}${delta(a.week, 'sur 7 jours')}</div>
      ${curveHtml(a.curve, tone)}
      ${panel === 'prefs' || panel === 'stop' ? `<div class="tk-prefs"><p>${t('Reçues sur Discord, de RoOp Tracker')}</p>${PREFS.map(([k, l]) =>
        `<button role="switch" aria-checked="${!!a.prefs[k]}" data-tk-pref="${k}"><span>${t(l)}</span><i class="tk-sw"></i></button>`).join('')}${a.fixed ? '' : panel === 'stop'
        ? `<div class="tk-stop"><span>${t('Arrêter de suivre {who} ?', { who: escapeHtml(a.name) })}</span><button data-tk-stop class="bad">${t('Arrêter')}</button><button data-tk-panel="prefs">${t('Annuler')}</button></div>`
        : `<button class="tk-end" data-tk-panel="stop">${t('Arrêter le suivi')}</button>`}</div>` : ''}
      ${a.mine ? '' : `<div class="tk-acts">${acts(a.id)}</div>`}
    </section>
    ${a.mine ? '' : habitsHtml(a.habits)}${holdHtml(a.hold)}
    <section class="tk-box tk-feed"><h3>${t('Les 14 derniers jours')}</h3>
      <div class="pf-seg sm" role="radiogroup" aria-label="${escapeHtml(t('Filtre'))}">${KINDS.map(([k, l]) => `<button role="radio" aria-checked="${k === kind}" data-tk-kind="${k}">${t(l)}</button>`).join('')}</div>
      ${shown.length ? shown.map(eventHtml).join('') : `<p class="mi-foot">${t(a.events.length ? 'Rien de ce type.' : 'Rien pour le moment : ses trades, ses ventes et les values de ses items viendront ici.')}</p>`}</section>`;
}

function paint(root) {
  const list = last?.data?.accounts || [];
  const a = list.find(x => x.id === picked) || list[0];
  const head = `<div class="pf-head">${toolHead('tracked', last?.data ? countHtml(`${last.data.used}/${last.data.max}`, t('Comptes suivis')) : '')}${
    list.length && (list.length > 1 || last.data.used < last.data.max) ? `<div class="pf-bar"><div class="pf-seg tk-tabs">${list.map(x =>
      `<button aria-pressed="${x === a}" data-tk-pick="${Number(x.id)}">${escapeHtml(x.name)}</button>`).join('')}${last.data.used < last.data.max
      ? `<button class="tk-plus" data-tk-panel="add" aria-expanded="${panel === 'add'}" title="${escapeHtml(t('Suivre un compte'))}" aria-label="${escapeHtml(t('Suivre un compte'))}">+</button>` : ''}</div></div>` : ''}</div>`;
  const msg = note ? `<p class="tk-note" role="status">${escapeHtml(t(note))}</p>` : '';
  let body;
  if (!last) body = `<div class="pf-list">${'<div class="pf-skel"></div>'.repeat(3)}</div>`;
  else if (last.off) body = `<div class="empty"><b>${t('Neuronal n’est pas activé')}</b><span>${t('Autorise neuronal.live dans Réglages › Neuronal et Premium.')}</span></div>`;
  else if (last.locked) body = lockHtml(last);
  else if (!last.data) body = `<div class="empty"><b>${t(last.limited ? 'Trop de demandes' : last.unavailable ? 'Bientôt disponible' : 'Neuronal ne répond pas')}</b><span>${t(last.unavailable ? 'Le tracker arrive sur Neuronal.' : 'Réessaie dans un instant.')}</span></div>`;
  else if (!a) body = `<div class="empty tk-first"><div class="empty-ic">${ic('pulse')}</div><b>${t('Suis ton compte, ou celui d’un autre')}</b>
      <span>${t('Sa value jour après jour, ses trades, ses ventes, ses items en hold, et comment il trade. Les alertes arrivent sur Discord.')}</span>${addHtml(true)}${msg}</div>`;
  else body = `<div class="pf-list tk">${addHtml(false)}${msg}${accountHtml(a)}</div>`;
  root.innerHTML = head + body;
}

const open = (root) => root.dataset.tab === 'tracked';

async function load(root) {
  const mine = ++token;
  const res = await send({ type: 'ronote:tracked' }).catch(() => null) || { error: 'empty' };
  if (mine !== token || busy) return;
  last = res;
  if (open(root) && !root.querySelector('.tk-add input:focus')) paint(root);
}

/** Une action (ajouter, régler, arrêter) : la réponse est le nouvel état, sinon la raison du refus. */
async function act(root, set) {
  if (busy) return false;
  busy = true; note = ''; token++;
  paint(root);
  const res = await send({ type: 'ronote:tracked', set }).catch(() => null) || {};
  busy = false;
  if (res.data || res.locked) last = res; else note = WHY[res.refused] || (res.limited ? WHY.rate_limited : WHY.busy);
  if (open(root)) paint(root);
  return !!res.data;
}

export function renderTracked(root) {
  if (!root.dataset.tkBound) {
    root.dataset.tkBound = '1';
    root.addEventListener('input', (e) => { if (open(root) && e.target.matches('.tk-add input')) typed = e.target.value; });
    root.addEventListener('submit', async (e) => {
      if (!open(root) || !e.target.matches('.tk-add')) return;
      e.preventDefault();
      const player = typed.trim();
      if (!player) return;
      const had = new Set((last?.data?.accounts || []).map(x => x.id));
      if (await act(root, { do: 'add', player })) {
        typed = ''; panel = '';
        picked = last.data.accounts.find(x => !had.has(x.id))?.id || picked;
        paint(root);
      } else root.querySelector('.tk-add input')?.focus();
    });
    root.addEventListener('click', async (e) => {
      if (!open(root)) return;
      const el = e.target.closest('[data-tk-pick], [data-tk-kind], [data-tk-panel], [data-tk-pref], [data-tk-stop]');
      if (!el) return;
      const list = last?.data?.accounts || [];
      const a = list.find(x => x.id === picked) || list[0];
      const d = el.dataset;
      if (d.tkPick) { picked = Number(d.tkPick); panel = ''; note = ''; root.scrollTop = 0; }
      else if (d.tkKind) kind = d.tkKind;
      else if (d.tkPanel) { panel = panel === d.tkPanel || (panel === 'stop' && !el.closest('.tk-stop')) ? '' : d.tkPanel; note = ''; }
      else if (d.tkPref) {
        const on = !a.prefs[d.tkPref];
        a.prefs[d.tkPref] = on;                      // l'interrupteur répond tout de suite ; un refus le remet
        if (!await act(root, { do: 'pref', id: a.id, key: d.tkPref, on })) { a.prefs[d.tkPref] = !on; paint(root); }
        root.querySelector(`[data-tk-pref="${d.tkPref}"]`)?.focus();
        return;
      } else { panel = ''; await act(root, { do: 'remove', id: a.id }); return; }
      paint(root);
      if (panel === 'add') root.querySelector('.tk-add input')?.focus();
    });
  }
  panel = ''; note = '';
  paint(root);
  load(root);
}
