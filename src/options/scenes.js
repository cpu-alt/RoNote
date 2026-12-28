/**
 * Les tuiles vivantes des thèmes (themes.js, `scene`) : chacune porte déjà sa matière, quel que soit le thème en place.
 * Ici, seulement le mouvement : `--x` et `--y` (-1 à 1) suivent la souris, ou dérivent doucement sans elle ; scenes.css en fait
 * un disque qui s'incline, ou l'angle d'une scène en vraie 3D (`.sc-film`). Rien ne tourne quand les tuiles sont hors de l'écran.
 */

let stop = null;
export function playScenes(box) {
  stop?.();
  const tiles = [...box.querySelectorAll('.live')].map((el, n) => ({ el, n, film: el.querySelector('.sc-film'), x: 0, y: 0, to: null }));
  const kill = new AbortController(), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  function step(now) {
    frame = requestAnimationFrame(step);
    for (const s of tiles) {
      const to = s.to || [Math.sin(now / 2300 + s.n) * .62, Math.sin(now / 3100 + s.n * 2) * .4], pull = s.to ? .14 : .035;
      s.x += (to[0] - s.x) * pull; s.y += (to[1] - s.y) * pull;
      s.el.style.setProperty('--x', s.x.toFixed(4)); s.el.style.setProperty('--y', s.y.toFixed(4));
      if (s.film) {
        const at = Math.min(19.999, Math.max(0, (s.x + 1) * 10));   // 21 angles, de 0 à 20
        s.film.style.setProperty('--f', at.toFixed(3)); s.film.style.setProperty('--i', Math.floor(at));
      }
    }
  }
  for (const s of tiles) {
    s.el.addEventListener('pointermove', (e) => {
      if (calm.matches || e.pointerType === 'touch') return;
      const r = s.el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      s.to = [x / r.width * 2 - 1, y / r.height * 2 - 1];
      s.el.style.setProperty('--px', `${Math.round(x)}px`); s.el.style.setProperty('--py', `${Math.round(y)}px`);
    }, { passive: true, signal: kill.signal });
    s.el.addEventListener('pointerleave', () => { s.to = null; }, { signal: kill.signal });
  }
  const seen = new IntersectionObserver((all) => {
    const on = all.at(-1).isIntersecting;
    box.classList.toggle('playing', on);
    cancelAnimationFrame(frame);
    if (on && !calm.matches) frame = requestAnimationFrame(step);
  });
  seen.observe(box);
  stop = () => { cancelAnimationFrame(frame); seen.disconnect(); kill.abort(); };
}
