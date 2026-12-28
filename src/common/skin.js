/**
 * Le style d'interface (réglage `uiTheme`) du popup, des réglages et du Mass send : neuronal, classic, retro (Roblox 2008), y2017 (Roblox 2017),
 * neko, glass (Liquid Glass) ou void.
 *
 * Script classique dans le <head>, avant toute image : le dernier choix est relu de localStorage pour que la fenêtre
 * s'ouvre d'emblée dans son style. Un seul squelette pour tous, celui de Neuronal (`data-ui=neuronal`, écrit dans les pages) ;
 * un thème n'est qu'une matière posée dessus (`data-matter`) : ses feuilles et son moteur ne sont chargés que si on l'a choisi.
 * Liquid Glass et Void sont du verre (`data-skin=glass`) ; Void est la même chose, d'une autre matière.
 *
 * Les fonds et la texture des studs sont ici : content/page-glass.js peint les mêmes sur Roblox, où ce fichier
 * passe comme script de contenu (sans <script>, il ne fait que les publier).
 */
(() => {
  // Verre : un fond neutre, presque noir, à peine éclairé d'en haut. La matière est dans les pièces, pas derrière elles.
  const CALME = 'radial-gradient(120% 60% at 50% -18%,#23262d,transparent 72%),#0b0c0f';
  // Void : du noir, et l'horizon d'une planète qu'un astre éclaire par-derrière, éteint vers les côtés.
  const VIDE = 'linear-gradient(90deg,#000,transparent 38%,transparent 62%,#000),radial-gradient(90% 60% at 50% 154%,#000 98.6%,rgba(233,231,255,.5) 99.4%,rgba(130,118,226,.24) 100.8%,rgba(96,84,190,.09) 116%,transparent 150%),#000';
  // Un stud vu de dessus, éclairé d'en haut à gauche : en noir et blanc translucides, il prend la couleur de sa brique.
  const STUD = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26"><path d="M0 .5h26M.5 0v26" stroke="#000" stroke-opacity=".09"/><path d="M25.5 0v26M0 25.5h26" stroke="#fff" stroke-opacity=".07"/><circle cx="14.6" cy="15.2" r="8" opacity=".2"/><circle cx="13" cy="13.6" r="8" opacity=".2"/><circle cx="13" cy="12.6" r="7.8" fill="#fff" opacity=".13"/><path d="M5.6 13.4a7.5 7.5 0 0 1 12.6-6.2" fill="none" stroke="#fff" stroke-opacity=".5"/><path d="M20.4 11.8a7.5 7.5 0 0 1-12.6 6.2" fill="none" stroke="#000" stroke-opacity=".22"/></svg>')}")`;
  // L'image choisie par l'utilisateur (options/fond.js), pour un calque : la même ici, sur Roblox et dans l'aperçu. `veil` : la couleur du voile.
  const within = (v, lo, hi, or) => { const n = Number(v ?? or); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or; };
  function photo(image, s = {}, veil = '#000', fixed = true) {
    const dim = within(s.pageBgDim, 0, 90, 60), blur = within(s.pageBgBlur, 0, 24, 0), sat = within(s.pageBgSat, 0, 200, 100), zoom = within(s.pageBgZoom, 100, 300, 100) / 100;
    const at = `${within(s.pageBgX, 0, 100, 50)}% ${within(s.pageBgY, 0, 100, 50)}%`, tone = `color-mix(in srgb,${veil} ${dim}%,transparent)`;
    // Un calque flou déborde de la fenêtre, sinon ses bords s'éclaircissent ; à part (will-change), il défile sans être repeint.
    return `position:${fixed ? 'fixed' : 'absolute'};inset:${-blur * 2}px;z-index:-1;pointer-events:none;will-change:transform;contain:strict;background:linear-gradient(${tone},${tone}),url("${image}") ${at}/cover no-repeat;`
      + `${blur || sat !== 100 ? `filter:${blur ? `blur(${blur}px)` : ''}${sat !== 100 ? ` saturate(${sat}%)` : ''};` : ''}${zoom > 1 ? `transform:scale(${zoom});transform-origin:${at};` : ''}`;
  }
  const picture = (v) => typeof v === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(v);
  globalThis.rnBackdrop = { VIDE, STUD, photo, picture };

  /* Les curseurs, dessinés maison : la flèche, puis la main, chacune avec son point actif. Un thème absent d'ici garde ceux du système. */
  const KITE = 'M4 3.500 27 12.800 17.200 16.800 13 26.700Z';
  const HANDS = {
    neko: [
      [`<g stroke-linejoin="round"><path d="${KITE}" fill="#ff8db6" stroke="#8d1f55" stroke-width="5"/><path d="${KITE}" fill="#ff8db6" stroke="#fff" stroke-width="2.600"/><path d="${KITE}" fill="#ff8db6"/></g><g transform="translate(21 22.500) rotate(-12)" fill="#ff5c99" stroke="#8d1f55" stroke-width="1.200" stroke-linejoin="round"><path d="M0 0C-3-4.500-7.500-4-7 0S-3 4.500 0 0C3-4.500 7.500-4 7 0S3 4.500 0 0Z"/><circle r="1.900" fill="#fff"/></g>`, 3, 2],
      ['<path d="M15.800 1.800c2.500 0 3.800 2 3.700 4.600 1-.9 4-.9 4.600 2 .2 1 .1 1.700-.1 2.400 2.400-.2 4.200 1.600 3.600 4.300-.5 2.300-2 3.300-2.600 5.200C24 25 21 30 15.700 30S7.500 25 6.400 20.300C5.900 18.400 4.300 17.400 3.800 15.100c-.6-2.700 1.200-4.500 3.600-4.300-.2-.7-.3-1.400-.1-2.400.6-2.900 3.600-2.900 4.600-2 0-2.600 1.400-4.600 3.900-4.600Z" fill="#fff" stroke="#8d1f55" stroke-width="1.500" stroke-linejoin="round"/><g fill="#ff8db6"><path d="M15.700 15.500c3.200 0 6 3 6 5.700 0 2.300-1.700 3.300-3.300 3-1-.2-1.700-.4-2.700-.4s-1.700.2-2.700.4c-1.600.3-3.300-.7-3.300-3 0-2.700 2.800-5.700 6-5.700Z"/><ellipse cx="15.700" cy="6.700" rx="1.900" ry="2.600"/><ellipse cx="10" cy="10.300" rx="1.500" ry="2.200" transform="rotate(-14 10 10.300)"/><ellipse cx="21.400" cy="10.300" rx="1.500" ry="2.200" transform="rotate(14 21.400 10.300)"/><ellipse cx="6.900" cy="15" rx="1.300" ry="1.900" transform="rotate(-26 6.900 15)"/><ellipse cx="24.500" cy="15" rx="1.300" ry="1.900" transform="rotate(26 24.500 15)"/></g>', 16, 2]],
    void: [
      [`<path d="${KITE}" fill="#000" stroke="#000" stroke-width="4.500" stroke-linejoin="round" stroke-opacity=".55"/><path d="${KITE}" fill="#050409" stroke="#f1efff" stroke-width="1.500" stroke-linejoin="round"/><path d="M5.500 5 13 23.500" stroke="#9b8cff" stroke-width="1.600" stroke-linecap="round" opacity=".85"/>`, 3, 2],
      [`<g fill="none" transform="rotate(-24 15.500 15)"><ellipse cx="15.500" cy="15" rx="14" ry="5" stroke="#000" stroke-width="3.600" stroke-opacity=".5"/><ellipse cx="15.500" cy="15" rx="14" ry="5" stroke="#a79bff" stroke-width="1.700"/></g><path d="${KITE}" fill="#050409" stroke="#f1efff" stroke-width="1.500" stroke-linejoin="round"/><path d="M2.700 20.700c5 2.200 15.500-1.300 25.600-11.400" fill="none" stroke="#fff" stroke-width="1.900" stroke-linecap="round"/>`, 3, 2]],
    glass: [
      [`<defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".96"/><stop offset="1" stop-color="#cfd8e6" stop-opacity=".5"/></linearGradient></defs><path d="${KITE}" fill="none" stroke="#0b0e14" stroke-opacity=".5" stroke-width="4" stroke-linejoin="round"/><path d="${KITE}" fill="url(#a)" stroke="#fff" stroke-width="1.700" stroke-linejoin="round"/><path d="M8 8 13.300 21.300" stroke="#fff" stroke-width="1.700" stroke-linecap="round"/>`, 3, 2],
      [`<defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="#d9ecff"/><stop offset=".5" stop-color="#55a8ff" stop-opacity=".92"/><stop offset="1" stop-color="#1d6fe0" stop-opacity=".78"/></linearGradient></defs><path d="${KITE}" fill="none" stroke="#0b1a33" stroke-opacity=".55" stroke-width="4" stroke-linejoin="round"/><path d="${KITE}" fill="url(#a)" stroke="#fff" stroke-width="1.700" stroke-linejoin="round"/><path d="M8 8 13.300 21.300" stroke="#fff" stroke-opacity=".9" stroke-width="1.700" stroke-linecap="round"/>`, 3, 2]],
    // Les pixels de 2008.
    retro: [['<g shape-rendering="crispEdges"><path d="M1 1h1v1h-1zM1 2h2v1h-2zM1 3h1v1h-1zM3 3h1v1h-1zM1 4h1v1h-1zM4 4h1v1h-1zM1 5h1v1h-1zM5 5h1v1h-1zM1 6h1v1h-1zM6 6h1v1h-1zM1 7h1v1h-1zM7 7h1v1h-1zM1 8h1v1h-1zM8 8h1v1h-1zM1 9h1v1h-1zM9 9h1v1h-1zM1 10h1v1h-1zM10 10h1v1h-1zM1 11h1v1h-1zM11 11h1v1h-1zM1 12h1v1h-1zM8 12h5v1h-5zM1 13h1v1h-1zM5 13h1v1h-1zM8 13h1v1h-1zM1 14h1v1h-1zM4 14h2v1h-2zM8 14h1v1h-1zM1 15h1v1h-1zM3 15h1v1h-1zM6 15h1v1h-1zM9 15h1v1h-1zM1 16h2v1h-2zM6 16h1v1h-1zM9 16h1v1h-1zM1 17h1v1h-1zM7 17h1v1h-1zM10 17h1v1h-1zM7 18h1v1h-1zM10 18h1v1h-1zM8 19h2v1h-2z"/><path fill="#fff" d="M2 3h1v1h-1zM2 4h2v1h-2zM2 5h3v1h-3zM2 6h4v1h-4zM2 7h5v1h-5zM2 8h6v1h-6zM2 9h7v1h-7zM2 10h8v1h-8zM2 11h9v1h-9zM2 12h6v1h-6zM2 13h3v1h-3zM6 13h2v1h-2zM2 14h2v1h-2zM6 14h2v1h-2zM2 15h1v1h-1zM7 15h2v1h-2zM7 16h2v1h-2zM8 17h2v1h-2zM8 18h2v1h-2z"/></g>', 1, 1], ['<g shape-rendering="crispEdges"><path d="M6 1h2v1h-2zM5 2h1v1h-1zM8 2h1v1h-1zM5 3h1v1h-1zM8 3h1v1h-1zM5 4h1v1h-1zM8 4h1v1h-1zM5 5h1v1h-1zM8 5h1v1h-1zM5 6h1v1h-1zM8 6h3v1h-3zM5 7h1v1h-1zM8 7h1v1h-1zM11 7h3v1h-3zM5 8h1v1h-1zM8 8h1v1h-1zM11 8h1v1h-1zM14 8h2v1h-2zM5 9h1v1h-1zM8 9h1v1h-1zM11 9h1v1h-1zM14 9h1v1h-1zM16 9h1v1h-1zM1 10h3v1h-3zM5 10h1v1h-1zM8 10h1v1h-1zM11 10h1v1h-1zM14 10h1v1h-1zM17 10h1v1h-1zM1 11h1v1h-1zM4 11h2v1h-2zM14 11h1v1h-1zM17 11h1v1h-1zM1 12h1v1h-1zM5 12h1v1h-1zM17 12h1v1h-1zM2 13h1v1h-1zM5 13h1v1h-1zM17 13h1v1h-1zM3 14h1v1h-1zM5 14h1v1h-1zM17 14h1v1h-1zM3 15h1v1h-1zM17 15h1v1h-1zM4 16h1v1h-1zM17 16h1v1h-1zM4 17h1v1h-1zM16 17h1v1h-1zM5 18h1v1h-1zM16 18h1v1h-1zM5 19h1v1h-1zM16 19h1v1h-1zM6 20h1v1h-1zM15 20h1v1h-1zM6 21h1v1h-1zM15 21h1v1h-1zM6 22h10v1h-10z"/><path fill="#fff" d="M6 2h2v1h-2zM6 3h2v1h-2zM6 4h2v1h-2zM6 5h2v1h-2zM6 6h2v1h-2zM6 7h2v1h-2zM9 7h2v1h-2zM6 8h2v1h-2zM9 8h2v1h-2zM12 8h2v1h-2zM6 9h2v1h-2zM9 9h2v1h-2zM12 9h2v1h-2zM15 9h1v1h-1zM6 10h2v1h-2zM9 10h2v1h-2zM12 10h2v1h-2zM15 10h2v1h-2zM2 11h2v1h-2zM6 11h8v1h-8zM15 11h2v1h-2zM2 12h3v1h-3zM6 12h11v1h-11zM3 13h2v1h-2zM6 13h11v1h-11zM4 14h1v1h-1zM6 14h11v1h-11zM4 15h13v1h-13zM5 16h12v1h-12zM5 17h11v1h-11zM6 18h10v1h-10zM6 19h10v1h-10zM7 20h8v1h-8zM7 21h8v1h-8z"/></g>', 7, 1]]
  };
  const CLICK = ':is(a,button,summary,select,label:has(input),[role=button],[role=tab],[role=menuitem],[role=option],[class*="cursor-pointer"],.friends-carousel-tile,input:is([type=checkbox],[type=radio],[type=button],[type=submit])):not(:disabled,[aria-disabled=true])';
  /** Les règles des curseurs d'un thème, ou rien. `--rn-hand` descend jusque dans les panneaux fermés. `over` : sur Roblox, ses propres règles passent sinon devant. */
  globalThis.rnCursor = (ui, over) => {
    if (!Object.hasOwn(HANDS, ui)) return '';
    const [arrow, hand] = HANDS[ui].map(([art, x, y]) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${art}</svg>`)}") ${x} ${y}`);
    return `html{--rn-hand:${hand},pointer;cursor:${arrow},default}${over ? CLICK : `:where(${CLICK})`}{cursor:var(--rn-hand)${over ? '!important' : ''}}`;
  };
  if (!document.currentScript) return;

  // Chaque thème : ses feuilles, dans l'ordre, et le module qui le fait vivre (Classique n'en a pas : rien n'y bouge).
  const LOOKS = {
    neuronal: { sheets: ['synapse.css'], motor: 'synapse.js' }, classic: { sheets: ['classic.css'] }, retro: { sheets: ['clair.css', 'retro.css'], motor: 'glass.js' },
    neko: { sheets: ['clair.css', 'neko.css'], motor: 'neko.js' }, y2017: { sheets: ['clair.css', 'y2017.css'], motor: 'glass.js' },
    glass: { sheets: ['glass.css'], motor: 'glass.js' }, void: { sheets: ['glass.css', 'void.css'], motor: 'glass.js' }
  };
  const root = document.documentElement, me = document.currentScript, at = (f) => new URL(f, me.src).href, worn = {};
  root.dataset.page = me.dataset.page;
  root.style.setProperty('--stud', STUD);
  let now = '', turn = 0, engine = null;
  const logos = () => { for (const img of document.querySelectorAll('img[data-logo]')) img.src = at(`../icons/${now || 'neuronal'}.svg`); };   // le logo de chaque thème (tools/icones.py)
  document.addEventListener('DOMContentLoaded', logos);

  function skin(ui = 'neuronal') {
    if (!Object.hasOwn(LOOKS, ui)) ui = 'neuronal';
    if (now === ui) return;
    const glassy = ui === 'glass' || ui === 'void', { sheets, motor } = LOOKS[ui];
    now = ui;
    logos();
    if (glassy) root.dataset.skin = 'glass'; else delete root.dataset.skin;
    if (ui === 'glass') delete root.dataset.matter; else root.dataset.matter = ui;
    try { localStorage.rnSkin = ui; } catch { /* stockage coupé : un éclair à l'ouverture, rien de plus */ }
    if (glassy) root.style.setProperty('--gl-bg', ui === 'void' ? VIDE : CALME);
    for (const f of sheets) worn[f] ||= put(f);
    for (const [f, sheet] of Object.entries(worn)) sheet.disabled = !sheets.includes(f);
    worn[sheets.at(-1)].onload = () => dispatchEvent(new Event('resize'));   // les tailles viennent de changer : ce qui se place à la main se replace
    // Le moteur du thème précédent s'arrête avant que le suivant parte ; un choix plus récent annule celui-ci.
    const mine = ++turn, next = motor ? import(at(motor)) : Promise.resolve(null);
    engine?.then(m => m?.stop()).catch(() => {});
    engine = next;
    next.then(m => { if (mine === turn) m?.start(); }).catch(() => {});       // sans lui, le thème est juste moins vivant
  }
  function put(file) {
    const sheet = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: at(file) });
    sheet.setAttribute('blocking', 'render');
    document.head.append(sheet);
    return sheet;
  }
  globalThis.rnSkin = skin;

  /** L'image de fond, derrière n'importe quel thème. La feuille porte toute l'image : elle n'est réécrite que si elle change. */
  const wall = document.createElement('style');
  function fond(image, s = {}) {
    const on = picture(image) && s.pageBgApp !== false;
    root.toggleAttribute('data-fond', on);
    const css = on ? `html[data-fond]{background:var(--bg)!important}html[data-fond] :is(body,.canvas,.canvas .react-flow){background:none!important;--xy-background-color:transparent}html[data-fond]::before{content:"";${photo(image, s, 'var(--bg)')}}` : '';
    if (wall.textContent !== css) wall.textContent = css;
    if (!wall.isConnected) document.head.append(wall);
  }
  globalThis.rnFond = fond;
  const mouse = document.createElement('style');
  const local = (globalThis.browser ?? globalThis.chrome)?.storage?.local, got = {};
  const hear = (more) => {
    Object.assign(got, more);
    fond(got.pageBgImage, got.settings);
    mouse.textContent = got.settings?.themeCursor === false ? '' : rnCursor(got.settings?.uiTheme);
    if (!mouse.isConnected) document.head.append(mouse);
  };
  local?.get(['pageBgImage', 'settings']).then(hear).catch(() => {});
  (globalThis.browser ?? globalThis.chrome)?.storage?.onChanged?.addListener((c, area) => {
    if (area === 'local' && (c.pageBgImage || c.settings)) hear({ ...(c.pageBgImage && { pageBgImage: c.pageBgImage.newValue }), ...(c.settings && { settings: c.settings.newValue }) });
  });

  let last = ''; try { last = localStorage.rnSkin || ''; } catch { /* idem */ }
  if (last) skin(last.split(' ')[0]);
})();
