# Politique de confidentialité : RoNote

**Dernière mise à jour : 26 décembre 2026 · Vaut pour la version 2.20.2 et la suivante**

*[English version](PRIVACY.md)*

RoNote est une extension de navigateur qui suit tes trades Roblox. Elle fonctionne **sur ton
ordinateur**, avec la session Roblox déjà ouverte dans ton navigateur.

## En bref

- **Par défaut, rien te concernant ne va à l'auteur de RoNote.** RoNote ne parle qu'à Roblox et à Rolimon's.
- **Certaines options envoient des données**, à Neuronal, à Discord ou aux sites d'annonces. Elles sont toutes coupées tant que tu ne les actives pas, et [listées plus bas](#les-options-qui-envoient-des-données).
- **Jamais lus, jamais envoyés : ton mot de passe Roblox et ton cookie de session Roblox.**
- Pas de publicité, pas de télémétrie, pas de mesure d'audience. Tes données ne sont jamais vendues.

## Ce que RoNote lit

Depuis ton navigateur, quand tu es connecté à Roblox :

- **ton compte** : identifiant Roblox, pseudo, avatar, et si tu as Premium ;
- **tes trades** : joueurs, items, Robux, dates, statut ;
- **ton inventaire** : pour le portefeuille, l'éditeur de trade et les alertes sur tes items ;
- **tes achats en Robux de l'année**, seulement pour « Mon année » : ils restent dans ton navigateur ;
- **tes dernières ventes** : pour te prévenir quand un item se vend. Se coupe dans les réglages ;
- **tes transactions en Robux** (ventes, achats, trades, transferts, versements) : quand tu ouvres la page Transactions de Roblox, pour les montrer jour par jour : la date, le montant et l'item, jamais le nom de son acheteur ; pour un trade, un transfert ou un versement, le nom du joueur ou de la communauté. Gardées sur ton ordinateur. Se coupe dans les réglages ;
- **tes derniers messages privés sur Roblox** : l'expéditeur et le début du texte, seulement pour afficher la notification. RoNote garde l'identifiant du message pour ne pas sonner deux fois, jamais son texte. Se coupe dans les réglages ;
- **ton solde de Robux** : seulement quand la garde-robe affiche ce qu'il te resterait après un achat. Il n'est pas gardé ;
- **le résumé de tes transactions Robux** : tes totaux dépensés et reçus sur douze mois, par catégorie, pour « Mon année », et sur la période que tu choisis sur la page Transactions. Gardé sur ton ordinateur ;
- **les informations publiques des autres joueurs** : profil, présence en ligne, items échangeables, quand tu ouvres leur fiche ou prépares un trade.

## Où c'est rangé

Dans le **stockage local** de ton navigateur, sur ton ordinateur : réglages, suivi des trades,
historique de la valeur du compte, journal, trades terminés relus pour « Mon année » (items, serials,
date et partenaire ; lus d'avance en décembre et janvier) et totaux de Robux, images et sons importés,
et parmi RoPro, RoValk et BTRoblox, celles que RoNote a reconnues sur les pages de Roblox (jamais envoyé).

**Synchroniser mes appareils (coupé par défaut).** La synchronisation de ton navigateur (Google, Microsoft
ou Mozilla) transporte alors vers tes autres appareils : tes réglages, ta Watchlist, les joueurs suivis,
ignorés ou mis de côté, et pendant 3 heures les identifiants des notifications déjà montrées. Un
identifiant tiré au hasard distingue tes appareils. Tes trades, ton portefeuille, ton journal, tes images
et tes sons ne sont jamais copiés.

**Pour tout effacer :** désinstalle RoNote. Les boutons *Réinitialiser* des réglages ne remettent à zéro que tes
réglages ou le suivi des trades. Pour ce qu'une option a envoyé ailleurs, voir [Supprimer tes données](#supprimer-tes-données).

## Les connexions par défaut

| Site | Pourquoi | Ce qu'il reçoit |
|---|---|---|
| Roblox (`roblox.com` et ses serveurs d'images) | Trades, items, profils, prix, ventes, messages, avatar | La demande, avec la session Roblox de ton navigateur, comme quand tu visites le site |
| Rolimon's (`rolimons.com`) | Values des items, historiques de prix, deals, profils publics des joueurs | La page demandée. Pour un profil, l'identifiant Roblox public du joueur : le tien pour le portefeuille et « Mon année », le sien pour une fiche |

Rolimon's **se coupe** dans les réglages : RoNote utilise alors le RAP donné par Roblox.

**Pages prêtes au survol.** Quand ta souris s'arrête sur un lien de roblox.com, ton navigateur demande cette
page à Roblox avant ton clic (12 par minute au plus). Se coupe dans les réglages.

**Installé depuis le zip GitHub ?** RoNote lit le numéro de la dernière version sur `api.github.com`, toutes
les 6 heures au plus, sans rien envoyer te concernant. Une installation depuis un store ne le fait pas.

## Les options qui envoient des données

Rien de ce tableau n'arrive tant que tu ne l'actives pas ou ne cliques pas.

| Option | Ce qui part | Vers |
|---|---|---|
| Fiches Neuronal | L'identifiant Roblox du joueur ou de l'item que tu regardes ; le tien dans « Mon année » | Neuronal |
| Contribuer au réseau | Ton compte, tes trades terminés | Neuronal |
| Signaler les inventaires qui ont bougé | L'inventaire d'autres joueurs, déjà lu pour tes trades | Neuronal |
| RoNote premium | Ton identifiant et ton nom Discord, ton identifiant et ton pseudo Roblox | Neuronal |
| Montrer mon Discord | Ton choix de montrer ton Discord sur ton profil Roblox | Neuronal, puis les utilisateurs de RoNote |
| Partager un proof | Une capture du trade et cinq lignes de texte | Neuronal, puis tes MP Discord |
| RoOp dans le chat | La commande que tu tapes à RoOp | Neuronal |
| Trade ads automatiques | Ton annonce et ton identifiant Roblox | Rolimon's, RoUtility |
| Continuer sur le serveur | Ton annonce et tes sessions Rolimon's et RoUtility | Neuronal |
| Tests du Mass send | Les trades simulés | Ton salon Discord |
| Values RoUtility | Rien te concernant : une table publique est téléchargée | RoUtility |

**Neuronal** (`neuronal.live`) est le réseau de trades tenu par l'auteur de RoNote. Ton navigateur te demande
ton accord avant que RoNote puisse le contacter. RoNote ne lui envoie jamais de cookie, sauf les sessions des
deux sites de *Continuer sur le serveur*.

### Fiches Neuronal

Quand tu ouvres la fiche d'un joueur ou d'un item, RoNote envoie **son identifiant Roblox** et reçoit ce que le
réseau en sait. Les autres listes (demande, deals, profils, meilleurs prix, bots de trade) sont téléchargées
sans rien envoyer te concernant. Si tu es abonné, ton jeton premium accompagne la demande, pour vérifier ton
accès. Regarder un joueur ne l'ajoute jamais au réseau ; s'il y est
déjà, Neuronal relit son inventaire public plus tôt, sans noter qui a ouvert la fiche.

Quand tu ouvres un profil Roblox, RoNote envoie aussi **l'identifiant de ce joueur** pour connaître son rang
Neuronal et, s'il a choisi de le montrer, son Discord. Sa photo Discord vient alors des serveurs de Discord.

### Contribuer au réseau

RoNote envoie deux choses :

- **ton compte**, toutes les 6 heures au plus : identifiant Roblox, pseudo, nom affiché, version de RoNote, et valeur de l'inventaire si le portefeuille est actif ;
- **tes trades terminés**, une fois chacun : date, items avec leurs numéros d'exemplaire et de série, Robux, identifiant et pseudo Roblox de l'autre joueur.

**C'est fait pour être public** : ton compte peut apparaître sur la carte Neuronal comme utilisateur de RoNote,
et tes trades, une fois vérifiés, rejoignent ceux que le réseau montre. Couper l'option arrête tout de suite les envois.

**Signaler les inventaires qui ont bougé** est une case à part, qui ne marche qu'avec la contribution. Quand RoNote lit
l'inventaire d'un autre joueur pour l'éditeur de trade ou le Mass send, il en envoie aussi la liste : l'identifiant Roblox de ce
joueur, ses items et leur nombre, et l'heure. Ton compte et ton propre inventaire n'y sont pas. Neuronal compare cette liste à ce
qu'il connaît pour savoir s'il doit revérifier ce joueur, puis l'oublie : elle n'est ni gardée ni montrée. Accepter la carte
« Rejoindre la carte Neuronal ? » l'active aussi ; si tu contribuais déjà, elle reste coupée tant que tu ne la coches pas.

### RoNote premium

Tu te connectes avec **Discord**, qui donne à Neuronal ton identifiant et ton nom Discord (ni e-mail, ni
serveurs, ni messages), ou avec une **clé**. Pour lier ton compte Roblox, tu te connectes sur la page de Roblox
elle-même, qui donne ton identifiant et ton pseudo, ou tu colles un court code dans ta description Roblox publique.

Neuronal garde ton identifiant Discord, ton compte Roblox lié et les dates de tes sessions, pour vérifier ton
abonnement. RoNote garde un jeton signé valable 24 heures. *Se déconnecter* ferme la session et l'efface.

Certains outils premium envoient ce qu'il leur faut pour répondre :

- **Mon profit sur Rolimon's** : les identifiants de tes items et la date où tu as eu chacun. Rien n'est enregistré ;
- **Vrai prix d'un projected** : les identifiants des items affichés ;
- **Filtre par items de Profils** : les items choisis. Neuronal les garde : c'est le même filtre que sur Discord ;
- **Tracker** : le pseudo que tu ajoutes, les alertes que tu allumes ou coupes. Neuronal les garde, comme si tu l'avais fait sur Discord ;
- **Clé d'essai** : la clé et les identifiants des comptes Roblox suivis par RoNote, gardés pour éviter les abus.

### Montrer mon Discord sur mon profil Roblox

Les autres utilisateurs de RoNote voient alors ton nom, ton pseudo et ta photo Discord sur ton profil Roblox.
Couper l'option les retire aussitôt.

### Partager un proof

Seulement quand tu cliques *Envoyer dans mes MP*, RoNote prend une capture de l'onglet, la découpe sur le trade
(ou sur la liste des trades si tu le choisis) et l'envoie avec les cinq lignes que tu as relues. Neuronal te les
renvoie, **à toi**, sur Discord et ne garde pas l'image.

### RoOp dans le chat

RoOp est un contact ajouté par RoNote dans le panneau de chat de Roblox. Ce que tu lui tapes va à Neuronal,
jamais à Roblox ni à un autre joueur. Neuronal compte les commandes, il n'en garde pas le texte.

### Trade ads automatiques

RoNote publie l'annonce que tu as composée sur les sites cochés, toutes les 15 minutes au plus, avec la session
que **tu** y as ouverte. Il ne demande jamais de mot de passe.

Si tu accordes la permission facultative `cookies`, RoNote peut lire tes cookies Rolimon's et RoUtility, jamais ceux
de Roblox : pour vérifier que tu es connecté, et refaire un envoi que le site a refusé. Ils restent alors dans ton navigateur.

### Continuer sur le serveur

Pour continuer à publier quand ton PC est éteint, RoNote envoie à Neuronal ton annonce, ses réglages, la liste
de tes items échangeables et **tes cookies de session Rolimon's et RoUtility**. Neuronal garde ces sessions
**chiffrées** et ne s'en sert que pour publier ton annonce. Elles sont **effacées** quand tu cliques *Reprendre ici*,
à la fin de la durée choisie, quand un site les refuse ou quand ton accès se termine.

### Tests du Mass send sur Discord

Si tu connectes ton propre webhook Discord, chaque **test** (aucun vrai trade n'est envoyé) y écrit le pseudo et
l'identifiant Roblox du joueur visé, les items des deux côtés et le résultat. L'adresse du webhook reste dans ton
navigateur ; *Déconnecter* l'efface.

## Ce que RoNote peut faire sur ton compte Roblox

RoNote n'agit que si tu le demandes :

| Action | Comment tu confirmes |
|---|---|
| Accepter, refuser ou annuler un trade, envoyer une contre-offre | Deux clics |
| Envoyer des trades avec le **Mass send** | Tu le lances et tu confirmes, puis il envoie tout seul |
| Mettre un item en vente, ou changer son prix | Tu tapes le prix et tu confirmes ; un second clic sous le RAP ou le meilleur prix. En lot : tu coches les items, puis tu confirmes un récapitulatif ; un seul item part en un clic, deux sous le RAP. Pareil sur la page Roblox d'un limited : deux clics pour plusieurs copies |
| Retirer un item de la vente | Un clic sur cet item, ou sur ceux que tu as cochés |
| Retirer un ami ou bloquer un joueur | Deux clics |
| Changer ce que porte ton avatar | Un clic : un item dans l'éditeur, ou *Enregistrer sur Roblox* dans la garde-robe |

**Le Mass send** suit le scénario que tu as monté : 2 minutes au moins entre deux trades, 15 par heure d'office
(30 au plus), 200 par lancement. Tu peux le mettre en pause ou l'arrêter à tout moment. Pour trouver des joueurs, il
lit des listes de propriétaires et des inventaires publics. Tes scénarios et la liste des joueurs contactés restent sur ton PC.

**La garde-robe** n'achète jamais rien : elle remplit le panier de Roblox, et tu paies sur Roblox. Les tenues que tu
essaies sont dessinées par Roblox sans être enregistrées.

**La vérification en deux étapes** n'est jamais contournée. Si Roblox demande un code, tu le tapes dans RoNote, qui
le transmet à Roblox, ou tu termines sur roblox.com.

## Le code 2FA automatique

Coupé tant que tu n'enregistres pas la clé de ton application d'authentification. RoNote remplit alors le code à
6 chiffres quand Roblox le demande.

- La clé est **chiffrée** avec un mot de passe RoNote que toi seul connais (AES-GCM 256, PBKDF2-SHA256, 600 000 tours). Ce mot de passe n'est enregistré nulle part.
- Avec *Sur tous mes PC* (coché d'office), la clé chiffrée passe par la synchronisation de ton navigateur. Sinon elle reste sur ce PC.
- Une fois déverrouillée, la clé reste dans la mémoire du navigateur pendant la durée choisie, ou jusqu'à la fin du Mass send en cours. Elle n'est jamais écrite en clair sur le disque, et les pages web ne peuvent pas la lire.
- Seul le code à 6 chiffres part, vers Roblox. La clé ne va ni à Roblox, ni à Neuronal, ni à personne.
- *Sur mon téléphone* affiche la clé à l'écran pendant 90 secondes, dessinée sur ton PC.

**À savoir :** ta clé et ta session Roblox sont alors sur le même ordinateur. Choisis un mot de passe solide que tu
n'utilises nulle part ailleurs. *Retirer* efface la clé sur tous tes PC.

## Les permissions

| Permission | À quoi elle sert |
|---|---|
| `storage`, `unlimitedStorage` | Garder tes réglages, ton journal et ton historique |
| `alarms` | Vérifier tes trades régulièrement |
| `notifications` | Afficher les alertes |
| `scripting` | Lire un trade affiché à l'écran quand Roblox ne donne pas son détail, remplir le panier de Roblox depuis la garde-robe |
| `offscreen`, `sidePanel` (Chrome) | Jouer les sons, ouvrir RoNote dans la barre latérale |
| `identity` | Ouvrir la page de connexion de Discord ou de Roblox, quand tu cliques |
| `activeTab` | Prendre la capture de *Partager un proof* |
| `declarativeNetRequestWithHostAccess` | Régler les en-têtes des requêtes de RoNote, que Roblox refuserait sinon. Ta navigation n'est pas modifiée |
| `roblox.com`, `rolimons.com` | Les deux sites avec lesquels RoNote travaille |
| `neuronal.live` (facultative) | Les options Neuronal ci-dessus |
| `routility.io` (facultative) | Values RoUtility, trade ads, ou masquer les publicités du site |
| `cookies` (facultative) | Seulement les trade ads automatiques et *Continuer sur le serveur*. Jamais un cookie Roblox |
| Tous les sites (facultative) | *Autoriser les captures* pour Partager un proof. Pour les tests du Mass send, ton navigateur ne demande que `discord.com` |

**Le site neuronal.live ne peut demander que deux choses à RoNote :** s'il est installé (sa version, et si tu
contribues), et d'ouvrir ses réglages Neuronal. Il n'obtient ni compte, ni trade, ni réglage.

## Supprimer tes données

- **Sur ton ordinateur** : désinstalle RoNote.
- **Synchronisées par ton navigateur** : supprime-les depuis ton compte Google, Microsoft ou Mozilla.
- **Neuronal** : couper une option arrête les envois, mais ce qui est déjà parti reste. Pour faire supprimer ton compte et les trades que tu as envoyés, demande au staff sur le Discord Neuronal.
- **Discord, Rolimon's, RoUtility** : ce qui y a été publié suit leurs propres règles.

## Enfants

RoNote ne demande ni âge, ni vrai nom, ni e-mail, ni adresse. Les options qui envoient des données sont
coupées par défaut, quel que soit l'âge de l'utilisateur.

## Aucune affiliation

RoNote est un projet indépendant. Il **n'est ni affilié, ni approuvé, ni sponsorisé par Roblox Corporation ni par
Rolimon's**. « Roblox » est une marque de Roblox Corporation.

## Modifications et contact

Tout changement est publié sur cette page, avec sa date. Le code est ouvert : chaque changement se vérifie dans
l'[historique du dépôt](https://github.com/cpu-alt/RoNote/commits/main/PRIVACY.fr.md).

Une question ? Ouvre une [issue sur GitHub](https://github.com/cpu-alt/RoNote/issues). Les issues sont publiques :
n'y mets pas d'information personnelle.
