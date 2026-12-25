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

/* ---------------------------------- mots et nombres --------------------------------- */
const nf = (o) => new Intl.NumberFormat(locale(), o);
export const full = (n) => nf({ maximumFractionDigits: 0 }).format(Math.round(n));
export const short = (n) => (n < 1e4 ? full(n) : nf({ notation: 'compact', maximumSignificantDigits: 3 }).format(n));
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + full(Math.abs(n));
const monthName = (m, form = 'long') => new Date(2024, m, 1).toLocaleDateString(locale(), { month: form });
const dayName = (at) => new Date(at).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }).replace(/^1 (?=\D)/, locale().startsWith('fr') ? '1er ' : '1 ');
const weekName = (d, form = 'long') => new Date(2024, 0, 7 + d).toLocaleDateString(locale(), { weekday: form });   // le 7 janvier 2024 est un dimanche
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
const basisText = (d, first = t('Aux values d’aujourd’hui')) => [first, d.read < d.trades ? t('sur {n} trades lus', { n: full(d.read) }) : ''].filter(Boolean).join(' · ');
const basis = (d, at) => foot(basisText(d), at);
/** La vraie vignette d'un tag de trade ad, chez Rolimon's. */
export const tagImg = (g) => `https://www.rolimons.com/images/tradetag${encodeURIComponent(g)}-420.png`;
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
 * Un trade : deux panneaux jumeaux, le total de chacun en grand, ses items dessous à la même taille, puis l'écart.
 * Rien n'est écrit deux fois.
 */
function tradeScene(d, x, title, total = false) {
  const price = (it) => (x.dated ? it.day : it.worth), up = x.net >= 0, T = { l: 0.6, r: 1.5, end: 2.7 };
  const l = stacks(x.give, x.giveRobux, price), r = stacks(x.get, x.getRobux, price), count = (s) => s.shown.length + (s.more ? 1 : 0), n = Math.max(2, count(l), count(r));
  const side = ({ shown, more }, sum, dir) => {
    const at = T[dir], cell = (html, name, v, i) => `<div class="cell" style="--d:${(at + 0.3 + i * 0.1).toFixed(2)}s">${html}<p><b>${v}</b>${name}</p></div>`;
    return `<div class="sd ${dir}" style="--d:${at}s"><p class="lb">${dir === 'l' ? t('Tu donnes') : t('Tu reçois')}</p><p class="tt">${full(sum)}</p><div class="rw">${shown.map((it, i) => (it.robux
      ? cell('<div class="im rbx">R$</div>', 'Robux', full(it.robux), i)
      : cell(`<div class="im">${it.n > 1 ? `<em class="xn">×${it.n}</em>` : ''}${it.img ? `<img src="${esc(it.img)}" alt="" draggable="false">` : ''}</div>`, esc(it.name), full(it.price), i))).join('')}${more ? cell(`<div class="im rbx">+${more}</div>`, '', '', 3) : ''}</div></div>`;
  };
  return `${head(title)}${line(d.show && x.partner?.name ? t('{d}, avec {p}', { d: dayName(x.at), p: esc(x.partner.name) }) : dayName(x.at), 0.4, 'sb')}
    <div class="tr ${total ? '' : up ? 'up' : 'down'}" style="--n:${n}">${side(l, x.g, 'l')}${side(r, x.r, 'r')}</div>
    <div class="dl ${total ? '' : up ? 'win' : 'loss'}">${roll(total ? full(x.g + x.r) : signed(x.net), T.end)}${line(total ? t('de value échangée') : `${up ? '+' : '−'}${full(Math.abs(x.pct))} %`, T.end + 0.7, 'sb')}</div>
    ${foot(x.dated ? [t('Aux values du jour du trade'), Math.abs(x.now - x.net) > Math.max(x.g, x.r) * 0.02 && !total ? t('aujourd’hui, ce serait {v}', { v: signed(x.now) }) : ''].filter(Boolean).join(' · ') : basisText(d), T.end + 1)}`;
}

/** Un seul clin d'œil dans toute l'année. */
const chat = (id) => ({ worst: () => t('« t’inquiète, ça va remonter »') })[id]?.() || '';

/** Des cercles serrés autour du plus gros, sans se toucher : [{ x, y, r }], dans un carré de 100. */
export function pack(sizes) {
  const out = [];
  for (const r of sizes) {
    for (let k = 0; k < 4000; k++) {
      const a = k * 0.35, q = k * 0.03, x = 50 + Math.cos(a) * q, y = 50 + Math.sin(a) * q;
      if (out.every(o => Math.hypot(o.x - x, o.y - y) >= o.r + r + 0.9)) { out.push({ x, y, r }); break; }
    }
  }
  const far = Math.max(1, ...out.map(o => Math.max(Math.abs(o.x - 50), Math.abs(o.y - 50)) + o.r)) / 50;   // tout tient dans le carré
  return out.map(o => ({ x: 50 + (o.x - 50) / far, y: 50 + (o.y - 50) / far, r: o.r / far }));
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
        if (day.getDate() === 1) cells.push(`<span style="--c:${col + 1};--r:8;--d:${(1.3 + col * 0.022).toFixed(2)}s">${monthName(day.getMonth(), 'short')}</span>`);
        cells.push(`<i class="${day.getTime() === d.topDay.at ? 'hot' : ''}" style="--c:${col + 1};--r:${k % 7 + 1};--l:${n ? Math.min(4, Math.ceil(n / d.topDay.n * 4)) : 0};--d:${(0.9 + col * 0.022 + (k % 7) * 0.012).toFixed(3)}s"${n ? ` data-tip="${esc(dayName(day.getTime()))} : ${esc(p(n, '{n} trade', '{n} trades').replace('{n}', full(n)))}"` : ''}></i>`);
      }
      return `${head(t('Ta plus grosse journée'))}${line(dayName(d.topDay.at), 0.4, 'xxl')}${line(t('{n} trades le même jour', { n: full(d.topDay.n) }), 0.6, 'sb')}
        <div class="cal">${cells.join('')}</div>
        <div class="fx">${d.streak > 1 ? `<div style="--d:2.4s"><b>${full(d.streak)}</b>${t('jours de trade d’affilée')}</div>` : ''}<div style="--d:2.55s"><b>${full(d.days.length)}</b>${t('jours où tu as tradé')}</div>${d.pause > 1 ? `<div style="--d:2.7s"><b>${full(d.pause)}</b>${t('jours sans un seul trade, ta plus longue pause')}</div>` : ''}</div>`;
    },
    say: (d) => `${t('Ta plus grosse journée')} : ${dayName(d.topDay.at)}, ${t('{n} trades le même jour', { n: full(d.topDay.n) })}` },

  clock: { dur: 6, quick: true, when: (d) => d.trades >= 10,
    html(d) {
      const top = Math.max(...d.hours), h = d.hours.indexOf(top), most = Math.max(...d.week), w = d.week.indexOf(most), night = d.hours.slice(0, 6).reduce((a, b) => a + b, 0);
      return `<div class="two"><div class="ck"><svg viewBox="-100 -100 200 200" aria-hidden="true">${d.hours.map((v, i) => `<g transform="rotate(${i * 15})"><rect class="${i === h ? 'hot' : ''}" x="-4.5" y="${(-46 - 48 * v / top).toFixed(1)}" width="9" height="${(6 + 48 * v / top).toFixed(1)}" rx="4.5" style="--d:${(0.4 + i * 0.035).toFixed(2)}s;--t:${(0.7 + ((i - h + 23) % 24) * 0.045).toFixed(3)}s"/></g>`).join('')}</svg><b style="--d:1.7s;--len:${hourName(h).length}">${hourName(h)}</b></div>
        <div class="tx">${head(t('Ton heure de pointe'))}${line(t('{n} trades à cette heure-là', { n: full(top) }), 0.9, 'xl')}
        <div class="mo wk">${[1, 2, 3, 4, 5, 6, 0].map((k, i) => `<div class="${k === w ? 'hot' : ''}" style="--h:${(d.week[k] / most).toFixed(3)};--d:${(1.6 + i * 0.06).toFixed(2)}s" data-tip="${esc(weekName(k))} : ${esc(p(d.week[k], '{n} trade', '{n} trades').replace('{n}', full(d.week[k])))}"><b>${d.week[k] || ''}</b><i></i><span>${weekName(k, 'short')}</span></div>`).join('')}</div>
        ${line(t('Ton jour préféré : {j}.', { j: weekName(w) }), 2.2, 'sb')}${night > 1 ? line(t('{n} trades entre minuit et 6 h.', { n: full(night) }), 2.4, 'sb') : ''}</div></div>`;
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

  // Rolimon's ne donne que le total des annonces, pas celui de l'année : l'écran le dit. La carte est ma vraie annonce,
  // telle que réglée dans RoNote (`myAds`) ; sans elle rien n'est inventé : le chiffre, et une journée en quarts d'heure.
  ads: { dur: 7.5, quick: true, when: (d) => d.roli?.ads >= 10,
    html(d) {
      const [ad, ...more] = d.myAds || [], sum = (l) => l.reduce((n, x) => n + (x.worth || 0), 0);
      const text = `${head(t('Tes trade ads sur Rolimon’s'))}${roll(full(d.roli.ads), 0.5, ad ? 'mid' : 'huge')}${line(t('depuis toujours'), 1.1, 'sb')}`;
      const pace = line(t('À une toutes les 15 minutes, ça fait {x} sans dormir.', { x: lasting(d.roli.ads * 15 * 6e4) }), 2, 'lg');
      if (!ad) return `${text}<div class="qh" aria-hidden="true">${Array.from({ length: 96 }, (_, i) => `<i style="--d:${(1.3 + i * 0.012).toFixed(2)}s"></i>`).join('')}</div>${pace}`;
      const side = (label, list, extra, at) => `<p class="lb">${label}<b>${extra}${sum(list) ? full(sum(list)) : ''}</b></p>
        <div class="sls">${list.map((x, i) => `<div class="sl" style="--d:${(at + i * 0.08).toFixed(2)}s">${x.tag ? `<img src="${tagImg(x.tag)}" alt="" draggable="false">` : x.img ? `<img src="${esc(x.img)}" alt="${esc(x.name)}" draggable="false">` : ''}<b>${esc(x.tag || x.name)}</b></div>`).join('')}</div>`;
      return `<div class="two"><div class="tx">${text}${pace}</div>
        <div class="adc"${more.length ? ` data-more="${more.length}"` : ''} style="--d:.7s"><p class="who">${d.show && d.me.name ? `${face(d, d.me, 0)}<b>${esc(d.me.name)}</b>` : ''}<span>${t('Ton annonce du moment')}</span></p>
        ${side(t('Tu offres'), ad.offer, ad.robux ? `<em>+ ${full(ad.robux)} Robux</em>` : '', 1.2)}${side(t('Tu demandes'), [...ad.items, ...ad.tags.map(tag => ({ tag }))], '', 1.6)}
        ${more.length ? `<p class="mr">${p(more.length, '{n} autre annonce enregistrée', '{n} autres annonces enregistrées').replace('{n}', more.length)}</p>` : ''}</div></div>`;
    },
    say: (d) => `${t('Tes trade ads sur Rolimon’s')} : ${full(d.roli.ads)}` },

  badges: { dur: 7, quick: true, when: (d) => d.roli?.badges.length > 0,
    html(d) {
      const r = d.roli, shown = r.badges.slice(0, 10);
      return `${line(p(r.badges.length, '{n} RoliBadge de plus', '{n} RoliBadges de plus').replace('{n}', full(r.badges.length)), 0.3, 'xl ctr', 'h2')}
        <div class="bdg" style="--c:${shown.length > 5 ? Math.ceil(shown.length / 2) : shown.length}">${shown.map((b, i) => `<div style="--d:${(0.8 + i * 0.11).toFixed(2)}s">${b.img ? `<img src="${esc(b.img)}" alt="" draggable="false">` : `<i>${esc(b.title[0])}</i>`}<b>${esc(b.title)}</b><span>${dayName(b.at)}</span></div>`).join('')}</div>
        ${line([r.rank ? t('N° {n} au classement Rolimon’s', { n: full(r.rank) }) : '', t('{n} badges en tout', { n: full(r.total) })].filter(Boolean).join(' · '), 2.4, 'sb ctr')}`;
    },
    say: (d) => `${p(d.roli.badges.length, '{n} RoliBadge de plus', '{n} RoliBadges de plus').replace('{n}', full(d.roli.badges.length))} : ${d.roli.badges.map(b => b.title).join(', ')}` },

  serial: { dur: 6.5, when: (d) => !!d.serials,
    html(d) {
      const { low, fun, small } = d.serials;
      return `<div class="two rev">${product(low, 0.35, 54, 'hero')}<div class="tx">${head(t('Ton plus petit serial'))}${roll('#' + full(low.serial), 0.7, 'mid blue')}${line(esc(low.name), 1.2, 'lg')}${line(t('Reçu le {d}', { d: dayName(low.at) }), 1.4, 'sb')}
        ${small > 1 ? line(t('{n} serials sous 100 dans l’année', { n: full(small) }), 1.9, 'sb') : ''}${fun ? line(t('Et un #{n}, sur {item}. Nice.', { n: fun.serial, item: esc(fun.name) }), 2.2, 'sb') : ''}</div></div>`;
    },
    say: (d) => `${t('Ton plus petit serial')} : #${d.serials.low.serial}, ${d.serials.low.name}` },

  partner: { dur: 8, quick: true, when: (d) => d.partners > 1,
    html(d) {
      const most = d.crowd[0].n, spots = pack(d.crowd.map(x => Math.max(3.4, 16 * Math.sqrt(x.n / most))));
      return `<div class="two ppl"><div class="tx">${head(t('Tu as tradé avec'))}${roll(full(d.partners), 0.45, 'huge')}${line(t('personnes différentes'), 1, 'xl')}
        ${d.again ? line(t('{n} sont revenues pour un autre trade', { n: full(d.again) }), 1.5, 'sb') : ''}
        ${most > 1 ? `<ol>${d.top.filter(x => x.n > 1).map((x, i) => `<li style="--d:${(2.3 + i * 0.15).toFixed(2)}s"><i>${i + 1}</i><b>${who(d, x, i)}</b><span>${p(x.n, '{n} trade', '{n} trades').replace('{n}', full(x.n))}</span></li>`).join('')}</ol>` : ''}</div>
        <div class="crowd" aria-hidden="true">${spots.map((o, i) => `<div style="left:${(o.x - o.r).toFixed(2)}%;top:${(o.y - o.r).toFixed(2)}%;width:${(o.r * 2).toFixed(2)}%;--f:${(o.r * 2).toFixed(1)};--d:${(0.5 + i * 0.035).toFixed(2)}s">${face(d, d.crowd[i], i)}</div>`).join('')}</div></div>`;
    },
    say: (d) => `${t('Tu as tradé avec')} ${full(d.partners)} ${t('personnes différentes')}` },

  // Ce que Neuronal voit de l'année. Il ne compte que les trades qu'il a prouvés, depuis qu'il existe : l'écran le dit.
  network: { dur: 8, quick: true, when: (d) => !!d.net,
    html(d) {
      const n = d.net, near = d.crowd.slice(0, 14), far = 110, R = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
      const A = near.map((_, i) => { const a = i / near.length * 6.283 + 0.3, q = 19 + R(i) * 6; return [50 + Math.cos(a) * q, 50 + Math.sin(a) * q]; });
      const B = Array.from({ length: far }, (_, i) => { const a = i / far * 6.283 + R(i + 50) * 0.1, q = 34 + R(i + 9) * 15; return [50 + Math.cos(a) * q, 50 + Math.sin(a) * q]; });
      const by = (b) => A.reduce((m, a) => (Math.hypot(a[0] - b[0], a[1] - b[1]) < Math.hypot(m[0] - b[0], m[1] - b[1]) ? a : m), A[0]);
      const link = (a, b, at) => `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" pathLength="1" style="--d:${at.toFixed(2)}s"/>`;
      return `<div class="two ntw"><div class="web" aria-hidden="true"><svg viewBox="0 0 100 100">${A.length ? B.map((b, i) => link(by(b), b, 1.5 + i * 0.008)).join('') : ''}<g class="hot">${A.map((a, i) => link([50, 50], a, 0.7 + i * 0.03)).join('')}</g>
        ${B.map((b, i) => `<circle cx="${b[0].toFixed(1)}" cy="${b[1].toFixed(1)}" r="${(0.45 + R(i + 3) * 0.6).toFixed(2)}" style="--d:${(1.7 + i * 0.008).toFixed(2)}s"/>`).join('')}</svg>
        ${A.map((a, i) => `<div style="left:${(a[0] - 3).toFixed(1)}%;top:${(a[1] - 3).toFixed(1)}%;width:6%;--f:6;--d:${(0.9 + i * 0.03).toFixed(2)}s">${face(d, near[i], i)}</div>`).join('')}
        <div style="left:42%;top:42%;width:16%;--f:16;--d:.4s">${face(d, d.me, 0)}</div></div>
        <div class="tx">${head(t('Sur Neuronal'))}${roll(n.rank <= 100 ? '#' + full(n.rank) : `Top ${Math.max(1, Math.ceil(n.rank / n.players * 100))} %`, 0.7, 'huge')}
        ${line(t('des traders les plus actifs, sur {n}', { n: full(n.players) }), 1.3, 'lg')}${line(t('{n} joueurs à deux trades de toi', { n: full(n.reach) }), 2.2, 'lg hot-tx')}</div></div>
        ${foot(t('D’après {n} trades prouvés par Neuronal depuis le {d}', { n: full(n.network), d: dayName(n.since * 1000) }), 2.8)}`;
    },
    say: (d) => `${t('Sur Neuronal')} : ${full(d.net.rank)}. ${t('{n} joueurs à deux trades de toi', { n: full(d.net.reach) })}` },

  best: { dur: 9.5, when: (d) => !!d.best, html: (d) => tradeScene(d, d.best, t('Ton plus beau trade')),
    say: (d) => `${t('Ton plus beau trade')} : ${signed(d.best.net)}. ${t('Tu donnes')} ${d.best.give.map(i => i.name).join(', ')}. ${t('Tu reçois')} ${d.best.get.map(i => i.name).join(', ')}` },

  // Le n° 1 en grand, puis la vitrine : les six suivants, chacun une fois.
  star: { dur: 8.5, when: (d) => !!d.star,
    html(d) {
      const x = d.star, rest = d.vault.list.slice(1), dated = (i) => i.known || i.how === 'own', fell = x.known && x.how !== 'own' && Math.abs(x.worth - x.price) > x.price * 0.02;
      const when = x.how === 'own' ? t('Toujours dans ton inventaire') : t({ got: 'Reçu le {d}', buy: 'Acheté le {d}', gave: 'Donné le {d}' }[x.how], { d: dayName(x.at) });
      return `<div class="two rev">${product(x, 0.35, rest.length ? 38 : 58, 'hero')}<div class="tx">${head(t('Ton plus gros item de l’année'))}${line(esc(x.name), 0.7, 'xl')}${roll(full(x.price), 1, 'mid blue')}${line([when, fell ? t('aujourd’hui, {v}', { v: full(x.worth) }) : ''].filter(Boolean).join(' · '), 1.6, 'sb')}</div></div>
        ${rest.length ? `<div class="vlt"><p class="hd" style="--d:2.1s">${t('Passés entre tes mains')}<b>${full(d.vault.n)} ${t('items différents')}</b></p>${rest.map((i, k) => `<div class="cell" style="--d:${(2.3 + k * 0.12).toFixed(2)}s"><i>${k + 2}</i><div class="im">${i.img ? `<img src="${esc(i.img)}" alt="" draggable="false">` : ''}</div><p><b>${full(i.price)}</b>${esc(i.name)}</p></div>`).join('')}</div>` : ''}
        ${foot(basisText(d, d.vault.list.every(dated) ? t('Chacun à sa value du jour où tu l’as eu') : d.vault.list.some(dated) ? t('À sa value du jour où tu l’as eu quand elle est connue, sinon à celle d’aujourd’hui') : undefined), 3.2)}`;
    },
    say: (d) => `${t('Ton plus gros item de l’année')} : ${d.star.name}, ${full(d.star.price)}. ${full(d.vault.n)} ${t('items différents')}. ${d.vault.list.slice(1).map(x => `${x.name}, ${full(x.price)}`).join('. ')}` },

  huge: { dur: 9, when: (d) => !!d.huge && d.huge.id !== d.best?.id && d.huge.id !== d.worst?.id, html: (d) => tradeScene(d, d.huge, t('Ton plus gros trade'), true),
    say: (d) => `${t('Ton plus gros trade')} : ${full(d.huge.g + d.huge.r)}` },

  habits: { dur: 7, when: (d) => !!(d.regular || d.flash),
    html: (d) => `<div class="hb">${d.regular ? `<div>${product(d.regular.item, 0.3, 30)}${head(t('Ton item le plus tradé'), 0.6)}${line(esc(d.regular.item.name), 0.75, 'lg')}${line(t('Apparu {n} fois dans tes trades', { n: full(d.regular.n) }), 0.95, 'sb')}</div>` : ''}
      ${d.flash ? `<div>${product(d.flash.item, 1.5, 30, 'dash')}${head(t('Ta revente la plus rapide'), 1.8)}${line(esc(d.flash.item.name), 1.95, 'lg')}${line(t('Reparti {x} après l’avoir reçu', { x: lasting(d.flash.ms) }), 2.15, 'sb')}</div>` : ''}</div>`,
    say: (d) => [d.regular && `${t('Ton item le plus tradé')} : ${d.regular.item.name}`, d.flash && `${t('Ta revente la plus rapide')} : ${d.flash.item.name}, ${lasting(d.flash.ms)}`].filter(Boolean).join('. ') },

  worst: { dur: 9, when: (d) => !!d.worst, html: (d) => tradeScene(d, d.worst, t('Ton pire trade')),
    say: (d) => `${t('Ton pire trade')} : ${signed(d.worst.net)}` },

  facts: { dur: 9, when: (d) => facts(d).length >= 3,
    html(d) {
      const f = facts(d);      // tous à la taille du plus long
      return `${head(t('En chiffres'))}<div class="fw" style="--len:${Math.max(...f.map(x => x[0].length))}">${f.map(([n, text], i) => `<div style="--d:${(0.4 + i * 0.35).toFixed(2)}s"><b>${n}</b><span>${text}</span></div>`).join('')}</div>${basis(d, 2.8)}`;
    },
    say: (d) => facts(d).map(x => x.join(' ')).join('. ') },

  style: { room: 'blue', dur: 7.5, when: (d) => !!d.style,
    html(d) {
      const [name, why] = styleText(d.style), more = d.styles.filter(x => x.id !== d.style.id);
      return `${head(t('Ton style'))}<p class="nm-xl" style="--len:${name.length}" aria-label="${name}">${[...name].map((c, i) => `<span aria-hidden="true" style="--d:${(0.5 + i * 0.05).toFixed(2)}s">${c === ' ' ? '&nbsp;' : c}</span>`).join('')}</p>${line(why, 1.2, 'lg')}
        ${more.length ? `<div class="also"><span class="al" style="--d:1.9s">${t('Aussi')}</span>${more.map((x, i) => `<div style="--d:${(2 + i * 0.14).toFixed(2)}s"><b>${styleText(x)[0]}</b><span>${styleText(x)[1]}</span></div>`).join('')}</div>` : ''}`;
    },
    say: (d) => `${t('Ton style')} : ${styleText(d.style).join('. ')}` },

  final: { dur: 8,
    html: (d) => `<div class="two fin"><div class="av" data-avatar style="--d:.2s"></div><div class="tx">${line(String(d.year), 0.3, 'yr')}${d.style ? (d.styles.length > 1 ? `<button type="button" class="ti" data-act="title" style="--d:.5s" aria-label="${esc(t('Changer de style'))} : ${esc(styleText(d.style)[0])}"><b>${styleText(d.style)[0]}</b>${ic('refresh')}</button>` : line(styleText(d.style)[0], 0.5, 'xl')) : ''}
      <dl>${summary(d).map(([l, v], i) => `<div style="--d:${(0.8 + i * 0.09).toFixed(2)}s"><dt>${l}</dt><dd>${v}</dd></div>`).join('')}</dl>
      <div class="ac" style="--d:1.8s"><button type="button" class="pri" data-act="copy">${t('Copier ma carte')}</button><button type="button" data-act="image">${t('Télécharger')}</button><button type="button" data-act="again">${t('Revoir')}</button></div></div></div>`,
    say: (d) => t('Ton année de trade, en résumé. {n} trades.', { n: full(d.trades) }) },
};

/** Six faits au plus, du plus surprenant au plus sage. */
export function facts(d) {
  return [
    d.inTrades.tax > 0 && [full(d.inTrades.tax), t('Robux de taxe sur tes trades')],
    d.moved > 0 && [short(d.moved), t('de value reçue au total')],
    d.items > 0 && [full(d.items), t('items échangés')],
    d.biggest > 4 && [full(d.biggest), t('items dans ton plus grand trade')],
    d.winRate != null && d.sure >= 5 && [`${d.winRate} %`, t('de trades gagnants')],
    d.inTrades.given > 0 && [full(d.inTrades.given), t('Robux ajoutés dans tes trades')],
    d.partners > 1 && [full(d.partners), t('partenaires différents')],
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

/** Un style et le chiffre qui le montre. Les noms sont ceux des traders, les mêmes dans toutes les langues. */
export function styleText({ id, n = 0 }) {
  n = full(n);
  return {
    sniper: () => ['Sniper', t('{n} % de trades gagnants', { n })],
    upgrader: () => ['Upgrader', t('{n} % de trades vers moins d’items', { n })],
    downgrader: () => ['Downgrader', t('{n} % de trades vers plus d’items', { n })],
    swapper: () => ['Swapper', t('{n} % de trades un contre un', { n })],
    stacker: () => ['Stacker', t('{n} items par trade en moyenne', { n })],
    grinder: () => ['Grinder', t('{n} trades dans l’année', { n })],
    daily: () => ['Daily trader', t('{n} jours de trade dans l’année', { n })],
    flipper: () => ['Flipper', t('{n} % des items reçus repartis en un jour', { n })],
    holder: () => ['Holder', t('{n} % des items reçus gardés', { n })],
    night: () => ['Night trader', t('{n} % de trades entre minuit et 6 h', { n })],
    early: () => ['Early trader', t('{n} % de trades entre 6 h et 10 h', { n })],
    weekend: () => ['Weekend trader', t('{n} % de trades le week-end', { n })],
    duo: () => ['Duo', t('{n} trades avec le même partenaire', { n })],
    networker: () => ['Networker', t('{n} partenaires différents', { n })],
    hightier: () => ['High tier', t('Un item à {n} reçu dans l’année', { n })],
    rares: () => ['Rare hunter', t('{n} items rares reçus', { n })],
    demand: () => ['High demand', t('{n} % d’items très demandés', { n })],
    risk: () => ['Risk taker', t('{n} % d’items au prix incertain', { n })],
    adder: () => ['Adder', t('Robux ajoutés dans {n} % de tes trades', { n })],
    negotiator: () => ['Negotiator', t('Robux reçus dans {n} % de tes trades', { n })],
    growth: () => ['Growth', t('+{n} % sur la value du compte', { n })],
    comeback: () => ['Comeback', t('+{n} % depuis le plus bas du compte', { n })],
    selective: () => ['Selective', t('{n} trades dans l’année', { n })],
    allround: () => ['All-round', t('{n} trades, sans dominante', { n })]
  }[id]();
}

/** Du plus général au plus fort. Les scènes sans détails d'abord : elles laissent le temps de lire les trades. */
export const ORDER = ['intro', 'trades', 'days', 'clock', 'partner', 'network', 'robux', 'account', 'ads', 'badges', 'habits', 'serial', 'star', 'worst', 'huge', 'best', 'facts', 'style', 'final'];
/** L'entrée de chaque scène : un volet dont le sens suit son contenu. */
const FX = { network: 'iris', ads: 'left', badges: 'iris', serial: 'doors', trades: 'iris', days: 'left', clock: 'iris', partner: 'doors', account: 'left', habits: 'slant', star: 'doors', worst: 'slant', best: 'iris', facts: 'left', style: 'slant', final: 'iris' };
/** Assez de détails lus pour en parler : tous, ou au moins 30. */
export const enough = (d) => d.read > 0 && (d.read >= 30 || d.read >= d.trades);
/** Les scènes de cette année-là. `quickOnly` : celles qui n'attendent pas les détails. Une scène sans données n'existe pas. */
export function playlist(d, quickOnly = false, first = 'white') {
  return ORDER.filter(id => (SCENES[id].quick || id === 'final' || (!quickOnly && enough(d))) && (!quickOnly || id !== 'final') && (!SCENES[id].when || SCENES[id].when(d)))
    .reduce((list, id) => {
      // Un studio sur deux, quelles que soient les scènes absentes.
      const room = SCENES[id].room || (!list.length ? first : list[list.length - 1].room === 'white' ? 'graphite' : 'white');
      return [...list, { id, room, dur: SCENES[id].dur, fx: FX[id] || 'up' }];
    }, []);
}
export function sceneHtml(id, d) {
  const say = chat(id);
  return SCENES[id].html(d) + (say ? `<p class="jk" style="--d:${(SCENES[id].dur * 0.52).toFixed(1)}s">${esc(say)}</p>` : '');
}
export const sayScene = (id, d) => SCENES[id].say(d);
