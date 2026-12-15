/**
 * Le code 2FA automatique : l'assistant, la dernière étape et la carte « activé ». Monté dans les
 * réglages (options.js) et dans la barre latérale d'activation (autocode-page.js), à côté de Roblox.
 */
import { B } from '../common/shim.js';
import { escapeHtml } from '../common/utils.js';
import { t, locale } from '../common/i18n.js';
import { ic } from '../common/icons.js';
import { $ } from '../common/ui.js';
import { parseSecret, seal, totp, secondsLeft, vaultOf, saveVault, dropVault, secretFromPassword, otpauthUrl, MIN_PASSWORD, VAULT_PREFIX,
  keepChoice, setKeepChoice, keepSlide, setKeepSlide, keepOpen, openUntil, lockAll, canKeepOpen, OPEN_PREFIX } from '../common/totp.js';
import { qrSvg } from '../common/qr.js';
import { pwField } from '../common/pwfield.js';
import { openSetupBeside, ROBLOX_SECURITY } from '../common/autocode-beside.js';

let st = () => null, beside = false, winId = null;
B.windows?.getCurrent?.().then(w => { winId = w.id; }, () => {});
/** `getState` rend l'état du service worker (userId, userLogin…) au moment du rendu ; `beside` : on est
 *  la barre latérale ouverte à côté de Roblox (autocode-page.js). */
export function mountAutoCode(getState, opts = {}) { st = getState; beside = !!opts.beside; }

/* ------------------------- code 2FA automatique -------------------------
   Le coffre (src/common/totp.js), un par compte Roblox. Trois vues :
   - l'assistant (pas de coffre) : 1 Roblox, 2 la clé, 3 le mot de passe, chaque étape cochée quand elle
     est bonne, la suivante déverrouillée ensuite ;
   - « Dernière étape », juste après l'activation : le QR pour le téléphone et le code à taper chez Roblox
     pour finir son activation (la clé reste en mémoire 15 min au plus, le temps de faire ces deux gestes) ;
   - activé : tester, réafficher le QR (mot de passe demandé), la synchro, retirer.
   Redessiné seulement si le compte, le coffre ou la vue changent (la page se redessine à chaque écriture du
   service worker : un formulaire à moitié rempli serait effacé). Un coffre qui arrive d'un autre PC par la
   synchro du navigateur s'affiche tout seul. */
let autoDrawn = '', autoSeq = 0, autoMsg = null;
let finishing = null;                            // { secret, until, synced, login } : l'écran « Dernière étape »
let liveTimer = null, phoneTimer = null;
const FINISH_MS = 15 * 60e3;
const fmtCode = (c) => `${c.slice(0, 3)} ${c.slice(3)}`;
const fmtKey = (s) => s.match(/.{1,4}/g).join(' ');
B.storage?.onChanged?.addListener((changes, area) => {
  if (Object.keys(changes).some(k => k.startsWith(VAULT_PREFIX))) renderAutoCode();
  if (area === 'session' && Object.keys(changes).some(k => k.startsWith(OPEN_PREFIX))) paintOpen();
});

/* Copier un code d'un clic (« Tester », la dernière étape) : sans les espaces, prêt à coller chez Roblox. */
const copyBtn = (code) => `<button class="btn ac-copy" type="button" data-copy="${escapeHtml(code)}">${ic('copy')}<span>${t('Copier')}</span></button>`;
document.addEventListener('click', async (e) => {
  const b = e.target.closest?.('[data-copy]');
  if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copy.replace(/\s/g, '')); } catch { return; }
  b.classList.add('done');
  b.innerHTML = `${ic('check')}<span>${t('Copié')}</span>`;
  setTimeout(() => { if (b.isConnected) { b.classList.remove('done'); b.innerHTML = `${ic('copy')}<span>${t('Copier')}</span>`; } }, 1500);
});

/* « Remplir le code tout seul » : ouvert ou fermé en ce moment, avec de quoi le refermer. */
async function paintOpen() {
  const el = $('#ac-open'), pill = $('#ac-pill'), id = Number(st()?.userId) || 0;
  if ((!el && !pill) || !id) return;
  const until = await openUntil(id).catch(() => null);
  const hh = until ? new Date(until).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) : '';
  if (pill) {
    pill.dataset.open = until === null ? '' : '1';
    pill.innerHTML = until === null ? `${ic('lock')}${t('Verrouillé')}` : `<i class="dot"></i>${until ? t('Ouvert jusqu’à {h}', { h: hh }) : t('Ouvert')}`;
  }
  if (!el) return;
  el.dataset.open = until === null ? '' : '1';
  el.innerHTML = until === null
    ? `${ic('lock')}<span>${t('Verrouillé : tape ton mot de passe une fois (ici, ou quand Roblox demande le code) pour que RoNote remplisse ensuite le code tout seul.')}</span>`
    : `${ic('check')}<span>${until ? t('Déverrouillé jusqu’à {h} : RoNote remplit le code tout seul.', { h: hh })
      : t('Déverrouillé jusqu’à la fermeture du navigateur : RoNote remplit le code tout seul.')}</span>
      <button class="btn" type="button" id="ac-lock">${t('Verrouiller')}</button>`;
  $('#ac-lock')?.addEventListener('click', async () => { await lockAll(); paintOpen(); });
}

/* Le QR de la clé (le même lien otpauth:// que celui de Roblox), dessiné ici : la clé ne part nulle part. */
const qrBlock = (secret, login) => `<div class="ac-phone"><div class="qr">${qrSvg(otpauthUrl(secret, login), 168)}</div>
  <div class="txt"><small>${t('Dans l’application d’authentification de ton téléphone (Google Authenticator, Microsoft Authenticator, Authy…) : ajoute un compte, puis scanne ce QR code. Ou saisis la clé à la main :')}</small>
    <code class="key">${escapeHtml(fmtKey(secret))}</code>
    <small>${t('Ne montre ce QR à personne : il donne tes codes.')}</small></div></div>`;

function hidePhone() {
  clearInterval(phoneTimer);
  const box = $('#ac-phone');
  if (box) box.innerHTML = '';
}
/** Le QR, vue « activé » : après le mot de passe, 90 s au plus, retiré dès que la page passe derrière. */
function showPhone(secret, login) {
  const box = $('#ac-phone');
  if (!box) return;
  clearInterval(phoneTimer);
  let left = 90;
  box.innerHTML = `${qrBlock(secret, login)}<div class="ac-foot"><small id="ac-phone-left"></small>
    <button class="btn" type="button" id="ac-phone-close">${t('Masquer le QR')}</button></div>`;
  const tick = () => {
    if (!box.isConnected || left <= 0) return hidePhone();
    const el = $('#ac-phone-left');
    if (el) el.textContent = t('Se masque dans {s} s.', { s: left });
    left--;
  };
  tick();
  phoneTimer = setInterval(tick, 1000);
  $('#ac-phone-close').addEventListener('click', hidePhone);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  hidePhone();
  // « Dernière étape » : le QR se replie (on part sur Roblox taper le code), le code du moment reste.
  const qr = $('#ac-qr');
  if (qr && finishing) qr.innerHTML = `<button class="btn" type="button" id="ac-qr-again">${t('Réafficher le QR')}</button>`;
});

document.addEventListener('click', (e) => {
  if (e.target.closest?.('#ac-qr-again') && finishing) $('#ac-qr').innerHTML = qrBlock(finishing.secret, finishing.login);
});

const step = (n, state, title, body) => `<li class="ac-step ${state}"><span class="n">${state === 'done' ? ic('check') : n}</span>
  <div class="bd"><b>${title}</b>${body}</div></li>`;

export async function renderAutoCode(msg) {
  const box = $('#autocode');
  if (!box) return;
  if (msg !== undefined) { autoMsg = msg; autoDrawn = ''; }
  const seq = ++autoSeq;
  const id = Number(st()?.userId) || 0;
  const v = id ? await vaultOf(id).catch(() => null) : null;
  if (seq !== autoSeq) return;                  // un rendu plus récent est parti
  if (finishing && (!v || Date.now() > finishing.until)) finishing = null;
  const view = !id ? 'login' : !v ? 'setup' : finishing ? 'finish' : 'on';
  const sig = `${id}|${v?.at || 0}|${v?.synced}|${view}`;
  if (sig === autoDrawn) return;
  autoDrawn = sig;
  clearInterval(liveTimer); hidePhone();
  const shown = autoMsg; autoMsg = null;
  const loginRaw = st()?.userLogin || st()?.userName || String(id);
  const login = escapeHtml(loginRaw);
  const out = `<small class="mute-msg${shown?.err ? ' err' : ''}" id="ac-msg">${shown?.html || ''}</small>`;
  const syncRow = (on) => `<label class="row switch ac-sync"><input type="checkbox" id="ac-sync" ${on ? 'checked' : ''}>
      <span><b>${t('Sur tous mes PC')}</b><small>${t('Le navigateur porte la clé, toujours chiffrée, à tes autres PC connectés au même compte Google, Microsoft ou Firefox (comme la synchro de ses extensions). Sur l’autre PC, tu tapes le même mot de passe RoNote. Décoché : ce PC seulement.')}</small></span></label>`;
  // La synchro du navigateur accepte l'écriture même coupée (Chrome sans compte) : on dit ce qu'on sait, pas plus.
  const where = (synced) => synced
    ? t('Confiée à la synchro de ton navigateur : elle arrive sur tes autres PC connectés au même compte, si la synchro des extensions y est active.')
    : t('Gardée sur ce PC seulement.');

  if (view === 'login') {
    box.innerHTML = `<p class="hint">${t('Connecte-toi à roblox.com pour l’activer.')}</p>`;
    return;
  }

  if (view === 'setup') {
    box.innerHTML = `<ol class="ac-steps">
      ${step(1, 'now', t('Ouvre la sécurité de ton compte Roblox'), `
        <small>${t('Active « Application d’authentification ». Déjà activée ? Désactive-la puis réactive-la : Roblox ne montre la clé qu’à l’activation (supprime ensuite l’ancienne entrée Roblox de ton téléphone, elle ne marchera plus).')}</small>
        <span class="ac-open-row">${beside ? '' : `<button class="btn pm-main" type="button" id="ac-beside">${ic('sidebar')}<span>${t('Ouvrir Roblox, l’assistant à côté')}</span></button>`}
        <a class="btn" href="${ROBLOX_SECURITY}" target="_blank" rel="noopener noreferrer">${beside ? t('Rouvrir Roblox') : t('Ouvrir Roblox')} ${ic('external')}</a></span>
        ${beside ? '' : `<small>${t('« À côté » : la page de Roblox s’ouvre, et cet assistant dans la barre latérale de RoNote, pour faire les deux en même temps.')}</small>`}`)}
      ${step(2, 'now', t('Copie la clé et colle-la ici'), `
        <small>${t('Sous le QR code, Roblox propose de la saisir à la main : ce sont ces lettres et ces chiffres. Garde la fenêtre de Roblox ouverte, on y revient à la fin.')}</small>
        <input type="text" id="ac-secret" autocomplete="off" spellcheck="false" placeholder="ABCD EFGH IJKL MNOP …">
        <small class="ac-state" id="ac-key-st"></small>`)}
      ${step(3, 'lock', t('Choisis ton mot de passe RoNote'), `
        <small>${t('Il verrouille ta clé : sans lui, elle est illisible, sur ce PC comme dans la synchro. C’est lui que tu taperas à la place du code quand Roblox le demandera. RoNote ne le garde nulle part : oublié, il faudra refaire l’activation.')}</small>
        <p class="ac-warn">${ic('alert')}<span>${t('N’utilise pas ton mot de passe Roblox, ni un mot de passe que tu as déjà ailleurs : si quelqu’un l’apprenait, il aurait à la fois ton compte et ta 2FA, et la 2FA ne servirait plus à rien.')}</span></p>
        <span class="ac-pw-pair">
          ${pwField(`<input type="password" id="ac-pw" autocomplete="new-password" spellcheck="false" placeholder="${escapeHtml(t('Mot de passe'))}" disabled>`)}
          ${pwField(`<input type="password" id="ac-pw2" autocomplete="new-password" spellcheck="false" placeholder="${escapeHtml(t('Confirmer'))}" disabled>`)}</span>
        <ul class="ac-rules">
          <li data-r="len">${t('{n} caractères au moins', { n: MIN_PASSWORD })}</li>
          <li data-r="mix">${t('6 caractères différents')}</li>
          <li data-r="same">${t('Les deux sont identiques')}</li></ul>
        ${syncRow(true)}`)}
      </ol>
      <div class="ac-foot">${out}<button class="btn pm-main" type="button" id="ac-save" disabled>${t('Activer pour @{n}', { n: login })}</button></div>`;

    const steps = box.querySelectorAll('.ac-step');
    const mark = (li, st, n) => {
      li.className = `ac-step ${st}`;
      li.querySelector('.n').innerHTML = st === 'done' ? ic('check') : String(n);
    };
    const check = () => {
      const raw = $('#ac-secret').value.trim(), secret = parseSecret(raw);
      const ks = $('#ac-key-st');
      ks.textContent = secret ? t('Clé reconnue.') : raw ? t('Clé illisible : les lettres (A à Z) et chiffres (2 à 7) que Roblox affiche sous le QR code.') : '';
      ks.dataset.tone = secret ? 'ok' : raw ? 'err' : '';
      mark(steps[1], secret ? 'done' : 'now', 2);
      if (secret) mark(steps[0], 'done', 1);      // la clé est là : Roblox a été fait
      const pw = $('#ac-pw').value, pw2 = $('#ac-pw2').value;
      const rules = { len: pw.length >= MIN_PASSWORD, mix: new Set(pw).size >= 6, same: !!pw && pw === pw2 };
      for (const [r, okRule] of Object.entries(rules)) box.querySelector(`[data-r="${r}"]`).classList.toggle('ok', okRule);
      const pwOk = rules.len && rules.mix && rules.same;
      $('#ac-pw').disabled = $('#ac-pw2').disabled = !secret;
      mark(steps[2], !secret ? 'lock' : pwOk ? 'done' : 'now', 3);
      $('#ac-save').disabled = !(secret && pwOk);
      return secret && pwOk ? secret : '';
    };
    box.querySelectorAll('#ac-secret, #ac-pw, #ac-pw2').forEach(i => i.addEventListener('input', check));
    box.querySelector('.ac-steps a.btn').addEventListener('click', () => mark(steps[0], 'done', 1));
    $('#ac-beside')?.addEventListener('click', () => { openSetupBeside(winId); mark(steps[0], 'done', 1); });
    $('#ac-pw2').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !$('#ac-save').disabled) $('#ac-save').click(); });
    $('#ac-save').addEventListener('click', async () => {
      const secret = check();
      if (!secret) return;
      const btn = $('#ac-save');
      btn.disabled = true;
      try {
        const synced = await saveVault(id, loginRaw, await seal(secret, $('#ac-pw').value), $('#ac-sync').checked);
        await keepOpen(id, secret);
        // La clé vient d'être tapée : le QR et le code pour Roblox sans redemander le mot de passe, 15 min au plus.
        finishing = { secret, until: Date.now() + FINISH_MS, synced, login: loginRaw };
        renderAutoCode({ html: '' });
      } catch { btn.disabled = false; $('#ac-msg').textContent = t('Enregistrement impossible : réessaie.'); $('#ac-msg').classList.add('err'); }
    });
    return;
  }

  if (view === 'finish') {
    const { secret } = finishing;
    box.innerHTML = `<div class="ac-on"><span class="ac-badge">${ic('check')}</span><div><b>${t('Activé pour @{n}', { n: login })}</b>
        <small>${where(finishing.synced ?? v.synced)}</small></div></div>
      <ol class="ac-steps">
      ${step(4, 'now', t('Mets la clé sur ton téléphone'), `
        <small>${t('Conseillé : ton téléphone reste ta sauvegarde si tu perds ce PC. Déjà fait avec le QR de Roblox ? Passe à la suite.')}</small>
        <div id="ac-qr">${qrBlock(secret, loginRaw)}</div>`)}
      ${step(5, 'now', t('Termine l’activation chez Roblox'), `
        <small>${t('Retourne sur la fenêtre de Roblox : elle demande un code pour confirmer. Tape celui-ci :')}</small>
        <div class="ac-live"><b class="code" id="ac-live"></b><small id="ac-live-left"></small>${copyBtn('')}</div>`)}
      ${step(6, 'now', t('Garde les codes de secours de Roblox'), `
        <small>${t('Roblox te les donne à la fin : note-les sur papier ou dans un gestionnaire de mots de passe, pas dans RoNote. Ils servent si tu perds ton téléphone et ce PC.')}</small>`)}
      </ol>
      <div class="ac-foot">${out}<button class="btn pm-main" type="button" id="ac-finish">${t('C’est fait')}</button></div>`;
    let shownStep = -1;
    const live = async () => {
      if (!box.isConnected || !finishing) return clearInterval(liveTimer);
      if (Date.now() > finishing.until) { finishing = null; return renderAutoCode({ html: '' }); }
      const stepNow = Math.floor(Date.now() / 30000);
      if (stepNow !== shownStep) {
        shownStep = stepNow;
        const c = await totp(secret), el = $('#ac-live'), cp = box.querySelector('.ac-live [data-copy]');
        if (el) el.textContent = fmtCode(c);
        if (cp) cp.dataset.copy = c;
      }
      const el = $('#ac-live-left');
      if (el) el.textContent = t('encore {s} s', { s: secondsLeft() });
    };
    live();
    liveTimer = setInterval(live, 1000);
    $('#ac-finish').addEventListener('click', () => {
      finishing = null;
      renderAutoCode({ html: t('Tout est prêt. Quand Roblox demandera le code dans RoNote, tape ton mot de passe RoNote.') });
    });
    return;
  }

  // view === 'on' : la carte (état, mot de passe, résultat), puis les réglages, puis Retirer à part.
  // Durées proposées pour « Reste déverrouillé », de la plus courte à la plus longue.
  const KEEPS = [['15m', t('15 min')], ['1h', t('1 heure')], ['4h', t('4 heures')], ['8h', t('8 heures')], ['session', t('Jusqu’à la fermeture')]];
  box.innerHTML = `<div class="ac-card">
      <div class="ac-on"><span class="ac-badge">${ic('check')}</span><div><b>${t('Activé pour @{n}', { n: login })}</b>
        <small>${ic(v.synced ? 'refresh' : 'lock')}${v.synced ? t('Clé chiffrée sur tous tes PC') : t('Clé chiffrée sur ce PC seulement')}</small></div>
        <span class="ac-state-pill" id="ac-pill"></span></div>
      <div class="ac-sec ac-unlock">
        <label for="ac-test-pw">${t('Mot de passe RoNote')}</label>
        <div class="ac-unlock-row">
          ${pwField(`<input type="password" id="ac-test-pw" autocomplete="off" spellcheck="false" placeholder="${escapeHtml(t('Ton mot de passe RoNote'))}">`)}
          <button class="btn" type="button" id="ac-test">${ic('eye')}<span>${t('Tester')}</span></button>
          <button class="btn" type="button" id="ac-phone-btn">${ic('grid')}<span>${t('Sur mon téléphone')}</span></button></div>
        <small class="ac-hint">${t('« Tester » affiche le code du moment, à comparer avec ton téléphone ; « Sur mon téléphone » réaffiche le QR code.')}</small>
        ${out}<div id="ac-phone"></div>
      </div>
      ${canKeepOpen() ? `<div class="ac-sec ac-auto-sec">
        <label class="row switch ac-keep"><input type="checkbox" id="ac-auto">
          <span><b>${t('Remplir le code tout seul')}</b>
          <small>${t('Tape ton mot de passe une fois : ensuite, RoNote remplit le code tout seul, dans RoNote et sur roblox.com. Pendant ce temps, la clé reste dans la mémoire du navigateur, jamais sur le disque.')}</small></span></label>
        <div class="ac-keep-opts" id="ac-keep-for" hidden>
          <div class="ac-opt"><span>${t('Se reverrouille après')}</span>
            <div class="seg" id="ac-keep">${KEEPS.map(([k, l]) => `<label><input type="radio" name="ac-keep" value="${k}"><span>${l}</span></label>`).join('')}</div></div>
          <label class="ac-opt ac-slide"><input type="checkbox" id="ac-slide">
            <span><b>${t('Prolonger à chaque code rempli')}</b><small>${t('La durée repart de zéro à chaque code : RoNote ne se reverrouille qu’après une vraie pause.')}</small></span></label>
          <div class="ac-open" id="ac-open"></div>
        </div></div>` : ''}</div>
    ${syncRow(v.synced)}
    <div class="row ac-danger"><span><b>${t('Retirer')}</b>
        <small>${t('Efface la clé de ce PC et de la synchro : RoNote redemandera le code de ton téléphone.')}</small></span>
      <button class="btn danger" type="button" id="ac-drop">${t('Retirer')}</button></div>`;
  const say = (html, err = false) => { const m = $('#ac-msg'); if (m) { m.innerHTML = html; m.classList.toggle('err', err); } };
  const failed = () => say(t('Enregistrement impossible : réessaie.'), true);
  const unlock = async (btn) => {
    const pw = $('#ac-test-pw');
    btn.disabled = true;
    const secret = await secretFromPassword(id, pw.value).catch(() => null);
    btn.disabled = false;
    pw.value = '';
    if (!secret) say(t('Mot de passe incorrect.'), true);
    else { await keepOpen(id, secret); paintOpen(); }
    return secret;
  };
  $('#ac-test').addEventListener('click', async (e) => {
    const secret = await unlock(e.currentTarget);
    if (!secret) return;
    hidePhone();
    const code = await totp(secret);
    say(`<span class="ac-live"><b class="code">${fmtCode(code)}</b><small>${t('encore {s} s', { s: secondsLeft() })} · ${t('le même que sur ton téléphone ?')}</small>${copyBtn(code)}</span>`);
  });
  $('#ac-phone-btn').addEventListener('click', async (e) => {
    const secret = await unlock(e.currentTarget);
    if (!secret) return;
    say('');
    showPhone(secret, loginRaw);
  });
  $('#ac-test-pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#ac-test').click(); });
  if ($('#ac-auto')) {
    // L'interrupteur = « off » ou une durée ; la durée choisie revient quand on le rallume.
    let last = 'session';
    const show = (v) => {
      const on = v !== 'off';
      if (on) last = v;
      $('#ac-auto').checked = on;
      $('#ac-keep-for').hidden = !on;
      for (const r of box.querySelectorAll('#ac-keep input')) r.checked = r.value === last;
      $('#ac-slide').disabled = last === 'session';
    };
    keepChoice().then(show);
    keepSlide().then(on => { $('#ac-slide').checked = on; });
    $('#ac-auto').addEventListener('change', async (e) => {
      const v = e.target.checked ? last : 'off';
      await setKeepChoice(v); show(v); paintOpen();
    });
    $('#ac-keep').addEventListener('change', async (e) => { await setKeepChoice(e.target.value); show(e.target.value); paintOpen(); });
    $('#ac-slide').addEventListener('change', (e) => setKeepSlide(e.target.checked));
  }
  paintOpen();
  // Retirer en deux clics : refaire la clé oblige à repasser par les réglages de Roblox.
  $('#ac-drop').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    if (!b.dataset.sure) {
      b.dataset.sure = '1'; b.textContent = t('Sûr ? Clique encore');
      setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = t('Retirer'); } }, 4000);
      return;
    }
    try { await dropVault(id); } catch { return failed(); }
    renderAutoCode({ html: t('Retiré de ce PC et de la synchro : RoNote redemande le code de ton téléphone.') });
  });
  // La case déplace le même coffre chiffré, sans redemander le mot de passe.
  $('#ac-sync').addEventListener('change', async (e) => {
    const on = e.target.checked;
    e.target.disabled = true;
    let synced;
    try { synced = await saveVault(id, v.name, v.box, on); } catch { e.target.disabled = false; e.target.checked = !on; return failed(); }
    // Décocher retire la clé de la synchro : les autres PC qui n'avaient qu'elle la perdent, on le dit.
    renderAutoCode({ html: on ? where(synced) : t('Retirée de la synchro : gardée sur ce PC seulement ; tes autres PC ne l’ont plus.'), err: on && !synced });
  });
}
