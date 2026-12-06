/**
 * ==========================================================================
 *  RoNote : la page Mass send, une toile façon n8n (4 déc.)
 * --------------------------------------------------------------------------
 *  Un scénario = des blocs posés sur une toile et reliés à la main
 *  (common/mass.js). Cette page dessine la toile et laisse :
 *    - glisser un bloc de la colonne « Blocs » sur la toile, ou le cliquer
 *      pour l'insérer à sa place dans la chaîne (relié tout seul) ;
 *    - déplacer un bloc, faire glisser la toile, zoomer à la molette ;
 *    - tirer une liaison du rond de droite d'un bloc (sa sortie) vers un
 *      autre bloc ; lâchée dans le vide, elle propose les blocs qui
 *      peuvent suivre ; tirée depuis une entrée déjà reliée, elle se
 *      détache ; un clic sur une liaison la sélectionne (× ou Suppr) ;
 *    - régler le bloc choisi dans l'inspecteur, à droite.
 *  Ce qui cloche est montré sur le bloc et dans l'encart « À régler ».
 *  Elle pilote aussi l'envoi (background/mass.js) : aperçu, lancement,
 *  pause, reprise, arrêt, journal. Chaque modification est enregistrée
 *  toute seule (0,6 s après).
 * ==========================================================================
 */
import { B } from '../common/shim.js';
import { t } from '../common/i18n.js';
import { ic, fillIcons } from '../common/icons.js';
import { $, ask, applyLang, onStoredChange } from '../common/ui.js';
import { fmtNum, escapeHtml as esc } from '../common/utils.js';
import {
  BLOCKS, STAGES, STRATEGIES, BASES, DEMANDS, GIVE_MODES, TEMPLATES, TIERS, DISCOVERY_KINDS, MIN_VALUES, DEAL_GRADES, DEAL_SINCE,
  MAX_SIDE, MIN_DELAY, MAX_TRADES, SOURCE_CAP, SKIP_LABEL, NODE_W, PORT_Y,
  newBlock, starterFlow, fromTemplate, validateFlow, isRunnable, ensureGraph, tidy,
  chainOf, activeBlocks, isSource, portsOf, linkProblem, connect, disconnect, removeBlock
} from '../common/mass.js';

const S = {
  flows: [], flow: null, sel: null, selLink: null, me: null, meName: '', job: null, mine: null, mineErr: null,
  neuronal: false, help: false, view: { x: 40, y: 40, z: 1 }, drag: null
};

const send = (op, extra = {}) => ask({ type: 'ronote:mass', op, ...extra });
const tt = (s, v) => t(s, v);
const translateVars = (v) => v && Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'string' ? tt(x) : x]));
const problems = () => validateFlow(S.flow).map(p => ({ ...p, text: tt(p.msg, translateVars(p.vars)) }));
const thumb = (url) => url ? `<img src="${esc(url)}" alt="" loading="lazy">` : '<span class="ph"></span>';
const blockById = (id) => S.flow.blocks.find(b => b.id === id);
const block = () => blockById(S.sel);
const Z_MIN = 0.3, Z_MAX = 1.6, FIT_MIN = 0.7, SNAP = 10;
const snap = (v) => Math.round(v / SNAP) * SNAP;

/* ------------------------------ enregistrement ------------------------------ */
let saveTimer = null;
function touch({ canvas = true, merge = false, record = true } = {}) {
  if (record) histRecord(merge);
  $('#saved').textContent = tt('Modifications…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const r = await send('save', { flow: S.flow });
    if (r?.flows) { S.flows = r.flows; renderSide(); $('#saved').textContent = tt('Enregistré'); }
    else $('#saved').textContent = tt("Pas enregistré : l'extension n'a pas répondu");
  }, 600);
  if (canvas) renderCanvas();
  renderSide(); renderButtons();
}

/* ----------------------------- annuler / rétablir -----------------------------
   Chaque changement passe par touch() : on y garde l'état d'avant (100 pas, par scénario). Taper dans un
   champ ne fait qu'un pas tant qu'on tape (merge). Ctrl+Z / Ctrl+Y (ou Ctrl+Maj+Z), et les flèches en bas. */
const H = { past: [], future: [], cur: null, at: 0, id: null };
function histReset() {
  Object.assign(H, { past: [], future: [], cur: S.flow ? JSON.stringify(S.flow) : null, at: 0, id: S.flow?.id ?? null });
  renderHist();
}
function histRecord(merge) {
  if (!S.flow) return;
  if (H.id !== S.flow.id) { histReset(); return; }
  const now = JSON.stringify(S.flow);
  if (now === H.cur) return;
  if (!(merge && Date.now() - H.at < 1000 && H.past.length)) {
    H.past.push(H.cur);
    if (H.past.length > 100) H.past.shift();
  }
  H.future = []; H.cur = now; H.at = merge ? Date.now() : 0;
  renderHist();
}
function histGo(dir) {
  const from = dir < 0 ? H.past : H.future, to = dir < 0 ? H.future : H.past;
  if (!from.length || S.drag) return;
  to.push(H.cur); H.cur = from.pop(); H.at = 0;
  S.flow = JSON.parse(H.cur);
  if (!blockById(S.sel)) S.sel = null;
  S.selLink = null;
  $('#flow-name').value = S.flow.name;
  closeQuick();
  touch({ record: false }); renderInspector(); renderHist();
}
function renderHist() {
  const u = $('#undo'), r = $('#redo');
  if (u) u.disabled = !H.past.length;
  if (r) r.disabled = !H.future.length;
}

/* --------------------------------- résumés --------------------------------- */
const sinceShort = (v) => (!Number(v) ? '15 min' : Number(v) < 60 ? `${Number(v)} min` : `${Number(v) / 60} h`);
const sinceLabel = (v) => (!Number(v) ? tt('15 dernières minutes') : Number(v) < 60 ? tt('{n} dernières minutes', { n: v })
  : Number(v) === 60 ? tt('dernière heure') : tt('{n} dernières heures', { n: v / 60 }));
const itemNames = (b) => (b.items || []).length ? b.items.map(i => i.name).join(', ') : tt('Aucun item choisi');
function summary(b) {
  switch (b.type) {
    case 'account': return S.me ? tt('{name} · {n} items échangeables', { name: S.meName || S.me, n: S.mine ? S.mine.filter(i => !i.onHold).length : '…' }) : tt('Pas connecté à Roblox');
    case 'give': {
      if (b.mode === 'smart') return tt('Bientôt disponible');
      if (b.mode === 'all') {
        const x = (b.except || []).length;
        return tt('Tout ton inventaire · jusqu’à {max} par trade', { max: b.max }) + (x ? ' · ' + tt(x > 1 ? '{n} exclusions' : '1 exclusion', { n: x }) : '');
      }
      const n = (b.items || []).length;
      if (!n) return tt('Aucun item choisi');
      const v = fmtNum((b.items || []).reduce((s, i) => s + (Number(i.value) || 0), 0));
      return b.mode === 'fixed' ? tt('Lot fixe : {names}', { names: b.items.map(i => i.name).join(', ') })
        : tt(n > 1 ? 'Réserve de {n} items ({v}) · jusqu’à {max} par trade' : 'Réserve d’un item ({v}) · jusqu’à {max} par trade', { n, v, max: b.max });
    }
    case 'deals': {
      const parts = [(b.grades || []).length ? b.grades.join(', ') : tt('toutes les notes'), sinceLabel(b.since)];
      if (b.min) parts.push(fmtNum(b.min) + '+');
      if (b.robux) parts.push(tt('ventes Robux'));
      return parts.join(' · ');
    }
    case 'owners': return itemNames(b);
    case 'rolimons': return (b.items || []).length ? tt('{names} · en ligne depuis {d} j', { names: itemNames(b), d: b.days }) : tt('Aucun item choisi');
    case 'discovery': {
      const parts = [tt(DISCOVERY_KINDS[b.kind] || 'Les deux'), (b.tiers || []).length ? b.tiers.join(', ') : tt('tous les paliers')];
      if (b.min) parts.push(fmtNum(b.min) + '+');
      return parts.join(' · ');
    }
    case 'list': return (b.users || []).length ? tt('{n} joueurs', { n: b.users.length }) : tt('Aucun joueur');
    case 'partners': return tt('Ces {n} derniers jours', { n: b.days });
    case 'strategy': return tt(STRATEGIES[b.kind]?.[0] || 'Standard') + ' · ' + tt(BASES[b.basis] || 'Value');
    case 'request': return b.mode === 'owned' ? tt("L'item qu'il possède") : tt('Le meilleur de son inventaire · jusqu’à {max}', { max: b.max });
    case 'margin': return tt('Profit de {min} % à {max} %', { min: b.min, max: b.max });
    case 'pace': return tt('Un trade toutes les {d} s · {m} au plus', { d: b.delay, m: b.maxTrades });
    default: return '';
  }
}

/* ------------------------------ les branches ------------------------------ */
/**
 * Ce que le joueur a choisi dans un bloc, accroché sous lui en arbre : une
 * branche par réglage (les paliers ensemble, l'inventaire minimum à part…),
 * une pastille par choix. Chaque élément d'une liste (item, palier, joueur)
 * et chaque réglage qui n'est plus celui d'un bloc neuf. Le × d'une pastille
 * retire l'élément ou remet le réglage par défaut. `g` : la branche.
 */
const BRANCH_ROWS = 5, BRANCH_PILLS = 4;
function paramsOf(b) {
  const D = BLOCKS[b.type]?.defaults || {};
  const out = [];
  const list = (key, label, g = key) => (b[key] || []).forEach((x, i) => out.push({ g, label: label(x), rm: () => { b[key] = b[key].filter((_, j) => j !== i); } }));
  // Des items : leur photo plutôt que leur nom (le nom reste au survol). `lead` : le petit mot devant la branche.
  const pics = (key, lead = '') => (b[key] || []).forEach((x, i) => out.push({ g: key, lead, img: x.thumb || '', label: x.name || String(x.id || ''),
    rm: () => { b[key] = b[key].filter((_, j) => j !== i); } }));
  const set = (key, label, g = key) => {
    if (b[key] !== undefined && b[key] !== D[key]) out.push({ g, label: label(b[key]), rm: () => { b[key] = structuredClone(D[key]); } });
  };
  const days = (v) => tt('{n} j', { n: v });
  switch (b.type) {
    case 'list': list('users', u => u.name || String(u.id)); break;
    case 'owners': pics('items'); break;
    case 'rolimons':
      pics('items');
      set('days', v => tt('en ligne < {d}', { d: days(v) }));
      set('held', v => tt('copie < {d}', { d: days(v) }));
      set('max', v => tt('{n} joueurs max', { n: v }));
      break;
    case 'discovery':
      set('kind', v => tt(DISCOVERY_KINDS[v] || v));
      list('tiers', x => x);
      set('min', v => tt('inventaire ≥ {v}', { v: fmtNum(v) }));
      set('noStorage', () => tt('stockage inclus'));
      set('max', v => tt('{n} joueurs max', { n: v }));
      break;
    case 'deals':
      set('since', v => tt('annonces < {d}', { d: sinceShort(v) }));
      list('grades', x => tt('note {g}', { g: x }));
      pics('offers', tt('il propose'));
      pics('wants', tt('il demande'));
      set('min', v => tt('offre ≥ {v}', { v: fmtNum(v) }));
      set('robux', () => tt('ventes Robux incluses'));
      set('max', v => tt('{n} joueurs max', { n: v }));
      break;
    case 'partners': set('days', v => tt('{n} derniers jours', { n: v })); break;
    case 'give':
      set('mode', v => tt(GIVE_MODES[v]?.[0] || v));
      if (b.mode === 'all') pics('except', tt('sauf')); else pics('items');
      if (b.mode !== 'fixed') set('max', v => tt('≤ {n} par trade', { n: v }));
      break;
    case 'strategy':
      set('kind', v => tt(STRATEGIES[v]?.[0] || v));
      set('basis', v => tt('sur {b}', { b: tt(BASES[v] || v) }));
      break;
    case 'request':
      set('mode', () => tt("L'item qu'il possède"));
      set('max', v => tt('≤ {n} par trade', { n: v }));
      set('demand', v => tt('demande ≥ {d}', { d: tt(DEMANDS[v] || '') }));
      set('vmin', v => '≥ ' + fmtNum(v), 'r');
      set('vmax', v => '≤ ' + fmtNum(v), 'r');
      for (const [k, l] of [['noProjected', 'projecteds'], ['noRare', 'rares'], ['noFalling', 'en baisse']]) {
        set(k, v => (v ? tt('sans {x}', { x: tt(l) }) : tt('avec {x}', { x: tt(l) })), 'no');
      }
      break;
    case 'margin':
      set('min', v => tt('min {v} %', { v }), 'pct');
      set('max', v => tt('max {v} %', { v }), 'pct');
      set('theirMin', v => tt('lui au RAP ≥ {v} %', { v }));
      break;
    case 'pace':
      set('delay', v => tt('{n} s', { n: v }));
      set('maxTrades', v => tt('{n} trades', { n: v }));
      set('skipDays', v => tt('relance après {d}', { d: days(v) }));
      break;
  }
  return out;
}

function branchHtml(b) {
  const ps = paramsOf(b);
  if (!ps.length) return '';
  const rows = new Map();
  ps.forEach((p, i) => { if (!rows.has(p.g)) rows.set(p.g, []); rows.get(p.g).push({ ...p, i }); });
  const pill = (p) => (p.img !== undefined
    ? `<span class="br pic" title="${esc(p.label)}">${p.img ? `<img src="${esc(p.img)}" alt="">` : `<span class="ph"></span>`}<button data-prm="${esc(b.id)}:${p.i}" title="${esc(tt('Retirer'))}">${ic('x')}</button></span>`
    : `<span class="br" title="${esc(p.label)}"><span>${esc(p.label)}</span><button data-prm="${esc(b.id)}:${p.i}" title="${esc(tt('Retirer'))}">${ic('x')}</button></span>`);
  const list = [...rows.values()];
  const row = (r) => {
    const cap = r[0].img !== undefined ? 6 : BRANCH_PILLS;   // des photos : on en montre plus
    return `<div class="bl">${r[0].lead ? `<span class="bl-l">${esc(r[0].lead)}</span>` : ''}${r.slice(0, cap).map(pill).join('')}${r.length > cap ? `<span class="br more">+${r.length - cap}</span>` : ''}</div>`;
  };
  const hidden = list.slice(BRANCH_ROWS).reduce((n, r) => n + r.length, 0);
  return `<div class="branch">${list.slice(0, BRANCH_ROWS).map(row).join('')}${hidden ? `<div class="bl"><span class="br more">+${hidden}</span></div>` : ''}</div>`;
}

/* ---------------------------------- côté ---------------------------------- */
function renderSide() {
  const fl = $('#flows');
  fl.innerHTML = S.flows.length ? S.flows.map(f => `
    <div class="flow${f.id === S.flow?.id ? ' on' : ''}" data-id="${esc(f.id)}" role="button" tabindex="0">
      ${ic('send')}<span class="t">${esc(f.id === S.flow?.id ? S.flow.name : f.name)}</span>
      <button class="mini del" data-del="${esc(f.id)}" title="${esc(tt('Supprimer'))}">${ic('x')}</button>
    </div>`).join('') : `<div class="empty">${esc(tt('Aucun scénario enregistré'))}</div>`;
}

function renderStatic() {
  $('#tpls').innerHTML = Object.entries(TEMPLATES).map(([k, v]) =>
    `<button class="tpl" data-tpl="${k}"><b>${esc(tt(v.name))}</b><small>${esc(tt(v.hint))}</small></button>`).join('');
  $('#pal').innerHTML = `<div class="add-box pal-q">${ic('search')}<input class="inp" id="pal-q" type="search" autocomplete="off"
      placeholder="${esc(tt('Chercher un bloc'))}" aria-label="${esc(tt('Chercher un bloc'))}"></div>`
    + PALETTE.map(([q, rows], n) => `<div class="pal-g"><h5><span class="pal-n">${n + 1}</span>${esc(tt(q))}</h5>${rows.map(([type, label, sub]) => {
      const d = BLOCKS[type];
      return `<button class="pal-b s${d.stage}" data-type="${type}" draggable="true" title="${esc(tt(d.hint))}">
        <span class="ico">${ic(d.icon)}</span><span class="pal-t"><b>${esc(tt(label))}</b><small>${esc(tt(sub))}</small></span>
        <span class="pal-ok" title="${esc(tt('Déjà dans ton scénario : clique pour l’ouvrir'))}">${ic('check')}</span></button>`;
    }).join('')}</div>`).join('');
}

/**
 * La palette, par question : à qui envoyer, quoi échanger, à quelles conditions. Une étape déjà
 * dans le scénario porte une coche, et la cliquer l'ouvre au lieu d'en ajouter une seconde.
 */
const PALETTE = [
  ['À qui envoyer ?', [
    ['list', 'Des joueurs précis', 'Pseudos ou IDs collés'],
    ['rolimons', 'Qui a reçu un item', 'Owners récents (Rolimons)'],
    ['discovery', 'Des profils filtrés', 'Profile discovery (Neuronal)'],
    ['deals', 'Qui vient de poster', 'Trade ads (Deals)'],
    ['owners', 'Qui possède un item', 'Inventaires publics (Roblox)'],
    ['partners', 'Mes partenaires', 'Tes trades récents']
  ]],
  ['Quoi échanger ?', [
    ['give', 'Ce que je donne', 'Des items, ou tout ton inventaire'],
    ['request', 'Ce que je demande', 'Ses items, et ce que tu refuses']
  ]],
  ['À quelles conditions ?', [
    ['margin', 'Profit', 'Ta fourchette de gain'],
    ['strategy', 'Stratégie', 'Type d’offre, value ou RAP'],
    ['pace', 'Rythme', 'Délai et nombre de trades']
  ]]
];

/** Une étape (un bloc unique) déjà posée : la palette la coche. */
const placed = (type) => BLOCKS[type]?.single && S.flow.blocks.find(b => b.type === type);
function renderPalette() {
  for (const el of document.querySelectorAll('.pal-b')) el.classList.toggle('on', !!placed(el.dataset.type));
}
function filterPalette(q) {
  const n = q.trim().toLowerCase();
  for (const g of document.querySelectorAll('.pal-g')) {
    let any = false;
    for (const b of g.querySelectorAll('.pal-b')) {
      const hit = !n || (b.textContent + ' ' + b.title).toLowerCase().includes(n);
      b.hidden = !hit; any ||= hit;
    }
    g.hidden = !any;
  }
}

function openFlow(flow, { fit = true } = {}) {
  S.flow = ensureGraph(structuredClone(flow));
  S.sel = null; S.selLink = null;
  $('#flow-name').value = S.flow.name;
  histReset();
  renderAll();
  if (fit) requestAnimationFrame(fitView);
}

/* ---------------------------------- toile ---------------------------------- */
function applyView() {
  const { x, y, z } = S.view;
  $('#world').style.transform = `translate(${x}px, ${y}px) scale(${z})`;
  const cv = $('#canvas');
  cv.style.backgroundPosition = `${x}px ${y}px`;
  cv.style.backgroundSize = `${22 * z}px ${22 * z}px`;
  $('#z-pct').textContent = `${Math.round(z * 100)} %`;
}

function zoomAt(px, py, z) {
  z = Math.min(Z_MAX, Math.max(Z_MIN, z));
  const v = S.view;
  v.x = px - (px - v.x) * (z / v.z);
  v.y = py - (py - v.y) * (z / v.z);
  v.z = z;
  applyView();
}

/** La hauteur affichée de chaque bloc (branche comprise), pour ranger sans chevauchement. */
const nodeHeights = () => new Map([...document.querySelectorAll('#nodes .node')].map(el => [el.dataset.node, el.offsetHeight]));

/** Cadrer : la toile montre tous les blocs, sans dépasser 100 %. */
function fitView() {
  const cv = $('#canvas');
  const nodes = [...document.querySelectorAll('#nodes .node')];
  if (!nodes.length || !cv.clientWidth) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const el of nodes) {
    const b = blockById(el.dataset.node);
    if (!b) continue;
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + el.offsetWidth); y1 = Math.max(y1, b.y + el.offsetHeight);
  }
  // Pas en dessous de 70 % : les blocs restent lisibles ; un scénario plus large se lit de gauche à droite.
  const pad = 50;
  const z = Math.min(1, Math.max(FIT_MIN, Math.min((cv.clientWidth - pad * 2) / (x1 - x0), (cv.clientHeight - pad * 2 - 60) / (y1 - y0))));
  const w = (x1 - x0) * z;
  S.view = { z, x: (w < cv.clientWidth - pad * 2 ? (cv.clientWidth - w) / 2 : pad) - x0 * z, y: Math.max(pad, (cv.clientHeight - 60 - (y1 - y0) * z) / 2) - y0 * z };
  applyView();
}

/** Coordonnées de la toile sous un point de l'écran. */
function toWorld(ev) {
  const r = $('#canvas').getBoundingClientRect();
  return { x: (ev.clientX - r.left - S.view.x) / S.view.z, y: (ev.clientY - r.top - S.view.y) / S.view.z };
}

function renderCanvas() {
  const probs = problems();
  const byBlock = new Map();
  for (const p of probs) if (p.block) (byBlock.get(p.block) || byBlock.set(p.block, []).get(p.block)).push(p);
  const live = new Set(activeBlocks(S.flow).map(b => b.id));
  $('#nodes').innerHTML = S.flow.blocks.map(b => {
    const def = BLOCKS[b.type];
    if (!def) return '';
    const ports = portsOf(b.type);
    const ps = byBlock.get(b.id) || [];
    const e = ps.find(p => p.level === 'error'), w = ps.find(p => p.level === 'warn');
    return `
      <div class="node s${def.stage}${b.id === S.sel ? ' on' : ''}${e ? ' err' : w ? ' warn' : ''}${live.has(b.id) ? '' : ' off'}"
        data-node="${esc(b.id)}" style="left:${b.x}px;top:${b.y}px;width:${NODE_W}px">
        ${ports.in ? `<span class="port in" data-in="${esc(b.id)}" title="${esc(tt('Entrée'))}"></span>` : ''}
        <div class="card"><div class="nh"><span class="ico">${ic(def.icon)}</span>
          <span class="nt"><span class="stg">${esc(tt(STAGES[def.stage]))}</span><b>${esc(tt(def.title))}</b></span>
          ${b.type === 'account' ? '' : `<button class="mini nx" data-rm="${esc(b.id)}" title="${esc(tt('Retirer'))}">${ic('x')}</button>`}</div>
        ${b.type === 'account' || !paramsOf(b).length ? `<div class="sm">${esc(summary(b))}</div>` : ''}
        ${e ? `<div class="pb">${esc(e.text)}</div>` : w ? `<div class="pb w">${esc(w.text)}</div>` : ''}</div>
        ${branchHtml(b)}
        ${ports.out ? `<span class="port out" data-out="${esc(b.id)}" title="${esc(tt('Sortie : tire une liaison'))}"></span>` : ''}
      </div>`;
  }).join('');
  renderWires();
  renderProblems(probs);
  renderPalette();
}

const wirePath = (x1, y1, x2, y2) => {
  const d = Math.max(50, Math.abs(x2 - x1) / 2);
  return `M${x1},${y1} C${x1 + d},${y1} ${x2 - d},${y2} ${x2},${y2}`;
};
const outAt = (b) => ({ x: b.x + NODE_W, y: b.y + PORT_Y });
const inAt = (b) => ({ x: b.x, y: b.y + PORT_Y });

function renderWires() {
  const chain = chainOf(S.flow);
  const onChain = new Set(chain.map(b => b.id));
  const badTo = new Set(validateFlow(S.flow).filter(p => p.level === 'error' && p.vars?.prev).map(p => p.block));
  let html = '';
  S.flow.links.forEach((l, i) => {
    const a = blockById(l.from), b = blockById(l.to);
    if (!a || !b) return;
    const p = outAt(a), q = inAt(b);
    const d = wirePath(p.x, p.y, q.x, q.y);
    const cls = [isSource(a) ? 'src' : '', onChain.has(b.id) ? '' : 'off', badTo.has(b.id) && !isSource(a) ? 'bad' : '', i === S.selLink ? 'on' : ''].join(' ');
    html += `<path class="wire-hit" data-link="${i}" d="${d}"/><path class="wire ${cls}" d="${d}"/>`;
  });
  if (S.drag?.kind === 'wire' && S.drag.at) {
    const fixed = S.drag.from ? outAt(blockById(S.drag.from)) : inAt(blockById(S.drag.to));
    const [p, q] = S.drag.from ? [fixed, S.drag.at] : [S.drag.at, fixed];
    html += `<path class="wire ghost" d="${wirePath(p.x, p.y, q.x, q.y)}"/>`;
  }
  $('#wires').innerHTML = html;
  const x = $('#wire-x');
  const l = S.flow.links[S.selLink];
  if (l && blockById(l.from) && blockById(l.to)) {
    const p = outAt(blockById(l.from)), q = inAt(blockById(l.to));
    x.style.left = `${(p.x + q.x) / 2}px`; x.style.top = `${(p.y + q.y) / 2}px`;
    x.hidden = false;
  } else x.hidden = true;
}

function renderProblems(probs) {
  const el = $('#probs');
  const shown = probs.filter(p => p.level === 'error' || p.level === 'warn');
  if (!shown.length) {
    el.className = 'cv-probs ok';
    el.innerHTML = `${ic('check')} ${esc(tt('Le scénario est bien relié : fais un aperçu, puis lance.'))}`;
    return;
  }
  el.className = 'cv-probs';
  const errs = shown.filter(p => p.level === 'error').length;
  el.innerHTML = `<div class="pr-h">${ic('alert')}<b>${esc(errs ? tt('À régler avant de lancer') : tt('À vérifier'))}</b><span class="pr-n">${shown.length}</span></div>
    ${shown.slice(0, 6).map(p => {
      const fix = fixOf(p);
      const b = p.block && blockById(p.block);
      const type = b?.type || (fix?.[0] === 'add' ? fix[1] : null);
      const def = BLOCKS[type];
      return `<div class="pr ${p.level === 'error' ? 'e' : 'w'}${def ? ' s' + def.stage : ''}"${p.block ? ` data-goto="${esc(p.block)}"` : ''}>
        <span class="pi">${ic(def ? def.icon : 'alert')}</span><span class="pt">${esc(p.text)}</span>
        ${fix ? `<button class="pf" data-fix="${esc(fix[0] + ':' + fix[1])}">${ic(fix[0] === 'add' ? 'plus' : fix[0] === 'link' ? 'swap' : 'eye')}<span>${esc(fix[2])}</span></button>` : ''}</div>`;
    }).join('')}`;
}

/** La correction en un clic d'un problème : ajouter le bloc qui manque, relier un bloc isolé, ou l'ouvrir. */
function fixOf(p) {
  if (p.msg === 'Il manque le bloc « {name} »') {
    const type = Object.keys(BLOCKS).find(k => BLOCKS[k].title === p.vars?.name);
    return type ? ['add', type, tt('Ajouter')] : null;
  }
  if (p.msg === 'Relie au moins une source de cibles à la chaîne') return ['add', 'list', tt('Ajouter une source')];
  if (p.block && /^(Source non reliée|Bloc non relié|« \{name\} » n’est pas relié)/.test(p.msg)) return ['link', p.block, tt('Relier')];
  if (p.block) return ['goto', p.block, tt('Ouvrir')];
  return null;
}
function applyFix(kind, arg) {
  if (kind === 'add') { insertSmart(arg); return; }
  if (kind === 'goto') { focusBlock(arg); return; }
  const b = blockById(arg);
  if (!b) return;
  const g = linkLogical(S.flow, b);
  if (g === S.flow) { toast(tt('Pas de place logique pour ce bloc : relie-le à la main.')); focusBlock(arg); return; }
  S.flow = g; S.sel = b.id; S.selLink = null;
  touch(); renderInspector();
}

let toastTimer = null;
function toast(text) {
  const el = $('#toast');
  el.textContent = text; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

/** Centre la toile sur un bloc et le choisit. */
function focusBlock(id) {
  const b = blockById(id), cv = $('#canvas');
  if (!b) return;
  S.sel = id; S.selLink = null;
  S.view.x = cv.clientWidth / 2 - (b.x + NODE_W / 2) * S.view.z;
  S.view.y = cv.clientHeight / 2 - (b.y + 50) * S.view.z;
  applyView(); renderCanvas(); renderInspector();
}

/* ------------------------------ ajout de blocs ------------------------------ */
/** Un endroit libre près de (x, y) : on descend tant qu'un bloc occupe la place. */
function freeSpot(x, y) {
  for (let n = 0; n < 30; n++, y += 40) {
    if (!S.flow.blocks.some(b => Math.abs(b.x - x) < NODE_W - 20 && Math.abs(b.y - y) < 90)) break;
  }
  return { x: snap(x), y: snap(y) };
}

/**
 * Le clic sur un bloc de la colonne : il s'insère à sa place, relié.
 * Une source va au Compte ; un bloc de chaîne se glisse après le bloc
 * choisi s'il peut le suivre, sinon après le dernier bloc de son étape.
 */
/**
 * Relie un bloc à sa place logique : une source vers le Compte ; un autre bloc après le dernier bloc de la
 * chaîne d'une étape inférieure ou égale, et avant celui qui le suivait. Rend le scénario (inchangé si rien ne va).
 */
function linkLogical(f, b) {
  const def = BLOCKS[b.type];
  const chain = chainOf(f).filter(c => c.id !== b.id);
  if (!chain.length || def.soon) return f;
  if (def.target) return connect(f, b.id, chain[0].id);
  const after = chain.filter(c => BLOCKS[c.type].stage <= def.stage && c.type !== 'pace').at(-1);
  if (!after) return f;
  const next = f.links.find(l => l.from === after.id)?.to;
  let g = connect(f, after.id, b.id);
  if (g === f) return f;
  if (next && next !== b.id && !linkProblem(g, b.id, next)) g = connect(g, b.id, next);
  return g;
}

/** Un bloc lâché sur la toile depuis la palette : posé là où on l'a lâché, et relié tout seul à sa place. */
function dropBlock(type, at) {
  const pos = { x: snap(at.x), y: snap(at.y) };
  if (swapInChain(type)) { const nb = block(); if (nb) { nb.x = pos.x; nb.y = pos.y; touch({ merge: true }); } return; }
  const nb = newBlock(type, pos);
  const f = { ...S.flow, blocks: [...S.flow.blocks, nb] };
  const g = linkLogical(f, nb);
  S.flow = g; S.sel = nb.id; S.selLink = null;
  if (g !== f) {
    const to = g.links.find(l => l.from === nb.id)?.to, from = g.links.find(l => l.to === nb.id)?.from;
    const other = blockById(BLOCKS[type].target ? to : from);
    if (other) toast(tt('Relié à « {name} »', { name: tt(BLOCKS[other.type].title) }));
  }
  touch(); renderInspector();
}

/**
 * Items donnés et Items aléatoires remplissent la même place (« Je donne ») : choisir l'un dans la palette
 * quand l'autre est dans la chaîne le remplace, au même endroit, avec ses liaisons. Ctrl+Z revient.
 */
function swapInChain(type) {
  const slot = BLOCKS[type].slot;
  const old = slot && chainOf(S.flow).find(b => BLOCKS[b.type].slot === slot && b.type !== type);
  if (!old) return false;
  const nb = newBlock(type, { x: old.x, y: old.y });
  const links = S.flow.links.map(l => ({ from: l.from === old.id ? nb.id : l.from, to: l.to === old.id ? nb.id : l.to }));
  S.flow = { ...S.flow, blocks: [...S.flow.blocks.filter(b => b.id !== old.id), nb], links };
  S.sel = nb.id; S.selLink = null;
  toast(tt('« {a} » remplace « {b} » (Ctrl+Z pour revenir)', { a: tt(BLOCKS[type].title), b: tt(BLOCKS[old.type].title) }));
  touch(); renderInspector();
  return true;
}

function insertSmart(type) {
  if (swapInChain(type)) return;
  const def = BLOCKS[type];
  const chain = chainOf(S.flow);
  let f = S.flow, nb;
  if (def.target) {
    const acc = chain[0];
    const others = f.blocks.filter(isSource);
    const top = others.length ? Math.max(...others.map(b => b.y)) + 128 : (acc?.y ?? 60);
    nb = newBlock(type, freeSpot((acc?.x ?? 340) - 300, top));
    f = { ...f, blocks: [...f.blocks, nb] };
    if (acc) f = connect(f, nb.id, acc.id);
  } else {
    const sel = chain.find(b => b.id === S.sel);
    const after = sel && sel.type !== 'pace' && BLOCKS[sel.type].stage <= def.stage ? sel
      : chain.filter(b => BLOCKS[b.type].stage <= def.stage && b.type !== 'pace').at(-1);
    const next = after && S.flow.links.find(l => l.from === after.id)?.to;
    nb = newBlock(type, freeSpot(after ? after.x + 150 : 340, after ? after.y + 130 : 300));
    f = { ...f, blocks: [...f.blocks, nb] };
    if (after) {
      f = connect(f, after.id, nb.id);
      if (next && !linkProblem(f, nb.id, next)) f = connect(f, nb.id, next);
    }
  }
  S.flow = f; S.sel = nb.id; S.selLink = null;
  touch(); renderInspector();
}

/**
 * Pose un bloc. Tiré d'une sortie déjà reliée (ou vers une entrée déjà
 * reliée), il s'intercale : l'ancien voisin est rattaché au nouveau bloc.
 */
function addAt(type, at, linkFrom = null, linkTo = null) {
  const nb = newBlock(type, { x: snap(at.x), y: snap(at.y) });
  let f = { ...S.flow, blocks: [...S.flow.blocks, nb] };
  const oldNext = linkFrom && f.links.find(l => l.from === linkFrom)?.to;
  const oldPrev = linkTo && f.links.find(l => l.to === linkTo && !isSource(blockById(l.from)))?.from;
  if (linkFrom) f = connect(f, linkFrom, nb.id);
  if (linkTo) f = connect(f, nb.id, linkTo);
  if (oldNext && !linkProblem(f, nb.id, oldNext)) f = connect(f, nb.id, oldNext);
  if (oldPrev && portsOf(type).in && !linkProblem(f, oldPrev, nb.id)) f = connect(f, oldPrev, nb.id);
  S.flow = f; S.sel = nb.id; S.selLink = null;
  touch(); renderInspector();
}

/** Liaison lâchée dans le vide : les blocs qui peuvent la prolonger. */
function openQuickAdd(ev, from, to) {
  const at = toWorld(ev);
  const has = new Set(S.flow.blocks.map(b => b.type));
  const ref = blockById(from || to);
  const fits = Object.entries(BLOCKS).filter(([type, d]) => {
    if (type === 'account' || d.soon || (d.single && has.has(type))) return false;
    const p = portsOf(type);
    return from ? p.in && d.stage >= BLOCKS[ref.type].stage : p.out && d.stage <= BLOCKS[ref.type].stage;
  });
  if (!fits.length) return;
  const el = $('#qadd');
  const r = $('#canvas').getBoundingClientRect();
  el.style.left = `${Math.min(ev.clientX - r.left, r.width - 250)}px`;
  el.style.top = `${Math.min(ev.clientY - r.top, r.height - 320)}px`;
  el.innerHTML = `<div class="qadd-h">${esc(tt(from ? 'Ajouter après' : 'Ajouter avant'))}</div>${fits.map(([type, d]) =>
    `<button class="qa s${d.stage}" data-qa="${type}"><span class="ico">${ic(d.icon)}</span>${esc(tt(d.title))}</button>`).join('')}`;
  el.hidden = false;
  S.quick = { at: from ? { x: at.x, y: at.y - PORT_Y } : { x: at.x - NODE_W, y: at.y - PORT_Y }, from, to };
}
const closeQuick = () => { $('#qadd').hidden = true; S.quick = null; };

/* ------------------------------ souris : toile ------------------------------ */
function onDown(ev) {
  if (ev.button !== 0) return;
  if (!ev.target.closest('.qadd')) closeQuick();
  if (S.help && !ev.target.closest('.help-pop, #z-help')) toggleHelp(false);
  const cv = $('#canvas');
  const out = ev.target.closest('[data-out]');
  const inn = ev.target.closest('[data-in]');
  if (out || inn) {
    ev.preventDefault();
    let from = out?.dataset.out || null, to = inn?.dataset.in || null;
    if (inn) {
      // Tirer depuis une entrée reliée la détache (comme dans n8n) ; sinon on tire à l'envers.
      const l = [...S.flow.links].reverse().find(x => x.to === to);
      if (l) { S.flow = disconnect(S.flow, l.from, l.to); from = l.from; to = null; touch({ canvas: false }); }
    }
    S.drag = { kind: 'wire', from, to, at: toWorld(ev) };
    cv.setPointerCapture(ev.pointerId);
    renderCanvas();
    return;
  }
  if (ev.target.closest('[data-rm], [data-prm], #wire-x, .cv-tools, .cv-probs, .qadd, .toast, .help-pop')) return;
  const hit = ev.target.closest('[data-link]');
  if (hit) { S.selLink = Number(hit.dataset.link); S.sel = null; renderCanvas(); renderInspector(); return; }
  const node = ev.target.closest('[data-node]');
  if (node) {
    const b = blockById(node.dataset.node);
    const w = toWorld(ev);
    S.drag = { kind: 'node', id: b.id, dx: w.x - b.x, dy: w.y - b.y, sx: ev.clientX, sy: ev.clientY, moved: false };
    cv.setPointerCapture(ev.pointerId);
    if (S.sel !== b.id) { S.sel = b.id; S.selLink = null; node.classList.add('on'); renderInspector(); }
    return;
  }
  S.drag = { kind: 'pan', sx: ev.clientX, sy: ev.clientY, vx: S.view.x, vy: S.view.y, moved: false };
  cv.setPointerCapture(ev.pointerId);
  cv.classList.add('panning');
}

function onMove(ev) {
  const d = S.drag;
  if (!d) return;
  if (d.kind === 'pan') {
    S.view.x = d.vx + ev.clientX - d.sx; S.view.y = d.vy + ev.clientY - d.sy;
    d.moved ||= Math.abs(ev.clientX - d.sx) + Math.abs(ev.clientY - d.sy) > 3;
    applyView();
  } else if (d.kind === 'node') {
    if (!d.moved && Math.abs(ev.clientX - d.sx) + Math.abs(ev.clientY - d.sy) < 4) return;
    d.moved = true;
    const w = toWorld(ev), b = blockById(d.id);
    b.x = snap(w.x - d.dx); b.y = snap(w.y - d.dy);
    const el = document.querySelector(`[data-node="${CSS.escape(d.id)}"]`);
    if (el) { el.style.left = `${b.x}px`; el.style.top = `${b.y}px`; el.classList.add('moving'); }
    renderWires();
  } else if (d.kind === 'wire') {
    d.at = toWorld(ev);
    const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-node]');
    for (const el of document.querySelectorAll('.node.drop-ok, .node.drop-bad')) el.classList.remove('drop-ok', 'drop-bad');
    if (over) {
      const id = over.dataset.node;
      const bad = d.from ? linkProblem(S.flow, d.from, id) : linkProblem(S.flow, id, d.to);
      if (id !== (d.from || d.to)) over.classList.add(bad ? 'drop-bad' : 'drop-ok');
    }
    renderWires();
  }
}

function onUp(ev) {
  const d = S.drag;
  if (!d) return;
  S.drag = null;
  $('#canvas').classList.remove('panning');
  if (d.kind === 'pan') {
    if (!d.moved && (S.sel || S.selLink != null)) { S.sel = null; S.selLink = null; renderCanvas(); renderInspector(); }
    return;
  }
  if (d.kind === 'node') {
    if (d.moved) touch(); else renderCanvas();
    return;
  }
  for (const el of document.querySelectorAll('.node.drop-ok, .node.drop-bad')) el.classList.remove('drop-ok', 'drop-bad');
  const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-node]');
  if (over && over.dataset.node !== (d.from || d.to)) {
    const [a, b] = d.from ? [d.from, over.dataset.node] : [over.dataset.node, d.to];
    const bad = linkProblem(S.flow, a, b);
    if (bad) { toast(tt(bad.msg, translateVars(bad.vars))); renderCanvas(); return; }
    S.flow = connect(S.flow, a, b);
    touch();
    return;
  }
  renderCanvas();
  if (!over) openQuickAdd(ev, d.from, d.to);
}

function onWheel(ev) {
  ev.preventDefault();
  const r = $('#canvas').getBoundingClientRect();
  zoomAt(ev.clientX - r.left, ev.clientY - r.top, S.view.z * Math.exp(-ev.deltaY * 0.0015));
}

function removeSelected() {
  if (S.selLink != null) {
    const l = S.flow.links[S.selLink];
    if (l) { S.flow = disconnect(S.flow, l.from, l.to); S.selLink = null; touch(); }
    return;
  }
  const b = block();
  if (!b || b.type === 'account') return;
  S.flow = removeBlock(S.flow, b.id); S.sel = null;
  touch(); renderInspector();
}

/* -------------------------------- inspecteur -------------------------------- */
const numField = (key, label, val, { min, max, step = 1, unit = '', help = '' } = {}) => `
  <div class="field"><label for="f-${key}">${esc(label)}</label>
    <div class="unit"><input class="inp" type="number" id="f-${key}" data-k="${key}" value="${esc(val)}"
      ${min != null ? `min="${min}"` : ''} ${max != null ? `max="${max}"` : ''} step="${step}">${unit ? `<span>${esc(unit)}</span>` : ''}</div>
    ${help ? `<small>${esc(help)}</small>` : ''}</div>`;
const seg = (key, val, opts) => `<div class="seg">${opts.map(([v, l]) =>
  `<button data-seg="${key}" data-v="${esc(v)}" class="${String(val) === String(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
// Un item du catalogue (sources par item, Trade ads) : une recherche, puis la sélection en vignettes.
const itemPicker = (b, help, key = 'items', label = tt('Chercher un item')) => `<div class="field"><label for="cat-q-${key}">${esc(label)}</label>
    ${(b[key] || []).length ? `<div class="tiles">${b[key].map((i, n) => tileHtml(i, `data-rmi="${key}:${n}"`)).join('')}</div>` : ''}
    <div class="add-box">${ic('search')}<input class="inp" id="cat-q-${key}" data-catq="${key}" placeholder="${esc(tt('Nom, acronyme ou ID'))}" autocomplete="off" spellcheck="false"></div>
    <div class="hits" id="cat-hits-${key}"></div>
    ${help ? `<small>${esc(help)}</small>` : ''}</div>`;

/**
 * 5 déc. : choisir dans son inventaire. La sélection en lignes fines (vignette, nom, RAP, ×), puis un champ
 * « Ajouter… » qui cherche dans l'inventaire : 8 résultats au plus, les items en hold grisés. Pour les items
 * donnés (`items`) et les exceptions des items aléatoires (`except`).
 */
const sumRap = (list) => (list || []).reduce((n, i) => n + (Number(i.rap) || Number(i.value) || 0), 0);
// Une vignette d'item : la photo, le RAP dessous, le nom au survol ; `rm` : l'attribut du × qui la retire.
const tileHtml = (i, rm = '') => {
  const worth = Number(i.rap) || Number(i.value) || 0;
  return `<div class="tile" title="${esc(i.name)}${i.serial ? ' #' + esc(String(i.serial)) : ''}${worth ? ' · ' + esc(tt('RAP')) + ' ' + fmtNum(worth) : ''}">
    ${thumb(i.thumb)}${worth ? `<span class="tv num">${fmtNum(worth)}</span>` : ''}${rm ? `<button class="tx" ${rm} title="${esc(tt('Retirer'))}">${ic('x')}</button>` : ''}</div>`;
};
function invPicker(b, key, { label, add, empty }) {
  const list = b[key] || [];
  const rows = list.map(i => tileHtml(i, `data-unpick="${esc(String(i.uaid))}"`)).join('');
  return `<div class="field inv" data-inv="${key}">
      <div class="lab-row"><span class="lab">${esc(label)}</span>${list.length ? `<span class="lab-r num">${esc(tt('{n} · RAP {v}', { n: list.length, v: fmtNum(sumRap(list)) }))}</span>` : ''}</div>
      ${list.length ? `<div class="tiles">${rows}</div>` : `<p class="muted sel-empty">${esc(empty)}</p>`}
      ${S.mine ? `<div class="add-box">${ic('plus')}<input class="inp" id="inv-q" placeholder="${esc(add)}" autocomplete="off" spellcheck="false"></div>
        <div class="hits inv-hits" id="inv-hits" hidden></div>` : `<p class="muted">${esc(S.mineErr || tt('Chargement de ton inventaire…'))}</p>`}
      ${list.length > 1 ? `<button class="link-btn" data-unpick-all>${esc(tt('Tout retirer'))}</button>` : ''}</div>`;
}
const INV_KEY = () => document.querySelector('[data-inv]')?.dataset.inv;
function fillInv() {
  const box = $('#inv-hits'), b = block(), key = INV_KEY();
  if (!box || !b || !key || !S.mine) return;
  const q = ($('#inv-q')?.value || '').trim().toLowerCase();
  const taken = new Set((b[key] || []).map(i => String(i.uaid)));
  const hits = S.mine.filter(i => !taken.has(String(i.uaid)) && (!q || i.name.toLowerCase().includes(q) || String(i.acronym || '').toLowerCase() === q))
    .sort((x, y) => (!!x.onHold - !!y.onHold) || ((Number(y.rap) || Number(y.value) || 0) - (Number(x.rap) || Number(x.value) || 0)))
    .slice(0, 8);
  box.innerHTML = hits.length ? hits.map((i, n) => {
    const off = key === 'items' && (i.onHold || i.unknown);
    return `<button class="hit${n === 0 && !off ? ' first' : ''}" data-pick="${esc(String(i.uaid))}"${off ? ' disabled' : ''}>${thumb(i.thumb)}
      <span class="n">${esc(i.name)}${i.serial ? ` <small>#${esc(String(i.serial))}</small>` : ''}</span>
      ${i.onHold ? `<span class="tag hold">${esc(tt('hold'))}</span>` : `<span class="v num">${esc(tt('RAP'))} ${fmtNum(i.rap || i.value)}</span>`}</button>`;
  }).join('') : `<p class="muted">${esc(tt('Aucun item'))}</p>`;
  box.hidden = false;
}
function pickInv(uaid) {
  const b = block(), key = INV_KEY();
  if (!b || !key) return;
  if (key === 'items' && b.mode === 'fixed' && (b.items || []).length >= MAX_SIDE) { toast(tt('Un lot fixe compte {n} items au plus', { n: MAX_SIDE })); return; }
  const i = S.mine.find(x => String(x.uaid) === String(uaid));
  if (!i || (b[key] || []).some(x => String(x.uaid) === String(uaid))) return;
  b[key] = [...(b[key] || []), { uaid: i.uaid, name: i.name, assetId: i.assetId, bundleId: i.bundleId, value: i.value, rap: i.rap, projected: i.projected, thumb: i.thumb }];
  touch(); renderInspector();
  const inp = $('#inv-q');
  if (inp) { inp.focus(); fillInv(); }
}

/** L'inspecteur glisse par-dessus la toile quand un bloc, une liaison ou l'aide est choisi. */
function renderInspector() {
  const el = $('#inspector');
  const open = !!(block() || (S.selLink != null && S.flow.links[S.selLink]));
  el.classList.toggle('open', open);
  if (!open) { el.innerHTML = ''; return; }
  if (S.selLink != null && S.flow.links[S.selLink]) {
    const l = S.flow.links[S.selLink];
    el.innerHTML = `<div class="insp-h"><span class="ico">${ic('swap')}</span><b>${esc(tt('Liaison'))}</b><span class="grow"></span>${closeBtn()}</div>
      <p class="insp-hint">${esc(tt('{a} → {b}', { a: tt(BLOCKS[blockById(l.from)?.type]?.title || '?'), b: tt(BLOCKS[blockById(l.to)?.type]?.title || '?') }))}</p>
      <button class="btn danger" data-cut>${ic('x')}<span>${esc(tt('Couper la liaison'))}</span></button>`;
    return;
  }
  const b = block();
  if (!b) return;
  const def = BLOCKS[b.type];
  let body = '';
  switch (b.type) {
    case 'account':
      if (!S.me) { body = `<p class="err-t">${esc(tt('Connecte-toi sur roblox.com, puis recharge cette page.'))}</p>`; break; }
      {
        // Le stock d'où partent les offres : ce qui est échangeable, ce qui est bloqué (hold), et le RAP en jeu.
        const free = (S.mine || []).filter(i => !i.onHold && !i.unknown && Number(i.value) > 0);
        const hold = (S.mine || []).filter(i => i.onHold).length;
        const top = [...free].sort((a, c) => (Number(c.rap) || 0) - (Number(a.rap) || 0)).slice(0, 8);
        body = `<p>${esc(tt('Connecté en tant que'))} <b>${esc(S.meName || String(S.me))}</b>.</p>
          ${S.mine ? `<div class="acc-stats">
              <div><b class="num">${free.length}</b><small>${esc(tt('échangeables'))}</small></div>
              <div><b class="num">${hold}</b><small>${esc(tt('en hold'))}</small></div>
              <div><b class="num">${fmtNum(sumRap(free))}</b><small>${esc(tt('RAP échangeable'))}</small></div></div>
            ${top.length ? `<div class="field"><span class="lab">${esc(tt('Tes plus gros items'))}</span><div class="tiles">${top.map(i => tileHtml(i)).join('')}</div></div>` : ''}`
          : `<p class="muted">${esc(S.mineErr || tt('Chargement de ton inventaire…'))}</p>`}
          <p class="muted">${esc(tt("Les trades partent de ce compte, depuis ta session Roblox. Pour en changer, connecte-toi à un autre compte sur roblox.com."))}</p>`;
      }
      break;
    case 'give': {
      // « Tout mon inventaire » d'abord : c'est le plus simple (rien à choisir, des exclusions au besoin).
      body = `<div class="opts">${['all', 'pool', 'fixed', 'smart'].map(k => {
        const [n, h] = GIVE_MODES[k], soon = k === 'smart';
        return `<button class="opt${b.mode === k ? ' on' : ''}${soon ? ' soon' : ''}" data-seg="mode" data-v="${k}"${soon ? ' disabled' : ''}>
          <span><b>${esc(tt(n))}${soon ? ` <em class="soon-t">${esc(tt('Bientôt'))}</em>` : ''}</b><small>${esc(tt(h))}</small></span></button>`;
      }).join('')}</div><div style="margin-top:14px"></div>`;
      if (b.mode === 'all') {
        const out = new Set((b.except || []).map(i => String(i.uaid)));
        const left = S.mine ? S.mine.filter(i => !i.onHold && !i.unknown && Number(i.value) > 0 && !out.has(String(i.uaid))).length : null;
        body += numField('max', tt('Items donnés par trade, au plus'), b.max, { min: 1, max: MAX_SIDE })
          + invPicker(b, 'except', { label: tt('Exclusions : jamais données'), add: tt('Ajouter une exclusion'), empty: tt('Aucune exclusion : tout ton inventaire échangeable peut partir.') })
          + (left != null ? `<p class="muted">${esc(tt('{n} items peuvent partir. Chaque joueur reçoit une offre différente, dans ta fourchette de profit.', { n: left }))}</p>` : '');
      } else if (b.mode !== 'smart') {
        body += (b.mode === 'fixed' ? '' : numField('max', tt('Items donnés par trade, au plus'), b.max, { min: 1, max: MAX_SIDE }))
          + invPicker(b, 'items', { label: tt(b.mode === 'fixed' ? 'Le lot' : 'La réserve'), add: tt('Ajouter un de tes items'), empty: tt('Aucun item : ajoute ceux que tu veux donner.') });
      }
      break;
    }
    case 'deals':
      body = `${S.neuronal ? '' : `<p class="warn-t">${esc(tt('Active « Fiches Neuronal » dans Réglages › Valeurs : les Trade ads passent par Neuronal, comme l’onglet Deals.'))}</p>`}
        <div class="field"><span class="lab">${esc(tt('Annonces des'))}</span><div class="tiers">${DEAL_SINCE.map(v =>
          `<button class="tier${Number(b.since) === v ? ' on' : ''}" data-since="${v}">${esc(sinceShort(v))}</button>`).join('')}</div></div>
        <div class="field"><span class="lab">${esc(tt('Note du deal'))}</span><div class="tiers">
          <button class="tier${(b.grades || []).length ? '' : ' on'}" data-grade="">${esc(tt('Toutes'))}</button>${DEAL_GRADES.map(g =>
            `<button class="tier g-${g}${(b.grades || []).includes(g) ? ' on' : ''}" data-grade="${g}">${g}</button>`).join('')}</div>
          <small>${esc(tt('La note que Neuronal donne à l’annonce, comme dans l’onglet Deals.'))}</small></div>
        <div class="field"><span class="lab">${esc(tt('Valeur offerte, au moins'))}</span><div class="tiers">${MIN_VALUES.map(v =>
          `<button class="tier${Number(b.min) === v ? ' on' : ''}" data-minv="${v}">${esc(v ? fmtNum(v) + '+' : tt('Tout'))}</button>`).join('')}</div></div>
        ${itemPicker(b, tt('Seulement les annonces qui proposent un de ces items. Vide : toutes.'), 'offers', tt('Il propose : ce que tu veux recevoir'))}
        ${itemPicker(b, tt('Seulement les annonces qui demandent un de ces items. Vide : toutes.'), 'wants', tt('Il demande : ce que tu peux donner'))}
        <label class="check"><input type="checkbox" data-chk="robux" ${b.robux ? 'checked' : ''}> ${esc(tt('Inclure ceux qui vendent contre des Robux'))}</label>
        ${numField('max', tt('Joueurs contactés, au plus'), b.max, { min: 1, max: SOURCE_CAP, help: tt('Cette source s’arrête après ce nombre de joueurs, les plus récents d’abord.') })}
        <p class="muted">${esc(tt('Avec « L’item qu’il possède », RoNote demande à chaque auteur ce qu’il propose dans son annonce.'))}</p>`;
      break;
    case 'owners':
      body = itemPicker(b, tt('Seuls les inventaires publics donnent leur propriétaire. Les visages (bundles) ne se listent pas.'));
      break;
    case 'rolimons':
      body = itemPicker(b, tt("Sur les très gros items, Rolimon's ne publie que les copies des comptes Premium."))
        + numField('days', tt('Vus en ligne depuis moins de'), b.days, { min: 1, max: 365, unit: tt('j') })
        + numField('held', tt('Ont reçu leur copie depuis moins de'), b.held, { min: 0, max: 3650, unit: tt('j'), help: tt('0 = peu importe') })
        + numField('max', tt('Joueurs contactés par item, au plus'), b.max, { min: 1, max: SOURCE_CAP, help: tt('Les owners vus en ligne le plus récemment d’abord.') });
      break;
    case 'discovery':
      body = `${S.neuronal ? '' : `<p class="warn-t">${esc(tt('Active « Fiches Neuronal » dans Réglages › Valeurs : Profile discovery passe par Neuronal (Premium).'))}</p>`}
        <div class="field"><span class="lab">${esc(tt('Liste'))}</span>${seg('kind', b.kind, Object.entries(DISCOVERY_KINDS).map(([k, v]) => [k, tt(v)]))}</div>
        <div class="field"><span class="lab">${esc(tt('Paliers'))}</span><div class="tiers">
          <button class="tier${(b.tiers || []).length ? '' : ' on'}" data-tier="">${esc(tt('Tous'))}</button>${TIERS.map(k =>
            `<button class="tier t-${k}${(b.tiers || []).includes(k) ? ' on' : ''}" data-tier="${k}"${k === 'ghost' && b.kind === 'classic' ? ' disabled' : ''}>${esc(k)}</button>`).join('')}</div>
          <small>${esc(tt('Ghost : seulement dans la liste Neuronal.'))}</small></div>
        <div class="field"><span class="lab">${esc(tt('Inventaire minimum'))}</span><div class="tiers">${MIN_VALUES.map(v =>
          `<button class="tier${Number(b.min) === v ? ' on' : ''}" data-minv="${v}">${esc(v ? fmtNum(v) + '+' : tt('Tout'))}</button>`).join('')}</div></div>
        <label class="check"><input type="checkbox" data-chk="noStorage" ${b.noStorage !== false ? 'checked' : ''}> ${esc(tt('Exclure les comptes de stockage'))}</label>
        ${numField('max', tt('Joueurs contactés, au plus'), b.max, { min: 1, max: SOURCE_CAP, help: tt('Cette source s’arrête après ce nombre de joueurs, les plus récents d’abord.') })}`;
      break;
    case 'list':
      body = `<div class="field"><label for="user-q">${esc(tt('Ajouter des joueurs'))}</label>
          <div style="display:flex;gap:6px"><input class="inp" id="user-q" placeholder="${esc(tt('Pseudos ou ID, séparés par des espaces'))}" autocomplete="off">
          <button class="btn" id="user-add">${esc(tt('Ajouter'))}</button></div><div id="user-err" class="err-t"></div>
          <div class="chips">${(b.users || []).map((u, n) => `<span class="chip">${esc(u.name || String(u.id))}<button data-rmu="${n}" title="${esc(tt('Retirer'))}">${ic('x')}</button></span>`).join('')}</div></div>`;
      break;
    case 'partners':
      body = numField('days', tt('Joueurs tradés ces derniers jours'), b.days, { min: 1, max: 365, unit: tt('j') });
      break;
    case 'strategy':
      body = `<div class="opts">${Object.entries(STRATEGIES).map(([k, [n, h]]) =>
        `<button class="opt${b.kind === k ? ' on' : ''}" data-seg="kind" data-v="${k}"><span><b>${esc(tt(n))}</b><small>${esc(tt(h))}</small></span></button>`).join('')}</div>
        <div class="field" style="margin-top:14px"><span class="lab">${esc(tt('Comparer sur'))}</span>${seg('basis', b.basis || 'value', Object.entries(BASES).map(([k, v]) => [k, tt(v)]))}
          <small>${esc(tt('« Value et RAP » : la marge doit tenir sur les deux chiffres à la fois.'))}</small></div>`;
      break;
    case 'request':
      body = `<div class="opts">
          <button class="opt${b.mode === 'best' ? ' on' : ''}" data-seg="mode" data-v="best"><span><b>${esc(tt('Le meilleur de son inventaire'))}</b><small>${esc(tt('RoNote choisit chez lui ce qui passe tes règles.'))}</small></span></button>
          <button class="opt${b.mode === 'owned' ? ' on' : ''}" data-seg="mode" data-v="owned"><span><b>${esc(tt("L'item qu'il possède"))}</b><small>${esc(tt('Seulement l’item de la source (Rolimons ou Roblox).'))}</small></span></button></div>
        <div style="margin-top:14px">${numField('max', tt('Items demandés par trade, au plus'), b.max, { min: 1, max: MAX_SIDE })}</div>
        <div class="insp-sec">${ic('ban')}<span>${esc(tt('Ce que tu refuses de recevoir'))}</span></div>
        <div class="field"><label for="f-demand">${esc(tt('Demande minimale'))}</label><select class="inp" id="f-demand" data-k="demand">
          <option value="-1" ${b.demand == null || Number(b.demand) < 0 ? 'selected' : ''}>${esc(tt('Toutes'))}</option>${DEMANDS.map((d, n) =>
          `<option value="${n}" ${n === Number(b.demand) ? 'selected' : ''}>${esc(tt(d))}</option>`).join('')}</select></div>
        <div class="duo">${numField('vmin', tt('Valeur minimale'), b.vmin || 0, { min: 0, step: 100 })}${numField('vmax', tt('Valeur maximale'), b.vmax || 0, { min: 0, step: 100, help: tt('0 = sans limite') })}</div>
        ${[['noProjected', tt('Les projecteds')], ['noRare', tt('Les rares')], ['noFalling', tt('Les items en baisse')]].map(([k, l]) =>
          `<label class="check"><input type="checkbox" data-chk="${k}" ${b[k] ? 'checked' : ''}> ${esc(tt('Refuser : {x}', { x: l }))}</label>`).join('')}`;
      break;
    case 'margin': {
      const proj = activeBlocks(S.flow).some(x => x.type === 'strategy' && x.kind === 'projected');
      body = `<div class="duo">${numField('min', tt('Profit minimum'), b.min, { min: -89, max: 500, unit: '%' })}${numField('max', tt('Profit maximum'), b.max, { min: -89, max: 500, unit: '%' })}</div>
        <p class="muted">${esc(tt('Un minimum négatif = une perte maximale acceptée (ex. −10 % pour un item très demandé). Au-delà du maximum, le joueur refuse presque toujours.'))}</p>
        ${proj ? numField('theirMin', tt('Gain du joueur au RAP, au moins'), b.theirMin, { min: -50, max: 200, unit: '%', help: tt('Projected mass : ce que le joueur voit en lisant le RAP.') }) : ''}`;
      break;
    }
    case 'pace':
      body = numField('delay', tt('Délai entre deux trades'), b.delay, { min: MIN_DELAY, max: 3600, unit: 's', help: tt('30 s au moins. Le délai varie de ±20 % pour ne pas tomber pile.') })
        + numField('maxTrades', tt('Trades par lancement, au plus'), b.maxTrades, { min: 1, max: MAX_TRADES })
        + numField('skipDays', tt('Ne pas relancer un joueur avant'), b.skipDays, { min: 0, max: 90, unit: tt('j'), help: tt('0 = relancer sans attendre') });
      break;
  }
  el.innerHTML = head(b, def) + body + footBtn(b);
}
const closeBtn = () => `<button class="mini insp-x" data-close-insp title="${esc(tt('Fermer'))}">${ic('x')}</button>`;
const head = (b, def) => `<div class="insp-h s${def.stage}"><span class="ico">${ic(def.icon)}</span>
    <span class="insp-t"><small>${esc(tt(STAGES[def.stage]))}</small><b>${esc(tt(def.title))}</b></span>
    <span class="grow"></span>${closeBtn()}</div>
  <p class="insp-hint">${esc(tt(def.hint))}</p>`;
// En bas du panneau : retirer le bloc (le Compte ne se retire pas).
const footBtn = (b) => (b.type === 'account' ? '' : `<div class="insp-foot"><button class="btn ghost danger" data-rm="${esc(b.id)}">${ic('x')}<span>${esc(tt('Retirer ce bloc'))}</span></button></div>`);

function helpHtml() {
  const steps = [
    ['plus', 'Glisse un bloc de la colonne de gauche sur la toile, ou clique-le : il se range et se relie tout seul.'],
    ['swap', 'Tire une liaison depuis le rond à droite d’un bloc jusqu’au bloc suivant. Lâchée dans le vide, elle te propose la suite.'],
    ['x', 'Clique une liaison pour la couper ; tire depuis une entrée reliée pour la détacher.'],
    ['filter', 'Chaque réglage choisi sort en branche sous son bloc : le × d’une pastille l’enlève.'],
    ['radar', 'Commence par une source : liste définie, derniers owners actifs d’un item, Profile discovery…']
  ];
  return `<b class="hp-t">${esc(tt('Comment ça marche'))}</b>
    <div class="howto">${steps.map(([i, s]) => `<div>${ic(i)}<span>${esc(tt(s))}</span></div>`).join('')}</div>
    <p class="muted">${esc(tt('Seuls les blocs reliés à la chaîne du Compte comptent. Molette : zoom ; glisser le fond : se déplacer ; Suppr : retirer la sélection.'))}</p>`;
}

/** L'aide : une bulle au-dessus du « ? », fermée par défaut ; un clic ailleurs la referme. */
function toggleHelp(force) {
  S.help = force ?? !S.help;
  const el = $('#help-pop');
  if (S.help) el.innerHTML = helpHtml();
  el.hidden = !S.help;
  $('#z-help').classList.toggle('on', S.help);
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
  $('#flow-name').addEventListener('input', (ev) => { S.flow.name = ev.target.value.trim() || tt('Mon mass send'); touch({ canvas: false, merge: true }); });
  $('#preview').addEventListener('click', preview);
  $('#start').addEventListener('click', async () => {
    const n = activeBlocks(S.flow).find(b => b.type === 'pace')?.maxTrades ?? 25;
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

  // La colonne des blocs : clic = insertion reliée ; glisser = posé là où on lâche.
  $('#pal').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-type]');
    if (!b) return;
    const there = placed(b.dataset.type);
    if (there) focusBlock(there.id); else insertSmart(b.dataset.type);
  });
  $('#pal').addEventListener('input', (ev) => { if (ev.target.id === 'pal-q') filterPalette(ev.target.value); });
  $('#pal').addEventListener('dragstart', (ev) => {
    const b = ev.target.closest('[data-type]');
    if (!b || placed(b.dataset.type)) { ev.preventDefault(); return; }
    ev.dataTransfer.setData('application/x-ronote-block', b.dataset.type);
    ev.dataTransfer.effectAllowed = 'copy';
  });
  const cv = $('#canvas');
  cv.addEventListener('dragover', (ev) => { if (ev.dataTransfer.types.includes('application/x-ronote-block')) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; } });
  cv.addEventListener('drop', (ev) => {
    const type = ev.dataTransfer.getData('application/x-ronote-block');
    if (!BLOCKS[type]) return;
    ev.preventDefault();
    const w = toWorld(ev);
    dropBlock(type, { x: w.x - NODE_W / 2, y: w.y - PORT_Y });
  });

  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', () => { S.drag = null; renderCanvas(); });
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('click', (ev) => {
    const prm = ev.target.closest('[data-prm]');
    if (prm) {
      const [id, i] = prm.dataset.prm.split(':');
      const b = blockById(id);
      paramsOf(b || {})[Number(i)]?.rm();
      if (b) { touch(); if (S.sel === id) renderInspector(); }
      return;
    }
    const rm = ev.target.closest('#nodes [data-rm]');
    if (rm) { S.sel = rm.dataset.rm; S.selLink = null; removeSelected(); return; }
    if (ev.target.closest('#wire-x')) { removeSelected(); renderInspector(); return; }
    const fx = ev.target.closest('[data-fix]');
    if (fx) { const [k, ...a] = fx.dataset.fix.split(':'); applyFix(k, a.join(':')); return; }
    const go = ev.target.closest('[data-goto]');
    if (go) { focusBlock(go.dataset.goto); return; }
    const qa = ev.target.closest('[data-qa]');
    if (qa && S.quick) { const q = S.quick; closeQuick(); addAt(qa.dataset.qa, q.at, q.from, q.to); }
  });
  $('#z-in').addEventListener('click', () => zoomAt(cv.clientWidth / 2, cv.clientHeight / 2, S.view.z * 1.2));
  $('#z-out').addEventListener('click', () => zoomAt(cv.clientWidth / 2, cv.clientHeight / 2, S.view.z / 1.2));
  $('#z-fit').addEventListener('click', fitView);
  $('#z-help').addEventListener('click', () => toggleHelp());
  $('#tidy').addEventListener('click', () => { S.flow = tidy(S.flow, nodeHeights()); touch(); requestAnimationFrame(fitView); });
  window.addEventListener('resize', () => applyView());

  for (const id of ['#preview-sheet']) {
    $(id).addEventListener('click', (ev) => { if (ev.target === ev.currentTarget || ev.target.closest('[data-close]')) $(id).hidden = true; });
  }
  $('#undo').addEventListener('click', () => histGo(-1));
  $('#redo').addEventListener('click', () => histGo(1));
  document.addEventListener('keydown', (ev) => {
    const typing = ev.target.closest?.('input, textarea, select, [contenteditable]');
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !typing) {
      const k = ev.key.toLowerCase();
      if (k === 'z' || k === 'y') { ev.preventDefault(); histGo(k === 'y' || ev.shiftKey ? 1 : -1); return; }
    }
    if (ev.key === 'Escape') { $('#preview-sheet').hidden = true; closeQuick(); toggleHelp(false); if (S.drag) { S.drag = null; renderCanvas(); } return; }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && !ev.target.closest('input, textarea, select, [contenteditable]')) {
      ev.preventDefault(); removeSelected(); renderInspector();
    }
  });

  const insp = $('#inspector');
  insp.addEventListener('input', (ev) => {
    const b = block();
    if (!b) return;
    const k = ev.target.dataset.k;
    if (k) { b[k] = ev.target.type === 'number' || ev.target.tagName === 'SELECT' ? Number(ev.target.value) : ev.target.value; touch({ merge: ev.target.tagName !== 'SELECT' }); }
    if (ev.target.id === 'inv-q') fillInv();
    if (ev.target.dataset.catq) searchCatalog(ev.target.dataset.catq, ev.target.value);
  });
  insp.addEventListener('change', (ev) => {
    const b = block(); const k = ev.target.dataset.chk;
    if (b && k) { b[k] = ev.target.checked; touch(); }
  });
  insp.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target.id === 'user-q') addUser();
    if (ev.key === 'Enter' && ev.target.id === 'inv-q') { ev.preventDefault(); const f = $('#inv-hits .hit.first'); if (f) pickInv(f.dataset.pick); }
    if (ev.key === 'Escape' && ev.target.id === 'inv-q') { ev.target.value = ''; ev.target.blur(); }
  });
  insp.addEventListener('focusin', (ev) => { if (ev.target.id === 'inv-q') fillInv(); });
  insp.addEventListener('focusout', (ev) => { if (ev.target.id === 'inv-q') setTimeout(() => { if (document.activeElement?.id !== 'inv-q' && $('#inv-hits')) $('#inv-hits').hidden = true; }, 150); });
  insp.addEventListener('pointerdown', (ev) => { if (ev.target.closest('#inv-hits')) ev.preventDefault(); });
  insp.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-close-insp]')) { S.sel = null; S.selLink = null; renderCanvas(); renderInspector(); return; }
    if (ev.target.closest('[data-cut]')) { removeSelected(); renderInspector(); return; }
    const b = block();
    if (!b) return;
    if (ev.target.closest('[data-rm]')) { removeSelected(); return; }
    const s = ev.target.closest('[data-seg]');
    if (s) {
      if (s.disabled) return;
      b[s.dataset.seg] = s.dataset.v;
      if (b.type === 'discovery' && b.kind === 'classic') b.tiers = (b.tiers || []).filter(x => x !== 'ghost');
      touch(); renderInspector(); return;
    }
    const tier = ev.target.closest('[data-tier]');
    if (tier && !tier.disabled) {
      const k = tier.dataset.tier;
      b.tiers = !k ? [] : (b.tiers || []).includes(k) ? b.tiers.filter(x => x !== k) : [...(b.tiers || []), k];
      touch(); renderInspector(); return;
    }
    const mv = ev.target.closest('[data-minv]');
    if (mv) { b.min = Number(mv.dataset.minv); touch(); renderInspector(); return; }
    const pick = ev.target.closest('[data-pick]');
    if (pick && !pick.disabled) { pickInv(pick.dataset.pick); return; }
    const un = ev.target.closest('[data-unpick]'), key = INV_KEY();
    if (un && key) { b[key] = (b[key] || []).filter(i => String(i.uaid) !== un.dataset.unpick); touch(); renderInspector(); return; }
    if (ev.target.closest('[data-unpick-all]') && key) { b[key] = []; touch(); renderInspector(); return; }
    const since = ev.target.closest('[data-since]');
    if (since) { b.since = Number(since.dataset.since); touch(); renderInspector(); return; }
    const grade = ev.target.closest('[data-grade]');
    if (grade) {
      const g = grade.dataset.grade;
      b.grades = !g ? [] : (b.grades || []).includes(g) ? b.grades.filter(x => x !== g) : [...(b.grades || []), g];
      if (b.grades.length === DEAL_GRADES.length) b.grades = [];
      touch(); renderInspector(); return;
    }
    const hit = ev.target.closest('[data-cat]');
    if (hit) {
      const i = JSON.parse(hit.dataset.cat), k = hit.dataset.ck || 'items';
      if (!(b[k] || []).some(x => x.id === i.id)) b[k] = [...(b[k] || []), i];
      touch(); renderInspector(); $('#cat-q-' + k)?.focus(); return;
    }
    const rmi = ev.target.closest('[data-rmi]');
    if (rmi) { const [k, n] = rmi.dataset.rmi.split(':'); b[k].splice(Number(n), 1); touch(); renderInspector(); return; }
    const rmu = ev.target.closest('[data-rmu]');
    if (rmu) { b.users.splice(Number(rmu.dataset.rmu), 1); touch(); renderInspector(); return; }
    if (ev.target.closest('#user-add')) addUser();
  });
}

let catTimer = null;
function searchCatalog(key, q) {
  clearTimeout(catTimer);
  catTimer = setTimeout(async () => {
    const box = $('#cat-hits-' + key);
    if (!box) return;
    if (q.trim().length < 2) { box.innerHTML = ''; return; }
    const r = await send('catalog', { q });
    box.innerHTML = (r?.items || []).map(i => `
      <button class="hit" data-ck="${esc(key)}" data-cat="${esc(JSON.stringify({ id: i.id, name: i.name, thumb: i.thumb || null, value: i.value || 0, rap: i.rap || 0 }))}">${thumb(i.thumb)}
        <span class="n">${esc(i.name)}${i.acronym ? ` <span class="muted">${esc(i.acronym)}</span>` : ''}</span>
        <span class="v num">${fmtNum(i.value)}${i.projected ? ' · P' : ''}</span></button>`).join('') || `<p class="muted">${esc(tt('Aucun item coté ne correspond'))}</p>`;
  }, 200);
}

async function addUser() {
  const inp = $('#user-q');
  const q = inp?.value.trim();
  if (!q) return;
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
  S.neuronal = !!settings?.neuronalLookup;
  fillIcons();
  renderStatic();
  const r = await send('state');
  S.flows = r?.flows || [];
  S.job = r?.job || null;
  S.me = r?.me || null;
  S.meName = r?.meName || '';
  const want = new URLSearchParams(location.search).get('tpl');
  applyView();
  openFlow(want && TEMPLATES[want] ? Object.assign(fromTemplate(want), { name: tt(TEMPLATES[want].name) })
    : S.flows[0] || starterFlow(tt('Mon mass send')));
  bind();
  onStoredChange(['massJob'], 250, (v) => { S.job = v.massJob ?? null; renderRun(); renderButtons(); });
  onStoredChange(['settings'], 250, (v) => { S.neuronal = !!v.settings?.neuronalLookup; if (block()?.type === 'discovery') renderInspector(); });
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
    if (['give', 'account'].includes(block()?.type)) renderInspector();
  }
}

if (document.getElementById('canvas')) boot();   // importé ailleurs (selftest) : rien ne démarre
