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
    // À côté de la barre latérale, le calque prend la taille des deux fenêtres réunies (`--rn-bw`, `--rn-bh`) et chacune n'en montre que son bout :
    // `--rn-bl:auto` l'accroche à droite, à `--rn-bx` du bord. En bas, toujours : c'est par là que les deux s'alignent (content/page-bg.js, `frame`).
    const out = -blur * 2, box = fixed ? `inset:auto calc(${out}px - var(--rn-bx,0px)) ${out}px var(--rn-bl,${out}px);width:calc(max(100%,var(--rn-bw,0px)) + ${-2 * out}px);height:calc(max(100%,var(--rn-bh,0px)) + ${-2 * out}px)` : `inset:${out}px`;
    // Un calque flou déborde de la fenêtre, sinon ses bords s'éclaircissent ; à part (will-change), il défile sans être repeint.
    return `position:${fixed ? 'fixed' : 'absolute'};${box};z-index:-1;pointer-events:none;will-change:transform;contain:strict;background:linear-gradient(${tone},${tone}),url("${image}") ${at}/cover no-repeat;`
      + `${blur || sat !== 100 ? `filter:${blur ? `blur(${blur}px)` : ''}${sat !== 100 ? ` saturate(${sat}%)` : ''};` : ''}${zoom > 1 ? `transform:scale(${zoom});transform-origin:${at};` : ''}`;
  }
  /** Un fond clair s'écrit en noir : sous une image sombre, il faut un voile franc pour lire. `color` : « r,g,b ». */
  const pale = (color) => color.split(',').reduce((n, v) => n + Number(v), 0) > 420;
  const legible = (s, color) => pale(color) ? { ...s, pageBgDim: Math.max(72, Number(s.pageBgDim) || 0) } : s;
  const picture = (v) => typeof v === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(v);
  globalThis.rnBackdrop = { VIDE, STUD, photo, picture, legible };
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
  const wall = document.createElement('style'), got = {};
  let share = () => {};                                          // la barre latérale : dire sa taille aux pages Roblox (`beside`)
  function fond(image, s = {}) {
    const on = picture(image) && s.pageBgApp !== false;
    // Le popup et la barre latérale sont posés contre Roblox : même voile que lui (`robloxVeil`), sauf s'il est clair et nous sombres, ou l'inverse.
    const v = got.robloxVeil, same = root.dataset.page === 'popup' && /^\d+,\d+,\d+$/.test(v || '') && pale(v) === (LOOKS[s.uiTheme] || LOOKS.neuronal).sheets.includes('clair.css');
    if (same) s = legible(s, v);
    root.toggleAttribute('data-fond', on);
    const css = on ? `html[data-fond]{background:var(--bg)!important}html[data-fond] :is(body,.canvas,.canvas .react-flow){background:none!important;--xy-background-color:transparent}html[data-fond][data-page=popup]:is([data-matter=neuronal],[data-matter=classic],[data-matter=void]){--dim:#dee0e7;--faint:#c8cbd4}html[data-fond]::before{content:"";${photo(image, s, same ? `rgb(${v})` : 'var(--bg)')}}` : '';
    if (wall.textContent !== css) wall.textContent = css;
    if (!wall.isConnected) document.head.append(wall);
    share();
  }
  globalThis.rnFond = fond;
  const mouse = document.createElement('style');
  const local = (globalThis.browser ?? globalThis.chrome)?.storage?.local;
  const hear = (more) => {
    Object.assign(got, more);
    fond(got.pageBgImage, got.settings);
    mouse.textContent = got.settings?.themeCursor === false ? '' : rnCursor(got.settings?.uiTheme);
    if (!mouse.isConnected) document.head.append(mouse);
  };
  local?.get(['pageBgImage', 'settings', 'robloxVeil']).then(hear).catch(() => {});
  (globalThis.browser ?? globalThis.chrome)?.storage?.onChanged?.addListener((c, area) => {
    if (area === 'local' && (c.pageBgImage || c.settings || c.robloxVeil)) hear({ ...(c.robloxVeil && { robloxVeil: c.robloxVeil.newValue }), ...(c.pageBgImage && { pageBgImage: c.pageBgImage.newValue }), ...(c.settings && { settings: c.settings.newValue }) });
  });

  /**
   * Barre latérale : elle ouvre un fil vers chaque page Roblox de sa fenêtre et lui dit sa taille ; la page répond par celle de l'image
   * à partager. La barre fermée, le fil casse et la page le sait. Un onglet qui se charge demande le sien (`ronote:beside`).
   */
  function beside() {
    const B = globalThis.browser ?? globalThis.chrome, wires = new Map();
    let win = null, left = false, whole = null;
    const size = () => ({ w: root.hasAttribute('data-fond') ? innerWidth * devicePixelRatio : 0, h: innerHeight * devicePixelRatio, left });
    const hang = () => {
      for (const [k, v] of [['--rn-bw', whole?.w], ['--rn-bh', whole?.h], ['--rn-bx', !left && whole?.rest]]) v ? root.style.setProperty(k, `${v / devicePixelRatio}px`) : root.style.removeProperty(k);
      whole && !left ? root.style.setProperty('--rn-bl', 'auto') : root.style.removeProperty('--rn-bl');
    };
    const join = (id, asked) => {
      wires.get(id)?.disconnect();
      const wire = B.tabs.connect(id, { name: 'ronote-beside', frameId: 0 });
      wires.set(id, wire);
      wire.onMessage.addListener(m => { whole = m?.w > 0 && m?.h > 0 ? m : null; hang(); });
      wire.onDisconnect.addListener(() => { void B.runtime.lastError; if (wires.get(id) === wire) wires.delete(id); });
      wire.postMessage({ ...size(), whole, asked });
    };
    let said = '';
    share = () => { const s = size(), key = JSON.stringify(s); if (key === said) return; said = key; for (const w of wires.values()) w.postMessage({ ...s, whole }); };
    addEventListener('resize', () => { hang(); share(); });
    B.runtime.onMessage.addListener((m, from) => { if (m?.type === 'ronote:beside' && win != null && from.tab?.windowId === win) join(from.tab.id, true); });
    (async () => {
      const w = await B.windows.getCurrent();
      left = globalThis.mozInnerScreenX != null ? mozInnerScreenX - screenX < outerWidth / 2 : (await chrome.sidePanel?.getLayout?.().catch(() => null))?.side === 'left';
      win = w.id;
      for (const t of await B.tabs.query({ windowId: win, url: 'https://www.roblox.com/*' })) join(t.id, false);
    })().catch(() => {});
  }
  if (new URLSearchParams(location.search).has('panel')) beside();

  let last = ''; try { last = localStorage.rnSkin || ''; } catch { /* idem */ }
  if (last) skin(last.split(' ')[0]);
})();
