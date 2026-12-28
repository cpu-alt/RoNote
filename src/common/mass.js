/**
 * ==========================================================================
 *  MASS SEND : UN ENVOI EN SÉRIE MONTÉ AVEC DES BLOCS RELIÉS (4 déc.)
 * --------------------------------------------------------------------------
 *  « Comme n8n, en beaucoup moins complexe » : un scénario est un GRAPHE.
 *  Les blocs sont posés librement sur une toile et le joueur tire lui-même
 *  les liaisons, de la sortie d'un bloc (à droite) à l'entrée d'un autre
 *  (à gauche). Le chemin se lit comme une phrase :
 *
 *    [Sources] ──► Compte ──► Je donne ──► Méthode ──► Je demande ──► Règles ──► Envoi
 *
 *  - Les SOURCES (liste définie, derniers owners Rolimon's, Profile
 *    discovery, propriétaires Roblox, partenaires) n'ont qu'une sortie :
 *    autant qu'on veut, chacune reliée à la chaîne (en général au Compte).
 *  - Les autres blocs ont une entrée et une sortie (Rythme : entrée seule),
 *    et forment UNE chaîne qui part du Compte : une sortie mène à un seul
 *    bloc, pas de branche.
 *  - Seuls les blocs reliés comptent. Un bloc posé mais pas relié est
 *    signalé et ignoré ; une liaison à contresens des étapes est refusée.
 *
 *  Ce fichier est PUR (pas de réseau, pas de stockage) : la liste des blocs,
 *  le graphe (liaisons, chaîne, rangement), la vérification d'un scénario,
 *  sa compilation en réglages, et le calcul de l'offre faite à UN joueur à
 *  partir des deux inventaires déjà évalués. L'envoi, le rythme et le
 *  journal vivent dans background/mass.js ; la toile dans mass/mass.js.
 *
 *  LE CALCUL D'UNE OFFRE
 *    marge = (ce que je reçois − ce que je donne) / ce que je donne, en %.
 *    Elle doit tomber entre « profit min » (négatif = perte acceptée) et
 *    « profit max » (au-delà, le joueur refuse presque toujours). Parmi les
 *    offres possibles, on vise le bas de la fourchette (25 %) : un trade
 *    juste rentable est plus souvent accepté qu'un trade gourmand.
 *    Recherche : mes combinaisons (≤ 4 items) triées par valeur, puis pour
 *    chaque combinaison demandée, une recherche dichotomique de ce que je
 *    peux donner. 12 candidats par côté au plus : ~800 × ~800 sans blocage.
 * ==========================================================================
 */

import { openWindow } from './send-window.js';
export const MAX_SIDE = 4;          // Roblox : 4 items par côté
export const POOL_CAP = 12;         // candidats gardés par côté
// 23 déc. : 20 trades en une heure ou 10 en dix minutes, et Roblox bloque et redemande le code 2FA.
export const MIN_DELAY = 120;       // secondes entre deux envois du compte
export const HOUR_LIMIT = 15;       // trades du compte par heure glissante, sans réglage
export const HOUR_MAX = 30;         // le plus haut réglable
export const MAX_TRADES = 200;      // par lancement
export const DAY_LIMIT = 100;       // Roblox : 100 trades envoyés sur 24 h glissantes
export const FREE_DAY = 50;         // sans Insider ni Elite : offres du Mass send par 24 h
export const SOURCE_CAP = 500;      // joueurs tirés d'une source, au plus
const AIM = 0.25;                   // où viser dans la fourchette de profit
const SCAN = 60;                    // combinaisons regardées par fenêtre

/** La toile : largeur d'un bloc, hauteur de ses ports, écart du rangement. */
export const NODE_W = 280;   // 19 déc. : 4 grandes tuiles d'items tiennent dans le tiroir du bloc
export const PORT_Y = 27;
const GAP_X = 330, GAP_Y = 150;
// Un remplaçant (« Sinon ») se pose juste au-dessus du bloc remplacé : la liaison monte tout droit, de son haut au bas du remplaçant.
const ALT_DY = 190;

/** Les étapes, dans l'ordre de lecture du chemin. */
export const STAGES = ['Source', 'Compte', 'Je donne', 'Méthode', 'Je demande', 'Règles', 'Envoi'];

/** Les paliers de Profile discovery (du moins au plus actif) et les seuils d'inventaire proposés. */
export const TIERS = ['ghost', 'rookie', 'novice', 'beginner', 'casual', 'regular', 'active', 'experienced', 'veteran', 'expert'];
export const DISCOVERY_KINDS = { both: 'Les deux', classic: 'Classique', neuronal: 'Neuronal' };
export const MIN_VALUES = [0, 10e3, 50e3, 100e3, 500e3, 1e6];
export const DEAL_GRADES = ['S', 'A', 'B'];
// La période lue par l'onglet Deals (?minutes=) ; 0 = celle d'office de Neuronal (15 min).
export const DEAL_SINCE = [0, 15, 30, 60, 180];

/**
 * Le catalogue des blocs. `single` : un seul par scénario ; `required` : le
 * scénario ne tourne pas sans lui ; `target` : une source de cibles.
 * `defaults` : ce que contient un bloc neuf.
 */
export const BLOCKS = {
  list:      { stage: 0, icon: 'list',    title: 'Liste définie',       target: true,
    hint: 'Des pseudos ou des identifiants Roblox, collés à la main.', defaults: { users: [] } },
  rolimons:  { stage: 0, icon: 'clock',   title: 'Derniers owners actifs (Rolimons)', target: true,
    hint: "Les propriétaires de cet item vus en ligne le plus récemment, d'après le registre des copies de Rolimon's.",
    defaults: { items: [], days: 3, held: 0, max: 100 } },
  discovery: { stage: 0, icon: 'radar',   title: 'Profile discovery',   target: true,
    hint: 'Les profils que Neuronal a repérés, filtrés par palier (rookie, ghost…), valeur minimale et comptes de stockage.',
    defaults: { kind: 'both', tiers: [], min: 0, noStorage: true, max: 100, watch: true } },
  deals:     { stage: 0, icon: 'flame',   title: 'Trade ads (Deals)',   target: true,
    hint: "Les joueurs qui viennent de poster un trade ad sur Rolimon's, tels que l'onglet Deals les montre (Neuronal).",
    defaults: { since: 0, grades: [], min: 0, robux: false, offers: [], wants: [], max: 100 } },
  owners:    { stage: 0, icon: 'box',     title: "Propriétaires d'un item", target: true,
    hint: "Chaque joueur qui possède cet item (inventaire public, liste de Roblox).", defaults: { items: [] } },
  partners:  { stage: 0, icon: 'swap',    title: 'Partenaires récents', target: true,
    hint: "Les joueurs avec qui tu as déjà eu affaire : trades conclus, offres reçues ou envoyées, d'après le journal de RoNote. Aucune requête Roblox.",
    defaults: { days: 30, kinds: ['done', 'in'], minTrades: 1, sort: 'recent', max: 100 } },
  // `deny` : placé et relié comme une source, mais il retire des joueurs au lieu d'en ajouter.
  deny:      { stage: 0, icon: 'ban',     title: 'Ne pas contacter',    target: true, deny: true, single: true, label: 'Exclusion',
    hint: "Les joueurs à qui RoNote n'envoie jamais rien, quelle que soit la source : ta liste, et les bots de trade connus de Neuronal.",
    defaults: { users: [], bots: true } },
  account:   { stage: 1, icon: 'user',    title: 'Compte',              required: true,  single: true,
    hint: 'Le compte Roblox connecté : ses items échangeables servent de réserve.', defaults: { twofa: false } },
  // 19 déc. (MYd, maquette D) : l'Offre unique du 18 déc. est redevenue ses blocs. Ceux de l'offre (Items donnés, Trade composé,
  // Stratégie, Items demandés, Profit) ne sont plus uniques : un second se branche sur une sortie « Sinon » (altsOf).
  // Juste après le Compte. Rien à régler : il lie le code 2FA automatique à l'envoi (mass/mass.js, totp.js holdForMass).
  auth:      { stage: 1, icon: 'lock',    title: 'Authentificateur',    single: true, label: '2FA',
    hint: "Roblox demande parfois le code 2FA pendant un envoi : RoNote le remplit avec ton code 2FA automatique, et l'envoi continue sans toi.",
    defaults: {} },
  give:      { stage: 2, icon: 'send',    title: 'Items donnés',        required: true,  slot: 'give',
    hint: 'Ce que tu offres : un lot fixe, une réserve où RoNote choisit, ou tout ton inventaire sauf tes exclusions.',
    defaults: { mode: 'pool', items: [], except: [], max: 2, group: 'all' } },
  // 20 déc. (MYd, maquette D) : l'habillage sort d'Items donnés. Il se branche dessous, sur sa sortie « Avec » (dressOf).
  dress:     { stage: 2, icon: 'layers',  title: 'Habillage',           label: 'J’ajoute',
    hint: 'Ton projected part avec quelques-uns de tes items, contre plusieurs items de son côté : le calcul est moins évident pour lui.',
    defaults: { fillMax: 2, must: false, companions: [], except: [] } },
  // 18 déc. (MYd) : le trade écrit à la main, envoyé tel quel. Il tient la place d'Items donnés ET d'Items demandés.
  compose:   { stage: 2, icon: 'tool',    title: 'Trade composé',       required: true,  slot: 'give',
    hint: "Tu écris le trade toi-même : tes items, des Robux si tu veux, contre les items que tu demandes. RoNote l'envoie tel quel à chaque joueur qui a tout ce que tu demandes.",
    defaults: { items: [], robux: 0, wants: [], askRobux: 0 } },
  strategy:  { stage: 3, icon: 'sparkle', title: 'Stratégie',
    hint: 'Comment monter chaque offre, et sur quel chiffre comparer les deux côtés (value, RAP ou les deux).',
    defaults: { kind: 'standard', basis: 'value' } },
  // Les plans B (16 déc., MYd : « pourquoi pas un bloc directement, plus stratégique »). Depuis le 19 déc. il se branche sur une sortie « Sinon ».
  fallback:  { stage: 3, icon: 'refresh', title: 'Plan B',              single: true,
    hint: 'Pour un joueur où la stratégie ne trouve aucune offre : RoNote essaie ces autres offres, dans l’ordre, avec tes items RAP (sans value).',
    defaults: { kinds: ['freeup'], giveMin: 2, giveMax: 4, getMax: 3, profit: 'same', min: 0, max: 30 } },
  request:   { stage: 4, icon: 'inbox',   title: 'Items demandés',      required: true,
    hint: "Ce que tu demandes à chaque joueur, et les items que tu refuses de recevoir.",
    defaults: { mode: 'best', max: 2, demand: -1, vmin: 0, vmax: 0, noProjected: true, noRare: false, noFalling: false } },
  margin:    { stage: 5, icon: 'percent', title: 'Profit',
    hint: 'Ce que tu acceptes de gagner ou de perdre sur chaque trade, en % de ton lot ou en R$ de value. Un minimum négatif = une perte maximale.',
    defaults: { unit: 'pct', min: 5, max: 30, theirMin: 0, cancel: true } },
  // « Limites » (20 déc., MYd : « un trade toutes les 60 s, ce serait mentir ») : le délai est un minimum, pas un rythme.
  pace:      { stage: 6, icon: 'clock',   title: 'Limites',             single: true,
    hint: 'L’attente entre deux trades, combien par heure et sur 24 h, quand l’envoi s’arrête, et qui ne pas relancer.',
    defaults: { delay: MIN_DELAY, hourMax: HOUR_LIMIT, maxTrades: 25, skipDays: 7, dayMax: DAY_LIMIT, maxHours: 0 } }
};

/** Le Compte suivi de l'Authentificateur quand son 2FA est coché. */
const unfold = (list) => list.flatMap(b => (b?.type === 'account' && b.twofa ? [b, { id: `${b.id}.auth`, type: 'auth' }] : [b]));
/** L'id du bloc posé sur la toile qui tient ce bloc (lui-même, ou le Compte de l'Authentificateur). */
export const ownerId = (id) => (typeof id === 'string' && id.includes('.') ? id.split('.')[0] : id);
/** Tous les blocs, l'Authentificateur du Compte compris. */
export const allBlocks = (flow) => unfold(Array.isArray(flow?.blocks) ? flow.blocks : []);
/** Le bloc d'un type (le premier qui compte). */
export const findBlock = (flow, type) => activeBlocks(flow).find(b => b.type === type) || allBlocks(flow).find(b => b.type === type);

export const STRATEGIES = {
  standard:  ['Standard', 'La marge se calcule sur la base choisie, rien de plus.'],
  projected: ['Projected mass', 'Tu donnes tes projecteds : le joueur gagne au RAP, toi à la value.'],
  flip:      ['Flip', 'Tu écoules tes items (projecteds compris) contre des items qui se revendent : bonne demande, tendance pas en baisse, pas projected.'],
  upgrade:   ['Upgrade', 'Plusieurs de tes items contre un seul plus gros.'],
  downgrade: ['Downgrade', 'Un de tes items contre plusieurs plus petits.'],
  freeup:    ['Free upgrade', 'Plusieurs de tes items RAP (sans value) contre un item à value : le joueur gagne au RAP, toi à la value.']
};
/** Les modes du bloc Items donnés. `smart` : affiché, pas encore choisissable. */
export const GIVE_MODES = {
  all:   ['Tout mon inventaire', 'RoNote pioche dans tout ton inventaire échangeable, sauf tes exclusions : une offre différente à chaque joueur.'],
  pool:  ['Parmi ces items', 'Tu choisis une réserve, RoNote monte la meilleure offre avec.'],
  fixed: ['Ces items exactement', 'Le même lot part à chaque joueur.'],
  proj:  ['Mes projecteds, chacun à son prix', 'Un projected par trade : pour chacun, la perte que tu acceptes, l’égalité ou l’overpay voulu, en value ou en RAP.'],
  smart: ['Smart', 'RoNote choisira lui-même quoi donner, joueur par joueur.']
};
export const BASES = { value: 'Value', rap: 'RAP', both: 'Value et RAP' };
/** Ce que veut dire chaque base, en une ligne (bloc Stratégie). */
export const BASE_HINTS = {
  value: 'Les cotes Rolimon\u2019s : ce que vaut vraiment l\u2019item. Le choix conseillé.',
  rap: 'Le prix moyen des dernières ventes. Bouge vite, se manipule.',
  both: 'Le plus prudent : il faut gagner sur la value et sur le RAP à la fois.'
};
/** Stratégies où la base est imposée : toi à la value, lui au RAP. */
export const BASE_LOCKED = new Set(['projected', 'freeup']);
/**
 * Projected flip : le prix d'un de mes projecteds (mode « proj » du bloc Items donnés),
 * rangé sur l'item lui-même : `aim` (perte acceptée, égal, overpay), `amt` (R$), `on` (value ou RAP).
 */
export const PRICE_AIMS = {
  loss:  ['Perte', 'Tu acceptes de perdre jusqu’à ce montant pour t’en défaire.'],
  equal: ['Égal', 'Un trade égal, à 3 % près.'],
  gain:  ['Overpay', 'Tu veux recevoir au moins ce montant en plus.'],
  smart: ['Smart', 'RoNote vise le plus de gain possible pour toi : en value, en RAP, ou les deux.']
};
export const EQUAL_PCT = 3;
/** Smart : le gain au RAP que le joueur doit voir, au moins (%) ; et mon gain en value, au plus (%), au-delà personne n'accepte. */
export const SMART_RAP = 5, SMART_MAX = 40;
/** Smart en value et en RAP : le joueur perd des deux côtés, il n'accepte qu'un petit écart (%, sur chacun). */
export const SMART_BOTH = 10;
/**
 * Offre habillée (Projected flip) : le projected noyé parmi d'autres items, des deux côtés, pour que le joueur ne
 * fasse pas le calcul d'un coup d'œil. Le prix du projected vaut pour tout le trade. `SPREAD` : ce que vaut un item
 * de plus dans l'offre, en part de la fourchette de prix (0,06 : un item de plus passe devant un écart de 6 %).
 */
export const DRESS_MAX = 3, SPREAD = 0.06;
/** L'accompagnement, choisi par RoNote : un item qui se revend (demande Bonne ou mieux, pas en baisse), ni projected
 * ni rare, hors exclusions, et pas plus de la moitié du projected : le projected reste la pièce principale. */
export const FILL_SHARE = 0.5;
/** Ce que l'Habillage laisse régler : le poids de chaque item (en % du projected), le genre d'items, lesquels garder. */
export const DRESS_SHARES = [25, 50, 75];
export const DRESS_KINDS = { value: 'À value', rap: 'RAP seulement', both: 'Les deux' };
// Au hasard (le défaut, 20 déc., MYd : « tout le temps envoyer les mêmes… ») : absent des réglages compilés.
export const DRESS_ORDERS = { random: 'Au hasard', top: 'Les plus gros', demand: 'Les plus demandés', small: 'Les plus petits' };
/**
 * Habillage Smart (16 déc., MYd) : RoNote choisit aussi le nombre d'items ajoutés (1 à DRESS_MAX), celui qui fait la
 * meilleure offre, et peut mêler des items à value et des items RAP seulement (le joueur lit le RAP). Le plafond suit
 * le RAP du projected, ce que le joueur voit : le projected reste la pièce principale.
 */
export function fillersFor(mine, cfg, proj, rand = null) {
  const f = cfg.give.fill || {};
  const ok = dressable(mine, cfg, proj);
  const big = (a, b) => worthOf(b, cfg.basis) - worthOf(a, cfg.basis);
  const by = f.order === 'small' ? (a, b) => big(b, a) : f.order === 'demand' ? (a, b) => num(b.demand, -1) - num(a.demand, -1) || big(a, b) : big;
  // Au hasard (sans `order`) : une main tirée pour ce joueur parmi tout ce qui convient, quelques items de plus que
  // les places à remplir, pour que deux offres ne se ressemblent pas. Sans tirage (`rand` absent) : les plus gros.
  const draw = !f.order && rand;
  const room = draw ? Math.min(POOL_CAP - 1, num(cfg.give.max, 2) + 2) : POOL_CAP - 1;
  const pick = (list) => {
    if (!draw) return list.sort(by);
    for (let n = list.length - 1; n > 0; n--) { const k = Math.floor(rand() * (n + 1)); [list[n], list[k]] = [list[k], list[n]]; }
    return list;
  };
  const val = ok.filter(i => !i.noValue), rap = ok.filter(i => i.noValue);
  if (!val.length || !rap.length) return pick(ok).slice(0, room).sort(by);
  // Les deux genres dans la réserve : sinon les plus gros items à value prenaient toutes les places.
  const half = Math.ceil(room / 2);
  pick(val); pick(rap);
  return [...val.slice(0, Math.max(half, room - rap.length)), ...rap.slice(0, Math.max(room - half, room - val.length))].slice(0, room).sort(by);
}
/** Tout ce qui peut partir à côté d'un projected avec ces réglages, du plus gros au plus petit (l'aperçu les montre tous). */
export function dressable(mine, cfg, proj) {
  if (!proj) return [];
  const f = cfg.give.fill || {}, smart = !!f.smart;
  const except = new Set(f.except || []);
  const only = f.only?.length ? new Set(f.only) : null;
  if (only) mine = (mine || []).filter(i => only.has(String(i.uaid)));
  // 20 déc. (MYd : « pas assez complet ») : ce qui était fixé se règle. Sans réglage, les valeurs d'avant.
  const rapToo = f.kinds ? f.kinds !== 'value' : smart, valToo = f.kinds !== 'rap';
  const cap = (rapToo ? Math.max(worthOf(proj, cfg.basis), rapOf(proj)) : worthOf(proj, cfg.basis)) * (num(f.share) || FILL_SHARE);
  // Demande « Toutes » (−1) : n'importe quel item à value, même peu demandé ou en baisse.
  const sells = (i) => f.demand === -1 || (num(i.demand, -1) >= num(f.demand, 3) && num(i.trend, -1) !== 0);
  return (mine || []).filter(i => String(i.uaid) !== String(proj.uaid) && usable(i, cfg.basis, true) && !i.projected && !i.rare
    && !except.has(String(i.uaid)) && worthOf(i, cfg.basis) <= cap && (!rapToo || rapOf(i) <= cap) && ((valToo && sells(i)) || (rapToo && i.noValue)))
    .sort((a, b) => worthOf(b, cfg.basis) - worthOf(a, cfg.basis));
}
/** La fourchette d'un projected à son prix, comme la donnerait un bloc Profit : base, unité, bornes. */
export function priceRange(p) {
  const basis = p?.on === 'rap' ? 'rap' : 'value', amt = Math.max(0, num(p?.amt));
  const aim = PRICE_AIMS[p?.aim] ? p.aim : 'equal';
  if (aim === 'loss') return { aim, amt, basis, unit: 'abs', min: -amt, max: 0 };
  // Overpay : au moins `amt`, et pas au point que personne n'accepte.
  if (aim === 'gain') return { aim, amt, basis, unit: 'abs', min: amt, max: Math.max(amt * 2, amt + 1000) };
  // Smart, `on` dit ce que je gagne. Value : le plus de value pour moi (au pire à peine sous l'égalité), le joueur
  // gagnant au RAP ; le RAP gonflé du projected fait le reste, pour lui l'offre a l'air d'une win. RAP : le plus de
  // RAP pour moi, et lui voit un trade égal en value. Les deux : un gain sur chacun, le plus petit des deux poussé
  // au plus haut (planOffer), plafonné bas puisque le joueur ne voit de gain nulle part.
  if (aim === 'smart' && p?.on === 'rap') return { aim, amt: 0, basis: 'rap', unit: 'pct', min: -EQUAL_PCT, max: SMART_MAX, theirValue: -EQUAL_PCT, greedy: true };
  // « Value et RAP » en Smart (retiré le 16 déc.) : gagner au RAP, c'est que le joueur y perd ; il refusait (DawetAyu20,
  // −5,1 % au RAP pour lui). Un réglage resté d'avant se lit comme Smart en value.
  // Partage (16 déc., MYd : « faire croire que c'est une win pour l'autre au RAP, tout en restant une win pour nous ») :
  // 0 = le plus de value pour moi ; plus haut, une part du gain va à son gain au RAP. Toujours au moins à égalité en value.
  const share = Math.min(100, Math.max(0, num(p?.share)));
  if (aim === 'smart' && share) return { aim, amt: 0, basis: 'value', unit: 'pct', min: 0, max: SMART_MAX, theirRap: 0, share: share / 100, greedy: true };
  // Jamais sous l'égalité en value (16 déc., MYd : un trade parti à −2,8 % avec Smart, qui tolérait −3 %).
  if (aim === 'smart') return { aim, amt: 0, basis: 'value', unit: 'pct', min: 0, max: SMART_MAX, theirRap: SMART_RAP, greedy: true };
  return { aim, amt: 0, basis, unit: 'pct', min: -EQUAL_PCT, max: EQUAL_PCT };
}
/** Partenaires récents : ce qui fait de quelqu'un un partenaire, et dans quel ordre on les contacte. */
export const PARTNER_KINDS = {
  done: ['Trades conclus', 'Un trade accepté des deux côtés.'],
  in:   ['Offres reçues', 'Il t’a envoyé une offre, acceptée ou non.'],
  out:  ['Offres envoyées', 'Tu lui as envoyé une offre (mass send compris).']
};
export const PARTNER_SORTS = { recent: 'Les plus récents', often: 'Les plus fréquents' };
/**
 * Les groupes d'items de mon inventaire : des listes toutes faites, pour choisir vite
 * (sélecteur d'items) ou pour limiter « Tout mon inventaire » à un genre d'items.
 * `noValue` : pas de value Rolimon's, l'item ne se chiffre qu'à son RAP.
 */
export const ITEM_GROUPS = {
  all:       ['Tous', () => true],
  value:     ['Avec value', (i) => !i.noValue],
  rap:       ['RAP seulement', (i) => !!i.noValue],
  projected: ['Projecteds', (i) => !!i.projected],
  demand:    ['Bonne demande', (i) => num(i.demand, -1) >= 3],
  rare:      ['Rares', (i) => !!i.rare]
};
export const inGroup = (i, group) => (ITEM_GROUPS[group] || ITEM_GROUPS.all)[1](i);
export const DEMANDS = ['Terrible', 'Faible', 'Normale', 'Bonne', 'Élevée', 'Très élevée'];

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clampInt = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(num(v, d))));
const stageOf = (b) => BLOCKS[b?.type]?.stage ?? 99;
export const isSource = (b) => !!BLOCKS[b?.type]?.target;
/** Une source qui donne des joueurs (pas le bloc Ne pas contacter). */
export const isTarget = (b) => isSource(b) && !BLOCKS[b.type].deny;

/** Les ports d'un type de bloc : une source n'a pas d'entrée, le Rythme pas de sortie. */
export const portsOf = (type) => ({ in: !!BLOCKS[type] && !BLOCKS[type].target && type !== 'dress', out: !!BLOCKS[type] && type !== 'pace' && type !== 'dress' });

/** Un bloc neuf, avec un identifiant propre au scénario et sa place sur la toile. */
export function newBlock(type, at = null, id = null) {
  const def = BLOCKS[type];
  if (!def) throw new Error(`bloc inconnu : ${type}`);
  return { id: id || `b${Math.random().toString(36).slice(2, 9)}`, type, x: num(at?.x), y: num(at?.y), ...structuredClone(def.defaults) };
}

/* -------------------------------- le graphe -------------------------------- */

const byId = (flow) => new Map((flow.blocks || []).map(b => [b.id, b]));
const linksOf = (flow) => (Array.isArray(flow?.links) ? flow.links : []);
/** Une liaison de branche, hors de la chaîne : « Sinon » (`alt`, vers le haut) ou « Avec » (`plus`, vers le bas). */
const side = (l) => !!(l.alt || l.plus);
/**
 * L'habillage d'un bloc Items donnés (20 déc., MYd : « ça pourrait être une branche à part ») : le bloc Habillage branché
 * sur sa sortie « Avec ». Un scénario d'avant gardait ces réglages dans Items donnés (`dress`) : lus tels quels tant
 * qu'il n'est pas converti (hoistDress).
 */
export function dressOf(flow, give) {
  if (!give || give.type !== 'give') return null;
  const to = linksOf(flow).find(l => l.plus && l.from === give.id)?.to;
  const b = to && (flow.blocks || []).find(x => x.id === to && x.type === 'dress');
  return b || (give.dress ? { fillMax: give.fillMax, must: give.dressMust, companions: give.companions, except: give.except } : null);
}

/**
 * La chaîne : du Compte, en suivant les sorties. Une boucle (impossible
 * depuis la toile, mais un scénario abîmé) s'arrête au bloc déjà vu.
 */
export function chainOf(flow) {
  const map = byId(flow);
  const start = (flow.blocks || []).find(b => b.type === 'account');
  const out = [];
  const seen = new Set();
  for (let b = start; b && !seen.has(b.id); b = map.get(linksOf(flow).find(l => l.from === b.id && !side(l))?.to)) {
    seen.add(b.id);
    out.push(b);
  }
  return out;
}

/** Les blocs qui comptent : la chaîne, et les sources reliées à l'un de ses blocs. */
export function activeBlocks(flow) {
  const chain = chainOf(flow);
  const onChain = new Set(chain.map(b => b.id));
  const sources = (flow.blocks || []).filter(b => isSource(b) && linksOf(flow).some(l => l.from === b.id && onChain.has(l.to)));
  return unfold([...sources, ...chain]);
}

/*
 * Les « Sinon » (19 déc., MYd : « une branche qui sort vers le haut, c'est else : à la place, je fais ça »). Une liaison
 * `alt` part du haut d'un bloc de l'offre vers le bloc qui le REMPLACE quand aucune offre n'est trouvée pour un joueur :
 * tout le reste de la chaîne est gardé. Le remplaçant a sa propre sortie « Sinon » : ils s'essaient dans l'ordre.
 * Un Plan B se branche sur n'importe laquelle.
 */
const ALT_SLOT = { give: 'give', compose: 'give', strategy: 'strategy', request: 'request', margin: 'margin' };
/** Ce type de bloc a-t-il une sortie « Sinon » ? */
export const hasAlt = (type) => !!ALT_SLOT[type] || type === 'fallback';
const altFits = (root, x) => x.type === 'fallback' || (!!ALT_SLOT[x.type] && ALT_SLOT[x.type] === ALT_SLOT[root.type]);
const altNext = (flow, map, b) => map.get(linksOf(flow).find(l => l.alt && l.from === b.id)?.to);
/** Les remplaçants, dans l'ordre où ils s'essaient : `root` est le bloc de la chaîne, `block` ce qui prend sa place. */
export function altsOf(flow) {
  const map = byId(flow), chain = chainOf(flow), skip = new Set(chain.map(b => b.id)), out = [];
  for (const root of chain) {
    if (!ALT_SLOT[root.type]) continue;
    for (let x = altNext(flow, map, root); x && !skip.has(x.id); x = altNext(flow, map, x)) { skip.add(x.id); out.push({ root, block: x }); }
  }
  return out;
}
/** Le scénario où `block` tient la place de `root` sur la chaîne, sans les « Sinon » : ce que le moteur lit pour ce remplaçant. */
const swapped = (flow, root, block) => ({ ...flow, links: linksOf(flow).filter(l => !l.alt && (l.plus ? l.from !== root.id : l.from !== block.id && l.to !== block.id))
  .map(l => (l.plus ? l : { from: l.from === root.id ? block.id : l.from, to: l.to === root.id ? block.id : l.to })) });
/** Les blocs qui servent : ceux qui comptent, les remplaçants branchés sur un « Sinon », et leurs habillages (« Avec »). */
export function usedBlocks(flow) {
  const used = [...activeBlocks(flow), ...altsOf(flow).map(a => a.block)];
  return [...used, ...used.map(b => dressOf(flow, b)).filter(d => d?.id)];
}

/**
 * Peut-on tirer une liaison de `from` à `to` ? null si oui, sinon la raison
 * (texte à traduire, et ses variables). La toile refuse la liaison et
 * l'affiche ; `connect` ne l'applique jamais.
 */
export function linkProblem(flow, from, to, alt = false) {
  const map = byId(flow);
  const a = map.get(from), b = map.get(to);
  if (!a || !b || a.id === b.id) return { msg: 'Liaison impossible' };
  // « Avec » (`alt` = 'plus') : d'Items donnés à son Habillage, et rien d'autre.
  if (alt === 'plus') return a.type === 'give' && b.type === 'dress' ? null : { msg: 'L’Habillage se branche sous Items donnés, sur sa sortie « Avec »' };
  if (a.type === 'dress' || (b.type === 'dress' && !alt)) return { msg: 'L’Habillage se branche sous Items donnés, sur sa sortie « Avec »' };
  if (alt) {
    if (!hasAlt(a.type)) return { msg: 'Liaison impossible' };
    if (chainOf(flow).some(x => x.id === b.id)) return { msg: '« Sinon » mène à un bloc à part : pose-en un autre, hors de la chaîne' };
    // Le bloc de la chaîne que `a` remplace déjà (lui-même s'il n'est branché nulle part) dit ce qui peut suivre.
    let root = a;
    for (const seen = new Set(); !seen.has(root.id);) { seen.add(root.id); root = map.get(linksOf(flow).find(l => l.alt && l.to === root.id)?.from) || root; }
    if (!(b.type === 'fallback' || (ALT_SLOT[b.type] && (!ALT_SLOT[root.type] || altFits(root, b))))) {
      return { msg: '« {name} » ne remplace pas « {prev} » : branche un bloc du même genre, ou un Plan B', vars: { name: BLOCKS[b.type].title, prev: BLOCKS[root.type].title } };
    }
    for (let x = b, seen = new Set(); x && !seen.has(x.id); x = altNext(flow, map, x)) {
      if (x.id === a.id) return { msg: 'Cette liaison ferait une boucle' };
      seen.add(x.id);
    }
    return null;
  }
  if (a.type === 'fallback' || b.type === 'fallback') return { msg: 'Le Plan B se branche sur une sortie « Sinon », en haut d’un bloc' };
  if (!portsOf(a.type).out) return { msg: '« {name} » termine la chaîne : il n’a pas de sortie', vars: { name: BLOCKS[a.type].title } };
  if (!portsOf(b.type).in) return { msg: 'Une source ne reçoit rien : relie-la vers la chaîne', vars: {} };
  if (stageOf(a) > stageOf(b)) {
    return { msg: '« {name} » doit venir avant « {prev} »', vars: { name: BLOCKS[b.type].title, prev: BLOCKS[a.type].title } };
  }
  // Une boucle : `to` mène déjà à `from`.
  const seen = new Set();
  for (let x = to; x && !seen.has(x); x = linksOf(flow).find(l => l.from === x && !side(l))?.to) {
    if (x === from) return { msg: 'Cette liaison ferait une boucle' };
    seen.add(x);
  }
  return null;
}

/**
 * Relie deux blocs. Une sortie ne mène qu'à un bloc : l'ancienne liaison de
 * `from` est remplacée. Une entrée accepte toutes les sources, mais un seul
 * bloc de la chaîne : l'ancienne liaison non-source vers `to` est remplacée.
 * `alt` : la sortie « Sinon » de `from`. Elle a sa propre liaison, et le bloc branché dessus perd sa sortie normale
 * (il remplace, la chaîne continue après le bloc remplacé).
 */
export function connect(flow, from, to, alt = false) {
  if (linkProblem(flow, from, to, alt)) return flow;
  // Un Habillage par bloc Items donnés, et un seul propriétaire par Habillage.
  if (alt === 'plus') return { ...flow, links: [...linksOf(flow).filter(l => !(l.plus && (l.from === from || l.to === to))), { from, to, plus: true }] };
  const map = byId(flow);
  const fromSource = isSource(map.get(from));
  const links = linksOf(flow).filter(l => l.plus || (!(l.from === from && !!l.alt === !!alt) && (fromSource || l.to !== to || isSource(map.get(l.from))) && !(alt && l.from === to && !l.alt)));
  return { ...flow, links: [...links, alt ? { from, to, alt: true } : { from, to }] };
}

export const disconnect = (flow, from, to) => ({ ...flow, links: linksOf(flow).filter(l => !(l.from === from && l.to === to)) });

/** Retire un bloc et ses liaisons ; le bloc d'avant est relié au suivant (on ne casse pas la chaîne). */
export function removeBlock(flow, id) {
  const links = linksOf(flow);
  const before = links.find(l => l.to === id && !isSource(byId(flow).get(l.from)));
  // Un remplaçant retiré : le « Sinon » d'avant mène au remplaçant d'après.
  const after = !before?.plus && links.find(l => l.from === id && !l.plus && !!l.alt === !!before?.alt);
  let next = { ...flow, blocks: (flow.blocks || []).filter(b => b.id !== id), links: links.filter(l => l.from !== id && l.to !== id) };
  if (before && after) next = connect(next, before.from, after.to, !!before.alt);
  return next;
}

/** Retire plusieurs blocs d'un coup (le Compte reste) : la chaîne se recoud autour de chacun. */
export const removeBlocks = (flow, ids) =>
  [...ids].reduce((f, id) => (byId(f).get(id)?.type === 'account' ? f : removeBlock(f, id)), flow);

/** Copie : les blocs choisis (sans le Compte) et les liaisons entre eux, détachés du scénario. */
export function copyBlocks(flow, ids) {
  const keep = new Set([...ids].filter(id => byId(flow).get(id)?.type !== 'account' && byId(flow).has(id)));
  return {
    blocks: (flow.blocks || []).filter(b => keep.has(b.id)).map(b => structuredClone(b)),
    links: linksOf(flow).filter(l => keep.has(l.from) && keep.has(l.to)).map(l => ({ ...l }))
  };
}

/**
 * Colle une copie, décalée de (dx, dy), avec de nouveaux IDs et ses liaisons internes. Un bloc unique
 * (Items donnés, Rythme…) déjà présent n'est pas dupliqué : il part dans `skipped`.
 */
export function pasteBlocks(flow, clip, dx = 40, dy = 40) {
  const has = new Set((flow.blocks || []).map(b => b.type));
  const ids = new Map(), skipped = [];
  const blocks = [];
  for (const b of clip?.blocks || []) {
    const def = BLOCKS[b.type];
    if (!def || b.type === 'account' || (def.single && has.has(b.type))) { skipped.push(b.type); continue; }
    const nb = { ...structuredClone(b), id: newBlock(b.type).id, x: num(b.x) + dx, y: num(b.y) + dy };
    ids.set(b.id, nb.id); has.add(b.type); blocks.push(nb);
  }
  let next = { ...flow, blocks: [...(flow.blocks || []), ...blocks] };
  for (const l of clip?.links || []) if (ids.has(l.from) && ids.has(l.to)) next = connect(next, ids.get(l.from), ids.get(l.to), l.plus ? 'plus' : !!l.alt);
  return { flow: next, ids: [...ids.values()], skipped };
}

/**
 * Range la toile : les sources en colonne à gauche, la chaîne en ligne,
 * les blocs non reliés en dessous. Ne touche pas aux liaisons. `heights`
 * (id → hauteur affichée, branches de paramètres comprises) : la toile la
 * connaît, le rangement s'en sert pour que rien ne se chevauche.
 */
export function tidy(flow, heights = null) {
  const h = (b) => Math.max(GAP_Y - 28, Number(heights?.get?.(b.id)) || GAP_Y - 28);
  const chain = chainOf(flow);
  const onChain = new Set(chain.map(b => b.id));
  const sources = (flow.blocks || []).filter(isSource);
  const alts = altsOf(flow), isAlt = new Set(alts.map(a => a.block.id));
  // Un Habillage se range sous son bloc Items donnés : la colonne compte les deux.
  const under = new Map([...chain, ...alts.map(a => a.block)].map(b => [b.id, dressOf(flow, b)]).filter(([, d]) => d?.id));
  const isDress = new Set([...under.values()].map(d => d.id));
  const col = (b) => h(b) + (under.has(b.id) ? gap * 2 + h(under.get(b.id)) : 0);
  const loose = (flow.blocks || []).filter(b => !onChain.has(b.id) && !isSource(b) && !isAlt.has(b.id) && !isDress.has(b.id));
  const pos = new Map();
  const top = 60, gap = 28;
  let y = top;
  for (const b of sources) { pos.set(b.id, { x: 40, y }); y += h(b) + gap; }
  const srcBottom = sources.length ? y - gap : top;
  const rowY = sources.length ? top + Math.max(0, Math.round((srcBottom - top) / 2 - 40)) : top;
  chain.forEach((b, i) => pos.set(b.id, { x: 40 + GAP_X * (i + 1), y: rowY }));
  const chainBottom = Math.max(rowY, ...chain.map(b => rowY + col(b)));
  const lowY = Math.max(srcBottom, chainBottom) + gap * 2;
  loose.forEach((b, i) => pos.set(b.id, { x: 40 + GAP_X * (i + 1), y: lowY }));
  // Les « Sinon » s'empilent au-dessus du bloc remplacé : un étage par rang.
  const rank = new Map(), floors = [];
  for (const { root, block } of alts) {
    const k = (rank.get(root.id) || 0) + 1;
    rank.set(root.id, k);
    (floors[k] ||= []).push([block, pos.get(root.id).x]);
  }
  let floorY = rowY;
  for (const row of floors.filter(Boolean)) {
    floorY -= gap * 3 + Math.max(...row.map(([b]) => col(b)));
    for (const [b, x] of row) pos.set(b.id, { x, y: floorY });
  }
  // shortcut: sous un remplaçant, l'Habillage passe devant sa liaison « Sinon » ; à décaler si le cas devient courant.
  for (const [id, d] of under) pos.set(d.id, { x: pos.get(id).x, y: pos.get(id).y + h(byId(flow).get(id)) + gap * 2 });
  const lift = Math.max(0, top - floorY);   // rien au-dessus du haut de la toile
  return { ...flow, blocks: (flow.blocks || []).map(b => (pos.has(b.id) ? { ...b, x: pos.get(b.id).x, y: pos.get(b.id).y + lift } : { ...b })) };
}

/**
 * Les blocs d'avant 2.19.11 devenus des réglages : Items aléatoires → Items
 * donnés en mode « Tout mon inventaire », Base de calcul → Stratégie,
 * Demande minimale / Valeur par item / Exclusions → filtres d'Items demandés.
 * Smart (qui ne faisait rien) disparaît. Le bloc retiré est sauté : son
 * précédent est relié à son suivant. Seul un bloc qui comptait (sur la chaîne,
 * ou tout bloc d'un scénario sans liaisons) passe ses réglages.
 */
const FOLDED = ['random', 'smart', 'basis', 'demand', 'range', 'exclude'];
function splice(f, id) {
  if (!Array.isArray(f.links)) return { ...f, blocks: f.blocks.filter(b => b.id !== id) };
  const map = byId(f);
  const before = f.links.find(l => l.to === id && !isSource(map.get(l.from)));
  const after = f.links.find(l => l.from === id);
  const links = f.links.filter(l => l.from !== id && l.to !== id);
  if (before && after) links.push({ from: before.from, to: after.to });
  if (after) for (const l of f.links) if (l.to === id && isSource(map.get(l.from))) links.push({ from: l.from, to: after.to });
  return { ...f, blocks: f.blocks.filter(b => b.id !== id), links };
}
/** 16 déc. : les plans B de la Stratégie (`then`) deviennent un bloc Plan B, relié juste après elle. */
function splitFallback(flow, st) {
  const kinds = st.then.filter(k => FALLBACKS[k]);
  const blocks = flow.blocks.map(b => (b === st ? (({ then, ...x }) => x)(b) : b));
  if (!kinds.length || flow.blocks.some(b => b?.type === 'fallback')) return { ...flow, blocks };
  const fb = { ...newBlock('fallback', { x: st.x, y: num(st.y) + 170 }), kinds };
  if (!Array.isArray(flow.links)) return { ...flow, blocks: [...blocks, fb] };
  const links = flow.links.map(l => (l.from === st.id ? { ...l, from: fb.id } : l));
  return { ...flow, blocks: [...blocks, fb], links: [...links, { from: st.id, to: fb.id }] };
}
const strip = ({ id, type, x, y, ...rest }) => rest;
/**
 * 19 déc. (MYd, maquette D) : l'Offre unique du 18 déc. redevient ses blocs, à la suite sur la chaîne, là où elle était
 * (ce qui la suit est poussé à droite). Seuls les réglages du type choisi sont gardés.
 */
const OFFER_PARTS = { fixed: ['compose'], flip: ['give', 'strategy', 'request', 'margin'], calc: ['give', 'strategy', 'request', 'margin'] };
const FLIP_START = { give: { mode: 'proj' }, strategy: { kind: 'flip', basis: 'value' }, request: { mode: 'best', max: 4, demand: 3, noProjected: true, noRare: true, noFalling: true } };
function unfoldOffer(f) {
  for (const o of f.blocks.filter(b => b?.type === 'offer')) {
    const kind = OFFER_PARTS[o.kind] ? o.kind : 'calc', bag = o[kind] && typeof o[kind] === 'object' ? o[kind] : {};
    const parts = OFFER_PARTS[kind].map((type, i) => ({
      ...structuredClone(BLOCKS[type].defaults), ...structuredClone((kind === 'flip' && !bag[type] && FLIP_START[type]) || {}), ...strip(structuredClone(bag[type] || {})),
      id: i ? `${o.id}_${type}` : o.id, type, x: num(o.x) + GAP_X * i, y: num(o.y)
    }));
    const last = parts[parts.length - 1].id, push = GAP_X * (parts.length - 1);
    f = { ...f,
      blocks: f.blocks.flatMap(b => (b === o ? parts : [num(b.x) > num(o.x) ? { ...b, x: num(b.x) + push } : b])),
      links: Array.isArray(f.links) ? [...f.links.map(l => (l.from === o.id ? { ...l, from: last } : l)), ...parts.slice(1).map((p, i) => ({ from: parts[i].id, to: p.id }))] : f.links };
  }
  return f;
}
/** 19 déc. : le Plan B quitte la chaîne pour la sortie « Sinon » de la Stratégie (à défaut, du premier bloc de l'offre). */
function hoistFallback(f) {
  if (!Array.isArray(f.links)) return f;
  const chain = chainOf(f), fb = chain.find(b => b.type === 'fallback');
  if (!fb) return f;
  // Après un Trade composé il était ignoré : il reste à part, sans rien changer à ce qui part.
  const root = chain.some(b => b.type === 'compose') ? null : chain.find(b => b.type === 'strategy') || chain.find(b => ALT_SLOT[b.type]);
  const g = splice(f, fb.id);
  const at = root ? { x: num(root.x), y: num(root.y) - ALT_DY } : {};
  return { ...g, blocks: [...g.blocks, { ...fb, ...at }], links: root ? [...g.links, { from: root.id, to: fb.id, alt: true }] : g.links };
}
/**
 * 20 déc. (MYd, maquette D) : l'habillage, extension d'Items donnés, devient un bloc branché sous lui (« Avec »).
 * Les mêmes réglages, donc la même compilation : un envoi en cours ne passe pas pour modifié.
 */
export const DRESS_DY = 260;
function hoistDress(f) {
  if (!Array.isArray(f.links)) return f;
  for (const g of f.blocks.filter(b => b?.type === 'give' && b.dress && b.mode === 'proj')) {
    const { dress, fillMax, dressMust, companions, ...rest } = g;
    const d = { ...structuredClone(BLOCKS.dress.defaults), id: `${g.id}_dress`, type: 'dress', x: num(g.x), y: num(g.y) + DRESS_DY,
      ...(fillMax !== undefined ? { fillMax } : {}), must: !!dressMust, companions: structuredClone(companions || []), except: structuredClone(g.except || []) };
    f = { ...f, blocks: [...f.blocks.map(b => (b === g ? rest : b)), d], links: [...f.links.filter(l => !(l.plus && l.from === g.id)), { from: g.id, to: d.id, plus: true }] };
  }
  return f;
}
function foldAuth(f) {
  const auth = f.blocks.filter(b => b?.type === 'auth');
  if (!auth.length) return f;
  for (const a of auth) f = splice(f, a.id);
  return { ...f, blocks: f.blocks.map(b => (b.type === 'account' ? { ...b, twofa: true } : b)) };
}
export function migrateFlow(flow) {
  flow = migrateOld(flow);
  if (!Array.isArray(flow?.blocks)) return flow;
  return hoistDress(hoistFallback(healLinks(foldAuth(unfoldOffer(flow)))));
}
/**
 * Du 19 au 20 déc., l'enregistrement ne gardait que `from` et `to` : les « Sinon » et les « Avec » revenaient en
 * liaisons ordinaires, et leurs blocs « non reliés ». Une liaison ordinaire vers un Habillage, vers un Plan B en bout
 * de course ou vers un bloc du même genre ne peut être que l'une d'elles : elle retrouve son genre.
 */
function healLinks(f) {
  if (!Array.isArray(f.links)) return f;
  const map = byId(f);
  const ends = (id) => !f.links.some(x => x && x.from === id && !side(x));
  let fixed = false;
  const links = f.links.map(l => {
    const a = !l || side(l) ? null : map.get(l.from), b = a && map.get(l.to);
    if (!b) return l;
    const kind = a.type === 'give' && b.type === 'dress' ? 'plus'
      : hasAlt(a.type) && (b.type === 'fallback' ? ends(b.id) : !!ALT_SLOT[b.type] && ALT_SLOT[b.type] === ALT_SLOT[a.type]) ? 'alt' : '';
    if (!kind) return l;
    fixed = true;
    return { from: l.from, to: l.to, [kind]: true };
  });
  return fixed ? { ...f, links } : f;
}
function migrateOld(flow) {
  const st = (flow?.blocks || []).find(b => b?.type === 'strategy' && Array.isArray(b.then));
  if (st) flow = splitFallback(flow, st);
  let blocks = Array.isArray(flow?.blocks) ? flow.blocks : [];
  // 9 déc. : l'accompagnement choisi à la main (`fill`, parfois tout l'inventaire) est remplacé par le choix de RoNote.
  if (blocks.some(b => b?.fill)) { blocks = blocks.map(({ fill, ...b }) => b); flow = { ...flow, blocks }; }
  if (!blocks.some(b => FOLDED.includes(b?.type))) return flow;
  let f = { ...flow, blocks: blocks.map(b => ({ ...b })) };
  const on = Array.isArray(f.links) ? new Set(chainOf(f).map(b => b.id)) : null;
  const live = (b) => !on || on.has(b.id);
  const get = (type) => f.blocks.find(b => b.type === type && live(b)) || f.blocks.find(b => b.type === type);
  for (const type of FOLDED) {
    for (const old of f.blocks.filter(b => b.type === type)) {
      if (live(old)) {
        if (type === 'random') {
          for (const g of f.blocks.filter(b => b.type === 'give')) f = splice(f, g.id);
          Object.assign(f.blocks.find(b => b.id === old.id), { type: 'give', mode: 'all', items: [], except: old.except || [], max: old.max ?? 2 });
          continue;
        }
        if (type === 'basis' && !get('strategy')) {
          Object.assign(f.blocks.find(b => b.id === old.id), { type: 'strategy', kind: 'standard', basis: old.kind || 'value' });
          continue;
        }
        const st = get('strategy'), rq = get('request');
        if (type === 'basis') st.basis = old.kind || 'value';
        if (rq && type === 'demand') rq.demand = num(old.min, 2);
        if (rq && type === 'range') Object.assign(rq, { vmin: num(old.min), vmax: num(old.max) });
        if (rq && type === 'exclude') Object.assign(rq, { noProjected: !!old.projected, noRare: !!old.rare, noFalling: !!old.falling });
      }
      f = splice(f, old.id);
    }
  }
  return f;
}

/**
 * Un scénario d'avant la toile (une liste ordonnée, sans liaisons) devient un
 * graphe : les blocs de chaîne reliés dans l'ordre des étapes, chaque source
 * reliée au Compte, puis rangé. Un scénario qui a déjà ses liaisons ne bouge pas.
 */
export function ensureGraph(flow) {
  flow = migrateFlow(flow);
  // Un scénario enregistré avec un délai plus court que le minimum actuel : remonté, pour que sa fiche dise le vrai.
  const quick = (b) => b?.type === 'pace' && num(b.delay, MIN_DELAY) < MIN_DELAY;
  if (flow?.blocks?.some(quick)) flow = { ...flow, blocks: flow.blocks.map(b => (quick(b) ? { ...b, delay: MIN_DELAY } : b)) };
  if (Array.isArray(flow?.links)) return flow;
  const blocks = (flow?.blocks || []).filter(b => BLOCKS[b?.type]);
  const chain = blocks.filter(b => !isSource(b) && b.type !== 'dress').map((b, i) => [b, i])
    .sort((a, b) => stageOf(a[0]) - stageOf(b[0]) || a[1] - b[1]).map(x => x[0]);
  const links = [];
  const seenSingle = new Set();
  const kept = chain.filter(b => {
    if (!BLOCKS[b.type].single) return true;
    if (seenSingle.has(b.type)) return false;
    seenSingle.add(b.type);
    return true;
  });
  for (let i = 1; i < kept.length; i++) links.push({ from: kept[i - 1].id, to: kept[i].id });
  const head = kept.find(b => b.type === 'account') || kept[0];
  if (head) for (const s of blocks.filter(isSource)) links.push({ from: s.id, to: head.id });
  return tidy(hoistDress(hoistFallback({ ...flow, blocks, links })));
}

/** Le scénario de départ : une source, la chaîne obligatoire et les réglages courants, déjà reliés. */
export function starterFlow(name = 'Mon mass send') {
  return ensureGraph({ id: `f${Date.now().toString(36)}`, name, blocks: ['list', 'account', 'give', 'request', 'margin', 'pace'].map(t => newBlock(t)) });
}

/** Modèles prêts à l'emploi : le même assemblage, déjà réglé et relié. */
export const TEMPLATES = {
  owners: {
    name: 'Derniers owners actifs', hint: "Tu choisis l'item que tu veux : RoNote l'envoie à ses propriétaires vus en ligne le plus récemment.",
    blocks: [['rolimons'], ['account'], ['give'], ['request', { mode: 'owned', max: 1 }], ['margin', { min: 0, max: 20 }], ['pace']]
  },
  compose: {
    name: 'Trade composé', hint: 'Tu écris le trade : tes items, des Robux si tu veux, contre les items que tu demandes. RoNote l’envoie tel quel aux owners actifs de ces items.',
    blocks: [['rolimons'], ['account'], ['compose'], ['pace']]
  },
  pflip: {
    name: 'Projected flip', hint: 'Tes projecteds, chacun à son prix (perte acceptée, égal ou overpay, en value ou en RAP), contre des items qui se revendent.',
    blocks: [['discovery', { tiers: ['regular', 'active', 'experienced'], min: 50e3 }], ['account'], ['give', { mode: 'proj', items: [] }], ['strategy', { kind: 'flip', basis: 'value' }],
      ['request', { mode: 'best', max: 4, demand: 3, noProjected: true, noRare: true, noFalling: true }], ['pace']]
  },
  pflipDress: {
    name: 'Projected flip habillé', hint: 'Comme Projected flip, mais ton projected part noyé parmi quelques-uns de tes items qui se revendent, contre plusieurs items de son côté : le calcul est moins évident pour lui.',
    blocks: [['discovery', { tiers: ['regular', 'active', 'experienced'], min: 50e3 }], ['account'], ['give', { mode: 'proj', items: [], dress: true, fillMax: 2 }], ['strategy', { kind: 'flip', basis: 'value' }],
      ['request', { mode: 'best', max: 4, demand: 3, noProjected: true, noRare: true, noFalling: true }], ['pace']]
  },
  freeup: {
    name: 'Free upgrade', hint: 'Plusieurs de tes items RAP, tirés au hasard, contre un item à value : pour lui c’est un overpay au RAP, pour toi un gain en value.',
    blocks: [['discovery', { tiers: ['regular', 'active', 'experienced'], min: 50e3 }], ['account'], ['give', { mode: 'all', group: 'rap', max: 4, except: [] }],
      ['strategy', { kind: 'freeup', basis: 'value', minGive: 2 }], ['request', { mode: 'best', max: 1, noProjected: true, noRare: true }],
      ['margin', { min: 5, max: 40, theirMin: 5 }], ['pace']]
  },
  projected: {
    name: 'Projected mass', hint: 'Tes projecteds partent contre de vrais items : le joueur voit un gain au RAP.',
    blocks: [['discovery', { tiers: ['regular', 'active', 'experienced'], min: 50e3 }], ['account'], ['give', { mode: 'pool', max: 2 }], ['strategy', { kind: 'projected' }],
      ['request', { mode: 'best', max: 2, noProjected: true, noRare: true }], ['margin', { min: 5, max: 40, theirMin: 0 }], ['pace']]
  },
  flip: {
    name: 'Flip', hint: "Tu choisis l'item à écouler et combien tu acceptes de perdre dessus : RoNote demande en échange des items qui se revendent.",
    blocks: [['discovery', { min: 100e3 }], ['partners'], ['account'], ['give', { mode: 'fixed', items: [] }], ['strategy', { kind: 'flip', basis: 'value' }],
      ['request', { mode: 'best', max: 4, demand: 3 }], ['margin', { unit: 'abs', min: -10000, max: -2000 }], ['pace']]
  }
};

/**
 * 9 déc. : RoNote Elite. Un scénario qui donne ses projecteds à leur prix (Items donnés, mode proj) ou fait un
 * Free upgrade ne part qu'avec Elite. 21 déc. (MYd : « tout ce qui est en rapport avec le serveur, seulement pour
 * l'Elite ») : les sources servies par Neuronal aussi ; la liste des bots de Ne pas contacter est sautée sans Elite
 * (background/mass.js nextTarget). Et les stratégies qui rapportent (ELITE_STRATEGIES), donc tout plan B.
 * Gratuit : Liste, owners d'un item, Partenaires récents, stratégies Standard et Upgrade, Trade composé.
 */
export const ELITE_SOURCES = new Set(['discovery', 'deals']);
/** 21 déc. (MYd : « ça pousse les gens à acheter Elite ») : Standard et Upgrade restent libres, les stratégies qui rapportent sont Elite. */
export const ELITE_STRATEGIES = new Set(['projected', 'flip', 'downgrade', 'freeup']);
// usedBlocks : les remplaçants d'un « Sinon » comptent aussi (une Stratégie Flip en second ne passe pas sans Elite).
export const eliteUses = (flow) => usedBlocks(flow).some(b => ELITE_SOURCES.has(b.type) || (b.type === 'give' && b.mode === 'proj')
  || (b.type === 'strategy' && ELITE_STRATEGIES.has(b.kind)) || (b.type === 'fallback' && (b.kinds || []).some(k => ELITE_STRATEGIES.has(k))));
/** Un modèle qui ne part qu'avec Elite (le même calcul que pour un scénario). */
export const eliteTemplate = (key) => eliteUses(fromTemplate(key));

export function fromTemplate(key) {
  const tpl = TEMPLATES[key];
  if (!tpl) return starterFlow();
  return ensureGraph({ id: `f${Date.now().toString(36)}`, name: tpl.name, blocks: tpl.blocks.map(([type, over]) => ({ ...newBlock(type), ...structuredClone(over || {}) })) });
}

/**
 * Vérifie l'assemblage. Renvoie des problèmes rattachés à un bloc (`block`)
 * ou au scénario entier (`block: null`) : `level` « error » bloque le
 * lancement, « warn » prévient seulement.
 */
export function validateFlow(flow, sub = false) {
  const all = allBlocks(flow);
  const out = [];
  const err = (block, msg, vars) => out.push({ level: 'error', block, msg, vars });
  const warn = (block, msg, vars) => out.push({ level: 'warn', block, msg, vars });
  const count = {};
  for (const b of all) {
    const def = BLOCKS[b?.type];
    if (!def) { err(b?.id ?? null, 'Bloc inconnu'); continue; }
    if (def.single && count[b.type]) err(b.id, 'Un seul bloc « {name} » par scénario', { name: def.title });
    count[b.type] = (count[b.type] || 0) + 1;
  }
  const chain = chainOf(flow), alts = sub ? [] : altsOf(flow);
  const once = new Set();
  for (const b of chain) {
    if (b.type === 'fallback' && !sub) err(b.id, 'Le Plan B se branche sur une sortie « Sinon », en haut d’un bloc');
    if (ALT_SLOT[b.type] && once.has(b.type)) err(b.id, '« {name} » est deux fois sur la chaîne : branche le second sur une sortie « Sinon »', { name: BLOCKS[b.type].title });
    once.add(b.type);
  }
  for (let i = 1; i < chain.length; i++) {
    if (stageOf(chain[i]) < stageOf(chain[i - 1])) {
      // Un bloc inconnu (page plus récente que le service worker) est déjà signalé plus haut : pas de plantage ici.
      if (BLOCKS[chain[i].type] && BLOCKS[chain[i - 1].type]) err(chain[i].id, '« {name} » doit venir avant « {prev} »', { name: BLOCKS[chain[i].type].title, prev: BLOCKS[chain[i - 1].type].title });
    }
  }
  const active = activeBlocks(flow);
  const live = new Set([...active, ...alts.map(a => a.block)].map(b => b.id));
  for (const l of linksOf(flow)) {
    const g = l.plus && live.has(l.from) && all.find(b => b.id === l.from);
    if (!g) continue;
    live.add(l.to);
    if (!sub && g.mode !== 'proj') warn(l.to, 'L’Habillage ne sert qu’avec tes projecteds : passe Items donnés sur « Mes projecteds », ou retire ce bloc');
  }
  // Un emplacement (« Je donne ») se remplit avec l'un de ses blocs : Items donnés OU Items aléatoires.
  const slotOf = (type) => BLOCKS[type]?.slot || type;
  const filled = new Set();
  const composed = active.find(b => b.type === 'compose');
  for (const [type, def] of Object.entries(BLOCKS)) {
    if (!def.required || filled.has(slotOf(type))) continue;
    if (type === 'request' && composed) continue;      // le Trade composé dit déjà ce qu'il demande
    filled.add(slotOf(type));
    if (active.some(b => slotOf(b.type) === slotOf(type) && BLOCKS[b.type]?.required)) continue;
    const loose = all.find(b => slotOf(b?.type) === slotOf(type) && BLOCKS[b.type]?.required);
    if (loose) err(loose.id, '« {name} » n’est pas relié à la chaîne du Compte', { name: BLOCKS[loose.type].title });
    else err(null, 'Il manque le bloc « {name} »', { name: def.title });
  }
  const bySlot = {};
  for (const b of active) {
    const def = BLOCKS[b.type];
    if (!def) continue;
    if (def.soon) { err(b.id, '« {name} » arrive bientôt : il ne fait encore rien', { name: def.title }); continue; }
    if (!def.slot) continue;
    if (bySlot[def.slot]) err(b.id, '« {name} » et « {prev} » se remplacent : garde-en un seul', { name: def.title, prev: BLOCKS[bySlot[def.slot].type].title });
    else bySlot[def.slot] = b;
  }
  for (const b of all) {
    if (!BLOCKS[b?.type] || live.has(b.id) || BLOCKS[b.type].required || ownerId(b.id) !== b.id) continue;
    warn(b.id, isTarget(b) ? 'Source non reliée : relie sa sortie à la chaîne' : b.type === 'dress' ? 'Habillage pas branché : il se relie sous Items donnés'
      : b.type === 'fallback' ? 'Plan B pas branché : il se relie au « Sinon » d’un bloc' : 'Bloc non relié : il sera ignoré');
  }
  const targets = active.filter(isTarget);
  const ex = active.find(b => b.type === 'deny');
  if (ex && !(ex.users || []).length && !ex.bots) warn(ex.id, 'Personne à écarter : ajoute des joueurs ou garde les bots');
  if (!targets.length) err(null, 'Relie au moins une source de cibles à la chaîne');

  const get = (type) => active.find(b => b?.type === type);
  const give = get('give'), request = get('request'), strategy = get('strategy'), margin = get('margin');
  const kind = strategy?.kind || 'standard';
  if (give?.mode === 'smart') err(give.id, '« {name} » arrive bientôt : il ne fait encore rien', { name: 'Smart' });
  if (give?.mode === 'all' && kind === 'upgrade' && num(give.max, 1) < 2) err(give.id, 'Un upgrade donne au moins 2 items');
  if (kind === 'freeup') {
    const least = clampInt(strategy.minGive, 1, MAX_SIDE, 2);
    if (give && give.mode !== 'fixed' && give.mode !== 'proj' && num(give.max, 2) < least) err(give.id, 'Free upgrade : au moins {n} items donnés par trade', { n: least });
    if (give?.mode === 'proj') err(give.id, 'Free upgrade : donne tes items RAP (Tout mon inventaire ou Parmi ces items), pas tes projecteds');
  }
  if (give?.mode === 'proj') {
    if (kind === 'upgrade') err(give.id, 'Un upgrade donne au moins 2 items');
    for (const i of give.items || []) if ((i.aim === 'loss' || i.aim === 'gain') && !(num(i.amt) > 0)) err(give.id, 'Indique le montant pour « {name} »', { name: i.name || '?' });
  }
  if (give && give.mode !== 'all' && give.mode !== 'smart') {
    const n = (give.items || []).length;
    if (!n) err(give.id, give.mode === 'proj' ? 'Choisis au moins un de tes projecteds' : 'Choisis au moins un item à donner, ou prends « Tout mon inventaire »');
    if (give.mode === 'fixed' && n > MAX_SIDE) err(give.id, 'Un lot fixe compte {n} items au plus', { n: MAX_SIDE });
    if (kind === 'projected' && n && !(give.items || []).some(i => i.projected)) {
      warn(give.id, "Aucun de ces items n'est projected : la stratégie Projected mass n'aura rien à donner");
    }
    if (kind === 'upgrade' && ((give.mode === 'fixed' && n < 2) || (give.mode !== 'fixed' && num(give.max, 1) < 2))) {
      err(give.id, 'Un upgrade donne au moins 2 items');
    }
    if (kind === 'downgrade' && give.mode === 'fixed' && n !== 1) err(give.id, 'Un downgrade donne un seul item');
  }
  if (request) {
    if (request.mode === 'owned' && !targets.some(b => b.type === 'owners' || b.type === 'rolimons' || b.type === 'deals')) {
      err(request.id, "« L'item qu'il possède » a besoin d'une source par item (Rolimons, Roblox ou Trade ads)");
    }
    if (kind === 'downgrade' && num(request.max, 1) < 2) err(request.id, 'Un downgrade demande au moins 2 items');
  }
  for (const b of targets) {
    // Sans item, ces sources prennent ceux que le Trade composé demande (compileOnce).
    if ((b.type === 'owners' || b.type === 'rolimons') && !(b.items || []).length && !(composed?.wants || []).length) err(b.id, 'Choisis au moins un item');
    if (b.type === 'list' && !(b.users || []).length) err(b.id, 'Ajoute au moins un joueur');
    if (b.type === 'partners' && Array.isArray(b.kinds) && !b.kinds.some(k => PARTNER_KINDS[k])) err(b.id, 'Choisis au moins un genre de trade');
    if (b.type === 'discovery' && b.kind === 'classic' && (b.tiers || []).length && (b.tiers || []).every(x => x === 'ghost')) {
      err(b.id, 'Le palier ghost n’existe que dans la liste Neuronal');
    }
  }
  if (margin && num(margin.min) > num(margin.max)) err(margin.id, 'Le profit minimum dépasse le maximum');
  if (composed) {
    if (!(composed.items || []).length) err(composed.id, 'Ajoute au moins un de tes items : Roblox veut un item de chaque côté');
    if ((composed.items || []).length > MAX_SIDE) err(composed.id, 'Un lot fixe compte {n} items au plus', { n: MAX_SIDE });
    if (!(composed.wants || []).length) err(composed.id, 'Ajoute au moins un item à demander : Roblox veut un item de chaque côté');
    if ((composed.wants || []).length > MAX_SIDE) err(composed.id, 'Demande {n} items au plus', { n: MAX_SIDE });
    if (num(composed.robux) < 0 || num(composed.askRobux) < 0) err(composed.id, 'Des Robux en négatif ne veulent rien dire');
    // Sauf s'ils servent à un remplaçant : « Trade composé, sinon une offre calculée ».
    if (!alts.some(a => a.root === composed && a.block.type !== 'compose')) for (const x of [request, strategy, margin]) if (x) warn(x.id, 'Ignoré : le Trade composé envoie le trade tel quel');
  }
  const fb = alts.find(a => a.block.type === 'fallback')?.block;
  if (fb && !(fb.kinds || []).some(k => FALLBACKS[k] && k !== kind)) warn(fb.id, 'Aucun plan B à essayer : ce bloc ne fait rien');
  if (fb && (fb.kinds || []).includes('freeup') && num(fb.giveMin, 2) > num(fb.giveMax, 4)) err(fb.id, 'Le minimum dépasse le maximum');
  if (fb?.profit === 'own' && num(fb.min) > num(fb.max)) err(fb.id, 'Le profit minimum dépasse le maximum');
  if (margin && margin.unit !== 'abs' && num(margin.min) <= -90) err(margin.id, 'Une perte de 90 % ou plus ne se règle pas ici');
  if (request && num(request.vmax) > 0 && num(request.vmin) > num(request.vmax)) err(request.id, 'Le minimum dépasse le maximum');
  // Un remplaçant (« Sinon ») se vérifie à la place du bloc qu'il remplace : seuls ses propres problèmes sont gardés.
  for (const { root, block } of alts) {
    if (!altFits(root, block)) err(block.id, '« {name} » ne remplace pas « {prev} » : branche un bloc du même genre, ou un Plan B', { name: BLOCKS[block.type].title, prev: BLOCKS[root.type].title });
    else if (block.type !== 'fallback') out.push(...validateFlow(swapped(flow, root, block), true).filter(p => p.block === block.id));
  }
  // Un problème de l'Authentificateur s'affiche sur le Compte (`block`) ; `part` dit lequel.
  return out.map(p => (ownerId(p.block) !== p.block ? { ...p, block: ownerId(p.block), part: p.block } : p));
}

/**
 * La marque d'un scénario dans la liste (19 déc., MYd) : une icône de RoNote, ou l'image d'un de ses items (son adresse https).
 * Tout le reste est refusé : la valeur revient du stockage et finit dans un `src`.
 */
export const FLOW_ICONS = ['send', 'star', 'sparkle', 'flame', 'coin', 'dice', 'refresh', 'scale', 'layers', 'shield', 'radar', 'megaphone', 'trend-up', 'flag', 'box', 'skull'];
export const cleanMark = (m) => (FLOW_ICONS.includes(m) || (typeof m === 'string' && /^https:\/\/[^\s"'<>]{1,300}$/.test(m)) ? m : null);
/**
 * Deux réglages compilés sont-ils les mêmes ? chrome.storage rend les objets avec leurs clés rangées par ordre
 * alphabétique (constaté le 19 déc. dans le stockage de Brave) : comparer les textes JSON tels quels disait toujours
 * « modifié » pour un envoi relu du stockage. On compare donc clés triées, à tous les niveaux.
 */
const sorted = (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v);
export const cfgKey = (v) => JSON.stringify(v, sorted);
export const sameCfg = (a, b) => cfgKey(a) === cfgKey(b);
export const isRunnable = (flow) => !validateFlow(flow).some(p => p.level === 'error');

const itemsOf = (b) => (b.items || []).map(i => ({ id: Number(i.id), name: String(i.name || '') })).filter(i => i.id > 0);

/** Une source, telle que l'envoi la lit. */
export function compileSource(b) {
  switch (b.type) {
    case 'owners': return { source: 'owners', items: itemsOf(b) };
    case 'rolimons': return {
      source: 'rolimons', items: itemsOf(b), days: clampInt(b.days, 1, 365, 3), held: clampInt(b.held, 0, 3650, 0), max: clampInt(b.max, 1, SOURCE_CAP, 100)
    };
    case 'deals': return {
      source: 'deals', since: DEAL_SINCE.includes(num(b.since)) ? num(b.since) : 0,
      grades: (b.grades || []).filter(g => DEAL_GRADES.includes(g)), min: Math.max(0, num(b.min)), robux: !!b.robux,
      offers: itemsOf({ items: b.offers }).map(i => i.id), wants: itemsOf({ items: b.wants }).map(i => i.id),
      max: clampInt(b.max, 1, SOURCE_CAP, 100)
    };
    case 'list': return { source: 'list', users: (b.users || []).map(u => ({ id: Number(u.id), name: String(u.name || '') })).filter(u => u.id > 0) };
    case 'discovery': return {
      source: 'discovery', kind: DISCOVERY_KINDS[b.kind] ? b.kind : 'both',
      tiers: (b.tiers || []).filter(x => TIERS.includes(x)), min: Math.max(0, num(b.min)), noStorage: b.noStorage !== false,
      max: clampInt(b.max, 1, SOURCE_CAP, 100),
      // En continu (16 déc., MYd) : la liste vidée, la source attend les nouveaux profils au lieu de finir l'envoi.
      // D'office : « branché à Profile discovery, ça continue non stop ». Décoché, elle s'arrête comme avant.
      watch: b.watch !== false
    };
    default: {
      // Un bloc d'avant ces réglages (sans `kinds`) gardait tout le journal : il le garde.
      const kinds = Array.isArray(b.kinds) ? b.kinds.filter(k => PARTNER_KINDS[k]) : Object.keys(PARTNER_KINDS);
      return {
        source: 'partners', days: clampInt(b.days, 1, 365, 30), kinds, minTrades: clampInt(b.minTrades, 1, 50, 1),
        sort: PARTNER_SORTS[b.sort] ? b.sort : 'recent', max: clampInt(b.max, 1, SOURCE_CAP, SOURCE_CAP)
      };
    }
  }
}

/** Les réglages d'un scénario valide : ce que le moteur et l'envoi lisent (les seuls blocs reliés). */
/**
 * Les plans B d'un envoi (16 déc., MYd : « flip de projected, et s'il ne trouve pas de compo, Free upgrade avec mes
 * petits items RAP, ou downgrade de mes gros items RAP »). Pour un joueur où la stratégie principale ne trouve rien,
 * chaque plan B est essayé dans l'ordre, sur tout mon inventaire RAP (sans value), mes exclusions gardées.
 */
export const FALLBACKS = {
  freeup:    ['Free upgrade', 'Plusieurs de tes petits items RAP contre un item à value.'],
  downgrade: ['Downgrade RAP', 'Un de tes gros items RAP contre plusieurs items à value.']
};
/** Un plan B tel que le moteur le lit : réglé par le bloc Plan B (`fb`), sur mes items RAP hors exclusions et hors Items donnés. */
function fallbackCfg(cfg, kind, give, fb) {
  const except = [...new Set([...(give.except || []).map(i => String(i.uaid)), ...(give.items || []).map(i => String(i.uaid))])].filter(Boolean);
  const up = kind === 'freeup', least = up ? clampInt(fb.giveMin, 1, MAX_SIDE, 2) : 1;
  return { ...cfg, then: null, compose: null, strategy: kind, basis: 'value', minGive: least,
    give: { mode: 'random', items: [], group: 'rap', except, max: up ? clampInt(fb.giveMax, least, MAX_SIDE, 4) : 1 },
    request: { ...cfg.request, max: up ? 1 : clampInt(fb.getMax, 2, MAX_SIDE, 3) },
    margin: fb.profit === 'own' ? { ...cfg.margin, unit: 'pct', min: num(fb.min, 0), max: num(fb.max, 30) } : cfg.margin };
}

export function compileFlow(flow) {
  const cfg = compileOnce(flow), give = chainOf(flow).find(b => b.type === 'give') || {};
  // Chaque « Sinon » : la même chaîne avec le remplaçant à la place de son bloc. Un Plan B donne un essai par plan B coché.
  const then = altsOf(flow).filter(a => altFits(a.root, a.block)).flatMap(({ root, block }) => (block.type !== 'fallback' ? [{ ...compileOnce(swapped(flow, root, block)), then: null }]
    : [...new Set(block.kinds || [])].filter(k => FALLBACKS[k] && k !== cfg.strategy).map(k => fallbackCfg(cfg, k, give, block))));
  if (then.length) cfg.then = then;
  return cfg;
}
function compileOnce(flow) {
  const blocks = activeBlocks(flow);
  const get = (type) => blocks.find(b => b.type === type);
  const co = get('compose');
  // Owners d'un item sans item choisi : ceux des items que le Trade composé demande.
  const sourceOf = (b) => (co && (b.type === 'owners' || b.type === 'rolimons') && !(b.items || []).length ? compileSource({ ...b, items: co.wants || [] }) : compileSource(b));
  const give = get('give') || BLOCKS.give.defaults;
  const request = get('request') || BLOCKS.request.defaults;
  const margin = get('margin') || BLOCKS.margin.defaults;
  const pace = get('pace') || BLOCKS.pace.defaults;
  const strategy = get('strategy');
  const dress = dressOf(flow, get('give'));
  return {
    give: co ? { mode: 'fixed', items: (co.items || []).map(i => String(i.uaid)).filter(Boolean), max: MAX_SIDE } : give.mode === 'all' ? {
      mode: 'random', items: [], group: ITEM_GROUPS[give.group] ? give.group : 'all',
      except: (give.except || []).map(i => String(i.uaid)).filter(Boolean),
      max: clampInt(give.max, 1, MAX_SIDE, 2)
    } : give.mode === 'proj' ? {
      // Un projected par trade, chacun avec sa fourchette (planOffer les essaie un à un).
      mode: 'pool', items: (give.items || []).map(i => String(i.uaid)).filter(Boolean), max: 1,
      prices: Object.fromEntries((give.items || []).filter(i => i.uaid).map(i => [String(i.uaid), priceRange({ ...i, share: give.share })])),
      // Ajoutés à la main (pas projected pour Rolimon's) : ils partent quand même. La clé n'existe que s'il y en a.
      ...((give.items || []).some(i => i.manual) ? { manual: give.items.filter(i => i.manual).map(i => String(i.uaid)) } : {}),
      // Habillée : l'accompagnement est choisi par RoNote (fillersFor), hors des exclusions du bloc.
      // `fillMax: 'smart'` : RoNote choisit le nombre (1 à DRESS_MAX) et mêle items à value et items RAP.
      dress: dress ? {
        except: (dress.except || []).map(i => String(i.uaid)).filter(Boolean),
        // Seulement ces items à côté du projected (16 déc., MYd : « ça suggère des items que je n'ai pas cochés »).
        only: (dress.companions || []).map(i => String(i.uaid)).filter(Boolean),
        smart: dress.fillMax === 'smart',
        max: dress.fillMax === 'smart' ? DRESS_MAX : clampInt(dress.fillMax, 1, DRESS_MAX, 2),
        // Jamais le projected seul (19 déc., MYd). La clé n'existe que cochée : un envoi lancé avant ne passe pas pour « modifié ».
        ...(dress.must ? { must: true } : {}),
        // 20 déc. : poids, demande, genre, ordre. Chaque clé n'existe que réglée autrement qu'avant, pour la même raison.
        ...(DRESS_SHARES.includes(Number(dress.share)) && Number(dress.share) !== 50 ? { share: Number(dress.share) / 100 } : {}),
        ...([-1, 2, 4].includes(Number(dress.demand)) ? { demand: Number(dress.demand) } : {}),
        ...(DRESS_KINDS[dress.kinds] && dress.kinds !== (dress.fillMax === 'smart' ? 'both' : 'value') ? { kinds: dress.kinds } : {}),
        ...(['top', 'small', 'demand'].includes(dress.order) ? { order: dress.order } : {})
      } : null
    } : {
      mode: give.mode === 'fixed' ? 'fixed' : 'pool',
      items: (give.items || []).map(i => String(i.uaid)).filter(Boolean),
      max: clampInt(give.max, 1, MAX_SIDE, 2)
    },
    targets: blocks.filter(isTarget).map(sourceOf),
    compose: co ? {
      give: (co.items || []).map(i => String(i.uaid)).filter(Boolean),
      wants: (co.wants || []).map(i => num(i.id)).filter(id => id > 0),
      robux: Math.max(0, Math.floor(num(co.robux))), askRobux: Math.max(0, Math.floor(num(co.askRobux)))
    } : null,
    exclude: (() => {
      const ex = blocks.find(b => b.type === 'deny');
      return ex ? { ids: (ex.users || []).map(u => Number(u.id)).filter(id => id > 0), bots: ex.bots !== false } : null;
    })(),
    auth: !!get('auth'),
    strategy: STRATEGIES[strategy?.kind] ? strategy.kind : 'standard',
    // Free upgrade : combien d'items RAP au moins dans chaque offre.
    minGive: strategy?.kind === 'freeup' ? clampInt(strategy.minGive, 1, MAX_SIDE, 2) : 1,
    // Projected mass et Free upgrade : toi à la value, lui au RAP, c'est le principe ; un « RAP » resté d'avant n'y vaut pas.
    basis: BASE_LOCKED.has(strategy?.kind) ? 'value' : BASES[strategy?.basis] ? strategy.basis : 'value',
    request: { mode: request.mode === 'owned' ? 'owned' : 'best', max: clampInt(request.max, 1, MAX_SIDE, 2) },
    margin: {
      unit: margin.unit === 'abs' ? 'abs' : 'pct', min: num(margin.min, 5), max: num(margin.max, 30),
      theirMin: num(margin.theirMin, 0), cancel: margin.cancel !== false
    },
    filters: {
      minDemand: request.demand == null ? -1 : clampInt(request.demand, -1, 5, -1),
      minValue: Math.max(0, num(request.vmin)),
      maxValue: Math.max(0, num(request.vmax)),
      noProjected: !!request.noProjected, noRare: !!request.noRare, noFalling: !!request.noFalling
    },
    pace: {
      delay: clampInt(pace.delay, MIN_DELAY, 3600, MIN_DELAY),
      ...(clampInt(pace.hourMax, 1, HOUR_MAX, HOUR_LIMIT) !== HOUR_LIMIT ? { hourMax: clampInt(pace.hourMax, 1, HOUR_MAX, HOUR_LIMIT) } : {}),
      maxTrades: clampInt(pace.maxTrades, 1, MAX_TRADES, 25),
      // Profile discovery en continu : l'envoi ne finit pas au nombre de trades, il tourne jusqu'à ce qu'on l'arrête
      // (la limite de Roblox, 100 sur 24 h, le fait attendre : background/mass.js).
      endless: blocks.some(b => b.type === 'discovery' && b.watch !== false),
      skipDays: clampInt(pace.skipDays, 0, 90, 7),
      // Plafond sur 24 h plus bas que celui de Roblox, durée maximale : ces clés n'existent que réglées (sameCfg d'un envoi en cours).
      ...(clampInt(pace.dayMax, 1, DAY_LIMIT, DAY_LIMIT) < DAY_LIMIT ? { dayMax: clampInt(pace.dayMax, 1, DAY_LIMIT, DAY_LIMIT) } : {}),
      ...(clampInt(pace.maxHours, 0, 72, 0) > 0 ? { hours: clampInt(pace.maxHours, 0, 72, 0) } : {})
    }
  };
}

/**
 * Une liste de joueurs collée ou importée, quelle que soit sa forme : pseudos, IDs,
 * liens de profil, @pseudo, listes à puces ou numérotées, CSV, une ligne
 * « pseudo,ID » (le format exporté) ou du JSON ([12, "bob", {id, name}]).
 * Rend `{ ids: [{id, name}], names: [...], bad: [...] }`, sans doublon. Les IDs
 * restent à vérifier auprès de Roblox (pseudo actuel, compte banni).
 */
export function parseUserList(text) {
  const ids = new Map(), names = new Map(), bad = new Set();
  const addId = (id, name = '') => { id = Number(id); if (id > 0 && (!ids.has(id) || (name && !ids.get(id)))) ids.set(id, String(name)); };
  const token = (raw) => {
    const s = String(raw).trim().replace(/^["'`]+|["'`.:]+$/g, '');
    if (!/[\p{L}\p{N}]/u.test(s)) return; // une puce ou un « ! » isolé n'est pas un joueur raté
    const url = s.match(/roblox\.com\/(?:[a-z-]+\/)?users\/(\d{1,15})/i);
    if (url) return addId(url[1]);
    const q = s.replace(/^@/, '');
    if (/^\d{1,15}$/.test(q)) return addId(q);
    // Plus de 20 caractères : les pseudos donnés d'office par Roblox (roblox_user_182559943).
    if (/^[A-Za-z0-9_]{3,40}$/.test(q)) { if (!names.has(q.toLowerCase())) names.set(q.toLowerCase(), q); return; }
    bad.add(s.slice(0, 40));
  };
  const src = String(text || '').trim().slice(0, 200000);
  let json = null;
  if (/^[[{]/.test(src)) { try { json = JSON.parse(src); } catch { json = null; } }
  if (json) {
    const arr = Array.isArray(json) ? json : json.users || json.players || [];
    for (const x of Array.isArray(arr) ? arr : []) {
      if (x && typeof x === 'object') { if (Number(x.id) > 0) addId(x.id, x.name || ''); else if (x.name) token(x.name); }
      else token(x);
    }
  } else {
    const header = /^(name|names|username|usernames|user|users|id|ids|userid|user_id|pseudo|pseudos|player|players|joueur|joueurs)$/i;
    for (const raw of src.split(/\r?\n/)) {
      const line = raw.replace(/^\s*(?:\d{1,3}[.)]|[-*•–])\s+/, '').trim();
      const pair = line.match(/^@?([A-Za-z0-9_]{3,40})\s*[,;\t]\s*(\d{1,15})$/);
      if (pair && !/^\d+$/.test(pair[1])) { addId(pair[2], pair[1]); continue; }
      const toks = line.split(/[\s,;|]+/).filter(Boolean);
      if (toks.length && toks.every(x => header.test(x))) continue;
      toks.forEach(token);
    }
  }
  return { ids: [...ids].map(([id, name]) => ({ id, name })), names: [...names.values()], bad: [...bad] };
}

/** Le format d'export d'une liste : une ligne « pseudo,ID » par joueur, relisible par parseUserList. */
export const formatUserList = (users) => (users || []).map(u => `${u.name || ''},${Number(u.id)}`).join('\n');

/**
 * Partenaires récents, depuis le journal : `list` = [{ id, name, trades: [{ at, dir, done }] }]
 * (un élément par trade, `dir` 'in'/'out'). Un trade compte s'il tombe dans la période et
 * correspond à un des genres choisis ; il en faut `minTrades`. Rend [{ id, name, n, last }].
 */
export function pickPartners(list, src, now = Date.now()) {
  const since = now - src.days * 86400e3;
  const kinds = new Set(src.kinds);
  const hit = (t) => t.at >= since && ((kinds.has('done') && t.done) || kinds.has(t.dir));
  return (list || [])
    .map(p => { const ts = (p.trades || []).filter(hit); return { id: Number(p.id), name: String(p.name || ''), n: ts.length, last: Math.max(0, ...ts.map(t => t.at)) }; })
    .filter(p => p.id > 0 && p.n >= src.minTrades)
    .sort((a, b) => (src.sort === 'often' ? b.n - a.n || b.last - a.last : b.last - a.last))
    .slice(0, src.max);
}

/**
 * Le filtre d'une source Profile discovery, sur les fiches que Neuronal
 * renvoie (`/ext/v1/profiles`) : le même que l'onglet Profils du popup.
 */
export function pickProfiles(list, src) {
  return (list || [])
    .filter(x => Number(x?.id) > 0
      && (!src.tiers.length || src.tiers.includes(x.tier))
      && (!src.min || num(x.value) >= src.min)
      && !(src.noStorage && x.storage))
    .sort((a, b) => num(b.at) - num(a.at))
    .slice(0, src.max)
    .map(x => ({ id: Number(x.id), name: String(x.name || '') }));
}

/**
 * Une source Trade ads : les auteurs des annonces que Neuronal a notées (onglet Deals, `/ext/v1/deals`).
 * Vu du joueur RoNote : `get` est ce que l'auteur offre (`get_value`), donc ce qu'on peut lui demander :
 * ces items deviennent `wanted`, pour « L'item qu'il possède ». Les ventes contre des Robux (`robux`)
 * entrent si on les coche ; leur valeur est `value`. Du plus récent au plus ancien, un joueur une fois.
 * `offers` : seulement les annonces qui proposent un de ces items (et on ne lui demande qu'eux) ;
 * `wants` : seulement celles qui demandent un de ces items (`give`, ce que le joueur RoNote donnerait).
 */
export function pickDeals(data, src) {
  const offers = new Set(src.offers || []), wants = new Set(src.wants || []);
  const has = (list, set) => (list || []).some(i => set.has(num(i.id)));
  const ads = (list, val, robux) => (Array.isArray(list) ? list : []).map(x => ({ x, val: num(val(x)), robux }));
  const all = [
    ...ads(data?.deals, x => x.get_value, false).filter(o => !src.grades.length || src.grades.includes(o.x.grade)),
    ...(src.robux ? ads(data?.robux, x => x.value, true) : [])
  ].filter(o => (!offers.size || has(o.x.get, offers)) && (!wants.size || has(o.x.give, wants)));
  const seen = new Set();
  return all
    .filter(o => Number(o.x?.user?.id) > 0 && (!src.min || o.val >= src.min))
    .sort((a, b) => num(b.x.at) - num(a.x.at))
    .filter(o => !seen.has(Number(o.x.user.id)) && seen.add(Number(o.x.user.id)))
    .slice(0, src.max)
    .map(o => ({
      id: Number(o.x.user.id), name: String(o.x.user.name || ''),
      wanted: (o.x.get || []).filter(i => !offers.size || offers.has(num(i.id))).map(i => 'a' + num(i.id)).filter(k => k !== 'a0'),
      // Ce que son annonce demande : en Smart, ceux que j'ai entrent dans l'offre si elle tient (planOffer).
      asks: (o.x.give || []).map(i => 'a' + num(i.id)).filter(k => k !== 'a0')
    }));
}

/**
 * Les derniers owners actifs d'un item, d'après les copies du registre
 * Rolimon's (voir api.parseItemCopies) : ceux vus en ligne depuis `days`
 * jours, du plus récent au plus ancien, un joueur une fois. `held` (jours,
 * 0 = sans condition) : seulement ceux qui ont reçu leur copie depuis.
 */
export function pickRecentOwners(copies, src, now = Date.now()) {
  const since = now - src.days * 86400e3;
  const heldSince = src.held ? now - src.held * 86400e3 : 0;
  const seen = new Set();
  const out = [];
  for (const c of (copies || []).slice().sort((a, b) => num(b.online) - num(a.online))) {
    const id = Number(c?.id);
    if (!(id > 1) || num(c.online) < since || seen.has(id)) continue;
    if (heldSince && num(c.at) < heldSince) continue;
    seen.add(id);
    out.push({ id, name: String(c.name || '') });
    if (out.length >= src.max) break;
  }
  return out;
}


/* ------------------------------ le calcul ------------------------------ */

// Hors base RAP, un item sans value Rolimon's (son chiffre n'est qu'un RAP, gonflable) ne se compare pas.
// Un item sans value Rolimon's (sa « value » est alors son RAP) : refusé chez le joueur, où un RAP gonflé
// me ferait accepter trop peu ; accepté chez moi (`mine`), où il me fait demander plus, jamais moins.
const usable = (i, basis, mine = false) => i && !i.onHold && !i.unknown && num(i.value) > 0 && (basis === 'rap' || mine || !i.noValue);
const rapOf = (i) => num(i.rap) || num(i.value);
/** Le chiffre principal d'un item, selon la base. */
export const worthOf = (i, basis) => (basis === 'rap' ? rapOf(i) : num(i.value));

const itemKey = (i) => (num(i.bundleId) ? 'b' + num(i.bundleId) : 'a' + (num(i.legacyAssetId) || num(i.assetId)));
const keysOf = (i) => [num(i.assetId) && 'a' + num(i.assetId), num(i.legacyAssetId) && 'a' + num(i.legacyAssetId), num(i.bundleId) && 'b' + num(i.bundleId)].filter(Boolean);

/** Toutes les combinaisons de `list` aux tailles demandées. */
export function combos(list, sizes) {
  const out = [];
  const want = new Set(sizes.filter(n => n >= 1 && n <= list.length));
  const walk = (start, acc) => {
    if (want.has(acc.length)) out.push(acc.slice());
    if (acc.length >= Math.max(0, ...want)) return;
    for (let i = start; i < list.length; i++) { acc.push(list[i]); walk(i + 1, acc); acc.pop(); }
  };
  if (want.size) walk(0, []);
  return out;
}

const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
export const pct = (give, get) => (give > 0 ? ((get - give) / give) * 100 : Infinity);
/** L'écart d'un trade dans l'unité du bloc Profit : % de ce que je donne, ou montant (reçu − donné). */
export const gapOf = (cfg, give, get) => (cfg.margin?.unit === 'abs' ? get - give : pct(give, get));
/** Jamais plus de 90 % de perte sur un trade, quelle que soit l'unité choisie. */
const LOSS_CAP = -90;

/** Les tailles de lot de chaque côté, selon la stratégie. */
export function sideSizes(cfg) {
  let give = cfg.give.mode === 'fixed' ? [cfg.give.items.length] : range(1, cfg.give.max);
  let get = range(1, cfg.request.max);
  if (cfg.strategy === 'upgrade') { get = [1]; give = give.filter(n => n >= 2); }
  if (cfg.strategy === 'downgrade') { give = give.filter(n => n === 1); get = get.filter(n => n >= 2); }
  if (cfg.strategy === 'freeup') give = give.filter(n => n >= (cfg.minGive || 1));
  return { give, get };
}

/** Mes items candidats, du plus gros au plus petit. */
export function givePool(mine, cfg, rand = Math.random) {
  if (cfg.give.mode === 'random') {
    // Aléatoire : tout l'inventaire utilisable sauf les exceptions, mélangé à chaque joueur ; 12 tirés.
    const except = new Set(cfg.give.except || []);
    let pool = (mine || []).filter(i => usable(i, cfg.basis, true) && !except.has(String(i.uaid)) && inGroup(i, cfg.give.group));
    if (cfg.strategy === 'projected') pool = pool.filter(i => i.projected);
    if (cfg.strategy === 'freeup') pool = pool.filter(i => i.noValue);
    for (let n = pool.length - 1; n > 0; n--) { const k = Math.floor(rand() * (n + 1)); [pool[n], pool[k]] = [pool[k], pool[n]]; }
    return pool.slice(0, POOL_CAP).sort((a, b) => worthOf(b, cfg.basis) - worthOf(a, cfg.basis));
  }
  const chosen = new Set(cfg.give.items);
  let pool = (mine || []).filter(i => usable(i, cfg.basis, true) && chosen.has(String(i.uaid)));
  if (cfg.strategy === 'projected' && cfg.give.mode !== 'fixed') pool = pool.filter(i => i.projected);
  if (cfg.strategy === 'freeup' && cfg.give.mode !== 'fixed') pool = pool.filter(i => i.noValue);
  if (cfg.give.fill) pool = [...pool, ...fillersFor(mine, cfg, pool.find(i => String(i.uaid) === cfg.give.must), rand)];
  return pool.sort((a, b) => worthOf(b, cfg.basis) - worthOf(a, cfg.basis)).slice(0, cfg.give.mode === 'fixed' ? MAX_SIDE : POOL_CAP);
}

/** Les items du joueur qu'on peut demander, après les règles. `wanted` : clés d'items (« a123 ») pour le mode « l'item qu'il possède ». */
export function getPool(theirs, cfg, wanted = null, soft = null) {
  // Flip (16 déc.) : demande Haute exigée d'abord ; personne chez lui : demande Normale, ou pas encore notée par
  // Rolimon's (la plupart des petits limiteds), toujours pas en baisse. 38 joueurs sur 52 sautés sans ça.
  if (cfg.strategy === 'flip' && soft == null) {
    const hard = getPool(theirs, cfg, wanted, false);
    return hard.length ? hard : getPool(theirs, cfg, wanted, true);
  }
  const f = cfg.filters;
  const want = wanted ? new Set(wanted) : null;
  const pool = (theirs || []).filter(i => {
    if (!usable(i, cfg.basis)) return false;
    if (cfg.request.mode === 'owned' && !(want && keysOf(i).some(k => want.has(k)))) return false;
    const w = worthOf(i, cfg.basis);
    if (f.minValue && w < f.minValue) return false;
    if (f.maxValue && w > f.maxValue) return false;
    if (f.minDemand >= 0 && num(i.demand, -1) < f.minDemand) return false;
    if (f.noProjected && i.projected) return false;
    if (f.noRare && i.rare) return false;
    if (f.noFalling && num(i.trend, -1) === 0) return false;
    if (cfg.strategy === 'flip' && (i.projected || num(i.trend, -1) === 0 || num(i.demand, -1) < (soft ? 2 : 3) && !(soft && num(i.demand, -1) === -1))) return false;
    if (cfg.strategy === 'projected' && i.projected) return false;
    // Free upgrade : un vrai item à value, qui ne gonfle pas son RAP (projected) ; ses items RAP ne m'apportent rien.
    if (cfg.strategy === 'freeup' && (i.projected || i.noValue)) return false;
    return true;
  });
  return pool.sort((a, b) => worthOf(b, cfg.basis) - worthOf(a, cfg.basis)).slice(0, POOL_CAP);
}

const sum = (list, f) => list.reduce((s, i) => s + f(i), 0);
const pack = (items) => ({ items, value: sum(items, i => num(i.value)), rap: sum(items, rapOf) });

/**
 * L'offre faite à un joueur, ou `{ skip }` avec la raison :
 *   no-give       aucun de mes items n'est disponible (hold, parti, pas de valeur)
 *   no-candidates rien chez lui ne passe les règles
 *   no-match      rien ne tombe dans la fourchette de profit
 */
/**
 * Trade composé : mes items choisis, et chez lui une copie de chaque item demandé ; rien à calculer ni à
 * comparer, l'utilisateur a écrit le trade. `missing` : il n'a pas tout (ou c'est en hold).
 */
function planComposed(mine, theirs, c) {
  const give = c.give.map(u => (mine || []).find(i => String(i.uaid) === u));
  if (!give.length || give.some(i => !i || i.onHold)) return { skip: 'no-give' };
  const taken = new Set(), get = [];
  for (const id of c.wants) {
    const x = (theirs || []).find(i => !i.onHold && !taken.has(String(i.uaid)) && keysOf(i).some(k => k === 'a' + id || k === 'b' + id));
    if (!x) return { skip: 'missing' };
    taken.add(String(x.uaid)); get.push(x);
  }
  const g = pack(give), r = pack(get);
  return {
    composed: true, give, get, giveRobux: c.robux, getRobux: c.askRobux,
    giveValue: g.value, getValue: r.value, giveRap: g.rap, getRap: r.rap, gap: 0,
    margin: Math.round(pct(g.value, r.value) * 10) / 10, marginRap: Math.round(pct(g.rap, r.rap) * 10) / 10,
    theirRap: Math.round(pct(r.rap, g.rap) * 10) / 10
  };
}

export function planOffer(mine, theirs, cfg, wanted = null, rand = Math.random) {
  if (cfg.then?.length) {
    const main = planOffer(mine, theirs, { ...cfg, then: null }, wanted, rand);
    if (!main.skip) return main;
    for (const [k, alt] of cfg.then.entries()) {
      const p = planOffer(mine, theirs, alt, wanted, rand);
      if (!p.skip) return { ...p, alt: k + 1, altKind: alt.compose ? 'fixed' : alt.strategy };
    }
    return main;
  }
  if (cfg.compose) return planComposed(mine, theirs, cfg.compose);
  if (cfg.give.prices) return planPriced(mine, theirs, cfg, wanted, rand);
  // Habillage au hasard : aucune offre avec la main tirée pour ce joueur, on réessaie avec les plus gros de tout ce qui convient.
  if (rand && cfg.give.fill && !cfg.give.fill.order && !cfg.give.fill.drawn) {
    const hand = planOffer(mine, theirs, { ...cfg, give: { ...cfg.give, fill: { ...cfg.give.fill, drawn: true } } }, wanted, rand);
    return hand.skip ? planOffer(mine, theirs, cfg, wanted, null) : hand;
  }
  const gp = givePool(mine, cfg, rand);
  if (!gp.length || (cfg.give.mode === 'fixed' && gp.length < cfg.give.items.length)) return { skip: 'no-give' };
  const tp = getPool(theirs, cfg, wanted);
  if (!tp.length) return { skip: 'no-candidates' };

  const { give: gs, get: ts } = sideSizes(cfg);
  const primary = cfg.basis === 'rap' ? 'rap' : 'value';
  // `must` (offre habillée) : le projected est dans chaque offre, l'accompagnement autour.
  const must = cfg.give.must;
  // Habillage Smart : au moins un item à côté du projected dès qu'il y en a un à ajouter ; le nombre, c'est le score qui le choisit.
  // `strictFill` (habillage obligatoire) : rien à mettre à côté, le joueur est sauté au lieu de recevoir le projected seul.
  const minSize = cfg.give.minFill && (cfg.give.strictFill || gp.length > 1) ? 1 + cfg.give.minFill : 1;
  const gives = combos(gp, gs).filter(c => (!must || c.some(i => String(i.uaid) === must)) && c.length >= minSize)
    .map(pack).sort((a, b) => a[primary] - b[primary]);
  if (!gives.length) return { skip: cfg.give.strictFill && gp.some(i => String(i.uaid) === must) ? 'no-fill' : 'no-give' };
  // À offre égale, les exemplaires les moins envoyés d'abord (cfg.used, tenu par l'envoi) : avec plusieurs fois le même
  // item, chaque trade part avec un exemplaire différent, et un trade accepté n'invalide pas tous les autres.
  const usedOf = (p) => p.items.reduce((n, i) => n + num(cfg.used?.[i.uaid]), 0);
  const gets = combos(tp, ts).map(pack);
  if (!gets.length) return { skip: 'no-candidates' };

  const { min, max, theirMin } = cfg.margin;
  const aim = min + (max - min) * AIM;
  // Offre habillée : chaque item de plus, des deux côtés, compte comme un rapprochement de la cible.
  const many = (g, r) => (cfg.margin.spread ? SPREAD * Math.max(1e-9, max - min) * (g.items.length + r.items.length - 2) : 0);
  // Pourquoi rien ne passe (16 déc., MYd : « je comprends pas pourquoi ça n'envoie rien ») : chaque refus compté par
  // raison, et l'offre la plus proche de la fourchette ; le journal le dit au lieu d'un « aucune offre » muet.
  const fails = {};
  const no = (why) => { fails[why] = (fails[why] || 0) + 1; return null; };
  let near = null;
  const nearTo = (g, r) => {
    const m = gapOf(cfg, g[primary], r[primary]), d = m < min ? min - m : m > max ? m - max : 0;
    if (d && (!near || d < near.d)) near = { d, m };
  };
  const ok = (g, r) => {
    const m = gapOf(cfg, g[primary], r[primary]);
    if (!(m >= min - 1e-9 && m <= max + 1e-9)) return no('range');
    // Le plafond de perte vaut sur la base choisie ET en value, comme au contrôle d'avant envoi (guardPlan).
    if (pct(g[primary], r[primary]) <= LOSS_CAP || pct(g.value, r.value) <= LOSS_CAP) return no('loss');
    if (cfg.basis === 'both') {
      const mr = gapOf(cfg, g.rap, r.rap);
      if (!(mr >= min - 1e-9 && mr <= max + 1e-9)) return no('rap');
    }
    // Comparé au RAP, un trade « égal » peut perdre 10 000 en value : le plancher de value tient quand même.
    if (gapOf(cfg, g.value, r.value) < valueFloor(cfg) - 1e-9) return no('value');
    // Projected mass : le joueur, lui, lit le RAP ; il doit y gagner (ou au moins ne pas perdre plus que theirMin).
    if ((cfg.strategy === 'projected' || cfg.strategy === 'freeup') && !(pct(r.rap, g.rap) >= theirMin)) return no('their-rap');
    // Smart (Projected flip) : pareil, avec son propre minimum.
    if (cfg.margin.theirRap != null && !(pct(r.rap, g.rap) >= cfg.margin.theirRap)) return no('their-rap');
    if (cfg.margin.theirValue != null && !(pct(r.value, g.value) >= cfg.margin.theirValue)) return no('their-value');
    return m;
  };
  let best = null;
  for (const r of gets) {
    // marge ∈ [min, max]  ⇔  donné ∈ [reçu / (1 + max), reçu / (1 + min)]  (en montant : [reçu − max, reçu − min])
    const abs = cfg.margin.unit === 'abs';
    const lo = abs ? r[primary] - max : r[primary] / (1 + max / 100);
    const hi = abs ? r[primary] - min : (min <= -100 ? Infinity : r[primary] / (1 + min / 100));
    let a = 0, b = gives.length;
    while (a < b) { const m = (a + b) >> 1; if (gives[m][primary] < lo) a = m + 1; else b = m; }
    if (a > 0) nearTo(gives[a - 1], r);   // juste sous la fourchette
    let z = a; while (z < gives.length && gives[z][primary] <= hi + 1e-9) z++;
    if (z < gives.length) nearTo(gives[z], r);   // juste au-dessus
    for (let k = a, n = 0; k < gives.length && gives[k][primary] <= hi + 1e-9 && n < SCAN; k++, n++) {
      const g = gives[k];
      // Jamais le même item des deux côtés (19 déc., MYd : une 8-Bit Crown contre une 8-Bit Crown, même entourée, ça ne sert à rien).
      if (g.items.some(x => r.items.some(y => itemKey(x) === itemKey(y)))) continue;
      const m = ok(g, r);
      if (m == null) continue;
      // Smart : le plus de gain possible ; en value et en RAP, le plus petit des deux gains
      const got = cfg.basis === 'both' ? Math.min(m, gapOf(cfg, g.rap, r.rap)) : m;
      // Partage : un mélange de mon gain en value et de son gain au RAP (ce qu'il lit), au lieu de mon seul gain.
      const w = cfg.margin.share || 0;
      const score = (cfg.margin.greedy ? -((1 - w) * got + w * pct(r.rap, g.rap)) : Math.abs(m - aim)) - many(g, r);
      if (!best || score < best.score - 1e-9 || (Math.abs(score - best.score) < 1e-9
        && (r[primary] > best.r[primary] || (r[primary] === best.r[primary] && usedOf(g) < usedOf(best.g))))) {
        best = { g, r, m, score };
      }
    }
  }
  if (!best) {
    const why = Object.entries(fails).sort((x, y) => y[1] - x[1])[0]?.[0] || 'range';
    return { skip: 'no-match', why, ...(near ? { near: { m: Math.round(near.m * 10) / 10, min, max, unit: cfg.margin.unit || 'pct' } } : {}) };
  }
  let { g, r } = best;
  // Trade ads, en Smart (16 déc., MYd) : les items de son annonce que j'ai, ajoutés de mon côté tant que l'offre tient
  // toutes ses règles (le moins cher d'abord) ; il reçoit ce qu'il cherche, il accepte plus volontiers.
  // Seulement parmi l'accompagnement que tu as choisi : jamais un item que tu n'as pas coché.
  if (cfg.asks?.length && cfg.margin.greedy && cfg.give.fill?.only?.length) {
    const only = new Set(cfg.give.fill.only);
    mine = (mine || []).filter(i => only.has(String(i.uaid)));
    const asks = new Set(cfg.asks), except = new Set([...(cfg.give.except || []), ...(cfg.give.dress?.except || []), ...(cfg.give.fill?.except || [])]);
    const extra = (mine || []).filter(i => usable(i, cfg.basis, true) && !except.has(String(i.uaid)) && keysOf(i).some(k => asks.has(k))
      && !g.items.some(x => String(x.uaid) === String(i.uaid)) && !r.items.some(y => itemKey(y) === itemKey(i)))
      .sort((a, b) => num(a.value) - num(b.value));
    for (const i of extra) {
      if (g.items.length >= MAX_SIDE) break;
      const g2 = pack([...g.items, i]);
      if (ok(g2, r) != null) g = g2;
    }
  }
  const asked = cfg.asks?.length ? g.items.filter(i => keysOf(i).some(k => cfg.asks.includes(k))).length : 0;
  return {
    ...(asked ? { asked } : {}),
    give: g.items, get: r.items,
    giveValue: g.value, getValue: r.value, giveRap: g.rap, getRap: r.rap,
    margin: Math.round(pct(g[primary], r[primary]) * 10) / 10,
    gap: Math.round(best.m * 10) / 10,
    marginRap: Math.round(pct(g.rap, r.rap) * 10) / 10,
    theirRap: Math.round(pct(r.rap, g.rap) * 10) / 10
  };
}

/** La config réduite à un seul de mes items, à son prix (Projected flip) ; sans prix, la config telle quelle. */
export function pricedCfg(cfg, uaid) {
  const p = cfg.give.prices?.[String(uaid)];
  if (!p) return cfg;
  const d = cfg.give.dress;
  return { ...cfg, basis: p.basis,
    give: d ? { mode: 'pool', items: [String(uaid)], max: 1 + d.max, must: String(uaid), fill: { except: d.except, only: d.only, smart: !!d.smart, ...Object.fromEntries(['share', 'demand', 'kinds', 'order'].filter(k => d[k] !== undefined).map(k => [k, d[k]])) }, minFill: d.smart || d.must ? 1 : 0, ...(d.must ? { strictFill: true } : {}) }
      : { mode: 'fixed', items: [String(uaid)], max: 1 },
    // Smart : pas de bonus par item ajouté, le nombre est celui de la meilleure offre.
    margin: { ...cfg.margin, unit: p.unit, min: p.min, max: p.max, theirRap: p.theirRap ?? null, theirValue: p.theirValue ?? null,
      greedy: !!p.greedy, share: p.share || 0, spread: !!d && !d.smart } };
}
/** L'aperçu d'un Habillage : ce que RoNote peut mettre à côté du premier projected disponible de son bloc, avec ces réglages. */
export function dressPreview(flow, give, mine) {
  const alt = altsOf(flow).find(a => a.block.id === give?.id);
  const on = alt ? swapped(flow, alt.root, give) : flow;
  if (!give || !chainOf(on).some(b => b.id === give.id)) return null;
  const cfg = compileOnce(on);
  const proj = cfg.give.dress && (mine || []).find(i => !i.onHold && cfg.give.prices?.[String(i.uaid)]);
  if (!proj) return null;
  // Au hasard : tous ceux qui conviennent (une main en est tirée à chaque joueur). Sinon : ceux que RoNote garde.
  const c = pricedCfg(cfg, proj.uaid), all = dressable(mine, c, proj);
  return { proj, total: all.length, random: !c.give.fill.order, all, items: c.give.fill.order ? fillersFor(mine, c, proj) : all };
}
/** La config du trade `give` (une offre faite) : celle de son projected à prix, s'il en a un. */
/** La config qui a fait une offre : celle d'un plan B (plan.alt), sinon la principale. */
export const cfgOfPlan = (cfg, plan) => (plan?.alt && cfg.then?.[plan.alt - 1]) || cfg;
export const pricedOf = (cfg, give) => pricedCfg(cfg, (give || []).map(i => String(i.uaid)).find(id => cfg.give.prices?.[id]));

const SKIP_RANK = { 'no-give': 0, 'no-fill': 0.5, 'no-candidates': 1, 'no-match': 2 };
/** Projected flip : chaque projected essayé à son prix ; garde l'offre la plus près de sa cible. */
/**
 * Smart doit trouver un envoi (16 déc., MYd : « si tu fais smart, il y a toujours un moyen »). Rien dans la fourchette
 * réglée, pour aucun projected : on relâche par paliers, jamais sous l'égalité en value pour toi (−3 % au pire) :
 *  1. gain en value seulement (le joueur gagnant au RAP de 5 %) : « Value et RAP » demande un item aussi surcoté
 *     que le projected, presque introuvable ;
 *  2. le joueur au moins à égalité au RAP.
 * Jamais une offre où il perd au RAP : il la refuserait, et elle compterait dans les 100 par jour.
 */
const SMART_STEPS = [
  (m) => ({ ...m, ...priceRange({ aim: 'smart', on: 'value' }) }),
  (m) => ({ ...m, ...priceRange({ aim: 'smart', on: 'value' }), theirRap: 0 })
];
function planPriced(mine, theirs, cfg, wanted, rand) {
  const strict = planPricedOnce(mine, theirs, cfg, wanted, rand);
  if (!strict.skip || strict.skip !== 'no-match') return strict;
  const smart = Object.entries(cfg.give.prices || {}).filter(([, p]) => p.greedy);
  if (!smart.length) return strict;
  for (const [k, step] of SMART_STEPS.entries()) {
    const prices = Object.fromEntries(smart.map(([id, p]) => [id, step(p)]));
    const plan = planPricedOnce(mine, theirs, { ...cfg, give: { ...cfg.give, prices } }, wanted, rand);
    if (!plan.skip) return { ...plan, relaxed: k + 1 };
  }
  return strict;
}
/**
 * Projected flip : mes items cochés que Rolimon's ne compte plus comme projected (21 déc., MYd : « ça les enlève
 * automatiquement »). Ils ne partent plus ; ceux ajoutés à la main (`give.manual`) ne le sont jamais.
 */
export const unprojected = (mine, give) => (give?.prices
  ? (mine || []).filter(i => give.prices[String(i.uaid)] && !i.projected && !i.unknown && !(give.manual || []).includes(String(i.uaid))) : []);
function planPricedOnce(mine, theirs, cfg, wanted, rand) {
  let best = null, skip = 'no-give', miss = {};
  const dist = (n) => (n.m < n.min ? n.min - n.m : n.m - n.max);
  const out = new Set(unprojected(mine, cfg.give).map(i => String(i.uaid)));
  for (const id of cfg.give.items) {
    if (out.has(id)) continue;
    const c = pricedCfg(cfg, id);
    if (c === cfg) continue;
    const plan = planOffer(mine, theirs, c, wanted, rand);
    if (plan.skip) {
      if (SKIP_RANK[plan.skip] > SKIP_RANK[skip]) { skip = plan.skip; miss = plan; }
      else if (plan.skip === 'no-match' && plan.near && (!miss.near || Math.abs(plan.near.m) < Infinity && dist(plan.near) < dist(miss.near))) miss = plan;
      continue;
    }
    const w = Math.max(1e-9, c.margin.max - c.margin.min);
    const got = c.basis === 'both' ? Math.min(plan.gap, plan.marginRap) : plan.gap;
    const score = Math.abs(got - (c.margin.greedy ? c.margin.max : c.margin.min + w * AIM)) / w
      - (c.margin.spread ? SPREAD * (plan.give.length + plan.get.length - 2) : 0);
    // Le moins envoyé d'abord (cfg.used, tenu par l'envoi), puis celui dont le prix tombe le mieux : sinon le même
    // projected partait à presque tout le monde et les autres jamais.
    const n = num(cfg.used?.[id]);
    if (!best || n < best.n || (n === best.n && score < best.score)) best = { plan, score, n };
  }
  return best ? best.plan : { skip, ...(skip === 'no-match' ? { why: miss.why, near: miss.near } : {}) };
}

/**
 * Le plancher de value d'un trade : jamais sous le profit minimum, et jamais en perte
 * au-delà de ce que le bloc Profit autorise, même quand on compare au RAP.
 */
export const valueFloor = (cfg) => (cfg.basis === 'rap' ? Math.min(cfg.margin.min, 0) : cfg.margin.min);

/**
 * Le contrôle juste avant l'envoi, sur des inventaires relus à l'instant : chaque item
 * est encore là, hors hold, coté, et le trade ne perd pas de value. null : rien à redire.
 */
export function guardPlan(plan, mine, theirs, cfg) {
  cfg = pricedOf(cfgOfPlan(cfg, plan), plan?.give);
  // Offre Smart relâchée (planPriced) : contrôlée sur le palier qui l'a trouvée, pas sur la fourchette d'origine.
  if (plan?.relaxed && SMART_STEPS[plan.relaxed - 1]) { const m = SMART_STEPS[plan.relaxed - 1](cfg.margin); cfg = { ...cfg, basis: m.basis, margin: m }; }
  if (!plan?.give?.length || !plan?.get?.length || plan.give.length > MAX_SIDE || plan.get.length > MAX_SIDE) return 'bad-size';
  const find = (list, i) => (list || []).find(x => String(x.uaid) === String(i.uaid));
  const now = (list, side) => side.map(i => find(list, i));
  const mineNow = now(mine, plan.give), theirsNow = now(theirs, plan.get);
  if (mineNow.some(i => !i)) return 'my-gone';
  if (mineNow.some(i => i.onHold)) return 'my-hold';
  if (theirsNow.some(i => !i || i.onHold)) return 'their-gone';
  if (plan.composed) return null;
  if (!mineNow.every(i => usable(i, cfg.basis, true)) || !theirsNow.every(i => usable(i, cfg.basis))) return 'no-value';
  const g = sum(mineNow, i => num(i.value)), t = sum(theirsNow, i => num(i.value));
  return gapOf(cfg, g, t) < valueFloor(cfg) - 1e-9 || pct(g, t) <= LOSS_CAP ? 'value-loss' : null;
}

export const SKIP_LABEL = {
  'no-give': 'aucun de tes items disponible',
  'no-fill': 'aucun item à mettre à côté du projected',
  'no-candidates': 'rien chez lui ne passe tes règles',
  'no-match': 'aucune offre dans ta fourchette de profit',
  missing: "il n'a pas tout ce que tu demandes",
  private: 'inventaire privé',
  self: "c'est toi",
  recent: 'déjà contacté récemment',
  'cannot-trade': "n'accepte pas les trades",
  pending: 'un trade de toi attend déjà sa réponse',
  error: 'erreur de lecture',
  'my-gone': "un de tes items n'est plus dans ton inventaire",
  'my-hold': 'un de tes items est en hold',
  'their-gone': "un de ses items n'est plus disponible (parti ou en hold)",
  'no-value': "un de ses items n'a pas de value Rolimon's",
  'value-loss': 'le trade perdrait de la value',
  'bad-size': 'offre mal formée',
  verify: "ton inventaire n'a pas pu être relu : rien n'est parti",
  refused: 'passé par toi (mode confirmation)',
  'cannot-check': "Roblox n'a pas confirmé qu'il peut trader avec toi : rien n'est parti",
  terminated: 'compte banni'
};

/* -------------------------------- stats (16 déc.) -------------------------------- */

/** Le jour local d'un instant, « 2026-12-16 » : la clé des envois comptés par jour (massDays). */
export const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * Ce qui peut encore partir aujourd'hui (jusqu'à minuit). Roblox bloque à `limit` trades par fenêtre de 24 h, puis tout
 * revient d'un coup (common/send-window.js). `sent` : les heures de mes derniers envois (tous les trades, mass send ou
 * non). `jobs` : les envois du mass send ; seuls ceux en cours avancent, à leur rythme (un trade par délai).
 *   left     places libres maintenant
 *   fresh    vrai si une fenêtre neuve s'ouvre avant minuit
 *   room     au plus, d'ici minuit (limite Roblox)
 *   queued   ce qu'il reste à envoyer dans les envois en cours ou en pause (nombre de trades choisi − envoyés)
 *   planned  ce que les envois en cours enverront d'ici minuit à leur rythme, sans dépasser `room`
 *   reset    l'heure où toutes les places reviennent (0 si aucune fenêtre n'est ouverte)
 */
/**
 * Le rythme réel d'un envoi : le temps moyen entre deux de ses trades partis (0 tant qu'il y en a moins de 3).
 * Le délai du bloc Limites n'est qu'un minimum : un trade ne part que pour un joueur qui passe les règles.
 */
export function paceSeen(job) {
  const at = job?.sentAt || [];
  return at.length >= 3 ? (at[at.length - 1] - at[0]) / (at.length - 1) : 0;
}
export function sendRoom(sent, jobs, now = Date.now(), limit = 100) {
  const DAY = 864e5;
  const mid = new Date(now); mid.setHours(24, 0, 0, 0);
  const end = mid.getTime();
  const times = openWindow(sent, now);
  const left = Math.max(0, limit - times.length);
  const reset = times.length ? times[0] + DAY : 0;
  const fresh = !!reset && reset <= end;               // une fenêtre neuve s'ouvre avant minuit
  const room = left + (fresh ? limit : 0);
  const live = (jobs || []).filter(j => j && !j.test && !j.preview && (j.status === 'running' || j.status === 'paused'));
  const rest = (j) => (j.cfg?.pace?.endless ? Infinity : Math.max(0, num(j.cfg?.pace?.maxTrades) - num(j.stats?.sent)));
  const queued = live.reduce((n, j) => n + rest(j), 0);
  const pace = live.filter(j => j.status === 'running').reduce((n, j) => {
    const from = Math.max(now, num(j.pauseUntil), num(j.nextAt));
    const step = Math.max(Math.max(MIN_DELAY, num(j.cfg?.pace?.delay)) * 1000, paceSeen(j));   // au rythme constaté, pas au délai
    return n + (from >= end ? 0 : Math.min(rest(j), 1 + Math.floor((end - from) / step)));
  }, 0);
  const perHour = Math.max(0, ...live.filter(j => j.status === 'running').map(j => j.cfg?.pace?.hourMax || HOUR_LIMIT));
  return { sent: times.length, limit, left, fresh, room, queued, planned: Math.min(room, pace, Math.ceil((end - now) / 3600e3 * perHour)), reset,
    endless: live.some(j => j.cfg?.pace?.endless) };
}
