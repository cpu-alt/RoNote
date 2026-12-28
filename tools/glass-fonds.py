"""Les fonds du thème Liquid Glass (src/assets/glass/*.webp) : des plis de matière, éclairés sur leur crête.

    python tools/glass-fonds.py [dossier]

Peints ici, rien n'est repris d'Apple. Un pli = une courbe ; au-dessus on voit le pli de derrière, en dessous la couleur
part de la crête claire et s'enfonce dans l'ombre. Le verre a besoin de ces bords nets : un dégradé flou ne se déforme pas.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

W, H = 1920, 1200
FONDS = {   # fond du haut, puis (crête, creux) du pli le plus loin au plus proche
    "lac": ("#0a1b3d", [("#2f6fd6", "#12306f"), ("#58a8f0", "#1a4a9c"), ("#6cbfe6", "#1b58a4"), ("#4b86e8", "#122f78"), ("#2a58b8", "#0b1c4a")]),
    "aube": ("#2a1440", [("#8a3f86", "#43205f"), ("#e0688a", "#7a2f6c"), ("#dc8876", "#a04466"), ("#b9508c", "#4a1f5c"), ("#6a2f78", "#22103c")]),
    "sauge": ("#0c2526", [("#2c6e66", "#143c3c"), ("#6fb79a", "#256257"), ("#7fb08e", "#306f62"), ("#3f8a78", "#174a47"), ("#1f5a56", "#0a2426")]),
    "graphite": ("#15161a", [("#4a4d57", "#24262c"), ("#7b7f8b", "#34373f"), ("#a5a9b4", "#4a4d57"), ("#5b5f6a", "#26282e"), ("#3a3d45", "#141519")]),
}
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def peindre(haut, plis, graine):
    r = np.random.default_rng(graine)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    u, v = x / W, y / H
    img = np.broadcast_to(rgb(haut), (H, W, 3)) * (1.15 - .5 * v[..., None])
    for i, (crete, creux) in enumerate(plis):
        p = r.uniform(0, 6.28, 3)
        courbe = .10 + i * .185 + .17 * np.sin(u * 3.1 + p[0]) + .055 * np.sin(u * 6.3 + p[1]) + (.5 - u) * .22 * (-1) ** i
        pente = np.gradient(courbe, 1 / W, axis=1)
        d = (v - courbe) / np.sqrt(1 + (pente * H / W) ** 2)              # distance au bord, à l'aplomb de la courbe
        ombre = np.exp(-np.clip(-d, 0, None) / .05) * .42                 # le pli porte son ombre sur celui de derrière
        img = np.where((d < 0)[..., None], img * (1 - ombre[..., None]), img)
        t = 1 - np.exp(-np.clip(d, 0, None) / (.15 + .05 * np.sin(u * 4 + p[2])))
        c = rgb(crete) * (1 - t[..., None]) + rgb(creux) * t[..., None]
        c = c + (np.exp(-np.clip(d, 0, None) / .006) * .16)[..., None]    # filet de lumière sur l'arête
        m = np.clip(d * H / 1.6 + .5, 0, 1)[..., None]
        img = img * (1 - m) + c * m
    img = img + r.normal(0, .0035, (H, W, 1))                             # un grain invisible : pas de bandes dans les dégradés
    return Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))


if __name__ == "__main__":
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent.parent / "src/assets/glass"
    out.mkdir(parents=True, exist_ok=True)
    for i, (nom, (haut, plis)) in enumerate(FONDS.items()):
        peindre(haut, plis, 11 + i).save(out / f"{nom}.webp", quality=84, method=6)
        print(nom, (out / f"{nom}.webp").stat().st_size // 1024, "Ko")
