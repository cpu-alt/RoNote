/**
 * roblox.com/my/avatar : trois ajouts, au style de la page.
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
 *   rien n'a changé, et une vignette déjà connue n'est pas redemandée. La colonne reste à l'écran (collante).
 * - La recherche, au-dessus de la grille de Roblox : un mot ou une catégorie remplace la grille par les items
 *   trouvés, un clic met ou retire. L'inventaire n'est lu qu'au premier usage, et affiché à mesure qu'il arrive.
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
    ? { fit: 'Garde-robe', fitSub: 'Essaie tout le catalogue', dice: 'Tenue surprise', diceHint: 'Une tenue au hasard, avec tes items. Rien n’est enregistré.', accs: 'Accessoires', clothes: 'Vêtements', body: 'Corps et animations', tune: 'Studio', sub: 'Studio Avatar : photos, poses, miniature', failFit: 'La garde-robe ne s’est pas ouverte : recharge la page.', fail: 'Le Studio ne s’est pas ouvert : recharge la page.',
      free: 'Encore %n places, tous types mélangés', free1: 'Encore 1 place, tous types mélangés', full: 'Complet : le prochain remplacera le plus ancien', slot: 'Place libre', off: 'Retirer',
      undo: 'Annuler', clear: 'Vider', clearHint: 'Retirer tous les accessoires', value: 'Value portée', find: 'Chercher dans tes items', none: 'Aucun item trouvé.', wipe: 'Effacer la recherche', partial: 'Ton inventaire ne s’est pas chargé en entier.', again: 'Réessayer', loading: 'Chargement de ton inventaire…',
      all: 'Tout', hat: 'Chapeaux', hair: 'Cheveux', face: 'Visage', neck: 'Cou', shoulder: 'Épaules', front: 'Avant', back: 'Dos', waist: 'Taille', tops: 'Hauts', bottoms: 'Bas', swapped: 'Remplacé (10 au plus) :', error: 'Rien n’a changé. Recharge la page et réessaie.' }
    : { fit: 'Wardrobe', fitSub: 'Try the whole catalog on', dice: 'Surprise outfit', diceHint: 'A random outfit from your own items. Nothing is saved.', accs: 'Accessories', clothes: 'Clothing', body: 'Body and animations', tune: 'Studio', sub: 'Avatar Studio: photos, poses, thumbnail', failFit: 'The wardrobe didn’t open: reload the page.', fail: 'The Studio didn’t open: reload the page.',
      free: '%n slots left, any mix of types', free1: '1 slot left, any type', full: 'Full: the next one replaces the oldest', slot: 'Free slot', off: 'Take off',
      undo: 'Undo', clear: 'Clear', clearHint: 'Take off every accessory', value: 'Value worn', find: 'Search your items', none: 'No item found.', wipe: 'Clear search', partial: 'Your inventory didn’t load completely.', again: 'Try again', loading: 'Loading your inventory…',
      all: 'All', hat: 'Hats', hair: 'Hair', face: 'Face', neck: 'Neck', shoulder: 'Shoulders', front: 'Front', back: 'Back', waist: 'Waist', tops: 'Tops', bottoms: 'Bottoms', swapped: 'Replaced (10 max):', error: 'Nothing changed. Reload the page and try again.' };
  // Page Roblox en allemand : les libellés anglais passent par le dictionnaire de content/lang-de.js.
  if (!fr) for (const k in L) L[k] = globalThis.RoNoteDE?.(L[k]) ?? L[k];
  if (!fr) { const de = globalThis.RoNoteDE?.('Back (accessory)'); if (de === 'Rücken') L.back = de; }   // « Back » seul y veut dire « Zurück »
  const ACC_MAX = 10;              // la limite du serveur (hook.js)
  const ACC = new Set([8, 41, 42, 43, 44, 45, 46, 47]);
  const CLOTHES = new Set([2, 11, 12, 64, 65, 66, 67, 68, 69, 70, 71, 72]);
  // Les catégories de la recherche → les types d'items de Roblox. Chaque ligne de LOTS est une suite de pages lue en parallèle des autres.
  const CATS = { hat: [8], hair: [41], face: [42], neck: [43], shoulder: [44], front: [45], back: [46], waist: [47], tops: [2, 11, 64, 65, 67, 68], bottoms: [12, 66, 69, 72] };
  const LOTS = [[8], [41, 42, 43, 44], [45, 46, 47], [2, 11, 12, 64, 65, 66, 67, 68, 69, 72]];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const getJson = (url) => fetch(url, { credentials: 'include' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const B = globalThis.browser ?? globalThis.chrome;
  const CAMERA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/></svg>';

  const SHIRT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/></svg>';

  // Les couleurs suivent la page (thème clair ou sombre) : tout part de currentColor.
  const CSS = `:host{display:block;margin-top:14px;font:13px/1.3 "Builder Sans",system-ui,sans-serif;color:inherit}
    .card{border-radius:12px;padding:12px;background:color-mix(in srgb,currentColor 6%,transparent);border:1px solid color-mix(in srgb,currentColor 12%,transparent)}
    .card{display:grid;gap:10px}
    .head{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px;white-space:nowrap;font-size:14px;font-weight:700}
    .head span{font-size:13px;font-variant-numeric:tabular-nums;opacity:.8}
    .hint{margin:-4px 0 0;font-size:12px;opacity:.75}
    .grid{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
    .t{position:relative;aspect-ratio:1}
    .t.free{border-radius:8px;border:1.5px dashed color-mix(in srgb,currentColor 28%,transparent);box-sizing:border-box}
    a{display:block;height:100%;border-radius:8px;overflow:hidden;color:inherit;text-decoration:none;
      background:color-mix(in srgb,currentColor 8%,transparent);transition:background .15s}
    a:hover{background:color-mix(in srgb,currentColor 16%,transparent)}
    a:focus-visible,button:focus-visible{outline:2px solid #5b8cff;outline-offset:1px}
    a span{position:absolute;inset:0;display:grid;place-items:center;font-weight:700;font-size:15px;opacity:.5}
    img{width:100%;height:100%;object-fit:contain;display:block}
    .x{position:absolute;top:-6px;right:-6px;width:18px;height:18px;padding:0;border:0;border-radius:50%;background:#4b4f5c;color:#fff;cursor:pointer;display:grid;place-items:center;transition:background .15s,opacity .12s,transform .12s}
    /* À la souris, la croix n'apparaît que sur l'item visé ; au doigt, elle reste. */
    @media (hover:hover){.x{opacity:0;transform:scale(.7)}.t:hover .x,.t:focus-within .x{opacity:1;transform:none}}
    .x::before{content:"";position:absolute;inset:-4px}
    .x:hover,.x:focus-visible{background:#d6336c}
    .x svg{width:8px;height:8px}
    .worth{display:flex;justify-content:space-between;font-size:13px;padding-top:10px;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent)}
    .worth b{font-variant-numeric:tabular-nums}
    .acts{display:flex;gap:12px;margin-left:auto}
    .acts button{padding:0;border:0;background:none;color:inherit;font:inherit;font-size:12px;font-weight:600;opacity:.75;cursor:pointer}
    .acts button:hover{opacity:1;text-decoration:underline}
    .t.new{animation:in .22s cubic-bezier(.2,.9,.3,1.2)} .t.out{opacity:.25;transform:scale(.9)} .t{transition:opacity .15s,transform .15s}
    @keyframes in{from{opacity:0;transform:scale(.8)}}
    summary{display:flex;align-items:baseline;justify-content:space-between;list-style:none;cursor:pointer;font-size:14px;font-weight:700}
    summary::-webkit-details-marker{display:none} summary span{font-size:13px;opacity:.8}
    summary:focus-visible{outline:2px solid #5b8cff;outline-offset:2px;border-radius:4px}
    details .grid{margin-top:10px}
    .note{margin:0;font-size:12px}
    .sk{aspect-ratio:1;border-radius:8px;background:color-mix(in srgb,currentColor 8%,transparent);animation:p 1.2s ease-in-out infinite alternate}
    @keyframes p{to{opacity:.45}}
    @media (prefers-reduced-motion:reduce){.sk,.t.new{animation:none}.t,.x{transition:none}}
    .fit{height:38px;border:0;border-radius:8px;background:#335fff;color:#fff;font:inherit;font-size:14px;font-weight:700;cursor:pointer;transition:filter .15s} .fit:hover{filter:brightness(1.12)}
    .fit,.studio{display:none} :host(.nodoor) .fit{display:block}
    :host(.nopill) .studio{display:inline-flex;align-items:center;gap:5px;justify-self:start;padding:0;border:0;background:none;color:#5b8cff;font:inherit;font-weight:700;cursor:pointer}
    .studio svg{width:15px;height:15px}`;
  const FIND = `:host{display:block;margin:12px 0 4px;font:14px/1.35 "Builder Sans",system-ui,sans-serif;color:inherit}
    .bar{position:relative}
    .bar svg{position:absolute;left:12px;top:11px;width:18px;height:18px;opacity:.7;pointer-events:none}
    input{width:100%;height:40px;box-sizing:border-box;padding:0 40px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);border-radius:8px;
      background:color-mix(in srgb,currentColor 6%,transparent);color:inherit;font:inherit;font-size:16px;transition:border-color .15s,background .15s}
    input::placeholder{color:inherit;opacity:.6} input::-webkit-search-cancel-button{display:none}
    input:focus{outline:none;border-color:#5b8cff;background:color-mix(in srgb,currentColor 9%,transparent)}
    .wipe{position:absolute;right:4px;top:4px;width:32px;height:32px;padding:0;border:0;border-radius:6px;background:none;color:inherit;cursor:pointer;display:grid;place-items:center}
    .wipe svg{position:static;width:11px;height:11px} [hidden]{display:none!important}
    .cats{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
    .cats button{height:32px;padding:0 12px;border:0;border-radius:99px;background:color-mix(in srgb,currentColor 9%,transparent);color:inherit;font:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:background .15s}
    .cats button:hover,.wipe:hover{background:color-mix(in srgb,currentColor 17%,transparent)}
    .cats button[aria-pressed=true]{background:#335fff;color:#fff}
    button:focus-visible{outline:2px solid #5b8cff;outline-offset:2px}
    .cats i{font-style:normal;opacity:.65;margin-left:5px;font-variant-numeric:tabular-nums}
    .res{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:14px 10px;margin-top:14px}
    .it{padding:0;border:0;background:none;color:inherit;font:inherit;font-size:13px;font-weight:600;text-align:left;cursor:pointer;content-visibility:auto;contain-intrinsic-size:112px 156px}
    .it>span{position:relative;display:block;aspect-ratio:1;margin-bottom:6px;border-radius:8px;background:color-mix(in srgb,currentColor 16%,transparent);transition:background .15s,box-shadow .15s}
    .it:hover>span{background:color-mix(in srgb,currentColor 24%,transparent)}
    .it b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:600;overflow-wrap:anywhere}
    .it img{width:100%;height:100%;object-fit:contain;display:block;animation:f .2s} @keyframes f{from{opacity:0}}
    .it.on>span{box-shadow:inset 0 0 0 2px #5b8cff;background:color-mix(in srgb,#335fff 30%,transparent)}
    .it.on>span::after{content:"";position:absolute;top:6px;right:6px;width:18px;height:18px;border-radius:50%;background:#335fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 9.3l2.7 2.7L13 6.5'/%3E%3C/svg%3E")}
    .msg{margin:14px 0 0;font-size:13px;opacity:.8} .msg button{padding:0;border:0;background:none;color:inherit;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer}
    @media (prefers-reduced-motion:reduce){.it img{animation:none}}`;
  // La colonne de gauche suit le défilement ; plus haute que l'écran, elle se cale sur son bas (--rn-top, posé par stick).
  // Le parent ne contient pas ses colonnes flottantes : sans flow-root, il n'y a pas de place où coller.
  const PAGE = `:has(> .left-wrapper-placeholder){display:flow-root}
    .left-wrapper-placeholder{position:sticky;top:var(--rn-top,52px);height:auto!important} .left-wrapper{height:auto!important}
    .rn-finding .right-panel .tab-content{display:none}
    /* Grand écran : Roblox bride l'éditeur au milieu. Il prend la largeur, l'avatar grandit, la grille se remplit. Le bord droit reste aux bulles du chat. */
    @media (min-width:1200px){
      .content:has(.left-wrapper-placeholder){width:auto!important;max-width:1800px!important;margin:0 34px 0 0!important}
      :has(> .left-wrapper-placeholder){display:grid!important;grid-template-columns:clamp(277px,min(23vw,36vh),420px) minmax(0,1fr);gap:0 24px;align-items:start}
      :has(> .left-wrapper-placeholder)>*{width:auto!important;margin:0!important;float:none!important}
      :has(> .left-wrapper-placeholder)>:not(.left-wrapper-placeholder,.right-panel){grid-column:1/-1}
      .left-wrapper{width:auto!important} .right-panel:has(>.right-wrapper-placeholder){overflow-x:clip}
      .left-wrapper .avatar-back{width:100%!important;height:auto!important;aspect-ratio:277/330;container-type:size;background-size:cover!important}
      .left-wrapper .avatar-thumbnail{position:absolute!important;inset:0 auto auto 50%!important;width:100cqh!important;height:100cqh!important;transform:translateX(-50%);margin:0!important}
      .left-wrapper .avatar-thumbnail canvas{width:100%!important;height:100%!important}
      .right-panel .item-cards-stackable{display:grid!important;grid-template-columns:repeat(auto-fill,minmax(116px,1fr));gap:12px 10px}
      .right-panel .item-cards-stackable::before,.right-panel .item-cards-stackable::after{display:none!important}
      .right-panel .item-cards-stackable>li{width:auto!important;height:auto!important;margin:0!important;padding:0!important}
      .right-panel .item-cards-stackable .item-card-container{width:100%!important;height:auto!important;margin:0!important}
      .right-panel .item-cards-stackable :is(.item-card-link,.item-card-thumb-container,.item-card-thumb,.thumbnail-2d-container){width:100%!important;height:auto!important;aspect-ratio:1}
    }`;
  // Pendant que Roblox dessine : un trait qui glisse en bas de l'aperçu, l'ancien avatar reste visible.
  const DRAW = `:host{position:absolute;left:0;right:0;bottom:0;height:3px;overflow:hidden;z-index:2;pointer-events:none;opacity:0;transition:opacity .2s} :host(.on){opacity:1}
    i{display:block;width:35%;height:100%;border-radius:3px;background:#5b8cff;animation:g 1.1s ease-in-out infinite alternate} @keyframes g{from{transform:translateX(-20%)}to{transform:translateX(205%)}}
    @media (prefers-reduced-motion:reduce){i{width:100%;animation:none}}`;
  let line = null;
  function drawing(on) {
    const box = document.querySelector('.avatar-back');
    if (!box) return;
    if (!line) { line = document.createElement('div'); line.dataset.rn = 'avatar-draw'; line.attachShadow({ mode: 'open' }).innerHTML = `<style>${DRAW}</style><i></i>`; }
    if (!line.isConnected) box.append(line);
    line.classList.toggle('on', on);
  }
  const PILL = `:host{position:absolute;z-index:2}
    button{position:relative;overflow:hidden;display:inline-flex;align-items:center;gap:6px;height:var(--h,40px);padding:0 14px 0 12px;border:0;border-radius:var(--r,8px);
      background:rgba(18,20,26,.62);color:#fff;font:600 14px/1 "Builder Sans",system-ui,sans-serif;cursor:pointer;white-space:nowrap;
      transition:background .15s,transform .15s}
    button:hover{background:rgba(18,20,26,.85)} 
    button:active{transform:scale(.96)}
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

  // La porte de la garde-robe : pleine largeur, juste sous l'avatar.
  const DOOR = `:host{display:block;margin-top:10px}
    button.dice{height:42px;margin-top:8px;padding:0 16px 0 19px;gap:17px;background:color-mix(in srgb,currentColor 10%,transparent);color:inherit;font-size:15px;font-weight:600}
    button.dice:hover{background:color-mix(in srgb,currentColor 17%,transparent)} button.dice svg{width:22px;height:22px;transition:transform .35s cubic-bezier(.2,.8,.2,1)} button.dice:hover svg{transform:rotate(18deg)}
    button{display:flex;align-items:center;gap:14px;width:100%;height:68px;padding:0 16px;border:0;border-radius:12px;background:#335fff;color:#fff;font-family:"Builder Sans",system-ui,sans-serif;text-align:left;cursor:pointer;transition:background .15s}
    button:not(.dice):hover{background:#4a72ff} button:not(.dice):active{background:#2b52e0} button:focus-visible{outline:2px solid #fff;outline-offset:2px}
    span{flex:1;min-width:0} b{display:block;font-size:18px;font-weight:700;line-height:1.25} small{font-size:13px;opacity:.9}
    svg{width:28px;height:28px;flex:none} button:not(.dice) svg:last-child{width:20px;height:20px;transition:transform .15s} button:not(.dice):hover svg:last-child{transform:translateX(3px)}
    @media (prefers-reduced-motion:reduce){svg:last-child{transition:none}}`;

  let host = null, root = null, pill = null, door = null, seq = 0, shown = '';
  const thumbs = new Map();        // id d'item → URL de sa vignette (déjà demandée)
  const values = new Map();        // id d'item → sa value Rolimon's (null : pas un limited coté)
  let worn = null, busy = 0, undo = false, note = '', full = false, bodyOpen = false;
  const gone = new Set();          // retirés d'un clic, réponse de l'éditeur attendue
  const X = '<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M1.5 1.5l7 7m0-7l-7 7"/></svg>';
  const short = (v) => (v >= 1e6 ? (v / 1e6).toFixed(v < 1e7 ? 2 : 1) + 'M' : v >= 1e4 ? Math.round(v / 1e3) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : String(v));

  const openCabine = (b, surprise = false) => { B.runtime.sendMessage({ type: 'ronote:cabine-open', surprise }).catch(() => { b.title = L.failFit; }); };
  async function openStudio() {
    try {
      const r = await B.runtime.sendMessage({ type: 'ronote:flex-open', job: { kind: 'avatar' } });
      if (r?.error) throw new Error(r.error);
    } catch {
      for (const b of [root?.querySelector('.studio'), pill?.shadowRoot?.querySelector('button')]) if (b) b.title = L.fail;
    }
  }

  /** Les vignettes pas encore connues, par 100 (la limite de Roblox). Une image encore en préparation reste à redemander. */
  async function loadThumbs(ids) {
    const miss = [...new Set(ids)].filter(id => !thumbs.has(id));
    await Promise.all(Array.from({ length: Math.ceil(miss.length / 100) }, async (_, n) => {
      const th = await getJson(`https://thumbnails.roblox.com/v1/assets?assetIds=${miss.slice(n * 100, n * 100 + 100).join(',')}&size=150x150&format=Png`);
      for (const t of th?.data || []) if (t.state === 'Completed' && t.imageUrl) thumbs.set(t.targetId, t.imageUrl);
    }));
  }

  async function refresh(known) {
    if (!root) return;
    const mine = ++seq;
    if (known) worn = known;
    paint();                                     // premier passage : un squelette, pas un trou
    const list = known || (await getJson('https://avatar.roblox.com/v2/avatar/avatar'))?.assets;
    if (mine !== seq || !list) return;
    const ask = list.map(a => a.id).filter(id => !values.has(id));
    // Le catalogue de RoNote, déjà en mémoire : aucune requête de plus. Hors catalogue = pas un limited.
    const priced = ask.length ? Promise.resolve(B.runtime.sendMessage({ type: 'ronote:item-values', items: ask.map(id => ({ key: String(id), assetId: id })) })).catch(() => null) : null;
    await loadThumbs(list.map(a => a.id));
    const res = await priced;
    if (res?.ready) for (const i of res.items || []) values.set(Number(i.key), i.value > 0 ? i.value : null);
    if (mine !== seq) return;
    worn = list;
    paint();
  }

  const face = (a) => { const src = thumbs.get(a.id); return src ? `<img alt="" src="${esc(src)}">` : `<span>${esc((a.name || '?').trim().charAt(0).toUpperCase())}</span>`; };
  function tile(a, off) {
    const v = values.get(a.id), name = esc(a.name) + (v ? ` · ${short(v)}` : '');
    return `<div class="t${gone.has(a.id) ? ' out' : ''}" data-id="${Number(a.id)}" data-type="${Number(a.assetType?.id)}"><a href="/catalog/${Number(a.id)}" target="_blank" rel="noopener" title="${name}" aria-label="${name}">${face(a)}</a>${
      off ? `<button class="x" type="button" data-off="${Number(a.id)}" title="${esc(L.off)}" aria-label="${esc(L.off)} ${name}">${X}</button>` : ''}</div>`;
  }

  function paint() {
    const is = (set) => (worn || []).filter(a => set.has(a.assetType?.id));
    const accs = is(ACC), clothes = is(CLOTHES), body = (worn || []).filter(a => !ACC.has(a.assetType?.id) && !CLOTHES.has(a.assetType?.id));
    const left = Math.max(0, ACC_MAX - accs.length), total = (worn || []).reduce((n, a) => n + (values.get(a.id) || 0), 0);
    const hint = left > 1 ? L.free.replace('%n', left) : left ? L.free1 : L.full;
    const html = `<div class="card">
      <button class="fit" type="button" title="${esc(L.fitSub)}">${esc(L.fit)}</button>
      <button class="studio" type="button" title="${esc(L.sub)}">${CAMERA}${esc(L.tune)}</button>
      <div class="head">${esc(L.accs)}${worn ? `<span title="${esc(hint)}">${accs.length} / ${ACC_MAX}</span>` : ''}
        <div class="acts">${undo ? `<button type="button" data-undo>${esc(L.undo)}</button>` : ''}${accs.length > 1 ? `<button type="button" data-clear title="${esc(L.clearHint)}">${esc(L.clear)}</button>` : ''}</div></div>
      ${worn ? `<div class="grid">${accs.map(a => tile(a, true)).join('')}${`<div class="t free" title="${esc(L.slot)}"></div>`.repeat(left)}</div>
      ${left > 1 ? '' : `<p class="hint">${esc(hint)}</p>`}` : `<div class="grid">${'<div class="sk"></div>'.repeat(ACC_MAX)}</div>`}
      <p class="note" role="status"${note ? '' : ' hidden'}>${esc(note)}</p>
      ${clothes.length ? `<div class="head">${esc(L.clothes)}</div><div class="grid">${clothes.map(a => tile(a, true)).join('')}</div>` : ''}
      ${body.length ? `<details${bodyOpen ? ' open' : ''}><summary>${esc(L.body)}<span>${body.length}</span></summary><div class="grid">${body.map(a => tile(a, false)).join('')}</div></details>` : ''}
      ${total ? `<div class="worth"><span>${esc(L.value)}</span><b title="${total.toLocaleString()}">${short(total)}</b></div>` : ''}</div>`;
    marks();
    if (html === shown) return;                  // rien n'a changé : rien à refaire
    shown = html;
    // Une image déjà à l'écran est reprise telle quelle (pas de clignotement) ; seul un item nouveau entre en scène.
    const had = new Set([...root.querySelectorAll('.t[data-id]')].map(t => t.dataset.id)), imgs = new Map([...root.querySelectorAll('img')].map(i => [i.src, i]));
    root.innerHTML = `<style>${CSS}</style>${html}`;
    for (const i of root.querySelectorAll('img')) { const old = imgs.get(i.src); if (old) i.replaceWith(old); }
    if (had.size) for (const t of root.querySelectorAll('.t[data-id]')) t.classList.toggle('new', !had.has(t.dataset.id));
  }

  // hook.js traite les ordres un par un : plusieurs clics de suite partent tous.
  function edit(op, ids, item) {
    busy++; note = '';
    if (op === 'remove') ids.forEach(id => gone.add(id));
    paint();
    window.postMessage({ __ronote: 'avatar-edit', op, ids, item }, location.origin);
  }
  function onClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('studio')) return openStudio();
    if (b.classList.contains('fit')) return openCabine(b);
    if (b.dataset.off) edit('remove', [Number(b.dataset.off)]);
    else if ('undo' in b.dataset) edit('undo');
    else if ('clear' in b.dataset) edit('remove', worn.filter(a => ACC.has(a.assetType?.id)).map(a => a.id));
  }

  /* ------------------------------ la recherche ------------------------------ */

  let find = null, F = null, cat = 'all', cap = 60, loading = null, partial = false, drawn = '', hits = [];
  const inv = new Map();           // id d'item → { id, name, type, key, at }
  const typeCat = new Map(Object.entries(CATS).flatMap(([k, types]) => types.map(t => [t, k])));
  const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  /** Tout l'inventaire portable, une seule fois, quatre suites de pages à la fois ; l'affichage suit chaque page. */
  function loadInv() {
    return (loading ||= (async () => {
      partial = false;
      await Promise.all(LOTS.map(async (types) => {
        let next = '';
        do {
          const q = new URLSearchParams({ sortOption: 'recentAdded', pageLimit: '100' });
          types.forEach((t, i) => { q.set(`itemCategories[${i}].ItemSubType`, t); q.set(`itemCategories[${i}].ItemType`, 'Asset'); });
          if (next) q.set('pageToken', next);
          const j = await getJson('https://avatar.roblox.com/v1/avatar-inventory?' + q);
          if (!j) { partial = true; return; }
          for (const x of j.avatarInventoryItems || []) {
            inv.set(x.itemId, { id: x.itemId, name: x.itemName, type: x.itemCategory?.itemSubType, key: plain(x.itemName), at: x.acquisitionTime || '' });
          }
          next = j.nextPageToken || '';
          draw();
        } while (next);
      }));
      if (partial) loading = null;   // le prochain usage, ou « Réessayer », recommence
      else loading.done = true;
      draw();
    })());
  }

  const active = () => !!F && (cat !== 'all' || !!F.querySelector('input').value.trim());
  function draw() {
    if (!F) return;
    const on = active(), words = plain(F.querySelector('input').value).split(/\s+/).filter(Boolean);
    document.documentElement.classList.toggle('rn-finding', on);
    F.querySelector('.wipe').hidden = !on;
    const match = [...inv.values()].filter(a => words.every(w => a.key.includes(w))), count = {};
    for (const a of match) { const k = typeCat.get(a.type); count[k] = (count[k] || 0) + 1; }
    for (const b of F.querySelectorAll('.cats button')) {
      b.setAttribute('aria-pressed', b.dataset.cat === cat);
      b.querySelector('i').textContent = inv.size ? (b.dataset.cat === 'all' ? match.length : count[b.dataset.cat] || 0) : '';
    }
    hits = on ? match.filter(a => cat === 'all' || typeCat.get(a.type) === cat).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)) : [];
    const done = loading?.done;
    F.querySelector('.msg').innerHTML = !on ? '' : partial ? `${esc(L.partial)} <button type="button" data-again>${esc(L.again)}</button>` : hits.length ? '' : esc(done ? L.none : L.loading);
    const list = hits.slice(0, cap), sig = list.map(a => a.id).join();
    if (sig !== drawn) {
      drawn = sig;
      const box = F.querySelector('.res'), old = new Map([...box.children].map(n => [n.dataset.it, n]));
      box.replaceChildren(...list.map(a => old.get(String(a.id)) || card(a)));   // les cartes gardées ne sont pas refaites
      loadThumbs(list.map(a => a.id)).then(() => {
        for (const n of box.children) { const src = thumbs.get(Number(n.dataset.it)), s = n.firstElementChild; if (src && !s.firstChild) s.append(Object.assign(new Image(), { alt: '', src })); }
      });
    }
    marks();
  }
  function card(a) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'it'; b.dataset.it = a.id; b.dataset.type = a.type; b.title = a.name;
    b.append(document.createElement('span'), Object.assign(document.createElement('b'), { textContent: a.name }));
    return b;
  }
  /** Les items portés, cochés dans les résultats. */
  function marks() {
    if (!F) return;
    const on = new Set((worn || []).map(a => a.id));
    for (const n of F.querySelectorAll('.it')) {
      const id = Number(n.dataset.it), is = n.dataset.want ? n.dataset.want === '1' : on.has(id) && !gone.has(id);
      n.classList.toggle('on', is); n.setAttribute('aria-pressed', is);
    }
  }
  function reset() { cat = 'all'; cap = 60; if (F) F.querySelector('input').value = ''; draw(); }

  function mountFind() {
    if (find?.isConnected) return;
    const tabs = document.querySelector('.right-panel > .right-wrapper-placeholder');
    if (!tabs) return;
    if (!find) {
      find = document.createElement('div');
      find.dataset.rn = 'avatar-find';
      F = find.attachShadow({ mode: 'open' });
      F.innerHTML = `<style>${FIND}</style><div class="bar" role="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg>
        <input type="search" autocomplete="off" spellcheck="false" placeholder="${esc(L.find)}" aria-label="${esc(L.find)}"><button class="wipe" type="button" hidden title="${esc(L.wipe)}" aria-label="${esc(L.wipe)}">${X}</button></div>
        <div class="cats">${['all', ...Object.keys(CATS)].map(k => `<button type="button" data-cat="${k}" aria-pressed="${k === 'all'}">${esc(L[k])}<i></i></button>`).join('')}</div>
        <p class="msg" role="status"></p><div class="res"></div><div class="end"></div>`;
      const input = F.querySelector('input');
      input.addEventListener('focus', () => loadInv());
      input.addEventListener('input', () => { cap = 60; loadInv(); draw(); });
      F.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') reset(); });   // les raccourcis de la page ne voient pas ce qu'on tape
      F.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.classList.contains('wipe')) { reset(); input.focus(); }
        else if (b.dataset.cat) { cat = b.dataset.cat; cap = 60; loadInv(); draw(); }
        else if ('again' in b.dataset) { loadInv(); draw(); }
        else if (b.dataset.it) {
          const id = Number(b.dataset.it), a = inv.get(id), wear = !b.classList.contains('on');
          b.dataset.want = wear ? '1' : '0';   // coché tout de suite ; la réponse de l'éditeur a le dernier mot
          edit(wear ? 'wear' : 'remove', [id], wear ? { id, name: a.name, type: a.type } : undefined);
        }
      });
      new IntersectionObserver((es) => { if (es.some(x => x.isIntersecting) && hits.length > cap) { cap += 60; draw(); } }, { rootMargin: '600px' }).observe(F.querySelector('.end'));
      // Un onglet de Roblox choisi : la recherche lui rend la place.
      document.addEventListener('click', (e) => { if (active() && e.target.closest?.('.right-wrapper')) reset(); }, true);
    }
    tabs.after(find);
  }

  /** La colonne de gauche : calée sous le bandeau, ou sur son bas quand elle dépasse l'écran. */
  function stick() {
    const col = document.querySelector('.left-wrapper-placeholder');
    if (col) document.documentElement.style.setProperty('--rn-top', Math.min(52, innerHeight - col.offsetHeight - 12) + 'px');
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

  function mountDoor() {
    if (door?.isConnected) return true;
    const frame = document.querySelector('.avatar-thumbnail')?.closest('.avatar-back');
    if (!frame) return false;
    if (!door) {
      door = document.createElement('div');
      door.dataset.rn = 'wardrobe';
      const r = door.attachShadow({ mode: 'open' });
      r.innerHTML = `<style>${DOOR}</style><button type="button">${SHIRT}<span><b>${esc(L.fit)}</b><small>${esc(L.fitSub)}</small></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>
        <button type="button" class="dice" title="${esc(L.diceHint)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="12" height="12" x="2" y="10" rx="2" ry="2"/><path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"/><path d="M6 18h.01"/><path d="M10 14h.01"/><path d="M15 6h.01"/><path d="M18 9h.01"/></svg><span>${esc(L.dice)}</span></button>`;
      r.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) openCabine(b, b.classList.contains('dice')); });
    }
    frame.after(door);
    return true;
  }

  const REDRAW_RE = /^(redraw|redessiner|redibujar|neu zeichnen|redesenhar|ridisegna)$/i;
  function mount() {
    const hasPill = mountPill(), hasDoor = mountDoor();
    mountFind();
    if (!host?.isConnected) {
      const link = [...document.querySelectorAll('a, button, span')]
        .find(el => !el.childElementCount && REDRAW_RE.test((el.textContent || '').trim()));
      if (link?.parentElement) {
        host ||= document.createElement('div');
        if (!root) {
          root = host.attachShadow({ mode: 'open' });
          root.addEventListener('click', onClick);
          root.addEventListener('toggle', (e) => { bodyOpen = e.target.open; }, true);
          document.head.append(Object.assign(document.createElement('style'), { textContent: PAGE }));
          new ResizeObserver(stick).observe(host);
        }
        link.parentElement.after(host);
        shown = '';
        refresh();
      }
    }
    host?.classList.toggle('nodoor', !hasDoor);
    host?.classList.toggle('nopill', !hasPill);   // pas d'aperçu reconnu : le Studio s'ouvre depuis l'encart
  }

  // Poser un accessoire jamais vu sans attendre Roblox (avatar/item.js) : hook.js, dans la page, demande ; ce monde-ci calcule.
  const say = (m) => window.postMessage(m, location.origin);
  const fitting = import(B.runtime.getURL('avatar/item.js')).then(m => { say({ __ronote: 'avatar-fit-ready' }); return m.fitting(); }).catch(() => null);
  const fit = async ({ n, op, key, blocks, ids, id }) => {
    const f = await fitting;
    say({ __ronote: 'avatar-fitted', n, out: (await (op === 'learn' ? f?.learn(key, blocks, ids) : f?.part(key, id))) ?? null });
  };
  window.addEventListener('message', (e) => {
    if (e.source !== window) return;
    const d = e.data;
    if (d?.__ronote === 'avatar-fit') return void fit(d).catch(() => say({ __ronote: 'avatar-fitted', n: d.n, out: null }));
    if (d?.__ronote === 'avatar-changed') {
      // Un changement fait dans l'éditeur : « Annuler » ne vaut plus, sauf s'il vient de faire tomber le plus ancien.
      if (!busy) { undo = full; if (!full) note = ''; }
      full = false;
      if (!busy) refresh();   // un ordre de RoNote : la réponse de l'éditeur suit, avec la tenue
    } else if (d?.__ronote === 'avatar-draw') {
      drawing(!!d.on);
    } else if (d?.__ronote === 'avatar-full') {
      full = true;
      note = `${L.swapped} ${(d.names || []).join(', ')}`;
    } else if (d?.__ronote === 'avatar-edited') {
      busy = Math.max(0, busy - 1);
      if (d.ok) undo = d.op !== 'undo'; else note = L.error;
      if (busy) return;   // d'autres clics attendent : la dernière réponse dessine la tenue finale
      gone.clear();
      F?.querySelectorAll('.it[data-want]').forEach(n => { delete n.dataset.want; });
      refresh(d.worn);
    }
  });
  addEventListener('resize', () => { stick(); if (pill?.isConnected && btn3d?.isConnected) placePill(btn3d); }, { passive: true });
  // Une recherche toutes les 300 ms au plus, et aucune tant que tout est en place.
  let queued = 0;
  new MutationObserver(() => {
    if (queued || (host?.isConnected && pill?.isConnected && door?.isConnected && find?.isConnected)) return;
    // 300 ms, pas une image : sans lien « Redraw » reconnu (autre langue), le scan de tout l'éditeur tournerait en continu.
    queued = setTimeout(() => { queued = 0; mount(); }, 300);
  }).observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
