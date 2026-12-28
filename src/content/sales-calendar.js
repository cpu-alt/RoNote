/**
 * LE CALENDRIER DES VENTES, SUR LA PAGE « TRANSACTIONS » DE ROBLOX (28 déc.)
 *
 * Un an au-dessus de « Sales of Goods », une case par jour, plus marquée quand il y a eu plus de ventes. Un clic ouvre ce
 * jour dans un tableau copié sur celui de Roblox, que `transactions.js` regroupe comme l'autre.
 *
 * Les chiffres viennent de la page « Transactions » du Creator Hub, qui rend le total d'une période en une requête.
 * Roblox y accepte 60 lectures par minute (relevé le 28/12 ; la liste de roblox.com, elle, refuse à la cinquième) : on en
 * prend 45, le reste sert aux jours qu'on ouvre. Une année pleine se lit donc en huit minutes, une seule fois. Seuls le nombre et la
 * somme de chaque jour sont gardés, sur le PC. À chaque visite on relit le total de l'année : s'il est celui qu'on a, rien
 * d'autre n'est demandé ; sinon on coupe en deux et on ne descend que du côté qui a changé (un remboursement, un jour neuf).
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.RoNoteSales) return;
  const lang = document.documentElement.lang || undefined, fr = (lang || navigator.language || '').toLowerCase().startsWith('fr');
  const L = (f, e, d) => fr ? f : globalThis.RoNoteDE?.(e, d) ?? e;
  const KEY = 'salesDays', DAYS = 365, PER_MINUTE = 45, PAGES = 10;       // shortcut: 1 000 ventes affichées par jour ouvert, à paginer si quelqu'un en fait plus
  const me = () => document.querySelector('meta[name="user-data"]')?.dataset.userid || '';
  const num = (n) => n.toLocaleString(lang), sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const el = (tag, cls, text = '') => { const x = document.createElement(tag); x.className = cls; x.dataset.rn = ''; x.textContent = text; return x; };

  let type = '', days = {}, today = midnight(), root = null, section = null, redraw = () => {}, pass = null, left = 0, uid = '';
  let picked = '', list = null, more = false, seq = 0, csrf = '';

  function midnight() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  const at = (ago) => { const d = new Date(today); d.setDate(d.getDate() - ago); return d; };
  const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dateOf = (key) => new Date(`${key}T00:00:00`);

  /* ---- Lecture ---- */
  async function ask(what, body) {
    const meta = document.querySelector('meta[name="csrf-token"]');
    csrf ||= meta?.dataset.token || meta?.content || '';
    const send = () => fetch(`https://apis.roblox.com/transaction-history-api/v1/holders/USER/${uid}/virtual-transactions:${what}`,
      { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify(body) });
    let r = await send();
    const fresh = r.status === 403 && r.headers.get('x-csrf-token');
    if (fresh) { csrf = fresh; r = await send(); }
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
    return r.json();
  }
  const query = (from, to) => ({ filter: { startUtc: from.toISOString(), endUtc: to.toISOString(), currency: 'Robux' }, virtualTransactionTypes: ['ITEM_SALE'], sort: { field: 'DATE_ISSUED', direction: 'DESC' } });
  /** Le nombre et la somme de `a` à `b` jours en arrière (b exclu). */
  const reads = [];
  async function totals(a, b) {
    while (reads.length >= PER_MINUTE && Date.now() - reads[0] < 60e3) await sleep(500);
    if (!shown() || document.hidden) throw Object.assign(new Error('page quittée'), { away: true });
    reads.push(Date.now());
    if (reads.length > PER_MINUTE) reads.shift();
    const j = await ask('totals', { query: query(at(b - 1), at(a - 1)) }), out = [Number(j?.transactionCount), Number(j?.revenueRobux) + Number(j?.pendingRobux)];
    if (!out.every(Number.isFinite)) throw new Error('réponse inattendue');
    return out;
  }
  async function fill(a, b, [n, sum]) {
    const known = Array.from({ length: b - a }, (_, i) => days[keyOf(at(a + i))]);
    if (known.every(Boolean) && known.reduce((s, d) => s + d[0], 0) === n && known.reduce((s, d) => s + d[1], 0) === sum) { left -= b - a; return; }
    if (b - a === 1 || (!n && !sum)) {
      for (let i = a; i < b; i++) days[keyOf(at(i))] = [n, sum];
      left -= b - a;
      paint();
      return;
    }
    const mid = a + Math.ceil((b - a) / 2), head = await totals(a, mid);
    await fill(a, mid, head);
    await fill(mid, b, [n - head[0], sum - head[1]]);
  }
  async function readAll() {
    const saved = (await B.storage.local.get(KEY))[KEY];
    if (saved?.uid === uid) days = { ...saved.days };
    const save = () => {
      const from = keyOf(at(DAYS));
      return B.storage.local.set({ [KEY]: { uid, days: Object.fromEntries(Object.entries(days).filter(([k]) => k > from)) } });
    };
    paint();
    let away = false;
    const auto = setInterval(save, 5000);                // une fermeture en pleine lecture ne perd que quelques jours
    try {
      for (let tries = 0; ; tries++) {
        left = DAYS;
        try {
          // Aujourd'hui bouge encore : lu à part, il ne fausse pas les jours obtenus par différence.
          await fill(0, 1, await totals(0, 1));
          await fill(1, DAYS, await totals(1, DAYS));
          break;
        } catch (e) { if (e.status !== 429 || tries > 4) { away = !!e.away; throw e; } await sleep(60e3); }
      }
    } finally { clearInterval(auto); if (!away) left = 0; await save(); paint(); }
  }

  /* ---- Un jour ouvert ---- */
  async function images(url, ids) {
    const out = new Map(), uniq = [...new Set(ids)].filter(Boolean);
    for (let i = 0; i < uniq.length; i += 100) {
      const j = await fetch(url + uniq.slice(i, i + 100).join(','), { credentials: 'include' }).then(r => r.ok ? r.json() : null).catch(() => null);
      for (const t of j?.data || []) if (t.state === 'Completed' && /^https:\/\/[\w.-]+\.rbxcdn\.com\//.test(t.imageUrl)) out.set(String(t.targetId), t.imageUrl);
    }
    return out;
  }
  const id = (x) => /^\d+$/.test(x || '') ? x : '';
  const assetOf = (t) => t.thumbnail?.type === 'ASSET' ? id(t.thumbnail.targetId) : '';
  /** Une vente dans une ligne copiée sur celle de Roblox : ses classes, son « Sold » dans la langue de la page. */
  function fillRow(tr, t, faces, items) {
    const [date, user, item, amount] = tr.cells, when = new Date(t.issuedAt), wait = t.status === 'PENDING', asset = assetOf(t);
    tr.className = wait ? 'pending' : '';
    date.children[0].textContent = new Intl.DateTimeFormat(lang, { day: '2-digit', month: '2-digit', year: '2-digit' }).format(when);
    if (date.children[1]) date.children[1].textContent = new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit' }).format(when);
    const link = (a, href) => { if (href) a.href = href; else a.removeAttribute('href'); };
    const face = (img, url) => { if (img) { if (url) img.src = url; else img.remove(); } };
    const buyer = t.counterparty?.type === 'USER' ? id(t.counterparty.id) : '';
    user.querySelectorAll('a').forEach(a => link(a, buyer && `https://www.roblox.com/users/${buyer}/profile`));
    user.querySelector('.avatar-card-caption a').textContent = t.counterparty?.displayName || '';
    face(user.querySelector('img'), faces.get(buyer));
    const a = item.querySelector('.item-description a');
    a.textContent = t.product?.displayName || '';
    link(a, asset && `https://www.roblox.com/catalog/${asset}`);
    face(item.querySelector('img'), items.get(asset));
    const more2 = item.querySelector('.item-description').children[1];
    if (more2) more2.textContent = '';
    const money = amount.querySelector('.amount-display');
    money.firstElementChild.textContent = '';
    money.lastElementChild.textContent = num(Number(t.originalRobuxAmount) || 0);
    const clock = amount.querySelector('.tooltip-container');
    if (!wait) clock?.remove();
    else if (!clock) { const c = document.createElement('span'); c.className = 'tooltip-container'; c.innerHTML = '<span class="icon-clock"></span>'; amount.append(c); }
    return tr;
  }
  async function openDay(key) {
    const mine = ++seq;
    list?.remove(); list = null; more = false;
    picked = picked === key ? '' : key;
    paint();
    if (!picked) { redraw(); return; }
    const say = root.querySelector('.rn-cal-say'), src = section.querySelector('table.transactions');
    const rows = [...(src?.rows || [])].filter(r => !('rn' in r.dataset) && r.querySelector('.item-description a') && r.querySelector('.amount-display')), model = rows.find(r => r.querySelector('.icon-clock')) || rows[0];
    say.textContent = L('Lecture de ce jour…', 'Reading this day…', 'Dieser Tag wird gelesen…');
    try {
      if (!model) throw new Error('aucune ligne à copier');
      const from = dateOf(key), to = new Date(from), found = [];
      to.setDate(to.getDate() + 1);
      for (let i = 0, cursor, asOfTime; i < PAGES; i++) {
        const j = await ask('search', { query: query(from, to), page: { limit: 100, ...(cursor && { cursor }) }, ...(cursor && { asOfTime }) });
        if (mine !== seq) return;
        found.push(...(j?.transactions || []).filter(t => ['PENDING', 'CLEARED'].includes(t.status)));
        cursor = j?.pageInfo?.nextCursor; asOfTime = j?.asOfTime; more = !!j?.pageInfo?.hasMore && !!cursor;
        if (!more) break;
      }
      const [faces, items] = await Promise.all([images('https://thumbnails.roblox.com/v1/users/avatar-headshot?size=48x48&format=Png&userIds=', found.map(t => id(t.counterparty?.id))),
        images('https://thumbnails.roblox.com/v1/assets?size=150x150&format=Png&assetIds=', found.map(assetOf))]);
      if (mine !== seq || !root) return;
      const blank = model.cloneNode(true), table = src.cloneNode(false), body = document.createElement('tbody');
      blank.querySelectorAll('[data-rn]').forEach(x => x.remove());
      for (const x of [blank, table]) for (const a of [...x.attributes]) if (a.name.startsWith('data-rn')) x.removeAttribute(a.name);
      body.append(src.rows[0].cloneNode(true), ...found.map(t => fillRow(blank.cloneNode(true), t, faces, items)));
      table.append(body);
      list = table;
      say.textContent = found.length ? '' : L('Aucune vente ce jour-là.', 'No sales that day.', 'Keine Verkäufe an diesem Tag.');
      root.append(table);
      redraw();
    } catch { if (mine === seq && root) say.textContent = L('Roblox ne répond pas pour ce jour. Réessaie dans une minute.', 'Roblox isn’t answering for this day. Try again in a minute.', 'Roblox antwortet für diesen Tag nicht. Versuche es in einer Minute erneut.'); }
  }

  /* ---- Dessin ---- */
  const CSS = `.rn-cal{margin:18px 0 6px} .rn-cal-top{display:flex;align-items:baseline;gap:10px;min-height:26px;margin-bottom:8px;font-size:16px}
    .rn-cal-top b{font-size:18px;font-weight:700} .rn-cal-top small,.rn-cal-key,.rn-cal-names,.rn-cal-say{font-size:12px;font-weight:500;opacity:.65} .rn-cal-top small{font-size:14px}
    .rn-cal-key{display:flex;align-items:center;gap:3px;margin-left:auto} .rn-cal-key i{width:11px;height:11px;border-radius:3px} .rn-cal-key i:first-of-type{margin-left:5px} .rn-cal-key i:last-of-type{margin-right:5px}
    .rn-cal-all{padding:3px 12px;border:0;border-radius:12px;background:color-mix(in srgb,currentColor 14%,transparent);color:inherit;font:inherit;font-size:14px;font-weight:600;cursor:var(--rn-hand, pointer)} .rn-cal-all:hover{background:color-mix(in srgb,currentColor 26%,transparent)}
    .rn-cal-box{overflow-x:auto;scrollbar-width:none;padding:2px} .rn-cal-names,.rn-cal-grid{display:grid;grid-template-columns:repeat(53,minmax(11px,1fr));gap:3px;min-width:740px} .rn-cal-names{margin-bottom:4px;white-space:nowrap} .rn-cal-names span{width:0}
    .rn-cal-grid{grid-template-rows:repeat(7,14px);grid-auto-flow:column} .rn-cal-grid button{padding:0;border:0;color:inherit;cursor:var(--rn-hand, pointer);min-width:0;border-radius:4px}
    .rn-cal [data-l]{background:color-mix(in srgb,currentColor var(--l),transparent)} [data-l="-"]{--l:3%} [data-l="0"]{--l:8%} [data-l="1"]{--l:24%} [data-l="2"]{--l:42%} [data-l="3"]{--l:64%} [data-l="4"]{--l:92%}
    .rn-cal-grid button:hover{box-shadow:0 0 0 1.5px currentColor} .rn-cal-grid button[aria-pressed=true]{box-shadow:0 0 0 2px #335fff,0 0 0 3.5px currentColor} .rn-cal :focus-visible{outline:2px solid #5f82ff;outline-offset:2px}
    .rn-cal-say:not(:empty){margin-top:14px;font-size:14px} .rn-cal table{margin-top:10px} .rn-cal[data-day]+.section{display:none}`;
  const style = document.createElement('style');
  style.textContent = CSS;

  const day = { weekday: 'long', day: 'numeric', month: 'long' }, thisYear = new Intl.DateTimeFormat(lang, day), otherYear = new Intl.DateTimeFormat(lang, { ...day, year: 'numeric' });
  const long = (d) => { const s = (d.getFullYear() === today.getFullYear() ? thisYear : otherYear).format(d); return s[0].toUpperCase() + s.slice(1); };
  const sales = (n) => n === 1 ? L('1 vente', '1 sale', '1 Verkauf') : L(`${num(n)} ventes`, `${num(n)} sales`, `${num(n)} Verkäufe`);
  /** La ligne du haut : l'année, ou le jour survolé. */
  function head(key) {
    const top = root?.querySelector('.rn-cal-now');
    if (!top) return;
    const all = Array.from({ length: DAYS }, (_, i) => days[keyOf(at(i))]).filter(Boolean), d = key ? days[key] : [all.reduce((s, x) => s + x[0], 0), all.reduce((s, x) => s + x[1], 0)];
    const small = key ? long(dateOf(key)) : left > 1 ? L(`lecture de l’année, ${DAYS - left} jours sur ${DAYS}`, `reading the year, ${DAYS - left} of ${DAYS} days`, `Jahr wird gelesen, ${DAYS - left} von ${DAYS} Tagen`) : L('12 derniers mois', 'last 12 months', 'letzte 12 Monate');
    top.replaceChildren(el('b', '', d ? sales(d[0]) : '…'), ' ', ...(d ? [el('span', 'icon-robux-16x16'), num(d[1]), ' '] : []), el('small', '', small));
  }
  function paint() {
    if (!root) return;
    const counts = Array.from({ length: DAYS }, (_, i) => days[keyOf(at(i))]?.[0]).filter(Boolean), max = Math.max(...counts);
    for (const b of root.querySelectorAll('.rn-cal-grid button')) {
      const d = days[b.dataset.day], n = d?.[0], now = `${d}|${max}|${b.dataset.day === picked}`;
      if (b.rnNow === now) continue;                     // 300 lectures la première fois : ne retoucher que les cases qui changent
      b.rnNow = now;
      // En racine : un seul jour énorme n'éteint pas tous les autres.
      b.dataset.l = !d ? '-' : !n ? '0' : String(Math.ceil(4 * Math.sqrt(n / max)));
      b.setAttribute('aria-pressed', String(b.dataset.day === picked));
      b.setAttribute('aria-label', long(dateOf(b.dataset.day)) + (d ? `, ${sales(n)}, ${num(d[1])} Robux` : ''));
    }
    root.toggleAttribute('data-day', !!picked);
    root.querySelector('.rn-cal-all').hidden = !picked;
    if (!picked) root.querySelector('.rn-cal-say').textContent = '';
    head(picked);
    // Personne n'a besoin d'un an de cases vides : sans vente, pas de calendrier.
    root.hidden = !left && !counts.length;
  }
  function build() {
    root = el('section', 'rn-cal');
    root.setAttribute('aria-label', L('Calendrier des ventes', 'Sales calendar', 'Verkaufskalender'));
    const top = el('div', 'rn-cal-top'), key = el('span', 'rn-cal-key'), all = el('button', 'rn-cal-all', L('Toutes les ventes', 'All sales', 'Alle Verkäufe')), box = el('div', 'rn-cal-box'), names = el('div', 'rn-cal-names'), grid = el('div', 'rn-cal-grid');
    all.type = 'button';
    key.append(L('Moins', 'Less', 'Weniger'), ...[0, 1, 2, 3, 4].map(l => { const i = el('i', ''); i.dataset.l = l; return i; }), L('Plus', 'More', 'Mehr'));
    top.append(el('span', 'rn-cal-now'), all, key);
    let first = 7;
    try { const w = new Intl.Locale(lang || navigator.language); first = (w.getWeekInfo?.() ?? w.weekInfo).firstDay; } catch { /* dimanche */ }
    const row = (d) => (d.getDay() - first % 7 + 7) % 7, now = row(today);
    let last = -9;
    // 53 colonnes : la dernière est la semaine en cours. La case du plus vieux jour tombe donc toujours dans la grille.
    for (let i = DAYS - 1; i >= 0; i--) {
      const d = at(i), col = 53 - Math.floor((i + 6 - now) / 7), b = el('button', '');
      b.type = 'button'; b.dataset.day = keyOf(d); b.tabIndex = i ? -1 : 0;
      b.style.gridArea = `${row(d) + 1} / ${col}`;
      grid.append(b);
      if (d.getDate() === 1 && col - last > 2 && col < 53) { const m = el('span', '', new Intl.DateTimeFormat(lang, { month: 'short' }).format(d)); m.style.gridColumn = col; names.append(m); last = col; }
    }
    box.append(names, grid);
    root.append(top, box, el('div', 'rn-cal-say'));
    const day = (e) => e.target.closest?.('.rn-cal-grid button')?.dataset.day;
    grid.addEventListener('pointerover', (e) => head(day(e) || picked));
    grid.addEventListener('pointerleave', () => head(picked));
    grid.addEventListener('focusin', (e) => head(day(e)));
    grid.addEventListener('focusout', () => head(picked));
    grid.addEventListener('click', (e) => { const k = day(e); if (k) openDay(k); });
    all.addEventListener('click', () => openDay(picked));
    grid.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: 7, ArrowRight: -7, ArrowUp: 1, ArrowDown: -1 }[e.key], from = step && day(e);
      if (!from) return;
      const d = dateOf(from); d.setDate(d.getDate() - step);
      const next = grid.querySelector(`[data-day="${keyOf(d)}"]`);
      e.preventDefault();
      if (next) { e.target.tabIndex = -1; next.tabIndex = 0; next.focus(); }
    });
    // Après la pose : sur un écran étroit, la grille s'ouvre sur les derniers mois.
    requestAnimationFrame(() => { box.scrollLeft = box.scrollWidth; });
  }

  const shown = () => !!root?.isConnected;
  function hide() { seq++; root?.remove(); style.remove(); root = list = section = null; picked = ''; }
  // Le type affiché, lu dans l'adresse des requêtes de Roblox : ses libellés changent avec la langue.
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) { const m = /\/transactions\?(?:[^#]*&)?transactionType=(\w+)/.exec(e.name); if (m) { type = m[1]; redraw(); } }
    }).observe({ type: 'resource', buffered: true });
  } catch { /* pas de calendrier, la page reste telle quelle */ }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) redraw(); });

  globalThis.RoNoteSales = {
    /** Pose le calendrier au-dessus de la liste `sec` ; rend le tableau du jour ouvert, s'il y en a un. */
    show(sec, again) {
      redraw = again;
      if (type !== 'Sale' || !sec || !me()) { if (root) hide(); return null; }
      section = sec;
      if (!root) { uid = me(); today = midnight(); build(); document.head.append(style); }
      if (root.nextElementSibling !== sec) sec.before(root);
      if (!pass && !document.hidden) {
        left = DAYS; paint();
        // Interrompue (onglet caché, liste rechargée par Roblox), la lecture reprend dès que le calendrier est revenu ; sinon, dix minutes.
        pass = readAll().then(() => 10 * 60e3, (e) => e.away ? 0 : 10 * 60e3).then((ms) => { if (ms) setTimeout(() => { pass = null; }, ms); else pass = null; redraw(); });
      }
      else if (!root.querySelector('[data-l]:not(i)')) paint();
      return list && { table: list, more };
    },
    hide,
    /** Le vrai total d'un jour, quand la liste de Roblox n'en montre qu'un morceau. */
    known: (date) => shown() && days[keyOf(date)] || null
  };
})();
