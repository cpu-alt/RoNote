/**
 * LA PAGE « TRANSACTIONS » DE ROBLOX, JOUR PAR JOUR (28 déc.)
 *
 * Roblox écrit une ligne par vente. Ici, un jour après l'autre, une ligne par item, les limiteds un peu plus gros. Le titre
 * et le solde de Roblox restent ; son tableau est caché, à un clic (« Page de Roblox ») pour tout le reste.
 * La lecture et son quota sont au service worker (background/transactions.js). Script classique, comme item-sell.js.
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnTransactions) return;
  globalThis.__rnTransactions = true;

  const lang = (document.documentElement.lang || navigator.language || '').toLowerCase().slice(0, 2);
  const fr = lang === 'fr', locale = fr ? 'fr-FR' : lang === 'de' && globalThis.RoNoteDE ? 'de-DE' : 'en-US';
  const L = (f, e, d) => fr ? f : globalThis.RoNoteDE?.(e, d) ?? e;
  const n = (v) => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(v);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const PAGE = '#transactions-web-app .user-transactions-container', FOLD = 8;
  const onPage = () => /^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/transactions\/?$/i.test(location.pathname);
  const ask = (msg) => B.runtime.sendMessage(msg).catch(() => null);

  let enabled = false, host = null, root = null, kind = 'Sale', data = null, busy = false, retry = null, timer = null, turn = 0;
  const thumbs = {}, open = new Set();

  const CSS = `:host{display:block;max-width:970px;margin:4px 0 48px;color:inherit;font:16px/1.4 "Builder Sans","Gotham SSm",system-ui,sans-serif;font-variant-numeric:tabular-nums;--g:color-mix(in srgb,#17b26a 80%,currentColor);--o:color-mix(in srgb,#ef7d00 75%,currentColor);--l:color-mix(in srgb,currentColor 12%,transparent)}
    *{box-sizing:border-box} header{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin:0 0 20px} header p{flex:1 1 260px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;margin:0;min-height:40px} small{font-size:15px;opacity:.7} .o{color:var(--o);font-size:15px}
    .rb{display:inline-flex;align-items:center;gap:5px;white-space:nowrap} .rb svg{width:1em;height:1em;flex:none} .big{font-size:26px;font-weight:700}
    select{height:40px;padding:0 12px;border:1px solid color-mix(in srgb,currentColor 28%,transparent);border-radius:8px;background:transparent;color:inherit;font:inherit;font-weight:500;cursor:pointer} option{background:#1b1b1f;color:#fff}
    section{display:grid;grid-template-columns:210px minmax(0,1fr);gap:8px 24px;padding:18px 0;border-top:1px solid var(--l)} h2{margin:0;font-size:16px;font-weight:600;line-height:1.4} h2 span{display:block;padding:5px 0 3px} h2 span::first-letter{text-transform:uppercase} h2 .rb{font-size:20px;font-weight:700} h2 .up{color:var(--g)} h2 small{font-weight:400;font-size:14px}
    ul{margin:0;padding:0;list-style:none} li{display:flex;align-items:center;gap:12px;padding:4px 0} .i{flex:none;width:32px;height:32px;border-radius:8px;background:color-mix(in srgb,currentColor 8%,transparent) center/contain no-repeat} .n{flex:1;min-width:0;overflow-wrap:anywhere;font-weight:500} .n small{margin-left:8px;font-size:14px;font-weight:500} li a{color:inherit;text-decoration:none} li a:hover{text-decoration:underline;text-underline-offset:3px}
    li>.rb{font-weight:500} li.lim{padding:6px 0} li.lim .i{width:52px;height:52px} li.lim .n,li.lim>.rb{font-size:18px;font-weight:700}
    button{padding:6px 0;border:0;background:none;color:inherit;font:inherit;font-size:14px;font-weight:600;cursor:pointer} button:hover{text-decoration:underline;text-underline-offset:3px} :is(button,select,a):focus-visible{outline:2px solid #5f82ff;outline-offset:2px}
    footer{padding:18px 0;border-top:1px solid var(--l);font-size:15px} footer:empty{display:none} footer button{margin-left:12px} [hidden]{display:none!important}
    @media(max-width:700px){section{grid-template-columns:minmax(0,1fr)}}`;
  const COIN = '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M8 1.2 13.9 4.6v6.8L8 14.8 2.1 11.4V4.6Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M6.2 6.2h3.6v3.6H6.2Z" fill="currentColor"/></svg>';
  const rb = (v, cls = '', sign = '') => `<span class="rb ${cls}">${COIN}${sign}${n(Math.abs(v))}</span>`;

  function dayName(key) {
    const [y, m, d] = key.split('-').map(Number), at = new Date(y, m - 1, d), now = new Date();
    const ago = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - at) / 864e5);
    if (ago === 0) return L('Aujourd’hui', 'Today', 'Heute');
    if (ago === 1) return L('Hier', 'Yesterday', 'Gestern');
    return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', ...(y !== now.getFullYear() && { year: 'numeric' }) }).format(at);
  }
  const link = (i) => !i.id ? '' : i.type === 'Asset' ? `/catalog/${i.id}` : i.type === 'Bundle' ? `/bundles/${i.id}` : i.type === 'GamePass' ? `/game-pass/${i.id}` : '';

  function itemHtml(i) {
    const url = link(i), name = esc(i.name) || '?';
    return `<li class="${i.limited ? 'lim' : ''}"><span class="i" data-k="${esc(i.key)}"></span><span class="n">${url ? `<a href="${url}">${name}</a>` : name}${i.limited ? '<small>Limited</small>' : ''}${i.n > 1 ? `<small>×${n(i.n)}</small>` : ''}</span>${rb(i.sum)}</li>`;
  }
  function dayHtml(d) {
    const all = open.has(d.day) || d.items.length <= FOLD + 1, list = all ? d.items : d.items.slice(0, FOLD), rest = d.items.length - list.length;
    // Un jour lu à moitié n'a pas encore de total : un chiffre faux serait pire que rien.
    return `<section><h2><span>${esc(dayName(d.day))}</span>${d.partial ? `<small>${L('Lecture en cours', 'Still reading', 'Wird noch gelesen')}</small>` : rb(d.sum, d.sum > 0 ? 'up' : '', d.sum > 0 ? '+' : d.sum < 0 ? '−' : '')}</h2>
      <ul>${list.map(itemHtml).join('')}${rest > 0 ? `<li><button data-day="${d.day}">${L(`${rest} autres items`, `${rest} more items`, `${rest} weitere Items`)}</button></li>` : ''}</ul></section>`;
  }

  function draw() {
    const $ = (s) => root.querySelector(s), t = data?.totals, other = kind === 'Roblox';
    $('p').innerHTML = other || !t ? '' : `${rb(t.sum, 'big')}<small>${kind === 'Sale' ? L('reçus en 30 jours', 'received in 30 days', 'in 30 Tagen erhalten') : L('dépensés en 30 jours', 'spent in 30 days', 'in 30 Tagen ausgegeben')}</small>${t.pending ? `<span class="o">${L(`${n(t.pending)} en attente`, `${n(t.pending)} pending`, `${n(t.pending)} ausstehend`)}</span>` : ''}`;
    $('.days').innerHTML = other ? '' : (data?.days || []).map(dayHtml).join('');
    paint();
    $('footer').innerHTML = other ? '' : !data ? L('Lecture…', 'Loading…', 'Wird geladen…')
      : data.error ? `${L('Roblox n’a pas répondu.', 'Roblox didn’t answer.', 'Roblox hat nicht geantwortet.')}<button data-again>${L('Réessayer', 'Try again')}</button>`
        : data.end ? (data.days.length ? '' : kind === 'Sale' ? L('Aucune vente.', 'No sales.', 'Keine Verkäufe.') : L('Aucun achat.', 'No purchases.', 'Keine Käufe.'))
          : data.wait > 60 ? L('Roblox limite la lecture : la suite arrive dans quelques minutes.', 'Roblox limits how fast this can be read: the rest arrives in a few minutes.', 'Roblox begrenzt das Lesen: Der Rest kommt in ein paar Minuten.')
            : L('Lecture de la suite…', 'Loading more…', 'Mehr wird geladen…');
    fold();
  }
  const paint = () => { for (const el of root.querySelectorAll('[data-k]')) if (thumbs[el.dataset.k]) el.style.backgroundImage = `url("${thumbs[el.dataset.k]}")`; };
  async function images() {
    const k = kind, keys = [...new Set((data?.days || []).flatMap(d => d.items.map(i => i.key)))].filter(x => !(x in thumbs)).slice(0, 300);
    if (!keys.length) return;
    for (const x of keys) thumbs[x] = '';
    Object.assign(thumbs, await ask({ type: 'ronote:tx-thumbs', kind: k, keys }) || {});
    if (root) paint();
  }

  /** Une lecture. `turn` : le choix a changé entre-temps, la réponse n'est plus pour cette liste. */
  async function step(msg) {
    busy = true;
    const mine = ++turn, res = await ask({ type: 'ronote:tx', kind, ...msg });
    if (mine !== turn || !root) return;
    busy = false;
    data = res?.days ? res : { days: data?.days || [], totals: data?.totals, error: true };
    data.until = Date.now() + (data.wait || 0) * 1000;
    draw(); images();
    if (!msg.peek) pump();
  }
  /** La suite, seulement quand le bas de la liste approche et que l'onglet est regardé. */
  function pump() {
    clearTimeout(retry);
    if (!root || busy || kind === 'Roblox' || document.hidden || !data || data.error || data.end) return;
    if (data.read && root.querySelector('footer').getBoundingClientRect().top > innerHeight + 600) return;
    if (data.until > Date.now()) { retry = setTimeout(pump, data.until - Date.now() + 200); return; }
    step({ more: data.read });
  }
  async function start() { data = null; busy = false; clearTimeout(retry); draw(); if (kind === 'Roblox') { turn++; return; } await step({ peek: true }); if (data?.days && !data.error) step({}); }

  /** Le tableau de Roblox, caché sans le retirer : son application React le garde. */
  function fold(hide = kind !== 'Roblox') {
    for (const el of document.querySelectorAll(`${PAGE} > :not(:first-child):not([data-rn])`)) el.style.display = hide ? 'none' : '';
  }
  function remove() { if (!host) return; fold(false); clearTimeout(retry); turn++; host.remove(); host = root = data = null; busy = false; }

  function tick() {
    timer = null;
    try { if (!B.runtime?.id) throw 0; } catch { observer.disconnect(); remove(); return; }
    const page = enabled && onPage() && document.querySelector(PAGE);
    if (!page) { remove(); return; }
    if (host?.isConnected) { fold(); return; }
    remove();
    host = document.createElement('div'); host.dataset.rn = 'transactions';
    root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>${CSS}</style><header><p></p><select aria-label="${L('Type de transactions', 'Transaction type', 'Art der Transaktionen')}">
      <option value="Sale">${L('Ventes', 'Sales', 'Verkäufe')}</option><option value="Purchase">${L('Achats', 'Purchases', 'Käufe')}</option><option value="Roblox">${L('Page de Roblox', 'Roblox’s page', 'Roblox-Seite')}</option></select></header><div class="days"></div><footer role="status"></footer>`;
    root.querySelector('select').value = kind;
    root.querySelector('select').addEventListener('change', (e) => { kind = e.target.value; open.clear(); start(); });
    root.addEventListener('click', (e) => {
      const day = e.target.closest('[data-day]');
      if (day) { open.add(day.dataset.day); draw(); } else if (e.target.closest('[data-again]')) start();
    });
    // Sous le titre de Roblox, au-dessus de son tableau quand on le rouvre.
    page.firstElementChild?.after(host);
    start();
  }
  function schedule() { if (!timer) timer = setTimeout(tick, 100); }

  addEventListener('scroll', () => { if (host && !busy) pump(); }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (host) pump(); });
  const observer = new MutationObserver(schedule);
  const read = (s) => { enabled = s?.dayTransactions !== false; schedule(); };
  B.storage?.local?.get('settings').then(g => read(g?.settings)).catch(() => {});
  B.storage?.onChanged?.addListener((c, area) => { if (area === 'local' && c.settings) read(c.settings.newValue); });
  const opts = { childList: true, subtree: true };
  if (globalThis.RoNoteRoute) globalThis.RoNoteRoute.watch(observer, onPage, opts, schedule); else observer.observe(document.documentElement, opts);
})();
