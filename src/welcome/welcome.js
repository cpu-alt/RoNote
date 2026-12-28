/**
 * ==========================================================================
 *  LA PAGE D'ACCUEIL (ouverte une fois, à l'installation)
 * --------------------------------------------------------------------------
 *  Un merci, puis une courte « vidéo » : une scène en HTML jouée par une ligne
 *  de temps (curseur, clics, menu Extensions, épingle, popup). Pas de fichier
 *  vidéo : nette à toutes les tailles, traduite, et ~0 Ko de plus. Le lecteur a
 *  lecture / pause, une barre de progression, des chapitres et des sous-titres.
 *
 *  Langue : l'anglais par défaut ; le français si l'utilisateur l'a choisi dans
 *  les réglages, ou avec le sélecteur EN / FR (?lang=fr).
 *
 *  Sur Chrome / Edge, `action.getUserSettings` dit si l'icône est épinglée :
 *  le lecteur passe au vert et lâche des confettis au moment où c'est fait.
 *  Firefox n'a pas cette API : le guide reste affiché, sans détection.
 *
 *  Économe : l'animation s'arrête quand l'onglet est caché ou la scène hors
 *  de l'écran ; la vérification de l'épingle ne fait aucune requête réseau.
 * ==========================================================================
 */
import { B } from '../common/shim.js';
import { applyLang } from '../common/ui.js';
import { t, LANGS, loadLang } from '../common/i18n.js';
import { fillIcons } from '../common/icons.js';

// Chargée aussi par tools/selftest.html (sans API d'extension ni gabarit) : tout est facultatif.
const scene = document.getElementById('scene');
if (scene) {
  const asked = new URLSearchParams(location.search).get('lang');
  const got = await Promise.resolve(B?.storage?.local?.get('settings')).catch(() => null);
  const saved = got?.settings?.lang;
  const ok = (l) => Object.hasOwn(LANGS, l);
  const lang = ok(asked) ? asked : ok(saved) ? saved : 'en';
  await loadLang(lang);
  applyLang(lang);
  document.title = t('Bienvenue sur RoNote');
  document.querySelectorAll('.lang button').forEach(b => {
    b.classList.toggle('on', b.dataset.l === lang);
    b.addEventListener('click', () => { if (b.dataset.l !== lang) location.search = '?lang=' + b.dataset.l; });
  });
  fillIcons(document);
  player();
  pinWatch();
}

/* ======================= Le lecteur ======================= */
function player() {
  const $ = (id) => document.getElementById(id);
  const win = scene.querySelector('.win'), cursor = $('cursor'), ripple = $('ripple'), cap = $('cap');
  const fill = $('fill'), track = $('track'), time = $('time'), pp = $('pp');
  const D = 11000;                                   // durée d'un tour (ms)
  const CH = [0, 1650, 3100];                        // débuts des chapitres
  const CAPS = [t('Clique sur l’icône Extensions'), t('Clique sur l’épingle à côté de RoNote'),
    t('RoNote est dans ta barre : un clic et tes trades sont là')];
  const CLICKS = [1500, 2950, 4500];

  // Les gestes de la main. Chacun part d'où le précédent s'est arrêté ; `fx`/`fy` : le point visé dans
  // l'élément (jamais pile au centre, comme une vraie main) ; `bend` : la courbure du trajet.
  const START = [0.40, 0.74];                        // en fraction de la fenêtre
  const MOVES = [
    { t0: 250, t1: 1250, at: '#puzzle', fx: .46, fy: .56, bend: .16 },
    { t0: 1750, t1: 2700, at: '#pinb', fx: .55, fy: .48, bend: -.12 },
    { t0: 3250, t1: 4250, at: '#slot', fx: .44, fy: .58, bend: .14 },
    { t0: 4800, t1: 5750, at: '#pop', fx: .34, fy: .30, bend: -.10 },
    { t0: 7400, t1: 8150, at: '#pop', fx: .52, fy: .58, bend: .08 }
  ];

  function point(sel, fx = .5, fy = .5) {
    const w = win.getBoundingClientRect(), r = scene.querySelector(sel).getBoundingClientRect();
    return [r.left - w.left + r.width * fx, r.top - w.top + r.height * fy];
  }
  // Un geste humain : départ vif, longue approche (profil « minimum jerk »), sur un arc léger,
  // qui dépasse à peine la cible puis s'y pose.
  const jerk = (q) => q * q * q * (10 - 15 * q + 6 * q * q);
  function gesture([ax, ay], [bx, by], bend, p) {
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    const over = Math.min(5, len * .025);
    const ox = bx + dx / len * over, oy = by + dy / len * over;
    if (p > .84) {                                    // la petite correction finale
      const e = 1 - Math.pow(1 - (p - .84) / .16, 3);
      return [ox + (bx - ox) * e, oy + (by - oy) * e];
    }
    const s = jerk(Math.pow(p / .84, .85));
    const cx = (ax + ox) / 2 - dy / len * bend * len, cy = (ay + oy) / 2 + dx / len * bend * len;
    const u = 1 - s;
    return [u * u * ax + 2 * u * s * cx + s * s * ox, u * u * ay + 2 * u * s * cy + s * s * oy];
  }
  function cursorAt(ms) {
    const w = win.getBoundingClientRect();
    let cur = [START[0] * w.width, START[1] * w.height];
    for (const m of MOVES) {
      if (ms < m.t0) break;
      const to = point(m.at, m.fx, m.fy);
      if (ms < m.t1) return gesture(cur, to, m.bend, (ms - m.t0) / (m.t1 - m.t0));
      cur = to;
    }
    return cur;
  }

  // L'état de la scène à un instant donné : toujours recalculé, donc la recherche dans la barre marche.
  // Comme dans Chrome : le menu reste ouvert après l'épingle, un clic sur la nouvelle icône le ferme et ouvre le popup.
  let lastS = '', lastPin = null, lastCh = -1;
  function stateAt(ms) {
    const s = ms >= CLICKS[2] ? '3' : ms >= CLICKS[0] ? '1' : '0';
    const pin = ms >= CLICKS[1];
    if (s !== lastS) scene.dataset.s = lastS = s;
    if (pin !== lastPin) { lastPin = pin; if (pin) scene.dataset.pin = ''; else delete scene.dataset.pin; }
    const ch = ms >= CH[2] ? 2 : ms >= CH[1] ? 1 : 0;
    if (ch !== lastCh) {
      const first = lastCh === -1;
      lastCh = ch;
      cap.classList.add('swap');
      setTimeout(() => { cap.textContent = CAPS[ch]; cap.classList.remove('swap'); }, first ? 0 : 180);
      document.querySelectorAll('#chapters li').forEach((li, n) => li.classList.toggle('on', n === ch));
    }
  }
  // Le survol suit la souris (et non l'horloge) : un bouton ne s'allume que quand elle est dessus.
  const HOVER = [['#puzzle', () => true], ['.mrow.ro', () => lastS === '1'], ['#pinb', () => lastS === '1'], ['#slot', () => lastPin]];
  function hoverAt(x, y) {
    const w = win.getBoundingClientRect();
    for (const [sel, live] of HOVER) {
      const el = scene.querySelector(sel), r = el.getBoundingClientRect();
      const on = live() && x >= r.left - w.left && x <= r.right - w.left && y >= r.top - w.top && y <= r.bottom - w.top;
      el.classList.toggle('hov', on);
    }
  }
  function click(x, y) {
    ripple.style.left = x + 'px'; ripple.style.top = y + 'px';
    ripple.classList.remove('go'); void ripple.offsetWidth; ripple.classList.add('go');
  }
  function draw(ms, prev) {
    const [x, y] = cursorAt(ms);
    // La pointe de la flèche est à (3 ; 1,5) px dans l'image de 18 px.
    cursor.style.transform = `translate(${(x - 3).toFixed(1)}px,${(y - 1.5).toFixed(1)}px)`;
    cursor.classList.toggle('down', CLICKS.some(c => ms >= c - 70 && ms < c + 90));
    stateAt(ms);
    hoverAt(x, y);
    if (prev != null && ms > prev && ms - prev < 200) for (const c of CLICKS) if (prev < c && ms >= c) click(x, y);
    // Fondu au début et à la fin du tour : la boucle repart sans que la souris saute.
    win.style.opacity = Math.max(0, Math.min(1, ms / 300, (D - ms) / 450)).toFixed(3);
    const pct = ms / D * 100;
    fill.style.width = pct + '%';
    track.setAttribute('aria-valuenow', Math.round(pct));
    time.textContent = '0:' + String(Math.floor(ms / 1000)).padStart(2, '0');
  }

  // Les repères des chapitres sur la barre.
  $('marks').innerHTML = CH.slice(1).map(c => `<span style="left:${c / D * 100}%"></span>`).join('');

  let pos = 0, running = false, raf = 0, last = 0, visible = true, wanted = true;
  function frame(now) {
    const prev = pos;
    pos += now - last; last = now;
    if (pos >= D) pos = 0;                            // en boucle
    draw(pos, prev);
    raf = requestAnimationFrame(frame);
  }
  // `wanted` : le choix de l'utilisateur ; `running` : ce qui tourne vraiment (visible, onglet au premier plan).
  function sync() {
    const on = wanted && visible && !document.hidden;
    scene.classList.toggle('paused', !wanted);
    pp.innerHTML = `<i data-ic="${wanted ? 'pause' : 'play'}"></i>`;
    pp.setAttribute('aria-label', wanted ? t('Pause') : t('Lecture'));
    fillIcons(pp);
    if (on === running) return;
    running = on;
    if (on) { last = performance.now(); raf = requestAnimationFrame(frame); } else cancelAnimationFrame(raf);
  }
  const toggle = () => { wanted = !wanted; sync(); };
  const seek = (ms) => { pos = Math.max(0, Math.min(D - 1, ms)); draw(pos, null); };

  pp.addEventListener('click', toggle);
  $('bigPlay').addEventListener('click', toggle);
  scene.querySelector('.win').addEventListener('click', toggle);
  document.querySelectorAll('#chapters button').forEach(b => b.addEventListener('click', () => {
    seek(CH[+b.dataset.ch]);
    if (!wanted) toggle();
  }));
  // La barre : clic, glisser, flèches.
  const fromX = (x) => { const r = track.getBoundingClientRect(); seek((x - r.left) / r.width * D); };
  track.addEventListener('pointerdown', e => {
    track.setPointerCapture(e.pointerId); fromX(e.clientX);
    const move = (ev) => fromX(ev.clientX);
    track.addEventListener('pointermove', move);
    track.addEventListener('pointerup', () => track.removeEventListener('pointermove', move), { once: true });
  });
  track.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); seek(pos + (e.key === 'ArrowRight' ? 1000 : -1000)); }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
  });

  // Rien ne tourne quand personne ne regarde.
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(scene);
  document.addEventListener('visibilitychange', sync);
  addEventListener('resize', () => draw(pos, null));

  // `#t=6000` : la scène figée à cet instant (aperçus, captures pour les stores).
  const frozen = Number(/[#&]t=(\d+)/.exec(location.hash)?.[1]);
  if (frozen >= 0 && location.hash) { wanted = false; seek(frozen); }
  else if (matchMedia('(prefers-reduced-motion: reduce)').matches) { wanted = false; seek(6200); }
  else draw(0, null);
  sync();
}

/* ======================= Épinglée ? ======================= */
function pinWatch() {
  const getUserSettings = B?.action?.getUserSettings?.bind(B.action);
  if (!getUserSettings) return;
  const card = document.getElementById('pin'), badge = document.getElementById('pinState');
  let was = null;
  const check = async () => {
    if (document.hidden) return;
    const s = await getUserSettings().catch(() => null);
    const on = !!s?.isOnToolbar;
    if (on === was) return;
    card.classList.toggle('done', on);
    badge.hidden = !on;
    if (on && was === false) confetti();             // épinglée pendant que la page est ouverte
    was = on;
  };
  check();
  setInterval(check, 1000);
  document.addEventListener('visibilitychange', check);
}

/* Une pluie de confettis, 2,5 s, sur un canvas : rien ne reste après. */
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.getElementById('confetti'), ctx = cv.getContext('2d');
  const dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const from = document.getElementById('pinState').getBoundingClientRect();
  const COLORS = ['#a78bfa', '#7dd3fc', '#4ade80', '#f5d27a', '#f472b6', '#ffffff'];
  const bits = Array.from({ length: 140 }, () => ({
    x: from.left + from.width / 2, y: from.top + from.height / 2,
    vx: (Math.random() - .5) * 14, vy: -Math.random() * 13 - 3, r: Math.random() * Math.PI,
    vr: (Math.random() - .5) * .3, w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, c: COLORS[Math.random() * COLORS.length | 0]
  }));
  const end = performance.now() + 2500;
  (function step(now) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const b of bits) {
      b.vy += .35; b.vx *= .99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r);
      ctx.globalAlpha = Math.max(0, Math.min(1, (end - now) / 600));
      ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); ctx.restore();
    }
    if (now < end) requestAnimationFrame(step); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(performance.now());
}
