/**
 * Le style d'interface (réglage `uiTheme`) du popup et des réglages : neuronal, classic, ou glass (Liquid Glass).
 *
 * Script classique dans le <head>, avant toute image : le dernier choix est relu de localStorage pour que la fenêtre
 * s'ouvre d'emblée dans son style. Le verre se pose PAR-DESSUS Neuronal (`data-ui=neuronal` reste, `data-skin=glass`
 * s'ajoute) ; sa feuille et son script ne sont chargés que si on l'a choisi.
 */
(() => {
  const root = document.documentElement, me = document.currentScript, at = (f) => new URL(f, me.src).href;
  const FONDS = ['lac', 'aube', 'sauge', 'graphite', 'roblox'];
  root.dataset.page = me.dataset.page;
  let link = null, glass = null, now = '', watching = false;

  function skin(ui = 'neuronal', bg = 'lac') {
    if (!FONDS.includes(bg)) bg = 'lac';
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
  /** Le fond. « Thème Roblox » : celui que content/page-glass.js a peint ; pas encore passé sur Roblox : graphite en attendant. */
  function backdrop(bg) {
    const put = (url) => root.style.setProperty('--gl-bg', `url("${url}")`);
    if (bg !== 'roblox') { put(at(`../assets/glass/${bg}.webp`)); return; }
    let mine = ''; try { mine = localStorage.rnRobloxBg || ''; } catch { /* idem */ }
    put(mine || at('../assets/glass/graphite.webp'));
    const wear = (url) => { if (!/^data:image\/svg\+xml,[\w%.!~*'()-]+$/.test(url || '') || !now.endsWith('roblox')) return; put(url.replaceAll("'", '%27')); try { localStorage.rnRobloxBg = url; } catch { /* idem */ } };
    const store = (globalThis.browser ?? globalThis.chrome)?.storage;
    store?.local?.get('robloxBg').then(got => wear(got?.robloxBg)).catch(() => {});
    if (!watching) { watching = true; store?.onChanged?.addListener((c) => wear(c.robloxBg?.newValue)); }
  }
  globalThis.rnSkin = skin;
  let last = ''; try { last = localStorage.rnSkin || ''; } catch { /* idem */ }
  if (last) skin(...last.split(' '));
})();
