"""Les films des tuiles Liquid Glass, Neko et Roblox 2008 (src/assets/theme-*.webp) : 21 angles l'un sous l'autre, lus par options/scenes.css.
Et les pièces de Neko (src/assets/neko/) : trois oreilles à poil et cinq autocollants, avec leur ombre.
python tools/themes-3d/faire.py <dossier de travail>   (environ 3 min sur la carte graphique ; pip : mitsuba numpy shapely mapbox_earcut pillow)"""
import subprocess, sys
from pathlib import Path
from PIL import Image, ImageFilter
ici, tmp = Path(__file__).parent, Path(sys.argv[1]); tmp.mkdir(parents=True, exist_ok=True)
for nom, w, h, rayons in (('retro', 1100, 408, 192), ('neko', 1100, 408, 256), ('glass', 800, 442, 768)):
    subprocess.run([sys.executable, str(ici / f'{nom}.py'), str(tmp), str(w), str(h), str(rayons), '21', str(tmp / nom)], check=True)
    film = Image.new('RGB', (w, h * 21))
    for k in range(21): film.paste(Image.open(tmp / f'{nom}_{k:02d}.png').convert('RGB'), (0, k * h))
    film.save(ici.parents[1] / 'src' / 'assets' / f'theme-{nom}.webp', quality=80, method=6)
# Le chat détouré (écrans vides, bas des réglages).
subprocess.run([sys.executable, str(ici / 'neko.py'), str(tmp), '480', '400', '512', '1', str(tmp / 'chat')], check=True)
Image.open(tmp / 'chat.png').save(ici.parents[1] / 'src' / 'assets' / 'neko.webp', quality=86, method=6)
# Les oreilles des photos de profil et les autocollants : rendus, ombrés, rapetissés.
sortie = ici.parents[1] / 'src' / 'assets' / 'neko'; sortie.mkdir(exist_ok=True)
def ombre(o, dy, flou, force):
    d = Image.new('L', o.size); d.paste(o.getchannel('A'), (0, dy)); d = d.filter(ImageFilter.GaussianBlur(flou)).point(lambda v: int(v * force))
    n = Image.new('RGBA', o.size, (122, 24, 74, 0)); n.putalpha(d); return Image.alpha_composite(n, o)
def rendre(script, w, h, spp, nom):
    subprocess.run([sys.executable, str(ici / script), str(tmp), str(w), str(h), str(spp), '0', str(tmp / nom), nom], check=True); return Image.open(tmp / f'{nom}.png').convert('RGBA')
for nom in ('blanc', 'rose', 'noir'):
    ombre(rendre('oreille.py', 480, 500, 256, nom).crop((54, 52, 424, 472)), 9, 7, .34).resize((222, 252), Image.LANCZOS).save(sortie / f'oreille-{nom}.webp', quality=84, method=6)
for nom in ('noeud', 'coeur', 'fraise', 'cupcake', 'etoile'):
    o = rendre('stickers.py', 360, 360, 256, nom); a, b, c, d = o.getbbox(); o = ombre(o.crop((max(0, a - 8), max(0, b - 8), min(360, c + 8), min(360, d + 14))), 6, 5, .28); k = 180 / max(o.size)
    o.resize((round(o.width * k), round(o.height * k)), Image.LANCZOS).save(sortie / f'{nom}.webp', quality=84, method=6)
