/**
 * ==========================================================================
 *  LES CARTES DE TRADE
 * --------------------------------------------------------------------------
 *  Un trade evalue : son detail brut (Roblox, ou a defaut la page Roblox),
 *  l'analyse faite avec les cotes du moment, le portrait du partenaire et les
 *  vignettes. Le service worker en fabrique pour ses notifications, le popup
 *  en demande pour ses listes : les deux passent par ici, et par le meme cache.
 * ==========================================================================
 */
import { B, safe } from '../common/shim.js';
import * as api from '../common/api.js';
import { ApiError } from '../common/api.js';
import { getState } from '../common/state.js';
import { analyze, verdict, thumbKeysFor, missingValueAssetIds, unresolvedAssetIds } from '../common/analysis.js';
import { resolveThumbs } from '../common/thumbs.js';
import { newestEntries, serialQueue, stableJson } from '../common/utils.js';
import { normStatus } from './tracker.js';

const DETAIL_KEEP = 7 * 24 * 60 * 60 * 1000;   // le contenu d'un trade ne change jamais
const DETAIL_CAP = 150;

/* ==================== details fournis par la page ===================== */

const CAPTURED_CAP = 60;
const CAPTURED_FRESH = 10 * 60 * 1000;   // meme detail recu il y a moins de 10 min : rien a reecrire

// Les messages de la page arrivent en rafale, et chacun lit, modifie puis
// reecrit la meme cle : en file, aucun n'efface l'ajout du precedent.
const pageWrites = serialQueue();

/** Un numero de trade tel que la page ou l'utilisateur l'ecrit : chiffres seuls. */
export const cleanTradeId = (id) => String(id ?? '').replace(/[^0-9]/g, '');

/**
 * La page Roblox affiche sans probleme les trades que l'API refuse de nous
 * servir. On conserve donc ce qu'elle recupere : c'est la source la plus fiable
 * qui soit, puisque c'est exactement ce que l'utilisateur voit.
 */
export function rememberCapturedTrade(tradeId, detail) {
  const id = cleanTradeId(tradeId);
  if (!id || !detail) return;
  return pageWrites(async () => {
    const { captured } = await B.storage.local.get('captured');
    const prev = captured?.[id];
    // La page redemande souvent le trade qu'elle affiche.
    if (prev && Date.now() - prev.at < CAPTURED_FRESH && stableJson(prev.detail) === stableJson(detail)) return;
    await B.storage.local.set({ captured: newestEntries({ ...captured, [id]: { at: Date.now(), detail } }, CAPTURED_CAP) });
  });
}

/**
 * Trade lu directement sur la page. On le convertit au format interne : les
 * identifiants suffisent, les cotes viennent ensuite de Rolimon's comme pour
 * n'importe quel autre trade.
 */
export function rememberScrapedTrade(trade, myId) {
  const items = (list) => (list || []).map(i => ({
    id: null, assetId: Number(i.assetId) || 0, bundleId: Number(i.bundleId) || 0,
    name: i.name || '', recentAveragePrice: 0, serialNumber: null
  }));

  // Quelle colonne est la mienne ? La page cite un profil dans chacune : si
  // c'est le mien qui figure dans la seconde, les colonnes sont inversees par
  // rapport a l'ordre de lecture. Sans ce repere, un trade replie sur la page
  // pouvait s'afficher a l'envers : gain lu comme perte.
  const uids = Array.isArray(trade.userIds) ? trade.userIds : [];
  const has = (i) => myId && (uids[i] || []).some(id => Number(id) === Number(myId));
  const swapped = has(1) && !has(0);
  const mine = swapped ? trade.get : trade.give;
  const theirs = swapped ? trade.give : trade.get;

  const detail = {
    id: trade.tradeId || 0,
    offers: [
      { user: { id: myId }, userAssets: items(mine), robux: 0 },
      { user: { id: -1, name: trade.handle, displayName: trade.handle }, userAssets: items(theirs), robux: 0 }
    ],
    fromPage: true
  };
  return pageWrites(async () => {
    const { scraped } = await B.storage.local.get('scraped');
    const next = { ...scraped };
    // La page relit sans cesse la carte qu'elle affiche : le même trade, lu il y a peu, ne réécrit pas tout.
    const keys = [trade.tradeId ? 'id:' + trade.tradeId : '', trade.handle ? 'h:' + trade.handle.toLowerCase() : ''].filter(Boolean);
    const same = (k) => scraped?.[k] && Date.now() - scraped[k].at < CAPTURED_FRESH && stableJson(scraped[k].detail) === stableJson(detail);
    if (keys.length && keys.every(same)) return;
    for (const k of keys) next[k] = { at: Date.now(), detail };
    await B.storage.local.set({ scraped: newestEntries(next, CAPTURED_CAP) });
  });
}

/** Retrouve un trade lu sur la page, par identifiant ou par partenaire. */
export async function getScrapedTrade(tradeId, partnerName) {
  const { scraped } = await B.storage.local.get('scraped');
  if (!scraped) return null;
  return scraped['id:' + tradeId]?.detail
    || (partnerName ? scraped['h:' + String(partnerName).toLowerCase()]?.detail : null)
    || null;
}

export async function getCapturedTrade(tradeId) {
  const { captured } = await B.storage.local.get('captured');
  return captured?.[String(tradeId)]?.detail || null;
}

/* ============================== le cache =============================== */

/**
 * LE CACHE DES TRADES.
 *
 * Le contenu d'un trade ne change jamais : ce qu'on donne et ce qu'on recoit
 * est fixe a sa creation. Seule l'ANALYSE depend de l'exterieur : la table des
 * cotes et deux reglages. On garde donc le detail brut 7 jours avec la fiche :
 *   - memes cotes, memes reglages  -> la fiche sert telle quelle ;
 *   - cotes revisees               -> l'analyse est refaite sur le detail garde,
 *                                     sans redemander le trade a Roblox.
 * L'ancienne regle (tout jeter apres 10 minutes) faisait recharger chaque trade
 * a chaque ouverture du popup, un appel reseau par carte.
 */
const memDetails = new Map(); // tradeId -> {at, sig, detail, card}
const dirtyIds = new Set();  // fiches a reecrire : seules elles partent au stockage
let detailsDirty = false;    // l'index (la liste des ids gardes) est a reecrire
let detailsLoaded = false;   // le cache stocke a ete fusionne en memoire
let detailsLoading = null;   // lecture en cours : deux demandes simultanees ne la doublent pas
let detailsSaveTimer = null;
let storedIds = [];          // les ids que le stockage contient, d'apres l'index

/**
 * UNE CLE PAR TRADE (12 dec.). Le cache tenait dans une seule cle `details` (~1 Mo pour 150 trades) : chaque
 * nouveau trade la reecrivait en entier, et chaque onglet roblox.com qui ecoute le stockage recevait l'ancienne
 * et la nouvelle valeur (2 Mo). Chaque fiche a maintenant sa cle `dc:<id>` (~7 Ko), et `detailIds` les liste.
 */
const DC = 'dc:';
const INDEX = 'detailIds';
const LEGACY = 'details';

/**
 * Lu une fois par vie du worker. Le test porte sur un drapeau, pas sur la
 * taille de la memoire : une carte ajoutee avant la lecture (un trade suivi
 * resolu au reveil) faisait croire le cache charge, et la sauvegarde suivante
 * remplacait les 150 trades gardes par cette seule carte.
 */
export async function loadDetailCache() {
  if (detailsLoaded) return;
  if (!detailsLoading) {
    detailsLoading = (async () => {
      const got = await B.storage.local.get([INDEX, LEGACY]);
      storedIds = Array.isArray(got[INDEX]) ? got[INDEX].map(Number) : [];
      const recs = storedIds.length ? await B.storage.local.get(storedIds.map(id => DC + id)) : {};
      const all = Object.entries(recs).map(([k, rec]) => [k.slice(DC.length), rec]);
      // L'ancienne cle unique : reprise une fois, ecrite fiche par fiche a la sauvegarde suivante.
      const legacy = got[LEGACY] && typeof got[LEGACY] === 'object' ? Object.entries(got[LEGACY]) : [];
      const now = Date.now();
      for (const [id, rec] of [...all, ...legacy]) {
        const n = Number(id);
        if (now - (rec?.at || 0) >= DETAIL_KEEP || memDetails.has(n)) continue;
        memDetails.set(n, rec);
        if (!storedIds.includes(n)) dirtyIds.add(n);
      }
      if (got[LEGACY] !== undefined) detailsDirty = true;
      detailsLoaded = true;
    })().finally(() => { detailsLoading = null; });
  }
  await detailsLoading;
}

/**
 * Pendant que le popup charge ses listes lot par lot, on ecrit une fois a la
 * fin plutot qu'apres chaque lot.
 */
export function saveDetailCacheSoon() {
  clearTimeout(detailsSaveTimer);
  detailsSaveTimer = setTimeout(() => { saveDetailCache(); }, 1500);
}

export async function saveDetailCache() {
  clearTimeout(detailsSaveTimer);
  if (!detailsDirty && !dirtyIds.size) return;
  // Jamais sans le cache stocke : l'index ecrit depuis la memoire seule oublierait les fiches gardees.
  await loadDetailCache();
  const now = Date.now();
  const keep = [...memDetails.entries()]
    .filter(([, rec]) => now - (rec?.at || 0) < DETAIL_KEEP)
    .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
    .slice(0, DETAIL_CAP);
  const ids = keep.map(([id]) => id);
  const kept = new Set(ids);
  for (const id of [...memDetails.keys()]) if (!kept.has(id)) memDetails.delete(id);
  const write = {};
  for (const id of dirtyIds) if (kept.has(id)) write[DC + id] = memDetails.get(id);
  const gone = storedIds.filter(id => !kept.has(id)).map(id => DC + id);
  if (detailsDirty || gone.length || ids.some(id => !storedIds.includes(id))) write[INDEX] = ids;
  dirtyIds.clear();
  detailsDirty = false;
  // Fiches d'abord, index ensuite : un worker coupe entre les deux laisse au pire une fiche orpheline, jamais un id sans fiche.
  if (Object.keys(write).length) await B.storage.local.set(write);
  storedIds = ids;
  if (gone.length) await B.storage.local.remove(gone);
  if ((await B.storage.local.get(LEGACY))[LEGACY] !== undefined) await B.storage.local.remove(LEGACY);
}

/** Un trade refuse ou annule quitte le cache : la lecture suivante ne le ramene pas. */
export async function forgetCard(tradeId) {
  await loadDetailCache();
  memDetails.delete(Number(tradeId));
  dirtyIds.delete(Number(tradeId));
  detailsDirty = true;
  await saveDetailCache();
}

/** Changement de compte : le cache stocke est vide, la memoire suit. */
export async function resetCards() {
  await loadDetailCache();
  const keys = [...new Set([...storedIds, ...memDetails.keys()])].map(id => DC + id);
  memDetails.clear();
  dirtyIds.clear();
  detailsDirty = false;
  storedIds = [];
  await B.storage.local.remove([...keys, INDEX, LEGACY]);
}

/** Les details bruts gardes en memoire, du plus recent au plus ancien. */
export const knownDetails = () => [...memDetails.entries()]
  .map(([id, r]) => ({ id: String(id), at: r?.at || 0, detail: r?.detail }));

/** Le detail brut d'un trade s'il est deja en cache, sans aucun appel. */
export const cachedDetail = (id) => memDetails.get(Number(id))?.detail || null;

/** Les fiches gardees (apres loadDetailCache), sans aucun appel : l'historique d'envoi (sent.js). */
export const cachedCards = () => [...memDetails.values()].map(r => r.card).filter(Boolean);

/* ============================== cartes ================================= */

/** Ce dont depend l'analyse d'un trade : la table des cotes et deux reglages. */
const analysisSig = (cat, settings) =>
  [cat?.ts || 0, cat?.ratio || 0, settings?.valueBasis || 'value', settings?.robuxTax !== false,
    settings?.valueSource || 'rolimons', cat?.ruTs || 0, 4].join('|');   // 4 : RoUtility toujours affiché en mode « les deux » (30 nov.)

/** Fiche complete a partir d'un detail deja recupere (aucun appel superflu). */
const PICS_MS = 1500;   // une notification n'attend pas ses images plus longtemps
export async function makeCard(detail, kind, myId, cat, settings, prev = null) {
  // 1) Assets qu'aucune table ne connait : depuis la bascule des visages en
  //    bundles, l'objet echange peut n'etre que le CONTENU d'un bundle. On
  //    fait le pont assetId -> bundleId via le catalogue Roblox.
  const unresolved = unresolvedAssetIds(detail, cat);
  const bundleIds = unresolved.length ? await safe(() => api.resolveBundleIds(unresolved), null) : null;

  // 2) Toujours aucun chiffre apres ca : dernier filet, le RAP officiel Roblox.
  const missing = missingValueAssetIds(detail, cat, bundleIds);
  const extra = missing.length ? await safe(() => api.getResaleRaps(missing), null) : null;

  const analysis = analyze(detail, myId, cat, extra, bundleIds, settings);

  // Detail recupere mais aucun objet reconnu : c'est que le format de reponse a
  // change. On remonte les cles reellement recues plutot qu'une carte vide,
  // pour pouvoir corriger le normaliseur sans deviner.
  const nbItems = analysis.give.items.length + analysis.get.items.length;
  const nbRobux = analysis.give.robux + analysis.get.robux;
  if (!nbItems && !nbRobux) {
    const top = Object.keys(detail || {}).join(', ') || '(vide)';
    const off = detail?.offers;
    const offInfo = Array.isArray(off)
      ? `${off.length} offre(s)${off[0] ? ' [' + Object.keys(off[0]).join(', ') + ']' : ''}`
      : `offers=${typeof off}`;
    const firstItem = off?.[0]?.userAssets?.[0] || off?.[0]?.items?.[0];
    const itemInfo = firstItem ? ` · objet [${Object.keys(firstItem).join(', ')}]` : '';
    throw new Error(`format inattendu : racine [${top}] · ${offInfo}${itemInfo}`);
  }

  const partner = analysis.partner || {};
  const items = [...analysis.give.items, ...analysis.get.items];

  // Vignettes et portrait en parallele : ce sont des conforts, ils ne doivent
  // jamais faire perdre la carte ni retarder les deux autres appels.
  const pics = Promise.all([
    // Portrait deja connu (fiche precedente du meme trade) : pas de nouvel appel.
    partner.id ? (prev?.headshot || safe(() => api.getUserHeadshot(partner.id), null)) : null,
    safe(() => resolveThumbs(items.map(thumbKeysFor)), [])
  ]);
  const [headshot, thumbs] = await Promise.race([pics, new Promise(r => setTimeout(r, PICS_MS, [null, null]))]);
  items.forEach((it, i) => { it.thumb = thumbs?.[i] || null; });

  const card = {
    tradeId: Number(detail.id),
    kind,
    partner,
    headshot,
    created: detail.created,
    expiration: detail.expiration,
    status: normStatus(detail.status),
    analysis,
    verdict: verdict(analysis),
    url: api.TRADE_URL(detail.id)
  };
  // La table Rolimon's est relue toutes les 5 min (nouveau `ts`) : la fiche refaite est le plus souvent identique,
  // et réécrire tout le cache (quelques centaines de Ko, diffusés à chaque onglet) pour rien coûtait cher.
  const old = memDetails.get(card.tradeId)?.card;
  memDetails.set(card.tradeId, { at: Date.now(), sig: analysisSig(cat, settings), detail, card });
  if (!old || stableJson(old) !== stableJson(card)) dirtyIds.add(card.tradeId);
  // Images arrivées trop tard pour la notification : la fiche gardée les prend, le popup les montrera.
  if (!thumbs) pics.then(([face, list]) => {
    card.headshot = face;
    items.forEach((it, i) => { it.thumb = list?.[i] || null; });
    dirtyIds.add(card.tradeId);
    saveDetailCacheSoon();
  });
  return card;
}

/** Etiquette l'etape qui a echoue : sans ca, un echec est indiagnosticable. */
async function step(label, fn) {
  try { return await fn(); }
  catch (e) {
    // Une ApiError garde sa classe : safeCard doit reconnaître un 429 (sinon : carte vide notifiée, jamais refaite).
    if (e instanceof ApiError) { e.message = `${label}: ${e.message}`; throw e; }
    throw new Error(`${label}: ${e?.message || e}`);
  }
}

export const liteTrade = (t) => ({
  tradeId: Number(t.id), partner: t.user, created: t.created,
  expiration: t.expiration, status: normStatus(t.status)
});

/** Ce que les listes de trades savent deja de chacun : la v2 ne renvoie aucune date. */
export function snapshotHints(state) {
  const hints = new Map();
  for (const k of ['inbound', 'outbound', 'completed']) {
    for (const t of state.snapshot?.[k] || []) {
      const id = Number(t.tradeId);
      if (!hints.has(id)) hints.set(id, { tradeId: id, created: t.created, expiration: t.expiration, status: t.status, partner: t.partner });
    }
  }
  return hints;
}

export async function buildCard(tradeId, kind, myId, cat, settings, { force = false, hint = null } = {}) {
  await loadDetailCache();
  const cached = memDetails.get(Number(tradeId));
  if (!force && cached?.card?.analysis) {
    if (cached.sig === analysisSig(cat, settings)) return { ...cached.card, kind };
    if (cached.detail) {
      return step('analyse', () => makeCard(cached.detail, kind, myId, cat, settings, cached.card));
    }
  }
  const meta = hint || snapshotHints(await getState()).get(Number(tradeId)) || null;
  let detail;
  try {
    detail = await step('détail du trade', () => api.getTrade(tradeId, meta));
  } catch (e) {
    // Replis successifs, du plus fidele au plus approximatif :
    //  1. la reponse que la page Roblox a elle-meme recue ;
    //  2. ce qui est affiche a l'ecran (identifiants lus dans les liens).
    const fromPage = await getCapturedTrade(tradeId)
      || await getScrapedTrade(String(tradeId), meta?.partner?.name || '');
    if (!fromPage) throw e;
    detail = api.normalizeTradeDetail({ ...fromPage, id: fromPage.id || tradeId }, meta);
  }
  return step('analyse', () => makeCard(detail, kind, myId, cat, settings));
}

/** Carte minimale quand le detail n'est pas recuperable (trade deja parti). */
export function stubCard(t, kind) {
  return {
    tradeId: Number(t.id), kind, partner: t.user || {}, headshot: null,
    created: t.created, status: normStatus(t.status), analysis: null,
    url: api.TRADE_URL(t.id)
  };
}

/**
 * `safe()` avale tout : y compris une limite de debit. Dix trades neufs, c'est
 * alors dix appels condamnes d'avance, chacun avec son attente, et aucun
 * backoff pose : la limite se prolonge toute seule. Ici, un 429 ressort, le
 * cycle l'attrape et met la pause qu'il faut. Le reste est avale comme avant.
 */
export async function safeCard(fn, fallback = null) {
  try { return await fn(); }
  catch (e) {
    if (e instanceof ApiError && e.isRate) throw e;
    console.debug('[RoNote] safeCard():', e?.message || e);
    return fallback;
  }
}
