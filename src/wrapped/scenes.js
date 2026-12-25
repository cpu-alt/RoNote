/**
 * MON ANNÉE : LES SCÈNES
 *
 * Tout est dessiné sur une toile de 1080 × 1920, à partir d'un seul nombre : l'instant. La page et la vidéo exportée
 * passent par le même `render`, donc la vidéo est exactement ce qu'on a vu. Des aplats, une police, quatre couleurs ;
 * d'une scène à l'autre, une page se tourne, son trait de reliure devant (l'icône de RoNote : le R est un livre).
 */
import { t, p, locale } from '../common/i18n.js';
import { STYLES } from './stats.js';

export const W = 1080, H = 1920;
const FONT = '"Onest", system-ui, "Segoe UI", sans-serif';
const M = 84;                                      // la marge
const INK = '#0c0e13', PAPER = '#f4f6fa', BLUE = '#2468f2', WHITE = '#ffffff', WIN = '#35d08a', LOSS = '#ff6b7d';
const THEMES = {
  blue: { bg: BLUE, fg: WHITE, dim: '#cfdfff', box: '#3b79f5', hot: WHITE },
  ink: { bg: INK, fg: WHITE, dim: '#a3abb9', box: '#1b1f28', tile: '#c9d1e0', hot: '#6ba0ff' },
  paper: { bg: PAPER, fg: INK, dim: '#5b6472', box: '#e3e8f1', hot: BLUE },
};
const TURN = 0.7;                                  // secondes : la page qui se tourne

/* ---------------------------------- outils --------------------------------- */
const clamp = (x) => Math.min(1, Math.max(0, x));
const out = (x) => 1 - Math.pow(1 - clamp(x), 4);
const inOut = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
/** Un ressort : dépasse un peu, puis se pose. */
const spring = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(2, -9 * x) * Math.cos(x * 9));
/** L'avancement d'un mouvement qui part à `at` et dure `len` secondes. */
const k = (s, at, len = 0.8) => clamp((s - at) / len);
const full = (n) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 0 }).format(Math.round(n));
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + full(Math.abs(n));
const short = (n) => new Intl.NumberFormat(locale(), { notation: 'compact', maximumSignificantDigits: 3 }).format(n);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const monthName = (m, form = 'long') => new Date(2024, m, 1).toLocaleDateString(locale(), { month: form });
const dayName = (at) => new Date(at).toLocaleDateString(locale(), { day: 'numeric', month: 'long' });

function font(g, size, weight, spacing = 0) { g.font = `${weight} ${size}px ${FONT}`; if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`; }
/** La plus grande taille qui tient dans `max`. */
function fit(g, str, max, size, weight, spacing = 0) {
  font(g, size, weight, spacing);
  const w = g.measureText(str).width;
  return w > max ? Math.floor(size * max / w) : size;
}
function cut(g, str, max, size, weight) {
  font(g, size, weight);
  if (g.measureText(str).width <= max) return str;
  let s = str;
  while (s.length > 1 && g.measureText(s + '…').width > max) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}
function wrap(g, str, max, size, weight, limit = 4) {
  font(g, size, weight);
  const lines = [''];
  for (const w of String(str).split(' ')) {
    const last = lines[lines.length - 1], next = last ? `${last} ${w}` : w;
    if (last && g.measureText(next).width > max) lines.push(w); else lines[lines.length - 1] = next;
  }
  if (lines.length > limit) lines.splice(limit - 1, lines.length, cut(g, lines.slice(limit - 1).join(' '), max, size, weight));
  return lines;
}
/** Une ligne qui monte de derrière sa ligne de base. `q` : 0 cachée, 1 posée. */
function rise(g, str, x, y, { size, weight = 700, color, align = 'left', spacing = 0, q = 1, max = W - 2 * M }) {
  if (q <= 0) return;
  size = fit(g, str, max, size, weight, spacing);
  g.save();
  if (q < 1) { g.beginPath(); g.rect(0, y - size * 1.05, W, size * 1.36); g.clip(); }
  font(g, size, weight, spacing);
  g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic';
  g.fillText(str, x, y + (1 - out(q)) * size * 1.3);
  g.restore();
}
/** Un paragraphe, ligne après ligne. Rend le y de la dernière ligne. */
function para(g, str, x, y, { size, weight = 700, color, s, at, gap = 0.09, lh = 1.18, limit = 4, max = W - 2 * M, align = 'left' }) {
  const lines = wrap(g, str, max, size, weight, limit);
  lines.forEach((l, i) => rise(g, l, x, y + i * size * lh, { size, weight, color, align, q: k(s, at + i * gap), max }));
  return y + (lines.length - 1) * size * lh;
}
const box = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); g.fillStyle = fill; g.fill(); };
/** Un dessin mis à l'échelle autour de son centre. */
function pop(g, cx, cy, q, fn, turn = 0) {
  if (q <= 0) return;
  g.save(); g.translate(cx, cy); g.rotate(turn); g.scale(q, q); fn(); g.restore();
}
function picture(g, img, x, y, w, h = w) {
  if (!img) return;
  const r = Math.min(w / img.width, h / img.height), iw = img.width * r, ih = img.height * r;
  g.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}
/** Un rond : la tête d'un joueur, ou l'initiale de son pseudo. */
function face(g, img, name, r, C) {
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = C.box; g.fill();
  if (img) { g.save(); g.clip(); picture(g, img, -r, -r, 2 * r); g.restore(); return; }
  font(g, r, 800); g.fillStyle = C.dim; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText((name || '?').charAt(0).toUpperCase(), 0, r * 0.06);
}
/** Une case d'item : l'image, et sous elle sa valeur. */
function tile(g, it, img, w, C) {
  box(g, -w / 2, -w / 2, w, w, w * 0.14, C.tile || C.box);   // sur le noir, une case claire : la moitié des limiteds sont sombres
  if (img) picture(g, img, -w * 0.43, -w * 0.43, w * 0.86);
  else {
    font(g, w * 0.12, 700); g.fillStyle = '#4a5261'; g.textAlign = 'center'; g.textBaseline = 'middle';
    wrap(g, it.name, w * 0.8, w * 0.12, 700, 3).forEach((l, i, a) => g.fillText(l, 0, (i - (a.length - 1) / 2) * w * 0.15));
  }
}
const head = (g, s, C, str) => rise(g, str, M, 300, { size: 46, weight: 700, color: C.dim, q: k(s, 0.35) });
const today = (g, s, C, at, y = 1790) => rise(g, t('Aux values d’aujourd’hui'), M, y, { size: 34, weight: 600, color: C.dim, q: k(s, at) });

/* ---------------------------------- scènes --------------------------------- */
const SCENES = {
  intro: { theme: 'blue', dur: 4.2,
    draw(g, s, d, C) {
      const y = String(d.year);
      // Les quatre chiffres montent l'un après l'autre, énormes.
      const size = fit(g, y, W - 2 * M, 460, 900, -14);
      font(g, size, 900, -14);
      let x = M - size * 0.04;
      [...y].forEach((c, i) => { rise(g, c, x, 860, { size, weight: 900, color: C.fg, spacing: -14, q: k(s, 0.25 + i * 0.09, 0.9), max: W }); font(g, size, 900, -14); x += g.measureText(c).width; });
      para(g, t('Ton année de trade'), M, 1010, { size: 92, weight: 800, color: C.fg, s, at: 0.8 });
      if (d.show && d.me.name) rise(g, `@${d.me.name}`, M, 1240, { size: 50, weight: 600, color: C.dim, q: k(s, 1.2) });
      if (d.me.created) rise(g, t('Sur Roblox depuis {y}', { y: new Date(d.me.created).getFullYear() }), M, d.show && d.me.name ? 1310 : 1240, { size: 50, weight: 600, color: C.dim, q: k(s, 1.3) });
    },
    say: (d) => `${d.year}. ${t('Ton année de trade')}` },

  trades: { theme: 'paper', dur: 5.4, when: (d) => d.trades > 0,
    draw(g, s, d, C) {
      head(g, s, C, t('Cette année, tu as terminé'));
      const n = full(d.trades * out(k(s, 0.5, 1.5))), size = fit(g, full(d.trades), W - 2 * M, 420, 900, -12);
      rise(g, n, M - size * 0.04, 660, { size, weight: 900, color: C.hot, spacing: -12, q: k(s, 0.45), max: W });
      rise(g, p(d.trades, 'trade', 'trades'), M, 790, { size: 110, weight: 800, color: C.fg, q: k(s, 0.8) });
      const top = Math.max(...d.months), bw = (W - 2 * M - 11 * 14) / 12, base = 1500, tall = 460;
      d.months.forEach((v, i) => {
        const x = M + i * (bw + 14), q = spring(k(s, 1.1 + i * 0.05, 1)), h = Math.max(12, v / top * tall) * q;
        if (q > 0) box(g, x, base - h, bw, h, 12, i === d.topMonth ? C.hot : C.box);
        rise(g, monthName(i, 'narrow'), x + bw / 2, base + 54, { size: 32, weight: i === d.topMonth ? 800 : 600, color: i === d.topMonth ? C.hot : C.dim, align: 'center', q: k(s, 1.1 + i * 0.05) });
      });
      para(g, t('Ton plus gros mois : {m}, {n} trades', { m: monthName(d.topMonth), n: full(top) }), M, 1690, { size: 54, weight: 700, color: C.fg, s, at: 2.2, limit: 2 });
    },
    say: (d) => t('{n} trades terminés', { n: full(d.trades) }) },

  account: { theme: 'ink', dur: 6, when: (d) => !!d.account,
    draw(g, s, d, C) {
      const a = d.account, up = a.end >= a.start, tone = up ? WIN : LOSS, go = inOut(k(s, 0.7, 2.4));
      head(g, s, C, t('Ton compte vaut'));
      const at = go * (a.curve.length - 1), i = Math.floor(at), c0 = a.curve[i], c1 = a.curve[Math.min(i + 1, a.curve.length - 1)];
      const v = go >= 1 ? a.end : c0.v + (c1.v - c0.v) * (at - i), size = fit(g, full(Math.max(a.end, a.top.v)), W - 2 * M, 250, 900, -8);
      rise(g, full(v), M - size * 0.04, 560, { size, weight: 900, color: C.fg, spacing: -8, q: k(s, 0.45), max: W });
      const pct = a.start ? (a.end - a.start) / a.start * 100 : 0;
      rise(g, `${signed(a.end - a.start)}  (${pct > 0 ? '+' : pct < 0 ? '−' : ''}${full(Math.abs(pct))} %)`, M, 670, { size: 64, weight: 800, color: tone, q: k(s, 2.9) });
      // La courbe se trace, le point court devant.
      const lo = Math.min(...a.curve.map(q => q.v)), hi = a.top.v, span = hi - lo || 1, t0 = a.curve[0].at, t1 = a.curve[a.curve.length - 1].at;
      const X = (q) => M + (q.at - t0) / Math.max(1, t1 - t0) * (W - 2 * M), Y = (q) => 1460 - (q.v - lo) / span * 560;
      const tip = { at: c0.at + (c1.at - c0.at) * (at - i), v: c0.v + (c1.v - c0.v) * (at - i) };
      if (go > 0) {
        g.beginPath();
        a.curve.slice(0, i + 1).forEach((q, n) => (n ? g.lineTo(X(q), Y(q)) : g.moveTo(X(q), Y(q))));
        g.lineTo(X(tip), Y(tip));
        g.strokeStyle = tone; g.lineWidth = 14; g.lineJoin = g.lineCap = 'round'; g.stroke();
        g.beginPath(); g.arc(X(tip), Y(tip), 24 + 5 * Math.sin(s * 4), 0, 7); g.fillStyle = C.fg; g.fill();
      }
      g.globalAlpha = k(s, 0.6, 0.5); box(g, M, 1530, W - 2 * M, 4, 2, C.box); g.globalAlpha = 1;
      rise(g, dayName(a.from), M, 1596, { size: 36, weight: 600, color: C.dim, q: k(s, 0.7) });
      rise(g, dayName(t1), W - M, 1596, { size: 36, weight: 600, color: C.dim, align: 'right', q: k(s, 2.9) });
      if (a.top.v > a.end) para(g, t('Ton record : {v}, le {d}', { v: full(a.top.v), d: dayName(a.top.at) }), M, 1730, { size: 50, weight: 700, color: C.fg, s, at: 3.2, limit: 2 });
      else para(g, t('Et c’est ton record de l’année.'), M, 1730, { size: 50, weight: 700, color: C.fg, s, at: 3.2, limit: 2 });
    },
    say: (d) => `${t('Ton compte vaut')} ${full(d.account.end)}. ${signed(d.account.end - d.account.start)}` },

  days: { theme: 'blue', dur: 5.4, when: (d) => d.topDay?.n > 1,
    draw(g, s, d, C) {
      head(g, s, C, t('Ta plus grosse journée'));
      para(g, dayName(d.topDay.at), M, 460, { size: 150, weight: 900, color: C.fg, s, at: 0.5, limit: 1 });
      rise(g, t('{n} trades le même jour', { n: full(d.topDay.n) }), M, 570, { size: 64, weight: 700, color: C.fg, q: k(s, 0.8) });
      // Un calendrier : une ligne par mois, un carré par jour ; plus il est plein, plus il y a eu de trades.
      const left = M + 66, cw = (W - left - M) / 31, y0 = 720, rh = 66, by = new Map(d.days.map(x => [new Date(x.at).toDateString(), x.n]));
      for (let m = 0; m < 12; m++) {
        rise(g, monthName(m, 'narrow'), M, y0 + m * rh + 27, { size: 32, weight: 700, color: C.dim, q: k(s, 0.9 + m * 0.06) });
        const n = new Date(d.year, m + 1, 0).getDate();
        for (let i = 1; i <= n; i++) {
          const q = k(s, 0.9 + m * 0.06 + i * 0.022, 0.35);
          if (q <= 0) continue;
          const date = new Date(d.year, m, i), v = by.get(date.toDateString()) || 0, hot = date.getTime() === d.topDay.at;
          const e = hot ? spring(k(s, 2.6, 0.9)) * 0.7 + out(q) : out(q), side = (cw - 5) * e;
          g.globalAlpha = v ? 0.45 + 0.55 * Math.min(1, v / Math.max(2, d.topDay.n * 0.6)) : 1;
          box(g, left + (i - 1) * cw + (cw - side) / 2, y0 + m * rh + 16 - side / 2, side, side, 6, v ? C.hot : C.box);
          g.globalAlpha = 1;
        }
      }
      if (d.streak > 1) para(g, t('Et {n} jours de trade d’affilée', { n: full(d.streak) }), M, 1660, { size: 58, weight: 700, color: C.fg, s, at: 2.9, limit: 2 });
    },
    say: (d) => `${t('Ta plus grosse journée')} : ${dayName(d.topDay.at)}, ${t('{n} trades le même jour', { n: full(d.topDay.n) })}` },

  best: { theme: 'ink', dur: 7, when: (d) => !!d.best,
    draw(g, s, d, C) {
      const b = d.best;
      head(g, s, C, t('Ton plus beau trade'));
      rise(g, d.show && b.partner?.name ? t('{d}, avec {p}', { d: dayName(b.at), p: b.partner.name }) : dayName(b.at), M, 380, { size: 56, weight: 800, color: C.fg, q: k(s, 0.55) });
      // Ce que je donne part vers la gauche une fois vu ; ce que je reçois arrive de la droite, plus grand.
      const row = (list, robux, y, w, label, at, dir) => {
        rise(g, label, M, y - w / 2 - 34, { size: 40, weight: 700, color: C.dim, q: k(s, at) });
        const all = [...list, ...(robux ? [{ robux }] : [])].slice(0, 5), gap = 20, fitW = Math.min(w, (W - 2 * M - gap * (all.length - 1)) / all.length);
        all.forEach((it, i) => {
          const q = spring(k(s, at + 0.1 + i * 0.12, 1)), cx = M + fitW / 2 + i * (fitW + gap) + (1 - q) * dir * 900;
          const leave = dir < 0 ? inOut(k(s, 3.3, 1)) : 0;
          if (q <= 0) return;
          g.globalAlpha = 1 - leave * 0.65;
          pop(g, cx, y, 1 - leave * 0.12, () => {
            if (!it.robux) return tile(g, it, d.images.get(it.img), fitW, C);
            box(g, -fitW / 2, -fitW / 2, fitW, fitW, fitW * 0.14, C.box);
            const txt = short(it.robux), z = fit(g, txt, fitW * 0.8, fitW * 0.3, 900);
            font(g, z, 900); g.fillStyle = C.fg; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(txt, 0, z * 0.2);
            font(g, fitW * 0.13, 700); g.fillStyle = C.dim; g.fillText('Robux', 0, z * 0.2 + fitW * 0.2);
          }, (1 - q) * dir * 0.3);
          g.globalAlpha = 1;
        });
      };
      row(b.give, b.giveRobux, 650, 250, t('Tu donnes'), 0.8, -1);
      row(b.get, b.getRobux, 1085, 320, t('Tu reçois'), 1.7, 1);
      const go = out(k(s, 3.5, 1.4)), size = fit(g, signed(b.net), W - 2 * M, 240, 900, -8);
      rise(g, signed(b.net * go), M - size * 0.03, 1500, { size, weight: 900, color: WIN, spacing: -8, q: k(s, 3.4), max: W });
      rise(g, t('{a} donnés, {b} reçus', { a: full(b.g), b: full(b.r) }), M, 1610, { size: 50, weight: 700, color: C.fg, q: k(s, 3.9) });
      today(g, s, C, 4.2);
    },
    say: (d) => `${t('Ton plus beau trade')} : ${signed(d.best.net)}. ${t('Tu donnes')} ${d.best.give.map(i => i.name).join(', ')}. ${t('Tu reçois')} ${d.best.get.map(i => i.name).join(', ')}` },

  star: { theme: 'paper', dur: 5, when: (d) => !!d.star,
    draw(g, s, d, C) {
      head(g, s, C, t('Ton plus gros item reçu'));
      const q = spring(k(s, 0.5, 1.2));
      pop(g, W / 2, 790 + Math.sin(s * 1.6) * 10, q, () => tile(g, d.star, d.images.get(d.star.img), 700, C), (1 - q) * -0.25);
      const y = para(g, d.star.name, M, 1320, { size: 84, weight: 900, color: C.fg, s, at: 1.1, limit: 2, lh: 1.08 });
      rise(g, full(d.star.worth * out(k(s, 1.5, 1.2))), M, y + 150, { size: 130, weight: 900, color: C.hot, spacing: -4, q: k(s, 1.45) });
      rise(g, t('Arrivé le {d}', { d: dayName(d.star.at) }), M, y + 230, { size: 46, weight: 600, color: C.dim, q: k(s, 1.8) });
      today(g, s, C, 2);
    },
    say: (d) => `${t('Ton plus gros item reçu')} : ${d.star.name}, ${full(d.star.worth)}` },

  gone: { theme: 'ink', dur: 5.2, when: (d) => !!d.gone,
    draw(g, s, d, C) {
      head(g, s, C, t('Celui que tu as laissé partir'));
      // Il glisse hors de sa case, qui reste vide.
      const q = out(k(s, 0.5, 0.8)), go = inOut(k(s, 1.6, 2.6));
      pop(g, W / 2, 790, q, () => { g.setLineDash([26, 20]); g.lineWidth = 6; g.strokeStyle = C.box; g.beginPath(); g.roundRect(-320, -320, 640, 640, 90); g.stroke(); g.setLineDash([]); });
      g.globalAlpha = 1 - go * 0.45;
      pop(g, W / 2 + go * 330, 790 - go * 40, q * (1 - go * 0.12), () => tile(g, d.gone, d.images.get(d.gone.img), 640, C), go * 0.16);
      g.globalAlpha = 1;
      const y = para(g, d.gone.name, M, 1320, { size: 84, weight: 900, color: C.fg, s, at: 1, limit: 2, lh: 1.08 });
      rise(g, t('Il vaut {v}', { v: full(d.gone.worth) }), M, y + 130, { size: 84, weight: 900, color: C.hot, q: k(s, 1.9) });
      rise(g, t('Parti le {d}', { d: dayName(d.gone.at) }), M, y + 215, { size: 46, weight: 600, color: C.dim, q: k(s, 2.2) });
      today(g, s, C, 2.4);
    },
    say: (d) => `${t('Celui que tu as laissé partir')} : ${d.gone.name}. ${t('Il vaut {v}', { v: full(d.gone.worth) })}` },

  partner: { theme: 'blue', dur: 5, when: (d) => d.top[0]?.n > 1,
    draw(g, s, d, C) {
      const [a, ...rest] = d.top, name = (x, i) => (d.show && x.name ? x.name : t('Joueur {n}', { n: i + 1 }));
      const pic = (x) => (d.show ? d.images.get(x.img) : null);
      head(g, s, C, t('Ton partenaire n° 1'));
      const q = spring(k(s, 0.5, 1.1));
      // Un anneau par trade fait ensemble, douze au plus.
      for (let i = 0; i < Math.min(12, a.n); i++) {
        const e = out(k(s, 0.9 + i * 0.07, 0.9));
        if (e <= 0) continue;
        g.globalAlpha = 0.9 - i * 0.07;
        g.beginPath(); g.arc(W / 2, 740, 262 + i * 20 * e, 0, 7); g.strokeStyle = C.box; g.lineWidth = 8; g.stroke();
      }
      g.globalAlpha = 1;
      pop(g, W / 2, 740, q, () => face(g, pic(a), name(a, 0), 250, C));
      rise(g, name(a, 0), W / 2, 1290, { size: 110, weight: 900, color: C.fg, align: 'center', q: k(s, 1) });
      rise(g, t('{n} trades ensemble', { n: full(a.n) }), W / 2, 1385, { size: 62, weight: 700, color: C.fg, align: 'center', q: k(s, 1.3) });
      rest.forEach((x, i) => {
        const cx = rest.length === 1 ? W / 2 : W / 2 + (i ? 1 : -1) * 230, at = 1.9 + i * 0.15;
        pop(g, cx, 1560, spring(k(s, at, 1)), () => face(g, pic(x), name(x, i + 1), 66, C));
        rise(g, cut(g, name(x, i + 1), 420, 40, 700), cx, 1690, { size: 40, weight: 700, color: C.fg, align: 'center', q: k(s, at + 0.1), max: 430 });
        rise(g, p(x.n, '{n} trade', '{n} trades'), cx, 1744, { size: 36, weight: 600, color: C.dim, align: 'center', q: k(s, at + 0.2) });
      });
    },
    say: (d) => `${t('Ton partenaire n° 1')} : ${d.show ? d.top[0].name : ''} ${t('{n} trades ensemble', { n: full(d.top[0].n) })}` },

  style: { theme: 'paper', dur: 5.6, when: (d) => !!d.style,
    draw(g, s, d, C) {
      head(g, s, C, t('Ton style de trade'));
      // Une roulette : les styles défilent, ralentissent, et le tien s'arrête au milieu.
      const mine = STYLES.indexOf(d.style.id), n = STYLES.length, end = n * 2 + mine, pos = end * (1 - Math.pow(1 - k(s, 0.4, 2.3), 4));
      const lh = 190, cy = 800, done = k(s, 2.5, 0.5);
      g.save(); g.beginPath(); g.rect(0, cy - 2.5 * lh, W, 5 * lh); g.clip();
      for (let i = Math.max(0, Math.floor(pos) - 3); i <= Math.ceil(pos) + 3; i++) {
        const off = i - pos, far = Math.abs(off), on = i === end;
        g.globalAlpha = k(s, 0.35, 0.4) * (on ? 1 : clamp(1 - far / 2.6) * (0.5 - 0.36 * done));
        if (g.globalAlpha <= 0) continue;
        const name = styleText(STYLES[i % n])[0], size = fit(g, name, W - 2 * M, 150, 900, -4);
        font(g, size, 900, -4); g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillStyle = on && done > 0 ? C.hot : C.fg;
        g.fillText(name, M, cy + off * lh);
      }
      g.restore();
      para(g, styleText(d.style.id, d.style.n)[1], M, 1330, { size: 62, weight: 700, color: C.fg, s, at: 2.7, limit: 4 });
    },
    say: (d) => `${t('Ton style de trade')} : ${styleText(d.style.id, d.style.n).join('. ')}` },

  final: { theme: 'blue', dur: 6,
    draw(g, s, d, C) {
      const size = 330;
      rise(g, String(d.year), M - 12, 440, { size, weight: 900, color: C.fg, spacing: -10, q: k(s, 0.3), max: W });
      rise(g, d.show && d.me.name ? `@${d.me.name}` : t('Ton année de trade'), M, 540, { size: 58, weight: 700, color: C.dim, q: k(s, 0.55), max: 560 });
      const q = spring(k(s, 0.5, 1.2)), img = d.show ? d.images.get(d.me.img) : null;
      if (img && q > 0) { g.save(); g.beginPath(); g.rect(0, 0, W, 1000); g.clip(); picture(g, img, 440 + (1 - q) * 500, 330, 700); g.restore(); }
      if (d.style) {
        rise(g, t('Ton style de trade'), M, 800, { size: 36, weight: 600, color: C.dim, q: k(s, 0.8), max: 400 });
        para(g, styleText(d.style.id)[0], M, 880, { size: 68, weight: 900, color: C.fg, s, at: 0.85, limit: 2, lh: 1.05, max: 430 });
      }
      const a = d.account, cells = [
        [t('Trades'), full(d.trades)],
        a && [t('Value du compte'), short(a.end)],
        a && [t('Sur l’année'), (a.end >= a.start ? '+' : '−') + short(Math.abs(a.end - a.start))],
        d.best && [t('Plus beau trade'), '+' + short(d.best.net)],
        d.winRate != null && d.sure >= 5 && [t('Trades gagnants'), `${d.winRate} %`],
        [t('Partenaires'), full(d.partners)],
        d.items > 0 && !d.partial && [t('Items échangés'), full(d.items)],
      ].filter(Boolean).slice(0, 6);
      const cols = 2, gap = 20, cw = (W - 2 * M - gap) / cols, ch = 214;
      cells.forEach(([label, v], i) => {
        const e = out(k(s, 0.9 + i * 0.1, 0.8)), x = M + (i % cols) * (cw + gap), y = 1010 + Math.floor(i / cols) * (ch + gap) + (1 - e) * 140;
        if (e <= 0) return;
        g.globalAlpha = e;
        box(g, x, y, cw, ch, 32, C.box);
        const z = fit(g, v, cw - 72, 96, 900, -3);
        font(g, z, 900, -3); g.fillStyle = C.fg; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(v, x + 34, y + 118);
        font(g, 34, 600); g.fillStyle = C.dim; g.fillText(cut(g, label, cw - 68, 34, 600), x + 36, y + 174);
        g.globalAlpha = 1;
      });
      if (d.logo) { g.globalAlpha = k(s, 1.6, 0.5); g.drawImage(d.logo, M, 1746, 68, 68); g.globalAlpha = 1; }
      rise(g, t('Fait avec RoNote'), M + 90, 1794, { size: 42, weight: 700, color: C.fg, q: k(s, 1.6) });
    },
    say: (d) => t('Ton année de trade, en résumé. {n} trades.', { n: full(d.trades) }) },
};

/** Le nom d'un style et la phrase qui dit pourquoi, chiffre à l'appui. */
export function styleText(id, n = 0) {
  n = full(n);
  return {
    sniper: () => [t('Le Sniper'), t('{n} % de tes trades sont gagnants. Tu ne tires pas souvent à côté.', { n })],
    upgrader: () => [t('L’Upgrader'), t('Dans {n} % de tes trades, tu donnes plus d’items que tu n’en reçois.', { n })],
    downgrader: () => [t('Le Downgrader'), t('Dans {n} % de tes trades, tu reçois plus d’items que tu n’en donnes.', { n })],
    marathon: () => [t('Le Marathonien'), t('{n} trades en un an. Tu ne t’arrêtes jamais.', { n })],
    loyal: () => [t('Le Fidèle'), t('{n} trades avec la même personne. Pourquoi changer ?', { n })],
    explorer: () => [t('L’Explorateur'), t('{n} partenaires différents. Presque jamais deux fois le même.', { n })],
    patient: () => [t('Le Patient'), t('Peu de trades, mais bien choisis.')],
    balanced: () => [t('L’Équilibriste'), t('Un peu de tout, sans excès : {n} trades.', { n })],
  }[id]();
}

const ORDER = ['intro', 'trades', 'account', 'days', 'best', 'star', 'gone', 'partner', 'style', 'final'];
/** Les scènes de cette année-là, avec leur départ (secondes). Une scène sans données n'existe pas. */
export function playlist(d) {
  let at = 0, last = '';
  return ORDER.filter(id => !SCENES[id].when || SCENES[id].when(d)).map((id) => {
    const sc = SCENES[id], one = { id, at, dur: sc.dur };
    // Deux scènes de suite du même fond (celle du milieu manque) : la page tournée ne se verrait pas.
    one.theme = sc.theme === last ? (last === 'ink' ? 'paper' : 'ink') : sc.theme;
    last = one.theme; at += sc.dur;
    return one;
  });
}
export const total = (list) => list[list.length - 1].at + list[list.length - 1].dur;
export const sayScene = (one, d) => SCENES[one.id].say(d);

function paint(g, one, s, d) {
  const C = THEMES[one.theme];
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  g.save(); SCENES[one.id].draw(g, s, d, C); g.restore();
}

/** L'image de la scène `i` à sa seconde `s`, sur une toile de n'importe quelle taille en 9:16. */
export function render(canvas, list, i, s, d, still = false) {
  const g = canvas.getContext('2d', { alpha: false }), z = canvas.width / W;
  g.setTransform(z, 0, 0, z, 0, 0);
  if (still) return paint(g, list[i], 99, d);
  if (i > 0 && s < TURN) {
    // La page suivante entre par la droite, son trait de reliure devant, et pousse un peu l'ancienne.
    const q = inOut(s / TURN), x = W * (1 - q);
    g.save(); g.translate(-W * 0.28 * q, 0); paint(g, list[i - 1], 99, d); g.restore();
    g.save(); g.translate(x, 0); g.beginPath(); g.rect(0, 0, W, H); g.clip(); paint(g, list[i], s, d); g.restore();
    const C = THEMES[list[i].theme];
    g.fillStyle = C.fg; g.fillRect(x - 46, 0, 46, H);
    g.fillStyle = C.bg; g.fillRect(x - 22, 0, 22, H);
    return undefined;
  }
  return paint(g, list[i], s, d);
}
