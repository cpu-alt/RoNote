/**
 * ==========================================================================
 *  LA COTE SUR LA PAGE D'UN OBJET ROBLOX
 * --------------------------------------------------------------------------
 *  Sur /catalog/{id} et /bundles/{id}, un encart sous le nom : la value (ou
 *  le RAP), le meilleur prix comparé, la demande, la tendance, et un bouton
 *  vers la fiche Rolimon's. Seuls les objets du catalogue Rolimon's (les
 *  limiteds) sont concernés. Refait le 25/12 : une pastille au-dessus du nom.
 *
 *  Script classique : la page Roblox n'accepte pas les imports d'une
 *  extension (voir content/tradedom.js).
 *
 *  Le panneau d'infos est une application React (#item-info-container-frontend)
 *  qui peut se redessiner : un observateur replace le bloc s'il disparaît.
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnItemPage) return;
  globalThis.__rnItemPage = true;

  let dead = false, observer = null, timer = null, lastUrl = location.href;
  const alive = () => {
    if (dead) return false;
    try { if (B?.runtime?.id) return true; } catch { /* invalidated */ }
    shutdown();
    return false;
  };
  const assetUrl = (path) => { try { return B.runtime.getURL(path); } catch { return ''; } };
  const fr = (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('fr');
  const number = new Intl.NumberFormat(fr ? 'fr-FR' : 'en-US', { maximumFractionDigits: 0 });

  // Mêmes niveaux que roli.js (DEMAND_LABEL / TREND_LABEL), dans les deux langues.
  const L = (f, e) => fr ? f : globalThis.RoNoteDE?.(e) ?? e;
  const DEMAND = fr ? ['Terrible', 'Faible', 'Normale', 'Bonne', 'Élevée', 'Très élevée']
    : ['Terrible', 'Low', 'Normal', 'Good', 'High', 'Amazing'].map(s => L(s, s));
  const TREND = fr ? ['En baisse', 'Instable', 'Stable', 'En hausse', 'Fluctuante']
    : ['Lowering', 'Unstable', 'Stable', 'Raising', 'Fluctuating'].map(s => L(s, s));

  /** {assetId, bundleId} de la page, ou null hors d'une page d'objet. */
  function pageItem() {
    const m = /^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/(catalog|bundles)\/(\d+)(?:\/|$)/i.exec(location.pathname);
    if (!m) return null;
    return m[1].toLowerCase() === 'bundles' ? { assetId: 0, bundleId: Number(m[2]) } : { assetId: Number(m[2]), bundleId: 0 };
  }
  const keyOf = (i) => i ? (i.bundleId ? 'b' + i.bundleId : 'a' + i.assetId) : '';

  let enabled = true;
  let info = null, infoKey = '', asking = false, retryAt = 0;
  let host = null;

  if (alive()) B.storage?.local?.get('settings').then(got => {
    enabled = got?.settings?.itemPageValue !== false && got?.settings?.useRolimons !== false;
    if (!enabled) remove(); else schedule();
  }).catch(() => {});
  if (alive()) B.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'local' || dead) return;
    if (changes.settings) {
      const s = changes.settings.newValue || {};
      const next = s.itemPageValue !== false && s.useRolimons !== false;
      if (next !== enabled) { enabled = next; info = null; infoKey = ''; retryAt = 0; if (!enabled) remove(); else schedule(); }
    }
    // Nouvelle table Rolimon's : la cote a pu bouger.
    if (changes.roli && enabled) { infoKey = ''; retryAt = 0; schedule(); }
  });

  const CSS = `
    :host{display:block;color:inherit;margin:0 0 14px}
    .c{padding:12px 14px;border-radius:12px;font:13px/1.25 "Builder Sans","Gotham SSm",system-ui,sans-serif;font-variant-numeric:tabular-nums;
      background:color-mix(in srgb,currentColor 6%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 13%,transparent)}
    .top{display:flex;align-items:center;gap:11px}
    .main{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px}
    .main b{font-size:24px;line-height:1.1;font-weight:800;letter-spacing:-.01em}
    .k{opacity:.65} .main .k{font-size:13px;font-weight:600}
    .one{display:inline-flex;gap:5px;font-size:13px} .main .one b{font-size:13px;line-height:inherit;letter-spacing:0}
    .logo{flex:none;width:26px;height:26px;object-fit:contain;display:block}
    .proj{display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:6px;background:#ffc40026;color:#ffc400;font-size:12px;font-weight:700}
    .proj svg,.rare svg{width:14px;height:14px;display:block} .rare{align-self:center}
    .go{flex:none;display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:8px;color:inherit;text-decoration:none;font-weight:700;
      background:color-mix(in srgb,currentColor 11%,transparent);transition:background .15s}
    .go:hover{background:color-mix(in srgb,currentColor 20%,transparent)} .go:focus-visible{outline:2px solid #5f82ff;outline-offset:2px}
    .go svg{width:12px;height:12px;opacity:.7}
    .cells{display:flex;flex-wrap:wrap;gap:8px 22px;margin-top:11px;padding-top:10px;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent)}
    .cells>span{display:grid;gap:2px} .cells .k{font-size:11.5px} .cells b{display:flex;align-items:center;gap:6px;font-size:14px;font-weight:700}
    .bars{display:inline-flex;align-items:flex-end;gap:2px;height:11px} .bars i{width:3px;border-radius:1px;background:currentColor;opacity:.22} .bars i.on{opacity:1}
    .good{color:#3ddc84}.mid{color:#ffc857}.bad{color:#ff7d88}`;

  const ARROW = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2h6v6M10 2 3 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /** Le nom de l'objet dans le panneau d'infos : c'est au-dessus qu'on se pose. */
  function titleEl() {
    const panel = document.getElementById('item-info-container-frontend');
    if (!panel) return null;
    const named = panel.querySelector('h1') || panel.querySelector('h2,[class*="item-name"],[class*="ItemName"]');
    if (named) return named;
    // Sinon : le texte le plus gros du panneau, c'est le nom de l'objet.
    let best = null, size = 0;
    for (const el of panel.querySelectorAll('span,div,p')) {
      if (el.childElementCount || !el.textContent.trim() || el.closest('[data-rn]')) continue;
      const px = parseFloat(getComputedStyle(el).fontSize) || 0;
      if (px > size) { size = px; best = el; }
    }
    return size >= 20 ? best : null;
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

  const WARN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8 1 14h14L8 1.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 6.4v3.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="11.9" r=".95" fill="currentColor"/></svg>';

  /** Le meilleur prix écrit par Roblox sur la page (0 : personne ne vend). */
  const bestPrice = () => Number((document.querySelector('#item-details .item-price-value .text-robux-lg')?.textContent || '').replace(/\D/g, '')) || 0;

  function draw(data, best) {
    const cell = (label, body, tone = '') => `<span><span class="k">${label}</span><b class="${tone}">${body}</b></span>`;
    const ref = data.value > 0 ? data.value : data.rap;
    const cells = [];
    if (data.value > 0 && data.rap > 0) cells.push(cell('RAP', esc(number.format(data.rap))));
    if (data.ru > 0) cells.push(cell('RoUtility', esc(number.format(data.ru))));
    if (best > 0 && ref > 0) {
      const gap = Math.round((best / ref - 1) * 100);
      cells.push(cell(data.value > 0 ? L('Prix contre value', 'Price vs value') : L('Prix contre RAP', 'Price vs RAP'),
        gap ? `${gap > 0 ? '+' : '−'}${esc(number.format(Math.abs(gap)))} %` : L('Pareil', 'Same'), gap <= -5 ? 'good' : gap >= 15 ? 'bad' : ''));
    }
    if (DEMAND[data.demand]) {
      const tone = data.demand >= 3 ? 'good' : data.demand === 2 ? 'mid' : 'bad';
      cells.push(cell(L('Demande', 'Demand'), `<span class="bars" aria-hidden="true">${[0, 1, 2, 3, 4].map(i => `<i class="${i < Math.max(1, data.demand) ? 'on' : ''}" style="height:${3 + i * 2}px"></i>`).join('')}</span>${DEMAND[data.demand]}`, tone));
    }
    if (TREND[data.trend]) cells.push(cell(L('Tendance', 'Trend'), TREND[data.trend], ['bad', 'mid', '', 'good', 'mid'][data.trend]));
    const flags = [];
    if (data.projected) flags.push(`<span class="proj" title="${L('RAP gonflé par des reventes, chiffre peu fiable', 'RAP inflated by resales, unreliable figure')}">${WARN}Projected</span>`);
    if (data.rare && globalThis.RoNoteMarks?.DIAMOND) flags.push(`<span class="rare" title="${L('Objet rare selon Rolimon’s', 'Rare item according to Rolimon’s')}">${globalThis.RoNoteMarks.DIAMOND}</span>`);
    const roliUrl = /^https:\/\/www\.rolimons\.com\/(item|bundle)\/\d+$/.test(data.roliUrl || '') ? data.roliUrl
      : data.roliId ? `https://www.rolimons.com/item/${Number(data.roliId)}` : '';
    return `<style>${CSS}</style><div class="c"><div class="top"><img class="logo" alt="" src="${assetUrl('assets/rolimons-logo.webp')}">
      <div class="main">${ref > 0 ? `<b>${esc(number.format(ref))}</b>` : ''}<span class="k">${data.value > 0 ? 'Value' : ref > 0 ? `RAP · ${L('pas de value', 'no value')}` : L('Pas de value', 'No value')}</span>${flags.join('')}${cells.length === 1 ? cells[0].replace('<span>', '<span class="one">') : ''}</div>
      ${roliUrl ? `<a class="go" href="${roliUrl}" target="_blank" rel="noopener noreferrer" title="${L('Voir sur Rolimon’s', 'View on Rolimon’s')}">Rolimon’s ${ARROW}</a>` : ''}</div>
      ${cells.length > 1 ? `<div class="cells">${cells.join('')}</div>` : ''}</div>`;
  }

  // Où l'encart est posé, et de quoi vérifier qu'il y est toujours.
  let seat = null;

  function place() {
    if (!info?.known) { remove(); return; }
    const panel = document.getElementById('item-info-container-frontend');
    if (!panel) return;
    if (!host) {
      host = document.createElement('div');
      host.dataset.rn = 'item-page';
      host._shadow = host.attachShadow({ mode: 'closed' });
    }
    if (!seat?.holds()) {
      remove();
      // Sous le nom et l'auteur, juste au-dessus de « Best Price ».
      let anchor = panel.querySelector('#item-details');
      if (!anchor) {
        // Panneau que Roblox a changé : au-dessus du nom, et de la rangée entière s'il la partage avec le panier.
        anchor = titleEl();
        if (!anchor?.parentElement) return;
        for (let p = anchor.parentElement; p && p !== panel; p = anchor.parentElement) {
          const css = getComputedStyle(p);
          if (!/flex|grid/.test(css.display) || (css.display.includes('flex') && css.flexDirection.startsWith('column'))) break;
          anchor = p;
        }
      }
      anchor.before(host);
      seat = { holds: () => host.isConnected && host.nextElementSibling === anchor };
    }
    const best = bestPrice();
    if (host._drawn !== info || host._best !== best) { host._shadow.innerHTML = draw(info, best); host._drawn = info; host._best = best; }
  }

  function remove() {
    host?.remove();
    seat = null;
  }

  async function run() {
    timer = null;
    if (!alive() || !enabled) return;
    if (location.href !== lastUrl) { lastUrl = location.href; info = null; infoKey = ''; retryAt = 0; remove(); }
    const item = pageItem();
    if (!item) { remove(); return; }
    const key = keyOf(item);
    if (infoKey === key) { place(); return; }
    if (asking || Date.now() < retryAt) return;
    asking = true;
    try {
      const res = await B.runtime.sendMessage({ type: 'ronote:item-page', ...item });
      if (res?.off) { enabled = false; remove(); return; }
      // Table Rolimon's pas encore chargée : on redemande un peu plus tard.
      if (!res?.ready) { retryAt = Date.now() + 5000; setTimeout(schedule, 5050); return; }
      if (keyOf(pageItem()) !== key) { schedule(); return; }
      info = res; infoKey = key;
      place();
    } catch {
      if (!alive()) return;
      retryAt = Date.now() + 8000; setTimeout(schedule, 8050);
    } finally { asking = false; }
  }

  function schedule() {
    if (dead || timer) return;
    timer = setTimeout(run, 150);
  }

  function shutdown() {
    dead = true;
    observer?.disconnect();
    clearTimeout(timer);
    try { remove(); } catch { /* ignore */ }
  }

  // Roblox navigue parfois sans recharger, et React redessine le panneau :
  // on surveille l'URL et la présence du bloc.
  // Il voit passer chaque mutation de roblox.com : il ne relit l'URL que
  // quand elle change, et ne fait rien du tout hors d'une page d'objet.
  let seenUrl = location.href, onItem = !!pageItem();
  observer = new MutationObserver(() => {
    if (location.href !== seenUrl) { seenUrl = location.href; onItem = !!pageItem(); schedule(); return; }
    if (!onItem || !enabled) return;
    if (!infoKey || (info?.known && (!host?.isConnected || host._best !== bestPrice()))) schedule();
  });
  // Branché seulement sur une page d'objet (RoNoteRoute) ; en partir nettoie le bloc.
  if (globalThis.RoNoteRoute) {
    globalThis.RoNoteRoute.watch(observer, () => !!pageItem(), { childList: true, subtree: true },
      () => { seenUrl = location.href; onItem = !!pageItem(); schedule(); });
  } else observer.observe(document.documentElement, { childList: true, subtree: true });
  schedule();
})();
