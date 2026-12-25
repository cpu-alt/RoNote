// Ce qui accompagne l'envoi à Mozilla (web-ext sign --amo-metadata) : les notes pour le relecteur et le
// « Quoi de neuf » public de la version, en anglais et en français, tiré de common/changelog.js.
//     node tools/amo-metadata.mjs > amo.json
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { RELEASES } from '../src/common/changelog.js';

const MAX = 3000;   // une note plus longue est coupée à la ligne entière, jamais refusée par Mozilla

export function releaseNotes(version, lang) {
  const r = RELEASES.find(x => x.version === version);
  if (!r) throw new Error(`changelog.js n'a pas de section pour ${version}`);
  let out = r.title[lang];
  for (const i of r.items) {
    const line = `\n- ${i[lang]}`;
    if (out.length + line.length > MAX) break;
    out += line;
  }
  return out;
}

export function amoMetadata() {
  const { version } = JSON.parse(readFileSync(new URL('../src/manifest.firefox.json', import.meta.url), 'utf-8'));
  return { version: {
    approval_notes: readFileSync(new URL('../docs/notes-reviewer-firefox.txt', import.meta.url), 'utf-8'),
    release_notes: { 'en-US': releaseNotes(version, 'en'), fr: releaseNotes(version, 'fr') },
  } };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) console.log(JSON.stringify(amoMetadata()));
