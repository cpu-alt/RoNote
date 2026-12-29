# RoNote : alertes et values de trades pour Roblox

*[English](README.md)* · **Français**

[![Code public](https://img.shields.io/badge/licence-code%20public-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-2.22.0-brightgreen.svg)](CHANGELOG.md)
[![Tests](https://github.com/cpu-alt/RoNote/actions/workflows/tests.yml/badge.svg)](https://github.com/cpu-alt/RoNote/actions/workflows/tests.yml)

Extension de navigateur (Chrome / Edge / Brave / Opera / Firefox) qui te prévient sur
ton PC pour **tout ce qui bouge dans tes trades Roblox** : un trade qui arrive, un
trade complété, une **contre-offre**, un de tes envois **accepté / refusé / contré /
expiré**, ou un trade annulé par une **erreur Roblox** (« Rejected due to an error »).

Le point central : **zéro fausse alerte.** Le suivi ne se base ni sur le pseudo, ni
sur la position dans la liste, ni sur le nombre de trades : uniquement sur
l'**identifiant unique du trade**.

Et le chiffre qui compte, partout, c'est la **value** : pas le RAP.

---

## Ce que ça fait

- **Notifications bureau fiables**, avec un son différent par type d'événement
- **Analyse de valeur** de chaque trade : value, RAP, Robux comptés **nets** des 30 % de taxe
- **Écarts directement sur Roblox** : deux bandeaux compacts RAP / Value entre les offres, à la place du séparateur. Le RAP suit les totaux affichés par Roblox ; la Value utilise les cotes Rolimon’s des objets, avec repli sur leur RAP. Les Robux affichés sont inclus, sans taxer une seconde fois les montants déjà nets. Les titres « Items you gave / received » permettent la lecture même sans liens de profil. La barre reste en place quand on change de trade, et le RAP reste lisible si Rolimon’s est indisponible.
- **Détection des pièges** : objets *projected*, cotes spéculatives, visages et objets de bundle sans cote
- **Value sous les objets** : cote Rolimon’s actuelle sous chaque carte de trade, y compris dans Closed / Inactive. Un objet sans cote publiée affiche « : » ; le RAP natif reste intact.
- **Onglet Portefeuille** : la valeur de ton compte et sa courbe, puis chacun de tes collectibles avec sa cote, sa demande et sa tendance (recherche, tri, vue galerie, montants masquables)
- **Alerte de réévaluation** : prévenu quand Rolimon's révise la cote d'un objet que tu possèdes
- **Filtres** : seuil de valeur, joueurs ignorés, heures silencieuses
- **Français, anglais et allemand**, détectés automatiquement
- **Refuser ou annuler** un trade en deux clics volontaires, depuis le détail
- **Accepter** un trade reçu, en deux clics aussi (accepter transfère des objets et ne se défait pas)

**Contre-offre** directement dans le popup : les deux inventaires, un clic par objet,
des Robux de chaque côté, et l'écart simulé en direct avant d'envoyer (deux clics,
là aussi). RoNote ne crée jamais de trade de lui-même.

## Installation

### Depuis le Chrome Web Store (recommandé)

[**Installer RoNote**](https://chromewebstore.google.com/detail/ronote-%E2%80%94-roblox-trade-ale/kmgobllnnoiplbceklnaljekjeanfjnm) : Chrome, Edge, Brave et Opera. Les mises à jour
arrivent ensuite toutes seules : pas de mode développeur, pas d'avertissement au
démarrage.

> Le store peut avoir du retard sur ce dépôt : chaque version repasse par une
> revue de Google, donc le code le plus récent n'est parfois que dans les
> Releases ci-dessous.

### Depuis une Release

Pour Firefox, ou pour une version que le store n'a pas encore publiée. Aucun
outil à installer, ni Python ni Node.

1. Va sur la page [Releases](https://github.com/cpu-alt/RoNote/releases) et télécharge
   `ronote-chrome-vX.Y.Z.zip` (ou `ronote-firefox-…` pour Firefox).
2. **Dézippe le fichier** dans un dossier que tu ne supprimeras pas : le navigateur
   charge l'extension *depuis ce dossier*, il ne la copie pas ailleurs.
3. **Chrome / Edge / Brave / Opera** : va sur `chrome://extensions`, active le
   **Mode développeur** (en haut à droite), puis **Charger l'extension non
   empaquetée** et sélectionne le dossier dézippé.
4. **Firefox** (128 minimum) : va sur `about:debugging#/runtime/this-firefox`, puis
   **Charger un module temporaire** et sélectionne `manifest.json` dans le dossier
   dézippé.

> **Pourquoi le mode développeur ?** Chrome refuse d'installer une extension venue
> d'ailleurs que du store sans lui. Deux conséquences : un avertissement
> « Désactivez les extensions en mode développeur » à chaque démarrage (tu peux le
> fermer), et **pas de mise à jour automatique** : pour changer de version,
> retélécharge le zip et remplace le contenu du dossier. L'installation depuis le
> Web Store ci-dessus n'a ni l'un ni l'autre.
>
> Sous Firefox, un module temporaire **disparaît à la fermeture du navigateur**.
> C'est une limite de Mozilla pour les extensions non signées.

### Vérifier que ça marche

Connecte-toi sur `roblox.com`, puis ouvre le popup : tu dois voir
`Actif · vérifié il y a Xs` et ton pseudo. Le bouton **Tester** dans les réglages
envoie une notification de démonstration avec le son.

> Au tout premier démarrage, RoNote photographie silencieusement les trades déjà
> présents : **aucune notification pour l'existant**. Seuls les trades qui arrivent
> ensuite comptent.

## Vie privée

**Par défaut, rien te concernant ne va à l'auteur de RoNote.** Pas de compte, pas de
télémétrie : RoNote ne parle qu'à Roblox et à Rolimon's. Certaines options envoient des données
(Neuronal, trade ads, Discord) : elles sont coupées tant que tu ne les actives pas.

Détail complet : **[Politique de confidentialité](PRIVACY.fr.md)** · *[English](PRIVACY.md)*

## Construire depuis les sources

**Sans Node** (Python 3 suffit) :

```bash
python tools/check.py
```

```bash
python tools/build.py
```

Ça produit `dist/chrome/`, `dist/firefox/` et les `.zip` correspondants. Charge
ensuite `dist/chrome` comme décrit plus haut ; après un rebuild, le bouton
**Actualiser** (⟳) de `chrome://extensions` suffit.

**Avec Node**, les équivalents : `npm run check:node`, `npm run build:node`, `npm test`.
Les icônes se régénèrent avec `npm run icons`, uniquement si tu les modifies.

La toile du Mass send est le seul morceau qui se construit : ses sources React Flow sont
dans `mass-canvas/`, construites par `npm install && npm run build:canvas` dans
`src/mass/flow/` (committé, non minifié). Seulement si tu modifies `mass-canvas/`.

Procédure complète, dépannage inclus : **[Construire depuis les sources, en détail](docs/technique.md#construire-depuis-les-sources-en-détail)**.

### Tests

```bash
python tools/serve.py
```

Puis, dans un navigateur :

| | |
|---|---|
| <http://127.0.0.1:8777/tools/selftest.html> | les 98 tests |
| <http://127.0.0.1:8777/tools/preview/popup.html> | le vrai popup, branché sur un faux service worker |

Les jeux d'essai sont de **vraies réponses d'API**, pas des maquettes : c'est ce qui
permet de voir qu'un renommage de champ chez Roblox ou Rolimon's casse quelque chose.

## Aller plus loin

- **[Notes techniques](docs/technique.md)** : pourquoi le code est écrit comme il est :
  anti-doublon, interception réseau, résolution des vignettes, lecture des cotes
- **[Journal des versions](CHANGELOG.md)** : ce qui a changé, version par version
- **[Publier une version](docs/publication-auto.md)** : un tag, et GitHub construit les zips, crée la Release et publie sur les stores

## Contribuer

Les issues et les pull requests sont les bienvenues. Avant d'ouvrir une PR, fais
tourner `python tools/check.py` et les 98 tests du navigateur.

## Licence

[Code public, tous droits réservés](LICENSE) : le code est public pour que chacun puisse vérifier
ce que fait RoNote. On peut le lire et le construire pour soi. Le republier ou le reprendre dans
un autre produit demande notre accord. Les versions jusqu'à la 2.22.0 sont sorties sous licence MIT et le restent.

## Absence d'affiliation

RoNote est un projet indépendant, **ni affilié, ni approuvé, ni sponsorisé par Roblox
Corporation ni par Rolimon's**. « Roblox » est une marque de Roblox Corporation.
