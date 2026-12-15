/*
 * La carte d'un trade simulé (mode test du Mass send), dessinée en PNG pour le webhook Discord : le joueur, les
 * items des deux côtés avec leur vignette, leur value et leur RAP, et deux barres qui comparent les côtés (value :
 * ce que je gagne ; RAP : ce que le joueur voit). OffscreenCanvas, sans DOM : marche dans le service worker.
 */
import { t } from '../common/i18n.js';
import { fmtFull } from '../common/utils.js';
import { simNums, sgn, sgnPct } from '../common/mass-sims.js';

const W = 1000, PAD = 40, GAP = 44, ROW = 80, TH = 56, SCALE = 2;
const C = { card: '#12161d', line: '#222a36', row: '#181d26', fg: '#eef1f6', dim: '#9aa4b4', faint: '#647083',
  win: '#3fbf7f', loss: '#f0565e', accent: '#5b8cff', proj: '#e3b04b', give: '#7f8aa0' };
const F = (size, weight = 600) => `${weight} ${size}px Onest, "Segoe UI", system-ui, sans-serif`;

let fontReady = null;
/** La police du Flex (assets/onest.woff2), une fois ; sans elle, la police du système. */
function loadFont() {
  fontReady ||= (async () => {
    const set = globalThis.fonts || globalThis.document?.fonts;
    if (!set || typeof FontFace === 'undefined') return;
    const face = new FontFace('Onest', `url(${new URL('../assets/onest.woff2', import.meta.url)})`, { weight: '400 800' });
    set.add(await face.load());
  })().catch(() => {});
  return fontReady;
}
async function bitmap(url) {
  if (!url) return null;
  try { const r = await fetch(url, { credentials: 'omit' }); return r.ok ? await createImageBitmap(await r.blob()) : null; } catch { return null; }
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
/** Le texte coupé avec « … » pour tenir dans `max` px. */
function fit(g, s, max) {
  if (g.measureText(s).width <= max) return s;
  while (s.length > 1 && g.measureText(s + '…').width > max) s = s.slice(0, -1);
  return s + '…';
}
function pill(g, text, x, y, color, size = 12, right = false) {
  g.font = F(size, 700);
  const w = g.measureText(text).width + 16, h = size + 10, X = right ? x - w : x;
  g.fillStyle = color + '26'; rrect(g, X, y, w, h, h / 2); g.fill();
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, X + 8, y + h / 2 + 1);
  return w;
}

/**
 * @param e     l'entrée du journal (kind 'sim') : items.give / items.get = [{ n, v, r, p }]
 * @param urls  { give: [url|null], get: [url|null] } : les vignettes, dans l'ordre des items
 * @param labels { kicker, foot } : le titre et le pied, pour un vrai trade copié depuis le popup
 * @returns     un Blob PNG
 */
export async function renderSimCard(e, jobName, urls = { give: [], get: [] }, labels = {}) {
  await loadFont();
  const n = simNums(e), give = e.items.give, get = e.items.get;
  const imgs = await Promise.all([...give.map((_, k) => bitmap(urls.give?.[k])), ...get.map((_, k) => bitmap(urls.get?.[k]))]);
  const rows = Math.max(give.length, get.length);
  const H = 150 + 36 + rows * ROW + 50 + 170 + 56;
  const cv = new OffscreenCanvas(W * SCALE, H * SCALE), g = cv.getContext('2d');
  g.scale(SCALE, SCALE);
  // Toute l'image est la carte : Discord en arrondit lui-même les coins.
  g.fillStyle = C.card; g.fillRect(0, 0, W, H);
  const good = n.dv >= 0, tone = good ? C.win : C.loss;
  g.fillStyle = tone; g.fillRect(0, 0, 6, H);

  // En-tête : qui, et le bilan en grand.
  g.textBaseline = 'alphabetic';
  g.font = F(13, 800); g.fillStyle = C.accent; g.fillText((labels.kicker || t('Trade simulé')).toUpperCase(), PAD, 58);
  g.font = F(34, 800); g.fillStyle = C.fg; g.fillText(fit(g, e.name || String(e.uid), 520), PAD, 100);
  g.textAlign = 'right';
  g.font = F(36, 800); g.fillStyle = tone; g.fillText(t('{d} value', { d: sgn(n.dv) }), W - PAD, 92);
  g.font = F(15, 600); g.fillStyle = C.dim; g.fillText(t('pour toi · {p}', { p: sgnPct(n.pv) }), W - PAD, 118);
  g.textAlign = 'left';

  // Les deux côtés.
  const colW = (W - PAD * 2 - GAP) / 2, top = 150;
  const side = (list, x, label, off) => {
    g.font = F(12, 800); g.fillStyle = C.faint; g.textBaseline = 'alphabetic'; g.fillText(label.toUpperCase(), x, top + 20);
    list.forEach((i, k) => {
      const y = top + 36 + k * ROW;
      g.fillStyle = C.row; rrect(g, x, y, colW, ROW - 10, 14); g.fill();
      const ix = x + 10, iy = y + (ROW - 10 - TH) / 2;
      g.fillStyle = '#232a36'; rrect(g, ix, iy, TH, TH, 10); g.fill();
      const img = imgs[off + k];
      if (img) { g.save(); rrect(g, ix, iy, TH, TH, 10); g.clip(); g.drawImage(img, ix, iy, TH, TH); g.restore(); }
      const tx = ix + TH + 14, tw = colW - (tx - x) - 12;
      const tagW = i.p ? 92 : 0;
      g.font = F(17, 700); g.fillStyle = C.fg; g.textBaseline = 'alphabetic';
      g.fillText(fit(g, i.n, tw - tagW), tx, y + 31);
      if (i.p) pill(g, 'PROJECTED', x + colW - 12, y + 14, C.proj, 10, true);
      g.font = F(14, 500); g.fillStyle = C.dim; g.textBaseline = 'alphabetic';
      g.fillText(`V ${fmtFull(i.v)}  ·  RAP ${fmtFull(i.r)}`, tx, y + 54);
    });
  };
  side(give, PAD, t('Tu donnes'), 0);
  side(get, PAD + colW + GAP, t('Tu reçois'), give.length);
  // la flèche entre les deux colonnes
  const ax = PAD + colW + GAP / 2, ay = top + 36 + (ROW - 10) / 2;
  g.fillStyle = C.row; g.beginPath(); g.arc(ax, ay, 15, 0, Math.PI * 2); g.fill();
  g.strokeStyle = C.dim; g.lineWidth = 2; g.beginPath(); g.moveTo(ax - 6, ay); g.lineTo(ax + 6, ay); g.moveTo(ax + 1, ay - 5); g.lineTo(ax + 6, ay); g.lineTo(ax + 1, ay + 5); g.stroke();

  // Totaux de chaque côté.
  const ty = top + 36 + rows * ROW + 16;
  g.font = F(14, 600); g.fillStyle = C.faint; g.textBaseline = 'alphabetic';
  g.fillText(t('Total · V {v} · RAP {r}', { v: fmtFull(n.gv), r: fmtFull(n.gr) }), PAD + 4, ty);
  g.fillText(t('Total · V {v} · RAP {r}', { v: fmtFull(n.tv), r: fmtFull(n.tr) }), PAD + colW + GAP + 4, ty);

  // Les barres : value (mon gain) et RAP (ce que le joueur voit).
  // La place à droite des barres suit les textes (gros chiffres) : libellé le plus long, puis la pastille, sans chevauchement.
  const vDelta = sgn(n.dv), rDelta = t('lui {p}', { p: sgnPct(n.theirRap) });
  g.font = F(13, 600);
  const labelW = Math.max(...[[t('donné'), n.gv], [t('reçu'), n.tv], [t('donné'), n.gr], [t('reçu'), n.tr]].map(([w, v]) => g.measureText(`${w} ${fmtFull(v)}`).width));
  g.font = F(13, 700);
  const pillW = Math.max(g.measureText(vDelta).width, g.measureText(rDelta).width) + 16;
  const by = ty + 34, max = Math.max(n.gv, n.tv, n.gr, n.tr, 1), barX = PAD + 110, barW = W - PAD * 2 - 110 - (12 + labelW + 20 + pillW);
  const bars = (y, label, a, b, delta, color) => {
    g.font = F(13, 800); g.fillStyle = C.dim; g.textBaseline = 'middle'; g.fillText(label, PAD, y + 22);
    [[a, C.give, t('donné')], [b, color, t('reçu')]].forEach(([v, col, word], k) => {
      const yy = y + k * 24;
      g.fillStyle = C.row; rrect(g, barX, yy + 4, barW, 14, 7); g.fill();
      g.fillStyle = col; rrect(g, barX, yy + 4, Math.max(14, (v / max) * barW), 14, 7); g.fill();
      g.font = F(13, 600); g.fillStyle = C.dim; g.fillText(`${word} ${fmtFull(v)}`, barX + barW + 12, yy + 12);
    });
    pill(g, delta, W - PAD, y + 10, color, 13, true);
  };
  bars(by, 'VALUE', n.gv, n.tv, vDelta, tone);
  bars(by + 70, 'RAP', n.gr, n.tr, rDelta, C.accent);

  // Pied.
  g.font = F(13, 500); g.fillStyle = C.faint; g.textBaseline = 'alphabetic';
  g.fillText(fit(g, labels.foot || t('RoNote · test « {name} » · rien n’est parti', { name: jobName || '' }), W - PAD * 2 - 120), PAD, H - 34);
  g.textAlign = 'right';
  g.fillText(new Date(e.at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), W - PAD, H - 34);
  g.textAlign = 'left';
  return cv.convertToBlob({ type: 'image/png' });
}
