"""Les films des tuiles Liquid Glass, Neko et Roblox 2008 (src/assets/theme-*.webp) : 21 angles l'un sous l'autre, lus par options/scenes.css.
python tools/themes-3d/faire.py <dossier de travail>   (environ 3 min sur la carte graphique ; pip : mitsuba numpy shapely mapbox_earcut pillow)"""
import subprocess, sys
from pathlib import Path
from PIL import Image
ici, tmp = Path(__file__).parent, Path(sys.argv[1]); tmp.mkdir(parents=True, exist_ok=True)
for nom, w, h, rayons in (('retro', 1100, 408, 192), ('neko', 1100, 408, 256), ('glass', 800, 442, 768)):
    subprocess.run([sys.executable, str(ici / f'{nom}.py'), str(tmp), str(w), str(h), str(rayons), '21', str(tmp / nom)], check=True)
    film = Image.new('RGB', (w, h * 21))
    for k in range(21): film.paste(Image.open(tmp / f'{nom}_{k:02d}.png').convert('RGB'), (0, k * h))
    film.save(ici.parents[1] / 'src' / 'assets' / f'theme-{nom}.webp', quality=80, method=6)
# Le chat détouré (écrans vides, bas des réglages).
subprocess.run([sys.executable, str(ici / 'neko.py'), str(tmp), '480', '400', '512', '1', str(tmp / 'chat')], check=True)
Image.open(tmp / 'chat.png').save(ici.parents[1] / 'src' / 'assets' / 'neko.webp', quality=86, method=6)
