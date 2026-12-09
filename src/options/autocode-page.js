/**
 * L'assistant du code 2FA automatique seul, dans la barre latérale (ou une petite fenêtre), ouvert à
 * côté de la page Sécurité de Roblox (common/autocode-beside.js) : le même que dans les réglages.
 */
import { fillIcons } from '../common/icons.js';
import { ask, applyLang, onStoredChange } from '../common/ui.js';
import { mountAutoCode, renderAutoCode } from './autocode.js';

let state = null;
mountAutoCode(() => state, { beside: true });

async function load() {
  const r = await ask({ type: 'ronote:get' }).catch(() => null);
  state = r?.state || null;
  applyLang(r?.settings?.lang);
  renderAutoCode();
}

fillIcons(document);
load();
onStoredChange(['state'], 300, load);
