/**
 * ==========================================================================
 *  LE CODE DE VÉRIFICATION EN DEUX ÉTAPES (accepter un trade)
 * --------------------------------------------------------------------------
 *  Roblox peut exiger la 2SV avant d'accepter : le service worker rend alors
 *  `{ twoStep: { key, media } }`. `askTwoStepCode` ouvre une petite fenêtre
 *  par-dessus le popup (le zoom du trade reste derrière), demande le code,
 *  le fait vérifier (`ronote:2sv`) et rend la réponse finale de l'action :
 *  `{ ok }`, une erreur, ou `{ cancelled: true }`.
 *  La contre-offre a son propre panneau, dans l'éditeur (counter.js), avec
 *  les mêmes styles (.tsv-*).
 * ==========================================================================
 */
import { send } from '../common/ui.js';
import { t } from '../common/i18n.js';
import { ic } from '../common/icons.js';
import { escapeHtml } from '../common/utils.js';
import { captureFocus, releaseFocus } from './overlay.js';
import { B } from '../common/shim.js';
import { vaultOf, unlock, codeNow, OPEN_PREFIX, VERIFIED_KEY } from '../common/totp.js';
import { pwField } from '../common/pwfield.js';

const TEXT = {
  authenticator: () => t("Entre le code à 6 chiffres de ton application d'authentification."),
  email: () => t('Roblox vient de t’envoyer un code par e-mail.'),
  sms: () => t('Roblox vient de t’envoyer un code par SMS.'),
  auto: () => t('Tape ton mot de passe RoNote : RoNote remplit ce code, et les suivants tant qu’il reste déverrouillé.'),
  mass: () => t('Tape ton mot de passe RoNote, une seule fois : RoNote remplit les codes jusqu’à la fin de l’envoi.')
};
/** La phrase au-dessus du champ, la même dans la petite fenêtre et dans l'éditeur de trade. */
export const tsvText = (auto, media, mass = false) => (auto ? (mass ? TEXT.mass : TEXT.auto) : TEXT[media] || TEXT.authenticator)();

/**
 * Le message d'un échec d'action. Après un code accepté (`codeOk`), il dit que le code n'y est pour rien
 * (12 déc., MYd : l'erreur arrivait juste après la saisie et passait pour un mauvais code).
 */
export const failText = (res, why = res?.error || '?') => (res?.status === 429
  // Roblox limite : le délai plutôt que son « Too many requests ». Rien ne repart tout seul, le geste peut déplacer des items.
  ? (res.retryAfter ? t('Roblox te limite : patiente {n} s, puis réessaie.', { n: Math.ceil(res.retryAfter) }) : t('Roblox te limite : patiente un instant, puis réessaie.'))
  : res?.codeOk ? t('Ton code est bon, mais Roblox refuse le trade : {why}', { why })
  : t('Échec : {why}', { why }));

/** Le code automatique est-il prêt pour ce défi ? (un coffre pour ce compte, et Roblox demande l'application d'authentification) */
export async function autoCodeReady({ media, userId } = {}) {
  return media === 'authenticator' && !!userId && !!(await vaultOf(userId).catch(() => null));
}

/** Le champ du défi : le code à 6 chiffres, ou le mot de passe RoNote en mode automatique. */
export const tsvInput = (auto, attrs = '') => auto
  ? pwField(`<input class="tsv-code tsv-pw" ${attrs} type="password" autocomplete="off" spellcheck="false"
      placeholder="${escapeHtml(t('Mot de passe RoNote'))}" aria-label="${escapeHtml(t('Mot de passe RoNote'))}">`)
  : `<input class="tsv-code" ${attrs} type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6"
      placeholder="000000" aria-label="${escapeHtml(t('Code de vérification'))}">`;

/**
 * Prévient quand la demande n'a plus besoin de l'utilisateur : la clé vient d'être déverrouillée ailleurs (cadenas,
 * réglages, Mass send), ou la vérification des trades vient de réussir dans une autre fenêtre. Rend l'arrêt de l'écoute.
 */
export function onAnswered(userId, fn) {
  const open = OPEN_PREFIX + Number(userId);
  const heard = (c, area) => { if (area === 'session' && ((c[open]?.newValue && !c[open].oldValue) || c[VERIFIED_KEY]?.newValue)) fn(); };
  B.storage?.onChanged?.addListener(heard);
  return () => B.storage?.onChanged?.removeListener?.(heard);
}

/** Ce qu'on envoie au service worker : le code tapé, `auto` quand le mot de passe a déverrouillé la clé (il répond
 *  lui-même), ou le code calculé ici si les réglages interdisent de la garder. Rend { code }, { auto } ou { err }. */
export async function tsvCode(auto, userId, value, mass = false) {
  if (!auto) {
    const code = value.replace(/\D/g, '');
    return code.length < 6 ? { err: t('Le code fait 6 chiffres.') } : { code };
  }
  if (!value) return { err: t('Tape ton mot de passe RoNote.') };
  const got = await unlock(userId, value, { mass }).catch(() => null);
  if (!got) return { err: t('Mot de passe incorrect.') };
  return got.open ? { auto: true } : { code: await codeNow(got.secret) };
}

export async function askTwoStepCode({ key, media, userId, autoFailed = false, mass = false }) {
  const canAuto = await autoCodeReady({ media, userId });
  return new Promise((resolve) => {
    let auto = canAuto;
    const wrap = document.createElement('div');
    wrap.className = 'tsv-modal';
    wrap.innerHTML = `<div class="tsv tsv-box" role="dialog" aria-modal="true" aria-label="${escapeHtml(t('Vérification en deux étapes'))}">
      <div class="tsv-head">${ic('lock')}<div><b>${t('Vérification en deux étapes')}</b>
        <span class="tsv-txt"></span></div></div>
      <div class="tsv-row"><span class="tsv-in"></span>
        <button class="tsv-ok" type="button">${t('Valider')}</button>
      </div>
      <div class="tsv-foot">
        <span class="tsv-err" role="alert"></span>
        ${canAuto ? '<button class="tsv-link" type="button" data-swap></button>' : ''}
        ${media === 'email' || media === 'sms' ? `<button class="tsv-link" type="button" data-resend>${t('Renvoyer le code')}</button>` : ''}
        <button class="tsv-link" type="button" data-cancel>${t('Annuler')}</button>
      </div></div>`;
    document.body.appendChild(wrap);
    const ok = wrap.querySelector('.tsv-ok'), err = wrap.querySelector('.tsv-err');
    let input = null;
    const draw = () => {
      wrap.querySelector('.tsv-txt').textContent = tsvText(auto, media, mass);
      wrap.querySelector('.tsv-in').outerHTML = `<span class="tsv-in">${tsvInput(auto)}</span>`;
      input = wrap.querySelector('.tsv-in input');
      const swap = wrap.querySelector('[data-swap]');
      if (swap) swap.textContent = auto ? t('Taper le code à la place') : t('Utiliser mon mot de passe RoNote');
      err.textContent = '';
    };
    draw();
    if (autoFailed) { auto = false; draw(); err.textContent = t('Le code automatique a été refusé par Roblox : vérifie que l’heure de ton PC est réglée sur automatique. Tape le code à la place.'); }
    let busy = false;
    // Code automatique refusé : le déverrouiller à nouveau n'y changerait rien, seule une vérification réussie ailleurs compte.
    const off = onAnswered(userId, () => { if (!autoFailed) submit(true); });
    const done = (res) => { off(); wrap.remove(); releaseFocus(wrap); resolve(res); };
    const setBusy = (on) => {
      busy = on;
      input.disabled = on; ok.disabled = on;
      ok.textContent = on ? t('Vérification…') : t('Valider');
      wrap.querySelectorAll('.tsv-link').forEach(b => { b.disabled = on; });
    };
    // `ready` : rien à taper, la clé vient d'être déverrouillée ailleurs.
    async function submit(ready = false) {
      if (busy) return;
      setBusy(true); err.textContent = '';
      const got = ready ? { auto: true } : await tsvCode(auto, userId, input.value, mass);
      if (got.err) { setBusy(false); err.textContent = got.err; input.select(); input.focus(); return; }
      if (auto) input.value = '';                 // le mot de passe ne reste pas dans la page
      const res = await send({ type: 'ronote:2sv', key, ...got }).catch((e) => ({ error: String(e?.message || e) }));
      setBusy(false);
      if (res?.locked) { input.focus(); return; }
      // Roblox veut encore un code pour ce trade : la même fenêtre continue, sur le nouveau défi.
      if (res?.twoStep?.key) { key = res.twoStep.key; draw(); input.focus(); return; }
      if (res?.badCode) {
        err.textContent = auto ? t("Roblox refuse le code : vérifie que l'heure de ton PC est juste, ou que la clé enregistrée est la bonne. Tape le code à la place.") : t('Code incorrect, réessaie.');
        input.select(); input.focus(); return;
      }
      if (res?.error === 'expired') { done({ error: t('La vérification a expiré : recommence.') }); return; }
      done(res);
    }
    wrap.addEventListener('input', (e) => {
      if (e.target !== input) return;
      err.textContent = '';
      if (auto) return;
      input.value = input.value.replace(/\D/g, '').slice(0, 6);
      if (input.value.length === 6) submit();
    });
    wrap.addEventListener('keydown', (e) => {
      // Échap ne remonte jamais : pendant la vérification, il fermait le zoom du trade derrière (et son message d'erreur).
      if (e.key === 'Escape') { e.stopPropagation(); if (!busy) done({ cancelled: true }); }
      if (e.key === 'Enter' && e.target === input) { e.preventDefault(); submit(); }
    });
    ok.addEventListener('click', () => submit());
    wrap.querySelector('[data-cancel]').addEventListener('click', () => !busy && done({ cancelled: true }));
    wrap.querySelector('[data-swap]')?.addEventListener('click', () => { if (!busy) { auto = !auto; draw(); input.focus(); } });
    wrap.querySelector('[data-resend]')?.addEventListener('click', async (e) => {
      const b = e.currentTarget;
      const res = await send({ type: 'ronote:2sv', key, resend: true }).catch(() => null);
      if (res?.ok) b.textContent = t('Code renvoyé'); else err.textContent = t('Impossible de renvoyer le code.');
    });
    // Un clic à côté ne ferme pas : on ne perd pas un code à moitié tapé. Tab reste dans la fenêtre.
    captureFocus(wrap, '.tsv-code');
  });
}
