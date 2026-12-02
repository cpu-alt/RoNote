# Suggestions de trade (mis de côté le 2 déc. 2026)

Retiré avant toute publication (jamais sorti dans une version), gardé ici pour plus tard.
Ce dossier n'est ni construit ni testé : `tools/build.py` et `tools/check.py` ne lisent que `src/`.

## Ce que ça faisait

- Dans l'éditeur de trade (nouveau trade ou contre-offre), « Suggérer » composait un trade à partir
  des deux inventaires selon une configuration, puis « Autre » passait à la suivante (12 au plus).
- Trois configurations d'office (Équilibré 0–10 %, Upgrade, Downgrade) et jusqu'à 8 personnelles dans
  Réglages › Suggestions de trade : fourchette de gain, style, objets par côté, value minimum, projected ou non.
- « Écouler un projected » : un 2ᵉ type de configuration, qui compte le projected à son **prix réel**
  (le tien, sinon l'estimation Neuronal pour Elite, sinon une vraie value), jamais à son RAP gonflé.
- Un panneau ⚙ dans l'éditeur pour modifier la configuration sans ouvrir les réglages.

## Les fichiers

| Fichier | Où il allait |
|---|---|
| `suggest.js` | `src/common/suggest.js` : le calcul (configurations, combinaisons, prix réel) |
| `presets-ui.js` | `src/common/presets-ui.js` : les cartes de configuration (réglages et panneau ⚙) |
| `test-suggest.mjs` | `tools/test-suggest.mjs` : ses tests (ajouter `node tools/test-suggest.mjs` à `npm test`) |
| `integration.patch` | les branchements dans le reste du code (voir ci-dessous) |

`integration.patch` remet : l'éditeur (`popup/counter.js` : barre Suggérer/Autre/⚙, prix réel dans la
simulation), la section des réglages (`options.html/js/css`), les styles du popup, les réglages
`tradePresets`/`tradePreset` (`defaults.js`, `state.js`), le message `ronote:projected-mine` du service
worker, les textes FR/EN (`i18n.js`), le selftest et les aperçus.

## Le remettre

```sh
cp archive/suggestions-de-trade/suggest.js archive/suggestions-de-trade/presets-ui.js src/common/
cp archive/suggestions-de-trade/test-suggest.mjs tools/
git apply --ignore-whitespace --3way archive/suggestions-de-trade/integration.patch
python tools/check.py && npm test
```

Les fichiers du dépôt sont en CRLF, le patch en LF : d'où `--ignore-whitespace`. Si le code a trop bougé,
le patch échouera : la version complète et cohérente reste dans la branche git
`archive/suggestions-de-trade` (le commit `f377dce`), à comparer avec `git diff main archive/suggestions-de-trade -- src/popup/counter.js`.

Avant de le publier : l'ajouter au `CHANGELOG.md` et à `src/common/changelog.js`. Aucune donnée ne part
(tout se calcule dans le popup) ; seule l'estimation du prix réel passe par Neuronal, déjà couverte par
`PRIVACY.md` (Elite).
