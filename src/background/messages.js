/**
 * Messages privés Roblox : une notification bureau par message reçu.
 *
 * Roblox ne prévient que sur sa page (pastille du chat). À chaque vérification, RoNote lit la liste
 * des conversations (une requête, celle du panneau Chat) et notifie chaque conversation dont le
 * dernier message est non lu, venu de l'autre, et pas encore notifié. On retient le dernier message
 * de chaque conversation (clé `chatSeen`) : le premier passage, ou un autre compte, ne fait que
 * prendre la photo, sans rien notifier. Rien ne quitte le navigateur.
 */
import { B, safe } from '../common/shim.js';
import * as api from '../common/api.js';
import { inQuietHours } from '../common/utils.js';
import { notifyMessage, playSoundsFor } from './notifier.js';

const KEY = 'chatSeen';

/** Les messages à notifier : non lus, pas de moi, différents du dernier vu dans leur conversation. */
export function unreadMessages(conversations, seen, myId) {
  const hits = [];
  for (const c of conversations || []) {
    const m = c?.preview_message || c?.messages?.[0];
    if (!c?.id || !m?.id || !(c.unread_message_count > 0) || m.is_deleted) continue;
    if (Number(m.sender_user_id) === Number(myId) || seen[c.id] === m.id) continue;
    const who = c.user_data?.[m.sender_user_id] || {};
    const name = who.combined_name || who.display_name || who.name || c.name || '';
    hits.push({
      convId: c.id,
      senderId: Number(m.sender_user_id),
      name: c.type === 'one_to_one' || !c.name ? name : `${name} · ${c.name}`,
      text: m.is_previewable === false ? '' : String(m.content || '').slice(0, 300),
      unread: c.unread_message_count
    });
  }
  return hits;
}

/** Le dernier message de chaque conversation listée, pour le passage suivant. */
export const lastIds = (conversations) => Object.fromEntries((conversations || [])
  .map(c => [c?.id, (c?.preview_message || c?.messages?.[0])?.id]).filter(([k, v]) => k && v));

export async function checkMessages(settings, myId) {
  if (!settings.notifyMessages || !myId) return;
  const convs = await api.getChatConversations();
  const { [KEY]: stored } = await B.storage.local.get(KEY);
  const primed = Number(stored?.me) === Number(myId);
  const hits = unreadMessages(convs, primed ? stored.ids || {} : {}, myId);
  const ids = lastIds(convs);
  // Écrit seulement si quelque chose a bougé : chaque écriture réveille les onglets Roblox (storage.onChanged), toutes les 30 s.
  if (!primed || JSON.stringify(ids) !== JSON.stringify(stored.ids || {})) await B.storage.local.set({ [KEY]: { me: Number(myId), ids } });
  if (!primed || !hits.length || !settings.desktopNotifications) return;
  const quiet = inQuietHours(settings.quietHours);
  if (quiet && !settings.quietHours.stillNotify) return;
  if (!quiet) safe(() => playSoundsFor([{ kind: 'message' }], settings));
  const max = Math.max(1, settings.maxNotificationsPerPoll || 5);
  for (const h of hits.slice(0, max)) {
    h.headshot = await safe(() => api.getUserHeadshot(h.senderId), null);
    await notifyMessage(h, settings);
  }
}
