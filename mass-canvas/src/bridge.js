/**
 * Le lien avec mass.js : ses rappels (`h`) et ses libellés traduits. La toile ne connaît ni les
 * règles du scénario ni les textes : elle demande à mass.js (canConnect, connect…) et affiche.
 */
export const bridge = {
  h: {},
  labels: {},
  canConnect: () => true,
  /** Le genre d'une liaison d'après le rond d'où elle part : 'plus' (« Avec »), true (« Sinon »), false (la chaîne). */
  kindOf: (handle) => (String(handle || '').startsWith('plus') ? 'plus' : !!handle)
};
