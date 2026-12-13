/**
 * ==========================================================================
 *  RETROUVER LES OBJETS D'UN TRADE DANS UN INVENTAIRE
 * --------------------------------------------------------------------------
 *  L'editeur de contre-offre repart du trade recu et doit retrouver chaque
 *  objet dans l'inventaire charge, pour en avoir l'identifiant d'exemplaire
 *  v2 (seul identifiant que Roblox accepte a l'envoi d'une contre-offre).
 *
 *  L'inventaire est la liste v2 des objets echangeables (`tradableItems`) :
 *  visages, UGC et doublons compris, identifiant d'exemplaire = UUID v2.
 *  Un objet n'est declare « plus la » (`gone`) que si on en est SUR : la liste
 *  est complete et ne le contient pas. Sinon (liste tronquee, limite de debit),
 *  il reste en place, marque `unsure` : c'est Roblox qui tranchera a l'envoi.
 *  (Avec l'ancien inventaire v1, visages et UGC n'y etaient jamais : ils
 *  passaient « plus dans l'inventaire » a tort.)
 * ==========================================================================
 */

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Cle d'objet (asset ou bundle) : la meme pour le trade et l'inventaire. */
export function itemKeys(i) {
  const keys = [];
  if (num(i?.assetId)) keys.push('a' + num(i.assetId));
  if (num(i?.legacyAssetId)) keys.push('a' + num(i.legacyAssetId));
  if (num(i?.bundleId)) keys.push('b' + num(i.bundleId));
  return keys;
}

const sameItem = (x, y) => {
  const kx = itemKeys(x);
  return itemKeys(y).some(k => kx.includes(k));
};

const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));

/**
 * Donne à chaque objet d'un trade son exemplaire exact : `exact` = les exemplaires de ce côté lus dans le détail
 * v2 du trade ([{ id (UUID), assetId, bundleId, serialNumber }]). Même objet et même série d'abord ; entre deux
 * doublons sans série, n'importe lequel (c'est l'ensemble qui compte). Sans `exact`, rien ne change.
 */
export function pinInstances(items, exact) {
  const list = items || [];
  if (!exact?.length) return list;
  const mine = new Set(list.filter(c => isUuid(c.uaid)).map(c => String(c.uaid)));
  const left = exact.filter(x => !mine.has(String(x.id)));
  const take = (c, bySerial) => {
    const k = left.findIndex(x => sameItem(x, c) && (!bySerial || num(x.serialNumber) === num(c.serial)));
    return k < 0 ? null : left.splice(k, 1)[0];
  };
  const bySerial = list.map(c => (!isUuid(c.uaid) && num(c.serial) ? take(c, true) : null));
  return list.map((c, n) => {
    const hit = isUuid(c.uaid) ? null : bySerial[n] || take(c, false);
    return hit ? { ...c, uaid: hit.id } : c;
  });
}

/**
 * @param chosen  objets du trade d'origine (uaid peut etre un id v2)
 * @param side    { items, complete, absent: [cle d'objet], checked: [cle] } ou un tableau
 */
export function adopt(chosen, side) {
  const s = Array.isArray(side) ? { items: side } : (side || {});
  const inventory = s.items || [];
  const list = (chosen || []).map(c => ({ ...c, uaid: num(c.uaid) || c.uaid }));
  if (!inventory.length && !s.complete && !s.absent?.length) return list;
  const absent = new Set(s.absent || []);
  const used = new Set();
  // Les exemplaires exacts d'abord, pour ne pas les « voler » a un doublon.
  const exact = list.map(c => {
    const id = c.uaid == null || c.uaid === '' ? '' : String(c.uaid);
    const hit = id && inventory.find(i => String(i.uaid) === id);
    if (hit) used.add(hit.uaid);
    return hit || null;
  });
  return list.map((c, n) => {
    if (exact[n]) return exact[n];
    const sure = itemKeys(c).some(k => absent.has(k)) || !!s.complete;
    const { gone, unsure, ...rest } = c;
    // L'exemplaire exact est connu (UUID) et n'est plus là : un doublon du même objet ne le remplace pas en
    // silence, le trade d'origine est mort et ça doit se voir (13 déc. : « si on en a plusieurs, c'est buggé »).
    if (isUuid(c.uaid)) return sure ? { ...rest, gone: true } : { ...rest, unsure: true };
    const free = (i) => !used.has(i.uaid) && sameItem(i, c);
    const serial = num(c.serial);
    const pick = (ok) => (serial && inventory.find(i => ok(i) && num(i.serial) === serial)) || inventory.find(ok);
    // Un exemplaire en hold fait refuser TOUTE la contre-offre par Roblox (« One or more
    // items in the trade are invalid ») : entre deux doublons, on prend celui qui part.
    // Si tous sont en hold, on le garde quand meme : l'editeur le signale et bloque l'envoi.
    const hit = pick(i => free(i) && !i.onHold) || pick(free);
    if (hit) { used.add(hit.uaid); return hit; }
    return sure ? { ...rest, gone: true } : { ...rest, unsure: true };
  });
}

/**
 * Remplissage auto d'un nouveau trade (Profils, Deals) : seulement des exemplaires échangeables. Un
 * objet en hold, d'un côté comme de l'autre, ferait refuser tout le trade : il est mis à part (`held`)
 * pour être signalé. adopt() prend déjà une copie libre s'il y en a une ; reste en hold ce qui l'est partout.
 */
export function adoptTradable(chosen, side) {
  const items = [], held = [];
  for (const i of adopt(chosen, side)) (i.onHold ? held : items).push(i);
  return { items, held };
}
