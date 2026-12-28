/**
 * ==========================================================================
 *  LIQUID GLASS : LA LENTILLE, LE TOUCHER, LES BRUITS
 * --------------------------------------------------------------------------
 *  Commun au popup, aux réglages, au Mass send (common/glass.js) et aux pages
 *  Roblox (content/page-glass.js), d'où un script classique : une page Roblox
 *  n'accepte pas les imports d'une extension. Tout est dans `rnGlass`.
 *
 *  Le toucher. Ce qui se clique se soulève sous la souris et penche à peine
 *  vers elle ; à l'appui il s'écrase comme une gomme (plus large, moins haut),
 *  puis reprend sa forme en ondulant. Largeur et hauteur ont chacune leur
 *  ressort : c'est leur léger décalage qui fait la matière. Le survol, lui, est
 *  sans rebond : on traverse une liste cent fois par jour, elle doit rester calme.
 *
 *  Les bruits. Une touche feutrée à l'appui, une note sur un interrupteur, à la
 *  limite de l'audible (MYd, 28 déc. : la première version était « abusée »).
 *  Rien au survol ni à la relâche. Le moteur audio s'endort après quelques secondes.
 *
 *  La lentille. Le bord d'une vitre dévie ce qui passe derrière : une image de
 *  déplacement (de combien et vers où, pixel par pixel) est donnée à
 *  `backdrop-filter: url(#…)`. Puis le ton : le milieu s'assombrit pour qu'on
 *  lise dessus, et les couleurs de derrière se concentrent, vives, sur l'arête.
 *  C'est ce liseré coloré, plus que le flou, qui fait le verre. Un filtre par
 *  TAILLE, pas par élément. Chromium seul le sait ; ailleurs reste le flou.
 *
 *  D'après bilalgursen/liquid-glass (MIT, © 2026 Bilal Abdullah Gürşen), pour
 *  le rendu, le ton et les ressorts ; son verre dépoli vient de
 *  unzoid/liquid-glass (MIT, © 2026 Glass HQ, unzoid, ktiays). Le leur est dessiné
 *  en WebGL sur une copie de la page ; ici c'est la vraie page qui est déviée.
 *  La carte de déplacement : idée de shuding et archisvaze/liquid-glass (MIT).
 * ==========================================================================
 */
(() => {
  if (globalThis.rnGlass) return;

  /* -------------------------------- ressorts ------------------------------- */

  /** Un pas de ressort amorti vers `target` (omega : vitesse ; zeta : 1 = sans rebond). Vrai tant qu'il bouge. */
  function spring(s, target, omega, zeta, dt) {
    const d = s.x - target, wd = omega * Math.sqrt(1 - zeta * zeta), b = (s.v + zeta * omega * d) / wd;
    const e = Math.exp(-zeta * omega * dt), cos = Math.cos(wd * dt), sin = Math.sin(wd * dt), x = (d * cos + b * sin) * e;
    s.x = target + x; s.v = e * wd * (b * cos - d * sin) - zeta * omega * x;
    if (Math.abs(x) > .02 || Math.abs(s.v) > .3) return true;
    s.x = target; s.v = 0;
    return false;
  }

  const LIFT = 2.4, WIDER = 3.5, FLATTER = -4.5, LEAN = 1.6;      // en px, pour qu'un grand bouton ne bouge pas plus qu'un petit
  const FEEL = {                                                  // vitesse et rebond de la largeur, puis de la hauteur
    over: [15, .8, 15, .8], down: [34, .75, 30, .7], jelly: [21, .34, 17, .28], out: [13, .9, 13, .9]
  };
  const zero = () => ({ x: 0, v: 0 });

  /**
   * Branche le toucher sur `root`. `selector` : ce qui se touche ; `still` : ce qui, dedans, ne penche pas ;
   * `play()` : le bruit de l'appui. Les panneaux de RoNote sur Roblox vivent dans des racines fermées, d'où `roots`.
   */
  function touch({ root = document, selector, still = '', play = () => {}, signal }) {
    const calm = matchMedia('(prefers-reduced-motion: reduce)'), live = new Map();
    let frame = 0, last = 0, scrolled = 0;

    function step(now) {
      const dt = Math.min(.032, Math.max(.001, (now - last) / 1000));
      last = now; frame = 0;
      let moving = false;
      for (const [el, s] of live) {
        const [wo, wz, ho, hz] = FEEL[s.feel], down = s.feel === 'down', up = s.over ? LIFT : 0;
        let on = spring(s.w, down ? WIDER : up, wo, wz, dt);
        on = spring(s.h, down ? FLATTER : up, ho, hz, dt) || on;
        on = spring(s.x, s.over ? s.tx : 0, 14, .85, dt) || on;
        on = spring(s.y, s.over ? s.ty : 0, 14, .85, dt) || on;
        if (!el.isConnected || (!on && !s.over && !down)) { clear(el); live.delete(el); continue; }
        moving ||= on;
        el.style.scale = `${(1 + s.w.x * s.kw).toFixed(4)} ${(1 + s.h.x * s.kh).toFixed(4)}`;
        if (s.lean) el.style.translate = `${s.x.x.toFixed(2)}px ${s.y.x.toFixed(2)}px`;
      }
      if (moving) frame = requestAnimationFrame(step);
    }
    const clear = (el) => { for (const p of ['scale', 'translate', '--lx', '--ly']) el.style.removeProperty(p); };
    const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); } };
    function grab(el) {
      let s = live.get(el);
      if (s) return s;
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h || w * h > 1.6e5) return null;                 // caché, ou une carte entière : elle ne gonfle pas
      s = { w: zero(), h: zero(), x: zero(), y: zero(), tx: 0, ty: 0, feel: 'over', over: false,
        kw: Math.min(1 / w, .028), kh: Math.min(1 / h, .036), lean: w < 170 && !(still && el.closest(still)) };
      live.set(el, s);
      return s;
    }
    const hit = (e) => e.composedPath?.()[0]?.closest?.(selector);
    const on = (type, run, target = root) => target.addEventListener(type, run, { passive: true, capture: true, signal });

    on('scroll', () => { scrolled = performance.now(); });
    on('pointerover', (e) => {
      if (calm.matches || e.pointerType === 'touch' || performance.now() - scrolled < 120) return;   // la liste passe sous la souris : rien ne bouge
      const el = hit(e);
      if (!el || el.contains(e.relatedTarget)) return;
      const s = grab(el);
      if (s && !s.over) { s.over = true; s.feel = 'over'; wake(); }
    });
    on('pointerout', (e) => {
      const el = hit(e), s = el && live.get(el);
      if (!s || el.contains(e.relatedTarget)) return;
      s.over = false; s.feel = 'out'; wake();
    });
    on('pointermove', (e) => {
      const el = hit(e), s = el && live.get(el);
      if (!s?.over) return;
      const r = el.getBoundingClientRect(), cut = (v) => Math.max(-1, Math.min(1, v * 2));
      const x = cut((e.clientX - r.left - r.width / 2) / r.width), y = cut((e.clientY - r.top - r.height / 2) / r.height);
      el.style.setProperty('--lx', (-1.3 * x).toFixed(2)); el.style.setProperty('--ly', (-1.3 * y).toFixed(2));   // le reflet se tourne vers la souris
      if (s.lean) { s.tx = x * LEAN; s.ty = y * LEAN; wake(); }
    });
    on('pointerdown', (e) => {
      const el = hit(e);
      if (!el || e.button || el.matches(':disabled, [aria-disabled=true]')) return;
      play('down');
      const s = calm.matches ? null : grab(el);
      if (s) { s.feel = 'down'; wake(); }
    });
    const release = () => {
      for (const s of live.values()) if (s.feel === 'down') { s.feel = 'jelly'; wake(); }
    };
    for (const type of ['pointerup', 'pointercancel', 'dragstart']) on(type, release, document);
    signal?.addEventListener('abort', () => { cancelAnimationFrame(frame); for (const el of live.keys()) clear(el); live.clear(); });
  }

  /** La lumière suit la souris sur la vitre survolée (`--mx`, `--my`), une fois par image au plus. */
  function glow({ selector, signal }) {
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let lit = null, at = null;
    document.addEventListener('pointermove', (e) => {
      if (calm.matches || e.pointerType === 'touch') return;
      if (!at) requestAnimationFrame(() => {
        const { target, clientX, clientY } = at, el = target.closest?.(selector) ?? null;
        at = null;
        if (lit && lit !== el) { lit.style.removeProperty('--mx'); lit.style.removeProperty('--my'); }
        lit = signal.aborted ? null : el;
        if (!lit) return;
        const r = lit.getBoundingClientRect();
        lit.style.setProperty('--mx', `${Math.round(clientX - r.left)}px`); lit.style.setProperty('--my', `${Math.round(clientY - r.top)}px`);
      });
      at = e;
    }, { passive: true, signal });
  }

  /* -------------------------------- la goutte ------------------------------- */

  const px = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, `${v}px`]));
  /** La place d'un élément, par son centre : touché, il est gonflé, son coin a bougé mais pas son milieu. */
  const around = (box, el, x = 0, y = 0) => ({ left: box.left + (box.width - el.offsetWidth) / 2 - x, top: box.top + (box.height - el.offsetHeight) / 2 - y, width: el.offsetWidth, height: el.offsetHeight });

  const GLIDE = { duration: 380, easing: 'cubic-bezier(.32, .72, 0, 1)' };
  /**
   * Le choix glisse : la pastille (`::before` de l'option choisie, donc DERRIÈRE le texte) part de l'ancienne et rejoint la
   * nouvelle. `on` : ce qui désigne l'option choisie. La rangée est souvent redessinée par le clic : on y retrouve l'option à sa place.
   */
  function slide(old, el, on) {
    const from = around(old.getBoundingClientRect(), old), box = el.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    let tries = 8;
    requestAnimationFrame(function look() {
      const next = [...document.querySelectorAll(on)].find(n => { const r = n.getBoundingClientRect(); return r.width && Math.abs(r.left + r.width / 2 - x) < 30 && Math.abs(r.top + r.height / 2 - y) < 30; });
      if (!next) { if (tries--) requestAnimationFrame(look); return; }
      const to = around(next.getBoundingClientRect(), next), s = getComputedStyle(next, '::before'), at = (side) => parseFloat(s[side]) || 0;
      next.animate([{ left: `${at('left') + from.left - to.left}px`, right: `${at('right') + to.left + to.width - from.left - from.width}px`,
        top: `${at('top') + from.top - to.top}px`, bottom: `${at('bottom') + to.top + to.height - from.top - from.height}px` }, {}], { ...GLIDE, pseudoElement: '::before' });
    });
  }

  /* ------------------------------- la lentille ------------------------------ */

  // `bezel` : largeur du bord courbe ; `pull` : déviation au plus fort (px) ; `split` : ce qui sépare les trois couleurs.
  // `lift`, `gain`, `sat` : le ton du verre dépoli (ce qui est derrière est ramené vers le sombre, ou vers le clair : le texte
  // reste lisible sur n'importe quel fond). `rim` : la saturation et la force des couleurs que le bord concentre, et son blanc à lui.
  const GLASS = {
    clear: { bezel: 22, pull: 62, split: .13, lift: .035, gain: .72, sat: 1.15, rim: [1.7, 1.5, .2] },
    frost: { bezel: 18, pull: 54, split: 0, lift: .098, gain: .38, sat: 1.2, rim: [2, 1.6, .17] },
    milk: { bezel: 16, pull: 44, split: 0, lift: .52, gain: .44, sat: .8, rim: [1.5, .5, .55] }
  };
  const NS = 'http://www.w3.org/2000/svg';
  // Sans ça, une vitre posée dans une autre hériterait de sa lentille, taillée à la mauvaise taille.
  try { CSS.registerProperty({ name: '--gl-lens', syntax: '*', inherits: false }); } catch { /* déjà fait, ou trop ancien */ }

  /** Distance au bord (positive dedans) et direction du bord le plus proche, pour un rectangle arrondi. */
  function edge(x, y, w, h, r) {
    const cx = x - w / 2, cy = y - h / 2, sx = cx < 0 ? -1 : 1, sy = cy < 0 ? -1 : 1;
    const qx = Math.abs(cx) - w / 2 + r, qy = Math.abs(cy) - h / 2 + r;
    if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); return [r - l, sx * qx / l, sy * qy / l]; }
    return qx > qy ? [r - qx, sx, 0] : [r - qy, 0, sy];
  }

  /**
   * La carte d'une vitre, en morceaux : [adresse, x, y, largeur, hauteur]. Rouge et vert : la déviation (128 = rien) ; bleu :
   * l'arête, là où la lumière s'accroche. Seul le tour compte. Une grande vitre est donc une petite dont on étire les côtés :
   * les mêmes images servent à toutes les tailles d'un même arrondi, et rien n'est calculé quand une carte change de hauteur.
   */
  const baked = new Map();
  function pieces(w, h, r, bezel) {
    const m = Math.ceil(Math.max(r, bezel)) + 1, bw = Math.min(w, 2 * m + 2), bh = Math.min(h, 2 * m + 2), key = `${bw} ${bh} ${r} ${bezel}`, D = 2;
    if (!baked.has(key)) {
      const c = Object.assign(document.createElement('canvas'), { width: bw * D, height: bh * D }), g = c.getContext('2d');
      const im = g.createImageData(bw * D, bh * D), b = Math.min(bezel, bw / 2, bh / 2);
      for (let y = 0, i = 0; y < bh * D; y++) for (let x = 0; x < bw * D; x++, i += 4) {
        const [d, nx, ny] = edge((x + .5) / D, (y + .5) / D, bw, bh, r), k = d >= b ? 0 : (1 - Math.max(0, d) / b) ** 2.6;
        im.data[i] = 128 - 127 * nx * k; im.data[i + 1] = 128 - 127 * ny * k; im.data[i + 3] = 255;
        // La lumière vient d'en haut à gauche et ressort en bas à droite ; entre les deux il en reste un peu : le bord se lit partout.
        const lit = Math.abs(nx * -.5 + ny * -.866) ** 1.5;
        im.data[i + 2] = 255 * Math.min(1, Math.exp(-((d - .7) ** 2) / .5) * (.34 + .66 * lit) + .2 * k * (.35 + .65 * lit));
      }
      g.putImageData(im, 0, 0);
      const cut = Object.assign(document.createElement('canvas'), {}), pen = cut.getContext('2d');
      const spans = (size, whole) => (whole ? [[0, size]] : [[0, m], [m, 1], [size - m, m]]);
      baked.set(key, spans(bh, bh < 2 * m + 2).flatMap(([y, ch], j, rows) => spans(bw, bw < 2 * m + 2).flatMap(([x, cw], i, cols) => {
        const midX = cols.length > 1 && i === 1, midY = rows.length > 1 && j === 1;
        if (midX && midY) return [];                              // le milieu ne dévie rien
        cut.width = cw * D; cut.height = ch * D;
        pen.drawImage(c, x * D, y * D, cw * D, ch * D, 0, 0, cw * D, ch * D);
        return [[cut.toDataURL(), i, j, midX, midY]];
      })).sort((p, q) => (q[3] || q[4]) - (p[3] || p[4])));       // les côtés d'abord : les coins recouvrent leur raccord
    }
    return baked.get(key).map(([href, i, j, midX, midY]) => [href, midX ? m - 1 : i ? w - m : 0, midY ? m - 1 : j ? h - m : 0,
      midX ? w - 2 * m + 2 : bw < 2 * m + 2 ? w : m, midY ? h - 2 * m + 2 : bh < 2 * m + 2 ? h : m]);
  }

  /** Une matrice : la clarté ramenée à `lift + gain × clarté`, les couleurs gardées à `sat`. */
  const tone = (lift, gain, sat) => [0, 1, 2].map(c => [.2126, .7152, .0722].map((l, k) => ((gain - sat) * l + (c === k ? sat : 0)).toFixed(4)).join(' ') + ` 0 ${lift}`).join(' ') + ' 0 0 0 1 0';

  /** Un atelier de lentilles. */
  function lenses() {
    const worn = new Map(), cut = new Map(), under = new WeakMap();   // élément -> sa taille ; taille -> filtre ; élément -> son `::before`
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
    const resized = new ResizeObserver((all) => { for (const e of all) if (worn.has(e.target)) fit(e.target); });
    let count = 0, room = 40;

    function filter(size, w, h, r, kind) {
      if (cut.has(size)) return cut.get(size).id;
      // Une petite vitre n'a que des bords : à pleine courbure elle montrait un rond arc-en-ciel. Elle dévie en proportion, sans séparer les couleurs.
      const { lift, gain, sat, rim, ...full } = GLASS[kind], k = Math.min(1, Math.min(w, h) / 60), bezel = Math.round(full.bezel * k), pull = full.pull * k ** 4, split = k < 1 ? 0 : full.split;
      const f = document.createElementNS(NS, 'filter'), map = pieces(w, h, r, bezel);
      const bend = (by, out) => `<feDisplacementMap in="SourceGraphic" in2="m" scale="${pull * by}" xChannelSelector="R" yChannelSelector="G" result="${out}"/>`;
      // Une seule couleur gardée par passage : la matrice éteint les deux autres.
      const rays = !split ? bend(1, 'glass') : ['1 0 0 0 0 0 0 0 0 0 0 0 0 0 0', '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0', '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0'].map((only, i) =>
        `${bend(1 + split * (1 - i), 'd')}<feColorMatrix in="d" values="${only} 0 0 0 1 0" result="c${i}"/>`).join('')
        + '<feBlend in="c0" in2="c1" mode="screen" result="rg"/><feBlend in="rg" in2="c2" mode="screen" result="glass"/>';
      // Un identifiant neuf à chaque taille : Chromium garde sinon l'ancien rendu.
      for (const [k, v] of Object.entries({ id: `gl-lens-${++count}`, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })) f.setAttribute(k, v);
      f.innerHTML = `<feFlood flood-color="rgb(128,128,0)" result="flat"/>${map.map(([href, x, y, pw, ph], i) => `<feImage href="${href}" x="${x}" y="${y}" width="${pw}" height="${ph}" preserveAspectRatio="none" result="p${i}"/>`).join('')}
        <feMerge result="m"><feMergeNode in="flat"/>${map.map((_, i) => `<feMergeNode in="p${i}"/>`).join('')}</feMerge>${rays}
        <feColorMatrix in="glass" values="${tone(rim[2], rim[1], rim[0] * rim[1])}" result="vivid"/>
        <feColorMatrix in="m" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0" result="line"/><feComposite in="vivid" in2="line" operator="in" result="rim"/>
        <feColorMatrix in="glass" values="${tone(lift, gain, sat)}" result="body"/><feComposite in="rim" in2="body" operator="over"/>`;
      svg.append(f); cut.set(size, f);
      return f.id;
    }
    function fit(el) {
      const pane = under.get(el), w = el.offsetWidth - (pane?.w || 0), h = el.offsetHeight - (pane?.h || 0), kind = el.dataset.lens;
      if (w < 24 || h < 24) return;                               // caché, ou replié
      const r = Math.min(pane ? pane.r : parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2), size = `${w} ${h} ${r} ${kind}`;
      if (worn.get(el) === size) return;
      worn.set(el, size);
      el.style.setProperty(pane ? '--gl-under' : '--gl-lens', `url(#${filter(size, w, h, r, kind)})`);
      if (cut.size < room) return;                                // un panneau qu'on élargit à la souris laisse une taille par image
      for (const e of worn.keys()) if (!e.isConnected) { resized.unobserve(e); worn.delete(e); }
      const used = new Set(worn.values());
      for (const [k, f] of cut) if (!used.has(k)) { f.remove(); cut.delete(k); }
      room = Math.max(40, cut.size * 2);                          // tout sert encore : inutile de recompter à chaque carte
    }
    return {
      /**
       * `kind` : clear (ce qui flotte), frost (les cartes), milk (sur une page claire). `data-lens` le dit aux feuilles.
       * `pane` : la vitre est le `::before` de l'élément, plus petit que lui de `w` et `h`, arrondi à `r` (il lit `--gl-under`).
       */
      add(el, kind = 'clear', pane = null) {
        if (!navigator.userAgentData || worn.has(el)) return;
        if (!svg.isConnected) document.body.append(svg);
        if (pane) under.set(el, pane);
        el.dataset.lens = kind; worn.set(el, ''); fit(el); resized.observe(el, { box: 'border-box' });
      },
      stop() { resized.disconnect(); for (const el of worn.keys()) { el.style.removeProperty('--gl-lens'); el.style.removeProperty('--gl-under'); delete el.dataset.lens; } worn.clear(); cut.clear(); svg.remove(); }
    };
  }

  /* --------------------------------- bruits -------------------------------- */

  /** [note de départ, d'arrivée, durée, force] : une seule note, très courte. */
  const BUBBLES = { down: [310, 220, .055, .5], on: [330, 415, .08, .42], off: [330, 262, .08, .42] };
  /** En Void : plus grave, plus lent à venir, et de l'espace autour (`outlet`). */
  const HOLLOW = { down: [208, 118, .17, .62], on: [156, 234, .22, .56], off: [234, 156, .22, .56] };
  function bubble(ac, out, kind, wild = Math.random(), hollow = false) {
    const [from, to, dur, force] = (hollow ? HOLLOW : BUBBLES)[kind], tune = 1 + (wild - .5) * .08, at = ac.currentTime + .004;
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(from * tune, at); o.frequency.exponentialRampToValueAtTime(to * tune, at + dur * .8);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(force, at + (hollow ? .03 : .01)); g.gain.exponentialRampToValueAtTime(.0008, at + dur);
    o.connect(g).connect(out); o.start(at); o.stop(at + dur + .02);
  }
  /** La sortie : assourdie et très basse, un bruit de doigt et non une alerte. */
  function outlet(ac, hollow = false) {
    const soft = ac.createBiquadFilter(), g = ac.createGain();
    soft.type = 'lowpass'; soft.frequency.value = 900; g.gain.value = .05;
    soft.connect(g).connect(ac.destination);
    if (hollow) {
      // L'écho d'une salle immense et vide : du souffle qui s'éteint, passé sur la note.
      const hall = ac.createConvolver(), wet = ac.createGain(), air = ac.createBuffer(1, ac.sampleRate * .9, ac.sampleRate);
      air.getChannelData(0).forEach((_, i, d) => { d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; });
      hall.buffer = air; soft.frequency.value = 620; wet.gain.value = .8;
      soft.connect(hall).connect(wet).connect(g);
    }
    return soft;
  }
  let ac = null, sleep = 0;
  const outs = {};
  const heard = {};
  function sound(kind, hollow = false) {
    const now = performance.now();
    if (now - (heard[kind] ?? -99) < 90) return;                  // deux collés feraient un clic sec
    heard[kind] = now;
    try {
      ac ||= new AudioContext({ latencyHint: 'interactive' }); const out = outs[hollow] ||= outlet(ac, hollow), play = () => bubble(ac, out, kind, undefined, hollow);
      if (ac.state === 'suspended') ac.resume().then(play).catch(() => {}); else play();
      clearTimeout(sleep); sleep = setTimeout(() => ac.suspend().catch(() => {}), 5000);
    } catch { /* pas de sortie audio : le toucher suffit */ }
  }

  globalThis.rnGlass = { spring, touch, glow, slide, GLIDE, around, px, edge, lenses, sound, bubble, outlet, BUBBLES };
})();
