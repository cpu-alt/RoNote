/**
 * MON ANNÉE : LA PAGE
 *
 * Elle fait lire l'année au service worker, un pas à la fois (background/wrapped.js), puis joue les scènes
 * (scenes.js) comme des stories, dès que tout est lu : clic, flèches, Espace, appui long pour figer.
 */
import { t } from '../common/i18n.js';
import { $, ask, applyLang, REDUCED_MOTION } from '../common/ui.js';
import { ic, fillIcons } from '../common/icons.js';
import { sleep, yearOf } from '../common/utils.js';
import { getSettings } from '../common/state.js';
import { W, H, render, playlist, sayScene } from './scenes.js';

const SOUND = new URL('../assets/flex/sounds/slowed.mp3', import.meta.url).href, VOL = 0.5;
const YEAR = yearOf();
const view = $('#view'), stage = $('#stage'), bars = $('#bars');
const pref = { get: (k, or) => { try { return localStorage.getItem('wrapped:' + k) ?? or; } catch { return or; } }, set: (k, v) => { try { localStorage.setItem('wrapped:' + k, v); } catch { /* préférence d'affichage */ } } };

let D = null, list = [], i = 0, s = 0, paused = false, held = false, last = 0, skipped = false;
const music = Object.assign(new Audio(SOUND), { loop: true, volume: VOL, muted: pref.get('mute', '') === '1' });

/* ---------------------------------- lecture de l'année --------------------------------- */
const MSG = {
  rate: () => t('Roblox demande une pause. Ça reprend tout seul.'),
  network: () => t('Roblox ne répond pas. Nouvel essai dans un instant.'),
};
const WHOLE = new Intl.NumberFormat();

async function collect() {
  let r = await ask({ type: 'ronote:wrapped', year: YEAR, fresh: true }), silent = 0;
  while (!skipped) {
    if (!r) { if (++silent > 5) return 'network'; await sleep(3000); }
    else {
      silent = 0;
      if (r.error === 'auth') return 'auth';
      const part = r.total ? r.read / r.total : 0;
      $('#c-gauge').style.setProperty('--p', r.listed ? part : 0);
      $('#c-gauge').setAttribute('aria-valuenow', Math.round(part * 100));
      if (r.listed && r.read === r.total) return '';
      const mins = Math.ceil((r.total - r.read) / 50);
      $('#c-note').textContent = MSG[r.error]?.() || (!r.listed ? t('{n} trades trouvés', { n: WHOLE.format(r.total) })
        : t('{a} trades lus sur {b}, encore {m} min environ. Tu peux fermer : la suite reprendra ici.', { a: WHOLE.format(r.read), b: WHOLE.format(r.total), m: mins }));
      $('#skip').hidden = !(r.listed && mins > 1);
      for (let w = r.wait; w > 0 && !skipped; w--) await sleep(1000);
    }
    if (!skipped) r = await ask({ type: 'ronote:wrapped', year: YEAR });
  }
  return '';
}

const loadImg = (src) => new Promise((res) => {
  if (!src) return res(null);
  const im = new Image();
  im.crossOrigin = 'anonymous';                      // sans quoi la toile refuserait l'export
  im.onload = () => res(im); im.onerror = () => res(null); im.src = src;
  setTimeout(() => res(null), 12e3);
});

async function boot() {
  const set = await getSettings();
  if (!applyLang(set.lang)) return;
  document.title = `${t('Mon année')} · RoNote`;
  fillIcons(document);
  $('#c-year').innerHTML = [...String(YEAR)].map((c, k) => `<span style="--n:${k}">${c}</span>`).join('');
  paintButtons();
  const why = await collect();
  if (why) return stuck(why === 'auth' ? t('Connecte-toi à Roblox, puis rouvre cette page.') : t('RoNote ne répond pas. Recharge la page.'));
  $('#skip').hidden = true;
  $('#c-note').textContent = '';
  D = await ask({ type: 'ronote:wrapped-data', year: YEAR });
  if (!D || D.error) return stuck(t('RoNote ne répond pas. Recharge la page.'));
  if (!D.trades && !D.account) return stuck(t('Aucun trade terminé en {y} pour l’instant.', { y: YEAR }));
  D.show = pref.get('names', '1') === '1';
  const urls = [...new Set([D.me.img, D.star?.img, D.gone?.img, ...(D.best ? [...D.best.give, ...D.best.get].map(x => x.img) : []), ...D.top.map(x => x.img)].filter(Boolean))];
  const [imgs, logo] = await Promise.all([Promise.all(urls.map(loadImg)), loadImg('../icons/icon128.png'), document.fonts.load('900 40px Onest').catch(() => {})]);
  D.images = new Map(urls.map((u, k) => [u, imgs[k]]));
  D.logo = logo;
  list = playlist(D);
  bars.innerHTML = list.map(() => '<i></i>').join('');
  // Rien à cliquer : ça part tout seul, une fois l'onglet sous les yeux.
  if (document.hidden) await new Promise(ok => document.addEventListener('visibilitychange', ok, { once: true }));
  document.body.dataset.step = 'leave';              // les textes de l'attente s'effacent, le même bleu reste
  if (!REDUCED_MOTION) await sleep(380);
  start();
}
function stuck(text) {
  $('#c-lead').textContent = text; $('#c-note').textContent = '';
  $('#c-gauge').hidden = $('#skip').hidden = true;
}

/* ---------------------------------- la lecture --------------------------------- */
function size() {
  const w = Math.min(W, Math.round(stage.clientWidth * Math.min(2, devicePixelRatio || 1))), h = Math.round(w * H / W);
  if (view.width !== w || view.height !== h) Object.assign(view, { width: w, height: h });
}
function draw() {
  size();
  render(view, list, i, s, D, REDUCED_MOTION);
}
function go(to, from = 0) {
  i = Math.min(list.length - 1, Math.max(0, to)); s = from;
  stage.dataset.theme = document.body.dataset.theme = list[i].theme;
  $('#prev').disabled = i === 0;
  ended(false);
  $('#say').textContent = sayScene(list[i], D);
  [...bars.children].forEach((b, k) => b.style.setProperty('--p', k < i ? 1 : 0));
  draw();
}
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - last) / 1000);     // un onglet qui revient ne saute pas de scène
  last = now;
  if (paused || held || REDUCED_MOTION) return;
  s += dt;
  if (s >= list[i].dur && i < list.length - 1) return go(i + 1, s - list[i].dur);
  if (s >= list[i].dur) ended(true);
  bars.children[i].style.setProperty('--p', Math.min(1, s / list[i].dur));
  draw();
}
/** Le dernier écran est fini : le bouton pause propose de rejouer. */
let over = false;
function ended(on) { if (over !== on) { over = on; paintButtons(); } }
function start() {
  document.body.dataset.step = 'play';
  paused = false;
  sound();
  go(0);
  last = performance.now();
  requestAnimationFrame(tick);
}
/** Le navigateur peut refuser le son tant qu'on n'a touché à rien : il part alors au premier geste. */
const sound = () => { if (paused || music.muted || document.hidden) music.pause(); else music.play().catch(() => {}); };
function pause(on) {
  paused = on;
  sound();
  paintButtons();
}
/** Suivant ; après la dernière scène, l'année recommence. */
const step = (d) => go(d > 0 && i === list.length - 1 ? 0 : i + d);

function paintButtons() {
  // Une icône n'est remplacée que si elle change : son petit rebond ne joue qu'à ce moment-là.
  const set = (id, icon, label) => { const b = $(id); if (b.dataset.icon !== icon) { b.dataset.icon = icon; b.innerHTML = ic(icon); } b.setAttribute('aria-label', label); };
  if (over) set('#play', 'refresh', t('Revoir depuis le début'));
  else set('#play', paused ? 'play' : 'pause', paused ? t('Reprendre (Espace)') : t('Pause (Espace)'));
  $('#sound').setAttribute('aria-label', music.muted ? t('Mettre le son (M)') : t('Couper le son (M)'));
  const show = D ? D.show : pref.get('names', '1') === '1';
  set('#names', show ? 'eye' : 'eye-off', show ? t('Cacher les pseudos et ton avatar') : t('Montrer les pseudos et ton avatar'));
}

/* ---------------------------------- partager --------------------------------- */
let toastAt = 0;
function toast(text) {
  $('#toast').textContent = text; $('#toast').classList.add('on');
  clearTimeout(toastAt);
  toastAt = setTimeout(() => $('#toast').classList.remove('on'), 3200);
}
/** L'icône devient une coche, puis revient. */
function done(id, icon) {
  const b = $(id);
  b.innerHTML = ic('check'); b.classList.add('ok');
  clearTimeout(done[id]);
  done[id] = setTimeout(() => { b.innerHTML = ic(icon); b.classList.remove('ok'); }, 1500);
}
function save(blob) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: `ronote-${YEAR}-${list[i].id}.png` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60e3);
}
/** La scène affichée, finie, en pleine taille. */
const shot = () => new Promise((ok, ko) => {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  render(c, list, i, 0, D, true);
  c.toBlob(b => (b ? ok(b) : ko(new Error('png'))), 'image/png');
});

/* ---------------------------------- commandes --------------------------------- */
$('#skip').onclick = () => { skipped = true; $('#skip').hidden = true; };
const toggle = () => { if (over) { paused = false; sound(); go(0); } else pause(!paused); };
$('#play').onclick = toggle;
$('#sound').onclick = () => { music.muted = !music.muted; pref.set('mute', music.muted ? '1' : ''); pause(paused); };
$('#names').onclick = () => { D.show = !D.show; pref.set('names', D.show ? '1' : '0'); paintButtons(); draw(); };
$('#image').onclick = () => shot().then(b => { save(b); done('#image', 'download'); toast(t('Image téléchargée.')); }, () => toast(t('L’image n’a pas pu être créée.')));
$('#copy').onclick = () => navigator.clipboard.write([new ClipboardItem({ 'image/png': shot() })])
  .then(() => { done('#copy', 'copy'); toast(t('Image copiée. Colle-la où tu veux.')); }, () => toast(t('La copie a été refusée. Télécharge l’image à la place.')));
$('#close').onclick = () => close();

// Appui long : l'image se fige, et le relâcher ne change pas de scène.
let downAt = 0;
for (const [id, d] of [['#prev', -1], ['#next', 1]]) {
  const b = $(id);
  b.addEventListener('pointerdown', () => { downAt = performance.now(); held = true; stage.classList.add('held'); });
  b.addEventListener('click', (e) => { if (e.detail === 0 || performance.now() - downAt < 300) step(d); });
}
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { held = false; stage.classList.remove('held'); });
document.addEventListener('visibilitychange', () => { if (document.body.dataset.step === 'play') sound(); });
for (const ev of ['pointerup', 'keyup']) addEventListener(ev, () => { if (document.body.dataset.step === 'play' && music.paused) sound(); });
addEventListener('resize', () => { if (document.body.dataset.step === 'play') draw(); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { close(); return; }
  if (document.body.dataset.step !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === ' ') { e.preventDefault(); toggle(); }
  else if (e.key.toLowerCase() === 'm') $('#sound').click();
});

for (const ev of ['play', 'pause']) music.addEventListener(ev, () => $('#sound').classList.toggle('on', !music.paused));

boot();
