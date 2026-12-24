/**
 * Lire un maillage Roblox (« version 1.00 » à « 5.00 ») : le moteur d'avatar.
 * readMesh(octets) -> { data: Float32Array (x, y, z, nx, ny, nz, u, v par sommet), index: Uint32Array },
 * niveau de détail le plus fin seulement. v va vers le bas, comme l'image. Les versions compressées
 * (6 et plus) sont refusées : à l'appelant de garder le rendu de Roblox.
 */
const text = new TextDecoder();

function v1(src, half) {
  const n = src.match(/\[[^\]]*\]/g) || [];
  const verts = Math.floor(n.length / 3), data = new Float32Array(verts * 8);
  const k = half ? 0.5 : 1;                             // la version 1.00 est écrite deux fois trop grande
  for (let i = 0; i < verts; i++) {
    const [p, m, t] = [0, 1, 2].map(j => n[i * 3 + j].slice(1, -1).split(',').map(Number));
    data.set([p[0] * k, p[1] * k, p[2] * k, m[0], m[1], m[2], t[0], 1 - t[1]], i * 8);
  }
  return { data, index: Uint32Array.from({ length: verts - verts % 3 }, (_, i) => i) };
}

export function readMesh(buf) {
  const head = text.decode(buf.subarray(0, 12));
  const ver = /^version (\d)\.(\d\d)/.exec(head);
  if (!ver) throw new Error('maillage inconnu');
  const major = Number(ver[1]);
  if (major === 1) return v1(text.decode(buf), ver[2] === '00');
  if (major > 5) throw new Error(`maillage version ${major}`);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const base = buf[12] === 13 ? 14 : 13;                // « \n » ou « \r\n » après la version
  const u16 = (o) => dv.getUint16(base + o, true), u32 = (o) => dv.getUint32(base + o, true);
  const size = u16(0);
  let stride = 40, verts, faces, lods = 0, bones = 0;
  if (major === 2) { stride = buf[base + 2]; verts = u32(4); faces = u32(8); }
  else if (major === 3) { stride = buf[base + 2]; lods = u16(6); verts = u32(8); faces = u32(12); }
  else { verts = u32(4); faces = u32(8); lods = u16(12); bones = u16(14); }
  let at = base + size;
  const vAt = at; at += verts * stride + (bones ? verts * 8 : 0);
  const fAt = at; at += faces * 12;
  if (stride < 32 || at > buf.length) throw new Error('maillage tronqué');
  if (major >= 4) at += bones * 60;
  let last = faces;
  if (lods > 1) { const a = dv.getUint32(at, true), b = dv.getUint32(at + 4, true); if (a === 0 && b > 0 && b <= faces) last = b; }
  const data = new Float32Array(verts * 8);
  for (let i = 0; i < verts; i++) for (let k = 0; k < 8; k++) data[i * 8 + k] = dv.getFloat32(vAt + i * stride + k * 4, true);
  const index = new Uint32Array(last * 3);
  for (let i = 0; i < index.length; i++) if ((index[i] = dv.getUint32(fAt + i * 4, true)) >= verts) throw new Error('maillage abîmé');
  // Quelques vieux fichiers ont des sommets vides (NaN) : à zéro, ils ne faussent plus la boîte du modèle.
  for (let i = 0; i < data.length; i++) if (!Number.isFinite(data[i])) data[i] = 0;
  return { data, index };
}
