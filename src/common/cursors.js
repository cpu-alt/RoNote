/**
 * Les curseurs de chaque thème, dessinés maison : dix par thème, de la flèche au viseur. Un thème absent d'ici garde ceux du système (Classique).
 *
 * Chaque curseur est `[dessin SVG de 32 × 32, x, y]`, le point actif en dernier. 32 pixels au plus : au-delà, le navigateur
 * remet le sien au bord de la fenêtre. Script classique : skin.js le pose dans les fenêtres de RoNote, content/page-glass.js sur Roblox.
 */
(() => {
  /* ------------------------------- les pièces ------------------------------- */

  const KITE = 'M4 3.500 27 12.800 17.200 16.800 13 26.700Z';
  const round = 'stroke-linecap="round" stroke-linejoin="round"';
  const small = (art) => `<g transform="translate(1 .800) scale(.740)">${art}</g>`;          // la flèche, plus petite, à côté d'une pastille
  const badge = (fill, sign, rim = '#fff') => `<circle cx="23.500" cy="23.500" r="7" fill="${fill}" stroke="${rim}" stroke-width="1.600"/>${sign}`;
  const stop = (ink = '#fff') => `<path d="m20.300 20.300 6.400 6.400" stroke="${ink}" stroke-width="2.400" stroke-linecap="round"/>`;
  const ask = (ink = '#fff') => `<path d="M21.300 21.700c.1-3 4.700-2.900 4.600-.1 0 1.700-2.300 1.700-2.300 3.300M23.600 27.300v.1" fill="none" stroke="${ink}" stroke-width="1.900" ${round}/>`;
  const beam = (ink, halo, ends = 'M11.500 4.500c2.500 0 4.500.8 4.500 3 0-2.200 2-3 4.500-3M11.500 27.500c2.500 0 4.500-.8 4.500-3 0 2.200 2 3 4.500 3') => `<g fill="none" ${round}><path d="${ends}M16 7v18" stroke="${halo}" stroke-width="5"/><path d="${ends}M16 7v18" stroke="${ink}" stroke-width="2"/></g>`;
  const aim = (ink, halo, eye) => `<g fill="none" stroke-linecap="round"><path d="M16 4v7.500M16 20.500V28M4 16h7.500M20.500 16H28" stroke="${halo}" stroke-width="4.600"/><path d="M16 4v7.500M16 20.500V28M4 16h7.500M20.500 16H28" stroke="${ink}" stroke-width="2"/></g><circle cx="16" cy="16" r="1.900" fill="${eye}"/>`;
  // Une main : ses doigts sont des traits, dessinés deux fois, l'encre puis la peau.
  const FINGERS = {
    point: ['M12 16V5.500M16.400 16v-3.500M20.700 16v-2.500M24.600 17.500V16M7 17.500l4.500 5', 'M10.500 16h15.700v4.500c0 4-2.700 7-6.700 7h-3.200c-2.600 0-4.300-1.200-5.300-3.300Z'],
    tap: ['M12 17V8.500M16.400 17v-3M20.700 17v-2M24.600 18.500V17M7 18.500l4.500 5', 'M10.500 17h15.700v4.500c0 4-2.700 6.500-6.700 6.500h-3.200c-2.600 0-4.300-1.200-5.300-3.300Z'],
    open: ['M10.500 16V8.200M15 15V5.500M19.500 15V6M24 17V9.500M5.800 16.800l5.200 6', 'M8.800 15h17v5.500c0 4-2.700 7-6.700 7h-3.700c-2.600 0-4.600-1.200-5.600-3.300Z'],
    fist: ['M10.500 17v-4M15 16v-4.500M19.500 16v-4.300M24 17v-3.500M7.800 19l3 3', 'M8.800 15h17v5.500c0 4-2.700 7-6.700 7h-3.700c-2.600 0-4.600-1.200-5.600-3.300Z']
  };
  const hand = (pose, skin, ink) => { const [lines, palm] = FINGERS[pose]; return `<g ${round}><path d="${palm}" fill="${ink}" stroke="${ink}" stroke-width="3"/><path d="${lines}" fill="none" stroke="${ink}" stroke-width="6.400"/><path d="${palm}" fill="${skin}"/><path d="${lines}" fill="none" stroke="${skin}" stroke-width="3.600"/></g>`; };

  /* --------------------------------- Neko ---------------------------------- */

  // La patte d'un chat blanc, tendue depuis le coin : ses coussinets, son collier rose et son grelot. `size` : elle s'écrase quand on appuie.
  const paw = (pad, size = .82, claws = '') => `<g transform="translate(4.500 3.200) rotate(-38) scale(${size}) translate(-15.700 -1.800)"><path d="M8.300 22v22h14.800V22Z" fill="#fff" stroke="#8d1f55" stroke-width="2"/><path d="M7.300 32.500c5.500 1.800 11.300 1.800 16.800 0" fill="none" stroke="#8d1f55" stroke-width="5.400" stroke-linecap="round"/><path d="M7.300 32.500c5.500 1.800 11.300 1.800 16.800 0" fill="none" stroke="#ff5c99" stroke-width="3" stroke-linecap="round"/><circle cx="15.700" cy="35" r="2.700" fill="#ffd34d" stroke="#8d1f55" stroke-width="1.300"/>${claws}${SOLE(pad)}</g>`;
  const SOLE = (pad) => `<path d="M15.800 1.800c2.500 0 3.800 2 3.700 4.600 1-.9 4-.9 4.600 2 .2 1 .1 1.700-.1 2.400 2.400-.2 4.200 1.600 3.600 4.300-.5 2.300-2 3.300-2.600 5.200C24 25 21 30 15.700 30S7.500 25 6.400 20.300C5.900 18.400 4.300 17.400 3.800 15.100c-.6-2.700 1.200-4.500 3.600-4.300-.2-.7-.3-1.400-.1-2.400.6-2.900 3.600-2.900 4.600-2 0-2.600 1.400-4.600 3.900-4.600Z" fill="#fff" stroke="#8d1f55" stroke-width="1.900" stroke-linejoin="round"/><g fill="${pad}"><path d="M15.700 15.500c3.200 0 6 3 6 5.700 0 2.300-1.700 3.300-3.300 3-1-.2-1.700-.4-2.700-.4s-1.700.2-2.700.4c-1.600.3-3.300-.7-3.300-3 0-2.700 2.800-5.700 6-5.700Z"/><ellipse cx="15.700" cy="6.700" rx="1.900" ry="2.600"/><ellipse cx="10" cy="10.300" rx="1.600" ry="2.300" transform="rotate(-14 10 10.300)"/><ellipse cx="21.400" cy="10.300" rx="1.600" ry="2.300" transform="rotate(14 21.400 10.300)"/><ellipse cx="6.900" cy="15" rx="1.400" ry="1.900" transform="rotate(-24 6.900 15)"/><ellipse cx="24.500" cy="15" rx="1.400" ry="1.900" transform="rotate(24 24.500 15)"/></g>`;
  const heart = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 5C-6 .800-5-4-2.300-4-.900-4 0-2.600 0-2.600S.900-4 2.300-4C5-4 6 .800 0 5Z" fill="#ff5c99" stroke="#8d1f55" stroke-width="1.300" stroke-linejoin="round"/>`;
  const NEKO = {
    arrow: [paw('#ff9fc2'), 4, 3],
    hand: [`${paw('#ff4f91')}${heart(25.500, 6.500, .95)}`, 4, 3],
    press: [`${paw('#ff2f7d', .7)}<path d="M2 9.500 1 12M9.500 1.800 12 1M1.500 1.500l1 1" stroke="#8d1f55" stroke-width="1.700" stroke-linecap="round"/>`, 4, 3],
    // La queue du chat fait la barre, ses oreilles les empattements.
    text: [beam('#e0337d', '#fff', 'M10.500 3.500l3 5h5l3-5M11.500 28h9'), 16, 16],
    grab: [`<g transform="translate(.300 0)">${SOLE('#ff9fc2')}</g>`, 16, 16],
    hold: ['<path d="M16 6.500c6.800 0 11 4.400 11 10.300 0 6.200-4.400 10.700-11 10.700S5 23 5 16.800C5 10.900 9.200 6.500 16 6.500Z" fill="#fff" stroke="#8d1f55" stroke-width="1.900"/><path d="M11 7.500c-.6 2-.6 4 0 5.800M16 6.800c-.4 2-.4 4.200 0 6.200M21 7.500c.6 2 .6 4 0 5.800" fill="none" stroke="#8d1f55" stroke-width="1.700" stroke-linecap="round"/><path d="M9.500 21.500c1.500 1.500 3 2.200 4.500 2.500" fill="none" stroke="#ff9fc2" stroke-width="2" stroke-linecap="round"/>', 16, 16],
    no: [`${small(paw('#ff9fc2'))}${badge('#e02b4b', stop())}`, 4, 3],
    // Une pelote de laine.
    wait: ['<path d="M24 22c3 1 5 3.500 1.500 5.500-2 1.100-5-.500-8 1" fill="none" stroke="#8d1f55" stroke-width="3.600" stroke-linecap="round"/><circle cx="14.500" cy="14.500" r="11" fill="#ff8db6" stroke="#8d1f55" stroke-width="1.900"/><g fill="none" stroke="#fff" stroke-width="1.500" stroke-linecap="round"><path d="M6.500 10c5-3 11-2.500 15.500 1.500M5.500 14.500c5.500-3 12-2 17 3M6.500 19c4-2 9-1.500 13 2.500M12 5c5 .500 9.500 4 11 8.500"/></g><path d="M24 22c3 1 5 3.500 1.500 5.500-2 1.100-5-.500-8 1" fill="none" stroke="#ff8db6" stroke-width="1.700" stroke-linecap="round"/>', 14, 14],
    cross: [aim('#e0337d', '#fff', '#ff5c99'), 16, 16],
    help: [`${small(paw('#ff9fc2'))}${badge('#ff5c99', ask())}`, 4, 3]
  };

  /* -------------------------------- Void ----------------------------------- */

  const night = (edge = '#f1efff', glow = '#9b8cff') => `<path d="${KITE}" fill="#000" stroke="#000" stroke-width="4.500" stroke-linejoin="round" stroke-opacity=".550"/><path d="${KITE}" fill="#050409" stroke="${edge}" stroke-width="1.500" stroke-linejoin="round"/><path d="M5.500 5 13 23.500" stroke="${glow}" stroke-width="1.600" stroke-linecap="round" opacity=".850"/>`;
  // Un trou noir : le disque passe derrière le cœur, puis devant. `r` : le cœur, `w` : le disque.
  const hole = (r, w, hot = '#a79bff') => `<g fill="none" transform="rotate(-20 16 16)"><circle cx="16" cy="16" r="${r + 1.600}" fill="#000" stroke="#000" stroke-width="3" stroke-opacity=".450"/><path d="M${16 - w} 16a${w} ${w * .3} 0 0 1 ${2 * w} 0" stroke="${hot}" stroke-width="1.500"/><circle cx="16" cy="16" r="${r}" fill="#000" stroke="#f1efff" stroke-width="1.300"/><path d="M${16 - w} 16a${w} ${w * .3} 0 0 0 ${2 * w} 0" stroke="#000" stroke-width="4" stroke-opacity=".500"/><path d="M${16 - w} 16a${w} ${w * .3} 0 0 0 ${2 * w} 0" stroke="#fff" stroke-width="2" stroke-linecap="round"/></g>`;
  const VOID = {
    arrow: [night(), 3, 2],
    hand: [`<g fill="none" transform="rotate(-24 15.500 15)"><ellipse cx="15.500" cy="15" rx="14" ry="5" stroke="#000" stroke-width="3.600" stroke-opacity=".500"/><ellipse cx="15.500" cy="15" rx="14" ry="5" stroke="#a79bff" stroke-width="1.700"/></g><path d="${KITE}" fill="#050409" stroke="#f1efff" stroke-width="1.500" stroke-linejoin="round"/><path d="M2.700 20.700c5 2.200 15.500-1.300 25.600-11.400" fill="none" stroke="#fff" stroke-width="1.900" stroke-linecap="round"/>`, 3, 2],
    press: [`<path d="${KITE}" fill="#8f7dff" stroke="#8f7dff" stroke-width="6" stroke-linejoin="round" stroke-opacity=".450"/><path d="${KITE}" fill="#000" stroke="#fff" stroke-width="1.900" stroke-linejoin="round"/>`, 3, 2],
    text: [beam('#f1efff', '#1a1430'), 16, 16],
    grab: [hole(6, 13.500), 16, 16], hold: [hole(4, 8, '#fff'), 16, 16],
    no: [`${small(night())}${badge('#0a0812', stop('#ff6b81'), '#ff6b81')}`, 3, 2],
    wait: [hole(7, 14.500, '#ffb27d'), 16, 16],
    cross: [aim('#f1efff', '#1a1430', '#a79bff'), 16, 16],
    help: [`${small(night())}${badge('#0a0812', ask('#cfc7ff'), '#a79bff')}`, 3, 2]
  };

  /* ------------------------------ Liquid Glass ------------------------------ */

  const ICE = '<stop stop-color="#fff" stop-opacity=".960"/><stop offset="1" stop-color="#cfd8e6" stop-opacity=".500"/>', SEA = '<stop stop-color="#d9ecff"/><stop offset=".500" stop-color="#55a8ff" stop-opacity=".920"/><stop offset="1" stop-color="#1d6fe0" stop-opacity=".780"/>';
  const DEEP = '<stop stop-color="#7fc0ff"/><stop offset="1" stop-color="#0b57c9"/>', pour = (stops) => `<defs><linearGradient id="a" x2="1" y2="1">${stops}</linearGradient></defs>`;
  const pane = (stops, dark = '#0b0e14') => `${pour(stops)}<path d="${KITE}" fill="none" stroke="${dark}" stroke-opacity=".500" stroke-width="4" stroke-linejoin="round"/><path d="${KITE}" fill="url(#a)" stroke="#fff" stroke-width="1.700" stroke-linejoin="round"/><path d="M8 8 13.300 21.300" stroke="#fff" stroke-width="1.700" stroke-linecap="round"/>`;
  // Une goutte posée : ce qu'elle attrape bouge avec elle.
  const drop = (r, stops) => `${pour(stops)}<circle cx="16" cy="16" r="${r}" fill="none" stroke="#0b0e14" stroke-opacity=".450" stroke-width="4"/><circle cx="16" cy="16" r="${r}" fill="url(#a)" stroke="#fff" stroke-width="1.700"/><path d="M${16 - r * .62} ${16 - r * .3}a${r * .7} ${r * .7} 0 0 1 ${r * .6} ${-r * .42}" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round"/>`;
  const ways = 'm16 9.500 2.200 2.400h-4.400zM16 22.500l2.200-2.400h-4.400zM9.500 16l2.400-2.200v4.400zM22.500 16l-2.400-2.200v4.400z';
  const GLASS = {
    arrow: [pane(ICE), 3, 2], hand: [pane(SEA, '#0b1a33'), 3, 2],
    press: [`<g transform="translate(.500 .400) scale(.860)">${pane(DEEP, '#0b1a33')}</g>`, 3, 2],
    text: [`${pour(ICE)}<rect x="13.500" y="4" width="5" height="24" rx="2.500" fill="none" stroke="#0b0e14" stroke-opacity=".500" stroke-width="3.500"/><rect x="13.500" y="4" width="5" height="24" rx="2.500" fill="url(#a)" stroke="#fff" stroke-width="1.300"/><path d="M16 8v16" stroke="#2f8bff" stroke-width="1.500" stroke-linecap="round"/>`, 16, 16],
    grab: [`${drop(12, ICE)}<path d="${ways}" fill="#1c2430" fill-opacity=".750"/>`, 16, 16], hold: [`${drop(9.500, SEA)}`, 16, 16],
    no: [`${small(pane(ICE))}${badge('#ff4d5e', stop())}`, 3, 2],
    wait: ['<g fill="none"><circle cx="16" cy="16" r="10" stroke="#0b0e14" stroke-opacity=".450" stroke-width="8"/><circle cx="16" cy="16" r="10" stroke="#eef3fa" stroke-opacity=".800" stroke-width="5"/><path d="M16 6a10 10 0 0 1 10 10" stroke="#2f8bff" stroke-width="5" stroke-linecap="round"/><path d="M9 12a8.500 8.500 0 0 1 4-3.600" stroke="#fff" stroke-width="1.700" stroke-linecap="round"/></g>', 16, 16],
    cross: [aim('#fff', '#1c2430', '#55a8ff'), 16, 16],
    help: [`${small(pane(ICE))}${badge('#2f8bff', ask())}`, 3, 2]
  };

  /* ------------------------------ Roblox 2017 ------------------------------- */

  // À plat, comme tout ce site : du blanc, un trait, le bleu et le vert de la maison.
  const flat = (fill = '#fff', edge = '#191919') => `<path d="${KITE}" fill="${edge}" stroke="${edge}" stroke-width="3.600" stroke-linejoin="round"/><path d="${KITE}" fill="${fill}"/>`;
  const Y2017 = {
    arrow: [flat(), 3, 2],
    hand: [hand('point', '#fff', '#0074bd'), 12, 3], press: [hand('tap', '#9adbff', '#0074bd'), 12, 5],
    text: [beam('#0074bd', '#fff', 'M12 4.500h8M12 27.500h8'), 16, 16],
    grab: [hand('open', '#fff', '#0074bd'), 16, 16], hold: [hand('fist', '#9adbff', '#0074bd'), 16, 17],
    no: [`${small(flat())}${badge('#e2231a', stop())}`, 3, 2],
    // Les trois barres bleues du chargement.
    wait: ['<g stroke="#fff" stroke-width="1.600"><rect x="4" y="11" width="6" height="10" fill="#99daff"/><rect x="13" y="7" width="6" height="18" fill="#00a2ff"/><rect x="22" y="11" width="6" height="10" fill="#99daff"/></g>', 16, 16],
    cross: [aim('#0074bd', '#fff', '#00a2ff'), 16, 16],
    help: [`${small(flat())}${badge('#00a2ff', ask())}`, 3, 2]
  };

  /* -------------------------------- Neuronal -------------------------------- */

  // La flèche est un nœud de l'arbre : son fil part de la pointe, il s'allume sur ce qui se clique.
  const nerve = (on, ink = '#4d9fff') => `<path d="${KITE}" fill="#060a13" stroke="#060a13" stroke-width="4.600" stroke-linejoin="round" stroke-opacity=".600"/><path d="${KITE}" fill="${on ? ink : '#0c1322'}" stroke="${on ? '#dcebff' : ink}" stroke-width="1.700" stroke-linejoin="round"/><path d="M17.500 17.200 24 24" stroke="${ink}" stroke-width="1.800"/><circle cx="25" cy="25" r="3.300" fill="${on ? '#dcebff' : ink}" stroke="#060a13" stroke-width="1.500"/>`;
  const NEURONAL = {
    arrow: [nerve(false), 3, 2], hand: [nerve(true), 3, 2], press: [nerve(true, '#8fc2ff'), 3, 2],
    text: [beam('#7db6ff', '#0c1322', 'M12.500 4.500h7M12.500 27.500h7'), 16, 16],
    grab: [hand('open', '#0c1322', '#4d9fff'), 16, 16], hold: [hand('fist', '#1b3a66', '#8fc2ff'), 16, 17],
    no: [`${small(nerve(false))}${badge('#0c1322', stop('#ff6b6b'), '#ff6b6b')}`, 3, 2],
    wait: ['<g stroke="#060a13" stroke-width="1.500"><path d="M8 22 16 8l8 14Z" fill="none" stroke="#060a13" stroke-width="5"/><path d="M8 22 16 8l8 14Z" fill="none" stroke="#4d9fff" stroke-width="2"/><circle cx="16" cy="8" r="4.500" fill="#dcebff"/><circle cx="8" cy="22" r="4" fill="#4d9fff"/><circle cx="24" cy="22" r="4" fill="#25518a"/></g>', 16, 16],
    cross: [aim('#7db6ff', '#0c1322', '#dcebff'), 16, 16],
    help: [`${small(nerve(false))}${badge('#0c1322', ask('#8fc2ff'), '#4d9fff')}`, 3, 2]
  };

  /* ------------------------------ Roblox 2008 ------------------------------- */

  // Des pixels, gros comme deux : une lettre, une couleur. Les mains sont jaunes, comme celles des premiers personnages.
  const INKS = { '#': '#14171b', o: '#fff', '+': '#c3c9d1', y: '#f5cd30', s: '#d3a51b', r: '#d42a23', b: '#0d69ac' };
  const pix = (rows, x = 0, y = 0) => {
    const runs = {};
    rows.trim().split(/\s+/).forEach((row, j) => { for (const m of row.matchAll(/([^.])\1*/g)) runs[m[1]] = `${runs[m[1]] || ''}M${x + m.index * 2} ${y + j * 2}h${m[0].length * 2}v2h-${m[0].length * 2}z`; });
    return `<g shape-rendering="crispEdges">${Object.entries(runs).map(([k, d]) => `<path fill="${INKS[k]}" d="${d}"/>`).join('')}</g>`;
  };
  const POINTER = '#.......... ##......... #o#........ #oo#....... #ooo#...... #oooo#..... #ooooo#.... #oooooo#... #ooooooo#.. #oooo##### #oo#o+#.... #o#.#o+#... ##..#o+#... #....#o+#.. .....#o+#.. ......##...';
  const RETRO = {
    arrow: [pix(POINTER), 1, 1],
    hand: [pix('....##.......... ...#yy#......... ...#yy#......... ...#yy#......... ...#yy###....... ...#yy#yy###.... ...#yy#yy#yy##.. .###yy#yy#yy#y#. #yy#yyyyyyyy#y#. #yyyyyyyyyyyys#. .#yyyyyyyyyyys#. ..#yyyyyyyyyys#. ..#yyyyyyyyyss#. ...#yyyyyyyss#.. ....#yyyysss#... ....#########...'), 9, 1],
    press: [pix('................ ................ ....##.......... ...#yy#......... ...#yy###....... ...#yy#yy###.... ...#yy#yy#yy##.. .###yy#yy#yy#y#. #yy#yyyyyyyy#s#. #yyyyyyyyyyyss#. .#yyyyyyyyyyss#. ..#yyyyyyyyyss#. ..#yyyyyyyysss#. ...#yyyyyysss#.. ....#yyyssss#... ....#########...'), 9, 5],
    text: [pix('ooooooooo o###o###o oooo#oooo ...o#o... ...o#o... ...o#o... ...o#o... ...o#o... ...o#o... ...o#o... ...o#o... ...o#o... oooo#oooo o###o###o ooooooooo', 7, 1), 16, 16],
    grab: [pix('.......##....... ....###yy###.... ...#yy#yy#yy#... ...#yy#yy#yy###. ...#yy#yy#yy#yy# ...#yy#yy#yy#yy# .###yy#yy#yy#ys# #yy#yyyyyyyyyys# #yyyyyyyyyyyyys# .#yyyyyyyyyyyys# ..#yyyyyyyyyyys# ..#yyyyyyyyyys#. ...#yyyyyyyyys#. ....#yyyyyyys#.. ....#yyyyyyss#.. ....##########..'), 16, 16],
    hold: [pix('................ ................ ................ ................ ....##.##.##.... ...#yy#yy#yy##.. ...#yy#yy#yy#y#. ..##yyyyyyyy#ys# .#yyyyyyyyyyyys# .#yyyyyyyyyyyys# ..#yyyyyyyyyyys# ..#yyyyyyyyyys#. ...#yyyyyyyyys#. ....#yyyyyyys#.. ....#yyyyyyss#.. ....##########..'), 16, 18],
    no: [pix('.....######..... ...##rrrrrr##... ..#rrrrrrrrrr#.. .#rrrr####rrrr#. .#rrr#oooo#rrr#. #rrr#oooo#rrrrr# #rr#oooo#rrr#rr# #rr#ooo#rrr#orr# #rr#oo#rrr#oorr# #rr#o#rrr#ooorr# #rrrrrrr#ooorrr# .#rrrrr#ooo#rr#. .#rrrr####rrrr#. ..#rrrrrrrrrr#.. ...##rrrrrr##... .....######.....'), 16, 16],
    wait: [pix('############ #bbbbbbbbbb# ############ .#oooooooo#. .#oyyyyyyo#. ..#oyyyyo#.. ...#oyyo#... ....#yy#.... ....#oy#.... ...#ooyo#... ..#oooyoo#.. .#ooyyyyoo#. .#oyyyyyyo#. ############ #bbbbbbbbbb# ############', 4), 16, 16],
    cross: [pix('......ooo...... ......o#o...... ......o#o...... ......o#o...... ......o#o...... ......ooo...... oooooo...oooooo o####o.r.o####o oooooo...oooooo ......ooo...... ......o#o...... ......o#o...... ......o#o...... ......o#o...... ......ooo......', 1, 1), 16, 16],
    help: [pix(POINTER) + pix('.bbb. bb.bb ...bb ..bb. ..b.. ..... ..b..', 20, 0), 1, 1]
  };

  /* --------------------------------- la feuille ----------------------------- */

  const SETS = { neuronal: NEURONAL, neko: NEKO, void: VOID, glass: GLASS, y2017: Y2017, retro: RETRO };
  // Celui du système, si le dessin ne passe pas.
  const PLAIN = { arrow: 'default', hand: 'pointer', press: 'pointer', text: 'text', grab: 'grab', hold: 'grabbing', no: 'not-allowed', wait: 'progress', cross: 'crosshair', help: 'help' };
  const OFF = ':is(:disabled,[aria-disabled=true])';
  const CLICK = `:is(a,button,summary,select,label:has(input),[role=button],[role=tab],[role=menuitem],[role=option],[class*="cursor-pointer"],.friends-carousel-tile,input:is([type=checkbox],[type=radio],[type=button],[type=submit])):not(${OFF})`;
  const WRITE = `:is(input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=button],[type=submit]),textarea,[contenteditable=true]):not(${OFF})`;
  /**
   * Les règles des curseurs d'un thème, ou rien. Une variable par état (`--rn-hand`, `--rn-grab`…) : elles descendent jusque dans les panneaux fermés.
   * `over` : sur Roblox, ses propres règles passeraient sinon devant.
   */
  globalThis.rnCursor = (ui, over) => {
    if (!Object.hasOwn(SETS, ui)) return '';
    const vars = Object.entries(SETS[ui]).map(([k, [art, x, y]]) => `--rn-${k}:url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${art}</svg>`)}") ${x} ${y},${PLAIN[k]}`).join(';');
    const rule = (at, k) => `${over ? at : `:where(${at})`}{cursor:var(--rn-${k})${over ? '!important' : ''}}`;
    return `html{${vars};cursor:var(--rn-arrow)}${rule(CLICK, 'hand')}${rule(WRITE, 'text')}${rule(`:is(button,input,select,textarea,[role=button])${OFF}`, 'no')}${CLICK}:active{--rn-hand:var(--rn-press)}${OFF}{--rn-hand:var(--rn-no)}`;
  };
  globalThis.rnCursor.sets = SETS;
})();
