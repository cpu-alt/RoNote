# Politique de confidentialité : RoNote

**Dernière mise à jour : 23 décembre 2026 · Version 2.20.2**

*[English version](PRIVACY.md)*

RoNote est une extension de navigateur qui affiche des notifications sur les trades
Roblox. Elle est conçue pour fonctionner **entièrement sur ton ordinateur**.

## En une phrase

**RoNote n'envoie aucune de tes données à qui que ce soit.** Il n'y a pas de
serveur RoNote, pas de compte à créer, pas de télémétrie, pas de publicité, pas
d'analyse d'audience, et rien n'est jamais vendu ni partagé.

## Les données auxquelles RoNote accède

Quand tu es connecté à Roblox, RoNote lit, depuis ton navigateur :

- **tes trades** : reçus, envoyés, terminés, refusés : identifiants, dates, statut ;
- **les objets de ces trades** : noms, identifiants, vignettes, valeurs ;
- **le profil public du joueur en face** : pseudo, nom d'affichage, avatar ;
- **ton propre pseudo et ton identifiant Roblox**, pour savoir de quel compte il s'agit ;
- **ton inventaire**, si tu utilises l'onglet Portefeuille ou l'alerte de réévaluation.

## Où ces données sont stockées

Uniquement dans le **stockage local** de ton navigateur (`storage.local`), sur ta
machine. Concrètement : tes réglages, l'état de suivi des trades, l'historique de la
valeur de ton compte et le journal des événements.

Par défaut, ce stockage est **local et non synchronisé** : rien ne remonte vers ton
compte Google ni vers aucun autre appareil.

**Exception, seulement si tu l'actives : « Synchroniser mes appareils »** (Réglages,
désactivé d'office, à activer sur chaque appareil). RoNote écrit alors aussi dans le
stockage synchronisé de ton navigateur (`storage.sync`), que l'éditeur du navigateur
(Google, Microsoft ou Mozilla) transporte vers tes autres appareils connectés au même
compte. Ce qui est copié : tes réglages (dont ta Watchlist : ids, noms et prix cibles des items), les joueurs suivis, ignorés ou mis
de côté (id et pseudo Roblox, sans avatar), et pendant 3 heures les ids des
notifications de trade montrées ou fermées (`ronote:<type>:<idDuTrade>`), pour qu'un
trade ne sonne pas deux fois. S'y ajoutent la date de chaque changement (pour garder le plus
récent) et un identifiant tiré au hasard par appareil (rien qui te désigne). Jamais copiés : le contenu de tes trades, le
portefeuille, le journal, la session Roblox, les images et sons importés, et ton choix
Neuronal (chaque appareil le demande). Aucun serveur de RoNote ni de Neuronal n'est
utilisé. Couper l'option arrête les copies.

Le **code 2FA automatique** a sa propre case, « Sur tous mes PC » (voir plus bas) :
cochée, sa clé, chiffrée, passe aussi par ce stockage synchronisé.

Pour tout effacer : désinstalle l'extension, ou utilise **Réinitialiser** dans les
réglages. Il n'y a aucune copie ailleurs à supprimer.

## Les seules connexions réseau

Par défaut, RoNote ne contacte que deux domaines, tous deux déclarés dans son manifeste :

| Domaine | Pourquoi | Ce qui est envoyé |
|---|---|---|
| `*.roblox.com` | Lire tes trades, les objets, les vignettes, les profils, le meilleur prix de revente des items de ta Watchlist, et tes dernières ventes (ta page Transactions, pour te prévenir quand un item est vendu ; à couper dans les réglages) | Rien d'autre que la requête elle-même, avec la session Roblox déjà présente dans ton navigateur |
| `routility.io` | Seulement si tu actives **Values RoUtility** dans les réglages : télécharger sa table publique de cotes | **Rien sur toi** : la même table publique pour tout le monde |
| `*.rolimons.com` | Télécharger la table publique des valeurs d'objets et, quand tu ouvres un objet, son historique public (aussi sur ta propre page joueur Rolimon's, pour le profit affiché sous chaque item). Quand tu ouvres la vue Rolimon's du popup, ou en fond si tu actives les alertes de deals, sa page Deals publique et l'activité des deals. Avec le suivi du portefeuille, lire ton profil Rolimon's public. Quand tu ouvres la fiche d'un joueur ou son profil Roblox, lire le sien | Pour la table et les historiques, **rien te concernant** : les mêmes pages publiques pour tous. Pour le suivi du portefeuille, ton **identifiant Roblox**, déjà public, pour trouver ton profil. Pour la fiche d'un joueur, **son** identifiant Roblox, public lui aussi |

**Garde-robe.** La page demande à Roblox, avec ta session, ton avatar, ton inventaire portable, les items du
catalogue que tu cherches et leurs modèles 3D. Ta tenue n'est modifiée que si tu cliques « Enregistrer sur Roblox ». Rien ne
va ailleurs que chez Roblox. Une image de ton avatar et la liste des items portés restent dans ton navigateur, pour ouvrir la page plus vite.
Si tu essaies des items que tu n'as pas, le volet « À acheter » lit aussi ton solde de Robux, seulement pour l'afficher (il n'est pas gardé).
« Acheter sur Roblox » ouvre roblox.com et y remplit **le panier de Roblox** avec ces items. RoNote n'achète rien : la confirmation se fait sur Roblox, par toi.

**Pages prêtes au survol.** Quand ta souris s'arrête sur un lien de roblox.com, ton navigateur demande cette page à
Roblox avant ton clic, comme si tu l'ouvrais (12 par minute au plus). Rien ne va ailleurs que chez Roblox ; à couper
dans les réglages.

Rolimon's est **désactivable** dans les réglages. Sans lui, RoNote se rabat sur le
RAP fourni par Roblox et ne contacte plus que Roblox.

**Option Fiches Neuronal (coupée par défaut).** Si tu l'actives (Réglages ›
Valeurs), le navigateur te demande l'accès à `neuronal.live`, le site du réseau
Neuronal tenu par l'auteur de RoNote. Quand tu ouvres ensuite la fiche d'un
joueur ou d'un objet, RoNote demande à `neuronal.live/ext/v1/` ce que le réseau
en sait : **seul l'identifiant Roblox de ce joueur ou de cet objet** est envoyé,
sans cookie ni rien te concernant. La route ne fait que lire : elle n'ajoute
personne au réseau. Avec cette option, RoNote télécharge aussi, une fois par
heure au plus, la table de demande des objets (`neuronal.live/ext/v1/demand`)
affichée sur les pages de trade : la même liste pour tous, **rien n'est envoyé**
avec. Couper l'option rend la permission.

**Mon profit sur Rolimon's (RoNote premium).** Quand tu ouvres ta propre page joueur Rolimon's, RoNote demande à
`neuronal.live/ext/v1/profit` ce que valaient tes items le jour où tu les as eus : il envoie **les identifiants de
ces items et la date où chacun est arrivé**, tels que Rolimon's les affiche publiquement, avec ta session premium.
Rien n'est enregistré, et chaque copie n'est demandée qu'une fois. L'option se coupe dans les réglages.

**Option Contribuer au réseau Neuronal (coupée par défaut).** Si tu l'actives
(Réglages › Valeurs), avec la même permission sur `neuronal.live`, RoNote envoie
à `neuronal.live/ext/v1/` trois choses, et seulement elles : **la présence de ton
compte** (identifiant Roblox, pseudo, nom affiché, version de l'extension et
valeur de ton inventaire si le suivi du portefeuille est actif), au plus toutes
les 6 heures, pour que le réseau te montre sur sa carte comme utilisateur
RoNote ; et **tes trades terminés**, chacun une seule fois, tels que Roblox les
a rendus : les objets de chaque côté (identifiants, exemplaires, numéros de
série), les **Robux** de chaque côté, et l'identifiant et le pseudo Roblox de
ton partenaire ; et **les meilleurs prix en vente que RoNote a déjà lus** (ta
watchlist, la fiche d'un objet) : seulement l'identifiant de l'item, son prix
et l'heure de lecture, regroupés au plus toutes les 10 minutes, sans rien de
ton compte ni des vendeurs. Les trades dont RoNote a déjà lu le détail partent
tels quels ; s'il en manque un, RoNote le relit une fois (2 par vérification
au plus), puis plus jamais. Les prix n'ajoutent aucune requête vers Roblox. Ni cookie, ni jeton, rien de ta
navigation. Couper l'option arrête tout de suite les envois.

**La page neuronal.live voit RoNote.** Sur `neuronal.live` (et nulle part
ailleurs), la page peut demander deux choses à RoNote : s'il est installé, avec
sa version et l'état de la contribution (oui ou non), et d'ouvrir ses réglages
Neuronal. Rien d'autre n'est répondu : ni compte, ni trade, ni réglage. Sur
Chrome, la page peut le demander dès que RoNote est installé ; sur Firefox,
seulement une fois l'accès à `neuronal.live` accordé.

**RoNote premium (facultatif, pour les abonnés du Discord Neuronal).** Les Fiches
Neuronal, les Profils et les Deals ne sont servis par `neuronal.live` qu'aux abonnés.
Pour les débloquer (Réglages › Premium), tu choisis **Connecter Discord** ou tu
entres la **clé** reçue du Discord Neuronal. *Connecter Discord* ouvre la page de
connexion de Discord elle-même, par le navigateur (permission `identity`) ; Discord
ne donne à Neuronal que ton **identifiant et ton nom Discord** (portée `identify` :
ni e-mail, ni liste de serveurs, ni messages). Avec une clé, RoNote envoie la clé et
l'identifiant et le pseudo Roblox du compte qu'il suit. Pour prouver que ce compte
Roblox est bien le tien, tu colles un court code dans la description **publique** de
ton profil Roblox, que `neuronal.live` relit sur la page publique du profil ; RoNote
n'envoie jamais ta session ni ton cookie Roblox. À la place du code, tu peux
**te connecter avec Roblox** : la page d'autorisation de Roblox elle-même (OAuth 2.0,
portées `openid` et `profile`) donne à `neuronal.live` ton identifiant et ton pseudo
Roblox, rien d'autre. RoNote garde ensuite un **jeton
signé** (valable 24 h, renouvelé tout seul) dans son stockage local et le joint, avec
l'identifiant Roblox suivi, aux seules requêtes premium. Neuronal garde ton
identifiant Discord, l'identifiant et le pseudo Roblox liés, et tes sessions (des
dates seulement), pour vérifier ton abonnement à chaque requête. *Se déconnecter*
ferme la session sur le serveur et efface le jeton. Le premium est indépendant de la
contribution : se connecter n'envoie rien de tes trades.

**Montrer mon Discord sur mon profil Roblox (RoNote premium, désactivé par défaut).** Si tu
l'actives, Neuronal laisse les autres utilisateurs de RoNote voir ton nom, ton pseudo et ton
avatar Discord sur ta page de profil Roblox. Le désactiver le retire aussitôt. Quand tu
ouvres le profil Roblox de quelqu'un, et seulement si tu as déjà donné l'accès à
`neuronal.live`, RoNote envoie **son** identifiant Roblox public à Neuronal pour connaître son rang d'abonné Neuronal (et, si tu es abonné Insider ou Elite, ses derniers trades prouvés) et savoir s'il a
choisi de montrer son Discord ; la réponse est gardée 30 minutes dans ton navigateur.

**Partager un proof (RoNote premium, Elite Neuronal seulement).** Sur un trade terminé,
le bouclier du mode proof ouvre à droite un panneau qui prépare les cinq lignes que Rolimons
demande dans son salon #proofs (objets, values, expéditeur, destinataire, date), que tu
peux modifier. Seulement quand tu cliques *Envoyer dans mes MP*, RoNote prend une capture de
l'onglet, la découpe sur le trade (et, si tu coches la case, la liste des trades avec les
autres pseudos cachés par le mode proof), et envoie l'image et les cinq lignes à
`neuronal.live` avec ton jeton premium. La capture utilise la permission `activeTab`, donnée
par un clic sur l'icône de RoNote dans cet onglet, ou la permission facultative de capture
si tu l'as accordée une fois (*Autoriser les captures*) ; sans elles, tu peux la prendre avec le
partage d'onglet de Chrome, qui te demande d'abord. Neuronal te les renvoie, **à toi**, en MP
Discord par son bot RoOp Tracker, et ne garde pas l'image.

**Trade ads automatiques (désactivées par défaut).** Si tu les actives (menu
du compte › Trade ads automatiques), RoNote publie l'annonce que tu as composée (les items
que tu offres, les items ou tags demandés) sur les sites cochés, à l'intervalle choisi, jamais
plus d'une fois toutes les 15 minutes par site. Il réutilise la session que **tu** as ouverte
sur chaque site dans ton navigateur : RoNote ne demande, ne garde ni ne tape aucun mot de
passe, et ne lit aucun cookie. Ce qui part, c'est l'annonce elle-même et ton identifiant
Roblox : vers `api.rolimons.com` (Rolimon's), et vers `routility.io` (RoUtility) seulement
après que tu as accordé cette permission facultative.

**RoOp dans le chat (RoNote premium).** RoOp est un contact épinglé dans le panneau de chat de
Roblox, local à RoNote : rien de ce que tu lui tapes ne part vers Roblox ni vers un autre joueur.
Seulement quand tu lui envoies une commande (comme `/value pseudo`), RoNote envoie le texte de cette
commande à `neuronal.live` avec ton jeton premium ; Neuronal exécute la même commande que sur
Discord et renvoie sa réponse. Neuronal compte les commandes, il n'en garde pas le texte.

**Continuer sur le serveur (RoNote premium, désactivé par défaut).** Seulement si tu cliques
*Continuer sur le serveur* et accordes la permission facultative `cookies`, RoNote lit tes cookies de
session sur `rolimons.com` et `routility.io` (ceux que ton navigateur envoie à leurs API d'annonces,
ou, si ton navigateur les a rangés à part, par exemple avec les cookies tiers bloqués, ta session
Rolimon's par son nom et les cookies de `routility.io` ; **jamais un cookie Roblox**, jamais un autre site) et les envoie à `neuronal.live`, avec ton annonce, ses
réglages et les items qui peuvent être tirés (identifiants, noms et values de tes items échangeables ;
la table publique des values). La même permission est demandée quand tu cliques *Se connecter* pour un site d'annonces, seulement
pour vérifier dans ton navigateur que la session est bien là. Avec cette permission accordée, quand un site répond « connexion à refaire » alors que tu
es connecté, RoNote refait aussi cet envoi une fois avec ta session de ce site jointe, dans ton
navigateur (rien ne part ailleurs). Neuronal garde les sessions **chiffrées**, ne s'en sert que pour
publier ton annonce sur ces sites pendant la durée choisie, ou sans limite jusqu'à ce que tu reprennes,, ne les renvoie
jamais, et **les efface** quand tu cliques *Reprendre ici*, à l'échéance, au premier refus d'un site
ou quand ton accès se termine.

**Une installation depuis le zip GitHub** (mode développeur) ne se met pas à jour seule :
toutes les 6 heures au plus, RoNote lit le numéro de la dernière version publique sur
`api.github.com` (`/repos/cpu-alt/RoNote/releases/latest`), sans cookie et **sans rien envoyer
te concernant**, pour te proposer de la télécharger. Une installation depuis un store ne fait pas
cette requête : c'est le navigateur qui cherche les mises à jour.

**Sans ces options, aucune requête ne part vers un autre domaine.**

**Mass send, tests sur Discord (coupé par défaut).** Si tu branches un webhook
Discord (page Mass send, bouton Discord), le navigateur te demande l'accès à
`discord.com`. Ensuite, et seulement pendant un **test** (bouton « Tester », qui
n'envoie aucun trade), RoNote poste dans **ton** salon, par l'URL de webhook que
tu as collée : pour chaque trade simulé, le **pseudo et l'identifiant Roblox du
joueur visé**, les **noms des items** des deux côtés avec leur value et leur RAP,
et le bilan ; à la fin, le total du test. Rien d'autre, et rien de ton compte.
L'URL du webhook reste dans le stockage local de ce navigateur ; « Débrancher »
l'efface. Ces messages sont alors soumis aux règles de Discord.

## L'utilisation de ta session Roblox

Pour lire *tes* trades, RoNote interroge l'API de Roblox en réutilisant la session
déjà ouverte dans ton navigateur : exactement comme le fait le site roblox.com quand
tu navigues dessus.

RoNote **ne lit pas ton mot de passe, ne le stocke pas et ne le transmet pas**. Elle
ne copie pas non plus ton cookie de session : celui-ci reste géré par le navigateur,
qui l'attache lui-même aux requêtes vers Roblox.

**Code 2FA automatique (désactivé tant que tu ne l'actives pas).** Si tu enregistres dans
les réglages la clé secrète de ton application d'authentification, RoNote la chiffre
(AES-GCM 256, clé tirée de ton mot de passe RoNote par PBKDF2-SHA256, 600 000 tours) et
la garde pour ce compte Roblox : avec « Sur tous mes PC » (coché d'office), dans le
stockage synchronisé du navigateur, que Google, Microsoft ou Mozilla portent à tes
autres ordinateurs connectés au même compte, toujours chiffrée ; sinon dans le stockage
local de ce PC seulement. Quand Roblox
demande le code, RoNote la déchiffre avec le mot de passe que tu tapes, calcule le code
à 6 chiffres et l'envoie à Roblox, comme si tu l'avais tapé. Hors de cette copie
synchronisée et chiffrée, la clé n'est jamais envoyée, ni à Roblox ni à Neuronal ni ailleurs, ni incluse dans l'export des réglages ;
ton mot de passe RoNote n'est gardé nulle part. *Sur mon téléphone* (et l'activation) l'affiche à l'écran
en QR code et en texte, pour l'ajouter à ton application d'authentification : le QR est dessiné par RoNote,
sur ton PC, rien n'est envoyé, et il disparaît au bout de 90 secondes ou dès que tu quittes la page. *Remplir le code tout seul* (sur ce PC, allumé d'office, « jusqu'à la fermeture du
navigateur » ; aussi 8 h ou 1 h, ou éteint) : une fois ton mot de passe tapé, la clé déchiffrée reste dans la mémoire de session
du navigateur (`storage.session` : jamais écrite sur le disque, effacée à la fermeture du navigateur ou par
*Verrouiller*), lisible par l'extension seule, pas par les pages web. Pendant ce temps, RoNote remplit le code tout
seul : dans RoNote, et dans la fenêtre de vérification de Roblox sur roblox.com, où la page ne reçoit que le code à
6 chiffres du moment, jamais la clé, et seulement si la première méthode de ton compte est l'application
d'authentification. Quand tu lances un mass send avec le code déverrouillé, ou que tu tapes ton mot de passe pour lui, cet envoi
garde la clé dans la même mémoire de session jusqu'à sa fin, même si la durée choisie passe (jamais si tu as choisi de ne pas la
garder ouverte, sauf si tu lies toi-même le code à l'envoi). *Retirer* l'efface, sur tous tes PC. À savoir : la clé
et ta session Roblox sont alors sur le même ordinateur, protégées par ce seul mot de
passe ; choisis-en un solide, qui ne sert nulle part ailleurs.

## La seule action qui modifie ton compte

RoNote peut **refuser** un trade reçu, **annuler** un trade envoyé et, depuis la
version 2.16.0, **accepter** un trade reçu. Toujours sur ton clic explicite, en deux
temps : un premier clic arme le bouton, un second dans les 5 secondes confirme.
Accepter transfère des objets et ne se défait pas : c'est pour cela que le second
clic est obligatoire. Si Roblox exige une vérification en deux étapes, RoNote ne
la contourne pas : il ouvre le trade sur roblox.com, où tu termines toi-même.

RoNote peut aussi envoyer une **contre-offre** à un trade reçu, composée dans
son éditeur : tu choisis les objets et les Robux de chaque côté, l'écart est simulé,
puis l'envoi se confirme en deux clics, de la même façon. Pour te proposer les
objets, RoNote lit les limiteds des deux joueurs sur `inventory.roblox.com`, au
moment où tu ouvres l'éditeur ; rien n'en est conservé. RoNote **ne crée jamais de
trade de lui-même** : chaque envoi part d'un clic, ou d'un mass send que tu as lancé.

**Mass send (depuis la 2.19.5).** Sur sa page Mass send, tu assembles un scénario (tes items à
donner, les joueurs à contacter, tes règles de profit) puis tu cliques *Lancer* et confirmes :
RoNote envoie alors des trades **depuis ta session Roblox**, un par un, au rythme choisi (30 s
d'écart au moins), jusqu'au nombre maximal fixé, et s'arrête au premier frein de Roblox
(limite de débit, vérification en deux étapes). Pour trouver les joueurs, il lit sur
`inventory.roblox.com` la liste publique des propriétaires de l'item choisi et l'inventaire
échangeable de chaque joueur, la page publique de l'item choisi sur `www.rolimons.com` (son
registre des copies : qui en possède une et quand il a été vu en ligne), les listes de Profile
discovery de Neuronal (la même requête que l'onglet Profils du popup, seulement si tu as activé
les fiches Neuronal), ou reprend les partenaires de ton propre journal. Avec le bloc « Ne pas
contacter », il télécharge aussi, une fois par heure au plus, la liste des bots de trade de
Neuronal (`neuronal.live/ext/v1/bots`, la même pour tous, **rien n'est envoyé** avec ; seulement
si tu as activé les fiches Neuronal). Les scénarios, le
journal de l'envoi et la liste des joueurs déjà contactés restent sur ton PC (`storage.local`) ;
**rien n'est envoyé à RoNote ni à Neuronal**. Tu peux mettre en pause ou arrêter à tout moment.

Sur `roblox.com/my/avatar`, le panneau RoNote peut aussi **changer ce que porte ton
avatar** (`avatar.roblox.com`), seulement sur ton clic : porter ou retirer un
accessoire, remettre une tenue. Quand tu te sers de sa recherche, il lit la
liste de tes accessoires et vêtements sur `avatar.roblox.com`, et leurs vignettes sur
`thumbnails.roblox.com`. Cette liste ne vit que dans la page ouverte.
Pour montrer l'aperçu plus vite, il demande à `avatar.roblox.com` de dessiner la tenue que tu
choisis ou l'accessoire que tu survoles, sans rien enregistrer ; rien n'est envoyé à RoNote ni à Neuronal.

Quand tu utilises une **clé d'essai** offerte par le staff Neuronal, RoNote envoie à Neuronal la clé et
les identifiants des comptes Roblox suivis par ton RoNote. Neuronal les garde avec ton compte Discord
pour vérifier qu'une clé n'est jamais utilisée par son créateur ou un de ses comptes, et journalise
quel compte Roblox a utilisé quelle clé. L'accès se ferme tout seul à la fin de l'essai.

## Les permissions demandées, et pourquoi

| Permission | À quoi elle sert |
|---|---|
| `storage` | Conserver tes réglages et l'état de suivi entre deux démarrages |
| `alarms` | Déclencher la vérification périodique des trades |
| `notifications` | Afficher les notifications bureau : la fonction même de l'extension |
| `scripting` | Lire le trade affiché à l'écran quand l'API ne renvoie pas le détail |
| `offscreen` | Jouer le son d'alerte, un service worker Chrome ne pouvant pas produire d'audio |
| `sidePanel` | Ouvrir RoNote dans la barre latérale du navigateur, si tu choisis ce mode |
| `identity` | Ouvrir la page de connexion de Discord pour *Connecter Discord* (RoNote premium), seulement quand tu cliques dessus |
| `activeTab` | Prendre la capture de *Partager un proof* (RoNote premium), seulement de l'onglet où tu as cliqué l'icône de RoNote, seulement quand tu cliques *Envoyer* |
| Tous les sites (facultatif) | Seulement si tu cliques *Autoriser les captures* (Réglages › Apparence › Mode proof) : permet à *Partager un proof* de prendre sa capture sans clic préalable sur l'icône de RoNote. Ne sert à rien d'autre ; tu peux la retirer dans les réglages d'extensions du navigateur |
| `declarativeNetRequestWithHostAccess` | Corriger les en-têtes `Origin` et `Referer` des requêtes de RoNote vers Roblox, que Roblox rejetterait sinon. S'applique **uniquement aux requêtes émises par l'extension** (hors onglet), jamais à ta navigation |
| `*.roblox.com` | Le site dont RoNote lit les trades |
| `*.rolimons.com` | La table publique des valeurs, les historiques publics des objets, le profil Rolimon's public des joueurs dont tu ouvres la fiche et, avec le suivi du portefeuille, le tien |
| `routility.io` | Avec les values RoUtility activées, sa table publique de cotes |
| `rolimons.com` (optionnelle) | Demandée seulement au clic sur *Se connecter* ou *Continuer sur le serveur* (Trade ads automatiques) : permet à RoNote de voir ton cookie de session Rolimon's quand Rolimon's l'a posé pour tout son domaine (le navigateur le cache sinon). Sert à vérifier que tu es connecté et à *Continuer sur le serveur* ; aucune page n'est lue ni modifiée |
| `routility.io` (optionnelle) | Demandée seulement si tu coches RoUtility dans les trade ads automatiques (vérifie que tu y es connecté et publie ton annonce, avec la session que tu as ouverte toi-même) ou *RoUtility sans pubs* (retire les publicités du site ; rien n'y est lu ni envoyé) |
| `cookies` (optionnelle) | Demandée seulement au clic sur *Se connecter* ou *Continuer sur le serveur* (Trade ads automatiques) : vérifie, dans ton navigateur, que ta session sur le site existe après la connexion, et lit tes cookies de session Rolimon's et RoUtility (ceux que le navigateur envoie à leurs API d'annonces, ou là où il les a rangés) pour les confier, chiffrés, au serveur Neuronal, et, une fois accordée, pour refaire un envoi refusé faute de session. Jamais un cookie Roblox |
| `neuronal.live` (optionnelle) | Demandée seulement si tu actives les Fiches Neuronal ou la contribution : ce que le réseau sait d'un joueur ou d'un objet dont tu ouvres la fiche ; avec la contribution, la présence de ton compte et tes trades terminés |

## Enfants et âge minimum

RoNote ne collecte aucune donnée te concernant, quel que soit l'âge de
l'utilisateur. Seule l'option Fiches Neuronal, coupée par défaut, envoie
l'identifiant public d'un autre joueur ou d'un objet.

## Absence d'affiliation

RoNote est un projet indépendant. Il **n'est ni affilié, ni approuvé, ni sponsorisé
par Roblox Corporation ni par Rolimon's**. « Roblox » est une marque de Roblox
Corporation.

## Modifications

Toute évolution de cette politique sera publiée sur cette page, avec la date de mise
à jour ci-dessus. Le code étant ouvert, chaque changement de comportement est
vérifiable dans l'historique du dépôt.

## Contact

Une question, ou un doute sur ce document ? Ouvre une
[issue sur GitHub](https://github.com/cpu-alt/RoNote/issues).
