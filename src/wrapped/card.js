/** La carte à partager : 1080 × 1350, le même studio blanc que l'écran final, dessinée sur une toile. */
import { t } from '../common/i18n.js';
import { styleText, summary } from './scenes.js';

const W = 1080, H = 1350, M = 72;
const F = (g, size, weight) => { g.font = `${weight} ${size}px "Onest", system-ui, sans-serif`; };
function fit(g, text, max, size, weight) {
  F(g, size, weight);
  const w = g.measureText(text).width;
  if (w > max) F(g, Math.floor(size * max / w), weight);
}

/** `avatar`, `logo` : des images déjà chargées (ou null). */
export function drawCard(d, avatar, logo) {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
  const light = g.createRadialGradient(W / 2, 380, 60, W / 2, 380, 1150);
  light.addColorStop(0, '#ffffff'); light.addColorStop(0.55, '#eef1f6'); light.addColorStop(1, '#d5dbe6');
  g.fillStyle = light; g.fillRect(0, 0, W, H);
  g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  if ('letterSpacing' in g) g.letterSpacing = '-18px';
  F(g, 420, 900); g.fillStyle = '#2468f2'; g.fillText(String(d.year), W / 2 - 9, 410);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  if (avatar && d.show) {
    g.save(); g.translate(W / 2, 742); g.scale(1, 0.11); g.filter = 'blur(12px)'; g.fillStyle = 'rgba(12,18,34,.34)'; g.beginPath(); g.arc(0, 0, 190, 0, 7); g.fill(); g.restore();
    const r = Math.min(700 / avatar.width, 660 / avatar.height), w = avatar.width * r, h = avatar.height * r;
    g.drawImage(avatar, (W - w) / 2, 752 - h, w, h);
  }
  const top = 860;
  g.textAlign = 'left'; g.fillStyle = '#12151b';
  fit(g, d.style ? styleText(d.style.id)[0] : t('Ton année de trade'), 560, 76, 900);
  g.fillText(d.style ? styleText(d.style.id)[0] : t('Ton année de trade'), M, top);
  if (d.show && d.me.name) { g.textAlign = 'right'; fit(g, '@' + d.me.name, 350, 38, 700); g.fillStyle = '#5a6372'; g.fillText('@' + d.me.name, W - M, top - 6); }
  summary(d).forEach(([label, value], i) => {
    const x = i % 2 ? W / 2 + 20 : M, y = top + 52 + Math.floor(i / 2) * 120, w = W / 2 - M - 20;
    g.fillStyle = '#c3cad7'; g.fillRect(x, y, w, 2);
    g.textAlign = 'left'; g.fillStyle = '#5a6372'; fit(g, label, w, 28, 600); g.fillText(label, x, y + 38);
    g.fillStyle = '#12151b'; fit(g, value, w, 52, 900); g.fillText(value, x, y + 92);
  });
  g.textAlign = 'right'; g.fillStyle = '#5a6372'; F(g, 26, 700); g.fillText(t('Fait avec RoNote'), W - M, H - 45);
  if (logo) g.drawImage(logo, W - M - g.measureText(t('Fait avec RoNote')).width - 54, H - 74, 40, 40);
  return c;
}
