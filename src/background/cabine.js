/** Ce que la cabine d'essayage demande à Roblox, avec la session : lire (adresses connues seulement), dessiner à l'essai, enregistrer. */
import { fetchWithTimeout } from '../common/utils.js';

const READ = /^https:\/\/(?:users\.roblox\.com\/v1\/users\/authenticated$|economy\.roblox\.com\/v1\/user\/currency$|avatar\.roblox\.com\/(?:v1\/avatar-inventory|v4\/avatar)\?|thumbnails\.roblox\.com\/v1\/(?:assets|assets-thumbnail-3d|users\/avatar(?:-3d)?)\?|catalog\.roblox\.com\/v1\/search\/items\/details\?|assetdelivery\.roblox\.com\/v2\/assetId\/\d+$)/;
const JSON_TYPE = { Accept: 'application/json', 'Content-Type': 'application/json' };
let token = '';
async function post(url, body) {
  const go = () => fetchWithTimeout(url, { method: 'POST', credentials: 'include', headers: { ...JSON_TYPE, 'x-csrf-token': token }, body: JSON.stringify(body) });
  let r = await go();
  const fresh = r.headers.get('x-csrf-token');
  if (r.status === 403 && fresh && fresh !== token) { token = fresh; r = await go(); }
  return { status: r.status, json: await r.json().catch(() => null) };
}
/** Une liste d'items propre : des entiers, et la seule information que Roblox attend en plus (l'ordre des vêtements 3D). */
const assets = (list) => (Array.isArray(list) ? list : []).slice(0, 60).map(a => ({ id: Number(a?.id), ...(a?.meta ? { meta: a.meta } : {}) })).filter(a => Number.isSafeInteger(a.id) && a.id > 0);

export async function cabine(msg) {
  try {
    if (msg.op === 'get') {
      if (!READ.test(String(msg.url))) return { status: 0 };
      const r = await fetchWithTimeout(msg.url, { credentials: 'include', headers: { Accept: 'application/json' } });
      return { status: r.status, json: r.ok ? await r.json() : null };
    }
    if (msg.op === 'render') {
      const m = msg.model || {};
      return await post('https://avatar.roblox.com/v1/avatar/render', { thumbnailConfig: { thumbnailId: 1, thumbnailType: '3d', size: '420x420' },
        avatarDefinition: { assets: assets(msg.assets), bodyColors: m.bodyColors, scales: m.scales, playerAvatarType: { playerAvatarType: m.playerAvatarType } } });
    }
    if (msg.op === 'save') {
      const list = assets(msg.assets);
      return list.length ? await post('https://avatar.roblox.com/v2/avatar/set-wearing-assets', { assets: list }) : { status: 0 };   // jamais une tenue vide par accident
    }
  } catch { /* réseau : la page le dit */ }
  return { status: 0 };
}
