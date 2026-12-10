"""
Les sons fournis du Studio Flex, composés ici de zéro (aucun échantillon, aucun morceau d'autrui) :
src/assets/flex/sounds/*.mp3. Le style suit les morceaux que MYd écoute (relevé le 10 déc. : tonalités
mineures, sub-bass 808 qui domine, trap et drill ralenties, une touche hyperpop), sans en reprendre une note.

    python tools/flex-sounds.py            # écrit les 4 MP3 (ffmpeg requis)
    python tools/flex-sounds.py --wav DIR  # garde aussi les WAV, pour les écouter ou les analyser

Tout est synthétisé avec numpy : 808 glissées, kick, clap, charleys en rafales, piano et cloches
additifs, cordes pincées (Karplus-Strong), nappes et supersaws, réverbération par convolution,
compression par sidechain, saturation douce. Un morceau = 24 à 30 s, assez pour la fenêtre de 20 s
de la timeline. Graines fixes : le même script redonne les mêmes fichiers.
"""
import subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "src" / "assets" / "flex" / "sounds"
rng = np.random.default_rng(23)

# ----------------------------------------------------------------- outils
def hz(midi): return 440.0 * 2 ** ((midi - 69) / 12)
def env_exp(n, tau): return np.exp(-np.arange(n) / (tau * SR))
def adsr(n, a=0.005, d=0.1, s=0.7, r=0.2):
    e = np.full(n, s, dtype=np.float64)
    na, nd, nr = int(a * SR), int(d * SR), int(r * SR)
    na = max(1, min(na, n)); e[:na] = np.linspace(0, 1, na)
    if nd and na + nd <= n: e[na:na + nd] = np.linspace(1, s, nd)
    if nr and nr < n: e[-nr:] *= np.linspace(1, 0, nr)
    return e
def filt(x, kind, f, order=2):
    sos = butter(order, f, btype=kind, fs=SR, output='sos')
    return sosfilt(sos, x, axis=0)
def place(buf, x, at):
    i = int(at * SR)
    if i >= len(buf): return
    n = min(len(x), len(buf) - i)
    buf[i:i + n] += x[:n]
def stereo(x, pan=0.0, width=0.0):
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    if x.ndim == 1: x = np.stack([x, x], 1)
    if width:                                   # un léger retard d'un côté : de la largeur sans phase bizarre
        d = int(width * SR); x = x.copy(); x[:, 1] = np.concatenate([np.zeros(d), x[:-d, 1]]) if d else x[:, 1]
    return x * np.array([l, r]) * np.sqrt(2)
def saw(ph): return 2 * (ph % 1) - 1
def sat(x, drive=1.0): return np.tanh(x * drive) / np.tanh(drive)

_irs = {}
def reverb(x, size=2.4, damp=5000, mix=0.3, seed=1):
    key = (size, damp, seed)
    if key not in _irs:
        r = np.random.default_rng(seed); n = int(size * SR)
        ir = r.standard_normal((n, 2)) * np.exp(-np.arange(n) / (size * SR / 6.9))[:, None]
        ir = filt(ir, 'low', damp); ir[: int(0.012 * SR)] = 0      # pré-délai
        _irs[key] = ir / np.sqrt((ir ** 2).sum(0))
    ir = _irs[key]
    if x.ndim == 1: x = np.stack([x, x], 1)
    wet = np.stack([fftconvolve(x[:, c], ir[:, c])[: len(x)] for c in range(2)], 1)
    return x * (1 - mix) + wet * mix * 1.6

def duck(times, n, depth=0.7, rel=0.18):
    """Le sidechain : chaque kick creuse la nappe, qui remonte en `rel` s."""
    g = np.ones(n)
    k = np.arange(int(rel * SR)); curve = 1 - depth * (1 - k / len(k)) ** 2
    for t in times:
        i = int(t * SR); m = min(len(curve), n - i)
        if m > 0: g[i:i + m] = np.minimum(g[i:i + m], curve[:m])
    return g[:, None]

# ----------------------------------------------------------------- instruments
def i808(notes, length, dur_total, drive=2.2, glide=0.06):
    """Une ligne de 808 : [(temps, midi, durée)] ; une note qui en suit une autre glisse depuis la précédente."""
    out = np.zeros(int(dur_total * SR))
    prev = None
    for t, m, d in notes:
        n = int(d * SR); k = np.arange(n) / SR
        f = np.full(n, hz(m))
        if prev is not None and t - prev[0] - prev[1] < 0.02:        # glissé (« slide ») depuis la note d'avant
            g = min(n, int(glide * SR)); f[:g] = hz(prev[2]) * (hz(m) / hz(prev[2])) ** (np.arange(g) / g)
        f *= 1 + 1.2 * np.exp(-k / 0.012)                           # l'attaque : un coup de hauteur, le « punch »
        ph = np.cumsum(f) / SR
        x = np.sin(2 * np.pi * ph) * adsr(n, 0.002, 0.25, 0.75, min(0.08, d / 3)) * env_exp(n, length)
        x = sat(x * 1.4, drive) + 0.08 * np.sin(4 * np.pi * ph) * np.exp(-k / 0.2)
        place(out, x, t); prev = (t, d, m)
    return out

def kick(tone=48, punch=1.0):
    n = int(0.45 * SR); k = np.arange(n) / SR
    f = hz(tone) * (1 + 4 * np.exp(-k / 0.03))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-k / 0.16)
    click = filt(rng.standard_normal(n), 'high', 2500) * np.exp(-k / 0.004) * 0.4 * punch
    return sat(x + click, 1.8)

def clap(bright=1800, tail=0.16):
    n = int(0.4 * SR); k = np.arange(n) / SR
    noise = filt(rng.standard_normal(n), 'band', [bright * 0.55, bright * 3.2])
    e = np.zeros(n)
    for o in (0, 0.011, 0.022):                                   # trois mains qui ne tombent pas pile ensemble
        i = int(o * SR); e[i:] += np.exp(-(k[: n - i]) / 0.007)
    e += 0.6 * np.exp(-k / tail)
    body = np.sin(2 * np.pi * 190 * k) * np.exp(-k / 0.05) * 0.4
    return (noise * e + body) * 0.7

def snare(tone=200):
    n = int(0.35 * SR); k = np.arange(n) / SR
    noise = filt(rng.standard_normal(n), 'band', [1500, 9000]) * np.exp(-k / 0.11)
    body = np.sin(2 * np.pi * tone * (1 + 0.5 * np.exp(-k / 0.01)) * k) * np.exp(-k / 0.07)
    return sat(noise * 0.8 + body * 0.7, 1.3)

def hat(open_=False, amp=1.0):
    n = int((0.38 if open_ else 0.06) * SR); k = np.arange(n) / SR
    x = filt(rng.standard_normal(n), 'high', 7000) * np.exp(-k / (0.12 if open_ else 0.014))
    return x * 0.35 * amp

def piano(m, d, vel=1.0, bright=1.0):
    n = int((d + 1.2) * SR); k = np.arange(n) / SR
    f0 = hz(m); x = np.zeros(n)
    for p in range(1, 9):                                         # partiels un peu inharmoniques, les aigus meurent vite
        fp = f0 * p * np.sqrt(1 + 0.0004 * p * p)
        if fp > 16000: break
        x += np.sin(2 * np.pi * fp * k + p) * (0.6 ** (p - 1)) * bright ** (p - 1) * np.exp(-k * (0.6 + 0.9 * p))
    x *= np.minimum(1, k / 0.003)
    rel = np.ones(n); i = int(d * SR); rel[i:] = np.exp(-(k[i:] - d) / 0.25)
    return x * rel * 0.32 * vel

def bell(m, d, vel=1.0):
    n = int((d + 2.5) * SR); k = np.arange(n) / SR
    f = hz(m); mod = np.sin(2 * np.pi * f * 3.5 * k) * 2.4 * np.exp(-k / 0.6)
    return np.sin(2 * np.pi * f * k + mod) * np.exp(-k / 1.4) * np.minimum(1, k / 0.002) * 0.25 * vel

def pluck(m, d, vel=1.0, bright=0.5):
    """Corde pincée, Karplus-Strong : une guitare sèche, nylon."""
    n = int((d + 1.5) * SR); p = int(SR / hz(m))
    buf = filt(rng.standard_normal(p), 'low', 3000 + 5000 * bright)
    out = np.zeros(n); b = buf.copy(); decay = 0.996
    for i in range(0, n, p):
        m_ = min(p, n - i); out[i:i + m_] = b[:m_]
        b = decay * 0.5 * (b + np.roll(b, 1))
    return filt(out, 'high', 90) * 0.5 * vel

def pad(chord, d, cutoff=1800, detune=0.12, vel=1.0):
    n = int(d * SR); k = np.arange(n) / SR; x = np.zeros(n)
    for m in chord:
        for dt in (-detune, 0, detune):
            x += saw(hz(m + dt) * k + rng.random())
    x = filt(x, 'low', cutoff) / (3 * len(chord))
    return x * adsr(n, 0.35, 0.3, 0.85, 0.6) * vel

def supersaw(chord, d, cutoff=5000, vel=1.0):
    n = int(d * SR); k = np.arange(n) / SR; l = np.zeros(n); r = np.zeros(n)
    for m in chord:
        for j, dt in enumerate(np.linspace(-0.22, 0.22, 7)):
            s = saw(hz(m + dt) * k + rng.random())
            (l if j % 2 else r)[:] += s; (r if j % 2 else l)[:] += s * 0.4
    x = filt(np.stack([l, r], 1), 'low', cutoff) / (5 * len(chord))
    return x * adsr(n, 0.01, 0.2, 0.8, 0.12)[:, None] * vel

def master(x, lufs=-14.0, ceiling=0.93):
    x = filt(x, 'high', 28)
    x = sat(x / (np.abs(x).max() + 1e-9) * 1.6, 1.5)              # colle le mix, arrondit les crêtes
    rms = np.sqrt((x ** 2).mean())
    x *= 10 ** ((lufs + 3) / 20) / (rms + 1e-9)                    # shortcut: RMS + 3 dB ≈ LUFS sur ce genre de mix, pas un vrai K-weighting
    peak = np.abs(x).max()
    if peak > ceiling: x = sat(x / peak * 1.05, 1.0) * ceiling
    fade = int(0.03 * SR); x[:fade] *= np.linspace(0, 1, fade)[:, None]; x[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return x

def mix(*layers):
    n = max(len(l) for l in layers)
    out = np.zeros((n, 2))
    for l in layers: out[: len(l)] += l if l.ndim == 2 else stereo(l)
    return out

# ----------------------------------------------------------------- les morceaux
def track_slowed():
    """« Slowed » : ré mineur, cloches et piano noyés de réverb, 808 longue, joué à 104 puis ralenti à 88 BPM."""
    bpm = 104; beat = 60 / bpm; bars = 12; dur = bars * 4 * beat + 2
    prog = [(50, [62, 65, 69]), (46, [62, 65, 70]), (43, [58, 62, 67]), (45, [61, 64, 69])]   # Dm Bb Gm A
    bass, keys, bells, drums, hats = [np.zeros(int(dur * SR)) for _ in range(5)]
    melody = [74, 72, 69, 72, 74, 77, 76, 72, 70, 69, 67, 69, 72, 69, 65, 64]
    kicks = []
    for bar in range(bars):
        root, ch = prog[bar % 4]; t0 = bar * 4 * beat
        intro = bar < 2
        for m in ch: place(keys, piano(m, 4 * beat * 0.95, 0.55, 0.7), t0)
        for i in range(4): place(bells, bell(melody[(bar % 4) * 4 + i] + 12, beat * 0.9, 0.5), t0 + i * beat + (beat / 2 if i == 3 else 0))
        if intro: continue
        notes = [(t0, root - 12, 2.6 * beat), (t0 + 2.75 * beat, root - 12 + (3 if bar % 2 else 0), 1.2 * beat)]
        place(bass, i808(notes, 1.6, dur), 0)
        for kt in (0, 2.75): place(drums, kick(36, 0.8) * 0.9, t0 + kt * beat); kicks.append(t0 + kt * beat)
        place(drums, clap(1600) * 0.9, t0 + 2 * beat)
        for s in range(16):
            amp = 0.9 if s % 2 == 0 else 0.55
            if bar % 4 == 3 and s >= 12:                          # rafale en triolets à la fin du cycle
                for r in range(3): place(hats, hat(amp=0.7), t0 + (s + r / 3) * beat / 4)
            else: place(hats, hat(amp=amp), t0 + s * beat / 4)
    keys = reverb(filt(keys, 'low', 2600), 3.2, 3500, 0.45, 2)
    bells = reverb(filt(bells, 'low', 5000), 3.8, 4500, 0.55, 3)
    g = duck(kicks, int(dur * SR), 0.45)
    x = mix(bass * 0.75, stereo(drums * 0.8), stereo(hats * 0.55, 0.15, 0.004), keys * 1.7 * g, bells * 1.3 * g)
    x = resample_poly(x, 104, 88, axis=0)                          # le « slowed » : tempo et hauteur descendent ensemble
    return reverb(filt(x, 'low', 9000), 1.8, 6000, 0.12, 4)

def track_drill():
    """« Drill » : sol mineur, 142 BPM en demi-temps, 808 qui glissent, chœur sombre et piano en secondes mineures."""
    bpm = 142; beat = 60 / bpm; bars = 14; dur = bars * 4 * beat + 2
    bass, drums, hats, keys, choir = [np.zeros(int(dur * SR)) for _ in range(5)]
    prog = [[55, 58, 62], [51, 55, 58], [53, 56, 60], [50, 54, 57]]   # Gm Eb Fm D
    kicks = []
    lines = [[(0, 31), (1.5, 31), (2.5, 34), (3.25, 33)], [(0, 27), (0.75, 27), (2.5, 29), (3.5, 26)]]
    for bar in range(bars):
        t0 = bar * 4 * beat; ch = prog[(bar // 2) % 4]
        place(choir, pad([m - 12 for m in ch] + [ch[0]], 8 * beat if bar % 2 == 0 else 0.001, 1400, 0.18, 0.9), t0) if bar % 2 == 0 else None
        for i, m in enumerate([ch[0] + 12, ch[0] + 13, ch[1] + 12, ch[0] + 12]):     # la seconde mineure qui grince
            place(keys, piano(m, beat * 0.45, 0.5, 0.9), t0 + i * beat * 1.0 + (0.5 * beat if i % 2 else 0))
        if bar < 2: continue
        line = lines[(bar // 2) % 2]
        notes = [(t0 + b * beat, m, (line[j + 1][0] - b) * beat if j + 1 < len(line) else (4 - b) * beat) for j, (b, m) in enumerate(line)]
        place(bass, i808(notes, 0.9, dur, 2.6, 0.08), 0)
        for kt in (0, 2.5): place(drums, kick(40, 1.2) * 0.8, t0 + kt * beat); kicks.append(t0 + kt * beat)
        place(drums, snare(210) * 0.9, t0 + 1 * beat)          # la caisse de la drill : sur le 2 et en retard sur le 4
        place(drums, snare(210) * 0.9, t0 + 3.5 * beat)
        if bar % 2: place(drums, snare(230) * 0.35, t0 + 2.75 * beat)
        steps = [0, 0.5, 1, 1.5, 2, 2.333, 2.667, 3, 3.5] if bar % 2 else [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.25, 3.5, 3.75]
        for s in steps: place(hats, hat(amp=0.9 if s == int(s) else 0.6), t0 + s * beat)
        if bar % 4 == 3: place(hats, hat(True, 0.6), t0 + 3.5 * beat)
    choir = reverb(filt(choir, 'low', 2200), 3.5, 3000, 0.5, 5)
    keys = reverb(keys, 2.2, 5000, 0.35, 6)
    g = duck(kicks, int(dur * SR), 0.35)
    return mix(bass * 0.85, stereo(drums * 0.85), stereo(hats * 0.6, -0.1, 0.003), choir * 1.4 * g, keys * 1.5)

def track_love():
    """« Love » : la mineur, guitare nylon en arpèges (cadence andalouse), 808 et charleys trap, 76 BPM."""
    bpm = 76; beat = 60 / bpm; bars = 9; dur = bars * 4 * beat + 2
    prog = [(45, [57, 60, 64, 69]), (43, [55, 59, 62, 67]), (41, [53, 57, 60, 65]), (40, [52, 56, 59, 64])]   # Am G F E
    gtr, bass, drums, hats, padl = [np.zeros(int(dur * SR)) for _ in range(5)]
    kicks = []
    arp = [0, 2, 1, 3, 2, 1, 3, 2]
    for bar in range(bars):
        root, ch = prog[bar % 4]; t0 = bar * 4 * beat
        for i, a in enumerate(arp):
            place(gtr, pluck(ch[a] + (12 if i == 7 and bar % 2 else 0), beat * 0.5, 0.8 if i % 2 == 0 else 0.6, 0.45), t0 + i * beat / 2)
        place(padl, pad([m - 12 for m in ch[:3]], 4 * beat, 1200, 0.1, 0.6), t0)
        if bar < 1: continue
        notes = [(t0, root - 12, 1.6 * beat), (t0 + 1.75 * beat, root - 12, 0.6 * beat), (t0 + 2.5 * beat, root - 12 + 7, 1.4 * beat)]
        place(bass, i808(notes, 1.2, dur, 2.0), 0)
        for kt in (0, 1.75, 2.5): place(drums, kick(42, 0.9) * 0.75, t0 + kt * beat); kicks.append(t0 + kt * beat)
        place(drums, clap(2000, 0.2) * 0.85, t0 + 2 * beat)     # demi-temps : une claque par mesure
        for s in range(16):
            roll = bar % 2 and s in (6, 7, 14, 15)
            if roll:
                for r in range(4): place(hats, hat(amp=0.55), t0 + (s + r / 4) * beat / 4)
            else: place(hats, hat(amp=0.85 if s % 2 == 0 else 0.5), t0 + s * beat / 4)
    gtr = reverb(stereo(gtr, 0.1, 0.006), 2.0, 6000, 0.3, 7)
    padl = reverb(padl, 3.0, 2500, 0.5, 8)
    g = duck(kicks, int(dur * SR), 0.4)
    return mix(bass * 0.75, stereo(drums * 0.8), stereo(hats * 0.5, 0.2, 0.004), gtr * 2.2 * g, padl * 0.9 * g)

def track_hyper():
    """« Hyper » : la mineur, 140 BPM, supersaws qui pompent, arpège brillant, sub et kick secs : hyperpop mélodique."""
    bpm = 140; beat = 60 / bpm; bars = 16; dur = bars * 4 * beat + 2
    prog = [[57, 60, 64, 69], [53, 57, 60, 65], [48, 52, 55, 60], [55, 59, 62, 67]]   # Am F C G
    saws, lead, bass, drums, hats = np.zeros((int(dur * SR), 2)), *[np.zeros(int(dur * SR)) for _ in range(4)]
    kicks = []
    arp = [0, 1, 2, 3, 2, 1, 3, 2]
    for bar in range(bars):
        ch = prog[bar % 4]; t0 = bar * 4 * beat
        drop = bar >= 4
        place(saws, supersaw(ch, 4 * beat, 3500 if not drop else 7000, 0.7 if drop else 0.4), t0)
        for i in range(16):
            m = ch[arp[i % 8]] + 24
            place(lead, bell(m, beat / 4 * 0.8, 0.55 if i % 4 == 0 else 0.35), t0 + i * beat / 4)
        if not drop: continue
        place(bass, i808([(t0, ch[0] - 24, 2 * beat), (t0 + 2 * beat, ch[0] - 24 + (7 if bar % 2 else 0), 2 * beat)], 0.6, dur, 1.6), 0)
        for b in range(4): place(drums, kick(45, 1.4) * 0.85, t0 + b * beat); kicks.append(t0 + b * beat)
        for b in (1, 3): place(drums, clap(2600, 0.12) * 0.8, t0 + b * beat)
        for s in range(8): place(hats, hat(s % 2 == 1, 0.5 if s % 2 else 0.8), t0 + s * beat / 2)
    g = duck(kicks, int(dur * SR), 0.75, 0.22)
    saws = reverb(saws, 2.0, 7000, 0.25, 9)
    lead = reverb(stereo(lead, -0.15, 0.008), 2.4, 8000, 0.4, 10)
    return mix(bass * 0.75, stereo(drums * 0.8), stereo(hats * 0.45, 0.2, 0.002), saws * 1.4 * g, lead * 1.1 * g)

TRACKS = {'slowed': track_slowed, 'drill': track_drill, 'love': track_love, 'hyper': track_hyper}

def main():
    keep = Path(sys.argv[sys.argv.index('--wav') + 1]) if '--wav' in sys.argv else None
    OUT.mkdir(parents=True, exist_ok=True)
    for name, make in TRACKS.items():
        x = master(make())
        pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
        with tempfile.TemporaryDirectory() as tmp:
            wav = (keep or Path(tmp)) / f"{name}.wav"
            wav.parent.mkdir(parents=True, exist_ok=True)
            wavfile.write(wav, SR, pcm)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-c:a', 'libmp3lame', '-b:a', '128k',
                            '-map_metadata', '-1', str(OUT / f"{name}.mp3")], check=True)
        print(f"{name}.mp3 : {len(x) / SR:.1f} s")

if __name__ == '__main__':
    main()
