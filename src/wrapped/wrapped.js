/**
 * MON ANNÉE : LA PAGE
 *
 * Elle fait lire l'année au service worker, un pas à la fois (background/wrapped.js), puis joue les scènes
 * (scenes.js) comme des stories : clic, flèches, Espace, appui long pour figer. La vidéo repasse par les mêmes scènes.
 */
import { t } from '../common/i18n.js';
import { $, ask, applyLang, REDUCED_MOTION } from '../common/ui.js';
import { ic, fillIcons } from '../common/icons.js';
import { sleep, yearOf } from '../common/utils.js';
import { getSettings } from '../common/state.js';
import { videoConfig, audioConfig, encodeVideo, encodeAudio } from '../flex/encode.js';
import { W, H, render, playlist, total, sayScene } from './scenes.js';

const SOUND = new URL('../assets/flex/sounds/slowed.mp3', import.meta.url).href, VOL = 0.5;
const YEAR = yearOf();
const view = $('#view'), stage = $('#stage'), bars = $('#bars');
const pref = { get: (k, or) => { try { return localStorage.getItem('wrapped:' + k) ?? or; } catch { return or; } }, set: (k, v) => { try { localStorage.setItem('wrapped:' + k, v); } catch { /* préférence d'affichage */ } } };

let D = null, list = [], i = 0, s = 0, paused = false, held = false, busy = false, last = 0, skipped = false;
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
  $('#c-year').textContent = YEAR;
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
  $('#c-lead').textContent = t('C’est prêt.');
  $('#c-gauge').hidden = true;
  $('#start').hidden = false;
  $('#start').focus({ preventScroll: true });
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
  stage.dataset.theme = list[i].theme;
  $('#say').textContent = sayScene(list[i], D);
  [...bars.children].forEach((b, k) => b.style.setProperty('--p', k < i ? 1 : 0));
  draw();
}
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - last) / 1000);     // un onglet qui revient ne saute pas de scène
  last = now;
  if (paused || held || busy || REDUCED_MOTION) return;
  s += dt;
  if (s >= list[i].dur && i < list.length - 1) return go(i + 1, s - list[i].dur);
  bars.children[i].style.setProperty('--p', Math.min(1, s / list[i].dur));
  draw();
}
function start() {
  document.body.dataset.step = 'play';
  paused = false;
  music.currentTime = 0;
  if (!music.muted) music.play().catch(() => {});
  go(0);
  last = performance.now();
  requestAnimationFrame(tick);
}
function pause(on) {
  paused = on;
  if (on || busy) music.pause(); else if (!music.muted) music.play().catch(() => {});
  paintButtons();
}
/** Suivant ; après la dernière scène, l'année recommence. */
const step = (d) => { if (!busy) go(d > 0 && i === list.length - 1 ? 0 : i + d); };

function paintButtons() {
  const set = (id, icon, label) => { const b = $(id); b.innerHTML = ic(icon); b.title = label; b.setAttribute('aria-label', label); };
  set('#play', paused ? 'play' : 'pause', paused ? t('Reprendre (Espace)') : t('Pause (Espace)'));
  set('#sound', 'volume', music.muted ? t('Mettre le son (M)') : t('Couper le son (M)'));
  $('#sound').style.opacity = music.muted ? 0.45 : 1;
  const show = D ? D.show : pref.get('names', '1') === '1';
  set('#names', show ? 'eye' : 'eye-off', show ? t('Cacher les pseudos et ton avatar') : t('Montrer les pseudos et ton avatar'));
}

/* ---------------------------------- partager --------------------------------- */
let toastAt = 0;
function toast(text, ms = 3200) {
  $('#toast').textContent = text; $('#toast').classList.add('on');
  clearTimeout(toastAt);
  if (ms) toastAt = setTimeout(() => $('#toast').classList.remove('on'), ms);
}
function save(blob, ext) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: `ronote-${YEAR}${ext === 'png' ? '-' + list[i].id : ''}.${ext}` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60e3);
}
/** La scène affichée, finie, en pleine taille. */
const shot = () => new Promise((ok, ko) => {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  render(c, list, i, 0, D, true);
  c.toBlob(b => (b ? ok(b) : ko(new Error('png'))), 'image/png');
});

const FPS = 60, LIMIT = 9.5e6;                       // octets : Discord accepte 10 Mo sans Nitro
async function video() {
  if (busy) { busy = 'stop'; return; }
  busy = true; pause(paused);
  const lock = [...document.querySelectorAll('.tools button:not(#video)')], b = $('#video'), label = b.innerHTML;
  lock.forEach(x => { x.disabled = true; });
  try {
    const secs = total(list), withSound = !music.muted, aCfg = withSound ? await audioConfig(128e3) : null;
    const cfg = await videoConfig({ w: W, h: H }, FPS, Math.floor(LIMIT * 8 / secs - (aCfg ? 128e3 : 0)));
    if (!cfg) return toast(t('Ce navigateur ne sait pas fabriquer la vidéo. Les images, si.'), 5000);
    toast(t('Je fabrique la vidéo. Reste sur cet onglet.'), 0);
    let audio = null;
    if (aCfg) {
      const raw = await (await fetch(SOUND)).arrayBuffer();
      audio = await encodeAudio(aCfg, await new OfflineAudioContext(2, 1, 48000).decodeAudioData(raw), 0, secs * 1000, VOL);
    }
    const blob = await encodeVideo(cfg, audio, { dur: secs * 1000, fps: FPS,
      draw(out, ms) {
        const at = ms / 1000;
        let k = list.length - 1;
        while (k && list[k].at > at + 1e-6) k--;
        render(out, list, k, Math.max(0, at - list[k].at), D);
      },
      step(n, all) {
        if (busy === 'stop') throw Object.assign(new Error('stop'), { stop: true });
        if (n % 20 === 0) b.innerHTML = `${ic('x')}<span>${Math.round(n / all * 100)} %</span>`;
      } });
    save(blob, 'mp4');
    toast(withSound && !aCfg ? t('Vidéo téléchargée, sans le son : ce navigateur ne sait pas l’ajouter.') : t('Vidéo téléchargée ({n} Mo).', { n: (blob.size / 1e6).toFixed(1) }), 4500);
  } catch (e) {
    toast(e.stop ? t('Vidéo annulée.') : t('La vidéo n’a pas pu être fabriquée.'));
  } finally {
    busy = false; b.innerHTML = label; lock.forEach(x => { x.disabled = false; });
    last = performance.now();
    pause(paused);
  }
}

/* ---------------------------------- commandes --------------------------------- */
$('#start').onclick = start;
$('#skip').onclick = () => { skipped = true; $('#skip').hidden = true; };
$('#play').onclick = () => pause(!paused);
$('#sound').onclick = () => { music.muted = !music.muted; pref.set('mute', music.muted ? '1' : ''); pause(paused); };
$('#names').onclick = () => { D.show = !D.show; pref.set('names', D.show ? '1' : '0'); paintButtons(); draw(); };
$('#image').onclick = () => shot().then(b => { save(b, 'png'); toast(t('Image téléchargée.')); }, () => toast(t('L’image n’a pas pu être créée.')));
$('#copy').onclick = () => navigator.clipboard.write([new ClipboardItem({ 'image/png': shot() })])
  .then(() => toast(t('Image copiée. Colle-la où tu veux.')), () => toast(t('La copie a été refusée. Télécharge l’image à la place.')));
$('#video').onclick = video;
$('#close').onclick = () => close();

// Appui long : l'image se fige, et le relâcher ne change pas de scène.
let downAt = 0;
for (const [id, d] of [['#prev', -1], ['#next', 1]]) {
  const b = $(id);
  b.addEventListener('pointerdown', () => { downAt = performance.now(); held = true; });
  b.addEventListener('click', (e) => { if (e.detail === 0 || performance.now() - downAt < 300) step(d); });
}
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { held = false; });
document.addEventListener('visibilitychange', () => { if (list.length && document.body.dataset.step === 'play') document.hidden ? music.pause() : pause(paused); });
addEventListener('resize', () => { if (document.body.dataset.step === 'play' && !busy) draw(); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (busy) busy = 'stop'; else close(); return; }
  if (document.body.dataset.step !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === ' ' && !busy) { e.preventDefault(); pause(!paused); }
  else if (e.key.toLowerCase() === 'm' && !busy) $('#sound').click();
});

boot();
