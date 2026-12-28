/**
 * Le thème Neko : la tête du chat qui saute d'un onglet à l'autre est la goutte de glass.js ;
 * ici, les oreilles de chaque photo (ears.js), la patte qui se pose où l'on clique, et trois cœurs qui s'envolent.
 */
import { start as drop, stop as undrop } from './glass.js';
import './ears.js';

const HEAD = '.me-av, .av-ring, .h-user-av, .pf-avw, .fd-av';
const dress = (e) => { const el = e.target.tagName === 'IMG' && e.target.closest(HEAD); if (el) rnEars.dress(el); };

const calm = matchMedia('(prefers-reduced-motion: reduce)');
let kill = null, left = false;
export function start() {
  if (kill) return;
  drop();
  kill = new AbortController();
  document.addEventListener('load', dress, { capture: true, signal: kill.signal });
  document.querySelectorAll(HEAD).forEach(rnEars.dress);
  document.addEventListener('pointerdown', (e) => {
    if (calm.matches || e.button) return;
    const paw = Object.assign(document.createElement('i'), { className: 'nk-paw' });
    paw.style.cssText = `left:${e.clientX}px;top:${e.clientY}px`;
    document.body.append(paw);
    left = !left;                                                 // une patte gauche, une patte droite
    const rotate = `${left ? -16 : 16}deg`;
    paw.animate([{ scale: .4, opacity: 0, rotate }, { scale: 1.1, opacity: .85, rotate, offset: .22 }, { scale: 1, opacity: .7, rotate, offset: .4 }, { scale: 1, opacity: 0, rotate }], { duration: 750, easing: 'ease-out' }).onfinish = () => paw.remove();
    for (const dx of [-26, 4, 30]) {
      const heart = Object.assign(document.createElement('i'), { className: 'nk-paw nk-heart' });
      heart.style.cssText = paw.style.cssText;
      document.body.append(heart);
      heart.animate([{ scale: .2, opacity: 0 }, { scale: 1, opacity: 1, translate: `${dx * .7}px -22px`, offset: .3 }, { scale: .7, opacity: 0, translate: `${dx}px ${-52 - Math.abs(dx) / 2}px`, rotate: `${dx}deg` }], { duration: 850, easing: 'ease-out' }).onfinish = () => heart.remove();
    }
  }, { passive: true, capture: true, signal: kill.signal });
}
export function stop() { undrop(); rnEars.undress(); kill?.abort(); kill = null; document.querySelectorAll('.nk-paw').forEach(p => p.remove()); }
