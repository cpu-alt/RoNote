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
  /*  2 déc. : RoOp est refait pour le web dans content/roop.js (une barre de recherche, des fiches
   *  item / joueur / comparaison). Ici, seulement sa rangée en tête de la liste du chat, et son
   *  panneau posé sur celui de Roblox (élargi à 420 px tant qu'il est ouvert). */
  const ROW_CSS = `
    :host{all:initial;display:block;color:inherit;font:13px/1.45 "Builder Sans","Gotham SSm",system-ui,sans-serif}
    .row{display:grid;grid-template-columns:32px minmax(0,1fr);gap:10px;align-items:center;width:100%;min-height:44px;box-sizing:border-box;
      padding:6px 12px;border:0;background:color-mix(in srgb,#3b82f6 12%,transparent);color:inherit;font:inherit;text-align:left;cursor:pointer}
    .row:hover{background:color-mix(in srgb,#3b82f6 20%,transparent)}
    .ic{width:32px;height:32px;border-radius:50%;overflow:hidden;background:#0b0b0b}
    .ic img{width:100%;height:100%;object-fit:cover;display:block}
    .nm{font-weight:600;display:block}
    .sub{display:block;font-size:12px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;
  const AVATAR = (() => { try { return `<img alt="" src="${esc(B.runtime.getURL('assets/roop.webp'))}">`; } catch { return ''; } })();
  const mainSection = () => document.querySelector('#chat-container .react-chat-root>section');
  let paneOpen = false;      // RoOp ouvert : remis en place si Roblox redessine son panneau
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
    if (paneOpen && roop && main && roop.el.parentNode !== main) main.append(roop.el);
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
