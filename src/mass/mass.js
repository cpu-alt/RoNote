/**
 * ==========================================================================
 *  RoNote : la page Mass send (4 déc.)
 * --------------------------------------------------------------------------
 *  Un scénario = une chaîne de blocs (common/mass.js). Cette page la dessine,
 *  laisse ajouter, déplacer, régler et retirer des blocs, montre en direct
 *  ce qui cloche dans l'assemblage, et pilote l'envoi (background/mass.js) :
 *  aperçu, lancement, pause, reprise, arrêt, journal.
 *  Chaque modification est enregistrée toute seule (0,6 s après).
 * ==========================================================================
 */
import { B } from '../common/shim.js';
import { t } from '../common/i18n.js';
import { ic, fillIcons } from '../common/icons.js';
import { $, ask, applyLang, onStoredChange } from '../common/ui.js';
import { fmtNum, escapeHtml as esc } from '../common/utils.js';
import {
  BLOCKS, STAGES, STRATEGIES, BASES, DEMANDS, TEMPLATES, MAX_SIDE, MIN_DELAY, MAX_TRADES, SKIP_LABEL,
  newBlock, starterFlow, fromTemplate, validateFlow, isRunnable, autoArrange
} from '../common/mass.js';

const S = { flows: [], flow: null, sel: null, me: null, meName: '', job: null, mine: null, mineErr: null, insertAt: null };

const send = (op, extra = {}) => ask({ type: 'ronote:mass', op, ...extra });
const tt = (s, v) => t(s, v);
const blockTitle = (type) => tt(BLOCKS[type]?.title || type);
const problems = () => validateFlow(S.flow).map(p => ({ ...p, text: tt(p.msg, translateVars(p.vars)) }));
const translateVars = (v) => v && Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'string' ? tt(x) : x]));
const thumb = (url) => url ? `<img src="${esc(url)}" alt="" loading="lazy">` : '<span class="ph"></span>';

/* ------------------------------ enregistrement ------------------------------ */
let saveTimer = null;
function touch() {
  $('#saved').textContent = tt('Modifications…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const r = await send('save', { flow: S.flow });
    if (r?.flows) { S.flows = r.flows; renderSide(); $('#saved').textContent = tt('Enregistré'); }
    else $('#saved').textContent = tt("Pas enregistré : l'extension n'a pas répondu");
  }, 600);
  renderCanvas(); renderSide(); renderButtons();
}

/* --------------------------------- résumés --------------------------------- */
function summary(b) {
  switch (b.type) {
    case 'account': return S.me ? tt('{name} · {n} items échangeables', { name: S.meName || S.me, n: S.mine ? S.mine.filter(i => !i.onHold).length : '…' }) : tt('Pas connecté à Roblox');
    case 'give': {
      const n = (b.items || []).length;
      if (!n) return tt('Aucun item choisi');
      const v = fmtNum((b.items || []).reduce((s, i) => s + (Number(i.value) || 0), 0));
      return b.mode === 'fixed' ? tt('Lot fixe : {names}', { names: b.items.map(i => i.name).join(', ') })
        : tt(n > 1 ? 'Réserve de {n} items ({v}) · jusqu’à {max} par trade' : 'Réserve d’un item ({v}) · jusqu’à {max} par trade', { n, v, max: b.max });
    }
    case 'owners': return (b.items || []).length ? b.items.map(i => i.name).join(', ') : tt('Aucun item choisi');
    case 'list': return (b.users || []).length ? tt('{n} joueurs', { n: b.users.length }) : tt('Aucun joueur');
    case 'partners': return tt('Ces {n} derniers jours', { n: b.days });
    case 'strategy': return tt(STRATEGIES[b.kind]?.[0] || 'Standard');
    case 'basis': return tt(BASES[b.kind] || 'Value');
    case 'request': return b.mode === 'owned' ? tt("L'item qu'il possède") : tt('Le meilleur de son inventaire · jusqu’à {max}', { max: b.max });
    case 'margin': return tt('Profit de {min} % à {max} %', { min: b.min, max: b.max });
    case 'demand': return tt('Au moins « {d} »', { d: tt(DEMANDS[b.min] || '') });
    case 'range': return b.max ? tt('De {a} à {b}', { a: fmtNum(b.min), b: fmtNum(b.max) }) : tt('À partir de {a}', { a: fmtNum(b.min) });
    case 'exclude': {
      const l = [b.projected && tt('projecteds'), b.rare && tt('rares'), b.falling && tt('en baisse')].filter(Boolean);
      return l.length ? tt('Jamais : {l}', { l: l.join(', ') }) : tt('Rien d’exclu');
    }
    case 'pace': return tt('Un trade toutes les {d} s · {m} au plus · relance après {k} j', { d: b.delay, m: b.maxTrades, k: b.skipDays });
    default: return '';
  }
}

/* ---------------------------------- côté ---------------------------------- */
function renderSide() {
  const fl = $('#flows');
  fl.innerHTML = S.flows.length ? S.flows.map(f => `
    <div class="flow${f.id === S.flow?.id ? ' on' : ''}" data-id="${esc(f.id)}" role="button" tabindex="0">
      ${ic('send')}<span class="t">${esc(f.id === S.flow?.id ? S.flow.name : f.name)}</span>
      <button class="mini del" data-del="${esc(f.id)}" title="${esc(tt('Supprimer'))}">${ic('x')}</button>
    </div>`).join('') : `<div class="empty">${esc(tt('Aucun scénario enregistré'))}</div>`;
  $('#tpls').innerHTML = Object.entries(TEMPLATES).map(([k, v]) =>
    `<button class="tpl" data-tpl="${k}"><b>${esc(tt(v.name))}</b><small>${esc(tt(v.hint))}</small></button>`).join('');
}

function openFlow(flow) {
  S.flow = structuredClone(flow);
  S.sel = S.flow.blocks[0]?.id || null;
  $('#flow-name').value = S.flow.name;
  renderAll();
}

/* --------------------------------- chaîne --------------------------------- */
function renderCanvas() {
  const probs = problems();
  const byBlock = new Map();
  for (const p of probs) if (p.block) (byBlock.get(p.block) || byBlock.set(p.block, []).get(p.block)).push(p);
  let html = '<div class="chain">';
  let prevStage = -1;
  S.flow.blocks.forEach((b, i) => {
    const def = BLOCKS[b.type];
    if (!def) return;
    if (i > 0) html += link(i, def.stage < prevStage);
    if (def.stage !== prevStage) html += `<div class="stage-l s${def.stage}">${esc(tt(STAGES[def.stage]))}</div>`;
    const ps = byBlock.get(b.id) || [];
    const e = ps.find(p => p.level === 'error'), w = ps.find(p => p.level === 'warn');
    html += `
      <div class="node s${def.stage}${b.id === S.sel ? ' on' : ''}${e ? ' err' : w ? ' warn' : ''}" data-node="${esc(b.id)}" tabindex="0">
        <span class="ico">${ic(def.icon)}</span>
        <div style="min-width:0">
          <div class="tt">${esc(tt(def.title))}${def.required ? `<span class="req">${esc(tt('requis'))}</span>` : ''}</div>
          <div class="sm">${esc(summary(b))}</div>
          ${e ? `<div class="pb">${esc(e.text)}</div>` : w ? `<div class="pb w">${esc(w.text)}</div>` : ''}
        </div>
        <div class="tools">
          <button class="mini" data-up="${i}" title="${esc(tt('Monter'))}" ${i === 0 ? 'disabled' : ''}>${ic('chevron', 'flip')}</button>
          <button class="mini" data-down="${i}" title="${esc(tt('Descendre'))}" ${i === S.flow.blocks.length - 1 ? 'disabled' : ''}>${ic('chevron')}</button>
          <button class="mini" data-rm="${i}" title="${esc(tt('Retirer'))}" ${b.type === 'account' ? 'disabled' : ''}>${ic('x')}</button>
        </div>
      </div>`;
    prevStage = Math.max(prevStage, def.stage);
  });
  html += link(S.flow.blocks.length, false, true);
  html += `<div class="chain-end"><button class="btn ghost" data-add="${S.flow.blocks.length}">${ic('plus')}<span>${esc(tt('Ajouter un bloc'))}</span></button></div></div>`;
  const general = probs.filter(p => !p.block);
  const all = probs.filter(p => p.level === 'error' || p.level === 'warn');
  html += all.length
    ? `<div class="problems"><h4>${esc(tt('À régler avant de lancer'))}</h4><ul>${(general.length ? general : all).map(p =>
      `<li class="${p.level === 'error' ? 'e' : 'w'}">${esc(p.text)}</li>`).join('')}</ul></div>`
    : `<div class="problems ok">${ic('check')} ${esc(tt('La chaîne est bien assemblée : tu peux faire un aperçu, puis lancer.'))}</div>`;
  $('#canvas').innerHTML = html;
  $('#canvas').querySelectorAll('.flip').forEach(s => { s.style.transform = 'rotate(180deg)'; });
}
const link = (at, bad, last = false) =>
  `<div class="link${bad ? ' bad' : ''}${last ? ' last' : ''}"><button class="add" data-add="${at}" title="${esc(tt('Insérer un bloc ici'))}">${ic('plus')}</button></div>`;

/* --------------------------------- palette --------------------------------- */
function openPalette(at) {
  S.insertAt = at;
  const has = new Set(S.flow.blocks.map(b => b.type));
  const groups = STAGES.map((name, stage) => {
    const list = Object.entries(BLOCKS).filter(([, d]) => d.stage === stage && stage > 0);
    if (!list.length) return '';
    return `<div class="pal-g s${stage}"><h5>${esc(tt(name))}</h5><div class="pal-l">${list.map(([type, d]) => `
      <button class="pal-b s${stage}" data-type="${type}" ${d.single && has.has(type) ? 'disabled' : ''}>
        <span class="ico">${ic(d.icon)}</span><span><b>${esc(tt(d.title))}</b><small>${esc(tt(d.hint))}</small></span></button>`).join('')}</div></div>`;
  }).join('');
  $('#pal').innerHTML = groups;
  $('#palette').hidden = false;
}

function insertBlock(type) {
  const b = newBlock(type);
  S.flow.blocks.splice(S.insertAt ?? S.flow.blocks.length, 0, b);
  S.sel = b.id;
  $('#palette').hidden = true;
  touch(); renderInspector();
}

/* -------------------------------- inspecteur -------------------------------- */
const block = () => S.flow.blocks.find(b => b.id === S.sel);
const numField = (key, label, val, { min, max, step = 1, unit = '', help = '' } = {}) => `
  <div class="field"><label for="f-${key}">${esc(label)}</label>
    <div class="unit"><input class="inp" type="number" id="f-${key}" data-k="${key}" value="${esc(val)}"
      ${min != null ? `min="${min}"` : ''} ${max != null ? `max="${max}"` : ''} step="${step}">${unit ? `<span>${esc(unit)}</span>` : ''}</div>
    ${help ? `<small>${esc(help)}</small>` : ''}</div>`;
const seg = (key, val, opts) => `<div class="seg">${opts.map(([v, l]) =>
  `<button data-seg="${key}" data-v="${esc(v)}" class="${String(val) === String(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;

function renderInspector() {
  const b = block();
  const el = $('#inspector');
  if (!b) { el.innerHTML = `<p class="muted">${esc(tt('Choisis un bloc pour le régler.'))}</p>`; return; }
  const def = BLOCKS[b.type];
  let body = '';
  switch (b.type) {
    case 'account':
      body = S.me
        ? `<p>${esc(tt('Connecté en tant que'))} <b>${esc(S.meName || String(S.me))}</b>.</p>
           <p class="muted">${esc(tt("Les trades partent de ce compte, depuis ta session Roblox. Pour en changer, connecte-toi à un autre compte sur roblox.com."))}</p>`
        : `<p class="err-t">${esc(tt('Connecte-toi sur roblox.com, puis recharge cette page.'))}</p>`;
      break;
    case 'give': {
      const chosen = new Set((b.items || []).map(i => String(i.uaid)));
      body = `<div class="field"><span class="lab">${esc(tt('Mode'))}</span>${seg('mode', b.mode, [['pool', tt('Réserve')], ['fixed', tt('Lot fixe')]])}
          <small>${esc(b.mode === 'fixed' ? tt('Ces items partent ensemble dans chaque trade (4 au plus).') : tt('RoNote choisit dans la réserve la combinaison qui tombe dans ta fourchette de profit.'))}</small></div>
        ${b.mode === 'fixed' ? '' : numField('max', tt('Items donnés par trade, au plus'), b.max, { min: 1, max: MAX_SIDE })}
        <div class="field"><span class="lab">${esc(tt('Tes items'))}</span>
          <input class="inp" id="give-q" placeholder="${esc(tt('Filtrer par nom'))}" autocomplete="off">
          <div class="items" id="give-items" style="margin-top:8px">${S.mine ? '' : `<p class="muted">${esc(S.mineErr || tt('Chargement de ton inventaire…'))}</p>`}</div>
          <div class="sel-sum"><span id="give-sum"></span><button class="mini" id="give-clear" title="${esc(tt('Tout désélectionner'))}">${ic('x')}</button></div></div>`;
      el.innerHTML = head(def) + body;
      fillGive(chosen);
      return;
    }
    case 'owners':
      body = `<div class="field"><label for="cat-q">${esc(tt('Chercher un item'))}</label>
          <input class="inp" id="cat-q" placeholder="${esc(tt('Nom, acronyme ou ID'))}" autocomplete="off">
          <div class="hits" id="cat-hits"></div>
          <div class="chips">${(b.items || []).map((i, n) => `<span class="chip">${i.thumb ? `<img src="${esc(i.thumb)}" alt="">` : ''}${esc(i.name)}<button data-rmi="${n}" title="${esc(tt('Retirer'))}">${ic('x')}</button></span>`).join('')}</div>
          <small>${esc(tt('Seuls les inventaires publics donnent leur propriétaire. Les visages (bundles) ne se listent pas.'))}</small></div>`;
      break;
    case 'list':
      body = `<div class="field"><label for="user-q">${esc(tt('Ajouter un joueur'))}</label>
          <div style="display:flex;gap:6px"><input class="inp" id="user-q" placeholder="${esc(tt('Pseudo ou ID Roblox'))}" autocomplete="off">
          <button class="btn" id="user-add">${esc(tt('Ajouter'))}</button></div><div id="user-err" class="err-t"></div>
          <div class="chips">${(b.users || []).map((u, n) => `<span class="chip">${esc(u.name || String(u.id))}<button data-rmu="${n}" title="${esc(tt('Retirer'))}">${ic('x')}</button></span>`).join('')}</div></div>`;
      break;
    case 'partners':
      body = numField('days', tt('Joueurs tradés ces derniers jours'), b.days, { min: 1, max: 365, unit: tt('j') });
      break;
    case 'strategy':
      body = `<div class="opts">${Object.entries(STRATEGIES).map(([k, [n, h]]) =>
        `<button class="opt${b.kind === k ? ' on' : ''}" data-seg="kind" data-v="${k}"><span><b>${esc(tt(n))}</b><small>${esc(tt(h))}</small></span></button>`).join('')}</div>`;
      break;
    case 'basis':
      body = `<div class="field">${seg('kind', b.kind, Object.entries(BASES).map(([k, v]) => [k, tt(v)]))}
        <small>${esc(tt('« Value et RAP » : la marge doit tenir sur les deux chiffres à la fois.'))}</small></div>`;
      break;
    case 'request':
      body = `<div class="opts">
          <button class="opt${b.mode === 'best' ? ' on' : ''}" data-seg="mode" data-v="best"><span><b>${esc(tt('Le meilleur de son inventaire'))}</b><small>${esc(tt('RoNote choisit chez lui ce qui passe tes règles.'))}</small></span></button>
          <button class="opt${b.mode === 'owned' ? ' on' : ''}" data-seg="mode" data-v="owned"><span><b>${esc(tt("L'item qu'il possède"))}</b><small>${esc(tt('Seulement l’item du bloc « Propriétaires ».'))}</small></span></button></div>
        <div style="margin-top:14px">${numField('max', tt('Items demandés par trade, au plus'), b.max, { min: 1, max: MAX_SIDE })}</div>`;
      break;
    case 'margin': {
      const proj = S.flow.blocks.some(x => x.type === 'strategy' && x.kind === 'projected');
      body = `<div class="duo">${numField('min', tt('Profit minimum'), b.min, { min: -89, max: 500, unit: '%' })}${numField('max', tt('Profit maximum'), b.max, { min: -89, max: 500, unit: '%' })}</div>
        <p class="muted">${esc(tt('Un minimum négatif = une perte maximale acceptée (ex. −10 % pour un item très demandé). Au-delà du maximum, le joueur refuse presque toujours.'))}</p>
        ${proj ? numField('theirMin', tt('Gain du joueur au RAP, au moins'), b.theirMin, { min: -50, max: 200, unit: '%', help: tt('Projected mass : ce que le joueur voit en lisant le RAP.') }) : ''}`;
      break;
    }
    case 'demand':
      body = `<div class="field"><label for="f-min">${esc(tt('Demande minimale'))}</label><select class="inp" id="f-min" data-k="min">${DEMANDS.map((d, n) =>
        `<option value="${n}" ${n === Number(b.min) ? 'selected' : ''}>${esc(tt(d))}</option>`).join('')}</select></div>`;
      break;
    case 'range':
      body = `<div class="duo">${numField('min', tt('Valeur minimale'), b.min, { min: 0, step: 100 })}${numField('max', tt('Valeur maximale'), b.max, { min: 0, step: 100, help: tt('0 = sans limite') })}</div>`;
      break;
    case 'exclude':
      body = [['projected', tt('Les projecteds')], ['rare', tt('Les rares')], ['falling', tt('Les items en baisse')]].map(([k, l]) =>
        `<label class="check"><input type="checkbox" data-chk="${k}" ${b[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('');
      break;
    case 'pace':
      body = numField('delay', tt('Délai entre deux trades'), b.delay, { min: MIN_DELAY, max: 3600, unit: 's', help: tt('30 s au moins. Le délai varie de ±20 % pour ne pas tomber pile.') })
        + numField('maxTrades', tt('Trades par lancement, au plus'), b.maxTrades, { min: 1, max: MAX_TRADES })
        + numField('skipDays', tt('Ne pas relancer un joueur avant'), b.skipDays, { min: 0, max: 90, unit: tt('j'), help: tt('0 = relancer sans attendre') });
      break;
  }
  el.innerHTML = head(def) + body;
}
const head = (def) => `<div class="insp-h s${def.stage}"><span class="ico">${ic(def.icon)}</span><b>${esc(tt(def.title))}</b></div>
  <p class="insp-hint">${esc(tt(def.hint))}</p>`;

function fillGive(chosen) {
  const box = $('#give-items');
  if (!box || !S.mine) return;
  const q = ($('#give-q')?.value || '').trim().toLowerCase();
  const list = S.mine.filter(i => !q || i.name.toLowerCase().includes(q) || String(i.acronym || '').toLowerCase() === q);
  box.innerHTML = list.length ? list.map(i => `
    <button class="it${chosen.has(i.uaid) ? ' on' : ''}${i.onHold || i.unknown ? ' off' : ''}" data-uaid="${esc(i.uaid)}" ${i.onHold || i.unknown ? 'disabled' : ''}
      title="${esc(i.name)}${i.serial ? ' #' + i.serial : ''}">
      ${thumb(i.thumb)}${i.onHold ? `<span class="tag hold">${esc(tt('hold'))}</span>` : i.projected ? '<span class="tag">P</span>' : ''}
      <span class="tick">${ic('check')}</span>
      <div class="n">${esc(i.name)}</div><div class="v num">${fmtNum(i.value)}${i.rap && i.rap !== i.value ? ` · ${esc(tt('RAP'))} ${fmtNum(i.rap)}` : ''}</div>
    </button>`).join('') : `<p class="muted">${esc(tt('Aucun item'))}</p>`;
  const b = block();
  const tot = (b.items || []).reduce((s, i) => s + (Number(i.value) || 0), 0);
  $('#give-sum').textContent = tt('{n} choisis · {v}', { n: (b.items || []).length, v: fmtNum(tot) });
}

/* ---------------------------------- envoi ---------------------------------- */
const STATUS = { running: 'Envoi en cours', paused: 'En pause', done: 'Terminé', stopped: 'Arrêté' };
const WHY = {
  '2sv': 'Roblox demande une vérification en deux étapes : envoie un trade à la main sur roblox.com, puis reprends.',
  errors: 'Cinq erreurs de suite : regarde le journal, puis reprends.',
  'not-logged': 'Pas connecté à Roblox.',
  'no-targets': 'Plus personne à contacter.',
  max: 'Nombre de trades atteint.',
  user: ''
};

function logRow(e) {
  const when = new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const who = e.uid ? `<a href="https://www.roblox.com/users/${Number(e.uid)}/profile" target="_blank" rel="noopener">${esc(e.name || String(e.uid))}</a>` : '';
  const what = e.give ? `<span class="items-l">${esc(e.give.join(', '))}</span> → ${esc(e.get.join(', '))}` : '';
  const m = Number.isFinite(e.margin) ? `<span class="${e.margin >= 0 ? 'up' : 'down'} num">${e.margin > 0 ? '+' : ''}${e.margin} %</span>` : '';
  const kind = { sent: tt('envoyé'), skip: tt('sauté'), error: tt('erreur'), challenge: tt('2 étapes'), limited: tt('freiné'), offer: tt('offre') }[e.kind] || e.kind;
  const why = e.kind === 'skip' ? tt(SKIP_LABEL[e.reason] || e.reason || '') : e.msg ? esc(e.msg) : e.tradeId ? `#${Number(e.tradeId)}` : '';
  return `<tr><td class="num">${when}</td><td>${who}</td><td>${what}</td><td>${m}</td><td class="k-${esc(e.kind)}">${esc(kind)} <span class="muted">${esc(why)}</span></td></tr>`;
}

function renderRun() {
  const el = $('#run');
  const j = S.job;
  if (!j) { el.hidden = true; return; }
  el.hidden = false;
  const max = j.cfg?.pace?.maxTrades || 1;
  const wait = j.status === 'running' ? Math.max(0, Math.round(((j.pauseUntil || j.nextAt || 0) - Date.now()) / 1000)) : 0;
  el.innerHTML = `
    <div class="run-top">
      <span class="run-st ${esc(j.status)}">${esc(tt(STATUS[j.status] || j.status))} · ${esc(j.name || '')}</span>
      <span class="kv">${esc(tt('Trades envoyés'))} <b>${j.stats.sent}/${max}</b></span>
      <span class="bar-p"><i style="width:${Math.min(100, (j.stats.sent / max) * 100)}%"></i></span>
      <span class="kv">${esc(tt('Regardés'))} <b>${j.stats.examined}</b></span>
      <span class="kv">${esc(tt('Sautés'))} <b>${j.stats.skipped}</b></span>
      ${j.status === 'running' ? `<span class="kv" id="run-wait">${esc(j.pauseUntil ? tt('Roblox freine : reprise dans {s} s', { s: wait }) : tt('Prochain dans {s} s', { s: wait }))}</span>` : ''}
      <span class="grow"></span>
      ${j.status === 'running' ? `<button class="btn" data-ctl="pause">${ic('pause')}<span>${esc(tt('Pause'))}</span></button>` : ''}
      ${j.status === 'paused' ? `<button class="btn" data-ctl="resume">${ic('play')}<span>${esc(tt('Reprendre'))}</span></button>` : ''}
      ${j.status === 'running' || j.status === 'paused' ? `<button class="btn danger" data-ctl="stop">${ic('x')}<span>${esc(tt('Arrêter'))}</span></button>`
        : `<button class="btn ghost" data-ctl="clear">${esc(tt('Effacer'))}</button>`}
    </div>
    ${WHY[j.reason] ? `<div class="run-why">${esc(tt(WHY[j.reason]))}</div>` : ''}
    <div class="log">${j.log.length ? `<table><tr><th>${esc(tt('Heure'))}</th><th>${esc(tt('Joueur'))}</th><th>${esc(tt('Tu donnes → tu reçois'))}</th><th>${esc(tt('Marge'))}</th><th>${esc(tt('Résultat'))}</th></tr>
      ${j.log.slice(0, 120).map(logRow).join('')}</table>` : `<p class="muted" style="padding:8px 10px">${esc(tt('Premier tour en cours…'))}</p>`}</div>`;
}

function renderButtons() {
  const running = S.job?.status === 'running' || S.job?.status === 'paused';
  $('#start').disabled = !isRunnable(S.flow) || running || !S.me;
  $('#preview').disabled = !isRunnable(S.flow) || !S.me;
  $('#start').title = running ? tt('Un envoi tourne déjà') : !S.me ? tt('Pas connecté à Roblox') : isRunnable(S.flow) ? '' : tt('Règle d’abord ce qui est signalé');
}

function renderAll() { renderSide(); renderCanvas(); renderInspector(); renderRun(); renderButtons(); }

/* --------------------------------- aperçu --------------------------------- */
async function preview() {
  const box = $('#pv-body');
  box.innerHTML = `<p class="muted">${esc(tt('RoNote lit les premières cibles et monte les offres, sans rien envoyer…'))}</p>`;
  $('#preview-sheet').hidden = false;
  const r = await send('preview', { flow: S.flow });
  if (!r || r.error) { box.innerHTML = `<p class="err-t">${esc(r?.error === 'not-logged' ? tt('Pas connecté à Roblox.') : tt("L'aperçu a échoué : {e}", { e: r?.error || tt("pas de réponse") }))}</p>`; return; }
  const offers = r.log.filter(e => e.kind === 'offer').length;
  box.innerHTML = `<p class="pv-sum">${esc(tt('{o} offres sur {n} joueurs regardés.', { o: offers, n: r.log.filter(e => e.uid).length }))}
      ${r.more || r.queued ? esc(tt('Il reste d’autres cibles.')) : ''}</p>
    <div class="log" style="max-height:60vh"><table><tr><th>${esc(tt('Heure'))}</th><th>${esc(tt('Joueur'))}</th><th>${esc(tt('Tu donnes → tu reçois'))}</th><th>${esc(tt('Marge'))}</th><th>${esc(tt('Résultat'))}</th></tr>
    ${r.log.map(logRow).join('')}</table></div>`;
}

/* -------------------------------- événements -------------------------------- */
function bind() {
  $('#new-flow').addEventListener('click', () => { openFlow(starterFlow(tt('Mon mass send'))); touch(); });
  $('#flows').addEventListener('click', async (ev) => {
    const del = ev.target.closest('[data-del]');
    if (del) {
      ev.stopPropagation();
      if (!confirm(tt('Supprimer ce scénario ?'))) return;
      const r = await send('delete', { id: del.dataset.del });
      S.flows = r?.flows || S.flows.filter(f => f.id !== del.dataset.del);
      if (S.flow?.id === del.dataset.del) openFlow(S.flows[0] || starterFlow(tt('Mon mass send')));
      renderSide(); return;
    }
    const f = ev.target.closest('[data-id]');
    if (f) openFlow(S.flows.find(x => x.id === f.dataset.id));
  });
  $('#tpls').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-tpl]');
    if (!b) return;
    const f = fromTemplate(b.dataset.tpl);
    f.name = tt(f.name);
    openFlow(f); touch();
  });
  $('#flow-name').addEventListener('input', (ev) => { S.flow.name = ev.target.value.trim() || tt('Mon mass send'); touch(); });
  $('#arrange').addEventListener('click', () => { S.flow = autoArrange(S.flow); touch(); });
  $('#preview').addEventListener('click', preview);
  $('#start').addEventListener('click', async () => {
    const n = S.flow.blocks.find(b => b.type === 'pace')?.maxTrades ?? 25;
    if (!confirm(tt('Lancer l’envoi ? Jusqu’à {n} trades partiront de ton compte, un par un.', { n }))) return;
    clearTimeout(saveTimer); await send('save', { flow: S.flow });
    const r = await send('start', { flow: S.flow });
    if (r?.error === 'busy') alert(tt('Un envoi tourne déjà.'));
    else if (r?.error) alert(tt('Impossible de lancer : {e}', { e: r.error }));
    if (r?.job) { S.job = r.job; renderRun(); renderButtons(); }
  });
  $('#run').addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-ctl]');
    if (!b) return;
    if (b.dataset.ctl === 'stop' && !confirm(tt('Arrêter l’envoi ?'))) return;
    const r = await send('control', { action: b.dataset.ctl });
    S.job = r?.job ?? null; renderRun(); renderButtons();
  });

  $('#canvas').addEventListener('click', (ev) => {
    const add = ev.target.closest('[data-add]');
    if (add) { openPalette(Number(add.dataset.add)); return; }
    const mv = ev.target.closest('[data-up],[data-down]');
    if (mv) {
      const i = Number(mv.dataset.up ?? mv.dataset.down), j = mv.dataset.up != null ? i - 1 : i + 1;
      const bl = S.flow.blocks; [bl[i], bl[j]] = [bl[j], bl[i]]; touch(); return;
    }
    const rm = ev.target.closest('[data-rm]');
    if (rm) {
      const [gone] = S.flow.blocks.splice(Number(rm.dataset.rm), 1);
      if (gone?.id === S.sel) S.sel = S.flow.blocks[0]?.id || null;
      touch(); renderInspector(); return;
    }
    const node = ev.target.closest('[data-node]');
    if (node) { S.sel = node.dataset.node; renderCanvas(); renderInspector(); }
  });

  for (const id of ['#palette', '#preview-sheet']) {
    $(id).addEventListener('click', (ev) => { if (ev.target === ev.currentTarget || ev.target.closest('[data-close]')) $(id).hidden = true; });
  }
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { $('#palette').hidden = true; $('#preview-sheet').hidden = true; } });
  $('#pal').addEventListener('click', (ev) => { const b = ev.target.closest('[data-type]'); if (b && !b.disabled) insertBlock(b.dataset.type); });

  const insp = $('#inspector');
  insp.addEventListener('input', (ev) => {
    const b = block();
    if (!b) return;
    const k = ev.target.dataset.k;
    if (k) { b[k] = ev.target.type === 'number' || ev.target.tagName === 'SELECT' ? Number(ev.target.value) : ev.target.value; touch(); }
    if (ev.target.id === 'give-q') fillGive(new Set((b.items || []).map(i => String(i.uaid))));
    if (ev.target.id === 'cat-q') searchCatalog(ev.target.value);
  });
  insp.addEventListener('change', (ev) => {
    const b = block(); const k = ev.target.dataset.chk;
    if (b && k) { b[k] = ev.target.checked; touch(); }
  });
  insp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'user-q') addUser(); });
  insp.addEventListener('click', (ev) => {
    const b = block();
    if (!b) return;
    const s = ev.target.closest('[data-seg]');
    if (s) { b[s.dataset.seg] = s.dataset.v; touch(); renderInspector(); return; }
    const it = ev.target.closest('[data-uaid]');
    if (it && !it.disabled) {
      const u = it.dataset.uaid;
      const has = (b.items || []).some(i => String(i.uaid) === u);
      if (has) b.items = b.items.filter(i => String(i.uaid) !== u);
      else if (b.mode === 'fixed' && (b.items || []).length >= MAX_SIDE) return;
      else {
        const i = S.mine.find(x => x.uaid === u);
        b.items = [...(b.items || []), { uaid: i.uaid, name: i.name, assetId: i.assetId, bundleId: i.bundleId, value: i.value, rap: i.rap, projected: i.projected, thumb: i.thumb }];
      }
      touch(); fillGive(new Set(b.items.map(x => String(x.uaid)))); return;
    }
    if (ev.target.closest('#give-clear')) { b.items = []; touch(); fillGive(new Set()); return; }
    const hit = ev.target.closest('[data-cat]');
    if (hit) {
      const i = JSON.parse(hit.dataset.cat);
      if (!(b.items || []).some(x => x.id === i.id)) b.items = [...(b.items || []), i];
      touch(); renderInspector(); return;
    }
    const rmi = ev.target.closest('[data-rmi]');
    if (rmi) { b.items.splice(Number(rmi.dataset.rmi), 1); touch(); renderInspector(); return; }
    const rmu = ev.target.closest('[data-rmu]');
    if (rmu) { b.users.splice(Number(rmu.dataset.rmu), 1); touch(); renderInspector(); return; }
    if (ev.target.closest('#user-add')) addUser();
  });
}

let catTimer = null;
function searchCatalog(q) {
  clearTimeout(catTimer);
  catTimer = setTimeout(async () => {
    const box = $('#cat-hits');
    if (!box) return;
    if (q.trim().length < 2) { box.innerHTML = ''; return; }
    const r = await send('catalog', { q });
    box.innerHTML = (r?.items || []).map(i => `
      <button class="hit" data-cat="${esc(JSON.stringify({ id: i.id, name: i.name, thumb: i.thumb || null }))}">${thumb(i.thumb)}
        <span class="n">${esc(i.name)}${i.acronym ? ` <span class="muted">${esc(i.acronym)}</span>` : ''}</span>
        <span class="v num">${fmtNum(i.value)}${i.projected ? ' · P' : ''}</span></button>`).join('') || `<p class="muted">${esc(tt('Aucun item coté ne correspond'))}</p>`;
  }, 200);
}

async function addUser() {
  const inp = $('#user-q');
  const q = inp?.value.trim();
  if (!q) return;
  const err = $('#user-err');
  err.textContent = '';
  const parts = q.split(/[\s,;]+/).filter(Boolean).slice(0, 50);
  const b = block();
  const bad = [];
  for (const one of parts) {
    const r = await send('user', { q: one });
    if (r?.user && !(b.users || []).some(u => u.id === r.user.id)) b.users = [...(b.users || []), r.user];
    else if (!r?.user) bad.push(one);
  }
  touch(); renderInspector();
  if (bad.length) $('#user-err').textContent = tt('Introuvable : {l}', { l: bad.join(', ') });
}

/* --------------------------------- départ --------------------------------- */
async function boot() {
  const { settings } = await B.storage.local.get('settings');
  applyLang(settings?.lang);
  fillIcons();
  const r = await send('state');
  S.flows = r?.flows || [];
  S.job = r?.job || null;
  S.me = r?.me || null;
  S.meName = r?.meName || '';
  const want = new URLSearchParams(location.search).get('tpl');
  openFlow(want && TEMPLATES[want] ? Object.assign(fromTemplate(want), { name: tt(TEMPLATES[want].name) })
    : S.flows[0] || starterFlow(tt('Mon mass send')));
  bind();
  onStoredChange(['massJob'], 250, (v) => { S.job = v.massJob ?? null; renderRun(); renderButtons(); });
  // Le compte à rebours seul : redessiner tout le panneau chaque seconde ferait sauter le défilement du journal.
  setInterval(() => {
    const el = $('#run-wait'), j = S.job;
    if (!el || j?.status !== 'running') return;
    const s = Math.max(0, Math.round(((j.pauseUntil || j.nextAt || 0) - Date.now()) / 1000));
    el.textContent = j.pauseUntil ? tt('Roblox freine : reprise dans {s} s', { s }) : tt('Prochain dans {s} s', { s });
  }, 1000);
  if (S.me) {
    const m = await send('my-items');
    if (m?.items) S.mine = m.items.sort((a, b) => (b.value || 0) - (a.value || 0));
    else S.mineErr = tt("Ton inventaire n'a pas pu être lu : {e}", { e: m?.error || tt('pas de réponse') });
    renderCanvas();
    if (block()?.type === 'give' || block()?.type === 'account') renderInspector();
  }
}

if (document.getElementById('canvas')) boot();   // importé ailleurs (selftest) : rien ne démarre
