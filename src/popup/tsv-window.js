/**
 * La fenêtre du code 2FA du mass send (16 déc., MYd) : Roblox demande la vérification en deux étapes et rien
 * n'y répond seul (pas de code automatique lié). Le service worker l'ouvre (massDeps().askCode) avec le défi
 * gardé ; le code validé, il renvoie le trade en attente et l'envoi reprend (background/mass.js twoStepDone).
 */
import { B } from '../common/shim.js';
import { t } from '../common/i18n.js';
import { applyLang } from '../common/ui.js';
import { askTwoStepCode, failText } from './twostep.js';

const q = new URLSearchParams(location.search);
const { settings } = await B.storage.local.get('settings');
applyLang(settings?.lang);
document.title = t('RoNote : code 2FA');

const res = await askTwoStepCode({ key: q.get('key') || '', media: q.get('media') || 'authenticator', userId: Number(q.get('uid')) || 0, autoFailed: q.get('af') === '1', mass: true });
if (res?.cancelled) window.close();
else {
  const box = document.createElement('div');
  box.className = 'tsv-done' + (res?.ok ? '' : ' bad');
  box.textContent = res?.resumed ? t('Code validé : le mass send reprend.') : res?.ok ? t('Trade envoyé : le mass send reprend.')
    : res?.codeOk ? `${failText(res)} ${t('Le mass send reprend.')}`
    : res?.error || failText(res);
  document.body.appendChild(box);
  if (res?.ok) setTimeout(() => window.close(), 1800);
}
