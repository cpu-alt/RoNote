/** La tenue de la cabine d'essayage : ce qui se porte ensemble. Des listes { id, type, meta?, name? }, jamais modifiées sur place. */
export const LIGHT = new Set([8, 42, 43, 44, 45, 46, 47]);          // accessoires rigides : posés ici, sans Roblox
export const ACC = new Set([...LIGHT, 41]);                         // cheveux compris : 10 au total chez Roblox
export const ACC_MAX = 10;
const LAYERED = new Set([64, 65, 66, 67, 68, 69, 70, 71, 72]);      // vêtements 3D : Roblox veut leur ordre de superposition
const BODY = new Set([17, 27, 28, 29, 30, 31, 79]);

/** La tenue avec `a` en plus. null : déjà dix accessoires. */
export function wear(list, a) {
  if (list.some(x => x.id === a.id)) return list;
  if (ACC.has(a.type)) return list.filter(x => ACC.has(x.type)).length >= ACC_MAX ? null : [...list, a];
  const rest = list.filter(x => x.type !== a.type);                 // un seul de chaque : un pantalon remplace l'autre
  if (!LAYERED.has(a.type)) return [...rest, a];
  return [...rest, { ...a, meta: { order: Math.max(0, ...rest.map(x => x.meta?.order || 0)) + 1, version: 1 } }];
}
const sign = (list) => JSON.stringify(list.map(a => [a.id, a.meta || 0]).sort((a, b) => a[0] - b[0]));
/** Ce que Roblox doit dessiner : tout, sauf les accessoires qu'on pose nous-mêmes. */
export const heavy = (list, stuck) => sign(list.filter(a => !LIGHT.has(a.type) || stuck.has(a.id)));
export const sameOutfit = (a, b) => sign(a) === sign(b);
/** Le corps seul : tant qu'il ne change pas, les points d'attache restent où ils sont. */
export const bodyKey = (list, m) => sign(list.filter(a => BODY.has(a.type))) + JSON.stringify([m.scales, m.playerAvatarType]);
export const forRoblox = (list) => list.map(a => ({ id: a.id, ...(a.meta ? { meta: a.meta } : {}) }));
