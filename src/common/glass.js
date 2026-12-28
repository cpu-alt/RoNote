/**
 * ==========================================================================
 *  LIQUID GLASS : CE QUE LE CSS NE SAIT PAS FAIRE
 * --------------------------------------------------------------------------
 *  1. La goutte : l'onglet actif du rail est une goutte qui s'étire vers le
 *     suivant puis se rassemble.
 *  2. Le choix voyage : dans une rangée d'options, une goutte va de l'ancienne
 *     à la nouvelle ; le bouton d'un interrupteur devient verre en traversant.
 *  3. Un écran qui arrive monte en douceur, carte après carte.
 *  La lentille, le toucher, la lumière et les bruits : common/glass-core.js.
 * ==========================================================================
 */
import './glass-core.js';
const { touch, glow, travel, stretch, around, px, sound, lenses } = globalThis.rnGlass;
const LENSES = '.me, .actions, #rail, .foot, .shell > .side, .saved';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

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
  arrive();
}

/** L'écran suivant monte en douceur (glass.css). Une classe le temps de l'entrée : une liste qui se rafraîchit ne la rejoue pas. */
let entering = 0;
function arrive() {
  const list = document.getElementById('list');
  if (!list) return;
  list.classList.remove('gl-enter'); void list.offsetWidth; list.classList.add('gl-enter');
  clearTimeout(entering); entering = setTimeout(() => list.classList.remove('gl-enter'), 900);
}

const TOUCH = 'button:not(.rail-toggle, :disabled), .btn, .join, .tab, .nav a, .seg label';
const PICK = '.w-ranges button, .lchips button, .seg label, .tabs[role=tablist] button:not(.tab)';
const SWITCH = '.row.switch > input[type=checkbox], .switch-only > input[type=checkbox]';

/* ------------------------------ marche, arrêt ------------------------------ */

let off = null;
export function start() {
  if (off) return;
  const kill = new AbortController(), resized = new ResizeObserver(() => flow()), glass = lenses();
  const seen = new MutationObserver(() => { fit(); flow(); });
  const fit = () => { for (const el of document.querySelectorAll(LENSES)) glass.add(el); };
  function begin() {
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

  const B = globalThis.browser ?? globalThis.chrome;
  let loud = false;
  const listen = (settings) => { loud = settings?.glassSound !== false; };
  const heard = (changes) => { if (changes.settings) listen(changes.settings.newValue); };
  B?.storage?.local?.get('settings').then(got => listen(got?.settings)).catch(() => {});
  B?.storage?.onChanged?.addListener(heard);
  const play = (kind) => { if (loud) sound(kind); };

  touch({ selector: TOUCH, still: '#rail', play, signal: kill.signal });
  const on = (type, run) => document.addEventListener(type, run, { passive: true, capture: true, signal: kill.signal });
  // Le clic qu'une étiquette renvoie à son champ est ignoré : à ce moment-là, l'ancien choix est déjà éteint.
  on('click', (e) => {
    if (e.target.nodeName === 'INPUT') return;
    const el = e.target.closest?.(PICK);
    const old = el && !calm.matches && [...el.parentElement.children].find(n => n !== el && (n.matches('.on, [aria-selected=true]') || n.querySelector(':scope > input:checked')));
    if (old) travel(old, el, getComputedStyle(el.querySelector('span') ?? el).borderRadius);
  });
  on('change', (e) => {
    if (!e.target.matches?.(SWITCH)) return;
    play(e.target.checked ? 'on' : 'off');
    if (!calm.matches) e.target.classList.add('gl-cross');
  });
  on('animationend', (e) => { if (e.animationName === 'gl-cross') e.target.classList.remove('gl-cross'); });

  glow({ signal: kill.signal, selector: '.gl-lit, .me, .actions, #rail, .foot, .tc, .panel, .w-hero, .h-news, .ph-card, .zoom-card, .hero, .group, .side, .theme' });

  off = () => {
    kill.abort(); resized.disconnect(); seen.disconnect();
    glass.stop();
    B?.storage?.onChanged?.removeListener?.(heard);
    drop?.remove(); drop = spot = null;
  };
}
export function stop() { off?.(); off = null; }
