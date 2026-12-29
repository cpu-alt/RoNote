/**
 * ==========================================================================
 *  LIQUID GLASS SUR ROBLOX
 * --------------------------------------------------------------------------
 *  Quand le style « Liquid Glass » ou « Void » est choisi (réglage `uiTheme`), les pages
 *  Roblox et les panneaux que RoNote y pose passent en verre. « Roblox 2008 » passe par
 *  les mêmes portes avec une autre feuille (`oldPage`), et toujours en clair.
 *
 *  Il suit le thème officiel. Roblox peint tout avec ses jetons de couleur
 *  (`--color-surface-0` à `-300`), qui changent avec le thème du compte, ceux
 *  de Roblox Plus compris. On ne connaît donc aucun thème par son nom : on lit
 *  ces jetons sur la page, on en tire la teinte du verre, et on les rend
 *  translucides DANS le contenu. Un thème qui sort demain est déjà couvert.
 *  Hors du contenu (fenêtres, menus), les jetons restent opaques, sauf ce qui
 *  est nommé ici et reçoit un vrai flou : jamais de texte sur du texte.
 *
 *  Léger d'abord. Un flou se recalcule à chaque image et laissait des coutures
 *  sur les grands tableaux (28 déc.) : il est réservé à ce qui s'ouvre PAR-DESSUS
 *  la page. Le reste n'a rien à flouter, le fond étant un simple dégradé : une
 *  teinte et une arête suffisent. Le menu et la liste des communautés flottent,
 *  peints par un `::before` en retrait, sans bouger la mise en page de Roblox.
 *
 *  Posé avant la première image : attendre la fin du HTML pour lire le thème
 *  montrait le Roblox d'origine pendant une seconde (28 déc.). Les couleurs lues
 *  à la dernière visite (`robloxLook`) servent d'emblée, puis on vérifie.
 *
 *  Le fond reste celui de Roblox, uni : la matière est dans ce qu'on touche
 *  (`gel`), pas derrière. Une image importée (content/page-bg.js) passe devant.
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome, G = globalThis.rnGlass, sky = globalThis.rnBackdrop;
  if (!B || !G || !sky || globalThis.__rnPageGlass) return;
  globalThis.__rnPageGlass = true;

  /* Les panneaux de RoNote vivent dans des racines fermées : on les note à leur naissance (ce script passe le premier). Une
     seule feuille, vide tant que le verre est éteint, adoptée par toutes : elle survit quand un panneau se redessine.
     shortcut: Firefox refuse ces feuilles depuis une extension, ses panneaux gardent leur fond ; à revoir quand il les accepte. */
  const roots = new WeakMap(), coat = new CSSStyleSheet(), born = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = born.call(this, init);
    roots.set(this, root);
    root.addEventListener('load', dress, true);                    // Neko : les photos des panneaux
    try { root.adoptedStyleSheets = [...root.adoptedStyleSheets, coat]; } catch { /* Firefox */ }
    return root;
  };

  let settings = {}, style = null, kill = null, themes = null, seen = null, look = '', glass = null, dead = false;
  const alive = () => { try { if (!dead && B.runtime?.id) return true; } catch { /* extension rechargée */ } if (!dead) { dead = true; off(); } return false; };

  /* -------------------------------- couleurs ------------------------------- */

  let pen;
  /** N'importe quelle couleur CSS en [r, g, b], ou null si elle est vide, illisible ou translucide. */
  function rgb(value) {
    if (!value?.trim() || !CSS.supports('color', value)) return null;
    pen ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    pen.clearRect(0, 0, 1, 1); pen.fillStyle = value; pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    return a > 200 ? [r, g, b] : null;
  }
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const light = ([r, g, b]) => r * .3 + g * .59 + b * .11 > 140;

  /** Le thème en trois couleurs : la page, sa surface la plus vive, l'accent. */
  function palette() {
    const s = getComputedStyle(document.body), get = (...names) => { for (const n of names) { const c = rgb(s.getPropertyValue(n)); if (c) return c; } return null; };
    const bright = document.body.classList.contains('light-theme');
    const page = get('--color-surface-0') || (bright ? [255, 255, 255] : [18, 18, 21]);
    return { page, high: get('--color-surface-300', '--color-surface-200') || page, accent: get('--color-action-emphasis-background', '--color-system-emphasis') || [51, 95, 255] };
  }

  /* --------------------------------- feuille ------------------------------- */

  function sheet(p) {
    const pale = light(p.page);                                  // le verre prend la teinte du thème du compte
    const tint = pale ? mix([255, 255, 255], p.high, .3) : mix([14, 15, 20], mix(p.page, [0, 0, 0], .25), .75);
    const shine = pale ? '255,255,255' : String(mix([240, 244, 255], p.accent, .08));
    if (settings.uiTheme === 'void' && !pale) return hollow();
    const v = { tint, shine, pale,
      rim: `inset .4px 1px 1px rgba(255,255,255,${pale ? .95 : .48}),inset -.4px -1px 1px rgba(255,255,255,${pale ? .6 : .16})${pale ? ',inset 0 0 0 1px rgba(20,24,40,.07)' : ''}`,
      edge: pale ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.12)' };
    v.frost = (a, blur) => `background:rgba(${tint},${a})!important;backdrop-filter:blur(${blur}px) saturate(1.4)`;
    // La lentille (common/glass-core.js) veut un flou court : plus fort, il efface la déviation du bord.
    v.lens = (a, blur) => `background:rgba(${tint},${a})!important;backdrop-filter:blur(${blur}px) var(--gl-lens,saturate(1.5))`;
    v.pane = `background:rgba(${tint},${pale ? .4 : .5});backdrop-filter:blur(9px) var(--gl-under,saturate(1.5))`;
    v.glow = (size) => `radial-gradient(${size}px circle at var(--mx,-400px) var(--my,-400px),rgba(255,255,255,${pale ? .5 : .16}),transparent)`;
    v.drop = (a) => `background:linear-gradient(rgba(${shine},${pale ? .8 : a}),rgba(${shine},${pale ? .5 : (a * .45).toFixed(2)}))!important`;
    v.card = `background:rgba(${shine},${pale ? .42 : .09})!important`;
    /** Un bouton : du verre clair et épais. Tout est sur la tranche : un fil de lumière en haut à gauche, qui ressort en bas à droite, et l'épaisseur qui luit en dedans. `c` teinte la masse. */
    const w = (a) => `rgba(255,255,255,${a})`, dark = (a) => `rgba(${pale ? '30,40,70' : '0,0,0'},${a})`;
    v.gel = (c, a = .8) => `background:radial-gradient(80px circle at var(--mx,-200px) var(--my,-200px),${w(c || !pale ? .26 : .8)},transparent),linear-gradient(${w(c ? .16 : pale ? .5 : .07)},${w(0)} 55%,${w(c ? .12 : pale ? .4 : .05)}),rgba(${c || (pale ? '110,122,146' : '255,255,255')},${c ? a : pale ? .13 : .1})!important;
      border-color:transparent!important;box-shadow:inset 1px 1px .6px -.3px ${w(pale && !c ? 1 : .85)},inset -1px -1px .6px -.3px ${w(pale && !c ? 1 : .55)},inset 0 0 0 .75px ${pale && !c ? dark(.12) : w(.15)},
        inset 3px 4px 7px -5px ${w(.75)},inset -3px -4px 7px -5px ${w(.5)},inset 0 0 9px ${w(c ? .2 : .1)},0 8px 18px -8px ${c ? `rgba(${c},.55)` : dark(pale ? .35 : .7)},0 1px 3px ${dark(pale ? .12 : .3)}`;
    // Creusé : là où l'on écrit.
    v.well = `background:rgba(${pale ? '30,40,70,.06' : '0,0,0,.26'})!important;box-shadow:inset 0 2px 5px rgba(0,0,0,${pale ? .12 : .4}),inset 0 0 0 .75px ${pale ? 'rgba(30,40,70,.1)' : w(.08)},inset 0 -1px 0 ${w(pale ? .9 : .2)}`;
    return v;
  }

  /** Les mêmes pièces en Void : pleines, noires, une arête ; ce qui est choisi est un petit horizon (common/void.css). */
  function hollow() {
    const tint = '7,7,10', shine = '222,219,255', full = `background:rgba(${tint},.96)!important;backdrop-filter:none`;
    return { tint, shine, pale: false, void: true, rim: `inset 0 0 0 1px rgba(${shine},.13)`, edge: `rgba(${shine},.13)`,
      frost: () => full, lens: () => full, pane: `background:rgba(${tint},.96)`, glow: (size) => `radial-gradient(${size}px circle at var(--mx,-400px) var(--my,-400px),rgba(${shine},.2),transparent)`,
      drop: () => `background:radial-gradient(70% 62% at 50% 112%,rgba(${shine},.55),rgba(150,138,240,.2) 58%,transparent),#0b0b10!important`,
      card: 'background:#08080b!important', gel: () => `box-shadow:inset 0 0 0 1px rgba(${shine},.13),0 2px 7px rgba(0,0,0,.15)` };
  }

  // Le contenu : l'ancien conteneur de Roblox, et celui de ses pages refaites (Messages).
  const PAGE = '.content,#content,#container-main,main';
  const PANE = '.left-nav,.groups-list-sidebar';
  const THUMB = ':is(.content,main) :is(.item-card-thumb-container,.game-card-thumb-container,.featured-game-icon-container)';
  // Ce qui s'ouvre par-dessus la page. Le flou d'abord : ces pièces sont seules à l'écran.
  const OVER = `.foundation-web-menu,.filters-modal-container,.tab-horizontal-submenu,.notification-stream-base,.modal-content,.popover:not(:has(>.popover-content:only-child)),.popover>.popover-content:only-child,.dropdown-menu,
    [class*="shadow-transient"][class*="bg-surface-"],:is([role=dialog],[role=alertdialog],[role=menu],[role=listbox])[class*="bg-surface-"],section.react-chat-dialog-shell,section.react-chat-top-radius,[class*="friend-tile-dropdown"]>div`;
  const GAME = '#game-detail-page :is(.game-description-container,.game-about-tab-container>.section,.game-badges-list,.games-detail,.virtual-event-game-details-container,#store .container-list,#running-game-instances-container>div>div:is(.margin-bottom-large,.server-list-section))';
  // Item, communauté, transactions : les parties qui flottaient sur le fond (29 déc.).
  const ITEM = '#content .page-content .clearfix:has(>#item-thumbnail-container-frontend)', RESALE = '#content #asset-resale-data-container :is(.tab-pane,.tab-content:has(>.price-volume-charts-container))';
  const PARTS = `${ITEM},${RESALE},#content .item-list-container.layer,#content #item-list-container-included-items:has(.item-card-container),#content .group-profile-header,#content .group-posts-list,#content .user-transactions-container>div:has(>table)`;
  // Les grands panneaux du contenu : peu nombreux, et rien ne s'y déroule par-dessus le voisin.
  const SLAB = `.content :is(.trade-row-list,.trade-list-detail-offer,.section-content:not(.age-rating-details,#asset-resale-data-container *,:has(.input-dropdown-btn,.dropdown-menu,.section-content)),.group-section-content,.stack-row:not(.badge-row),.messages-list,.trade-inventory-panel,.trade-request-window-offers),${GAME},${PARTS}`;
  // L'éditeur de trade : chaque inventaire et chaque panier dans son cadre, le bandeau des écarts entre les deux (28 déc.).
  // Les cadres débordent dans la gouttière : la grille d'items garde ses 680 px, donc ses cinq colonnes.
  const DESK = '.trade-request-window-body :is(.trade-inventory-panel,.trade-request-window-offers)';
  const desk = (skin) => `.trade-request-window-body .trade-inventory-panel{box-sizing:content-box!important;margin:8px -14px 12px!important;padding:14px 14px 0!important}
      .trade-request-window-body{position:relative;left:14px}
      .trade-request-window-body .trade-request-window-offers-parent{align-self:start}
      .trade-request-window-body .trade-request-window-offers{box-sizing:border-box;height:auto!important;margin:8px -14px 0 10px!important;padding:14px 12px 16px!important}
      .trade-request-window-body .inventory-panel-holder>[data-rn=delta]{width:calc(100% + 28px)!important;max-width:none!important;margin-inline:-14px!important}
      ${DESK}{border:0!important;${skin}}`;
  /** La page d'un jeu (29 déc.) : l'image, le titre et « Jouer » dans un seul cadre, puis une carte par partie. Rien ne flotte sur le fond.
      `box` : la carte du thème. `tile` : ce qui est posé dedans. `[r, t]` : leurs arrondis. Une colonne sous 992 px, comme Roblox. */
  const game = (box, tile, [r, t], muted = 'opacity:.72') => { const g = '#game-detail-page', main = `${g} .game-main-content`, acts = `${g} .favorite-follow-vote-share`; return `
      ${main}{box-sizing:border-box;margin:0!important;border-radius:${r}px!important;${box}}
      ${GAME}{box-sizing:border-box;width:100%;margin:0 0 14px!important;padding:18px 20px 20px!important;border-radius:${r}px;${box}}
      ${main} .game-details-carousel-container{border-radius:${t}px!important;overflow:hidden}
      ${main} .game-name{font-size:30px!important;line-height:1.12!important;padding:0!important;margin:0 0 6px!important;white-space:normal!important;overflow-wrap:anywhere}
      ${main} .game-title-row{height:auto!important}
      ${acts}{display:flex!important;gap:8px;width:auto!important;height:auto!important;margin:10px 0 0!important;padding:0!important}
      ${acts}>li{position:relative;inset:auto!important;float:none!important;box-sizing:border-box;flex:1 1 0;width:auto!important;min-width:0;height:62px;margin:0!important;padding:8px 6px!important;text-align:center;border-radius:${t}px;${tile}}
      ${acts}>li:is(.game-overflow-menu-container,.social-media-share):not(:has(button,a)){display:none!important}
      ${acts} :is(.tooltip-container,.favorite-button,.follow-button,.favorite-button>a,.follow-button>a){display:block;width:100%;height:auto;margin:0;padding:0}
      ${acts} .icon-label{margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      ${acts}>.voting-panel{flex:2.6 1 0;padding:8px!important}
      ${acts} :is(.vote-summary,.voting-details){width:100%!important;height:100%!important;margin:0!important;padding:0!important}
      ${acts} .users-vote{display:grid;grid-template-columns:28px minmax(0,1fr) 28px;align-items:center;gap:6px;width:100%!important;height:100%!important;margin:0!important}
      ${acts} :is(.upvote,.downvote){position:static!important;width:28px;height:28px;margin:0!important}
      ${acts} :is(.vote-details,.vote-container,.vote-numbers){width:100%!important;margin:0!important;padding:0!important}
      ${acts} .vote-numbers{display:flex;justify-content:space-between;height:auto!important;margin-top:5px!important}
      ${acts} :is(.count-left,.count-right){margin:0!important;padding:0!important}
      ${g} .games-detail>:last-child,${g} .games-detail>:last-child>div{margin-bottom:0!important}
      ${g} .rbx-tabs-horizontal>.nav-tabs{margin-bottom:14px}
      ${g} .rbx-tab-content{margin:0!important;padding:0!important}
      ${GAME} .container-header{margin:0 0 10px!important;padding:0!important}
      ${GAME} .container-header :is(h2,h3){margin:0!important;padding:0!important}
      ${g} .game-description{margin:0!important;padding:0!important;line-height:1.55}
      ${g} .game-age-recommendation-details-container{display:block!important;width:auto!important;height:auto!important;margin:14px 0 0!important}
      ${g} .age-rating-details{float:none!important;box-sizing:border-box;width:auto!important;margin:0!important;padding:10px 14px!important;border:0!important;border-radius:${t}px!important;${tile}}
      ${g} .game-stat-container{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(94px,1fr));gap:8px;height:auto!important;margin:8px 0 0!important;padding:0!important;border:0!important}
      ${g} .game-stat{display:flex!important;flex-direction:column-reverse;align-items:center;justify-content:center;gap:3px;box-sizing:border-box;width:auto!important;min-width:0;height:58px!important;margin:0!important;padding:6px 4px!important;border-radius:${t}px;${tile}}
      ${g} .game-stat>*{max-width:100%;overflow:hidden;margin:0!important;padding:0!important;text-overflow:ellipsis;white-space:nowrap}
      ${g} .game-stat>.text-label{font-size:11px!important;${muted}}
      ${g} .game-stat>.text-lead{font-size:12.5px!important;letter-spacing:-.1px;font-weight:700!important}
      ${g} .game-description-footer{height:auto!important;margin:12px 0 0!important;text-align:right}
      ${g} .game-description-footer .text-report{float:none!important;color:inherit!important;opacity:.6}
      ${g} .game-description-footer .text-report:hover{opacity:1}
      ${g} .game-social-links{display:flex;flex-wrap:wrap;gap:10px;margin:0!important;padding:0!important}
      ${g} .game-social-links>a{display:flex!important;align-items:center;gap:4px;box-sizing:border-box;width:auto!important;max-width:100%;height:52px!important;min-height:0!important;margin:0!important;padding:0 20px 0 10px!important;text-align:left}
      ${g} .game-social-links .social-icon{flex:none;zoom:.55;border-radius:16px}
      ${g} .game-badges-list .stack-list{display:grid;gap:8px;margin:0!important;padding:0!important}
      ${g} .badge-row{display:flex!important;align-items:center;gap:16px;box-sizing:border-box;height:auto!important;min-height:0!important;margin:0!important;padding:12px 16px!important;border-radius:${t}px!important;${tile}}
      ${g} :is(.badge-row,.badge-content,.badge-stats-container,.game-stat-container,.game-social-links,.favorite-follow-vote-share)::before,${g} :is(.badge-row,.badge-content,.badge-stats-container,.game-stat-container,.game-social-links,.favorite-follow-vote-share)::after{content:none!important}
      ${g} .game-badges-list>li,${g} .game-badges-list .stack-list>li:not(.badge-row){margin:8px 0 0!important;list-style:none}
      ${g} .badge-image,${g} .badge-image :is(a,span,img){float:none!important;display:block;flex:none;width:68px!important;height:68px!important;margin:0!important;padding:0!important}
      ${g} .badge-content{display:flex;flex:1;align-items:center;gap:20px;float:none!important;width:auto!important;min-width:0;height:auto!important;padding:0!important}
      ${g} .badge-data-container{flex:1;min-width:0;width:auto!important;height:auto!important;padding:0!important}
      ${g} .badge-data-container>*{padding:0!important;margin:0!important}
      ${g} .badge-data-container>p{height:auto!important;max-height:3em;margin-top:3px!important}
      ${g} .badge-data-container>p:empty{display:none}
      ${g} .badge-stats-container{display:grid!important;grid-template-columns:repeat(3,112px);flex:none;width:auto!important;height:auto!important;margin:0!important;padding:0!important;text-align:center}
      ${g} .badge-stats-container>li{display:flex;flex-direction:column-reverse;float:none!important;width:auto!important;height:auto!important;margin:0!important;padding:0!important}
      ${g} .badge-stats-container .text-label{font-size:11px!important;${muted}}
      ${g} .badge-stats-container .badge-stats-info{font-size:13px!important}
      ${g} #running-game-instances-container>div{padding:0!important}
      ${g} .server-list-container-header{display:flex!important;align-items:center;justify-content:space-between}
      ${g} .refresh-link-icon{height:auto!important;min-height:30px;padding:5px 30px 5px 14px!important}
      ${g} .refresh-link-icon::after{top:0!important;bottom:0!important;margin-block:auto!important}
      ${g} .server-list-section>.card-list{margin:0 -6px -8px!important}
      ${g} .player-thumbnails-container{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 0;justify-items:center;width:auto!important;height:auto!important}
      ${g} .player-thumbnails-container>*{margin:0!important}
      ${g} .card-item{box-sizing:border-box;border:0;border-radius:${t}px!important;${tile}}
      ${g} .section-content-off{border-radius:${t}px;${tile}}
      ${g} #game-instances>.section-content-off{border-radius:${r}px;${box}}
      ${g} .virtual-event-game-details-container :is(.stack,.game-grid){margin-bottom:0!important}
      ${main}{display:grid!important;grid-template-columns:minmax(0,1fr);gap:14px;width:100%!important;height:auto!important;padding:14px!important}
      ${main}::before,${main}::after{content:none!important}
      ${main}>:not(.game-details-carousel-container,.game-calls-to-action){position:absolute}
      ${main} .game-details-carousel-container{float:none!important;inset:auto!important;align-self:start;width:100%!important;max-width:none!important;height:auto!important;aspect-ratio:16/9;margin:0!important}
      ${main} .game-details-carousel-container :is(.carousel-item,.carousel-item>img){width:100%!important;height:100%!important}
      ${main} .game-details-carousel-container>div,${main} .carousel-controls-container{width:100%!important}
      ${main} .game-details-carousel-container>div{height:100%!important}
      ${main} .game-calls-to-action{position:static!important;float:none!important;display:flex;flex-direction:column;justify-content:space-between;gap:12px;width:auto!important;height:auto!important;margin:0!important;padding:4px 0 0!important}
      ${main} .game-details-play-button-container>*{width:100%!important}
      ${main} :is(.game-title-container,.game-buttons-container){position:static!important;width:auto!important;height:auto!important;margin:0!important;padding:0!important}
      @media(min-width:992px){${main}{grid-template-columns:minmax(0,1.78fr) minmax(0,1fr);gap:20px}}`; };
  /** Mêmes pièces que `game()`, pour `PARTS`. Le graphique de Roblox garde l'encre du thème du compte : il prend celle de la page. `buy` : le bouton des vendeurs. */
  const parts = (box, tile, [r, t], buy = '') => { const sell = '#content .reseller-item', plot = `${RESALE} .highcharts-container`; return `
      :is(${PARTS}){box-sizing:border-box;margin-bottom:14px!important;padding:16px 18px!important;border-radius:${r}px!important;${box}}
      :where(${ITEM}) h1{font-size:28px!important}
      ${ITEM} .thumbnail-holder{border-radius:${t}px!important}
      ${RESALE} .container-header{margin:0 0 10px!important;padding:0!important}
      ${RESALE} .container-header :is(h1,h2,h3){margin:0!important;padding:0!important}
      ${RESALE} .section-content{margin:0!important;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;backdrop-filter:none!important}
      ${plot} text{color:inherit!important;fill:currentColor!important;opacity:.75}
      ${plot} :is(.highcharts-grid path,.highcharts-grid-line,.highcharts-axis-line){stroke:currentColor!important;opacity:.14}
      ${plot} .highcharts-xaxis-grid :is(path,.highcharts-grid-line){stroke:none!important}
      ${RESALE} [id^=vertical_bar_chart] :is(rect.highcharts-point,.highcharts-series rect){fill:currentColor!important;stroke:none!important;opacity:.45}
      ${RESALE} .legend-text{color:inherit!important;opacity:.75}
      ${RESALE} .line.volume{background:currentColor!important;opacity:.45}
      #content .resellers .vlist{display:grid;gap:8px;margin:0!important;padding:0!important}
      ${sell}{display:flex!important;align-items:center;gap:14px;box-sizing:border-box;height:auto!important;min-height:0!important;margin:0!important;padding:8px 14px!important;border-radius:${t}px;${tile}}
      ${sell}::before,${sell}::after{content:none!important}
      ${sell}>*{float:none!important;margin:0!important}
      ${sell}>.resale-info{display:flex;flex:1;align-items:center;flex-wrap:wrap;width:auto!important;height:auto!important;min-width:0;padding:0!important}
      ${sell} .reseller-price-container{margin:0 0 0 auto!important;float:none!important}
      ${sell} :is(.reseller-item-avatar,.avatar-headshot-md,.thumbnail-2d-container){width:44px!important;height:44px!important}
      ${sell} .reseller-purchase-button{min-width:96px;width:auto!important;height:auto!important;padding:9px 18px!important;${buy}}
      #content .group-profile-header{margin-bottom:12px!important}
      #content .group-posts-list .group-posts-preview:last-child{border-bottom:0!important}`; };
  const BTN = `:is(.content,main) :is(button.foundation-web-button,a.foundation-web-button[class*="bg-action-"],.foundation-web-icon-button[class*="bg-action-"],button.MuiButton-root,button[class*="bg-shift-"],button[class*="bg-inverse-surface"],.topic,[class*="btn-secondary-"]:not(.btn-more),[class*="btn-control-"],[class*="btn-primary-"],[class*="btn-cta-"],[class*="btn-growth-"]),
    .modal-content [class*="btn-"],[role=dialog] button.foundation-web-button`;

  // Une puce choisie (Received, Sent…).
  const BTN_ON = 'button[class*="bg-inverse-surface"]';

  /** Void : un trou noir derrière le logo. Le disque de matière, couché, tourne ; le cœur le cache, sauf en bas, où le disque passe devant. Seul un `transform` bouge : la page n'est pas repeinte. */
  const SPIN = 'translate(-50%,-50%) rotate(-5deg) rotateX(76deg)';
  const HOLE = `.rbx-header .navbar-brand{position:relative;isolation:isolate;overflow:visible!important}
      .rbx-header .navbar-brand::before,.rbx-header .navbar-brand::after{content:""!important;display:block!important;position:absolute;left:50%;top:50%;border-radius:50%;pointer-events:none}
      .rbx-header .navbar-brand::before{z-index:-2;width:150%;aspect-ratio:1;transform:${SPIN};
        background:conic-gradient(#fff,rgba(150,138,240,.5) 9%,rgba(225,222,255,.9) 17%,rgba(120,108,226,.25) 31%,rgba(203,198,255,.7) 39%,rgba(130,118,226,.2) 52%,rgba(240,238,255,.85) 61%,rgba(150,138,240,.35) 70%,rgba(203,198,255,.6) 78%,rgba(110,98,216,.2) 90%,#fff);
        mask:radial-gradient(closest-side,transparent 19%,#000 23%,rgba(0,0,0,.75) 33%,rgba(0,0,0,.95) 37%,rgba(0,0,0,.45) 50%,rgba(0,0,0,.6) 55%,rgba(0,0,0,.16) 74%,transparent)}
      .rbx-header .navbar-brand::after{z-index:-1;width:54%;aspect-ratio:1;transform:translate(-50%,-50%) rotate(-5deg);
        background:radial-gradient(closest-side,#000 50%,rgba(244,242,255,.95) 53%,rgba(170,160,255,.42) 58%,rgba(120,108,226,.14) 76%,transparent);mask:linear-gradient(#000 54%,transparent 64%)}
      @media (prefers-reduced-motion:no-preference){.rbx-header .navbar-brand::before{animation:rn-hole 14s linear infinite}}
      @keyframes rn-hole{from{transform:${SPIN} rotate(0deg)}to{transform:${SPIN} rotate(360deg)}}`;

  /** Neuronal et Classique laissent Roblox tel quel (29 déc.) : seulement les cartes, à ses couleurs, et seulement sur une image importée. */
  const quietPage = () => {
    const box = 'background:color-mix(in srgb,var(--rn-veil) 86%,transparent)!important;border:0!important;box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 9%,transparent)';
    const tile = 'background:color-mix(in srgb,currentColor 6%,transparent)!important';
    return `html[data-rn-bg]{
      .trade-list-detail-offer{box-sizing:content-box;padding:14px 18px 12px!important;margin-bottom:12px;border-radius:12px;${box}}
      ${desk(`border-radius:12px;${box}`)}
      /* En clair, le bandeau est assombri par un filtre (trade-delta.js) : son voile blanc virait au gris. */
      .light-theme [data-rn=delta][data-plain]{background:none!important}
      :is(.content,main) :is(.scroller,.spacer){background:none!important}
      :is(.content,main) .scroller:not(.disabled)::before{content:"";position:absolute;left:50%;top:50%;width:34px;height:34px;translate:-50% -50%;z-index:-1;border-radius:50%;${box}}
      ${parts(box, tile, [12, 8])}
      ${game(box, tile, [12, 8])}}`;
  };

  /** Les boutons de Roblox en verre, un par rôle : teinté là où Roblox met une couleur, neutre ailleurs. */
  function jellies({ gel, well, rim, pale, shine }) {
    const all = (sel) => `:is(.content,main,.modal-content,[role=dialog]) :is(${sel})`, ink = 'color:#fff!important;text-shadow:0 1px 2px rgba(0,0,0,.28)';
    const BLUE = '20,110,255', GREEN = '14,170,98', RED = '236,60,72',
      dye = (c) => `${gel(c, pale ? .88 : .76)};${ink}`;
    return `
      ${all('.foundation-web-button,.foundation-web-icon-button,[class*="btn-"]')}{position:relative}
      /* Le voile de survol de Roblox : la lumière qui suit la souris le remplace. */
      ${all('.foundation-web-button,.foundation-web-icon-button,button.radius-circle')}>div.absolute{background:none!important}
      ${all('.foundation-web-button.bg-action-emphasis,.foundation-web-icon-button.bg-action-emphasis,[class*="btn-primary-"],[class*="btn-cta-"]')}{${dye(BLUE)}}
      ${all('[class*="btn-growth-"],.PurchaseButton,.reseller-purchase-button,[class*="btn-buy-"],.trade-buttons>.bg-action-emphasis')}{${dye(GREEN)};border-radius:99px!important}
      ${all('[class*="btn-alert-"],.foundation-web-button[class*="bg-action-alert"]')}{${dye(RED)};border-radius:99px!important}
      ${all('.foundation-web-button,.foundation-web-icon-button,[class*="btn-"],button.radius-circle')} *{color:inherit}
      ${all(BTN_ON)}{${pale ? dye(BLUE) : 'color:#10131a!important;background:linear-gradient(#fff,rgba(226,233,246,.86) 52%,rgba(240,245,255,.95))!important;box-shadow:inset 0 0 0 .75px rgba(255,255,255,.9),inset 0 -5px 8px -5px rgba(60,90,160,.3),0 6px 18px -4px rgba(190,210,255,.35)!important'}}
      .trade-buttons{display:flex;gap:12px;max-width:604px}
      .trade-filter-chips-scroll{padding:4px 4px 14px!important;margin:-4px -4px -14px!important}
      .trade-buttons>button{flex:1;min-width:0;max-width:200px;height:46px!important;font-size:15px!important}
      ${all('button:is(.foundation-web-button,.foundation-web-icon-button,[class*="btn-"]):is(:disabled,[aria-disabled=true])')}{filter:saturate(.3) opacity(.5)}
      .see-all-link-icon{border-radius:99px!important;${gel()};padding:5px 30px 5px 14px!important;color:inherit!important}
      .see-all-link-icon::after{right:11px!important}
      /* Le menu : ce qui est ouvert est une goutte ; sous la souris, une lumière. */
      .left-nav a[class*="bg-shift-"]{${gel()}!important}
      .left-nav a:hover:not([class*="bg-shift-"]){background:radial-gradient(90px circle at var(--mx,-200px) var(--my,-200px),rgba(${shine},.2),rgba(${shine},.05))!important}
      .left-nav a>div.absolute{background:none!important}
      #navbar-search-input,.content :is(input.form-control,textarea.form-control,.form-control.input-field){${well}!important;border-color:transparent!important}
      .rbx-header .navbar-right button,.rbx-header .nav-menu-title{border-radius:99px;transition:background .22s}
      .rbx-header :is(.navbar-right button,.nav-menu-title):hover{background:rgba(${shine},${pale ? .7 : .12})!important;box-shadow:${rim}}
      /* Les photos rondes : sous une loupe. */
      :is(.content,main,.left-nav,.rbx-header) :is(.avatar-headshot,.avatar-card-fullbody,.radius-circle.clip){position:relative;border-radius:50%}
      :is(.content,main,.left-nav,.rbx-header) :is(.avatar-headshot,.avatar-card-fullbody,span.radius-circle.clip.size-1800)::after{content:"";position:absolute;inset:0;border-radius:50%;pointer-events:none;box-shadow:inset 1px 1.5px 2px rgba(255,255,255,.7),inset -1px -2px 3px rgba(255,255,255,.3),inset 0 -8px 12px -8px rgba(255,255,255,.4),inset 0 0 0 .75px rgba(255,255,255,.2)}`;
  }

  function pageCss(p) {
    const { tint, shine, rim, edge, frost, lens, pane, glow, drop, card, gel, well, pale, void: empty } = sheet(p);
    const mine = 'html[data-rn-bg]', inner = `background:rgba(${pale ? '30,40,70,.055' : empty ? `${shine},.05` : '255,255,255,.075'})!important;box-shadow:inset 0 0 0 1px rgba(${pale ? '30,40,70,.06' : `${shine},.07`})`;
    return `
      ${empty ? `html:not([data-rn-bg]) body{background:transparent!important}
      html:not([data-rn-bg]) body::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;will-change:transform;contain:strict;background:${sky.VIDE}}
      /* La barre du haut n'a plus de bord : la page s'y dissipe en défilant. */
      .rbx-header.navbar-fixed-top::before{content:""!important;display:block!important;position:absolute;inset:0 0 -14px;z-index:-1;pointer-events:none;background:${sky.VIDE};background-size:100vw 100vh;mask:linear-gradient(#000 66%,transparent)}
      ${mine} .rbx-header.navbar-fixed-top::before{background:rgba(${tint},.86)}` : `
      /* La barre du haut : une gélule qui flotte. La page passe dessous, et son bord la dévie. */
      .rbx-header.navbar-fixed-top{top:5px!important;left:8px!important;right:8px!important;width:auto!important}
      .rbx-header.navbar-fixed-top::before{content:""!important;display:block!important;position:absolute;inset:0;z-index:-1;pointer-events:none;border-radius:99px;${lens(pale ? .62 : .58, 5)};box-shadow:${rim},0 8px 24px rgba(0,0,0,${pale ? .1 : .35})}
      .rbx-header.navbar-fixed-top::after{content:""!important;display:block!important;position:absolute;inset:-5px -8px -16px;z-index:-2;pointer-events:none;background:linear-gradient(rgb(${p.page}),transparent)}
      ${mine} .rbx-header.navbar-fixed-top::after{opacity:.5}`}
      ${PAGE}{--color-surface-0:rgba(${pale ? tint : shine},${pale ? .4 : .045})!important;--color-surface-100:rgba(${pale ? tint : shine},${pale ? .42 : .06})!important;--color-surface-200:rgba(${pale ? tint : shine},${pale ? .5 : .08})!important;--color-surface-300:rgba(${shine},${pale ? .5 : .11})!important}
      /* Sur une image importée, les surfaces assombrissent : le texte doit rester lisible quoi qu'il y ait derrière. */
      ${mine} :is(${PAGE}){--color-surface-0:rgba(${tint},.4)!important;--color-surface-100:rgba(${tint},.42)!important;--color-surface-200:rgba(${tint},.5)!important}
      /* Ce que Roblox pose sur une image (bouton « … » d'une tuile, étiquettes) : il a ses propres jetons, presque opaques. */
      body :is([class*="bg-over-media-"],.scroller-new){${frost(.42, 12)};box-shadow:${rim},0 2px 8px rgba(0,0,0,.2)}
      ${OVER}{--color-surface-0:transparent!important;--color-surface-100:rgba(${shine},.06)!important;--color-surface-200:rgba(${shine},.03)!important;--color-surface-300:rgba(${shine},.12)!important}

      html{scrollbar-color:rgba(${pale ? '20,24,40,.3' : `${shine},.26`}) var(--rn-veil,transparent)!important}
      :is(html,.groups-list-items-container,.trade-row-list>div,.notification-stream-scroll){scrollbar-width:thin!important}

      .rbx-header.navbar-fixed-top{background:none!important;border-color:transparent!important;box-shadow:none!important}
      /* Un message de Roblox au repos dépasse de 10 px sous la barre, qui n'est plus opaque. */
      .alert-system-feedback .alert:not(.on){translate:0 -12px}
      .rbx-header .navbar-brand>span{filter:url(#gl-logo)}
      .rbx-header .navbar-search{background:none!important}
      #navbar-search-input{border-radius:99px!important;box-shadow:${rim}}
      :is(${PANE}){background:none!important;border-color:transparent!important;box-shadow:none!important}
      :is(${PANE})::before{content:"";position:absolute;inset:8px 0 8px 8px;z-index:-1;pointer-events:none;border-radius:24px;${pane};box-shadow:${rim}}
      .left-nav>div{padding-top:8px;clip-path:inset(8px 0 8px 8px round 24px)}
      .left-nav>div{scrollbar-width:none!important}
      .left-nav a{border-radius:14px!important;transition:background .22s}
      .left-nav a[class*="bg-shift-"]{${drop(.24)};box-shadow:${rim},0 3px 10px rgba(0,0,0,.16)}

      ${empty ? '' : `${mine} :is(${SLAB}){${lens(pale ? .4 : .5, 9)}}
      ${SLAB}{${card};border:0!important;border-radius:22px!important;box-shadow:${rim},0 10px 28px rgba(0,0,0,${pale ? .08 : .24})}
      /* La lentille porte déjà le ton et l'arête (common/glass-core.js). */
      ${mine} [data-lens]:is(${SLAB}),:is(${PANE})[data-lens]::before{background:rgba(${tint},${pale ? 0 : .12})!important;box-shadow:0 10px 28px rgba(0,0,0,${pale ? .08 : .24})!important}
      /* La marge du cadre s'ajoute aux 568 px de Roblox : prise dedans, la quatrième carte était coupée. */
      .trade-list-detail-offer{box-sizing:content-box;padding:14px 18px 12px!important;margin-bottom:12px}`}
      ${empty ? `.trade-list-detail-offer{box-sizing:content-box;padding:14px 18px 12px!important;margin-bottom:12px;${card};border:0!important;border-radius:20px;box-shadow:${rim}}` : ''}
      ${empty ? `${mine} .content .group-section-content{${card}}` : ''}
      ${empty ? 'html[data-rn-bg] [data-rn=delta]{background:rgba(7,7,10,.8);border-radius:14px}' : ''}
      :root{--rn-bar:rgb(${tint})}
      ${desk(empty ? `${card};border-radius:20px;box-shadow:${rim}` : '')}
      ${parts(empty ? `${card};border:0!important;box-shadow:${rim}` : '', inner, empty ? [20, 14] : [22, 14])}
      ${game(empty ? `${card};border:0!important;box-shadow:${rim}` : '', inner, empty ? [20, 14] : [22, 14])}${empty ? `#game-detail-page .vote-background{background:rgba(${shine},.28)!important}` : ''}
      ${OVER}{${lens(.62, 15)};border-color:${edge}!important;border-radius:18px;box-shadow:${rim},0 18px 44px rgba(0,0,0,.34)}
      .notification-stream-base{overflow:hidden}
      .filters-modal-container{border-radius:20px!important}
      .filters-modal-container>*{background:none!important}
      .react-chat-dialog-header,div.react-chat-top-radius,.modal-content :is(.modal-header,.modal-body,.modal-footer){background:none!important}
      .dropdown-menu li a,.foundation-web-menu [role=menuitem]{border-radius:12px}

      .trade-row-list .trade-row{border-radius:16px;transition:background .22s,box-shadow .22s}
      .trade-row-list .trade-row .trade-row-divider{visibility:hidden}
      .trade-row-list .trade-row:hover{background:rgba(${shine},.09)!important}
      .trade-row-list .trade-row.selected{${drop(.2)};box-shadow:${rim},0 6px 18px rgba(0,0,0,.18)}

      ${THUMB}{${card};border-radius:18px!important;overflow:hidden}
      ${THUMB}{position:relative}
      /* Une tuile de verre : l'arête et la lumière passent PAR-DESSUS l'image. */
      ${THUMB}::after{content:"";position:absolute;inset:0;z-index:1;border-radius:inherit;pointer-events:none;box-shadow:${rim},inset 0 -14px 22px -16px rgba(255,255,255,.28)}
      ${THUMB}:hover::after{background:${glow(130)}}
      /* La tuile survolée : un seul cadre, au même arrondi que l'image, au lieu de deux l'un dans l'autre. */
      .hover-game-tile .game-card-container{background:none!important}
      .hover-game-tile:is(:hover,.focused){background:rgba(${shine},${pale ? .5 : .09})!important;border-radius:26px!important}
      .item-card-thumb-container>.thumbnail-2d-container{background:none!important;border-radius:18px!important}
      .item-card-container .item-card-link,.game-card-link{transition:translate .45s cubic-bezier(.2,.9,.25,1)}
      /* Les bouts des carrousels et la rangée sponsorisée : des caches opaques chez Roblox, des bandes sombres ici. */
      :is(.content,main) :is(.scroller,.spacer,.sponsored-catalog-items-row){background:none!important}
      :is(.content,main) .scroller:not(.disabled)::before{content:"";position:absolute;left:50%;top:50%;width:34px;height:34px;translate:-50% -50%;z-index:-1;border-radius:50%;${frost(.5, 10)};box-shadow:${rim},0 3px 10px rgba(0,0,0,.25)}
      :is(.content,main) .shimmer{border-radius:12px}
      .catalog-header{background:none!important}
      .catalog-header :is(.search-bars,.topic-container){background:none!important}

      .content :is(ul.menu-vertical,.section-content,table.summary,.messages-list,.message-list,.group-list,.group-section-content,.stack-row){border-radius:18px;border-color:${edge}!important}
      .content ul.menu-vertical{overflow:hidden}
      :is(.content,main) [class*="bg-surface-"]:is([class*="radius-large"],[class*="radius-medium"]),.content .group-section-content{box-shadow:${rim}}
      :is(.item-details-thumbnail-container>.thumbnail-holder,.profile-avatar-left,.game-details-carousel-container){border-radius:22px!important}
      :is(.profile-avatar-left,.game-details-carousel-container){overflow:hidden}
      .item-details-thumbnail-container>.thumbnail-holder{box-shadow:${rim}}
      .avatar-card .avatar-card-container{${card};border:0!important;border-radius:20px!important;box-shadow:${rim};transition:background .22s}
      .avatar-card .avatar-card-container:hover{background:rgba(${shine},${pale ? .6 : .15})!important}
      .content .info-container{border-radius:0 0 18px 18px}
      .content .game-card-link:has(.info-container) .game-card-thumb-container{border-radius:18px 18px 0 0!important}

      /* Les onglets de page : un rail, et une goutte sous celui qui est ouvert. */
      .content .rbx-tabs-horizontal>.nav-tabs{${card};border:0!important;border-radius:99px;box-shadow:${rim}}
      .content .nav-tabs>.rbx-tab{position:relative}
      .content .nav-tabs>.rbx-tab>.rbx-tab-heading{position:relative;background:none!important;border:0!important;box-shadow:none!important}
      .content .nav-tabs>.rbx-tab:is(.active,:has(>.active))::before{content:"";position:absolute;inset:3px;border-radius:99px;${drop(.26)};box-shadow:${rim},0 3px 10px rgba(0,0,0,.18)}
      .private-message-page .radius-medium.stroke-standard{border-radius:20px}
      .private-message-row{transition:background .22s}
      .private-message-row:hover{background:rgba(${shine},.1)!important}
      .content .menu-option-content{transition:background .22s}
      .content :is(input.form-control,textarea.form-control,.form-control.input-field,.input-group,.rbx-select-group .input-dropdown-btn){border-radius:14px!important}

      :is(.content,main) .input-dropdown-btn{${card};border-color:${edge}!important;border-radius:14px!important;box-shadow:${rim}}
      :where(${BTN}){border-radius:99px!important;${gel()};transition:filter .22s}
      ${empty ? '' : jellies(sheet(p))}

      /* Rien à voir : ces animations préviennent qu'une vitre vient d'apparaître, sans surveiller la page entière. */
      ${OVER},${SLAB},${PANE}{animation:rn-gl-lens 1ms}
      [data-lens]:is(${OVER}){background:rgba(${tint},${pale ? .3 : .34})!important}
      @keyframes rn-gl-lens{from{outline-color:transparent}}

      ::view-transition-group(*){animation-duration:.25s}
      @media (prefers-reduced-motion:no-preference){
        .item-card-container:hover .item-card-link,.game-card-container:hover .game-card-link{translate:0 -3px}
        .rbx-header .navbar-brand{transition:scale .5s cubic-bezier(.2,1.4,.35,1)}
        .rbx-header .navbar-brand:hover{scale:1.05}
        .left-nav a .icon{transition:scale .4s cubic-bezier(.2,.9,.25,1)}
        .left-nav a:hover .icon{scale:1.12}
        :is(.foundation-web-menu,.filters-modal-container,.dropdown-menu,.modal-content){animation:rn-gl-open .34s cubic-bezier(.2,1.15,.35,1),rn-gl-lens 1ms}
        @keyframes rn-gl-open{from{scale:.94;translate:0 -6px}}
      }
      ${empty && !settings.robloxLight ? HOLE : ''}
      ${hosts(p)}`;
  }

  /** Les panneaux de RoNote posés à même la page (sans racine fermée). */
  function hosts(p) {
    const { rim, frost } = sheet(p);
    return `.ronote-search-user{background:none!important}
      .ronote-search-user:not([data-row]){${frost(.64, 26)};border-radius:18px!important;box-shadow:${rim},0 18px 44px rgba(0,0,0,.34)!important}
      .rn-dr-panel{${frost(.6, 30)};box-shadow:${rim},-24px 0 70px rgba(0,0,0,.4)!important}`;
  }

  /** Dans une racine fermée : les fenêtres de RoNote qui ont un fond à elles. Repérées par leur hôte, pour ne rien toucher d'autre. */
  function panelCss(p) {
    const { tint, shine, rim, edge, frost, drop, card, pale } = sheet(p), soft = `background:rgba(${shine},.08)!important;border-color:${edge}!important`;
    const on = (rn, sel, rule) => `${sel.split(',').map(s => `:host([data-rn="${rn}"]) ${s}`).join(',')}{${rule}}`;
    return [
      on('projected-tip', '.t', `${frost(.66, 24)};border-radius:18px;border-color:transparent;box-shadow:${rim},0 16px 40px rgba(0,0,0,.4)`),
      pale ? ':host([data-ronote="send-quota"]) span{color:#20242e!important;background:rgba(110,122,146,.16)!important}' : '',
      // Page claire : le gain et la perte sont écrits plus foncés, l'encre pensée pour le noir s'y perdait.
      ...(pale ? [['up', settings.bannerGain || '#2dd47e'], ['down', settings.bannerLoss || '#f85d68']].flatMap(([k, c]) => [
        on('delta', `.cell[data-tone="${k}"]`, `color:color-mix(in srgb,${c} 48%,#000)!important;text-shadow:none!important;border-color:rgba(30,40,70,.12)!important`),
        on('delta', `.cell[data-tone="${k}"] .arrow`, `background:color-mix(in srgb,${c} 62%,#000)!important`)]) : []),
      on('proof-panel', 'aside', `${frost(.68, 30)};border-left-color:${edge};box-shadow:${rim},-24px 0 60px rgba(0,0,0,.4)`),
      on('proof-panel', 'section,.seg,.lot li,pre,.lock,.f input,.row button,.mini,.swap', soft),
      on('proof-panel', 'footer', `background:none!important;border-color:${edge}!important`),
      on('proof-panel', '.seg button[aria-pressed="true"]', `${drop(.24)};box-shadow:${rim}`),
      on('proof-panel', '.send', `border-radius:99px;box-shadow:${rim},0 4px 14px rgba(0,0,0,.25)`),
      `:host([data-rn="friends-menu"]) .m{${frost(.64, 26)};border-color:transparent;border-radius:18px;box-shadow:${rim},0 18px 44px rgba(0,0,0,.36)}`,
      on('roop-pane', '.pane', frost(.8, 26)),
      on('item-sell', '.box', `${card};border-radius:18px;box-shadow:${rim}`),
      on('item-sell', '.go,.s,.chip', `border-radius:99px;box-shadow:${rim},0 2px 7px rgba(0,0,0,.16)`),
      on('profile-card', '.pane', `${card};border-radius:18px;box-shadow:${rim}`),
      on('profile-card', '.b', `border-radius:99px;box-shadow:${rim},0 2px 7px rgba(0,0,0,.14)`),
      on('profile-card', '.rg button[aria-pressed=true]', `${drop(.24)};box-shadow:${rim}`)
    ].join('\n');
  }

  /* ------------------------------ Roblox 2008 ------------------------------ */

  /** Le site d'alors, sur les pages d'aujourd'hui (common/retro.css) : la page est une feuille blanche posée sur la plaque à studs. */
  function oldPage() {
    const line = '#2c3138', up = 'inset 1px 1px 0 #fff,inset -1px -2px 0 #a9b1ba', plate = `background:#f4f6f8!important;border:1px solid ${line}!important;border-radius:4px!important;box-shadow:inset 1px 1px 0 #fff,0 2px 0 rgba(0,0,0,.3)!important`,
      key = `border:1px solid ${line}!important;border-radius:3px!important;background:#e4e7eb!important;color:#14171b!important;box-shadow:${up}!important`, count = 'background:#c4281c!important;border:1px solid #5c0f0b;border-radius:2px!important;box-shadow:inset 1px 1px 0 #f39a90,inset -1px -2px 0 #8a150d',
      tile = 'background:#e4e8ed!important;border:1px solid #a7b0ba!important;box-shadow:none!important', badge = ':is(.left-nav,.rbx-header,.content) .foundation-web-status-indicator', offer = '.content .trade-list-detail-offer';
    // Le Robux d'alors s'écrivait « R$ », en vert.
    const robux = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><text x="10" y="14.8" text-anchor="middle" textLength="19" lengthAdjust="spacingAndGlyphs" font-family="Verdana,Arial,sans-serif" font-weight="900" font-size="13.5" fill="#17792c">R$</text></svg>')}")`;
    // Une règle par graisse : Roblox déclare les siennes une à une, et la plus précise gagne.
    const fonts = ['Builder Sans', 'HCo Gotham SSm'].flatMap(n => [300, 400, 500, 600, 700, 800].map(w => `@font-face{font-family:"${n}";src:local("${w > 500 ? 'Verdana Bold' : 'Verdana'}"),local("${w > 500 ? 'Verdana-Bold' : 'Verdana'}");font-weight:${w};size-adjust:86%}`)).join('');
    // Le ruban posé au pied des vignettes : LIMITED, et son U jaune quand l'exemplaire est numéroté.
    const ribbon = (u) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${u ? 74 : 60} 15"><path d="M0 0h${u ? 56 : 60}v15H0z" fill="#1c7a30"/><path d="M0 0h${u ? 56 : 60}v5H0z" fill="#fff" fill-opacity=".22"/>${u ? '<path d="M56 0h18v15H56z" fill="#f5cd30"/><text x="65" y="11.6" text-anchor="middle" font-family="Verdana,Arial" font-weight="900" font-size="11" fill="#14171b">U</text>' : ''}<text x="28.5" y="11" text-anchor="middle" textLength="49" lengthAdjust="spacingAndGlyphs" font-family="Verdana,Arial" font-weight="900" font-style="italic" font-size="9.5" fill="#fff">LIMITED</text></svg>`)}")`;
    const lang = (document.documentElement.lang || navigator.language || '').slice(0, 2).toLowerCase(), say = (fr, en, de) => (lang === 'fr' ? fr : globalThis.RoNoteDE?.(en, de) ?? en);
    const list = '.content .trade-row-list', label = 'font:700 11px/14px Verdana,sans-serif;color:#1d2a38';
    return `${fonts}
      html:not([data-rn-bg]) body{background:transparent!important}
      html:not([data-rn-bg]) body::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;contain:strict;background:linear-gradient(rgba(75,151,75,.4) 0 0),${sky.STUD} 0 0/26px 26px,#4b974b}
      :is(${PAGE}){--color-surface-0:#fff!important;--color-surface-100:#f4f6f8!important;--color-surface-200:#e8ecf0!important;--color-surface-300:#dbe1e7!important}
      :is(.content,#content):not(:is(.content,#content) *){background:#fff!important;box-shadow:0 0 0 14px #fff,0 0 0 15px ${line},0 4px 0 15px rgba(10,30,10,.4)}
      .rbx-header.navbar-fixed-top{background:${sky.STUD} 0 7px/26px 26px,#0d69ac!important;border-bottom:2px solid #073f69!important;box-shadow:0 2px 0 rgba(0,0,0,.25)!important}
      .rbx-header .navbar-brand>span{filter:url(#gl-logo)}
      .rbx-header :is(ul.rbx-navbar,ul.navbar-right){${plate}}
      #navbar-search-input{border:1px solid ${line}!important;border-radius:3px!important;background:#fff!important;color:#14171b!important}
      :is(${PANE}){background:linear-gradient(rgba(141,147,155,.5) 0 0),${sky.STUD} 0 0/22px 22px,#8d939b!important;border-right:2px solid ${line}!important;box-shadow:none!important}
      .left-nav :is(a,li>button){margin-block:2px;border-radius:2px!important;background:#c3c7cc!important;color:#1d2126!important;box-shadow:inset 1px 1px 0 #eceef0,inset -1px -2px 0 #7d848c,0 0 0 1px #33383f}
      .left-nav :is(a,li>button) *{color:inherit!important}
      .groups-list-sidebar .groups-list-item{box-sizing:border-box;height:52px!important;margin:0 0 6px!important;border-radius:2px!important;background:#c3c7cc!important;color:#1d2126!important;box-shadow:inset 1px 1px 0 #eceef0,inset -1px -2px 0 #7d848c,inset 0 0 0 1px #33383f!important}
      .groups-list-sidebar .groups-list-item:hover{background:#d9dce0!important}.groups-list-sidebar .groups-list-item.active{background:#f5cd30!important}
      .groups-list-sidebar .groups-list-item *{color:inherit!important}
      .groups-list-sidebar .groups-list-search-input{border:1px solid ${line}!important;border-radius:3px!important;background:#fff!important;color:#14171b!important}
      .left-nav :is(a,li>button):hover{background:#d9dce0!important}
      .left-nav :is(a,li>button):active{box-shadow:inset 1px 2px 0 #7d848c,0 0 0 1px #33383f}
      .left-nav a[class*="bg-shift-"]{background:#f5cd30!important;box-shadow:inset 1px 1px 0 #fff3b8,inset -1px -3px 0 #b58f0c,0 0 0 1px #33383f}
      ${OVER}{background:#f4f6f8!important;border:1px solid ${line}!important;border-radius:4px!important;box-shadow:inset 1px 1px 0 #fff,0 4px 0 rgba(0,0,0,.35)!important;backdrop-filter:none!important}
      ${THUMB}{border:1px solid ${line};border-radius:0!important;overflow:hidden;background:#d5e6f5!important}
      ${THUMB} *{border-radius:0!important}
      :is(.item-card-container,.game-card-container):hover ${THUMB.replace(':is(.content,main) ', '')}{outline:2px solid #f5cd30}
      ${BTN}{border:1px solid ${line}!important;border-radius:3px!important;background:#e4e7eb!important;color:#14171b!important;box-shadow:${up}!important}
      :is(.content,main) :is(.scroller,.spacer){background:none!important}
      ${BTN} *{color:inherit!important}
      :is(${BTN}):hover{background:#f7f8fa!important}
      :is(${BTN}):active{box-shadow:inset 1px 2px 0 #8d97a2!important;translate:0 1px}
      :is(.content,main,.modal-content,[role=dialog],#rn) :is([class*="btn-primary-"],[class*="btn-cta-"],[class*="btn-growth-"],.foundation-web-button[class*="bg-action-emphasis"],.foundation-web-button[class*="bg-action-success"],.shopping-cart-buy-button button,button.PurchaseButton){background:#217a35!important;color:#fff!important;box-shadow:inset 1px 1px 0 #6fc07f,inset -1px -2px 0 #12501f!important}
      :is(.content,main,.modal-content,[role=dialog],#rn) :is([class*="btn-primary-"],[class*="btn-cta-"],[class*="btn-growth-"]):hover{background:#28903f!important}
      :is(.content,main) :is(h1,h2,.container-header h3,.section-title){font-family:"Comic Sans MS","Comic Sans","Comic Neue",Verdana,sans-serif!important;color:#0f2438!important}
      .content .rbx-tabs-horizontal>.nav-tabs{border:0!important;border-bottom:2px solid ${line}!important;background:none!important;box-shadow:none!important}
      .content .nav-tabs>.rbx-tab>.rbx-tab-heading{border:1px solid ${line}!important;border-bottom:0!important;border-radius:4px 4px 0 0!important;background:#dbe1e7!important;box-shadow:inset 1px 1px 0 #fff!important}
      .content .nav-tabs>.rbx-tab:is(.active,:has(>.active))>.rbx-tab-heading{background:#2f6094!important;color:#fff!important}
      .content .nav-tabs>.rbx-tab:is(.active,:has(>.active))>.rbx-tab-heading *{color:#fff!important}
      .content :is(ul.menu-vertical,.section-content,table.summary,.messages-list,.message-list,.group-list,.group-section-content,.stack-row,.avatar-card-container,.trade-row-list,.trade-list-detail-offer,.stroke-standard.radius-large,.foundation-web-card){border:1px solid #6d7783!important;border-radius:3px!important}
      .trade-row-list .trade-row.selected{background:#d3e4f4!important}
      .trade-row-list .trade-row:hover{background:#eef4fa!important}
      :is(.content,main) :is(input.form-control,textarea.form-control,.input-group,.input-dropdown-btn){border:1px solid #6d7783!important;border-radius:2px!important;background:#fff!important}
      :is(.content,main) a:is(.text-link,.text-name){color:#0a5594!important}
      ::selection{background:#f5cd30;color:#14171b}
      .ronote-search-user:not([data-row]),.rn-dr-panel{${plate}}
      html{scrollbar-color:#c3c7cc #6d747c!important}
      .left-nav .scroll-y{overflow-x:hidden!important}
      ${badge}:has(span){min-width:22px;height:18px!important;${count}}
      ${badge} span{color:#fff!important;font:700 11px/16px Verdana,sans-serif!important}
      .cart-number-container{${count}}.cart-number-container *{color:#fff!important}
      .content [class*="icon-robux"]:not([class*="white"],[class*="container"]),:is(.content,.rbx-header,main,[role=dialog],.modal-content) :is(.icon-regular-robux,.icon-filled-robux){background:${robux} 50%/contain no-repeat!important;-webkit-mask:none!important;mask:none!important}
      :is(.content,.rbx-header,main,[role=dialog],.modal-content) :is(.icon-regular-robux,.icon-filled-robux)::before{content:none!important}
      :is(.content,main) button[aria-pressed][aria-pressed="true"]:is(.foundation-web-button,[class*="bg-inverse-surface"]){background:#0d69ac!important;color:#fff!important;box-shadow:inset 1px 2px 0 #073f69!important}
      .trade-row-list .trade-row.selected{background:#fdf0b8!important;box-shadow:inset 5px 0 0 #f5cd30}
      .trade-row :is(.avatar,.avatar-card-link,.thumbnail-2d-container){border-radius:3px!important}
      .trade-row .thumbnail-2d-container{outline:1px solid #6d7783;background:#d5e6f5!important}
      .ronote-lb .ronote-lb-val[data-n]{color:#17692b!important;background:none!important;border-color:transparent!important;box-shadow:none!important;text-shadow:none!important}
      .ronote-lb .ronote-lb-val[data-n^="-"]{color:#b3201a!important}
      ${offer}{display:flow-root;box-sizing:border-box;width:600px;max-width:100%;margin:12px 0 0!important;padding:0 14px 14px!important;background:#f4f6f8;border:1px solid ${line}!important;border-radius:4px!important;box-shadow:0 3px 0 rgba(0,0,0,.25)}
      .content h3.trade-list-detail-offer-header{display:block;float:none;width:auto;margin:0 -14px 10px;padding:7px 14px;background:#2f6094;box-shadow:inset 0 1px 0 #7ea3c9,0 1px 0 ${line},0 -1px 0 ${line};font:700 13px/18px Verdana,sans-serif!important;color:#fff!important}
      :root{--rn-rest:716px}html[data-rn-ru]{--rn-rest:752px}
      ${desk(plate)}
      ${parts(plate, tile, [4, 3], `border:1px solid ${line}!important;border-radius:3px!important;background:#217a35!important;color:#fff!important;box-shadow:inset 1px 1px 0 #6fc07f,inset -1px -2px 0 #12501f!important`)}
      ${game(plate, tile, [4, 3], 'color:#515a64!important')}
      :is([data-rn=trade-tools]>*,[data-rn=trade-proof-bottom]>button){${key}}
      :is([data-rn=trade-tools]>*,[data-rn=trade-proof-bottom]>button):hover{background:#f7f8fa!important}
      [data-rn=trade-tools]>[data-rn=trade-flex]{color:#8a5a00!important}
      [data-rn=trade-proof-bottom]>button>span:first-child{color:#17792c!important}
      :root{--rn-chat-r:4px}.react-chat-root section{border-radius:4px!important}
      :is(.react-chat-dialog-header,div.react-chat-top-radius){border-radius:3px!important;background:#c3c7cc!important;color:#14171b!important;box-shadow:inset 1px 1px 0 #eceef0,inset -1px -2px 0 #7d848c}
      .container-footer .footer{box-sizing:border-box;padding:4px 18px 14px;${plate}}
      [class*="portal-zindex"][class*="bg-inverse-surface"]{border:1px solid ${line};border-radius:2px!important;background:#fffbd6!important;color:#14171b!important}
      [class*="portal-zindex"][class*="bg-inverse-surface"] *{color:inherit!important}
      ${list}{padding:0!important;background:#fff}
      ${list} .trades-header{margin:0!important;padding:4px 10px 4px 14px;background:#2f6094;border-bottom:1px solid ${line};box-shadow:inset 0 1px 0 #7ea3c9}
      ${list} .trades-header h1{font:700 15px/36px Verdana,sans-serif!important;color:#fff!important}
      ${list} .trades-header-actions button{scale:.8}
      ${list} .trade-filter-chips{position:relative;margin:0!important;padding:10px 0 0;background:#e4e7eb}
      ${list} .trade-filter-chips-scroll{padding:0 10px;gap:3px!important}
      ${list} .trade-filter-chips button[aria-pressed]{height:28px;border-bottom:0!important;border-radius:4px 4px 0 0!important;background:#cfd6de!important;box-shadow:inset 1px 1px 0 #fff!important;font-size:11px!important;translate:none!important}
      ${list} .trade-filter-chips button[aria-pressed][aria-pressed="true"]{background:#fff!important;color:#14171b!important;box-shadow:inset 0 3px 0 #0d69ac!important}
      ${list} .trade-filter-chips::after{content:"${say('Partenaire', 'Trade Partner', 'Handelspartner')}";display:block;padding:6px 14px;border-block:1px solid ${line};background:#c9d3de;box-shadow:inset 0 1px 0 #fff;${label}}
      ${list}:has(.ronote-lb) .trade-filter-chips::before{content:"RAP / Value";position:absolute;right:16px;bottom:7px;z-index:1;${label}}
      ${list} .trade-filter-chips+div{margin-top:0!important}
      ${list} .trade-row{border-bottom:1px solid #c5ccd4}
      ${list} .trade-row:nth-child(even):not(.selected,:hover){background:#eef1f5}
      ${list} .trade-row-divider{display:none!important}
      ${list} .trade-row-details{height:auto!important;padding:10px 14px!important}
      ${list} .trade-row .text-lead{color:#0a5594!important;font-weight:700!important;font-size:13px!important}
      ${list} .trade-row:hover .text-lead{text-decoration:underline}
      .content .limited-icon-container{left:0!important;bottom:0!important;height:15px!important;padding:0!important;gap:0;background:none!important}
      .limited-icon-container>.icon-shop-limited{width:60px!important;height:15px!important;margin:0!important;background:${ribbon(false)} 0 0/100% 100% no-repeat!important;-webkit-mask:none!important;mask:none!important}
      .limited-icon-container:has(>.limited-number-container .limited-number:not(:empty))>.icon-shop-limited{width:74px!important;background-image:${ribbon(true)}!important}
      .limited-icon-container>.limited-number-container{height:15px;margin:0!important;padding:0 4px;background:#fff;color:#14171b!important;font:700 10px/15px Verdana,sans-serif}
      .limited-icon-container>.limited-number-container *{font:inherit!important;color:inherit!important}
      .trade-list-detail-offer .item-card-container{box-sizing:border-box;border:1px solid #a7b0ba;background:#fff}
      .content .trade-list-detail-offer .item-card-thumb-container{border:0!important;border-bottom:1px solid #a7b0ba!important;background:#fff!important}
      .trade-list-detail-offer .thumbnail-2d-container{background:none!important}
      .content .trade-list-detail-offer .item-card-caption{box-sizing:border-box;padding:5px 5px 0!important}
      .trade-list-detail-offer .item-card-name{color:#0a5594!important;font-weight:700!important;font-size:11px!important}
      .trade-list-detail-offer .item-card-price{font-size:12px!important}
      .trade-list-detail-offer .item-card-price::before{content:"${say('Prix moy.', 'Avg. Price:', 'Ø-Preis:')} ";font:400 10px Verdana,sans-serif;color:#515a64}
      .trades-header-nowrap .element{color:#0a5594!important}
      .trades-list-detail>.col-xs-12{display:flow-root;position:relative}
      [data-rn=trade-partner]{position:absolute;top:12px;left:614px;width:138px;overflow:clip;text-align:center;text-decoration:none!important;${plate}}
      [data-rn=trade-partner] b{display:block;padding:7px 8px;border-bottom:1px solid ${line};background:#2f6094;box-shadow:inset 0 1px 0 #7ea3c9;font:700 11px/18px Verdana,sans-serif;color:#fff}
      [data-rn=trade-partner] img{display:block;width:100%;height:150px;object-fit:contain;background:#fff}
      [data-rn=trade-partner] img:not([src]){visibility:hidden}
      [data-rn=trade-partner] span{display:block;overflow:hidden;padding:6px 8px 8px;border-top:1px solid #c5ccd4;text-overflow:ellipsis;white-space:nowrap;font:700 11px/16px Verdana,sans-serif;color:#0a5594}
      [data-rn=trade-partner]:hover span{text-decoration:underline}
      html[data-rn-proof] [data-rn=trade-partner]{display:none!important}`;
  }
  /** Les panneaux de RoNote en racine fermée : mêmes briques, sans toucher à leur mise en page. */
  const OLD_PANEL = `:host{font-family:Verdana,Geneva,sans-serif}
    :host(:is([data-rn="item-sell"],[data-rn="profile-card"])) :is(.box,.pane){border:1px solid #2c3138;border-radius:4px;box-shadow:inset 1px 1px 0 #fff,0 3px 0 rgba(0,0,0,.25)}
    :host(:is([data-rn="item-sell"],[data-rn="profile-card"],[data-rn="proof-panel"])) :is(.go,.s,.b,.send){border-radius:3px}
    :host([data-rn=delta]) .cell{border:1px solid #2c3138;border-radius:3px;background:#e4e7eb;color:#3f4750;box-shadow:inset 1px 1px 0 #fff,inset -1px -2px 0 rgba(0,0,0,.18);text-shadow:none;backdrop-filter:none}
    :host([data-rn=delta]) .cell::before{opacity:.85}
    :host([data-rn=delta]) .cell[data-tone=up]{background:#d3efd5;color:#115422}:host([data-rn=delta]) .cell[data-tone=up] .arrow{background:#217a35}
    :host([data-rn=delta]) .cell[data-tone=down]{background:#fbdcd9;color:#96190f}:host([data-rn=delta]) .cell[data-tone=down] .arrow{background:#c4281c}
    :host([data-ronote=send-quota]) span{height:24px;padding:0 9px;border:1px solid #2c3138;border-radius:3px;background:#fff;color:#14171b;font-family:Verdana,sans-serif;font-size:11px;letter-spacing:0}
    :host(#ronote-nav-players){border-top-color:rgba(0,0,0,.35)}
    :host(#ronote-nav-players) :is(.h,.e){color:#fff;text-shadow:0 1px 0 #33383f,1px 0 0 #33383f,0 -1px 0 #33383f,-1px 0 0 #33383f}
    :host(#ronote-nav-players) .u{margin:0 0 4px;border-radius:2px;background:#c3c7cc;box-shadow:inset 1px 1px 0 #eceef0,inset -1px -2px 0 #7d848c,0 0 0 1px #33383f}
    :host(#ronote-nav-players) .u:hover{background:#d9dce0}
    :host(#ronote-nav-players) :is(.who,.b,.b:hover,.av i){color:#1d2126}:host(#ronote-nav-players) .later .b:first-of-type{color:#7d5200}
    :host(#ronote-nav-players) :is(.av,.av img){border-radius:2px}:host(#ronote-nav-players) .dot{border-color:#c3c7cc}:host(#ronote-nav-players) .b .logo{opacity:1}
    :host([data-rn=profile-card]) .c{--ac:#6a3da0;--good:#17692a;--bad:#b0211a;border-radius:4px;background:#f4f6f8;box-shadow:inset 0 0 0 1px #2c3138,inset 2px 2px 0 #fff,inset 0 -3px 0 #a9b1ba}
    :host([data-rn=profile-card]) .c.tier::after{display:none}
    :host([data-rn=profile-card]) .b{border:1px solid #2c3138;border-radius:3px;background:#e4e7eb;box-shadow:inset 1px 1px 0 #fff,inset -1px -2px 0 #a9b1ba}:host([data-rn=profile-card]) .b:hover{background:#f7f8fa}
    :host([data-rn=profile-card]) :is(.bd,.rg,.rg button){border-radius:3px}
    :host([data-rn=profile-card]) .keep.on{color:#7d5200;background:#fdeebf}:host([data-rn=profile-card]) .it.proj .iv{color:#7d5200}
    :host([data-rn=profile-strip]) .p{height:28px;border-radius:3px;border:1px solid #2c3138;background-color:#e4e7eb;box-shadow:inset 1px 1px 0 #fff,inset -1px -2px 0 rgba(0,0,0,.2)}
    :host([data-rn=profile-strip]) .p .k{opacity:.8}`;

  /* --------------------------------- Neko ---------------------------------- */

  /** Rose et blanc (common/neko.css) : la page est une feuille blanche sur le papier à pattes, et les avatars portent des oreilles. */
  const kit = (name) => { try { return `url("${B.runtime.getURL(`assets/neko/${name}.${name.startsWith('oreille') ? 'svg' : 'webp'}`)}")`; } catch { return 'none'; } };
  /** Le cadre « tête de chat » de Neko, sur tout avatar : un anneau, et deux oreilles qui en sortent sans couture. Couleurs et épaisseur viennent de la photo (common/ears.js) ; mêmes réglages que common/neko.css. `mine` : ton avatar, avec le ruban. */
  const ears = (heads, mine, warm) => `${heads}{position:relative!important;overflow:visible!important;isolation:isolate;border-radius:50%!important;box-shadow:0 0 0 var(--nk-w,2.5px) var(--nk-fur,#fff7fa),0 0 0 calc(var(--nk-w,2.5px)*1.62) var(--nk-ink,#7d2450)!important}
      ${heads} :is(.thumbnail-2d-container,img){border-radius:50%!important;background-color:var(--nk-soft,#fff0f6)!important}
      ${heads}::before,${heads}::after{content:""!important;display:block!important;position:absolute!important;z-index:-1!important;inset:-36% auto auto 27.5%!important;width:45%!important;height:55.8%!important;margin:0;border:0!important;border-radius:0!important;box-shadow:none!important;pointer-events:none;background:var(--nk-bow,none),var(--nk-ear,${kit('oreille-blanc')}) 50%/100% 100% no-repeat!important;opacity:1;rotate:-36deg;transform-origin:50% 154.1%}
      ${heads}::after{rotate:36deg;scale:-1 1}
      ${mine ? `${mine}::after{--nk-bow:${kit('noeud')} 40% 52%/78% no-repeat}` : ''}
      @media (prefers-reduced-motion:no-preference){${heads}::before{animation:nk-ear 6.4s var(--nk-beat,0s) ease-in-out infinite}${heads}::after{animation:nk-ear 7.9s var(--nk-beat,0s) ease-in-out infinite}
      ${warm}:hover ${heads}::before,${heads}:hover::before{animation:nk-perk .7s cubic-bezier(.3,1.6,.5,1)}${warm}:hover ${heads}::after,${heads}:hover::after{animation:nk-perk .7s .07s cubic-bezier(.3,1.6,.5,1)}}
      @keyframes nk-ear{0%,62%,82%,100%{transform:none}66%{transform:translateY(-80%) rotate(-11deg) translateY(80%)}70%{transform:translateY(-80%) rotate(5deg) translateY(80%)}74%{transform:translateY(-80%) rotate(-8deg) translateY(80%)}}
      @keyframes nk-perk{0%,100%{transform:none}32%{transform:scale(1.05,1.12)}58%{transform:scale(.99,.965)}80%{transform:scale(1.01,1.02)}}`;
  const LACE = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 14"><path fill="#fff" fill-rule="evenodd" d="M0 0h24v3a12 10.500 0 0 1-24 0zM12 7.200a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400zM5.600 4.800a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600zM18.400 4.800a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z"/></svg>')}")`;
  const HEAD = ':is(.rbx-header .avatar,.left-nav a>span:has(>.thumbnail-2d-container),:is(.content,main) .avatar:has(img):not(.avatar *),.react-chat-dialog-avatar-wrap)', NEKO_HEAD = ':is(.pic,.rn-dr-av,.av:not(img,.pic *):has(img))';
  /** Une photo vient d'arriver, dans la page ou dans un panneau : sa tête prend sa couleur. */
  const dress = (e) => { const el = settings.uiTheme === 'neko' && !dead && e.target.tagName === 'IMG' && e.target.closest(`${HEAD},${NEKO_HEAD}`); if (el) rnEars.dress(el); };
  function nekoPage() {
    const url = (body, box) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${body}</svg>`)}")`;
    const paw = (c, o = 1) => `<g fill="${c}" fill-opacity="${o}"><ellipse cx="12" cy="15.6" rx="5" ry="4.1"/><ellipse cx="5.2" cy="10.6" rx="1.9" ry="2.5" transform="rotate(-24 5.2 10.6)"/><ellipse cx="9.4" cy="6.9" rx="1.95" ry="2.7" transform="rotate(-8 9.4 6.9)"/><ellipse cx="14.6" cy="6.9" rx="1.95" ry="2.7" transform="rotate(8 14.6 6.9)"/><ellipse cx="18.8" cy="10.6" rx="1.9" ry="2.5" transform="rotate(24 18.8 10.6)"/></g>`;
    const paper = url(`<g transform="translate(14 12) rotate(-18 12 12)">${paw('#fff', .62)}</g><g transform="translate(82 70) rotate(22 12 12) scale(1.15)">${paw('#fff', .62)}</g><path d="M96 22c-3-4-9-1-6 4l6 6 6-6c3-5-3-8-6-4zM30 84c-2-3-7-1-5 3l5 5 5-5c2-4-3-6-5-3z" fill="#ff9dc0" fill-opacity=".34"/>`, '0 0 128 112');
    const line = '#ffc7db', pad = `background:#fff!important;border:1.5px solid ${line}!important;border-radius:18px!important;box-shadow:0 8px 24px rgba(214,50,120,.16)!important`, main = 'linear-gradient(#ea4a90,#d42873)', gloss = 'inset 0 1.5px 0 rgba(255,255,255,.45),0 3px 8px rgba(214,40,115,.3)';
    const self = ':is(.rbx-header .avatar,.left-nav a>span:has(>.thumbnail-2d-container))', head = HEAD;
    const row = ':is(.friends-carousel-list-container>*,.trade-row-list .trade-row,.trade-row-list div:has(>.trade-row),.avatar-card)';
    // Les pièces de Roblox ont des oreilles, elles aussi : posées sur leur arête du haut, de leur couleur. Le bouton qui compte et ce qui est ouvert les gardent, une carte les dresse sous la souris.
    const tip = (c, inside, edge) => url(`<path d="M1.500 18C2 11 3.500 5 6.500 2.200 8 .8 10 .8 11.500 2 17.500 6 22.500 12 25 18" fill="${c}" stroke="${edge}" stroke-width="1.500"/><path d="M6.500 18C7 12.500 8 8.500 9.300 6.500 13.500 9 17.500 13 19.500 18Z" fill="${inside}"/>`, '0 0 26 18');
    const cat = (sel, ink, [w, side], more = '') => { const both = sel.map(q => `${q}::before,${q}::after`).join(','); return `${sel.join(',')}{position:relative;overflow:visible!important}
      ${both}{content:""!important;display:block!important;position:absolute!important;z-index:1;inset:auto auto calc(100% - 1.5px) ${side}px!important;width:${w}px!important;height:${Math.round(w * .69)}px!important;margin:0;border:0!important;border-radius:0!important;opacity:1!important;pointer-events:none;background:${ink} 50% 100%/100% 100% no-repeat!important;box-shadow:none!important;transform-origin:50% 100%;transition:scale .32s cubic-bezier(.3,1.7,.5,1),translate .3s cubic-bezier(.3,1.6,.5,1);${more}}
      ${sel.map(q => `${q}::after`).join(',')}{left:auto!important;right:${side}px!important;transform:scaleX(-1)}`; };
    const PINK = tip('#ea4a90', '#ffb0cf', '#ea4a90'), MILK = tip('#fff', '#ffb0cf', '#fff'), EDGED = tip('#fff5f9', '#ffb0cf', line);
    const beans = url(paw('#fff', .3), '0 0 24 24'), all = (q) => q.split('|').map(x => `:is(.content,main,[role=dialog],.modal-content) ${x}`);
    const BIG = all('[class*="btn-growth-"]|.shopping-cart-buy-button button|button.PurchaseButton|.trade-buttons>button.bg-action-emphasis|.foundation-web-button.bg-action-emphasis.height-1200');
    return `html:not([data-rn-bg]) body{background:transparent!important}
      ${cat(BIG, PINK, [24, 22])}
      :is(.content,main) :is([class*="btn-growth-"],.shopping-cart-buy-button button,button.PurchaseButton){margin-top:13px!important}
      ${BIG.map(q => `${q}:hover::before,${q}:hover::after`).join(',')}{scale:1.06 1.3}
      ${cat(['.left-nav a[class*="bg-shift-"]'], MILK, [18, 18])}
      ${cat(['.trade-filter-chips-scroll button[class*="bg-inverse-surface"]'], PINK, [13, 12])}
      .trade-filter-chips-scroll{padding:12px 3px 5px!important;margin:-12px -3px -5px!important}
      ${cat([':is(.content,main) :is(.item-card-container,.game-card-container)'], EDGED, [32, 16], 'scale:1 0;')}
      :is(.content,main) :is(.item-card-container,.game-card-container):hover::before,:is(.content,main) :is(.item-card-container,.game-card-container):hover::after{scale:1 1;translate:0 -3px}
      html:not([data-rn-bg]) body::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;contain:strict;background:${[['fraise', '97.5% 24%', 74], ['noeud', '95.5% 58%', 92], ['cupcake', '98% 88%', 70]].map(([n, at, w]) => `${kit(n)} ${at}/${w}px no-repeat`)},${paper} 0 0/150px 131px,linear-gradient(#ffd0e2,#ffe3ee)}
      :is(${PAGE}){--color-surface-0:#fff!important;--color-surface-100:#fff7fa!important;--color-surface-200:#fff0f6!important;--color-surface-300:#ffe0ec!important}
      html:not([data-rn-bg]) :is(.content,#content):not(:is(.content,#content) *){background:rgba(255,255,255,.95)!important;box-shadow:0 0 0 14px rgba(255,255,255,.95);border-radius:6px}
      .rbx-header.navbar-fixed-top{background:linear-gradient(#ff8db6,#ff7fac)!important;border-bottom:0!important;box-shadow:0 2px 12px rgba(214,50,120,.25)!important}
      .rbx-header .navbar-brand>span{filter:url(#gl-logo)}
      .rbx-header :is(ul.rbx-navbar,ul.navbar-right) :is(a,button,.text-header,[class*=icon-]){color:#5c0f36!important}
      .rbx-header :is(.rbx-navbar-signup,.rbx-navbar-login){border:0!important;border-radius:99px!important;background:#fff!important;color:#a8135a!important}
      .cart-number-container{background:#d42873!important}
      #navbar-search-input{border:0!important;border-radius:99px!important;background:#fff!important;color:#4c1632!important}
      :is(${PANE}){background:linear-gradient(#ffb3cf,#ffd0e2)!important;border-right:0!important;box-shadow:2px 0 14px rgba(214,50,120,.14)!important}
      .left-nav :is(a,li>button){margin-block:2px;border-radius:99px!important;color:#6d1540!important}
      .left-nav :is(a,li>button) *{color:inherit!important}
      .left-nav :is(a,li>button):hover{background:rgba(255,255,255,.5)!important}
      .left-nav a[class*="bg-shift-"]{background:#fff!important;color:#cf1f6e!important;box-shadow:0 3px 10px rgba(160,25,85,.2)}
      ${OVER}{${pad};backdrop-filter:none!important}
      ${THUMB}{border:1.5px solid ${line};border-radius:18px!important;overflow:hidden;background:linear-gradient(#fff5f9,#ffe3ee)!important;transition:translate .3s cubic-bezier(.3,1.6,.5,1),box-shadow .2s}
      :is(.item-card-container,.game-card-container):hover ${THUMB.replace(':is(.content,main) ', '')}{translate:0 -3px;box-shadow:0 10px 22px rgba(214,50,120,.25)}
      ${BTN}{border:1.5px solid ${line}!important;border-radius:99px!important;background:#fff!important;color:#a8135a!important;box-shadow:0 2px 0 #ffd0e1!important}
      ${BTN} *{color:inherit!important}
      :is(${BTN}):hover{background:#fff0f6!important;border-color:#f79fc0!important}
      :is(.content,main) :is(.scroller,.spacer){background:none!important}
      :is(.content,main,.modal-content,[role=dialog],#rn) :is([class*="btn-primary-"],[class*="btn-cta-"],[class*="btn-growth-"],.foundation-web-button[class*="bg-action-emphasis"],.foundation-web-button[class*="bg-action-success"],.shopping-cart-buy-button button,button.PurchaseButton){border-color:transparent!important;border-radius:99px!important;background:${main}!important;color:#fff!important;box-shadow:${gloss},0 3px 0 #b01c5c!important;transition:translate .15s,box-shadow .15s!important}
      ${BIG.map(q => `${q}:not(#a)`).join(',')}{background:${beans} right 12px top 50%/20px no-repeat,${main}!important}
      /* Une touche moelleuse : elle a une épaisseur, et s'enfonce. */
      :is(.content,main,.modal-content,[role=dialog],#rn) :is([class*="btn-primary-"],[class*="btn-cta-"],[class*="btn-growth-"],.foundation-web-button[class*="bg-action-"],.shopping-cart-buy-button button,button.PurchaseButton):active{translate:0 3px;box-shadow:inset 0 1.5px 0 rgba(255,255,255,.45)!important}
      :is(.content,main,.modal-content,[role=dialog]) :is(.foundation-web-button,button.radius-circle)>div.absolute{border-radius:inherit}
      .trade-buttons{display:flex;gap:12px;padding-top:16px;max-width:604px}
      .trade-buttons>button{flex:1;min-width:0;max-width:190px;height:44px!important;font-size:15px!important}
      :is(.content,main,.modal-content) :is([class*="btn-alert-"],.foundation-web-button[class*="bg-action-alert"]){border:1.5px solid #ffc0b4!important;border-radius:99px!important;background:#fff1ee!important;color:#b8301a!important;box-shadow:0 2px 0 #ffd6cc!important}
      .see-all-link-icon{border:1.5px solid ${line}!important;border-radius:99px!important;background:#fff!important;color:#a8135a!important;padding:5px 30px 5px 14px!important;box-shadow:0 2px 0 #ffd0e1}
      .see-all-link-icon::after{content:"→"!important;right:12px!important;width:auto!important;height:auto!important;transform:none!important;background:none!important;color:inherit;font-size:14px;line-height:1}
      /* Les deux offres : une boîte à dentelle, le total sur un pointillé. */
      .content .trade-list-detail-offer{position:relative;box-sizing:content-box;margin-bottom:12px;padding:22px 16px 14px!important;border:1.5px solid ${line}!important;background:linear-gradient(#fff5f9,#fff 90px)}
      .content .trade-list-detail-offer::before{content:"";position:absolute;inset:0 0 auto;height:14px;border-radius:16px 16px 0 0;background:${LACE} 0 -1px/24px 14px repeat-x;filter:drop-shadow(0 1.5px 1px rgba(214,50,120,.28));pointer-events:none}
      :root{--rn-rest:726px}html[data-rn-ru]{--rn-rest:762px}
      @media(max-height:830px){.content .trade-list-detail-offer{padding:15px 16px 6px!important}.content .trade-list-detail-offer::before{height:9px;background-size:16px 9px}.trade-buttons{padding-top:8px}}
      ${desk(pad)}
      ${parts(pad, 'background:#fff0f6!important;border:0!important;box-shadow:none!important', [18, 14], `border:0!important;border-radius:99px!important;background:${main}!important;color:#fff!important;box-shadow:${gloss}!important`)}
      #content .item-name-container h1::after{content:none!important}
      ${game(pad, 'background:#fff0f6!important;border:0!important;box-shadow:none!important', [18, 14], 'color:#8a4a68!important')}
      #game-detail-page .game-name::after{content:none!important}
      .limited-icon-container{border-radius:99px!important;background:rgba(255,255,255,.92)!important;color:#a8135a!important}
      .limited-icon-container *{color:#a8135a!important}
      .left-nav .foundation-web-status-indicator,.notification-red,.rbx-header .notification-blue{border-radius:99px!important;background:#d42873!important;color:#fff!important}
      .trade-row .text-date-hint{color:#a3617f!important}
      :is(.content,main) :is(h1,h2,.container-header h3,.section-title){color:#6d1f45!important}
      .content .rbx-tabs-horizontal>.nav-tabs{border:0!important;border-radius:99px;background:#ffe3ee!important;box-shadow:none!important}
      .content .nav-tabs>.rbx-tab>.rbx-tab-heading{border:0!important;border-radius:99px!important;box-shadow:none!important}
      .content .nav-tabs>.rbx-tab:is(.active,:has(>.active))>.rbx-tab-heading{background:${main}!important;box-shadow:${gloss}!important}
      .content .nav-tabs>.rbx-tab:is(.active,:has(>.active))>.rbx-tab-heading *{color:#fff!important}
      .content :is(ul.menu-vertical,.section-content,table.summary,.messages-list,.message-list,.group-list,.group-section-content,.stack-row,.avatar-card-container,.trade-row-list,.trade-list-detail-offer){border-color:${line}!important;border-radius:18px!important}
      .trade-row-list .trade-row{border-radius:14px}
      .trade-row-list .trade-row:hover{background:#fff0f6!important}
      .trade-row-list .trade-row.selected{background:#ffe0ec!important;box-shadow:inset 4px 0 0 #e23580}
      :is(.content,main) button[aria-pressed][aria-pressed="true"]:is(.foundation-web-button,[class*="bg-inverse-surface"]){background:${main}!important;color:#fff!important;box-shadow:${gloss}!important}
      :is(.content,main) :is(input.form-control,textarea.form-control,.input-group,.input-dropdown-btn){border:1.5px solid ${line}!important;border-radius:14px!important;background:#fff!important}
      :is(.content,main) a:is(.text-link,.text-name){color:#cf1f6e!important}
      ::selection{background:#ff9dc0;color:#4c1632}
      ${ears(head, self, ':is(.avatar-card,.trade-row,.friends-carousel-tile,.left-nav a,.age-bracket-label)')}
      ${row}:nth-child(3n+2){--nk-beat:-2.3s}${row}:nth-child(3n){--nk-beat:-4.1s}
      /* Les oreilles dépassent : la rangée d'amis les coupait. */
      :is(.friends-carousel-container,.friends-carousel-list-container){height:auto!important;margin:-26px 0 0 -10px!important;padding:26px 0 0 10px!important}
      .rbx-header.navbar-fixed-top::after{content:""!important;display:block!important;position:absolute;inset:100% 0 auto;z-index:-1;height:14px;pointer-events:none;background:${LACE} 0 0/24px 14px repeat-x;filter:drop-shadow(0 2px 2px rgba(190,40,105,.22))}
      :is(.content,main) :is(h1:not(:has([data-ronote])),.container-header h2,.container-header h3)::after{content:" ⋆˚౨ৎ";color:#ff9dc0;font-weight:400}
      .ronote-search-user:not([data-row]),.rn-dr-panel{${pad}}
      :is([data-rn=trade-tools]>*,[data-rn=trade-proof-bottom]>button){border:1.5px solid ${line}!important;border-radius:99px!important;background:#fff!important;color:#a8135a!important;box-shadow:0 2px 0 #ffd0e1!important}
      .react-chat-root section{border-radius:18px!important}
      :is(.react-chat-dialog-header,div.react-chat-top-radius){border-radius:16px!important;background:#ff9dc0!important;color:#5c0f36!important}
      .container-footer .footer{box-sizing:border-box;padding:4px 18px 14px;${pad}}
      html{scrollbar-color:#f79fc0 #ffe3ee!important}
      .left-nav .scroll-y{overflow-x:hidden!important}
      /* De la place au-dessus des têtes : la barre et le menu coupaient les oreilles. */
      .left-nav .scroll-y>div{padding-top:20px}.rbx-header .avatar-headshot-xs{scale:.86;translate:0 4px}`;
  }
  const NEKO_PANEL = () => `:host([data-ronote="send-quota"]) span{color:#a8135a!important;background:#ffe0ec!important}
    ${ears(NEKO_HEAD, '', ':is(.u,.c,.r,button)')}
    .av:has(>img) img{border-radius:50%}.u:nth-child(3n+2){--nk-beat:-2.3s}.u:nth-child(3n){--nk-beat:-4.1s}
    :host(:is([data-rn="item-sell"],[data-rn="profile-card"])) :is(.box,.pane){border:1.5px solid #ffc7db;border-radius:18px;background:#fff;box-shadow:0 6px 18px rgba(214,50,120,.14)}
    :host(:is([data-rn="item-sell"],[data-rn="profile-card"],[data-rn="proof-panel"])) :is(.go,.s,.b,.send){border-radius:99px}
    :host([data-rn=delta]) .cell{border-radius:99px;background:#ffe9f1;color:#84435f;box-shadow:inset 0 0 0 1.5px #ffc7db;text-shadow:none;backdrop-filter:none}
    :host([data-rn=delta]) .cell[data-tone=up]{background:#d6f5e6;color:#0c5a3a;box-shadow:inset 0 0 0 1.5px #a5e3c6}:host([data-rn=delta]) .cell[data-tone=up] .arrow{background:#1f9d69}
    :host([data-rn=delta]) .cell[data-tone=down]{background:#ffe2d6;color:#8f2606;box-shadow:inset 0 0 0 1.5px #f8bfa8}:host([data-rn=delta]) .cell[data-tone=down] .arrow{background:#d9501f}
    :host(#ronote-nav-players){border-top-color:rgba(255,255,255,.6)}:host(#ronote-nav-players) :is(.h,.e,.who,.b,.av i){color:#6d1540}
    :host(#ronote-nav-players) .u{border-radius:99px}:host(#ronote-nav-players) .u:hover{background:rgba(255,255,255,.5)}
    :host([data-rn=profile-card]) .c{--ac:#cf1f6e;--good:#12744c;--bad:#b4320c;border-radius:20px;background:#fff;box-shadow:inset 0 0 0 1.5px #ffc7db}
    :host([data-rn=profile-card]) .c.tier::after{display:none}
    :host([data-rn=profile-card]) .b{border:1.5px solid #ffc7db;background:#fff;color:#a8135a}:host([data-rn=profile-card]) .b:hover{background:#fff0f6}
    :host([data-rn=profile-strip]) .p{border-radius:99px}`;

  /* ------------------------------ Roblox 2017 ------------------------------ */

  /** Le site de 2017 (common/y2017.css) : la barre bleue et ses noms d'alors, « Hello, … ! » sur l'accueil, des cartes blanches sur du gris. */
  /** Ton nom et ta photo, pour « Hello » : rien en mode anonyme, ni hors de l'accueil. */
  function me17() {
    const user = !anon && /\/home\/?$/.test(location.pathname) && document.querySelector('meta[name=user-data]')?.dataset;
    return user ? [(user.displayname || user.name || '').replace(/[\\"<>\n]/g, ''), document.querySelector('.left-nav .thumbnail-2d-container img')?.src || ''] : ['', ''];
  }
  function page17() {
    // Les mesures et les couleurs relevées sur le site d'avril 2017 : bleu de la barre, bleu des liens, vert des Robux, gris des libellés.
    const sky = '#00a2ff', green = '#02b757', lift = '0 1px 4px rgba(25,25,25,.3)', flat = 'box-shadow:none!important', thin = '"RoNote 17","Segoe UI"';
    const card = `background:#fff!important;border:0!important;border-radius:3px!important;box-shadow:${lift}!important`;
    const lang = (document.documentElement.lang || navigator.language || '').slice(0, 2).toLowerCase(), say = (fr, en, de) => (lang === 'fr' ? fr : globalThis.RoNoteDE?.(en, de) ?? en);
    const word = (at, text, size = 16) => `${at}{font-size:0!important}${at}::after{content:"${text}";font-size:${size}px}`;
    const draw = (box, art) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box}">${art}</svg>`)}")`;
    // Source Sans, la police du site d'alors, sous le nom de celles d'aujourd'hui ; Segoe UI si elle ne vient pas.
    const fonts = ['Builder Sans', 'HCo Gotham SSm', 'RoNote 17'].flatMap(n => [300, 400, 500, 600, 700, 800].map(w => { const [cut, near] = w > 500 ? ['semibold', ' Semibold'] : w > 300 ? ['regular', ''] : ['light', ' Light'];
      return `@font-face{font-family:"${n}";src:url("${B.runtime.getURL(`assets/dix-sept/${cut}.woff2`)}") format("woff2"),local("Segoe UI${near}");font-weight:${w};font-display:swap}`; })).join('');
    const tilt = draw('32 32', '<path fill="#fff" fill-rule="evenodd" d="M8.200 3 29 8.600 23.800 29 3 23.400zM14 12.300l-1.900 6 6 1.700 1.800-6.200z"/>');
    const coin = (ink) => draw('28 28', `<g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round"><circle cx="14" cy="14" r="12" stroke-width="2.300"/><path stroke-width="1.900" d="M7.300 18.600V9.600h3.300a2.500 2.500 0 0 1 0 5H7.300M10.500 14.700l2.700 3.900M20.700 11.500c-.4-1.200-1.500-1.900-2.900-1.900-1.600 0-2.700.9-2.700 2.200 0 3.100 5.800 1.500 5.800 4.500 0 1.400-1.200 2.300-3 2.300-1.500 0-2.700-.7-3.100-2M17.900 7.800v1.800M17.900 18.600v1.800"/></g>`);
    const star = (fill) => draw('28 28', `<path d="m14 3 3.300 7.200 7.900.9-5.900 5.300 1.600 7.800L14 20.300l-6.900 3.900 1.600-7.800-5.900-5.300 7.900-.9z" fill="${fill}" stroke="#f6b31b" stroke-width="2" stroke-linejoin="round"/>`);
    const arrow = (d) => draw('28 28', `<path d="${d}" fill="none" stroke="#757575" stroke-width="2"/>`);
    // Le ruban au pied des vignettes : LIMITED, et son U quand l'exemplaire est numéroté.
    const ribbon = (u) => draw(`${u ? 76 : 62} 16`, `${u ? '<path d="M50 0h19l7 16H50z" fill="#f68802"/><path d="M63.500 4.200v4.600a2.700 2.700 0 0 0 5.300 0V4.200" fill="none" stroke="#fff" stroke-width="2"/>' : ''}<path d="M0 0h53l8 16H0z" fill="${green}"/><text x="4" y="12.300" textLength="46" lengthAdjust="spacingAndGlyphs" font-family="Segoe UI,Arial" font-weight="700" font-size="11.500" fill="#fff">LIMITED</text>`);
    const main = ':is(.content,main)', robux = ':is(.content,main,[role=dialog],.modal-content,#rn)', menu = '.left-nav li>:is(a,button)';
    const item = '.page-content .clearfix:has(>#item-thumbnail-container-frontend)', tabs = '.trade-filter-chips-scroll>button:not(#rn-0)', votes = '.vote-percentage-label[style*="--rn-v"]';
    const [name, face] = me17(), adult = document.querySelector('meta[name=user-data]')?.dataset.isunder13 === 'false', hello = name ? `:is(.home-container,#HomeContainer) .container-header:has(>h1){display:flex!important;justify-content:flex-start!important;align-items:center;gap:26px;margin:8px 0 26px!important}
      ${/^https:\/\/[a-z0-9.-]+\.rbxcdn\.com\/[\w./-]+$/.test(face) ? `:is(.home-container,#HomeContainer) .container-header:has(>h1)::before{content:"";flex:none;float:none;width:150px;height:150px;border-radius:50%;background:url("${face}") 50%/cover,#fff;box-shadow:${lift}}` : ''}
      :is(.home-container,#HomeContainer) .container-header>h1{font-size:0!important}
      :is(.home-container,#HomeContainer) .container-header>h1::after{content:"${say('Bonjour, {0} !', 'Hello, {0}!', 'Hallo, {0}!').replace('{0}', name)}";font:300 40px/1.2 ${thin},sans-serif;color:#191919}` : '';
    return `${fonts}
      html:not([data-rn-bg]) body{background:#e3e3e3!important}:root{--rn-bar:#e3e3e3}
      :is(${PAGE}){--color-surface-0:#fff!important;--color-surface-100:#fff!important;--color-surface-200:#f2f2f2!important;--color-surface-300:#e3e3e3!important}
      html:not([data-rn-bg]) :is(.content,#content,.container-main):not([class*="modal"]){background:none!important}

      .rbx-header.navbar-fixed-top{background:#0074bd!important;border:0!important;${flat}}
      .rbx-header .navbar-brand>span{background:${tilt} 0 50%/28px 28px no-repeat!important;-webkit-mask:none!important;mask:none!important}.rbx-header .navbar-brand>span::before{content:none!important}
      .rbx-header .icon-logo-r{background-position:50%!important}
      .rbx-header :is(ul.rbx-navbar,ul.navbar-right) :is(a,button,span,.text-header,[class*=icon-]){color:#fff!important}
      .rbx-header .nav-menu-title{font-weight:400!important;font-size:16px!important}
      .rbx-header ul.rbx-navbar a:hover{background:rgba(25,25,25,.12)!important;border-radius:3px!important}
      ${word('.rbx-header #nav-charts-md-link', say('Jeux', 'Games', 'Spiele'))}${word('.rbx-header #nav-marketplace-md-link', say('Catalogue', 'Catalog', 'Katalog'))}${word('.rbx-header #header-develop-md-link', say('Développer', 'Develop', 'Entwickeln'))}${word('.rbx-header #navigation-robux-md-container a,.rbx-header .robux-menu-btn', 'ROBUX')}
      ${adult ? '.rbx-header .age-bracket-label>a::after{content:": 13+";order:1;flex:none;color:#fff;font-size:16px}.rbx-header .age-bracket-label>a>section{order:2}' : ''}
      .rbx-header :is(.rbx-navbar-signup,.rbx-navbar-login){border:0!important;background:none!important}
      .cart-number-container{background:#f68802!important}
      #navbar-search-input{border:0!important;border-radius:3px!important;background:#fff!important;color:#191919!important;font-weight:300!important}#navbar-search-input::placeholder{color:#8a8a8a!important}
      .rbx-header :is(.icon-regular-robux,.icon-filled-robux,[class*="icon-robux"]:not([class*="container"])){background:${coin('#fff')} 50%/contain no-repeat!important;-webkit-mask:none!important;mask:none!important}.rbx-header :is(.icon-regular-robux,.icon-filled-robux)::before{content:none!important}

      :is(${PANE}){background:#fff!important;border-right:0!important;box-shadow:0 0 3px rgba(25,25,25,.3)!important}
      ${menu}{border-radius:0!important;background:none!important;color:#191919!important;font-weight:400!important}${menu} *{font-weight:400!important}${menu}>[class*="group-hover"]{display:none!important}
      ${menu} .icon{color:#757575!important}
      .left-nav li>a:is(:hover,[class*="bg-shift-"]),.left-nav li>a:is(:hover,[class*="bg-shift-"]) .icon{color:#0095ec!important}
      .left-nav li:first-child:has(img){padding-bottom:8px;border-bottom:1px solid #e3e3e3}
      .left-nav a :is([class*="bg-system-alert"],[class*="bg-action-alert"],.notification-red,.notification-blue){background:${sky}!important;color:#fff!important}
      ${word('.left-nav a[href*="/communities"]>.text-truncate-end', say('Groupes', 'Groups', 'Gruppen'))}${word('.left-nav a[href*="blog.roblox.com"]>.text-truncate-end', 'Blog')}
      .left-nav ul:has(a[href$="/plus"]){display:flex;flex-direction:column}.left-nav li:has(>a[href$="/plus"]){order:1}.left-nav li:has(>a>img:only-child){order:2}
      .left-nav a[href$="/plus"]{justify-content:center!important;height:32px!important;border-radius:3px!important;background:${sky}!important;color:#fff!important}.left-nav a[href$="/plus"]:hover{background:#32b5ff!important;color:#fff!important;box-shadow:0 1px 3px rgba(150,150,150,.74)}
      .left-nav a[href$="/plus"]>:not(.text-truncate-end){display:none!important}${word('.left-nav a[href$="/plus"]>.text-truncate-end', say('Améliorer', 'Upgrade Now', 'Jetzt upgraden'))}

      ${OVER}{${card};backdrop-filter:none!important}
      :is(.modal-content,[role=dialog][class*="bg-surface-"]){border-radius:0!important;box-shadow:0 5px 15px rgba(0,0,0,.5)!important}.modal-header{border-bottom:1px solid #b8b8b8!important}
      ${THUMB}{border:0!important;border-radius:3px 3px 0 0!important;overflow:hidden;background:#fff!important}${THUMB} *{border-radius:0!important}${THUMB} .thumbnail-2d-container{background-color:#fff!important}
      ${main} .item-card-thumb-container{border-bottom:1px solid #e3e3e3!important}
      ${main} :is(.item-card-container,.game-card-container){border-radius:3px!important;background:#fff!important;box-shadow:${lift};overflow:hidden;transition:box-shadow .2s}
      ${main} :is(.item-card-container,.game-card-container):hover{box-shadow:0 1px 6px rgba(25,25,25,.75)}
      ${main} :is(.item-card-caption,.game-card-container :is(.info-container,.game-card-name,.game-card-info)){padding-inline:6px}
      ${main} .game-card-container :is(.info-container,.info-metadata-container) :is(.game-card-name,.game-card-info){padding-inline:0}
      ${main} :is(.item-card-name,.game-card-name){color:#191919!important;font:300 16px/1.35 ${thin},sans-serif!important}
      ${main} .game-card-name{display:block!important;overflow:hidden!important;white-space:nowrap!important;text-overflow:ellipsis!important}
      ${main} :is(.item-card-creator,.item-card-secondary-info,.game-card-info,.game-card-info *){color:#757575!important;font-size:12px!important;font-weight:400!important}
      ${main} .game-card-info{display:flex!important;flex-wrap:wrap;align-items:center;gap:3px 5px;height:auto!important;padding-bottom:7px!important}
      ${main} .game-card-info .icon-playing-counts-gray{display:none!important}${main} .game-card-info .playing-counts-label{order:-1;width:100%;margin:0!important}${main} .game-card-info .playing-counts-label::after{content:" ${say('en jeu', 'Playing', 'spielen')}"}
      ${main} .game-card-info ${votes}{flex:none;width:98px!important;height:5px;margin:0!important;overflow:hidden;color:transparent!important;font-size:0!important;background:linear-gradient(#757575,#757575) 0/var(--rn-v) 100% no-repeat #b8b8b8;-webkit-mask:repeating-linear-gradient(90deg,#000 0 18px,transparent 18px 20px);mask:repeating-linear-gradient(90deg,#000 0 18px,transparent 18px 20px)}
      ${main} .game-card-container:hover ${votes}{background-image:linear-gradient(${green},${green})}
      ${main} .horizontal-scroller>*>.scroller{border:1px solid #b8b8b8!important;border-radius:0!important;background:#fff!important;opacity:1!important}${main} .horizontal-scroller>*>.scroller.disabled{border-color:transparent!important;background:rgba(255,255,255,.3)!important}${main} .horizontal-scroller>*>.scroller:not(.disabled):hover{box-shadow:0 1px 3px rgba(150,150,150,.74)}
      ${main} :is(.spacer,.scroller .spacer){background:none!important}

      ${BTN}{border:1px solid #b8b8b8!important;border-radius:3px!important;background:#fff!important;color:#191919!important;font-weight:400!important}
      ${BTN} *{color:inherit!important;font-weight:400!important}
      :is(${BTN}):hover{box-shadow:0 1px 3px rgba(150,150,150,.74)!important}
      :is(.content,main,.modal-content,[role=dialog],#rn) :is([class*="btn-primary-"],[class*="btn-cta-"],.foundation-web-button[class*="bg-action-emphasis"]),${main} :is(.see-all-link-icon,.see-all-link,.btn-more){border-color:transparent!important;border-radius:3px!important;background:${sky}!important;color:#fff!important}
      :is(.content,main,.modal-content,[role=dialog],#rn) :is([class*="btn-primary-"],[class*="btn-cta-"],.foundation-web-button[class*="bg-action-emphasis"],.see-all-link-icon,.see-all-link,.btn-more):hover{background:#32b5ff!important}
      ${main} :is(.see-all-link-icon,.see-all-link,.btn-more){box-sizing:border-box;min-width:90px;height:auto!important;padding:4px 14px!important;text-align:center;text-decoration:none!important;font:400 14px/14px ${thin},sans-serif!important}${main} .see-all-link-icon::before,${main} .see-all-link-icon::after{content:none!important}
      :is(.content,main,.modal-content,[role=dialog],#rn) :is([class*="btn-growth-"],[class*="btn-common-play-game"],.foundation-web-button[class*="bg-action-success"],.shopping-cart-buy-button .btn-container:first-child :is(a,button),.trade-buttons .foundation-web-button[class*="bg-action-emphasis"],button.PurchaseButton){border-color:transparent!important;border-radius:3px!important;background:${green}!important;color:#fff!important}
      :is(.content,main,.modal-content,[role=dialog],#rn) :is([class*="btn-growth-"],[class*="btn-common-play-game"],.shopping-cart-buy-button .btn-container:first-child :is(a,button),.trade-buttons .foundation-web-button[class*="bg-action-emphasis"],button.PurchaseButton):hover{background:#3fc679!important}

      ${main} :is(h1,h2,h3,.container-header h3,.section-title,.home-sort-header-container span){font-family:${thin},sans-serif!important;font-weight:300!important;color:#191919!important}
      ${main} :is(.container-header h2,.container-header h3,.home-sort-header-container span,.item-list-carousel-title *){font-size:24px!important;line-height:1.25!important}
      ${word(`${main} .games-list-header>h1`, say('Jeux', 'Games', 'Spiele'), 34)}${word(`${main} .catalog-header .heading>a`, say('Catalogue', 'Catalog', 'Katalog'), 34)}
      ${main} :is(.text-label,.text-label *:not(a,a *)){color:#8c8c8c!important;font-weight:400!important}
      ${main} :is(.description-content,.font-body,.text-content){font-weight:300!important;color:#191919!important}
      ${main} a:is(.text-link,.text-name,.creator-name){color:#0090e6!important;font-weight:400!important}

      ${robux} [class*="icon-robux"]:not([class*="white"],[class*="container"]),${robux} :is(.icon-regular-robux,.icon-filled-robux){background:${coin(green)} 50%/contain no-repeat!important;-webkit-mask:none!important;mask:none!important}${robux} :is(.icon-regular-robux,.icon-filled-robux)::before{content:none!important}
      ${robux} [class*="icon-robux"]~:is(.text-robux,.text-robux-tile,.text-robux-lg){margin-left:3px;color:#029b4b!important;font-weight:400!important}${robux} [class*="icon-robux"]~.text-robux-lg{color:${green}!important}

      ${item}{box-sizing:border-box;margin:0 0 18px!important;padding:15px;${card}}
      ${item} .item-name-container{border-color:#e3e3e3!important}${item} h1{font-size:30px!important;font-weight:400!important}
      ${item} .thumbnail-holder{box-sizing:border-box;border:1px solid #e3e3e3!important;border-radius:0!important;background:#fff!important}${item} .thumbnail-holder *{border-radius:0!important;background-color:#fff!important}
      ${item} .price-info:has(.item-purchase-btns-container){display:grid;grid-template-columns:minmax(0,1fr) 170px;align-content:start;column-gap:12px}
      ${item} .price-info>*{grid-column:1}${item} .price-info>.item-purchase-btns-container{grid-column:2;grid-row:1/span 4;margin:0!important}${item} .item-purchase-btns-container .btn-container{margin:0 0 8px!important}
      ${item} .item-purchase-btns-container .btn-container :is(a,button){box-sizing:border-box;width:100%!important;min-width:0!important;height:auto!important;padding:14px 9px!important;font-size:21px!important;line-height:1!important}
      ${item} .item-purchase-btns-container .btn-container~.btn-container :is(a,button){padding:9px!important;border:1px solid #b8b8b8!important;background:#fff!important;color:#191919!important;font-size:16px!important}
      ${item} .text-robux-lg{font-size:24px!important}
      ${main} .icon-favorite{background:${star('none')} 50%/24px no-repeat!important}${main} :is(.icon-favorite.favorited,.favorite-button-container a:hover>.icon-favorite){background-image:${star('#f6b31b')}!important}${main} .text-favorite{color:#c98900!important;font-weight:400!important}
      .content .limited-icon-container{left:0!important;bottom:0!important;height:16px!important;padding:0!important;background:none!important}
      .limited-icon-container>.icon-shop-limited{width:62px!important;height:16px!important;margin:0!important;background:${ribbon(false)} 0 0/100% 100% no-repeat!important;-webkit-mask:none!important;mask:none!important}
      .limited-icon-container:has(>.limited-number-container .limited-number:not(:empty))>.icon-shop-limited{width:76px!important;background-image:${ribbon(true)}!important}
      .limited-icon-container>.limited-number-container{padding:0 5px;background:rgba(255,255,255,.88)!important;color:#565656!important;font-size:12px;line-height:16px}.limited-icon-container>.limited-number-container *{color:inherit!important;font-size:12px!important;line-height:16px!important}

      .content .rbx-tabs-horizontal>.nav-tabs{${card}}
      .content .nav-tabs>.rbx-tab>.rbx-tab-heading{border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important}
      .content .nav-tabs>.rbx-tab:is(:hover,.active,:has(>.active))>.rbx-tab-heading{box-shadow:inset 0 -4px 0 ${sky}!important}
      .content :is(ul.menu-vertical,.section-content,table.summary,.messages-list,.message-list,.group-list,.group-section-content,.stack-row,.avatar-card-container,.trade-row-list,.trade-list-detail-offer){${card}}
      .content .section-content :is(.section-content,.stack-row){box-shadow:none!important}
      ${desk(card)}
      ${parts(card, 'background:#f2f2f2!important;border:0!important;box-shadow:none!important', [3, 3], `border:0!important;border-radius:3px!important;background:${green}!important;color:#fff!important`)}
      ${game(card, 'background:#f2f2f2!important;border:0!important;box-shadow:none!important', [3, 3], 'color:#757575!important')}
      ${main} :is(.trade-filter-chips,.trade-filter-chips-scroll){padding:0!important}${main} .trade-filter-chips{margin:0 0 6px!important;border-bottom:1px solid #e3e3e3}
      ${main} .trade-filter-chips-scroll{display:flex!important;gap:0!important}
      ${tabs}{flex:1 1 auto;height:44px!important;border:0!important;border-radius:0!important;background:#fff!important;color:#191919!important;${flat};font-size:16px!important}${tabs} *{font-size:16px!important}
      ${tabs}:is(:hover,[aria-pressed="true"],[class*="bg-inverse-surface"]){box-shadow:inset 0 -4px 0 ${sky}!important}
      .trade-list-detail-offer{box-sizing:content-box;margin-bottom:12px!important;padding:12px 16px!important}.trade-list-detail-offer [data-rn]:not([data-rn=delta]),[data-rn=total-value] span{color:#191919!important}
      .trade-row-list .trade-row:hover{background:#f2f2f2!important}
      .trade-row-list .trade-row.selected{background:#f2f2f2!important;box-shadow:inset 4px 0 0 ${sky}}
      .trade-row .text-lead{font-weight:400!important}
      ${main} button[aria-pressed="true"]:is(.foundation-web-button,[class*="bg-inverse-surface"]):not(.trade-filter-chips-scroll>*){background:${sky}!important;border-color:transparent!important;color:#fff!important}
      ${main} :is(input.form-control,textarea.form-control,.input-group,.input-dropdown-btn){border:1px solid #b8b8b8!important;border-radius:3px!important;background:#fff!important}
      ${main} .avatar:has(img):not(.avatar *){border-radius:50%;background:#fff!important;box-shadow:${lift}}${main} .avatar .thumbnail-2d-container{background-color:#fff!important}
      .avatar-status.icon-online{border-radius:50%;background:${sky}!important}.avatar-status.icon-game{border-radius:50%;background:${green}!important}.avatar-status.icon-studio{border-radius:50%;background:#f68802!important}
      .content .avatar-status:is(.icon-online,.icon-game,.icon-studio){box-sizing:border-box;width:20px!important;height:20px!important;right:4px!important;bottom:4px!important;border:2px solid #fff}
      .friends-carousel-list-container{padding:14px 10px 6px!important;${card};height:auto!important}
      :is(.friends-carousel-container,.react-friends-carousel-container){height:auto!important;overflow:visible!important}
      html:not([data-rn-bg]) .catalog-header,html:not([data-rn-bg]) .catalog-header :is(.search-bars,.topic-container,.topic-carousel,.catalog-heading-container,.catalog-heading-actions,.catalog-search-options-top-bar){background:#e3e3e3!important}.catalog-header .search-container>.input-group{border:0!important;background:none!important}
      .content .profile-header-overlay{box-sizing:border-box;margin-block:0 18px!important;padding:15px!important;${card}}.profile-header-overlay>*{background:none!important}.profile-header-overlay a.radius-circle{border-radius:3px!important;background:none!important;opacity:1!important}.profile-header-overlay a.radius-circle *{color:#0090e6!important;font-size:16px!important;font-weight:400!important}.profile-header-overlay .user-profile-header-info [class*="text-heading"]{font-size:30px!important;font-weight:400!important}
      .content .profile-avatar-left{border-radius:3px!important;background:#fff!important;box-shadow:${lift}}
      ${hello}
      footer.container-footer{border-top:0!important;background:#fff!important}.container-footer :is(.text-footer-nav,.text-footer){color:#757575!important;font-weight:400!important}.container-footer a.text-footer-nav:hover{color:${sky}!important}
      ::selection{background:#a8dcff;color:#191919}
      .ronote-search-user:not([data-row]),.rn-dr-panel{${card}}
      :is([data-rn=trade-tools]>*,[data-rn=trade-proof-bottom]>button){border:1px solid #b8b8b8!important;border-radius:3px!important;background:#fff!important;color:#191919!important;${flat}}
      :is(.react-chat-dialog-header,div.react-chat-top-radius){border-radius:0!important;background:#0074bd!important;color:#fff!important}.react-chat-root section{border-radius:0!important}
      html{scrollbar-color:#b8b8b8 #e3e3e3!important}`;
  }
  /** Le pourcentage d'un jeu, relu en cinq segments : la vignette arrive, sa barre se remplit. */
  function vote(at) {
    const mark = (at.target || at).closest?.('.game-card-container')?.querySelector('.vote-percentage-label'), n = parseInt(mark?.textContent, 10);
    if (n >= 0 && n <= 100) mark.style.setProperty('--rn-v', `${n}%`);
  }
  const PANEL17 = `:host{font-family:"RoNote 17","Segoe UI",sans-serif}
    :host(:is([data-rn="item-sell"],[data-rn="profile-card"])) :is(.box,.pane){border:0;border-radius:3px;background:#fff;box-shadow:0 1px 4px rgba(25,25,25,.3)}
    :host(:is([data-rn="item-sell"],[data-rn="profile-card"],[data-rn="proof-panel"])) :is(.go,.s,.b,.send){border-radius:3px}
    :host([data-ronote=send-quota]) span{background:#fff!important;color:#191919!important;border-radius:3px;box-shadow:inset 0 0 0 1px #e3e3e3}
    :host([data-rn=delta]) .cell{border-radius:3px;background:#fff;color:#565656;box-shadow:inset 0 0 0 1px #e3e3e3,inset 0 -4px 0 #b8b8b8;text-shadow:none;backdrop-filter:none}
    :host([data-rn=delta]) .cell[data-tone=up]{color:#007a39;box-shadow:inset 0 0 0 1px #e3e3e3,inset 0 -4px 0 #02b757}:host([data-rn=delta]) .cell[data-tone=up] .arrow{background:#02b757}
    :host([data-rn=delta]) .cell[data-tone=down]{color:#b3201a;box-shadow:inset 0 0 0 1px #e3e3e3,inset 0 -4px 0 #d86868}:host([data-rn=delta]) .cell[data-tone=down] .arrow{background:#d86868}
    :host(#ronote-nav-players){border-top-color:#e3e3e3}:host(#ronote-nav-players) :is(.h,.e,.who,.b,.av i){color:#4a4a4a}:host(#ronote-nav-players) .u{border-radius:0}:host(#ronote-nav-players) .u:hover{background:#f2f2f2}
    :host([data-rn=profile-card]) .c{--ac:#0090e6;--good:#00783a;--bad:#c21a13;border-radius:3px;background:#fff;box-shadow:0 1px 4px rgba(25,25,25,.3)}
    :host([data-rn=profile-card]) .c.tier::after{display:none}
    :host([data-rn=profile-card]) .b{border:1px solid #b8b8b8;border-radius:3px;background:#fff;color:#191919}:host([data-rn=profile-card]) :is(.bd,.rg,.rg button){border-radius:3px}
    :host([data-rn=profile-strip]) .p{border-radius:3px}:host([data-rn=profile-card]) .sk{border-radius:3px}`;

  /** 2008, 2017 et Neko n'ont pas de thème sombre : la page passe en clair, et reprend le sien quand on quitte ce style. */
  const NIGHT = [['dark-theme', 'light-theme'], ['color-mode-dark', 'color-mode-light']];
  let changed = [], anon = false, waits = 0;
  /** Les thèmes peints en CSS seul : clairs, sans verre. */
  const plain = () => ['retro', 'neko', 'y2017'].includes(settings.uiTheme);
  function day(on) {
    const c = document.body?.classList; if (!c) return;
    if (on) { for (const pair of NIGHT) if (c.replace(...pair) && !changed.includes(pair)) changed.push(pair); }
    else { for (const [dark, clear] of changed) c.replace(clear, dark); changed = []; }
  }

  /* ------------------------------- marche, arrêt ---------------------------- */

  /** La feuille ferme <html> : à force égale, elle passe après celles de Roblox, qui arrivent encore. */
  function last() {
    const root = document.documentElement;
    if (root.lastElementChild !== style) root.append(style);
    if (!document.body) new MutationObserver((_, eye) => { if (document.body) { eye.disconnect(); if (plain()) day(true); if (style.isConnected) last(); } }).observe(root, { childList: true });
  }

  let mark = null;
  /** Le logo en verre : un filtre éclaire le relief des lettres, et la lumière suit la souris dans la barre du haut. */
  function logo(p) {
    if (settings.uiTheme === 'neko') {                              // des lettres blanches, cernées de rose
      mark ??= document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      mark.setAttribute('aria-hidden', 'true'); mark.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
      mark.innerHTML = '<filter id="gl-logo" x="-10" y="-10" width="150" height="60" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="1.6" result="k"/><feOffset in="k" dy="1" result="k2"/><feFlood flood-color="#d42873"/><feComposite in2="k" operator="in" result="rose"/><feFlood flood-color="#d42873"/><feComposite in2="k2" operator="in" result="pied"/><feFlood flood-color="#fff"/><feComposite in2="SourceAlpha" operator="in" result="blanc"/><feMerge><feMergeNode in="pied"/><feMergeNode in="rose"/><feMergeNode in="blanc"/></feMerge></filter>';
      if (!mark.isConnected) document.body.append(mark);
      return;
    }
    if (settings.uiTheme === 'retro') {                             // des lettres rouges, un filet blanc, un filet noir
      mark ??= document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      mark.setAttribute('aria-hidden', 'true'); mark.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
      mark.innerHTML = '<filter id="gl-logo" x="-10" y="-10" width="150" height="60" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="1.5" result="w"/><feMorphology in="SourceAlpha" operator="dilate" radius="2.5" result="k"/><feOffset in="k" dy="1" result="k2"/><feFlood flood-color="#fff"/><feComposite in2="w" operator="in" result="white"/><feFlood flood-color="#dd1c1a"/><feComposite in2="SourceAlpha" operator="in" result="red"/><feMerge><feMergeNode in="k2"/><feMergeNode in="k"/><feMergeNode in="white"/><feMergeNode in="red"/></feMerge></filter>';
      if (!mark.isConnected) document.body.append(mark);
      return;
    }
    // En Void : des lettres noires, éclairées par-derrière.
    const pale = light(p.page), empty = settings.uiTheme === 'void' && !pale, glint = pale ? .7 : empty ? .85 : 1, ice = empty ? ['0', '0', '0'] : mix(pale ? [40, 48, 72] : [226, 236, 255], p.accent, pale ? .3 : .16).map(v => (v / 255).toFixed(2));
    mark ??= document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    mark.setAttribute('aria-hidden', 'true');
    mark.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
    mark.innerHTML = `<filter id="gl-logo" x="-10" y="-10" width="150" height="60" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feColorMatrix in="SourceAlpha" values="0 0 0 0 ${ice[0]} 0 0 0 0 ${ice[1]} 0 0 0 0 ${ice[2]} 0 0 0 ${empty ? 1 : .6} 0" result="body"/>
      <feGaussianBlur in="SourceAlpha" stdDeviation="1.6" result="bump"/>
      <feSpecularLighting in="bump" surfaceScale="4.5" specularConstant="${pale ? 1.3 : empty ? .7 : 1.7}" specularExponent="18" lighting-color="#fff" result="shine"><fePointLight x="34" y="-24" z="52"/></feSpecularLighting>
      <feComposite in="shine" in2="SourceAlpha" operator="in" result="shine"/>
      <feOffset in="SourceAlpha" dy=".9" dx=".3" result="down"/><feComposite in="SourceAlpha" in2="down" operator="out" result="top"/>
      <feOffset in="SourceAlpha" dy="-.7" result="up"/><feComposite in="SourceAlpha" in2="up" operator="out" result="low"/>
      <feFlood flood-color="#fff" flood-opacity="${glint}"/><feComposite in2="top" operator="in" result="top"/>
      <feFlood flood-color="#fff" flood-opacity="${glint * .5}"/><feComposite in2="low" operator="in" result="low"/>
      <feDropShadow in="SourceAlpha" dx="0" dy="${empty ? 0 : 1.6}" stdDeviation="${empty ? 1.8 : 1.4}" flood-color="${empty ? '#b9b1ff' : '#000'}" flood-opacity="${pale ? .16 : .4}" result="cast"/>
      <feComposite in="cast" in2="SourceAlpha" operator="out" result="cast"/>
      <feMerge><feMergeNode in="cast"/><feMergeNode in="body"/><feMergeNode in="shine"/><feMergeNode in="low"/><feMergeNode in="top"/></feMerge></filter>`;
    if (!mark.isConnected) document.body.append(mark);
  }

  function apply() {
    if (!alive()) return;
    const old = plain(), neko = settings.uiTheme === 'neko', late = settings.uiTheme === 'y2017';
    if (!old && !['glass', 'void'].includes(settings.uiTheme)) {
      off();
      style = document.createElement('style'); style.dataset.rn = 'page-glass'; style.textContent = quietPage();
      (document.head || document.documentElement).append(style);
      return;
    }
    const ready = document.body && document.readyState !== 'loading';
    if (!ready) { document.addEventListener('DOMContentLoaded', apply, { once: true }); if (!seen && !old) return; }
    if (old) day(true);
    const p = neko ? { page: [255, 255, 255], high: [255, 224, 236], accent: [207, 31, 110] } : late ? { page: [255, 255, 255], high: [242, 242, 242], accent: [0, 144, 230] } : old ? { page: [255, 255, 255], high: [219, 225, 231], accent: [13, 105, 172] } : ready ? palette() : seen;
    if (!style) { style = document.createElement('style'); style.dataset.rn = 'page-glass'; }
    // La classe du body bouge aussi pour un menu ou une fenêtre : on ne repeint que si les couleurs ont changé.
    const who = late ? me17() : [];
    if (ready && who[0] && !who[1] && waits++ < 12) setTimeout(apply, 500);   // le menu de gauche, et ta photo, arrivent après la page
    const now = JSON.stringify([p, who, settings.uiTheme, settings.robloxLight, settings.themeCursor]);
    if (now !== look) {
      look = now;
      // La flèche de « See All » est calée en haut par Roblox : ici le bouton a une hauteur à lui, elle se met au milieu.
      style.textContent = '.see-all-link-icon::after{top:50%!important;translate:0 -50%}' + (neko ? nekoPage() : late ? page17() : old ? oldPage() : pageCss(p)) + (settings.themeCursor === false ? '' : rnCursor(settings.uiTheme, true));
      coat.replaceSync(neko ? NEKO_PANEL() : late ? PANEL17 : old ? OLD_PANEL : panelCss(p));
    }
    if (ready && !old && JSON.stringify(p) !== JSON.stringify(seen)) { seen = p; B.storage.local.set({ robloxLook: p }).catch(() => {}); }
    if (!glass && !settings.robloxLight && settings.uiTheme === 'glass') {   // Void est plein : rien à dévier
      style.remove();                                             // reposée juste après : ce qui est déjà là se signale aussi
      glass = G.lenses();
      document.addEventListener('animationstart', worn, { passive: true, capture: true });
    }
    last();
    if (!ready) return;
    if (neko) { document.addEventListener('load', dress, true); document.querySelectorAll(HEAD).forEach(rnEars.dress); }
    if (late) { document.addEventListener('load', vote, true); document.querySelectorAll('.game-card-container').forEach(vote); }
    if (!settings.robloxLight && !late) logo(p);
    if (!themes) { themes = new MutationObserver(apply); themes.observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
    if (kill || old || settings.robloxLight) return;               // les briques s'enfoncent en CSS
    kill = new AbortController();
    const feel = { play: (kind) => { if (settings.glassSound !== false) G.sound(kind, settings.uiTheme === 'void'); }, signal: kill.signal }, wired = new WeakSet();
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    G.touch({ ...feel, selector: 'button:not([class*="scroll"], [class*="carousel"]), a[class*="btn-"], .left-nav a, .trade-row, [role=menuitem], [role=tab], .topic' });
    G.glow({ selector: `${THUMB}, ${BTN}, .left-nav a`, signal: kill.signal });
    document.addEventListener('pointermove', (e) => {
      const brand = e.clientY < 90 && !calm.matches && mark?.querySelector('fePointLight') && document.querySelector('.rbx-header .navbar-brand');
      if (!brand) return;
      const r = brand.getBoundingClientRect(), dot = mark.querySelector('fePointLight');
      dot.setAttribute('x', Math.max(-60, Math.min(190, e.clientX - r.left))); dot.setAttribute('y', Math.min(-8, e.clientY - r.top - 34));
    }, { passive: true, signal: kill.signal });
    // La pastille des onglets glisse de l'ancien au nouveau.
    document.addEventListener('click', (e) => {
      const on = '.nav-tabs > .rbx-tab:is(.active, :has(> .active))', el = calm.matches ? null : e.target.closest?.('.nav-tabs > .rbx-tab'), old = el?.parentElement.querySelector(on);
      if (old && old !== el) G.slide(old, el, on);
    }, { passive: true, capture: true, signal: kill.signal });
    // Une racine fermée ne laisse rien voir de dehors : on écoute dedans, au premier passage de la souris.
    document.addEventListener('pointerover', (e) => {
      const root = roots.get(e.target);
      if (!root || wired.has(root)) return;
      wired.add(root);
      G.touch({ ...feel, root, selector: 'button, a.b' });
    }, { passive: true, capture: true, signal: kill.signal });
  }
  const worn = (e) => { if (e.animationName === 'rn-gl-lens' && !e.pseudoElement) glass?.add(e.target, light((seen || palette()).page) ? 'milk' : 'frost', e.target.matches(PANE) ? { w: 8, h: 16, r: 24 } : null); };
  function off() { look = ''; document.removeEventListener('load', dress, true); document.removeEventListener('load', vote, true); rnEars.undress(); day(false); glass?.stop(); glass = null; mark?.remove(); document.removeEventListener('animationstart', worn, { capture: true }); coat.replaceSync(''); style?.remove(); themes?.disconnect(); themes = null; kill?.abort(); kill = null; }

  B.storage.local.get(['settings', 'robloxLook', 'anon']).then(got => { settings = got?.settings || {}; anon = !!got?.anon; seen = got?.robloxLook || null; apply(); }).catch(() => {});
  B.storage.onChanged?.addListener((changes, area) => {
    if (area !== 'local' || dead) return;
    if (changes.anon) { anon = !!changes.anon.newValue; if (settings.uiTheme === 'y2017') apply(); }
    if (!changes.settings) return;
    const next = changes.settings.newValue || {}, same = ['uiTheme', 'robloxLight', 'themeCursor'].every(k => next[k] === settings[k]);
    if (next.robloxLight && kill) { kill.abort(); kill = null; }
    if (next.uiTheme !== settings.uiTheme) off();                 // du verre au vide : on repart de rien
    settings = next;
    if (!same) apply();
  });
})();
