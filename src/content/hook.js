/**
 * Injecte dans le contexte de la page Roblox (monde MAIN).
 *
 * Pourquoi : l'API refuse (403) le detail des trades contenant un bundle quand
 * la requete vient du service worker. La page, elle, les affiche sans probleme.
 * Plutot que de deviner l'endpoint et les en-tetes qu'elle utilise, on ecoute
 * ses propres reponses et on les transmet a l'extension.
 *
 * On n'intercepte QUE les reponses de detail de trade, et on ne les modifie pas.
 * Seule exception : le module de l'editeur d'avatar, execute avec la limite
 * d'accessoires du serveur (10 au total) pour pouvoir les empiler.
 */
(() => {
  // N'importe quel service de Roblox qui sert le detail d'un trade : la page
  // des trades a change d'implementation plusieurs fois (trades.roblox.com/v1,
  // /v2, puis apis.roblox.com/...). Ce qui ne change pas, c'est la forme de
  // l'URL : « .../trades/{identifiant} ». On l'attrape quel que soit l'hote,
  // et on verifie ENSUITE que la reponse ressemble bien a un trade : sinon un
  // autre point d'entree finirait pris pour un detail de trade.
  const TRADE_RE = /\/\/[^/]*roblox\.com\/(?:[^?#]*\/)?trades\/(\d+)(?:$|[?#/])/i;

  // L'envoi d'un trade (« Make Offer ») : sa reponse porte le numero du trade cree. Seul ce
  // numero part vers l'extension (historique d'envoi, content/sent-history.js).
  // Le counter (« …/trades/{id}/counter ») crée lui aussi un trade envoyé : même traitement.
  const SEND_RE = /\/\/[^/]*roblox\.com\/(?:[^?#]*\/)?trades\/(?:send|\d+\/counter)(?:$|[?#])/i;
  // Accepter, refuser, annuler : la page dit seulement « c'est fait », RoNote relit alors ses listes sans attendre.
  const ACT_RE = /\/\/[^/]*roblox\.com\/(?:[^?#]*\/)?trades\/\d+\/(?:accept|decline)(?:$|[?#])/i;
  const acted = () => window.postMessage({ __ronote: 'trade-acted' }, location.origin);
  // Trop de refus d'un coup : Roblox n'affiche qu'une erreur vague, RoNote dit combien de temps patienter (send-quota.js).
  const limited = (header) => window.postMessage({ __ronote: 'trade-limited', seconds: Number(header('retry-after')) || Number(header('x-ratelimit-reset')) || 0 }, location.origin);
  const sent = (j, url = '') => {
    const id = j && typeof j === 'object' ? (j.id ?? j.tradeId) : null;
    if (!/^\d+$/.test(String(id ?? ''))) return;
    // Une contre-offre ne compte pas dans la limite d'envois de Roblox : le service worker la met à part.
    const counter = /\/counter(?:$|[?#])/i.test(url);
    try { window.postMessage({ __ronote: 'trade-sent', tradeId: String(id), counter }, location.origin); } catch { /* ignore */ }
  };

  const looksLikeTrade = (j) => !!j && typeof j === 'object'
    && (Array.isArray(j.offers) || j.participantAOffer || j.participantBOffer
      || Array.isArray(j.participants) || j.tradeStatus || j.status);

  const send = (id, data) => {
    if (!looksLikeTrade(data)) return;
    try {
      window.postMessage({ __ronote: 'trade-detail', tradeId: String(id), detail: data }, location.origin);
    } catch { /* donnee non clonable : on laisse tomber */ }
  };

  // La page joint le meme jeton a chacune de ses requetes : seul un jeton
  // nouveau vaut un message, sinon chaque requete reveillerait le service worker.
  let lastToken = '';
  const sendToken = (token) => {
    if (!token || String(token) === lastToken) return;
    lastToken = String(token);
    window.postMessage({ __ronote: 'csrf', token: lastToken }, location.origin);
  };

  const AVATAR_SAVE_RE = /\/\/avatar\.roblox\.com\/v\d+\/avatar(?:$|[?#])/i;

  // --- fetch ---------------------------------------------------------
  const origFetch = window.fetch;
  let avatarFetch = null;   // l'éditeur d'avatar, plus bas : l'aperçu 3D déjà connu est rendu sans requête
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      let ours = null;
      try { ours = avatarFetch?.(args); } catch { /* une forme inattendue ne doit jamais casser la requête de Roblox */ }
      const res = ours ?? origFetch.apply(this, args);
      try {
        // Depuis décembre 2026 l'éditeur d'avatar enregistre par fetch, plus par XHR.
        const req = args[0], method = args[1]?.method || req?.method || 'GET';
        if (/^patch$/i.test(method) && AVATAR_SAVE_RE.test(typeof req === 'string' ? req : req?.url || req?.href || '')) {
          res.then(r => { if (r.ok) window.postMessage({ __ronote: 'avatar-changed' }, location.origin); }, () => {});
        }
        const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
        const m = SEND_RE.test(url) ? null : TRADE_RE.exec(url);
        if (ACT_RE.test(url)) res.then(r => { if (r?.ok) acted(); else if (r?.status === 429) limited(h => r.headers.get(h)); }, () => {});
        else if (m) {
          res.then(r => {
            if (!r?.ok) return;
            r.clone().json().then(j => send(m[1], j)).catch(() => {});
          }).catch(() => {});
        } else if (SEND_RE.test(url)) {
          res.then(r => { if (r?.ok) r.clone().json().then(j => sent(j, url)).catch(() => {}); }).catch(() => {});
        }
        // La page ajoute le jeton CSRF a ses requetes : on le recupere au vol.
        const h = args[1]?.headers;
        if (h) {
          const t = typeof h.get === 'function' ? h.get('x-csrf-token') : (h['x-csrf-token'] || h['X-CSRF-TOKEN']);
          sendToken(t);
        }
      } catch { /* ne jamais casser la page */ }
      return res;
    };
  }

  // --- XMLHttpRequest ------------------------------------------------
  const origOpen = XMLHttpRequest.prototype.open;
  const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    try { this.__ronoteUrl = String(url || ''); this.__ronotePatch = /^patch$/i.test(method); } catch { /* ignore */ }
    return origOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    try { if (String(name).toLowerCase() === 'x-csrf-token') sendToken(value); } catch { /* ignore */ }
    return origSetHeader.call(this, name, value);
  };

  // L'éditeur d'avatar limite chaque type d'accessoire (3 chapeaux, 1 du reste) ; le serveur, lui,
  // accepte 10 accessoires au total (vérifié le 6/12 : 4 chapeaux, success:true).
  // Depuis décembre 2026 la page est en Next.js : la règle vit dans `addAssetToAvatar`, exportée
  // par e.s(["addAssetToAvatar", 0, fn, "getAssetTypeById", 0, fn, "isAccessoryType", 0, fn, …], id)
  // depuis un morceau Turbopack au nom haché, enregistré par TURBOPACK.push([script, id, fabrique, …]).
  // On enveloppe cette fabrique et on remplace l'export par le nôtre : AUCUN code généré (la CSP de
  // la page refuse eval ET les scripts en ligne, c'est ce qui a cassé la première version).
  // Export absent ou changé chez Roblox : on n'y touche pas, l'éditeur garde sa limite.
  const ACC_MAX = 10;
  let wornBefore = null;   // la tenue d'avant le dernier changement fait par RoNote, pour « Annuler »
  const accExports = (exp) => {
    const at = (name) => { const i = exp.indexOf(name); return i >= 0 && exp[i + 1] === 0 && typeof exp[i + 2] === 'function' ? i + 2 : -1; };
    const iAdd = at('addAssetToAvatar'), iType = at('getAssetTypeById'), iAcc = at('isAccessoryType');
    if (iAdd < 0 || iType < 0 || iAcc < 0) return;
    const add = exp[iAdd], typeById = exp[iType], isAcc = exp[iAcc];
    const accOf = (a) => { const t = a?.assetType; return !!t && isAcc(t.name || typeById(t.id)?.name); };
    // Les types d'accessoires de la table de Roblox (Hat, Hair, Face…) : leur maxNumber est lu à chaque appel.
    const accTypes = [];
    for (let id = 1; id < 200; id++) { const t = typeById(id); if (t && isAcc(t.name)) accTypes.push(t); }
    exp[iAdd] = function (asset, list, clear, ignoreLimits) {
      if (ignoreLimits || !accOf(asset)) return add.apply(this, arguments);
      const saved = accTypes.map(t => [t, t.maxNumber]);
      let out;
      try {
        accTypes.forEach(t => { t.maxNumber = ACC_MAX; });
        out = add.apply(this, arguments);
      } finally { saved.forEach(([t, m]) => { t.maxNumber = m; }); }
      let n = 0;   // le nouvel accessoire vient en tête : au-delà de 10, ce sont les plus anciens qui tombent
      if (!Array.isArray(out)) return out;
      const kept = out.filter(a => !accOf(a) || ++n <= ACC_MAX);
      const gone = out.filter(a => !kept.includes(a));
      if (gone.length) {
        wornBefore = list;
        window.postMessage({ __ronote: 'avatar-full', names: gone.map(a => String(a.name || '')) }, location.origin);
      }
      return kept;
    };
  };
  const wrapFactory = (f) => {
    if (typeof f !== 'function' || !Function.prototype.toString.call(f).includes('"addAssetToAvatar"')) return f;
    return function (ctx, ...rest) {
      if (ctx && typeof ctx.s === 'function') {
        const s = ctx.s;
        ctx.s = function (exp, ...more) {
          try { if (Array.isArray(exp)) accExports(exp); } catch { /* export d'origine */ }
          return s.call(this, exp, ...more);
        };
      }
      return f.call(this, ctx, ...rest);
    };
  };
  const wrapPush = (tp) => {
    if (!tp || typeof tp.push !== 'function' || tp.__ronote) return tp;
    const push = tp.push;
    tp.push = function (...chunks) {
      try { chunks = chunks.map(c => (Array.isArray(c) ? c.map(wrapFactory) : c)); } catch { /* morceau d'origine */ }
      return push.apply(this, chunks);
    };
    Object.defineProperty(tp, '__ronote', { value: true });
    return tp;
  };
  if (/^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/my\/avatar/i.test(location.pathname || '')) {   // préfixe de langue possible (/fr/my/avatar)
    try {
      let tp = wrapPush(globalThis.TURBOPACK);
      Object.defineProperty(globalThis, 'TURBOPACK', {
        configurable: true, enumerable: true,
        get: () => tp,
        set: (v) => { tp = wrapPush(v); }
      });
    } catch { /* propriété verrouillée : l'éditeur garde sa limite */ }

    /* L'aperçu 3D, plus vite. Roblox met ~7 s à dessiner une tenue ; l'éditeur y ajoutait 1 s avant de demander, des essais
       de plus en plus espacés, et un cadre vide pendant ce temps. Ici : le dessin part dès le clic (/v1/avatar/render, celui
       de « Essayer » dans la boutique, rien n'est enregistré), ou quand la souris s'arrête sur un accessoire ; l'éditeur
       n'est prévenu qu'une fois l'image prête (l'ancienne reste à l'écran), et une tenue déjà vue revient sans attendre.
       Au moindre doute (forme changée chez Roblox, 429, délai dépassé), l'éditeur fait comme avant. */
    const later = window.setTimeout.bind(window), wait = (ms) => new Promise(r => later(r, ms));
    const urls = new Map();   // tenue → adresse de son modèle 3D
    let model = null, shownKey = '', live = '', asked = [], bump = 0, saving = Promise.resolve(), savedAt = 0, quietUntil = 0, madeN = 0;
    const keyOf = (m) => JSON.stringify([m.assets.map(a => [a.id, a.meta || 0]).sort((a, b) => a[0] - b[0]), m.bodyColors, m.scales, m.playerAvatarType]);
    const keep = (map, key, value, max) => { map.delete(key); map.set(key, value); if (map.size > max) map.delete(map.keys().next().value); return value; };
    const known = (m, url) => { study(m, url).catch(() => {}); return keep(urls, keyOf(m), url, 60); };
    // Roblox bloque vers 30 demandes par minute : 20 au plus, dont 8 pour les survols, et une pause d'une minute après un refus.
    const room = (max) => { const t = Date.now(); asked = asked.filter(x => t - x < 60e3); return t > quietUntil && asked.length < max; };
    async function render(m, max = 20) {
      if (!room(max)) return null;
      asked.push(Date.now());
      const post = () => origFetch.call(window, 'https://avatar.roblox.com/v1/avatar/render', {
        method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json', 'x-csrf-token': lastToken },
        body: JSON.stringify({ thumbnailConfig: { thumbnailId: 1, thumbnailType: '3d', size: '420x420' }, avatarDefinition: {
          assets: m.assets.map(a => ({ id: a.id, ...(a.meta ? { meta: a.meta } : {}) })), bodyColors: m.bodyColors, scales: m.scales,
          playerAvatarType: { playerAvatarType: m.playerAvatarType } } })
      });
      let r = await post();
      const token = r.status === 403 && r.headers.get('x-csrf-token');
      if (token) { sendToken(token); r = await post(); }
      if (!r.ok) { quietUntil = Date.now() + 60e3; return null; }
      const j = await r.json();
      return j.state === 'Completed' && j.imageUrl ? known(m, j.imageUrl) : null;
    }
    /* Le modèle est un fichier OBJ fait de morceaux : un par accessoire (« g Handle6 »), et le corps. Deux tenues qui ne
       diffèrent que d'un accessoire montrent quel morceau est le sien : il s'ajoute ou s'enlève ensuite ici, sans Roblox. */
    const LIGHT = new Set([8, 42, 43, 44, 45, 46, 47]);   // les accessoires rigides : ils ne déforment ni le corps ni les autres
    const types = new Map(), studied = new Map(), parts = new Map(), made = new Map(), files = new Map();
    const isLight = (a) => LIGHT.has(types.get(a.id));
    const partKey = (m, a) => keyOf({ ...m, assets: m.assets.filter(x => !isLight(x)) }) + a.id + JSON.stringify(a.meta || 0);
    const baseOf = (m) => partKey(m, { id: '' });
    const lightOf = (m) => new Map(m.assets.filter(isLight).map(a => [partKey(m, a), a]));
    const shape = (block) => block.slice(block.indexOf('\nv '), block.indexOf('usemtl'));
    const count = (blocks) => { const n = [0, 0, 0]; for (const b of blocks) ['v', 'vt', 'vn'].forEach((k, i) => { n[i] += b.split(`\n${k} `).length - 1; }); return n; };
    // Un accessoire jamais vu : avatar-plus.js le pose sur ce corps (avatar/item.js). Sans réponse, Roblox dessine comme avant.
    const asks = new Map(); let fitReady = false, askN = 0;
    const ask = (msg) => (fitReady ? new Promise(r => { const n = ++askN; asks.set(n, r); later(() => { asks.delete(n); r(null); }, 8000); window.postMessage({ __ronote: 'avatar-fit', n, ...msg }, location.origin); }) : Promise.resolve(null));
    window.addEventListener('message', (e) => {
      if (e.source !== window) return;
      if (e.data?.__ronote === 'avatar-fit-ready') { fitReady = true; for (const it of studied.values()) if (it.blocks) teach(it); }
      else if (e.data?.__ronote === 'avatar-fitted') { asks.get(e.data.n)?.(e.data.out); asks.delete(e.data.n); }
    });
    /** Ce que la tenue portée apprend : où tombe chaque emplacement, et quel morceau est à quel accessoire. */
    async function teach(it) {
      const worn = it.m.assets.filter(isLight), rank = it.blocks.map((b, i) => (/^g Handle\d/.test(b) ? i : -1)).filter(i => i >= 0);
      if (!worn.length || !rank.length) return;
      const found = await ask({ op: 'learn', key: baseOf(it.m), blocks: rank.map(i => it.blocks[i]), ids: worn.map(a => a.id) });
      for (const [id, r] of found || []) {
        const a = worn.find(x => x.id === id), i = rank[r], name = /^g (\S+)/.exec(it.blocks[i])[1], mtl = it.mtl.split(/^(?=newmtl )/m).find(x => x.startsWith(`newmtl ${name}Mtl`));
        if (mtl && !parts.has(partKey(it.m, a))) keep(parts, partKey(it.m, a), { block: it.blocks[i], name, mtl, from: count(it.blocks.slice(0, i)), json: it.json }, 60);
      }
    }
    /** Les morceaux qui manquent à cette tenue, posés ici. false : il en manque encore. */
    const prepare = async (m) => (await Promise.all(m.assets.filter(isLight).map(async a => {
      const k = partKey(m, a);
      if (parts.has(k)) return true;
      const p = await ask({ op: 'part', key: baseOf(m), id: a.id });
      if (p && !parts.has(k)) keep(parts, k, { ...p, from: [0, 0, 0] }, 60);
      return !!p;
    }))).every(Boolean);
    /** La caméra recule si l'accessoire dépasse. */
    const widen = (j, { lo, hi }) => {
      const ax = ['x', 'y', 'z'], min = {}, max = {}, position = {};
      ax.forEach((k, i) => { min[k] = Math.min(j.aabb.min[k], lo[i]); max[k] = Math.max(j.aabb.max[k], hi[i]); });
      const size = (a, b) => Math.hypot(...ax.map(k => b[k] - a[k])), by = size(min, max) / size(j.aabb.min, j.aabb.max);
      ax.forEach(k => { position[k] = (min[k] + max[k]) / 2 + (j.camera.position[k] - (j.aabb.min[k] + j.aabb.max[k]) / 2) * by; });
      return { ...j, aabb: { min, max }, camera: { ...j.camera, position } };
    };
    const forget = () => { for (const map of [urls, studied, parts, made, files]) map.clear(); shownKey = ''; };
    /** Lit un modèle, tous ses fichiers à la fois : l'éditeur, qui les lit l'un après l'autre, les trouve en cache. */
    function study(m, url) {
      const key = keyOf(m);
      if (studied.has(key)) return studied.get(key).ready;
      const cdn = (hash) => { let i = 31; for (const c of hash) i ^= c.charCodeAt(0); return `https://t${i % 8}.rbxcdn.com/${hash}`; };
      const get = async (u) => { const r = await origFetch.call(window, u); if (!r.ok) throw new Error(String(r.status)); return r.text(); };
      const it = { m };
      it.ready = (async () => {
        const json = JSON.parse(await get(url));
        const [obj, mtl] = await Promise.all([get(cdn(json.obj)), get(cdn(json.mtl)), ...[...new Set(json.textures || [])].map(h => get(cdn(h)).catch(() => ''))]);
        Object.assign(it, { json, mtl, blocks: obj.split(/^(?=g )/m) });
        for (const other of studied.values()) if (other.blocks && other !== it) { learn(it, other); learn(other, it); }
        teach(it).catch(() => {});
      })();
      it.ready.catch(() => studied.delete(key));
      return keep(studied, key, it, 6).ready;
    }
    /** `big` = `small` et un accessoire de plus : garde son morceau. */
    function learn(big, small) {
      if (baseOf(big.m) !== baseOf(small.m)) return;
      const a = lightOf(big.m), b = lightOf(small.m), more = [...a.keys()].filter(k => !b.has(k));
      if (more.length !== 1 || a.size !== b.size + 1 || parts.has(more[0])) return;
      const had = new Set(small.blocks.map(shape)), i = big.blocks.findIndex(x => !had.has(shape(x)));
      // Un seul morceau d'écart, et c'est un accessoire : sinon la tenue a changé autrement, on ne devine pas.
      if (i < 0 || big.blocks.length !== small.blocks.length + 1 || big.blocks.filter(x => !had.has(shape(x))).length !== 1) return;
      const block = big.blocks[i], name = /^g (Handle\d+)\s/.exec(block)?.[1];
      const mtl = name && big.mtl.split(/^(?=newmtl )/m).find(x => x.startsWith(`newmtl ${name}Mtl`));
      if (mtl) keep(parts, more[0], { block, name, mtl, from: count(big.blocks.slice(0, i)), json: big.json }, 60);
    }
    /** La tenue faite à partir d'un modèle déjà lu et des morceaux connus. null : il en manque un. */
    function compose(m) {
      const key = keyOf(m), want = lightOf(m);
      if (made.has(key)) return made.get(key);
      for (const s of [...studied.values()].reverse()) {
        if (!s.blocks || baseOf(s.m) !== baseOf(m)) continue;
        const has = lightOf(s.m), add = [...want.keys()].filter(k => !has.has(k)), drop = [...has.keys()].filter(k => !want.has(k));
        if (![...add, ...drop].every(k => parts.has(k))) continue;
        const gone = new Set(drop.map(k => shape(parts.get(k).block)));
        // Enlever : ses faces seulement, la numérotation des autres morceaux ne bouge pas.
        const blocks = s.blocks.map(b => (gone.has(shape(b)) ? b.replace(/^f .*$/gm, '') : b));
        let { json, mtl } = s;
        const total = count(blocks), far = (j) => Math.hypot(j.camera.position.x, j.camera.position.z);
        add.forEach((k, n) => {
          const p = parts.get(k), name = `Handle${900 + n}`, by = total.map((t, i) => t - p.from[i]);
          blocks.push('\n' + p.block.replace(/^f .*$/gm, l => l.replace(/(\d+)\/(\d*)\/(\d+)/g, (_, v, t, vn) => `${+v + by[0]}/${t && +t + by[1]}/${+vn + by[2]}`))
            .replace(`g ${p.name}`, `g ${name}`).replace(`usemtl ${p.name}Mtl`, `usemtl ${name}Mtl`));
          mtl += '\n' + p.mtl.replace(`newmtl ${p.name}Mtl`, `newmtl ${name}Mtl`);
          count([p.block]).forEach((x, i) => { total[i] += x; });
          json = { ...(p.lo ? (json.aabb ? widen(json, p) : json) : far(p.json) > far(json) ? p.json : json), textures: [...new Set([...json.textures || [], ...(p.textures || p.json.textures || [])])] };
        });
        const id = `ronote-${++madeN}`;
        keep(files, id, { [id]: JSON.stringify({ ...json, obj: id + '-obj', mtl: id + '-mtl' }), [id + '-obj']: blocks.join(''), [id + '-mtl']: mtl }, 4);
        return keep(made, key, `https://t0.rbxcdn.com/${id}`, 4);
      }
      return null;
    }
    /** Le modèle 3D d'une tenue : le rendu à l'essai et la vignette du compte, au premier prêt. null : à l'éditeur de jouer. */
    async function draw(m, current) {
      const key = keyOf(m), end = Date.now() + 20e3;
      for (const a of editor()?.worn || []) types.set(a.id, a.assetType?.id);
      let done = urls.get(key) || compose(m);
      const trial = async () => {
        for (const pause of [0, 3500, 1600, 900, 800, 800, 1000, 1800, 3000]) {
          await wait(pause);
          if (done || !current()) return;
          const url = await render(m).catch(() => null);
          if (url) done = url;
        }
      };
      const account = async () => {
        await saving;
        while (!done && current() && live && Date.now() < end) {
          await wait(Date.now() - savedAt < 1500 ? 1500 : 900);   // juste après l'enregistrement, Roblox rend encore l'ancienne
          const j = await origFetch.call(window, live, { credentials: 'include' }).then(r => r.json()).catch(() => null);
          if (!done && current() && keyOf(model) === key && j?.state === 'Completed' && j.imageUrl) done = known(m, j.imageUrl);
        }
      };
      if (!done) await Promise.race([prepare(m).then(all => { if (all && !done) done = compose(m); }).catch(() => {}), wait(2500)]);
      if (done || !current()) return done || null;   // déjà vue, ou assemblée ici
      trial(); account();
      while (!done && current() && Date.now() < end) await wait(80);
      if (done) await Promise.race([study(m, done).catch(() => {}), wait(2500)]);
      return done || null;
    }
    avatarFetch = (args) => {
      const url = String(args[0]?.url || args[0]?.href || args[0] || '');
      const ours = /\.rbxcdn\.com\/((ronote-\d+)[\w-]*)$/.exec(url), file = ours && files.get(ours[2])?.[ours[1]];
      if (file) return Promise.resolve(new Response(file, { status: 200 }));
      if (/\/\/thumbnails\.roblox\.com\/v1\/users\/avatar-3d/i.test(url)) {
        live = url;
        const key = model && keyOf(model), hit = key && key === shownKey && (urls.get(key) || made.get(key));
        if (hit) return Promise.resolve(new Response(JSON.stringify({ targetId: Number(new URL(url).searchParams.get('userId')) || 0, state: 'Completed', imageUrl: hit, version: 'TN3' }), { status: 200, headers: { 'content-type': 'application/json' } }));
        const res = origFetch.apply(window, args);
        // La tenue du chargement : la garder, y revenir (« Annuler ») sera immédiat.
        const first = model;
        if (key && !savedAt) res.then(r => r.clone().json()).then(j => { if (!savedAt && j?.state === 'Completed') { keep(urls, key, j.imageUrl, 60); shownKey = key; later(() => study(first, j.imageUrl).catch(() => {}), 1000); } }).catch(() => {});
        return res;
      }
      if (!/\/\/avatar\.roblox\.com\//i.test(url)) return;
      const method = String(args[1]?.method || args[0]?.method || 'GET').toUpperCase();
      if (method === 'POST' && /redraw-thumbnail/.test(url)) { forget(); return; }   // « Redraw » : tout est à refaire
      if (!AVATAR_SAVE_RE.test(url)) return;
      if (method === 'GET') {
        const res = origFetch.apply(window, args);
        res.then(r => r.clone().json()).then(j => { if (!j?.avatarModel?.assets) return; model = j.avatarModel; for (const a of model.assets) types.set(a.id, a.assetType?.id); }).catch(() => {});
        return res;
      }
      const change = method === 'PATCH' && model && JSON.parse(args[1]?.body || '{}').avatarDefinition?.updateAvatarModel;
      if (!change) return;
      const before = model, mine = model = { ...model, ...change };
      const res = origFetch.apply(window, args), undo = () => { if (model === mine) model = before; };
      savedAt = Date.now();
      saving = res.then(r => { savedAt = Date.now(); if (!r.ok) undo(); }, undo);
      return res;
    };
    // L'éditeur redemande son aperçu 1 s après un changement, par `setTimeout(() => { set(e => e + 1) }, 1000)` : c'est cet appel qu'on retient.
    window.setTimeout = function (fn, ms, ...rest) {
      const ours = ms === 1000 && model && typeof fn === 'function' && /^\(\)=>\{\w+\(\w+=>\w+\+1\)\}$/.test(Function.prototype.toString.call(fn).replace(/\s/g, ''))
        && document.querySelector('.toggle-three-dee')?.textContent.trim() === '2D';   // l'aperçu est en 3D
      if (!ours) return later(fn, ms, ...rest);
      const mine = ++bump, current = () => mine === bump;
      return later(async () => {   // 60 ms : l'enregistrement part juste après
        const m = model, key = keyOf(m);
        if (key === shownKey) return void later(() => { if (current()) fn(); }, 940);
        window.postMessage({ __ronote: 'avatar-draw', on: true }, location.origin);
        const url = await draw(m, current).catch(() => null);
        if (!current()) return;   // un autre changement a suivi : c'est lui qui prévient
        shownKey = url && keyOf(model) === key ? key : '';
        window.postMessage({ __ronote: 'avatar-draw', on: false }, location.origin);
        fn();
      }, 60);
    };
    // La souris s'arrête sur un accessoire (grille de Roblox, recherche ou encart de RoNote) : son dessin commence.
    let dwell = 0;
    document.addEventListener?.('pointerover', (e) => {
      clearTimeout(dwell);
      const el = e.composedPath().find(n => n.dataset?.it || n.classList?.contains('t') || n.classList?.contains('item-card-container'));
      if (!el || !model) return;
      dwell = later(() => {
        try {
          let id = Number(el.dataset.it || el.dataset.id), type = Number(el.dataset.type);
          if (!id) {
            let f = el[Object.keys(el).find(k => k.startsWith('__reactFiber'))], n = 0;
            while (f && !f.memoizedProps?.item && n++ < 12) f = f.return;
            id = f?.memoizedProps?.item?.id; type = f?.memoizedProps?.item?.assetType?.id;
          }
          if (!id || !LIGHT.has(type)) return;
          types.set(id, type);
          const has = model.assets.some(a => a.id === id);
          if (!has && (editor()?.worn || []).filter(a => LIGHT.has(a.assetType?.id) || a.assetType?.id === 41).length >= ACC_MAX) return;
          const next = { ...model, assets: has ? model.assets.filter(a => a.id !== id) : [{ id }, ...model.assets] };
          if (urls.has(keyOf(next)) || parts.has(partKey(next, { id }))) return;
          prepare(next).then(all => { if (!all && el.matches?.(':hover')) return render(next, 8); }).catch(() => {});
        } catch { /* un survol sans effet */ }
      }, 120);
    }, { passive: true });

    // Retirer depuis l'encart « Porté » (avatar-plus.js) : par les fonctions de l'éditeur lui-même. Une requête à part
    // laisserait l'éditeur sur l'ancienne tenue, et son prochain enregistrement la remettrait. Elles vivent dans un
    // contexte React, relu à chaque clic depuis la racine : une valeur gardée porterait une tenue périmée.
    const editor = () => {
      const el = document.querySelector('.avatar-back');
      let f = el?.[Object.keys(el).find(k => k.startsWith('__reactFiber'))];
      while (f?.return) f = f.return;
      const todo = [f?.stateNode?.current], got = {};
      while (todo.length) {
        const n = todo.pop(), v = n?.memoizedProps?.value;
        if (typeof v?.setWearingAssets === 'function' && typeof v.removeAsset === 'function') got.api = v;
        if (Array.isArray(v?.currentlyWornAssetsList)) got.worn = v.currentlyWornAssetsList;
        if (got.api && got.worn) return got;
        if (n?.sibling) todo.push(n.sibling);
        if (n?.child) todo.push(n.child);
      }
      return null;
    };
    let turn = Promise.resolve();   // un ordre à la fois : deux clics rapides partiraient de la même tenue, le second effacerait le premier
    window.addEventListener('message', (e) => {
      if (e.source === window && e.data?.__ronote === 'avatar-edit') return (turn = turn.then(() => run(e.data)));
    });
    const run = async ({ op, ids = [], item }) => {
      let ok = false;
      try {
        const ed = editor();
        if (ed && op === 'undo' && wornBefore) {
          await ed.api.setWearingAssets(wornBefore);
          wornBefore = null; ok = true;
        } else if (ed && op === 'wear' && item && !ed.worn.some(a => a.id === item.id)) {
          const before = ed.worn;
          await ed.api.wearAsset({ type: 'Asset', id: item.id, name: item.name, assetType: { id: item.type } });
          wornBefore = before; ok = true;
        } else if (ed && op === 'remove') {
          const out = ed.worn.filter(a => ids.includes(a.id));
          if (out.length) {
            const before = ed.worn;
            await (out.length === 1 ? ed.api.removeAsset(out[0]) : ed.api.setWearingAssets(before.filter(a => !out.includes(a))));
            wornBefore = before; ok = true;
          }
        }
      } catch { /* refusé par Roblox : l'éditeur remet sa tenue et le dit lui-même */ }
      let worn = null;   // la tenue telle que l'éditeur la tient : l'encart n'a rien à redemander
      try { worn = editor()?.worn.map(a => ({ id: a.id, name: a.name, assetType: { id: a.assetType?.id } })); } catch { /* il relira */ }
      window.postMessage({ __ronote: 'avatar-edited', op, ok, worn }, location.origin);
    };
  }

  XMLHttpRequest.prototype.send = (function (origSend) {
    return function (...args) {
      // Enregistrement de l'éditeur d'avatar : l'encart « Porté » (avatar-plus.js) se relit.
      if (this.__ronotePatch && AVATAR_SAVE_RE.test(this.__ronoteUrl || '')) {
        this.addEventListener('load', () => window.postMessage({ __ronote: 'avatar-changed' }, location.origin));
      }
      try {
        const isSend = SEND_RE.test(this.__ronoteUrl || '');
        const isAct = ACT_RE.test(this.__ronoteUrl || '');
        const m = isSend || isAct ? null : TRADE_RE.exec(this.__ronoteUrl || '');
        if (isAct) this.addEventListener('load', () => { if (this.status >= 200 && this.status < 300) acted(); else if (this.status === 429) limited(h => this.getResponseHeader(h)); });
        if (isSend) {
          this.addEventListener('load', () => {
            try {
              if (this.status < 200 || this.status >= 300) return;
              sent(this.responseType === '' || this.responseType === 'text' ? JSON.parse(this.responseText) : this.response, this.__ronoteUrl || '');
            } catch { /* reponse non JSON */ }
          });
        }
        if (m) {
          this.addEventListener('load', () => {
            try {
              if (this.status < 200 || this.status >= 300) return;
              const body = this.responseType === '' || this.responseType === 'text'
                ? JSON.parse(this.responseText) : this.response;
              if (body) send(m[1], body);
            } catch { /* reponse non JSON */ }
          });
        }
      } catch { /* ignore */ }
      return origSend.apply(this, args);
    };
  })(XMLHttpRequest.prototype.send);

  // Jeton present dans le HTML de la page, sans aucune requete.
  try {
    const meta = document.querySelector('meta[name="csrf-token"]');
    if (meta?.content) sendToken(meta.content);
  } catch { /* ignore */ }
  // Lancer un jeu comme le bouton Play de Roblox. Jamais par /games/start : cette page relance le jeu à chaque
  // rechargement (onglet restauré, réveillé de veille…). Le lanceur arrive avec les scripts de Roblox : attendu 10 s,
  // sinon la page du jeu, où son bouton Play attend un clic.
  const launch = (id, tries = 40) => {
    try {
      const L = window.Roblox?.GameLauncher;
      if (typeof L?.joinMultiplayerGame === 'function') { L.joinMultiplayerGame(Number(id)); return; }
    } catch { /* pas encore chargé */ }
    if (tries > 0) setTimeout(() => launch(id, tries - 1), 250);
    else if (!/^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/games\/\d/i.test(location.pathname)) location.assign(`/games/${id}`);
  };
  // La page de lancement de Roblox (/games/start?placeId=…, d'un lien Discord, d'un site…) lance le jeu à chaque
  // chargement. Rechargée (F5, onglet restauré au démarrage, réveillé de veille, libéré par l'économiseur de
  // mémoire de Chrome), elle relançait le jeu toute seule : elle devient alors la page du jeu, qui ne lance rien.
  // Un vrai clic sur un lien (navigation neuve) lance toujours le jeu.
  try {
    const m = /^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?\/games\/start\/?$/i.test(location.pathname)
      && new URLSearchParams(location.search).get('placeId');
    const nav = performance.getEntriesByType?.('navigation')?.[0]?.type;
    if (m && /^\d{1,20}$/.test(m) && (nav === 'reload' || nav === 'back_forward' || document.wasDiscarded)) {
      location.replace(`/games/${m}`);
    }
  } catch { /* adresse illisible */ }
  // Un jeu rapide du popup ouvre /games/{id}?rnplay={id} : lancé UNE fois, le paramètre retiré de l'adresse avant tout
  // (un rechargement ou un onglet restauré ne relance donc rien).
  try {
    const u = new URL(location.href), id = u.searchParams.get('rnplay');
    if (id !== null) {
      u.searchParams.delete('rnplay');
      history.replaceState(history.state, '', u);
      if (/^\d{1,20}$/.test(id)) launch(id);
    }
  } catch { /* adresse illisible */ }
  // Le bouton ▶ des vignettes (content/play-button.js).
  window.addEventListener?.('message', (e) => {
    const d = e.data;
    if (e.source !== window || e.origin !== location.origin || d?.__ronote !== 'play' || !/^\d{1,20}$/.test(String(d.placeId || ''))) return;
    launch(String(d.placeId));
  });
})();
