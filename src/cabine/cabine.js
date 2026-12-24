/**
 * ==========================================================================
 *  LA CABINE D'ESSAYAGE
 * --------------------------------------------------------------------------
 *  L'avatar du joueur, tout le catalogue et son inventaire. Un accessoire se
 *  pose ici, sans Roblox (avatar/item.js) : les items à l'écran se chargent
 *  d'avance, le clic ne fait plus que les afficher. Cheveux, vêtements et
 *  emplacements inconnus : Roblox dessine la tenue à l'essai, qui devient le
 *  nouveau modèle de base. Rien n'est enregistré avant « Enregistrer ».
 * ==========================================================================
 */
import { B } from '../common/shim.js';
import { t, locale } from '../common/i18n.js';
import { $, send, applyLang } from '../common/ui.js';
import { ic, fillIcons } from '../common/icons.js';
import { getSettings } from '../common/state.js';
import { escapeHtml, clamp, sleep } from '../common/utils.js';
import { cdn, parseObj, parseMtl, view } from '../flex/avatar3d.js';
import { fitting, roblox, moved } from '../avatar/item.js';
import { LIGHT, ACC, ACC_MAX, wear, heavy, sameOutfit, bodyKey, forRoblox } from '../avatar/outfit.js';

const CATS = [   // nom, types d'item, adresse du catalogue
  ['Tous les items', null, 'Category=1'], ['Chapeaux', [8], 'Category=11&Subcategory=54'], ['Cheveux', [41], 'Category=1'], ['Visage', [42], 'Category=11&Subcategory=21'],
  ['Cou', [43], 'Category=11&Subcategory=22'], ['Épaules', [44], 'Category=11&Subcategory=23'], ['Devant', [45], 'Category=11&Subcategory=24'],
  ['Dos', [46], 'Category=11&Subcategory=25'], ['À la taille', [47], 'Category=11&Subcategory=26'],
  ['Hauts', [11, 64, 65, 67, 68], 'Category=3'], ['Bas', [12, 66, 69, 72], 'Category=3']
];
const WEARABLE = new Set([2, 11, 12, 41, 64, 65, 66, 67, 68, 69, 72, ...LIGHT]);
const LOTS = [[8], [41, 42, 43, 44, 45, 46, 47], [11, 12, 2], [64, 65, 66, 67, 68, 69, 72]];

const api = (op, more) => send({ type: 'ronote:cabine', op, ...more }).catch(() => null);
let quiet = 0;   // Roblox demande une pause : les chargements d'avance attendent, pas les clics
async function get(url) {
  if (!url.includes('.roblox.com/')) { const r = await fetch(url); if (!r.ok) throw new Error(String(r.status)); return r.json(); }
  const r = await api('get', { url });
  if (r?.status === 429) quiet = Date.now() + 15e3;
  if (!r?.json) throw new Error(String(r?.status || 0));
  return r.json;
}
const net = roblox(get);

let me = null, model = null, first = [], worn = [], history = [];
let fit = null, key = '', base = null, draw = null, cam = null, stuck = new Set(), inBase = stuck, shown = new Set(), step = 0, saving = false;
const owned = new Map(), info = new Map(), thumbs = new Map(), renders = new Map(), ready = new Map(), bitmaps = new Map();

/* ------------------------------ l'avatar ------------------------------ */

const bitmap = (hash) => {
  if (!bitmaps.has(hash)) {
    bitmaps.set(hash, fetch(cdn(hash)).then(r => r.blob()).then(b => createImageBitmap(b, { imageOrientation: 'flipY' })).catch(() => null));
    if (bitmaps.size > 150) bitmaps.delete(bitmaps.keys().next().value);
  }
  return bitmaps.get(hash);
};
async function painted(groups, mtl) {
  const mats = parseMtl(mtl), maps = [...new Set(groups.map(g => mats[g.mtl]?.map).filter(Boolean))];
  return { groups, mats, images: Object.fromEntries(await Promise.all(maps.map(async h => [h, await bitmap(h)]))) };
}
/** L'accessoire prêt à afficher sur ce corps ; null : à Roblox de le dessiner. */
function prepare(id) {
  if (!ready.has(id)) {
    const p = (async () => {
      const at = await fit.place(key, id);
      return at && painted(parseObj(at.it.block).map(g => ({ ...g, data: moved(g.data, at.m) })), at.it.mtl);
    })().catch(() => null);
    ready.set(id, p);
    p.then(x => { if (!x && ready.get(id) === p) ready.delete(id); });
    if (ready.size > 90) ready.delete([...ready.keys()].find(k => k !== id && !shown.has(k)));
  }
  return ready.get(id);
}

let dirty = false;
function paint() {
  if (dirty) return;
  dirty = true;
  requestAnimationFrame(() => {
    dirty = false;
    if (!draw) return;
    const { at, yaw, pitch, dist } = cam;
    draw({ at, eye: [at[0] + dist * Math.cos(pitch) * Math.sin(yaw), at[1] + dist * Math.sin(pitch), at[2] + dist * Math.cos(pitch) * Math.cos(yaw)] }, 30);
  });
}

/** Un modèle dessiné par Roblox devient la base : le corps et tout ce qu'on ne sait pas poser. */
async function adopt(url, list, live = () => true) {
  const json = await get(url), [obj, mtl] = await Promise.all([net.text(json.obj), net.text(json.mtl)]);
  const blocks = obj.split(/^(?=g )/m), rank = blocks.map((b, i) => (/^g Handle\d/.test(b) ? i : -1)).filter(i => i >= 0);
  const light = list.filter(a => LIGHT.has(a.type)).map(a => a.id);
  const found = await fit.learn(key, rank.map(i => blocks[i]), light), mine = new Set();
  for (const [id, r] of found) if (await prepare(id)) { mine.add(id); blocks[rank[r]] = blocks[rank[r]].replace(/^f .*$/gm, ''); }   // la numérotation des autres morceaux ne bouge pas
  const body = await painted(parseObj(blocks.join('')), mtl);
  if (!live()) return false;
  stuck = inBase = new Set(light.filter(id => !mine.has(id)));
  base = heavy(list, stuck);
  if (draw) draw.put('', body); else draw = view($('#view'), body);
  if (!cam) {
    const { min, max } = json.aabb, mid = ['x', 'y', 'z'].map(k => (min[k] + max[k]) / 2), p = json.camera.position;
    mid[1] += 0.5;   // de la place pour les chapeaux
    cam = { at: mid, yaw: Math.atan2(p.x - mid[0], p.z - mid[2]), pitch: 0.08, dist: Math.max(max.y - min.y, 5.5) * 2.75 };
    cam.home = { ...cam };
  }
  remember();
  return true;
}
const remember = async () => { const points = await fit.points(key); if (points.length) B.storage.local.set({ cabinePoints: [key, points] }).catch(() => {}); };

/** Roblox dessine une tenue à l'essai. Rend l'adresse du modèle, ou ''. */
async function render(list, live = () => true) {
  const sig = JSON.stringify(forRoblox(list));
  if (renders.has(sig)) return renders.get(sig);
  for (const pause of [0, 3500, 1600, 900, 900, 1000, 1800, 3000, 4000]) {
    await sleep(pause);
    if (!live()) return '';
    const r = await api('render', { model, assets: forRoblox(list) });
    if (r?.json?.state === 'Completed' && r.json.imageUrl) { renders.set(sig, r.json.imageUrl); return r.json.imageUrl; }
    if (r?.status !== 200) return '';
  }
  return '';
}

/** Met l'écran d'accord avec la tenue : tout de suite pour les accessoires, par Roblox pour le reste. */
async function sync() {
  const mine = ++step, live = () => mine === step, list = worn;
  stuck = new Set(inBase);   // un emplacement appris depuis ne retient plus l'item
  const light = list.filter(a => LIGHT.has(a.type) && !stuck.has(a.id));
  const layers = await Promise.all(light.map(async a => [a.id, await prepare(a.id)]));
  if (!live()) return;
  for (const [id, layer] of layers) if (!layer) stuck.add(id);
  const show = () => {
    const want = new Map(layers.filter(([id, l]) => l && !stuck.has(id)));
    for (const id of shown) if (!want.has(id)) { draw.put(id); shown.delete(id); }
    for (const [id, l] of want) if (!shown.has(id)) { draw.put(id, l); shown.add(id); }
    paint();
  };
  show();
  const wait = heavy(list, stuck) !== base;
  $('#draw').hidden = !wait;
  if (!wait) return;
  const url = await render(list, live);
  if (!live()) return;
  const ok = url && await adopt(url, list, live).catch(() => false);
  if (!live()) return;
  $('#draw').hidden = true;
  if (!ok) return say(t('Roblox n\'a pas dessiné cet item. Réessaie dans une minute, ou retire-le.'));
  for (const a of list) if (LIGHT.has(a.type) && !stuck.has(a.id) && !layers.some(([id, l]) => id === a.id && l)) layers.push([a.id, await prepare(a.id)]);
  if (live()) show();
}

/** Une fois par corps : un seul dessin de Roblox, avec un item par emplacement encore inconnu, les apprend tous d'un coup. */
async function calibrate() {
  const known = new Set((await fit.points(key)).map(([k]) => k)), pick = [];
  for (const type of LIGHT) {
    for (const a of [...owned.values()].filter(x => x.type === type).slice(0, 5)) {
      if (pick.length >= ACC_MAX) break;
      const it = await fit.item(a.id);
      if (it && !known.has(it.at)) { known.add(it.at); pick.push(a); }
    }
  }
  if (!pick.length) return;
  const url = await render([...first.filter(a => !ACC.has(a.type)), ...pick]);
  if (!url) return;
  const json = await get(url), blocks = (await net.text(json.obj)).split(/^(?=g )/m).filter(b => /^g Handle\d/.test(b));
  await fit.learn(key, blocks, pick.map(a => a.id));
  remember();
  watchCards();
  if (!$('#draw').hidden) sync();   // un item attendait Roblox : son emplacement est peut-être connu maintenant
}

/* ------------------------------ la tenue ------------------------------ */

const say = (text = '') => { $('#note').textContent = text; };
function change(list) {
  if (sameOutfit(list, worn)) return;
  history.push(worn); worn = list;
  say(); tenue(); sync();
}
function toggle(id) {
  const a = info.get(id);
  if (!a || !draw) return;
  if (worn.some(x => x.id === id)) return change(worn.filter(x => x.id !== id));
  const next = wear(worn, a);
  if (next) change(next);
  else say(t('Dix accessoires au maximum : retires-en un d\'abord.'));
}
const missing = () => (inv.done ? worn.filter(a => !owned.has(a.id) && !first.some(x => x.id === a.id)) : []);
function tenue() {
  const buy = missing(), cost = buy.reduce((n, a) => n + (a.price || 0), 0);
  $('#worn').innerHTML = worn.filter(a => WEARABLE.has(a.type)).map(a => {
    const name = escapeHtml(a.name || '#' + a.id), src = thumbs.get(a.id);
    return `<button type="button" data-off="${a.id}" class="${buy.includes(a) ? 'buy' : ''}" title="${escapeHtml(t('Retirer {nom}', { nom: a.name || '#' + a.id }))}" aria-label="${escapeHtml(t('Retirer {nom}', { nom: a.name || '#' + a.id }))}">${src ? `<img src="${escapeHtml(src)}" alt="${name}">` : ''}</button>`;
  }).join('');
  if (buy.length) say(t('Items que tu n\'as pas : {n} ({prix} Robux). Ils ne seront pas enregistrés.', { n: buy.length, prix: cost.toLocaleString(locale()) }));
  $('#undo').disabled = !history.length;
  $('#reset').disabled = sameOutfit(worn, first);
  $('#save').disabled = saving || sameOutfit(worn.filter(a => !buy.includes(a)), first);
  for (const c of $('#grid').children) c.firstElementChild.setAttribute('aria-pressed', worn.some(a => a.id === Number(c.dataset.id)));
}
async function save() {
  const buy = missing(), list = worn.filter(a => !buy.includes(a));
  saving = true; tenue(); say(t('Enregistrement…'));
  const r = await api('save', { assets: forRoblox(list) }), bad = r?.json?.invalidAssetIds || r?.json?.invalidAssets || [];
  saving = false;
  const ok = r?.status === 200 && r.json?.success !== false && !bad.length;
  if (ok) first = list;
  tenue();
  say(ok ? t('Tenue enregistrée sur ton avatar Roblox.') : bad.length ? t('Roblox a refusé une partie de cette tenue.') : t('Roblox n\'a pas enregistré la tenue. Vérifie que tu es connecté, puis réessaie.'));
}

/* ------------------------------ les items ------------------------------ */

let tab = 'shop', cat = 0, list = [], cursor = '', more = false, turn = 0, cap = 60;
const inv = { done: false, partial: false };
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Tout l'inventaire portable, quatre suites de pages à la fois ; l'affichage suit. */
async function loadInv() {
  await Promise.all(LOTS.map(async (types) => {
    let next = '';
    do {
      const q = new URLSearchParams({ sortOption: 'recentAdded', pageLimit: '100' });
      types.forEach((x, i) => { q.set(`itemCategories[${i}].ItemSubType`, x); q.set(`itemCategories[${i}].ItemType`, 'Asset'); });
      if (next) q.set('pageToken', next);
      const j = await get('https://avatar.roblox.com/v1/avatar-inventory?' + q).catch(() => null);
      if (!j) { inv.partial = true; return; }
      for (const x of j.avatarInventoryItems || []) {
        const a = { id: x.itemId, name: x.itemName, type: x.itemCategory?.itemSubType, at: x.acquisitionTime || '', key: plain(x.itemName) };
        owned.set(a.id, a); info.set(a.id, a);
      }
      next = j.nextPageToken || '';
      if (tab === 'mine') browse(true);
    } while (next);
  }));
  inv.done = !inv.partial;
  tenue();
  browse(tab === 'mine');
}

async function loadShop(mine) {
  const q = $('#q').value.trim(), [, types, where] = CATS[cat];
  // Roblox n'a pas de rayon « Cheveux » ici : on les cherche par leur nom, puis on garde le bon type.
  const url = `https://catalog.roblox.com/v1/search/items/details?${where}&Limit=30&Keyword=${encodeURIComponent(types?.[0] === 41 ? `${q} hair`.trim() : q)}${cursor ? '&Cursor=' + encodeURIComponent(cursor) : ''}`;
  more = false;
  const j = await get(url).catch(() => null);
  if (mine !== turn) return;
  if (!j) return message(t('Le catalogue ne répond pas.'), true);
  for (const x of j.data || []) {
    if (x.itemType !== 'Asset' || !(types ? types.includes(x.assetType) : WEARABLE.has(x.assetType)) || list.some(a => a.id === x.id)) continue;
    const a = { ...owned.get(x.id), id: x.id, name: x.name, type: x.assetType, price: x.lowestPrice ?? x.price ?? null };
    info.set(a.id, a); list.push(a);
  }
  cursor = j.nextPageCursor || ''; more = !!cursor;
  cards();
  message(list.length || more ? '' : t('Rien trouvé.'));
  if (more && $('#end').getBoundingClientRect().top < innerHeight + 700) loadShop(mine);
}
/** Refait la liste. `keep` : la suite d'un même affichage (l'inventaire qui arrive), on garde la place. */
function browse(keep = false) {
  if (tab === 'shop') {
    if (keep || (inv.done && list.length)) return cards();
    list = []; cursor = ''; cards(); message(t('Recherche…'));
    return loadShop(++turn);
  }
  turn++;
  if (!keep) cap = 60;
  const words = plain($('#q').value).split(/\s+/).filter(Boolean), types = CATS[cat][1];
  const all = [...owned.values()].filter(a => (!types || types.includes(a.type)) && words.every(w => a.key.includes(w))).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  list = all.slice(0, cap); more = all.length > cap;
  cards();
  message(inv.partial ? t('Une partie de ton inventaire n\'a pas pu être lue.') : list.length ? '' : inv.done ? t('Rien trouvé.') : t('Ton inventaire arrive…'), inv.partial);
}
const message = (text, again = false) => { $('#msg').innerHTML = escapeHtml(text) + (again ? ` <button type="button" id="again">${escapeHtml(t('Réessayer'))}</button>` : ''); };
const price = (a) => (owned.has(a.id) ? t('À toi') : a.price == null ? t('Pas en vente') : a.price ? a.price.toLocaleString(locale()) + ' Robux' : t('Gratuit'));

function cards() {
  const grid = $('#grid'), old = new Map([...grid.children].map(n => [Number(n.dataset.id), n]));
  const next = list.map(a => {
    const c = old.get(a.id) || Object.assign(document.createElement('div'), { className: 'card' });
    if (!c.dataset.id) {
      c.dataset.id = a.id;
      c.innerHTML = `<button type="button" title="${escapeHtml(a.name)}"><span></span><b>${escapeHtml(a.name)}</b><small></small></button><a href="https://www.roblox.com/catalog/${a.id}" target="_blank" rel="noopener" title="${escapeHtml(t('Voir sur Roblox'))}" aria-label="${escapeHtml(t('Voir sur Roblox'))}">${ic('external')}</a>`;
    }
    c.querySelector('small').textContent = tab === 'mine' ? '' : price(a);
    c.firstElementChild.setAttribute('aria-pressed', worn.some(x => x.id === a.id));
    return c;
  });
  // Seulement ce qui manque : remettre des cartes déjà en place ferait sauter le défilement et le focus.
  if (next.length >= grid.children.length && [...grid.children].every((n, i) => n === next[i])) grid.append(...next.slice(grid.children.length));
  else grid.replaceChildren(...next);
  images(list.map(a => a.id)).then(() => { for (const c of grid.children) { const src = thumbs.get(Number(c.dataset.id)), s = c.querySelector('span'); if (src && !s.firstChild) s.append(Object.assign(new Image(), { alt: '', src })); } });
  watchCards();
}
async function images(ids, tries = 3) {
  const miss = ids.filter(id => !thumbs.has(id));
  for (let i = 0; i < miss.length; i += 100) {
    const j = await get(`https://thumbnails.roblox.com/v1/assets?assetIds=${miss.slice(i, i + 100).join(',')}&size=150x150&format=Png`).catch(() => null);
    for (const x of j?.data || []) if (x.state === 'Completed' && x.imageUrl) thumbs.set(x.targetId, x.imageUrl);
  }
  if (tries && miss.some(id => !thumbs.has(id))) { await sleep(2000); return images(ids, tries - 1); }   // Roblox prépare encore l'image
}

/* Les accessoires à l'écran se chargent d'avance, quatre à la fois ; celui sous la souris passe devant. */
let queue = [], going = 0;
function warm(id, now = false) {
  if (!LIGHT.has(info.get(id)?.type) || ready.has(id)) return;
  queue = queue.filter(x => x !== id);
  if (now) queue.unshift(id); else queue.push(id);
  pump();
}
function pump() {
  if (quiet > Date.now()) return void setTimeout(pump, quiet - Date.now() + 100);
  while (going < 4 && queue.length && draw) { going++; prepare(queue.shift()).finally(() => { going--; pump(); }); }
}
const seen = new IntersectionObserver((es) => {
  for (const e of es) { const id = Number(e.target.dataset.id); if (e.isIntersecting) warm(id); else queue = queue.filter(x => x !== id); }
}, { rootMargin: '150px' });
const watchCards = () => { seen.disconnect(); for (const c of $('#grid').children) seen.observe(c); };

/* ------------------------------ les gestes ------------------------------ */

function gestures() {
  const v = $('#view');
  v.addEventListener('pointerdown', e => v.setPointerCapture(e.pointerId));
  v.addEventListener('pointermove', e => { if (!e.buttons || !cam) return; cam.yaw -= e.movementX * 0.01; cam.pitch = clamp(cam.pitch + e.movementY * 0.006, -0.5, 1.2); paint(); });
  v.addEventListener('wheel', e => { e.preventDefault(); if (!cam) return; cam.dist = clamp(cam.dist * (1 + Math.sign(e.deltaY) * 0.1), cam.home.dist * 0.3, cam.home.dist * 1.6); cam.at = [cam.at[0], cam.home.at[1] + (1 - Math.min(1, cam.dist / cam.home.dist)) * 2, cam.at[2]]; paint(); }, { passive: false });
  v.addEventListener('dblclick', () => { if (cam) { Object.assign(cam, cam.home); paint(); } });
  new ResizeObserver(paint).observe(v);
  $('#grid').addEventListener('click', e => { const c = e.target.closest('.card > button')?.parentElement; if (c) toggle(Number(c.dataset.id)); });
  $('#grid').addEventListener('pointerover', e => { const c = e.target.closest('.card'); if (c) warm(Number(c.dataset.id), true); });
  $('#worn').addEventListener('click', e => { const b = e.target.closest('[data-off]'); if (b) change(worn.filter(a => a.id !== Number(b.dataset.off))); });
  $('#undo').onclick = () => { worn = history.pop(); say(); tenue(); sync(); };
  $('#reset').onclick = () => change(first);
  $('#save').onclick = save;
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
  fillIcons(); gestures(); browse();
  try {
    const [user, avatar, { cabinePoints }] = await Promise.all([send({ type: 'ronote:avatar', op: 'load' }), get('https://avatar.roblox.com/v4/avatar?selectionTypes=1'), B.storage.local.get('cabinePoints')]);
    me = user?.me; model = avatar.avatarModel;
    first = worn = model.assets.map(a => ({ id: a.id, name: a.name, type: a.assetType?.id, ...(a.meta ? { meta: a.meta } : {}) }));
    for (const a of first) info.set(a.id, a);
    key = bodyKey(first, model);
    fit = fitting(net, cabinePoints?.[0] === key ? cabinePoints : null);
    let url = '';
    for (let n = 0; n < 12 && !url; n++) {
      const j = await get(`https://thumbnails.roblox.com/v1/users/avatar-3d?userId=${Number(me.id)}`);
      if (j.state === 'Completed') url = j.imageUrl; else await sleep(1500);
    }
    if (!await adopt(url, first)) throw new Error('3D');
    renders.set(JSON.stringify(forRoblox(first)), url);   // y revenir ne redemande rien
    $('#load').hidden = true;
    tenue(); sync(); pump();
    images(first.map(a => a.id)).then(tenue);
  } catch {
    $('#load').textContent = t('Ton avatar n\'a pas pu être lu. Vérifie que tu es connecté à Roblox, puis recharge cette page.');
    return;
  }
  await loadInv();
  calibrate().catch(() => {});
}
start();
