/**
 * ==========================================================================
 *  LE PRIX DE DÉPART DE CHAQUE COPIE (profit sur ma page Rolimon's, 24 déc.)
 * --------------------------------------------------------------------------
 *  Ce qu'un item valait le jour où je l'ai eu ne change plus jamais : chaque
 *  copie n'est donc cherchée qu'UNE fois, puis gardée (`profitBases`,
 *  { uaid: [depuis ms, value, rap, avant l'historique] }). Avant, une page
 *  Rolimon's de 1,7 Mo était relue par item, à 4 par minute : une heure pour
 *  250 items, et la plupart restaient sans rien.
 *
 *  1. Neuronal (POST /ext/v1/profit) les donne par paquets de 300 ;
 *  2. ce qu'il ne sait pas (plus vieux que ses relevés) vient de la page
 *     Rolimon's de l'item, à la demande, pour les cartes affichées.
 *  Une value inconnue vaut null : la page compte alors celle d'aujourd'hui.
 * ==========================================================================
 */
import { B } from '../common/shim.js';
import { NEURONAL } from '../common/defaults.js';
import { premiumHeaders, premiumRetry } from './premium.js';

const KEY = 'profitBases';
const BATCH = 300;                 // RNP_PROFIT_MAX côté Neuronal

let writing = Promise.resolve();   // une écriture à la fois : deux lectures en parallèle se perdaient
function update(fn) {
  const run = writing.then(async () => {
    const all = fn((await B.storage.local.get(KEY))[KEY] || {});
    await B.storage.local.set({ [KEY]: all });
    return all;
  });
  writing = run.catch(() => {});
  return run;
}

async function ask(copies, retried = false) {
  if (!await B.permissions?.contains({ origins: NEURONAL.origins }).catch(() => false)) return null;
  try {
    const res = await fetch(NEURONAL.api + 'profit', {
      method: 'POST', credentials: 'omit', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', 'X-RoNote': B.runtime.getManifest?.().version || '1', ...(await premiumHeaders()) },
      body: JSON.stringify({ copies: copies.map(c => [c.display, Math.floor(c.at / 1000)]) })
    });
    if (res.status === 401 && !retried) {
      const body = await res.json().catch(() => ({}));
      if (await premiumRetry(body.error)) return ask(copies, true);
    }
    const bases = res.ok ? (await res.json()).bases : null;
    return Array.isArray(bases) && bases.length === copies.length ? bases : null;
  } catch { return null; }
}

/** Les prix de départ connus de tout l'inventaire. `copies` : [{ uaid, display, at }]. Les copies parties sont oubliées. */
export async function profitBases(copies) {
  const all = await update(old => Object.fromEntries(copies.filter(c => old[c.uaid]?.[0] === c.at).map(c => [c.uaid, old[c.uaid]])));
  const missing = copies.filter(c => !all[c.uaid]);
  for (let i = 0; i < missing.length; i += BATCH) {
    const part = missing.slice(i, i + BATCH);
    const bases = await ask(part);
    if (!bases) break;             // hors ligne, refusé, limite : les cartes affichées passeront par Rolimon's
    const got = {};
    bases.forEach((b, k) => { if (b) got[part[k].uaid] = [part[k].at, b[0], b[1], 0]; });
    Object.assign(all, await update(old => ({ ...old, ...got })));
  }
  return all;
}

/** Le prix de départ d'une copie d'après l'historique { t, v, r } de sa page (avant le premier relevé : le premier). */
export function baseFrom(h, at) {
  let i = 0;
  while (i + 1 < h.t.length && h.t[i + 1] <= at) i++;
  // Aucune révision dans la page : la value n'a jamais bougé, ou l'item n'en a pas.
  return [at, h.v.some(Boolean) ? h.v[i] || 0 : null, h.r[i] || 0, at < h.t[0] ? h.t[0] : 0];
}

/** Les copies d'UN item que Neuronal ne connaît pas, d'après l'historique de sa page Rolimon's. */
export async function profitFromHistory(copies, history) {
  if (!history?.t?.length) return null;
  const got = Object.fromEntries(copies.map(c => [c.uaid, baseFrom(history, c.at)]));
  await update(old => ({ ...old, ...got }));
  return got;
}
