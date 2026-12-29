# Publier RoNote pour Firefox (addons.mozilla.org)

Document de travail, sur le modèle de la [fiche Chrome](publication-web-store.md) :
consignes en français, **blocs à copier-coller en anglais**.
Retour au [README](../README.md).

---

## Pourquoi

Aujourd'hui, sous Firefox, RoNote s'installe comme **module temporaire** : il
disparaît à chaque fermeture du navigateur. Mozilla ne laisse une installation
permanente qu'aux extensions **signées**, et la signature est gratuite.

---

## 0. Déjà réglé dans le manifeste

Deux points de `src/manifest.firefox.json` conditionnent l'envoi. Ils sont faits :

| Clé | Valeur | Pourquoi |
|---|---|---|
| `gecko.id` | `ronote@cpu-alt.github.io` | Mozilla exige un identifiant au format adresse (ou GUID) et vérifie qu'il est unique à la première signature. Il **ne doit plus changer ensuite** : l'extension signée y est rattachée. Il reprend le domaine GitHub Pages du projet. |
| `gecko.data_collection_permissions` | `required: ["none"]`, `optional: ["personallyIdentifyingInfo", "websiteContent", "authenticationInfo"]` | Rien ne part sans accord ; la contribution Neuronal et le Premium envoient l'identité Roblox et les trades, « Continuer sur le serveur » les sessions Rolimon's et RoUtility. Demandé au moment d'activer (`dataConsent`, `common/shim.js`). |

La déclaration de collecte n'est prise en charge qu'à partir de **Firefox 140** ; les
versions plus anciennes l'ignorent : pour elles, l'écran de RoNote qui active l'option (coupée par
défaut) dit lui-même ce qui part, et `strict_min_version` reste à **128**.

---

## 1. Avant de commencer

| Étape | Détail |
|---|---|
| Compte | Un compte Mozilla, sur <https://addons.mozilla.org/developers/>, à créer toi-même |
| Paquet | `dist/ronote-firefox-vX.Y.Z.zip`, produit par `python tools/build.py` |
| Coût | Aucun |

---

## 2. Où l'extension sera distribuée

Mozilla pose la question dès le téléversement :

| Choix | Ce que ça donne |
|---|---|
| **On this site** | Fiche publique sur addons.mozilla.org, recherche comprise, mises à jour automatiques |
| **On your own** | Mozilla signe le fichier sans le lister ; tu le distribues toi-même (GitHub Releases). Installation permanente, mais **pas de mise à jour automatique** sans `update_url` dans le manifeste |

Même raisonnement que « Unlisted » sur Chrome : **On your own** limite l'exposition
tant que la question des conditions de Roblox n'est pas tranchée. **On this site**
est plus confortable pour les utilisateurs. À toi de choisir.

---

## 3. Questions du formulaire

**Does your add-on use code generators, minifiers, template engines or bundlers?**
→ **Yes** (depuis la toile React Flow du Mass send, déc. 2026). `tools/build.py` copie
toujours `src/` tel quel, mais `src/mass/flow/canvas.js` et `canvas.css` sont produits par
Vite à partir de `mass-canvas/` (React, React Flow, Tailwind), **sans minification**. Joindre
le zip des sources du dépôt (ou le lien GitHub) avec la commande :
`npm ci && npm run build:canvas` (Node 22) puis `python tools/build.py`.

**License** → **All Rights Reserved** (depuis le 29/12/2026 : code public mais plus sous MIT, voir `LICENSE` ; à changer à la main dans la fiche AMO)

**Privacy policy**

```
https://cpu-alt.github.io/RoNote/privacy.html
```

**Support site**

```
https://github.com/cpu-alt/RoNote/issues
```

**Homepage**

```
https://github.com/cpu-alt/RoNote
```

**Category** → *Alerts & Updates*

**Summary** (250 caractères max)

```
Reliable desktop alerts for your Roblox trades (inbound, completed, declined) with value analysis, sounds and filters.
```

**Description** → le bloc *Detailed description* de la
[fiche Chrome](publication-web-store.md#1-store-listing), à l'identique.

---

## 4. Notes pour le reviewer

Le texte est dans [notes-reviewer-firefox.txt](notes-reviewer-firefox.txt) : le workflow Release l'envoie à chaque
version, avec le zip des sources. **À tenir à jour** dès qu'une action, un domaine ou une donnée envoyée change.

---

## 5. Après la signature

- Ajouter le fichier `.xpi` signé à la Release GitHub de la version
- Remplacer, dans le README, la procédure « module temporaire » par l'installation
  depuis le fichier signé (ou le lien addons.mozilla.org)
- Chaque nouvelle version repasse par la signature : `version` doit rester identique
  dans `src/manifest.json`, `src/manifest.firefox.json` et `package.json`
