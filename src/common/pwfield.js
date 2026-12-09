/**
 * Un champ de mot de passe avec son œil : un clic montre ce qu'on tape, un autre le cache.
 * Le même partout (réglages, fenêtre du code 2FA du popup). Un seul écouteur pour toute la page :
 * les champs redessinés (la page des réglages, le panneau du popup) n'ont rien à rebrancher.
 */
import { ic } from './icons.js';
import { t } from './i18n.js';
import { escapeHtml } from './utils.js';

/** `input` : le HTML d'un <input type="password">. */
export function pwField(input) {
  const label = escapeHtml(t('Afficher le mot de passe'));
  return `<span class="pw-field">${input}<button type="button" class="pw-eye" data-pw-eye aria-pressed="false"
    aria-label="${label}" title="${label}">${ic('eye')}</button></span>`;
}

let wired = false;
export function wirePwEyes(doc = globalThis.document) {
  if (wired || !doc?.addEventListener) return;
  wired = true;
  // Le clic sur l'œil ne prend pas le focus : le curseur reste dans le champ, au même endroit.
  doc.addEventListener('mousedown', (e) => { if (e.target.closest?.('[data-pw-eye]')) e.preventDefault(); });
  doc.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-pw-eye]');
    const input = b?.parentElement?.querySelector('input');
    if (!input || input.disabled) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    const label = t(show ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    b.setAttribute('aria-pressed', String(show));
    b.setAttribute('aria-label', label);
    b.title = label;
    b.innerHTML = ic(show ? 'eye-off' : 'eye');
  });
}
wirePwEyes();
