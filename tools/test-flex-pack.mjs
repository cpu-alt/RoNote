/**
 * Le pack du Studio Flex (src/flex/library.js, readPack) : un .zip lu sans bibliothèque.
 * La fixture (tools/fixtures/flex-pack.zip, faite avec zipfile de Python) mêle un fichier compressé, un fichier
 * rangé tel quel, un dossier, un nom accentué, un commentaire en fin de zip, et ce qu'il faut ignorer
 * (__MACOSX, .DS_Store, un .txt).
 */
import { readFile } from 'node:fs/promises';
import { readPack, typeOf, genreOf } from '../src/flex/library.js';

let ok = 0, ko = 0;
const check = (label, got, want) => {
  const same = JSON.stringify(got) === JSON.stringify(want);
  same ? ok++ : ko++;
  console.log(`${same ? '  ✓' : '  ✗'} ${label}${same ? '' : ` : ${JSON.stringify(got)} au lieu de ${JSON.stringify(want)}`}`);
};

const zip = new Blob([await readFile(new URL('./fixtures/flex-pack.zip', import.meta.url))]);
const list = await readPack(zip);
check('seuls les fichiers utiles', list.map(e => e.name), ['fonds/néon.png', 'fonds/clip.MP4', 'sons/beat.mp3']);
const files = await Promise.all(list.map(e => e.file()));
check('noms sans dossier', files.map(f => f.name), ['néon.png', 'clip.MP4', 'beat.mp3']);
check('types tirés de l\'extension', files.map(f => f.type), ['image/png', 'video/mp4', 'audio/mpeg']);
check('fichier compressé rendu à l\'identique', await files[0].text(), 'PNG'.repeat(400));
check('fichier rangé tel quel', await files[1].text(), '0123456789');
check('genres', files.map(f => genreOf(f.type.startsWith('audio/') ? 'sound' : 'bg', f.type)), ['image', 'video', 'sound']);
check('extension inconnue', typeOf('a.txt'), '');
let refused = false;
await readPack(new Blob(['pas un zip'])).catch(() => { refused = true; });
check('un faux zip est refusé', refused, true);

console.log(`\n${ok} réussis, ${ko} échoués.`);
if (ko) process.exit(1);
