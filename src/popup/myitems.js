/**
 * ==========================================================================
 *  MES ITEMS : LE BEST PRICE DE CE QUE JE POSSÈDE (24 novembre)
 * --------------------------------------------------------------------------
 *  Comme le panneau d'un compte suivi sur Discord : pour chaque item de mon
 *  inventaire, le moins cher en vente au catalogue Roblox (best price) et le
 *  ratio best price / RAP. Un ratio haut = l'item se revend bien au-dessus de
 *  son RAP. Insider et Elite (le serveur refuse les autres : `lockHtml`).
 *
 *  Rapide : une seule liste (`/ext/v1/bestprices`, gardée 60 s par le worker
 *  et le serveur), croisée ici avec l'inventaire du Portefeuille déjà en
 *  mémoire (`report.items`, RAP et vignettes compris). Aucun appel à Roblox.
 * ==========================================================================
 */
import { t } from '../common/i18n.js';
import { ic } from '../common/icons.js';
import { fmtNum, escapeHtml } from '../common/utils.js';
import { send } from '../common/ui.js';
import { toolHead, countHtml } from './deals.js';
import { lockHtml } from './lock.js';
import { askTwoStepCode } from './twostep.js';
import { bindBulk, bulkHtml, runJob, shownItems } from './sellmany.js';
import { captureFocus, releaseFocus } from './overlay.js';

const KEY = 'ronote.myitems';
const MINS = [0, 1.2, 1.5, 2];
const SORTS = [['ratio', 'Ratio'], ['gain', 'Profit'], ['bp', 'Prix'], ['value', 'Value']];
let query = '';            // la recherche par nom (non gardée : on rouvre sur tout l'inventaire)
const pick = () => {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* privé */ }
  return { min: MINS.includes(p.min) ? p.min : 0, sort: SORTS.some(([k]) => k === p.sort) ? p.sort : 'ratio', all: !!p.all, bulk: !!p.bulk };
};
const write = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* privé */ } };

/*
 * 7 déc. (« afficher les items déjà listés au meilleur prix au lieu de pouvoir encore modifier le prix ») :
 * le prix de ce que j'ai mis en vente d'ici, gardé dans le popup (aucune requête Roblox de plus pour
 * la liste). Comparé au best price de Neuronal : égal ou plus bas, c'est moi le moins cher.
 */
const LISTED = 'ronote.myitems.listed';
const listed = () => { try { return JSON.parse(localStorage.getItem(LISTED)) || {}; } catch { return {}; } };
const keep = (key, price) => {
  const all = listed();
  if (price > 0) all[key] = { price, at: Date.now() }; else delete all[key];
  try { localStorage.setItem(LISTED, JSON.stringify(all)); } catch { /* privé */ }
};

/** 'best' : ma copie est la moins chère ; 'beaten' : quelqu'un vend moins cher ; null : rien en vente d'ici. Exposé pour les tests. */
export function saleState(r, mine) {
  if (!(mine?.price > 0)) return null;
  return !r.bp || mine.price <= r.bp ? 'best' : 'beaten';
}

let last = null;          // la dernière réponse du worker
let report = null;        // l'inventaire du Portefeuille
let hidden = false;       // mode anonyme (montants masqués), comme le Portefeuille
// Masqué : un faux nombre fixe et flouté (popup.js `amount`), rien du vrai ne reste dans la page.
const money = (n) => (hidden ? `<span class="amt" aria-label="${t('montant masqué')}">${fmtNum(8880000)}</span>` : fmtNum(n));

/** Mes items en vente, avec ratio et gain (best price − RAP, par copie). Exposé pour les tests. */
export function rowsOf(items, prices) {
  const rows = [], idle = [];
  for (const i of items || []) {
    // un visage est rangé sous son bundle : son ancien asset est l'id que connaît le catalogue
    const bp = prices[String(i.id)] || (i.faceAssetId && prices[String(i.faceAssetId)]) || 0;
    if (!bp || !(i.rap > 0)) { idle.push({ ...i, bp: 0, ratio: 0, gain: 0 }); continue; }
    rows.push({ ...i, bp, ratio: bp / i.rap, gain: bp - i.rap });
  }
  return { rows, unlisted: idle.length, idle };
}

/** Le bandeau du haut : ce que vaut ce qui se revend, et ce qu'on y gagnerait au best price. */
export function totalsOf(rows) {
  let worth = 0, profit = 0, above = 0;
  for (const r of rows) {
    const n = r.count || 1;
    worth += r.bp * n;
    if (r.gain > 0) { profit += r.gain * n; above += 1; }
  }
  return { worth, profit, above };
}

const matches = (r, q) => !q || String(r.name || '').toLowerCase().includes(q)
  || String(r.acronym || '').toLowerCase() === q || String(r.id) === q;

const chip = (attr, v, label, on) => `<button role="radio" aria-checked="${on}" ${attr}="${v}">${label}</button>`;

function rowHtml(r, mine) {
  const st = saleState(r, mine);
  const img = r.thumb ? `<img src="${escapeHtml(r.thumb)}" alt="" width="34" height="34" loading="lazy" decoding="async">`
    : `<span class="nc-ph">${escapeHtml((r.acronym || r.name || '?').slice(0, 2))}</span>`;
  const url = r.kind === 'bundle' ? `https://www.roblox.com/bundles/${r.id}` : `https://www.roblox.com/catalog/${r.id}`;
  const tone = r.ratio >= 1.5 ? 'hot' : r.ratio >= 1 ? 'up' : 'down';
  return `<div class="mi-row">
    <button class="mi-open" data-open="${url}" title="${escapeHtml(t('Ouvrir sur Roblox'))}">
      <span class="mi-img">${img}${r.count > 1 ? `<i class="nc-n">×${r.count}</i>` : ''}</span>
      <span class="mi-id"><b>${escapeHtml(r.name)}</b><small>RAP ${money(r.rap)}${r.value > 0 && r.value !== r.rap ? ` · Value ${money(r.value)}` : ''} · ${r.bp
        ? `${t('Meilleur prix')} <b>${money(r.bp)}</b>` : t('personne ne le vend')}</small></span>
      ${r.bp ? `<span class="mi-num"><b class="mi-ratio ${tone}">x${r.ratio.toFixed(2)}</b><small class="${r.gain >= 0 ? 'win' : 'loss'}">${r.gain >= 0 ? '+' : '−'}${money(Math.abs(r.gain))}</small></span>`
        : `<span class="mi-num"><b class="mi-ratio solo">${t('Seul')}</b></span>`}
    </button>
    ${st ? `<span class="mi-listed ${st}"><small>${st === 'best' ? t('Meilleur prix ✓') : t('Dépassé')}</small><b>${money(mine.price)}</b>
      <button class="mi-edit" data-mi-sell="${escapeHtml(r.key)}" data-mi-edit>${t('Modifier le prix')}</button>
      <button class="mi-edit" data-mi-off="${escapeHtml(r.key)}">${t('Retirer')}</button></span>`
      : `<button class="mi-sell" data-mi-sell="${escapeHtml(r.key)}">${t('Vendre')}</button>`}
  </div>`;
}

/**
 * La vente (24 nov.) : « confirmation avant de vraiment mettre en vente, parce que ça arrive vite une
 * bêtise ». Le devis d'abord (copies libres, plancher, frais), le prix modifiable avec ce que je touche,
 * un avertissement sous le RAP ou sous le best price (et alors un second clic), puis la 2SV si Roblox la demande.
 */
/** 7 déc. : les boutons rapides sous le meilleur prix (0 = juste 1 R$ en dessous). */
export const QUICK = [0, 5, 10, 15, 20];
/** Le prix d'un bouton rapide : `pct` % sous `base`, arrondi vers le bas, jamais sous le plancher. Exposé pour les tests. */
export function quickPrice(base, pct, floor = 0) {
  if (!(base > 0)) return 0;
  return Math.max(floor, 1, pct ? Math.floor(base * (1 - pct / 100)) : base - 1);
}

/**
 * Le curseur de prix : de 30 % sous le plus bas des repères (RAP, value, meilleur prix) à 20 % au-dessus
 * du plus haut, et la position de chaque repère en % de la largeur. Exposé pour les tests.
 */
export function scaleOf(refs) {
  const v = refs.map(m => m.n).filter(n => n > 0);
  if (!v.length) return null;
  const lo = Math.max(1, Math.floor(Math.min(...v) * 0.7)), hi = Math.ceil(Math.max(...v) * 1.2);
  const at = (n) => Math.min(100, Math.max(0, Math.round((n - lo) / (hi - lo || 1) * 1000) / 10));
  return { lo, hi, at, marks: refs.filter(m => m.n > 0).map(m => ({ ...m, at: at(m.n) })) };
}

function sellDialog(r, edit = false) {
  return new Promise((resolve) => {
    const mine = listed()[r.key];
    const wrap = document.createElement('div');
    wrap.className = 'tsv-modal';
    wrap.innerHTML = `<div class="tsv-box mi-sd" role="dialog" aria-modal="true" aria-label="${escapeHtml(t('Mettre en vente'))}">
      <div class="tsv-head mi-sd-head">${r.thumb ? `<img src="${escapeHtml(r.thumb)}" alt="" width="34" height="34">` : ic('percent')}<div><b></b><span>${t('Chargement…')}</span></div></div>
      <div class="mi-sd-body" hidden>
        <div class="mi-sd-refs"></div>
        <div class="mi-sd-scale" hidden></div>
        <label class="mi-sd-price"><span>${t('Ton prix')}</span><input type="text" inputmode="numeric" autocomplete="off"><i>R$</i></label>
        <div class="mi-sd-quick" role="group"></div>
        <div class="mi-sd-net"></div><div class="mi-sd-warn" role="alert"></div>
      </div>
      <div class="tsv-foot"><span class="tsv-err" role="alert"></span>
        <button class="tsv-link" type="button" data-cancel>${t('Annuler')}</button>
        <button class="tsv-ok" type="button" disabled>${t('Mettre en vente')}</button></div></div>`;
    wrap.querySelector('.tsv-head b').textContent = r.name;
    const mode = (on) => {
      edit = on;
      wrap.querySelector('[role=dialog]').setAttribute('aria-label', t(on ? 'Modifier le prix' : 'Mettre en vente'));
      wrap.querySelector('.tsv-ok').textContent = t(on ? 'Modifier le prix' : 'Mettre en vente');
    };
    mode(edit);
    document.body.appendChild(wrap);
    const $ = (q) => wrap.querySelector(q);
    const input = $('input'), ok = $('.tsv-ok'), err = $('.tsv-err'), sub = $('.tsv-head span');
    let q = null, busy = false, armed = '', picked = 0, sc = null;
    // la base des boutons rapides : le meilleur prix, sinon (personne ne vend) la value, sinon le RAP
    const base = r.bp || r.value || r.rap || 0;
    const baseName = r.bp ? 'Sous le meilleur prix' : r.value ? 'Sous la value' : 'Sous le RAP';
    const set = (n) => { input.value = String(n); picked = n; refresh(); input.focus(); };
    const short = (n) => fmtNum(n);
    const done = (res) => { wrap.remove(); releaseFocus(wrap); resolve(res); };
    const exact = (n) => Number(n).toLocaleString('en-US');   // une confirmation d'argent : jamais « 63k »
    const price = () => Number(input.value.replace(/\D/g, '')) || 0;
    const refresh = () => {
      const p = price();
      const net = Math.max(0, p - Math.max(q.minFee, Math.floor(p * q.fee / 100)));
      $('.mi-sd-net').innerHTML = p ? t('Tu touches {n} R$ (frais Roblox {f} %)', { n: `<b>${exact(net)}</b>`, f: q.fee }) : '';
      const warn = p && p < q.floor ? t('Minimum {n} R$ pour cet item.', { n: exact(q.floor) })
        : p && p < r.rap ? t('Sous le RAP ({n}) : tu vends à perte.', { n: exact(r.rap) })
        // déjà le moins cher : le best price, c'est ma propre copie, pas d'avertissement
        : p && r.bp && p < r.bp && p !== picked && saleState(r, mine) !== 'best' ? t('Sous le best price ({n}) : tu seras le moins cher.', { n: exact(r.bp) }) : '';
      $('.mi-sd-warn').textContent = warn;
      $('.mi-sd-warn').className = 'mi-sd-warn' + (p && p < r.rap ? ' bad' : '');
      // la jauge et le bouton rapide actif suivent le prix tapé
      if (sc) {   // le curseur suit le prix tapé, la bulle dit le prix
        const range = $('.mi-sd-range');
        if (document.activeElement !== range) range.value = String(p);
        const at = sc.at(p);
        $('.mi-sd-bubble').style.left = `clamp(22px, ${at}%, calc(100% - 22px))`;
        $('.mi-sd-bubble').textContent = p ? short(p) : '–';
        range.style.setProperty('--at', at + '%');
      }
      wrap.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.n) === p)));
      armed = '';
      ok.disabled = busy || !p || p < q.floor;
      ok.textContent = !p ? t(edit ? 'Modifier le prix' : 'Mettre en vente')
        : edit ? t('Changer pour {n} R$', { n: exact(p) }) : t('Vendre pour {n} R$', { n: exact(p) });
    };
    // un prix choisi d'un bouton rapide est voulu sous le meilleur prix : pas de second clic pour ça (seulement sous le RAP)
    const under = (p) => p < r.rap || (r.bp && p < r.bp && p !== picked && saleState(r, mine) !== 'best');
    async function submit() {
      const p = price();
      if (busy || !q || ok.disabled) return;
      // sous le RAP ou le best price : un second clic, on ne vend pas à perte par mégarde
      if (under(p) && armed !== String(p)) { armed = String(p); ok.textContent = t('Sûr ? Clique encore'); return; }
      busy = true; ok.disabled = true; ok.textContent = t('Mise en vente…'); err.textContent = '';
      let res = await send({ type: 'ronote:sell', kind: r.kind, id: r.id, price: p, edit }).catch((e) => ({ error: String(e?.message || e) }));
      if (res?.twoStep) res = await askTwoStepCode(res.twoStep);
      busy = false;
      if (res?.ok) { keep(r.key, res.price || p); done(res); return; }
      if (!res?.cancelled) err.textContent = res?.error || t('La mise en vente a échoué.');
      refresh();
    }
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-q], [data-ref]');
      if (b && !busy) set(Number(b.dataset.n));
    });
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 10); err.textContent = ''; if (q) refresh(); });
    wrap.addEventListener('keydown', (e) => {
      // Échap ne remonte jamais : pendant la mise en vente, il aurait fermé ce qui est derrière.
      if (e.key === 'Escape') { e.stopPropagation(); if (!busy) done({ cancelled: true }); }
      if (e.key === 'Enter' && e.target === input) { e.preventDefault(); submit(); }
    });
    ok.addEventListener('click', submit);
    $('[data-cancel]').addEventListener('click', () => !busy && done({ cancelled: true }));
    captureFocus(wrap, '[data-cancel]');   // Tab reste dans la fenêtre, le focus revient au bouton Vendre
    send({ type: 'ronote:sell', dry: true, kind: r.kind, id: r.id }).catch((e) => ({ error: String(e?.message || e) })).then((res) => {
      if (!wrap.isConnected) return;
      q = res?.quote;
      if (!q) { sub.textContent = res?.error || t('Impossible de lire tes copies.'); return; }
      // le prix que Roblox donne pour ma copie en vente l'emporte sur celui gardé ici
      if (q.listed?.price > 0 && q.listed.price !== mine?.price) keep(r.key, q.listed.price);
      if (!q.listed && mine) keep(r.key, 0);          // retirée de la vente (ou vendue) ailleurs : on oublie
      if (!edit && !q.copy && q.listed) mode(true);   // tout est déjà en vente : on change le prix au lieu de bloquer
      if (edit && !q.listed) { sub.textContent = t("Cet item n'est plus en vente."); return; }
      if (!edit && !q.copy) { sub.textContent = q.held ? t('Toutes tes copies sont en hold.') : t('Aucune copie à vendre.'); return; }
      const now = q.listed?.price || listed()[r.key]?.price || 0;
      sub.textContent = edit ? (now ? t('En vente à {n} R$', { n: exact(now) }) : t('Une copie en vente'))
        : t('{n} copie(s) vendable(s) · une seule part en vente', { n: q.owned - q.held - q.onSale }) + (q.copy.serial ? ` · ${q.copy.rare ? '★ ' : ''}#${q.copy.serial}` : '');   // le numéro qui part
      $('.mi-sd-body').hidden = false;
      const ref = (k, label, n) => n > 0 ? `<button type="button" class="mi-sd-ref ${k}" data-ref data-n="${n}" title="${escapeHtml(t('Mettre ce prix'))}"><small>${t(label)}</small><b>${short(n)}</b></button>` : '';
      $('.mi-sd-refs').innerHTML = ref('bp', 'Meilleur prix', r.bp) + ref('rap', 'RAP', r.rap) + (r.value !== r.rap ? ref('value', 'Value', r.value) : '');
      $('.mi-sd-quick').setAttribute('aria-label', t(baseName));
      // le curseur : rouge sous le RAP (à perte), vert jusqu'au meilleur prix (le moins cher), gris au-dessus
      sc = scaleOf([{ k: 'rap', n: r.rap }, { k: 'value', n: r.value !== r.rap ? r.value : 0 }, { k: 'bp', n: r.bp }]);
      if (sc) {
        const rapAt = r.rap > 0 ? sc.at(r.rap) : 0, bpAt = r.bp ? sc.at(r.bp) : 100;
        const box = $('.mi-sd-scale');
        box.hidden = false;
        box.innerHTML = `<span class="mi-sd-bubble"></span>
          <input type="range" class="mi-sd-range" min="${sc.lo}" max="${sc.hi}" step="1" aria-label="${escapeHtml(t('Ton prix'))}"
            style="--rap:${rapAt}%;--bp:${bpAt}%">
          <div class="mi-sd-marks">${sc.marks.map(m => `<i class="mk ${m.k}" style="left:${m.at}%"></i>`).join('')}</div>
          <div class="mi-sd-legend">${sc.marks.map(m => `<span class="${m.k}" style="left:clamp(30px, ${m.at}%, calc(100% - 30px))">${m.k === 'bp' ? t('Meilleur prix') : m.k === 'rap' ? 'RAP' : 'Value'}</span>`).join('')}</div>`;
        $('.mi-sd-range').addEventListener('input', (e) => { input.value = e.target.value; picked = 0; refresh(); });
      }
      $('.mi-sd-quick').innerHTML = base ? `<small>${t(baseName)}</small>` + QUICK.map(pct => {
        const n = quickPrice(base, pct, q.floor);
        return `<button type="button" data-q data-n="${n}" title="${exact(n)} R$"><b>${pct ? `−${pct} %` : '−1 R$'}</b><small>${short(n)}</small></button>`;
      }).join('') : '';
      // dépassé : juste sous le nouveau best price ; sinon le prix actuel, à retoucher
      const start = edit ? (r.bp && now > r.bp ? r.bp - 1 : now) : 0;
      input.value = String(Math.max(q.floor, start || (r.bp ? r.bp - 1 : r.value || r.rap || 0)));
      if (!edit && r.bp) picked = Number(input.value);   // la suggestion = le bouton « −1 R$ »
      refresh();
      input.select(); input.focus();
    });
  });
}

function empty(title, text) {
  return `<div class="empty"><div class="empty-ic">${ic('percent')}</div><b>${t(title)}</b>${text ? `<span>${t(text)}</span>` : ''}</div>`;
}

/** Les items de la vente en lot : tout l'inventaire, vendu par quelqu'un ou non. */
function bulkItems() {
  const { rows, idle } = rowsOf(report?.items, last?.data?.prices || {}), q = query.trim().toLowerCase();
  return shownItems([...rows, ...idle], { match: r => matches(r, q) });
}

function paint(root) {
  const p = pick();
  const head = (count) => `<div class="pf-head">${toolHead('myitems', count == null ? '' : countHtml(count, t('{n} objets', { n: count })))}
    <div class="pf-seg mi-mode" role="radiogroup" aria-label="${escapeHtml(t('Mes items'))}">${chip('data-mi-mode', '', t('Meilleur prix'), !p.bulk)}${chip('data-mi-mode', 1, t('Vente en lot'), p.bulk)}</div>
    ${p.bulk ? '' : `<div class="pf-bar"><div class="pf-seg" role="radiogroup" aria-label="${escapeHtml(t('Ratio minimum'))}">${MINS.map(m =>
      chip('data-mi-min', m, m ? 'x' + m + '+' : t('Tous'), m === p.min)).join('')}</div>
      <div class="pf-seg" role="radiogroup" aria-label="${escapeHtml(t('Tri'))}">${SORTS.map(([k, l]) => chip('data-mi-sort', k, t(l), k === p.sort)).join('')}</div></div>`}
    <div class="pf-bar dl-search"><input type="search" data-mi-q placeholder="${escapeHtml(t('Chercher un item (nom, initiales ou id)'))}"
      value="${escapeHtml(query)}" aria-label="${escapeHtml(t('Chercher un item'))}" autocomplete="off" spellcheck="false">
      ${p.bulk ? '' : `<button class="mi-all" role="switch" aria-checked="${p.all}" data-mi-all>${t('Pas en vente aussi')}</button>`}</div></div>`;
  if (!last) { root.innerHTML = head(null) + `<div class="pf-list">${'<div class="pf-skel"></div>'.repeat(4)}</div>`; return; }
  if (last.locked) { root.innerHTML = head(null) + lockHtml(last); return; }
  if (!last.data) {
    root.innerHTML = head(null) + (last.off ? empty('Fiches Neuronal coupées', 'Active « Fiches Neuronal » dans Réglages › Valeurs.')
      : empty('Neuronal est injoignable.', ''));
    return;
  }
  if (!report?.items?.length) { root.innerHTML = head(null) + empty('Inventaire pas encore lu', 'Ouvre le Portefeuille une fois, puis reviens ici.'); return; }
  if (p.bulk) {
    if (!last.elite) { root.innerHTML = head(null) + lockHtml({ ...last, locked: 'elite' }); return; }
    // Les prix s'y tapent : impossible à flouter sans mentir.
    if (hidden) { root.innerHTML = head(null) + empty('Montants masqués', 'Quitte le mode anonyme pour fixer tes prix.'); return; }
    const items = bulkItems(), at = root.querySelector('.ms-list')?.scrollTop || 0;
    root.innerHTML = head(items.length) + (items.length ? bulkHtml(items, listed()) : empty('Aucun item', 'Aucun item de ton inventaire ne correspond.'));
    const list = root.querySelector('.ms-list');
    if (list) list.scrollTop = at;
    return;
  }
  const { rows, unlisted, idle } = rowsOf(report.items, last.data.prices || {});
  const mine = listed();
  const row = (r) => rowHtml(r, mine[r.key]);
  const q = query.trim().toLowerCase();
  const key = { gain: r => r.gain, bp: r => r.bp, value: r => r.value || r.rap, ratio: r => r.ratio }[p.sort];
  const shown = rows.filter(r => r.ratio >= p.min && matches(r, q)).sort((a, b) => key(b) - key(a));
  const solo = p.all && !p.min ? idle.filter(r => matches(r, q)).sort((a, b) => (b.value || b.rap) - (a.value || a.rap)) : [];
  const tot = totalsOf(rows);
  const strip = `<div class="mi-tot">
    <span><small>${t('Revente au best price')}</small><b>${money(tot.worth)}</b></span>
    <span><small>${t('Profit possible')}</small><b class="win">+${money(tot.profit)}</b></span>
    <span><small>${t('Au-dessus du RAP')}</small><b>${tot.above}/${rows.length}</b></span></div>`;
  root.innerHTML = head(shown.length + solo.length) + strip + (shown.length + solo.length
    ? `<div class="mi-list">${shown.map(row).join('')}${solo.length ? `<p class="mi-sep">${t('Personne ne les vend : tu serais le seul')}</p>${solo.map(row).join('')}` : ''}</div>`
    : empty('Aucun item', q ? 'Aucun item de ton inventaire ne correspond.' : 'Rien de ton inventaire en vente à ce ratio.'))
    + (unlisted && !solo.length ? `<p class="mi-foot">${t('{n} autres items : personne ne les vend en ce moment.', { n: unlisted })}</p>` : '');
}

export async function renderMyItems(root, inventory, hideAmounts = false) {
  report = inventory;
  hidden = hideAmounts;
  if (!root.dataset.miBound) {
    root.dataset.miBound = '1';
    bindBulk({ root, active: () => root.dataset.tab === 'myitems' && pick().bulk && !!last?.data, items: bulkItems, listed, keep, paint: () => root.dataset.tab === 'myitems' && paint(root) });
    root.addEventListener('click', (e) => {
      if (root.dataset.tab !== 'myitems') return;
      const sell = e.target.closest('[data-mi-sell]');
      if (sell) {
        const all = rowsOf(report?.items, last?.data?.prices || {});
        const r = [...all.rows, ...all.idle].find(x => x.key === sell.dataset.miSell);
        // la ligne se redessine : au meilleur prix, plus de Vendre, seulement « Modifier le prix »
        if (r) sellDialog(r, sell.dataset.miEdit !== undefined).then(() => { if (root.dataset.tab === 'myitems') paint(root); });
        return;
      }
      const off = e.target.closest('[data-mi-off]');
      if (off) {
        const i = report.items.find(x => x.key === off.dataset.miOff);
        off.disabled = true; off.textContent = '…';
        runJob({ type: 'ronote:sell-many', kind: i.kind, id: i.id, off: true }).then((res) => {
          if (res.ok) { keep(i.key, 0); if (root.dataset.tab === 'myitems') paint(root); } else { off.disabled = false; off.textContent = t('Retirer'); off.title = res.error || ''; }
        });
        return;
      }
      const el = e.target.closest('[data-mi-min], [data-mi-sort], [data-mi-all], [data-mi-mode]');
      if (!el) return;
      const p = pick();
      if (el.dataset.miMode !== undefined) p.bulk = !!el.dataset.miMode;
      else if (el.dataset.miAll !== undefined) p.all = !p.all;
      else if (el.dataset.miMin !== undefined) p.min = Number(el.dataset.miMin);
      else p.sort = el.dataset.miSort;
      write(p);
      paint(root);
    });
    let qTimer = null;
    root.addEventListener('input', (e) => {
      if (root.dataset.tab !== 'myitems' || !e.target.matches('[data-mi-q]')) return;
      query = e.target.value;
      // Tout l'inventaire est retrié et redessiné : une fois la main levée.
      clearTimeout(qTimer);
      qTimer = setTimeout(() => {
        paint(root);
        const box = root.querySelector('[data-mi-q]');   // la liste est redessinée : on garde le curseur dans la recherche
        box?.focus(); box?.setSelectionRange(box.value.length, box.value.length);
      }, 150);
    });
  }
  paint(root);
  last = await send({ type: 'ronote:neuronal-bestprices' }).catch(() => null) || { error: 'empty' };
  if (root.dataset.tab === 'myitems') paint(root);
}
