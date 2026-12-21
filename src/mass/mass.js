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
import { fmtNum, fmtFull, fmtSigned, escapeHtml as esc } from '../common/utils.js';
import { mountCanvas } from './flow/canvas.js';
import {
  BLOCKS, STAGES, STRATEGIES, BASES, BASE_HINTS, BASE_LOCKED, FALLBACKS, DEMANDS, GIVE_MODES, TEMPLATES, TIERS, DISCOVERY_KINDS, MIN_VALUES, DEAL_GRADES, DEAL_SINCE,
  MAX_SIDE, MIN_DELAY, MAX_TRADES, SOURCE_CAP, SKIP_LABEL, NODE_W, PORT_Y, ITEM_GROUPS, POOL_CAP, inGroup,
  PARTNER_KINDS, PARTNER_SORTS, PRICE_AIMS, SMART_RAP, SMART_MAX, SMART_BOTH, EQUAL_PCT, DRESS_MAX, priceRange, pickPartners, compileSource,
  newBlock, starterFlow, fromTemplate, eliteTemplate, ELITE_SOURCES, ELITE_STRATEGIES, compileFlow, parseUserList, formatUserList, validateFlow, isRunnable, sameCfg, ensureGraph, tidy, eliteUses,
  chainOf, activeBlocks, isSource, portsOf, linkProblem, connect, disconnect, removeBlock, removeBlocks, copyBlocks, pasteBlocks,
  sendRoom, dayKey, ownerId, allBlocks, FLOW_ICONS, cleanMark, hasAlt, altsOf, usedBlocks,
  dressOf, dressPreview, DRESS_DY, DRESS_SHARES, DRESS_KINDS, DRESS_ORDERS, DAY_LIMIT, paceSeen
} from '../common/mass.js';
import { SEND_LIMIT, sentWindow } from '../common/state.js';
import { vaultOf, openSecret, massSecret, holdForMass, releaseMass, secretFromPassword, keepOpen } from '../common/totp.js';
import { pwField } from '../common/pwfield.js';
import { openSetupBeside } from '../common/autocode-beside.js';
import { GUIDE_SECTIONS, INTRO, START, HOW, BLOCK_DOC, WORDS } from './guide.js';
import { simNums, sgn, sgnPct } from '../common/mass-sims.js';

const S = {
  /** L'envoi que montre le panneau : celui choisi, ou l'autre s'il est seul. */
  get job() { return this.jobs[this.view] || this.jobs[1 - this.view] || null; },
  flows: [], flow: null, sel: null, selLink: null, me: null, meName: '', mine: null, mineErr: null,
  // Les deux emplacements d'envoi (le 2e : RoNote Elite) ; `view` : celui que montre le panneau de l'envoi.
  jobs: [null, null], view: 0,
  // open : la fiche du bloc choisi est ouverte (un clic choisit, un double-clic ou Entrée ouvre). help : les explications dépliées ; ext : les extensions ajoutées (« bloc:extension »).
  neuronal: false, open: false, help: new Set(), ext: new Set(), guide: null, cv: null,
  // La toile : plusieurs blocs choisis (au-delà d'un, S.sel est vide), le mode Main, la mini-carte, le presse-papiers.
  picked: new Set(), pics: new Map(), hand: false, minimap: localStorage.getItem('ronote.mass.minimap') === '1', clip: null, pasteN: 0, mouse: null,
  auth: { vault: false, held: false, open: false }   // le code 2FA automatique : activé, lié à l'envoi, déverrouillé
};
let windowId = null;
B.windows?.getCurrent?.().then(w => { windowId = w.id; }, () => {});

const send = (op, extra = {}) => ask({ type: 'ronote:mass', op, ...extra });
const tt = (s, v) => t(s, v);
/** −15 000 / +3 000 : un écart de value, signé. */
const signed = (n) => fmtSigned(Math.round(n), true);
/** Une borne du bloc Profit, dans son unité : « −15 000 R$ » ou « 5 % ». */
const gapTxt = (b, v) => (b.unit === 'abs' ? `${signed(Number(v) || 0)} R$` : `${v} %`);
const translateVars = (v) => v && Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'string' ? tt(x) : x]));
const problems = () => validateFlow(S.flow).map(p => ({ ...p, text: tt(p.msg, translateVars(p.vars)) }));
const thumb = (url) => url ? `<img src="${esc(url)}" alt="" loading="lazy">` : '<span class="ph"></span>';
const blockById = (id) => allBlocks(S.flow).find(b => b.id === id);
/** Le bloc que règlent les gestes de la fiche : le bloc choisi. */
const block = () => blockById(S.sel);
const SNAP = 10;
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

/** L'envoi en cours de ce scénario tourne encore sur ses réglages d'avant les modifications (déplacer un bloc ne compte pas). */
const editedJob = () => { const j = jobOf(S.flow?.id); return j && !sameCfg(compileFlow(S.flow), j.cfg) ? j : null; };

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
  if (!from.length) return;
  to.push(H.cur); H.cur = from.pop(); H.at = 0;
  S.flow = JSON.parse(H.cur);
  if (!blockById(S.sel)) S.sel = null;
  S.selLink = null;
  $('#flow-name').value = S.flow.name;
  closeQuick();
  touch({ record: false }); renderInspector(); renderHist();
}
function renderHist() { if (S.cv && S.flow) renderCanvas(); }

/* --------------------------------- résumés --------------------------------- */
const sinceShort = (v) => (!Number(v) ? '15 min' : Number(v) < 60 ? `${Number(v)} min` : `${Number(v) / 60} h`);
const sinceLabel = (v) => (!Number(v) ? tt('15 dernières minutes') : Number(v) < 60 ? tt('{n} dernières minutes', { n: v })
  : Number(v) === 60 ? tt('dernière heure') : tt('{n} dernières heures', { n: v / 60 }));
const itemNames = (b) => (b.items || []).length ? b.items.map(i => i.name).join(', ') : tt('Aucun item choisi');
function summary(b) {
  switch (b.type) {
    case 'account': return S.me ? tt('{name} · {n} items échangeables', { name: S.meName || S.me, n: S.mine ? S.mine.filter(i => !i.onHold).length : '…' }) : tt('Pas connecté à Roblox');
    case 'compose': {
      const n = (b.items || []).length, w = (b.wants || []).length;
      if (!n && !w) return tt('Rien de composé');
      const rx = (v) => (Number(v) > 0 ? ` + ${fmtNum(v)} R$` : '');
      return tt('{give} contre {get}', { give: (n ? b.items.map(i => i.name).join(', ') : '?') + rx(b.robux), get: (w ? b.wants.map(i => i.name).join(', ') : '?') + rx(b.askRobux) });
    }
    case 'give': {
      if (b.mode === 'smart') return tt('Bientôt disponible');
      if (b.mode === 'proj') {
        const n = (b.items || []).length;
        const say = n ? tt(n > 1 ? (samePrice(b) ? '{n} projecteds, au même prix' : '{n} projecteds, chacun à son prix') : '1 projected, à son prix', { n }) : tt('Aucun projected choisi');
        const d = dressOf(S.flow, b);
        return d ? `${say} · ${tt(d.fillMax === 'smart' ? 'offre habillée (Smart)' : 'offre habillée')}` : say;
      }
      if (b.mode === 'all') {
        const x = (b.except || []).length;
        const head = ITEM_GROUPS[b.group] && b.group !== 'all' ? tt('Tes items « {g} » · jusqu’à {max} par trade', { g: tt(ITEM_GROUPS[b.group][0]), max: b.max })
          : tt('Tout ton inventaire · jusqu’à {max} par trade', { max: b.max });
        return head + (x ? ' · ' + tt(x > 1 ? '{n} exclusions' : '1 exclusion', { n: x }) : '');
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
      if (b.watch !== false) parts.push(tt('en continu'));
      return parts.join(' · ');
    }
    case 'list': return (b.users || []).length ? tt('{n} joueurs', { n: b.users.length }) : tt('Aucun joueur');
    case 'deny': return [b.bots !== false ? tt('Les bots de trade') : '', (b.users || []).length ? tt('{n} joueurs', { n: b.users.length }) : ''].filter(Boolean).join(' + ') || tt('Personne');
    case 'partners': {
      const kinds = Array.isArray(b.kinds) ? b.kinds : Object.keys(PARTNER_KINDS);
      const parts = [kinds.map(k => tt(PARTNER_KINDS[k]?.[0] || k)).join(', ') || tt('Rien de choisi'), tt('Ces {n} derniers jours', { n: b.days })];
      if (Number(b.minTrades) > 1) parts.push(tt('{n} trades et plus', { n: b.minTrades }));
      return parts.join(' · ');
    }
    case 'strategy': return tt(STRATEGIES[b.kind]?.[0] || 'Standard') + ' · ' + (BASE_LOCKED.has(b.kind) ? tt('toi à la value, lui au RAP')
      : gainSay(b.basis));
    case 'fallback': {
      const kinds = (b.kinds || []).filter(k => FALLBACKS[k]);
      return kinds.length ? kinds.map(k => tt(FALLBACKS[k][0])).join(tt(' puis ')) + (b.profit === 'own' ? ' · ' + tt('Profit de {min} % à {max} %', { min: b.min, max: b.max }) : '') : tt('Aucun plan B choisi');
    }
    case 'request': return b.mode === 'owned' ? tt("L'item qu'il possède") : tt('Le meilleur de son inventaire · jusqu’à {max}', { max: b.max });
    case 'margin': return projMode() ? tt('Prix réglé projected par projected (Items donnés)') : b.unit === 'abs' ? tt('De {min} à {max}', { min: gapTxt(b, b.min), max: gapTxt(b, b.max) }) : tt('Profit de {min} % à {max} %', { min: b.min, max: b.max });
    case 'pace': return `${tt('{n} s au moins entre deux trades', { n: b.delay })} · ${stopSay(b)}`;
    case 'auth': return S.auth.held ? tt('Lié : le code part tout seul') : S.auth.vault ? tt('À lier avec ton mot de passe RoNote') : tt('Code 2FA automatique pas encore activé');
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
    case 'deny': set('bots', () => tt('bots non écartés')); list('users', u => u.name || String(u.id)); break;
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
      set('watch', () => tt('s’arrête une fois la liste vidée'));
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
    case 'compose':
      pics('items');
      set('robux', v => `+ ${fmtNum(v)} R$`);
      pics('wants', tt('contre'));
      set('askRobux', v => `+ ${fmtNum(v)} R$`);
      break;
    case 'give':
      set('mode', v => tt(GIVE_MODES[v]?.[0] || v));
      if (b.mode === 'all') { set('group', v => tt(ITEM_GROUPS[v]?.[0] || v)); pics('except', tt('sauf')); } else pics('items');
      if (b.mode !== 'fixed' && b.mode !== 'proj') set('max', v => tt('≤ {n} par trade', { n: v }));
      break;
    case 'strategy':
      set('kind', v => tt(STRATEGIES[v]?.[0] || v));
      if (!BASE_LOCKED.has(b.kind)) set('basis', gainSay);
      break;
    case 'fallback':
      list('kinds', k => tt(FALLBACKS[k]?.[0] || k));
      if ((b.kinds || []).includes('freeup')) { set('giveMin', v => tt('≥ {n} items RAP', { n: v })); set('giveMax', v => tt('≤ {n} items RAP', { n: v })); }
      if ((b.kinds || []).includes('downgrade')) set('getMax', v => tt('≤ {n} demandés', { n: v }));
      set('profit', () => tt('profit {min} % à {max} %', { min: b.min, max: b.max }));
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
      // Revenir au % remet aussi les bornes : −10 000 % n'aurait aucun sens.
      if (b.unit === 'abs') out.push({ g: 'pct', label: tt('en R$'), rm: () => { b.unit = 'pct'; b.min = D.min; b.max = D.max; } });
      set('min', v => tt('min {v}', { v: gapTxt(b, v) }), 'pct');
      set('max', v => tt('max {v}', { v: gapTxt(b, v) }), 'pct');
      set('theirMin', v => tt('lui au RAP ≥ {v} %', { v }));
      set('cancel', () => tt('sans annulation auto'));
      break;
    case 'partners':
      set('days', v => tt('{d}', { d: days(v) }));
      set('minTrades', v => tt('{n} trades et plus', { n: v }));
      set('sort', v => tt(PARTNER_SORTS[v] || v));
      set('max', v => tt('{n} joueurs max', { n: v }));
      break;
    case 'pace':
      set('delay', v => tt('{n} s', { n: v }));
      set('maxTrades', v => tt('{n} trades', { n: v }));
      set('skipDays', v => tt('relance après {d}', { d: days(v) }));
      set('dayMax', v => tt('{n} sur 24 h', { n: v }));
      set('maxHours', v => tt('{n} h au plus', { n: v }));
      break;
  }
  return out;
}

/**
 * Ce que le bloc montre sur la toile (maquette N2, 19 déc.) : la carte ne garde que son nom. Ses items sortent dans un
 * tiroir (`trayOf`), ses réglages en branches (`rowsOf`) : [nom, valeur], la valeur étant un texte, une liste de
 * pastilles, ou `{ html }` pour des tuiles d'items. Les réglages détaillés restent dans sa fiche.
 */
const CHIPS_MAX = 4;
/** Des items en tuiles : les copies d'un même item empilées avec leur nombre, `cap` tuiles au plus (la dernière devient « +N »). */
function itemTiles(list, cap = MAX_SIDE) {
  const groups = new Map();
  for (const i of list || []) {
    const k = String(i.assetId ?? i.bundleId ?? i.id ?? i.name);
    if (groups.has(k)) groups.get(k).n++; else groups.set(k, { i, n: 1 });
  }
  const all = [...groups.values()], shown = all.length > cap ? all.slice(0, cap - 1) : all;
  const rest = (list || []).length - shown.reduce((sum, g) => sum + g.n, 0);
  return shown.map(({ i, n }) => `<span class="mt${n > 1 ? ' stk' : ''}" title="${esc(i.name || '')}">${i.thumb ? `<img src="${esc(i.thumb)}" alt="${esc(i.name || '')}">` : ''}${n > 1 ? `<b>×${n}</b>` : ''}</span>`).join('')
    + (rest > 0 ? `<span class="mt more">+${rest}</span>` : '');
}
function rowsOf(b) {
  const n = (x) => (x || []).length;
  const j = (v) => tt('{n} j', { n: v });
  const pics = (label, list) => (n(list) ? [[label, { html: itemTiles(list, 3) }]] : []);
  switch (b.type) {
    case 'list': return [[tt('Joueurs'), n(b.users) ? String(n(b.users)) : tt('Aucun joueur')]];
    case 'deny': return [[tt('Bots de trade'), tt(b.bots !== false ? 'écartés' : 'contactés')], [tt('Ta liste'), tt('{n} joueurs', { n: n(b.users) })]];
    // Les items choisis sont dans le tiroir : la ligne « Item » ne reste que pour dire qu'il en manque un.
    case 'rolimons': return [...(n(b.items) ? [] : [[tt('Item'), itemNames(b)]]), [tt('En ligne depuis'), j(b.days)]];
    case 'owners': return [...(n(b.items) ? [] : [[tt('Item'), itemNames(b)]]), [tt('Owners'), tt('tous')]];
    case 'discovery': return [[tt('Paliers'), n(b.tiers) ? [...b.tiers] : tt('tous')], [tt('Inventaire'), Number(b.min) > 0 ? '≥ ' + fmtNum(b.min) : tt('tous')]];
    case 'deals': return [[tt('Annonces'), sinceShort(b.since)], [tt('Note'), n(b.grades) ? [...b.grades] : tt('toutes')],
      ...pics(tt('il propose'), b.offers), ...pics(tt('il demande'), b.wants)];
    case 'partners': return [[tt('Période'), j(b.days)], [tt('Au plus'), String(b.max)]];
    case 'account': return [[tt('Échangeables'), S.mine ? String(S.mine.filter(i => !i.onHold).length) : '…'], [tt('Code 2FA'), tt(b.twofa ? 'automatique' : 'à la main')]];
    case 'fallback': { const ks = (b.kinds || []).filter(k => FALLBACKS[k]).map(k => tt(FALLBACKS[k][0])); return [[tt('Essaie'), ks.length ? ks : tt('rien')]]; }
    case 'pace': return [[tt('Entre deux trades'), tt('{n} s au moins', { n: b.delay })], [tt('Arrêt'), stopSay(b)],
      ...(dayCap(b) < DAY_LIMIT ? [[tt('Sur 24 h'), tt('{n} trades au plus', { n: dayCap(b) })]] : [])];
    case 'dress': return [[tt('Nombre'), b.fillMax === 'smart' ? tt('Smart : 1 à {n}', { n: DRESS_MAX }) : tt('{n} items au plus', { n: dressMax(b) })],
      ...(b.must ? [[tt('Projected seul'), tt('jamais')]] : []),
      [tt('Poids'), tt('≤ {n} % du projected', { n: dressShare(b) })],
      ...(dressDemand(b) !== 3 && dressKinds(b) !== 'rap' ? [[tt('Demande'), dressDemand(b) < 0 ? tt('Toutes').toLowerCase() : tt('{d} ou mieux', { d: tt(DEMANDS[dressDemand(b)]) })]] : []),
      ...(DRESS_KINDS[b.kinds] ? [[tt('Genre'), tt(DRESS_KINDS[b.kinds])]] : []),
      [tt('Lesquels'), tt(DRESS_ORDERS[dressOrder(b)]).toLowerCase()],
      ...pics(tt('Seulement'), b.companions), ...pics(tt('Sauf'), b.except)];
    case 'give': {
      // Les exclusions ne comptent que là où RoNote choisit lui-même quoi donner.
      const except = b.mode === 'all' ? pics(tt('Sauf'), b.except) : [];
      if (b.mode === 'proj') return [];
      return [...(b.mode === 'all' && ITEM_GROUPS[b.group] && b.group !== 'all' ? [[tt('Genre'), tt(ITEM_GROUPS[b.group][0])]] : []),
        ...(b.mode === 'fixed' ? [] : [[tt('Par trade'), tt('{n} items au plus', { n: b.max })]]), ...except];
    }
    case 'strategy': return [[tt('Méthode'), tt(STRATEGIES[b.kind]?.[0] || 'Standard')], [tt('Gain en'), BASE_LOCKED.has(b.kind) ? tt('value, lui au RAP') : tt(BASES[b.basis] || 'Value')]];
    case 'request': {
      const asked = paramsOf(b).filter(x => x.g !== 'mode').map(x => x.label);   // le mode est déjà dit dans le tiroir
      return asked.length ? [[tt('Demandés'), asked.length > CHIPS_MAX ? [...asked.slice(0, CHIPS_MAX - 1), '+' + (asked.length - CHIPS_MAX + 1)] : asked]] : [];
    }
    case 'margin': return [[tt('Fourchette'), projMode() ? tt('par projected') : tt('De {min} à {max}', { min: gapTxt(b, b.min), max: gapTxt(b, b.max) })],
      [tt('Devenu perdant'), tt(b.cancel !== false ? 'annulé' : 'laissé')]];
  }
  return [];
}
/** Le tiroir sous le bloc : ses items en grandes tuiles (4 par rangée). Le Trade composé a une rangée par côté du trade. */
const GIVE_TRAY = { pool: 'La réserve', fixed: 'Le lot, tel quel', proj: 'Tes projecteds' };
/** Les réglages d'un Habillage, ramenés à leurs valeurs permises (ce que compileFlow lit). */
const dressMax = (d) => (d.fillMax === 'smart' ? DRESS_MAX : Math.min(DRESS_MAX, Math.max(1, Math.round(Number(d.fillMax) || 2))));
const dressShare = (d) => (DRESS_SHARES.includes(Number(d.share)) ? Number(d.share) : 50);
// « Les plus demandés » n'a pas de sens sur des items RAP seulement (pas de demande) : ce sont alors les plus gros.
const dressOrder = (d) => (!DRESS_ORDERS[d.order] ? 'random' : d.order === 'demand' && dressKinds(d) === 'rap' ? 'top' : d.order);
const dressDemand = (d) => ([-1, 2, 4].includes(Number(d.demand)) ? Number(d.demand) : 3);
const dressKinds = (d) => (DRESS_KINDS[d.kinds] ? d.kinds : d.fillMax === 'smart' ? 'both' : 'value');
/** Le bloc Items donnés sous lequel cet Habillage est branché. */
const hostOf = (d) => S.flow.blocks.find(g => g.type === 'give' && dressOf(S.flow, g) === d) || null;
/** Celui qui reçoit un nouvel Habillage : le bloc choisi, sinon le premier sans habillage (les projecteds d'abord). */
function dressHost(f) {
  const gives = usedBlocks(f).filter(g => g.type === 'give' && !dressOf(f, g));
  return gives.find(g => g.id === S.sel) || gives.find(g => g.mode === 'proj') || gives[0] || null;
}
/** Les limites d'un bloc Limites, telles que compileFlow les lit, et la phrase de son arrêt. */
const dayCap = (b) => Math.min(DAY_LIMIT, Math.max(1, Math.round(Number(b.dayMax) || DAY_LIMIT)));
const stopSay = (b) => {
  const h = Math.max(0, Math.round(Number(b.maxHours) || 0));
  const parts = [endlessFlow() ? '' : tt('après {n} trades', { n: b.maxTrades }), h ? tt('après {n} h', { n: h }) : ''].filter(Boolean);
  return parts.length ? parts.join(` ${tt('ou')} `) : tt('quand tu l’arrêtes');
};
/** Une durée en clair : secondes sous 90 s, minutes ensuite. */
const spanSay = (ms) => (ms < 90e3 ? tt('{n} s', { n: Math.round(ms / 1000) }) : tt('{n} min', { n: Math.round(ms / 60e3) }));
function trayOf(b) {
  const named = (list) => `<div class="tr-l">${itemTiles(list)}${list.length === 1 ? `<span class="tr-n">${esc(list[0].name || '')}</span>` : ''}</div>`;
  const side = (label, list, text, robux = 0) => {
    const k = (list || []).length, rx = Number(robux) > 0 ? `<span class="tr-r">+ ${esc(fmtNum(Number(robux)))} R$</span>` : '';
    return `<div class="tr-h"><span>${esc(label)}</span>${k ? `<span>${esc(tt(k > 1 ? '{n} items' : '1 item', { n: k }))}</span>` : ''}</div>`
      + (k ? named(list).replace(/<\/div>$/, rx + '</div>') : rx ? `<div class="tr-l">${rx}</div>` : `<div class="tr-x">${esc(text)}</div>`);
  };
  const say = (text) => `<div class="tr-x">${esc(text)}</div>`;
  switch (b.type) {
    case 'rolimons': case 'owners': return (b.items || []).length ? named(b.items) : '';
    case 'give': {
      if (b.mode === 'all') return say(tt('Tout ton inventaire'));
      const html = side(tt(GIVE_TRAY[b.mode] || GIVE_TRAY.pool), b.items, tt(b.mode === 'proj' ? 'Aucun projected choisi' : 'Rien de choisi'));
      // Habillé : les places à côté du projected, en pointillés (le bloc Habillage, dessous, dit avec quoi).
      const d = b.mode === 'proj' && (b.items || []).length ? dressOf(S.flow, b) : null;
      return d ? `${html}<div class="tr-l tr-g"><span class="tr-p" aria-hidden="true">+</span>${'<span class="mt gh"></span>'.repeat(dressMax(d))}<span class="tr-gl">${esc(tt('Habillage'))}</span></div>` : html;
    }
    case 'dress': {
      const g = hostOf(b), pv = g && dressPreview(S.flow, g, S.mine);
      if (!pv) return say(tt(!g ? 'À brancher sous Items donnés' : g.mode !== 'proj' ? 'Seulement avec tes projecteds' : !S.mine ? 'Chargement de ton inventaire…' : 'Choisis d’abord un projected'));
      const n = pv.total;
      return `<div class="tr-h"><span>${esc(tt('À côté du projected'))}</span>${n ? `<span>${esc(tt(n > 1 ? '{n} possibles' : '1 possible', { n }))}</span>` : ''}</div>`
        + (n ? `<div class="tr-l">${itemTiles(pv.items)}</div>` : say(tt('Aucun de tes items ne convient')));
    }
    case 'request': return say(b.mode === 'owned' ? tt("L'item qu'il possède") : activeBlocks(S.flow).some(x => x.type === 'strategy' && x.kind === 'flip') ? tt('Des items qui se revendent') : tt('Le meilleur de son inventaire'));
    case 'compose': return `${side(tt('Tu donnes'), b.items, tt('Rien de choisi'), b.robux)}<div class="tr-d"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M7 14l5 5 5-5"/></svg></div>${side(tt('Tu demandes'), b.wants, tt('Rien de choisi'), b.askRobux)}`;
  }
  return '';
}

/* ---------------------------------- côté ---------------------------------- */
/* Ce qu'un scénario fait, en une ligne : d'où viennent les joueurs, et la stratégie. Distingue deux « Projected flip ». */
function flowSummary(f) {
  try {
    const bs = activeBlocks(ensureGraph(structuredClone(f)));
    const src = bs.filter(isSource).map(b => tt(BLOCKS[b.type].title)).join(' + ');
    const st = bs.find(b => b.type === 'strategy');
    return [src, st && STRATEGIES[st.kind] ? tt(STRATEGIES[st.kind][0]) : ''].filter(Boolean).join(' · ') || tt('Rien de relié');
  } catch { return ''; }
}
/** L'envoi qui fait tourner ce scénario, s'il y en a un (en cours ou en pause). */
const jobOf = (id) => S.jobs.find(j => isLive(j) && j.flowId === id) || null;
const liveTag = (j, edited = false) => j ? `<span class="st ${edited ? 'st-edit' : j.status === 'running' ? 'st-run' : 'st-pause'}"><i></i>${esc(tt(j.status === 'running' ? 'En cours' : 'En pause'))}${edited ? `<em> · ${esc(tt('réglages modifiés'))}</em>` : ''}</span>` : '';
/** Un nom libre : « Projected flip », puis « Projected flip 2 »… (les copies ne se confondent plus). */
function uniqName(base) {
  const taken = new Set(S.flows.map(f => f.name));
  if (!taken.has(base)) return base;
  let n = 2; while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}
/** La marque d'un scénario : son icône, ou l'image d'un de ses items (l'avion en papier par défaut). */
const markHtml = (f) => { const m = cleanMark(f?.mark); return m?.startsWith('https:') ? `<img class="fl-pic" src="${esc(m)}" alt="">` : ic(m || 'send'); };
/** Choisir la marque du scénario ouvert : une icône, ou l'image d'un des items qu'il utilise. */
function pickMark() {
  const items = new Map(allBlocks(S.flow).flatMap(b => ['items', 'except', 'companions', 'wants', 'offers'].flatMap(k => b[k] || []))
    .filter(i => cleanMark(i?.thumb)).map(i => [i.thumb, i.name || '']));
  const cur = cleanMark(S.flow.mark) || 'send';
  const cell = (m, inner, label) => `<button class="mk${m === cur ? ' on' : ''}" data-mark="${esc(m)}" title="${esc(label)}" aria-label="${esc(label)}" aria-pressed="${m === cur}">${inner}</button>`;
  const sheet = document.createElement('div');
  sheet.className = 'sheet dlg';
  sheet.innerHTML = `<div class="sheet-card dlg-card" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
    <b id="dlg-t" class="dlg-t">${esc(tt('Icône du scénario'))}</b>
    <div class="mk-g">${FLOW_ICONS.map((k, n) => cell(k, ic(k), tt('Icône {n}', { n: n + 1 }))).join('')}</div>
    ${items.size ? `<p class="dlg-x">${esc(tt('Ou l’image d’un item du scénario'))}</p>
    <div class="mk-g">${[...items].slice(0, 16).map(([src, name]) => cell(src, `<img src="${esc(src)}" alt="">`, name)).join('')}</div>` : ''}
    <div class="dlg-foot"><button class="btn ghost" data-v="0">${esc(tt('Annuler'))}</button></div></div>`;
  const back = document.activeElement, close = () => { sheet.remove(); back?.focus?.(); };
  sheet.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-mark]');
    if (b) { S.flow.mark = b.dataset.mark; touch({ canvas: false }); close(); } else if (ev.target === sheet || ev.target.closest('[data-v]')) close();
  });
  sheet.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') close(); });
  document.body.append(sheet);
  sheet.querySelector('.mk.on')?.focus();
}
const freshId = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

function renderSide() {
  const fl = $('#flows');
  // Ce qui tourne d'abord, puis le reste dans l'ordre enregistré.
  const list = [...S.flows].sort((a, b) => !!jobOf(b.id) - !!jobOf(a.id));
  fl.innerHTML = list.length ? list.map(f => {
    const j = jobOf(f.id), cur = f.id === S.flow?.id ? S.flow : f;
    return `<div class="flow${f.id === S.flow?.id ? ' on' : ''}${j ? ' live' : ''}" data-id="${esc(f.id)}" role="button" tabindex="0">
      ${markHtml(cur)}<span class="ft"><span class="t">${esc(cur.name)}</span><small>${liveTag(j)}${esc(flowSummary(cur))}</small></span>
      <span class="fa"><button class="mini" data-dup="${esc(f.id)}" title="${esc(tt('Dupliquer'))}" aria-label="${esc(tt('Dupliquer'))}">${ic('copy')}</button>
      <button class="mini del" data-del="${esc(f.id)}" title="${esc(tt('Supprimer'))}" aria-label="${esc(tt('Supprimer'))}">${ic('x')}</button></span>
    </div>`;
  }).join('') : `<div class="empty">${esc(tt('Aucun scénario enregistré'))}</div>`;
}

/* Mes modèles : un scénario réglé, gardé pour repartir de lui (stockage local du navigateur, rien ne part). */
const PRESET_MAX = 40;
async function loadPresets() { S.presets = (await B.storage.local.get('massPresets')).massPresets || []; renderPresets(); }
async function storePresets() { await B.storage.local.set({ massPresets: S.presets }); renderPresets(); }
function renderPresets() {
  const el = $('#my-tpls'); if (!el) return;
  const ps = S.presets || [];
  el.innerHTML = `<h5 class="tp-h">${esc(tt('Mes modèles'))}</h5>
    <button class="btn new-flow" id="save-preset">${ic('download')}<span>${esc(tt('Enregistrer ce scénario comme modèle'))}</span></button>
    ${ps.length ? ps.map(p => `<div class="flow preset" data-preset="${esc(p.id)}" role="button" tabindex="0">${ic('star')}
      <span class="ft"><span class="t">${esc(p.name)}</span><small>${esc(flowSummary(p.flow))}</small></span>
      <span class="fa"><button class="mini del" data-pdel="${esc(p.id)}" title="${esc(tt('Supprimer'))}" aria-label="${esc(tt('Supprimer'))}">${ic('x')}</button></span></div>`).join('')
    : `<p class="empty">${esc(tt('Aucun modèle à toi pour l’instant : règle un scénario, puis enregistre-le ici pour repartir de lui en un clic.'))}</p>`}
    <h5 class="tp-h">${esc(tt('Modèles tout prêts'))}</h5>`;
}

function showTab(name) {
  $('#side-tabs').style.setProperty('--i', ['pal', 'flows', 'tpls'].indexOf(name));
  for (const b of document.querySelectorAll('#side-tabs [data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  for (const p of document.querySelectorAll('.side .pane')) p.hidden = p.dataset.pane !== name;
}

function renderStatic() {
  $('#tpls').innerHTML = Object.entries(TEMPLATES).map(([k, v]) =>
    `<button class="tpl" data-tpl="${k}"><b>${esc(tt(v.name))}${eliteTemplate(k) ? ` ${eliteTag()}` : ''}</b><small>${esc(tt(v.hint))}</small></button>`).join('');
  $('#pal').innerHTML = `<div class="add-box pal-q">${ic('search')}<input class="inp" id="pal-q" type="search" autocomplete="off"
      placeholder="${esc(tt('Chercher un bloc'))}" aria-label="${esc(tt('Chercher un bloc'))}"></div>`
    + PALETTE.map(([q, rows]) => `<div class="pal-g ${tone(BLOCKS[rows[0][0]])}"><h5><i class="pal-dot"></i>${esc(tt(q))}</h5><div class="pal-grid">${rows.map(([type, label, sub]) => {
      const d = BLOCKS[type];
      return `<button class="pal-b ${tone(d)}" data-type="${type}" draggable="true" title="${esc(tt(sub) + ' : ' + tt(d.hint))}">
        <span class="ico">${ic(d.icon)}</span><span class="pal-t"><b>${esc(tt(label))}</b>${ELITE_SOURCES.has(type) ? ` ${eliteTag()}` : ''}</span>
        <span class="pal-ok" title="${esc(tt('Déjà dans ton scénario : clique pour l’ouvrir'))}"></span></button>`;
    }).join('')}</div></div>`).join('');
}

/**
 * La palette, par question : à qui envoyer, quoi échanger, à quelles conditions. Une étape déjà
 * dans le scénario porte une coche, et la cliquer l'ouvre au lieu d'en ajouter une seconde.
 */
const PALETTE = [
  ['À qui ?', [
    ['rolimons', 'Owners d’un item', 'Actifs récemment, ou tous'],
    ['discovery', 'Des profils filtrés', 'Profile discovery (Neuronal)'],
    ['deals', 'Qui vient de poster', 'Trade ads (Deals)'],
    ['partners', 'Mes partenaires', 'Tes trades récents'],
    ['list', 'Des joueurs précis', 'Pseudos ou IDs collés']
  ]],
  ['Sauf', [
    ['deny', 'Ne pas contacter', 'Ta liste noire, et les bots']
  ]],
  ['Quoi ?', [
    ['give', 'Items donnés', 'Des items, ou tout ton inventaire'],
    ['compose', 'Trade composé', 'Tes items et des Robux contre les siens'],
    ['dress', 'Habillage', 'Des items à côté de ton projected'],
    ['strategy', 'Stratégie', 'Type d’offre, value ou RAP'],
    ['request', 'Items demandés', 'Ses items, et ce que tu refuses'],
    ['margin', 'Profit', 'Ta fourchette de gain']
  ]],
  ['Sinon · quand', [
    ['fallback', 'Plan B', 'Sur un « Sinon » : d’autres offres à essayer'],
    ['pace', 'Limites', 'Attente, arrêt, trades sur 24 h']
  ]]
];

/** Ce qu'on peut poser (palette, menu d'ajout), et le nom court de chaque bloc dans la phrase du haut. */
const PLACEABLE = new Set(PALETTE.flatMap(([, rows]) => rows.map(r => r[0])));
const PAL_NAME = { ...Object.fromEntries(PALETTE.flatMap(([, rows]) => rows.map(([type, label]) => [type, label]))), owners: 'Owners d’un item' };

/** La couleur d'un bloc : celle de son étape, rouge pour Ne pas contacter. */
const tone = (def) => (def.deny ? 'sx' : `s${def.stage}`);

/** Un bloc de la chaîne déjà posé : la palette le coche et l'ouvre. Un second (un « Sinon ») se tire du rond en haut du premier. */
const placed = (type) => (BLOCKS[type]?.single || !BLOCKS[type]?.target) && S.flow.blocks.find(b => b.type === type);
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
  pruneUnprojected();
  if (fit) setTimeout(fitView, 60);   // le temps que React Flow mesure les blocs
}

/* ---------------------------------- toile ----------------------------------
   React Flow (mass-canvas/, construit en flow/canvas.js) dessine les blocs et les liaisons. Ici, on
   lui donne le scénario tout prêt (textes traduits, icônes, couleurs) et on reçoit ses gestes. */
const fitView = () => S.cv?.fit();
/** Coordonnées de la toile sous un point de l'écran. */
const toWorld = (ev) => S.cv.toWorld(ev.clientX, ev.clientY);

/** Ce que la toile affiche : un bloc = une carte, une liaison = une courbe, déjà mis en forme. */
/** L'icône d'un bloc ; le Compte montre la tête du joueur connecté dès qu'on l'a. */
const faceOf = (b) => (b.type === 'account' && S.meHead ? `<img class="mass-face" src="${esc(S.meHead)}" alt="">` : ic(BLOCKS[b.type].icon));
function canvasModel(probs) {
  const byBlock = new Map();
  for (const p of probs) if (p.block) (byBlock.get(p.block) || byBlock.set(p.block, []).get(p.block)).push(p);
  const live = new Set(usedBlocks(S.flow).map(b => b.id));
  const isAlt = new Set(altsOf(S.flow).map(a => a.block.id));
  const badTo = new Set(probs.filter(p => p.level === 'error' && p.vars?.prev).map(p => p.block));
  // Un bloc choisi seul met fin à la sélection multiple ; un bloc disparu (Ctrl+Z, retrait) en sort.
  if (S.sel) S.picked.clear();
  for (const id of S.picked) if (!blockById(id)) S.picked.delete(id);
  const multi = S.picked.size > 1;
  const nodes = S.flow.blocks.filter(b => BLOCKS[b.type]).map(b => {
    const def = BLOCKS[b.type], ports = portsOf(b.type);
    const ps = byBlock.get(b.id) || [];
    const e = ps.find(p => p.level === 'error'), w = ps.find(p => p.level === 'warn');
    return {
      id: b.id, x: b.x, y: b.y, w: NODE_W, portY: PORT_Y, tone: tone(def), sel: multi ? S.picked.has(b.id) : b.id === S.sel, err: !!e, warn: !!w, off: !live.has(b.id),
      icon: faceOf(b), stage: (isAlt.has(b.id) ? tt('Sinon') + ' · ' : b.type === 'dress' && hostOf(b) ? tt('Avec') + ' · ' : '') + tt(def.label || STAGES[def.stage]), title: b.type === 'account' && S.meName ? S.meName : tt(def.title),
      rows: rowsOf(b), tray: trayOf(b),
      problem: e ? { level: 'error', text: e.text } : w ? { level: 'warn', text: w.text, fix: fixOf(w)?.[0] === 'link' ? tt('Relier') : '' } : null,
      // Un remplaçant (« Sinon ») n'a pas de sortie vers la chaîne : elle continue après le bloc qu'il remplace.
      removable: b.type !== 'account', hasIn: !!ports.in && b.type !== 'fallback', inOff: isAlt.has(b.id), altIn: isAlt.has(b.id) || b.type === 'fallback', hasOut: !!ports.out && !isAlt.has(b.id) && b.type !== 'fallback', hasAlt: hasAlt(b.type), isAlt: isAlt.has(b.id),
      // « Avec » : la sortie du bas d'Items donnés (montrée pour des projecteds, ou déjà reliée), l'entrée du haut de l'Habillage.
      hasPlus: b.type === 'give', plusOn: b.type === 'give' && (b.mode === 'proj' || !!dressOf(S.flow, b)), isPlus: b.type === 'dress'
    };
  });
  const edges = [];
  S.flow.links.forEach((l, i) => {
    const a = blockById(l.from), b = blockById(l.to);
    if (!a || !b) return;
    const cls = [l.alt ? 'alt' : '', l.plus ? 'plus' : '', isSource(a) ? 'src' : '', BLOCKS[a.type]?.deny ? 'deny' : '', live.has(b.id) ? '' : 'off', badTo.has(b.id) && !isSource(a) ? 'bad' : ''].join(' ').trim();
    edges.push({ id: `l${i}:${l.from}>${l.to}`, i, from: l.from, to: l.to, alt: !!l.alt, plus: !!l.plus, cls, sel: i === S.selLink });
  });
  return { nodes, edges, canUndo: H.past.length > 0, canRedo: H.future.length > 0, hand: S.hand, minimap: S.minimap,
    multi: multi ? { ids: [...S.picked], label: tt('{n} blocs', { n: S.picked.size }) } : null,
    single: !multi && S.sel && !S.open && blockById(S.sel) ? { id: S.sel, removable: blockById(S.sel).type !== 'account', dupable: !BLOCKS[blockById(S.sel).type]?.single } : null };
}

function renderCanvas() {
  const probs = problems();
  S.cv?.update(canvasModel(probs));
  renderProblems(probs);
  renderPalette();
  clearTimeout(settleTimer);
  settleTimer = setTimeout(settleDress, 140);   // une fois les blocs mesurés par la toile
}
/**
 * Items donnés grandit avec son tiroir (un projected de plus, les places de l'habillage) : l'Habillage rangé
 * dessous descend d'autant, pour ne jamais passer sous le bloc. Il ne remonte pas tout seul.
 */
let settleTimer = 0;
const DRESS_GAP = 56;
function settleDress() {
  const hs = S.cv?.heights?.();
  if (!hs || !S.flow) return;
  let moved = false;
  for (const g of S.flow.blocks) {
    const d = g.type === 'give' && dressOf(S.flow, g), h = hs.get(g.id);
    if (!d?.id || !h || Math.abs(d.x - g.x) >= NODE_W) continue;
    const y = Math.round(g.y + h + DRESS_GAP);
    if (d.y < y && d.y + (hs.get(d.id) || 0) > g.y) { d.y = y; moved = true; }
  }
  if (moved) { S.cv.update(canvasModel(problems())); touch({ canvas: false, record: false }); }
}

/** Les gestes sur la toile React Flow : chacun modifie le scénario ici, puis la toile est redessinée. */
/**
 * Ce qu'une liaison tirée voulait dire (20 déc., MYd : « que ça se lie intelligemment ») : telle quelle si elle est
 * possible ; sinon « Avec » (vers un Habillage) ou « Sinon » (vers un Plan B, un bloc du même genre), dans le sens
 * tiré ou dans l'autre. On relie d'un rond ordinaire, du corps d'un bloc ou à l'envers : RoNote trouve le bon genre.
 */
function linkPlan(f, a, b, kind = false) {
  // Tirée d'un rond ordinaire : « Avec » et « Sinon » d'abord, ils ne sont possibles que là où ils ont un sens.
  const tries = kind ? [[a, b, kind], [b, a, kind]] : [[a, b, 'plus'], [a, b, true], [a, b, false], [b, a, 'plus'], [b, a, true]];
  return tries.find(t => !linkProblem(f, ...t)) || null;
}
const canvasHandlers = {
  select(id) { closeQuick(); if (S.sel === id && S.selLink == null && !S.picked.size) return; S.sel = id; S.selLink = null; S.open = false; renderCanvas(); renderInspector(); },
  /** Double-clic, Entrée, bouton « Régler » : la fiche du bloc. */
  open(id) { closeQuick(); S.sel = id; S.selLink = null; S.picked.clear(); S.open = true; renderCanvas(); renderInspector(); },
  selectLink(i) { closeQuick(); S.selLink = i; S.sel = null; S.picked.clear(); renderCanvas(); renderInspector(); },
  /** Maj/Ctrl+clic : ajoute le bloc à la sélection, ou l'en retire. */
  toggle(id) {
    closeQuick();
    const ids = new Set(selectedIds());
    ids.has(id) ? ids.delete(id) : ids.add(id);
    pickIds([...ids]);
  },
  /** La fin d'un rectangle de sélection. */
  pick(ids) { if (!ids.length) { canvasHandlers.clear(); return; } closeQuick(); pickIds(ids); },
  clear() {
    // Une liaison lâchée dans le vide finit par un clic sur le fond : il ne doit pas refermer le menu qu'elle vient d'ouvrir.
    if (S.quick && Date.now() - S.quick.t < 400) return;
    closeQuick();
    if (S.sel || S.selLink != null || S.picked.size) { S.sel = null; S.selLink = null; S.open = false; S.picked.clear(); renderCanvas(); renderInspector(); }
  },
  // Lâché(s) où on les a lâchés, sans aimant (rien ne saute) ; Ranger aligne tout d'un coup.
  moveMany(list) {
    let moved = false;
    for (const { id, x, y } of list) {
      const b = blockById(id), nx = Math.round(x), ny = Math.round(y);
      if (b && (b.x !== nx || b.y !== ny)) { b.x = nx; b.y = ny; moved = true; }
    }
    if (moved) touch();
  },
  duplicate() { duplicateSel(); },
  /** Aligner : les blocs choisis sur la même ligne (la hauteur du plus haut), dans leur ordre de gauche à droite. */
  align() {
    const bs = selectedIds().map(blockById).filter(Boolean);
    if (bs.length < 2) return;
    const y = Math.min(...bs.map(b => b.y));
    bs.forEach(b => { b.y = y; });
    touch();
  },
  removePicked() { removeSelected(); renderInspector(); },
  setHand(on) { S.hand = !!on; renderCanvas(); },
  toggleMap() { S.minimap = !S.minimap; localStorage.setItem('ronote.mass.minimap', S.minimap ? '1' : '0'); renderCanvas(); },
  keys() { openGuide('keys'); },
  connect(a, b, alt = false) {
    const plan = linkPlan(S.flow, a, b, alt), bad = !plan && linkProblem(S.flow, a, b, alt);
    if (bad) { toast(tt(bad.msg, translateVars(bad.vars))); renderCanvas(); return; }
    S.flow = connect(S.flow, ...plan);
    touch();
  },
  reconnect(i, a, b) {
    const l = S.flow.links[i];
    if (!l) return;
    const g = disconnect(S.flow, l.from, l.to);
    const kind = l.plus ? 'plus' : !!l.alt;
    const plan = linkPlan(g, a, b, kind), bad = !plan && linkProblem(g, a, b, kind);
    if (bad) { toast(tt(bad.msg, translateVars(bad.vars))); renderCanvas(); return; }
    S.flow = connect(g, ...plan); S.selLink = null;
    touch();
  },
  removeLink(i) { S.selLink = i; removeSelected(); renderInspector(); },
  remove(id) { S.sel = id; S.selLink = null; removeSelected(); },
  fix(id) { applyFix('link', id); },
  quickAdd({ from = null, to = null, alt = false, clientX, clientY }) {
    // « Avec » lâché dans le vide : un seul bloc possible, il se pose là.
    if (alt === 'plus') { const at = toWorld({ clientX, clientY }); addAt('dress', { x: at.x - NODE_W / 2, y: at.y }, from, null, 'plus'); return; }
    openQuickAdd({ clientX, clientY }, from, to, alt);
  },
  undo: () => histGo(-1),
  redo: () => histGo(1),
  tidy() { S.flow = tidy(S.flow, S.cv.heights()); touch(); requestAnimationFrame(() => S.cv.fit(300)); }
};

function mountFlow() {
  S.cv = mountCanvas($('#flow'), canvasHandlers, {
    remove: tt('Retirer'), ready: tt('Prêt'), input: tt('Entrée'), output: tt('Sortie : tire une liaison'), cut: tt('Couper la liaison'),
    zoomIn: tt('Zoomer'), zoomOut: tt('Dézoomer'), zoom: tt('Zoom'), reset: tt('Zoom à 100 %'), fit: tt('Tout voir'),
    undo: tt('Annuler (Ctrl+Z)'), redo: tt('Rétablir (Ctrl+Y)'), tidy: tt('Ranger les blocs (L)'),
    modeSelect: tt('Sélection (V) : glisse le fond pour choisir plusieurs blocs'), modeHand: tt('Main (H) : glisse le fond pour te déplacer'),
    minimap: tt('Mini-carte (M)'), keys: tt('Raccourcis clavier (?)'),
    dupe: tt('Dupliquer (Ctrl+D)'), dupeShort: tt('Dupliquer'), align: tt('Aligner sur une ligne'), alignShort: tt('Aligner'),
    removeMany: tt('Retirer ces blocs (Suppr)'), removeShort: tt('Retirer'),
    settings: tt('Régler'), settingsTip: tt('Ouvrir les réglages (double-clic ou Entrée)'), removeOne: tt('Retirer ce bloc (Suppr)'),
    alt: tt('Sinon : tire une liaison vers le bloc à essayer à la place quand aucune offre n’est trouvée'), altShort: tt('Sinon'),
    plus: tt('Avec : tire une liaison vers l’Habillage, les items qui partent à côté de ton projected'), plusShort: tt('Avec')
  }, (a, b, alt = false) => a !== b && !!linkPlan(S.flow, a, b, alt));
}

function renderProblems(probs) {
  const el = $('#probs');
  const shown = probs.filter(p => p.level === 'error' || p.level === 'warn');
  if (!shown.length && eliteLocked()) {
    el.className = 'cv-probs ok elite';
    el.innerHTML = `${ic('lock')} ${esc(tt(ELITE_MSG))}`;
    return;
  }
  if (!shown.length) {
    el.className = `cv-probs ok${jobOf(S.flow?.id) ? ' mute' : ''}`;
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
  if (p.block && /^(Source non reliée|Bloc non relié|Habillage pas branché|Plan B pas branché|« \{name\} » n’est pas relié)/.test(p.msg)) return ['link', p.block, tt('Relier')];
  if (p.block) return ['goto', p.part || p.block, tt('Ouvrir')];
  return null;
}
function applyFix(kind, arg) {
  if (kind === 'add') { insertSmart(arg); return; }
  if (kind === 'goto') { focusBlock(arg); return; }
  const b = blockById(arg);
  if (!b) return;
  const g = linkLogical(S.flow, b);
  if (g === S.flow) { toast(tt('Pas de place logique pour ce bloc : relie-le à la main.')); focusBlock(arg); return; }
  S.flow = g; S.sel = b.id; S.selLink = null; S.open = true;
  touch(); renderInspector();
}

let toastTimer = null;
/** Un message court en haut de la toile : rouge (refus) par défaut, bleu pour une action réussie (`ok`). */
function toast(text, kind = '') {
  const el = $('#toast');
  el.textContent = text; el.hidden = false; el.className = `toast ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

/* ------------------------- plusieurs blocs à la fois ------------------------- */
/** Les blocs choisis : la sélection multiple, sinon le bloc ouvert dans l'inspecteur. */
const selectedIds = () => (S.picked.size > 1 ? [...S.picked] : S.sel ? [S.sel] : []);
/** Choisit ces blocs : un seul ouvre l'inspecteur, plusieurs montrent la barre flottante. */
function pickIds(ids) {
  S.selLink = null;
  S.open = false;
  if (ids.length === 1) { S.sel = ids[0]; S.picked.clear(); } else { S.sel = null; S.picked = new Set(ids); }
  renderCanvas(); renderInspector();
}
const titlesOf = (types) => [...new Set(types)].map(t => tt(BLOCKS[t]?.title || t)).join(', ');
function copySel() {
  const clip = copyBlocks(S.flow, selectedIds());
  if (!clip.blocks.length) return false;
  S.clip = clip; S.pasteN = 0;
  return true;
}
/** Colle (Ctrl+V) ou duplique (Ctrl+D) : les copies, décalées, deviennent la sélection. */
function pasteClip(clip, d) {
  const r = pasteBlocks(S.flow, clip, d, d);
  if (r.skipped.length) toast(tt('Déjà dans le scénario, un seul possible : {names}', { names: titlesOf(r.skipped) }));
  if (!r.ids.length) return;
  S.flow = r.flow;
  // Une source collée seule se relie au Compte, comme posée depuis la colonne.
  for (const id of r.ids) if (isSource(blockById(id)) && !S.flow.links.some(l => l.from === id)) S.flow = linkLogical(S.flow, blockById(id));
  touch({ canvas: false });
  pickIds(r.ids);
  if (!r.skipped.length) toast(tt(r.ids.length > 1 ? '{n} blocs ajoutés' : '1 bloc ajouté', { n: r.ids.length }), 'ok');
}
function duplicateSel() {
  const clip = copyBlocks(S.flow, selectedIds());
  if (!clip.blocks.length) { toast(tt('Rien à dupliquer : choisis un bloc (le Compte est unique).')); return; }
  pasteClip(clip, 40);
}
/** Les flèches : la sélection bouge de 10 (Maj : 50). Un seul pas d'annulation tant qu'on appuie. */
function nudge(dx, dy) {
  const bs = selectedIds().map(blockById).filter(Boolean);
  if (!bs.length) return false;
  bs.forEach(b => { b.x += dx; b.y += dy; });
  touch({ merge: true });
  return true;
}
/** Tab / Maj+Tab : le bloc suivant ou précédent (les sources, puis la chaîne), centré. */
function cycleBlock(dir) {
  const order = [...S.flow.blocks.filter(isSource), ...chainOf(S.flow)];
  const rest = S.flow.blocks.filter(b => !order.includes(b));
  const all = [...order, ...rest];
  if (!all.length) return;
  const at = all.findIndex(b => b.id === S.sel);
  focusBlock(all[(at + dir + all.length) % all.length].id, false);
}

/** Centre la toile sur un bloc et le choisit ; `open` : sa fiche s'ouvre aussi. */
function focusBlock(id, open = true) {
  const b = blockById(ownerId(id));
  if (!b) return;
  S.sel = b.id; S.selLink = null; S.open = open;
  S.cv?.focus(b.x + NODE_W / 2, b.y + 50);
  renderCanvas(); renderInspector();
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
/**
 * Un bloc de l'offre que la chaîne a déjà (un second Profit…), ou un Plan B (sur la Stratégie, sinon le premier bloc de
 * l'offre) : le bout de la branche « Sinon » où il se branche. Rien si sa place est sur la chaîne.
 */
function altTail(f, b) {
  const chain = chainOf(f).filter(c => c.id !== b.id);
  let at = b.type === 'fallback' ? chain.find(c => c.type === 'strategy') || chain.find(c => hasAlt(c.type)) : hasAlt(b.type) ? chain.find(c => c.type === b.type) : null;
  for (let n = 0, l; at && n < 50 && (l = f.links.find(x => x.alt && x.from === at.id)); n++) at = f.blocks.find(x => x.id === l.to) || at;
  return at || null;
}
/**
 * Un Habillage ou un Plan B resté sans attache se rebranche tout seul dès qu'un bloc est ajouté ou retiré (20 déc.) :
 * remettre un bloc Items donnés reprend l'Habillage qui attendait. Jamais après « Couper la liaison » : c'est voulu.
 */
function adopt(f) {
  for (const b of f.blocks) if ((b.type === 'dress' || b.type === 'fallback') && !f.links.some(l => l.to === b.id)) f = linkLogical(f, b);
  return f;
}
function linkLogical(f, b) {
  const def = BLOCKS[b.type];
  const chain = chainOf(f).filter(c => c.id !== b.id);
  if (!chain.length || def.soon) return f;
  if (def.target) return connect(f, b.id, chain[0].id);
  if (b.type === 'dress') { const g = dressHost(f); return g ? connect(f, g.id, b.id, 'plus') : f; }
  const tail = altTail(f, b);
  if (tail) return connect(f, tail.id, b.id, true);
  const after = chain.filter(c => BLOCKS[c.type].stage <= def.stage && c.type !== 'pace').at(-1);
  if (!after) return f;
  const next = f.links.find(l => l.from === after.id && !l.alt)?.to;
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
  S.flow = adopt(g); S.sel = nb.id; S.selLink = null; S.open = true;
  if (g !== f) {
    const to = g.links.find(l => l.from === nb.id)?.to, inn = g.links.find(l => l.to === nb.id);
    const other = blockById(BLOCKS[type].target ? to : inn?.from);
    if (other) toast(tt(inn?.alt ? 'Branché sur le « Sinon » de « {name} »' : 'Relié à « {name} »', { name: tt(BLOCKS[other.type].title) }), inn?.alt ? 'ok' : '');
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
  const links = S.flow.links.map(l => ({ ...l, from: l.from === old.id ? nb.id : l.from, to: l.to === old.id ? nb.id : l.to }));
  S.flow = { ...S.flow, blocks: [...S.flow.blocks.filter(b => b.id !== old.id), nb], links };
  S.sel = nb.id; S.selLink = null; S.open = true;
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
  } else if (type === 'dress') {
    // L'Habillage : sous le bloc Items donnés qu'il habille.
    const g = dressHost(f);
    nb = newBlock(type, freeSpot(g ? g.x : 340, g ? g.y + (S.cv?.heights?.().get(g.id) || DRESS_DY - DRESS_GAP) + DRESS_GAP : 300));
    f = { ...f, blocks: [...f.blocks, nb] };
    if (g) f = connect(f, g.id, nb.id, 'plus');
  } else if (altTail(f, { id: '', type })) {
    // Le Plan B : au-dessus du bloc dont il prend le « Sinon ».
    const tail = altTail(f, { id: '', type });
    nb = newBlock(type, freeSpot(tail.x, tail.y - 190));
    f = connect({ ...f, blocks: [...f.blocks, nb] }, tail.id, nb.id, true);
  } else {
    const sel = chain.find(b => b.id === S.sel);
    const after = sel && sel.type !== 'pace' && BLOCKS[sel.type].stage <= def.stage ? sel
      : chain.filter(b => BLOCKS[b.type].stage <= def.stage && b.type !== 'pace').at(-1);
    const next = after && S.flow.links.find(l => l.from === after.id && !l.alt)?.to;
    nb = newBlock(type, freeSpot(after ? after.x + 150 : 340, after ? after.y + 130 : 300));
    f = { ...f, blocks: [...f.blocks, nb] };
    if (after) {
      f = connect(f, after.id, nb.id);
      if (next && !linkProblem(f, nb.id, next)) f = connect(f, nb.id, next);
    }
  }
  S.flow = adopt(f); S.sel = nb.id; S.selLink = null; S.open = true;
  touch(); renderInspector();
}

/**
 * Pose un bloc. Tiré d'une sortie déjà reliée (ou vers une entrée déjà
 * reliée), il s'intercale : l'ancien voisin est rattaché au nouveau bloc.
 */
function addAt(type, at, linkFrom = null, linkTo = null, alt = false) {
  const nb = newBlock(type, { x: snap(at.x), y: snap(at.y) });
  let f = { ...S.flow, blocks: [...S.flow.blocks, nb] };
  if (alt === 'plus') {
    const root = blockById(linkFrom), had = dressOf(S.flow, root);
    if (had?.id) { focusBlock(had.id); return; }   // déjà habillé : on ouvre le sien
    if (root && Math.abs(nb.x - root.x) < 70) nb.x = root.x;
    S.flow = connect(f, linkFrom, nb.id, 'plus'); S.sel = nb.id; S.selLink = null; S.open = true;
    touch(); renderInspector();
    return;
  }
  if (alt) {
    // Lâché à peu près au-dessus du bloc : pile au-dessus, la liaison monte droit.
    const root = blockById(linkFrom);
    if (root && Math.abs(nb.x - root.x) < 70) nb.x = root.x;
    // Tiré d'un « Sinon » déjà relié : le nouveau bloc s'essaie avant l'ancien remplaçant.
    const was = f.links.find(l => l.alt && l.from === linkFrom)?.to;
    f = connect(f, linkFrom, nb.id, true);
    if (was && !linkProblem(f, nb.id, was, true)) f = connect(f, nb.id, was, true);
    S.flow = f; S.sel = nb.id; S.selLink = null; S.open = true;
    touch(); renderInspector();
    return;
  }
  const oldNext = linkFrom && f.links.find(l => l.from === linkFrom && !l.alt)?.to;
  const oldPrev = linkTo && f.links.find(l => l.to === linkTo && !l.alt && !isSource(blockById(l.from)))?.from;
  if (linkFrom) f = connect(f, linkFrom, nb.id);
  if (linkTo) f = connect(f, nb.id, linkTo);
  if (oldNext && !linkProblem(f, nb.id, oldNext)) f = connect(f, nb.id, oldNext);
  if (oldPrev && portsOf(type).in && !linkProblem(f, oldPrev, nb.id)) f = connect(f, oldPrev, nb.id);
  S.flow = adopt(f); S.sel = nb.id; S.selLink = null; S.open = true;
  touch(); renderInspector();
}

/** Liaison lâchée dans le vide : les blocs qui peuvent la prolonger. */
function openQuickAdd(ev, from, to, alt = false) {
  const at = toWorld(ev);
  const has = new Set(S.flow.blocks.map(b => b.type));
  const ref = blockById(from || to);
  // Sans liaison (double-clic sur le fond, touche A) : tous les blocs qu'on peut encore poser.
  const fits = Object.entries(BLOCKS).filter(([type, d]) => {
    if (type === 'account' || !PLACEABLE.has(type) || d.soon || (d.single && has.has(type))) return false;
    // D'un « Sinon » : ce qui peut remplacer ce bloc (le même genre, ou un Plan B).
    if (alt) return !linkProblem({ ...S.flow, blocks: [...S.flow.blocks, { id: '?', type }] }, from, '?', true);
    const p = portsOf(type);
    if (!ref) return true;
    if (type === 'fallback' || placed(type)) return false;   // déjà sur la chaîne : un second se tire d'un « Sinon »
    return from ? p.in && d.stage >= BLOCKS[ref.type].stage : p.out && d.stage <= BLOCKS[ref.type].stage;
  });
  if (!fits.length) return;
  const el = $('#qadd');
  const r = $('#canvas').getBoundingClientRect();
  el.style.left = `${Math.min(ev.clientX - r.left, r.width - 250)}px`;
  el.style.top = `${Math.min(ev.clientY - r.top, r.height - 320)}px`;
  el.innerHTML = `<div class="qadd-h">${esc(tt(alt ? 'Sinon, à la place' : from ? 'Ajouter après' : to ? 'Ajouter avant' : 'Ajouter ici'))}</div>
    <div class="add-box qadd-q">${ic('search')}<input class="inp" id="qadd-q" autocomplete="off" spellcheck="false" placeholder="${esc(tt('Chercher un bloc'))}"></div>
    <div class="qadd-list">${fits.map(([type, d]) =>
    `<button class="qa ${tone(d)}" data-qa="${type}" data-q="${esc((tt(d.title) + ' ' + d.title).toLowerCase())}"><span class="ico">${ic(d.icon)}</span>${esc(tt(d.title))}</button>`).join('')}</div>`;
  el.hidden = false;
  el.querySelector('#qadd-q').focus({ preventScroll: true });
  // D'un « Sinon » : le bloc se pose au-dessus du point lâché (la liaison arrive par son bas).
  S.quick = { at: alt ? { x: at.x - NODE_W / 2, y: at.y - 130 } : from ? { x: at.x, y: at.y - PORT_Y } : to ? { x: at.x - NODE_W, y: at.y - PORT_Y } : { x: at.x - NODE_W / 2, y: at.y - PORT_Y },
    from, to, alt, free: !ref, t: Date.now() };
}
const closeQuick = () => { $('#qadd').hidden = true; S.quick = null; };

function removeSelected() {
  if (S.selLink != null) {
    const l = S.flow.links[S.selLink];
    if (l) { S.flow = disconnect(S.flow, l.from, l.to); S.selLink = null; touch(); }
    return;
  }
  if (S.picked.size > 1) {
    const ids = [...S.picked].filter(id => blockById(id) && blockById(id).type !== 'account');
    if (!ids.length) return;
    S.flow = adopt(removeBlocks(S.flow, ids)); S.picked.clear();
    toast(tt(ids.length > 1 ? '{n} blocs retirés (Ctrl+Z pour revenir)' : '1 bloc retiré (Ctrl+Z pour revenir)', { n: ids.length }), 'ok');
    touch();
    return;
  }
  const b = block();
  if (!b || b.type === 'account') return;
  S.flow = adopt(removeBlock(S.flow, b.id)); S.sel = null;
  touch(); renderInspector();
}

/* -------------------------------- inspecteur -------------------------------- */
// Un nombre, avec − et + de chaque côté (`inc` : le pas des boutons, `step` : celui de la saisie).
const numIn = (key, val, { min, max, step = 1, inc = step, unit = '' } = {}) => `<div class="num-in"><button class="stp" data-stp="${key}" data-d="${-inc}" tabindex="-1" aria-label="−${inc}">−</button>
      <div class="unit"><input class="inp" type="number" id="f-${key}" data-k="${key}" value="${esc(val)}"
        ${min != null ? `min="${min}"` : ''} ${max != null ? `max="${max}"` : ''} step="${step}">${unit ? `<span>${esc(unit)}</span>` : ''}</div>
      <button class="stp" data-stp="${key}" data-d="${inc}" tabindex="-1" aria-label="+${inc}">+</button></div>`;
const numField = (key, label, val, o = {}) => `<div class="field"><label for="f-${key}">${esc(label)}</label>${numIn(key, val, o)}</div>`;
const seg = (key, val, opts) => `<div class="seg">${opts.map(([v, l]) =>
  `<button data-seg="${key}" data-v="${esc(v)}" class="${String(val) === String(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
// Un item du catalogue (sources par item, Trade ads) : une recherche, puis la sélection en vignettes.
const itemPicker = (b, help, key = 'items', label = tt('Chercher un item')) => sideCapped(b, key) && (b[key] || []).length >= MAX_SIDE
  ? `<div class="field"><div class="tiles">${b[key].map((i, n) => tileHtml(i, `data-rmi="${key}:${n}"`)).join('')}</div><p class="muted">${esc(tt('Roblox : {n} items au plus de chaque côté', { n: MAX_SIDE }))}</p></div>`
  : `<div class="field"><label for="cat-q-${key}">${esc(label)}</label>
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
// Un côté du trade écrit à la main (lot fixe, Trade composé) : Roblox n'accepte pas plus de MAX_SIDE items.
const sideCapped = (b, key) => (key === 'items' && (b.mode === 'fixed' || b.type === 'compose')) || (key === 'wants' && b.type === 'compose');
/** Des Robux : un petit champ sur une ligne, pas un compteur pleine largeur (vide = 0). */
const robuxField = (key, label, val) => `<label class="rbx-row" for="f-${key}"><span>${esc(label)}</span>
  <span class="rbx"><b>R$</b><input class="inp num" type="number" id="f-${key}" data-k="${key}" value="${Number(val) > 0 ? Number(val) : ''}" min="0" step="1" placeholder="0" inputmode="numeric"></span></label>`;
function invPicker(b, key, { label, add, empty }) {
  const list = b[key] || [];
  const full = sideCapped(b, key) && list.length >= MAX_SIDE;
  const rows = list.map(i => tileHtml(i, `data-unpick="${esc(String(i.uaid))}"`)).join('');
  return `<div class="field inv" data-inv="${key}">
      ${label || list.length ? `<div class="lab-row">${label ? `<span class="lab">${esc(label)}</span>` : '<span></span>'}${list.length ? `<span class="lab-r num">${esc(tt('{n} · RAP {v}', { n: list.length, v: fmtNum(sumRap(list)) }))}</span>` : ''}</div>` : ''}
      ${list.length ? `<div class="tiles">${rows}</div>` : `<p class="muted sel-empty">${esc(empty)}</p>`}
      ${full ? `<p class="muted">${esc(tt('Roblox : {n} items au plus de chaque côté', { n: MAX_SIDE }))}</p>` : S.mine ? `<button class="btn pk-open${S.pick?.key === key ? ' on' : ''}" data-open-picker="${key}">${ic('plus')}<span>${esc(add)}</span></button>`
        : `<p class="muted">${esc(S.mineErr || tt('Chargement de ton inventaire…'))}</p>`}
      ${list.length > 1 ? `<button class="link-btn" data-unpick-all>${esc(tt('Tout retirer'))}</button>` : ''}</div>`;
}
/* ------------------------- Projected flip : les prix -------------------------
   Tous mes projecteds, une case pour chacun ; coché, son prix : perte acceptée, égal ou overpay, en value ou
   en RAP (rangé sur l'entrée de `items` : aim, amt, on ; common/mass.js priceRange en fait la fourchette). */
const projMode = () => activeBlocks(S.flow).some(x => x.type === 'give' && x.mode === 'proj');
const worthIn = (i, on) => (on === 'rap' ? Number(i.rap) || Number(i.value) || 0 : Number(i.value) || 0);
/** Ce que le joueur doit te donner, en clair : de … à …, dans la base choisie. */
function priceSay(i, p) {
  const r = priceRange(p), w = worthIn(i, r.basis);
  if (r.aim === 'smart' && r.basis === 'rap') return esc(tt('Le plus de RAP possible pour toi (jusqu’à +{m} %), et lui voit un trade égal en value, à {e} % près.',
    { m: SMART_MAX, e: EQUAL_PCT }));
  if (r.aim === 'smart' && r.basis === 'both') return esc(tt('Tu gagnes en value et en RAP à la fois, jusqu’à +{m} % chacun, les deux gains équilibrés. Le joueur ne voit de gain nulle part : RoNote reste sur un petit écart.',
    { m: SMART_BOTH }));
  if (r.aim === 'smart') return esc(tt('Le plus de value possible pour toi (jusqu’à +{m} %), et lui voit au moins +{p} % au RAP : tu demandes au plus {r} de RAP.',
    { m: SMART_MAX, p: SMART_RAP, r: fmtFull(Math.floor(worthIn(i, 'rap') / (1 + SMART_RAP / 100))) }));
  const at = (m) => Math.round(r.unit === 'abs' ? w + m : w * (1 + m / 100));
  return esc(tt('Tu reçois de {lo} à {hi} en {b}', { lo: fmtFull(at(r.min)), hi: fmtFull(at(r.max)), b: tt(BASES[r.basis]) }));
}
/** Les boutons d'un prix (perte, égal, overpay, Smart ; value, RAP). `id` « * » : le prix commun à tous les projecteds cochés. */
function ruleHtml(p, id) {
  const aim = PRICE_AIMS[p.aim] ? p.aim : 'equal', on = p.on === 'rap' ? 'rap' : 'value';
  return `<div class="seg pj-aim">${Object.entries(PRICE_AIMS).map(([k, [n, h]]) =>
      `<button class="a-${k}${aim === k ? ' on' : ''}" data-pjaim="${k}" data-pj="${id}" title="${esc(tt(h))}">${esc(tt(n))}</button>`).join('')}</div>
    ${aim === 'equal' || aim === 'smart' ? '' : `<label class="unit pj-amt"><input class="inp" type="number" min="0" step="100" value="${Number(p.amt) || 0}" data-pjamt="${id}"
      aria-label="${esc(tt(aim === 'loss' ? 'Perte acceptée, au plus' : 'Overpay voulu, au moins'))}"><span>R$</span></label>`}
    <div class="seg pj-on"${aim === 'smart' ? ` title="${esc(tt('Ce que tu gagnes'))}"` : ''}>${['value', 'rap'].map(k =>
      `<button class="${(on === 'both' ? 'value' : on) === k ? 'on' : ''}" data-pjon="${k}" data-pj="${id}">${esc(tt(BASES[k]))}</button>`).join('')}</div>`;
}
function projRow(i, p, shared = false) {
  const id = esc(String(i.uaid));
  const tag = i.gone ? tt('plus dans ton inventaire') : i.onHold ? tt('en hold') : p?.manual ? tt('ajouté à la main') : '';
  const say = p ? `<p class="pj-say" data-pjsay="${id}">${priceSay(i, p)}</p>` : '';
  const rule = !p ? '' : shared ? `<div class="pj-rule">${say}</div>` : `<div class="pj-rule">${ruleHtml(p, id)}${say}</div>`;
  return `<div class="pj${p ? ' on' : ''}${i.gone ? ' gone' : ''}">
    <label class="pj-top"><input type="checkbox" data-pjpick="${id}" ${p ? 'checked' : ''}>${thumb(i.thumb)}
      <span class="pj-n"><b>${esc(i.name || '?')}</b><small class="num">${esc(worthSay(i))}</small></span>
      ${tag ? `<em class="pj-tag">${esc(tag)}</em>` : ''}</label>${rule}</div>`;
}
/** Un projected sans value Rolimon's : son vrai prix (Neuronal ou calcul local), jamais son RAP gonflé (16 déc.). */
const worthSay = (i) => (i.realPrice === 'pending' ? tt('Vrai prix en calcul · RAP {r}', { r: fmtNum(Number(i.rap) || 0) })
  : tt(i.realPrice === 'estimate' ? 'Vrai prix {v} · RAP {r}' : 'Value {v} · RAP {r}', { v: fmtNum(Number(i.value) || 0), r: fmtNum(Number(i.rap) || 0) }));
/** Le prix de chaque projected, rangé sur son entrée : `aim`, `on`, `amt`. */
const PRICE_KEYS = ['aim', 'on', 'amt'];
/** Le même prix pour tous : coché par l'utilisateur, ou d'office tant que tous les prix sont égaux (le cas courant). */
const samePrice = (b) => b.same ?? (b.items || []).every(i => PRICE_KEYS.every(k => i[k] === b.items[0][k]));
const copyPrice = (from, to) => { for (const k of PRICE_KEYS) to[k] = from[k]; return to; };
function projList(b) {
  if (!S.mine) return `<p class="muted">${esc(S.mineErr || tt('Chargement de ton inventaire…'))}</p>`;
  const chosen = new Map((b.items || []).map(i => [String(i.uaid), i]));
  const mine = S.mine.filter(i => !i.unknown && (i.projected || chosen.get(String(i.uaid))?.manual)).sort((x, y) => (Number(y.value) || 0) - (Number(x.value) || 0));
  const here = new Set(mine.map(i => String(i.uaid)));
  const rows = [...mine, ...(b.items || []).filter(i => !here.has(String(i.uaid))).map(i => ({ ...i, gone: true }))];
  const more = `<button class="btn pk-open${S.pick?.key === 'items' ? ' on' : ''}" data-open-picker="items">${ic('plus')}<span>${esc(tt('Ajouter un autre item'))}</span></button>`;
  const shared = samePrice(b), first = (b.items || [])[0];
  const head = rows.length ? `<label class="check pj-same"><input type="checkbox" data-pjsame ${shared ? 'checked' : ''}> ${esc(tt('Le même prix pour tous mes projecteds'))}</label>
    ${shared && first ? `<div class="pj-all"><div class="pj-rule">${ruleHtml(first, '*')}</div></div>` : ''}` : '';
  return (rows.length ? `${head}<div class="pj-list">${rows.map(i => projRow(i, chosen.get(String(i.uaid)), shared)).join('')}</div>`
    : `<p class="muted sel-empty">${esc(tt('Aucun projected dans ton inventaire pour l’instant.'))}</p>`) + more;
}
/** Ajouté depuis le sélecteur : marqué « à la main » s'il n'est pas projected, pour ne pas être retiré tout seul. */
const projAdd = (b, i) => {
  const base = samePrice(b) && (b.items || [])[0], e = projEntry(i);
  return Object.assign(base ? copyPrice(base, e) : e, i.projected ? {} : { manual: true });
};
/**
 * Les projecteds cochés que Rolimon's ne compte plus comme projected : retirés du scénario ouvert, avec un mot
 * (l'envoi en cours les saute déjà : common/mass.js unprojected). Ceux ajoutés à la main restent.
 */
function pruneUnprojected() {
  if (!S.mine || !S.flow) return;
  const now = new Map(S.mine.map(i => [String(i.uaid), i]));
  const gone = [], sold = [];
  for (const b of S.flow.blocks) {
    if (b.type !== 'give' || b.mode !== 'proj' || !b.items?.length) continue;
    // Pas coté (Rolimon's injoignable) : on ne sait pas, il reste. Inventaire lu vide : on ne sait pas non plus.
    // Plus dans l'inventaire : flippé (21 déc., MYd), il sort de la liste, même ajouté à la main.
    const keep = b.items.filter(i => {
      const m = now.get(String(i.uaid));
      // Absent d'un inventaire incomplet (Roblox n'a rendu qu'une partie) : on ne sait pas, il reste.
      const known = S.mine.length && S.mineComplete;
      if (!m) { if (known) sold.push(i.name || '?'); return !known; }
      if (i.manual || m.unknown || m.projected) return true;
      gone.push(i.name || '?'); return false;
    });
    if (keep.length !== b.items.length) b.items = keep;
  }
  if (!gone.length && !sold.length) return;
  touch();
  const say = (list, one, many) => (list.length ? tt(list.length > 1 ? many : one, { n: list.length, names: list.join(', ') }) : '');
  toast([say(sold, '{names} est parti de ton inventaire : retiré de tes projecteds', '{n} items sont partis de ton inventaire : retirés de tes projecteds ({names})'),
    say(gone, '{names} n’est plus projected : retiré de tes projecteds', '{n} items ne sont plus projected : retirés de tes projecteds ({names})')].filter(Boolean).join(' · '), 'ok');
}
/** Un projected coché : au prix « égal en value » d'office. */
const projEntry = (i) => ({ ...snapOf(i), aim: 'equal', on: 'value', amt: 0 });

const INV_KEY = () => document.querySelector('[data-inv]')?.dataset.inv;
/* --------------------------- sélecteur d'items --------------------------- */
/**
 * Choisir ses items dans un panneau à gauche de la toile : recherche, groupes tout faits
 * (avec value, RAP seulement, projecteds…), tri, et un clic par item. `S.pick` : la liste
 * du bloc qu'on remplit (`items` ou `except`) ; le bloc reste celui de l'inspecteur.
 */
/** Les copies d'un même item (même asset ou bundle) : comptées une fois par inventaire chargé. */
const kindOf = (i) => (i.bundleId ? 'b' + i.bundleId : 'a' + i.assetId);
let kinds = { mine: null, n: new Map() };
const copiesOf = (i) => {
  if (kinds.mine !== S.mine) {
    kinds = { mine: S.mine, n: new Map() };
    for (const x of S.mine || []) kinds.n.set(kindOf(x), (kinds.n.get(kindOf(x)) || 0) + 1);
  }
  return kinds.n.get(kindOf(i)) || 0;
};
const PICK_GROUPS = { ...ITEM_GROUPS, hold: ['En hold', (i) => !!i.onHold], copies: ['En plusieurs exemplaires', (i) => copiesOf(i) > 1] };
const PICK_SORTS = { value: 'Value', rap: 'RAP', name: 'Nom' };
const pickTitle = (b, key) => tt(key === 'companions' ? 'Accompagnement : seulement ces items' : key === 'except' ? 'Exclusions : jamais données' : b.mode === 'fixed' ? 'Le lot' : b.mode === 'proj' ? 'Tes projecteds' : 'La réserve');
const pickOff = (key, i) => key === 'items' && (i.onHold || i.unknown);
const snapOf = (i) => ({ uaid: i.uaid, name: i.name, assetId: i.assetId, bundleId: i.bundleId, value: i.value, rap: i.rap, projected: i.projected, thumb: i.thumb });

function openPicker(key) {
  const b = block();
  if (!b || !S.mine) return;
  S.pick = { block: b.id, mode: b.mode, key, q: '', group: 'all', sort: 'value' };
  const el = $('#picker');
  el.innerHTML = `<header class="pk-h">
      <div class="insp-top"><span class="ico">${ic('box')}</span>
        <span class="insp-t"><small>${esc(tt(BLOCKS[b.type].title))}</small><b>${esc(pickTitle(b, key))}</b></span>
        <span class="grow"></span><button class="mini insp-x" data-pk-close title="${esc(tt('Fermer'))}">${ic('x')}</button></div>
      <div class="add-box">${ic('search')}<input class="inp" id="pk-q" placeholder="${esc(tt('Chercher : nom ou acronyme'))}" autocomplete="off" spellcheck="false"></div>
      <div class="pk-groups" id="pk-groups" role="tablist"></div></header>
    <div class="pk-bar"><span class="pk-info" id="pk-info"></span><span class="grow"></span>
      <select class="inp pk-sort" id="pk-sort" aria-label="${esc(tt('Trier par'))}">${Object.entries(PICK_SORTS).map(([k, v]) => `<option value="${k}">${esc(tt('Trier : {x}', { x: tt(v) }))}</option>`).join('')}</select>
      <button class="btn" id="pk-copies" hidden>${ic('plus')}<span></span></button>
      <button class="btn" id="pk-all">${ic('plus')}<span></span></button></div>
    <div class="pk-grid" id="pk-grid"></div>
    <footer class="pk-foot"><span class="pk-sel" id="pk-sel"></span><span class="grow"></span>
      <button class="btn ghost danger" id="pk-clear">${esc(tt('Tout retirer'))}</button>
      <button class="btn primary" data-pk-close>${esc(tt('Terminé'))}</button></footer>`;
  el.classList.add('open');
  fillPicker();
  $('#pk-q').focus();
}

function closePicker() {
  S.pick = null;
  const el = $('#picker');
  el.classList.remove('open');
}

/** Les items montrés : groupe, recherche, puis tri. */
function pickShown() {
  const P = S.pick, q = P.q.trim().toLowerCase();
  const by = { value: (i) => -(Number(i.value) || 0), rap: (i) => -(Number(i.rap) || 0), name: (i) => 0 }[P.sort];
  return (S.mine || [])
    .filter(i => PICK_GROUPS[P.group][1](i) && (!q || i.name.toLowerCase().includes(q) || String(i.acronym || '').toLowerCase() === q))
    .sort((a, c) => (!!pickOff(P.key, a) - !!pickOff(P.key, c)) || (P.sort === 'name' ? a.name.localeCompare(c.name) : by(a) - by(c)));
}

function fillPicker() {
  const P = S.pick, b = blockById(P?.block);
  if (!P || !b) { closePicker(); return; }
  const chosen = new Set((b[P.key] || []).map(i => String(i.uaid)));
  const mine = S.mine || [];
  $('#pk-groups').innerHTML = Object.entries(PICK_GROUPS).map(([k, [n, f]]) => {
    const c = mine.filter(f).length;
    return c || k === 'all' ? `<button class="pk-g${P.group === k ? ' on' : ''}" data-pkg="${k}" role="tab" aria-selected="${P.group === k}">${esc(tt(n))}<span class="num">${c}</span></button>` : '';
  }).join('');
  const shown = pickShown();
  // Dès 2 copies d'un item choisies, ses autres copies libres sont proposées (cadre bleu, un bouton).
  const picked = new Map();
  for (const i of mine) if (chosen.has(String(i.uaid))) picked.set(kindOf(i), (picked.get(kindOf(i)) || 0) + 1);
  const sug = mine.filter(i => picked.get(kindOf(i)) >= 2 && !chosen.has(String(i.uaid)) && !pickOff(P.key, i));
  const sugSet = new Set(sug.map(i => String(i.uaid)));
  const grid = $('#pk-grid'), top = grid.scrollTop;
  grid.innerHTML = shown.length ? shown.map(i => {
    const on = chosen.has(String(i.uaid)), off = pickOff(P.key, i);
    const tags = [i.projected ? `<span class="pk-t p">${esc(tt('Projected'))}</span>` : '', i.noValue ? `<span class="pk-t r">${esc(tt('RAP seul'))}</span>` : '',
      i.onHold ? `<span class="pk-t h">${esc(tt('hold'))}</span>` : '', i.rare ? `<span class="pk-t">${esc(tt('Rare'))}</span>` : ''].join('');
    return `<button class="pk-it${on ? ' on' : ''}${sugSet.has(String(i.uaid)) ? ' sug' : ''}" data-pk="${esc(String(i.uaid))}"${off && !on ? ' disabled' : ''} aria-pressed="${on}"
        title="${esc(i.name)}${i.serial ? ' #' + esc(String(i.serial)) : ''}">
      <span class="pk-img">${thumb(i.thumb)}<span class="pk-ck">${ic('check')}</span>${i.serial ? `<span class="pk-sn num">#${esc(String(i.serial))}</span>` : ''}</span>
      <span class="pk-n">${esc(i.name)}</span>
      <span class="pk-v num"><b>${i.noValue ? '—' : fmtNum(i.value)}</b><small>${esc(tt('RAP'))} ${fmtNum(i.rap)}</small></span>
      ${tags ? `<span class="pk-tags">${tags}</span>` : ''}</button>`;
  }).join('') : `<p class="pk-empty">${esc(tt('Aucun item ne correspond'))}</p>`;
  grid.scrollTop = top;
  const free = shown.filter(i => !chosen.has(String(i.uaid)) && !pickOff(P.key, i));
  const cp = $('#pk-copies');
  cp.hidden = !sug.length;
  cp.dataset.uaids = sug.map(i => i.uaid).join(',');
  cp.querySelector('span').textContent = tt('Toutes les copies (+{n})', { n: sug.length });
  const all = $('#pk-all');
  all.disabled = !free.length;
  all.querySelector('span').textContent = tt('Tout ajouter ({n})', { n: free.length });
  $('#pk-info').textContent = tt('{n} items', { n: shown.length });
  const list = b[P.key] || [];
  const cap = sideCapped(b, P.key) ? MAX_SIDE : 0;
  $('#pk-sel').innerHTML = `<span><b class="num">${list.length}${cap ? ` / ${cap}` : ''}</b> ${esc(tt('choisis'))}${list.length ? ` · <span class="num">${esc(tt('value {v}', { v: fmtNum(list.reduce((s, i) => s + (Number(i.value) || 0), 0)) }))}</span>` : ''}</span>
    ${P.key === 'items' && b.mode !== 'fixed' && list.length > POOL_CAP ? `<small>${esc(tt('À chaque offre, RoNote part des {n} plus gros.', { n: POOL_CAP }))}</small>` : ''}`;
  $('#pk-clear').disabled = !list.length;
}

/** Ajoute ou retire des items de la liste du sélecteur ; un lot fixe s'arrête à 4. */
function pickToggle(uaids, add) {
  const P = S.pick, b = blockById(P?.block);
  if (!P || !b) return;
  let list = (b[P.key] || []).slice();
  const has = (u) => list.some(x => String(x.uaid) === String(u));
  const cap = sideCapped(b, P.key) ? MAX_SIDE : Infinity;
  let full = false;
  for (const u of uaids) {
    if (!add) { list = list.filter(x => String(x.uaid) !== String(u)); continue; }
    const i = (S.mine || []).find(x => String(x.uaid) === String(u));
    if (!i || has(u) || pickOff(P.key, i)) continue;
    if (list.length >= cap) { full = true; break; }
    list.push(b.mode === 'proj' && P.key === 'items' ? projAdd(b, i) : snapOf(i));
  }
  b[P.key] = list;
  if (full) toast(tt('Un lot fixe compte {n} items au plus', { n: MAX_SIDE }));
  touch(); renderInspector();
}

function bindPicker() {
  const el = $('#picker');
  el.addEventListener('input', (ev) => { if (ev.target.id === 'pk-q' && S.pick) { S.pick.q = ev.target.value; fillPicker(); } });
  el.addEventListener('change', (ev) => { if (ev.target.id === 'pk-sort' && S.pick) { S.pick.sort = ev.target.value; fillPicker(); } });
  el.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return;
    ev.stopPropagation();
    if (ev.target.id === 'pk-q' && ev.target.value) { ev.target.value = ''; S.pick.q = ''; fillPicker(); } else closePicker();
  });
  el.addEventListener('click', (ev) => {
    if (!S.pick) return;
    if (ev.target.closest('[data-pk-close]')) { closePicker(); return; }
    const g = ev.target.closest('[data-pkg]');
    if (g) { S.pick.group = g.dataset.pkg; fillPicker(); return; }
    const it = ev.target.closest('[data-pk]');
    if (it && !it.disabled) { pickToggle([it.dataset.pk], !it.classList.contains('on')); return; }
    const cp = ev.target.closest('#pk-copies');
    if (cp) { pickToggle(cp.dataset.uaids.split(','), true); return; }
    if (ev.target.closest('#pk-all')) { pickToggle(pickShown().map(i => i.uaid), true); return; }
    if (ev.target.closest('#pk-clear')) { const b = blockById(S.pick.block); pickToggle((b?.[S.pick.key] || []).map(i => i.uaid), false); }
  });
}

/**
 * 19 déc. (MYd) : passer d'un bloc à l'autre sans à-coup. La fiche est réécrite d'un coup ; on repose l'état d'avant
 * (l'ancienne étape ouverte, l'ancienne hauteur), puis celui d'après : les transitions CSS font le reste.
 */
function glide(el, from) {
  const card = el.querySelector('.insp-card'), nav = card.querySelector('.insp-steps');
  const steps = [...nav.querySelectorAll('.st')], on = nav.querySelector('.st.on'), old = steps.find(s => s.dataset.step === from.id);
  if (!on) return;
  card.dataset.swap = old && steps.indexOf(old) > steps.indexOf(on) ? 'back' : 'fwd';
  const to = card.offsetHeight;
  nav.scrollLeft = from.left;
  // L'état d'avant se pose sans transition (.snap) : sinon elle partirait de l'état d'arrivée et s'annulerait.
  nav.classList.add('snap'); on.classList.remove('on'); old?.classList.add('on'); card.style.height = from.h + 'px';
  void card.offsetHeight;
  nav.classList.remove('snap'); old?.classList.remove('on'); on.classList.add('on'); card.style.height = to + 'px';
  on.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  setTimeout(() => { card.style.height = ''; delete card.dataset.swap; }, 320);
}
/** L'inspecteur glisse par-dessus la toile quand un bloc, une liaison ou l'aide est choisi. */
function renderInspector() {
  const el = $('#inspector');
  if (S.pick && (ownerId(S.pick.block) !== S.sel || !['give', 'compose', 'dress'].includes(block()?.type) || block().mode !== S.pick.mode)) closePicker();
  else if (S.pick) fillPicker();   // Ctrl+Z, une vignette retirée dans l'inspecteur…
  // Une liaison choisie n'ouvre rien : son × sur la toile, ou Suppr, la coupe.
  const open = !!(S.open && block());
  el.classList.toggle('open', open);
  if (!open) { el.innerHTML = ''; el.dataset.for = ''; return; }
  const b = blockById(S.sel);
  if (!b) return;
  const def = BLOCKS[b.type];
  const body = bodyOf(b);
  // Le même bloc re-rendu (un palier cliqué…) garde sa position de défilement.
  const keep = el.dataset.for === b.id ? el.querySelector('.insp-body')?.scrollTop || 0 : 0;
  // Une case ou un « i » re-rend la fiche : le clavier reste sur le même réglage.
  const at = document.activeElement, d = at?.dataset || {};
  const back = el.dataset.for === b.id && el.contains(at) && (at.id ? '#' + CSS.escape(at.id) : d.chk ? `[data-chk="${d.chk}"]` : d.hp ? `[data-hp="${CSS.escape(d.hp)}"]` : '');
  // On passe d'un bloc à un autre, fiche déjà ouverte : d'où l'on part, pour glisser (glide).
  const prev = el.dataset.for !== b.id && el.querySelector('.insp-card');
  const from = prev ? { id: el.dataset.for, h: prev.offsetHeight, left: prev.querySelector('.insp-steps')?.scrollLeft || 0 } : null;
  el.innerHTML = `<div class="insp-card" role="dialog" aria-modal="true" aria-labelledby="insp-title">${head(b, def)}${stepper(b)}<div class="insp-body">${body}</div>${footBtn(b)}</div>`;
  el.dataset.for = b.id;
  el.style.setProperty('--sc', def.deny ? 'var(--loss)' : `var(--s${def.stage})`);
  el.querySelector('.insp-body').scrollTop = keep;
  if (from) glide(el, from);
  if (back) el.querySelector(back)?.focus({ preventScroll: true });
  if (!keep && !el.contains(document.activeElement)) el.querySelector('.insp-x')?.focus({ preventScroll: true });
}
/* ------------------------------------------------------------------------------------------------
   Les fiches (refonte du 18 déc.). Trois briques : une LIGNE (icône, libellé, réglage à droite), un
   GROUPE (icône et titre, contenu dessous) et des EXTENSIONS (les réglages qu'on n'utilise pas
   toujours, proposés en bas en pastilles « + » ; ajoutée, une extension devient une ligne ou un
   groupe, avec son ×). Une explication se déplie au « i » de sa ligne (S.help).
   ------------------------------------------------------------------------------------------------ */
const helpBtn = (id, help) => (help ? `<button class="hp${S.help.has(id) ? ' on' : ''}" data-hp="${esc(id)}" aria-expanded="${S.help.has(id)}" title="${esc(tt('Explication'))}" aria-label="${esc(tt('Explication'))}">i</button>` : '');
const helpTxt = (id, help) => (help && S.help.has(id) ? `<p class="rw-h">${esc(help)}</p>` : '');
// Le libellé n'est pas un <label> (le réglage peut être des boutons) : les champs le reçoivent en aria-label.
const row = (icon, label, control, help = '') => `<div class="rw"><span class="rw-i">${ic(icon)}</span><span class="rw-l">${esc(label)}${helpBtn(label, help)}</span>
  <span class="rw-c">${control.replace(/<(input|select) /g, (m) => `${m}aria-label="${esc(label)}" `)}</span>${helpTxt(label, help)}</div>`;
const group = (icon, label, html, help = '', right = '') => `<section class="gp"><header class="gp-h"><span class="rw-i">${ic(icon)}</span><span class="rw-l">${esc(label)}${helpBtn(label, help)}</span>${right ? `<span class="grow"></span>${right}` : ''}</header>
  ${helpTxt(label, help)}<div class="gp-b">${html}</div></section>`;
const toggle = (key, on) => `<label class="tg"><input type="checkbox" data-chk="${key}" ${on ? 'checked' : ''}><i></i></label>`;
/** Des choix en tuiles (icône, nom). `small` : une ligne d'explication dans la tuile ; `title` : au survol. */
const tiles = (opts, cols = 2) => `<div class="ch" style="--cols:${cols}">${opts.map(o => `<button class="ch-b${o.on ? ' on' : ''}" ${o.attr} aria-pressed="${!!o.on}"${o.title ? ` title="${esc(o.title)}"` : ''}>
  ${o.icon ? ic(o.icon) : ''}<span><b>${esc(o.label)}${o.tag || ''}</b>${o.small ? `<small>${esc(o.small)}</small>` : ''}</span></button>`).join('')}</div>`;
/** Un seul choix parmi des tuiles : [valeur, nom, explication, icône, étiquette]. L'explication du choix fait s'affiche dessous. */
const choice = (key, val, opts, cols = 2) => {
  const cur = opts.find(o => String(o[0]) === String(val));
  return tiles(opts.map(([v, label, hint, icon, tag]) => ({ attr: `data-seg="${key}" data-v="${esc(v)}"`, on: cur?.[0] === v, label, title: hint, icon, tag })), cols)
    + (cur?.[2] ? `<p class="ch-d">${esc(cur[2])}</p>` : '');
};
const chips = (list) => `<div class="tiers">${list.join('')}</div>`;
const same = (a, d) => JSON.stringify(a ?? d ?? null) === JSON.stringify(d ?? null);
/** Les extensions affichées, par « bloc:extension » : le clic sur « + » ou « × » y retrouve ses réglages. */
const EXT = new Map();
const extOn = (b, e) => S.ext.has(`${b.id}:${e.id}`) || (e.active ? !!e.active() : e.keys.some(k => !same(b[k], BLOCKS[b.type].defaults[k])));
function exts(b, list) {
  for (const e of list) EXT.set(`${b.id}:${e.id}`, e);
  const x = (e) => `<button class="mini ext-x" data-extrm="${esc(e.id)}" title="${esc(tt('Retirer cette extension'))}" aria-label="${esc(tt('Retirer cette extension'))}">${ic('x')}</button>`;
  const off = list.filter(e => !extOn(b, e));
  return list.filter(e => extOn(b, e)).map(e => (e.control ? row(e.icon, e.label, e.control() + x(e), e.help || '') : group(e.icon, e.label, e.html(), e.help || '', x(e)))).join('')
    + (off.length ? `<div class="exts"><span class="exts-h">${esc(tt('Extensions'))}</span>${off.map(e =>
      `<button class="ext-add" data-ext="${esc(e.id)}" title="${esc(e.help || e.label)}">${ic(e.icon)}<span>${esc(e.name || e.label)}</span>${ic('plus')}</button>`).join('')}</div>` : '');
}
const ownersKind = (b) => row('user', tt('Owners'), `<div class="seg">${[['rolimons', 'Actifs récemment'], ['owners', 'Tous les owners']].map(([k, l]) =>
  `<button class="${b.type === k ? 'on' : ''}" data-ownk="${k}" aria-pressed="${b.type === k}">${esc(tt(l))}</button>`).join('')}</div>`);
const GIVE_ICONS = { all: 'layers', pool: 'list', fixed: 'lock', proj: 'sparkle' };
const STRAT_ICONS = { standard: 'scale', projected: 'sparkle', flip: 'refresh', upgrade: 'upload', downgrade: 'download', freeup: 'star' };
function bodyOf(b) {
  const D = BLOCKS[b.type].defaults;
  const limit = (label, help = '') => ({ id: 'max', name: tt('Limite de joueurs'), keys: ['max'], icon: 'flag', label, help, control: () => numIn('max', b.max ?? D.max ?? SOURCE_CAP, { min: 1, max: SOURCE_CAP, inc: 10 }) });
  const minv = () => chips(MIN_VALUES.map(v => `<button class="tier${Number(b.min) === v ? ' on' : ''}" data-minv="${v}">${esc(v ? fmtNum(v) + '+' : tt('Tout'))}</button>`));
  let body = '';
  switch (b.type) {
    case 'account': {
      if (!S.me) { body = `<p class="err-t">${esc(tt('Connecte-toi sur roblox.com, puis recharge cette page.'))}</p>`; break; }
      // Le stock d'où partent les offres : ce qui est échangeable, ce qui est bloqué (hold), et le RAP en jeu.
      const free = (S.mine || []).filter(i => !i.onHold && !i.unknown && Number(i.value) > 0);
      const hold = (S.mine || []).filter(i => i.onHold).length;
      body = row('user', tt('Connecté en tant que'), `<b class="rw-v">${esc(S.meName || String(S.me))}</b>`,
          tt("Les trades partent de ce compte, depuis ta session Roblox. Pour en changer, connecte-toi à un autre compte sur roblox.com."))
        + (S.mine ? `<div class="acc-stats">
            <div><b class="num">${free.length}</b><small>${esc(tt('échangeables'))}</small></div>
            <div><b class="num">${hold}</b><small>${esc(tt('en hold'))}</small></div>
            <div><b class="num">${fmtNum(sumRap(free))}</b><small>${esc(tt('RAP échangeable'))}</small></div></div>`
          : `<p class="muted">${esc(S.mineErr || tt('Chargement de ton inventaire…'))}</p>`)
        + row('lock', tt('Code 2FA rempli tout seul'), toggle('twofa', b.twofa), tt(BLOCKS.auth.hint))
        + (b.twofa ? authCards() : '');
      break;
    }
    case 'give': {
      // « Tout mon inventaire » d'abord : c'est le plus simple (rien à choisir, des exclusions au besoin).
      const modes = ['all', 'pool', 'fixed', 'proj'];
      body = modes.length ? choice('mode', b.mode, modes.map(k => [k, tt(GIVE_MODES[k][0]), tt(GIVE_MODES[k][1]), GIVE_ICONS[k], k === 'proj' ? ` ${eliteTag()}` : '']), modes.length === 3 ? 3 : 2) : '';
      const perTrade = row('send', tt('Items donnés par trade, au plus'), numIn('max', b.max, { min: 1, max: MAX_SIDE }));
      if (b.mode === 'all') {
        const out = new Set((b.except || []).map(i => String(i.uaid)));
        const grp = ITEM_GROUPS[b.group] ? b.group : 'all';
        const left = S.mine ? S.mine.filter(i => !i.onHold && !i.unknown && Number(i.value) > 0 && !out.has(String(i.uaid)) && inGroup(i, grp)).length : null;
        body += perTrade + (left != null ? note(tt('{n} items peuvent partir. Chaque joueur reçoit une offre différente, dans ta fourchette de profit.', { n: left })) : '')
          + exts(b, [
            { id: 'except', name: tt('Exclusions'), keys: ['except'], icon: 'ban', label: tt('Exclusions : jamais données'),
              html: () => invPicker(b, 'except', { label: '', add: tt('Ajouter une exclusion'), empty: tt('Aucune exclusion : tout ton inventaire échangeable peut partir.') }) },
            { id: 'group', name: tt('Groupe d’items'), keys: ['group'], icon: 'filter', label: tt('Seulement'), help: tt('Le groupe suit ton inventaire : un projected reçu demain en fera partie tout seul.'),
              html: () => chips(Object.entries(ITEM_GROUPS).map(([k, [n, f]]) => {
                const c = S.mine ? S.mine.filter(i => !i.onHold && !i.unknown && f(i)).length : null;
                return `<button class="tier${grp === k ? ' on' : ''}" data-grp="${k}">${esc(tt(n))}${c != null ? ` <span class="num tier-c">${c}</span>` : ''}</button>`;
              })) }
          ]);
      } else if (b.mode === 'proj') {
        const n = (b.items || []).length;
        body += group('sparkle', tt('Tes projecteds'), projList(b),
          tt('Un projected par trade. Pour chaque joueur, RoNote prend celui dont le prix tombe le mieux, et demande en échange des items qui se revendent (Items demandés).'),
          S.mine?.some(i => i.projected) ? `<button class="link-btn" data-pjall="${n ? '0' : '1'}">${esc(tt(n ? 'Aucun' : 'Tout prendre'))}</button>` : '')
          + ((b.items || []).some(i => i.aim === 'smart' && (i.on || 'value') === 'value') ? group('scale', tt('Smart : partage du gain'),
            seg('share', String(b.share ?? 0), [['0', tt('Tout pour toi')], ['25', '25'], ['50', tt('Équilibré')], ['75', '75'], ['100', tt('Win claire pour lui')]]),
            tt(Number(b.share || 0)
              ? 'Toujours une win en value pour toi (jamais sous l’égalité). Plus le curseur va à droite, plus RoNote préfère les offres où il voit un gros gain au RAP, quitte à te laisser un peu moins de value.'
              : 'RoNote prend le plus de value pour toi, tant que le joueur gagne au moins 5 % au RAP.')) : '')
          + dressCard(b);
      } else if (b.mode !== 'smart') {
        body += (b.mode === 'fixed' ? '' : perTrade)
          + group('box', b.mode === 'fixed' ? tt('Le lot') : tt('La réserve'), invPicker(b, 'items', { label: '', add: tt('Ajouter un de tes items'), empty: tt('Aucun item : ajoute ceux que tu veux donner.') }));
      }
      break;
    }
    case 'compose': {
      const worth = (list) => (list || []).reduce((n, i) => n + (Number(i.value) || 0), 0);
      const gv = worth(b.items), wv = worth(b.wants);
      const rx = (v) => (Number(v) > 0 ? ` + ${fmtNum(v)} R$` : '');
      body = group('send', tt('Tu donnes'), invPicker(b, 'items', { label: '', add: tt('Ajouter un de tes items'), empty: tt('Aucun item : ajoute ceux que tu donnes.') })
          + robuxField('robux', tt('Robux en plus'), b.robux))
        + group('inbox', tt('Tu demandes'), itemPicker(b, '', 'wants') + robuxField('askRobux', tt('Robux demandés'), b.askRobux),
          tt('Une copie de chaque item, prise dans son inventaire. Un joueur qui n’a pas tout est sauté.'))
        + ((b.items || []).length && (b.wants || []).length ? row('scale', tt('Bilan en value'), `<span class="rw-v num">${esc(fmtNum(gv) + rx(b.robux))} → ${esc(fmtNum(wv) + rx(b.askRobux))}
            <b class="${wv >= gv ? 'up' : 'down'}">${esc(signed(wv - gv))}</b></span>`) : '')
        + note(tt('Le trade part tel quel à chaque joueur : ni Profit, ni Stratégie, ni Plan B. Roblox garde 30 % des Robux reçus, et peut refuser un trade avec trop de Robux.'));
      break;
    }
    case 'deals':
      body = (S.neuronal ? '' : `<p class="warn-t">${esc(tt('Active « Fiches Neuronal » dans Réglages › Valeurs : les Trade ads passent par Neuronal, comme l’onglet Deals.'))}</p>`)
        + group('clock', tt('Annonces des'), chips(DEAL_SINCE.filter(Boolean).map(v => `<button class="tier${(Number(b.since) || 15) === v ? ' on' : ''}" data-since="${v}">${esc(sinceShort(v))}</button>`)))
        + group('star', tt('Note du deal'), chips([`<button class="tier${(b.grades || []).length ? '' : ' on'}" data-grade="">${esc(tt('Toutes'))}</button>`,
          ...DEAL_GRADES.map(g => `<button class="tier g-${g}${(b.grades || []).includes(g) ? ' on' : ''}" data-grade="${g}">${g}</button>`)]),
          tt('La note que Neuronal donne à l’annonce, comme dans l’onglet Deals.'))
        + exts(b, [
          { id: 'min', name: tt('Valeur minimum'), keys: ['min'], icon: 'scale', label: tt('Valeur offerte, au moins'), html: minv },
          { id: 'robux', name: tt('Vendeurs en Robux'), keys: ['robux'], add: (x) => { x.robux = true; }, icon: 'coin', label: tt('Inclure ceux qui vendent contre des Robux'), control: () => `<span class="rw-v up">${ic('check')}</span>` },
          { id: 'offers', name: tt('Items proposés'), keys: ['offers'], icon: 'inbox', label: tt('Il propose : ce que tu veux recevoir'), help: tt('Seulement les annonces qui proposent un de ces items. Vide : toutes.'), html: () => itemPicker(b, '', 'offers') },
          { id: 'wants', name: tt('Items demandés'), keys: ['wants'], icon: 'send', label: tt('Il demande : ce que tu peux donner'), help: tt('Seulement les annonces qui demandent un de ces items. Vide : toutes.'), html: () => itemPicker(b, '', 'wants') },
          limit(tt('Joueurs contactés, au plus'), tt('Cette source s’arrête après ce nombre de joueurs, les plus récents d’abord.'))
        ]);
      break;
    case 'owners':
      body = ownersKind(b) + group('box', tt('Item'), itemPicker(b, ''), tt('Seuls les inventaires publics donnent leur propriétaire. Les visages (bundles) ne se listent pas.'));
      break;
    case 'rolimons':
      // L'activité d'abord : c'est ce qui fait de cette source des owners qui répondent.
      body = ownersKind(b) + group('box', tt('Item'), itemPicker(b, ''), tt("Sur les très gros items, Rolimon's ne publie que les copies des comptes Premium."))
        + row('clock', tt('Vus en ligne depuis moins de'), numIn('days', b.days, { min: 1, max: 365, unit: tt('j') }), tt('Les owners vus en ligne le plus récemment d’abord.'))
        + exts(b, [
          { id: 'held', name: tt('Ancienneté de la copie'), keys: ['held'], icon: 'calendar', label: tt('Ont reçu leur copie depuis moins de'), help: tt('0 = peu importe'), control: () => numIn('held', b.held, { min: 0, max: 3650, unit: tt('j') }) },
          limit(tt('Joueurs contactés par item, au plus'))
        ]);
      break;
    case 'discovery':
      body = (S.neuronal ? '' : `<p class="warn-t">${esc(tt('Active « Fiches Neuronal » dans Réglages › Valeurs : Profile discovery passe par Neuronal (Premium).'))}</p>`)
        + row('list', tt('Liste'), seg('kind', b.kind, Object.entries(DISCOVERY_KINDS).map(([k, v]) => [k, tt(v)])))
        + group('layers', tt('Paliers'), chips([`<button class="tier${(b.tiers || []).length ? '' : ' on'}" data-tier="">${esc(tt('Tous'))}</button>`,
          ...TIERS.map(k => `<button class="tier t-${k}${(b.tiers || []).includes(k) ? ' on' : ''}" data-tier="${k}"${k === 'ghost' && b.kind === 'classic' ? ' disabled' : ''}>${esc(k)}</button>`)]),
          tt('Ghost : seulement dans la liste Neuronal.'))
        + group('coin', tt('Inventaire minimum'), minv())
        + row('pulse', tt('Attendre les nouveaux profils, sans s’arrêter'), toggle('watch', b.watch !== false), tt(b.watch !== false
          ? 'RoNote commence par les profils les plus récents, puis relit la liste toutes les 2 minutes et envoie à chaque nouveau profil, sans s’arrêter : seulement quand tu l’arrêtes. À 100 trades sur 24 h (la limite de Roblox), il attend qu’une place se libère.'
          : 'Décoché : la source s’arrête une fois la liste vidée.'))
        + row('ban', tt('Exclure les comptes de stockage'), toggle('noStorage', b.noStorage !== false))
        + exts(b, [limit(tt('Joueurs contactés, au plus'), tt(b.watch !== false ? 'Au départ, ce nombre de joueurs au plus, les plus récents d’abord ; ensuite, chaque nouveau profil.' : 'Cette source s’arrête après ce nombre de joueurs, les plus récents d’abord.'))]);
      break;
    case 'list': body = usersCards(b); break;
    case 'dress': body = dressBody(b); break;
    case 'deny': body = excludeCards(b); break;
    case 'partners': {
      const kinds = Array.isArray(b.kinds) ? b.kinds : Object.keys(PARTNER_KINDS);
      body = group('swap', tt('Qui compte comme partenaire'), tiles(Object.entries(PARTNER_KINDS).map(([k, [n, h]]) => ({ attr: `data-pkind="${k}"`, on: kinds.includes(k), label: tt(n), small: tt(h) })), 3)
          + (kinds.includes('out') ? `<p class="warn-t" style="margin-top:10px">${esc(tt('Avec « Offres envoyées », les joueurs déjà contactés par un mass send reviennent : garde un délai de relance dans le bloc Limites.'))}</p>` : ''))
        + group('calendar', tt('Sur les derniers'), chips([7, 30, 90, 365].map(d => `<button class="tier${Number(b.days) === d ? ' on' : ''}" data-pdays="${d}">${esc(tt('{n} j', { n: d }))}</button>`)))
        + group('eye', tt('Aperçu'), `<div id="pt-prev">${partnersPreview(b)}</div>`,
          tt('D’après le journal de RoNote : seulement les trades vus depuis que l’extension tourne sur ce navigateur, avec ce compte.'))
        + exts(b, [
          { id: 'days', name: tt('Jours précis'), keys: ['days'], active: () => ![7, 30, 90, 365].includes(Number(b.days)), icon: 'calendar', label: tt('Ou un nombre de jours précis'), control: () => numIn('days', b.days, { min: 1, max: 365, unit: tt('j') }) },
          { id: 'minTrades', name: tt('Trades minimum'), keys: ['minTrades'], icon: 'refresh', label: tt('Au moins, sur la période'), help: tt('1 = un seul échange suffit ; plus haut = seulement tes habitués.'),
            control: () => numIn('minTrades', b.minTrades ?? 1, { min: 1, max: 50, unit: tt('trades') }) },
          { id: 'sort', name: tt('Ordre de contact'), keys: ['sort'], icon: 'filter', label: tt('Contacter d’abord'), control: () => seg('sort', b.sort || 'recent', Object.entries(PARTNER_SORTS).map(([k, v]) => [k, tt(v)])) },
          limit(tt('Joueurs contactés, au plus'))
        ]);
      break;
    }
    case 'strategy':
      body = choice('kind', b.kind, Object.entries(STRATEGIES).map(([k, [n, h]]) => [k, tt(n), tt(h), STRAT_ICONS[k], ELITE_STRATEGIES.has(k) ? ` ${eliteTag()}` : '']), 3)
        + (b.kind === 'freeup' ? row('layers', tt('Items RAP donnés par trade, au moins'), numIn('minGive', b.minGive ?? 2, { min: 1, max: MAX_SIDE }),
          tt('RoNote tire au hasard parmi tes items RAP (sans value), un lot différent à chaque joueur, et demande un item à value dont le RAP est plus bas que ta mise : il voit un overpay au RAP, tu gagnes en value (bloc Profit). Le plafond se règle dans Items donnés.')) : '')
        // Ce qui décide si un trade est gagnant. Imposé par la stratégie : une ligne, pas de choix.
        + (BASE_LOCKED.has(b.kind) ? row('scale', tt('Ton gain se mesure en'), `<span class="rw-v">${ic('lock')}${esc(tt('toi à la value, lui au RAP'))}</span>`, tt('Value pour toi, RAP pour lui : c’est le principe de cette stratégie.'))
          : row('scale', tt('Ton gain se mesure en'), seg('basis', b.basis || 'value', Object.entries(BASES).map(([k, v]) => [k, tt(k === 'both' ? 'Les deux' : v)])), tt(BASE_HINTS[b.basis] || BASE_HINTS.value)));
      break;
    case 'fallback': {
      // Essayés dans l'ordre pour un joueur où la stratégie ne trouve rien (common/mass.js FALLBACKS, fallbackCfg).
      const kinds = (b.kinds || []).filter(k => FALLBACKS[k]), main = activeBlocks(S.flow).find(x => x.type === 'strategy')?.kind;
      const mm = !projMode() && activeBlocks(S.flow).find(x => x.type === 'margin'), mainMargin = mm || null;
      body = group('refresh', tt('Plans B, dans l’ordre'), tiles(Object.entries(FALLBACKS).map(([k, [n, h]]) => {
          const at = kinds.indexOf(k);
          return { attr: `data-then="${k}"`, on: at >= 0, label: tt(n), small: tt(h), tag: (at >= 0 && kinds.length > 1 ? ` <em class="fb-n num">${at + 1}</em>` : '') + (ELITE_STRATEGIES.has(k) ? ` ${eliteTag()}` : '') };
        }), 2)
        + (main && kinds.includes(main) ? `<small class="card-s">${esc(tt('{s} est déjà ta stratégie principale : ce plan B est sauté.', { s: tt(FALLBACKS[main][0]) }))}</small>` : ''),
        tt('Essayé seulement pour un joueur où la stratégie ne trouve aucune offre. Sur tes items RAP (sans value), hors exclusions et hors items choisis dans Items donnés.'),
        kinds.length > 1 ? `<button class="link-btn" data-fbswap>${esc(tt('Inverser l’ordre'))}</button>` : '')
        // Chaque plan B dit ce que tu donnes et ce que tu reçois (20 déc., MYd : « pas très claire »).
        + (kinds.includes('freeup') ? sec('', tt('Free upgrade'), tt('Plusieurs de tes items RAP, tirés au hasard, contre un seul item à value.'))
          + row('send', tt('Tu donnes'), words(tt('de {a} à {b} items RAP'), { a: numIn('giveMin', b.giveMin ?? 2, { min: 1, max: MAX_SIDE }), b: numIn('giveMax', b.giveMax ?? 4, { min: 1, max: MAX_SIDE }) }))
          + row('inbox', tt('Tu reçois'), words(tt('1 item à value'))) : '')
        + (kinds.includes('downgrade') ? sec('', tt('Downgrade RAP'), tt('Un seul de tes gros items RAP contre plusieurs items à value.'))
          + row('send', tt('Tu donnes'), words(tt('1 item RAP')))
          + row('inbox', tt('Tu reçois'), words(tt('jusqu’à {n} items à value'), { n: numIn('getMax', b.getMax ?? 3, { min: 2, max: MAX_SIDE }) })) : '')
        + sec('', tt('Profit visé avec un plan B'), tt(b.profit === 'own' ? 'Un plan B vise sa propre fourchette, en % de ton lot.' : 'Un plan B vise le même profit que ta stratégie.'))
        + row('percent', tt('Profit'), seg('profit', b.profit || 'same', [['same', tt('Celui du bloc Profit')], ['own', tt('Un autre')]]))
        + (b.profit === 'own' ? row('download', tt('Au pire'), numIn('min', b.min ?? 0, { min: -89, max: 500, unit: '%' })) + row('upload', tt('Au mieux'), numIn('max', b.max ?? 30, { min: -89, max: 500, unit: '%' }))
          : mainMargin ? row('scale', tt('Soit'), words(summary(mainMargin))) : '');
      break;
    }
    case 'request':
      body = choice('mode', b.mode, [['best', tt('Le meilleur de son inventaire'), tt('RoNote choisit chez lui ce qui passe tes règles.'), 'sparkle'],
          ['owned', tt("L'item qu'il possède"), tt('Seulement l’item de la source (Rolimons ou Roblox).'), 'box']], 2)
        + row('inbox', tt('Items demandés par trade, au plus'), numIn('max', b.max, { min: 1, max: MAX_SIDE }))
        + group('ban', tt('Ce que tu refuses de recevoir'), chips([['noProjected', tt('Les projecteds')], ['noRare', tt('Les rares')], ['noFalling', tt('Les items en baisse')]].map(([k, l]) =>
          `<button class="tier${b[k] ? ' on' : ''}" data-tog="${k}" aria-pressed="${!!b[k]}">${esc(l)}</button>`)))
        + exts(b, [
          { id: 'demand', keys: ['demand'], icon: 'flame', label: tt('Demande minimale'), control: () => `<select class="inp" id="f-demand" data-k="demand">
            <option value="-1" ${b.demand == null || Number(b.demand) < 0 ? 'selected' : ''}>${esc(tt('Toutes'))}</option>${DEMANDS.map((d, n) =>
            `<option value="${n}" ${n === Number(b.demand) ? 'selected' : ''}>${esc(tt(d))}</option>`).join('')}</select>` },
          { id: 'range', keys: ['vmin', 'vmax'], icon: 'scale', label: tt('Valeur par item'), help: tt('0 = sans limite'),
            html: () => `<div class="duo">${numField('vmin', tt('Valeur minimale'), b.vmin || 0, { min: 0, step: 100, inc: 1000 })}${numField('vmax', tt('Valeur maximale'), b.vmax || 0, { min: 0, step: 100, inc: 1000 })}</div>` }
        ]);
      break;
    case 'margin': {
      const proj = activeBlocks(S.flow).some(x => x.type === 'strategy' && (x.kind === 'projected' || x.kind === 'freeup'));
      const abs = b.unit === 'abs';
      const pg = projMode() && activeBlocks(S.flow).find(x => x.type === 'give');
      const lim = abs ? { min: -1e7, max: 1e7, step: 100, inc: 1000, unit: 'R$' } : { min: -89, max: 500, unit: '%' };
      body = (pg ? group('percent', tt('Fourchette'), `<p class="muted">${esc(tt('Avec « Mes projecteds », chaque projected a son propre prix : perte acceptée, égal ou overpay. Il se règle dans Items donnés ; ici ne comptent que les garde-fous.'))}</p>
          <button class="btn" data-step="${esc(pg.id)}">${ic('send')}<span>${esc(tt('Régler les prix'))}</span></button>`)
        : row('percent', tt('Compter en'), seg('unit', abs ? 'abs' : 'pct', [['pct', tt('% de ton lot')], ['abs', tt('R$ de value')]]))
          + row('download', tt('Au pire'), numIn('min', b.min, lim), abs
            ? tt('Négatif = ce que tu acceptes de perdre. Ex. pour écouler un item à 60,000 contre 45,000 à 50,000 : au pire −15,000, au mieux −10,000.')
            : tt('Un minimum négatif = une perte maximale acceptée (ex. −10 % pour un item très demandé). Au-delà du maximum, le joueur refuse presque toujours.'))
          + row('upload', tt('Au mieux'), numIn('max', b.max, lim))
          + `<p class="m-ex" id="m-ex">${marginExample(b)}</p>`
          + (proj ? row('user', tt('Gain du joueur au RAP, au moins'), numIn('theirMin', b.theirMin, { min: -50, max: 200, unit: '%' }), tt('Projected mass et Free upgrade : ce que le joueur voit en lisant le RAP.')) : ''))
        + row('shield', tt('Annuler tout seul un trade envoyé qui devient perdant'), toggle('cancel', b.cancel !== false),
          tt('Après l’envoi, chaque trade est réévalué quand les values bougent : s’il passe sous ton minimum (ou en perte), RoNote l’annule avant que le joueur ne l’accepte.'))
        + `<button class="lnk g-more" data-guide="how">${ic('shield')}<span>${esc(tt('Ce que RoNote vérifie toujours, avant chaque envoi'))}</span></button>`;
      break;
    }
    case 'auth': body = authCards(); break;
    case 'pace': {
      // Le délai est un minimum, pas un rythme (20 déc., MYd) : la fiche le dit, et donne le rythme constaté s'il y en a un.
      const j = jobOf(S.flow.id), seen = j ? paceSeen(j) : 0, endless = endlessFlow();
      const real = seen ? tt('Sur cet envoi : un trade toutes les {t} environ ({s} envoyés pour {e} joueurs regardés).', { t: spanSay(seen), s: j.stats.sent, e: j.stats.examined })
        : tt('Soit {n} trades par heure au plus. En vrai moins : RoNote regarde les joueurs un par un, et un trade ne part que pour celui qui passe tes règles.', { n: Math.round(3600 / Math.max(MIN_DELAY, Number(b.delay) || 60)) });
      body = sec('', tt('Entre deux trades'), real)
        + row('clock', tt('Attendre au moins'), numIn('delay', b.delay, { min: MIN_DELAY, max: 3600, inc: 10, unit: 's' }),
          tt('30 s au moins. L’attente varie de ±20 % pour ne pas tomber pile. Elle suit un trade parti : les joueurs sautés s’enchaînent sans elle.'))
        + sec('', tt('Quand l’envoi s’arrête'), tt(endless ? 'Profile discovery est en continu : l’envoi tourne jusqu’à ce que tu l’arrêtes, ou jusqu’à la durée ci-dessous.'
          : 'À la première limite atteinte, ou quand il n’y a plus personne à contacter. Tu peux l’arrêter à tout moment.'))
        + (endless ? '' : row('flag', tt('Nombre de trades'), words(tt('{n} au plus'), { n: numIn('maxTrades', b.maxTrades, { min: 1, max: MAX_TRADES }) })))
        + row('calendar', tt('Durée'), words(tt('{n} h au plus'), { n: numIn('maxHours', b.maxHours ?? 0, { min: 0, max: 72 }) }), tt('Comptée depuis le lancement, pauses comprises. 0 = pas de limite de durée.'))
        + sec('', tt('Sur 24 heures'), tt('Roblox en accepte 100, ceux faits à la main compris. Baisse cette limite pour garder des trades pour toi : une fois atteinte, l’envoi attend qu’une place se libère.'))
        + row('shield', tt('Trades sur 24 h'), words(tt('{n} au plus'), { n: numIn('dayMax', b.dayMax ?? DAY_LIMIT, { min: 1, max: DAY_LIMIT, inc: 5 }) }))
        + sec('', tt('Le même joueur'), tt('Un joueur déjà contacté par un mass send est sauté pendant ce temps.'))
        + row('refresh', tt('Ne pas le relancer avant'), numIn('skipDays', b.skipDays, { min: 0, max: 90, unit: tt('j') }), tt('0 = relancer sans attendre'));
      break;
    }
  }
  return body;
}
/** Coller, importer, la liste et ses actions : la Liste définie et Ne pas contacter. */
function usersCards(b) {
  const n = (b.users || []).length;
  return group('plus', tt('Ajouter des joueurs'), `<div class="field"><textarea class="inp users-in" id="user-q" rows="3" spellcheck="false" aria-label="${esc(tt('Ajouter des joueurs'))}" placeholder="${esc(tt('Colle une liste : pseudos, IDs ou liens de profil, un par ligne ou séparés par des espaces'))}"></textarea>
          <div class="users-bar"><button class="btn primary" id="user-add">${esc(tt('Ajouter'))}</button>
            <button class="btn" id="user-file" title="${esc(tt('Importer un fichier .txt, .csv ou .json'))}">${ic('upload')}<span>${esc(tt('Importer'))}</span></button>
            <input type="file" id="user-file-in" accept=".txt,.csv,.json,text/plain,application/json" hidden></div>
          <div id="user-err" class="err-t" aria-live="polite"></div></div>`)
        + group('list', `${tt('{n} joueurs', { n })} / ${SOURCE_CAP}`, n ? `<div class="chips users">${(b.users || []).map((u, i) => `<span class="chip">${esc(u.name || String(u.id))}<button data-rmu="${i}" title="${esc(tt('Retirer'))}">${ic('x')}</button></span>`).join('')}</div>`
          : `<p class="muted">${esc(tt('Aucun joueur'))}</p>`, '', n ? `<span class="users-act"><button class="mini" id="user-copy" title="${esc(tt('Copier la liste'))}">${ic('copy')}</button>
          <button class="mini" id="user-export" title="${esc(tt('Exporter en .txt'))}">${ic('download')}</button>
          <button class="mini" id="user-clean" title="${esc(tt('Nettoyer : retire les comptes bannis ou supprimés et met à jour les pseudos'))}">${ic('sparkle')}</button>
          <button class="mini" id="user-clear" title="${esc(tt('Tout retirer'))}">${ic('x')}</button></span>` : '');
}

/** Ne pas contacter : les bots de Neuronal (avec ce qu'on en sait), puis ta liste. */
function excludeCards(b) {
  return row('alert', tt('Écarter les bots de trade connus de Neuronal'), toggle('bots', b.bots !== false)) + `<p class="insp-note" id="bot-st">${S.elite ? botStatus() : `${eliteTag()} ${esc(tt('Sans Elite, seule ta liste est écartée.'))}`}</p>`
    + usersCards(b)
    + note(tt('Vaut pour toutes les sources du scénario. Ton propre compte n’est jamais contacté de toute façon.'));
}

/** Ce que Neuronal dit de sa liste de bots : lue une fois par ouverture de page (gardée 1 h côté extension). */
function botStatus() {
  if (!S.bots) {
    if (!S.botsAsked) { S.botsAsked = true; send('bots').then(r => { S.bots = r || {}; const el = $('#bot-st'); if (el) el.innerHTML = botStatus(); }); }
    return esc(tt('Lecture de la liste Neuronal…'));
  }
  if (S.bots.n != null) return esc(tt('{n} comptes, mis à jour par Neuronal (le salon des bots de trade).', { n: S.bots.n }));
  if (S.bots.off) return esc(tt('Active « Fiches Neuronal » dans les réglages de RoNote pour récupérer la liste.'));
  if (S.bots.locked) return esc(tt('La liste des bots est réservée au Premium.'));
  return esc(tt('Neuronal ne donne pas encore cette liste : seule ta liste est écartée pour l’instant.'));
}

/** Combien de joueurs le bloc Partenaires récents donnerait maintenant, et lesquels. */
function partnersPreview(b) {
  if (!S.partners) {
    if (!S.partnersAsked) { S.partnersAsked = true; send('partners').then(r => { S.partners = r?.list || []; const el = $('#pt-prev'); if (el && block()?.type === 'partners') el.innerHTML = partnersPreview(block()); }); }
    return `<p class="muted">${esc(tt('Lecture du journal…'))}</p>`;
  }
  const src = compileSource(b);
  const all = pickPartners(S.partners, { ...src, max: SOURCE_CAP });
  const list = all.slice(0, src.max);
  if (!list.length) return `<p class="muted">${esc(tt('Personne ne correspond pour l’instant : élargis la période ou les genres de trade.'))}</p>`;
  const ago = (t) => { const d = Math.floor((Date.now() - t) / 86400e3); return d < 1 ? tt('aujourd’hui') : tt('il y a {n} j', { n: d }); };
  return `<p class="pt-count"><b class="num">${list.length}</b> ${esc(tt(list.length > 1 ? 'joueurs correspondent' : 'joueur correspond'))}${all.length > list.length ? ` <span class="muted">${esc(tt('({n} sans la limite)', { n: all.length }))}</span>` : ''}</p>
    <div class="pt-list">${list.slice(0, 8).map(p => `<div class="pt-row"><span class="pt-n">${esc(p.name || String(p.id))}</span>
      <span class="muted num">${esc(tt(p.n > 1 ? '{n} trades' : '1 trade', { n: p.n }))} · ${esc(ago(p.last))}</span></div>`).join('')}
      ${list.length > 8 ? `<p class="muted">${esc(tt('et {n} autres', { n: list.length - 8 }))}</p>` : ''}</div>`;
}

/** Ce que vaut le lot fixe du bloc Items donnés (value à jour si l'inventaire est lu), ou null s'il varie d'un joueur à l'autre. */
function lotWorth() {
  const blocks = activeBlocks(S.flow);
  const give = blocks.find(x => x.type === 'give');
  if (give?.mode !== 'fixed' || !(give.items || []).length) return null;
  const rap = blocks.find(x => x.type === 'strategy')?.basis === 'rap';
  return give.items.reduce((s, i) => {
    const now = (S.mine || []).find(x => String(x.uaid) === String(i.uaid)) || i;
    return s + (Number(rap ? now.rap : now.value) || 0);
  }, 0) || null;
}

/**
 * La fourchette du bloc Profit dite en clair, sur ton lot fixe. Sans lot fixe : un lot de 10 000
 * pour l'exemple en %, et en R$ la seule chose sûre (l'écart), car l'exemple y serait trompeur.
 */
function marginExample(b) {
  const lot = lotWorth(), base = lot || 10000;
  const abs = b.unit === 'abs';
  const range = (dlo, dhi) => (dhi <= 0 ? tt('tu acceptes de perdre de {a} à {b}', { a: fmtFull(-dhi), b: fmtFull(-dlo) })
    : dlo >= 0 ? tt('gain de {a} à {b}', { a: fmtFull(dlo), b: fmtFull(dhi) })
    : tt('de {a} à {b}', { a: signed(dlo), b: signed(dhi) }));
  if (abs && !lot) {
    return `${esc(range(Number(b.min) || 0, Number(b.max) || 0))}. <span class="muted">${esc(tt('Choisis l’item à donner (Items donnés, « Ces items exactement ») pour voir ce que tu demandes en échange.'))}</span>`;
  }
  const at = (v) => Math.max(abs ? base + Number(v || 0) : base * (1 + Number(v || 0) / 100), base * 0.1);
  const lo = at(b.min), hi = at(b.max);
  const head = lot ? tt('Ton lot vaut {v} : tu demandes entre {lo} et {hi} en échange', { v: fmtFull(lot), lo: fmtFull(lo), hi: fmtFull(hi) })
    : tt('Pour un lot de {v} (exemple) : tu demanderais entre {lo} et {hi}', { v: fmtFull(base), lo: fmtFull(lo), hi: fmtFull(hi) });
  const tail = range(lo - base, hi - base);
  const risk = lo < base * 0.5 ? `<br><span class="m-risk">${esc(tt('Au pire, tu perds plus de la moitié de ton lot.'))}</span>` : '';
  return `${esc(head)} <span class="muted">(${esc(tail)})</span>${risk}`;
}

const closeBtn = () => `<button class="mini insp-x" data-close-insp title="${esc(tt('Fermer'))}">${ic('x')}</button>`;
// L'en-tête de la fiche : à quoi sert le bloc, en clair (plus caché dans une bulle), et son entrée du guide.
/** Le bloc de la chaîne que ce bloc remplace (« Sinon »), s'il est branché sur une de ces sorties. */
const altRoot = (b) => altsOf(S.flow).find(a => a.block.id === b.id)?.root || null;
/** Le nom d'un bloc dans la fiche : un remplaçant s'annonce (« Sinon · Profit »). */
const stepName = (b) => (altRoot(b) ? tt('Sinon') + ' · ' : b.type === 'dress' && hostOf(b) ? tt('Avec') + ' · ' : '') + tt(BLOCKS[b.type].title);
const head = (b, def) => `<header class="insp-h ${tone(def)}">
    <div class="insp-top"><span class="ico">${faceOf(b)}</span>
      <span class="insp-t"><small>${esc((altRoot(b) ? tt('Sinon') + ' · ' : '') + tt(def.label || STAGES[def.stage]))}</small><b id="insp-title">${esc(tt(def.title))}</b></span>
      <span class="grow"></span><button class="mini insp-help" data-guide="blocks" data-guide-at="${esc(b.type)}" title="${esc(tt('Ce bloc dans le guide'))}">${ic('help')}</button>${closeBtn()}</div>
    <p class="insp-hint">${esc(tt(def.hint))}</p>
    ${altRoot(b) ? `<p class="insp-hint insp-alt">${ic('refresh')}<span>${esc(tt('Essayé à la place de « {name} » quand aucune offre n’est trouvée pour un joueur. Le reste de la chaîne est gardé.', { name: tt(BLOCKS[altRoot(b).type].title) }))}</span></p>` : ''}</header>`;
/** L'ordre de la fiche : les sources, puis la chaîne du Compte ; un bloc isolé se met au bout. */
function blockSeq() {
  // Chaque remplaçant (« Sinon ») juste après le bloc qu'il remplace.
  const alts = altsOf(S.flow);
  const own = (b) => { const d = dressOf(S.flow, b); return d?.id ? [b, d] : [b]; };   // l'Habillage juste après son bloc
  const seq = [...S.flow.blocks.filter(isSource), ...chainOf(S.flow).flatMap(b => [...own(b), ...alts.filter(a => a.root === b).flatMap(a => own(a.block))])];
  for (const b of S.flow.blocks) if (!seq.includes(b)) seq.push(b);
  return seq;
}
// Les étapes du scénario, en haut de la fiche : un clic passe à un autre bloc ; un point rouge = à régler.
function stepper(b) {
  const bad = new Set(problems().filter(p => p.level === 'error' && p.block).map(p => p.block));
  return `<nav class="insp-steps" aria-label="${esc(tt('Les blocs du scénario'))}">${blockSeq().map(x => {
    const d = BLOCKS[x.type];
    return `<button class="st ${tone(d)}${x.id === b.id ? ' on' : ''}${bad.has(x.id) ? ' bad' : ''}" data-step="${esc(x.id)}" title="${esc(stepName(x))}"
      ${x.id === b.id ? 'aria-current="step"' : ''}>${ic(d.icon)}<span><span>${esc(stepName(x))}</span></span></button>`;
  }).join('<i class="st-sep"></i>')}</nav>`;
}
// En bas : retirer le bloc (le Compte ne se retire pas), revenir, passer au suivant.
function footBtn(b) {
  const seq = blockSeq(), at = seq.findIndex(x => x.id === b.id);
  const prev = seq[at - 1], next = seq[at + 1];
  return `<footer class="insp-foot">${b.type === 'account' ? '' : `<button class="btn ghost danger" data-rm="${esc(b.id)}">${ic('x')}<span>${esc(tt('Retirer'))}</span></button>`}
    <span class="grow"></span>
    ${prev ? `<button class="btn ghost" data-step="${esc(prev.id)}" title="${esc(stepName(prev))}"><span>${esc(tt('Précédent'))}</span></button>` : ''}
    ${next ? `<button class="btn" data-close-insp title="${esc(tt('Fermer la fiche sans passer les autres blocs'))}">${ic('check')}<span>${esc(tt('Terminé'))}</span></button>
      <button class="btn primary" data-step="${esc(next.id)}"><span>${esc(tt('Suivant : {name}', { name: stepName(next) }))}</span>${ic('chevron')}</button>`
      : `<button class="btn primary" data-close-insp>${ic('check')}<span>${esc(tt('Terminé'))}</span></button>`}</footer>`;
}
const note = (text) => `<p class="insp-note">${esc(text)}</p>`;
/** Un titre de partie dans une fiche (numéroté ou non), avec sa phrase toujours visible. */
const sec = (n, title, text) => `<div class="sec">${n ? `<b class="sec-n num">${n}</b>` : ''}<span class="sec-t"><b>${esc(title)}</b><small>${esc(text)}</small></span></div>`;
/** Un réglage écrit comme une phrase : « de {a} à {b} items RAP », chaque {nom} remplacé par son champ. */
const words = (text, fields = {}) => `<span class="rng">${text.split(/\{(\w+)\}/).map((p, k) => (k % 2 ? fields[p] || '' : p.trim() ? `<i>${esc(p.trim())}</i>` : '')).join('')}</span>`;
/** Dans la fiche d'Items donnés (projecteds) : l'habillage est un bloc à part, branché dessous. D'ici on l'ajoute ou on l'ouvre. */
function dressCard(b) {
  const d = dressOf(S.flow, b);
  return group('layers', tt('Habiller l’offre'), `<p class="muted">${esc(tt(d ? 'Ton projected part avec des items à côté. Ils se règlent dans le bloc Habillage, branché sous celui-ci.'
    : 'Ton projected part avec quelques-uns de tes items, contre plusieurs items de son côté : le calcul est moins évident pour lui.'))}</p>
    <button class="btn" ${d?.id ? `data-step="${esc(d.id)}"` : 'data-dress-add'}>${ic(d ? 'settings' : 'plus')}<span>${esc(tt(d ? 'Régler l’habillage' : 'Ajouter un Habillage'))}</span></button>`);
}
const PREVIEW_MAX = 27;   // trois rangées de tuiles dans la fiche
/** La fiche de l'Habillage : combien d'items, lesquels, et ce que RoNote mettrait aujourd'hui à côté du projected. */
function dressBody(b) {
  const g = hostOf(b), smart = b.fillMax === 'smart';
  const pv = g && S.mine ? dressPreview(S.flow, g, S.mine) : null;
  const why = !g ? tt('Ce bloc n’est branché sous aucun bloc Items donnés : tire la sortie « Avec », en bas d’Items donnés, jusqu’ici.')
    : g.mode !== 'proj' ? tt('L’Habillage ne sert qu’avec tes projecteds : passe Items donnés sur « Mes projecteds ».')
    : !S.mine ? (S.mineErr || tt('Chargement de ton inventaire…')) : !pv ? tt('Choisis d’abord un projected dans Items donnés.') : '';
  const kinds = dressKinds(b), order = dressOrder(b), name = pv?.proj.name || '?';
  const tilesOf = (list) => `<div class="tiles">${list.slice(0, PREVIEW_MAX).map(i => tileHtml(i)).join('')}</div>${list.length > PREVIEW_MAX ? `<p class="muted">${esc(tt('et {n} autres', { n: list.length - PREVIEW_MAX }))}</p>` : ''}`;
  return row('layers', tt('Items ajoutés à côté du projected, au plus'), seg('fillMax', b.fillMax ?? 2, [...Array(DRESS_MAX).keys()].map(k => [String(k + 1), String(k + 1)]).concat([['smart', 'Smart']])),
      tt(smart ? 'Smart : RoNote essaie 1 à {n} items et garde le nombre qui fait la meilleure offre. Le prix du projected vaut pour tout le trade.'
        : 'Le prix du projected vaut pour tout le trade.', { n: DRESS_MAX }))
    + row('lock', tt('Jamais le projected seul'), toggle('must', !!b.must), tt('Sans item à mettre à côté, le joueur est sauté au lieu de recevoir ton projected seul.'))
    // 1. Le filtre : ce qui a le droit de partir. 2. Le choix : ce que RoNote prend parmi eux (20 déc., MYd : « pas d'intérêt logique »).
    + sec(1, tt('Ce qui peut partir'), tt('Les items de ton inventaire qui ont le droit d’accompagner le projected. Jamais un autre projected ni un rare.'))
    + row('box', tt('Genre d’items'), seg('kinds', kinds, Object.entries(DRESS_KINDS).map(([k, v]) => [k, tt(v)])),
      tt('Un item « RAP seulement » n’a pas de value : le joueur lit son RAP.'))
    + (kinds === 'rap' ? '' : row('chart', tt(kinds === 'both' ? 'Demande de ceux à value, au moins' : 'Demande, au moins'), seg('demand', String(dressDemand(b)), [[-1, 'Toutes'], [2, DEMANDS[2]], [3, DEMANDS[3]], [4, DEMANDS[4]]].map(([n, l]) => [String(n), tt(l)])),
      tt('La demande Rolimon’s : un item demandé donne envie d’accepter. « Toutes » : n’importe lequel, même peu demandé ou en baisse ; sinon un item en baisse n’est jamais pris.')))
    + row('scale', tt('Chaque item vaut au plus'), seg('share', String(dressShare(b)), DRESS_SHARES.map(n => [String(n), `${n} %`])),
      tt('En part du projected : il reste la pièce principale du trade.'))
    + invPicker(b, 'companions', { label: tt('Accompagnement : seulement ces items'), add: tt('Choisir les items'),
      empty: tt('Vide : tout ton inventaire compte. Choisis des items pour que RoNote ne prenne qu’eux.') })
    + invPicker(b, 'except', { label: tt('Exclusions : jamais données'), add: tt('Ajouter une exclusion'), empty: tt('Aucune exclusion.') })
    + group('eye', why ? tt('Aperçu') : tt(pv.total > 1 ? '{n} de tes items conviennent' : pv.total ? '1 de tes items convient' : 'Aucun de tes items ne convient', { n: pv.total }),
      why ? `<p class="muted">${esc(why)}</p>` : pv.total ? `<p class="muted">${esc(tt('À côté de « {name} », avec ces réglages.', { name }))}</p>${tilesOf(pv.all)}`
        : `<p class="warn-t">${esc(tt('Rien ne peut partir à côté de « {name} » : élargis le genre, la demande ou la valeur.', { name }))}</p>`)
    + sec(2, tt('Ceux que RoNote prend'), tt(order === 'random' ? 'Parmi eux, RoNote en tire quelques-uns au hasard pour chaque joueur : tes offres ne se ressemblent pas. Si aucune offre ne tient avec eux, il essaie avec les autres.'
      : 'Les mêmes items à chaque joueur : quand plus de {n} conviennent, RoNote ne garde que ceux-là pour monter l’offre.', { n: POOL_CAP - 1 }))
    + row('dice', tt('Lesquels'), seg('order', order, Object.entries(DRESS_ORDERS).filter(([k]) => k !== 'demand' || kinds !== 'rap').map(([k, v]) => [k, tt(v)])))
    + (pv && !pv.random && pv.total > pv.items.length ? group('check', tt('RoNote ne se sert que de ceux-ci.'), tilesOf(pv.items)) : '');
}

/* ----------------------------- Authentificateur -----------------------------
   Le bloc lie le code 2FA automatique (totp.js) à l'envoi : le mot de passe RoNote tapé une fois, la clé
   reste ouverte pour le Mass send jusqu'à sa fin (holdForMass) ; le service worker répond alors lui-même
   quand Roblox demande le code, et l'envoi continue au lieu de se mettre en pause. */
async function refreshAuth() {
  const id = Number(S.me) || 0;
  const vault = !!(id && await vaultOf(id).catch(() => null));
  const held = !!(vault && await massSecret(id).catch(() => null));
  const open = !!(vault && await openSecret(id).catch(() => null));
  const was = JSON.stringify(S.auth);
  S.auth = { vault, held, open };
  if (JSON.stringify(S.auth) === was || !S.flow) return;
  renderCanvas(); renderRun();
  // Le code 2FA se règle dans la fiche du Compte depuis le 18 déc. : sans elle ici, « Lier » ne montrait aucun résultat.
  if (['auth', 'account'].includes(block()?.type)) renderInspector();
}
/** Le champ du mot de passe et son bouton ; `then` : « resume » relance l'envoi une fois lié. */
const authLink = (then = '') => S.auth.open
  ? `<div class="auth-row"><button class="btn primary" type="button" data-auth-link="${then}">${ic('lock')}<span>${esc(then ? tt('Lier et reprendre') : tt('Lier à l’envoi'))}</span></button></div>
     <small class="auth-hint">${esc(tt('Ton code 2FA automatique est déjà déverrouillé : pas besoin du mot de passe.'))}</small>`
  : `<div class="auth-row">${pwField(`<input class="inp auth-pw" type="password" autocomplete="off" spellcheck="false" placeholder="${esc(tt('Mot de passe RoNote'))}" aria-label="${esc(tt('Mot de passe RoNote'))}">`)}
     <button class="btn primary" type="button" data-auth-link="${then}">${esc(then ? tt('Lier et reprendre') : tt('Lier'))}</button></div>
     <small class="auth-err" role="alert"></small>`;
function authCards() {
  if (!S.me) return `<p class="err-t">${esc(tt('Connecte-toi sur roblox.com, puis recharge cette page.'))}</p>`;
  if (!S.auth.vault) {
    return group('lock', tt('Code 2FA automatique'), `<p class="card-p">${esc(tt('Pas encore activé sur ce compte. Active-le une fois : la page Sécurité de Roblox s’ouvre, et l’assistant de RoNote dans la barre latérale, à côté.'))}</p>
      <button class="btn primary" type="button" data-auth-setup>${ic('sidebar')}<span>${esc(tt('Activer à côté de Roblox'))}</span></button>`)
      + note(tt('Sans code automatique, l’envoi se met en pause quand Roblox demande le code.'));
  }
  return group('lock', tt('Code 2FA automatique'), S.auth.held
    ? `<p class="card-p">${ic('check')} <b>${esc(tt('Lié à l’envoi.'))}</b> ${esc(tt('Quand Roblox demande le code, RoNote le remplit tout seul et l’envoi continue.'))}</p>
       <button class="btn ghost" type="button" data-auth-unlink>${esc(tt('Délier'))}</button>`
    // Déjà déverrouillé (20 déc., MYd : « pas obligé de mettre link chaque fois ») : rien à cliquer, authReady lie au lancement.
    : S.auth.open ? `<p class="card-p">${ic('check')} <b>${esc(tt('Prêt.'))}</b> ${esc(tt('Ton code 2FA est déverrouillé : RoNote le lie tout seul au lancement de l’envoi. Rien à faire.'))}</p>`
    : `<p class="card-p">${esc(tt('Tape ton mot de passe RoNote, puis Entrée : RoNote remplira le code 2FA à chaque fois que Roblox le demande. Sans ça, il te sera demandé au lancement.'))}</p>${authLink()}`)
    + note(tt('La clé reste dans la mémoire du navigateur pendant l’envoi, jamais sur le disque, et n’est rendue qu’au Mass send : elle s’efface à la fin de l’envoi, avec « Délier » ou à la fermeture du navigateur.'));
}
async function linkAuth(btn) {
  const id = Number(S.me) || 0, box = btn.closest('.gp, .run-auth') || document;
  const pw = box.querySelector('.auth-pw'), err = box.querySelector('.auth-err');
  let secret = await openSecret(id).catch(() => null);
  if (!secret) {
    if (!pw?.value) { if (err) err.textContent = tt('Tape ton mot de passe RoNote.'); pw?.focus(); return false; }
    btn.disabled = true;
    secret = await secretFromPassword(id, pw.value).catch(() => null);
    btn.disabled = false;
    pw.value = '';
    if (!secret) { if (err) err.textContent = tt('Mot de passe incorrect.'); pw.focus(); return false; }
    // Comme partout où l'on tape ce mot de passe : la clé reste ouverte le temps choisi dans les réglages, et le
    // prochain envoi se lie tout seul.
    await keepOpen(id, secret);
  }
  if (!(await holdForMass(id, secret).catch(() => false))) { if (err) err.textContent = tt('Ton navigateur ne peut pas garder la clé ouverte.'); return false; }
  await refreshAuth();
  return true;
}
/** Avant de lancer : un bloc Authentificateur relié doit être lié (sans mot de passe si le code est déjà déverrouillé). */
async function authReady(flow) {
  const b = activeBlocks(flow).find(x => x.type === 'auth');
  if (!b) return true;
  await refreshAuth();
  if (S.auth.held) return true;
  if (S.auth.open) { const s = await openSecret(S.me).catch(() => null); if (s && await holdForMass(S.me, s).catch(() => false)) { await refreshAuth(); return true; } }
  // Le mot de passe se demande ici, au moment de lancer : Entrée, et l'envoi continue.
  if (S.auth.vault) {
    const secret = await askSecret();
    if (!secret) return false;
    await keepOpen(S.me, secret);
    if (await holdForMass(S.me, secret).catch(() => false)) { await refreshAuth(); return true; }
    toast(tt('Ton navigateur ne peut pas garder la clé ouverte.'));
    return false;
  }
  if (flow === S.flow) focusBlock(b.id);
  toast(tt('Active d’abord le code 2FA automatique.'));
  return false;
}
/** La fenêtre du mot de passe RoNote : Entrée valide, un mot de passe faux se retape sur place. Rend la clé, ou null. */
function askSecret() {
  return new Promise((done) => {
    const sheet = document.createElement('div');
    sheet.className = 'sheet dlg';
    sheet.innerHTML = `<div class="sheet-card dlg-card" role="dialog" aria-modal="true" aria-labelledby="dlg-t" aria-describedby="dlg-x">
      <b id="dlg-t" class="dlg-t">${esc(tt('Ton mot de passe RoNote'))}</b>
      <p id="dlg-x" class="dlg-x">${esc(tt('Pour que RoNote remplisse le code 2FA tout seul pendant l’envoi. Tape-le, puis Entrée.'))}</p>
      <div class="auth-row">${pwField(`<input class="inp" type="password" autocomplete="off" spellcheck="false" aria-labelledby="dlg-t">`)}</div>
      <small class="auth-err" role="alert"></small>
      <div class="dlg-foot"><button class="btn ghost" data-v="0">${esc(tt('Annuler'))}</button><button class="btn primary" data-v="1">${esc(tt('Continuer'))}</button></div></div>`;
    const back = document.activeElement, pw = sheet.querySelector('input'), err = sheet.querySelector('.auth-err'), ok = sheet.querySelector('[data-v="1"]');
    const close = (secret) => { sheet.remove(); back?.focus?.(); done(secret); };
    const submit = async () => {
      if (!pw.value || ok.disabled) { pw.focus(); return; }
      ok.disabled = true;
      const secret = await secretFromPassword(Number(S.me) || 0, pw.value).catch(() => null);
      if (secret) { close(secret); return; }
      ok.disabled = false; err.textContent = tt('Mot de passe incorrect.'); pw.select();
    };
    sheet.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-v]');
      if (b?.dataset.v === '1') submit(); else if (b || ev.target === sheet) close(null);
    });
    sheet.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') close(null); else if (ev.key === 'Enter' && ev.target === pw) submit();
    });
    document.body.append(sheet);
    pw.focus();
  });
}

/* --------------------------------- clavier --------------------------------- */
/** Les raccourcis, par groupe : [touches, ce qu'elles font]. La fenêtre « ? » les montre tous. */
const KEYS = [
  ['Choisir', [
    ['Clic', 'Choisir un bloc'], ['Double-clic · Entrée', 'Ouvrir les réglages du bloc'], ['Maj + Clic', 'Ajouter ou retirer un bloc de la sélection'],
    ['Glisser le fond', 'Choisir plusieurs blocs d’un coup (mode Sélection)'], ['Ctrl + A', 'Tout choisir'],
    ['Tab', 'Bloc suivant (Maj : précédent)'], ['Échap', 'Tout désélectionner, fermer']]],
  ['Modifier', [
    ['A', 'Ajouter un bloc sous la souris (ou double-clic sur le fond)'], ['Suppr', 'Retirer la sélection'],
    ['Ctrl + D', 'Dupliquer'], ['Ctrl + C · Ctrl + V', 'Copier · coller (aussi dans un autre scénario)'], ['Ctrl + X', 'Couper'],
    ['← ↑ → ↓', 'Déplacer la sélection (Maj : plus loin)'], ['Alt + Glisser', 'Déplacer sans s’aimanter aux autres blocs'], ['Ctrl + Z · Ctrl + Y', 'Annuler · rétablir'], ['L', 'Ranger les blocs']]],
  ['Voir', [
    ['Espace + Glisser', 'Se déplacer (ou clic droit, clic du milieu)'], ['V · H', 'Mode Sélection · mode Main'],
    ['Molette · + · −', 'Zoomer, dézoomer'], ['0', 'Zoom à 100 %'], ['F', 'Tout voir'], ['M', 'Mini-carte'],
    ['/', 'Chercher un bloc dans la colonne'], ['P', 'Aperçu de l’envoi'], ['?', 'Les raccourcis, dans le guide']]]
];
const keysHtml = () => `<div class="keys">${KEYS.map(([g, rows]) => `<div class="kg"><b class="kg-t">${esc(tt(g))}</b>${rows.map(([k, what]) =>
  `<div class="kr"><span class="kk">${k.split(' · ').map(x => `<span>${x.split(' + ').map(c => `<kbd>${esc(tt(c))}</kbd>`).join('<i>+</i>')}</span>`).join('<i>·</i>')}</span><span class="kw">${esc(tt(what))}</span></div>`).join('')}</div>`).join('')}</div>`;

/* ---------------------------------- le guide ----------------------------------
   Ce qu'est le Mass send, un premier envoi pas à pas, comment ça marche, le dictionnaire des blocs (chacun
   avec ses réglages expliqués), le lexique et les raccourcis (guide.js). Une recherche filtre blocs et lexique. */
const P = (x) => `<p>${esc(tt(x))}</p>`;
function guideBlocks(q = '') {
  const order = Object.keys(BLOCKS).sort((a, c) => BLOCKS[a].stage - BLOCKS[c].stage);
  const out = [];
  let stage = -1;
  for (const type of order) {
    const d = BLOCKS[type], rows = BLOCK_DOC[type] || [];
    const text = [d.title, d.hint, ...rows.flat()].map(x => tt(x) + ' ' + x).join(' ').toLowerCase();
    if (q && !text.includes(q)) continue;
    if (!q && d.stage !== stage) { stage = d.stage; out.push(`<h4 class="g-stage">${esc(tt(STAGES[d.stage]))}</h4>`); }
    out.push(`<article class="g-block ${tone(d)}" id="g-${type}"><header><span class="ico">${ic(d.icon)}</span><div><b>${esc(tt(d.title))}</b>
      <small>${esc(tt(d.required ? 'Obligatoire' : d.single ? 'Un seul par scénario' : hasAlt(type) ? 'Un sur la chaîne, d’autres en « Sinon »' : 'Autant que tu veux'))}</small></div></header>
      <p>${esc(tt(d.hint))}</p>${rows.length ? `<dl>${rows.map(([n, x]) => `<dt>${esc(tt(n))}</dt><dd>${esc(tt(x))}</dd>`).join('')}</dl>` : ''}</article>`);
  }
  return out.join('');
}
function guideWords(q = '') {
  const rows = WORDS.filter(([w, x]) => !q || `${tt(w)} ${tt(x)} ${w}`.toLowerCase().includes(q));
  return rows.length ? `<dl class="g-words">${rows.map(([w, x]) => `<dt>${esc(tt(w))}</dt><dd>${esc(tt(x))}</dd>`).join('')}</dl>` : '';
}
function guideBody(sec, q) {
  if (q) return guideBlocks(q) + guideWords(q) || `<p class="muted">${esc(tt('Rien trouvé.'))}</p>`;
  switch (sec) {
    case 'intro': return `<h3>${esc(tt('Le Mass send, c’est quoi ?'))}</h3>${INTRO.map(P).join('')}
      <div class="g-chain">${[0, 1, 2, 4, 5, 6].map(st => `<span class="s${st}">${esc(tt(STAGES[st]))}</span>`).join(`<i>${ic('chevron')}</i>`)}</div>
      <button class="btn primary" data-guide="start"><span>${esc(tt('Mon premier envoi'))}</span>${ic('chevron')}</button>`;
    case 'start': return `<h3>${esc(tt('Ton premier envoi, pas à pas'))}</h3><ol class="g-steps">${START.map(([t, x]) =>
      `<li><b>${esc(tt(t))}</b><span>${esc(tt(x))}</span></li>`).join('')}</ol>`;
    case 'how': return `<h3>${esc(tt('Comment ça marche'))}</h3>${HOW.map(([t, x]) => `<section class="g-sec"><b>${esc(tt(t))}</b>${P(x)}</section>`).join('')}`;
    case 'blocks': return `<h3>${esc(tt('Les blocs'))}</h3>${P('Chaque bloc, à quoi il sert et ce que veulent dire ses réglages. Dans une fiche, le « ? » t’amène ici.')}${guideBlocks()}`;
    case 'words': return `<h3>${esc(tt('Lexique'))}</h3>${guideWords()}`;
    case 'keys': return `<h3>${esc(tt('Raccourcis clavier'))}</h3>${keysHtml()}`;
  }
  return '';
}
/** Ouvre le guide sur une section (et, pour les blocs, sur l'un d'eux) ; sans argument, là où on l'avait laissé. */
function openGuide(sec = S.guide || 'intro', at = null) {
  S.guide = sec;
  localStorage.setItem('ronote.mass.guideSeen', '1');
  $('#guide-nav').innerHTML = GUIDE_SECTIONS.map(([k, n, i]) =>
    `<button class="gn${k === sec ? ' on' : ''}" data-guide="${k}">${ic(i)}<span>${esc(tt(n))}</span></button>`).join('');
  const q = $('#guide-q').value.trim().toLowerCase();
  $('#guide-body').innerHTML = guideBody(sec, q);
  $('#guide-sheet').hidden = false;
  const target = at && $('#g-' + at);
  if (target) { target.scrollIntoView({ block: 'start' }); target.classList.add('flash'); }
  else $('#guide-body').scrollTop = 0;
}
const closeGuide = () => { $('#guide-sheet').hidden = true; };

function onKey(ev) {
  const typing = ev.target.closest?.('input, textarea, select, [contenteditable]');
  const guide = !$('#guide-sheet').hidden, fiche = $('#inspector').classList.contains('open');
  const modal = !$('#preview-sheet').hidden || guide || fiche;
  const k = ev.key.toLowerCase();
  if (ev.key === 'Escape') {
    // Une chose à la fois : la fenêtre du dessus, puis la fiche (le bloc reste choisi), puis la sélection.
    if (!$('#preview-sheet').hidden || guide || S.quick) { $('#preview-sheet').hidden = true; closeGuide(); closeQuick(); return; }
    if (fiche) { S.open = false; renderCanvas(); renderInspector(); return; }
    if (!typing) canvasHandlers.clear();
    return;
  }
  if (typing || ev.altKey || !S.flow) return;
  if (ev.ctrlKey || ev.metaKey) {
    if (k === 'z' || k === 'y') { ev.preventDefault(); histGo(k === 'y' || ev.shiftKey ? 1 : -1); return; }
    if (modal) return;
    if (k === 'a') { ev.preventDefault(); closeQuick(); pickIds(S.flow.blocks.map(b => b.id)); return; }
    if (k === 'c' || k === 'x') {
      if (!copySel()) return;
      ev.preventDefault();
      const n = S.clip.blocks.length;
      if (k === 'x') { removeSelected(); renderInspector(); }
      toast(tt(n > 1 ? '{n} blocs copiés : Ctrl+V pour coller' : '1 bloc copié : Ctrl+V pour coller', { n }), 'ok');
      return;
    }
    if (k === 'v' && S.clip) { ev.preventDefault(); pasteClip(S.clip, 40 * ++S.pasteN); return; }
    if (k === 'd') { ev.preventDefault(); duplicateSel(); }
    return;
  }
  if (modal) return;
  // Dans le sélecteur ou l'inspecteur, Suppr après un clic sur une vignette ne doit pas retirer tout le bloc.
  const inPanel = ev.target.closest('#picker, #inspector');
  if (ev.key === 'Delete' || ev.key === 'Backspace') { if (!inPanel) { ev.preventDefault(); removeSelected(); renderInspector(); } return; }
  const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
  if (arrows[k] && !inPanel) { const [x, y] = arrows[k], d = ev.shiftKey ? 50 : 10; if (nudge(x * d, y * d)) ev.preventDefault(); return; }
  if (k === 'tab' && !inPanel && !ev.target.closest('.side, .bar')) { ev.preventDefault(); cycleBlock(ev.shiftKey ? -1 : 1); return; }
  if (ev.key === '?' || (ev.key === '/' && ev.shiftKey)) { ev.preventDefault(); openGuide('keys'); return; }
  if (k === 'enter' && S.sel && !S.picked.size && !inPanel && !ev.target.closest('button, a')) { ev.preventDefault(); canvasHandlers.open(S.sel); return; }
  if (inPanel && ev.target.matches('button, a')) return;   // Espace / lettres sur un bouton du panneau : le navigateur s'en charge
  const act = {
    f: () => S.cv?.fit(300), 0: () => S.cv?.zoomBy(0), '+': () => S.cv?.zoomBy(1), '=': () => S.cv?.zoomBy(1), '-': () => S.cv?.zoomBy(-1),
    l: () => canvasHandlers.tidy(), m: () => canvasHandlers.toggleMap(), v: () => canvasHandlers.setHand(false), h: () => canvasHandlers.setHand(true),
    p: () => { if (!$('#preview').disabled) $('#preview').click(); },
    '/': () => { showTab('pal'); $('#pal-q')?.focus(); },
    a: () => {
      const r = $('#canvas').getBoundingClientRect(), m = S.mouse;
      const inside = m && m.clientX > r.left && m.clientX < r.right && m.clientY > r.top && m.clientY < r.bottom;
      openQuickAdd(inside ? m : { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }, null, null);
    }
  }[k] || null;
  if (act && !ev.repeat) { ev.preventDefault(); act(); }
}

/* ---------------------------------- envoi ---------------------------------- */
const STATUS = { running: 'Envoi en cours', paused: 'En pause', done: 'Terminé', stopped: 'Arrêté' };
const WHY = {
  '2sv': 'Roblox demande une vérification en deux étapes : ajoute le bloc Authentificateur (ou envoie un trade à la main sur roblox.com), puis reprends.',
  errors: 'Cinq erreurs de suite : regarde le journal, puis reprends.',
  'not-logged': 'Pas connecté à Roblox.',
  'no-targets': 'Plus personne à contacter.',
  max: 'Nombre de trades atteint.',
  time: 'Durée atteinte.',
  values: "Les values Rolimon's ne sont pas à jour : rien ne part sur des chiffres faux. Reprends quand elles reviennent.",
  user: '',
  confirm: '',
  'me-blocked': 'Roblox refuse les trades depuis ton compte en ce moment (restriction, ou tes réglages de trade sur roblox.com › Paramètres › Confidentialité) : rien ne part. Règle-le, puis reprends.'
};

function logRow(e) {
  const when = new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const who = e.uid ? `<a href="https://www.roblox.com/users/${Number(e.uid)}/profile" target="_blank" rel="noopener">${esc(e.name || String(e.uid))}</a>` : '';
  const rx = (v) => (Number(v) > 0 ? ` + ${fmtNum(v)} R$` : '');
  const what = e.give ? `<span class="items-l">${esc(e.give.join(', ') + rx(e.giveRobux))}</span> → ${esc(e.get.join(', ') + rx(e.getRobux))}` : '';
  const d = Number(e.getValue) - Number(e.giveValue);
  const m = Number.isFinite(e.margin) ? `<span class="${e.margin >= 0 ? 'up' : 'down'} num">${e.margin > 0 ? '+' : ''}${e.margin} %${Number.isFinite(d) ? ` · ${signed(d)}` : ''}</span>` : '';
  const kind = { sim: tt('simulé'), sent: tt('envoyé'), skip: tt('sauté'), error: tt('erreur'), challenge: tt('2 étapes'), limited: tt('freiné'), offer: tt('offre'), cancel: tt('annulé (devenu perdant)'), info: tt('à savoir'), 'me-blocked': tt('ton compte bloqué') }[e.kind] || e.kind;
  const why = e.kind === 'skip' ? tt(SKIP_LABEL[e.reason] || e.reason || '') + missSay(e) + (e.pre ? ` · ${tt('vu chez Rolimon’s')}` : '') : e.msg ? tt(e.msg, e.vars)
    : e.tradeId ? `#${Number(e.tradeId)}${e.retried ? ' · ' + tt('offre remontée après un refus') : ''}` : '';
  const why2 = why + (e.relaxed ? ` · ${tt('Smart : gain en value seulement, rien sur les deux à la fois')}` : '')
    + (FALLBACKS[e.alt] ? ` · ${tt('plan B : {s}', { s: tt(FALLBACKS[e.alt][0]) })}` : e.alt ? ` · ${tt('sinon')}` : '')
    + (e.asked ? ` · ${tt('{n} item(s) de son annonce ajouté(s)', { n: e.asked })}` : '');
  return `<tr><td class="num">${when}</td><td>${who}</td><td>${what}</td><td>${m}</td><td class="k-${esc(e.kind)}">${esc(kind)} <span class="muted">${esc(why2)}</span></td></tr>`;
}

/**
 * Le rythme réel (trades par heure sur les envois récents) et l'heure de fin estimée : ce qui reste
 * à envoyer, à ce rythme-là (au délai réglé tant qu'il n'y a pas deux envois pour le mesurer).
 */
function runPace(j) {
  const at = (j.sentAt || []).slice().sort((a, b) => a - b);
  const left = j.cfg?.pace?.endless ? 0 : Math.max(0, (j.cfg?.pace?.maxTrades || 0) - j.stats.sent);
  const gap = at.length >= 2 ? (at.at(-1) - at[0]) / (at.length - 1) : (j.cfg?.pace?.delay || 60) * 1000;
  const perHour = at.length >= 2 && gap > 0 ? Math.round(3600e3 / gap) : null;
  const end = j.status === 'running' && left ? Math.max(Date.now(), j.pauseUntil || j.nextAt || 0) + Math.max(0, left - 1) * gap : null;
  return { perHour, end };
}
/**
 * Le fil de l'envoi (20 déc., maquettes C + E choisies par MYd) : une ligne dans le temps, un gros point par trade
 * (joueur, items en image, gain), une petite ligne grise par joueur sauté, orange quand Roblox freine.
 */
const picKey = (r) => `i${r.a || 0}:${r.b || 0}:${r.l || 0}`;
const feedThumbs = (refs, names) => refs.map((r, n) => `<span class="fd-th${r.p ? ' pj' : ''}" title="${esc(names[n] || '')}${r.p ? ' · ' + esc(tt('projected')) : ''}">${thumb(S.pics.get(picKey(r)))}</span>`).join('');
function feedRow(e) {
  const when = new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const link = (cls, inner) => (e.uid ? `<a class="${cls}" href="https://www.roblox.com/users/${Number(e.uid)}/profile" target="_blank" rel="noopener" title="${esc(e.name || String(e.uid))}">${inner}</a>` : '');
  const name = esc(e.name || String(e.uid || ''));
  if (!e.give) {
    const kind = { error: tt('erreur'), challenge: tt('2 étapes'), limited: tt('freiné'), info: tt('à savoir'), 'me-blocked': tt('ton compte bloqué') }[e.kind];
    const why = e.kind === 'skip' ? tt(SKIP_LABEL[e.reason] || e.reason || '') + missSay(e) + (e.pre ? ` · ${tt('vu chez Rolimon’s')}` : '') : e.msg ? tt(e.msg, e.vars) : '';
    return `<div class="fd s" data-k="${esc(e.kind)}"><time class="num">${when}</time>${link('fd-n', name)}${kind ? `<b>${esc(kind)}</b>` : ''}<span>${esc(why)}</span></div>`;
  }
  const rx = (v) => (Number(v) > 0 ? `<span class="fd-rx num">+ ${fmtNum(v)} R$</span>` : '');
  const d = Number(e.getValue) - Number(e.giveValue);
  const gain = Number.isFinite(e.margin) ? `<span class="fd-gain ${e.margin >= 0 ? 'up' : 'down'} num">${e.margin > 0 ? '+' : ''}${e.margin} %${Number.isFinite(d) ? `<em>${signed(d)}</em>` : ''}</span>` : '';
  // Un envoi d'avant le 20 déc. n'a pas gardé les identifiants de ses items : leurs noms, comme avant.
  const items = e.gi && e.ti ? `<span class="fd-it">${feedThumbs(e.gi, e.give)}${rx(e.giveRobux)}<i class="fd-ar">→</i>${feedThumbs(e.ti, e.get)}${rx(e.getRobux)}</span><span class="fd-nm">${esc(e.get.join(', '))}</span>`
    : `<span class="fd-nm"><span class="items-l">${esc(e.give.join(', '))}</span> → ${esc(e.get.join(', '))}</span>`;
  const kind = { sim: tt('simulé'), offer: tt('offre'), cancel: tt('annulé (devenu perdant)') }[e.kind];
  const notes = [e.retried ? tt('offre remontée après un refus') : '', e.relaxed ? tt('Smart : gain en value seulement, rien sur les deux à la fois') : '', e.asked ? tt('{n} item(s) de son annonce ajouté(s)', { n: e.asked }) : ''].filter(Boolean).join(' · ');
  const head = S.pics.get('u' + e.uid);
  return `<div class="fd t" data-k="${esc(e.kind)}"><time class="num">${when}</time>${link('fd-who', `<span class="fd-av">${head ? `<img src="${esc(head)}" alt="">` : ''}</span><span>${name}</span>`)}
    ${items}<span class="grow"></span>${kind ? `<span class="fd-tag k">${esc(kind)}</span>` : ''}
    ${FALLBACKS[e.alt] ? `<span class="fd-tag">${esc(tt('plan B : {s}', { s: tt(FALLBACKS[e.alt][0]) }))}</span>` : e.alt ? `<span class="fd-tag">${esc(tt('sinon'))}</span>` : ''}
    ${notes ? `<span class="fd-note" title="${esc(notes)}">${ic('help')}</span>` : ''}${gain}${e.tradeId ? `<span class="fd-id num">#${Number(e.tradeId)}</span>` : ''}</div>`;
}
/** Les images du fil : demandées une fois par item et par joueur, en un seul lot (le service worker a son cache). */
async function loadPics(list) {
  const items = [], users = [];
  for (const e of list) {
    if (!e.give) continue;
    for (const r of [...(e.gi || []), ...(e.ti || [])]) if (!S.pics.has(picKey(r))) { S.pics.set(picKey(r), ''); items.push(r); }
    if (e.uid && !S.pics.has('u' + e.uid)) { S.pics.set('u' + e.uid, ''); users.push(e.uid); }
  }
  if (!items.length && !users.length) return;
  const r = await send('pics', { items, users }).catch(() => null);
  if (!r) return;
  items.forEach((it, n) => { if (r.items?.[n]) S.pics.set(picKey(it), r.items[n]); });
  for (const [id, url] of Object.entries(r.users || {})) if (url) S.pics.set('u' + id, url);
  repaintRun();
}
/** Redessine le panneau d'envoi sans perdre la position de lecture du fil. */
function repaintRun() {
  const top = $('#run .log')?.scrollTop || 0;
  renderRun();
  const log = $('#run .log'); if (log) log.scrollTop = top;
}
/** Pourquoi les joueurs ont été sautés : chaque raison et son nombre, la plus fréquente en haut. */
function whyBars(j) {
  const all = Object.entries(j.stats.why || {}).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (!all.length) return '';
  return `<aside class="run-side"><h4>${esc(tt('Pourquoi les joueurs sont sautés'))}</h4>
    ${all.map(([r, n]) => `<div class="why-r" title="${esc(tt(SKIP_LABEL[r] || r))}"><span>${esc(tt(SKIP_LABEL[r] || r))}</span><u><i style="width:${Math.round((n / all[0][1]) * 100)}%"></i></u><b class="num">${n}</b></div>`).join('')}
    ${j.stats.spared ? `<p class="why-f" title="${esc(tt('Écartés d’après leur inventaire Rolimon’s, sans aucune requête Roblox : autant de freinage évité.'))}">${esc(tt('Sans requête Roblox'))} <b class="num">${j.stats.spared}</b></p>` : ''}</aside>`;
}

/* ---------------------------------- stats ---------------------------------- */
/**
 * Le panneau Stats (16 déc., MYd) : la limite de Roblox (100 trades sur 24 h glissantes, tous envois confondus), ce qui
 * peut encore partir aujourd'hui, et les trades du mass send par jour. Rien de neuf à demander : `state.sentAt` (tenu par
 * le service worker) et `massDays` (background/mass.js) sont déjà dans le stockage.
 */
const hm = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function renderStats() {
  const el = $('#stats');
  el.hidden = !S.statsOpen;
  $('#stats-btn')?.setAttribute('aria-expanded', String(!!S.statsOpen));
  if (!S.statsOpen) return;
  const now = Date.now();
  const r = sendRoom(S.sent24 || [], S.jobs, now, SEND_LIMIT);
  const days = S.days || {};
  const back = (n) => dayKey(now - n * 864e5);
  const week = [...Array(7).keys()].reduce((s, n) => s + (days[back(n)] || 0), 0);
  const bars = [...Array(14).keys()].reverse().map(n => ({ k: back(n), v: days[back(n)] || 0, today: n === 0 }));
  const top = Math.max(1, ...bars.map(b => b.v));
  const tone = r.left === 0 ? 'loss' : r.left <= 10 ? 'warn' : '';
  el.innerHTML = `<div class="st-grid">
    <div class="st-card" data-tone="${tone}">
      <span class="st-h">${esc(tt('Limite Roblox · 24 h'))}</span>
      <b class="st-n">${r.sent}<small> / ${r.limit}</small></b>
      <span class="bar-p"><i style="width:${Math.min(100, (r.sent / r.limit) * 100)}%"></i></span>
      <small>${esc([r.left ? tt('{n} places libres', { n: r.left }) : tt('Limite atteinte'),
        r.nextFree ? tt('une place revient à {t}', { t: hm(r.nextFree) }) : ''].filter(Boolean).join(' · '))}</small>
    </div>
    <div class="st-card">
      <span class="st-h">${esc(tt('Encore possible aujourd’hui'))}</span>
      <b class="st-n">${r.room}</b>
      <small>${esc(r.freed ? tt('{left} places libres, et {freed} qui reviennent avant minuit', { left: r.left, freed: r.freed }) : tt('jusqu’à minuit, d’après la limite de Roblox'))}</small>
    </div>
    <div class="st-card">
      <span class="st-h">${esc(tt('Reste à envoyer'))}</span>
      <b class="st-n">${r.queued === Infinity ? '∞' : r.queued}</b>
      <small>${esc(r.queued === Infinity ? tt('envoi en continu · environ {n} d’ici minuit à son rythme', { n: r.planned }) : r.queued ? tt('dans tes envois · environ {n} d’ici minuit à leur rythme', { n: r.planned }) : tt('aucun envoi en cours'))}</small>
    </div>
    <div class="st-card st-hist">
      <span class="st-h">${esc(tt('Mass send · trades partis'))}</span>
      <span class="st-row"><b class="st-n">${days[back(0)] || 0}</b><small>${esc(tt('aujourd’hui'))}</small>
        <b class="st-n st-sm">${week}</b><small>${esc(tt('sur 7 jours'))}</small></span>
      <div class="st-bars" aria-hidden="true">${bars.map(b => `<i class="${b.today ? 'today' : ''}" style="height:${Math.max(4, (b.v / top) * 100)}%" title="${esc(`${b.k} · ${b.v}`)}"></i>`).join('')}</div>
    </div>
  </div>
  <p class="st-note muted">${esc(tt('La limite compte tous tes trades envoyés (mass send, popup, roblox.com), pas les contre-offres.'))}</p>`;
}
async function loadStats() {
  const g = await B.storage.local.get(['state', 'massDays']).catch(() => ({}));
  S.sent24 = sentWindow(g.state); S.days = g.massDays || {};
  renderStats();
}

/**
 * « Aucune offre dans ta fourchette » ne disait pas quoi régler. La raison qui a écarté le plus d'offres, et la plus
 * proche de la fourchette : « la meilleure faisait −4 % (il faut de 2 % à 15 %) ».
 */
const MISS = {
  loss: 'perte trop forte', rap: 'pas assez de gain au RAP', value: 'tu y perdrais en value',
  'their-rap': 'le joueur y perdrait au RAP', 'their-value': 'le joueur y perdrait trop en value'
};
function missSay(e) {
  if (e.reason !== 'no-match') return '';
  const n = e.near, u = (v) => (n.unit === 'abs' ? signed(v) : `${v > 0 ? '+' : ''}${v} %`);
  if (e.why && e.why !== 'range' && MISS[e.why]) return ` · ${tt(MISS[e.why])}`;
  return n ? ` · ${tt('la plus proche : {m} (il faut de {a} à {b})', { m: u(n.m), a: u(n.min), b: u(n.max) })}` : '';
}
/** « gain en value », « gain en RAP », « gain sur les deux » : la base du bloc Stratégie, lisible. */
const gainSay = (v) => tt(v === 'rap' ? 'gain en RAP' : v === 'both' ? 'gain sur value et RAP' : 'gain en value');
/** Une source Profile discovery en continu dans le scénario : l'envoi n'a pas de nombre de trades. */
const endlessFlow = () => !!S.flow && activeBlocks(S.flow).some(b => b.type === 'discovery' && b.watch !== false);
/** Ce qu'attend un envoi en cours : la limite de Roblox, Roblox qui freine, de nouveaux profils (Profile discovery en continu), ou le délai. */
const waitSay = (j, s) => (j.quota > 1 ? tt('Ta limite ({n} trades sur 24 h) : reprise vers {t}', { n: j.quota, t: hm(j.pauseUntil) })
  : j.quota ? tt('Limite Roblox (100 trades sur 24 h) : reprise vers {t}', { t: hm(j.pauseUntil) })
  : j.pauseUntil ? tt('Roblox freine : reprise dans {s} s', { s })
  : j.waitUntil > Date.now() ? tt('En attente de nouveaux profils · relecture dans {s} s', { s }) : tt('Prochain dans {s} s', { s }));

function renderRun() {
  const el = $('#run');
  const j = S.job;
  if (!j) { el.hidden = true; return; }
  el.hidden = false;
  const max = j.cfg?.pace?.maxTrades || 1;
  const wait = j.status === 'running' ? Math.max(0, Math.round(((j.pauseUntil || j.nextAt || 0) - Date.now()) / 1000)) : 0;
  const pace = runPace(j), shown = j.log.slice(0, 120);
  const asking = j.status === 'paused' && j.reason === 'confirm' && j.ask;
  const both = S.jobs.filter(Boolean).length > 1;
  const tabs = both ? `<div class="run-tabs" role="tablist">${S.jobs.map((x, k) => x ? `<button role="tab" class="run-tab${(j.slot || 0) === k ? ' on' : ''}" data-slot="${k}"
      aria-selected="${(j.slot || 0) === k}"><i class="run-dot ${esc(x.status)}${x.reason === 'confirm' ? ' ask' : ''}"></i>${esc(tt('Envoi {n}', { n: k + 1 }))}<small>${esc(x.name || '')}</small></button>` : '').join('')}</div>` : '';
  el.innerHTML = `${tabs}
    <div class="run-top">
      <span class="run-pill ${esc(j.status)}${asking ? ' ask' : ''}"><i></i>${esc(tt(asking ? 'À confirmer' : STATUS[j.status] || j.status))}</span>
      <b class="run-name">${esc(j.name || '')}</b>${j.confirm ? `<em class="dev-t">${esc(tt('Validé à la main'))}</em>` : ''}
      ${j.status === 'running' ? `<span class="kv" id="run-wait">${esc(waitSay(j, wait))}</span>` : ''}
      ${pace.end ? `<span class="kv">${esc(tt('Fin estimée vers {t}', { t: new Date(pace.end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }))}</span>` : ''}
      <span class="grow"></span>
      <span class="run-t"><small>${esc(tt('Trades envoyés'))}</small><b class="num">${j.stats.sent}<em>${j.cfg?.pace?.endless ? esc(tt('en continu')) : '/ ' + max}</em></b></span>
      <span class="run-t"><small>${esc(tt('Regardés'))}</small><b class="num">${j.stats.examined}</b></span>
      <span class="run-t"><small>${esc(tt('Sautés'))}</small><b class="num">${j.stats.skipped}</b></span>
      ${j.stats.cancelled ? `<span class="run-t"><small>${esc(tt('Annulés'))}</small><b class="num">${j.stats.cancelled}</b></span>` : ''}
      ${pace.perHour ? `<span class="run-t"><small>${esc(tt('Rythme'))}</small><b class="num">${esc(tt('{n} / h', { n: pace.perHour }))}</b></span>` : ''}
      ${j.flowId && j.flowId !== S.flow?.id && S.flows.some(f => f.id === j.flowId) ? `<button class="btn ghost" data-open-flow="${esc(j.flowId)}" title="${esc(tt('Tu regardes un autre scénario : ouvre celui qui tourne'))}">${ic('eye')}<span>${esc(tt('Voir son scénario'))}</span></button>` : ''}
      ${j.status === 'running' ? `<button class="btn" data-ctl="pause">${ic('pause')}<span>${esc(tt('Pause'))}</span></button>` : ''}
      ${j.status === 'paused' && !asking ? `<button class="btn" data-ctl="resume">${ic('play')}<span>${esc(tt('Reprendre'))}</span></button>` : ''}
      ${j.status === 'running' || j.status === 'paused' ? `<button class="btn danger" data-ctl="stop">${ic('x')}<span>${esc(tt('Arrêter'))}</span></button>`
        : `<button class="btn ghost" data-ctl="clear">${esc(tt('Effacer'))}</button>`}
    </div>
    ${j.cfg?.pace?.endless ? '' : `<div class="run-bar"><i style="width:${Math.min(100, (j.stats.sent / max) * 100)}%"></i></div>`}
    ${j.status === 'paused' && j.reason === '2sv' && j.cfg?.auth ? `<div class="run-why run-auth">${esc(tt(S.auth.held
      ? 'Roblox a refusé le code automatique, ou demande un code par e-mail ou SMS : vérifie que l’heure de ton PC est réglée sur automatique et que ta 2FA Roblox passe par l’application d’authentification, puis reprends.'
      : 'Roblox demande le code 2FA, et la clé n’est plus liée (navigateur relancé, ou verrouillée) : lie-la pour reprendre.'))}
      ${!S.auth.held && S.auth.vault ? authLink('resume') : ''}</div>`
    : j.status === 'paused' && j.reason === '2sv' && j.tsv ? `<div class="run-why">${esc(tt('Roblox demande le code 2FA : tape-le dans la fenêtre RoNote qui vient de s’ouvrir. Le trade part et l’envoi reprend tout seul.'))}
      <button class="btn" data-ctl="code">${ic('lock')}<span>${esc(tt('Taper le code'))}</span></button></div>`
    : WHY[j.reason] ? `<div class="run-why">${esc(tt(WHY[j.reason]))}</div>` : ''}
    ${asking ? `<div class="run-ask"><div class="run-ask-h">${ic('check')}<b>${esc(tt('Ce trade attend ton accord'))}</b>
      <span class="muted">${esc(tt('Rien n’est parti. « Envoyer » le fait partir tel quel, après un dernier contrôle ; s’il a changé entre-temps, le nouveau t’est montré.'))}</span></div>
      ${simCard(j.ask)}
      <div class="run-ask-f"><button class="btn" data-ctl="reject">${ic('x')}<span>${esc(tt('Passer ce joueur'))}</span></button>
        <button class="btn primary" data-ctl="approve">${ic('send')}<span>${esc(tt('Envoyer ce trade'))}</span></button></div></div>` : ''}
    <div class="run-cols"><div class="log feed">${shown.length ? `<div class="feed-in">${shown.map(feedRow).join('')}</div>` : `<p class="muted" style="padding:8px 10px">${esc(tt('Premier tour en cours…'))}</p>`}</div>
      ${whyBars(j)}</div>`;
  loadPics(shown);
}

/* La carte d'un trade (mode confirmation) : chaque item avec sa value et son RAP, et le bilan des deux côtés. */
const simSide = (list, tag) => `<div class="sim-s"><small>${esc(tt(tag))}</small>${list.map(i =>
  `<div class="sim-i"><b>${esc(i.n)}</b>${i.p ? `<em class="pj-tag">${esc(tt('projected'))}</em>` : ''}<span class="num">${esc(tt('Value {v} · RAP {r}', { v: fmtFull(i.v), r: fmtFull(i.r) }))}</span></div>`).join('')}</div>`;
function simCard(e) {
  const n = simNums(e);
  const when = new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `<article class="sim">
    <header><a href="https://www.roblox.com/users/${Number(e.uid)}/profile" target="_blank" rel="noopener">${esc(e.name || String(e.uid))}</a>
      <span class="muted">${esc(when)}</span><span class="grow"></span>
      <span class="sim-b ${n.dv >= 0 ? 'up' : 'down'} num">${esc(tt('Toi : {d} value ({p})', { d: sgn(n.dv), p: sgnPct(n.pv) }))}</span></header>
    <div class="sim-sides">${simSide(e.items.give, 'Tu donnes')}<span class="sim-arrow">${ic('swap')}</span>${simSide(e.items.get, 'Tu reçois')}</div>
    <footer class="num"><span>${esc(tt('Total donné : value {v} · RAP {r}', { v: fmtFull(n.gv), r: fmtFull(n.gr) }))}</span>
      <span>${esc(tt('Total reçu : value {v} · RAP {r}', { v: fmtFull(n.tv), r: fmtFull(n.tr) }))}</span>
      <span class="${n.theirRap >= 0 ? 'up' : 'down'}">${esc(tt('Lui, au RAP : {p}', { p: sgnPct(n.theirRap) }))}</span></footer></article>`;
}
// Les modèles Elite (projecteds à leur prix, Free upgrade) se montent et se règlent librement ; ils ne partent qu'avec Elite.
const eliteTag = () => `<em class="elite-t">${esc(tt('Elite'))}</em>`;
const eliteLocked = () => !S.elite && eliteUses(S.flow);
const ELITE_MSG = 'Réservé à RoNote Elite : les sources Neuronal (Profile discovery, Trade ads), les stratégies Projected mass, Flip, Downgrade et Free upgrade, les plans B et Projected flip. Tu peux monter et régler le scénario, mais pas le tester ni le lancer.';

/**
 * La fenêtre de la page, à la place de alert/confirm/prompt du navigateur. Résout true/false, ou le texte saisi
 * (null si annulé) quand `input` est donné. Sans `cancel`, c'est un simple message.
 */
function dialog({ title, text = '', ok = tt('OK'), cancel = '', danger = false, input = null, details = '' }) {
  return new Promise((done) => {
    const sheet = document.createElement('div');
    sheet.className = 'sheet dlg';
    sheet.innerHTML = `<div class="sheet-card dlg-card" role="${cancel ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-labelledby="dlg-t" aria-describedby="dlg-x">
      <b id="dlg-t" class="dlg-t">${esc(title)}</b>
      ${text ? `<p id="dlg-x" class="dlg-x">${esc(text)}</p>` : ''}
      ${input !== null ? `<input class="dlg-in" maxlength="60" value="${esc(input)}" aria-labelledby="dlg-t">` : ''}
      ${details ? `<details class="dlg-det"><summary>${esc(tt('Détails techniques'))}</summary><code>${esc(details)}</code></details>` : ''}
      <div class="dlg-foot">${cancel ? `<button class="btn ghost" data-v="0">${esc(cancel)}</button>` : ''}
        <button class="btn ${danger ? 'danger-fill' : 'primary'}" data-v="1">${esc(ok)}</button></div></div>`;
    const back = document.activeElement;
    const field = sheet.querySelector('.dlg-in');
    const close = (yes) => {
      sheet.remove(); back?.focus?.();
      done(input !== null ? (yes ? field.value.trim() || null : null) : yes);
    };
    sheet.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-v]');
      if (b) close(b.dataset.v === '1'); else if (ev.target === sheet) close(false);
    });
    // Les touches restent dans la fenêtre : Échap ne ferme pas aussi l'inspecteur derrière elle.
    sheet.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape') close(false);
      else if (ev.key === 'Enter' && field && ev.target === field) close(true);
    });
    document.body.append(sheet);
    (field || sheet.querySelector('[data-v="1"]')).focus();
    field?.select();
  });
}

const RELOAD_FIX = 'Recharge RoNote : ouvre la page des extensions du navigateur, clique sur ↻ sous RoNote, puis rafraîchis cette page (F5) et réessaie.';
/**
 * Une réponse refusée du service worker, dite pour l'utilisateur : ce qui se passe et quoi faire. Une erreur
 * technique (souvent une page plus récente que le service worker, juste après une mise à jour) garde son texte brut
 * dans « Détails techniques ».
 */
function explain(r) {
  const err = r?.error;
  if (!r) return { title: tt('RoNote ne répond pas'), text: tt(RELOAD_FIX) };
  if (err === 'busy') return { title: tt('Un envoi tourne déjà'), text: tt('Tous tes emplacements d’envoi sont pris. Arrête ou termine l’envoi en cours (panneau à droite), puis relance. RoNote Elite en fait tourner deux à la fois.') };
  if (err === 'same') return { title: tt('Ce scénario tourne déjà'), text: tt('Il est déjà en cours ou en pause : reprends-le dans le panneau de l’envoi, ou duplique-le pour en lancer une copie.') };
  if (err === 'elite') return { title: tt('RoNote Elite'), text: tt(ELITE_MSG) };
  if (err === 'not-logged') return { title: tt('Pas connecté à Roblox.'), text: tt('Connecte-toi sur roblox.com dans ce navigateur, puis réessaie.') };
  if (err === 'values') return { title: tt("Values Rolimon's indisponibles"), text: tt(WHY.values) };
  if (err === 'unavailable') return { title: tt('Mass send indisponible'), text: tt('Cette version de RoNote n’a pas le Mass send.') };
  if (err === 'invalid') {
    const list = (r.problems || []).filter(p => p.level === 'error').map(p => `• ${tt(p.msg, translateVars(p.vars))}`);
    const stale = (r.problems || []).some(p => p.msg === 'Bloc inconnu');
    return { title: tt('Le scénario n’est pas prêt'), text: [...list, ...(stale ? ['', tt(RELOAD_FIX)] : [])].join('\n') || tt('Règle d’abord ce qui est signalé') };
  }
  return { title: tt('RoNote a rencontré un problème'), text: tt('Souvent juste après une mise à jour de RoNote, quand le navigateur garde l’ancienne version en mémoire.') + '\n\n' + tt(RELOAD_FIX), details: String(err) };
}
const isLive = (j) => j?.status === 'running' || j?.status === 'paused';
function renderButtons() {
  // Plus de place : un envoi en cours, ou deux avec RoNote Elite.
  const running = isLive(S.jobs[0]) && (!S.elite || isLive(S.jobs[1]));
  const locked = eliteLocked();
  $('#dev').disabled = !isRunnable(S.flow) || running || !S.me || locked;
  $('#start').disabled = !isRunnable(S.flow) || running || !S.me || locked;
  $('#preview').disabled = !isRunnable(S.flow) || !S.me || locked;
  $('#start').title = running ? tt(S.elite ? 'Deux envois tournent déjà' : 'Un envoi tourne déjà (deux en parallèle avec RoNote Elite)') : !S.me ? tt('Pas connecté à Roblox') : locked ? tt(ELITE_MSG) : isRunnable(S.flow) ? '' : tt('Règle d’abord ce qui est signalé');
  $('#dev').title = locked ? tt(ELITE_MSG) : tt('Un vrai envoi, mais chaque trade attend ton clic sur « Envoyer » avant de partir');
  $('#preview').title = locked ? tt(ELITE_MSG) : '';
  // Le scénario ouvert tourne-t-il ? Dit à côté de son nom, pour ne plus confondre ce qu'on règle avec ce qui part.
  renderApply();
  $('#flow-mark').innerHTML = markHtml(S.flow);
  const say = $('#flow-say'); if (say) say.innerHTML = S.flow ? sentence() : '';
}
/* Modifier un scénario pendant son envoi (refait le 19 déc., MYd : l'ancienne ligne orange du panneau poussait la toile,
   son bouton devenait gris sans dire pourquoi et, avec deux envois, elle s'affichait sous le mauvais onglet).
   L'en-tête dit l'état (à jour, à appliquer, à corriger) à la place des lancements, qu'un scénario déjà parti refuse ;
   une barre se pose sur la toile tant que des modifications attendent. Rien ne bouge dans la page. */
let appliedAt = 0;
function renderApply() {
  const job = jobOf(S.flow?.id), ej = job && editedJob();
  const errs = ej ? validateFlow(S.flow).filter(p => p.level === 'error').length : 0;
  const done = !!job && !ej && Date.now() - appliedAt < 3000;
  const undo = ej?.flow ? `<button class="btn ghost" data-live="undo" aria-label="${esc(tt('Annuler'))}" title="${esc(tt('Remet le scénario comme l’envoi le connaît'))}">${ic('undo')}<span class="lg">${esc(tt('Annuler'))}</span></button>` : '';
  // `short` : le texte de l'en-tête quand la fenêtre est étroite (le long reste lu par les lecteurs d'écran).
  const apply = (text, short = '') => `<button class="btn primary" data-live="apply"${short ? ` aria-label="${esc(tt(text))}"` : ''}>${ic('check')}<span class="lg">${esc(tt(text))}</span>${short ? `<span class="sm">${esc(tt(short))}</span>` : ''}</button>`;
  const fixSay = tt(errs > 1 ? '{n} réglages à corriger' : '1 réglage à corriger', { n: errs });
  $('#flow-live').innerHTML = liveTag(job, !!ej);
  $('#dev').hidden = $('#start').hidden = !!job;
  const ctl = $('#live-ctl');
  ctl.hidden = !job;
  ctl.innerHTML = !job ? '' : !ej ? `<span class="live-ok">${ic('check')}<span>${esc(tt('Envoi à jour'))}</span></span>`
    : undo + (errs ? `<button class="btn live-fix" data-live="fix" aria-label="${esc(fixSay)}" title="${esc(fixSay)}">${ic('alert')}<span class="lg">${esc(fixSay)}</span><span class="sm">${errs}</span></button>`
      : apply('Appliquer les modifications', 'Appliquer'));
  const bar = $('#apply');
  bar.hidden = !done && !(ej && !errs);
  bar.className = `apply-bar${done ? ' ok' : ''}`;
  bar.innerHTML = done ? `<i></i><b>${esc(tt('Appliqué : l’envoi suit ces réglages'))}</b>`
    : bar.hidden ? '' : `<i></i><b>${esc(tt('Modifications pas encore appliquées'))}</b><span>${esc(tt('l’envoi tourne sur les réglages d’avant'))}</span>${undo}${apply('Appliquer à l’envoi')}`;
  // « Fais un aperçu, puis lance » n'a plus de sens une fois le scénario parti (et la barre se pose au même endroit).
  $('#probs').classList.toggle('mute', !!job);
}
async function liveAction(kind) {
  const ej = editedJob();
  if (!ej) return;
  if (kind === 'fix') {
    // Le bloc en cause, ouvert ; un problème sans bloc (il en manque un) : l'encart de la toile, qui a le bouton pour l'ajouter.
    const p = validateFlow(S.flow).find(x => x.level === 'error'), el = $('#probs');
    if (p?.block) focusBlock(p.part || p.block);
    else { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); }
    return;
  }
  if (kind === 'undo') {
    if (!ej.flow) return;
    S.flow = ensureGraph(structuredClone(ej.flow));
    if (!blockById(S.sel)) S.sel = null;
    S.selLink = null; $('#flow-name').value = S.flow.name; closeQuick();
    touch(); renderInspector();
    toast(tt('Modifications annulées (Ctrl+Z pour revenir)'), 'ok');
    return;
  }
  const r = await send('update', { flow: S.flow, slot: ej.slot || 0 });
  if (r?.job) { S.jobs[ej.slot || 0] = r.job; appliedAt = Date.now(); setTimeout(renderApply, 3100); }
  else if (r) toast(tt(r.error === 'elite' ? ELITE_MSG : 'Pas appliqué : l’envoi est fini ou le scénario n’est pas prêt'));
  renderRun(); renderButtons();
}

/**
 * Le scénario en une phrase, sous son nom : à qui, sauf qui, depuis quel compte, quelle offre, à quel rythme.
 * Chaque mot réglable est souligné à la couleur de son étape ; un clic ouvre son bloc.
 */
function sentence() {
  const bs = activeBlocks(S.flow);
  const w = (b, text) => b ? `<button class="sw ${tone(BLOCKS[b.type])}${b.id === S.sel ? ' on' : ''}" data-step="${esc(b.id)}">${esc(text)}</button>` : '';
  const srcs = bs.filter(x => isSource(x) && !BLOCKS[x.type].deny);
  const deny = bs.find(x => x.type === 'deny'), acc = bs.find(x => x.type === 'account'), offer = bs.find(x => x.type === 'give' || x.type === 'compose'), pace = bs.find(x => x.type === 'pace');
  if (!srcs.length && !offer) return esc(tt('Pose une source et tes Items donnés : le scénario se lit ici.'));
  const alts = altsOf(S.flow);
  const who = srcs.length ? srcs.map(x => w(x, tt(PAL_NAME[x.type] || BLOCKS[x.type].title).toLowerCase())).join(` ${esc(tt('et'))} `) : esc(tt('personne'));
  const n = (deny?.users || []).length + (deny?.bots ? 1 : 0);
  return [
    `${esc(tt('Envoyer à'))} ${who}`,
    deny ? `${esc(tt('sauf'))} ${w(deny, deny.bots ? tt('les bots') + ((deny.users || []).length ? ` + ${deny.users.length}` : '') : tt('{n} joueurs', { n }))}` : '',
    acc ? `${esc(tt('depuis'))} ${w(acc, S.meName || tt('ton compte'))}` : '',
    offer ? `: ${w(offer, tt(offer.type === 'compose' ? 'Trade fixe' : offer.mode === 'proj' ? 'Flip de projecteds' : 'Calculée').toLowerCase())}`
      + (alts.length ? `, ${esc(tt('sinon'))} ${alts.map(a => w(a.block, a.block.type === 'fallback' ? tt(BLOCKS.fallback.title) : tt(BLOCKS[a.block.type].title).toLowerCase())).join(', ')}` : '') : '',
    pace ? `· ${w(pace, tt('{n} s au moins entre deux trades', { n: pace.delay }))}` : ''
  ].filter(Boolean).join(' ');
}

function renderAll() { renderSide(); renderCanvas(); renderInspector(); renderRun(); renderButtons(); }

/* --------------------------------- aperçu --------------------------------- */
async function preview() {
  const box = $('#pv-body');
  $('#pv-title').textContent = tt('Aperçu : ce qui partirait');
  box.innerHTML = `<p class="muted">${esc(tt('RoNote lit les premières cibles et monte les offres, sans rien envoyer…'))}</p>`;
  $('#preview-sheet').hidden = false;
  const r = await send('preview', { flow: S.flow });
  if (!r || r.error) {
    const x = explain(r);
    box.innerHTML = `<p class="err-t"><b>${esc(x.title)}</b></p><p class="dlg-x">${esc(x.text)}</p>${x.details ? `<details class="dlg-det"><summary>${esc(tt('Détails techniques'))}</summary><code>${esc(x.details)}</code></details>` : ''}`;
    return;
  }
  const offers = r.log.filter(e => e.kind === 'offer').length;
  box.innerHTML = `<p class="pv-sum">${esc(tt('{o} offres sur {n} joueurs regardés.', { o: offers, n: r.log.filter(e => e.uid).length }))}
      ${r.more || r.queued ? esc(tt('Il reste d’autres cibles.')) : ''}</p>
    <div class="log" style="max-height:60vh"><table><tr><th>${esc(tt('Heure'))}</th><th>${esc(tt('Joueur'))}</th><th>${esc(tt('Tu donnes → tu reçois'))}</th><th>${esc(tt('Marge'))}</th><th>${esc(tt('Résultat'))}</th></tr>
    ${r.log.map(logRow).join('')}</table></div>`;
}

/**
 * Lancer. `confirmEach` (mode développeur) : le même envoi, mais chaque trade s'arrête avant de partir et attend
 * « Envoyer » ou « Passer » dans le panneau de l'envoi (background/mass.js, job.confirm).
 */
async function launch(confirmEach) {
  const n = activeBlocks(S.flow).find(b => b.type === 'pace')?.maxTrades ?? 25;
  if (!(await authReady(S.flow))) return;
  const go = await dialog({
    title: tt('Lancer « {name} » ?', { name: S.flow.name || tt('Mon mass send') }),
    text: endlessFlow() ? tt(confirmEach ? 'Lancer en continu, en confirmant chaque trade ? Rien ne part sans ton clic sur « Envoyer » ; l’envoi attend les nouveaux profils jusqu’à ce que tu l’arrêtes.'
    : 'Lancer en continu ? Les trades partiront de ton compte un par un, à chaque nouveau profil, jusqu’à ce que tu arrêtes l’envoi.') : tt(confirmEach ? 'Lancer en confirmant chaque trade ? Rien ne part sans ton clic sur « Envoyer », jusqu’à {n} trades.'
    : 'Lancer l’envoi ? Jusqu’à {n} trades partiront de ton compte, un par un.', { n }),
    ok: tt('Lancer'), cancel: tt('Annuler')
  });
  if (!go) return;
  clearTimeout(saveTimer); await send('save', { flow: S.flow });
  const r = await send('start', { flow: S.flow, confirm: confirmEach });
  if (r?.error === 'elite') { S.elite = false; renderButtons(); }
  if (!r?.job) { const x = explain(r); await dialog(x); return; }
  S.jobs[r.job.slot || 0] = r.job; S.view = r.job.slot || 0; renderRun(); renderButtons();
}

/* -------------------------------- événements -------------------------------- */
function bind() {
  bindPicker();
  $('#pal-help').addEventListener('click', (ev) => {
    const open = ev.currentTarget.getAttribute('aria-expanded') !== 'true';
    ev.currentTarget.setAttribute('aria-expanded', String(open)); $('#side-tip').hidden = !open;
  });
  $('#side-tabs').addEventListener('click', (ev) => { const b = ev.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
  $('#new-flow').addEventListener('click', () => { openFlow(starterFlow(uniqName(tt('Mon mass send')))); touch(); });
  $('#my-tpls').addEventListener('click', async (ev) => {
    if (ev.target.closest('#save-preset')) {
      const name = await dialog({ title: tt('Nom du modèle'), input: S.flow.name || '', ok: tt('Enregistrer'), cancel: tt('Annuler') });
      if (!name) return;
      const flow = structuredClone(S.flow); delete flow.id;
      S.presets = [{ id: freshId(), name: name.slice(0, 60), flow, at: Date.now() }, ...(S.presets || []).filter(p => p.name !== name)].slice(0, PRESET_MAX);
      await storePresets(); toast(tt('Modèle enregistré')); return;
    }
    const del = ev.target.closest('[data-pdel]');
    if (del) {
      ev.stopPropagation();
      if (!(await dialog({ title: tt('Supprimer ce modèle ?'), ok: tt('Supprimer'), cancel: tt('Annuler'), danger: true }))) return;
      S.presets = S.presets.filter(p => p.id !== del.dataset.pdel); await storePresets(); return;
    }
    const p = ev.target.closest('[data-preset]');
    const pre = p && S.presets.find(x => x.id === p.dataset.preset);
    if (pre) { openFlow({ ...structuredClone(pre.flow), id: freshId(), name: uniqName(pre.name) }); touch(); showTab('flows'); }
  });
  $('#flows').addEventListener('click', async (ev) => {
    const dup = ev.target.closest('[data-dup]');
    if (dup) {
      ev.stopPropagation();
      const src = dup.dataset.dup === S.flow?.id ? S.flow : S.flows.find(f => f.id === dup.dataset.dup);
      if (src) { openFlow({ ...structuredClone(src), id: freshId(), name: uniqName(src.name) }); touch(); }
      return;
    }
    const del = ev.target.closest('[data-del]');
    if (del) {
      ev.stopPropagation();
      if (jobOf(del.dataset.del)) { await dialog({ title: tt('Ce scénario tourne'), text: tt('Ce scénario tourne : arrête l’envoi avant de le supprimer.') }); return; }
      if (!(await dialog({ title: tt('Supprimer ce scénario ?'), ok: tt('Supprimer'), cancel: tt('Annuler'), danger: true }))) return;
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
    f.name = uniqName(tt(f.name));
    openFlow(f); touch(); showTab('flows');
  });
  $('#flow-name').addEventListener('input', (ev) => { S.flow.name = ev.target.value.trim() || tt('Mon mass send'); touch({ canvas: false, merge: true }); });
  $('#preview').addEventListener('click', preview);
  $('#dev').addEventListener('click', () => launch(true));
  $('#start').addEventListener('click', () => launch(false));
  // Le bloc Authentificateur : dans l'inspecteur, ou sous un envoi en pause (« Lier et reprendre »).
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-auth-link], [data-auth-unlink], [data-auth-setup]');
    if (!b) return;
    if (b.matches('[data-auth-setup]')) { openSetupBeside(windowId); return; }
    if (b.matches('[data-auth-unlink]')) { await releaseMass(); await refreshAuth(); return; }
    if (await linkAuth(b) && b.dataset.authLink === 'resume') {
      const slot = S.job?.slot || 0;
      const r = await send('control', { action: 'resume', slot });
      S.jobs[slot] = r?.job ?? null; renderRun(); renderButtons();
    }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || !ev.target.matches?.('.auth-pw')) return;
    ev.preventDefault();
    ev.target.closest('.gp, .run-auth')?.querySelector('[data-auth-link]')?.click();
  });
  $('#run').addEventListener('click', async (ev) => {
    const tab = ev.target.closest('[data-slot]');
    if (tab) { S.view = Number(tab.dataset.slot); renderRun(); return; }
    const go = ev.target.closest('[data-open-flow]');
    if (go) { const f = S.flows.find(x => x.id === go.dataset.openFlow); if (f) openFlow(f); return; }
    const b = ev.target.closest('[data-ctl]');
    if (!b) return;
    if (b.dataset.ctl === 'stop' && !(await dialog({ title: tt('Arrêter l’envoi ?'), text: tt('Les trades déjà envoyés restent envoyés ; plus rien ne part ensuite.'), ok: tt('Arrêter'), cancel: tt('Continuer'), danger: true }))) return;
    // Reprendre un envoi avec Authentificateur : la clé liée d'abord (le panneau montre le champ).
    if (b.dataset.ctl === 'resume' && S.job?.cfg?.auth && !S.auth.held) {
      if (S.auth.open) { const sec = await openSecret(S.me).catch(() => null); if (sec) await holdForMass(S.me, sec).catch(() => {}); await refreshAuth(); }
      if (!S.auth.held) { $('#run .auth-pw')?.focus(); toast(tt('Lie d’abord l’Authentificateur : ton mot de passe RoNote, une fois.')); return; }
    }
    const slot = S.job?.slot || 0;
    // La fenêtre du code 2FA, fermée trop tôt : rouverte (le défi attend encore, 5 min).
    if (b.dataset.ctl === 'code') { await send('code', { slot }); return; }
    const r = await send('control', { action: b.dataset.ctl, slot });
    S.jobs[slot] = r?.job ?? null; renderRun(); renderButtons();
  });

  $('#flow-mark').addEventListener('click', pickMark);
  for (const id of ['#live-ctl', '#apply']) $(id).addEventListener('click', (ev) => { const b = ev.target.closest('[data-live]'); if (b) liveAction(b.dataset.live); });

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

  // L'aide se ferme d'un clic ailleurs (la toile, elle, prévient par canvasHandlers.clear).
  cv.addEventListener('pointerdown', (ev) => {
    if (!ev.target.closest('.qadd')) closeQuick();
  }, true);
  cv.addEventListener('click', (ev) => {
    const prm = ev.target.closest('[data-prm]');
    if (prm) {
      const [id, i] = prm.dataset.prm.split(':');
      const b = blockById(id);
      paramsOf(b || {})[Number(i)]?.rm();
      if (b) { touch(); if (S.sel === id) renderInspector(); }
      return;
    }
    const fx = ev.target.closest('[data-fix]');
    if (fx) { const [k, ...a] = fx.dataset.fix.split(':'); applyFix(k, a.join(':')); return; }
    const go = ev.target.closest('[data-goto]');
    if (go) { focusBlock(go.dataset.goto); return; }
    const qa = ev.target.closest('[data-qa]');
    if (qa && S.quick) { const q = S.quick; closeQuick(); q.free ? dropBlock(qa.dataset.qa, q.at) : addAt(qa.dataset.qa, q.at, q.from, q.to, q.alt); }
  });
  $('#z-help').addEventListener('click', () => openGuide());
  $('#stats-btn').addEventListener('click', () => {
    S.statsOpen = !S.statsOpen;
    localStorage.setItem('ronote.mass.stats', S.statsOpen ? '1' : '');
    renderStats();
  });

  for (const id of ['#preview-sheet']) {
    $(id).addEventListener('click', (ev) => { if (ev.target === ev.currentTarget || ev.target.closest('[data-close]')) $(id).hidden = true; });
  }
  $('#canvas').addEventListener('pointermove', (ev) => { S.mouse = { clientX: ev.clientX, clientY: ev.clientY }; });
  // La recherche du menu d'ajout : filtre au fil de la frappe, Entrée prend le premier bloc.
  $('#qadd').addEventListener('input', (ev) => {
    const q = ev.target.value.trim().toLowerCase();
    for (const b of $('#qadd').querySelectorAll('[data-qa]')) b.hidden = !!q && !b.dataset.q.includes(q);
  });
  $('#qadd').addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); [...$('#qadd').querySelectorAll('[data-qa]')].find(b => !b.hidden)?.click(); }
  });
  $('#guide-sheet').addEventListener('click', (ev) => { if (ev.target === ev.currentTarget || ev.target.closest('[data-close]')) closeGuide(); });
  $('#guide-q').addEventListener('input', () => openGuide(S.guide));
  // Un lien vers le guide, d'où qu'il vienne (fiche d'un bloc, guide lui-même).
  document.addEventListener('click', (ev) => {
    const g = ev.target.closest('[data-guide]');
    if (g) { ev.preventDefault(); $('#guide-q').value = ''; openGuide(g.dataset.guide, g.dataset.guideAt || null); }
  });
  document.addEventListener('keydown', onKey);

  $('#flow-say').addEventListener('click', (ev) => { const w = ev.target.closest('[data-step]'); if (w) focusBlock(w.dataset.step); });
  const insp = $('#inspector');
  insp.addEventListener('input', (ev) => {
    const b = block();
    if (!b) return;
    const k = ev.target.dataset.k;
    if (k) { b[k] = ev.target.type === 'number' || ev.target.tagName === 'SELECT' ? Number(ev.target.value) : ev.target.value; touch({ merge: ev.target.tagName !== 'SELECT' }); }
    if (k && b.type === 'margin' && $('#m-ex')) $('#m-ex').innerHTML = marginExample(b);
    if (k && b.type === 'partners' && $('#pt-prev')) $('#pt-prev').innerHTML = partnersPreview(b);
    if (ev.target.dataset.catq) searchCatalog(ev.target.dataset.catq, ev.target.value);
    const amt = ev.target.dataset.pjamt;
    const hit = amt && (amt === '*' ? (b.items || []) : (b.items || []).filter(i => String(i.uaid) === amt));
    if (hit?.length) {
      for (const e of hit) {
        e.amt = Math.max(0, Number(ev.target.value) || 0);
        const say = insp.querySelector(`[data-pjsay="${CSS.escape(String(e.uaid))}"]`);
        if (say) say.innerHTML = priceSay(e, e);
      }
      touch({ merge: true });
    }
  });
  insp.addEventListener('change', async (ev) => {
    if (ev.target.id === 'user-file-in') {
      const f = ev.target.files?.[0]; ev.target.value = '';
      if (f && f.size > 2e6) toast(tt('Fichier trop lourd (2 Mo au plus)'));
      else if (f) addUsers(await f.text());
      return;
    }
    const b = block(); const k = ev.target.dataset.chk;
    const pick = ev.target.dataset.pjpick;
    if (b && pick) {
      const had = (b.items || []).some(i => String(i.uaid) === pick), it = (S.mine || []).find(i => String(i.uaid) === pick);
      const base = samePrice(b) && (b.items || [])[0];
      b.items = had ? b.items.filter(i => String(i.uaid) !== pick) : it ? [...(b.items || []), base ? copyPrice(base, projEntry(it)) : projEntry(it)] : b.items;
      touch(); renderInspector(); return;
    }
    if (b && ev.target.matches('[data-pjsame]')) {
      // Coché : le prix du premier projected devient celui de tous.
      b.same = ev.target.checked;
      if (b.same && b.items?.length) b.items.forEach(i => copyPrice(b.items[0], i));
      touch(); renderInspector(); return;
    }
    if (b && k) { b[k] = ev.target.checked; touch(); renderCanvas(); renderInspector(); renderButtons(); }
  });
  insp.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && ev.target.id === 'user-q') { ev.preventDefault(); addUsers(ev.target.value); }
  });
  insp.addEventListener('click', (ev) => {
    // Un clic sur le fond assombri ferme la fiche (le bloc reste choisi).
    if (ev.target === insp || ev.target.closest('[data-close-insp]')) { S.open = false; renderCanvas(); renderInspector(); return; }
    if (ev.target.closest('[data-dress-add]')) { insertSmart('dress'); return; }
    const st = ev.target.closest('[data-step]');
    if (st) { focusBlock(st.dataset.step); return; }
    const b = block();
    if (!b) return;
    if (ev.target.closest('[data-rm]')) { removeSelected(); return; }
    // Une explication dépliée au « i » ; une extension ajoutée (« + ») ou retirée (« × » : ses réglages reviennent à zéro).
    const hp = ev.target.closest('[data-hp]');
    if (hp) { S.help.has(hp.dataset.hp) ? S.help.delete(hp.dataset.hp) : S.help.add(hp.dataset.hp); renderInspector(); return; }
    const ex = ev.target.closest('[data-ext],[data-extrm]');
    const ext = ex && EXT.get(`${b.id}:${ex.dataset.ext || ex.dataset.extrm}`);
    if (ext) {
      const key = `${b.id}:${ext.id}`;
      if (ex.dataset.ext) { S.ext.add(key); ext.add?.(b); }
      else { S.ext.delete(key); for (const k of ext.keys) { const v = BLOCKS[b.type].defaults[k]; if (v === undefined) delete b[k]; else b[k] = structuredClone(v); } }
      touch(); renderCanvas(); renderInspector(); renderButtons(); return;
    }
    const tog = ev.target.closest('[data-tog]');
    if (tog) { b[tog.dataset.tog] = !b[tog.dataset.tog]; touch(); renderInspector(); return; }
    // Owners d'un item : actifs récemment (Rolimon's) ou tous (Roblox), le même bloc.
    const own = ev.target.closest('[data-ownk]');
    if (own && (b.type === 'rolimons' || b.type === 'owners') && b.type !== own.dataset.ownk) {
      Object.assign(b, { ...structuredClone(BLOCKS[own.dataset.ownk].defaults), items: b.items || [] }, { type: own.dataset.ownk });
      touch(); renderInspector(); return;
    }
    const stp = ev.target.closest('[data-stp]');
    if (stp) {
      const inp = $('#f-' + stp.dataset.stp);
      if (!inp) return;
      const lo = inp.min === '' ? -Infinity : Number(inp.min), hi = inp.max === '' ? Infinity : Number(inp.max);
      inp.value = Math.min(hi, Math.max(lo, (Number(inp.value) || 0) + Number(stp.dataset.d)));
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const pj = ev.target.closest('[data-pj]'), all = pj?.dataset.pj === '*';
    const entry = pj && (all ? (b.items || [])[0] : (b.items || []).find(i => String(i.uaid) === pj.dataset.pj));
    if (entry) {
      if (pj.dataset.pjaim) {
        entry.aim = pj.dataset.pjaim;
        // Une perte ou un overpay sans montant : 10 % de l'item, arrondi, pour partir de quelque chose.
        if ((entry.aim === 'loss' || entry.aim === 'gain') && !(Number(entry.amt) > 0)) entry.amt = Math.max(100, Math.round(worthIn(entry, entry.on) / 1000) * 100);
      } else if (pj.dataset.pjon) entry.on = pj.dataset.pjon;
      if (all) b.items.forEach(i => copyPrice(entry, i));
      touch(); renderInspector(); return;
    }
    const pall = ev.target.closest('[data-pjall]');
    if (pall) {
      const base = samePrice(b) && (b.items || [])[0];
      // « Tout prendre » garde les items ajoutés à la main.
      b.items = pall.dataset.pjall === '1' ? [...(b.items || []).filter(i => i.manual), ...(S.mine || []).filter(i => i.projected && !i.unknown).map(i => (base ? copyPrice(base, projEntry(i)) : projEntry(i)))] : [];
      touch(); renderInspector(); return;
    }
    const s = ev.target.closest('[data-seg]');
    if (s) {
      if (s.disabled) return;
      if (b.type === 'margin' && s.dataset.seg === 'unit' && (b.unit === 'abs') !== (s.dataset.v === 'abs')) {
        // Changer d'unité garde la même fourchette sur ton lot (ou sur un lot de 10 000).
        const base = lotWorth() || 10000;
        const conv = (v) => (s.dataset.v === 'abs' ? Math.round((base * Number(v || 0)) / 100 / 100) * 100 : Math.max(-89, Math.round((Number(v || 0) / base) * 100)));
        b.min = conv(b.min); b.max = conv(b.max);
      }
      b[s.dataset.seg] = s.dataset.v;
      if (b.type === 'discovery' && b.kind === 'classic') b.tiers = (b.tiers || []).filter(x => x !== 'ghost');
      touch(); renderInspector(); return;
    }
    const th = ev.target.closest('[data-then]');
    if (th) {
      const k = th.dataset.then, cur = b.kinds || [];
      b.kinds = cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k];
      touch(); renderInspector(); return;
    }
    if (ev.target.closest('[data-fbswap]')) { b.kinds = (b.kinds || []).slice().reverse(); touch(); renderInspector(); return; }
    const tier = ev.target.closest('[data-tier]');
    if (tier && !tier.disabled) {
      const k = tier.dataset.tier;
      b.tiers = !k ? [] : (b.tiers || []).includes(k) ? b.tiers.filter(x => x !== k) : [...(b.tiers || []), k];
      touch(); renderInspector(); return;
    }
    const mv = ev.target.closest('[data-minv]');
    if (mv) { b.min = Number(mv.dataset.minv); touch(); renderInspector(); return; }
    const op = ev.target.closest('[data-open-picker]');
    if (op) { if (S.pick?.key === op.dataset.openPicker) closePicker(); else openPicker(op.dataset.openPicker); renderInspector(); return; }
    const pk = ev.target.closest('[data-pkind]');
    if (pk) {
      const cur = Array.isArray(b.kinds) ? b.kinds : Object.keys(PARTNER_KINDS);
      b.kinds = cur.includes(pk.dataset.pkind) ? cur.filter(k => k !== pk.dataset.pkind) : [...cur, pk.dataset.pkind];
      touch(); renderInspector(); return;
    }
    const pd = ev.target.closest('[data-pdays]');
    if (pd) { b.days = Number(pd.dataset.pdays); touch(); renderInspector(); return; }
    const grp = ev.target.closest('[data-grp]');
    if (grp) { b.group = grp.dataset.grp; touch(); renderInspector(); return; }
    const un = ev.target.closest('[data-unpick]'), key = ev.target.closest('[data-inv]')?.dataset.inv || INV_KEY();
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
      if (sideCapped(b, k) && (b[k] || []).length >= MAX_SIDE) { toast(tt('Roblox : {n} items au plus de chaque côté', { n: MAX_SIDE })); return; }
      if (!(b[k] || []).some(x => x.id === i.id)) b[k] = [...(b[k] || []), i];
      touch(); renderInspector(); $('#cat-q-' + k)?.focus(); return;
    }
    const rmi = ev.target.closest('[data-rmi]');
    if (rmi) { const [k, n] = rmi.dataset.rmi.split(':'); b[k].splice(Number(n), 1); touch(); renderInspector(); return; }
    const rmu = ev.target.closest('[data-rmu]');
    if (rmu) { b.users.splice(Number(rmu.dataset.rmu), 1); touch(); renderInspector(); return; }
    if (ev.target.closest('#user-add')) addUsers($('#user-q').value);
    if (ev.target.closest('#user-file')) $('#user-file-in').click();
    if (ev.target.closest('#user-export')) exportUsers();
    if (ev.target.closest('#user-clean')) cleanUsers();
    if (ev.target.closest('#user-copy')) navigator.clipboard.writeText(formatUserList(b.users)).then(() => toast(tt('Liste copiée')), () => toast(tt('Copie refusée par le navigateur')));
    if (ev.target.closest('#user-clear')) { b.users = []; touch(); renderInspector(); toast(tt('Liste vidée (Ctrl+Z pour revenir)')); }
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

/** Ajoute une liste collée ou importée : un appel par lot de 100, rien pour les joueurs déjà là. */
async function addUsers(text) {
  const b = block();
  if (!b || !String(text || '').trim()) return;
  const say = (m) => { if ($('#user-err')) $('#user-err').textContent = m; };
  const p = parseUserList(text);
  const me = Number(S.me), meName = String(S.meName || '').toLowerCase();
  const have = new Set((b.users || []).map(u => u.id));
  const haveName = new Set((b.users || []).map(u => String(u.name).toLowerCase()));
  let self = p.ids.some(u => u.id === me) || p.names.some(n => n.toLowerCase() === meName);
  const ids = p.ids.filter(u => !have.has(u.id) && u.id !== me);
  const names = p.names.filter(n => !haveName.has(n.toLowerCase()) && n.toLowerCase() !== meName);
  const dup = p.ids.length + p.names.length - ids.length - names.length - (self ? 1 : 0);
  if (!ids.length && !names.length) {
    say(p.bad.length ? tt('Rien de lisible : {l}', { l: p.bad.slice(0, 8).join(', ') }) : self && !dup ? tt('ton propre compte écarté') : tt('Tous ces joueurs sont déjà dans la liste'));
    return;
  }
  say(tt('Vérification de {n} joueurs…', { n: ids.length + names.length }));
  const r = await send('users', { ids: ids.map(u => u.id), names });
  if (!r || r.error) { say(r?.status === 429 ? tt('Roblox limite les requêtes : réessaie dans une minute') : tt('Roblox ne répond pas : réessaie')); return; }
  const list = (b.users || []).slice(), seen = new Set(have);
  let again = 0, over = 0;
  for (const u of r.users) {
    if (u.id === me) { self = true; continue; }
    if (seen.has(u.id)) { again++; continue; }
    if (list.length >= SOURCE_CAP) { over++; continue; }
    seen.add(u.id); list.push(u);
  }
  const added = list.length - (b.users || []).length;
  b.users = list;
  touch(); renderInspector();
  const msg = [tt('{n} ajoutés', { n: added })];
  if (dup + again) msg.push(tt('{n} déjà dans la liste', { n: dup + again }));
  if (self) msg.push(tt('ton propre compte écarté'));
  if (over) msg.push(tt('{n} en trop (liste pleine)', { n: over }));
  if (r.missing.length) msg.push(tt('introuvables ou bannis : {l}', { l: r.missing.slice(0, 8).join(', ') + (r.missing.length > 8 ? '…' : '') }));
  if (p.bad.length) msg.push(tt('illisibles : {l}', { l: p.bad.slice(0, 5).join(', ') }));
  say(msg.join(' · '));
}

/** Nettoyer : un appel par lot de 100 sur les IDs, pour retirer les comptes bannis ou supprimés et suivre les changements de pseudo. */
async function cleanUsers() {
  const b = block();
  if (!b?.users?.length) return;
  const say = (m) => { if ($('#user-err')) $('#user-err').textContent = m; };
  say(tt('Vérification de {n} joueurs…', { n: b.users.length }));
  const r = await send('users', { ids: b.users.map(u => u.id) });
  if (!r || r.error) { say(r?.status === 429 ? tt('Roblox limite les requêtes : réessaie dans une minute') : tt('Roblox ne répond pas : réessaie')); return; }
  const now = new Map(r.users.map(u => [u.id, u.name]));
  const keep = b.users.filter(u => now.has(u.id));
  const renamed = keep.filter(u => now.get(u.id) && now.get(u.id) !== u.name).length;
  const gone = b.users.length - keep.length;
  if (!gone && !renamed) { say(tt('Liste propre : rien à retirer')); return; }
  b.users = keep.map(u => ({ id: u.id, name: now.get(u.id) || u.name }));
  touch(); renderInspector();
  say(tt('{a} retirés (bannis ou supprimés) · {b} pseudos mis à jour', { a: gone, b: renamed }));
}

function exportUsers() {
  const b = block();
  const url = URL.createObjectURL(new Blob([formatUserList(b.users) + '\n'], { type: 'text/plain' }));
  const name = String(S.flow?.name || '').replace(/[^\w\- ]+/g, '').trim() || 'liste';
  Object.assign(document.createElement('a'), { href: url, download: `${name}.txt` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* --------------------------------- départ --------------------------------- */
async function boot() {
  const state = send('state');   // le réveil du service worker se fait pendant la lecture du stockage
  const { settings } = await B.storage.local.get('settings');
  applyLang(settings?.lang);
  // Première visite : le guide s'ouvre sur « c'est quoi ».
  if (!localStorage.getItem('ronote.mass.guideSeen')) setTimeout(() => openGuide('intro'), 400);
  S.neuronal = !!settings?.neuronalLookup;
  fillIcons();
  renderStatic();
  const r = await state;
  S.flows = r?.flows || [];
  S.jobs = [r?.jobs?.[0] || null, r?.jobs?.[1] || null];
  S.me = r?.me || null;
  S.meName = r?.meName || '';
  // Une demande par ouverture de la page ; sans réponse, le bloc garde son icône.
  if (S.me) ask({ type: 'ronote:headshot', userId: S.me }).then(h => { if (!h?.url) return; S.meHead = h.url; renderCanvas(); if (block()?.type === 'account') renderInspector(); }).catch(() => {});
  S.elite = !!r?.elite;
  const want = new URLSearchParams(location.search).get('tpl');
  mountFlow();
  // Un envoi tourne : la page s'ouvre sur SON scénario, et sur la liste des scénarios.
  const running = S.jobs.find(isLive), runFlow = running && S.flows.find(f => f.id === running.flowId);
  openFlow(want && TEMPLATES[want] ? Object.assign(fromTemplate(want), { name: uniqName(tt(TEMPLATES[want].name)) })
    : runFlow || S.flows[0] || starterFlow(tt('Mon mass send')));
  if (runFlow && !want) showTab('flows');
  loadPresets();
  bind();
  onStoredChange(['massJob', 'massJob2'], 250, (v) => {
    // Le journal est redessiné à chaque écriture : il garde sa position de lecture.
    if ('massJob' in v) S.jobs[0] = v.massJob ?? null;
    if ('massJob2' in v) S.jobs[1] = v.massJob2 ?? null;
    repaintRun(); renderButtons(); renderStats(); renderSide();
  });
  refreshAuth();
  S.statsOpen = !!localStorage.getItem('ronote.mass.stats');
  loadStats();
  // Un envoi qui part (state.sentAt, massDays) ou un envoi qui avance (massJob) : les chiffres suivent ; et chaque minute, l'heure tourne.
  onStoredChange(['state', 'massDays'], 1000, (v) => { if ('state' in v) S.sent24 = sentWindow(v.state); if ('massDays' in v) S.days = v.massDays || {}; renderStats(); });
  setInterval(renderStats, 60e3);
  B.storage?.onChanged?.addListener((c, area) => { if (Object.keys(c).some(k => k.startsWith('autoCode'))) refreshAuth(); });
  onStoredChange(['settings'], 250, (v) => { S.neuronal = !!v.settings?.neuronalLookup; if (block()?.type === 'discovery') renderInspector(); });
  // Le compte à rebours seul : redessiner tout le panneau chaque seconde ferait sauter le défilement du journal.
  setInterval(() => {
    const el = $('#run-wait'), j = S.job;
    if (!el || j?.status !== 'running') return;
    el.textContent = waitSay(j, Math.max(0, Math.round(((j.pauseUntil || j.nextAt || 0) - Date.now()) / 1000)));
  }, 1000);
  if (S.me) {
    const m = await send('my-items');
    if (m?.items) { S.mine = m.items.sort((a, b) => (b.value || 0) - (a.value || 0)); S.mineComplete = m.complete !== false; pruneUnprojected(); }
    else S.mineErr = tt("Ton inventaire n'a pas pu être lu : {e}", { e: m?.error || tt('pas de réponse') });
    renderCanvas();
    if (['give', 'account', 'compose', 'dress'].includes(block()?.type)) renderInspector();
  }
}

if (document.getElementById('canvas')) boot();   // importé ailleurs (selftest) : rien ne démarre
