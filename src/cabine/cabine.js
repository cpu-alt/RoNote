/**
 * ==========================================================================
 *  LA GARDE-ROBE (la cabine d'essayage)
 * --------------------------------------------------------------------------
 *  L'avatar du joueur, tout le catalogue et son inventaire. Un accessoire se
 *  pose ici, sans Roblox (worker.js) : les items à l'écran se chargent
 *  d'avance, le clic ne fait plus que les afficher. Vêtements et cheveux qui
 *  se déforment : Roblox dessine la tenue à l'essai, dès le survol, et elle
 *  devient le modèle de base. Rien n'est enregistré avant « Enregistrer ».
 * ==========================================================================
 */
import { B } from '../common/shim.js';
import { t, locale } from '../common/i18n.js';
import { $, send, applyLang } from '../common/ui.js';
import { ic, fillIcons } from '../common/icons.js';
import { getSettings } from '../common/state.js';
import { escapeHtml, clamp, sleep } from '../common/utils.js';
import { view } from '../flex/avatar3d.js';
import { checkout, inCart, cost } from './caisse.js';
import { roll, sample, tint, TOPS, BOTTOMS, FACE } from '../avatar/stylist.js';
import { ACC, ACC_MAX, wear, heavy, sameOutfit, bodyKey, forRoblox } from '../avatar/outfit.js';

const CATS = [   // nom, types d'item, adresse du catalogue
  ['Accessoires', [...ACC], 'Category=11'], ['Chapeaux', [8], 'Category=11&Subcategory=54'], ['Cheveux', [41], 'Category=1'], ['Visage', [42], 'Category=11&Subcategory=21'],
  ['Cou', [43], 'Category=11&Subcategory=22'], ['Épaules', [44], 'Category=11&Subcategory=23'], ['Devant', [45], 'Category=11&Subcategory=24'],
  ['Dos', [46], 'Category=11&Subcategory=25'], ['À la taille', [47], 'Category=11&Subcategory=26'],
  ['Hauts', [11, 64, 65, 67, 68], 'Category=3'], ['Bas', [12, 66, 69, 72], 'Category=3']
];
const WEARABLE = new Set([2, 11, 12, 41, 64, 65, 66, 67, 68, 69, 72, ...ACC]);
// Un item vérifié par emplacement, les plus portés d'abord : dessinés par Roblox sur ce corps, ils apprennent où tout se pose (24/12).
const CALIBRATE = Object.entries({ HatAttachment: 607702162, HairAttachment: 301819845, FaceFrontAttachment: 136457733167605, BodyBackAttachment: 87647534737736, NeckAttachment: 83104465831644,
  FaceCenterAttachment: 107639431021067, BodyFrontAttachment: 376527115, WaistCenterAttachment: 18154390923, LeftShoulderAttachment: 101899857632640, RightShoulderAttachment: 13386099479,
  WaistFrontAttachment: 127313094032747, WaistBackAttachment: 89049420839334, LeftCollarAttachment: 150381051, RightCollarAttachment: 4510712680 });
const LOTS = [[8], [41, 42, 43, 44, 45, 46, 47], [11, 12, 2], [64, 65, 66, 67, 68, 69, 72]];
const BODIES = [[27, 28, 29, 30, 31], [78, 79, 70, 71]];   // pour la surprise : lus à part, rien ne les attend

const api = (op, more) => send({ type: 'ronote:cabine', op, ...more }).catch(() => null);
let quiet = 0;   // Roblox demande une pause : les chargements d'avance attendent, pas les clics
async function get(url) {
  const r = await api('get', { url });
  if (r?.status === 429) quiet = Date.now() + 15e3;
  if (!r?.json) throw new Error(String(r?.status || 0));
  return r.json;
}
const worker = new Worker('worker.js', { type: 'module' }), asked = new Map();
let askN = 0;
const work = (op, more) => new Promise(r => { asked.set(++askN, r); worker.postMessage({ n: askN, op, key, ...more }); });
worker.onmessage = ({ data }) => {
  if (data.need) return void get(data.need).catch(() => null).then(json => worker.postMessage({ got: data.n, json }));
  asked.get(data.n)?.(data.out); asked.delete(data.n);
};

let me = null, model = null, first = [], worn = [], history = [];
let key = '', base = null, draw = null, cam = null, stuck = new Set(), inBase = stuck, shown = new Set(), step = 0, saving = false;
const owned = new Map(), info = new Map(), thumbs = new Map(), renders = new Map(), ready = new Map();

/* ------------------------------ l'avatar ------------------------------ */

/** L'accessoire prêt à afficher ; null : à Roblox de le dessiner. */
function prepare(id) {
  if (!ready.has(id)) {
    const p = work('prepare', { id });
    ready.set(id, p);
    p.then(x => { if (!x && ready.get(id) === p) ready.delete(id); });
    if (ready.size > 60) ready.delete([...ready.keys()].find(k => k !== id && !shown.has(k)));
  }
  return ready.get(id);
}

const seenFrom = ({ at, yaw, pitch, dist }) => ({ at, eye: [at[0] + dist * Math.cos(pitch) * Math.sin(yaw), at[1] + dist * Math.sin(pitch), at[2] + dist * Math.cos(pitch) * Math.cos(yaw)] });
/** Une photo de l'avatar tel qu'enregistré : la prochaine visite s'ouvre dessus, sans attendre. */
function snap() {
  if (!sameOutfit(worn, first)) return;
  const v = $('#view'), h = 640;
  draw(seenFrom(cam.home), 30, { w: Math.round(h * v.clientWidth / (v.clientHeight || 1)), h });
  B.storage.local.set({ cabineAvatar: { id: me, img: v.toDataURL('image/webp', 0.85), worn: first.map(a => ({ id: a.id, name: a.name, type: a.type, src: thumbs.get(a.id) })) } }).catch(() => {});
  draw(seenFrom(cam), 30);
}

/* Ce qui se charge se voit : sur la carte et la case de l'item, et dans la bulle sous l'avatar. */
let opening = true, drawing = false, measuring = false, drawn = new Set();
const loading = new Set();       // ids des items attendus
function busy() {
  const wait = [...loading].map(id => info.get(id)?.name).filter(Boolean);
  const text = opening ? t('Ton avatar arrive…') : drawing ? t('Roblox dessine ta tenue, environ 7 secondes…') : wait.length ? t('Chargement : {nom}', { nom: wait.at(-1) }) : measuring ? t('Prise de mesures sur ce corps, 7 secondes…') : '';
  const el = $('#draw'), timed = !opening && (drawing || (measuring && !wait.length));
  el.hidden = !text;
  if ($('#draw span').textContent !== text) { $('#draw span').textContent = text; el.classList.remove('timed'); void el.offsetWidth; }
  el.classList.toggle('timed', timed);   // une barre qui avance : la durée est connue
  $('#scene').classList.toggle('busy', drawing || wait.length > 0);
  for (const n of document.querySelectorAll('.card, [data-off]')) n.classList.toggle('wait', loading.has(Number(n.dataset.id || n.dataset.off)));
}

let dirty = false;
function paint() {
  if (dirty) return;
  dirty = true;
  requestAnimationFrame(() => {
    dirty = false;
    if (draw) draw(seenFrom(cam), 30);
  });
}

/** Affiche un modèle dessiné par Roblox ; la première fois, règle aussi la caméra. */
function stage(body) {
  if (opening) { opening = false; busy(); }
  if (draw) draw.put('', body); else draw = view($('#view'), body);
  if (!cam) {
    const { min, max } = body.aabb, mid = ['x', 'y', 'z'].map(k => (min[k] + max[k]) / 2), p = body.camera.position;
    mid[1] += 0.5;   // de la place pour les chapeaux
    cam = { at: mid, yaw: Math.atan2(p.x - mid[0], p.z - mid[2]), pitch: 0.08, dist: Math.max(max.y - min.y, 5.5) * 2.75 };
    cam.home = { ...cam };
    requestAnimationFrame(() => requestAnimationFrame(() => $('#scene').classList.add('on')));   // après la première image en 3D
  }
  paint();
}
/** Ce modèle devient la base : le corps et tout ce qu'on ne sait pas poser ; le reste passe en couches, dans la même image. */
async function adopt(url, list, live = () => true) {
  const k = bodyKey(list, model), other = k !== key;   // un autre corps : tout s'y pose autrement
  const ids = list.filter(a => ACC.has(a.type)).map(a => a.id), body = await work('adopt', { key: k, url, ids });
  if (!body) return false;
  const layers = await Promise.all(body.mine.map(async id => [id, await (other ? work('prepare', { key: k, id }) : prepare(id))]));
  if (!live()) return false;
  if (other) {
    key = k; ready.clear();
    for (const [id, layer] of layers) if (layer) ready.set(id, Promise.resolve(layer));
    for (const id of [...shown]) show(id);
  }
  stuck = inBase = new Set(ids.filter(id => !body.mine.includes(id)));
  base = heavy(list, stuck); drawn = new Set(list.map(a => a.id));
  stage(body);
  for (const [id, layer] of layers) if (layer) show(id, layer);
  return true;
}

/** Roblox dessine une tenue à l'essai (environ 7 s, une seule fois par tenue). Rend l'adresse du modèle, ou ''. */
function render(list) {
  const sig = JSON.stringify(forRoblox(list));
  if (!renders.has(sig)) {
    const p = (async () => {
      for (const pause of [0, 5200, 1300, 900, 900, 1200, 2000, 3000, 4000]) {
        await sleep(pause);
        const r = await api('render', { model, assets: forRoblox(list) });
        if (r?.json?.state === 'Completed' && r.json.imageUrl) return r.json.imageUrl;
        if (r?.status === 429) await sleep(4000);   // trop de demandes : on patiente, le dessin n'est pas perdu
        else if (r?.status !== 200) return '';
      }
      return '';
    })();
    renders.set(sig, p);
    p.then(url => { if (!url) renders.delete(sig); });
  }
  return renders.get(sig);
}
/** Un vêtement sous la souris : Roblox commence tout de suite. Quatre par minute au plus, il en refuse vers trente demandes. */
let guesses = [];
function guess(id) {
  const a = info.get(id), next = a && base !== null && !ACC.has(a.type) && !worn.some(x => x.id === id) && wear(worn, a);
  guesses = guesses.filter(at => Date.now() - at < 60e3);
  if (!next || guesses.length >= 4 || renders.has(JSON.stringify(forRoblox(next)))) return;
  guesses.push(Date.now());
  render(next);
}

function show(id, layer) {
  if (shown.has(id) === !!layer) return;
  draw.put(id, layer);
  if (layer) shown.add(id); else shown.delete(id);
  paint();
}
const pending = (id, on) => { if (on ? loading.has(id) : !loading.delete(id)) return; if (on) loading.add(id); busy(); };

let coming = null;               // le dessin commandé : { want, list, url }
/** Met l'écran d'accord avec la tenue : tout de suite pour les accessoires, par Roblox pour le reste. */
async function sync() {
  const mine = ++step, live = () => mine === step, list = worn;
  loading.clear();
  stuck = new Set(inBase);   // un emplacement appris depuis ne retient plus l'item
  const place = () => Promise.all(list.filter(a => ACC.has(a.type) && !stuck.has(a.id)).map(async a => {
    pending(a.id, !shown.has(a.id));
    const layer = await prepare(a.id);
    if (!live()) return;
    pending(a.id, false);
    if (layer) show(a.id, layer); else stuck.add(a.id);
  }));
  for (const id of shown) if (!list.some(a => a.id === id)) show(id);
  paint();
  await place();
  if (!live()) return;
  const wait = heavy(list, stuck) !== base;
  drawing = wait;
  if (wait) for (const a of list) if ((!ACC.has(a.type) || stuck.has(a.id)) && !drawn.has(a.id)) loading.add(a.id);
  busy();
  if (!wait) return;
  // Le même corps et les mêmes vêtements sont déjà commandés : on attend ce dessin-là, les accessoires s'y poseront.
  const want = heavy(list, stuck);
  if (coming?.want !== want) {
    if (!renders.has(JSON.stringify(forRoblox(list)))) await sleep(350);   // plusieurs clics de suite : un seul dessin demandé, le dernier
    if (!live()) return;
    // Un autre corps : ses mesures sont demandées avec lui, ses accessoires se posent dès qu'il arrive.
    coming = { want, list, url: render(list), sizes: bodyKey(list, model) !== key && measure(list, 10).catch(() => {}) };
  }
  const mark = coming, [url] = await Promise.all([mark.url, mark.sizes]);
  if (!live()) return;
  const ok = url && await adopt(url, mark.list, live);
  if (!live()) return;
  if (coming === mark) coming = null;
  if (ok && mark.list !== list) {
    for (const id of [...shown]) if (!list.some(a => a.id === id)) show(id);
    return sync();   // le corps est là ; reste à poser les accessoires d'après
  }
  drawing = false; loading.clear(); busy();
  if (!ok) return say(t('Roblox n\'a pas dessiné cet item. Réessaie dans une minute, ou retire-le.'));
  for (const id of shown) if (stuck.has(id)) show(id);
  paint();
  await place();
}

const sized = new Map();         // corps → toutes ses mesures sont faites
/** Les emplacements du corps enregistré, gardés pour la prochaine visite. */
async function keepPoints() {
  if (key !== bodyKey(first, model)) return;
  const points = await work('points');
  if (points?.length) B.storage.local.set({ cabinePoints: [key, points, !!sized.get(key)] }).catch(() => {});
}
/** Une fois par corps : apprend les emplacements encore inconnus, les `max` plus portés. */
async function measure(list, max = 99) {
  if (sized.has(bodyKey(list, model))) return;
  const k = bodyKey(list, model), bare = list.filter(a => !ACC.has(a.type));
  const known = new Set(((await work('points', { key: k })) || []).map(([name]) => name)), all = CALIBRATE.filter(([name]) => !known.has(name)).map(([, id]) => id), ids = all.slice(0, Math.max(0, max - known.size));
  // Dix accessoires au plus par tenue : deux dessins, demandés ensemble.
  const drawn = await Promise.all([ids.slice(0, 10), ids.slice(10)].filter(l => l.length).map(async l => {
    const url = await render([...bare, ...l.map(id => ({ id }))]);
    if (url) await work('learn', { key: k, url, ids: l });
    return !!url;
  }));
  sized.set(k, drawn.every(Boolean) && ids.length === all.length);
}
async function calibrate(done) {
  if (done) return void sized.set(key, true);
  measuring = true; busy();
  await measure(first);
  measuring = false; busy();
  keepPoints(); watchCards();
  if (drawing) sync();   // un item attendait Roblox : son emplacement est peut-être connu maintenant
}

/* ------------------------------ la tenue ------------------------------ */

const say = (text = '') => { $('#note').textContent = text; };
function change(list) {
  if (sameOutfit(list, worn)) return;
  history.push(worn); worn = list; auto = false;   // la tenue a changé : on n'enregistre plus sans qu'il le demande
  clearTimeout(shownOk); shownOk = 0; $('#look').hidden = true;
  say(); tenue(); sync();
}
function toggle(id) {
  const a = info.get(id);
  if (!a || base === null) return;
  if (worn.some(x => x.id === id)) return change(worn.filter(x => x.id !== id));
  const next = wear(worn, a);
  if (next) { change(next); fly(id); }
  else say(t('Dix accessoires au maximum : retires-en un d\'abord.'));
}
const missing = () => (inv.done ? worn.filter(a => !owned.has(a.id) && !first.some(x => x.id === a.id)) : []);
/** Une case par item porté, puis les places libres. Une case déjà là reste la même : seul un item nouveau entre en scène. */
function slots(box, items, buy, total) {
  const old = new Map([...box.querySelectorAll('button')].map(b => [Number(b.dataset.off), b]));
  const next = items.map(a => {
    let b = old.get(a.id);
    if (!b) {
      const label = t('Retirer {nom}', { nom: a.name || '#' + a.id });
      b = Object.assign(document.createElement('button'), { type: 'button', className: 'new', title: label, innerHTML: ic('x') });
      b.dataset.off = a.id; b.setAttribute('aria-label', label);
      b.onanimationend = () => b.classList.remove('new');
    }
    b.classList.toggle('buy', buy.includes(a));
    const src = thumbs.get(a.id) || a.src;   // `src` : l'image de la dernière visite
    if (src && !b.querySelector('img')) b.prepend(Object.assign(new Image(), { alt: '', src }));
    return b;
  });
  while (next.length < total) next.push(Object.assign(document.createElement('i'), { title: t('Place libre') }));
  box.replaceChildren(...next);
}
const robux = (n) => n.toLocaleString(locale()) + ' Robux';
/** Un nombre qui change y va en courant. */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function count(el, to) {
  const from = el.n ?? to, t0 = performance.now();
  el.n = to;
  const go = (now) => {
    if (el.n !== to) return;
    const k = calm.matches ? 1 : clamp((now - t0) / 320, 0, 1);
    el.textContent = robux(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(go);
  };
  go(from === to ? t0 + 320 : t0);
}
let till = null, calling = false, auto = false, robuxLeft = null;   // la fenêtre de Roblox ; `auto` : enregistrer dès que tout est acheté
/** Le panier : ce qui est porté à l'essai sans être possédé. Une ligne par item, gardée d'un affichage à l'autre. */
function cart(buy) {
  const n = $('#cartN'), box = $('#cartList'), can = buy.filter(a => inCart(a.shop)), sum = can.reduce((s, a) => s + a.price, 0);
  if (buy.length > Number(n.textContent)) { n.classList.remove('new'); void n.offsetWidth; n.classList.add('new'); }
  n.textContent = buy.length || ''; n.hidden = !buy.length;
  $('#why').textContent = buy.length ? t('Tu essaies ces items sans les avoir. Roblox n\'enregistre que ce qui est à toi.') : t('Ton panier est vide. Essaie un item que tu n\'as pas : il viendra se ranger ici.');
  const old = new Map([...box.children].filter(l => !l.classList.contains('out')).map(l => [Number(l.dataset.id), l]));
  for (const [id, l] of old) if (!buy.some(a => a.id === id)) {
    l.inert = true; l.classList.add('out'); l.classList.toggle('got', owned.has(id));   // acheté : une coche, puis la ligne se replie
    setTimeout(() => l.remove(), calm.matches ? 0 : owned.has(id) ? 1100 : 260);
  }
  for (const a of buy) {
    let l = old.get(a.id);
    if (!l) {
      const name = escapeHtml(a.name || '#' + a.id), off = escapeHtml(t('Retirer {nom}', { nom: a.name || '#' + a.id }));
      l = Object.assign(document.createElement('div'), { className: 'line', innerHTML: `<div><span class="pic">${ic('check')}</span><a href="https://www.roblox.com/catalog/${Number(a.id)}" target="_blank" rel="noopener" title="${escapeHtml(t('Voir sur Roblox'))}"><b>${name}</b><small></small></a><button type="button" class="icon" data-off="${Number(a.id)}" title="${off}" aria-label="${off}">${ic('x')}</button></div>` });
      l.dataset.id = a.id;
      box.append(l);
    }
    const s = l.querySelector('small'), src = thumbs.get(a.id);
    s.textContent = inCart(a.shop) || a.price == null ? price(a) : `${price(a)} · ${t('à prendre sur sa page')}`;
    s.classList.toggle('no', !inCart(a.shop));
    if (src && !l.querySelector('img')) l.querySelector('.pic').prepend(Object.assign(new Image(), { alt: '', src }));
  }
  const got = !buy.length && box.querySelector('.got');
  $('#cartH').textContent = buy.length ? t('À acheter') : got ? t('C\'est à toi !') : t('Panier');
  if (got) $('#why').textContent = '';
  $('#cartFoot').hidden = !buy.length;
  count($('#cartSum'), sum);
  const known = robuxLeft != null && can.length > 0, short = known && sum > robuxLeft;
  $('#hasRow').hidden = $('#leftRow').hidden = !known;
  if (known) { $('#has').textContent = robux(robuxLeft); $('#leftL').textContent = short ? t('Il te manque') : t('Après l\'achat'); $('#left').textContent = robux(Math.abs(robuxLeft - sum)); }
  $('#leftRow').classList.toggle('short', short);
  const b = $('#buy'), busyBuying = !!till && auto;
  b.hidden = !can.length; b.disabled = calling;
  b.classList.toggle('wip', calling || busyBuying);
  b.lastElementChild.textContent = busyBuying ? t('Revenir à la fenêtre Roblox') : calling ? t('Ouverture de Roblox…') : t('Acheter sur Roblox');
  $('#without').hidden = saving || sameOutfit(worn.filter(a => !buy.includes(a)), first);
  $('#hint').textContent = busyBuying ? t('Ta tenue s\'enregistre toute seule dès que tout est à toi.') : can.length ? t('Le panier de Roblox s\'ouvre déjà rempli. C\'est toi qui confirmes l\'achat là-bas.') : t('Ces items ne passent pas par le panier de Roblox. Ouvre leur page, ou retire-les.');
}
const wallet = () => get('https://economy.roblox.com/v1/user/currency').then(j => { robuxLeft = Number.isFinite(j.robux) ? j.robux : null; }, () => { robuxLeft = null; }).then(tenue);
/** Ouvre le panier de Roblox avec ce qui manque. Rien n'est acheté ici. */
async function buy() {
  if (till && auto) return till.focus();
  const list = missing().filter(a => inCart(a.shop));
  if (!list.length || calling) return;
  till?.close(); till = null;   // la tenue a changé depuis : un panier neuf
  calling = auto = true; tenue();
  let w = null, gone = false;
  w = await checkout(me, list.map(a => a.shop), () => { gone = true; if (till && till !== w) return; till = null; tenue(); bought(); }).catch(() => null);
  if (gone) w = null;
  calling = false; till = w; tenue();
  if (!w && !gone) { auto = false; $('#hint').textContent = t('Le panier de Roblox ne s\'est pas ouvert. Réessaie, ou passe par la page de chaque item.'); }
}
/** L'image de l'item va de sa carte à sa case. */
function fly(id) {
  const from = document.querySelector(`.card[data-id="${id}"] img`), to = document.querySelector(`#worn [data-off="${id}"]`);
  if (!from || !to || calm.matches) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), g = Object.assign(new Image(), { alt: '', src: from.src, className: 'fly' });
  Object.assign(g.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
  document.body.append(g);
  g.animate([{ transform: 'none', opacity: .9 }, { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})`, opacity: .35 }], { duration: 340, easing: 'cubic-bezier(.3, .7, .2, 1)' }).finished.finally(() => g.remove());
}
let shownOk = 0;
function saveBtn(buy) {
  const b = $('#save'), sure = inv.done || inv.partial || worn.every(a => owned.has(a.id) || first.some(x => x.id === a.id));
  b.disabled = saving || !sure || sameOutfit(worn, first);
  b.classList.toggle('wip', saving || !sure); b.classList.toggle('ok', !!shownOk);
  const icon = buy.length ? 'cart' : 'check';
  if (b.dataset.icon !== icon) { b.dataset.icon = icon; b.firstElementChild.innerHTML = ic(icon); }
  b.lastElementChild.textContent = saving ? t('Enregistrement…') : !sure ? t('Lecture de ton inventaire…') : shownOk ? t('Enregistré') : buy.length ? t('Acheter et enregistrer') : t('Enregistrer sur Roblox');
}
function tenue() {
  const buy = missing();
  const on = worn.filter(a => WEARABLE.has(a.type)), accs = on.filter(a => ACC.has(a.type)), clothes = on.filter(a => !ACC.has(a.type));
  slots($('#accs'), accs, buy, ACC_MAX); slots($('#clothes'), clothes, buy, 0);
  $('#count').textContent = `${accs.length} / ${ACC_MAX}`;
  $('#dressed').hidden = !clothes.length;
  $('#who').textContent = '';
  cart(buy); saveBtn(buy);
  $('#undo').disabled = !history.length;
  $('#reset').disabled = sameOutfit(worn, first);
  for (const b of $('#grid').querySelectorAll('.card > button')) b.setAttribute('aria-pressed', worn.some(a => a.id === Number(b.parentElement.dataset.id)));
}
/** `without` : laisse de côté ce qui n'est pas à toi. Sinon, on passe d'abord par le panier. */
async function save(without = false) {
  const buy = missing(), list = worn.filter(a => !buy.includes(a));
  if (saving) return;
  if (buy.length && !without) return $('#cart').showPopover();
  saving = true; say(); tenue();
  const r = await api('save', { assets: forRoblox(list) }), bad = r?.json?.invalidAssetIds || r?.json?.invalidAssets || [];
  saving = false;
  const ok = r?.status === 200 && r.json?.success !== false && !bad.length;
  if (ok) {
    first = list;
    clearTimeout(shownOk); shownOk = setTimeout(() => { shownOk = 0; saveBtn(missing()); }, 2200);
    if (without && $('#cart').matches(':popover-open')) $('#cart').hidePopover();
  }
  tenue();
  if (ok) { snap(); keepPoints(); }
  say(ok ? (missing().length ? t('Tenue enregistrée, sans les items à acheter.') : t('Tenue enregistrée sur ton avatar Roblox.')) : bad.length ? t('Roblox a refusé une partie de cette tenue.') : t('Roblox n\'a pas enregistré la tenue. Vérifie que tu es connecté, puis réessaie.'));
}

/* ------------------------------ la surprise ------------------------------ */

const tints = new Map();         // id → couleur dominante de la vignette
let recent = new Set(), nextLook = null, dressedAt = 0, turning = 0;
/** La couleur d'un item : la moyenne de sa vignette, ses pixels vifs comptent plus. */
async function dye(id) {
  const src = thumbs.get(id);
  if (!src || tints.has(id)) return;
  try {
    const b = await createImageBitmap(await (await fetch(src)).blob(), { resizeWidth: 16, resizeHeight: 16 });
    const c = new OffscreenCanvas(16, 16).getContext('2d'), sum = [0, 0, 0, 0];
    c.drawImage(b, 0, 0); b.close();
    const d = c.getImageData(0, 0, 16, 16).data;
    for (let i = 0; i < d.length; i += 4) { const w = d[i + 3] * (40 + Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])); for (let k = 0; k < 3; k++) sum[k] += d[i + k] * w; sum[3] += w; }
    if (sum[3]) tints.set(id, tint(sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]));
  } catch { /* sans couleur : le thème ou le hasard décident */ }
}
/** Une tenue d'avance, modèles 3D compris : le clic n'a plus rien à attendre. */
async function design() {
  const mine = [...owned.values()], some = sample(mine, tints.size ? 4 : 14).map(a => a.id);
  await images(some, 0); await Promise.all(some.map(dye));
  const look = roll(mine, tints, recent), layers = await Promise.all(look.accs.map(a => prepare(a.id)));
  if (!measuring) look.accs = look.accs.filter((a, i) => layers[i]);   // ce que Roblox devrait dessiner ferait attendre
  look.drawn = [...look.body, ...look.head, look.top, look.bottom, ...look.shoes].filter(Boolean);
  await images([...look.accs, ...look.drawn].map(a => a.id), 0);
  recent = new Set([...look.accs, ...look.drawn].map(a => a.id));
  return look;
}
const ahead = () => { nextLook ||= design().catch(() => null); return nextLook; };
/** Un tour sur soi-même pour montrer la tenue. */
function twirl() {
  if (!cam || calm.matches) return;
  const n = ++turning, from = cam.yaw, t0 = performance.now();
  const go = (now) => {
    if (n !== turning) return;
    const k = clamp((now - t0) / 1100, 0, 1);
    cam.yaw = k < 1 ? from + Math.PI * 2 * (1 - (1 - k) ** 3) : from;
    paint();
    if (k < 1) requestAnimationFrame(go);
  };
  go(t0);
}
let rolling = false;
async function surprise() {
  if (rolling || base === null || !(inv.done || inv.partial)) return;
  rolling = true; rollBtn();
  const look = await ahead();
  nextLook = null; rolling = false; rollBtn();
  if (!look?.accs.length) return say(t('Pas assez d\'accessoires dans ton inventaire pour une surprise.'));
  // Corps, visage et vêtements passent par Roblox (7 s) : pas plus d'un changement toutes les 15 s, même si on relance vite.
  const heavies = !drawing && Date.now() - dressedAt > 15e3 ? look.drawn : [], redo = heavies.length > 0;
  if (redo) dressedAt = Date.now();
  let next = worn.filter(a => !ACC.has(a.type) && !(redo && ((look.top && TOPS.has(a.type)) || (look.bottom && BOTTOMS.has(a.type)) || (look.head.length && FACE.has(a.type)))));
  for (const a of [...heavies, ...look.accs]) next = wear(next, a) || next;
  change(next); twirl();
  const el = $('#look');
  el.firstElementChild.textContent = look.title ? t(look.title) : t('Total look {couleur}', { couleur: t(look.color) });
  const who = redo ? [look.names.body && t('Corps : {nom}', { nom: look.names.body }), look.names.head && t('Visage : {nom}', { nom: look.names.head })].filter(Boolean) : [];
  el.lastElementChild.textContent = who.join('\n') || t('Tirée au sort parmi tes {n} items', { n: owned.size.toLocaleString(locale()) });
  el.hidden = false;
  ahead();
}
function rollBtn() {
  const b = $('#roll'), on = base !== null && (inv.done || inv.partial);
  b.disabled = !on; b.classList.toggle('wip', rolling);
}

/* ------------------------------ les items ------------------------------ */

let tab = 'shop', cat = 0, list = [], cursor = '', more = false, turn = 0, cap = 60;
const inv = { done: false, partial: false };
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const invPage = (types, next = '') => {
  const q = new URLSearchParams({ sortOption: 'recentAdded', pageLimit: '100' });
  types.forEach((x, i) => { q.set(`itemCategories[${i}].ItemSubType`, x); q.set(`itemCategories[${i}].ItemType`, 'Asset'); });
  if (next) q.set('pageToken', next);
  return get('https://avatar.roblox.com/v1/avatar-inventory?' + q).then(j => {
    for (const x of j.avatarInventoryItems || []) {
      const a = { id: x.itemId, name: x.itemName, type: x.itemCategory?.itemSubType, at: x.acquisitionTime || '', key: plain(x.itemName) };
      owned.set(a.id, a); info.set(a.id, a);
    }
    return j;
  }).catch(() => null);
};
/** Un item du panier vient peut-être d'être acheté : l'inventaire de Roblox a parfois quelques secondes de retard. */
let tries = 0;
async function bought() {
  const already = tries > 0;
  tries = auto ? 4 : 2;
  if (already) return;
  while (tries > 0) {
    const before = missing();
    if (!before.length) break;
    await invPage([...new Set(before.map(a => a.type))]);
    if (before.some(a => owned.has(a.id))) {
      browse(true); wallet();
      if (missing().length) { tenue(); say(t('C\'est à toi ! Il en reste à acheter : {n}.', { n: missing().length })); if (!missing().some(a => inCart(a.shop))) till?.close(); }
      else {
        tenue(); say(t('C\'est à toi ! Tu peux enregistrer ta tenue.'));
        setTimeout(() => { if ($('#cart').matches(':popover-open') && !missing().length) $('#cart').hidePopover(); }, 1300);
        if (auto) { auto = false; till?.close(); save(); }
        break;
      }
    }
    if (--tries > 0) await sleep(2500);
  }
  tries = 0;
  if (!till && !calling) auto = false;   // fenêtre fermée sans tout acheter : un achat fait plus tard n'enregistre rien tout seul
}
/** Tout l'inventaire portable, une suite de pages par lot ; l'affichage suit. */
async function loadInv() {
  const read = (types, page) => (async () => {
    let next = '';
    do {
      let j = null;
      for (const pause of [0, 3000, 10000]) { await sleep(pause); if ((j = await invPage(types, next))) break; }   // un 429 passager ne laisse pas l'inventaire à moitié lu
      if (!j) return false;
      next = j.nextPageToken || '';
      page?.();
    } while (next);
    return true;
  })();
  const bodies = Promise.all(BODIES.map(types => read(types)));   // manqué : la surprise garde le corps porté
  if ((await Promise.all(LOTS.map(types => read(types, () => { if (tab === 'mine') browse(true); })))).includes(false)) inv.partial = true;
  inv.done = !inv.partial;
  tenue(); rollBtn(); browse(tab === 'mine');
  await Promise.race([bodies, sleep(4000)]);
  if (location.hash === '#surprise') { window.history.replaceState(null, '', location.pathname); surprise(); } else ahead();
}

async function loadShop(mine) {
  const q = $('#q').value.trim(), [, types, where] = CATS[cat];
  // Roblox n'a pas de rayon « Cheveux » ici : on les cherche par leur nom, puis on garde le bon type.
  const url = `https://catalog.roblox.com/v1/search/items/details?${where}&Limit=30&Keyword=${encodeURIComponent(types?.[0] === 41 ? `${q} hair`.trim() : q)}${cursor ? '&Cursor=' + encodeURIComponent(cursor) : ''}`;
  more = false;
  const j = await get(url).catch(() => null);
  if (mine !== turn) return;
  if (!j) { cards(); return message(t('Le catalogue ne répond pas.'), true); }
  for (const x of j.data || []) {
    if (x.itemType !== 'Asset' || !(types ? types.includes(x.assetType) : WEARABLE.has(x.assetType)) || list.some(a => a.id === x.id)) continue;
    const a = { ...owned.get(x.id), id: x.id, name: x.name, type: x.assetType, price: cost(x), shop: { ...x, description: '' } };
    info.set(a.id, a); list.push(a);
  }
  cursor = j.nextPageCursor || ''; more = !!cursor;
  cards();
  message(list.length || more ? '' : t('Rien trouvé.'));
  if (more && $('#end').getBoundingClientRect().top < innerHeight + 700) loadShop(mine);
}
const skeleton = () => $('#grid').replaceChildren(...Array.from({ length: 24 }, () => Object.assign(document.createElement('div'), { className: 'sk' })));
/** Refait la liste. `keep` : la suite d'un même affichage (l'inventaire qui arrive), on garde la place. */
function browse(keep = false) {
  if (tab === 'shop') {
    if (keep || (inv.done && list.length)) return cards();
    list = []; cursor = ''; skeleton(); message('');
    return loadShop(++turn);
  }
  turn++;
  if (!keep) cap = 60;
  const words = plain($('#q').value).split(/\s+/).filter(Boolean), types = CATS[cat][1];
  const all = [...owned.values()].filter(a => (!types || types.includes(a.type)) && words.every(w => a.key.includes(w))).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  list = all.slice(0, cap); more = all.length > cap;
  if (list.length || inv.done || inv.partial) cards(); else skeleton();
  message(inv.partial ? t('Une partie de ton inventaire n\'a pas pu être lue.') : list.length ? '' : inv.done ? t('Rien trouvé.') : '', inv.partial);
}
const message = (text, again = false) => { $('#msg').innerHTML = escapeHtml(text) + (again ? ` <button type="button" id="again">${escapeHtml(t('Réessayer'))}</button>` : ''); };
const price = (a) => (owned.has(a.id) ? t('À toi') : a.shop?.saleLocationType === 'ExperiencesDevApiOnly' && !a.shop.hasResellers ? t('Seulement en jeu') : a.price == null ? t('Pas en vente') : a.price ? a.price.toLocaleString(locale()) + ' Robux' : t('Gratuit'));

function cards() {
  const grid = $('#grid'), old = new Map([...grid.children].map(n => [Number(n.dataset.id), n]));
  const next = list.map(a => {
    const c = old.get(a.id) || Object.assign(document.createElement('div'), { className: 'card' });
    if (!c.dataset.id) {
      c.dataset.id = a.id;
      c.innerHTML = `<button type="button" title="${escapeHtml(a.name)}"><span></span>${ic('check')}<b>${escapeHtml(a.name)}</b><small></small></button><a href="https://www.roblox.com/catalog/${a.id}" target="_blank" rel="noopener" title="${escapeHtml(t('Voir sur Roblox'))}" aria-label="${escapeHtml(t('Voir sur Roblox'))}">${ic('external')}</a>`;
    }
    c.querySelector('small').textContent = tab === 'mine' ? '' : price(a);
    c.firstElementChild.setAttribute('aria-pressed', worn.some(x => x.id === a.id));
    return c;
  });
  // Seulement ce qui manque : remettre des cartes déjà en place ferait sauter le défilement et le focus.
  if (next.length >= grid.children.length && [...grid.children].every((n, i) => n === next[i])) grid.append(...next.slice(grid.children.length));
  else grid.replaceChildren(...next);
  images(list.map(a => a.id)).then(() => { for (const c of grid.children) { const src = thumbs.get(Number(c.dataset.id)), s = c.querySelector('span'); if (src && !s.firstChild) s.append(Object.assign(new Image(), { alt: '', src })); } });
  watchCards(); busy();
}
async function images(ids, tries = 3) {
  const miss = ids.filter(id => !thumbs.has(id));
  for (let i = 0; i < miss.length; i += 100) {
    const j = await get(`https://thumbnails.roblox.com/v1/assets?assetIds=${miss.slice(i, i + 100).join(',')}&size=150x150&format=Png`).catch(() => null);
    for (const x of j?.data || []) if (x.state === 'Completed' && x.imageUrl) thumbs.set(x.targetId, x.imageUrl);
  }
  if (tries && miss.some(id => !thumbs.has(id))) { await sleep(2000); return images(ids, tries - 1); }   // Roblox prépare encore l'image
}

/* Les accessoires à l'écran se chargent d'avance, huit à la fois ; celui sous la souris passe devant. */
let queue = [], going = 0;
function warm(id, now = false) {
  if (!ACC.has(info.get(id)?.type) || ready.has(id)) return;
  queue = queue.filter(x => x !== id);
  if (now) queue.unshift(id); else queue.push(id);
  pump();
}
function pump() {
  if (quiet > Date.now()) return void setTimeout(pump, quiet - Date.now() + 100);
  while (going < 8 && queue.length && base !== null) { going++; prepare(queue.shift()).finally(() => { going--; pump(); }); }
}
const seen = new IntersectionObserver((es) => {
  for (const e of es) { const id = Number(e.target.dataset.id); if (e.isIntersecting) warm(id); else queue = queue.filter(x => x !== id); }
}, { rootMargin: '150px' });
const watchCards = () => { seen.disconnect(); for (const c of $('#grid').children) seen.observe(c); };

/* ------------------------------ les gestes ------------------------------ */

function gestures() {
  const v = $('#view');
  v.addEventListener('pointerdown', e => { turning++; v.setPointerCapture(e.pointerId); });
  v.addEventListener('pointermove', e => { if (!e.buttons || !cam) return; cam.yaw -= e.movementX * 0.01; cam.pitch = clamp(cam.pitch + e.movementY * 0.006, -0.5, 1.2); paint(); });
  v.addEventListener('wheel', e => { e.preventDefault(); if (!cam) return; cam.dist = clamp(cam.dist * (1 + Math.sign(e.deltaY) * 0.1), cam.home.dist * 0.3, cam.home.dist * 1.6); cam.at = [cam.at[0], cam.home.at[1] + (1 - Math.min(1, cam.dist / cam.home.dist)) * 2, cam.at[2]]; paint(); }, { passive: false });
  v.addEventListener('dblclick', () => { if (cam) { Object.assign(cam, cam.home); paint(); } });
  new ResizeObserver(paint).observe(v);
  $('#grid').addEventListener('click', e => { const c = e.target.closest('.card > button')?.parentElement; if (c) toggle(Number(c.dataset.id)); });
  let dwell = 0;
  $('#grid').addEventListener('pointerover', e => {
    clearTimeout(dwell);
    const id = Number(e.target.closest('.card')?.dataset.id);
    if (id) { warm(id, true); dwell = setTimeout(guess, 300, id); }
  });
  for (const n of ['#worn', '#cartList']) $(n).addEventListener('click', e => { const b = e.target.closest('[data-off]'); if (b && base !== null) change(worn.filter(a => a.id !== Number(b.dataset.off))); });
  const who = (e) => { const id = Number(e.target.closest('[data-off]')?.dataset.off), a = worn.find(x => x.id === id); $('#who').textContent = a ? (a.name || '') + (missing().includes(a) ? ' · ' + price(a) : '') : ''; };
  for (const n of ['pointerover', 'focusin']) $('#worn').addEventListener(n, who);
  $('#worn').addEventListener('pointerleave', () => { $('#who').textContent = ''; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) bought(); });
  addEventListener('focus', () => { if (till) bought(); });
  B.runtime.onMessage.addListener(m => { if (m?.type === 'ronote:cabine-paid') bought(); });
  $('#cart').addEventListener('toggle', e => { if (e.newState === 'open' && missing().length) wallet(); });
  $('#buy').onclick = buy;
  $('#without').onclick = () => save(true);
  addEventListener('beforeunload', e => { if (!$('#save').disabled) e.preventDefault(); });   // une tenue pas encore enregistrée
  $('#undo').onclick = () => { worn = history.pop(); auto = false; $('#look').hidden = true; say(); tenue(); sync(); };
  $('#roll').onclick = surprise;
  $('#reset').onclick = () => change(first);
  $('#save').onclick = () => save();
  let typing = 0;
  $('#q').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { list = []; browse(); }, 250); });
  document.querySelector('.tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (!b || b.dataset.tab === tab) return;
    tab = b.dataset.tab; list = [];
    for (const x of document.querySelectorAll('[data-tab]')) x.setAttribute('aria-pressed', x === b);
    browse();
  });
  $('#cats').innerHTML = CATS.map(([name], i) => `<button type="button" data-cat="${i}" aria-pressed="${!i}">${escapeHtml(t(name))}</button>`).join('');
  $('#cats').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    cat = Number(b.dataset.cat); list = [];
    for (const x of $('#cats').children) x.setAttribute('aria-pressed', x === b);
    browse();
  });
  $('#msg').addEventListener('click', e => { if (e.target.id !== 'again') return; if (tab === 'mine') { inv.partial = false; loadInv(); } else loadShop(turn); });
  new IntersectionObserver(([e]) => { if (!e.isIntersecting || !more) return; if (tab === 'shop') loadShop(turn); else { cap += 60; browse(true); } }, { rootMargin: '700px' }).observe($('#end'));
}

async function start() {
  applyLang((await getSettings())?.lang);
  const kept = await B.storage.local.get(['cabinePoints', 'cabineAvatar']), old = kept.cabineAvatar, points = kept.cabinePoints;
  const ghost = (src) => { if (src && !draw) Object.assign($('#ghost'), { src, hidden: false }); };
  ghost(old?.img);
  fillIcons(); gestures();
  // Les items portés à la dernière visite tiennent leur place : rien ne bouge quand la tenue du jour arrive.
  first = worn = old?.worn || [];
  tenue(); busy(); browse();
  const thumb = (path, id) => get(`https://thumbnails.roblox.com/v1/users/${path}=${Number(id)}`);
  const scene = (id) => thumb('avatar-3d?userId', id);
  try {
    // Le modèle de la dernière visite est demandé sans attendre de savoir qui est connecté.
    const early = old?.id && scene(old.id).catch(() => null);
    const [user, avatar] = await Promise.all([get('https://users.roblox.com/v1/users/authenticated'), get('https://avatar.roblox.com/v4/avatar?selectionTypes=1')]);
    me = user.id;
    if (old?.id !== me) { $('#ghost').hidden = true; thumb('avatar?size=420x420&format=Png&userIds', me).then(j => ghost(j.data?.[0]?.imageUrl)).catch(() => {}); }
    model = avatar.avatarModel;
    first = worn = model.assets.map(a => ({ id: a.id, name: a.name, type: a.assetType?.id, ...(a.meta ? { meta: a.meta } : {}) }));
    for (const a of first) info.set(a.id, a);
    key = bodyKey(first, model);
    await work('init', { known: points?.[0] === key ? points : null });
    let url = '';
    for (let n = 0; n < 12 && !url; n++) {
      const j = (!n && old?.id === me && await early) || await scene(me);
      if (j.state === 'Completed') url = j.imageUrl; else await sleep(1500);
    }
    work('look', { url }).then(b => { if (b && !draw) stage(b); });
    if (!await adopt(url, first)) throw new Error('3D');
    renders.set(JSON.stringify(forRoblox(first)), Promise.resolve(url));   // y revenir ne redemande rien
    tenue(); pump();
    Promise.all([sync(), images(first.map(a => a.id)).then(tenue)]).then(snap);
  } catch {
    $('#ghost').hidden = true; $('#scene').classList.add('off');
    opening = false; busy();
    $('#load').textContent = t('Ton avatar n\'a pas pu être lu. Vérifie que tu es connecté à Roblox, puis recharge cette page.');
    return;
  }
  calibrate(points?.[0] === key && points[2]).catch(() => {});
  loadInv();
}
start();
