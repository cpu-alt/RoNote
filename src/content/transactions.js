/**
 * LA PAGE « TRANSACTIONS » DE ROBLOX, EN PLUS COURT (28 déc.)
 *
 * C'est la page de Roblox, avec son tableau et ses menus. RoNote y ajoute peu :
 *  - le même item vendu ou acheté plusieurs fois dans la journée tient sur une ligne, « ×76 », le montant additionné ;
 *    un clic sur ×76 rouvre les lignes ;
 *  - une ligne de titre par jour (« Aujourd'hui », le nombre, le total), et l'heure seule dessous. Pas dans une liste où
 *    chaque jour n'a qu'une ou deux lignes : il y aurait plus de titres que de lignes ;
 *  - au-dessus des ventes, le calendrier de l'année (`sales-calendar.js`) ;
 *  - 100 lignes par page d'office, puisque Roblox les a déjà ;
 *  - dans le sommaire, les lignes à zéro s'effacent un peu et un clic sur une ligne ouvre son détail.
 * MYd a rejeté le même jour une page redessinée par RoNote : ne pas remplacer la sienne.
 *
 * Les lignes sont à React : on les marque (attributs, nœuds `data-rn` ajoutés), on ne les déplace ni ne les retire jamais.
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnTransactions) return;
  globalThis.__rnTransactions = true;

  const fr = (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('fr');
  const L = (f, e, d) => fr ? f : globalThis.RoNoteDE?.(e, d) ?? e;
  const BOX = '#transactions-web-app .user-transactions-container', SIZES = '.transaction-num-items-dropdown li';
  const onPage = () => /^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/transactions\/?$/i.test(location.pathname);
  const open = new Set();
  let enabled = false, timer = null, sized = false, seen = '';

  const style = document.createElement('style');
  style.dataset.rn = 'transactions';
  style.textContent = `tr[data-rn-row=hide]{display:none} tr[data-rn-band="1"]>td{background-color:var(--rn-band)!important} tr[data-rn-band="0"]>td{background-color:transparent!important}
    tr[data-rn-row=sum] .amount-display:not([data-rn]){display:none} .rn-times{margin-left:8px;padding:1px 8px;border:0;border-radius:12px;background:color-mix(in srgb,currentColor 14%,transparent);color:inherit;font:inherit;font-size:14px;font-weight:600;cursor:var(--rn-hand, pointer)}
    .rn-times:hover,.rn-times[aria-expanded=true]{background:color-mix(in srgb,currentColor 26%,transparent)} .rn-more{display:block;font-size:14px;opacity:.65} tr[data-rn-row=open] .rn-more,tr[data-rn-row=open] .amount-display[data-rn]{display:none}
    table[data-rn-days] tr:not([data-rn])>td.date>div:first-child:not(:only-child){display:none} tr.rn-day>td{padding:22px 6px 8px!important;background:none!important;border:0!important;font-size:18px;font-weight:700;vertical-align:baseline} tr.rn-day:nth-child(2)>td{padding-top:12px!important} tr.rn-day small{margin-left:10px;font-size:14px;font-weight:500;opacity:.65} tr.rn-day .amount-display{font-weight:700}
    tr[data-rn-zero]{opacity:.5} td[data-rn-go]{cursor:var(--rn-hand, pointer)} td[data-rn-go]:hover{text-decoration:underline;text-underline-offset:3px} :is(td[data-rn-go],.rn-times):focus-visible{outline:2px solid #5f82ff;outline-offset:2px}`;

  /** Le montant d'une cellule ; null si Roblox l'abrège (« 1K+ ») : on n'additionne pas de l'à-peu-près. */
  function amountOf(cell) {
    const text = cell?.querySelector('.amount-display:not([data-rn])')?.textContent.replace(/[\s\u00a0\u202f]/g, '') || '';
    return /^[-−]?\d{1,3}(?:[.,'’]?\d{3})*$/.test(text) ? Number(text.replace(/\D/g, '')) * (/^[-−]/.test(text) ? -1 : 1) : null;
  }
  /** Ce qui fait une même ligne : le jour, l'item, le sens, et « en attente » ou non. Sans item (un trade, un transfert), rien. */
  function keyOf(tr) {
    const [date, , item, amount] = tr.cells, link = item?.querySelector('a[href]'), v = amountOf(amount);
    if (!link || v === null) return '';
    const text = [...item.querySelectorAll('.item-description span')].find(s => !s.dataset.rn)?.cloneNode(true);
    text?.querySelectorAll('[data-rn]').forEach(x => x.remove());
    return [date.firstElementChild?.textContent, link.getAttribute('href').split('?')[0], text?.textContent, v < 0, !!amount.querySelector('.icon-clock')].join('|');
  }

  const lang = document.documentElement.lang || undefined;
  /** « 12/28/26 » dans l'ordre de la langue de la page → une date ; null si c'est illisible. */
  function parseDay(text) {
    const nums = text.match(/\d+/g)?.map(Number) || [], now = new Date();
    const order = new Intl.DateTimeFormat(lang, { year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now).map(p => p.type).filter(t => t !== 'literal');
    if (nums.length !== 3 || order.length !== 3) return null;
    const p = Object.fromEntries(order.map((t, i) => [t, nums[i]])), y = p.year < 100 ? 2000 + p.year : p.year, at = new Date(y, p.month - 1, p.day);
    if (at.getMonth() !== p.month - 1 || at.getDate() !== p.day || at - now > 2 * 864e5) return null;
    return at;
  }
  /** « Aujourd'hui », « vendredi 25 décembre ». */
  function dayName(text) {
    const at = parseDay(text), now = new Date();
    if (!at) return text;
    const ago = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - at) / 864e5);
    if (ago === 0) return L('Aujourd’hui', 'Today', 'Heute');
    if (ago === 1) return L('Hier', 'Yesterday', 'Gestern');
    const name = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', ...(at.getFullYear() !== now.getFullYear() && { year: 'numeric' }) }).format(at);
    return name[0].toUpperCase() + name.slice(1);
  }
  const dayOf = (tr) => tr.cells[0].firstElementChild?.textContent.trim() || '';
  /** Les titres de jour. Un jour coupé par le changement de page prend son vrai total au calendrier ; sinon il a un « + ». */
  function days(table, rows, [before, after], always) {
    const byDay = new Map();
    for (const r of rows) { const d = dayOf(r); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(r); }
    const on = always || (rows.length >= 3 * byDay.size && !byDay.has(''));
    table.toggleAttribute('data-rn-days', on);
    if (!on) return;
    [...byDay].forEach(([text, list], i, all) => {
      const cut = (i === 0 && before) || (i === all.length - 1 && after), at = cut && parseDay(text), full = at && globalThis.RoNoteSales?.known(at);
      const more = cut && !full ? '+' : '', amounts = full ? [full[1]] : list.map(r => amountOf(r.cells[3])), count = full ? full[0] : list.length;
      const tr = document.createElement('tr'), n = `${count.toLocaleString(lang)}${more}`;
      tr.className = 'rn-day'; tr.dataset.rn = '';
      const td = add(tr, 'td', '', dayName(text) + ' '), sum = add(tr, 'td', 'amount icon-robux-container', '');
      td.colSpan = 3;
      add(td, 'small', '', count === 1 && !more ? L('1 transaction', '1 transaction', '1 Transaktion') : L(`${n} transactions`, `${n} transactions`, `${n} Transaktionen`));
      if (!amounts.includes(null)) {
        const v = amounts.reduce((a, b) => a + b, 0), el = list[0].cells[3].querySelector('.amount-display').cloneNode(true);
        el.firstElementChild.textContent = v < 0 ? '-' : '';
        el.lastElementChild.textContent = Math.abs(v).toLocaleString(lang) + more;
        sum.append(el);
      }
      if (cut) tr.title = L('Ce jour continue sur une autre page', 'This day continues on another page', 'Dieser Tag geht auf einer anderen Seite weiter');
      list[0].before(tr);
    });
  }

  function clean(table) {
    table.removeAttribute('data-rn-days');
    table.querySelectorAll('[data-rn]').forEach(x => x.remove());
    for (const tr of table.querySelectorAll('tr')) { delete tr.dataset.rnRow; delete tr.dataset.rnBand; }
  }
  const add = (parent, tag, cls, text) => { const el = document.createElement(tag); el.dataset.rn = ''; el.className = cls; el.textContent = text; parent.append(el); return el; };

  /** `day` : le tableau d'un jour ouvert dans le calendrier ; il n'a pas de flèches de page, seulement une fin peut-être coupée. */
  function regroup(table, day) {
    const rows = [...table.tBodies].flatMap(b => [...b.rows]).filter(r => !('rn' in r.dataset) && r.querySelector('td')), keys = rows.map(keyOf);
    const cut = day ? [false, day.more] : [...document.querySelectorAll(`${BOX} .pager-holder button`)].map(b => !b.disabled);
    const end = rows.length ? parseDay(dayOf(rows[rows.length - 1])) : null;
    const sig = [cut, !!day, end && globalThis.RoNoteSales?.known(end), rows.map(r => dayOf(r) + amountOf(r.cells[3])).join('\n'), keys.join('\n'), [...open].join('\n')].join('\n\n');
    // Rien de neuf, et nos marques sont encore là : ce sont nos propres ajouts qui ont réveillé l'observateur.
    if (sig === seen && rows.every(r => r.dataset.rnBand)) return;
    seen = sig;
    clean(table);
    const band = rows.map(r => getComputedStyle(r.cells[0]).backgroundColor).find(c => !/^(transparent|rgba\(.*, 0\))$/.test(c));
    if (band) table.style.setProperty('--rn-band', band);
    const groups = new Map();
    rows.forEach((r, i) => { const k = keys[i] || i; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
    for (const [k, list] of groups) {
      if (list.length < 2) continue;
      const first = list[0], [, who, item, amount] = first.cells, on = open.has(k);
      const own = amount.querySelector('.amount-display'), total = own.cloneNode(true), who1 = (r) => r.cells[1].querySelector('a[href]')?.getAttribute('href');
      total.dataset.rn = '';
      total.lastElementChild.textContent = list.reduce((s, r) => s + Math.abs(amountOf(r.cells[3])), 0).toLocaleString(lang);
      own.after(total);
      const b = add(item.querySelector('a.text-link, a[href]').parentElement, 'button', 'rn-times', `×${list.length}`);
      b.type = 'button'; b.dataset.key = k; b.setAttribute('aria-expanded', String(on));
      b.title = on ? L('Regrouper', 'Group again', 'Wieder zusammenfassen') : L('Voir chaque ligne', 'Show every line', 'Jede Zeile zeigen');
      const people = new Set(list.map(who1)).size - 1, name = who.querySelector('.avatar-card-caption');
      if (people > 0 && name) add(name, 'span', 'rn-more', `+${people}`);
      first.dataset.rnRow = on ? 'open' : 'sum';
      if (!on) for (const r of list.slice(1)) r.dataset.rnRow = 'hide';
    }
    days(table, rows, cut, !!day);
    // Les bandes repartent à chaque titre de jour.
    let i = 0, last = '';
    for (const r of rows) {
      if (r.dataset.rnRow === 'hide') continue;
      if (table.hasAttribute('data-rn-days') && dayOf(r) !== last) { last = dayOf(r); i = 0; }
      r.dataset.rnBand = String(++i % 2);
    }
    rows.filter(r => r.dataset.rnRow === 'hide').forEach((r) => { r.dataset.rnBand = '-'; });
  }

  const label = (td) => [...td.childNodes].find(x => x.nodeType === 3)?.data.trim() || '';
  const types = () => [...document.querySelectorAll(`${BOX} .transaction-type-dropdown li`)];
  function summary(box) {
    const names = new Set(types().map(l => l.textContent.trim()));
    for (const tr of box.querySelectorAll('tr')) {
      const td = tr.querySelector('.summary-transaction-label');
      if (!td) continue;
      tr.toggleAttribute('data-rn-zero', amountOf(tr.querySelector('.amount')) === 0);
      if (!names.has(label(td)) || td.dataset.rnGo) continue;
      td.dataset.rnGo = '1'; td.tabIndex = 0; td.setAttribute('role', 'link');
    }
  }
  const pick = (li) => (li?.querySelector('a, button') || li)?.click();

  function undo() {
    globalThis.RoNoteSales?.hide();
    style.remove(); seen = '';
    for (const t of document.querySelectorAll(`${BOX} table`)) clean(t);
    for (const td of document.querySelectorAll('[data-rn-go]')) { delete td.dataset.rnGo; td.removeAttribute('tabindex'); td.removeAttribute('role'); }
  }
  function tick() {
    timer = null;
    try { if (!B.runtime?.id) throw 0; } catch { observer.disconnect(); undo(); return; }
    const box = enabled && onPage() && document.querySelector(BOX);
    if (!box) { if (style.isConnected) undo(); return; }
    if (!style.isConnected) document.head.append(style);
    const sum = box.querySelector('.summary'), table = box.querySelector('.section table.transactions');
    if (sum) summary(sum);
    // Pendant que Roblox charge une liste, le tableau disparaît un instant : le calendrier l'attend.
    if (!table) { if (sum) globalThis.RoNoteSales?.hide(); return; }
    const day = globalThis.RoNoteSales?.show(table.closest('.section'), schedule);
    regroup(day?.table || table, day);
    // Une seule fois par visite, et seulement si le choix est resté au plus petit.
    const sizes = [...box.querySelectorAll(SIZES)];
    if (!sized && sizes.length > 1) { sized = true; if (sizes[0].classList.contains('active')) pick(sizes[sizes.length - 1]); }
  }
  function schedule() { if (!timer) timer = setTimeout(tick, 80); }

  function go(e) {
    const times = e.target.closest?.('.rn-times'), line = e.target.closest?.('td[data-rn-go]');
    if (times && e.type === 'click') { const k = times.dataset.key; if (!open.delete(k)) open.add(k); tick(); document.querySelector(`.rn-times[data-key="${CSS.escape(k)}"]`)?.focus(); }
    // Le « View all » de Roblox, dans la même cellule, garde son propre clic.
    if (line && !e.target.closest('button') && (e.type === 'click' || e.key === 'Enter')) pick(types().find(l => l.textContent.trim() === label(line)));
  }
  document.addEventListener('click', go);
  document.addEventListener('keydown', go);

  const observer = new MutationObserver(schedule);
  const read = (s) => { enabled = s?.dayTransactions !== false; schedule(); };
  B.storage?.local?.get('settings').then(g => read(g?.settings)).catch(() => {});
  B.storage?.onChanged?.addListener((c, area) => { if (area === 'local' && c.settings) read(c.settings.newValue); });
  const opts = { childList: true, subtree: true };
  if (globalThis.RoNoteRoute) globalThis.RoNoteRoute.watch(observer, onPage, opts, schedule); else observer.observe(document.documentElement, opts);
})();
