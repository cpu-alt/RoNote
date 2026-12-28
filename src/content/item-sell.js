/**
 * LA VENTE RAPIDE SUR LA PAGE D'UN LIMITED ROBLOX (25 déc.)
 *
 * À la place de « Owned Items » : une quantité, un prix, ce que je touche, un bouton. Dessous, ce qui est déjà en vente,
 * à passer sous le moins cher ou à retirer. Les copies numérotées se choisissent par leur numéro. La liste de Roblox,
 * un bouton et une fenêtre par copie, est repliée dessous. RoNote Elite : le service worker refuse les autres.
 * Même chemin que Mes items du popup (`ronote:sell-many`, api.sellMany). Ombre fermée et `isTrusted` : la page ne peut
 * pas cliquer à la place du joueur. Script classique, comme item-page.js.
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B || globalThis.__rnItemSell) return;
  globalThis.__rnItemSell = true;

  const fr = (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('fr');
  const L = (f, e, d) => fr ? f : globalThis.RoNoteDE?.(e, d) ?? e;
  const nf = new Intl.NumberFormat(fr ? 'fr-FR' : 'en-US', { maximumFractionDigits: 0 });
  const n = (v) => nf.format(v);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const LIST = '.item-details-limited-inventory', CHUNK = 5;

  let enabled = false, host = null, root = null, key = '', q = null, asking = false, retryAt = 0, timer = null;
  let price = 0, qty = 0, sel = new Set(), busy = false, stop = false, armed = '', note = null, native = false, changed = false, tsv = null, none = '';

  const item = () => {
    const m = /^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/(catalog|bundles)\/(\d+)(?:\/|$)/i.exec(location.pathname);
    return m && { kind: m[1].toLowerCase() === 'bundles' ? 'bundle' : 'asset', id: Number(m[2]) };
  };
  const keyOf = (i) => i ? i.kind + i.id : '';
  const ask = (msg) => B.runtime.sendMessage(msg).catch((e) => ({ error: String(e?.message || e) }));
  const net = (p) => Math.max(0, p - Math.max(q.minFee, Math.floor(p * q.fee / 100)));
  const free = () => q.copies.filter(c => !c.on), onSale = () => q.copies.filter(c => c.on);
  const numbered = () => q.copies.some(c => c.serial);
  const mineLow = () => Math.min(...onSale().map(c => c.price).filter(p => p > 0));
  /** Le prix pour être le moins cher : juste sous les autres, sans se battre contre soi-même. */
  const under = () => { const m = mineLow(); return !q.best ? (m < Infinity ? m : q.rap || 0) : m <= q.best ? m : q.best - 1; };
  const floor = () => Math.max(1, q.floor);

  const CSS = `:host{display:block;color:inherit;margin:0 0 24px;font:14px/1.35 "Builder Sans","Gotham SSm",system-ui,sans-serif;--g:color-mix(in srgb,#17b26a 85%,currentColor);--r:color-mix(in srgb,#f04452 85%,currentColor);--o:color-mix(in srgb,#ef7d00 85%,currentColor)}
    *{box-sizing:border-box} button,input{font:inherit;color:inherit} button{cursor:var(--rn-hand, pointer)}
    header{display:flex;align-items:baseline;gap:10px;margin:0 0 12px} h2{flex:1;margin:0;font-size:20px;line-height:1.3;font-weight:700} h2 span{margin-left:8px;font-size:14px;font-weight:400;opacity:.65}
    .link{padding:0;border:0;background:none;font-size:12px;font-weight:500} .link:hover{text-decoration:underline;text-underline-offset:3px}
    .box{border-radius:8px;background:color-mix(in srgb,currentColor 5%,transparent);font-variant-numeric:tabular-nums}
    .deal{display:grid;grid-template-columns:minmax(0,1fr) 300px} .set{display:grid;gap:18px;padding:20px} .get{display:flex;flex-direction:column;padding:20px;border-left:1px solid color-mix(in srgb,currentColor 10%,transparent)}
    .f{display:grid;grid-template-columns:72px minmax(0,1fr);align-items:center;gap:8px 12px} .f>.t{font-weight:500;opacity:.75} .in{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    .num{display:flex;align-items:center;height:40px;border-radius:8px;box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 28%,transparent)} .num:focus-within{box-shadow:inset 0 0 0 2px #335fff}
    .num input{width:64px;height:100%;padding:0;border:0;outline:0;background:none;font-size:17px;font-weight:700;text-align:center} .num button{width:38px;height:100%;border:0;background:none;font-size:19px;opacity:.75} .num button:hover{opacity:1}
    .num.p{padding:0 12px;gap:8px} .num.p input{width:96px;text-align:left} .num.p i{font-style:normal;opacity:.55;font-size:13px}
    .chip{height:32px;padding:0 11px;border:0;border-radius:16px;background:color-mix(in srgb,currentColor 9%,transparent);font-size:13px;white-space:nowrap} .chip b{margin-left:5px} .chip:hover{background:color-mix(in srgb,currentColor 16%,transparent)} .chip[aria-pressed=true]{background:#335fff;color:#fff}
    .nums{display:flex;flex-wrap:wrap;gap:6px;max-height:112px;overflow:auto;padding:2px}
    .chip.all{box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 35%,transparent);background:none} .chip.rare:not([aria-pressed=true]){color:var(--o)} .line .nums{flex-basis:100%;padding-bottom:10px}
    .get small{font-size:13px;opacity:.7} .get strong{margin:2px 0 1px;font-size:28px;line-height:1.15;font-weight:800;letter-spacing:-.01em} .get strong i{font-style:normal;font-size:15px;font-weight:600;opacity:.6} .get .w{min-height:18px;margin-bottom:14px;font-size:13px;opacity:.7} .get .w.low{color:var(--o);opacity:1;font-weight:600}
    .go{height:44px;margin-top:auto;padding:0 14px;border:0;border-radius:8px;background:#335fff;color:#fff;font-size:16px;font-weight:700;transition:background .15s} .go:hover:not(:disabled){background:#4a72ff} .go.sure{background:#d9660b} .go.sure:hover:not(:disabled){background:#ea7a20}
    .sale{padding:6px 20px;border-top:1px solid color-mix(in srgb,currentColor 10%,transparent);max-height:300px;overflow:auto} .line{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;min-height:48px} .line+.line{border-top:1px solid color-mix(in srgb,currentColor 8%,transparent)}
    .line p{flex:1;min-width:190px;margin:0} .line em{margin-left:8px;font-style:normal;font-size:13px;font-weight:600} .line em.a{color:var(--g)}.line em.b{color:var(--o)}
    .s{height:32px;padding:0 12px;border:0;border-radius:8px;background:none;box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 28%,transparent);font-size:13px;font-weight:600} .s:hover:not(:disabled){background:color-mix(in srgb,currentColor 9%,transparent)} .s.up{background:#335fff;color:#fff;box-shadow:none} .s.up:hover:not(:disabled){background:#4a72ff} .s.up.sure{background:#d9660b}
    .msg{padding:12px 20px;border-top:1px solid color-mix(in srgb,currentColor 10%,transparent);font-weight:600} .msg:empty{display:none} .msg.ok{color:var(--g)}.msg.bad{color:var(--r)}
    :disabled{opacity:.4;cursor:var(--rn-arrow, default)} button:focus-visible{outline:2px solid #5f82ff;outline-offset:2px}
    .code{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:14px 20px;border-top:1px solid color-mix(in srgb,currentColor 10%,transparent)} .code span{flex:1;min-width:180px;font-weight:600} .code input{width:116px;height:38px;border:0;border-radius:8px;outline:0;box-shadow:inset 0 0 0 2px #335fff;background:none;text-align:center;font-size:18px;font-weight:700;letter-spacing:3px}
    @media (max-width:760px){.deal{grid-template-columns:1fr} .get{border-left:0;border-top:1px solid color-mix(in srgb,currentColor 10%,transparent)} .f{grid-template-columns:1fr}}`;

  /** Les copies qui partiront : celles choisies par leur numéro, ou les premières libres. */
  const chosen = () => numbered() ? free().filter(c => sel.has(c.instance)) : free().slice(0, qty);
  /** Ce qui est en vente : une ligne par prix, ou par copie quand elles ont un numéro. */
  function groups() {
    const out = new Map();
    for (const c of onSale()) { const k = String(c.price); if (!out.has(k)) out.set(k, { k, price: c.price, copies: [] }); out.get(k).copies.push(c); }
    return [...out.values()].sort((a, b) => a.price - b.price);
  }

  const byNumber = (a, b) => (a.serial || 0) - (b.serial || 0);
  const plain = () => free().filter(c => !c.rare);

  function lineHtml(g) {
    const k = g.copies.length, low = under(), beaten = g.price > low, dis = busy ? 'disabled' : '', id = esc(g.k);
    const what = k === 1 && g.copies[0].serial ? `${g.copies[0].rare ? '★ ' : ''}#${n(g.copies[0].serial)}` : L(`${k} en vente`, `${k} on sale`, `${k} im Verkauf`);
    const take = (m, label) => `<button class="s" data-off="${id}" data-n="${m}" ${dis}>${label}</button>`;
    return `<div class="line"><p>${what} ${L('à', 'at', 'für')} <b>${g.price ? n(g.price) + ' R$' : '?'}</b>${!g.price ? '' : beaten ? `<em class="b">${L('Dépassé', 'Beaten')}</em>` : `<em class="a">${L('Le moins cher', 'Cheapest')}</em>`}</p>
      ${beaten && low >= floor() ? `<button class="s up" data-up="${id}" data-to="${low}" ${dis}>${L(`Passer à ${n(low)}`, `Lower to ${n(low)}`, `Auf ${n(low)} senken`)}</button>` : ''}
      ${k > 1 && numbered() ? take(k, L('Tout retirer', 'Take all off')) + `<div class="nums">${[...g.copies].sort(byNumber).map(c => `<button class="chip" data-one="${esc(c.instance)}" title="${L('Retirer ce numéro', 'Take this number off')}" ${dis}>${c.rare ? '★ ' : ''}#${n(c.serial)} ×</button>`).join('')}</div>` : k > 1 ? take(1, L('Retirer 1', 'Take off 1', '1 zurückziehen')) + take(k, L('Tout retirer', 'Take all off')) : take(1, L('Retirer', 'Take off', 'Zurückziehen'))}</div>`;
  }

  function live() {      // ce qui dépend du prix et de la quantité, sans redessiner le champ où l'on tape
    const $ = (s) => root.querySelector(s);
    if (!$('.go')) return;
    const k = chosen().length, ok = price >= floor(), low = ok && price < q.rap, star = chosen().filter(c => c.rare).map(c => c.serial), w = $('.w'), go = $('.go');
    $('.get strong').innerHTML = `${n(ok ? net(price) * k : 0)} <i>R$</i>`;
    w.className = 'w' + (low || star.length || (price && !ok) ? ' low' : '');
    w.textContent = price && !ok ? L(`Minimum ${n(floor())} R$ pour cet item`, `Minimum ${n(floor())} R$ for this item`, `Mindestens ${n(floor())} R$ für dieses Item`)
      : star.length ? L(`Numéro rare dans le lot : #${star.join(', #')}`, `Rare number in the lot: #${star.join(', #')}`, `Seltene Nummer dabei: #${star.join(', #')}`)
      : low ? L(`Sous le RAP (${n(q.rap)})`, `Below RAP (${n(q.rap)})`, `Unter dem RAP (${n(q.rap)})`)
        : ok ? L(`${n(net(price))} par copie, frais de ${q.fee} % déduits`, `${n(net(price))} each, after the ${q.fee}% fee`, `${n(net(price))} pro Exemplar, nach ${q.fee} % Gebühr`) : '';
    root.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.p) === price)));
    go.disabled = busy || !k || !ok; go.classList.toggle('sure', armed === 'go');
    go.textContent = busy ? L('En cours…', 'Working…') : armed === 'go' ? L(`Confirmer : ${k} à ${n(price)} R$`, `Confirm: ${k} at ${n(price)} R$`, `Bestätigen: ${k} für ${n(price)} R$`)
      : k > 1 ? L(`Mettre ${k} copies en vente`, `Put ${k} copies on sale`, `${k} Exemplare verkaufen`) : L('Mettre en vente', 'Put on sale');
  }

  function draw() {
    const b = under(), cut = Math.floor((q.best || q.rap) * 0.95), f = free().length, dis = busy ? 'disabled' : '', seen = new Set();
    const chips = [[b, q.best ? L('Le moins cher', 'Cheapest') : 'RAP'], [q.rap, 'RAP'], [cut, '−5 %']].filter(([p]) => p >= floor() && !seen.has(p) && seen.add(p));
    const pickRow = numbered()
      ? `<div class="f"><span class="t">${L('Copies', 'Copies')}</span><div class="nums">${plain().length > 1 ? `<button class="chip all" data-plain ${dis}>${free().some(c => c.rare) ? L('Toutes sauf les rares', 'All but the rare ones') : L('Toutes', 'All')}<b>${plain().length}</b></button>` : ''}${free().sort(byNumber).map(c => `<button class="chip${c.rare ? ' rare' : ''}" ${c.rare ? `title="${L('Numéro rare : il se vend plus cher', 'Rare number: it sells for more')}"` : ''} data-c="${esc(c.instance)}" aria-pressed="${sel.has(c.instance)}" ${dis}>${c.rare ? '★ ' : ''}#${n(c.serial)}</button>`).join('')}</div></div>`
      : f > 1 ? `<div class="f"><span class="t">${L('Quantité', 'Quantity')}</span><div class="in"><div class="num"><button data-q="-1" aria-label="${L('Moins', 'Fewer')}" ${dis}>−</button><input data-qty inputmode="numeric" autocomplete="off" value="${qty}" aria-label="${L('Quantité', 'Quantity')}" ${dis}><button data-q="1" aria-label="${L('Plus', 'More')}" ${dis}>+</button></div><button class="chip" data-q="all" ${dis}>${L('Tout', 'All')}<b>${f}</b></button></div></div>` : '';
    root.innerHTML = `<style>${CSS}</style><section aria-label="${L('Vendre tes copies', 'Sell your copies')}">
      <header><h2>${L('Vendre tes copies', 'Sell your copies')}<span>${L(`${q.owned} en tout`, `${q.owned} owned`, `${q.owned} insgesamt`)}${q.held ? L(`, ${q.held} en hold`, `, ${q.held} on hold`, `, ${q.held} im Hold`) : ''}</span></h2>
        ${busy ? `<button class="link" data-stop>${L('Arrêter', 'Stop')}</button>` : ''}<button class="link" data-native ${busy ? 'hidden' : ''}>${native ? L('Masquer la liste de Roblox', 'Hide Roblox’s list') : L('Liste de Roblox', 'Roblox’s list')}</button></header>
      <div class="box">${f ? `<div class="deal"><div class="set">${pickRow}
        <div class="f"><span class="t">${L('Prix', 'Price')}</span><div class="in"><label class="num p"><input data-price inputmode="numeric" autocomplete="off" value="${price || ''}" aria-label="${L('Prix par copie', 'Price per copy')}" ${dis}><i>R$</i></label>
          ${chips.map(([p, l]) => `<button class="chip" data-p="${p}" ${dis}>${l}<b>${n(p)}</b></button>`).join('')}</div></div></div>
        <div class="get"><small>${L('Tu touches', 'You receive')}</small><strong></strong><span class="w"></span><button class="go"></button></div></div>` : ''}
      ${onSale().length ? `<div class="sale"${f ? '' : ' style="border-top:0"'}>${groups().map(lineHtml).join('')}</div>` : ''}
      ${tsv ? `<form class="code"><span>${tsv.media === 'email' ? L('Roblox t’a envoyé un code par e-mail.', 'Roblox sent you a code by email.') : tsv.media === 'sms' ? L('Roblox t’a envoyé un code par SMS.', 'Roblox sent you a code by SMS.') : L('Entre le code de ton application d’authentification.', 'Enter the code from your authenticator app.')}</span><input inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="${L('Code de vérification', 'Verification code')}"><button class="go2 s up" type="submit">${L('Valider', 'Confirm')}</button><button class="s" type="button" data-nocode>${L('Annuler', 'Cancel')}</button></form>` : ''}
      <div class="msg ${note?.k || ''}" role="status">${esc(note?.text || '')}</div></div></section>`;
    live();
  }
  const say = (text, k = '') => { note = { text, k }; const m = root.querySelector('.msg'); if (m) { m.textContent = text; m.className = 'msg ' + k; } };

  /** Le code 2FA, tapé dans le panneau. Rend la réponse de l'action rejouée, ou null si annulé. */
  function code(need) {
    return new Promise((resolve) => {
      tsv = need; draw();
      const f = root.querySelector('.code'), i = f.querySelector('input');
      i.focus();
      const end = (r) => { tsv = null; draw(); resolve(r); };
      f.querySelector('[data-nocode]').onclick = () => end(null);
      f.onsubmit = async (e) => {
        e.preventDefault();
        const v = i.value.replace(/\D/g, '');
        if (v.length < 6) { say(L('Le code fait 6 chiffres.', 'The code has 6 digits.'), 'bad'); return; }
        f.querySelector('.go2').disabled = true;
        const res = await ask({ type: 'ronote:2sv', key: need.key, code: v });
        if (res?.badCode) { f.querySelector('.go2').disabled = false; i.value = ''; i.focus(); say(L('Code refusé, réessaie.', 'Wrong code, try again.'), 'bad'); return; }
        end(res);
      };
    });
  }

  async function run(copies, off, to = price) {
    if (busy || !copies.length) return;
    const it = item(), at = keyOf(it), p = to, ids = copies.map(c => c.instance);
    busy = true; stop = false; armed = ''; note = null; draw();
    let good = 0, fail = '';
    // Par petits paquets : on voit où ça en est, et on peut arrêter.
    for (let i = 0; i < ids.length && !stop && !fail; i += CHUNK) {
      const only = ids.slice(i, i + CHUNK);
      say(`${i}/${ids.length}…`);
      let done = [];
      for (let turn = 0; turn < 30; turn++) {
        let res = await ask({ type: 'ronote:sell-many', kind: it.kind, id: it.id, price: p, off, only, done });
        for (let k = 0; res?.twoStep && k < 5; k++) res = await code(res.twoStep);
        if (keyOf(item()) !== at) { busy = false; return; }      // parti sur un autre item : on n'y touche plus
        if (res?.done) done = res.done;
        if (!res) stop = true;
        else if (res.ok) good += res.total;
        else if (!res.wait) fail = res.error || L('La mise en vente a échoué.', 'Putting it on sale failed.');
        if (!res?.wait) break;
        for (let s = res.wait; s > 0 && !stop; s--) { say(L(`Roblox freine : reprise dans ${s} s`, `Roblox is slowing down: resuming in ${s} s`, `Roblox bremst: weiter in ${s} s`)); await sleep(1000); }
        if (stop) break;
        if (turn === 29) fail = L('Roblox freine trop. Réessaie dans quelques minutes.', 'Roblox is slowing things down too much. Try again in a few minutes.');
      }
    }
    changed = true;
    // Les copies sont déjà à jour côté RoNote : rien n'est relu chez Roblox, sauf le moins cher après un retrait.
    const fresh = await ask({ type: 'ronote:sale-copies', ...it, fresh: off });
    busy = false;
    if (keyOf(item()) !== at) return;
    if (fresh?.quote) q = fresh.quote;
    sel = new Set(); qty = free().length;
    note = fail ? { text: fail, k: 'bad' } : { text: off ? L(good > 1 ? `${good} copies retirées de la vente` : 'Une copie retirée de la vente', `${good} taken off sale`, `${good} aus dem Verkauf genommen`) : L(`${good} en vente à ${n(p)} R$`, `${good} on sale at ${n(p)} R$`, `${good} im Verkauf für ${n(p)} R$`), k: 'ok' };
    draw();
  }

  function bind() {
    root.addEventListener('click', (e) => {
      if (!e.isTrusted || !q) return;
      const on = (s) => e.target.closest(s), was = armed;
      if (on('[data-stop]')) { stop = true; say(L('Arrêt…', 'Stopping…')); return; }
      if (on('[data-native]')) { if (changed && !native) { location.reload(); return; } native = !native; fold(); draw(); return; }
      if (busy) return;
      armed = '';
      const step = on('[data-q]'), chip = on('[data-p]'), num = on('[data-c]'), up = on('[data-up]'), off = on('[data-off]'), one = on('[data-one]');
      if (one) { run(q.copies.filter(c => c.instance === one.dataset.one), true); return; }
      if (step) setQty(step.dataset.q === 'all' ? free().length : qty + Number(step.dataset.q));
      else if (on('[data-plain]')) {
        const all = plain().every(c => sel.has(c.instance));      // un second clic décoche
        for (const c of plain()) if (all) sel.delete(c.instance); else sel.add(c.instance);
        root.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', String(sel.has(x.dataset.c))));
      } else if (chip) { price = Number(chip.dataset.p); root.querySelector('[data-price]').value = price; } else if (num) {
        const c = num.dataset.c;
        if (sel.has(c)) sel.delete(c); else sel.add(c);
        num.setAttribute('aria-pressed', String(sel.has(c)));
      } else if (on('.go')) {
        const list = chosen();
        // Plusieurs copies, un numéro rare, ou à perte : un second clic.
        if ((list.length > 1 || price < q.rap || list.some(c => c.rare)) && was !== 'go') armed = 'go'; else { run(list, false); return; }
      } else if (up) {
        const to = Number(up.dataset.to), g = groups().find(x => x.k === up.dataset.up);
        if (to < q.rap && !up.classList.contains('sure')) { up.classList.add('sure'); up.textContent = L(`Sous le RAP, ${n(to)} ?`, `Below RAP, ${n(to)}?`, `Unter RAP, ${n(to)}?`); } else { run(g.copies, false, to); return; }
      } else if (off) { run(groups().find(x => x.k === off.dataset.off).copies.slice(0, Number(off.dataset.n)), true); return; }
      live();
    });
    const setQty = (v, field = true) => { qty = Math.max(0, Math.min(free().length, v)); if (field) root.querySelector('[data-qty]').value = qty; };
    root.addEventListener('input', (e) => {
      const el = e.target;
      if (!el.matches('[data-price], [data-qty]')) return;
      const v = Number(el.value = el.value.replace(/\D/g, '').slice(0, 10)) || 0;
      if (el.matches('[data-price]')) price = v; else setQty(v, v > free().length);
      armed = ''; live();
    });
    // La page de Roblox a ses propres raccourcis clavier : ce qu'on tape ici reste ici.
    root.addEventListener('keydown', (e) => e.stopPropagation());
  }

  /** La liste de Roblox, repliée sans la retirer : son application React la garde, et le lien « Owned Items » y mène toujours. */
  function fold(open = native) {
    const list = document.querySelector(LIST);
    if (list) Object.assign(list.style, open ? { maxHeight: '', overflow: '' } : { maxHeight: '0', overflow: 'hidden' });
    if (list) list.inert = !open;
  }
  function remove() { if (host) { fold(true); host.remove(); } host = root = q = null; key = none = ''; }

  async function tick() {
    timer = null;
    try { if (!B.runtime?.id) throw 0; } catch { observer.disconnect(); remove(); return; }
    const it = enabled && item();
    if (!it) { remove(); return; }
    const k = keyOf(it), list = document.querySelector(LIST);
    if ((key && key !== k) || (none && none !== k)) { remove(); retryAt = 0; }
    if (none) return;
    if (!list?.querySelector('.item-details-limited-inventory-row')) return;
    if (host) { if (!host.isConnected) place(list); return; }
    if (asking || Date.now() < retryAt) return;
    // Rien n'est demandé tant que la liste est loin de l'écran : regarder un item ne coûte aucune requête.
    if (list.getBoundingClientRect().top > innerHeight + 700) { near.disconnect(); near.observe(list); return; }
    asking = true;
    const res = await ask({ type: 'ronote:sale-copies', ...it });
    asking = false;
    if (keyOf(item()) !== k) { schedule(); return; }
    if (res?.locked) { none = k; return; }                                                     // sans Elite : la page de Roblox, intacte
    if (!res?.quote) { retryAt = Date.now() + 20000; setTimeout(schedule, 20100); return; }   // Roblox freine : sa liste reste là
    if (!res.quote.copies.length) { none = k; return; }                                      // tout est en hold
    q = res.quote; key = k; price = Math.max(floor(), under()); note = null; armed = ''; changed = false; native = false; stop = false;
    sel = new Set(); qty = free().length;
    host = document.createElement('div'); host.dataset.rn = 'item-sell';
    root = host.attachShadow({ mode: 'closed' });
    bind(); draw(); place(document.querySelector(LIST) || list);
  }
  function place(list) { (list.closest('#item-details-limited-inventory-container') || list).before(host); fold(); }
  const near = new IntersectionObserver((es) => { if (es.some(x => x.isIntersecting)) { near.disconnect(); schedule(); } }, { rootMargin: '0px 0px 700px 0px' });
  function schedule() { if (!timer) timer = setTimeout(tick, 200); }

  const observer = new MutationObserver(() => { if (host ? !host.isConnected : document.querySelector(LIST)) schedule(); });
  const read = (s) => { enabled = s?.quickSell !== false; schedule(); };
  B.storage?.local?.get('settings').then(g => read(g?.settings)).catch(() => {});
  B.storage?.onChanged?.addListener((c, area) => { if (area === 'local' && c.settings) read(c.settings.newValue); });
  const opts = { childList: true, subtree: true };
  if (globalThis.RoNoteRoute) globalThis.RoNoteRoute.watch(observer, () => !!item(), opts, schedule); else observer.observe(document.documentElement, opts);
})();
