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
 *  Rien ne part sans le bouton « Lancer » de la page Mass send. Le job
 *  s'arrête seul : nombre de trades atteint, plus de cibles, ou Roblox qui
 *  freine (429 : pause de 10 min ; vérification en deux étapes : pause,
 *  le joueur reprend à la main). Cinq erreurs de suite le mettent en pause.
 *
 *  Le réseau passe par `deps`, fourni par le service worker : ce module ne
 *  sait ni lire un inventaire ni envoyer un trade, ce qui le rend testable.
 * ==========================================================================
 */
import { B, safe } from '../common/shim.js';
import { compileFlow, ensureGraph, isRunnable, pickDeals, pickProfiles, pickRecentOwners, planOffer, validateFlow } from '../common/mass.js';

export const ALARM = 'ronote:mass';
export const FLOWS = 'massFlows';
const JOB = 'massJob';
const SENT = 'massSent';
const LOG_CAP = 300;
const TICK_TARGETS = 6;
const TICK_BUDGET = 20_000;
const LIMIT_PAUSE = 10 * 60_000;
const ERRORS_MAX = 5;
const SENT_KEEP = 90 * 86400e3;
const FLOWS_MAX = 20;

const get = async (k, d) => (await B.storage.local.get(k))?.[k] ?? d;
const put = (k, v) => B.storage.local.set({ [k]: v });

/* ----------------------------- scénarios ----------------------------- */

/** Les scénarios gardés ; ceux d'avant la toile (sans liaisons) sont reliés au passage. */
export async function listFlows() { return (await get(FLOWS, [])).map(ensureGraph); }

export async function saveFlow(flow) {
  if (!flow?.id || !Array.isArray(flow.blocks)) throw new Error('scénario invalide');
  const list = (await listFlows()).filter(f => f.id !== flow.id);
  const g = ensureGraph(flow);
  const links = g.links.filter(l => l && typeof l.from === 'string' && typeof l.to === 'string').map(l => ({ from: l.from, to: l.to }));
  const clean = { id: String(flow.id), name: String(flow.name || 'Mass send').slice(0, 60), blocks: g.blocks, links, updatedAt: Date.now() };
  list.unshift(clean);
  await put(FLOWS, list.slice(0, FLOWS_MAX));
  return clean;
}

export async function deleteFlow(id) {
  await put(FLOWS, (await listFlows()).filter(f => f.id !== id));
}

/* -------------------------------- job -------------------------------- */

export async function getJob() { return get(JOB, null); }
const saveJob = (job) => put(JOB, job);

function log(job, entry, now) {
  job.log.unshift({ at: now, ...entry });
  if (job.log.length > LOG_CAP) job.log.length = LOG_CAP;
}

function newJob(flow, cfg, now, preview = false) {
  return {
    id: `j${now.toString(36)}`, flowId: flow.id, name: flow.name, cfg, preview,
    status: 'running', reason: null, startedAt: now, endedAt: null, nextAt: now, pauseUntil: 0,
    queue: [], seen: {}, src: cfg.targets.map(t => ({ ...t, at: 0, cursor: '', done: false })),
    stats: { sent: 0, skipped: 0, examined: 0, errors: 0 }, streak: 0, log: []
  };
}

/** La cible suivante ; remplit la file depuis les sources quand elle est vide. null : plus personne. */
export async function nextTarget(job, deps) {
  let guard = 0;
  while (!job.queue.length && guard++ < 5) {
    const s = job.src.find(x => !x.done);
    if (!s) return null;
    const add = (u, wanted, from) => {
      const id = Number(u?.id);
      if (!id || job.seen[id]) return;
      job.seen[id] = 1;
      job.queue.push({ id, name: String(u.name || ''), wanted, from });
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
      s.done = true;
      for (const u of pickProfiles(await deps.profiles(s.kind), s)) add(u, null, 'Profile discovery');
    } else if (s.source === 'deals') {
      s.done = true;
      for (const u of pickDeals(await deps.deals(s.since), s)) add(u, u.wanted.length ? u.wanted : null, 'Trade ads');
    } else if (s.source === 'list') {
      for (const u of s.users) add(u, null, 'liste');
      s.done = true;
    } else {
      for (const u of await deps.partners(s.days)) add(u, null, 'partenaires');
      s.done = true;
    }
  }
  return job.queue.shift() || null;
}

/** La source en cours a cassé : on passe son item (ou elle-même), pas tout l'envoi. */
function skipBroken(job) {
  const s = job.src.find(x => !x.done);
  if (s && (s.source === 'owners' || s.source === 'rolimons')) { s.at++; s.cursor = ''; if (s.at >= s.items.length) s.done = true; }
  else if (s) s.done = true;
}

const names = (list) => list.map(i => i.name || '?');

/**
 * Une cible : lire son inventaire, monter l'offre, l'envoyer (sauf aperçu).
 * Renvoie ce qui s'est passé : { kind: 'skip'|'offer'|'sent'|'challenge'|'limited'|'error', … }
 */
async function processTarget(job, tgt, ctx) {
  const { deps, mine, me, sentMap, now } = ctx;
  if (tgt.id === me) return { kind: 'skip', reason: 'self' };
  const last = sentMap[tgt.id];
  if (last && job.cfg.pace.skipDays && now - last < job.cfg.pace.skipDays * 86400e3) return { kind: 'skip', reason: 'recent' };
  let inv;
  try { inv = await deps.theirItems(tgt.id); } catch (e) {
    return e?.status === 429 ? { kind: 'limited', msg: String(e?.message || e) } : { kind: 'skip', reason: 'error', msg: String(e?.message || e) };
  }
  if (inv?.private) return { kind: 'skip', reason: 'private' };
  const plan = planOffer(mine, inv?.items || [], job.cfg, tgt.wanted);
  if (plan.skip) return { kind: 'skip', reason: plan.skip };
  if (job.preview) return { kind: 'offer', plan };
  const can = await safe(() => deps.canTrade(tgt.id), null);
  if (can === false) return { kind: 'skip', reason: 'cannot-trade' };
  const res = await deps.send({ partnerId: tgt.id, partner: tgt.name, plan });
  if (res?.ok) return { kind: 'sent', plan, tradeId: res.tradeId || null };
  if (res?.challenge || res?.twoStep) return { kind: 'challenge', plan };
  if (res?.status === 429 || /too many|429|trop de/i.test(String(res?.error || ''))) return { kind: 'limited', msg: String(res?.error || '429') };
  return { kind: 'error', plan, msg: String(res?.error || 'échec') };
}

function entryOf(tgt, r) {
  const base = { uid: tgt.id, name: tgt.name, from: tgt.from };
  if (r.plan && !r.plan.skip) {
    Object.assign(base, {
      give: names(r.plan.give), get: names(r.plan.get), giveValue: r.plan.giveValue, getValue: r.plan.getValue,
      margin: r.plan.margin, theirRap: r.plan.theirRap
    });
  }
  if (r.kind === 'skip') return { ...base, kind: 'skip', reason: r.reason };
  if (r.kind === 'sent') return { ...base, kind: 'sent', tradeId: r.tradeId };
  if (r.kind === 'offer') return { ...base, kind: 'offer' };
  return { ...base, kind: r.kind, msg: r.msg || null };
}

function finish(job, status, reason, now) {
  job.status = status; job.reason = reason || null; job.endedAt = now;
}

async function schedule(job, when) {
  await safe(() => B.alarms.clear(ALARM));
  if (job.status !== 'running') return;
  job.nextAt = when;
  await safe(() => B.alarms.create(ALARM, { when }));
}

let busy = null;

/** Un tour : appelé par l'alarme, et une fois tout de suite au lancement. */
export function massTick(deps, clock = Date.now, rnd = Math.random) {
  busy ||= tickOnce(deps, clock, rnd).finally(() => { busy = null; });
  return busy;
}

async function tickOnce(deps, clock, rnd) {
  const job = await getJob();
  if (!job || job.status !== 'running') return job;
  if (job.pauseUntil > clock()) { await schedule(job, job.pauseUntil); await saveJob(job); return job; }
  job.pauseUntil = 0;
  const me = Number(await deps.me()) || 0;
  if (!me) { finish(job, 'paused', 'not-logged', clock()); await saveJob(job); return job; }
  let mine;
  try { mine = await deps.myItems(); } catch (e) {
    log(job, { kind: 'error', msg: String(e?.message || e) }, clock());
    await schedule(job, clock() + 60_000); await saveJob(job); return job;
  }
  const sentMap = await get(SENT, {});
  const t0 = clock();
  let sent = false, examined = 0;
  while (!sent && examined < TICK_TARGETS && clock() - t0 < TICK_BUDGET && job.status === 'running') {
    let tgt;
    try { tgt = await nextTarget(job, deps); } catch (e) {
      if (e?.status === 429) { job.pauseUntil = clock() + LIMIT_PAUSE; log(job, { kind: 'limited', msg: 'liste des cibles' }, clock()); break; }
      skipBroken(job);
      log(job, { kind: 'error', msg: String(e?.message || e) }, clock());
      continue;
    }
    if (!tgt) { finish(job, 'done', 'no-targets', clock()); break; }
    examined++; job.stats.examined++;
    const r = await processTarget(job, tgt, { deps, mine, me, sentMap, now: clock() });
    log(job, entryOf(tgt, r), clock());
    if (r.kind === 'skip') { job.stats.skipped++; continue; }
    if (r.kind === 'sent') {
      sent = true; job.stats.sent++; job.streak = 0; sentMap[tgt.id] = clock();
      if (job.stats.sent >= job.cfg.pace.maxTrades) finish(job, 'done', 'max', clock());
      continue;
    }
    if (r.kind === 'challenge') { job.queue.unshift(tgt); finish(job, 'paused', '2sv', clock()); break; }
    if (r.kind === 'limited') { job.queue.unshift(tgt); job.pauseUntil = clock() + LIMIT_PAUSE; break; }
    job.stats.errors++; job.streak++;
    if (job.streak >= ERRORS_MAX) { finish(job, 'paused', 'errors', clock()); break; }
  }
  for (const [k, v] of Object.entries(sentMap)) if (clock() - v > SENT_KEEP) delete sentMap[k];
  if (sent) await put(SENT, sentMap);
  const delay = job.cfg.pace.delay * 1000 * (0.8 + 0.4 * rnd());
  await schedule(job, job.pauseUntil || clock() + (sent ? delay : 30_000));
  await saveJob(job);
  return job;
}

/** Lance un scénario. Refusé s'il est mal assemblé ou si un autre tourne. */
export async function startJob(flow, deps, clock = Date.now) {
  if (!isRunnable(flow)) return { error: 'invalid', problems: validateFlow(flow) };
  const cur = await getJob();
  if (cur && cur.status === 'running') return { error: 'busy' };
  const job = newJob(flow, compileFlow(flow), clock());
  await saveJob(job);
  massTick(deps, clock).catch(() => {});
  return { ok: true, job };
}

export async function controlJob(action, deps, clock = Date.now) {
  const job = await getJob();
  if (!job) return null;
  if (action === 'stop' && job.status !== 'done') finish(job, 'stopped', 'user', clock());
  if (action === 'pause' && job.status === 'running') finish(job, 'paused', 'user', clock());
  if (action === 'resume' && job.status === 'paused') { job.status = 'running'; job.reason = null; job.endedAt = null; job.streak = 0; job.pauseUntil = 0; }
  if (action === 'clear' && job.status !== 'running') { await B.storage.local.remove(JOB); await safe(() => B.alarms.clear(ALARM)); return null; }
  await saveJob(job);
  if (job.status === 'running') massTick(deps, clock).catch(() => {});
  else await safe(() => B.alarms.clear(ALARM));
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
  const mine = await deps.myItems();
  const sentMap = await get(SENT, {});
  const t0 = clock();
  let offers = 0, looked = 0;
  while (offers < n && looked < n * 3 && clock() - t0 < 25_000) {
    let tgt;
    try { tgt = await nextTarget(job, deps); } catch (e) {
      log(job, { kind: 'error', msg: String(e?.message || e) }, clock());
      if (e?.status === 429) break;
      skipBroken(job); continue;
    }
    if (!tgt) break;
    looked++;
    const r = await processTarget(job, tgt, { deps, mine, me, sentMap, now: clock() });
    log(job, entryOf(tgt, r), clock());
    if (r.kind === 'offer') offers++;
    if (r.kind === 'limited') break;
  }
  return { ok: true, log: job.log.slice().reverse(), queued: job.queue.length, more: job.src.some(s => !s.done) };
}
