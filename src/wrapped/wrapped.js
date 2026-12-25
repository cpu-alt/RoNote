/**
 * MON ANNÉE : LA PAGE
 *
 * Elle démarre dès que la liste des trades est lue (quelques secondes) : les premières scènes n'ont pas besoin des
 * détails, qui continuent d'arriver pendant ce temps (background/wrapped.js). Les suivantes sont préparées juste avant
 * leur tour, avec tout ce qui est lu à ce moment-là, prix du jour des trades compris (`price`). Clic, flèches, Espace, M, N ; appui long : tout se fige.
 */
import { t } from '../common/i18n.js';
import { $, ask, applyLang, REDUCED_MOTION } from '../common/ui.js';
import { ic, fillIcons } from '../common/icons.js';
import { sleep, yearOf } from '../common/utils.js';
import { getSettings } from '../common/state.js';
import { load as load3d, view, cameraFor } from '../flex/avatar3d.js';
import { full, playlist, sayScene, sceneHtml, styleText, tagImg, ORDER } from './scenes.js';
import { drawCard } from './card.js';
import { player } from './music.js';
import { noel } from './noel.js';

const YEAR = yearOf(), NOW = new Date(), NOEL = NOW.getMonth() === 11 || (NOW.getMonth() === 0 && NOW.getDate() <= 6);
const body = document.body, stage = $('#stage'), bars = $('#bars');
const pref = { get: (k, or) => { try { return localStorage.getItem('wrapped:' + k) ?? or; } catch { return or; } }, set: (k, v) => { try { localStorage.setItem('wrapped:' + k, v); } catch { /* préférence d'affichage */ } } };
const music = player(Number(pref.get('track', '2')) || 0);
music.mute(pref.get('mute', '') === '1');

const decor = NOEL ? noel(REDUCED_MOTION) : null;
const FIRST = NOEL ? 'graphite' : 'white';     // la neige se voit mieux sur un studio sombre
body.classList.toggle('xmas', NOEL);
let D = null, list = [], i = 0, s = 0, paused = false, held = false, over = false, last = 0;
let whole = false, refreshed = null, stale = false;   // `whole` : la liste contient les scènes des détails ; `stale` : des chiffres plus justes attendent
let state = { listed: false, total: 0, read: 0 }, done = false;

/* ---------------------------------- lecture de l'année --------------------------------- */
const MSG = { rate: () => t('Roblox demande une pause. Ça reprend tout seul.'), network: () => t('Roblox ne répond pas. Nouvel essai dans un instant.') };

/** Avance tant que la page est ouverte. `onStep` à chaque pas ; s'arrête quand tout est lu. */
async function collect(onStep) {
  let fresh = true, silent = 0;
  for (;;) {
    const r = await ask({ type: 'ronote:wrapped', year: YEAR, fresh });
    if (!r) { if (++silent > 5) return onStep({ error: 'silent' }); await sleep(2000); continue; }
    silent = 0; fresh = false; state = r;
    done = r.listed && r.read === r.total && r.checked !== false;
    if (body.dataset.step === 'play') { stale = true; reading(r); }
    onStep(r);
    if (r.error === 'auth' || done) return undefined;
    if (r.wait) await sleep(r.wait * 1000);
  }
}
/** Les prix du jour des trades mis en avant, un item à la fois (background/wrapped.js, `wrappedPrices`). */
async function price() {
  for (let got = -1; ;) {
    const r = await ask({ type: 'ronote:wrapped-prices', year: YEAR });
    if (!r || r.error) return;
    if (got >= 0 && r.got > got) stale = true;
    got = r.got;
    if (r.done) return;
    if (r.wait) await sleep(r.wait * 1000);
  }
}
/** Prêt à jouer : la liste est là, et un premier lot de détails (ou un souci qui durerait). */
const ready = new Promise((ok, ko) => {
  setTimeout(() => collect((r) => {
    if (r.error === 'auth') return ko(new Error(t('Connecte-toi à Roblox, puis rouvre cette page.')));
    if (r.error === 'silent') return ko(new Error(t('RoNote ne répond pas. Recharge la page.')));
    $('#c-gauge').style.setProperty('--p', r.listed ? Math.min(1, 0.5 + r.read / Math.max(1, Math.min(r.total, 60)) / 2) : Math.min(0.5, r.total / 2000));
    $('#c-note').textContent = MSG[r.error]?.() || (r.total ? t('{n} trades trouvés', { n: full(r.total) }) : '');
    if (r.listed && (r.read >= Math.min(r.total, 40) || r.error)) ok();
    return undefined;
  }).catch(ko));
});

const getData = async () => {
  const d = await ask({ type: 'ronote:wrapped-data', year: YEAR });
  if (!d || d.error) return null;
  d.show = D ? D.show : pref.get('names', '1') === '1';
  d.style = d.styles.find(x => x.id === pref.get('title', '')) || d.style;
  // Les images d'avance : une scène ne commence jamais sur un trou.
  const urls = [d.me.img, d.robux?.like?.img, ...[d.best, d.worst, d.huge].filter(Boolean).flatMap(x => [...x.give, ...x.get].map(y => y.img)), ...[...d.vault.list, d.regular?.item, d.flash?.item].map(x => x?.img), ...d.crowd.slice(0, 12).map(x => x.img),
    ...(d.myAds || []).slice(0, 1).flatMap(a => [...[...a.offer, ...a.items].map(x => x.img), ...a.tags.map(tagImg)])];
  await Promise.race([Promise.all([...new Set(urls.filter(Boolean))].map(u => { const im = new Image(); im.src = u; return im.decode().catch(() => {}); })), sleep(4000)]);
  return d;
};

async function boot() {
  const set = await getSettings();
  if (!applyLang(set.lang)) return;
  document.title = `${t('Mon année')} · RoNote`;
  fillIcons(document);
  $('#c-year').innerHTML = [...String(YEAR)].map((c, k) => `<span style="--n:${k}">${c}</span>`).join('');
  paintButtons();
  try { await ready; } catch (e) { return stuck(e.message); }
  D = await getData();
  if (!D) return stuck(t('RoNote ne répond pas. Recharge la page.'));
  if (!D.trades && !D.account) return stuck(t('Aucun trade terminé en {y} pour l’instant.', { y: YEAR }));
  $('#c-gauge').style.setProperty('--p', 1);
  await Promise.race([Promise.all([avatar.load(D.me.id), document.fonts.load('900 40px Onest')]).catch(() => {}), sleep(3500)]);
  whole = done;
  list = playlist(D, !whole, FIRST);
  if (!done) reading(state);
  paintBars();
  // Rien à cliquer : ça part tout seul, une fois l'onglet sous les yeux.
  if (document.hidden) await new Promise(ok => document.addEventListener('visibilitychange', ok, { once: true }));
  body.dataset.step = 'leave';
  if (!REDUCED_MOTION) await sleep(400);
  body.dataset.step = 'play';
  music.start();
  price();
  go(0);
  last = performance.now();
  requestAnimationFrame(tick);
  return undefined;
}
function stuck(text) { $('#c-lead').textContent = text; $('#c-note').textContent = ''; $('#c-gauge').remove(); }

/** Les scènes à venir, refaites avec ce qui est lu maintenant. Celles déjà vues ne bougent pas. */
function extend() {
  stale = false;
  refreshed ||= getData().then((d) => {
    if (d) D = d;
    const past = list.slice(0, i + 1), seen = new Set(past.map(x => x.id)), last = ORDER.indexOf(past[i].id);
    list = [...past, ...playlist(D, false, FIRST).filter(x => !seen.has(x.id) && ORDER.indexOf(x.id) > last)];
    whole = true;
    paintBars();
  }).finally(() => { refreshed = null; });
  return refreshed;
}

/** Où en est la lecture, dans un coin. Finie sur le dernier écran : ses chiffres se mettent à jour. */
function reading(r) {
  const el = $('#reading');
  el.classList.toggle('on', !done);
  el.style.setProperty('--p', (r.read / Math.max(1, r.total)).toFixed(3));
  el.querySelector('span').textContent = t('{a} trades lus sur {b}', { a: full(r.read), b: full(r.total) });
  if (done && whole && i === list.length - 1) extend().then(() => { go(i); toast(t('Tout est lu : ton bilan est à jour.')); });
}

/* ---------------------------------- l'avatar en 3D --------------------------------- */
const avatar = {
  canvas: null, draw: null, meta: null, born: 0,
  async load(id) {
    const model = await load3d(id), c = document.createElement('canvas');
    this.draw = view(c, model); this.meta = model.meta; this.canvas = c;
  },
  /** Le modèle s'il est là, sinon l'image de Roblox. Caché avec les pseudos. */
  mount(root) {
    const slot = root.querySelector('[data-avatar]');
    if (!slot) return;
    slot.hidden = !D.show || !(this.draw || D.me.img);
    if (this.draw) { slot.replaceChildren(this.canvas); this.born = performance.now(); } else if (D.me.img) slot.innerHTML = `<img src="${D.me.img}" alt="" draggable="false">`;
  },
  paint(now) {
    if (!this.draw || !this.canvas.isConnected || !this.canvas.clientWidth) return;
    // Il entre en tournant, puis se balance doucement.
    const a = REDUCED_MOTION ? 9 : (now - this.born) / 1000, turn = -200 * Math.pow(Math.max(0, 1 - a / 1.9), 3) + (REDUCED_MOTION ? 0 : 14 * Math.sin(Math.max(0, a - 0.6) * 0.8) + 26 * tilt.x);   // et il te suit du regard
    const fov = this.meta.camera.fov;
    this.draw(cameraFor(this.meta, 2, { fov, rot: turn, dist: 1.1 }), fov);
  },
};

/* ---------------------------------- la lecture --------------------------------- */
function paintBars() { bars.innerHTML = list.map((_, k) => `<i style="--p:${k < i ? 1 : 0}"></i>`).join(''); }
function show(id, back) {
  for (const old of stage.querySelectorAll('.scene:not(.out)')) { old.classList.add('out'); old.classList.remove('in', 'still'); setTimeout(() => old.remove(), REDUCED_MOTION ? 0 : 290); }
  const el = Object.assign(document.createElement('section'), { className: `scene in s-${id}`, innerHTML: sceneHtml(id, D) });
  el.dataset.room = list[i].room;
  stage.append(el);
  avatar.mount(el);
  stage.classList.toggle('back', !!back);
  tip();
  decor?.scene(el, id, i / Math.max(1, ORDER.length - 1));
}
async function go(to) {
  // Au bout des scènes rapides : celles des détails se préparent ; on n'attend que si elles ne sont pas là.
  const back = to < i;
  if (!whole && to >= list.length - 1) { const wait = extend(); if (to >= list.length) await wait; }
  // Des prix plus justes sont arrivés : la suite est refaite pendant que cette scène joue.
  else if (whole && stale && to < list.length - 1) setTimeout(extend, 900);
  i = Math.min(list.length - 1, Math.max(0, to)); s = 0; over = false;
  if (body.dataset.room !== list[i].room) {
    for (const r of document.querySelectorAll('.rooms i')) r.classList.toggle('was', r.classList.contains('r-' + body.dataset.room));
    const band = $('.rooms .band');
    band.replaceWith(band.cloneNode());                                // cloné : son animation repart de zéro
    body.dataset.room = list[i].room;
  }
  body.toggleAttribute('data-last', whole && i === list.length - 1);
  $('#prev').disabled = i === 0;
  $('#say').textContent = sayScene(list[i].id, D);
  [...bars.children].forEach((b, k) => b.style.setProperty('--p', k < i ? 1 : 0));
  $('.rooms').dataset.fx = body.dataset.fx = back ? 'back' : list[i].fx;
  show(list[i].id, back);
  paintButtons();
}
let moving = false;
/** Suivant ; après la dernière scène, l'année recommence. */
async function step(d) {
  if (moving) return;
  moving = true;
  try { await go(d > 0 && whole && i === list.length - 1 ? 0 : i + d); } finally { moving = false; }
}
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - last) / 1000);     // un onglet qui revient ne saute pas de scène
  last = now;
  avatar.paint(now);
  decor?.frame(dt, music.levels());
  const lv = music.levels();
  $('#sound').querySelectorAll('.eq i').forEach((e, k) => e.style.setProperty('--e', (0.18 + lv[k] * 0.82).toFixed(2)));
  if (!REDUCED_MOTION) {
    $('.beat').style.opacity = (lv[0] * lv[0] * 0.5).toFixed(3);
    lean(dt);
  }
  if (paused || held || moving || REDUCED_MOTION) return;
  s += dt;
  bars.children[i]?.style.setProperty('--p', Math.min(1, s / list[i].dur));
  if (s < list[i].dur) return;
  // On attend le prochain temps fort : la scène tombe avec la musique. Au plus une seconde.
  if (s < list[i].dur + 1.2 && music.toBeat() > dt * 1.5) return;
  if (whole && i === list.length - 1) { if (!over) { over = true; paintButtons(); } } else step(1);
}
/** La scène suit la souris, avec un temps de retard : les items s'inclinent, l'avatar tourne. */
const aim = { x: 0, y: 0 }, tilt = { x: 0, y: 0 };
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { aim.x = e.clientX / innerWidth * 2 - 1; aim.y = e.clientY / innerHeight * 2 - 1; } tip(e); });
document.documentElement.addEventListener('pointerleave', () => { aim.x = aim.y = 0; tip(); });
function lean(dt) {
  const k = 1 - Math.exp(-dt * 6), dx = (aim.x - tilt.x) * k, dy = (aim.y - tilt.y) * k;
  if (Math.abs(dx) + Math.abs(dy) < 0.0004) return;
  tilt.x += dx; tilt.y += dy;
  const el = stage.lastElementChild;
  el?.style.setProperty('--mx', tilt.x.toFixed(3)); el?.style.setProperty('--my', tilt.y.toFixed(3));
}
/** Un mois ou un jour sous la souris : son compte. */
function tip(e) {
  const on = e && document.elementsFromPoint(e.clientX, e.clientY).find(x => x.dataset?.tip), b = $('#tip');
  b.classList.toggle('on', !!on);
  if (!on) return;
  const r = on.getBoundingClientRect();
  b.textContent = on.dataset.tip;
  b.style.left = `${Math.min(innerWidth - 90, Math.max(90, r.x + r.width / 2))}px`; b.style.top = `${Math.max(90, r.y)}px`;
}
let frozen = false;
/** Fige l'écran affiché. Celui qu'on ouvre pendant la pause entre normalement, sinon il resterait à moitié invisible. */
function freeze() {
  const on = paused || held;
  if (on === frozen) return;
  frozen = on;
  for (const el of stage.querySelectorAll('.scene:not(.out)')) el.classList.toggle('still', on);
  body.classList.toggle('paused', on); music.behind(on);
}
function pause(on) { paused = on; freeze(); paintButtons(); }
const again = () => { paused = false; freeze(); go(0); };
const toggle = () => (over ? again() : pause(!paused));

function paintButtons() {
  // Une icône n'est remplacée que si elle change : son petit rebond ne joue qu'à ce moment-là.
  const set = (id, icon, label) => { const b = $(id); if (b.dataset.icon !== icon) { b.dataset.icon = icon; b.innerHTML = ic(icon); } b.setAttribute('aria-label', label); };
  if (over) set('#play', 'refresh', t('Revoir depuis le début'));
  else set('#play', paused ? 'play' : 'pause', paused ? t('Reprendre (Espace)') : t('Pause (Espace)'));
  $('#track').innerHTML = `<b>${music.track + 1}</b>`;
  $('#sound').setAttribute('aria-label', music.muted ? t('Mettre le son (M)') : t('Couper le son (M)'));
  const on = D ? D.show : pref.get('names', '1') === '1';
  set('#names', on ? 'eye' : 'eye-off', on ? t('Cacher les pseudos et ton avatar') : t('Montrer les pseudos et ton avatar'));
}

/* ---------------------------------- partager --------------------------------- */
let toastAt = 0;
function toast(text) {
  $('#toast').textContent = text; $('#toast').classList.add('on');
  clearTimeout(toastAt);
  toastAt = setTimeout(() => $('#toast').classList.remove('on'), 3200);
}
const loadImg = (src) => new Promise((ok) => {
  if (!src) return ok(null);
  const im = Object.assign(new Image(), { crossOrigin: 'anonymous', onload: () => ok(im), onerror: () => ok(null), src });   // sans crossOrigin, la toile refuse l'export
  return undefined;
});
const card = async () => {
  const c = drawCard(D, await loadImg(D.me.img), await loadImg('../icons/icon128.png'));
  return new Promise((ok, ko) => c.toBlob(b => (b ? ok(b) : ko(new Error('png'))), 'image/png'));
};
const ACT = {
  // Un autre des titres gagnés : gardé, et repris sur la carte.
  title: (b) => {
    D.style = D.styles[(D.styles.findIndex(x => x.id === D.style.id) + 1) % D.styles.length];
    pref.set('title', D.style.id);
    const name = styleText(D.style)[0];
    b.querySelector('b').remove(); b.insertAdjacentHTML('afterbegin', `<b>${name}</b>`); b.classList.add('turn');
    b.setAttribute('aria-label', `${t('Changer de style')} : ${name}`);
    toast(styleText(D.style)[1]);
  },
  again,
  copy: (b) => navigator.clipboard.write([new ClipboardItem({ 'image/png': card() })])
    .then(() => { flash(b); toast(t('Image copiée. Colle-la où tu veux.')); }, () => toast(t('La copie a été refusée. Télécharge l’image à la place.'))),
  image: (b) => card().then((blob) => {
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'), { href: url, download: `ronote-${YEAR}.png` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60e3);
    flash(b); toast(t('Image téléchargée.'));
  }, () => toast(t('L’image n’a pas pu être créée.'))),
};
function flash(b) { b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1500); }

/* ---------------------------------- commandes --------------------------------- */
stage.addEventListener('error', (e) => { if (e.target.closest?.('.sl')) e.target.remove(); }, true);   // un tag sans image : son nom
stage.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) ACT[b.dataset.act](b); else if (e.target.closest('[data-tip]')) step(1); });
$('#play').onclick = toggle;
// Un clic de souris ne laisse pas de bouton actif : la flèche suivante l'entourait d'un cadre bleu. Avec Tab, le cadre reste.
addEventListener('click', (e) => { if (e.detail) document.activeElement?.blur(); });
// Une onde là où on appuie.
addEventListener('pointerdown', (e) => {
  if (REDUCED_MOTION || body.dataset.step !== 'play') return;
  const o = Object.assign(document.createElement('i'), { className: 'wave' });
  o.style.left = `${e.clientX}px`; o.style.top = `${e.clientY}px`;
  body.append(o);
  o.onanimationend = () => o.remove();
});
$('#sound').onclick = () => { music.mute(!music.muted); pref.set('mute', music.muted ? '1' : ''); paintButtons(); };
$('#track').onclick = () => { if (music.muted) music.mute(false); pref.set('track', music.next()); paintButtons(); };
$('#names').onclick = () => { D.show = !D.show; pref.set('names', D.show ? '1' : '0'); go(i); };
$('#close').onclick = () => close();
// Appui long : tout se fige, et le relâcher ne change pas de scène.
let downAt = 0;
for (const [id, d] of [['#prev', -1], ['#next', 1]]) {
  $(id).addEventListener('pointerdown', () => { downAt = performance.now(); held = true; setTimeout(() => { if (held) freeze(); }, 250); });
  $(id).addEventListener('click', (e) => { if (e.detail === 0 || performance.now() - downAt < 300) step(d); });
}
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { if (held) { held = false; freeze(); } });
// Le navigateur peut refuser le son tant qu'on n'a touché à rien : il part alors au premier geste.
for (const ev of ['pointerup', 'keyup']) addEventListener(ev, () => { if (body.dataset.step === 'play' && music.blocked) music.start(); });
document.addEventListener('visibilitychange', () => music.hide(document.hidden));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return close();
  if (body.dataset.step !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return undefined;
  const k = e.key.toLowerCase();
  if (k === 'arrowright') step(1);
  else if (k === 'arrowleft') step(-1);
  else if (k === ' ' && !e.target.closest?.('button')) { e.preventDefault(); toggle(); }
  else if (k === 'm') $('#sound').click();
  else if (k === 'n') $('#track').click();
  return undefined;
});

boot();
