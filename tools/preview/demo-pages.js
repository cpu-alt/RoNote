/**
 * Les autres pages de Roblox de la démo publique (demo-trade.js les ouvre) : le profil d'un joueur, la page d'un objet, la fenêtre d'envoi.
 * Structure et mesures relevées sur roblox.com le 28/12/2026. Ce que RoNote y ajoute vient de ses vrais scripts ; `answers` leur répond.
 * Les joueurs sont inventés, les objets et leurs cotes sont vrais (fixtures).
 */
import { readEntry } from '../../src/common/roli.js';
import { INBOUND, OUTBOUND, COMPLETED, PARTNERS } from './demo-offers.js';

const DAY = 864e5, HAT = 'Perfectly Legitimate Business Hat';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => n.toLocaleString('en-US');
const sum = (l, k) => l.reduce((s, i) => s + i[k], 0);
/** Une suite « au hasard » toujours la même pour une même graine. */
const dice = (seed) => { let s = seed % 9973 + 7; return () => (s = s * 16807 % 2147483647) / 2147483647; };
const ROBUX = '<span class="icon-robux-16x16"></span>';
const BACK = '<button type="button" class="retour" data-back><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3.500M7 4 3 8l4 4" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Back to Trades List</span></button>';

export function pages({ catalog, thumbs, item, card, line, tell, send }) {
  const pool = [...new Set([...INBOUND, ...OUTBOUND].flatMap(t => [...t.give, ...t.get]).concat(COMPLETED.flat(2)))];
  const entry = (id) => ({ id: String(id), ...readEntry(catalog.assets[id]) });
  const names = {
    me: [...INBOUND, ...OUTBOUND].flatMap(t => t.give).concat(HAT, 'Beast Mode', 'Silverthorn Antlers', 'Frosty Fedora'),
    of: (id) => { const k = PARTNERS.findIndex(p => p[0] === id); return [...INBOUND, ...OUTBOUND].filter(t => t.who[0] === id).flatMap(t => t.get).concat([...pool.slice(k * 4), ...pool].filter(n => !names.me.includes(n))).slice(0, 14); }
  };
  const holdings = (id) => [...new Set(id ? names.of(id) : names.me)].map(item).sort((a, b) => b.value - a.value);
  const player = (id) => PARTNERS.find(p => p[0] === Number(id));
  const face = (id) => thumbs['u' + id] || '';
  const created = (id) => Date.UTC(2012 + id % 7, id % 12, 3);
  const copies = {};   // les exemplaires d'un objet à moi : ce qui est en vente le reste d'une page à l'autre
  const mine = (id) => copies[id] ||= names.me.map(n => item(n).id).includes(String(id))
    ? Array.from({ length: item(HAT).id === String(id) ? 11 : 1 }, (_, i) => ({ instance: id + 'c' + i, serial: null, on: i === 1, price: i === 1 ? entry(id).rap + 8 : 0 })) : [];

  /** Le profil : la carte, la courbe et les derniers trades sont ceux de profile-card.js. */
  const profile = (id) => { const [, name] = player(id); return `<div class="profil">${BACK}
    <div class="user-profile-header"><div class="tete"><span class="user-profile-header-details-avatar-container"><img alt="" src="${esc(face(id))}"></span>
      <div class="user-profile-header-info"><h1 class="text-heading-large">${name}</h1><div class="stylistic-alts-username">@${name}</div></div>
      <div class="actions"><button type="button" class="primary" data-off>Add Friend</button><button type="button" data-off aria-label="More">•••</button></div></div>
      <div class="flex-nowrap"><span>${40 + id * 3} Friends</span><span>${fmt(id * 137)} Followers</span><span>${id * 9} Following</span></div></div>
    <div class="profile-content"></div></div>`; };

  const chart = (id, end) => {   // la courbe de prix de Roblox, qui finit au RAP d'aujourd'hui
    const r = dice(Number(id)), n = 90, pts = []; let v = end;
    for (let i = n; i >= 0; i--) { pts[i] = v; v *= 1 + (r() - .47) * .035; }
    const lo = Math.min(...pts) * .985, hi = Math.max(...pts) * 1.015, y = p => 96 - (p - lo) / (hi - lo) * 92;
    const day = (k) => new Date(Date.now() - k * DAY).toLocaleDateString('en-US', { month: '2-digit', day: '2-digit' });
    return `<div class="courbe"><div class="axe">${[hi, (hi + lo) / 2, lo].map(p => `<span>${fmt(Math.round(p))}</span>`).join('')}</div>
      <svg viewBox="0 0 ${n} 100" preserveAspectRatio="none" role="img" aria-label="Recent average price over 180 days">${[4, 50, 96].map(h => `<path d="M0 ${h}H${n}" stroke="currentColor" stroke-opacity=".12" vector-effect="non-scaling-stroke"/>`).join('')}
      <path d="M${pts.map((p, i) => `${i} ${y(p).toFixed(1)}`).join('L')}" fill="none" stroke="#17b26a" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
      <div class="dates">${[180, 135, 90, 45, 0].map(k => `<span>${day(k)}</span>`).join('')}</div></div>`;
  };
  /** La page d'un objet : la rangée « Value » est celle d'item-page.js, la vente rapide celle d'item-sell.js. */
  const catalogue = (id) => { const e = entry(id), own = mine(id).length, row = (l, c) => `<div class="item-info-row-container"><div class="text-label row-label">${l}</div><div class="row-content">${c}</div></div>`;
    return `<div class="objet">${BACK}<div class="haut"><div class="vignette"><img alt="" src="${esc(thumbs[id] || '')}"></div>
      <div id="item-info-container-frontend"><h1>${esc(e.name)}</h1><p class="par">By <b>Roblox</b>${own ? ` <span>Owned Items (${own})</span>` : ''}</p>
        <div id="item-details">${row('Best Price', `<div class="prix">${ROBUX}${fmt(Math.round(e.rap * 1.015))}</div><div class="achat"><button type="button" class="primary" data-off>Buy</button><button type="button" class="blanc" data-off>Add to cart</button></div>`)}
          ${row('Tradable', 'Yes')}${row('Holding Period', 'Yes')}</div></div></div>
      <h2>Price Chart</h2>${chart(id, e.rap)}
      ${own ? `<div id="item-details-limited-inventory-container"><div class="item-details-limited-inventory">${'<div class="item-details-limited-inventory-row"></div>'.repeat(own)}</div></div>
      ${parent !== window ? '<p class="aussi">Different items to sell? <button type="button" data-bulk>Bulk sell</button> lists them all at once, from the popup.</p>' : ''}` : ''}</div>`; };

  /** La fenêtre d'envoi : un clic sur un objet le met dans l'offre, un clic dans l'offre l'enlève. RoNote lit la page et juge à mesure. */
  function compose(root, id) {
    const [, name] = player(id), SIDES = { give: ['Your Inventory', 'Your Offer', holdings(0)], get: [`${name}'s Inventory`, 'Your Request', holdings(id)] };
    const picked = { give: [], get: [] }, page = { give: 0, get: 0 }, PER = 5;
    root.innerHTML = `<div class="trade-request-window">${BACK}<h1 class="trades-header-nowrap"><span class="paired-name">Trade with <span class="element">${name}</span> <span class="connector">@</span><span class="element">${name.toLowerCase()}</span></span></h1>
      <div class="trade-request-window-body"><div class="inventory-panel-holder">${Object.entries(SIDES).map(([k, [t]]) => `<div class="trade-inventory-panel" data-side="${k}"><div class="inventory-panel-header"><h2 class="inventory-label">${t}</h2>
        <div class="trade-inventory-pager"><button type="button" data-turn="-1" aria-label="Previous page">‹</button><span class="trade-inventory-pager-label"></span><button type="button" data-turn="1" aria-label="Next page">›</button></div></div><ul class="hlist item-cards item-cards-stackable"></ul></div>`).join('')}</div>
      <div class="trade-request-window-offers">${Object.entries(SIDES).map(([k, [, t]]) => `<div class="trade-request-window-offer" data-side="${k}"><h2>${t}</h2><div class="cases"></div>
        <label class="plus"><span class="icon-robux-16x16"></span><input inputmode="numeric" placeholder="Plus Robux amount" aria-label="Plus Robux amount" maxlength="7"></label>${line('Total Value:', 0)}</div>`).join('')}
        <button type="button" class="primary faire" disabled>Make Offer</button></div></div></div>`;
    const at = (k, s) => root.querySelector(`.trade-request-window-offer[data-side=${k}] ${s}`), robux = (k) => Number(at(k, 'input').value) || 0;
    const shelf = (k) => { const list = SIDES[k][2], box = root.querySelector(`.trade-inventory-panel[data-side=${k}]`), last = Math.ceil(list.length / PER) - 1;
      page[k] = Math.max(0, Math.min(last, page[k]));
      box.querySelector('ul').innerHTML = list.slice(page[k] * PER, page[k] * PER + PER).map(card).join('');
      box.querySelector('.trade-inventory-pager-label').textContent = 'Page ' + (page[k] + 1);
      box.querySelectorAll('[data-turn]').forEach(b => { b.disabled = b.dataset.turn < 0 ? !page[k] : page[k] === last; });
      box.querySelectorAll('.item-card').forEach(c => c.classList.toggle('pris', picked[k].some(i => c.querySelector(`[href="/catalog/${i.id}/x"]`)))); };
    const basket = (k) => { const l = picked[k];
      at(k, '.cases').innerHTML = Array.from({ length: Math.min(4, Math.max(2, l.length + 1)) }, (_, n) => (l[n] ? `<div class="trade-request-item" data-n="${n}" role="button" tabindex="0" title="Remove"><img alt="" src="${esc(thumbs[l[n].id] || '')}"><div><a class="nom" href="/catalog/${l[n].id}/x" tabindex="-1">${esc(l[n].name)}</a><div class="item-card-price">${ROBUX}<span class="text-robux">${fmt(l[n].rap)}</span></div></div></div>` : '<div class="trade-request-item blank-item"></div>')).join('');
      at(k, '.robux-line-value').textContent = fmt(sum(l, 'rap') + robux(k));
      root.querySelector('.faire').disabled = !(picked.give.length && picked.get.length); shelf(k); };
    root.onclick = (e) => {
      const side = e.target.closest('[data-side]')?.dataset.side, turn = e.target.closest('[data-turn]'), slot = e.target.closest('.trade-request-item[data-n]'), a = e.target.closest('.trade-inventory-panel .item-card-link');
      if (turn) { page[side] += Number(turn.dataset.turn); shelf(side); }
      else if (slot) { picked[side].splice(Number(slot.dataset.n), 1); basket(side); }
      else if (a) { const i = SIDES[side][2].find(x => a.getAttribute('href') === `/catalog/${x.id}/x`), k = picked[side].indexOf(i);
        if (k >= 0) picked[side].splice(k, 1); else if (picked[side].length < 4) picked[side].push(i);
        basket(side); }
      else if (e.target.closest('.faire')) send({ who: player(id), give: picked.give, get: picked.get, robux: robux('get'), robuxMine: robux('give') });
    };
    root.onkeydown = (e) => { if (/^(Enter| )$/.test(e.key) && e.target.matches('.trade-request-item[data-n]')) { e.preventDefault(); e.target.click(); } };
    root.oninput = (e) => { e.target.value = e.target.value.replace(/\D/g, ''); basket(e.target.closest('[data-side]').dataset.side); };
    basket('give'); basket('get');
  }

  /** Ses derniers trades : ceux de la démo, avec d'autres partenaires, comme Neuronal les donnerait. */
  const recent = (id) => { const k = PARTNERS.findIndex(p => p[0] === id), it = (n) => { const i = item(n); return { id: i.id, name: i.name, value: i.value, thumb: thumbs[i.id] || '', n: 1 }; };
    return [0, 1, 2].map(n => { const [give, get] = COMPLETED[(k * 3 + n) % COMPLETED.length], p = PARTNERS[(k + n + 1) % PARTNERS.length], gave_items = give.map(it), got_items = get.map(it);
      return { at: Date.now() - (3 + n * 21 + k) * 36e5, partner: { id: p[0], name: p[1] }, gave_items, got_items, gave: sum(gave_items, 'value'), got: sum(got_items, 'value') }; }); };
  const kept = new Set();
  const answers = {
    'ronote:search-user': ({ query }) => { const p = PARTNERS.find(x => x[1].toLowerCase() === query); return p ? { id: p[0], name: p[1], displayName: p[1], thumb: face(p[0]), presence: p[0] % 3, created: created(p[0]) } : { error: 'unknown' }; },
    'ronote:profile-card': ({ userId }) => { const l = player(userId) && holdings(userId); if (!l) return {};
      return { card: { count: l.length + userId % 9, kinds: l.length, value: sum(l, 'value'), rap: sum(l, 'rap'), rank: 21000 - userId * 313, tier: userId === 26 ? 'elite' : '', mine: null, lastOnline: Date.now() - (userId % 5 + 1) * 13 * 6e4, created: created(userId),
        items: l.map(i => { const e = entry(i.id); return { name: i.name, acro: e.acronym || i.name, value: i.value, rap: i.rap, thumb: thumbs[i.id] || '', url: `https://www.roblox.com/catalog/${i.id}/x`, n: 1, projected: i.projected, rare: e.rare }; }) } }; },
    'ronote:player-history': ({ userId }) => { const end = sum(holdings(userId), 'value'), r = dice(userId), points = []; let v = end;
      for (let d = 0; d < 400; d++) { points.unshift({ at: Date.now() - d * DAY, v: Math.round(v), r: Math.round(v * (.93 + r() * .02)) }); if (r() < .3) v *= 1 - (r() - .36) * .035; }
      return { points }; },
    'ronote:profile-trades': ({ userId }) => ({ data: { recent: recent(userId) } }),
    'ronote:keep-user': ({ key, userId, on }) => { kept[on ? 'add' : 'delete'](key + userId); return {}; },
    'ronote:item-page': ({ assetId }) => { const e = catalog.assets[assetId] && entry(assetId); return e ? { known: true, ready: true, roliId: Number(assetId), value: e.rawValue || null, rap: e.rap, demand: e.demand, trend: e.trend, projected: e.projected, rare: e.rare } : { known: false, ready: true }; },
    'ronote:sale-copies': ({ id }) => { const c = mine(id), e = entry(id); return { quote: { fee: 30, minFee: 1, floor: 10, best: Math.round(e.rap * 1.015), owned: c.length, held: 0, rap: e.rap, copies: c.map(x => ({ ...x })) } }; }
  };
  /** Mettre en vente, changer un prix ou retirer (item-sell.js). */
  async function sell(m) {
    await new Promise(r => setTimeout(r, 300));
    const hit = Object.values(copies).flat().filter(c => m.only.includes(c.instance));
    hit.forEach(c => { c.on = !m.off; c.price = m.off ? 0 : m.price; });
    return { ok: true, total: hit.length };
  }
  const users = (key) => PARTNERS.filter(p => kept.has(key + p[0])).map(([id, name]) => ({ id, name }));
  return { profile, catalogue, compose, answers, sell, player, known: (id) => !!catalog.assets[id], kept: () => ({ favUsers: users('favUsers'), laterUsers: users('laterUsers') }) };
}
