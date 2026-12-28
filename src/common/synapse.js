/**
 * ==========================================================================
 *  LE THÈME NEURONAL : UN RÉSEAU QUI RÉPOND
 * --------------------------------------------------------------------------
 *  Le trait qui borde la page est un nerf : l'onglet ouvert y est une cellule,
 *  chaque carte y est branchée. Derrière, un réseau de neurones à peine visible.
 *  Un clic part en signal : il court le long du nerf, allume les cartes au
 *  passage et se propage de cellule en cellule, comme l'arbre de neuronal.live.
 *
 *  Un seul canvas, derrière la page, redessiné seulement quand quelque chose
 *  bouge : au repos, rien ne tourne. `prefers-reduced-motion` : le dessin, sans signal.
 * ==========================================================================
 */
const CARDS = '#list :is(.tc, .panel, .w-hero, .h-news, .h-tiles, .w-tiles, .g-card, .jr-day, .pf-card, .ph-hero, .ph-card, .p-hero, .ls), .main > .hero, .main section:not([hidden]) .group';
const CELL = 86, SPEED = 640, REACH = 460, BLUE = '61,142,255', calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Le réseau : une cellule par case d'une grille, décalée au hasard (toujours le même hasard), reliée à ses plus proches voisines. */
export function weave(w, h) {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647, cells = [], links = [];
  for (let y = -CELL / 2; y < h + CELL; y += CELL) for (let x = -CELL / 2; x < w + CELL; x += CELL) cells.push({ x: x + rand() * CELL * .8, y: y + rand() * CELL * .8, r: 1 + rand() * 1.5, near: [] });
  cells.forEach((c, i) => {
    const by = cells.map((o, j) => [Math.hypot(o.x - c.x, o.y - c.y), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 3);
    for (const [len, j] of by) {
      if (c.near.some(l => l.to === j)) continue;
      const bend = (rand() - .5) * len * .35, o = cells[j], nx = (c.y - o.y) / len, ny = (o.x - c.x) / len;
      const link = { a: i, b: j, len, cx: (c.x + o.x) / 2 + nx * bend, cy: (c.y + o.y) / 2 + ny * bend };
      links.push(link); c.near.push({ to: j, len }); o.near.push({ to: i, len });
    }
  });
  return { cells, links };
}

/** La distance de chaque cellule à celle d'où part le signal, en suivant les liens. */
export function spread(cells, from) {
  const far = cells.map(() => Infinity), todo = new Set([from]);
  far[from] = 0;
  while (todo.size) {
    let at = -1; for (const i of todo) if (at < 0 || far[i] < far[at]) at = i;
    todo.delete(at);
    for (const { to, len } of cells[at].near) if (far[at] + len < far[to] && far[at] + len < REACH) { far[to] = far[at] + len; todo.add(to); }
  }
  return far;
}

let off = null;
export function start() {
  if (off || document.documentElement.dataset.page === 'mass') return;   // le Mass send a déjà son propre réseau
  const kill = new AbortController(), on = (target, type, run, more) => target.addEventListener(type, run, { passive: true, signal: kill.signal, ...more });
  const canvas = Object.assign(document.createElement('canvas'), { className: 'syn' }), pen = canvas.getContext('2d'), base = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  let W = 0, H = 0, net = null, frame = 0, beat = 0, mouse = null, soma = null, signals = [];
  const watch = new MutationObserver(wake), size = new ResizeObserver(() => { fit(); wake(); });

  function fit() {
    const k = Math.min(2, devicePixelRatio || 1);
    if (W === innerWidth && H === innerHeight && canvas.width === Math.round(W * k)) return;
    W = innerWidth; H = innerHeight;
    for (const c of [canvas, base]) { c.width = Math.round(W * k); c.height = Math.round(H * k); }
    net = weave(W, H);
    const ink = base.getContext('2d');
    ink.scale(k, k); pen.setTransform(k, 0, 0, k, 0, 0);
    ink.strokeStyle = 'rgba(190,205,235,.075)'; ink.lineWidth = 1;
    ink.beginPath(); for (const l of net.links) curve(ink, l); ink.stroke();
    ink.fillStyle = 'rgba(190,205,235,.17)';
    for (const c of net.cells) { ink.beginPath(); ink.arc(c.x, c.y, c.r, 0, 7); ink.fill(); }
  }
  function curve(ink, l) { const a = net.cells[l.a], b = net.cells[l.b]; ink.moveTo(a.x, a.y); ink.quadraticCurveTo(l.cx, l.cy, b.x, b.y); }

  /** Le nerf : où il passe, la cellule de l'onglet ouvert, les cartes branchées. */
  function place() {
    const list = document.getElementById('list'), main = document.querySelector('.main'), side = document.querySelector('.shell > .side');
    const page = (list || main)?.getBoundingClientRect(); if (!page) return null;
    const rail = list ? document.getElementById('rail') : side, tab = rail?.querySelector(list ? '.tab.active:not([hidden])' : '.nav a.on');
    const s = rail?.getBoundingClientRect();
    if (!s?.width || s.right > page.left + 2 && !list || getComputedStyle(rail).display === 'contents') return null;
    const x = Math.round(list ? page.left : (s.right + page.left) / 2) + .5, top = list ? Math.round(page.top) + .5 : -1, end = list ? page.bottom : H + 1;
    if (list && x < 20) return null;                               // rail replié : plus de nerf
    const t = tab?.offsetWidth ? tab.getBoundingClientRect() : null;
    const cards = [];
    for (const el of document.querySelectorAll(CARDS)) {
      const r = el.getBoundingClientRect();
      if (r.width && r.left - x > 1 && r.left - x < 46 && r.bottom > page.top && r.top < H) { const y = r.top + Math.min(r.height / 2, 34); if (y > top + 16 && y < end - 4) cards.push({ x: r.left, y }); }
    }
    return { x, top, end, r: list ? 14 : 0, tab: t && { x: t.right, y: t.top + t.height / 2 }, cards };
  }

  function nerve(n, from, to) {                                    // le trait, entre deux distances comptées depuis le coin (vers le bas : positif)
    pen.beginPath();
    if (from < 0) { pen.moveTo(n.x + n.r - from, n.top); pen.lineTo(n.x + n.r - Math.min(0, to), n.top); }
    if (from < 0 && to > 0 && n.r) pen.arcTo(n.x, n.top, n.x, n.top + n.r, n.r);
    if (to > 0) { if (from >= 0) pen.moveTo(n.x, n.top + n.r + from); pen.lineTo(n.x, n.top + n.r + to); }
    pen.stroke();
  }
  function dot(x, y, r, fill) { pen.fillStyle = fill; pen.beginPath(); pen.arc(x, y, r, 0, 7); pen.fill(); }

  function draw(now) {
    frame = 0;
    if (!net) return;
    pen.clearRect(0, 0, W, H); pen.drawImage(base, 0, 0, W, H);
    pen.lineCap = 'round';
    // Autour de la souris, le réseau s'éveille.
    if (mouse) for (const l of net.links) {
      const a = net.cells[l.a], b = net.cells[l.b], d = Math.hypot((a.x + b.x) / 2 - mouse.x, (a.y + b.y) / 2 - mouse.y);
      if (d > 130) continue;
      pen.strokeStyle = `rgba(${BLUE},${(.34 * (1 - d / 130)).toFixed(3)})`; pen.lineWidth = 1; pen.beginPath(); curve(pen, l); pen.stroke();
      dot(a.x, a.y, a.r + .4, pen.strokeStyle); dot(b.x, b.y, b.r + .4, pen.strokeStyle);
    }
    const n = place();
    let moving = false;
    signals = signals.filter(s => (now - s.at) / 1000 * SPEED < s.reach + 90);
    for (const s of signals) {
      const front = Math.max(0, (now - s.at) / 1000 * SPEED), fade = Math.max(0, 1 - front / (s.reach + 90));
      if (s.far) {
        for (const l of net.links) {
          const da = s.far[l.a], db = s.far[l.b], d = Math.min(da, db);
          if (front < d || front > d + l.len + 70) continue;
          const back = da > db, a = net.cells[back ? l.b : l.a], b = net.cells[back ? l.a : l.b], p = Math.min(1, (front - d) / l.len), q = Math.max(0, (front - d - 70) / l.len);
          pen.strokeStyle = `rgba(${BLUE},${(fade * .8).toFixed(3)})`; pen.lineWidth = 1.4; pen.beginPath();
          for (let i = 0; i <= 8; i++) { const t = q + (p - q) * i / 8, u = 1 - t; pen[i ? 'lineTo' : 'moveTo'](u * u * a.x + 2 * u * t * l.cx + t * t * b.x, u * u * a.y + 2 * u * t * l.cy + t * t * b.y); }
          pen.stroke();
          if (p >= 1) dot(b.x, b.y, b.r + 1.6 * fade, `rgba(150,196,255,${fade.toFixed(3)})`);
        }
      }
      moving = true;
    }
    if (n) {
      const all = n.end - n.top - n.r, run = signals.filter(s => s.y !== undefined).map(s => ({ y: s.y - n.top - n.r, d: Math.max(0, (now - s.at) / 1000 * SPEED), k: Math.max(0, 1 - (now - s.at) / 1000 * SPEED / (s.reach + 90)) }));
      pen.strokeStyle = 'rgba(190,205,235,.16)'; pen.lineWidth = 1; nerve(n, n.r ? -(W - n.x - n.r) : 0, all);
      for (const c of n.cards) {
        const lit = Math.max(0, ...run.map(s => { const gone = s.d - Math.abs(c.y - n.top - n.r - s.y); return gone > 0 ? Math.max(0, 1 - gone / 260) : 0; }));
        const ink = lit ? `rgba(${[190, 205, 235].map((v, i) => Math.round(v + ([110, 175, 255][i] - v) * lit))},${(.26 + lit * .74).toFixed(3)})` : 'rgba(190,205,235,.26)';
        pen.strokeStyle = ink; pen.lineWidth = 1 + lit * .6; pen.beginPath(); pen.moveTo(n.x, c.y - 9); pen.quadraticCurveTo(n.x, c.y, c.x, c.y); pen.stroke(); dot(c.x - .5, c.y, 2 + lit * 1.4, ink);
      }
      for (const s of run) for (const way of [-1, 1]) {
        const head = s.y + way * s.d, tail = s.y + way * Math.max(0, s.d - 80), [a, b] = way < 0 ? [head, tail] : [tail, head];
        const lo = Math.max(a, n.r ? -(W - n.x) : 0), hi = Math.min(b, all);
        if (hi > lo) { pen.strokeStyle = `rgba(${BLUE},${s.k.toFixed(3)})`; pen.lineWidth = 2; nerve(n, lo, hi); }
      }
      if (n.tab) {                                                  // la cellule de l'onglet ouvert : elle glisse le long du nerf
        soma ??= { y: n.tab.y };
        const gap = n.tab.y - soma.y;
        if (Math.abs(gap) > .4 && !calm.matches) { soma.y += gap * .2; moving = true; } else soma.y = n.tab.y;
        pen.strokeStyle = `rgba(${BLUE},.9)`; pen.lineWidth = 1.5;
        for (const dy of [-13, 0, 13]) { pen.beginPath(); pen.moveTo(n.x, soma.y); pen.quadraticCurveTo(n.x - 4, soma.y + dy * .3, n.x - 7, soma.y + dy * .9); pen.stroke(); dot(n.x - 7, soma.y + dy * .9, 1.4, `rgb(${BLUE})`); }
        dot(n.x, soma.y, 9, `rgba(${BLUE},.2)`); dot(n.x, soma.y, 4.6, `rgb(${BLUE})`); dot(n.x, soma.y, 1.8, '#fff');
      }
    }
    if (moving) wake();
  }
  function wake() { frame ||= requestAnimationFrame(draw); }

  /** Un signal : dans le réseau depuis la cellule la plus proche, sur le nerf depuis la hauteur `y`. */
  function fire(x, y, reach = REACH, nerveOnly = false) {
    if (calm.matches || !net) return;
    let near = 0; net.cells.forEach((c, i) => { if (Math.hypot(c.x - x, c.y - y) < Math.hypot(net.cells[near].x - x, net.cells[near].y - y)) near = i; });
    signals.push({ at: performance.now(), y, reach: nerveOnly ? 900 : reach, far: nerveOnly ? null : spread(net.cells, near) });
    if (signals.length > 5) signals.shift();
    wake();
  }

  function begin() {
    document.body.prepend(canvas); fit(); wake();
    size.observe(document.body); const page = document.querySelector('#list, .main'); for (const el of [page, document.querySelector('.shell > .side')]) if (el) size.observe(el);
    for (const el of document.querySelectorAll('#rail, #list, .nav, .main')) watch.observe(el, { childList: true, subtree: el.id !== 'list' && !el.matches('.main'), attributes: true, attributeFilter: ['class', 'hidden'] });
  }
  if (document.body && document.readyState !== 'loading') begin(); else on(window, 'DOMContentLoaded', begin, { once: true });
  on(window, 'resize', () => { fit(); wake(); });
  document.fonts?.ready.then(() => { if (!kill.signal.aborted) wake(); });
  on(document, 'scroll', wake, { capture: true });
  on(document, 'pointerdown', (e) => fire(e.clientX, e.clientY));
  on(document, 'click', (e) => {                                   // un onglet : le signal part de sa cellule, quand elle arrive
    const tab = e.target.closest?.('#rail .tab, .nav a'); if (!tab) return;
    const r = tab.getBoundingClientRect(); setTimeout(() => { if (!kill.signal.aborted) fire(r.right, r.top + r.height / 2, 0, true); }, 170);
  });
  on(document, 'pointermove', (e) => { if (e.pointerType === 'touch' || calm.matches) return; mouse = { x: e.clientX, y: e.clientY }; wake(); });
  on(document.documentElement, 'pointerleave', () => { mouse = null; wake(); });
  // Au repos, le nerf bat de temps en temps.
  beat = setInterval(() => { if (!document.hidden && soma && !signals.length) fire(0, soma.y, 0, true); }, 7000);

  off = () => { kill.abort(); clearInterval(beat); cancelAnimationFrame(frame); watch.disconnect(); size.disconnect(); canvas.remove(); };
}
export function stop() { off?.(); off = null; }
