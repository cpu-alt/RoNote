/**
 * LA PAGE « TRANSACTIONS » DE ROBLOX, JOUR PAR JOUR (28 déc.)
 *
 * Roblox écrit une ligne par vente. Ici, un jour après l'autre, une ligne par item, les limiteds un peu plus gros. Tout ce
 * que sa page propose reste : le sommaire en premier, chaque type, la période. Son titre et son solde ne bougent pas ; son
 * tableau est caché, à un clic (« Page de Roblox ») pour les cas rares (achats en argent, signalements).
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

  let enabled = false, host = null, root = null, kind = 'Summary', frame = 'Month', data = null, totals = null, totalsBad = false, busy = false, retry = null, timer = null, turn = 0;
  const thumbs = {}, open = new Set();

  const KINDS = [
    ['Summary', L('Sommaire', 'Summary', 'Übersicht')], ['Sale', L('Ventes', 'Sales', 'Verkäufe')], ['Purchase', L('Achats', 'Purchases', 'Käufe')],
    ['TradeRobux', L('Trades', 'Trades', 'Trades')], ['CurrencyTransfer', L('Transferts', 'Transfers', 'Überweisungen')],
    ['GroupPayout', L('Versements de communautés', 'Community payouts', 'Community-Auszahlungen')], ['CreatorRewardsPayout', L('Récompenses de créateur', 'Creator rewards', 'Creator-Belohnungen')],
    ['PremiumStipend', L('Robux d’abonnement', 'Robux stipends', 'Abo-Robux')], ['CurrencyPurchase', L('Robux achetés', 'Robux bought', 'Gekaufte Robux')],
    ['PublishingAdvanceRebates', L('Remises de publication', 'Publishing advance rebates', 'Veröffentlichungsrabatte')], ['CsAdjustment', L('Ajustements de Roblox', 'Roblox adjustments', 'Roblox-Anpassungen')],
    ['Roblox', L('Page de Roblox', 'Roblox’s page', 'Roblox-Seite')]
  ];
  const FRAMES = [['Day', L('Dernier jour', 'Past day', 'Letzter Tag')], ['Week', L('7 derniers jours', 'Past 7 days', 'Letzte 7 Tage')], ['Month', L('30 derniers jours', 'Past 30 days', 'Letzte 30 Tage')], ['Year', L('Dernière année', 'Past year', 'Letztes Jahr')]];
  const nameOf = (k) => KINDS.find(x => x[0] === k)[1];
  // Les lignes du sommaire de Roblox : [type, champ]. Ce qu'il ajouterait un jour tombe dans « Autres », et le total reste juste.
  const IN = [['PremiumStipend', 'premiumStipendsTotal'], ['CurrencyPurchase', 'currencyPurchasesTotal'], ['Sale', 'salesTotal'], ['PublishingAdvanceRebates', 'publishingAdvanceRebatesTotal'], ['CreatorRewardsPayout', 'creatorRewardsPayoutsTotal'], ['GroupPayout', 'groupPayoutsTotal'], ['TradeRobux', 'tradeSystemEarningsTotal'], ['CurrencyTransfer', 'incomingRobuxTransferTotal'], ['CsAdjustment', 'csAdjustmentTotal']];
  const OUT = [['Purchase', 'purchasesTotal'], ['TradeRobux', 'tradeSystemCostsTotal'], ['CurrencyTransfer', 'outgoingRobuxTransferTotal'], ['CsAdjustment', 'csAdjustmentTotal']];

  const CSS = `:host{display:block;max-width:970px;margin:4px 0 48px;color:inherit;font:16px/1.4 "Builder Sans","Gotham SSm",system-ui,sans-serif;font-variant-numeric:tabular-nums;--g:color-mix(in srgb,#17b26a 80%,currentColor);--o:color-mix(in srgb,#ef7d00 75%,currentColor);--l:color-mix(in srgb,currentColor 12%,transparent)}
    *{box-sizing:border-box} header{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin:0 0 20px} header p{flex:1 1 200px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;margin:0;min-height:40px} small{font-size:15px;opacity:.7} .o{color:var(--o);font-size:15px}
    .rb{display:inline-flex;align-items:center;gap:5px;white-space:nowrap} .rb svg{width:1em;height:1em;flex:none} .big{font-size:26px;font-weight:700}
    select{height:40px;padding:0 12px;border:1px solid color-mix(in srgb,currentColor 28%,transparent);border-radius:8px;background:transparent;color:inherit;font:inherit;font-weight:500;cursor:pointer} option{background:#1b1b1f;color:#fff}
    section{display:grid;grid-template-columns:210px minmax(0,1fr);gap:8px 24px;padding:18px 0;border-top:1px solid var(--l)} h2{margin:0;font-size:16px;font-weight:600;line-height:1.4} h2 span{display:block;padding:5px 0 3px} h2 span::first-letter{text-transform:uppercase} h2 .rb{font-size:20px;font-weight:700} .up{color:var(--g)} h2 small{font-weight:400;font-size:14px}
    ul{margin:0;padding:0;list-style:none} li{display:flex;align-items:center;gap:12px;padding:4px 0} .i{flex:none;width:32px;height:32px;border-radius:8px;background:color-mix(in srgb,currentColor 8%,transparent) center/contain no-repeat} .n{flex:1;min-width:0;overflow-wrap:anywhere;font-weight:500} .n small{margin-left:8px;font-size:14px;font-weight:500} li a{color:inherit;text-decoration:none} li a:hover{text-decoration:underline;text-underline-offset:3px}
    li>.rb{font-weight:500} li.lim{padding:6px 0} li.lim .i{width:52px;height:52px} li.lim .n,li.lim>.rb{font-size:18px;font-weight:700}
    button{padding:6px 0;border:0;background:none;color:inherit;font:inherit;font-size:14px;font-weight:600;cursor:pointer} button:hover{text-decoration:underline;text-underline-offset:3px} :is(button,select,a):focus-visible{outline:2px solid #5f82ff;outline-offset:2px}
    .sum{display:grid;gap:28px;margin-bottom:8px} .sum h2{display:flex;justify-content:space-between;padding:0 0 10px;font-size:18px;font-weight:700} .sum .rb{font-size:inherit;font-weight:inherit} .sum li{padding:0;border-top:1px solid var(--l)} .sum li>button{display:flex;width:100%;min-height:46px;align-items:center;justify-content:space-between;gap:12px;padding:0;font-size:16px;font-weight:500;text-align:left} .sum .z{opacity:.55}
    .o.end{display:flex;justify-content:space-between;padding:12px 0;border-top:1px solid var(--l)} footer{padding:18px 0;border-top:1px solid var(--l);font-size:15px} footer:empty{display:none} footer button{margin-left:12px} [hidden]{display:none!important}
    @media(max-width:700px){header p:empty{display:none} section{grid-template-columns:minmax(0,1fr)}}`;
  const COIN = '<svg aria-hidden="true" viewBox="0 0 16 16"><path d="M8 1.2 13.9 4.6v6.8L8 14.8 2.1 11.4V4.6Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M6.2 6.2h3.6v3.6H6.2Z" fill="currentColor"/></svg>';
  const rb = (v, cls = '', sign = '') => `<span class="rb ${cls}">${COIN}${sign}${n(Math.abs(v))}</span>`;

  const signed = (v) => rb(v, v > 0 ? 'up' : '', v > 0 ? '+' : v < 0 ? '−' : '');

  function dayName(key) {
    const [y, m, d] = key.split('-').map(Number), at = new Date(y, m - 1, d), now = new Date();
    const ago = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - at) / 864e5);
    if (ago === 0) return L('Aujourd’hui', 'Today', 'Heute');
    if (ago === 1) return L('Hier', 'Yesterday', 'Gestern');
    return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', ...(y !== now.getFullYear() && { year: 'numeric' }) }).format(at);
  }
  const link = (i) => !i.id ? '' : i.type === 'User' ? `/users/${i.id}/profile` : i.type === 'Group' ? `/communities/${i.id}` : i.type === 'Asset' ? `/catalog/${i.id}` : i.type === 'Bundle' ? `/bundles/${i.id}` : i.type === 'GamePass' ? `/game-pass/${i.id}` : '';

  function itemHtml(i) {
    const url = link(i), name = esc(i.name || nameOf(kind)), both = kind !== 'Sale' && kind !== 'Purchase';
    return `<li class="${i.limited ? 'lim' : ''}">${i.type === 'Group' ? '' : `<span class="i" data-k="${esc(i.key)}"></span>`}<span class="n">${url ? `<a href="${url}">${name}</a>` : name}${i.limited ? '<small>Limited</small>' : ''}${i.n > 1 ? `<small>×${n(i.n)}</small>` : ''}</span>${both ? signed(i.sum) : rb(i.sum)}</li>`;
  }
  function dayHtml(d) {
    const all = open.has(d.day) || d.items.length <= FOLD + 1, list = all ? d.items : d.items.slice(0, FOLD), rest = d.items.length - list.length;
    // Un jour lu à moitié n'a pas encore de total : un chiffre faux serait pire que rien.
    return `<section><h2><span>${esc(dayName(d.day))}</span>${d.partial ? `<small>${L('Lecture en cours', 'Still reading', 'Wird noch gelesen')}</small>` : signed(d.sum)}</h2>
      <ul>${list.map(itemHtml).join('')}${rest > 0 ? `<li><button data-day="${d.day}">${L(`${rest} autres items`, `${rest} more items`, `${rest} weitere Items`)}</button></li>` : ''}</ul></section>`;
  }

  /** Le sommaire, ligne pour ligne comme celui de Roblox ; chaque ligne ouvre son détail. */
  function summaryHtml(t) {
    const val = ([, f], s) => { const v = Number(t[f]) || 0; return v * s > 0 ? v : 0; };
    const side = (title, list, sum, s) => {
      const rows = list.filter(x => x[1] !== 'csAdjustmentTotal' || s > 0 || val(x, s)).map(x => [x[0], val(x, s)]), other = sum - rows.reduce((a, x) => a + x[1], 0);
      return `<div><h2>${title}${signed(sum)}</h2><ul>${rows.map(([k, v]) => `<li><button data-kind="${k}" class="${v ? '' : 'z'}">${nameOf(k)}${rb(v)}</button></li>`).join('')}${other ? `<li><button data-kind="Roblox">${L('Autres', 'Other', 'Sonstiges')}${rb(other)}</button></li>` : ''}</ul></div>`;
    };
    return `<div class="sum">${side(L('Robux entrés', 'Incoming Robux', 'Eingegangene Robux'), IN, Number(t.incomingRobuxTotal) || 0, 1)}${side(L('Robux sortis', 'Outgoing Robux', 'Ausgegebene Robux'), OUT, Number(t.outgoingRobuxTotal) || 0, -1)}
      ${t.pendingRobuxTotal ? `<div class="o end"><span>${L('En attente', 'Pending', 'Ausstehend')}</span>${rb(t.pendingRobuxTotal)}</div>` : ''}</div>`;
  }
  /** Le total d'un type sur la période : ce qui est entré, ce qui est sorti. */
  function headHtml(t) {
    const get = (list) => Number(t[list.find(x => x[0] === kind)?.[1]]) || 0, a = Math.max(0, get(IN)), b = Math.min(0, get(OUT)), inn = IN.some(x => x[0] === kind);
    return `${a || (!b && inn) ? rb(a, 'big') + `<small>${L('reçus', 'received', 'erhalten')}</small>` : ''}${b || !inn ? rb(b, 'big') + `<small>${L('dépensés', 'spent', 'ausgegeben')}</small>` : ''}${kind === 'Sale' && t.pendingRobuxTotal ? `<span class="o">${L(`${n(t.pendingRobuxTotal)} en attente`, `${n(t.pendingRobuxTotal)} pending`, `${n(t.pendingRobuxTotal)} ausstehend`)}</span>` : ''}`;
  }

  function draw() {
    const $ = (s) => root.querySelector(s), other = kind === 'Roblox', sum = kind === 'Summary';
    $('p').innerHTML = other || sum || !totals ? '' : headHtml(totals);
    $('[data-frame]').hidden = other;
    $('.days').innerHTML = other ? '' : sum ? (totals ? summaryHtml(totals) : '') : (data?.days || []).map(dayHtml).join('');
    paint();
    const bad = `${L('Roblox n’a pas répondu.', 'Roblox didn’t answer.', 'Roblox hat nicht geantwortet.')}<button data-again>${L('Réessayer', 'Try again')}</button>`, loading = L('Lecture…', 'Loading…', 'Wird geladen…');
    $('footer').innerHTML = other ? '' : sum ? (totalsBad ? bad : totals ? '' : loading) : !data ? loading
      : data.error ? bad
        : data.end ? (data.days.length ? '' : L('Rien sur cette période.', 'Nothing in this period.', 'Nichts in diesem Zeitraum.'))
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
    const mine = ++turn, res = await ask({ type: 'ronote:tx', kind, frame, ...msg });
    if (mine !== turn || !root) return;
    busy = false;
    data = res?.days ? res : { days: data?.days || [], error: true };
    data.until = Date.now() + (data.wait || 0) * 1000;
    draw(); images();
    if (!msg.peek) pump();
  }
  /** La suite, seulement quand le bas de la liste approche et que l'onglet est regardé. */
  function pump() {
    clearTimeout(retry);
    if (!root || busy || kind === 'Roblox' || kind === 'Summary' || document.hidden || !data || data.error || data.end) return;
    if (data.read && root.querySelector('footer').getBoundingClientRect().top > innerHeight + 600) return;
    if (data.until > Date.now()) { retry = setTimeout(pump, data.until - Date.now() + 200); return; }
    step({ more: data.read });
  }
  /** Les totaux de la période : ceux gardés d'abord, puis les vrais. */
  async function sums() {
    const f = frame;
    for (const peek of [true, false]) {
      const res = await ask({ type: 'ronote:tx-totals', frame: f, peek });
      if (!root || f !== frame) return;
      totals = res?.totals || null; totalsBad = !peek && (!res || !!res.error);
      draw();
    }
  }
  async function start() {
    data = null; busy = false; clearTimeout(retry); turn++; draw();
    if (kind === 'Roblox') return;
    sums();
    if (kind === 'Summary') return;
    await step({ peek: true });
    if (data?.days && !data.error) step({});
  }
  function choose(k) { kind = k; root.querySelector('[data-type]').value = k; open.clear(); start(); }

  /** Le tableau de Roblox, caché sans le retirer : son application React le garde. */
  function fold(hide = kind !== 'Roblox') {
    for (const el of document.querySelectorAll(`${PAGE} > :not(:first-child):not([data-rn])`)) el.style.display = hide ? 'none' : '';
  }
  function remove() { if (!host) return; fold(false); clearTimeout(retry); turn++; host.remove(); host = root = data = totals = null; busy = false; }

  function tick() {
    timer = null;
    try { if (!B.runtime?.id) throw 0; } catch { observer.disconnect(); remove(); return; }
    const page = enabled && onPage() && document.querySelector(PAGE);
    if (!page) { remove(); return; }
    if (host?.isConnected) { fold(); return; }
    remove();
    host = document.createElement('div'); host.dataset.rn = 'transactions';
    root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>${CSS}</style><header><p></p>${[['type', KINDS, L('Type de transactions', 'Transaction type', 'Art der Transaktionen')], ['frame', FRAMES, L('Période', 'Date range', 'Zeitraum')]]
      .map(([k, list, label]) => `<select data-${k} aria-label="${label}">${list.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`).join('')}</header><div class="days"></div><footer role="status"></footer>`;
    root.querySelector('[data-type]').value = kind; root.querySelector('[data-frame]').value = frame;
    root.querySelector('[data-type]').addEventListener('change', (e) => choose(e.target.value));
    root.querySelector('[data-frame]').addEventListener('change', (e) => { frame = e.target.value; totals = null; start(); });
    root.addEventListener('click', (e) => {
      const day = e.target.closest('[data-day]'), row = e.target.closest('[data-kind]');
      if (row) { choose(row.dataset.kind); root.querySelector('[data-type]').focus(); } else if (day) { open.add(day.dataset.day); draw(); } else if (e.target.closest('[data-again]')) start();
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
