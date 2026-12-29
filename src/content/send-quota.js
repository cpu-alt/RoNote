/**
 * ==========================================================================
 *  LE COMPTEUR D'ENVOIS SUR LES PAGES DE TRADE
 * --------------------------------------------------------------------------
 *  Roblox bloque l'envoi à 100 trades par fenêtre de 24 h, sans compteur.
 *  Une pastille dans le style des puces de Roblox, au bout du titre :
 *    - liste /trades : « Trades  58 / 100 » ;
 *    - page d'envoi (« Trade with … », ou « Your Inventory » sur l'écran de
 *      counter) : « 58 / 100 envois · 42 restants ».
 *  Au survol : ce qu'il reste et quand les 100 reviennent. Un point
 *  orange à 10 places, rouge à la limite (rien en temps normal).
 *
 *  Aucune requête : le service worker tient `state.sentAt` (noteSent, voir
 *  docs/technique.md) ; on le lit dans storage.local et on suit ses
 *  changements, donc la pastille bouge dès qu'un trade part. Shadow DOM
 *  fermé : le texte des titres, que RoNote relit, ne change pas.
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.RoNoteQuota) return;
  globalThis.RoNoteQuota = true;

  const LIMIT = 100, DAY = 864e5;             // même limite que SEND_LIMIT (common/state.js)
  const fr = (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('fr');
  const L = (f, e, d) => fr ? f : globalThis.RoNoteDE?.(e, d) ?? e;
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const COMPOSE = /^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/(?:users\/\d+\/trade|trades(?:\/\d+\/counter)?)\/?$/i;
  const LIST = /^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/trades\/?$/i;

  let st = null, timer = null, dead = false, host = null, shadow = null, short = false;

  const alive = () => {
    if (dead) return false;
    try { if (B.runtime?.id) return true; } catch { /* extension rechargée */ }
    dead = true; clearInterval(timer); host?.remove();
    return false;
  };
  const read = (s) => { st = s || null; draw(); };
  try {
    B.storage.local.get('state').then(g => read(g?.state)).catch(() => {});
    B.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.state && alive()) read(ch.state.newValue); });
  } catch { return; }

  function draw() {
    if (!shadow) return;
    const now = Date.now();
    // La fenêtre ouverte : même calcul que openWindow (common/send-window.js).
    let times = [];
    for (const t of Object.values(st?.sentAt?.[st?.userId] || {}).sort((a, b) => a - b)) {
      if (!times.length || t >= times[0] + DAY) times = [t]; else times.push(t);
    }
    times = times.length && now < times[0] + DAY ? times.slice(0, LIMIT) : [];
    const n = times.length, left = Math.max(0, LIMIT - n);
    const m = n ? Math.max(1, Math.round((times[0] + DAY - now) / 60e3)) : 0;
    const free = m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
    const tone = left === 0 ? '#ff5f66' : left <= 10 ? '#f5a524' : '';
    const tip = n ? L(`Trades envoyés sur 24 h : ${left} restants · les 100 reviennent dans ${free}`,
      `Trades sent in 24 h: ${left} left · all 100 come back in ${free}`, `Gesendete Trades in 24 Std.: ${left} übrig · alle 100 wieder frei in ${free}`)
      : L('Trades envoyés sur 24 h : Roblox en autorise 100', 'Trades sent in 24 h: Roblox allows 100', 'Gesendete Trades in 24 Std.: Roblox erlaubt 100');
    const tipAll = tip + L(' (contre-offres non comptées)', ' (counter offers not counted)', ' (Gegenangebote nicht gezählt)');
    const text = short ? `${n} / ${LIMIT}`
      : left ? L(`${n} / ${LIMIT} envois · ${left} restants`, `${n} / ${LIMIT} sent · ${left} left`, `${n} / ${LIMIT} gesendet · ${left} übrig`)
        : L(`Limite atteinte · ${free}`, `Limit reached · ${free}`, `Limit erreicht · ${free}`);
    // Comme les puces Received / Sent de la page : pilule, encre du titre voisin (clair ou sombre) sur un voile, police de Roblox.
    const html = `<style>
      :host{all:initial;color:inherit;display:inline-flex;vertical-align:middle;margin-left:12px}
      span{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 12px;border-radius:999px;white-space:nowrap;
        font-family:"Builder Sans","Gotham SSm",Arial,sans-serif;font-size:13px;font-weight:600;color:inherit;
        font-variant-numeric:tabular-nums;background:color-mix(in srgb,currentColor 12%,transparent)}
      i{width:7px;height:7px;border-radius:50%;background:${tone || 'transparent'}}
    </style><span title="${esc(tipAll)}">${tone ? '<i></i>' : ''}${esc(text)}</span>`;
    if (shadow._html !== html) shadow.innerHTML = shadow._html = html;
  }

  /** Où poser la pastille : le titre de la page d'envoi, sinon celui de la liste /trades. */
  function anchor() {
    if (COMPOSE.test(location.pathname) && [...document.querySelectorAll('.trade-inventory-panel')].some(e => e.offsetParent !== null)) {
      short = false;
      return globalThis.RoNoteDom?.composerTitle?.() || globalThis.RoNoteDom?.myInventoryHeading?.();
    }
    // Relevé le 7 déc. sur roblox.com/trades : div.trades-header > h1 « Trades » + div.trades-header-actions.
    short = true;
    return LIST.test(location.pathname) ? document.querySelector('.trades-header > h1') : null;
  }

  function tick() {
    if (!alive() || document.hidden) return;
    const at = anchor();
    if (!at) { host?.remove(); return; }
    if (!host) {
      host = document.createElement('span');
      host.setAttribute('data-ronote', 'send-quota');
      shadow = host.attachShadow({ mode: 'closed' });
    }
    if (host.parentElement !== at) at.append(host);
    draw();                                              // l'heure de la prochaine place avance
  }
  timer = setInterval(tick, 1500);
})();
