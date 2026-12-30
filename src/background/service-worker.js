import { B, safe } from '../common/shim.js';
import * as api from '../common/api.js';
import { ApiError } from '../common/api.js';
import { openSecret, useOpen, massSecret, codeNow } from '../common/totp.js';
import { TWO_STEP_TTL, putPending, getPending, dropPending, noteVerified, verifiedSince, autoFinish } from './twostep.js';
import {
  getSettings, saveSettings, replaceSettings, cleanSettings, getState, setState, getStreams, saveStreams,
  pushHistory, getHistory, keepWithToday, clearHistory, getPortfolio, savePortfolio,
  getPortfolioReport, savePortfolioReport, noteSent, noteCounterSent, sentTimes, addPastSends
} from '../common/state.js';
import { getCatalog, readEntry, valueChanges } from '../common/roli.js';
import { profitBases, profitFromHistory } from './profit.js';
import { cabine } from './cabine.js';
import { wrappedStep, wrappedData, wrappedPrepare, wrappedPrices } from './wrapped.js';
import { pageDetail, analyzePage, capturedForPage, resolveNames, findByName, addKnownInstances, goneItems } from '../common/page-trade.js';
import { loadLang, setLang, t, t as tr } from '../common/i18n.js';   // `tr` : là où `t` désigne un trade
import { syncNow, isSettingsChange, notifiedElsewhere, shareNotifs, closedElsewhere, leaveSync } from '../common/sync.js';
import { NEURONAL } from '../common/defaults.js';
import { MASS_SEND } from '../common/flags.js';
import { thumbKeysFor, resolveItem } from '../common/analysis.js';
import { estimateProjected } from '../common/projected-estimate.js';
import { resolveThumbs, flushThumbs, clearThumbs, assetKey, bundleKey } from '../common/thumbs.js';
import { buildPortfolio, portfolioThumbKeys, attachPortfolioThumbs } from '../common/portfolio.js';
import { detectRevaluations, newestRevision } from '../common/revalue.js';
import { passesFilters } from '../common/filters.js';
import { historyFor, thinSeries, playerFaces, partnerTimeline, partnerStats } from '../common/player.js';
import { eachLimit, inQuietHours, within, newestEntries, serialQueue, sleep } from '../common/utils.js';
import { pollStream, markSeen, directionOf } from './streams.js';
import { neuronalPlayerTrades, neuronalLookup, neuronalProfiles, neuronalDeals, neuronalTracked, neuronalBots, neuronalBestPrices, neuronalProjected, neuronalDemand, shareWithNeuronal, shareInventories, noteInventory, neuronalExternal, syncHelloScript, neuronalForget, neuronalWatch, neuronalRoop, neuronalPeek } from './neuronal.js';
import { premiumStatus, premiumService, premiumConnect, premiumKey, premiumLink, premiumVerify, premiumRobloxOAuth, premiumCancel, premiumLogout, premiumShowcase, premiumGet, premiumHeaders, premiumHas, premiumTrial, premiumElite } from './premium.js';
import { proofPrepare, proofShare, proofSave } from './proof.js';
import { recordSent, sentHistory, clearSent, markHeld, readPastSends } from './sent.js';
import { roliDeals } from './roli-deals.js';
import { checkMessages } from './messages.js';
import { checkSales } from './sales.js';
import { checkDealAlerts } from './deal-alerts.js';
import { checkWatchlist, readWatchPrices, watchKey, WATCH_MAX, WATCH_FREE } from './watchlist.js';
import { ALARM as TRADEADS_ALARM, tradeAdsStatus, saveTradeAds, scheduleTradeAds, runTradeAds, tradeAdsLogin, onTradeAdsTab, drawTradeAds, relayPush, relayPull, getConfig as getTradeAdsConfig } from './tradeads.js';
import {
  resolveTracked, normStatus, OUTCOMES, OPEN_STATUSES,
  noteCounterFromPartner, noteCounterByMe, takeHint, purgeHints
} from './tracker.js';
import {
  notifyTrade, notifySummary, notifyRevaluations, notifySystem, playSound, playSoundsFor, setBadge, warmIcons,
  notifTarget, forgetNotif
} from './notifier.js';
import {
  buildCard, makeCard, stubCard, safeCard, liteTrade, snapshotHints, cleanTradeId,
  loadDetailCache, saveDetailCache, saveDetailCacheSoon, forgetCard, resetCards, knownDetails, cachedDetail,
  rememberCapturedTrade, rememberScrapedTrade, getCapturedTrade, getScrapedTrade
} from './cards.js';
import { alarmSlot as massAlarmSlot, massTick, startJob as massStart, controlJob as massControl, previewFlow as massPreview,
  getJobs as massJobs, listFlows as massFlows, saveFlow as massSaveFlow, deleteFlow as massDeleteFlow, massWatch, needsElite as massNeedsElite,
  twoStepWaiting as massTwoStepWaiting, twoStepDone as massTwoStepDone, updateJob as massUpdate, rearmJobs as massRearm } from './mass.js';
import { alertId, queueAlerts, waitingAlerts, settleAlerts, dropCountered, clearAlerts } from './alerts.js';
import { updateInfo, checkForUpdate, installNow, onUpdateAvailable } from './update.js';

/** La langue des réglages, dictionnaire compris (common/lang/). */
const useLang = async (lang) => { await loadLang(lang); setLang(lang); };

const ALARM = 'ronote:poll';
const HYDRATE_PARALLEL = 3;   // trades evalues en meme temps pour le popup
const ME_TTL = 15 * 60 * 1000;   // on ne redemande pas l'identite a chaque tour
const LINKS_CAP = 120;
const PAGE_LIMIT = 100;     // Roblox classe ses listes par date de CRÉATION : 25 inactifs = une heure chez qui envoie beaucoup
const SNAPSHOT_LIMIT = 25;  // trades remontes au popup (etait 12)

let runningSince = 0;     // verrou anti-recouvrement, horodate (voir tick)
const TICK_STALE_MS = 2 * 60 * 1000;   // au-dela, un cycle est considere comme perdu
let softTimer = null;     // cadence < 30 s (best effort tant que le worker vit)

/* ===================== en-tetes des requetes ========================== */

const HEADER_RULE_ID = 1;
const ROUTILITY_RULE_ID = 2;
let headerRulesActive = null;   // null = pas encore tente

/**
 * Roblox refuse certains GET authentifies quand l'`Origin` n'est pas le sien :
 * le service worker envoie `chrome-extension://…` et aucun `Referer`, d'ou des
 * 403 sur le detail de certains trades.
 *
 * On reecrit donc ces deux en-tetes pour NOS requetes uniquement
 * (`tabIds: [-1]` = requetes hors onglet). Cette condition n'existe que pour les
 * regles de SESSION : un `rules.json` statique la refuse. Les regles de session
 * disparaissant a chaque redemarrage, on les repose au demarrage du worker.
 */
async function installHeaderRules() {
  const dnr = B.declarativeNetRequest;
  if (!dnr?.updateSessionRules) { headerRulesActive = false; return false; }
  try {
    await dnr.updateSessionRules({
      removeRuleIds: [HEADER_RULE_ID, ROUTILITY_RULE_ID],
      addRules: [{
        // RoUtility (mise à jour du 20 nov.) : ses écritures refusent une `Origin` qui n'est pas la sienne.
        // Seulement nos requêtes hors onglet : la page du site, elle, n'est jamais touchée.
        id: ROUTILITY_RULE_ID,
        priority: 1,
        action: {
          type: 'modifyHeaders',
          requestHeaders: [
            { header: 'origin', operation: 'set', value: 'https://routility.io' },
            { header: 'referer', operation: 'set', value: 'https://routility.io/trade-ads/create' }
          ]
        },
        condition: { requestDomains: ['routility.io'], tabIds: [-1], resourceTypes: ['xmlhttprequest'] }
      }, {
        id: HEADER_RULE_ID,
        priority: 1,
        action: {
          type: 'modifyHeaders',
          requestHeaders: [
            { header: 'origin', operation: 'set', value: 'https://www.roblox.com' },
            { header: 'referer', operation: 'set', value: 'https://www.roblox.com/' }
          ]
        },
        condition: {
          requestDomains: ['roblox.com'],
          tabIds: [-1],
          resourceTypes: ['xmlhttprequest']
        }
      }]
    });
    headerRulesActive = true;
    return true;
  } catch (e) {
    console.debug('[RoNote] règles d\'en-têtes indisponibles:', e?.message || e);
    headerRulesActive = false;
    return false;
  }
}

/**
 * Rolimon's et RoUtility sans pubs (24 nov., 24 déc.) : le script n'est enregistré que si l'option est active, pour qu'il
 * passe avant la page (monde MAIN, document_start) sans attendre la lecture des réglages.
 */
const ADFREE = [
  { id: 'ronote-rolimons-adfree', key: 'rolimonsAdFree', matches: ['https://www.rolimons.com/*'], js: ['content/rolimons-adfree.js'] },
  // RoUtility (24 déc.) : sa permission est facultative, demandée en cochant l'option (options.js).
  { id: 'ronote-routility-adfree', key: 'routilityAdFree', matches: ['https://routility.io/*'], js: ['content/routility-adfree.js'] }
];
async function syncAdFree(settings) {
  const sc = B.scripting;
  if (!sc?.registerContentScripts) return;
  for (const { id, key, matches, js } of ADFREE) {
    const have = (await sc.getRegisteredContentScripts({ ids: [id] }).catch(() => [])).length > 0;
    const want = !!settings?.[key];
    if (want && !have) {
      await sc.registerContentScripts([{ id, matches, js,
        runAt: 'document_start', world: 'MAIN', allFrames: false, persistAcrossSessions: true }]).catch(() => {});
    } else if (!want && have) {
      await sc.unregisterContentScripts({ ids: [id] }).catch(() => {});
    }
  }
}

/* =========================== cycle de vie ============================== */

B.runtime.onInstalled.addListener(async (details) => {
  await installHeaderRules();
  await safe(syncHelloScript);
  const settings = await getSettings();
  await useLang(settings.lang);
  await configureAlarm(settings);
  await applySidePanel(settings);
  await safe(() => syncAdFree(settings));
  // Les alarmes ne survivent pas toujours à une mise à jour de l'extension : sans ça, l'auto-post s'arrêtait en silence.
  await safe(() => scheduleTradeAds());
  await safe(() => massRearm());
  if (details.reason === 'update') {
    // La version d'avant : « Quoi de neuf » déplie toutes les versions sautées depuis (options.js).
    if (details.previousVersion) await B.storage.local.set({ updatedFrom: details.previousVersion }).catch(() => {});
    await safe(refreshRobloxTabs);
  }
  // Clés devenues inutiles : 2.18.3, les ventes resale-data de Roblox (figées depuis janvier 2025) ;
  // 2.19, les commandes récentes de l'ancien RoOp (le nouveau garde ses fiches dans `roopViews`).
  await B.storage.local.remove(['resaleHistory', 'resaleHistory2', 'roopRecent']).catch(() => {});
  await safe(syncFromCloud);
  // Première installation : la page d'accueil (merci + comment épingler l'icône) remplace la notification.
  if (details.reason === 'install') {
    const opened = await safe(() => B.tabs.create({ url: B.runtime.getURL('welcome/welcome.html') }), null);
    if (!opened) await notifySystem(t('RoNote est installé'),
      t('Ouvre roblox.com et connecte-toi : la surveillance démarre toute seule. Les trades déjà présents ne déclencheront aucune alerte.'));
  }
  // Restes de la courbe « bundles comptés », retirée avant publication : les
  // corrections mesurées et la reconstruction des visages ne servent plus.
  await safe(() => B.storage.local.remove(['portfolioCorr', 'faceScan', 'faceLedger', 'faceHistory', 'portfolioCorrSeries']));
  tick('installed');
});

// 4 déc. : une nouvelle version téléchargée attend que l'extension soit au repos ; le popup propose de l'installer tout de suite.
B.runtime.onUpdateAvailable?.addListener((details) => { onUpdateAvailable(details)?.catch?.(() => {}); });

B.runtime.onStartup?.addListener(async () => {
  await installHeaderRules();
  await safe(syncHelloScript);
  const settings = await getSettings();
  await configureAlarm(settings);
  await applySidePanel(settings);
  await safe(() => syncAdFree(settings));
  await safe(() => scheduleTradeAds());
  await safe(() => massRearm());
  await safe(syncFromCloud);
  safe(() => checkForUpdate());
  tick('startup');
});

/**
 * Après une mise à jour, les onglets roblox.com et rolimons.com gardent l'ancien script, coupé de l'extension : plus de
 * values ni de boutons jusqu'au F5. Les onglets en arrière-plan sont rechargés tout de suite ; l'onglet
 * qu'on regarde (un trade peut être en cours) reçoit seulement un bandeau « Recharger ».
 * Jamais une page de jeu ni un lien de partage (7 déc.) : recharger /games/start ou /share relance le jeu, et le
 * jeu se rouvrait à chaque mise à jour de RoNote. Elles ont le bandeau, comme l'onglet qu'on regarde.
 */
const LAUNCH_PAGE = /^https:\/\/www\.roblox\.com(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/(?:games|share|share-links)(?:[/?#]|$)/i;
async function refreshRobloxTabs() {
  const tabs = await B.tabs.query({ url: ['https://www.roblox.com/*', 'https://www.rolimons.com/*'] });
  const msg = t('RoNote vient de se mettre à jour.'), btn = t('Recharger la page');
  for (const tab of tabs) {
    if (!tab.active && !tab.audible && !LAUNCH_PAGE.test(tab.url || '')) { await safe(() => B.tabs.reload(tab.id)); continue; }
    await safe(() => B.scripting.executeScript({
      target: { tabId: tab.id },
      args: [msg, btn],
      func: (msg, btn) => {
        if (document.getElementById('ronote-updated')) return;
        const d = document.createElement('div');
        d.id = 'ronote-updated';
        d.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:12px;background:#15171c;color:#fff;font:600 13px system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)';
        d.textContent = msg;
        const b = document.createElement('button');
        b.textContent = btn;
        b.style.cssText = 'border:0;border-radius:8px;padding:6px 10px;background:#3b82f6;color:#fff;font:inherit;cursor:pointer';
        b.onclick = () => location.reload();
        const x = document.createElement('button');
        x.textContent = '×';
        x.style.cssText = 'border:0;background:none;color:#aaa;font:inherit;font-size:16px;cursor:pointer';
        x.onclick = () => d.remove();
        d.append(b, x);
        document.documentElement.appendChild(d);
      }
    }));
  }
}

/* ============================ barre laterale =========================== */

// Comme Phantom : au lieu du popup, l'icone ouvre RoNote dans une barre sur le
// cote, qui reste ouverte pendant la navigation. Chrome a son API `sidePanel`
// (l'icone l'ouvre d'elle-meme), Firefox sa `sidebarAction` qu'on bascule au
// clic. Dans les deux cas le popup doit etre retire, sinon il passe devant.
const POPUP = 'popup/popup.html';
const PANEL = 'popup/popup.html?panel=1';

async function applySidePanel(settings) {
  const on = !!settings.sidePanel;
  await safe(() => B.action.setPopup({ popup: on ? '' : POPUP }));
  if (globalThis.chrome?.sidePanel) {
    await safe(() => chrome.sidePanel.setOptions({ path: PANEL, enabled: true }));
    await safe(() => chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: on }));
  }
}

// L'icône de la barre suit le thème (src/icons/<thème>-16/32.png, tools/icones.py). Le navigateur l'oublie en se fermant : reposée à chaque réveil.
let worn = '';
async function wearIcon(ui = 'neuronal') {
  if (worn === ui) return;
  worn = ui;
  const put = (name) => B.action.setIcon({ path: { 16: `/icons/${name}-16.png`, 32: `/icons/${name}-32.png` } });
  await safe(() => put(ui).catch(() => put('neuronal')));
}
getSettings().then(s => wearIcon(s.uiTheme)).catch(() => {});

// Firefox : le clic n'arrive ici que si le popup est retire, donc barre
// laterale active. `toggle()` exige le geste de l'utilisateur : aucun await avant.
B.action.onClicked.addListener(() => { B.sidebarAction?.toggle(); });

B.alarms.onAlarm.addListener(a => {
  if (a.name === ALARM) {
    tick('alarm').then(async () => { const s = await getSettings(); if (s.enabled) await wrappedPrepare(Number((await getState()).userId) || 0, s); }).catch(() => {}); massWatch(massDeps()).catch(() => {});
    // Un changement que le service worker n'a pas eu le temps d'envoyer avant de s'endormir part maintenant.
    B.storage.local.get('cfgDirty').then(({ cfgDirty }) => { if (cfgDirty) safe(syncFromCloud); }).catch(() => {});
  }
  if (a.name === TRADEADS_ALARM) postTradeAds();
  const massSlot = massAlarmSlot(a.name);
  if (massSlot >= 0) massTick(massDeps(), Date.now, Math.random, massSlot).catch(() => {});
});
// La fenêtre « Se connecter avec Roblox » des trade ads (tradeads.js) : refermée quand le site a repris la main.
B.tabs?.onUpdated?.addListener((tabId, info) => { onTradeAdsTab(tabId, info).catch(() => {}); });

/** Ce que les tirages des trade ads lisent : l'inventaire du portefeuille et, pour la demande aléatoire, le catalogue en cache. */
async function tradeAdsInputs({ pool = false } = {}) {
  const [state, report] = await Promise.all([getState(), getPortfolioReport()]);
  // Un bundle sans visage (The Jade Catseye, Signature Kicks) n'a pas d'ancien asset : il voyage sous son id de bundle.
  // Rolimon's les accepte aussi côté demande depuis le 27 déc. ; avant, RoNote ne savait ni les offrir ni les demander.
  const adId = (i) => (i.kind === 'bundle' ? i.faceAssetId || i.id : i.id);
  const inventaire = (report?.items || []).map(i => ({ id: adId(i), value: i.value, rap: i.rap, name: i.name, projected: i.projected })).filter(i => i.id > 0);
  // id → exemplaires possédés : une annonce peut offrir le même item autant de fois qu'on l'a.
  const offerable = inventaire.length ? new Map() : null;
  for (const i of report?.items || []) {
    const id = adId(i);
    if (offerable && id > 0) offerable.set(id, (offerable.get(id) || 0) + (i.count || 1));
  }
  // La table Rolimon's déjà en cache (celle du portefeuille) : ancien asset d'un visage → son bundle, que
  // createad v2 veut (18 déc.) ; les visages de l'inventaire le disent eux-mêmes, même sans la table.
  const cat = await safe(async () => getCatalog(await getSettings()), null);
  const bundleOf = { ...(cat?.bundleOf || {}) };
  for (const i of report?.items || []) if (i.kind === 'bundle' && i.faceAssetId > 0) bundleOf[i.faceAssetId] = i.id;
  // sans visage : le pont pointe sur lui-même (createad le veut en type 2). Jamais si un asset porte le même numéro.
  const sansVisage = (id) => !cat?.faceOf?.[id] && !cat?.assets?.[id];
  for (const id of Object.keys(cat?.bundles || {})) if (sansVisage(id)) bundleOf[id] = Number(id);
  // Sans projected, œuf, ni item sans vraie value. Les visages aussi (sous leur ancien asset, comme partout dans
  // l'annonce) : avant le 18 déc., la demande aléatoire n'en tirait jamais, seuls les assets étaient lus.
  let demandables = null;
  if ((pool || (await getTradeAdsConfig()).reqAlea) && cat?.ready) {
    demandables = [];
    const take = (id, entry) => {
      const e = readEntry(entry);
      if (id > 0 && e && !e.noValue && !e.projected && !/\begg/i.test(e.name || '')) demandables.push({ id, value: e.value });
    };
    for (const [id, entry] of Object.entries(cat.assets || {})) take(Number(id), entry);
    for (const [id, entry] of Object.entries(cat.bundles || {})) take(Number(cat.faceOf?.[id]) || (sansVisage(id) ? Number(id) : 0), entry);
  }
  return { me: Number(state.userId) || 0, inventaire, offerable, demandables, bundleOf };
}

/** Un tour d'auto-post (tradeads.js) : le compte suivi, et seulement les items encore dans l'inventaire. */
async function postTradeAds(force = false) {
  return runTradeAds({ inputs: tradeAdsInputs, force });   // lus seulement si un site est dû
}

const FAST_OTHERS_MS = 15e3;          // mode 5 s : les messages privés, eux, toutes les 15 s
let lastMessagesAt = 0;

async function configureAlarm(settings) {
  await safe(() => B.alarms.clear(ALARM));
  if (!settings.enabled) { clearTimeout(softTimer); return; }
  const minutes = Math.max(0.5, (Number(settings.pollSeconds) || 30) / 60);
  await safe(() => B.alarms.create(ALARM, { periodInMinutes: minutes }));
}

let lookAgain = false;   // une contre-offre attendue : relire les listes dans 3 s, sans attendre la cadence

function scheduleSoftTick(settings) {
  clearTimeout(softTimer);
  if (!settings.enabled) return;
  const s = lookAgain ? 3.2 : Number(settings.pollSeconds) || 30;
  lookAgain = false;
  if (s < 30) softTimer = setTimeout(() => tick('soft'), s * 1000);
}

/** Je viens d'accepter ou de refuser un trade : Roblox met une à trois secondes à le ranger. */
function lookSoon() {
  for (const ms of [900, 3500]) setTimeout(() => { safe(() => tick('manual')); }, ms);
}
// Retour du réseau (réveil du PC, Wi-Fi) : on n'attend pas la fin de la pause posée par les échecs.
globalThis.addEventListener?.('online', () => { safe(() => tick('manual')); });

/* ============================== journal ================================ */

function record(uid, card, extra = {}) {
  return {
    at: Date.now(), kind: card.kind, tradeId: card.tradeId, uid: uid ?? null,
    partner: card.partner?.displayName || card.partner?.name || '?',
    partnerId: card.partner?.id ?? null,
    basis: card.analysis?.basis ?? null,
    give: card.analysis?.mainGive ?? null,
    get: card.analysis?.mainGet ?? null,
    pct: card.analysis?.pctMain ?? null,
    pctRap: card.analysis?.pctRap ?? null,
    divergent: card.analysis?.divergent ?? null,
    unknown: card.analysis?.unknownCount ?? null,
    counterTo: card.counterTo ?? null,
    notified: true, skipped: null,
    ...extra
  };
}

/* ========================= etapes de la boucle ========================= */

/**
 * Un evenement a annoncer. Les etapes ne lisent que les listes : la fiche (detail, cotes, images) se fait ensuite, a
 * l'affichage (`deliver`), et son echec ne retarde ni l'alerte ni les listes suivantes.
 */
function announce(ctx, t, kind, { meta = null, ...more } = {}) {
  ctx.alerts.push({
    id: alertId(kind, t.id), uid: Number(ctx.me.id), kind, at: Date.now(), pid: Number(t.user?.id) || null,
    t: { id: Number(t.id), user: t.user || null, status: t.status, created: t.created, expiration: t.expiration },
    counterTo: meta?.counterTo || null, round: meta?.round || 1, ...more
  });
}

/**
 * L'issue d'un trade envoye merite-t-elle une alerte ? Un suivi pose a la main
 * previent toujours ; l'auto-suivi et les non-suivis suivent les reglages.
 */
function wantsOutcome(ctx, meta, opt) {
  const on = ctx.settings.notifyOutbound[opt];
  return meta ? (!meta.auto || on) : (ctx.settings.notifyUntrackedOutbound && on);
}

const COUNTER_WAIT = 12e3;   // « ton trade a été contré » laisse ce temps à la contre-offre : une alerte au lieu de deux

/**
 * Le partenaire a contre un de mes envois. La contre-offre est la vraie nouvelle (stepInbound) : cette alerte-ci ne part
 * que si elle n'arrive pas.
 */
function counteredByPartner(ctx, t, meta) {
  const id = Number(t.id), pid = t.user?.id;
  if (Object.values(ctx.state.links).some(l => Number(l.counterTo) === id)) return;   // sa contre-offre est deja annoncee
  noteCounterFromPartner(ctx.state.counterHints, pid, id, (meta?.round || ctx.state.links[id]?.round || 1) + 1);
  if (!wantsOutcome(ctx, meta, 'countered')) return;
  announce(ctx, t, 'outbound_countered', { meta, label: OUTCOMES.Countered.title, extra: { status: 'Countered', tracked: !!meta },
    holdUntil: ctx.settings.watchInbound && pid ? Date.now() + COUNTER_WAIT : 0 });
}

/* Mes envois encore sans issue connue : [id, partenaire, date], du plus recent au plus ancien. La page « Envoyes » n'en
 * montre que 100 ; une contre-offre peut repondre a un envoi plus ancien. */
const SENT_TO = 'sentTo', SENT_TO_CAP = 800, SENT_TO_AGE = 8 * 864e5;
let sentTo = null, sentToDirty = false;
const loadSentTo = async () => { sentTo ||= (await B.storage.local.get(SENT_TO))[SENT_TO] || []; };
function endSent(id) {
  const n = sentTo.length;
  sentTo = sentTo.filter(r => r[0] !== Number(id));
  if (sentTo.length !== n) sentToDirty = true;
}
function rememberSent(list) {
  const known = new Set(sentTo.map(r => r[0]));
  const add = list.filter(t => !known.has(Number(t.id)) && t.user?.id).map(t => [Number(t.id), Number(t.user.id), Date.parse(t.created) || Date.now()]);
  if (!add.length) return;
  sentTo = [...add, ...sentTo].filter(r => Date.now() - r[2] < SENT_TO_AGE).sort((a, b) => b[2] - a[2]).slice(0, SENT_TO_CAP);
  sentToDirty = true;
}
async function saveSentTo() {
  if (!sentToDirty) return;
  sentToDirty = false;
  await B.storage.local.set({ [SENT_TO]: sentTo });
}

/**
 * Ce trade recu repond-il a un de mes envois ? Roblox ne le dit pas. La liste des inactifs le montre souvent, mais elle est
 * classee par date de creation : un envoi de ce matin contre ce soir n'y est pas (29 dec. : 100 lignes = 4,8 h). On regarde
 * donc aussi mes envois a ce joueur qui ne sont plus ouverts, et on demande leur sort a Roblox.
 */
async function counterOf(ctx, pid) {
  const hint = takeHint(ctx.state.counterHints, pid, ctx.windowMs);
  if (hint) return hint;
  if (!ctx.openIds) return null;
  for (const [id, , at] of sentTo.filter(r => r[1] === Number(pid) && !ctx.openIds.has(r[0])).slice(0, 3)) {
    const detail = await within(api.getTrade(id), DETAIL_MS, null);
    // Sans reponse : un envoi assez recent pour etre sur la page et qui n'y est plus a bien pris fin.
    const status = detail ? normStatus(detail.status) : at >= ctx.oldestOpen ? 'Countered' : 'Open';
    if (OPEN_STATUSES.has(status)) continue;
    endSent(id);
    if (status !== 'Countered') continue;
    const round = (ctx.state.tracked[id]?.round || ctx.state.links[id]?.round || 1) + 1;
    delete ctx.state.tracked[id];
    return { fromOutbound: id, round };
  }
  return null;
}

/** 1) Onglet Inactive : erreurs Roblox, refus/expirations, detection des contres. */
async function stepInactive(ctx) {
  const r = await pollStream('inactive', ctx.streams, { pageLimit: PAGE_LIMIT });
  for (const t of r.all) endSent(t.id);
  if (r.seeded) return;

  for (const t of r.fresh) {
    const id = Number(t.id);
    // Un trade suivi qui reapparait ici a son sort ecrit dans la liste : on le
    // traite tout de suite, avec les regles du suivi, et on retire le suivi.
    // Le laisser au tracker coutait un detail de plus et, depuis que le meme
    // trade n'est plus redemande a chaque passage, jusqu'a dix minutes
    // d'attente avant de prevenir.
    const meta = ctx.state.tracked[id] || null;
    if (meta) delete ctx.state.tracked[id];

    const status = normStatus(t.status);
    const dir = directionOf(ctx.streams, id);
    const pid = t.user?.id;

    if (status === 'Countered') {
      if (dir === 'inbound') {
        // C'est MOI qui ai contre ce trade : mon nouveau trade envoye
        // apparaitra dans Outbound, il faudra le suivre.
        noteCounterByMe(ctx.state.myCounters, pid, id, ctx.state.links[id]?.round || 1);
      } else if (dir === 'outbound') {
        counteredByPartner(ctx, t, meta);
      } else {
        // Envoye puis contre avant d'avoir ete lu dans les envoyes : la reponse, elle, doit etre reconnue.
        noteCounterFromPartner(ctx.state.counterHints, pid, id, 2);
      }
      continue;
    }

    if (status === 'RejectedDueToError' || status === 'InterventionRequired') {
      if (!ctx.settings.watchRejectedError) continue;
      // Traduit morceau par morceau : la phrase collée n'existe pas dans le dictionnaire (restait en français).
      announce(ctx, t, 'trade_error', { extra: { status }, label: tr(OUTCOMES[status].title)
        + (dir === 'outbound' ? ' ' + tr('· trade envoyé') : dir === 'inbound' ? ' ' + tr('· trade reçu') : '') });
      continue;
    }

    // Declined / Expired sur un trade envoye : suivi a la main, auto-suivi ou
    // pas suivi du tout : chacun ses regles, une seule notification.
    if (dir === 'outbound' && ctx.settings.watchOutbound) {
      const info = OUTCOMES[status];
      if (!info) continue;
      if (!wantsOutcome(ctx, meta, info.opt)) continue;
      announce(ctx, t, info.kind, { meta, label: info.title, extra: { status, tracked: !!meta } });
    }
  }
}

/** 2) Onglet Outbound : auto-suivi des nouveaux envois + resolution des suivis. */
async function stepOutbound(ctx) {
  const r = await pollStream('outbound', ctx.streams, { pageLimit: PAGE_LIMIT });
  // Un envoi tout juste fait (afterSend) que Roblox ne liste pas encore reste affiché une minute.
  const listedIds = new Set(r.all.map(t => Number(t.id)));
  const justSent = (ctx.snapshot.outbound || []).filter(t => t.pending && !listedIds.has(Number(t.tradeId))
    && Date.now() - Date.parse(t.created || 0) < 60e3);
  ctx.snapshot.outbound = [...justSent, ...r.all.slice(0, SNAPSHOT_LIMIT).map(liteTrade)];
  // Le compteur 24 h : un envoi fait ailleurs (téléphone, autre PC) se voit ici ; une contre-offre faite ailleurs
  // y entre d'abord, puis en sort quelques lignes plus bas (liens `myCounters`). shortcut: un trade envoyé ailleurs
  // et refusé avant le passage suivant n'est pas compté ; lire aussi Inactive/Completed si ça manque.
  for (const t of r.all) noteSent(ctx.state, ctx.state.userId, t.id, Date.parse(t.created) || 0);
  // Les contre-offres déjà reliées à leur trade reçu (`links`) n'y restent pas, même comptées avant le 8 déc.
  for (const id of Object.keys(ctx.state.sentAt?.[ctx.state.userId] || {})) {
    if (ctx.state.links[id]?.counterTo) noteCounterSent(ctx.state, ctx.state.userId, id, ctx.state.sentAt[ctx.state.userId][id]);
  }
  ctx.openIds = listedIds;
  ctx.oldestOpen = r.all.length < PAGE_LIMIT ? 0 : Math.min(...r.all.map(t => Date.parse(t.created) || 0));
  rememberSent(r.all);

  // --- nouveaux trades envoyes ---
  if (!r.seeded && r.fresh.length) {
    // Un joueur « à envoyer plus tard » à qui on vient d'envoyer un trade sort de la liste.
    const sentTo = new Set(r.fresh.map(t => Number(t.user?.id)).filter(Boolean));
    // Lu et réécrit sous le verrou des réglages (state.js) : un joueur ajouté entre-temps sur un autre PC reste.
    await saveSettings((cur) => {
      const keep = cur.laterUsers.filter(u => !sentTo.has(Number(u.id)));
      return keep.length !== cur.laterUsers.length ? { laterUsers: keep } : null;
    });
  }
  if (!r.seeded) {
    for (const t of r.fresh) {
      const pid = t.user?.id;
      const mine = pid ? takeHint(ctx.state.myCounters, pid, ctx.windowMs) : null;
      if (mine) {
        ctx.state.links[t.id] = { counterTo: mine.fromInbound, round: (mine.round || 1) + 1, at: Date.now() };
        // Une contre-offre faite ailleurs (téléphone, autre PC) : reconnue ici, elle sort du compteur 24 h.
        noteCounterSent(ctx.state, ctx.state.userId, t.id, Date.parse(t.created) || Date.now());
      }
      const shouldTrack = ctx.settings.autoTrackOutbound || (mine && ctx.settings.autoTrackCounters);
      if (shouldTrack) {
        ctx.state.tracked[t.id] = {
          at: Date.now(), partner: t.user, auto: true,
          counterTo: mine ? mine.fromInbound : null,
          round: mine ? (mine.round || 1) + 1 : 1
        };
      }
    }
  }

}

/** 5) Trades suivis sortis de la page Outbound et absents des listes finies : leur sort se demande un par un. En dernier :
 *  ces details-la ne passent jamais devant un trade recu. */
async function stepTracked(ctx) {
  if (!ctx.openIds) return;
  const resolutions = await resolveTracked(ctx.state.tracked, ctx.openIds, id => api.getTrade(id));
  for (const res of resolutions) {
    const meta = res.meta || {};
    delete ctx.state.tracked[res.tradeId];
    endSent(res.tradeId);
    // Le trade va aussi apparaitre dans Completed / Inactive : on le marque
    // comme deja traite pour ne pas notifier deux fois le meme evenement.
    markSeen(ctx.streams, 'completed', [res.tradeId]);
    markSeen(ctx.streams, 'inactive', [res.tradeId]);

    const info = OUTCOMES[res.status];
    if (!info) continue;
    const t = { id: res.tradeId, user: meta.partner || null, status: res.status, created: res.detail?.created, expiration: res.detail?.expiration };
    if (res.status === 'Countered') counteredByPartner(ctx, t, meta);
    else announce(ctx, t, info.kind, { meta, label: info.title, mute: !wantsOutcome(ctx, meta, info.opt), extra: { status: res.status, tracked: true } });
  }
}

const INBOUND_COUNT_TTL = 2 * 60 * 1000;

/** 3) Onglet Inbound : nouveaux trades recus + rattachement des contre-offres. */
async function stepInbound(ctx) {
  const r = await pollStream('inbound', ctx.streams, { pageLimit: PAGE_LIMIT });
  ctx.snapshot.inbound = r.all.slice(0, SNAPSHOT_LIMIT).map(liteTrade);

  // Compteur exact sans appel supplementaire quand la page suffit. Au-dela,
  // le total ne se redemande que si la page a change, ou toutes les 2 min.
  const page = `${r.all.length}:${r.all[0]?.id}:${r.all[r.all.length - 1]?.id}`;
  if (r.all.length < PAGE_LIMIT) {
    ctx.state.inboundCount = r.all.length;
  } else if (page !== ctx.state.inboundPage || Date.now() - (ctx.state.inboundCountAt || 0) > INBOUND_COUNT_TTL) {
    ctx.state.inboundCount = await safe(() => api.getInboundCount(), ctx.state.inboundCount ?? r.all.length);
    ctx.state.inboundCountAt = Date.now();
  }
  ctx.state.inboundPage = page;

  if (r.seeded) return;

  const answers = await Promise.all(r.fresh.map(t => (t.user?.id ? counterOf(ctx, t.user.id) : null)));
  r.fresh.forEach((t, i) => {
    const hint = answers[i];
    if (!hint) return announce(ctx, t, 'inbound');
    const meta = { counterTo: hint.fromOutbound, round: hint.round || 2 };
    ctx.state.links[t.id] = { ...meta, at: Date.now() };
    ctx.answered.add(Number(hint.fromOutbound));
    announce(ctx, t, 'counter', { meta });
  });
}

let completedAt = 0;   // dernière lecture réussie de cette liste ; en mémoire : dans l'état, il serait réécrit à chaque passage
/** 4) Onglet Completed. */
async function stepCompleted(ctx) {
  // 1er déc. : Roblox trie cette liste par date de CRÉATION ; un trade créé il y a quelques jours et conclu
  // aujourd'hui pouvait être au-delà des 25 premiers, donc jamais vu ni compté. 100 : toujours un seul appel.
  const r = await pollStream('completed', ctx.streams, { pageLimit: 100 });
  ctx.snapshot.completed = r.all.slice(0, SNAPSHOT_LIMIT).map(liteTrade);
  // La contribution prend toute la page : un trade créé il y a des jours et conclu aujourd'hui est au-delà des 25 premiers.
  ctx.snapshot.completedIds = r.all.map(t => Number(t.id)).filter(Boolean);
  completedAt = Date.now();
  const sentIds = new Set(sentTo.map(x => x[0]));
  for (const t of r.all) endSent(t.id);
  if (r.seeded) return;
  // Un trade conclu ailleurs (accepté sur roblox.com, ou par le partenaire) change les deux inventaires : sans
  // ça, l'éditeur et l'envoi rapide proposaient pendant 3 min des objets déjà partis (Roblox refuse tout le trade).
  if (r.fresh.length) dropCollectibles(ctx.me?.id, ...r.fresh.map(t => t.user?.id));
  if (!ctx.settings.watchCompleted) return;   // lu pour la contribution seulement : ni alerte ni journal

  for (const t of r.fresh) {
    // Un trade que J'AI envoye et qui aboutit, c'est « ton trade a ete
    // accepte » : pas un simple « trade complete » : le titre, le son et le
    // point de vue (tu as recu / tu as donne) de la notification changent.
    const mine = directionOf(ctx.streams, t.id) === 'outbound' || sentIds.has(Number(t.id));
    // Meme raison qu'en Inactifs : la liste dit que c'est fini, le tracker n'a
    // plus a en demander le detail : et ne notifiera donc pas une seconde fois.
    delete ctx.state.tracked[t.id];
    announce(ctx, t, mine ? 'outbound_accepted' : 'completed', mine ? { label: OUTCOMES.Completed.title, extra: { status: 'Completed' } } : {});
  }
}

/* ============================ portefeuille ============================= */

const PORTFOLIO_TTL = 30 * 60 * 1000;   // profil + inventaire : 2 appels a Rolimon's, qui ne rescanne pas plus vite
const HISTORY_TTL = 3 * 60 * 60 * 1000; // la serie Rolimon's ne bouge qu'une fois par jour (page HTML)
const ITEM_HISTORY_TTL = 6 * 60 * 60 * 1000;   // historique d'un objet (page de 1,7 Mo)
const ITEM_HISTORY_CAP = 20;                   // objets dont l'historique reste en cache
const PLAYER_TTL = 30 * 60 * 1000;             // profil d'un joueur ouvert depuis sa fiche
const AD_PLAYER_TTL = 3600 * 1000;              // auteurs des trade ads Rolimon's (content/rolimons-ads.js)
const AD_PLAYER_CAP = 500;
const PLAYER_CAP = 30;                         // joueurs dont le profil reste en cache
const PROFILE_ITEMS = 60;                      // objets gardés pour l'aperçu d'inventaire d'un profil
const PLAYER_HISTORY_TTL = 6 * 60 * 60 * 1000; // courbe d'inventaire d'un joueur (page Rolimon's)
const PLAYER_HISTORY_CAP = 10;                 // joueurs dont la courbe reste en cache
const PLAYER_HISTORY_POINTS = 400;             // releves gardes par courbe
const PORTFOLIO_RETRY = 5 * 60 * 1000;         // apres un echec, sans attendre la fraicheur complete

/**
 * Les chiffres du compte : ceux de Rolimon's avec la liste des objets, et la
 * serie historique. Deux cadences differentes, d'ou deux gardes de
 * fraicheur : reconstruire tout ca a chaque verification (toutes les 30 s)
 * serait une attaque en regle sur les API de Rolimon's depuis l'IP du joueur.
 */
async function refreshPortfolio(state, settings, cat, { force = false } = {}) {
  const now = Date.now();
  // Releve ecrit avant 2.14 (`rawV` a cote du chiffre corrige des visages) :
  // on le remplace au premier passage plutot que d'afficher 10 min de plus
  // une correction que Rolimon's a rendue inutile.
  if (state.portfolioLast && 'rawV' in state.portfolioLast) force = true;

  if (force || now - (state.portfolioAt || 0) > PORTFOLIO_TTL) {
    const report = await safe(() => buildPortfolio(state.userId, cat, { own: true }), null);

    if (report?.rolimons || report?.estimated) {
      // Total estime (profil injoignable) : affiche, mais le profil est
      // redemande dans 5 min plutot que 30 ; le rang connu reste en place.
      // Pareil pour un compte jamais scanne : notre lecture vient de lancer son
      // scan chez Rolimon's, le vrai chiffre est la dans la minute. Un total
      // tire de l'inventaire Roblox (`own` : prive, inconnu, scan a 0), lui, ne
      // changera pas de sitot : cadence normale.
      const scanning = !!report.rolimons && !report.rolimons.scannedAt && !report.private;
      state.portfolioAt = scanning || (report.estimated && !report.own) ? now - PORTFOLIO_TTL + PORTFOLIO_RETRY : now;
      state.portfolioPrivate = report.private;
      if (!report.estimated) state.portfolioRank = report.rank;
      state.portfolioLast = { v: report.value, r: report.rap, at: report.at };
      const keys = portfolioThumbKeys(report);
      if (keys.length) {
        const urls = await safe(() => resolveThumbs(keys), []);
        attachPortfolioThumbs(report, urls || []);
      }
      await savePortfolioReport(report);
    } else {
      // Profil injoignable : nouvel essai dans 5 min. Sans repere, chaque
      // passage relancerait les appels a Rolimon's.
      state.portfolioAt = now - PORTFOLIO_TTL + PORTFOLIO_RETRY;
    }
    if (report?.chartScannedAt) state.chartScannedAt = report.chartScannedAt;
  }

  // L'historique est une page HTML, pas une API : on l'economise. Rolimon's
  // n'y ajoute qu'un releve par jour ; tant que son dernier releve connu est
  // deja dans la serie gardee, relire la page ne rapporterait rien.
  const due = force || now - (state.historyFetchedAt || 0) > HISTORY_TTL;
  const upToDate = !force && state.chartScannedAt && state.historyLastAt >= state.chartScannedAt;
  if (due && !upToDate) {
    const points = await safe(() => api.getPlayerHistory(state.userId), null);
    if (points?.length) {
      state.historyFetchedAt = now;
      state.historyFails = 0;
      state.historyLastAt = points[points.length - 1].at;
      state.collectibles = points[points.length - 1].n;
      await savePortfolio(points);
    } else {
      // Page sans courbe : au prochain terme normal, la redemander plus tot ne
      // la remplirait pas. Page injoignable : nouvel essai dans 5 min, puis le
      // double a chaque echec de suite (10, 20, 40 min… jusqu'au terme normal) :
      // pour un joueur que Rolimon's ne connait pas, elle etait relue toutes les
      // 5 min sans fin.
      if (points) state.historyFetchedAt = now;
      else {
        state.historyFails = (state.historyFails || 0) + 1;
        state.historyFetchedAt = now - HISTORY_TTL + Math.min(HISTORY_TTL, PORTFOLIO_RETRY * 2 ** (state.historyFails - 1));
      }
    }
  }
}

/* ====================== reevaluation des objets ======================= */

/**
 * Croise les revisions de cote avec ce que le joueur possede (revalue.js).
 *
 * `state.revalSince` joue le role de la photo initiale des flux : au premier passage actif, il prend
 * l'heure courante sans rien notifier. Sinon, activer l'option ferait tomber d'un coup 7 jours de revisions.
 * Option coupee : 0, pas l'heure courante, qui changeait l'etat (et le faisait reecrire) a chaque passage.
 */
async function stepRevaluations(ctx) {
  const { settings, state } = ctx;
  const active = settings.revalAlerts && settings.useRolimons && settings.trackPortfolio;
  if (!active) { state.revalSince = 0; return; }
  if (!state.revalSince) {
    state.revalSince = Date.now();
    return;
  }

  // Rien de plus recent que le repere : inutile de relire le rapport du
  // portefeuille, ce qui arriverait sinon toutes les 30 s pour rien.
  const changes = ctx.cat?.changes || {};
  if (newestRevision(changes) <= state.revalSince) return;

  // Sans inventaire connu pour CE compte, on ne sait rien : le repere reste en
  // place, et rien n'est perdu pour le passage suivant.
  const report = await getPortfolioReport();
  if (!report?.holdings || Number(report.userId) !== Number(state.userId)) return;

  const { hits, latest } = detectRevaluations(changes, report.holdings, ctx.cat, {
    since: state.revalSince,
    minPct: Math.max(3, Number(settings.revalMinPercent) || 10)
  });
  state.revalSince = latest;
  if (!hits.length) return;

  ctx.events.push({ kind: 'revalued', hits });
  const at = Date.now();
  for (const h of hits) {
    ctx.history.push({
      at, kind: 'revalued', name: h.name, key: h.key,
      from: h.from, to: h.to, pct: h.pct, count: h.count, delta: h.delta,
      notified: true
    });
  }
}

/* =============================== tick ================================== */

/**
 * Changement de compte : on repart d'une photo vierge, sans notifier. Les
 * flux effaces se reprennent en silence au passage suivant (`seeded`).
 */
async function forgetAccount(state, streams) {
  for (const k of Object.keys(streams)) delete streams[k];
  state.tracked = {}; state.counterHints = {}; state.myCounters = {}; state.links = {};
  sentTo = []; sentToDirty = true;
  await clearAlerts();
  await B.storage.local.set({ portfolio: [], portfolioReport: null });
  state.portfolioAt = 0; state.historyFetchedAt = 0; state.historyFails = 0; state.historyLastAt = 0; state.chartScannedAt = 0;
  state.portfolioLast = null; state.portfolioRank = 0; state.collectibles = 0;
  state.revalSince = 0;
  state.inboundCount = 0; state.inboundPage = ''; state.inboundCountAt = 0;
  await resetCards();
  await clearThumbs();
}

const ACCOUNTS_CAP = 8;   // comptes retenus pour le menu du popup

/**
 * Le compte connecte, et la liste des comptes deja vus sur ce navigateur :
 * le menu du popup les propose (pseudo, portrait), sans jamais garder de
 * cookie ni de jeton : la bascule elle-meme se fait sur roblox.com.
 */
async function setIdentity(state, me) {
  state.userId = me.id;
  state.userName = me.displayName || me.name;
  state.userLogin = me.name || state.userLogin || '';
  const prev = (state.accounts || []).find(a => Number(a.id) === Number(me.id));
  // Identite gardee en memoire : rien de neuf a apprendre, sauf au premier passage.
  if (me.cached && prev) return;
  // Relue avec l'identité (toutes les 15 min) : gardée en mémoire, la photo ne changeait plus tant que le worker vivait.
  const avatar = (await safe(() => api.getUserHeadshots([me.id], true), {}))[me.id] || prev?.avatar || null;
  state.userAvatar = avatar;
  const entry = { id: Number(me.id), name: state.userLogin, displayName: me.displayName || me.name || '', avatar, at: Date.now() };
  state.accounts = [entry, ...(state.accounts || []).filter(a => Number(a.id) !== Number(me.id))].slice(0, ACCOUNTS_CAP);
}

/**
 * Les photos des comptes du menu, en une requête : à l'ouverture du popup (5 min au moins entre deux) et juste après un
 * changement d'avatar. Les liens de Roblox expirent : les autres comptes finissaient sans image.
 */
let avatarsAt = 0;
async function refreshAvatars(force = false) {
  if (!force && Date.now() - avatarsAt < 5 * 60e3) return;
  const st = await getState();
  const ids = [...new Set([st.userId, ...(st.accounts || []).map(a => a.id)].map(Number).filter(Boolean))];
  if (!ids.length) return;
  avatarsAt = Date.now();
  const got = await safe(() => api.getUserHeadshots(ids, true), {});
  const same = (got[st.userId] || st.userAvatar) === st.userAvatar && (st.accounts || []).every(a => (got[a.id] || a.avatar) === a.avatar);
  if (same) return;
  await editStore((s) => {
    if (got[s.userId]) s.userAvatar = got[s.userId];
    s.accounts = (s.accounts || []).map(a => (got[a.id] ? { ...a, avatar: got[a.id] } : a));
  });
}
/** L'avatar vient de changer : Roblox met quelques secondes à redessiner la photo, on la relit jusqu'à la nouvelle. */
let avatarRun = 0;
async function avatarChanged() {
  const run = ++avatarRun, before = (await getState()).userAvatar;
  for (const s of [2, 5, 12]) {
    await sleep(s * 1000);
    if (run !== avatarRun) return;               // encore un changement : son propre suivi prend la suite
    await refreshAvatars(true);
    if ((await getState()).userAvatar !== before) return;
  }
}

/** Apres un changement de compte : photo silencieuse des flux sans attendre la cadence. */
let reseedTimer = null;
function reseedSoon() {
  clearTimeout(reseedTimer);
  reseedTimer = setTimeout(() => tick('account'), 3500);
}

async function getMe(state) {
  if (state.userId && Date.now() - (state.meCheckedAt || 0) < ME_TTL) {
    return { id: state.userId, name: state.userLogin || state.userName, displayName: state.userName, cached: true };
  }
  const me = await api.getAuthenticatedUser();
  state.meCheckedAt = Date.now();
  return me;
}

/* ======================= ecritures concurrentes ======================== */

/**
 * UN PASSAGE TIENT SA COPIE PLUSIEURS SECONDES.
 *
 * La verification lit `state` et `streams` au debut, travaille (appels reseau,
 * notifications), puis les reecrit. Un refus, un suivi ou une remise a zero
 * demandes entre-temps depuis le popup etaient ecrases par cette ecriture :
 * le suivi disparaissait, et un trade refuse depuis RoNote pouvait revenir en
 * alerte.
 *
 * Toute modification venue d'un message passe donc par `editStore` : appliquee
 * tout de suite au stockage et, si un passage tient sa copie, notee pour qu'il
 * la rejoue avant d'ecrire. Les lectures et ecritures des deux cotes passent
 * par la meme file : aucune ne s'intercale au milieu d'une autre.
 */
const storeQueue = serialQueue();
let tickHolds = false;   // un passage a lu state/streams et va les ecrire
const lateEdits = [];    // modifications a rejouer sur sa copie

/** @param edit (state, streams, replay) => void : doit pouvoir etre rejouee */
function editStore(edit) {
  return storeQueue(async () => {
    const [state, streams] = await Promise.all([getState(), getStreams()]);
    edit(state, streams, false);
    if (tickHolds) lateEdits.push(edit);
    await setState(state);
    await saveStreams(streams);
    return state;
  });
}

/** Lecture du passage : a partir d'ici, les modifications lui seront rejouees. */
function holdStore() {
  return storeQueue(async () => {
    const got = await Promise.all([getState(), getStreams()]);
    lateEdits.length = 0;
    tickHolds = true;
    return got;
  });
}

/** Ecriture du passage, apres avoir rejoue ce qui a change pendant qu'il travaillait. */
function commitStore(state, streams, { writeStreams = true } = {}) {
  return storeQueue(async () => {
    for (const edit of lateEdits.splice(0)) edit(state, streams, true);
    await setState(state);
    if (writeStreams) await saveStreams(streams);
  });
}

function releaseStore() {
  tickHolds = false;
  lateEdits.length = 0;
}

/** Ce que refreshPortfolio ecrit dans `state`. */
const PORTFOLIO_FIELDS = ['portfolioAt', 'portfolioPrivate', 'portfolioRank', 'portfolioLast',
  'historyFetchedAt', 'historyFails', 'historyLastAt', 'chartScannedAt', 'collectibles'];
const portfolioSig = (state) => JSON.stringify(PORTFOLIO_FIELDS.map(k => state[k] ?? null));

async function tick(reason = 'manual') {
  // Le verrou est horodate : un cycle qui n'en finit pas (appel reseau qui ne
  // repond jamais, worker suspendu en plein vol) ne doit pas bloquer tous les
  // suivants jusqu'au redemarrage du navigateur. Au-dela de TICK_STALE_MS, on
  // le considere perdu et on repart.
  if (runningSince && Date.now() - runningSince < TICK_STALE_MS) return;
  runningSince = Date.now();
  let settings = null, after = null;
  try {
    settings = await getSettings();
    await useLang(settings.lang);
    if (!settings.enabled) return;

    const [state, streams] = await holdStore();

    // Le reveil du worker et l'alarme peuvent se declencher coup sur coup.
    if (reason !== 'manual' && state.lastPollAt && Date.now() - state.lastPollAt < 3000) return;
    // Un reveil n'est pas un rendez-vous : le jeton envoye par un onglet Roblox
    // reveille le worker bien plus souvent que la cadence choisie. L'alarme,
    // elle, reste a l'heure.
    const cadence = (Number(settings.pollSeconds) || 30) * 1000;
    if (reason === 'boot' && state.lastPollAt && Date.now() - state.lastPollAt < cadence * 0.8) return;
    state.lastPollAt = Date.now();

    // Un clic sur « verifier maintenant » passe outre une pause ordinaire :
    // c'est tout l'interet du bouton. Mais pas outre une limite de debit :     // relancer un cycle complet pendant qu'elle court ne fait que la
    // prolonger, et c'est le reflexe naturel devant le point rouge.
    if (state.backoffUntil && Date.now() < state.backoffUntil
        && (reason !== 'manual' || state.backoffWhy === 'rate')) {
      await commitStore(state, streams, { writeStreams: false });
      return;
    }

    let me;
    try {
      me = await getMe(state);
    } catch (e) {
      state.meCheckedAt = 0;
      await handleError(e, state, streams, settings);
      return;
    }

    if (state.userId && Number(state.userId) !== Number(me.id)) await forgetAccount(state, streams);
    await setIdentity(state, me);
    state.lastError = null;
    state.backoffUntil = 0;
    state.backoffWhy = '';

    const windowMs = Math.max(1, Number(settings.counterWindowMinutes) || 90) * 60000;
    purgeHints(state.counterHints, windowMs);
    purgeHints(state.myCounters, windowMs);

    const ctx = {
      settings, state, streams, me, windowMs,
      // Rolimon's lent ou en panne : la table gardée sert, une alerte ne l'attend pas.
      cat: await within(getCatalog(settings), 2000, null) || await getCatalog(settings, { fast: true }),
      events: [],          // réévaluations
      history: [],
      alerts: [],          // trades à annoncer (alerts.js)
      answered: new Set(), // mes envois dont la contre-offre vient d'arriver
      openIds: null,
      snapshot: { ...(state.snapshot || {}), at: Date.now() }
    };

    // L'ordre compte : Inactive alimente les indices de contre-offre que
    // Outbound puis Inbound consomment dans le meme passage.
    await loadSentTo();
    const steps = [
      [settings.watchOutbound || settings.watchRejectedError, stepInactive, 'inactive'],
      [settings.watchOutbound, stepOutbound, 'outbound'],
      [settings.watchInbound, stepInbound, 'inbound'],
      [settings.watchCompleted || settings.neuronalShare, stepCompleted, 'completed'],   // un contributeur dit tous ses trades, même sans alerte
      [settings.watchOutbound, stepTracked, 'tracked']
    ];
    // Les quatre listes à chaque passage, même à 5 s : elles se lisent ensemble ou se contredisent, et Roblox accepte
    // 500 lectures par minute (mesuré le 25 déc.).
    let failed = false;
    for (const [enabled, step, kind] of steps) {
      if (!enabled) continue;
      // Si l'etape echoue APRES avoir lu sa page, les trades qu'elle venait de
      // decouvrir etaient deja marques « vus » : jamais notifies, sans un mot.
      // On remet le flux dans l'etat d'avant et on oublie ce que l'etape avait
      // commence a produire : le prochain passage reprendra tout proprement.
      const before = streams[kind];
      const nAlerts = ctx.alerts.length;
      try { await step(ctx); }
      catch (e) {
        failed = true;
        if (before) streams[kind] = before; else delete streams[kind];
        ctx.alerts.length = nAlerts;
        await handleError(e, state, streams, settings);
        // Limite de debit : les etapes suivantes appelleraient la meme API,
        // chacune avec son attente, et la prolongeraient.
        if (e instanceof ApiError && e.isRate) break;
      }
    }
    if (!failed) { state.rateHits = 0; state.netHits = 0; }

    // UN AUTRE COMPTE, MEME NAVIGATEUR. L'identite n'est redemandee que toutes
    // les 15 min : entre-temps, un changement de compte sur roblox.com faisait
    // lire les listes du NOUVEAU compte avec les ids deja vus de l'ANCIEN :     // chaque trade y passait pour neuf, et partait en notification. Avant de
    // prevenir de quoi que ce soit avec une identite gardee en memoire, on la
    // reverifie (un appel, seulement quand il y a du neuf). Si le compte a
    // change, rien n'est notifie : les flux repartent d'une photo silencieuse.
    if (me.cached && (ctx.alerts.length)) {
      const real = await safe(() => api.getAuthenticatedUser(), null);
      if (real?.id) state.meCheckedAt = Date.now();
      if (real?.id && Number(real.id) !== Number(me.id)) {
        await forgetAccount(state, streams);
        await setIdentity(state, real);
        state.snapshot = { inbound: [], completed: [], outbound: [], at: 0 };
        await commitStore(state, streams);
        await setBadge(0, settings, false);
        reseedSoon();
        return;
      }
    }

    // Objets possedes reevalues depuis le dernier passage. L'inventaire vient
    // du rafraichissement precedent du portefeuille (10 min au plus) : il
    // change rarement plus vite, et on n'attend pas Rolimon's pour notifier.
    await stepRevaluations(ctx);

    await emit(ctx);

    // Menage des liens de negociation trop anciens.
    const links = Object.entries(state.links || {}).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, LINKS_CAP);
    state.links = Object.fromEntries(links);

    // CE QUI PRESSE D'ABORD. Le journal et l'etat sont ecrits ICI, avant le
    // portefeuille : celui-ci coute quatre appels a Rolimon's et une page HTML,
    // soit plusieurs secondes pendant lesquelles un evenement deja notifie
    // n'apparaissait pas encore dans le journal du popup. Le popup, lui, ecoute
    // l'ecriture (storage.onChanged) : l'entree s'affiche a l'instant.
    state.snapshot = ctx.snapshot;
    state.valueStale = !!ctx.cat?.stale;
    state.valueTs = ctx.cat?.ts || 0;
    state.valueCount = ctx.cat?.count ?? 0;
    state.ruCount = ctx.cat?.ruCount ?? 0;
    state.ruError = ctx.cat?.ruError || '';
    state.lastOkAt = Date.now();
    if (ctx.history.length) await pushHistory(ctx.history.reverse(), settings.historyLimit);
    // La file d'abord, les « déjà vus » ensuite : coupé entre les deux, le worker retrouve l'alerte au lieu de l'oublier.
    await dropCountered(ctx.answered);
    await queueAlerts(ctx.alerts.filter(a => !(a.kind === 'outbound_countered' && ctx.answered.has(a.t.id))));
    await saveSentTo();
    await commitStore(state, streams);
    lookAgain = ctx.alerts.some(a => a.holdUntil && !ctx.answered.has(a.t.id)) || (heldUntil > Date.now());
    await setBadge(state.inboundCount, settings, !!state.lastError);   // une étape a échoué (429, réseau) : le « ! » reste

    after = async () => {
      // Déjà affichée : la contre-offre dit la même chose, en mieux.
      for (const id of ctx.answered) await safe(() => B.notifications.clear(alertId('outbound_countered', id)));
      await deliver();
      await chores(ctx);
    };
  } catch (e) {
    console.error('[RoNote] tick:', e);
  } finally {
    releaseStore();
    runningSince = 0;
    if (settings) scheduleSoftTick(settings);
  }
  // La verification suivante n'attend pas ce qui suit : Rolimon's ou les messages mettaient parfois plus de temps que
  // la cadence, et un trade recu pendant ce temps attendait la fin (28 dec.).
  if (after) await after();
}

let choresSince = 0;
/** Ce qui ne presse pas, apres chaque verification : un seul a la fois. */
async function chores({ settings, state, streams, me, cat }) {
  if (choresSince && Date.now() - choresSince < TICK_STALE_MS) return;
  const mine = choresSince = Date.now();
  try {
    // Contribution au réseau Neuronal (option), en premier : un trade conclu doit arriver avant que le bot de Neuronal
    // ne le cherche lui-même, donc sans attendre Rolimon's. Rien que du déjà lu, voir neuronal.js.
    if (settings.neuronalShare) {
      await safe(() => shareWithNeuronal({
        // Inventaire prive : son total (calcule ici depuis l'inventaire Roblox) ne sort pas du navigateur.
        settings, me, portfolio: state.portfolioPrivate ? null : state.portfolioLast, detailOf: cachedDetail,
        fetchDetail: (id) => api.getTrade(id),   // 2 par passage au plus, une fois par trade
        completed: state.snapshot?.completedIds || (state.snapshot?.completed || []).map(t => t.tradeId),
        completedAt
      }));
    }
    // Portefeuille : chiffres du moment, liste des objets, historique Rolimon's.
    // Une autre verification a pu ecrire l'etat entre-temps : on n'y pose que les champs du portefeuille.
    if (settings.useRolimons && settings.trackPortfolio) {
      const before = portfolioSig(state);
      await refreshPortfolio(state, settings, cat);
      if (portfolioSig(state) !== before) await editStore((s) => {
        if (Number(s.userId) === Number(state.userId)) for (const k of PORTFOLIO_FIELDS) if (state[k] !== undefined) s[k] = state[k];
      });
    }
    await saveDetailCache();
    // Le compteur d'envois : une seule fois par compte, les jours d'avant (le début de la fenêtre de Roblox en dépend).
    if (settings.watchOutbound && !state.sentRead?.[me.id]) {
      const past = await safe(() => readPastSends(streams.outbound), null);
      if (past) await editStore((s) => { if (Number(s.userId) === Number(me.id)) addPastSends(s, me.id, past); });
    }
    if (settings.neuronalShare) await safe(() => shareInventories({ settings, me }));   // inventaires d'autres joueurs déjà lus : toutes les 5 min au plus
    await flushThumbs({ force: true });
    await refreshLuckyCat(settings);
    await safe(() => checkWatchlist(settings));     // watchlist : une requête catalogue toutes les 2 min au plus
    // Messages privés Roblox : une requête par passage, toutes les 15 s au plus en mode rapide.
    if ((Number(settings.pollSeconds) || 30) >= 10 || Date.now() - lastMessagesAt >= FAST_OTHERS_MS) {
      lastMessagesAt = Date.now();
      await safe(() => checkMessages(settings, me.id));
    }
    // Ventes : une requête par minute au plus. Un item parti n'est plus à proposer dans l'éditeur.
    if (await safe(() => checkSales(settings, me.id, cat), false)) dropCollectibles(me.id);
    // Deals Rolimon's sous mes critères (option) : en direct avec RoNote premium Deals.
    if (settings.dealAlerts) await safe(async () => checkDealAlerts(settings, cat, await premiumHas('roli_deals')));
    else await safe(() => checkDealAlerts(settings));
  } catch (e) {
    console.error('[RoNote] chores:', e);
  } finally { if (choresSince === mine) choresSince = 0; }
}

/**
 * Le Lucky Cat de Rolimon's change d'exemplaire toutes les 4 a 24 h : la page
 * est relue au plus toutes les 30 min, et le resultat range sous `luckyCat`,
 * ou le popup et les pages Roblox le lisent directement. Un echec garde le
 * dernier tirage connu ; au-dela d'un jour, il ne vaut plus rien.
 */
const LUCKY_TTL = 30 * 60 * 1000;   // page HTML ; le chat change toutes les 4 à 24 h
const LUCKY_MAX_AGE = 24 * 60 * 60 * 1000;
let luckyAsking = null;
async function refreshLuckyCat(settings) {
  if (!settings.useRolimons || settings.showLuckyCat === false) return null;
  const { luckyCat } = await B.storage.local.get('luckyCat');
  const fresh = luckyCat?.checkedAt && Date.now() - luckyCat.checkedAt < LUCKY_TTL;
  if (fresh) return luckyCat;
  luckyAsking = luckyAsking || (async () => {
    try {
      const cat = await api.getLuckyCat();
      const next = { ...cat, checkedAt: Date.now(), at: Date.now() };
      await B.storage.local.set({ luckyCat: next });
      return next;
    } catch (e) {
      console.warn('[RoNote] Lucky Cat:', e?.message || e);
      const kept = luckyCat?.at && Date.now() - luckyCat.at < LUCKY_MAX_AGE ? luckyCat : null;
      // Pas de nouvel essai avant le delai normal, meme en cas d'echec.
      const next = kept ? { ...kept, checkedAt: Date.now() } : { checkedAt: Date.now() };
      await B.storage.local.set({ luckyCat: next });
      return next;
    } finally { luckyAsking = null; }
  })();
  return luckyAsking;
}

/* ===================== un trade envoyé, tout de suite ===================== */

/**
 * 26 nov. : un trade envoyé (depuis RoNote ou depuis roblox.com) n'apparaissait dans « Envoyés » qu'à la
 * vérification suivante, jusqu'à 30 s plus tard. Il y entre maintenant à l'instant (ligne provisoire, que
 * le popup complète par `ronote:hydrate`), puis une vérification part 1,5 s après, le temps que Roblox
 * l'inscrive dans sa liste, et une seconde à +6 s s'il n'y est pas encore. Deux lectures au plus par
 * envoi : rien de plus que si l'utilisateur cliquait « vérifier ».
 */
const sentFollow = new Set();

/**
 * La carte d'un trade qu'on vient d'envoyer, faite de ce qu'on a envoyé (items, Robux, partenaire) :
 * mise en cache comme une carte lue chez Roblox (makeCard), elle s'affiche sans attendre que Roblox
 * serve le détail d'un trade tout neuf (souvent quelques secondes, parfois une erreur).
 */
async function sentCard(tradeId, myId, msg) {
  if (!Array.isArray(msg.giveItems) && !Array.isArray(msg.getItems)) return null;
  const items = (list) => (Array.isArray(list) ? list : []).slice(0, 8).map(i => ({
    id: i.uaid || null, serialNumber: i.serial ?? null, name: i.name || '',
    ...(Number(i.bundleId) ? { bundleId: Number(i.bundleId) } : { assetId: Number(i.legacyAssetId) || Number(i.assetId) || 0 })
  }));
  const settings = await getSettings();
  const partner = { id: Number(msg.partnerId), name: msg.partner || '', displayName: msg.partner || '' };
  const raw = {
    id: Number(tradeId), status: 'Open', created: new Date().toISOString(), user: partner,
    offers: [
      { user: { id: Number(myId) }, robux: Number(msg.giveRobux) || 0, userAssets: items(msg.giveItems) },
      { user: partner, robux: Number(msg.getRobux) || 0, userAssets: items(msg.getItems) }
    ]
  };
  const card = await safeCard(async () => makeCard(api.normalizeTradeDetail(raw), 'outbound', myId, await getCatalog(settings), settings), null);
  if (card) saveDetailCacheSoon();       // le popup rouvert plus tard la retrouve aussi
  return card;
}

async function afterSend(tradeId, partner = null, counter = false) {
  const id = Number(tradeId);
  if (!id) return null;
  // Pas marqué « vu » : le passage suivant doit le voir NOUVEAU pour le lier à la contre-offre (myCounters)
  // et le suivre (autoTrackCounters / autoTrackOutbound). Un nouvel envoi ne déclenche aucune alerte.
  const state = await editStore((st) => {
    if (counter) noteCounterSent(st, st.userId, id); else noteSent(st, st.userId, id);
    st.snapshot ||= { inbound: [], completed: [], outbound: [], at: 0 };
    const list = Array.isArray(st.snapshot.outbound) ? st.snapshot.outbound : [];
    if (!list.some(t => Number(t.tradeId) === id)) {
      st.snapshot.outbound = [{ tradeId: id, partner: partner?.id ? { id: Number(partner.id), name: partner.name || '', displayName: partner.displayName || partner.name || '' } : null,
        created: new Date().toISOString(), expiration: null, status: 'Open', pending: true }, ...list];
    }
  });
  if (sentFollow.has(id)) return state;
  sentFollow.add(id);
  const listed = async () => ((await getState()).snapshot?.outbound || []).some(t => Number(t.tradeId) === id && !t.pending);
  setTimeout(async () => {
    await safe(() => tick('manual'));
    if (!await safe(listed, true)) setTimeout(() => { safe(() => tick('manual')); sentFollow.delete(id); }, 6000);
    else sentFollow.delete(id);
  }, 1500);
  return state;
}

/* ======================= synchro entre appareils ======================= */

/** Synchro des réglages (sync.js) ; ceux venus d'un autre appareil sont appliqués comme après un import. */
async function syncFromCloud() {
  const settings = await syncNow(cleanSettings);
  if (!settings) return;
  await useLang(settings.lang);
  await configureAlarm(settings);
  await applySidePanel(settings);
  await safe(() => syncAdFree(settings));
  await setBadge((await getState()).inboundCount, settings, false);
}

// Les réglages d'un autre appareil arrivent clé par clé : on attend qu'ils soient tous là (300 ms de calme).
let syncInTimer = null;
B.storage.onChanged?.addListener(async (changes, areaName) => {
  if (areaName === 'local' && changes.settings?.newValue) wearIcon(changes.settings.newValue.uiTheme);
  if (isSettingsChange(changes, areaName)) {
    clearTimeout(syncInTimer);
    syncInTimer = setTimeout(() => { safe(syncFromCloud); }, 300);
  }
  for (const id of await safe(() => closedElsewhere(changes, areaName), [])) {
    await safe(() => B.notifications.clear(id));
  }
});

const notifIdOf = (card) => alertId(card.kind, card.tradeId);

/* ====================== affichage des alertes de trade ====================== */

const DETAIL_MS = 2500;        // au-delà, l'alerte part sans son détail, qui la complète ensuite
const NUMBERS_MS = 15e3;       // … sauf si un filtre a besoin des chiffres pour décider
const COMPLETE_MS = 90e3;      // on cherche encore le détail d'une alerte déjà montrée
const showing = serialQueue();
let deliverTimer = null, heldUntil = 0;

const needsNumbers = (s) => !!(s.onlyWins || s.ignoreProjected || s.minTheirValue > 0 || s.minGainValue > 0);

/** Montre ce que la file contient. Une seule à la fois ; le reste (détail en retard, contre-offre attendue) se représente seul. */
const deliver = () => showing(showAlerts).catch(e => console.error('[RoNote] deliver:', e));

async function showAlerts() {
  const all = await waitingAlerts();
  if (!all.length) { heldUntil = 0; return; }
  const [settings, state] = await Promise.all([getSettings(), getState()]);
  await useLang(settings.lang);
  const uid = Number(state.userId), now = Date.now();
  heldUntil = Math.max(0, ...all.map(a => a.holdUntil || 0));
  const settled = all.filter(a => a.uid !== uid).map(a => a.id);   // un autre compte : plus rien à dire
  const due = all.filter(a => a.uid === uid && !(a.holdUntil > now) && !(a.nextAt > now));
  const cat = due.length ? await getCatalog(settings, { fast: true }) : null;
  const cards = await Promise.all(due.map(a => within(
    buildCard(a.t.id, a.kind, uid, cat, settings, { hint: liteTrade(a.t) }), DETAIL_MS, null)));

  const events = [], history = [], changed = {};
  for (const [i, a] of due.entries()) {
    const late = Date.now() - a.at;
    const again = () => { changed[a.id] = { ...changed[a.id], tries: (a.tries || 0) + 1, nextAt: Date.now() + 2000 * 2 ** Math.min(4, a.tries || 0) }; };
    const received = a.kind === 'inbound' || a.kind === 'counter';
    if (!cards[i] && !a.shown && received && needsNumbers(settings) && late < NUMBERS_MS) { again(); continue; }
    const card = Object.assign(cards[i] || stubCard(a.t, a.kind), { kind: a.kind, counterTo: a.counterTo, round: a.round });
    if (a.label) card.statusLabel = a.label;
    const check = received && !a.shown ? passesFilters(card, settings) : { ok: true };
    if (a.shown) { if (cards[i]) await notifyTrade(card, settings, { update: true }); }
    else if (check.ok && !a.mute) events.push(card);
    // Sans détail, l'alerte est montrée quand même, puis complétée : la ligne du journal attend les chiffres.
    if (!cards[i] && check.ok && !a.mute && late < COMPLETE_MS) { changed[a.id] = { shown: true }; again(); continue; }
    history.push(record(uid, card, { ...a.extra, ...(received && !a.shown ? { notified: check.ok, skipped: check.ok ? null : check.why, note: check.note ?? null } : {}) }));
    settled.push(a.id);
    // Conclu : « nouveau trade reçu », encore affichée, ne mène plus à rien.
    if (a.kind === 'completed') for (const k of ['inbound', 'counter']) await safe(() => B.notifications.clear(alertId(k, a.t.id)));
  }
  await emit({ events, settings });
  if (history.length) await pushHistory(history.reverse(), settings.historyLimit);
  await settleAlerts(settled, changed);

  const next = Math.min(...Object.values(changed).map(c => c.nextAt), ...all.map(a => (a.holdUntil > now ? a.holdUntil : a.nextAt > now ? a.nextAt : Infinity)));
  clearTimeout(deliverTimer);
  if (Number.isFinite(next)) deliverTimer = setTimeout(deliver, Math.max(200, next - Date.now()));
}

/** Envoi groupe : au-dela du plafond, une notification resume par type. */
async function emit(ctx) {
  if (!ctx.events.length) return;
  // Deja montre par un autre de mes appareils : affiche ici aussi (personne n'est peut-etre devant l'autre), mais sans le
  // son. Deja ferme ou clique la-bas : c'est lu, rien ici.
  const elsewhere = await safe(() => notifiedElsewhere(ctx.settings), new Map());
  const events = ctx.events.filter(c => !c.tradeId || !elsewhere.get(notifIdOf(c)));
  if (!events.length) return;
  const loud = events.filter(c => !c.tradeId || !elsewhere.has(notifIdOf(c)));
  await safe(() => shareNotifs(events.filter(c => c.tradeId).map(notifIdOf), ctx.settings));
  // Le son part tout de suite, en parallele des notifications : il n'attend
  // ni le telechargement d'un portrait ni l'ecriture de l'etat. Pas de son
  // pendant les heures silencieuses, meme si les notifications restent.
  const sound = inQuietHours(ctx.settings.quietHours)
    ? null
    : playSoundsFor(loud, ctx.settings).catch(() => 0);
  warmIcons(events);
  const max = Math.max(1, ctx.settings.maxNotificationsPerPoll || 5);
  const byKind = new Map();
  for (const card of events) {
    if (!byKind.has(card.kind)) byKind.set(card.kind, []);
    byKind.get(card.kind).push(card);
  }
  for (const [kind, cards] of byKind) {
    // Une reevaluation porte deja tous ses objets : sa propre notification.
    if (kind === 'revalued') {
      for (const c of cards) await notifyRevaluations(c.hits, ctx.settings);
      continue;
    }
    if (cards.length > max) {
      for (const c of cards.slice(-max)) await notifyTrade(c, ctx.settings);
      await notifySummary(kind, cards.length, ctx.settings);
    } else {
      for (const c of cards) await notifyTrade(c, ctx.settings);
    }
  }
  if (sound) await sound;
}

let authWarnedAt = 0;

async function handleError(e, state, streams, settings) {
  const err = e instanceof ApiError ? e : new ApiError(String(e?.message || e), 0);
  state.lastError = { message: err.message, status: err.status, at: Date.now() };

  if (err.isAuth) {
    state.lastError.message = t('Non connecté à Roblox (cookie de session introuvable).');
    state.meCheckedAt = 0;
    state.backoffUntil = Date.now() + 60000;
    state.backoffWhy = 'auth';
    if (Date.now() - authWarnedAt > 30 * 60000) {
      authWarnedAt = Date.now();
      await notifySystem(t('RoNote : connexion requise'),
        t('Connecte-toi sur roblox.com dans ce navigateur, puis ouvre un onglet Roblox. La surveillance reprendra automatiquement.'));
    }
  } else if (err.isRate) {
    // Une premiere limite se passe en une demi-minute. Si elle revient, c'est
    // que la cadence est trop haute pour ce compte : on s'ecarte davantage a
    // chaque fois, au lieu d'y retourner au meme rythme.
    state.rateHits = (state.rateHits || 0) + 1;
    const wait = Math.max(Math.min(300, 30 * state.rateHits), err.retryAfter || 0);
    state.backoffUntil = Date.now() + wait * 1000;
    state.backoffWhy = 'rate';
    // « HTTP 429 » ne dit rien a personne, et laisse croire a une panne. Le
    // service est nomme : Roblox et Rolimon's ont des quotas distincts.
    state.lastError.message = t('Trop de requêtes : {who} nous met en pause {n} s.',
      { who: err.source || 'Roblox', n: wait });
  } else {
    // Un raté isolé ne coûte qu'un passage (30 s d'office avant le 29 déc.) ; une vraie panne espace les essais.
    state.netHits = (state.netHits || 0) + 1;
    state.backoffUntil = Date.now() + Math.min(5 * 60000, 5000 * 2 ** (state.netHits - 1));
    state.backoffWhy = 'net';
  }
  // Appelee pendant un passage : ecrire aussi les flux enregistrerait des
  // trades vus avant qu'ils soient notifies.
  await commitStore(state, streams, { writeStreams: false });
  await setBadge(0, settings, true);
}

/* ========================== interactions ============================== */

async function openUrl(url) {
  const tabs = await safe(() => B.tabs.query({ url: '*://*.roblox.com/trades*' }), []);
  if (tabs?.length) {
    await safe(() => B.tabs.update(tabs[0].id, { active: true, url }));
    await safe(() => B.windows.update(tabs[0].windowId, { focused: true }));
  } else {
    await safe(() => B.tabs.create({ url }));
  }
}

B.notifications.onClicked.addListener(async (id) => {
  const rec = await notifTarget(id);
  const settings = await getSettings();
  if (rec?.url && settings.openOnClick) await openUrl(rec.url);
  await safe(() => B.notifications.clear(id));
  await safe(() => shareNotifs([id], settings, true));
});

B.notifications.onButtonClicked?.addListener(async (id, idx) => {
  const rec = await notifTarget(id);
  if (!rec) return;
  if (idx === 0 && rec.url) await openUrl(rec.url);
  if (idx === 1 && rec.userId) {
    const settings = await getSettings();
    await useLang(settings.lang);          // réveil à froid par ce clic : la langue n'est pas encore posée
    if (!settings.ignoredUsers.some(u => Number(u.id) === Number(rec.userId))) {
      await saveSettings((cur) => cur.ignoredUsers.some(u => Number(u.id) === Number(rec.userId)) ? null
        : { ignoredUsers: [...cur.ignoredUsers, { id: rec.userId, name: rec.userName }] });
      await notifySystem(t('Utilisateur ignoré'), t("{who} ne déclenchera plus d'alerte.", { who: rec.userName }));
    }
  }
  await safe(() => B.notifications.clear(id));
});

B.notifications.onClosed?.addListener(async (id, byUser) => {
  await forgetNotif(id);
  // Fermee a la main ici : elle disparait aussi de mes autres appareils.
  if (byUser && id.startsWith('ronote:')) await safe(async () => shareNotifs([id], await getSettings(), true));
});

/* ============================ messages ================================= */

B.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (typeof msg?.type !== 'string' || !msg.type.startsWith('ronote:')) return;
  if (msg.type === 'ronote:play-sound' || msg.type === 'ronote:beside') return; // destines au document offscreen, a la barre laterale
  (async () => {
    try { sendResponse(await handleMessage(msg, _sender)); }
    catch (e) { console.error('[RoNote]', msg.type, msg.op || '', e); sendResponse({ error: String(e?.message || e) }); }
  })();
  return true;
});

// Permission sur neuronal.live accordée ou rendue : le script Firefox de la page suit.
B.permissions?.onAdded?.addListener(async (perm) => {
  await safe(syncHelloScript);
  // « Contribuer » cliqué dans le popup il y a moins de 2 min : Firefox a pu le
  // fermer sur la boîte de permission avant qu'il enregistre la réponse.
  const s = await getSettings();
  if (s.neuronalJoinAt > Date.now() - 120e3 && (perm?.origins || []).some(o => NEURONAL.origins.includes(o))) {
    await saveSettings({ neuronalShare: true, neuronalShareInv: true, neuronalLookup: true, neuronalAsked: true, neuronalJoinAt: 0 });
  }
});
B.permissions?.onRemoved?.addListener(async (perm) => {
  await safe(syncHelloScript);
  // Firefox : l'accord sur les données retiré depuis la page des modules, la contribution s'arrête.
  if (perm?.data_collection?.length) await saveSettings({ neuronalShare: false });
});

// La page neuronal.live/ronote (Chrome seulement, voir neuronal.js) : rien
// d'autre que « RoNote est-il là ? » et « ouvre les réglages Neuronal ».
B.runtime.onMessageExternal?.addListener((msg, sender, sendResponse) => {
  (async () => {
    const openSettings = (hash) => B.tabs.create({ url: B.runtime.getURL(`options/options.html#${hash}`) });
    const settings = await getSettings();
    sendResponse(await safe(() => neuronalExternal(msg, sender, settings, openSettings), null));
  })();
  return true;
});

/**
 * Les fiches lues a la demande (historique d'un objet, courbe et bundles d'un
 * joueur) : gardees sous `key`, les `cap` plus recentes, et resservies telles
 * quelles pendant `ttl`. La source injoignable, l'ancienne copie vaut mieux
 * que rien : elle revient marquee `stale`.
 */
async function readThrough({ key, id, field, as = field, ttl, cap, keep = () => true }, fetch) {
  const { [key]: stored } = await B.storage.local.get(key);
  const cache = stored || {};
  const hit = cache[id];
  if (hit && Date.now() - hit.at < ttl) return { [as]: hit[field] };
  try {
    const value = await fetch();
    if (keep(value)) {
      await B.storage.local.set({ [key]: newestEntries({ ...cache, [id]: { at: Date.now(), [field]: value } }, cap) });
    }
    return { [as]: value };
  } catch (e) {
    return hit ? { [as]: hit[field], stale: true } : { error: String(e?.message || e) };
  }
}

/**
 * La carte d'un profil Roblox (content/profile-card.js) : value, RAP et rang
 * Rolimon's, ses limiteds les plus chers (vignettes comprises) et son Discord
 * s'il a choisi de le montrer. Deux appels Rolimon's en parallèle, les
 * vignettes en un lot, le tout gardé 30 min : revenir sur un profil ne coûte rien.
 */
async function profileCard(id, settings) {
  const [info, assets, cat, neuronal, roblox] = await Promise.all([
    api.getPlayerInfo(id),
    api.getPlayerAssets(id).catch(() => null),
    getCatalog(settings, { fast: true }),
    profileNeuronal(id),
    api.getUserProfile(id).catch(() => null)
  ]);
  const items = [];
  let count = 0;
  for (const [assetId, n] of Object.entries(assets?.counts || {})) {
    if (!(n > 0)) continue;
    count += n;
    const it = resolveItem({ assetId: Number(assetId) }, cat);
    if (it.unknown) continue;
    items.push({ ...it, n, worth: (it.noValue ? 0 : it.value) || it.rap || 0 });
  }
  items.sort((a, b) => b.worth - a.worth);
  const top = items.slice(0, PROFILE_ITEMS);
  const urls = await safe(() => resolveThumbs(top.map(thumbKeysFor)), []);
  await flushThumbs();
  return {
    value: info.value, rap: info.rap, rank: info.rank, private: info.private || !!assets?.private,
    terminated: info.terminated, lastOnline: info.lastOnline, scannedAt: info.scannedAt,
    count, kinds: items.length, discord: neuronal?.discord || null, tier: neuronal?.tier || null,
    created: roblox?.created || 0, verified: !!roblox?.verified,
    items: top.map((it, i) => ({
      name: it.name || '', acro: it.acronym || '', value: it.noValue ? 0 : it.value || 0, rap: it.rap || 0,
      n: it.n, projected: !!it.projected, rare: !!it.rare, thumb: urls?.[i] || '',
      url: it.bundleId ? api.BUNDLE_URL(it.bundleId) : api.ASSET_URL(it.legacyAssetId || it.assetId)
    }))
  };
}

/**
 * Ton propre profil : ton Discord et ton rang viennent de ta session RoNote
 * premium (déjà en local), sans attendre Neuronal ni l'option publique.
 */
async function selfPremium(id, card) {
  const me = (await premiumGet())?.me;
  if (!me?.roblox || Number(me.roblox.id) !== id) return {};
  const keys = new Set((me.services || []).map(s => s.key));
  const tier = keys.has('bundle') ? 'elite' : keys.has('discovery') ? 'insider' : keys.has('tracking') ? 'tracker' : null;
  const discord = card.discord || (me.discord?.id ? { id: String(me.discord.id), name: String(me.discord.name || ''), username: '', avatar: '' } : null);
  return { discord, tier: card.tier || tier, self: true, showcase: !!me.showcase };
}

/** Son rang d'abonné Neuronal (public, comme sur la carte du site) et son Discord, s'il l'a
 *  rendu public. Seulement après l'accord donné à Neuronal. */
async function profileNeuronal(id) {
  if (!await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false)) return null;
  try {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 3000);
    // `X-RoNote` : la garde du site refuse (401) tout /ext/ sans lui ; Discord et palier ne s'affichaient jamais.
    const r = await fetch(`${NEURONAL.api}discord/${id}`, { credentials: 'omit', signal: ctl.signal,
      headers: { 'X-RoNote': B.runtime.getManifest?.().version || '1' } }).finally(() => clearTimeout(tm));
    if (!r.ok) return null;
    const j = await r.json();
    const d = j?.discord;
    const tier = ['elite', 'insider', 'tracker'].includes(j?.tier) ? j.tier : null;
    const discord = d?.id && /^\d{5,22}$/.test(d.id) ? { id: d.id, name: String(d.name || '').slice(0, 40),
      username: String(d.username || '').slice(0, 40),
      avatar: /^https:\/\/cdn\.discordapp\.com\//.test(d.avatar || '') ? d.avatar : '' } : null;
    return { discord, tier };
  } catch { return null; }
}

/** Les reglages, si Rolimon's est active ; la langue suit, pour le message d'erreur. */
async function rolimonsOn() {
  const settings = await getSettings();
  await useLang(settings.lang);
  return settings.useRolimons ? settings : null;
}

/**
 * Tout ce qu'affichent le popup et les reglages, en une reponse : le popup
 * l'attend pour afficher quoi que ce soit. `lite` : sans les compteurs des
 * flux, que seuls les reglages montrent : inutile de relire des milliers d'ids.
 */
async function uiData({ lite = false, bare = false } = {}) {
  // `bare` (réglages) : sans historique ni portefeuille, que la page n'affiche pas.
  const [settings, state, history, stored, portfolio, report] = await Promise.all([
    getSettings(), getState(), bare ? [] : getHistory(),
    lite ? null : B.storage.local.get('streams'),
    bare ? null : getPortfolio(), bare ? null : getPortfolioReport()
  ]);
  const out = { settings, state, history: keepWithToday(history, 100), portfolio, report };
  if (stored) {
    const streams = stored.streams || {};
    const per = (f) => Object.fromEntries(Object.entries(streams).map(([k, v]) => [k, f(v)]));
    out.counts = per(v => v?.seen?.length || 0);
    out.newest = per(v => v?.newest || 0);
    out.belowMark = per(v => v?.belowMark || 0);
  }
  return out;
}

const presenceCache = { key: '', at: 0, map: {} };
const searchCache = new Map();
// Une vérification à la fois : deux envois refusés ensemble ne demandent qu'un code (le second profite du premier).
const twoStepQueue = serialQueue();
/** La clé qui peut répondre seule : déverrouillée, ou liée à l'envoi pour le Mass send (totp.js holdForMass). */
const twoStepSecret = async (uid, mass) => (await useOpen(uid)) || (mass ? await massSecret(uid) : null);

/**
 * Roblox demande la 2SV pour l'action `msg`. Dans l'ordre : une vérification des trades réussie entre-temps suffit ;
 * la clé déverrouillée répond seule ; sinon le défi est gardé (twostep.js) et la réponse demande le code.
 */
async function askTwoStep(challenge, msg, sender = null) {
  const need = { challenge: true, error: 'vérification en deux étapes requise' };
  if (challenge === true || msg.challengeHeaders) return need;
  const me = Number((await getState()).userId) || 0;
  const out = await twoStepQueue(async () => {
    const friction = challenge.type === 'tradefriction';
    if (friction && !msg.twoStepShared && await verifiedSince(me, challenge.at || Date.now())) return { replay: { twoStepShared: true } };
    let media = null;
    try { media = await api.twoStepStart(challenge, me); } catch { media = null; }
    if (!media) return { reply: need };
    const userId = Number(challenge?.meta?.userId) || me;
    const secret = media === 'authenticator' ? await twoStepSecret(userId, msg.mass) : null;
    let autoFailed = false;
    if (secret) {
      try {
        const challengeHeaders = await autoFinish(challenge, media, secret);
        if (friction) await noteVerified(userId);
        return { replay: { challengeHeaders } };
      } catch (e) {
        if (!e?.badCode) return { reply: { error: String(e?.message || e), status: Number(e?.status) || 0 } };
        autoFailed = true;                       // deux codes refusés : la clé enregistrée n'est plus la bonne
      }
    }
    const key = crypto.randomUUID(), at = Date.now();
    await putPending(key, { challenge, media, msg, userId, at, openedAt: at });
    // Le compte : le popup y cherche un coffre de code automatique (src/common/totp.js).
    return { reply: { twoStep: { key, media, userId, ...(autoFailed ? { autoFailed: true } : {}) } } };
  });
  return out.replay ? handleMessage({ ...msg, ...out.replay }, sender) : out.reply;
}

/**
 * La réponse à un défi gardé : le code tapé (`code`), ou `auto` quand la clé vient d'être déverrouillée. L'action part
 * ensuite. Un défi « trade » trop vieux est rouvert avec le même code ; un trade du Mass send resté en attente aussi
 * longtemps n'est pas renvoyé tel quel (les values ont pu bouger) : l'envoi reprend et recontrôle ce joueur.
 */
async function answerTwoStep(msg, sender) {
  const key = String(msg.key || '');
  let p = await getPending(key);
  const mass = !!p?.msg?.mass;
  // Un envoi du mass send arrêté (ou repris sans code) entre-temps : son trade ne part plus.
  if (!p || (mass && !(await massTwoStepWaiting(key)))) { await dropPending(key); return { error: 'expired' }; }
  const friction = p.challenge.type === 'tradefriction', old = () => Date.now() - p.openedAt > TWO_STEP_TTL;
  const step = await twoStepQueue(async () => {
    if (friction && await verifiedSince(p.userId, p.at)) return { shared: true };
    if (old() && !(friction && p.media === 'authenticator')) { await dropPending(key); return { reply: { error: 'expired' } }; }
    if (msg.resend) {
      try { await api.twoStepStart(p.challenge); return { reply: { ok: true } }; } catch (e) { return { reply: { error: String(e?.message || e) } }; }
    }
    const secret = msg.auto ? await twoStepSecret(p.userId, mass) : null;
    if (msg.auto && !secret) return { reply: { locked: true } };
    try {
      if (old()) {
        const { challengeId, ...meta } = p.challenge.meta;
        const challenge = { ...p.challenge, meta };
        if (await api.twoStepStart(challenge, p.userId) !== p.media) { await dropPending(key); return { reply: { error: 'expired' } }; }
        p = { ...p, challenge, openedAt: Date.now() };
        await putPending(key, p);
      }
      const headers = secret ? await autoFinish(p.challenge, p.media, secret) : await api.twoStepFinish(p.challenge, p.media, msg.code);
      if (friction) await noteVerified(p.userId);
      return { headers };
    } catch (e) {
      return { reply: e?.badCode ? { badCode: true } : { error: String(e?.message || e) } };
    }
  });
  if (step.reply) return step.reply;
  await dropPending(key);
  if (mass && (step.shared || Date.now() - p.at > TWO_STEP_TTL)) {
    await massTwoStepDone(key, {}, massDeps());
    return { ok: true, resumed: true };
  }
  // Le code vient d'être accepté : un échec à partir d'ici vient du trade, pas du code (`codeOk`, 12 déc.).
  const res = await handleMessage({ ...p.msg, ...(step.shared ? { twoStepShared: true } : { challengeHeaders: step.headers }) }, sender);
  if (mass) await safe(() => massTwoStepDone(key, res, massDeps()));
  // La vérification vaut pour le compte : l'autre envoi qui attendait un code repart aussi.
  if (friction) for (const j of await safe(massJobs, [])) {
    if (j?.status === 'paused' && j.reason === '2sv' && j.tsv && j.tsv.key !== key) {
      await dropPending(j.tsv.key);
      await closeCodeWindow(j.slot || 0);
      await safe(() => massTwoStepDone(j.tsv.key, {}, massDeps()));
    }
  }
  return res?.error ? { ...res, codeOk: true } : res;
}

/* La fenêtre du code du mass send : une seule par envoi, ramenée devant plutôt que rouverte. */
const codeWinKey = (slot) => 'massCodeWin:' + slot;
async function closeCodeWindow(slot) {
  const s = B.storage.session, k = codeWinKey(slot), w = (await safe(() => s.get(k), {}))?.[k];
  if (!w) return;
  await safe(() => s.remove(k));
  await safe(() => B.windows.remove(w.id));
}
async function openCodeWindow({ tsv, slot = 0 }) {
  const s = B.storage.session, k = codeWinKey(slot), w = (await safe(() => s.get(k), {}))?.[k];
  if (w?.key === tsv.key && await safe(() => B.windows.update(w.id, { focused: true }), null)) return;
  await closeCodeWindow(slot);
  const win = await B.windows.create({
    url: B.runtime.getURL(`popup/tsv-window.html?${new URLSearchParams({ key: tsv.key, media: tsv.media || '', uid: String(tsv.userId || 0), af: tsv.autoFailed ? '1' : '' })}`),
    type: 'popup', width: 420, height: 280, focused: true
  });
  if (win?.id) await safe(() => s.set({ [k]: { id: win.id, key: tsv.key } }));
}

/* Le code automatique sur roblox.com (content/auto-2sv.js) : la page montre la fenêtre de code de Roblox,
   le script demande le code. Rendu seulement si la clé est déverrouillée, si le compte demande d'abord
   l'application d'authentification (pas un code par e-mail ou SMS), et pas plus de 4 fois par minute. */
let siteCodes = [], siteStep = 0, primaryCache = { uid: 0, at: 0, media: null };
async function siteTwoStepCode(sender) {
  if (!/^https:\/\/www\.roblox\.com\//.test(String(sender?.url || sender?.tab?.url || ''))) return {};
  const uid = Number((await getState()).userId) || 0;
  const secret = uid ? await openSecret(uid) : null;
  if (!secret) return {};
  siteCodes = siteCodes.filter(t => Date.now() - t < 60e3);
  if (siteCodes.length >= 4) return {};
  if (primaryCache.uid !== uid || Date.now() - primaryCache.at > 10 * 60e3) {
    const media = await api.twoStepPrimary(uid).catch(() => null);
    primaryCache = { uid, at: Date.now(), media };
  }
  if (primaryCache.media !== 'authenticator') return {};
  siteCodes.push(Date.now());
  await useOpen(uid);
  // Une seconde demande dans les mêmes 30 s : le code d'avant a déjà servi, on attend le suivant.
  const step = () => Math.floor(api.robloxNow() / 30000);
  if (step() === siteStep) await sleep((siteStep + 1) * 30000 - api.robloxNow() + 250);
  siteStep = step();
  return { code: await codeNow(secret, api.robloxNow) };
}

/**
 * Le vrai prix des projected (Elite). 27 nov. (« ça suggère pas la même chose que sur Discord ») :
 * d'abord le Lowball / Fair / Max de `/projected check` (Neuronal, `/ext/v1/projected`), le même
 * chiffre au rand près. Seuls les items que Neuronal n'a pas analysés, ou Neuronal injoignable,
 * passent par le calcul local (projected-estimate.js : Value Rolimon's, sinon ventes Roblox,
 * resale-data, 4 objets lus par appel), plafonné au best price. Un objet pas encore lu manque
 * à la réponse : la page le redemande.
 */
async function projectedEstimates(rawIds, best = 0) {
  const settings = await getSettings();
  const cat = await getCatalog(settings);
  const ids = (Array.isArray(rawIds) ? rawIds : []).map(Number).filter(n => n > 0).slice(0, 12);
  const items = ids.map(id => [id, resolveItem({ assetId: id }, cat)]).filter(([, it]) => it.projected);
  const out = {};
  if (!items.length) return out;
  const race = (p, ms, fallback) => Promise.race([p.catch(() => fallback), new Promise(r => setTimeout(() => r(fallback), ms))]);
  // Tout part en même temps : Neuronal, la mémoire locale et le best price (un Neuronal absent
  // répond tout de suite, il est mémorisé 10 min ; le best price est gardé 60 s).
  const [nw, got, bests] = await Promise.all([
    race(neuronalProjected(items.map(([id]) => id)), 2500, {}),
    B.storage.local.get(PROJ_LOCAL_KEY).catch(() => ({})),
    best ? {} : race(neuronalBestPrices(settings).then(r => r?.data?.prices || {}), 2000, {})
  ]);
  for (const [id] of items) {
    const n = nw.items?.[id];
    if (n?.fair > 0) out[id] = { fair: n.fair, low: n.low, high: n.high, rap: n.rap, basis: 'neuronal',
      source: n.source || '', confidence: n.confidence || '', pumped: n.source === 'pump', sales: 0 };
  }
  const rest = items.filter(([id]) => !(id in out));
  if (!rest.length) return out;
  // Le calcul local : celui de Neuronal, sur la page item Rolimon's. Les pages se lisent EN MÊME
  // TEMPS (la porte Rolimon's en laisse passer 3) ; résultat gardé 6 h, une erreur retentée après 30 min.
  const memo = got?.[PROJ_LOCAL_KEY] || {};
  const now = Date.now();
  const todo = [];
  for (const [id, it] of rest) {
    const hit = memo[id];
    if (hit && now - hit.at < (hit.e === undefined ? PROJ_LOCAL_RETRY : PROJ_LOCAL_TTL)) {
      if (hit.e !== undefined) out[id] = hit.e;
    } else if (todo.length < 2) todo.push([id, it]);    // 1,7 Mo chacune : deux par appel, la page redemande les autres
  }
  if (!todo.length) return out;
  await Promise.all(todo.map(async ([id, it]) => {
    try {
      const srcData = await api.getProjectedSource(id);
      const e = estimateProjected(srcData, { value: it.noValue ? 0 : it.value, demand: it.demand ?? -1,
        bestNow: best || Number(bests[id]) || 0, now: now / 1000 });
      out[id] = e;
      memo[id] = { at: now, e };
    } catch (err) {
      if (err?.status !== 429) memo[id] = { at: now };
    }
  }));
  // Relue juste avant d'écrire : un autre appel a pu garder ses propres items entre-temps.
  const fresh = (await B.storage.local.get(PROJ_LOCAL_KEY).catch(() => ({})))?.[PROJ_LOCAL_KEY] || {};
  for (const [id] of todo) if (memo[id]) fresh[id] = memo[id];
  const keep = Object.entries(fresh).sort((x, y) => y[1].at - x[1].at).slice(0, 200);
  await B.storage.local.set({ [PROJ_LOCAL_KEY]: Object.fromEntries(keep) }).catch(() => {});
  return out;
}
/** Personne ne devrait donner plus en RAP que ce qu'un vendeur demande : le best price plafonne Fair et Max. */
function capToBest(e, best) {
  if (!e || !(best > 0) || best >= e.high) return e;
  const high = Math.max(1, Math.round(best));
  return { ...e, high, fair: Math.min(e.fair, high), low: Math.min(e.low, high) };
}
const PROJ_LOCAL_KEY = 'projEstimate', PROJ_LOCAL_TTL = 6 * 60 * 60 * 1000, PROJ_LOCAL_RETRY = 30 * 60 * 1000;

/**
 * 25 nov. : un NOUVEAU trade (popup : Profils, Deals ; 4 déc. : le mass send), envoyé par l'API v2.
 * `status` : le code HTTP d'un refus, pour que le mass send reconnaisse un 429.
 */
async function sendNewTrade(msg) {
  const partnerId = Number(msg.partnerId);
  const state0 = await getState();
  if (!state0.userId) return { error: 'non connecté' };
  if (!partnerId) return { error: 'partenaire inconnu' };
  try {
    const res = await api.sendTrade({
      myId: state0.userId, partnerId,
      give: msg.give || [], get: msg.get || [], giveRobux: msg.giveRobux, getRobux: msg.getRobux
    }, msg.challengeHeaders || {});
    dropCollectibles(state0.userId, partnerId);
    const tradeId = api.createdTradeId(res.body);
    // son propre envoi n'est pas une nouveauté, et il entre dans les « Envoyés » tout de suite
    const sentState = tradeId ? await afterSend(tradeId, { id: partnerId, name: msg.partner || '', displayName: msg.partner || '' }) : null;
    const card = tradeId ? await sentCard(tradeId, state0.userId, msg) : null;
    await pushHistory([{
      at: Date.now(), kind: 'sent_by_me', tradeId, uid: state0.userId,
      partner: msg.partner || '?', partnerId, notified: false,
      give: Number.isFinite(msg.giveValue) ? msg.giveValue : null,
      get: Number.isFinite(msg.getValue) ? msg.getValue : null,
      pct: Number.isFinite(msg.pct) ? msg.pct : null,
      skipped: msg.mass ? 'mass send RoNote' : 'trade envoyé depuis RoNote'
    }]);
    return { ok: true, via: res.via, tradeId, state: sentState, card };
  } catch (e) {
    if (e?.challenge) return askTwoStep(e.challenge, msg);      // Mass send : seulement si le code automatique est déverrouillé
    return { error: String(e?.message || e), status: Number(e?.status) || 0, retryAfter: e?.retryAfter || 0 };
  }
}

/* ------------------------------ mass send ------------------------------ */

const PRESCREEN_AGE = 3 * 86400e3;   // un scan Rolimon's plus vieux ne sert pas à écarter un joueur

/** Mes items ou ceux d'un joueur, évalués avec le catalogue : ce que le moteur du mass send compare. */
async function massItems(uid, mine, fresh = false) {
  const [inv, settings] = await Promise.all([collectiblesOf(uid, fresh, mine), getSettings()]);
  const cat = await getCatalog(settings);
  const items = (inv?.items || []).map(raw => resolveItem(raw, cat));
  // 16 déc. (MYd) : un projected compte à son RAP actuel, pas à l'estimation de Neuronal. Le flip Smart se règle sur
  // ce que les deux joueurs lisent (le RAP du projected), l'estimation sous-cotait l'offre.
  // `complete` : faux quand Roblox n'a rendu qu'une partie de l'inventaire (une page en échec, plus de 15 pages).
  return { private: !!inv?.private, items, complete: inv?.complete !== false };
}


/**
 * Partenaires récents : chaque joueur du journal avec ses trades (date, sens, conclu ou non),
 * filtrés ensuite par pickPartners selon les réglages du bloc. Le journal seul, aucune requête.
 */
async function journalPartners() {
  const by = new Map();
  for (const h of await getHistory()) {
    const pid = Number(h?.partnerId);
    if (!pid || !h.tradeId || h.kind === 'revalued') continue;
    if (!by.has(pid)) by.set(pid, { name: '', ev: [] });
    const p = by.get(pid);
    p.ev.push(h);
    if (h.partner) p.name = h.partner;
  }
  return [...by].map(([id, p]) => ({ id, name: p.name, trades: partnerTimeline(p.ev).map(r => ({ at: r.at, dir: r.dir, done: r.done })) }));
}

/** Ce que le mass send (mass.js) demande au réseau : rien d'autre ne part. */
function massDeps() {
  return {
    me: async () => (await getState()).userId,
    // `fresh` : relu à l'instant, pour le contrôle juste avant l'envoi (garde-fous).
    // Le tableau porte `complete` : un item absent d'un inventaire incomplet n'est pas « parti » (background/mass.js).
    myItems: async (fresh = false) => { const r = await massItems((await getState()).userId, true, fresh); return Object.assign(r.items, { complete: r.complete }); },
    theirItems: (uid, fresh = false) => massItems(uid, false, fresh),
    values: async () => { const c = await getCatalog(await getSettings()); return { ready: !!c.ready, stale: !!c.stale, ts: c.ts || 0 }; },
    // La value d'un côté d'un trade envoyé, avec le catalogue du moment ; null si un item n'est plus coté.
    // `mine` : mon côté, où un item sans value compte à son RAP (comme à l'envoi).
    worth: async (refs, mine = false) => {
      const cat = await getCatalog(await getSettings());
      let total = 0;
      const items = (refs || []).map(r => resolveItem({ assetId: r.a, bundleId: r.b }, cat));
      for (const i of items) {
        if ((i.noValue && !mine) || !(i.value > 0)) return null;
        total += i.value;
      }
      return total;
    },
    decline: (tradeId) => api.declineTrade(tradeId),
    // Les joueurs à qui j'ai déjà un trade en attente : la liste des Envoyés déjà en mémoire (aucune requête).
    pendingWith: async () => ((await getState()).snapshot?.outbound || []).map(t => Number(t?.partner?.id)).filter(Boolean),
    canTrade: (uid) => api.canTradeWith(uid),
    // 16 déc. (MYd : « HTTP 429 » après 11 joueurs, 10 sautés) : l'inventaire du joueur vu par Rolimon's, sans aucune
    // requête Roblox. Le moteur y cherche une offre avant de lire son inventaire Roblox (jusqu'à 15 pages). null : pas
    // de tri possible (privé, jamais scanné, scan trop vieux, Rolimon's muet), le joueur passe par Roblox comme avant.
    prescreen: async (uid) => {
      const a = await api.getPlayerAssets(uid);
      if (a.terminated) return { terminated: true };
      if (a.private || !a.scannedAt || Date.now() - a.scannedAt > PRESCREEN_AGE) return null;
      const cat = await getCatalog(await getSettings());
      const holds = new Set((a.holds || []).map(String));
      const items = [];
      for (const [assetId, list] of Object.entries(a.copies || {})) {
        for (const u of list) items.push({ ...resolveItem({ assetId: Number(assetId), id: 'r' + u }, cat), onHold: holds.has(u) });
      }
      return { items };
    },
    // Mes derniers envois (state.sentAt, tenu par afterSend) : la limite de Roblox, sans requête.
    sent24: async () => sentTimes(await getState()),
    freeCap: async () => !await premiumService('discovery', 'bundle'),
    // Le temps laissé entre deux joueurs lus chez Roblox (ms), doublé après chaque freinage (mass.js).
    robloxGap: 2500,
    owners: (itemId, cursor) => api.getItemOwners(itemId, cursor),
    // Le registre des copies Rolimon's : la même page (gardée 2 min) que le graphique d'une fiche.
    copies: (itemId) => api.getItemCopies(itemId),
    // Profile discovery : les mêmes listes (et le même cache) que l'onglet Profils du popup.
    profiles: async (kind) => {
      const settings = await getSettings();
      const byId = new Map();
      for (const k of kind === 'both' ? ['classic', 'neuronal'] : [kind]) {
        const res = await neuronalProfiles(k, '', settings);
        if (res?.locked) throw new Error('Profile discovery : réservé au Premium');
        if (res?.off) throw new Error('Profile discovery : active « Fiches Neuronal » dans les réglages');
        if (!res?.data) throw new Error('Profile discovery : Neuronal ne répond pas');
        for (const x of res.data.profiles || []) if (!byId.has(x.id) || x.at > byId.get(x.id).at) byId.set(x.id, x);
      }
      return [...byId.values()];
    },
    // Trade ads : la même liste (et le même cache d'une minute) que l'onglet Deals du popup.
    deals: async (since) => {
      const res = await neuronalDeals(await getSettings(), since);
      if (res?.off) throw new Error('Trade ads : active « Fiches Neuronal » dans les réglages');
      if (res?.locked) throw new Error('Trade ads : réservé au Premium');
      if (!res?.data) throw new Error('Trade ads : Neuronal ne répond pas');
      return res.data;
    },
    partners: journalPartners,
    // Ne pas contacter : les bots de trade de Neuronal (IDs). Erreur = liste indisponible, le runner le note.
    bots: async () => {
      // Mass send : tout ce qui vient de Neuronal est Elite (common/mass.js eliteUses).
      if (!await safe(premiumElite, false)) throw Object.assign(new Error('elite'), { elite: true });
      const res = await neuronalBots(await getSettings());
      if (!Array.isArray(res?.data?.bots)) throw new Error('bots indisponibles');
      return res.data.bots.map(b => Number(b?.id)).filter(id => id > 0);
    },
    // Le type : après le code 2FA, ce message est rejoué tel quel par handleMessage (askTwoStep, `ronote:2sv`).
    send: ({ partnerId, partner, plan }) => sendNewTrade({
      type: 'ronote:send-trade', mass: true, partnerId, partner,
      give: plan.give.map(i => String(i.uaid)), get: plan.get.map(i => String(i.uaid)),
      giveRobux: plan.giveRobux || 0, getRobux: plan.getRobux || 0,
      giveValue: plan.giveValue, getValue: plan.getValue, pct: plan.margin
    }),
    // Roblox demande la 2FA et rien ne répond seul : une petite fenêtre pour taper le code (popup/tsv-window.html).
    askCode: openCodeWindow
  };
}

/** La page Mass send : ses scénarios, ses listes d'items, le lancement. */
async function massMessage(msg) {
  const deps = massDeps();
  switch (msg.op) {
    case 'state': {
      const st = await getState();
      return { flows: await massFlows(), jobs: await massJobs(), me: st.userId || null, meName: st.userLogin || st.userName || '', elite: await safe(premiumElite, false), free: !await safe(() => premiumService('discovery', 'bundle'), false) };
    }
    case 'save': return { flow: await massSaveFlow(msg.flow), flows: await massFlows() };
    case 'delete': await massDeleteFlow(String(msg.id || '')); return { flows: await massFlows() };
    // Les modèles Elite (projecteds à leur prix, Free upgrade) : ni envoi, ni test, ni aperçu sans RoNote Elite.
    case 'start': if (massNeedsElite(msg.flow) && !await safe(premiumElite, false)) return { error: 'elite' };
      // Deux envois en parallèle : réservé à RoNote Elite.
      return massStart(msg.flow, deps, Date.now, { confirm: !!msg.confirm, slots: await safe(premiumElite, false) ? 2 : 1 });
    case 'code': {
      const job = (await massJobs())[Number(msg.slot) === 1 ? 1 : 0];
      if (!job?.tsv || !(await massTwoStepWaiting(job.tsv.key))) return { ok: true };
      // Le défi est oublié (navigateur relancé) : l'envoi reprend, et Roblox en ouvre un autre s'il en veut un.
      if (await getPending(job.tsv.key)) await deps.askCode(job);
      else await massControl('resume', deps, Date.now, job.slot || 0);
      return { ok: true };
    }
    case 'update': if (massNeedsElite(msg.flow) && !await safe(premiumElite, false)) return { error: 'elite' };
      return massUpdate(msg.flow, Date.now, Number(msg.slot) === 1 ? 1 : 0);
    case 'control': await closeCodeWindow(Number(msg.slot) === 1 ? 1 : 0);   // reprendre ou arrêter : le code demandé ne sert plus
      return { job: await massControl(String(msg.action || ''), deps, Date.now, Number(msg.slot) === 1 ? 1 : 0) };
    case 'preview': if (massNeedsElite(msg.flow) && !await safe(premiumElite, false)) return { error: 'elite' };
      return massPreview(msg.flow, deps, 5);
    case 'pics': {
      // Les images du fil des envois : vignettes des items (cache de 7 jours, thumbs.js) et têtes des joueurs, en un lot.
      const items = (Array.isArray(msg.items) ? msg.items : []).slice(0, 400);
      const users = (Array.isArray(msg.users) ? msg.users : []).map(Number).filter(n => n > 0).slice(0, 100);
      const [urls, heads] = await Promise.all([
        safe(() => resolveThumbs(items.map(i => thumbKeysFor({ assetId: Number(i?.a) || 0, bundleId: Number(i?.b) || 0, legacyAssetId: Number(i?.l) || 0 }))), []),
        safe(() => api.getUserHeadshots(users), {})]);
      await flushThumbs();
      return { items: urls, users: heads };
    }
    case 'my-items': {
      const state = await getState();
      if (!state.userId) return { error: 'non connecté' };
      const { items, complete } = await massItems(state.userId, true);
      const thumbs = await safe(() => resolveThumbs(items.map(thumbKeysFor)), []);
      await flushThumbs();
      return {
        complete,
        items: items.map((i, n) => ({
          uaid: String(i.uaid), assetId: i.assetId, bundleId: i.bundleId, legacyAssetId: i.legacyAssetId, name: i.name, acronym: i.acronym,
          value: i.value, rap: i.rap, projected: i.projected, rare: i.rare, onHold: i.onHold, unknown: i.unknown, serial: i.serial,
          demand: i.demand, trend: i.trend, noValue: !!i.noValue, realPrice: i.realPrice || undefined, thumb: thumbs?.[n] || null
        }))
      };
    }
    // L'aperçu du bloc Ne pas contacter : combien de bots Neuronal connaît, ou pourquoi on ne le sait pas.
    case 'bots': {
      const res = await neuronalBots(await getSettings());
      return Array.isArray(res?.data?.bots) ? { n: res.data.bots.length } : { off: !!res?.off, unavailable: !!res?.unavailable, locked: !!res?.locked };
    }
    // L'aperçu du bloc Partenaires récents : le journal, déjà sur le disque.
    case 'partners': return { list: await journalPartners() };
    case 'catalog': {
      // Les items cotés du catalogue Rolimon's déjà en cache (aucune requête) : le choix d'un item à cibler.
      const cat = await getCatalog(await getSettings());
      const q = String(msg.q || '').trim().toLowerCase();
      const out = [];
      for (const [id, entry] of Object.entries(cat?.assets || {})) {
        const e = readEntry(entry);
        if (!e || (q && !e.name.toLowerCase().includes(q) && String(e.acronym || '').toLowerCase() !== q && id !== q)) continue;
        out.push({ id: Number(id), name: e.name, acronym: e.acronym, value: e.value, rap: e.rap, projected: e.projected, demand: e.demand });
      }
      out.sort((a, b) => b.value - a.value);
      const top = out.slice(0, 30);
      const thumbs = await safe(() => resolveThumbs(top.map(i => [assetKey(i.id)])), []);
      await flushThumbs();
      return { items: top.map((i, n) => ({ ...i, thumb: thumbs?.[n] || null })) };
    }
    case 'users': {
      try { return await api.findUsers({ ids: msg.ids || [], names: msg.names || [] }); } catch (e) { return { error: String(e?.message || e), status: e?.status || 0 }; }
    }
    default: return { error: 'op inconnue' };
  }
}

async function handleMessage(msg, sender = null) {
  switch (msg.type) {
    case 'ronote:page-analysis': {
      const [settings, state] = await Promise.all([getSettings(), getState(), loadDetailCache()]);
      if (settings.pageDelta === false) return { analysis: null, why: 'off' };
      let page = msg.page;
      let captured = null;
      // Ce que la page a chargé elle-même, puis tous les trades déjà relevés
      // par les listes (reçus, envoyés, terminés, inactifs). La page n'affiche
      // pas l'identifiant du trade choisi : on le reconnaît à ses objets. Sans
      // ce second vivier, seul le trade ouvert au chargement était reconnu.
      // L'identifiant de l'URL n'y aide pas : Roblox le garde quand on choisit
      // une autre ligne. Seules les offres affichées comptent, et l'objet avec
      // son numéro de série départage deux exemplaires.
      const stored = await B.storage.local.get('captured');
      const pool = [
        ...Object.entries(stored.captured || {}).map(([id, e]) => ({ id, at: e.at, detail: e.detail, raw: true })),
        ...knownDetails()
      ].filter(e => e.detail)
        .sort((a, b) => b.at - a.at);
      const details = pool.map(e => e.raw ? api.normalizeTradeDetail(e.detail) : e.detail);
      for (const candidate of details) {
        const matched = capturedForPage(page, candidate, state.userId);
        if (matched) { page = matched; captured = candidate; break; }
      }
      const cat = await getCatalog(settings, { fast: true });
      // Trade en préparation : ses objets peuvent n'être lus que par leur nom.
      if (page?.composer) page = resolveNames(page, cat);
      const detail = pageDetail(page, state.userId);
      if (!detail) return { analysis: null, why: 'sides' };
      // Le RAP d'un objet est le même d'un trade à l'autre : tout trade connu
      // qui le contient comble un RAP illisible sur la page, sans réseau.
      const knownRaps = {};
      for (const d of details) for (const o of d?.offers || []) for (const i of o.userAssets || []) {
        const id = Number(i.assetId) || 0, rap = Number(i.recentAveragePrice) || 0;
        if (id && rap > 0 && !knownRaps[id]) knownRaps[id] = rap;
      }
      // Aucun appel à Roblox ici : cette réponse revient à chaque trade affiché
      // et l'API economy de Roblox se fâche vite (429 pour tout le reste de
      // l'extension). Ni pont bundle ni RAP officiel : ceux des trades connus.
      // La demande Neuronal : une table gardée 1 h.
      // Les values n'attendent pas : sans elle à temps (`partial`), la page redemande peu après.
      const demand = await Promise.race([neuronalDemand(settings).catch(() => null),
        new Promise(r => setTimeout(() => r(undefined), 250))]);
      return { partial: demand === undefined, analysis: addKnownInstances(analyzePage(page, detail, cat, captured, { extra: knownRaps, demand }), details) };
    }
    // Trade ouvert (reçu, envoyé) : les objets qui ne sont plus dans l'inventaire de leur propriétaire. Les
    // inventaires de la contre-offre, gardés 1 à 3 min : revoir le trade ne relit rien. Privé ou incomplet : rien.
    case 'ronote:trade-gone': {
      const [settings, state] = await Promise.all([getSettings(), getState()]);
      if (settings.pageDelta === false && !msg.popup) return { gone: [] };   // le réglage ne coupe que la page Roblox, pas les cartes du popup
      const sides = (Array.isArray(msg.sides) ? msg.sides : []).slice(0, 2);
      // Un trade lu en v1 ne porte pas l'exemplaire v2 : on le demande une fois, pour comparer la copie exacte.
      const exact = sides.some(s => (s?.items || []).some(i => !api.isInstanceId(i?.uaid))) ? await tradeInstances(msg.tradeId) : null;
      const gone = await Promise.all(sides.map(async (side) => {
        const owner = Number(side?.owner), items = (Array.isArray(side?.items) ? side.items : []).slice(0, 8);
        if (!Number.isSafeInteger(owner) || owner <= 0 || !items.length) return [];
        const inv = await collectiblesOf(owner, false, owner === Number(state.userId)).catch(() => null);
        return inv && !inv.private && inv.complete ? goneItems(items, inv.items, exact?.[owner]) : [];
      }));
      return { gone };
    }
    // Cote et « projected » des objets des inventaires, sur la page de création
    // d'un trade. Aucun réseau : la table Rolimon's déjà en cache suffit.
    case 'ronote:item-values': {
      const settings = await getSettings();
      if (settings.pageDelta === false) return { items: [], ready: false };
      const cat = await getCatalog(settings, { fast: true });
      const items = (Array.isArray(msg.items) ? msg.items : []).slice(0, 150).map(i => {
        let ids = { assetId: Number(i.assetId) || 0, bundleId: Number(i.bundleId) || 0 };
        if (!ids.assetId && !ids.bundleId) {
          for (const n of (Array.isArray(i.names) && i.names.length ? i.names : [i.name]).slice(0, 4)) {
            const hit = findByName(n, cat);
            if (hit) { ids = { assetId: hit.assetId || 0, bundleId: hit.bundleId || 0 }; break; }
          }
        }
        if (!ids.assetId && !ids.bundleId) return { key: i.key, known: false };
        const item = resolveItem({ ...ids, recentAveragePrice: Number(i.rap) || 0 }, cat);
        const listed = !item.noValue && !item.unknown;
        return { key: i.key, known: true, value: listed ? item.value : null, ru: item.ru && item.ru !== item.value ? item.ru : null,
          projected: !!item.projected, rare: !!item.rare, noValue: !!item.noValue, legacyAssetId: item.legacyAssetId || 0 };
      });
      return { items, ready: !!cat.ready };
    }
    // La page d'un objet sur Roblox (content/item-page.js) : sa cote et de
    // quoi ouvrir sa fiche Rolimon's. Rien pour un objet absent du catalogue
    // Rolimon's, c'est-a-dire tout ce qui n'est pas un limited.
    case 'ronote:item-page': {
      const settings = await getSettings();
      if (settings.itemPageValue === false || settings.useRolimons === false) return { off: true };
      const cat = await getCatalog(settings, { fast: true });
      const ids = { assetId: Number(msg.assetId) || 0, bundleId: Number(msg.bundleId) || 0 };
      if (!ids.assetId && !ids.bundleId) return { known: false, ready: !!cat.ready };
      const item = resolveItem(ids, cat);
      if (item.unknown) return { known: false, ready: !!cat.ready };
      // Rolimon's range ses fiches par identifiant d'asset : un visage passe
      // en bundle garde celle de son ancien asset.
      // Tout bundle, visage compris : sa page /bundle/<id> (la page de référence chez Rolimon's).
      const roliId = item.legacyAssetId || (item.isBundle ? 0 : item.assetId);
      const roliUrl = item.bundleId ? `https://www.rolimons.com/bundle/${item.bundleId}`
        : roliId ? `https://www.rolimons.com/item/${roliId}` : '';
      return { known: true, ready: !!cat.ready, roliId, roliUrl,
        value: item.noValue ? null : item.value, rap: item.rap || 0, ru: item.ru && item.ru !== item.value ? item.ru : 0,
        demand: item.demand, trend: item.trend, projected: item.projected, rare: item.rare };
    }
    // Chercher un objet du catalogue Rolimon's (objectif du Portefeuille) :
    // par acronyme exact, début du nom, puis nom contenant la recherche. Ou
    // relire la cote d'objets déjà choisis (`ids`).
    case 'ronote:catalog-search': {
      const settings = await getSettings();
      const cat = await getCatalog(settings, { fast: true });
      if (!cat.ready) return { items: [], ready: false };
      const flat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
      let picked = [];
      if (Array.isArray(msg.ids)) {
        picked = msg.ids.slice(0, 10).map(i => ({ assetId: Number(i.assetId) || 0, bundleId: Number(i.bundleId) || 0 }));
      } else {
        const q = flat(msg.query);
        if (q.length < 2) return { items: [], ready: true };
        const hits = [];
        for (const [kind, table] of [['asset', cat.assets || {}], ['bundle', cat.bundles || {}]]) {
          for (const [id, entry] of Object.entries(table)) {
            const e = readEntry(entry);
            if (!e?.name) continue;
            const name = flat(e.name), acro = flat(e.acronym);
            const score = acro === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : -1;
            if (score >= 0) hits.push({ score, value: e.value || 0, ids: kind === 'asset' ? { assetId: Number(id), bundleId: 0 } : { assetId: 0, bundleId: Number(id) } });
          }
        }
        picked = hits.sort((a, b) => a.score - b.score || b.value - a.value).slice(0, 8).map(h => h.ids);
      }
      const items = picked.map(ids => resolveItem(ids, cat)).filter(i => !i.unknown);
      const thumbs = await safe(() => resolveThumbs(items.map(thumbKeysFor)), []);
      return {
        ready: true,
        items: items.map((i, n) => ({ assetId: i.assetId, bundleId: i.bundleId, legacyAssetId: i.legacyAssetId, name: i.name, acronym: i.acronym,
          value: i.value, projected: i.projected, thumb: thumbs?.[n] || null }))
      };
    }
    case 'ronote:get':
      return uiData(msg);

    // La reponse porte tout : le popup n'a pas a redemander derriere.
    case 'ronote:refresh':
      await tick('manual');
      return uiData(msg);

    case 'ronote:hydrate': {
      const settings = await getSettings();
      const state = await getState();
      if (!state.userId) return { cards: [] };
      const cat = await getCatalog(settings, { fast: true });
      const hints = snapshotHints(state);   // lu une fois, pas une fois par trade
      const cards = [];
      const failed = [];
      // Trois trades a la fois : on n'attend plus chaque carte l'une apres
      // l'autre, sans pour autant se faire limiter par Roblox.
      await eachLimit((msg.ids || []).slice(0, SNAPSHOT_LIMIT), HYDRATE_PARALLEL, async (id) => {
        try {
          // Un trade de la suite d'une liste n'est pas dans le releve : le
          // popup fournit ce qu'il en sait (dates, partenaire).
          cards.push(await buildCard(id, msg.kind || 'inbound', state.userId, cat, settings,
            { hint: hints.get(Number(id)) || msg.hints?.[id] || null }));
        } catch (e) {
          // Un detail illisible ne doit JAMAIS faire disparaitre le trade de la
          // liste : on remonte l'echec, le popup affichera la carte en mode
          // degrade avec la raison.
          failed.push({ tradeId: Number(id), error: String(e?.message || e) });
        }
      });
      saveDetailCacheSoon();
      await flushThumbs();
      return { cards, failed, links: state.links, tracked: state.tracked };
    }
    /**
     * La suite d'une liste, au-dela des 25 trades du releve : demandee par le
     * popup quand on arrive en bas, 50 par 50. Un seul appel par page ; le
     * detail de chaque trade suit a part, a mesure qu'il approche de l'ecran.
     */
    case 'ronote:list-more': {
      const type = { inbound: 'Inbound', outbound: 'Outbound', completed: 'Completed' }[msg.kind];
      if (!type) return { error: 'liste inconnue' };
      try {
        const page = await api.listTrades(type, 50, String(msg.cursor || ''));
        return { trades: (page?.data || []).map(liteTrade), cursor: page?.nextPageCursor || null };
      } catch (e) {
        return { error: String(e?.message || e) };
      }
    }
    /**
     * Historique d'un objet, pour sa fiche dans l'onglet Portefeuille. Demande
     * seulement a l'ouverture de la fiche, et garde 6 h : la page Rolimon's
     * pese jusqu'a 1,7 Mo.
     */
    // Fiche joueur ou objet du popup : ce que le réseau Neuronal en sait (option, voir neuronal.js).
    case 'ronote:neuronal':
      return neuronalLookup(msg.kind, msg.id, await getSettings());

    // L'onglet Profils du popup : les fiches Profile discovery (classique ou Neuronal).
    case 'ronote:neuronal-profiles':
      return neuronalProfiles(msg.kind, msg.tier, await getSettings());

    // L'onglet Deals du popup : le Deal Sniper de Neuronal.
    case 'ronote:neuronal-deals':
      return neuronalDeals(await getSettings(), Number(msg.minutes) || 0);

    // Tracker du popup : les comptes suivis (Elite), lus ou réglés.
    case 'ronote:tracked':
      return neuronalTracked(msg.set || null);

    // L'onglet Mes items du popup : le best price de chaque limited (Insider/Elite).
    case 'ronote:neuronal-bestprices':
      return { ...await neuronalBestPrices(await getSettings()), elite: await safe(premiumElite, false) };

    // RoNote premium (premium.js) : la carte Premium des réglages. Connecté ou déconnecté,
    // les réponses Neuronal gardées (refus compris) sont oubliées, et les fiches s'allument.
    case 'ronote:premium-status':
      return premiumStatus({ fresh: !!msg.fresh });
    case 'ronote:premium-connect':
    case 'ronote:premium-verify':
    case 'ronote:premium-roblox': {
      const r = msg.type === 'ronote:premium-connect' ? await premiumConnect()
        : msg.type === 'ronote:premium-roblox' ? await premiumRobloxOAuth() : await premiumVerify();
      if (r.ok) {
        await neuronalForget();
        await saveSettings({ neuronalLookup: true });
      }
      return r;
    }
    case 'ronote:premium-key':
      return premiumKey(msg.key);
    case 'ronote:premium-trial': {
      const r = await premiumTrial(msg.code);
      if (r.ok) await neuronalForget();
      return r;
    }
    case 'ronote:premium-has':                      // content scripts : une fonction premium ouverte ?
      return { ok: await premiumHas(String(msg.feature || '')) };
    // Le vrai prix des projected affichés (Elite, comme Share proof) : calculé ici, la page ne fait qu'afficher.
    case 'ronote:projected-estimate': {
      if (!await premiumHas('proof')) return { locked: true };
      return { estimates: await projectedEstimates(msg.ids) };
    }
    // La fiche d'un objet (popup) : son best price et ses 5 revendeurs les moins chers (Roblox,
    // pour tout le monde), et le vrai prix d'un projected pour Elite.
    case 'ronote:item-market': {
      const id = Number(msg.id) || 0, kind = msg.kind === 'bundle' ? 'bundle' : 'asset';
      if (!id) return { error: 'id' };
      const estId = kind === 'asset' ? id : Number(msg.assetId) || 0;
      const estimate = msg.projected ? premiumHas('proof').then(elite => !elite ? { locked: true }
        : estId ? projectedEstimates([estId]).then(est => ({ e: estId in est ? est[estId] : undefined }), () => ({ e: undefined }))
        : { e: null }) : Promise.resolve(null);
      const [sale, est] = await Promise.all([api.getResellers(kind, id).catch(e => ({ error: e?.status === 429 ? 'busy' : 'network' })), estimate]);
      const out = { ...sale };
      if (est?.locked) out.locked = true;
      else if (est) out.estimate = capToBest(est.e, sale.best);
      return out;
    }
    // Auto-post de trade ads (tradeads.js) : l'onglet Trade ads du popup.
    case 'ronote:tradeads-get':
      return tradeAdsStatus();
    case 'ronote:tradeads-save':
      return saveTradeAds(msg.patch);
    case 'ronote:tradeads-login':
      return tradeAdsLogin(msg.site);
    case 'ronote:tradeads-post':
      return postTradeAds(true);
    case 'ronote:tradeads-relay':
      return relayPush(msg.hours, await tradeAdsInputs({ pool: true }));
    case 'ronote:tradeads-resume':
      return relayPull();
    case 'ronote:tradeads-draw':
      return drawTradeAds(await tradeAdsInputs());
    // Share proof (proof.js, Elite) : ce que l'onglet sait du trade, puis capture et envoi en MP par RoOp Tracker.
    case 'ronote:proof-prepare':
      return proofPrepare(msg.info || {});
    case 'ronote:proof-share':
      return proofShare(msg, sender?.tab);
    case 'ronote:proof-save':
      return proofSave(msg, sender?.tab);
    case 'ronote:proof-allow':                    // le bouton du panneau : une petite fenêtre, un bouton, la demande de Chrome
      await B.windows.create({ url: B.runtime.getURL('options/capture.html?tab=' + (sender?.tab?.id || 0)),
        type: 'popup', width: 420, height: 300, focused: true });
      return { ok: true };
    case 'ronote:premium-link':
      return premiumLink();
    case 'ronote:premium-showcase':
      return premiumShowcase(msg.show);
    case 'ronote:premium-cancel':
      return premiumCancel();
    case 'ronote:premium-logout': {
      const r = await premiumLogout();
      await neuronalForget();
      return r;
    }

    case 'ronote:item-history': {
      const id = Number(msg.itemId);
      if (!id) return { error: 'identifiant invalide' };
      if (!await rolimonsOn()) return { error: t("Rolimon's est désactivé dans les réglages") };
      return readThrough({ key: 'itemHistory', id, field: 'data', as: 'history', ttl: ITEM_HISTORY_TTL, cap: ITEM_HISTORY_CAP },
        () => api.getItemHistory(id));
    }

    // L'auteur d'une trade ad sur rolimons.com : combien il en a publié, sa value, son RAP, son rang et sa dernière connexion (content/rolimons-ads.js).
    case 'ronote:ad-player': {
      const id = Number(msg.userId);
      if (!id || !await rolimonsOn()) return { off: true };
      return readThrough({ key: 'adPlayers', id, field: 'player', ttl: AD_PLAYER_TTL, cap: AD_PLAYER_CAP }, async () => {
        const p = await api.getPlayerInfo(id);
        return { ads: p.ads, value: p.value, rap: p.rap, rank: p.rank, online: p.lastOnline, private: p.private };
      });
    }

    // Le profit par item de ma page Rolimon's (content/rolimons-profit.js, background/profit.js).
    case 'ronote:profit-bases': {
      if (!await premiumHas('profit')) return { locked: true };
      return { bases: await profitBases((msg.copies || []).slice(0, 20000)) };
    }
    case 'ronote:profit-page': {
      const id = Number(msg.itemId);
      if (!id || !await premiumHas('profit') || !await rolimonsOn()) return { locked: true };
      const r = await readThrough({ key: 'itemHistory', id, field: 'data', as: 'history', ttl: ITEM_HISTORY_TTL, cap: ITEM_HISTORY_CAP },
        () => api.getItemHistory(id));
      return { bases: await profitFromHistory(msg.copies || [], r.history) };
    }

    /**
     * Fiche d'un joueur : ce que le journal sait de vos echanges, plus ses
     * profils publics Roblox et Rolimon's. Lus seulement a l'ouverture de la
     * fiche, et gardes 30 min ; injoignables, l'ancien profil vaut mieux que rien.
     */
    case 'ronote:player': {
      const id = Number(msg.userId);
      if (!id) return { error: 'identifiant invalide' };
      const settings = await getSettings();
      const [history, { playerCache }] = await Promise.all([getHistory(), B.storage.local.get('playerCache')]);
      const cache = playerCache || {};
      let hit = cache[id];
      const why = [];
      if (!hit || Date.now() - hit.at > PLAYER_TTL) {
        // Chaque source echoue pour son compte, et dit pourquoi : « indisponible »
        // tout court ne permet de rien corriger.
        const grab = (label, fn) => Promise.resolve().then(fn)
          .catch((e) => { why.push(`${label} : ${e?.message || e}`); return null; });
        const [profile, roli] = await Promise.all([
          grab('Roblox', () => api.getUserProfile(id)),
          settings.useRolimons ? grab("Rolimon's", () => api.getPlayerInfo(id)) : null
        ]);
        if (profile || roli) {
          hit = { at: Date.now(), profile: profile || hit?.profile || null, roli: roli || hit?.roli || null };
          await B.storage.local.set({ playerCache: newestEntries({ ...cache, [id]: hit }, PLAYER_CAP) });
        }
      }
      return {
        events: historyFor(history, { id, name: msg.name, displayName: msg.displayName }),
        profile: hit?.profile || null,
        roli: settings.useRolimons ? hit?.roli || null : null,
        ignored: settings.ignoredUsers.some(u => Number(u.id) === id),
        rolimons: !!settings.useRolimons,
        why: why.join(' · ') || null
      };
    }
    /**
     * Courbe d'inventaire d'un joueur, pour sa fiche : la meme serie que celle
     * du portefeuille, lue sur sa page Rolimon's publique. Demandee a
     * l'ouverture de la fiche seulement, allegee et gardee 6 h.
     */
    case 'ronote:player-history': {
      const id = Number(msg.userId);
      if (!id) return { error: 'identifiant invalide' };
      if (!await rolimonsOn()) return { error: t("Rolimon's est désactivé dans les réglages") };
      return readThrough({ key: 'playerHistory', id, field: 'points', ttl: PLAYER_HISTORY_TTL, cap: PLAYER_HISTORY_CAP },
        async () => thinSeries(await api.getPlayerHistory(id), PLAYER_HISTORY_POINTS));
    }
    /**
     * Ses bundles, pour sa fiche : le meme rapport que le portefeuille
     * (portfolio.js), fait sur son compte. Lu a l'ouverture de la fiche
     * seulement, et garde 30 min.
     */
    case 'ronote:player-faces': {
      const id = Number(msg.userId);
      if (!id) return { error: 'identifiant invalide' };
      const settings = await rolimonsOn();
      if (!settings) return { error: t("Rolimon's est désactivé dans les réglages") };
      // Un profil injoignable ne se met pas en cache : on reessaiera.
      let answered = false;
      return readThrough({ key: 'playerFaces', id, field: 'faces', ttl: PLAYER_TTL, cap: PLAYER_HISTORY_CAP, keep: () => answered },
        async () => {
          const report = await buildPortfolio(id, await getCatalog(settings));
          answered = !!(report.rolimons || report.private || report.terminated);
          const faces = playerFaces(report);
          const lines = { items: faces.items };
          const urls = await safe(() => resolveThumbs(portfolioThumbKeys(lines)), []);
          attachPortfolioThumbs(lines, urls || []);
          await flushThumbs();
          return faces;
        });
    }
    case 'ronote:profile-card': {
      const id = Number(msg.userId);
      if (!(id > 0)) return { error: 'identifiant invalide' };
      const settings = await getSettings();
      if (settings.profileCard === false || settings.useRolimons === false) return { off: true };
      await useLang(settings.lang);
      const [res, history] = await Promise.all([
        readThrough({ key: 'profileCards2', id, field: 'card', ttl: PLAYER_TTL, cap: PLAYER_CAP }, () => profileCard(id, settings)),
        getHistory()
      ]);
      // Tes trades avec lui : le journal local, sans réseau, donc jamais en cache.
      const st = partnerStats(partnerTimeline(historyFor(history, { id })));
      if (res.card) res.card = { ...res.card, mine: st.received + st.sent + st.done ? st : null, ...await selfPremium(id, res.card) };
      return res;
    }
    // La boutique complète d'un joueur, pour l'onglet Store du panneau : à l'ouverture de
    // l'onglet seulement, page par page ; la première page est gardée 30 min.
    case 'ronote:profile-store': {
      const id = Number(msg.userId);
      if (!(id > 0)) return { error: 'identifiant invalide' };
      const cursor = String(msg.cursor || '').slice(0, 400);
      const load = async () => {
        const page = await api.getCreatorItems(id, cursor);
        const urls = await safe(() => resolveThumbs(page.items.map(i => [i.bundle ? bundleKey(i.id) : assetKey(i.id)])), []);
        await flushThumbs();
        return { next: page.next, items: page.items.map((i, n) => ({ ...i, thumb: urls?.[n] || '',
          url: i.bundle ? api.BUNDLE_URL(i.id) : api.ASSET_URL(i.id) })) };
      };
      if (cursor) { try { return { page: await load() }; } catch (e) { return { error: String(e?.message || e) }; } }
      return readThrough({ key: 'profileStores', id, field: 'page', ttl: PLAYER_TTL, cap: PLAYER_CAP }, load);
    }
    // Le cadre « derniers trades » du profil Roblox : Elite (Neuronal le vérifie).
    // Les items surveilles, communs a Discord (filtre « RoNote ») et a l'onglet Profils.
    case 'ronote:watch':
      return neuronalWatch(msg.set || null);
    // RoOp, contact local du chat de Roblox (content/chat.js) : la commande part vers Neuronal, jamais vers Roblox.
    case 'ronote:roop':
      return neuronalRoop(typeof msg.text === 'string' ? msg.text : null);

    // 1er déc. : l'onglet Value changes (popup/vchanges.js). Les révisions relevées à chaque lecture des
    // tables (aucun appel de plus pour Rolimon's), les 150 plus récentes, nommées, illustrées, et « à toi ».
    case 'ronote:value-changes': {
      const settings = await getSettings();
      const source = msg.source === 'routility' ? 'routility' : 'rolimons';
      const res = await safe(() => valueChanges(source, settings), { error: 'indisponible' });
      if (!res?.changes) return res;
      const [cat, report] = await Promise.all([getCatalog(settings), getPortfolioReport()]);
      const mine = Number(report?.userId) === Number((await getState()).userId) ? report?.holdings || {} : {};
      const rows = Object.entries(res.changes).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 150).map(([key, c]) => {
        const id = Number(key.slice(2)), bundle = key[0] === 'b';
        const it = resolveItem(bundle ? { bundleId: id } : { assetId: id }, cat);
        return { key, id, kind: bundle ? 'bundle' : 'asset', name: it.name || '#' + id, acronym: it.acronym || '',
          from: c.from, to: c.to, pct: c.pct, at: c.at, owned: Number(mine[key]) || 0, it };
      });
      const thumbs = await safe(() => resolveThumbs(rows.map(r => thumbKeysFor(r.it))), []);
      await flushThumbs();
      return { ts: res.ts, error: res.error || null, items: rows.map(({ it, ...r }, n) => ({ ...r, thumb: thumbs?.[n] || null })) };
    }

    // Les Deals de Rolimon's (roli-deals.js) : demandés par la vue ouverte seulement.
    case 'ronote:roli-deals': {
      if (!await rolimonsOn()) return { off: true };
      const settings = await getSettings();
      // En direct (30 s) avec Elite ; sinon la page relue toutes les 20 min.
      const live = await premiumHas('roli_deals');
      try { return { ...await roliDeals(await getCatalog(settings), { force: !!msg.force, live }), live }; }
      catch (e) { return { error: String(e?.message || e) }; }
    }

    // Watchlist (watchlist.js) : la liste est dans les réglages, les prix lus restent ici.
    case 'ronote:wl-get': {
      const settings = await getSettings();
      const full = await premiumHas('watchlist');
      const prices = await safe(() => checkWatchlist(settings, { force: !!msg.force, full }), null) || await readWatchPrices();
      const cat = await getCatalog(settings);
      const items = settings.watchList.map(w => ({ ...w, ...resolveItem(w.kind === 'bundle' ? { bundleId: w.id } : { assetId: w.id }, cat) , name: w.name, id: w.id, kind: w.kind }));
      const thumbs = await safe(() => resolveThumbs(items.map(thumbKeysFor)), []);
      return { checkedAt: prices.checkedAt, max: full ? WATCH_MAX : WATCH_FREE, full, items: items.map((i, n) => ({
        key: watchKey(i), id: i.id, kind: i.kind, name: i.name, target: i.target, value: i.value || 0, rap: i.rap || 0,
        bp: prices.items[watchKey(i)]?.bp || 0, thumb: thumbs?.[n] || null })) };
    }
    case 'ronote:wl-set': {
      const settings = await getSettings();
      let list = settings.watchList.filter(w => watchKey(w) !== watchKey(msg.item || {}));
      if (msg.remove) { await saveSettings((cur) => ({ watchList: cur.watchList.filter(w => watchKey(w) !== watchKey(msg.item || {})) })); return { ok: true }; }
      const old = settings.watchList.find(w => watchKey(w) === watchKey(msg.item));
      const item = { id: Number(msg.item.id), kind: msg.item.kind === 'bundle' ? 'bundle' : 'asset',
        name: String(msg.item.name || old?.name || '').slice(0, 60), target: Math.max(0, Math.floor(Number(msg.item.target ?? old?.target) || 0)) };
      if (!old && list.length >= WATCH_FREE && !await premiumHas('watchlist')) return { error: 'locked', max: WATCH_FREE };
      list = old ? settings.watchList.map(w => watchKey(w) === watchKey(item) ? item : w) : [item, ...list];
      if (list.length > WATCH_MAX) return { error: t('{n} items au plus', { n: WATCH_MAX }) };
      await saveSettings((cur) => {
        const has = cur.watchList.some(w => watchKey(w) === watchKey(item));
        return { watchList: has ? cur.watchList.map(w => watchKey(w) === watchKey(item) ? item : w) : [item, ...cur.watchList].slice(0, WATCH_MAX) };
      });
      return { ok: true };
    }
    // « Deja trade avec lui » (Profils, Deals, 18 nov.) : pour chaque partenaire connu du journal local
    // (et des envois notes par l'envoi rapide), trades conclus, envoyes, recus, gain net, dernier contact.
    // Aucune requete : tout est deja en local. Le popup le demande une fois par ouverture.
    case 'ronote:play-game': {
      const id = Number(msg.placeId);
      if (!(id > 0)) return { error: 'jeu inconnu' };
      // 7 déc. (« ça me fait rejoindre Roblox toutes les X minutes ») : /games/start relançait le jeu à chaque
      // rechargement de l'onglet. La page du jeu, elle, ne lance rien seule : content/hook.js lance une fois (`rnplay`).
      await B.tabs.create({ url: `https://www.roblox.com/games/${id}?rnplay=${id}` });
      return { ok: true };
    }
    // Le sommaire Premium (popup premiumHub) : l'état de quelques outils, seulement ce qui est déjà là, aucune requête.
    case 'ronote:hub-state': {
      const [deals, prof, ads, jobs] = await Promise.all([neuronalPeek('deals'), neuronalPeek('profiles:neuronal:'),
        safe(getTradeAdsConfig, null), safe(massJobs, [])]);
      const live = (jobs || []).filter(j => j && (j.status === 'running' || j.status === 'paused'));
      return {
        deals: Array.isArray(deals?.data?.deals) ? deals.data.deals.length : null,
        profiles: Array.isArray(prof?.data?.profiles) ? prof.data.profiles.length : null,
        ads: !!(ads?.on || ads?.relay),
        mass: live.length ? { running: live.some(j => j.status === 'running'), sent: live.reduce((s, j) => s + (Number(j.stats?.sent) || 0), 0) } : null
      };
    }
    // Les jeux favoris (popup/quickjoin.js) : `list` = ceux-là relus, `q` = chercher, ni l'un ni l'autre = les favoris Roblox du compte.
    // `games: null` = Roblox n'a pas répondu, à ne pas confondre avec une liste vide.
    case 'ronote:games': {
      const uid = Number((await getState()).userId) || 0;
      const games = await safe(() => (Array.isArray(msg.list) ? api.getGames(msg.list) : msg.q ? api.searchGames(msg.q) : uid ? api.favoriteGames(uid) : []), null);
      return { games };
    }
    case 'ronote:partners': {
      const by = new Map();
      for (const h of await getHistory()) {
        const pid = Number(h.partnerId);
        if (!pid || !h.tradeId) continue;
        if (!by.has(pid)) by.set(pid, []);
        by.get(pid).push(h);
      }
      const out = {};
      for (const [pid, ev] of by) {
        const s = partnerStats(partnerTimeline(ev));
        out[pid] = { done: s.done, sent: s.sent, received: s.received, net: s.net, last: s.last };
      }
      const { sentLog } = await B.storage.local.get('sentLog');
      const me = Number((await getState()).userId) || 0;
      const sentBy = new Map();
      for (const e of Array.isArray(sentLog) ? sentLog : []) {
        const pid = Number(e.partnerId);
        if (!pid || (e.uid && me && e.uid !== me)) continue;
        const cur = sentBy.get(pid) || { n: 0, last: 0 };
        sentBy.set(pid, { n: cur.n + 1, last: Math.max(cur.last, Number(e.at) || 0) });
      }
      for (const [pid, s] of sentBy) {
        const o = out[pid] || (out[pid] = { done: 0, sent: 0, received: 0, net: null, last: 0 });
        o.sent = Math.max(o.sent, s.n);
        o.last = Math.max(o.last, s.last);
      }
      return { partners: out };
    }
    // L'ecran de counter (/trades/{id}/counter) : le partenaire du trade, lu dans ce que RoNote
    // a deja (le detail que la page vient de charger, intercepte par hook.js, ou le cache des fiches).
    // Aucune requete : sans detail connu, la page redemandera au tour suivant.
    case 'ronote:trade-partner': {
      const id = String(msg.tradeId || '').replace(/[^0-9]/g, '');
      if (!id) return { partnerId: 0 };
      const st = await getState();
      const me = Number(st.userId) || 0;
      const raw = (await getCapturedTrade(id)) || cachedDetail(id);
      const d = raw ? api.normalizeTradeDetail(raw) : null;
      const other = (d?.offers || []).map(o => o.user).find(u => Number(u?.id) && Number(u.id) !== me);
      return { partnerId: Number(other?.id) || 0, name: other?.name || '' };
    }
    // L'historique d'envoi (sent.js) : desactive par defaut, RoNote premium Insider / Elite.
    case 'ronote:sent-history': {
      const settings = await getSettings();
      if (!settings.sentHistory) return { off: true };
      await safe(() => premiumHeaders());
      const p = await premiumGet();
      if (!p.token) return { locked: 'login' };
      if (!p.me?.features?.profiles) return { locked: 'subscribe' };
      // Mon inventaire échangeable (le cache de l'éditeur, souvent déjà chaud) : les objets tout en hold sont grisés.
      const uid = (await getState()).userId;
      const [res, inv] = await Promise.all([sentHistory(msg.partnerId, settings),
        uid ? collectiblesOf(uid, false, true).catch(() => null) : null]);
      return markHeld(res, inv);
    }
    // Un trade envoyé depuis la page de Roblox (content/hook.js → relay.js) : même traitement.
    case 'ronote:page-sent':
      await afterSend(msg.tradeId, null, !!msg.counter);
      return { ok: true };
    // Accepté, refusé ou annulé sur roblox.com : la page vient de le dire (hook.js).
    case 'ronote:page-acted':
      lookSoon();
      return { ok: true };
    case 'ronote:sent-record': {
      const settings = await getSettings();
      if (!settings.sentHistory) return { ok: false };
      const st = await getState();
      return { ok: await recordSent(msg, st.userId) };
    }
    case 'ronote:profile-trades': {
      const settings = await getSettings();
      if (settings.profileTrades === false) return { off: true, hidden: true };
      return neuronalPlayerTrades(msg.userId);
    }
    case 'ronote:find-user': {
      // Favoris / « plus tard » ajoutés depuis l'accueil : un pseudo ou un identifiant.
      let hit = null;
      try { hit = await api.findUser(msg.query); } catch { return { error: 'unreachable' }; }
      return hit ? { ...hit, thumb: await api.getUserHeadshot(hit.id) } : { error: 'unknown' };
    }
    case 'ronote:search-user': {
      // Barre de recherche Roblox : un pseudo exact → la fiche du joueur. 10 min en mémoire,
      // car on retape souvent le même nom ; « personne » est aussi gardé.
      const q = String(msg.query || '').trim().replace(/^@/, '').toLowerCase();
      if (!/^[a-z0-9_]{3,40}$/.test(q)) return { error: 'unknown' };
      const hit = searchCache.get(q);
      // Présence : rafraîchie après 1 min, le reste de la fiche garde ses 10 min.
      const withPresence = async (res) => {
        if (!res?.id || (res.presenceAt && Date.now() - res.presenceAt < 60e3)) return res;
        const map = await safe(() => api.getPresence([res.id]), null);
        if (map) Object.assign(res, { presence: map[res.id] ?? 0, presenceAt: Date.now() });
        return res;
      };
      if (hit && Date.now() - hit.at < 600e3) return withPresence(hit.res);
      let res;
      try {
        const u = await api.findUser(q);
        if (!u) res = { error: 'unknown' };
        else {
          const [p, thumb] = await Promise.all([safe(() => api.getUserProfile(u.id), null), api.getUserHeadshot(u.id)]);
          res = { id: u.id, name: p?.name || u.name, displayName: p?.displayName || '', created: p?.created || 0,
            banned: !!p?.banned, verified: !!p?.verified, thumb: thumb || '' };
        }
      } catch { return { error: 'unreachable' }; }
      if (searchCache.size > 200) searchCache.clear();
      searchCache.set(q, { at: Date.now(), res });
      return withPresence(res);
    }
    case 'ronote:presence': {
      // Cache d'une minute : la barre de chaque onglet Roblox et le popup demandent la même chose.
      const ids = (msg.userIds || []).map(Number).filter(n => n > 0).sort((a, b) => a - b);
      const key = ids.join(',');
      if (presenceCache.key === key && Date.now() - presenceCache.at < 60e3) return presenceCache.map;
      const map = await safe(() => api.getPresence(ids), null);
      if (map) Object.assign(presenceCache, { key, at: Date.now(), map });
      return map || {};
    }
    case 'ronote:keep-user': {
      // Favori / « plus tard » depuis la carte d'un profil Roblox : pseudo et avatar résolus ici.
      const key = msg.key === 'favUsers' ? 'favUsers' : 'laterUsers';
      const id = Number(msg.userId);
      if (!id) return { error: 'identifiant invalide' };
      const without = (cur) => cur[key].filter(u => Number(u.id) !== id);
      if (!msg.on) return { settings: await saveSettings((cur) => ({ [key]: without(cur) })) };
      const [prof, thumb] = await Promise.all([safe(() => api.getUserProfile(id), null), safe(() => api.getUserHeadshot(id), null)]);
      const entry = { id, name: prof?.displayName || prof?.name || '', at: Date.now(), ...(thumb ? { thumb, thumbAt: Date.now() } : {}) };
      return { settings: await saveSettings((cur) => ({ [key]: [entry, ...without(cur)] })) };
    }
    case 'ronote:avatars':
      await refreshAvatars();
      return { ok: true };
    case 'ronote:avatar-changed':
      safe(avatarChanged);
      return { ok: true };
    case 'ronote:headshot':
      return { url: await api.getUserHeadshot(Number(msg.userId)) };
    case 'ronote:mute': {
      let id = Number(msg.userId);
      let name = String(msg.name || '');
      // Depuis les reglages : un pseudo ou un identifiant tape a la main.
      if (!id && msg.query) {
        let hit = null;
        try { hit = await api.findUser(msg.query); } catch { return { error: 'unreachable' }; }
        if (!hit) return { error: 'unknown' };
        ({ id, name } = hit);
      }
      if (!id) return { error: 'identifiant invalide' };
      return { settings: await saveSettings((cur) => cur.ignoredUsers.some(u => Number(u.id) === id) ? null
        : { ignoredUsers: [...cur.ignoredUsers, { id, name }] }) };
    }

    case 'ronote:portfolio': {
      const settings = await getSettings();
      const fresh = await getState();
      // Installation toute fraiche : le premier passage n'a pas encore ecrit l'identite.
      if (!fresh.userId) fresh.userId = Number((await safe(() => api.getAuthenticatedUser(), null))?.id) || 0;
      if (!fresh.userId) return { error: 'non connecté' };
      // Calcule sur une copie et ne reporte que ses champs : une verification
      // en cours garde tout le reste (voir editStore).
      await refreshPortfolio(fresh, settings, await getCatalog(settings), { force: true });
      const state = await editStore((st) => { for (const k of PORTFOLIO_FIELDS) st[k] = fresh[k]; });
      await flushThumbs({ force: true });
      return { state, portfolio: await getPortfolio(), report: await getPortfolioReport() };
    }
    /**
     * Refuse un trade recu, ou annule un trade envoye : c'est le meme appel
     * cote Roblox. La confirmation est demandee par l'interface AVANT d'arriver
     * ici : le service worker ne fait qu'executer, mais il nettoie derriere.
     */
    case 'ronote:decline': {
      const id = Number(msg.tradeId);
      if (!id) return { error: 'identifiant de trade invalide' };
      try {
        const res = await api.declineTrade(id);
        const incoming = msg.kind === 'inbound' || msg.kind === 'counter';

        // Notre propre annulation va reapparaitre en « Declined » sur le flux
        // Inactive : on la marque deja vue, sinon on s'alerte soi-meme. Rejouee
        // sur la copie d'une verification en cours, elle ne decompte pas deux fois.
        const state = await editStore((st, streams, replay) => {
          markSeen(streams, 'inactive', [id]);
          markSeen(streams, 'completed', [id]);
          delete st.tracked[id];
          for (const kind of ['inbound', 'outbound']) {
            const list = st.snapshot?.[kind];
            if (Array.isArray(list)) st.snapshot[kind] = list.filter(t => Number(t.tradeId) !== id);
          }
          if (!replay && incoming && st.inboundCount > 0) st.inboundCount -= 1;
        });

        await forgetCard(id);
        await setBadge(state.inboundCount, await getSettings(), false);
        await pushHistory([{
          at: Date.now(), kind: 'declined_by_me', tradeId: id,
          partner: msg.partner || '?', partnerId: Number(msg.partnerId) || null, notified: false,
          skipped: incoming ? 'refusé depuis RoNote' : 'annulé depuis RoNote'
        }]);
        return { ok: true, via: res.via, state };
      } catch (e) {
        return { error: String(e?.message || e), status: e?.status || 0, retryAfter: e?.retryAfter || 0 };   // 429 : le popup attend et recommence
      }
    }

    // Mettre un de mes items en vente depuis l'onglet Mes items (24 nov.) : `dry` rend le devis
    // (copies, plancher, frais) pour la confirmation ; sans, une copie part en vente. 2SV comme accepter.
    case 'ronote:sell': {
      const fresh = await getState();
      if (!fresh.userId) return { error: 'non connecté' };
      const kind = msg.kind === 'bundle' ? 'bundle' : 'asset';
      try {
        if (msg.dry) return { quote: await api.resaleQuote(fresh.userId, kind, msg.id) };
        return await api.putOnSale(fresh.userId, kind, msg.id, msg.price, msg.challengeHeaders || {}, !!msg.edit);
      } catch (e) {
        if (e?.challenge && !msg.dry) return askTwoStep(e.challenge, msg);
        return { error: String(e?.message || e) };
      }
    }

    // La vente en lot (popup/sellmany.js) : un item et toutes ses copies par message. `done` : les copies déjà passées.
    // Mes copies, pour la vente rapide sur la page de l'item (content/item-sell.js).
    // Les photos que Roblox laisse « en préparation » sur la page des trades (content/faces.js).
    case 'ronote:faces':
      return { faces: await safe(() => api.getUserHeadshots((Array.isArray(msg.ids) ? msg.ids : []).filter(id => /^\d{1,15}$/.test(id))), {}) };
    case 'ronote:sale-copies': {
      const me = (await getState()).userId;
      if (!me) return { error: 'non connecté' };
      if (!await safe(premiumElite, false)) return { locked: true };
      const kind = msg.kind === 'bundle' ? 'bundle' : 'asset', id = Number(msg.id) || 0;
      try {
        const [quote, cat] = await Promise.all([api.recentQuote(me, kind, id), safe(async () => getCatalog(await getSettings(), { fast: true }), null)]);
        // Le moins cher vient avec l'identifiant de vente ; relu après un retrait (`fresh`), le nôtre n'y est plus.
        const best = await safe(() => api.bestResale(kind, id, !!msg.fresh), 0);
        return { quote: { ...quote, best, rap: (cat && resolveItem(kind === 'bundle' ? { bundleId: id } : { assetId: id }, cat).rap) || 0 } };
      } catch (e) { return { error: String(e?.message || e) }; }
    }
    case 'ronote:sell-prep':
      await safe(() => api.prepareSales(msg.items || []));
      return { ok: true };
    case 'ronote:sell-many': {
      const me = (await getState()).userId;
      if (!me) return { error: 'non connecté' };
      // La vente en lot et la vente rapide : Elite (27 déc.). Retirer de la vente reste ouvert à tous.
      if (!msg.off && !await safe(premiumElite, false)) return { error: 'RoNote Elite' };
      try {
        return await api.sellMany(me, msg.kind === 'bundle' ? 'bundle' : 'asset', msg.id, { price: msg.price, count: msg.count, off: !!msg.off, only: Array.isArray(msg.only) ? msg.only : null, done: msg.done || [], headers: msg.challengeHeaders || {} });
      } catch (e) {
        const done = e?.done || msg.done || [];
        if (e?.isRate) return { wait: Math.min(120, Math.ceil(Number(e.retryAfter) || 10) + 1), done };
        if (e?.challenge) {
          // Le code a servi (une copie de plus est passée) : un nouveau défi se redemande, au lieu d'échouer.
          const { challengeHeaders, ...rest } = msg;
          return askTwoStep(e.challenge, done.length > (msg.done?.length || 0) ? { ...rest, done } : msg);
        }
        return { error: String(e?.message || e) };
      }
    }

    // Accepter un trade reçu depuis le popup (deux clics côté interface).
    case 'ronote:accept': {
      const id = Number(msg.tradeId);
      if (!id) return { error: 'identifiant de trade invalide' };
      try {
        const res = await api.acceptTrade(id, msg.challengeHeaders || {});
        dropCollectibles((await getState()).userId, msg.partnerId);   // les objets ont changé de main
        // « Trade complété » arrive quand Roblox l'a vraiment conclu (Completed), ou « rejeté » (Inactive). Jusqu'au
        // 29 déc. l'alerte était coupée exprès pour son propre geste : on ne savait pas si le trade était passé.
        const state = await editStore((st, streams, replay) => {
          const list = st.snapshot?.inbound;
          if (Array.isArray(list)) st.snapshot.inbound = list.filter(t => Number(t.tradeId) !== id);
          if (!replay && st.inboundCount > 0) st.inboundCount -= 1;
        });
        await forgetCard(id);
        const settings = await getSettings();
        await setBadge(state.inboundCount, settings, false);
        // Surveillé, le trade conclu écrit sa propre ligne, avec ses chiffres.
        if (!settings.watchCompleted) await pushHistory([{
          at: Date.now(), kind: 'accepted_by_me', tradeId: id,
          partner: msg.partner || '?', partnerId: Number(msg.partnerId) || null, notified: false,
          skipped: 'accepté depuis RoNote'
        }]);
        lookSoon();
        return { ok: true, via: res.via, state };
      } catch (e) {
        if (e?.challenge) return askTwoStep(e.challenge, msg);
        return { error: String(e?.message || e), status: e?.status || 0, retryAfter: e?.retryAfter || 0 };
      }
    }

    /**
     * L'editeur de contre-offre : les limiteds des deux joueurs, exemplaire par
     * exemplaire, cotes et illustres comme dans un trade. Un inventaire prive
     * ou injoignable n'empeche pas l'autre de s'afficher.
     */
    // 25 nov. : la souris passe sur Trade ou Contre-offre : les deux inventaires commencent à se lire,
    // l'éditeur les trouve souvent déjà là au clic. Rien n'est renvoyé ; un échec n'est pas gardé (collectiblesOf).
    case 'ronote:inv-warm': {
      const state = await getState();
      const partnerId = Number(msg.partnerId);
      if (state.userId && partnerId) {
        collectiblesOf(state.userId, false, true).catch(() => {});
        collectiblesOf(partnerId).catch(() => {});
      }
      return { ok: true };
    }

    case 'ronote:counter-load': {
      const partnerId = Number(msg.partnerId);
      const state = await getState();
      if (!state.userId) return { error: 'non connecté' };
      if (!partnerId) return { error: 'partenaire inconnu' };
      // 1er déc. : un NOUVEAU trade demande d'abord à Roblox si ce joueur accepte les trades (réglages, compte limité).
      const pinned = (l) => (Array.isArray(l) ? l : []).every(i => api.isInstanceId(i?.uaid));
      const [settings, inv, can, myPremium, partnerPremium, exact] = await Promise.all([
        getSettings(),
        Promise.allSettled([collectiblesOf(state.userId, msg.fresh, true), collectiblesOf(partnerId, msg.fresh)]),
        msg.tradeId ? null : api.canTradeWith(partnerId),
        api.hasPremium(state.userId), api.hasPremium(partnerId),
        // Contre-offre : les exemplaires exacts du trade d'origine, pour marquer « parti » la bonne copie.
        msg.tradeId && !(pinned(msg.give) && pinned(msg.get)) ? tradeInstances(msg.tradeId) : null
      ]);
      const cat = await getCatalog(settings);
      // Les objets echangeables de Roblox (v2) : visages, UGC et doublons compris. Un objet du trade
      // absent d'une liste complete est parti ; d'une liste tronquee, il reste « non verifie ».
      const side = (r) => r.status !== 'fulfilled'
        ? { items: [], complete: false, error: String(r.reason?.message || r.reason) }
        : { private: r.value.private, complete: !!r.value.complete, partial: !!r.value.error,
          items: r.value.items.map(raw => resolveItem(raw, cat)) };
      const [me, them] = [side(inv[0]), side(inv[1])];
      const all = [...me.items, ...them.items];
      const thumbs = await safe(() => resolveThumbs(all.map(thumbKeysFor)), []);
      const lite = (i, n) => ({
        uaid: String(i.uaid), assetId: i.assetId, bundleId: i.bundleId, legacyAssetId: i.legacyAssetId,
        name: i.name, acronym: i.acronym,
        serial: i.serial, value: i.value, rap: i.rap, prudent: i.prudent, unknown: i.unknown, noValue: i.noValue,
        onHold: i.onHold, projected: i.projected, rare: i.rare, thumb: thumbs?.[n] || null
      });
      me.items = me.items.map((i, n) => lite(i, n));
      them.items = them.items.map((i, n) => lite(i, n + me.items.length));
      await flushThumbs();
      return { me, them, myId: state.userId, blocked: can?.canTrade === false ? can.status || 'unknown' : null,
        exact: exact ? { give: exact[state.userId] || null, get: exact[partnerId] || null } : null,
        noRobux: { give: myPremium === false, get: partnerPremium === false } };
    }

    /** Envoie la contre-offre composee dans le popup (deux clics cote interface). */
    case 'ronote:counter': {
      const id = Number(msg.tradeId);
      if (!id) return { error: 'identifiant de trade invalide' };
      const state0 = await getState();
      try {
        const res = await api.counterTrade(id, {
          myId: state0.userId, partnerId: msg.partnerId,
          give: msg.give || [], get: msg.get || [], giveRobux: msg.giveRobux, getRobux: msg.getRobux
        }, msg.challengeHeaders || {});
        // Les deux inventaires viennent de changer de main : le cache ment.
        dropCollectibles(state0.userId, msg.partnerId);
        // Le trade d'origine passe en « Countered » (Inactive) : l'etape Inactive
        // y lira ma contre-offre et rattachera le nouvel envoi, sans alerte.
        const state = await editStore((st, streams, replay) => {
          const list = st.snapshot?.inbound;
          if (Array.isArray(list)) st.snapshot.inbound = list.filter(t => Number(t.tradeId) !== id);
          if (!replay && st.inboundCount > 0) st.inboundCount -= 1;
        });
        await forgetCard(id);
        await setBadge(state.inboundCount, await getSettings(), false);
        // La contre-offre est un nouveau trade envoyé : dans les « Envoyés » tout de suite aussi.
        let newId = null;
        newId = api.createdTradeId(res.body);
        const after = newId ? await afterSend(newId, { id: Number(msg.partnerId), name: msg.partner || '', displayName: msg.partner || '' }, true) : null;
        const card = newId ? await sentCard(newId, state0.userId, msg) : null;
        await pushHistory([{
          at: Date.now(), kind: 'countered_by_me', tradeId: id, uid: state.userId,
          partner: msg.partner || '?', partnerId: Number(msg.partnerId) || null, notified: false,
          give: Number.isFinite(msg.giveValue) ? msg.giveValue : null,
          get: Number.isFinite(msg.getValue) ? msg.getValue : null,
          pct: Number.isFinite(msg.pct) ? msg.pct : null,
          skipped: 'contre-offre envoyée depuis RoNote'
        }]);
        return { ok: true, via: res.via, state: after || state, card };
      } catch (e) {
        if (e?.challenge) return askTwoStep(e.challenge, msg);
        return { error: String(e?.message || e), status: e?.status || 0, retryAfter: e?.retryAfter || 0 };
      }
    }

    /** 25 nov. : un NOUVEAU trade composé dans le popup (Profils, Deals), envoyé par l'API v2. */
    case 'ronote:send-trade': return sendNewTrade(msg);
    case 'ronote:mass': return MASS_SEND ? massMessage(msg) : { error: 'unavailable' };
    case 'ronote:update': {
      if (msg.op === 'install') return installNow();
      return { info: msg.op === 'check' ? await checkForUpdate({ force: !!msg.force }) : await updateInfo() };
    }

    // Le code de vérification en deux étapes, tapé dans le popup : on valide le défi
    // puis on rejoue l'action en attente (la contre-offre) avec les en-têtes du défi résolu.
    case 'ronote:auto-2sv':
      return siteTwoStepCode(sender);
    case 'ronote:auto-2sv-armed': {
      const uid = Number((await getState()).userId) || 0;
      return { armed: !!(uid && await openSecret(uid)) };
    }
    case 'ronote:2sv':
      return answerTwoStep(msg, sender);

    case 'ronote:track': {
      // `ids` : le popup desepingle d'un coup les suivis tombes hors de la
      // liste des 100 derniers envois. Une seule ecriture pour tout le lot.
      const ids = Array.isArray(msg.ids)
        ? msg.ids.map(Number).filter(Number.isFinite)
        : [Number(msg.tradeId)].filter(Number.isFinite);
      const state = await editStore((st) => {
        for (const id of ids) {
          if (msg.on === false) delete st.tracked[id];
          else st.tracked[id] = { at: Date.now(), partner: msg.partner || null, auto: false, counterTo: null, round: 1 };
        }
      });
      return { tracked: state.tracked };
    }
    case 'ronote:settings': {
      const settings = await saveSettings(msg.patch || {});
      await useLang(settings.lang);
      // Un journal raccourci l'est tout de suite, pas au prochain evenement.
      if (msg.patch?.historyLimit) await pushHistory([], settings.historyLimit, true);
      // L'historique d'envoi coupe : ce qui avait ete garde s'efface avec lui.
      if (msg.patch?.sentHistory === false) await clearSent();
      if (msg.patch?.syncDevices === false) await leaveSync();
      if (msg.patch?.syncDevices === true || msg.patch?.syncSettings === true || msg.patch?.syncLists === true) await safe(syncFromCloud);
      await configureAlarm(settings);
      await applySidePanel(settings);
      await safe(() => syncAdFree(settings));
      await setBadge((await getState()).inboundCount, settings, false);
      if (msg.patch?.enabled) tick('settings');
      return { settings };
    }
    // Import d'un fichier de reglages, ou remise a zero (settings: {}) : tout
    // est remplace, sauf les cles de `keep` reprises des reglages actuels.
    case 'ronote:settings-replace': {
      const cur = await getSettings();
      const raw = { ...(msg.settings || {}) };
      for (const k of msg.keep || []) if (k in cur) raw[k] = cur[k];
      const settings = await replaceSettings(raw);
      await useLang(settings.lang);
      await configureAlarm(settings);
      await applySidePanel(settings);
      await safe(() => syncAdFree(settings));
      await setBadge((await getState()).inboundCount, settings, false);
      return { settings };
    }
    case 'ronote:test': {
      const settings = await getSettings();
      await useLang(settings.lang);
      // Un trade d'exemple, jugé comme un vrai : un projected reçu, compté selon les réglages.
      const it = (name, value, extra = {}) => ({ name, value, rap: value, prudent: value, ...extra });
      const analysis = {
        basis: 'value', basisField: 'value', hasValues: true, mainGet: 14200, mainGive: 10000, pctMain: 42, pctRap: 30,
        get: { items: [it('Sparkle Time Fedora', 9000), it('Clockwork Shades', 5200, { projected: true, noValue: true })], robux: 0 },
        give: { items: [it('Dominus Empyreus', 10000)], robux: 0 }
      };
      const card = { kind: 'inbound', tradeId: 0, partner: { name: 'RoNote' }, analysis, url: 'https://www.roblox.com/trades' };
      await safe(() => B.notifications.clear('ronote:inbound:0'));   // sinon un 2e essai met à jour l'ancienne sans la montrer
      if (!await notifyTrade(card, { ...settings, desktopNotifications: true, quietHours: { enabled: false } })) {
        await notifySystem(t('Notification de test'), t('Voilà à quoi ressemblera une alerte de trade. Son et affichage OK !'));
      }
      if (!await playSoundsFor([card], settings)) await playSound(settings);
      // Bloquées dans le navigateur lui-même : les réglages le disent, au lieu d'un essai qui ne montre rien.
      return { ok: true, denied: await safe(() => B.notifications.getPermissionLevel(), 'granted') === 'denied' };
    }
    /** Bouton d'ecoute des reglages : joue une sonnerie, meme si le son est coupe. */
    case 'ronote:play': {
      const settings = await getSettings();
      return { ok: await playSound(settings, String(msg.sound || ''), { force: true }) };
    }
    case 'ronote:reset-dedup': {
      await editStore((st, streams) => {
        st.tracked = {}; st.counterHints = {}; st.myCounters = {}; st.links = {};
        for (const k of Object.keys(streams)) delete streams[k];
      });
      await tick('manual');
      return { ok: true };
    }
    case 'ronote:unmute': {
      return { settings: await saveSettings((cur) => ({ ignoredUsers: cur.ignoredUsers.filter(u => Number(u.id) !== Number(msg.userId)) })) };
    }
    case 'ronote:scraped-trade': {
      const st = await getState();
      await rememberScrapedTrade(msg.trade || {}, st.userId);
      return { ok: true };
    }

    case 'ronote:captured-trade':
      await rememberCapturedTrade(msg.tradeId, msg.detail);
      return { ok: true };

    case 'ronote:csrf':
      api.setCsrfToken(msg.token);
      return { ok: true };

    // Une page roblox.com dit quel compte y est connecte (balise user-data) :
    // un autre que le notre, et l'identite gardee en memoire ne vaut plus rien.
    case 'ronote:page-user': {
      const id = Number(msg.userId);
      if (!id) return { ok: false };
      const st = await getState();
      if (st.userId && Number(st.userId) !== id) {
        await editStore((s) => { s.meCheckedAt = 0; });
        reseedSoon();
      }
      return { ok: true };
    }

    // Retirer un compte du menu des comptes (le compte connecte reste).
    case 'ronote:forget-account': {
      const id = Number(msg.userId);
      const state = await editStore((s) => {
        s.accounts = (s.accounts || []).filter(a => Number(a.id) !== id || Number(a.id) === Number(s.userId));
      });
      return { state };
    }

    case 'ronote:diagnose': {
      if (headerRulesActive === null) await installHeaderRules();
      const id = cleanTradeId(msg.tradeId);
      const report = [{
        etape: 'en-têtes réécrits (Origin/Referer)',
        actif: headerRulesActive ? 'oui' : 'non, API declarativeNetRequest indisponible'
      }, {
        etape: 'jeton CSRF récupéré depuis une page Roblox',
        actif: api.hasCsrfToken() ? 'oui' : 'non, ouvre un onglet roblox.com'
      }, {
        etape: 'détail fourni par la page pour ce trade',
        actif: (await getCapturedTrade(id)) ? 'oui' : 'non'
      }, {
        etape: 'trade lu sur la page affichée',
        actif: (await getScrapedTrade(id, '')) ? 'oui' : 'non, ouvre ce trade sur roblox.com une fois'
      }];
      return { report: report.concat(await api.probeTradeDetail(msg.tradeId)) };
    }

    // Une page Roblox ou le popup s'ouvre : le tirage en cours, relu s'il date.
    case 'ronote:lucky-cat':
      return { luckyCat: await refreshLuckyCat(await getSettings()) };
    // L'export CSV veut tout le journal, pas les 100 lignes du popup.
    case 'ronote:flex-open': {
      // Le Studio Flex (src/flex/) lit sa carte dans storage.session : un rechargement de l'onglet la retrouve.
      // Les trois dernières commandes seulement ; rien n'est écrit dans storage.local (les onglets Roblox l'écoutent).
      if (!msg.job || !['trade', 'wallet', 'month', 'avatar'].includes(msg.job.kind)) return { error: 'carte inconnue' };
      const area = B.storage.session ?? B.storage.local;
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const { flexJobs = {} } = await area.get('flexJobs');
      const keep = Object.entries(flexJobs).sort((a, b) => (a[1].at || 0) - (b[1].at || 0)).slice(-2);
      await area.set({ flexJobs: { ...Object.fromEntries(keep), [id]: { ...msg.job, at: Date.now() } } });
      const near = sender?.tab ? { index: sender.tab.index + 1, openerTabId: sender.tab.id } : {};
      await B.tabs.create({ url: B.runtime.getURL(`flex/flex.html#${id}`), ...near });
      return { ok: true };
    }
    // Mon année (src/wrapped/) : la page demande un pas de lecture à la fois, puis les chiffres.
    case 'ronote:wrapped-open':
      await B.tabs.create({ url: B.runtime.getURL('wrapped/wrapped.html') });
      return { ok: true };
    case 'ronote:wrapped':
    case 'ronote:wrapped-prices':
    case 'ronote:wrapped-data': {
      const me = Number((await getState()).userId) || Number((await safe(() => api.getAuthenticatedUser(), null))?.id) || 0;
      const year = Number(msg.year);
      if (!me || !(year > 2000)) return { error: 'auth' };
      if (msg.type === 'ronote:wrapped-prices') return wrappedPrices(me, year, await getSettings());
      if (msg.type === 'ronote:wrapped') return wrappedStep(me, year, !!msg.fresh);
      return wrappedData(me, year, await getSettings(), (await safe(() => collectiblesOf(me, false, true), null))?.items);
    }
    case 'ronote:cabine': {
      const r = await cabine(msg);
      if (msg.op === 'save' && r.status === 200) safe(avatarChanged);
      return r;
    }
    case 'ronote:cabine-open':
      // Dans le même onglet : la flèche de retour rouvre l'éditeur avec la tenue à jour.
      await (sender?.tab ? B.tabs.update(sender.tab.id, { url: B.runtime.getURL('cabine/cabine.html' + (msg.surprise ? '#surprise' : '')) }) : B.tabs.create({ url: B.runtime.getURL('cabine/cabine.html' + (msg.surprise ? '#surprise' : '')) }));
      return { ok: true };
    case 'ronote:avatar':
      return studioAvatar(msg);
    case 'ronote:history':
      return { history: await getHistory() };
    case 'ronote:history-clear':
      await clearHistory();
      await clearSent();
      return { ok: true };
    default:
      return { error: 'message inconnu: ' + msg.type };
  }
}

/**
 * Le Studio Avatar (flex/avatar.js) : lire et enregistrer les réglages des miniatures de l'avatar.
 * Les appels partent d'ici (session, jeton CSRF, relais par un onglet roblox.com au besoin) ; tout ce
 * qui vient de la page est borné avant de partir chez Roblox.
 */
const AVATAR_RANGE = { fov: [15, 45], rot: [-60, 60], dist: { 2: [1, 2], 1: [0.5, 2] } };
const bound = (v, [lo, hi], dflt) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
/**
 * La pose d'une emote, pour le studio photo. Aucune API de Roblox ne dessine un avatar dans une pose sans
 * l'enregistrer : la pose est « prêtée » par la miniature. On l'y enregistre, on attend le nouveau rendu
 * (30 s au plus), puis on remet exactement les réglages d'avant (ou ceux de Roblox par défaut). Tout se fait
 * ici, pas dans l'onglet : fermer le Studio en cours de route n'empêche pas la remise.
 */
let poseBusy = false;
async function borrowPose(type, emoteId) {
  const emote = Math.trunc(Number(emoteId));
  if (!Number.isSafeInteger(emote) || emote <= 0) return { error: 'ID' };
  if (poseBusy) return { error: 'busy' };
  poseBusy = true;
  const kind = type === 2 ? 'avatar' : 'avatar-headshot';
  let url = '', restored = true;
  try {
    const uid = Number((await api.getAuthenticatedUser())?.id);
    if (!uid) return { error: 'login' };
    const before = (await api.thumbnailCustomizations())?.avatarThumbnailCustomizations?.find(c => Number(c.thumbnailType) === type) || null;
    const start = await api.avatarThumbnail(uid, kind).catch(() => null);
    if (Number(before?.emoteAssetId) === emote && start?.state === 'Completed') url = start.imageUrl;       // déjà la pose enregistrée
    else {
      const camera = before?.camera || { fieldOfViewDeg: 30, yRotDeg: 0, distanceScale: 1 };
      try {
        await api.saveThumbnailCustomization({ thumbnailType: type, emoteAssetId: emote, camera });
        await api.redrawThumbnail().catch(() => {});
        for (let n = 0; n < 20 && !url; n++) {
          await new Promise(r => setTimeout(r, 1500));
          const th = await api.avatarThumbnail(uid, kind).catch(() => null);
          if (th?.state === 'Completed' && th.imageUrl && th.imageUrl !== start?.imageUrl) url = th.imageUrl;
        }
      } finally {
        const restore = () => (before
          ? api.saveThumbnailCustomization({ thumbnailType: type, emoteAssetId: Number(before.emoteAssetId) || 0, camera: before.camera })
          : api.resetThumbnailCustomization(type));
        restored = await restore().then(() => true, () => restore().then(() => true, () => false));   // une 2e chance
        await api.redrawThumbnail().catch(() => {});
      }
    }
    const name = (await api.assetDetails(emote).catch(() => null))?.Name || '';
    return url ? { imageUrl: url, name, restored } : { error: 'timeout', restored };
  } catch (e) {
    return { error: e?.message || String(e), restored };
  } finally {
    poseBusy = false;
  }
}

async function studioAvatar(msg) {
  const type = Number(msg.thumbType) === 1 ? 1 : 2;
  try {
    switch (msg.op) {
      case 'load': {
        const me = await api.getAuthenticatedUser();
        const [custom, emotes] = await Promise.all([
          api.thumbnailCustomizations().catch(() => null),
          api.equippedEmotes().catch(() => [])
        ]);
        const list = (custom?.avatarThumbnailCustomizations || []);
        // L'emote enregistrée n'est pas forcément équipée : son nom vient du catalogue.
        const names = {};
        for (const c of list) {
          const id = Number(c.emoteAssetId);
          if (id && !(emotes || []).some(e => Number(e.assetId) === id)) names[id] = (await api.assetDetails(id).catch(() => null))?.Name || '#' + id;
        }
        return { me: { id: Number(me?.id) || 0, name: String(me?.name || ''), displayName: String(me?.displayName || '') }, custom: list, emotes: emotes || [], names };
      }
      case 'thumb':
        return { thumb: await api.avatarThumbnail(Number(msg.userId), msg.kind === 'avatar' ? 'avatar' : 'avatar-headshot') };
      case 'meta3d':
        return { meta: await api.avatar3dMeta(Number(msg.userId)) };
      case 'save': {
        const s = msg.settings || {};
        const emote = Math.trunc(Number(s.emote));
        const body = {
          thumbnailType: type,
          emoteAssetId: Number.isSafeInteger(emote) && emote > 0 ? emote : 0,
          camera: { fieldOfViewDeg: bound(s.fov, AVATAR_RANGE.fov, 30), yRotDeg: bound(s.rot, AVATAR_RANGE.rot, 0), distanceScale: bound(s.dist, AVATAR_RANGE.dist[type], 1) }
        };
        await api.saveThumbnailCustomization(body);
        await api.redrawThumbnail().catch(() => {});      // limité par Roblox : l'enregistrement redessine de toute façon
        if (type === 1) safe(avatarChanged);
        return { ok: true, saved: body };
      }
      case 'reset':
        await api.resetThumbnailCustomization(type);
        await api.redrawThumbnail().catch(() => {});
        if (type === 1) safe(avatarChanged);
        return { ok: true };
      case 'pose':
        return borrowPose(type, msg.emote);
      default:
        return { error: 'opération inconnue' };
    }
  } catch (e) {
    return { error: e?.message || String(e) };
  }
}

// Les regles de session ne survivent pas au redemarrage du navigateur : on les
// repose a chaque reveil du worker, avant la premiere requete.
installHeaderRules().finally(() => tick('boot'));
// Chrome perd parfois une alarme (mise à jour, plantage) : sans elle, plus rien ne réveille le worker.
safe(async () => { if (!await safe(() => B.alarms.get(ALARM), true)) await configureAlarm(await getSettings()); });


/* ------------- inventaires de la contre-offre, gardes une minute ------------ */

const COLLECTIBLES_TTL = 60 * 1000;
// 25 nov. : mon inventaire ne change que par mes trades, qui vident ce cache (envoi, contre-offre, acceptation)
const MY_COLLECTIBLES_TTL = 3 * 60 * 1000;
const collectiblesCache = new Map();   // userId -> { at, p }

/**
 * Rouvrir l'editeur (ou en ouvrir un autre avec le meme joueur) ne recharge
 * pas jusqu'a 10 pages d'inventaire : la meme promesse sert pendant une
 * minute, et deux ouvertures simultanees n'en font qu'une. Un echec ou un
 * inventaire incomplet n'est pas garde.
 */
function collectiblesOf(userId, fresh = false, mine = false) {
  const uid = Number(userId);
  const hit = collectiblesCache.get(uid);
  if (!fresh && hit && Date.now() - hit.at < (mine ? MY_COLLECTIBLES_TTL : COLLECTIBLES_TTL)) return hit.p;
  const p = api.getTradableItems(uid);
  // Chaque survol du bouton Trade (inv-warm) en ajoute un : les entrées expirées partent au fil de l'eau.
  for (const [k, v] of collectiblesCache) if (Date.now() - v.at > MY_COLLECTIBLES_TTL) collectiblesCache.delete(k);
  collectiblesCache.set(uid, { at: Date.now(), p });
  p.then((v) => {
    if (!v?.complete && !v?.private) collectiblesCache.delete(uid);
    else if (!mine && !v.private) getSettings().then(s => s.neuronalShare && s.neuronalShareInv && noteInventory(uid, v.items)).catch(() => {});
  }, () => collectiblesCache.delete(uid));
  return p;
}

/**
 * Les exemplaires exacts d'un trade (api.getTradeInstances), gardés en mémoire : les objets d'un trade ne changent
 * jamais, une requête par trade ouvert suffit. `null` si la v2 ne répond pas (on retombe sur objet + série), sans le garder.
 */
const instancesCache = new Map();
function tradeInstances(tradeId) {
  const id = Number(tradeId);
  if (!id) return Promise.resolve(null);
  if (!instancesCache.has(id)) {
    if (instancesCache.size >= 40) instancesCache.delete(instancesCache.keys().next().value);
    instancesCache.set(id, api.getTradeInstances(id).catch(() => { instancesCache.delete(id); return null; }));
  }
  return instancesCache.get(id);
}

function dropCollectibles(...ids) {
  for (const id of ids) collectiblesCache.delete(Number(id));
}
