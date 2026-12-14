/**
 * Sons generes a la volee (WebAudio) : aucun fichier binaire dans l'extension.
 * ATTENTION : `playToneInPage` est aussi injectee telle quelle dans un onglet
 * via scripting.executeScript (repli Firefox) -> elle doit rester autonome,
 * sans aucune reference exterieure. Tout ce qui est exporte a cote ne sert
 * qu'aux tests et a la page de reglages.
 */

/** Un son importe ne joue jamais plus longtemps que ca : une alerte, pas un morceau. */
export const CUSTOM_MAX_MS = 8000;

/**
 * Joue un son importe (data: URL). Meme contrainte que playToneInPage : elle
 * est injectee telle quelle dans un onglet sous Firefox, donc autonome.
 */
export function playAudioInPage(data, volume, maxMs, rate) {
  try {
    const a = new Audio(data);
    a.volume = Math.max(0, Math.min(1, Number(volume) || 0.6));
    // Note d'un son importe : plus lent = plus grave, plus rapide = plus aigu.
    if (rate && rate !== 1) { a.preservesPitch = false; a.mozPreservesPitch = false; a.playbackRate = rate; }
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
    setTimeout(() => { try { a.pause(); } catch (_) { /* ignore */ } }, Number(maxMs) || 8000);
    return true;
  } catch (_) { return false; }
}

/** Motifs disponibles, dans l'ordre ou ils sont proposes. */
export const TONE_NAMES = ['chime', 'ping', 'coins', 'alert', 'success', 'down'];

/**
 * LE SON DIT DEJA SI LE TRADE EST BON.
 *
 * Cinq notes d'une meme famille, de la plus sombre a la plus claire : on sait
 * avant d'avoir lu la notification si l'offre merite qu'on se leve. Les seuils
 * suivent ceux du verdict (analysis.js) : tres mauvais, mauvais, equilibre,
 * bon, tres bon.
 */
export const GRADE_STYLES = ['transpose', 'mood', 'grow'];
/**
 * Le son d'une note (1 a 5) : une variante du son choisi sur la ligne (`base`,
 * integre ou « custom:<id> »), dans une famille : transpose (plus grave / plus
 * aigu), mood (retombe / brille), grow (moins / plus de notes). 3 = le son tel quel.
 */
export const gradeTone = (n, style, base = 'chime') =>
  `grade:${GRADE_STYLES.includes(style) ? style : 'transpose'}:${n}:${base}`;
/** Son importe : la famille ne change que sa hauteur (vitesse de lecture), 1 = tel quel. */
export const GRADE_RATES = [0.5, 0.75, 1, 1.33, 2];
export const GRADE_LABELS = ['Très mauvais', 'Mauvais', 'Équilibré', 'Bon', 'Très bon'];

/** 1 (tres mauvais) a 5 (tres bon), ou 0 quand le trade n'est pas chiffrable. */
export function gradeOf(analysis) {
  if (!analysis || analysis.incomplete || !Number.isFinite(analysis.pctMain)) return 0;
  const p = analysis.pctMain;
  if (p >= 25) return 5;
  if (p >= 3) return 4;
  if (p > -3) return 3;
  if (p > -25) return 2;
  return 1;
}

export function playToneInPage(name, volume) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || name === 'none') return false;
    const ctx = new AC();
    // Un contexte cree hors de tout geste utilisateur peut naitre suspendu :
    // sans ce reveil, tout est planifie... et rien ne sort.
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (_) { /* ignore */ } }
    const vol = Math.max(0, Math.min(1, Number(volume) || 0.6));

    // `glide` : demi-tons dont la note glisse pendant qu'elle sonne (negatif = elle retombe).
    const beep = (freq, start, dur, type, gain, glide) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = ctx.currentTime + start;
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (glide) o.frequency.exponentialRampToValueAtTime(freq * 2 ** (glide / 12), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * (gain ?? 1)), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    };

    // Chaque son : des notes [frequence, depart, duree, onde, volume].
    const tri = 'triangle', sq = 'square', sin = 'sine';
    const SONGS = {
      chime: [[880, 0, 0.42, tri, 0.7], [1174.66, 0.10, 0.42, tri, 0.6], [1567.98, 0.20, 0.55, tri, 0.5]],
      ping:  [[1318.5, 0, 0.16, sin, 0.8], [1975.5, 0.09, 0.22, sin, 0.45]],
      coins: [1046, 1318, 1568, 2093].map((f, i) => [f, i * 0.055, 0.13, sq, 0.28]),
      alert: [[740, 0, 0.16, sq, 0.5], [740, 0.22, 0.16, sq, 0.5], [988, 0.44, 0.26, sq, 0.45]],
      // « Trade accepte » : arpege majeur ascendant, derniere note tenue.
      success: [[523.25, 0, 0.18, tri, 0.6], [659.25, 0.12, 0.18, tri, 0.6], [783.99, 0.24, 0.18, tri, 0.6],
        [1046.5, 0.36, 0.7, tri, 0.7], [1318.5, 0.36, 0.7, sin, 0.25]],
      // Refus / erreur : deux notes qui descendent, sans etre agressives.
      down: [[659.25, 0, 0.22, tri, 0.6], [440, 0.24, 0.45, tri, 0.55]]
    };

    // Note n (1 a 5) d'un son, dans une famille. 3 = le son tel quel.
    const variant = (song, style, n) => {
      if (n === 3) return song;
      const st = (f, semi) => f * 2 ** (semi / 12);
      const slow = (notes, k) => notes.map(([f, t, d, w, g, gl]) => [f, t * k, d * Math.max(1, k), w, g, gl]);
      const top = Math.max(...song.map(x => x[0]));
      const last = Math.max(...song.map(x => x[1]));
      const step = song.length > 1 ? (last / (song.length - 1)) || 0.1 : 0.1;
      if (style === 'mood') {
        // Retombe (chaque note glisse vers le bas, plus lent) ou brille (doublee a l'octave, plus vif).
        if (n < 3) return slow(song.map(([f, t, d, w, g]) => [f, t, d + 0.08, w, g, n === 1 ? -5 : -2]), n === 1 ? 1.35 : 1.15);
        const bright = slow(song, n === 5 ? 0.8 : 0.9);
        const out = [...bright, ...bright.map(([f, t, d, , g]) => [f * 2, t, d, sin, g * 0.3])];
        const end = Math.max(...bright.map(x => x[1])) + 0.1;
        if (n === 5) out.push([top * 2, end, 0.6, sin, 0.3], [st(top * 2, 4), end + 0.08, 0.6, sin, 0.2]);
        return out;
      }
      if (style === 'grow') {
        // Moins de notes quand c'est mauvais, une cascade de plus quand c'est bon.
        if (n === 1) return [[st(song[0][0], -5), 0, 0.6, song[0][3], song[0][4]]];
        if (n === 2) {
          const two = song.slice(0, 2);
          const fs = two.map(x => st(x[0], -2)).sort((a, b) => b - a);
          return two.map((x, i) => [fs[i], i * Math.max(step, 0.12), x[2] + 0.15, x[3], x[4]]);
        }
        const up = n === 4 ? [5] : [5, 9, 12];
        return [...song, ...up.map((semi, i) => [st(top, semi), last + step * (i + 1), 0.5, i ? sin : song.at(-1)[3], i ? 0.3 : 0.45])];
      }
      // transpose : plus grave et a l'envers quand c'est mauvais, plus aigu quand c'est bon.
      const semi = [-12, -5, 0, 5, 12][n - 1];
      let out = song.map(([f, t, d, w, g]) => [st(f, semi), t, d, w, g]);
      if (n < 3) {
        const fs = out.map(x => x[0]).reverse();
        out = slow(out.map((x, i) => [fs[i], x[1], x[2] + 0.1, x[3], x[4]]), n === 1 ? 1.3 : 1);
      }
      return out;
    };

    // « grade:<famille>:<n>:<son> » : une note de qualite ; sinon un son tel quel.
    const m = /^grade:(\w+):([1-5]):(.*)$/.exec(String(name));
    const song = SONGS[m ? m[3] : name] || SONGS.chime;
    (m ? variant(song, m[1], Number(m[2])) : song).forEach(([f, t, d, w, g, gl]) => beep(f, t, d, w, g, gl));
    setTimeout(() => { try { ctx.close(); } catch (_) { /* ignore */ } }, 2000);
    return true;
  } catch (_) { return false; }
}
