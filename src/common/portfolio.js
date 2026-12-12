/**
 * ==========================================================================
 *  LE PORTEFEUILLE
 * --------------------------------------------------------------------------
 *  Rolimon's publie LA valeur d'un compte : celle que lit toute la communaute
 *  du trade. On la prend telle quelle, parce que la recalculer soi-meme
 *  sous-compte : Rolimon's valorise en interne des UGC limiteds qu'il ne
 *  publie pas dans son catalogue public.
 *
 *  Jusqu'en septembre 2026, cette valeur etait fausse pour les visages
 *  convertis en bundles DynamicHead (visages echanges encore comptes,
 *  visages recus invisibles), et RoNote la corrigeait en croisant les
 *  bundles Roblox du joueur. Rolimon's compte desormais les visages d'apres
 *  les bundles reellement possedes : sa valeur est juste, et la correction
 *  n'a plus lieu d'etre. Il continue de les lister sous leur ANCIEN assetId,
 *  que le pont de roli.js rattache a leur bundle (voir revalue.js).
 *
 *  Deux appels a Rolimon's, aucun a Roblox : le profil (valeur, RAP, rang)
 *  et l'inventaire, qui donne la liste des objets.
 * ==========================================================================
 */
import * as api from './api.js';
import { readEntry } from './roli.js';
import { holdingsOf, revisionFor } from './revalue.js';

/**
 * Les chiffres de Rolimon's et la liste des objets du compte.
 *
 * `own` : c'est le compte connecté. Quand Rolimon's n'en voit rien (voir `unseen`), son inventaire Roblox
 * prend le relais (12 déc., MYd : un nouvel utilisateur voyait « N/A » au lieu de son portefeuille).
 */
export async function buildPortfolio(userId, cat, { own = false } = {}) {
  const report = await rolimonsReport(userId, cat);
  if (!own || !report.userId || report.terminated || !unseen(report)) return report;
  const inv = await api.getTradableItems(report.userId).catch(() => null);
  return (inv && fromOwnInventory(report, inv, cat)) || report;
}

/**
 * Rolimon's ne voit rien d'utile : joueur introuvable ou profil injoignable sans inventaire, compte jamais
 * scanné (sa première lecture rend value `null` et lance seulement le scan), inventaire privé, ou scan à 0
 * (souvent un scan d'avant les premiers limiteds).
 */
const unseen = (r) => (r.rolimons ? r.private || !r.rolimons.scannedAt || !r.value : !r.items.length);

/**
 * Le rapport d'après l'inventaire Roblox du compte connecté (`getTradableItems`, la liste de l'éditeur de
 * trade : visages sous leur bundle, UGC et doublons compris), chiffré au catalogue comme `fromInventory`.
 * Un objet que le catalogue ne cote pas (limited UGC, catalogue injoignable) est compté au RAP que Roblox
 * donne dans l'inventaire, comme un objet sans value.
 * `null` si l'inventaire est illisible, ou s'il n'y a rien à chiffrer alors que Rolimon's a un profil (son
 * rapport reste). Sans profil et sans rien à chiffrer : un relevé à 0, pour que le popup affiche « Aucun
 * limited coté » au lieu de redemander le calcul à chaque ouverture.
 *
 * @param was  le rapport de Rolimon's, dont on garde ce qu'il sait (privé, rang, profil)
 * @param inv  rendu de api.getTradableItems  { private, items: [{ assetId, bundleId, name, recentAveragePrice, onHold }], complete }
 */
export function fromOwnInventory(was, inv, cat) {
  if (!inv || inv.private) return null;
  const holdings = {}, first = {};
  for (const i of inv.items || []) {
    const key = i.bundleId ? 'b:' + i.bundleId : 'a:' + i.assetId;
    holdings[key] = (holdings[key] || 0) + 1;
    first[key] ||= i;
  }
  const listed = portfolioItems(holdings, cat);
  const known = new Set(listed.items.map(i => i.key));
  for (const [key, count] of Object.entries(holdings)) {
    const rap = Number(first[key].recentAveragePrice) || 0;
    if (known.has(key) || !rap) continue;
    listed.items.push({
      key, kind: key[0] === 'b' ? 'bundle' : 'asset', id: Number(key.slice(2)), faceAssetId: 0,
      name: first[key].name || '#' + key.slice(2), acronym: '', value: rap, rap, noValue: true,
      demand: -1, trend: -1, projected: false, rare: false,
      count, total: rap * count, totalRap: rap * count, change: null
    });
    listed.unrated -= count;
  }
  listed.items.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  if (!listed.items.length && was.rolimons) return null;
  return {
    ...was, ...listed, holdings,
    ok: true, estimated: true, own: true, partial: !inv.complete,
    value: listed.items.reduce((s, i) => s + i.total, 0),
    rap: listed.items.reduce((s, i) => s + i.totalRap, 0),
    countedItems: inv.items.length, holds: inv.items.filter(i => i.onHold).length,
    reason: "Rolimon's ne voit pas cet inventaire : total calculé depuis l'inventaire Roblox"
  };
}

async function rolimonsReport(userId, cat) {
  const base = emptyReport(userId);
  base.ok = false;
  if (!base.userId) return { ...base, reason: 'utilisateur inconnu' };

  const [infoR, assetsR] = await Promise.allSettled([
    api.getPlayerInfo(userId),
    api.getPlayerAssets(userId)
  ]);
  const info = infoR.status === 'fulfilled' ? infoR.value : null;
  const counted = assetsR.status === 'fulfilled' ? assetsR.value : null;

  if (!info) {
    // Le profil peut tomber seul (page anti-robot de Cloudflare devant
    // `playerinfo`, alors que `playerassets` repond) : l'inventaire suffit a
    // lister les objets et a chiffrer le compte au catalogue. Sans lui, rien.
    if (counted && !counted.private && !counted.terminated) return fromInventory(base, counted, cat);
    if (counted?.private) return { ...base, private: true, estimated: true, reason: "inventaire privé, Rolimon's ne publie rien" };
    return { ...base, reason: String(infoR.reason?.message || "profil Rolimon's injoignable") };
  }
  if (info.terminated) return { ...base, terminated: true, reason: 'compte supprimé' };
  if (info.private || counted?.private) {
    return {
      ...base, private: true, rolimons: info,
      value: info.value, rap: info.rap, rank: info.rank,
      reason: "inventaire privé, Rolimon's ne publie rien"
    };
  }
  return fromRolimons(base, info, counted, cat);
}

/**
 * Le rapport, isole du reseau pour pouvoir etre teste sur de vraies donnees.
 *
 * @param out      squelette de rapport (emptyReport)
 * @param info     profil Rolimon's  { value, rap, rank }
 * @param counted  ce que Rolimon's compte  { counts: {assetId: n}, holds, scannedAt }  (ou null)
 * @param cat      catalogue (roli.js) avec le pont faceOf / bundleOf
 */
export function fromRolimons(out, info, counted, cat) {
  const report = {
    ...out,
    ok: true,
    rolimons: info,
    rank: info.rank,
    value: info.value,
    rap: info.rap,
    countedItems: counted ? Object.values(counted.counts).reduce((s, n) => s + n, 0) : 0,
    holds: counted?.holds?.length || 0,
    // Date du dernier releve de la courbe Rolimon's : la page qui la porte
    // n'est relue que si ce releve est plus recent que la serie gardee.
    chartScannedAt: counted?.scannedAt || 0,
    // Ce que le joueur detient, sous les cles des revisions de cote : c'est ce
    // que croise l'alerte de reevaluation. `null` si l'inventaire n'a pas
    // repondu, pour ne pas confondre « rien possede » et « rien su ».
    holdings: counted ? holdingsOf(counted, cat) : null
  };
  // Les memes objets, prets a afficher : la liste de l'onglet Portefeuille.
  Object.assign(report, portfolioItems(report.holdings, cat));
  if (!counted) {
    report.partial = true;
    report.reason = "inventaire Rolimon's indisponible";
  }
  return report;
}

/**
 * Le rapport sans le profil Rolimon's : objets listes comme d'habitude, value
 * et RAP additionnes depuis le catalogue public. Ce total sous-compte un peu
 * (UGC limiteds non publies) : `estimated` le dit, et le prochain profil
 * joignable reprend la main. Pas de rang : seul le profil le donne.
 */
export function fromInventory(out, counted, cat) {
  const report = fromRolimons(out, { value: 0, rap: 0, rank: 0 }, counted, cat);
  report.rolimons = null;
  report.estimated = true;
  report.value = report.items.reduce((s, i) => s + i.total, 0);
  report.rap = report.items.reduce((s, i) => s + i.totalRap, 0);
  report.reason = "profil Rolimon's injoignable : total calculé au catalogue";
  return report;
}

/** Squelette de rapport, expose pour les tests. */
export function emptyReport(userId) {
  return {
    at: Date.now(), userId: Number(userId) || 0,
    ok: true, partial: false, reason: '',
    private: false, terminated: false,
    rolimons: null,
    value: 0, rap: 0, rank: 0,
    countedItems: 0, holds: 0,
    holdings: null,
    items: [], unrated: 0
  };
}

/**
 * Les objets du portefeuille, une ligne par objet : ce que l'onglet
 * Portefeuille liste, trie et filtre. Construit sur `holdings` : un visage
 * y figure sous son bundle, avec l'image plate de son ancien asset.
 *
 * Un objet que le catalogue public de Rolimon's ne cote pas (certains UGC
 * limiteds) n'a ni nom ni cote a montrer : il est compte dans `unrated`.
 *
 * @param holdings  rendu de holdingsOf  { 'a:<assetId>': n, 'b:<bundleId>': n }
 * @param cat       catalogue (roli.js), revisions de cote comprises
 * @returns {{ items: object[], unrated: number }}  items du plus gros total au plus petit
 */
export function portfolioItems(holdings, cat) {
  const assets = cat?.assets || {};
  const bundles = cat?.bundles || {};
  const faceOf = cat?.faceOf || {};
  const bundleOf = cat?.bundleOf || {};
  const items = [];
  let unrated = 0;

  for (const [key, n] of Object.entries(holdings || {})) {
    const count = Number(n) || 0;
    if (count <= 0) continue;
    const bundle = key.startsWith('b:');
    const id = key.slice(2);
    // Ancien asset du visage : c'est son image plate et sa page Rolimon's.
    const face = bundle ? (faceOf[id] || '') : (bundleOf[id] ? id : '');
    const e = bundle
      ? readEntry(bundles[id]) || (face ? readEntry(assets[face]) : null)
      : readEntry(assets[id]);
    if (!e) { unrated += count; continue; }

    items.push({
      key, kind: bundle ? 'bundle' : 'asset', id: Number(id),
      faceAssetId: Number(face) || 0,
      name: e.name, acronym: e.acronym,
      value: e.value, rap: e.rap, noValue: e.noValue,
      demand: e.demand, trend: e.trend, projected: e.projected, rare: e.rare,
      count, total: e.value * count, totalRap: e.rap * count,
      change: revisionFor(cat?.changes, key, cat)
    });
  }

  items.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  return { items, unrated };
}

/** Toutes les lignes illustrees du rapport, dans un ordre fixe. */
const reportLines = (report) => report?.items || [];

/**
 * Ce qu'il faut demander a thumbs.js pour illustrer le rapport. Pour un visage,
 * l'ancienne image plate passe avant la tete 3D du bundle (voir thumbs.js).
 */
export function portfolioThumbKeys(report) {
  return reportLines(report).map(l => {
    const keys = [];
    if (l.faceAssetId) keys.push('a:' + l.faceAssetId);
    if (l.key) keys.push(l.key);
    return [...new Set(keys)];
  });
}

/** Recolle les URL rendues par `resolveThumbs` sur les lignes du rapport. */
export function attachPortfolioThumbs(report, urls) {
  reportLines(report).forEach((l, i) => { l.thumb = urls[i] || null; });
  return report;
}
