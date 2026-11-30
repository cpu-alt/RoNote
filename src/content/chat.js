/**
 * ==========================================================================
 *  LE CHAT DE ROBLOX, RHABILLÉ, ET RoOp COMME CONTACT
 * --------------------------------------------------------------------------
 *  Le panneau « Chat » de roblox.com est celui de Roblox (ReactChat) : on ne
 *  le remplace pas, Roblox continue d'envoyer et de recevoir les vrais
 *  messages. Une feuille de style l'ancre à DROITE (MYd, 29 nov.) : ouvert,
 *  un panneau de 300 px en bas du bord (560 px de haut au plus, pas tout
 *  l'écran), la page (#wrap) se pousse d'autant ; replié, une pastille de
 *  44 × 56 px en bas du bord, l'icône seule (le mot « Chat » reste lu par
 *  les lecteurs d'écran), qui sort de quelques pixels au survol. Les
 *  conversations repliées deviennent des pastilles à la photo du joueur,
 *  empilées au-dessus (stack() leur donne leur hauteur). Les
 *  fenêtres de conversation de Roblox s'ouvrent à sa gauche. Rangées de 44 px, le point
 *  de présence devient un anneau autour de l'avatar (plus rien ne se
 *  chevauche), textes coupés proprement, rangées hors écran jamais peintes
 *  (content-visibility), barre de défilement fine qui ne mord plus sur l'heure.
 *
 *  RoOp, le bot de trade de Neuronal, est épinglé en tête : un contact LOCAL
 *  de l'extension, rien ne part vers Roblox. Ses réponses viennent du
 *  serveur Neuronal (POST /ext/v1/roop, via le service worker et le jeton
 *  premium) : les mêmes cartes que les commandes Discord. Premium seulement,
 *  Neuronal le vérifie ; un non-abonné reçoit un refus poli et le lien.
 *  Taper « /value x » dans la recherche d'amis ouvre RoOp avec la commande.
 *
 *  Économe : un seul observateur, sur le panneau seulement, regroupé par
 *  image ; la liste des commandes n'est demandée qu'à l'ouverture de RoOp.
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnChat) return;
  globalThis.__rnChat = true;

  const fr = (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('fr');
  const L = (f, e) => fr ? f : e;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const alive = () => { try { return !!B.runtime?.id; } catch { return false; } };
  const ask = (msg) => alive() ? B.runtime.sendMessage(msg).catch(() => null) : Promise.resolve(null);
  const SUBSCRIBE = 'https://discord.gg/neuronal';
  const safeUrl = (u) => /^(https:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/.test(String(u || '')) ? String(u) : '';

  // ---- 1. Le chat de Roblox, rhabillé -----------------------------------
  const LOOK = `
    #chat-container .react-chat-root>section{position:relative;width:300px!important;box-shadow:none!important;contain:layout paint}
    #chat-container .react-chat-root{right:0!important}
    #chat-container .react-chat-root>section:has(>[aria-expanded="true"]){height:min(560px,calc(100dvh - 56px))!important;
      border-radius:12px 0 0 0!important;border-width:1px 0 0 1px!important}
    html[data-rn-chat="open"] #wrap{padding-right:300px}
    /* RoOp ouvert : le panneau s'élargit (420 px), la page et les conversations suivent */
    #chat-container .react-chat-root>section[data-rn-wide]:has(>[aria-expanded="true"]){width:420px!important}
    html[data-rn-chat="wide"] #wrap{padding-right:420px}
    #chat-container .react-chat-root:has(>section[data-rn-wide]>[aria-expanded="true"])>div:first-child{right:428px!important}
    /* les conversations ouvertes : à gauche du panneau, ou à gauche des pastilles quand il est replié */
    #chat-container .react-chat-root>div:first-child{right:308px!important}
    #chat-container .react-chat-root:has(>section>[aria-expanded="false"])>div:first-child{right:52px!important}
    /* replié : des pastilles de 44 × 56 px sur le bord droit, le chat en bas, les conversations empilées au-dessus */
    #chat-container .react-chat-root:has(>section>[aria-expanded="false"]){bottom:28px!important}
    #chat-container .react-chat-root>section:has(>[aria-expanded="false"]),#chat-container section.react-chat-dialog-shell:has(>[aria-expanded="false"]){width:44px!important;height:56px!important;
      border-radius:16px 0 0 16px!important;border-right:0!important;box-shadow:0 2px 12px rgba(0,0,0,.28)!important;
      transform:translateX(4px);transition:transform .18s ease}
    #chat-container .react-chat-root>section:has(>[aria-expanded="false"]):hover,#chat-container section.react-chat-dialog-shell:has(>[aria-expanded="false"]):hover{transform:none}
    #chat-container section.react-chat-dialog-shell:has(>[aria-expanded="false"]){position:fixed!important;right:0;bottom:var(--rn-b,92px)}
    /* replié, seul l'en-tête reste : sinon le focus que Roblox donne au champ de message fait défiler la
       pastille jusqu'à lui, et la photo laisse place à un champ vide */
    #chat-container .react-chat-root>section:has(>[aria-expanded="false"])>:not(:first-child),#chat-container section.react-chat-dialog-shell:has(>[aria-expanded="false"])>:not(:first-child){display:none!important}
    #chat-container .react-chat-root>section>[aria-expanded="false"],#chat-container section.react-chat-dialog-shell>[aria-expanded="false"]{height:56px;min-height:0!important;padding:0 0 0 2px!important;
      align-items:center!important;justify-content:center!important;border-radius:inherit!important}
    #chat-container .react-chat-root>section>[aria-expanded="false"]>*{position:absolute!important;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
    #chat-container .react-chat-root>section>[aria-expanded="false"]::before{content:"";width:18px;height:18px;background:currentColor;opacity:.85;
      -webkit-mask:var(--rn-bubble) center/contain no-repeat;mask:var(--rn-bubble) center/contain no-repeat}
    #chat-container section.react-chat-dialog-shell>[aria-expanded="false"]>:not(.react-chat-dialog-header-main),
    #chat-container section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-header-main>:not(.react-chat-dialog-avatar-wrap){display:none!important}
    #chat-container section.react-chat-dialog-shell>[aria-expanded="false"] .react-chat-dialog-header-main{flex:none!important;justify-content:center}
    #chat-container section.react-chat-dialog-shell:has(>[aria-expanded="false"]){border-color:color-mix(in srgb,currentColor 14%,transparent)!important;outline:0!important}
    #chat-container section.react-chat-dialog-shell>[aria-expanded="false"]:not(:has(.react-chat-avatar-headshot img))>*{display:none!important}
    #chat-container section.react-chat-dialog-shell>[aria-expanded="false"]:not(:has(.react-chat-avatar-headshot img))::before{content:"";width:18px;height:18px;background:currentColor;opacity:.85;
      -webkit-mask:var(--rn-bubble) center/contain no-repeat;mask:var(--rn-bubble) center/contain no-repeat}
    #chat-container{--rn-bubble:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7.9 20A9 9 0 1 0 4 16.1L2 22Z'/%3E%3C/svg%3E")}
    #chat-container .react-chat-thread-list{scrollbar-width:thin;scrollbar-gutter:stable;overscroll-behavior:contain}
    #chat-container .react-chat-row{min-height:44px;padding:6px 12px!important;gap:10px!important;
      content-visibility:auto;contain-intrinsic-size:auto 44px}
    #chat-container .react-chat-avatar-headshot{width:32px!important;height:32px!important}
    #chat-container .react-chat-presence-dot{display:none!important}
    #chat-container .relative:has(>[class*="react-chat-presence-online"]) .react-chat-avatar-headshot{box-shadow:0 0 0 2px #22c55e}
    #chat-container .relative:has(>[class*="react-chat-presence-"][class*="game"]) .react-chat-avatar-headshot{box-shadow:0 0 0 2px #3b82f6}
    #chat-container .relative:has(>[class*="react-chat-presence-"][class*="studio"]) .react-chat-avatar-headshot{box-shadow:0 0 0 2px #f97316}
    #chat-container .react-chat-row-body{gap:1px!important;min-width:0}
    #chat-container .react-chat-row-body>*{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #chat-container .react-chat-row-title{font-size:13px!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #chat-container .react-chat-row-body>:not(.react-chat-row-title-line){font-size:12px!important;opacity:.7}`;

  // ---- 2. RoOp ------------------------------------------------------------
  /*  Refait le 30 nov. (MYd : « plus intuitif, plus carré, on a la place sur le web ») :
   *  - le panneau s'élargit à 420 px tant que RoOp est ouvert ;
   *  - un accueil : les commandes en tuiles, rangées par thème, et les dernières recherches ;
   *  - un formulaire par commande (un champ par paramètre, avec sa description) : plus besoin
   *    de connaître la syntaxe ; « nom:valeur » est composé ici, le serveur sait le lire ;
   *  - la barre du bas propose les commandes dès « / » (flèches, Entrée, Tab) ; taper toute la
   *    commande à la main marche toujours ;
   *  - chaque réponse garde sa question, avec ↻ pour la relancer. */
  const CSS = `
    :host{all:initial;display:block;color:inherit;font:13px/1.45 "Builder Sans","Gotham SSm",system-ui,sans-serif}
    *{box-sizing:border-box}
    [hidden]{display:none!important}
    button{font:inherit;color:inherit}
    .row{display:grid;grid-template-columns:32px minmax(0,1fr);gap:10px;align-items:center;width:100%;min-height:44px;
      padding:6px 12px;border:0;background:color-mix(in srgb,#3b82f6 12%,transparent);text-align:left;cursor:pointer}
    .row:hover{background:color-mix(in srgb,#3b82f6 20%,transparent)}
    .ic{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:#0b0b0b;color:#fff;overflow:hidden;flex:none}
    .ic img{width:100%;height:100%;object-fit:cover;display:block}
    .nm{font-weight:600;display:flex;align-items:center;gap:6px;white-space:nowrap}
    .tag{font-size:10px;font-weight:600;color:#93c5fd;border:1px solid color-mix(in srgb,#93c5fd 45%,transparent);border-radius:4px;padding:0 4px}
    .sub{font-size:12px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .pane{position:absolute;inset:48px 0 0 0;display:flex;flex-direction:column;background:var(--bg,#191b1d);z-index:5}
    .hd{display:flex;align-items:center;gap:9px;padding:10px 12px;border-bottom:1px solid var(--ln)}
    .pane{--ln:color-mix(in srgb,currentColor 12%,transparent);--sf:color-mix(in srgb,currentColor 6%,transparent);--ac:#3b82f6}
    .ic.sm2{width:30px;height:30px}
    .who{display:grid;flex:1;min-width:0}.who b{font-weight:700;display:flex;align-items:center;gap:6px}
    .who small{opacity:.6;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .x{display:grid;place-items:center;width:28px;height:28px;border:0;border-radius:8px;background:none;cursor:pointer;opacity:.7}
    .x:hover{opacity:1;background:var(--sf)}
    .x svg{width:16px;height:16px}
    .body{flex:1;overflow-y:auto;scrollbar-width:thin;overscroll-behavior:contain;padding:12px;display:flex;flex-direction:column;gap:10px}
    /* accueil */
    .hi{font-size:15px;font-weight:700;margin:2px 0 0}
    .hi+p{margin:0;opacity:.65;font-size:12px}
    .grp{font-size:10px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;opacity:.5;margin:6px 0 -2px}
    .cmds{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
    .cmd{display:grid;grid-template-columns:28px minmax(0,1fr);gap:2px 9px;align-items:center;padding:8px 9px;border:1px solid var(--ln);
      border-radius:10px;background:var(--sf);text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
    .cmd:hover,.cmd:focus-visible{border-color:color-mix(in srgb,var(--ac) 60%,transparent);background:color-mix(in srgb,var(--ac) 10%,transparent);outline:none}
    .cmd i{grid-row:span 2;display:grid;place-items:center;width:28px;height:28px;border-radius:8px;background:color-mix(in srgb,var(--ac) 18%,transparent);color:#93c5fd}
    .cmd i svg{width:15px;height:15px}
    .cmd b{font-weight:700;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .cmd small{font-size:11px;opacity:.6;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .recent{display:flex;flex-wrap:wrap;gap:6px}
    .chip{font-size:11.5px;text-decoration:none;background:var(--sf);cursor:pointer;border:1px solid var(--ln);border-radius:999px;padding:3px 10px;
      max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .chip:hover{border-color:color-mix(in srgb,var(--ac) 60%,transparent)}
    /* fil */
    .q{align-self:flex-end;display:flex;align-items:center;gap:4px;max-width:90%}
    .q code{background:var(--ac);color:#fff;padding:5px 10px;border-radius:12px 12px 3px 12px;font-size:12px;word-break:break-word}
    .q .x{width:24px;height:24px}.q .x svg{width:13px;height:13px}
    .bot{align-self:stretch;word-break:break-word;display:grid;gap:6px}
    .txt{padding:0 2px}
    .em{border:1px solid var(--ln);border-left:3px solid var(--c,#4b5563);border-radius:8px;background:var(--sf);padding:9px 11px;
      display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 10px}
    .em>*{grid-column:1}
    .em .th{grid-column:2;grid-row:1/span 3;width:52px;height:52px;object-fit:cover;border-radius:6px}
    .et{font-weight:700;font-size:13.5px}.et a{color:inherit;text-decoration:none}.et a:hover{text-decoration:underline}
    .fs{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:6px 12px}
    .f{min-width:0}.f.w{grid-column:1/-1}.fn{font-size:10.5px;font-weight:700;opacity:.6;text-transform:uppercase;letter-spacing:.03em}
    .ft{font-size:11px;opacity:.55}
    .im{width:100%;border-radius:8px;display:block}
    .btns{display:flex;flex-wrap:wrap;gap:6px}
    .note{opacity:.8;font-size:12.5px;padding:8px 10px;border-radius:8px;background:var(--sf)}
    .note.err{border-left:3px solid #f59e0b}
    .wait{display:flex;align-items:center;gap:8px;opacity:.7;font-size:12px}
    .dots{display:inline-flex;gap:3px}.dots i{width:5px;height:5px;border-radius:50%;background:currentColor;animation:b 1s infinite}
    .dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}
    @keyframes b{0%,80%,100%{opacity:.25}40%{opacity:1}}
    h3{font-size:14px;margin:2px 0}.sm{font-size:11px;opacity:.6}
    code{font-family:ui-monospace,Consolas,monospace;font-size:12px}
    .em code,.txt code,.note code{background:color-mix(in srgb,currentColor 10%,transparent);padding:0 4px;border-radius:4px}
    a{color:#60a5fa}
    .emo{width:16px;height:16px;vertical-align:-3px}
    /* formulaire d'une commande */
    .form{border-top:1px solid var(--ln);padding:12px;display:grid;gap:9px;background:color-mix(in srgb,var(--ac) 5%,transparent)}
    .form-h{display:flex;align-items:center;gap:8px}.form-h b{font-size:13.5px}.form-h small{flex:1;opacity:.6;font-size:11.5px;min-width:0}
    .fld{display:grid;gap:3px}
    .fld span{font-size:11px;font-weight:700;opacity:.75}.fld span em{font-style:normal;color:#f87171}
    .fld span small{font-weight:400;opacity:.8}
    input{width:100%;height:34px;border-radius:9px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);
      background:color-mix(in srgb,currentColor 5%,transparent);color:inherit;font:inherit;padding:0 11px;outline:none}
    input:focus{border-color:var(--ac);box-shadow:0 0 0 3px color-mix(in srgb,var(--ac) 25%,transparent)}
    .acts{display:flex;justify-content:flex-end;gap:6px}
    .btn{height:32px;padding:0 14px;border-radius:9px;border:1px solid var(--ln);background:var(--sf);font-weight:700;cursor:pointer}
    .btn.go{background:var(--ac);border-color:transparent;color:#fff}
    .btn:disabled{opacity:.5;cursor:default}
    /* barre du bas */
    .bar{position:relative;border-top:1px solid var(--ln);padding:10px 12px;display:flex;gap:6px}
    .bar .x{width:34px;height:34px;border:1px solid var(--ln)}
    .sug{position:absolute;left:12px;right:12px;bottom:calc(100% - 4px);max-height:260px;overflow-y:auto;scrollbar-width:thin;padding:4px;
      border-radius:10px;border:1px solid var(--ln);background:var(--bg,#191b1d);box-shadow:0 10px 30px rgba(0,0,0,.45);display:grid;gap:1px}
    .sug button{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:baseline;padding:6px 8px;border:0;border-radius:7px;background:none;text-align:left;cursor:pointer}
    .sug button[aria-selected="true"],.sug button:hover{background:color-mix(in srgb,var(--ac) 18%,transparent)}
    .sug b{font-family:ui-monospace,Consolas,monospace;font-size:12px}
    .sug small{opacity:.6;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;

  // Les icônes (lucide) des commandes connues, et leur thème sur l'accueil.
  const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r=".5"/>',
    scale: '<path d="m16 16 3-8 3 8c-.9.7-1.9 1-3 1s-2.1-.3-3-1Z"/><path d="m2 16 3-8 3 8c-.9.7-1.9 1-3 1s-2.1-.3-3-1Z"/><path d="M7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m19 9-5 5-4-4-3 3"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    swap: '<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
    star: '<path d="M11.5 2.3a.5.5 0 0 1 1 0l2.3 4.7a2 2 0 0 0 1.5 1.1l5.2.8a.5.5 0 0 1 .3.9l-3.8 3.7a2 2 0 0 0-.6 1.8l.9 5.2a.5.5 0 0 1-.8.6l-4.6-2.5a2 2 0 0 0-1.9 0l-4.6 2.5a.5.5 0 0 1-.8-.6l.9-5.2a2 2 0 0 0-.6-1.8L1.7 9.8a.5.5 0 0 1 .3-.9l5.2-.8a2 2 0 0 0 1.5-1.1z"/>',
    coin: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8M12 18V6"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
    term: '<path d="m4 17 6-6-6-6M12 19h8"/>',
    home: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    send: '<path d="M14.5 21.7a.5.5 0 0 0 .9 0L22 3.5a.5.5 0 0 0-.6-.6L3.3 9.5a.5.5 0 0 0 0 .9l7.6 3.1a2 2 0 0 1 1.1 1.1z"/><path d="m21.9 2.1-10.9 10.9"/>',
    redo: '<path d="M21 12a9 9 0 1 1-9-9c2.5 0 4.9 1 6.7 2.8L21 8"/><path d="M21 3v5h-5"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>'
  };
  const GROUPS = [
    [L('Prix des items', 'Item prices'), { value: 'tag', item: 'tag', fair: 'scale', 'projected check': 'scale', 'projected top': 'chart', projected: 'scale',
      sales: 'chart', resellers: 'coin', offsales: 'coin', ratio: 'scale', dollars: 'coin', adurite: 'coin' }],
    [L('Joueurs et trades', 'Players and trades'), { inventory: 'box', compare: 'swap', wl: 'star', trades: 'swap', partners: 'users', lasttrades: 'swap' }],
    [L('Autres', 'Other'), {}]
  ];
  const iconOf = (name) => { for (const [, m] of GROUPS) if (m[name] || m[name.split(' ')[0]]) return m[name] || m[name.split(' ')[0]]; return name === 'help' ? 'help' : name === 'crypto' ? 'coin' : 'term'; };
  const groupOf = (name) => GROUPS.findIndex(([, m]) => name in m || name.split(' ')[0] in m) + 1 || GROUPS.length;
  // Les commandes les plus utiles d'abord, dans chaque thème.
  const FIRST = ['value', 'fair', 'inventory', 'compare', 'trades', 'partners', 'sales', 'item'];
  const rank = (n) => { const i = FIRST.indexOf(n); return i < 0 ? 99 : i; };

  /** Le petit markdown de Discord : gras, code, liens, titres, -#, emojis, dates. Tout est échappé d'abord. */
  function md(s) {
    return esc(s).split('\n').map(l => {
      l = l.replace(/&lt;(a?):(\w+):(\d+)&gt;/g, (_m, a, n, id) => `<img class="emo" alt=":${n}:" src="https://cdn.discordapp.com/emojis/${id}.${a ? 'gif' : 'webp'}?size=32">`)
        .replace(/&lt;t:(\d+)(?::[a-zA-Z])?&gt;/g, (_m, s2) => new Date(Number(s2) * 1000).toLocaleString(fr ? 'fr-FR' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }))
        .replace(/&lt;[@#][!&]?\d+&gt;/g, '')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
        .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
      if (/^#{1,3} /.test(l)) return `<h3>${l.replace(/^#{1,3} /, '')}</h3>`;
      if (l.startsWith('-# ')) return `<div class="sm">${l.slice(3)}</div>`;
      return l;
    }).join('<br>').replace(/(<\/h3>|<\/div>)<br>/g, '$1').replace(/<br>(<h3>|<div)/g, '$1');
  }

  function embedHtml(e) {
    const color = Number.isFinite(e.color) ? '#' + e.color.toString(16).padStart(6, '0') : '';
    const title = e.title ? `<div class="et">${safeUrl(e.url) ? `<a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">${md(e.title)}</a>` : md(e.title)}</div>` : '';
    const thumb = safeUrl(e.thumbnail?.url) ? `<img class="th" alt="" src="${esc(e.thumbnail.url)}">` : '';
    const fields = (e.fields || []).length ? `<div class="fs">${e.fields.map(f =>
      `<div class="f${f.inline ? '' : ' w'}"><div class="fn">${md(f.name)}</div><div>${md(f.value)}</div></div>`).join('')}</div>` : '';
    const img = safeUrl(e.image?.url) ? `<img class="im" alt="" src="${esc(e.image.url)}">` : '';
    const foot = e.footer?.text ? `<div class="ft">${md(e.footer.text)}</div>` : '';
    return `<div class="em" style="${color ? `--c:${color}` : ''}">${e.author?.name ? `<div class="ft">${esc(e.author.name)}</div>` : ''}${title}${thumb}${e.description ? `<div>${md(e.description)}</div>` : ''}${fields}${img}${foot}</div>`;
  }

  function messageHtml(m) {
    return `${m.content ? `<div class="txt">${md(m.content)}</div>` : ''}${(m.embeds || []).map(embedHtml).join('')}${
      (m.images || []).filter(safeUrl).map(u => `<img class="im" alt="" src="${esc(u)}">`).join('')}${
      (m.buttons || []).length ? `<div class="btns">${m.buttons.filter(b => /^https:\/\//.test(b.url)).map(b =>
        `<a class="chip" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">${esc(b.label || b.url)}</a>`).join('')}</div>` : ''}`;
  }

  const ERR = {
    unknown: () => L('Commande inconnue. Choisis-en une dans la liste.', 'Unknown command. Pick one from the list.'),
    empty: () => L('Choisis une commande, par exemple /value.', 'Pick a command, like /value.'),
    too_many: () => L('Trop de mots pour cette commande.', 'Too many words for this command.'),
    bad_value: () => L('Une valeur ne convient pas (nombre attendu ?).', "One value doesn't fit (a number?)."),
    timeout: () => L('RoOp a mis trop de temps. Réessaie dans un instant.', 'RoOp took too long. Try again in a moment.'),
    failed: () => L('La commande a échoué côté serveur.', 'The command failed on the server.'),
    busy: () => L('Une commande tourne déjà, patiente.', 'A command is already running, hold on.'),
    limited: () => L('Trop de commandes d’un coup : attends une minute.', 'Too many commands at once: wait a minute.'),
    unavailable: () => L('RoOp n’est pas encore disponible sur Neuronal.', "RoOp isn't available on Neuronal yet."),
    network: () => L('Neuronal ne répond pas.', "Neuronal isn't answering.")
  };
  const note = (text, err = true) => `<div class="note${err ? ' err' : ''}">${text}</div>`;

  function lockedHtml(r) {
    const url = /^https:\/\//.test(r?.subscribeUrl || '') ? r.subscribeUrl : SUBSCRIBE;
    const why = r?.off ? L('Active la connexion à Neuronal dans les réglages de RoNote (carte Premium).', 'Turn on the Neuronal connection in RoNote settings (Premium card).')
      : r?.locked === 'link' || r?.locked === 'other_account' ? L('Vérifie ton compte Roblox dans la carte Premium des réglages.', 'Verify your Roblox account in the Premium card of the settings.')
      : r?.locked === 'subscribe' ? L('RoOp répond aux membres premium de Neuronal. Merci de ton intérêt !', 'RoOp answers Neuronal premium members. Thanks for your interest!')
      : L('Connecte RoNote premium (Réglages › Premium) pour parler à RoOp.', 'Connect RoNote premium (Settings › Premium) to talk to RoOp.');
    return `${note(esc(why))}<div class="btns"><a class="chip" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(L('Voir les accès', 'See access'))}</a></div>`;
  }

  /** « nom:valeur », entre guillemets s'il y a des espaces : le serveur lit ça comme sur Discord. */
  const compose = (c, vals) => '/' + c.name + c.params.map(p => {
    const v = String(vals[p.name] ?? '').replace(/"/g, '').trim();
    return v ? ` ${p.name}:${/\s/.test(v) ? `"${v}"` : v}` : '';
  }).join('');

  /** Ce qu'on montre d'une commande : « /fair Dominus Empyreus · 45k » plutôt que la syntaxe nom:valeur. */
  const labelOf = (text) => {
    const m = String(text).match(/^\/(\S+(?: \S+)?)((?: \w+:(?:"[^"]*"|\S+))+)$/);
    if (!m || !(commands || []).some(c => c.name === m[1])) return text;
    return `/${m[1]} ` + [...m[2].matchAll(/\w+:(?:"([^"]*)"|(\S+))/g)].map(x => x[1] ?? x[2]).join(' · ');
  };

  const BOT = SVG('<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/>');
  const AVATAR = (() => { try { return `<img alt="" src="${esc(B.runtime.getURL('assets/roop.webp'))}">`; } catch { return BOT; } })();   // la photo Discord de RoOp
  const mainSection = () => document.querySelector('#chat-container .react-chat-root>section');
  const RECENT_KEY = 'roopRecent';
  let paneOpen = false;      // RoOp ouvert : remis en place si Roblox redessine son panneau
  let rowHost = null, paneHost = null, pane = null, commands = null, running = false, locked = null;
  let form = null;           // la commande dont le formulaire est ouvert
  let recent = [];           // les dernières commandes envoyées (gardées dans l'extension)
  let sel = 0;               // la suggestion surlignée
  const log = [];            // l'historique de l'onglet : { q } ou { html }

  function makeRow() {
    rowHost = document.createElement('div');
    rowHost.dataset.rn = 'roop-row';
    const root = rowHost.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>${CSS}</style><button class="row" type="button"><span class="ic">${AVATAR}</span><span style="min-width:0">
      <span class="nm">RoOp <span class="tag">Premium</span></span>
      <span class="sub">${esc(L('Values, fair, inventaires, trades…', 'Values, fair, inventories, trades…'))}</span></span></button>`;
    root.querySelector('.row').addEventListener('click', () => open());
  }

  function homeHtml() {
    if (locked) return lockedHtml(locked);
    if (!commands) return `<div class="wait"><span class="dots"><i></i><i></i><i></i></span>${esc(L('Chargement des commandes…', 'Loading commands…'))}</div>`;
    const byGroup = GROUPS.map(() => []);
    for (const c of commands) byGroup[groupOf(c.name) - 1].push(c);
    return `<div><div class="hi">${esc(L('Que veux-tu savoir ?', 'What do you want to know?'))}</div>
        <p>${esc(L('Choisis une commande, ou tape « / » en bas.', 'Pick a command, or type “/” below.'))}</p></div>
      ${recent.length ? `<div class="grp">${esc(L('Récents', 'Recent'))}</div><div class="recent">${recent.map(r =>
        `<button class="chip" type="button" data-run="${esc(r)}" title="${esc(r)}">${esc(labelOf(r))}</button>`).join('')}</div>` : ''}
      ${byGroup.map((list, i) => list.length ? `<div class="grp">${esc(GROUPS[i][0])}</div><div class="cmds">${list
        .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name)).map(c =>
        `<button class="cmd" type="button" data-cmd="${esc(c.name)}"><i>${SVG(ICON[iconOf(c.name)])}</i><b>/${esc(c.name)}</b><small>${esc(c.description || '')}</small></button>`).join('')}</div>` : '').join('')}`;
  }

  function threadHtml() {
    return log.map(x => x.q
      ? `<div class="q"><button class="x" type="button" data-run="${esc(x.q)}" title="${esc(L('Relancer', 'Run again'))}">${SVG(ICON.redo)}</button><code title="${esc(x.q)}">${esc(labelOf(x.q))}</code></div>`
      : `<div class="bot">${x.html}</div>`).join('')
      + (running ? `<div class="wait"><span class="dots"><i></i><i></i><i></i></span>${esc(L('RoOp cherche…', 'RoOp is looking…'))}</div>` : '');
  }

  function formHtml() {
    if (!form) return '';
    return `<div class="form">
      <div class="form-h"><b>/${esc(form.name)}</b><small>${esc(form.description || '')}</small>
        <button class="x" type="button" data-close-form title="${esc(L('Fermer', 'Close'))}">${SVG(ICON.close)}</button></div>
      ${form.params.map((p, i) => `<label class="fld"><span>${esc(p.name)}${p.required ? ' <em>*</em>' : ` <small>(${esc(L('facultatif', 'optional'))})</small>`}</span>
        <input type="text" data-p="${esc(p.name)}" maxlength="120" autocomplete="off" spellcheck="false" placeholder="${esc(p.description || '')}"${i === 0 ? ' data-first' : ''}></label>`).join('')}
      <div class="acts"><button class="btn go" type="button" data-submit${running ? ' disabled' : ''}>${esc(L('Envoyer', 'Run'))} ↵</button></div></div>`;
  }

  function suggestions(v) {
    const w = v.trim().replace(/^\//, '').toLowerCase();
    if (!v.startsWith('/') || !commands || w.includes(' ')) return [];
    return commands.filter(c => c.name.startsWith(w) || (w && c.description?.toLowerCase().includes(w)))
      .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name)).slice(0, 8);
  }

  function paintSug() {
    const box = pane?.querySelector('.sug'), input = pane?.querySelector('.bar input');
    if (!box || !input) return;
    const list = suggestions(input.value);
    sel = Math.min(sel, Math.max(0, list.length - 1));
    box.hidden = !list.length;
    box.innerHTML = list.map((c, i) => `<button type="button" role="option" aria-selected="${i === sel}" data-cmd="${esc(c.name)}"><b>/${esc(c.name)}</b><small>${esc(c.description || '')}</small></button>`).join('');
  }

  function paint() {
    if (!pane) return;
    const body = pane.querySelector('.body');
    body.innerHTML = log.length ? threadHtml() : homeHtml();
    for (const img of body.querySelectorAll('img.emo')) img.onerror = () => img.remove();      // emoji de Discord bloqué par la politique de Roblox : décoratif
    body.scrollTop = log.length ? body.scrollHeight : 0;
    pane.querySelector('[data-home]').hidden = !log.length;
    const slot = pane.querySelector('.form-slot');
    const had = slot.querySelector('.form')?.dataset.cmd;
    if (had !== form?.name) {
      slot.innerHTML = formHtml();
      const f = slot.querySelector('.form'); if (f) f.dataset.cmd = form.name;
      slot.querySelector('[data-first]')?.focus();
    } else {
      const go = slot.querySelector('[data-submit]'); if (go) go.disabled = running;
    }
    pane.querySelector('.bar').hidden = !!form;
  }

  function pick(name) {
    const c = (commands || []).find(x => x.name === name);
    if (!c) return;
    const input = pane.querySelector('.bar input');
    if (input) input.value = '';
    // Sans paramètre (/help) : rien à remplir, la commande part tout de suite.
    if (!c.params.length) { form = null; send('/' + c.name); return; }
    form = c; paint();
  }

  function submitForm() {
    if (!form || running) return;
    const vals = {};
    for (const i of pane.querySelectorAll('.form [data-p]')) vals[i.dataset.p] = i.value;
    const miss = form.params.find(p => p.required && !String(vals[p.name] || '').trim());
    if (miss) { const el = pane.querySelector(`.form [data-p="${CSS_ESC(miss.name)}"]`); el?.focus(); el?.animate?.([{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }], 180); return; }
    const text = compose(form, vals);
    form = null;
    send(text);
  }
  const CSS_ESC = (s) => (globalThis.CSS?.escape ? globalThis.CSS.escape(s) : String(s).replace(/"/g, ''));

  async function open(text = '') {
    // Le panneau Chat lui-même : les fenêtres de conversation sont aussi des <section>, et viennent AVANT lui.
    const section = mainSection();
    if (!section) return;
    if (!paneHost) {
      paneHost = document.createElement('div');
      paneHost.dataset.rn = 'roop-pane';
      const root = paneHost.attachShadow({ mode: 'closed' });
      root.innerHTML = `<style>${CSS}</style><div class="pane" role="dialog" aria-label="RoOp">
        <div class="hd"><span class="ic sm2">${AVATAR}</span>
          <span class="who"><b>RoOp <span class="tag">Premium</span></b><small>${esc(L('Le bot de Neuronal, ici dans RoNote', "Neuronal's bot, right here in RoNote"))}</small></span>
          <button class="x" type="button" data-clear title="${esc(L('Effacer la conversation', 'Clear the conversation'))}">${SVG(ICON.trash)}</button>
          <button class="x" type="button" data-back aria-label="${esc(L('Fermer', 'Close'))}">${SVG(ICON.close)}</button></div>
        <div class="body" aria-live="polite"></div>
        <div class="form-slot"></div>
        <div class="bar">
          <div class="sug" role="listbox" hidden></div>
          <button class="x" type="button" data-home title="${esc(L('Toutes les commandes', 'All commands'))}">${SVG(ICON.home)}</button>
          <input type="text" maxlength="300" autocomplete="off" spellcheck="false" placeholder="${esc(L('Tape / pour les commandes', 'Type / for commands'))}">
          <button class="x" type="button" data-send title="${esc(L('Envoyer', 'Send'))}">${SVG(ICON.send)}</button></div></div>`;
      pane = root.querySelector('.pane');
      const input = root.querySelector('.bar input');
      const close = () => { paneOpen = false; form = null; paneHost.remove(); widen(false); };
      const submitBar = () => {
        const list = suggestions(input.value);
        if (list.length && !input.value.trim().includes(' ') && list[sel]) return pick(list[sel].name);   // « /val » + Entrée : le formulaire
        if (input.value.trim() && !running) { send(input.value); input.value = ''; paintSug(); }
      };
      pane.addEventListener('click', (ev) => {
        const t = ev.target.closest('button');
        if (!t) return;
        if ('back' in t.dataset) close();
        else if ('clear' in t.dataset) { log.length = 0; form = null; paint(); }
        else if ('home' in t.dataset) { log.length = 0; form = null; paint(); input.focus(); }
        else if ('closeForm' in t.dataset) { form = null; paint(); input.focus(); }
        else if ('submit' in t.dataset) submitForm();
        else if ('send' in t.dataset) submitBar();
        else if (t.dataset.cmd) pick(t.dataset.cmd);
        else if (t.dataset.run && !running) send(t.dataset.run);
      });
      input.addEventListener('input', () => { sel = 0; paintSug(); });
      input.addEventListener('blur', () => setTimeout(() => { const b = pane.querySelector('.sug'); if (b && !pane.matches(':focus-within')) b.hidden = true; }, 120));
      input.addEventListener('focus', paintSug);
      pane.addEventListener('keydown', (ev) => {
        ev.stopPropagation();                        // les raccourcis de Roblox ne voient pas la frappe
        if (ev.key === 'Escape') { if (form) { form = null; paint(); input.focus(); } else close(); return; }
        if (ev.target.closest?.('.form') && ev.key === 'Enter') { ev.preventDefault(); submitForm(); return; }
        if (ev.target !== input) return;
        const list = suggestions(input.value);
        if (list.length && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) {
          ev.preventDefault(); sel = (sel + (ev.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length; paintSug();
        } else if (list.length && ev.key === 'Tab') { ev.preventDefault(); pick(list[sel].name); }
        else if (ev.key === 'Enter') { ev.preventDefault(); submitBar(); }
      });
      for (const k of ['keyup', 'keypress']) pane.addEventListener(k, ev => ev.stopPropagation());
      recent = (await B.storage?.local?.get(RECENT_KEY).catch(() => ({})))?.[RECENT_KEY] || [];
    }
    pane.style.setProperty('--bg', getComputedStyle(section).backgroundColor || '#191b1d');
    paneOpen = true;
    widen(true);
    if (paneHost.parentNode !== section) section.append(paneHost);
    paint();
    if (!commands && !locked) {
      const r = await ask({ type: 'ronote:roop' });
      if (r?.data?.commands) commands = r.data.commands;
      else if (r?.locked || r?.off) locked = r;
      else log.push({ html: note(esc((ERR[r?.unavailable ? 'unavailable' : 'network'])())) });
      paint();
    }
    if (text) send(text);
    else if (!form) pane.querySelector('.bar input')?.focus();
  }

  /** RoOp ouvert : le panneau passe à 420 px (la page se pousse d'autant), il revient à 300 px à la fermeture. */
  function widen(on) {
    const s = mainSection();
    if (!s) return;
    if (on) s.setAttribute('data-rn-wide', ''); else s.removeAttribute('data-rn-wide');
    syncWrap();
  }

  /** La page se pousse selon le chat : un attribut sur <html> plutôt qu'un body:has(), qui recalculait le style de toute la page à chaque mutation. */
  function syncWrap() {
    const s = mainSection();
    const v = s?.firstElementChild?.getAttribute('aria-expanded') !== 'true' ? '' : s.hasAttribute('data-rn-wide') ? 'wide' : 'open';
    const h = document.documentElement;
    if ((h.dataset.rnChat || '') !== v) { if (v) h.dataset.rnChat = v; else delete h.dataset.rnChat; }
  }

  async function send(text) {
    text = String(text).trim().slice(0, 300);
    if (!text || running) return;
    if (!text.startsWith('/')) text = '/' + text;
    log.push({ q: text });
    recent = [text, ...recent.filter(r => r !== text)].slice(0, 6);
    B.storage?.local?.set({ [RECENT_KEY]: recent }).catch(() => {});
    running = true; paint();
    const r = await ask({ type: 'ronote:roop', text });
    running = false;
    if (r?.data?.messages) {
      for (const m of r.data.messages) log.push({ html: messageHtml(m) });
      if (!r.data.messages.length) log.push({ html: note(esc(L('RoOp n’a rien répondu.', 'RoOp had nothing to say.')), false) });
    } else if (r?.data?.error) {
      const name = r.data.usage?.name;
      const msg = r.data.error.startsWith('missing:')
        ? L('Il manque : ', 'Missing: ') + r.data.error.slice(8).split(',').join(', ')
        : (ERR[r.data.error] || ERR.failed)();
      // Une commande mal remplie : son formulaire s'ouvre, plutôt que de faire deviner la syntaxe.
      if (name && (commands || []).some(c => c.name === name)) form = commands.find(c => c.name === name);
      log.push({ html: note(esc(msg)) });
    } else if (r?.locked || r?.off) {
      log.push({ html: lockedHtml(r) });
    } else {
      log.push({ html: note(esc((ERR[r?.busy ? 'busy' : r?.limited ? 'limited' : r?.unavailable ? 'unavailable' : 'network'])())) });
    }
    if (log.length > 60) log.splice(0, log.length - 60);
    paint();
  }

  // ---- 3. Branchement ------------------------------------------------------
  function ensure() {
    if (!alive()) return;
    const root = document.querySelector('#chat-container');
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
    if (paneOpen && paneHost && main && paneHost.parentNode !== main) main.append(paneHost);
    if (paneOpen && main && !main.hasAttribute('data-rn-wide')) widen(true);   // Roblox a redessiné son panneau
    syncWrap();
    const search = root.querySelector('input[placeholder]');
    if (search && !search.dataset.rnRoop) {
      search.dataset.rnRoop = '1';
      search.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && search.value.trim().startsWith('/')) { ev.preventDefault(); open(search.value); }
      });
    }
  }

  /** Les conversations repliées s'empilent au-dessus du chat, sur le bord droit (64 px chacune). */
  function stack(root) {
    const main = root.querySelector('.react-chat-root>section');
    if (!main) return;
    const open = main.firstElementChild?.getAttribute('aria-expanded') === 'true';
    let b = open ? main.getBoundingClientRect().height + 8 : 28 + 64;
    for (const d of root.querySelectorAll('section.react-chat-dialog-shell')) {
      if (d.firstElementChild?.getAttribute('aria-expanded') !== 'false') continue;
      const v = b + 'px';
      if (d.style.getPropertyValue('--rn-b') !== v) d.style.setProperty('--rn-b', v);
      d.title = d.getAttribute('aria-label') || '';
      b += 64;
    }
  }

  let queued = false;
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; ensure(); }); } };
  function watch() {
    const root = document.querySelector('#chat-container');
    if (!root) return false;
    new MutationObserver(later).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-expanded'] });
    addEventListener('resize', later, { passive: true });
    ensure();
    return true;
  }
  if (!watch()) {
    // Le chat arrive après la page : on l'attend sur body, puis on ne regarde plus que lui.
    const mo = new MutationObserver(() => { if (watch()) mo.disconnect(); });
    mo.observe(document.body, { childList: true });
    setTimeout(() => mo.disconnect(), 30000);
  }
})();
