/**
 * ==========================================================================
 *  SURVOL FLUIDE
 * --------------------------------------------------------------------------
 *  Inspire de Fluid Functionalism : au lieu que chaque bouton s'allume dans
 *  son coin, une seule pastille par groupe glisse de l'un a l'autre sous le
 *  pointeur. On voit d'ou l'on vient et ou l'on va.
 *
 *  - Elle ne bouge qu'en `transform` : le compositeur s'en charge, rien
 *    n'est repeint pendant la glissade.
 *  - En entrant dans un groupe, elle apparait sur place (fondu) au lieu de
 *    traverser depuis sa derniere position ; dans un vide, elle s'efface.
 *  - Le clavier la deplace aussi (`:focus-visible`), comme la souris.
 *
 *  Les listes redessinees en `innerHTML` emportent leur pastille : elle est
 *  recreee au premier survol, dans le parent direct de l'element survole.
 * ==========================================================================
 */

/** Branche le survol fluide sur `root`, pour les elements qui repondent a `selector`. */
export function fluidHover(root, selector) {
  if (!root) return;
  const itemOf = (node) => {
    const el = node?.closest?.(selector);
    return el && root.contains(el) ? el : null;
  };

  root.addEventListener('pointerover', (e) => {
    const el = itemOf(e.target);
    if (el) light(el);
  });
  root.addEventListener('pointerout', (e) => {
    const el = itemOf(e.target);
    if (!el || el.contains(e.relatedTarget)) return;
    // Vers un voisin du meme groupe : `pointerover` va la faire glisser. L'eteindre
    // ici la ferait reapparaitre sur place au lieu de glisser.
    const next = itemOf(e.relatedTarget);
    if (next && next.parentElement === el.parentElement) return;
    off(el.parentElement);
  });
  root.addEventListener('focusin', (e) => {
    const el = itemOf(e.target);
    if (el && el.matches(':focus-visible')) light(el);
  });
  root.addEventListener('focusout', (e) => {
    const el = itemOf(e.target);
    if (el) off(el.parentElement);
  });
}

function pad(host) {
  let p = host.querySelector(':scope > .fh');
  if (!p) {
    p = document.createElement('span');
    p.className = 'fh';
    p.setAttribute('aria-hidden', 'true');
    host.prepend(p);
    host.classList.add('fh-host');
  }
  return p;
}

function light(el) {
  const p = pad(el.parentElement);
  const fresh = !p.classList.contains('on');
  // Premiere pose : pas de glissade depuis l'ancienne place, seulement le fondu.
  if (fresh) p.classList.add('snap');
  p.style.width = el.offsetWidth + 'px';
  p.style.height = el.offsetHeight + 'px';
  p.style.transform = `translate(${el.offsetLeft}px, ${el.offsetTop}px)`;
  p.style.borderRadius = getComputedStyle(el).borderRadius;
  if (fresh) {
    void p.offsetWidth;   // la position est posee avant de rendre la transition
    p.classList.remove('snap');
  }
  p.classList.add('on');
}

function off(host) {
  host?.querySelector(':scope > .fh')?.classList.remove('on');
}

/**
 * Met `root` à l'image de `html` en ne touchant qu'aux nœuds qui changent, au lieu d'un `innerHTML` :
 * les vignettes ne se rechargent pas, une liste qui défile reste où elle était, le champ en cours de
 * frappe garde le focus et son curseur. Comparaison par position, sans clé : fait pour des écrans
 * redessinés depuis le même gabarit (trade ads), pas pour des listes qu'on réordonne.
 */
export function morph(root, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  patch(root, tpl.content);
}

function patch(from, to) {
  const a = [...from.childNodes], b = [...to.childNodes];
  b.forEach((n, i) => {
    const o = a[i];
    if (!o) return from.appendChild(n);
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) return from.replaceChild(n, o);
    if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    if (o.isEqualNode(n)) return;
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
    for (const { name, value } of [...n.attributes]) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
    // L'attribut ne suffit plus une fois le champ touché : on recale la valeur, sauf sous les doigts.
    if ('checked' in o && o.checked !== n.checked) o.checked = n.checked;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(o.nodeName) && o.type !== 'file' && o !== document.activeElement && o.value !== n.value) o.value = n.value;
    patch(o, n);
  });
  for (let i = a.length - 1; i >= b.length; i--) a[i].remove();
}
