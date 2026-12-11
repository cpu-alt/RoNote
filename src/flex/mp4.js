/**
 * RoNote : un MP4 à partir de ce que WebCodecs encode (11 déc.).
 *
 * L'export vidéo du Studio Flex était filmé en temps réel (MediaRecorder) : une image un peu lente à dessiner
 * sautait, et le débit n'était pas réglable. Il est maintenant encodé image par image (VideoEncoder H.264,
 * AudioEncoder AAC) puis rangé ici dans un MP4 classique, `moov` en tête : Discord le lit dès le début du
 * téléchargement et connaît sa durée. Une piste vidéo, une piste son facultative, un échantillon par bloc.
 */

const enc = new TextEncoder();
const u8 = (...n) => Uint8Array.from(n);
const u16 = (n) => u8(n >> 8 & 255, n & 255);
const u32 = (n) => u8(n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255);
const str = (s) => enc.encode(s);
const zeros = (n) => new Uint8Array(n);

function cat(parts) {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const box = (type, ...parts) => { const body = cat(parts); return cat([u32(body.length + 8), str(type), body]); };
const full = (type, version, flags, ...parts) => box(type, u8(version), u8(flags >> 16 & 255, flags >> 8 & 255, flags & 255), ...parts);
const MATRIX = cat([u32(0x10000), u32(0), u32(0), u32(0), u32(0x10000), u32(0), u32(0), u32(0), u32(0x40000000)]);

/** Un descripteur MPEG-4 (esds) : tag, taille sur 4 octets, contenu. */
const desc = (tag, ...parts) => { const body = cat(parts); const n = body.length; return cat([u8(tag, 0x80 | n >> 21 & 127, 0x80 | n >> 14 & 127, 0x80 | n >> 7 & 127, n & 127), body]); };

function sampleEntry(tr) {
  if (tr.kind === 'video') {
    return box('avc1', zeros(6), u16(1), zeros(16), u16(tr.width), u16(tr.height), u32(0x480000), u32(0x480000),
      u32(0), u16(1), zeros(32), u16(0x18), u16(0xffff), box('avcC', tr.description));
  }
  const esds = full('esds', 0, 0, desc(3, u16(1), u8(0),
    desc(4, u8(0x40, 0x15), u8(0, 0, 0), u32(tr.bitrate), u32(tr.bitrate), desc(5, tr.description)), desc(6, u8(2))));
  return box('mp4a', zeros(6), u16(1), zeros(8), u16(tr.channels), u16(16), u16(0), u16(0), u32(tr.timescale << 16 >>> 0), esds);
}

/** Les durées, en plages (stts). */
function stts(samples) {
  const runs = [];
  for (const s of samples) {
    const last = runs[runs.length - 1];
    if (last && last[1] === s.dur) last[0]++; else runs.push([1, s.dur]);
  }
  return full('stts', 0, 0, u32(runs.length), ...runs.map(([n, d]) => cat([u32(n), u32(d)])));
}

function trak(tr, id, offsets, movieMs) {
  const dur = tr.samples.reduce((a, s) => a + s.dur, 0);
  const video = tr.kind === 'video';
  const keys = video ? tr.samples.flatMap((s, i) => (s.key ? [i + 1] : [])) : [];
  const stbl = box('stbl',
    full('stsd', 0, 0, u32(1), sampleEntry(tr)),
    stts(tr.samples),
    ...(video ? [full('stss', 0, 0, u32(keys.length), ...keys.map(u32))] : []),
    full('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1)),
    full('stsz', 0, 0, u32(0), u32(tr.samples.length), ...tr.samples.map(s => u32(s.data.length))),
    full('stco', 0, 0, u32(offsets.length), ...offsets.map(u32)));
  const minf = box('minf', video ? full('vmhd', 0, 1, zeros(8)) : full('smhd', 0, 0, zeros(4)),
    box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), stbl);
  const hdlr = full('hdlr', 0, 0, u32(0), str(video ? 'vide' : 'soun'), zeros(12), str(video ? 'RoNote video\0' : 'RoNote sound\0'));
  return box('trak',
    full('tkhd', 0, 3, u32(0), u32(0), u32(id), u32(0), u32(movieMs), zeros(8), u16(0), u16(0), u16(video ? 0 : 0x100), u16(0),
      MATRIX, u32(video ? tr.width << 16 : 0), u32(video ? tr.height << 16 : 0)),
    box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(tr.timescale), u32(dur), u16(0x55c4), u16(0)), hdlr, minf));
}

/**
 * tracks : [{ kind: 'video', width, height, timescale, description (avcC), samples: [{ data, dur, key }] },
 *           { kind: 'audio', channels, timescale (= fréquence), bitrate, description (AudioSpecificConfig), samples: [{ data, dur }] }]
 * Rend un Blob video/mp4.
 */
export function muxMp4(tracks) {
  const ms = Math.max(...tracks.map(tr => Math.round(tr.samples.reduce((a, s) => a + s.dur, 0) / tr.timescale * 1000)));
  const ftyp = box('ftyp', str('isom'), u32(0x200), str('isomiso2avc1mp41'));
  const moov = (offsets) => box('moov',
    full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(ms), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(tracks.length + 1)),
    ...tracks.map((tr, i) => trak(tr, i + 1, offsets[i], ms)));
  // Les adresses des échantillons dépendent de la taille de moov, qui ne dépend que de leur nombre : un premier
  // moov aux adresses nulles donne sa taille, le second porte les vraies.
  const size = moov(tracks.map(tr => tr.samples.map(() => 0))).length;
  let at = ftyp.length + size + 8;
  const offsets = tracks.map(tr => tr.samples.map(s => { const o = at; at += s.data.length; return o; }));
  const mdat = tracks.flatMap(tr => tr.samples.map(s => s.data));
  return new Blob([ftyp, moov(offsets), u32(at - ftyp.length - size), str('mdat'), ...mdat], { type: 'video/mp4' });
}
