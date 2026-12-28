/**
 * ==========================================================================
 *  TON IMAGE EN FOND DE ROBLOX
 * --------------------------------------------------------------------------
 *  L'image importée dans Réglages › Apparence (clé de stockage `pageBgImage`,
 *  une data: URL JPEG) posée derrière toutes les pages de roblox.com.
 *
 *  Seul `body` est opaque chez Roblox : on le rend transparent et l'image
 *  vit dans un calque fixe (body::before) derrière le contenu. Un voile de la
 *  couleur du thème par-dessus garde le texte lisible, en clair comme en
 *  sombre ; sa couleur est lue sur la page avant qu'on y touche.
 *
 *  La politique de sécurité de Roblox accepte les images `data:` (img-src),
 *  pas les `blob:` : l'image reste donc en data: URL.
 *
 *  Réglages lus :
 *    pageBgDim   force du voile, en %   (0 à 90)
 *    pageBgBlur  flou de l'image, en px (0 à 24)
 *    uiTheme     « glass » : la barre du haut, le menu, la ligne du trade ouvert,
 *                les cartes et les boutons de Roblox deviennent du verre, au lieu
 *                de garder la couleur opaque du thème Roblox par-dessus l'image
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnPageBg) return;
  globalThis.__rnPageBg = true;

  let dead = false, image = '', settings = {}, style = null, glass = null, veil = null;
  const alive = () => {
    if (dead) return false;
    try { if (B?.runtime?.id) return true; } catch { /* invalidated */ }
    dead = true; style?.remove(); glass?.remove();
    return false;
  };
  const valid = (v) => typeof v === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(v);
  const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

  /** La couleur de fond du thème, lue avant qu'on la retire. */
  function themeColor() {
    if (veil) return veil;
    const c = getComputedStyle(document.body).backgroundColor;
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c || '');
    if (m && (m[4] === undefined || Number(m[4]) > 0.5)) return (veil = `${m[1]},${m[2]},${m[3]}`);
    return document.body.classList.contains('light-theme') ? '255,255,255' : '25,27,29';
  }

  function apply() {
    if (!alive()) return;
    if (!valid(image)) { style?.remove(); glass?.remove(); return; }
    // Les feuilles de style de Roblox d'abord : sans elles, pas de couleur de thème à lire.
    if (!document.body || document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', apply, { once: true }); return; }
    const color = themeColor();
    const dim = clamp(settings.pageBgDim, 0, 90, 60) / 100;
    const blur = clamp(settings.pageBgBlur, 0, 24, 0);
    if (!style) { style = document.createElement('style'); style.dataset.rn = 'page-bg'; }
    // Le calque déborde de la fenêtre quand il est flou : sans ça, le flou
    // laisse un liseré clair sur les bords.
    // Calque à part (will-change) : le défilement le déplace sans le repeindre,
    // flou compris. La règle, qui porte toute l'image, n'est réécrite que si
    // elle change : sinon le navigateur réanalyserait des centaines de Ko.
    const css = `
      html body{background:transparent!important}
      html body::before{content:"";position:fixed;inset:${-blur * 2}px;z-index:-1;pointer-events:none;
        will-change:transform;contain:strict;
        background:linear-gradient(rgba(${color},${dim}),rgba(${color},${dim})),url("${image}") center/cover no-repeat;
        ${blur ? `filter:blur(${blur}px);` : ''}}`;
    if (style.textContent !== css) style.textContent = css;
    if (!style.isConnected) (document.head || document.documentElement).append(style);
    if (settings.uiTheme !== 'glass') { glass?.remove(); return; }
    if (!glass) { glass = document.createElement('style'); glass.dataset.rn = 'page-glass'; }
    glass.textContent = glassCss(document.body.classList.contains('light-theme'));
    if (!glass.isConnected) (document.head || document.documentElement).append(glass);
  }

  /**
   * Des pièces nommées une à une, pas les couleurs du thème Roblox d'un bloc : une fenêtre qu'on ne connaît pas
   * deviendrait transparente sans flou, texte sur texte. Le dépoli est réservé à ce qui est seul à l'écran ;
   * les cartes, par centaines, sont seulement translucides (défilement).
   */
  function glassCss(light) {
    const tint = light ? '255,255,255' : '16,21,37', drop = light ? '255,255,255' : '238,243,255';
    const rim = `inset .4px 1px 1px rgba(255,255,255,${light ? .9 : .5}),inset -.4px -1px 1px rgba(255,255,255,${light ? .5 : .17})`;
    const frost = (a, b) => `background:rgba(${tint},${a})!important;backdrop-filter:blur(${b}px) saturate(1.4)`;
    const goutte = (a) => `background:linear-gradient(rgba(${drop},${a}),rgba(${drop},${(a * .45).toFixed(2)}))!important`;
    const spring = 'linear(0,.103,.331,.589,.815,.98,1.08,1.12,1.12,1.1,1.07,1.04,1.01,.996,.987,.984,.986,.989,.993,.997,1)';
    const btn = ':is(.trades-react,.content) :is(button.foundation-web-button,button[class*="bg-shift-"],button[class*="bg-inverse-surface"],.topic-container .topic)';
    return `
      .rbx-header.navbar-fixed-top::before{content:""!important;display:block!important;position:absolute;inset:0;z-index:-1;backdrop-filter:blur(20px) saturate(1.4)}
      .rbx-header.navbar-fixed-top{background:rgba(${tint},.5)!important;border-color:transparent!important;box-shadow:inset 0 -1px 0 rgba(255,255,255,.12)}
      .rbx-header .navbar-search{background:none!important}
      .left-nav{${frost(.44, 22)};box-shadow:inset -1px 0 0 rgba(255,255,255,.12)}
      .left-nav a{border-radius:14px!important}
      .left-nav a[class*="bg-shift-"]{${goutte(.24)};box-shadow:${rim},0 3px 10px rgba(0,0,0,.18)}

      .trade-row-list .trade-row{border-radius:16px;transition:background .18s,box-shadow .18s,scale .5s ${spring}}
      .trade-row-list .trade-row .trade-row-divider{visibility:hidden}
      .trade-row-list .trade-row:hover{background:rgba(${drop},.09)!important}
      .trade-row-list .trade-row.selected{${goutte(.26)};backdrop-filter:blur(16px) saturate(1.4);box-shadow:${rim},0 6px 18px rgba(0,0,0,.2)}

      .item-card-thumb-container{background:rgba(${drop},.1)!important;border-radius:16px!important;box-shadow:${rim}}
      .item-card-thumb-container>.thumbnail-2d-container{background:none!important;border-radius:16px!important}
      .catalog-header{${frost(.5, 20)};border-radius:0 0 18px 18px}
      .catalog-header :is(.search-bars,.topic-container){background:none!important}

      .foundation-web-menu,section.react-chat-dialog-shell,section.react-chat-top-radius{${frost(.62, 24)};box-shadow:${rim},0 18px 44px rgba(0,0,0,.36)}
      .react-chat-dialog-header,div.react-chat-top-radius{background:none!important}

      ${btn}{box-shadow:${rim},0 2px 6px rgba(0,0,0,.16);transition:scale .5s ${spring},background .18s,filter .18s}
      @media (prefers-reduced-motion:no-preference){
        ${btn}:not(:disabled):hover{scale:1.05}
        ${btn}:not(:disabled):active{scale:.94;transition-duration:.09s}
        .trade-row-list .trade-row:active{scale:.98;transition-duration:.09s}
        .left-nav a .icon{transition:scale .5s ${spring}}
        .left-nav a:hover .icon{scale:1.18}
        .left-nav a:active .icon{scale:.88;transition-duration:.09s}
      }`;
  }

  if (alive()) B.storage?.local?.get(['pageBgImage', 'settings']).then(got => {
    image = got?.pageBgImage || '';
    settings = got?.settings || {};
    apply();
  }).catch(() => {});
  if (alive()) B.storage?.onChanged?.addListener((changes, area) => {
    if (area !== 'local' || dead) return;
    if (!changes.pageBgImage && !changes.settings) return;
    if (changes.pageBgImage) image = changes.pageBgImage.newValue || '';
    if (changes.settings) {
      const next = changes.settings.newValue || {};
      if (next.pageBgDim === settings.pageBgDim && next.pageBgBlur === settings.pageBgBlur && next.uiTheme === settings.uiTheme && !changes.pageBgImage) { settings = next; return; }
      settings = next;
    }
    apply();
  });
})();
