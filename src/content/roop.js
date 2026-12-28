/**
 * ==========================================================================
 *  RoOp, REFAIT POUR LE WEB (2 déc.)
 * --------------------------------------------------------------------------
 *  Avant : des commandes Discord (/value, /item…) rejouées par le serveur, et
 *  leurs embeds recopiés tels quels. Maintenant : UNE barre de recherche. On
 *  tape un item, un joueur ou « moi vs joueur », et RoOp ouvre une vraie fiche :
 *  chiffres, courbe, onglets, actions. Les données sont celles que l'extension
 *  a déjà (values Rolimon's, Roblox, API Neuronal de l'extension) : aucune
 *  commande n'est rejouée pour une fiche.
 *
 *  Gardé du serveur, et seulement là où rien d'autre ne le sait : les ventes et
 *  le prix en dollars d'un item (onglets de sa fiche), le top projected, les
 *  offsales, les derniers trades du réseau et Adurite (outils de l'accueil).
 *  Leurs cartes sont redessinées : pas d'emoji ni de markdown Discord.
 *  Retiré : /help, /crypto, /proof, /higherlower, la syntaxe « nom:valeur ».
 *  Ajouté, que Discord ne peut pas faire : « tu en as N », envoyer un trade,
 *  comparer avec moi, watchlist, favoris, présence en direct.
 *
 *  Script de contenu (pas un module) : expose `RoNoteRoop.create()`, que
 *  chat.js accroche dans le panneau Chat de Roblox.
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.RoNoteRoop) return;

  const fr = (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('fr');
  const L = (f, e, d) => fr ? f : globalThis.RoNoteDE?.(e, d) ?? e;   // d : l'allemand d'une phrase à variables
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const alive = () => { try { return !!B.runtime?.id; } catch { return false; } };
  const ask = (msg) => alive() ? B.runtime.sendMessage(msg).catch(() => null) : Promise.resolve(null);
  const safeUrl = (u) => /^(https:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/.test(String(u || '')) ? String(u) : '';
  const num = (n) => Number(n) || 0;

  /* ---------------------------- formats ---------------------------- */
  const big = (n) => {
    n = num(n);
    const a = Math.abs(n);
    const f = (x, s) => (x >= 100 ? Math.round(x) : x >= 10 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100) + s;
    return a >= 1e9 ? f(n / 1e9, 'B') : a >= 1e6 ? f(n / 1e6, 'M') : a >= 1e4 ? f(n / 1e3, 'k') : Math.round(n).toLocaleString(fr ? 'fr-FR' : 'en-US');
  };
  const full = (n) => Math.round(num(n)).toLocaleString(fr ? 'fr-FR' : 'en-US');
  const ms = (t) => (num(t) < 1e12 ? num(t) * 1000 : num(t));
  function ago(t) {
    const s = Math.max(0, (Date.now() - ms(t)) / 1000);
    const [n, u] = s < 3600 ? [Math.max(1, Math.round(s / 60)), 'min'] : s < 86400 ? [Math.round(s / 3600), 'h']
      : s < 86400 * 60 ? [Math.round(s / 86400), L('j', 'd')] : s < 86400 * 730 ? [Math.round(s / 2592000), L('mois', 'mo')] : [Math.round(s / 31536000), L('an', 'y')];
    return L(`il y a ${n} ${u}`, `${n}${u} ago`, `vor ${n} ${u}`);
  }
  const day = (t) => new Date(ms(t)).toLocaleDateString(fr ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  const age = (created) => {
    const d = Math.floor((Date.now() - ms(created)) / 864e5);
    return !(d >= 0) ? '' : d < 60 ? L(`${d} jours`, `${d} days`, `${d} Tage`) : d < 730 ? L(`${Math.round(d / 30)} mois`, `${Math.round(d / 30)} months`, `${Math.round(d / 30)} Monate`) : L(`${Math.floor(d / 365)} ans`, `${Math.floor(d / 365)} years`, `${Math.floor(d / 365)} Jahre`);
  };
  const PRESENCE = [[L('Hors ligne', 'Offline'), ''], [L('En ligne', 'Online'), 'on'], [L('En jeu', 'In game'), 'game'], ['Studio', 'studio']];

  /* ----------------------------- icônes ----------------------------- */
  const SVG = (d, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    star: '<path d="M11.5 2.3a.5.5 0 0 1 1 0l2.3 4.7a2 2 0 0 0 1.5 1.1l5.2.8a.5.5 0 0 1 .3.9l-3.8 3.7a2 2 0 0 0-.6 1.8l.9 5.2a.5.5 0 0 1-.8.6l-4.6-2.5a2 2 0 0 0-1.9 0l-4.6 2.5a.5.5 0 0 1-.8-.6l.9-5.2a2 2 0 0 0-.6-1.8L1.7 9.8a.5.5 0 0 1 .3-.9l5.2-.8a2 2 0 0 0 1.5-1.1z"/>',
    ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    swap: '<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
    send: '<path d="M14.5 21.7a.5.5 0 0 0 .9 0L22 3.5a.5.5 0 0 0-.6-.6L3.3 9.5a.5.5 0 0 0 0 .9l7.6 3.1a2 2 0 0 1 1.1 1.1z"/><path d="m21.9 2.1-10.9 10.9"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m19 9-5 5-4-4-3 3"/>',
    tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/>',
    coin: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8M12 18V6"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>'
  };

  /* ------------------------------ style ------------------------------ */
  const CSS = `
    :host{all:initial;display:block;color:inherit;font:13px/1.45 "Builder Sans","Gotham SSm",system-ui,sans-serif}
    *{box-sizing:border-box}
    [hidden]{display:none!important}
    button{font:inherit;color:inherit;cursor:var(--rn-hand, pointer)}
    a{color:inherit}
    .pane{position:absolute;inset:48px 0 0 0;display:flex;flex-direction:column;background:var(--bg,#191b1d);z-index:5;
      --ln:color-mix(in srgb,currentColor 11%,transparent);--sf:color-mix(in srgb,currentColor 5%,transparent);--sf2:color-mix(in srgb,currentColor 9%,transparent);
      --mut:color-mix(in srgb,currentColor 58%,transparent);--ac:#3b82f6;--ac2:#93c5fd;--up:#22c55e;--down:#ef4444}
    .i{width:16px;height:16px;flex:none}
    .flip{transform:rotate(180deg);color:var(--mut)}
    /* en-tête */
    .hd{display:flex;align-items:center;gap:8px;padding:8px 10px 8px 12px}
    .av{width:26px;height:26px;border-radius:50%;overflow:hidden;flex:none;background:#0b0b0b}
    .av img{width:100%;height:100%;object-fit:cover;display:block}
    .hd b{flex:1;font-size:14px;font-weight:800;letter-spacing:-.01em}
    .ib{display:grid;place-items:center;width:30px;height:30px;border:0;border-radius:9px;background:none;color:var(--mut);transition:background .12s,color .12s}
    .ib:hover{background:var(--sf2);color:inherit}
    /* recherche */
    .sr{position:relative;padding:0 10px 10px}
    .box{display:flex;align-items:center;gap:8px;height:40px;padding:0 12px;border-radius:12px;border:1px solid var(--ln);background:var(--sf);color:var(--mut);
      transition:border-color .12s,box-shadow .12s}
    .box:focus-within{border-color:var(--ac);box-shadow:0 0 0 3px color-mix(in srgb,var(--ac) 22%,transparent)}
    .box input{flex:1;min-width:0;height:100%;border:0;outline:0;background:none;color:CanvasText;color:inherit;font:inherit;font-size:13.5px}
    .box:focus-within .i{color:var(--ac)}
    .dd{position:absolute;left:10px;right:10px;top:46px;z-index:3;max-height:330px;overflow-y:auto;scrollbar-width:thin;padding:5px;border-radius:12px;
      border:1px solid var(--ln);background:var(--bg,#191b1d);box-shadow:0 14px 40px rgba(0,0,0,.45);display:grid;gap:1px}
    .dd-h{font-size:10px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--mut);padding:6px 8px 2px}
    .op{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:10px;align-items:center;padding:5px 8px;border:0;border-radius:9px;background:none;text-align:left}
    .op[aria-selected="true"],.op:hover{background:color-mix(in srgb,var(--ac) 16%,transparent)}
    .op b{font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
    .op small{color:var(--mut);font-size:11px}
    .op em{font-style:normal;font-size:11.5px;font-weight:700;color:var(--mut)}
    .th{width:34px;height:34px;border-radius:9px;background:var(--sf2);object-fit:contain;display:grid;place-items:center;color:var(--mut);overflow:hidden}
    .th.r{border-radius:50%}
    .hint{padding:10px;color:var(--mut);font-size:12px}
    /* corps */
    .body{flex:1;overflow-y:auto;scrollbar-width:thin;overscroll-behavior:contain;padding:2px 12px 14px;display:flex;flex-direction:column;gap:12px}
    .sec{display:grid;gap:7px}
    .sec-h{display:flex;align-items:center;justify-content:space-between;font-size:10.5px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--mut)}
    .card{border:1px solid var(--ln);border-radius:14px;background:var(--sf);padding:12px}
    /* accueil */
    .me{display:flex;align-items:center;gap:10px;width:100%;padding:10px;border:1px solid var(--ln);border-radius:14px;background:var(--sf);text-align:left;transition:border-color .12s}
    .me:hover{border-color:color-mix(in srgb,var(--ac) 55%,transparent)}
    .me .th{width:40px;height:40px}
    .me span{flex:1;min-width:0}.me b{display:block;font-weight:750}.me small{color:var(--mut);font-size:11.5px}
    .tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
    .tile{display:grid;grid-template-columns:30px minmax(0,1fr);gap:1px 9px;align-items:center;padding:9px;border:1px solid var(--ln);border-radius:12px;background:var(--sf);text-align:left;transition:border-color .12s,background .12s}
    .tile:hover{border-color:color-mix(in srgb,var(--ac) 55%,transparent);background:color-mix(in srgb,var(--ac) 8%,transparent)}
    .tile i{grid-row:span 2;display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:color-mix(in srgb,var(--ac) 16%,transparent);color:var(--ac2)}
    .tile b{font-weight:700;font-size:12.5px}.tile small{color:var(--mut);font-size:11px;line-height:1.25}
    .rec{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
    .rc{flex:none;display:grid;justify-items:center;gap:4px;width:66px;padding:7px 4px;border:1px solid var(--ln);border-radius:12px;background:var(--sf);font-size:10.5px;font-weight:600}
    .rc:hover{border-color:color-mix(in srgb,var(--ac) 55%,transparent)}
    .rc span{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tip-ex{color:var(--mut);font-size:11.5px;line-height:1.5}
    .tip-ex code{font:600 11px ui-monospace,Consolas,monospace;padding:1px 5px;border-radius:5px;background:var(--sf2);color:inherit}
    /* fiche */
    .hero{display:grid;grid-template-columns:76px minmax(0,1fr);gap:12px;align-items:center}
    .hero .th{width:76px;height:76px;border-radius:16px;background:radial-gradient(circle at 50% 35%,var(--sf2),transparent 70%)}
    .hero .th.r{border-radius:50%;background:var(--sf2)}
    .ttl{font-size:16px;font-weight:800;letter-spacing:-.01em;line-height:1.2;overflow-wrap:anywhere}
    .sub{color:var(--mut);font-size:12px;margin-top:2px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px}
    .pills{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
    .pill{font-size:10.5px;font-weight:750;padding:2px 7px;border-radius:99px;background:var(--sf2);color:var(--mut)}
    .pill.ac{background:color-mix(in srgb,var(--ac) 18%,transparent);color:var(--ac2)}
    .pill.warn{background:color-mix(in srgb,#f59e0b 18%,transparent);color:#fbbf24}
    .pill.up{background:color-mix(in srgb,var(--up) 16%,transparent);color:#4ade80}
    .pill.down{background:color-mix(in srgb,var(--down) 16%,transparent);color:#f87171}
    .dot{width:8px;height:8px;border-radius:50%;background:var(--mut);display:inline-block}
    .dot.on{background:#22c55e}.dot.game{background:#3b82f6}.dot.studio{background:#f97316}
    .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(72px,1fr));gap:6px}
    .st{padding:8px 9px;border-radius:11px;background:var(--sf);border:1px solid var(--ln);min-width:0}
    .st small{display:block;font-size:10px;font-weight:750;letter-spacing:.04em;text-transform:uppercase;color:var(--mut)}
    .st b{display:block;font-size:14.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
    .dem{letter-spacing:1px;color:var(--ac2)}.dem i{font-style:normal;opacity:.25}
    .acts{display:flex;flex-wrap:wrap;gap:6px}
    .bt{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:10px;border:1px solid var(--ln);background:var(--sf);
      font-weight:700;font-size:12px;text-decoration:none;transition:border-color .12s,background .12s,transform .1s}
    .bt:hover{border-color:color-mix(in srgb,var(--ac) 55%,transparent)}
    .bt:active{transform:scale(.97)}
    .bt.go{background:var(--ac);border-color:transparent;color:#fff}
    .bt.go:hover{background:#2f74e6}
    .bt.done{color:#4ade80}
    .bt .i{width:14px;height:14px}
    /* courbe */
    .ch{position:relative}
    .ch svg{display:block;width:100%;height:120px;overflow:visible}
    .ch-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}
    .lg{display:flex;gap:10px;font-size:11px;color:var(--mut)}.lg i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:4px;vertical-align:0}
    .per{display:flex;gap:2px;padding:2px;border-radius:8px;background:var(--sf2)}
    .per button{border:0;background:none;padding:2px 7px;border-radius:6px;font-size:10.5px;font-weight:750;color:var(--mut)}
    .per button[aria-pressed="true"]{background:var(--bg,#191b1d);color:inherit}
    .tp{position:absolute;top:0;pointer-events:none;transform:translateX(-50%);padding:4px 7px;border-radius:7px;background:var(--bg,#191b1d);border:1px solid var(--ln);
      font-size:11px;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.35)}
    .tp b{font-variant-numeric:tabular-nums}
    /* onglets */
    .tabs{display:flex;gap:2px;padding:3px;border-radius:11px;background:var(--sf2)}
    .tabs button{flex:1;border:0;background:none;padding:6px 4px;border-radius:8px;font-size:11.5px;font-weight:700;color:var(--mut);white-space:nowrap;transition:background .12s,color .12s}
    .tabs button[aria-selected="true"]{background:var(--bg,#191b1d);color:inherit;box-shadow:0 1px 3px rgba(0,0,0,.25)}
    .list{display:grid;gap:2px}
    .ln{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;padding:7px 8px;border-radius:10px;border:0;background:none;text-align:left;text-decoration:none}
    a.ln:hover,button.ln:hover{background:var(--sf2)}
    .ln b{font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ln small{display:block;color:var(--mut);font-size:11px}
    .ln .v{font-weight:800;font-variant-numeric:tabular-nums;text-align:right}
    .rk{width:22px;text-align:center;font-weight:800;color:var(--mut);font-size:11.5px}
    .grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
    .it{position:relative;display:grid;justify-items:center;gap:3px;padding:7px 4px 6px;border-radius:11px;border:1px solid var(--ln);background:var(--sf);font-size:10.5px;text-align:center;min-width:0}
    .it:hover{border-color:color-mix(in srgb,var(--ac) 55%,transparent)}
    .it img,.it .ph{width:44px;height:44px;object-fit:contain}
    .it span{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}
    .it b{font-size:11px;font-variant-numeric:tabular-nums}
    .it em{position:absolute;top:4px;right:5px;font-style:normal;font-size:9.5px;font-weight:800;color:var(--ac2)}
    /* un trade */
    .tr{display:grid;gap:6px;padding:9px;border-radius:12px;border:1px solid var(--ln);background:var(--sf)}
    .tr-h{display:flex;justify-content:space-between;gap:8px;font-size:11px;color:var(--mut)}
    .tr-h b{color:inherit;font-weight:700}
    .tr-s{display:grid;grid-template-columns:1fr auto 1fr;gap:6px;align-items:center}
    .side{display:flex;flex-wrap:wrap;gap:3px;min-width:0}
    .side img,.side .ph{width:28px;height:28px;border-radius:7px;background:var(--sf2);object-fit:contain}
    .side .more{font-size:10px;font-weight:800;color:var(--mut);align-self:center}
    .side .q{position:relative;display:inline-flex}
    .side .q b{position:absolute;right:-3px;bottom:-3px;padding:2px 3px;border-radius:5px;font-size:9px;font-weight:800;line-height:1;color:#fff;background:#7c3aed;box-shadow:0 0 0 1.5px var(--bg,#1b1530)}
    .tr-v{display:flex;justify-content:space-between;font-size:11.5px;font-weight:750;font-variant-numeric:tabular-nums}
    .tr-v .up{color:#4ade80}.tr-v .down{color:#f87171}
    /* comparaison */
    .vs{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;text-align:center}
    .vs .th{width:56px;height:56px;margin:0 auto 4px}
    .vs b{display:block;font-weight:750;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .vs-x{font-weight:900;color:var(--mut);font-size:12px}
    .bar{display:grid;gap:4px}
    .bar-h{display:flex;justify-content:space-between;font-size:11.5px;font-variant-numeric:tabular-nums}
    .bar-h small{color:var(--mut);font-weight:700;text-transform:uppercase;font-size:10px;letter-spacing:.05em}
    .bar-t{display:flex;height:7px;border-radius:99px;overflow:hidden;background:var(--sf2)}
    .bar-t i{display:block;height:100%}
    /* cartes du serveur, redessinées */
    .sv{display:grid;gap:8px}
    .sv-t{font-weight:800;font-size:13.5px}
    .sv-d{white-space:pre-line;color:color-mix(in srgb,currentColor 85%,transparent)}
    .sv-f{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}
    .sv-f>div{min-width:0}.sv-f>.w{grid-column:1/-1}
    .sv-f small{display:block;font-size:10px;font-weight:750;letter-spacing:.04em;text-transform:uppercase;color:var(--mut)}
    .sv-f span{white-space:pre-line;overflow-wrap:anywhere}
    .sv img{max-width:100%;border-radius:10px;display:block}
    .sv-ft{font-size:11px;color:var(--mut)}
    code{font:600 11.5px ui-monospace,Consolas,monospace}
    /* états */
    .note{padding:10px 12px;border-radius:11px;background:var(--sf);border:1px solid var(--ln);color:var(--mut);font-size:12px}
    .note a{color:var(--ac2)}
    .sk{border-radius:10px;background:linear-gradient(90deg,var(--sf) 25%,var(--sf2) 50%,var(--sf) 75%);background-size:200% 100%;animation:sk 1.2s infinite}
    @keyframes sk{to{background-position:-200% 0}}
    .fade{animation:fd .18s ease-out}
    @keyframes fd{from{opacity:0;transform:translateY(4px)}}
    @media (prefers-reduced-motion:reduce){.sk,.fade{animation:none}}`;

  const AVATAR = (() => { try { return `<img alt="" src="${esc(B.runtime.getURL('assets/roop.webp'))}">`; } catch { return ''; } })();
  const RECENT_KEY = 'roopViews';
  const sk = (h, w = '100%') => `<div class="sk" style="height:${h}px;width:${w}"></div>`;
  const note = (html) => `<div class="note">${html}</div>`;
  const img = (u, cls = 'th', alt = '') => safeUrl(u) ? `<img class="${cls}" alt="${esc(alt)}" src="${esc(u)}" loading="lazy">` : `<span class="${cls}">${SVG(I.box)}</span>`;
  const dem = (d) => d == null || d < 0 ? '–' : `<span class="dem">${'●'.repeat(Math.min(5, d + 1))}<i>${'●'.repeat(Math.max(0, 4 - d))}</i></span>`;
  const itemUrl = (v) => v.bundleId ? `https://www.roblox.com/bundles/${v.bundleId}` : `https://www.roblox.com/catalog/${v.assetId}`;
  const userUrl = (id) => `https://www.roblox.com/users/${id}/profile`;
  const link = (href, inner, cls = 'bt') => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;

  /** Ce qu'une réponse Neuronal refusée veut dire, en une phrase. */
  const lockNote = (r) => r?.off ? note(esc(L('Le réseau Neuronal est éteint : active-le dans les réglages de RoNote.', 'The Neuronal network is off: turn it on in RoNote settings.')))
    : r?.locked ? note(esc(L('Réservé aux membres premium de Neuronal.', 'For Neuronal premium members.')) + ' <a href="https://discord.gg/neuronal" target="_blank" rel="noopener noreferrer">' + esc(L('Voir les accès', 'See access')) + '</a>')
    : r?.limited || r?.busy ? note(esc(L('Trop de demandes d’un coup : réessaie dans une minute.', 'Too many requests at once: try again in a minute.')))
    : note(esc(L('Indisponible pour le moment.', 'Unavailable right now.')));

  /* ------------------------------ courbe ------------------------------ */
  /**
   * `pts` : [{ t, a, b }] (a = value, b = RAP). Une courbe pleine pour a, une ligne pour b ; le survol
   * lit la valeur la plus proche. Dessinée en SVG, dans un repère 0–100 × 0–40 étiré à la largeur.
   */
  function chartHtml(pts, id) {
    if (!pts || pts.length < 2) return note(esc(L('Pas assez d’historique pour une courbe.', 'Not enough history for a chart.')));
    const all = pts.flatMap(p => [p.a, p.b]).filter(v => v > 0);
    const lo = Math.min(...all) * 0.97, hi = Math.max(...all) * 1.02 || 1;
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1;
    const x = (t) => ((t - t0) / (t1 - t0 || 1)) * 100, y = (v) => 40 - ((v - lo) / (hi - lo || 1)) * 40;
    const line = (k) => pts.filter(p => p[k] > 0).map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(2)} ${y(p[k]).toFixed(2)}`).join('');
    const a = line('a'), b = line('b');
    const area = a ? `${a}L100 40L${x(pts.find(p => p.a > 0)?.t || t0).toFixed(2)} 40Z` : '';
    return `<div class="ch" data-ch="${id}"><svg viewBox="0 0 100 40" preserveAspectRatio="none">
      <defs><linearGradient id="g${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3b82f6" stop-opacity=".35"/><stop offset="1" stop-color="#3b82f6" stop-opacity="0"/></linearGradient></defs>
      ${area ? `<path d="${area}" fill="url(#g${id})"/>` : ''}
      ${b ? `<path d="${b}" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1.2" vector-effect="non-scaling-stroke" stroke-dasharray="3 3"/>` : ''}
      ${a ? `<path d="${a}" fill="none" stroke="#3b82f6" stroke-width="2" vector-effect="non-scaling-stroke"/>` : ''}
      <line class="cur" x1="0" x2="0" y1="0" y2="40" stroke="currentColor" stroke-opacity=".35" vector-effect="non-scaling-stroke" visibility="hidden"/>
    </svg><div class="tp" hidden></div></div>`;
  }
  const PERIODS = [['1M', 30], ['3M', 90], ['1A', 365], [L('Tout', 'All'), 0]];
  const cut = (pts, days) => days ? pts.filter(p => p.t >= Date.now() - days * 864e5) : pts;

  /* ----------------------------- le panneau ----------------------------- */
  function create({ onClose } = {}) {
    const host = document.createElement('div');
    host.dataset.rn = 'roop-pane';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>${CSS}</style><div class="pane" role="dialog" aria-label="RoOp">
      <div class="hd"><button class="ib" type="button" data-back hidden title="${esc(L('Retour', 'Back'))}">${SVG(I.back)}</button>
        <span class="av">${AVATAR}</span><b>RoOp</b>
        <button class="ib" type="button" data-close title="${esc(L('Fermer', 'Close'))}">${SVG(I.close)}</button></div>
      <div class="sr"><label class="box">${SVG(I.search)}<input type="text" maxlength="60" autocomplete="off" spellcheck="false"
        placeholder="${esc(L('Un item, un joueur, ou « vs joueur »', 'An item, a player, or “vs player”'))}" aria-label="${esc(L('Rechercher', 'Search'))}"></label>
        <div class="dd" role="listbox" hidden></div></div>
      <div class="body" aria-live="polite"></div></div>`;
    const pane = root.querySelector('.pane'), body = root.querySelector('.body'), input = root.querySelector('input'), dd = root.querySelector('.dd');
    const backBtn = root.querySelector('[data-back]');

    let me = null;            // { id, name }
    let stack = [];           // les vues ouvertes, la dernière affichée
    let token = 0;            // une vue remplacée ignore les réponses qui arrivent après
    let opts = [], sel = 0, typing = 0, qSeq = 0;
    let commands = null;      // les commandes du serveur, lues une fois au premier besoin
    const charts = new Map(); // id → points affichés (survol)

    const view = () => stack[stack.length - 1] || { kind: 'home' };
    function go(v, replace = false) {
      if (replace) stack[stack.length - 1] = v; else stack.push(v);
      if (stack.length > 20) stack = stack.slice(-20);
      render();
    }
    function render() {
      const v = view(), my = ++token;
      charts.clear();
      backBtn.hidden = !stack.length;
      body.scrollTop = 0;
      const live = () => my === token;
      ({ home, item, player, compare, server })[v.kind]?.(v, live);
    }
    const put = (html) => { body.innerHTML = html; };
    const slot = (name, html) => { const el = body.querySelector(`[data-slot="${name}"]`); if (el) el.innerHTML = html; return el; };

    async function myself() {
      if (me) return me;
      const st = (await B.storage?.local?.get('state').catch(() => ({})))?.state;
      if (st?.userId) me = { id: Number(st.userId), name: st.userName || '' };
      return me;
    }
    async function remember(entry) {
      const got = (await B.storage?.local?.get(RECENT_KEY).catch(() => ({})))?.[RECENT_KEY] || [];
      const key = (e) => `${e.kind}:${e.id}:${e.bundleId || 0}`;
      const next = [entry, ...got.filter(e => key(e) !== key(entry))].slice(0, 10);
      B.storage?.local?.set({ [RECENT_KEY]: next }).catch(() => {});
    }

    /* ---------------------------- accueil ---------------------------- */
    const TOOLS = [
      ['projected top', I.chart, L('Top projected', 'Top projected'), L('Les items les plus gonflés en ce moment', 'The most inflated items right now')],
      ['offsales', I.tag, 'Offsales', L('Les items qui sortent de la vente', 'Items going off sale')],
      ['lasttrades', I.swap, L('Derniers trades', 'Latest trades'), L('Vus à l’instant par le réseau', 'Just seen by the network')],
      ['adurite', I.coin, 'Adurite', L('Les dernières ventes en dollars', 'The latest dollar sales')]
    ];
    async function home(_v, live) {
      const [m, rec] = await Promise.all([myself(), B.storage?.local?.get(RECENT_KEY).catch(() => ({}))]);
      if (!live()) return;
      const recent = rec?.[RECENT_KEY] || [];
      put(`<div class="fade sec">
          ${m ? `<button class="me" type="button" data-player="${m.id}"><span class="th r" data-me-av>${SVG(I.user)}</span>
            <span><b>${esc(m.name || L('Mon compte', 'My account'))}</b><small>${esc(L('Ma fiche : value, inventaire, trades', 'My card: value, inventory, trades'))}</small></span>${SVG(I.back, 'flip')}</button>` : ''}
        </div>
        ${recent.length ? `<div class="sec fade"><div class="sec-h">${esc(L('Récents', 'Recent'))}</div><div class="rec">${recent.map(e =>
          `<button class="rc" type="button" ${e.kind === 'player' ? `data-player="${e.id}"` : `data-item="${e.assetId || 0}" data-bundle="${e.bundleId || 0}"`} title="${esc(e.name)}">
            ${img(e.thumb, e.kind === 'player' ? 'th r' : 'th', '')}<span>${esc(e.name)}</span></button>`).join('')}</div></div>` : ''}
        <div class="sec fade"><div class="sec-h">${esc(L('Outils du réseau', 'Network tools'))}</div><div class="tiles">${TOOLS.map(([cmd, ic, t, s]) =>
          `<button class="tile" type="button" data-run="/${esc(cmd)}"><i>${SVG(ic)}</i><b>${esc(t)}</b><small>${esc(s)}</small></button>`).join('')}</div></div>
        <div class="sec fade"><div class="tip-ex">${L(
          'Essaie <code>Dominus</code>, <code>Roblox</code>, <code>vs Roblox</code> pour te comparer, ou <code>bob vs alice</code>.',
          'Try <code>Dominus</code>, <code>Roblox</code>, <code>vs Roblox</code> to compare with you, or <code>bob vs alice</code>.')}</div></div>`);
      if (m) {
        const r = await ask({ type: 'ronote:headshot', userId: m.id });
        const el = body.querySelector('[data-me-av]');
        if (live() && el && safeUrl(r?.url)) el.outerHTML = img(r.url, 'th r');
      }
    }

    /* ------------------------------ item ------------------------------ */
    async function item(v, live) {
      const ids = { assetId: num(v.assetId), bundleId: num(v.bundleId) };
      const kind = ids.bundleId ? 'bundle' : 'asset', id = ids.bundleId || ids.assetId;
      put(`<div class="fade sec"><div class="hero">${img(v.thumb, 'th', v.name)}<div><div class="ttl">${esc(v.name || '…')}</div>
          <div class="sub" data-slot="sub">${v.acronym ? esc(v.acronym) : ''}</div><div class="pills" data-slot="pills"></div></div></div>
        <div class="stats" data-slot="stats">${[0, 1, 2, 3].map(() => sk(46)).join('')}</div>
        <div class="acts" data-slot="acts"></div></div>
        <div class="sec card fade" data-slot="chart">${sk(140)}</div>
        <div class="sec fade"><div class="tabs" role="tablist">${[['sell', L('Revendeurs', 'Resellers')], ['net', L('Réseau', 'Network')],
          ['sales', L('Ventes', 'Sales')], ['usd', L('Prix $', 'USD')]].map(([k, t], i) =>
          `<button type="button" role="tab" data-tab="${k}" aria-selected="${!i}">${esc(t)}</button>`).join('')}</div><div data-slot="tab">${sk(120)}</div></div>`);
      const [page, search, owned] = await Promise.all([
        ask({ type: 'ronote:item-page', ...ids }),
        v.thumb && v.name ? null : ask({ type: 'ronote:catalog-search', ids: [ids] }),
        B.storage?.local?.get('portfolioReport').catch(() => ({}))
      ]);
      if (!live()) return;
      const found = search?.items?.[0];
      if (found) {
        Object.assign(v, { name: found.name, acronym: found.acronym, thumb: found.thumb });
        body.querySelector('.hero').outerHTML = `<div class="hero">${img(v.thumb, 'th', v.name)}<div><div class="ttl">${esc(v.name)}</div>
          <div class="sub" data-slot="sub">${esc(v.acronym || '')}</div><div class="pills" data-slot="pills"></div></div></div>`;
      }
      remember({ kind: 'item', id, assetId: ids.assetId, bundleId: ids.bundleId, name: v.name, thumb: v.thumb });
      const mine = (owned?.portfolioReport?.items || []).filter(i => (kind === 'bundle' ? i.kind === 'bundle' && num(i.id) === id : i.kind !== 'bundle' && num(i.id) === id))
        .reduce((s, i) => s + (num(i.count) || 1), 0);
      const known = page?.known;
      const trend = String(page?.trend ?? '');
      slot('pills', [
        known && page.projected ? `<span class="pill warn">Projected</span>` : '',
        known && page.rare ? `<span class="pill ac">${esc(L('Rare', 'Rare'))}</span>` : '',
        /up|rais|1|2/i.test(trend) && trend !== '-1' ? `<span class="pill up">${esc(L('En hausse', 'Rising'))}</span>` : /down|low|-1/i.test(trend) ? `<span class="pill down">${esc(L('En baisse', 'Falling'))}</span>` : '',
        mine ? `<span class="pill ac">${esc(mine > 1 ? L(`Tu en as ${mine}`, `You own ${mine}`, `Du hast ${mine}`) : L('Tu l’as', 'You own it'))}</span>` : ''
      ].join(''));
      const stat = (k, val, title = '') => `<div class="st"${title ? ` title="${esc(title)}"` : ''}><small>${esc(k)}</small><b>${val}</b></div>`;
      const drawStats = (best) => slot('stats', page?.off ? note(esc(L('Les values Rolimon’s sont éteintes dans les réglages.', 'Rolimon’s values are off in settings.')))
        : [stat('Value', known && page.value ? big(page.value) : '–', known && page.value ? full(page.value) : ''),
          stat('RAP', known && page.rap ? big(page.rap) : '–', known ? full(page.rap) : ''),
          stat(L('Best price', 'Best price'), best ? big(best) : best === 0 ? '–' : sk(16, '60%'), best ? full(best) : ''),
          stat(L('Demande', 'Demand'), known ? dem(page.demand) : '–')].join(''));
      drawStats(null);
      slot('acts', `<button class="bt" type="button" data-wl>${SVG(I.star)}${esc(L('Watchlist', 'Watchlist'))}</button>
        ${link(itemUrl(ids), `${SVG(I.ext)}Roblox`)}${safeUrl(page?.roliUrl) ? link(page.roliUrl, `${SVG(I.ext)}Rolimon’s`) : ''}`);
      body.querySelector('[data-wl]')?.addEventListener('click', async (e) => {
        const b = e.currentTarget;
        const r = await ask({ type: 'ronote:wl-set', item: { id, kind, name: v.name } });
        b.classList.toggle('done', !!r?.ok);
        b.innerHTML = r?.ok ? `${SVG(I.check)}${esc(L('Dans la watchlist', 'On watchlist'))}`
          : r?.error === 'locked' ? esc(L(`${r.max} items sans premium`, `${r.max} items without premium`, `${r.max} Items ohne Premium`)) : esc(L('Impossible', 'Failed'));
      });

      // Le marché (revendeurs, best price) et l'historique partent ensemble.
      const market = ask({ type: 'ronote:item-market', id, kind, assetId: ids.assetId, projected: !!page?.projected });
      const history = page?.roliId ? ask({ type: 'ronote:item-history', itemId: page.roliId }) : Promise.resolve(null);
      const tabs = {
        sell: async () => {
          const r = await market;
          if (r?.error) return note(esc(r.error === 'busy' ? L('Roblox limite les requêtes : réessaie dans un instant.', 'Roblox is rate limiting: try again shortly.') : L('Revendeurs injoignables.', 'Resellers unreachable.')));
          const est = r?.estimate > 0 ? `<div class="note">${esc(L('Prix réel estimé (projected) : ', 'Estimated real price (projected): '))}<b>${big(r.estimate)}</b></div>` : '';
          return est + ((r?.resellers || []).length ? `<div class="list">${r.resellers.map((s, i) =>
            link(itemUrl(ids), `<span class="rk">${i + 1}</span><span><b>${esc(s.name || L('Vendeur', 'Seller'))}</b><small>${s.serial ? '#' + s.serial : L('sans série', 'no serial')}</small></span><span class="v">${full(s.price)}</span>`, 'ln')).join('')}</div>`
            : note(esc(L('Personne ne le revend en ce moment.', 'Nobody is reselling it right now.'))));
        },
        net: async () => {
          if (kind === 'bundle' && !ids.assetId) return note(esc(L('Le réseau suit les items, pas les bundles.', 'The network tracks items, not bundles.')));
          const r = await ask({ type: 'ronote:neuronal', kind: 'item', id: ids.assetId });
          const d = r?.data;
          if (!d) return lockNote(r);
          if (!d.known) return note(esc(L('Le réseau Neuronal n’a pas encore vu cet item.', 'The Neuronal network hasn’t seen this item yet.')));
          return `<div class="stats">${[[L('Trades', 'Trades'), big(d.trades)], [L('Détenteurs', 'Owners'), big(d.holders)], [L('Exemplaires', 'Copies'), big(d.copies)],
            ['', '']].filter(x => x[0]).map(([k, val]) => `<div class="st"><small>${esc(k)}</small><b>${val}</b></div>`).join('')}</div>
            ${(d.top_holders || []).length ? `<div class="sec-h" style="margin-top:6px">${esc(L('Plus gros détenteurs', 'Top owners'))}</div><div class="list">${d.top_holders.map((h, i) =>
              `<button class="ln" type="button" data-player="${num(h.id)}"><span class="rk">${i + 1}</span><span><b>${esc(h.name || '#' + h.id)}</b></span><span class="v">×${num(h.n)}</span></button>`).join('')}</div>` : ''}
            ${(d.recent || []).length ? `<div class="sec-h" style="margin-top:6px">${esc(L('Derniers trades', 'Latest trades'))}</div>${d.recent.map(t => tradeHtml({ ...t, partner: null })).join('')}` : ''}`;
        },
        sales: () => serverInline('sales', v.name),
        usd: () => serverInline('dollars', v.name)
      };
      openTab(tabs, 'sell', live);
      market.then(r => { if (live()) drawStats(r?.best ?? 0); });
      const h = await history;
      if (!live()) return;
      const hs = h?.history;
      const pts = hs?.t ? hs.t.map((t, i) => ({ t, a: hs.v[i], b: hs.r[i] })) : null;
      chartSlot(pts, 'item', page?.projected);
    }

    /** Une carte « courbe » : légende, périodes, survol. */
    function chartSlot(pts, id) {
      const el = body.querySelector('[data-slot="chart"]');
      if (!el) return;
      if (!pts) { el.remove(); return; }
      let days = 90;
      const draw = () => {
        const shown = cut(pts, days);
        const use = shown.length >= 2 ? shown : pts;
        charts.set(id, use);
        el.innerHTML = `<div class="ch-h"><span class="lg"><span><i style="background:#3b82f6"></i>Value</span><span><i style="background:currentColor;opacity:.45"></i>RAP</span></span>
          <span class="per">${PERIODS.map(([k, d]) => `<button type="button" data-per="${d}" aria-pressed="${d === days}">${esc(k)}</button>`).join('')}</span></div>${chartHtml(use, id)}`;
      };
      el.onclick = (e) => { const b = e.target.closest('[data-per]'); if (b) { days = Number(b.dataset.per); draw(); } };
      draw();
    }

    async function openTab(tabs, first, live) {
      const run = async (k) => {
        for (const b of body.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === k));
        slot('tab', sk(120));
        const html = await tabs[k]();
        if (live() && body.querySelector(`[data-tab="${k}"]`)?.getAttribute('aria-selected') === 'true') slot('tab', `<div class="fade">${html}</div>`);
      };
      body.querySelector('.tabs')?.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) run(b.dataset.tab); });
      run(first);
    }

    /** Un trade du réseau : deux côtés en vignettes, les values du jour, la date. */
    function tradeHtml(t, from = null) {
      // Plusieurs exemplaires : « ×N » sur la vignette (Neuronal donne `n` ; des doublons répétés sont regroupés).
      const grouped = (list) => {
        const m = new Map();
        for (const x of list || []) {
          const k = x.id ? 'i' + x.id : 'n' + x.name, g = m.get(k), n = Math.max(1, Number(x.n) || 1);
          if (g) g.n += n; else m.set(k, { ...x, n });
        }
        return [...m.values()];
      };
      const side = (list, more) => `<div class="side">${grouped(list).map(x => `<span class="q">${safeUrl(x.thumb)
        ? `<img alt="${esc(x.name)}" title="${esc(x.name)}${x.n > 1 ? ' ×' + x.n : ''} · ${big(x.value)}" src="${esc(x.thumb)}" loading="lazy">`
        : `<span class="ph" title="${esc(x.name)}${x.n > 1 ? ' ×' + x.n : ''}"></span>`}${x.n > 1 ? `<b>×${x.n}</b>` : ''}</span>`).join('')}${more ? `<span class="more">+${more}</span>` : ''}</div>`;
      // Vu depuis un joueur : « avec X ». Vu depuis un item : les deux joueurs.
      const nm = (u) => `<b>${esc(u?.name || '#' + (u?.id || '?'))}</b>`;
      const who = t.partner || (from ? (t.a?.id === from ? t.b : t.a) : null);
      const gain = num(t.got) - num(t.gave);
      return `<div class="tr"><div class="tr-h"><span>${who ? `${esc(L('avec', 'with'))} ${nm(who)}` : `${nm(t.a)} ⇄ ${nm(t.b)}`}</span><span>${esc(ago(t.at))}</span></div>
        <div class="tr-s">${side(t.gave_items, t.gave_more)}${SVG(I.swap)}${side(t.got_items, t.got_more)}</div>
        <div class="tr-v"><span>${big(t.gave)}${t.gave_robux ? ' + R$' + big(t.gave_robux) : ''}</span><span class="${gain >= 0 ? 'up' : 'down'}">${gain >= 0 ? '+' : ''}${big(gain)}</span><span>${big(t.got)}${t.got_robux ? ' + R$' + big(t.got_robux) : ''}</span></div></div>`;
    }

    /* ------------------------------ joueur ------------------------------ */
    async function player(v, live) {
      const id = num(v.id);
      put(`<div class="fade sec"><div class="hero"><span class="th r" data-slot="av">${SVG(I.user)}</span><div><div class="ttl" data-slot="ttl">${esc(v.displayName || v.name || '…')}</div>
          <div class="sub" data-slot="sub">${v.name ? '@' + esc(v.name) : ''}</div><div class="pills" data-slot="pills"></div></div></div>
        <div class="stats" data-slot="stats">${[0, 1, 2, 3].map(() => sk(46)).join('')}</div>
        <div class="acts" data-slot="acts"></div></div>
        <div class="sec card fade" data-slot="chart">${sk(140)}</div>
        <div class="sec fade"><div class="tabs" role="tablist">${[['inv', L('Inventaire', 'Inventory')], ['trades', L('Trades', 'Trades')], ['partners', L('Partenaires', 'Partners')]].map(([k, t], i) =>
          `<button type="button" role="tab" data-tab="${k}" aria-selected="${!i}">${esc(t)}</button>`).join('')}</div><div data-slot="tab">${sk(120)}</div></div>`);
      const [p, pres, head, m] = await Promise.all([
        ask({ type: 'ronote:player', userId: id, name: v.name, displayName: v.displayName }),
        ask({ type: 'ronote:presence', userIds: [id] }),
        v.thumb ? { url: v.thumb } : ask({ type: 'ronote:headshot', userId: id }),
        myself()
      ]);
      if (!live()) return;
      const prof = p?.profile || {}, roli = p?.roli || null;
      const name = prof.name || v.name || roli?.name || '#' + id, display = prof.displayName || v.displayName || name;
      const thumb = safeUrl(head?.url) ? head.url : '';
      remember({ kind: 'player', id, name, thumb });
      if (thumb) slot('av', '').outerHTML = img(thumb, 'th r', name);
      slot('ttl', esc(display));
      const pr = PRESENCE[num(pres?.[id])] || PRESENCE[0];
      slot('sub', `@${esc(name)} · <span class="dot ${pr[1]}"></span>${esc(pr[0])}${prof.created ? ' · ' + esc(L('compte de ', 'account ')) + esc(age(prof.created)) : ''}`);
      slot('pills', [
        prof.verified ? `<span class="pill ac">${esc(L('Vérifié', 'Verified'))}</span>` : '',
        prof.banned || roli?.terminated ? `<span class="pill down">${esc(L('Banni', 'Banned'))}</span>` : '',
        roli?.private ? `<span class="pill warn">${esc(L('Inventaire privé', 'Private inventory'))}</span>` : '',
        m?.id === id ? `<span class="pill ac">${esc(L('C’est toi', 'That’s you'))}</span>` : ''
      ].join(''));
      const stat = (k, val, title = '') => `<div class="st"${title ? ` title="${esc(title)}"` : ''}><small>${esc(k)}</small><b>${val}</b></div>`;
      slot('stats', roli ? [stat('Value', big(roli.value), full(roli.value)), stat('RAP', big(roli.rap), full(roli.rap)),
        stat(L('Rang', 'Rank'), roli.rank ? '#' + full(roli.rank) : '–'), stat(L('Vu', 'Seen'), roli.lastOnline ? esc(ago(roli.lastOnline).replace(/^il y a /, '')) : '–')].join('')
        : note(esc(p?.rolimons === false ? L('Rolimon’s est éteint dans les réglages.', 'Rolimon’s is off in settings.') : L('Rolimon’s ne connaît pas ce joueur.', 'Rolimon’s doesn’t know this player.'))));
      slot('acts', `${m?.id !== id ? `<a class="bt go" href="https://www.roblox.com/users/${id}/trade" target="_blank" rel="noopener noreferrer">${SVG(I.send)}${esc(L('Envoyer un trade', 'Send a trade'))}</a>
          ${m ? `<button class="bt" type="button" data-cmp="${id}">${SVG(I.swap)}${esc(L('Comparer avec moi', 'Compare with me'))}</button>` : ''}
          <button class="bt" type="button" data-fav>${SVG(I.star)}${esc(L('Favori', 'Favorite'))}</button>` : ''}
        ${link(userUrl(id), `${SVG(I.ext)}Roblox`)}${link(`https://www.rolimons.com/player/${id}`, `${SVG(I.ext)}Rolimon’s`)}`);
      body.querySelector('[data-fav]')?.addEventListener('click', async (e) => {
        const b = e.currentTarget, r = await ask({ type: 'ronote:keep-user', key: 'favUsers', userId: id, on: true });
        b.classList.toggle('done', !!r?.settings);
        b.innerHTML = r?.settings ? `${SVG(I.check)}${esc(L('En favori', 'Favorited'))}` : esc(L('Impossible', 'Failed'));
      });

      const net = ask({ type: 'ronote:neuronal', kind: 'player', id });
      openTab({
        inv: async () => {
          const r = await ask({ type: 'ronote:player-faces', userId: id });
          const f = r?.faces;
          if (!f) return note(esc(r?.error || L('Inventaire injoignable.', 'Inventory unreachable.')));
          if (f.private) return note(esc(L('Inventaire privé.', 'Private inventory.')));
          if (!f.items.length) return note(esc(L('Aucun limited.', 'No limiteds.')));
          return `<div class="grid">${f.items.slice(0, 24).map(i =>
            `<button class="it" type="button" ${i.kind === 'bundle' ? `data-item="0" data-bundle="${num(i.id)}"` : `data-item="${num(i.id)}" data-bundle="0"`} title="${esc(i.name)} · ${full(i.value)}">
              ${i.count > 1 ? `<em>×${i.count}</em>` : ''}${safeUrl(i.thumb) ? `<img alt="" src="${esc(i.thumb)}" loading="lazy">` : '<span class="ph"></span>'}<span>${esc(i.name)}</span><b>${big(i.value)}</b></button>`).join('')}</div>
            ${f.items.length > 24 ? `<div class="tip-ex" style="margin-top:6px">${esc(L(`+${f.items.length - 24} autres items`, `+${f.items.length - 24} more items`, `+${f.items.length - 24} weitere Items`))}</div>` : ''}`;
        },
        trades: async () => {
          const r = await net, d = r?.data;
          if (!d) return lockNote(r);
          if (!d.known) return note(esc(L('Le réseau Neuronal n’a pas encore vu ce joueur trader.', 'The Neuronal network hasn’t seen this player trade yet.')));
          const s = d.stats || {};
          return `<div class="stats">${[[L('Trades', 'Trades'), big(d.trades)], [L('Gagnés', 'Won'), big(s.won)], [L('Perdus', 'Lost'), big(s.lost)],
            [L('Bilan', 'Net'), `<span style="color:${num(s.net) >= 0 ? '#4ade80' : '#f87171'}">${num(s.net) >= 0 ? '+' : ''}${big(s.net)}</span>`]].map(([k, val]) =>
            `<div class="st"><small>${esc(k)}</small><b>${val}</b></div>`).join('')}</div>
            <div class="sec" style="margin-top:8px">${(d.recent || []).map(t => tradeHtml(t, id)).join('') || note(esc(L('Aucun trade prouvé récent.', 'No recent proven trade.')))}</div>`;
        },
        partners: async () => {
          const r = await net, d = r?.data;
          if (!d) return lockNote(r);
          if (!(d.top || []).length) return note(esc(L('Aucun partenaire connu.', 'No known partner.')));
          return `<div class="list">${d.top.map((x, i) => `<button class="ln" type="button" data-player="${num(x.id)}"><span class="rk">${i + 1}</span>
            <span><b>${esc(x.name || '#' + x.id)}</b><small>${esc(x.live ? L('actif', 'active') : L('dernier trade ', 'last trade ') + ago(x.last))}</small></span><span class="v">×${num(x.n)}</span></button>`).join('')}</div>`;
        }
      }, 'inv', live);
      const h = await ask({ type: 'ronote:player-history', userId: id });
      if (!live()) return;
      chartSlot(Array.isArray(h?.points) ? h.points.map(x => ({ t: x.at, a: x.value, b: x.rap })) : null, 'player');
    }

    /* --------------------------- comparaison --------------------------- */
    async function compare(v, live) {
      put(`<div class="fade sec card">${sk(90)}</div><div class="fade sec">${sk(160)}</div>`);
      const load = async (u) => {
        const [p, head] = await Promise.all([ask({ type: 'ronote:player', userId: u.id }), ask({ type: 'ronote:headshot', userId: u.id })]);
        return { ...u, name: p?.profile?.name || u.name, roli: p?.roli || null, thumb: head?.url || '' };
      };
      const [a, b] = await Promise.all([load(v.a), load(v.b)]);
      if (!live()) return;
      const col = (u) => `<button class="ln" type="button" data-player="${u.id}" style="display:block;text-align:center">${img(u.thumb, 'th r', u.name)}<b>${esc(u.name)}</b>
        <small>${u.roli ? (u.roli.rank ? '#' + full(u.roli.rank) : '') : esc(L('inconnu de Rolimon’s', 'unknown to Rolimon’s'))}</small></button>`;
      const bar = (k, x, y) => {
        const tot = (x + y) || 1, d = x - y;
        return `<div class="bar"><div class="bar-h"><b>${big(x)}</b><small>${esc(k)}</small><b>${big(y)}</b></div>
          <div class="bar-t"><i style="width:${(100 * x / tot).toFixed(1)}%;background:#3b82f6"></i><i style="width:${(100 * y / tot).toFixed(1)}%;background:#f97316"></i></div>
          <div class="tip-ex" style="text-align:center">${d === 0 ? esc(L('égalité', 'even')) : esc(`${d > 0 ? a.name : b.name} ${L('a', 'has')} ${big(Math.abs(d))} ${L('de plus', 'more')}`)}</div></div>`;
      };
      put(`<div class="fade card sec"><div class="vs">${col(a)}<span class="vs-x">VS</span>${col(b)}</div></div>
        ${a.roli && b.roli ? `<div class="fade card sec">${bar('Value', num(a.roli.value), num(b.roli.value))}${bar('RAP', num(a.roli.rap), num(b.roli.rap))}</div>`
          : note(esc(L('Rolimon’s ne connaît pas l’un des deux joueurs : pas de comparaison chiffrée.', 'Rolimon’s doesn’t know one of the players: no numbers to compare.')))}
        <div class="acts fade">${me && (me.id === a.id || me.id === b.id) ? `<a class="bt go" href="https://www.roblox.com/users/${me.id === a.id ? b.id : a.id}/trade" target="_blank" rel="noopener noreferrer">${SVG(I.send)}${esc(L('Envoyer un trade', 'Send a trade'))}</a>` : ''}</div>`);
    }

    /* ------------------------- outils du serveur ------------------------- */
    /** Les cartes d'une commande du serveur, redessinées : titre, texte, chiffres en grille, images. Rien de Discord. */
    const plain = (s) => esc(String(s || '')
      .replace(/<a?:\w+:\d+>/g, '').replace(/<[@#][!&]?\d+>/g, '')
      .replace(/<t:(\d+)(?::[a-zA-Z])?>/g, (_m, t) => day(Number(t)))
      .replace(/^-# /gm, '').replace(/^#{1,3} /gm, '')
      .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1').replace(/__([^_]+)__/g, '$1').replace(/`([^`]+)`/g, '$1')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu, '').replace(/[ \t]{2,}/g, ' ').trim());
    function serverCards(messages) {
      const out = [];
      for (const m of messages || []) {
        if (m.content && plain(m.content)) out.push(`<div class="card sv"><div class="sv-d">${plain(m.content)}</div></div>`);
        for (const e of m.embeds || []) {
          out.push(`<div class="card sv">${e.title ? `<div class="sv-t">${plain(e.title)}</div>` : ''}${e.description ? `<div class="sv-d">${plain(e.description)}</div>` : ''}
            ${(e.fields || []).length ? `<div class="sv-f">${e.fields.map(f => `<div class="${f.inline ? '' : 'w'}"><small>${plain(f.name)}</small><span>${plain(f.value)}</span></div>`).join('')}</div>` : ''}
            ${safeUrl(e.image?.url) ? `<img alt="" src="${esc(e.image.url)}" loading="lazy">` : ''}${e.footer?.text ? `<div class="sv-ft">${plain(e.footer.text)}</div>` : ''}</div>`);
        }
        for (const u of (m.images || []).filter(safeUrl)) out.push(`<div class="card sv"><img alt="" src="${esc(u)}" loading="lazy"></div>`);
        const links = (m.buttons || []).filter(x => /^https:\/\//.test(x.url) && !/discord\.(gg|com)/.test(x.url));
        if (links.length) out.push(`<div class="acts">${links.map(x => link(x.url, `${SVG(I.ext)}${esc(x.label || L('Lien', 'Link'))}`)).join('')}</div>`);
      }
      return out.join('') || note(esc(L('Rien à montrer.', 'Nothing to show.')));
    }
    async function runServer(text) {
      const r = await ask({ type: 'ronote:roop', text });
      if (r?.data?.messages) return serverCards(r.data.messages);
      if (r?.data?.error) return note(esc(r.data.error.startsWith('missing:') ? L('Il manque : ', 'Missing: ') + r.data.error.slice(8) : L('La commande a échoué.', 'The command failed.')));
      return lockNote(r);
    }
    /** Une commande du serveur avec l'item en premier paramètre (ventes, prix en dollars), dans un onglet de sa fiche. */
    async function serverInline(cmd, name) {
      if (!commands) commands = (await ask({ type: 'ronote:roop' }))?.data?.commands || [];
      const c = commands.find(x => x.name === cmd);
      if (!c) return note(esc(L('Pas disponible pour le moment.', 'Not available right now.')));
      const p = c.params?.[0];
      return runServer(`/${cmd}${p ? ` ${p.name}:"${String(name).replace(/"/g, '')}"` : ''}`);
    }
    async function server(v, live) {
      const tool = TOOLS.find(([c]) => v.text === '/' + c);
      put(`<div class="sec fade"><div class="sec-h">${esc(tool ? tool[2] : v.text)}</div><div data-slot="sv">${sk(80)}${sk(80)}</div></div>`);
      const html = await runServer(v.text);
      if (live()) slot('sv', `<div class="sec fade">${html}</div>`);
    }

    /* ---------------------------- recherche ---------------------------- */
    const VS = /^(.*?)\s*\b(?:vs|contre|versus)\b\s*(.+)$/i;
    async function suggest(q) {
      const my = ++qSeq;
      q = q.trim();
      if (q.length < 2 || q.startsWith('/')) { opts = []; return paintDd(); }
      const m = VS.exec(q);
      const user = (s) => /^@?[A-Za-z0-9_]{3,40}$/.test(s.trim()) ? ask({ type: 'ronote:search-user', query: s.trim() }) : null;
      if (m) {
        const [a, b] = await Promise.all([m[1] ? user(m[1]) : myself().then(x => x ? { id: x.id, name: x.name } : null), user(m[2])]);
        if (my !== qSeq) return;
        opts = a?.id && b?.id ? [{ kind: 'compare', a: { id: a.id, name: a.name }, b: { id: b.id, name: b.name }, thumb: b.thumb }] : [];
        return paintDd(L('Joueur introuvable (pseudo exact)', 'Player not found (exact username)'));
      }
      const [items, u] = await Promise.all([ask({ type: 'ronote:catalog-search', query: q }), user(q)]);
      if (my !== qSeq) return;
      opts = [
        ...(u?.id ? [{ kind: 'player', id: u.id, name: u.name, displayName: u.displayName, thumb: u.thumb }] : []),
        ...(items?.items || []).slice(0, 6).map(i => ({ kind: 'item', assetId: i.assetId, bundleId: i.bundleId, name: i.name, acronym: i.acronym, thumb: i.thumb, value: i.value, projected: i.projected }))
      ];
      paintDd(items && items.ready === false ? L('Values Rolimon’s pas encore chargées…', 'Rolimon’s values not loaded yet…') : L('Aucun résultat', 'No result'));
    }
    function paintDd(empty = '') {
      sel = Math.min(sel, Math.max(0, opts.length - 1));
      const q = input.value.trim();
      dd.hidden = !q || q.startsWith('/') || (!opts.length && !empty);
      if (dd.hidden) return;
      let lastKind = '';
      dd.innerHTML = opts.length ? opts.map((o, i) => {
        const head = o.kind !== lastKind ? `<div class="dd-h">${esc(o.kind === 'item' ? L('Items', 'Items') : o.kind === 'player' ? L('Joueur', 'Player') : L('Comparer', 'Compare'))}</div>` : '';
        lastKind = o.kind;
        const label = o.kind === 'compare' ? `${esc(o.a.name)} <small>vs</small> ${esc(o.b.name)}` : esc(o.kind === 'player' ? (o.displayName || o.name) : o.name);
        const sub = o.kind === 'player' ? '@' + esc(o.name) : o.kind === 'item' ? esc(o.acronym || '') + (o.projected ? ' · projected' : '') : '';
        return `${head}<button class="op" type="button" role="option" aria-selected="${i === sel}" data-o="${i}">${img(o.thumb, o.kind === 'item' ? 'th' : 'th r')}
          <span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span>${o.kind === 'item' && o.value ? `<em>${big(o.value)}</em>` : ''}</button>`;
      }).join('') : `<div class="hint">${esc(empty)}</div>`;
    }
    function choose(o) {
      if (!o) return;
      dd.hidden = true;
      input.value = '';
      opts = [];
      input.blur();
      go(o.kind === 'compare' ? { kind: 'compare', a: o.a, b: o.b } : o.kind === 'player'
        ? { kind: 'player', id: o.id, name: o.name, displayName: o.displayName, thumb: o.thumb }
        : { kind: 'item', assetId: o.assetId, bundleId: o.bundleId, name: o.name, acronym: o.acronym, thumb: o.thumb });
    }
    function submit() {
      const q = input.value.trim();
      if (q.startsWith('/') && q.length > 1) { input.value = ''; dd.hidden = true; return go({ kind: 'server', text: q.slice(0, 300) }); }
      if (opts[sel]) return choose(opts[sel]);
      clearTimeout(typing);
      suggest(q).then(() => opts[0] && choose(opts[0]));
    }

    /* ----------------------------- câblage ----------------------------- */
    input.addEventListener('input', () => { sel = 0; clearTimeout(typing); typing = setTimeout(() => suggest(input.value), 160); });
    input.addEventListener('focus', () => { if (opts.length) paintDd(); });
    input.addEventListener('blur', () => setTimeout(() => { if (!pane.matches(':focus-within')) dd.hidden = true; }, 150));
    dd.addEventListener('mousedown', (e) => e.preventDefault());   // le clic ne fait pas perdre le focus avant de choisir
    pane.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t || t.closest('.tabs') || t.dataset.per != null) return;
      if ('close' in t.dataset) onClose?.();
      else if ('back' in t.dataset) { stack.pop(); render(); }
      else if (t.dataset.o != null) choose(opts[Number(t.dataset.o)]);
      else if (t.dataset.player) go({ kind: 'player', id: Number(t.dataset.player) });
      else if (t.dataset.item != null) go({ kind: 'item', assetId: Number(t.dataset.item), bundleId: Number(t.dataset.bundle) || 0 });
      else if (t.dataset.cmp && me) go({ kind: 'compare', a: { id: me.id, name: me.name }, b: { id: Number(t.dataset.cmp), name: '' } });
      else if (t.dataset.run) go({ kind: 'server', text: t.dataset.run });
    });
    pane.addEventListener('keydown', (e) => {
      e.stopPropagation();                                   // les raccourcis de Roblox ne voient pas la frappe
      if (e.key === 'Escape') { if (!dd.hidden) dd.hidden = true; else if (stack.length) { stack.pop(); render(); } else onClose?.(); return; }
      if (e.target !== input) return;
      if (!dd.hidden && opts.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : opts.length - 1)) % opts.length; paintDd();
      } else if (e.key === 'Enter') { e.preventDefault(); submit(); }
    });
    for (const k of ['keyup', 'keypress']) pane.addEventListener(k, e => e.stopPropagation());
    // Survol d'une courbe : la valeur et la date du point le plus proche.
    pane.addEventListener('pointermove', (e) => {
      const ch = e.target.closest?.('[data-ch]');
      for (const other of pane.querySelectorAll('[data-ch]')) if (other !== ch) { other.querySelector('.tp').hidden = true; other.querySelector('.cur')?.setAttribute('visibility', 'hidden'); }
      if (!ch) return;
      const pts = charts.get(ch.dataset.ch);
      if (!pts) return;
      const box = ch.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
      const t = pts[0].t + f * (pts[pts.length - 1].t - pts[0].t);
      const p = pts.reduce((best, q) => Math.abs(q.t - t) < Math.abs(best.t - t) ? q : best, pts[0]);
      const fx = (p.t - pts[0].t) / ((pts[pts.length - 1].t - pts[0].t) || 1);
      const cur = ch.querySelector('.cur');
      cur.setAttribute('x1', (fx * 100).toFixed(2)); cur.setAttribute('x2', (fx * 100).toFixed(2)); cur.setAttribute('visibility', 'visible');
      const tp = ch.querySelector('.tp');
      tp.hidden = false;
      tp.style.left = Math.min(box.width - 60, Math.max(60, fx * box.width)) + 'px';
      tp.innerHTML = `${esc(day(p.t))} · <b>${p.a ? big(p.a) : '–'}</b>${p.b ? ` · RAP <b>${big(p.b)}</b>` : ''}`;
    });
    pane.addEventListener('pointerleave', () => { for (const ch of pane.querySelectorAll('[data-ch]')) { ch.querySelector('.tp').hidden = true; ch.querySelector('.cur')?.setAttribute('visibility', 'hidden'); } });

    render();
    return {
      el: host,
      setBg(c) { pane.style.setProperty('--bg', c); },
      /** Ouvre RoOp ; un texte arrive de la recherche d'amis (« /commande » ou un nom). */
      open(text = '') {
        if (text) { input.value = text; if (text.startsWith('/')) submit(); else { sel = 0; suggest(text); } }
        setTimeout(() => input.focus(), 0);
      }
    };
  }

  globalThis.RoNoteRoop = { create };
})();
