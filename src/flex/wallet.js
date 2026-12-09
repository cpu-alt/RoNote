/**
 * ==========================================================================
 *  LA CARTE DU PORTEFEUILLE : SES CHIFFRES
 * --------------------------------------------------------------------------
 *  Partagé par le popup (graphique du Portefeuille) et le Studio Flex (carte
 *  Portfolio Flex) : les deux lisent les mêmes périodes, les mêmes courbes et
 *  le même calcul, ils ne peuvent pas afficher deux chiffres différents.
 *
 *  La période et les courbes choisies vivent dans localStorage (`ronote:wallet`),
 *  commun à toutes les pages de l'extension : le Studio suit en direct ce
 *  qu'on change dans le popup (événement `storage`), et inversement.
 * ==========================================================================
 */
import { t, locale } from '../common/i18n.js';
import { fmtNum, fmtFull, fmtPct, fmtDate } from '../common/utils.js';
import { downsample, chartModel, smoothPath, orderedSeries } from '../popup/chart.js';
import { FLEX_PLOT } from './cards.js';

export const RANGES = [
  { key: '1w', label: '1s', days: 7 },
  { key: '1m', label: '1m', days: 30 },
  { key: '3m', label: '3m', days: 90 },
  { key: '6m', label: '6m', days: 182 },
  { key: '1y', label: '1a', days: 365 },
  { key: 'all', label: 'Tout', days: 0 }
];

/** Les courbes du compte, dans l'ordre où elles s'empilent. */
export const WALLET_SERIES = {
  v: { label: 'Value', color: '#4d9fff', money: true },
  r: { label: 'RAP', color: '#2fd070', money: true },
  n: { label: 'Collectibles', color: '#c792ea', money: false }
};
export const HERO_LABEL = { v: 'Value du compte', r: 'RAP du compte', n: 'Nombre de collectibles' };
/** La période du graphique, en toutes lettres, pour la carte. */
export const RANGE_LONG = { '1w': '7 jours', '1m': '1 mois', '3m': '3 mois', '6m': '6 mois', '1y': '1 an', all: 'depuis le début' };

/** Les préférences du Portefeuille communes au popup et au Studio. */
export const WALLET_KEY = 'ronote:wallet';
export function walletPrefs() {
  const out = { range: '1m', series: ['v'] };
  try {
    const saved = JSON.parse(localStorage.getItem(WALLET_KEY) || '{}');
    if (RANGES.some(r => r.key === saved.range)) out.range = saved.range;
    if (Array.isArray(saved.series)) out.series = saved.series;
    else if (saved.metric === 'r') out.series = ['r'];   // préférence d'avant les courbes superposables
  } catch { /* valeurs par défaut */ }
  out.series = orderedSeries(out.series, WALLET_SERIES);
  return out;
}
/** Change une préférence sans toucher aux autres (vue, tri, filtre du popup). */
export function saveWalletPref(key, value) {
  try {
    const saved = JSON.parse(localStorage.getItem(WALLET_KEY) || '{}');
    localStorage.setItem(WALLET_KEY, JSON.stringify({ ...saved, [key]: value }));
  } catch { /* stockage bloqué */ }
}

/**
 * Le début d'une période, compté comme le graphique de Rolimon's (Highcharts) :
 * à rebours depuis SON dernier point, en mois du calendrier (UTC). « 1m » du
 * 24 septembre part donc du 24 août, pas de « 30 jours avant maintenant » :
 * sinon la variation ne tombait pas sur celle du site.
 */
export function rangeStart(portfolio, key) {
  const pts = portfolio || [];
  const max = pts.length ? pts[pts.length - 1].at : Date.now();
  const d = new Date(max);
  switch (key) {
    case '1w': return max - 7 * 864e5;
    case '1m': d.setUTCMonth(d.getUTCMonth() - 1); return d.getTime();
    case '3m': d.setUTCMonth(d.getUTCMonth() - 3); return d.getTime();
    case '6m': d.setUTCMonth(d.getUTCMonth() - 6); return d.getTime();
    case '1y': d.setUTCFullYear(d.getUTCFullYear() - 1); return d.getTime();
    default: return 0;
  }
}

/**
 * La carte Portfolio Flex : le graphique Rolimon's du Portefeuille, et rien
 * d'autre. Chiffres et courbes viennent de la courbe que publie Rolimon's (une
 * mesure par jour), sur la période et avec les courbes choisies. Le tracé est
 * celui du graphique (même modèle, même lissage), ramené à la zone de la carte.
 *
 * @param portfolio  [{ at, v, r, n }] (storage `portfolio`)
 * @param state      storage `state` (pour le rang)
 */
export function walletFlexData(portfolio, state, { range: rangeKey, series }, anon = false) {
  const st = state || {};
  const roli = (portfolio || []).filter(p => p.v > 0).sort((a, b) => a.at - b.at);
  const range = RANGES.find(r => r.key === rangeKey) || RANGES[1];
  const since = rangeStart(portfolio, range.key);
  const inRange = roli.filter(p => p.at >= since);
  const pts = downsample(inRange.length >= 2 ? inRange : roli.slice(-2));
  const keys = series;
  const primary = keys[0];
  const last = roli[roli.length - 1] || {};
  const head = pts[0] || last;
  const now = last[primary] || 0;
  const delta = now - (head[primary] || now);
  const pct = head[primary] ? delta / head[primary] * 100 : 0;
  const rank = st.portfolioRank || 0;
  const tile = { v: [t('Value'), last.v], r: [t('RAP'), last.r], rank: [t('Rang'), rank, '#'], n: [t('Objets'), last.n] };
  // Carte anonyme : chaque chiffre devient sa variation sur la période, et le rang disparaît.
  const change = (k) => {
    const a = head[k], b = last[k];
    return a ? fmtPct((b - a) / a * 100) : 'N/A';
  };
  const tiles = anon
    ? [[t('Value'), change('v')], [t('RAP'), change('r')], [t('Objets'), last.n]]
    : (primary === 'v' ? ['r', 'rank', 'n'] : primary === 'r' ? ['v', 'rank', 'n'] : ['v', 'r', 'rank']).map(k => tile[k]);

  let chart = null;
  if (pts.length >= 2) {
    const m = chartModel(pts, keys, WALLET_SERIES);
    const { x, y, w, h } = FLEX_PLOT;
    const xy = (i, v) => [x + m.xs[i] * w, y + (1 - (v - m.min) / m.span) * h];
    const max = m.min + m.span;
    // Anonyme : les repères du graphique parlent en % depuis le début de la période.
    const base = m.lines[0].base;
    const label = (v) => m.percent ? fmtPct(v) : anon && WALLET_SERIES[primary].money ? fmtPct(base ? (v - base) / base * 100 : 0) : WALLET_SERIES[primary].money ? fmtNum(v) : fmtFull(v);
    // Plus haut et plus bas de la première courbe, sauf aux deux bouts (le départ et « maintenant » ont leur repère).
    const vals = m.lines[0].vals, n = vals.length;
    let hi = 0, lo = 0;
    vals.forEach((v, i) => { if (v > vals[hi]) hi = i; if (v < vals[lo]) lo = i; });
    // Les repères posés sur la courbe disent le montant exact : « 1.8M » au départ comme à l'arrivée ne disait rien.
    const exact = (v) => (!m.percent && !anon && WALLET_SERIES[primary].money ? new Intl.NumberFormat(locale()).format(Math.round(v)) : label(v));
    const mark = (i) => (i > 0 && i < n - 1 && vals[hi] !== vals[lo])
      ? { x: xy(i, vals[i])[0], y: xy(i, vals[i])[1], text: exact(vals[i]), at: pts[i].at } : null;
    chart = {
      lines: m.lines.map(l => {
        const pts2 = l.vals.map((v, i) => xy(i, v));
        const end = pts[n - 1][l.key] || 0;
        return { color: WALLET_SERIES[l.key].color, label: t(WALLET_SERIES[l.key].label), path: smoothPath(pts2), end: pts2[n - 1], start: pts2[0],
          pct: l.base ? (end - l.base) / l.base * 100 : 0 };
      }),
      top: label(max), bottom: label(m.min),
      base: { y: xy(0, vals[0])[1], text: exact(vals[0]) },
      now: { y: xy(n - 1, vals[n - 1])[1], text: exact(vals[n - 1]) },
      hi: mark(hi), lo: mark(lo),
      t0: pts[0].at, t1: pts[n - 1].at,
      from: fmtDate(pts[0].at), to: fmtDate(pts[n - 1].at),
      box: FLEX_PLOT
    };
  }
  return {
    label: t(HERO_LABEL[primary]),
    value: now,
    anon,
    asOf: last.at || null,
    change: pts.length >= 2 ? { d: delta, pct, label: t(RANGE_LONG[range.key] || '30 jours'), all: range.key === 'all' } : null,
    chart, tiles
  };
}
