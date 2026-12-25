/**
 * MON ANNÉE : LE DÉCOR DE NOËL
 *
 * Jusqu'à l'Épiphanie : de la neige qui tombe et s'écarte de la souris, une couche qui fond en haut de l'écran, sur les
 * boutons et sur les barres, une congère qui monte à mesure que l'année défile, une guirlande au début et à la fin.
 */
import { clamp } from '../common/utils.js';

/** Une couche de neige qui fond : un bord droit en haut, des coulures arrondies en bas, de tailles inégales. */
export function melt(w, h, seed = 1) {
  let x = 0, r = seed * 7919 % 2147483647 || 1;
  const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, base = h * 0.34;
  let d = `M0 0H${w.toFixed(1)}V${base.toFixed(1)}`;
  const runs = [];
  while (x < w) { const s = Math.min(w - x, h * (0.45 + rnd() * 0.75)); runs.push([s, rnd() < 0.3 ? h * (0.72 + rnd() * 0.28) : base + h * rnd() * 0.26]); x += s; }
  x = w;
  // De droite à gauche : chaque coulure descend puis remonte, le creux entre deux est arrondi aussi.
  for (const [s, y] of runs) {
    const a = s * 0.32;
    d += `C${(x - a * 0.4).toFixed(1)} ${base.toFixed(1)} ${(x - a * 0.5).toFixed(1)} ${y.toFixed(1)} ${(x - s / 2).toFixed(1)} ${y.toFixed(1)}S${(x - s + a * 0.4).toFixed(1)} ${base.toFixed(1)} ${Math.max(0, x - s).toFixed(1)} ${base.toFixed(1)}`;
    x -= s;
  }
  return d + 'Z';
}
/** Pose une couche de neige en haut d'un élément. */
export function cap(el, h, seed) {
  const w = el.offsetWidth;
  if (w < 4) return;
  el.querySelector(':scope > .snow')?.remove();
  el.insertAdjacentHTML('beforeend', `<svg class="snow" aria-hidden="true" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${melt(w, h, seed)}"/></svg>`);
}

const BULBS = 22;
/** `still` : mouvements réduits, le décor reste mais rien ne bouge. */
export function noel(still) {
  const root = Object.assign(document.createElement('div'), { className: 'noel' });
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = '<canvas></canvas><div class="wire"></div><div class="top"></div><svg class="drift" viewBox="0 0 400 40" preserveAspectRatio="none"><path d="M0 18Q60 2 130 12T270 8T400 16V40H0z"/><path d="M0 28Q90 12 190 24T400 20V40H0z"/></svg>';
  document.querySelector('.rooms').after(root);
  document.body.style.setProperty('--melt', `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 270 60" preserveAspectRatio="none"><path fill="#fff" d="${melt(270, 60, 9)}"/></svg>`)}")`);
  const cv = root.querySelector('canvas'), g = cv.getContext('2d'), wire = root.querySelector('.wire');
  let W = 0, H = 0, flakes = [], mouse = { x: -999, y: -999 }, lit = [];
  const born = (y = -10) => { const z = Math.random(); return { x: Math.random() * W, y, z, r: 1 + z * z * 4.2, v: 22 + z * 60, p: Math.random() * 7, dx: 0 }; };
  function size() {
    const k = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    Object.assign(cv, { width: W * k, height: H * k });
    g.setTransform(k, 0, 0, k, 0, 0);
    flakes = Array.from({ length: Math.round(clamp(W * H / 13000, 40, 130)) }, () => born(Math.random() * H));
    cap(root.querySelector('.top'), 34, 5);
    // Quatre courbes de fil, les ampoules dessus.
    const n = 4, y = (u) => 26 + 4 * 30 * u * (1 - u);
    wire.innerHTML = `<svg width="${W}" height="80"><path d="${Array.from({ length: n }, (_, i) => `M${W * i / n} 26Q${W * (i + 0.5) / n} 86 ${W * (i + 1) / n} 26`).join('')}"/></svg>${Array.from({ length: BULBS }, (_, i) => { const x = (i + 0.5) / BULBS; return `<i style="left:${(x * 100).toFixed(2)}%;top:${y(x * n % 1).toFixed(1)}px"></i>`; }).join('')}`;
    lit = [...wire.querySelectorAll('i')];
    if (still) paint(0);
  }
  function paint(dt) {
    g.clearRect(0, 0, W, H);
    const dark = document.body.dataset.room !== 'white';
    for (const f of flakes) {
      f.y += f.v * dt; f.p += dt;
      const ex = f.x - mouse.x, ey = f.y - mouse.y, d2 = ex * ex + ey * ey;
      if (d2 < 14400) f.dx += ex / (Math.sqrt(d2) + 1) * 260 * dt;     // la souris écarte les flocons
      f.dx *= Math.exp(-dt * 2.2);
      f.x += (Math.sin(f.p * 0.9) * 9 + f.dx) * dt;
      if (f.y > H + 8) Object.assign(f, born());
      if (f.x < -10) f.x = W + 8; else if (f.x > W + 10) f.x = -8;
      g.globalAlpha = (0.35 + f.z * 0.6) * (dark ? 0.85 : 0.75);
      g.fillStyle = dark ? '#fff' : '#a9bbdb';                         // sur blanc, un flocon blanc ne se verrait pas
      g.beginPath(); g.arc(f.x, f.y, f.r, 0, 7); g.fill();
    }
  }
  size();
  addEventListener('resize', size);
  addEventListener('pointermove', (e) => { mouse = { x: e.clientX, y: e.clientY }; });
  return {
    /** `lv` : les niveaux de la musique, les ampoules battent avec. */
    frame(dt, lv) {
      if (still) return;
      paint(dt);
      if (wire.classList.contains('on')) lit.forEach((b, i) => { b.style.opacity = (0.45 + 0.55 * lv[i % 4]).toFixed(2); });
    },
    /** Une scène arrive : `k`, où on en est de l'année (0 à 1). */
    scene(el, id, k) {
      wire.classList.toggle('on', id === 'intro' || id === 'final');
      root.style.setProperty('--k', k.toFixed(3));
      requestAnimationFrame(() => {
        el.querySelectorAll('.ac button').forEach((b, i) => cap(b, 18, i + 3));
        el.querySelectorAll('.mo i').forEach((b, i) => { if (b.offsetHeight > 14) cap(b, Math.min(18, b.offsetWidth * 0.4), i + 11); });
      });
    }
  };
}
