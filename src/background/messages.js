/**
 * Messages privés Roblox : une notification bureau par message reçu.
 *
 * Roblox ne prévient que sur sa page (pastille du chat). À chaque vérification, RoNote lit la liste
 * des conversations (une requête, celle du panneau Chat) et notifie chaque conversation dont le
 * dernier message est non lu, venu de l'autre, et pas encore notifié. On retient le dernier message
 * de chaque conversation (clé `chatSeen`) : le premier passage, ou un autre compte, ne fait que
 * prendre la photo, sans rien notifier. Rien ne quitte le navigateur.
 *
 * La liste n'a que 30 conversations, et l'ordre bouge (une conversation d'ami remonte sans message) :
 * une vieille conversation non lue sort de la liste puis y revient. D'où deux gardes : la photo
 * s'ajoute à l'ancienne au lieu de la remplacer, et un message écrit avant que RoNote surveille
 * (`since`, posé une fois) n'est jamais notifié, quel que soit son retour dans la liste. Un message
 * reçu PC éteint, lui, l'est au rallumage. (Un ancien message non lu a notifié comme neuf, 7 déc.)
 */
import { B, safe } from '../common/shim.js';
import * as api from '../common/api.js';
import { inQuietHours, stableJson } from '../common/utils.js';
import { notifyMessage, playSoundsFor } from './notifier.js';

const KEY = 'chatSeen';
const SEEN_MAX = 500;

/** Les messages à notifier : non lus, pas de moi, différents du dernier vu dans leur conversation. */
export function unreadMessages(conversations, seen, myId, since = 0) {
  const hits = [];
  for (const c of conversations || []) {
    const m = c?.preview_message || c?.messages?.[0];
    if (!c?.id || !m?.id || !(c.unread_message_count > 0) || m.is_deleted) continue;
    if (Number(m.sender_user_id) === Number(myId) || seen[c.id] === m.id) continue;
    if (Date.parse(m.created_at) < since) continue;   // date illisible : NaN, on notifie comme avant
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

/** Le dernier message de chaque conversation listée, ajouté aux précédents (les plus récents en dernier). */
export function lastIds(conversations, prev = {}) {
  const ids = { ...prev };
  for (const c of conversations || []) {
    const id = (c?.preview_message || c?.messages?.[0])?.id;
    if (c?.id && id) { delete ids[c.id]; ids[c.id] = id; }
  }
  return Object.fromEntries(Object.entries(ids).slice(-SEEN_MAX));
}

export async function checkMessages(settings, myId) {
  if (!settings.notifyMessages || !myId) return;
  const convs = await api.getChatConversations();
  const { [KEY]: stored } = await B.storage.local.get(KEY);
  const primed = Number(stored?.me) === Number(myId);
  // Les installations d'avant `since` le reçoivent maintenant : leurs vieux non-lus ne sonneront jamais.
  const since = primed && stored.since > 0 ? stored.since : Date.now();
  const hits = unreadMessages(convs, primed ? stored.ids || {} : {}, myId, since);
  const ids = lastIds(convs, primed ? stored.ids : {});
  // Écrit seulement si quelque chose a bougé : chaque écriture réveille les onglets Roblox (storage.onChanged), toutes les 30 s.
  if (!primed || since !== stored.since || stableJson(ids) !== stableJson(stored.ids || {})) {
    await B.storage.local.set({ [KEY]: { me: Number(myId), since, ids } });
  }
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
