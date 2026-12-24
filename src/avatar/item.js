/**
 * ==========================================================================
 *  POSER UN ACCESSOIRE SUR LE VRAI AVATAR, sans attendre un dessin de Roblox
 * --------------------------------------------------------------------------
 *  Roblox garde pour chaque item un modèle OBJ tout prêt, mais posé n'importe où
 *  dans l'espace ; le fichier de l'item dit où est sa pièce et son point d'attache.
 *  Un accessoire déjà porté montre où ce point d'attache tombe sur le corps du
 *  joueur, tailles comprises (`learn`). Les deux ensemble placent tout autre
 *  accessoire du même emplacement (`part`).
 *
 *  Rien n'est deviné : une position qui ne se vérifie pas rend null, et Roblox dessine.
 * ==========================================================================
 */
import { readModel } from './rbxm.js';
import { readMesh } from './mesh.js';
import { readAccessory, mul, inv } from './engine.js';

const at = (m, [x, y, z]) => [0, 1, 2].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);
const verts = (block) => [...block.matchAll(/^v (\S+) (\S+) (\S+)/gm)].map(m => [+m[1], +m[2], +m[3]]);
export function box(list) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const v of list) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); }
  return { lo, hi, mid: lo.map((x, k) => (x + hi[k]) / 2), size: lo.map((x, k) => hi[k] - x) };
}
const close = (a, b, e) => a.every((x, i) => Math.abs(x - b[i]) < e);

/** Où est la pièce de l'accessoire dans son modèle OBJ. `mesh` : ses sommets d'origine, si on sait les lire. */
export function frameOf(list, acc, mesh = null) {
  // Le plus souvent, le maillage est centré sur sa pièce et le modèle est à la place écrite dans le fichier. La taille
  // écrite ne se vérifie que sur une MeshPart : avec un SpecialMesh, beaucoup d'items y laissent 1 × 1 × 1.
  const b = box(list.map(v => at(inv(acc.world), v)));
  if (close(b.mid, [0, 0, 0], 0.02) && (acc.scale || close(b.size, acc.size, 0.05))) return acc.world;
  if (!mesh) return null;
  // Anciens items : la place écrite ne vaut plus. On la retrouve, et des sommets pris au hasard doivent tomber juste.
  const raw = []; for (let i = 0; i < mesh.data.length; i += 8) raw.push([mesh.data[i], mesh.data[i + 1], mesh.data[i + 2]]);
  const fit = acc.scale || acc.size.map((s, k) => s / (box(raw).size[k] || 1)), local = raw.map(v => v.map((x, k) => x * fit[k] + acc.offset[k]));
  const goal = box(list), probe = list.filter((_, i) => i % Math.ceil(list.length / 24) === 0);
  for (const r of [acc.world.slice(0, 12), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0]]) {
    const turned = local.map(v => at([...r, 0, 0, 0, 1], v)), t = box(turned);
    const by = goal.mid.map((x, k) => x - t.mid[k]);
    if (close(goal.size, t.size, 0.03) && probe.every(p => turned.some(v => close(p, v.map((x, k) => x + by[k]), 0.02)))) return [...r, ...by, 1];
  }
  return null;
}

/** La transformation (rotation, tailles, position) qui mène `from` sur `to`, sommet par sommet. null : ce n'est pas le même objet. */
export function fit(from, to) {
  if (from.length !== to.length || from.length < 4) return null;
  const c = [0, 1, 2].map(k => from.reduce((s, v) => s + v[k], 0) / from.length), X = from.map(v => [v[0] - c[0], v[1] - c[1], v[2] - c[2], 1]);
  const g = [0, 1, 2, 3].map(i => [...[0, 1, 2, 3].map(j => X.reduce((s, x) => s + x[i] * x[j], 0)), ...[0, 1, 2].map(j => X.reduce((s, x, k) => s + x[i] * to[k][j], 0))]);
  for (let i = 0; i < 4; i++) {
    let p = i; for (let k = i; k < 4; k++) if (Math.abs(g[k][i]) > Math.abs(g[p][i])) p = k;
    [g[i], g[p]] = [g[p], g[i]];
    if (Math.abs(g[i][i]) < 1e-7) return null;   // tout à plat : la taille dans le troisième sens est inconnue
    const d = g[i][i]; g[i] = g[i].map(x => x / d);
    for (let k = 0; k < 4; k++) if (k !== i) { const f = g[k][i]; g[k] = g[k].map((x, j) => x - f * g[i][j]); }
  }
  const m = [...[0, 1, 2].flatMap(i => [g[i][4], g[i][5], g[i][6], 0]), ...[0, 1, 2].map(j => g[3][4 + j] - c[0] * g[0][4 + j] - c[1] * g[1][4 + j] - c[2] * g[2][4 + j]), 1];
  return from.every((v, k) => close(at(m, v), to[k], 0.01)) ? m : null;
}

/** Pour les normales : la matrice des cofacteurs, juste même avec des tailles inégales. */
const cofactors = ([a, b, c, , d, e, f, , g, h, i]) => [e * i - f * h, f * g - d * i, d * h - e * g, 0, c * h - b * i, a * i - c * g, b * g - a * h, 0, b * f - c * e, c * d - a * f, a * e - b * d, 0, 0, 0, 0, 1];
/** Des sommets [x y z u v nx ny nz] à la suite, déplacés par `m`. */
export function moved(data, m) {
  const out = new Float32Array(data), n = cofactors(m);
  for (let i = 0; i < data.length; i += 8) { out.set(at(m, data.subarray(i, i + 3)), i); out.set(at(n, data.subarray(i + 5, i + 8)), i + 5); }
  return out;
}
/** Le morceau d'OBJ déplacé par `m`. */
export function move(block, m) {
  const n = cofactors(m);
  return block.replace(/^(vn?) (\S+) (\S+) (\S+)/gm, (_, k, x, y, z) => {
    let v = at(k === 'v' ? m : n, [+x, +y, +z]);
    if (k === 'vn') { const l = Math.hypot(...v) || 1; v = v.map(q => q / l); }
    return `${k} ${v.map(q => q.toFixed(4)).join(' ')}`;
  });
}

const cdn = (hash) => { let i = 31; for (const c of hash) i ^= c.charCodeAt(0); return `https://t${i % 8}.rbxcdn.com/${hash}`; };
const ok = (r) => { if (!r.ok) throw new Error(String(r.status)); return r; };
/** Le chargeur, avec la session du joueur. `json` : la cabine passe par le service worker. */
export const roblox = (json = async (u) => ok(await fetch(u, u.includes('.roblox.com/') ? { credentials: 'include' } : {})).json()) => ({
  json,
  text: async (hash) => ok(await fetch(cdn(hash))).text(),
  bytes: async (id) => {
    const u = (await json(`https://assetdelivery.roblox.com/v2/assetId/${id}`)).locations?.[0]?.location;
    if (!u) throw new Error('item illisible');
    return new Uint8Array(await ok(await fetch(u)).arrayBuffer());
  }
});

/** `known` : [corps, [[emplacement, matrice]]] appris une fois précédente. */
export function fitting(net = roblox(), known = null) {
  const items = new Map(), bodies = new Map(known ? [[known[0], Promise.resolve(new Map(known[1]))]] : []);   // item → ce qu'il faut pour le poser ; corps → où tombent ses points d'attache
  const keep = (map, key, value, max) => { map.set(key, value); if (map.size > max) map.delete(map.keys().next().value); return value; };
  async function read(id) {
    const model = net.json(`https://thumbnails.roblox.com/v1/assets-thumbnail-3d?assetId=${id}`).then(async j => {
      if (j.state !== 'Completed') throw new Error('modèle pas prêt');
      const m = await net.json(j.imageUrl), [obj, mtl] = await Promise.all([net.text(m.obj), net.text(m.mtl)]);
      for (const h of m.textures || []) net.text(h).catch(() => {});   // en cache pour l'aperçu
      return { obj, mtl, textures: m.textures || [] };
    });
    const [acc, m] = await Promise.all([net.bytes(id).then(b => readAccessory(readModel(b))), model]);
    const blocks = m.obj.split(/^(?=g )/m).filter(b => b.startsWith('g '));
    if (!acc?.attached || blocks.length !== 1) return null;
    const list = verts(blocks[0]);
    const frame = frameOf(list, acc) || frameOf(list, acc, await net.bytes(acc.mesh).then(readMesh).catch(() => null));
    return frame && { id, at: acc.at, seat: mul(frame, acc.frame), list, block: blocks[0], name: /^g (\S+)/.exec(blocks[0])[1], mtl: m.mtl, textures: m.textures };
  }
  const item = (id) => {
    if (!items.has(id)) { const p = read(id); p.catch(() => items.delete(id)); keep(items, id, p, 80); }
    return items.get(id).catch(() => null);
  };
  return {
    item,
    /** Un modèle de l'avatar et les accessoires qu'il porte. Rend [[item, rang de son morceau]] : ceux qu'on a reconnus. */
    learn(key, blocks, ids) {
      const before = bodies.get(key), points = new Map();
      const work = (async () => {
        const lists = blocks.map(verts), found = [], used = new Set();
        for (const it of await Promise.all(ids.map(item))) {
          if (!it) continue;
          for (let i = 0; i < lists.length; i++) {
            const m = !used.has(i) && fit(it.list, lists[i]);
            if (!m) continue;
            used.add(i); found.push([it.id, i]);
            const k = mul(m, it.seat), had = points.get(it.at);
            // Deux accessoires du même emplacement doivent dire la même chose ; sinon cet emplacement reste à Roblox.
            points.set(it.at, had === undefined || (had && close(had, k, 0.03)) ? had || k : null);
            break;
          }
        }
        // Ce qu'on savait déjà reste vrai, sauf si ce modèle montre un corps qui a bougé.
        const old = [...await before || []], moved = old.some(([k, v]) => v && points.get(k) && !close(v, points.get(k), 0.03));
        if (!moved) for (const [k, v] of old) if (!points.has(k)) points.set(k, v);
        return { points, found };
      })();
      keep(bodies, key, work.then(w => w.points, () => points), 6);
      return work.then(w => w.found);
    },
    /** Les emplacements connus de ce corps. */
    points: async (key) => [...await bodies.get(key) || []].filter(([, v]) => v),
    /** L'item et la matrice qui le pose sur ce corps, ou null (emplacement jamais vu, vêtement, item illisible). */
    async place(key, id) {
      const [it, points] = await Promise.all([item(id), bodies.get(key)]), k = it && points?.get(it.at);
      return k ? { it, m: mul(k, inv(it.seat)) } : null;
    },
    /** Le même, en morceau d'OBJ déjà posé : pour l'éditeur de Roblox. */
    async part(key, id) {
      const { it, m } = await this.place(key, id) || {};
      if (!it) return null;
      const { lo, hi } = box(it.list.map(v => at(m, v)));
      return { block: move(it.block, m), name: it.name, mtl: it.mtl, textures: it.textures, lo, hi };
    }
  };
}
