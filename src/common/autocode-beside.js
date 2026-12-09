/**
 * Activer le code 2FA automatique À CÔTÉ DE ROBLOX : la page Sécurité de Roblox s'ouvre dans un onglet
 * et l'assistant de RoNote dans la barre latérale, pour faire les deux en même temps (activer chez
 * Roblox, coller la clé, taper le code de confirmation) sans passer d'une page à l'autre.
 * La barre latérale garde sa page habituelle (popup.html?panel=1) : un drapeau de session lui dit
 * d'aller sur l'assistant (options/autocode.html), à l'ouverture ou tout de suite si elle était déjà là.
 * Sans barre latérale (Arc…), l'assistant s'ouvre dans une petite fenêtre.
 */
import { B } from './shim.js';

export const ROBLOX_SECURITY = 'https://www.roblox.com/my/account#!/security';
export const SETUP_PAGE = 'options/autocode.html';
export const SETUP_FLAG = 'autoCodeSetup';

const ownWindow = () => B.windows?.create?.({ url: B.runtime.getURL(SETUP_PAGE), type: 'popup', width: 460, height: 780 });

/**
 * À appeler dans le geste de l'utilisateur (clic) : la barre latérale ne s'ouvre qu'avant tout await.
 * `windowId` : la fenêtre où ouvrir la barre (Chrome). Rend une promesse : true si la barre s'est ouverte.
 */
export function openSetupBeside(windowId) {
  const s = B.storage?.session;
  let side = null;
  if (s) {
    s.set({ [SETUP_FLAG]: Date.now() }).catch(() => {});
    try {
      if (B.sidebarAction?.open) side = B.sidebarAction.open();
      else if (globalThis.chrome?.sidePanel?.open && windowId != null) side = chrome.sidePanel.open({ windowId });
    } catch { side = null; }
  }
  B.tabs.create({ url: ROBLOX_SECURITY, active: true, ...(windowId != null ? { windowId } : {}) });
  const noSide = () => { s?.remove(SETUP_FLAG).catch(() => {}); ownWindow(); return false; };
  return side ? Promise.resolve(side).then(() => true, noSide) : Promise.resolve(noSide());
}

/** La barre latérale : une activation vient d'être demandée (moins de 30 s) ? Le drapeau ne sert qu'une fois. */
export async function takeSetupFlag() {
  const s = B.storage?.session;
  if (!s) return false;
  const { [SETUP_FLAG]: at } = await s.get(SETUP_FLAG).catch(() => ({}));
  if (!at) return false;
  await s.remove(SETUP_FLAG).catch(() => {});
  return Date.now() - at < 30e3;
}
