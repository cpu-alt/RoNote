/**
 * ==========================================================================
 *  LE THÈME NEURONAL : L'ARBRE DE NEURONAL.LIVE
 * --------------------------------------------------------------------------
 *  L'arbre de l'accueil du site (même graine, mêmes huit branches) tourne doucement derrière le titre de chaque
 *  écran ; des trades filent du centre vers les bords, et la souris le penche. Un clic en lance une poignée.
 *  Le trait qui borde la page porte la cellule de l'onglet ouvert, et le signal qui en part.
 *
 *  Un seul canvas, derrière la page. Il ne tourne que si l'arbre est à l'écran ou si un signal court ;
 *  `prefers-reduced-motion` : le dessin, sans mouvement.
 * ==========================================================================
 */
const HEROES = '#list > :is(.ls, .w-hero), .main > .hero, .main section.card:not([hidden]) > h2';
const SPEED = 640, SHADES = 7, BLUE = '61,142,255', calm = matchMedia('(prefers-reduced-motion: reduce)');

/** L'arbre du site : un centre, huit branches à égale distance, puis chaque nœud s'accroche à un nœud déjà là. Tout tient dans une boule de rayon 1. */
export function grow(count) {
  let seed = 1814;
  const rand = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const near = () => (rand() - .5) * 1.2, nodes = [{ x: 0, y: 0, z: 0, deep: 0, up: -1, kids: [] }];
  while (nodes.length < count) {
    const up = nodes.length < 9 ? 0 : Math.floor(rand() * nodes.length), p = nodes[up];
    if (p.deep > 7 || !up && p.kids.length >= 8) continue;
    const far = Math.hypot(p.x, p.y, p.z) || 1, k = p.kids.length, h = 1 - (k + .5) / 4, c = Math.sqrt(1 - h * h), turn = k * 2.399963;
    const d = up ? [p.x / far + near(), p.y / far + near(), p.z / far + near()] : [Math.cos(turn) * c, h, Math.sin(turn) * c].map(v => v + (rand() - .5) * .35);
    const len = .5 / (1 + p.deep * .45) * (up ? .6 + rand() * .7 : .8 + rand() * .3) / (Math.hypot(...d) || 1);
    p.kids.push(nodes.length);
    nodes.push({ x: p.x + d[0] * len, y: p.y + d[1] * len * (up ? .8 : 1), z: p.z + d[2] * len, deep: p.deep + 1, up, kids: [] });
  }
  const most = Math.max(...nodes.map(n => Math.hypot(n.x, n.y, n.z)));
  for (const n of nodes) { n.x /= most; n.y /= most; n.z /= most; }
  return nodes;
}

/** L'arbre vu de face, tourné de `yaw` et penché de `pitch` : [x, y] en rayons, et la proximité (0 au fond, 1 devant). */
export function look(nodes, yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return nodes.map(({ x, y, z }) => {
    const depth = cy * z - sy * x, far = sp * y + cp * depth + 2.6, f = 2.2 / far;
    return [(cy * x + sy * z) * f, -(cp * y - sp * depth) * f, Math.min(1, Math.max(0, 1 - (far - 1.6) / 2)), f];
  });
}

let off = null;
export function start() {
  if (off || document.documentElement.dataset.page === 'mass') return;   // le Mass send a son propre plan de travail
  const kill = new AbortController(), on = (target, type, run, more) => target.addEventListener(type, run, { passive: true, signal: kill.signal, ...more });
  const canvas = Object.assign(document.createElement('canvas'), { className: 'syn' }), pen = canvas.getContext('2d'), wide = document.documentElement.dataset.page === 'options';
  const tree = grow(wide ? 560 : 300), glow = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  glow.width = glow.height = 64;
  { const ink = glow.getContext('2d'), g = ink.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [at, a] of [[0, 1], [.18, .8], [.45, .3], [1, 0]]) g.addColorStop(at, `rgba(158,204,255,${a})`); ink.fillStyle = g; ink.fillRect(0, 0, 64, 64); }
  // `drift` : seul l'arbre bouge, 30 images par seconde lui suffisent. `touched` : le dernier geste ; une minute sans rien, tout s'arrête.
  let drift = false, touched = performance.now();
  let W = 0, H = 0, frame = 0, beat = 0, last = 0, yaw = .3, soma = null, runs = [], sparks = [], flash = 0, words = {};
  const lean = { x: 0, y: 0, tx: 0, ty: 0 };
  const watch = new MutationObserver(wake), size = new ResizeObserver(() => { fit(); wake(); });

  function fit() {
    const k = Math.min(2, devicePixelRatio || 1);
    if (W === innerWidth && H === innerHeight && canvas.width === Math.round(W * k)) return;
    W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
    pen.setTransform(k, 0, 0, k, 0, 0);
  }

  /** Où pousse l'arbre : à droite du titre de l'écran. Il s'efface vers la gauche, avant les cartes, et quand le titre sort en défilant. */
  function stage(top, now) {
    for (const el of document.querySelectorAll(HEROES)) {
      const r = el.getBoundingClientRect();
      if (!r.width || r.bottom < top || r.top > H) continue;
      const title = el.tagName === 'H2', box = title ? el.parentElement.getBoundingClientRect() : r, both = el.querySelector('.ls-aside'), R = wide ? Math.min(250, box.width * .3) : 118;
      if (words.of !== el || now - words.at > 400) words = { of: el, at: now, all: texts(el, r) };
      const card = title ? el.parentElement.querySelector('.group') : el.querySelector('.dg-tile');
      return { x: both ? box.left + box.width * .52 : box.right - R * (wide ? 1.05 : .8), y: r.top + (title ? 40 : wide ? 100 : 62), R, left: box.left + box.width * .2, soft: box.width * .3,
        floor: card ? card.getBoundingClientRect().top : r.bottom + 8, texts: words.all.map(([x, y, w, h]) => [r.left + x, r.top + y, w, h]), seen: Math.min(1, Math.max(0, (r.bottom - top) / Math.min(r.height, 120))) };
    }
    return null;
  }
  /** La place de chaque texte du titre, comptée depuis son coin : l'arbre s'ouvre autour. */
  function texts(el, r) {
    const all = [], range = document.createRange();
    for (const root of el.tagName === 'H2' ? [el, el.nextElementSibling] : [el]) {
      if (!root) continue;
      for (const b of root.querySelectorAll('button, .join')) { const q = b.getBoundingClientRect(); if (q.width) all.push([q.left - r.left, q.top - r.top, q.width, q.height]); }
      for (const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); walk.nextNode();) {
        if (!walk.currentNode.data.trim()) continue;
        range.selectNodeContents(walk.currentNode);
        for (const q of range.getClientRects()) if (q.width) all.push([q.left - r.left, q.top - r.top, q.width, q.height]);
      }
    }
    return all;
  }

  function branches(s, dt) {
    const seen = look(tree, yaw + lean.x * .55, .18 + lean.y * .35), clear = (x, y) => {
      let a = Math.min(1, Math.max(0, (x - s.left) / s.soft), Math.max(0, (s.floor - y) / 34)) * s.seen;
      for (const [l, t, w, h] of s.texts) if (a) a *= Math.min(1, Math.hypot(Math.max(l - x, 0, x - l - w), Math.max(t - y, 0, y - t - h)) / 16);
      return a;
    };
    const lines = Array.from({ length: SHADES }, () => []), dots = Array.from({ length: SHADES * 2 }, () => []);
    const open = [], shade = (a) => Math.min(SHADES - 1, Math.floor(a * SHADES));
    for (const p of seen) { p[0] = s.x + p[0] * s.R; p[1] = s.y + p[1] * s.R; }
    tree.forEach((n, i) => {
      const [x, y, z, f] = seen[i], a = (.28 + .72 * z) * (open[i] = clear(x, y)), hub = n.kids.length >= 5;
      if (a > .02) dots[shade(a) + (hub ? SHADES : 0)].push([x, y, (hub ? 2 : .75 + Math.min(n.kids.length, 4) * .16) * f * (wide ? 1.1 : .9)]);
      if (i) { const [ux, uy, uz] = seen[n.up], l = (.55 + .45 / (1 + n.deep * .5)) * (.16 + .62 * (z + uz) / 2) * Math.min(open[i], open[n.up]); if (l > .02) lines[shade(l)].push([ux, uy, x, y]); }
    });
    pen.lineWidth = wide ? 1 : .8;
    lines.forEach((set, k) => { if (!set.length) return; pen.strokeStyle = `rgba(134,164,222,${((k + .6) / SHADES).toFixed(3)})`; pen.beginPath(); for (const [a, b, c, d] of set) { pen.moveTo(a, b); pen.lineTo(c, d); } pen.stroke(); });
    dots.forEach((set, k) => { if (!set.length) return; pen.fillStyle = `rgba(${k < SHADES ? '222,230,246' : BLUE},${((k % SHADES + 1) / SHADES).toFixed(3)})`; pen.beginPath(); for (const [x, y, r] of set) { pen.moveTo(x + r, y); pen.arc(x, y, r, 0, 7); } pen.fill(); });
    // Les trades : ils filent de nœud en nœud, du centre vers les bords.
    const some = (from, fast) => { const kids = tree[from].kids; if (kids.length) sparks.push({ a: from, b: kids[Math.floor(Math.random() * kids.length)], t: fast ? 0 : Math.random(), v: (fast ? 2.4 : .7) + Math.random() * .8, life: 4 + Math.random() * 4, big: fast ? 1.3 : 1 }); };
    while (sparks.length < tree.length * .07) some(Math.floor(Math.random() * tree.length * .4));
    if (flash === 1) for (let k = 0; k < 16; k++) some(0, true);
    pen.globalCompositeOperation = 'lighter';
    const light = (x, y, r, a) => { pen.globalAlpha = Math.min(1, a) * clear(x, y); if (pen.globalAlpha > .01) pen.drawImage(glow, x - r, y - r, r * 2, r * 2); };
    sparks = sparks.filter(p => {
      const a = tree[p.a], b = tree[p.b];
      if (!calm.matches) p.t += dt * p.v / (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 3 + .15);
      if (p.t >= 1) { if (--p.life < 0 || !b.kids.length) return false; p.a = p.b; p.b = b.kids[Math.floor(Math.random() * b.kids.length)]; p.t = 0; }
      const [ax, ay] = seen[p.a], [bx, by] = seen[p.b];
      light(ax + (bx - ax) * p.t, ay + (by - ay) * p.t, (wide ? 9 : 6.5) * p.big, .25 + .75 * Math.sin(Math.PI * Math.min(1, p.t * 1.2 + .1)));
      return true;
    });
    if (flash) light(seen[0][0], seen[0][1], s.R * .35 * flash, flash);
    pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over';
    flash = Math.max(0, flash - dt * 1.4);
  }

  /** Le trait qui borde la page : où il passe, et la hauteur de l'onglet ouvert. */
  function place() {
    const list = document.getElementById('list'), main = document.querySelector('.main'), side = document.querySelector('.shell > .side');
    const page = (list || main)?.getBoundingClientRect(); if (!page) return null;
    const rail = list ? document.getElementById('rail') : side, tab = rail?.querySelector(list ? '.tab.active:not([hidden])' : '.nav a.on');
    const s = rail?.getBoundingClientRect();
    if (!s?.width || s.right > page.left + 2 && !list || getComputedStyle(rail).display === 'contents') return null;
    const x = Math.round(list ? page.left : (s.right + page.left) / 2) + .5;
    if (list && x < 20) return null;                               // rail replié : plus de trait
    const t = tab?.offsetWidth ? tab.getBoundingClientRect() : null;
    return { x, top: list ? Math.round(page.top) + .5 : -1, end: list ? page.bottom : H + 1, r: list ? 14 : 0, tab: t && t.top + t.height / 2 };
  }
  function nerve(n, from, to) {                                    // le trait, entre deux distances comptées depuis le coin (vers le bas : positif)
    pen.beginPath();
    if (from < 0) { pen.moveTo(n.x + n.r - from, n.top); pen.lineTo(n.x + n.r - Math.min(0, to), n.top); }
    if (from < 0 && to > 0 && n.r) pen.arcTo(n.x, n.top, n.x, n.top + n.r, n.r);
    if (to > 0) { if (from >= 0) pen.moveTo(n.x, n.top + n.r + from); pen.lineTo(n.x, n.top + n.r + to); }
    pen.stroke();
  }

  function draw(now) {
    if (drift && now - last < 26) { frame = requestAnimationFrame(draw); return; }
    frame = 0;
    const dt = Math.min(.05, (now - (last || now)) / 1000), top = document.getElementById('list')?.getBoundingClientRect().top || 0, s = stage(top, now), n = place();
    last = now;
    pen.clearRect(0, 0, W, H); pen.lineCap = 'round';
    let moving = !!s && !calm.matches && !asleep(), busy = flash > 0;
    if (moving) { yaw += dt * .06; for (const k of ['x', 'y']) lean[k] += (lean['t' + k] - lean[k]) * Math.min(1, dt * 2.2); }
    if (s) {                                                         // jamais par-dessus la barre du haut : le titre passe dessous en défilant
      pen.save(); pen.beginPath(); pen.rect(0, top, W, H); pen.clip();
      branches(s, dt);
      pen.restore();
    } else flash = 0;
    if (n) {
      const all = n.end - n.top - n.r;
      pen.strokeStyle = 'rgba(255,255,255,.09)'; pen.lineWidth = 1; nerve(n, n.r ? -(W - n.x - n.r) : 0, all);
      runs = runs.filter(r => now - r.at < 1400);
      for (const r of runs) for (const way of [-1, 1]) {
        const y = r.y - n.top - n.r, d = Math.max(0, (now - r.at) / 1000 * SPEED), head = y + way * d, tail = y + way * Math.max(0, d - 80), lo = Math.max(Math.min(head, tail), n.r ? -(W - n.x) : 0), hi = Math.min(Math.max(head, tail), all);
        if (hi > lo) { pen.strokeStyle = `rgba(${BLUE},${(1 - (now - r.at) / 1400).toFixed(3)})`; pen.lineWidth = 2; nerve(n, lo, hi); }
      }
      busy ||= runs.length > 0;
      if (n.tab) {                                                  // la cellule de l'onglet ouvert : elle glisse le long du trait
        soma ??= n.tab;
        if (Math.abs(n.tab - soma) > .4 && !calm.matches) { soma += (n.tab - soma) * .2; busy = true; } else soma = n.tab;
        pen.drawImage(glow, n.x - 13, soma - 13, 26, 26);
        for (const [r, ink] of [[4.4, `rgb(${BLUE})`], [1.8, '#fff']]) { pen.fillStyle = ink; pen.beginPath(); pen.arc(n.x, soma, r, 0, 7); pen.fill(); }
      }
    } else runs = [];
    if (moving || busy) { wake(); drift = !busy; } else last = 0;
  }
  function wake() { drift = false; frame ||= requestAnimationFrame(draw); }
  /** La barre latérale reste souvent ouverte pendant une partie : personne n'y touche depuis une minute, l'arbre se pose. */
  const asleep = () => performance.now() - touched > 60e3;
  function touch() { const back = asleep(); touched = performance.now(); if (back) wake(); }
  /** Un signal sur le trait, depuis la hauteur `y`. */
  function fire(y) { if (calm.matches) return; runs = [...runs.slice(-3), { at: performance.now(), y }]; wake(); }

  function begin() {
    document.body.prepend(canvas); fit(); wake();
    size.observe(document.body); const page = document.querySelector('#list, .main'); for (const el of [page, document.querySelector('.shell > .side')]) if (el) size.observe(el);
    for (const el of document.querySelectorAll('#rail, #list, .nav, .main')) watch.observe(el, { childList: true, subtree: el.id !== 'list' && !el.matches('.main'), attributes: true, attributeFilter: ['class', 'hidden'] });
  }
  if (document.body && document.readyState !== 'loading') begin(); else on(window, 'DOMContentLoaded', begin, { once: true });
  on(window, 'resize', () => { fit(); wake(); });
  document.fonts?.ready.then(() => { if (!kill.signal.aborted) wake(); });
  on(document, 'scroll', wake, { capture: true });
  on(document, 'keydown', touch);
  on(document, 'wheel', touch);
  on(document, 'pointerdown', () => { touch(); if (!calm.matches) { flash = 1; wake(); } });
  on(document, 'click', (e) => {                                   // un onglet : le signal part de sa cellule, quand elle arrive
    const tab = e.target.closest?.('#rail .tab, .nav a'); if (!tab) return;
    const r = tab.getBoundingClientRect(); setTimeout(() => { if (!kill.signal.aborted) fire(r.top + r.height / 2); }, 170);
  });
  on(document, 'pointermove', (e) => { touch(); lean.tx = e.clientX / W - .5; lean.ty = e.clientY / H - .5; });
  // Au repos, un signal part de temps en temps.
  beat = setInterval(() => { if (!document.hidden && !asleep() && soma && !runs.length) fire(soma); }, 7000);

  off = () => { kill.abort(); clearInterval(beat); cancelAnimationFrame(frame); watch.disconnect(); size.disconnect(); canvas.remove(); };
}
export function stop() { off?.(); off = null; }
