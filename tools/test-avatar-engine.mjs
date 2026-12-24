// Le moteur d'avatar (src/avatar) : lecture des modèles et des maillages, pose des accessoires.
// Usage : node tools/test-avatar-engine.mjs
import { lz4, readModel, walk } from '../src/avatar/rbxm.js';
import { readMesh } from '../src/avatar/mesh.js';
import { fitting, fit, frameOf, move, box } from '../src/avatar/item.js';
import { ACC, wear, heavy, bodyKey, forRoblox } from '../src/avatar/outfit.js';
import { cabine } from '../src/background/cabine.js';
import { readAccessory, readRig, seat, pose, mul, mat, idle } from '../src/avatar/engine.js';
let passed = 0, failed = 0;
const check = (l, ok) => { if (ok) { passed++; console.log('  ✓ ' + l); } else { failed++; console.error('  ✗ ' + l); } };
const throws = (f) => { try { f(); return false; } catch { return true; } };
const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-5);
const enc = (s) => new TextEncoder().encode(s);

const packed = Uint8Array.from([0x35, 97, 98, 99, 3, 0, 0x10, 33]);          // « abc », recopié 9 fois, puis « ! »
check('LZ4 : littéraux et recopie qui se chevauche', new TextDecoder().decode(lz4(packed, 13)) === 'abcabcabcabc!');
check('LZ4 abîmé : refusé, pas de boucle ni de débordement', throws(() => lz4(Uint8Array.from([0x05, 9, 0]), 20)));

const cf = (x, y, z) => `<CoordinateFrame name="CFrame"><X>${x}</X><Y>${y}</Y><Z>${z}</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame>`;
const item = (cls, name, props, kids = '') => `<Item class="${cls}" referent="R"><Properties><string name="Name">${name}</string>${props}</Properties>${kids}</Item>`;
const hat = (extra = '') => readModel(enc(`<roblox version="4">${item('Accessory', 'A &amp; B', '', item('Part', 'Handle', '',
  item('SpecialMesh', 'Mesh', '<Content name="MeshId"><url>http://www.roblox.com/asset/?id=12</url></Content><Content name="TextureId"><url>rbxassetid://34</url></Content><Vector3 name="Scale"><X>2</X><Y>2</Y><Z>2</Z></Vector3>')
  + item('Attachment', 'HatAttachment', cf(0, -0.4, 0.1)) + extra))}</roblox>`));
const a = readAccessory(hat());
check('accessoire XML : nom, maillage, texture, échelle, attache', a.name === 'A & B' && a.mesh === 12 && a.texture === 34 && a.scale[0] === 2 && a.at === 'HatAttachment');
check('un vêtement 3D n\'est pas posé comme un chapeau', readAccessory(hat(item('WrapLayer', 'W', ''))) === null);
check('un fichier qui n\'est pas un modèle : refusé', throws(() => readModel(enc('<!doctype html>'))));

const J = { HumanoidRootPart: ['Root'], LowerTorso: ['Root', 'Waist', 'LeftHip', 'RightHip'], UpperTorso: ['Waist', 'Neck', 'LeftShoulder', 'RightShoulder'], Head: ['Neck'] };
for (const s of ['Left', 'Right']) Object.assign(J, { [s + 'UpperArm']: [s + 'Shoulder', s + 'Elbow'], [s + 'LowerArm']: [s + 'Elbow', s + 'Wrist'], [s + 'Hand']: [s + 'Wrist'], [s + 'UpperLeg']: [s + 'Hip', s + 'Knee'], [s + 'LowerLeg']: [s + 'Knee', s + 'Ankle'], [s + 'Foot']: [s + 'Ankle'] });
const body = (skip) => readModel(enc(`<roblox version="4">${Object.entries(J).filter(([n]) => n !== skip).map(([n, js]) => item('Part', n, '',
  js.map((j, i) => item('Attachment', j + 'RigAttachment', cf(0, i ? 1 : -1, 0))).join('') + (n === 'Head' ? item('Attachment', 'HatAttachment', cf(0, 0.6, 0)) : ''))).join('')}</roblox>`));
const rig = readRig(body()), s = seat(rig, a), at = (m, f) => mul(m, f).slice(12, 15);
check('les deux points d\'attache coïncident', s.part === 'Head' && near(at(s.m, a.frame), [0, 0.6, 0]));
check('un point d\'attache absent du corps : null', seat(rig, { ...a, at: 'TailAttachment' }) === null);
check('un corps incomplet est refusé', throws(() => readRig(body('LeftFoot'))));
const joined = (w) => near(at(w.UpperTorso, rig.parts.UpperTorso.at.NeckRigAttachment), at(w.Head, rig.parts.Head.at.NeckRigAttachment));
check('le cou reste joint, au repos et en mouvement', joined(pose(rig)) && joined(pose(rig, idle(1.3))) && !near(pose(rig).Head, pose(rig, idle(1.3)).Head));
check('une rotation lue par lignes, rangée par colonnes', near(mat({ p: [7, 8, 9], r: [1, 2, 3, 4, 5, 6, 0, 0, 1] }), [1, 4, 0, 0, 2, 5, 0, 0, 3, 6, 1, 0, 7, 8, 9, 1]));

const v1 = readMesh(enc('version 1.00\n1\n[2,0,0][0,1,0][0.25,0.25][0,2,0][0,1,0][0,0][0,0,2][0,1,0][1,1]'));
check('maillage 1.00 : moitié de taille, texture retournée', v1.index.length === 3 && v1.data[0] === 1 && v1.data[7] === 0.75);
const v2 = (ref) => { const b = new Uint8Array(13 + 12 + 40 * 3 + 12), d = new DataView(b.buffer); b.set(enc('version 2.00\n')); d.setUint16(13, 12, true); b[15] = 40; b[16] = 12; d.setUint32(17, 3, true); d.setUint32(21, 1, true); d.setFloat32(25, NaN, true); [0, 1, ref].forEach((x, i) => d.setUint32(145 + i * 4, x, true)); return b; };
check('maillage 2.00 : un sommet vide (NaN) est mis à zéro', readMesh(v2(2)).data[0] === 0);
check('maillage abîmé, tronqué ou compressé : refusé', throws(() => readMesh(v2(9))) && throws(() => readMesh(v2(2).subarray(0, 60))) && throws(() => readMesh(enc('version 7.00\nxxxx'))));
check('squelette parcouru en entier', [...walk(body())].length > 40);

/* Poser sur le vrai corps : un faux Roblox, un avatar aux tailles inégales, un accessoire caché puis retrouvé. */
{
  const spin = (a) => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
  const go = (m, v) => [0, 1, 2].map(i => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i]);
  const shape = [[-1, -0.5, -0.4], [1, 0.5, 0.4], [0.3, -0.5, 0.4], [-0.7, 0.2, -0.4], [0.5, 0.1, 0.3]];
  const obj = (name, list) => `g ${name}\n\n${list.map(v => 'v ' + v.join(' ') + ' 1 1 1 1 ').join('\n')}\n\nvn 0 1 0\n\nvt 0 0\n\nusemtl ${name}Mtl\nf 1/1/1 2/1/1 3/1/1\n`;
  const CF = (tag, m) => `<CoordinateFrame name="CFrame"><X>${m.p[0]}</X><Y>${m.p[1]}</Y><Z>${m.p[2]}</Z>${m.r.map((x, i) => `<R${Math.floor(i / 3)}${i % 3}>${x}</R${Math.floor(i / 3)}${i % 3}>`).join('')}</CoordinateFrame>`;
  const D = {   // id : emplacement, place de la pièce, place de son point d'attache, taille, vraie place si elle diffère
    1: ['HatAttachment', { p: [40, -3, 12], r: spin(0.7) }, { p: [0, -0.4, 0.1], r: spin(0) }, 1],
    2: ['HatAttachment', { p: [-9, 5, 60], r: spin(-2) }, { p: [0.2, 0.3, 0], r: spin(1.57079633) }, 1.3],
    3: ['NeckAttachment', { p: [1, 2, 3], r: spin(0) }, { p: [0, 0, 0], r: spin(0) }, 0.8],
    4: ['HatAttachment', { p: [1, 2, 3], r: spin(1) }, { p: [0, 0.1, 0], r: spin(0) }, 1, { p: [7, 7, 7], r: spin(0) }]
  };
  const list = (id) => shape.map(v => v.map((x, k) => (x + (id === 4 && k === 0 ? 3 : 0)) * D[id][3]));   // le 4 : un ancien maillage, pas centré
  const world = (id) => list(id).map(v => go(mat(D[id][4] || D[id][1]), v));
  const soup = (id) => enc('version 1.01\n1\n' + [0, 1, 2, 3, 4, 0].map(i => `[${shape[i].map((x, k) => x + (id === 4 && k === 0 ? 3 : 0)).join(',')}][0,1,0][0,0,0]`).join(''));
  const net = (broken = 0) => ({
    json: async (u) => { const id = /assetId=(\d+)/.exec(u)?.[1]; return id ? { state: 'Completed', imageUrl: 'm' + id } : { obj: 'o' + u.slice(1), mtl: 'x', textures: ['t'] }; },
    text: async (h) => (h[0] === 'o' ? obj('Handle1', world(Number(h.slice(1)))) : 'newmtl Handle1Mtl\n'),
    bytes: async (id) => { if (id === broken) throw new Error('401'); if (id > 100) return soup(id - 100); const [at, h, a, s] = D[id];
      return enc(`<roblox version="4">${item('Accessory', 'A', '', item('Part', 'Handle', CF('CFrame', h) + `<Vector3 name="size"><X>${2 * s}</X><Y>${s}</Y><Z>${0.8 * s}</Z></Vector3>`,
        item('SpecialMesh', 'M', `<Content name="MeshId"><url>rbxassetid://${id + 100}</url></Content><Vector3 name="Scale"><X>${s}</X><Y>${s}</Y><Z>${s}</Z></Vector3>`) + item('Attachment', at, CF('CFrame', a))))}</roblox>`); }
  });
  // La tête du joueur : à 105 de haut, 0,84 × 0,97 × 0,92.
  const head = [0.84, 0, 0, 0, 0, 0.97, 0, 0, 0, 0, 0.92, 0, 0.5, 105, -0.1, 1], unseat = (id, v) => go(head, go(invert(mul(mat(D[id][4] || D[id][1]), mat(D[id][2]))), v));
  const invert = (m) => { const t = (i) => -(m[i * 4] * m[12] + m[i * 4 + 1] * m[13] + m[i * 4 + 2] * m[14]); return [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, t(0), t(1), t(2), 1]; };
  const worn = (id) => obj('Handle' + id, world(id).map(v => unseat(id, v))), read = (b) => [...b.matchAll(/^v (\S+) (\S+) (\S+)/gm)].map(m => m.slice(1, 4).map(Number));
  const same = (a, b) => a.length === b.length && a.every((v, i) => v.every((x, k) => Math.abs(x - b[i][k]) < 0.002));
  const f = fitting(net());
  check('aucune tenue apprise : null', await f.part('k', 2) === null);
  check('un chapeau porté est reconnu dans l\'avatar', JSON.stringify(await f.learn('k', [obj('Handle9', shape.slice(1)), worn(1)], [1])) === '[[1,1]]');
  check('un chapeau jamais porté tombe juste, tailles inégales comprises', same(read((await f.part('k', 2)).block), read(worn(2))));
  check('un ancien item dont la place écrite est fausse tombe juste aussi', same(read((await f.part('k', 4)).block), read(worn(4))));
  check('emplacement jamais vu sur ce corps : null, Roblox dessine', await f.part('k', 3) === null);
  check('item illisible : null', await (async () => { const g = fitting(net(2)); await g.learn('k', [worn(1)], [1]); return g.part('k', 2); })() === null);
  const wrong = obj('Handle2', world(2).map(v => unseat(2, v)).map(([x, y, z]) => [x, y + 0.5, z]));
  check('deux chapeaux qui se contredisent : emplacement laissé à Roblox', await (async () => { const g = fitting(net()); await g.learn('k', [worn(1), wrong], [1, 2]); return g.part('k', 4); })() === null);
  check('objets différents ou tout plats : pas de correspondance', fit(shape, shape.map((v, i) => (i ? v : [9, 9, 9]))) === null && fit(shape.map(v => [v[0], v[1], 0]), shape) === null);
  check('une normale reste de longueur 1 sous des tailles inégales', (() => { const n = /vn (.*)/.exec(move('vn 0.6 0.8 0', head))[1].split(' ').map(Number); return Math.abs(Math.hypot(...n) - 1) < 1e-3 && n[0] > 0.6; })());
  // Relevé sur de vrais items le 24/12 : 22 sur 29 laissent leur taille à 1 × 1 × 1, et le modèle est pourtant à sa place.
  const lazy = { world: mat({ p: [40, -3, 12], r: spin(0.7) }), size: [1, 1, 1], offset: [0, 0, 0], scale: [1, 1, 1] }, there = shape.map(v => go(lazy.world, v));
  check('taille jamais remplie : posé quand même ; une MeshPart, elle, doit correspondre', frameOf(there, lazy) === lazy.world && frameOf(there, { ...lazy, scale: null }) === null);
  check('place introuvable : null', frameOf(shape.map(v => [v[0] + 1, v[1], v[2]]), { world: mat(null), size: [2, 1, 0.8], offset: [0, 0, 0], scale: [1, 1, 1] }) === null && box(shape).size[0] === 2);
}

/* La cabine d'essayage : ce qui se porte ensemble, et ce que le service worker accepte de demander. */
{
  const hat = (id) => ({ id, type: 8 }), ids = (l) => l && l.map(a => a.id).join();
  const ten = Array.from({ length: 9 }, (_, i) => hat(i + 1)).concat({ id: 10, type: 41 });
  check('dix accessoires, cheveux compris : le onzième est refusé, un pantalon non', wear(ten, hat(11)) === null && wear(ten, { id: 12, type: 12 }).length === 11);
  check('un pantalon remplace l\'autre, deux chapeaux se cumulent', ids(wear([{ id: 1, type: 12 }, hat(2)], { id: 3, type: 12 })) === '2,3' && ids(wear([hat(1)], hat(2))) === '1,2');
  check('un vêtement 3D passe au-dessus des autres', wear([{ id: 1, type: 66, meta: { order: 4, version: 1 } }], { id: 2, type: 64 })[1].meta.order === 5);
  const m = { scales: {}, playerAvatarType: 'R15' };
  check('Roblox ne redessine pas pour un chapeau posé ici, mais pour un pantalon', ACC.has(41) && heavy([hat(1)], new Set()) === heavy([], new Set()) && heavy([hat(1)], new Set([1])) !== heavy([], new Set()) && heavy([{ id: 1, type: 12 }], new Set()) !== heavy([], new Set()));
  check('les points d\'attache suivent le corps, pas les vêtements', bodyKey([{ id: 1, type: 12 }], m) === bodyKey([], m) && bodyKey([{ id: 1, type: 27 }], m) !== bodyKey([], m));
  check('Roblox ne reçoit que l\'id et l\'ordre', JSON.stringify(forRoblox([{ id: 1, type: 8, name: 'x', price: 3 }])) === '[{"id":1}]');
  const calls = [], real = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => { calls.push([u, o]); const no = o.method === 'POST' && !o.headers['x-csrf-token']; return new Response('{"success":true}', { status: no ? 403 : 200, headers: no ? { 'x-csrf-token': 'jeton' } : {} }); };
  for (const url of ['https://evil.example/', 'https://trades.roblox.com/v1/trades/1', 'https://avatar.roblox.com.evil.example/v4/avatar?', 'https://assetdelivery.roblox.com/v2/assetId/1/../x']) await cabine({ op: 'get', url });
  await cabine({ op: 'save', assets: [] }); await cabine({ op: 'save', assets: 'x' });
  check('adresse inconnue ou tenue vide : rien ne part', calls.length === 0);
  const r = await cabine({ op: 'save', assets: [{ id: 5, type: 8 }, { id: 'x' }] });
  check('enregistrer : le jeton demandé puis rejoué, des ids propres', r.status === 200 && calls.length === 2 && calls[1][1].body === '{"assets":[{"id":5}]}');
  globalThis.fetch = real;
}

console.log(`\n${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
