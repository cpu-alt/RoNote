/**
 * ==========================================================================
 *  LIRE UN MODÈLE ROBLOX (.rbxm binaire ou .rbxmx) : le moteur d'avatar
 * --------------------------------------------------------------------------
 *  Un accessoire est un petit arbre d'instances : Accessory › Handle (la pièce)
 *  › SpecialMesh et Attachment. On ne lit que ce qu'il faut pour le dessiner :
 *  chaînes, nombres, vecteurs, repères (CFrame) et liens de parenté. Un type de
 *  propriété inconnu est ignoré, jamais deviné.
 *
 *  readModel(octets) -> [{ class, props: { nom: valeur }, parent, children }] (les racines)
 *  Un CFrame est rendu { p: [x, y, z], r: [9 nombres, ligne par ligne] }.
 * ==========================================================================
 */
const MAGIC = '<roblox!';
const text = new TextDecoder();

/** Un bloc LZ4 (sans en-tête) de taille connue. */
export function lz4(src, size) {
  const out = new Uint8Array(size);
  let i = 0, o = 0;
  const more = (n) => { if (n === 15) { let b; do { b = src[i++]; n += b; } while (b === 255); } return n; };
  while (i < src.length) {
    const token = src[i++];
    const lit = more(token >> 4);
    if (o + lit > size || i + lit > src.length) throw new Error('LZ4 abîmé');
    out.set(src.subarray(i, i + lit), o); i += lit; o += lit;
    if (i >= src.length) break;
    const back = src[i] | (src[i + 1] << 8); i += 2;
    const len = more(token & 15) + 4;
    if (!back || back > o || o + len > size) throw new Error('LZ4 abîmé');
    for (let k = 0; k < len; k++, o++) out[o] = out[o - back];
  }
  return out;
}

const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];
/** Les 24 rotations droites tiennent sur un octet : l'axe de droite et celui du haut. */
function straight(id) {
  const x = AXES[Math.floor((id - 1) / 6)], y = AXES[(id - 1) % 6];
  if (!x || !y) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

function reader(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let at = 0;
  const r = {
    u8: () => buf[at++], i32: () => (at += 4, dv.getInt32(at - 4, true)), u32: () => (at += 4, dv.getUint32(at - 4, true)),
    f32: () => (at += 4, dv.getFloat32(at - 4, true)), f64: () => (at += 8, dv.getFloat64(at - 8, true)),
    bytes: (n) => { if (at + n > buf.length) throw new Error('fichier tronqué'); at += n; return buf.subarray(at - n, at); },
    str: () => text.decode(r.bytes(r.u32())),
    /** n mots de 4 octets, rangés octet de poids fort d'abord, tous ensemble. */
    words(n) {
      const b = r.bytes(n * 4), out = new Uint32Array(n);
      for (let k = 0; k < n; k++) out[k] = ((b[k] << 24) | (b[n + k] << 16) | (b[2 * n + k] << 8) | b[3 * n + k]) >>> 0;
      return out;
    },
    ints: (n) => Array.from(r.words(n), v => (v >>> 1) ^ -(v & 1)),
    refs: (n) => { let s = 0; return r.ints(n).map(v => (s += v)); },
    floats(n) {
      const w = r.words(n), f = new Float32Array(1), u = new Uint32Array(f.buffer);
      return Array.from(w, v => { u[0] = (v >>> 1) | (v << 31); return f[0]; });
    },
    left: () => buf.length - at
  };
  return r;
}

function values(type, r, n) {
  const many = (f) => Array.from({ length: n }, f);
  switch (type) {
    case 0x01: return many(() => r.str());
    case 0x02: return many(() => !!r.u8());
    case 0x03: return r.ints(n);
    case 0x04: return r.floats(n);
    case 0x05: return many(() => r.f64());
    case 0x0E: { const x = r.floats(n), y = r.floats(n), z = r.floats(n); return many((_, i) => [x[i], y[i], z[i]]); }
    case 0x10: {
      const rot = many(() => { const id = r.u8(); return id ? straight(id) : Array.from({ length: 9 }, () => r.f32()); });
      const x = r.floats(n), y = r.floats(n), z = r.floats(n);
      return many((_, i) => ({ p: [x[i], y[i], z[i]], r: rot[i] }));
    }
    case 0x12: return Array.from(r.words(n));
    case 0x22: {                                      // Content : la sorte de chaque valeur, puis les adresses
      const kinds = r.ints(n), uris = Array.from({ length: r.u32() }, () => r.str());
      let k = 0;
      return kinds.map(s => (s === 1 ? uris[k++] : ''));
    }
    default: return null;
  }
}

function binary(buf, inflate) {
  const r = reader(buf);
  r.bytes(16); r.i32(); r.i32(); r.bytes(8);
  const types = new Map(), all = new Map();
  while (r.left() >= 16) {
    const name = text.decode(r.bytes(4)).replace(/\0/g, '');
    const packed = r.u32(), size = r.u32(); r.bytes(4);
    if (size > 64e6) throw new Error('bloc trop gros');
    if (name === 'END') break;
    const raw = r.bytes(packed || size);
    const zstd = packed && raw[0] === 0x28 && raw[1] === 0xB5 && raw[2] === 0x2F && raw[3] === 0xFD;
    if (!['INST', 'PROP', 'PRNT'].includes(name)) continue;
    const c = reader(!packed ? raw : zstd ? inflate(raw, size) : lz4(raw, size));
    if (name === 'INST') {
      const id = c.i32(), cls = c.str(); c.u8();
      const list = c.refs(c.i32()).map(ref => { const o = { class: cls, props: {}, parent: null, children: [] }; all.set(ref, o); return o; });
      types.set(id, list);
    } else if (name === 'PROP') {
      const list = types.get(c.i32()) || [], prop = c.str();
      if (!c.left()) continue;
      const v = values(c.u8(), c, list.length);
      if (v) list.forEach((o, i) => { o.props[prop] = v[i]; });
    } else {
      c.u8();
      const n = c.i32(), kids = c.refs(n), parents = c.refs(n);
      kids.forEach((k, i) => { const o = all.get(k), p = all.get(parents[i]); if (o && p) { o.parent = p; p.children.push(o); } });
    }
  }
  return [...all.values()].filter(o => !o.parent);
}

const plain = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
/** Le format XML des vieux items : des balises régulières, écrites par Studio. */
function xml(src) {
  const roots = [], stack = [];
  const re = /<Item\b[^>]*class="([^"]+)"[^>]*>|<\/Item>|<Properties>([\s\S]*?)<\/Properties>/g;
  for (let m; (m = re.exec(src));) {
    if (m[1]) {
      const o = { class: m[1], props: {}, parent: stack.at(-1) || null, children: [] };
      (o.parent ? o.parent.children : roots).push(o); stack.push(o);
    } else if (m[2] === undefined) stack.pop();
    else if (stack.length) {
      for (const p of m[2].matchAll(/<(\w+) name="([^"]+)"\s*(?:\/>|>([\s\S]*?)<\/\1>)/g)) {
        const [, kind, name, body = ''] = p;
        const num = (tag) => Number(new RegExp(`<${tag}>([^<]*)<`).exec(body)?.[1]) || 0;
        stack.at(-1).props[name] = kind === 'Vector3' ? [num('X'), num('Y'), num('Z')]
          : kind === 'CoordinateFrame' ? { p: [num('X'), num('Y'), num('Z')], r: ['R00', 'R01', 'R02', 'R10', 'R11', 'R12', 'R20', 'R21', 'R22'].map(num) }
          : kind === 'Content' || kind === 'ContentId' ? plain(/<url>([\s\S]*?)<\/url>/.exec(body)?.[1] || '')
          : kind === 'bool' ? body.trim() === 'true' : /^(float|double|int|int64|token)$/.test(kind) ? Number(body) : plain(body);
      }
    }
  }
  return roots;
}

/** `inflate(octets, taille)` : pour les blocs zstd (récents) ; sans lui, un tel fichier est refusé. */
export function readModel(buf, inflate = () => { throw new Error('bloc zstd'); }) {
  if (text.decode(buf.subarray(0, 8)) === MAGIC) return binary(buf, inflate);
  const src = text.decode(buf);
  if (/^\s*(?:<\?xml[^>]*>\s*)?<roblox\b/.test(src)) return xml(src);
  throw new Error('format inconnu');
}

/** Parcourt un arbre, racines comprises. */
export const walk = function* (list) { for (const o of list) { yield o; yield* walk(o.children); } };
