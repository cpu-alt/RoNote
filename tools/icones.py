#!/usr/bin/env python3
"""
L'icône de RoNote, une par thème : src/icons/<thème>.svg (pages) et <thème>-16/32.png (barre du navigateur).

    python tools/icones.py              refait les icônes avec la forme FORME
    python tools/icones.py planche      refait archive/logo-idees/themes.html : les trois formes, dans les sept thèmes

L'icône du store et de la page des extensions (icon16 à icon128.png) est à part : elle ne peut pas changer toute seule.
"""
import base64
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
FORME = 'r'


def fleche(x0, x1, y, w, h, tete, c):
    d = 1 if x1 > x0 else -1
    b = x1 - d * tete
    return f'<path d="M{x0} {y-w/2}H{b}V{y-h/2}L{x1} {y}L{b} {y+h/2}V{y+w/2}H{x0}Z" fill="{c}" stroke="{c}" stroke-width="5" stroke-linejoin="round"/>'


# Trois formes, chacune en deux teintes : `a` (ce qui part), `b` (ce qui revient).
FORMES = {
    'fleches': ('133', 'Les flèches', lambda a, b: fleche(23, 105, 43, 15, 43, 25, a) + fleche(105, 23, 85, 15, 43, 25, b)),
    'ruban': ('134', 'Le ruban', lambda a, b: f'<path d="M108 40 83 16V29.500H43C28 29.500 19 40 19 52V63L42 50.500H83V64Z" fill="{a}"/><path d="M20 88 45 112V98.500H85C100 98.500 109 88 109 76V65L86 77.500H45V64Z" fill="{b}"/>'),
    'r': ('135', 'Le R', lambda a, b: f'<path d="M23 23H43V105H23ZM71 85H91L108 105H86Z" fill="{a}"/><path d="M43 23H73C92 23 105 34.500 105 50S92 77 73 77H67V92L42 67 67 42V57H73C79 57 83 54.500 83 50S79 43 73 43H43Z" fill="{b}"/>'),
}
OREILLE = 'M14 60C10 38 11 18 19 8 23 3 29 4 34 8 45 16 55 25 62 34Z'
# Chaque thème : ce qu'il y a derrière, les deux teintes, et où poser la forme (dx, dy, taille).
THEMES = {
    'neuronal': ('Neuronal', '<rect x="1.500" y="1.500" width="125" height="125" rx="27" fill="#0c1018" stroke="#2b3650" stroke-width="3"/>', '#fff', '#4d9fff', (0, 0, 1)),
    'glass': ('Liquid Glass', '<defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#bfcadb"/></linearGradient><linearGradient id="e" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><rect x="1" y="1" width="126" height="126" rx="36" fill="url(#g)" stroke="#8d9ab0" stroke-width="2"/><rect x="5" y="5" width="118" height="118" rx="32" fill="none" stroke="url(#e)" stroke-width="5"/>', '#1a2230', '#2478f5', (0, 0, .94)),
    'void': ('Void', '<defs><radialGradient id="h" cx=".5" cy="1.620" r=".88"><stop offset=".86" stop-color="#000"/><stop offset=".885" stop-color="#efecff"/><stop offset=".91" stop-color="#7f70e0" stop-opacity=".75"/><stop offset="1" stop-color="#7f70e0" stop-opacity="0"/></radialGradient></defs><rect x="1.500" y="1.500" width="125" height="125" rx="27" fill="#000" stroke="#5b5388" stroke-width="3"/><rect x="3" y="3" width="122" height="122" rx="25" fill="url(#h)"/>', '#fff', '#b3a8ff', (0, -9, .8)),
    'neko': ('Neko', f'<g fill="#ea4a90" stroke="#a81f5f" stroke-width="4" stroke-linejoin="round"><path d="{OREILLE}"/><path d="{OREILLE}" transform="matrix(-1 0 0 1 128 0)"/></g><g fill="#ffc4da"><path d="M22 42C20 29 21 20 25 16 33 20 42 27 48 34Z"/><path d="M106 42C108 29 107 20 103 16 95 20 86 27 80 34Z"/></g><rect x="4" y="27" width="120" height="98" rx="32" fill="#ea4a90" stroke="#a81f5f" stroke-width="4"/><path d="M12 46H116V60H12Z" fill="#ea4a90"/>', '#fff', '#ffe0ec', (0, 12, .82)),
    'retro': ('Roblox 2008', '<g fill="#e0281c" stroke="#1c1c1c" stroke-width="5"><rect x="16" y="4" width="26" height="20" rx="3"/><rect x="51" y="4" width="26" height="20" rx="3"/><rect x="86" y="4" width="26" height="20" rx="3"/><rect x="3" y="18" width="122" height="107" rx="4"/></g><path d="M8 25.500H120" stroke="#ff7a66" stroke-width="5"/><path d="M8 119.500H120" stroke="#9c1810" stroke-width="6"/>', '#fff', '#ffd83a', (0, 8, .86)),
    'y2017': ('Roblox 2017', '<rect width="128" height="128" rx="9" fill="#0074bd"/>', '#fff', '#fff', (0, 0, 1)),
    'classic': ('Classique', '<rect x="1.500" y="1.500" width="125" height="125" rx="27" fill="#18233f" stroke="#33456f" stroke-width="3"/>', '#57b4ff', '#4be08d', (0, 0, 1)),
}


def dessin(forme, theme, gros=1.0):
    _, fond, a, b, (dx, dy, k) = THEMES[theme]
    k *= gros
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">{fond}'
            f'<g transform="translate({64+dx-64*k:.2f} {64+dy-64*k:.2f}) scale({k:.3f})">{FORMES[forme][2](a, b)}</g></svg>')


def uri(svg):
    return 'data:image/svg+xml;base64,' + base64.b64encode(svg.encode()).decode()


def planche():
    tete = '<tr><th></th>' + ''.join(f'<th>{t[0]}</th>' for t in THEMES.values()) + '</tr>'
    corps = ''
    for f, (n, nom, _) in FORMES.items():
        corps += f'<tr><th><b>{n}</b>{nom}</th>'
        for t in THEMES:
            u, p = uri(dessin(f, t)), uri(dessin(f, t, 1.08))
            petit = f'<img src="{p}" width="16"><img src="{p}" width="24">'
            corps += f'<td><img src="{u}" width="104"><div><span>{petit}</span><span class="d">{petit}</span></div></td>'
        corps += '</tr>'
    return ('<!doctype html><html lang="fr"><meta charset="utf-8"><title>RoNote : une icône par thème</title><style>body{margin:0;padding:32px;background:#f4f5f7;color:#16181d;font:15px/1.4 "Segoe UI",system-ui,sans-serif}'
            'table{border-spacing:10px;margin:auto}th{font-weight:500;padding:4px}th b{display:block;font-size:24px}td{background:#fff;border-radius:14px;padding:18px 14px 12px;text-align:center}td div{display:flex;gap:6px;margin-top:14px}'
            'span{flex:1;display:flex;gap:6px;align-items:center;justify-content:center;height:36px;padding:0 4px;border-radius:7px;background:#e9ebef}.d{background:#202227}</style><table>' + tete + corps + '</table></html>')


with sync_playwright() as p:
    nav = p.chromium.launch(channel='chrome')
    if sys.argv[1:2] == ['planche']:
        page = nav.new_page(viewport={'width': 1360, 'height': 760})
        html = planche()
        (ROOT / 'archive/logo-idees/themes.html').write_text(html, encoding='utf-8')
        page.set_content(html)
        page.screenshot(path=str(ROOT / 'archive/logo-idees/themes.png'), full_page=True)
    else:
        for t in THEMES:
            (ROOT / f'src/icons/{t}.svg').write_text(dessin(FORME, t) + '\n', encoding='utf-8', newline='')
            for n in (16, 32):
                page = nav.new_page(viewport={'width': n, 'height': n})
                page.set_content(f'<body style="margin:0"><img style="display:block" src="{uri(dessin(FORME, t, 1.08 if n == 16 else 1))}" width="{n}" height="{n}">')
                page.screenshot(path=str(ROOT / f'src/icons/{t}-{n}.png'), omit_background=True)
                page.close()
    nav.close()
