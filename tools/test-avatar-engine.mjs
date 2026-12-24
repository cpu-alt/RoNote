// Le moteur d'avatar (src/avatar) : lecture des modèles et des maillages, pose des accessoires.
// Usage : node tools/test-avatar-engine.mjs
import { lz4, readModel, walk } from '../src/avatar/rbxm.js';
import { readMesh } from '../src/avatar/mesh.js';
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

console.log(`\n${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
