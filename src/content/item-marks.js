/**
 * ==========================================================================
 *  LES REPÈRES D'UN OBJET : DIAMANT « RARE » ET LUCKY CAT
 * --------------------------------------------------------------------------
 *  Un seul dessin pour la page des trades Roblox, le popup et l'aperçu des
 *  réglages. Script classique : la page Roblox n'accepte pas les imports
 *  d'une extension.
 *
 *    rare       Rolimon's classe l'objet « rare » (colonne `rare` du
 *               catalogue) : un petit diamant.
 *    Lucky Cat  un seul exemplaire (UAID) tiré au sort par Rolimon's toutes
 *               les 4 à 24 h ; qui le détient gagne un RoliBadge. Clé de
 *               stockage `luckyCat` : { uaid, assetId, serial, name, … }.
 * ==========================================================================
 */
(() => {
  if (globalThis.RoNoteMarks) return;

  const fr = (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('fr');

  const DIAMOND = `<svg viewBox="0 0 16 16" aria-hidden="true"><defs><linearGradient id="rn-gem" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#9ff0ff"/><stop offset=".55" stop-color="#5cc8ff"/><stop offset="1" stop-color="#a47bff"/></linearGradient></defs>
    <path d="M4.2 2h7.6l3.2 4.3L8 14.6 1 6.3z" fill="url(#rn-gem)" stroke="#e9fbff" stroke-width=".9" stroke-linejoin="round"/>
    <path d="M1 6.3h14M5.6 6.3 8 14.6l2.4-8.3M4.2 2l1.4 4.3L8 2l2.4 4.3L11.8 2" fill="none" stroke="#ffffff" stroke-opacity=".75" stroke-width=".8" stroke-linejoin="round"/></svg>`;

  // Un maneki-neko : la patte levée, le collier rouge et son grelot. Des aplats sans contour, lisibles à 14 px.
  const CAT = `<svg viewBox="0 0 24 24" aria-hidden="true"><g class="paw"><path d="M14.5 17.2c3.6-.4 5.2-2.6 5.2-6V7.6" fill="none" stroke="#f1d9b4" stroke-width="4.8" stroke-linecap="round"/><path d="M18.6 6.6v1.5M20.8 6.6v1.5" stroke="#ff9a94" stroke-width="1.1" stroke-linecap="round"/></g>
    <path d="M1.9 4.6c0-1.3 1.5-2 2.5-1.1l2.3 2q1.2-.4 2.7-.4t2.7.4l2.3-2c1-.9 2.5-.2 2.5 1.1v7.2c0 4-3.3 6.6-7.5 6.6s-7.5-2.6-7.5-6.6z" fill="#fff7ea"/>
    <path d="M3.5 5.9v2.7l2-1.6zM15.3 5.9v2.7l-2-1.6z" fill="#ff9a94" stroke="#ff9a94" stroke-width=".7" stroke-linejoin="round"/>
    <path d="M4.7 11.9q1.4-1.8 2.8 0M11.3 11.9q1.4-1.8 2.8 0" fill="none" stroke="#3b2210" stroke-width="1.5" stroke-linecap="round"/><path d="M8.6 13.8h1.6l-.8.9z" fill="#f2716c" stroke="#f2716c" stroke-width=".9" stroke-linejoin="round"/>
    <path d="M4.6 17.9q4.8 3 9.6 0" fill="none" stroke="#e23b3f" stroke-width="2.3" stroke-linecap="round"/><circle cx="9.4" cy="20.3" r="2.3" fill="#ffc83a"/><path d="M8.2 20.5h2.4" stroke="#8a5200" stroke-width=".9" stroke-linecap="round"/></svg>`;
  // Il salue quand on le survole.
  const WAVE = `.paw{transform-origin:66% 72%} @media (prefers-reduced-motion:no-preference){:is(.rn-lucky,.lucky,b):hover .paw{animation:rn-wave .9s ease-in-out}}
    @keyframes rn-wave{0%,50%,to{transform:none}25%,75%{transform:rotate(17deg)}}`;

  /** L'objet est-il l'exemplaire tiré ? Par son UAID, sinon par objet + numéro de série. */
  function isLucky(lucky, item) {
    if (!lucky?.uaid || !item) return false;
    const uaid = Number(item.uaid) || 0;
    if (uaid) return uaid === Number(lucky.uaid);
    const asset = Number(item.assetId) || 0;
    const serial = Number(String(item.serial ?? '').replace(/\D/g, '')) || 0;
    return !!asset && asset === Number(lucky.assetId) && !!serial && serial === Number(lucky.serial);
  }

  const rareTitle = () => (fr ? 'Objet rare selon Rolimon’s' : globalThis.RoNoteDE?.('Rare item according to Rolimon’s') ?? 'Rare item according to Rolimon’s');
  const luckyTitle = (lucky) => {
    const copy = lucky?.name ? `${lucky.name}${lucky.serial ? ' #' + lucky.serial : ''}` : '';
    return fr
      ? `Lucky Cat de Rolimon’s${copy ? ' : ' + copy : ''}. Cet exemplaire donne le RoliBadge Lucky Cat à qui le possède, jusqu’au prochain tirage.`
      : `Rolimon’s Lucky Cat${copy ? ': ' + copy : ''}. This copy gives the Lucky Cat RoliBadge to whoever holds it, until the next draw.`;
  };

  /** Petit repère en ligne, à la taille du texte (popup, listes). */
  const inline = {
    rare: () => `<i class="rn-mark rn-rare" title="${rareTitle()}">${DIAMOND}</i>`,
    lucky: (lucky) => `<i class="rn-mark rn-lucky" title="${luckyTitle(lucky).replace(/"/g, '&quot;')}">${CAT}</i>`
  };
  const INLINE_CSS = `
    .rn-mark{display:inline-grid;place-items:center;flex:none;vertical-align:-.15em;font-style:normal;line-height:0}
    .rn-mark svg{display:block}
    .rn-rare svg{width:1em;height:1em;filter:drop-shadow(0 0 3px rgba(110,210,255,.55))}
    .rn-lucky svg{width:1.25em;height:1.25em;filter:drop-shadow(0 0 .7px rgba(0,0,0,.7))}
    ${WAVE}`;

  /**
   * Les repères posés dans le coin d'une vignette, dans un shadow root.
   * @param {{rare?: boolean, lucky?: object|null}} marks
   */
  function fill(root, marks, px = 22) {
    const bits = [];
    if (marks.lucky) bits.push(`<span class="m lucky" title="${luckyTitle(marks.lucky).replace(/"/g, '&quot;')}">${CAT}</span>`);
    if (marks.rare) bits.push(`<span class="m rare" title="${rareTitle()}">${DIAMOND}</span>`);
    root.innerHTML = `<style>
      :host{all:initial}
      .s{display:flex;gap:4px;align-items:center}
      .m{box-sizing:border-box;width:${px}px;height:${px}px;border-radius:50%;display:grid;place-items:center;cursor:help;
        animation:pop .28s cubic-bezier(.3,1.6,.5,1) both}
      .m svg{width:${Math.round(px * 0.72)}px;height:${Math.round(px * 0.72)}px;display:block}
      .rare{background:rgba(12,18,40,.82);box-shadow:0 0 0 1.5px rgba(160,230,255,.85),0 0 ${Math.round(px * 0.5)}px rgba(92,200,255,.55),0 2px 6px rgba(0,0,0,.45)}
      .lucky{background:rgba(24,16,8,.86);box-shadow:0 0 0 1.5px #ffcf5a,0 0 ${Math.round(px * 0.5)}px rgba(255,190,60,.45),0 2px 6px rgba(0,0,0,.45)}
      .lucky svg{width:${Math.round(px * 0.8)}px;height:${Math.round(px * 0.8)}px}
      ${WAVE}
      @keyframes pop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}
      @media (prefers-reduced-motion:reduce){.m{animation:none}}
    </style><div class="s">${bits.join('')}</div>`;
  }

  globalThis.RoNoteMarks = { DIAMOND, CAT, isLucky, inline, INLINE_CSS, fill, rareTitle, luckyTitle };
})();
