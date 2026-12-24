/**
 * ==========================================================================
 *  L'AVATAR EN 3D, POUR LE STUDIO AVATAR (1er déc., module depuis le 7 déc.)
 * --------------------------------------------------------------------------
 *  Roblox publie le modèle 3D de l'avatar (thumbnails /v1/users/avatar-3d) :
 *  un JSON avec la caméra de sa miniature, la boîte englobante, et les
 *  empreintes d'un .obj, d'un .mtl et des textures sur son CDN. On les lit,
 *  puis un petit rendu WebGL (sans bibliothèque) dessine l'avatar avec la
 *  caméra que règlent les curseurs : l'aperçu suit en direct, sans attendre
 *  que Roblox redessine. La pose reste celle de l'avatar (pas l'emote).
 *
 *  Le JSON se lit avec la session : le Studio le demande au service worker
 *  (`readMeta`), qui sait passer par un onglet roblox.com au besoin.
 * ==========================================================================
 */

/** L'empreinte d'un fichier → son adresse sur le CDN de Roblox (t0 à t7, choisi par l'empreinte). */
export const cdn = (hash) => { let i = 31; for (const c of hash) i ^= c.charCodeAt(0); return `https://t${i % 8}.rbxcdn.com/${hash}`; };

async function meta(userId) {
  for (let n = 0; n < 10; n++) {
    const r = await fetch(`https://thumbnails.roblox.com/v1/users/avatar-3d?userId=${Number(userId)}`, { credentials: 'include' }).then(x => x.json()).catch(() => null);
    if (r?.state === 'Completed' && r.imageUrl) return fetch(r.imageUrl).then(x => x.json());
    if (r?.state && r.state !== 'Pending') throw new Error(r.state);
    await new Promise(res => setTimeout(res, 1500));
  }
  throw new Error('3D indisponible');
}

export function parseMtl(text) {
  const mats = {};
  let cur = null;
  for (const line of text.split('\n')) {
    const [k, ...rest] = line.trim().split(/\s+/);
    if (k === 'newmtl') mats[cur = rest.join(' ')] = { kd: [1, 1, 1], map: '', d: 1 };
    else if (!cur) continue;
    else if (k === 'Kd') mats[cur].kd = rest.slice(0, 3).map(Number);
    else if (k === 'map_Kd') mats[cur].map = rest.join(' ');
    else if (k === 'd') mats[cur].d = Number(rest[0]);
  }
  return mats;
}

/** Un .obj → des lots de triangles par matériau : [x y z u v nx ny nz] à la suite. */
export function parseObj(text) {
  const v = [], vt = [], vn = [], groups = {};
  let g = groups[''] = [];
  for (const line of text.split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') v.push(+p[1], +p[2], +p[3]);
    else if (p[0] === 'vt') vt.push(+p[1], +p[2]);
    else if (p[0] === 'vn') vn.push(+p[1], +p[2], +p[3]);
    else if (p[0] === 'usemtl') g = groups[p.slice(1).join(' ')] ||= [];
    else if (p[0] === 'f') {
      const idx = p.slice(1).map(s => s.split('/').map(n => parseInt(n, 10) - 1));
      for (let k = 1; k + 1 < idx.length; k++) {           // un polygone : en éventail
        for (const [a, b, c] of [idx[0], idx[k], idx[k + 1]]) {
          g.push(v[a * 3], v[a * 3 + 1], v[a * 3 + 2], vt[b * 2] ?? 0, vt[b * 2 + 1] ?? 0, vn[c * 3] ?? 0, vn[c * 3 + 1] ?? 1, vn[c * 3 + 2] ?? 0);
        }
      }
    }
  }
  return Object.entries(groups).filter(([, a]) => a.length).map(([mtl, a]) => ({ mtl, data: new Float32Array(a) }));
}

/** Le modèle : `readMeta(userId)` rend le JSON 3D (par défaut, lu d'ici avec la session). */
export async function load(userId, readMeta = meta) {
  const m = await readMeta(userId);
  const [obj, mtl] = await Promise.all([fetch(cdn(m.obj)).then(r => r.text()), fetch(cdn(m.mtl)).then(r => r.text())]);
  const mats = parseMtl(mtl);
  const maps = [...new Set(Object.values(mats).map(x => x.map).filter(Boolean))];
  const images = Object.fromEntries(await Promise.all(maps.map(async h =>
    [h, await fetch(cdn(h)).then(r => r.blob()).then(b => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })).catch(() => null)])));
  return { meta: m, groups: parseObj(obj), mats, images };
}

/* ------------------------------ le rendu ------------------------------ */

const VS = `attribute vec3 p;attribute vec2 t;attribute vec3 n;uniform mat4 mvp;varying vec2 vt;varying vec3 vn;
  void main(){vt=t;vn=n;gl_Position=mvp*vec4(p,1.0);}`;
const FS = `precision mediump float;varying vec2 vt;varying vec3 vn;uniform sampler2D tex;uniform vec3 kd;uniform float d;uniform float skin;
  void main(){vec4 c=texture2D(tex,vt);if(skin>0.5)c=vec4(mix(kd,c.rgb,c.a),1.0);if(c.a*d<0.08)discard;
    float l=0.70+0.34*max(dot(normalize(vn),normalize(vec3(0.35,0.9,0.45))),0.0)+0.12*max(dot(normalize(vn),normalize(vec3(-0.6,0.3,-0.7))),0.0);
    gl_FragColor=vec4(c.rgb*l,c.a*d);}`;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function mvpOf(eye, at, fovDeg, aspect) {
  const f = 1 / Math.tan(fovDeg * Math.PI / 360), near = 0.1, far = 500;
  const z = norm(sub(eye, at)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  const view = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
  const proj = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += proj[k * 4 + r] * view[c * 4 + k];
    out[c * 4 + r] = s;
  }
  return out;
}

/**
 * La caméra de Roblox pour ces réglages. Le JSON 3D donne la caméra de la miniature « corps entier »
 * telle que Roblox la calcule pour les réglages ENREGISTRÉS (`saved`) : on en déduit sa caméra
 * neutre (angle, élévation, distance d'ajustement), puis on applique les réglages en cours. Tête :
 * même angle, cadrée sur le haut de la boîte. Exposé pour les tests.
 */
export function cameraFor(m, type, s, saved = { fov: m.camera.fov, rot: 0, dist: 1 }) {
  const { min, max } = m.aabb;
  const c = [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2];
  const p = [m.camera.position.x, m.camera.position.y, m.camera.position.z];
  const rel = sub(p, c);
  const d0 = Math.hypot(...rel);
  // `s.pitch` (degrés) : l'élévation libre du studio photo ; sans, celle de la miniature Roblox.
  const pitch = Number.isFinite(s.pitch) ? s.pitch * Math.PI / 180 : Math.asin(rel[1] / d0);
  const yaw = Math.atan2(rel[0], rel[2]) - saved.rot * Math.PI / 180 + s.rot * Math.PI / 180;
  const tanH = (deg) => Math.tan(deg * Math.PI / 360);
  const fit = d0 / (saved.dist || 1) * tanH(saved.fov);            // distance neutre × tan(fov/2)
  let at = c, d = fit / tanH(s.fov) * s.dist;
  if (type === 1) {
    // shortcut: la tête d'un personnage Roblox (R6 comme R15 à l'échelle 1) a son centre à ~4,5 studs des pieds ;
    // le haut de la boîte, lui, est souvent un chapeau. Faux pour un avatar mis à l'échelle : à reprendre avec le squelette.
    at = [c[0], Math.min(min.y + 4.5, max.y - 0.5), c[2]];
    d = 1.6 / tanH(s.fov) * s.dist;
  }
  const eye = [at[0] + d * Math.cos(pitch) * Math.sin(yaw), at[1] + d * Math.sin(pitch), at[2] + d * Math.cos(pitch) * Math.cos(yaw)];
  return { eye, at };
}

export function view(canvas, model) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: false });
  if (!gl) throw new Error('WebGL indisponible');
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const loc = (n) => gl.getAttribLocation(prog, n), uni = (n) => gl.getUniformLocation(prog, n);
  const clear = gl.createTexture();   // pas de texture : rien que la couleur
  gl.bindTexture(gl.TEXTURE_2D, clear);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  const layers = new Map();
  let parts = [];
  /** Une couche nommée du modèle (la cabine d'essayage en ajoute une par accessoire). Sans modèle : retirée. */
  function put(name, model) {
    const old = layers.get(name);
    for (const o of old?.parts || []) gl.deleteBuffer(o.buf);
    for (const t of Object.values(old?.texOf || {})) gl.deleteTexture(t);
    layers.delete(name);
    const texOf = {};
    for (const [h, img] of Object.entries(model?.images || {})) {
      if (!img) continue;
      const t = texOf[h] = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    if (model) layers.set(name, { texOf, parts: model.groups.map(g => {
      const mat = model.mats[g.mtl] || { kd: [1, 1, 1], map: '', d: 1 };
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, g.data, gl.STATIC_DRAW);
      const tex = texOf[mat.map];
      // Le corps (« Player… ») : la texture se pose sur la couleur de peau, son vide laisse voir la peau. Un accessoire texturé
      // ignore `Kd`, un gris par défaut ; sans texture, `Kd` est sa couleur.
      return { buf, count: g.data.length / 8, mat, tex: tex || clear, skin: !tex || g.mtl.startsWith('Player') };
    }) });
    // Les lots opaques d'abord, les transparents ensuite : sinon ils masquent ce qui est derrière.
    parts = [...layers.values()].flatMap(l => l.parts).sort((x, y) => y.mat.d - x.mat.d);
  }
  put('', model);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);   // comme Roblox : une surface ne se voit que de face (certains items ont une coque retournée pour le contour)
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  /** `size` : les pixels voulus ; sans, ceux du canvas affiché. Une toile hors page n'en a pas. */
  const draw = function (cam, fovDeg, size = null) {
    const w = size?.w ?? Math.round(canvas.clientWidth * devicePixelRatio), h = size?.h ?? Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(uni('mvp'), false, mvpOf(cam.eye, cam.at, fovDeg, w / h || 1));
    for (const part of parts) {
      gl.bindBuffer(gl.ARRAY_BUFFER, part.buf);
      for (const [name, size, off] of [['p', 3, 0], ['t', 2, 12], ['n', 3, 20]]) {
        const l = loc(name);
        if (l < 0) continue;
        gl.enableVertexAttribArray(l);
        gl.vertexAttribPointer(l, size, gl.FLOAT, false, 32, off);
      }
      gl.bindTexture(gl.TEXTURE_2D, part.tex);
      gl.uniform3fv(uni('kd'), part.mat.kd);
      gl.uniform1f(uni('d'), part.mat.d);
      gl.uniform1f(uni('skin'), part.skin ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, part.count);
    }
  };
  return Object.assign(draw, { put });
}

