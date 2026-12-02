/**
 * Sous l'avatar de roblox.com/my/avatar, dans l'espace vide : ce que l'avatar porte
 * (vignettes) et le compte d'accessoires sur 10. Relu à chaque enregistrement de
 * l'éditeur (hook.js prévient). Lecture seule : retirer un item se fait dans l'éditeur,
 * qui garde ainsi ses coches justes.
 */
(() => {
  // Préfixe de langue possible (/fr/my/avatar), comme hook.js.
  if (globalThis.__rnAvatarPlus || !/^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/my\/avatar/i.test(location.pathname)) return;
  globalThis.__rnAvatarPlus = true;

  const fr = (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('fr');
  const L = fr ? {
    worn: 'Porté', accs: 'accessoires', tune: 'Personnaliser les miniatures', title: 'Miniatures de l’avatar', close: 'Fermer',
    body: 'Corps entier', head: 'Tête', emote: 'Pose (emote)', noEmote: 'Aucune : pose par défaut',
    emoteId: 'ou ID', fov: 'Champ de vision', rot: 'Rotation', dist: 'Distance de la caméra',
    reset: 'Réinitialiser', save: 'Enregistrer', drawing: 'Roblox redessine la miniature…', saved: 'Enregistré. Voici le rendu de Roblox.', fail: 'Échec :',
    wasReset: 'Cadrage de Roblox rétabli.', undo: 'Revenir à la valeur enregistrée', live: 'En direct', roblox: 'Rendu Roblox',
    hintLive: 'Glisse pour tourner · molette pour la distance', hintRoblox: 'L’image que Roblox affiche aujourd’hui',
    loading3d: 'Chargement de l’avatar en 3D…', no3d: 'Aperçu 3D indisponible : seul le rendu Roblox est affiché.',
    emoteNote: 'La pose n’apparaît que sur le rendu Roblox, après l’enregistrement.'
  } : {
    worn: 'Wearing', accs: 'accessories', tune: 'Customize thumbnails', title: 'Avatar thumbnails', close: 'Close',
    body: 'Full body', head: 'Head', emote: 'Pose (emote)', noEmote: 'None: default pose',
    emoteId: 'or ID', fov: 'Field of view', rot: 'Rotation', dist: 'Camera distance',
    reset: 'Reset', save: 'Save', drawing: 'Roblox is redrawing the thumbnail…', saved: 'Saved. Here is Roblox’s render.', fail: 'Failed:',
    wasReset: 'Roblox framing restored.', undo: 'Back to the saved value', live: 'Live', roblox: 'Roblox render',
    hintLive: 'Drag to rotate · scroll for distance', hintRoblox: 'The image Roblox shows today',
    loading3d: 'Loading the 3D avatar…', no3d: '3D preview unavailable: showing Roblox’s render only.',
    emoteNote: 'The pose only shows on Roblox’s render, after saving.'
  };
  // Page Roblox en allemand : les libellés anglais passent par le dictionnaire de content/lang-de.js.
  if (!fr) for (const k in L) L[k] = globalThis.RoNoteDE?.(L[k]) ?? L[k];
  const ACC = new Set([8, 41, 42, 43, 44, 45, 46, 47]);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const getJson = (url) => fetch(url, { credentials: 'include' }).then(r => (r.ok ? r.json() : null)).catch(() => null);

  const CSS = `:host{display:block;margin-top:14px;font:13px/1.3 "Builder Sans",system-ui,sans-serif;color:#fff}
    .card{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:10px}
    h4{margin:0 0 8px;font-size:14px;display:flex;justify-content:space-between}
    h4 small{font-weight:500;opacity:.7}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(48px,1fr));gap:6px}
    img{width:100%;aspect-ratio:1;border-radius:6px;background:rgba(255,255,255,.08);display:block}
    .tune{width:100%;margin-top:10px;height:32px;border-radius:9px;border:1px solid #23405f;background:#13213a;color:#9dcbff;font:inherit;font-weight:650;cursor:pointer}
    .tune:hover{background:#182b48}`;

  let host = null, root = null, seq = 0;

  async function refresh() {
    if (!root) return;
    const mine = ++seq;
    const worn = (await getJson('https://avatar.roblox.com/v2/avatar/avatar'))?.assets || [];
    const th = worn.length
      ? await getJson(`https://thumbnails.roblox.com/v1/assets?assetIds=${worn.map(a => a.id).join(',')}&size=110x110&format=Png`)
      : null;
    if (mine !== seq) return;               // un clic plus récent relit déjà
    const src = new Map((th?.data || []).map(t => [t.targetId, t.imageUrl || '']));
    const accs = worn.filter(a => ACC.has(a.assetType?.id)).length;
    root.innerHTML = `<style>${CSS}</style><div class="card"><h4>${L.worn}<small>${accs}/10 ${L.accs}</small></h4>
      <div class="grid">${worn.map(a => `<img alt="${esc(a.name)}" title="${esc(a.name)}"${src.get(a.id) ? ` src="${esc(src.get(a.id))}"` : ''}>`).join('')}</div>
      <button class="tune" type="button">${L.tune}</button></div>`;
    root.querySelector('.tune').addEventListener('click', openTuner);
  }

  /* ---------------- 1er déc. : le cadrage des miniatures de l'avatar ----------------
   * Les réglages que Roblox garde pour la miniature « corps entier » (type 2) et la tête (type 1) :
   * une emote (la pose), le champ de vision, la rotation et la distance de la caméra. Lus avec
   * GET /v1/avatar/thumbnail-customizations, enregistrés avec POST /v1/avatar/thumbnail-customization,
   * remis à zéro avec DELETE …/{type}. L'aperçu est l'avatar en 3D (avatar-3d.js) filmé avec ces
   * réglages, en direct ; « Rendu Roblox » montre l'image que Roblox a vraiment produite. */
  const AV = 'https://avatar.roblox.com/v1/avatar';
  const TYPES = [[2, L.body, 'avatar'], [1, L.head, 'avatar-headshot']];
  // shortcut: bornes relevées sur l'app Roblox (pas d'API qui les publie), le serveur refuse le reste et son message s'affiche
  const RANGE = { fov: [15, 45, 0.1], rot: [-60, 60, 0.5], dist: { 2: [1, 2, 0.01], 1: [0.5, 2, 0.01] } };
  const rangeOf = (k, type) => (k === 'dist' ? RANGE.dist[type] : RANGE[k]);
  const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  const me = () => Number(document.querySelector('meta[name="user-data"]')?.dataset?.userid) || 0;

  let csrf = '';
  async function write(method, url, body) {
    csrf ||= document.querySelector('meta[name="csrf-token"]')?.dataset?.token || '';
    const go = () => fetch(url, { method, credentials: 'include', headers: { 'x-csrf-token': csrf, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    let r = await go();
    const fresh = r.headers.get('x-csrf-token');
    if (r.status === 403 && fresh) { csrf = fresh; r = await go(); }
    if (!r.ok) {
      const j = await r.json().catch(() => null);
      throw new Error(j?.errors?.[0]?.message || 'HTTP ' + r.status);
    }
  }
  const thumbOf = async (kind) => (await getJson(`https://thumbnails.roblox.com/v1/users/${kind}?userIds=${me()}&size=420x420&format=Png&isCircular=false`))?.data?.[0] || null;

  const TUNE_CSS = `:host{all:initial}
    *{box-sizing:border-box}
    .back{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(5,7,11,.7);backdrop-filter:blur(5px);
      font:13px/1.35 "Builder Sans",system-ui,sans-serif;color:#e8ecf5;animation:f .18s ease-out}
    @keyframes f{from{opacity:0}} @keyframes r{from{transform:translateY(12px) scale(.98);opacity:.4}}
    .sheet{display:grid;grid-template-columns:340px 300px;width:min(680px,96vw);max-height:94vh;overflow:hidden;border-radius:20px;border:1px solid #2c3a5c;
      background:linear-gradient(180deg,#161c2d,#10141f);box-shadow:0 30px 80px #000c,inset 0 1px 0 #ffffff10;animation:r .24s cubic-bezier(.2,.8,.2,1)}
    @media (max-width:700px){.sheet{grid-template-columns:1fr;overflow:auto}}
    .stage{position:relative;display:flex;flex-direction:column;padding:14px;border-right:1px solid #ffffff0d;
      background:radial-gradient(120% 80% at 50% 0%,#24365e,#10141f 70%)}
    .pv{position:relative;aspect-ratio:1;border-radius:16px;overflow:hidden;border:1px solid #ffffff14;
      background:radial-gradient(80% 60% at 50% 30%,#3b5288,#18213a 75%);touch-action:none}
    .pv canvas,.pv img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
    .pv canvas{cursor:grab} .pv canvas:active{cursor:grabbing}
    .pv[data-mode=roblox] canvas,.pv[data-mode=live] img{display:none}
    .pv .wait{position:absolute;inset:0;display:grid;place-items:center;color:#c8d2e6;font-size:12px;text-align:center;padding:20px;background:#10141f99}
    .pv .wait[hidden]{display:none}
    .mode{position:absolute;top:10px;left:10px;display:flex;gap:2px;padding:3px;border-radius:999px;background:#0b0f18cc;backdrop-filter:blur(6px)}
    .mode button{padding:4px 10px;border:0;border-radius:999px;background:none;color:#aab3c5;font:inherit;font-size:11px;font-weight:700;cursor:pointer}
    .mode button[aria-pressed=true]{background:#4d9fff;color:#fff}
    .hint{margin-top:10px;text-align:center;color:#8e98ad;font-size:11px}
    .side{display:flex;flex-direction:column;min-height:0}
    header{display:flex;align-items:center;gap:8px;padding:14px 14px 10px}
    header b{flex:1;font-size:15px} header i{font-style:normal;padding:2px 8px;border-radius:999px;background:#4d9fff22;color:#7db8ff;font-size:10px;font-weight:700}
    .x{width:30px;height:30px;border-radius:10px;border:1px solid #ffffff14;background:#ffffff08;color:#aab3c5;cursor:pointer;font-size:14px}
    .x:hover{color:#fff;border-color:#ffffff30}
    .body{flex:1;overflow:auto;padding:0 14px}
    .seg{display:flex;gap:2px;padding:3px;border-radius:11px;background:#1b2231}
    .seg button{flex:1;padding:7px 0;border:0;border-radius:8px;background:none;color:#aab3c5;font:inherit;font-weight:650;cursor:pointer}
    .seg button[aria-selected=true]{background:#2a3449;color:#fff;box-shadow:0 1px 0 #ffffff10 inset}
    .f{margin-top:12px}
    .lab{display:flex;align-items:center;gap:6px;margin-bottom:7px;color:#aab3c5;font-size:11.5px;font-weight:650}
    .lab span{flex:1}
    .num{width:64px;height:24px;padding:0 6px;border-radius:7px;border:1px solid #2a3347;background:#1b2231;color:#fff;font:inherit;font-size:12px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums}
    .num:focus{outline:none;border-color:#4d9fff}
    .unit{width:14px;flex:none !important;color:#8e98ad;font-size:11px}
    .undo{width:22px;height:22px;border:0;border-radius:6px;background:none;color:#8e98ad;cursor:pointer;font-size:13px;visibility:hidden}
    .undo.on{visibility:visible} .undo:hover{color:#fff;background:#ffffff10}
    input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:6px;border-radius:6px;cursor:pointer;
      background:linear-gradient(90deg,#4d9fff var(--p),#2a3347 var(--p))}
    input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:#fff;border:3px solid #4d9fff;box-shadow:0 2px 6px #0008}
    input[type=range]::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:#fff;border:3px solid #4d9fff}
    select,input.id{width:100%;height:32px;padding:0 9px;border-radius:9px;border:1px solid #2a3347;background:#1b2231;color:#e8ecf5;font:inherit}
    select:focus,input.id:focus{outline:none;border-color:#4d9fff}
    .row{display:flex;gap:6px} .row input{width:90px;flex:none}
    .note{margin-top:6px;color:#8e98ad;font-size:10.5px}
    .msg{margin:12px 14px 0;font-size:11.5px;color:#aab3c5;min-height:15px} .msg.err{color:#ff7a80} .msg.ok{color:#5fd99a}
    footer{display:flex;gap:8px;padding:12px 14px 14px}
    footer button{flex:1;height:36px;border-radius:10px;border:1px solid #2a3347;background:#1b2231;color:#dfe5f2;font:inherit;font-weight:650;cursor:pointer}
    footer button:hover:not(:disabled){border-color:#3d4a66}
    footer .ok{border-color:#2f6fd0;background:#4d9fff;color:#fff} footer .ok:hover:not(:disabled){background:#62abff}
    footer button:disabled{opacity:.45;cursor:default}`;

  const FMT = { fov: v => v.toFixed(1), rot: v => v.toFixed(1), dist: v => String(Math.round(v * 100)) };
  const UNIT = { fov: '°', rot: '°', dist: '%' };
  const parseNum = (k, s) => { const n = Number(String(s).replace(',', '.')); return k === 'dist' ? n / 100 : n; };

  let model3d = null;   // le modèle 3D, lu une fois par ouverture (relu après un enregistrement)

  async function openTuner() {
    if (document.getElementById('rn-avatar-tune')) return;
    const host2 = document.createElement('div');
    host2.id = 'rn-avatar-tune';
    const sr = host2.attachShadow({ mode: 'open' });
    document.body.appendChild(host2);
    let frame = 0;
    const close = () => { cancelAnimationFrame(frame); host2.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);

    const [savedRes, emotes] = await Promise.all([getJson(`${AV}/thumbnail-customizations`), getJson('https://avatar.roblox.com/v1/emotes')]);
    const custom = new Map((savedRes?.avatarThumbnailCustomizations || []).map(c => [c.thumbnailType, c]));
    const stateOf = (tp) => {
      const c = custom.get(tp);
      return { emote: Number(c?.emoteAssetId) || 0, fov: c?.camera?.fieldOfViewDeg ?? 30, rot: c?.camera?.yRotDeg ?? 0, dist: c?.camera?.distanceScale ?? 1 };
    };
    let type = 2, mode = 'live', busy = false;
    let saved = stateOf(type), cur = { ...saved };
    const emoteList = (Array.isArray(emotes) ? emotes : []).map(e => ({ id: Number(e.assetId), name: e.assetName }));
    // L'emote enregistrée n'est pas forcément équipée : son nom vient du catalogue.
    const names = new Map(emoteList.map(e => [e.id, e.name]));
    for (const c of custom.values()) {
      const id = Number(c.emoteAssetId);
      if (id && !names.has(id)) names.set(id, (await getJson(`https://economy.roblox.com/v2/assets/${id}/details`))?.Name || '#' + id);
    }
    const changed = () => ['emote', 'fov', 'rot', 'dist'].some(k => Math.abs(cur[k] - saved[k]) > 1e-6);

    let draw = null;
    const camSaved = () => { const c = custom.get(2)?.camera; return c ? { fov: c.fieldOfViewDeg, rot: c.yRotDeg, dist: c.distanceScale } : undefined; };
    const render = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (draw && model3d) draw(RoNote3D.cameraFor(model3d.meta, type, cur, camSaved()), cur.fov);
      });
    };

    const sliderHtml = (k) => {
      const [lo, hi, step] = rangeOf(k, type);
      const pct = ((cur[k] - lo) / (hi - lo)) * 100;
      return `<div class="f"><div class="lab"><span>${esc(L[k])}</span>
          <button class="undo${Math.abs(cur[k] - saved[k]) > 1e-6 ? ' on' : ''}" data-undo="${k}" title="${esc(L.undo)}" aria-label="${esc(L.undo)}">↺</button>
          <input class="num" data-num="${k}" value="${FMT[k](cur[k])}" inputmode="decimal" aria-label="${esc(L[k])}"><span class="unit">${UNIT[k]}</span></div>
        <input type="range" data-k="${k}" min="${lo}" max="${hi}" step="${step}" value="${clamp(cur[k], [lo, hi])}" style="--p:${clamp(pct, [0, 100])}%" aria-label="${esc(L[k])}"></div>`;
    };

    const paint = () => {
      const emoteOpts = [...names].filter(([id]) => id === cur.emote || emoteList.some(e => e.id === id));
      sr.innerHTML = `<style>${TUNE_CSS}</style><div class="back"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(L.title)}">
        <div class="stage">
          <div class="pv" data-mode="${mode}"><canvas></canvas><img alt="">
            <div class="wait" hidden></div>
            <div class="mode" role="group"><button data-mode="live" aria-pressed="${mode === 'live'}">${esc(L.live)}</button>
              <button data-mode="roblox" aria-pressed="${mode === 'roblox'}">${esc(L.roblox)}</button></div></div>
          <div class="hint">${esc(mode === 'live' ? L.hintLive : L.hintRoblox)}</div>
        </div>
        <div class="side">
          <header><b>${esc(L.title)}</b><i>RoNote</i><button class="x" data-close aria-label="${esc(L.close)}">✕</button></header>
          <div class="body">
            <div class="seg" role="tablist">${TYPES.map(([tp, label]) => `<button role="tab" data-type="${tp}" aria-selected="${tp === type}">${esc(label)}</button>`).join('')}</div>
            <div class="f"><div class="lab"><span>${esc(L.emote)}</span></div><div class="row">
              <select data-emote><option value="0">${esc(L.noEmote)}</option>
                ${emoteOpts.map(([id, name]) => `<option value="${id}"${id === cur.emote ? ' selected' : ''}>${esc(name)}</option>`).join('')}</select>
              <input class="id" type="text" inputmode="numeric" data-emote-id placeholder="${esc(L.emoteId)}" aria-label="${esc(L.emoteId)}"></div>
              <div class="note">${esc(L.emoteNote)}</div></div>
            ${['fov', 'rot', 'dist'].map(sliderHtml).join('')}
          </div>
          <div class="msg" role="status"></div>
          <footer><button data-reset>${esc(L.reset)}</button><button class="ok" data-save${changed() ? '' : ' disabled'}>${esc(L.save)}</button></footer>
        </div></div></div>`;
      mount3d();
      showThumb();
    };

    const msg = (text, tone = '') => { const m = sr.querySelector('.msg'); if (m) { m.textContent = text; m.className = 'msg' + (tone ? ' ' + tone : ''); } };
    const wait = (text) => { const w = sr.querySelector('.wait'); if (w) { w.hidden = !text; w.textContent = text || ''; } };

    async function mount3d() {
      const canvas = sr.querySelector('canvas');
      if (mode !== 'live') return;
      if (!model3d) {
        wait(L.loading3d);
        try { model3d = await RoNote3D.load(me()); } catch {
          if (canvas.isConnected) { mode = 'roblox'; paint(); msg(L.no3d, 'err'); }
          return;
        }
        if (!canvas.isConnected) return;
        wait('');
      }
      try { draw = RoNote3D.view(canvas, model3d); } catch { mode = 'roblox'; paint(); msg(L.no3d, 'err'); return; }
      render();
      // Glisser tourne la caméra, la molette l'éloigne ou la rapproche : les curseurs suivent.
      let drag = null;
      canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, rot: cur.rot }; canvas.setPointerCapture(e.pointerId); });
      canvas.addEventListener('pointermove', (e) => { if (drag) setVal('rot', drag.rot - (e.clientX - drag.x) * 0.35); });
      canvas.addEventListener('pointerup', () => { drag = null; });
      canvas.addEventListener('wheel', (e) => { e.preventDefault(); setVal('dist', cur.dist + Math.sign(e.deltaY) * 0.05); }, { passive: false });
    }

    async function showThumb(before = null) {
      const img = sr.querySelector('.pv img');
      const kind = TYPES.find(x => x[0] === type)[2];
      // Après un enregistrement, Roblox redessine : on relit (jusqu'à ~25 s) tant que l'image n'a pas changé.
      for (let n = 0; n < (before ? 16 : 1); n++) {
        const th = await thumbOf(kind);
        if (!img.isConnected) return;
        if (th?.imageUrl && th.state === 'Completed' && th.imageUrl !== before) { img.src = th.imageUrl; break; }
        if (before) await new Promise(r => setTimeout(r, 1500));
      }
      if (before) wait('');
    }

    /** Une valeur change (curseur, champ, glisser, molette) : bornée, affichée, et l'aperçu suit. */
    function setVal(k, v, { fromNum = false } = {}) {
      const rg = rangeOf(k, type);
      cur[k] = clamp(Number.isFinite(v) ? v : cur[k], rg);
      const range = sr.querySelector(`[data-k="${k}"]`), num = sr.querySelector(`[data-num="${k}"]`);
      if (range) { range.value = cur[k]; range.style.setProperty('--p', ((cur[k] - rg[0]) / (rg[1] - rg[0])) * 100 + '%'); }
      if (num && !fromNum) num.value = FMT[k](cur[k]);
      sr.querySelector(`[data-undo="${k}"]`)?.classList.toggle('on', Math.abs(cur[k] - saved[k]) > 1e-6);
      refreshSave();
      render();
    }
    const refreshSave = () => { const b = sr.querySelector('[data-save]'); if (b) b.disabled = busy || !changed(); };

    async function act(fn, okText) {
      if (busy) return;
      busy = true;
      sr.querySelectorAll('footer button').forEach(b => { b.disabled = true; });
      const before = sr.querySelector('.pv img')?.src || '';
      try {
        await fn();
        await write('POST', `${AV}/redraw-thumbnail`).catch(() => {});   // limité par Roblox : l'enregistrement redessine de toute façon
        model3d = null;                                                    // la caméra de Roblox a changé : le modèle se relit
        mode = 'roblox';
        busy = false;
        paint();
        msg(okText, 'ok');
        wait(L.drawing);
        await showThumb(before);
      } catch (e) {
        busy = false;
        msg(L.fail + ' ' + (e?.message || e), 'err');
        sr.querySelectorAll('footer button').forEach(b => { b.disabled = false; });
        refreshSave();
      }
    }

    sr.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.k) setVal(t.dataset.k, Number(t.value));
      else if (t.dataset.num) { const v = parseNum(t.dataset.num, t.value); if (t.value !== '' && Number.isFinite(v)) setVal(t.dataset.num, v, { fromNum: true }); }
      else if (t.matches('[data-emote]')) { cur.emote = Number(t.value) || 0; refreshSave(); }
      else if (t.matches('[data-emote-id]')) {
        t.value = t.value.replace(/\D/g, '').slice(0, 20);
        cur.emote = Number(t.value) || Number(sr.querySelector('[data-emote]').value) || 0;
        refreshSave();
      }
    });
    // Un champ numérique quitté : sa valeur bornée s'y réaffiche.
    sr.addEventListener('change', (e) => { if (e.target.dataset.num) setVal(e.target.dataset.num, cur[e.target.dataset.num]); });
    sr.addEventListener('click', (e) => {
      const el = e.target.closest('button, .back');
      if (!el) return;
      if (el.matches('.back')) { if (e.target === el) close(); return; }
      if ('close' in el.dataset) close();
      else if (el.dataset.undo) setVal(el.dataset.undo, saved[el.dataset.undo]);
      else if (el.dataset.mode) { mode = el.dataset.mode; paint(); }
      else if (el.dataset.type) { type = Number(el.dataset.type); saved = stateOf(type); cur = { ...saved }; paint(); }
      else if ('save' in el.dataset) {
        act(async () => {
          const body = { thumbnailType: type, emoteAssetId: cur.emote, camera: { fieldOfViewDeg: cur.fov, yRotDeg: cur.rot, distanceScale: cur.dist } };
          await write('POST', `${AV}/thumbnail-customization`, body);
          custom.set(type, body);
          if (cur.emote && !names.has(cur.emote)) names.set(cur.emote, '#' + cur.emote);
          saved = { ...cur };
        }, L.saved);
      } else if ('reset' in el.dataset) {
        act(async () => {
          await write('DELETE', `${AV}/thumbnail-customization/${type}`);
          custom.delete(type);
          saved = stateOf(type); cur = { ...saved };
        }, L.wasReset);
      }
    });
    paint();
  }

  const REDRAW_RE = /^(redraw|redessiner|redibujar|neu zeichnen|redesenhar|ridisegna)$/i;
  function mount() {
    if (host?.isConnected) return;
    const link = [...document.querySelectorAll('a, button, span')]
      .find(el => !el.childElementCount && REDRAW_RE.test((el.textContent || '').trim()));
    if (!link?.parentElement) return;
    host = host || document.createElement('div');
    root = root || host.attachShadow({ mode: 'open' });
    link.parentElement.after(host);
    refresh();
  }

  window.addEventListener('message', (e) => {
    if (e.source === window && e.data?.__ronote === 'avatar-changed') refresh();
  });
  new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
