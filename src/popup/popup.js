import { melt } from '../wrapped/noel.js';
import { B, dataConsent } from '../common/shim.js';
import { mountQuickCode } from './autocode-quick.js';
import { takeSetupFlag, SETUP_FLAG } from '../common/autocode-beside.js';
import { NEURONAL } from '../common/defaults.js';
import {
  fmtNum, fmtPct, fmtFull, fmtSigned, fmtDate, timeAgo, timeUntil, toneOf, escapeHtml, inSeason, yearOf
} from '../common/utils.js';
import { DEMAND_LABEL, TREND_LABEL } from '../common/roli.js';
import { t, p as plural, locale } from '../common/i18n.js';
import { ic, fillIcons } from '../common/icons.js';
import { partnerTimeline, partnerStats, accountAge, YOUNG_ACCOUNT_DAYS } from '../common/player.js';
import { withDefaults, withPulse, keepWithToday, SEND_LIMIT, sentWindow } from '../common/state.js';
import { $, send, ask, applyLang as applyPageLang, onStoredChange, factHtml, REDUCED_MOTION } from '../common/ui.js';
import { renderProfiles } from './profiles.js';
import { renderDeals, compose, prefs as dealPrefs, AUTOFILL_LEGACY } from './deals.js';
import { renderQuickJoins } from './quickjoin.js';
import { renderMyItems } from './myitems.js';
import { renderWatchlist } from './watchlist.js';
import { renderRoliDeals } from './roli-deals.js';
import { renderValueChanges } from './vchanges.js';
import { renderTracked } from './tracked.js';
import { nwTradeCard } from './nwcard.js';
import { lockHtml } from './lock.js';
import { RANGES, WALLET_SERIES, HERO_LABEL, WALLET_KEY, rangeStart } from '../flex/wallet.js';
import { goalHtml, mountGoalEditor } from './goal.js';
import { openOverlay, captureFocus, releaseFocus } from './overlay.js';
import { askTwoStepCode, failText } from './twostep.js';
import { fluidHover } from '../common/fluid.js';
import { MASS_SEND } from '../common/flags.js';
import {
  setMoneyFormat, seriesText, orderedSeries, toggleSeries, downsample, chartModel, smoothPath,
  chartHtml, legendHtml, mountChart, seriesChips, renderRangedChart
} from './chart.js';

// Ouvert dans la barre laterale (reglage `sidePanel`) : la page prend toute
// la place offerte au lieu des 420 x 600 du popup.
const IN_PANEL = new URLSearchParams(location.search).has('panel');

/*
 * Chargés à la demande (18 nov.) : pile ou face, trade ads, la feuille de partage (avec son encodeur GIF
 * et ses fonds) et l'éditeur de contre-offre font ~90 Ko qu'on n'ouvre que rarement. Ils ne sont plus
 * lus à chaque ouverture du popup, seulement la première fois qu'on en a besoin (puis gardés).
 * Une fois chargé, chacun reste dans sa variable : les écouteurs synchrones (clavier) s'en servent.
 */
const lazy = (load) => { let p = null; const get = () => (p ||= load().then(m => (get.mod = m))); return get; };
const coinMod = lazy(() => import('./coinflip.js'));
const tradeAdsMod = lazy(() => import('./tradeads.js'));
const counterMod = lazy(() => import('./counter.js'));
if (IN_PANEL) document.documentElement.classList.add('in-panel');
// Fenetre courante, lue d'avance : `sidePanel.open()` exige le geste de
// l'utilisateur, et l'attendre au moment du clic le ferait perdre.
let windowId = null;
B.windows?.getCurrent?.().then(w => { windowId = w.id; }, () => {});
// Le cadenas de l'en-tête : le code 2FA automatique sans passer par les réglages (autocode-quick.js).
const paintQuickCode = mountQuickCode($('#btn-2fa'), { getUserId: () => data?.state?.userId, getWindowId: () => windowId, inPanel: IN_PANEL });
// Barre latérale : « Activer à côté de Roblox » vient d'être cliqué (ici ou dans le popup) → l'assistant.
if (IN_PANEL) {
  const toSetup = () => takeSetupFlag().then(on => { if (on) location.replace('../options/autocode.html?panel=1'); });
  toSetup();
  B.storage?.onChanged?.addListener((c, area) => { if (area === 'session' && c[SETUP_FLAG]?.newValue) toSetup(); });
}

const listEl = $('#list');
fillIcons(document);   // les icônes écrites en dur dans popup.html

/* Repères d'un objet : diamant « rare » et Lucky Cat de Rolimon's, dessinés
   par content/item-marks.js comme sur la page Roblox. `lucky` est l'exemplaire
   tiré en ce moment, que le service worker range sous `luckyCat`. */
const MARKS = globalThis.RoNoteMarks;
let lucky = null;
if (MARKS) document.head.append(Object.assign(document.createElement('style'), { textContent: MARKS.INLINE_CSS }));
const showsRare = (i) => !!MARKS && data.settings?.showRare !== false && !!i.rare;
const showsLucky = (i) => !!MARKS && data.settings?.showLuckyCat !== false && MARKS.isLucky(lucky, i);
const marksHtml = (i) => (showsLucky(i) ? MARKS.inline.lucky(lucky) : '') + (showsRare(i) ? MARKS.inline.rare() : '');
const marksSig = () => [data.settings?.showRare, data.settings?.showLuckyCat, lucky?.uaid || 0];

let data = { settings: null, state: null, history: [], portfolio: [], report: null };
let tab = 'home';
const cards = { inbound: new Map(), outbound: new Map(), completed: new Map() };
const failures = { inbound: new Map(), outbound: new Map(), completed: new Map() };

/**
 * PAS SEULEMENT LES 25 DERNIERS.
 *
 * La vérification ne relève que le haut de chaque liste (25 trades). La suite
 * se charge page par page en arrivant en bas : `cursor` vaut undefined tant que
 * rien n'est chargé, null une fois au bout. La première page recouvre le
 * relevé ; les doublons sont écartés à l'affichage.
 */
const SNAPSHOT_SIZE = 25;   // trades relevés à chaque vérification (service worker)
const LIST_KINDS = ['inbound', 'outbound', 'completed'];
const freshMore = () => ({ trades: [], cursor: undefined, loading: false, error: '' });
const more = Object.fromEntries(LIST_KINDS.map(k => [k, freshMore()]));

/** La liste complète d'un onglet : le relevé de la vérification, puis la suite chargée. */
function listOf(kind) {
  const snap = data.state?.snapshot?.[kind] || [];
  const extra = more[kind]?.trades;
  // Relevé incomplet : toute la liste y tient, la suite chargée plus tôt est périmée.
  if (!extra?.length || snap.length < SNAPSHOT_SIZE) return snap;
  const seen = new Set(snap.map(x => x.tradeId));
  return snap.concat(extra.filter(x => !seen.has(x.tradeId)));
}

/** Il reste des trades à charger sous cette liste. */
const hasMore = (kind) => (data.state?.snapshot?.[kind] || []).length >= SNAPSHOT_SIZE && more[kind]?.cursor !== null;

/** Un trade refusé ou annulé quitte ses cartes, ses échecs et la suite chargée. */
function forgetTrade(id) {
  for (const k of LIST_KINDS) {
    cards[k].delete(id);
    failures[k].delete(id);
    more[k].trades = more[k].trades.filter(x => x.tradeId !== id);
  }
}
const shownCards = new Set();   // cartes deja montrees evaluees : leur arrivee ne se rejoue pas
let zoomed = null;              // trade (ou objet) affiche en grand, ou null

/** Filtre de chaque liste. Il ne regarde que ce popup : « Tous » à chaque ouverture. */
const listFilter = { inbound: 'all', outbound: 'all', completed: 'all', history: 'all' };

const tradeUrl = (id) => `https://www.roblox.com/trades?tradeId=${id}`;

const KIND_ICON = {
  inbound: 'inbox', counter: 'counter', completed: 'check-circle', outbound: 'send',
  outbound_accepted: 'party', outbound_declined: 'x-circle', outbound_countered: 'counter',
  outbound_expired: 'clock', trade_error: 'alert', declined_by_me: 'ban', accepted_by_me: 'check-circle',
  countered_by_me: 'counter', sent_by_me: 'send'
};

/** Ce que raconte chaque ligne du journal, et sa couleur. */
const KIND_INFO = {
  inbound:            { label: 'Nouveau trade reçu', tone: 'accent' },
  counter:            { label: 'Contre-offre reçue', tone: 'accent' },
  completed:          { label: 'Trade complété', tone: 'win' },
  outbound_accepted:  { label: 'Ton trade a été accepté', tone: 'win' },
  outbound_declined:  { label: 'Ton trade a été refusé', tone: 'loss' },
  outbound_countered: { label: 'Ton trade a été contré', tone: 'warn' },
  outbound_expired:   { label: 'Ton trade a expiré', tone: 'even' },
  trade_error:        { label: 'Trade rejeté (erreur Roblox)', tone: 'loss' },
  declined_by_me:     { label: 'Refusé ou annulé depuis RoNote', tone: 'even' },
  accepted_by_me:     { label: 'Accepté depuis RoNote', tone: 'win' },
  countered_by_me:    { label: 'Contre-offre envoyée depuis RoNote', tone: 'accent' },
  sent_by_me:         { label: 'Trade envoyé depuis RoNote', tone: 'accent' },
  revalued:           { label: 'Objet réévalué', tone: 'face' }
};

/** Ce qu'est une ligne du journal : l'accueil, le résumé et les filtres comptent pareil. */
const isReceived = (h) => h.kind === 'inbound' || h.kind === 'counter';
const isDone = (h) => h.kind === 'completed' || h.kind === 'outbound_accepted' || h.kind === 'accepted_by_me';
const BY_ME = new Set(['declined_by_me', 'accepted_by_me', 'countered_by_me', 'sent_by_me']);
const isMuted = (h) => !!h.skipped && !BY_ME.has(h.kind);
const isRated = (h) => h.get != null && h.give != null;
const netOf = (list) => list.reduce((s, h) => s + (h.get - h.give), 0);

const STATUS_LABEL = {
  Open: 'En attente', Pending: 'En cours', Processing: 'En cours',
  Completed: 'Accepté', Declined: 'Refusé', Countered: 'Contré',
  Expired: 'Expiré', RejectedDueToError: 'Rejeté (erreur)',
  InterventionRequired: 'Intervention Roblox', Unknown: ''
};

const BASIS_SHORT = { value: 'Value', rap: 'RAP', prudent: 'Prudent' };

/**
 * Durées relatives qui avancent seules : le minuteur de fin de fichier réécrit
 * leur texte, sans reconstruire la liste qui les contient.
 */
const msOf = (at) => (typeof at === 'number' ? at : Date.parse(at) || 0);
const agoHtml = (at) => `<span data-ago="${msOf(at)}">${timeAgo(msOf(at))}</span>`;
const untilHtml = (at) => `<span data-until="${msOf(at)}">${timeUntil(msOf(at))}</span>`;

/* ================================ entête ================================ */

function renderHeader() {
  const { settings, state } = data;
  globalThis.rnSkin?.(settings?.uiTheme);
  renderMe();
  paintQuickCode();

  const inb = state?.inboundCount || 0;
  $('#cnt-inbound').textContent = inb || '';
  $('#cnt-inbound').classList.toggle('zero', !inb);

  const trackedCount = Object.keys(state?.tracked || {}).length;
  $('#cnt-tracked').textContent = trackedCount || '';
  $('#cnt-tracked').classList.toggle('zero', !trackedCount);

  $('#btn-resume').hidden = !settings || !!settings.enabled;
  // Le bouton de pause de l'en-tête, à côté de « Vérifier » : il devient « Reprendre », teinté, quand c'est en pause.
  const paused = !!settings && !settings.enabled, pauseBtn = $('#btn-pause');
  if (pauseBtn.classList.contains('off') !== paused || !pauseBtn.dataset.set) {
    pauseBtn.dataset.set = '1';
    pauseBtn.classList.toggle('off', paused);
    pauseBtn.innerHTML = ic(paused ? 'play' : 'pause');
    pauseBtn.title = t(paused ? 'Reprendre la surveillance' : 'Mettre en pause');
    pauseBtn.setAttribute('aria-label', pauseBtn.title);
  }
  document.body.classList.toggle('paused', !!settings && !settings.enabled);

  const dot = $('#dot'), txt = $('#status-text');
  dot.className = 'dot';
  if (!settings?.enabled) {
    dot.classList.add('warn');
    txt.textContent = t('Surveillance en pause');
  } else if (state?.lastError) {
    dot.classList.add('err');
    txt.textContent = state.lastError.message;
  } else if (state?.lastOkAt) {
    dot.classList.add('ok');
    txt.textContent = t('Actif · vérifié {ago}', { ago: timeAgo(state.lastOkAt) });
  } else {
    txt.textContent = t('Première vérification en cours…');
  }
  txt.title = txt.textContent;   // dans le pied, un long message d'erreur est coupé : il reste lisible au survol

  // Etat des cotes : combien d'objets connus, et depuis quand. Une table
  // perimee change la lecture de tous les chiffres affiches, ca se dit.
  const cotes = $('#status-cotes');
  if (state?.valueCount) {
    const ago = state.valueTs ? timeAgo(state.valueTs) : '';
    cotes.innerHTML = state.valueStale
      ? ic('clock') + ' ' + escapeHtml(t('cotes {ago}', { ago }))
      : escapeHtml(t('Values {ago}', { ago }));
    cotes.title = t("{n} objets cotés par Rolimon's. La table des values est relue toutes les 5 min : c'est l'heure du dernier relevé.", { n: fmtNum(state.valueCount) });
    cotes.style.color = state.valueStale ? 'var(--warn)' : '';
  } else {
    cotes.textContent = '';
  }

  if (settings) renderQuickJoins($('#quick-joins'), () => data.settings, $('#quick-rail'));

  renderPins();
}

/* ========================== le compte, son menu ==========================
   L'entête ne montre que le compte suivi : portrait, nom, @pseudo. Un clic
   ouvre le menu : les autres comptes déjà vus sur ce navigateur, puis les
   réglages de tous les jours (anonyme, pause, pile ou face). RoNote ne garde
   ni cookie ni jeton : changer de compte se fait avec le sélecteur de
   roblox.com, et le service worker s'en aperçoit à la page suivante. */

const meAvatar = (a) => (a?.avatar
  ? `<img src="${escapeHtml(a.avatar)}" alt="" data-icon="user">`
  : `<span class="me-ini">${escapeHtml(((a?.displayName || a?.name || '?')[0] || '?').toUpperCase())}</span>`);

function currentAccount() {
  const st = data.state || {};
  if (!st.userId) return null;
  const known = (st.accounts || []).find(a => Number(a.id) === Number(st.userId));
  return {
    id: Number(st.userId),
    displayName: st.userName || known?.displayName || '',
    name: st.userLogin || known?.name || '',
    avatar: st.userAvatar || known?.avatar || null
  };
}

function renderMe() {
  const me = currentAccount();
  $('#btn-me').classList.toggle('anon', wallet.hidden);
  // Mode anonyme : le pseudo et le portrait disparaissent aussi (partage d'écran, stream).
  if (wallet.hidden && me) {
    $('#me-av').innerHTML = ic('eye-off');
    $('#me-name').textContent = t('Mode anonyme');
    $('#acct').textContent = t('pseudo masqué');
  } else if (me) {
    $('#me-av').innerHTML = meAvatar(me);
    $('#me-name').textContent = me.displayName || me.name;
    $('#acct').textContent = me.name ? '@' + me.name : '';
  } else {
    $('#me-av').innerHTML = `<img src="../icons/${document.documentElement.dataset.matter || 'glass'}.svg" data-logo alt="">`;
    $('#me-name').textContent = 'RoNote';
    $('#acct').textContent = data.state ? t('Non connecté') : t('Chargement…');
  }
  if ($('#me-menu')) fillMeMenu();
}

const menuRow = (act, icon, label, extra = '') =>
  `<button class="mm-row" role="menuitem" data-mm="${act}">${ic(icon)}<span>${label}</span>${extra}</button>`;
function fillMeMenu() {
  const menu = $('#me-menu');
  if (!menu) return;
  const st = data.state || {};
  const me = currentAccount();
  const others = (st.accounts || []).filter(a => Number(a.id) !== Number(st.userId));
  const anon = wallet.hidden;
  const last = st.portfolioLast;
  const worth = last?.v && !hideAmounts() ? `<span class="mm-worth">${fmtFull(last.v)} <small>value</small></span>` : '';
  const hint = menu.querySelector('.mm-hint:not([hidden])')?.textContent || '';

  const head = me
    ? `<div class="mm-me">
        <span class="me-av lg">${anon ? ic('eye-off') : meAvatar(me)}</span>
        <span class="mm-id"><b>${escapeHtml(anon ? t('Mode anonyme') : (me.displayName || me.name))}</b>
          <small>${anon ? '' : escapeHtml(me.name ? '@' + me.name : '')}</small>${worth}</span>
        <span class="mm-on" title="${escapeHtml(t('Compte suivi par RoNote'))}">${ic('check')}</span>
      </div>`
    : `<div class="mm-me"><span class="me-av lg">${ic('user')}</span><span class="mm-id"><b>${t('Non connecté')}</b>
        <small>${t('Connecte-toi sur roblox.com')}</small></span></div>`;

  const list = others.length && !anon
    ? `<div class="mm-sec">${t('Autres comptes')}</div>` + others.map(a => `
        <div class="mm-acct">
          <button class="mm-row" role="menuitem" data-mm="switch" data-id="${a.id}" title="${escapeHtml(t('Passer sur ce compte depuis roblox.com'))}">
            <span class="me-av">${meAvatar(a)}</span>
            <span class="mm-id"><b>${escapeHtml(a.displayName || a.name)}</b><small>@${escapeHtml(a.name)} · ${timeAgo(a.at)}</small></span>
          </button>
          <button class="mm-x" data-mm="forget" data-id="${a.id}" title="${escapeHtml(t('Retirer de la liste'))}" aria-label="${escapeHtml(t('Retirer de la liste'))}">${ic('x')}</button>
        </div>`).join('')
    : '';

  // 13 déc. : la feuille « Menu / Plus » est retirée, chaque action a trouvé sa place. Ce qui touche au compte est ici :
  // en changer, le voir sur Roblox (profil, trades), et le cacher (mode anonyme).
  menu.innerHTML = `${head}${list}
    ${menuRow('add', others.length ? 'swap' : 'plus', t(others.length ? 'Changer ou ajouter un compte' : 'Ajouter un compte'))}
    <div class="mm-hint"${hint ? '' : ' hidden'}>${escapeHtml(hint)}</div>
    ${me ? menuRow('profile', 'external', t('Mon profil Roblox')) + menuRow('trades', 'external', t('Mes trades')) : ''}
    ${menuRow('anon', anon ? 'eye-off' : 'eye', t(anon ? 'Quitter le mode anonyme' : 'Mode anonyme'), '<kbd>H</kbd>')}`;
}

const menuBtn = () => $('#btn-me');

function openMeMenu() {
  if ($('#me-menu')) { closeMeMenu(); return; }
  const menu = document.createElement('div');
  menu.id = 'me-menu';
  menu.className = 'me-menu';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', t('Changer ou ajouter un compte'));
  document.body.append(menu);
  fillMeMenu();
  menuBtn(menu).setAttribute('aria-expanded', 'true');
  menu.querySelector('.mm-row')?.focus({ preventScroll: true });
  menu.addEventListener('click', onMeMenu);
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const rows = [...menu.querySelectorAll('.mm-row')];
    const at = rows.indexOf(document.activeElement);
    rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
  });
  setTimeout(() => document.addEventListener('pointerdown', outsideMeMenu, true));
}

function closeMeMenu({ focus = false } = {}) {
  const menu = $('#me-menu');
  if (!menu || menu.classList.contains('out')) return;
  document.removeEventListener('pointerdown', outsideMeMenu, true);
  menuBtn(menu).setAttribute('aria-expanded', 'false');
  menu.classList.add('out');
  setTimeout(() => menu.remove(), REDUCED_MOTION ? 0 : 120);
  if (focus) menuBtn(menu).focus();
}

function outsideMeMenu(e) {
  if (!e.target.closest('#me-menu, #btn-me')) closeMeMenu();
}

const ROBLOX_HOME = 'https://www.roblox.com/home';

async function onMeMenu(e) {
  const el = e.target.closest('[data-mm]');
  if (!el) return;
  const act = el.dataset.mm;
  if (act === 'anon') { toggleAnon(); return; }
  if (act === 'forget') {
    const res = await send({ type: 'ronote:forget-account', userId: Number(el.dataset.id) });
    if (res?.state) data.state = res.state;
    fillMeMenu();
    return;
  }
  if (act === 'switch' || act === 'add') {
    // Roblox garde la main sur ses sessions : on ouvre le site, où son
    // sélecteur de comptes (le portrait, en haut à droite) fait la bascule.
    const hint = $('#me-menu .mm-hint');
    if (hint) {
      hint.hidden = false;
      hint.textContent = t('Sur roblox.com, clique ton portrait en haut à droite puis « Changer de compte ». RoNote suit le nouveau compte tout seul, sans notifier ses anciens trades.');
    }
    B.tabs.create({ url: ROBLOX_HOME, active: true });
    return;
  }
  closeMeMenu();
  menuAct(act);
}

/** Ce que fait une entrée du menu ou de l'accueil. */
async function menuAct(act) {
  if (act === 'pause') {
    const res = await send({ type: 'ronote:settings', patch: { enabled: !data.settings.enabled } });
    data.settings = res.settings;
    renderHeader();
  } else if (act === 'coin') selectTab('coin');
  else if (act === 'side') toggleSide();
  else if (act === 'tradeads') selectTab('tradeads');
  else if (act === 'mass' && MASS_SEND) { B.tabs.create({ url: B.runtime.getURL('mass/mass.html') }); if (!IN_PANEL) window.close(); }
  else if (act === 'premium') B.tabs.create({ url: B.runtime.getURL('options/options.html#s-premium') });
  else if (act === 'history') selectTab('history');
  else if (act === 'trades') B.tabs.create({ url: 'https://www.roblox.com/trades?tab=Inbound' });
  else if (act === 'options') B.runtime.openOptionsPage();
  else if (act === 'profile') B.tabs.create({ url: `https://www.roblox.com/users/${Number(data.state?.userId)}/profile` });
}

/* ============================== un objet ================================ */

function itemTitle(i) {
  const bits = [i.name];
  if (i.serial) bits.push(`#${i.serial}`);
  if (i.unknown) {
    bits.push(t('aucune cote : visage récent, objet de bundle ou nouveauté'));
  } else {
    bits.push(i.noValue ? t("pas de value Rolimon's (compté au RAP)") : t('Value {v}', { v: fmtFull(i.value) }));
    bits.push(t('RAP {v}', { v: fmtFull(i.rap) }));
    if (i.ratio) bits.push(t('Value = {n}× le RAP', { n: i.ratio.toFixed(1) }));
  }
  if (i.demandLabel) bits.push(t('Demande : {v}', { v: t(i.demandLabel) }));
  if (i.trendLabel) bits.push(t('Tendance : {v}', { v: t(i.trendLabel) }));
  if (i.rare) bits.push(t('RARE'));
  if (showsLucky(i)) bits.push(t("LUCKY CAT : cet exemplaire donne le RoliBadge de Rolimon's"));
  if (i.speculative) bits.push(t('cote spéculative : très au-dessus des ventes réelles'));
  if (i.moved) {
    bits.push(t('cote révisée : {from} → {to} ({pct})',
      { from: fmtFull(i.moved.from), to: fmtFull(i.moved.to), pct: fmtPct(i.moved.pct) }));
  }
  if (i.projected) bits.push(t('PROJECTED : RAP gonflé artificiellement'));
  if (i.onHold) bits.push(t('en attente (hold Roblox)'));
  if (i.gone) bits.push(t("plus dans l'inventaire"));
  return bits.join(' · ');
}

const itemClasses = (i) => [
  i.unknown ? 'unk' : '',
  i.speculative ? 'spec' : '', i.projected ? 'proj' : '', i.moved ? 'moved' : '', i.onHold ? 'hold' : '', i.gone ? 'gone' : ''
].filter(Boolean).join(' ');

// Un objet en hold, d'un côté ou de l'autre : Roblox refuse l'acceptation, le bouton se grise.
const heldIn = (a) => !!a && [...(a.give?.items || []), ...(a.get?.items || [])].some(i => i.onHold);
// La même horloge que l'éditeur de trade (counter.js).
const holdMark = () => `<i class="ctr-hold" title="${escapeHtml(t('En hold : pas échangeable pour le moment'))}">${ic('clock')}</i>`;

// L'interdit rouge de l'éditeur de trade : l'objet n'est plus dans l'inventaire de son propriétaire.
const goneMark = () => `<i class="ctr-hold gone" title="${escapeHtml(t("plus dans l'inventaire"))}">${ic('ban')}</i>`;

/**
 * 13 déc. : un objet parti de l'inventaire ne se voyait que dans l'éditeur de contre-offre. La carte et le zoom
 * le marquent aussi. Le worker compare aux inventaires (`ronote:trade-gone`, gardés 1 à 3 min) : une demande par
 * trade ouvert et par ouverture du popup, un trade à la fois, et seulement pour les cartes évaluées (celles
 * qu'on voit). Inventaire privé ou incomplet : rien n'est marqué.
 */
const goneSeen = new Map();   // tradeId → [[bool…] ce que je donne, [bool…] ce que je reçois] ; null = demandé
let goneChain = Promise.resolve();
const goneSides = (c) => [[Number(data.state?.userId), c.analysis.give?.items || []], [Number(c.partner?.id), c.analysis.get?.items || []]];
const stillOpen = (kind, c) => (kind === 'inbound' || kind === 'outbound') && (!c?.status || ['Open', 'Unknown', 'Pending'].includes(c.status));
function markGone(c, kind) {
  if (!c?.analysis) return c;
  // Trade terminé : l'objet a changé de main (et part en hold), c'est normal. Ni « parti » ni horloge.
  if (!stillOpen(kind, c)) { goneSides(c).forEach(([, items]) => items.forEach(i => { i.gone = false; i.onHold = false; })); return c; }
  const got = goneSeen.get(c.tradeId);
  if (got) goneSides(c).forEach(([, items], s) => items.forEach((i, n) => { i.gone = !!got[s]?.[n]; }));
  return c;
}
function askGone(kind, c) {
  if (!c?.analysis || !stillOpen(kind, c) || goneSeen.has(c.tradeId)) return;
  goneSeen.set(c.tradeId, null);
  goneChain = goneChain.then(async () => {
    const sides = goneSides(c).map(([owner, items]) => ({ owner,
      items: items.map(i => ({ assetId: i.assetId || 0, bundleId: i.bundleId || 0, uaid: i.uaid ?? null, serial: i.serial || null })) }));
    const res = await send({ type: 'ronote:trade-gone', popup: true, tradeId: c.tradeId, sides }).catch(() => null);
    if (!Array.isArray(res?.gone)) return;
    goneSeen.set(c.tradeId, res.gone);
    if (!res.gone.some(s => (s || []).some(Boolean))) return;
    markGone(cards[kind].get(c.tradeId), kind);
    if (zoomed) return;   // le zoom se relit à sa prochaine ouverture (zoomHtml repasse par markGone)
    lastListSig = '';
    renderList();
  });
}

const itemIcon = (i) => (i.unknown ? 'help' : 'box');

/**
 * Objet « projected » : son RAP a été gonflé par des rachats entre complices.
 * Un petit triangle ambré le signale partout où l'objet apparaît : discret,
 * mais visible sans avoir à survoler quoi que ce soit.
 */
const PROJ_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 .9 11.4 10.6H.6Z" fill="currentColor"/>'
  + '<path d="M6 4.3v3.1M6 9v.05" stroke="#1d1405" stroke-width="1.5" stroke-linecap="round"/></svg>';
const projBadge = () =>
  `<i class="proj-ic" title="${escapeHtml(t('PROJECTED : RAP gonflé artificiellement'))}">${PROJ_ICON}</i>`;

/** Étiquettes courtes d'un objet, pour les listes détaillées. */
function itemTags(i) {
  return [
    i.serial ? `#${i.serial}` : '',
    i.projected ? t('projected') : '',
    i.rare ? t('rare') : '',
    i.demandLabel ? t('demande {v}', { v: t(i.demandLabel).toLowerCase() }) : ''
  ].filter(Boolean).join(' · ');
}

/* ============================ une carte : pièces ========================= */

/** Le chiffre qui compte, selon la base choisie dans les réglages. */
const mainOf = (side, a) => (a.basis === 'rap' ? side.rap : a.basis === 'prudent' ? side.prudent : side.value);
/** Le verdict en icône : flamme pour un excellent trade, tête de mort pour un très mauvais, point de couleur sinon. */
const verdictIcon = (v) => ic(v?.label === 'Excellent' ? 'flame' : v?.label === 'Très mauvais' ? 'skull'
  : v?.tone === 'unknown' ? 'help' : 'dot');
const cardTone = (a) => (!a ? 'even' : a.incomplete ? 'unknown' : toneOf(a.pctMain, 3));

const partnerName = (c) => escapeHtml(c.partner?.displayName || c.partner?.name || t('Joueur'));
const partnerHandle = (c) => (c.partner?.name && c.partner.name !== c.partner.displayName
  ? ` <span class="s">@${escapeHtml(c.partner.name)}</span>` : '');
const avatarHtml = (c) => (c.headshot
  ? `<img class="av" src="${escapeHtml(c.headshot)}" alt="" data-icon="" loading="lazy" decoding="async">`
  : '<div class="av ph"></div>');
/** L'avatar ouvre la fiche du joueur ; sans identifiant connu, il reste une image. */
const avatarBtn = (c, ring) => (Number(c.partner?.id)
  ? `<button class="av-ring av-btn ${ring}" data-player="${Number(c.partner.id)}" title="${escapeHtml(t('Fiche du joueur'))}">${avatarHtml(c)}</button>`
  : `<span class="av-ring ${ring}">${avatarHtml(c)}</span>`);

/**
 * Les objets vus dans les cartes, le zoom et les fiches : chaque vignette et
 * chaque ligne d'objet porte `data-ti`, qui retrouve ici l'objet résolu pour
 * ouvrir sa fiche (openTradeItem). Bornée : les plus anciens sortent.
 */
const tradeItems = new Map();
function tiKey(i) {
  const key = i.bundleId ? `b:${i.bundleId}` : i.assetId ? `a:${i.assetId}` : '';
  if (key) {
    tradeItems.delete(key);
    tradeItems.set(key, i);
    if (tradeItems.size > 400) tradeItems.delete(tradeItems.keys().next().value);
  }
  return key;
}

/** Quatre vignettes au plus par côté : au-delà, la dernière devient « +n ». */
function tilesHtml(side) {
  if (!side.items.length) return `<div class="tc-tiles"><div class="tc-tile empty">N/A</div></div>`;
  const cut = side.items.length > 4 ? 3 : 4;
  const shown = side.items.slice(0, cut).map(i => {
    const cls = itemClasses(i);
    const title = escapeHtml(itemTitle(i));
    const ti = tiKey(i);
    const tile = i.thumb
      ? `<img class="tc-tile ${cls}" src="${escapeHtml(i.thumb)}" alt="" title="${title}" data-icon="${itemIcon(i)}"${ti ? ` data-ti="${ti}"` : ''} loading="lazy" decoding="async">`
      : `<div class="tc-tile ph ${cls}" title="${title}"${ti ? ` data-ti="${ti}"` : ''}>${ic(itemIcon(i))}</div>`;
    const marks = marksHtml(i);
    return i.projected || marks || i.onHold || i.gone
      ? `<span class="tc-tw">${tile}${i.projected ? projBadge() : ''}${marks ? `<span class="tc-mk">${marks}</span>` : ''}${i.gone ? goneMark() : i.onHold ? holdMark() : ''}</span>`
      : tile;
  }).join('');
  const rest = side.items.slice(cut);
  const more = rest.length
    ? `<div class="tc-tile more" title="${escapeHtml(rest.map(i => i.name).join(', '))}">+${rest.length}</div>`
    : '';
  return `<div class="tc-tiles">${shown}${more}</div>`;
}

/** Un côté du trade : ses objets, son total, puis le RAP, les Robux et les objets sans cote. */
function sideHtml(title, side, a, incoming, { compact = false } = {}) {
  // Un côté dont on ne connaît aucun objet ne vaut pas zéro : il vaut
  // « on ne sait pas ». Afficher 0 serait un mensonge par arrondi.
  const blind = side.itemCount > 0 && side.unknownCount === side.itemCount && !side.robux;
  const sub = [];
  if (a.hasValues) sub.push(a.basis === 'rap' ? `Value ${fmtNum(side.value)}` : `RAP ${fmtNum(side.rap)}`);
  if (side.robux > 0) {
    const net = incoming && side.robuxNet !== side.robux;
    sub.push(`<span class="tc-rbx"${net ? ` title="${escapeHtml(t('net de 30 %'))}"` : ''}>R$ ${fmtNum(net ? side.robuxNet : side.robux)}</span>`);
  }
  if (side.unknownCount) {
    sub.push(`<span class="tc-unk" title="${escapeHtml((side.unknownItems || []).join(', '))}">${t('+{n} sans cote', { n: side.unknownCount })}</span>`);
  }
  const amt = blind ? '<span class="tc-blind">N/A</span>' : fmtFull(mainOf(side, a));
  if (compact) {
    // Carte (18 nov., « moins d'infos, plus net ») : vignettes, puis le total et UNE info en petit.
    return `<div class="tc-side ${incoming ? 'get' : 'give'}" title="${escapeHtml(title)}">
      ${tilesHtml(side)}
      <div class="tc-amt">${amt}${sub.length ? ` <small>${sub[0]}</small>` : ''}</div>
    </div>`;
  }
  return `<div class="tc-side ${incoming ? 'get' : 'give'}">
    <div class="tc-side-h">${title}</div>
    ${tilesHtml(side)}
    <div class="tc-amt">${amt}</div>
    <div class="tc-sub">${sub.join(' · ')}</div>
  </div>`;
}

/**
 * Le verdict du trade : l'écart en grand sur fond vert ou rouge, le
 * pourcentage à côté, le RAP en regard. LE chiffre de la carte.
 */
function balanceHtml(a, { big = false } = {}) {
  const size = big ? ' big' : '';
  if (a.incomplete) {
    return `<div class="tc-bal unknown${size}">
      <span class="tc-bal-l">${t('Écart')}</span>
      <b style="color:var(--face)">${t('non calculable')}</b>
      <span class="tc-bal-a">${plural(a.unknownCount, '{n} objet sans cote', '{n} objets sans cote')}</span>
    </div>`;
  }
  const tone = toneOf(a.pctMain, 3);
  const aside = [
    a.hasValues && a.basis === 'value' ? `RAP ${fmtSigned(a.deltaRap)} (${fmtPct(a.pctRap)})` : '',
    // Mode « les deux » : l'écart selon RoUtility, à côté de celui du RAP.
    a.showRu ? `<span class="ru-v"><img class="ru-ico" src="../assets/routility-logo.png" alt="RoUtility" title="RoUtility">${fmtSigned(a.deltaRu)} (${fmtPct(a.pctRu)})</span>` : ''
  ].filter(Boolean).join(' · ');
  return `<div class="tc-bal ${tone}${size}">
    <span class="tc-bal-l">${t(BASIS_SHORT[a.basis] || 'Value')}</span>
    <b class="${tone}">${fmtSigned(a.deltaMain, true)}</b>
    <span class="tc-bal-p ${tone}">${fmtPct(a.pctMain)}</span>
    ${aside ? `<span class="tc-bal-a">${aside}</span>` : ''}
  </div>`;
}

/**
 * Ce qui doit nuancer la lecture du chiffre. La cote Rolimon's est une cote
 * communautaire : elle bouge, elle peut s'éloigner des ventes réelles, et elle
 * peut contredire le RAP. On le dit au lieu de le masquer derrière un total.
 */
function flagsHtml(a, { max = 0, other = false } = {}) {
  const chips = [];
  const lead = other ? otherChip(a) : '';      // hors du compte de `max` : il est toujours là
  if (a.divergent) {
    chips.push(`<span class="chip mixed" title="${escapeHtml(t("La cote communautaire et les ventes réelles ne vont pas dans le même sens : trancher reviendrait à parier sur l'une des deux."))}">${ic('scale')} ${t('Value {a} vs RAP {b}', { a: fmtPct(a.pctValue), b: fmtPct(a.pctRap) })}</span>`);
  }
  if (a.speculativeIncoming) {
    const worst = a.get.items.filter(i => i.speculative).sort((x, y) => y.ratio - x.ratio)[0];
    chips.push(`<span class="chip spec" title="${escapeHtml(t("Cote très au-dessus des ventes réelles : elle repose sur l'avis de la communauté, pas sur des transactions."))}">${ic('trend-up')} ${t('Spéculatif')}${worst?.ratio ? ` ${worst.ratio.toFixed(1)}× RAP` : ''}</span>`);
  }
  if (a.movedItems?.length) {
    const m = a.movedItems[0];
    const all = a.movedItems.map(x => `${x.name} : ${fmtFull(x.moved.from)} → ${fmtFull(x.moved.to)}`).join(' · ');
    chips.push(`<span class="chip moved" title="${escapeHtml(all)}">${ic('revised')} ${escapeHtml(m.name)} ${fmtPct(m.moved.pct)}</span>`);
  }
  if (a.projectedIncoming) {
    chips.push(`<span class="chip proj" title="${escapeHtml(t("Le RAP de cet objet a été gonflé par des rachats entre complices : s'y fier est le piège classique."))}"><i class="proj-ic">${PROJ_ICON}</i> ${t('Projected')}</span>`);
  }
  if (a.robuxTaxed) {
    chips.push(`<span class="chip tax" title="${escapeHtml(t('Roblox prélève 30 % sur les Robux reçus dans un trade. Le total ci-dessus compte le net.'))}">${ic('percent')} ${t('−{n} R$ de taxe', { n: fmtNum(a.robuxLost) })}</span>`);
  }
  if (a.valueStale) {
    chips.push(`<span class="chip stale" title="${escapeHtml(t("La table Rolimon's n'a pas pu être rafraîchie : les cotes affichées peuvent avoir été révisées depuis."))}">${ic('clock')} ${t('Cotes non actualisées')}</span>`);
  }
  if (!chips.length && !lead) return '';
  const cut = max && chips.length > max ? max - 1 : chips.length;
  const more = chips.length - cut;
  return `<div class="flags">${lead}${chips.slice(0, cut).join('')}${more ? `<span class="chip more">+${more}</span>` : ''}</div>`;
}

/* --------------------------- détail des objets -------------------------- */

const itemUrl = (i) => (i.bundleId
  ? `https://www.roblox.com/bundles/${i.bundleId}`
  : `https://www.roblox.com/catalog/${i.assetId}`);

/* ============================== une carte =============================== */

/** L'autre chiffre que l'écart principal : le RAP (comparé en value), ou la value (comparé au RAP), en tête des
 * chips de la carte, à sa propre couleur. Déjà dit par la chip « Value … vs RAP … » quand les deux divergent. */
function otherChip(a) {
  const rap = a.basis !== 'rap';
  if (a.incomplete || a.divergent || (!rap && !a.hasValues)) return '';
  const d = rap ? a.deltaRap : a.deltaValue, p = rap ? a.pctRap : a.pctValue;
  if (!Number.isFinite(d)) return '';
  return `<span class="chip gap ${toneOf(p, 3)}" title="${escapeHtml(t(rap ? 'Écart au RAP' : 'Écart en value'))}">${rap ? 'RAP' : 'Value'} <b>${fmtSigned(d)}</b> ${fmtPct(p)}</span>`;
}

function cardHtml(c, { outbound = false, enter = false } = {}) {
  const a = c.analysis;
  const link = data.state?.links?.[c.tradeId];
  const tracked = !!data.state?.tracked?.[c.tradeId];
  const tone = cardTone(a);
  const isOpen = !c.status || c.status === 'Open' || c.status === 'Unknown' || c.status === 'Pending';

  const pin = outbound
    ? `<button class="tc-btn pin ${tracked ? 'on' : ''}" data-track="${c.tradeId}" data-on="${tracked ? '0' : '1'}"
         title="${escapeHtml(t(tracked ? 'Ne plus suivre ce trade' : 'Suivre ce trade (alerte si accepté, refusé ou contré)'))}">${ic('pin')}</button>`
    : '';
  // Un geste armé survit au redessin de la liste (voir quickAct).
  const armed = armedAct?.id === c.tradeId ? armedAct.act : null;
  const actionable = a && isOpen && tab !== 'completed', leaving = nixing.has(c.tradeId);   // refus en file : plus rien à cliquer
  const nix = actionable
    ? `<button class="tc-btn nix${armed === 'nix' ? ' armed' : ''}" data-act="nix" data-trade="${c.tradeId}" data-kind="${outbound ? 'outbound' : 'inbound'}" data-armed="${armed === 'nix' ? 1 : 0}"${leaving ? ' disabled' : ''}
         title="${escapeHtml(t(outbound ? 'Annuler ce trade' : 'Refuser ce trade'))}">${leaving ? '…' : armed === 'nix' ? t('Confirmer ?') : ic('x')}</button>`
    : '';
  // Un trade reçu s'accepte d'ici (deux clics) ; la contre-offre s'ouvre sur Roblox.
  const incoming = actionable && !outbound;
  const held = heldIn(a);
  const ok = incoming
    ? `<button class="tc-btn ok${armed === 'ok' ? ' armed' : ''}" data-act="ok" data-trade="${c.tradeId}" data-kind="inbound" data-armed="${armed === 'ok' ? 1 : 0}"${held || leaving ? ' disabled' : ''}
         title="${escapeHtml(held ? t('Un objet est en hold : Roblox refuserait le trade.') : t('Accepter ce trade'))}">${armed === 'ok' ? t('Accepter ?') : ic('check')}</button>`
    : '';
  const ctr = incoming
    ? `<button class="tc-btn ctr" data-ctr="${c.tradeId}"${leaving ? ' disabled' : ''} title="${escapeHtml(t('Contre-offre'))}">${ic('counter')}</button>`
    : '';
  const verdict = a
    ? `<span class="tc-pill ${tone}" title="${escapeHtml(t(c.verdict?.label || ''))}${a.hasValues && a.basis === 'value' && !a.incomplete ? escapeHtml(` · RAP ${fmtSigned(a.deltaRap)} (${fmtPct(a.pctRap)})`) : ''}${a.showRu && !a.incomplete ? escapeHtml(` · RoUtility ${fmtSigned(a.deltaRu)} (${fmtPct(a.pctRu)})`) : ''}">${verdictIcon(c.verdict)} ${a.incomplete
      ? escapeHtml(t('sans cote'))
      : `<b>${fmtSigned(a.deltaMain)}</b><span class="tc-pill-p">${fmtPct(a.pctMain)}</span>`}</span>`
    : '';
  // Pas de numéro de trade ici : ses 16 chiffres mangeaient le statut. Il
  // reste dans le zoom.
  const meta = [
    c.created ? agoHtml(c.created) : '',
    outbound && c.status && STATUS_LABEL[c.status] ? `<span class="tc-status">${t(STATUS_LABEL[c.status])}</span>` : '',
    tracked ? `<span class="tc-status on" title="${t('suivi')}">${ic('pin')}</span>` : ''
  ].filter(Boolean).join(' · ');
  const counter = link
    ? `<div class="tc-link">${ic('reply')} ${t('contre-offre sur le trade #{id}', { id: link.counterTo })}${link.round > 2 ? ' ' + t('· {n}ᵉ échange', { n: link.round }) : ''}</div>`
    : '';

  const head = `<div class="tc-head">
      ${avatarBtn(c, tracked ? 'tracked' : tone)}
      <div class="who"><div class="n">${partnerName(c)}${partnerHandle(c)}</div><div class="t">${meta}</div></div>
      ${verdict}${ok}${ctr}${nix}${pin}
    </div>`;
  const cls = `tc${enter ? ' tc-enter' : ''}`;

  if (!a) {
    // La raison est affichée EN CLAIR : une erreur planquée dans une infobulle
    // n'aide personne à comprendre ce qui se passe.
    const why = c.error
      ? `<div class="err-box">
           <div class="err-msg">${ic('alert')} ${escapeHtml(t('Évaluation impossible : {why}', { why: c.error }))}</div>
           <button class="err-retry" data-retry="${c.tradeId}">${t('Réessayer')}</button>
         </div>`
      : '';
    return `<article class="${cls}" data-tc="${c.tradeId}" data-tone="${tracked ? 'tracked' : 'even'}">
      <div class="tc-body" data-zoom="${c.tradeId}">${head}${counter}${why}</div>
    </article>`;
  }

  return `<article class="${cls}" data-tc="${c.tradeId}" data-tone="${tracked ? 'tracked' : tone}">
    <div class="tc-body" data-zoom="${c.tradeId}">
      ${head}
      ${counter}
      <div class="tc-swap">
        ${sideHtml(t('Vous donnez'), a.give, a, false, { compact: true })}
        <div class="tc-mid ${tone}">${ic('swap')}</div>
        ${sideHtml(t(outbound ? 'Vous demandez' : 'Vous recevez'), a.get, a, true, { compact: true })}
      </div>
      ${flagsHtml(a, { max: 3, other: true })}
    </div>
  </article>`;
}

/** Emplacement d'une carte pas encore évaluée : sa silhouette, qui scintille. */
const skeletonHtml = (id) => `<div class="tc-skel" data-id="${id}"><i class="a"></i><i class="l1"></i><i class="l2"></i><i class="b"></i></div>`;

/* ======================== en tête de chaque liste ======================== */

const LIST_FILTERS = {
  inbound: [['all', 'Tous'], ['win', 'Gagnants'], ['loss', 'Perdants'], ['unknown', 'Sans cote']],
  outbound: [['all', 'Tous'], ['tracked', 'Suivis'], ['win', 'Gagnants'], ['loss', 'Perdants']],
  completed: [['all', 'Tous'], ['win', 'Gagnants'], ['loss', 'Perdants']]
};

/** Un trade pas encore évalué ne passe que « Tous » (et « Suivis », qui ne dépend pas de la cote). */
function matchesFilter(kind, item, key = listFilter[kind]) {
  if (key === 'all') return true;
  if (key === 'tracked') return !!data.state?.tracked?.[item.tradeId];
  const a = cards[kind].get(item.tradeId)?.analysis;
  if (!a) return false;
  if (key === 'unknown') return !!a.incomplete;
  return !a.incomplete && toneOf(a.pctMain, 3) === key;
}

function chipsHtml(kind, snap) {
  const chips = LIST_FILTERS[kind].map(([key, label]) => {
    const n = snap.filter(item => matchesFilter(kind, item, key)).length;
    if (!n && key !== 'all' && key !== listFilter[kind]) return '';
    return `<button class="${key === listFilter[kind] ? 'on' : ''}" data-lfilter="${key}">${t(label)} <small>${n}</small></button>`;
  }).join('');
  return `<div class="lchips">${chips}</div>`;
}

/** Combien, et ce que ça vaut, d'un coup d'œil. */
function summaryHtml(kind, snap) {
  const loaded = snap.map(x => cards[kind].get(x.tradeId)).filter(c => c?.analysis);
  const rated = loaded.filter(c => !c.analysis.incomplete);
  const wins = rated.filter(c => toneOf(c.analysis.pctMain, 3) === 'win').length;
  const losses = rated.filter(c => toneOf(c.analysis.pctMain, 3) === 'loss').length;
  const blind = loaded.length - rated.length;
  // « 25+ » : la liste continue au-delà de ce qui est chargé.
  const count = kind === 'inbound' ? (data.state?.inboundCount ?? snap.length) : snap.length + (hasMore(kind) ? '+' : '');
  const label = { inbound: t('En attente'), outbound: t('Envoyés'), completed: t('Terminés récemment') }[kind];

  let aside = '';
  if (kind === 'completed' && rated.length) {
    const net = rated.reduce((s, c) => s + c.analysis.deltaMain, 0);
    aside = `<div class="ls-aside"><span>${t('Bilan')}</span><b class="${toneOf(net)}">${fmtSigned(net)}</b>
      <small>${plural(rated.length, '{n} trade terminé', '{n} trades terminés')}</small></div>`;
  } else if (kind === 'outbound') {
    const tracked = Object.keys(data.state?.tracked || {}).length;
    aside = `<div class="ls-aside"><span>${t('Suivis')}</span><b class="${tracked ? 'warn' : ''}">${tracked}</b>
      <small>${ic('pin')} ${t('pour être prévenu')}</small></div>`;
  } else {
    const best = [...rated].sort((x, y) => y.analysis.pctMain - x.analysis.pctMain)[0];
    if (best && best.analysis.pctMain > 0) {
      aside = `<div class="ls-aside"><span>${t('Meilleur')}</span><b class="win">${fmtPct(best.analysis.pctMain)}</b>
        <small>${partnerName(best)}</small></div>`;
    }
  }

  const stats = [
    wins ? `<span class="win">${ic('caret-up')} ${plural(wins, '{n} gagnant', '{n} gagnants')}</span>` : '',
    losses ? `<span class="loss">${ic('caret-down')} ${plural(losses, '{n} perdant', '{n} perdants')}</span>` : '',
    blind ? `<span class="face">${ic('help')} ${plural(blind, '{n} sans cote', '{n} sans cote')}</span>` : '',
    // La suite se charge au défilement : seul un chargement en cours se signale.
    hydrating.has(kind) ? `<span>${t('Évaluation…')}</span>` : ''
  ].filter(Boolean).join('');

  return `<section class="ls">
    <div class="ls-main">
      <div class="ls-l">${label}</div>
      <div class="ls-n">${count}</div>
      <div class="ls-stats">${stats}</div>
    </div>
    ${aside}
  </section>`;
}

const EMPTY = {
  inbound: ['inbox', 'Aucun trade en attente', "Vous serez notifié dès qu'un nouveau trade arrive."],
  outbound: ['send', 'Aucun trade envoyé', "Vos propositions apparaîtront ici. Épinglez-en une ({pin}) pour être averti dès qu'elle est acceptée, refusée ou contrée."],
  completed: ['check-circle', 'Aucun trade terminé récemment', ''],
  history: ['journal', 'Journal vide', 'Chaque événement détecté (notifié ou filtré) apparaîtra ici.']
};

function emptyHtml(kind) {
  const [icon, title, text] = EMPTY[kind];
  return `<div class="empty"><div class="empty-ic">${ic(icon)}</div><b>${t(title)}</b>${text ? `<span>${t(text, { pin: ic('pin') })}</span>` : ''}</div>`;
}

/* =========================== zoom sur un trade =========================== */

/** Retrouve une carte déjà chargée, quel que soit l'onglet. */
function findCard(tradeId) {
  for (const kind of LIST_KINDS) {
    const c = cards[kind].get(tradeId);
    if (c) return { card: c, kind };
  }
  const loose = looseCards.get(tradeId);
  return loose ? { card: loose, kind: 'past' } : null;
}

/**
 * UN TRADE HORS DES LISTES, EN ENTIER.
 *
 * Le journal et la fiche d'un joueur citent des trades qui ne sont plus dans
 * aucune liste : rejetés par Roblox (« Rejected due to error »), expirés,
 * refusés. Ils n'étaient qu'une ligne de texte, ou un détour par roblox.com.
 * Le service worker les évalue comme les autres (détail, cotes, vignettes) et
 * ils s'ouvrent ici en grand : les deux colonnes, le partenaire, et l'issue.
 */
const looseCards = new Map();
const LOOSE_CAP = 30;

async function openAnyTrade(id, journalKind, el) {
  if (findCard(id)) {
    const loose = looseCards.get(id);
    if (loose && journalKind) loose.journalKind = journalKind;
    openZoom(id);
    return;
  }
  if (el?.classList.contains('busy')) return;
  el?.classList.add('busy');
  const res = await ask({ type: 'ronote:hydrate', ids: [id], kind: 'past' });
  el?.classList.remove('busy');
  const card = res?.cards?.find(c => Number(c.tradeId) === id);
  // Détail refusé par Roblox (trade à bundle) : la page du site reste la seule vue.
  if (!card?.analysis) { B.tabs.create({ url: tradeUrl(id) }); return; }
  card.journalKind = journalKind || null;
  looseCards.delete(id);
  looseCards.set(id, card);
  while (looseCards.size > LOOSE_CAP) looseCards.delete(looseCards.keys().next().value);
  openZoom(id);
}

/** Pourquoi Roblox annule un trade « pour erreur » : rien n'a changé de main. */
const ERROR_WHY = "Roblox a annulé ce trade au moment de l'exécuter : un objet n'était plus disponible (vendu, échangé, en hold) ou l'un des inventaires a changé. Rien n'a changé de main.";

/** L'issue d'un trade terminé, en tête de son zoom. */
function outcomeHtml(c) {
  const status = c.status && c.status !== 'Open' ? c.status : '';
  const jk = c.journalKind;
  if (!status && !jk) return '';
  const info = KIND_INFO[jk] || null;
  const error = status === 'RejectedDueToError' || status === 'InterventionRequired' || jk === 'trade_error';
  const tone = error ? 'loss' : info?.tone || (status === 'Completed' ? 'win' : 'even');
  const label = info?.label ? t(info.label) : t(STATUS_LABEL[status] || status);
  const statusText = !error && status && STATUS_LABEL[status] && info ? ` · ${t(STATUS_LABEL[status])}` : '';
  return `<section class="z-outcome" data-tone="${tone}">
    ${ic(KIND_ICON[jk] || (error ? 'alert' : 'dot'))}
    <div><b>${escapeHtml(label)}${escapeHtml(statusText)}</b>
      ${error ? `<small>${escapeHtml(t(ERROR_WHY))}</small>` : ''}</div>
  </section>`;
}

/** 1er déc. : un objet du zoom en tuile, comme dans l'éditeur de trade (counter.js) ; le clic ouvre sa fiche (data-ti). */
function zoomTile(i) {
  const ti = tiKey(i);
  const val = i.gone ? `<b class="loss">${t('Parti')}</b>` : i.unknown || i.noValue ? `<b class="novalue">N/A</b>` : `<b>${fmtNum(i.value)}</b>`;
  return `<a class="z-tile${i.gone ? ' gone' : ''}" href="${escapeHtml(itemUrl(i))}" target="_blank" rel="noreferrer" title="${escapeHtml([itemTitle(i), itemTags(i), i.ru ? `RoUtility ${fmtNum(i.ru)}` : ''].filter(Boolean).join(' · '))}"${ti ? ` data-ti="${ti}"` : ''}>
    ${i.thumb ? `<img src="${escapeHtml(i.thumb)}" alt="" loading="lazy">` : `<span class="ph">${ic(itemIcon(i))}</span>`}
    ${i.serial ? `<i class="ctr-serial">#${escapeHtml(String(i.serial))}</i>` : ''}
    ${marksHtml(i) ? `<i class="z-marks">${marksHtml(i)}</i>` : ''}${i.gone ? goneMark() : i.onHold ? holdMark() : ''}
    <span class="z-tile-n">${i.projected ? projBadge() : ''}${escapeHtml(i.acronym || i.name || '?')}</span>
    ${val}<small>${i.unknown ? t('sans cote') : `RAP ${fmtNum(i.rap)}`}</small>
  </a>`;
}

function zoomSideHtml(title, side, a, incoming) {
  const blind = side.itemCount > 0 && side.unknownCount === side.itemCount && !side.robux;
  const rbx = side.robux > 0
    ? `<span class="z-tile z-tile-rbx" title="${escapeHtml(incoming && side.robuxNet !== side.robux ? t('net de 30 %') : 'Robux')}">
        <span class="ph">R$</span><span class="z-tile-n">Robux</span><b>${fmtNum(incoming ? side.robuxNet : side.robux)}</b>
        <small>${incoming && side.robuxNet !== side.robux ? `<s>${fmtNum(side.robux)}</s>` : '&nbsp;'}</small></span>`
    : '';
  const tiles = side.items.map(zoomTile).join('') + rbx;
  return `<section class="z-side" data-side="${incoming ? 'get' : 'give'}">
    <div class="z-side-h">
      <span>${title} <small>${side.items.length}</small></span>
      <span class="z-tot">${blind ? 'N/A' : fmtFull(mainOf(side, a))}<small>RAP ${fmtNum(side.rap)}</small></span>
    </div>
    ${tiles ? `<div class="z-tiles">${tiles}</div>` : `<div class="z-empty">N/A</div>`}
  </section>`;
}

function zoomHtml(c, kind) {
  const a = markGone(c, kind).analysis;
  const outbound = kind === 'outbound';
  const tone = cardTone(a);
  const expires = c.expiration ? timeUntil(c.expiration) : '';

  // Refuser un trade reçu et annuler un trade envoyé sont le MÊME appel côté
  // Roblox. Le libellé change, l'action non : et elle est définitive, d'où la
  // confirmation en deux temps portée par le bouton lui-même.
  const canDecline = !!a && (kind === 'outbound' || kind === 'inbound')
    && (!c.status || c.status === 'Open' || c.status === 'Unknown');
  const declineLabel = outbound ? 'Annuler le trade' : 'Refuser le trade';
  const held = canDecline && !outbound && heldIn(a);

  return `<div class="zoom-card w-sheet" role="dialog" aria-modal="true">
    <header class="z-head">
      <div class="head">
        ${avatarBtn(c, tone)}
        <div class="who"><div class="n">${partnerName(c)}${partnerHandle(c)}</div>
          <div class="t">#${c.tradeId} · ${timeAgo(c.created)}</div></div>
      </div>
      <button class="z-close" title="${t('Fermer')}">${ic('x')}</button>
    </header>
    <div class="z-body">
      ${kind === 'past' ? outcomeHtml(c) : ''}
      ${a ? `<section class="z-hero" data-tone="${tone}">
        <div class="z-verdict">
          <span class="tc-pill ${tone}">${verdictIcon(c.verdict)} ${escapeHtml(t(c.verdict?.label || ''))}</span>
          ${expires && (kind === 'inbound' || kind === 'outbound') ? `<span class="z-exp">${ic('clock')} ${t('Expire {ago}', { ago: expires })}</span>` : ''}
        </div>
        ${balanceHtml(a, { big: true })}
      </section>` : `<div class="z-empty">${t('Détail indisponible pour ce trade.')}</div>`}
      ${a ? zoomSideHtml(t('Vous donnez'), a.give, a, false) : ''}
      ${a ? zoomSideHtml(t(outbound ? 'Vous demandez' : 'Vous recevez'), a.get, a, true) : ''}
      ${a ? flagsHtml(a) : ''}
    </div>
    ${held ? `<div class="z-msg err">${escapeHtml(t('Un objet est en hold : Roblox refuserait le trade.'))}</div>` : '<div class="z-msg" hidden></div>'}
    <footer class="z-foot">
      <button class="z-open">${t('Ouvrir sur Roblox')} ${ic('external')}</button>
      ${a ? `<button class="z-share" title="${t('Image copiée : colle-la dans Discord.')}">${ic('copy')} ${t("Copier l'image")}</button>` : ''}
      ${canDecline && !outbound ? `<button class="z-counter">${ic('counter')} ${t('Contre-offre')}</button>` : ''}
      ${canDecline ? `<button class="z-decline" data-kind="${kind}">${t(declineLabel)}</button>` : ''}
      ${canDecline && !outbound ? `<button class="z-accept"${held ? ' disabled' : ''}>${ic('check')} ${t('Accepter')}</button>` : ''}
    </footer>
  </div>`;
}

/**
 * Le clavier. Hors saisie de texte : H bascule le mode anonyme de n'importe
 * où ; 1 à 7 choisissent un onglet et R vérifie maintenant, tant qu'aucune
 * surcouche n'est ouverte. Échap referme ce qui est au premier plan : le zoom
 * d'abord, puis la fiche d'un joueur.
 */
document.addEventListener('keydown', (e) => {
  const zoom = document.getElementById('zoom'), side = document.getElementById('side');
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input, textarea, select, [contenteditable]');
  const key = e.key.toLowerCase();
  // Un raccourci tapé alors qu'un bouton garde le focus d'un clic : Chrome passerait ce bouton en :focus-visible
  // (anneau bleu sur l'icône quittée). Focus venu de la souris : relâché ; venu du clavier (Tab, flèches) : il suit.
  const settle = (to) => {
    const at = document.activeElement;
    if (!at || at === document.body || !at.matches?.('button, a, [tabindex]')) return;
    if (to && at.matches(':focus-visible')) to.focus(); else at.blur();
  };
  if (plain && key === 'h') { e.preventDefault(); settle(); toggleAnon(); return; }
  if (plain && !zoom && !side) {
    if (/^[1-9rt]$/.test(key) && $('#me-menu')) closeMeMenu();   // sinon le menu du compte resterait par-dessus le nouvel onglet
    const to = /^[1-9]$/.test(e.key) && shownTabs()[Number(e.key) - 1];
    if (to) { e.preventDefault(); settle(to); to.click(); return; }
    if (key === 'r') { e.preventDefault(); settle(); $('#btn-refresh').click(); return; }
    if (key === 't') { e.preventDefault(); settle(); $('#btn-trade').click(); return; }
  }
  if (tab === 'coin' && !zoom && !side && !e.target.closest?.('.tabs')) coinMod.mod?.coinKey(listEl, e);
  if (e.key !== 'Escape') return;
  if (counterMod.mod?.counterOpen()) counterMod.mod.closeCounterEditor();
  else if (zoom) closeZoom();
  else if (side) closePlayer();
});

function closeZoom() {
  if (!document.getElementById('zoom')) { zoomed = null; return; }
  zoomed = null;
  // Le compte a rebours du « Confirmer ? » tournerait sur un bouton detache,
  // et rearmerait le bouton suivant a sa place.
  clearTimeout(armTimer);
  const z = document.getElementById('zoom');
  z.remove();
  releaseFocus(z);
}

function openZoom(tradeId) {
  const hit = findCard(tradeId);
  // Trade pas encore évalué : rien à agrandir, on ouvre la page Roblox.
  if (!hit) { B.tabs.create({ url: tradeUrl(tradeId) }); return; }

  zoomed = tradeId;
  const wrap = openOverlay(zoomHtml(hit.card, hit.kind), closeZoom);
  wrap.querySelector('.z-open').addEventListener('click', () => {
    B.tabs.create({ url: hit.card.url || tradeUrl(tradeId) });
  });
  wrap.querySelector('[data-player]')?.addEventListener('click', (e) => openPlayer(Number(e.currentTarget.dataset.player)));
  wrap.querySelector('.z-share')?.addEventListener('click', () => copyTradeImage(hit.card, hit.kind, wrap));
  const dec = wrap.querySelector('.z-decline');
  if (dec) dec.addEventListener('click', () => decline(dec, hit.card, dec.dataset.kind, wrap));
  const acc = wrap.querySelector('.z-accept');
  if (acc) acc.addEventListener('click', () => decline(acc, hit.card, 'inbound', wrap, 'ok'));
  wrap.querySelector('.z-counter')?.addEventListener('click', () => openCounter(tradeId));
}

const SHARE_KICKER = { inbound: 'Trade reçu', outbound: 'Trade envoyé', completed: 'Trade accepté' };

/** Le trade en image (la carte PNG du Mass send), dans le presse-papiers : à coller tel quel dans Discord. */
async function copyTradeImage(c, kind, wrap) {
  const a = c.analysis, msg = wrap.querySelector('.z-msg');
  const side = (s, incoming) => {
    const list = s.items.map(i => ({ n: i.acronym || i.name || '?', v: Number(i.value) || 0, r: Number(i.rap) || 0, p: i.projected ? 1 : undefined }));
    const rbx = incoming ? s.robuxNet : s.robux;
    if (s.robux > 0) list.push({ n: 'Robux', v: rbx, r: rbx });
    return list;
  };
  const e = { uid: c.partner?.id, name: c.partner?.displayName || c.partner?.name || '', at: c.created ? Date.parse(c.created) : Date.now(),
    items: { give: side(a.give, false), get: side(a.get, true) } };
  const urls = { give: a.give.items.map(i => i.thumb || null), get: a.get.items.map(i => i.thumb || null) };
  const say = (text, err) => { msg.hidden = false; msg.className = `z-msg${err ? ' err' : ''}`; msg.textContent = text; };
  try {
    const { renderSimCard } = await import('../background/sim-card.js');
    const png = renderSimCard(e, '', urls, { kicker: t(SHARE_KICKER[kind] || 'Trade'), foot: `RoNote · #${c.tradeId}` });
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    say(t('Image copiée : colle-la dans Discord.'));
  } catch {
    say(t('Copie refusée par le navigateur.'), true);
  }
}

/**
 * Refuser un trade reçu ou annuler un trade envoyé : le même appel côté
 * Roblox. Réussi, le trade disparaît du popup sans attendre la vérification.
 */
const nixing = new Map();   // trade → son refus en cours ou en file
let nixLine = Promise.resolve();
/** Un refus à la fois : une rafale de clics passe à la suite, et une pause de Roblox vaut pour toute la file. */
function sendDecline(tradeId, kind) {
  if (!nixing.has(tradeId)) {
    const run = nixLine.then(() => declineNow(tradeId, kind)).finally(() => nixing.delete(tradeId));
    nixing.set(tradeId, run);
    nixLine = run.catch(() => {});
  }
  return nixing.get(tradeId);
}
async function declineNow(tradeId, kind) {
  const card = findCard(tradeId)?.card;
  for (let tries = 0; ; tries++) {
    const res = await send({
      type: 'ronote:decline', tradeId, kind: card?.kind || kind,
      partner: card?.partner?.displayName || card?.partner?.name || '',
      partnerId: card?.partner?.id || null
    }).catch((e) => ({ error: String(e?.message || e) }));   // worker injoignable : l'erreur s'affiche, le bouton revient
    if (res?.ok) {
      forgetTrade(tradeId);
      if (res.state) data.state = res.state;
    }
    if (res?.status !== 429) return res;
    // Roblox freine : on attend ce qu'il demande (5 s s'il ne dit rien), deux fois plus à chaque refus de suite, puis on reprend tout seul.
    const wait = Math.ceil((Number(res.retryAfter) || 5) * 2 ** tries);
    if (tries > 3 || wait > 120) return { ...res, error: t('Roblox limite encore les refus : réessaie dans une minute.') };
    await waitToast(wait);
  }
}
/** Le compte à rebours d'une pause demandée par Roblox. */
async function waitToast(seconds) {
  const until = Date.now() + seconds * 1000;
  document.querySelector('.rn-toast')?.remove();
  const el = document.createElement('div');
  el.className = 'rn-toast wait';
  el.setAttribute('role', 'status');
  document.body.appendChild(el);
  for (let left; (left = Math.ceil((until - Date.now()) / 1000)) > 0;) {
    el.innerHTML = `${ic('clock')}<span>${escapeHtml(t('Roblox limite les refus : patiente {n} s. La suite part toute seule, garde RoNote ouvert.', { n: left }))}</span>`;
    await new Promise(r => setTimeout(r, Math.min(1000, until - Date.now())));
  }
  el.remove();
}

/**
 * Accepter un trade reçu. Roblox peut exiger une vérification en deux étapes :
 * le code se tape alors dans une petite fenêtre (twostep.js), puis l'acceptation
 * repart. Mode que RoNote ne sait pas passer (clé de sécurité) : le trade s'ouvre
 * sur roblox.com, où l'on finit soi-même (`res.challenge`).
 */
async function sendAccept(tradeId) {
  const card = findCard(tradeId)?.card;
  let res = await send({
    type: 'ronote:accept', tradeId,
    partner: card?.partner?.displayName || card?.partner?.name || '',
    partnerId: card?.partner?.id || null
  }).catch((e) => ({ error: String(e?.message || e) }));   // sinon le bouton restait sur « Acceptation… »
  if (res?.twoStep?.key) res = await askTwoStepCode(res.twoStep);
  if (res?.ok) {
    forgetTrade(tradeId);
    if (res.state) data.state = res.state;
  } else if (res?.challenge) {
    B.tabs.create({ url: tradeUrl(tradeId) });
  }
  return res;
}

/**
 * La contre-offre se compose ici (counter.js) : les deux inventaires, l'écart
 * simulé à chaque objet, puis l'envoi en deux clics. Sans évaluation ni
 * partenaire connu, il n'y a rien à simuler : roblox.com prend le relais.
 */
function openCounter(tradeId) {
  const card = findCard(tradeId)?.card;
  if (!card?.analysis || !Number(card.partner?.id)) { B.tabs.create({ url: tradeUrl(tradeId) }); return; }
  closeZoom();   // le zoom du trade laisse la place à l'éditeur
  counterMod().then(({ openCounterEditor }) => openCounterEditor(card, {
    settings: data.settings,
    balanceHtml,
    avatarHtml,
    projHtml: projBadge,
    onSent: (res) => {
      forgetTrade(tradeId);
      if (res?.state) data.state = res.state;
      if (res?.card?.tradeId) cards.outbound.set(res.card.tradeId, res.card);   // la carte est là, sans relire Roblox
      renderHeader();
      renderList();
      sentToast(card.partner);
    }
  }));
}

/** 25 nov. : survoler Trade ou Contre-offre lance la lecture des deux inventaires (service worker,
 *  ronote:inv-warm) : l'éditeur les trouve souvent prêts au clic. Une fois par joueur et par 30 s. */
const warmed = new Map();
document.addEventListener('pointerover', (e) => {
  const el = e.target.closest?.('button[data-ctr], [data-prep]');
  if (!el || (!el.dataset.ctr && data.settings?.composeInPopup === false)) return;   // la page Roblox n'en a pas besoin
  const uid = el.dataset.ctr ? Number(findCard(Number(el.dataset.ctr))?.card?.partner?.id)
    : Number((/\/users\/(\d+)\/trade/.exec(el.dataset.open || '') || [])[1]);
  if (!uid || Date.now() - (warmed.get(uid) || 0) < 30e3) return;
  warmed.set(uid, Date.now());
  send({ type: 'ronote:inv-warm', partnerId: uid }).catch(() => {});
});

/** 25 nov. : le bouton Trade (Profils, Deals) compose le trade ici, dans le même éditeur que la contre-offre. */
// « Remplissage auto » lit les réglages du popup ; l'ancienne case du localStorage devient le réglage, une fois.
dealPrefs.settings = () => data.settings;
(() => {
  let old = null;
  try { old = localStorage.getItem(AUTOFILL_LEGACY); } catch { return; }
  if (old === null) return;
  const done = () => { try { localStorage.removeItem(AUTOFILL_LEGACY); } catch { /* privé */ } };
  if (old !== '1') { done(); return; }
  send({ type: 'ronote:settings', patch: { tradeAutoFill: true } })
    .then((r) => { if (r?.settings) { data.settings = r.settings; done(); } }).catch(() => {});   // échec : on réessaiera à la prochaine ouverture
})();

compose.open = (partner, mine, theirs) => {
  if (data.settings?.composeInPopup === false || !partner?.id) return false;
  closeZoom();
  counterMod().then(({ openNewTrade }) => openNewTrade(partner, mine, theirs, {
    settings: data.settings, balanceHtml, projHtml: projBadge,
    avatarHtml: () => avatarHtml({ headshot: partner.thumb }),
    onSent: (res) => {
      if (res?.state) data.state = res.state;
      if (res?.card?.tradeId) cards.outbound.set(res.card.tradeId, res.card);   // la carte est là, sans relire Roblox
      renderHeader(); renderList();
      sentToast(partner);
    }
  }));
  return true;
};

/**
 * 26 nov. : après un envoi, un bandeau dit à qui c'est parti, avec « Voir » vers les Envoyés, où le trade
 * est déjà (le worker l'y ajoute à l'instant : afterSend). Il s'efface seul au bout de 5 s.
 */
let toastTimer = 0;
function toast(icon, text) {
  document.querySelector('.rn-toast')?.remove();
  const el = document.createElement('div');
  el.className = `rn-toast${icon === 'alert' ? ' wait' : ''}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `${ic(icon)}<span>${escapeHtml(text)}</span>`;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 5000);
  return el;
}
function sentToast(partner) {
  const who = partner?.displayName || partner?.name || '';
  const el = toast('check', who ? t('Trade envoyé à {who}', { who }) : t('Trade envoyé'));
  el.insertAdjacentHTML('beforeend', `<button type="button">${t('Voir')}</button>`);
  el.querySelector('button').addEventListener('click', () => { el.remove(); selectTab('outbound'); });
}

/** Ce qu'affiche un bouton de geste, au repos et armé. `act` : nix (refuser/annuler) ou ok (accepter). */
function actLabels(act, outbound) {
  return act === 'ok'
    ? { idle: t('Accepter'), armed: t("Confirmer l'acceptation"), busy: t('Acceptation…'), run: sendAccept }
    : { idle: t(outbound ? 'Annuler le trade' : 'Refuser le trade'),
      armed: t(outbound ? "Confirmer l'annulation" : 'Confirmer le refus'), busy: t('Annulation…'),
      run: (id) => sendDecline(id, outbound ? 'outbound' : 'inbound') };
}

/**
 * Refus / annulation. Deux clics : le premier arme le bouton, le second envoie.
 * L'action est définitive côté Roblox : un clic de trop ne doit pas pouvoir
 * détruire une négociation.
 */
let armTimer = null;
async function decline(btn, card, kind, wrap, act = 'nix') {
  const outbound = kind === 'outbound';
  const L = actLabels(act, outbound);
  const idle = L.idle;
  const msg = wrap.querySelector('.z-msg');
  // Un seul geste armé à la fois : armer l'un désarme l'autre.
  for (const other of wrap.querySelectorAll('.z-foot [data-armed="1"]')) {
    if (other === btn) continue;
    other.dataset.armed = '0';
    other.classList.remove('armed');
    other.innerHTML = other.classList.contains('z-accept') ? `${ic('check')} ${t('Accepter')}` : actLabels('nix', outbound).idle;
  }

  if (btn.dataset.armed !== '1') {
    btn.dataset.armed = '1';
    btn.classList.add('armed');
    btn.textContent = L.armed;
    msg.hidden = false;
    msg.className = 'z-msg';
    msg.textContent = t('Cliquer une seconde fois pour confirmer. Action définitive côté Roblox.');
    clearTimeout(armTimer);
    armTimer = setTimeout(() => {
      btn.dataset.armed = '0';
      btn.classList.remove('armed');
      btn.innerHTML = act === 'ok' ? `${ic('check')} ${idle}` : idle;
      msg.hidden = true;
    }, 5000);
    return;
  }

  clearTimeout(armTimer);
  btn.disabled = true;
  btn.textContent = L.busy;
  const res = await L.run(card.tradeId);
  if (res?.ok) {
    if (wrap.isConnected) closeZoom();   // après une pause de Roblox, un autre trade est peut-être ouvert
    renderHeader();
    renderList();
    return;
  }
  btn.disabled = false;
  btn.dataset.armed = '0';
  btn.classList.remove('armed');
  btn.innerHTML = act === 'ok' ? `${ic('check')} ${idle}` : idle;
  if (res?.cancelled) return;
  msg.hidden = false;
  msg.className = 'z-msg err';
  msg.textContent = res?.challenge
    ? t('Roblox demande une vérification : le trade s\'est ouvert sur roblox.com, accepte-le là-bas.')
    : failText(res);
}

/**
 * Annulation depuis la carte : deux clics, le second dans les 5 s.
 *
 * L'etat « arme » ne peut pas vivre dans le seul DOM : une ecriture du service
 * worker reconstruit la liste et remettrait le bouton au repos sans prevenir :  * le second clic ne ferait que le rearmer, et le trade ne serait jamais refuse.
 * Il vit donc ici, entre dans la signature de la liste, et `bindList` le
 * rappelle sur le bouton refait.
 */
let nixTimer = null;
let armedAct = null;   // { id, act } : le geste armé d'une carte (nix = refuser/annuler, ok = accepter)

/** Retour au repos, que le bouton d'origine soit encore a l'ecran ou non. */
function disarmAct(btn) {
  clearTimeout(nixTimer);
  armedAct = null;
  if (!btn?.isConnected) return;
  btn.dataset.armed = '0';
  btn.classList.remove('armed');
  btn.innerHTML = ic(btn.dataset.act === 'ok' ? 'check' : 'x');
}

async function quickAct(btn, tradeId, kind, act) {
  if (btn.dataset.armed !== '1') {
    // Un seul geste armé à la fois, sur toute la liste.
    const prev = document.querySelector('.tc-btn[data-armed="1"]');
    if (prev && prev !== btn) disarmAct(prev);
    btn.dataset.armed = '1';
    btn.classList.add('armed');
    btn.textContent = t(act === 'ok' ? 'Accepter ?' : 'Confirmer ?');
    armedAct = { id: tradeId, act };
    clearTimeout(nixTimer);
    nixTimer = setTimeout(() => disarmAct(btn), 5000);
    return;
  }
  clearTimeout(nixTimer);
  armedAct = null;
  btn.disabled = true;
  btn.textContent = '…';
  const going = act === 'ok' ? sendAccept(tradeId) : sendDecline(tradeId, kind);
  if (act !== 'ok') renderList();   // la carte dit « … » tant que son refus est en file, même si on en refuse d'autres
  const res = await going;
  if (res?.ok) {
    renderHeader();
    renderList();
    return;
  }
  btn.disabled = false;
  disarmAct(btn);
  renderList();   // la liste a pu se redessiner pendant l'attente : le bouton affiché revient lui aussi
  if (res?.cancelled) return;
  toast('alert', res?.challenge
    ? t('Roblox demande une vérification : le trade s\'est ouvert sur roblox.com, accepte-le là-bas.')
    : failText(res));
}

/* =========================== fiche d'un joueur =========================== */

/**
 * La fiche d'un partenaire glisse depuis la droite. Elle s'ouvre aussitôt avec
 * ce que le popup sait déjà (ses trades affichés) ; le journal complet et ses
 * profils publics arrivent ensuite du service worker.
 */
const player = {
  id: 0, token: 0, who: null, headshot: null, res: null, chart: null, series: ['v'], range: '1y',
  faces: null, facesAll: false
};

/** Service worker resté sur l'ancienne version : le seul remède est de recharger RoNote. */
const whyText = (why, template) => (/message inconnu/.test(String(why))
  ? t('Recharge RoNote dans chrome://extensions pour activer la fiche.')
  : t(template, { why }));

const isIgnored = (id) => !!data.settings?.ignoredUsers?.some(u => Number(u.id) === id);
/** Favoris (`favUsers`) et joueurs à qui envoyer un trade plus tard (`laterUsers`) : des listes de réglages, comme les ignorés. */
const inUserList = (key, id) => !!data.settings?.[key]?.some(u => Number(u.id) === Number(id));
async function setUserListed(key, id, name, on, thumb = '') {
  const cur = (data.settings?.[key] || []).filter(u => Number(u.id) !== Number(id));
  const next = on ? [{ id: Number(id), name: String(name || '').slice(0, 40), at: Date.now(), ...(thumb ? { thumb, thumbAt: Date.now() } : {}) }, ...cur] : cur;
  const res = await send({ type: 'ronote:settings', patch: { [key]: next } });
  if (res?.settings) data.settings = res.settings;
}

/** Les trades de ce joueur que le popup a sous la main, tous onglets confondus. */
function liveTradesWith(id) {
  const out = [];
  for (const kind of LIST_KINDS) {
    for (const item of listOf(kind)) {
      if (Number(item.partner?.id) !== id) continue;
      out.push({ ...item, ...(cards[kind].get(item.tradeId) || {}), kind });
    }
  }
  return out;
}

function ageText(age) {
  if (age.unit === 'year') return plural(age.n, '{n} an', '{n} ans');
  if (age.unit === 'month') return age.n > 1 ? t('{n} mois', { n: age.n }) : t('1 mois');
  return plural(age.n, '{n} jour', '{n} jours');
}

/** Libellé et icône d'une ligne d'échange : son état, pas son premier événement. */
function playerRowInfo(r) {
  if (r.open && r.dir === 'out') return ['Offre envoyée', 'send', 'accent'];
  if (r.open) return r.kind === 'counter' ? ['Contre-offre reçue', 'counter', 'accent'] : ['Offre reçue', 'inbox', 'accent'];
  if (r.done) return ['Trade conclu', 'check-circle', 'win'];
  const info = KIND_INFO[r.kind];
  return [info?.label || '', KIND_ICON[r.kind] || 'dot', info?.tone || 'even'];
}

/** La chronologie des echanges avec ce joueur, reconstruite depuis les listes. */
const playerRows = () => partnerTimeline(player.res?.events || [], liveTradesWith(player.id));

/**
 * `rows` et `s` arrivent du rendu, qui les calcule une fois : la fiche les
 * refaisait deux fois par affichage, et `liveTradesWith` parcourt les trois
 * listes en recopiant chaque trade au passage.
 */
/* ------------------------------- Neuronal --------------------------------
   Ce que le réseau Neuronal sait du joueur ou de l'objet d'une fiche : s'il est
   dans la base, et ses derniers trades (lus par le service worker, voir
   background/neuronal.js). Rien ne s'affiche tant que l'option est coupée. */

// Le logo actuel de neuronal.live (le « N » à la couronne, celui de l'en-tête du site), en image comme là-bas.
const NW_MARK = '<img class="nw-mark" src="../assets/neuronal-logo.png" alt="" width="16" height="16">';
const nwOn = () => !!data.settings?.neuronalLookup;
const nwAgo = (sec) => (sec ? timeAgo(sec * 1000) : '');

/** L'état d'une lecture : chargement, raison d'une absence, ou null quand la fiche est là. */
function nwStateHtml(res, unknownText) {
  if (!res) return '<div class="p-skel nw-skel"></div>';
  if (res.off) return '';
  if (res.locked) return lockHtml(res, true);       // réservé aux abonnés (refus du serveur)
  if (res.unavailable) return `<div class="nw-none">${t("Neuronal n'a pas encore ouvert ses fiches à l'extension.")}</div>`;
  if (res.limited) return `<div class="nw-none">${t('Trop de fiches demandées : réessaie dans quelques minutes.')}</div>`;
  if (res.error || !res.data) return `<div class="nw-none">${t('Neuronal est injoignable.')}</div>`;
  if (!res.data.known) return `<div class="nw-none">${ic('help')} ${unknownText}</div>`;
  return null;
}

function neuronalPlayerHtml() {
  if (!nwOn()) return '';
  const res = player.nw;
  const head = `<div class="p-h nw-h">${NW_MARK} Neuronal</div>`;
  const state = nwStateHtml(res, t('Pas dans la base Neuronal.'));
  if (state !== null) return state ? head + state : '';
  const d = res.data;
  const flags = [
    `<span class="p-flag accent">${ic('check-circle')} ${t('Dans la base')}${d.first_seen ? ' · ' + t('repéré {ago}', { ago: nwAgo(d.first_seen) }) : ''}</span>`,
    d.ronote ? `<span class="p-flag nw-ro">${ic('check-circle')} ${t('Utilise RoNote')}</span>` : '',
    d.bot ? `<span class="p-flag warn">${ic('alert')} ${t('Bot de trade')}</span>` : '',
    d.term ? `<span class="p-flag loss">${ic('ban')} ${t('Compte terminé')}</span>` : ''
  ].filter(Boolean).join('');
  const st = d.stats || {};
  const tiles = `<div class="w-facts nw-facts">
    ${factHtml(t('Trades vus'), fmtNum(d.trades || 0))}
    ${factHtml(t('Partenaires'), fmtNum(d.partners || 0))}
    ${factHtml(t('Bilan'), st.judged ? `<em class="${toneOf(st.net || 0)}">${amountSigned(st.net || 0)}</em>` : 'N/A',
      st.judged ? t('{w} gagnés · {l} perdus', { w: st.won || 0, l: st.lost || 0 }) : '')}
  </div>`;
  const recent = (d.recent || []).length
    ? `<div class="nc-list">${d.recent.map(tr => nwTradeCard(tr, true)).join('')}</div>`
    : `<div class="nw-none">${t("Aucun trade prouvé dans le réseau pour l'instant.")}</div>`;
  return `${head}<div class="p-flags">${flags}</div>${tiles}
    <div class="p-h">${t('Ses derniers trades')}</div>${recent}`;
}

function neuronalItemHtml(res) {
  if (!nwOn()) return '';
  const head = `<div class="p-h nw-h">${NW_MARK} Neuronal</div>`;
  const state = nwStateHtml(res, t("Cet objet n'apparaît dans aucun trade du réseau."));
  if (state !== null) return state ? head + state : '';
  const d = res.data;
  const tiles = `<div class="w-facts">
    ${factHtml(t('Trades vus'), fmtNum(d.trades || 0))}
    ${factHtml(t('Détenteurs suivis'), fmtNum(d.holders || 0), d.copies > d.holders ? t('{n} exemplaires', { n: fmtNum(d.copies) }) : '')}
  </div>`;
  const holders = (d.top_holders || []).length
    ? `<div class="nw-holders">${d.top_holders.map(h => `<span class="nw-holder">${escapeHtml(h.name || '#' + h.id)}${h.n > 1 ? ` <b>×${h.n}</b>` : ''}</span>`).join('')}</div>`
    : '';
  const recent = (d.recent || []).length
    ? `<div class="p-h">${t('Ses derniers trades')}</div><div class="nc-list">${d.recent.map(tr => nwTradeCard(tr)).join('')}</div>`
    : '';
  return `${head}${tiles}${holders}${recent}`;
}

function playerBodyHtml(rows = playerRows(), s = partnerStats(rows)) {
  const res = player.res;
  const roli = res?.roli, prof = res?.profile;
  const age = accountAge(prof?.created);

  // La valeur de son inventaire, en grand : ou pourquoi on ne l'a pas. Faute
  // du profil Rolimon's, le dernier relevé de son historique fait l'affaire.
  const lastPt = player.chart?.points?.[player.chart.points.length - 1];
  const variation = '<span class="w-pill" id="p-var" hidden></span>';
  const chartOn = res ? res.rolimons !== false : data.settings?.useRolimons !== false;
  let hero = `<div class="ls-l">${t("Valeur de l'inventaire")}</div>`;
  if (!res) {
    hero += '<div class="p-skel"></div>';
  } else if (roli && !roli.private && roli.value) {
    hero += `<div class="p-top"><div class="p-amount">${amount(roli.value)}</div>${variation}</div>
      <div class="p-sub">${[t('RAP {v}', { v: amount(roli.rap) }), roli.rank ? t('rang {n}', { n: rankText(roli.rank) }) : ''].filter(Boolean).join(' · ')}</div>`;
  } else if (!roli?.private && lastPt?.v) {
    hero += `<div class="p-top"><div class="p-amount">${amount(lastPt.v)}</div>${variation}</div>
      <div class="p-sub">${t('RAP {v}', { v: amount(lastPt.r) })} · ${t("d'après l'historique Rolimon's")}</div>`;
  } else {
    const why = !res.rolimons ? t("Rolimon's est désactivé dans les réglages")
      : roli?.private ? t('Inventaire privé')
      : roli ? t("Rolimon's n'a pas encore scanné cet inventaire.")
      : res.why ? whyText(res.why, 'Profil public indisponible, {why}.')
      : t('Profil public indisponible.');
    hero += `<div class="p-none">${escapeHtml(why)}</div>`;
  }

  const flags = [
    age ? (age.days < YOUNG_ACCOUNT_DAYS
      ? `<span class="p-flag warn">${ic('alert')} ${t('Compte récent : {age}', { age: ageText(age) })}</span>`
      : `<span class="p-flag">${ic('clock')} ${t('Compte de {age}', { age: ageText(age) })}</span>`) : '',
    prof?.banned || roli?.terminated ? `<span class="p-flag loss">${ic('ban')} ${t('Compte banni')}</span>` : '',
    prof?.verified ? `<span class="p-flag accent">${ic('check-circle')} ${t('Vérifié')}</span>` : '',
    roli?.lastOnline ? `<span class="p-flag">${ic('pulse')} ${t('En ligne {ago}', { ago: timeAgo(roli.lastOnline) })}</span>` : '',
    res?.ignored ? `<span class="p-flag face" title="${escapeHtml(t("Ses trades ne déclenchent plus d'alerte."))}">${ic('user-off')} ${t('Ignoré')}</span>` : ''
  ].filter(Boolean).join('');

  const tiles = `<div class="w-facts">
    ${factHtml(t('Offres reçues'), s.received)}
    ${factHtml(t('Offres envoyées'), s.sent)}
    ${factHtml(t('Gain moyen'), s.avgIn == null ? 'N/A' : `<em class="${toneOf(s.avgIn, 3)}">${fmtPct(s.avgIn)}</em>`,
      s.rated ? plural(s.rated, 'sur {n} offre', 'sur {n} offres') : '')}
    ${factHtml(t('Trades conclus'), s.done,
      s.net != null ? `<em class="${toneOf(s.net)}">${t('bilan {v}', { v: amountSigned(s.net) })}</em>` : '')}
  </div>`;

  // Le verdict de la relation, seulement quand il repose sur plus d'une offre.
  let verdictLine = '';
  if (s.rated >= 2 && s.avgIn <= -10) {
    verdictLine = `<div class="w-rev loss">${ic('trend-down')} ${t('Ses offres te font perdre {pct} en moyenne.', { pct: sharePct(Math.abs(s.avgIn)) })}</div>`;
  } else if (s.rated >= 2 && s.avgIn >= 3) {
    verdictLine = `<div class="w-rev win">${ic('trend-up')} ${t('Ses offres te sont favorables : {pct} en moyenne.', { pct: fmtPct(s.avgIn) })}</div>`;
  }

  const list = rows.length
    ? `<div class="jr-day p-list">${rows.slice(0, 40).map(r => {
        const [label, icon, tone] = playerRowInfo(r);
        const rated = r.pct != null && !r.unknown;
        const sub = [timeAgo(r.at),
          rated && r.get != null && r.give != null ? t('{a} reçu vs {b} donné', { a: fmtNum(r.get), b: fmtNum(r.give) }) : ''
        ].filter(Boolean).join(' · ');
        const pill = rated ? `<span class="jr-pill ${toneOf(r.pct, 3)}">${fmtPct(r.pct)}</span>`
          : r.unknown ? `<span class="jr-pill face">${ic('help')}</span>` : '';
        return `<button class="jr" data-ptrade="${r.tradeId}">
          <span class="jr-ic" data-tone="${tone}">${ic(icon)}</span>
          <span class="jr-m"><span class="jr-t">${label ? t(label) : ''} <span class="jr-x">#${r.tradeId}</span></span>
            ${sub ? `<span class="jr-s">${sub}</span>` : ''}</span>
          <span class="jr-r">${pill}</span>
        </button>`;
      }).join('')}</div>`
    : `<div class="ls-none">${t("Aucun échange avec ce joueur pour l'instant.")}</div>`;

  return `<section class="p-hero">${hero}${flags ? `<div class="p-flags">${flags}</div>` : ''}${chartOn ? '<div class="p-chart" id="p-chart"></div>' : ''}</section>
    <div class="p-h">${t('Entre vous')}</div>
    ${tiles}${verdictLine}
    ${chartOn ? playerFacesHtml() : ''}
    <div class="p-h">${t('Vos échanges')}${rows.length ? ` <small>${rows.length}</small>` : ''}</div>
    ${list}
    ${neuronalPlayerHtml()}`;
}

/**
 * La courbe de son inventaire, comme celle du portefeuille : value, RAP et
 * collectibles superposables, et la variation de sa value sur la période.
 */
function renderPlayerChart(animate = false) {
  const box = document.getElementById('p-chart');
  if (!box) return;
  const ch = player.chart;
  if (!ch) { box.innerHTML = '<div class="p-cskel"></div>'; return; }
  const nochart = (why) => {
    box.innerHTML = `<div class="w-nochart">${escapeHtml(whyText(why, 'Historique indisponible : {why}.'))}</div>`;
  };
  if (!ch.points?.length) { nochart(ch.error || t('réponse vide')); return; }

  // La variation de la periode s'affiche a cote du solde, hors du graphique.
  const pill = (pts, avail) => {
    const varEl = document.getElementById('p-var');
    if (!varEl) return;
    const first = pts.find(p => p.v > 0)?.v || 0;
    const last = pts[pts.length - 1]?.v || 0;
    varEl.hidden = !(avail.v && pts.length >= 2 && first);
    if (!varEl.hidden) {
      varEl.className = `w-pill ${toneOf(last - first)}`;
      varEl.innerHTML = pillText(avail.v, last - first, ((last - first) / first) * 100);
    }
  };

  const drawn = renderRangedChart({
    box, points: ch.points, series: WALLET_SERIES, state: player,
    attr: 'p', id: 'p-plot', animate, redraw: renderPlayerChart, after: pill
  });
  if (!drawn) nochart(t('réponse vide'));
}

/** Une ligne de bundle : vignette, nom, quantité, et ce qu'il pèse. */
function faceRow(l) {
  const href = `https://www.roblox.com/${l.kind === 'bundle' ? 'bundles' : 'catalog'}/${l.id}`;
  const img = l.thumb ? `<img src="${escapeHtml(l.thumb)}" alt="" loading="lazy">` : `<div class="ph">${ic('box')}</div>`;
  return `<a class="rec-row p-face" href="${escapeHtml(href)}" target="_blank" rel="noreferrer">
    ${img}
    <div class="rec-n">${escapeHtml(l.name)}${l.count > 1 ? ` ×${l.count}` : ''}</div>
    <div class="rec-v">${amount(l.total)}</div>
  </a>`;
}

/** Son inventaire coté (ses bundles compris), du plus gros au plus petit. */
function playerFacesHtml() {
  const f = player.faces;
  const copies = (list) => list.reduce((s, l) => s + l.count, 0);
  const head = (n) => `<div class="p-h">${t('Son inventaire')}${n ? ` <small>${n}</small>` : ''}</div>`;
  if (!f) return head(0) + '<div class="p-fskel"></div>';
  if (f.error || (!f.ok && !f.partial)) {
    const why = f.private ? t('Inventaire privé')
      : whyText(f.error || t(f.reason || 'réponse vide'), 'Inventaire indisponible, {why}.');
    return head(0) + `<div class="ls-none p-fnone">${escapeHtml(why)}</div>`;
  }

  const lines = f.items || [];
  const shown = player.facesAll ? lines : lines.slice(0, 8);
  const rows = shown.length
    ? shown.map(l => faceRow(l)).join('')
    : `<div class="ls-none">${t('Aucun item coté.')}</div>`;
  const more = lines.length > shown.length
    ? `<button class="p-more" data-fmore>${plural(lines.length - shown.length, '+ {n} autre', '+ {n} autres')}</button>`
    : '';
  const partial = f.partial
    ? `<div class="note">${escapeHtml(t('Liste incomplète : {why}.', { why: t(f.reason) }))}</div>`
    : '';
  return `${head(copies(lines))}<div class="jr-day p-faces">${rows}${more}</div>${partial}`;
}

function playerFootHtml() {
  const ignored = player.res ? !!player.res.ignored : isIgnored(player.id);
  return `<button class="z-open" data-url="https://www.roblox.com/users/${player.id}/profile">${t('Profil Roblox')} ${ic('external')}</button>
    <button class="z-open" data-url="https://www.rolimons.com/player/${player.id}">Rolimon's ${ic('external')}</button>
    ${player.nw?.data?.known ? `<button class="z-open" data-url="${NEURONAL.site}?focus=${player.id}">Neuronal ${ic('external')}</button>` : ''}
    ${['favUsers', 'laterUsers'].map((key) => {
      const on = inUserList(key, player.id);
      const [icon, add, del] = key === 'favUsers' ? ['star', 'Favori', 'Retirer des favoris'] : ['clock', 'Envoyer plus tard', 'Retirer de « plus tard »'];
      return `<button class="p-mute p-list${on ? ' on' : ''}" data-plist="${key}">${ic(icon)} ${t(on ? del : add)}</button>`;
    }).join('')}
    <button class="p-mute${ignored ? ' on' : ''}" data-mute>${ic('user-off')} ${t(ignored ? 'Ne plus ignorer' : 'Ignorer')}</button>`;
}

function bindPlayer(root) {
  root.querySelectorAll('button[data-url]').forEach(b => { b.onclick = () => B.tabs.create({ url: b.dataset.url }); });
  root.querySelectorAll('[data-ptrade]').forEach(b => {
    b.onclick = () => {
      const id = Number(b.dataset.ptrade);
      openAnyTrade(id, null, b);
    };
  });
  const mute = root.querySelector('[data-mute]');
  if (mute) mute.onclick = () => toggleMute(mute);
  root.querySelectorAll('[data-plist]').forEach(b => {
    b.onclick = async () => {
      const who = player.who || {};
      b.disabled = true;
      await setUserListed(b.dataset.plist, player.id, who.displayName || who.name || '', !inUserList(b.dataset.plist, player.id), player.headshot || '');
      renderPlayer();
    };
  });
  const more = root.querySelector('[data-fmore]');
  if (more) more.onclick = () => { player.facesAll = true; renderPlayer(); };
}

/**
 * Les trois reponses de la fiche (profil, visages, historique) reviennent
 * souvent coup sur coup, et chacune reconstruisait la fiche entiere sous les
 * yeux de l'utilisateur. Une seule reconstruction par image d'affichage.
 */
let playerFrame = 0, playerAnimPending = false;
function queueRenderPlayer(animateChart = false) {
  playerAnimPending = playerAnimPending || animateChart;
  cancelAnimationFrame(playerFrame);
  playerFrame = requestAnimationFrame(() => {
    const animate = playerAnimPending;
    playerAnimPending = false;
    renderPlayer(animate);
  });
}

function renderPlayer(animateChart = false) {
  const body = document.getElementById('p-body');
  if (!body) return;
  const rows = playerRows();
  const s = partnerStats(rows);
  const top = body.scrollTop;
  body.innerHTML = playerBodyHtml(rows, s);
  renderPlayerChart(animateChart);
  body.scrollTop = top;
  document.getElementById('p-foot').innerHTML = playerFootHtml();
  // L'anneau de l'avatar prend la couleur de la relation : ses offres, en moyenne.
  document.getElementById('p-ring').className = `av-ring p-av ${s.rated ? toneOf(s.avgIn, 3) : ''}`;
  bindPlayer(document.getElementById('side'));
}

/** Ignorer un joueur coupe les alertes de ses trades ; ça se défait d'un clic. */
async function toggleMute(btn) {
  const on = !(player.res ? player.res.ignored : isIgnored(player.id));
  const who = player.who || {};
  btn.disabled = true;
  const res = await send(on
    ? { type: 'ronote:mute', userId: player.id, name: who.displayName || who.name || '' }
    : { type: 'ronote:unmute', userId: player.id });
  if (res?.settings) data.settings = res.settings;
  if (player.res) player.res.ignored = isIgnored(player.id);
  renderPlayer();
}

/** Referme la fiche : elle repart vers le popup, qui reprend ensuite sa largeur. */
function closePlayer() {
  player.token++;   // les réponses encore en route ne redessinent plus rien
  player.id = 0;
  cancelAnimationFrame(playerFrame);
  const side = document.getElementById('side');
  if (!side) return;
  releaseFocus(side);
  const done = () => {
    side.remove();
    if (!document.getElementById('side')) document.documentElement.classList.remove('side-open');
  };
  if (REDUCED_MOTION) { done(); return; }
  side.removeAttribute('id');   // une autre fiche peut s'ouvrir pendant la sortie
  side.classList.add('out');
  setTimeout(done, 160);
}

function openPlayer(id, from = null) {
  if (!id) return;
  // Un second clic sur le même joueur referme sa fiche.
  if (player.id === id && document.getElementById('side')) { closePlayer(); return; }
  const live = liveTradesWith(id);
  const seed = live.find(c => c.headshot) || live[0]
    || Object.values(cards).flatMap(m => [...m.values()]).find(c => Number(c.partner?.id) === id)
    || (from && { partner: { id, name: from.name || '' }, headshot: from.thumb || null });   // un profil hors de mes trades
  if (!seed) return;
  const token = ++player.token;
  Object.assign(player, {
    id, who: seed.partner || { id }, headshot: seed.headshot || null,
    res: null, chart: null, faces: null, facesAll: false, nw: null
  });
  if (nwOn()) {
    const paintNw = (res) => {
      if (token !== player.token) return;
      player.nw = res || { error: 'empty' };
      renderPlayer();
    };
    send({ type: 'ronote:neuronal', kind: 'player', id }).then(paintNw, () => paintNw(null));
  }

  // La fiche s'ouvre à côté de la liste, qui reste utilisable : le popup
  // s'élargit pour elle. Changer de joueur remplace son contenu sur place.
  let side = document.getElementById('side');
  const swap = !!side;
  if (!side) {
    side = document.createElement('aside');
    side.className = 'side';
    side.id = 'side';
    document.body.appendChild(side);
    document.documentElement.classList.add('side-open');
  }

  const who = player.who;
  side.innerHTML = `<div class="zoom-card p-sheet${swap ? ' swap' : ''}" role="dialog" aria-label="${escapeHtml(t('Fiche du joueur'))}">
    <header class="z-head">
      <div class="head">
        <span class="av-ring p-av" id="p-ring">${avatarHtml({ headshot: player.headshot })}</span>
        <div class="who"><div class="n">${escapeHtml(who.displayName || who.name || t('Joueur'))}</div>
          <div class="t">${who.name ? '@' + escapeHtml(who.name) : ''}</div></div>
      </div>
      <button class="z-close" title="${t('Fermer')}">${ic('x')}</button>
    </header>
    <div class="z-body" id="p-body">${playerBodyHtml()}</div>
    <footer class="z-foot p-foot" id="p-foot">${playerFootHtml()}</footer>
  </div>`;
  bindPlayer(side);
  renderPlayerChart();
  side.querySelector('.z-close').addEventListener('click', closePlayer);
  captureFocus(side, '.z-close');

  const still = () => player.token === token;
  const failed = (why) => ({ events: [], why, rolimons: data.settings?.useRolimons !== false, ignored: isIgnored(id) });
  // La courbe vient d'une page plus lourde : elle arrive à part, sans retenir le reste.
  if (data.settings?.useRolimons !== false) {
    send({ type: 'ronote:player-history', userId: id }).then((res) => {
      if (!still()) return;
      player.chart = res?.points?.length ? { points: res.points } : { error: res?.error || t('réponse vide') };
      // Sans profil Rolimon's, la valeur affichée vient de cet historique : toute la fiche se redessine.
      if (player.res && !player.res.roli?.value) queueRenderPlayer(true); else renderPlayerChart(true);
    }, () => {
      if (!still()) return;
      player.chart = { error: t('réponse vide') };
      renderPlayerChart();
    });
    // Ses bundles : trois appels (profil, inventaire Rolimon's, bundles Roblox), à part eux aussi.
    send({ type: 'ronote:player-faces', userId: id }).then((res) => {
      if (!still()) return;
      player.faces = res?.faces || { error: res?.error || t('réponse vide') };
      queueRenderPlayer();
    }, () => {
      if (!still()) return;
      player.faces = { error: t('réponse vide') };
      queueRenderPlayer();
    });
  }
  send({ type: 'ronote:player', userId: id, name: who.name || '', displayName: who.displayName || '' }).then((res) => {
    if (!still()) return;
    player.res = res && !res.error ? res : failed(res?.error || t('réponse vide'));
    queueRenderPlayer();
  }, () => {
    if (!still()) return;
    player.res = failed(t('réponse vide'));
    queueRenderPlayer();
  });
}

/* ================================ accueil ================================ */

/**
 * L'accueil : ce qui s'est passé aujourd'hui et ce qui attend une action, d'un
 * coup d'œil. Tout vient de ce que le popup a déjà (journal, listes, série du
 * portefeuille) : ouvrir l'onglet ne déclenche aucun appel.
 */
const VERSION_KEY = 'ronote:seenVersion';
const appVersion = () => B.runtime.getManifest?.().version || '';

/** Une version pas encore vue : l'accueil propose ses nouveautés, une fois. */
function newsPending() {
  const v = appVersion();
  if (!v) return false;
  try { return localStorage.getItem(VERSION_KEY) !== v; } catch { return false; }
}
/** « Mon année » sur l'accueil, en décembre et janvier : la grande carte tant qu'on ne l'a pas ouverte, un bandeau ensuite. */
function yearPending() {
  try { return localStorage.getItem('ronote:year') !== String(yearOf()); } catch { return false; }
}
/** Un petit mot de trader, un par jour. */
const yearQuip = () => [t('Ton pire trade est dedans. Désolé.'), t('Garanti sans lowball.'), t('Le Père Noël n’accepte pas les projected.'), t('Arrivé sans passer par le hold.')][new Date().getDate() % 4];
/** `mini` : la même carte en bandeau, une fois l'année déjà ouverte. */
function yearCard(mini = false) {
  const y = yearOf(), now = new Date(), xmas = now.getMonth() === 11 || now.getDate() <= 6;   // la neige fond à l'Épiphanie
  return `<button class="h-year${mini ? ' mini' : ''}" data-year>
    ${xmas ? `<span class="hy-snow"></span><svg class="hy-cap" viewBox="0 0 480 20" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="${melt(480, 20, 6)}"/></svg>` : ''}
    ${mini ? '' : `<span class="hy-n">${y}</span>`}
    <span class="hy-t">${mini ? t('Ton année {y}', { y }) : t('Ton année {y} est prête', { y })}</span><span class="hy-s">${yearQuip()}</span>
    <span class="hy-go">${ic('play')}${mini ? '' : t('Découvrir')}</span>
  </button>`;
}
function openYear() {
  try { localStorage.setItem('ronote:year', String(yearOf())); } catch { /* le bandeau reviendra */ }
  send({ type: 'ronote:wrapped-open' }).catch(() => {});
  renderList();
}
function markNewsSeen() {
  try { localStorage.setItem(VERSION_KEY, appVersion()); } catch { /* le bandeau reviendra */ }
}

/**
 * La réponse à « Rejoindre la carte Neuronal ? ». La demande de permission part
 * AVANT tout await (le navigateur exige qu'elle suive le clic) ; le worker est
 * prévenu en même temps, car Firefox ferme le popup sur la boîte de permission
 * et la suite de cette fonction ne s'exécute alors jamais (voir neuronalJoinAt).
 */
let joinRefused = false;   // permission refusée : la carte le dit au lieu de rester muette
async function joinNeuronal(yes) {
  if (!yes) {
    await send({ type: 'ronote:settings', patch: { neuronalAsked: true } });
    return;
  }
  const asking = B.permissions.request({ origins: NEURONAL.origins, ...dataConsent('personallyIdentifyingInfo', 'websiteContent') }).catch(() => false);
  send({ type: 'ronote:settings', patch: { neuronalJoinAt: Date.now() } });
  if (!await asking) {
    joinRefused = true;
    await send({ type: 'ronote:settings', patch: { neuronalJoinAt: 0 } });
    renderList();
    return;
  }
  // La carte disparaît d'elle-même : les réglages changent, l'accueil se redessine.
  await send({ type: 'ronote:settings', patch: { neuronalShare: true, neuronalShareInv: true, neuronalLookup: true, neuronalAsked: true, neuronalJoinAt: 0 } });
}

/** Change d'onglet comme un clic sur la barre. */
/**
 * Le sommaire « Premium » (13 déc., maquette M1 choisie par MYd) : les six outils Neuronal en cartes, chacune dit
 * à quoi elle sert. L'étoile marque ceux qu'ouvre un abonnement (le serveur tranche : lock.js), « Gratuit » les autres.
 */
const premiumTools = () => [
  ['profiles', 'radar', t('Profils'), t('Les joueurs à qui proposer un trade'), 'prem'],
  ['deals', 'flame', t('Deals'), t('Les bonnes affaires du marché, en direct'), 'prem'],
  ['myitems', 'box', t('Mes items'), t('Le meilleur prix de chacun de tes items'), 'prem'],
  ['tracked', 'pulse', 'Tracker', t('Tes comptes suivis : value, trades, habitudes'), 'prem'],
  ['tradeads', 'megaphone', t('Trade ads'), t('Ton annonce, republiée toute seule'), 'prem'],
  ['vchanges', 'trend-up', t('Value changes'), t('Les values qui viennent de bouger'), 'free'],
  // Freemium : gratuit avec une limite que l'abonnement lève (3 items surveillés ; deals relus toutes les 20 min).
  ['watch', 'eye', t('Watchlist'), t('Une alerte quand un item passe sous ton prix'), 'mix'],
  ['rdeals', 'percent', "Rolimon's", t('Les deals de rolimons.com'), 'mix'],
  ['coin', 'coin', t('Pile ou face'), t('Pour trancher un trade indécis'), 'free']
];
const PIN_MAX = 4;   // la grille du rail en tient quatre sans le faire défiler (popup de 600 px de haut)
// Pas d'étiquette par carte : la pastille de l'icône dit le statut (pleine, cerclée, neutre), et le bandeau en donne la clé (neutre = gratuit, sans le dire).
const KIND = () => ({ prem: 'Premium', mix: 'Freemium', free: t('Gratuit') });
// Le rang de l'abonné, aux couleurs des cartes de joueur (content/profile-card.js) : Elite, Insider, Tracker.
const tierOf = (services) => { const k = new Set((services || []).map(x => x?.key)); return k.has('bundle') ? 'elite' : k.has('discovery') ? 'insider' : k.has('tracking') ? 'tracker' : ''; };
function premiumHub() {
  const pinned = new Set(data.settings?.pinnedTools || []);
  const pin = (key) => {
    const on = pinned.has(key), full = !on && pinned.size >= PIN_MAX;
    return `<button class="ph-pin${on ? ' on' : ''}" data-pin="${key}" aria-pressed="${on}"${full ? ' disabled' : ''}
      title="${escapeHtml(t(on ? 'Retirer du rail' : full ? 'Quatre outils épinglés au plus' : 'Épingler sur le rail'))}">${ic('pin')}</button>`;
  };
  // 21 déc. (maquettes C2 et C3, MYd) : trois rubriques, une ligne par outil avec son état à droite ; les lignes se
  // partagent la hauteur du popup ou de la barre latérale (neuronal.css).
  const tools = Object.fromEntries(premiumTools().map(x => [x[0], x]));
  tools.mass = ['mass', 'workflow', 'Mass send', MASS_SEND ? t('Un trade, plusieurs joueurs') : t('Bientôt'), 'mix'];
  const row = ([go, icon, name, sub, kind]) => `<div class="ph-cell"><button class="ph-card ${kind}" ${go === 'mass' ? `data-mm="mass"${MASS_SEND ? '' : ' disabled'}` : `data-go-tab="${go}"`}>
      <span class="jr-ic" title="${KIND()[kind]}">${ic(icon)}</span><span class="ph-txt"><b>${name}</b><small>${escapeHtml(sub)}</small></span>
      <span class="ph-live" data-live="${go}"></span></button>${go !== 'mass' || MASS_SEND ? pin(go) : ''}</div>`;
  const SECTIONS = [['Trouver un trade', ['profiles', 'deals', 'rdeals', 'tradeads']], ['Suivre', ['tracked', 'myitems', 'vchanges', 'watch']], ['Outils', ['mass', 'coin']]];
  listEl.innerHTML = `<div class="pf-list ph">
    <div class="ph-hero"><i class="ph-star">${ic('star')}</i><span><b>RoNote Premium</b><small class="ph-key"><span><i class="prem"></i>Premium</span><span><i class="mix"></i>Freemium</span></small></span>
      <button class="ph-state" data-settings="s-premium" hidden></button></div>
    ${SECTIONS.map(([title, keys]) => `<section class="ph-sec" style="flex-grow: ${keys.length}"><h3>${escapeHtml(t(title))}</h3>
      <div class="ph-rows">${keys.map(k => row(tools[k])).join('')}</div></section>`).join('')}</div>`;
  hubLive();
  // L'état gardé par le worker, sans requête : la formule si on est connecté, sinon la porte d'entrée.
  send({ type: 'ronote:premium-status' }).catch(() => null).then((st) => {
    const b = listEl.querySelector('.ph-state');
    if (!b) return;
    const services = st?.signedIn ? st.me?.services || [] : [];
    const plans = services.map(s => s?.name).filter(Boolean).join(', ');
    b.closest('.ph').classList.add(tierOf(services) || 'elite');
    b.classList.toggle('on', !!plans);
    b.innerHTML = plans ? ic('check') + escapeHtml(plans) : escapeHtml(t('Débloquer'));
    b.hidden = false;
  });
}

/** L'état de chaque outil, à droite de sa ligne : ce que le worker a déjà (aucune requête) et les réglages. */
async function hubLive() {
  const st = await send({ type: 'ronote:hub-state' }).catch(() => null);
  const say = (key, text, tone = '') => {
    const el = listEl.querySelector(`.ph [data-live="${key}"]`);
    if (el && text) { el.textContent = text; el.className = `ph-live on ${tone}`; }
  };
  if (st?.profiles) say('profiles', t('{n} profils', { n: st.profiles }));
  if (st?.deals) say('deals', t('{n} en ce moment', { n: st.deals }), 'up');
  if (st?.ads) say('tradeads', t('auto-post actif'), 'up');
  if (st?.mass) say('mass', st.mass.running ? t('en cours · {n} envoyés', { n: st.mass.sent }) : t('en pause'), st.mass.running ? 'up' : 'warn');
  const watched = (data.settings?.watchList || []).length;
  if (watched) say('watch', t('{n} surveillés', { n: watched }));
}

/** Les outils épinglés : leur onglet (caché sinon) se montre sur le rail, dans un tiroir sous l'étoile.
 *  Le tiroir se replie par sa poignée ; replié ou non, c'est gardé sur ce navigateur (localStorage). */
function setFolded(folded) {
  $('#rail-prem').classList.toggle('folded', folded);
  $('#rail-prem .rail-fold').inert = folded;
  markActive();   // replié, l'outil ouvert n'a plus sa place : c'est l'étoile qui s'allume
}
/** Un bouton qui replie quelque chose et s'en souvient sur ce navigateur (une affaire d'écran, pas un réglage). */
function foldable(btn, key, apply) {
  const set = (folded) => { apply(folded); btn.setAttribute('aria-expanded', String(!folded)); };
  btn.addEventListener('click', () => {
    const folded = btn.getAttribute('aria-expanded') === 'true';
    try { localStorage.setItem(key, folded ? '1' : ''); } catch { /* privé : déplié à la prochaine ouverture */ }
    set(folded);
  });
  try { if (localStorage.getItem(key)) set(true); } catch { /* privé */ }
}
const pinKey = (el) => el?.dataset.tab || el?.dataset.mm;
/** Les épinglés dans l'ordre de `list` (réglage pinnedTools, ou l'ordre en cours de glissement). */
function renderPins(list = data.settings?.pinnedTools || []) {
  const any = list.some(k => k !== 'mass' || MASS_SEND);
  $('#rail-prem').classList.toggle('has-pins', any);
  $('#btn-fold').hidden = !any;
  for (const el of document.querySelectorAll('#rail-pins > *')) {
    const key = pinKey(el), at = list.indexOf(key);
    const show = at >= 0 && (key !== 'mass' || MASS_SEND);
    el.hidden = !show;
    el.tabIndex = show ? 0 : -1;
    el.style.order = show ? at : '';
    el.dataset.name ||= el.title;
    el.title = `${t(el.dataset.name)} · ${t('appui long pour déplacer')}`;
  }
}
/**
 * 21 déc. (MYd) : un appui long (350 ms) sur un outil épinglé le décroche ; glissé sur un autre, il prend sa place.
 * Lâché, l'ordre est gardé (pinnedTools). Le clic qui suit le lâcher n'ouvre pas l'outil.
 */
function bindPinDrag() {
  const box = $('#rail-pins');
  let quietUntil = 0;
  box.addEventListener('click', (c) => { if (Date.now() < quietUntil) { c.preventDefault(); c.stopPropagation(); } }, true);
  box.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('#rail-pins > *');
    if (!el || e.button) return;
    const x0 = e.clientX, y0 = e.clientY;
    let list = null, grab = null;
    // L'outil décroché suit le pointeur : sa place (sans décalage) moins l'endroit où on l'a saisi.
    const follow = (x, y) => {
      el.style.transform = '';
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${x - grab.x - r.left}px, ${y - grab.y - r.top}px) scale(1.1)`;
    };
    const timer = setTimeout(() => {
      list = [...(data.settings?.pinnedTools || [])];
      const r = el.getBoundingClientRect();
      grab = { x: x0 - r.left, y: y0 - r.top };
      box.setPointerCapture(e.pointerId);
      el.classList.add('pin-drag'); box.classList.add('sorting');
      follow(x0, y0);
    }, 300);
    const move = (ev) => {
      if (!list) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) end(); return; }
      // L'outil décroché ne répond plus au pointeur (pin-drag) : on lit la place qu'il survole.
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('#rail-pins > *');
      const from = list.indexOf(pinKey(el)), to = list.indexOf(pinKey(over));
      if (over && over !== el && from >= 0 && to >= 0) { list.splice(to, 0, ...list.splice(from, 1)); renderPins(list); }
      follow(ev.clientX, ev.clientY);
    };
    const end = async () => {
      clearTimeout(timer);
      box.removeEventListener('pointermove', move); box.removeEventListener('pointerup', end); box.removeEventListener('pointercancel', end);
      if (!list) return;
      el.style.transform = '';
      el.classList.remove('pin-drag'); box.classList.remove('sorting');
      quietUntil = Date.now() + 400;
      const res = await send({ type: 'ronote:settings', patch: { pinnedTools: list } }).catch(() => null);
      if (res?.settings) data.settings = res.settings;
      renderPins();
    };
    box.addEventListener('pointermove', move); box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  });
}
async function togglePin(key) {
  const now = data.settings?.pinnedTools || [];
  const list = now.includes(key) ? now.filter(k => k !== key) : [...now, key].slice(0, PIN_MAX);
  const res = await send({ type: 'ronote:settings', patch: { pinnedTools: list } }).catch(() => null);
  if (res?.settings) data.settings = res.settings;
  renderPins();
  if (tab === 'premium') premiumHub();
}

/** Les onglets qu'on voit : `hidden` ou masqué par la mise en page (Journal hors du rail). */
const onBar = (el) => !!el.offsetParent && !el.closest('.rail-prem.folded .rail-fold');
const shownTabs = () => [...document.querySelectorAll('.tab')].filter(onBar);
/** Allume l'onglet ouvert ; un onglet sans place sur la barre allume son parent (Journal a la sienne sur le rail). */
function markActive() {
  const el = document.querySelector(`.tab[data-tab="${tab}"]`);
  if (!el) return;
  document.querySelectorAll('.tab').forEach(x => {
    x.classList.remove('active');
    x.setAttribute('aria-selected', 'false');
  });
  const shown = el.dataset.under && !onBar(el) ? document.querySelector(`.tab[data-tab="${el.dataset.under}"]`) || el : el;
  shown.classList.add('active');
  shown.setAttribute('aria-selected', 'true');
}

function selectTab(name) {
  document.querySelector(`.tab[data-tab="${name}"]`)?.click();
}

/**
 * Ce qui change l'accueil. Pas l'heure : les durées avancent seules (voir la
 * fin du fichier). Le jour, si : la date est écrite en tête.
 */
function homeSignature() {
  return JSON.stringify(['home', new Date().toDateString(), data.history?.length || 0, data.history?.[0]?.at || 0,
    data.state?.inboundCount, Object.keys(data.state?.tracked || {}), cards.inbound.size, sentWindow(data.state).length,
    (data.state?.snapshot?.inbound || []).map(x => x.tradeId),
    data.state?.portfolioLast?.v, data.state?.portfolioLast?.at, data.settings?.trackPortfolio,
    data.settings?.favUsers, data.settings?.laterUsers,
    data.portfolio?.length || 0, data.portfolio?.[data.portfolio.length - 1]?.at || 0,
    wallet.hidden, hideAmounts(), newsPending(), yearPending(), marksSig(), !!data.settings?.neuronalAsked, !!data.settings?.neuronalShare, joinRefused]);
}

/**
 * La série du portefeuille, prolongée jusqu'à maintenant.
 *
 * Elle vient de Rolimon's, qui ne rescanne un compte que quelques fois par
 * jour : sans ce dernier point, la courbe s'arrête là où le solde affiché, lui,
 * a déjà bougé : c'est ce qui donnait l'impression qu'elle ne suivait pas.
 */
function walletSeries() {
  const scanned = data.portfolio || [];
  const live = data.state?.portfolioLast;
  const v = live?.v || 0;
  const tail = scanned[scanned.length - 1];
  if (!v || !live.at || live.at <= (tail?.at || 0)) return scanned;
  return [...scanned, { at: live.at, v, r: live.r || 0, n: tail?.n || data.state?.collectibles || 0 }];
}

/** Variation de la value sur les dernières 24 h, d'après la série Rolimon's (un relevé par jour environ). */
function dayChange(series) {
  const pts = (series || []).filter(p => p.v > 0);
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const ref = [...pts].reverse().find(p => p.at <= last.at - 23 * 3600e3);
  if (!ref) return null;
  return { delta: last.v - ref.v, pct: ((last.v - ref.v) / ref.v) * 100 };
}

/** Trades envoyés, face à la limite de Roblox : les 100 reviennent d'un coup, 24 h après le premier (common/send-window.js). */
function quotaHtml(sent) {
  const n = sent.length, left = Math.max(0, SEND_LIMIT - n);
  const free = sent.length ? t('les 100 reviennent {when}', { when: untilHtml(sent[0] + 864e5) }) : '';
  const tone = left === 0 ? 'loss' : left <= 10 ? 'warn' : '';
  return `<div class="w-fact h-quota" data-tone="${tone}" title="${escapeHtml(t('Les contre-offres ne comptent pas dans la limite de Roblox.'))}">
    <span>${t('Trades envoyés · 24 h')}</span>
    <b>${n}<small> / ${SEND_LIMIT}</small></b>
    <div class="h-qbar"><i style="width:${Math.min(100, n / SEND_LIMIT * 100).toFixed(1)}%"></i></div>
    <small>${[left ? plural(left, '{n} restant', '{n} restants') : t('Limite atteinte'), free].filter(Boolean).join(' · ')}</small>
  </div>`;
}

function renderHome(entering) {
  const st = data.state || {};
  const hist = data.history || [];
  const now = new Date();
  // 13 déc. : tous les compteurs de l'accueil portent sur 24 h glissantes (avant : depuis minuit).
  const last = hist.filter(h => h.at >= Date.now() - 864e5);

  const received = last.filter(isReceived);
  const wins = received.filter(h => h.pct != null && toneOf(h.pct, 3) === 'win').length;
  const done = last.filter(isDone).sort((a, b) => b.at - a.at);
  const doneRated = done.filter(isRated);
  const net = netOf(doneRated);
  const muted = last.filter(isMuted).length;
  const revals = last.filter(h => h.kind === 'revalued');
  const sent = sentWindow(st);
  const revalEffect = revals.reduce((s, h) => s + (h.delta || 0), 0);

  // Aucun relevé encore (installation toute fraîche, compte changé) : le calcul part tout de suite, une fois,
  // au lieu d'attendre la fin du premier passage du service worker.
  if (!st.portfolioLast && !st.portfolioAt && !walletAutoTried && data.settings?.useRolimons && data.settings.trackPortfolio) {
    walletAutoTried = true;
    recomputePortfolio();
  }

  // Le portefeuille en tête, avec sa semaine ; sans lui, les trades en attente.
  const series = walletSeries();
  const value = st.portfolioLast?.v || series[series.length - 1]?.v || 0;
  const change = dayChange(series);
  const week = downsample(series.filter(p => p.at >= Date.now() - 7 * 864e5 && p.v > 0));
  const dateLabel = now.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  // Un chiffre figé ne doit pas passer pour celui du moment : suivi coupé, ou relevé vieux de plus de 3 h.
  const trackOff = data.settings?.trackPortfolio === false;
  const lastAt = st.portfolioLast?.at || 0;
  const staleNote = trackOff
    ? `<button class="h-warn" data-track-portfolio>${t('Suivi de la valeur coupé')}${lastAt ? ' · ' + t('relevé {ago}', { ago: agoHtml(lastAt) }) : ''} · <b>${t('Réactiver')}</b></button>`
    : lastAt && Date.now() - lastAt > 3 * 3600e3 ? `<div class="h-warn">${t('relevé {ago}', { ago: agoHtml(lastAt) })}</div>` : '';
  const hero = value
    ? `<section class="ls h-hero">
        <div class="ls-l h-date"><span>${escapeHtml(dateLabel)}</span><button class="h-link" data-go="stats">${t('Portefeuille')} ${ic('chevron')}</button></div>
        <div class="h-top"><div class="h-amount">${amount(value)}</div>
          ${change ? `<span class="w-pill ${toneOf(change.delta)}">${pillText(WALLET_SERIES.v, change.delta, change.pct)}</span>` : ''}</div>
        <div class="h-sub">${[t('Ton portefeuille'), change ? t('sur 24 h') : '',
          st.portfolioRank ? t('rang #{n}', { n: fmtFull(st.portfolioRank) }) : ''].filter(Boolean).join(' · ')}</div>
        ${staleNote}
        ${week.length >= 2 ? chartHtml({ id: 'h-plot', pts: week, keys: ['v'], defs: WALLET_SERIES, animate: entering }) : ''}
      </section>`
    : `<section class="ls h-hero">
        <div class="ls-l">${escapeHtml(dateLabel)}</div>
        <div class="ls-n">${st.inboundCount || 0}</div>
        <div class="h-sub">${plural(st.inboundCount || 0, '{n} trade en attente', '{n} trades en attente')}</div>
      </section>`;

  // Rejoindre le réseau : demandé une fois, à l'installation comme à la mise à
  // jour (`neuronalAsked` manque chez qui avait déjà RoNote). Jamais activé sans
  // ce clic : ce qui part est écrit sur la carte même.
  const s = data.settings || {};
  const join = !s.neuronalAsked && !s.neuronalShare
    ? `<section class="h-join">
        <div class="h-join-h"><img src="../assets/neuronal-logo.png" alt="" width="20" height="20">
          <b>${t('Rejoindre la carte Neuronal ?')}</b></div>
        <p>${t("Ton compte apparaîtra sur neuronal.live avec le cadre bleu RoNote, et tes trades terminés y seront envoyés : objets et Robux de chaque côté, avec l'identifiant de ton partenaire. Les inventaires des autres joueurs que RoNote lit pour préparer tes trades y partent aussi, sans dire que c'est toi. Ça aide le réseau à ne plus se tromper. Tu peux arrêter à tout moment dans les réglages.")}</p>
        ${joinRefused ? `<p class="h-join-err">${t("Sans l'accès à neuronal.live, RoNote ne peut rien y envoyer.")}</p>` : ''}
        <div class="h-join-a">
          <button class="h-join-yes" data-join="yes">${t('Contribuer')}</button>
          <button class="h-join-no" data-join="no">${t('Non merci')}</button>
          <a class="h-join-more" href="${NEURONAL.ronote}" target="_blank" rel="noopener">${t('En savoir plus')}</a>
        </div>
      </section>`
    : '';

  const season = inSeason() && st.userId;      // sans compte connecté, aucune année à raconter
  const bigYear = season && yearPending();
  const year = season && !bigYear ? yearCard(true) : '';

  const news = newsPending()
    ? `<button class="h-news" data-news>
        <span class="h-news-ic">${ic('sparkle')}</span>
        <span class="jr-m"><span class="jr-t">${t('RoNote {v} est installé', { v: escapeHtml(appVersion()) })}</span>
          <span class="jr-s">${t('Voir les nouveautés')}</span></span>
        <i class="h-go">${ic('chevron')}</i>
      </button>`
    : '';

  // Les trois compteurs : celui qu'on touche choisit le bloc affiché dessous (`homeSeg`).
  const sendLeft = Math.max(0, SEND_LIMIT - sent.length);
  const segs = [
    ['inbound', t('Reçus'), received.length, wins ? plural(wins, '{n} gagnant', '{n} gagnants') : ''],
    ['outbound', t('Envoyés'), sent.length, sendLeft ? plural(sendLeft, '{n} restant', '{n} restants') : t('Limite atteinte')],
    ['completed', t('Terminés'), done.length, doneRated.length ? `<em class="${toneOf(net)}">${t('bilan {v}', { v: amountSigned(net) })}</em>` : '']
  ];
  const segsHtml = `<section class="h-segs" role="group" aria-label="${escapeHtml(t('Dernières 24 h'))}">
    <div class="h-segs-l">${t('Dernières 24 h')}</div>
    ${segs.map(([k, label, n, sub]) => `<button class="h-seg${homeSeg === k ? ' on' : ''}" data-hseg="${k}" aria-pressed="${homeSeg === k}">
      <span>${label}</span><b>${n}</b><small>${sub}</small></button>`).join('')}
  </section>`;

  const tiles = `<section class="w-facts h-tiles">
    ${factHtml(t('Alertes filtrées'), muted)}
    ${factHtml(t('Réévaluations'), revals.length,
      revals.length ? `<em class="${toneOf(revalEffect)}">${t('effet {v}', { v: amountSigned(revalEffect) })}</em>` : '')}
  </section>`;
  const quota = `<section class="w-facts h-tiles">${quotaHtml(sent)}</section>`;

  // Ce qui attend une action : un clic y mène.
  const inbound = (st.snapshot?.inbound || []).map(x => ({ x, c: cards.inbound.get(x.tradeId) })).filter(e => e.c);
  const best = inbound.map(e => e.c).filter(c => c.analysis && !c.analysis.incomplete)
    .sort((a, b) => b.analysis.pctMain - a.analysis.pctMain)[0];
  const expiring = inbound
    .map(({ x, c }) => ({ c, exp: msOf(x.expiration || c.expiration) }))
    .filter(e => e.exp > Date.now() && e.exp - Date.now() < 864e5)
    .sort((a, b) => a.exp - b.exp)[0];
  const tracked = Object.keys(st.tracked || {}).length;
  const go = `<i class="h-go">${ic('chevron')}</i>`;
  const todoRows = [
    st.inboundCount ? `<button class="h-todo" data-go="inbound">
        <span class="jr-ic" data-tone="accent">${ic('inbox')}</span>
        <span class="jr-m"><span class="jr-t">${plural(st.inboundCount, '{n} trade en attente', '{n} trades en attente')}</span>
          ${best && best.analysis.pctMain > 0 ? `<span class="jr-s">${t('meilleure offre : {pct} de {who}', { pct: fmtPct(best.analysis.pctMain), who: partnerName(best) })}</span>` : ''}</span>
        ${go}
      </button>` : '',
    expiring ? `<button class="h-todo" data-zoomid="${expiring.c.tradeId}">
        <span class="jr-ic" data-tone="warn">${ic('clock')}</span>
        <span class="jr-m"><span class="jr-t">${t('Offre de {who}', { who: partnerName(expiring.c) })}</span>
          <span class="jr-s">${t('Expire {ago}', { ago: untilHtml(expiring.exp) })}</span></span>
        ${expiring.c.analysis && !expiring.c.analysis.incomplete
          ? `<span class="jr-pill ${toneOf(expiring.c.analysis.pctMain, 3)}">${fmtPct(expiring.c.analysis.pctMain)}</span>` : go}
      </button>` : '',
    tracked ? `<button class="h-todo" data-go="outbound">
        <span class="jr-ic" data-tone="warn">${ic('pin')}</span>
        <span class="jr-m"><span class="jr-t">${plural(tracked, '{n} trade suivi', '{n} trades suivis')}</span>
          <span class="jr-s">${t('en attente de réponse')}</span></span>
        ${go}
      </button>` : ''
  ];
  const todo = todoRows.slice(0, 2).filter(Boolean).join('');
  // 13 déc. : ce qui attend une réponse passe juste sous le portefeuille, la meilleure offre en vraie carte
  // (on l'accepte, la contre ou la refuse d'ici). Avant : une ligne « 3 trades en attente », en 5e position.
  const todoHtml = best
    ? `<section class="panel h-panel h-best">
        <div class="panel-h"><span>${t('À traiter')}</span>
          <button class="h-link" data-go="inbound">${plural(st.inboundCount || inbound.length, '{n} trade en attente', '{n} trades en attente')} ${ic('chevron')}</button></div>
        ${cardHtml(best)}
        ${todoRows[1]}
      </section>`
    : `<section class="panel h-panel">
    <div class="panel-h"><span>${t('À traiter')}</span></div>
    ${todo || `<div class="h-none">${ic('check-circle')} ${t("Rien à traiter pour l'instant.")}</div>`}
  </section>`;

  // Joueurs gardés de côté : un clic ouvre la fenêtre de trade (plus tard) ou le profil (favori).
  const userRow = (key, u) => {
    const url = key === 'laterUsers' ? `https://www.roblox.com/users/${u.id}/trade` : `https://www.roblox.com/users/${u.id}/profile`;
    const name = u.name || '#' + u.id;
    return `<div class="h-user">
      <button class="h-user-go" data-uopen="${escapeHtml(url)}" data-uid="${u.id}" data-ukey="${key}" title="${escapeHtml(name)}${u.at ? ' · ' + escapeHtml(timeAgo(u.at)) : ''}">
        <span class="h-user-av${PRESENCE_CLS[userPresence[u.id]] || ''}">${u.thumb ? `<img src="${escapeHtml(u.thumb)}" alt="" loading="lazy">` : ''}<i>${escapeHtml(name.slice(0, 1).toUpperCase())}</i></span>
        <span class="h-user-n">${escapeHtml(name)}</span></button>
      <button class="h-user-x" data-udel="${key}" data-uid="${u.id}" title="${escapeHtml(t('Retirer'))}" aria-label="${escapeHtml(t('Retirer'))}">${ic('x')}</button>
    </div>`;
  };
  const later = data.settings?.laterUsers || [];
  const favs = data.settings?.favUsers || [];
  const usersHtml = `<section class="panel h-panel">
      <div class="panel-h"><span>${t('Joueurs gardés')}</span></div>
      <div class="h-uadd">
        <input id="h-uq" type="text" spellcheck="false" autocomplete="off" placeholder="${escapeHtml(t('Pseudo ou ID Roblox'))}">
        <button data-uadd="favUsers" title="${escapeHtml(t('Favori'))}" aria-label="${escapeHtml(t('Favori'))}">${ic('star')}</button>
        <button data-uadd="laterUsers" title="${escapeHtml(t('Envoyer plus tard'))}" aria-label="${escapeHtml(t('Envoyer plus tard'))}">${ic('clock')}</button>
      </div>
      <div class="h-uerr" id="h-uerr" hidden></div>
      ${later.length ? `<div class="h-usub">${t('À envoyer plus tard')}</div><div class="h-ugrid">${later.map(u => userRow('laterUsers', u)).join('')}</div>` : ''}
      ${favs.length ? `<div class="h-usub">${t('Favoris')}</div><div class="h-ugrid">${favs.map(u => userRow('favUsers', u)).join('')}</div>` : ''}
      ${later.length || favs.length ? '' : `<div class="h-none">${t('Ajoute un joueur ici, ou depuis sa fiche (clic sur son nom dans un trade).')}</div>`}
    </section>`;

  const recent = [...hist].sort((a, b) => b.at - a.at).slice(0, 4);
  const recentHtml = recent.length
    ? `<section class="panel h-panel">
        <div class="panel-h"><span>${t('Derniers événements')}</span>
          <button class="h-link" data-go="history">${t('Tout le journal')} ${ic('chevron')}</button></div>
        <div class="h-events">${recent.map(journalRow).join('')}</div>
      </section>`
    : '';

  // Le bloc du compteur choisi : Reçus = ce qui attend une réponse, Envoyés = la limite de Roblox et les
  // trades suivis, Terminés = ceux des dernières 24 h.
  const segPanel = (title, goTab, body) => `<section class="panel h-panel">
      <div class="panel-h"><span>${title}</span>
        <button class="h-link" data-go="${goTab}">${t('Voir la liste')} ${ic('chevron')}</button></div>
      ${body}
    </section>`;
  const segHtml = homeSeg === 'outbound'
    ? quota + (todoRows[2] ? `<section class="panel h-panel">${todoRows[2]}</section>` : '')
    : homeSeg === 'completed'
      ? segPanel(t('Terminés'), 'completed', done.length
        ? `<div class="h-events">${done.slice(0, 4).map(journalRow).join('')}</div>`
        : `<div class="h-none">${t('Aucun trade terminé sur 24 h.')}</div>`)
      : todoHtml;

  const typed = document.getElementById('h-uq')?.value || '';   // un redessin ne vide pas la saisie
  listEl.innerHTML = (bigYear ? yearCard() : '') + hero + year + join + segsHtml + segHtml + recentHtml + usersHtml + tiles + news;
  if (!entering && !REDUCED_MOTION && best && homeBest !== undefined && best.tradeId !== homeBest) listEl.querySelector('.h-best .tc')?.classList.add('tc-new');
  homeBest = best?.tradeId ?? null;
  if (typed) document.getElementById('h-uq').value = typed;
  fillUserThumbs();
  fillUserPresence();
  if (entering) cascade(listEl.children, 8);
  if (value && week.length >= 2) mountChart({ id: 'h-plot', pts: week, keys: ['v'], defs: WALLET_SERIES });
}

/** En ligne ou pas, pour les joueurs gardés : lu une fois par ouverture du popup (le worker garde 1 min). */
const PRESENCE_CLS = { 1: ' on', 2: ' game', 3: ' on' };
let userPresence = {}, presenceAsked = false;
async function fillUserPresence() {
  if (presenceAsked) return;
  const ids = ['favUsers', 'laterUsers'].flatMap(k => (data.settings?.[k] || []).map(u => Number(u.id)));
  if (!ids.length) return;
  presenceAsked = true;
  userPresence = (await send({ type: 'ronote:presence', userIds: ids })) || {};
  if (Object.values(userPresence).some(Boolean)) { lastListSig = ''; renderList(); }
}

/** Avatars manquants des joueurs gardés (ajoutés sans image) : demandés une fois par ouverture du popup. */
let userThumbsAsked = false;
async function fillUserThumbs() {
  if (userThumbsAsked) return;
  const lists = ['favUsers', 'laterUsers'];
  // Les liens d'avatar du CDN Roblox expirent (~30 j) : renouvelés au-delà de 7 jours.
  const old = (u) => !u.thumb || Date.now() - (u.thumbAt || 0) > 7 * 864e5;
  const missing = [...new Set(lists.flatMap(k => (data.settings?.[k] || []).filter(old).map(u => Number(u.id))))].slice(0, 12);
  if (!missing.length) return;
  userThumbsAsked = true;
  const got = {};
  await Promise.all(missing.map(async (id) => { got[id] = (await send({ type: 'ronote:headshot', userId: id }))?.url || ''; }));
  const patch = {};
  for (const k of lists) patch[k] = (data.settings?.[k] || []).map(u => (old(u) && got[u.id] ? { ...u, thumb: got[u.id], thumbAt: Date.now() } : u));
  const res = await send({ type: 'ronote:settings', patch });
  if (res?.settings) { data.settings = res.settings; lastListSig = ''; renderList(); }
}

/* =============================== journal ================================ */

const JOURNAL_FILTERS = [
  ['all', 'Tous', () => true],
  ['inbound', 'Reçus', isReceived],
  ['done', 'Terminés', isDone],
  ['outbound', 'Envoyés', (h) => ['outbound_declined', 'outbound_countered', 'outbound_expired', 'trade_error', 'declined_by_me'].includes(h.kind)],
  ['revalued', 'Réévaluations', (h) => h.kind === 'revalued'],
  ['muted', 'Filtrés', isMuted]
];

/** « Aujourd'hui », « Hier », puis la date en toutes lettres. */
function dayLabel(at) {
  const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(new Date()) - startOf(new Date(at))) / 864e5);
  if (days === 0) return t("Aujourd'hui");
  if (days === 1) return t('Hier');
  return fmtAt(jrFormats().day, at);
}

// toLocale*String recrée un formateur à chaque ligne du journal : deux gardés, refaits si la langue change.
let jrFmt = null;
function jrFormats() {
  if (jrFmt?.loc !== locale()) {
    jrFmt = { loc: locale(),
      day: new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long' }),
      time: new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }) };
  }
  return jrFmt;
}
// Une date illisible donnait « Invalid Date » ; format() jetterait : on rend vide.
const fmtAt = (f, at) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? '' : f.format(d); };
const clock = (at) => fmtAt(jrFormats().time, at);

function journalRow(h) {
  const info = KIND_INFO[h.kind] || { label: '', tone: 'even' };
  let icon = KIND_ICON[h.kind] || 'dot';
  let title, sub = '', pill = '';

  if (h.kind === 'revalued') {
    // Une réévaluation n'est pas un trade : ni partenaire ni numéro, mais un
    // objet, ses deux cotes et l'impact sur le compte.
    icon = h.pct >= 0 ? 'trend-up' : 'trend-down';
    title = `${escapeHtml(h.name)}${h.count > 1 ? ` <span class="jr-x">×${h.count}</span>` : ''}`;
    sub = t('cote {a} → {b} · impact {c}', { a: fmtNum(h.from), b: fmtNum(h.to), c: fmtSigned(h.delta) });
  } else {
    title = `${escapeHtml(h.partner)} <span class="jr-x">#${h.tradeId}</span>`;
    if (BY_ME.has(h.kind)) sub = escapeHtml(t(h.skipped || ''));
    else if (h.skipped) sub = escapeHtml(t('filtré : {why}', { why: t(h.skipped) }));
    else if (h.counterTo) sub = ic('reply') + ' ' + t('réponse au trade #{id}', { id: h.counterTo });
    else if (h.unknown) sub = `<span class="face">${ic('help')} ${t('{n} objet(s) sans cote', { n: h.unknown })}</span>`;
    else if (h.get != null && h.give != null) sub = t('{a} reçu vs {b} donné', { a: fmtNum(h.get), b: fmtNum(h.give) });
  }
  if (h.pct != null) pill = `<span class="jr-pill ${toneOf(h.pct, 3)}">${fmtPct(h.pct)}</span>`;

  // Un trade du journal s'ouvre en entier dans le popup (voir openAnyTrade).
  const trade = h.kind !== 'revalued' && Number(h.tradeId) ? Number(h.tradeId) : 0;
  const tag = trade ? 'button' : 'div';
  const muted = !h.notified && h.kind !== 'revalued' ? ' muted' : '';
  return `<${tag} class="jr${muted}"${trade ? ` data-jtrade="${trade}" data-jkind="${escapeHtml(h.kind)}" title="${escapeHtml(t('Voir le trade'))}"` : ''}>
    <span class="jr-ic" data-tone="${info.tone}">${ic(icon)}</span>
    <span class="jr-m">
      <span class="jr-k">${info.label ? t(info.label) : ''}</span>
      <span class="jr-t">${title}</span>
      ${sub ? `<span class="jr-s">${sub}</span>` : ''}
    </span>
    <span class="jr-r">${pill}<span class="jr-time">${clock(h.at)}</span></span>
  </${tag}>`;
}

/** Les dernières 24 heures, résumées. */
function journalSummaryHtml(hist) {
  const since = Date.now() - 864e5;
  const recent = hist.filter(h => h.at >= since);
  const alerts = recent.filter(h => h.notified).length;
  const muted = recent.filter(isMuted).length;
  const revals = recent.filter(h => h.kind === 'revalued').length;
  const done = recent.filter(h => isDone(h) && isRated(h));
  const net = netOf(done);
  const stats = [
    muted ? `<span>${plural(muted, '{n} filtrée', '{n} filtrées')}</span>` : '',
    revals ? `<span class="face">${plural(revals, '{n} réévaluation', '{n} réévaluations')}</span>` : ''
  ].filter(Boolean).join('');
  return `<section class="ls">
    <div class="ls-main">
      <div class="ls-l">${t('Alertes · 24 h')}</div>
      <div class="ls-n">${alerts}</div>
      <div class="ls-stats">${stats}</div>
    </div>
    ${done.length ? `<div class="ls-aside"><span>${t('Bilan')}</span><b class="${toneOf(net)}">${fmtSigned(net)}</b>
      <small>${plural(done.length, '{n} trade terminé', '{n} trades terminés')}</small></div>` : ''}
  </section>
  <button class="rc-open" id="rc-open">${ic('calendar')}<span>${t('Bilan du mois')}</span><small>${t('Une carte à partager')}</small>${ic('chevron')}</button>
  <button class="rc-open" data-year>${ic('play')}<span>${t('Mon année')}</span><small>${t('Robux, items, partenaires, style')}</small>${ic('chevron')}</button>`;
}

function renderJournal(entering) {
  const hist = data.history || [];
  if (!hist.length) {
    listEl.innerHTML = emptyHtml('history');
    if (entering) cascade(listEl.children);
    return;
  }
  const current = JOURNAL_FILTERS.find(f => f[0] === listFilter.history) || JOURNAL_FILTERS[0];
  const chips = JOURNAL_FILTERS.map(([key, label, test]) => {
    const n = hist.filter(test).length;
    if (!n && key !== 'all' && key !== listFilter.history) return '';
    return `<button class="${key === listFilter.history ? 'on' : ''}" data-lfilter="${key}">${t(label)} <small>${n}</small></button>`;
  }).join('');

  // Du plus récent au plus ancien, quoi qu'il arrive : les jours se regroupent
  // sur cet ordre.
  let body = '', day = '';
  for (const h of hist.filter(current[2]).sort((a, b) => b.at - a.at)) {
    const label = dayLabel(h.at);
    if (label !== day) {
      body += `${day ? '</section>' : ''}<section class="jr-day"><div class="jr-dh">${escapeHtml(label)}</div>`;
      day = label;
    }
    body += journalRow(h);
  }
  if (day) body += '</section>';

  listEl.innerHTML = journalSummaryHtml(hist)
    + `<div class="lchips">${chips}</div>`
    + (body || `<div class="ls-none">${t('Aucun événement dans cette catégorie.')}</div>`);
  if (entering) cascade(listEl.children, 8);
}

/* ========================= objectif du Portefeuille ===================== */

let walletGoal = null;
let goalRefreshed = false;

/** Un objectif « objet » suit la cote de l'objet : relue une fois par ouverture du popup. */
async function refreshGoalItem() {
  if (goalRefreshed || walletGoal?.kind !== 'item' || !walletGoal.item) return;
  goalRefreshed = true;
  const { assetId, bundleId } = walletGoal.item;
  const r = await send({ type: 'ronote:catalog-search', ids: [{ assetId, bundleId }] }).catch(() => null);
  const fresh = r?.items?.[0];
  if (!fresh?.value || (fresh.value === walletGoal.item.value && fresh.thumb === walletGoal.item.thumb)) return;
  await B.storage.local.set({ walletGoal: { ...walletGoal, target: fresh.value,
    item: { ...walletGoal.item, value: fresh.value, thumb: fresh.thumb || walletGoal.item.thumb } } }).catch(() => {});
}

/** La fenêtre de l'objectif, dans la surcouche du zoom. */
function openGoal() {
  const wrap = openOverlay('<div class="zoom-card w-sheet" role="dialog" aria-modal="true"></div>', closeZoom, { focus: false });
  const card = wrap.firstElementChild;
  mountGoalEditor(card, {
    goal: walletGoal,
    now: walletView().nowOf.v,
    hidden: hideAmounts(),
    search: (query) => send({ type: 'ronote:catalog-search', query }).then(r => r?.items || []).catch(() => []),
    onSave: async (goal) => { await B.storage.local.set({ walletGoal: goal }).catch(() => {}); closeZoom(); },
    onClose: closeZoom
  });
  fillIcons(card);
  captureFocus(wrap, '.z-close');
}

/* ================== cartes à partager : inventaire, mois ================ */

/**
 * Le début d'une période, compté comme le graphique de Rolimon's (Highcharts) :
 * à rebours depuis SON dernier point, en mois du calendrier (UTC). « 1m » du
 * 24 septembre part donc du 24 août, pas de « 30 jours avant maintenant » :  * sinon la variation ne tombait pas sur celle du site.
 */
const rolimonsRangeStart = (key) => rangeStart(data.portfolio, key);

/**
 * Ce que montre le graphique du Portefeuille : période choisie (1s … Tout),
 * courbe principale (Value, RAP ou collectibles), valeur actuelle et
 * variation sur la période. Le graphique et la carte Flex lisent tous deux
 * ceci : ils ne peuvent pas afficher deux chiffres différents.
 */
function walletView(all = walletSeries()) {
  const st = data.state || {};
  const last = st.portfolioLast;
  const range = RANGES.find(r => r.key === wallet.range) || RANGES[1];
  const since = rolimonsRangeStart(range.key);
  const inRange = all.filter(p => p.at >= since);
  const keys = wallet.series;
  const primary = keys[0];
  const pdef = WALLET_SERIES[primary];
  // Le relevé du moment prime sur le dernier point historique.
  const cur = last || all[all.length - 1] || { v: 0, r: 0 };
  const nowOf = { v: cur.v || 0, r: cur.r || 0, n: all.length ? all[all.length - 1].n || 0 : (st.collectibles || 0) };
  const head = inRange[0] || all[0] || {};
  const now = nowOf[primary];
  const start = Number.isFinite(head[primary]) ? head[primary] : now;
  const delta = now - start;
  const pct = start ? (delta / start) * 100 : 0;
  return { range, inRange, keys, primary, pdef, cur, nowOf, now, start, delta, pct };
}

/**
 * Le Studio Flex (src/flex/), dans un onglet. La carte du portefeuille, il la calcule lui-même
 * (flex/wallet.js) et suit la période choisie ici ; le bilan du mois lit le journal complet.
 */
function openSharing(mode = 'wallet') {
  const job = mode === 'wallet' ? { kind: 'wallet', wallet: { anon: hideAmounts() } } : { kind: 'month', month: { historyLimit: data.settings?.historyLimit } };
  return send({ type: 'ronote:flex-open', job }).catch(() => {});
}

/* ============================= portefeuille ============================= */


/** Les courbes d'un objet, toutes en Robux. */
const ITEM_SERIES = {
  v: { label: 'Value', color: '#4d9fff', money: true },
  r: { label: 'RAP', color: '#2fd070', money: true },
  p: { label: 'Meilleur prix', color: '#ffb02e', money: true }
};

const SORTS = [
  { key: 'value', label: 'Plus grosse value' },
  { key: 'rap', label: 'Plus gros RAP' },
  { key: 'change', label: 'Réévaluation 7 j' },
  { key: 'count', label: 'Quantité' },
  { key: 'name', label: 'Nom (A → Z)' }
];

const FILTERS = [
  { key: 'all', label: 'Tous', test: () => true },
  { key: 'rare', label: 'Rares', test: (i) => i.rare },
  { key: 'proj', label: 'Projetés', test: (i) => i.projected },
  { key: 'moved', label: 'Réévalués', test: (i) => !!i.change }
];

const TREND_ICON = ['trend-down', 'zigzag', 'trend-flat', 'trend-up', 'wave'];
const SLICE_COLORS = ['#4d9fff', '#2fd070', '#c792ea', '#ffb02e', '#ff7a85', '#3a4458'];

/**
 * Préférences d'affichage du portefeuille. Elles ne regardent que ce popup :
 * localStorage suffit. Stockage bloqué ou vidé, on repart des valeurs par
 * défaut sans rien casser. La recherche, elle, ne survit pas à la fermeture.
 */
const WALLET_PREFS = ['range', 'series', 'hidden', 'view', 'sort', 'filter', 'dual'];
const wallet = { range: '1m', series: ['v', 'r'], hidden: false, view: 'list', sort: 'value', filter: 'all', query: '', dual: true };
try {
  const saved = JSON.parse(localStorage.getItem(WALLET_KEY) || '{}');
  for (const k of WALLET_PREFS) if (k in saved) wallet[k] = saved[k];
  // Préférence d'avant les courbes superposables : une seule, value ou RAP.
  if (!('series' in saved) && saved.metric === 'r') wallet.series = ['r'];
  // 12 déc. : value ET RAP d'office. L'ancien défaut (value seule) y passe une fois ; `dual` garde ensuite le choix fait.
  if (!saved.dual && String(saved.series) === 'v') wallet.series = ['v', 'r'];
  wallet.dual = true;
} catch { /* valeurs par défaut */ }
wallet.series = orderedSeries(wallet.series, WALLET_SERIES);

/** Le mode anonyme s'applique à tout le popup : classe du document, bouton de l'entête, pseudo. */
function applyAnon() {
  document.body.classList.toggle('anon', wallet.hidden);
  // Les pages de Roblox suivent (content/anon.js) : pseudo et Robux de la barre du haut masqués.
  B.storage.local.set({ anon: !!wallet.hidden }).catch(() => {});
  const b = document.getElementById('btn-anon');
  if (b) {
    b.innerHTML = ic(wallet.hidden ? 'eye-off' : 'eye');
    b.title = wallet.hidden ? t('Quitter le mode anonyme (H)') : (!data.settings?.anonShowValues ? t('Mode anonyme : masquer montants et pseudo (H)') : t('Mode anonyme : masquer le pseudo (H)'));
    b.setAttribute('aria-pressed', String(wallet.hidden));
  }
}
function toggleAnon() {
  wallet.hidden = !wallet.hidden;
  saveWallet();
  applyAnon();
  if (data.state) renderHeader();
  lastListSig = ''; walletSig = '';
  // Mes items et Trade ads ne se redessinent qu'en arrivant sur l'onglet : on les y fait « rentrer ».
  if (!zoomed && !document.getElementById('zoom')) {
    if (tab === 'myitems' || tab === 'tradeads') delete listEl.dataset.tab;
    renderList();
  }
}

function saveWallet() {
  try {
    localStorage.setItem(WALLET_KEY, JSON.stringify(Object.fromEntries(WALLET_PREFS.map(k => [k, wallet[k]]))));
  } catch { /* la préférence dure le temps du popup */ }
}

/**
 * Mode anonyme : un montant masqué devient un faux nombre FIXE, flouté. Il a
 * l'allure d'un chiffre (la mise en page ne bouge pas), mais rien du vrai
 * n'est dans la page : pas même son nombre de chiffres, qui trahirait
 * l'ordre de grandeur. Les pourcentages, eux, restent lisibles.
 */
/** Montants masqués : mode anonyme, sauf si les réglages gardent la value visible (seul le pseudo part). */
const hideAmounts = () => wallet.hidden && !data.settings?.anonShowValues;
const masked = (s) => `<span class="amt" aria-label="${t('montant masqué')}">${s}</span>`;
const amount = (n) => (hideAmounts() ? masked(fmtFull(8888888)) : fmtFull(n));
const amountShort = (n) => (hideAmounts() ? masked(fmtNum(8880000)) : fmtNum(n));
const amountSigned = (n, full = false) => (hideAmounts() ? masked(fmtSigned(88888, full)) : fmtSigned(n, full));
const rankText = (r) => (!r ? '' : hideAmounts() ? masked('#' + fmtFull(8888)) : '#' + fmtFull(r));
const sharePct = (p) => (p >= 10 ? String(Math.round(p)) : p.toFixed(1)) + '%';

setMoneyFormat(amount, amountShort);

const seriesSigned = (def, n) => (def.money ? amountSigned(n, true) : fmtSigned(n, true));
const pillText = (def, delta, pct) =>
  `${delta > 0 ? ic('caret-up') : delta < 0 ? ic('caret-down') : '•'} ${hideAmounts() && def.money ? '' : seriesSigned(def, delta) + ' · '}${fmtPct(pct)}`;

/* ------------------------------- le mouvement ---------------------------- */

/**
 * Ce qui s'anime au prochain rendu. Le rafraîchissement de fond redessine
 * l'onglet toutes les 30 s : rejouer les animations à chaque fois serait
 * insupportable. On n'anime donc qu'à l'entrée dans l'onglet ('all'), à un
 * changement de courbe ou de période ('chart'), ou de tri et de vue ('items').
 */
let walletAnimate = 'all';
let heroFrame = 0;

/** Le solde défile jusqu'à sa valeur, comme un compteur. */
function countUp(el, from, to, format, ms = 800) {
  cancelAnimationFrame(heroFrame);
  if (!el) return;
  if (REDUCED_MOTION || hideAmounts() || from === to || !Number.isFinite(from)) { el.innerHTML = format(to); return; }
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / ms);
    el.textContent = format(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) heroFrame = requestAnimationFrame(step);
  };
  heroFrame = requestAnimationFrame(step);
}

/** Entrée en cascade : chaque bloc arrive un peu après le précédent. */
function cascade(elements, max = 20) {
  [...elements].slice(0, max).forEach((el, n) => {
    el.style.setProperty('--i', n);
    el.classList.add('w-in');
  });
}

/* ------------------------------ la répartition --------------------------- */

function allocationHtml(items) {
  const rated = items.filter(i => i.total > 0).sort((a, b) => b.total - a.total);
  const sum = rated.reduce((s, i) => s + i.total, 0);
  if (!sum) return '';
  const top = rated.slice(0, 5);
  const rest = sum - top.reduce((s, i) => s + i.total, 0);
  const slices = top.map((i, n) => ({ name: i.name, total: i.total, color: SLICE_COLORS[n] }));
  if (rest > 0) slices.push({ name: t('Autres ({n})', { n: rated.length - top.length }), total: rest, color: SLICE_COLORS[5] });

  return `<section class="panel">
    <div class="panel-h"><span>${t('Répartition')}</span><span>${t('top 5 · par value')}</span></div>
    <div class="w-alloc">${slices.map(s =>
      `<i style="flex:${s.total};background:${s.color}" title="${escapeHtml(s.name)}"></i>`).join('')}</div>
    <div class="w-legend">${slices.map(s =>
      `<div><i style="background:${s.color}"></i><span>${escapeHtml(s.name)}</span><b>${sharePct((s.total / sum) * 100)}</b></div>`).join('')}</div>
  </section>`;
}

/* ------------------------------ les objets ------------------------------- */

function thumbHtml(i) {
  return i.thumb
    ? `<img class="w-img" src="${escapeHtml(i.thumb)}" alt="" loading="lazy" decoding="async">`
    : `<div class="w-img ph">${ic('box')}</div>`;
}

function itemBadges(i) {
  return [
    showsRare(i) ? MARKS.inline.rare() : '',
    i.projected ? `<span class="w-tag proj" title="${t('PROJECTED : RAP gonflé artificiellement')}">${PROJ_ICON}</span>` : ''
  ].join('');
}

function itemSub(i) {
  return [
    i.acronym ? escapeHtml(i.acronym) : '',
    // Sans cote Rolimon's, le montant de la ligne est un RAP : le dire.
    i.noValue ? `<span class="novalue">${t("RAP · pas de value")}</span>` : '',
    i.demand >= 0 && DEMAND_LABEL[i.demand] ? t('demande {v}', { v: t(DEMAND_LABEL[i.demand]).toLowerCase() }) : '',
    i.trend >= 0 && TREND_LABEL[i.trend] ? `${ic(TREND_ICON[i.trend])} ${t(TREND_LABEL[i.trend]).toLowerCase()}` : ''
  ].filter(Boolean).join(' · ');
}

function itemRowHtml(i, sum) {
  const ch = i.change;
  const aside = ch
    ? `<span class="${toneOf(ch.pct)}">${ic(ch.pct >= 0 ? 'trend-up' : 'trend-down')} ${fmtPct(ch.pct)}</span>`
    : `<span>${sum ? sharePct((i.total / sum) * 100) : ''}</span>`;
  return `<button class="w-item" data-item="${escapeHtml(i.key)}">
    <span class="w-thumb">${thumbHtml(i)}${i.count > 1 ? `<em>×${i.count}</em>` : ''}</span>
    <span class="w-name"><span class="w-nl"><b>${escapeHtml(i.name)}</b>${itemBadges(i)}</span><small>${itemSub(i)}</small></span>
    <span class="w-val"><b>${amount(i.total)}</b>${aside}</span>
  </button>`;
}

function itemCardHtml(i) {
  const ch = i.change;
  return `<button class="w-card" data-item="${escapeHtml(i.key)}">
    <span class="w-cthumb">${thumbHtml(i)}${i.count > 1 ? `<em>×${i.count}</em>` : ''}<span class="w-cbadges">${itemBadges(i)}</span></span>
    <b>${escapeHtml(i.name)}</b>
    <span class="w-cval">${amountShort(i.total)}${ch ? ` <span class="${toneOf(ch.pct)}">${fmtPct(ch.pct)}</span>` : ''}</span>
  </button>`;
}

function visibleItems(items) {
  const filter = FILTERS.find(f => f.key === wallet.filter) || FILTERS[0];
  const q = wallet.query.trim().toLowerCase();
  const pct = (i) => (i.change ? i.change.pct : -1e9);
  const order = {
    value: (a, b) => b.total - a.total,
    rap: (a, b) => b.totalRap - a.totalRap,
    change: (a, b) => pct(b) - pct(a) || b.total - a.total,
    count: (a, b) => b.count - a.count || b.total - a.total,
    name: (a, b) => a.name.localeCompare(b.name)
  }[wallet.sort] || ((a, b) => b.total - a.total);
  return items
    .filter(i => filter.test(i) && (!q || i.name.toLowerCase().includes(q) || (i.acronym || '').toLowerCase().includes(q)))
    .sort(order);
}

/** Seule la liste est redessinée pendant la frappe : le champ garde son curseur. */
function renderItems({ animate = false } = {}) {
  const box = document.getElementById('w-items');
  const items = data.report?.items;
  if (!box || !Array.isArray(items)) return;
  const sum = items.reduce((s, i) => s + i.total, 0);
  const list = visibleItems(items);
  box.className = wallet.view === 'grid' ? 'w-grid' : 'w-list';
  const none = wallet.query.trim()
    ? t('Aucun objet ne correspond à « {q} ».', { q: escapeHtml(wallet.query.trim()) })
    : t('Aucun objet dans cette catégorie.');
  box.innerHTML = list.length
    ? list.map(i => (wallet.view === 'grid' ? itemCardHtml(i) : itemRowHtml(i, sum))).join('')
    : `<div class="w-none">${none}</div>`;
  if (animate && !REDUCED_MOTION) cascade(box.children, wallet.view === 'grid' ? 12 : 16);
}

function collectionHtml(rep, items, owned) {
  const head = `<div class="panel-h"><span>${t('Mes collectibles')}</span><span>${owned ? plural(owned, '{n} objet', '{n} objets') : ''}</span></div>`;
  if (!items) {
    return `<section class="panel">${head}<div class="w-none">${walletFetching
      ? t('Chargement de tes objets…')
      : escapeHtml(t('Liste des objets indisponible, {why}.', { why: t(rep?.reason || 'sources incomplètes') }))}</div></section>`;
  }
  const chips = FILTERS.map(f => {
    const n = items.filter(f.test).length;
    if (!n && f.key !== 'all' && f.key !== wallet.filter) return '';
    return `<button class="${f.key === wallet.filter ? 'on' : ''}" data-filter="${f.key}">${t(f.label)} <small>${n}</small></button>`;
  }).join('');

  return `<section class="panel">
    ${head}
    <div class="w-tools">
      <input id="w-search" type="search" placeholder="${escapeHtml(t('Rechercher un objet'))}" value="${escapeHtml(wallet.query)}" autocomplete="off" spellcheck="false">
      <select id="w-sort" title="${escapeHtml(t('Trier'))}">${SORTS.map(s =>
        `<option value="${s.key}"${s.key === wallet.sort ? ' selected' : ''}>${t(s.label)}</option>`).join('')}</select>
      <button class="w-view" data-view title="${wallet.view === 'grid' ? t('Vue liste') : t('Vue galerie')}">${ic(wallet.view === 'grid' ? 'list' : 'grid')}</button>
    </div>
    <div class="w-chips">${chips}</div>
    <div id="w-items"></div>
    ${rep?.unrated ? `<div class="note">${plural(rep.unrated, "+ {n} objet que Rolimon's ne cote pas publiquement", "+ {n} objets que Rolimon's ne cote pas publiquement")}</div>` : ''}
  </section>`;
}

/* ---------------------------- fiche d'un objet --------------------------- */

/** La fiche ouverte : son historique arrive après coup, depuis le service worker. */
const sheet = { key: null, roliId: 0, data: null, changes: [], error: '', series: ['v', 'r'], range: '1y' };

function renderSheetChart(animate = false) {
  const box = document.getElementById('w-sh-chart');
  if (!box) return;
  if (!sheet.roliId) {
    box.innerHTML = `<div class="w-none">${t("Rolimon's ne publie pas d'historique pour ce bundle.")}</div>`;
    return;
  }
  if (sheet.error) {
    box.innerHTML = `<div class="w-none">${escapeHtml(t('Historique indisponible : {why}.', { why: sheet.error }))}</div>`;
    return;
  }
  if (!sheet.data) {
    box.innerHTML = `<div class="w-skel"></div>`;
    return;
  }

  const drawn = renderRangedChart({
    box, points: sheet.data, series: ITEM_SERIES, state: sheet, attr: 's',
    id: 'w-sh-plot', defs: ITEM_SERIES, markers: sheet.changes || [], animate, redraw: renderSheetChart
  });
  if (!drawn) {
    box.innerHTML = `<div class="w-none">${escapeHtml(t('Historique indisponible : {why}.', { why: t('réponse vide') }))}</div>`;
  }
}

/**
 * Un objet d'un trade, mis à la forme d'un objet du portefeuille pour sa fiche.
 * Un visage passe par son ancien asset (celui de Rolimon's et de Neuronal).
 */
function sheetItemOf(x) {
  const kind = x.bundleId ? 'bundle' : 'asset';
  const id = x.bundleId || x.assetId;
  const mine = (data.report?.items || []).find(r => r.kind === kind && Number(r.id) === Number(id));
  if (mine) return mine;   // possédé : sa vraie fiche, avec exemplaires et réévaluation
  return {
    key: `t:${kind}:${id}`, kind, id, faceAssetId: x.legacyAssetId || 0,
    name: x.name, acronym: x.acronym || '', thumb: x.thumb || null,
    value: x.value || 0, rap: x.rap || 0, total: x.value || 0, count: 0,
    demand: x.demand ?? -1, trend: x.trend ?? -1, projected: !!x.projected, rare: !!x.rare,
    noValue: !!x.noValue, change: null, notMine: true
  };
}

/* ------------------------- marché d'un objet ------------------------- */

const pctOf = (n, ref) => (ref > 0 ? Math.round((n / ref - 1) * 100) : 0);
const pctHtml = (p) => `<em class="${p > 0 ? 'up' : p < 0 ? 'down' : ''}">${p > 0 ? '+' : ''}${p}%</em>`;

/**
 * La carte projected, sous le prix : le vrai prix estimé (Elite) et une jauge de 0 au RAP.
 * `res` : null pendant la lecture, sinon la réponse de `ronote:item-market`.
 */
function projHtml(i, res) {
  if (!i.projected) return '';
  const e = res?.estimate;
  let body;
  if (!res) body = `<div class="mk-wait">${escapeHtml(t('Estimation de son vrai prix…'))}</div>`;
  else if (res.locked) body = `<button class="mk-lock" data-elite type="button">${ic('lock')}<span>${escapeHtml(t('Son vrai prix estimé, avec RoNote Elite'))}</span></button>`;
  else if (e) {
    const rap = e.rap || i.rap;
    const why = e.basis === 'neuronal' ? t('Le même calcul que /projected check sur Discord')
      : e.basis === 'value' ? t("D'après la Value Rolimon's")
      : e.pumped ? t("Prix d'avant le pump et ventes récentes") : t('Ventes récentes, sans les pumpeurs');
    const max = Math.max(rap, e.high) || 1;
    const at = (n) => (Math.min(n, max) / max * 100).toFixed(1);
    body = `<div class="mk-k">${escapeHtml(t('À donner en RAP'))}</div>
      <div class="mk-range">${amount(e.fair)}</div>
      <div class="mk-lm"><span><em class="lo">●</em>${escapeHtml(t('Commence à'))} <b>${amount(e.low)}</b></span>
        <span><em class="hi">●</em>${escapeHtml(t('Jamais plus de'))} <b>${amount(e.high)}</b></span></div>
      ${rap > 0 ? `<div class="mk-gauge"><u style="width:${at(e.fair)}%"></u><i style="left:${at(e.low)}%;width:${Math.max(1.5, at(e.high) - at(e.low))}%"></i><s style="left:${at(e.fair)}%"></s><b></b></div>
      <div class="mk-gl"><span>${escapeHtml(t('vaut ≈ {p} % du RAP affiché', { p: Math.round(e.fair / rap * 100) }))}</span><span>RAP ${amount(rap)}</span></div>` : ''}
      <div class="mk-why">${escapeHtml(why)}</div>`;
  } else if (res.estimate === null) body = `<div class="mk-wait">${escapeHtml(t('Pas assez de ventes propres pour estimer son vrai prix.'))}</div>`;
  else body = `<div class="mk-wait">${escapeHtml(t('Estimation indisponible pour le moment.'))}</div>`;
  return `<div class="mk-proj">
    <div class="mk-h"><i class="proj-ic">${PROJ_ICON}</i><b>Projected</b><span>${escapeHtml(t('RAP gonflé'))}</span></div>
    ${body}</div>`;
}

/** La tuile Best price, ses 5 revendeurs les moins chers repliés dessous. */
function bestHtml(i, res) {
  const list = res?.resellers || [];
  const ref = i.projected && res?.estimate ? res.estimate.fair : i.noValue ? i.rap : i.value || i.rap;
  const best = !res ? '…' : res.error ? t('indisponible') : res.best ? amount(res.best) : t('personne ne le vend');
  const vs = res?.best && ref ? `<small>${pctHtml(pctOf(res.best, ref))} ${escapeHtml(i.projected && res?.estimate ? t('vs vrai prix') : i.noValue ? t('vs RAP') : t('vs value'))}</small>` : '';
  const rows = list.map(r => `<li><a href="#" data-user="${r.id}">@${escapeHtml(r.name || String(r.id))}</a>
      <small>${r.serial ? '#' + r.serial : ''}</small><span>${amount(r.price)}</span>${ref ? pctHtml(pctOf(r.price, ref)) : '<em></em>'}</li>`).join('');
  const head = `<span class="mk-lbl">${escapeHtml(t('Best price'))}</span><b>${best}</b>${vs}`;
  return list.length
    ? `<details class="w-fact mk-best"><summary>${head}<span class="mk-more">${escapeHtml(t('{n} revendeurs', { n: list.length }))}${ic('chevron')}</span></summary><ul>${rows}</ul></details>`
    : `<div class="w-fact mk-best"><div class="mk-sum">${head}</div></div>`;
}

/** Un clic sur un objet d'un trade : sa fiche, puis retour au zoom d'où il venait. */
function openTradeItem(x) {
  const i = sheetItemOf(x);
  const back = typeof zoomed === 'number' ? zoomed : null;
  openItemSheet(i.key, i.notMine ? i : null, back ? () => openZoom(back) : null);
}

function openItemSheet(key, given = null, onClosed = null) {
  const items = data.report?.items || [];
  const i = given || items.find(x => x.key === key);
  if (!i) return;
  const sum = given ? 0 : items.reduce((s, x) => s + x.total, 0);
  const roliId = i.kind === 'asset' ? i.id : i.faceAssetId;
  const links = [
    // tout bundle, visage compris : sa page /bundle/<id> chez Rolimon's (/item/<id de bundle> rend 404)
    i.kind === 'bundle' && i.id ? { label: "Rolimon's", url: `https://www.rolimons.com/bundle/${Number(i.id)}` }
      : roliId ? { label: "Rolimon's", url: `https://www.rolimons.com/item/${roliId}` } : null,
    { label: 'Roblox', url: i.kind === 'bundle' ? `https://www.roblox.com/bundles/${i.id}` : `https://www.roblox.com/catalog/${i.id}` }
  ].filter(Boolean);
  const ch = i.change;
  const unit = i.noValue ? i.rap : i.value || i.rap;   // le prix d'UNE pièce, pas le total de l'inventaire

  zoomed = 'item:' + key;   // le rafraîchissement de fond attend la fermeture
  Object.assign(sheet, { key, roliId, data: null, changes: [], error: '' });

  const wrap = openOverlay(`<div class="zoom-card w-sheet" role="dialog" aria-modal="true">
    <header class="z-head">
      <div class="w-sh-head">
        <span class="w-sh-thumb">${thumbHtml(i)}</span>
        <div class="w-sh-name"><b>${escapeHtml(i.name)}</b>
          <small>${i.acronym ? escapeHtml(i.acronym) : ''} ${itemBadges(i)}</small></div>
      </div>
      <button class="z-close" title="${t('Fermer')}">${ic('x')}</button>
    </header>
    <div class="z-body">
      <div class="w-sh-amount${i.noValue ? ' novalue' : ''}">${unit ? amount(unit) : 'N/A'}</div>
      <div class="w-sh-sub">${[i.noValue ? t("Pas de value Rolimon's : prix au RAP") : '',
        i.notMine ? t('Tu ne possèdes pas cet objet.') : i.count > 1 ? t('{n} exemplaires · {v} au total', { n: i.count, v: amount(i.total) }) : t('1 exemplaire'),
        sum ? t('{p} de tes objets cotés', { p: sharePct((i.total / sum) * 100) }) : ''].filter(Boolean).join(' · ')}</div>
      <div id="w-sh-proj">${projHtml(i, null)}</div>
      <div class="w-sh-chart" id="w-sh-chart"></div>
      <div class="w-facts">
        ${factHtml('Value', i.noValue ? 'N/A' : amount(i.value), i.noValue ? t("pas de value Rolimon's") : '')}
        ${factHtml('RAP', amount(i.rap))}
        ${factHtml(t('Demande'), i.demand >= 0 && DEMAND_LABEL[i.demand] ? t(DEMAND_LABEL[i.demand]) : 'N/A')}
        ${factHtml(t('Tendance'), i.trend >= 0 && TREND_LABEL[i.trend] ? `${ic(TREND_ICON[i.trend])} ${t(TREND_LABEL[i.trend])}` : 'N/A')}
        <div id="w-sh-best" class="mk-wide">${bestHtml(i, null)}</div>
      </div>
      ${ch ? `<div class="w-rev ${toneOf(ch.pct)}">${ic(ch.pct >= 0 ? 'trend-up' : 'trend-down')} ${t('Réévalué {ago} : {from} → {to} ({pct})', { ago: timeAgo(ch.at), from: amount(ch.from), to: amount(ch.to), pct: fmtPct(ch.pct) })}</div>` : ''}
      <div id="w-sh-nw">${roliId ? neuronalItemHtml(null) : ''}</div>
    </div>
    <footer class="z-foot">${links.map(l =>
      `<button class="z-open" data-url="${escapeHtml(l.url)}">${l.label} ${ic('external')}</button>`).join('')}</footer>
  </div>`, () => { closeZoom(); onClosed?.(); });
  renderSheetChart();
  wrap.querySelectorAll('button[data-url]').forEach(b => {
    b.addEventListener('click', () => B.tabs.create({ url: b.dataset.url }));
  });

  const still = () => zoomed === 'item:' + key;
  // Best price, revendeurs et vrai prix d'un projected (Elite) : une seule question au worker.
  const paintMkt = (res) => {
    if (!still()) return;
    res = res || { error: 'network' };
    const proj = wrap.querySelector('#w-sh-proj'), best = wrap.querySelector('#w-sh-best');
    if (proj) proj.innerHTML = projHtml(i, res);
    if (best) {
      const open = !!best.querySelector('details[open]');
      best.innerHTML = bestHtml(i, res);
      if (open) best.querySelector('details')?.setAttribute('open', '');
    }
    wrap.querySelectorAll('[data-user]').forEach(a => a.addEventListener('click', (e) => {
      e.preventDefault();
      B.tabs.create({ url: `https://www.roblox.com/users/${Number(a.dataset.user)}/profile` });
    }));
    wrap.querySelector('[data-elite]')?.addEventListener('click', () => B.runtime.openOptionsPage?.());
  };
  send({ type: 'ronote:item-market', kind: i.kind, id: i.id, assetId: i.kind === 'asset' ? i.id : i.faceAssetId || 0,
    projected: !!i.projected }).then(paintMkt, () => paintMkt(null));
  if (!roliId) return;
  if (nwOn()) {
    const paintNw = (res) => {
      if (!still()) return;
      const box = wrap.querySelector('#w-sh-nw');
      if (box) box.innerHTML = neuronalItemHtml(res || { error: 'empty' });
      if (res?.data?.known && !wrap.querySelector('[data-nw]')) {
        wrap.querySelector('.z-foot')?.insertAdjacentHTML('beforeend',
          `<button class="z-open" data-nw data-url="${NEURONAL.site}?item=${roliId}">Neuronal ${ic('external')}</button>`);
        wrap.querySelector('[data-nw]').addEventListener('click', (e) => B.tabs.create({ url: e.currentTarget.dataset.url }));
      }
    };
    send({ type: 'ronote:neuronal', kind: 'item', id: roliId }).then(paintNw, () => paintNw(null));
  }
  send({ type: 'ronote:item-history', itemId: roliId }).then((res) => {
    if (!still()) return;
    const h = res?.history;
    if (h?.t?.length) {
      sheet.data = h.t.map((at, n) => ({ at, v: h.v[n], r: h.r[n], p: h.p[n] }));
      sheet.changes = (h.changes || []).map(([at, from, to]) => ({ at, from, to }));
    } else {
      sheet.error = res?.error || t('réponse vide');
    }
    renderSheetChart(true);
  }, () => {
    if (!still()) return;
    sheet.error = t('réponse vide');
    renderSheetChart();
  });
}

/* -------------------------------- l'onglet ------------------------------- */

let walletFetching = false;
let walletAutoTried = false;
let walletSig = '';   // dernier rendu de l'onglet, pour sauter les redessins inutiles

async function recomputePortfolio(btn = null) {
  if (walletFetching) return;
  walletFetching = true;
  if (btn) btn.textContent = t('Calcul…');
  try {
    const res = await send({ type: 'ronote:portfolio' });
    if (res?.state) data.state = res.state;
    if (res?.portfolio) data.portfolio = res.portfolio;
    if (res?.report) data.report = res.report;
  } catch { /* le prochain passage du service worker s'en chargera */ }
  walletFetching = false;
  if (tab === 'stats' && !zoomed) keepScroll(renderStats);
  else if (tab === 'home') renderList();
}

function renderStats() {
  const st = data.state || {};
  const rep = data.report;
  const profil = st.userId ? `https://www.rolimons.com/player/${st.userId}` : null;
  const lien = profil ? `<a class="link" href="${profil}" target="_blank" rel="noreferrer">${t("Voir sur Rolimon's")} ${ic('external')}</a>` : '';

  const all = walletSeries();
  const last = st.portfolioLast;

  // Privé ET rien de calculé depuis l'inventaire Roblox (portfolio.js, `own`) : il n'y a vraiment rien à montrer.
  if (st.portfolioPrivate && !(last?.v > 0)) {
    listEl.innerHTML = `<div class="empty"><b>${t('Inventaire privé')}</b>
      ${t("Rolimon's ne publie ni value ni RAP pour un inventaire privé. Passe-le en public sur ton profil Roblox pour activer le suivi.")}<br>${lien}</div>`;
    return;
  }

  if (!all.length && !last) {
    // Installation toute fraîche : le calcul part tout de suite (une fois), sans attendre la prochaine vérification.
    // Déjà tenté sans résultat (`portfolioAt`) : le service worker réessaie à sa cadence, pas à chaque ouverture.
    if (!walletAutoTried && !st.portfolioAt) { walletAutoTried = true; recomputePortfolio(); }
    listEl.innerHTML = walletFetching
      ? `<div class="empty"><b>${t('Calcul de ton portefeuille…')}</b>${lien}</div>`
      : `<div class="empty"><b>${t("Chargement du profil Rolimon's")}</b>
      ${t('Les chiffres arrivent à la prochaine vérification.')}<br>${lien}</div>`;
    return;
  }

  // Relevé à 0 et aucun objet coté : le dire, plutôt qu'un solde à 0 entouré de « N/A ».
  if (!(last?.v > 0) && !all.some(p => p.v > 0) && !rep?.items?.length) {
    listEl.innerHTML = `<div class="empty"><b>${t("Aucun limited coté pour l'instant")}</b>
      ${t("Ton portefeuille s'affichera ici dès que tu possèdes un limited coté par Rolimon's.")}<br>${lien}<br>
      <button class="w-btn" id="btn-recompute">${walletFetching ? t('Calcul…') : t('Recalculer maintenant')}</button></div>`;
    listEl.querySelector('#btn-recompute').addEventListener('click', (e) => recomputePortfolio(e.currentTarget));
    return;
  }

  // Rapport écrit par une version sans liste d'objets : on la demande une
  // fois, plutôt que d'attendre le prochain calcul du service worker (10 min).
  const items = Array.isArray(rep?.items) ? rep.items : null;
  if (!items && !walletAutoTried) { walletAutoTried = true; recomputePortfolio(); }

  // Entrée dans l'onglet : tout s'anime. Redessin de fond : rien ne bouge.
  const mode = REDUCED_MOTION ? null : (listEl.querySelector('.w-hero') ? walletAnimate : 'all');
  walletAnimate = null;

  // Redessin de fond sans rien de neuf : l'onglet reste tel quel, avec ses
  // vignettes et sa courbe, au lieu d'être reconstruit toutes les 30 s.
  const sig = JSON.stringify([
    rep?.at, rep?.items?.length, all.length, all[all.length - 1]?.at, last?.v, last?.r, last?.at,
    st.portfolioRank, walletFetching, WALLET_PREFS.map(k => wallet[k]), walletGoal
  ]);
  if (listEl.querySelector('.w-hero') && sig === walletSig) return;
  walletSig = sig;

  const { range, inRange, keys, primary, pdef, cur, nowOf, now, start, delta, pct } = walletView(all);
  const pts = downsample(inRange);
  const tone = toneOf(delta);
  const whenText = t('sur {p}', { p: range.days ? t(range.label) : t("tout l'historique") });

  const moved = (items || []).filter(i => i.change);
  const movedImpact = moved.reduce((s, i) => s + (i.change.to - i.change.from) * i.count, 0);
  const owned = items ? items.reduce((s, i) => s + i.count, 0) + (rep.unrated || 0) : (st.collectibles || 0);
  const other = primary === 'r' ? 'v' : 'r';

  // Un redessin de fond ne doit pas voler le curseur de la recherche.
  const search = document.activeElement?.id === 'w-search' ? document.activeElement : null;
  const caret = search ? [search.selectionStart, search.selectionEnd] : null;

  listEl.innerHTML = `
    <section class="w-hero" data-tone="${tone}">
      <div class="w-top">
        ${seriesChips(WALLET_SERIES, keys, 'data-series')}
        <span class="w-tools">
          <button class="w-flex" data-share="wallet" title="${t('Partager une carte de ton portefeuille')}">${ic('sparkle')}${t('Flex')}</button>
          <button class="w-eye" data-eye title="${wallet.hidden ? t('Quitter le mode anonyme (H)') : (!data.settings?.anonShowValues ? t('Mode anonyme : masquer montants et pseudo (H)') : t('Mode anonyme : masquer le pseudo (H)'))}">${ic(wallet.hidden ? 'eye-off' : 'eye')}</button>
        </span>
      </div>
      <div class="w-label">${t(HERO_LABEL[primary])}</div>
      <div class="w-amount" id="w-amount">${seriesText(pdef, now)}</div>
      <div class="w-change">
        <span class="w-pill ${tone}" id="w-pill">${pillText(pdef, delta, pct)}</span>
        <span class="w-when" id="w-when">${whenText}</span>
      </div>
      ${chartHtml({ id: 'w-plot', pts, keys, defs: WALLET_SERIES, animate: mode === 'all' || mode === 'chart' })}
      ${legendHtml(pts, keys, WALLET_SERIES)}
      <div class="w-ranges">${RANGES.map(r =>
        `<button class="${r.key === range.key ? 'on' : ''}" data-range="${r.key}">${t(r.label)}</button>`).join('')}</div>
    </section>
    <section class="w-tiles">
      <div class="w-tile"><span>${WALLET_SERIES[other].label}</span><b>${amountShort(cur[other])}</b></div>
      <div class="w-tile"><span>${t('Rang')}</span><b>${rankText(st.portfolioRank) || '—'}</b></div>
      <div class="w-tile"><span>${t('Objets')}</span><b>${owned ? fmtFull(owned) : '—'}</b></div>
      <div class="w-tile" title="${escapeHtml(t('Effet des réévaluations Rolimon\'s des 7 derniers jours sur tes objets'))}"><span>${t('Réévalué · 7 j')}</span>
        <b class="${moved.length ? toneOf(movedImpact) : ''}">${moved.length ? amountSigned(movedImpact) : '—'}</b></div>
    </section>
    ${goalHtml(walletGoal, all, nowOf.v, hideAmounts())}
    ${items ? allocationHtml(items) : ''}
    ${collectionHtml(rep, items, owned)}
    <div class="w-foot">
      ${lien}
      <span>${rep?.at ? t('calculé {ago}', { ago: agoHtml(rep.at) }) : ''}${rep?.own || (rep?.estimated && !rep.private)
        ? ` · <span class="face" title="${escapeHtml(rep.own
          ? t("Rolimon's ne voit pas encore ton inventaire (compte pas encore scanné, ou inventaire privé) : value et RAP calculés depuis ton inventaire Roblox. Son chiffre officiel prend le relais dès qu'il existe.")
          : t("Le profil Rolimon's ne répond pas : value et RAP additionnés depuis le catalogue public, un peu sous-estimés. Le chiffre officiel revient tout seul."))}">${ic('help')} ${t('estimé')}</span>` : ''}</span>
      <button class="w-btn" id="btn-recompute">${walletFetching ? t('Calcul…') : t('Recalculer maintenant')}</button>
    </div>
    <div class="w-note">${t("Courbe telle que Rolimon's la publie (une mesure par jour), prolongée jusqu'au dernier relevé de RoNote. Le chiffre du haut, lui, est celui de maintenant.")}</div>`;

  renderItems({ animate: mode === 'all' || mode === 'items' });
  if (mode === 'all') cascade(listEl.children, 8);

  const amountEl = document.getElementById('w-amount');
  const pillEl = document.getElementById('w-pill');
  const whenEl = document.getElementById('w-when');
  mountChart({
    id: 'w-plot', pts, keys, defs: WALLET_SERIES,
    // Survol : le solde affiché devient celui du jour pointé.
    onScrub: (i) => {
      cancelAnimationFrame(heroFrame);
      if (i === null) {
        amountEl.innerHTML = seriesText(pdef, now);
        pillEl.innerHTML = pillText(pdef, delta, pct);
        pillEl.className = `w-pill ${tone}`;
        whenEl.textContent = whenText;
        return;
      }
      const base = pts[0][primary] || 0;
      const value = pts[i][primary] || 0;
      amountEl.innerHTML = seriesText(pdef, value);
      pillEl.innerHTML = pillText(pdef, value - base, base ? ((value - base) / base) * 100 : 0);
      pillEl.className = 'w-pill ' + toneOf(value - base);
      whenEl.textContent = fmtDate(pts[i].at);
    }
  });
  if (mode === 'all') countUp(amountEl, start, now, (x) => seriesText(pdef, x));

  if (caret) {
    const s = document.getElementById('w-search');
    s?.focus();
    s?.setSelectionRange(...caret);
  }

  const redraw = (anim) => { walletAnimate = anim; keepScroll(renderStats); };
  const pref = (k, v, anim) => { wallet[k] = v; saveWallet(); redraw(anim); };
  listEl.querySelectorAll('[data-series]').forEach(el => el.addEventListener('click', () =>
    pref('series', toggleSeries(wallet.series, el.dataset.series, WALLET_SERIES), 'chart')));
  listEl.querySelectorAll('[data-range]').forEach(el => el.addEventListener('click', () => pref('range', el.dataset.range, 'chart')));
  listEl.querySelectorAll('[data-filter]').forEach(el => el.addEventListener('click', () => pref('filter', el.dataset.filter, 'items')));
  listEl.querySelector('[data-eye]')?.addEventListener('click', toggleAnon);
  listEl.querySelector('[data-view]')?.addEventListener('click', () => pref('view', wallet.view === 'grid' ? 'list' : 'grid', 'items'));
  listEl.querySelector('#w-sort')?.addEventListener('change', (e) => { wallet.sort = e.target.value; saveWallet(); renderItems({ animate: true }); });
  // La frappe rapide ne refiltre et ne redessine qu'une fois la main levée.
  let searchTimer = null;
  listEl.querySelector('#w-search')?.addEventListener('input', (e) => {
    wallet.query = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderItems, 120);
  });
  listEl.querySelector('#w-items')?.addEventListener('click', (e) => {
    const row = e.target.closest('[data-item]');
    if (row) openItemSheet(row.dataset.item);
  });
  const recompute = listEl.querySelector('#btn-recompute');
  recompute?.addEventListener('click', () => recomputePortfolio(recompute));
  listEl.querySelectorAll('[data-share]').forEach(b => b.addEventListener('click', () => openSharing(b.dataset.share)));
  listEl.querySelectorAll('[data-goal]').forEach(b => b.addEventListener('click', async () => {
    if (b.dataset.goal === 'edit') { openGoal(); return; }
    if (confirm(t('Supprimer cet objectif ?'))) await B.storage.local.set({ walletGoal: null }).catch(() => {});
  }));
}

/* =============================== la liste =============================== */

/**
 * Le rafraîchissement de fond redessine la liste toutes les 30 s. Sans ça, le
 * défilement remonterait en haut au milieu d'une lecture.
 */
function keepScroll(draw) {
  const top = listEl.scrollTop;
  draw();
  if (top) listEl.scrollTop = top;
}

/**
 * Tout ce qui change le rendu de la liste affichée, en une chaîne. Entrée dans
 * un onglet : tout arrive en cascade. Redessin de fond sans rien de neuf : la
 * liste reste telle quelle.
 */
let lastListSig = '';
function listSignature(snap) {
  // Pas l'heure : les « il y a 3 min » avancent seuls, sans reconstruire la
  // liste (voir la fin du fichier). Le journal range ses lignes par jour.
  if (tab === 'history') {
    return JSON.stringify([tab, listFilter.history, new Date().toDateString(), data.history?.length || 0, data.history?.[0]?.at || 0]);
  }
  return JSON.stringify([
    tab, listFilter[tab], data.state?.inboundCount,
    Object.keys(data.state?.tracked || {}), Object.keys(data.state?.links || {}).length,
    snap.map(x => [x.tradeId, x.status, cards[tab].has(x.tradeId), failures[tab].get(x.tradeId) || '']),
    armedAct ? `${armedAct.id}:${armedAct.act}` : '', [...nixing.keys()].join(), marksSig(),
    [more[tab]?.loading, more[tab]?.error, hasMore(tab), hydrating.has(tab)]
  ]);
}

/**
 * Une ligne de liste : la carte si elle est prete, l'erreur si l'evaluation a
 * echoue, la silhouette a defaut. Un echec ne doit jamais escamoter un trade.
 */
function rowHtml(kind, item, { entering = false } = {}) {
  const outbound = kind === 'outbound';
  const c = cards[kind].get(item.tradeId);
  if (c) {
    const key = kind + ':' + item.tradeId;
    const enter = !entering && !shownCards.has(key) && !REDUCED_MOTION;
    shownCards.add(key);
    // La fiche vient du cache ; le statut et l'expiration, eux, viennent de la
    // liste, relue à chaque vérification.
    return cardHtml({ ...item, ...c, status: item.status || c.status, expiration: item.expiration || c.expiration },
      { outbound, enter });
  }
  const err = failures[kind].get(item.tradeId);
  if (err) return cardHtml({ ...item, analysis: null, url: tradeUrl(item.tradeId), error: err }, { outbound });
  return skeletonHtml(item.tradeId);
}

/**
 * 13 déc. (MYd : « il spawn comme ça ») : un trade qui arrive pendant que la liste est ouverte y glisse au lieu
 * d'y apparaître d'un coup. Les lignes déjà là descendent à leur place (FLIP : `transform` seul, aucune mise en
 * page recalculée par image), la nouvelle entre par le haut avec un halo bref (.tc-new, popup.css). Ne joue que
 * si c'est la même vue qu'au rendu d'avant (onglet et filtre) : une dizaine de mesures, une fois par arrivée.
 */
let rowsView = '';
const rowKey = (el) => el.dataset.tc || el.dataset.id;
function slideRows(view, entering, draw) {
  const rows = () => listEl.querySelectorAll('.tc[data-tc], .tc-skel[data-id]');
  const before = !REDUCED_MOTION && !entering && view === rowsView
    ? new Map([...rows()].map(el => [rowKey(el), el.getBoundingClientRect().top])) : null;
  rowsView = view;
  draw();
  if (!before) return;
  const bottom = listEl.getBoundingClientRect().bottom;
  let fresh = true;                                   // tant qu'on n'a pas croisé une ligne déjà connue
  for (const el of rows()) {
    const top = el.getBoundingClientRect().top;
    if (top > bottom) break;                          // sous le bas de la liste : personne ne le voit
    const was = before.get(rowKey(el));
    if (was === undefined) { if (fresh) el.classList.add('tc-new'); continue; }
    fresh = false;
    if (Math.abs(was - top) > 1) {
      el.animate([{ transform: `translateY(${was - top}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    }
  }
}

let homeSeg = 'inbound';   // le compteur choisi sur l'accueil (Reçus à chaque ouverture) : il décide du bloc dessous
let homeBest;   // la meilleure offre montrée sur l'accueil : une autre qui la remplace entre comme un trade qui arrive
let tabInTimer = 0;
function renderList() {
  if (pressing) { renderAfterPress = true; return; }      // un bouton enfoncé : voir releasePress
  const entering = listEl.dataset.tab !== tab;
  listEl.dataset.tab = tab;
  // En changeant d'onglet, le contenu entre en cascade (popup.css « .tab-in ») ; pas aux rafraîchissements.
  if (entering) {
    listEl.classList.remove('tab-in'); void listEl.offsetWidth; listEl.classList.add('tab-in');
    clearTimeout(tabInTimer); tabInTimer = setTimeout(() => listEl.classList.remove('tab-in'), 900);
  }
  if (tab === 'stats') { lastListSig = ''; keepScroll(renderStats); return; }
  // La pièce ne se redessine qu'en arrivant sur l'onglet : un rafraîchissement
  // de fond couperait un lancer en plein vol.
  if (tab === 'coin') { lastListSig = ''; if (entering) coinMod().then(({ renderCoin }) => { if (tab === 'coin') renderCoin(listEl); }); return; }
  if (tab === 'premium') { lastListSig = ''; if (entering) premiumHub(); return; }
  // Les profils se relisent en arrivant sur l'onglet seulement (gardés 2 min par le worker).
  if (tab === 'profiles') { lastListSig = ''; if (entering) renderProfiles(listEl, () => B.runtime.openOptionsPage()); return; }
  // Le Deal Sniper : relu en arrivant, puis chaque minute tant que l'onglet est affiché (deals.js).
  if (tab === 'deals') { lastListSig = ''; if (entering) renderDeals(listEl, () => B.runtime.openOptionsPage()); return; }
  // Mes items : le best price de mon inventaire (Insider/Elite), relu en arrivant sur l'onglet (myitems.js).
  if (tab === 'myitems') { lastListSig = ''; if (entering) renderMyItems(listEl, data.report, hideAmounts()); return; }
  // La watchlist : sans serveur, prix lus sur Roblox par le worker (watchlist.js).
  if (tab === 'watch') { lastListSig = ''; if (entering) renderWatchlist(listEl); return; }
  // Les Deals de Rolimon's, sans serveur : relus en direct tant que la vue est ouverte (roli-deals.js).
  if (tab === 'rdeals') { lastListSig = ''; if (entering) renderRoliDeals(listEl); return; }
  // Value changes : les révisions de Rolimon's ou de RoUtility relevées par le worker (vchanges.js).
  if (tab === 'vchanges') { lastListSig = ''; if (entering) renderValueChanges(listEl, () => B.runtime.openOptionsPage()); return; }
  // Tracker : les comptes suivis du membre Elite, les mêmes que sur Discord (tracked.js).
  if (tab === 'tracked') { lastListSig = ''; if (entering) renderTracked(listEl); return; }
  // L'auto-post de trade ads (tradeads.js) : relu en arrivant sur l'onglet seulement.
  if (tab === 'tradeads') { lastListSig = ''; if (entering) tradeAdsMod().then(({ renderTradeAds }) => { if (tab === 'tradeads') renderTradeAds(listEl, data.report, hideAmounts()); }); return; }
  if (tab === 'home') {
    const sig = homeSignature();
    if (!entering && sig === lastListSig) return;
    lastListSig = sig;
    keepScroll(() => renderHome(entering));
    return;
  }

  // Le rafraîchissement de fond repasse toutes les 10 à 30 s. Rien de neuf :
  // on garde la liste telle quelle au lieu de recréer cartes et vignettes.
  const snap = tab === 'history' ? [] : listOf(tab);
  const sig = listSignature(snap);
  if (!entering && sig === lastListSig) return;
  lastListSig = sig;

  if (tab === 'history') { keepScroll(() => renderJournal(entering)); return; }
  const view = `${tab}:${listFilter[tab]}`;
  if (!snap.length) {
    listEl.innerHTML = emptyHtml(tab);
    rowsView = view;                                  // le premier trade d'une liste vide arrive lui aussi en glissant
    if (entering) cascade(listEl.children);
    return;
  }

  // Un filtre sur la cote ne voit que les trades évalués : ceux déjà chargés
  // le sont donc tous, pas seulement ceux qui passent à l'écran.
  if (listFilter[tab] !== 'all' && listFilter[tab] !== 'tracked') queueHydrate(tab, snap.map(x => x.tradeId));

  const top = listEl.scrollTop;
  const rows = snap.filter(item => matchesFilter(tab, item)).map(item => rowHtml(tab, item, { entering }));

  slideRows(view, entering, () => {
    listEl.innerHTML = summaryHtml(tab, snap) + chipsHtml(tab, snap)
      + (rows.length ? rows.join('') : `<div class="ls-none">${t('Aucun trade dans cette catégorie.')}</div>`)
      + moreHtml(tab)
      + (tab === 'outbound' ? ghostHtml(ghostTracked()) : '');
    if (top) listEl.scrollTop = top;
  });
  if (entering) cascade(listEl.children, 8);
  watchList();
}

/**
 * Vignette introuvable malgré tous les replis : un emplacement neutre vaut mieux
 * qu'une image cassée : et il garde la forme de l'image qu'il remplace, sinon
 * la ligne saute.
 *
 * Un seul écouteur pour tout le popup, en phase de capture (l'erreur d'une
 * image ne remonte pas) : il couvre aussi les images arrivées après coup,
 * sans recâbler chaque rendu.
 */
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img?.tagName !== 'IMG' || !img.getAttribute('src')) return;
  const ph = document.createElement('div');
  ph.className = (img.className ? img.className + ' ' : '') + 'ph';
  ph.innerHTML = ic(img.dataset.icon ?? 'box');
  ph.title = img.title;
  img.replaceWith(ph);
}, true);

/**
 * Les trades suivis absents de la liste. Roblox ne rend que les 100 derniers
 * trades envoyes : un suivi plus ancien n'y figure plus. Le compteur les
 * comptait pourtant, et rien ne les montrait : « 19 trades suivis » sans un
 * seul trade suivi a l'ecran, et aucun moyen de les desepingler.
 */
function ghostTracked() {
  const inList = new Set(listOf('outbound').map(x => x.tradeId));
  return Object.entries(data.state?.tracked || {})
    .map(([id, meta]) => ({ tradeId: Number(id), meta: meta || {} }))
    .filter(g => Number.isFinite(g.tradeId) && !inList.has(g.tradeId))
    .sort((a, b) => (b.meta.at || 0) - (a.meta.at || 0));
}

function ghostHtml(list) {
  if (!list.length) return '';
  const row = (g) => {
    const who = g.meta.partner?.displayName || g.meta.partner?.name || t('joueur inconnu');
    const since = [
      g.meta.at ? t('suivi {ago}', { ago: timeAgo(g.meta.at) }) : '',
      g.meta.auto ? t('suivi automatique') : ''
    ].filter(Boolean).join(' · ');
    return `<div class="jr gh">
      <span class="jr-ic" data-tone="warn">${ic('pin')}</span>
      <span class="jr-m">
        <span class="jr-t">${escapeHtml(who)} <span class="jr-x">#${g.tradeId}</span></span>
        ${since ? `<span class="jr-s">${since}</span>` : ''}
      </span>
      <button class="tc-btn pin on" data-track="${g.tradeId}" data-on="0"
        title="${escapeHtml(t('Ne plus suivre ce trade'))}">${ic('pin')}</button>
    </div>`;
  };
  return `<section class="panel h-panel">
    <div class="panel-h">
      <span>${plural(list.length, '{n} suivi hors liste', '{n} suivis hors liste')}</span>
      <button class="h-link" data-untrack-all>${t('Ne plus les suivre')}</button>
    </div>
    <div class="h-events">${list.map(row).join('')}</div>
    <div class="gh-why">
      ${t("Roblox ne renvoie que les 100 derniers trades envoyés : ceux-là n'y sont plus. RoNote vérifie leur sort toutes les dix minutes et te prévient dès qu'il est connu.")}
      ${list.some(g => g.meta.auto)
        ? ` <button class="h-link" data-settings="s-outbound">${t('Régler le suivi automatique')}</button>` : ''}
    </div>
  </section>`;
}

/**
 * Suivre ou ne plus suivre des trades envoyés : l'épingle d'une carte, ou
 * « Ne plus les suivre » pour tous les suivis tombés hors de la liste : une
 * seule écriture pour tout le lot.
 */
async function setTracked(ids, on, btn = null) {
  if (!ids.length) return;
  if (btn) btn.disabled = true;
  const partner = ids.length === 1 ? listOf('outbound').find(x => x.tradeId === ids[0])?.partner || null : null;
  const res = await ask({ type: 'ronote:track', ids, on, partner });
  // Sans réponse, l'épingle n'a pas bougé côté worker : ne rien écraser.
  if (!res?.tracked) { if (btn) btn.disabled = false; return; }
  data.state.tracked = res.tracked;
  renderHeader();
  renderList();
}

/**
 * Une carte fraichement evaluee prend la place de sa silhouette, sur place.
 *
 * Reecrire la liste entiere entre chaque lot de six detruisait et rechargeait
 * toutes les vignettes : jusqu'a cinq fois de suite pour vingt-cinq trades,  * d'ou le clignotement et les sauts pendant le chargement. Rend `false` quand
 * la structure peut avoir bouge : c'est alors au rendu complet de trancher.
 */
function patchRows(kind, ids) {
  if (tab !== kind || zoomed) return false;
  // Sous filtre, une carte evaluee peut entrer ou sortir de la liste : la
  // structure change, le remplacement sur place ne suffit plus.
  if (listFilter[kind] !== 'all') return false;

  const slots = ids
    .map(id => [id, listEl.querySelector(`.tc-skel[data-id="${id}"]`)])
    .filter(([, el]) => el);
  if (!slots.length) return false;

  const snap = listOf(kind);
  for (const [id, slot] of slots) {
    const item = snap.find(x => x.tradeId === id);
    if (!item) return false;
    const tpl = document.createElement('template');
    tpl.innerHTML = rowHtml(kind, item);
    const node = tpl.content.firstElementChild;
    if (!node || node.classList.contains('tc-skel')) continue;   // toujours pas evalue
    if (slot.classList.contains('tc-new')) node.classList.add('tc-lit');   // le halo de l'arrivée passe à la carte
    slot.replaceWith(node);
  }

  // Le bandeau compte les gagnants, les perdants et le meilleur trade : il
  // suit les cartes. Les pastilles comptent les trades, filtre par filtre.
  const head = listEl.querySelector('section.ls');
  if (head) head.outerHTML = summaryHtml(kind, snap);
  const chips = listEl.querySelector('.lchips');
  if (chips) chips.outerHTML = chipsHtml(kind, snap);

  lastListSig = listSignature(snap);
  watchList();
  return true;
}

/* =============================== données ================================ */

const hydrating = new Map();   // liste -> chargement en cours
const hydrateQueue = Object.fromEntries(LIST_KINDS.map(k => [k, new Set()]));
const inflight = new Set();    // `liste:id` dont le détail est déjà demandé

/**
 * Demande le détail de ces trades. Les demandes s'ajoutent à une file que
 * vide un seul chargement par liste, par lots de six, en réaffichant entre
 * chaque : la liste se remplit progressivement au lieu d'attendre le dernier.
 */
function queueHydrate(kind, ids) {
  const q = hydrateQueue[kind];
  if (!q) return Promise.resolve();
  for (const id of ids) {
    if (!cards[kind].has(id) && !failures[kind].has(id) && !inflight.has(kind + ':' + id)) q.add(id);
  }
  if (q.size && !hydrating.has(kind)) {
    hydrating.set(kind, pumpHydrate(kind).finally(() => {
      hydrating.delete(kind);
      if (q.size) queueHydrate(kind, []);
      else if (tab === kind && !zoomed) renderList();   // retire « Évaluation… »
    }));
  }
  return hydrating.get(kind) || Promise.resolve();
}

async function pumpHydrate(kind) {
  const q = hydrateQueue[kind];
  while (q.size) {
    const ids = [...q].slice(0, 6);
    // La v2 du détail ne donne aucune date : la liste les fournit.
    const hints = {};
    for (const id of ids) {
      q.delete(id);
      inflight.add(kind + ':' + id);
      const lite = listOf(kind).find(x => x.tradeId === id);
      if (lite) hints[id] = lite;
    }
    try {
      // Sans reponse : worker endormi, popup en train de se fermer, les
      // trades restaient des silhouettes scintillantes pour toujours, alors
      // que la table des echecs existe justement pour le dire.
      const res = await ask({ type: 'ronote:hydrate', ids, kind, hints });
      if (!res) {
        for (const id of ids) failures[kind].set(id, t('réponse vide'));
      } else {
        for (const c of res.cards || []) { cards[kind].set(c.tradeId, markGone(c, kind)); askGone(kind, c); }
        for (const f of res.failed || []) failures[kind].set(f.tradeId, f.error);
        if (res.links) data.state.links = res.links;
        if (res.tracked) data.state.tracked = res.tracked;
      }
    } catch (e) {
      for (const id of ids) failures[kind].set(id, e?.message || t('réponse vide'));
    } finally {
      for (const id of ids) inflight.delete(kind + ':' + id);
    }
    // L'accueil lit aussi les cartes : meilleure offre, offre qui expire.
    if (zoomed) continue;
    if (tab === 'home') renderList();
    else if (tab === kind && !patchRows(kind, ids)) renderList();
  }
}

/** Le relevé de la vérification ; la suite s'évalue en approchant de l'écran. */
function hydrate(kind = tab) {
  return queueHydrate(kind, (data.state?.snapshot?.[kind] || []).map(x => x.tradeId));
}

/** Page suivante d'une liste : un appel, 50 trades. */
async function loadMore(kind) {
  const m = more[kind];
  if (!m || m.loading || !hasMore(kind)) return;
  m.loading = true;
  m.error = '';
  if (tab === kind && !zoomed) renderList();
  try {
    const res = await send({ type: 'ronote:list-more', kind, cursor: m.cursor || '' });
    // « message inconnu » : le service worker tourne encore sur l'ancienne version.
    if (!res || res.error) {
      throw new Error(!res || /message inconnu/.test(res.error) ? t('Recharge RoNote dans chrome://extensions.') : res.error);
    }
    const known = new Set(m.trades.map(x => x.tradeId));
    for (const x of res.trades || []) if (!known.has(x.tradeId)) m.trades.push(x);
    m.cursor = res.cursor || null;
  } catch (e) {
    m.error = String(e?.message || e);
  } finally {
    m.loading = false;
  }
  if (tab === kind && !zoomed) renderList();
}

/** Le bas d'une liste : la suite, qui se charge seule en y arrivant. */
function moreHtml(kind) {
  const m = more[kind];
  if (!m) return '';
  if (!hasMore(kind)) {
    const full = (data.state?.snapshot?.[kind] || []).length >= SNAPSHOT_SIZE;
    return full && m.cursor === null ? `<div class="l-more">${t('Tu es au bout de la liste.')}</div>` : '';
  }
  if (m.loading) return `<div class="l-more">${t('Chargement…')}</div>`;
  if (m.error) {
    return `<div class="l-more err">${escapeHtml(t('Suite indisponible : {why}', { why: m.error }))}
      <button data-more="${kind}">${t('Réessayer')}</button></div>`;
  }
  // Avec un filtre, peu de lignes s'affichent : le bas serait toujours visible
  // et toute la liste se chargerait d'un coup. La suite vient alors au clic.
  const auto = listFilter[kind] === 'all' ? ' data-auto="1"' : '';
  return `<div class="l-more"><button data-more="${kind}"${auto}>${t('Voir les trades plus anciens')}</button></div>`;
}

/**
 * Surveillé au défilement : une silhouette qui approche de l'écran fait
 * évaluer son trade : une page de 50 trades ne coûte pas 50 détails d'un
 * coup : et le bas de la liste fait charger la page suivante.
 */
const listWatch = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver((entries) => {
    const kind = listEl.dataset.tab;
    if (!cards[kind]) return;
    const ids = [];
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      if (e.target.dataset.more) loadMore(kind);
      else ids.push(Number(e.target.dataset.id));
    }
    if (ids.length) queueHydrate(kind, ids);
  }, { root: listEl, rootMargin: '300px 0px' })
  : null;

function watchList() {
  if (!listWatch) return;
  listWatch.disconnect();
  listEl.querySelectorAll('.tc-skel[data-id], .l-more [data-auto]').forEach(el => listWatch.observe(el));
}

/**
 * LES GESTES DE LA LISTE, EN UN SEUL ÉCOUTEUR.
 *
 * La liste se redessine à chaque vérification et chaque carte évaluée
 * remplace sa silhouette : câbler chaque bouton à chaque rendu doublait les
 * écouteurs dès qu'une carte était remplacée seule. Posé une fois sur la
 * liste, celui-ci lit l'attribut de l'élément cliqué. Le plus intérieur
 * l'emporte : un bouton dans une carte passe avant le zoom de la carte.
 * L'onglet Portefeuille câble encore ses propres outils (recherche, tri).
 */
const LIST_ACTIONS = [
  ['[data-uadd]', async (el) => {
    const input = document.getElementById('h-uq');
    const err = document.getElementById('h-uerr');
    const q = input?.value.trim();
    if (!q) { input?.focus(); return; }
    el.disabled = true;
    const hit = await send({ type: 'ronote:find-user', query: q });
    el.disabled = false;
    if (!hit?.id) {
      err.textContent = t(hit?.error === 'unreachable' ? 'Roblox ne répond pas, réessaie.' : 'Joueur introuvable.');
      err.hidden = false;
      return;
    }
    input.value = '';
    await setUserListed(el.dataset.uadd, hit.id, hit.name, true, hit.thumb || '');
    lastListSig = '';
    renderList();
  }],
  ['[data-udel]', async (el) => {
    el.disabled = true;
    await setUserListed(el.dataset.udel, Number(el.dataset.uid), '', false);
    lastListSig = '';
    renderList();
  }],
  ['[data-uopen]', (el) => {
    // Un favori croisé dans un trade ouvre sa fiche RoNote ; sinon, Roblox.
    const id = Number(el.dataset.uid);
    if (el.dataset.ukey === 'favUsers' && liveTradesWith(id).length) openPlayer(id);
    else B.tabs.create({ url: el.dataset.uopen });
  }],
  ['[data-track-portfolio]', async (el) => {
    el.disabled = true;
    const res = await send({ type: 'ronote:settings', patch: { trackPortfolio: true } });
    if (res?.settings) data.settings = res.settings;
    await load({ refresh: true });
  }],
  ['[data-player]', (el) => openPlayer(Number(el.dataset.player), el.dataset.pname !== undefined ? { name: el.dataset.pname, thumb: el.dataset.pthumb } : null)],
  ['button[data-act]', (el) => quickAct(el, Number(el.dataset.trade), el.dataset.kind, el.dataset.act)],
  ['button[data-ctr]', (el) => openCounter(Number(el.dataset.ctr))],
  ['button[data-track]', (el) => setTracked([Number(el.dataset.track)], el.dataset.on === '1')],
  ['[data-untrack-all]', (el) => setTracked(ghostTracked().map(g => g.tradeId), false, el)],
  ['button[data-retry]', (el) => {
    const id = Number(el.dataset.retry);
    el.textContent = '…';
    failures[tab].delete(id);
    cards[tab].delete(id);
    queueHydrate(tab, [id]);
  }],
  ['button[data-lfilter]', (el) => { listFilter[tab] = el.dataset.lfilter; renderList(); }],
  ['button[data-more]', (el) => loadMore(el.dataset.more)],
  ['[data-settings]', (el) => B.tabs.create({ url: B.runtime.getURL(`options/options.html#${el.dataset.settings}`) })],
  ['[data-go]', (el) => selectTab(el.dataset.go)],
  ['[data-hseg]', (el) => { homeSeg = el.dataset.hseg; lastListSig = ''; renderList(); }],
  ['.ph [data-mm]', (el) => menuAct(el.dataset.mm)],
  ['[data-pin]', (el) => togglePin(el.dataset.pin)],
  ['[data-zoomid]', (el) => openZoom(Number(el.dataset.zoomid))],
  ['[data-join]', (el) => joinNeuronal(el.dataset.join === 'yes')],
  ['[data-news]', () => {
    markNewsSeen();
    B.tabs.create({ url: B.runtime.getURL('options/options.html#s-news') });
    renderList();
  }],
  ['#rc-open', () => openSharing('month')],
  ['[data-year]', openYear],
  ['.jr[data-jtrade]', (el) => openAnyTrade(Number(el.dataset.jtrade), el.dataset.jkind, el)],
  // La carte entière ouvre le zoom, sauf un bouton qu'aucun geste ne réclame.
  // Un clic commencé sur un bouton n'ouvre jamais le zoom, même si le bouton a été redessiné sous le doigt.
  ['.tc-body[data-zoom]', (el, e) => { if (!e.target.closest('button') && !pressedButton) openZoom(Number(el.dataset.zoom)); }]
];

// Un objet (vignette d'une carte, ligne du détail, du zoom ou d'une fiche) :
// sa fiche. En capture, pour passer avant le zoom de la carte qui le contient.
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-ti]');
  const item = el && tradeItems.get(el.dataset.ti);
  if (!item) return;
  e.preventDefault();
  e.stopPropagation();
  openTradeItem(item);
}, true);

/**
 * Un clic qui chevauche un redessin de la liste (une carte qui arrive, un relevé du worker) : le bouton enfoncé est
 * remplacé avant le relâché, et le clic part alors sur la carte, qui ouvre le trade au lieu de contre-offrir ou de
 * refuser. Tant qu'un bouton de la liste est enfoncé, la liste attend ; le redessin manqué passe juste après.
 */
let pressing = false, pressedButton = false, renderAfterPress = false;
listEl.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  pressing = true;
  pressedButton = !!e.target.closest('button');
}, true);
const releasePress = () => {
  if (!pressing) return;
  pressing = false;
  // Après le clic (il suit le relâché), pour que son geste parte sur le bouton qu'on a vu.
  setTimeout(() => { if (renderAfterPress && !pressing) { renderAfterPress = false; renderList(); } }, 80);
};
document.addEventListener('pointerup', releasePress, true);
document.addEventListener('pointercancel', releasePress, true);

listEl.addEventListener('click', (e) => {
  for (const [sel, run] of LIST_ACTIONS) {
    const el = e.target.closest(sel);
    if (el && listEl.contains(el)) { run(el, e); return; }
  }
});

/**
 * La liste affichée d'abord, puis les deux autres en arrière-plan : changer
 * d'onglet montre alors des cartes prêtes au lieu de silhouettes.
 */
async function hydrateAll() {
  await hydrate(tab);
  for (const kind of LIST_KINDS) {
    if (kind !== tab) await hydrate(kind);
  }
}


/**
 * La langue du gabarit (voir `common/ui.js`). La pastille des onglets se place
 * une fois la traduction posee : sa largeur depend du texte.
 * @returns false si la page se recharge
 */
const applyLang = () => applyPageLang(data.settings?.lang, moveTabIndicator);

/**
 * Le journal du compte suivi : une entrée écrite pour un autre compte (`uid`)
 * n'a rien à faire dans ses compteurs. Les plus anciennes, sans
 * `uid`, restent.
 */
function mineOnly(list) {
  const me = Number(data.state?.userId);
  return me ? (list || []).filter(h => !h.uid || Number(h.uid) === me) : (list || []);
}

/** Ce que le popup lit dans `storage.local`, sous les noms du stockage. */
const STORED = ['settings', 'state', 'pulse', 'history', 'portfolio', 'portfolioReport'];

/**
 * Des valeurs lues dans le stockage, telles quelles : rangées par le service
 * worker, éventuellement par une version plus ancienne. Elles passent par les
 * mêmes valeurs par défaut que les siennes avant d'être affichées.
 */
function adoptStored(got) {
  if ('settings' in got) data.settings = withDefaults(got.settings);
  // `pulse` = les heures du dernier passage, écrites seules quand rien d'autre n'a bougé (voir state.js).
  if ('state' in got) data.state = withPulse(got.state, got.pulse || data.state);
  else if (got.pulse && data.state) data.state = withPulse(data.state, got.pulse);
  if ('history' in got) data.history = keepWithToday(Array.isArray(got.history) ? got.history : [], 100);
  if ('history' in got || 'state' in got) data.history = mineOnly(data.history);
  if ('portfolio' in got) data.portfolio = Array.isArray(got.portfolio) ? got.portfolio : [];
  if ('portfolioReport' in got) data.report = got.portfolioReport && typeof got.portfolioReport === 'object' ? got.portfolioReport : null;
}

/**
 * Ouverture : ce qui est rangé dans `storage.local` s'affiche tout de suite,
 * sans attendre le service worker. Endormi, il met son temps à se réveiller
 * (il recharge tout son code) et le popup restait vide en l'attendant. Sa
 * réponse, qui porte les mêmes données, confirme ensuite.
 */
async function paintStored() {
  const got = await B.storage.local.get(STORED).catch(() => null);
  // Déjà répondu, ou rien de rangé (première installation) : rien à faire.
  if (data.settings || !got?.settings || !got.state) return;
  adoptStored(got);
  if (!applyLang()) return;
  renderHeader();
  renderList();
}

async function load({ refresh = false } = {}) {
  if (!refresh && !data.settings) paintStored();
  // `lite` : le popup n'affiche pas les compteurs des flux, inutile de relire
  // leurs milliers d'identifiants. La vérification manuelle rend tout d'un coup.
  const res = await send({ type: refresh ? 'ronote:refresh' : 'ronote:get', lite: true });
  if (res?.settings) data.settings = res.settings;
  if (res?.state) data.state = res.state;
  if (res?.history) data.history = res.history;
  if (res?.portfolio) data.portfolio = res.portfolio;
  if (res?.report !== undefined) data.report = res.report;
  if (!applyLang()) return;

  if (refresh) {
    for (const m of Object.values(cards)) m.clear();
    for (const m of Object.values(failures)) m.clear();
    // La suite chargée date d'avant : elle se rechargera en redescendant.
    for (const k of LIST_KINDS) more[k] = freshMore();
  }
  renderHeader();
  renderList();
  hydrateAll();
}

/* ============================== événements ============================== */

/**
 * La pastille de l'onglet actif glisse d'un onglet à l'autre. Première pose
 * sans transition : elle ne doit pas traverser la barre à l'ouverture.
 */
function moveTabIndicator() {
  const ind = document.querySelector('.tab-ind');
  const active = document.querySelector('.tab.active');
  const bar = ind?.parentElement;
  if (!ind || !active || !bar) return;
  // Au sous-pixel : offsetLeft/offsetWidth arrondissent chaque onglet, l'écart s'additionnait jusqu'au dernier.
  const a = active.getBoundingClientRect(), b = bar.getBoundingClientRect();
  ind.style.width = a.width + 'px';
  ind.style.transform = `translateX(${a.left - b.left - bar.clientLeft + bar.scrollLeft}px)`;
  if (!ind.classList.contains('ready')) requestAnimationFrame(() => ind.classList.add('ready'));
}
document.fonts?.ready?.then(moveTabIndicator);
// Un onglet change de largeur sans qu'on clique : un compteur (Reçus 3 → 12), la barre de défilement qui apparaît
// avec une liste plus longue, la langue, un onglet montré ou caché. La pastille suit, au lieu de rester décalée.
{
  let frame = 0;
  const follow = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(moveTabIndicator); });
  const bar = document.querySelector('.tabs');
  if (bar) { follow.observe(bar); bar.querySelectorAll('.tab').forEach(el => follow.observe(el)); }
}

/**
 * Les fleches parcourent la barre d'onglets : c'est ce qu'un lecteur d'ecran
 * annonce et ce que le clavier attend d'un `role="tablist"`.
 */
document.querySelector('#rail')?.addEventListener('keydown', (e) => {   // #rail et pas .tabs : Journal est en bas du rail, hors de la liste
  const step = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0;   // le rail est vertical
  if (!step) return;
  const tabs = shownTabs();
  const at = tabs.indexOf(document.activeElement);
  if (at < 0) return;
  e.preventDefault();
  const next = tabs[(at + step + tabs.length) % tabs.length];
  next.focus();
  next.click();
});

document.querySelectorAll('.tab').forEach(el => {
  el.addEventListener('click', (e) => {
    tab = el.dataset.tab;
    markActive();
    moveTabIndicator();
    listEl.scrollTop = 0;
    renderList();
    hydrate();
  });
});

foldable($('#btn-fold'), 'ronote.pinsFolded', setFolded);
bindPinDrag();
// Le rail entier. Avant chaque repli ou dépli, on mesure pour chaque entrée la distance jusqu'au bouton du bandeau
// (`--fy`) et son rang (`--fi`) : le CSS les y aspire, ou les en fait sortir, l'une après l'autre. `rail-anim`
// n'arrive qu'au premier clic, pour qu'un rail gardé replié s'ouvre sans rien animer.
foldable($('#btn-rail'), 'ronote.railFolded', (folded) => document.documentElement.classList.toggle('rail-folded', folded));
$('#btn-rail').addEventListener('click', () => {
  const rail = $('#rail');
  const target = -$('.top').offsetHeight / 2;   // le centre du bouton, compté depuis le haut du rail
  const topIn = (el) => { let y = 0; for (let n = el; n && n !== rail; n = n.offsetParent) y += n.offsetTop; return y; };   // offsetTop ignore les transformations : juste même replié
  [...rail.querySelectorAll('.tabs > *, :scope > .rail-sep, :scope > .qj-rail, .rail-end > *')].filter(el => el.offsetHeight).forEach((el, i) => {
    el.style.setProperty('--fy', `${Math.round(target - (topIn(el) - rail.scrollTop) - el.offsetHeight / 2)}px`);
    el.style.setProperty('--fi', i);
  });
  document.documentElement.classList.add('rail-anim');
}, true);
$('#btn-me').addEventListener('click', () => openMeMenu());
if (IN_PANEL) { const b = $('#btn-side'); b.innerHTML = ic('popup'); b.title = t('Revenir au popup'); b.setAttribute('aria-label', b.title); }
// L'entrée du rail qui n'est pas un onglet : Réglages.
document.querySelectorAll('.rail-btn[data-mm], .actions [data-mm]').forEach(b => b.addEventListener('click', () => menuAct(b.dataset.mm)));
// Les objets des cartes Neuronal et de l'onglet Profils (nwcard.js, profiles.js) : un seul écouteur
// pour tout le popup, fiches et superpositions comprises, qui se redessinent sans le recâbler.
// Le sélecteur Profils | Deals en tête des deux vues.
document.addEventListener('click', (e) => {
  const sw = e.target.closest?.('[data-go-tab]');
  if (sw && sw.getAttribute('aria-selected') !== 'true') selectTab(sw.dataset.goTab);
});
document.addEventListener('click', (e) => {
  const el = e.target.closest?.('[data-open]');
  if (!el) return;
  e.preventDefault();
  e.stopPropagation();
  B.tabs.create({ url: el.dataset.open });
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#me-menu')) { e.stopImmediatePropagation(); closeMeMenu({ focus: true }); }
}, true);
applyAnon();

$('#btn-refresh').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  if (btn.classList.contains('spin')) return;
  btn.classList.add('spin');
  try { await load({ refresh: true }); } finally { btn.classList.remove('spin'); }
});

$('#btn-resume').addEventListener('click', async () => {
  const res = await send({ type: 'ronote:settings', patch: { enabled: true } });
  data.settings = res.settings;
  renderHeader();
});

/* 4 déc. : « Envoyer un trade » depuis l'en-tête. Un pseudo (ou un ID), et l'éditeur de RoNote s'ouvre
   avec ce joueur ; si l'éditeur est coupé dans les réglages, la page d'échange de Roblox. */
$('#btn-trade').addEventListener('click', () => {
  const wrap = openOverlay(`<div class="zoom-card st-card" role="dialog" aria-modal="true">
    <header class="z-head"><b class="head">${t('Envoyer un trade')}</b>
      <button class="z-close" title="${t('Fermer')}">${ic('x')}</button></header>
    <form class="z-body st-form" id="st-form">
      <input id="st-q" type="text" spellcheck="false" autocomplete="off" placeholder="${escapeHtml(t('Pseudo ou ID Roblox'))}">
      <button class="st-go" type="submit">${ic('swap')} ${t('Composer')}</button>
      <div class="h-uerr" id="st-err" hidden></div>
    </form></div>`, closeZoom, { focus: false });
  const input = wrap.querySelector('#st-q'), err = wrap.querySelector('#st-err'), go = wrap.querySelector('.st-go');
  captureFocus(wrap, '#st-q');   // Tab reste dans la fenetre, le focus revient au bouton a la fermeture
  wrap.querySelector('#st-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) { input.focus(); return; }
    go.disabled = true; err.hidden = true;
    const hit = await send({ type: 'ronote:find-user', query: q }).catch(() => ({ error: 'unreachable' }));
    go.disabled = false;
    const fail = !hit?.id ? t(hit?.error === 'unreachable' ? 'Roblox ne répond pas, réessaie.' : 'Joueur introuvable.')
      : hit.id === Number(data.state?.userId) ? t("C'est ton propre compte.") : '';
    if (fail) { err.textContent = fail; err.hidden = false; input.select(); return; }
    const partner = { id: hit.id, name: hit.name, displayName: hit.name, thumb: hit.thumb || '' };
    if (!compose.open(partner, [], [])) {
      closeZoom();
      B.tabs.create({ url: `https://www.roblox.com/users/${hit.id}/trade` });
    }
  });
});

/* 4 déc. : une nouvelle version de RoNote. Du store : téléchargée, elle attend que l'extension soit au
   repos ; « Installer maintenant » la lance tout de suite. Du zip GitHub : un lien vers la release. */
async function renderUpdate(op = 'check') {
  const box = $('#upd');
  const r = await send({ type: 'ronote:update', op }).catch(() => null);
  const u = r?.info;
  if (!u || sessionStorage.getItem('updHidden') === u.version) { box.hidden = true; return; }
  const msg = u.manual ? t('RoNote {v} est sorti', { v: u.version })
    : u.ready ? t('Mise à jour {v} prête', { v: u.version }) : t('Mise à jour {v} en téléchargement…', { v: u.version });
  const btn = u.manual ? t('Télécharger') : u.ready ? t('Installer maintenant') : '';
  box.innerHTML = `${ic('download')}<span class="upd-t">${escapeHtml(msg)}</span>`
    + (btn ? `<button class="upd-go">${escapeHtml(btn)}</button>` : '')
    + `<button class="upd-x" title="${escapeHtml(t('Plus tard'))}">${ic('x')}</button>`;
  box.hidden = false;
  box.querySelector('.upd-go')?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    e.currentTarget.textContent = u.manual ? t('Ouverture…') : t('Redémarrage…');
    await send({ type: 'ronote:update', op: 'install' }).catch(() => null);
    if (u.manual && !IN_PANEL) window.close();
  });
  box.querySelector('.upd-x').addEventListener('click', () => { sessionStorage.setItem('updHidden', u.version); box.hidden = true; });
}
renderUpdate();
onStoredChange(['updateInfo'], 200, () => renderUpdate('get'));

// Du popup vers la barre laterale, et retour (ligne du menu). Le choix reste (reglage `sidePanel`) : l'icone de
// RoNote rouvre ensuite le meme mode. L'ouverture et la fermeture se font avant tout await, geste oblige.
async function toggleSide() {
  const saved = send({ type: 'ronote:settings', patch: { sidePanel: !IN_PANEL } });
  if (!IN_PANEL) {
    if (B.sidebarAction) B.sidebarAction.open();
    else if (windowId != null) chrome.sidePanel?.open({ windowId });
    await saved;
    window.close();
  } else if (B.sidebarAction) {
    B.sidebarAction.close();
  } else {
    await saved;
    if (chrome.sidePanel?.close && windowId != null) chrome.sidePanel.close({ windowId });
    else window.close();
  }
}

// Une pastille qui glisse d'un bouton a l'autre (common/fluid.js).
fluidHover($('.actions'), 'button.icon');
fluidHover($('.tabs'), '.tab');
fluidHover(listEl, 'button.jr, .h-events .jr, .h-todo');

load();
send({ type: 'ronote:avatars' }).catch(() => {});   // les photos du compte et du menu, si elles datent (onChanged redessine)

/**
 * MISE À JOUR À L'INSTANT, PAS À LA PROCHAINE RELECTURE.
 *
 * Le service worker écrit le journal et l'état dans `storage.local` ; le popup
 * l'apprend par `onChanged` et se redessine aussitôt : un événement notifié
 * apparaît dans le journal en même temps que la notification, pas jusqu'à
 * 30 s plus tard. Les écritures arrivent en rafale à la fin d'un cycle : on
 * les regroupe (200 ms) pour ne redessiner qu'une fois.
 *
 * Les nouvelles valeurs voyagent avec l'événement : on les prend telles
 * quelles. Redemander tout au service worker à chaque vérification relisait
 * aussi les flux et la série complète du portefeuille, toutes les 30 s.
 *
 * Le zoom n'est jamais redessiné sous les doigts : tant qu'il est ouvert, les
 * changements attendent.
 */
const pendingChanges = {};
let refreshTimer = null;

function applyChanges() {
  // Une seule attente à la fois : chaque écriture arrivée pendant le zoom
  // relançait la sienne, et autant de redessins suivaient sa fermeture.
  clearTimeout(refreshTimer);
  if (zoomed) { refreshTimer = setTimeout(applyChanges, 1000); return; }
  const got = { ...pendingChanges };
  for (const k of Object.keys(got)) delete pendingChanges[k];
  adoptStored(got);
  if (!applyLang()) return;
  renderHeader();
  renderList();
  hydrateAll();
}

// Le Lucky Cat change d'exemplaire toutes les quelques heures : lu tout de
// suite, puis redemandé au service worker, qui relit Rolimon's s'il date.
const setLucky = (v) => {
  const next = v?.uaid ? v : null;
  if (next?.uaid === lucky?.uaid) return;
  lucky = next;
  lastListSig = '';
  if (data.settings) renderList();
};
B.storage.local.get('luckyCat').then(got => setLucky(got?.luckyCat)).catch(() => {});
send({ type: 'ronote:lucky-cat' }).then(r => setLucky(r?.luckyCat)).catch(() => {});
onStoredChange(['luckyCat'], 100, (v) => setLucky(v.luckyCat));
const setGoal = (v) => {
  walletGoal = v && typeof v === 'object' ? v : null;
  if (tab === 'stats' && !zoomed) renderList();
  refreshGoalItem();
};
B.storage.local.get('walletGoal').then(got => setGoal(got?.walletGoal)).catch(() => {});
onStoredChange(['walletGoal'], 50, (v) => setGoal(v.walletGoal));

onStoredChange(STORED, 200, (values) => {
  // Un passage sans nouveauté n'écrit que son pouls : seul « vérifié il y a… » de l'en-tête change.
  if (Object.keys(values).length === 1 && values.pulse && !zoomed) {
    adoptStored(values);
    if (data.settings) renderHeader();
    return;
  }
  Object.assign(pendingChanges, values);
  applyChanges();
});

// Les « il y a 3 min » avancent seuls : leur texte change, la liste ne se
// redessine pas pour autant.
setInterval(() => {
  for (const el of document.querySelectorAll('[data-ago]')) el.textContent = timeAgo(Number(el.dataset.ago));
  for (const el of document.querySelectorAll('[data-until]')) el.textContent = timeUntil(Number(el.dataset.until));
  if (data.state) renderHeader();
}, 30000);
