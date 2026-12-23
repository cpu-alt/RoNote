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
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      const res = origFetch.apply(this, args);
      try {
        // Depuis décembre 2026 l'éditeur d'avatar enregistre par fetch, plus par XHR.
        const req = args[0], method = args[1]?.method || req?.method || 'GET';
        if (/^patch$/i.test(method) && AVATAR_SAVE_RE.test(typeof req === 'string' ? req : req?.url || req?.href || '')) {
          res.then(r => { if (r.ok) window.postMessage({ __ronote: 'avatar-changed' }, location.origin); }, () => {});
        }
        const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
        const m = SEND_RE.test(url) ? null : TRADE_RE.exec(url);
        if (m) {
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
        const m = isSend ? null : TRADE_RE.exec(this.__ronoteUrl || '');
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
