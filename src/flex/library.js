/**
 * ==========================================================================
 *  LA BIBLIOTHÈQUE DU STUDIO : LES FONDS ET LES SONS IMPORTÉS
 * --------------------------------------------------------------------------
 *  10 déc. (MYd) : garder tout ce qu'on importe, pas seulement le dernier. Les fichiers vivent dans
 *  IndexedDB (des Blob, pas de base64), sur l'ordinateur seulement : `storage.local` ferait passer
 *  chaque fichier de 8 Mo à tous les onglets Roblox qui l'écoutent (`onChanged`), et le relirait en
 *  entier à chaque ouverture. Les anciens imports uniques (`flexBgCustom`, `flexSoundCustom`, en data:
 *  URL) y sont repris une fois, puis effacés de `storage.local`.
 *
 *  Une entrée : { id, kind: 'bg' | 'sound', name, type (MIME), size, at, blob, thumb? (petite vignette WebP) }.
 *
 *  Un pack (10 déc., MYd : « importer un pack… une quarantaine de chaque ») : un .zip ou un dossier, lu ici
 *  (`readPack`, `readDrop`) ; chaque fichier passe ensuite par le même import qu'un fichier seul.
 * ==========================================================================
 */
const DB = 'ronote-flex', STORE = 'items';
export const LIB_MAX = 40;              // par genre (images, vidéos, sons) : au-delà, le plus ancien laisse sa place
/** Le genre d'une entrée, pour la limite : une image (GIF compris), une vidéo ou un son. */
export const genreOf = (kind, type) => (kind === 'sound' ? 'sound' : /^video\//.test(type) ? 'video' : 'image');

let dbp = null;
const open = () => (dbp ||= new Promise((ok, ko) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => ko(r.error);
}));
const done = (req) => new Promise((ok, ko) => { req.onsuccess = () => ok(req.result); req.onerror = () => ko(req.error); });
async function store(mode) { return (await open()).transaction(STORE, mode).objectStore(STORE); }

/** Tout un genre, du plus récent au plus ancien. */
export async function listLib(kind) {
  const all = await done((await store('readonly')).getAll());
  return all.filter(x => x.kind === kind).sort((a, b) => b.at - a.at);
}

/** Range un fichier (ou un Blob) ; rend son entrée. Le plus ancien de son genre part si le genre est plein. */
export async function addLib(kind, blob, name = '', thumb = null) {
  const item = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind,
    name: String(name || '').replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{2,4}$/i, '').trim().slice(0, 40), type: blob.type || '', size: blob.size, at: Date.now(), blob, thumb };
  const genre = genreOf(kind, item.type);
  const had = (await listLib(kind)).filter(x => genreOf(x.kind, x.type) === genre);
  const st = await store('readwrite');
  for (const old of had.slice(LIB_MAX - 1)) st.delete(old.id);
  await done(st.put(item));
  return item;
}

export async function removeLib(id) { await done((await store('readwrite')).delete(id)); }

/** Les imports uniques d'avant (data: URL dans storage.local) : repris une fois dans la bibliothèque. */
export async function adoptLegacy(B, { bg, sound }) {
  const moved = {};
  for (const [kind, data, key] of [['bg', bg, 'flexBgCustom'], ['sound', sound, 'flexSoundCustom']]) {
    if (!/^data:/.test(data || '')) continue;
    const blob = await (await fetch(data)).blob().catch(() => null);
    if (!blob) continue;
    moved[kind] = await addLib(kind, blob, '');            // sans nom : la page affiche « Ton image » ou « Ton son » dans la bonne langue
    await B.storage.local.remove(key === 'flexBgCustom' ? ['flexBgCustom', 'flexBackground'] : key).catch(() => {});
  }
  return moved;
}

/** Une adresse pour lire l'entrée, gardée tant que la page vit. */
const urls = new Map();
export const libUrl = (item) => {
  if (!urls.has(item.id)) urls.set(item.id, URL.createObjectURL(item.blob));
  return urls.get(item.id);
};
export const libThumb = (item) => {
  if (!item.thumb) return '';
  if (!urls.has(`${item.id}:t`)) urls.set(`${item.id}:t`, URL.createObjectURL(item.thumb));
  return urls.get(`${item.id}:t`);
};
export const dropUrl = (id) => {
  for (const k of [id, `${id}:t`]) if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); }
};

/* ---------------------------------- packs --------------------------------- */

// Un zip ne dit pas le type de ses fichiers : l'extension le donne.
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac' };
export const typeOf = (name) => TYPES[String(name).toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]] || '';
const usable = (name) => !!typeOf(name) && !/(^|\/)(__MACOSX|\.)/.test(name);   // pas les fichiers cachés ni les doublons de macOS

/**
 * Les fichiers utiles d'un .zip, sans bibliothèque : on lit le répertoire central à la fin du fichier, puis
 * chaque fichier seulement quand on le demande (`blob.slice`, rien n'est chargé en entier) ; un fichier
 * compressé passe par DecompressionStream('deflate-raw').
 * shortcut: ni ZIP64 (zip de plus de 4 Go) ni zip chiffré, si un pack réel en a besoin, il faudra une vraie bibliothèque.
 */
export async function readPack(zip) {
  const u32 = (dv, p) => dv.getUint32(p, true), u16 = (dv, p) => dv.getUint16(p, true);
  const tailLen = Math.min(zip.size, 22 + 65535);
  const tail = new DataView(await zip.slice(zip.size - tailLen).arrayBuffer());
  let e = tailLen - 22;
  while (e >= 0 && u32(tail, e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip');
  const count = u16(tail, e + 10), cdSize = u32(tail, e + 12), cdAt = u32(tail, e + 16);
  const cd = new DataView(await zip.slice(cdAt, cdAt + cdSize).arrayBuffer()), dec = new TextDecoder();
  const out = [];
  for (let i = 0, p = 0; i < count; i++) {
    if (u32(cd, p) !== 0x02014b50) throw new Error('zip');
    const method = u16(cd, p + 10), csize = u32(cd, p + 20), size = u32(cd, p + 24), nl = u16(cd, p + 28), at = u32(cd, p + 42);
    const name = dec.decode(new Uint8Array(cd.buffer, p + 46, nl));
    p += 46 + nl + u16(cd, p + 30) + u16(cd, p + 32);
    if (name.endsWith('/') || !usable(name) || (method !== 0 && method !== 8)) continue;
    out.push({ name, size, file: async () => {
      const head = new DataView(await zip.slice(at, at + 30).arrayBuffer());
      const from = at + 30 + u16(head, 26) + u16(head, 28);
      const raw = zip.slice(from, from + csize);
      const blob = method === 0 ? raw : await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      return new File([blob], name.split('/').pop(), { type: typeOf(name) });
    } });
  }
  return out;
}

/** Ce qu'on lâche sur la page : des fichiers, des .zip, des dossiers (lus en entier). Rend la même forme que readPack. */
export async function readDrop(dt) {
  const entries = [...(dt.items || [])].map(it => it.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) return [...(dt.files || [])].map(f => ({ name: f.name, size: f.size, file: async () => f }));
  const out = [];
  const walk = async (en) => {
    if (en.isFile) {
      const f = await new Promise((ok) => en.file(ok, () => ok(null)));
      if (f) out.push({ name: en.fullPath || f.name, size: f.size, file: async () => f });
      return;
    }
    const reader = en.createReader();
    for (;;) {                                       // readEntries rend les fichiers par paquets de 100
      const batch = await new Promise((ok) => reader.readEntries(ok, () => ok([])));
      if (!batch.length) break;
      for (const sub of batch) await walk(sub);
    }
  };
  for (const en of entries) await walk(en);
  return out;
}
