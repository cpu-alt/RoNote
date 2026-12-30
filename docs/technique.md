# RoNote : notes techniques

Pourquoi le code est écrit comme il est. Ces pages formaient la plus grande partie
du README ; elles sont ici pour rester lisibles sans noyer la page d'accueil du
dépôt.

Retour au [README](../README.md) · [Journal des versions](../CHANGELOG.md)

---

## Pourquoi il n'y a plus de fausses notifications

Le bug classique (« je refuse un trade, celui du dessous renotifie ») vient toujours
de la même erreur : comparer la **première ligne** de la liste, le **pseudo** de
l'expéditeur, ou le **nombre** de trades. Dès que la liste bouge, ces trois repères
mentent.

RoNote utilise l'API officielle `trades.roblox.com` et raisonne sur `trade.id`, un
entier **unique** et **immuable**. Il n'est en revanche **pas croissant** : Roblox
attribue ses identifiants sans ordre, et un trade reçu à 10 h peut porter un id plus
petit que celui de 9 h. Jusqu'à la 2.9.2, RoNote écartait tout id inférieur au plus
grand déjà vu : la plupart des nouveaux trades reçus passaient à la trappe sans un mot.

| Mécanisme | Rôle |
|---|---|
| `seen` | Ensemble borné (2000/flux) des ids déjà traités → un trade ne peut jamais alerter deux fois. |
| `newest` | Date de création la plus récente vue sur le flux → un ancien trade jamais vu qui remonte dans la liste (créé plus d'une heure avant) n'alerte pas, même si le cache est purgé. |
| `seededAt` | Photo initiale silencieuse de l'existant → pas de flot d'alertes au premier lancement. |
| `window` | Nombre de trades lus sur ce flux (2.19.3). Une page plus longue qu'avant (Completed : 25 → 100 en 2.19.0) fait apparaître des trades jamais lus : ceux au-delà de l'ancienne fenêtre sont enregistrés en silence. Absent = 25. |

Conséquences concrètes :

- Tu refuses un trade → celui du dessous a un id **déjà connu** → silence.
- Le même joueur t'envoie **2 trades** → 2 ids différents → **2 alertes**.
- Un nouveau trade porte un id **plus petit** que les précédents → alerte quand même.
- Un vieux trade se finalise **après** un plus récent → détecté quand même
  (les flux `Completed` / `Inactive` se fient à `seen` seul : la date de création
  d'un trade ne dit rien du moment où il se termine).

---

## Trades refusés par l'API : on lit la page

Certains trades contenant un **bundle** (visage DynamicHead, UGC limited) sont
refusés par l'API : `403` sur le détail, alors que la liste passe et que la page
Roblox les affiche parfaitement.

Puisque la page les affiche, l'information est dans le DOM. Le script
`content/scrape.js` lit donc le trade affiché et en extrait les **identifiants**
des objets depuis leurs liens (`/catalog/{assetId}`, `/bundles/{bundleId}`) : pas
leurs noms : deux objets peuvent porter des noms quasi identiques pour des cotes
très différentes (`Gucci … (1.0)` vaut 5 787, `(3.0)` vaut 3 113). Les cotes
viennent ensuite de Rolimon's, exactement comme pour les autres trades.

Le découpage en deux colonnes ne dépend ni de la langue ni des classes CSS. Il
s'appuie d'abord sur le **propriétaire** : une offre cite toujours son joueur,
donc chaque objet est rattaché au plus proche ancêtre qui cite un profil. Si la
page ne cite aucun profil, on retombe sur la seule **structure** : le plus haut
ancêtre qui ne contient pas tous les liens : mais uniquement si aucune des deux
colonnes obtenues ne cite deux propriétaires : ce cas-là, c'est le trade entier
pris pour une colonne et un inventaire pris pour l'autre. Si le découpage ne
donne pas exactement deux colonnes, la lecture s'abstient plutôt que de deviner.

Cette lecture est dans `content/tradedom.js`, dont `content/scrape.js` se sert en
repli : un seul lecteur de page, donc un seul total possible.

Ordre des replis, du plus fidèle au plus approximatif :
1. l'API (`v1` puis `v2`, avec jeton CSRF et relais par onglet) ;
2. la réponse réseau captée sur la page (`content/hook.js`) ;
3. le trade lu à l'écran (`content/scrape.js`), retrouvé par identifiant ou par
   `@pseudo` du partenaire.

---

## Trades refusés par l'API : interception réseau

Certains trades contenant un **bundle** (visage DynamicHead, UGC limited) sont
refusés par l'API : `403` sur le détail, alors que la liste passe et que la page
Roblox, elle, les affiche parfaitement.

Plutôt que de continuer à deviner l'endpoint et les en-têtes exacts du site,
RoNote **écoute les réponses de la page**. Un script de contenu (`content/hook.js`,
monde MAIN) observe les réponses de détail de trade que la page récupère
elle-même, et les transmet au service worker, qui les conserve (60 derniers).
Quand l'API refuse un trade, ce détail-là prend le relais.

C'est la source la plus fiable possible : c'est exactement ce que l'utilisateur
voit à l'écran. Le script n'intercepte **que** les réponses de détail de trade et
ne modifie rien.

Le même script récupère au passage le **jeton CSRF** de la page (balise `meta`
ou en-tête des requêtes qu'elle émet), ajouté ensuite à nos appels : Roblox
rejette certains GET sans jeton. Un jeton renvoyé par Roblox dans l'en-tête
`x-csrf-token` est capté et rejoué une fois.

Conséquence pratique : **ouvre le trade une fois sur roblox.com** et RoNote saura
l'évaluer, définitivement.

---

## En-têtes : requêtes indistinguables du site

Un `403` sur un `GET` authentifié, alors que la liste passe, pointe vers les
en-têtes : le service worker envoie un `Origin: chrome-extension://…` et pas de
`Referer`, ce que Roblox refuse sur certains endpoints.

RoNote réécrit donc `Origin` et `Referer` en `https://www.roblox.com` sur les
requêtes **émises par l'extension uniquement** (`tabIds: [-1]` = requêtes hors
onglet). Aucun onglet ouvert n'est nécessaire, et la permission
`declarativeNetRequestWithHostAccess` n'ajoute aucun avertissement : elle réutilise
les permissions de site déjà accordées.

> **Attention** : `tabIds` n'est accepté que pour les règles **de session**. Placée
> dans un `rules.json` statique, elle rend le manifeste entier incharcheable
> (« Rule with id 1 specifies a value for "tabIds" … only supported for
> session-scoped rules »). La règle est donc posée à l'exécution via
> `declarativeNetRequest.updateSessionRules()`, et reposée à chaque démarrage du
> service worker puisque les règles de session ne survivent pas au redémarrage du
> navigateur. `npm run check` refuse désormais cette clé dans un ruleset statique.

## Diagnostic d'un trade

Réglages → **Diagnostic d'un trade** : colle le numéro d'un trade, RoNote teste
v1 et v2, en direct et via un onglet Roblox, et affiche les statuts, la structure
reçue et le nombre d'objets reconnus. Un bouton **Copier** met le rapport dans le
presse-papier.

C'est la sortie de secours quand un trade refuse de s'évaluer : le rapport dit
exactement quelle étape échoue, sans avoir à deviner.

---

## Trades contenant un bundle : API v2

**C'est le bug qui faisait disparaître les aperçus.** Corrigé en v2.1.0.

`GET /v1/trades/{id}` répond **403** sur les trades qui contiennent un bundle
(visage DynamicHead, UGC limited) : `UserAssetResponse`, son seul type d'objet, ne
sait pas décrire un bundle. La liste, elle, passe : d'où des trades bien listés
mais impossibles à évaluer. Roblox expose une **v2** pour ces trades.

Les deux schémas (relevés sur la documentation officielle,
`trades.roblox.com/docs/json/v1` et `/v2`) :

```
v1  { id, user, created, expiration, status,
      offers: [ { user, robux, userAssets: [ { id, assetId, name,
                                               recentAveragePrice, serialNumber } ] } ] }

v2  { tradeId, status,
      participantAOffer / participantBOffer :
        { user, robux, items: [ { collectibleItemInstanceId,
                                  itemTarget: { itemType: "Asset"|"Bundle"|"Unknown",
                                                targetId: "160001924154932" },
                                  itemName, serialNumber,
                                  recentAveragePrice, assetStock, isOnHold } ] } }
```

Trois différences qui cassent tout si on les rate :

1. **L'identifiant de l'objet n'est pas à la racine.** Il est dans
   `itemTarget.targetId`, et son type est annoncé dans `itemTarget.itemType`.
   L'ancien normaliseur cherchait `assetId` / `bundleId` / `id` à la racine :
   aucun n'existe en v2, donc **tous** les objets du trade ressortaient avec un
   identifiant nul : pas de cote, pas de vignette, pour le trade **entier**. C'est
   exactement le symptôme « un visage dans le trade → plus aucun aperçu ».
2. **`id` en v1 est le `userAssetId`**, l'identifiant de l'exemplaire, jamais celui
   de l'objet. Le prendre comme repli produisait des vignettes cassées et des cotes
   fantaisistes. Il n'est plus jamais utilisé comme identifiant d'objet.
3. **La v2 ne renvoie ni date ni expiration.** RoNote les reprend de la liste des
   trades, déjà chargée, et les injecte dans le détail (`getTrade(id, hint)`).

`normalizeTradeDetail` ramène les deux formats à une structure unique et accepte
les variantes de nommage (`userAssets`/`items`, `user.id`/`user.userId`,
`robux`/`robuxAmount`, `id`/`tradeId`). On bascule sur v2 non seulement quand v1
échoue, mais aussi quand v1 répond avec **un trade vide** : un trade sans le moindre
objet ni Robux n'existe pas, c'est le signe que v1 a laissé tomber ce qu'il ne sait
pas décrire.

Si le format reçu n'est toujours pas reconnu, la carte affiche **les clés
réellement reçues** (`format inattendu : racine […] · … · objet […]`) au lieu d'une
carte vide : le normaliseur se corrige alors sans deviner.

---

## Diagnostic d'un trade non évalué

Quand le détail d'un trade ne peut pas être lu, la carte affiche la raison **en
clair** (pas dans une infobulle) et propose un bouton **Réessayer**. Le message est
étiqueté par étape : `détail du trade: HTTP 400`, `analyse: …`, pour savoir
immédiatement où ça casse.

Trois protections entourent cet appel :

- retry automatique sur `429` en respectant le `Retry-After` ;
- **relais par onglet** sur *n'importe quelle* erreur : la requête est rejouée
  depuis un onglet `roblox.com` ouvert, où elle est first-party et passe là où
  celle du service worker échoue ;
- vignettes et avatar rendus non bloquants : ils ne peuvent plus faire perdre une
  carte.

---

## Un trade ne disparaît jamais de la liste

Si le détail d'un trade ne peut pas être récupéré (429 Roblox, objet illisible,
trade modifié pendant la lecture), la carte est affichée en **mode dégradé** : partenaire, date, lien vers le trade, et la raison de l'échec : au lieu d'être
silencieusement omise. C'est un correctif de fond : auparavant un `catch` vide
faisait disparaître la ligne, et un trade absent est bien pire qu'un trade mal
évalué.

Le popup remonte aussi **25 trades** par onglet (au lieu de 12), chargés par lots
de 6 avec réaffichage entre chaque lot : la liste se remplit progressivement.
Les requêtes Roblox retentent une fois automatiquement sur un `429`.

---

## Visages, bundles et UGC limiteds

Roblox a converti les visages limités en **bundles** (`bundleType: DynamicHead`).
Un joueur qui possède *The Dog Whisperer* ne possède plus l'asset `34764447` : il
possède le bundle `160001924154932`, qui contient trois assets aux identifiants
inédits. L'ancien monde et le nouveau ne partagent aucun identifiant.

### Le pont, sans un seul appel réseau

Rolimon's publie deux catalogues, et l'écart entre les deux est précisément le pont
qu'il faut :

| | `assets` | `bundles` | ce qu'il contient |
|---|---:|---:|---|
| `items/v3/itemdetails` | 2 377 | 160 | la source moderne : **la seule qui cote les bundles** |
| `items/v1/itemdetails` | 2 486 | : | l'ancien monde, cote encore les visages sous leur **ancien** id |

Les **158 assets présents en v1 et absents de v3** sont, par construction, les
visages migrés. Et le bundle a gardé le nom de l'ancien visage, à la cote près :

```
v3.bundles[160001924154932] = ["The Dog Whisperer", "DW", 64766, 55000, …]
v1.items  [34764447]        = ["The Dog Whisperer", "DW", 64766, 55000, …]
```

RoNote rapproche donc les deux **par le nom**, en ne cherchant que parmi ces 158
assets : **158 bundles sur 160 trouvent leur ancien visage, zéro ambiguïté** (les
deux restants : *The Jade Catseye*, *Signature Kicks*, n'ont jamais été des
visages). Restreindre la recherche est ce qui évite le piège classique : *Zip It!*
existe en visage (`24126147`) **et** en chapeau (`100931472`) ; comme le chapeau est
toujours coté en v3, il ne peut pas être choisi par erreur.

Ce pont est calculé une fois par rafraîchissement du catalogue (15 min), en mémoire,
sans aucun appel supplémentaire. Il sert à trois endroits :

- **la cote** d'un visage dans un trade ;
- **la vignette** : l'image plate de l'ancien visage passe devant le rendu de tête
  du bundle : c'est celle que tout le monde reconnaît, et celle qu'affiche
  Rolimon's ;
- **le portefeuille** (voir *Onglet Portefeuille*).

### Résolution d'un objet, dans l'ordre

1. l'API annonce un **bundle** → fiche `bundles`, plus l'ancien visage s'il existe ;
2. l'API annonce un **asset coté** → fiche `assets` (et si c'est un visage migré,
   on bascule sur son bundle) ;
3. l'identifiant est en fait un bundle (cas `itemType: "Unknown"`) → on essaie la
   table des bundles avec le même identifiant ;
4. l'asset n'est que le **contenu** d'un bundle → `catalog.roblox.com/v1/assets/{id}/bundles`
   donne le bundle. Résultat mis en cache 30 jours (un asset ne change jamais de
   bundle), les absences comprises ;
5. toujours rien → RAP officiel via `economy/resale-data`, sinon `❔ sans cote`.

Depuis le 12 déc., un visage ou un bundle ne porte plus aucun repère (contour violet, pastille « N visages », filtre
« Visages », étiquette `🎭 visage`) : la détection est fiable, ils s'affichent comme n'importe quel item. Le pont, lui,
reste (`legacyAssetId`, `faceAssetId`) : c'est lui qui donne la cote, la vignette et le lien Rolimon's.

### La value prime

Exemple réel (trade #4166703397429939) :

| | RAP | Value |
|---|---:|---:|
| Donné : *Gucci Saint Francis Cloak* | 5 787 | 5 787 |
| Reçu : *Lord of the Buxeration* | 4 947 | **6 000** |

Au RAP c'est **−14,5 %** (une perte) ; à la value c'est **+213 (+3,7 %)**, un gain.
La base par défaut est la **value**, donc le verdict affiché est *Gain*. Le désaccord
avec le RAP n'est pas masqué pour autant : il apparaît en clair
(`⚖️ Value +3,7 % vs RAP −14,5 %`) et le trade n'est jamais supprimé par un filtre
dans ce cas.

Toute l'interface est construite autour de ce choix : la value est le seul chiffre
en grand et en couleur, le RAP est juste dessous, en gris, toujours visible.

---

## Lecture des cotes Rolimon's

Format d'une entrée : **et les deux versions n'ont pas le même nombre de colonnes** :

```
v1 (10) [nom, acronyme, rap, value, defaultValue, demand, trend, projected, hyped, rare]
v3  (9) [nom, acronyme, rap, value, defaultValue, demand, trend, projected,        rare]
```

v3 a laissé tomber `hyped`. `rare` est donc en position 9 chez v1 et 8 chez v3 : on
lit la **dernière** colonne, ce qui vaut pour les deux. Lire l'indice 9 en dur ferait
passer tous les objets rares pour des objets banals.

Une value à `-1` signifie « non cotée » et retombe sur le RAP : c'est le cas de la
majorité des objets. L'interface le dit (`Value 20 500 (RAP faute de cote)`), parce
que sur un objet **projected** le RAP est justement le chiffre qui a été gonflé.

> **Bug historique, corrigé en v1.2.1 : la table de valeurs était vide depuis le
> début.** Le code lisait `json.item_details` alors que l'API expose les objets sous
> `json.items` : chaque objet était évalué à son RAP, jamais à sa value.
>
> Trois garde-fous depuis : le parsing est une fonction pure (`parseItems`)
> **testée sur des réponses réelles de l'API** (`tools/fixtures/`) ; une table vide
> est traitée comme une **panne** et non comme un résultat ; et le nombre de cotes
> chargées est affiché en permanence dans la barre d'état du popup, donc une table
> morte se voit immédiatement.

---

## Onglet Portefeuille

Pensé comme une appli de portefeuille : le solde d'abord, sa courbe, puis ce qui le
compose.

| Bloc | Ce qu'il montre |
|---|---|
| **Solde** | Value du compte, RAP et nombre de collectibles, **superposables**. Deux courbes de même unité (value et RAP) partagent l'axe ; dès que le nombre d'objets s'y ajoute, chacune passe en variation depuis le début de la période : la seule façon honnête d'empiler des unités différentes. Survoler la courbe affiche le jour pointé ; 👁 masque les montants, jamais les pourcentages. |
| **Tuiles** | L'autre chiffre (RAP ou value), le rang Rolimon's, le nombre d'objets, et l'effet des réévaluations des 7 derniers jours sur tes objets. |
| **Répartition** | Le poids de tes 5 plus gros objets parmi ce que tu possèdes de coté. |
| **Mes collectibles** | Chaque objet avec vignette, quantité, cote, demande, tendance, et les marques rare ★ et projected ⚠. Recherche, tri, filtres, vue liste ou galerie ; un clic ouvre sa fiche, avec les liens Rolimon's et Roblox. |
| **Fiche d'un objet** | Sa courbe : value, RAP et meilleur prix, superposables, de 1 mois à tout l'historique, chaque révision de cote marquée d'un point. |

La liste repose sur l'inventaire compté par Rolimon's (`holdings`, le même que
l'alerte de réévaluation) : un visage possédé y figure une fois, sous son bundle.
Un objet que le catalogue public de Rolimon's ne cote pas est
seulement compté. Le service worker prépare la liste (`portfolioItems`, module pur,
testé sur un inventaire réel anonymisé) à chaque calcul du portefeuille : toutes les
10 minutes au plus, vignettes comprises : le popup n'appelle aucune API pour l'afficher.

**Chargement des listes.** Le contenu d'un trade ne change jamais : le service
worker garde son détail brut 7 jours avec sa fiche. Tant que la table des cotes et les
réglages de calcul (base, taxe sur les Robux) sont les mêmes, la fiche sert telle
quelle ; s'ils ont changé, l'analyse est refaite sur le détail gardé, sans redemander
le trade à Roblox. Le popup demande ses trades par lots de six, que le service worker
évalue trois par trois ; la liste affichée passe en premier, les deux autres se
préchargent derrière. Au réveil du service worker, la vérification et le popup se
partagent une seule lecture de la table des cotes. Enfin, un redessin de fond qui ne
changerait rien (même liste, mêmes cartes, même minute) est sauté.

Les préférences d'affichage (période, value ou RAP, montants masqués, vue, tri, filtre)
restent dans le popup (`localStorage`) : elles ne changent rien à la surveillance.

Les courbes sont lissées par une cubique **monotone** (Fritsch-Carlson) : elles passent par chaque relevé sans jamais le dépasser, si bien qu'une révision de cote reste une marche franche au lieu d'une vague qui inventerait un creux. Elles sont placées dans le temps réel, pas au rang du relevé. Les animations (entrée en cascade, tracé, compteur du solde) ne se jouent qu'à l'entrée dans l'onglet ou sur un choix de l'utilisateur, jamais au rafraîchissement de fond, et se coupent si le système demande moins d'animations.

L'historique d'un objet vient de sa page publique Rolimon's (`history_data` et `value_changes`), lue seulement à l'ouverture de sa fiche. La page pèse jusqu'à 1,7 Mo pour 11 000 relevés : RoNote n'en garde que le dernier relevé de chaque seau, 2 h sur 7 jours, 1 jour sur 3 mois, 3 jours sur un an, 14 jours au-delà, et le met en cache 6 heures, pour les 20 derniers objets ouverts.

### Les visages : Rolimon's est à jour

Quand Roblox a converti les visages en bundles DynamicHead, la valeur publiée par
Rolimon's est devenue fausse dans les deux sens : un visage échangé restait compté
chez son ancien propriétaire, un visage reçu n'était compté nulle part. De la v2.1 à
la v2.13, RoNote corrigeait ce total en comparant, visage par visage, ce que
Rolimon's comptait et les bundles réellement possédés
(`catalog.roblox.com/v1/users/{id}/bundles`).

**Depuis sa mise à jour de septembre 2026, Rolimon's compte les visages d'après les
bundles réellement possédés.** Vérifié sur des comptes réels avant de retirer la
correction : la valeur du profil est exactement la somme des objets comptés, et
chaque visage compté correspond à un bundle possédé (zéro fantôme, zéro absent).
RoNote prend donc la valeur de Rolimon's **telle quelle** depuis la v2.14 : la
recalculer soi-même sous-compterait de toute façon, Rolimon's valorisant en interne
des UGC limiteds absents de son catalogue public.

Un détail reste à gérer : `players/v1/playerassets` liste toujours un visage sous son
**ancien assetId** (34764447 pour The Dog Whisperer, pas le bundle
160001924154932). `holdingsOf` le rattache à son bundle grâce au pont de `roli.js`,
pour trois raisons : la table v3 cote le bundle, les révisions de cote sont publiées
sous sa clé, et c'est l'ancien asset qui fournit la vignette plate. La page d'un
bundle chez Rolimon's (`/bundle/{id}`) confirme d'ailleurs ce pont avec un champ
`migrated_from_asset_id`.

Coût réseau du portefeuille : **deux appels à Rolimon's** (profil et inventaire),
aucun à Roblox : contre jusqu'à dix avec la correction.

### Quand Rolimon's ne voit rien : l'inventaire Roblox du joueur (12 déc.)

MYd : « pour une nouvelle personne qui installe, le portfolio affiche N/A et il affiche pas direct ». Mesuré sur
l'API de Rolimon's : un compte qu'il n'a jamais scanné répond `value: null, last_scan: null` à la **première**
lecture de `playerinfo` (cette lecture lance seulement son scan ; la suivante porte les chiffres). RoNote prenait ce
`null` pour un relevé à 0, l'enregistrait, et ne redemandait rien avant 30 min. Les autres cas donnaient le même
écran : joueur introuvable (404), inventaire privé, scan à 0 datant d'avant les premiers limiteds.

- `buildPortfolio(id, cat, { own: true })` (le compte connecté seulement) : si le rapport de Rolimon's est `unseen`
  (pas de profil et aucun objet, jamais scanné, privé, ou value à 0), `fromOwnInventory` reconstruit les objets
  depuis `getTradableItems` (la liste de l'éditeur de trade, visages sous leur bundle) et les chiffre au catalogue,
  comme `fromInventory`. Le rapport porte `estimated` et `own` ; rien de coté → le rapport de Rolimon's reste.
  Coût : un appel Roblox par page de 100 objets, à la cadence du portefeuille (30 min), et seulement dans ces cas.
- Compte jamais scanné : nouvel essai dans 5 min (`PORTFOLIO_RETRY`) au lieu de 30, le scan étant lancé.
- Inventaire privé : le total calculé ici s'affiche, mais `state.portfolioPrivate` reste vrai et le total ne part
  pas vers Neuronal (`shareWithNeuronal` reçoit `portfolio: null`, comme avant).
- Popup : sans aucun relevé (installation toute fraîche), l'accueil et l'onglet Portefeuille demandent le calcul
  tout de suite (`ronote:portfolio`, une fois par ouverture) au lieu d'attendre la fin du premier passage ; le
  message lit l'identité lui-même si le premier passage ne l'a pas encore écrite. Un relevé à 0 sans objet coté
  affiche « Aucun limited coté pour l'instant » au lieu d'un solde à 0 et de tuiles « N/A ».
- Un objet que le catalogue ne cote pas (limited UGC, ou catalogue injoignable) est compté au RAP que Roblox donne
  dans l'inventaire (`recentAveragePrice`), marqué `noValue` comme tout objet sans value : aucune requête en plus.
- Joueur inconnu de Rolimon's **et** rien à chiffrer : `fromOwnInventory` rend un relevé à 0 (au lieu de `null`).
  Sans relevé enregistré, le popup redemandait le calcul à chaque ouverture ; il ne le lance d'ailleurs plus du
  tout si une tentative a déjà eu lieu (`state.portfolioAt`), le service worker réessayant à sa cadence.
- Page d'historique (`getPlayerHistory`, du HTML) injoignable : 5 min après le premier échec, puis le double à
  chaque échec de suite (`state.historyFails`), jusqu'au terme normal de 3 h. Elle était relue toutes les 5 min
  sans fin pour un joueur que Rolimon's ne connaît pas.

### Les indicateurs

| | |
|---|---|
| **Value du compte** | valeur Rolimon's + variation sur la période |
| **RAP** | RAP total + variation |
| **Rang** | classement Rolimon's |
| **Objets** | nombre de collectibles, + les visages possédés |

Plages identiques au site : **1s · 1m · 3m · 6m · 1a · Tout**. Courbe Value (bleu,
en aire) et RAP (vert).

La **courbe** reste celle que Rolimon's publie, telle quelle, prolongée jusqu'au
dernier relevé de RoNote : Rolimon's ne rescanne un compte que quelques fois par
jour, et sans ce dernier point la courbe retarderait sur le chiffre du haut.

### D'où vient l'historique

Rolimon's ne publie pas de série temporelle par API : `/players/v1/playerchart`
n'existe pas. En revanche, **la page du profil l'embarque** dans une variable
`chart_data` :

```
chart_data = { num_points: 799,
  nominal_scan_time: [...], value: [...], rap: [...], num_limiteds: [...] }
```

RoNote lit donc cette variable dans la page (cache 30 min) : c'est exactement la
donnée du graphique du site, sur toute son ancienneté, disponible dès la première
vérification : sans rien reconstruire.

Trois cadences distinctes, parce que les trois sources ne bougent pas au même
rythme : profil et inventaire **10 min**, historique **30 min**, catalogue **15 min**.
Reconstruire tout ça à chaque vérification (toutes les 30 s) serait une attaque en
règle sur les API de Rolimon's depuis ton IP. Le bouton **Recalculer maintenant**
force le tout.

---

## Les Robux d'un trade sont taxés

Roblox prélève **30 %** sur les Robux reçus dans un trade. Compter le montant brut
surévalue mécaniquement ce qu'on te propose : 5 000 R$ affichés, 3 500 R$ encaissés.

RoNote compte donc les Robux **reçus** au net et les Robux **donnés** au brut, signale
la ponction (`💸 −1 500 R$ de taxe`) et affiche le net à côté du montant. Décochable
par « Compter les Robux nets de taxe ».

---

## Se passer de Rolimon's

L'extension fonctionne **entièrement sans Rolimon's** : décoche « Utiliser les cotes
Rolimon's » dans les réglages et tout bascule sur le RAP, la donnée officielle de
Roblox. Dans ce mode, l'interface n'affiche plus qu'une seule colonne `RAP` (pas
deux fois le même chiffre), le sélecteur de base est grisé, et les repères qui
dépendent des cotes communautaires (spéculative, révisée, contradiction)
disparaissent. Les filtres, le suivi, les notifications et la détection des
contre-offres sont inchangés.

Ce que tu perds, sur de vraies cotes :

| Objet | RAP seul | avec value | écart |
|---|---:|---:|---:|
| `): Red Grind` (visage) | 723 674 | 4 000 000 | **+3 276 326** |
| `Pieface Jellyfreckles` (visage) | 170 494 | 125 000 | −45 494 |
| `The Classic ROBLOX Fedora` | 372 080 | 400 000 | +27 920 |

C'est exactement le problème des visages : sans les cotes, ils sont évalués à leur
RAP, très loin de ce à quoi ils s'échangent. D'où le réglage par défaut :
cotes activées, base « Value Rolimon's », avec les garde-fous décrits plus bas.

---

## La value n'est pas une vérité pour autant

La « value » n'est pas une donnée Roblox : c'est une cote **fixée par une
organisation communautaire**, révisée régulièrement, parfois de plusieurs dizaines
de pourcents d'un coup. Le RAP, lui, vient de Roblox : mais ne reflète que
l'historique des ventes. Aucun des deux ne suffit seul.

RoNote ne choisit donc pas « la » valeur :

**1. Trois bases, toujours calculées.** Value Rolimon's (le réglage par défaut,
parce que c'est le chiffre sur lequel se fait un trade), RAP Roblox, et une base
**prudente** (le plus bas des deux pour chaque objet). Tu choisis celle qui sert de
référence, mais **les deux chiffres restent affichés** sur chaque carte :

```
VOUS DONNEZ              VOUS RECEVEZ
45 000                   60 000
RAP 60k                  RAP 40k

  VALUE  +15 000  +33.3%          RAP −20k (−33.3%)
```

**2. Les contradictions sont signalées, pas arbitrées.** Quand la value dit
« gagnant » et le RAP dit « perdant » (ou l'inverse), la carte porte
`⚖️ Value +33.3 % vs RAP −33.3 %`. Le verdict reste celui de la base choisie : masquer un gain réel derrière un « incertain » serait plus trompeur que l'inverse : mais le désaccord est écrit à côté, et un tel trade n'est jamais supprimé par un
filtre.

**3. Les cotes gonflées sont marquées.** Un objet dont la value dépasse un
multiple de son RAP (1,6× par défaut, réglable) est signalé `📈 cote spéculative
(2.6× le RAP)` : sa cote repose sur l'avis de la communauté plus que sur des
ventes réelles.

**4. Les révisions de cote sont suivies.** RoNote compare chaque rafraîchissement
de la table Rolimon's au précédent et garde 7 jours d'historique. Un objet dont la
cote vient de bouger est marqué `🔁 cote révisée : Nom +41.9%`, avec l'ancienne
et la nouvelle valeur en infobulle.

**5. Une table périmée est annoncée.** Si l'API Rolimon's est injoignable, l'ancien
cache continue de servir mais l'affichage porte `⏳ cotes non actualisées` : et
au-delà de 24 h, les filtres cessent de s'appuyer dessus.

**6. Un filtre ne supprime jamais une alerte sur un chiffre contesté.** Trade
incomplet, contradiction value/RAP, cotes trop vieilles : la notification passe,
avec la raison tracée dans le journal. Seul le blocage explicite d'un joueur
continue de s'appliquer dans tous les cas.

---

## Objets sans cote (visages, objets de bundle, nouveautés)

Rolimon's ne couvre pas tout le catalogue échangeable : depuis les changements
Roblox sur les visages et les objets liés à des bundles, certains objets n'y
figurent pas, et la réponse de l'API des trades ne porte parfois **aucun RAP**
pour eux.

Le piège : compter ces objets **0**. Un trade où l'autre te propose un visage
passait alors pour une perte de 100 %, avec deux conséquences : un verdict faux,
et surtout une **notification supprimée** si le filtre « ne notifier que les
trades gagnants » était actif.

RoNote traite ça en trois temps :

1. **Repêchage** : pour tout objet sans RAP et absent de Rolimon's, le RAP officiel
   est récupéré sur l'API `economy` de Roblox (`resale-data`), puis mis en cache
   12 h. Les échecs sont mis en cache aussi, pour ne pas rappeler l'API en boucle.
2. **Aucune valeur inventée** : si l'objet reste sans cote, il est marqué
   `inconnu` et **exclu des totaux** au lieu d'y entrer pour 0. La carte affiche
   `+1 sans cote`, le verdict devient `❔ Objet sans cote`, et l'écart est
   annoncé comme non calculable plutôt que faux.
3. **Les filtres ne peuvent plus supprimer une alerte sur un total amputé** : un
   trade incomplet est toujours notifié (voir `src/common/filters.js`). Seul le
   blocage explicite d'un joueur continue de s'appliquer.

### Les vignettes ne mentent plus

Deux pièges corrigés en v2.1.0 :

- **Un identifiant inconnu ne provoque pas d'erreur HTTP.** Roblox répond `200`
  avec `state: "Error"` et l'URL d'un carré cassé, qui s'affiche comme une vignette
  normale si on ne la filtre pas. RoNote n'accepte que `state: "Completed"` et rejette
  les URL `/BrokenImage/`.
- **L'URL de vignette historique (`www.roblox.com/asset-thumbnail/image`) est morte**
  (404). Elle servait de dernier repli : chaque objet non résolu produisait donc une
  image cassée. Elle a été retirée au profit d'un emplacement neutre : 🎭 pour un
  visage, ❔ pour un objet sans cote.

Le reste de la chaîne : lots de **100** pour les assets, **30** pour les bundles
(au-delà, Roblox refuse le lot **entier**) ; un lot refusé est **rejoué objet par
objet** plutôt que de laisser tout un trade sans image ; chaque objet fournit une
**liste ordonnée** de candidats (ancien visage → bundle → asset) et on rend la
première image réellement rendue ; le tout mis en cache 7 jours, échecs compris
(6 h), écrit une seule fois par cycle.

---

## Le zoom

Le popup fait 420 × 600 : une carte de liste doit rester compacte, donc les objets
y sont des vignettes de 34 px. Ça suffit pour trancher d'un coup d'œil, pas pour
examiner une offre.

Un clic sur une carte ouvre donc le trade **en grand**, par-dessus la liste :

| | |
|---|---|
| **En-tête** | partenaire, numéro, âge, verdict |
| **Barre de value** | l'écart en 21 px, le RAP en gris à côté |
| **Expiration** | ⏳ le temps qu'il reste, quand le trade est encore ouvert |
| **Chaque côté** | son total, puis **une ligne par objet** : vignette 44 px, nom, série, marqueurs (visage, projected, rare, demande), value et RAP |
| **Pastilles** | les mêmes repères que sur la carte |
| **Pied** | ouvrir sur Roblox, refuser / annuler |

Chaque ligne d'objet est un lien vers sa page Roblox (`/catalog/` ou `/bundles/`
selon le cas). `Échap`, un clic hors du panneau ou la croix referment. Tant que le
zoom est ouvert, **le rafraîchissement de fond ne redessine plus la liste** : rien
ne bouge sous les doigts.

---

## Refuser ou annuler un trade

Roblox n'expose pas de « cancel » : `POST /v1/trades/{id}/decline` sert dans les
**deux sens** : refuser un trade reçu, ou annuler un trade qu'on a envoyé. C'est le
même appel que fait le site. Seul le libellé change dans le zoom.

C'est la première écriture que RoNote fait sur un compte Roblox, et elle est
définitive. Trois garde-fous :

1. **Deux clics volontaires.** Le premier arme le bouton (il devient rouge et
   change de texte), le second envoie. Sans second clic dans les 5 secondes, le
   bouton se désarme tout seul.
2. **Uniquement depuis le zoom**, jamais depuis la liste : aucun bouton destructeur
   à côté d'une zone qu'on parcourt au clic.
3. **Uniquement sur un trade encore ouvert**, et jamais sur un trade dont
   l'évaluation a échoué : on ne détruit pas ce qu'on n'a pas pu afficher.

Côté réseau, l'appel suit le protocole CSRF de Roblox : le premier envoi est refusé
avec un jeton frais dans l'en-tête, on rejoue avec. Si le service worker n'a ni le
cookie ni le bon `Origin`, la requête est **rejouée depuis un onglet roblox.com**
ouvert, où elle est indistinguable de celle du site. Le message d'erreur de Roblox
(« Trade is not active »…) est affiché tel quel plutôt que remplacé par un code HTTP.

Après coup, le service worker fait le ménage : le trade sort des listes, le compteur
baisse, il est marqué « déjà vu » sur les flux `Completed` et `Inactive` : sinon
RoNote s'alerterait lui-même de sa propre annulation : et une ligne part au journal.

**Accepter et contrer restent hors de portée**, et c'est délibéré : refuser détruit
une offre, accepter **transfère des objets**. Un clic malheureux n'a pas la même
conséquence dans les deux cas.

---

## Les langues

Français, anglais, allemand (2.19.0), puis espagnol, portugais du Brésil, italien et indonésien (28 déc. 2026), réglables dans
**Réglages → Général → Langue** ou `Automatique` (la langue du navigateur). Le choix s'applique au popup, aux réglages **et aux
notifications système**.

**Une langue = un fichier**, `src/common/lang/<langue>.json` (`{ phrase française : traduction }`, ~300 Ko), lu seulement si elle sert :
`loadLang()` avant `setLang()`. Les pages l'attendent une fois, en tête de `ui.js` (`await` de module : ne jamais importer ui.js dans le
service worker, qui l'interdit) ; le service worker passe par `useLang()`. Une phrase absente retombe sur l'**anglais**.
`tools/test-i18n.mjs` échoue si une phrase ajoutée à `EN` manque dans une langue, ou n'a pas les mêmes `{variables}`.
Une langue de plus : son JSON, une ligne dans `LANGS` et `LOCALES` (i18n.js), dans `lang-more.js`, options.html, welcome.html,
capture.js, rolimons-profit.js, et `src/_locales/`.

Les **scripts de contenu** ne peuvent pas importer i18n.js. Ils suivent la langue de la page Roblox (`<html lang>`), et leur
`L(fr, en, de?)` passe par `globalThis.RoNoteDE` (`lang-de.js`, chargé en premier) : l'allemand y est, `{ texte anglais : allemand }`,
les autres langues sont dans `lang-more.js`. Une phrase à trous (`` `${n}d ago` ``) donne son allemand en 3ᵉ argument ; pour les autres
langues la clé est `{0}d ago`, retrouvée dans la phrase déjà remplie. `RoNoteDeep` traduit d'un coup le `TEXT` de trade-delta.js.
L'historique des versions (« Quoi de neuf ») n'existe qu'en français et en anglais : les autres lisent l'anglais.

Le français est la langue **source**. Le dictionnaire traduit depuis la phrase
française, pas depuis une clé abstraite :

```js
t('Vous donnez')                     // "You give"
t('Détail des {n} objets', {n: 5})   // "5 items in detail"
```

Pourquoi pas des clés (`card.youGive`) : une clé absente du dictionnaire s'affiche
telle quelle, donc un texte cassé. Ici, une phrase non traduite **retombe sur le
français** : dégradé, jamais illisible. Et le code se lit sans aller-retour avec le
dictionnaire.

Les pages écrites en dur (`popup.html`, `options.html`) n'ont **aucune balise à
annoter** : `translateDom` parcourt les nœuds de texte, les `title` et les
`placeholder`, et remplace ce qu'il reconnaît. Ajouter une langue, c'est ajouter une
colonne dans `src/common/i18n.js`.

Deux conséquences assumées :

- Les chaînes **stockées** (verdicts, libellés de statut, journal) le sont en
  français et sont traduites à l'affichage. Le service worker et le popup peuvent
  donc diverger de langue sans que rien ne se désynchronise.
- Les nombres et les dates suivent la locale (`1 931 540` / `1,931,540`).

Un **test de couverture** échoue si une phrase passée à `t()` ou présente dans une
page HTML n'a pas de traduction : une interface à moitié traduite se voit tout de
suite, au lieu d'attendre qu'un utilisateur le signale.

---

## Suivi des trades envoyés (onglet « Envoyés »)

Épingle 📌 un trade dans l'onglet **Envoyés** du popup : RoNote te prévient dès
qu'il change d'état.

| Issue | Alerte |
|---|---|
| `Completed` | 🎉 Ton trade a été accepté |
| `Declined` | ❌ Ton trade a été refusé |
| `Countered` | 🔄 Ton trade a été contré |
| `Expired` | ⏳ Ton trade a expiré |
| `RejectedDueToError` | ⚠️ Rejeté suite à une erreur Roblox |

**Un trade épinglé à la main notifie toujours** ; le suivi automatique respecte les
cases « Événements à notifier » des réglages.

Point important sur la fiabilité : la disparition d'un trade de la liste Outbound ne
suffit **pas** à conclure (la page est limitée). RoNote confirme systématiquement en
relisant le détail du trade : un trade encore `Open` reste suivi au lieu de
déclencher une fausse alerte « refusé ».

---

## Contre-offre : inventaires et envoi en v2 (13/11/2026)

L'éditeur de contre-offre lisait `inventory.roblox.com/v1/users/{id}/assets/collectibles` et envoyait
`POST /v1/trades/{id}/counter` (userAssetIds). Cet inventaire v1 ne contient **ni les visages (bundles),
ni les limiteds UGC** : mesuré sur un compte le 13/11, 337 exemplaires contre 370 en v2 (Verdant Crown ×5,
Quadri-Skull Aura ×8, Catching Snowflakes ×2… absents). Et la vérification de secours
`/v1/users/{id}/items/Bundle/{id}` répond `instanceId: null` pour un bundle possédé : le visage passait
« plus dans l'inventaire ».

Désormais, comme l'éditeur de trade de Roblox lui-même : inventaire `GET trades.roblox.com/v2/users/{id}/tradableItems`
(groupes par objet, `instances[]` = chaque exemplaire, `collectibleItemInstanceId` UUID, `itemTarget` Asset ou
Bundle), et envoi `POST /v2/trades/{id}/counter` avec `{ senderOffer, recipientOffer }`, chaque offre
`{ userId, robux, collectibleItemInstanceIds }` (format relevé dans le code du site, 13/11). Un objet sans
UUID (trade lu en v1 et pas retrouvé) bloque l'envoi plutôt que de partir sans lui.

## Chaînage des contre-offres

Roblox ne relie pas un trade à la contre-offre qui en découle : quand quelqu'un
contre, l'ancien trade bascule en `Countered` et un trade **tout neuf** apparaît
dans tes trades reçus. RoNote reconstruit le lien localement (partenaire + fenêtre
de temps, 90 min par défaut) :

1. **Tu contres** le trade d'un joueur → RoNote le voit passer en `Countered` côté
   *reçus*, et **auto-suit** la proposition que tu viens d'envoyer.
2. **Il re-contre** → ton trade suivi passe en `Countered`, sa nouvelle offre arrive
   dans tes reçus.
3. Les deux événements sont **fusionnés en une seule notification** :
   `🔄 Contre-offre reçue : Bob` avec le détail des objets et
   `↩ 3ᵉ contre-offre de la négociation (trade #401)`.

Si la contre-offre n'arrive pas dans les 12 secondes, tu reçois quand même l'alerte
« Ton trade a été contré », puis la contre-offre la remplace à son arrivée.
Le lien est affiché dans le popup et exporté dans le CSV (colonne
`reponse_au_trade`).

Par défaut, **une contre-offre passe outre les filtres** : c'est une réponse à ta
propre proposition, tu veux la voir même si elle est « perdante ».

---

## Réévaluation des objets possédés

Rolimon's révise ses cotes, parfois de plusieurs dizaines de pourcents d'un coup.
`roli.js` comparait déjà chaque nouvelle table à la précédente (toutes les 15 min depuis la v2.15 ; 3 h avant) et
gardait 7 jours de révisions, mais ne s'en servait que pour marquer 🔁 les objets
d'un trade. Depuis la v2.10, RoNote les croise avec **ce que tu possèdes** :

- **l'inventaire** vient du rafraîchissement du portefeuille (toutes les 10 min).
  `buildPortfolio` le garde dans le rapport, sous les mêmes clés que les
  révisions (`a:` pour un asset, `b:` pour un bundle, un visage y est rangé sous
  son bundle) ;
- **un visage n'alerte qu'une fois** : Rolimon's peut publier sa révision sous
  l'id du bundle ou sous l'ancien asset, et `revalue.js` prend l'un ou l'autre,
  jamais les deux ;
- **un repère** joue le rôle de la photo initiale des flux. Au premier passage, ou tant
  que l'option est coupée, il suit l'heure courante sans rien notifier : activer
  l'option ne déverse pas 7 jours de révisions d'un coup. Il avance ensuite
  jusqu'à la révision la plus récente *connue*, possédée ou non, pour qu'un objet
  acheté après coup ne fasse pas remonter une vieille révision ;
- **une seule notification par passage**, du plus gros impact au plus petit
  (quantité × écart de cote), avec son propre son, et une ligne par objet dans le
  journal.

Le seuil (10 % par défaut, 3 % au minimum : en dessous, `roli.js` ne retient même
pas la révision) vaut à la hausse comme à la baisse. L'alerte arrive au plus
~5 min après la révision chez Rolimon's (15 min avant le 1er déc.), la fraîcheur de la table.

La détection est un module pur, testé à part (`tools/test-revalue.mjs`) et sur
l'inventaire réel anonymisé dans les auto-tests.

---

## Le reste

### Dans chaque notification
- Avatar et pseudo du partenaire
- Ce qu'il donne / ce que tu donnes (objets + Robux)
- **Valeur et RAP des deux côtés**, écart en % et verdict (`Gros gain` → `Grosse perte`)
- Alerte ⚠️ si un item entrant est **projected**
- Boutons **Ouvrir le trade** et **Ignorer ce joueur** (Chrome/Edge)

### Le journal suit en direct

Deux raisons faisaient traîner le journal, les deux ont été reprises :

- **il était écrit en dernier.** Le cycle de vérification enchaînait : flux,
  notifications, **rafraîchissement du portefeuille** : quatre appels à
  Rolimon's et une page HTML, soit plusieurs secondes : puis seulement
  l'écriture du journal. Un événement déjà notifié n'y était donc pas encore.
  L'état et le journal sont maintenant écrits **avant** le portefeuille ;
- **le popup relisait toutes les 15 s.** Il écoute désormais `storage.onChanged`
  et se redessine dès que le service worker écrit le journal ou l'état : les
  écritures d'un même cycle regroupées en une seule mise à jour. Le balayage
  de fond ne sert plus que de filet, toutes les 30 s.

### Popup
Cinq onglets : **Reçus**, **Envoyés** (avec les épingles de suivi), **Terminés**,
**Portefeuille**, **Journal**.

Chaque carte est construite autour de la **value** : les deux côtés de l'échange avec
les vignettes, le total de chacun en clair et son RAP en gris juste dessous, puis
l'écart dans une barre colorée : le chiffre le plus gros de la carte. Le RAP y figure
en second plan, pour qu'un désaccord entre les deux saute aux yeux sans jamais voler
la vedette.

En dessous, les pastilles qui doivent nuancer la lecture : `🎭 visages`,
`⚖️ value vs RAP`, `📈 spéculatif`, `🔁 cote révisée`, `⚠ projected`,
`💸 taxe Robux`, `⏳ cotes non actualisées`.

Et un **détail dépliable** : chaque objet avec sa vignette, sa série, sa value, son
RAP, sa demande et sa tendance : cliquable vers sa page Roblox. Survoler une vignette
donne la même chose en infobulle.

La barre d'état affiche en permanence **le nombre de cotes chargées et leur âge** :
une table morte ou périmée se voit tout de suite, au lieu de fausser silencieusement
tous les chiffres.

### Réglages
- Intervalle de vérification (10 s → 5 min)
- Choix des flux surveillés et des événements à notifier
- Suivi auto de tes contre-offres / de tous tes envois / des envois non suivis
- **Un son par famille d'événement**, parmi **6 sonneries générées en WebAudio**
  (aucun fichier son embarqué) + volume + écoute
- **Base de calcul** : value Rolimon's (défaut), prudente, ou RAP seul + seuil de
  cote spéculative
- **Robux nets de taxe** (30 % prélevés par Roblox sur les Robux reçus)
- **Détail des objets** dépliable sous chaque trade
- **Alerte quand un objet possédé est réévalué**, avec son seuil
- **Filtres** : trades gagnants uniquement, gain min en %, valeur min reçue, items
  projected, joueurs ignorés
- **Heures silencieuses** (le suivi continue, rien n'est perdu ; le son est coupé)
- Export **CSV**, réinitialisation du suivi, diagnostic en direct

### Robustesse et coût réseau
- **Repli automatique** : si le service worker n'arrive pas à envoyer le cookie de
  session, la requête est relayée depuis un onglet `roblox.com` ouvert
- **Backoff exponentiel** sur erreur réseau (15 s doublés, plafonnés à 5 min).
  Sur `429`, la pause est celle demandée par `Retry-After`, au minimum 60 s, et
  le bouton « vérifier maintenant » ne la contourne pas : relancer un cycle
  pendant une limite de débit ne fait que la prolonger. Au niveau transport,
  une seule attente est tenue sur place, et seulement si elle vaut 10 s ou
  moins : au-delà, l'erreur remonte avec son délai
- **Un plafond de cadence par hôte**, en requêtes par minute (90 pour Roblox,
  30 pour Rolimon's au départ). Limiter les appels *en vol* ne limite pas leur
  *cadence* : cinq à la fois, sans arrêt, reste soutenu. Le plafond s'apprend,   chaque `429` le divise par deux, jusqu'à un plancher, et il remonte d'un cran
  après dix minutes sans refus
- **Un trade suivi n'est pas redemandé avant 10 min.** La liste Outbound
  s'arrête à 100 entrées : un trade suivi plus ancien, toujours ouvert, en sort
  et redevenait « à vérifier » à chaque passage : six détails toutes les 30 s,
  sans fin. Son issue, elle, arrive gratuitement par les listes Terminés et
  Inactifs, qui la portent et retirent le suivi elles-mêmes
- **Une seule porte de sortie, par hôte** : au plus 5 requêtes Roblox et 3
  Rolimon's en vol, toutes origines confondues. La vérification de fond, le
  popup qui défile et une fiche joueur ouverte respectaient chacune « sa »
  limite sans rien savoir des autres, et leurs salves s'additionnaient. Un
  `429` ferme la porte de son hôte pour tout le monde : pendant une pause
  courte les appels attendent, pendant une longue ils sont refusés tout de
  suite avec le délai : les garder en file les relâcherait tous ensemble à la
  réouverture
- **Le backoff des limites de débit s'écarte à chaque récidive** : 30 s, puis
  60, puis 90, plafonné à 5 min, et remis à zéro dès qu'une vérification passe
- **Aucune reprise objet par objet sur `429`** : un lot de vignettes refusé pour
  limite de débit n'est pas rejoué image par image (c'était jusqu'à 100 requêtes
  d'un coup, qui entretenaient la limite). Les vignettes manquantes reviennent au
  passage suivant ; hors limite de débit, la reprise solo a lieu, 4 à la fois
- Détection de **déconnexion** (une seule alerte) et de **changement de compte**
- Identité en cache 15 min, compteur de trades déduit de la page quand c'est
  possible, détails de trade et vignettes en cache, écriture disque **uniquement
  quand un id change** → environ **3 à 4 requêtes par vérification**
- Direction d'un trade (envoyé/reçu) déduite de l'historique local, **sans appel
  réseau supplémentaire**
- Tout l'état est persisté : redémarrage du navigateur ou mise en veille du service
  worker sans perte ni doublon

---

## Tests

```bash
python tools/serve.py
```

puis <http://127.0.0.1:8777/tools/selftest.html>, **98 tests, sans rien installer.**

Les faire tourner dans un navigateur n'est pas un pis-aller : c'est le seul moyen de
vérifier d'un coup la **syntaxe**, les **imports** et le **comportement**, sur le
même moteur que celui qui exécutera l'extension. Un module qui ne compile pas fait
échouer son import, donc le test. Le dernier test importe carrément le service
worker complet, réseau coupé : s'il ne démarre pas, on le sait avant de charger
l'extension.

Les jeux d'essai sont de **vraies réponses d'API**, pas des maquettes : c'est ce qui
permet de détecter qu'un renommage de champ chez Roblox ou Rolimon's casse
silencieusement l'évaluation :

- les deux catalogues Rolimon's complets (`tools/fixtures/rolimons-*.json`) ;
- une réponse de trade conforme au schéma officiel v2 ;
- l'inventaire réel d'un compte (`tools/fixtures/portfolio-*.json`), ramené au
  format de Rolimon's depuis sa mise à jour de septembre 2026 : ses visages sont
  comptés sous leur ancien assetId, et le test vérifie qu'ils sont tous rangés sous
  leur bundle, une seule fois.

Couvre aussi : le pont visage↔bundle sur les 160 bundles, le piège *Zip It!*, la
colonne `rare` déplacée entre v1 et v3, le `userAssetId` pris pour un `assetId`, les
Robux taxés, les objets sans cote (un visage ne doit jamais faire passer un trade
pour une perte de 100 %, ni faire sauter la notification), l'anti-doublon, et la
**couverture des traductions** : toute phrase passée à `t()` ou présente dans une
page HTML doit avoir sa version anglaise, sinon le test échoue en la nommant.

La **lecture de la page** y a sa propre section, dans un vrai DOM : deux colonnes
identifiées par leur propriétaire, l'inventaire ouvert qui doit faire renoncer,
la mise en page sans aucun profil qui doit quand même marcher, et le nom d'un
objet qui ne doit jamais absorber ce que RoNote a écrit dessous.

Les suites Node restent disponibles si Node est installé :

```bash
npm test    # tools/test.mjs : tous les tools/test-*.mjs, quatre à la fois
            # anti-doublon (26) + envois et contre-offres (33)
            # + scripts de contenu et pont page ↔ extension (17)
            # + réévaluation des objets possédés (20)
            # + objets du portefeuille et historique d'un objet (21)
```

`check.py` refuse aussi tout **caractère de contrôle** dans les sources. Un
caractère invisible ne se voit ni à la relecture, ni dans un diff, ni dans un
message d'erreur : il a suffi d'un échappement raté dans une expression
régulière : devenu un vrai *backspace*, pour qu'elle ne corresponde plus
jamais à rien, sans un mot.

---

## Ce que l'extension ne fait pas (volontairement)

**Accepter ou contrer un trade.** Ces deux actions **transfèrent des objets** ; un
clic mal placé y serait irréversible et coûteux. Refuser ou annuler, en revanche,
ne fait que détruire une offre : c'est la seule écriture que RoNote s'autorise, et
seulement depuis le zoom, en deux clics volontaires (voir *Refuser ou annuler un
trade*).

---

## Développement

**Sans Node** (Python 3 suffit) :

```bash
python tools/check.py     # manifestes, imports, exports réels, ressources HTML
python tools/build.py     # dist/chrome + dist/firefox + zips
python tools/serve.py     # sert le projet sur 127.0.0.1:8777
```

Puis, dans un navigateur :

| | |
|---|---|
| <http://127.0.0.1:8777/tools/selftest.html> | les 98 tests |
| <http://127.0.0.1:8777/tools/preview/popup.html> | le popup, en vrai (`?lang=en` pour l'anglais) |
| <http://127.0.0.1:8777/tools/preview/options.html> | les réglages |

`preview/popup.html` ne remaquette rien : il charge **le vrai** `popup.html` /
`popup.css` / `popup.js` dans une iframe, branché sur un faux service worker, avec
les cotes réelles de Rolimon's et les vignettes réelles du CDN Roblox. Une maquette
séparée finirait toujours par mentir sur le rendu réel. On peut donc itérer sur le
CSS sans recharger l'extension.

**Avec Node**, les équivalents historiques : `npm run build:node`,
`npm run check:node`, `npm test`.

### Structure

```
src/
  manifest.json            Chrome / Edge / Brave / Opera (MV3, service worker)
  manifest.firefox.json    Firefox 128+ (MV3, background modules, sans offscreen)
  common/
    shim.js                compat chrome/browser
    defaults.js            réglages par défaut
    utils.js               formatage, heures silencieuses
    api.js                 API Roblox (trades v1+v2, inventaire, bundles, vignettes)
    i18n.js                >> français / anglais, depuis la phrase source
    roli.js                >> catalogue Rolimon's + pont visage↔bundle
    thumbs.js              résolution des vignettes (candidats ordonnés, cache)
    analysis.js            identité d'un objet, évaluation, verdict
    portfolio.js           >> valeur du compte et liste des objets
    revalue.js             >> révisions de cote × objets possédés
    state.js               réglages / état / flux (clés séparées) / journal
    filters.js             décision de notifier (module pur, testé)
    tones.js               sonneries WebAudio (aussi injectées pour Firefox)
  background/
    streams.js             >> moteur anti-doublon (seen + date de création) + direction
    tracker.js             >> suivi des envois + chaînage des contre-offres
    notifier.js            notifications, son, badge
    service-worker.js      orchestration, alarmes, filtres, messages
  offscreen/               lecture audio (Chrome)
  content/
    hook.js                capture les réponses de trade de la page (monde MAIN)
    relay.js               pont page ↔ service worker
    tradedom.js            >> lecture du trade affiché (colonnes, objets, profils)
    scrape.js              repli : envoie le trade lu au service worker
    trade-delta.js         bandeau des écarts et cotes sur la page d'un trade
    trade-list.js          écarts sur les listes Reçus / Envoyés / Terminés
    item-page.js           rangée Value / RAP sur la page d'un limited
    item-sell.js           vente rapide de mes copies sur cette page
    transactions.js        le même item sur une ligne par jour, page Transactions
    page-bg.js             ton image en fond de roblox.com
    smooth.js              préchargement au survol, catalogue allégé, mode léger
  popup/                   tableau de bord : onglets, pile ou face (coinflip.js),
                           cartes à partager (recap.js)
  options/                 réglages + diagnostic, thèmes (themes.js)
tools/
  build.py / check.py      build et vérifications, sans Node
  serve.py                 serveur statique pour les deux pages ci-dessous
  selftest.html/.js        98 tests, dans un vrai navigateur
  preview/                 les vraies pages, branchées sur un faux service worker :
                           popup, options, item-page, trade-delta, flex (Studio),
                           et les pages de capture pour le store (_shot*, _promo)
  fixtures/                vraies réponses d'API (catalogues, inventaire réel)
  *.mjs                    équivalents Node historiques
```

### Ordre de traitement (il compte)

`Inactive` → `Outbound` → `Inbound` → `Completed`.

`Inactive` détecte que tu as contré un trade (pour auto-suivre ton envoi) et que
ton envoi a été contré ; `Outbound` résout les trades suivis et alimente les indices
de contre-offre ; `Inbound` les consomme pour fusionner les deux événements en une
seule alerte. Un trade résolu par le tracker est marqué « déjà vu » sur les flux
`Completed` et `Inactive` : jamais deux notifications pour le même événement.

### La file des alertes (`background/alerts.js`, 29 déc.)

MYd : contre-offres mal annoncées, « trade complété » absent, alertes en retard. Causes trouvées, et ce qui les remplace :
- **La liste Inactive est classée par date de création** (mesuré : 100 lignes = 4,8 h, RoNote en lisait 25). Un envoi du matin
  contré le soir n'y est pas. `sentTo` (stockage local) garde à qui vont mes 800 derniers envois ; à chaque trade reçu,
  `counterOf` regarde si un envoi à ce joueur n'est plus ouvert et demande son sort à Roblox. Les quatre listes se lisent par 100.
- **Les étapes ne lisent que les listes** (`announce`). La fiche se fait à l'affichage (`deliver`), 2,5 s au plus : sans réponse,
  l'alerte part sans son contenu et `notifications.update` la complète (90 s d'essais). Avant, un 429 sur un seul détail
  rejetait toute l'étape et arrêtait la surveillance 30 s. Avec un filtre sur les chiffres, on attend jusqu'à 15 s.
- **La file est écrite avant les « déjà vus »** : un worker coupé entre les deux la retrouve. `done` évite de montrer deux fois.
- **« Contré » attend 12 s** (`COUNTER_WAIT`) la contre-offre, listes relues toutes les 3 s ; elle le remplace.
- **Accepter depuis RoNote** ne marque plus le trade « vu ». Un geste fait sur roblox.com (`trade-acted`, hook.js) relance une lecture.
- Un raté réseau coûte 5 s, puis 10, 20… (`netHits`) au lieu de 30 s d'office ; le retour du réseau relance tout de suite.
- Synchro : montrée sur un autre appareil, elle s'affiche ici sans son ; fermée là-bas, rien.
- Firefox : pas de `contextMessage` ni de `update` ; le verdict passe dans le texte, le son se joue dans la page de fond.
- `tools/test-alerts.mjs` rejoue huit cas de bout en bout.

### Cadence de vérification

10 s d'office depuis le 28 décembre (30 s avant ; `pollV` distingue l'ancien réglage d'office d'un choix). L'API `alarms` ne
garantit que **30 secondes** : entre deux, une minuterie relance la vérification, et ses propres lectures gardent le service
worker éveillé.

Mesuré sur un faux Roblox, cadence de 5 s, du trade créé à la notification : au calme 4,6 s ; 160 photos en cours, plus de 45 s ;
une photo refusée (429, 30 s), 35 s ; messages lents de 20 s, 25 s. Trois causes, corrigées le 28 décembre (4 à 6 s partout) :
- une seule file pour tout roblox.com. `gateFor` (`common/api.js`) en donne une par service : `watch` (listes, détail v1, identité),
  `trades-v2`, `inventories`, `thumbs`, le reste. Un 429 ne ferme que la sienne ;
- la vérification tenait son verrou pendant le portefeuille, les messages, les ventes et les deals : c'est `chores`, après elle ;
- la fiche attendait ses images : 1,5 s au plus (`PICS_MS`), elles la rejoignent ensuite.

---

---

## Construire depuis les sources, en détail

### 1. Générer les icônes (déjà fait, à refaire seulement si tu les modifies)

```bash
npm run icons
```

### 2. Construire les paquets

```bash
python tools/build.py
```

> Node n'est pas requis. Le build, les vérifications et les tests ont tous une
> version Python ou navigateur (voir **Développement**) ; les scripts `.mjs`
> restent disponibles si Node est installé (`npm run build:node`).

Ça produit `dist/chrome/`, `dist/firefox/` et les `.zip` correspondants.

> **Le numéro de version change à chaque build livré.** C'est la seule chose
> qui permette de vérifier, d'un coup d'œil sur `chrome://extensions`, que le
> rechargement a bien pris : sans lui, « ça n'a rien changé » est
> indiscernable de « le nouveau code n'est pas chargé ».

> **Après un `npm run build`, il suffit de cliquer sur Actualiser (⟳)** dans
> `chrome://extensions`, le dossier `dist/` n'est jamais supprimé, donc
> l'extension déjà chargée reste valide.
>
> Si tu vois « **An unknown error occurred when fetching the script** », c'est que
> l'enregistrement de l'extension a été cassé (le dossier chargé avait été supprimé
> par une ancienne version du build). Retire RoNote de `chrome://extensions` et
> recharge `dist/chrome` une fois : c'est réglé définitivement.

### 3. Charger l'extension

**Chrome / Edge / Brave / Opera**
1. Va sur `chrome://extensions` (ou `edge://extensions`)
2. Active le **Mode développeur** en haut à droite
3. **Charger l'extension non empaquetée** → sélectionne le dossier `dist/chrome`

**Firefox** (128 minimum)
1. Va sur `about:debugging#/runtime/this-firefox`
2. **Charger un module temporaire** → sélectionne `dist/firefox/manifest.json`
3. Dans `about:addons` → RoNote → Permissions, autorise l'accès à `roblox.com`

### 4. Vérifier

Connecte-toi sur `roblox.com`, puis ouvre le popup : tu dois voir
`Actif · vérifié il y a Xs` et ton pseudo. Le bouton **Tester** dans les réglages
envoie une notification de démonstration avec le son.

> Au tout premier démarrage, RoNote photographie silencieusement les trades déjà
> présents : **aucune notification pour l'existant**. Seuls les trades qui arrivent
> après comptent.

## Auto-post de trade ads (fondations, en préparation après 2.16.13)

`background/tradeads.js` (un adaptateur par site), `popup/tradeads.js` (onglet ouvert depuis le menu du
compte), messages `ronote:tradeads-get|save|post`, état sous `tradeads` dans `storage.local`, alarme
`ronote:tradeads` à l'intervalle choisi (15 min au moins). **Pas de connexion propre** : le worker fait ses
requêtes avec `credentials: 'include'`, le navigateur joint la session que l'utilisateur a ouverte lui-même
sur le site (host permission requise). Aucun mot de passe, aucun cookie lu, rien vers un autre domaine.
Les items offerts sont refiltrés par le dernier portefeuille au moment d'envoyer (un item vendu ne part pas ;
un visage part sous son ancien asset, `faceAssetId`, sauf chez Rolimon's v2 qui le veut en bundle : voir plus bas). « Publier maintenant » saute l'intervalle, jamais le
délai du site. Un échec compte comme un envoi pour le délai : pas de relance en boucle.

- **Rolimon's** : `POST https://api.rolimons.com/tradeads/v2/createad` depuis le 18 déc. (annonce de Rolimon's
  dans l'API Lounge ; la v1 reste ouverte), JSON `{ player_id, offer: { items, robux }, request: { items, tags } }`,
  chaque item `{ item_id, item_type }` (1 asset, 2 bundle), un champ vide omis (`rolimonsBody`). L'annonce garde un
  visage sous son ancien asset (RoUtility le veut ainsi) ; `bundleOf` (pont de `roli.js`, plus les visages de
  l'inventaire) le rend en bundle pour Rolimon's. Un visage se cherche dans le popup (son `legacyAssetId`) et la
  demande aléatoire tire aussi parmi les bundles qui ont un ancien asset. Tags : any demand rares robux upgrade
  downgrade rap wishlist projecteds adds, 4 + 4 au plus. **Robux** (2.19.2) : `offer.robux`, seulement s'il vaut
  plus de 0, comme `tradeadcatalog4.js` ; le site refuse plus de 50 % du RAP offert (`robuxFor` ramène le montant au plafond
  quand le RAP de chaque item offert est connu). Le relais Neuronal ne l'envoie pas encore. Auth = cookie `_RoliVerification`, posé après la vérification du compte Roblox sur
  rolimons.com/tradeads (code dans la description du profil). Réponses : 201 publié, 400 délai pas écoulé,
  401 cookie de vérification absent (« Missing verification cookie », mesuré le 18 déc.), 422 vérification invalide ou expirée, 429 trop de requêtes. Limites : 15 min, **55 annonces / 24 h**
  (comptées côté RoNote). Source : la crate Rust `roli` (non officielle), pas de doc Rolimon's. Pas de
  « qui suis-je » connu : l'état vient du dernier envoi. **Non vérifié en vrai** : que le cookie soit
  posé sur `.rolimons.com` (sinon il ne part pas vers `api.`) et que l'API accepte l'`Origin`
  `chrome-extension://` (sinon : une règle DNR comme pour Roblox, `Origin: https://www.rolimons.com`).
- **RoUtility** (`routility.io`, permission facultative demandée au clic) : `GET /api/auth/me` →
  `{ roblox_id, username }` si connecté ; `POST /api/ads/` JSON `{ offering: [{asset_id}], looking_for:
  [{asset_id} | {type:'tag', tag}], note }`. Session = cookie du site (connexion sur routility.io).
  Limites : 15 min entre deux annonces **et 5 annonces en ligne** (elles durent 14 jours), 429 sinon.
  Source : le code de l'extension RoUtility elle-même (MIT, `reqonn/routility-extension`, `background.js`),
  qui fait exactement ces appels depuis son worker. Reste à faire : supprimer la plus ancienne
  (`DELETE /api/ads/{id}`, `GET /api/ads/mine`) avant de republier, sinon tout bloque à 5.
- Rotility (`rotility.com`) retiré le 14 nov. : MYd ne garde que Rolimon's et RoUtility.
- **Session introuvable** (7 déc., client Elite sous Helium, connecté, bloqué sur « Connecte-toi d'abord » au clic
  « Sur le serveur »). **Cause reproduite dans un vrai Chromium** : `cookies.getAll` ne rend un cookie de domaine
  (`.rolimons.com`) que si l'extension a accès à `rolimons.com` lui-même ; avec `www.` et `api.` seulement, la liste
  revient vide, sans erreur. Chez MYd ça marchait grâce à `<all_urls>` (« Autoriser les captures » du proof).
  Remède : `cookieOrigin: 'https://rolimons.com/*'` (facultative dans les deux manifestes : une permission
  obligatoire en plus désactiverait l'extension à la mise à jour), demandée avec `cookies` au clic « Se connecter »
  et « Sur le serveur » (une seule question, le geste ne survit pas à deux).
  Autres cas couverts par `sessionOf` : cookies partitionnés (`partitionKey: {}`), First-Party Isolation de Firefox
  (`firstPartyDomain: null` ; **Chrome lève, sans promesse, sur cette clé** : `try`, pas `.catch`), autres magasins
  (`getAllCookieStores` : privé, conteneurs), session rangée hors de l'URL de l'API (`getAll({ domain })`, par nom
  pour Rolimon's). Navigateur qui ne joint pas la session au worker (cookies tiers bloqués) : `retryWithSession`
  pose `Cookie` par une règle DNR de session (id 3, `tabIds: [-1]`, API du site seulement) le temps d'un nouvel
  essai, pour l'envoi « Ici » et l'état RoUtility ; une session déjà refusée n'est pas réessayée.
  Après « Se connecter » (Rolimon's) sans session lisible : état `blocked`. Erreurs du relais : `site_perm`,
  `no_session` + un code de support sans aucune valeur (`sessionDiag` : `RL-A1C1U0D1S1M1` = API, domaine des cookies,
  cookies par URL, par domaine, session nommée, magasins). Site coché sans session : `missing`, dit dans le popup.
  Test en vrai : charger `dist/chrome` dans Chromium (Playwright, `--load-extension`), poser les cookies avec
  `chrome.cookies.set`, appeler `sessionOf` depuis la page du popup.

## Partager un proof (Elite, en préparation après 2.16.13)

Le bouclier du mode proof (trade terminé) met le mode proof ET ouvre un panneau à droite
(`openProofPanel`, shadow DOM fermé, dans `content/trade-delta.js`). Il lit le trade (`proofInfo` : ids
des objets, values, partenaire, date de la ligne ouverte rendue en MM/JJ/AAAA) et demande au worker les
champs (`ronote:proof-prepare`, `background/proof.js`) : objets nommés par le catalogue (acronyme, sinon
nom ; le texte de la page traîne séries et RAP : « #21#21Fortune Teller35728 »), expéditeur deviné par
le journal (`accepted_by_me` = c'est lui, `outbound_accepted` = moi), accès Elite. À l'envoi, le panneau et
nos boutons sont cachés, la zone est mesurée (colonne `.trades-react`, sinon le plus petit bloc qui tient
le titre et les deux côtés), puis le worker capture (`captureVisibleTab` sur l'onglet de l'expéditeur du
message). **`captureVisibleTab` demande `activeTab` (ou `<all_urls>`, trop large)**, accordé par un clic
sur l'icône de l'extension dans cet onglet : sans lui, le panneau propose le partage d'onglet de Chrome
(`getDisplayMedia`, `preferCurrentTab`), une image prise puis le flux coupé. La capture est découpée
(rectangle CSS × rapport image/viewport) et compressée en WebP jusqu'à 63 Ko : **Caddy coupe tout corps
au-delà de 64 Ko** sur neuronal.live. Envoi `POST /ext/v1/proof`, corps = l'image, en-tête `X-Proof` = les
champs en JSON base64, jeton premium. Le serveur (Neuronal 18qbfa) revérifie la fonction `proof` (service
`bundle` = Elite), relit l'image avec Pillow et la réécrit en PNG, puis RoOp Tracker l'envoie en MP.

**Plusieurs trades** (après 2.17.0). « Ajouter ce trade » capture le trade ouvert (`ronote:proof-save`, la
zone choisie, panneau caché) et le garde dans `proofPanel.lot` avec ce que `proofInfo` en sait ; ouvrir un
autre trade dans la liste ne vide pas le lot. Dès qu'il n'est pas vide, `proof-prepare` reçoit
`{ trades: [...] }` et `mergeProof` (`common/proof-merge.js`, testé par `tools/test-proof.mjs`) réunit les
cinq lignes. Envoyer et Télécharger n'ont alors plus besoin de capture : une requête `POST /ext/v1/proof` par trade,
l'en-tête `X-Proof-Part: k/n` (Neuronal envoie le texte avec la 1re image, puis « (k/n) » seul, et ne compte
que la 1re dans la limite horaire) ; Télécharger enregistre un fichier par trade. Avant chaque capture,
`proofImagesReady` attend que chaque objet ait sa vignette chargée (6 s au plus).
« Choisir dans la liste » : l'attribut `data-rn-proof` (le masque) est retiré, chaque `.trade-row` reçoit
`data-rn-pick` (une case dessinée en CSS), et les clics sur les lignes sont avalés en capture (pointerdown
compris : React ouvre un trade dès lui) pour cocher sans ouvrir. Une ligne est reconnue à son texte (React
peut la recréer), les cases sont repeintes toutes les 400 ms. Sur OK, chaque ligne cochée reçoit un vrai
`click()`, on attend que `proofInfo` change (8 s au plus), on capture, on ajoute ; puis le masque revient.

## RoNote premium : le verrou est sur le serveur (2.16.7)

Les fonctions servies par Neuronal (fiches joueur et objet, Profils, Deals) sont réservées
aux abonnés du Discord Neuronal. Le code de RoNote est public : un verrou dans l'extension se
retirerait en une ligne. Le verrou est donc **côté Neuronal** : ses routes `/ext/v1/player`,
`/item`, `/profiles`, `/deals` ne rendent rien sans un jeton signé (HMAC) et revérifient
l'abonnement en base à chaque appel. L'extension ne fait qu'obtenir le jeton, le garder
(`storage.local`, clé `premium`) et le renouveler (`background/premium.js`).

- **Connecter Discord** : `identity.launchWebAuthFlow` sur `/ext/v1/auth/discord?redirect=<getRedirectURL>`.
  Neuronal fait l'échange OAuth (le Client Secret reste sur la VM) et renvoie le jeton dans le
  *fragment* de l'adresse de retour : un fragment ne part vers aucun serveur.
- **Clé** (`RN-XXXX-…`, reçue en DM ou `/key`) : `POST auth/key` rend un code de quatre mots.
- **Compte Roblox vérifié par la bio** : le code est collé dans la description publique du
  profil, Neuronal la relit (`users.roblox.com/v1/users/{id}`). C'est la seule preuve qu'un
  serveur peut vérifier sans le cookie Roblox, qui ne quitte jamais le navigateur. Avec Discord,
  une fois ; avec une clé (secret au porteur), à chaque nouvel appareil.
- Le jeton dure 24 h ; renouvelé d'avance sous 2 h, ou une fois après un 401 `expired`.
  Un 401/403 devient `{ locked: raison }` (`login`, `subscribe`, `link`, `other_account`) et
  le popup l'explique (`popup/lock.js`) ; la carte est dans les réglages (`options/premium.js`),
  là où la demande de permission neuronal.live et la fenêtre Discord ne ferment pas le popup.
- La contribution au réseau reste une option séparée : se connecter n'envoie aucun trade.

## Demande des objets (v2.16.11)

Sur la page de trade, chaque objet a une note de demande sur 5, sur la ligne de sa value (une ligne
de plus débordait des cartes de Roblox, de hauteur fixe ; faute de place la note passe à « 4 », puis
disparaît, jamais la value). D'abord la demande publiée par Rolimon's (`demand` de la table, 0–4 → 1–5,
sans réseau) ; pour un objet qui n'en a pas, avec les Fiches Neuronal, le rang de l'objet dans
`neuronal.live/ext/v1/demand` (classement par trades prouvés sur 30 jours, même table pour tous,
envoyée sans jeton, gardée 1 h en mémoire). Projected et objets sous `min_value` (400 : les eggs) :
N/A. La moyenne d'un côté est pondérée par la value. `demandOf` / `demandAverage` (common/page-trade.js),
icônes au choix dans content/demand-icons.js (partagé avec l'aperçu des réglages), image importée sous
la clé `demandIconImage`.

Note au dixième (version en préparation après 2.16.13) : le rang Neuronal ne passe plus par les paliers du serveur (3ᵉ champ
de la table, ignoré) ; `rankScore` interpole en ligne droite la part du classement entre
0 → 5 ; 10 % → 4,5 ; 30 % → 3,5 ; 55 % → 2,5 ; 80 % → 1,5 ; 100 % → 1. Les anciens paliers restent donc
la note arrondie. La demande Rolimon's, entière, est décalée de (note Neuronal − 3) / 4, soit ±0,5 au
plus, quand l'objet est classé par Neuronal : elle ne change jamais de libellé. Les barres remplissent
la dernière en partie (opacité) ; le chiffre suit la langue (« 3,7 » / « 3.7 »).

## L'envoi rapide (page « Trade with … », 2.17.15)

Sous le titre de la page d'envoi, `content/sent-history.js` montre les objets donnés dans les derniers trades
envoyés (Insider / Elite : fonction `profiles` du jeton Neuronal ; réglage `sentHistory`, coupé par défaut).
Roblox n'a pas d'API « ce que j'ai envoyé » sans relire chaque trade : on ne relit rien.

- **À l'envoi** : un clic sur un bouton de la page fige le panier « Your Offer » (`RoNoteDom.readTradePage`,
  vignettes du CDN comprises) ; `hook.js` voit la réponse de `…/trades/send` et ne transmet que le numéro du
  trade ; `relay.js` appelle `RoNoteSent.sent(id)` (même monde isolé) ; le worker garde l'envoi
  (`storage.local.sentLog`, 150 au plus, par compte Roblox) — seulement si l'option est active.
- **À l'affichage** : `background/sent.js` fusionne ce journal avec les fiches de trades envoyés déjà en cache
  (`cachedCards`, 7 jours), l'issue vient du snapshot Outbound et du journal des alertes, les values de la table
  Rolimon's chargée. Réponse gardée 30 s par joueur ; une seule question par joueur et par visite.
- Couper l'option (ou vider le journal) efface `sentLog`. Rien ne part vers Neuronal.
- **Les trades déjà envoyés** (2.17.14) : une fois par 10 min au plus, les listes Outbound, Inactive et
  Completed (3 requêtes) ; le détail des 15 plus récents encore absents de `sentLog` est lu (cache des fiches
  d'abord, deux à la fois) puis gardé. Envoyé par moi = pas vu sur le flux Inbound de RoNote **et** ma propre
  offre en premier (vérifié le 18 nov. sur un trade en cours lu en v1 et 35 trades lus en v2,
  `participantAOffer` ; aucun trade reçu disponible pour un contre-exemple).
- **L'ajout rapide**, relevé sur la vraie page le 18 nov. : un objet de « Your Inventory » est un
  `.trade-inventory-card` (role=button, dans le premier `.trade-inventory-panel`), sa vignette est **dans un lien**
  vers l'objet. React l'ajoute sur `onKeyDown` (Entrée) ou sur un vrai clic souris, **pas** sur un `click()`
  simulé. On envoie donc Entrée à la carte. Absent de la page affichée (inventaire paginé) : le bouton « Search »
  ouvre un `input[type=search]` filtré côté serveur (~1 s), on y tape le nom, on ajoute, on remet la valeur
  d'avant. Arrivée vérifiée en comptant les `.trade-request-item` qui ont un `.thumbnail-2d-container` (les
  cases vides ont la même classe). Mesuré : 0,2 s sur la page, ~1 s par la recherche.
- **Déjà dans l'offre** (2.17.15) : les boutons « Remove <nom> » de l'offre Roblox disent ce qui y est ; un
  `MutationObserver` sur la seule `.trade-request-window-offer` (pas sur la page) remet les coches à jour, 80 ms
  après le dernier changement ; un second clic clique ce bouton. Le rattrapage n'est attendu que si la liste
  est vide ; sinon la réponse porte `refreshing` et la page redemande une seule fois 6 s plus tard. Un
  effacement (`clearSent`) incrémente `gen` : un rattrapage en cours n'écrit plus rien.
- **Counter** (2.17.16) : `hook.js` traite `…/trades/{id}/counter` comme `…/trades/send` (testé avant `TRADE_RE`,
  qui accepte « /trades/123/… ») ; `TRADE_WITH` reconnaît aussi « Counter (offer|trade) (with|to) … » ; sur
  `/trades`, le partenaire est lu sur la page (un tour sur trois tant que l'écran n'est pas ouvert, gardé par
  adresse). **Non vu sur la vraie page** : aucun trade reçu disponible le 18 nov. pour ouvrir un counter.
- **Copies multiples** (2.17.17, relevé sur la vraie page) : une copie mise dans l'offre devient
  `.trade-inventory-card.is-unavailable`, comme une copie en hold (qui porte en plus le texte « Holding ») ;
  la carte suivante encore libre est donc la copie suivante. L'offre a un bouton « Remove <nom> » par copie :
  on les compte (pastille) et on clique le dernier pour en retirer une. Les clics passent par une file
  (deux clics = deux copies) ; la recherche reste ouverte 1,5 s après un ajout et un 2e clic la reprend ;
  l'attente des résultats s'arrête dès qu'une carte de l'objet est affichée. Mesuré sur la vraie page :
  1,0 s (recherche), 0,16 s (copie suivante), décision immédiate quand plus aucune n'est libre.
- Aperçu hors extension, inventaire et offre simulés : `tools/preview/sent-history.html`.


## Le filtre par items (Profils, Deals, Robux, 2.17.19)

`src/popup/itemfilter.js`, partagé par les trois vues (une clé localStorage par vue : `ronote.itemfilter.<vue>`).
Les suggestions viennent de `ronote:catalog-search` (la table Rolimon's déjà chargée par le worker), 180 ms après
la dernière frappe, une seule recherche à la fois (une réponse dépassée est jetée) ; elles se redessinent seules,
sans toucher à la liste. Une carte passe si elle contient au moins un des items choisis du bon côté : un `Set` des
ids (asset et bundle), avec un secours par nom exact (une face peut porter l'ancien id d'asset chez Neuronal et
l'id de son bundle dans le catalogue). Profils : « possède » = `offering` + `last.got_items`, « cherche » = `wanting`.
Les puces des items choisis restent visibles filtres repliés ; le champ et le côté sont dans le panneau.

## Vérification en deux étapes (contre-offre, Accepter)

Quand Roblox exige la 2SV, l'envoi répond **403** avec trois en-têtes : `rblx-challenge-id`,
`rblx-challenge-type` (`twostepverification`) et `rblx-challenge-metadata` (JSON en base64 : `userId`,
`challengeId` *interne*, `actionType`). Avant, `apiPost` ne lisait que le corps et affichait une erreur.

Le protocole, le même que le site :

1. `apiPost` lit le défi (envoi direct ou relais d'onglet) et lève `ApiError` avec `challenge = { id, type, meta }`.
   Si l'envoi direct a déjà le défi, on **ne relaie pas** : le relais en ouvrirait un second.
2. `twoStepStart` lit `GET twostepverification…/v1/users/{uid}/configuration` (mode principal) ; pour l'e-mail et
   le SMS, `…/challenges/{media}/send-code`. Clé de sécurité ou mode inconnu : on retombe sur l'ancien comportement
   (le trade s'ouvre sur roblox.com).
3. Le service worker garde la requête en attente 5 min en mémoire (`twoStepPending`) et rend `{ twoStep: { key, media } }`.
   Le popup affiche le champ du code (envoi automatique au 6ᵉ chiffre).
4. `ronote:2sv` → `twoStepFinish` : `…/challenges/{media}/verify` donne un `verificationToken`, puis
   `POST apis.roblox.com/challenge/v1/continue` valide le défi.
5. On rejoue la contre-offre avec les trois en-têtes (`rblx-challenge-metadata` = base64 de
   `{ verificationToken, rememberDevice: false, challengeId, actionType }`).

Code accepté mais action refusée ensuite (12 déc.) : `ronote:2sv` marque l'erreur du rejeu `codeOk`, et `failText`
(`popup/twostep.js`) affiche « Ton code est bon, mais Roblox refuse le trade : … » dans les trois endroits (zoom, liste,
éditeur). Un mauvais code (`badCode`) ou un défi expiré ne portent jamais ce repère.

Accepter suit le même chemin : `askTwoStep` garde le message d'origine, `ronote:2sv` le rejoue tel quel avec les
en-têtes. Côté popup, l'éditeur de contre-offre a son panneau ; Accepter ouvre `popup/twostep.js` (une petite
fenêtre par-dessus le zoom). Le code ne part que vers Roblox ; rien n'est stocké. L'aperçu du popup simule le défi avec `?challenge=1`
(`?challenge=email` pour l'e-mail) : `123456` passe, tout autre code est refusé.


## La page de trade refaite par Roblox (2.19.1, 4 déc.)

Roblox a remplacé sa page de trade par une application React (`Trades.js`, `#trades-web-app`). Relevé le 4 déc. en
lisant ce script et la vraie page, **sans rien envoyer** :

- **Rien n'a changé** dans les adresses ni dans les corps : `POST trades.roblox.com/v2/trades/send` et
  `…/v2/trades/{id}/counter` avec `{ senderOffer, recipientOffer }` (`userId`, `robux`,
  `collectibleItemInstanceIds`) ; `POST /v1/trades/{id}/accept` et `/decline` ; `GET /v1/trades/{type}`,
  `/v2/trades/{id}`, `/v2/users/{id}/tradableItems`, `/v1/users/{id}/can-trade-with` (le site lit aussi la v2,
  qui rend `currencyTransferEligibility`). Les classes de la page (`.trade-inventory-card`, `.trade-request-item`,
  `.trade-request-window-offer`, `.trade-row`, `.trade-list-detail-offer`, `.trade-buttons`…) sont toujours là.
- **Écritures signées** : la balise `meta[name="hardware-backed-authentication-data"]` met `trades.roblox.com`
  (et presque toutes les API) dans `boundAuthTokenWhitelist`. Le client HTTP du site joint à chaque écriture
  `x-bound-auth-token`, signé par une clé non exportable du navigateur. `relayPost` s'exécute donc dans le monde
  de la page (`world: 'MAIN'`, repli sur le monde isolé si le navigateur refuse) et demande l'en-tête à
  `CoreRobloxUtilities.boundAuthTokensHttpUtil.buildConfigBoundAuthToken({ url, method, data })`, la fonction
  que le site appelle lui-même. L'extension ne lit jamais la clé. Le jeton CSRF vient de `meta[name="csrf-token"]`.
  L'envoi direct du service worker ne peut pas porter cet en-tête : s'il est refusé, le relais prend la suite.
  Refus direct (401/403) puis succès par l'onglet : l'hôte entre dans `tabFirst` (mémoire du worker) et ses
  écritures suivantes partent d'abord par l'onglet (2.19.4) ; sans onglet qui réponde, le chemin direct reste tenté.
- **Vérification des trades (code 23, `TradeFrictionEncountered`)** : plus d'en-têtes `rblx-challenge-*`. Le site
  fait `POST /v1/trade-friction/two-step-verification/generate` (le corps est l'identifiant du défi, une chaîne),
  la 2SV habituelle avec `actionType: 'ItemTrade'`, puis `POST …/redeem { challengeToken, verificationToken }` et
  renvoie le trade sans en-tête. RoNote suit le même chemin (`challenge.type = 'tradefriction'`) dans le panneau de
  code existant ; « renvoyer le code » garde le même défi. Le code 23 n'est pas rejoué depuis un onglet : il vaut
  pour le compte.
- **Restriction économique** : `send`, `counter` et `accept` peuvent répondre **200** avec
  `{ FailureReason, ExpirationTimeInMinutes }` sans créer de trade. `economicRestriction` en fait une erreur.
- **Numéro du trade créé** : le site lit `tradeId` dans la réponse ; `createdTradeId` prend `tradeId`, puis `id`.
- Les numéros de trade ont maintenant 14 à 16 chiffres (mesuré : tous sous `Number.MAX_SAFE_INTEGER`).

Non vérifié pour de vrai : un envoi réel (aucun trade envoyé pendant le relevé), le texte exact du refus du code 23,
et si Roblox refuse déjà une écriture sans `x-bound-auth-token`.


## Synchro entre appareils (`common/sync.js`, refaite le 8 déc.)

- Option `syncDevices`, **locale** à chaque appareil (comme le consentement Neuronal, voir `LOCAL_ONLY`) et
  désactivée d'office. Passe par `storage.sync` du navigateur : aucun serveur à nous.
- **Pourquoi refaite.** L'ancienne mettait tous les réglages en un bloc (`cfg0..cfgN` + `cfgMeta`), « le dernier
  qui écrit gagne ». Trois défauts réels : (1) un PC resté éteint qui changeait un seul réglage renvoyait son vieux
  bloc entier et défaisait tout ce qui avait changé ailleurs ; (2) le navigateur synchronise clé par clé, donc
  `cfgMeta` pouvait arriver avant les morceaux : l'autre PC adoptait l'ancien bloc, notait la nouvelle date, et
  ignorait ensuite les bons morceaux ; (3) l'envoi attendait 1,5 s dans un `setTimeout` : un service worker
  endormi avant perdait le changement pour de bon.
- **Une clé par réglage** : `cfg:<nom>` = `{ v, at }`, ou `{ z, at }` (compressée en deflate-raw au-delà de
  8 000 octets, comptés en UTF-8 comme le navigateur), ou `{ zp, h, at }` + `cfg:<nom>#0..11` (compressée et
  découpée ; `h` est l'empreinte FNV du tout : tant que les morceaux arrivés ne sont pas ceux du même envoi, le
  réglage est laissé en attente, ni adopté ni renvoyé). Si le lot est refusé (quota), chaque réglage est renvoyé
  seul : un réglage trop gros ne bloque jamais les autres. Une clé arrive entière ou pas du tout ; deux PC qui
  changent deux réglages différents gardent les deux. Pour un même réglage, `at` le plus grand gagne ; à égalité
  (rarissime), la plus grande valeur, pour que les deux PC décident pareil.
- **Horloge hybride** : un changement fait ici est daté `max(maintenant, plus grande date vue + 1)` (`cfgClock`).
  Un PC dont l'horloge retarde passe quand même devant un changement qu'il a déjà reçu.
- **Les dates** (`cfgStamps`) sont écrites dans la même `storage.local.set` que les réglages (`writeSettings`,
  `state.js`) : sinon un réglage changé sans date passerait pour plus vieux que celui d'un autre PC et serait
  défait. Seule la part qui voyage compte : une vignette rafraîchie ne date pas la liste de joueurs.
- **Les listes** (favoris, ignorés, plus tard, Watchlist : `LISTS`) se fusionnent élément par élément, à trois :
  ici, la synchro, et `cfgBase`, la dernière version lue identique des deux côtés. Un ajout d'un côté et un ajout
  de l'autre restent, un retrait se propage. `cfgBase` n'avance PAS à l'envoi : la synchro du navigateur garde la
  dernière écriture, et si un autre PC écrit au même instant, notre ajout doit encore passer pour « à nous » au
  tour suivant. Le prix : un retrait peut revenir une fois dans ce cas, jamais un ajout ne se perd.
- **Un verrou** (`settingsLock`) : `saveSettings`, `replaceSettings` et `syncNow` passent un par un ; un réglage
  changé pendant une synchro n'est jamais écrasé par elle. `saveSettings(cur => patch)` lit sous le verrou : les
  ajouts et retraits du service worker (ignorer, favori, Watchlist, « plus tard ») partent de la liste à jour.
- **Rien ne se perd** : `cfgDirty` dit qu'il reste à envoyer. Écrit avant l'envoi, effacé après ; le réveil
  suivant (alarme du sondage, démarrage) renvoie. Un refus de la synchro (quota) laisse `cfgDirty` vrai.
- **Rejoindre** (`syncJoined` absent : première fois, ou option recoupée puis remise) : ce que la synchro a gagne,
  sans regarder les dates d'ici, sauf les listes, qui s'additionnent ; les réglages qu'elle n'a pas partent d'ici.
  Toute écriture qui coupe `syncDevices` (l'option, une remise à zéro, un import) efface `syncJoined` : sinon des
  réglages remis à zéro, datés de maintenant, écraseraient ceux des autres PC à la réactivation.
- **Réception** : `storage.onChanged` (zone `sync`, clés `cfg:`) attend 300 ms de calme, les clés d'un même envoi
  arrivant l'une après l'autre, puis `syncNow` adopte et applique (langue, alarme, panneau, badge).
- **Ancien format** : lu une fois s'il n'y a encore aucune clé `cfg:`, converti en entier, puis effacé (avec
  `notifSync`). Un PC encore en 2.19.12 ou avant ne voit plus les changements des autres tant qu'il n'est pas à
  jour (le store met à jour en un jour au plus).
- **Notifications** : chaque appareil écrit sa clé `notif:<appareil>` `{ id: { at, done? } }`, 60 ids sur 3 h ;
  plus de table commune que deux PC réécrivaient en même temps. `emit()` saute les trades déjà notifiés par un autre
  appareil ; un clic ou une fermeture à la main pose `done`, et les autres effacent la notification. La clé d'un PC
  muet depuis 3 h est retirée par le suivant qui écrit. Les écritures de sa clé passent une par une (deux fermetures
  au même instant ne s'effacent pas). Deux PC qui vérifient à la même seconde peuvent encore sonner
  tous les deux : accepté, rien ne peut l'éviter sans serveur.
- **Limite acceptée** : un même réglage simple (la langue, un délai) changé sur deux PC avant que l'un ait reçu
  l'autre : le dernier changement gagne, c'est voulu.
- `tools/test-sync.mjs` rejoue tout avec deux PC simulés (38 cas, dont deux envois au même instant, une liste
  non latine de 500 joueurs, des morceaux arrivés dans le désordre, l'ancien format).

## L'aiguilleur des scripts de contenu (`RoNoteRoute`, `content/tradedom.js`)

- Avant le 26/11, `trade-delta`, `trade-list`, `scrape`, `item-page`, `profile-card` et `friends-menu` observaient
  tout le document de **chaque** page de roblox.com et ne faisaient rien hors de la leur. Le navigateur créait
  quand même un relevé par mutation pour chacun ; `trade-delta` suivait en plus chaque texte et attribut du site.
- `RoNoteRoute.watch(observer, want, opts, onChange)` ne branche l'observateur que si `want()` est vrai et le
  débranche sinon. Une seule minuterie (1 s, onglet visible) plus `popstate`, `hashchange` et l'API Navigation
  suivent l'URL pour tous les scripts. `onChange` sert à se remettre à jour ou à nettoyer en partant.
- Chaque script garde un repli (`observe` direct) si `RoNoteRoute` manque. `tradedom.js` doit rester premier
  dans son groupe du manifeste (c'est déjà la condition de `RoNoteDom`).
- `play-button` et `nav-players` restent sur tout le site (jeux et barre partout), mais groupent déjà leur travail.

## Objets partis de l'inventaire : la carte et le zoom du popup (13 déc.)

L'éditeur de contre-offre (`counter-match.js`, `adopt`) et la page de trade Roblox (`ronote:trade-gone`,
`goneItems`) savaient dire qu'un objet n'est plus chez son propriétaire ; la carte du popup, non. Elle réutilise
`ronote:trade-gone` (`askGone` dans popup.js) :

- une demande par trade **ouvert** (Reçus, Envoyés) et par ouverture du popup (`goneSeen`), l'une après l'autre
  (`goneChain`), et seulement quand la carte est évaluée, donc à l'écran ou presque (l'évaluation suit déjà le
  défilement). Le worker garde les inventaires 1 à 3 min (`collectiblesOf`) : le mien est presque toujours déjà là,
  il reste une lecture par partenaire ;
- la réponse pose `gone` sur les objets de l'analyse (`markGone`, par position), et tout ce qui les dessine suit :
  `itemClasses`, `tilesHtml` (carte), `zoomTile` (zoom), `itemTitle` (infobulle) ;
- le message porte `popup: true` : le réglage `pageDelta` ne coupe que la page Roblox ;
- inventaire privé ou incomplet : rien n'est marqué. Le bouton Accepter n'est pas grisé : un inventaire vieux de
  3 min peut se tromper, et Roblox refuse de toute façon un trade mort.

## Les compteurs de l'accueil (1er déc., revus le 13 déc.)

**13 déc. : trois compteurs sur 24 h glissantes, qui choisissent le bloc dessous.** Reçus, Envoyés, Terminés
(`.h-segs`, `renderHome`) : Reçus et Terminés se comptent dans le journal, Envoyés avec `sentWindow` (la même
fenêtre que la limite de Roblox, donc sans les contre-offres). `homeSeg` (variable du popup, remise à Reçus à
chaque ouverture, pas enregistrée) dit lequel est choisi : Reçus → « À traiter », Envoyés → la jauge et les
trades suivis, Terminés → les trades conclus sur 24 h. `keepWithToday` garde donc 24 h glissantes et plus
« depuis minuit » ; « Alertes filtrées » et « Réévaluations » suivent la même fenêtre. Ce qui suit date du
1er déc. et reste vrai, à la fenêtre près.

« Reçus / Conclus aujourd'hui » se comptaient dans le journal (`history`), de minuit à minuit en heure locale.
Deux coupes leur faisaient perdre des trades : le popup ne recevait que les 100 derniers événements
(`uiData`), et `pushHistory` coupait le journal à `historyLimit`. Les trades filtrés et les réévaluations
y prennent aussi de la place. `keepWithToday` (`common/state.js`) garde toujours tous les événements du
jour, aux deux endroits. Le journal peut donc dépasser sa taille le temps d'une journée.

La liste `Completed` de Roblox est triée par date de **création** (vérifié le 1er déc. sur un vrai compte) :
un trade créé il y a quelques jours et conclu aujourd'hui peut être loin dans la liste. `stepCompleted`
en lit donc 100 au lieu de 25 (un seul appel dans les deux cas).

## Value changes (`popup/vchanges.js`, 1er déc.)

Ni Rolimon's ni RoUtility ne publient l'historique de leurs révisions : RoNote les relève lui-même. À chaque
nouvelle table (toutes les 5 min), `roli.js` compare les values à la précédente et garde ce qui a bougé
d'au moins 3 %, sur 7 jours (`roliChanges` ; `routilityChanges` via `diffRu` pour RoUtility). Conséquence :
la liste commence le jour où RoNote tourne, et RoUtility n'est suivi que si sa table est lue, c'est-à-dire
si `valueSource` l'utilise ou si l'onglet est ouvert avec la permission routility.io accordée.

## Limites par accès (27 déc.)

`premiumService(...clés)` lit les services du jeton. Mass send : `deps.freeCap` coupe à `FREE_DAY` (50) offres par 24 h sans
`discovery` ni `bundle`, comptées dans `massSent` (les trades faits à la main n'y sont pas) ; `job.quota = { free }`.
Vente en lot, vente rapide et relais des trade ads : `premiumElite`. Neuronal refuse aussi le relais (`tradeads_server`) ;
le reste est un verrou d'interface.

## Tracker (`popup/tracked.js`, 26 déc.)

`GET/POST /ext/v1/tracked` (Neuronal, `18qbfg_ronote_suivi.py`), ouvert à Tracker (1 compte) et Elite (2). Le POST rend le
nouvel état entier : l'écran n'a rien à recalculer, et un réglage vaut aussi sur Discord. État gardé 1 min en mémoire
(`tracked`, VOLATILE). Les heures des habitudes arrivent en UTC et sont converties ici (`localSpan`). Pas de notification
du navigateur : les alertes partent déjà en message privé Discord, elles feraient doublon.

## L'encart de l'éditeur d'avatar : retirer et annuler (24 déc.)

L'éditeur garde la tenue dans un contexte React et l'enregistre entière (`PATCH /v4/avatar`, par `fetch` depuis
décembre). Un retrait par une requête de RoNote serait donc effacé à son prochain enregistrement. `hook.js` (monde
MAIN) retrouve le contexte (`setWearingAssets` + `removeAsset`, et `currentlyWornAssetsList`) en parcourant l'arbre
React depuis la racine (~1 ms) **à chaque ordre**, jamais gardé : ses fonctions portent la tenue du rendu où elles
sont nées. `avatar-plus.js` (monde isolé) envoie `avatar-edit` et reçoit `avatar-edited`. Contexte introuvable :
rien ne change et l'encart le dit. « Annuler » a un seul cran ; il s'efface dès qu'un changement vient de l'éditeur,
sauf si ce changement a fait tomber le plus ancien accessoire (`avatar-full`). Les values viennent de
`ronote:item-values`, sans requête en plus. Les ordres passent un par un (`turn`) : deux clics rapides partiraient
sinon de la même tenue. La réponse porte la tenue de l'éditeur, l'encart ne la redemande pas.

**La recherche.** `avatar.roblox.com/v1/avatar-inventory` (l'adresse de l'éditeur lui-même) rend nom, type et date par
pages de 100, mais ne sait pas chercher : tout est lu au premier usage, en quatre suites parallèles (28 pages pour
2 400 items), gardé en mémoire de la page et affiché à mesure. Les tenues et les têtes (`Outfit`) n'y sont pas : elles
ne se mettent pas comme un item. La colonne de gauche est `sticky` ; son parent ne contient pas ses flottants, d'où le
`flow-root` posé par RoNote.

**L'aperçu 3D plus vite (24 déc.).** Mesuré : Roblox met 7 à 8 s à dessiner une tenue neuve (5 s en 2D) ; l'éditeur
y ajoutait 1 s d'attente, des essais espacés et un cadre vide. `hook.js` suit la tenue (`GET` puis chaque `PATCH` de
`/v4/avatar`) et demande son dessin à `POST /v1/avatar/render` dès le clic. Même modèle et même caméra que
`users/avatar-3d` ; l'ordre des items ne compte pas, leur `meta` si ; une tenue déjà dessinée répond en 0,2 s. La
minuterie de l'éditeur (`setTimeout(…, 1000)`, reconnue à sa forme) n'est rendue qu'une fois le modèle prêt, puis sa
requête `avatar-3d` reçoit l'adresse connue. Une tenue déjà vue : 0,14 s. Limite de Roblox vers 30 demandes par
minute, d'où 20 au plus, 8 pour les survols, et une minute de pause après un refus : l'éditeur fait alors comme avant.
En 2D, rien n'est changé (le rendu à l'essai n'a pas le fond).

**Assembler sans Roblox.** Le modèle est un OBJ en morceaux (`g Handle6` = un accessoire). Deux tenues lues qui ne
diffèrent que d'un accessoire rigide (types 8, 42 à 47) donnent son morceau (`learn`) ; `compose` l'ajoute ou l'enlève
ensuite à un modèle déjà lu, en 20 ms. Vérifié sur de vrais modèles : 19 940 faces sur 19 940 identiques à celles de
Roblox. Les morceaux valent pour un même corps (couleurs, tailles, cheveux, vêtements) ; cheveux et vêtements
changés, ou plus d'un morceau d'écart : on ne devine pas, Roblox dessine. Tout vit dans la page, avec un plafond
(6 modèles, 24 morceaux, 4 assemblages), et « Redraw » vide tout.

## L'aperçu 3D des miniatures d'avatar (`flex/avatar3d.js`, 1er déc.)

`thumbnails.roblox.com/v1/users/avatar-3d` (avec la session) rend un JSON sur le CDN : `camera` (position,
fov), `aabb`, et les empreintes d'un `.obj`, d'un `.mtl` et des textures. Une empreinte devient une adresse
`https://t{n}.rbxcdn.com/{empreinte}`, avec `n` = (31 XOR chaque caractère) % 8. Un petit rendu WebGL dessine le
modèle, sans bibliothèque.

La caméra du JSON est celle de la miniature corps entier pour les réglages **enregistrés** (vérifié : son fov
est celui enregistré). `cameraFor` en déduit la caméra neutre (angle, élévation, distance × tan(fov/2)) puis
applique les curseurs : avec les valeurs enregistrées, on retombe exactement sur la caméra de Roblox
(`tools/test-avatar3d.mjs`). La tête est une approximation (centre à ~4,5 studs des pieds). La pose de
l'emote n'est pas dans le modèle : seul le « Rendu Roblox » la montre.

**Studio Avatar (7 déc.).** La fenêtre de réglage injectée dans roblox.com/my/avatar (shadow DOM, ~250 lignes)
est partie : le bouton ouvre le Studio Flex en mode `avatar` (`flex/avatar.js`). Les appels Roblox passent par le
service worker (`ronote:avatar` : `load`, `thumb`, `meta3d`, `save`, `reset`), qui **borne** les réglages avant de
les écrire (FOV 15–45, rotation ±60, distance 1–2 corps / 0,5–2 tête). Le JSON 3D est lu avec la session par le
service worker ; ses fichiers (`.obj`, textures) et le rendu PNG se lisent directement sur le CDN, qui répond
`Access-Control-Allow-Origin: *`. `cameraFor` reçoit toujours la caméra enregistrée **au moment où le JSON a été
lu** (`metaSaved`) : après un enregistrement, le modèle n'est pas relu et l'aperçu reste juste.

La carte avatar n'est pas une image figée : `S.motion.frame(canvas, t)` la redessine à la taille demandée
(`fgAt` dans `flex.js`, quelques toiles gardées par largeur). L'aperçu la dessine à sa taille d'écran, l'export en
pleine définition. Un fond fixe avec un avatar qui tourne (360°, modèle 3D) ou flotte suffit à rendre la vidéo et
le GIF possibles (`anim()`, `periodOf()` : la période du fond animé, sinon 6 s). Les réglages de mise en scène
sont dans `storage.local.avatarStudio` et ne partent nulle part.

**Studio photo.** C'est l'onglet principal : un studio à soi, rien n'y part chez Roblox. Sa caméra 3D est
libre (`photoCam` : rotation, élévation, objectif) ; `cameraFor` accepte pour cela une élévation `pitch` en
degrés (sans, il garde celle de la miniature Roblox). L'éclairage est posé en 2D sur la silhouette (`lit` : la
couleur de la lumière côté source, une ombre douce à l'opposé, en `source-atop`) : il marche pareil sur le
modèle 3D et sur le rendu Roblox. Les images importées sont réduites à 1024 px, gardées en WebP dans
`storage.local.avatarLayers` (`unlimitedStorage`), et dessinées devant ou derrière l'avatar ; un geste sur la
carte attrape celle sous le curseur, sinon l'avatar (`grab`, `pickAt`). Filtre, vignettage et grain portent sur
l'image entière, fond compris : `flex.js` assemble toutes les images (aperçu, PNG, vidéo, GIF) par `render()`,
qui appelle `S.motion.post` après `compose`. Le format Profil arrondit l'aperçu en CSS ; l'export reste carré
(Discord et Roblox coupent eux-mêmes en rond).

**La pose d'une emote, « prêtée ».** Le modèle 3D de Roblox est figé (pas de squelette ni d'animation) et
aucune API ne dessine une pose sans l'enregistrer : `borrowPose` (service worker) enregistre l'emote sur la
miniature, attend le nouveau rendu (30 s au plus), puis remet **exactement** les réglages d'avant (ou ceux de
Roblox par défaut), avec une seconde tentative. Tout se passe dans le service worker : fermer le Studio en
cours de route n'empêche pas la remise ; si elle échoue quand même, le Studio le dit. La pose est gardée en
WebP dans `storage.local.avatarPoses` (16 au plus) : la reprendre ne réécrit rien chez Roblox. Une pose est une
image, elle ne tourne pas en 3D.

**Le cadrage Tête : un buste posé sur le bas.** Une image de tête coupe la silhouette sous les épaules (le bas
de la silhouette mesurée touche le bas de l'image). Placée au centre, cette coupe tombait en plein cadre : `place()`
la cale sur le bas de la carte (elle sort du rond de la photo de profil), et Hauteur n'a plus de course. Les rendus
de Roblox sont rognés serrés (un chapeau coupé en haut ou sur un côté) : `softenCuts` efface ces bords-là en
dégradé avant le contour lumineux, qui sinon soulignerait la coupe.

**Le rendu de l'avatar est gardé (`avatarSprite`).** Éclairé, avec son contour lumineux (un `shadowBlur`, coûteux)
et son reflet, il n'est refait que si sa clé change (caméra, taille, lumière, couleur…). Un fond animé, des
étincelles ou un flottement le redessinent tel quel : seule la rotation à 360° refait la 3D à chaque image.

Le placement part de la **silhouette mesurée** (`bounds` : les pixels opaques d'une réduction 96 × 96, une
mesure par cadrage ou par rendu), pas de l'image carrée : les rendus Roblox et 3D ont des marges qui changent
avec la caméra. `x` et `lift` (−100…100) parcourent la course qui laisse la silhouette dans le cadre, l'ombre se
pose sur ses pieds. Un changement glisse en 320 ms (`glide`, `settling()` fait repeindre le Studio pendant ce
temps) ; un glisser sur la carte est direct. Le format seul refait la carte ; le reste se repeint sur place, une
fois par image au plus, sans le flash de changement de fond.

`content/avatar-plus.js` ne garde que la carte « Porté ». L'ancre (le lien « Redessiner ») est cherchée au plus une
fois par image (rAF), et plus du tout une fois l'encart en place : avant, chaque mutation du DOM relançait un
`querySelectorAll` sur toute la page, et l'éditeur de Roblox en fait des centaines par seconde.

## Trade ads : redessiner sans tout recréer (`morph`, 2 déc.)

L'onglet Trade ads est un seul gabarit HTML redessiné à chaque clic. En `innerHTML`, chaque clic recréait
les ~60 lignes d'items : la liste (qui défile dans sa propre zone de 220 px) remontait en haut, les
vignettes se rechargeaient, et le champ de recherche perdait son curseur. `morph(root, html)`
(`common/fluid.js`) compare l'ancien DOM au nouveau **par position** et ne touche qu'aux nœuds qui changent.
C'est suffisant parce que le gabarit est toujours le même ; une liste qu'on réordonne demanderait des clés.
Les écouteurs sont délégués sur `listEl` : rien à rebrancher. `save()` affiche d'abord le résultat de
`sanitize()` (le même nettoyage que le worker), puis reprend la réponse du worker, mais seulement celle du
**dernier** enregistrement : sinon, sur deux clics rapides, la réponse au premier effacerait un instant le second.

## RoOp refait pour le web (`content/roop.js`, 2 déc.)

Le serveur ne connaît que les commandes Discord : `POST /ext/v1/roop` les rejoue et capture ce qu'elles
« postent » (embeds, images). Pour des fiches vraiment web, RoOp ne passe plus par là pour l'essentiel. Il
appelle les messages du worker qui existaient déjà : `catalog-search`, `item-page`, `item-history`,
`item-market`, `neuronal` (fiches item / joueur de l'API extension), `search-user`, `player`,
`player-history`, `player-faces`, `presence`, `wl-set`, `keep-user`. Seuls les ventes (`/sales`), le prix en
dollars (`/dollars`) et les outils globaux (top projected, offsales, lasttrades, adurite) passent encore par
le serveur, faute d'équivalent ; leurs cartes sont redessinées (`serverCards`, sans emoji ni markdown).
`roop.js` est un script de contenu classique (pas de module) : il expose `RoNoteRoop.create()`, que
`chat.js` pose sur le panneau Chat. Les shadow roots sont fermés : pour le tester, utiliser
`tools/preview/chat.html` (faux worker, vraies vignettes en `data:`).

**Les bulles** (chat replié, 28 déc.) : 48 px, à 16 px du bord, forme `--rn-chat-r` (4 px pour 2008). Le compteur de non lus (`.react-chat-dialog-unread-badge`, et le deuxième enfant du titre
« Chat »), le point de présence et la croix sont ceux de Roblox, remis en place en CSS : l'ancien habillage les cachait.

## Neko, et les thèmes clairs (`common/clair.css`, `neko.css`, `neko.js`, 28 déc.)

- **`clair.css`** : le popup et les réglages sont écrits pour un fond sombre ; ce fichier reprend leurs couleurs écrites en dur, pour Roblox 2008, Roblox 2017 et Neko. Un thème clair
  de plus : ses jetons (`--on-accent`, `--win-soft`, `--loss-soft`…), sa feuille, et une ligne dans `LOOKS` (skin.js).
- **Neko** : l'onglet ouvert est la goutte de glass.js avec des oreilles ; `neko.js` fait la patte du clic, ses trois cœurs, et habille les photos.
- **Les oreilles** (`common/ears.js`, partagé par le popup et Roblox) : la photo est relue en 40 × 40, la couleur dominante du haut (le tour d'abord, là où l'oreille touche) devient celle de l'anneau et des
  oreilles, dessinées en SVG et posées dans `--nk-ear`, `--nk-fur`, `--nk-ink`, `--nk-soft`, `--nk-w`. L'oreille n'a pas de trait à la base : elle se fond dans l'anneau. Un écouteur `load` en capture attrape chaque
  photo qui arrive, aussi dans les panneaux fermés. Photo illisible : `oreille-blanc.svg`. Sur Roblox, `ears()` et les listes `HEAD`, `self`, `row` : y ajouter le sélecteur d'un avatar oublié. `nekoPage()` (page-glass.js), page claire
  forcée comme en 2008. `cat()` y donne des oreilles à un bouton, une puce ou une carte : deux pseudo-éléments de sa couleur sur son arête du haut (il faut `overflow: visible`). Le gain et la perte y sont vert et orangé : du rouge se perdrait dans le rose.
- **Roblox 2017, ses mesures** : lues dans la feuille du site d'avril 2017 (page du Fedora dans la Wayback Machine, `leanbase.css` encore en ligne) : fond #e3e3e3, barre #0074bd, bleu #00a2ff, vert #02b757, ombre
  `0 1px 4px rgba(25,25,25,.3)`, coins 3 px. Le gris des libellés (#b8b8b8) et les petits prix sont un peu foncés pour rester lisibles. Police : `assets/dix-sept/*` (Source Sans, latin, 3 × 14 Ko, OFL, renommée
  car « Source » est un nom réservé), servie aussi à Roblox (`web_accessible_resources`) sous le nom de ses polices à lui. Votes : `vote()` lit le pourcentage et pose `--rn-v`, le CSS dessine les cinq segments.
- **Roblox 2017** (`y2017.css`, `page17()`) : pas de moteur ; une seule image, le film de sa tuile (`tools/themes-3d/2017.py`). « Hello » remplace le titre de l'accueil par du CSS (`me17()` : ton nom et ta photo, déjà dans la
  page ; rien en mode anonyme). Titres en Source Sans Pro si elle est installée, sinon Segoe UI.
- **La 3D** : `tools/themes-3d/neko.py` (surfaces lisses par distances signées) donne la tuile et `assets/neko.webp`, le chat détouré ; `stickers.py`, les autocollants d'`assets/neko/`. Tout se refait avec `faire.py`.

## Une icône par thème (`tools/icones.py`, 28 déc.)

- Tout sort de `python tools/icones.py` : `src/icons/<thème>.svg` (pages), `<thème>-16/32.png` (barre du navigateur), `icon16` à `icon128.png` (fixes, couleurs de Neuronal) et les images de
  `store-assets/`. Un thème de plus : une ligne dans `THEMES` du script.
- Barre du navigateur : `wearIcon()` (service-worker.js), au réveil et à chaque changement de réglages ; le navigateur oublie `setIcon` en se fermant. Pages : `<img data-logo>`, tenu par skin.js.
- Le store, la page des extensions et les notifications lisent des fichiers fixes : ces endroits ne peuvent pas suivre le thème.

## Les curseurs de thème (`rnCursor`, common/cursors.js, 28 déc.)

- `SETS` : dix états par thème (`arrow hand press text grab hold no wait cross help`), chacun `[SVG 32 × 32, x, y]`. 32 pixels au plus : au-delà, Chrome remet le sien au bord de la fenêtre. Classique garde
  ceux du système. Les pixels de 2008 sont des grilles de lettres (`pix`), les mains deux passes de traits (`hand`). Réglage `themeCursor`.
- Une variable par état. Dans le code de RoNote, écrire `cursor: var(--rn-hand, pointer)`, `var(--rn-grab, grab)`, `var(--rn-no, not-allowed)`…, jamais le mot seul. « Appuyé » et « interdit » ne posent pas
  `cursor` : ils remplacent `--rn-hand` sur l'élément, donc ils passent aussi dans les feuilles qui écrivent leur propre `cursor`. La variable descend jusque dans les panneaux fermés. Sur Roblox, la liste `CLICK` couvre presque tout ce
  qui se clique (6 751 éléments sur 6 773 mesurés sur l'accueil).

## L'arrière-plan (`options/fond.js`, `common/skin.js`, `content/page-bg.js`, 28 déc.)

- **Une seule image en place**, `pageBgImage` (data: URL), qu'elle vienne de la galerie, de l'utilisateur ou d'une couleur : les pages ne lisent que ça. `bgLibrary` garde
  les huit dernières importées ; `pageBgName` dit laquelle de la galerie est choisie. Aucune ne quitte l'appareil (la synchro n'emporte que les réglages).
- **Un seul dessin** : `rnBackdrop.photo()` (skin.js) rend le calque pour RoNote, Roblox et l'aperçu. Voile, flou, saturation, zoom, cadrage. Dans RoNote, c'est
  `html::before` et l'attribut `data-fond`, posé par skin.js qui lit le stockage lui-même ; sur Roblox, `body::before`.
- **Une image pour deux fenêtres** (`frame()` dans page-bg.js, `beside()` dans skin.js) : la barre latérale ouvre un fil (`tabs.connect`, nom `ronote-beside`) vers chaque page Roblox
  de sa fenêtre ; un onglet qui se charge le demande par `ronote:beside`. Elle dit sa taille, la page calcule celle de l'ensemble (`whole`, en pixels de l'écran : les deux n'ont pas le même zoom) et la lui rend.
  Le calque fait cette taille des deux côtés (`--rn-bw`, `--rn-bh`), accroché à gauche dans la page, à droite dans la barre (`--rn-bl`, `--rn-bx`), toujours par le bas.
  À l'ouverture et à la fermeture la page change de largeur avant ou après le fil : on attend 1,5 s avant de recalculer, et un écart de moins de 24 px est ignoré, donc l'image ne bouge pas.
  Même voile des deux côtés : `robloxVeil`, sauf si l'un est clair et l'autre sombre. Vérifié sur une vraie fenêtre Chrome (capture entière), pas dans Firefox.
- **Lisible** : le voile prend la couleur de fond du thème. Thème Roblox clair : 72 % au moins, son texte est noir. Menu et titres posés à même la page reçoivent un fond.
- **La galerie** : `python tools/fonds/faire.py` (numpy, tout est dessiné de zéro), 10 à 40 Ko par image.

## Tout le trade à l'écran (`FIT`, content/trade-delta.js, 28 déc.)

MYd devait dézoomer pour voir un trade entier. Feuille commune à **tous** les thèmes, Neuronal et Classique compris, posée au premier rendu du bandeau ; l'éditeur n'est pas concerné.
- Hauteur des images : `--rn-shot` = (fenêtre − `--rn-rest`) / 2, entre 64 et 126 px. `--rn-rest` est tout le reste de la page (690 px) ; un thème plus haut le relève (Neko 726, 2008 716), le mode RoUtility aussi (`html[data-rn-ru]`). Changer une marge d'offre = revoir ce nombre.
- Sous 830 px de haut les marges se resserrent, sous 700 px les boutons collés prennent un fond (`--rn-bar`, sinon le fond de Roblox).
- Mesuré : les deux offres, le bandeau et les boutons tiennent dès 720 px de haut avec 4 items de chaque côté au plus.
- Le bandeau est posé **entre** les deux offres (Roblox range son filet dans la seconde) et suit la largeur de la seconde (`follow`, ResizeObserver).
- La page d'un jeu : `game(carte, case, [arrondis])` (page-glass.js), une seule mise en page pour les cinq thèmes qui habillent Roblox ; chacun donne sa carte et sa case. `GAME` = les parties qui deviennent une carte (en verre, elles sont dans `SLAB`) : y ajouter celle que Roblox inventerait. Classique et Neuronal laissent la page de Roblox telle quelle.
- RAFK (dépôt cpu-alt/RAFK) : une ligne dans Réglages › Sur Roblox › Jeux (`#rafk-row`), deux liens (`NEURONAL.rafk`, GitHub). L'extension ne le lance pas et ne lui parle pas.
- Neuronal et Classique : `quietPage()`, les mêmes cartes aux couleurs du compte (`--rn-veil`), sous `html[data-rn-bg]` seulement. Sans image, Roblox reste tel quel.
- Item, communauté, transactions : `PARTS` (les parties qui deviennent une carte) et `parts(carte, case, [arrondis], bouton)`. Connecté, le graphique, les exemplaires et les vendeurs sont trois `.tab-pane` ; déconnecté, le graphique est seul dans `.tab-content`.
- Les cadres : `SLAB` et `desk()` (page-glass.js). Dans l'éditeur ils débordent de 14 px dans la gouttière, pour garder les 680 px de la grille.

## Liquid Glass (`common/skin.js`, `glass.css`, `glass.js`, `glass-core.js`, `content/page-glass.js`, 28 déc.)

- **Posé par-dessus Neuronal** : `uiTheme: 'glass'` garde `data-ui=neuronal` et ajoute `data-skin=glass`. `skin.js` est un script classique du
  `<head>` : il relit le dernier style de localStorage, donc la fenêtre s'ouvre sans éclair ; feuille et script ne sont chargés que
  sous ce style. Trois thèmes seulement (options/themes.js) : Neuronal, Liquid Glass, Classique ; chacun règle Roblox ET l'interface.
- **La lentille** (`glass-core.js`, `lenses()`, refaite le 28 déc. au soir) : `backdrop-filter: blur() url(#filtre)`. Le filtre dévie (carte de déplacement, rouge et
  vert), ramène le milieu vers le sombre (`tone`), et repose sur l'arête les couleurs de derrière, saturées (canal bleu de la carte). Rendu, ton et ressorts d'après
  bilalgursen/liquid-glass (MIT), qui le dessine en WebGL sur une copie de la page ; idée de la carte : shuding, archisvaze (MIT). Trois verres (`GLASS`) :
  `clear` flotte, `frost` porte du texte, `milk` va sur une page claire. La carte est en neuf morceaux : coins fixes, côtés étirés, milieu uni ; les mêmes images
  servent à toutes les tailles d'un même arrondi, une carte qui change de hauteur ne recalcule rien. Chromium seul ; Firefox garde un flou et une teinte.
- **Une vitre dans une vitre ne voit rien** : un élément à `backdrop-filter` isole ses enfants. Une seule épaisseur, donc (`FROST` sans parent `FROST`, glass.js), et
  `--gl-lens` est déclarée non héritée. Même raison : l'écran qui arrive glisse sans se fondre (une opacité sur la liste éteindrait toutes ses vitres).
- **Pièges** : `mask`, `opacity` ou `filter` sur un parent isolent ses enfants, leur `backdrop-filter` ne voit plus le fond ; d'où les
  entrées animées coupées ; sous les vitres du haut et du bas, la liste se trouble par `body::before/::after` (un flou masqué). `prefers-reduced-transparency` est ignoré
  exprès : Windows le met dès qu'on coupe ses effets de transparence, et le thème devenait opaque.
- **Mesuré** : 60 images/s en défilant dans 25 trades, comme Neuronal ; contraste des textes relevé.
- **Le toucher** (`common/glass-core.js`, partagé par le popup et Roblox, réglages de ressort de bilalgursen/liquid-glass, MIT) : un seul écouteur pour tout ce qui se clique ; largeur
  et hauteur ont deux ressorts différents, écrits dans la propriété `scale` (jamais `transform`, déjà pris par chaque composant). La boucle
  s'arrête quand tout est posé. Rien sous « animations réduites ». Une mesure de place faite pendant le survol passe par le centre de
  l'élément (`around`) : son coin a bougé. `ic()` pose une classe `i-<nom>`, qui donne son geste à chaque icône.
- **Le coût** : un flou (`backdrop-filter`) se recalcule à chaque image. Mesuré le 28 déc. sur une fausse page d'item (RTX 3060, sans plafond) :
  2 400 images/s sans verre, 130 avec un flou sur la barre, le menu, les tableaux et le trade ouvert, 1 380 une fois réservé à ce qui s'ouvre
  par-dessus. Les grands tableaux flous montraient aussi des coutures. Jamais de flou sur une vignette ni une ligne. 60 images/s mesurées sur un profil, le catalogue et les trades. Les lentilles sont partagées par taille, et seul leur tour est calculé.
- **Le fond** : uni. Dans RoNote, un presque-noir à peine éclairé d'en haut (`CALME`, skin.js) ; sur Roblox, celui de la page, qu'on ne repeint pas. Les trois lueurs et le
  réglage `glassBg` ont été retirés le 28 déc. au soir (MYd n'en voyait pas l'intérêt).
- **Les boutons** (`gel` et `jellies()`, page-glass.js ; « du verre épais » dans glass.css) : tout est en `box-shadow` intérieures, un fil de lumière en haut à gauche qui ressort en bas à droite,
  plus une lumière qui suit la souris (`--mx`, `--my`). Aucun flou : il peut y en avoir cent. Une teinte par rôle, lue dans les classes de Roblox (`bg-action-emphasis`, `btn-growth-`…).
- **La barre du haut** est la seule vitre qui voit défiler la page. En échange, les grands panneaux n'ont leur lentille que sur une image importée (`data-rn-bg`) : avec les deux, la page des trades tombait à 30 images/s ; sans, 55 à 61.
- **Les bruits** (`glass-core.js`, réglage `glassSound`) : une seule note par geste, à l'appui et sur un interrupteur, faite à la volée en WebAudio.
  Vers −32 dB de crête, 30 à 40 ms. La première version (cinq bulles, −20 dB, relâche et glissement compris) était « abusée » pour MYd.
- **Sur Roblox** (`content/page-glass.js`) : le verre suit le thème officiel, ceux de Roblox Plus compris. On lit les jetons `--color-surface-*`
  du `body` (pas de liste de thèmes) et on les rend translucides dans le contenu. Un observateur sur la classe du `body` suit un changement de
  thème sans recharger. Une image importée (`page-bg.js`) pose `data-rn-bg` et passe devant.
- **Avant la première image** (28 déc.) : la feuille attendait la fin du HTML pour lire le thème, et le Roblox d'origine s'affichait 0,6 à 1 s.
  Les couleurs de la dernière visite (`robloxLook`, et `robloxVeil` pour une image importée) servent d'emblée, puis sont relues une fois la
  page prête. La feuille est le dernier enfant de `<html>` : les CSS de Roblox qui arrivent ensuite dans le `<head>` ne passent pas devant.
- **Choisir une option** (`slide`, glass-core.js) : la pastille est le `::before` de l'option choisie, donc derrière le texte, et glisse depuis
  l'ancienne. Plus de goutte posée par-dessus : la rangée est redessinée par le clic, on voyait les deux. Un écran entre d'un seul fondu.
- **Revue des sept thèmes (28 déc.)** : une vitre de moins de 60 px dévie en proportion, sans séparer les couleurs (`lenses`, sinon un rond arc-en-ciel).
  Dans une liste, `top` d'un élément collant compte depuis la marge intérieure : ne pas y rajouter `--band-h`. Le rail est observé par sa classe :
  y retirer une classe déjà absente relance l'observateur sans fin.
- **Changer de période** (`zoom`, popup/chart.js, tous les thèmes) : la courbe zoome dans le temps, de l'ancien cadre au nouveau, sur la plus
  longue des deux séries ; en variation %, ou si les données ne sont pas les mêmes, l'entrée habituelle joue.
- **Void** (`uiTheme: 'void'`, `common/void.css`) : du verre d'une autre matière. `data-skin=glass` reste (formes, gestes, bruits), `data-matter=void`
  s'ajoute, et sa feuille passe après glass.css. Surfaces pleines, donc ni flou ni lentille. Le bord éclairé (`--gl-plate`) : un dégradé rond en
  `border-box` sous un aplat en `padding-box`. Le fond est `rnBackdrop.VIDE` (skin.js), sauf dans le popup, où l'horizon passe DEVANT la liste.
  Sur Roblox, `hollow()` (page-glass.js) rend les mêmes pièces que `sheet()`. Thème Roblox clair : son texte est noir, il garde le verre clair.
- **Le trou noir du logo** (`HOLE`, page-glass.js) : deux pseudo-éléments de `.navbar-brand`, tailles en % du logo. Le disque est un dégradé conique
  couché en 3D dont seul le `transform` bouge ; le cœur passe devant lui, effacé vers le bas pour que le disque le croise. Absent en mode léger.
- **Les bruits de Void** (`HOLLOW` et `outlet(ac, true)`, glass-core.js) : notes plus graves et attaque lente, dans un écho calculé (souffle qui s'éteint
  en 0,9 s). Même plafond de volume que le verre, vérifié par le selftest.
- **Un seul squelette, cinq matières** (`common/skin.js`, `LOOKS`) : `data-ui=neuronal` est écrit dans les pages et ne bouge plus ; un thème = `data-matter`, ses feuilles
  (`synapse.css`, `classic.css`, `retro.css`, `glass.css` + `void.css`) et un moteur. Avant, Classique avait le sien, et tout ce qu'on ajoutait à Neuronal (le rail) le cassait.
- **Neuronal** (`common/synapse.js`, `synapse.css`) : l'arbre de `neuronal.live/home` (`grow` : même graine, mêmes huit branches), dessiné en 2D sur un canvas derrière la page, à droite du titre (`HEROES`, `stage`). Il s'efface
  autour de chaque texte (`texts`, relu toutes les 400 ms) et avant la première carte. Environ 1 ms par image ; hors de l'écran ou en `prefers-reduced-motion`, plus aucune boucle. Ce qui vient du site (cartes à ombre `--sh`,
  boutons `--cta-*`, titres à -.045em) est dans `synapse.css` seulement : `popup/neuronal.css` et `options/neuronal.css` servent de squelette à tous les thèmes. Le même arbre dessine la tuile du thème (`themes.js`, `NET`).
- **Roblox 2008** : les studs sont un SVG en noir et blanc translucides (`rnBackdrop.STUD`), teinté par la couleur dessous. Fond clair : toute couleur claire écrite en dur dans
  popup.css ou options.css doit avoir sa reprise dans `retro.css`. Sur Roblox (`oldPage`, page-glass.js), la page passe en `light-theme` et reprend sa classe en partant ; Verdana
  remplace la police de Roblox par des `@font-face` du même nom, une par graisse.
- **Les tuiles vivantes des thèmes** (`options/scenes.js`, `scenes.css`, `scene` dans themes.js) : `--x`/`--y` suivent la souris ou dérivent, le CSS en fait
  le mouvement ; à l'arrêt hors de l'écran. La loupe est une copie agrandie de la scène, pas un `feDisplacementMap` : sur de gros chiffres, il les hache.
  Elles ne sont reposées que si leur HTML change (la langue). `openTheme` ouvre le thème par `startViewTransition`, en cercle depuis la tuile.
- **Une seule `lenses()` par page** : deux instances donnent les mêmes identifiants de filtre, et une vitre prend la forme d'une autre.
- **Une variable qui lit `--mx`** se déclare sur la pièce, jamais à la racine : elle y serait calculée une fois, et la lumière resterait figée.
- **Une fenêtre qui couvre du texte** a besoin d'un fond presque plein (.8 et plus) ET d'un flou ; les cartes, elles, restent presque transparentes.
- **Le logo** : un filtre SVG (`#gl-logo`) éclaire le relief des lettres ; `fePointLight` suit la souris quand elle passe dans la barre du haut.
- **Ce qui échappe aux jetons `surface`** : `bg-over-media-*` (bouton « … » d'une tuile, carte d'un ami) et les caches opaques des carrousels
  (`.scroller`, `.spacer`). Une surface sur fond uni ÉCLAIRCIT ; elle n'assombrit que sur une image importée.
- **La lentille sur Roblox** : posée sur tout ce qui s'ouvre (`OVER`). Aucune surveillance
  de la page : ces pièces portent une animation vide (`rn-gl-lens`), et son `animationstart` prévient qu'une vitre vient d'apparaître. Le menu et
  la liste des communautés sont peints par un `::before` en retrait de 8 px : ils flottent sans bouger la mise en page.
- **Piège** : les jetons rendus translucides touchent aussi un menu ouvert DANS le contenu, qui devient illisible s'il n'est pas dans `OVER`
  (filtres des Charts et du Marketplace, sous-menus de l'avatar). Un nouveau menu Roblox transparent : ajouter sa classe là.
- **Les panneaux de RoNote sur Roblox** sont des racines fermées : `page-glass.js` passe le premier, note chaque racine à sa naissance et
  lui donne une feuille commune. Firefox refuse cette feuille depuis une extension : ses panneaux gardent leur fond.
- Flex, « Mon année » et la cabine d'essayage gardent leur propre style.

## Les joueurs des trade ads Rolimon's (`content/rolimons-ads.js`, 28 déc.)

Sur `rolimons.com/trades` et `/itemtrades/<item>` : trade ads publiées (`num_trade_ads`), value et RAP de chaque auteur, à côté du
pseudo ; dessous, dernière connexion (`last_online`) et rang (nul pour les petits comptes). Relevé le 28 déc. : une annonce postée
il y a quelques secondes, son auteur vu en ligne il y a 3 jours. Tout vient de `playerinfo`, un appel par joueur ; la page n'a pas ces chiffres et son API lui est fermée (CORS),
donc tout passe par le worker (`ronote:ad-player`). Une page montre 40 annonces de 40 joueurs, et l'API Rolimon's est tenue à
12 appels par minute pour tout RoNote (bannissement d'IP du 29 nov.) : on ne demande que les annonces à l'écran depuis 0,4 s,
une à la fois, de haut en bas. Les 12 premières arrivent d'un coup, les suivantes toutes les 5 s environ. Montré jusqu'à 24 h (`adPlayers`,
500 joueurs), relu après 1 h si l'annonce est à l'écran et que tous les inconnus sont passés. Un refus : 20 s de pause, doublées jusqu'à 5 min.

## Le compteur des trades envoyés (`noteSent`, 7 déc.)

Roblox bloque l'envoi à 100 trades par **fenêtre de 24 h**, sans compteur sur le site ni en-tête dans l'API (aucune source
officielle). La fenêtre s'ouvre au premier trade envoyé après la fin de la précédente, puis le compte repart de zéro : elle
ne glisse pas. RoNote comptait les dernières 24 h et additionnait donc deux fenêtres (127 / 100 chez des joueurs).
Établi le 28 déc. sur 10 jours de MYd (577 envois) : en glissant, le pic est à 105 ; par fenêtres après une vraie pause
(56 h), 93, 102, 100 et 100, l'envoi s'arrêtant à chaque fois jusqu'à la suivante. Même règle, contre-offres exclues, dans
un projet public (`shibahex/RobloxAutoTrader`, `limit_window`). Le 102 : sans doute deux contre-offres mal reconnues.

Tout le calcul est dans `common/send-window.js`. RoNote compte lui-même, dans `state.sentAt[uid][tradeId] = ms` :
`afterSend` note chaque envoi qu'il voit (popup, page roblox.com, Mass send), et `stepOutbound` les trades de la liste
Outbound qu'il lit déjà (autre appareil, avec leur date `created`). Un id déjà noté garde sa première heure. Le début d'une
fenêtre dépend de la précédente : `pruneSends` garde la fenêtre en cours **et** celle d'avant.
**Le début, à la mise à jour** : `readPastSends` (`background/sent.js`) relit une fois par compte (`state.sentRead`) les 7 derniers
jours d'Outbound, Completed et Inactive, 30 pages par liste au plus, 1,5 s entre deux. Avec 3 jours le compteur tombe juste
92 fois sur 100, avec 5 toujours ; deviner le départ d'après les seules 24 dernières heures, une fois sur deux. Les listes ne
disent pas qui a envoyé (le détail v1 et v2 met toujours le lecteur en premier) : seuls les ids vus dans Outbound comptent,
donc rien n'est relu tant que ce flux a moins de 5 jours. Une installation neuve se cale à la première pause de 24 h sans envoi.
Limite connue : un trade envoyé ailleurs et refusé avant le passage suivant n'est pas compté.
**Les contre-offres ne comptent pas (8 déc., constaté par MYd : le compteur dépassait ce que Roblox bloquait).**
Une contre-offre crée pourtant un trade qui apparaît dans Outbound : elle est mise à part dans `state.sentCounters`
(`noteCounterSent`), que `noteSent` respecte. Elle est reconnue à trois endroits : l'éditeur du popup (`counterTrade`),
la page Roblox (`hook.js` voit l'adresse `…/trades/{id}/counter`) et, pour une contre-offre faite sur le téléphone,
le lien que `stepOutbound` fait déjà avec le trade reçu passé en « Countered » (`myCounters` → `links[id].counterTo`).
Roblox ne publie rien sur sa limite : si un jour elle comptait les contre-offres, c'est `noteCounterSent` à retirer.
La première heure de la fenêtre + 24 h dit quand les 100 reviennent.
Deux affichages : une tuile en haut de l'accueil du popup (sous les autres tuiles, personne ne la voyait), et
`content/send-quota.js`, une pastille au bout du titre « Trade with … » qui lit `state` dans `storage.local` et
suit ses changements (aucun message au worker). Elle est dans un shadow DOM fermé : le `textContent` du titre,
que `tradedom.js` relit pour trouver le partenaire, ne change pas. Son calcul est recopié de `openWindow`.
Sur la liste /trades, la même pastille, courte (« 58 / 100 »), se pose dans `div.trades-header > h1` (relevé le
7 déc. sur la vraie page). Une bande de trois tuiles (envois, reçus en attente, portefeuille) a été essayée puis
retirée le même jour : trop chargée, MYd préfère le seul compteur, dans le style des puces de Roblox.

Optimisation mesurée le 7 déc. et laissée de côté : charger les modules d'onglets du popup à la demande ferait
gagner ~8 ms (Node, à froid). Le popup s'affiche déjà depuis
`storage.local` sans attendre le service worker (`paintStored`) : rien de perceptible à gagner là.

## Le Studio Flex (`src/flex/`, 7 déc.)

Les trois Flex (Portefeuille et Bilan du mois depuis le popup, Trade Flex depuis un trade terminé sur roblox.com)
passent par un seul **onglet de l'extension**, `flex/flex.html`, au lieu de deux fenêtres dessinées sur place.
Raison : sur roblox.com, un script de contenu ne peut rien charger de l'extension (politique de sécurité de Roblox),
donc ni fonds vidéo, ni police, ni export animé ; et le popup est trop petit pour un aperçu. Un onglet n'a aucune
de ces limites.

- **La commande** : `content/trade-flex.js` fige le trade (sans pseudo ni serial, vignettes recopiées en PNG) ;
  le popup n'envoie que le type (portefeuille, bilan) et le mode anonyme. Le Studio calcule lui-même la carte du
  portefeuille (`flex/wallet.js`, partagé avec le graphique du popup) depuis `portfolio` et `state`, et lit la
  période dans localStorage `ronote:wallet`, commun aux pages de l'extension : l'événement `storage` fait suivre
  le Studio quand on change la période dans le popup, et inversement ; `storage.onChanged` suit les nouveaux relevés.
- **Fermer** : `tabs.getCurrent()` puis `tabs.remove` de cet onglet (et retour à l'onglet d'origine, `openerTabId`).
  `window.close()` seul ne vise pas toujours le bon onglet.
- **Ouverture** : réglages, commande, données et police lus en parallèle ; la galerie n'affiche que des vignettes
  de 240 px (`assets/flex/thumbs/`, 24 Ko en tout), une vidéo ne se charge qu'au premier survol. L'ambiance de la
  page est une toile de 64 × 40 déjà floutée, redessinée 8 fois par seconde, sans `filter: blur` CSS.
  Le service worker (`ronote:flex-open`) la range dans `storage.session.flexJobs[id]` (trois au plus) et ouvre
  `flex.html#id` à côté de l'onglet d'origine : un rechargement retrouve la carte. Pas de `storage.local`, que
  les onglets Roblox écoutent.
- **Les cartes** (`cards.js`) se dessinent sur fond transparent et rendent leurs blocs (`glass`). Le Studio
  (`backgrounds.js`, `compose`) pose le fond, un voile, puis du **verre dépoli** sous chaque bloc : le fond est
  dessiné en 1/14 puis agrandi, un flou très large qui ne coûte presque rien à 30 images/s. Voile léger (22 % par
  défaut) pour que l'image se voie ; la lisibilité vient du verre, d'une ombre serrée sous chaque texte et d'encres claires.
- **Les fonds** : trois photos et trois vidéos choisies par MYd (`assets/flex/`, les GIF d'origine pesaient
  44 Mo : ré-encodés en WebM VP9, 640 px, 24 i/s, 2,2 Mo en tout), deux fonds dessinés propres à RoNote
  (Terminal, R$), Aurore, Synthwave, Nuit, et l'import (image, GIF, MP4/WebM, 8 Mo, `flexBgCustom`). Un fond
  dessiné boucle exactement (selftest). Une vidéo se cale image par image avec `seek(t)` pour le GIF.
- **Les exports** : PNG pleine définition ; vidéo d'une boucle par `MediaRecorder` sur `captureStream` (MP4 si
  Chrome sait, sinon WebM ; les deux se lisent dans Discord), en temps réel, donc l'onglet doit rester devant ;
  GIF par `gif.js`, 6 s au plus.
- **Le GIF** (`gif.js`, `makeGif`) : palette commune de 255 couleurs (coupe médiane sur 64 niveaux par canal,
  chaque couleur = moyenne des vrais pixels, boîtes choisies par pixels × étendue pour garder les petites
  couleurs vives) ; tramage ordonné Bayer 8 × 8 de ± 7 niveaux, fixe d'une image à l'autre ; un pixel
  presque inchangé devient transparent (disposition 1), donc seul le fond qui bouge pèse. Taille choisie
  sous un budget de 9,5 Mo (Discord : 10 Mo sans Nitro) : palette sur 30 images en petit, puis trois paires
  d'images voisines encodées par cran (760 px à 20 i/s … 440 px à 10 i/s), le premier cran qui tient est
  pris. Les images sont encodées au fil de l'eau (pas 120 images en mémoire). La carte 2× est réduite avec
  `imageSmoothingQuality = 'high'`, sinon les textes crénellent. Les vidéos du fond sont chargées en blob :
  servie sans requêtes partielles, une vidéo n'est pas « seekable » et le GIF répétait la même image. Les
  pauses passent par `MessageChannel` : setTimeout est freiné à 1/s dans un onglet en arrière-plan.
- **Rien ne tourne pour rien** : pas d'animation CSS infinie (l'anneau du fond choisi fait un tour puis s'arrête,
  les pastilles ne clignotent plus), pas de `backdrop-filter` sur la barre et le panneau (l'ambiance dessous est
  déjà floue ; un flou d'arrière-plan s'y recalculerait 8 fois par seconde), vignettes animées à 30 i/s et
  seulement au survol. La profondeur des vignettes : une seule écoute `pointermove` sur la galerie, au plus une
  écriture par image (rAF), des variables CSS (`--rx`, `--ry`, `--px`, `--py`) ; le CSS fait le reste.
- Réglages retenus dans `flexStudio` ; les anciens `flexPrefs` / `flexBg` / `flexBackground` sont repris une fois.
- Aperçu sans extension : `tools/preview/flex.html?kind=trade|wallet|month`.

## Le quota de Neuronal (`rateBudget`, 2 déc.)

`/ext/` est limité côté serveur (`09b_garde_web.py`) à 30 requêtes par minute et par IP, et à 200 fiches
différentes par heure ; `ronote_garde` ajoute 60 par minute et par abonné. Au-delà : 429 avec `Retry-After`,
jamais de ban. `neuronal.js` compte avant d'envoyer (28 par minute, dont 20 au plus pour les projected qui
décorent les pages) et, après un 429, ne renvoie plus rien jusqu'à la fin du `Retry-After`. Les réponses
« limited » ne sont plus mises en cache : pendant la pause, le compteur refuse déjà sans réseau.

## Le passage d'une version à l'autre (`onInstalled`, 2 déc.)

À chaque mise à jour, `onInstalled` (raison `update`) fait, dans l'ordre :

- **`updatedFrom`** : la version d'avant (`details.previousVersion`) est gardée dans `storage.local`. « Quoi
  de neuf » (`options.js`) déplie et marque « Nouveau » toutes les versions plus récentes qu'elle : quelqu'un
  qui saute de 2.18.10 à 2.19 voit aussi 2.18.11 à 2.18.13, pas seulement les deux dernières. La comparaison
  est numérique (`isNewer` dans `changelog.js`, testée) : en texte, « 2.18.9 » passerait après « 2.18.10 ».
- **Les onglets roblox.com et rolimons.com** gardent l'ancien script, coupé de l'extension : ceux en
  arrière-plan sont rechargés, celui qu'on regarde reçoit un bandeau « Recharger » (un trade peut y être en
  cours). En attendant, chaque script de contenu vérifie `B.runtime.id` (ou passe par un `try`) avant de
  parler au worker : après une mise à jour, `sendMessage` **lève tout de suite**, un `.catch()` ne suffit pas.
- **Les clés devenues inutiles** sont effacées (`resaleHistory*`, `roopRecent`…) : ajouter à cette liste
  toute clé qu'une version cesse de lire. Les caches dont le format change portent leur version
  (`CACHE_VERSION` de la table Rolimon's) ; les réglages se migrent dans `withDefaults` (`state.js`).
- Les alarmes et l'auto-post des trade ads sont reprogrammés : une mise à jour ne les garde pas toujours.

Une fonctionnalité retirée avant publication est rangée dans `archive/` (hors de `src/`, donc ni construite
ni vérifiée) avec ses branchements en patch : voir `archive/suggestions-de-trade/README.md`.

## Mass send : une chaîne de blocs, un job réveillé par alarme (2.19.5)

- **Le scénario** (`common/mass.js`, pur) est une liste ordonnée de blocs `{ id, type, …réglages }`. Chaque type a
  une étape (Compte → Je donne → Cibles → Méthode → Je demande → Règles → Envoi) : l'ordre est libre à l'écran,
  mais `validateFlow` refuse un bloc placé avant une étape déjà passée, un bloc unique en double, un bloc requis
  absent, et les incohérences (« l'item qu'il possède » sans bloc Propriétaires, upgrade avec un seul item…).
  `compileFlow` en tire les réglages que lisent le moteur et l'envoi.
- **Une offre** (`planOffer`) : 12 candidats par côté au plus, triés par valeur ; mes combinaisons (≤ 4) sont
  triées une fois, puis pour chaque combinaison demandée une dichotomie trouve ce que je peux donner pour rester
  dans `[profit min, profit max]`. On vise 25 % de la fourchette : un trade juste rentable passe plus souvent.
  « Value et RAP » exige la marge sur les deux chiffres ; Projected mass exige en plus que le joueur gagne au RAP.
- **L'envoi** (`background/mass.js`) est un job en `storage.local` (`massJob`) : file des cibles, curseur de chaque
  source, compteurs, journal (300 lignes). Le service worker peut dormir : l'alarme `ronote:mass` le réveille.
  Un tour regarde 6 cibles / 20 s au plus et envoie **un** trade, puis attend le délai (2 min au moins depuis le 23 déc. ; 30 s : plancher
  des alarmes de Chrome, ±20 %). 429 → pause de 10 min, la cible reste en tête ; vérification en deux étapes →
  job en pause (jamais contournée) ; 5 erreurs de suite → pause. `massSent` retient qui a été contacté (90 j).
- **Les cibles** : `inventory.roblox.com/v2/assets/{id}/owners` (session de l'utilisateur, 100 copies par page,
  les inventaires privés y sont vides et sautés ; pas de bundles), une liste collée, ou les partenaires du journal.
- Le réseau passe par `deps` fourni par le service worker (`massDeps`) : le module se teste sans réseau
  (`tools/test-mass.mjs`). L'envoi réutilise `sendNewTrade`, le même chemin que le bouton « Envoyer » du popup.

## Mass send : une toile, des liaisons, des sources (2.19.6)

- **Le scénario devient un graphe** : `{ blocks: [{ id, type, x, y, … }], links: [{ from, to }] }`. Les sources
  (étape 0) n'ont qu'une sortie ; les autres blocs une entrée et une sortie (Rythme : entrée seule). Ce qui compte
  est la **chaîne** qui part du Compte en suivant les sorties (`chainOf`), plus les sources reliées à l'un de ses
  blocs (`activeBlocks`) : un bloc posé mais pas relié est signalé et ignoré par `compileFlow`.
- **Une liaison** : une sortie mène à un seul bloc (pas de branche, l'ancienne est remplacée) ; une entrée prend
  toutes les sources mais un seul bloc de chaîne. `linkProblem` refuse le contresens des étapes, les boucles, une
  entrée de source, une sortie du Rythme : la toile affiche la raison au lieu de tirer la liaison.
  `removeBlock` recoud la chaîne (le bloc d'avant est relié au suivant).
- **Les anciens scénarios** (liste sans `links`) passent par `ensureGraph` : blocs de chaîne reliés dans l'ordre
  des étapes, sources reliées au Compte, puis `tidy` (sources en colonne, chaîne en ligne, non reliés dessous).
  `listFlows` et `saveFlow` l'appliquent : rien à migrer à la main.
- **Derniers owners actifs (Rolimons)** : la page item de Rolimon's (la même, gardée 2 min, que le graphique d'une
  fiche) embarque `all_copies_data` (toutes les copies ; vide sur les très gros items) et `bc_copies_data`
  (comptes Premium) : listes parallèles `owner_ids`, `owner_names`, `uaids`, `updated` (ms, dernier changement de
  propriétaire) et **`last_online`** (s, dernière connexion vue). `api.parseItemCopies` les lit ;
  `pickRecentOwners` garde les owners vus en ligne depuis N jours, du plus récent au moins récent (option : copie
  reçue depuis N jours), sans le compte Roblox (id 1) ni les owners cachés (id nul). Une page par item, pas une
  requête par joueur. Fixture réelle tronquée : `tools/fixtures/rolimons-item-copies.html`.
- **Profile discovery** : les mêmes listes `/ext/v1/profiles` (et le même cache) que l'onglet Profils du popup,
  donc les mêmes conditions (« Fiches Neuronal » activé, permission accordée, Premium). `pickProfiles` applique
  le même filtre : paliers, inventaire minimum, comptes de stockage. Une source qui casse (Neuronal coupé, page
  Rolimon's illisible) est passée et notée au journal ; les autres continuent (`skipBroken`).
- **La toile** (`mass/mass.js`) : un `div` transformé (`translate` + `scale`) porte les blocs en absolu et un SVG
  pour les liaisons (courbes de Bézier, un trait large et transparent par liaison pour le clic). Pointeur capturé
  sur la toile : glisser le fond = se déplacer, glisser un bloc = le déplacer (grille de 10), tirer depuis un port =
  une liaison (lâchée dans le vide : les blocs qui peuvent suivre ; depuis une entrée reliée : la liaison se
  détache). Molette = zoom autour du pointeur. Le cadrage ne descend pas sous 70 % pour rester lisible.
- **Les branches (2.19.7)** : sous la carte d'un bloc, une pastille par réglage choisi (`paramsOf` dans
  `mass/mass.js`) : chaque élément d'une liste (joueurs, items, paliers) et chaque valeur qui diffère de
  `BLOCKS[type].defaults`. Le × d'une pastille remet la valeur par défaut ou retire l'élément. Six pastilles au plus,
  puis « +N ». Le résumé d'une ligne ne s'affiche que si le bloc n'a aucune branche (sauf le Compte). Comme les blocs
  n'ont plus tous la même hauteur, *Ranger* mesure chaque bloc (`tidy(flow, heights)`) pour empiler les sources
  sans chevauchement. Les ports restent calés sur la carte, la branche ne bouge pas les liaisons.
- **Branches en arbre (2.19.9)** : chaque pastille porte sa branche (`g`, la clé du réglage par défaut) : les
  paliers ensemble, l'inventaire minimum à part, le min et le max du profit ensemble. Un tronc descend de la carte,
  un coude par branche (5 branches et 4 pastilles par branche au plus, puis « +N »).
- **« Je donne » a deux blocs (2.19.9)** : *Items donnés* et *Items aléatoires* portent `slot: 'give'`. Le bloc
  requis est satisfait par l'un OU l'autre ; les deux reliés ensemble sont refusés. Choisir l'un dans la palette quand
  l'autre est dans la chaîne le remplace sur place (liaisons gardées, Ctrl+Z revient). *Aléatoire* compile en
  `give: { mode: 'random', except: [uaid…], max }` : `givePool` prend tout l'inventaire utilisable sauf les
  exceptions, le mélange (Fisher-Yates) à chaque joueur et en garde 12 ; `planOffer` cherche ensuite la combinaison
  dans la fourchette, comme pour une réserve. *Smart* (`soon: true`) est dans la palette, grisé « Bientôt » ; posé
  quand même (vieux scénario), il est signalé et ne compte pas comme « Je donne ».
- **Source Trade ads (2.19.9)** : la liste de l'onglet Deals (`/ext/v1/deals`, même cache d'une minute, mêmes
  conditions : « Fiches Neuronal » et la permission). `pickDeals` garde les auteurs des annonces (note S/A/B, période
  `?minutes=`, valeur offerte `get_value`, ventes contre des Robux en option), du plus récent au plus ancien. Ce
  que l'auteur offre (`get`) devient `wanted` : avec « L'item qu'il possède », on lui demande ce qu'il propose. Aucune
  donnée nouvelle ne part : c'est une lecture déjà faite par l'onglet Deals.
- **Le choix dans l'inventaire (2.19.9)** : la grille de grandes vignettes est remplacée par la sélection en lignes
  (vignette 24 px, nom, RAP, ×) et un champ « Ajouter… » qui cherche dans l'inventaire (8 résultats, Entrée prend le
  premier, les items en hold grisés). Le même sélecteur sert aux exceptions d'*Items aléatoires*.

## Mass send : liaison logique, emplacements, corrections en un clic (2.19.10)

- **Liaison logique** (`linkLogical` dans `src/mass/mass.js`) : une source se relie au premier bloc de la
  chaîne (Compte) ; tout autre bloc se place après le dernier bloc de la chaîne dont l'étape est ≤ la sienne
  (Rythme mis à part) et reprend son ancien suivant. Si un bloc du même emplacement est déjà dans la chaîne
  (Items donnés ↔ Items aléatoires), `swapInChain` le remplace à sa place. Le glisser-déposer et le bouton
  « Relier » de la liste des problèmes passent par le même chemin.
- **Corrections en un clic** : `fixOf(problème)` déduit l'action (ajouter le bloc manquant via `insertSmart`,
  relier un bloc isolé, ou ouvrir le bloc fautif). Pas de correction devinée au-delà : un bloc sans place
  logique renvoie à la liaison à la main.
- **Trade ads, items** : `offers` filtre sur ce que l'auteur propose (`get` vu de chez nous), `wants` sur ce
  qu'il demande (`give`). Quand `offers` est rempli, `wanted` (les items à lui demander) est réduit aux items
  filtrés : on ne lui demande que ce qu'on cherchait.
- La croix du panneau utilisait l'icône `side`, dont la classe entrait en collision avec la barre latérale
  `.side` (padding, fond, bordure) : d'où le « bout de panneau » en haut à droite. Les icônes dans du HTML
  injecté ne doivent pas porter un nom de classe de mise en page.

## Mass send : des blocs devenus des réglages (2.19.11)

- Six petits blocs ne faisaient qu'un réglage chacun. Ils vivent maintenant dans le bloc qu'ils réglaient :
  Items aléatoires → `give.mode = 'all'` (+ `except`), Base de calcul → `strategy.basis`, Demande minimale /
  Valeur par item / Exclusions → `request.demand`, `vmin`, `vmax`, `noProjected`, `noRare`, `noFalling`.
  Smart devient un mode de `give`, affiché mais pas choisissable.
- **Ce que le moteur lit ne change pas** : `compileFlow` produit la même forme (`give.mode: 'random'`,
  `basis`, `filters`), donc l'envoi (`background/mass.js`) n'a pas bougé.
- **Conversion** : `migrateFlow`, appelée par `ensureGraph` (point d'entrée de la page et du service worker),
  replie les anciens blocs dans leur hôte puis les retire en recousant la chaîne (`splice` : précédent →
  suivant, sans `connect`, qui refuserait une liaison vers un type disparu). Seul un bloc qui comptait (sur la
  chaîne) passe ses réglages.
- **Défaut des projecteds** : un bloc Items demandés neuf refuse les projecteds (`noProjected: true`). Un bloc
  enregistré avant, sans ce champ, garde son ancien comportement (il les acceptait sans bloc Exclusions).
- La palette (`PALETTE` dans `src/mass/mass.js`) est rangée par question. Une étape unique déjà posée est
  cochée ; cliquer dessus l'ouvre (`focusBlock`) au lieu d'en ajouter une seconde, et on ne peut pas la glisser.

## Mass send : les garde-fous contre les mistrades

- **Avant chaque envoi**, `processTarget` relit mon inventaire sans cache (`deps.myItems(true)`, une requête par
  trade envoyé, pas par joueur regardé), remonte l'offre dessus, puis `guardPlan` (common/mass.js) contrôle
  chaque item : encore là, hors hold, coté, et la value du trade au-dessus de `valueFloor`. Le cache de mon
  inventaire durait 3 min : un item parti ou passé en hold faisait échouer l'envoi et comptait comme une panne.
- **Items sans value** : `usable` écarte, hors base RAP, les items `noValue` **du joueur** (leur « value » n'est
  que leur RAP, qui se gonfle : je recevrais trop peu). Les miens passent (`usable(i, basis, true)`) : comptés à
  leur RAP, ils me font demander plus, jamais moins, et c'est ce qui permet d'écouler un projected (Flip,
  Projected mass). `massWatch` fait pareil (`deps.worth(refs, true)` pour mon côté). **Plancher de value** : `valueFloor` = le profit minimum, ou `min(minimum, 0)` en base RAP. Il
  s'applique aussi dans `planOffer` : un trade égal au RAP ne peut plus perdre 10 000 en value.
- **Values Rolimon's absentes** (catalogue pas prêt, ou muet depuis plus de 2 h) : le job se met en pause
  (`reason: 'values'`) et l'aperçu refuse. Sans cette pause, tout retombait sur le RAP. Ne s'applique pas en
  base RAP.
- **Refus de Roblox** : son inventaire est relu sans cache ; si un de ses items est parti, la cible est sautée
  (`their-gone`), sans compter comme erreur. Sinon, les items donnés prennent un échec et sont mis de côté au
  deuxième (`job.bad`) : un hold que l'API ne signale pas ne bloque plus tout l'envoi.
- **Après l'envoi** (`massWatch`, case « Annuler tout seul… » du bloc Profit, cochée par défaut ; `cancel`
  absent vaut oui) : chaque trade envoyé est gardé 7 jours dans `massOpen` avec ses items par identifiant et son
  plancher. À chaque sondage (alarme principale) et à chaque tour d'envoi, sa value est recalculée avec le
  catalogue déjà en mémoire (aucune requête). S'il passe sous le plancher, `declineTrade` l'annule et le journal
  du job le note (`kind: 'cancel'`). Rien n'est jugé sans values prêtes et fraîches, ni si un item n'est plus
  coté : sinon une panne de Rolimon's annulerait tous les trades.

### Le bloc Profit en R$ (`unit: 'abs'`)

Un flip se pense en montant (« mon item à 60,000, je prends 45,000 à 50,000 »), pas en %. Avec `unit: 'abs'`,
`min`/`max` sont des écarts `reçu − donné` en value, et `gapOf(cfg, give, get)` remplace `pct` partout où l'on
compare à la fourchette ou au plancher : `planOffer` (la recherche dichotomique cherche le donné dans
`[reçu − max, reçu − min]`), `guardPlan`, et `massWatch` (l'unité est gardée dans chaque entrée de `massOpen`).
`plan.margin` reste en % pour le journal ; l'écart en montant est dans `plan.gap`. Quelle que soit l'unité, un
trade ne perd jamais 90 % ou plus (`LOSS_CAP`) : un minimum de −1 000 000 sur un item à 5,000 ne donne pas
l'item pour rien. Un bloc sans `unit` reste en %. Côté page, `marginExample` dit la fourchette en clair sur le
lot fixe (value à jour de l'inventaire) ; sans lot fixe, en R$, elle ne donne que l'écart, un exemple chiffré
y serait trompeur. Changer d'unité convertit les bornes sur ce lot.

### Groupes d'items et sélecteur

`ITEM_GROUPS` (common/mass.js) : des prédicats sur mes items (`noValue`, `projected`, `demand`, `rare`). Ils servent
deux fois : au sélecteur de la page (filtre + « Tout ajouter », qui copie les items choisis dans le bloc comme
avant) et au mode « Tout mon inventaire », où `give.group` filtre `givePool` à chaque offre : le groupe suit donc
l'inventaire, sans liste à tenir à jour. Pour les reconnaître côté page, `my-items` renvoie maintenant
`noValue` et `trend` (aucune requête en plus, le catalogue est déjà là). Le sélecteur (`S.pick`) se ferme dès que
l'inspecteur change de bloc ou de mode ; Suppr y est neutralisé, sinon une vignette cliquée puis Suppr retirait
tout le bloc Items donnés.

### Partenaires récents et Ne pas contacter

Partenaires récents : le service worker (`journalPartners`) rend chaque joueur du journal avec ses trades
(`partnerTimeline` : date, sens, conclu), et `pickPartners` (common/mass.js) filtre selon le bloc : un trade
compte s'il est conclu (genre « done ») ou si son sens est coché (`in` / `out`, accepté ou non). La page fait
le même calcul pour son aperçu, sur le journal lu une fois. Un bloc d'avant (sans `kinds`) garde tout le journal.

Ne pas contacter (`deny`, pas `exclude` : ce nom est celui d'un ancien bloc que `migrateFlow` replie dans
Items demandés) : déclaré `target` pour que la toile le traite comme une source (colonne de gauche, relié au
Compte), mais `isTarget` l'écarte des cibles. `compileFlow` en fait `cfg.exclude = { ids, bots }` ; au premier
appel de `nextTarget`, ces IDs (et les bots de `/ext/v1/bots`, gardés 1 h par `sharedList`) sont marqués dans
`job.seen` : ils ne sont jamais mis en file. Liste Neuronal absente (route pas encore déployée, fiches
coupées) : une ligne « à savoir » dans le journal, et seule la liste de l'utilisateur est écartée.

## Mass send : la toile sur React Flow, l'envoi plus sobre (7 déc.)

**La toile.** Seul morceau de RoNote avec une étape de construction : `mass-canvas/` (React 19,
`@xyflow/react` 13, composants React Flow UI recopiés en JSX : BaseNode, BaseHandle, ZoomSlider,
ButtonEdge ; Button et Slider de shadcn ; Tailwind 4) est construit par Vite en
`src/mass/flow/canvas.js` + `canvas.css`, **committés** pour que `python tools/build.py` reste sans
Node, et **non minifiés** pour la relecture des stores (AMO : voir `docs/publication-firefox.md`).
La CI reconstruit et refuse un `src/mass/flow/` qui ne suit pas les sources.

- La toile est **contrôlée** par `mass.js` : `mountCanvas(el, handlers, labels, canConnect)` rend une
  petite API (`update(model)`, `fit`, `focus`, `toWorld`, `heights`). Le modèle arrive tout prêt
  (textes traduits, icônes et branches en HTML déjà échappé) ; chaque geste repart en rappel
  (`select`, `move`, `connect`, `reconnect`, `removeLink`, `quickAdd`…). Les règles (linkProblem,
  linkLogical, insertion…) restent dans `common/mass.js` : la toile ne les connaît pas.
- Tailwind **sans preflight** (le reste de la page garde `mass.css`) et seulement les classes de
  `mass-canvas/src` (`source(none)` + `@source`). Les jetons shadcn (`card`, `border`, `primary`…)
  pointent sur les variables de `mass.css`. Les boutons shadcn ont besoin d'un mini-reset (fond
  transparent) : sans preflight, un `<button>` garde le gris du navigateur.
- React Flow 13 a changé deux choses qui ont coûté du temps : `onNodesChange` reçoit un
  `NodeChangeset` (plus un tableau : `changes.getByType('position')`, `applyTo`), et `fitView`
  prend un `padding` en `'px'`/`'%'` (un nombre est lu en pixels). Le store est découpé
  (`useViewportStore`…) : les bornes de zoom passent en props au ZoomSlider.
- Seul le bout d'**arrivée** d'une liaison se déplace (`reconnectable: 'target'`) : tirer d'une
  sortie crée toujours une nouvelle liaison, et lâchée dans le vide elle propose d'intercaler un
  bloc (`addAt`). Lâchée sur le corps d'un bloc, elle relie aussi (et le toast dit pourquoi si c'est
  refusé). Le clic sur le fond qui suit un lâcher dans le vide ne referme pas ce menu (400 ms).
- Le registre `ui.reactflow.dev` n'était pas joignable au moment d'écrire : les composants React
  Flow UI sont recopiés d'après leur doc. Les remplacer par `npx shadcn add` plus tard ne change rien
  au reste (mêmes noms, mêmes props).

**L'envoi** (`background/mass.js`, `processTarget`) :
- `canTrade` (petite requête, gardée 5 min) passe **avant** l'inventaire du joueur, aperçu compris.
- `deps.pendingWith()` : les partenaires de la liste des Envoyés déjà en mémoire ; un joueur qui
  a un trade de moi en attente est sauté (`pending`), sans requête.
- Refus de Roblox et son inventaire relu montre un item parti : l'offre est remontée et repart
  **une fois** (`retried` dans le journal). Un refus qui parle de ses réglages de trade
  (`CANNOT_TRADE`) est un saut `cannot-trade`, pas une erreur, et mes items n'y prennent pas d'échec.
- 429 : `limitPause` double la pause à chaque 429 de suite (10, 20, 40, 60 min max), remise à zéro
  au premier envoi réussi.
- Le job garde `stats.why` (raisons de saut) et `sentAt` (envois des 3 dernières heures) : la page
  en tire le rythme réel, l'heure de fin estimée et les trois raisons de saut principales.

## Studio Flex : le son des vidéos (8 déc.)

En export Vidéo, la musique est mixée par Web Audio (`AudioBufferSourceNode` en boucle → gain → `MediaStreamDestination`)
et sa piste est ajoutée au flux de la toile (`captureStream`) avant `MediaRecorder` : MP4 H.264 + AAC si le navigateur
sait, sinon WebM VP9/VP8 + Opus. Avec un son, la vidéo dure le son, 20 s au plus (le fond boucle dessous), fondu de
0,8 s à la fin. La **timeline** (`soundAt[id]`, en s, de 0 à durée − 20 s pour qu'il reste toujours 20 s de musique) dessine 160 pics du
morceau décodé une fois par `OfflineAudioContext` : la durée vient du décodage, pas de `<audio>.duration` (un m4a fragmenté
y annonce parfois 10 s). **Volume** (`soundVol`, 60 par défaut, barre verticale) règle le gain et l'écoute.

**Vidéo sur fond fixe** : 5 s (`STILL_MS`), 20 s avec un son ; le GIF reste réservé aux fonds qui bougent.
**Format TikTok** (`frame: 'tiktok'`, pas pour le Studio Avatar qui a Story) : `renderTiktok()`. Le fond est composé en
270 × 480 puis agrandi (le flou cache la définition, et c'est 16 fois moins de pixels à flouter à chaque image), zoom lent ;
poussières, halo de `S.tone` (la couleur que renvoie la carte), carte qui flotte, reflet sur `tt` ∈ [0 ; 0,3]. Tout suit
`tt` : la boucle est sans couture, l'image fixe est prise à `tt` = 0. Pseudo (s'il est montré), carte et signature forment
un bloc centré entre 150 et 1560 px (au-dessus, les onglets de TikTok ; en dessous, sa légende). Pas de titre : la carte dit
déjà ce qu'elle est (MYd n'en voulait pas). La carte reste la carte large (une version en hauteur a été essayée le 8 déc. : MYd préférait la large). Dans la carte, le
fond est calmé (assombri à 40, flou 3 au moins).

**Lisibilité** : le pied de carte (`p.foot`) est sur une bande de verre ; verre à 0,58, voile plus sombre en haut et en bas.

**Pseudo** (`showName`, faux par défaut) : `state.userLogin` passé aux cartes en `name` ; jamais sur une carte anonyme.
`outSize()` donne la taille de sortie à l'aperçu, au PNG, à la vidéo et au GIF. Un son importé est validé en le décodant (`decodeAudioData`) : c'est le seul contrôle qui dise si
l'export marchera. Depuis le 10 déc., il rejoint la bibliothèque des imports (voir « Studio Flex : la bibliothèque… »).

**Pas de liens YouTube ni Spotify** : Spotify est protégé (DRM, rien à capter) et extraire le son de YouTube est
interdit par ses conditions et par le règlement du Chrome Web Store (refus de l'extension). L'import de fichier couvre le besoin.

Les quatre sons fournis (`src/assets/flex/sounds/`, 25 à 35 s, ~-14 LUFS, MP3 128 kb/s) sont **composés par RoNote**
depuis le 10 déc. : `python tools/flex-sounds.py` les synthétise de zéro avec numpy (808 glissées, kick, clap, charleys en
rafales, piano et cloches additifs, guitare Karplus-Strong, nappes, supersaws, réverb par convolution, sidechain), sans
aucun échantillon : ils sont à nous, sans licence à suivre. Les anciens (CC0 d'OpenGameArt) étaient « vraiment pas ouf »
pour MYd. Le style suit ses morceaux (relevé fait en local sur ses fichiers, jamais publiés : tonalités mineures, 76 à
90 BPM ou demi-temps, sub-bass qui domine) sans en reprendre une note :

| Fichier | Style |
|---|---|
| `slowed.mp3` | ré mineur, piano et cloches noyés de réverb, 808 longue, joué à 104 BPM puis ralenti à 88 (« slowed ») |
| `drill.mp3` | sol mineur, 142 BPM en demi-temps, 808 qui glissent, caisse décalée de la drill, chœur sombre |
| `love.mp3` | la mineur, guitare nylon en arpèges (cadence andalouse), 808 et charleys trap, 76 BPM |
| `hyper.mp3` | la mineur, 140 BPM, supersaws qui pompent sur le kick, arpège de cloches : hyperpop mélodique |

Le mix se vérifie à l'analyse (part de l'énergie par bande) : un premier jet laissait la sub-bass à 75 % et la mélodie
sous 2 %, inaudible sur un téléphone ; les instruments mélodiques ont été remontés (7 à 12 % dans les médiums).

**Sons perso (local seulement).** `src/assets/flex/sounds/perso/` (ignoré par git) : des morceaux de MYd, sous droits,
listés dans `list.json` (`[{ id, name, file }]`). S'il existe, le Studio les met en tête des sons ; sinon rien ne change.
La CI ne les voit jamais (dépôt) et `tools/build.py` ne les met pas dans les zips : ils ne vivent que dans le `dist/` local.

## Le code 2FA automatique (8 déc.)

Demandé après un message Discord : « tu mets ta clé et un mot de passe fort, et au lieu d'aller sur
ton téléphone tu tapes juste ton mot de passe ». Tout est dans `src/common/totp.js`.

- **Le code** : TOTP de la RFC 6238 (HMAC-SHA1, 6 chiffres, pas de 30 s), comme Google Authenticator
  et ce que Roblox attend. WebCrypto seul, aucune dépendance. `tools/test-totp.mjs` le vérifie sur les
  vecteurs officiels de la RFC.
- **Le coffre** : la clé chiffrée en AES-GCM 256 ; la clé AES vient du mot de passe par PBKDF2-SHA256,
  600 000 tours (le minimum OWASP 2023 pour SHA-256), sel de 16 octets, IV de 12. Un mauvais mot de
  passe fait échouer le déchiffrement (l'étiquette GCM) : pas besoin de garder un « vérificateur » du
  mot de passe à part. Le nombre de tours est rangé avec le coffre, pour pouvoir l'augmenter plus tard
  sans casser les anciens.
- **Où** : un coffre par compte, sous sa propre clé `autoCode:<userId>` (`{ box, name, at }`), dans **un
  seul** des deux stockages : `storage.sync` si « Sur tous mes PC » est coché (le navigateur porte le coffre
  chiffré aux autres PC du même compte, sans serveur à nous ; indépendant de « Synchroniser mes
  appareils », pour ne pas obliger à synchroniser tous les réglages), sinon `storage.local`. Une clé par
  compte et pas une table commune : `storage.sync` garde la dernière écriture d'une clé entière, deux PC
  qui enregistrent deux comptes en même temps s'effaceraient l'un l'autre, et une lecture ratée suivie
  d'une réécriture viderait les autres comptes. Enregistrer dans l'un retire de l'autre. Si les deux ont
  une copie (deux PC, deux mots de passe), `vaultOf` montre la plus récente et `codeFromPassword` essaie
  chaque copie : le mot de passe de chaque PC marche. Si `storage.sync` refuse (quota, Firefox sans
  compte), on garde sur ce PC et la page le dit. La synchro accepte aussi l'écriture quand elle est
  coupée (Chrome sans compte) : la page dit « confiée à la synchro », pas « arrivée sur tes PC ».
  Décocher la case retire la clé de la synchro, donc des PC qui n'avaient qu'elle : la page le dit.
  Hors de `settings`, donc hors de l'export des réglages et de « Tout remettre par défaut ».
- **Le mot de passe** : 12 caractères au moins, dont 6 différents. Le coffre voyageant par la synchro du navigateur, il doit
  tenir face à une attaque hors ligne par quelqu'un qui aurait le compte Google : c'est PBKDF2 × la
  longueur du mot de passe qui protège. Le service worker ne déchiffre jamais : il
  joint seulement `userId` à `{ twoStep }`, et c'est la page (popup) qui déchiffre puis envoie le code par
  le même `ronote:2sv` qu'un code tapé.
- **Remplir le code tout seul** (interrupteur ; MYd : « que ça mette le code automatiquement quand ça le demande, sur l'extension ou sur
  Roblox ») : le mot de passe tapé (popup ou réglages) laisse la clé déchiffrée dans `storage.session`
  (`autoCodeOpen:<userId>` = `{ secret, at, until }`) : en mémoire, effacée à la fermeture du navigateur, et
  inaccessible aux scripts de contenu par défaut (on ne change pas ce niveau d'accès). Le choix est par PC
  (`storage.local.autoCodeKeep` : `session` par défaut, `8h`, `1h`, `off` = interrupteur éteint) ; une durée plus courte raccourcit
  aussi la clé déjà ouverte. Tant qu'elle est ouverte :
  - **dans RoNote**, `askTwoStep` (service worker) répond lui-même au défi (`codeNow` attend le code suivant à
    moins de 2 s de la fin) et rejoue l'action : la fenêtre du code ne s'ouvre pas. Code refusé (heure du PC
    décalée, clé périmée) → la fenêtre s'ouvre avec `autoFailed` et le dit. Le Mass send, qui n'avait personne
    pour taper, passe aussi la 2SV quand la clé est ouverte ;
  - **sur roblox.com**, `content/auto-2sv.js` guette (seulement quand `ronote:auto-2sv-armed` dit oui, revu au
    focus) un champ de 6 caractères ou `one-time-code` dans une fenêtre qui parle de vérification, demande le code
    (`ronote:auto-2sv`), le pose comme une frappe (setter natif + `input`, pour React) et clique Vérifier. Le
    script ne voit que le code du moment. Le service worker ne le rend que pour une page `www.roblox.com`, si le
    mode principal du compte est l'application (`twoStepPrimary`, en cache 10 min : un code d'appli dans une
    fenêtre qui attend un code e-mail serait refusé), 4 fois par minute au plus. Un champ n'est rempli qu'une
    fois : un refus laisse la main à l'utilisateur. Les sélecteurs viennent de la forme générale de la fenêtre,
    pas d'un nom de classe Roblox : à revoir si Roblox la refait.
- **L'activation en étapes** (MYd : « pas forcément clair, étape par étape ») : 1 ouvrir la sécurité de Roblox,
  2 coller la clé (reconnue en direct), 3 le mot de passe (trois règles cochées en direct ; l'étape reste grisée
  tant que la clé manque). Puis « Dernière étape » : 4 le QR pour le téléphone, 5 le code du moment à taper chez
  Roblox pour finir SON activation (RoNote le calcule : pas besoin du téléphone pour confirmer), 6 garder les
  codes de secours. Pendant cet écran, la clé reste en mémoire de la page (15 min au plus, `finishing`) : on part
  sur l'onglet Roblox taper le code, le QR s'y replie et se réaffiche d'un clic, sans redemander le mot de passe.
- **Les champs de mot de passe** ont un œil (`common/pwfield.js`, le même dans les réglages et la fenêtre du code
  du popup) : un seul écouteur délégué par page, donc rien à rebrancher quand la section ou le panneau se
  redessine ; le clic ne prend pas le focus (le curseur reste dans le champ). Un champ redessiné repart masqué.
- **Les mises à jour** : le coffre porte sa version (`v: 1`) et son nombre de tours. `tools/test-totp.mjs` garde
  un coffre de la 2.19.12 figé et vérifie qu'il s'ouvre toujours : un changement de format devra le convertir,
  jamais rendre les anciens illisibles (l'utilisateur perdrait son code automatique à la mise à jour).
- **Vers le téléphone** (MYd : « que je puisse le récupérer sur mon téléphone ») : à l'activation, puis avec
  « Sur mon téléphone » et le mot de passe RoNote (`secretFromPassword`), la page montre la clé en QR code et en
  texte. Le lien est le même `otpauth://totp/Roblox:<pseudo>?secret=…&issuer=Roblox` que celui de Roblox : le
  téléphone donne les mêmes codes, et reste une sauvegarde si le PC est perdu. Le QR est dessiné par
  `common/qr.js` (mode octets, niveau M, versions 1 à 10, ~180 lignes, construction de Nayuki) : aucun service
  extérieur ne voit la clé, et l'extension reste sans dépendance. `tools/test-qr.mjs` le relit avec un décodeur
  écrit à part (format, version, syndromes Reed-Solomon de chaque bloc, texte) et le compare aux tables de la
  norme. Le QR est retiré de la page au bout de 90 s, au premier redessin de la section, ou quand l'onglet passe
  en arrière-plan (`visibilitychange`).
- **Code refusé** : seul un 400/403 de `verify` compte comme mauvais code (`api.js`) ; un 429 dit « trop
  d'essais », le réseau ou une panne de Roblox remontent comme une erreur. L'horloge du PC compte (le code
  dépend de l'heure) : le message le dit, et le lien « Taper le code à la place » reste là. À moins de 2 s
  de la fin d'une fenêtre de 30 s, on attend le code suivant, pour qu'il soit encore bon à l'arrivée.
- **Contre-offre** : le mode (code ou mot de passe) est lu avant d'ouvrir le panneau, pour ne pas basculer
  sous les doigts de quelqu'un qui tape déjà.
- **Quand** : seulement si Roblox demande l'application d'authentification (`media === 'authenticator'`).
  Si le mode principal du compte est l'e-mail ou le SMS, RoNote garde ce mode.
- **Les deux fenêtres** : `askTwoStepCode` (popup.js, myitems.js) et le panneau de la contre-offre
  (counter.js) partagent `autoCodeReady`, `tsvInput` et `tsvCode` de `twostep.js`.
- **Non fait** : le défi 2FA affiché par roblox.com lui-même (sa propre fenêtre, dans la page). Le
  remplir voudrait un script de page qui suit le DOM de Roblox, fragile ; pour l'instant le code
  automatique ne sert que dans RoNote.

## Robux et Roblox Premium dans la contre-offre (8 déc.)

Sans Roblox Premium, un joueur ne peut pas mettre de Robux dans un trade : Roblox refuse l'envoi. `ronote:counter-load`
lit donc le Premium des deux comptes (`api.hasPremium`, l'appel `premiumfeatures.roblox.com/v1/users/<id>/validate-membership`
qui sert au badge Premium des profils), en parallèle des inventaires et en cache 6 h. `false` remplace la case R$ de ce côté
par une phrase et remet ses Robux à 0 ; une réponse illisible (`null`) ne bloque rien.

## Studio Flex : le coût des fonds dessinés (8 déc.)

Le fond « R$ » (`PAINTS.ascii`) faisait ~7 000 `fillText` par image, chacun avec sa chaîne `fillStyle` : 11 images/s,
et toute la page (aperçu, panneau) ramait (MYd : « ça fait bugger vraiment tout »). Maintenant `asciiAtlas` dessine une
fois par taille la matrice de points et les six caractères en vignettes (blanches, et bleues pour la pluie) ; chaque
image ne fait que des `drawImage` et `fillRect`, l'intensité passant par `globalAlpha`, une couleur par passe : ~55 images/s.
Mesure : le Studio en aperçu, un fond après l'autre, en comptant les `requestAnimationFrame` sur 2 s (les autres fonds
sont entre 52 et 60). Un nouveau fond dessiné doit passer cette mesure : pas de `fillText` par case dans la boucle.

## Studio Flex : les fonds dessinés refaits, la bibliothèque des imports (10 déc.)

**Les fonds.** Terminal, R$, Aurore, Synthwave, Pluie de R$, Or et Carbone (« vraiment pas dingues ») laissent la
place à Néon (ville sous la pluie, retiré le 11 déc.), Club (lasers et stroboscope), Or (poussière d'or et éclats), Holo (chrome irisé),
Fumée, Soie, Hyperespace et Équaliseur. Les identifiants `synthwave`, `gold`, `aurora` et `carbon` sont gardés : les
looks du Studio Avatar et les réglages déjà enregistrés les citent ; un identifiant disparu revient au fond par défaut.
Trois techniques gardent chaque image sous ~3,5 ms en 1080×1350 :
- `layer()` : ce qui ne bouge pas (la ville, le velours, la salle) est dessiné une fois par fond et par taille ;
- `glow()` / `glint()` : les lueurs et les éclats sont des vignettes, posées par `drawImage` ;
- `field()` : Soie, Fumée et Holo sont un champ de sinus déformés calculé sur une grille de 96 de large, coloré par une
  rampe de 256 teintes, flouté d'un point puis agrandi par le lissage du navigateur. Sans ce flou, l'agrandissement
  bilinéaire trace des arêtes en croix là où ça contraste.
Chaque mouvement fait un nombre entier de tours par boucle ; l'auto-test « fonds animés : chacun boucle sans saut » le vérifie.

**La bibliothèque** (`src/flex/library.js`). MYd voulait tout garder, pas seulement le dernier fond importé. Les
fichiers vont dans IndexedDB (`ronote-flex`), en Blob : dans `storage.local`, chaque data: URL de 8 Mo serait passée à
tous les onglets qui écoutent `onChanged`, et relue en entier à chaque ouverture. 40 par genre au plus, le plus ancien
part : 40 images (GIF compris), 40 vidéos et 40 sons, chacun sa limite (`genreOf`). Chaque fond importé garde une
vignette WebP de 260 px (`thumbOf`) : 40 photos de 2400 px dans la galerie, c'était des centaines de Mo décodés ; pour
une vidéo, réussir la vignette prouve aussi qu'elle se lit. Un réglage pointe sur `lib:<id>`, et `loadBackground` reçoit
l'adresse blob: avec son type (une vidéo y prend sa propre adresse : `videoSource` libère la sienne en partant).

**Les packs** (`readPack`, `readDrop`) : un .zip est lu sans bibliothèque. On lit le répertoire central à la fin du
fichier, puis chaque fichier à la demande par `blob.slice` : rien n'est chargé en entier, même un pack de 300 Mo ; un
fichier compressé passe par `DecompressionStream('deflate-raw')`. Le type vient de l'extension ; `__MACOSX` et les
fichiers cachés sont écartés. Pas de ZIP64 ni de zip chiffré. Un dossier lâché est parcouru par `webkitGetAsEntry`
(`readEntries` rend 100 fichiers à la fois : on rappelle jusqu'à vide). Test : `tools/test-flex-pack.mjs`, sur une
fixture faite avec `zipfile` de Python.

**L'export suit le fond** : sur un fond qui bouge, le bouton Image est grisé et `outKind()` donne la vidéo ; le choix
enregistré reste « image », donc un fond fixe rend l'image. Les anciens imports uniques (`flexBgCustom`, `flexSoundCustom`) y sont repris
une fois puis effacés. Un fichier se glisse n'importe où sur le Studio (plusieurs à la fois, un son va aux sons, une
image ou une vidéo aux fonds) ; lâchée sur le bloc Son, une vidéo donne sa piste son. Une croix au survol retire un import.


## Studio Flex : la vidéo encodée image par image, et la qualité (11 déc.)

MYd trouvait la qualité des exports moyenne. La vidéo était **filmée en temps réel** : `captureStream(30)` +
MediaRecorder, la carte redessinée à chaque `requestAnimationFrame`. Une image qui prenait plus de 33 ms à dessiner
(fond chargé, carte en 1600 px) sautait, et le débit (9 Mb/s) comme la cadence étaient fixes.

**WebCodecs** (`recordVideo` → `encodeVideo`, `flex.js`). Chaque image est dessinée à son instant (`tt` = phase de la
boucle, le fond vidéo calé par `seek`), donnée à un `VideoEncoder` H.264 (du profil High 5.2 au Baseline : le premier
que `isConfigSupported` accepte à cette taille), une image clé toutes les 2 s. Le son est mixé hors temps réel
(`OfflineAudioContext` : départ, boucle, volume, fondu des 0,8 dernières s, comme avant) puis encodé en AAC 192 kb/s.
Plus besoin d'attendre la durée de la vidéo : 20 s avec un son s'encodent en ~4 s, 6 s de synthwave en HD (360 images)
en ~6 s. Sans WebCodecs, ou sans encodeur AAC quand il y a un son, l'ancien chemin (`recordWith`) filme comme avant,
à la taille et au débit de la qualité choisie.

**Le MP4** (`src/flex/mp4.js`, ~100 lignes, sans dépendance : le projet n'en a pas). WebCodecs encode mais ne range
pas. Le fichier est un MP4 classique, `moov` **avant** `mdat` (lu par Discord dès le début du téléchargement), un
échantillon par bloc (`stsc` à une entrée). Les adresses des échantillons (`stco`) dépendent de la taille de `moov`,
qui ne dépend que de leur nombre : un premier `moov` aux adresses nulles donne sa taille, le second porte les vraies.
L'auto-test « mp4 » encode 10 images (5 rouges, 5 bleues), les range et les fait relire par un `<video>`. Attention :
juste après `loadeddata`, Chrome peut peindre une image décodée en avance ; le test cherche donc un instant précis.

**La qualité** (`QUALITY`). Discord : 1280 px, 30 i/s, le débit qui tient sous 9,4 Mo pour la durée (10 Mb/s au plus,
1,5 au moins) ; HD : 1920 px, 60 i/s, 16 Mb/s ; Max : pleine définition, 60 i/s, 32 Mb/s. Le GIF part du cran de la
qualité (760, 960 ou 1200 px) avec un budget de 9,5, 24 ou 48 Mo, puis descend comme avant s'il dépasse. La ligne sous
le bouton annonce un **plafond** (« 12 Mo au plus ») : le débit est variable et l'encodeur reste dessous sur une image
simple (7,6 Mo mesurés pour 12 annoncés).

## Le code 2FA : accès rapide, activation à côté de Roblox, bloc Authentificateur (9 déc.)

- **Le cadenas du popup** (`popup/autocode-quick.js`) réutilise le coffre (`common/totp.js`) et les styles de la
  fenêtre du code (`.tsv-*`). Déverrouiller passe par `keepOpen` : il suit le choix « Remplir le code tout seul »
  des réglages ; coupé, le code s'affiche mais la clé n'est pas gardée.
- **À côté de Roblox** (`common/autocode-beside.js`) : `sidePanel.open()` / `sidebarAction.open()` exigent le geste
  de l'utilisateur, donc aucun await avant (la fenêtre est lue d'avance). On ne change PAS le chemin de la barre
  latérale (`setOptions` est global, et le remettre à la fermeture n'est pas fiable) : un drapeau
  `storage.session.autoCodeSetup` dit à `popup.html?panel=1` d'aller sur `options/autocode.html`, à l'ouverture
  ou tout de suite par `onChanged` si la barre était déjà ouverte. Sans barre latérale : une petite fenêtre.
  L'assistant vit dans `options/autocode.js`, monté par les réglages et par cette page.
- **Bloc Authentificateur** (Mass send) : la clé est rangée sous `autoCodeMass:<userId>` (storage.session),
  séparée de `autoCodeOpen:` : elle ne sert qu'au Mass send (`askTwoStep` avec `msg.mass`), pas au remplissage
  sur roblox.com, et ne dépend pas de la durée choisie (un envoi dure des heures). Rendue par `finish()` quand
  l'envoi est fini ou arrêté (gardée en pause, pour reprendre), par « Délier », « Verrouiller » ou « Retirer ».

## Mass send : la toile à plusieurs blocs (9 déc.)

- **Qui tient la sélection.** mass.js reste maître : `S.sel` (un bloc, ouvert dans l'inspecteur) ou `S.picked`
  (plusieurs, au-delà d'un seul ; `S.sel` est alors vide). La toile applique les changements `select` de React Flow
  localement (le rectangle se voit pendant qu'on le trace) et rend le résultat à la fin (`onSelectionEnd` → `pick`).
  `mergeNodes` recrée un bloc dont la sélection locale diffère du modèle : c'est toujours le modèle qui gagne.
- **Déplacer à plusieurs** : `onNodeDragStop` reçoit tous les blocs déplacés → `moveMany` (un seul pas d'annulation).
  `selectNodesOnDrag` est coupé : glisser un bloc non choisi ne change pas la sélection ni l'inspecteur.
- **Copier, coller, retirer** vivent dans common/mass.js (`copyBlocks`, `pasteBlocks`, `removeBlocks`, testés dans
  tools/test-mass.mjs) : nouveaux IDs, liaisons internes gardées, blocs uniques déjà présents sautés, Compte jamais copié
  ni retiré. Le presse-papiers est en mémoire de la page (il survit au changement de scénario, pas à un rechargement).
- **Modes** : Sélection (glisser le fond = rectangle ; clic du milieu, clic droit ou Espace pour se déplacer) et Main.
  Le choix de la mini-carte reste dans `localStorage` de la page.
- **L'aimant** (`snapOf` dans MassCanvas.jsx) se calcule dans `onNodesChange` sur les changements `position` en cours
  de geste : bord sur bord, milieu sur milieu, haut sur haut, à 8 px écran. Le même décalage s'applique à tout le
  groupe et au changement de fin de geste, et `dropped` l'ajoute aux positions que React Flow rend (celles de la
  souris) : sinon le bloc sautait de quelques pixels au relâchement. Alt (suivi par un écouteur clavier) le coupe.
- **Le cadre d'une sélection** se déplace sans `onNodeDragStop` : `onSelectionDragStop` enregistre aussi.
- Pas d'animation sur les liaisons ni d'ombre floue pendant un déplacement : avec beaucoup de blocs, c'est ce qui
  coûtait (un `<animateMotion>` par liaison, des `box-shadow` animées). Il a été retiré le 9 déc.
## Mass send : la fiche au centre et le guide (9 déc.)

- **Choisir n'est plus ouvrir.** `S.open` dit si la fiche du bloc `S.sel` est ouverte : un clic (`select`) choisit
  seulement, `open` (double-clic, Entrée, bouton « Régler » de la `NodeToolbar` du modèle `single`) ouvre. Un bloc
  qu'on vient d'ajouter, `focusBlock` (encart « À régler », étapes de la fiche) et `applyFix` ouvrent aussi : il y a
  quelque chose à régler. Tab, lui, passe d'un bloc à l'autre sans ouvrir.
- **La fiche** est `#inspector` en `position: fixed` plein écran (le fond assombri, un clic dessus ferme) avec une
  carte centrée. Son ordre (`blockSeq`) : les sources, puis `chainOf` depuis le Compte, puis les blocs isolés.
  Échap ferme d'abord la fenêtre du dessus (guide, aperçu, ajout rapide), puis la fiche (le bloc reste choisi), puis
  la sélection. Une liaison choisie n'ouvre plus rien.
- **Réglages avancés** : `more(b, html, n)` les met dans un `<details>` ; `n` (réglages changés) s'affiche replié,
  pour ne rien cacher d'actif. Son état ouvert est gardé par type dans `S.more` (écouteur `toggle` en capture, car
  `toggle` ne remonte pas), sinon chaque re-rendu le refermait.
- **Le guide** : ses textes sont dans src/mass/guide.js (clés i18n en français, comme partout) ; le dictionnaire des
  blocs reprend titre et `hint` de `BLOCKS` et y ajoute `BLOCK_DOC`. La recherche filtre blocs et lexique dans la
  langue affichée et en français. Première visite : `ronote.mass.guideSeen` dans le `localStorage` de la page.

## Mass send : Projected flip, un prix par projected (9 déc.)

- **Où vit le prix** : sur l'entrée de l'item dans `give.items` (mode `proj`) : `aim` (loss, equal, gain), `amt` (R$),
  `on` (value, rap). `priceRange` (common/mass.js) en fait une fourchette de bloc Profit : perte = [−amt, 0] en R$,
  égal = ±3 %, overpay = [amt, max(2·amt, amt + 1 000)] (un plafond, sinon RoNote viserait des overpays que personne
  n'accepte). `compileFlow` les range dans `cfg.give.prices`, une par uaid, avec `max: 1`.
- **Le calcul ne change pas** : `planOffer` voit `prices` et passe par `planPriced`, qui rappelle `planOffer` une fois
  par projected avec `pricedCfg` (lot fixe d'un item, base et marge de son prix), puis garde l'offre la plus proche de
  sa cible (écart à la visée, rapporté à la largeur de sa fourchette). Un saut garde la raison la plus parlante
  (no-match > no-candidates > no-give).
- **Les garde-fous suivent** : `guardPlan` et `watchTrade` (le plancher de « Annuler tout seul ») repassent par
  `pricedCfg` avec le projected du plan. Un prix en RAP garde le plancher de value habituel (`valueFloor` : pas de
  perte de value au-delà de la perte acceptée).
- Le bloc Profit n'a plus de fourchette à régler dans ce mode (la fiche renvoie vers Items donnés) ; le modèle n'en
  met pas.

## Mass send : le mode test et le prix Smart (9 déc.)

- **Mode test** : `startJob(flow, deps, clock, { test: true })` pose `job.test`. `processTarget` suit tout le chemin
  d'un envoi (inventaire relu, offre remontée, `guardPlan`) et rend `{ kind: 'sim' }` à la place de `deps.send`.
  `tickOnce` le compte dans `stats.sent` et `sentAt` (nombre de trades, rythme affiché) mais n'écrit ni `massSent`
  (le test ne bloque pas un vrai envoi derrière) ni `massOpen` (rien à surveiller), et continue le tour au lieu de
  s'arrêter au premier trade : on voit les résultats plus vite, au prix des mêmes lectures d'inventaire.
- Le journal d'un trade simulé garde chaque item `{ n, v, r, p }` (nom, value, RAP, projected) : la page en fait
  des cartes et un texte Markdown (« Copier pour Discord »). Pas d'envoi automatique vers Discord : il faudrait
  passer par Neuronal (consentement, PRIVACY), noté dans TODO.md.
- **Smart** (`priceRange`, aim `smart`) : base value, fourchette [−3 %, +40 %], `greedy` (le score prend le plus
  grand gain au lieu de viser le quart de la fourchette) et `theirRap: 5` : comme Projected mass, l'offre ne passe
  que si le joueur gagne au moins 5 % au RAP. Le RAP gonflé du projected rend les deux compatibles.

## Studio Flex : photos en vidéo, export annulable, voix dans les sons (11 déc.)

**Un fond fixe en vidéo ou en GIF** (`exportBg()`, `flex.js`). MYd : « que les images, on puisse les télécharger en
vidéo ». À l'export seulement, le fond fixe est enveloppé dans un fond animé de `STILL_MS` (5 s) : zoom de 1,025 à 1,035
et dérive en ellipse (0,4 % en largeur, 0,3 % en hauteur), sur un tour, donc la boucle se raccorde. Le 12 déc., le zoom
de 7 % avec glissé latéral a été jugé trop voyant (« ça fait IA ») : une ellipse n'a pas de demi-tour, rien ne pompe. Avec un avatar animé, la période reste
celle de l'avatar. L'aperçu et le PNG restent fixes.

**Annuler, et figer le Studio.** `S.abort` (un `AbortController`) est créé par `save()` ; `checkAbort()` est appelé à
chaque image d'`encodeVideo` et du GIF, et `recordWith` (MediaRecorder) s'arrête à la prochaine image. Avant, changer de
fond en plein export changeait le fond sous l'encodeur (et le figeait : `pause()`). MYd voulait qu'on soit « obligé
d'annuler pour changer » : `lock()` passe en `inert` tout le panneau sauf le pied d'export, les formats, la Qualité, le
Son, le mois ; `pick()` et le glisser-déposer refusent aussi pendant `S.busy`. Échap annule au lieu de fermer.
`syncExport()` ne fait rien pendant l'export (la ligne sous le bouton compte les images) ; `save()` le rappelle après
« Enregistrée ! » (1,8 s), tout de suite après une annulation.

**Le contour du bouton.** Une première version « développait » la carte (une ligne de lumière qui descendait dessus) :
MYd n'en voulait pas (« pas du tout propre »), il voulait « un petit contour qui passe autour ». Un SVG dans le bouton,
trois `rect` à `pathLength="100"` : la piste, la progression (`stroke-dasharray: calc(var(--p) * 100) 100`, `--p` posé
par `progress()`) et une comète (`7 93`, `stroke-dashoffset` animé). `.primary` rogne (`overflow: hidden`) au bord de sa
bordure : les `rect` sont placés 1,25 px à l'intérieur par les propriétés CSS de géométrie (`x`, `width: calc(…)`, `rx`).

## Studio Flex : la bordure de la carte et la note du trade (11 déc.)

**La bordure** (`src/flex/borders.js`, réglages `border` et `edgeW` ; `frame` désigne déjà Carte ou TikTok). Une première
version posait de gros cadres (arc-en-ciel épais, carte à collectionner dorée, la carte réduite dedans) : MYd les a
trouvés « gros, moches » ; il voulait « une petite bordure agréable », le liseré de base mais réglable. C'est donc ce
liseré, à sa place (10 px du bord, coins de 30, en unités de la carte) : Résultat (le dégradé d'avant), Verre, Or,
Chroma (`createConicGradient` qui tourne d'un tour par boucle), Éclat (le liseré adouci et une comète en
`setLineDash` dont `lineDashOffset` parcourt le périmètre), Aucune ; épaisseur 1,25, 2 (celle d'avant) ou 3,25.
Les cartes (`cards.js`) ne dessinent plus de liseré ; elles renvoient leur largeur (`width` : 1200, ou 1080 pour le
Bilan, dessiné à l'échelle 1) et le Studio trace la bordure sur l'image finie (`cardEdge`, après `compose`). En TikTok,
la bordure est tracée une fois, au bord de la carte qui flotte, une fois et demie plus épaisse. Pas pour le Studio
Avatar (ses looks). `tt % 1` fait retomber t = 1 pile sur t = 0 ; l'auto-test le vérifie pour chaque style, et compare
au noir lu sur la page (pas à 0,0,0 : la gestion des couleurs de Chrome le lit 0,1,1).

**La lumière** (« que ça soit vraiment waouh », sans épaissir le trait) : chaque style a sa matière (une lueur = le même
trait en large et pâle dessous ; Verre = deux filets ; Holo = un dégradé conique pastel qui tourne avec la lumière), puis
(Verre : une plaque épaisse, tranche brillante côté lumière et plus faible à l'opposé, frange cyan / rose, biseau
intérieur éclairé à l'inverse, bande laiteuse dedans), puis une lumière commune : le point du bord qu'elle touche (sur le rectangle, ramené sur l'arc s'il tombe dans un coin), un
halo radial additif dans la carte, puis le trait accroché comme du métal poli : un reflet conique large et doux (~85°),
un point chaud net (~16°) et une lueur elliptique couchée sur la tangente. Une étincelle à quatre branches l'a précédé :
« un peu nulle » pour MYd (des rayons qui sortent du trait font clipart). Son angle :
dans l'aperçu, celui de la souris vu du centre de la carte (`S.light.mouse`), rejoint par le plus court chemin dans
`loop()` ; ailleurs `autoLight(tt)`, en haut à gauche à tt = 0 (le PNG) et un tour par boucle (vidéo, GIF : la boucle
reste exacte). `render(out, tt, bg, light)` : seul `paint()` (l'aperçu) passe l'angle de la souris.

**L'étirement** (« garder la souris appuyée sur la carte et l'étirer, mais pas trop ») : un ressort dans `loop()`
en temps réel (pulsation 13 rad/s ; amortissement 0,95 tenue, pour suivre sans trembler, 0,62 lâchée, pour un
seul petit rebond). Le premier ressort comptait par image : sur un écran 144 Hz il était deux fois plus sec, d'où les
à-coups ; l'inclinaison et la lumière passent aussi par `ease(k, dt)`. Tenue, la cible est le déplacement passé dans un élastique
(`rubber`, qui tend vers 3,5 % de la taille sans l'atteindre : à 7 %, « un peu trop abusé ») ; la carte (`#tilt`) se
décale d'un tiers et s'allonge un peu, s'amincit à peine dans l'autre sens, et s'enfonce de 0,7 % tant qu'on la tient.
Le transform s'ajoute à l'inclinaison. Pas pour le Studio Avatar (le glisser y déplace l'avatar), ni en mouvement réduit.

**L'aperçu bouge** dès qu'une bordure est là (sa lumière vit) ou que le reflet est allumé (`moving()`), même sur une
photo : la boucle prend alors `STILL_MS`, comme l'export d'une photo. `anim()` (le fond ou l'avatar) décide seul si
l'Image reste permise.

**La note** (`tradeGrade`, `cards.js`) : S+ (≥ 40 %), S (≥ 20), A (≥ 10), B (≥ 3), C (> −3), D (≥ −10), F, sur la métrique
mise en avant, dans un hexagone à côté du verdict (`show.grade`).
**Le reflet** (`shine`, vrai par défaut) : la bande de lumière de TikTok, sur toutes les cartes ; rien à tt = 0, donc
le PNG reste net.

**Le son à l'ouverture** : `prefs.sound` repart à vide à chaque ouverture du Studio (le début choisi par son, `soundAt`,
et le volume restent). Le son de la fois d'avant partait sinon dans la vidéo sans qu'on l'ait choisi.

## Mass send : les tests sur un webhook Discord (9 déc.)

- **Pourquoi un webhook** plutôt qu'un bot Neuronal : rien à déployer ni à relayer, le salon est celui de
  l'utilisateur, et RoNote n'a pas besoin de compte. L'URL est gardée en local (`massWebhook`), jamais synchronisée.
- **La permission** : `https://discord.com/*` (et discordapp, ptb, canary) est demandé au branchement ; le
  manifeste l'autorisait déjà via l'`<all_urls>` facultatif, donc aucune permission nouvelle à l'installation.
- **Qui poste** : le service worker, au fil du test (`deps.simHook` à chaque trade simulé, `deps.simEnd` une fois à la
  fin, marquée par `job.hooked`). Le format vit dans common/mass-sims.js, partagé avec la page (cartes, texte copié).
  `isWebhook` n'accepte qu'une URL de webhook Discord, `allowed_mentions: []` empêche toute mention, les champs sont
  coupés aux limites de Discord. Un webhook supprimé fait échouer le post sans gêner le test (`safe`).

## Mass send : les modèles Elite (9 déc.)

- `TEMPLATES.*.elite` marque les modèles ; `eliteUses(flow)` (common/mass.js) dit si un scénario s'en sert vraiment
  (Items donnés en mode proj, ou stratégie freeup, sur la chaîne active) : c'est lui qui compte, pas le modèle de départ.
- Elite = le service `bundle` du jeton Neuronal (`premiumElite`, background/premium.js) : aucune fonction Neuronal
  dédiée, le verrou est local (comme les autres fonctions premium qui tournent sans serveur).
- Trois verrous : boutons Aperçu / Tester / Lancer et bandeau (page), refus `{ error: 'elite' }` de `start` et
  `preview` (service worker, via `needsElite` de background/mass.js, que la coquille sans Mass send exporte aussi).

## Mass send : Free upgrade (9 déc.)

- Stratégie `freeup` : mes items `noValue` seulement (leur value est leur RAP), au moins `minGive` (bloc Stratégie,
  2 par défaut) ; en face, un item à value, ni projected ni `noValue`. La marge (bloc Profit) se compte en value,
  et `ok()` exige en plus `pct(r.rap, g.rap) >= theirMin` comme le Projected mass : il gagne au RAP, je gagne en
  value. Ça ne marche que sur ses items dont la value dépasse le RAP, ce qui est exactement la cible.
- Le hasard vient du mode « Tout mon inventaire » (groupe RAP seulement) : 12 items tirés à chaque joueur.

## Optimisation générale (9 déc.)

Trois audits (scripts de roblox.com, service worker, pages). Retenu, parce que mesurable et sans risque :
- trade-delta : `inventoryItems(exclude, heads)` reprend les titres trouvés par `readComposer` (deux parcours de
  tout le texte de la page en moins par passe), rien sur un trade reconnu hors éditeur ; les `characterData` des
  lignes `[data-rn-badge]` (comptes à rebours) ignorés ; `writeDiag` 3 s après le dernier changement.
- scrape ignore les mutations faites de nœuds `data-rn` ; avatar-plus cherche « Redraw » toutes les 300 ms au
  plus (en continu dans une langue non reconnue, avant) ; anon ne réagit qu'à `anon` / `settings` ; auto-2sv :
  une question par retour sur l'onglet ; sent-history ne travaille pas dans un onglet caché.
- trade-list lit `state.snapshot` dans le stockage au lieu de `ronote:get` (historique et portefeuille entiers,
  et le réveil du service worker) ; les réglages demandent `ronote:get` avec `bare`.
- cards.js : une fiche refaite identique (nouvelle table Rolimon's, mêmes cotes) ne marque plus le cache sale.
  Neuronal : statut réécrit au plus toutes les 10 min sans rien de neuf ; massWatch n'écrit que les changements ;
  `capSet` plafonne `canTradeCache`, `premiumCache` et `headshots` à 500.
- Écarté pour l'instant : les 4 listes de trades en parallèle et la fin de passage hors verrou (gain réel, mais touche
  au sondage et au comportement face aux 429), et la mise en page groupée de trade-list / play-button.

## Mass send : l'offre habillée (9 déc.)

- `give.dress` (mode proj) : `pricedCfg` met le projected en réserve avec `must` = lui et `fill` = les exclusions
  du bloc (`give.except`) ; `givePool` y ajoute `fillersFor` : mes items qui se revendent (demande ≥ 3, pas en
  baisse), ni projected ni rare, au plus `FILL_SHARE` (½) du projected, les 11 plus gros. Choisis à la main au
  début, remplacés le jour même (MYd : « proposer tous les items ne sert à rien ») ; `migrateFlow` retire `fill`.
  `planOffer` ne garde que les combinaisons qui contiennent le projected ; son prix s'applique à tout le trade.
- Préférence pour les gros lots : `margin.spread` retire `SPREAD` (0,06) × la largeur de la fourchette par item
  au-delà de 1 contre 1, dans le score de `planOffer` comme dans celui de `planPriced` (là, normalisé).
- `pricedOf(cfg, give)` retrouve le prix d'une offre par son projected, où qu'il soit dans le lot
  (`guardPlan`, `watchTrade`) : avant, c'était `give[0]`.

## Mass send : la carte image d'un trade simulé (9 déc.)

- background/sim-card.js la dessine dans le service worker avec `OffscreenCanvas` (pas de DOM), en 2x, police Onest
  chargée par `FontFace` depuis assets/ (`self.fonts` dans le worker). Les vignettes passent par `resolveThumbs`
  (le cache des vignettes : pas de requête pour un item déjà vu) ; les images de tr.rbxcdn.com se lisent sans
  permission (CORS ouvert). Le journal garde pour cela les identifiants des items (`a`, `b`, `l`).
- Envoi : `postHook(url, body, fetch, png)` passe en multipart (`payload_json` + `files[0]`, l'embed pointe sur
  `attachment://trade.png`). Si le dessin échoue, l'ancien embed en champs part à la place.


## Les notifications refaites (`common/notif-score.js`, `sales.js`, `deal-alerts.js`, 12 déc.)

**Le jugement d'une notification n'est pas l'analyse.** `tradeScore` refait le gain pour la notification seule
(verdict, chiffres de la ligne du bas, son, filtres) ; le popup et la page Roblox gardent l'analyse telle quelle.
La présentation, elle, est celle d'avant (titre « type, joueur ») : le gain en titre et la ligne « Projected reçu
compté à… », essayés le 12 déc., ont été retirés le 13 (« les anciennes étaient plus clean et sobres »). Deux corrections :
- un projected **reçu** compte pour `projectedKeep` % (50 par défaut) de son chiffre, mais seulement s'il est
  compté à son RAP : sans value Rolimon's (`noValue`, la value d'un objet non coté EST son RAP), ou en base RAP.
  Avec une value, Rolimon's a déjà tenu compte du pump. Annoncé gagnant (≥ 3 %) mais plus après : « Piège
  projected ». Un projected que JE donne n'est pas corrigé : il rend le trade plus mauvais qu'il n'est, côté prudent ;
- un gain sous `smallWin` (1 000) est un « Petit gain » : note 3 au plus, le son neutre.
Sans projected à corriger, `pct` et `delta` sont ceux de l'analyse, au chiffre près.

**Ventes** : `apis.roblox.com/transaction-records/v1/users/{id}/transactions?transactionType=Sale&itemPricingType=PaidAndLimited`
(l'ancienne route `economy/v2` répond encore). `id` vaut toujours 0 : c'est `idHash` qui identifie une vente.
La liste mêle limiteds et ventes de créations UGC : « limiteds seulement » garde ce que Rolimon's cote.
Une requête par minute au plus ; le premier passage prend la photo sans rien notifier (`salesSeen`).
Cette route a un quota bien plus serré que le reste de Roblox (mesuré le 12 déc. : cinq appels d'affilée → 429
pendant quelques minutes, les trades passaient toujours). D'où `apiGet(..., { ownQuota: true })` : son 429 ne ferme
pas la porte de tout Roblox et ne divise pas sa cadence, et `checkSales` la laisse 5 minutes.

**Rallumage** : le récap « Pendant ton absence » (`notifyAway`, 12 déc.) a été retiré le 13 déc. : MYd préférait les
notifications d'avant. Un rattrapage est notifié comme un passage ordinaire : une notification par trade, et au-delà
de `maxNotificationsPerPoll` un résumé par type. `tools/test-away.mjs absent | present` le garantit.

**Deals en fond** : les mêmes données que la vue Rolimon's (`roliDeals`). Un service worker réveillé à froid
relisait la page de 730 Ko : elle est gardée dans `storage.session` (mémoire du navigateur, pas le disque).
Ce qui sonne : un item qui ENTRE dans mes critères depuis la lecture d'avant (`dealAlerted.seen`), ou qui y
redescend moins cher. Pas l'heure du dernier changement : Rolimon's la bouge aussi quand le RAP change, et un vieux
deal sonnait comme neuf. La première lecture et chaque changement de critères (`sig`) ne prennent que la photo,
sans rafale ; un même item ne ressonne pas avant 6 h, sauf moins cher. Couper l'option efface tout.

## Le stockage allégé : le pouls à part, une clé par trade (12 déc.)

Mesuré dans Brave pendant une séance de trade (passage toutes les 10 s) : `state` (~35 Ko) réécrit à chaque passage,
alors que seules ses heures bougeaient, et le cache des trades (`details`, ~1 Mo pour 150 trades) réécrit en entier
à chaque nouveau trade. Chaque écriture locale part aussi, ancienne et nouvelle valeur, vers chaque contexte qui
écoute `storage.onChanged` : les onglets roblox.com (pastille des envois…), le popup (redessin complet), les réglages.

- **`pulse`** (`state.js`) : `{ lastPollAt, lastOkAt }`, écrit à chaque passage (~60 octets). `state` n'est écrit
  que si sa signature change (heures et `snapshot.at` mis à part). `getState` et le popup (`withPulse`) remettent
  les heures dessus ; un pouls seul ne redessine que l'en-tête du popup et la case « Dernière vérif. » des réglages.
  `revalSince` vaut 0 quand les alertes de réévaluation sont coupées (il suivait l'heure, donc changeait l'état).
  `tickCount`, jamais lu, a disparu.
- **`dc:<id>` + `detailIds`** (`cards.js`) : une clé par fiche, seules les fiches changées sont écrites ; l'index
  liste les ids gardés (150 au plus, 7 jours). L'ancienne clé `details` est reprise une fois puis effacée. Les fiches
  sont écrites avant l'index : un worker coupé entre les deux laisse au pire une fiche orpheline, jamais un id sans fiche.

**Comparer à ce qui est rangé : `stableJson` (13 déc.).** Chrome et Brave rendent les objets de `storage` avec leurs
clés triées ; en mémoire elles gardent l'ordre d'insertion (un id de trade dépasse 2^32, ce n'est pas un indice de
tableau). Un `JSON.stringify(a) !== JSON.stringify(b)` entre mémoire et stockage est donc presque toujours vrai :
mesuré dans Brave après la première version du pouls, `state` était encore réécrit à chaque passage (28 écritures
pour 24 pouls). `stableJson` (utils.js) trie les clés avant de comparer ; il sert pour `state`, les fiches du cache,
`captured`, `scraped`, les messages et les deals. Le faux stockage des tests trie aussi les clés, comme Chrome :
sans ça, le test passait à tort.

Tests : `tools/test-away.mjs pulse | cache | present`.

## Les réglages par pages, et la page Alertes (13 déc.)

MYd trouvait les réglages « pas intuitifs ni propres à voir », surtout la partie notifications : douze sections à la
file, et ce qui prévient éparpillé sur cinq d'entre elles (Trades surveillés, Notifications, Son, Filtres, Valeurs).

- **Une page à la fois** (`showPage` dans `options.js`) : le menu n'est plus un sommaire qui suit le défilement, il
  ouvre une rubrique et cache les autres (`section.hidden`). L'état de l'extension (`.hero`) ne reste que sur Général.
  La recherche montre toutes les rubriques qui répondent, puis rend la page en cours quand on la vide. Tout lien
  `a[href^="#s-"]` de la page passe par `goToSection` : un sous-titre (`#s-outbound`, `#s-autocode`, `#s-neuronal`)
  ouvre la page qui le contient et s'arrête dessus. Les ancres ouvertes depuis l'extérieur (`#s-premium`, `#s-news`,
  `#s-autocode`, `#s-neuronal`) n'ont pas bougé ; `#s-watch` n'existe plus.
- **Alertes = une ligne par événement** (`label.row.switch.ev`) : interrupteur, son (`.ev-snd`) et, dessous, ses
  options (`.row.ev-sub`). La case est le premier champ du `label` : c'est elle que le clic sur la ligne bascule, pas
  la liste des sons. La liste des sons porte son propre `data-needs` (`sound` + l'interrupteur de la ligne) ; une
  ligne ne peut pas dépendre de sa propre case, elle se désactiverait.
- **Aucune clé de réglage n'a changé** : seuls les champs ont changé de place (ils sont câblés par `id`). Seule
  exception d'affichage, les ventes : `notifySales` (`off | limited | all`) est montré comme un interrupteur
  (`#salesOn`, qui n'est pas un réglage) et une liste « Quelles ventes » ; rallumé, il reprend le choix resté affiché.
- **Une carte par groupe** (`groupCards`) : au chargement, les lignes entre deux `h3` sont rangées dans un
  `div.group` ; la section elle-même n'a plus ni fond ni bordure. Le gabarit reste une suite plate de lignes.

## Objet parti : l'exemplaire exact (13 déc.)

MYd : le repère rouge « ça fait pas par rapport à l'item exact […] si on en a plusieurs, c'est buggé ». Cause : un
trade lu en v1 ne porte qu'un `userAssetId` numérique, que l'inventaire échangeable (`tradableItems`, v2, UUID) ne
connaît pas. `goneItems` (page Roblox) et `adopt` (éditeur de contre-offre) se rabattaient donc sur « même objet,
même série, sinon assez d'exemplaires » : avec trois copies, le trade dont la copie était partie passait pour bon,
et l'éditeur la remplaçait en silence par un doublon.

- `api.getTradeInstances(id)` lit `GET /v2/trades/{id}` (une requête, sans relais) et rend, par joueur, les
  `collectibleItemInstanceId` du trade. `tradeInstances` (service worker) les garde en mémoire : les objets d'un
  trade ne changent jamais. Si la v2 ne répond pas, `null` : on retombe sur l'ancienne comparaison.
- `pinInstances(items, exact)` (`common/counter-match.js`) donne à chaque objet du trade son UUID (même objet et
  même série d'abord). `goneItems(items, inv, exact)` compare alors l'UUID ; `adopt` ne remplace plus un objet à
  UUID connu par un doublon : absent d'un inventaire complet, il est `gone` ; d'un inventaire tronqué, `unsure`.
- Rien n'est demandé si les objets portent déjà un UUID (trade lu en v2, visages). Non vérifié sur un vrai compte :
  que `/v2/trades/{id}` réponde bien pour un trade sans bundle (c'est le schéma officiel ; sinon, repli silencieux).

## Contre-offre : les Robux au pied de leur côté (13 déc.)

La case « R$ » suivait les tuiles sans cadre : celle de « Tu donnes » touchait le titre « Tu demandes ». Chaque
`.ctr-side` est un cadre, ses Robux en pied (`.ctr-rbx` : libellé à gauche, champ aligné à droite). Le champ garde
le focus pendant la frappe : seuls le net de taxe (`[data-net]`) et l'en-tête du côté (`sideHeadHtml`) sont redessinés.

## Popup : un outil, un endroit (13 déc.)

MYd, « très mitigé par rapport au menu, une réorganisation complète ». Le même outil se trouvait à trois endroits :
Profils, Deals et Value changes dans le menu, sur l'accueil et dans l'onglet « Deals » (qui s'ouvrait sur Profils) ;
Réglages en icône et en ligne de menu. Règle depuis : les onglets sont ce qu'on regarde, le menu porte ce qui n'a
pas d'onglet. `tools()` (popup.js) ne liste plus que Trade ads, Journal et Pile ou face ; l'onglet s'appelle
« Marché » ; l'en-tête garde Vérifier, Envoyer un trade et le code 2FA. La barre latérale est une ligne du menu
(`toggleSide`, appelé sans `await` avant lui : `sidePanel.open` exige le geste de l'utilisateur).

## Popup : le panneau des filtres (13 déc.)

MYd : « refonte complète du déploiement des filtres, tellement plus smooth et plus clean ». Avant, « Filtres »
redessinait toute la vue avec un bloc de 350 à 400 px dans l'en-tête collant : la liste sautait, et dans les 600 px
du popup l'en-tête dépassait l'écran. Maintenant (`src/popup/filterpanel.js`, partagé par Profils et Deals) :

- **Une feuille flottante.** `.fp` est en `position: absolute` dans une ancre sans hauteur (`.fp-anchor`) placée
  sous la barre, avant la rangée des filtres actifs : ni la feuille ni cette rangée ne déplacent l'autre. La
  liste s'estompe (`.pf-head:has(.fp.open) ~ *`) et ne reçoit plus les clics : un clic dehors ferme, sans rien
  déclencher sur une fiche. `max-height` est calculée à l'ouverture (ce qui reste de la liste) ; au-delà, la
  feuille défile. Dans le popup de 494 px, Profils et Deals tiennent sans défiler (les dix paliers sur deux lignes).
- **Elle survit aux redessins.** Les vues redessinent tout (`innerHTML`) à chaque filtre et chaque minute. `swap()`
  remplace cet `innerHTML` : la feuille ouverte est remise en place (le même élément), son état d'avant est calculé
  une fois (`offsetHeight`), puis `sync()` recopie attributs et textes du nouveau HTML sur l'ancien. Les
  transitions jouent donc (puce qui se colore, curseur du côté, interrupteur), le défilement, le focus et ce
  qu'on tape dans « Ajouter un item » restent. Forme différente (Deals ↔ Robux, suggestions ouvertes) : la
  feuille est remplacée, mais reste ouverte. L'ouverture n'est plus enregistrée (`open` sorti des préférences).
- **Ouverture en CSS seul** : la classe `.open` fait les transitions (feuille puis sections décalées par `--i`) ;
  pas de `@keyframes`, sinon l'entrée rejouerait à chaque remplacement. Un seul écouteur de clic et un d'Échap
  pour toutes les vues, dans le module.
- **Les filtres actifs** (`activeRow`, `activeChip`) portent le même attribut que la puce de la feuille
  (`data-pf-tier`, `data-dl-size`…) : le clic qui coche est celui qui retire, sans code en plus dans les vues.
  « Réinitialiser » / « Effacer » : `data-pf-reset`, `data-dl-reset` (les objets aussi, donc le filtre Discord
  de Profils).
- Le curseur du côté (`.if-sides::before`) suppose trois cases égales ; Robux n'a pas de côté.

## Popup : le rail (13 déc.)

MYd a choisi sur maquettes (artefact « RoNote : dispositions du popup », planche L1) : la navigation debout à gauche,
le cadenas en haut à droite, la roue pour Réglages. Premier jet en pastille flottante sans fond, repris le jour même :
« je préférais quand ça prenait tout l'espace, comme la C2 et la C5 » → rail pleine hauteur, collé au bord, sur
`--panel`. Le rail est une largeur AJOUTÉE (`--rail-w`, 74 px : le popup fait 494 px), pas prise sur la page : aucune carte n'a été resserrée, et c'est ce qui évite de tout
refaire. Tout tient dans le bloc « le rail » en fin de `neuronal.css` ; le HTML est le même `nav.tabs` qu'avant, dans
`#rail`, avec une icône et un libellé (`.tab-l`) par onglet.

- **Fiche d'un joueur** : Chrome plafonne un popup à 800 px, déjà atteints (420 + 380). Le rail passe en icônes
  (54 px) et la fiche à 326 px (`html.side-open`).
- **Barre latérale** : rail en icônes ; sous 400 px de large (`@media`), `#rail` devient `display: contents` et la
  rangée d'onglets d'avant revient telle quelle, avec le bouton « Menu ». D'où deux boutons pour la même feuille
  (`#btn-more` au pied du rail, `#btn-menu` dans l'en-tête) : `menuBtn()` prend celui qu'on voit.
- **Journal** est un vrai onglet (`rail-only`), posé en bas du rail entre « Plus » et Réglages, donc dans
  `.rail-end` et hors de `nav.tabs` : les flèches du clavier s'écoutent sur `#rail`. En rangée il reste caché et
  allume l'accueil (`data-under`). `shownTabs()` remplace `.tab:not([hidden])` : un onglet peut être masqué par la mise en page.
- **Le bandeau** (maquette N1) : `header.top` coiffe le rail et la page (`margin-left: -rail-w`, hauteur
  `--band-h`), et `#btn-me` y devient une capsule (portrait, pseudo, chevron `.me-chev`). Le rail commence
  dessous (`top: var(--band-h)`). Le portrait n'est plus posé sur le rail en `position: fixed`. La ligne d'état
  reste sous le bandeau : à côté de la capsule, elle n'aurait pas tenu avec un long pseudo.
- **Jeux favoris** (refaits le 29 déc.) : `#quick-rail` et le pied (`.foot .qj`, sous 400 px : les trois premiers), remplis par `quickjoin.js`.
  Un jeu = sa vignette (`.qj-solo`) et un petit « + » (`.qj-more`) ; plusieurs = `.qj-folder`, une pile de trois, le premier devant. Tout ouvre `.qj-box`, posée sur `<body>` et placée
  par `place()` : dans le rail, son `backdrop-filter` en faisait le repère du `position: fixed` et la coupait (invisible en Glass).
  Un seul message, `ronote:games` : `list` = ces jeux relus, `q` = recherche, rien = les favoris Roblox du compte ; `games: null` = Roblox muet.
  Tout est public. `games.roblox.com/v1/games` **traduit** les noms dans la langue du navigateur : le nom d'origine vient de
  `develop.roblox.com/v1/universes/multiget`. Une icône morte laisse voir les initiales et déclenche une relecture (une par minute au plus).
  Formes par thème : la seule variable `--qj-r`. 12 jeux au plus (`QUICK_MAX`, defaults.js). Test : `tools/test-games.mjs`.
- Le menu « Plus » masque en CSS les lignes déjà sur le rail (Journal, Réglages).
- **Mass send** n'est plus sur le rail ni dans le menu : c'est la septième carte du sommaire Premium, sur toute
  la largeur. Dans le paquet publié sans lui (`flags.js`), elle reste visible, barrée, en bouton `disabled`.
- **« Premium »** est un onglet à lui (`premium`, `premiumHub` dans popup.js) : le sommaire en six cartes (maquette
  M1). Les six outils sont des onglets cachés dessous (`data-under="premium"`), ouverts par `data-go-tab`. La
  mémoire de la dernière vue (`ronote.discover`) est retirée : le rail ouvre toujours le sommaire. La formule
  affichée vient de `ronote:premium-status` sans `fresh` : l'état gardé par le worker, aucune requête.
- **Les couleurs du sommaire** sont celles des rangs Neuronal, déjà posées sur les cartes de joueur
  (`content/profile-card.js`, `search-user.js`) : `--rk1` / `--rk2`, Elite `#5ce1e6` → `#f5d27a`, Insider
  `#ff6b9d` → `#ffc1d6`, Tracker `#00c2a8` → `#8ff5e4`. `premiumHub` pose la classe du rang sur `.ph` d'après
  les services du jeton (`tierOf` : `bundle`, `discovery`, `tracking`, comme le worker) ; sans abonnement, le
  dégradé Elite sert de vitrine. L'étoile du rail prend l'or de ce dégradé (`#f5d27a`).
- **Trois statuts, sans étiquette** (MYd n'aimait pas la pastille « Premium » sur chaque carte) : c'est la
  pastille de l'icône qui le dit. `prem` = pleine, au dégradé du rang ; `mix` = « Freemium », cerclée du dégradé,
  gratuit avec une limite que l'abonnement lève (Watchlist : 3 items ; Rolimon's : relu toutes les 15 min ;
  Mass send : modèles Elite) ; `free` = neutre. La clé (deux pastilles et leur nom) remplace la phrase du bandeau.
- **Les épingles** (réglage `pinnedTools`, quatre au plus : `PIN_MAX` et `sanitizeSettings`). Les sept boutons
  existent déjà dans `#rail-pins`, cachés ; `renderPins` lève `hidden` sur ceux qui sont épinglés. Ce sont les
  mêmes onglets `data-under="premium"` qu'avant : visible, l'onglet s'allume lui-même ; caché, c'est « Premium »
  qui reste allumé (`markActive`). L'étoile, les épinglés et une poignée forment un tiroir encadré
  (`.rail-prem`) ; les épinglés ont la couleur et, en barre latérale, la taille des autres entrées du rail
  (la première version, de petites icônes dorées sans cadre, ne plaisait pas). Deux colonnes de 30 px dans le
  popup, une seule en barre latérale (le rail y est étroit mais haut). Quatre épinglés, le carré des jeux et
  le pied du rail tiennent au pixel près dans les 600 px du popup : c'est ce qui fixe le maximum, et c'est
  pourquoi le séparateur sous le tiroir disparaît quand il a son cadre. Sous 400 px, pas de rail, pas d'épingles.
- **Le cadre en L** (MYd : « j'aimais bien la barre continue, fusionnée avec la barre du haut ») : le bandeau et le
  rail ont la même couleur et un seul trait les borde, avec un coin arrondi à leur rencontre. Ce trait n'est pas
  fait de bordures : ce sont les deux pseudo-éléments de `.top` (le trait sous le bandeau ; le coin en dégradé
  radial puis le trait le long du rail), placés d'après `--rail-w` et `--rail-r = min(14px, --rail-w)`. Ainsi le
  coin se redresse et le trait s'allonge tout seuls quand le rail se replie.
- **Replier le rail entier** (`#btn-rail`, tout à gauche du bandeau). Trois essais le même jour : une flèche de
  11 px au pied du rail (trop discrète, dure à viser), puis un bouton fixe de 38 px au coin (il chassait le
  compte de sa place, tout à gauche, que MYd aimait), enfin une poignée : au repos une barre de 5 px, dont la zone
  de survol fait 18 px sur toute la hauteur du bandeau. Au survol, au clavier, ou tant que le rail est replié,
  elle s'ouvre en bouton de 38 px et pousse le compte à droite (transition de `width`) ; elle se referme 250 ms
  après qu'on l'a quittée, pour ne pas fuir sous le curseur. `html.rail-folded` met
  `--rail-w` à 0. La variable est déclarée en `@property` (une longueur) pour être animable : la marge de la
  page, le bandeau, le coin et la découpe du rail en dépendent et bougent d'un seul mouvement, sans une
  transition par propriété. Le rail lui-même garde sa largeur (`--rail-w0`, qui fixe aussi celle de la fenêtre
  du popup) et est découpé par la droite (`clip-path`) : rien ne s'écrase dedans pendant le mouvement.
  L'animation : au clic, popup.js mesure pour chaque entrée sa distance jusqu'au bouton (`--fy`, par `offsetTop`,
  que les transformations ne faussent pas) et son rang (`--fi`) ; le CSS les y aspire en décalé (ou les en fait
  ressortir avec un rebond), pendant que `--rail-w` suit avec un léger retard, et le bouton « avale »
  (`rail-gulp`). Replié, le rail est en `visibility: hidden` (ni clic ni tabulation). `html.rail-anim` n'est posé
  qu'au premier clic : un rail gardé replié s'ouvre sans rien animer. Même mémoire que le tiroir (`foldable`,
  clé `ronote.railFolded`). Sous 400 px, rien de tout cela : pas de rail, pas de bouton. Firefox anime
  `@property` depuis la 128, notre minimum ; sans lui le repli serait sec, mais juste.
- **Plus de menu** (MYd, 13 déc. : « supprimer cette partie et placer chaque bouton de manière stratégique »). La
  feuille « Menu / Plus » est retirée ; il ne reste que celle du compte (`openMeMenu` n'a plus de `kind`). La pause
  (`#btn-pause`) est dans l'en-tête à côté de « Vérifier », teintée en `off` et changée en « Reprendre » quand
  c'est en pause ; la barre latérale (`#btn-side`) est au bout de l'en-tête ; le mode anonyme et « Mes trades »
  sont dans la feuille du compte. Sous 400 px, sans rail, Journal et Réglages ont un bouton dans l'en-tête
  (`.no-rail`). Les boutons de l'en-tête passent par `menuAct` comme ceux du rail (`data-mm`).
- **La barre d'état** (MYd : « un endroit stratégique, propre ») : `#status` vit dans le pied, à gauche de Discord, et
  non plus sous le bandeau. L'état passe d'abord, coupé par « … » s'il le faut (le texte entier est en infobulle) ;
  l'heure des values ne s'affiche que si elle tient : la ligne est un flex qui passe à la ligne, haut d'une seule
  ligne, et ce qui ne tient pas tombe sur une seconde ligne cachée (pas de mesure en JS). Sous 400 px, le pied a
  deux lignes : l'état, puis Discord et les jeux favoris. « Mes trades » est une entrée de la feuille du compte.
- **L'en-tête d'un outil** (`toolHead`, deals.js, ex-`discoverSwitch`) : le sélecteur des six outils en tête de
  chaque vue doublait le sommaire et les épingles ; il devient « ‹ Premium / nom », le compteur à droite.
  « Premium » est un `data-go-tab="premium"` comme un autre.
- **Tous les outils dans le sommaire Premium** (MYd : « je ne comprends pas l'utilité du cadre en bas si on met tout
  là ») : Trade ads et Pile ou face y ont leur carte et leur onglet épinglable (`data-under="premium"`). Le bloc
  « Outils » de l'accueil est retiré (la feuille « Plus » l'a suivi le même jour). Huit cartes en tenant l'icône et le
  nom sur une ligne, la phrase dessous : avec Mass send, le tout tient sans défiler dans les 600 px du popup.
- **Replier le tiroir** : la poignée (`#btn-fold`) pose `.folded`, et la hauteur s'anime en CSS seul
  (`grid-template-rows: 1fr → 0fr`, le contenu en `min-height: 0; overflow: hidden`). Replié, le contenu est
  `inert`, et comme il garde un `offsetParent`, `onBar` le compte comme absent : l'outil ouvert allume
  l'étoile. L'état est gardé dans `localStorage` (`ronote.pinsFolded`) : une affaire d'écran, pas un réglage.
  L'épingle est un bouton frère de la carte (`.ph-cell`), pas dedans : un bouton ne s'imbrique pas dans un autre.

## L'arrivée d'un trade dans la liste (13 déc.)

MYd : « il spawn comme ça ». La liste est réécrite en entier (`innerHTML`) quand sa signature change : un trade neuf
poussait tout d'un coup. `slideRows` (popup.js) mesure les lignes avant et après le rendu, seulement si c'est la même
vue (onglet et filtre) : les lignes connues repartent de leur ancienne place (FLIP, `transform` seul, Web Animations),
celles du haut qui n'existaient pas prennent `.tc-new` (entrée + halo). Une carte porte `data-tc`, sa silhouette
`data-id` : le halo passe de l'une à l'autre (`.tc-lit`, `patchRows`). Coût : une dizaine de `getBoundingClientRect`
par arrivée, aucune animation permanente.

## Mass send : quatre blocs pour l'offre, et les « Sinon » (19 déc.)

**Retour aux blocs.** L'Offre unique du 18 déc. (un bloc à trois types, qui tenait ses « parts ») n'est jamais sortie :
MYd a préféré plusieurs blocs (maquette D). `unfoldOffer` (`migrateFlow`) la redéplie là où elle était : Items donnés,
Stratégie, Items demandés, Profit (ou un Trade composé), reliés à la suite, ce qui suivait poussé à droite. Seul le type
choisi est gardé. `compileFlow` rend exactement la même chose avant et après (vérifié modèle par modèle contre l'ancien
moteur) : un envoi en cours ne passe pas pour modifié.

**Le « Sinon ».** Une liaison porte `alt: true` quand elle part de la sortie du haut d'un bloc de l'offre. Elle mène au
bloc qui le **remplace** quand aucune offre n'est trouvée pour un joueur : même genre (`ALT_SLOT` : Items donnés et
Trade composé se remplacent l'un l'autre), ou un Repli, qui se branche partout. Le remplaçant a sa propre sortie : la
branche s'essaie dans l'ordre. Pourquoi « remplacer un bloc » plutôt qu'une seconde chaîne entière : un seul bloc à
poser pour « sinon, une fourchette plus large », et rien à relier derrière.

- `chainOf` ignore les liaisons `alt` ; `altsOf(flow)` rend `[{ root, block }]` dans l'ordre d'essai ; `usedBlocks` = ce
  qui compte + les remplaçants (un remplaçant n'est pas « non relié »).
- `compileFlow` : pour chaque remplaçant, `compileOnce(swapped(flow, root, block))` (la chaîne avec lui à la place),
  ajouté à `cfg.then`, la liste que les replis utilisaient déjà. `planOffer` essaie `then` avant le cas du Trade composé :
  un trade fixe peut donc avoir un « Sinon » lui aussi.
- `validateFlow` valide chaque remplaçant de la même façon (le scénario « échangé ») et ne garde que ses problèmes.
- Le Repli ne va plus sur la chaîne (`linkProblem` le refuse) : `hoistFallback` le passe sur le « Sinon » de la Stratégie
  (à défaut, du premier bloc de l'offre). Après un Trade composé il était ignoré : il reste à part, pour ne rien changer
  à ce qui part.
- Les blocs de l'offre ne sont plus `single`. Deux du même type sur la chaîne = erreur ; la palette ouvre celui qui
  existe, et un second se crée en tirant le « Sinon » (ou se branche tout seul dessus : `altTail`, « Relier »).

**Sur la toile.** Le rond du haut est une sortie React Flow d'id `alt`, l'entrée correspondante un rond `altin` en bas
du remplaçant. Les deux existent toujours dans le DOM, cachés quand ils ne servent pas : React Flow mesure les ronds à
la pose et ne remesure pas un rond ajouté après coup (la liaison partirait du mauvais). `tidy` empile les remplaçants
au-dessus du bloc remplacé, un étage par rang.

## Mass send : modifier un scénario pendant son envoi (19 déc.)

L'envoi tourne sur une copie compilée (`job.cfg`) ; la page compare `compileFlow(S.flow)` à cette copie (`editedJob`) :
déplacer un bloc ou renommer le scénario ne compte donc pas. Tant qu'elles diffèrent, `renderApply` (appelé par
`renderButtons`, donc à chaque modification) pose une barre sur la toile (`#apply`) et remplace dans l'en-tête les deux
boutons de lancement, inutiles ici puisque `startJob` refuse un scénario déjà parti (`same`), par l'état de l'envoi
(`#live-ctl`) : à jour, à appliquer, ou « N réglages à corriger » qui ouvre le premier bloc en erreur. Rien n'est écrit
dans le panneau de l'envoi : l'ancienne ligne y poussait la toile et s'affichait sous l'onglet regardé plutôt que sous
l'envoi concerné.

« Annuler » a besoin du scénario d'avant, que `cfg` ne permet pas de retrouver : le job garde donc `job.flow`, le
scénario tel qu'il le suit (au lancement, puis à chaque `updateJob`). Un envoi lancé avant cette version n'en a pas :
le bouton n'est simplement pas proposé. L'annulation passe par `touch()`, donc Ctrl+Z la défait.

**Les clés triées de chrome.storage.** Le navigateur rend les objets relus du stockage avec leurs clés par ordre
alphabétique (vu dans le LevelDB de Brave : `auth, basis, compose…` là où `compileFlow` écrit `give, targets, compose…`).
Comparer deux textes JSON disait donc toujours « modifié » dès que l'envoi revenait du stockage, et `retarget` ne
retrouvait jamais une source restée la même (elle repartait de zéro à chaque application). Toute comparaison de réglages
passe par `sameCfg` / `cfgKey` (`common/mass.js`), qui trient les clés à tous les niveaux. Le faux stockage de
`tools/test-mass.mjs` trie lui aussi ses clés, pour que ce genre d'écart casse un test.

## Mass send : l'Habillage en bloc, la liaison « Avec » (19 déc.)

L'habillage (les items qui partent à côté d'un projected) était trois réglages du bloc Items donnés (`dress`,
`fillMax`, `dressMust`, plus `companions` et `except`). C'est un bloc `dress`, relié par un troisième genre de
liaison : `{from: give, to: dress, plus: true}`, « Avec ».

- **Hors de la chaîne, comme un « Sinon »** : `side(l) = l.alt || l.plus`. `chainOf`, la détection de boucle et
  `removeBlock` ignorent ces liaisons ; `usedBlocks(flow)` ajoute les Habillages des blocs qui servent.
  `linkProblem/connect(flow, from, to, kind)` : `kind` vaut `false` (la chaîne), `true` (« Sinon ») ou `'plus'`
  (« Avec », seulement de `give` vers `dress` ; un Habillage par bloc, un bloc par Habillage).
- **Même config compilée qu'avant** : `dressOf(flow, give)` rend le bloc branché, et `compileOnce` en tire
  `cfg.give.dress = {except, only, smart, max, must?}`. Les réglages nouveaux (`share`, `demand`, `kinds`,
  `order`) n'y entrent **que réglés autrement que le défaut** : sinon `sameCfg` verrait une modification sur un
  envoi lancé avant la mise à jour. `pricedCfg` les passe dans `give.fill`, `fillersFor` les lit.
- **Conversion** : `hoistDress` (dans `migrateFlow` et `ensureGraph`) sort l'habillage d'un `give` en mode `proj`
  vers un bloc `${give.id}_dress`. `dressOf` lit encore les réglages hérités d'un `give` non converti.
- **Sur la toile** : rond `plus` en bas d'Items donnés (décalé à gauche quand l'entrée `altin` occupe le milieu),
  rond `plusin` en haut de l'Habillage ; `bridge.kindOf(handle)` rend le genre de la liaison d'après le rond.
  Items donnés grandit avec son tiroir : `settleDress` (page) fait descendre l'Habillage rangé dessous une fois
  les blocs mesurés, sans jamais le remonter.
- **Au hasard, le défaut (20 déc.)** : sans `fill.order`, `fillersFor(mine, cfg, proj, rand)` tire une main de
  `give.max + 2` items parmi tout ce qui convient (`dressable`), au lieu des onze plus gros : deux offres ne se
  ressemblent pas. `planOffer` essaie cette main (`fill.drawn`), et sans offre recommence sans tirage (`rand` nul,
  les plus gros) : le tirage ne fait sauter personne (25 joueurs sur 30 sans ce repli dans le test). En mode
  confirmation le tirage est celui de `seeded(job:joueur)` : le trade validé repart à l'identique. `order: 'top'`
  (compilé seulement s'il est choisi) remet l'ancien choix.
- **L'aperçu** : `dressPreview(flow, give, mine)` compile le scénario (avec le remplaçant à sa place si le bloc
  est un « Sinon ») pour le premier projected disponible. Au hasard : tout `dressable` ; sinon les items que
  `fillersFor` garde.

## Mass send : le bloc Limites (ex-Rythme) et le Plan B (ex-Repli) (20 déc.)

Deux renommages d'affichage : les types restent `pace` et `fallback` (scénarios enregistrés, `FALLBACKS`, `cfg.pace`).

- **Le délai est un minimum** : un tour (`tickOnce`) regarde des joueurs jusqu'au premier trade parti, puis attend
  `pace.delay` ±20 % ; sans trade, il repasse 30 s plus tard. « Un trade toutes les N s » était donc faux dès qu'une
  stratégie saute des joueurs. `paceSeen(job)` rend le temps moyen entre deux trades partis (`job.sentAt`, 0 sous
  3 envois) : la fiche l'affiche, et `sendRoom` s'en sert pour « d'ici minuit » au lieu du délai.
- **Deux limites en plus**, compilées seulement si elles sont réglées (`sameCfg` d'un envoi en cours) :
  `pace.dayMax` (plafond sur 24 h sous les 100 de Roblox ; `job.quota` porte alors ce nombre, `true` pour la limite
  Roblox) et `pace.hours` (durée depuis `startedAt`, pauses comprises ; fin `done` / `time`, vérifiée en tête de tour).

## Mass send : 15 trades par heure pour tout le compte (23 déc.)

Relevé sur un vrai envoi : 60 s entre deux trades donnait 10 trades en 10 min et 22 en une heure, et le défi 2FA est revenu
à ce moment-là. Roblox ne publie pas ses seuils : 15 par heure est une marge prise sur ce relevé, pas une limite connue.
`tickOnce` lit `sent24` (tous les envois du compte, autre envoi et trades à la main compris, sans requête) : `HOUR_LIMIT`
(15, `pace.hourMax` compilé seulement si réglé, 30 au plus) puis `MIN_DELAY` (120 s) depuis le dernier trade du compte.
`job.quota = { hour: n }` porte l'attente. Un ancien scénario au délai plus court est remonté par `ensureGraph`.

## Mass send : des liaisons qui se font toutes seules (20 déc.)

MYd : « il n'arrive pas à lier intelligemment […] que ça se lie automatiquement et que l'utilisateur ait le moins de
travail à faire ». Quatre causes, quatre réponses :

- **Le genre d'une liaison se perdait à l'enregistrement.** `saveFlow` (service worker) ne gardait que `from` et `to` :
  un « Sinon » (`alt`) ou un « Avec » (`plus`) revenait en liaison ordinaire, et son bloc « non relié ». `saveFlow` garde
  les deux drapeaux ; `healLinks` (`migrateFlow`, donc à chaque lecture) rend son genre à une liaison ordinaire qui ne
  peut être que l'une d'elles : Items donnés → Habillage, un bloc à « Sinon » → un Plan B en bout de course ou un bloc du
  même genre (`ALT_SLOT`).
- **Il fallait viser le bon rond.** `linkPlan` (page) traduit le geste : une liaison tirée d'un rond ordinaire essaie
  « Avec », puis « Sinon », puis la liaison ordinaire, puis les mêmes dans l'autre sens. `linkProblem` reste le seul juge.
  Le Plan B n'a plus de rond à gauche (rien d'ordinaire n'y arrive) et montre toujours son entrée du bas.
- **Un bloc retiré laissait des orphelins.** `adopt` rebranche un Habillage ou un Plan B sans attache après un ajout ou
  un retrait de bloc, jamais après « Couper la liaison » (c'est voulu par l'utilisateur).
- **Le message ne disait pas quoi faire.** « Habillage pas branché : il se relie sous Items donnés », et le bouton
  « Relier » est aussi sur le bloc (`problem.fix`, `bridge.h.fix`).

## Mass send : le journal en fil, et ses images (20 déc.)

Maquettes C + E choisies par MYd : à gauche un fil dans le temps (`feedRow`, un gros point par trade, une petite ligne
par joueur sauté), à droite les raisons des sautés en barres (`whyBars`, lues dans `job.stats.why`). `logRow` (le
tableau) ne sert plus qu'au résultat de « Tester ».

- **Les images ne sont pas dans le journal.** Une entrée garde seulement les identifiants de ses items (`gi`, `ti` :
  `{a, b, l, p}` pour asset, bundle, ancien asset, projected), posés par `entryOf`. La page demande les adresses par
  l'opération `pics` : vignettes par `resolveThumbs` (cache de 7 jours), têtes par `getUserHeadshots` (une requête
  pour tout le lot). Chaque item et chaque joueur n'est demandé qu'une fois par page ouverte (`S.pics`), et seulement
  pour les trades, jamais pour les joueurs sautés : rien n'est demandé à Roblox tant que la page est fermée.
- **Un envoi d'avant ce jour** n'a ni `gi` ni `ti` : sa ligne montre les noms des items, comme avant.

## Le code 2FA demandé une seule fois, et la photo du compte (23 déc.)

- **Le défi survit au service worker** (`background/twostep.js`) : gardé dans `storage.session` (`twoStep:<clé>`, une heure),
  plus dans une `Map`. Chrome endort le worker après 30 s d'inactivité : le défi perdu répondait « expiré ».
- **Un défi « trade » de plus de 5 min est rouvert** (`generate`) avec le code de l'application déjà tapé. Pas pour l'e-mail ou
  le SMS (le code est lié à l'ancien défi). Un trade du Mass send resté aussi longtemps n'est jamais renvoyé tel quel : l'envoi
  reprend et recontrôle le joueur, les values ont pu bouger.
- **Une vérification à la fois** (`twoStepQueue`). La réussite d'un défi « trade » est notée (`twoStepOk`) : une demande née
  avant elle rejoue son action sans code. Si Roblox en veut un quand même, la même fenêtre continue sur le nouveau défi.
- **Les demandes ouvertes écoutent** (`onAnswered`, `popup/twostep.js`) : clé déverrouillée ou vérification réussie ailleurs,
  elles envoient `ronote:2sv` avec `auto: true`, et le worker répond avec la clé. `locked` : pas de clé, on continue à attendre.
- **Code refusé** : `autoFinish` retente une fois avec le code de la fenêtre de 30 s suivante. L'heure est celle de Roblox
  (`api.robloxNow`, en-tête `Date` des écritures directes) si l'écart dépasse 3 s.
- **Mass send** : `tieAuth` lie la clé au lancement et à la reprise, même sans la case 2FA si elle est déjà ouverte ; `unlock(…, { mass })`
  la lie depuis la fenêtre du code. Avec « Non » dans les réglages, seul un lien demandé par la case 2FA du Compte la garde.
- **La photo** : l'adresse vivait en mémoire tant que le worker vivait. Relue avec l'identité (15 min), à l'ouverture du popup
  (5 min au moins, tous les comptes en une requête) et après un changement d'avatar (2, 5 puis 12 s, le temps que Roblox redessine).

Non vérifié pour de vrai : combien de temps Roblox garde une vérification de trade valable, et s'il refuse un code déjà servi.

## Mon profit par item sur Rolimon's (24 déc.)

- **Avant** : l'historique venait de la page Rolimon's de chaque item (1,7 Mo, 4 pages par minute pour ne pas être banni, 20 gardées).
  258 items = plus d'une heure, à refaire toutes les 6 h : la plupart des cartes restaient sur « … ».
- **Maintenant** : value et RAP du moment sont dans la page (`item_list`) ; seul le prix de départ manque, et il ne change jamais.
  `background/profit.js` le garde par copie (`profitBases`), demandé à Neuronal par 300 (`POST /ext/v1/profit` : RAP quotidien
  depuis le 6/09/2026, values depuis le 1/11). Plus vieux : la page Rolimon's de l'item, une seule fois.
- **Liens** : `item_list[id][11] === 2` = carte liée à `/bundle/<item_list[id][12]>` ; Neuronal connaît l'item sous cet id-là,
  la page d'historique sous l'ancien.
- **Pas couvert** : les limiteds UGC (section à part de la page) : Rolimon's n'y donne aucune date d'arrivée.

## Roblox plus fluide (24 déc.)

`content/smooth.js`. Mesuré dans Edge, sans compte, sur les vraies pages (peu d'essais : des ordres de grandeur) :

- **Préchargement** (Speculation Rules, `prefetch`) : le HTML arrive en 4 ms au lieu de 197, la page est prête environ 0,2 s plus
  tôt ; l'image principale, elle, dépend surtout du JavaScript de Roblox (médiane inchangée). Pas de `prerender` : il exécuterait
  la page (présence, statistiques) sans que le joueur l'ait ouverte. Seulement une liste de chemins qu'un GET ne fait qu'afficher.
- **Catalogue** (`content-visibility`) : 43 % de style et mise en page en moins au chargement, 20 % de travail total. Sur la page des
  jeux (1 000 vignettes), aucun gain : la règle n'y est pas.
- **Mode léger** : durées à 1 ms, pas à zéro, pour que `animationend` et `transitionend` partent toujours. Une vidéo lancée dans la
  seconde après un clic ou une touche est voulue : elle n'est plus jamais arrêtée.
- **Écarté** : bloquer les scripts de suivi de Roblox. L'un d'eux (px-cloud) est son anti-robot : le compte pourrait être signalé.

## Le moteur d'avatar (`src/avatar/`, 24 déc., en construction)

But : équiper comme en jeu, sans attendre un rendu de Roblox. `engine.js` (dessin et animation) n'est **pas encore branché** ; `item.js` l'est. `rbxm.js` lit un item (binaire
LZ4 ou XML), `mesh.js` son maillage (versions 1 à 5), `engine.js` pose l'accessoire (le point d'attache du corps et le sien
coïncident) et dessine en WebGL un squelette R15 animé. Aucun des trois ne fait de requête : l'appelant donne les octets.

Mesuré dans Edge, fichiers déjà là : 25 accessoires sur 25 bien posés, 17 à 19 ms de médiane du clic à l'image (47 au pire), contre 7 à
8 s pour une tenue neuve chez Roblox. Le téléchargement n'est pas compté.

Ce qu'on sait des accès (`assetdelivery.roblox.com/v2/assetId/{id}`), **sans session**, sur 47 items de l'inventaire de test : 26
modèles lus, 21 refusés (401 « Authentication required »), surtout des UGC. À vérifier avec une session.

Limites : vêtements 3D (`WrapLayer`) et outils refusés, au rendu de Roblox de jouer ; maillages 6 et plus (compressés) refusés ; blocs
zstd à fournir par l'appelant (aucun sur les 7 modèles binaires essayés) ; tailles du corps, chemises et pantalons classiques, têtes
et corps UGC à faire. Essai à la main : `.preview/avatar-prototype.html` (ignoré par git : il contient des fichiers de Roblox).

**Poser sur le vrai avatar (`item.js`).** Mesuré avec une session le 24/12 : 35 accessoires récents sur 35 se lisent, mais 32 maillages sont en
version 7 (compressée). `thumbnails…/assets-thumbnail-3d` donne le même objet en OBJ, prêt pour 24 items sur 24 essayés (~0,3 s). Il est posé à la
place écrite dans le fichier de l'item (`Handle.CFrame`) pour les récents ; pas pour des cheveux anciens : `frameOf` vérifie, sinon retrouve la
place par le maillage d'origine, sinon refuse. Un accessoire porté et son modèle seul ont les mêmes sommets, dans le même ordre : `fit` en tire la
transformation exacte (écart 0,0006), donc l'emplacement sur ce corps, tailles comprises. `hook.js` (page) demande, `avatar-plus.js` (monde
isolé, qui peut importer le module) calcule, et le morceau rejoint `parts` : `compose` fait le reste comme avant.

## L'éditeur d'avatar sur toute la largeur (24 déc.)

`content/avatar-plus.css`, posée par le manifeste à `document_start` : posée par le script, la page s'affichait d'abord à l'ancienne largeur, puis sautait.
Dès 700 px : une grille à deux colonnes ; les onglets se partagent la largeur quand les huit tiennent (`@container`), sinon ceux de Roblox défilent.
- **Piège** : `.left-wrapper` est `float: left`. En largeur automatique il se rétrécit autour de son contenu tant que l'aperçu n'est pas chargé
  (252 px au lieu de 367, vu le 24/12) : il faut lui retirer le flottement, pas seulement sa largeur.
- Fenêtre de 620 px de haut ou plus : la colonne de gauche tient dans l'écran (hauteur de l'avatar calculée, encart qui défile au besoin), les onglets et la
  recherche restent collés. `:host{display:contents}` sur la recherche : sans lui, elle ne collerait que dans son propre cadre. Fond : `--rn-page`, relu sur la page.
- Le pied de page est masqué ici : la liste se charge en défilant, il remontait entre deux pages et poussait la colonne hors de l'écran.
- `mount()` passe dans l'image où l'ancre apparaît ; seule la recherche du lien « Redraw » reste espacée de 300 ms.

## La cabine d'essayage (`src/cabine/`, 24 déc.)

Une page de l'extension, ouverte dans le même onglet par le bouton « Garde-robe », sous l'aperçu de l'éditeur (la flèche de retour recharge l'éditeur, tenue à jour). `background/cabine.js` fait les requêtes avec la session (lectures : une liste
d'adresses permises ; écriture : `v2/avatar/set-wearing-assets`, au bouton seulement). L'écran a une **base** (le dernier modèle dessiné par
Roblox, moins les accessoires reconnus) et une couche WebGL par accessoire (`view().put`). `sync()` compare la tenue à la base : seuls les
accessoires changent, rien n'est demandé ; sinon Roblox dessine la tenue à l'essai (`/v1/avatar/render`) et elle devient la base.

- **`worker.js`** lit les modèles, pose les accessoires et décode les images (512 px au plus) hors de la page. Il n'a pas les API d'extension : ses
  demandes à `*.roblox.com` repassent par la page puis le service worker.
- **Chargement d'avance** : les accessoires à l'écran, huit à la fois, celui sous la souris d'abord ; 15 s de pause après un 429. Un vêtement
  survolé 300 ms commence à être dessiné, quatre par minute au plus.
- **Calibrage** : deux dessins demandés ensemble (dix accessoires au plus chacun), avec un item vérifié par emplacement (`CALIBRATE`), apprennent
  les 14 emplacements ; gardés dans `storage.local.cabinePoints` pour ce corps.
- **Ouverture** : la photo et la tenue de la dernière visite (`storage.local.cabineAvatar`, prise par `snap()` à la caméra de départ, donc
  exactement sous la 3D) s'affichent avant toute requête. Puis `look` montre le modèle entier de Roblox, et `adopt` le sépare en base et
  couches derrière, dans la même image. Le troisième champ de `cabinePoints` dit que le calibrage a été fait en entier.
- **Panier** (`caisse.js`) : les items portés à l'essai et non possédés. RoNote n'achète rien : `checkout()` ouvre une fenêtre roblox.com et `fill()` y écrit
  le panier de Roblox **avant ses scripts** (`executeScript`, `injectImmediately`), puis l'ouvre. Il vit dans le `localStorage` du site, clé
  `Roblox.AvatarMarketplace.Cart:<id du joueur>`, champs `items`, `selectedItems` (`asset<id>: true`), `itemDetails` (la réponse du catalogue) et `resellers`.
  Sans `itemDetails`, le volet de Roblox plante à l'ouverture (vu le 24/12). Ce que le joueur y avait déjà reste, décoché.
  Refusés (`inCart`) : vendu seulement en jeu (`ExperiencesDevApiOnly`), retiré de la vente, vieux limited sans `collectibleItemId`. Pas de bouton d'achat à nous : la confirmation reste chez Roblox.
- **Fin d'achat** : Roblox émet `navigation-update-user-currency` ; `fill` le transmet (`ronote:cabine-paid`). `bought()` relit alors la première page de
  l'inventaire, jusqu'à quatre fois (2,5 s d'écart) ; aussi à la fermeture de la fenêtre et au retour sur la page. Tout est là et `auto` : la fenêtre se ferme
  et la tenue s'enregistre. Changer la tenue annule `auto`.
- **Tenue surprise** (`avatar/stylist.js`, `surprise()`) : pas de modèle d'IA, un tirage. Thème (mots des noms, sur trois emplacements au moins), couleur
  (moyenne de la vignette, quatorze items par emplacement, puis quatre de plus à chaque tirage) ou hasard. La tenue suivante est tirée et ses modèles chargés
  d'avance (`design()`) ; un accessoire que seul Roblox saurait dessiner est écarté. Corps, visage et vêtements ne changent que toutes les 15 s, chaque tenue coûtant un
  dessin à Roblox. `cabine.html#surprise` en tire une dès l'inventaire lu.
  Corps, têtes et chaussures : `families()` regroupe les morceaux par nom (« Tiger - Left Leg ») et jour d'arrivée ; torse, paire de bras et paire de jambes
  viennent du même corps ou, une fois sur quatre, de corps différents, jamais une moitié de paire. Une tête remplace visage, expression, sourcils et cils (`FACE`).
- **Changer de corps** : les emplacements dépendent du corps. `adopt()` change la clé (`bodyKey`), vide les accessoires prêts, et `measure()` demande les
  mesures en même temps que le corps (dix emplacements, les plus portés) ; seules les mesures du corps enregistré sont gardées. Un dessin commandé n'est pas relancé si seuls les accessoires changent (`coming`).
- **Items non possédés** : essayés, jamais envoyés à l'enregistrement (une fois l'inventaire lu en entier).
- Le catalogue n'a pas de rayon « Cheveux » à cette adresse : recherche du mot « hair », filtrée par type. Les bundles n'y sont pas.

**Le dessin** (`flex/avatar3d.js`, partagé avec le Studio), relevé sur de vrais modèles : faces arrière cachées (une coque retournée fait le contour de
certains items) ; corps (`Player…`) = texture posée sur `Kd`, la peau, selon son alpha ; accessoire (`Handle…`) = texture seule, son `Kd` est un gris
par défaut ; images lues sans prémultiplier l'alpha. Limite : une MeshPart `DoubleSided` ne montre que sa face avant, l'OBJ ne le dit pas.

Trois défauts trouvés le 24/12 avec le vrai compte, chacun renvoyait en silence vers le dessin de Roblox (6 à 8 s) :

- `rbxcdn.com` répond `Access-Control-Allow-Origin: *`, que le navigateur refuse si la demande porte les cookies : **aucun** accessoire n'était
  lu. Les cookies ne partent plus que vers `*.roblox.com`.
- 22 items sur 29 (SpecialMesh) laissent leur taille à 1 × 1 × 1 : elle ne sert plus de vérification que pour une MeshPart.
- Les emplacements ne s'apprenaient qu'avec les items possédés.

Mesuré : sur Roblox, 14 emplacements sur 14 appris en 7,3 s (9 demandes), écart 0,001 au plus. Sur un faux Roblox local, items déjà chargés :
1 à 81 ms du clic à l'image (15 en général), aucune tâche de plus de 50 ms dans la page.

## Mon année (`src/wrapped/`, 25 déc.)

- **Lecture** (`background/wrapped.js`) : la liste par 100, puis chaque détail par la **v1** de `trades.roblox.com`, limitée à 500 requêtes
  par minute (mesuré le 25 déc. par les en-têtes `x-ratelimit-*`, la v2 est à 50). Porte à part `trades-v1` (470 par minute, attend la
  minute suivante sous 25 restantes) : la surveillance n'est pas ralentie. La v1 ne décrit pas un bundle : ces trades passent par la v2,
  6 toutes les 9 s. Un détail n'est jamais relu. Gardé dans `storage.local.wrapped` (4 comptes × années).
- **Prête d'avance** : en décembre et janvier, chaque tour de surveillance fait un pas (`wrappedPrepare`), puis un coup d'œil toutes les 6 h.
- **Départ sans attendre** : les scènes `quick` n'ont besoin que de la liste ; les autres se préparent pendant qu'elles jouent (`extend`,
  wrapped.js) avec tout ce qui est lu à ce moment-là, dès 30 trades. Le bas de l'écran dit alors « sur tes N derniers trades lus ».
- **Prix du jour du trade** (`wrappedPrices`) : Roblox ne le donne pas, la page Rolimon's de chaque item si (4 par minute). On lit d'abord
  les 12 plus gros items passés entre tes mains, ceux des finalistes (6 meilleurs, 4 pires, 3 plus gros trades), puis les plus gros trades de l'année, 70 items au plus : un par tour
  de surveillance, ou en boucle page ouverte. Un trade n'est jugé au jour dit que si tous ses items au-dessus de 4 % de leur côté ont
  leur prix (`dated`) ; sinon aux values d'aujourd'hui, et l'écran le dit. Un RAP gonflé ce jour-là est ramené à son niveau habituel.
- **Plus gros item de l'année** (`star`) : reçu, donné, ou acheté et encore dans l'inventaire (`owned`), à sa value du jour du trade. Ne regarder
  que les reçus aux values d'aujourd'hui était faux (Purple Ice Crown : 450k en novembre, 300k en décembre). Les achats en Robux
  (`buyStep`, 10 pages de 100 au plus, une par jour et par compte) couvrent ce qui a été revendu sans trade.
- **Un seul écran pour les items** (`star`) : le n° 1 en grand, puis la vitrine des six suivants (`vault.list`). Deux écrans (« ton plus gros item », puis
  « les plus gros derrière ») se répétaient, et un n° 1 seulement donné ne se comprenait pas seul (MYd, 25 déc.). Le bas de l'écran dit si les prix
  sont ceux du jour, ceux d'aujourd'hui, ou les deux.
- **Trade ads** (`ads`) : la carte est la vraie annonce réglée dans RoNote (`myAds`, background/wrapped.js), avec les vignettes de tags de
  Rolimon's ; une vignette qui ne charge pas est retirée (écouteur `error` de wrapped.js, la CSP interdit `onerror`) et le nom du tag prend sa
  place. Sans annonce réglée, rien d'inventé : le total et une journée en quarts d'heure. Un défilé de fausses annonces a été refusé (25 déc.).
- **Prix douteux** (`soft`) : un projected sans value (compté `projectedKeep` % de son RAP) ou un limited que Rolimon's ne suit pas. Plus de
  20 % du trade : il ne peut être ni le plus beau, ni le pire, ni le plus gros. Un item sans aucun prix : ni gagné ni perdu.
- **Un côté sans item** dans la réponse de la v1 : elle a perdu un bundle, la v2 relit le trade.
- **Styles** (`styles.js`) : des mots de trader (Sniper, Upgrader, Flipper…), les mêmes dans toutes les langues, chacun avec son seuil et
  son chiffre ; le plus marqué gagne, les quatre suivants se proposent sur l'écran final. Des surnoms (« L'Intouchable ») ont été refusés.
- **Rolimon's** (`roliYear`) : `playerinfo` donne `num_trade_ads` et `rank` (de toujours, l'écran le dit) et `rolibadges` avec la date de
  chacun, d'où ceux de l'année. Noms et dessins viennent de la page publique `/rolibadges` (`badges.js`, relue une fois par semaine, SVG montrés
  en `<img>` donc sans script) ; un badge inconnu garde un nom lisible et une médaille simple. Rien si Rolimon's est coupé.
- **Serials** : dans le détail des trades (`lite`), depuis la version 2 de l'enregistrement ; un enregistrement plus ancien est relu une fois.
- **Bulles** (`chat`, scenes.js) : une seule dans toute l'année (pire trade). Une par scène, c'était lourd (MYd, 25 déc.).
- **Neuronal** (`neuronalYear`) : `GET /ext/v1/player/<id>/year?y=` rend le rang, les partenaires et la portée à deux trades. Seulement si
  `neuronalLookup` est coché ; sinon, ou route absente, la scène n'existe pas.
- **Trades manqués** : la liste est triée par date d'ENVOI. S'arrêter au premier trade connu perdait ceux acceptés sur le tard : on la
  relit en entier à chaque ouverture. La liste v2 la recoupe (une page toutes les 3 s, deux fois par jour au plus). Un détail illisible
  est retenté à trois ouvertures différentes.
- **Lire pendant que ça joue** : les détails sont pris à intervalles réguliers dans toute l'année, donc une lecture en cours en donne déjà une
  image juste ; les scènes à venir se refont avec ce qui est lu, l'écran final se met à jour à la fin de la lecture.
- **Entre les scènes** : une bande de couleur puis le nouveau fond, par `clip-path` (cercle, portes, diagonale, volet : `FX`). La scène
  attend le prochain temps fort de la musique, 1,2 s au plus (`toBeat`, tempo mesuré sur chaque fichier : à refaire si on en change).
- **Noël** (`noel.js`) : du 1er décembre au 6 janvier. Mouvements réduits : le décor reste, immobile.
- **Robux** : le résumé des transactions de Roblox, sur douze mois glissants (5 requêtes par minute, gardé 1 h). Format non documenté :
  un champ absent ou inconnu disparaît, et sans total il n'y a pas d'écran.
- **Scènes** (`scenes.js`) : du HTML animé en CSS, l'état normal est l'état final. `card.js` dessine la carte à partager (1080 × 1350).
  L'avatar 3D est celui du Studio Flex, avec l'image de Roblox en repli. Pas d'export vidéo (MYd, 25 déc. : ça se vit dans la page).
- **Musique** (`music.js`, `assets/wrapped/`) : trois morceaux composés en local par ACE-Step 1.5 (licence MIT) avec
  `tools/wrapped-music.py`. Si le navigateur refuse le son avant un premier geste, il part à ce geste.
- `prefers-reduced-motion` : chaque écran s'affiche fini, et on passe au suivant à la main.
- Aperçu : `tools/preview/wrapped.html` (`?sheet=large|haut` : toutes les scènes ; `?shot=best&s=1.5` : une scène à cet instant ; `?card`,
  `?slow`, `?anon`, `?lang=en`).

### Mes items : la vente en lot (25 déc.)

`popup/sellmany.js` (liste, règles de prix, file) et `api.sellMany` (un item, `count` copies). Le popup mène la file, un
item par message `ronote:sell-many` ; le fermer l'arrête. Retirer = le même PATCH avec `isOnSale: false`. Un 429 rend
`{ wait, done }` et la reprise saute les copies de `done` ; la 2SV suit `askTwoStep`, et un second défi après une copie
passée se redemande. `ronote:sell-prep` lit les `collectibleItemId` de tout le lot (120 par requête), gardés en mémoire.
Quatre refus de suite arrêtent la file. 100 copies d'un même item au plus.

### Page d'un limited : value et vente rapide (25 déc.)

Structure relevée sur roblox.com : la rangée est le premier enfant de `#item-details`, avec les classes de
Roblox (l'en-tête au-dessus est flottant : un bloc posé entre les deux passe dessous). Elite : `premiumElite`, contrôlé
par le worker. La vente (`content/item-sell.js`) se pose avant
`#item-details-limited-inventory-container` et replie la liste de Roblox (`.item-details-limited-inventory`, hauteur 0)
sans la retirer. Copies par `ronote:sale-copies`, envois par `ronote:sell-many` avec `only`, cinq copies par message ;
code 2FA tapé dans le panneau (`ronote:2sv`). Ombre fermée et `isTrusted` : la page ne peut pas déclencher une vente.
Si Roblox ne rend pas les copies, sa liste reste telle quelle. Réglage `quickSell`.

### La page Transactions, plus courte (28 déc.)

`content/transactions.js` ne remplace rien : il marque les lignes du tableau de Roblox (`table.transactions`, tenu par React). Même jour, même item, même sens, même état « en attente » = une ligne, montant additionné ; `×N` rouvre.
Un titre par jour (nombre, total) dès trois lignes par jour en moyenne ; quand les flèches de page disent que le jour continue, le vrai
total vient du calendrier, sinon « + ».
Une ligne sans lien d'item (trade, transfert) ou au montant abrégé ne se regroupe pas. Les bandes de couleur sont reposées, car celles
de Roblox comptent aussi les lignes cachées. La page passe de 10 à 100 lignes une fois par visite (une lecture de plus).
Quota de cette liste : la cinquième lecture d'affilée est refusée (« Unknown Error » une minute ou plus), RoNote n'y ajoute donc rien.
**Calendrier des ventes** (`content/sales-calendar.js`) : il passe par l'API du Creator Hub, bien plus large (60 lectures par minute) :
`POST apis.roblox.com/transaction-history-api/v1/holders/USER/{id}/virtual-transactions:totals`, corps `{query:{filter:{startUtc,endUtc,
currency:'Robux'},virtualTransactionTypes:['ITEM_SALE'],sort}}` → `transactionCount`, `revenueRobux`, `pendingRobux` ; `:search` rend les
lignes, 100 par page, et la suite exige `page.cursor` **et** `asOfTime`. Un filtre inconnu est ignoré sans erreur. Une année pleine :
365 lectures, à 45 par minute, une seule fois ; ensuite deux lectures si rien n'a bougé, puis une dichotomie du côté qui diffère. Gardé : `salesDays` = `{uid, days:{jour:[nombre,
somme]}}`. La liste affichée est reconnue à `transactionType=Sale` dans les requêtes de la page, ses libellés étant traduits. Couleur : en
racine de la part du plus gros jour.
Le même jour, une page redessinée (jour par jour, lecture et historique à nous) a été codée puis rejetée par MYd : commit 95559c1.
Réglage `dayTransactions`. Aperçu : `tools/preview/transactions.html`.

### Values affichées sans attendre (25 déc.)

La table Rolimon's (et RoUtility) expire au bout de 5 min. `getCatalog(settings, { fast: true })`, pour tout ce qui
s'AFFICHE sur roblox.com, rend la table gardée si elle a moins de 24 h et charge la neuve derrière ; son écriture
(`roli`, `routility`) redessine les pages. Alertes, portefeuille et Mass send gardent l'attente d'une table fraîche.
La demande Neuronal n'est plus attendue que 250 ms (`partial` : la page redemande 2 s après). Test : `tools/test-values.mjs`.

### Vente : requêtes et numéros (25 déc.)

`marketplace-sales` annonce 50 requêtes par minute (`x-ratelimit-*`) : porte `sales` à part dans `api.js` (48/min, 2 à la
fois), qui attend la minute suivante quand il en reste moins de 3. `recentQuote` garde les copies 1 min et `sellMany` les tient à jour
après chaque envoi ; frais et plancher gardés 10 min, le plancher n'est relu qu'après un refus. `rareSerial` : numéro
≤ 100, répété, suite ou 1337 ; jamais pris par un lot (`kept`), seulement par `only`. Le panneau ne lit rien tant que la
liste est à plus de 700 px sous l'écran.

### Photos de profil bloquées sur /trades (25 déc.)

Roblox abandonne une photo restée « Pending » (`icon-pending`) jusqu'au rechargement. `content/faces.js` les repère une fois
par seconde, les demande ensemble (`ronote:faces` → `getUserHeadshots`, gardées 1 h) et les pose en fond du conteneur, que
React ne touche pas. Pas prête : 3 s, 10 s, 30 s, 1 min, 2 min, puis plus rien. Test : `tools/test-faces.mjs`.

## Les autres extensions : RoPro, RoValk, BTRoblox (`RoNoteOthers`, 26 déc.)

Essayé avec leur vrai code (RoPro 1.7.3, RoValk 3.6.1) sur `tools/fixtures/trade-detail.html` : un RAP de 930 suivi de la value 410
de RoValk était lu 930 410, et le bandeau annonçait +928 980 au lieu de −500.

- **Une seule porte**, en tête de `content/tradedom.js` : `text(el)` (le texte de Roblox), `alien(el)` (un ajout, le nôtre ou le leur),
  `added(el)` (leurs ajouts), `scan()` avant chaque lecture. Rien trouvé : on lit comme avant. Tout nouveau code qui lit un texte ou
  compte des images dans une carte de Roblox passe par là.
- **Reconnues à leurs éléments**, sans permission ni sondage de `chrome-extension://`. Les sélecteurs visent ce qu'elles AJOUTENT :
  RoPro et BTRoblox posent aussi des classes et attributs sur des éléments de Roblox (`data-ropro-formatted`, `btr-…`), qu'il ne faut pas écarter.
- **Placement** : la pastille d'une ligne se mesure et passe à gauche de leurs totaux ; un filet où RoValk écrit son gain n'est plus
  masqué par le bandeau ; les lignes de total de RoPro restent collées à celle de Roblox (marge négative), les nôtres suivent.
- **`hideDoubles`** (coupé) : du CSS sous `html[data-rn-solo]`, qui exige notre élément à côté (`:has`). Rien n'est retiré du DOM.
- `storage.others` : date de dernière vue par extension, pour les Réglages seulement.

Si l'une change ses classes, le défaut revient pour elle : compléter `KNOWN` et le groupe « Avec RoPro et RoValk » de `tools/selftest.js`.

## Ce que la contribution envoie, et pourquoi (26 déc.)

Mesuré sur la base de Neuronal avant de toucher au code :

- **Les best prices ne partent plus.** Le serveur relit tout le catalogue toutes les deux minutes : une lecture de l'extension
  n'était jamais plus fraîche que la sienne. `/ext/v1/prices` rend 503, les anciennes versions se taisent six heures.
- **Un trade avec un bundle ou un visage part sans `uaid`** : la v2 de Roblox ne donne qu'un UUID, que le réseau ne connaît pas.
  Rien à corriger ici, le serveur retrouve les copies par le contenu exact du trade.
- **Toute la page des trades conclus** (`snapshot.completedIds`, 100) : Roblox la trie par date de création, un trade accepté tard
  était au-delà des 25 du popup. Détail manquant : 2 relectures par passage ; un 400 ou un 404 est noté, sinon il les prendrait toujours.
- **Les trades avant la présence** (28 déc.) : Neuronal annule un trade trouvé par son bot quand le compte se montre ensuite sans l'avoir dit
  (`ronote_silence`). La présence due attend donc une liste fraîche (`completedAt`) dont tous les trades sont partis, une demi-heure au plus.
  L'envoi passe avant le portefeuille, et `stepCompleted` tourne pour un contributeur même sans alerte (ni notification ni journal).
- **Les inventaires d'autres joueurs** (`noteInventory`, `shareInventories`) : notés par `collectiblesOf`, jamais lus pour ça.
  Case à part (`neuronalShareInv`), jamais allumée chez qui avait consenti à l'ancienne liste. Les écritures passent l'une après
  l'autre (`invChain`) : le Mass send en lit plusieurs à la fois, et `storage.session` n'a pas de transaction.

## Test de vitesse et refus freinés (30 déc.)

- `node tools/speed.mjs [dossier] [passages] --only=pages,repos,trades,web` : l'extension chargée dans un Chrome neuf (`Extensions.loadUnpacked`),
  profil CPU rangé par fichier. Avant/après sur la même machine seulement, rien d'autre en route : ce sont des ordres de grandeur.
- Mesuré le 30 déc. : 12 à 14 ms de RoNote sur une page publique de Roblox (400 à 750 ms de script au total), 12 ms pour ouvrir deux trades du banc.
  Le vrai coût était l'arbre du thème Neuronal (`synapse.js`), redessiné à chaque image de l'écran. 30 images par seconde quand lui seul
  bouge, pleine cadence pour un signal ou un clic, arrêt après 60 s sans geste (`asleep`). Au repos, par seconde : popup 48 → 27 ms,
  réglages 94 → 42 ms ; les six autres thèmes sont à 3 à 6 ms.
- **Refus freinés** : `apiPost` ne relaie plus un 429 par un onglet et rend `retryAfter`. Le popup tient la file (`sendDecline`, `nixing`) : un refus
  à la fois, le délai de Roblox doublé à chaque échec de suite, abandon après 4 reprises ou au-delà de 120 s. File en mémoire, exprès : fermer RoNote
  l'arrête, rien ne se refuse dans le dos du joueur. Accepter, contrer, envoyer : `failText` donne le délai, sans reprise automatique (des items bougent). Sur roblox.com, `hook.js` signale le 429 et `send-quota.js` l'affiche, sans rejouer.
- Essai : `tools/preview/popup.html?frein=1`. La limite réelle de Roblox n'est pas connue.
