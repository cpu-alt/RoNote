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

/** Ce qu'un thème décide. Tout le reste des réglages lui est étranger. */
export const THEME_KEYS = ['bannerGain', 'bannerLoss', 'bannerStyle', 'bannerSize', 'listStyle', 'listGain', 'listLoss',
  'projectedColor', 'projectedShape', 'pageBgDim', 'pageBgBlur', 'pageBgSat', 'pageBgZoom', 'pageBgX', 'pageBgY'];

/* ------------------------------- les thèmes ------------------------------ */

// L'arrière-plan est un choix à part (fond.js) : changer de thème n'y touche pas. Il part quand même dans un thème exporté.
const base = Object.fromEntries(THEME_KEYS.filter(k => !k.startsWith('pageBg')).map(k => [k, DEFAULTS[k]]));

// Le réseau de la tuile Neuronal : un cœur, quatre couronnes de cellules, et l'influx qui part du cœur vers le bord.
const NET = (() => {
  const wave = (n) => Math.sin(n * 12.9898) * .5, rings = [[6, 40], [12, 76], [19, 116], [26, 160]].map(([count, far], k) => Array.from({ length: count }, (_, n) => {
    const turn = (n + wave(n + k * 31) * .55) / count * Math.PI * 2 + k * .4, d = far * (1 + wave(n * 3 + k) * .2);
    return [Math.cos(turn) * d * 1.32, Math.sin(turn) * d];
  }));
  const at = (v) => v.toFixed(1), near = ([x, y], cells) => cells.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? b : a));
  const links = rings.flatMap((cells, k) => cells.map((c, n) => {
    const [x, y] = k ? near(c, rings[k - 1]) : [0, 0], bend = wave(n + k * 7) * .3;
    return [`M${at(x)} ${at(y)}Q${at((x + c[0]) / 2 - (c[1] - y) * bend)} ${at((y + c[1]) / 2 + (c[0] - x) * bend)} ${at(c[0])} ${at(c[1])}`, k];
  }));
  return `<svg class="sc-net" viewBox="-213 -80 426 236" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="w" d="${links.map(l => l[0]).join('')}"/>${[0, 1, 2, 3].map(k =>
    `<g class="r" style="--n:${k}">${links.filter(l => l[1] === k).map(l => `<path class="p" pathLength="1" d="${l[0]}"/>`).join('')}${rings[k].map(([x, y]) => `<circle cx="${at(x)}" cy="${at(y)}" r="${[4.4, 3.4, 2.6, 2][k]}"/>`).join('')}</g>`).join('')}<circle class="o" r="20"/><circle class="k" r="10.5"/></svg>`;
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
  { id: 'neuronal', name: 'Neuronal', desc: 'Un réseau de neurones derrière la page. Chaque clic envoie un signal, et les cartes s’allument à son passage.', ui: 'neuronal', scene: NET, swatch: '#0c0d10', settings: { ...base } },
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
