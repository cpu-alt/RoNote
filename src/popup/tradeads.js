/**
 * ==========================================================================
 *  TRADE ADS : L'AUTO-POST, DANS LE POPUP
 * --------------------------------------------------------------------------
 *  Une seule annonce (4 items offerts au plus, 4 items ou tags demandés),
 *  publiée sur chaque site coché à l'intervalle choisi par le worker
 *  (background/tradeads.js). Ici : l'état de connexion de chaque site, le
 *  choix des items (depuis l'inventaire du portefeuille), l'interrupteur et
 *  le journal des derniers envois. Rien ne part tant que l'interrupteur est
 *  éteint, sauf « Publier maintenant ».
 * ==========================================================================
 */
import { B, dataConsent } from '../common/shim.js';
import { t, locale } from '../common/i18n.js';
import { fmtNum, timeAgo, escapeHtml } from '../common/utils.js';
import { send } from '../common/ui.js';
import { ic } from '../common/icons.js';
import { lockHtml } from './lock.js';
import { morph } from '../common/fluid.js';
import { smartGap, MIN_VALUES, OP_VALUES, RELAY_HOURS, ROBUX_MAX, sessionOrigins, pickAd, onlyAd, tirageAlea, isEgg as eggTest, sanitize } from '../background/tradeads.js';

const TAGS = ['any', 'demand', 'rares', 'robux', 'upgrade', 'downgrade', 'rap', 'wishlist', 'projecteds', 'adds'];
const INTERVALS = [0, 15, 30, 60, 120];   // 0 = malin (background/tradeads.js `smartGap`)

/**
 * Les modèles d'annonce : un clic choisit les items offerts dans l'inventaire et les tags demandés.
 * Les projected ne sont jamais offerts (personne n'en veut au prix affiché). Exportés pour le test.
 */
export const PRESETS = {
  // Aléatoire (le réglage préféré de MYd) : quatre items tirés au hasard parmi ceux qui valent au moins 1 000
  // (jamais d'œuf ni de projected), retirés à chaque envoi par le worker (`alea`). Pas de seuil relatif au plus gros item.
  random:    { label: 'Aléatoire', hint: '4 items au hasard (value 1 000 et plus), retirés à chaque envoi, contre any, demand, upgrade, downgrade',
    tags: ['any', 'demand', 'upgrade', 'downgrade'], absolu: true, alea: true, pick: (inv, rnd) => tirageAlea(inv, [], rnd) },
  // Smart Upgrade : tes items qui comptent (les trois plus gros, chacun au moins le quart du premier), pas tes miettes.
  upgrade:   { label: 'Smart Upgrade', hint: 'Tes meilleurs items contre un plus gros, sans les miettes', tags: ['upgrade', 'demand'],
    pick: (inv) => inv.filter(i => i.value >= inv[0].value / 4).slice(0, 3) },
  downgrade: { label: 'Downgrade', hint: 'Ton plus gros item contre plusieurs, avec adds', tags: ['downgrade', 'adds'], pick: (inv) => inv.slice(0, 1) },
  demand:    { label: 'Demande', hint: 'Tes items les moins demandés contre des items demandés', tags: ['demand', 'rares'],
    pick: (inv) => [...inv].sort((a, b) => (a.demand ?? 9) - (b.demand ?? 9)).slice(0, 4) },
  robux:     { label: 'Robux', hint: 'Tes deux plus gros items contre des Robux', tags: ['robux'], pick: (inv) => inv.slice(0, 2) },
  any:       { label: 'Tout', hint: 'Tes quatre plus gros items, ouvert à toute offre', tags: ['any'], pick: (inv) => inv.slice(0, 4) }
};
/** L'inventaire offrable, du plus cher au moins cher → { offer, tags, items } du modèle. */
export function presetAd(key, inv, idOf = (i) => i.id, filters = {}, rnd = Math.random) {
  const p = PRESETS[key];
  const all = offerable(inv, { ...filters, noProjected: true, noEggs: true }, idOf).sort((a, b) => b.value - a.value);
  const pool = p?.absolu ? all : all.filter(i => i.value >= all[0].value / 20);   // sinon jamais un item à moins de 5 % du plus gros
  const offer = p && pool.length ? p.pick(pool, rnd).map(idOf) : [];
  return offer.length ? { offer, tags: p.tags, items: [], alea: !!p.alea } : null;
}
/** Les œufs (limiteds de Pâques, « Egg… ») et les petits items n'intéressent personne en trade ad : filtrés au choix. */
export const isEgg = eggTest;
export const offerable = (inv, { noEggs = false, minValue = 0, noProjected = false, exclude = [] } = {}, idOf = (i) => i.id) =>
  inv.filter(i => i.value > 0 && i.value >= minValue && !(noEggs && isEgg(i)) && !(noProjected && i.projected) && !exclude.includes(idOf(i)));
/** Le tri de la liste « Mes items ». */
export const SORTS = {
  value: ['Value', (a, b) => b.value - a.value],
  demand: ['Demande', (a, b) => (b.demand ?? -1) - (a.demand ?? -1) || b.value - a.value],
  name: ['Nom', (a, b) => String(a.name).localeCompare(String(b.name))]
};
/** Un fichier de configuration lu → patch (le worker re-nettoie tout), ou null s'il n'en est pas un. */
export function parseConfigFile(text) {
  let o; try { o = JSON.parse(text); } catch { return null; }
  if (o?.ronote === 'tradeads' && o.ad) o = o.ad;
  const ad = onlyAd(o);
  return Object.keys(ad).length ? ad : null;
}
const MAX = 4;
const STATES = {
  ok: ['win', 'Connecté'], login: ['loss', 'À connecter'], perm: ['n', 'Autorisation à donner'],
  unknown: ['n', 'Vérifié au premier envoi'],
  blocked: ['loss', 'Cookies bloqués par le navigateur : autorise rolimons.com dans ses réglages de cookies, puis reconnecte-toi'], network: ['loss', 'Injoignable']
};
const RESULTS = {
  ok: 'publiée', login: 'connexion à refaire', cooldown: 'délai du site pas écoulé', limit: 'limite du site atteinte',
  daily: 'limite du jour atteinte', perm: 'autorisation manquante', network: 'site injoignable', error: 'refusée'
};

let res = null;            // { cfg, sites }
let report = null;         // le portefeuille (items de l'inventaire)
let hidden = false;        // mode anonyme : la value de MES items masquée, comme au Portefeuille
const money = (n) => (hidden ? `<span class="amt" aria-label="${t('montant masqué')}">${fmtNum(8880000)}</span>` : fmtNum(n));
let found = [];            // la recherche d'items demandés
let query = '';
let pickTab = 'mine';      // le sélecteur d'items : « Mes items » ou « Ce que je demande »
let invQuery = '';
let invSort = 'value';
let showExcluded = false;
const LIST_STEP = 60;         // « Mes items » : 60 lignes dessinées, le reste à la demande (gros inventaires)
let listCap = LIST_STEP;
const askInfo = new Map();   // assetId → { name, acronym, value, thumb } des items demandés (catalogue du worker)
let flash = '';              // message bref (import réussi, copié…)

/** L'id que les sites attendent : l'asset, ou l'ancien asset d'un visage (bundle). */
const tradeId = (i) => (i.kind === 'bundle' ? i.faceAssetId || i.id : i.id);   // sans visage : l'id du bundle (tradeAdsInputs, worker)
const inventory = () => (report?.items || []).filter(i => tradeId(i) > 0);
const nameOf = (id) => inventory().find(i => tradeId(i) === id)?.name || askInfo.get(id)?.name || found.find(i => i.assetId === id)?.name || '#' + id;
const filtersOf = (cfg) => ({ noEggs: cfg.noEggs, minValue: cfg.minValue, noProjected: cfg.noProjected, exclude: cfg.exclude || [] });
const dots = (d) => (d == null || d < 0 ? '' : `<i class="ta-dem" title="${escapeHtml(t('Demande'))} ${d}/4">${'●'.repeat(Math.min(5, d + 1))}</i>`);

const chip = (attr, value, label, on) =>
  `<button role="checkbox" aria-checked="${on}" ${attr}="${escapeHtml(String(value))}">${label}</button>`;

const SITE_MARK = { rolimons: 'R', routility: 'U' };

/** Un site dans les réglages : une puce qui s'allume, son état en point, « Se connecter » s'il le faut. */
function siteChip(k, s) {
  const [tone, label] = STATES[s.state] || STATES.unknown;
  const who = s.account?.name ? '@' + s.account.name : t(label);
  return `<span class="ta-chip-site"><button class="ta-chip${s.on ? ' on' : ''}" data-ta-sitebtn="${k}" aria-pressed="${!!s.on}" title="${escapeHtml(who)}">
      <span class="ta-mark ${k}">${SITE_MARK[k] || '?'}</span>${escapeHtml(s.name)}<i class="ta-dot ${tone}"></i></button>
    ${s.state === 'ok' ? '' : `<button class="ta-link" data-ta-login="${k}">${t('Se connecter')}</button>`}</span>`;
}

const tagImg = (g) => `https://www.rolimons.com/images/tradetag${encodeURIComponent(g)}-420.png`;   // les vraies vignettes des tags Rolimons
const thumb = (i) => (i?.thumb ? `<img src="${escapeHtml(i.thumb)}" alt="" loading="lazy">` : `<span class="ph">${ic('box')}</span>`);

/** L'aperçu de l'annonce, comme une fenêtre de trade : 4 cases de chaque côté, un clic retire. */
function adPreview(cfg, inv, ro = false) {
  const slot = (attrs) => (ro ? '<span class="ta-slot">' : `<button class="ta-slot" ${attrs}>`), end = ro ? '</span>' : '</button>';
  const byId = new Map(inv.map(i => [tradeId(i), i]));
  // Aléatoire : les 4 items changent à chaque envoi, montrer ceux du dernier tirage tromperait. Une grande tuile
  // dit la règle et combien d'items peuvent sortir ; les envois partent toujours avec de vrais items (MYd, 30 nov.).
  const possibles = cfg.alea ? inv.filter(i => i.value >= 1000 && !i.projected && !eggTest(i) && !(cfg.exclude || []).includes(tradeId(i))).length : 0;
  const give = cfg.alea ? `<div class="ta-alea">${ic('dice')}<b>${t('Aléatoire')}</b>
      <small>${t('4 items tirés à chaque envoi')}</small>
      <small class="ta-alea-n">${possibles ? t('parmi {n} items', { n: fmtNum(possibles) }) : t('value 1 000 et plus')}</small></div>`
    : Array.from({ length: MAX }, (_, n) => {
    const id = cfg.offer[n];
    if (!id) return '<span class="ta-slot empty"></span>';
    const it = byId.get(id) || askInfo.get(id);   // pas (ou plus) dans l'inventaire chargé : le catalogue
    return `${slot(`data-ta-unoffer="${n}" title="${escapeHtml(t('Retirer'))} : ${escapeHtml(it?.name || nameOf(id))}"`)}${thumb(it)}
      <small>${escapeHtml(it?.acronym || it?.name || nameOf(id))}</small>${end}`;
  }).join('');
  const asks = [...cfg.items.map(id => ({ item: id })), ...cfg.tags.map(tag => ({ tag }))];
  const get = Array.from({ length: MAX }, (_, n) => {
    const a = asks[n];
    if (!a) return '<span class="ta-slot empty"></span>';
    return a.tag
      ? `${slot(`data-ta-tag="${escapeHtml(a.tag)}" title="${escapeHtml(t('Retirer'))}"`)}<img src="${tagImg(a.tag)}" alt=""><small>${escapeHtml(a.tag)}</small>${end}`
      : `${slot(`data-ta-item="${a.item}" title="${escapeHtml(t('Retirer'))} : ${escapeHtml(nameOf(a.item))}"`)}${askInfo.get(a.item)?.thumb ? thumb(askInfo.get(a.item)) : `<span class="ph">${ic('star')}</span>`}<small>${escapeHtml(askInfo.get(a.item)?.acronym || nameOf(a.item))}</small>${end}`;
  }).join('');
  const total = cfg.offer.reduce((sum, id) => sum + (byId.get(id)?.value || 0), 0);
  const want = cfg.items.reduce((sum, id) => sum + (askInfo.get(id)?.value || 0), 0);
  const bal = total && want && !cfg.alea ? `<div class="ta-bal" title="${escapeHtml(t("Équilibre de l'annonce"))}"><i style="width:${Math.round(100 * total / (total + want))}%"></i></div>
    <small class="ta-why">${want > total ? t('Tu demandes {p} % de plus que ce que tu offres', { p: Math.round(100 * (want - total) / total) })
      : t('Tu offres {p} % de plus que ce que tu demandes', { p: Math.round(100 * (total - want) / want) })}</small>` : '';
  return `<div class="ta-trade">
      <div class="ta-side"><div class="ta-side-h"><span>${t('Tu offres')}</span><small>${cfg.alea ? '4/4' : total ? money(total) : `${cfg.offer.length}/${MAX}`}${!ro && cfg.robux > 0 ? ` + ${cfg.robux >= ROBUX_MAX ? (robuxCap(cfg, inv) != null ? money(robuxCap(cfg, inv)) : 'Max') : money(cfg.robux)} R$` : ''}</small></div><div class="ta-slots">${give}</div></div>
      <span class="ta-swap">${ic('swap')}</span>
      <div class="ta-side"><div class="ta-side-h"><span>${t('Tu demandes')}</span><small>${want ? fmtNum(want) : `${asks.length}/${MAX}`}</small></div><div class="ta-slots">${get}</div></div>
    </div>${bal}`;
}

/** Le plafond de Rolimon's pour l'offre affichée (la moitié de son RAP) ; null en Aléatoire (il dépend du tirage). */
function robuxCap(cfg, all) {
  if (cfg.alea || !cfg.offer.length) return null;
  const rap = new Map(all.map(i => [tradeId(i), Number(i.rap) || 0]));
  return Math.floor(cfg.offer.reduce((sum, id) => sum + (rap.get(id) || 0), 0) / 2);
}

/** Les Robux offerts en plus (Rolimon's) : un montant, ou « Max » (ROBUX_MAX), que le worker ramène à chaque envoi à 50 % du RAP offert. */
function robuxRow(cfg, all) {
  const isMax = cfg.robux >= ROBUX_MAX, cap = robuxCap(cfg, all);
  const why = !cfg.sites.rolimons ? t("Rolimon's seulement : RoUtility n'a pas de champ Robux.")
    : isMax ? (cap == null ? t('Max : 50 % du RAP des items tirés, recalculé à chaque envoi.') : t('Max : 50 % du RAP offert, recalculé à chaque envoi.'))
    : cap != null && cfg.robux > cap ? t('Au-delà de 50 % du RAP offert : {n} R$ partiront.', { n: money(cap) })
    : cap ? t("Rolimon's accepte jusqu'à {n} R$ avec ces items (50 % du RAP offert).", { n: money(cap) })
    : t("Rolimon's accepte jusqu'à 50 % du RAP offert.");
  return `<div class="ta-robux">
      <label><span>${ic('coin')}${t('Robux en plus')}</span>
        <input class="ta-q" type="number" min="0" step="1" inputmode="numeric" data-ta-robux
          value="${isMax ? (cap ?? '') : (Number(cfg.robux) || '')}" placeholder="${isMax ? 'Max' : '0'}"></label>
      <button class="ta-btn${isMax ? ' on' : ''}" data-ta-robuxmax aria-pressed="${isMax}" title="${escapeHtml(t('Le maximum accepté, recalculé à chaque envoi'))}">Max</button>
    </div><small class="ta-why">${why}</small>`;
}

function pickerHtml(cfg, all) {
  const excl = cfg.exclude || [];
  const shown = offerable(all, filtersOf(cfg), tradeId);
  const hidden = all.length - shown.length;
  const q = invQuery.trim().toLowerCase();
  const base = showExcluded ? all.filter(i => excl.includes(tradeId(i))) : shown;
  const list = (q ? base.filter(i => `${i.name} ${i.acronym || ''}`.toLowerCase().includes(q)) : base).slice().sort(SORTS[invSort][1]);
  const tabs = `<div class="ta-tabs" role="tablist">
      <button role="tab" aria-selected="${pickTab === 'mine'}" data-ta-pick="mine">${t('Mes items')} <small>${cfg.offer.length}/${MAX}</small></button>
      <button role="tab" aria-selected="${pickTab === 'ask'}" data-ta-pick="ask">${t('Ce que je demande')} <small>${cfg.items.length + cfg.tags.length}/${MAX}</small></button></div>`;
  if (pickTab === 'ask') return `${tabs}
      <div class="ta-filters ta-req">
        <label class="ta-chk"><input type="checkbox" data-ta-reqalea${cfg.reqAlea ? ' checked' : ''}>${t('Demande aléatoire')}</label>
        <label class="ta-sel">${t('Overpay')}<select data-ta-op>${OP_VALUES.map(v =>
          `<option value="${v}"${v === cfg.op ? ' selected' : ''}>+${v} %</option>`).join('')}</select></label>
        ${cfg.reqAlea ? `<button class="ta-btn" data-ta-draw>${ic('swap')}${t('Tirer')}</button>` : ''}
      </div>
      ${cfg.reqAlea ? `<small class="ta-why">${t('Des items au hasard qui valent ce que tu offres, plus {p} % : nouveaux à chaque envoi. Choisis un item à la main pour arrêter.', { p: cfg.op })}</small>` : ''}
      <div class="ta-tags">${TAGS.map(g => `<button role="checkbox" aria-checked="${cfg.tags.includes(g)}" data-ta-tag="${g}"><img src="${tagImg(g)}" alt="" class="ta-tag-img">${g}</button>`).join('')}</div>
      <input class="ta-q" type="search" data-ta-q placeholder="${escapeHtml(t('Ajouter un item demandé…'))}" value="${escapeHtml(query)}">
      <div class="ta-items">${found.filter(i => !cfg.items.includes(i.assetId)).map(i =>
        `<button class="ta-item" data-ta-item="${i.assetId}">${i.thumb ? thumb(i) : `<span class="ph">${ic('plus')}</span>`}<span class="ta-item-n">${escapeHtml(i.name)}</span><b>${fmtNum(i.value)}</b></button>`).join('')}</div>`;
  if (!all.length) return `${tabs}<p class="ta-why">${t('Ouvre l\'onglet Portefeuille une fois : RoNote y lit ton inventaire.')}</p>`;
  return `${tabs}
      <div class="ta-filters">
        <input class="ta-q" type="search" data-ta-invq placeholder="${escapeHtml(t('Chercher dans mes items…'))}" value="${escapeHtml(invQuery)}">
        <label class="ta-chk"><input type="checkbox" data-ta-noeggs${cfg.noEggs ? ' checked' : ''}>${t('Sans les œufs')}</label>
        <label class="ta-chk"><input type="checkbox" data-ta-noproj${cfg.noProjected ? ' checked' : ''}>${t('Sans les projected')}</label>
        <label class="ta-sel">${t('Value min.')}<select data-ta-min>${MIN_VALUES.map(v =>
          `<option value="${v}"${v === cfg.minValue ? ' selected' : ''}>${v ? fmtNum(v) : t('aucune')}</option>`).join('')}</select></label>
        <label class="ta-sel">${t('Trier')}<select data-ta-sort>${Object.entries(SORTS).map(([k, [l]]) =>
          `<option value="${k}"${k === invSort ? ' selected' : ''}>${t(l)}</option>`).join('')}</select></label>
      </div>
      ${excl.length ? `<button class="ta-link" data-ta-showx>${showExcluded ? t('← Retour à mes items') : t('{n} items exclus : les voir', { n: excl.length })}</button>` : ''}
      <div class="ta-items">${list.slice(0, listCap).map(i => {
        const id = tradeId(i), on = cfg.offer.includes(id), x = excl.includes(id);
        const copies = i.count > 1 ? ` <small class="ta-copies">×${on ? `${cfg.offer.filter(o => o === id).length}/` : ''}${i.count}</small>` : '';
        return `<div class="ta-row"><button class="ta-item${on ? ' on' : ''}" role="checkbox" aria-checked="${on}" ${x ? 'disabled' : `data-ta-offer="${id}"`}>${thumb(i)}
          <span class="ta-item-n">${escapeHtml(i.name)}${copies}${i.projected ? ' <em>P</em>' : ''}${dots(i.demand)}</span><b>${money(i.value)}</b></button>
          <button class="ta-x" data-ta-excl="${id}" title="${escapeHtml(t(x ? 'Remettre dans la liste' : 'Exclure : ne jamais offrir cet item'))}">${ic(x ? 'undo' : 'ban')}</button></div>`;
      }).join('') || `<p class="ta-why">${t('Aucun item ne passe les filtres.')}</p>`}</div>
      ${list.length > listCap ? `<button class="ta-link" data-ta-more>${t('Voir {n} de plus', { n: Math.min(LIST_STEP, list.length - listCap) })}</button>` : ''}
      ${hidden && !showExcluded ? `<small class="ta-why">${t('{n} items cachés par les filtres', { n: hidden })}</small>` : ''}`;
}

/**
 * Une ligne par site coché : son compteur du jour sur sa limite, le temps avant le prochain envoi et une barre.
 * `next` = { site: ms } (le serveur pendant le relais, le calcul du worker ici) ; sans heure, l'état du site.
 */
function siteRows(cfg, sites, next) {
  const now = Date.now();
  return Object.entries(sites).filter(([k, s]) => cfg.sites[k] && (s.on || cfg.relay)).map(([k, s]) => {
    const at = next[k], from = cfg.last[k] || cfg.relay?.since || now;
    const day = (cfg.sent[k] || []).filter(x => now - x < 864e5).length, lim = s.daily;
    const left = at == null ? null : Math.max(0, Math.ceil((at - now) / 60e3));
    const pct = at == null ? 0 : at > from ? Math.min(100, Math.max(0, Math.round(100 * (now - from) / (at - from)))) : 100;
    const [tone, label] = STATES[s.state] || STATES.unknown;
    const when = at == null ? `<small class="ta-next-s"><i class="ta-dot ${tone}"></i>${s.account?.name ? '@' + escapeHtml(s.account.name) : t(label)}</small>`
      : left ? t('dans {n} min', { n: left }) : t('maintenant');
    return `<div class="ta-next${at == null ? ' idle' : ''}"><span class="ta-mark ${k}">${SITE_MARK[k] || '?'}</span>
      <span class="ta-next-id"><b>${escapeHtml(s.name || k)}</b><small>${lim ? t('{n} sur {m} aujourd’hui', { n: day, m: lim }) : t('{n} aujourd’hui', { n: day })}</small></span>
      <span class="ta-next-t">${when}</span>
      ${at == null ? '' : `<i class="ta-next-bar"><i style="width:${pct}%"></i></i>`}</div>`;
  }).join('');
}

/** L'heure du prochain envoi de chaque site coché, avec la même règle que le worker (null : rien ne part). */
function localNext(cfg, sites) {
  if (!cfg.on) return {};
  const now = Date.now(), out = {};
  for (const [k, s] of Object.entries(sites)) {
    if (!(s.on && cfg.sites[k]) || s.state === 'login' || s.state === 'perm') continue;
    const gap = cfg.interval ? Math.max(s.cooldown, cfg.interval) : smartGap(s);
    let at = (cfg.last[k] || 0) + gap * 60e3;
    const day = (cfg.sent[k] || []).filter(x => now - x < 864e5).sort((a, b) => a - b);
    if (s.daily && day.length >= s.daily) at = Math.max(at, day[day.length - s.daily] + 864e5);
    out[k] = Math.max(at, now);
  }
  return out;
}

// Une ligne par chiffre : le détail (« annonces publiées », le site) passe dans l'infobulle.
const fact = (label, value, sub = '') => `<div class="w-fact"${sub ? ` title="${sub}"` : ''}><span>${label}</span><b>${value}</b></div>`;
const todayCount = (cfg) => Object.values(cfg.sent || {}).reduce((n, list) => n + (list || []).filter(at => Date.now() - at < 864e5).length, 0);
const logHtml = (cfg, sites) => (cfg.log.length
  ? `<ul class="ta-log">${cfg.log.slice(0, 15).map(l => `<li><i class="ta-dot ${l.result === 'ok' ? 'win' : 'loss'}"></i><b>${escapeHtml(sites[l.site]?.name || l.site)}</b>
      <span>${t(RESULTS[l.result] || RESULTS.error)}</span>${l.server ? `<em class="ta-srv" title="${escapeHtml(t('Publiée par le serveur'))}">${ic('moon')}</em>` : ''}<small>${timeAgo(l.at)}</small></li>`).join('')}</ul>`
  : `<p class="ta-why">${t('Rien d\'envoyé pour le moment.')}</p>`);
// Les volets repliables gardent leur état d'un dessin à l'autre (chaque clic redessine l'onglet).
const openSec = new Set();
const sec = (id, icon, title, count, body) => `<details class="pf-card ta-card ta-hist ta-${id}-c" data-ta-sec="${id}"${openSec.has(id) ? ' open' : ''}>
    <summary>${ic(icon)}<b>${title}</b>${count == null ? '' : `<small>${count}</small>`}${ic('chevron')}</summary>${body}</details>`;

/**
 * L'en-tête des deux vues : l'état, la roue des réglages (ici seulement) et LE choix d'envoi
 * Arrêté / Ici / Sur le serveur. Pendant le relais, « Ici » reprend la main et « Arrêté » reprend puis coupe.
 */
function headHtml(cfg, { mode, ready, state, icon, extra = '', sub, gear }) {
  const busyOn = { server: relayBusy === 'push', here: relayBusy === 'pull' && relayStop !== true, off: relayBusy === 'pull' && relayStop === true };
  const btn = (m, ico, label) => {
    const busy = busyOn[m];
    const off = !busy && (relayBusy || (m !== 'off' && !ready && mode !== 'server'));
    return `<button role="radio" aria-checked="${busy || (!relayBusy && m === mode)}" data-ta-mode="${m}"${off ? ' disabled' : ''}${busy ? ' aria-busy="true" class="busy"' : ''}>
      ${busy ? '<span class="ta-spin" aria-hidden="true"></span>' : ic(ico)}${t(busy ? (m === 'server' ? 'Envoi…' : 'Reprise…') : label)}</button>`;
  };
  return `<div class="ta-head-top"><div class="ta-state">${icon}${state}</div>
      <div class="ta-head-act">${extra}${gear ? `<button class="ta-gear" data-ta-gear aria-expanded="${openSec.has('settings')}" title="${escapeHtml(t('Réglages'))}">${ic('settings')}</button>` : ''}</div></div>
    <div class="pf-seg ta-mode" role="radiogroup" aria-label="${escapeHtml(t('Envoi'))}">
      ${btn('off', 'pause', 'Arrêté')}${btn('here', 'send', 'Ici')}${btn('server', 'moon', 'Sur le serveur')}</div>
    <small class="ta-head-sub">${flash ? escapeHtml(flash) : sub}</small>`;
}

/** Le panneau des réglages, sous l'en-tête : trois lignes, rien de plus. */
function settingsHtml(cfg, sites) {
  const row = (label, body, tip = '') => `<div class="ta-set-row"><span${tip ? ` title="${escapeHtml(tip)}"` : ''}>${label}</span><div>${body}</div></div>`;
  return `<section class="pf-card ta-card ta-set">
      ${row(t('Sites'), `<div class="ta-chips">${Object.entries(sites).map(([k, s]) => siteChip(k, s)).join('')}</div>`)}
      ${row(t('Rythme'), `<div class="pf-seg sm" role="radiogroup" aria-label="${escapeHtml(t('Intervalle'))}">${INTERVALS.map(m =>
        `<button role="radio" aria-checked="${m === cfg.interval}" data-ta-int="${m}">${m ? m + '′' : t('Malin')}</button>`).join('')}</div>`,
        t("Malin : chaque site au rythme exact de sa limite du jour. Rolimon's toutes les 26 min (55 par jour), RoUtility toutes les 24 min (60 par jour, ta plus vieille annonce laisse la place)."))}
      ${row(t('Serveur'), `<div class="pf-seg sm" role="radiogroup" aria-label="${escapeHtml(t('Durée'))}">${RELAY_HOURS.map(h =>
        `<button role="radio" aria-checked="${h === relayHours}" data-ta-hours="${h}">${h ? h + ' h' : '∞'}</button>`).join('')}</div>`,
        t('Tes sessions Rolimon’s et RoUtility (pas Roblox) partent chiffrées, et sont effacées à la reprise, à l’échéance ou au premier refus du site.'))}
      <small class="ta-why">${cfg.interval ? t('Une annonce par site à cet intervalle, dans la limite du site.') : t("Malin : Rolimon's toutes les 26 min, RoUtility toutes les 24 min, pile leur limite du jour.")}</small>
    </section>`;
}

/**
 * Pendant le relais, un autre onglet : le serveur a la main. Rien ne se modifie ici (l'annonce, les sites, le
 * rythme sont ceux du serveur) ; « Reprendre ici » rend la main au navigateur, et tout redevient modifiable.
 */
function relayView(cfg, sites, all) {
  const lastOk = cfg.log.find(l => l.result === 'ok');
  const today = todayCount(cfg);
  const onServer = Object.fromEntries(Object.entries(sites).filter(([k]) => (cfg.relay.sites || []).includes(k)).map(([k, s]) => [k, { ...s, on: true }]));
  const rows = siteRows(cfg, onServer, cfg.relay.next || {});
  const until = cfg.relay.until
    ? t("Jusqu'à {h}", { h: new Date(cfg.relay.until).toLocaleString(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' }) })   // la langue de RoNote, pas celle du navigateur
    : t('Jusqu’à ce que tu reprennes ici');
  return `<div class="pf-list ta">
      <section class="ta-head live server">
        ${headHtml(cfg, { mode: 'server', ready: true, state: t('Sur le serveur'), icon: ic('moon'),
          sub: relayBusy === 'pull' ? t('Le serveur rend la main : journal et derniers tirages reviennent ici.')
            : `${escapeHtml(until)} · ${t('tu peux éteindre ton PC. Pour modifier l’annonce, choisis Ici.')}` })}
        <div class="w-facts">
          ${fact(t("Aujourd'hui"), String(today), t('annonces publiées'))}
          ${fact(t('Dernière'), lastOk ? timeAgo(lastOk.at) : '–', lastOk ? escapeHtml(sites[lastOk.site]?.name || lastOk.site) : '')}
        </div>
        ${rows ? `<div class="ta-nexts">${rows}</div>` : ''}
      </section>
      <section class="pf-card ta-card"><h3>${t('Annonce en ligne')}</h3>
        ${adPreview(cfg, all, true)}
      </section>
      <details class="pf-card ta-card ta-hist ta-log-c" open><summary>${ic('journal')}<b>${t('Derniers envois')}</b><small>${cfg.log.length}</small>${ic('chevron')}</summary>
        ${logHtml(cfg, sites)}
      </details>
    </div>`;
}

function paint(root) {
  if (!res?.cfg) { root.innerHTML = `<div class="empty"><b>${t('Chargement…')}</b></div>`; return; }
  if (res.locked) { root.innerHTML = `<div class="pf-list ta">${lockHtml(res)}</div>`; return; }
  // Chaque clic redessine : seuls les nœuds qui changent bougent (vignettes, défilement de la liste, focus intacts).
  const { cfg, sites } = res;
  const all = inventory();
  if (cfg.relay) {   // le serveur a la main : une vue à part, en lecture seule
    const scroller = root.closest('main, #list, body') || root, scroll = scroller.scrollTop;
    morph(root, relayView(cfg, sites, all));
    scroller.scrollTop = scroll;
    return;
  }
  const asked = cfg.items.length + cfg.tags.length;
  const anySite = Object.entries(sites).some(([k, s]) => cfg.sites[k] && s.on);
  const ready = (cfg.offer.length || (cfg.alea && all.length)) && asked && anySite;   // Aléatoire : le tirage remplit l'offre
  const scroller = root.closest('main, #list, body') || root, scroll = scroller.scrollTop;   // un clic redessine tout : on reste où on était
  const lastOk = cfg.log.find(l => l.result === 'ok');
  const todo = !anySite ? 'Coche au moins un site.' : !(cfg.offer.length || (cfg.alea && all.length)) ? 'Choisis au moins un item à offrir.' : 'Choisis au moins un tag ou un item demandé.';
  const byId = new Map(all.map(i => [tradeId(i), i]));
  const offered = cfg.offer.reduce((sum, id) => sum + (byId.get(id)?.value || 0), 0);
  const rows = siteRows(cfg, sites, localNext(cfg, sites));
  const sub = relayBusy === 'push' ? t('Le serveur reçoit ton annonce et publie la première tout de suite : quelques secondes.')
    : cfg.on ? t('Ce navigateur publie tant que RoNote est ouvert dans Chrome.')
    : t('Choisis Ici pour publier depuis ce navigateur, ou Sur le serveur pour continuer PC éteint.');
  const editing = openSec.has('edit') || !ready;   // une annonce incomplète s'ouvre d'office
  morph(root, `<div class="pf-list ta">
      <section class="ta-head${cfg.on ? ' live' : ''}">
        ${headHtml(cfg, { mode: cfg.on ? 'here' : 'off', ready, state: t(cfg.on ? 'En ligne' : 'Arrêté'), icon: '<span class="ta-pulse"></span>', sub, gear: true,
          extra: ready && cfg.on ? `<button class="ta-btn ghost" data-ta-now title="${escapeHtml(t('Publier maintenant, dans le délai propre à chaque site'))}">${ic('send')}${t('Publier')}</button>` : '' })}
        <div class="w-facts">
          ${fact(t("Aujourd'hui"), String(todayCount(cfg)), t('annonces publiées'))}
          ${fact(t('Dernière'), lastOk ? timeAgo(lastOk.at) : '–', lastOk ? escapeHtml(sites[lastOk.site]?.name || lastOk.site) : '')}
        </div>
        ${rows ? `<div class="ta-nexts">${rows}</div>` : ''}
        ${ready ? '' : `<div class="w-warn">${ic('alert')} ${t(todo)}</div>`}
      </section>
      ${openSec.has('settings') ? settingsHtml(cfg, sites) : ''}

      <section class="pf-card ta-card"><div class="ta-card-h"><h3>${t('Ton annonce')}</h3>
          <small>${cfg.alea ? t('Aléatoire') : offered ? money(offered) : `${cfg.offer.length}/${MAX}`} ${ic('swap')} ${asked}/${MAX}</small></div>
        ${all.length ? `<div class="ta-presets">${Object.entries(PRESETS).map(([k, p]) =>
          `<button data-ta-preset="${k}" title="${escapeHtml(t(p.hint))}"${k === 'random' && cfg.alea ? ' class="on"' : ''}>${escapeHtml(t(p.label))}</button>`).join('')}</div>` : ''}
        ${cfg.alea ? `<small class="ta-why">${t('Aléatoire : 4 nouveaux items (value 1 000 et plus) à chaque envoi. Choisis un autre modèle ou un item pour arrêter.')}</small>` : ''}
        ${adPreview(cfg, all)}
        ${robuxRow(cfg, all)}
        <button class="ta-link ta-edit" data-ta-edit aria-expanded="${editing}">${ic('chevron')}${t(editing ? 'Fermer l’éditeur' : 'Choisir les items, le message…')}</button>
        ${editing ? `<div class="ta-editor">${pickerHtml(cfg, all)}
          <label class="ta-note"><span>${t("Message de l'annonce")} <small>(RoUtility)</small></span>
            <input class="ta-q" type="text" maxlength="200" data-ta-note value="${escapeHtml(cfg.note || '')}" placeholder="${escapeHtml(t('Ex. : ouvert aux overpays, pas de lowball'))}"></label></div>` : ''}
      </section>

      ${sec('configs', 'download', t('Configurations'), (cfg.saved || []).length, `
        ${(cfg.saved || []).length ? `<ul class="ta-saved">${cfg.saved.map((c, n) => `<li>
          <button class="ta-saved-n" data-ta-load="${n}" title="${escapeHtml(t('Charger cette configuration'))}"><b>${escapeHtml(c.name)}</b>
            <small>${t('{o} offerts · {d} demandés', { o: c.ad.offer.length, d: c.ad.items.length + c.ad.tags.length })}</small></button>
          <button class="ta-x" data-ta-del="${n}" title="${escapeHtml(t('Supprimer'))}">${ic('x')}</button></li>`).join('')}</ul>` : ''}
        <div class="ta-cfg-row"><input class="ta-q" type="text" maxlength="40" data-ta-name placeholder="${escapeHtml(t('Nom de la configuration'))}">
          <button class="ta-btn" data-ta-savecfg>${ic('plus')}${t('Enregistrer')}</button></div>
        <div class="ta-cfg-row">
          <button class="ta-btn" data-ta-export>${ic('download')}${t('Exporter')}</button>
          <button class="ta-btn" data-ta-copy>${ic('copy')}${t('Copier')}</button>
          <button class="ta-btn" data-ta-import>${ic('upload')}${t('Importer')}</button>
          <input type="file" accept=".json,application/json" data-ta-file hidden>
        </div>
        <small class="ta-why">${t("Un fichier .json garde l'annonce, les filtres, les exclus et le rythme : à réimporter ou à partager.")}</small>`)}

      ${sec('log', 'journal', t('Derniers envois'), cfg.log.length, logHtml(cfg, sites))}
    </div>`);
  scroller.scrollTop = scroll;
}

async function load(root) {
  res = await send({ type: 'ronote:tradeads-get' }).catch(() => null);
  if (root.dataset.tab === 'tradeads') paint(root);
  refreshAsk(root);
}

/** Vignette, nom et value des items demandés : le catalogue déjà en cache du worker, une fois par item. */
async function refreshAsk(root) {
  const inInv = new Set(inventory().map(tradeId));
  const miss = [...(res?.cfg?.items || []), ...(res?.cfg?.offer || []).filter(id => !inInv.has(id))].filter(id => !askInfo.has(id));
  if (!miss.length) return;
  const r = await send({ type: 'ronote:catalog-search', ids: miss.map(assetId => ({ assetId })) }).catch(() => null);
  for (const i of r?.items || []) askInfo.set(i.assetId, i);
  if (r?.items?.length && root.dataset.tab === 'tradeads') paint(root);
}

const withCfg = (cfg) => ({ ...res, cfg, sites: Object.fromEntries(Object.entries(res.sites || {}).map(([k, s]) => [k, { ...s, on: !!cfg.sites[k] }])) });
let saveSeq = 0;

/** Le changement s'affiche tout de suite (même nettoyage que le worker), l'écriture suit ; seule la
 *  réponse du DERNIER enregistrement est reprise, pour qu'un clic rapide ne soit pas défait puis refait. */
async function save(root, patch) {
  const seq = ++saveSeq;
  res = withCfg(sanitize(patch, res.cfg));
  paint(root);
  const r = await send({ type: 'ronote:tradeads-save', patch }).catch(() => null);
  if (seq !== saveSeq) return;
  if (r?.cfg) res = withCfg(r.cfg);
  paint(root);
  refreshAsk(root);
}
function say(root, msg) {
  flash = msg;
  paint(root);
  setTimeout(() => { if (flash !== msg) return; flash = ''; if (root.dataset.tab === 'tradeads') paint(root); }, Math.max(4000, msg.length * 70));   // un long message se lit
}
const exportText = (cfg) => JSON.stringify({ ronote: 'tradeads', v: 1, ad: pickAd(cfg) }, null, 2);

const toggle = (arr, v) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);
let searchTimer = 0, invTimer = 0, searchSeq = 0;
let liveTimer = 0;
let relayStop = false;   // la reprise en cours finit par « Arrêté »
let relayBusy = '';   // 'push' | 'pull' : l'appel au serveur est en route (bouton en chargement, un seul clic compte)
let relayHours = 0;   // par défaut : jusqu'à la reprise
const RELAY_ERR = {
  permission: "Autorisation refusée : RoNote ne peut pas lire tes sessions.",
  no_session: 'Aucune session trouvée pour {sites} : clique sur « Se connecter » à côté du site. Si ça revient, ton navigateur bloque les cookies du site : autorise-les dans ses réglages de cookies (par exemple [*.]rolimons.com dans les sites autorisés), puis reconnecte-toi.',
  site_perm: 'RoNote n’a pas accès à {sites} : autorise l’accès quand le navigateur le demande, ou dans les réglages de l’extension (Accès aux sites).',
  elite: 'Publier depuis le serveur, PC éteint, est réservé à RoNote Elite. Ici, tes annonces partent tant que ton navigateur est ouvert.',
  premium: 'Réservé aux abonnés, comme l’auto-post.', empty_ad: 'Ton annonce est vide.',
  network: 'Serveur Neuronal injoignable, réessaie.'
};

/** Reprendre la main (« Ici ») ; `stop` : puis tout couper (« Arrêté »). */
async function pullRelay(listEl, stop) {
  relayBusy = 'pull'; relayStop = stop; paint(listEl);
  const r = await send({ type: 'ronote:tradeads-resume' }).catch(() => null);
  if (r?.cfg && stop) await send({ type: 'ronote:tradeads-save', patch: { on: false } }).catch(() => null);
  relayBusy = ''; relayStop = false;
  await load(listEl);
  say(listEl, !r?.cfg ? t(RELAY_ERR.network) : stop ? t('Repris ici et arrêté.') : t('Repris ici : le navigateur publie de nouveau.'));
}

/** « Sur le serveur » : la permission au clic (Chrome ne la propose que sur un geste), puis l'annonce part. */
async function pushRelay(listEl) {
  if (relayBusy) return;
  if (!res?.elite) return say(listEl, t(RELAY_ERR.elite));
  relayBusy = 'push';   // avant la question d'autorisation : un second clic pendant qu'elle s'ouvre ne compte pas
  // Les cookies ET l'accès aux sites cochés : Chrome (« au clic ») et Firefox laissent retirer celui de Rolimon's.
  const perms = { permissions: ['cookies'], origins: sessionOrigins(res?.cfg?.sites), ...dataConsent('authenticationInfo') };
  if (!(await B.permissions.request(perms).catch(() => false))) { relayBusy = ''; return say(listEl, t(RELAY_ERR.permission)); }
  paint(listEl);
  const r = await send({ type: 'ronote:tradeads-relay', hours: relayHours }).catch(() => null);
  relayBusy = '';
  await load(listEl);
  const names = (r?.sites || Object.keys(res?.cfg?.sites || {}).filter(k => res.cfg.sites[k])).map(k => res?.sites?.[k]?.name || k).join(', ');
  const sansEux = (r?.missing || []).map(k => res?.sites?.[k]?.name || k).join(', ');
  say(listEl, r?.cfg ? t('Le serveur a pris le relais.') + (sansEux ? ' ' + t('Sans {sites} : aucune session, clique sur « Se connecter » puis relance.', { sites: sansEux }) : '')
    : t(RELAY_ERR[r?.error] || RELAY_ERR.network, { sites: names }) + (r?.diag ? ` (${t('code')} ${r.diag})` : ''));
}

/** « Tirer » : le worker refait les tirages (offre et demande aléatoires) sans rien publier. */
async function drawNow(listEl) {
  await send({ type: 'ronote:tradeads-draw' }).catch(() => null);
  await load(listEl);
}

/** Dessine l'onglet dans `listEl` ; les clics sont câblés une seule fois sur lui. */
export function renderTradeAds(listEl, portfolioReport, hideAmounts = false) {
  report = portfolioReport;
  hidden = hideAmounts;
  if (!listEl.dataset.taBound) {
    listEl.dataset.taBound = '1';
    listEl.addEventListener('click', async (e) => {
      if (listEl.dataset.tab !== 'tradeads' || !res?.cfg) return;
      if (res.cfg.relay && !e.target.closest('[data-ta-mode]')) return;   // lecture seule pendant le relais : seul le choix d'envoi répond
      const el = e.target.closest('[data-ta-offer], [data-ta-unoffer], [data-ta-tag], [data-ta-item], [data-ta-int], [data-ta-login], [data-ta-now], [data-ta-preset], [data-ta-pick], [data-ta-excl], [data-ta-showx], [data-ta-load], [data-ta-del], [data-ta-savecfg], [data-ta-export], [data-ta-copy], [data-ta-import], [data-ta-more], [data-ta-draw], [data-ta-hours], [data-ta-mode], [data-ta-edit], [data-ta-gear], [data-ta-sitebtn], [data-ta-robuxmax]');
      if (!el) return;
      const { cfg } = res;
      const d = el.dataset;
      if (d.taHours) { relayHours = Number(d.taHours); paint(listEl); }
      else if (d.taMode) {
        if (relayBusy) return;
        if (cfg.relay) { if (d.taMode !== 'server') await pullRelay(listEl, d.taMode === 'off'); }
        else if (d.taMode === 'server') await pushRelay(listEl);
        else if ((d.taMode === 'here') !== !!cfg.on) save(listEl, { on: d.taMode === 'here' });
      } else if ('taEdit' in d) { openSec.has('edit') ? openSec.delete('edit') : openSec.add('edit'); paint(listEl); }
      else if ('taGear' in d) { openSec.has('settings') ? openSec.delete('settings') : openSec.add('settings'); paint(listEl); }
      else if (d.taSitebtn) save(listEl, { sites: { [d.taSitebtn]: !cfg.sites[d.taSitebtn] } });
      else if ('taMore' in d) { listCap += LIST_STEP; paint(listEl); }
      else if ('taDraw' in d) { el.disabled = true; await drawNow(listEl); }
      else if (d.taPick) { pickTab = d.taPick; paint(listEl); }
      else if (d.taExcl) save(listEl, { exclude: toggle(cfg.exclude || [], Number(d.taExcl)) });
      else if ('taShowx' in d) { showExcluded = !showExcluded; paint(listEl); }
      else if (d.taLoad) { const c = cfg.saved[Number(d.taLoad)]; if (c) { await save(listEl, c.ad); say(listEl, t('« {n} » chargée', { n: c.name })); } }
      else if (d.taDel) save(listEl, { saved: cfg.saved.filter((_, n) => n !== Number(d.taDel)) });
      else if ('taSavecfg' in d) {
        const name = listEl.querySelector('[data-ta-name]')?.value.trim() || t('Config {n}', { n: cfg.saved.length + 1 });
        await save(listEl, { saved: [...cfg.saved.filter(c => c.name !== name), { name, ad: pickAd(cfg) }] });
        say(listEl, t('« {n} » enregistrée', { n: name }));
      } else if ('taExport' in d) {
        const url = URL.createObjectURL(new Blob([exportText(cfg)], { type: 'application/json' }));
        Object.assign(document.createElement('a'), { href: url, download: 'ronote-tradeads.json' }).click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } else if ('taCopy' in d) {
        const ok = await navigator.clipboard.writeText(exportText(cfg)).then(() => true, () => false);
        say(listEl, ok ? t('Configuration copiée') : t('Copie refusée par le navigateur'));
      } else if ('taImport' in d) listEl.querySelector('[data-ta-file]')?.click();
      else if (d.taUnoffer) save(listEl, { offer: cfg.offer.filter((_, n) => n !== Number(d.taUnoffer)) });   // une case = un exemplaire
      else if (d.taOffer) {
        // Un clic ajoute un exemplaire de plus tant qu'on en possède et qu'il reste une case ; ensuite il les retire tous.
        const id = Number(d.taOffer), have = cfg.offer.filter(x => x === id).length;
        const owned = inventory().find(i => tradeId(i) === id)?.count || 1;
        if (have < owned && cfg.offer.length < MAX) save(listEl, { offer: [...cfg.offer, id] });
        else if (have) save(listEl, { offer: cfg.offer.filter(x => x !== id) });
      } else if (d.taTag) {
        const next = toggle(cfg.tags, d.taTag);
        if (next.length + cfg.items.length <= MAX) save(listEl, { tags: next });
      } else if (d.taItem) {
        const next = toggle(cfg.items, Number(d.taItem));
        const f = found.find(i => i.assetId === Number(d.taItem));
        if (f) askInfo.set(f.assetId, f);
        if (next.length + cfg.tags.length <= MAX) save(listEl, { items: next });
      } else if (d.taInt) save(listEl, { interval: Number(d.taInt) });
      else if (d.taPreset) { const ad = presetAd(d.taPreset, inventory(), tradeId, filtersOf(cfg)); if (ad) save(listEl, ad); }
      else if (d.taLogin) {
        // L'autorisation est demandée ici, au clic : Chrome n'accepte la question que sur un geste de l'utilisateur.
        // Une seule question (un second appel après la première réponse n'aurait plus le geste) : l'accès au site,
        // `cookies`, et pour Rolimon's l'accès à rolimons.com (ses cookies de domaine ne se lisent pas sans). Au retour
        // de la connexion, le worker vérifie que la session est bien là, et la joint lui-même si le navigateur l'isole.
        // Tout refusé : on continue seulement si l'accès au site, lui, est déjà là.
        const { origin, cookieOrigin } = res.sites[d.taLogin] || {};
        const origins = [origin, cookieOrigin].filter(Boolean);
        const ok = await B.permissions.request({ permissions: ['cookies'], origins }).catch(() => false);
        if (!ok && origin && !(await B.permissions.contains({ origins: [origin] }).catch(() => false))) return;
        await send({ type: 'ronote:tradeads-login', site: d.taLogin }).catch(() => null);
        load(listEl);   // panneau latéral : il reste ouvert, on relit l'état
      } else if ('taRobuxmax' in d) save(listEl, { robux: cfg.robux >= ROBUX_MAX ? 0 : ROBUX_MAX });   // Max ↔ aucun
      else if ('taNow' in d) {
        el.disabled = true;
        await send({ type: 'ronote:tradeads-post' }).catch(() => null);
        load(listEl);
      }
    });
    listEl.addEventListener('toggle', (e) => {
      const id = e.target?.dataset?.taSec;
      if (id) e.target.open ? openSec.add(id) : openSec.delete(id);
    }, true);   // « toggle » ne remonte pas : on l'écoute à la descente
    listEl.addEventListener('change', (e) => {
      if (listEl.dataset.tab !== 'tradeads' || !res?.cfg) return;
      const el = e.target;
      if ('taOn' in el.dataset) save(listEl, { on: el.checked });
      else if (el.dataset.taSite) save(listEl, { sites: { [el.dataset.taSite]: el.checked } });
      else if ('taNoeggs' in el.dataset) save(listEl, { noEggs: el.checked });
      else if ('taMin' in el.dataset) save(listEl, { minValue: Number(el.value) });
      else if ('taNoproj' in el.dataset) save(listEl, { noProjected: el.checked });
      else if ('taSort' in el.dataset) { invSort = SORTS[el.value] ? el.value : 'value'; paint(listEl); }
      else if ('taNote' in el.dataset) save(listEl, { note: el.value });
      else if ('taRobux' in el.dataset) save(listEl, { robux: Number(el.value) || 0 });
      else if ('taReqalea' in el.dataset) save(listEl, { reqAlea: el.checked }).then(() => el.checked && drawNow(listEl));
      else if ('taOp' in el.dataset) save(listEl, { op: Number(el.value) }).then(() => res?.cfg?.reqAlea && drawNow(listEl));
      else if ('taFile' in el.dataset && el.files?.[0]) {
        el.files[0].text().then(async (txt) => {
          const ad = parseConfigFile(txt);
          if (!ad) return say(listEl, t("Ce fichier n'est pas une configuration RoNote"));
          await save(listEl, ad);
          say(listEl, t('Configuration importée'));
        });
      }
    });
    listEl.addEventListener('input', (e) => {
      if (listEl.dataset.tab !== 'tradeads') return;
      if ('taInvq' in (e.target.dataset || {})) {   // recherche locale dans l'inventaire : redessine sans perdre le curseur
        invQuery = e.target.value;
        listCap = LIST_STEP;
        clearTimeout(invTimer);   // un seul dessin par pause de frappe, pas un par lettre
        invTimer = setTimeout(() => {
          paint(listEl);
        }, 120);
        return;
      }
      if (!('taQ' in (e.target.dataset || {}))) return;
      query = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(async () => {
        const seq = ++searchSeq;
        const r = await send({ type: 'ronote:catalog-search', query }).catch(() => null);
        if (seq !== searchSeq) return;   // la réponse d'une frappe dépassée n'écrase pas la plus récente
        // un visage (bundle) se demande sous son ancien asset, comme il s'offre : avant le 18 déc., il était écarté
        // un bundle sans visage (The Jade Catseye) : sous son id de bundle, Rolimon's l'accepte en demande depuis le 27 déc.
        found = (r?.items || []).map(i => ({ ...i, assetId: i.assetId || i.legacyAssetId || i.bundleId || 0 })).filter(i => i.assetId > 0);
        paint(listEl);
      }, 250);
    });
  }
  paint(listEl);
  load(listEl);
  clearInterval(liveTimer);
  // Pendant le relais : l'état du serveur chaque minute, sans redessiner sous un champ en cours de frappe.
  liveTimer = setInterval(() => {
    if (listEl.dataset.tab !== 'tradeads' || !listEl.isConnected) return clearInterval(liveTimer);
    if (!res?.cfg?.relay || document.visibilityState !== 'visible' || listEl.contains(document.activeElement)) return;
    load(listEl);
  }, 60e3);
}
