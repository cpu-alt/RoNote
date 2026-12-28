/**
 * ==========================================================================
 *  LIQUID GLASS SUR ROBLOX
 * --------------------------------------------------------------------------
 *  Quand le style « Liquid Glass » est choisi (réglage `uiTheme`), les pages
 *  Roblox et les panneaux que RoNote y pose passent en verre.
 *
 *  Il suit le thème officiel. Roblox peint tout avec ses jetons de couleur
 *  (`--color-surface-0` à `-300`), qui changent avec le thème du compte, ceux
 *  de Roblox Plus compris. On ne connaît donc aucun thème par son nom : on lit
 *  ces jetons sur la page, on en tire la teinte du verre, et on les rend
 *  translucides DANS le contenu. Un thème qui sort demain est déjà couvert.
 *  Hors du contenu (fenêtres, menus), les jetons restent opaques, sauf ce qui
 *  est nommé ici et reçoit un vrai flou : jamais de texte sur du texte.
 *
 *  Fond « Thème Roblox » (`glassBg: 'roblox'`) : les mêmes couleurs, peintes en
 *  vagues. L'image est rangée (`robloxBg`) pour que le popup ait la même.
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome, G = globalThis.rnGlass;
  if (!B || !G || globalThis.__rnPageGlass) return;
  globalThis.__rnPageGlass = true;

  /* Les panneaux de RoNote vivent dans des racines fermées : on les note à leur naissance (ce script passe le premier). Une
     seule feuille, vide tant que le verre est éteint, adoptée par toutes : elle survit quand un panneau se redessine.
     shortcut: Firefox refuse ces feuilles depuis une extension, ses panneaux gardent leur fond ; à revoir quand il les accepte. */
  const roots = new WeakMap(), coat = new CSSStyleSheet(), born = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = born.call(this, init);
    roots.set(this, root);
    try { root.adoptedStyleSheets = [...root.adoptedStyleSheets, coat]; } catch { /* Firefox */ }
    return root;
  };

  let settings = {}, style = null, kill = null, themes = null, saved = null, look = '', dead = false;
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

  /** Des vagues aux couleurs du thème, en SVG : nettes à toute taille, 2 Ko. `dark` : version sombre, pour le popup au texte blanc. */
  function waves({ page, high, accent }, dark) {
    const clear = light(page) && !dark, night = [8, 10, 20];
    const deep = clear ? mix(page, accent, .06) : light(page) ? mix(night, accent, .18) : mix(page, night, .35);
    const body = clear ? mix(page, accent, .2) : light(page) ? mix(night, accent, .45) : mix(high, accent, .16);
    const crest = clear ? mix(page, accent, .38) : mix(body, mix(accent, [255, 255, 255], .3), .55);
    const c = (v) => `rgb(${v})`;
    const folds = [['M0 330C340 210 620 420 960 250S1420 40 1600 90V1000H0Z', .35], ['M0 470C260 400 520 560 820 500S1330 250 1600 330V1000H0Z', .6], ['M0 560C300 430 560 610 860 690S1380 640 1600 480V1000H0Z', .85], ['M0 800C320 640 640 720 940 850S1400 900 1600 760V1000H0Z', 1]];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"><defs><filter id="b" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="26"/></filter><linearGradient id="p" x2=".6" y2="1"><stop stop-color="${c(deep)}"/><stop offset="1" stop-color="${c(mix(deep, body, .7))}"/></linearGradient>${folds.map(([, k], i) => `<linearGradient id="g${i}" x1=".7" y1="0" x2=".35" y2=".9"><stop stop-color="${c(mix(body, crest, k))}"/><stop offset=".28" stop-color="${c(mix(deep, body, .55 + k * .45))}"/><stop offset="1" stop-color="${c(deep)}"/></linearGradient>`).join('')}</defs><path fill="url(#p)" d="M0 0H1600V1000H0Z"/>${folds.map(([d], i) => `<path d="${d}" fill="${clear ? c(mix(page, accent, .5)) : '#000'}" opacity="${clear ? .14 : .4}" filter="url(#b)" transform="translate(0 -14)"/><path d="${d}" fill="url(#g${i})"/>`).join('')}</svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }

  /* --------------------------------- feuille ------------------------------- */

  function sheet(p) {
    const own = settings.glassBg === 'roblox', pale = light(p.page);
    // Le verre prend la teinte du thème : franchement sur son propre fond, à peine sur une autre image.
    const tint = pale ? mix([255, 255, 255], p.high, .3) : mix([11, 15, 28], mix(p.page, [0, 0, 0], .25), own ? .75 : .3);
    const shine = pale ? '255,255,255' : String(mix([240, 244, 255], p.accent, own ? .12 : .04));
    const v = { tint, shine, pale,
      rim: `inset .4px 1px 1px rgba(255,255,255,${pale ? .95 : .48}),inset -.4px -1px 1px rgba(255,255,255,${pale ? .6 : .16})`,
      edge: pale ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.12)' };
    v.frost = (a, blur) => `background:rgba(${tint},${a})!important;backdrop-filter:blur(${blur}px) saturate(1.4)`;
    v.drop = (a) => `background:linear-gradient(rgba(${shine},${pale ? .8 : a}),rgba(${shine},${pale ? .5 : (a * .45).toFixed(2)}))!important`;
    v.card = `background:rgba(${shine},${pale ? .42 : .09})!important`;
    return v;
  }

  // Le contenu : l'ancien conteneur de Roblox, et celui de ses pages refaites (Messages).
  const PAGE = '.content,#content,#container-main,main';
  // Ce qui s'ouvre par-dessus la page. Le flou d'abord : ces pièces sont seules à l'écran.
  const OVER = `.foundation-web-menu,.notification-stream-base,.modal-content,.popover:not(:has(>.popover-content:only-child)),.popover>.popover-content:only-child,.dropdown-menu,
    [class*="shadow-transient"][class*="bg-surface-"],:is([role=dialog],[role=alertdialog],[role=menu],[role=listbox])[class*="bg-surface-"],section.react-chat-dialog-shell,section.react-chat-top-radius`;
  const BTN = `:is(.content,main) :is(button.foundation-web-button,button[class*="bg-shift-"],button[class*="bg-inverse-surface"],.topic,[class*="btn-secondary-"],[class*="btn-control-"],[class*="btn-primary-"],[class*="btn-cta-"],[class*="btn-growth-"]),
    .modal-content [class*="btn-"],[role=dialog] button.foundation-web-button`;

  function pageCss(p) {
    const { tint, shine, rim, edge, frost, drop, card, pale } = sheet(p);
    const own = settings.glassBg === 'roblox';
    return `${own ? `
      html:not(:has(>head>style[data-rn=page-bg])) body{background:transparent!important}
      html:not(:has(>head>style[data-rn=page-bg])) body::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;will-change:transform;contain:strict;background:url("${waves(p)}") center/cover no-repeat}` : ''}
      ${PAGE}{--color-surface-0:rgba(${tint},.4)!important;--color-surface-100:rgba(${tint},.42)!important;--color-surface-200:rgba(${tint},.5)!important;--color-surface-300:rgba(${shine},${pale ? .5 : .11})!important}
      ${OVER}{--color-surface-0:transparent!important;--color-surface-100:rgba(${shine},.06)!important;--color-surface-200:rgba(${shine},.03)!important;--color-surface-300:rgba(${shine},.12)!important}

      .rbx-header.navbar-fixed-top::before{content:""!important;display:block!important;position:absolute;inset:0;z-index:-1;backdrop-filter:blur(20px) saturate(1.4)}
      .rbx-header.navbar-fixed-top{background:rgba(${tint},.5)!important;border-color:transparent!important;box-shadow:inset 0 -1px 0 ${edge}}
      .rbx-header .navbar-search{background:none!important}
      #navbar-search-input{border-radius:99px!important;box-shadow:${rim}}
      .left-nav{${frost(.44, 22)};box-shadow:inset -1px 0 0 ${edge}}
      .left-nav a{border-radius:14px!important;transition:background .22s}
      .left-nav a[class*="bg-shift-"]{${drop(.24)};box-shadow:${rim},0 3px 10px rgba(0,0,0,.16)}

      ${OVER}{${frost(.64, 26)};border-color:${edge}!important;border-radius:18px;box-shadow:${rim},0 18px 44px rgba(0,0,0,.34)}
      section.react-chat-dialog-shell,section.react-chat-top-radius{border-radius:18px 0 0 18px}
      .notification-stream-base{overflow:hidden}
      .react-chat-dialog-header,div.react-chat-top-radius,.modal-content :is(.modal-header,.modal-body,.modal-footer){background:none!important}
      .dropdown-menu li a,.foundation-web-menu [role=menuitem]{border-radius:12px}

      .trade-row-list .trade-row{border-radius:16px;transition:background .22s,box-shadow .22s}
      .trade-row-list .trade-row .trade-row-divider{visibility:hidden}
      .trade-row-list .trade-row:hover{background:rgba(${shine},.09)!important}
      .trade-row-list .trade-row.selected{${drop(.26)};backdrop-filter:blur(16px) saturate(1.4);box-shadow:${rim},0 6px 18px rgba(0,0,0,.18)}

      :is(.content,main) :is(.item-card-thumb-container,.game-card-thumb-container){${card};border-radius:16px!important;box-shadow:${rim}}
      .item-card-thumb-container>.thumbnail-2d-container{background:none!important;border-radius:16px!important}
      .item-card-container .item-card-link,.game-card-link{transition:translate .45s cubic-bezier(.2,.9,.25,1)}
      .catalog-header{${frost(.5, 20)};border-radius:0 0 18px 18px}
      .catalog-header :is(.search-bars,.topic-container){background:none!important}

      .content :is(ul.menu-vertical,.section-content,table.summary,.messages-list,.message-list,.rbx-tabs-horizontal>.nav-tabs,.group-list,.stack-row){border-radius:18px;border-color:${edge}!important}
      .content :is(ul.menu-vertical,table.summary,.section-content){backdrop-filter:blur(18px) saturate(1.3)}
      .content ul.menu-vertical{overflow:hidden}
      .private-message-page .radius-medium.stroke-standard{border-radius:20px;backdrop-filter:blur(18px) saturate(1.3)}
      .private-message-row{transition:background .22s}
      .private-message-row:hover{background:rgba(${shine},.1)!important}
      .content :is(.rbx-tab-heading,.menu-option-content){transition:background .22s}
      .content :is(input.form-control,textarea.form-control,.input-group,.rbx-select-group .input-dropdown-btn){border-radius:14px!important}

      ${BTN}{border-radius:99px!important;box-shadow:${rim},0 2px 7px rgba(0,0,0,.15);transition:background .22s,filter .22s}

      ::view-transition-group(*){animation-duration:.25s}
      @media (prefers-reduced-motion:no-preference){
        .item-card-container:hover .item-card-link,.game-card-container:hover .game-card-link{translate:0 -3px}
        .left-nav a .icon{transition:scale .4s cubic-bezier(.2,.9,.25,1)}
        .left-nav a:hover .icon{scale:1.12}
        :is(.foundation-web-menu,.dropdown-menu,.modal-content){animation:rn-gl-open .34s cubic-bezier(.2,1.15,.35,1)}
        @keyframes rn-gl-open{from{scale:.94;translate:0 -6px}}
      }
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
    const { tint, shine, rim, edge, frost, drop, card } = sheet(p), soft = `background:rgba(${shine},.08)!important;border-color:${edge}!important`;
    const on = (rn, sel, rule) => `${sel.split(',').map(s => `:host([data-rn="${rn}"]) ${s}`).join(',')}{${rule}}`;
    return [
      on('projected-tip', '.t', `${frost(.66, 24)};border-radius:18px;border-color:transparent;box-shadow:${rim},0 16px 40px rgba(0,0,0,.4)`),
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
      on('profile-card', '.b', `box-shadow:${rim},0 2px 7px rgba(0,0,0,.14)`),
      on('profile-card', '.rg button[aria-pressed=true]', `${drop(.24)};box-shadow:${rim}`)
    ].join('\n');
  }

  /* ------------------------------- marche, arrêt ---------------------------- */

  function apply() {
    if (!alive()) return;
    if (settings.uiTheme !== 'glass') { off(); return; }
    if (!document.body || document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', apply, { once: true }); return; }
    const p = palette();
    if (!style) { style = document.createElement('style'); style.dataset.rn = 'page-glass'; }
    // La classe du body bouge aussi pour un menu ou une fenêtre : on ne repeint que si les couleurs ont changé.
    const now = JSON.stringify([p, settings.glassBg]);
    if (now !== look) {
      look = now;
      style.textContent = pageCss(p);
      coat.replaceSync(panelCss(p));
      // Le popup prend le même fond ; écrit seulement quand le thème Roblox change.
      const dark = waves(p, true);
      if (dark !== saved) { saved = dark; B.storage.local.set({ robloxBg: dark }).catch(() => {}); }
    }
    if (!style.isConnected) (document.head || document.documentElement).append(style);
    if (!themes) { themes = new MutationObserver(apply); themes.observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
    if (kill || settings.robloxLight) return;
    kill = new AbortController();
    const feel = { play: (kind) => { if (settings.glassSound !== false) G.sound(kind); }, signal: kill.signal }, wired = new WeakSet();
    G.touch({ ...feel, selector: 'button:not([class*="scroll"], [class*="carousel"]), a[class*="btn-"], .left-nav a, .trade-row, [role=menuitem], [role=tab], .topic' });
    // Une racine fermée ne laisse rien voir de dehors : on écoute dedans, au premier passage de la souris.
    document.addEventListener('pointerover', (e) => {
      const root = roots.get(e.target);
      if (!root || wired.has(root)) return;
      wired.add(root);
      G.touch({ ...feel, root, selector: 'button, a.b' });
    }, { passive: true, capture: true, signal: kill.signal });
  }
  function off() { look = ''; coat.replaceSync(''); style?.remove(); themes?.disconnect(); themes = null; kill?.abort(); kill = null; }

  B.storage.local.get(['settings', 'robloxBg']).then(got => { settings = got?.settings || {}; saved = got?.robloxBg || null; apply(); }).catch(() => {});
  B.storage.onChanged?.addListener((changes, area) => {
    if (area !== 'local' || dead || !changes.settings) return;
    const next = changes.settings.newValue || {}, same = ['uiTheme', 'glassBg', 'robloxLight'].every(k => next[k] === settings[k]);
    if (next.robloxLight && kill) { kill.abort(); kill = null; }
    settings = next;
    if (!same) apply();
  });
})();
