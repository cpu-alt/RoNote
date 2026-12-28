/**
 * ==========================================================================
 *  LES THÈMES RONOTE
 * --------------------------------------------------------------------------
 *  Sept, chacun avec son idée : Liquid Glass, Void, Neko, Neuronal, Classique,
 *  Roblox 2017, Roblox 2008. Un thème choisit l'interface (popup, réglages, Mass send) et règle d'un coup ce que
 *  RoNote ajoute sur Roblox : bandeau des écarts, colonne des listes, badge
 *  « projected ». Les thèmes à image (Casino, Océan…) sont partis le 28 déc.
 *
 *  Un thème s'exporte dans un petit fichier JSON (réglages + images) pour
 *  être partagé, et s'importe de la même façon.
 * ==========================================================================
 */
import { DEFAULTS } from '../common/defaults.js';
import { grow, look } from '../common/synapse.js';

/** Ce qu'un thème décide. Tout le reste des réglages lui est étranger. */
export const THEME_KEYS = ['bannerGain', 'bannerLoss', 'bannerStyle', 'bannerSize', 'listStyle', 'listGain', 'listLoss',
  'projectedColor', 'projectedShape', 'pageBgDim', 'pageBgBlur', 'pageBgSat', 'pageBgZoom', 'pageBgX', 'pageBgY'];

/* ------------------------------- les thèmes ------------------------------ */

// L'arrière-plan est un choix à part (fond.js) : changer de thème n'y touche pas. Il part quand même dans un thème exporté.
const base = Object.fromEntries(THEME_KEYS.filter(k => !k.startsWith('pageBg')).map(k => [k, DEFAULTS[k]]));

// La tuile Neuronal : l'arbre du site (synapse.js), et l'influx qui part du centre vers les bords.
const NET = (() => {
  const tree = grow(190), seen = look(tree, .3, .18), at = (v) => (v * 172).toFixed(1), rank = (n) => Math.min(3, n.deep - 1);
  const link = (n, i) => `M${at(seen[n.up][0])} ${at(seen[n.up][1])}L${at(seen[i][0])} ${at(seen[i][1])}`;
  return `<svg class="sc-net" viewBox="-213 -96 426 236" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="w" d="${tree.map((n, i) => (i ? link(n, i) : '')).join('')}"/>${[0, 1, 2, 3].map(k =>
    `<g class="r" style="--n:${k}">${tree.map((n, i) => (i && rank(n) === k ? `${i % 3 ? '' : `<path class="p" pathLength="1" d="${link(n, i)}"/>`}<circle cx="${at(seen[i][0])}" cy="${at(seen[i][1])}" r="${n.kids.length > 4 ? 2.6 : 1.3}"/>` : '')).join('')}</g>`).join('')}<circle class="o" r="9"/><circle class="k" r="3.6"/></svg>`;
})();
// Une scène en vraie 3D (scenes.css, `.sc-film`).
const FILM = '<i class="sc-film"></i>';
// Roblox 2017 : la même chose, sous la barre du site d'alors.
const SITE = `${FILM}<span class="sc-17"><u></u><s></s><b>Games</b><b>Catalog</b><b>Develop</b><b>ROBUX</b><em></em></span>`;

/** `ui` : l'interface qui va avec. `swatch` : l'aperçu de la tuile. `scene` : une tuile vivante, qui porte déjà sa matière (scenes.css, scenes.js). */
export const THEMES = [
  { id: 'glass', name: 'Liquid Glass', desc: 'Des vitres qui dévient la lumière, façon macOS, dans RoNote et sur Roblox.', ui: 'glass', scene: FILM,
    swatch: '#0c0d10',
    settings: { ...base, bannerGain: '#5fe0a0', bannerLoss: '#ff8b92', bannerStyle: 'glass', bannerSize: 'm',
      listStyle: 'text', listGain: '', listLoss: '', projectedColor: '#ffd27a', projectedShape: 'circle' } },
  { id: 'void', name: 'Void', desc: 'Le noir complet et un horizon. La lumière n’existe que sur les bords, là où passe ta souris.', ui: 'void', scene: '<i class="sc-disc"></i><i class="sc-core"></i><span class="th-pill"><b style="color:#7fe3b4">+2 480</b><b style="color:#ff929f">−310</b></span>',
    swatch: globalThis.rnBackdrop?.VIDE || '#000',
    settings: { ...base, bannerGain: '#7fe3b4', bannerLoss: '#ff929f', bannerSize: 'm',
      listStyle: 'text', listGain: '', listLoss: '', projectedColor: '#f2cf8d', projectedShape: 'circle' } },
  { id: 'neko', name: 'Neko', desc: 'Rose, dentelle et rubans. Des oreilles de chat sur toutes les photos de profil, et sur les boutons de Roblox.', ui: 'neko',
    scene: FILM, swatch: 'linear-gradient(#ff9cc3,#ffd3e4)',
    settings: { ...base, bannerGain: '#1f9d69', bannerLoss: '#e0562c', projectedColor: '#ffb93d', projectedShape: 'circle' } },
  { id: 'neuronal', name: 'Neuronal', desc: 'L’arbre des trades de neuronal.live, derrière chaque titre. Un clic y lance des signaux.', ui: 'neuronal', scene: NET, swatch: '#0c0d10', settings: { ...base } },
  { id: 'classic', name: 'Classique', desc: 'Le RoNote d’origine : bleu nuit, simple, sans décor.', ui: 'classic',
    scene: '<span class="sc-card"><i><u class="me"></u><s></s></i><b>+94.4%</b><i><u></u><u></u></i><i><u></u><u></u><u></u></i></span>', swatch: 'radial-gradient(90% 60% at 100% 0,#1b2c5566,transparent 70%),radial-gradient(70% 50% at 0 100%,#2a1a4a44,transparent 70%),#0a0d13',
    settings: { ...base, bannerGain: '#22e57a', bannerLoss: '#ff4d5e', projectedColor: '#ffc400' } },
  { id: 'y2017', name: 'Roblox 2017', desc: 'La barre bleue, les cartes blanches et les textes fins, comme en 2017.', ui: 'y2017', scene: SITE, swatch: 'linear-gradient(#0074bd 18%,#e3e3e3 0)',
    settings: { ...base, bannerGain: '#02b757', bannerLoss: '#e2231a', projectedColor: '#f68802' } },
  { id: 'retro', name: 'Roblox 2008', desc: 'Des studs, de grosses briques et des fenêtres grises, comme à l’époque.', ui: 'retro',
    scene: FILM, swatch: 'linear-gradient(#a9d3f3,#c4e6fb 60%,#4b974b 60%)',
    settings: { ...base, bannerGain: '#37c653', bannerLoss: '#f0483c', projectedColor: '#f5cd30' } }
];

/** Ne garde d'un fichier importé que ce qu'un thème a le droit de régler. */
export function themeFromFile(data) {
  if (!data || typeof data !== 'object' || data.kind !== 'ronote-theme' || typeof data.settings !== 'object') return null;
  const settings = {};
  for (const k of THEME_KEYS) {
    const v = data.settings[k];
    if (v !== undefined && typeof v === typeof DEFAULTS[k]) settings[k] = typeof v === 'string' ? v.slice(0, 40) : v;
  }
  const img = (v, max) => (typeof v === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,/.test(v) && v.length < max ? v : '');
  return {
    name: typeof data.name === 'string' ? data.name.slice(0, 40) : '',
    settings,
    pageBgImage: 'pageBgImage' in data ? img(data.pageBgImage, 6e6) : undefined,
    projectedIcon: 'projectedIcon' in data ? img(data.projectedIcon, 2e6) : undefined
  };
}
