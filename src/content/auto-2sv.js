/**
 * ==========================================================================
 *  LE CODE 2FA AUTOMATIQUE SUR ROBLOX.COM
 * --------------------------------------------------------------------------
 *  Quand la fenêtre de vérification en deux étapes de Roblox s'ouvre (un champ
 *  de code à 6 chiffres dans une fenêtre qui parle de vérification), RoNote y
 *  met le code et la valide. Seulement si l'utilisateur a déverrouillé son
 *  code automatique (réglages, « Remplir le code tout seul ») : le service worker
 *  calcule le code (ronote:auto-2sv) et ne le rend que si la clé est ouverte
 *  et que le compte demande d'abord l'application d'authentification. Ce
 *  script ne voit jamais la clé, seulement le code du moment.
 *  Rien ne tourne tant que la clé est fermée : on regarde à l'ouverture de la
 *  page et quand elle reprend le focus (le popup vient peut-être de l'ouvrir).
 *  Un champ n'est rempli qu'une fois : si Roblox refuse, l'utilisateur tape.
 * ==========================================================================
 */
(() => {
  const B = globalThis.browser ?? globalThis.chrome;
  if (!B?.runtime?.sendMessage || window.top !== window || globalThis.__ronoteAuto2sv) return;
  globalThis.__ronoteAuto2sv = true;

  const WORDS = /two.?step|2.?step|2sv|deux étapes|2 étapes|zwei.?stufen|2.?stufen|verif|vérif|überprüf|authenticat|authentif|authentifiz/i;
  const done = new WeakSet();
  let obs = null, timer = 0;

  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  // Le champ du code : 6 caractères au plus (ou « code à usage unique »), dans une fenêtre qui parle de vérification.
  function findField() {
    for (const input of document.querySelectorAll('input[maxlength="6"], input[autocomplete="one-time-code"]')) {
      if (done.has(input) || input.disabled || input.readOnly || input.value || !visible(input)) continue;
      if (input.closest('[data-ronote], .ronote-host')) continue;
      const box = input.closest('[role="dialog"], .modal, .modal-dialog, [class*="modal" i], [class*="challenge" i], [class*="verification" i]');
      if (box && WORDS.test(box.textContent || '')) return { input, box };
    }
    return null;
  }

  // La valeur posée comme si on l'avait tapée : le site (React) ne voit sinon pas le changement.
  function type(input, code) {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    input.focus();
    set.call(input, code);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function fill() {
    const hit = findField();
    if (!hit) return;
    done.add(hit.input);
    let res = null;
    try { res = await B.runtime.sendMessage({ type: 'ronote:auto-2sv' }); } catch { return; }
    const code = String(res?.code || '');
    if (!/^\d{6}$/.test(code) || !hit.input.isConnected || hit.input.value) return;
    type(hit.input, code);
    // Roblox valide parfois tout seul au 6e chiffre ; sinon, son bouton de validation.
    setTimeout(() => {
      if (!hit.input.isConnected) return;
      const btn = [...hit.box.querySelectorAll('button')].find(b => !b.disabled && visible(b)
        && /verify|vérifier|valider|confirm|bestätigen|überprüfen|submit|continue|continuer|weiter/i.test(b.textContent || ''));
      btn?.click();
    }, 300);
  }

  function arm(on) {
    if (on && !obs) {
      obs = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(fill, 150); });
      obs.observe(document.documentElement, { childList: true, subtree: true });
      fill();
    } else if (!on && obs) { obs.disconnect(); obs = null; }
  }
  // focus et visibilitychange arrivent souvent ensemble : une question au service worker par retour sur l'onglet.
  // Trop tôt : la question est remise, pas perdue (déverrouillé dans le popup en moins de 5 s, le code ne venait jamais).
  let askedAt = 0, later = 0;
  const check = () => {
    clearTimeout(later);
    const left = 5000 - (Date.now() - askedAt);
    if (left > 0) { later = setTimeout(check, left); return; }
    askedAt = Date.now();
    B.runtime.sendMessage({ type: 'ronote:auto-2sv-armed' }).then(r => arm(!!r?.armed)).catch(() => arm(false));
  };
  check();
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
})();
