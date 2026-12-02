// Aperçu 3D des miniatures (content/avatar-3d.js) : la caméra et la lecture du modèle.
// Usage : node tools/test-avatar3d.mjs
import { readFileSync } from 'node:fs';
const code = readFileSync(new URL('../src/content/avatar-3d.js', import.meta.url), 'utf8');
new Function(code)();
const { cameraFor, parseObj, parseMtl, cdn } = globalThis.RoNote3D;
let passed = 0, failed = 0;
const check = (l, ok) => { if (ok) { passed++; console.log('  ✓ ' + l); } else { failed++; console.error('  ✗ ' + l); } };
const near = (a, b, e = 1e-3) => a.every((x, i) => Math.abs(x - b[i]) < e);

// Le JSON 3D réel du compte de test (1er déc.) : la caméra de Roblox pour les réglages enregistrés.
const meta = { camera: { position: { x: -12.1725, y: 106.422, z: -5.2174 }, fov: 28.4547 },
  aabb: { min: { x: -2.07837, y: 99.913, z: -1.46576 }, max: { x: 1.1865, y: 105.864, z: 1.79366 } } };
const saved = { fov: 28.4547, rot: -0.85, dist: 1 };
const c = cameraFor(meta, 2, saved, saved);
check('réglages enregistrés : la caméra de Roblox retrouvée', near(c.eye, [-12.1725, 106.422, -5.2174]));
const far = cameraFor(meta, 2, { ...saved, dist: 2 }, saved);
const d = (cam) => Math.hypot(cam.eye[0] - cam.at[0], cam.eye[1] - cam.at[1], cam.eye[2] - cam.at[2]);
check('distance ×2 : caméra deux fois plus loin', Math.abs(d(far) / d(c) - 2) < 1e-6);
const wide = cameraFor(meta, 2, { ...saved, fov: 45 }, saved);
check('champ plus large : caméra plus proche (même cadrage)', d(wide) < d(c));
const turned = cameraFor(meta, 2, { ...saved, rot: saved.rot + 90 }, saved);
check('rotation de 90° : même distance, autre côté', Math.abs(d(turned) - d(c)) < 1e-6 && !near(turned.eye, c.eye, 0.5));
const head = cameraFor(meta, 1, { fov: 28, rot: 0, dist: 1 }, saved);
check('tête : visée plus haut que le centre', head.at[1] > c.at[1]);

const g = parseObj('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nvt 0 0\nvn 0 0 1\nusemtl a\nf 1/1/1 2/1/1 3/1/1 4/1/1\n');
check('un quadrilatère : deux triangles', g.length === 1 && g[0].mtl === 'a' && g[0].data.length === 6 * 8);
const m = parseMtl('newmtl a\nKd 0.5 0.5 0.5\nmap_Kd abc\nd 0.4\n');
check('matériau : couleur, texture, opacité', m.a.map === 'abc' && m.a.d === 0.4 && m.a.kd[0] === 0.5);
check('empreinte → serveur t0 à t7', /^https:\/\/t[0-7]\.rbxcdn\.com\/abc$/.test(cdn('abc')));

console.log(`\n${passed} réussis, ${failed} échoués`);
process.exit(failed ? 1 : 0);
