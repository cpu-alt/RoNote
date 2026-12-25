/**
 * MES ITEMS : LA VENTE EN LOT (25 déc.)
 *
 * Tous mes items, du plus petit au plus gros, chacun avec son prix. On coche, une règle remplit les prix (sous le
 * meilleur prix, au RAP, ou le même pour tous), et un bouton met toutes les copies en vente, ou les retire.
 * Une confirmation avec les totaux d'abord (« ça arrive vite une bêtise »), puis un item à la fois : le popup mène la
 * file, le fermer l'arrête après l'item en cours.
 */
import { t } from '../common/i18n.js';
import { ic } from '../common/icons.js';
import { escapeHtml, sleep } from '../common/utils.js';
import { send } from '../common/ui.js';
import { askTwoStepCode } from './twostep.js';
import { captureFocus, releaseFocus } from './overlay.js';

const exact = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
const RULES = [['bp0', '−1 R$'], ['bp5', '−5 %'], ['bp10', '−10 %'], ['rap', 'RAP'], ['same', 'Même prix']];
const UNDER = [0, 1000, 5000, 10000];
const base = (r) => r.value || r.rap || 0;

/** Le prix qu'une règle donne à un item. 0 : la règle ne sait pas. Exposé pour les tests. */
export function rulePrice(r, rule, same = 0) {
  if (rule === 'same') return same;
  if (rule === 'rap') return r.rap || 0;
  const from = r.bp || base(r), pct = Number(rule.slice(2));
  // Personne ne le vend : au prix de référence, il n'y a personne à battre.
  return from ? Math.max(1, pct ? Math.floor(from * (1 - pct / 100)) : r.bp ? from - 1 : from) : 0;
}
/** Ce que la sélection rapporte, frais Roblox déduits (30 %, 1 R$ au moins par copie). Exposé pour les tests. */
export function lotTotals(jobs) {
  let copies = 0, net = 0, loss = 0;
  for (const j of jobs) { copies += j.count; net += j.count * Math.max(0, j.price - Math.max(1, Math.floor(j.price * 0.3))); if (j.price < j.r.rap) loss++; }
  return { items: jobs.length, copies, net, loss };
}

/** Un item jusqu'au bout : attend si Roblox freine, demande le code s'il le faut, reprend là où il en était. */
export async function runJob(msg, { ask = send, code = askTwoStepCode, wait = sleep, stopped = () => false, onWait = () => {} } = {}) {
  let done = [];
  for (let turn = 0; turn < 30; turn++) {
    let res = await ask({ ...msg, done }).catch((e) => ({ error: String(e?.message || e) }));
    for (let n = 0; res?.twoStep && n < 5; n++) res = await code(res.twoStep);
    if (res?.done) done = res.done;
    if (!res?.wait) return res || { error: t('La mise en vente a échoué.') };
    onWait(res.wait);
    for (let s = 0; s < res.wait && !stopped(); s++) await wait(1000);
    if (stopped()) return { cancelled: true };
  }
  return { error: t('Roblox freine trop. Réessaie dans quelques minutes.') };
}

const sel = new Set(), typed = new Map(), qty = new Map(), state = new Map();
let rule = 'bp0', same = 0, under = 0, desc = false, busy = false, stop = false;

const priceOf = (r) => typed.get(r.key) ?? rulePrice(r, rule, same);
const countOf = (r) => Math.min(r.count || 1, qty.get(r.key) ?? (r.count || 1));

export function shownItems(items, { match = () => true, max = under, down = desc } = {}) {
  return items.filter(r => match(r) && (!max || base(r) <= max)).sort((a, b) => (down ? base(b) - base(a) : base(a) - base(b)));
}

const chips = (attr, list, on) => list.map(([k, l]) => `<button role="radio" aria-checked="${k === on}" ${attr}="${k}">${l}</button>`).join('');

function rowHtml(r, mine) {
  const p = priceOf(r), st = state.get(r.key), many = r.count > 1;
  return `<div class="ms-row${sel.has(r.key) ? ' on' : ''}" data-ms-row="${escapeHtml(r.key)}">
    <input type="checkbox" data-ms-sel ${sel.has(r.key) ? 'checked' : ''} aria-label="${escapeHtml(r.name)}">
    <span class="mi-img">${r.thumb ? `<img src="${escapeHtml(r.thumb)}" alt="" width="34" height="34" loading="lazy" decoding="async">` : `<span class="nc-ph">${escapeHtml((r.acronym || r.name || '?').slice(0, 2))}</span>`}</span>
    <span class="mi-id"><b title="${escapeHtml(r.name)}">${escapeHtml(r.name)}</b>
      <small>${st ? `<em class="${st.k}">${escapeHtml(st.text)}</em>` : mine ? `<em class="ok">${t('En vente à {n} R$', { n: exact(mine.price) })}</em>` : `RAP ${exact(r.rap)}${r.bp ? ` · ${t('Meilleur')} ${exact(r.bp)}` : ''}`}</small></span>
    ${many ? `<label class="ms-n" title="${escapeHtml(t('Copies à vendre'))}">×<input type="text" inputmode="numeric" data-ms-qty value="${countOf(r)}" aria-label="${escapeHtml(t('Copies à vendre'))}"></label>` : '<span></span>'}
    <label class="ms-p${p && p < r.rap ? ' low' : ''}"><input type="text" inputmode="numeric" data-ms-price value="${p || ''}" placeholder="0" aria-label="${escapeHtml(t('Ton prix'))}"><i>R$</i></label>
    <span class="ms-act"><button class="mi-sell" data-ms-one ${busy ? 'disabled' : ''}>${mine ? t('Changer') : t('Vendre')}</button><button class="ms-off" data-ms-off ${busy ? 'disabled' : ''} title="${escapeHtml(t('Retirer de la vente'))}" aria-label="${escapeHtml(t('Retirer de la vente'))}">${ic('x')}</button></span>
  </div>`;
}

const jobsOf = (items) => items.filter(r => sel.has(r.key)).map(r => ({ r, price: priceOf(r), count: countOf(r) }));

function footHtml(items) {
  const jobs = jobsOf(items), sum = lotTotals(jobs), ok = jobs.length && jobs.every(j => j.price > 0 && j.count > 0);
  if (busy) return `<span class="ms-sum" role="status"></span><button class="ms-stop" data-ms-stop>${t('Arrêter')}</button>`;
  return `<span class="ms-sum">${jobs.length ? `<b>${t('{n} copies', { n: exact(sum.copies) })}</b><small>${t('tu touches {n} R$', { n: exact(sum.net) })}</small>` : `<small>${t('Coche des items, ou « Tout »')}</small>`}</span>
    <button class="ms-ghost" data-ms-alloff ${jobs.length ? '' : 'disabled'}>${t('Retirer')}</button>
    <button class="tsv-ok" data-ms-go ${ok ? '' : 'disabled'}>${t('Mettre en vente')}</button>`;
}

export function bulkHtml(items, listed) {
  const all = items.length > 0 && items.every(r => sel.has(r.key));
  return `<div class="ms-bar"><span class="ms-l">${t('Sous le meilleur prix')}</span>
      <div class="pf-seg" role="radiogroup" aria-label="${escapeHtml(t('Prix'))}">${chips('data-ms-rule', RULES.map(([k, l]) => [k, t(l)]), rule)}</div>
      ${rule === 'same' ? `<label class="ms-p ms-same"><input type="text" inputmode="numeric" data-ms-same value="${same || ''}" placeholder="${escapeHtml(t('Prix de chaque copie'))}" aria-label="${escapeHtml(t('Prix de chaque copie'))}"><i>R$</i></label>` : ''}</div>
    <div class="ms-bar ms-line"><label class="ms-all"><input type="checkbox" data-ms-all ${all ? 'checked' : ''}> ${t('Tout')} (${items.length})</label>
      <div class="pf-seg" role="radiogroup" aria-label="${escapeHtml(t('Value maximum'))}">${chips('data-ms-under', UNDER.map(n => [n, n ? `≤ ${n / 1000}k` : t('Tous')]), under)}</div>
      <button class="mi-all" data-ms-sort>${desc ? t('Gros d’abord') : t('Petits d’abord')}</button></div>
    <div class="mi-list ms-list">${items.map(r => rowHtml(r, listed[r.key])).join('')}</div>
    <div class="ms-foot">${footHtml(items)}</div>`;
}

/** Le dernier mot avant une vraie mise en vente : combien, pour combien, et ce qui part à perte. */
function confirmLot(jobs) {
  const sum = lotTotals(jobs), low = jobs.filter(j => j.price < j.r.rap);
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'tsv-modal';
    wrap.innerHTML = `<div class="tsv-box mi-sd" role="dialog" aria-modal="true" aria-label="${escapeHtml(t('Mettre en vente'))}">
      <div class="tsv-head mi-sd-head">${ic('percent')}<div><b>${t('Mettre {n} copies en vente ?', { n: exact(sum.copies) })}</b><span>${t('{n} items différents', { n: exact(sum.items) })}</span></div></div>
      <div class="mi-sd-body"><div class="mi-sd-net">${t('Si tout se vend, tu touches {n} R$ (frais Roblox 30 %)', { n: `<b>${exact(sum.net)}</b>` })}</div>
        ${low.length ? `<div class="mi-sd-warn bad">${t('{n} items sous leur RAP :', { n: low.length })} ${escapeHtml(low.slice(0, 4).map(j => `${j.r.name} (${exact(j.price)} / ${exact(j.r.rap)})`).join(', '))}${low.length > 4 ? '…' : ''}</div>` : ''}
        <div class="mi-sd-net">${t('Garde RoNote ouvert jusqu’à la fin.')}</div></div>
      <div class="tsv-foot"><span class="tsv-err"></span><button class="tsv-link" type="button" data-cancel>${t('Annuler')}</button><button class="tsv-ok" type="button">${t('Mettre en vente')}</button></div></div>`;
    const end = (ok) => { wrap.remove(); releaseFocus(wrap); resolve(ok); };
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(false); } });
    wrap.querySelector('.tsv-ok').onclick = () => end(true);
    wrap.querySelector('[data-cancel]').onclick = () => end(false);
    document.body.appendChild(wrap);
    captureFocus(wrap, '[data-cancel]');
  });
}

/**
 * Branche la liste. `ctx` : { root, active(), items() (déjà filtrés), listed(), keep(key, prix), paint() }.
 */
export function bindBulk(ctx) {
  const { root } = ctx, find = (el) => { const row = el.closest('[data-ms-row]'); return row && ctx.items().find(r => r.key === row.dataset.msRow); };
  const foot = () => { const f = root.querySelector('.ms-foot'); if (f && !busy) f.innerHTML = footHtml(ctx.items()); };
  const redraw = (r) => { const row = [...root.querySelectorAll('[data-ms-row]')].find(x => x.dataset.msRow === r.key); if (row) row.outerHTML = rowHtml(r, ctx.listed()[r.key]); };
  const say = (text) => { const s = root.querySelector('.ms-foot .ms-sum'); if (s) s.textContent = text; };

  async function run(jobs, off = false) {
    if (busy || !jobs.length) return;
    busy = true; stop = false; state.clear(); ctx.paint();
    let good = 0, bad = 0, inRow = 0;
    // Les identifiants de vente de tous les items en une requête, au lieu d'une chacun.
    if (jobs.length > 1) await send({ type: 'ronote:sell-prep', items: jobs.map(j => ({ kind: j.r.kind, id: j.r.id })) }).catch(() => null);
    for (const [n, j] of jobs.entries()) {
      if (stop) break;
      say(`${n + 1}/${jobs.length} · ${j.r.name}`);
      state.set(j.r.key, { k: 'run', text: t('En cours…') }); redraw(j.r);
      const res = await runJob({ type: 'ronote:sell-many', kind: j.r.kind, id: j.r.id, price: j.price, count: j.count, off },
        { stopped: () => stop, onWait: (s) => say(t('Roblox freine : reprise dans {n} s', { n: s })) });
      if (res.ok && !res.total && res.kept?.length) {      // que des numéros rares : gardés, ce n'est pas un refus
        sel.delete(j.r.key); inRow = 0;
        state.set(j.r.key, { k: 'run', text: t('gardé : #{n}', { n: res.kept.join(', #') }) });
      } else if (res.ok) {
        good++; inRow = 0; sel.delete(j.r.key);
        ctx.keep(j.r.key, off ? 0 : j.price);
        state.set(j.r.key, { k: 'ok', text: off ? (res.total ? t('Retiré de la vente') : t('Pas en vente')) : t('{n} en vente à {p} R$', { n: res.total, p: exact(j.price) }) + (res.kept?.length ? ` · ${t('gardé : #{n}', { n: res.kept.join(', #') })}` : '') });
      } else if (res.cancelled) { state.delete(j.r.key); stop = true; } else {
        bad++; inRow++;
        state.set(j.r.key, { k: 'bad', text: res.error || t('La mise en vente a échoué.') });
        if (inRow >= 4) stop = true;      // quatre refus de suite : ce n'est plus l'item, c'est le compte ou Roblox
      }
      redraw(j.r);
    }
    busy = false;
    if (!ctx.active()) return;
    ctx.paint();
    say(bad ? t('{a} réussis, {b} refusés', { a: good, b: bad }) : t('{n} items : c’est fait', { n: good }));
  }

  root.addEventListener('change', (e) => {
    if (!ctx.active()) return;
    if (e.target.matches('[data-ms-all]')) { for (const r of ctx.items()) if (e.target.checked) sel.add(r.key); else sel.delete(r.key); ctx.paint(); } else if (e.target.matches('[data-ms-sel]')) {
      const r = find(e.target);
      if (e.target.checked) sel.add(r.key); else sel.delete(r.key);
      e.target.closest('.ms-row').classList.toggle('on', e.target.checked);
      root.querySelector('[data-ms-all]').checked = ctx.items().every(x => sel.has(x.key));
      foot();
    }
  });
  root.addEventListener('input', (e) => {
    if (!ctx.active() || !e.target.matches('[data-ms-price], [data-ms-qty], [data-ms-same]')) return;
    const n = Number(e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10)) || 0;
    if (e.target.matches('[data-ms-same]')) {
      same = n; typed.clear();
      for (const r of ctx.items()) redraw(r);
    } else {
      const r = find(e.target);
      if (e.target.matches('[data-ms-price]')) { typed.set(r.key, n); e.target.parentElement.classList.toggle('low', n > 0 && n < r.rap); } else qty.set(r.key, n);
      // Toucher au prix, c'est vouloir le vendre.
      if (n && !sel.has(r.key)) { sel.add(r.key); const row = e.target.closest('.ms-row'); row.classList.add('on'); row.querySelector('[data-ms-sel]').checked = true; }
    }
    foot();
  });
  root.addEventListener('click', async (e) => {
    if (!ctx.active()) return;
    const on = (q) => e.target.closest(q);
    if (on('[data-ms-stop]')) { stop = true; say(t('Arrêt après l’item en cours…')); return; }
    if (busy) return;
    const b = on('[data-ms-rule], [data-ms-under], [data-ms-sort]');
    if (b) {
      if (b.dataset.msRule) { rule = b.dataset.msRule; typed.clear(); } else if (b.dataset.msUnder) under = Number(b.dataset.msUnder); else desc = !desc;
      ctx.paint();
      if (b.dataset.msRule === 'same') root.querySelector('[data-ms-same]')?.focus();
    } else if (on('[data-ms-go]')) { const jobs = jobsOf(ctx.items()); if (await confirmLot(jobs)) run(jobs); } else if (on('[data-ms-alloff]')) run(jobsOf(ctx.items()), true);
    else if (on('[data-ms-off]')) { const r = find(e.target); run([{ r, price: 0, count: r.count || 1 }], true); } else if (on('[data-ms-one]')) {
      const r = find(e.target), job = { r, price: priceOf(r), count: countOf(r) }, btn = on('[data-ms-one]');
      if (!job.price || !job.count) return;
      // Un seul clic, sauf à perte : là, un second.
      if (job.price < r.rap && !btn.dataset.sure) { btn.dataset.sure = '1'; btn.textContent = t('À perte ?'); return; }
      run([job]);
    }
  });
}
