/**
 * ==========================================================================
 *  LIQUID GLASS : CE QUE LE CSS NE SAIT PAS FAIRE
 * --------------------------------------------------------------------------
 *  1. La lentille : le bord d'une vitre dévie ce qui passe derrière. Une image
 *     de déplacement (de combien et vers où, pixel par pixel) est calculée à la
 *     taille de l'élément, puis donnée à `backdrop-filter: url(#…)`. Les trois
 *     couleurs sont déviées un peu différemment, comme dans un vrai verre, et
 *     un filet de lumière suit l'arête.
 *  2. La goutte : l'onglet actif du rail est une goutte qui s'étire vers le
 *     suivant puis se rassemble.
 *  3. La lumière suit la souris sur la vitre survolée (`--mx`, `--my`), et le
 *     reflet des boutons tourne vers elle (`--lx`, `--ly`).
 *  4. Le toucher : ce qui se clique gonfle sous la souris, s'écrase à l'appui
 *     et se remet en tremblant. Largeur et hauteur ont chacune leur ressort,
 *     réglés différemment : c'est ce décalage qui fait la goutte.
 *  5. Le choix voyage : dans une rangée d'options, une goutte va de l'ancienne
 *     à la nouvelle ; le bouton d'un interrupteur devient verre en traversant.
 *
 *  Technique de la carte de déplacement : shuding/liquid-glass et
 *  archisvaze/liquid-glass (MIT) ; ressorts du toucher : réglages de
 *  bilalgursen/liquid-glass (MIT). Réécrits ici, sans dépendance.
 *  Chromium seul sait passer un filtre SVG à backdrop-filter : ailleurs la
 *  vitre garde son flou et ses reflets (glass.css).
 * ==========================================================================
 */
const LENSES = '.me, .actions, #rail, .foot, .shell > .side, .saved';
const BEZEL = 16, PULL = 34;            // largeur du bord courbe, déviation au plus fort (px)
const NS = 'http://www.w3.org/2000/svg';
const refracts = !!navigator.userAgentData;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Distance au bord (positive dedans) et direction du bord le plus proche, pour un rectangle arrondi. */
export function edge(x, y, w, h, r) {
  const cx = x - w / 2, cy = y - h / 2, sx = cx < 0 ? -1 : 1, sy = cy < 0 ? -1 : 1;
  const qx = Math.abs(cx) - w / 2 + r, qy = Math.abs(cy) - h / 2 + r;
  if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); return [r - l, sx * qx / l, sy * qy / l]; }
  return qx > qy ? [r - qx, sx, 0] : [r - qy, 0, sy];
}

/** Les deux images du filtre : le déplacement (rouge = x, vert = y, 128 = rien) et le filet de lumière. */
function maps(w, h, r) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
  const move = g.createImageData(w, h), shine = g.createImageData(w, h), b = Math.min(BEZEL, w / 2, h / 2);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const [d, nx, ny] = edge(x + .5, y + .5, w, h, r);
    const k = d >= b ? 0 : (1 - Math.max(0, d) / b) ** 2.2;
    move.data[i] = 128 - 127 * nx * k; move.data[i + 1] = 128 - 127 * ny * k; move.data[i + 2] = 128; move.data[i + 3] = 255;
    // La lumière vient d'en haut à gauche et ressort en bas à droite.
    const lit = Math.abs(nx * -.5 + ny * -.866) ** 1.6, rim = Math.exp(-((d - .6) ** 2) / .5) + .1 * k;
    shine.data[i] = shine.data[i + 1] = shine.data[i + 2] = 255; shine.data[i + 3] = d < 0 ? 0 : 200 * rim * (.08 + .92 * lit);
  }
  return [move, shine].map(im => { g.putImageData(im, 0, 0); return c.toDataURL(); });
}

let svg = null, count = 0;
const lenses = new Map();               // élément -> { filter, size }

function grind(el) {
  const w = el.offsetWidth, h = el.offsetHeight;
  if (w < 24 || h < 24) return;         // caché, ou replié
  const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
  const size = `${w} ${h} ${r}`, lens = lenses.get(el);
  if (lens.size === size) return;
  lens.size = size;
  const [move, shine] = maps(w, h, r), box = `x="0" y="0" width="${w}" height="${h}"`;
  // Une seule couleur gardée par passage : la matrice éteint les deux autres.
  const pass = ['1 0 0 0 0 0 0 0 0 0 0 0 0 0 0', '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0', '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0'].map((m, i) =>
    `<feDisplacementMap in="SourceGraphic" in2="m" scale="${PULL * [1.1, 1, .9][i]}" xChannelSelector="R" yChannelSelector="G"/>
     <feColorMatrix values="${m} 0 0 0 1 0" result="c${i}"/>`).join('');
  // Un identifiant neuf à chaque taille : Chromium garde sinon l'ancien rendu.
  const id = `gl-lens-${++count}`;
  lens.filter?.remove();
  lens.filter = document.createElementNS(NS, 'filter');
  for (const [k, v] of Object.entries({ id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })) lens.filter.setAttribute(k, v);
  lens.filter.innerHTML = `<feImage href="${move}" ${box} preserveAspectRatio="none" result="m"/>${pass}
    <feBlend in="c0" in2="c1" mode="screen" result="rg"/><feBlend in="rg" in2="c2" mode="screen" result="glass"/>
    <feImage href="${shine}" ${box} preserveAspectRatio="none" result="s"/><feComposite in="s" in2="glass" operator="over"/>`;
  svg.append(lens.filter);
  el.style.setProperty('--gl-lens', `url(#${id})`);
}

/* -------------------------------- la goutte ------------------------------- */

let drop = null, spot = null;
function flow() {
  const rail = drop?.parentElement, tab = rail?.querySelector('.tab.active:not([hidden])');
  // Un onglet de Premium replié n'a pas de place à lui : la goutte s'efface.
  const box = tab?.offsetWidth ? tab.getBoundingClientRect() : null, base = rail?.getBoundingClientRect();
  if (!box?.width || !base.width) { if (drop) drop.style.opacity = 0; spot = null; return; }
  // Par le centre : l'onglet touché est gonflé, son coin a bougé, pas son milieu.
  const to = around(box, tab, base.left, base.top - rail.scrollTop);
  if (spot && Object.keys(to).every(k => Math.abs(to[k] - spot[k]) < .5)) return;
  const from = spot;
  spot = to;
  Object.assign(drop.style, px(to), { opacity: 1 });
  if (!from || calm.matches) return;
  drop.animate(stretch(from, to), { duration: 460 });
}

const px = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, `${v}px`]));
const around = (box, el, x = 0, y = 0) => ({ left: box.left + (box.width - el.offsetWidth) / 2 - x, top: box.top + (box.height - el.offsetHeight) / 2 - y, width: el.offsetWidth, height: el.offsetHeight });

/** D'une place à l'autre : la goutte couvre d'abord les deux, amincie, puis se rassemble à l'arrivée. */
function stretch(from, to) {
  const [at, len, side, wide] = Math.abs(to.top - from.top) > Math.abs(to.left - from.left) ? ['top', 'height', 'left', 'width'] : ['left', 'width', 'top', 'height'];
  const a = Math.min(from[at], to[at]), b = Math.max(from[at] + from[len], to[at] + to[len]);
  const thin = Math.min(8, (b - a) / 22);                  // plus le chemin est long, plus la goutte s'amincit
  const mid = { [at]: a, [len]: b - a, [side]: (from[side] + to[side]) / 2 + thin / 2, [wide]: Math.max(18, (from[wide] + to[wide]) / 2 - thin) };
  return [{ ...px(from), easing: 'cubic-bezier(.4, 0, .7, .4)' }, { ...px(mid), offset: .38, easing: 'cubic-bezier(.2, 1.3, .4, 1)' }, px(to)];
}

/** Une rangée où un seul choix est allumé : une goutte claire part de l'ancien et se pose sur `el`. */
function travel(el) {
  const old = [...el.parentElement.children].find(n => n !== el && (n.classList.contains('on') || n.querySelector(':scope > input:checked')));
  if (!old) return;
  const lens = Object.assign(document.createElement('span'), { className: 'gl-lens' });
  lens.setAttribute('aria-hidden', 'true');
  lens.style.borderRadius = getComputedStyle(el.querySelector('span') ?? el).borderRadius;
  document.body.append(lens);              // sur la page : la rangée peut être redessinée par ce clic
  const move = lens.animate(stretch(around(old.getBoundingClientRect(), old), around(el.getBoundingClientRect(), el)), { duration: 420, fill: 'forwards' });
  move.onfinish = () => { lens.animate({ opacity: 0 }, { duration: 140, fill: 'forwards' }).onfinish = () => lens.remove(); };
}

/* -------------------------------- le toucher ------------------------------- */

const TOUCH = 'button:not(.rail-toggle, :disabled), .btn, .join, .tab, .nav a, .seg label';
const PICK = '.w-ranges button, .lchips button, .seg label';
const SWELL = 5, PRESS = -.9;               // px gagnés au survol ; à l'appui, rétrécit d'autant ou presque

/** Un pas de ressort amorti vers `target` (omega : vitesse ; zeta : 1 = sans rebond). Vrai tant qu'il bouge. */
export function spring(s, target, omega, zeta, dt) {
  const d = s.x - target, wd = omega * Math.sqrt(1 - zeta * zeta), b = (s.v + zeta * omega * d) / wd;
  const e = Math.exp(-zeta * omega * dt), cos = Math.cos(wd * dt), sin = Math.sin(wd * dt), x = (d * cos + b * sin) * e;
  s.x = target + x; s.v = e * wd * (b * cos - d * sin) - zeta * omega * x;
  if (Math.abs(x) > .002 || Math.abs(s.v) > .02) return true;
  s.x = target; s.v = 0;
  return false;
}

const touched = new Map();                  // élément -> ses deux ressorts, sa taille, ce qu'on lui fait
let frame = 0, last = 0;
function wobble(now) {
  const dt = Math.min(.032, (now - last) / 1000 || .016);
  last = now; frame = 0;
  for (const [el, s] of touched) {
    const goal = s.down ? PRESS : s.over ? 1 : 0;
    // L'appui est vif et franc, le reste ondule.
    const x = spring(s.w, goal, s.down ? 30 : 17, s.down ? .7 : .42, dt), y = spring(s.h, goal, s.down ? 26 : 12, s.down ? .7 : .34, dt);
    s.moving = x || y;
    if ((!s.moving && !goal) || !el.isConnected) { el.style.removeProperty('scale'); touched.delete(el); continue; }
    el.style.scale = `${(1 + s.w.x * s.kw).toFixed(4)} ${(1 + s.h.x * s.kh).toFixed(4)}`;
  }
  if ([...touched.values()].some(s => s.moving)) frame = requestAnimationFrame(wobble);
}
function touch(el, change) {
  let s = touched.get(el);
  if (!s) {
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return;
    touched.set(el, s = { w: { x: 0, v: 0 }, h: { x: 0, v: 0 }, kw: Math.min(.12, SWELL / w), kh: Math.min(.12, SWELL / h) });
  }
  Object.assign(s, change);
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(wobble); }
}

/* ------------------------------ marche, arrêt ------------------------------ */

let off = null;
export function start() {
  if (off) return;
  const kill = new AbortController(), resized = new ResizeObserver((all) => { for (const e of all) if (lenses.has(e.target)) grind(e.target); flow(); });
  const seen = new MutationObserver(() => { fit(); flow(); });
  svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';

  function fit() {
    if (!refracts) return;
    for (const el of document.querySelectorAll(LENSES)) if (!lenses.has(el)) { lenses.set(el, { size: '' }); resized.observe(el, { box: 'border-box' }); }
  }
  function begin() {
    document.body.append(svg);
    const rail = document.getElementById('rail');
    if (rail) {
      drop = Object.assign(document.createElement('span'), { className: 'gl-drop' });
      drop.setAttribute('aria-hidden', 'true');
      rail.prepend(drop);
      resized.observe(rail);
      seen.observe(rail, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    }
    fit(); flow();
  }
  if (document.body && document.readyState !== 'loading') begin(); else addEventListener('DOMContentLoaded', begin, { once: true, signal: kill.signal });

  const on = (type, run) => document.addEventListener(type, run, { passive: true, capture: true, signal: kill.signal });
  const hit = (e) => (calm.matches ? null : e.target.closest?.(TOUCH));
  on('pointerover', (e) => { const el = hit(e); if (el && e.pointerType !== 'touch' && !el.contains(e.relatedTarget)) touch(el, { over: true }); });
  on('pointerout', (e) => {
    const el = hit(e);
    if (!el || el.contains(e.relatedTarget)) return;
    if (touched.has(el)) touch(el, { over: false, down: false });
    el.style.removeProperty('--lx'); el.style.removeProperty('--ly');
  });
  on('pointerdown', (e) => { const el = hit(e); if (el && !e.button) touch(el, { down: true }); });
  for (const type of ['pointerup', 'pointercancel', 'dragstart']) on(type, () => { for (const [el, s] of touched) if (s.down) touch(el, { down: false }); });
  // Le clic qu'une étiquette renvoie à son champ est ignoré : à ce moment-là, l'ancien choix est déjà éteint.
  on('click', (e) => { const el = e.target.nodeName === 'INPUT' || calm.matches ? null : e.target.closest?.(PICK); if (el) travel(el); });
  on('change', (e) => { if (!calm.matches && e.target.matches?.('.row.switch > input[type=checkbox], .switch-only > input[type=checkbox]')) e.target.classList.add('gl-cross'); });
  on('animationend', (e) => { if (e.animationName === 'gl-cross') e.target.classList.remove('gl-cross'); });

  let lit = null;
  document.addEventListener('pointermove', (e) => {
    if (calm.matches || e.pointerType === 'touch') return;
    const bead = e.target.closest?.(TOUCH);
    if (bead) {
      const r = bead.getBoundingClientRect(), side = (v) => Math.max(-1.3, Math.min(1.3, v * 2.6)).toFixed(2);
      bead.style.setProperty('--lx', side((r.left + r.width / 2 - e.clientX) / r.width)); bead.style.setProperty('--ly', side((r.top + r.height / 2 - e.clientY) / r.height));
    }
    const el = e.target.closest?.('.gl-lit, .me, .actions, #rail, .foot, .tc, .panel, .w-hero, .h-news, .ph-card, .zoom-card, .hero, .group, .side, .theme');
    if (lit && lit !== el) { lit.style.removeProperty('--mx'); lit.style.removeProperty('--my'); }
    lit = el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${Math.round(e.clientX - r.left)}px`); el.style.setProperty('--my', `${Math.round(e.clientY - r.top)}px`);
  }, { passive: true, signal: kill.signal });

  off = () => {
    kill.abort(); resized.disconnect(); seen.disconnect();
    for (const el of lenses.keys()) el.style.removeProperty('--gl-lens');
    for (const el of touched.keys()) el.style.removeProperty('scale');
    cancelAnimationFrame(frame); frame = 0; touched.clear();
    lenses.clear(); svg.remove(); drop?.remove(); drop = spot = null;
  };
}
export function stop() { off?.(); off = null; }
