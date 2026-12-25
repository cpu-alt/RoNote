/**
 * MON ANNÉE : LA MUSIQUE
 *
 * Trois morceaux composés pour RoNote (tools/wrapped-music.py), au choix. En pause, le morceau ne s'arrête pas net : il
 * passe derrière une porte (filtre grave) et baisse. `levels()` rend l'énergie du moment, pour les barres et la lumière.
 */
import { clamp } from '../common/utils.js';

// Tempo et premier temps mesurés sur les fichiers : les scènes changent sur un temps (`toBeat`).
const BEAT = [[123.95, 0.406], [144, 0.37], [116, 0.239]];
export const TRACKS = ['1', '2', '3'].map(n => new URL(`../assets/wrapped/${n}.ogg`, import.meta.url).href);
const VOL = 0.6;

export function player(first = 0) {
  let ctx = null, gain, low, scan, bins, at = first, el = null, muted = false, behind = false;
  function open() {
    if (ctx) return;
    ctx = new AudioContext();
    gain = ctx.createGain(); gain.gain.value = 0;
    low = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' }); low.frequency.value = 20000;
    scan = Object.assign(ctx.createAnalyser(), { fftSize: 256, smoothingTimeConstant: 0.72 });
    bins = new Uint8Array(scan.frequencyBinCount);
    low.connect(gain).connect(ctx.destination); low.connect(scan);
  }
  const glide = (param, to, secs) => { param.cancelScheduledValues(ctx.currentTime); param.setTargetAtTime(to, ctx.currentTime, secs / 3); };
  function mix(secs = 0.5) {
    if (!ctx) return;
    glide(gain.gain, muted ? 0 : behind ? VOL * 0.35 : VOL, secs);
    glide(low.frequency, behind ? 420 : 20000, secs);
  }
  function load(n) {
    const old = el;
    if (old) { old.fade.gain.setTargetAtTime(0, ctx.currentTime, 0.18); setTimeout(() => { old.pause(); old.src = ''; }, 900); }
    at = (n + TRACKS.length) % TRACKS.length;
    el = Object.assign(new Audio(TRACKS[at]), { loop: true });
    el.fade = ctx.createGain();
    ctx.createMediaElementSource(el).connect(el.fade).connect(low);
    return el.play().catch(() => {});
  }
  return {
    /** À rappeler au premier geste si le navigateur a refusé le son au départ. */
    start() { open(); ctx.resume().catch(() => {}); if (!el) load(at); else if (el.paused) el.play().catch(() => {}); mix(1.2); },
    get blocked() { return !!ctx && ctx.state !== 'running'; },
    get track() { return at; },
    get muted() { return muted; },
    mute(on) { muted = on; mix(0.3); },
    behind(on) { behind = on; mix(0.45); },
    next() { open(); load(at + 1); mix(0.4); return at; },
    hide(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); },
    /** Secondes jusqu'au prochain temps fort (un sur deux) ; 0 sans musique. */
    toBeat() {
      if (!el || el.paused || muted || ctx.state !== 'running') return 0;
      const [bpm, first] = BEAT[at], two = 120 / bpm;
      return two - (((el.currentTime - first) % two) + two) % two;
    },
    /** [grave, bas-médium, médium, aigu], de 0 à 1. */
    levels() {
      if (!ctx || muted || ctx.state !== 'running') return [0, 0, 0, 0];
      scan.getByteFrequencyData(bins);
      const band = (a, b, k) => { let s = 0; for (let i = a; i < b; i++) s += bins[i]; return clamp(s / (b - a) / 255 * k, 0, 1); };
      return [band(0, 2, 1), band(2, 7, 1.1), band(7, 24, 1.4), band(24, 70, 2)];
    },
  };
}
