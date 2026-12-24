/**
 * Le travail 3D de la cabine, hors de la page : lire les modèles, poser les accessoires, décoder les images. L'avatar
 * fait 3 Mo de texte ; lu dans la page, il figerait le défilement et les clics. Un worker n'a pas les API d'extension :
 * les adresses de Roblox qui demandent la session passent par la page (`need`).
 */
import { cdn, parseObj, parseMtl } from '../flex/avatar3d.js';
import { fitting, roblox, moved } from '../avatar/item.js';

const waiting = new Map();
let n = 0, fit = null;
const get = (url) => (url.includes('.roblox.com/')
  ? new Promise((ok, no) => { waiting.set(++n, { ok, no }); postMessage({ need: url, n }); })
  : fetch(url).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }));
const net = roblox(get);
const SIDE = 512;   // assez pour l'écran, quatre fois moins de mémoire qu'une image de 1024

// Sans multiplier la couleur par l'alpha : Roblox range de vraies couleurs sous une transparence partielle.
const FLAT = { imageOrientation: 'flipY', premultiplyAlpha: 'none' };

async function bitmap(hash) {
  const b = await fetch(cdn(hash)).then(r => r.blob()), full = await createImageBitmap(b, FLAT);
  if (full.width <= SIDE) return full;
  full.close();
  return createImageBitmap(b, { ...FLAT, resizeWidth: SIDE, resizeQuality: 'medium' });
}
async function painted(groups, mtl) {
  const mats = parseMtl(mtl), maps = [...new Set(groups.map(g => mats[g.mtl]?.map).filter(Boolean))];
  return { groups, mats, images: Object.fromEntries(await Promise.all(maps.map(async h => [h, await bitmap(h).catch(() => null)]))) };
}
const handles = (blocks) => blocks.map((b, i) => (/^g Handle\d/.test(b) ? i : -1)).filter(i => i >= 0);

const OPS = {
  init({ known }) { fit = fitting(net, known); return true; },
  points: ({ key }) => fit.points(key),
  /** L'accessoire prêt à afficher sur ce corps ; null : à Roblox de le dessiner. */
  async prepare({ key, id }) {
    const p = await fit.place(key, id);
    return p && painted(parseObj(p.it.block).map(g => ({ ...g, data: moved(g.data, p.m) })), p.it.mtl);
  },
  /** Le modèle entier, tel que Roblox l'a dessiné : de quoi montrer l'avatar avant de l'avoir analysé. */
  async look({ url }) {
    const json = await get(url), [obj, mtl] = await Promise.all([net.text(json.obj), net.text(json.mtl)]);
    return { ...await painted(parseObj(obj), mtl), camera: json.camera, aabb: json.aabb };
  },
  /** Un modèle dessiné par Roblox : le corps, sans les accessoires `ids` qu'on sait poser (`mine`). */
  async adopt({ key, url, ids }) {
    const json = await get(url), [obj, mtl] = await Promise.all([net.text(json.obj), net.text(json.mtl)]);
    const blocks = obj.split(/^(?=g )/m), rank = handles(blocks), mine = [];
    for (const [id, r] of await fit.learn(key, rank.map(i => blocks[i]), ids)) {
      if (!await fit.place(key, id)) continue;
      mine.push(id); blocks[rank[r]] = blocks[rank[r]].replace(/^f .*$/gm, '');   // la numérotation des autres morceaux ne bouge pas
    }
    return { ...await painted(parseObj(blocks.join('')), mtl), mine, camera: json.camera, aabb: json.aabb };
  },
  /** Seulement apprendre où tombent les emplacements de `ids`. */
  async learn({ key, url, ids }) {
    const json = await get(url), blocks = (await net.text(json.obj)).split(/^(?=g )/m);
    await fit.learn(key, handles(blocks).map(i => blocks[i]), ids);
    return true;
  }
};

self.onmessage = async ({ data }) => {
  if (data.got) { const w = waiting.get(data.got); waiting.delete(data.got); return data.json ? w?.ok(data.json) : w?.no(new Error('refusé')); }
  const out = await Promise.resolve().then(() => OPS[data.op](data)).catch(() => null);
  const heavy = out?.groups ? [...new Set([...out.groups.map(g => g.data.buffer), ...Object.values(out.images).filter(Boolean)])] : [];
  postMessage({ n: data.n, out }, heavy);
};
