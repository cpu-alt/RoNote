/**
 * ==========================================================================
 *  MASS SEND : UN ENVOI EN SÉRIE MONTÉ AVEC DES BLOCS (4 déc.)
 * --------------------------------------------------------------------------
 *  « Comme n8n, en beaucoup moins complexe » : un scénario est une CHAÎNE de
 *  blocs, du haut vers le bas, que le joueur assemble lui-même. Chaque bloc a
 *  une étape (Compte → Je donne → Cibles → Méthode → Je demande → Règles →
 *  Envoi) : la chaîne se lit comme une phrase, et un bloc mal placé est
 *  signalé avec la raison (« Je demande doit venir après Cibles »).
 *
 *  Ce fichier est PUR (pas de réseau, pas de stockage) : la liste des blocs,
 *  la vérification d'un scénario, sa compilation en réglages, et le calcul de
 *  l'offre faite à UN joueur à partir des deux inventaires déjà évalués.
 *  L'envoi, le rythme et le journal vivent dans background/mass.js.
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

export const MAX_SIDE = 4;          // Roblox : 4 items par côté
export const POOL_CAP = 12;         // candidats gardés par côté
export const MIN_DELAY = 30;        // secondes entre deux envois (plancher des alarmes de Chrome)
export const MAX_TRADES = 200;      // par lancement
const AIM = 0.25;                   // où viser dans la fourchette de profit
const SCAN = 60;                    // combinaisons regardées par fenêtre

/** Les étapes, dans l'ordre de lecture de la chaîne. */
export const STAGES = ['Compte', 'Je donne', 'Cibles', 'Méthode', 'Je demande', 'Règles', 'Envoi'];

/**
 * Le catalogue des blocs. `single` : un seul par scénario ; `required` : le
 * scénario ne tourne pas sans lui. `defaults` : ce que contient un bloc neuf.
 */
export const BLOCKS = {
  account:  { stage: 0, icon: 'user',    title: 'Compte',             required: true,  single: true,
    hint: 'Le compte Roblox connecté : ses items échangeables servent de réserve.', defaults: {} },
  give:     { stage: 1, icon: 'box',     title: 'Items donnés',       required: true,  single: true,
    hint: 'Ce que tu offres : un lot fixe, ou une réserve où RoNote choisit au mieux.', defaults: { mode: 'pool', items: [], max: 2 } },
  owners:   { stage: 2, icon: 'radar',   title: "Propriétaires d'un item", required: false, single: false, target: true,
    hint: "Chaque joueur qui possède cet item (inventaire public) : la cible classique d'un mass send.", defaults: { items: [] } },
  list:     { stage: 2, icon: 'list',    title: 'Liste de joueurs',   required: false, single: false, target: true,
    hint: 'Des pseudos ou des identifiants Roblox, collés à la main.', defaults: { users: [] } },
  partners: { stage: 2, icon: 'swap',    title: 'Partenaires récents', required: false, single: false, target: true,
    hint: "Les joueurs avec qui tu as tradé ces derniers jours (ton journal, aucune requête).", defaults: { days: 30 } },
  strategy: { stage: 3, icon: 'sparkle', title: 'Stratégie',          required: false, single: true,
    hint: 'Comment monter chaque offre.', defaults: { kind: 'standard' } },
  basis:    { stage: 3, icon: 'scale',   title: 'Base de calcul',     required: false, single: true,
    hint: 'Le chiffre qui compare les deux côtés : value, RAP, ou les deux à la fois.', defaults: { kind: 'value' } },
  request:  { stage: 4, icon: 'inbox',   title: 'Items demandés',     required: true,  single: true,
    hint: "Ce que tu demandes à chaque joueur.", defaults: { mode: 'best', max: 2 } },
  margin:   { stage: 5, icon: 'percent', title: 'Profit',             required: false, single: true,
    hint: 'La fourchette de profit acceptée. Un minimum négatif = une perte maximale.', defaults: { min: 5, max: 30, theirMin: 0 } },
  demand:   { stage: 5, icon: 'flame',   title: 'Demande minimale',   required: false, single: true,
    hint: "N'accepte que les items demandés au moins à ce niveau (Rolimon's).", defaults: { min: 2 } },
  range:    { stage: 5, icon: 'filter',  title: 'Valeur par item',    required: false, single: true,
    hint: 'Ignore les items demandés hors de cette fourchette.', defaults: { min: 0, max: 0 } },
  exclude:  { stage: 5, icon: 'ban',     title: 'Exclusions',         required: false, single: true,
    hint: 'Ce que tu ne veux jamais recevoir.', defaults: { projected: true, rare: false, falling: false } },
  pace:     { stage: 6, icon: 'clock',   title: 'Rythme',             required: false, single: true,
    hint: 'Le temps entre deux envois, le nombre de trades, et qui ne pas relancer.', defaults: { delay: 60, maxTrades: 25, skipDays: 7 } }
};

export const STRATEGIES = {
  standard:  ['Standard', 'La marge se calcule sur la base choisie, rien de plus.'],
  projected: ['Projected mass', 'Tu donnes tes projecteds : le joueur gagne au RAP, toi à la value.'],
  flip:      ['Flip', 'Seulement des items qui se revendent : bonne demande, tendance pas en baisse, pas projected.'],
  upgrade:   ['Upgrade', 'Plusieurs de tes items contre un seul plus gros.'],
  downgrade: ['Downgrade', 'Un de tes items contre plusieurs plus petits.']
};
export const BASES = { value: 'Value', rap: 'RAP', both: 'Value et RAP' };
export const DEMANDS = ['Terrible', 'Faible', 'Normale', 'Bonne', 'Élevée', 'Très élevée'];

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clampInt = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(num(v, d))));

/** Un bloc neuf, avec un identifiant propre au scénario. */
export function newBlock(type, id = null) {
  const def = BLOCKS[type];
  if (!def) throw new Error(`bloc inconnu : ${type}`);
  return { id: id || `b${Math.random().toString(36).slice(2, 9)}`, type, ...structuredClone(def.defaults) };
}

/** Le scénario de départ : les blocs obligatoires, déjà dans le bon ordre. */
export function starterFlow(name = 'Mon mass send') {
  return { id: `f${Date.now().toString(36)}`, name, blocks: ['account', 'give', 'owners', 'request', 'margin', 'pace'].map(t => newBlock(t)) };
}

/** Modèles prêts à l'emploi : le même assemblage, déjà réglé. */
export const TEMPLATES = {
  owners: {
    name: 'Propriétaires d’un item', hint: "Tu choisis l'item que tu veux, RoNote l'envoie à chacun de ses propriétaires.",
    blocks: [['account'], ['give'], ['owners'], ['basis', { kind: 'value' }], ['request', { mode: 'owned', max: 1 }], ['margin', { min: 0, max: 20 }], ['pace']]
  },
  projected: {
    name: 'Projected mass', hint: 'Tes projecteds partent contre de vrais items : le joueur voit un gain au RAP.',
    blocks: [['account'], ['give', { mode: 'pool', max: 2 }], ['partners'], ['strategy', { kind: 'projected' }], ['request', { mode: 'best', max: 2 }],
      ['margin', { min: 5, max: 40, theirMin: 0 }], ['exclude', { projected: true, rare: true, falling: false }], ['pace']]
  },
  flip: {
    name: 'Flip', hint: 'Des items qui se revendent bien, pris avec un petit profit.',
    blocks: [['account'], ['give', { mode: 'pool', max: 2 }], ['owners'], ['strategy', { kind: 'flip' }], ['basis', { kind: 'both' }],
      ['request', { mode: 'best', max: 2 }], ['margin', { min: 3, max: 15 }], ['demand', { min: 3 }], ['pace']]
  }
};

export function fromTemplate(key) {
  const tpl = TEMPLATES[key];
  if (!tpl) return starterFlow();
  return { id: `f${Date.now().toString(36)}`, name: tpl.name, blocks: tpl.blocks.map(([type, over]) => ({ ...newBlock(type), ...(over || {}) })) };
}

/**
 * Vérifie l'assemblage. Renvoie des problèmes rattachés à un bloc (`block`)
 * ou au scénario entier (`block: null`) : `level` « error » bloque le
 * lancement, « warn » prévient seulement.
 */
export function validateFlow(flow) {
  const blocks = Array.isArray(flow?.blocks) ? flow.blocks : [];
  const out = [];
  const err = (block, msg, vars) => out.push({ level: 'error', block, msg, vars });
  const warn = (block, msg, vars) => out.push({ level: 'warn', block, msg, vars });
  const seen = {};
  let stageMax = -1, stageOwner = null;
  for (const b of blocks) {
    const def = BLOCKS[b?.type];
    if (!def) { err(b?.id ?? null, 'Bloc inconnu'); continue; }
    if (def.single && seen[b.type]) err(b.id, 'Un seul bloc « {name} » par scénario', { name: def.title });
    seen[b.type] = (seen[b.type] || 0) + 1;
    if (def.stage < stageMax) err(b.id, '« {name} » doit venir avant « {prev} »', { name: def.title, prev: BLOCKS[stageOwner].title });
    if (def.stage >= stageMax) { stageMax = def.stage; stageOwner = b.type; }
  }
  for (const [type, def] of Object.entries(BLOCKS)) {
    if (def.required && !seen[type]) err(null, 'Il manque le bloc « {name} »', { name: def.title });
  }
  const targets = blocks.filter(b => BLOCKS[b?.type]?.target);
  if (!targets.length) err(null, 'Ajoute au moins une source de cibles (propriétaires, liste ou partenaires)');

  const get = (type) => blocks.find(b => b?.type === type);
  const give = get('give'), request = get('request'), strategy = get('strategy'), margin = get('margin');
  const kind = strategy?.kind || 'standard';
  if (give) {
    const n = (give.items || []).length;
    if (!n) err(give.id, 'Choisis au moins un item à donner');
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
    if (request.mode === 'owned' && !blocks.some(b => b?.type === 'owners')) {
      err(request.id, "« L'item qu'il possède » a besoin d'un bloc « Propriétaires d'un item » avant lui");
    }
    if (kind === 'downgrade' && num(request.max, 1) < 2) err(request.id, 'Un downgrade demande au moins 2 items');
  }
  for (const b of targets) {
    if (b.type === 'owners' && !(b.items || []).length) err(b.id, 'Choisis au moins un item');
    if (b.type === 'list' && !(b.users || []).length) err(b.id, 'Ajoute au moins un joueur');
  }
  if (margin && num(margin.min) > num(margin.max)) err(margin.id, 'Le profit minimum dépasse le maximum');
  if (margin && num(margin.min) <= -90) err(margin.id, 'Une perte de 90 % ou plus ne se règle pas ici');
  const range = get('range');
  if (range && num(range.max) > 0 && num(range.min) > num(range.max)) err(range.id, 'Le minimum dépasse le maximum');
  return out;
}

export const isRunnable = (flow) => !validateFlow(flow).some(p => p.level === 'error');

/** Remet les blocs dans l'ordre des étapes, sans changer l'ordre à l'intérieur d'une étape. */
export function autoArrange(flow) {
  const blocks = (flow.blocks || []).map((b, i) => [b, i]);
  blocks.sort((a, b) => (BLOCKS[a[0].type]?.stage ?? 99) - (BLOCKS[b[0].type]?.stage ?? 99) || a[1] - b[1]);
  return { ...flow, blocks: blocks.map(x => x[0]) };
}

/** Les réglages d'un scénario valide : ce que le moteur et l'envoi lisent. */
export function compileFlow(flow) {
  const blocks = flow.blocks || [];
  const get = (type) => blocks.find(b => b.type === type);
  const give = get('give') || BLOCKS.give.defaults;
  const request = get('request') || BLOCKS.request.defaults;
  const margin = get('margin') || BLOCKS.margin.defaults;
  const pace = get('pace') || BLOCKS.pace.defaults;
  const demand = get('demand');
  const range = get('range');
  const exclude = get('exclude');
  return {
    give: {
      mode: give.mode === 'fixed' ? 'fixed' : 'pool',
      items: (give.items || []).map(i => String(i.uaid)).filter(Boolean),
      max: clampInt(give.max, 1, MAX_SIDE, 2)
    },
    targets: blocks.filter(b => BLOCKS[b.type]?.target).map(b => (
      b.type === 'owners' ? { source: 'owners', items: (b.items || []).map(i => ({ id: Number(i.id), name: String(i.name || '') })).filter(i => i.id > 0) }
        : b.type === 'list' ? { source: 'list', users: (b.users || []).map(u => ({ id: Number(u.id), name: String(u.name || '') })).filter(u => u.id > 0) }
          : { source: 'partners', days: clampInt(b.days, 1, 365, 30) })),
    strategy: STRATEGIES[get('strategy')?.kind] ? get('strategy').kind : 'standard',
    basis: BASES[get('basis')?.kind] ? get('basis').kind : 'value',
    request: { mode: request.mode === 'owned' ? 'owned' : 'best', max: clampInt(request.max, 1, MAX_SIDE, 2) },
    margin: { min: num(margin.min, 5), max: num(margin.max, 30), theirMin: num(margin.theirMin, 0) },
    filters: {
      minDemand: demand ? clampInt(demand.min, 0, 5, 2) : -1,
      minValue: range ? Math.max(0, num(range.min)) : 0,
      maxValue: range ? Math.max(0, num(range.max)) : 0,
      noProjected: !!exclude?.projected, noRare: !!exclude?.rare, noFalling: !!exclude?.falling
    },
    pace: {
      delay: clampInt(pace.delay, MIN_DELAY, 3600, 60),
      maxTrades: clampInt(pace.maxTrades, 1, MAX_TRADES, 25),
      skipDays: clampInt(pace.skipDays, 0, 90, 7)
    }
  };
}

/* ------------------------------ le calcul ------------------------------ */

const usable = (i) => i && !i.onHold && !i.unknown && num(i.value) > 0;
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

/** Les tailles de lot de chaque côté, selon la stratégie. */
export function sideSizes(cfg) {
  let give = cfg.give.mode === 'fixed' ? [cfg.give.items.length] : range(1, cfg.give.max);
  let get = range(1, cfg.request.max);
  if (cfg.strategy === 'upgrade') { get = [1]; give = give.filter(n => n >= 2); }
  if (cfg.strategy === 'downgrade') { give = give.filter(n => n === 1); get = get.filter(n => n >= 2); }
  return { give, get };
}

/** Mes items candidats, du plus gros au plus petit. */
export function givePool(mine, cfg) {
  const chosen = new Set(cfg.give.items);
  let pool = (mine || []).filter(i => usable(i) && chosen.has(String(i.uaid)));
  if (cfg.strategy === 'projected' && cfg.give.mode !== 'fixed') pool = pool.filter(i => i.projected);
  return pool.sort((a, b) => worthOf(b, cfg.basis) - worthOf(a, cfg.basis)).slice(0, cfg.give.mode === 'fixed' ? MAX_SIDE : POOL_CAP);
}

/** Les items du joueur qu'on peut demander, après les règles. `wanted` : clés d'items (« a123 ») pour le mode « l'item qu'il possède ». */
export function getPool(theirs, cfg, wanted = null) {
  const f = cfg.filters;
  const want = wanted ? new Set(wanted) : null;
  const pool = (theirs || []).filter(i => {
    if (!usable(i)) return false;
    if (cfg.request.mode === 'owned' && !(want && keysOf(i).some(k => want.has(k)))) return false;
    const w = worthOf(i, cfg.basis);
    if (f.minValue && w < f.minValue) return false;
    if (f.maxValue && w > f.maxValue) return false;
    if (f.minDemand >= 0 && num(i.demand, -1) < f.minDemand) return false;
    if (f.noProjected && i.projected) return false;
    if (f.noRare && i.rare) return false;
    if (f.noFalling && num(i.trend, -1) === 0) return false;
    if (cfg.strategy === 'flip' && (num(i.demand, -1) < 3 || num(i.trend, -1) === 0 || i.projected)) return false;
    if (cfg.strategy === 'projected' && i.projected) return false;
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
export function planOffer(mine, theirs, cfg, wanted = null) {
  const gp = givePool(mine, cfg);
  if (!gp.length || (cfg.give.mode === 'fixed' && gp.length < cfg.give.items.length)) return { skip: 'no-give' };
  const tp = getPool(theirs, cfg, wanted);
  if (!tp.length) return { skip: 'no-candidates' };

  const { give: gs, get: ts } = sideSizes(cfg);
  const primary = cfg.basis === 'rap' ? 'rap' : 'value';
  const gives = combos(gp, gs).map(pack).sort((a, b) => a[primary] - b[primary]);
  if (!gives.length) return { skip: 'no-give' };
  const gets = combos(tp, ts).map(pack);
  if (!gets.length) return { skip: 'no-candidates' };

  const { min, max, theirMin } = cfg.margin;
  const aim = min + (max - min) * AIM;
  const ok = (g, r) => {
    const m = pct(g[primary], r[primary]);
    if (!(m >= min && m <= max)) return null;
    if (cfg.basis === 'both') {
      const mr = pct(g.rap, r.rap);
      if (!(mr >= min && mr <= max)) return null;
    }
    // Projected mass : le joueur, lui, lit le RAP ; il doit y gagner (ou au moins ne pas perdre plus que theirMin).
    if (cfg.strategy === 'projected' && !(pct(r.rap, g.rap) >= theirMin)) return null;
    return m;
  };
  let best = null;
  for (const r of gets) {
    // marge ∈ [min, max]  ⇔  donné ∈ [reçu / (1 + max), reçu / (1 + min)]
    const lo = r[primary] / (1 + max / 100);
    const hi = r[primary] / (1 + min / 100);
    let a = 0, b = gives.length;
    while (a < b) { const m = (a + b) >> 1; if (gives[m][primary] < lo) a = m + 1; else b = m; }
    for (let k = a, n = 0; k < gives.length && gives[k][primary] <= hi + 1e-9 && n < SCAN; k++, n++) {
      const g = gives[k];
      if (g.items.some(x => r.items.some(y => itemKey(x) === itemKey(y) && x.uaid === y.uaid))) continue;
      const m = ok(g, r);
      if (m == null) continue;
      const score = Math.abs(m - aim);
      if (!best || score < best.score - 1e-9 || (Math.abs(score - best.score) < 1e-9 && r[primary] > best.r[primary])) {
        best = { g, r, m, score };
      }
    }
  }
  if (!best) return { skip: 'no-match' };
  const { g, r } = best;
  return {
    give: g.items, get: r.items,
    giveValue: g.value, getValue: r.value, giveRap: g.rap, getRap: r.rap,
    margin: Math.round(best.m * 10) / 10,
    marginRap: Math.round(pct(g.rap, r.rap) * 10) / 10,
    theirRap: Math.round(pct(r.rap, g.rap) * 10) / 10
  };
}

export const SKIP_LABEL = {
  'no-give': 'aucun de tes items disponible',
  'no-candidates': 'rien chez lui ne passe tes règles',
  'no-match': 'aucune offre dans ta fourchette de profit',
  private: 'inventaire privé',
  self: "c'est toi",
  recent: 'déjà contacté récemment',
  'cannot-trade': "n'accepte pas les trades",
  error: 'erreur de lecture'
};
