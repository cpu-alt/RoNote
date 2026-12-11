/**
 * ==========================================================================
 *  LES CARTES FLEX
 * --------------------------------------------------------------------------
 *  Trois cartes dessinées sur un canvas TRANSPARENT ; le Studio (flex.js)
 *  pose le fond dessous (backgrounds.js) :
 *    - Trade Flex : un trade terminé (venu de content/trade-flex.js) ;
 *    - Portfolio Flex : la value du compte, sa variation, le graphique ;
 *    - Bilan du mois : le journal d'un mois.
 *
 *  Chaque carte rend la liste de ses blocs (`glass`, en pixels du canvas) :
 *  le Studio y met du verre dépoli, ce qui garde les chiffres lisibles sur une
 *  photo ou une vidéo. Jamais d'identifiant de trade ; ton pseudo seulement si tu le demandes (`name`), les serials
 *  sur les vignettes tant que l'interrupteur « Serials » est allumé (8 déc., MYd).
 *
 *  Le dessin de Trade Flex vient de l'ancien content/trade-flex.js, celui des
 *  deux autres de l'ancien popup/recap.js (refonte du Studio, 7 déc.).
 * ==========================================================================
 */
import { t, locale } from '../common/i18n.js';

export const FONT = '"Onest", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const TONES = { win: '#3ee6a0', loss: '#ff5c7a', even: '#a9b8d0' };
const INK = { fg: '#f3f6fc', dim: '#c6d0e0', faint: '#aebbd0', blue: '#7cc4ff' };   // assez clairs pour une photo derrière (éclaircis le 8 déc.)

const full = (n) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 0 }).format(Math.round(n));
const fmt = (n) => (Number.isFinite(n) ? full(n) : 'N/A');
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + full(Math.abs(n));
const pctText = (p) => `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toFixed(1)}%`;
export const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
};

const images = new Map();   // le logo, relu à chaque carte : une fois suffit
const loadImage = (src) => images.get(src) || images.set(src, new Promise((res) => {
  if (!src) return res(null);
  const i = new Image();
  const timer = setTimeout(() => res(null), 4000);
  i.onload = () => { clearTimeout(timer); res(i); };
  i.onerror = () => { clearTimeout(timer); res(null); };
  i.src = src;
})).get(src);

/**
 * Le pinceau d'une carte : textes, boîtes, et les blocs de verre qu'il retient.
 * `s` : le facteur de rendu (la carte est dessinée en `s`× pour rester nette).
 */
function painter(g, s) {
  const glass = [];
  const font = (size, weight) => `${weight} ${size}px ${FONT}`;
  const track = (px) => { if ('letterSpacing' in g) g.letterSpacing = px + 'px'; };
  const p = {
    glass,
    text(v, x, y, { size = 20, weight = 600, color = INK.fg, align = 'left', spacing = 0 } = {}) {
      g.font = font(size, weight); g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; track(spacing);
      // Une ombre douce sous chaque texte : lisible même sur une photo claire (le halo d'un titre garde le sien).
      const own = g.shadowBlur > 0;
      if (!own) { g.shadowColor = 'rgba(0,0,0,.82)'; g.shadowBlur = Math.max(2, Math.min(10, size * 0.16)); g.shadowOffsetY = 1; }   // serrée : un halo large salit les petits textes
      g.fillText(String(v), x, y); track(0); g.textAlign = 'left';
      if (!own) { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; }
    },
    width(v, size, weight = 600, spacing = 0) { g.font = font(size, weight); track(spacing); const w = g.measureText(String(v)).width; track(0); return w; },
    /** Coupe avec « … » ce qui dépasse `max`. */
    clip(v, max, size, weight = 600) {
      g.font = font(size, weight);
      let str = String(v);
      if (g.measureText(str).width <= max) return str;
      while (str.length > 1 && g.measureText(str + '…').width > max) str = str.slice(0, -1);
      return str.trimEnd() + '…';
    },
    /** La plus grande taille (pas de 4) qui tient dans `max`. */
    fit(v, max, size, weight) {
      let px = size;
      do { g.font = font(px, weight); if (g.measureText(String(v)).width <= max) break; px -= 4; } while (px > 20);
      return px;
    },
    box(x, y, w, h, r, fill, stroke, lineWidth = 1) {
      g.beginPath(); g.roundRect(x, y, w, h, r);
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = lineWidth; g.stroke(); }
    },
    /** Un bloc de verre : retenu pour le Studio, avec un liseré clair en haut qui s'éteint vers le bas. */
    pane(x, y, w, h, r = 24) {
      glass.push({ x: x * s, y: y * s, w: w * s, h: h * s, r: r * s });
      const edge = g.createLinearGradient(0, y, 0, y + h);
      edge.addColorStop(0, 'rgba(255,255,255,.22)'); edge.addColorStop(0.35, 'rgba(255,255,255,.07)'); edge.addColorStop(1, 'rgba(255,255,255,.05)');
      p.box(x, y, w, h, r, 'rgba(255,255,255,.035)', edge, 1.2);
    },
    glow(x, y, r, color, a, W, H) {
      const f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, rgba(color, a)); f.addColorStop(1, rgba(color, 0));
      g.fillStyle = f; g.fillRect(0, 0, W, H);
    },
    /** Le liseré de la carte, à la couleur du résultat. */
    edge(W, H, color) {
      const e = g.createLinearGradient(0, 0, W, H);
      e.addColorStop(0, rgba(color, 0.95)); e.addColorStop(0.5, rgba(color, 0.2)); e.addColorStop(1, rgba(color, 0.55));
      p.box(10, 10, W - 20, H - 20, 30, null, e, 2);
    },
    /**
     * Le pied de carte (8 déc.) : une bande de verre sombre sous les deux textes. Posés seuls sur le fond,
     * ils disparaissaient sur une photo claire (des billets, un ciel).
     */
    foot(left, right, x, W, H) {
      const y = H - 64;
      p.pane(x - 8, y, W - 2 * (x - 8), 40, 14);
      p.text(left, x + 10, y + 26, { size: 15, weight: 600, color: INK.dim });
      if (right) p.text(right, W - x - 10, y + 26, { size: 15, weight: 650, color: INK.dim, align: 'right' });
    },
    /** La marque, en haut à gauche : le logo et deux lignes. */
    async brand(x, y, logoUrl, kicker) {
      const logo = await loadImage(logoUrl);
      if (logo) { g.save(); g.beginPath(); g.roundRect(x, y, 42, 42, 12); g.clip(); g.drawImage(logo, x, y, 42, 42); g.restore(); }
      p.text('RONOTE', x + 56, y + 19, { size: 15, weight: 800, color: '#eef3ff', spacing: 2.5 });
      p.text(kicker, x + 56, y + 38, { size: 13, weight: 600, color: INK.faint, spacing: 2 });
    }
  };
  return p;
}

/* -------------------------------- Trade Flex ------------------------------ */

export const TRADE_W = 1200, TRADE_S = 2;
const TILE_W = 256, TILE_H = 188, GAP = 16, PAD = 40, HEAD = 244;
const panelHeight = (opts) => 24 + 30 + 18 + TILE_H + (opts.show.itemValues ? 78 : 50) + 58;

/** L'écart entre les deux offres, sur la value ou le RAP. */
export function tradeResult(sides, field) {
  const a = sides[0][field], b = sides[1][field];
  const valid = Number.isFinite(a) && Number.isFinite(b);
  const delta = valid ? b - a : 0;
  const tone = !valid || delta === 0 ? 'even' : delta > 0 ? 'win' : 'loss';
  return {
    valid, delta, tone, color: TONES[tone],
    amount: valid ? signed(delta) : 'N/A',
    pct: valid && a > 0 ? pctText(delta / a * 100) : 'N/A'
  };
}

/**
 * La note du trade (11 déc.) : de S+ à F selon l'écart en %, et sa rareté en étoiles (le cadre Collection les montre).
 * null si l'écart n'a pas de sens (une value manquante, une offre vide).
 */
const GRADES = [[40, 'S+', '#ffd24a', 5], [20, 'S', '#ffd24a', 4], [10, 'A', '#3ee6a0', 4], [3, 'B', '#7cc4ff', 3], [-3, 'C', '#a9b8d0', 2], [-10, 'D', '#ff9f5c', 1], [-Infinity, 'F', '#ff5c7a', 1]];
export function tradeGrade(sides, field) {
  const a = sides[0][field], b = sides[1][field];
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0) return null;
  const pct = (b - a) / a * 100, [, letter, color, stars] = GRADES.find(([min]) => pct >= min);
  return { letter, color, stars };
}

export function tradeHeight(opts) {
  return opts.format === 'compact' ? 640 : HEAD + 2 * panelHeight(opts) + (opts.show.compare ? 112 : 8) + 84;
}

/**
 * @param data { sides: [{ role, robux, rap, value, items: [{ name, rap, value, projected }] }] × 2, images: [Image|null] }
 * @param opts { format: 'card'|'compact', metric: 'value'|'rap', caption, show: { itemValues, compare, robux, date } }
 * @returns { glass }
 */
export async function drawTrade(canvas, data, opts, logoUrl) {
  const { sides, images } = data;
  const W = TRADE_W, H = tradeHeight(opts), S = TRADE_S;
  canvas.width = W * S; canvas.height = H * S;
  const g = canvas.getContext('2d');
  g.setTransform(S, 0, 0, S, 0, 0);
  g.clearRect(0, 0, W, H);
  const p = painter(g, S);
  const hero = tradeResult(sides, opts.metric);
  p.glow(W - 120, 60, 560, hero.color, 0.2, W, H);
  p.edge(W, H, hero.color);
  await p.brand(PAD, 38, logoUrl, 'TRADE FLEX');

  const compact = opts.format === 'compact';
  const grade = tradeGrade(sides, opts.metric);
  heading(g, p, W, opts, hero, compact ? { word: 76, pct: 72, base: 172 } : { word: 92, pct: 84, base: 184 }, opts.show.grade && grade);
  let imageIndex = 0;
  if (compact) {
    sides.forEach((side, index) => { column(g, p, side, index, images, imageIndex, opts); imageIndex += side.items.length; });
  } else {
    let top = HEAD;
    sides.forEach((side, index) => {
      panel(g, p, side, top, index, images, imageIndex, opts);
      imageIndex += side.items.length;
      top += panelHeight(opts);
      if (index === 0) { if (opts.show.compare) { comparator(g, p, sides, top + 16, W); top += 112; } else top += 8; }
    });
  }
  const date = opts.show.date ? new Date(data.at || Date.now()).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const credit = opts.show.serials ? (data.name ? t("Cotes Rolimon's") : t("Cotes Rolimon's · pseudos masqués"))
    : (data.name ? t("Cotes Rolimon's · serials masqués") : t("Cotes Rolimon's · pseudos et serials masqués"));
  p.foot(data.name ? `@${data.name} · ${credit}` : credit, date, PAD, W, H);
  return { glass: p.glass, color: hero.color, grade };
}

const gaveLabel = (index) => index ? t('Tu as reçu') : t('Tu as donné');

/** Le verdict et sa légende à gauche, le pourcentage et l'écart à droite. */
function heading(g, p, W, opts, hero, { word, pct, base }, grade) {
  const verdict = hero.valid ? { win: 'WIN', loss: 'LOSS', even: 'EVEN' }[hero.tone] : 'TRADE';
  if (grade) gradeBadge(g, p, PAD - 3 + p.width(verdict, word, 900, -2) + 20, base - word * 0.36, word * 0.36, grade);
  const grad = g.createLinearGradient(PAD, base - word, PAD, base);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.55, hero.color);
  g.save(); g.shadowColor = rgba(hero.color, 0.55); g.shadowBlur = 36;
  p.text(verdict, PAD - 3, base, { size: word, weight: 900, color: grad, spacing: -2 });
  g.restore();
  p.text(p.clip(opts.caption || t('Mon trade, en un regard'), W / 2 - PAD, 18, 500), PAD, base + 32, { size: 18, weight: 500, color: INK.dim });
  const pctGrad = g.createLinearGradient(W - 480, base - 78, W - PAD, base + 2);
  pctGrad.addColorStop(0, hero.color); pctGrad.addColorStop(1, 'rgba(255,255,255,.95)');
  g.save(); g.shadowColor = rgba(hero.color, 0.35); g.shadowBlur = 28;
  p.text(hero.pct, W - PAD, base - 10, { size: pct, weight: 850, color: pctGrad, align: 'right', spacing: -1.5 });
  g.restore();
  p.text(`${hero.amount} ${opts.metric === 'rap' ? 'RAP' : 'Value'}`, W - PAD, base + 28, { size: 24, weight: 700, align: 'right' });
}

/** La note dans un hexagone, à côté du verdict : un dégradé sombre, le contour et la lettre à la couleur de la note. */
function gradeBadge(g, p, x, cy, r, grade) {
  const cx = x + r;
  g.save();
  g.beginPath();
  for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  g.closePath();
  const f = g.createLinearGradient(cx, cy - r, cx, cy + r);
  f.addColorStop(0, rgba(grade.color, 0.32)); f.addColorStop(1, 'rgba(10,12,20,.75)');
  g.fillStyle = f; g.shadowColor = rgba(grade.color, 0.6); g.shadowBlur = 18; g.fill();
  g.shadowBlur = 0; g.lineWidth = 2.5; g.strokeStyle = grade.color; g.stroke();
  g.restore();
  const size = Math.round(r * (grade.letter.length > 1 ? 0.92 : 1.12));
  p.text(grade.letter, cx, cy + size * 0.36, { size, weight: 900, color: '#ffffff', align: 'center', spacing: -1 });
}

function robuxPill(p, right, top, robux) {
  const label = `+ R$ ${fmt(robux)}`, lw = p.width(label, 15, 700) + 24;
  p.box(right - lw, top, lw, 30, 15, 'rgba(62,230,160,.14)', 'rgba(62,230,160,.4)');
  p.text(label, right - lw / 2, top + 20, { size: 15, weight: 700, color: '#7ff0c0', align: 'center' });
}

function projectedBadge(g, p, x, y) {
  p.box(x, y, 28, 28, 8, '#ffc400', 'rgba(255,255,255,.85)', 2);
  g.fillStyle = '#1a1200'; g.beginPath();
  g.moveTo(x + 14, y + 6); g.lineTo(x + 23, y + 22); g.lineTo(x + 5, y + 22); g.closePath(); g.fill();
  g.fillStyle = '#ffc400'; g.fillRect(x + 13, y + 11, 2, 6); g.fillRect(x + 13, y + 18.5, 2, 2);
}

/** Le serial en pastille sur la vignette, comme sur Roblox (bas à gauche). */
function serialBadge(p, item, x, y, size, opts) {
  if (!opts.show.serials || !item.serial) return;
  const text = '#' + item.serial, w = p.width(text, size, 700) + size * 0.9;
  p.box(x, y - size * 1.5, w, size * 1.5, size * 0.45, 'rgba(10,12,18,.78)', 'rgba(255,255,255,.16)');
  p.text(text, x + w / 2, y - size * 0.42, { size, weight: 700, color: '#e9eef7', align: 'center' });
}

function sideTitle(p, x, y, index, count) {
  p.box(x, y - 11, 10, 10, 5, index ? TONES.win : '#ff8a5c');
  p.text(gaveLabel(index), x + 20, y, { size: 21, weight: 700 });
  p.text(t(count > 1 ? '{n} objets' : '{n} objet', { n: count }), x + 32 + p.width(gaveLabel(index), 21, 700), y, { size: 15, weight: 500, color: INK.faint });
}

function itemImage(g, img, cx, cy, size, shadow) {
  if (!img) return false;
  const k = Math.min(size / img.width, size / img.height);
  if (shadow) { g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 20; g.shadowOffsetY = 8; }
  g.drawImage(img, cx - img.width * k / 2, cy - img.height * k / 2, img.width * k, img.height * k);
  if (shadow) g.restore();
  return true;
}

function panel(g, p, side, top, index, images, imageIndex, opts) {
  const x = PAD - 8, w = TRADE_W - 2 * (PAD - 8), h = panelHeight(opts) - 16;
  p.pane(x, top, w, h, 24);
  const inner = x + 24;
  sideTitle(p, inner, top + 39, index, side.items.length);
  if (side.robux && opts.show.robux) robuxPill(p, x + w - 24, top + 18, side.robux);

  const ty = top + 72;
  if (!side.items.length) {
    p.box(inner, ty, w - 48, TILE_H, 18, 'rgba(255,255,255,.03)', 'rgba(255,255,255,.06)');
    p.text(side.robux ? t('Robux seulement') : t('Aucun objet'), x + w / 2, ty + TILE_H / 2 + 7, { size: 20, weight: 600, color: INK.faint, align: 'center' });
  }
  side.items.forEach((item, i) => {
    const tx = inner + i * (TILE_W + GAP);
    const f = g.createLinearGradient(0, ty, 0, ty + TILE_H);
    f.addColorStop(0, 'rgba(255,255,255,.10)'); f.addColorStop(1, 'rgba(255,255,255,.025)');
    p.box(tx, ty, TILE_W, TILE_H, 18, f, 'rgba(255,255,255,.08)');
    if (!itemImage(g, images[imageIndex + i], tx + TILE_W / 2, ty + TILE_H / 2, 160, true)) {
      p.text('◆', tx + TILE_W / 2, ty + TILE_H / 2 + 14, { size: 40, color: '#5d6b85', align: 'center' });
    }
    if (item.projected) projectedBadge(g, p, tx + 10, ty + 10);
    serialBadge(p, item, tx + 10, ty + TILE_H - 10, 14, opts);
    p.text(p.clip(item.name, TILE_W - 4, 17, 700), tx + 2, ty + TILE_H + 28, { size: 17, weight: 700 });
    if (!opts.show.itemValues) return;
    p.text('RAP', tx + 2, ty + TILE_H + 56, { size: 13, weight: 700, color: INK.faint, spacing: 1 });
    p.text(fmt(item.rap), tx + 38, ty + TILE_H + 56, { size: 16, weight: 600, color: '#c9d3e3' });
    const value = fmt(item.value);
    p.text(value, tx + TILE_W - 2, ty + TILE_H + 56, { size: 16, weight: 700, color: INK.blue, align: 'right' });
    p.text('VALUE', tx + TILE_W - 10 - p.width(value, 16, 700), ty + TILE_H + 56, { size: 13, weight: 700, color: '#5c89b8', align: 'right', spacing: 1 });
  });

  // Les totaux de l'offre, sur une barre à part.
  const fy = top + h - 50;
  p.box(inner, fy, w - 48, 36, 12, 'rgba(255,255,255,.05)');
  p.text('Total RAP', inner + 16, fy + 24, { size: 15, weight: 600, color: INK.dim });
  p.text(fmt(side.rap), inner + 26 + p.width('Total RAP', 15), fy + 24, { size: 16, weight: 700 });
  const val = fmt(side.value);
  p.text(val, x + w - 40, fy + 24, { size: 16, weight: 800, color: INK.blue, align: 'right' });
  p.text('Total Value', x + w - 50 - p.width(val, 16, 800), fy + 24, { size: 15, weight: 600, color: INK.dim, align: 'right' });
}

/** Format compact (1200 × 640, l'aperçu d'un lien) : deux colonnes, une ligne par objet. */
function column(g, p, side, index, images, imageIndex, opts) {
  const y = 240, h = 352, w = (TRADE_W - 2 * PAD - 24) / 2, x = PAD + index * (w + 24);
  const field = opts.metric === 'rap' ? 'rap' : 'value', color = field === 'rap' ? '#c9d3e3' : INK.blue;
  p.pane(x, y, w, h, 22);
  sideTitle(p, x + 22, y + 38, index, side.items.length);
  if (side.robux && opts.show.robux) robuxPill(p, x + w - 20, y + 17, side.robux);
  if (!side.items.length) {
    p.text(side.robux ? t('Robux seulement') : t('Aucun objet'), x + w / 2, y + h / 2, { size: 19, weight: 600, color: INK.faint, align: 'center' });
  }
  side.items.forEach((item, i) => {
    const ry = y + 62 + i * 52;
    p.box(x + 18, ry, 42, 42, 10, 'rgba(255,255,255,.08)');
    itemImage(g, images[imageIndex + i], x + 39, ry + 21, 38, false);
    if (item.projected) p.box(x + 52, ry - 3, 12, 12, 6, '#ffc400', 'rgba(255,255,255,.85)', 1.5);
    serialBadge(p, item, x + 14, ry + 46, 10, opts);
    const amount = opts.show.itemValues ? fmt(item[field]) : '';
    p.text(p.clip(item.name, w - 96 - (amount ? p.width(amount, 16, 700) + 16 : 0), 17, 650), x + 72, ry + 27, { size: 17, weight: 650 });
    if (amount) p.text(amount, x + w - 20, ry + 27, { size: 16, weight: 700, color, align: 'right' });
  });
  const fy = y + h - 52;
  p.box(x + 16, fy, w - 32, 36, 12, 'rgba(255,255,255,.06)');
  p.text(field === 'rap' ? 'Total RAP' : 'Total Value', x + 32, fy + 24, { size: 15, weight: 600, color: INK.dim });
  p.text(fmt(side[field]), x + w - 32, fy + 24, { size: 17, weight: 800, color, align: 'right' });
}

/** Entre les deux offres : les deux écarts, de part et d'autre d'un rond ⇄. */
function comparator(g, p, sides, y, W) {
  const mid = W / 2, h = 72, capW = 470;
  for (const [i, field] of ['rap', 'value'].entries()) {
    const r = tradeResult(sides, field);
    const x = i ? mid + 50 : mid - 50 - capW;
    p.pane(x, y, capW, h, 20);
    p.box(x, y, capW, h, 20, rgba(r.color, 0.08), rgba(r.color, 0.45), 1.5);
    p.text(field === 'rap' ? 'RAP' : 'VALUE', x + 24, y + 30, { size: 13, weight: 800, color: rgba(r.color, 0.85), spacing: 2 });
    p.text(r.amount, x + 24, y + 58, { size: 26, weight: 800, color: r.color });
    p.text(r.pct, x + capW - 24, y + 50, { size: 22, weight: 700, color: r.color, align: 'right' });
  }
  p.box(mid - 30, y + h / 2 - 30, 60, 60, 30, '#111a2e', 'rgba(255,255,255,.16)', 1.5);
  g.strokeStyle = '#c9d3e3'; g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round';
  const cy = y + h / 2;
  g.beginPath();
  g.moveTo(mid - 12, cy - 6); g.lineTo(mid + 12, cy - 6); g.moveTo(mid + 6, cy - 12); g.lineTo(mid + 12, cy - 6); g.lineTo(mid + 6, cy);
  g.moveTo(mid + 12, cy + 6); g.lineTo(mid - 12, cy + 6); g.moveTo(mid - 6, cy); g.lineTo(mid - 12, cy + 6); g.lineTo(mid - 6, cy + 12);
  g.stroke();
}

/* ------------------------------ Portfolio Flex ---------------------------- */

export const FLEX_W = 1200, FLEX_H = 760, FLEX_S = 2;
/** La zone du graphique, en coordonnées de la carte (le popup y calcule les tracés). */
export const FLEX_PLOT = { x: 64, y: 356, w: 984, h: 176 };

/**
 * @param w { label, value, anon, asOf, change: {d, pct, label, all}|null,
 *            tiles: [[libellé, nombre ou texte, préfixe ?]], chart | null } (popup.js, walletFlexData)
 * @returns { glass }
 */
export async function drawWallet(canvas, w, logoUrl) {
  const Wd = FLEX_W, Hd = FLEX_H, S = FLEX_S, P = 40;
  canvas.width = Wd * S; canvas.height = Hd * S;
  const g = canvas.getContext('2d');
  g.setTransform(S, 0, 0, S, 0, 0);
  g.clearRect(0, 0, Wd, Hd);
  const p = painter(g, S);
  const tone = w.change ? (w.change.d > 0 ? 'win' : w.change.d < 0 ? 'loss' : 'even') : 'even';
  const color = TONES[tone];
  p.glow(Wd - 120, 60, 560, color, 0.2, Wd, Hd);
  p.edge(Wd, Hd, color);
  await p.brand(P, 38, logoUrl, 'PORTFOLIO FLEX');

  // Le gain en vedette : libellé, gros chiffre en dégradé, pastille du %. En anonyme, le % prend sa place.
  const gainWord = { win: t('GAIN'), loss: t('PERTE'), even: t('VARIATION') }[tone];
  const kicker = !w.change ? t('VARIATION') : w.change.all ? `${gainWord} ${w.change.label.toUpperCase()}` : `${gainWord} ${t('SUR')} ${w.change.label.toUpperCase()}`;
  p.text(kicker, P, 140, { size: 16, weight: 800, color, spacing: 2.5 });
  const heroText = !w.change ? 'N/A' : w.anon ? pctText(w.change.pct) : signed(w.change.d);
  const heroSize = p.fit(heroText, 560, 112, 900);
  const heroGrad = g.createLinearGradient(P, 150, P, 240);
  heroGrad.addColorStop(0, '#ffffff'); heroGrad.addColorStop(0.6, color);
  g.save(); g.shadowColor = rgba(color, 0.45); g.shadowBlur = 36;
  p.text(heroText, P - 4, 240, { size: heroSize, weight: 900, color: heroGrad, spacing: -2 });
  g.restore();
  if (w.change) {
    const hx = P - 4 + p.width(heroText, heroSize, 900, -2) + 22;
    const arrow = tone === 'win' ? '▲' : tone === 'loss' ? '▼' : '•';
    const chip = w.anon ? `${arrow} ${{ win: 'UP', loss: 'DOWN', even: 'FLAT' }[tone]}` : `${arrow} ${pctText(w.change.pct)}`;
    const cw = p.width(chip, 28, 800) + 36;
    p.box(hx, 180, cw, 52, 26, rgba(color, 0.16), rgba(color, 0.5), 1.5);
    p.text(chip, hx + cw / 2, 216, { size: 28, weight: 800, color, align: 'center' });
  }

  // À droite, discret : ce que vaut le compte.
  p.text(w.label.toUpperCase(), Wd - P, 160, { size: 13, weight: 700, color: INK.faint, align: 'right', spacing: 1.5 });
  if (w.anon) p.text(t('Montants masqués'), Wd - P, 196, { size: 24, weight: 700, color: INK.dim, align: 'right' });
  else p.text(w.value ? full(w.value) : 'N/A', Wd - P, 200, { size: 34, weight: 800, align: 'right' });
  p.text(t('au {d}', { d: new Date(w.asOf || Date.now()).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) }),
    Wd - P, 230, { size: 15, weight: 600, color: INK.faint, align: 'right' });

  // Le graphique, dans un panneau de verre.
  const px = P - 8, pw = Wd - 2 * (P - 8);
  p.pane(px, 264, pw, 336, 24);
  if (w.chart) plot(g, p, w.chart, px, pw, 264);
  else p.text(t('Pas encore de courbe Rolimon’s.'), Wd / 2, 438, { size: 20, weight: 600, color: INK.faint, align: 'center' });

  // La barre de chiffres.
  const tiles = w.tiles.map(([label, n, prefix = '']) => [label, typeof n === 'string' ? n : n ? prefix + full(n) : 'N/A']);
  p.pane(px, 612, pw, 76, 20);
  const cw = pw / tiles.length;
  tiles.forEach(([label, value], i) => {
    const cx = px + cw * i;
    if (i) { g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(cx, 626, 1, 48); }
    p.text(label.toUpperCase(), cx + 28, 641, { size: 13, weight: 700, color: INK.faint, spacing: 1.5 });
    p.text(value, cx + 28, 672, { size: p.fit(value, cw - 56, 26, 800), weight: 800 });
  });

  const date = new Date(w.asOf || Date.now()).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
  p.foot(w.anon ? t("Courbe Rolimon's · montants, rang et pseudo masqués") : w.name ? `@${w.name} · ${t("Courbe Rolimon's")}` : t("Courbe Rolimon's · pseudo masqué"),
    date, P, Wd, Hd);
  return { glass: p.glass, color };
}

/**
 * Le graphique du Portefeuille, à la manière d'un graphique de cours : la
 * ligne du départ, l'aire au-dessus en vert et en dessous en rouge, le plus
 * haut et le plus bas posés sur la courbe, le dernier relevé sur l'axe.
 * Tracés et textes viennent du popup (même modèle, même lissage).
 */
function plot(g, p, c, px, pw, top) {
  const { x, y, w, h } = FLEX_PLOT;
  const axisX = x + w + 14;
  const toneOf = (v) => (v > 0 ? TONES.win : v < 0 ? TONES.loss : TONES.even);

  let lx = px + 24;
  for (const line of c.lines) {
    g.beginPath(); g.arc(lx + 5, top + 34, 5, 0, Math.PI * 2); g.fillStyle = line.color; g.fill();
    p.text(line.label, lx + 18, top + 40, { size: 17, weight: 700, color: '#e8eef8' });
    lx += 28 + p.width(line.label, 17, 700);
    const pct = pctText(line.pct);
    p.text(pct, lx, top + 40, { size: 15, weight: 800, color: toneOf(line.pct) });
    lx += p.width(pct, 15, 800) + 26;
  }
  p.text(`${c.from}  →  ${c.to}`, px + pw - 24, top + 40, { size: 15, weight: 600, color: INK.dim, align: 'right' });

  const TICKS = 5, span = Math.max(1, c.t1 - c.t0), long = span > 200 * 864e5;
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1; g.setLineDash([3, 7]);
  for (const f of [0, 1 / 3, 2 / 3, 1]) { g.beginPath(); g.moveTo(x, y + f * h); g.lineTo(x + w, y + f * h); g.stroke(); }
  for (let i = 1; i < TICKS - 1; i++) { const tx = x + w * i / (TICKS - 1); g.beginPath(); g.moveTo(tx, y); g.lineTo(tx, y + h); g.stroke(); }
  g.setLineDash([]);
  for (let i = 0; i < TICKS; i++) {
    const d = new Date(c.t0 + span * i / (TICKS - 1)).toLocaleDateString(locale(), long ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });
    p.text(d, x + w * i / (TICKS - 1), y + h + 54, { size: 13, weight: 700, color: '#8d9ab0', align: i === 0 ? 'left' : i === TICKS - 1 ? 'right' : 'center' });
  }

  const [first] = c.lines, by = c.base.y;
  const area = new Path2D(first.path);
  area.lineTo(first.end[0], by); area.lineTo(first.start[0], by); area.closePath();
  for (const [from, to, col, far] of [[y, by, TONES.win, 0], [by, y + h, TONES.loss, 1]]) {
    if (to - from < 1) continue;
    g.save();
    g.beginPath(); g.rect(x - 2, from, w + 4, to - from); g.clip();
    const f = g.createLinearGradient(0, from, 0, to);
    f.addColorStop(far, rgba(col, 0.34)); f.addColorStop(1 - far, rgba(col, 0.03));
    g.fillStyle = f; g.fill(area);
    g.restore();
  }
  g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1.2; g.setLineDash([6, 6]);
  g.beginPath(); g.moveTo(x, by); g.lineTo(x + w, by); g.stroke();
  g.setLineDash([]);

  g.lineJoin = 'round'; g.lineCap = 'round';
  for (const line of [...c.lines].reverse()) {
    const main = line === first;
    g.save();
    const stroke = g.createLinearGradient(x, 0, x + w, 0);
    stroke.addColorStop(0, rgba(line.color, main ? 0.45 : 0.35)); stroke.addColorStop(1, rgba(line.color, main ? 1 : 0.85));
    if (main) { g.shadowColor = rgba(line.color, 0.65); g.shadowBlur = 16; }
    g.strokeStyle = stroke; g.lineWidth = main ? 4 : 2.5;
    g.stroke(new Path2D(line.path));
    g.restore();
  }

  for (const [m, up] of [[c.hi, true], [c.lo, false]]) {
    if (!m) continue;
    const col = up ? TONES.win : TONES.loss;
    g.beginPath(); g.arc(m.x, m.y, 5, 0, Math.PI * 2); g.fillStyle = '#f3f6fc'; g.fill();
    g.lineWidth = 2.5; g.strokeStyle = first.color; g.stroke();
    const day = new Date(m.at).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
    const s = `${up ? '▲' : '▼'} ${m.text} · ${day}`;
    const bw = p.width(s, 14, 800) + 18;
    const bx = Math.min(Math.max(m.x - bw / 2, x), x + w - bw);
    const cy = up ? m.y - 24 : m.y + 24;
    p.box(bx, cy - 13, bw, 26, 13, 'rgba(10,15,28,.92)', rgba(col, 0.45), 1.2);
    p.text(s, bx + bw / 2, cy + 5, { size: 14, weight: 800, color: col, align: 'center' });
  }

  for (const line of c.lines) {
    const [ex, ey] = line.end;
    for (const [r, a] of [[20, 0.1], [12, 0.22]]) { g.beginPath(); g.arc(ex, ey, r, 0, Math.PI * 2); g.fillStyle = rgba(line.color, a); g.fill(); }
    g.beginPath(); g.arc(ex, ey, 5.5, 0, Math.PI * 2); g.fillStyle = line.color; g.fill();
  }
  g.strokeStyle = rgba(first.color, 0.6); g.lineWidth = 1.2; g.setLineDash([2, 4]);
  g.beginPath(); g.moveTo(first.end[0] + 8, c.now.y); g.lineTo(axisX, c.now.y); g.stroke();
  g.setLineDash([]);

  const taken = [];
  const free = (ty) => taken.every(o => Math.abs(o - ty) > 24);
  const tag = (s, ty, fill, ink, stroke) => {
    const bw = p.width(s, 13, 800) + 14;
    p.box(axisX, ty - 12, bw, 24, 7, fill, stroke);
    p.text(s, axisX + 7, ty + 5, { size: 13, weight: 800, color: ink });
    taken.push(ty);
  };
  tag(c.now.text, c.now.y, first.color, '#06101f');
  if (free(by)) tag(c.base.text, by, 'rgba(10,15,28,.9)', '#c3cde0', 'rgba(255,255,255,.22)');
  for (const [s, ty] of [[c.top, y], [c.bottom, y + h]]) {
    if (free(ty)) { p.text(s, axisX + 7, ty + 5, { size: 13, weight: 700, color: '#8d9ab0' }); taken.push(ty); }
  }
}

/* ------------------------------- Bilan du mois ---------------------------- */

export const RECAP_W = 1080, RECAP_H = 1350;

/** @param s les chiffres du mois (popup/recap.js, recapStats). @returns { glass } */
export async function drawRecap(canvas, s, logoUrl) {
  const W = RECAP_W, H = RECAP_H;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, H);
  const p = painter(g, 1);
  const tone = s.trades ? (s.net > 0 ? 'win' : s.net < 0 ? 'loss' : 'even') : 'even';
  const C = TONES;
  p.glow(W * 0.85, 120, 620, C[tone], 0.22, W, H);
  p.edge(W, H, C[tone]);

  const month = new Date(s.y, s.m, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
  const logo = await loadImage(logoUrl);
  if (logo) { g.save(); g.beginPath(); g.roundRect(72, 70, 64, 64, 16); g.clip(); g.drawImage(logo, 72, 70, 64, 64); g.restore(); }
  p.text('RoNote', 156, 116, { size: 38, weight: 800 });
  p.text(t('BILAN DU MOIS'), W - 72, 94, { size: 22, weight: 800, color: INK.dim, align: 'right', spacing: 4 });
  p.text(month.charAt(0).toUpperCase() + month.slice(1), W - 72, 134, { size: 34, weight: 800, color: '#6fb2ff', align: 'right' });

  // Le chiffre du mois.
  p.pane(72, 180, W - 144, 300, 36);
  p.text(t('Value gagnée en trade'), 112, 248, { size: 28, weight: 700, color: INK.dim });
  const hero = s.trades ? signed(s.net) : 'N/A';
  const heroGrad = g.createLinearGradient(0, 280, 0, 400);
  heroGrad.addColorStop(0, '#ffffff'); heroGrad.addColorStop(0.65, C[tone]);
  g.save(); g.shadowColor = rgba(C[tone], 0.45); g.shadowBlur = 40;
  p.text(hero, 108, 400, { size: p.fit(hero, W - 224, 150, 900), weight: 900, color: heroGrad, spacing: -3 });
  g.restore();
  p.text(s.trades ? t('sur {n} trades terminés', { n: s.trades }) : t('Aucun trade terminé ce mois-ci'), 112, 448, { size: 28, weight: 600, color: INK.dim });

  // Trois tuiles.
  const tiles = [
    [t('Trades'), s.trades ? String(s.trades) : '0', INK.fg],
    [t('Victoires'), s.winRate == null ? 'N/A' : s.winRate + ' %', s.winRate == null ? INK.dim : s.winRate >= 50 ? C.win : C.loss],
    [t('Meilleur trade'), s.best ? signed(s.best.net) : 'N/A', s.best ? C.win : INK.dim]
  ];
  const tw = (W - 144 - 2 * 24) / 3;
  tiles.forEach(([label, value, color], i) => {
    const x = 72 + i * (tw + 24);
    p.pane(x, 508, tw, 170, 28);
    p.text(label, x + 30, 560, { size: 24, weight: 700, color: INK.dim });
    p.text(value, x + 30, 640, { size: p.fit(value, tw - 60, 56, 850), weight: 850, color });
  });
  if (s.best) p.text(`${s.best.pct > 0 ? '+' : ''}${Math.round(s.best.pct)} %`, 72 + 2 * (tw + 24) + tw - 30, 560, { size: 22, weight: 800, color: C.win, align: 'right' });

  // Victoires / égalités / défaites.
  const bx = 72, by = 706, bw = W - 144, bh = 22;
  p.box(bx, by, bw, bh, 11, 'rgba(255,255,255,.1)');
  if (s.trades) {
    g.save(); g.beginPath(); g.roundRect(bx, by, bw, bh, 11); g.clip();
    let x = bx;
    for (const [n, c] of [[s.wins, C.win], [s.evens, C.even], [s.losses, C.loss]]) { const w = bw * n / s.trades; g.fillStyle = c; g.fillRect(x, by, w, bh); x += w; }
    g.restore();
  }
  p.text(`${s.wins} ${t('gagnés')}  ·  ${s.evens} ${t('égaux')}  ·  ${s.losses} ${t('perdus')}`, bx, by + 60, { size: 24, weight: 650, color: INK.dim });

  // Value du compte sur le mois.
  p.pane(72, 800, W - 144, 330, 36);
  p.text(t('Value du compte'), 112, 862, { size: 28, weight: 700, color: INK.dim });
  if (s.walletStart && s.walletEnd) {
    const d = s.walletEnd - s.walletStart, pct = d / s.walletStart * 100;
    const col = d > 0 ? C.win : d < 0 ? C.loss : C.even;
    p.text(full(s.walletEnd), 112, 934, { size: 60, weight: 850 });
    p.text(`${signed(d)}  (${pct > 0 ? '+' : ''}${pct.toFixed(1)} %)`, W - 112, 934, { size: 32, weight: 800, color: col, align: 'right' });
    spark(g, s.curve, 112, 966, W - 224, 136, col);
  } else {
    p.text(t('Pas encore de relevé Rolimon’s pour ce mois.'), 112, 934, { size: 28, weight: 600, color: INK.faint });
  }

  const foot = [[t('Offres reçues'), s.received], [t('Envoyés acceptés'), s.accepted], [t('Réévaluations'), s.revals]];
  const fw = (W - 144) / 3;
  p.pane(72, 1150, W - 144, 124, 28);   // en verre comme le reste : lisible sur une photo claire
  foot.forEach(([label, n], i) => {
    const x = 72 + i * fw + fw / 2;
    p.text(String(n), x, 1212, { size: 46, weight: 850, align: 'center' });
    p.text(label, x, 1250, { size: 22, weight: 650, color: INK.dim, align: 'center' });
  });
  p.text(s.name ? `@${s.name} · ${t('Fait avec RoNote')}` : t('Fait avec RoNote'), W / 2, 1312, { size: 20, weight: 700, color: INK.dim, align: 'center', spacing: 2 });
  return { glass: p.glass, color: C[tone] };
}

function spark(g, pts, x, y, w, h, color) {
  if (!pts || pts.length < 2) return;
  const t0 = pts[0].at, t1 = pts[pts.length - 1].at || t0 + 1;
  const vs = pts.map(q => q.v), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
  const px = (q) => x + (q.at - t0) / Math.max(1, t1 - t0) * w;
  const py = (q) => y + h - (q.v - lo) / span * (h - 8) - 4;
  const line = new Path2D(); pts.forEach((q, i) => (i ? line.lineTo(px(q), py(q)) : line.moveTo(px(q), py(q))));
  const area = new Path2D(line); area.lineTo(px(pts[pts.length - 1]), y + h); area.lineTo(px(pts[0]), y + h); area.closePath();
  const f = g.createLinearGradient(0, y, 0, y + h); f.addColorStop(0, rgba(color, 0.33)); f.addColorStop(1, rgba(color, 0));
  g.fillStyle = f; g.fill(area);
  g.strokeStyle = color; g.lineWidth = 5; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(line);
  const last = pts[pts.length - 1];
  g.beginPath(); g.arc(px(last), py(last), 16, 0, Math.PI * 2); g.fillStyle = rgba(color, 0.2); g.fill();
  g.beginPath(); g.arc(px(last), py(last), 9, 0, Math.PI * 2); g.fillStyle = color; g.fill();
}
