/**
 * MON ANNÉE : LES SCÈNES
 *
 * Chaque scène est un bout de page plein écran, animé en CSS : `--d` est le départ de chaque mouvement, et l'état final
 * est l'état normal, donc sans animation (mouvements réduits) tout est déjà en place. Deux studios, blanc et graphite,
 * et les items posés dedans comme des produits. Tailles en `--u` : 160 × 90 en large, 60 × 104 en hauteur (wrapped.css).
 */
import { t, p, locale } from '../common/i18n.js';
import { ic } from '../common/icons.js';
import { escapeHtml as esc } from '../common/utils.js';
import { STYLES } from './styles.js';

/* ---------------------------------- mots et nombres --------------------------------- */
const nf = (o) => new Intl.NumberFormat(locale(), o);
export const full = (n) => nf({ maximumFractionDigits: 0 }).format(Math.round(n));
export const short = (n) => (n < 1e4 ? full(n) : nf({ notation: 'compact', maximumSignificantDigits: 3 }).format(n));
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + full(Math.abs(n));
const monthName = (m, form = 'long') => new Date(2024, m, 1).toLocaleDateString(locale(), { month: form });
const dayName = (at) => new Date(at).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }).replace(/^1 (?=\D)/, locale().startsWith('fr') ? '1er ' : '1 ');
const weekName = (d) => new Date(2024, 0, 7 + d).toLocaleDateString(locale(), { weekday: 'long' });   // le 7 janvier 2024 est un dimanche
const hourName = (h) => new Date(2024, 0, 1, h).toLocaleTimeString(locale(), { hour: 'numeric' });
/** Une durée, à l'unité qui parle : 12 min, 5 h, 3 jours. */
export function lasting(ms) {
  const min = Math.max(1, Math.round(ms / 6e4));
  if (min < 60) return t('{n} min', { n: min });
  if (min < 60 * 48) return t('{n} h', { n: Math.round(min / 60) });
  return t('{n} jours', { n: full(min / 1440) });
}
/** Le pseudo d'un joueur, ou « Joueur 1 » quand ils sont cachés. */
const who = (d, x, i) => esc(d.show && x?.name ? x.name : t('Joueur {n}', { n: i + 1 }));

/* ---------------------------------- composants --------------------------------- */
/** Une ligne qui se lève mot après mot, chacun de derrière son bord. Avec des balises dedans, elle monte d'un bloc. */
const line = (html, d, cls = '', tag = 'p') => `<${tag} class="ln ${cls}">${(html.includes('<') ? [html] : html.split(' '))
  .map((w, i) => `<span class="w"><span style="--d:${(Number(d) + Math.min(i, 12) * 0.045).toFixed(3)}s">${w}</span></span>`).join(' ')}</${tag}>`;
/** Un nombre dont chaque chiffre roule jusqu'à sa place. */
export function roll(text, d, cls = '') {
  let k = 0;
  const body = [...String(text)].map((c) => (/\d/.test(c)
    ? `<span class="dg"><b>${c}</b><span style="--v:${10 + Number(c)};--d:${(d + k++ * 0.07).toFixed(2)}s">${'01234567890123456789'.split('').map(x => `<i>${x}</i>`).join('')}</span></span>`
    : `<span class="sp" style="--d:${(d + k * 0.07).toFixed(2)}s">${/\s/.test(c) ? '&nbsp;' : esc(c)}</span>`)).join('');
  return `<div class="roll ${cls}" style="--len:${String(text).length}"><span aria-hidden="true">${body}</span><span class="sr">${esc(String(text))}</span></div>`;
}
/** Un item posé dans le studio, avec son ombre au sol. */
const product = (it, d, size, cls = '', n = 1) => `<div class="pr ${cls}" style="--s:${size};--d:${d}s">${n > 1 ? `<em class="xn">×${n}</em>` : ''}
  ${it.img ? `<img src="${esc(it.img)}" alt="${esc(it.name)}" draggable="false">` : `<b class="noimg">${esc(it.name)}</b>`}<i class="sh"></i></div>`;
const head = (html, d = 0.25) => line(html, d, 'hd', 'h2');
const foot = (html, d) => `<p class="ft" style="--d:${d}s">${html}</p>`;
/** Ce qui vient des détails : aux values du jour, et sur ce qui est déjà lu. */
const basisText = (d) => [t('Aux values d’aujourd’hui'), d.read < d.trades ? t('sur tes {n} derniers trades lus', { n: full(d.read) }) : ''].filter(Boolean).join(' · ');
const basis = (d, at) => foot(basisText(d), at);
const face = (d, x, i) => `<span class="fc">${d.show && x.img ? `<img src="${esc(x.img)}" alt="" draggable="false">` : `<b>${d.show && x.name ? esc([...x.name][0]) : i + 1}</b>`}</span>`;

/** Les mêmes items ensemble, les plus chers d'abord ; au-delà de quatre, le reste est compté. */
function stacks(items, robux, price) {
  const by = new Map();
  for (const it of items) { const e = by.get(it.key); if (e) e.n++; else by.set(it.key, { ...it, n: 1, price: price(it) }); }
  const all = [...by.values()].sort((a, b) => b.price * b.n - a.price * a.n);
  if (robux) all.push({ robux });
  return all.length > 4 ? { shown: all.slice(0, 3), more: all.slice(3).reduce((s, x) => s + (x.n || 1), 0) } : { shown: all, more: 0 };
}
/**
 * Un trade, dans l'ordre où il se lit : ce que tu donnes, son total ; ce que tu reçois, son total ; l'écart.
 * Les deux barres ont la même échelle : la différence se voit avant de se lire.
 */
function tradeScene(d, x, title, total = false) {
  const price = (it) => (x.dated ? it.day : it.worth), up = x.net >= 0, max = Math.max(x.g, x.r) || 1, T = { l: 0.6, r: 1.7, end: 3.1 };
  const side = (items, robux, dir) => {
    const { shown, more } = stacks(items, robux, price), at = T[dir], k = shown.length + (more ? 1 : 0);
    return `<div class="sd ${dir}" style="--n:${k}"><p class="lb" style="--d:${at}s">${dir === 'l' ? t('Tu donnes') : t('Tu reçois')}</p><div class="rw">${shown.map((it, i) => (it.robux
      ? `<div class="cell"><div class="pr rbx" style="--d:${(at + 0.12 + i * 0.12).toFixed(2)}s"><b>${short(it.robux)}</b><small>Robux</small></div></div>`
      : `<div class="cell">${product(it, (at + 0.12 + i * 0.12).toFixed(2), 0, '', it.n)}<p class="nm" style="--d:${(at + 0.5 + i * 0.12).toFixed(2)}s"><b>${full(it.price)}</b>${esc(it.name)}</p></div>`)).join('')}${more ? `<div class="cell more" style="--d:${at + 0.6}s"><b>+${more}</b></div>` : ''}</div></div>`;
  };
  const bar = (label, v, dir) => `<div class="bl ${dir}" style="--d:${T[dir] + 0.7}s;--v:${(v / max).toFixed(4)};--k:${(dir === 'r' && up ? x.g / max : v / max).toFixed(4)}"><span>${label}</span><i></i><b>${full(v)}</b></div>`;
  return `${head(title)}${line(d.show && x.partner?.name ? t('{d}, avec {p}', { d: dayName(x.at), p: esc(x.partner.name) }) : dayName(x.at), 0.4, 'sb')}
    <div class="tr">${side(x.give, x.giveRobux, 'l')}<span class="vs" style="--d:1.4s"></span>${side(x.get, x.getRobux, 'r')}</div>
    <div class="bot"><div class="bls">${bar(t('Donné'), x.g, 'l')}${bar(t('Reçu'), x.r, 'r')}</div>
      <div class="dl ${total ? '' : up ? 'win' : 'loss'}">${roll(total ? full(x.g + x.r) : signed(x.net), T.end)}${line(total ? t('de value sur la table') : `${up ? '+' : '−'}${full(Math.abs(x.pct))} %`, T.end + 0.9, 'sb')}</div></div>
    ${foot(x.dated ? [t('Aux values du jour du trade'), Math.abs(x.now - x.net) > max * 0.02 && !total ? t('aujourd’hui, ce serait {v}', { v: signed(x.now) }) : ''].filter(Boolean).join(' · ') : basisText(d), T.end + 1.2)}`;
}

/* ---------------------------------- les scènes --------------------------------- */
// `quick` : la liste des trades suffit, pas besoin de leurs détails.
const SCENES = {
  intro: { dur: 5.5, quick: true,
    html: (d) => `<div class="big-year" aria-hidden="true">${[...String(d.year)].map((c, i) => `<span style="--d:${0.1 + i * 0.09}s">${c}</span>`).join('')}</div>
      <div class="av" data-avatar style="--d:.55s"></div>
      <div class="cap">${line(t('Ton année de trade'), 1, 'xl', 'h1')}${line([d.show && d.me.name ? '@' + esc(d.me.name) : '', d.me.created ? t('sur Roblox depuis {y}', { y: new Date(d.me.created).getFullYear() }) : ''].filter(Boolean).join(', '), 1.2, 'sb')}</div>`,
    say: (d) => `${d.year}. ${t('Ton année de trade')}` },

  trades: { dur: 6.5, quick: true, when: (d) => d.trades > 0,
    html(d) {
      const top = Math.max(...d.months), span = (Math.min(Date.now(), new Date(d.year + 1, 0, 1).getTime()) - new Date(d.year, 0, 1).getTime()) / d.trades;
      return `${head(t('Cette année, tu as terminé'))}
        <div class="duo">${roll(full(d.trades), 0.5, 'huge')}<div class="side-tx">${line(p(d.trades, 'trade', 'trades'), 1, 'xl')}${d.trades > 11 ? line(t('En moyenne, {x} entre deux trades.', { x: lasting(span) }), 1.3, 'sb') : ''}</div></div>
        <div class="mo">${d.months.map((v, i) => `<div class="${i === d.topMonth ? 'hot' : ''}" style="--h:${(v / top).toFixed(3)};--d:${(1.4 + i * 0.05).toFixed(2)}s" data-tip="${esc(monthName(i))} : ${esc(p(v, '{n} trade', '{n} trades').replace('{n}', full(v)))}"><b>${v || ''}</b><i></i><span>${monthName(i, 'short')}</span></div>`).join('')}</div>`;
    },
    say: (d) => t('{n} trades terminés', { n: full(d.trades) }) },

  days: { dur: 7, quick: true, when: (d) => d.topDay?.n > 1,
    html(d) {
      const by = new Map(d.days.map(x => [new Date(x.at).toDateString(), x.n])), first = new Date(d.year, 0, 1), shift = (first.getDay() + 6) % 7;
      const cells = [];
      for (let i = 0; new Date(d.year, 0, 1 + i).getFullYear() === d.year; i++) {
        const day = new Date(d.year, 0, 1 + i), n = by.get(day.toDateString()) || 0, k = i + shift, col = Math.floor(k / 7);
        cells.push(`<i class="${day.getTime() === d.topDay.at ? 'hot' : ''}" style="--c:${col + 1};--r:${k % 7 + 1};--l:${n ? Math.min(4, Math.ceil(n / d.topDay.n * 4)) : 0};--d:${(0.9 + col * 0.022 + (k % 7) * 0.012).toFixed(3)}s"${n ? ` data-tip="${esc(dayName(day.getTime()))} : ${esc(p(n, '{n} trade', '{n} trades').replace('{n}', full(n)))}"` : ''}></i>`);
      }
      return `${head(t('Ta plus grosse journée'))}${line(dayName(d.topDay.at), 0.4, 'xxl')}${line(t('{n} trades le même jour', { n: full(d.topDay.n) }), 0.6, 'sb')}
        <div class="cal">${cells.join('')}</div>
        <div class="fx">${d.streak > 1 ? `<div style="--d:2.4s"><b>${full(d.streak)}</b>${t('jours de trade d’affilée')}</div>` : ''}<div style="--d:2.55s"><b>${full(d.days.length)}</b>${t('jours où tu as tradé')}</div>${d.pause > 1 ? `<div style="--d:2.7s"><b>${full(d.pause)}</b>${t('jours sans un seul trade, ta plus longue pause')}</div>` : ''}</div>`;
    },
    say: (d) => `${t('Ta plus grosse journée')} : ${dayName(d.topDay.at)}, ${t('{n} trades le même jour', { n: full(d.topDay.n) })}` },

  clock: { dur: 6, quick: true, when: (d) => d.trades >= 10,
    html(d) {
      const top = Math.max(...d.hours), h = d.hours.indexOf(top), w = d.week.indexOf(Math.max(...d.week)), night = d.hours.slice(0, 6).reduce((a, b) => a + b, 0);
      const mood = h < 6 ? t('Dormir, c’est pour les autres.') : h < 12 ? t('Les trades d’abord, le petit-déjeuner ensuite.') : h < 18 ? t('En plein après-midi, l’air de rien.') : t('La journée finit, le marché s’ouvre.');
      return `<div class="two"><div class="ck"><svg viewBox="-100 -100 200 200" aria-hidden="true">${d.hours.map((v, i) => `<g transform="rotate(${i * 15})"><rect class="${i === h ? 'hot' : ''}" x="-4.5" y="${(-46 - 48 * v / top).toFixed(1)}" width="9" height="${(6 + 48 * v / top).toFixed(1)}" rx="4.5" style="--d:${(0.4 + i * 0.035).toFixed(2)}s;--t:${(0.7 + ((i - h + 23) % 24) * 0.045).toFixed(3)}s"/></g>`).join('')}</svg><b style="--d:1.7s">${hourName(h)}</b></div>
        <div class="tx">${head(t('Ton heure de pointe'))}${line(mood, 0.9, 'lg')}${line(t('Ton jour préféré : {j}.', { j: weekName(w) }), 1.5, 'sb')}${night > 1 ? line(t('{n} trades entre minuit et 6 h.', { n: full(night) }), 1.7, 'sb') : ''}</div></div>`;
    },
    say: (d) => `${t('Ton heure de pointe')} : ${hourName(d.hours.indexOf(Math.max(...d.hours)))}` },

  robux: { dur: 7.5, quick: true, when: (d) => !!d.robux,
    html(d) {
      const r = d.robux, label = { buy: t('Achats sur Roblox'), trade: t('Dans les trades'), ads: t('Publicités'), group: t('Groupes'), bought: t('Robux achetés'), sale: t('Ventes'), premium: t('Abonnement'), affiliate: t('Commissions') };
      const col = (title, n, rows, at) => { const top = Math.max(1, ...rows.map(x => x[1])); return `<div class="rb">${line(title, at, 'sb')}${roll(full(n), at + 0.15, 'mid')}
        ${rows.map(([k, v], i) => `<div class="br" style="--w:${(v / top).toFixed(3)};--d:${(at + 0.9 + i * 0.12).toFixed(2)}s"><span>${label[k]}</span><b>${full(v)}</b><i></i></div>`).join('')}</div>`; };
      return `${head(t('Tes Robux sur les douze derniers mois'))}<div class="rbs">${col(t('Robux dépensés'), r.spent, r.out, 0.5)}${col(t('Robux reçus'), r.earned, r.inn, 0.9)}</div>
        ${r.like ? `<div class="lk" style="--d:2.6s">${r.like.img ? `<img src="${esc(r.like.img)}" alt="" draggable="false">` : ''}<p>${t('Avec ce que tu as dépensé, tu avais {n} × {item}.', { n: full(r.like.n), item: esc(r.like.name) })}</p></div>` : ''}`;
    },
    say: (d) => `${t('Robux dépensés')} : ${full(d.robux.spent)}. ${t('Robux reçus')} : ${full(d.robux.earned)}` },

  account: { dur: 6.5, quick: true, when: (d) => !!d.account,
    html(d) {
      const a = d.account, lo = Math.min(...a.curve.map(q => q.v)), span = a.top.v - lo || 1, t0 = a.curve[0].at, w = Math.max(1, a.curve[a.curve.length - 1].at - t0);
      const X = (q) => (q.at - t0) / w * 100, Y = (q) => 96 - (q.v - lo) / span * 88, up = a.end >= a.start, pct = a.start ? (a.end - a.start) / a.start * 100 : 0;
      // Le point et le trait avancent ensemble : la même course, découpée en images clés.
      const at = (x) => { const i = Math.max(1, a.curve.findIndex(q => X(q) >= x)), A = a.curve[i - 1], B = a.curve[i] || A, k = X(B) > X(A) ? (x - X(A)) / (X(B) - X(A)) : 0; return Y(A) + (Y(B) - Y(A)) * Math.min(1, k); };
      const run = Array.from({ length: 49 }, (_, i) => { const p = i / 48, e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p); return [p * 100, e * 100]; });
      const keys = `@keyframes ride{${run.map(([p, x]) => `${p.toFixed(2)}%{left:${x.toFixed(2)}%;top:${at(x).toFixed(2)}%}`).join('')}}@keyframes trace{${run.map(([p, x]) => `${p.toFixed(2)}%{clip-path:inset(-20% ${(100 - x).toFixed(2)}% -20% 0)}`).join('')}}`;
      const path = a.curve.map((q, i) => `${i ? 'L' : 'M'}${X(q).toFixed(2)} ${Y(q).toFixed(2)}`).join('');
      return `${head(t('Ton compte vaut'))}${roll(full(a.end), 0.4, 'huge')}
        ${line(`<b class="${up ? 'win' : 'loss'}">${signed(a.end - a.start)} (${pct > 0 ? '+' : pct < 0 ? '−' : ''}${full(Math.abs(pct))} %)</b> ${t('depuis le {d}', { d: dayName(a.from) })}`, 1.2, 'sb')}
        <div class="cv ${up ? 'win' : 'loss'}"><style>${keys}</style><i class="dot" style="left:100%;top:${Y(a.curve[a.curve.length - 1]).toFixed(2)}%"></i><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${path}"/></svg>
          <span class="pk${X(a.top) > 70 ? ' e' : ''}" style="left:${X(a.top).toFixed(2)}%;top:${Y(a.top).toFixed(2)}%;--d:3s"><i></i><b>${t('Record : {v}, le {d}', { v: full(a.top.v), d: dayName(a.top.at) })}</b></span></div>`;
    },
    say: (d) => `${t('Ton compte vaut')} ${full(d.account.end)}. ${signed(d.account.end - d.account.start)}` },

  partner: { dur: 6, quick: true, when: (d) => d.top[0]?.n > 1,
    html: (d) => `${head(t('Ton partenaire n° 1'))}<div class="pod">${d.top.map((x, i) => `<div class="pp p${i + 1}" style="--d:${[0.4, 1.3, 1.5][i]}s">${face(d, x, i)}<b>${who(d, x, i)}</b><span>${p(x.n, '{n} trade', '{n} trades').replace('{n}', full(x.n))}</span></div>`).join('')}</div>
      ${d.partners > d.top.length + 1 ? line(t('Et {n} autres joueurs sur ton chemin.', { n: full(d.partners - d.top.length) }), 2.2, 'sb mid-tx') : ''}`,
    say: (d) => `${t('Ton partenaire n° 1')} : ${d.show ? d.top[0].name : ''} ${t('{n} trades ensemble', { n: full(d.top[0].n) })}` },

  best: { dur: 9.5, when: (d) => !!d.best, html: (d) => tradeScene(d, d.best, t('Ton plus beau trade')),
    say: (d) => `${t('Ton plus beau trade')} : ${signed(d.best.net)}. ${t('Tu donnes')} ${d.best.give.map(i => i.name).join(', ')}. ${t('Tu reçois')} ${d.best.get.map(i => i.name).join(', ')}` },

  star: { dur: 6, when: (d) => !!d.star,
    html: (d) => `<div class="two rev">${product(d.star, 0.35, 58, 'hero')}<div class="tx">${head(t('Ton plus gros item reçu'))}${line(esc(d.star.name), 0.7, 'xl')}${roll(full(d.star.worth), 1, 'mid blue')}${line(t('Arrivé le {d}', { d: dayName(d.star.at) }), 1.6, 'sb')}</div></div>${basis(d, 2)}`,
    say: (d) => `${t('Ton plus gros item reçu')} : ${d.star.name}, ${full(d.star.worth)}` },

  huge: { dur: 9, when: (d) => !!d.huge && d.huge.id !== d.best?.id && d.huge.id !== d.worst?.id, html: (d) => tradeScene(d, d.huge, t('Ton plus gros trade'), true),
    say: (d) => `${t('Ton plus gros trade')} : ${full(d.huge.g + d.huge.r)}` },

  gone: { dur: 6.5, when: (d) => !!d.gone,
    html: (d) => `<div class="two rev">${product(d.gone, 0.3, 58, 'hero leaving')}<div class="tx">${head(t('Celui que tu as laissé partir'))}${line(esc(d.gone.name), 0.7, 'xl')}${line(t('Parti le {d}', { d: dayName(d.gone.at) }), 1, 'sb')}${line(t('Il vaut {v}', { v: full(d.gone.worth) }), 2.4, 'lg')}</div></div>${basis(d, 2.8)}`,
    say: (d) => `${t('Celui que tu as laissé partir')} : ${d.gone.name}. ${t('Il vaut {v}', { v: full(d.gone.worth) })}` },

  habits: { dur: 7, when: (d) => !!(d.regular || d.flash),
    html: (d) => `<div class="hb">${d.regular ? `<div>${product(d.regular.item, 0.3, 30)}${head(t('L’habitué'), 0.6)}${line(esc(d.regular.item.name), 0.75, 'lg')}${line(t('Passé {n} fois entre tes mains.', { n: full(d.regular.n) }), 0.95, 'sb')}</div>` : ''}
      ${d.flash ? `<div>${product(d.flash.item, 1.5, 30, 'dash')}${head(t('Le plus pressé'), 1.8)}${line(esc(d.flash.item.name), 1.95, 'lg')}${line(t('Reçu, puis reparti {x} plus tard.', { x: lasting(d.flash.ms) }), 2.15, 'sb')}</div>` : ''}</div>`,
    say: (d) => [d.regular && `${t('L’habitué')} : ${d.regular.item.name}`, d.flash && `${t('Le plus pressé')} : ${d.flash.item.name}, ${lasting(d.flash.ms)}`].filter(Boolean).join('. ') },

  worst: { dur: 9, when: (d) => !!d.worst, html: (d) => tradeScene(d, d.worst, t('Celui dont on ne parle pas')),
    say: (d) => `${t('Celui dont on ne parle pas')} : ${signed(d.worst.net)}` },

  facts: { dur: 9, when: (d) => facts(d).length >= 3,
    html: (d) => `${head(t('En vrac, mais vrai'))}<div class="fw">${facts(d).map(([n, text], i) => `<div style="--d:${(0.4 + i * 0.35).toFixed(2)}s"><b>${n}</b><span>${text}</span></div>`).join('')}</div>${basis(d, 2.8)}`,
    say: (d) => facts(d).map(x => x.join(' ')).join('. ') },

  style: { room: 'blue', dur: 8.5, when: (d) => !!d.style,
    html(d) {
      // La roue passe par treize autres titres avant de s'arrêter sur le tien.
      const others = STYLES.filter(id => id !== d.style.id), wheel = [...others.slice(0, 13), d.style.id, ...others.slice(13, 16)], more = d.styles.filter(x => x.id !== d.style.id);
      return `${head(t('Ton style de trade'))}<div class="wh"><div style="--k:13">${wheel.map((id, i) => `<b class="${i === 13 ? 'me' : ''}">${styleText({ id })[0]}</b>`).join('')}</div></div>${line(esc(styleText(d.style)[1]), 3, 'lg')}
        ${more.length ? `<div class="also"><span style="--d:3.9s">${t('Tu es aussi')}</span>${more.map((x, i) => `<b style="--d:${(4.05 + i * 0.13).toFixed(2)}s">${styleText(x)[0]}</b>`).join('')}</div>` : ''}`;
    },
    say: (d) => `${t('Ton style de trade')} : ${styleText(d.style).join('. ')}` },

  final: { dur: 8,
    html: (d) => `<div class="two fin"><div class="av" data-avatar style="--d:.2s"></div><div class="tx">${line(String(d.year), 0.3, 'yr')}${d.style ? (d.styles.length > 1 ? `<button type="button" class="ti" data-act="title" style="--d:.5s" aria-label="${esc(t('Changer de titre'))} : ${esc(styleText(d.style)[0])}"><b>${styleText(d.style)[0]}</b>${ic('refresh')}</button>` : line(styleText(d.style)[0], 0.5, 'xl')) : ''}
      <dl>${summary(d).map(([l, v], i) => `<div style="--d:${(0.8 + i * 0.09).toFixed(2)}s"><dt>${l}</dt><dd>${v}</dd></div>`).join('')}</dl>
      <div class="ac" style="--d:1.8s"><button type="button" class="pri" data-act="copy">${t('Copier ma carte')}</button><button type="button" data-act="image">${t('Télécharger')}</button><button type="button" data-act="again">${t('Revoir')}</button></div></div></div>`,
    say: (d) => t('Ton année de trade, en résumé. {n} trades.', { n: full(d.trades) }) },
};

/** Six faits au plus, du plus surprenant au plus sage. */
export function facts(d) {
  return [
    d.inTrades.tax > 0 && [full(d.inTrades.tax), t('Robux de taxe laissés à Roblox dans tes trades')],
    d.moved > 0 && [short(d.moved), t('de value reçue en tout, trade après trade')],
    d.items > 0 && [full(d.items), t('items passés d’un inventaire à l’autre')],
    d.biggest > 4 && [full(d.biggest), t('items dans ton trade le plus chargé')],
    d.winRate != null && d.sure >= 5 && [`${d.winRate} %`, t('de tes trades sont gagnants')],
    d.inTrades.given > 0 && [full(d.inTrades.given), t('Robux ajoutés pour faire passer un trade')],
    d.partners > 1 && [full(d.partners), t('joueurs différents ont dit oui')],
  ].filter(Boolean).slice(0, 6);
}

/** Les lignes du résumé : l'écran final et la carte à partager. */
export function summary(d) {
  const a = d.account;
  return [
    [t('Trades terminés'), full(d.trades)],
    a && [t('Value du compte'), full(a.end)],
    a && [t('Sur l’année'), signed(a.end - a.start)],
    d.best && [t('Plus beau trade'), signed(d.best.net)],
    d.robux?.spent > 0 && [t('Robux dépensés'), full(d.robux.spent)],
    d.winRate != null && d.sure >= 5 && [t('Trades gagnants'), `${d.winRate} %`],
    [t('Partenaires'), full(d.partners)],
  ].filter(Boolean).slice(0, 6);
}

/** Un titre et la phrase qui dit pourquoi, chiffre à l'appui. */
export function styleText({ id, n = 0, item = '' }) {
  n = full(n);
  return {
    untouchable: () => [t('L’Intouchable'), t('{n} % de trades gagnants. Personne ne t’a encore eu.', { n })],
    sniper: () => [t('Le Sniper'), t('{n} % de tes trades sont gagnants. Tu ne tires pas souvent à côté.', { n })],
    generous: () => [t('Le Généreux'), t('Dans {n} % de tes trades, c’est l’autre qui repart content.', { n })],
    upgrader: () => [t('L’Upgrader'), t('Dans {n} % de tes trades, tu donnes plus d’items que tu n’en reçois.', { n })],
    downgrader: () => [t('Le Downgrader'), t('Dans {n} % de tes trades, tu reçois plus d’items que tu n’en donnes.', { n })],
    duelist: () => [t('Le Duelliste'), t('Un item contre un item : {n} % de tes trades.', { n })],
    mover: () => [t('Le Déménageur'), t('{n} items par trade en moyenne. Il faut un camion.', { n })],
    machine: () => [t('La Machine'), t('{n} trades en un an. On a vérifié deux fois.', { n })],
    marathon: () => [t('Le Marathonien'), t('{n} trades en un an. Tu ne t’arrêtes jamais.', { n })],
    metronome: () => [t('Le Métronome'), t('Tu as tradé {n} jours cette année. Réglé comme une horloge.', { n })],
    unstoppable: () => [t('L’Inarrêtable'), t('{n} jours de trade d’affilée, sans en sauter un.', { n })],
    sprinter: () => [t('Le Sprinteur'), t('{n} trades en une seule journée. Il fallait que ça sorte.', { n })],
    comet: () => [t('La Comète'), t('{n} % de ton année en un seul mois. Bref, mais on t’a vu passer.', { n })],
    night: () => [t('Le Noctambule'), t('{n} % de tes trades entre minuit et 6 h.', { n })],
    early: () => [t('Le Lève-tôt'), t('{n} % de tes trades avant 10 h du matin.', { n })],
    weekend: () => [t('Le Trader du week-end'), t('{n} % de tes trades le samedi ou le dimanche.', { n })],
    loyal: () => [t('Le Fidèle'), t('{n} trades avec la même personne. Pourquoi changer ?', { n })],
    explorer: () => [t('L’Explorateur'), t('{n} partenaires différents. Presque jamais deux fois le même.', { n })],
    flipper: () => [t('Le Flippeur'), t('{n} % des items reçus sont repartis en moins d’un jour.', { n })],
    collector: () => [t('Le Collectionneur'), t('{n} % des items reçus ne sont jamais repartis.', { n })],
    devotee: () => [t('Le Passionné'), t('{item} est passé {n} fois dans tes trades.', { n, item })],
    whale: () => [t('La Baleine'), t('Un item à {n} est passé par ton inventaire.', { n })],
    rare: () => [t('Le Chasseur de rares'), t('{n} items rares reçus. Tu sais où chercher.', { n })],
    curator: () => [t('Le Connaisseur'), t('{n} % des items reçus sont très demandés.', { n })],
    daredevil: () => [t('Le Risque-tout'), t('{n} % des items reçus ont un prix douteux. Même pas peur.', { n })],
    banker: () => [t('Le Banquier'), t('Tu ajoutes des Robux dans {n} % de tes trades.', { n })],
    negotiator: () => [t('Le Négociateur'), t('On t’ajoute des Robux dans {n} % de tes trades.', { n })],
    rocket: () => [t('La Fusée'), t('Ton compte a pris {n} % dans l’année.', { n })],
    phoenix: () => [t('Le Phénix'), t('Ton compte a chuté, puis il est remonté de {n} %.', { n })],
    patient: () => [t('Le Patient'), t('Peu de trades, mais bien choisis.')],
    balanced: () => [t('L’Équilibriste'), t('Un peu de tout, sans excès : {n} trades.', { n })]
  }[id]();
}

export const ORDER = Object.keys(SCENES);
/** Assez de détails lus pour en parler : tous, ou au moins 30. */
export const enough = (d) => d.read > 0 && (d.read >= 30 || d.read >= d.trades);
/** Les scènes de cette année-là. `quickOnly` : celles qui n'attendent pas les détails. Une scène sans données n'existe pas. */
export function playlist(d, quickOnly = false) {
  return ORDER.filter(id => (SCENES[id].quick || id === 'final' || (!quickOnly && enough(d))) && (!quickOnly || id !== 'final') && (!SCENES[id].when || SCENES[id].when(d)))
    .reduce((list, id) => {
      // Un studio sur deux, quelles que soient les scènes absentes.
      const room = SCENES[id].room || (list[list.length - 1]?.room === 'white' ? 'graphite' : 'white');
      return [...list, { id, room, dur: SCENES[id].dur }];
    }, []);
}
export const sceneHtml = (id, d) => SCENES[id].html(d);
export const sayScene = (id, d) => SCENES[id].say(d);
