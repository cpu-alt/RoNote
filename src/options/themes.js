/**
 * ==========================================================================
 *  LES THÈMES RONOTE
 * --------------------------------------------------------------------------
 *  Cinq, chacun avec son idée : Liquid Glass, Void, Roblox 2008, Neuronal,
 *  Classique. Un thème
 *  choisit l'interface (popup, réglages, Mass send) et règle d'un coup ce que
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
  'projectedColor', 'projectedShape', 'pageBgDim', 'pageBgBlur'];

/* ------------------------------- les thèmes ------------------------------ */

const base = Object.fromEntries(THEME_KEYS.map(k => [k, DEFAULTS[k]]));

// Le réseau de la tuile Neuronal : les liens, un signal qui court dessus, les cellules.
const LINKS = ['M-10 128C50 128 40 71 92 71', 'M196 71H252', 'M336 71C390 71 380 20 440 20', 'M224 71C224 118 262 112 268 150', 'M224 71C224 28 190 30 184 -8', 'M40 104C70 150 110 128 140 168', 'M268 150C300 176 350 140 440 160', 'M368 52C380 96 410 90 440 98'];
const NET = `<svg class="sc-net" viewBox="0 0 426 236" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="w" d="${LINKS.join('')}"/>${LINKS.map((d, n) => `<path class="p" pathLength="1" d="${d}" style="--n:${[0, 1, 2, 1.5, 1.5, .5, 2.3, 2.4][n]}"/>`).join('')}${[[224, 71, 5], [40, 104, 3.5], [268, 150, 4.5], [140, 168, 3], [368, 52, 3.5], [184, 10, 3], [334, 159, 3]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</svg>`;

/** `ui` : l'interface qui va avec. `swatch` : l'aperçu de la tuile. `scene` : une tuile vivante, qui porte déjà sa matière (scenes.css, scenes.js). */
export const THEMES = [
  { id: 'glass', name: 'Liquid Glass', desc: 'Des vitres qui dévient la lumière, façon macOS, dans RoNote et sur Roblox.', ui: 'glass', scene: '<i class="sc-orb"></i><i class="sc-orb b"></i><i class="sc-orb c"></i>',
    swatch: globalThis.rnBackdrop?.paint(globalThis.rnBackdrop.FONDS.lac) || '#0f131f',
    settings: { ...base, bannerGain: '#5fe0a0', bannerLoss: '#ff8b92', bannerStyle: 'glass', bannerSize: 'm',
      listStyle: 'text', listGain: '', listLoss: '', projectedColor: '#ffd27a', projectedShape: 'circle' } },
  { id: 'void', name: 'Void', desc: 'Le noir complet et un horizon. La lumière n’existe que sur les bords, là où passe ta souris.', ui: 'void', scene: '<i class="sc-disc"></i><i class="sc-core"></i>',
    swatch: globalThis.rnBackdrop?.VIDE || '#000',
    settings: { ...base, bannerGain: '#7fe3b4', bannerLoss: '#ff929f', bannerSize: 'm',
      listStyle: 'text', listGain: '', listLoss: '', projectedColor: '#f2cf8d', projectedShape: 'circle' } },
  { id: 'retro', name: 'Roblox 2008', desc: 'Des studs, des briques et des fenêtres grises, comme à l’époque. Dans RoNote et sur Roblox.', ui: 'retro',
    scene: '<i class="sc-cloud"></i><i class="sc-cloud b"></i><i class="sc-plate"></i><i class="sc-brick y"></i><i class="sc-brick u"></i><i class="sc-brick w"></i>', swatch: 'linear-gradient(#6db1ea,#d3ecfb 62%)',
    settings: { ...base, bannerGain: '#37c653', bannerLoss: '#f0483c', projectedColor: '#f5cd30' } },
  { id: 'neuronal', name: 'Neuronal', desc: 'Un réseau de neurones derrière la page. Chaque clic envoie un signal, et les cartes s’allument à son passage.', ui: 'neuronal', scene: NET, swatch: '#0c0d10', settings: { ...base } },
  { id: 'classic', name: 'Classique', desc: 'Le carnet RoNote : une couverture bleue, des pages bleu nuit, un marque-page qui glisse.', ui: 'classic',
    scene: '<i class="sc-leaf"></i><i class="sc-leaf b"></i><i class="sc-mark"></i><i class="sc-mark on"></i><i class="sc-mark c"></i>', swatch: '#1d4fd7',
    settings: { ...base, bannerGain: '#22e57a', bannerLoss: '#ff4d5e', projectedColor: '#ffc400' } }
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
