/**
 * ==========================================================================
 *  LIQUID GLASS : LE TOUCHER ET LES BRUITS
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
 *  Les bruits. Trois ou quatre bulles très courtes, fabriquées à la volée, un
 *  peu différentes à chaque fois. Rien au survol. Le moteur audio s'endort
 *  après quelques secondes : endormi, il ne coûte rien.
 *
 *  Ressorts : formule et point de départ de bilalgursen/liquid-glass (MIT).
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
   * `play(nom)` : le bruit à faire. Les panneaux de RoNote sur Roblox vivent dans des racines fermées, d'où `roots`.
   */
  function touch({ root = document, selector, still = '', play = () => {}, signal }) {
    const calm = matchMedia('(prefers-reduced-motion: reduce)'), live = new Map();
    let frame = 0, last = 0, scrolled = 0, pressed = false;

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
      play('down'); pressed = true;
      const s = calm.matches ? null : grab(el);
      if (s) { s.feel = 'down'; wake(); }
    });
    const release = (e) => {
      if (pressed && e.type === 'pointerup') play('up');
      pressed = false;
      for (const s of live.values()) if (s.feel === 'down') { s.feel = 'jelly'; wake(); }
    };
    for (const type of ['pointerup', 'pointercancel', 'dragstart']) on(type, release, document);
    signal?.addEventListener('abort', () => { cancelAnimationFrame(frame); for (const el of live.keys()) clear(el); live.clear(); });
  }

  /* --------------------------------- bruits -------------------------------- */

  /** Écrit le bruit `kind` dans le contexte audio `ac` : [note de départ, d'arrivée, durée, force, retard], et un souffle. */
  const BUBBLES = {
    down: { notes: [[250, 128, .1, .55, 0]], puff: [620, 260, .06, .2] },                  // on enfonce : la bulle descend
    up: { notes: [[190, 400, .11, .34, 0]], puff: [420, 900, .05, .09] },                  // on relâche : elle remonte
    on: { notes: [[262, 392, .13, .42, 0], [392, 587, .16, .3, .07]] },
    off: { notes: [[392, 294, .13, .38, 0], [294, 196, .16, .28, .07]] },
    slide: { notes: [[220, 330, .24, .2, 0]], puff: [380, 1100, .22, .13] }                // le choix qui glisse
  };
  function bubble(ac, out, kind, wild = Math.random()) {
    const b = BUBBLES[kind];
    if (!b) return;
    const t0 = ac.currentTime + .004, tune = 1 + (wild - .5) * .12;
    const shape = (g, at, dur, force) => { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(force, at + .007); g.gain.exponentialRampToValueAtTime(.0008, at + dur); };
    for (const [from, to, dur, force, late] of b.notes) {
      const o = ac.createOscillator(), g = ac.createGain(), at = t0 + late;
      o.frequency.setValueAtTime(from * tune, at); o.frequency.exponentialRampToValueAtTime(to * tune, at + dur * .8);
      shape(g, at, dur, force); o.connect(g).connect(out); o.start(at); o.stop(at + dur + .02);
    }
    if (b.puff) {
      const [from, to, dur, force] = b.puff, n = Math.ceil(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(from, t0); f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
      shape(g, t0, dur, force); s.connect(f).connect(g).connect(out); s.start(t0);
    }
  }
  /** La sortie : assourdie et basse, un bruit de doigt et non une alerte. */
  function outlet(ac) {
    const soft = ac.createBiquadFilter(), g = ac.createGain();
    soft.type = 'lowpass'; soft.frequency.value = 1900; g.gain.value = .2;
    soft.connect(g).connect(ac.destination);
    return soft;
  }
  let ac = null, out = null, sleep = 0;
  const heard = {};
  function sound(kind) {
    const now = performance.now();
    if (now - (heard[kind] ?? -99) < 45) return;                  // deux fois le même, collés, feraient un clic sec
    heard[kind] = now;
    try {
      ac ||= new AudioContext({ latencyHint: 'interactive' }); out ||= outlet(ac);
      if (ac.state === 'suspended') ac.resume().then(() => bubble(ac, out, kind)).catch(() => {}); else bubble(ac, out, kind);
      clearTimeout(sleep); sleep = setTimeout(() => ac.suspend().catch(() => {}), 5000);
    } catch { /* pas de sortie audio : le toucher suffit */ }
  }

  globalThis.rnGlass = { spring, touch, sound, bubble, outlet, BUBBLES };
})();
