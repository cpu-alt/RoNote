/**
 * ==========================================================================
 *  LIQUID GLASS : CE QUE LE CSS NE SAIT PAS FAIRE
 * --------------------------------------------------------------------------
 *  1. La goutte : la pastille de l'onglet actif du rail, qui glisse vers le suivant.
 *  2. Dans une rangée d'options, la pastille glisse derrière le texte ; le
 *     bouton d'un interrupteur devient verre en traversant.
 *  3. Un écran qui arrive se fond, d'un seul bloc, du côté où l'on va.
 *  La lentille, le toucher, la lumière et les bruits : common/glass-core.js.
 *  Roblox 2008 n'en prend que les points 1 et 3 : sa brique est la même goutte.
 * ==========================================================================
 */
import './glass-core.js';
const { touch, glow, slide, GLIDE, around, px, sound, lenses } = globalThis.rnGlass;
// Ce qui flotte est clair, les cartes sont dépolies (glass.css) ; dans une carte, plus de verre : elle ne verrait que sa mère.
const CLEAR = '.top .me, .actions, #rail, .foot, .saved:not(.bar .saved)', FROST = '.panel, .jr-day, .tc, .w-hero, .z-hero, .p-hero, .ls, .cf-table, .rc-open, .w-sh-chart, .h-tiles, .w-tiles, .h-news, .ph-card, .h-seg:not(.on), .h-join, .group, .hero, .shell > .side, .app > .side, .app .bar';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* -------------------------------- la goutte ------------------------------- */

let drop = null, spot = null, trip = null;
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
  drop.classList.add('fly');
  const run = drop.animate([px(from), { scale: '1.16 1.1', offset: .45 }, px(to)], GLIDE), it = drop;
  // Arrivée ou coupée en route (rail replié, onglet caché) : seule la dernière course repose la goutte derrière les icônes.
  trip = run;
  run.onfinish = run.oncancel = () => { if (trip === run) it.classList.remove('fly'); };
  arrive(Math.sign(to.top - from.top));
}

/** L'écran suivant : un fondu court, quelques pixels depuis le côté d'où il vient. La liste entière : ses cartes ne bougent pas l'une après l'autre. */
function arrive(way) {
  const list = document.getElementById('list'), glassy = document.documentElement.dataset.skin === 'glass' && !document.documentElement.dataset.matter;
  // Une liste à demi transparente couperait ses vitres de ce qu'il y a derrière : en verre, elle glisse sans se fondre.
  list?.animate([{ ...(!glassy && { opacity: .3 }), translate: `0 ${way * (glassy ? 14 : 7)}px` }, {}], { duration: glassy ? 320 : 240, easing: GLIDE.easing });
}

const TOUCH = 'button:not(.rail-toggle, :disabled), .btn, .join, .tab, .nav a, .seg label';
// Les options d'une rangée -> celle qui est choisie, là où est la pastille (glass.css).
const PICK = { '.w-ranges button': '.w-ranges button.on', '.lchips button': '.lchips button.on', '.seg label': '.seg input:checked + span', '.seg button': '.seg button.on' };
const SWITCH = '.row.switch > input[type=checkbox], .switch-only > input[type=checkbox]';

/* ------------------------------ marche, arrêt ------------------------------ */

let off = null;
export function start() {
  if (off) return;
  const kill = new AbortController(), resized = new ResizeObserver(() => flow()), glass = lenses();
  const seen = new MutationObserver(() => { fit(); flow(); });
  const fit = () => {
    if (document.documentElement.dataset.matter) return;          // plein : rien à dévier
    if (drop?.offsetWidth) glass.add(drop);
    for (const el of document.querySelectorAll(CLEAR)) glass.add(el);
    for (const el of document.querySelectorAll(FROST)) if (!el.parentElement.closest(FROST)) glass.add(el, 'frost');
  };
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
    // Les cartes arrivent et repartent : chacune reçoit sa lentille avant d'être peinte.
    for (const el of document.querySelectorAll('#list, main')) seen.observe(el, { childList: true, subtree: true });
  }
  if (document.body && document.readyState !== 'loading') begin(); else addEventListener('DOMContentLoaded', begin, { once: true, signal: kill.signal });

  if (document.documentElement.dataset.skin !== 'glass') {
    off = () => { kill.abort(); resized.disconnect(); seen.disconnect(); drop?.remove(); drop = spot = null; };
    return;
  }

  const B = globalThis.browser ?? globalThis.chrome;
  let loud = false;
  const listen = (settings) => { loud = settings?.glassSound !== false; };
  const heard = (changes) => { if (changes.settings) listen(changes.settings.newValue); };
  B?.storage?.local?.get('settings').then(got => listen(got?.settings)).catch(() => {});
  B?.storage?.onChanged?.addListener(heard);
  const play = (kind) => { if (loud) sound(kind, document.documentElement.dataset.matter === 'void'); };

  touch({ selector: TOUCH, still: '#rail', play, signal: kill.signal });
  const on = (type, run) => document.addEventListener(type, run, { passive: true, capture: true, signal: kill.signal });
  // Le clic qu'une étiquette renvoie à son champ est ignoré : à ce moment-là, l'ancien choix est déjà éteint.
  on('click', (e) => {
    if (e.target.nodeName === 'INPUT') return;
    if (calm.matches) return;
    for (const [option, on] of Object.entries(PICK)) {
      const el = e.target.closest?.(option), old = el?.parentElement.querySelector(on);
      if (old && !el.contains(old)) slide(old, el, on);
    }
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
