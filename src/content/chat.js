/**
 * ==========================================================================
 *  LE CHAT DE ROBLOX, RHABILLÉ, ET RoOp COMME CONTACT
 * --------------------------------------------------------------------------
 *  Le panneau « Chat » de roblox.com est celui de Roblox (ReactChat) : on ne
 *  le remplace pas, Roblox continue d'envoyer et de recevoir les vrais
 *  messages. Une feuille de style l'ancre à DROITE (MYd, 29 nov.) : ouvert,
 *  une carte de 300 px qui FLOTTE en bas à droite (560 px de haut au plus),
 *  sans pousser la page (7 déc. : poussée, la page perdait 300 px partout et
 *  les trades s'écrasaient) ; elle se replie toute seule au premier clic
 *  ailleurs, et la page s'ouvre chat replié ; replié, une bulle ronde de
 *  48 px en bas à droite, l'icône seule (le mot « Chat » reste lu par les
 *  lecteurs d'écran). Les conversations repliées sont des bulles à la photo
 *  du joueur, empilées au-dessus (stack() leur donne leur hauteur), avec
 *  leurs non lus, la présence, le nom et la croix au survol. Les
 *  fenêtres de conversation de Roblox s'ouvrent à sa gauche. Rangées de 44 px, le point
 *  de présence devient un anneau autour de l'avatar (plus rien ne se
 *  chevauche), textes coupés proprement, rangées hors écran jamais peintes
 *  (content-visibility), barre de défilement fine qui ne mord plus sur l'heure.
 *
 *  RoOp est épinglé en tête : un contact LOCAL de l'extension, rien ne part
 *  vers Roblox. Son panneau (recherche, fiches item / joueur, comparaison)
 *  vit dans content/roop.js ; ici, sa rangée et sa place dans le chat.
 *  Taper « /commande » dans la recherche d'amis ouvre RoOp avec elle.
 *
 *  Économe : un seul observateur, sur le panneau seulement, regroupé par
 *  image ; RoOp ne demande rien tant qu'on ne cherche pas.
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnChat) return;
  globalThis.__rnChat = true;

  const fr = (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('fr');
  const L = (f, e, d) => fr ? f : globalThis.RoNoteDE?.(e, d) ?? e;   // d : l'allemand d'une phrase à variables
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const alive = () => { try { return !!B.runtime?.id; } catch { return false; } };

  // ---- 1. Le chat de Roblox, rhabillé -----------------------------------
  const LOOK = `
    :is(#chat-container,body) .react-chat-root>section{position:relative;width:300px!important;box-shadow:none!important;contain:layout paint}
    :is(#chat-container,body) .react-chat-root{right:0!important}
    /* ouvert : une carte qui flotte au-dessus de la page, à 12 px des bords, et qui entre en glissant */
    :is(#chat-container,body) .react-chat-root:has(>section>[aria-expanded="true"]){right:12px!important;bottom:12px!important}
    :is(#chat-container,body) .react-chat-root>section:has(>[aria-expanded="true"]){height:min(560px,calc(100dvh - 80px))!important;
      border-radius:14px!important;border-width:1px!important;box-shadow:0 18px 48px rgba(0,0,0,.45),0 2px 8px rgba(0,0,0,.25)!important;
      animation:rn-chat-in .22s cubic-bezier(.2,.8,.2,1)}
    @keyframes rn-chat-in{from{opacity:0;transform:translateY(12px) scale(.98)}}
    @media (prefers-reduced-motion:reduce){:is(#chat-container,body) .react-chat-root>section{animation:none!important}}
    /* RoOp ouvert : la carte s'élargit (420 px), les conversations suivent */
    :is(#chat-container,body) .react-chat-root>section[data-rn-wide]:has(>[aria-expanded="true"]){width:420px!important}
    :is(#chat-container,body) .react-chat-root:has(>section[data-rn-wide]>[aria-expanded="true"])>div:first-child{right:440px!important}
    /* les conversations ouvertes : à gauche de la carte, ou à gauche des pastilles quand elle est repliée */
    :is(#chat-container,body) .react-chat-root>div:first-child{right:320px!important}
    :is(#chat-container,body) .react-chat-root:has(>section>[aria-expanded="false"])>div:first-child{right:80px!important}
    /* replié : des bulles rondes de 48 px à 16 px du bord (28 déc. ; avant, des onglets coupés par le bord), le chat en bas, les conversations
       au-dessus. La photo remplit la bulle. Non lus, présence et fermer sont ceux de Roblox, remis en place : ils étaient cachés. */
    :is(#chat-container,body) .react-chat-root:has(>section>[aria-expanded="false"]){right:16px!important;bottom:20px!important}
    :is(#chat-container,body) .react-chat-root>section:has(>[aria-expanded="false"]),:is(#chat-container,body) section.react-chat-dialog-shell:has(>[aria-expanded="false"]){width:48px!important;height:48px!important;min-height:0!important;
      overflow:visible!important;contain:none!important;border-radius:var(--rn-chat-r,50%)!important;box-shadow:0 6px 18px rgba(0,0,0,.34),0 1px 4px rgba(0,0,0,.25)!important;
      transition:scale .28s cubic-bezier(.3,1.6,.5,1),box-shadow .2s;animation:rn-bubble .32s cubic-bezier(.3,1.5,.5,1) backwards}
    :is(#chat-container,body) .react-chat-root>section:has(>[aria-expanded="false"]):hover,:is(#chat-container,body) section.react-chat-dialog-shell:has(>[aria-expanded="false"]):hover{scale:1.08;z-index:2}
    :is(#chat-container,body) .react-chat-root>section:has(>[aria-expanded="false"]):active,:is(#chat-container,body) section.react-chat-dialog-shell:has(>[aria-expanded="false"]):active{scale:.95}
    @keyframes rn-bubble{from{scale:.5;opacity:0}}
    @media (prefers-reduced-motion:reduce){:is(#chat-container,body) .react-chat-root>section:has(>[aria-expanded="false"]),:is(#chat-container,body) section.react-chat-dialog-shell:has(>[aria-expanded="false"]){animation:none!important;transition:none}}
    :is(#chat-container,body) section.react-chat-dialog-shell:has(>[aria-expanded="false"]){position:fixed!important;right:16px;bottom:var(--rn-b,84px)}
    /* seul l'en-tête reste : sinon le focus que Roblox donne au champ de message fait défiler la bulle
       jusqu'à lui, et la photo laisse place à un champ vide */
    :is(#chat-container,body) .react-chat-root>section:has(>[aria-expanded="false"])>:not(:first-child),:is(#chat-container,body) section.react-chat-dialog-shell:has(>[aria-expanded="false"])>:not(:first-child){display:none!important}
    :is(#chat-container,body) .react-chat-root>section>[aria-expanded="false"],:is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"]{position:relative;width:100%!important;height:100%!important;min-height:0!important;padding:0!important;overflow:visible!important;
      align-items:center!important;justify-content:center!important;border-radius:inherit!important}
    :is(#chat-container,body) .react-chat-root>section>[aria-expanded="false"]>*{position:absolute!important;inset:0;display:block!important;pointer-events:none}
    :is(#chat-container,body) .react-chat-root>section>[aria-expanded="false"]>:not(:first-child),:is(#chat-container,body) .react-chat-root>section>[aria-expanded="false"]>:first-child>:first-child{width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
    :is(#chat-container,body) .react-chat-root>section>[aria-expanded="false"]::before,:is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"]:not(:has(.react-chat-avatar-headshot img))::before{content:"";width:21px;height:21px;background:currentColor;opacity:.9;
      -webkit-mask:var(--rn-bubble) center/contain no-repeat;mask:var(--rn-bubble) center/contain no-repeat}
    /* la conversation : photo pleine, point de présence, pas de titre */
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-header-main{position:absolute;inset:0;overflow:visible!important}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-header-main>:not(.react-chat-dialog-avatar-wrap),:is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"]>:not(.react-chat-dialog-header-main,.react-chat-dialog-header-actions){display:none!important}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-avatar-wrap,:is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-avatar-headshot{width:100%!important;height:100%!important;border-radius:inherit!important}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-header-main,:is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-avatar-headshot :is(span,img){width:100%!important;height:100%!important;border-radius:inherit!important}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-header-main{border-radius:inherit!important}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-presence-dot{display:block!important;position:absolute!important;inset:auto 0 0 auto!important;width:13px!important;height:13px!important;box-sizing:border-box;
      border:2px solid #17181b!important;border-radius:50%!important;background:#22c55e!important;box-shadow:none!important}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-presence-dot[class*="game"]{background:#3b82f6!important}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-presence-dot[class*="studio"]{background:#f97316!important}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-avatar-wrap .react-chat-avatar-headshot{display:block!important;box-shadow:none!important}   /* le point dit déjà la présence */
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-presence-dot::before,:is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-presence-dot::after{content:none!important}
    /* les non lus : le même rouge partout, en haut à droite */
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-header-actions{position:absolute!important;inset:0;display:block!important;pointer-events:none}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-unread-badge,:is(#chat-container,body) .react-chat-root>section>[aria-expanded="false"]>:first-child>:nth-child(2){position:absolute!important;top:-4px;right:-4px;box-sizing:border-box;display:grid!important;place-items:center;
      min-width:19px!important;width:auto!important;height:19px!important;padding:0 5px!important;border:2px solid #17181b!important;border-radius:99px!important;background:#f0384b!important;color:#fff!important;font:700 11px/1 system-ui,sans-serif!important}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-unread-badge *,:is(#chat-container,body) .react-chat-root>section>[aria-expanded="false"]>:first-child>:nth-child(2) *{all:unset;color:#fff!important;font:inherit!important}
    /* fermer : la croix de Roblox, au survol */
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-header-actions>button:not(:last-child){display:none!important}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-header-actions>button:last-child{position:absolute!important;top:-5px;left:-5px;width:20px!important;height:20px!important;min-width:0!important;padding:0!important;border:0!important;border-radius:50%!important;
      background:#2a2c31!important;color:#fff!important;box-shadow:0 1px 5px rgba(0,0,0,.45)!important;opacity:0;scale:.6;pointer-events:auto;transition:opacity .15s,scale .2s cubic-bezier(.3,1.6,.5,1)}
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-header-actions>button:last-child *{color:#fff!important;font-size:12px!important}
    :is(#chat-container,body) section.react-chat-dialog-shell:has(>[aria-expanded="false"]):hover .react-chat-dialog-header-actions>button:last-child,:is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-header-actions>button:last-child:focus-visible{opacity:1;scale:1}
    /* le nom, à gauche de la bulle */
    :is(#chat-container,body) section.react-chat-dialog-shell>[aria-expanded="false"]::after{content:attr(aria-label);position:absolute;right:calc(100% + 10px);top:50%;translate:6px -50%;max-width:200px;padding:6px 11px;border-radius:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
      background:#1b1c20;color:#fff;font:600 12.5px/1.3 "Builder Sans",system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.35);opacity:0;pointer-events:none;transition:opacity .15s,translate .2s}
    :is(#chat-container,body) section.react-chat-dialog-shell:has(>[aria-expanded="false"]):hover>[aria-expanded="false"]::after{opacity:1;translate:0 -50%}
    :is(#chat-container,body){--rn-bubble:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7.9 20A9 9 0 1 0 4 16.1L2 22Z'/%3E%3C/svg%3E")}
    :is(#chat-container,body) .react-chat-thread-list{scrollbar-width:thin;scrollbar-gutter:stable;overscroll-behavior:contain}
    :is(#chat-container,body) .react-chat-row{min-height:44px;padding:6px 12px!important;gap:10px!important;
      content-visibility:auto;contain-intrinsic-size:auto 44px}
    :is(#chat-container,body) .react-chat-avatar-headshot{width:32px!important;height:32px!important;border-radius:50%!important;overflow:hidden!important;background:color-mix(in srgb,currentColor 10%,transparent)}
    /* les pages refaites (éditeur d'avatar) n'ont plus le style du chat de Roblox : les photos y devenaient carrées, l'anneau de présence aussi */
    :is(#chat-container,body) .react-chat-presence-dot{display:none!important}
    :is(#chat-container,body) .relative:has(>[class*="react-chat-presence-online"]) .react-chat-avatar-headshot{box-shadow:0 0 0 2px #22c55e}
    :is(#chat-container,body) .relative:has(>[class*="react-chat-presence-"][class*="game"]) .react-chat-avatar-headshot{box-shadow:0 0 0 2px #3b82f6}
    :is(#chat-container,body) .relative:has(>[class*="react-chat-presence-"][class*="studio"]) .react-chat-avatar-headshot{box-shadow:0 0 0 2px #f97316}
    :is(#chat-container,body) .react-chat-row-body{gap:1px!important;min-width:0}
    :is(#chat-container,body) .react-chat-row-body>*{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    :is(#chat-container,body) .react-chat-row-title{font-size:13px!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    :is(#chat-container,body) .react-chat-row-body>:not(.react-chat-row-title-line){font-size:12px!important;opacity:.7}`;

  // ---- 2. RoOp ------------------------------------------------------------
  /*  2 déc. : RoOp est refait pour le web dans content/roop.js (une barre de recherche, des fiches
   *  item / joueur / comparaison). Ici, seulement sa rangée en tête de la liste du chat, et son
   *  panneau posé sur celui de Roblox (élargi à 420 px tant qu'il est ouvert). */
  const ROW_CSS = `
    :host{all:initial;display:block;color:inherit;font:13px/1.45 "Builder Sans","Gotham SSm",system-ui,sans-serif}
    .row{display:grid;grid-template-columns:32px minmax(0,1fr);gap:10px;align-items:center;width:100%;min-height:44px;box-sizing:border-box;
      padding:6px 12px;border:0;background:color-mix(in srgb,#3b82f6 12%,transparent);color:inherit;font:inherit;text-align:left;cursor:var(--rn-hand, pointer)}
    .row:hover{background:color-mix(in srgb,#3b82f6 20%,transparent)}
    .ic{width:32px;height:32px;border-radius:50%;overflow:hidden;background:#0b0b0b}
    .ic img{width:100%;height:100%;object-fit:cover;display:block}
    .nm{font-weight:600;display:block}
    .sub{display:block;font-size:12px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;
  const AVATAR = (() => { try { return `<img alt="" src="${esc(B.runtime.getURL('assets/roop.webp'))}">`; } catch { return ''; } })();
  // Le chat de Roblox vit dans #chat-container sur l'ancien gabarit, directement dans <body> sur les pages
  // refaites (l'éditeur d'avatar, déc. 2026) : le style vise les deux.
  const chatRoot = () => document.querySelector('#chat-container') || document.querySelector('.react-chat-root');
  const mainSection = () => document.querySelector('.react-chat-root>section');
  let paneOpen = false, foldedOnce = false;      // RoOp ouvert : remis en place si Roblox redessine son panneau
  let rowHost = null, roop = null;

  function makeRow() {
    rowHost = document.createElement('div');
    rowHost.dataset.rn = 'roop-row';
    const root = rowHost.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>${ROW_CSS}</style><button class="row" type="button"><span class="ic">${AVATAR}</span><span style="min-width:0">
      <span class="nm">RoOp</span>
      <span class="sub">${esc(L('Cherche un item, un joueur, compare…', 'Look up an item, a player, compare…'))}</span></span></button>`;
    root.querySelector('.row').addEventListener('click', () => open());
  }

  function close() {
    paneOpen = false;
    roop?.el.remove();
    widen(false);
  }

  function open(text = '') {
    // Le panneau Chat lui-même : les fenêtres de conversation sont aussi des <section>, et viennent AVANT lui.
    const section = mainSection();
    if (!section || !globalThis.RoNoteRoop) return;
    roop ||= globalThis.RoNoteRoop.create({ onClose: close });
    roop.setBg(getComputedStyle(section).backgroundColor || '#191b1d');
    paneOpen = true;
    widen(true);
    if (roop.el.parentNode !== section) section.append(roop.el);
    roop.open(text);
  }

  /** RoOp ouvert : la carte passe à 420 px, elle revient à 300 px à la fermeture. */
  function widen(on) {
    const s = mainSection();
    if (!s) return;
    if (on) s.setAttribute('data-rn-wide', ''); else s.removeAttribute('data-rn-wide');
  }

  /** Replie le chat par son propre en-tête (Roblox garde ainsi son état, et le retient d'une page à l'autre). */
  function fold() {
    const head = mainSection()?.firstElementChild;
    if (head?.getAttribute('aria-expanded') !== 'true') return;
    if (paneOpen) close();
    head.click();
  }
  // Un clic ailleurs sur la page replie la carte. Pas un clic dans le chat, ses conversations, ni dans
  // une fenêtre ou un menu (Roblox en ouvre hors du chat : nouvelle conversation, signaler…).
  addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isTrusted) return;
    const t = e.target;
    if (!(t instanceof Element) || t === document.documentElement || t.closest('.react-chat-root, [role="dialog"], [role="menu"], [role="listbox"], .modal')) return;
    fold();
  }, { capture: true, passive: true });


  // ---- 3. Branchement ------------------------------------------------------
  function ensure() {
    if (!alive()) return;
    const root = chatRoot();
    if (!root) return;
    if (!document.querySelector('style[data-rn="chat-look"]')) {
      const s = document.createElement('style');
      s.dataset.rn = 'chat-look';
      s.textContent = LOOK;
      (document.head || document.documentElement).append(s);
    }
    const list = root.querySelector('.react-chat-thread-list');
    if (list && (!rowHost || rowHost.nextElementSibling !== list)) {
      if (!rowHost) makeRow();
      list.before(rowHost);
    }
    stack(root);
    const main = mainSection();
    if (paneOpen && roop && main && roop.el.parentNode !== main) main.append(roop.el);
    if (paneOpen && main && !main.hasAttribute('data-rn-wide')) widen(true);   // Roblox a redessiné son panneau
    if (!foldedOnce && main) { foldedOnce = true; fold(); }   // la page s'ouvre chat replié : il ne cache rien
    const search = root.querySelector('input[placeholder]');
    if (search && !search.dataset.rnRoop) {
      search.dataset.rnRoop = '1';
      search.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && search.value.trim().startsWith('/')) { ev.preventDefault(); open(search.value); }
      });
    }
  }

  /** Les conversations repliées s'empilent au-dessus du chat, à droite (64 px chacune : les oreilles de Neko débordent des 48). */
  function stack(root) {
    const main = root.querySelector('.react-chat-root>section');
    if (!main) return;
    const open = main.firstElementChild?.getAttribute('aria-expanded') === 'true';
    let b = open ? innerHeight - main.getBoundingClientRect().top + 10 : 20 + 64;
    for (const d of root.querySelectorAll('section.react-chat-dialog-shell')) {
      if (d.firstElementChild?.getAttribute('aria-expanded') !== 'false') continue;
      const v = b + 'px';
      if (d.style.getPropertyValue('--rn-b') !== v) d.style.setProperty('--rn-b', v);
      b += 64;
    }
  }

  let queued = false;
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; ensure(); }); } };
  // Un observateur sur le chat seulement ; un autre, sur les enfants directs de <body> (presque jamais
  // touchés), le retrouve s'il arrive après la page ou si Roblox le remonte ailleurs.
  let watched = null, mo = null;
  function watch() {
    const root = chatRoot();
    if (!root || root === watched) return;
    mo?.disconnect();
    watched = root;
    mo = new MutationObserver(later);
    mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-expanded'] });
    ensure();
  }
  addEventListener('resize', later, { passive: true });
  watch();
  new MutationObserver(() => { if (!watched?.isConnected) watch(); }).observe(document.body, { childList: true });
})();
