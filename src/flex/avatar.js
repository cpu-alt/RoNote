/**
 * ==========================================================================
 *  STUDIO AVATAR (7 déc.)
 * --------------------------------------------------------------------------
 *  Le bouton sous l'avatar de roblox.com/my/avatar ouvre le Studio Flex en
 *  mode avatar. Deux onglets :
 *
 *  - Studio photo (l'onglet principal) : un studio à soi pour se faire une
 *    photo de profil, une bannière, une story. L'avatar en 3D sous l'angle
 *    qu'on veut (caméra libre : rotation, élévation, objectif), éclairé
 *    (couleur, direction, puissance), avec aura, rayons, étincelles, reflet,
 *    des images importées (stickers, logos…) devant ou derrière lui, un
 *    filtre photo, et des « looks » tout prêts. Exporté en image, vidéo ou
 *    GIF. Rien de tout cela ne part chez Roblox ni ailleurs.
 *  - Miniature Roblox : ce que Roblox affiche partout (pose, champ de vision,
 *    rotation, distance ; corps entier et tête). « Enregistrer sur Roblox »
 *    l'écrit sur le compte.
 *
 *  Les appels Roblox passent par le service worker (`ronote:avatar`). Le
 *  modèle 3D (avatar3d.js) est lu une fois ; sa caméra est celle des réglages
 *  enregistrés AU MOMENT de la lecture (`metaSaved`), qu'un enregistrement ne
 *  change pas : la caméra calculée reste juste sans relire le modèle.
 * ==========================================================================
 */
import { B } from '../common/shim.js';
import { t } from '../common/i18n.js';
import { send } from '../common/ui.js';
import { escapeHtml } from '../common/utils.js';
import { load as load3d, view as view3d, cameraFor } from './avatar3d.js';
import { GALLERY } from './backgrounds.js';

const TAU = Math.PI * 2;
export const PERIOD = 6000;                       // une rotation complète, un flottement
const FORMATS = { pfp: [1080, 1080], square: [1080, 1080], portrait: [1080, 1350], story: [1080, 1920], banner: [1500, 600] };
// shortcut: bornes relevées sur l'app Roblox (aucune API ne les publie) ; le service worker borne pareil
const RANGE = { fov: [15, 45, 0.1], rot: [-60, 60, 0.5], dist: { 2: [1, 2, 0.01], 1: [0.5, 2, 0.01] } };
const PRESETS = [
  ['Défaut', { fov: 30, rot: 0, dist: 1 }],
  ['Trois-quarts', { fov: 30, rot: -32, dist: 1 }],
  ['Profil', { fov: 30, rot: -60, dist: 1 }],
  ['Grand angle', { fov: 45, rot: -12, dist: 1 }],
  ['Téléobjectif', { fov: 15, rot: 0, dist: 1 }],
  ['Recul', { fov: 30, rot: 0, dist: 1.6 }]
];
const HALOS = ['#4d9fff', '#2fd070', '#f5c542', '#ff4d8d', '#a78bfa', '#ffffff'];
const LIGHTS = ['#ffffff', '#fff1dc', '#ffb46b', '#bfe6ff', '#ff4d8d', '#4dd2ff'];
const FILTERS = {
  none: ['Aucun', ''],
  neon: ['Néon', 'saturate(1.55) contrast(1.12)'],
  bw: ['N&B', 'grayscale(1) contrast(1.18)'],
  warm: ['Chaud', 'sepia(.22) saturate(1.25) contrast(1.05)'],
  cold: ['Froid', 'saturate(.85) hue-rotate(10deg) brightness(1.04) contrast(1.05)'],
  retro: ['Rétro', 'sepia(.45) saturate(1.3) contrast(.92) brightness(1.03)'],
  cine: ['Cinéma', 'contrast(1.22) saturate(.8) brightness(.96)']
};
// Les angles de caméra tout prêts du studio photo.
const ANGLES = [
  ['Face', { yaw: 0, pitch: 6 }], ['Trois-quarts', { yaw: -35, pitch: 8 }], ['Profil', { yaw: -90, pitch: 4 }],
  ['Dos', { yaw: 180, pitch: 6 }], ['Plongée', { yaw: -20, pitch: 40 }], ['Contre-plongée', { yaw: 15, pitch: -15 }]
];
// Les looks : un style complet en un clic (le fond, la lumière, les effets, le filtre), sans toucher au cadrage.
const LOOKS = [
  ['Studio', { bg: 'studio', halo: '#ffffff', aura: true, rays: false, sparks: false, glow: false, light: '#fff1dc', lightAngle: -40, lightPower: 30, filter: 'none', vignette: 35, grain: false }],
  ['Néon', { bg: 'synthwave', halo: '#ff4d8d', aura: true, rays: false, sparks: true, glow: true, light: '#4dd2ff', lightAngle: 60, lightPower: 55, filter: 'neon', vignette: 30, grain: false }],
  ['Or', { bg: 'gold', halo: '#f5c542', aura: true, rays: true, sparks: true, glow: true, light: '#ffd27a', lightAngle: -30, lightPower: 45, filter: 'warm', vignette: 25, grain: false }],
  ['Glace', { bg: 'aurora', halo: '#9ad8ff', aura: true, rays: false, sparks: true, glow: true, light: '#cfeaff', lightAngle: 30, lightPower: 40, filter: 'cold', vignette: 30, grain: false }],
  ['Ombre', { bg: 'carbon', halo: '#a78bfa', aura: true, rays: false, sparks: false, glow: true, light: '#b9a6ff', lightAngle: 90, lightPower: 50, filter: 'cine', vignette: 60, grain: true }],
  ['Feu', { bg: 'night', halo: '#ff6a2b', aura: true, rays: true, sparks: true, glow: true, light: '#ff9a4d', lightAngle: -70, lightPower: 55, filter: 'warm', vignette: 45, grain: false }],
  ['Rétro', { bg: 'golden', halo: '#ffb46b', aura: false, rays: false, sparks: false, glow: false, light: '#ffd9a8', lightAngle: -50, lightPower: 35, filter: 'retro', vignette: 40, grain: true }],
  ['Rich', { bg: 'cash', halo: '#2fd070', aura: true, rays: true, sparks: false, glow: true, light: '#d6ffe6', lightAngle: -30, lightPower: 30, filter: 'none', vignette: 30, grain: false }]
];
const LOOK = {
  format: 'pfp', source: '3d', frame: 2, pose: 0, x: 0, lift: 0, size: 100,
  yaw: 0, pitch: 6, fov: 30,
  light: '#fff1dc', lightAngle: -40, lightPower: 30,
  halo: '#4d9fff', aura: true, rays: false, sparks: false, glow: true, floor: true, mirror: false,
  spin: false, float: false,
  filter: 'none', vignette: 25, grain: false,
  caption: '', name: false, sign: true,
  shut: ['amb', 'cam', 'light', 'fx', 'retouch', 'images', 'text']      // les sections repliées
};
const FMT = { size: v => v + '%', lift: v => String(v), yaw: v => v + '°', pitch: v => v + '°', fov: v => v + '°', lightAngle: v => v + '°', lightPower: v => v + '%', vignette: v => v + '%' };
const LAYERS_MAX = 12;
const KEYS = ['fov', 'rot', 'dist'];
const UNIT = { fov: '°', rot: '°', dist: '%' };
const show = (k, v) => (k === 'dist' ? String(Math.round(v * 100)) : v.toFixed(1));
const readNum = (k, s) => { const n = Number(String(s).replace(',', '.')); return k === 'dist' ? n / 100 : n; };
const rangeOf = (k, type) => (k === 'dist' ? RANGE.dist[type] : RANGE[k]);
const clampTo = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
const wrap180 = (v) => ((v + 180) % 360 + 360) % 360 - 180;
const same = (a, b) => KEYS.every(k => Math.abs(a[k] - b[k]) < 1e-6) && a.emote === b.emote;

const A = {
  ctx: null, me: { id: 0, name: '', displayName: '' },
  custom: new Map(), emotes: [], names: new Map(),
  saved: {}, cur: {}, type: 2,
  tab: 'scene', preview: '3d', tool: 'move', busy: false,
  model: null, metaSaved: undefined, render: null, glc: null, failed3d: false,
  roblox: { 1: null, 2: null }, robloxUrl: { 1: '', 2: '' },
  look: { ...LOOK }, logo: null, temp: null, litc: null, tween: null, span: { x: 0, y: 0 }, lay: null,
  layers: [], sel: '', poses: new Map()
};
const POSES_MAX = 16;

const $ = (s) => document.querySelector(s);

/* ================================ données ================================ */

const ask = (op, extra = {}) => send({ type: 'ronote:avatar', op, ...extra }).catch(e => ({ error: e?.message || String(e) }));

function stateOf(type) {
  const c = A.custom.get(type);
  return { emote: Number(c?.emoteAssetId) || 0, fov: c?.camera?.fieldOfViewDeg ?? 30, rot: c?.camera?.yRotDeg ?? 0, dist: c?.camera?.distanceScale ?? 1 };
}

/** Le rendu de Roblox pour un type (2 corps, 1 tête) : l'adresse, puis l'image (le CDN l'autorise à toute page). */
async function fetchRoblox(type) {
  const r = await ask('thumb', { userId: A.me.id, kind: type === 2 ? 'avatar' : 'avatar-headshot' });
  const th = r?.thumb;
  if (!th?.imageUrl || th.state !== 'Completed') return '';
  if (th.imageUrl !== A.robloxUrl[type]) {
    const blob = await fetch(th.imageUrl).then(x => (x.ok ? x.blob() : null)).catch(() => null);
    const bmp = blob && await createImageBitmap(blob).catch(() => null);
    if (bmp) { A.roblox[type]?.close?.(); A.roblox[type] = bmp; A.robloxUrl[type] = th.imageUrl; }
  }
  return th.imageUrl;
}

/** Le JSON 3D par le service worker (la session), puis ses fichiers sur le CDN. */
async function readMeta(userId) {
  for (let n = 0; n < 12; n++) {
    const r = (await ask('meta3d', { userId }))?.meta;
    if (r?.state === 'Completed' && r.imageUrl) return fetch(r.imageUrl).then(x => x.json());
    if (r?.state && r.state !== 'Pending') throw new Error(r.state);
    await new Promise(res => setTimeout(res, 1500));
  }
  throw new Error('3D');
}

async function load3D() {
  try {
    const c = A.custom.get(2)?.camera;
    const savedNow = c ? { fov: c.fieldOfViewDeg, rot: c.yRotDeg, dist: c.distanceScale } : undefined;
    const model = await load3d(A.me.id, readMeta);
    A.glc = document.createElement('canvas');
    A.render = view3d(A.glc, model);
    A.model = model; A.metaSaved = savedNow;
  } catch {
    A.failed3d = true;
    if (A.preview === '3d') A.preview = 'roblox';
    if (A.look.source === '3d') A.look.source = 'roblox';
  }
  syncUi();
  A.ctx.redraw();
}

/* ============================== le dessin ============================== */

/** La taille de la carte, en unités (le Studio la dessine ×2). */
export function size() {
  if (A.tab === 'roblox') return { W: 1080, H: 1080 };
  const [W, H] = FORMATS[A.look.format] || FORMATS.square;
  return { W, H };
}
const can3d = () => A.look.source === '3d' && !!A.render;
export const animated = () => A.tab === 'scene' && ((A.look.spin && can3d()) || A.look.float || A.look.rays || A.look.sparks);
/** La photo de profil s'affiche en rond (comme Discord et Roblox la montreront) ; l'image exportée reste carrée. */
export const round = () => A.tab === 'scene' && A.look.format === 'pfp';

/** La caméra libre du studio photo (+ `spin` degrés de rotation). */
const photoCam = (spin = 0) => ({ fov: A.look.fov, rot: A.look.yaw + spin, dist: 1, pitch: A.look.pitch });

/**
 * L'avatar, carré, `px` pixels de côté : le modèle 3D filmé avec la caméra `cam`, ou le rendu de Roblox.
 * Rend une image à dessiner, ou null tant que rien n'est prêt.
 */
function avatarImage(type, source, px, cam) {
  if (source === 'pose') return A.poses.get(`${type}:${A.look.pose}`)?.img || A.roblox[type] || null;
  if (source === '3d' && A.render) {
    const c = cameraFor(A.model.meta, type, cam, A.metaSaved);
    const side = Math.max(64, Math.min(1600, Math.round(px)));
    A.render(c, cam.fov, { w: side, h: side });
    return A.glc;
  }
  return A.roblox[type] || (A.render ? avatarImage(type, '3d', px, cam) : null);
}

/**
 * L'éclairage du studio, posé sur la silhouette (3D comme rendu Roblox) : la couleur de la lumière du côté
 * d'où elle vient, une ombre douce de l'autre.
 */
function lit(img, px) {
  const L = A.look, p = L.lightPower / 100;
  px = Math.max(16, Math.min(1600, Math.round(px)));
  const c = A.litc ||= document.createElement('canvas');
  if (c.width !== px) Object.assign(c, { width: px, height: px });
  const g = c.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, px, px);
  g.drawImage(img, 0, 0, px, px);
  if (p <= 0) return c;
  g.globalCompositeOperation = 'source-atop';
  const a = L.lightAngle * Math.PI / 180, vx = Math.sin(a), vy = -Math.cos(a), r = px * 0.42, m = px / 2;
  const gr = g.createLinearGradient(m + vx * r, m + vy * r, m - vx * r, m - vy * r);
  gr.addColorStop(0, hexA(L.light, 0.62 * p)); gr.addColorStop(0.45, hexA(L.light, 0));
  gr.addColorStop(0.55, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${0.5 * p})`);
  g.fillStyle = gr; g.fillRect(0, 0, px, px);
  g.globalCompositeOperation = 'source-over';
  return c;
}

/** Dessine la carte dans `canvas` (taille au choix, proportions de size()), à l'instant `tt` de la boucle. */
export function draw(canvas, tt = 0) {
  const { W, H } = size(), k = canvas.width / W;
  const g = canvas.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingQuality = 'high';
  const glass = [];

  if (A.tab === 'roblox') {
    // La miniature telle que Roblox la cadre : l'avatar seul, sur un fond neutre de studio photo.
    const bg = g.createRadialGradient(canvas.width / 2, canvas.height * 0.3, 0, canvas.width / 2, canvas.height * 0.45, canvas.width * 0.8);
    bg.addColorStop(0, '#34497a'); bg.addColorStop(1, '#121a2e');
    g.fillStyle = bg; g.fillRect(0, 0, canvas.width, canvas.height);
    const img = avatarImage(A.type, A.preview, canvas.width, A.cur[A.type]);
    if (img) g.drawImage(img, 0, 0, canvas.width, canvas.height);
    else waiting(g, canvas.width, canvas.height);
    return { glass };
  }

  const L = A.look, type = L.frame;
  const bob = L.float ? Math.sin(tt * TAU) * H * 0.014 : 0;
  const spin = L.spin && can3d() ? tt * 360 : 0;
  const cam = photoCam();
  const lay = A.lay = place(W, H, type, L.source, cam);
  const { cx, cy, vw, vh, side, ix, iy, feet } = lay;
  g.scale(k, k);

  // Rayons : douze faisceaux qui tournent d'un douzième de tour par boucle (la boucle ne saute pas).
  const hx = cx, hy = cy - vh * 0.08 + bob;
  if (L.rays) {
    g.save();
    g.translate(hx, hy);
    g.rotate(tt * TAU / 12);
    const R = Math.max(vh, vw) * 1.05;
    const f = g.createRadialGradient(0, 0, vh * 0.08, 0, 0, R);
    f.addColorStop(0, hexA(L.halo, 0.32)); f.addColorStop(1, hexA(L.halo, 0));
    g.fillStyle = f;
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      g.beginPath(); g.moveTo(0, 0);
      g.arc(0, 0, R, a - 0.09, a + 0.09);
      g.closePath(); g.fill();
    }
    g.restore();
  }
  // L'aura : un halo doux derrière l'avatar.
  if (L.aura) {
    const r = Math.max(vh * 0.62, vw * 0.8);
    const f = g.createRadialGradient(hx, hy, 0, hx, hy, r);
    f.addColorStop(0, hexA(L.halo, 0.5)); f.addColorStop(0.45, hexA(L.halo, 0.2)); f.addColorStop(1, hexA(L.halo, 0));
    g.fillStyle = f; g.fillRect(hx - r, hy - r, r * 2, r * 2);
  }
  for (const ly of A.layers) if (!ly.front) drawLayer(g, ly, W, H);
  if (L.sparks) sparks(g, lay, tt, false);
  // L'ombre au sol, juste sous les pieds mesurés : plus petite et plus pâle quand l'avatar flotte haut.
  if (L.floor && type === 2) {
    const up = L.float ? 1 + bob / (H * 0.014) * 0.12 : 1;
    const rx = vw * 0.62 * up, ry = rx * 0.15;
    g.save(); g.translate(cx, feet - ry * 0.25); g.scale(1, ry / rx);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    f.addColorStop(0, `rgba(0,0,0,${0.6 * up})`); f.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = f; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill();
    g.restore();
  }

  // L'avatar, éclairé, avec son contour et son reflet : refait seulement quand quelque chose le change
  // (un fond animé, des étincelles ou un flottement le redessinent tel quel, sans refaire la 3D ni le flou).
  const sp = avatarSprite(type, L.source, side * k, spin ? photoCam(spin) : cam);
  if (sp) {
    const u = side / sp.px, y = iy + bob;
    if (sp.m) {
      g.save(); g.translate(0, feet * 2); g.scale(1, -1);
      g.drawImage(sp.m, ix, iy, side, side);
      g.restore();
    }
    g.drawImage(sp.c, ix - sp.pad * u, y - sp.pad * u, (sp.px + sp.pad * 2) * u, (sp.px + sp.pad * 2) * u);
  } else {
    waiting(g, W, H);
  }
  if (L.sparks) sparks(g, lay, tt, true);
  for (const ly of A.layers) if (ly.front) drawLayer(g, ly, W, H);

  // Les textes : la légende (dans un bloc de verre), le pseudo, la signature.
  const font = (sz, w = 800) => `${w} ${sz}px "Onest", system-ui, sans-serif`;
  // Bannière, avatar sur un côté : le texte va au milieu de l'autre côté. Sinon, en haut, au centre.
  const banner = L.format === 'banner' && lay.side3 !== 0;
  const textX = !banner ? W / 2 : lay.side3 < 0 ? (cx + vw / 2 + W) / 2 : (cx - vw / 2) / 2;
  let ty = banner ? H * 0.44 : lay.top + 4;
  if (L.caption) {
    const sz = banner ? 64 : 54;
    g.font = font(sz);
    const tw = Math.min(g.measureText(L.caption).width, (banner ? W * 0.5 : W * 0.84));
    const pw = tw + sz * 1.1, ph = sz * 1.55;
    const px = textX - pw / 2, py = ty - ph / 2;
    glass.push({ x: px * k, y: py * k, w: pw * k, h: ph * k, r: ph / 2 * k });
    g.fillStyle = 'rgba(255,255,255,.05)'; g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 10 * k;
    g.fillText(L.caption, textX, ty + sz * 0.04, tw);
    g.shadowBlur = 0; g.shadowColor = 'transparent';
    ty += ph / 2 + 34;
  }
  if (L.name && A.me.name) {
    g.font = font(30, 700); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = hexA(L.halo === '#ffffff' ? '#cfd8ea' : L.halo, 0.95);
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8 * k;
    g.fillText('@' + A.me.name, textX, L.caption ? ty : (banner ? H * 0.5 : lay.top + 4));
    g.shadowBlur = 0; g.shadowColor = 'transparent';
  }
  if (L.sign) {
    // En bas à droite, ou à gauche quand l'avatar est à droite (il la cacherait).
    const sz = 22, y = H - 30, left = lay.side3 > 0;
    g.font = font(sz, 800); g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,255,255,.7)';
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6 * k;
    const lw = g.measureText('RoNote').width, x0 = left ? 34 : W - 34 - lw - 36;
    if (A.logo) g.drawImage(A.logo, x0, y - 15, 30, 30);
    g.fillText('RoNote', x0 + 36, y);
    g.shadowBlur = 0; g.shadowColor = 'transparent';
  }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.setTransform(1, 0, 0, 1, 0, 0);
  return { glass };
}

/**
 * L'avatar prêt à poser : éclairé, avec son contour lumineux (marge `pad` autour) et son reflet (`m`).
 * Gardé tant que rien ne le change : la clé dit tout ce dont il dépend.
 */
const SP = { key: '', c: null, m: null, px: 0, pad: 0 };
function avatarSprite(type, source, devPx, cam) {
  const L = A.look, px = Math.max(16, Math.min(1600, Math.round(devPx)));
  const key = [type, source, px, cam.fov, cam.rot, cam.pitch, source === 'pose' && L.pose, A.robloxUrl[type], !!A.render,
    L.light, L.lightAngle, L.lightPower, L.glow && L.halo, L.mirror && type === 2, A.poses.size].join('|');
  if (SP.key === key) return SP;
  const raw = avatarImage(type, source, px, cam);
  if (!raw) return null;
  const img = lit(raw, px), pad = L.glow ? Math.ceil(px * 0.05) : 0, n = px + pad * 2;
  softenCuts(img, px, bounds(type, source, cam));
  const c = SP.c ||= document.createElement('canvas');
  if (c.width !== n) Object.assign(c, { width: n, height: n });
  const g = c.getContext('2d');
  g.clearRect(0, 0, n, n);
  if (L.glow) {
    g.save(); g.shadowColor = hexA(L.halo, 0.9); g.shadowBlur = px * 0.025;
    g.drawImage(img, pad, pad); g.restore();
  }
  g.drawImage(img, pad, pad);
  SP.m = null;
  if (L.mirror && type === 2) {
    // Le reflet : l'avatar retourné sous ses pieds, qui s'efface vers le bas (en demi-résolution, il est flou de toute façon).
    const h = Math.max(16, Math.round(px / 2)), b = bounds(type, source, cam);
    const m = A.temp ||= document.createElement('canvas');
    if (m.width !== h) Object.assign(m, { width: h, height: h });
    const mg = m.getContext('2d');
    mg.globalCompositeOperation = 'source-over';
    mg.clearRect(0, 0, h, h);
    mg.drawImage(img, 0, 0, h, h);
    mg.globalCompositeOperation = 'destination-in';
    const fy = b.y1 * h, f = mg.createLinearGradient(0, fy, 0, fy - h * 0.35);
    f.addColorStop(0, 'rgba(0,0,0,.42)'); f.addColorStop(1, 'rgba(0,0,0,0)');
    mg.fillStyle = f; mg.fillRect(0, 0, h, h);
    mg.globalCompositeOperation = 'source-over';
    SP.m = m;
  }
  Object.assign(SP, { key, px, pad });
  return SP;
}

/**
 * Les rendus Roblox (miniature, pose) sont rognés serrés : un chapeau coupé net en haut ou sur un côté.
 * Ces bords-là s'effacent en dégradé, sans arête ni contour lumineux. Le bas (le buste) n'est pas touché :
 * il est posé sur le bord du cadre.
 */
function softenCuts(c, px, b) {
  const g = c.getContext('2d'), w = Math.round(px * 0.07);
  g.globalCompositeOperation = 'destination-out';
  for (const [on, x0, y0, x1, y1] of [[b.y0 < 0.02, 0, 0, 0, w], [b.x0 < 0.02, 0, 0, w, 0], [b.x1 > 0.98, px, 0, px - w, 0]]) {
    if (!on) continue;
    const f = g.createLinearGradient(x0, y0, x1, y1);
    f.addColorStop(0, 'rgba(0,0,0,1)'); f.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = f; g.fillRect(0, 0, px, px);
  }
  g.globalCompositeOperation = 'source-over';
}

/**
 * Les étincelles : des points de lumière qui montent autour de l'avatar en scintillant. Chacune fait un
 * nombre entier de montées par boucle : la vidéo et le GIF bouclent sans saut. Un tiers passe devant lui.
 */
function sparks(g, lay, tt, front) {
  const L = A.look, n = 30, spread = Math.max(lay.vw * 2.2, lay.vh * 0.9);
  for (let i = 0; i < n; i++) {
    if ((i % 3 === 0) !== front) continue;
    const r = (j) => { const v = Math.sin((i + 1) * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); };
    const speed = 1 + (i % 2), p = (r(1) + tt * speed) % 1;
    const x = lay.cx + (r(2) - 0.5) * spread + Math.sin(TAU * (p + r(3))) * lay.vw * 0.08;
    const y = lay.cy + lay.vh * 0.55 - p * lay.vh * 1.25;
    const a = Math.sin(Math.PI * p) * (0.55 + 0.45 * Math.sin(TAU * (tt * speed * 3 + r(4))));
    if (a <= 0.02) continue;
    const s = (3 + r(5) * 7) * lay.vh / 900;
    const f = g.createRadialGradient(x, y, 0, x, y, s * 3);
    f.addColorStop(0, `rgba(255,255,255,${a})`); f.addColorStop(0.25, hexA(L.halo, a * 0.8)); f.addColorStop(1, hexA(L.halo, 0));
    g.fillStyle = f; g.fillRect(x - s * 3, y - s * 3, s * 6, s * 6);
  }
}

/* --------------------------- les images importées --------------------------- */

function layerBox(ly, W, H) {
  const w = ly.s * W, h = w * (ly.img.naturalHeight || ly.img.height) / (ly.img.naturalWidth || ly.img.width || 1);
  return { x: ly.x * W, y: ly.y * H, w, h, a: ly.rot * Math.PI / 180 };
}
function drawLayer(g, ly, W, H) {
  if (!ly.img?.complete) return;
  const b = layerBox(ly, W, H);
  g.save(); g.translate(b.x, b.y); g.rotate(b.a);
  g.drawImage(ly.img, -b.w / 2, -b.h / 2, b.w, b.h);
  g.restore();
}
/** L'image importée sous le point (fractions de la carte), la plus haute d'abord. */
function hitLayer(fx, fy, front) {
  const { W, H } = size();
  for (const ly of [...A.layers].reverse()) {
    if (ly.front !== front || !ly.img?.complete) continue;
    const b = layerBox(ly, W, H), dx = fx * W - b.x, dy = fy * H - b.y;
    const lx = dx * Math.cos(-b.a) - dy * Math.sin(-b.a), lyy = dx * Math.sin(-b.a) + dy * Math.cos(-b.a);
    if (Math.abs(lx) <= b.w / 2 && Math.abs(lyy) <= b.h / 2) return ly;
  }
  return null;
}
/** Ce qu'on attrape : une image devant, l'avatar, une image derrière ; à défaut, l'avatar. */
function pickAt(fx, fy) {
  const front = hitLayer(fx, fy, true);
  if (front) return front;
  const l = A.lay, { W, H } = size();
  if (l && Math.abs(fx * W - l.cx) < l.vw / 2 && Math.abs(fy * H - l.cy) < l.vh / 2) return null;
  return hitLayer(fx, fy, false);
}

const layersKey = 'avatarLayers';
let layersTimer = 0;
const saveLayers = () => {
  clearTimeout(layersTimer);
  layersTimer = setTimeout(() => B.storage.local.set({ [layersKey]: A.layers.map(({ img, ...rest }) => rest) }).catch(() => {}), 250);
};
const imageOf = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

/** Importe des images (réduites à 1024 px, gardées en WebP avec leur transparence). */
async function importLayers(files) {
  let added = 0;
  for (const f of [...files]) {
    if (A.layers.length >= LAYERS_MAX) { A.ctx.toast(t('{n} images au plus.', { n: LAYERS_MAX }), true); break; }
    const bmp = /^image\//.test(f.type) ? await createImageBitmap(f).catch(() => null) : null;
    if (!bmp) { A.ctx.toast(t('Image illisible : PNG, WebP, JPEG ou GIF.'), true); continue; }
    const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const src = c.toDataURL('image/webp', 0.92), img = await imageOf(src);
    if (!img) continue;
    const n = A.layers.length;
    A.layers.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), src, img, x: 0.25 + (n % 3) * 0.25, y: 0.22, s: 0.26, rot: 0, front: true });
    A.sel = A.layers.at(-1).id;
    added++;
  }
  if (added) { renderLayers(); saveLayers(); A.ctx.paint(); }
}

/* ------------------------------ le placement ------------------------------ */
/*
 * L'avatar est placé d'après sa silhouette mesurée (`bounds`), pas d'après son image carrée : les rendus ont
 * des marges qui changent avec la caméra. `x` et `lift` (−100…100) vont d'un bord du cadre à l'autre sans que
 * l'avatar en sorte ; `size` (%) règle la hauteur de la silhouette. Un changement glisse en 320 ms (`glide`).
 */
const GLIDE = 320;
const goal = () => ({ x: A.look.x, lift: A.look.lift, size: A.look.size });
function viewNow(now = performance.now()) {
  const tw = A.tween, to = goal();
  if (!tw) return to;
  const p = Math.min(1, (now - tw.t0) / GLIDE);
  if (p >= 1) { A.tween = null; return to; }
  const e = 1 - (1 - p) ** 3;
  return { x: tw.from.x + (to.x - tw.from.x) * e, lift: tw.from.lift + (to.lift - tw.from.lift) * e, size: tw.from.size + (to.size - tw.from.size) * e };
}
/** Fait glisser l'avatar de là où il est vers les réglages actuels. */
function glide(from) { A.tween = { from, t0: performance.now() }; }
/** Un glissement est en cours : le Studio repeint à chaque image. */
export const settling = () => !!A.tween && performance.now() - A.tween.t0 < GLIDE;

/** La silhouette (pixels opaques) d'une image d'avatar, en fractions de son côté. Mesurée une fois par cadrage. */
const boundsCache = new Map();
let probe = null;
function bounds(type, source, cam) {
  const key = source === 'pose' ? `p${type}:${A.look.pose}:${!!A.poses.get(`${type}:${A.look.pose}`)}`
    : source === '3d' && A.render ? `3d${type}:${cam.fov}:${cam.rot}:${cam.pitch}` : `r${type}:${A.robloxUrl[type]}`;
  let b = boundsCache.get(key);
  if (b) return b;
  const img = avatarImage(type, source, 128, cam);
  if (!img) return { x0: 0.2, y0: 0.06, x1: 0.8, y1: 0.94 };
  const n = 96;
  probe ||= Object.assign(document.createElement('canvas'), { width: n, height: n });
  const pg = probe.getContext('2d', { willReadFrequently: true });
  pg.clearRect(0, 0, n, n);
  pg.drawImage(img, 0, 0, n, n);
  const d = pg.getImageData(0, 0, n, n).data;
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (d[(y * n + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  b = x1 < 0 ? { x0: 0.2, y0: 0.06, x1: 0.8, y1: 0.94 } : { x0: x0 / n, y0: y0 / n, x1: (x1 + 1) / n, y1: (y1 + 1) / n };
  if (boundsCache.size > 40) boundsCache.clear();
  boundsCache.set(key, b);
  return b;
}

/** Où va l'avatar sur une carte W × H : sa silhouette (centre cx, cy ; vw × vh), son image (ix, iy, side), ses pieds. */
function place(W, H, type, source, cam, v = viewNow()) {
  const L = A.look, b = bounds(type, source, cam);
  const m = Math.min(W, H) * 0.06;
  const text = (L.caption || (L.name && A.me.name)) && L.format !== 'banner';
  const top = m + (text ? (L.caption ? 96 : 50) : 0);
  const bottom = H - m * (type === 2 && L.floor ? 1.3 : 1);
  // À 100 %, la silhouette remplit la hauteur, sans dépasser 86 % de la largeur (Story, Portrait : cadres étroits).
  // La photo de profil sera coupée en rond : l'avatar tient dans le cercle, pas dans le carré.
  // Un buste (cadrage Tête) : l'image coupe la silhouette sous les épaules. Il est calé sur le bas du cadre,
  // comme un portrait : la coupe se confond avec le bord (et sort du rond de la photo de profil).
  const bust = b.y1 > 0.97;
  const fitH = bust ? (H - top) * (L.format === 'pfp' ? 0.8 : 0.78)
    : (bottom - top) * (type === 2 ? 0.94 : 0.72) * (L.format === 'pfp' ? 0.84 : 1);
  const fitW = (W - 2 * m) * (bust ? 1 : 0.86) * (b.y1 - b.y0) / (b.x1 - b.x0);
  const vh = Math.min(fitH, fitW) * (v.size / 100);
  const side = vh / (b.y1 - b.y0), vw = (b.x1 - b.x0) * side;
  const span = (lo, hi) => (lo > hi ? [(lo + hi) / 2, (lo + hi) / 2] : [lo, hi]);
  const [xl, xh] = span(m + vw / 2, W - m - vw / 2);
  const [yl, yh] = bust ? [H + 2 - vh / 2, H + 2 - vh / 2] : span(top + vh / 2, bottom - vh / 2);
  const cx = (xl + xh) / 2 + (v.x / 100) * (xh - xl) / 2;
  const cy = (yl + yh) / 2 - (v.lift / 100) * (yh - yl) / 2;
  A.span = { x: (xh - xl) / 2 / W, y: (yh - yl) / 2 / H };    // pour le glisser : la course, en fraction de carte
  const ix = cx - (b.x0 + b.x1) / 2 * side, iy = cy - (b.y0 + b.y1) / 2 * side;
  return { cx, cy, vw, vh, side, ix, iy, feet: iy + b.y1 * side, top: m + (L.caption ? 40 : 18), bust, side3: Math.abs(v.x) < 34 ? 0 : Math.sign(v.x) };
}

/* ------------------------------ à la souris ------------------------------ */

/**
 * Un geste commence sur la carte, au point (fx, fy) en fractions. Rend { move(dx, dy), end() }, ou null.
 * Miniature (aperçu 3D) : tourner la caméra. Studio photo : déplacer l'image importée sous le curseur,
 * sinon l'avatar ; en mode Tourner (ou Maj), tourner autour de lui en 3D.
 */
export function grab(fx, fy, shift = false) {
  if (A.tab === 'roblox') {
    if (A.preview !== '3d' || !A.render) return null;
    const rot0 = A.cur[A.type].rot;
    return { move: (dx) => setVal('rot', rot0 - dx * 200), end() {} };
  }
  const L = A.look, ly = pickAt(fx, fy);
  if (ly) {
    select(ly.id);
    const x0 = ly.x, y0 = ly.y;
    return {
      move: (dx, dy) => { ly.x = clampTo(x0 + dx, [-0.1, 1.1]); ly.y = clampTo(y0 + dy, [-0.1, 1.1]); A.ctx.paint(); },
      end: saveLayers
    };
  }
  if ((A.tool === 'orbit') !== shift && can3d()) {
    const y0 = L.yaw, p0 = L.pitch;
    return {
      move: (dx, dy) => { L.yaw = Math.round(wrap180(y0 - dx * 300)); L.pitch = Math.round(clampTo(p0 + dy * 120, [-20, 60])); syncRanges(); A.ctx.paint(); },
      end: savePrefs
    };
  }
  const start = { x: L.x, lift: L.lift };
  return {
    move: (dx, dy) => {
      A.tween = null;
      if (A.span.x > 0.001) L.x = Math.round(clampTo(start.x + dx / A.span.x * 100, [-100, 100]));
      if (A.span.y > 0.001) L.lift = Math.round(clampTo(start.lift - dy / A.span.y * 100, [-100, 100]));
      syncRanges(); A.ctx.paint();
    },
    end: savePrefs
  };
}
/** La molette : la taille de l'image importée sous le curseur, sinon de l'avatar ; la distance dans la Miniature. */
export function wheel(fx, fy, dir) {
  if (A.tab === 'roblox') {
    if (A.preview !== '3d' || !A.render) return false;
    setVal('dist', A.cur[A.type].dist - dir * 0.05);
    return true;
  }
  const ly = pickAt(fx, fy);
  if (ly) { ly.s = clampTo(ly.s * (1 + dir * 0.08), [0.03, 2]); select(ly.id); saveLayers(); A.ctx.paint(); return true; }
  const from = viewNow();
  A.look.size = clampTo(A.look.size + dir * 5, [50, 150]);
  glide(from); syncRanges(); A.ctx.paint(); savePrefs();
  return true;
}
/** Double-clic : l'avatar revient au centre. */
export function dblclick() {
  if (A.tab !== 'scene') return;
  const from = viewNow();
  Object.assign(A.look, { x: 0, lift: 0 });
  glide(from); syncRanges(); A.ctx.paint(); savePrefs();
}

/* ------------------------------ la retouche ------------------------------ */

let noise = null;
/** Filtre, vignettage et grain, sur l'image entière (fond compris), après l'assemblage du Studio. */
export function post(out) {
  if (A.tab !== 'scene') return;
  const L = A.look, g = out.getContext('2d'), w = out.width, h = out.height;
  g.save();
  const f = FILTERS[L.filter]?.[1];
  if (f) { g.filter = f; g.globalCompositeOperation = 'copy'; g.drawImage(out, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'source-over'; }
  if (L.vignette > 0) {
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.hypot(w, h) / 2);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${L.vignette / 100 * 0.85})`);
    g.fillStyle = v; g.fillRect(0, 0, w, h);
  }
  if (L.grain) {
    if (!noise) {
      noise = Object.assign(document.createElement('canvas'), { width: 160, height: 160 });
      const ng = noise.getContext('2d'), id = ng.createImageData(160, 160);
      for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
      ng.putImageData(id, 0, 0);
    }
    g.globalAlpha = 0.08; g.globalCompositeOperation = 'overlay';
    g.fillStyle = g.createPattern(noise, 'repeat'); g.fillRect(0, 0, w, h);
  }
  g.restore();
}

function waiting(g, w, h) {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `600 ${Math.round(Math.min(w, h) * 0.035)}px "Onest", system-ui, sans-serif`;
  g.fillText(A.failed3d ? t('Avatar indisponible pour le moment.') : t("Chargement de l'avatar…"), g.canvas.width / 2, g.canvas.height / 2);
  g.restore();
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}

export function note() {
  if (A.tab === 'roblox') {
    return A.preview === '3d'
      ? t("Aperçu 3D : glisse pour tourner, molette pour la distance. La pose (emote) n'apparaît que sur le rendu Roblox.")
      : t("Le rendu que Roblox affiche aujourd'hui. Après un enregistrement, Roblox le redessine en quelques secondes.");
  }
  if (A.look.source === 'pose') return t("La pose dessinée par Roblox : une image, elle ne tourne pas en 3D. Ta miniature reste celle que tu as choisie.");
  if (A.look.format === 'pfp') return t("Le rond montre ce qu'affichent Discord et Roblox ; l'image exportée reste carrée. Rien ne part chez Roblox.");
  return can3d()
    ? t('Glisse pour placer, Maj + glisser (ou Tourner) pour tourner autour en 3D. Rien ne part chez Roblox.')
    : t("Le rendu de Roblox, pose comprise. Rien de ta mise en scène ne part chez Roblox.");
}
export const fileBase = () => (A.tab === 'roblox' ? 'ronote-miniature' : 'ronote-photo');
export const tab = () => A.tab;
/** La barre sous l'aperçu : Aperçu 3D / Rendu Roblox (Miniature), Déplacer / Tourner (Studio photo en 3D). */
export const toolbar = () => (A.tab === 'roblox' ? 'roblox' : can3d() ? 'scene' : '');
export const previewMode = () => A.preview;

/* ================================ le panneau ================================ */

const prefsKey = 'avatarStudio';
const savePrefs = () => B.storage.local.set({ [prefsKey]: A.look }).catch(() => {});

/**
 * Monte les deux onglets. `ctx` : { redraw(flash), paint(), pickBg(id), toast, segment }.
 * Rend une promesse qui se résout quand les réglages Roblox sont lus (l'image 3D suit).
 */
export async function setup(ctx) {
  A.ctx = ctx;
  const got = await B.storage.local.get([prefsKey, layersKey, posesKey]).catch(() => ({}));
  A.look = { ...LOOK, ...(got?.[prefsKey] || {}) };
  if ('pos' in A.look) { A.look.x = { left: -100, right: 100 }[A.look.pos] || 0; delete A.look.pos; }   // réglage d'avant le 7 déc.
  if (!FORMATS[A.look.format]) A.look.format = LOOK.format;
  const layers = got?.[layersKey] || [], poses = got?.[posesKey] || [];
  const [logo, ...imgs] = await Promise.all([
    imageOf(new URL('../icons/icon128.png', import.meta.url).href),
    ...[...layers, ...poses].map(l => imageOf(l.src))
  ]);
  A.logo = logo;
  A.layers = layers.map((l, i) => ({ ...l, img: imgs[i] })).filter(l => l.img);
  A.poses = new Map(poses.map((p, i) => [`${p.type}:${p.id}`, { ...p, img: imgs[layers.length + i] }]).filter(([, p]) => p.img));

  const r = await ask('load');
  if (r?.error || !r?.me?.id) {
    ctx.toast(t('Connecte-toi à Roblox dans ce navigateur, puis rouvre le Studio.'), true);
    A.failed3d = true;
  } else {
    A.me = r.me;
    A.custom = new Map((r.custom || []).map(c => [c.thumbnailType, c]));
    A.emotes = (r.emotes || []).map(e => ({ id: Number(e.assetId), name: String(e.assetName || '') }));
    A.names = new Map([...A.emotes.map(e => [e.id, e.name]), ...Object.entries(r.names || {}).map(([id, n]) => [Number(id), n])]);
  }
  for (const tp of [1, 2]) { A.saved[tp] = stateOf(tp); A.cur[tp] = { ...A.saved[tp] }; }

  buildRoblox();
  buildScene();
  if (A.me.id) {
    Promise.all([fetchRoblox(2), fetchRoblox(1)]).then(() => ctx.redraw());
    load3D();
  }
}

/** L'onglet change : la carte, le panneau et le pied changent avec. */
export function setTab(v) {
  A.tab = v;
  $('#panel').dataset.tab = v;
  A.ctx.redraw(true);
}

function buildRoblox() {
  const box = $('#av-roblox');
  box.innerHTML = `
    <section class="grp" style="--i:1"><h3><i data-ic="user"></i><span>${escapeHtml(t('Miniature'))}</span></h3>
      <div class="seg" id="av-type" role="group" aria-label="${escapeHtml(t('Miniature'))}">
        <button type="button" data-v="2">${escapeHtml(t('Corps entier'))}</button><button type="button" data-v="1">${escapeHtml(t('Tête'))}</button></div>
      <div class="chips" id="av-presets">${PRESETS.map(([n], i) => `<button type="button" class="chip" data-preset="${i}">${escapeHtml(t(n))}</button>`).join('')}</div>
    </section>
    <section class="grp" style="--i:2"><h3><i data-ic="sparkle"></i><span>${escapeHtml(t('Pose'))}</span></h3>
      <div class="pair"><select class="txt" id="av-emote" aria-label="${escapeHtml(t('Pose (emote)'))}"></select>
        <input class="txt id" id="av-emote-id" type="text" inputmode="numeric" placeholder="${escapeHtml(t('ou ID'))}" aria-label="${escapeHtml(t('ID de l’emote'))}"></div>
      <p class="hint left">${escapeHtml(t('Tes emotes équipées. La pose se voit sur le rendu Roblox, après l’enregistrement.'))}</p>
    </section>
    <section class="grp" style="--i:3"><h3><i data-ic="eye"></i><span>${escapeHtml(t('Caméra'))}</span></h3>
      ${[['fov', 'Champ de vision'], ['rot', 'Rotation'], ['dist', 'Distance']].map(([k, label]) => `
        <div class="knob" data-knob="${k}"><span>${escapeHtml(t(label))}</span>
          <input type="range" data-k="${k}" aria-label="${escapeHtml(t(label))}">
          <input class="num" data-num="${k}" inputmode="decimal" aria-label="${escapeHtml(t(label))}"><i class="unit">${UNIT[k]}</i>
          <button type="button" class="undo" data-undo="${k}" title="${escapeHtml(t('Revenir à la valeur enregistrée'))}" aria-label="${escapeHtml(t('Revenir à la valeur enregistrée'))}">↺</button></div>`).join('')}
    </section>`;
  A.setType = A.ctx.segment($('#av-type'), String(A.type), (v) => { A.type = Number(v); syncUi(); A.ctx.paint(); });
  box.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.k) setVal(el.dataset.k, Number(el.value));
    else if (el.dataset.num) { const v = readNum(el.dataset.num, el.value); if (el.value !== '' && Number.isFinite(v)) setVal(el.dataset.num, v, true); }
    else if (el.id === 'av-emote') { A.cur[A.type].emote = Number(el.value) || 0; $('#av-emote-id').value = ''; syncFoot(); }
    else if (el.id === 'av-emote-id') {
      el.value = el.value.replace(/\D/g, '').slice(0, 19);
      A.cur[A.type].emote = Number(el.value) || Number($('#av-emote').value) || 0;
      syncFoot();
    }
  });
  box.addEventListener('change', (e) => { if (e.target.dataset.num) setVal(e.target.dataset.num, A.cur[A.type][e.target.dataset.num]); });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.undo) setVal(b.dataset.undo, A.saved[A.type][b.dataset.undo]);
    else if (b.dataset.preset) {
      const p = PRESETS[Number(b.dataset.preset)][1];
      for (const k of KEYS) setVal(k, p[k], false, false);
      A.ctx.paint();
    }
  });
  $('#av-save').addEventListener('click', () => act('save'));
  $('#av-reset').addEventListener('click', () => act('reset'));
  A.setPreview = A.ctx.segment($('#av-view [data-for="roblox"]'), A.preview, (v) => { A.preview = v; A.ctx.redraw(true); });
  A.setTool = A.ctx.segment($('#av-view [data-for="scene"]'), A.tool, (v) => { A.tool = v; });
  syncUi();
}

/** Une valeur de caméra change (curseur, champ, preset, glisser, molette) : bornée, affichée, l'aperçu suit. */
export function setVal(k, v, fromNum = false, paint = true) {
  const rg = rangeOf(k, A.type), cur = A.cur[A.type];
  cur[k] = clampTo(Number.isFinite(v) ? v : cur[k], rg);
  const range = document.querySelector(`[data-k="${k}"]`), num = document.querySelector(`[data-num="${k}"]`);
  if (range) { range.value = cur[k]; range.style.setProperty('--v', `${(cur[k] - rg[0]) / (rg[1] - rg[0]) * 100}%`); }
  if (num && !fromNum) num.value = show(k, cur[k]);
  document.querySelector(`[data-undo="${k}"]`)?.classList.toggle('on', Math.abs(cur[k] - A.saved[A.type][k]) > 1e-6);
  syncFoot();
  if (paint) A.ctx.paint();
}

function syncUi() {
  const tp = A.type, cur = A.cur[tp];
  for (const k of KEYS) {
    const [lo, hi, step] = rangeOf(k, tp);
    const range = document.querySelector(`[data-k="${k}"]`);
    if (range) Object.assign(range, { min: lo, max: hi, step });
    setVal(k, cur[k], false, false);
  }
  const ids = [...A.names.keys()].filter(id => id === cur.emote || A.emotes.some(e => e.id === id));
  const sel = $('#av-emote');
  if (sel) {
    sel.innerHTML = `<option value="0">${escapeHtml(t('Aucune : pose par défaut'))}</option>`
      + ids.map(id => `<option value="${id}"${id === cur.emote ? ' selected' : ''}>${escapeHtml(A.names.get(id))}</option>`).join('');
    $('#av-emote-id').value = cur.emote && !ids.includes(cur.emote) ? String(cur.emote) : '';
  }
  A.setPreview?.(A.preview);
  const v3 = document.querySelector('#av-view [data-v="3d"]');
  if (v3) v3.disabled = A.failed3d;
  syncScene();
  syncFoot();
}

function syncFoot() {
  const changed = !same(A.cur[A.type], A.saved[A.type]);
  const save = $('#av-save');
  if (save) save.disabled = A.busy || !changed || !A.me.id;
  const reset = $('#av-reset');
  if (reset) reset.disabled = A.busy || !A.me.id;
  for (const b of document.querySelectorAll('#av-presets [data-preset]')) {
    const p = PRESETS[Number(b.dataset.preset)][1];
    b.classList.toggle('on', KEYS.every(k => Math.abs(p[k] - A.cur[A.type][k]) < 1e-6));
  }
}

function status(text, tone = '') {
  const m = $('#av-status');
  if (m) { m.textContent = text; m.className = 'hint' + (tone ? ' ' + tone : ''); }
}

/** Enregistrer ou réinitialiser chez Roblox, puis attendre son nouveau rendu (25 s au plus). */
async function act(op) {
  if (A.busy) return;
  A.busy = true; syncFoot();
  const tp = A.type, before = A.robloxUrl[tp];
  status(op === 'save' ? t('Enregistrement sur Roblox…') : t('Réinitialisation…'));
  const r = await ask(op, { thumbType: tp, settings: A.cur[tp] });
  if (r?.error || !r?.ok) {
    A.busy = false; syncFoot();
    status(t('Échec :') + ' ' + (r?.error || '?'), 'err');
    return;
  }
  if (op === 'save') {
    const s = r.saved;
    A.custom.set(tp, s);
    if (s.emoteAssetId && !A.names.has(s.emoteAssetId)) A.names.set(s.emoteAssetId, '#' + s.emoteAssetId);
  } else A.custom.delete(tp);
  A.saved[tp] = stateOf(tp); A.cur[tp] = { ...A.saved[tp] };
  syncUi();
  A.preview = 'roblox'; A.setPreview?.('roblox');
  status(t('Roblox redessine la miniature…'));
  A.ctx.redraw(true);
  for (let n = 0; n < 16; n++) {
    await new Promise(res => setTimeout(res, 1500));
    const url = await fetchRoblox(tp);
    if (url && url !== before) break;
  }
  A.busy = false; syncFoot();
  status(op === 'save' ? t('Enregistré. Voici le rendu de Roblox.') : t('Cadrage de Roblox rétabli.'), 'ok');
  A.ctx.toast(op === 'save' ? t('Miniature enregistrée sur Roblox.') : t('Cadrage de Roblox rétabli.'));
  A.ctx.redraw(true);
}

/* ------------------------------ le studio photo ------------------------------ */

let syncScene = () => {};
let syncRanges = () => {};
let renderLayers = () => {};
let renderPoses = () => {};
const posOf = (x) => ({ '-100': 'left', 0: 'center', 100: 'right' })[x] || '';
function select(id) { A.sel = id; renderLayers(); }

function buildScene() {
  const L = A.look, h = (s) => escapeHtml(t(s));
  const seg = (id, label, opts) => `<div class="seg" id="${id}" role="group" aria-label="${h(label)}">${opts.map(([v, n]) => `<button type="button" data-v="${v}">${h(n)}</button>`).join('')}</div>`;
  const range = (key, label, min, max) => `<label class="range"><span>${h(label)}</span><input type="range" data-look="${key}" min="${min}" max="${max}"><output data-out="${key}"></output></label>`;
  const swatches = (key, colors) => `<div class="swatches" data-sw="${key}">${colors.map(c => `<button type="button" class="swatch" data-c="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}
    <label class="swatch pick" title="${h('Autre couleur')}"><input type="color" aria-label="${h('Autre couleur')}"></label></div>`;
  // Un interrupteur en puce : compact, l'état se lit d'un coup d'œil.
  const tg = (key, label, icon = '') => `<button type="button" class="chip tg" data-tg="${key}" aria-pressed="false">${icon ? `<i data-ic="${icon}"></i>` : ''}<span>${h(label)}</span></button>`;
  // Une section repliable : son titre, et à droite un résumé de ce qu'elle règle quand elle est fermée.
  const grp = (id, icon, title, body, i) => `<section class="grp fold" data-g="${id}" style="--i:${i}">
    <h3 role="button" tabindex="0" aria-expanded="true"><i data-ic="${icon}"></i><span>${h(title)}</span><small class="sum" data-sum="${id}"></small><b class="chev" aria-hidden="true"></b></h3>
    <div class="body">${body}</div></section>`;

  // En haut, avant la galerie de fonds : les looks et le format.
  $('#av-top').innerHTML = grp('looks', 'star', 'Looks', `<div class="chips">${LOOKS.map(([n], i) => `<button type="button" class="chip" data-lk="${i}">${h(n)}</button>`).join('')}
      <button type="button" class="chip dice" data-lk="dice" title="${h('Un look au hasard')}"><i data-ic="dice"></i><span>${h('Hasard')}</span></button></div>`, 1)
    + grp('format', 'grid', 'Format', seg('av-format', 'Format', [['pfp', 'Profil'], ['square', 'Carré'], ['portrait', 'Portrait'], ['story', 'Story'], ['banner', 'Bannière']]), 2);
  $('#av-scene').innerHTML =
    grp('avatar', 'user', 'Avatar', `
      ${seg('av-frame', 'Cadrage', [['2', 'Corps'], ['1', 'Tête']])}
      <div class="chips poses" id="av-poses" role="group" aria-label="${h('Pose')}"></div>
      <div class="posepick" id="av-posebox" hidden>
        <div class="pair"><select class="txt" id="av-pose-list" aria-label="${h('Pose (emote)')}"></select>
          <input class="txt id" id="av-pose-id" type="text" inputmode="numeric" placeholder="${h('ou ID')}" aria-label="${h('ID de l’emote')}"></div>
        <button type="button" class="primary small" id="av-pose-take"><i data-ic="sparkle"></i><span>${h('Prendre la pose')}</span></button>
        <p class="hint left" id="av-pose-status">${h('Roblox dessine la pose sur ta miniature quelques secondes, puis RoNote remet la tienne.')}</p>
      </div>
      ${seg('av-pos', 'Position', [['left', 'Gauche'], ['center', 'Centre'], ['right', 'Droite']])}
      ${range('size', 'Taille', 50, 150)}${range('lift', 'Hauteur', -100, 100)}`, 3)
    + grp('cam', 'eye', 'Caméra 3D', `
      <div class="chips" id="av-angles">${ANGLES.map(([n], i) => `<button type="button" class="chip" data-angle="${i}">${h(n)}</button>`).join('')}</div>
      ${range('yaw', 'Rotation', -180, 180)}${range('pitch', 'Élévation', -20, 60)}${range('fov', 'Objectif', 15, 70)}`, 4)
    + grp('light', 'sparkle', 'Lumière', `${swatches('light', LIGHTS)}${range('lightAngle', 'Direction', -180, 180)}${range('lightPower', 'Puissance', 0, 100)}`, 5)
    + grp('fx', 'flame', 'Effets', `${swatches('halo', HALOS)}
      <div class="chips">${tg('aura', 'Halo')}${tg('rays', 'Rayons')}${tg('sparks', 'Étincelles')}${tg('glow', 'Contour')}${tg('floor', 'Ombre')}${tg('mirror', 'Reflet')}${tg('spin', '360°', 'refresh')}${tg('float', 'Flottement')}</div>`, 6)
    + grp('retouch', 'filter', 'Retouche', `
      <div class="chips" id="av-filter">${Object.entries(FILTERS).map(([id, [n]]) => `<button type="button" class="chip" data-filter="${id}">${h(n)}</button>`).join('')}${tg('grain', 'Grain')}</div>
      ${range('vignette', 'Vignettage', 0, 100)}`, 7)
    + grp('images', 'plus', 'Images', `
      <div class="layers" id="av-layers"></div>
      <label class="ghost add"><input type="file" id="av-import" accept="image/png,image/webp,image/jpeg,image/gif" multiple hidden><i data-ic="upload"></i><span>${h('Importer une image')}</span></label>`, 8)
    + grp('text', 'journal', 'Texte', `
      <input class="txt" id="av-caption" type="text" maxlength="40" placeholder="${h('Une légende, en un mot')}" aria-label="${h('Légende')}">
      <div class="chips">${tg('name', 'Mon pseudo')}${tg('sign', 'Signature RoNote')}</div>`, 9);

  const panel = $('#panel');
  // Le fond et l'ambiance (communs au Flex) se replient aussi.
  const shared = [...panel.querySelectorAll(':scope > .grp[data-tab="scene"]')];
  shared.forEach((g, i) => {
    g.classList.add('fold'); g.dataset.g = ['bg', 'amb'][i] || 'x' + i;
    const h3 = g.querySelector('h3');
    h3.setAttribute('role', 'button'); h3.tabIndex = 0;
    h3.insertAdjacentHTML('beforeend', `<small class="sum" data-sum="${g.dataset.g}"></small><b class="chev" aria-hidden="true"></b>`);
  });
  const fold = (g, shut) => { g.classList.toggle('shut', shut); g.querySelector('h3').setAttribute('aria-expanded', String(!shut)); };
  for (const g of panel.querySelectorAll('.grp.fold')) fold(g, L.shut.includes(g.dataset.g));
  panel.addEventListener('click', (e) => {
    const h3 = e.target.closest('.grp.fold > h3');
    if (!h3) return;
    const g = h3.parentElement, shut = !g.classList.contains('shut');
    fold(g, shut);
    L.shut = shut ? [...new Set([...L.shut, g.dataset.g])] : L.shut.filter(x => x !== g.dataset.g);
    savePrefs();
  });
  panel.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.grp.fold > h3')) { e.preventDefault(); e.target.click(); } });

  // Seul le format change la taille de la carte (tout est refait) ; le reste se repeint sur place.
  const repaint = () => { savePrefs(); syncSums(); A.ctx.paint(); };
  const sets = {
    format: A.ctx.segment($('#av-format'), L.format, (v) => { L.format = v; A.tween = null; savePrefs(); syncScene(); A.ctx.redraw(true); }),
    frame: A.ctx.segment($('#av-frame'), String(L.frame), (v) => { L.frame = Number(v); syncScene(); repaint(); }),
    pos: A.ctx.segment($('#av-pos'), posOf(L.x), (v) => {
      const from = viewNow();
      L.x = { left: -100, center: 0, right: 100 }[v];
      glide(from); repaint();
    })
  };
  const PLACE = new Set(['size', 'lift']);
  const paintRange = (input) => {
    const key = input.dataset.look;
    panel.querySelector(`[data-out="${key}"]`).textContent = FMT[key](L[key]);
    input.style.setProperty('--v', `${(input.value - input.min) / (input.max - input.min) * 100}%`);
  };
  const markAngle = () => {
    for (const b of panel.querySelectorAll('[data-angle]')) {
      const a = ANGLES[Number(b.dataset.angle)][1];
      b.classList.toggle('on', a.yaw === L.yaw && a.pitch === L.pitch);
    }
  };
  for (const input of panel.querySelectorAll('input[type=range][data-look]')) {
    const key = input.dataset.look;
    input.addEventListener('input', () => {
      if (PLACE.has(key)) A.tween = null;
      L[key] = Number(input.value);
      paintRange(input);
      if (key === 'yaw' || key === 'pitch') markAngle();
      A.ctx.paint();
    });
    input.addEventListener('change', () => { savePrefs(); syncSums(); });
  }
  syncRanges = () => {
    for (const input of panel.querySelectorAll('input[type=range][data-look]')) { input.value = L[input.dataset.look]; paintRange(input); }
    sets.pos(posOf(L.x));
    markAngle();
  };
  // Les nuanciers : la lumière et l'aura.
  const syncSwatches = () => {
    for (const box of panel.querySelectorAll('[data-sw]')) {
      const key = box.dataset.sw, pick = box.querySelector('input[type=color]');
      let known = false;
      for (const b of box.querySelectorAll('[data-c]')) { const on = b.dataset.c === L[key]; known ||= on; b.setAttribute('aria-pressed', String(on)); }
      pick.parentElement.classList.toggle('on', !known);
      pick.parentElement.style.setProperty('--c', known ? 'transparent' : L[key]);
      pick.value = L[key];
    }
  };
  for (const box of panel.querySelectorAll('[data-sw]')) {
    const key = box.dataset.sw, pick = box.querySelector('input[type=color]');
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { L[key] = b.dataset.c; syncSwatches(); repaint(); } });
    pick.addEventListener('input', () => { L[key] = pick.value; syncSwatches(); A.ctx.paint(); });
    pick.addEventListener('change', () => { savePrefs(); syncSums(); });
  }
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !panel.contains(b)) return;
    if (b.dataset.tg) {
      L[b.dataset.tg] = !L[b.dataset.tg]; syncScene(); repaint();
    } else if (b.dataset.angle) {
      Object.assign(L, ANGLES[Number(b.dataset.angle)][1]);
      syncRanges(); repaint();
    } else if (b.dataset.filter) {
      L.filter = b.dataset.filter; syncScene(); repaint();
    } else if (b.dataset.lk) {
      applyLook(b.dataset.lk === 'dice' ? randomLook() : LOOKS[Number(b.dataset.lk)][1]);
      b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    }
  });
  const cap = $('#av-caption');
  let timer = 0;
  cap.addEventListener('input', () => { L.caption = cap.value.trim(); clearTimeout(timer); timer = setTimeout(repaint, 60); });
  $('#av-import').addEventListener('change', (e) => { importLayers(e.target.files); e.target.value = ''; });

  // Les poses : De base (le modèle 3D, sans emote), Ma miniature (le rendu Roblox enregistré), les poses
  // déjà prises (un clic), et « + Emote » pour en faire dessiner une nouvelle (liste ou ID).
  const poseList = $('#av-pose-list'), poseId = $('#av-pose-id'), poseBox = $('#av-posebox');
  poseList.innerHTML = A.emotes.map(e => `<option value="${e.id}">${escapeHtml(e.name)}</option>`).join('')
    || `<option value="">${h('Aucune emote équipée : tape un ID')}</option>`;
  poseId.addEventListener('input', () => { poseId.value = poseId.value.replace(/\D/g, '').slice(0, 19); });
  poseId.addEventListener('keydown', (e) => { if (e.key === 'Enter') takePose(); });
  $('#av-pose-take').addEventListener('click', takePose);
  const useSource = (src, pose = L.pose) => { L.source = src; L.pose = pose; savePrefs(); syncScene(); A.ctx.redraw(); };
  $('#av-poses').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.src === 'add') { poseBox.hidden = !poseBox.hidden; b.setAttribute('aria-expanded', String(!poseBox.hidden)); if (!poseBox.hidden) poseList.focus(); return; }
    if (e.target.closest('.x')) { forgetPose(b.dataset.pose); if (L.source === 'pose' && Number(b.dataset.pose) === L.pose) useSource(A.render ? '3d' : 'roblox', 0); return; }
    if (b.dataset.src) useSource(b.dataset.src);
    else if (b.dataset.pose) useSource('pose', Number(b.dataset.pose));
  });
  renderPoses = () => {
    const mine = [...A.poses.values()].filter(p => p.type === L.frame);
    const on = (src, id = 0) => (L.source === src && (src !== 'pose' || L.pose === id) ? ' on' : '');
    $('#av-poses').innerHTML =
      `<button type="button" class="chip${on('3d')}" data-src="3d"${A.render ? '' : ' disabled'} title="${h('Ton avatar en 3D, sans emote : il tourne sous tous les angles.')}">${h('De base')}</button>`
      + `<button type="button" class="chip${on('roblox')}" data-src="roblox"${A.roblox[L.frame] ? '' : ' disabled'} title="${h('Ta miniature Roblox telle qu’elle est enregistrée.')}">${h('Ma miniature')}</button>`
      + mine.map(p => `<button type="button" class="chip${on('pose', p.id)}" data-pose="${p.id}" title="${escapeHtml(p.name || '#' + p.id)}">${escapeHtml(p.name || '#' + p.id)}<i class="x" aria-label="${h('Retirer')}">×</i></button>`).join('')
      + `<button type="button" class="chip add" data-src="add" aria-expanded="${!poseBox.hidden}"${A.me.id ? '' : ' disabled'}>+ ${h('Emote')}</button>`;
  };

  // Les résumés des sections fermées : ce qu'elles règlent, en un mot.
  const syncSums = () => {
    const set = (id, v) => { const el = panel.querySelector(`[data-sum="${id}"]`); if (el) el.textContent = v; };
    const fx = ['aura', 'rays', 'sparks', 'glow', 'floor', 'mirror', 'spin', 'float'].filter(k => L[k]).length;
    set('avatar', L.source === 'pose' ? (A.poses.get(`${L.frame}:${L.pose}`)?.name || t('Pose')) : t(L.source === '3d' ? 'De base' : 'Ma miniature'));
    set('cam', can3d() ? `${L.yaw}° · ${L.pitch}°` : '—');
    set('light', `${L.lightPower} %`);
    set('fx', fx ? t('{n} actifs', { n: fx }) : '—');
    set('retouch', t(FILTERS[L.filter]?.[0] || 'Aucun'));
    set('images', A.layers.length ? String(A.layers.length) : '—');
    set('text', L.caption || (L.name || L.sign ? '✓' : '—'));
    set('format', '');
  };

  syncScene = () => {
    sets.format(L.format); sets.frame(String(L.frame));
    for (const b of panel.querySelectorAll('[data-tg]')) b.setAttribute('aria-pressed', String(!!L[b.dataset.tg]));
    for (const b of panel.querySelectorAll('[data-filter]')) b.classList.toggle('on', b.dataset.filter === L.filter);
    panel.querySelector('[data-tg="spin"]').disabled = !can3d();
    panel.querySelector('[data-g="cam"]').classList.toggle('off', !can3d());
    panel.querySelector('[data-look="lift"]').closest('.range').classList.toggle('off', !!A.lay?.bust);
    $('#av-pose-take').disabled = A.busy || !A.me.id;
    if (cap.value !== L.caption) cap.value = L.caption;
    renderPoses(); syncSwatches(); syncRanges(); syncSums();
  };

  // La liste des images importées : vignette, taille, angle, devant / derrière, retirer.
  const list = $('#av-layers');
  renderLayers = () => {
    list.innerHTML = A.layers.map(ly => `<div class="layer" data-id="${ly.id}" aria-selected="${ly.id === A.sel}">
      <img src="${ly.src}" alt="">
      <label><span>${h('Taille')}</span><input type="range" data-ly="s" min="3" max="150" value="${Math.round(ly.s * 100)}"></label>
      <label><span>${h('Angle')}</span><input type="range" data-ly="rot" min="-180" max="180" value="${Math.round(ly.rot)}"></label>
      <button type="button" class="chip" data-ly-front aria-pressed="${ly.front}" title="${h('Devant ou derrière l’avatar')}">${h(ly.front ? 'Devant' : 'Derrière')}</button>
      <button type="button" class="undo on" data-ly-del title="${h('Retirer')}" aria-label="${h('Retirer')}">×</button></div>`).join('');
    list.hidden = !A.layers.length;
    syncSums();
  };
  const layerOf = (el) => A.layers.find(l => l.id === el.closest('.layer')?.dataset.id);
  list.addEventListener('input', (e) => {
    const ly = layerOf(e.target), k = e.target.dataset.ly;
    if (!ly || !k) return;
    ly[k] = k === 's' ? Number(e.target.value) / 100 : Number(e.target.value);
    A.sel = ly.id; A.ctx.paint();
  });
  list.addEventListener('change', saveLayers);
  list.addEventListener('click', (e) => {
    const ly = layerOf(e.target);
    if (!ly) return;
    if (e.target.closest('[data-ly-del]')) A.layers = A.layers.filter(l => l !== ly);
    else if (e.target.closest('[data-ly-front]')) ly.front = !ly.front;
    else if (e.target.closest('input')) return;
    A.sel = ly.id;
    renderLayers(); saveLayers(); A.ctx.paint();
  });
  renderLayers();
  syncScene();
}

/** Fait dessiner par Roblox la pose choisie (liste ou ID), pour le cadrage en cours (corps ou tête), et la garde. */
async function takePose() {
  const id = Number($('#av-pose-id').value) || Number($('#av-pose-list').value) || 0;
  const msg = $('#av-pose-status'), type = A.look.frame;
  const say = (text, tone = '') => { msg.textContent = text; msg.className = 'hint left' + (tone ? ' ' + tone : ''); };
  if (!id) return say(t('Choisis une emote ou tape son ID.'), 'err');
  if (A.busy) return;
  if (A.poses.has(`${type}:${id}`)) { A.look.pose = id; A.look.source = 'pose'; $('#av-posebox').hidden = true; savePrefs(); syncScene(); A.ctx.redraw(); return; }
  A.busy = true; syncScene(); syncFoot();
  say(t('Roblox dessine la pose… (jusqu’à 30 s)'));
  const r = await ask('pose', { thumbType: type, emote: id });
  let img = null, src = '';
  if (r?.imageUrl) {
    // Gardée en WebP : la pose revient au prochain Studio sans redemander à Roblox.
    const bmp = await fetch(r.imageUrl).then(x => x.blob()).then(b => createImageBitmap(b)).catch(() => null);
    if (bmp) {
      const c = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
      c.getContext('2d').drawImage(bmp, 0, 0); bmp.close();
      src = c.toDataURL('image/webp', 0.92); img = await imageOf(src);
    }
  }
  A.busy = false;
  if (img) {
    A.poses.set(`${type}:${id}`, { id, type, name: r.name || A.names.get(id) || '', src, img });
    while (A.poses.size > POSES_MAX) A.poses.delete(A.poses.keys().next().value);
    savePoses();
    A.look.pose = id; savePrefs();
    $('#av-pose-id').value = '';
    A.look.source = 'pose';
    $('#av-posebox').hidden = true;
    say(r.restored ? t('Pose prise. Ta miniature Roblox est remise comme avant.') : t('Pose prise, mais ta miniature n’a pas pu être remise : réinitialise-la dans l’onglet Miniature.'), r.restored ? 'ok' : 'err');
  } else {
    const why = r?.error === 'timeout' ? t('Roblox n’a pas dessiné cette pose : est-ce bien une emote ?')
      : r?.error === 'busy' ? t('Une pose est déjà en cours.') : t('Échec :') + ' ' + (r?.error || '?');
    say(r?.restored === false ? why + ' ' + t('Ta miniature n’a pas pu être remise : réinitialise-la dans l’onglet Miniature.') : why, 'err');
  }
  syncScene(); syncFoot(); A.ctx.redraw();
}
function forgetPose(id) {
  A.poses.delete(`${A.look.frame}:${id}`);
  savePoses(); renderPoses(); A.ctx.paint();
}
const posesKey = 'avatarPoses';
const savePoses = () => B.storage.local.set({ [posesKey]: [...A.poses.values()].map(({ img, ...rest }) => rest) }).catch(() => {});

/** Un look : le style en un clic (et son fond), le cadrage ne bouge pas. */
function applyLook(look) {
  const { bg, ...style } = look;
  Object.assign(A.look, style);
  savePrefs();
  syncScene();
  if (bg) A.ctx.pickBg(bg);
  A.ctx.paint();
}
function randomLook() {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const coin = (p = 0.5) => Math.random() < p;
  return {
    bg: pick(GALLERY.filter(b => !b.video)).id,
    halo: pick([...HALOS, '#ff6a2b', '#9ad8ff']), light: pick(LIGHTS),
    lightAngle: Math.round(Math.random() * 360 - 180), lightPower: 20 + Math.round(Math.random() * 40),
    aura: coin(0.8), rays: coin(0.35), sparks: coin(0.45), glow: coin(0.6),
    filter: pick(Object.keys(FILTERS)), vignette: Math.round(Math.random() * 55), grain: coin(0.25)
  };
}
