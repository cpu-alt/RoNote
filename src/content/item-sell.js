/**
 * LA VENTE RAPIDE SUR LA PAGE D'UN LIMITED ROBLOX (25 déc.)
 *
 * Au-dessus de « Owned Items » : toutes mes copies en petites cases, un prix, et un bouton qui met en vente (ou retire)
 * celles qui sont cochées. La liste de Roblox, un bouton et une fenêtre par copie, est repliée dessous.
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
  let price = 0, sel = new Set(), busy = false, stop = false, armed = '', note = null, native = false, changed = false, tsv = null;

  const item = () => {
    const m = /^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/(catalog|bundles)\/(\d+)(?:\/|$)/i.exec(location.pathname);
    return m && { kind: m[1].toLowerCase() === 'bundles' ? 'bundle' : 'asset', id: Number(m[2]) };
  };
  const keyOf = (i) => i ? i.kind + i.id : '';
  const ask = (msg) => B.runtime.sendMessage(msg).catch((e) => ({ error: String(e?.message || e) }));
  // Le meilleur prix est déjà écrit sur la page : pas de requête de plus.
  const best = () => Number((document.querySelector('#item-details .item-price-value .text-robux-lg')?.textContent || '').replace(/\D/g, '')) || 0;
  const net = (p) => Math.max(0, p - Math.max(q.minFee, Math.floor(p * q.fee / 100)));
  const free = () => q.copies.filter(c => !c.on), onSale = () => q.copies.filter(c => c.on);
  /** Juste sous le meilleur prix, sauf si c'est déjà le mien : on ne se bat pas contre soi-même. */
  const under = () => { const b = best(); return !b ? q.rap || 0 : onSale().some(c => c.price === b) ? b : b - 1; };
  const floor = () => Math.max(1, q.floor);

  const CSS = `:host{display:block;color:inherit;margin:0 0 18px;font:14px/1.35 "Builder Sans","Gotham SSm",system-ui,sans-serif}
    *{box-sizing:border-box} button,input{font:inherit;color:inherit}
    .box{padding:16px;border-radius:14px;background:color-mix(in srgb,currentColor 5%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 13%,transparent);font-variant-numeric:tabular-nums}
    header{display:flex;align-items:baseline;gap:10px;margin-bottom:14px} header b{font-size:18px} header span{flex:1;opacity:.65}
    .link{padding:0;border:0;background:none;font-size:12.5px;opacity:.7;cursor:pointer;text-decoration:underline;text-underline-offset:3px} .link:hover{opacity:1}
    .set{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    .price{display:flex;align-items:center;gap:6px;width:150px;height:42px;padding:0 12px;border-radius:10px;background:color-mix(in srgb,currentColor 8%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 25%,transparent)}
    .price:focus-within{box-shadow:inset 0 0 0 2px #335fff} .price input{flex:1;min-width:0;border:0;outline:0;background:none;font-size:19px;font-weight:800} .price i{font-style:normal;opacity:.6}
    .chip{height:42px;padding:0 13px;border:0;border-radius:10px;background:color-mix(in srgb,currentColor 9%,transparent);cursor:pointer;line-height:1.15;text-align:center}
    .chip b{display:block;font-size:13.5px}.chip small{font-size:11px;opacity:.65}.chip:hover{background:color-mix(in srgb,currentColor 16%,transparent)} .chip[aria-pressed=true]{box-shadow:inset 0 0 0 2px #335fff}
    .net{min-height:19px;margin:10px 0 12px;font-size:13px;opacity:.8} .net.low{color:#ff9d5c;opacity:1;font-weight:600}
    .copies{display:grid;grid-template-columns:repeat(auto-fill,minmax(172px,1fr));gap:8px;max-height:336px;overflow:auto;padding:1px;scrollbar-width:thin}
    .copy{display:flex;align-items:center;gap:9px;height:48px;padding:0 8px 0 11px;border-radius:10px;background:color-mix(in srgb,currentColor 6%,transparent);cursor:pointer}
    .copy:hover{background:color-mix(in srgb,currentColor 10%,transparent)} .copy.sel{background:color-mix(in srgb,#335fff 26%,transparent);box-shadow:inset 0 0 0 1px #5f82ff} .copy.held{opacity:.5;cursor:default}
    .copy input{flex:none;width:16px;height:16px;margin:0;accent-color:#335fff;cursor:pointer} .copy span{flex:1;min-width:0;line-height:1.2;white-space:nowrap} .copy small{display:block;font-size:11.5px;opacity:.7} .copy small.on{color:#3ddc84;opacity:1;font-weight:600}
    .mini{flex:none;height:30px;padding:0 9px;border:0;border-radius:8px;background:color-mix(in srgb,currentColor 12%,transparent);font-size:12px;font-weight:600;cursor:pointer} .mini:hover{background:color-mix(in srgb,currentColor 22%,transparent)}
    footer{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:14px} .all{display:flex;align-items:center;gap:7px;cursor:pointer;font-weight:600} .all input{width:16px;height:16px;margin:0;accent-color:#335fff}
    .msg{flex:1;min-width:120px;font-size:13px} .msg.ok{color:#3ddc84}.msg.bad{color:#ff7d88}
    .go,.off,.stop{height:42px;padding:0 18px;border:0;border-radius:10px;font-weight:700;cursor:pointer} .go{background:#335fff;color:#fff}.go:hover{background:#4a72ff}.go.sure{background:#e8761f} .off,.stop{background:none;box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 40%,transparent)} :is(.off,.stop):hover{background:color-mix(in srgb,currentColor 9%,transparent)}
    :disabled{opacity:.4;cursor:default} :is(button,.copies input,.all input):focus-visible{outline:2px solid #5f82ff;outline-offset:2px}
    .code{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:12px;padding:12px;border-radius:10px;background:color-mix(in srgb,#335fff 18%,transparent)} .code span{flex:1;min-width:180px} .code input{width:112px;height:38px;border:0;border-radius:8px;text-align:center;font-size:18px;font-weight:700;letter-spacing:3px;background:color-mix(in srgb,currentColor 12%,transparent)}`;

  const chosen = () => q.copies.filter(c => sel.has(c.instance));

  function copyHtml(c, i) {
    const name = c.serial ? '#' + n(c.serial) : L(`Copie ${i + 1}`, `Copy ${i + 1}`, `Exemplar ${i + 1}`);
    return `<label class="copy${sel.has(c.instance) ? ' sel' : ''}"><input type="checkbox" data-c="${esc(c.instance)}" ${sel.has(c.instance) ? 'checked' : ''} ${busy ? 'disabled' : ''}>
      <span>${name}<small class="${c.on ? 'on' : ''}">${c.on ? (c.price ? L(`En vente ${n(c.price)}`, `On sale ${n(c.price)}`, `Im Verkauf ${n(c.price)}`) : L('En vente', 'On sale')) : L('Pas en vente', 'Not on sale')}</small></span>
      <button class="mini" data-one="${esc(c.instance)}" ${busy ? 'disabled' : ''}>${c.on ? L('Retirer', 'Take off', 'Zurückziehen') : L('Vendre', 'Sell')}</button></label>`;
  }

  function live() {      // ce qui dépend du prix et des cases, sans redessiner le champ où l'on tape
    const $ = (s) => root.querySelector(s), k = chosen().length, off = chosen().filter(c => c.on).length, ok = price >= floor();
    const low = ok && price < q.rap;
    $('.net').className = 'net' + (low || (price && !ok) ? ' low' : '');
    $('.net').textContent = !price ? '' : !ok ? L(`Minimum ${n(floor())} R$ pour cet item.`, `Minimum ${n(floor())} R$ for this item.`, `Mindestens ${n(floor())} R$ für dieses Item.`)
      : L(`Tu touches ${n(net(price))} R$ par copie`, `You get ${n(net(price))} R$ per copy`, `Du bekommst ${n(net(price))} R$ pro Exemplar`) + (k > 1 ? L(`, ${n(net(price) * k)} R$ pour ${k}`, `, ${n(net(price) * k)} R$ for ${k}`, `, ${n(net(price) * k)} R$ für ${k}`) : '')
        + (low ? L(` · sous le RAP (${n(q.rap)})`, ` · below RAP (${n(q.rap)})`, ` · unter dem RAP (${n(q.rap)})`) : '');
    root.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.p) === price)));
    const go = $('.go'), offBtn = $('.off');
    if (go) {
      go.disabled = busy || !k || !ok; go.classList.toggle('sure', !!armed);
      go.textContent = armed ? L(`Sûr ? ${k} à ${n(price)} R$`, `Sure? ${k} at ${n(price)} R$`, `Sicher? ${k} für ${n(price)} R$`) : !k ? L('Vendre', 'Sell') : L(`Vendre ${k} à ${n(price)} R$`, `Sell ${k} at ${n(price)} R$`, `${k} für ${n(price)} R$ verkaufen`);
      offBtn.disabled = busy || !off; offBtn.textContent = !off ? L('Retirer', 'Take off', 'Zurückziehen') : L(`Retirer ${off}`, `Take off ${off}`, `${off} zurückziehen`);
    }
    const all = $('[data-all]');
    all.checked = k > 0 && k === q.copies.length; all.indeterminate = k > 0 && k < q.copies.length;
  }

  function draw() {
    const top = root.querySelector('.copies')?.scrollTop || 0, b = under(), cut = (pct) => Math.max(floor(), Math.floor((best() || q.rap) * (1 - pct / 100)));
    const chips = [[b, best() ? L('Le moins cher', 'Cheapest') : 'RAP'], [cut(5), '−5 %'], [cut(10), '−10 %'], ...(best() && q.rap ? [[q.rap, 'RAP']] : [])].filter(([p]) => p >= floor());
    root.innerHTML = `<style>${CSS}</style><section class="box" aria-label="${L('Vente rapide', 'Quick sell')}">
      <header><b>${L('Vente rapide', 'Quick sell')}</b><span>${L(`${q.owned} copies, ${onSale().length} en vente`, `${q.owned} copies, ${onSale().length} on sale`, `${q.owned} Exemplare, ${onSale().length} im Verkauf`)}${q.held ? L(`, ${q.held} en hold`, `, ${q.held} on hold`, `, ${q.held} im Hold`) : ''}</span>
        <button class="link" data-native>${native ? L('Masquer la liste de Roblox', 'Hide Roblox’s list') : L('Liste de Roblox', 'Roblox’s list')}</button></header>
      <div class="set"><label class="price"><input inputmode="numeric" autocomplete="off" value="${price || ''}" aria-label="${L('Ton prix', 'Your price')}" ${busy ? 'disabled' : ''}><i>R$</i></label>
        ${chips.map(([p, l]) => `<button class="chip" data-p="${p}" ${busy ? 'disabled' : ''}><b>${n(p)}</b><small>${l}</small></button>`).join('')}</div>
      <div class="net"></div>
      <div class="copies">${q.copies.map(copyHtml).join('')}</div>
      ${tsv ? `<form class="code"><span>${tsv.media === 'email' ? L('Roblox t’a envoyé un code par e-mail.', 'Roblox sent you a code by email.') : tsv.media === 'sms' ? L('Roblox t’a envoyé un code par SMS.', 'Roblox sent you a code by SMS.') : L('Entre le code de ton application d’authentification.', 'Enter the code from your authenticator app.')}</span><input inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="${L('Code de vérification', 'Verification code')}"><button class="go2 mini" type="submit">${L('Valider', 'Confirm')}</button><button class="mini" type="button" data-nocode>${L('Annuler', 'Cancel')}</button></form>` : ''}
      <footer><label class="all"><input type="checkbox" data-all ${busy ? 'disabled' : ''}>${L('Tout', 'All')}</label><span class="msg ${note?.k || ''}" role="status">${esc(note?.text || '')}</span>
        ${busy ? `<button class="stop" data-stop>${L('Arrêter', 'Stop')}</button>` : '<button class="off"></button><button class="go"></button>'}</footer></section>`;
    root.querySelector('.copies').scrollTop = top;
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

  async function run(copies, off) {
    if (busy || !copies.length) return;
    const it = item(), at = keyOf(it), p = price, ids = copies.map(c => c.instance);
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
    const fresh = await ask({ type: 'ronote:sale-copies', ...it });
    busy = false;
    if (keyOf(item()) !== at) return;
    if (fresh?.quote) q = fresh.quote;
    sel = new Set();
    note = fail ? { text: fail, k: 'bad' } : { text: off ? L(good > 1 ? `${good} copies retirées de la vente` : 'Copie retirée de la vente', `${good} taken off sale`, `${good} aus dem Verkauf genommen`) : L(`${good} en vente à ${n(p)} R$`, `${good} on sale at ${n(p)} R$`, `${good} im Verkauf für ${n(p)} R$`), k: 'ok' };
    draw();
  }

  function bind() {
    root.addEventListener('click', (e) => {
      if (!e.isTrusted || !q) return;
      const on = (s) => e.target.closest(s);
      if (on('[data-stop]')) { stop = true; say(L('Arrêt…', 'Stopping…')); return; }
      if (on('[data-native]')) { if (changed && !native) { location.reload(); return; } native = !native; fold(); draw(); return; }
      if (busy) return;
      const one = on('[data-one]'), chip = on('[data-p]');
      if (!on('.go')) armed = '';
      if (one) {
        e.preventDefault();
        const c = q.copies.find(x => x.instance === one.dataset.one);
        if (c.on) run([c], true);
        else if (price < floor()) live();
        else if (price < q.rap && !one.dataset.sure) { one.dataset.sure = '1'; one.textContent = L('À perte ?', 'At a loss?'); } else run([c], false);
      } else if (chip) { price = Number(chip.dataset.p); root.querySelector('.price input').value = price; live(); } else if (on('.go')) {
        const list = chosen(), sig = list.length + ':' + price;
        // Plusieurs copies, ou à perte : un second clic.
        if ((list.length > 1 || price < q.rap) && armed !== sig) { armed = sig; live(); } else run(list, false);
      } else if (on('.off')) run(chosen().filter(c => c.on), true);
    });
    root.addEventListener('input', (e) => { if (e.target.matches('.price input')) { price = Number(e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10)) || 0; armed = ''; live(); } });
    root.addEventListener('change', (e) => {
      const c = e.target.dataset?.c;
      if (c) { if (e.target.checked) sel.add(c); else sel.delete(c); e.target.closest('.copy').classList.toggle('sel', e.target.checked); } else if (e.target.matches('[data-all]')) {
        sel = new Set(e.target.checked ? q.copies.map(x => x.instance) : []);
        root.querySelectorAll('[data-c]').forEach(i => { i.checked = sel.has(i.dataset.c); i.closest('.copy').classList.toggle('sel', i.checked); });
      } else return;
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
  function remove() { if (host) { fold(true); host.remove(); } host = root = q = null; key = ''; }

  async function tick() {
    timer = null;
    try { if (!B.runtime?.id) throw 0; } catch { observer.disconnect(); remove(); return; }
    const it = enabled && item();
    if (!it) { remove(); return; }
    const k = keyOf(it), list = document.querySelector(LIST);
    if (key && key !== k) { remove(); retryAt = 0; }
    if (!list?.querySelector('.item-details-limited-inventory-row')) return;
    if (host) { if (!host.isConnected) place(list); return; }
    if (asking || Date.now() < retryAt) return;
    asking = true;
    const res = await ask({ type: 'ronote:sale-copies', ...it });
    asking = false;
    if (keyOf(item()) !== k) { schedule(); return; }
    if (!res?.quote) { retryAt = Date.now() + 20000; setTimeout(schedule, 20100); return; }   // Roblox freine : sa liste reste là
    if (!res.quote.copies.length) { retryAt = Infinity; return; }                              // tout est en hold
    q = res.quote; key = k; price = Math.max(floor(), under()); note = null; armed = ''; changed = false; native = false; stop = false;
    sel = new Set(free().map(c => c.instance));
    host = document.createElement('div'); host.dataset.rn = 'item-sell';
    root = host.attachShadow({ mode: 'closed' });
    bind(); draw(); place(document.querySelector(LIST) || list);
  }
  function place(list) { (list.closest('#item-details-limited-inventory-container') || list).before(host); fold(); }
  function schedule() { if (!timer) timer = setTimeout(tick, 200); }

  const observer = new MutationObserver(() => { if (host ? !host.isConnected : document.querySelector(LIST)) schedule(); });
  const read = (s) => { enabled = s?.quickSell !== false; schedule(); };
  B.storage?.local?.get('settings').then(g => read(g?.settings)).catch(() => {});
  B.storage?.onChanged?.addListener((c, area) => { if (area === 'local' && c.settings) read(c.settings.newValue); });
  const opts = { childList: true, subtree: true };
  if (globalThis.RoNoteRoute) globalThis.RoNoteRoute.watch(observer, () => !!item(), opts, schedule); else observer.observe(document.documentElement, opts);
})();
