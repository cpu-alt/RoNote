/**
 * ==========================================================================
 *  LE CODE 2FA AUTOMATIQUE EN UN CLIC (bouton cadenas de l'en-tête)
 * --------------------------------------------------------------------------
 *  Sans passer par les réglages : une petite fenêtre par-dessus le popup.
 *  - pas encore activé : « Activer à côté de Roblox » (la page Sécurité de
 *    Roblox s'ouvre, l'assistant dans la barre latérale, common/autocode-beside.js) ;
 *  - verrouillé : le mot de passe RoNote, puis le code du moment ;
 *  - déverrouillé : le code du moment (Copier), Verrouiller.
 *  Le déverrouillage suit le choix des réglages (« Remplir le code tout seul ») :
 *  la clé n'est gardée ouverte que si ce choix le permet.
 * ==========================================================================
 */
import { B } from '../common/shim.js';
import { t } from '../common/i18n.js';
import { ic } from '../common/icons.js';
import { escapeHtml } from '../common/utils.js';
import { captureFocus, releaseFocus } from './overlay.js';
import { vaultOf, openSecret, secretFromPassword, keepOpen, lockAll, totp, secondsLeft, OPEN_PREFIX } from '../common/totp.js';
import { pwField } from '../common/pwfield.js';
import { openSetupBeside } from '../common/autocode-beside.js';

const fmtCode = (c) => `${c.slice(0, 3)} ${c.slice(3)}`;

/** Le cadenas de l'en-tête : allumé (point vert) quand la clé est ouverte. `getUserId` : le compte connecté. */
export function mountQuickCode(btn, { getUserId, getWindowId, inPanel }) {
  const paint = async () => {
    const id = Number(getUserId()) || 0;
    btn.hidden = !id;
    btn.classList.toggle('on', !!(id && await openSecret(id).catch(() => null)));
  };
  B.storage?.onChanged?.addListener((c, area) => { if (area === 'session' && Object.keys(c).some(k => k.startsWith(OPEN_PREFIX))) paint(); });
  btn.addEventListener('click', () => openQuick({ userId: Number(getUserId()) || 0, getWindowId, inPanel, done: paint }));
  return paint;
}

async function openQuick({ userId, getWindowId, inPanel, done }) {
  if (!userId) return;
  const vault = await vaultOf(userId).catch(() => null);
  let secret = vault ? await openSecret(userId).catch(() => null) : null;
  let kept = !!secret, timer = null;
  const wrap = document.createElement('div');
  wrap.className = 'tsv-modal';
  wrap.innerHTML = `<div class="tsv tsv-box qc" role="dialog" aria-modal="true" aria-label="${escapeHtml(t('Code 2FA automatique'))}"></div>`;
  document.body.appendChild(wrap);
  const box = wrap.firstElementChild;
  const close = () => { clearInterval(timer); wrap.remove(); releaseFocus(wrap); done(); };
  const head = (txt) => `<div class="tsv-head">${ic('lock')}<div><b>${t('Code 2FA automatique')}</b><span>${txt}</span></div></div>`;
  const foot = (extra = '') => `<div class="tsv-foot"><span class="tsv-err" role="alert"></span>${extra}
    <button class="tsv-link" type="button" data-settings>${t('Réglages')}</button>
    <button class="tsv-link" type="button" data-close>${t('Fermer')}</button></div>`;

  const draw = () => {
    clearInterval(timer);
    if (!vault) {
      box.innerHTML = head(t('Quand Roblox demande le code de ton application d’authentification, RoNote le remplit tout seul : plus besoin de sortir ton téléphone.'))
        + `<div class="tsv-row"><button class="tsv-ok qc-wide" type="button" data-beside>${ic('sidebar')} ${t('Activer à côté de Roblox')}</button></div>
        <small class="qc-note">${t('La page Sécurité de Roblox s’ouvre, et l’assistant de RoNote dans la barre latérale : tu fais les deux en même temps.')}</small>`
        + foot();
    } else if (!secret) {
      box.innerHTML = head(t('Tape ton mot de passe RoNote : RoNote affiche le code et le remplit ensuite tout seul.'))
        + `<div class="tsv-row">${pwField(`<input class="tsv-code tsv-pw" type="password" autocomplete="off" spellcheck="false"
            placeholder="${escapeHtml(t('Mot de passe RoNote'))}" aria-label="${escapeHtml(t('Mot de passe RoNote'))}">`)}
          <button class="tsv-ok" type="button" data-unlock>${t('Déverrouiller')}</button></div>` + foot();
    } else {
      box.innerHTML = head(kept ? t('Déverrouillé : RoNote remplit le code tout seul, dans RoNote et sur roblox.com.')
        : t('Le code du moment. « Remplir le code tout seul » est coupé dans les réglages : RoNote ne garde pas la clé ouverte.'))
        + `<div class="qc-live"><b class="qc-code" id="qc-code">… …</b><small id="qc-left"></small>
          <button class="tsv-ok" type="button" data-copy-code>${ic('copy')} ${t('Copier')}</button></div>`
        + foot(`<button class="tsv-link" type="button" data-lock>${t('Verrouiller')}</button>`);
      let shown = -1, code = '';
      const tick = async () => {
        if (!wrap.isConnected) return clearInterval(timer);
        const step = Math.floor(Date.now() / 30000);
        if (step !== shown) { shown = step; code = await totp(secret); box.querySelector('#qc-code').textContent = fmtCode(code); box.querySelector('[data-copy-code]').dataset.code = code; }
        box.querySelector('#qc-left').textContent = t('encore {s} s', { s: secondsLeft() });
      };
      tick();
      timer = setInterval(tick, 1000);
    }
    captureFocus(wrap, vault && !secret ? '.tsv-pw' : '.tsv-ok');
  };

  const err = (msg) => { const e = box.querySelector('.tsv-err'); if (e) e.textContent = msg; };
  async function unlock() {
    const input = box.querySelector('.tsv-pw'), btn = box.querySelector('[data-unlock]');
    if (!input.value) return err(t('Tape ton mot de passe RoNote.'));
    btn.disabled = input.disabled = true; btn.textContent = t('Vérification…');
    const got = await secretFromPassword(userId, input.value).catch(() => null);
    input.value = '';
    if (!got) { btn.disabled = input.disabled = false; btn.textContent = t('Déverrouiller'); err(t('Mot de passe incorrect.')); input.focus(); return; }
    await keepOpen(userId, got);
    kept = !!(await openSecret(userId).catch(() => null));
    secret = got;
    draw();
  }

  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-close]')) close();
    else if (b.matches('[data-settings]')) { B.tabs.create({ url: B.runtime.getURL('options/options.html#s-autocode') }); if (!inPanel) window.close(); }
    else if (b.matches('[data-beside]')) {
      const side = openSetupBeside(getWindowId());   // avant tout await : la barre latérale exige le geste
      close();
      if (!inPanel) { await side; window.close(); }
    } else if (b.matches('[data-unlock]')) unlock();
    else if (b.matches('[data-lock]')) { await lockAll(); secret = null; kept = false; draw(); }
    else if (b.matches('[data-copy-code]')) {
      try { await navigator.clipboard.writeText(b.dataset.code || ''); } catch { return; }
      b.innerHTML = `${ic('check')} ${t('Copié')}`;
      setTimeout(() => { if (b.isConnected) b.innerHTML = `${ic('copy')} ${t('Copier')}`; }, 1500);
    }
  });
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Enter' && e.target.matches?.('.tsv-pw')) { e.preventDefault(); unlock(); }
  });
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  draw();
}
