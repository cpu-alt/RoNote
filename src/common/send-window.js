/**
 * LA LIMITE D'ENVOI DE ROBLOX (28 déc.) : 100 trades par fenêtre de 24 h. La fenêtre s'ouvre au premier trade envoyé
 * après la fin de la précédente, et le compte repart alors de zéro : elle ne glisse pas. Compter « les dernières 24 h »
 * additionnait deux fenêtres (105, 127 / 100). Les contre-offres ne comptent pas. Mesures : docs/technique.md.
 * `content/send-quota.js` (script classique, sans import) recopie `openWindow`.
 */
export const SEND_LIMIT = 100;
export const SEND_WINDOW_MS = 864e5;

/** Les heures d'envoi rangées par fenêtre. La première heure donnée doit être un début de fenêtre. */
function windows(times) {
  const out = [];
  for (const t of [...times].sort((a, b) => a - b)) {
    if (!out.length || t >= out.at(-1)[0] + SEND_WINDOW_MS) out.push([t]);
    else out.at(-1).push(t);
  }
  return out;
}

/** Les envois de la fenêtre ouverte ([0] : son début, tout revient 24 h après) ; vide si aucune ne l'est. 100 au plus :
 *  au-delà, c'est RoNote qui a mal situé un envoi, pas Roblox qui en a accepté un de trop. */
export function openWindow(times, now = Date.now()) {
  const last = windows(times || []).at(-1);
  return last && now < last[0] + SEND_WINDOW_MS ? last.slice(0, SEND_LIMIT) : [];
}

/** Ce qu'il faut garder de { id: heure } : la dernière fenêtre et celle d'avant, dont le début cale toute la suite. */
export function pruneSends(map) {
  const from = windows(Object.values(map)).at(-2)?.[0] || 0;
  return Object.fromEntries(Object.entries(map).filter(([, t]) => t >= from));
}

/**
 * Mes nouveaux trades retrouvés dans les listes de Roblox : { id: heure }. `mine` : les ids vus dans Outbound (la liste
 * Inactive ne dit pas qui a envoyé). Une contre-offre suit un trade reçu du même joueur, passé en « Countered » : chacun
 * de ceux-là retire mon envoi suivant à ce joueur.
 */
export function pastSends(rows, mine) {
  const out = {}, open = new Map();
  for (const t of [...rows].sort((a, b) => Date.parse(a.created) - Date.parse(b.created))) {
    const id = Number(t.id), pid = Number(t.user?.id) || 0, n = open.get(pid) || 0;
    if (!mine.has(id)) { if (t.status === 'Countered') open.set(pid, n + 1); }
    else if (n) open.set(pid, n - 1);
    else if (Date.parse(t.created)) out[id] = Date.parse(t.created);
  }
  return out;
}
