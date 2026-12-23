/**
 * roblox.com/my/avatar : deux ajouts, au style de la page.
 *
 * - La pastille « Studio », sur l'aperçu de l'avatar, en miroir du bouton « 3D » de Roblox
 *   (même hauteur, même coin, même marge), au bleu des boutons principaux de Roblox pour se
 *   voir. Elle ouvre le Studio Avatar (flex/avatar.js) dans un onglet. L'aperçu de Roblox est
 *   plus large que son cadre visible (.avatar-back le rogne) : la position est donc relue sur
 *   le bouton « 3D » (sa marge droite devient notre marge gauche), jamais devinée.
 * - L'encart « Porté » sous l'avatar : ce qu'il porte, accessoires d'abord, chaque vignette
 *   ouvre l'item dans un onglet ; la jauge des accessoires sur 10. Relu à chaque
 *   enregistrement de l'éditeur (hook.js prévient), sans clignoter : rien n'est redessiné si
 *   la tenue n'a pas changé, et une vignette déjà connue n'est pas redemandée.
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
    ? { worn: 'Porté', accs: 'accessoires', items: 'items', tune: 'Studio', sub: 'Studio Avatar : photos, poses, miniature', fail: 'Le Studio ne s’est pas ouvert : recharge la page.', none: 'Rien de porté.' }
    : { worn: 'Wearing', accs: 'accessories', items: 'items', tune: 'Studio', sub: 'Avatar Studio: photos, poses, thumbnail', fail: 'The Studio didn’t open: reload the page.', none: 'Nothing worn.' };
  // Page Roblox en allemand : les libellés anglais passent par le dictionnaire de content/lang-de.js.
  if (!fr) for (const k in L) L[k] = globalThis.RoNoteDE?.(L[k]) ?? L[k];
  const ACC = new Set([8, 41, 42, 43, 44, 45, 46, 47]);
  const CLOTHES = new Set([2, 11, 12, 64, 65, 66, 67, 68, 69, 70, 71, 72]);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const getJson = (url) => fetch(url, { credentials: 'include' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const B = globalThis.browser ?? globalThis.chrome;
  const CAMERA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/></svg>';

  // Les couleurs suivent la page (thème clair ou sombre) : tout part de currentColor.
  const CSS = `:host{display:block;margin-top:14px;font:13px/1.3 "Builder Sans",system-ui,sans-serif;color:inherit}
    .card{border-radius:12px;padding:12px;background:color-mix(in srgb,currentColor 6%,transparent);border:1px solid color-mix(in srgb,currentColor 12%,transparent)}
    .head{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin-bottom:10px;white-space:nowrap}
    .head b{font-size:14px;font-weight:700}
    .head small{opacity:.6;font-size:12px}
    .meter{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:12px;opacity:.85;font-variant-numeric:tabular-nums}
    .bar{display:flex;gap:2px}
    .bar i{width:5px;height:10px;border-radius:2px;background:color-mix(in srgb,currentColor 18%,transparent)}
    .bar i.on{background:#335fff}
    .bar.full i.on{background:#f59e0b}
    .grid{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
    a{position:relative;display:block;aspect-ratio:1;border-radius:8px;overflow:hidden;color:inherit;text-decoration:none;
      background:color-mix(in srgb,currentColor 8%,transparent);transition:transform .15s,background .15s}
    a:hover{background:color-mix(in srgb,currentColor 16%,transparent);transform:translateY(-1px)}
    a:focus-visible{outline:2px solid #335fff;outline-offset:1px}
    a.acc::after{content:"";position:absolute;top:5px;right:5px;width:5px;height:5px;border-radius:50%;background:#335fff}
    img{width:100%;height:100%;object-fit:contain;display:block}
    a span{position:absolute;inset:0;display:grid;place-items:center;font-weight:700;font-size:15px;opacity:.5}
    .sk{aspect-ratio:1;border-radius:8px;background:color-mix(in srgb,currentColor 8%,transparent);animation:p 1.2s ease-in-out infinite alternate}
    @keyframes p{to{opacity:.45}}
    .none{margin:0;opacity:.6}
    .studio{display:none}
    :host(.nopill) .studio{display:inline-flex;align-items:center;gap:5px;margin-left:8px;padding:0;border:0;background:none;color:#5b8cff;font:inherit;font-weight:700;cursor:pointer}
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
    if (!shown) paint(null);                     // premier passage : un squelette, pas un trou
    const worn = (await getJson('https://avatar.roblox.com/v2/avatar/avatar'))?.assets;
    if (mine !== seq || !worn) return;
    const missing = worn.map(a => a.id).filter(id => !thumbs.has(id));
    if (missing.length) {
      const th = await getJson(`https://thumbnails.roblox.com/v1/assets?assetIds=${missing.join(',')}&size=110x110&format=Png`);
      for (const t of th?.data || []) if (t.state === 'Completed' && t.imageUrl) thumbs.set(t.targetId, t.imageUrl);
      if (mine !== seq) return;
    }
    paint(worn);
  }

  function paint(worn) {
    const rank = (a) => (ACC.has(a.assetType?.id) ? 0 : CLOTHES.has(a.assetType?.id) ? 1 : 2);
    const list = worn ? [...worn].sort((a, b) => rank(a) - rank(b)) : null;
    const key = list ? list.map(a => a.id + ':' + (thumbs.get(a.id) ? 1 : 0)).join(',') : '';
    if (list && key === shown) return;           // même tenue : rien à refaire
    shown = key || shown;
    const accs = list ? list.filter(a => ACC.has(a.assetType?.id)).length : 0;
    const tiles = !list ? '<div class="sk"></div>'.repeat(10)
      : list.map(a => {
        const src = thumbs.get(a.id);
        return `<a href="/catalog/${a.id}" target="_blank" rel="noopener" class="${ACC.has(a.assetType?.id) ? 'acc' : ''}" title="${esc(a.name)}" aria-label="${esc(a.name)}">${
          src ? `<img alt="" loading="lazy" src="${esc(src)}">` : `<span>${esc((a.name || '?').trim().charAt(0).toUpperCase())}</span>`}</a>`;
      }).join('');
    root.innerHTML = `<style>${CSS}</style><div class="card">
      <div class="head"><b>${esc(L.worn)}</b>${list ? `<small>${list.length} ${esc(L.items)}</small>` : ''}
        <button class="studio" type="button" title="${esc(L.sub)}">${CAMERA}${esc(L.tune)}</button>
        ${list ? `<span class="meter" title="${accs}/10 ${esc(L.accs)}"><span class="bar${accs >= 10 ? ' full' : ''}">${Array.from({ length: 10 }, (_, i) => `<i class="${i < accs ? 'on' : ''}"></i>`).join('')}</span>${accs}/10</span>` : ''}</div>
      ${list && !list.length ? `<p class="none">${esc(L.none)}</p>` : `<div class="grid">${tiles}</div>`}</div>`;
    root.querySelector('.studio').addEventListener('click', openStudio);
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
        root ||= host.attachShadow({ mode: 'open' });
        link.parentElement.after(host);
        shown = '';
        refresh();
      }
    }
    host?.classList.toggle('nopill', !hasPill);   // pas d'aperçu reconnu : le Studio s'ouvre depuis l'encart
  }

  window.addEventListener('message', (e) => {
    if (e.source === window && e.data?.__ronote === 'avatar-changed') refresh();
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
