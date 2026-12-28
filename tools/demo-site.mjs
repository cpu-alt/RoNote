// La démo publique de RoNote pour neuronal.live/ronote : le banc d'essai du popup (tools/preview/demo.html, le vrai
// popup nourri par un faux service worker), la page de trades simulée (demo-trade.html) et Mass send (demo-mass.html), emballés en une poignée de fichiers statiques.
// Usage : node tools/demo-site.mjs [dossier de sortie]      (défaut : dist/demo)
//
// L'arbre de sortie garde les chemins relatifs du dépôt (tools/preview, tools/fixtures, src/popup…) : le code du banc
// et du popup retrouve ses fichiers sans une ligne changée. Seuls les modules sont regroupés (une centaine de petits
// fichiers en feraient autant de requêtes, et le garde du site compte les 404).
import { rolldown } from 'rolldown';
import { mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || join(root, 'dist', 'demo'));
rmSync(out, { recursive: true, force: true });

for (const [entry, prefix] of [['tools/preview/popup.js', 'm'], ['tools/preview/demo-trade.js', 't'], ['src/popup/popup.js', 'p'],
  ['tools/preview/mass-bench.js', 'b'], ['src/mass/mass.js', 'w'], ['src/options/options.js', 'o'], ['src/flex/flex.js', 'x'],
  ['tools/preview/demo-extra.js', 'e'], ['src/wrapped/wrapped.js', 'y']]) {
  const bundle = await rolldown({ input: join(root, entry), logLevel: 'warn' });
  await bundle.write({ dir: join(out, dirname(entry)), format: 'esm', minify: true,
    entryFileNames: '[name].js', chunkFileNames: `${prefix}-[hash].js` });
  await bundle.close();
}

// Ce que le banc et le popup lisent par adresse (fetch, <link>, <script>, url()).
const COPIES = [
  'tools/preview/demo.html', 'tools/preview/demo-trade.html', 'tools/preview/demo-mass.html', 'tools/preview/demo-extra.html', 'tools/preview/demo-image.js',
  'src/mass/mass.html', 'src/mass/mass.css', 'src/mass/flow/canvas.css',
  ...['tradedom', 'projected-badge', 'delta-banner', 'trade-delta'].map(f => `src/content/${f}.js`),
  'tools/fixtures/rolimons-v3-itemdetails.json', 'tools/fixtures/rolimons-itemdetails.json',
  'tools/fixtures/thumbs.json', 'tools/fixtures/portfolio-sample.json',
  'src/popup/popup.html', 'src/popup/popup.css', 'src/popup/neuronal.css',
  'src/content/item-marks.js', 'src/icons/icon48.png', 'src/icons/icon32.png',
  // les réglages et le Studio Flex, ouverts dans la démo ; ses vidéos et ses sons ne partent que si on les choisit
  'src/options/options.html', 'src/options/options.css', 'src/options/neuronal.css', 'src/content/demand-icons.js', 'src/content/list-look.js',
  'src/flex/flex.html', 'src/flex/flex.css', 'src/icons/icon128.png',
  ...['cash.webp', 'golden.webp', 'midnight.webp', 'bill.webm', 'blimp.webm', 'rooftop.webm'].flatMap(f => [`src/assets/flex/${f}`, `src/assets/flex/thumbs/${f.replace('webm', 'webp')}`]),
  ...['drill', 'hyper', 'love', 'slowed'].map(f => `src/assets/flex/sounds/${f}.mp3`),
  // « Also in RoNote » (demo-extra.html) : Mon année et ses musiques, la recherche, le profil, la page d'un objet, la vente rapide, la colonne des listes et le fond de page
  'src/wrapped/wrapped.html', 'src/wrapped/wrapped.css', ...[1, 2, 3].map(n => `src/assets/wrapped/${n}.ogg`),
  ...['item-sell', 'trade-list', 'page-bg', 'trade-flex', 'send-quota', 'search-user', 'profile-card', 'item-page'].map(f => `src/content/${f}.js`),
  // un 404 compte comme une faute pour le garde du site : tous les logos et la police, même ceux qu'un seul écran montre
  ...['onest.woff2', 'neuronal-logo.png', 'rolimons-logo.webp', 'routility-logo.png', 'roop.webp'].map(f => `src/assets/${f}`),
  // l'habillage du popup et des réglages, et ses fonds
  'src/common/skin.js', 'src/common/glass.js', 'src/common/glass.css', ...['lac', 'aube', 'sauge', 'graphite'].map(f => `src/assets/glass/${f}.webp`),
  ...process.argv.slice(3)
];
for (const f of COPIES) {
  mkdirSync(dirname(join(out, f)), { recursive: true });
  copyFileSync(join(root, f), join(out, f));
}
// Le Studio lit la liste des sons perso : vide ici (celle du poste n'est jamais publiée).
mkdirSync(join(out, 'src/assets/flex/sounds/perso'), { recursive: true });
writeFileSync(join(out, 'src/assets/flex/sounds/perso/list.json'), '[]');
// Le banc ne lit du manifeste que le numéro de version : inutile de publier le reste.
const { version } = JSON.parse(readFileSync(join(root, 'src/manifest.json'), 'utf8'));
writeFileSync(join(out, 'src/manifest.json'), JSON.stringify({ version }));

const files = (dir) => readdirSync(dir).flatMap((e) => statSync(join(dir, e)).isDirectory() ? files(join(dir, e)) : [join(dir, e)]);
const all = files(out);
console.log(`${all.length} fichiers, ${Math.round(all.reduce((s, f) => s + statSync(f).size, 0) / 1024)} Ko -> ${out}`);
