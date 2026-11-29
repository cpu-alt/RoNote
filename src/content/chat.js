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
    body:has(#chat-container .react-chat-root>section>[aria-expanded="true"]) #wrap{padding-right:300px}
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
  const CSS = `
    :host{all:initial;display:block;color:inherit;font:13px/1.4 "Builder Sans","Gotham SSm",system-ui,sans-serif}
    *{box-sizing:border-box}
    .row{display:grid;grid-template-columns:32px minmax(0,1fr);gap:10px;align-items:center;width:100%;min-height:44px;
      padding:6px 12px;border:0;background:color-mix(in srgb,#3b82f6 12%,transparent);color:inherit;font:inherit;
      text-align:left;cursor:pointer}
    .row:hover{background:color-mix(in srgb,#3b82f6 20%,transparent)}
    .ic{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:#0b0b0b;color:#fff;overflow:hidden;flex:none}
    .ic img{width:100%;height:100%;object-fit:cover;display:block}
    .nm{font-weight:600;display:flex;align-items:center;gap:6px;white-space:nowrap}
    .tag{font-size:10px;font-weight:500;color:#93c5fd;border:1px solid color-mix(in srgb,#93c5fd 45%,transparent);border-radius:4px;padding:0 4px}
    .sub{font-size:12px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .pane{position:absolute;inset:48px 0 0 0;display:flex;flex-direction:column;background:var(--bg,#191b1d);z-index:5}
    .hd{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid color-mix(in srgb,currentColor 12%,transparent)}
    .ic.sm2{width:24px;height:24px}
    .hd b{font-weight:600}.hd small{opacity:.6;font-size:11px;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .x{border:0;background:none;color:inherit;font:inherit;font-size:16px;line-height:1;cursor:pointer;padding:2px 4px;opacity:.75}
    .x:hover{opacity:1}
    .log{flex:1;overflow-y:auto;scrollbar-width:thin;overscroll-behavior:contain;padding:8px 10px;display:flex;flex-direction:column;gap:6px}
    .me{align-self:flex-end;max-width:85%;background:#2563eb;color:#fff;padding:6px 10px;border-radius:10px 10px 2px 10px;word-break:break-word}
    .bot{align-self:stretch;word-break:break-word}
    .txt{padding:2px 0}
    .em{border-left:3px solid var(--c,#4b5563);background:color-mix(in srgb,currentColor 6%,transparent);padding:7px 9px;margin:3px 0;
      display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 8px}
    .em>*{grid-column:1}
    .em .th{grid-column:2;grid-row:1/span 3;width:44px;height:44px;object-fit:cover;border-radius:4px}
    .et{font-weight:600}.et a{color:inherit}
    .fs{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:4px 10px}
    .f{min-width:0}.f.w{grid-column:1/-1}.fn{font-size:11px;font-weight:600;opacity:.75}
    .ft{font-size:11px;opacity:.55}
    .im{width:100%;border-radius:4px;display:block}
    .btns{display:flex;flex-wrap:wrap;gap:6px}
    .bar{flex-wrap:nowrap;overflow:hidden}
    .chip{font:inherit;font-size:11px;color:inherit;text-decoration:none;background:none;cursor:pointer;
      border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:6px;padding:2px 8px}
    .chip:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
    .note{opacity:.75;font-size:12px}
    .wait{opacity:.6;font-size:12px}
    h3{font-size:14px;margin:2px 0}.sm{font-size:11px;opacity:.6}
    code{font-family:ui-monospace,Consolas,monospace;font-size:12px;background:color-mix(in srgb,currentColor 10%,transparent);padding:0 3px;border-radius:3px}
    a{color:#60a5fa}
    .emo{width:16px;height:16px;vertical-align:-3px}
    .ft2{padding:8px 10px;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent)}
    .hint{font-size:11px;opacity:.6;min-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:4px}
    input{width:100%;height:32px;border-radius:8px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);
      background:color-mix(in srgb,currentColor 5%,transparent);color:inherit;font:inherit;padding:0 10px;outline:none}
    input:focus{border-color:#3b82f6}`;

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
    return `<div class="bot">${m.content ? `<div class="txt">${md(m.content)}</div>` : ''}${(m.embeds || []).map(embedHtml).join('')}${
      (m.images || []).filter(safeUrl).map(u => `<img class="im" alt="" src="${esc(u)}">`).join('')}${
      (m.buttons || []).length ? `<div class="btns">${m.buttons.filter(b => /^https:\/\//.test(b.url)).map(b =>
        `<a class="chip" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">${esc(b.label || b.url)}</a>`).join('')}</div>` : ''}</div>`;
  }

  const ERR = {
    unknown: () => L('Commande inconnue. Tape /help pour la liste.', 'Unknown command. Type /help for the list.'),
    empty: () => L('Tape une commande, par exemple /value ton_pseudo.', 'Type a command, like /value your_name.'),
    too_many: () => L('Trop de mots pour cette commande.', 'Too many words for this command.'),
    bad_value: () => L('Une valeur ne convient pas (nombre attendu ?).', "One value doesn't fit (a number?)."),
    timeout: () => L('RoOp a mis trop de temps. Réessaie dans un instant.', 'RoOp took too long. Try again in a moment.'),
    failed: () => L('La commande a échoué côté serveur.', 'The command failed on the server.'),
    busy: () => L('Une commande tourne déjà, patiente.', 'A command is already running, hold on.'),
    limited: () => L('Trop de commandes d’un coup : attends une minute.', 'Too many commands at once: wait a minute.'),
    unavailable: () => L('RoOp n’est pas encore disponible sur Neuronal.', "RoOp isn't available on Neuronal yet."),
    network: () => L('Neuronal ne répond pas.', "Neuronal isn't answering.")
  };

  function lockedHtml(r) {
    const url = /^https:\/\//.test(r?.subscribeUrl || '') ? r.subscribeUrl : SUBSCRIBE;
    const why = r?.off ? L('Active la connexion à Neuronal dans les réglages de RoNote (carte Premium).', 'Turn on the Neuronal connection in RoNote settings (Premium card).')
      : r?.locked === 'link' || r?.locked === 'other_account' ? L('Vérifie ton compte Roblox dans la carte Premium des réglages.', 'Verify your Roblox account in the Premium card of the settings.')
      : r?.locked === 'subscribe' ? L('RoOp répond aux membres premium de Neuronal. Merci de ton intérêt !', 'RoOp answers Neuronal premium members. Thanks for your interest!')
      : L('Connecte RoNote premium (Réglages › Premium) pour parler à RoOp.', 'Connect RoNote premium (Settings › Premium) to talk to RoOp.');
    return `<div class="bot"><div class="note">${esc(why)}</div><div class="btns" style="margin-top:6px">
      <a class="chip" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(L('Voir les accès', 'See access'))}</a></div></div>`;
  }

  const BOT = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/></svg>';
  const AVATAR = (() => { try { return `<img alt="" src="${esc(B.runtime.getURL('assets/roop.webp'))}">`; } catch { return BOT; } })();   // la photo Discord de RoOp
  const mainSection = () => document.querySelector('#chat-container .react-chat-root>section');
  let paneOpen = false;      // RoOp ouvert : remis en place si Roblox redessine son panneau
  let rowHost = null, paneHost = null, pane = null, commands = null, running = false;
  const log = [];       // l'historique de l'onglet : { me } ou { html }

  function makeRow() {
    rowHost = document.createElement('div');
    rowHost.dataset.rn = 'roop-row';
    const root = rowHost.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>${CSS}</style><button class="row" type="button"><span class="ic">${AVATAR}</span><span style="min-width:0">
      <span class="nm">RoOp <span class="tag">Premium</span></span>
      <span class="sub">${esc(L('Tape /help pour toutes les commandes', 'Type /help for every command'))}</span></span></button>`;
    root.querySelector('.row').addEventListener('click', () => open());
  }

  function paint() {
    if (!pane) return;
    const box = pane.querySelector('.log');
    box.innerHTML = log.map(x => x.me ? `<div class="me">${esc(x.me)}</div>` : x.html).join('')
      + (running ? `<div class="wait">${esc(L('RoOp réfléchit…', 'RoOp is thinking…'))}</div>` : '');
    for (const img of box.querySelectorAll('img.emo')) img.onerror = () => img.remove();      // emoji de Discord bloqué par la politique de Roblox : décoratif
    box.scrollTop = box.scrollHeight;
  }

  async function open(text = '') {
    // Le panneau Chat lui-même : les fenêtres de conversation sont aussi des <section>, et viennent AVANT lui.
    const section = mainSection();
    if (!section) return;
    if (!paneHost) {
      paneHost = document.createElement('div');
      paneHost.dataset.rn = 'roop-pane';
      const root = paneHost.attachShadow({ mode: 'closed' });
      root.innerHTML = `<style>${CSS}</style><div class="pane">
        <div class="hd"><button class="x back" type="button" aria-label="${esc(L('Retour', 'Back'))}">←</button><span class="ic sm2">${AVATAR}</span><b>RoOp</b>
          <small>${esc(L('bot Neuronal, local à RoNote', 'Neuronal bot, local to RoNote'))}</small>
          <button class="x close" type="button" aria-label="${esc(L('Fermer', 'Close'))}">×</button></div>
        <div class="log" aria-live="polite"></div>
        <div class="ft2"><div class="hint"></div><div class="btns bar" style="margin-bottom:6px">${['/help', '/value ', '/fair ', '/inventory ', '/trades '].map(c =>
          `<button class="chip" type="button" data-c="${c}">${c.trim()}</button>`).join('')}</div>
          <input type="text" maxlength="300" autocomplete="off" spellcheck="false" placeholder="/fair Dominus Empyreus 45k"></div></div>`;
      pane = root.querySelector('.pane');
      const input = root.querySelector('input');
      const close = () => { paneOpen = false; paneHost.remove(); };
      root.querySelector('.back').addEventListener('click', close);
      root.querySelector('.close').addEventListener('click', close);
      for (const b of root.querySelectorAll('[data-c]')) b.addEventListener('click', () => { input.value = b.dataset.c; hint(input.value); input.focus(); });
      input.addEventListener('input', () => hint(input.value));
      input.addEventListener('keydown', (ev) => {
        ev.stopPropagation();                        // les raccourcis de Roblox ne voient pas la frappe
        if (ev.key === 'Enter' && input.value.trim() && !running) { send(input.value); input.value = ''; hint(''); }
        if (ev.key === 'Escape') close();
      });
      for (const k of ['keyup', 'keypress']) input.addEventListener(k, ev => ev.stopPropagation());
    }
    pane.style.setProperty('--bg', getComputedStyle(section).backgroundColor || '#191b1d');
    paneOpen = true;
    if (paneHost.parentNode !== section) section.append(paneHost);
    if (!commands) {
      const r = await ask({ type: 'ronote:roop' });
      if (r?.data?.commands) commands = r.data.commands;
      else if (!log.length) log.push({ html: r?.locked || r?.off ? lockedHtml(r) : `<div class="bot note">${esc((ERR[r?.unavailable ? 'unavailable' : 'network'])())}</div>` });
      if (commands && !log.length) log.push({ html: `<div class="bot note">${esc(L('Les mêmes commandes que sur Discord. Exemple : /value wars_choing', 'The same commands as on Discord. Example: /value wars_choing'))}</div>` });
    }
    paint();
    if (text) send(text);
    else pane.querySelector('input')?.focus();
  }

  function hint(v) {
    const el = pane?.querySelector('.hint');
    if (!el) return;
    const w = v.trim().replace(/^\//, '').toLowerCase();
    const c = w && (commands || []).filter(x => (w + ' ').startsWith(x.name + ' ') || x.name.startsWith(w))
      .sort((a, b) => b.name.length - a.name.length)[0];
    el.textContent = c ? `/${c.name} ${c.params.map(p => p.required ? p.name : `[${p.name}]`).join(' ')} · ${c.description}` : '';
  }

  async function send(text) {
    text = String(text).trim().slice(0, 300);
    if (!text) return;
    if (!text.startsWith('/')) text = '/' + text;
    log.push({ me: text });
    running = true; paint();
    const r = await ask({ type: 'ronote:roop', text });
    running = false;
    if (r?.data?.messages) {
      for (const m of r.data.messages) log.push({ html: messageHtml(m) });
      if (!r.data.messages.length) log.push({ html: `<div class="bot note">${esc(L('RoOp n’a rien répondu.', 'RoOp had nothing to say.'))}</div>` });
    } else if (r?.data?.error) {
      const u = r.data.usage;
      const msg = r.data.error.startsWith('missing:')
        ? L('Il manque : ', 'Missing: ') + r.data.error.slice(8).split(',').join(', ')
        : (ERR[r.data.error] || ERR.failed)();
      log.push({ html: `<div class="bot note">${esc(msg)}${u ? `<br><code>/${esc(u.name)} ${esc(u.params.join(' '))}</code>` : ''}</div>` });
    } else if (r?.locked || r?.off) {
      log.push({ html: lockedHtml(r) });
    } else {
      log.push({ html: `<div class="bot note">${esc((ERR[r?.busy ? 'busy' : r?.limited ? 'limited' : r?.unavailable ? 'unavailable' : 'network'])())}</div>` });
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
