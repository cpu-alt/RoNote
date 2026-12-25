/**
 * Une vidéo encodée image par image (WebCodecs, H.264 + AAC, rangée par mp4.js) : le Studio Flex et « Mon année »
 * (src/wrapped/) s'en servent. Aucune image sautée, quelle que soit la vitesse du PC.
 */
import { muxMp4 } from './mp4.js';
import { breathe } from './gif.js';

export const AUDIO_BPS = 192e3;

/** H.264, du profil le plus exigeant au plus simple : le premier que l'encodeur du navigateur accepte à cette taille. */
const AVC = ['avc1.640034', 'avc1.640033', 'avc1.64002A', 'avc1.4D0034', 'avc1.42E034'];
export async function videoConfig({ w, h }, fps, bitrate) {
  if (!globalThis.VideoEncoder || !globalThis.VideoFrame) return null;
  for (const codec of AVC) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps, bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' } };
    if ((await VideoEncoder.isConfigSupported(cfg).catch(() => null))?.supported) return cfg;
  }
  return null;
}
export async function audioConfig(bitrate = AUDIO_BPS) {
  const cfg = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate };
  return globalThis.AudioEncoder && (await AudioEncoder.isConfigSupported(cfg).catch(() => null))?.supported ? cfg : null;
}
const bytes = (chunk) => { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); return d; };

/**
 * `draw(canvas, ms)` dessine l'image de l'instant `ms` ; `step(faites, total)` après chacune (il peut lever pour annuler).
 * `audio` : la piste rendue par encodeAudio, ou null.
 */
export async function encodeVideo(cfg, audio, { dur, fps, draw, step }) {
  const out = Object.assign(document.createElement('canvas'), { width: cfg.width, height: cfg.height });
  const samples = [];
  let description = null, failed = null;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description) description = new Uint8Array(meta.decoderConfig.description);
      samples.push({ data: bytes(chunk), dur: 1000, key: chunk.type === 'key' });
    },
    error: (e) => { failed = e; },
  });
  enc.configure(cfg);
  const frames = Math.max(1, Math.round(dur / 1000 * fps));
  try {
    for (let i = 0; i < frames; i++) {
      if (failed) throw failed;
      await draw(out, i * 1000 / fps);
      const frame = new VideoFrame(out, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      enc.encode(frame, { keyFrame: i % (fps * 2) === 0 });   // une image clé toutes les 2 s
      frame.close();
      while (enc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 4));
      step?.(i + 1, frames);
      if (i % 3 === 2) await breathe();
    }
    await enc.flush();
  } finally { if (enc.state !== 'closed') enc.close(); }
  if (failed || !description || !samples.length) throw failed || new Error('encoder');
  const tracks = [{ kind: 'video', width: cfg.width, height: cfg.height, timescale: fps * 1000, description, samples }];
  if (audio) tracks.push(audio);
  return muxMp4(tracks);
}

/** Le son de la vidéo, mixé hors temps réel (départ, boucle, volume, fondu de fin), puis encodé en AAC. */
export async function encodeAudio(cfg, buf, off, dur, vol) {
  const sr = cfg.sampleRate, len = Math.ceil(sr * dur / 1000), end = dur / 1000;
  const mix = new OfflineAudioContext(2, len, sr);
  const src = Object.assign(mix.createBufferSource(), { buffer: buf, loop: true }), gain = mix.createGain();
  src.connect(gain).connect(mix.destination);
  gain.gain.setValueAtTime(vol, 0);
  gain.gain.setValueAtTime(vol, Math.max(0, end - 0.8));
  gain.gain.linearRampToValueAtTime(0, end);
  src.start(0, off);
  const pcm = await mix.startRendering();
  const samples = [];
  let description = null, failed = null;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description) description = new Uint8Array(meta.decoderConfig.description);
      samples.push({ data: bytes(chunk), dur: Math.round((chunk.duration || 1024 / sr * 1e6) * sr / 1e6) || 1024 });
    },
    error: (e) => { failed = e; },
  });
  enc.configure(cfg);
  for (let at = 0; at < len; at += sr) {
    const n = Math.min(sr, len - at), data = new Float32Array(n * 2);
    data.set(pcm.getChannelData(0).subarray(at, at + n), 0);
    data.set(pcm.getChannelData(1).subarray(at, at + n), n);
    const chunk = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(at / sr * 1e6), data });
    enc.encode(chunk);
    chunk.close();
  }
  await enc.flush();
  enc.close();
  if (failed || !description) throw failed || new Error('aac');
  return { kind: 'audio', channels: 2, timescale: sr, bitrate: cfg.bitrate, description, samples };
}
