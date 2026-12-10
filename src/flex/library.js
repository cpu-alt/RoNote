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
 *  Une entrée : { id, kind: 'bg' | 'sound', name, type (MIME), size, at, blob }.
 * ==========================================================================
 */
const DB = 'ronote-flex', STORE = 'items';
export const LIB_MAX = 40;              // par genre : au-delà, le plus ancien laisse sa place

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

/** Range un fichier (ou un Blob) ; rend son entrée. Le plus ancien part si le genre est plein. */
export async function addLib(kind, blob, name = '') {
  const item = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, kind,
    name: String(name || '').replace(/\.[a-z0-9]{2,4}$/i, '').trim().slice(0, 40), type: blob.type || '', size: blob.size, at: Date.now(), blob };
  const had = await listLib(kind);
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
export const dropUrl = (id) => { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } };
