/**
 * ==========================================================================
 *  LES THÈMES RONOTE
 * --------------------------------------------------------------------------
 *  Trois, et pas un de plus : Neuronal, Classique, Liquid Glass. Un thème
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
  { id: 'neuronal', name: 'Neuronal', desc: 'Le style du site neuronal.live : gris neutres, aplats.', ui: 'neuronal', swatch: '#141517', settings: { ...base } },
  { id: 'classic', name: 'Classique', desc: 'Le style d’origine de RoNote.', ui: 'classic', swatch: 'linear-gradient(145deg,#1b2440,#0b1020)',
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
