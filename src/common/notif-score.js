/**
 * ==========================================================================
 *  CE QUE VAUT VRAIMENT UN TRADE, POUR UNE NOTIFICATION (12 déc.)
 * --------------------------------------------------------------------------
 *  Deux fausses joies que MYd a relevées :
 *   - un projected de l'autre côté : Rolimon's ne lui donne pas de value,
 *     RoNote le comptait à son RAP gonflé, et le trade sonnait « très bon » ;
 *   - un trade minuscule : +40 % sur 2 000, c'est +800, et le même son qu'un
 *     vrai gros gain.
 *  Ici, le jugement de la notification (titre, libellé, son, filtres) : un
 *  projected reçu sans value ne compte que `projectedKeep` % de son chiffre,
 *  et un gain sous `smallWin` est un « petit gain », au son neutre. L'analyse
 *  elle-même (popup, page Roblox) ne change pas. Module pur, testé.
 * ==========================================================================
 */
import { verdict } from './analysis.js';
import { gradeOf } from './tones.js';

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(Number(n)) ? Number(n) : hi));

/**
 * @param a         analyse d'un trade (analysis.js)
 * @param settings  projectedKeep (0–100), smallWin (value, 0 = aucun)
 * @returns null sans analyse ; sinon { get, give, delta, pct, cut, traps, trap, small, grade, verdict }
 */
export function tradeScore(a, settings = {}) {
  if (!a) return null;
  const keep = clamp(settings.projectedKeep ?? 50, 0, 100) / 100;
  const field = a.basisField || 'value';
  // Un projected reçu SANS value est compté à son RAP, gonflé par définition (en base value ou prudente, la value
  // d'un objet non coté EST son RAP) ; en base RAP, toujours. Avec une value Rolimon's, elle tient déjà compte du pump.
  const traps = (a.get?.items || []).filter(i => i.projected && !i.unknown && (a.basis === 'rap' || i.noValue));
  const cut = Math.round(traps.reduce((s, i) => s + (Number(i[field]) || 0) * (1 - keep), 0));
  const give = a.mainGive || 0;
  const get = (a.mainGet || 0) - cut;
  // Rien à corriger : les chiffres de l'analyse, tels quels.
  const delta = cut ? get - give : (a.deltaMain ?? (a.mainGet || 0) - give);
  const pct = !cut ? a.pctMain : give > 0 ? (delta / give) * 100 : (get > 0 ? 100 : 0);
  const judged = { ...a, pctMain: pct };
  // Annoncé gagnant, perdant ou à peine équilibré une fois le projected ramené à sa place.
  const trap = !a.incomplete && cut > 0 && a.pctMain >= 3 && pct < 3;
  const small = !a.incomplete && !trap && pct >= 3 && delta > 0 && settings.smallWin > 0 && delta < settings.smallWin;
  const grade = small ? Math.min(3, gradeOf(judged)) : gradeOf(judged);
  return {
    get, give, delta, pct, cut, trap, small, grade,
    traps: traps.map(i => i.name),
    verdict: trap ? { label: 'Piège projected', tone: 'loss', icon: '⚠️' }
      : small ? { label: 'Petit gain', tone: 'even', icon: '🟡' }
        : verdict(judged)
  };
}
