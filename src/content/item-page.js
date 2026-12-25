/**
 * ==========================================================================
 *  LA COTE SUR LA PAGE D'UN OBJET ROBLOX
 * --------------------------------------------------------------------------
 *  Sur /catalog/{id} et /bundles/{id}, une rangée « Value » (ou « RAP » sans
 *  value) au-dessus de « Best Price », écrite comme elle : le chiffre, puis une
 *  petite ligne avec la demande, la tendance et le lien Rolimon's, là où
 *  Roblox met « See More Resellers ». Seuls les objets du catalogue Rolimon's
 *  (les limiteds) sont concernés.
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
    if ((changes.roli || changes.routility) && enabled) { infoKey = ''; retryAt = 0; schedule(); }
  });

  // Les tailles de la rangée « Best Price » de Roblox, relevées sur la page (25/12).
  const CSS = `
    :host{display:block;color:inherit}
    a{color:inherit;text-decoration:none} a:hover .v,.go:hover{text-decoration:underline;text-underline-offset:3px} a:focus-visible{outline:2px solid #5f82ff;outline-offset:2px;border-radius:4px}
    .l1{display:flex;align-items:center;gap:7px;min-height:23px} .l1>a{display:inline-flex;align-items:center;gap:7px}
    .logo{width:16px;height:16px;object-fit:contain;display:block} .v{font-size:20px;line-height:23px;font-weight:700}
    .l2{display:flex;flex-wrap:wrap;gap:1px 0;margin-top:5px;font-size:12px;line-height:15px} .l2>*+*::before{content:'·';display:inline-block;width:13px;text-align:center;opacity:.6;font-weight:400}
    .go{font-weight:600}
    .m{display:none;font-size:13px} @media (max-width:767px){.m{display:inline}}   /* étroit : Roblox cache la colonne des libellés de prix */
    .proj{display:inline-flex;align-items:center;gap:4px;color:color-mix(in srgb,#f0a800 82%,currentColor);font-size:13px;font-weight:600} .proj svg,.rare svg{width:14px;height:14px;display:block}`;

  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

  const WARN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8 1 14h14L8 1.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 6.4v3.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="11.9" r=".95" fill="currentColor"/></svg>';

  function draw(data) {
    const flags = [];
    if (data.projected) flags.push(`<span class="proj" title="${L('RAP gonflé par des reventes, chiffre peu fiable', 'RAP inflated by resales, unreliable figure')}">${WARN}Projected</span>`);
    if (data.rare && globalThis.RoNoteMarks?.DIAMOND) flags.push(`<span class="rare" title="${L('Objet rare selon Rolimon’s', 'Rare item according to Rolimon’s')}">${globalThis.RoNoteMarks.DIAMOND}</span>`);
    const url = /^https:\/\/www\.rolimons\.com\/(item|bundle)\/\d+$/.test(data.roliUrl || '') ? data.roliUrl
      : data.roliId ? `https://www.rolimons.com/item/${Number(data.roliId)}` : '';
    const link = (cls, body) => url ? `<a class="${cls}" href="${url}" target="_blank" rel="noopener noreferrer">${body}</a>` : `<span class="${cls}">${body}</span>`;
    const more = [];
    if (data.value > 0) { if (data.rap > 0) more.push(`RAP ${esc(number.format(data.rap))}`); } else if (data.rap > 0) more.push(L('Pas de value', 'No value'));
    if (data.ru > 0) more.push(`RoUtility ${esc(number.format(data.ru))}`);
    if (DEMAND[data.demand]) more.push(`${L('Demande', 'Demand')}${fr ? ' :' : ':'} ${DEMAND[data.demand].toLowerCase()}`);
    if (TREND[data.trend]) more.push(TREND[data.trend]);
    return `<style>${CSS}</style><div class="l1">${link('', `<img class="logo" alt="" src="${assetUrl('assets/rolimons-logo.webp')}"><span class="v">${esc(number.format(data.value > 0 ? data.value : data.rap))}</span>`)}<span class="m">${data.value > 0 ? 'Value' : 'RAP'}</span>${flags.join('')}</div>
      <div class="l2">${more.map(m => `<span>${m}</span>`).join('')}${url ? link('go', L('Voir sur Rolimon’s', 'View on Rolimon’s')) : ''}</div>`;
  }

  let row = null;      // la rangée posée dans la liste de Roblox

  function place() {
    if (!info?.known || !(info.value > 0 || info.rap > 0)) { remove(); return; }
    const list = document.querySelector('#item-info-container-frontend #item-details');
    if (!list?.firstElementChild) return;
    if (!host) {
      host = document.createElement('div');
      host._shadow = host.attachShadow({ mode: 'closed' });
      // Les classes de Roblox : colonnes, couleurs et espacements sont les siens, dans ses deux thèmes.
      row = document.createElement('div');
      row.dataset.rn = 'item-page';
      row.className = 'item-info-row-container';
      row.innerHTML = '<div class="text-label row-label price-label"></div><div class="row-content"></div>';
      row.lastChild.append(host);
    }
    if (list.firstElementChild !== row) list.prepend(row);
    if (host._drawn !== info) { row.firstChild.textContent = info.value > 0 ? 'Value' : 'RAP'; host._shadow.innerHTML = draw(info); host._drawn = info; }
  }

  function remove() { row?.remove(); }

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
    timer = setTimeout(run, 40);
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
    if (!infoKey || (info?.known && !host?.isConnected)) schedule();
  });
  // Branché seulement sur une page d'objet (RoNoteRoute) ; en partir nettoie le bloc.
  if (globalThis.RoNoteRoute) {
    globalThis.RoNoteRoute.watch(observer, () => !!pageItem(), { childList: true, subtree: true },
      () => { seenUrl = location.href; onItem = !!pageItem(); schedule(); });
  } else observer.observe(document.documentElement, { childList: true, subtree: true });
  schedule();
})();
