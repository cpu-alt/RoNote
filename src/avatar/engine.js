/**
 * ==========================================================================
 *  LE MOTEUR D'AVATAR : assembler et animer un personnage R15 sans Roblox
 * --------------------------------------------------------------------------
 *  Comme en jeu : un accessoire porte un point d'attache (HatAttachment…), le
 *  corps porte le même, l'accessoire se pose là où ils coïncident. Équiper ne
 *  touche que l'accessoire : le reste est déjà dans la carte graphique.
 *
 *  readAccessory(racines) -> { mesh, texture, at, ... } : quels fichiers lire, où le poser
 *  readRig(racines)       -> les pièces du corps et leurs articulations
 *  stage(canvas, rig)     -> { setBody, equip, remove, draw }
 *  Rien ici ne fait de requête : l'appelant fournit les octets.
 * ==========================================================================
 */
import { walk } from './rbxm.js';

/* Matrices 4 × 4 rangées par colonnes, comme WebGL les attend. */
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
export const mat = (cf) => (cf ? [cf.r[0], cf.r[3], cf.r[6], 0, cf.r[1], cf.r[4], cf.r[7], 0, cf.r[2], cf.r[5], cf.r[8], 0, ...cf.p, 1] : ID);
/** L'inverse d'un repère (rotation et position, sans échelle). */
export const inv = (m) => { const t = (i) => -(m[i * 4] * m[12] + m[i * 4 + 1] * m[13] + m[i * 4 + 2] * m[14]); return [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, t(0), t(1), t(2), 1]; };
const scale = ([x, y, z], [a, b, c] = [0, 0, 0]) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, a, b, c, 1];
const turn = (x, y, z) => {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return mul(mul([1, 0, 0, 0, 0, a, b, 0, 0, -b, a, 0, 0, 0, 0, 1], [c, 0, -d, 0, 0, 1, 0, 0, d, 0, c, 0, 0, 0, 0, 1]), [e, f, 0, 0, -f, e, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
};

export const assetId = (v) => Number(/(\d+)\s*$/.exec(String(v || ''))?.[1]) || 0;
const looks = (part) => {
  const special = part.children.find(o => o.class === 'SpecialMesh');
  const p = special?.props || part.props;
  return { mesh: assetId(p.MeshId) || assetId(p.MeshContent), texture: assetId(p.TextureId) || assetId(p.TextureID) || assetId(p.TextureContent),
    tint: special?.props.VertexColor || [1, 1, 1], scale: special ? special.props.Scale || [1, 1, 1] : null, offset: special?.props.Offset || [0, 0, 0],
    size: part.props.size || part.props.Size || [1, 1, 1], alpha: 1 - (part.props.Transparency || 0) };
};

/** null : ce n'est pas un accessoire rigide (vêtement 3D, outil…), au rendu de Roblox de jouer. */
export function readAccessory(roots) {
  const acc = roots.find(o => o.class === 'Accessory' || o.class === 'Hat');
  const handle = acc?.children.find(o => o.props.Name === 'Handle');
  if (!handle || [...walk([acc])].some(o => o.class === 'WrapLayer')) return null;
  const look = looks(handle), at = handle.children.find(o => o.class === 'Attachment');
  // Les plus vieux chapeaux n'ont pas de point d'attache : leur position est sur l'accessoire lui-même.
  return look.mesh ? { ...look, name: acc.props.Name, at: at ? at.props.Name : 'HatAttachment', attached: !!at, world: mat(handle.props.CFrame), frame: mat(at?.props.CFrame || acc.props.AttachmentPoint) } : null;
}

const JOINTS = { LowerTorso: ['HumanoidRootPart', 'Root'], UpperTorso: ['LowerTorso', 'Waist'], Head: ['UpperTorso', 'Neck'] };
for (const s of ['Left', 'Right']) {
  JOINTS[s + 'UpperArm'] = ['UpperTorso', s + 'Shoulder']; JOINTS[s + 'LowerArm'] = [s + 'UpperArm', s + 'Elbow']; JOINTS[s + 'Hand'] = [s + 'LowerArm', s + 'Wrist'];
  JOINTS[s + 'UpperLeg'] = ['LowerTorso', s + 'Hip']; JOINTS[s + 'LowerLeg'] = [s + 'UpperLeg', s + 'Knee']; JOINTS[s + 'Foot'] = [s + 'LowerLeg', s + 'Ankle'];
}
export function readRig(roots) {
  const parts = {}, points = {};
  for (const o of walk(roots)) {
    if (!/^(Mesh)?Part$/.test(o.class) || !(o.props.Name === 'HumanoidRootPart' || JOINTS[o.props.Name])) continue;
    const name = o.props.Name, at = Object.fromEntries(o.children.filter(c => c.class === 'Attachment').map(c => [c.props.Name, mat(c.props.CFrame)]));
    parts[name] = { ...looks(o), at };
    for (const k of Object.keys(at)) if (!/Rig/.test(k)) points[k] = name;
  }
  for (const [name, [parent, joint]] of Object.entries(JOINTS)) if (!parts[name]?.at[joint + 'RigAttachment'] || !parts[parent]?.at[joint + 'RigAttachment']) throw new Error('squelette incomplet : ' + name);
  return { parts, points };
}
/** Où est chaque pièce : du bassin vers les extrémités. `bend[articulation]` = angles en radians. */
export function pose(rig, bend = {}) {
  const world = { HumanoidRootPart: ID };
  const put = (name) => {
    if (world[name]) return world[name];
    const [parent, joint] = JOINTS[name], key = joint + 'RigAttachment', b = bend[joint];
    const base = mul(put(parent), rig.parts[parent].at[key]);
    return (world[name] = mul(b ? mul(base, turn(...b)) : base, inv(rig.parts[name].at[key])));
  };
  Object.keys(JOINTS).forEach(put);
  return world;
}
/** L'accessoire dans le repère de la pièce qui le porte. null : ce corps n'a pas ce point d'attache. */
export function seat(rig, item) {
  const part = rig.points[item.at];
  return part ? { part, m: mul(rig.parts[part].at[item.at], inv(item.frame)) } : null;
}
/** Une respiration discrète, bras le long du corps : au repos comme en jeu. */
export const idle = (t) => {
  const a = Math.sin(t * 1.6), b = Math.sin(t * 0.8);
  return { Waist: [0.012 * a, 0.03 * b, 0], Neck: [-0.02 * a, 0.05 * b, 0], LeftShoulder: [0.04 * a, 0, -0.05 - 0.02 * a], RightShoulder: [-0.04 * a, 0, 0.05 + 0.02 * a], LeftElbow: [0.12, 0, 0], RightElbow: [0.12, 0, 0] };
};

const VS = `attribute vec3 p;attribute vec3 n;attribute vec2 t;uniform mat4 cam,m;varying vec2 vt;varying vec3 vn;
  void main(){vt=t;vn=mat3(m)*n;gl_Position=cam*m*vec4(p,1.0);}`;
const FS = `precision mediump float;varying vec2 vt;varying vec3 vn;uniform sampler2D tex;uniform vec3 tint;uniform float alpha,skin;
  void main(){vec4 c=texture2D(tex,vt);c=mix(c,vec4(mix(tint,c.rgb,c.a),1.0),skin);if(c.a*alpha<0.1)discard;
    vec3 n=normalize(vn);float l=0.62+0.36*max(dot(n,normalize(vec3(-0.35,0.9,-0.6))),0.0)+0.14*max(dot(n,normalize(vec3(0.7,0.2,-0.6))),0.0);
    gl_FragColor=vec4(c.rgb*mix(tint,vec3(1.0),skin)*l*c.a*alpha,c.a*alpha);}`;

function camera(yaw, pitch, dist, aim, aspect) {
  const f = 1 / Math.tan(0.26), near = 0.1, far = 200;
  const eye = mul(mul(scale([1, 1, 1], [0, 0, -dist]), turn(pitch, 0, 0)), mul(turn(0, yaw + Math.PI, 0), scale([1, 1, 1], aim.map(x => -x))));
  return mul([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0], eye);
}

export function stage(canvas, rig) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true });
  if (!gl) throw new Error('WebGL indisponible');
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog); gl.useProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('WebGL : ' + gl.getProgramInfoLog(prog));
  gl.getExtension('OES_element_index_uint');
  const U = Object.fromEntries(['cam', 'm', 'tint', 'alpha', 'skin'].map(k => [k, gl.getUniformLocation(prog, k)]));
  const A = [['p', 3, 0], ['n', 3, 12], ['t', 2, 24]].map(([k, n, off]) => { const l = gl.getAttribLocation(prog, k); gl.enableVertexAttribArray(l); return [l, n, off]; });
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const texture = (img, blank) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(blank));
    const two = img && !(img.width & (img.width - 1)) && !(img.height & (img.height - 1));   // WebGL 1 : ni répétition ni niveaux sinon
    if (two) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, two ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, two ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return t;
  };
  const white = texture(null, [255, 255, 255, 255]), none = texture(null, [0, 0, 0, 0]);
  /** `skin` : la texture se pose sur la couleur du corps (visage), au lieu d'être teintée. */
  function model(look, mesh, img, skin) {
    const vb = gl.createBuffer(), ib = gl.createBuffer(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < mesh.data.length; i++) { const k = i % 8; if (k < 3) { lo[k] = Math.min(lo[k], mesh.data[i]); hi[k] = Math.max(hi[k], mesh.data[i]); } }
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.STATIC_DRAW);
    // Une MeshPart est étirée à sa taille ; un SpecialMesh a sa propre échelle.
    const fit = look.scale || look.size.map((s, k) => s / ((hi[k] - lo[k]) || 1));
    return { vb, ib, n: mesh.index.length, tex: img ? texture(img) : skin ? none : white, own: !!img, fit: scale(fit, look.offset), tint: look.tint, alpha: look.alpha, skin: skin ? 1 : 0 };
  }
  const free = (o) => { gl.deleteBuffer(o.vb); gl.deleteBuffer(o.ib); if (o.own) gl.deleteTexture(o.tex); };
  const body = new Map(), worn = new Map();
  const swap = (map, key, o) => { if (map.has(key)) free(map.get(key)); map.set(key, o); };

  return {
    setBody(name, mesh, img, tint) { swap(body, name, { ...model({ ...rig.parts[name], tint }, mesh, img, true), part: name, m: ID }); },
    /** Rend false si ce corps ne peut pas le porter. */
    equip(id, item, mesh, img) {
      const s = seat(rig, item);
      if (!s) return false;
      swap(worn, id, { ...model(item, mesh, img, false), ...s, born: performance.now() });
      return true;
    },
    remove(id) { if (worn.has(id)) { free(worn.get(id)); worn.delete(id); } },
    has: (id) => worn.has(id),
    draw({ yaw = 0, pitch = 0.05, dist = 15, aim = [0, -0.3, 0], bend = {} } = {}) {
      const w = Math.round(canvas.clientWidth * devicePixelRatio) || canvas.width, h = Math.round(canvas.clientHeight * devicePixelRatio) || canvas.height;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(U.cam, false, camera(yaw, pitch, dist, aim, w / h));
      const world = pose(rig, bend), now = performance.now();
      for (const o of [...body.values(), ...[...worn.values()].sort((a, b) => b.alpha - a.alpha)]) {
        const age = o.born ? Math.min(1, (now - o.born) / 180) : 1, pop = 1 + 0.14 * Math.sin(age * Math.PI);   // un léger rebond en s'équipant
        gl.uniformMatrix4fv(U.m, false, mul(mul(world[o.part], o.m), pop === 1 ? o.fit : mul(scale([pop, pop, pop]), o.fit)));
        gl.uniform3fv(U.tint, o.tint); gl.uniform1f(U.alpha, o.alpha); gl.uniform1f(U.skin, o.skin);
        gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.bindBuffer(gl.ARRAY_BUFFER, o.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.ib);
        for (const [l, n, off] of A) gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, off);
        gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_INT, 0);
      }
    }
  };
}
