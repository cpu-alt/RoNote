/**
 * ==========================================================================
 *  MASS SEND : L'ENVOI (4 déc.)
 * --------------------------------------------------------------------------
 *  Un lancement est un « job » gardé en storage.local : la file des cibles,
 *  où en est chaque source, les compteurs et le journal. Le service worker
 *  peut s'endormir entre deux envois : une alarme le réveille, il reprend le
 *  job là où il en était. Un tour d'alarme regarde au plus 6 cibles (20 s)
 *  et envoie au plus UN trade ; le suivant attend le délai choisi (30 s au
 *  moins, plancher des alarmes de Chrome), à ±20 % pour ne pas tomber pile.
 *
 *  7 déc. : l'envoi est plus sobre. « Peut-on échanger avec lui ? » (petite
 *  requête, gardée 5 min) passe avant son inventaire ; un joueur qui a déjà
 *  un trade de moi en attente est sauté sans requête ; si Roblox refuse parce
 *  qu'un de ses items est parti, l'offre est remontée une fois sur son
 *  inventaire relu ; un refus lié à ses réglages de trade n'est pas une panne ;
 *  et Roblox qui freine encore allonge la pause (2, 5, 10, 20, 40, 60 min).
 *
 *  16 déc. : avant toute requête Roblox, l'inventaire du joueur vu par Rolimon's (deps.prescreen) écarte ceux chez
 *  qui aucune offre ne tombe ; les lectures Roblox restantes sont espacées (deps.robloxGap).
 *
 *  Rien ne part sans le bouton « Lancer » de la page Mass send. Le job
 *  s'arrête seul : nombre de trades atteint, plus de cibles, ou Roblox qui
 *  freine (429 : pause de 2 min, puis plus longue ; vérification en deux étapes : pause,
 *  le joueur reprend à la main). Cinq erreurs de suite le mettent en pause.
 *
 *  Le réseau passe par `deps`, fourni par le service worker : ce module ne
 *  sait ni lire un inventaire ni envoyer un trade, ce qui le rend testable.
 * ==========================================================================
 */
import { B, safe } from '../common/shim.js';
import { releaseMass } from '../common/totp.js';
import { cfgKey, cfgOfPlan, cleanMark, compileFlow, dayKey, eliteUses, FREE_DAY, ensureGraph, gapOf, guardPlan, HOUR_LIMIT, isRunnable, MIN_DELAY, pct, pickDeals, pickPartners, pickProfiles, pickRecentOwners, planOffer, pricedOf, unprojected, validateFlow, valueFloor } from '../common/mass.js';

export const ALARM = 'ronote:mass';
export const FLOWS = 'massFlows';
const JOB = 'massJob';
/**
 * 15 déc. : deux envois en parallèle (RoNote Elite) : un « emplacement » par job, 0 ou 1, chacun sa clé et son
 * alarme. Leurs tours passent l'un après l'autre (massTick), jamais en même temps sur le compte Roblox.
 */
export const SLOTS = 2;
const jobKey = (slot) => (slot ? `${JOB}${slot + 1}` : JOB);
export const alarmOf = (slot) => (slot ? `${ALARM}:${slot + 1}` : ALARM);
const slotOf = (name) => (name === ALARM ? 0 : name === `${ALARM}:2` ? 1 : -1);
export const isLive = (job) => job?.status === 'running' || job?.status === 'paused';
// Roblox freine le compte, pas un envoi : la pause de l'un vaut pour l'autre.
const LIMIT_UNTIL = 'massLimitUntil';
const SENT = 'massSent';
const LOG_CAP = 300;
const TICK_TARGETS = 6;
const TICK_BUDGET = 20_000;
const SPARED_MAX = 20;                   // joueurs écartés par Rolimon's (sans requête Roblox) en un tour, au plus
// Roblox qui freine : 2 min d'abord (sa fenêtre est courte), puis 5, 10, 20, 40 et 60 min s'il freine encore.
const LIMIT_STEPS = [2, 5, 10, 20, 40, 60].map(m => m * 60_000);
const ERRORS_MAX = 5;
const SENT_KEEP = 90 * 86400e3;
const FLOWS_MAX = 20;
const OPEN = 'massOpen';                 // les trades envoyés encore surveillés
const OPEN_KEEP = 7 * 86400e3;
const OPEN_MAX = 300;
const VALUES_MAX_AGE = 2 * 3600e3;       // Rolimon's muet depuis plus longtemps : on n'envoie plus
const FAILS_MAX = 2;                     // un item qui fait échouer deux envois est mis de côté
const RATE_WINDOW = 3 * 3600e3;
const SEND_LIMIT = 100;                  // Roblox : 100 trades envoyés sur 24 h glissantes (common/state.js)
const WATCH_POLL = 2 * 60_000;           // Profile discovery en continu : la liste relue toutes les 2 min (le cache de Neuronal)
const DAYS = 'massDays';                 // les trades du mass send partis, par jour local (panneau Stats)
const DAYS_KEEP = 60;          // le rythme affiché : les envois des 3 dernières heures

const get = async (k, d) => (await B.storage.local.get(k))?.[k] ?? d;
const put = (k, v) => B.storage.local.set({ [k]: v });

/* ----------------------------- scénarios ----------------------------- */

/** Les scénarios gardés ; ceux d'avant la toile (sans liaisons) sont reliés au passage. */
/** Un scénario qui ne part qu'avec RoNote Elite (Projected flip, Free upgrade : common/mass.js eliteUses). */
export const needsElite = (flow) => eliteUses(ensureGraph(flow));
export async function listFlows() { return (await get(FLOWS, [])).map(ensureGraph); }

export async function saveFlow(flow) {
  if (!flow?.id || !Array.isArray(flow.blocks)) throw new Error('scénario invalide');
  const list = (await listFlows()).filter(f => f.id !== flow.id);
  const g = ensureGraph(flow);
  // Le genre de la liaison (« Sinon », « Avec ») se garde : sans lui, un Plan B ou un Habillage revenait « non relié » au rechargement.
  const links = g.links.filter(l => l && typeof l.from === 'string' && typeof l.to === 'string').map(l => ({ from: l.from, to: l.to, ...(l.alt ? { alt: true } : {}), ...(l.plus ? { plus: true } : {}) }));
  const mark = cleanMark(flow.mark);
  const clean = { id: String(flow.id), name: String(flow.name || 'Mass send').slice(0, 60), ...(mark ? { mark } : {}), blocks: g.blocks, links, updatedAt: Date.now() };
  list.unshift(clean);
  await put(FLOWS, list.slice(0, FLOWS_MAX));
  return clean;
}

export async function deleteFlow(id) {
  await put(FLOWS, (await listFlows()).filter(f => f.id !== id));
}

/* -------------------------------- job -------------------------------- */

export async function getJob(slot = 0) { return get(jobKey(slot), null); }
const saveJob = (job) => put(jobKey(job.slot || 0), job);
/** Les envois des deux emplacements (null pour un emplacement vide). */
export async function getJobs() { return Promise.all([...Array(SLOTS).keys()].map(getJob)); }
/** L'emplacement d'une alarme, -1 si ce n'est pas une alarme du mass send. */
export const alarmSlot = slotOf;
// Les lecture-écriture du job (contrôles, fin d'un tour) passent l'une après l'autre : sinon un Stop qui a lu le job
// avant la fin d'un tour réécrit sa vieille copie par-dessus, et le trade de ce tour sort du journal et du compteur.
let jobLock = Promise.resolve();
const locked = (fn) => { const p = jobLock.then(fn, fn); jobLock = p.catch(() => {}); return p; };

function log(job, entry, now) {
  job.log.unshift({ at: now, ...entry });
  if (job.log.length > LOG_CAP) job.log.length = LOG_CAP;
}

function newJob(flow, cfg, now, preview = false, test = false, confirm = false, slot = 0) {
  return {
    // `flow` : le scénario tel que l'envoi le suit ; la page y revient d'un clic (« Annuler » des modifications en route).
    id: `j${now.toString(36)}${slot ? `s${slot}` : ''}`, slot, flowId: flow.id, name: flow.name, cfg, flow, preview, test, confirm,
    status: 'running', reason: null, startedAt: now, endedAt: null, nextAt: now, pauseUntil: 0,
    queue: [], seen: {}, src: cfg.targets.map(t => ({ ...t, at: 0, cursor: '', done: false })),
    stats: { sent: 0, skipped: 0, examined: 0, errors: 0, cancelled: 0, why: {} }, streak: 0, limits: 0, sentAt: [], log: [], fails: {}, bad: {}
  };
}

/**
 * Roblox freine (429) : la pause double à chaque fois de suite (10, 20, 40 min, 60 au plus), au lieu
 * de retaper toutes les 10 min et de se faire freiner plus longtemps. Un envoi réussi remet à zéro.
 */
function limitPause(job, now) {
  job.limits = (job.limits || 0) + 1;
  job.pauseUntil = now + LIMIT_STEPS[Math.min(LIMIT_STEPS.length, job.limits) - 1];
  put(LIMIT_UNTIL, job.pauseUntil).catch(() => {});
}

/** Un refus de Roblox qui vise le joueur (ses réglages de trade), pas l'offre ni mes items. */
const CANNOT_TRADE = /privacy|cannot trade|can'?t trade|not (be )?able to trade|not allowed to trade|trade.*(disabled|restricted)/i;

/** La cible suivante ; remplit la file depuis les sources quand elle est vide. null : plus personne. */
/**
 * La cible suivante, `null` quand toutes les sources sont finies, ou `{ wait }` : il n'y a personne pour l'instant,
 * mais une source en continu (Profile discovery) attend de nouveaux profils jusqu'à cette heure-là.
 */
export async function nextTarget(job, deps, now = Date.now()) {
  // Ne pas contacter : marqués « déjà vus » avant la première cible, ils ne sont jamais mis en file.
  if (job.cfg.exclude && !job.denied) {
    job.denied = true;
    const bots = job.cfg.exclude.bots ? await deps.bots().catch((e) => (e?.elite ? 'elite' : null)) : [];
    for (const id of [...job.cfg.exclude.ids, ...(Array.isArray(bots) ? bots : [])]) job.seen[id] = 1;
    if (bots === 'elite') log(job, { kind: 'info', msg: 'Bots de trade : la liste Neuronal est réservée à RoNote Elite, seule ta liste est écartée' }, Date.now());
    else if (bots === null) log(job, { kind: 'info', msg: 'Bots de trade : liste Neuronal indisponible, seule ta liste est écartée' }, Date.now());
  }
  let guard = 0;
  while (!job.queue.length && guard++ < 5) {
    const s = job.src.find(x => !x.done && !(x.waitUntil > now));
    if (!s) {
      const waits = job.src.filter(x => !x.done && x.waitUntil > now).map(x => x.waitUntil);
      return waits.length ? { wait: Math.min(...waits) } : null;
    }
    const add = (u, wanted, from, asks) => {
      const id = Number(u?.id);
      if (!id || job.seen[id]) return;
      job.seen[id] = 1;
      job.queue.push({ id, name: String(u.name || ''), wanted, from, ...(asks?.length ? { asks } : {}) });
    };
    if (s.source === 'owners') {
      const item = s.items[s.at];
      if (!item) { s.done = true; continue; }
      const page = await deps.owners(item.id, s.cursor);
      for (const u of page.owners || []) add(u, ['a' + item.id], item.name || String(item.id));
      s.cursor = page.next || '';
      if (!s.cursor) { s.at++; if (s.at >= s.items.length) s.done = true; }
    } else if (s.source === 'rolimons') {
      const item = s.items[s.at];
      if (!item) { s.done = true; continue; }
      const copies = await deps.copies(item.id);
      s.at++;
      if (s.at >= s.items.length) s.done = true;
      for (const u of pickRecentOwners(copies, s)) add(u, ['a' + item.id], item.name || String(item.id));
    } else if (s.source === 'discovery') {
      // Les plus récents d'abord (pickProfiles). En continu : jamais finie ; rien de neuf, elle se repose WATCH_POLL.
      if (!s.watch) s.done = true;
      const before = job.queue.length;
      for (const u of pickProfiles(await deps.profiles(s.kind), s)) add(u, null, 'Profile discovery');
      if (s.watch) s.waitUntil = job.queue.length > before ? 0 : now + WATCH_POLL;
    } else if (s.source === 'deals') {
      s.done = true;
      for (const u of pickDeals(await deps.deals(s.since), s)) add(u, u.wanted.length ? u.wanted : null, 'Trade ads', u.asks);
    } else if (s.source === 'list') {
      for (const u of s.users) add(u, null, 'liste');
      s.done = true;
    } else {
      for (const u of pickPartners(await deps.partners(), s)) add(u, null, 'partenaires');
      s.done = true;
    }
  }
  return job.queue.shift() || null;
}

/** La source en cours a cassé : on passe son item (ou elle-même), pas tout l'envoi. */
function skipBroken(job) {
  const s = job.src.find(x => !x.done);
  if (s && (s.source === 'owners' || s.source === 'rolimons')) { s.at++; s.cursor = ''; if (s.at >= s.items.length) s.done = true; }
  else if (s?.watch) s.waitUntil = Date.now() + WATCH_POLL;   // Neuronal muet un moment : on réessaie plus tard
  else if (s) s.done = true;
}

const names = (list) => list.map(i => i.name || '?');
/** De quoi retrouver l'image d'un item dans le fil des envois : ses identifiants, et s'il est projected. */
const picsOf = (list) => list.map(i => ({ ...(Number(i.assetId) ? { a: Number(i.assetId) } : {}), ...(Number(i.bundleId) ? { b: Number(i.bundleId) } : {}),
  ...(Number(i.legacyAssetId) ? { l: Number(i.legacyAssetId) } : {}), ...(i.projected ? { p: 1 } : {}) }));
/** Combien de fois chaque item est parti pendant cet envoi (planPriced fait tourner les projecteds). */
const useItems = (job, plan) => { job.used ||= {}; for (const i of plan.give) job.used[i.uaid] = (job.used[i.uaid] || 0) + 1; };
/** Un tirage fixe par clé (mulberry32 sur un hachage de la clé) : seeded(k)() rend chaque fois la même suite. */
const seeded = (key) => () => {
  let h = 2166136261;
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
/** Ce que l'utilisateur a validé (mode confirmation) : ce joueur, ces items-là exactement, des deux côtés. */
const sigOf = (uid, plan) => [uid, plan.give.map(i => i.uaid).sort().join(','), plan.get.map(i => i.uaid).sort().join(',')].join('|');

/**
 * Une cible : lire son inventaire, monter l'offre, l'envoyer (sauf aperçu).
 * Renvoie ce qui s'est passé : { kind: 'skip'|'offer'|'sent'|'challenge'|'limited'|'error', … }
 */
async function processTarget(job, tgt, ctx) {
  const { deps, me, sentMap, now } = ctx;
  const bad = job.bad || {};
  const mine = ctx.mine.filter(i => !bad[i.uaid]);
  if (tgt.id === me) return { kind: 'skip', reason: 'self' };
  const last = sentMap[tgt.id];
  if (last && job.cfg.pace.skipDays && now - last < job.cfg.pace.skipDays * 86400e3) return { kind: 'skip', reason: 'recent' };
  // Un trade de moi attend déjà sa réponse (envoyé d'ici ou à la main) : un second ne ferait que l'agacer.
  if (ctx.pending?.has(tgt.id)) return { kind: 'skip', reason: 'pending' };
  // Mode confirmation : le tirage de « tout mon inventaire » est fixe pour un joueur, sinon le trade validé
  // ne reviendrait jamais à l'identique au tour suivant.
  const rand = () => (job.confirm ? seeded(`${job.id}:${tgt.id}`)() : Math.random);
  // Les items déjà envoyés pendant cet envoi : un projected à son prix tourne avec les autres (common/mass.js planPriced).
  const cfg = { ...job.cfg, ...(job.used ? { used: job.used } : {}), ...(tgt.asks?.length ? { asks: tgt.asks } : {}) };
  // 16 déc. : son inventaire vu par Rolimon's (aucune requête Roblox). Aucune offre n'y tombe : écarté tout de suite,
  // sans « peut-on échanger » ni inventaire Roblox. Une offre possible : il passe aux contrôles Roblox habituels.
  if (deps.prescreen) {
    const pre = await safe(() => deps.prescreen(tgt.id), null);
    if (pre?.terminated) return { kind: 'skip', reason: 'terminated', pre: true };
    if (pre?.items) {
      const p = planOffer(mine, pre.items, cfg, tgt.wanted, rand());
      // « no-give » : rien de mon côté (projecteds plus projecteds, items en hold) : inutile de lire chez Roblox.
      if (p.skip === 'no-give' || p.skip === 'no-candidates' || p.skip === 'no-match' || p.skip === 'missing') return { kind: 'skip', reason: p.skip, pre: true, why: p.why, near: p.near };
    }
  }
  // Les lectures Roblox, espacées (robloxGap) : en rafale, Roblox répond 429.
  await ctx.space?.();
  // Avant l'inventaire (plusieurs pages) : une petite requête, gardée 5 min, écarte ceux qui ont fermé leurs trades.
  // Rien ne part sans le « oui » de Roblox : sans réponse, une seconde demande ; toujours rien, ce joueur est sauté.
  let can = await safe(() => deps.canTrade(tgt.id), null);
  if (can == null) can = await safe(() => deps.canTrade(tgt.id), null);
  if (can?.limited) return { kind: 'limited', msg: 'can-trade-with' };
  if (can == null) return { kind: 'skip', reason: 'cannot-check' };
  if ((typeof can === 'object' ? can.canTrade : can) === false) {
    // Le refus vient de mon compte (restriction, réglages de trade) : tous les joueurs suivants échoueraient aussi.
    return /^Sender/i.test(String(can.status || '')) ? { kind: 'me-blocked', msg: String(can.status) } : { kind: 'skip', reason: 'cannot-trade' };
  }
  let inv;
  try { inv = await deps.theirItems(tgt.id); } catch (e) {
    return e?.status === 429 ? { kind: 'limited', msg: String(e?.message || e) } : { kind: 'skip', reason: 'error', msg: String(e?.message || e) };
  }
  if (inv?.private) return { kind: 'skip', reason: 'private' };
  const plan = planOffer(mine, inv?.items || [], cfg, tgt.wanted, rand());
  if (plan.skip) return { kind: 'skip', reason: plan.skip, why: plan.why, near: plan.near };
  if (job.preview) return { kind: 'offer', plan };
  // Garde-fou : mon inventaire relu à l'instant (un item parti ou passé en hold depuis le cache),
  // l'offre remontée dessus, puis contrôlée item par item avant de partir.
  let fresh;
  try { fresh = await deps.myItems(true); } catch (e) {
    return e?.status === 429 ? { kind: 'limited', msg: String(e?.message || e) } : { kind: 'skip', reason: 'verify' };
  }
  ctx.mine = fresh;
  const usable = fresh.filter(i => !bad[i.uaid]);
  let theirs = inv?.items || [];
  let final = planOffer(usable, theirs, cfg, tgt.wanted, rand());
  if (final.skip) return { kind: 'skip', reason: final.skip };
  let no = guardPlan(final, fresh, theirs, job.cfg);
  if (no) return { kind: 'skip', reason: no, plan: final };
  // Arrêté ou mis en pause pendant ce tour (contrôles relus juste avant) : rien ne part, même en test.
  if (await ctx.overruled?.()) return { kind: 'halt' };
  // Mode test : tout le chemin d'un vrai envoi (inventaires relus, contrôles), sauf l'envoi.
  if (job.test) return { kind: 'sim', plan: final };
  // Mode confirmation : rien ne part tant que l'utilisateur n'a pas validé CE trade (même joueur, mêmes items).
  if (job.confirm && job.approved !== sigOf(tgt.id, final)) return { kind: 'ask', plan: final };
  let res = await deps.send({ partnerId: tgt.id, partner: tgt.name, plan: final });
  // Refusé parce qu'un de ses items est parti entre-temps : son inventaire relu, l'offre est remontée
  // dessus et repart UNE fois (au lieu de perdre ce joueur). Pas d'autre essai : on reste sobre.
  let retried = false;
  if (!res?.ok && !res?.challenge && !res?.twoStep && !isLimited(res)) {
    const again = await safe(() => deps.theirItems(tgt.id, true), null);
    if (again && guardPlan(final, fresh, again.items || [], job.cfg) === 'their-gone') {
      theirs = again.items || [];
      const next = planOffer(usable, theirs, cfg, tgt.wanted, rand());
      no = next.skip ? 'their-gone' : guardPlan(next, fresh, theirs, job.cfg);
      if (no) return { kind: 'skip', reason: 'their-gone', plan: final };
      // L'offre remontée n'est pas celle qu'il a validée : elle lui est montrée à son tour.
      if (job.confirm) return { kind: 'ask', plan: next };
      final = next; retried = true;
      res = await deps.send({ partnerId: tgt.id, partner: tgt.name, plan: final });
    }
  }
  if (res?.ok) return { kind: 'sent', plan: final, tradeId: res.tradeId || null, retried };
  // `tsv` : le défi gardé par le service worker, pour la fenêtre où le joueur tape son code (16 déc.).
  if (res?.challenge || res?.twoStep) return { kind: 'challenge', plan: final, tsv: res?.twoStep || null };
  if (isLimited(res)) return { kind: 'limited', msg: String(res?.error || '429') };
  // Ses réglages de trade refusent l'échange (Roblox le dit à l'envoi) : sauté, pas une panne.
  if (CANNOT_TRADE.test(String(res?.error || ''))) return { kind: 'skip', reason: 'cannot-trade', plan: final };
  // Sinon, les items de l'offre prennent un échec ; au deuxième, ils sont mis de côté pour la suite (hold mal signalé…).
  job.fails ||= {}; job.bad ||= {};
  for (const i of final.give) {
    job.fails[i.uaid] = (job.fails[i.uaid] || 0) + 1;
    if (job.fails[i.uaid] >= FAILS_MAX) job.bad[i.uaid] = 1;
  }
  return { kind: 'error', plan: final, msg: String(res?.error || 'échec') };
}

const isLimited = (res) => res?.status === 429 || /too many|429|trop de/i.test(String(res?.error || ''));

/** Ce qu'il faut pour réévaluer un trade envoyé plus tard : les items par identifiant, pas par nom. */
const refOf = (i) => ({ a: Number(i.assetId) || 0, b: Number(i.bundleId) || 0 });

/** Un trade du mass send qui part : surveillé tant qu'il peut être accepté (7 jours au plus). */
async function watchTrade(job, plan, tradeId, now) {
  if (!tradeId || !job.cfg.margin?.cancel) return;
  const list = await get(OPEN, []);
  const cfg = pricedOf(cfgOfPlan(job.cfg, plan), plan.give); // Projected flip : le plancher de ce projected-là
  list.unshift({ id: String(tradeId), at: now, job: job.id, floor: valueFloor(cfg), unit: cfg.margin.unit || 'pct', margin: plan.margin,
    give: plan.give.map(refOf), get: plan.get.map(refOf) });
  await put(OPEN, list.slice(0, OPEN_MAX));
}

/**
 * Les trades envoyés, réévalués avec les values du moment : celui qui passe sous le plancher
 * (les values ont bougé depuis l'envoi) est annulé avant que le joueur ne l'accepte. Aucune
 * requête tant que rien ne bouge : les values viennent du catalogue déjà en mémoire.
 */
export async function massWatch(deps, clock = Date.now) {
  const all = await get(OPEN, []);
  const list = all.filter(o => clock() - o.at < OPEN_KEEP);
  // Écrit seulement ce qui a changé : cette alarme tourne toutes les 30 s.
  if (!list.length) { if (all.length) await B.storage.local.remove(OPEN); return []; }
  const v = deps.values ? await safe(() => deps.values(), null) : null;
  if (!v?.ready || (v.stale && clock() - v.ts > VALUES_MAX_AGE)) { if (list.length !== all.length) await put(OPEN, list); return []; }
  const keep = [], done = [];
  for (const o of list) {
    const g = await deps.worth(o.give, true), t = await deps.worth(o.get);
    const m = g > 0 && t > 0 ? gapOf({ margin: { unit: o.unit } }, g, t) : null;
    if (m == null || m >= o.floor - 1e-9) { keep.push(o); continue; }
    const r = await safe(() => deps.decline(o.id), null);
    done.push({ ...o, now: Math.round(pct(g, t) * 10) / 10, ok: !!r });
  }
  if (keep.length !== all.length) await put(OPEN, keep);
  if (done.length) {
    for (const job of await getJobs()) {
      const mine = done.filter(o => job && job.id === o.job);
      if (!mine.length) continue;
      for (const o of mine) {
        if (o.ok) job.stats.cancelled = (job.stats.cancelled || 0) + 1;
        log(job, { kind: 'cancel', tradeId: o.id, margin: o.now, msg: o.ok ? null : 'déjà accepté ou refusé' }, clock());
      }
      await saveJob(job);
    }
  }
  return done;
}

/** Les values Rolimon's sont-elles là, et fraîches ? Sans elles, rien ne part (sauf base RAP). */
async function valuesOk(job, deps, now) {
  if (job.cfg.basis === 'rap' || !deps.values) return true;
  const v = await safe(() => deps.values(), null);
  return !!v?.ready && !(v.stale && now - v.ts > VALUES_MAX_AGE);
}

function entryOf(tgt, r) {
  const base = { uid: tgt.id, name: tgt.name, from: tgt.from };
  if (r.plan && !r.plan.skip) {
    Object.assign(base, {
      give: names(r.plan.give), get: names(r.plan.get), gi: picsOf(r.plan.give), ti: picsOf(r.plan.get), giveValue: r.plan.giveValue, getValue: r.plan.getValue,
      ...(r.plan.giveRobux ? { giveRobux: r.plan.giveRobux } : {}), ...(r.plan.getRobux ? { getRobux: r.plan.getRobux } : {}),
      margin: r.plan.margin, theirRap: r.plan.theirRap, giveRap: r.plan.giveRap, getRap: r.plan.getRap,
      ...(r.plan.relaxed ? { relaxed: r.plan.relaxed } : {}), ...(r.plan.altKind ? { alt: r.plan.altKind } : {}), ...(r.plan.asked ? { asked: r.plan.asked } : {})
    });
  }
  // Un trade simulé : chaque item avec sa value et son RAP, pour le juger dans la page.
  if (r.kind === 'sim' || r.kind === 'ask') {
    const side = (list) => list.map(i => ({ n: i.name || '?', v: Number(i.value) || 0, r: Number(i.rap) || Number(i.value) || 0, p: i.projected ? 1 : undefined, u: i.uaid != null ? String(i.uaid) : undefined,
      a: Number(i.assetId) || undefined, b: Number(i.bundleId) || undefined, l: Number(i.legacyAssetId) || undefined }));
    return { ...base, kind: r.kind, items: { give: side(r.plan.give), get: side(r.plan.get) }, gap: r.plan.gap };
  }
  if (r.kind === 'skip') return { ...base, kind: 'skip', reason: r.reason, ...(r.pre ? { pre: true } : {}), ...(r.why ? { why: r.why } : {}), ...(r.near ? { near: r.near } : {}) };
  if (r.kind === 'sent') return { ...base, kind: 'sent', tradeId: r.tradeId, retried: r.retried || undefined };
  if (r.kind === 'offer') return { ...base, kind: 'offer' };
  return { ...base, kind: r.kind, msg: r.msg || null };
}

function finish(job, status, reason, now) {
  job.status = status; job.reason = reason || null; job.endedAt = now;
  // Fini ou arrêté : la clé liée par le bloc Authentificateur est rendue (en pause, elle sert à la reprise),
  // sauf si l'autre envoi en a encore besoin.
  if (status !== 'paused' && !job.preview) {
    getJob(job.slot ? 0 : 1).then(o => { if (!(isLive(o) && o.id !== job.id)) return releaseMass(); }).catch(() => {});
  }
}

async function schedule(job, when) {
  await safe(() => B.alarms.clear(alarmOf(job.slot)));
  if (job.status !== 'running') return;
  job.nextAt = when;
  await safe(() => B.alarms.create(alarmOf(job.slot), { when }));
}

/** Au démarrage et après une mise à jour : un envoi en cours dont l'alarme a disparu la retrouve, sinon il s'arrêtait en silence. */
export async function rearmJobs(clock = Date.now) {
  for (const j of await getJobs()) {
    if (j?.status !== 'running' || await B.alarms.get(alarmOf(j.slot))) continue;
    await safe(() => B.alarms.create(alarmOf(j.slot), { when: Math.max(j.nextAt || 0, clock() + 30_000) }));
  }
}

/** Les joueurs qui ont déjà un trade de moi en attente (la liste des Envoyés déjà en mémoire : aucune requête). */
async function pendingSet(deps) {
  const ids = deps.pendingWith ? await safe(() => deps.pendingWith(), null) : null;
  return new Set((ids || []).map(Number).filter(Boolean));
}

const busy = {};
let turn = Promise.resolve();

/**
 * Un tour d'un emplacement : appelé par son alarme, et une fois tout de suite au lancement. Un seul tour à la
 * fois par emplacement, et les deux emplacements à la suite l'un de l'autre (jamais deux envois mêlés).
 */
export function massTick(deps, clock = Date.now, rnd = Math.random, slot = 0) {
  if (!busy[slot]) {
    const p = turn.then(() => tickOnce(deps, clock, rnd, slot));
    turn = p.catch(() => {});
    busy[slot] = p.finally(() => { busy[slot] = null; });
  }
  return busy[slot];
}

/**
 * Un contrôle (pause, reprise, arrêt) passé pendant un tour, sur une autre copie du job : sa décision l'emporte,
 * le travail du tour (journal, compteurs, file) est gardé. false : le job a été effacé ou remplacé, rien à réécrire.
 */
async function adopt(job) {
  const cur = await getJob(job.slot);
  if (!cur || cur.id !== job.id) return false;
  if ((cur.ctl || 0) !== (job.ctl || 0)) for (const k of ['status', 'reason', 'endedAt', 'hooked', 'ctl', 'pauseUntil', 'streak', 'ask', 'approved', 'tsv', 'quota']) job[k] = cur[k];
  if ((cur.cfgAt || 0) !== (job.cfgAt || 0)) { retarget(job, cur.cfg); job.name = cur.name; job.cfgAt = cur.cfgAt; }
  return true;
}

/** Les réglages d'un envoi remplacés en route : une source restée la même garde où elle en était. */
function retarget(job, cfg) {
  // cfgKey : les cibles relues du stockage ont leurs clés triées ; comparées telles quelles, chaque source repartait de zéro.
  const key = cfgKey, old = new Map(job.src.map((x, k) => [key(job.cfg.targets[k]), x]));
  job.src = cfg.targets.map(t => old.get(key(t)) || { ...t, at: 0, cursor: '', done: false });
  job.cfg = cfg;
}

/**
 * Le scénario modifié pendant son envoi, et l'utilisateur valide : l'envoi continue avec les nouveaux réglages.
 * Ce qui est déjà envoyé, vu, compté ou dans la file reste.
 */
export async function updateJob(flow, clock = Date.now, slot = 0) {
  return locked(async () => {
    const job = await getJob(slot);
    if (!isLive(job) || job.flowId !== flow?.id) return { error: 'gone' };
    if (!isRunnable(flow)) return { error: 'invalid', problems: validateFlow(flow) };
    retarget(job, compileFlow(flow));
    job.name = flow.name; job.flow = flow;
    job.cfgAt = clock();
    job.ctl = (job.ctl || 0) + 1;           // un tour en cours s'arrête au joueur suivant et reprend ces réglages (adopt)
    log(job, { kind: 'info', msg: 'Scénario modifié : l’envoi continue avec les nouveaux réglages' }, job.cfgAt);
    await saveJob(job);
    return { ok: true, job };
  });
}

async function tickOnce(deps, clock, rnd, slot = 0) {
  const job = await getJob(slot);
  if (!job || job.status !== 'running') return job;
  // Durée du bloc Limites atteinte, comptée depuis le lancement (pauses comprises) : l'envoi se termine.
  if (job.cfg.pace.hours && clock() - job.startedAt >= job.cfg.pace.hours * 3600e3) { finish(job, 'done', 'time', clock()); await saveJob(job); return job; }
  const lim = await get(LIMIT_UNTIL, 0);
  if (lim > clock() && lim > (job.pauseUntil || 0)) job.pauseUntil = lim;
  if (job.pauseUntil > clock()) { await schedule(job, job.pauseUntil); await saveJob(job); return job; }
  job.pauseUntil = 0;
  // La limite de Roblox (100 trades sur 24 h glissantes) atteinte : l'envoi attend que la plus vieille place revienne,
  // au lieu d'aller au refus (et de finir en pause sur cinq erreurs). Aperçu et test n'envoient rien : pas concernés.
  // Sans Insider ni Elite : 50 offres du Mass send par 24 h (27 déc.). Les trades faits à la main n'y comptent pas.
  if (!job.test && deps.freeCap && await safe(deps.freeCap, false)) {
    const mine = Object.values(await get(SENT, {})).filter(t => clock() - t < 864e5).sort((a, b) => a - b);
    if (mine.length >= FREE_DAY) {
      job.pauseUntil = mine[mine.length - FREE_DAY] + 864e5 + 60_000; job.quota = { free: FREE_DAY };
      await schedule(job, job.pauseUntil); await saveJob(job); return job;
    }
  }
  if (!job.test && deps.sent24) {
    const sent = (await safe(() => deps.sent24(), null)) || [];
    const day = sent.filter(t => clock() - t < 864e5).sort((a, b) => a - b);
    // Le plafond du bloc Limites, s'il est plus bas (garder des trades pour soi) : `quota` porte alors ce nombre.
    const cap = Math.min(SEND_LIMIT, job.cfg.pace.dayMax || SEND_LIMIT);
    if (day.length >= cap) {
      job.pauseUntil = day[day.length - cap] + 864e5 + 60_000; job.quota = cap < SEND_LIMIT ? cap : true;
      await schedule(job, job.pauseUntil); await saveJob(job); return job;
    }
    // Le rythme du compte (23 déc.) : les deux envois et les trades faits à la main comptent ensemble.
    const hour = day.filter(t => clock() - t < 3600e3), perHour = job.cfg.pace.hourMax || HOUR_LIMIT;
    if (hour.length >= perHour) {
      job.pauseUntil = hour[hour.length - perHour] + 3600e3 + 1000; job.quota = { hour: perHour };
      await schedule(job, job.pauseUntil); await saveJob(job); return job;
    }
    const next = (day.at(-1) || 0) + Math.max(MIN_DELAY, job.cfg.pace.delay) * 800;   // 800 : le bas des ±20 %
    if (next > clock()) { job.quota = false; await schedule(job, next); await saveJob(job); return job; }
  }
  job.quota = false;
  const me = Number(await deps.me()) || 0;
  if (!me) return locked(async () => { if (!(await adopt(job))) return getJob(slot); if (job.status === 'running') finish(job, 'paused', 'not-logged', clock()); await saveJob(job); return job; });
  if (!(await valuesOk(job, deps, clock()))) return locked(async () => { if (!(await adopt(job))) return getJob(slot); if (job.status === 'running') finish(job, 'paused', 'values', clock()); await saveJob(job); return job; });
  let mine;
  try { mine = await deps.myItems(); } catch (e) {
    return locked(async () => {
      if (!(await adopt(job))) return getJob(slot);
      log(job, { kind: 'error', msg: String(e?.message || e) }, clock());
      await schedule(job, clock() + 60_000); await saveJob(job); return job;
    });
  }
  // Projected flip : un projected que Rolimon's ne compte plus ne part plus (common/mass.js) ; le journal le dit une fois.
  for (const c of [job.cfg, ...(job.cfg.then || [])]) {
    for (const i of unprojected(mine, c.give)) {
      if ((job.unproj ||= {})[i.uaid]) continue;
      job.unproj[i.uaid] = 1;
      log(job, { kind: 'info', msg: '{item} n’est plus projected : il ne part plus', vars: { item: i.name || '?' } }, clock());
    }
    // Un projected flippé (parti de l'inventaire) : planOffer ne le trouve plus ; le journal le dit une fois.
    const here = new Set(mine.map(i => String(i.uaid)));
    for (const id of Object.keys(c.give?.prices || {})) {
      if (!mine.length || mine.complete === false || here.has(id) || (job.unproj ||= {})[id]) continue;
      job.unproj[id] = 1;
      const name = (job.flow?.blocks || []).flatMap(b => b.items || []).find(x => String(x.uaid) === id)?.name;
      log(job, { kind: 'info', msg: '{item} est parti de ton inventaire : il ne part plus', vars: { item: name || '#' + id } }, clock());
    }
  }
  const sentMap = await get(SENT, {});
  const pending = await pendingSet(deps);
  // Pause, reprise ou arrêt pendant ce tour (controlJob, sur une autre copie du job) : relu avant chaque joueur
  // et juste avant chaque envoi ; sans ça, la fin du tour réécrivait « en cours » par-dessus l'arrêt.
  const overruled = async () => { const cur = await getJob(slot); return !cur || cur.id !== job.id || (cur.ctl || 0) !== (job.ctl || 0); };
  // Le joueur précédent lu chez Roblox : le suivant attend `robloxGap`, deux fois plus après chaque freinage.
  let lastRoblox = 0;
  const space = async () => {
    const gap = (deps.robloxGap || 0) * 2 ** Math.min(3, job.limits || 0);
    const left = lastRoblox + gap - Date.now();
    if (gap && left > 0) await new Promise(res => setTimeout(res, left));
    lastRoblox = Date.now();
  };
  const ctx = { deps, mine, me, sentMap, pending, now: 0, overruled, space };
  const t0 = clock();
  let sent = false, examined = 0;
  let spared = 0;
  while (!sent && examined < TICK_TARGETS && spared < SPARED_MAX && clock() - t0 < TICK_BUDGET && job.status === 'running') {
    if (await overruled()) break;
    let tgt;
    try { tgt = await nextTarget(job, deps, clock()); } catch (e) {
      if (e?.status === 429) { limitPause(job, clock()); log(job, { kind: 'limited', msg: 'liste des cibles' }, clock()); break; }
      skipBroken(job);
      log(job, { kind: 'error', msg: String(e?.message || e) }, clock());
      continue;
    }
    if (!tgt) { finish(job, 'done', 'no-targets', clock()); break; }
    // Profile discovery en continu : personne de neuf pour l'instant, l'envoi reste en cours et repasse à l'heure dite.
    if (tgt.wait) { job.waitUntil = tgt.wait; break; }
    job.waitUntil = 0;
    examined++; job.stats.examined++;
    ctx.now = clock();
    const r = await processTarget(job, tgt, ctx);
    if (r.kind === 'halt') { job.queue.unshift(tgt); examined--; job.stats.examined--; break; }
    if (r.kind !== 'ask') job.approved = null;             // une validation ne sert qu'une fois
    const entry = entryOf(tgt, r);
    // Mode confirmation : l'envoi s'arrête sur ce trade, montré dans la page, jusqu'à « Envoyer » ou « Passer ».
    if (r.kind === 'ask') {
      job.queue.unshift(tgt); examined--; job.stats.examined--;
      job.ask = { ...entry, at: clock(), sig: sigOf(tgt.id, r.plan) };
      finish(job, 'paused', 'confirm', clock());
      break;
    }
    log(job, entry, clock());
    if (r.kind === 'skip') {
      job.stats.skipped++; job.stats.why ||= {}; job.stats.why[r.reason] = (job.stats.why[r.reason] || 0) + 1;
      if (r.pre) { job.stats.spared = (job.stats.spared || 0) + 1; examined--; spared++; }   // sans requête Roblox : ne compte pas dans le tour
      continue;
    }
    // Un trade simulé compte comme envoyé pour le nombre et le rythme, sans rien laisser derrière lui :
    // pas de « déjà contacté », pas de surveillance. Le tour continue, pour en voir plus vite.
    if (r.kind === 'sim') {
      if (deps.simHook) await safe(() => deps.simHook(job.log[0], job)); // sur Discord, si un webhook est branché
      useItems(job, r.plan);
      job.stats.sent++; job.streak = 0; job.limits = 0;
      job.sentAt = [...(job.sentAt || []), clock()].filter(t => clock() - t < RATE_WINDOW).slice(-200);
      if (!job.cfg.pace.endless && job.stats.sent >= job.cfg.pace.maxTrades) finish(job, 'done', 'max', clock());
      continue;
    }
    if (r.kind === 'sent') {
      sent = true; sentMap[tgt.id] = clock();
      pending.add(tgt.id);
      await countSent(job, r.plan, r.tradeId, clock());
      continue;
    }
    if (r.kind === 'challenge') {
      job.queue.unshift(tgt); finish(job, 'paused', '2sv', clock());
      // Sans code automatique : une petite fenêtre demande le code ; validé, ce trade part et l'envoi reprend (twoStepDone).
      job.tsv = r.tsv?.key ? { ...r.tsv, uid: tgt.id, entry: { ...entry, kind: 'sent' }, plan: r.plan } : null;
      break;
    }
    if (r.kind === 'me-blocked') { job.queue.unshift(tgt); finish(job, 'paused', 'me-blocked', clock()); break; }
    if (r.kind === 'limited') { job.queue.unshift(tgt); limitPause(job, clock()); break; }
    job.stats.errors++; job.streak++;
    if (job.streak >= ERRORS_MAX) { finish(job, 'paused', 'errors', clock()); break; }
  }
  for (const [k, v] of Object.entries(sentMap)) if (clock() - v > SENT_KEEP) delete sentMap[k];
  if (sent) await put(SENT, sentMap);
  const kept = await locked(async () => {
    if (!(await adopt(job))) return false;
    await testEnded(job, deps);
    const delay = Math.max(MIN_DELAY, job.cfg.pace.delay) * 1000 * (0.8 + 0.4 * rnd());
    await schedule(job, job.pauseUntil || (sent ? clock() + delay : Math.max(clock() + 30_000, job.waitUntil || 0)));
    await saveJob(job);
    return true;
  });
  if (!kept) return getJob(slot);
  // Enregistré d'abord : la fenêtre du code relit le défi dans le job (twoStepWaiting).
  if (job.status === 'paused' && job.reason === '2sv' && job.tsv) await safe(() => deps.askCode?.(job));
  await safe(() => massWatch(deps, clock));
  return (await getJob(slot)) || job;
}

/** Un trade parti : il compte, ses items tournent, il est surveillé ; le nombre voulu atteint, l'envoi s'arrête. */
async function countSent(job, plan, tradeId, now) {
  const days = await get(DAYS, {});
  days[dayKey(now)] = (days[dayKey(now)] || 0) + 1;
  await put(DAYS, Object.fromEntries(Object.keys(days).sort().slice(-DAYS_KEEP).map(k => [k, days[k]])));
  useItems(job, plan);
  job.stats.sent++; job.streak = 0; job.limits = 0;
  job.sentAt = [...(job.sentAt || []), now].filter(t => now - t < RATE_WINDOW).slice(-200);
  await watchTrade(job, plan, tradeId, now);
  if (!job.cfg.pace.endless && job.stats.sent >= job.cfg.pace.maxTrades) finish(job, 'done', 'max', now);
}

/** L'envoi (en pause) qui attend le code de ce défi, ou null : sans lui, le trade ne doit pas partir. */
export async function twoStepWaiting(key) {
  return (await getJobs()).find(j => j?.status === 'paused' && j.reason === '2sv' && j.tsv?.key === key) || null;
}

/**
 * Le code tapé dans la fenêtre (16 déc.) : le service worker a renvoyé le trade en attente. Parti, il compte
 * comme un envoi ; dans tous les cas le code est passé, l'envoi reprend (un trade refusé est retenté au tour suivant).
 */
export async function twoStepDone(key, res, deps, clock = Date.now) {
  const job = await locked(async () => {
    const j = await twoStepWaiting(key);
    if (!j) return null;
    const { uid, entry, plan } = j.tsv;
    j.tsv = null;
    if (res?.ok) {
      log(j, { ...entry, tradeId: res.tradeId || null }, clock());
      if (j.queue[0]?.id === uid) j.queue.shift();
      const sentMap = await get(SENT, {});
      sentMap[uid] = clock();
      await put(SENT, sentMap);
      j.status = 'running';
      await countSent(j, plan, res.tradeId || null, clock());
    } else j.status = 'running';
    if (j.status === 'running') { j.reason = null; j.endedAt = null; j.streak = 0; j.pauseUntil = 0; }
    j.ctl = (j.ctl || 0) + 1;
    await testEnded(j, deps);
    await saveJob(j);
    // Le trade vient de partir : le suivant attend le délai choisi, comme après un envoi normal.
    if (j.status === 'running') await schedule(j, clock() + (res?.ok ? Math.max(MIN_DELAY, j.cfg.pace.delay) * 1000 : 0));
    return j;
  });
  if (job?.status === 'running' && !res?.ok) massTick(deps, clock, Math.random, job.slot || 0).catch(() => {});
  return job;
}

/** Un test fini ou arrêté : son bilan, une fois, sur Discord si un webhook est branché. */
async function testEnded(job, deps) {
  if (!job.test || job.hooked || !['done', 'stopped'].includes(job.status) || !deps.simEnd) return;
  job.hooked = true;
  await safe(() => deps.simEnd(job));
}

/** Lance un scénario. Refusé s'il est mal assemblé ou si un autre tourne. */
/**
 * Lance un scénario. Refusé s'il est mal assemblé, ou si aucun emplacement n'est libre. `slots` : combien
 * d'emplacements ce joueur peut occuper (2 avec RoNote Elite, 1 sinon). Un emplacement est libre sans envoi
 * en cours ni en pause ; le même scénario ne tourne pas deux fois.
 */
export async function startJob(flow, deps, clock = Date.now, { test = false, confirm = false, slots = 1 } = {}) {
  if (!isRunnable(flow)) return { error: 'invalid', problems: validateFlow(flow) };
  const jobs = (await getJobs()).slice(0, Math.max(1, Math.min(SLOTS, slots)));
  if (jobs.some(j => isLive(j) && j.flowId === flow.id)) return { error: 'same' };
  const slot = jobs.findIndex(j => !isLive(j));
  if (slot < 0) return { error: 'busy' };
  const job = newJob(flow, compileFlow(flow), clock(), false, !!test, !!confirm && !test, slot);
  await saveJob(job);
  massTick(deps, clock, Math.random, slot).catch(() => {});
  return { ok: true, job };
}

export async function controlJob(action, deps, clock = Date.now, slot = 0) {
  const job = await locked(() => controlNow(action, deps, clock, slot));
  if (job?.status === 'running') massTick(deps, clock, Math.random, slot).catch(() => {});
  return job;
}

async function controlNow(action, deps, clock, slot = 0) {
  const job = await getJob(slot);
  if (!job) return null;
  if (action === 'stop' && job.status !== 'done') finish(job, 'stopped', 'user', clock());
  if (action === 'pause' && job.status === 'running') finish(job, 'paused', 'user', clock());
  // Mode confirmation : « Envoyer » valide le trade montré (il repart au tour suivant, recontrôlé) ; « Passer » saute ce joueur.
  if ((action === 'approve' || action === 'reject') && job.status === 'paused' && job.reason === 'confirm' && job.ask) {
    if (action === 'approve') job.approved = job.ask.sig;
    else {
      const { sig, items, ...e } = job.ask;
      log(job, { ...e, kind: 'skip', reason: 'refused' }, clock());
      job.stats.skipped++; job.stats.why ||= {}; job.stats.why.refused = (job.stats.why.refused || 0) + 1;
      if (job.queue[0]?.id === job.ask.uid) job.queue.shift();
    }
    job.ask = null;
    action = 'resume';
  }
  if (action === 'resume' && job.status === 'paused') { job.tsv = null; job.status = 'running'; job.reason = null; job.endedAt = null; job.streak = 0; job.pauseUntil = 0; }
  if (action === 'clear' && job.status !== 'running') { await B.storage.local.remove(jobKey(slot)); await safe(() => B.alarms.clear(alarmOf(slot))); return null; }
  job.ctl = (job.ctl || 0) + 1;            // un tour en cours le verra (tickOnce) et ne réécrira pas par-dessus
  await testEnded(job, deps);
  await saveJob(job);
  if (job.status !== 'running') await safe(() => B.alarms.clear(alarmOf(slot)));
  return job;
}

/**
 * Aperçu : le même chemin qu'un envoi, sans rien envoyer ni garder, sur les
 * `n` premières cibles qui donnent une offre (au plus 3n regardées, 25 s).
 */
export async function previewFlow(flow, deps, n = 5, clock = Date.now) {
  if (!isRunnable(flow)) return { error: 'invalid', problems: validateFlow(flow) };
  const job = newJob(flow, compileFlow(flow), clock(), true);
  const me = Number(await deps.me()) || 0;
  if (!me) return { error: 'not-logged' };
  if (!(await valuesOk(job, deps, clock()))) return { error: 'values' };
  const mine = await deps.myItems();
  const sentMap = await get(SENT, {});
  const pending = await pendingSet(deps);
  const t0 = clock();
  let offers = 0, looked = 0;
  while (offers < n && looked < n * 3 && clock() - t0 < 25_000) {
    let tgt;
    try { tgt = await nextTarget(job, deps, clock()); } catch (e) {
      log(job, { kind: 'error', msg: String(e?.message || e) }, clock());
      if (e?.status === 429) break;
      skipBroken(job); continue;
    }
    if (!tgt || tgt.wait) break;
    looked++;
    const r = await processTarget(job, tgt, { deps, mine, me, sentMap, pending, now: clock() });
    log(job, entryOf(tgt, r), clock());
    if (r.kind === 'offer') offers++;
    if (r.kind === 'limited') break;
  }
  return { ok: true, log: job.log.slice().reverse(), queued: job.queue.length, more: job.src.some(s => !s.done) };
}
