#!/usr/bin/env python3
"""
Le logo de RoNote, deux flèches (ce qui part, ce qui revient), dans les couleurs de chaque thème.

    python tools/icones.py

  src/icons/<thème>.svg            popup, réglages, Mass send
  src/icons/<thème>-16/32.png      barre du navigateur (wearIcon, background/service-worker.js)
  src/icons/icon16 à icon128.png   là où il est fixe : page des extensions, store, notifications, cartes Flex (couleurs de Neuronal)
  store-assets/                    l'icône du store (marge demandée par Chrome) et le logo en 1024
"""
import base64
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


def fleche(x0, x1, y, w, c):
    d = 1 if x1 > x0 else -1
    b = x1 - d * 25
    return f'<path d="M{x0} {y-w/2:g}H{b}V{y-21.5:g}L{x1} {y}L{b} {y+21.5:g}V{y+w/2:g}H{x0}Z" fill="{c}" stroke="{c}" stroke-width="5" stroke-linejoin="round"/>'


def fleches(a, b, petit):
    # En 16 px, les barres tombent sur des pixels entiers : deux de haut, bien écartées.
    y, w = (40, 11) if petit else (42, 15)
    return fleche(23, 105, y, w, a) + fleche(105, 23, 128 - y, w, b)


OREILLE = 'M14 60C10 38 11 18 19 8 23 3 29 4 34 8 45 16 55 25 62 34Z'
# Chaque thème : ce qu'il y a derrière, les deux teintes, et où poser les flèches (dx, dy, taille).
THEMES = {
    'neuronal': ('<rect x="1.500" y="1.500" width="125" height="125" rx="27" fill="#0c1018" stroke="#2b3650" stroke-width="3"/>', '#fff', '#4d9fff', (0, 0, 1)),
    'glass': ('<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#bfcadb"/></linearGradient><linearGradient id="e" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><rect x="1" y="1" width="126" height="126" rx="36" fill="url(#g)" stroke="#8d9ab0" stroke-width="2"/><rect x="5" y="5" width="118" height="118" rx="32" fill="none" stroke="url(#e)" stroke-width="5"/>', '#1a2230', '#2478f5', (0, 0, .94)),
    'void': ('<defs><radialGradient id="h" cx=".5" cy="1.620" r=".88"><stop offset=".86" stop-color="#000"/><stop offset=".885" stop-color="#efecff"/><stop offset=".91" stop-color="#7f70e0" stop-opacity=".75"/><stop offset="1" stop-color="#7f70e0" stop-opacity="0"/></radialGradient></defs><rect x="1.500" y="1.500" width="125" height="125" rx="27" fill="#000" stroke="#5b5388" stroke-width="3"/><rect x="3" y="3" width="122" height="122" rx="25" fill="url(#h)"/>', '#fff', '#b3a8ff', (0, -9, .8)),
    'neko': (f'<g fill="#ea4a90" stroke="#a81f5f" stroke-width="4" stroke-linejoin="round"><path d="{OREILLE}"/><path d="{OREILLE}" transform="matrix(-1 0 0 1 128 0)"/></g><g fill="#ffc4da"><path d="M22 42C20 29 21 20 25 16 33 20 42 27 48 34Z"/><path d="M106 42C108 29 107 20 103 16 95 20 86 27 80 34Z"/></g><rect x="4" y="27" width="120" height="98" rx="32" fill="#ea4a90" stroke="#a81f5f" stroke-width="4"/><path d="M12 46H116V60H12Z" fill="#ea4a90"/>', '#fff', '#ffe0ec', (0, 12, .82)),
    'retro': ('<g fill="#e0281c" stroke="#1c1c1c" stroke-width="5"><rect x="16" y="4" width="26" height="20" rx="3"/><rect x="51" y="4" width="26" height="20" rx="3"/><rect x="86" y="4" width="26" height="20" rx="3"/><rect x="3" y="18" width="122" height="107" rx="4"/></g><path d="M8 25.500H120" stroke="#ff7a66" stroke-width="5"/><path d="M8 119.500H120" stroke="#9c1810" stroke-width="6"/>', '#fff', '#ffd83a', (0, 8, .86)),
    'y2017': ('<rect width="128" height="128" rx="9" fill="#0074bd"/>', '#fff', '#fff', (0, 0, 1)),
    'classic': ('<rect x="1.500" y="1.500" width="125" height="125" rx="27" fill="#18233f" stroke="#33456f" stroke-width="3"/>', '#57b4ff', '#4be08d', (0, 0, 1)),
}


def dessin(theme, petit=False):
    fond, a, b, (dx, dy, k) = THEMES[theme]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">{fond}'
            f'<g transform="translate({64+dx-64*k:.2f} {64+dy-64*k:.2f}) scale({k:.3f})">{fleches(a, b, petit)}</g></svg>')


with sync_playwright() as p:
    nav = p.chromium.launch(channel='chrome')

    def png(fichier, theme, n, marge=0):
        page = nav.new_page(viewport={'width': n, 'height': n})
        src = base64.b64encode(dessin(theme, n == 16).encode()).decode()
        page.set_content(f'<body style="margin:{marge}px"><img style="display:block" src="data:image/svg+xml;base64,{src}" width="{n - 2 * marge}">')
        page.screenshot(path=str(ROOT / fichier), omit_background=True)
        page.close()

    for t in THEMES:
        (ROOT / f'src/icons/{t}.svg').write_text(dessin(t) + '\n', encoding='utf-8', newline='')
        for n in (16, 32):
            png(f'src/icons/{t}-{n}.png', t, n)
    for n in (16, 32, 48, 128):
        png(f'src/icons/icon{n}.png', 'neuronal', n)
    png('store-assets/icone-store-128x128.png', 'neuronal', 128, 16)
    png('store-assets/logo-1024.png', 'neuronal', 1024)
    nav.close()
