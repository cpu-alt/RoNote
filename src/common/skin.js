/**
 * Le style d'interface (réglage `uiTheme`) du popup, des réglages et du Mass send : neuronal, classic, retro (Roblox 2008),
 * glass (Liquid Glass) ou void.
 *
 * Script classique dans le <head>, avant toute image : le dernier choix est relu de localStorage pour que la fenêtre
 * s'ouvre d'emblée dans son style. Un seul squelette pour tous, celui de Neuronal (`data-ui=neuronal`, écrit dans les pages) ;
 * un thème n'est qu'une matière posée dessus (`data-matter`) : ses feuilles et son moteur ne sont chargés que si on l'a choisi.
 * Liquid Glass et Void sont du verre (`data-skin=glass`) ; Void est la même chose, d'une autre matière.
 *
 * Les fonds du verre et la texture des studs sont ici : content/page-glass.js peint les mêmes sur Roblox, où ce fichier
 * passe comme script de contenu (sans <script>, il ne fait que les publier).
 */
(() => {
  // [le fond, trois lueurs] : presque noir, et de quoi donner au verre des couleurs à rassembler sur ses bords.
  const FONDS = { lac: ['7,8,12', '43,98,255', '136,58,255', '0,178,214'], graphite: ['8,9,11', '112,120,138', '74,80,94', '150,158,174'],
    aube: ['11,7,13', '226,58,150', '124,66,255', '255,112,84'], sauge: ['6,10,10', '16,178,132', '28,110,230', '130,200,96'] };
  const orb = (at, size, c, a) => `radial-gradient(circle ${size}vmax at ${at},rgba(${c},${a}),rgba(${c},${(a * .55).toFixed(2)}) 38%,rgba(${c},0))`;
  const paint = ([deep, one, two = one, three = one]) => `${orb('88% 4%', 42, one, .78)},${orb('8% 58%', 40, two, .66)},${orb('80% 104%', 38, three, .56)},rgb(${deep})`;
  // Void : du noir, et l'horizon d'une planète qu'un astre éclaire par-derrière, éteint vers les côtés.
  const VIDE = 'linear-gradient(90deg,#000,transparent 38%,transparent 62%,#000),radial-gradient(90% 60% at 50% 154%,#000 98.6%,rgba(233,231,255,.5) 99.4%,rgba(130,118,226,.24) 100.8%,rgba(96,84,190,.09) 116%,transparent 150%),#000';
  // Un stud vu de dessus, éclairé d'en haut à gauche : en noir et blanc translucides, il prend la couleur de sa brique.
  const STUD = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26"><path d="M0 .5h26M.5 0v26" stroke="#000" stroke-opacity=".09"/><path d="M25.5 0v26M0 25.5h26" stroke="#fff" stroke-opacity=".07"/><circle cx="14.6" cy="15.2" r="8" opacity=".2"/><circle cx="13" cy="13.6" r="8" opacity=".2"/><circle cx="13" cy="12.6" r="7.8" fill="#fff" opacity=".13"/><path d="M5.6 13.4a7.5 7.5 0 0 1 12.6-6.2" fill="none" stroke="#fff" stroke-opacity=".5"/><path d="M20.4 11.8a7.5 7.5 0 0 1-12.6 6.2" fill="none" stroke="#000" stroke-opacity=".22"/></svg>')}")`;
  globalThis.rnBackdrop = { FONDS, VIDE, STUD, paint };
  if (!document.currentScript) return;

  // Chaque thème : ses feuilles, dans l'ordre, et le module qui le fait vivre (Classique n'en a pas : rien n'y bouge).
  const LOOKS = {
    neuronal: { sheets: ['synapse.css'], motor: 'synapse.js' }, classic: { sheets: ['classic.css'] }, retro: { sheets: ['retro.css'], motor: 'glass.js' },
    glass: { sheets: ['glass.css'], motor: 'glass.js' }, void: { sheets: ['glass.css', 'void.css'], motor: 'glass.js' }
  };
  const root = document.documentElement, me = document.currentScript, at = (f) => new URL(f, me.src).href, worn = {};
  root.dataset.page = me.dataset.page;
  root.style.setProperty('--stud', STUD);
  let now = '', turn = 0, engine = null, watching = false;

  function skin(ui = 'neuronal', bg = 'lac') {
    if (!Object.hasOwn(LOOKS, ui)) ui = 'neuronal';
    if (ui === 'void') bg = 'void';                               // un seul fond, le sien
    else if (!FONDS[bg] && bg !== 'roblox') bg = 'lac';
    if (now === ui + bg) return;
    const same = now.startsWith(ui), glassy = ui === 'glass' || ui === 'void', { sheets, motor } = LOOKS[ui];
    now = ui + bg;
    if (glassy) root.dataset.skin = 'glass'; else delete root.dataset.skin;
    if (ui === 'glass') delete root.dataset.matter; else root.dataset.matter = ui;
    try { localStorage.rnSkin = `${ui} ${bg}`; } catch { /* stockage coupé : un éclair à l'ouverture, rien de plus */ }
    if (glassy) backdrop(bg);
    for (const f of sheets) worn[f] ||= put(f);
    for (const [f, sheet] of Object.entries(worn)) sheet.disabled = !sheets.includes(f);
    worn[sheets.at(-1)].onload = () => dispatchEvent(new Event('resize'));   // les tailles viennent de changer : ce qui se place à la main se replace
    if (same) return;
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
  /** Le fond. « Thème Roblox » : les deux couleurs que content/page-glass.js a lues ; pas encore passé sur Roblox : graphite en attendant. */
  function backdrop(bg) {
    const show = (two) => root.style.setProperty('--gl-bg', paint(two));
    if (bg === 'void') { root.style.setProperty('--gl-bg', VIDE); return; }
    if (bg !== 'roblox') { show(FONDS[bg]); return; }
    const wear = (text) => { if (!/^\d+,\d+,\d+ \d+,\d+,\d+$/.test(text || '') || !now.endsWith('roblox')) return; show(text.split(' ')); try { localStorage.rnRobloxBg = text; } catch { /* idem */ } };
    show(FONDS.graphite);
    try { wear(localStorage.rnRobloxBg); } catch { /* idem */ }
    const store = (globalThis.browser ?? globalThis.chrome)?.storage;
    store?.local?.get('robloxBg').then(got => wear(got?.robloxBg)).catch(() => {});
    if (!watching) { watching = true; store?.onChanged?.addListener((c) => wear(c.robloxBg?.newValue)); }
  }
  globalThis.rnSkin = skin;
  let last = ''; try { last = localStorage.rnSkin || ''; } catch { /* idem */ }
  if (last) skin(...last.split(' '));
})();
