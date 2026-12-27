/**
 * ==========================================================================
 *  AUTO-POST DE TRADE ADS (fondations)
 * --------------------------------------------------------------------------
 *  Publie la même annonce (items offerts + items ou tags demandés) sur les
 *  sites de trade ads, à intervalle choisi. Aucune connexion propre : on
 *  réutilise la session que l'utilisateur a ouverte lui-même sur chaque site
 *  (`credentials: 'include'` depuis le worker, grâce aux host_permissions).
 *  L'extension ne voit, ne garde ni ne tape aucun mot de passe, et ne lit
 *  aucun cookie (détail par site : docs/technique.md « Auto-post de trade ads »).
 *
 *  Un adaptateur par site : `status()` (connecté ou non), `post(ad)` → un
 *  code court ('ok' | 'login' | 'cooldown' | 'limit' | 'error'), `cooldown`
 *  et `daily` (limites du site). Deux sites : Rolimon's et RoUtility (MYd, 14 nov.).
 * ==========================================================================
 */
import { B, safe } from '../common/shim.js';
import { getState } from '../common/state.js';
import { premiumElite, premiumGet, premiumHeaders, premiumRetry } from './premium.js';
import { NEURONAL } from '../common/defaults.js';

export const ALARM = 'ronote:tradeads';
const KEY = 'tradeads';
const LOG_CAP = 30;
const MIN = 60e3;
export const TAGS = ['any', 'demand', 'rares', 'robux', 'upgrade', 'downgrade', 'rap', 'wishlist', 'projecteds', 'adds'];
export const MIN_VALUES = [0, 1000, 5000, 10000, 50000];
export const MAX_SIDE = 4;              // 4 offerts, 4 demandés (items + tags) : la règle des trois sites

const json = { 'content-type': 'application/json' };

/** Réponse HTTP → code court commun aux adaptateurs. */
const outcome = (status, map) => map[status] || (status >= 200 && status < 300 ? 'ok' : status ? 'error' : 'network');

export const SITES = {
  rolimons: {
    name: "Rolimon's",
    login: 'https://www.rolimons.com/verify',
    // « Verify Using Your Roblox Account » de rolimons.com/verify (relevé le 14 nov.) : Roblox renvoie sur api.rolimons.com,
    // qui pose `_RoliVerification` puis redirige vers www.rolimons.com.
    oauth: 'https://apis.roblox.com/oauth/v1/authorize?client_id=3367241575729602289&redirect_uri=https://api.rolimons.com/auth/v1/robloxoauth&scope=openid%20profile&response_type=code',
    done: (u) => u.hostname === 'www.rolimons.com',
    // Dans host_permissions, mais Chrome (« Accès au site : au clic ») et Firefox laissent l'utilisateur la retirer :
    // sans elle, ni cookie lu pour le relais ni session jointe à l'envoi (client Elite, 7 déc.). Vérifiée comme RoUtility.
    origin: 'https://api.rolimons.com/*',
    // Vu en vrai dans Chromium (7 déc.) : un cookie posé sur `.rolimons.com` (tout le domaine) n'est rendu par
    // `cookies.getAll` que si l'extension a accès à `rolimons.com` lui-même ; `www.` et `api.` ne suffisent pas, et
    // la liste revient vide sans erreur. C'était « Connecte-toi d'abord » chez un client pourtant connecté.
    // Facultative (pas d'extension désactivée à la mise à jour), demandée au clic avec `cookies`.
    cookieOrigin: 'https://rolimons.com/*',
    cooldown: 15, daily: 55,
    // Pas de « qui suis-je » connu chez Rolimon's : l'état vient du dernier envoi (422 = vérification à refaire).
    async status(cfg) { return cfg.status?.rolimons || 'unknown'; },
    async post(ad, me) {
      const res = await fetch('https://api.rolimons.com/tradeads/v2/createad', { signal: AbortSignal.timeout(15000),
        method: 'POST', credentials: 'include', headers: json, body: JSON.stringify(rolimonsBody(ad, me)) });
      if (res.ok) return 'ok';
      return rolimonsResult(res.status, await res.json().catch(() => null));
    }
  },
  routility: {
    name: 'RoUtility',
    login: 'https://routility.io/trade-ads/create',
    oauth: 'https://routility.io/api/auth/roblox?next=%2Ftrade-ads%2Fcreate',   // « Sign in with Roblox » du site
    done: (u) => u.hostname === 'routility.io' && !u.pathname.startsWith('/api/'),
    origin: 'https://routility.io/*',   // permission facultative, demandée depuis le popup
    cooldown: 15, daily: 60,          // 60 par 24 h glissantes (`daily_limit` de /api/ads/mine, vu le 30 nov.) : malin = 24 min
    async status() {
      const res = await fetch('https://routility.io/api/auth/me', { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(6000) });
      const d = res.status === 200 ? await res.json().catch(() => null) : null;
      return d?.roblox_id ? { ok: true, robloxId: Number(d.roblox_id), name: String(d.username || '') } : 'login';
    },
    async post(ad) {
      // RoUtility ne connaît que des assets : un bundle sans visage (pont sur lui-même) n'y part pas.
      // shortcut: l'annonce qui n'a plus rien à offrir ou à demander est dite « refusée » ; un code à part si ces bundles se multiplient.
      const asset = (id) => Number(ad.bundleOf?.[id]) !== id;
      const offer = ad.offer.filter(asset), items = ad.items.filter(asset);
      if (!offer.length || !(items.length + ad.tags.length)) return 'error';
      const res = await fetch('https://routility.io/api/ads/', { signal: AbortSignal.timeout(15000),
        method: 'POST', credentials: 'include', headers: json,
        body: JSON.stringify({
          offering: offer.map(id => ({ asset_id: String(id) })),
          looking_for: [...items.map(id => ({ asset_id: String(id) })), ...ad.tags.map(tag => ({ type: 'tag', tag }))],
          note: ad.note || '',
          show_as: 'roblox'                 // champ ajouté par la mise à jour du site (20 nov.) : le profil Roblox, pas Discord
        })
      });
      if (res.status >= 200 && res.status < 300) return 'ok';
      // Le site dit maintenant pourquoi : « Wait 12m 3s » (délai), « Not logged in », limite du jour…
      const err = String((await res.json().catch(() => null))?.error || '');
      if (/wait \d+m/i.test(err)) return 'cooldown';
      if (res.status === 401 || /log ?in|sign ?in/i.test(err)) return 'login';
      return outcome(res.status, { 403: 'login', 429: 'limit' });
    },
    // Mode malin : 5 annonces en ligne au plus, alors la plus ancienne part pour laisser la place à la nouvelle
    // (format de /ads/mine relevé dans l'extension RoUtility : { ads: [{ id, created_at }] }).
    async refresh() {
      const res = await fetch('https://routility.io/api/ads/mine', { signal: AbortSignal.timeout(15000), credentials: 'include', cache: 'no-store' });
      const d = res.status === 200 ? await res.json().catch(() => null) : null;
      const ads = d?.ads;
      // Depuis la mise à jour : `posted_24h` / `daily_limit` → inutile d'envoyer quand le jour est plein.
      if (typeof d?.posted_24h === 'number' && d.daily_limit && d.posted_24h >= d.daily_limit) return 'daily';
      if (!Array.isArray(ads) || ads.length < 5) return;
      const old = [...ads].sort((a, b) => Number(a.created_at) - Number(b.created_at))[0];
      if (/^[\w-]{1,40}$/.test(String(old?.id))) await fetch('https://routility.io/api/ads/' + old.id, { signal: AbortSignal.timeout(15000), method: 'DELETE', credentials: 'include' });
    }
  }
};

/**
 * Le corps de createad v2 (annonce de Rolimon's du 18 déc.) : chaque item est `{ item_id, item_type }` (1 asset,
 * 2 bundle). L'annonce garde un visage sous son ancien asset (celui que RoUtility attend) : `ad.bundleOf` le
 * rend en bundle, comme la v2 le veut ; un bundle sans visage y pointe sur lui-même. Un champ vide ne part pas, comme dans les exemples de Rolimon's.
 * Robux (4 déc., MYd) : seulement s'ils valent plus de 0, comme le champ « Robux » de rolimons.com/tradeadcreate.
 */
/**
 * Les codes de createad, lus dans le site de Rolimon's (js/tradeadcatalog4.js, 18 déc.) : 2 annonce invalide,
 * 4 et 5 vérification, 9 et 10 serveur, 14 limite des 24 h (60), 7100 id invalide, 7101 compte terminé,
 * 7102 annonces bloquées, 7103 joueur pas encore scanné, 7104 item offert absent de l'inventaire, 7105 délai.
 * Avant, tout 400 passait pour le délai : une annonce refusée échouait sans bruit. Un code inconnu = 'error'.
 */
const ROLI_CODES = { 4: 'login', 5: 'login', 14: 'daily', 7105: 'cooldown' };
export function rolimonsResult(status, body) {
  const code = body && typeof body === 'object' ? body.code : undefined;
  if (code != null) return ROLI_CODES[code] || 'error';
  // sans code : 401 « Missing verification cookie » (relevé le 18 déc.) = une vérification à refaire, comme 422
  return outcome(status, { 400: 'cooldown', 401: 'login', 422: 'login', 429: 'limit' });
}

export function rolimonsBody(ad, me) {
  const items = (ids) => ids.map(id => {
    const b = Number(ad.bundleOf?.[id]) || 0;
    return b ? { item_id: b, item_type: 2 } : { item_id: id, item_type: 1 };
  });
  const request = { ...(ad.items.length ? { items: items(ad.items) } : {}), ...(ad.tags.length ? { tags: ad.tags } : {}) };
  return { player_id: me, offer: { items: items(ad.offer), ...(ad.robux > 0 ? { robux: ad.robux } : {}) }, request };
}

/** Le modèle Aléatoire : quatre items tirés au hasard parmi ceux qui valent au moins ALEA_MIN, jamais un œuf,
 *  un projected ni un item exclu. Le popup s'en sert au clic, le worker à chaque envoi quand `alea` est allumé. */
export const ALEA_MIN = 1000;
export const isEgg = (i) => /\begg/i.test(i.name || '');
export function tirageAlea(inv, exclude = [], rnd = Math.random) {
  const a = inv.filter(i => i.value >= ALEA_MIN && !i.projected && !isEgg(i) && !exclude.includes(i.id));
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, MAX_SIDE);
}

/**
 * Demande aléatoire (20 nov., MYd) : des items tirés au hasard dont la value totale vaut celle de ce qu'on
 * offre, plus `op` % (l'overpay voulu). `pool` : [{ id, value, … }] du catalogue Rolimon's (jamais un
 * projected, un œuf, un item sans value ni un item qu'on offre). Tolérance ±8 % ; à défaut, le plus proche.
 */
export const OP_VALUES = [0, 5, 10, 15, 20, 30, 50];
export function tirageDemande(pool, offerValue, op = 10, slots = MAX_SIDE, rnd = Math.random) {
  const target = offerValue * (1 + op / 100);
  if (!(target > 0) || slots < 1) return [];
  const a = pool.filter(i => i.value > 0 && i.value <= target * 1.08);
  if (!a.length) return [];
  let best = null, bestGap = Infinity;
  for (let essai = 0; essai < 300; essai++) {
    const n = 1 + Math.floor(rnd() * Math.min(slots, a.length));
    const pris = [], vus = new Set();
    let reste = target;
    for (let k = 0; k < n - 1; k++) {        // les n-1 premiers au hasard, sans dépasser ce qu'il reste
      const ok = a.filter(i => !vus.has(i.id) && i.value < reste * 0.9);
      if (!ok.length) break;
      const i = ok[Math.floor(rnd() * ok.length)];
      pris.push(i); vus.add(i.id); reste -= i.value;
    }
    let fin = null, gapFin = Infinity;        // le dernier : celui qui tombe le plus près du reste
    for (const i of a) if (!vus.has(i.id) && Math.abs(reste - i.value) < gapFin) { gapFin = Math.abs(reste - i.value); fin = i; }
    if (fin) pris.push(fin);
    const gap = Math.abs(pris.reduce((x, i) => x + i.value, 0) - target) / target;
    if (gap < bestGap) { best = pris; bestGap = gap; }
    if (gap <= 0.08 && rnd() < 0.5) break;    // assez près : on garde un peu de hasard entre les tirages
  }
  return best || [];
}

/** Les deux tirages (offre `alea`, demande `reqAlea`) appliqués à `cfg`, sur place. */
export function applyDraws(cfg, { inventaire = null, demandables = null, rnd = Math.random } = {}) {
  if (cfg.alea && inventaire?.length) {
    const tire = tirageAlea(inventaire, cfg.exclude, rnd).map(i => i.id);
    if (tire.length) cfg.offer = tire;           // gardé : le popup montre ce qui vient de partir
  }
  if (cfg.reqAlea && demandables?.length && cfg.offer.length) {
    const val = new Map((inventaire || []).map(i => [i.id, i.value || 0]));
    const offerValue = cfg.offer.reduce((x, id) => x + (val.get(id) || 0), 0);
    const pool = demandables.filter(i => !cfg.offer.includes(i.id));
    const tire = tirageDemande(pool, offerValue, cfg.op, MAX_SIDE - cfg.tags.length, rnd).map(i => i.id);
    if (tire.length) cfg.items = tire;           // gardé aussi : le popup montre la dernière demande
  }
  return cfg;
}

/** Bouton « Tirer » du popup : les tirages tout de suite, enregistrés, sans rien publier. */
export async function drawTradeAds(inputs) {
  const cfg = applyDraws(await getConfig(), inputs);
  await saveConfig(cfg);
  return { cfg };
}

export const DEFAULTS = {
  on: false, interval: 0,             // 0 = malin : la fenêtre de chaque site remplie au mieux
  offer: [], items: [], tags: [],
  alea: false,                        // modèle Aléatoire : 4 items retirés au hasard à chaque envoi
  reqAlea: false, op: 10,             // demande aléatoire : items de value équivalente + op %, retirés à chaque envoi
  noEggs: true, minValue: 0,          // filtres du choix des items (popup) : sans les œufs, sans les petits items
  noProjected: true, exclude: [],     // projected cachés ; items que l'utilisateur ne veut jamais offrir
  note: '',                           // texte de l'annonce (RoUtility ; Rolimon's n'en a pas)
  robux: 0,                           // Robux offerts en plus des items (Rolimon's seulement ; 50 % du RAP offert au plus)
  saved: [],                          // configurations enregistrées : [{ name, ad }]
  sites: { rolimons: true, routility: false },
  last: {}, sent: {}, status: {}, log: [],
  relay: null                         // { since, until, sites, next } : l'auto-post tourne sur le serveur Neuronal (relais)
};

const NOTE_MAX = 200, SAVED_MAX = 12, EXCLUDE_MAX = 1000;
export const ROBUX_MAX = 10_000_000;           // aussi le « Max » du popup : le plafond recalculé à chaque envoi

/**
 * Les Robux qui partent vraiment : Rolimon's refuse plus de la moitié du RAP offert (« Offered Robux exceeds
 * 50% of offered RAP », tradeadcatalog4.js, relevé le 4 déc.). Avec le RAP de chaque item offert connu, le
 * montant est ramené à ce plafond ; sans lui, il part tel quel (Rolimon's tranchera).
 */
export function robuxFor(robux, offer, inventaire) {
  const want = Math.max(0, Math.floor(Number(robux) || 0));
  if (!want || !offer?.length) return 0;
  const rap = new Map((inventaire || []).map(i => [i.id, Number(i.rap) || 0]));
  const half = Math.floor(offer.reduce((x, id) => x + (rap.get(id) || 0), 0) / 2);
  // RAP d'un item inconnu : un montant choisi part tel quel, « Max » s'en tient à ce qu'on sait (jamais refusé).
  if (!offer.every(id => rap.get(id) > 0)) return want >= ROBUX_MAX ? half : want;
  return Math.min(want, half);
}
/** Ce qu'une configuration exportée ou enregistrée contient (jamais l'interrupteur ni le journal). */
export const AD_KEYS = ['offer', 'alea', 'reqAlea', 'op', 'items', 'tags', 'interval', 'noEggs', 'minValue', 'noProjected', 'exclude', 'note', 'robux', 'sites'];
export const pickAd = (cfg) => Object.fromEntries(AD_KEYS.map(k => [k, cfg[k]]));
const many = (v) => (Array.isArray(v) ? v : []).map(Number).filter(n => Number.isInteger(n) && n > 0);
const ids = (v) => [...new Set(many(v))];

/** L'offre réduite à ce qui est encore possédé : un item en N exemplaires y figure N fois au plus.
 *  `offerable` : Map id → exemplaires (un Set compte pour 1), ou null pour tout garder. */
export function ownedOnly(offer, offerable) {
  if (!offerable) return offer;
  const left = new Map();
  return offer.filter(id => {
    const n = left.has(id) ? left.get(id) : (offerable.get?.(id) ?? (offerable.has(id) ? 1 : 0));
    left.set(id, n - 1);
    return n > 0;
  });
}

/** Ce que le popup peut changer, nettoyé : le reste (journal, horodatages) n'appartient qu'au worker. */
export function sanitize(patch, cur = DEFAULTS) {
  const out = { ...cur };
  if ('on' in patch) out.on = !!patch.on;
  if ('noEggs' in patch) out.noEggs = !!patch.noEggs;
  if ('minValue' in patch) out.minValue = MIN_VALUES.includes(Number(patch.minValue)) ? Number(patch.minValue) : 0;
  if ('interval' in patch) out.interval = Number(patch.interval) === 0 ? 0 : Math.min(240, Math.max(15, Math.round(Number(patch.interval) || 15)));
  if ('reqAlea' in patch) out.reqAlea = !!patch.reqAlea;
  if ('op' in patch) out.op = OP_VALUES.includes(Number(patch.op)) ? Number(patch.op) : 10;
  if ('noProjected' in patch) out.noProjected = !!patch.noProjected;
  if ('note' in patch) out.note = String(patch.note || '').replace(/[\u0000-\u001f]/g, ' ').slice(0, NOTE_MAX);
  if ('robux' in patch) out.robux = Math.min(ROBUX_MAX, Math.max(0, Math.floor(Number(patch.robux) || 0)));
  if ('exclude' in patch) out.exclude = ids(patch.exclude).slice(0, EXCLUDE_MAX);
  if ('offer' in patch) { out.offer = many(patch.offer).slice(0, MAX_SIDE); out.alea = !!patch.alea; }   // toucher aux items à la main éteint l'aléatoire
  out.offer = out.offer.filter(id => !out.exclude.includes(id));   // un item exclu n'est jamais offert
  if ('tags' in patch) out.tags = [...new Set((patch.tags || []).filter(x => TAGS.includes(x)))].slice(0, MAX_SIDE);
  if ('items' in patch) { out.items = ids(patch.items); if (!('reqAlea' in patch)) out.reqAlea = false; }   // choisir à la main éteint la demande aléatoire
  out.items = out.items.slice(0, MAX_SIDE - out.tags.length);
  if (patch.sites && typeof patch.sites === 'object') {
    out.sites = { ...cur.sites };
    for (const k of Object.keys(SITES)) if (k in patch.sites) out.sites[k] = !!patch.sites[k];
  }
  if (Array.isArray(patch.saved)) {
    out.saved = patch.saved.filter(x => x && typeof x === 'object' && x.ad && typeof x.ad === 'object').slice(0, SAVED_MAX)
      .map(x => ({ name: String(x.name || '').trim().slice(0, 40) || '?', ad: pickAd(sanitize(onlyAd(x.ad), DEFAULTS)) }));
  }
  return out;
}

/** Une configuration venue d'ailleurs (fichier importé, config enregistrée) : seulement les clés d'annonce. */
export const onlyAd = (o) => Object.fromEntries(AD_KEYS.filter(k => o && k in o).map(k => [k, o[k]]));

export async function getConfig() {
  const { [KEY]: c } = await B.storage.local.get(KEY);
  return { ...DEFAULTS, ...(c || {}), sites: { ...DEFAULTS.sites, ...(c?.sites || {}) } };
}
const saveConfig = (c) => B.storage.local.set({ [KEY]: c });

const permitted = (site) => !site.origin || safe(() => B.permissions.contains({ origins: [site.origin] }), false);

/**
 * Premium (14 nov., MYd) : l'auto-post va avec la clé. null si ouvert, sinon la raison au format de
 * popup/lock.js. Le jeton signé par Neuronal dit les fonctions ; il est renouvelé au besoin (une
 * session fermée sur le serveur l'efface, et l'auto-post s'arrête au tour suivant).
 */
export async function tradeAdsLocked(me) {
  await safe(() => premiumHeaders());
  const p = await premiumGet();
  if (!p.token) return 'login';
  if (!p.me?.features?.tradeads) return 'subscribe';
  if (!p.me.roblox) return 'link';
  if (me && Number(p.me.roblox.id) !== Number(me)) return 'other_account';
  return null;
}

/** L'état de chaque site pour le popup : connecté, à connecter, permission manquante ou bloqué. */
export async function tradeAdsStatus() {
  const cfg = await safe(() => relaySync(), null) || await getConfig();
  const locked = await tradeAdsLocked(Number((await safe(() => getState(), {}))?.userId) || 0);
  if (locked) return { cfg, sites: {}, locked, subscribeUrl: (await premiumGet()).me?.subscribe_url || '' };
  const out = {};
  for (const [k, site] of Object.entries(SITES)) {
    const base = { name: site.name, login: site.login, origin: site.origin, cookieOrigin: site.cookieOrigin || null, cooldown: site.cooldown || 0, daily: site.daily || 0, on: !!cfg.sites[k] };
    if (!(await permitted(site))) { out[k] = { ...base, state: 'perm' }; continue; }
    let st = await safe(() => site.status(cfg), 'network');
    // RoUtility répond « pas connecté » quand le navigateur ne joint pas la session au worker : un essai avec elle.
    if (st === 'login' && k !== 'rolimons') st = (await safe(() => retryWithSession(k, () => site.status(cfg)), null)) || st;
    out[k] = typeof st === 'object' ? { ...base, state: 'ok', account: st } : { ...base, state: st };
  }
  return { cfg, sites: out, elite: await safe(premiumElite, false) };
}

/**
 * « Se connecter avec Roblox » : le login OAuth du site dans une petite fenêtre. Le popup se ferme dès qu'elle
 * s'ouvre, donc le worker suit l'onglet (`onTradeAdsTab`) et referme la fenêtre quand le site a repris la main.
 */
const LOGIN_KEY = 'tradeadsLogin';
export async function tradeAdsLogin(k) {
  const site = SITES[k];
  if (!site?.oauth) return { ok: false };
  // Pas d'API windows (Firefox Android) ou fenêtre refusée : un onglet.
  const win = B.windows?.create ? await B.windows.create({ url: site.oauth, type: 'popup', width: 520, height: 720, focused: true }).catch(() => null) : null;
  const tabId = win?.tabs?.[0]?.id;
  if (tabId == null) { await B.tabs.create({ url: site.oauth }); return { ok: true }; }
  await B.storage.local.set({ [LOGIN_KEY]: { site: k, tabId, windowId: win.id, at: Date.now() } });
  return { ok: true };
}

/** tabs.onUpdated (service-worker.js) : la fenêtre de login est revenue sur le site → connecté, on ferme. */
export async function onTradeAdsTab(tabId, info) {
  if (!info.url) return;
  const { [LOGIN_KEY]: p } = await B.storage.local.get(LOGIN_KEY);
  if (!p || p.tabId !== tabId) return;
  if (Date.now() - p.at > 10 * MIN) { await B.storage.local.remove(LOGIN_KEY); return; }
  let u; try { u = new URL(info.url); } catch { return; }
  if (!SITES[p.site]?.done(u)) return;
  await B.storage.local.remove(LOGIN_KEY);
  if (p.site === 'rolimons') {   // pas de « qui suis-je » : on le croit connecté, un 422 au prochain envoi dira le contraire
    // Avec la permission `cookies`, on vérifie tout de suite : un navigateur qui bloque les cookies du site le dit ici,
    // pas au premier envoi raté. (Le cookie peut arriver juste après la redirection : un court délai.)
    await new Promise(r => setTimeout(r, 400));
    const vu = await safe(() => sessionVisible('rolimons'), null);
    const cfg = await getConfig();
    cfg.status = { ...cfg.status, rolimons: vu === false ? 'blocked' : 'ok' };
    await saveConfig(cfg);
  }
  await safe(() => B.windows.remove(p.windowId));
}

export async function saveTradeAds(patch) {
  const cfg = sanitize(patch || {}, await getConfig());
  await saveConfig(cfg);
  await scheduleTradeAds(cfg);
  return { cfg };
}

/**
 * Mode malin : l'écart qui remplit la limite du jour sans jamais la dépasser. Rolimon's : 55 par 24 h glissantes,
 * donc une toutes les 26 min 11 s (24 h / 55 : les 55 places, MYd 30 nov.) au lieu de 15 min puis des heures bloquées.
 * Sans limite du jour (RoUtility) : le délai du site.
 */
export const smartGap = (site) => Math.max(site.cooldown, site.daily ? 24 * 60 / site.daily : 0);   // en minutes, fraction comprise

/** Une alarme par intervalle choisi (chaque minute en mode malin, les écarts par site font le tri) ; coupée à l'arrêt. */
export async function scheduleTradeAds(cfg) {
  cfg ||= await getConfig();
  await safe(() => B.alarms.clear(ALARM));
  if (cfg.on) await safe(() => B.alarms.create(ALARM, { periodInMinutes: cfg.interval || 1 }));
}

/**
 * Un tour d'envoi. `force` (bouton « Publier maintenant ») passe outre
 * l'intervalle choisi, jamais le délai propre au site ni sa limite du jour.
 * `offerable` : les ids encore dans l'inventaire (un item vendu n'est pas offert).
 * `inventaire` : ces items avec leur value, leur nom et `projected` : le tirage du modèle Aléatoire.
 */
export async function runTradeAds({ me, offerable = null, inventaire = null, demandables = null, bundleOf = null, inputs = null, force = false, now = Date.now(), rnd = Math.random } = {}) {
  const cfg = await getConfig();
  if (!cfg.on && !force) return { skipped: 'off' };
  if (cfg.relay) return { skipped: 'relay' };          // le serveur publie : le navigateur ne double pas
  // En mode malin l'alarme sonne chaque minute, un site n'est dû que toutes les ~25 min : sans site dû, rien
  // n'est lu, tiré ni écrit (avant : inventaire, catalogue, Premium et tirage à chaque minute, pour rien).
  const waitOf = (site) => (force ? site.cooldown : cfg.interval ? Math.max(site.cooldown, cfg.interval) : smartGap(site)) * MIN;
  const due = Object.entries(SITES).filter(([k, site]) => cfg.sites[k] && now - (cfg.last[k] || 0) >= waitOf(site) - 30e3);   // l'alarme peut sonner quelques secondes en avance
  if (!due.length) return { skipped: 'wait', results: {} };
  if (inputs) ({ me, offerable, inventaire, demandables, bundleOf = null } = await inputs());
  if (!me) return { skipped: 'me' };
  const locked = await tradeAdsLocked(me);
  if (locked) return { skipped: 'premium', locked };
  const drawn = { offer: cfg.offer, items: cfg.items };
  applyDraws(cfg, { inventaire, demandables, rnd });
  const offer = ownedOnly(cfg.offer, offerable);
  if (!offer.length || !(cfg.items.length + cfg.tags.length)) return { skipped: 'empty' };
  const ad = { offer, items: cfg.items, tags: cfg.tags, note: cfg.note, robux: robuxFor(cfg.robux, offer, inventaire), bundleOf };
  const results = {};
  for (const [k, site] of due) {
    const day = (cfg.sent[k] || []).filter(at => now - at < 24 * 60 * MIN);
    if (site.daily && day.length >= site.daily) { results[k] = 'daily'; continue; }
    if (!(await permitted(site))) { results[k] = 'perm'; continue; }
    if (site.refresh && (await site.refresh().catch(() => null)) === 'daily') { results[k] = 'daily'; continue; }
    let r = await site.post(ad, me).catch(() => 'network');
    if (r === 'login') {   // connecté mais le navigateur n'a pas joint la session : un essai avec elle (voir retryWithSession)
      r = (await retryWithSession(k, async () => {
        if (site.refresh && (await site.refresh().catch(() => null)) === 'daily') return 'daily';
        return site.post(ad, me).catch(() => 'network');
      }).catch(() => null)) || r;
    }
    results[k] = r;
    cfg.last[k] = now;          // même en échec : pas de relance en boucle avant le prochain tour
    if (r === 'ok') cfg.sent[k] = [...day, now];
    cfg.status[k] = r === 'ok' ? 'ok' : r === 'login' ? 'login' : cfg.status[k];
    cfg.log = [{ at: now, site: k, result: r, offer: offer.length }, ...cfg.log].slice(0, LOG_CAP);
  }
  // Relue avant d'écrire : les envois ont pris du temps, l'utilisateur a pu couper l'auto-post ou changer
  // l'annonce dans le popup. Seul ce que ce tour a produit est reporté (avant : la config entière était réécrite).
  const cur = await getConfig();
  await saveConfig({ ...cur, last: cfg.last, sent: cfg.sent, status: cfg.status, log: cfg.log,
    ...(cfg.offer !== drawn.offer ? { offer: cfg.offer } : {}), ...(cfg.items !== drawn.items ? { items: cfg.items } : {}) });
  return { results };
}

/* ============================== RELAIS ===================================
 * « Continuer sur le serveur » (MYd, 20 nov.) : l'annonce, les réglages, les items tirables et les sessions
 * de chaque site coché partent vers Neuronal (neuronal/18qbfb_ronote_relais.py), qui publie avec les mêmes
 * règles pendant que le PC dort. Le navigateur se met en pause ; « Reprendre ici » récupère le journal et
 * les derniers tirages, et le serveur efface tout. Les sessions sont les cookies que le navigateur enverrait
 * lui-même à l'API du site (permission « cookies » facultative, demandée au clic) ; jamais un cookie Roblox.
 * ======================================================================== */
export const RELAY_HOURS = [0, 8, 12, 24];   // 0 = jusqu'à la reprise (ou jusqu'à ce que le site refuse la session)

async function relayCall(path, body) {
  for (let essai = 0; essai < 2; essai++) {
    const headers = { 'X-RoNote': B.runtime.getManifest?.().version || '1', ...(await premiumHeaders()) };
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetch(NEURONAL.api + path, { signal: AbortSignal.timeout(15000), method: body ? 'POST' : 'GET', headers, credentials: 'omit',
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : { error: 'network' };
    if (res?.status === 401 && essai === 0 && await premiumRetry(data.error)) continue;
    return { status: res?.status || 0, data };
  }
}

/**
 * La session de chaque site pour le relais. D'abord les cookies que le navigateur enverrait à l'API du site ; si
 * le navigateur les a rangés ailleurs (Helium, Brave, Opera, Firefox strict : cookies tiers bloqués ou isolés,
 * conteneur, navigation privée, First-Party Isolation), le cookie de session du site lui-même, où qu'il soit
 * (client Elite sous Helium, 7 déc.). Le serveur ne s'en sert que pour ce site : peu importe où le navigateur
 * l'a rangé. Jamais un autre domaine, jamais un cookie Roblox.
 */
const SESSION = {
  rolimons: { url: 'https://api.rolimons.com/tradeads/v1/createad', domain: 'rolimons.com', names: ['_RoliVerification'], api: '||api.rolimons.com/tradeads/' },
  routility: { url: 'https://routility.io/api/ads/', domain: 'routility.io', names: null, api: '||routility.io/api/' }   // tous les cookies du site : le nom de sa session n'est pas documenté
};
// Firefox avec la First-Party Isolation refuse un getAll sans `firstPartyDomain` ; `partitionKey: {}` ajoute les
// cookies partitionnés (Chrome 119+, Firefox). Chaque requête est essayée, un navigateur qui en refuse une passe à la suivante.
const COOKIE_QUERIES = [{ partitionKey: {} }, {}, { firstPartyDomain: null, partitionKey: {} }, { firstPartyDomain: null }];
async function cookiesWhere(where) {
  const stores = (await safe(() => B.cookies.getAllCookieStores(), null)) || [];
  const found = new Map();
  for (const storeId of [undefined, ...new Set(stores.map(s => s.id))]) {
    for (const q of COOKIE_QUERIES) {
      // Chrome LÈVE (pas une promesse rejetée) sur une clé qu'il ne connaît pas (`firstPartyDomain`) : d'où le try.
      let list = null;
      try { list = await B.cookies.getAll({ ...where, ...q, ...(storeId ? { storeId } : {}) }); } catch { /* requête suivante */ }
      for (const c of list || []) {
        if (!c?.name || !c.value) continue;
        const prev = found.get(c.name);   // à nom égal : le non partitionné, puis celui qui expire le plus tard
        if (!prev || (prev.partitionKey && !c.partitionKey) || (!prev.partitionKey === !c.partitionKey && (c.expirationDate || Infinity) > (prev.expirationDate || Infinity))) found.set(c.name, c);
      }
    }
    if (found.size) break;   // le magasin par défaut d'abord ; les autres seulement s'il est vide
  }
  return [...found.values()];
}
export async function sessionOf(site) {
  const s = SESSION[site];
  let list = await cookiesWhere({ url: s.url });
  if (!list.length || (s.names && !list.some(c => s.names.includes(c.name)))) {
    const ailleurs = (await cookiesWhere({ domain: s.domain })).filter(c => !s.names || s.names.includes(c.name));
    if (ailleurs.length) list = [...list.filter(c => !ailleurs.some(x => x.name === c.name)), ...ailleurs];
  }
  return list.map(c => ({ name: c.name, value: c.value }));
}

/** Après « Se connecter » : la session est-elle lisible ? null si on ne peut pas le savoir (permission `cookies` absente). */
export async function sessionVisible(site) {
  if (!(await safe(() => B.permissions.contains({ permissions: ['cookies'] }), false)) || !(await cookiePermitted(SITES[site]))) return null;
  const list = await sessionOf(site);
  const names = SESSION[site].names;
  return names ? list.some(c => names.includes(c.name)) : list.length > 0;
}

/**
 * Quand le navigateur n'envoie pas la session aux requêtes du worker (cookie isolé ou bloqué : Helium, Brave…),
 * le site répond « connexion à refaire » alors que l'utilisateur est connecté. Si la permission `cookies` est
 * accordée et que la session existe, une règle DNR de session pose l'en-tête Cookie sur NOS requêtes vers l'API
 * du site (hors onglet), le temps de `again()`, puis elle est retirée. Rien ne quitte le navigateur.
 * null = pas de nouvel essai possible. Un seul essai à la fois (la règle est partagée).
 */
const COOKIE_RULE_ID = 3;   // 1 et 2 : en-têtes Roblox et RoUtility (service-worker.js)
let cookieRuleQueue = Promise.resolve();
const refused = new Map();   // site → la session que le site vient de refuser (mémoire du worker)
export function retryWithSession(site, again) {
  const run = async () => {
    const dnr = B.declarativeNetRequest;
    if (!dnr?.updateSessionRules || !(await safe(() => B.permissions.contains({ permissions: ['cookies'] }), false))) return null;
    const list = await safe(() => sessionOf(site), []);
    if (!list.length) return null;
    const value = list.map(c => `${c.name}=${c.value}`).join('; ');
    if (refused.get(site) === value) return null;   // cette session a déjà été refusée : pas de requête en double à chaque tour
    try {
      await dnr.updateSessionRules({ removeRuleIds: [COOKIE_RULE_ID], addRules: [{ id: COOKIE_RULE_ID, priority: 2,
        action: { type: 'modifyHeaders', requestHeaders: [{ header: 'cookie', operation: 'set', value }] },
        condition: { urlFilter: SESSION[site].api, tabIds: [-1], resourceTypes: ['xmlhttprequest', 'other'] } }] });
    } catch { return null; }
    try {
      const r = await again();
      if (r === 'login') refused.set(site, value); else refused.delete(site);
      return r;
    } finally { await safe(() => dnr.updateSessionRules({ removeRuleIds: [COOKIE_RULE_ID] })); }
  };
  const p = cookieRuleQueue.then(run, run);
  cookieRuleQueue = p.catch(() => null);
  return p;
}

/**
 * Un code court pour le support, affiché avec « aucune session » : ce que RoNote voit, sans aucune valeur.
 * Par site coché : lettres du site, puis accès à l'API du site (A1/A0), au domaine des cookies (C1/C0), cookies par l'URL de l'API (U + nombre),
 * par le domaine (D + nombre), session nommée trouvée (S1/S0), magasins de cookies (M + nombre).
 */
export async function sessionDiag(sites) {
  const stores = (await safe(() => B.cookies.getAllCookieStores(), null)) || [];
  const out = [];
  for (const k of sites) {
    const s = SESSION[k];
    const url = await safe(() => cookiesWhere({ url: s.url }), []), dom = await safe(() => cookiesWhere({ domain: s.domain }), []);
    const named = s.names ? [...url, ...dom].some(c => s.names.includes(c.name)) : url.length + dom.length > 0;
    out.push(`${k[0].toUpperCase()}${k[2].toUpperCase()}-A${(await permitted(SITES[k])) ? 1 : 0}C${(await cookiePermitted(SITES[k])) ? 1 : 0}U${url.length}D${dom.length}S${named ? 1 : 0}M${stores.length}`);
  }
  return out.join(' ');
}

/** Les origines à demander au clic « Sur le serveur » pour les sites cochés (lire leurs cookies). */
export const sessionOrigins = (sites) => Object.keys(SITES).filter(k => sites?.[k]).flatMap(k => [SITES[k].origin, SITES[k].cookieOrigin]).filter(Boolean);
const cookiePermitted = (site) => !site.cookieOrigin || safe(() => B.permissions.contains({ origins: [site.cookieOrigin] }), false);

/** Le journal du serveur rejoint celui du navigateur ; les horloges des sites gardent le plus récent. */
function merge(cfg, v) {
  if (!v) return cfg;
  for (const k of Object.keys(SITES)) {
    cfg.last[k] = Math.max(cfg.last[k] || 0, v.last?.[k] || 0);
    cfg.sent[k] = [...new Set([...(cfg.sent[k] || []), ...(v.sent?.[k] || [])])].sort((a, b) => a - b).slice(-60);
  }
  const seen = new Set(cfg.log.map(l => l.at + l.site));
  cfg.log = [...(v.log || []).filter(l => !seen.has(l.at + l.site)), ...cfg.log].sort((a, b) => b.at - a.at).slice(0, LOG_CAP);
  if (Array.isArray(v.offer) && v.offer.length) cfg.offer = many(v.offer).slice(0, MAX_SIDE);
  if (Array.isArray(v.items) && (cfg.reqAlea || v.items.length)) cfg.items = ids(v.items).slice(0, MAX_SIDE - cfg.tags.length);
  return cfg;
}

/** « Continuer sur le serveur » : `inputs` = { me, inventaire, offerable, demandables } du worker. */
export async function relayPush(hours, inputs) {
  const cfg = await getConfig();
  if (await tradeAdsLocked(inputs.me)) return { error: 'premium' };
  if (!await safe(premiumElite, false)) return { error: 'elite' };   // Neuronal le refuse aussi
  if (!(await safe(() => B.permissions.contains({ permissions: ['cookies'] }), false))) return { error: 'permission' };
  const ticked = Object.keys(SITES).filter(k => cfg.sites[k]);
  const sansAcces = [];
  for (const k of ticked) if (!(await permitted(SITES[k])) || !(await cookiePermitted(SITES[k]))) sansAcces.push(k);
  if (sansAcces.length === ticked.length && ticked.length) return { error: 'site_perm', sites: sansAcces };
  const sessions = {};
  for (const k of ticked) if (!sansAcces.includes(k)) { const c = await sessionOf(k); if (c.length) sessions[k] = c; }
  if (!Object.keys(sessions).length) return { error: 'no_session', sites: ticked, diag: await safe(() => sessionDiag(ticked), '') };
  const offer = ownedOnly(cfg.offer, inputs.offerable);
  const ad = { ...pickAd(cfg), offer, inventaire: (inputs.inventaire || []).slice(0, 2000),
    pool: cfg.reqAlea ? (inputs.demandables || []).slice(0, 8000) : [] };
  const r = await relayCall('tradeads/relay', { ad, sessions, hours: RELAY_HOURS.includes(Number(hours)) ? Number(hours) : 0, last: cfg.last, sent: cfg.sent });
  if (!r.data?.active) return { error: r.data?.error || 'network', sites: ticked };
  merge(cfg, r.data);   // le premier envoi part au clic : il est déjà dans le journal
  cfg.relay = { since: r.data.since * 1000, until: r.data.until ? r.data.until * 1000 : null, sites: r.data.sites, next: r.data.next || {} };
  cfg.on = true;
  await saveConfig(cfg);
  return { cfg, missing: ticked.filter(k => !sessions[k]) };   // cochés mais sans session : le serveur publie sans eux
}

/** « Reprendre ici » : le serveur rend le journal et oublie tout ; le navigateur reprend la main. */
export async function relayPull() {
  const cfg = await getConfig();
  const r = await relayCall('tradeads/relay/stop', {});
  if (r.status !== 200 && r.status !== 0 && r.status < 500) { /* déjà arrêté côté serveur : on reprend quand même */ }
  if (r.status === 0) return { error: 'network' };
  merge(cfg, r.data);
  cfg.relay = null;
  await saveConfig(cfg);
  await scheduleTradeAds(cfg);
  return { cfg };
}

/** À l'ouverture du popup, pendant le relais : le journal à jour ; s'il s'est arrêté seul (échéance, session), le navigateur reprend. */
export async function relaySync() {
  const cfg = await getConfig();
  if (!cfg.relay) return cfg;
  const r = await relayCall('tradeads/relay');
  if (r.status !== 200) return cfg;
  merge(cfg, r.data);
  if (!r.data.active) cfg.relay = null;
  else cfg.relay = { ...cfg.relay, until: r.data.until ? r.data.until * 1000 : null, sites: r.data.sites, next: r.data.next || {} };
  await saveConfig(cfg);
  return cfg;
}
