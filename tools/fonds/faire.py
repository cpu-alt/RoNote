# Les fonds d'écran livrés avec RoNote (src/assets/fonds/*.webp), dessinés ici de zéro : des rubans de lumière pliés, un bord net,
# l'autre qui s'éteint. Le verre a besoin de bords nets à dévier : sur un fond uni il ne se voit pas.
#   python tools/fonds/faire.py [nom…] [--vers dossier]
import sys
from pathlib import Path
import numpy as np
from PIL import Image

W, H, SS = 1920, 1200, 2
# nom : (fond, couleurs des rubans, graine, rubans, pente, éclat)
FONDS = {
    'neon':   ('#07080d', ['#2f6bff', '#8a3dff', '#ff3d7f', '#ff9a3d', '#19c3ff'], 1.7, 3.1, .55, 1.0),
    'nuit':   ('#060a16', ['#1b4dff', '#0fa3d6', '#5b5bff', '#123a9c'], 4.4, 2.6, .35, .9),
    'aurore': ('#050d10', ['#12d6a0', '#1c8bff', '#7a5cff', '#0fbfa8'], 7.9, 2.8, -.45, .9),
    'braise': ('#0f0708', ['#ff5a2b', '#ff2d5b', '#ffb03a', '#a81f5c'], 2.9, 2.7, .7, .95),
    'prune':  ('#0c0714', ['#b04cff', '#ff5cb8', '#5f4bff', '#e07cff'], 9.6, 2.9, -.6, .9),
    'graphite': ('#08090b', ['#8b93a3', '#565d6b', '#c3cad8', '#3d434f'], 5.5, 2.8, .5, .62),
    'bonbon': ('#ffe3ee', ['#ff8fbd', '#ffffff', '#ffb9d6', '#ffd9e8', '#f7a1ff'], 3.3, 2.7, .5, 1.0),
    'ciel':   ('#dbeaff', ['#7fb4ff', '#ffffff', '#a9c8ff', '#bfe6ff', '#c3b8ff'], 6.7, 2.7, -.5, 1.0),
}
rgb = lambda h: (np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255) ** 2.2

def draw(back, tones, seed, count, slope, power):
    w, h = W * SS // 2, H * SS // 2
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = x / h, y / h
    u, v = x + slope * y, y - slope * x * .35
    for i in range(1, 5):                                   # le pli : chaque passage tord le précédent
        u, v = u + .42 / i * np.cos(i * 1.7 * v + seed * i), v + .36 / i * np.cos(i * 1.35 * u + seed * 1.7 * i)
    f = (u * .8 + v * .45) * count / 1.6
    n, r = np.floor(f), f - np.floor(f)
    cols, base = np.array([rgb(t) for t in tones]), rgb(back)
    k = n.astype(int) % len(cols)
    a, b = cols[k], cols[(k + 1) % len(cols)]
    along = (.5 + .5 * np.sin(v * 2.3 + n * 1.9 + seed))[..., None]
    fade = ((1 - r) ** 1.9)[..., None]                      # net d'un côté, éteint de l'autre
    line = np.exp(-(r / .018) ** 2)[..., None] * (.35 + .65 * along)
    hue = a * along + b * (1 - along)
    light = base.sum() > 1.2
    out = base * (1 - fade * power) + hue * fade * power if light else base + hue * fade * power * (.25 + .75 * along)
    out = out + (1 - out).clip(0) * line * (.7 if light else .3) * power
    out = np.clip(out, 0, 1) ** (1 / 2.2)
    out += (np.random.default_rng(1).random(out.shape[:2])[..., None] - .5) / 160   # un grain invisible : sans lui, des marches dans les dégradés
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)

args = sys.argv[1:]
to = Path(args.pop(args.index('--vers') + 1)) if '--vers' in args else Path(__file__).parents[2] / 'src/assets/fonds'
to.mkdir(parents=True, exist_ok=True)
for name in [a for a in args if a in FONDS] or FONDS:
    draw(*FONDS[name]).save(to / f'{name}.webp', quality=80, method=6)
    print(name, (to / f'{name}.webp').stat().st_size // 1024, 'Ko')
