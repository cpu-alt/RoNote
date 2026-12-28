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

  // Un brillant taillé : des facettes en aplats, cernées de nuit, lisibles sur n'importe quelle vignette.
  const DIAMOND = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 4.2h11.2l4.6 5.9L12 21.6 1.8 10.1z" fill="#0b2347" stroke="#0b2347" stroke-width="3" stroke-linejoin="round"/>
    <path d="M6.4 4.2 1.8 10.1h6.1z" fill="#6fdcff"/><path d="M6.4 4.2H12l-4.1 5.9z" fill="#c4f5ff"/><path d="m12 4.2 4.1 5.9H7.9z" fill="#f1fdff"/><path d="M12 4.2h5.6l-1.5 5.9z" fill="#a5ecff"/><path d="m17.6 4.2 4.6 5.9h-6.1z" fill="#41b9f5"/>
    <path d="M1.8 10.1h6.1L12 21.6z" fill="#2f9df0"/><path d="M7.9 10.1h8.2L12 21.6z" fill="#7fd8ff"/><path d="M16.1 10.1h6.1L12 21.6z" fill="#1a72cf"/>
    <path class="glint" d="M18.6.6q.5 3 3.5 3.5-3 .5-3.5 3.5-.5-3-3.5-3.5 3-.5 3.5-3.5z" fill="#fff" stroke="#0b2347" stroke-width=".7"/></svg>`;

  // Un maneki-neko : la patte levée, le collier rouge et son grelot. Des aplats sans contour, lisibles à 14 px.
  const CAT = `<svg viewBox="0 0 24 24" aria-hidden="true"><g class="paw"><path d="M14.5 17.2c3.6-.4 5.2-2.6 5.2-6V7.6" fill="none" stroke="#f1d9b4" stroke-width="4.8" stroke-linecap="round"/><path d="M18.6 6.6v1.5M20.8 6.6v1.5" stroke="#ff9a94" stroke-width="1.1" stroke-linecap="round"/></g>
    <path d="M1.9 4.6c0-1.3 1.5-2 2.5-1.1l2.3 2q1.2-.4 2.7-.4t2.7.4l2.3-2c1-.9 2.5-.2 2.5 1.1v7.2c0 4-3.3 6.6-7.5 6.6s-7.5-2.6-7.5-6.6z" fill="#fff7ea"/>
    <path d="M3.5 5.9v2.7l2-1.6zM15.3 5.9v2.7l-2-1.6z" fill="#ff9a94" stroke="#ff9a94" stroke-width=".7" stroke-linejoin="round"/>
    <path d="M4.7 11.9q1.4-1.8 2.8 0M11.3 11.9q1.4-1.8 2.8 0" fill="none" stroke="#3b2210" stroke-width="1.5" stroke-linecap="round"/><path d="M8.6 13.8h1.6l-.8.9z" fill="#f2716c" stroke="#f2716c" stroke-width=".9" stroke-linejoin="round"/>
    <path d="M4.6 17.9q4.8 3 9.6 0" fill="none" stroke="#e23b3f" stroke-width="2.3" stroke-linecap="round"/><circle cx="9.4" cy="20.3" r="2.3" fill="#ffc83a"/><path d="M8.2 20.5h2.4" stroke="#8a5200" stroke-width=".9" stroke-linecap="round"/></svg>`;
  // Au survol, le chat salue et le diamant scintille.
  const WAVE = `.paw{transform-origin:66% 72%} @media (prefers-reduced-motion:no-preference){:is(.rn-lucky,.lucky,b):hover .paw{animation:rn-wave .9s ease-in-out}}
    @keyframes rn-wave{0%,50%,to{transform:none}25%,75%{transform:rotate(17deg)}}
    .glint{transform-origin:18.6px 4.1px} @media (prefers-reduced-motion:no-preference){:is(.rn-rare,.rare,b):hover .glint{animation:rn-glint .7s ease-in-out}}
    @keyframes rn-glint{50%{transform:scale(1.7) rotate(45deg)}}`;

  /** L'objet est-il l'exemplaire tiré ? Par son UAID, sinon par objet + numéro de série. */
  function isLucky(lucky, item) {
    if (!lucky?.uaid || !item) return false;
    const uaid = Number(item.uaid) || 0;
    if (uaid) return uaid === Number(lucky.uaid);
    const asset = Number(item.assetId) || 0;
    const serial = Number(String(item.serial ?? '').replace(/\D/g, '')) || 0;
    return !!asset && asset === Number(lucky.assetId) && !!serial && serial === Number(lucky.serial);
  }

  /** Le numéro de série écrit sur une carte. Roblox le coupe en deux (« # » puis « 2128 ») : on lit le bloc qui les réunit. */
  function serialOf(card, skip = () => false) {
    for (const el of card.querySelectorAll('*')) {
      const m = /^\s*#\s*(\d[\d\s.,]*)$/.exec(el.textContent || '');
      if (m && !skip(el)) return m[1].replace(/\D/g, '');
    }
    return '';
  }

  const rareTitle = () => (fr ? 'Objet rare selon Rolimon’s' : globalThis.RoNoteDE?.('Rare item according to Rolimon’s') ?? 'Rare item according to Rolimon’s');
  const luckyTitle = (lucky) => {
    const copy = lucky?.name ? `${lucky.name}${lucky.serial ? ' #' + lucky.serial : ''}` : '';
    return fr
      ? `Lucky Cat de Rolimon’s${copy ? ' : ' + copy : ''}. Cet exemplaire donne le RoliBadge Lucky Cat à qui le possède, jusqu’au prochain tirage. Clique pour ouvrir sa page.`
      : `Rolimon’s Lucky Cat${copy ? ': ' + copy : ''}. This copy gives the Lucky Cat RoliBadge to whoever holds it, until the next draw. Click to open its page.`;
  };

  /** Le chat est un lien vers sa page Rolimon's. Il vit dans une carte ou une ligne cliquable : le clic s'arrête à lui. */
  function visit(e) {
    if (!e.target.closest?.('.rn-lucky,.lucky') || (e.type === 'keydown' && e.key !== 'Enter')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    window.open('https://www.rolimons.com/luckycat', '_blank', 'noopener');
  }
  const wired = new WeakSet();
  const wire = (root) => { if (wired.has(root)) return; wired.add(root); for (const type of ['click', 'keydown']) root.addEventListener(type, visit, true); };
  if (location.protocol?.endsWith('extension:')) wire(document);

  /** Petit repère en ligne, à la taille du texte (popup, listes). */
  const inline = {
    rare: () => `<i class="rn-mark rn-rare" title="${rareTitle()}">${DIAMOND}</i>`,
    lucky: (lucky) => `<i class="rn-mark rn-lucky" role="link" tabindex="0" title="${luckyTitle(lucky).replace(/"/g, '&quot;')}">${CAT}</i>`
  };
  const INLINE_CSS = `
    .rn-mark{display:inline-grid;place-items:center;flex:none;vertical-align:-.15em;font-style:normal;line-height:0}
    .rn-mark svg{display:block}
    .rn-rare svg{width:1em;height:1em;overflow:visible}
    .rn-lucky{cursor:var(--rn-hand, pointer)}
    .rn-lucky svg{width:1.25em;height:1.25em;filter:drop-shadow(0 0 .7px rgba(0,0,0,.7))}
    ${WAVE}`;

  /**
   * Les repères posés dans le coin d'une vignette, dans un shadow root.
   * @param {{rare?: boolean, lucky?: object|null}} marks
   */
  function fill(root, marks, px = 22) {
    wire(root);
    const bits = [];
    if (marks.lucky) bits.push(`<span class="m lucky" role="link" tabindex="0" title="${luckyTitle(marks.lucky).replace(/"/g, '&quot;')}">${CAT}</span>`);
    if (marks.rare) bits.push(`<span class="m rare" title="${rareTitle()}">${DIAMOND}</span>`);
    root.innerHTML = `<style>
      :host{all:initial}
      .s{display:flex;gap:4px;align-items:center}
      .m{box-sizing:border-box;width:${px}px;height:${px}px;border-radius:50%;display:grid;place-items:center;cursor:var(--rn-help, help);
        animation:pop .28s cubic-bezier(.3,1.6,.5,1) both}
      .m svg{width:${Math.round(px * 0.72)}px;height:${Math.round(px * 0.72)}px;display:block}
      .rare svg{width:${Math.round(px * 1.1)}px;height:${Math.round(px * 1.1)}px;overflow:visible}
      .lucky{cursor:var(--rn-hand, pointer);background:rgba(24,16,8,.86);box-shadow:0 0 0 1.5px #ffcf5a,0 0 ${Math.round(px * 0.5)}px rgba(255,190,60,.45),0 2px 6px rgba(0,0,0,.45)}
      .lucky svg{width:${Math.round(px * 0.8)}px;height:${Math.round(px * 0.8)}px}
      ${WAVE}
      @keyframes pop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}
      @media (prefers-reduced-motion:reduce){.m{animation:none}}
    </style><div class="s">${bits.join('')}</div>`;
  }

  globalThis.RoNoteMarks = { DIAMOND, CAT, isLucky, serialOf, inline, INLINE_CSS, fill, rareTitle, luckyTitle };
})();
