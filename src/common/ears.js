/**
 * Neko : le cadre « tête de chat » des photos de profil, taillé pour chacune. La photo donne la couleur du pelage, prise là où
 * les oreilles touchent la tête (les cheveux, un chapeau, ou le cadre du profil) : un avatar aux cheveux bleus a des oreilles bleues.
 *
 * Script classique : un script de contenu (page-glass.js) et un module (neko.js) s'en servent. Il ne fait que poser des variables
 * (`--nk-ear`, `--nk-fur`, `--nk-ink`, `--nk-soft`, `--nk-w`) sur la tête ; la forme est dans les feuilles. Sans lui, ou si l'image
 * refuse d'être lue, les oreilles restent blanches.
 */
(() => {
  if (globalThis.rnEars) return;
  const rgb = (c) => `rgb(${c.map(v => Math.round(Math.max(0, Math.min(255, v)))).join(',')})`;
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const lum = ([r, g, b]) => (r * .3 + g * .59 + b * .11) / 255;
  const INK = [74, 20, 48], PINK = [255, 126, 173];

  /** L'oreille gauche ; la droite est son miroir. Pas de trait à la base : elle se fond dans l'anneau, de la même couleur. */
  function ear(fur) {
    const dark = lum(fur) < .34, ink = mix(fur, INK, dark ? .55 : .74), shade = mix(fur, INK, .2), glow = mix(fur, [255, 255, 255], dark ? .3 : .72), inside = mix(PINK, fur, .12);
    const out = 'M3 108C2 82 8 40 25 13 30 5 38 4 44 10 66 32 88 66 97 100', body = `${out}L97 130H3Z`;
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 124"><defs><clipPath id="a"><path d="${body}"/></clipPath><linearGradient id="g" x2="0" y2="1"><stop stop-color="${rgb(mix(inside, [255, 255, 255], .5))}"/><stop offset=".7" stop-color="${rgb(inside)}"/></linearGradient></defs><path d="${body}" fill="${rgb(fur)}"/><g clip-path="url(#a)"><path d="M38 0C62 34 78 70 82 124H110V0Z" fill="${rgb(shade)}"/><path d="M20 124C19 88 23 58 34 36 36 32 40 32 43 35 58 54 72 82 78 124Z" fill="url(#g)"/><path d="M8 124C12 102 18 90 29 80 28 90 30 97 34 102 38 92 44 86 52 82 50 92 52 99 56 104 62 98 70 95 78 95 72 104 72 112 74 124Z" fill="${rgb(glow)}"/><path d="M12 84C13 58 19 36 30 20" fill="none" stroke="${rgb(glow)}" stroke-width="4.500" stroke-linecap="round"/></g><path d="${out}" fill="none" stroke="${rgb(ink)}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`)}")`;
  }

  /** La couleur dominante du haut de la photo : le tour d'abord (cadre, cheveux qui touchent le bord), puis toute la moitié haute. */
  function coat(img) {
    const N = 40, c = Object.assign(document.createElement('canvas'), { width: N, height: N }), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, N, N);
    const d = g.getImageData(0, 0, N, N).data;
    for (const inner of [.36, 0]) {
      const bins = new Map(); let seen = 0;
      for (let y = 0; y < N * .52; y++) for (let x = 0; x < N; x++) {
        const i = (y * N + x) * 4, far = Math.hypot(x + .5 - N / 2, y + .5 - N / 2) / N;
        if (d[i + 3] < 200 || far > .5 || far < inner) continue;
        const px = [d[i], d[i + 1], d[i + 2]], key = px.map(v => v >> 5).join(), b = bins.get(key) || [0, 0, 0, 0];
        // Une couleur franche compte plus qu'un gris : c'est elle qu'on retient d'un avatar.
        const weight = 1 + (Math.max(...px) - Math.min(...px)) / 90;
        b[0] += px[0] * weight; b[1] += px[1] * weight; b[2] += px[2] * weight; b[3] += weight; bins.set(key, b); seen++;
      }
      if (seen < 24) continue;
      const [r, gr, b, n] = [...bins.values()].sort((p, q) => q[3] - p[3])[0], fur = [r / n, gr / n, b / n], l = lum(fur);
      return l < .2 ? mix(fur, [120, 104, 124], .34) : l > .93 ? mix(fur, [255, 236, 244], .5) : fur;   // ni noir bouché, ni blanc qui se perd dans la page
    }
    return null;
  }

  const known = new Map();                                        // adresse de la photo -> pelage, ou null
  const read = (src) => {
    if (!known.has(src)) known.set(src, new Promise(done => {
      const img = Object.assign(new Image(), { crossOrigin: 'anonymous', onload: () => { try { done(coat(img)); } catch { done(null); } }, onerror: () => done(null) });
      img.src = src;
    }));
    return known.get(src);
  };

  /** Habille une tête. À rappeler quand sa photo change. */
  async function dress(head) {
    const img = head.querySelector('img'), src = img?.currentSrc || img?.src, wide = head.offsetWidth;
    if (wide) head.style.setProperty('--nk-w', `${Math.max(1.5, Math.min(5, wide * .034)).toFixed(1)}px`);
    if (!/^(https:|data:image|blob:|chrome-extension:|moz-extension:)/.test(src || '')) return;
    const fur = await read(src);
    if (!fur || (img.currentSrc || img.src) !== src) return;
    for (const [k, v] of Object.entries({ ear: ear(fur), fur: rgb(fur), ink: rgb(mix(fur, INK, lum(fur) < .34 ? .55 : .74)), soft: rgb(mix(fur, [255, 247, 250], .84)) })) head.style.setProperty(`--nk-${k}`, v);
  }
  function undress(root = document) {
    for (const el of root.querySelectorAll('[style*="--nk-"]')) for (const k of ['ear', 'fur', 'ink', 'soft', 'w']) el.style.removeProperty(`--nk-${k}`);
  }
  globalThis.rnEars = { dress, undress, ear, coat, rgb, mix };
})();
