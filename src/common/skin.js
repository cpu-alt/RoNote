/**
 * Le style d'interface (réglage `uiTheme`) du popup et des réglages : neuronal, classic, ou glass (Liquid Glass).
 *
 * Script classique dans le <head>, avant toute image : le dernier choix est relu de localStorage pour que la fenêtre
 * s'ouvre d'emblée dans son style. Le verre se pose PAR-DESSUS Neuronal (`data-ui=neuronal` reste, `data-skin=glass`
 * s'ajoute) ; sa feuille et son script ne sont chargés que si on l'a choisi.
 *
 * Les fonds du verre sont ici, en deux couleurs chacun : content/page-glass.js peint les mêmes sur Roblox, où ce fichier
 * passe comme script de contenu (sans <script>, il ne fait que les publier).
 */
(() => {
  // [le fond, la lumière] : une couleur profonde et une lueur en haut, rien d'autre.
  const FONDS = { lac: ['15,19,31', '40,62,104'], graphite: ['17,18,21', '54,57,66'], aube: ['23,16,29', '82,50,88'], sauge: ['13,21,20', '36,74,68'] };
  const paint = ([deep, soft]) => `radial-gradient(110% 80% at 72% -10%,rgb(${soft}),rgba(${soft},0) 72%),radial-gradient(80% 60% at 4% 108%,rgba(${soft},.42),rgba(${soft},0) 72%),rgb(${deep})`;
  globalThis.rnBackdrop = { FONDS, paint };
  if (!document.currentScript) return;

  const root = document.documentElement, me = document.currentScript, at = (f) => new URL(f, me.src).href;
  root.dataset.page = me.dataset.page;
  let link = null, glass = null, now = '', watching = false;

  function skin(ui = 'neuronal', bg = 'lac') {
    if (!FONDS[bg] && bg !== 'roblox') bg = 'lac';
    if (now === ui + bg) return;
    now = ui + bg;
    const on = ui === 'glass';
    root.dataset.ui = on ? 'neuronal' : ui;
    root.toggleAttribute('data-skin', on);
    try { localStorage.rnSkin = `${ui} ${bg}`; } catch { /* stockage coupé : un éclair à l'ouverture, rien de plus */ }
    if (link) link.disabled = !on;
    if (!on) { glass?.then(m => m.stop()); return; }
    root.dataset.skin = 'glass';
    backdrop(bg);
    if (!link) {
      link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: at('glass.css') });
      link.setAttribute('blocking', 'render');
      document.head.append(link);
    }
    link.onload = () => dispatchEvent(new Event('resize'));   // les tailles viennent de changer : ce qui se place à la main se replace
    glass ||= import(at('glass.js'));
    glass.then(m => { if (root.dataset.skin === 'glass') m.start(); }).catch(() => {});   // sans lui, le verre est juste moins vivant
  }
  /** Le fond. « Thème Roblox » : les deux couleurs que content/page-glass.js a lues ; pas encore passé sur Roblox : graphite en attendant. */
  function backdrop(bg) {
    const put = (two) => root.style.setProperty('--gl-bg', paint(two));
    if (bg !== 'roblox') { put(FONDS[bg]); return; }
    const wear = (text) => { if (!/^\d+,\d+,\d+ \d+,\d+,\d+$/.test(text || '') || !now.endsWith('roblox')) return; put(text.split(' ')); try { localStorage.rnRobloxBg = text; } catch { /* idem */ } };
    put(FONDS.graphite);
    try { wear(localStorage.rnRobloxBg); } catch { /* idem */ }
    const store = (globalThis.browser ?? globalThis.chrome)?.storage;
    store?.local?.get('robloxBg').then(got => wear(got?.robloxBg)).catch(() => {});
    if (!watching) { watching = true; store?.onChanged?.addListener((c) => wear(c.robloxBg?.newValue)); }
  }
  globalThis.rnSkin = skin;
  let last = ''; try { last = localStorage.rnSkin || ''; } catch { /* idem */ }
  if (last) skin(...last.split(' '));
})();
