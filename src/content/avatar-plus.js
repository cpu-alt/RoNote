/**
 * roblox.com/my/avatar : deux ajouts, au style de la page.
 *
 * - La pastille « Studio », sur l'aperçu de l'avatar, en miroir du bouton « 3D » de Roblox
 *   (même hauteur, même coin, même marge), au bleu des boutons principaux de Roblox pour se
 *   voir. Elle ouvre le Studio Avatar (flex/avatar.js) dans un onglet. L'aperçu de Roblox est
 *   plus large que son cadre visible (.avatar-back le rogne) : la position est donc relue sur
 *   le bouton « 3D » (sa marge droite devient notre marge gauche), jamais devinée.
 * - L'encart sous l'avatar (24 déc., disposition B) : les 10 places d'accessoires (les libres se voient),
 *   puis les vêtements et le corps. Chaque vignette ouvre l'item dans un onglet, sa croix le retire
 *   (hook.js, par l'éditeur lui-même), « Annuler » remet la tenue d'avant. La value des limiteds portés.
 *   Relu à chaque enregistrement de l'éditeur (hook.js prévient), sans clignoter : rien n'est redessiné si
 *   rien n'a changé, et une vignette déjà connue n'est pas redemandée.
 *
 * Économe : les ancres sont cherchées une fois par image au plus, plus du tout une fois en
 * place ; l'éditeur de Roblox change le DOM des centaines de fois par seconde.
 */
(() => {
  // Préfixe de langue possible (/fr/my/avatar), comme hook.js.
  if (globalThis.__rnAvatarPlus || !/^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/my\/avatar/i.test(location.pathname)) return;
  globalThis.__rnAvatarPlus = true;

  const fr = (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('fr');
  const L = fr
    ? { accs: 'Accessoires', clothes: 'Vêtements', body: 'Corps et animations', tune: 'Studio', sub: 'Studio Avatar : photos, poses, miniature', fail: 'Le Studio ne s’est pas ouvert : recharge la page.',
      free: 'Encore %n places, tous types mélangés', free1: 'Encore 1 place, tous types mélangés', full: 'Complet : le prochain remplacera le plus ancien', slot: 'Place libre', off: 'Retirer',
      undo: 'Annuler', clear: 'Tout retirer', clearHint: 'Retirer tous les accessoires', value: 'Value portée', swapped: 'Remplacé (10 au plus) :', error: 'Rien n’a changé. Recharge la page et réessaie.' }
    : { accs: 'Accessories', clothes: 'Clothing', body: 'Body and animations', tune: 'Studio', sub: 'Avatar Studio: photos, poses, thumbnail', fail: 'The Studio didn’t open: reload the page.',
      free: '%n slots left, any mix of types', free1: '1 slot left, any type', full: 'Full: the next one replaces the oldest', slot: 'Free slot', off: 'Take off',
      undo: 'Undo', clear: 'Take all off', clearHint: 'Take off every accessory', value: 'Value worn', swapped: 'Replaced (10 max):', error: 'Nothing changed. Reload the page and try again.' };
  // Page Roblox en allemand : les libellés anglais passent par le dictionnaire de content/lang-de.js.
  if (!fr) for (const k in L) L[k] = globalThis.RoNoteDE?.(L[k]) ?? L[k];
  const ACC_MAX = 10;              // la limite du serveur (hook.js)
  const ACC = new Set([8, 41, 42, 43, 44, 45, 46, 47]);
  const CLOTHES = new Set([2, 11, 12, 64, 65, 66, 67, 68, 69, 70, 71, 72]);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const getJson = (url) => fetch(url, { credentials: 'include' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const B = globalThis.browser ?? globalThis.chrome;
  const CAMERA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/></svg>';

  // Les couleurs suivent la page (thème clair ou sombre) : tout part de currentColor.
  const CSS = `:host{display:block;margin-top:14px;font:13px/1.3 "Builder Sans",system-ui,sans-serif;color:inherit}
    .card{border-radius:12px;padding:12px;background:color-mix(in srgb,currentColor 6%,transparent);border:1px solid color-mix(in srgb,currentColor 12%,transparent)}
    .card{display:grid;gap:10px}
    .head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:14px;font-weight:700}
    .head span{font-size:13px;font-variant-numeric:tabular-nums;opacity:.8}
    .hint{margin:-6px 0 0;font-size:12px;opacity:.7}
    .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}
    .t{position:relative;aspect-ratio:1}
    .t.free{border-radius:8px;border:1.5px dashed color-mix(in srgb,currentColor 28%,transparent);box-sizing:border-box}
    a{display:block;height:100%;border-radius:8px;overflow:hidden;color:inherit;text-decoration:none;
      background:color-mix(in srgb,currentColor 8%,transparent);transition:background .15s}
    a:hover{background:color-mix(in srgb,currentColor 16%,transparent)}
    a:focus-visible,button:focus-visible{outline:2px solid #5b8cff;outline-offset:1px}
    a span{position:absolute;inset:0;display:grid;place-items:center;font-weight:700;font-size:15px;opacity:.5}
    img{width:100%;height:100%;object-fit:contain;display:block}
    .x{position:absolute;top:-6px;right:-6px;width:18px;height:18px;padding:0;border:0;border-radius:50%;background:#4b4f5c;color:#fff;cursor:pointer;display:grid;place-items:center;transition:background .15s}
    .x::before{content:"";position:absolute;inset:-4px}
    .x:hover,.x:focus-visible{background:#d6336c}
    .x svg{width:8px;height:8px}
    .worth{display:flex;justify-content:space-between;font-size:13px;padding-top:10px;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent)}
    .worth b{font-variant-numeric:tabular-nums}
    .acts{display:flex;gap:8px}
    .acts button{flex:1;height:32px;border:1px solid color-mix(in srgb,currentColor 24%,transparent);border-radius:8px;background:none;color:inherit;font:inherit;font-weight:600;cursor:pointer}
    .acts button:hover{background:color-mix(in srgb,currentColor 10%,transparent)}
    .busy .x,.busy .acts{opacity:.45;pointer-events:none}
    .note{margin:0;font-size:12px}
    .sk{aspect-ratio:1;border-radius:8px;background:color-mix(in srgb,currentColor 8%,transparent);animation:p 1.2s ease-in-out infinite alternate}
    @keyframes p{to{opacity:.45}}
    @media (prefers-reduced-motion:reduce){.sk{animation:none}}
    .studio{display:none}
    :host(.nopill) .studio{display:inline-flex;align-items:center;gap:5px;justify-self:start;padding:0;border:0;background:none;color:#5b8cff;font:inherit;font-weight:700;cursor:pointer}
    .studio svg{width:15px;height:15px}`;
  const PILL = `:host{position:absolute;z-index:2}
    button{position:relative;overflow:hidden;display:inline-flex;align-items:center;gap:6px;height:var(--h,40px);padding:0 14px 0 12px;border:0;border-radius:var(--r,8px);
      background:#335fff;color:#fff;font:600 14px/1 "Builder Sans",system-ui,sans-serif;cursor:pointer;white-space:nowrap;
      box-shadow:0 2px 10px rgba(0,0,0,.25);transition:filter .15s,transform .15s}
    button:hover{filter:brightness(1.12)} button:active{transform:scale(.96)}
    button:focus-visible{outline:2px solid #fff;outline-offset:2px}
    svg{width:18px;height:18px;flex:none}
    /* au survol, l'appareil « déclenche » : l'icône se contracte et rebondit, un reflet traverse le bouton */
    button:hover svg{animation:snap .45s cubic-bezier(.3,1.6,.5,1)}
    @keyframes snap{30%{transform:scale(.78) rotate(-10deg)}65%{transform:scale(1.15)}}
    button::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.45) 50%,transparent 70%);
      transform:translateX(-120%);pointer-events:none}
    button:hover::after{transition:transform .6s ease;transform:translateX(120%)}
    button.go{animation:go .35s ease-out}
    @keyframes go{0%{box-shadow:0 0 0 0 rgba(255,255,255,.9)}100%{box-shadow:0 0 0 14px rgba(255,255,255,0)}}
    @media (prefers-reduced-motion:reduce){button:hover svg,button.go{animation:none}button::after{display:none}}`;

  let host = null, root = null, pill = null, seq = 0, shown = '';
  const thumbs = new Map();        // id d'item → URL de sa vignette (déjà demandée)
  const values = new Map();        // id d'item → sa value Rolimon's (null : pas un limited coté)
  let worn = null, busy = false, undo = false, note = '', full = false;
  const X = '<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M1.5 1.5l7 7m0-7l-7 7"/></svg>';
  const short = (v) => (v >= 1e6 ? (v / 1e6).toFixed(v < 1e7 ? 2 : 1) + 'M' : v >= 1e4 ? Math.round(v / 1e3) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : String(v));

  async function openStudio() {
    try {
      const r = await B.runtime.sendMessage({ type: 'ronote:flex-open', job: { kind: 'avatar' } });
      if (r?.error) throw new Error(r.error);
    } catch {
      for (const b of [root?.querySelector('.studio'), pill?.shadowRoot?.querySelector('button')]) if (b) b.title = L.fail;
    }
  }

  async function refresh() {
    if (!root) return;
    const mine = ++seq;
    paint();                                     // premier passage : un squelette, pas un trou
    const list = (await getJson('https://avatar.roblox.com/v2/avatar/avatar'))?.assets;
    if (mine !== seq || !list) return;
    const missing = list.map(a => a.id).filter(id => !thumbs.has(id));
    const ask = list.map(a => a.id).filter(id => !values.has(id));
    // Le catalogue de RoNote, déjà en mémoire : aucune requête de plus. Hors catalogue = pas un limited.
    const priced = ask.length ? Promise.resolve(B.runtime.sendMessage({ type: 'ronote:item-values', items: ask.map(id => ({ key: String(id), assetId: id })) })).catch(() => null) : null;
    if (missing.length) {
      const th = await getJson(`https://thumbnails.roblox.com/v1/assets?assetIds=${missing.join(',')}&size=110x110&format=Png`);
      for (const t of th?.data || []) if (t.state === 'Completed' && t.imageUrl) thumbs.set(t.targetId, t.imageUrl);
    }
    const res = await priced;
    if (res?.ready) for (const i of res.items || []) values.set(Number(i.key), i.value > 0 ? i.value : null);
    if (mine !== seq) return;
    worn = list;
    paint();
  }

  function tile(a, off) {
    const src = thumbs.get(a.id), v = values.get(a.id), name = esc(a.name) + (v ? ` · ${short(v)}` : '');
    return `<div class="t"><a href="/catalog/${Number(a.id)}" target="_blank" rel="noopener" title="${name}" aria-label="${name}">${
      src ? `<img alt="" loading="lazy" src="${esc(src)}">` : `<span>${esc((a.name || '?').trim().charAt(0).toUpperCase())}</span>`}</a>${
      off ? `<button class="x" type="button" data-off="${Number(a.id)}" title="${esc(L.off)}" aria-label="${esc(L.off)} ${name}">${X}</button>` : ''}</div>`;
  }

  function paint() {
    const is = (set) => (worn || []).filter(a => set.has(a.assetType?.id));
    const accs = is(ACC), clothes = is(CLOTHES), body = (worn || []).filter(a => !ACC.has(a.assetType?.id) && !CLOTHES.has(a.assetType?.id));
    const left = Math.max(0, ACC_MAX - accs.length), total = (worn || []).reduce((n, a) => n + (values.get(a.id) || 0), 0);
    const group = (label, list, off) => (list.length ? `<div class="head">${esc(label)}</div><div class="grid">${list.map(a => tile(a, off)).join('')}</div>` : '');
    const html = `<div class="card${busy ? ' busy' : ''}">
      <button class="studio" type="button" title="${esc(L.sub)}">${CAMERA}${esc(L.tune)}</button>
      <div class="head">${esc(L.accs)}${worn ? `<span>${accs.length} / ${ACC_MAX}</span>` : ''}</div>
      ${worn ? `<p class="hint">${esc(left > 1 ? L.free.replace('%n', left) : left ? L.free1 : L.full)}</p>
      <div class="grid">${accs.map(a => tile(a, true)).join('')}${`<div class="t free" title="${esc(L.slot)}"></div>`.repeat(left)}</div>` : `<div class="grid">${'<div class="sk"></div>'.repeat(ACC_MAX)}</div>`}
      <p class="note" role="status"${note ? '' : ' hidden'}>${esc(note)}</p>
      ${undo || accs.length > 1 ? `<div class="acts">${undo ? `<button type="button" data-undo>${esc(L.undo)}</button>` : ''}${accs.length > 1 ? `<button type="button" data-clear title="${esc(L.clearHint)}">${esc(L.clear)}</button>` : ''}</div>` : ''}
      ${group(L.clothes, clothes, true)}${group(L.body, body, false)}
      ${total ? `<div class="worth"><span>${esc(L.value)}</span><b title="${total.toLocaleString()}">${short(total)}</b></div>` : ''}</div>`;
    if (html === shown) return;                  // rien n'a changé : rien à refaire
    shown = html;
    root.innerHTML = `<style>${CSS}</style>${html}`;
  }

  function edit(op, ids) {
    if (busy) return;
    busy = true; note = '';
    paint();
    window.postMessage({ __ronote: 'avatar-edit', op, ids }, location.origin);
  }
  function onClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('studio')) return openStudio();
    if (b.dataset.off) edit('remove', [Number(b.dataset.off)]);
    else if ('undo' in b.dataset) edit('undo');
    else if ('clear' in b.dataset) edit('remove', worn.filter(a => ACC.has(a.assetType?.id)).map(a => a.id));
  }

  /** La pastille, en miroir du bouton « 3D » : sa marge droite devient notre marge gauche. */
  function placePill(btn3d) {
    const cs = getComputedStyle(btn3d);
    for (const [k, v] of [['left', cs.right], ['bottom', cs.bottom]]) if (pill.style[k] !== v) pill.style[k] = v;
    for (const [k, v] of [['--r', cs.borderRadius], ['--h', cs.height]]) pill.style.setProperty(k, v);
  }
  let btn3d = null;
  function mountPill() {
    if (pill?.isConnected) return true;
    const thumb = document.querySelector('.avatar-thumbnail');
    btn3d = thumb && [...thumb.querySelectorAll('button')].find(b => /^[23]D$/.test(b.textContent.trim()));   // « 2D » quand l'aperçu est déjà en 3D
    if (!btn3d) return false;
    if (!pill) {
      pill = document.createElement('div');
      pill.dataset.rn = 'studio';
      const r = pill.attachShadow({ mode: 'open' });
      r.innerHTML = `<style>${PILL}</style><button type="button" title="${esc(L.sub)}">${CAMERA}<span>${esc(L.tune)}</span></button>`;
      const b = r.querySelector('button');
      b.addEventListener('click', () => { b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); openStudio(); });
    }
    placePill(btn3d);
    thumb.append(pill);
    return true;
  }

  const REDRAW_RE = /^(redraw|redessiner|redibujar|neu zeichnen|redesenhar|ridisegna)$/i;
  function mount() {
    const hasPill = mountPill();
    if (!host?.isConnected) {
      const link = [...document.querySelectorAll('a, button, span')]
        .find(el => !el.childElementCount && REDRAW_RE.test((el.textContent || '').trim()));
      if (link?.parentElement) {
        host ||= document.createElement('div');
        if (!root) { root = host.attachShadow({ mode: 'open' }); root.addEventListener('click', onClick); }
        link.parentElement.after(host);
        shown = '';
        refresh();
      }
    }
    host?.classList.toggle('nopill', !hasPill);   // pas d'aperçu reconnu : le Studio s'ouvre depuis l'encart
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window) return;
    const d = e.data;
    if (d?.__ronote === 'avatar-changed') {
      // Un changement fait dans l'éditeur : « Annuler » ne vaut plus, sauf s'il vient de faire tomber le plus ancien.
      if (!busy) { undo = full; if (!full) note = ''; }
      full = false;
      refresh();
    } else if (d?.__ronote === 'avatar-full') {
      full = true;
      note = `${L.swapped} ${(d.names || []).join(', ')}`;
    } else if (d?.__ronote === 'avatar-edited') {
      busy = false;
      if (d.ok) undo = d.op !== 'undo'; else note = L.error;
      paint();
    }
  });
  addEventListener('resize', () => { if (pill?.isConnected && btn3d?.isConnected) placePill(btn3d); }, { passive: true });
  // Une recherche toutes les 300 ms au plus, et aucune tant que tout est en place.
  let queued = 0;
  new MutationObserver(() => {
    if (queued || (host?.isConnected && pill?.isConnected)) return;
    // 300 ms, pas une image : sans lien « Redraw » reconnu (autre langue), le scan de tout l'éditeur tournerait en continu.
    queued = setTimeout(() => { queued = 0; mount(); }, 300);
  }).observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
