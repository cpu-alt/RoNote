# Journal des versions

Toutes les versions notables de RoNote : ce qui change du point de vue de
l'utilisateur, pas la liste des commits.

## En préparation

- **Refuser plusieurs trades à la suite** : les refus partent un par un. Si Roblox te limite, un message dit combien de secondes patienter, puis RoNote continue tout seul. Avant, le bouton revenait sans explication, et RoNote redemandait aussitôt, ce qui comptait double. Accepter, contrer ou envoyer trop vite : RoNote dit aussi combien de temps patienter, sans relancer à ta place. Pareil sur la page Roblox.
- **Cacher les numéros de série** : seul le numéro est flouté. L’icône et l’étiquette LIMITED restent nettes, dans tous les thèmes.
- **Thème Neuronal plus léger** : l’arbre animé demande environ deux fois moins de travail au PC, et se pose après une minute sans y toucher (barre latérale laissée ouverte pendant une partie).
- **Licence** : le code de RoNote reste public, pour que chacun puisse vérifier ce que fait l’extension, mais il n’est plus sous licence MIT. Le lire et le construire pour soi reste permis ; le republier ou le reprendre dans un autre produit demande notre accord. Les versions jusqu’à la 2.22.0 restent sous MIT.
- **Notifications refaites de fond en comble** :
  - une contre-offre est reconnue même si ton trade date de plusieurs heures. Avant, elle passait souvent pour un nouveau trade, ou « contré » arrivait seul ;
  - une seule alerte par contre-offre, avec son contenu. « Ton trade a été contré » ne part que si la contre-offre n’arrive pas ;
  - un trade que tu acceptes depuis RoNote t’envoie bien « Trade complété », environ une seconde après, et « Nouveau trade reçu » quitte l’écran ;
  - si Roblox tarde à donner le contenu d’un trade, l’alerte part quand même et se complète ensuite, au lieu de bloquer toute la surveillance 30 secondes ;
  - une alerte trouvée est gardée sur le disque jusqu’à son affichage : un navigateur qui s’endort ne la perd plus ;
  - Firefox affiche aussi le verdict et les chiffres ;
  - le bouton **Tester** explique où autoriser les notifications sous Windows, macOS ou Linux.
- **Tout le trade à l’écran, sans défiler ni dézoomer** : les totaux d’un côté tiennent sur une seule ligne, les images des items s’ajustent à la hauteur de ta fenêtre, et Accept, Counter, Decline restent toujours visibles. Dans tous les thèmes.
- **Chaque partie du trade dans son cadre** : ce que tu donnes, ce que tu reçois, et les écarts de RAP et de Value entre les deux, à la même largeur. Pareil quand tu composes un trade : les deux inventaires et les deux offres ont chacun leur cadre (thèmes Liquid Glass, Void, Neko, Roblox 2017 et 2008).
- **Ton image de fond, une seule pour la page et la barre latérale** : elle traverse les deux sans coupure, avec la même teinte. Ouvre, ferme ou élargis la barre : l’image ne bouge pas.
- **Bulles de chat refaites** : rondes, avec la photo en grand, le nombre de messages non lus (il était caché), la présence, et au survol le nom et une croix pour fermer. À la forme de chaque thème.
- **Jeux favoris refaits** : cherche un jeu par son nom (ou colle son lien) et ajoute-le d’un clic. La fenêtre propose aussi le jeu de la page ouverte et tes derniers favoris Roblox. Jusqu’à **12 jeux** au lieu de 3, avec leur grande icône, leur nom et le nombre de joueurs en ce moment ; glisse-les pour les ranger (ou Alt + flèches). Un jeu retiré par erreur revient avec « Annuler ». Dans le menu, une petite pile remplace le carré de miniatures : ton premier jeu en grand, les autres derrière, qui s’écartent au survol. La fenêtre était invisible en Liquid Glass et coupée en Void : elle s’ouvre en entier dans les sept thèmes.
- **La page d’un jeu, refaite** : l’image, le titre, Play et les votes tiennent dans un seul cadre, et chaque partie (Events, Description, liens, badges, boutique, serveurs) a sa carte. Plus aucun texte posé directement sur ton image de fond. Badges plus compacts, chiffres du jeu en petites cases. Au style de chaque thème : Liquid Glass, Void, Neko, Roblox 2017 et Roblox 2008.
- **Page d’un item, communautés, transactions** : même soin. L’item et son prix, le graphique, les vendeurs et les recommandations ont chacun leur carte. Les vendeurs ne touchent plus les bords, et leur bouton Buy prend le style du thème. Les légendes du graphique étaient presque invisibles en 2008, 2017 et Neko.
- **Neuronal et Classique, avec une image de fond** : les pages d’un jeu, d’un item, d’une communauté, des transactions et des trades ont aussi leurs cartes, aux couleurs de Roblox. Sans image, rien ne change.
- **RAFK dans les Réglages** (Sur Roblox › Jeux) : le programme Windows qui garde ta partie active pendant ton absence, avec sa page et son GitHub.
- **Roblox 2008** : plus d’ascenseur en trop dans le popup, et la carte « Ton année » est au bleu et aux coins du thème. **Roblox 2017** : le nombre dans le filtre choisi se lit mieux.
- **Roblox 2008** : les réglages de ton compte Roblox ont aussi leurs coins carrés. Et les dates du graphique d’un item se lisent dans tous les thèmes.
- **Roblox 2008** : la liste de tes communautés est lisible, en briques comme le menu.
- **Roblox 2008** : la carte « Rejoindre la carte Neuronal ? » est de nouveau lisible. Plus de deuxième barre de défilement en 2008 et en Neko dans la barre latérale.
- **Avec une image de fond**, les textes gris de RoNote et les écarts de RAP et de Value restent lisibles.
- **Roblox en clair** : le compteur d’envois du jour était écrit en blanc sur blanc, et un écart de 0 avait un fond noir.
- **Roblox en clair** : les petits boutons « # » et Rolimon’s en haut d’un trade étaient gris et peu lisibles.

## v2.22.0 : sept thèmes, un nouveau logo et quatre langues de plus

- **L’icône change avec le thème** : un nouveau logo, simple et net, deux flèches (ce qui part, ce qui revient), dessiné pour chacun des sept thèmes (tête de chat pour Neko, brique pour Roblox 2008, horizon pour Void…). Dans la barre du navigateur, le popup, les réglages et Mass send.
- **Une souris dessinée pour chaque thème** : dix curseurs par thème (normal, clic, bouton enfoncé, texte, attraper, tenir, interdit, attente, viseur, aide). Neko : une patte de chat avec son grelot, et une pelote de laine quand ça charge. Roblox 2008 : de gros pixels, une main jaune, un sablier. Void : des trous noirs. Liquid Glass : des gouttes de verre. Roblox 2017 : tout à plat, en bleu. Neuronal : une flèche reliée à son nœud. Dans RoNote et sur Roblox ; se coupe dans Réglages › Apparence › Curseur du thème.
- **Roblox 2017, refait d’après le vrai site** (pages d’avril 2017 retrouvées dans les archives) : sa police, Source Sans, ses couleurs exactes et ses mesures. La page d’un item dans son grand panneau blanc, prix vert avec le « R$ » dans son rond, gros bouton Buy à droite, étoile orange des favoris, étiquettes LIMITED et U. Les jeux avec « 834K Playing » et la barre de votes en cinq segments. « Upgrade Now », Groups et Blog dans le menu, « : 13+ » après ton nom, les onglets au trait bleu sur la page des trades. Popup, réglages et Mass send suivent.
- **Nouveau thème : Liquid Glass.** Tout en verre, façon macOS : chaque carte est une vraie vitre qui dévie ce qui passe derrière, l’onglet choisi est une loupe qui glisse jusqu’au suivant, et la lumière suit ta souris. Les boutons gonflent, s’écrasent et se remettent en place, avec une petite touche à peine audible (Réglages › Apparence › Petits bruits pour la couper). Sur Roblox aussi, dès la première image : menu, barre du haut qui flotte, cartes, fenêtres et boutons, Accept et Buy en vert. D’après le projet Liquid Glass de Bilal Abdullah Gürşen (licence MIT).
- **Mass send, le journal en anglais** : les heures (« 04:08:05 PM ») passaient à la ligne et se chevauchaient dans une fenêtre étroite.
- **Quatre langues de plus** : portugais (Brésil), espagnol, italien et indonésien. Partout : popup, réglages, notifications, Mass send et ce que RoNote ajoute sur Roblox. RoNote suit la langue du navigateur, ou se règle dans Réglages › Général.
- **Nouveau thème : Roblox 2017.** La barre bleue et son logo blanc, « Hello, … ! » à côté de ta photo sur l’accueil, Games, Catalog et Develop, les cartes blanches et les titres fins. Sa tuile est une scène en 3D : le logo d’alors et un bonhomme à casquette. Dans RoNote et sur roblox.com.
- **Nouveau thème : Neko.** Tout rose, tout blanc, avec un chat. Chaque photo de profil devient une tête de chat : un anneau et deux oreilles qui en sortent, de la couleur de l’avatar (ses cheveux, son chapeau ou son cadre). Elles frémissent de temps en temps et se dressent quand tu passes dessus. Sur Roblox, les boutons Accept et Buy, le menu, les filtres et les cartes d’items ont les leurs. Ta fiche ressemble à un profil Discord : bannière, ruban, autocollants et bulle. De la dentelle sous la barre, des coussinets sur les interrupteurs, une patte là où tu cliques, et un chat en vraie 3D sur sa tuile et sur les écrans vides. Dans RoNote et sur roblox.com.
- **Ton arrière-plan, partout** (Réglages › Apparence, à droite des thèmes) : une image derrière RoNote et derrière roblox.com, avec n’importe quel thème. Huit fonds dessinés pour RoNote, une couleur, ou tes images : importe, dépose ou colle. Tire l’aperçu pour cadrer, règle le voile, le flou, les couleurs et le zoom : la page suit en direct. RoNote garde tes huit dernières images, et changer de thème n’efface plus ton fond.
- **Lucky Cat** : un clic sur le chat ouvre sa page Rolimon’s.
- **Portefeuille et fiches : la courbe zoome** d’une période à l’autre au lieu de s’effacer et de se redessiner. En Liquid Glass, la pastille des périodes, des filtres et des onglets glisse derrière le texte, et chaque écran arrive d’un seul fondu.
- **Nouveau thème : Roblox 2008.** Plaque verte à studs, briques, fenêtres grises et Verdana, dans RoNote et sur Roblox : logo rouge, barre bleue à studs, boutons en relief. Les pages Roblox passent en clair tant qu’il est choisi. Les Robux s’y écrivent « R$ » en vert, les compteurs sont des briques rouges, et la page des trades retrouve son air d’époque : tableau des partenaires, onglets, rubans LIMITED et LIMITED U, prix moyen sous chaque objet, avatar du partenaire à côté.
- **Neuronal refait, comme neuronal.live** : l’arbre de l’accueil du site pousse derrière le titre de chaque écran, dans le popup et les réglages. Il tourne doucement, se penche avec la souris, des trades filent dans ses branches et un clic en lance une poignée ; il s’ouvre autour des textes. La toile grise derrière la page est partie. Les gros titres serrés, les cartes à ombre et les boutons brillants viennent aussi du site, et ton portefeuille se lit en grand, à même le fond.
- **Classique** : le RoNote d’origine, bleu nuit et sans décor. Le menu ne passe plus par-dessus les cartes. Les anciens thèmes à image (Casino, Océan, Sunset, Néon, Minimal) disparaissent.
- **Les thèmes se voient avant de cliquer** : chaque tuile est une scène vivante qui suit ta souris. Le R de Liquid Glass est un vrai bloc de verre, et le bonhomme de Roblox 2008 te salue, tous deux en vraie 3D. Au clic, le thème s’ouvre en cercle et gagne toute la page.
- **Lucky Cat redessiné** : un vrai chat porte-bonheur, avec son collier et son grelot, net même tout petit. Il te salue quand tu passes dessus. Il s’affiche de nouveau sur la page des trades : Roblox écrit le numéro de série en deux morceaux, et RoNote ne le reconnaissait plus.
- **Objets rares** : un diamant taillé, à facettes nettes, sans halo ; il scintille au survol.
- **Nouveau thème : Void.** Le noir complet et l’horizon d’une planète. Les bords s’éclairent là où passe ta souris, ce qui est choisi devient un petit horizon, et la liste du popup se couche derrière la planète. Partout : popup, réglages, Mass send et pages Roblox. Un trou noir tourne derrière le logo Roblox, et les petits bruits sont à lui : plus graves, avec l’écho d’un grand vide.
- **Code 2FA** : dans sa fenêtre, le bouton « Valider » ne dépasse plus du cadre.
- **Trade ads de Rolimon’s, qui est derrière** : sur rolimons.com, à côté du pseudo de chaque annonce, le nombre de trade ads que le joueur a publiées, sa value et son RAP, dans le style du site. Dessous, sa dernière connexion, pour ne plus envoyer un trade à quelqu’un d’absent dont l’annonce part toute seule, et son rang. Aussi sur les trade ads d’un item. Les chiffres arrivent annonce par annonce, à mesure que tu descends, pour ne pas te faire bannir par Rolimon’s ; ensuite ils sont gardés, et relus au bout d’une heure. Ça se coupe dans Réglages › Sur Roblox et Rolimon’s.
- **Compteur des trades envoyés, enfin juste** : il pouvait afficher 105 ou 127 sur 100. Roblox ne compte pas les dernières 24 heures : ses 100 trades partent du premier envoi, et reviennent tous d’un coup 24 h après. RoNote compte pareil dans le popup, sur roblox.com et dans le Mass send, qui n’attend plus pour rien. À la mise à jour, il relit une fois tes 7 derniers jours pour trouver où tu en es.
- **Les trades reçus et les contre-offres arrivent bien plus vite** : ils attendaient derrière les photos, les inventaires et les messages, parfois plus de 45 secondes. Ils ont maintenant leur propre file, et une photo refusée par Roblox ne les bloque plus. RoNote vérifie toutes les 10 secondes au lieu de 30 si tu n’avais rien choisi d’autre ; 5 secondes reste possible dans Réglages › Général.
- **Une contre-offre annoncée comme telle, même à 5 secondes** : à cette cadence, elle pouvait passer pour un nouveau trade.
- **La page Transactions de Roblox, avec un calendrier de tes ventes** : l’année au-dessus de « Sales of Goods », une case par jour, plus marquée quand tu as plus vendu. Le nombre de ventes et les Robux au survol, et un clic ouvre ce jour. Dans son tableau, le même item vendu ou acheté plusieurs fois dans la journée tient sur une ligne (« ×76 », montants additionnés), et un clic rouvre le détail. Chaque jour a son titre, avec son nombre de transactions et son total. 100 lignes par page d’office. Dans le sommaire, les lignes à zéro s’effacent un peu et un clic sur les autres ouvre leur détail. Se coupe dans Réglages › Sur Roblox et Rolimon’s.
- **Trade ads : les bundles sans visage** (The Jade Catseye, Signature Kicks) s’offrent et se demandent dans ton annonce. Rolimon’s les accepte côté demande depuis le 27 décembre ; RoUtility ne les connaît pas et reçoit l’annonce sans eux.
- **Accès revus** : Elite seul a la vente en lot, les Deals Rolimon’s en direct (toutes les 20 min sinon), le profit par item, les derniers trades sur les profils et les trade ads publiées PC éteint. Le Mass send envoie 50 offres par 24 h en gratuit et avec Tracker, sans limite de notre part avec Insider ou Elite (Roblox s’arrête à 100). Retirer un item de la vente reste ouvert à tous.
- **Tracker, tes comptes suivis dans RoNote (Tracker : 1 compte, Elite : 2)** : le suivi de RoOp Tracker, dans Premium. Pour chaque compte, sa value et sa courbe, l’écart du jour et de la semaine, ses items en trade hold, puis ses trades, ses ventes et les changements de value de ses items sur 14 jours. Pour le compte d’un autre, « Comment il trade » : ses heures, s’il regroupe ou divise, combien il paie en plus d’habitude. Tu ajoutes ou arrêtes un suivi ici, et chaque compte a ses propres alertes Discord.
- **Sommaire Premium dans le popup** : les lignes ne se chevauchent plus.
- **RoNote s’entend avec RoPro, RoValk et BTRoblox** : ils écrivent leurs chiffres dans les mêmes cartes, et RoNote pouvait les coller aux siens. Avec RoValk, un item à 930 de RAP suivi de sa value 410 était lu 930 410, et le gain affiché devenait énorme et faux. RoNote reconnaît maintenant leurs ajouts et ne lit que ce que Roblox a écrit : page d’un trade, éditeur, inventaires et listes.
- **Plus rien l’un sur l’autre** : dans la liste des trades, RoNote range ses chiffres à gauche des leurs, et le bandeau des écarts leur laisse leur ligne.
- **Masquer les values en double** (nouvelle case dans Réglages › Sur Roblox et Rolimon’s, coupée d’office) : les values, totaux et gains de RoPro et RoValk s’effacent là où RoNote affiche les siens. Le reste de ces extensions ne change pas, et les Réglages disent lesquelles RoNote a vues.
- **Contribuer au réseau, moins d’envois inutiles** : les meilleurs prix ne partent plus vers Neuronal, qui relit déjà tout le catalogue toutes les deux minutes.
- **Contribuer au réseau, tes trades passent en premier** : dès qu’un trade est conclu, RoNote l’envoie à Neuronal avant tout le reste, avec les exemplaires exacts. Le bot n’a plus à le chercher lui-même : moins d’erreurs sur la carte. Il part aussi si tu as coupé l’alerte « trade terminé », et ceux conclus navigateur fermé partent dès l’ouverture.
- **Contribuer au réseau, plus aucun trade oublié** : un trade créé il y a plusieurs jours et accepté aujourd’hui pouvait ne jamais partir. RoNote regarde maintenant tes 100 derniers trades conclus au lieu de 25, sans requête de liste en plus, et un trade que Roblox ne connaît plus ne bloque plus les suivants.
- **Signaler les inventaires qui ont bougé** (nouvelle case dans Réglages › Neuronal, coupée si tu contribuais déjà) : les inventaires des autres joueurs que RoNote lit pour l’éditeur de trade ou le Mass send partent aussi vers Neuronal, qui repère plus vite leurs trades. Ni ton compte ni ton inventaire n’y sont, Neuronal ne garde pas ces listes, et RoNote ne demande rien de plus à Roblox.

## v2.21.0 : ton année de trade, et la vente en lot

- **Mon année** : ton année de trade mise en scène, en plein écran et en musique. Tes trades mois par mois, ta plus grosse journée, ton heure de pointe, tes Robux dépensés et reçus, la courbe de ton compte, tes partenaires, ton plus beau trade et le pire, tes plus gros items à leur value du jour où tu les as eus, des chiffres en vrac et ton style de trade, dans les mots des traders (tu choisis lequel garder). Ta trade ad du moment, ton rang et tes RoliBadges de l’année sur Rolimon’s y sont aussi, avec leurs vrais dessins et ton plus petit serial reçu. Tous ceux avec qui tu as tradé forment une foule, et, si les fiches Neuronal sont activées, ton rang parmi les traders suivis et le nombre de joueurs à deux trades de toi. Jusqu’à l’Épiphanie : neige, guirlande et neige fondue sur les boutons. Les scènes changent en rythme avec la musique, et la lecture des trades continue pendant que tu regardes. Ton avatar y entre en 3D, trois musiques au choix, et une carte à copier ou télécharger à la fin. En décembre et janvier, une grande carte de Noël l’ouvre depuis l’accueil (un bandeau enneigé une fois vue), et toute l’année depuis le Journal. RoNote la prépare d’avance pendant ces deux mois ; sinon elle démarre dès que la liste de tes trades est lue, et le reste arrive pendant que ça joue. Les pseudos se cachent d’un clic. Le plus beau, le pire et le plus gros trade sont jugés à la value des items le jour du trade, d’après l’historique Rolimon’s ; tant qu’elle n’est pas lue, à celle d’aujourd’hui, et l’écran dit laquelle.
- **Mes items, la vente en lot** : tout ton inventaire du plus petit au plus gros, avec un prix à côté de chaque item. Coche, choisis une règle (juste sous le meilleur prix, −5 %, −10 %, au RAP, ou le même prix pour tous), et toutes les copies partent en vente à la suite, après un récapitulatif. Un clic vend ou retire un seul item. Si Roblox freine, RoNote attend et reprend où il en était.
- **Page d’un limited sur Roblox, la value à sa place** : une ligne juste au-dessus de « Best Price », dans le style de Roblox : la value (ou le RAP), la demande, la tendance et le lien vers sa fiche Rolimon’s.
- **Page d’un limited sur Roblox, la vente rapide (Elite)** : une quantité, un prix, ce que tu touches, et toutes tes copies partent en vente. Quelqu’un passe moins cher ? « Passer à… » te remet devant. Un clic retire une copie, ou toutes. La liste de Roblox reste à un clic.
- **Vente rapide, bien moins de requêtes** : une par copie vendue, et presque rien autour. RoNote suit la limite que Roblox annonce et s’arrête juste avant, au lieu de se faire freiner. Regarder un limited ne demande rien tant que ta liste de copies est loin de l’écran.
- **Vente rapide, les items numérotés** : un numéro rare (les 100 premiers, 777, 1234…) porte une étoile et ne part jamais avec le lot : il faut le choisir exprès. Les numéros ordinaires partent du plus grand au plus petit, et « Toutes sauf les rares » les coche d’un clic.
- **Values affichées sans attendre** : toutes les 5 minutes, la page suivante attendait le retour de Rolimon’s et de RoUtility avant de montrer quoi que ce soit. Les values déjà connues s’affichent maintenant tout de suite, et se corrigent d’elles-mêmes si l’une a bougé. Page d’un trade, listes, inventaires, page d’un limited et profils.
- **Photos de profil sur la page des trades** : quand Roblox tarde à les préparer, il abandonne et laisse une icône grise jusqu’au rechargement. RoNote va chercher celles qui manquent, toutes en une fois, et les met à leur place.
- **Code 2FA, demandé une seule fois** : RoNote oubliait la demande au bout d’une trentaine de secondes sans activité, le temps de prendre ton téléphone, et recommençait. Elle est maintenant gardée, et une demande de trade restée ouverte longtemps est rouverte toute seule avec le même code. Deux trades bloqués en même temps ne demandent qu’un code ; déverrouiller RoNote quelque part termine les demandes ouvertes ailleurs.
- **Code automatique plus fiable** : un code refusé est retenté avec le suivant avant de te déranger, et l’heure de Roblox sert à la place de celle du PC quand elles diffèrent.
- **Mass send, un seul mot de passe par envoi** : tapé au lancement ou pendant l’envoi, il vaut jusqu’à la fin, même si la durée choisie dans les réglages passe (sauf si tu as choisi de ne jamais garder la clé). Déjà déverrouillé, rien n’est demandé. Une seule fenêtre de code par envoi, et la page ne redemande plus le mot de passe à côté.
- **Mass send, un rythme que Roblox accepte** : trop de trades à la suite, et Roblox bloque puis redemande le code 2FA. L’envoi se limite maintenant à **15 trades par heure** (réglable jusqu’à 30 dans le bloc Limites) et laisse **2 minutes** au moins entre deux trades. Les deux limites valent pour tout ton compte : deux envois en même temps et tes trades faits à la main comptent ensemble. Limite atteinte, l’envoi attend et reprend tout seul. Tes scénarios déjà enregistrés en profitent sans rien changer.
- **Pseudos de plus de 20 caractères** : les comptes nommés d’office par Roblox, comme `roblox_user_182559943`, étaient refusés. Ils passent maintenant dans les listes du Mass send, dans les recherches de joueurs et sur la page de trade.
- **Mass send, un envoi survit à une mise à jour** : si RoNote se mettait à jour pendant un envoi, celui-ci pouvait rester « en cours » sans plus rien envoyer. Il reprend maintenant tout seul.
- **Auto-post à la bonne taille** : la page Trade ads suit la hauteur et la largeur du popup ou de la barre latérale. L’en-tête est plus court, « Sur le serveur » tient sur une ligne, les noms des tags ne sont plus coupés, et « Derniers envois » prend la place qui reste et défile dans son cadre.
- **Éditeur d’avatar, l’aperçu 3D se rafraîchit plus vite** : une tenue déjà vue revient tout de suite (Annuler, remettre ou retirer le même item), et les accessoires déjà vus se combinent entre eux sans attendre Roblox. Pour une nouvelle, le dessin commence dès le clic, ou dès que ta souris s’arrête sur un accessoire, et ton avatar reste à l’écran pendant l’attente au lieu d’un cadre vide. Roblox met environ 7 secondes à dessiner une tenue jamais vue.
- **Éditeur d’avatar, une recherche par catégorie** : au-dessus de la grille, tape un mot ou choisis Chapeaux, Cheveux, Visage, Cou, Épaules, Avant, Dos, Taille, Hauts ou Bas. Tout ton inventaire est fouillé, pas seulement ce qui est affiché ; un clic met l’item, un autre le retire. Il n’est lu qu’à la première recherche.
- **Éditeur d’avatar, ce que tu portes enfin rangé** : ton avatar et ta tenue **restent à l’écran** quand tu descends. Tes **10 places d’accessoires** tiennent sur deux rangées, les libres comprises, puis tes vêtements ; le corps se déplie. Passe sur un item pour le retirer d’une **croix** ; **Vider** enlève les accessoires, **Annuler** remet la tenue d’avant. À 10, l’encart prévient que le prochain remplacera le plus ancien, puis dit lequel est parti. En bas, la **value** de ce que tu portes.
- **Éditeur d’avatar** : le bouton **Studio** revient sur l’aperçu quand il est affiché en 3D, et le compteur d’accessoires ne sort plus de son encart.
- **Photo de profil** : elle suit ton avatar quelques secondes après un changement sur Roblox, et se met à jour à l’ouverture du popup, pour tous les comptes du menu.
- **Mon profit sur Rolimon's, sur tous tes items** : le profit s'affiche d'un coup sur tout l'inventaire (avant, une page par item, et la plupart restaient vides), avec depuis combien de jours tu as l'item. Les visages devenus bundles y sont enfin, et sans regroupement des doublons chaque carte montre le profit de SA copie.
- **Avatar en 3D** (garde-robe et Studio) : couleurs fidèles à Roblox, la peau ne devient plus transparente, et les items à contour dessiné ne sont plus tout noirs.
- **Garde-robe** (le grand bouton sous ton avatar, dans l'éditeur) : ton avatar en grand, tout le catalogue de Roblox et ton inventaire à côté. Accessoires et cheveux se mettent d'un clic, sans attendre Roblox ; les vêtements demandent encore environ 7 secondes, commencées dès le survol. Rien n'est enregistré avant « Enregistrer sur Roblox », et les items que tu n'as pas se rangent dans un panier.
- **Tenue surprise** : un bouton (dans la garde-robe, et sous ton avatar dans l'éditeur) t'habille au hasard avec **tes** items. Un thème, une seule couleur ou n'importe quoi, et un titre pour assumer. Le corps, le visage et les chaussures changent aussi, sans jamais séparer une jambe, un bras ou une chaussure de son frère. La suivante est préparée d'avance : les accessoires changent dès le clic. Rien n'est enregistré sans toi.
- **Éditeur d'avatar sur toute la largeur** : sur un grand écran, plus de vide sur les côtés. La grille montre plus d'items par ligne, tous les onglets tiennent, et en défilant l'avatar reste entier à l'écran, les onglets et la recherche restent en haut. La page ne saute plus au chargement et s'adapte aux petites fenêtres.
- **Garde-robe, acheter et enregistrer d'un seul élan** : s'il te manque des items, « Enregistrer » devient « Acheter et enregistrer » et ouvre un volet : ce qui manque, le total, ton solde et ce qu'il te restera. « Acheter sur Roblox » ouvre **le panier de Roblox, déjà rempli** ; tu confirmes là-bas, une seule fois. Chaque item acheté se coche, puis ta tenue s'enregistre toute seule. Ou « Enregistrer sans ces items ». Les items vendus seulement en jeu sont signalés.
- **Éditeur d'avatar** : un accessoire jamais porté apparaît sur ton avatar 3D sans attendre le dessin de Roblox. RoNote prend son modèle et le pose lui-même au bon endroit, à tes tailles. Il faut avoir déjà porté un accessoire au même emplacement (chapeau, dos, cou…) ; cheveux et vêtements restent dessinés par Roblox.
- **Roblox plus fluide**, trois réglages (Réglages, page Roblox) : la page d'un lien commence à se télécharger **dès que ta souris s'arrête dessus** (Chrome et Edge) ; les cartes du **catalogue** hors de l'écran ne sont plus dessinées pour rien ; et, pour un PC lent, un **mode léger** à activer coupe animations, flous et vidéos qui démarrent seules.
- **RoUtility sans pubs** : une option (Réglages, « Sur rolimons.com et routility.io ») retire les publicités de routility.io, comme sur Rolimon's.
- **Projected avec une value** : son vrai prix est maintenant sa value Rolimon’s, plus un chiffre en dessous tiré du RAP et des ventes, comme `/projected check` sur Discord.

## v2.20.2 : le Mass send arrive, l’onglet Premium refait

Première version publiée avec le **Mass send** : un trade monté une fois, envoyé à plein de joueurs, tout seul. Tout ce
qui est arrivé depuis la 2.19.12 est détaillé dans le journal (CHANGELOG.md, sections 2.20.0 à 2.20.2).

- **Rail, les outils épinglés se rangent** : un appui long sur un outil épinglé le décroche (cerclé d’or, il suit le pointeur) ; glisse-le sur un autre pour prendre sa place. L’ordre est gardé, et l’infobulle de chaque outil le rappelle.
- **Popup, onglet Premium refait** : trois rubriques (**Trouver un trade**, **Suivre tes items**, **Outils**), une ligne par outil avec sa phrase et, à droite, où il en est quand RoNote le sait déjà (« 8 en ce moment », « auto-post actif », « en cours · 22 envoyés », « 3 surveillés »), sans aucune requête en plus. Les lignes se partagent toute la hauteur, du petit popup (la phrase s’efface pour que tout tienne) à la barre latérale.
- **Mass send, ce qui passe par Neuronal devient Elite** : les sources **Profile discovery** et **Trade ads (Deals)**, et la liste des bots de trade du bloc Ne pas contacter, sont réservées à RoNote Elite, comme Projected flip et Free upgrade. Les stratégies qui rapportent le plus passent aussi en Elite : **Projected mass**, **Flip**, **Downgrade** et **Free upgrade**, et donc les plans B. Elles portent l’étiquette Elite dans la palette et les modèles ; un scénario qui s’en sert se monte et se règle, mais ne se teste ni ne se lance sans Elite. Restent libres : la Liste, les derniers owners actifs d’un item, les propriétaires d’un item, tes partenaires récents, ta propre liste « Ne pas contacter », le Trade composé, et les stratégies **Standard** et **Upgrade**.
- **Jeux favoris d’office** : à l’installation, le popup propose déjà **Trade Hangout**, **Neuronal - Trade Tracker** et **Flex Avenue** à rejoindre en un clic ; leur image se charge au premier affichage. Tu peux les retirer ou les remplacer comme avant.
- **Mass send, tes projecteds suivent Rolimon’s** : un item coché dans « Tes projecteds » que Rolimon’s ne compte plus comme projected est **retiré tout seul** du scénario, avec un petit message, comme un projected que tu as flippé (parti de ton inventaire) ; un envoi déjà en cours arrête de le proposer et le dit une fois dans le journal. À l’inverse, **Ajouter un autre item** sous la liste permet d’y mettre un item qui n’a pas l’étiquette projected : il prend un prix comme les autres, porte la mention « ajouté à la main » et n’est jamais retiré tout seul. Et le journal n’a plus de barre de défilement horizontale.
- **Mass send, le journal des envois refait** : fini le tableau où les trades partis se perdaient entre les joueurs sautés. C’est un **fil dans le temps** : un gros point vert par trade parti, avec la tête du joueur, les items en image (le projected marqué d’un point doré), le gain et le numéro du trade ; une petite ligne grise par joueur sauté, orange quand Roblox freine. À côté, **pourquoi les joueurs sont sautés** : chaque raison avec sa barre et son nombre, la plus fréquente en haut. L’en-tête devient une pastille d’état et des compteurs, avec une barre d’avancement.
- **Mass send, les liaisons se font toutes seules** : un scénario enregistré puis rouvert retrouvait son Plan B et son Habillage « non reliés » (l’enregistrement oubliait que la liaison était un « Sinon » ou un « Avec ») : c’est corrigé, et les scénarios déjà abîmés se réparent à l’ouverture. Relier à la main ne demande plus de viser le bon rond : tire une liaison de n’importe quel rond vers le bloc, dans un sens ou dans l’autre, RoNote choisit « Avec » ou « Sinon ». Un Habillage ou un Plan B resté sans attache se rebranche tout seul quand tu remets le bloc qui lui manquait, et sinon un bouton **Relier** est posé sur le bloc lui-même.
- **Mass send, deux retouches** : la phrase sous le nom du scénario passe à la ligne au lieu d’être coupée par « … », et « Bon à savoir » devient une petite ligne discrète en bas de la colonne.
- **Mass send, le bloc Rythme devient « Limites »** : « un trade toutes les 60 s » était faux, un trade ne part que pour un joueur qui passe tes règles. Le délai s’appelle maintenant **Attendre au moins**, et la fiche dit le vrai : le maximum par heure, puis, dès qu’un envoi tourne, le rythme constaté (« un trade toutes les 4 min environ, 12 envoyés pour 87 joueurs regardés »). La prévision « d’ici minuit » suit ce rythme constaté. Deux limites en plus : une **durée** maximale (l’envoi se termine tout seul après tant d’heures, y compris en continu) et un plafond de **trades sur 24 h** plus bas que les 100 de Roblox, pour garder des trades pour toi.
- **Mass send, le Repli s’appelle « Plan B »** : même bloc, mêmes réglages, un nom qui dit ce qu’il fait.
- **Mass send, la fiche de l’Habillage en deux étapes** : d’abord **ce qui peut partir** (le genre d’items, la demande, la valeur de chaque item, tes exclusions) avec juste dessous le nombre et la liste des items qui conviennent ; ensuite **ceux que RoNote prend** parmi eux (au hasard, les plus gros…). La demande ne s’affiche plus quand tu choisis « RAP seulement » (ces items n’en ont pas), et elle gagne le choix **Toutes** : n’importe quel item, même peu demandé ou en baisse.
- **Mass send, la fiche du Plan B plus claire** : chaque plan B dit ce que **tu donnes** et ce que **tu reçois** (« de 2 à 4 items RAP » contre « 1 item à value »), au lieu de deux nombres sans légende. Le profit s’appelle « Profit visé avec un plan B » : celui du bloc Profit (rappelé dessous) ou un autre, avec « Au pire » et « Au mieux ».
- **Mass send, l’Habillage devient un bloc** : les items qui partent à côté de ton projected ne sont plus une case cachée dans la fiche d’Items donnés. C’est un bloc **Habillage**, branché sous Items donnés par sa sortie **Avec** (le rond du bas : tire-le dans le vide et le bloc se pose). Sur la toile, Items donnés montre les places de l’habillage à côté du projected, et l’Habillage montre **les items de ton inventaire qui peuvent vraiment partir**, avec leur nombre. Quatre réglages en plus : le **poids** de chaque item (25, 50 ou 75 % du projected), la **demande minimale** (Normale, Bonne, Élevée), le **genre** (à value, RAP seulement, les deux) et **lesquels** (au hasard, les plus gros, les plus demandés, les plus petits). Un scénario déjà habillé est converti tout seul.
- **Mass send, un habillage différent à chaque joueur** : par défaut, RoNote tire maintenant **au hasard** quelques items parmi tous ceux de ton inventaire qui conviennent (hors exclusions), au lieu de toujours proposer les mêmes plus gros. Si aucune offre ne tient avec les items tirés, il réessaie avec les autres : aucun joueur n’est sauté à cause du tirage. L’aperçu de la fiche montre **tous** les items qui peuvent partir, plus seulement les onze premiers. « Les plus gros » remet le comportement d’avant.
- **Mass send, le code 2FA sans y penser** : tu tapes ton mot de passe RoNote et **Entrée** suffit (dans la fiche du Compte, la touche ne faisait rien, et la fiche ne montrait pas qu’elle était liée). La clé reste ensuite déverrouillée le temps choisi dans tes réglages : les envois suivants se lient tout seuls, sans bouton « Lier ». Et si elle ne l’est pas au moment de lancer, une petite fenêtre demande le mot de passe, puis l’envoi continue.
- **Mass send, le bloc Compte à ta tête** : il montre l’avatar et le pseudo du compte Roblox connecté, au lieu de « Compte » et d’une icône. L’avatar est aussi en tête de sa fiche.
- **Mass send, d’un bloc à l’autre en douceur** : dans la fiche, passer à un autre bloc (les étapes du haut, Précédent, Suivant) ne saute plus. L’étape quittée se replie pendant que la nouvelle s’ouvre, le contenu glisse du côté où tu vas, et la fiche change de hauteur progressivement.
- **Mass send, l’étiquette « Sinon » lisible** : au survol d’un bloc, elle s’affichait à cheval sur son bord. Elle se pose juste au-dessus.
- **Trades terminés, plus de marques inutiles** : dans le popup, un trade terminé ne montre plus l’interdit rouge « plus dans l’inventaire » ni l’horloge du hold sur ses items. Une fois le trade fait, l’objet a forcément changé de main. Les deux marques restent sur les trades reçus et envoyés encore ouverts, où elles servent.
- **Mass send, les « Sinon »** : chaque bloc de l’offre (Items donnés, Trade composé, Stratégie, Items demandés, Profit) a un rond en haut, sa sortie **Sinon**. Tire-la vers un autre bloc du même genre, ou vers un Plan B : quand RoNote ne trouve aucune offre pour un joueur, il réessaie avec ce bloc à la place, le reste de la chaîne gardé (un second Profit plus large, d’autres items à donner, un trade écrit à la main…). Le bloc se pose au-dessus, relié par une liaison en pointillés marquée « Sinon », et il a son propre « Sinon » : ils s’essaient dans l’ordre. Le Plan B se branche désormais là, plus sur la chaîne (les scénarios existants sont convertis), et il marche aussi après un Trade composé. Le journal note « sinon » sur un trade parti par cette voie.
- **Mass send, une icône par scénario** : le petit bouton devant le nom du scénario ouvre un choix de 16 icônes, ou l’image d’un des items du scénario. Elle s’affiche dans la liste des scénarios.
- **Mass send, « Terminé » à tout moment** : dans la fiche d’un bloc, le bouton **Terminé** est toujours là, à côté de « Suivant » : plus besoin de passer chaque bloc pour fermer.
- **Mass send, les liaisons sur leurs ronds** : une liaison s’accrochait un peu sous le rond de son bloc (jusqu’à 14 px). Elle arrive maintenant pile dessus.
- **Mass send, « réglages modifiés » à tort** : pendant un envoi, la page annonçait toujours des modifications à appliquer, même juste après les avoir appliquées ou après un simple rafraîchissement. Elle ne le dit plus que quand un réglage a vraiment changé. Et appliquer des modifications ne fait plus repartir les sources de zéro : chacune reprend où elle en était.
- **Mass send, habillage obligatoire** : dans « Habiller l’offre », la case **Jamais le projected seul**. Sans item à mettre à côté, le joueur est sauté au lieu de recevoir ton projected seul.
- **Mass send, les exemplaires alternent** : quand tu as plusieurs fois le même item, chaque trade part avec l’exemplaire le moins envoyé. Un trade accepté n’invalide plus tous les autres.
- **Mass send, modifier pendant l’envoi, refait** : la ligne orange et son long bouton « Continuer avec les nouveaux réglages » disparaissent. Une barre se pose en haut de la toile (« Modifications pas encore appliquées », avec **Annuler** et **Appliquer à l’envoi**), sans rien déplacer dans la page. L’en-tête dit l’état à la place des deux boutons de lancement : **Envoi à jour**, **Appliquer les modifications**, ou **1 réglage à corriger**, qui ouvre le bloc en cause au lieu d’un bouton gris. « Annuler » remet le scénario comme l’envoi le connaît (Ctrl+Z pour revenir). Avec deux envois, l’état suit le scénario ouvert, plus l’onglet regardé, et le journal ne remonte plus en haut à chaque réglage.
- **Mass send, jamais le même item des deux côtés** : une offre calculée ne donne plus un item contre le même item (une 8-Bit Crown contre une 8-Bit Crown), même avec d’autres items autour. S’il n’y a que cette offre, le joueur est sauté.
- **Mass send, les items sortent du bloc** : la carte ne garde que son nom. Dessous, un tiroir montre les items en grandes tuiles : pour le Trade composé, une rangée « Tu donnes » et une rangée « Tu demandes » (4 tuiles chacune, les Robux en pastille, le nom affiché quand l’item est seul). Un item en plusieurs exemplaires s’empile avec son nombre (×3), et ce qui ne tient pas devient une tuile « +N ». Les réglages poussent sous le bloc en branches : une ligne par réglage, son nom à gauche, sa valeur à droite, plusieurs valeurs en pastilles, et les items d’un réglage (« Sauf », « il propose », « il demande ») en tuiles. Les blocs sont un peu plus larges (280 px) : dans un scénario déjà rangé serré, le bouton Ranger les réécarte.
- **Mass send, des fiches refaites** : chaque réglage tient sur une ligne (une icône, son nom, le réglage à droite), les choix sont des tuiles, et l'explication se déplie au petit « i » au lieu d'un texte gris sous chaque champ. Les réglages qu'on n'utilise pas toujours deviennent des **extensions** : des pastilles « + » en bas de la fiche (limite de joueurs, exclusions, demande minimale, habiller l'offre…), qu'on ajoute d'un clic et qu'on retire avec leur ×. Le bandeau « En bref » disparaît, le bloc le montre déjà sur la toile.
- **Mass send, des blocs plus lisibles** : chaque bloc montre son titre en entier et ses réglages en lignes claires (« Paliers : regular, active »). Le bloc choisi a une petite barre d'icônes : régler, dupliquer, retirer. À gauche, des onglets à icônes, les blocs en tuiles rangées par étape, l'aide derrière un « ? » et l'avertissement Roblox dans un encart « Bon à savoir » qui se déplie. Stats et Guide deviennent des icônes ; l'Aperçu quitte la barre (« Valider chaque trade » montre chaque trade avant qu'il parte).
- **Mass send refait** : l'offre reste faite de ses blocs, à la suite sur la chaîne (Items donnés, Stratégie, Items demandés, Profit, ou un Trade composé). Le code 2FA est une case du Compte, et « Owners d'un item » choisit entre les actifs récemment et tous les owners. Une phrase sous le nom du scénario le résume, chaque mot ouvre son bloc. Deux lancements bien distincts : **Valider chaque trade** (rien ne part sans ton clic) et **Envoi automatique**. Les blocs ont une bande de couleur et une pastille verte quand ils sont prêts. Tes scénarios existants sont convertis tout seuls.
- **Mass send, un bloc Trade composé** : tu écris le trade toi-même, tes items et des Robux si tu veux, contre les items que tu demandes (et des Robux). RoNote l'envoie tel quel, sans calcul de profit, à chaque joueur qui a tout ce que tu demandes ; les autres sont sautés (« il n'a pas tout ce que tu demandes »), dès l'inventaire Rolimon's quand il est connu. Il remplace Items donnés et Items demandés ; branché sur Derniers owners actifs ou Propriétaires d'un item sans item choisi, il vise les owners des items demandés. Nouveau modèle « Trade composé ».
- **Mass send, des fenêtres RoNote** : lancer, arrêter, supprimer ou nommer un modèle passe par une fenêtre aux couleurs de RoNote au lieu de la popup du navigateur. Une erreur dit ce qui se passe et quoi faire (envoi déjà en cours, scénario incomplet point par point, RoNote à recharger après une mise à jour), le détail technique à un clic. Corrige « Cannot read properties of undefined (reading 'title') » au lancement d'un scénario avec un bloc Plan B juste après une mise à jour.
- **Trade ads, les visages** : l'annonce part sur Rolimon's par la nouvelle API (v2), où un visage est un bundle : tes visages s'offrent et se demandent correctement. Un visage se cherche et se demande enfin à la main, et la demande aléatoire peut en tirer.
- **Trade ads, « connecte-toi » au lieu d'une erreur** : quand la vérification Rolimon's manque, RoNote le dit (et le relais serveur aussi), au lieu d'un échec sans explication.
- **Mass send, un bloc Plan B** : « Si rien ne passe, essayer ensuite » sort de la Stratégie et devient un bloc à part : Free upgrade et Downgrade RAP dans l'ordre voulu, combien d'items RAP donnés (au moins, au plus), combien d'items demandés, et le profit du bloc Profit ou une fourchette à lui. Les scénarios existants sont convertis tout seuls.
- **Mass send, modifier pendant l'envoi** : un avertissement dit que l'envoi tourne encore sur les anciens réglages ; « Continuer avec les nouveaux réglages » les applique sans repartir de zéro (trades envoyés, joueurs vus et file gardés).
- **Mass send, les copies d'un item** : dès 2 copies d'un même item choisies, les autres s'encadrent en bleu et « Toutes les copies » les ajoute d'un clic. Nouveau groupe « En plusieurs exemplaires » dans le sélecteur.
- **Smart en value ne descend plus sous l'égalité** : il tolérait jusqu'à −3 % de value pour toi ; un trade était parti à −2,8 %. Désormais toujours au moins à égalité.

## v2.20.1 : des scénarios qu'on retrouve

- **Mes modèles** : enregistre un scénario réglé comme modèle, et repars de lui en un clic (onglet Modèles).
- **Ce qui tourne se voit** : « En cours » ou « En pause » sur la ligne du scénario et à côté de son nom ; les scénarios qui tournent passent en tête ; la page s'ouvre sur celui qui tourne, et « Voir son scénario » y ramène depuis l'envoi.
- **Plus de doublons qu'on confond** : chaque scénario montre ce qu'il fait (source · stratégie), un nouveau prend un nom libre (« Projected flip 2 »), et un bouton duplique.

## v2.20.0 : le Mass send passe en pilote automatique

Le Mass send devient un vrai outil de flip : il tourne seul, trouve plus d'offres, en rate moins, et dit pourquoi.

### Une stratégie plus fine
- **Flip de projecteds en Smart, repensé.** Un projected compte à son RAP actuel ; RoNote cherche ta win en value pendant que le joueur voit sa win au RAP.
- **Curseur « partage du gain »** : de « Tout pour toi » à « Win claire pour lui », toujours une win en value pour toi.
- **Replis automatiques** : si le flip ne trouve rien pour un joueur, RoNote essaie un Free upgrade (tes petits items RAP), puis un Downgrade RAP (un de tes gros items RAP).
- **Smart ne laisse plus passer un joueur** quand une offre correcte existe : il relâche ses exigences par paliers, jamais sous l'égalité en value pour toi, jamais une offre où le joueur perd au RAP.
- **Trade ads** : les items que son annonce demande et que tu as autorisés entrent dans l'offre, si elle tient.
- **Offre habillée maîtrisée** : choisis exactement les items qui peuvent accompagner un projected, ou mode Smart qui mêle items à value et items RAP.
- **« Ton gain se mesure en »** remplace « Comparer sur » : visible, expliqué, imposé quand la stratégie le fixe.

### Il tourne sans s'arrêter
- **Profile discovery en continu** : les profils les plus récents d'abord, puis chaque nouveau au fil de l'eau, jusqu'à ce que tu arrêtes.
- **Limite Roblox gérée** : à 100 trades sur 24 h, l'envoi attend qu'une place se libère au lieu d'échouer.
- **Code 2FA dans une fenêtre** : tu le tapes, le trade part, l'envoi reprend.

### Il ménage Roblox
- **Tri par Rolimon's avant toute requête Roblox** : un joueur sans offre possible est écarté sans rien demander à Roblox. Beaucoup moins de « HTTP 429 ».
- Lectures Roblox espacées, et une première pause de 2 min (au lieu de 10) si Roblox freine.
- Flip accepte la demande Normale ou non notée quand rien n'a une demande Haute : beaucoup moins de joueurs sautés.

### Il dit ce qu'il fait
- **Stats du jour** : ce qui peut encore partir aujourd'hui, envois par jour, rythme.
- **Le journal explique chaque joueur sauté** : l'offre la plus proche et la fourchette demandée, ou la règle qui bloque, « vu chez Rolimon's », « repli : Free upgrade »…

### Finitions
- L'extension s'appelle simplement « RoNote » : le panneau latéral de Chrome est plus net.
- Popup : plus d'anneau bleu avec les raccourcis clavier, focus toujours rendu au bon endroit, menu du compte refermé par un raccourci.

## v2.19.13 : le compteur des trades envoyés, et le Studio Flex

- **Mass send : deux envois en parallèle avec RoNote Elite.** Un 2e scénario peut tourner pendant le premier ; le panneau de l'envoi a un onglet par envoi. Leurs tours passent l'un après l'autre sur ton compte, ils ne contactent pas le même joueur, et si Roblox freine l'un, l'autre fait la même pause. La clé 2FA n'est rendue qu'à la fin des deux. Un envoi en pause garde sa place : il n'est plus remplacé sans prévenir par un nouveau lancement.
- **Mass send : rien ne part sans le « oui » de Roblox.** Avant chaque joueur, RoNote demande à Roblox si vous pouvez trader ensemble. Sans réponse, il redemande une fois, puis saute le joueur au lieu d'envoyer à l'aveugle. Si Roblox freine cette vérification, l'envoi fait une pause. Si le refus vient de ton compte (restriction, réglages de trade), l'envoi se met en pause avec l'explication, au lieu d'échouer joueur après joueur.
- **Mass send : tes projecteds tournent.** Avec « Mes projecteds, chacun à son prix », RoNote prenait pour chaque joueur celui dont le prix tombait le mieux : souvent le même, à tout le monde. Il prend maintenant, parmi ceux qui collent à ton prix, celui qu'il a le moins envoyé pendant l'envoi.
- **Mass send : le même prix pour tous tes projecteds.** Dans « Mes projecteds, chacun à son prix », une case « Le même prix pour tous mes projecteds » (cochée d'office) : un seul réglage (perte, égal, overpay ou Smart ; value ou RAP) vaut pour tous, chaque projected garde son résumé en clair. Décochée, chacun retrouve ses propres boutons.
- **Mass send : « Lancer en confirmant » (mode développeur).** Un vrai envoi, mais chaque trade s'arrête juste avant de partir et s'affiche dans le panneau de l'envoi : « Envoyer ce trade » le fait partir tel quel (après un dernier contrôle ; s'il a changé entre-temps, le nouveau est montré), « Passer ce joueur » le saute. Le bouton Tester et l'envoi des trades simulés sur Discord sont retirés de la page.
- **Mass send : « Derniers owners actifs » se voit.** La source qui envoie aux propriétaires d'un item vus en ligne le plus récemment (d'après Rolimon's) porte ce nom partout, et son réglage « Vus en ligne depuis moins de N jours » n'est plus replié dans les réglages avancés.
- **Zoom d'un trade : l'image à partager, et un ordre plus logique.** Un bouton « Copier l'image » met le trade en image (joueur, items avec vignettes, value et RAP des deux côtés, bilan) dans le presse-papiers : il ne reste qu'à le coller dans Discord. « Vous donnez » passe au-dessus de « Vous recevez », et un trade terminé n'affiche plus de date d'expiration.
- **Mass send : Stop et Pause obéissent tout de suite.** Un clic sur Stop ou Pause pendant qu'un tour lisait un inventaire n'empêchait pas ce tour d'envoyer son trade, ni de remettre l'envoi « en cours » à la fin. Le choix est maintenant relu avant chaque joueur et juste avant chaque envoi : plus rien ne part après Stop, et le joueur en cours attend la reprise. Et un trade parti pendant le clic n'est plus effacé du journal ni du compteur (le maximum de trades ne peut plus être dépassé d'un). Une offre à forte perte demandée n'est plus calculée au-delà du plafond de −90 % en value (le joueur était alors sauté au dernier contrôle au lieu de recevoir une offre valable). La carte image d'un trade simulé ne chevauche plus ses chiffres quand ils dépassent le million. Trouvé par un banc de simulation (`npm run mass-sim`, séries 1 à 4) qui fait tourner le vrai moteur, en mode test, sur de vrais joueurs et recontrôle chaque trade simulé.
- **Réglages : Valeurs refait.** Trois blocs titrés (sources des cotes, mon compte, calcul d'un trade). La base de calcul se choisit en trois cartes comme la source, et le seuil « cote spéculative » au curseur.
- **Code 2FA automatique : plus clair, et tu choisis quand il se reverrouille.** Une pastille dit s'il est verrouillé ou ouvert jusqu'à quelle heure. Il se reverrouille après 15 min, 1 h, 4 h, 8 h ou à la fermeture du navigateur, et une option « Prolonger à chaque code rempli » fait repartir la durée à chaque code : il ne se referme qu'après une vraie pause.
- **Réglages : de nouveaux contrôles.** Chaque nombre se règle avec − et + (maintenir le bouton fait défiler, une seule sauvegarde au relâchement), avec son unité (%, min). L'interface Neuronal / Classique se choisit en deux boutons. Sauvegarde et maintenance est rangée en trois blocs : mes réglages, journal et suivi, maintenance. Une page s'affiche bloc par bloc, en léger décalé.
- **Réglages plus doux.** Les blocs repliables (Détails, Dépannage…) s'ouvrent en glissant, un double-clic ne sélectionne plus le texte, et chaque colonne commence par un titre : les deux colonnes sont à la même hauteur.
- **Réglages sur toute la largeur.** La page n'est plus une colonne étroite au milieu de l'écran : le menu reste collé à gauche, le contenu prend toute la place, et sur un écran assez large les cartes se rangent sur deux colonnes (trois sur très grand écran). Chaque ligne se réorganise selon la place de sa carte : même rendu propre quel que soit l'écran, le zoom ou le panneau latéral ouvert. Sur une petite hauteur ou un gros zoom, le menu défile tout seul.
- **Réglages › Alertes : le son au même endroit que l'alerte.** Chaque alerte a sur sa ligne son interrupteur et son son (« Aucun » la rend muette). En haut, une seule ligne Son : le volume, Tester et l'interrupteur qui coupe tout. « Le son dit si le trade est bon » passe sous « Je reçois un trade », avec ses cinq notes à écouter, et l'import de tes sons rejoint aussi les alertes. Les alertes de la watchlist ont maintenant leur son. « Son et affichage » devient « Apparence des alertes ».
- **Les cinq notes d'un trade, lisibles et au choix.** Une jauge du rouge au vert, avec un rond et un chevron par note et leur nom dessous, remplace les boutons 1 à 5 (clic = écouter) ; la variante se choisit en trois boutons. Les notes sont maintenant des variantes du son choisi pour l'alerte (Carillon, Pièces, Ping, ou ton son importé), en trois familles au choix : plus grave / plus aigu, retombe / brille, ou moins / plus de notes.
- **Vérification toutes les 5 secondes.** Un nouveau choix, « 5 secondes (rapide) » : les trades reçus sont lus à chaque fois, le reste (envoyés, terminés, inactifs, messages) toutes les 15 s. Autant de requêtes vers Roblox qu'à 10 s, et une offre reçue arrive deux fois plus vite.
- **Réglages : une section Synchronisation.** Tout ce qui voyage entre tes PC est au même endroit, et se choisit : les réglages, les joueurs et la watchlist, les notifications, et l'authentificateur (le code 2FA, toujours chiffré par ton mot de passe), sur tous tes PC ou sur ce PC seulement. Rien ne change pour qui met à jour : tout reste synchronisé comme avant, et un PC encore sur une ancienne version continue de se synchroniser avec les autres. La section Général est allégée.
- **Réglages : l'état de RoNote, plus lisible.** En haut des réglages, une ligne dit si RoNote est connecté, avec ton compte et l'heure de la dernière vérification. Dessous, quatre chiffres : trades en attente, trades suivis, dernier trade reçu, cotes Rolimon's. Le reste (IDs mémorisés, numéros des trades suivis) est replié dans « Détails ».
- **Watchlist : comme sur Discord, plus de prix cible.** Une notification part quand le best price d'un item bouge nettement, à la hausse comme à la baisse (« 40,000 → 37,500 R$, en baisse de 6 % »). L'écart se mesure depuis la dernière alerte et doit atteindre un quart du RAP, comme dans les salons de suivi de Neuronal : un yoyo de quelques Robux ne sonne pas, une lente dérive finit par sonner. Et une alerte à chaque vente de l'item, avec son prix (déduit du RAP Rolimon's, sans requête de plus). Les deux se règlent dans Réglages › Notifications, avec le seuil (en % du RAP).
- **Contribution Neuronal plus fiable et plus complète.** Un trade refusé par le site ne fait plus perdre tout son lot : le lot est coupé en deux et renvoyé, seul le trade fautif est écarté. Un trade terminé dont le détail manquait part aussi (relu une fois, 2 par vérification au plus). Après une coupure, l'envoi reprend au bout d'1 min, puis 2, 5, 10 au lieu de 10 d'office, et un retard se rattrape par 2 lots à la fois. Nouveau : les meilleurs prix en vente déjà lus par RoNote (watchlist, fiche d'un objet) partent aussi, regroupés toutes les 10 min, sans rien du compte.
- **Outils Premium : l'en-tête des listes est net quand on défile.** Les fiches ne se voient plus dans la marge au-dessus de l'en-tête, ni en transparence à travers lui (Profils, Deals, Mes items, Value changes, Watchlist, Rolimon's).
- **Filtres de Profils et de Deals refaits.** Le bouton « Filtres » ouvre une feuille qui flotte sous la barre : la liste ne saute plus, elle s'estompe derrière. La feuille se déplie en douceur, ses puces changent d'état sur place, et elle dit combien de résultats il reste. Les comptes de stockage et le remplissage auto sont des interrupteurs. Sous la barre, chaque filtre actif a sa puce : un clic le retire, « Effacer » retire tout.
- **Popup : plus de menu « Plus », chaque action a sa place.** La pause est un bouton de l'en-tête, à côté de « Vérifier maintenant » (il se teinte et devient « Reprendre » quand c'est en pause). La barre latérale a le sien aussi, au bout de l'en-tête. Le mode anonyme et « Mes trades » sont dans la feuille de ton compte, avec ton profil Roblox. Sur le rail, il ne reste en bas que Journal et Réglages.
- **Popup : l'état de la surveillance descend dans le pied.** « Actif · vérifié il y a… » et l'heure des values quittent le haut de la page pour le pied du popup, qui devient une vraie barre d'état : l'état à gauche, Discord à droite. La page gagne une ligne en haut et commence juste sous le bandeau. En pause, « Reprendre » est là aussi. Le lien « Mes trades » passe dans la feuille de ton compte.
- **Outils Premium : un en-tête simple à la place des six onglets.** En haut de Profils, Deals, Mes items, Watchlist, Rolimon's et Value changes, la rangée qui listait les six outils faisait doublon avec le sommaire et les épingles du rail. Elle laisse la place à « ‹ Premium / nom de l'outil » : un clic sur « Premium » ramène au sommaire, et le compteur reste à droite.
- **Popup : le rail se replie, d'un vrai bouton.** Tout à gauche du bandeau, une poignée s'ouvre en vrai bouton dès que tu l'approches, en poussant doucement ton compte vers la droite. Un clic range le rail : ses entrées filent vers le bouton l'une après l'autre, le rail se referme, la page glisse à sa place et le coin du cadre se redresse. Un second clic et tout ressort, avec un léger rebond. RoNote se souvient de ton choix.
- **Popup : le bandeau et le rail ne font qu'un.** Ils forment un seul cadre en L autour de la page, d'un même trait, avec un coin arrondi à leur rencontre. Ton compte reste tout à gauche.
- **Trade ads et Pile ou face rejoignent Premium.** Le sommaire Premium réunit maintenant tous les outils : huit cartes, puis Mass send. Tu peux les épingler sur le rail comme les autres. Du coup le bloc « Outils » de l'accueil disparaît.
- **Accueil : un raccourci vers le portefeuille.** Au coin de la carte de ta valeur, « Portefeuille › » ouvre l'onglet d'un clic.
- **Pied du popup : « Rejoins le Discord ».** Le bouton Discord invite au lieu de seulement nommer : bleu plein, verbe devant.
- **Premium : tes outils épinglés sur le rail.** Chaque carte du sommaire Premium a maintenant une petite épingle. Un clic, et l'outil prend place sur le rail, dans un tiroir sous l'étoile, avec la même icône que le reste du rail : tu y vas d'un clic sans repasser par le sommaire. Quatre outils au plus ; un second clic sur l'épingle le retire. La petite flèche au bas du tiroir le replie et le déplie en douceur, et RoNote s'en souvient.
- **Premium : la page aux couleurs de ton rang.** Le sommaire reprend le dégradé des rangs Neuronal, celui qu'on voit déjà sur les cartes de joueur : turquoise et or pour Elite, rose pour Insider, vert d'eau pour Tracker. Pas d'étiquette sur les cartes : c'est la pastille de l'icône qui parle. Pleine, aux couleurs du rang : l'outil est Premium. Cerclée : Freemium, il marche sans abonnement mais va plus loin avec (Watchlist, Rolimon's). Neutre : gratuit.
- **Mass send est marqué « Freemium ».** Sa carte du sommaire Premium porte la pastille cerclée : il s'utilise sans abonnement, et certains modèles sont réservés à Elite.
- **Popup : le pied ne répète plus le nombre de trades suivis.** Il est déjà sur la pastille d'Envoyés.
- **Popup : un bandeau en haut, ton compte dans sa capsule.** Le haut du popup est maintenant un bandeau sur toute la largeur, rail compris. Ton portrait et ton pseudo y tiennent ensemble dans une capsule avec une petite flèche : un clic ouvre les comptes. Les trois boutons (vérifier, envoyer un trade, code 2FA) restent à droite, et le rail commence sous le bandeau.
- **Jeux favoris sur le rail.** Les jeux rapides quittent le pied du popup pour le rail, sous Premium. Un seul jeu : sa vignette, un clic le lance. Plusieurs : ils se groupent dans un carré de mini-vignettes ; un clic l'ouvre à côté du rail, avec le nom de chaque jeu, la croix pour en retirer un et « Ajouter ». Aucun jeu : un « + ». Dans une barre latérale très étroite, ils restent dans le pied comme avant.
- **Un objet parti de l'inventaire se voit sur la carte du trade.** Jusqu'ici, seul l'éditeur de contre-offre disait qu'un objet d'un trade n'était plus dans l'inventaire de son propriétaire (« Parti »). La carte du trade, dans Reçus, Envoyés et sur l'accueil, l'entoure maintenant de pointillés rouges avec le signe interdit, et le zoom écrit « Parti » à la place de sa value. RoNote le vérifie pour les trades que tu as sous les yeux, un à la fois ; un inventaire privé n'est pas marqué.
- **Accueil : trois compteurs qui choisissent ce qu'on voit.** Sous le portefeuille, trois tuiles comptent les dernières 24 heures : Reçus (avec le nombre d'offres gagnantes), Envoyés (avec ce qu'il reste avant la limite de Roblox) et Terminés (avec le bilan). Tu en touches une et le bloc dessous change : Reçus montre « À traiter » (la meilleure offre, qu'on accepte, contre ou refuse sur place), Envoyés la jauge des 100 envois et tes trades suivis, Terminés les derniers trades conclus. « Derniers événements » reste juste dessous. Les compteurs comptaient depuis minuit : ils portent maintenant sur 24 heures glissantes, « Alertes filtrées » et « Réévaluations » aussi. La courbe du portefeuille est un peu moins haute, pour que l'offre à traiter tienne sans défiler.
- **Premium : une page d'accueil en cartes.** « Premium », sur le rail, ouvre maintenant un sommaire : six cartes (Profils, Deals, Mes items, Value changes, Watchlist, Rolimon's), chacune avec une phrase qui dit à quoi elle sert, et Mass send dessous, sur toute la largeur (il quitte le rail et le menu). Une étoile marque les outils réservés aux abonnés, « Gratuit » les autres ; en haut, ta formule si tu es connecté, sinon le bouton « Débloquer ». Un clic sur une carte ouvre l'outil, un clic sur « Premium » ramène au sommaire.
- **Popup : la navigation passe sur un rail, à gauche.** Les onglets du haut et le bouton « Menu » laissent la place à un rail vertical : Accueil, Reçus, Envoyés, Terminés, puis Portefeuille et Premium, et en bas « Plus » (Trade ads, Pile ou face, mode anonyme, pause, barre latérale), Journal et Réglages. Le rail prend toute la hauteur, collé au bord, et le popup s'élargit de 74 px pour lui : les pages gardent leur largeur. Le cadenas du code 2FA est tout en haut à droite. Fiche d'un joueur ouverte ou en barre latérale, le rail se réduit aux icônes ; dans une barre latérale très étroite (moins de 400 px), les onglets du haut reviennent.
- **Un trade qui arrive glisse dans la liste.** Quand un trade arrive pendant que le popup (ou la barre latérale) est ouvert, il n'apparaît plus d'un coup : il entre par le haut avec un halo bleu d'une seconde et demie, et les trades déjà là descendent en douceur à leur place. Pareil sur l'accueil quand la meilleure offre change. Léger : une animation par arrivée, rien en continu, et rien du tout si ton système demande moins d'animations.
- **Popup : un outil, un seul endroit.** Profils, Deals et Value changes ne sont plus en double sur l'accueil et dans le menu : chaque outil a sa carte dans le sommaire Premium, et nulle part ailleurs.
- **Notifications : le récap « Pendant ton absence » est retiré.** Au rallumage du navigateur, chaque trade a de nouveau sa propre notification, comme avant (au-delà du plafond des réglages, un résumé par type). Le reste ne change pas : même présentation, « Piège projected », « Petit gain », ventes et deals.
- **Contre-offre : les Robux à leur place, et l'exemplaire exact qui n'est plus là.** Dans l'éditeur de contre-offre du popup, chaque côté est maintenant un cadre (« Tu donnes », « Tu demandes ») avec ses objets puis, en pied, ses Robux : « Robux que tu ajoutes », « Robux que tu demandes », et ce que tu touches après la taxe de 30 %, mis à jour pendant la frappe avec le total du côté. La case R$ ne flotte plus entre les deux côtés. **Objet parti : c'est l'exemplaire exact qui compte.** Le repère rouge (pointillés rouges sur la page d'un trade de Roblox, tuile rouge « Parti » dans l'éditeur) regardait seulement si le joueur avait encore *un* exemplaire de l'objet : avec plusieurs copies, un trade mort passait pour bon. RoNote lit maintenant l'exemplaire précis du trade et le marque parti même si son propriétaire en garde d'autres ; dans l'éditeur, il n'est plus remplacé en silence par un doublon.
- **Réglages : une carte par groupe.** Chaque page a son titre en haut, et chaque groupe de réglages (« Me prévenir quand… », « Heures silencieuses », « Données »…) sa propre carte, comme dans les réglages de Chrome ou d'iOS.
- **Réglages : une page par rubrique, et toutes les alertes au même endroit.** La page de réglages n'est plus un long défilement : le menu de gauche ouvre une rubrique à la fois (la recherche, elle, cherche toujours partout). Tout ce qui te prévient tient sur la page **Alertes** : une ligne par événement (trade reçu, trade complété, réponse à un envoi, erreur Roblox, message privé, item vendu, deal Rolimon's, objet réévalué) avec son interrupteur, son son et ses options juste dessous, au lieu de quatre sections (Trades surveillés, Notifications, Son, Filtres). **Filtres** garde les trades reçus qui méritent une alerte et les deux corrections contre les fausses joies ; **Son et affichage**, le contenu d'une notification, la note du trade et tes sons importés. Le suivi de tes envois est passé dans « Envoyer des trades ». Aucun réglage n'a changé de valeur.
- **Accueil : ce qui t'attend d'abord, et les outils sous la main.** Juste sous ton portefeuille, « À traiter » montre maintenant la meilleure offre en attente en vraie carte : tu l'acceptes, la contres ou la refuses sans changer d'onglet. Dessous, une section **Outils** pose à plat ce qui était rangé derrière ton nom de compte (Mass send, Journal, Profils, Deals, Value changes, Trade ads, Pile ou face, Premium) : beaucoup ne savaient pas que ce nom se dépliait. Et depuis n'importe quel onglet, un bouton **Menu**, écrit en toutes lettres en haut à droite, ouvre la même liste où chaque outil dit ce qu'il fait en une ligne, avec le mode anonyme, la pause et les réglages. Ton nom de compte, lui, n'ouvre plus que les comptes (en changer, ton profil Roblox). Le compteur d'envois, les derniers événements, les joueurs gardés et les tuiles du jour suivent ; le bandeau « RoNote est installé » passe en bas.
- **Notifications : ce que vaut vraiment un trade, tes ventes, et les deals de Rolimon's.** La présentation d'une notification de trade ne change pas (« Nouveau trade reçu, Joueur », le verdict dessous). **Fini les fausses joies du projected** : un projected reçu sans value Rolimon's comptait à son RAP gonflé, et un trade nul sonnait « très bon ». Il ne compte plus que pour une part de son RAP (50 % par défaut, réglable de 0 à 100 %) dans le verdict, le son et les filtres ; un trade qui n'est gagnant que grâce à lui s'appelle « ⚠️ Piège projected », et la notification le nomme avec le gain brut. **Fini les petits gains qui sonnent comme des gros** : un gain sous 1 000 de value (réglable) est un « 🟡 Petit gain », au son neutre. Nouveau filtre **Gain minimum** (en value) : un trade qui rapporte moins n'envoie pas d'alerte, même à +40 %. **Tes ventes** : quand un de tes limiteds est vendu, une notification dans la minute (nom, Robux touchés, acheteur, ×N si plusieurs d'un coup), avec son propre son ; « Toutes mes ventes » y ajoute l'UGC. **Deals Rolimon's** : une alerte quand un limited passe en vente sous ta remise minimum (20 % sous la value par défaut), avec value minimum, prix maximum et jamais un projected ; en direct avec RoNote premium Deals, sinon toutes les 15 minutes. Le bouton Tester des réglages montre une vraie notification de trade d'exemple, projected compris. **Plus léger** : un passage sans nouveauté n'écrit plus que quelques octets (au lieu de ~35 Ko toutes les 10 s), un nouveau trade n'écrit plus que sa fiche (au lieu de tout le cache, ~1 Mo) ; le popup et les onglets Roblox ne se redessinent plus pour rien. Avec la synchro entre appareils, une vente ou un deal déjà montré sur l'autre PC ne sonne plus une deuxième fois.
- **Portefeuille : les limiteds que Rolimon's ne cote pas comptent au RAP, et moins de requêtes.** Quand ton portefeuille est calculé depuis ton inventaire Roblox (compte que Rolimon's ne voit pas), un limited UGC sans cote n'est plus laissé de côté : il compte au RAP que Roblox affiche. Un compte sans aucun limited ne relance plus le calcul à chaque ouverture du popup, et la page d'historique de Rolimon's n'est plus redemandée toutes les 5 minutes quand elle ne répond pas. En anglais et en allemand, « Profil public indisponible » est enfin traduit.
- **Portefeuille : value et RAP ensemble d'office. Deals : un onglet plus net.** La courbe du portefeuille affiche maintenant la value **et** le RAP dès l'ouverture (si tu n'avais jamais touché aux courbes, le RAP s'ajoute une fois ; ton choix est gardé ensuite). Dans Deals et les vues voisines (Profils, Mes items, Watchlist, Rolimon's), le compteur en bout de ligne ne sort plus du cadre (« 3 dea… ») : il montre le nombre seul, le détail au survol, et les six vues restent toutes visibles. Les cartes de deals perdent leur barre de couleur à gauche (la pastille de note porte déjà la couleur). Sur une vente contre Robux, « Robux seulement » ou « Robux ou items » passe en pastille à côté du prix : le pseudo et l'heure ne sont plus coupés. La case « Remplissage auto » prend les couleurs du popup.
- **Code de vérification : une erreur qui ne t'accuse plus à tort.** Quand Roblox demande le code (Accepter, contre-offre, nouveau trade), que ton code est accepté, puis que Roblox refuse quand même le trade pour une autre raison, le message le dit : « Ton code est bon, mais Roblox refuse le trade : … » avec le motif donné par Roblox, au lieu d'un simple « Échec » qui passait pour un mauvais code.
- **Portefeuille : visible tout de suite, même si Rolimon's ne connaît pas encore ton compte.** À l'installation, le portefeuille pouvait rester sur « N/A » ou sur un solde à 0 pendant une demi-heure : Rolimon's n'avait jamais scanné le compte, et RoNote attendait son prochain relevé. Maintenant, quand Rolimon's ne voit rien (compte jamais scanné, joueur inconnu, scan à 0, inventaire privé), RoNote calcule value et RAP depuis ton inventaire Roblox, avec la liste de tes objets ; une mention « estimé » le dit, et le chiffre officiel de Rolimon's prend le relais dès qu'il existe (redemandé au bout de 5 minutes). Le calcul part dès l'ouverture du popup, sans attendre la prochaine vérification. Un compte sans limited coté affiche « Aucun limited coté pour l'instant » au lieu de tuiles « N/A ». Avec un inventaire privé, ton total s'affiche chez toi mais n'est pas partagé avec Neuronal.
- **Visages et bundles : des items comme les autres.** Ils sont bien reconnus depuis longtemps, donc plus rien ne les met à part : fini le contour violet sur leur vignette dans les trades, la pastille « N visages » sous un trade et dans la notification, le filtre « Visages » et le petit visage dans Mes collectibles, et la mention « visage » ou « bundle » dans les infobulles et la fiche d'un objet. Leur cote, leur vignette et leur lien Rolimon's ne changent pas.
- **Studio Flex : la bordure de la carte au choix, la note du trade, un reflet.** Le fin liseré de la carte se règle : **Résultat** (comme avant, à la couleur du résultat), **Verre** (une plaque épaisse : tranche qui brille des deux côtés, frange irisée, biseau), **Or** (de l'or poli dont les reflets tournent avec la lumière), **Holo** (des pastels irisés qui glissent avec la lumière), **Chroma** (un arc-en-ciel discret qui tourne), **Éclat** (deux comètes à traîne qui en font le tour) ou **Aucune**, en trois épaisseurs (Fine, Normale, Épaisse). Une **lumière** accroche la bordure : un reflet comme sur du métal poli, qui épouse le trait, et un halo doux sur le bord de la carte. Dans l'aperçu, elle suit ta souris ; en vidéo et en GIF, elle fait le tour de la carte. **Attrape la carte** (clic maintenu) et tire : elle s'étire un peu vers ta souris, puis revient en rebondissant quand tu la lâches. Sur un Trade Flex, une **note** de S+ à F s'affiche à côté de WIN/LOSS, selon l'écart en % (interrupteur « Note du trade »). **Reflet qui passe** : une bande de lumière traverse la carte au début de chaque boucle (vidéo, GIF). Pendant l'export, plus rien ne passe sur la carte : le bouton trace sa progression tout autour de lui, avec une petite comète de lumière. Le Studio s'ouvre maintenant sans son : la musique choisie la fois d'avant ne repart plus d'office.
- **Studio Flex : tes photos en vidéo, un export qu'on suit et qu'on annule, des fonds et des sons retravaillés.** Une photo (ou n'importe quel fond fixe) se télécharge maintenant aussi en **vidéo** ou en **GIF** : elle prend vie avec un flottement à peine visible qui boucle sans couture. Pendant l'export, le bouton compte les images (« Image 214 / 360 · 3 s restantes »). Une petite croix au bout du bouton (ou Échap) **annule** l'export. Le reste du Studio est figé tant qu'il tourne : changer de fond ou de son ne casse plus un export en cours, il faut l'annuler d'abord. À la fin, la taille du fichier s'affiche. En qualité **Discord**, la définition suit ce que les 10 Mo permettent : jusqu'à ~1900 px pour 5 s, au lieu de 1280 px pour tout. Le fond **Néon** est retiré, **Hyperespace** devient un vrai tunnel (anneaux, traînées lumineuses, saut à chaque boucle) et l'**Équaliseur** un spectre en miroir en blocs LED qui frappe sur le kick, la caisse et les charleys. Les quatre **sons** ont une voix : un refrain chanté sans paroles, et un mix plus proche des morceaux de rap actuels (la mélodie devant, moins de sub, presque mono).
- **Studio Flex : des vidéos bien plus nettes, un choix de qualité, et un nouveau bouton Télécharger.** La vidéo n'est plus filmée en temps réel : elle est encodée image par image (MP4 H.264, son AAC), donc plus aucune image sautée, même sur un fond chargé, et elle sort en quelques secondes au lieu d'attendre toute sa durée (20 s avec un son : environ 4 s). Choisis la **qualité** en Vidéo et en GIF : **Discord** (sous 10 Mo, ce que Discord accepte sans Nitro : le débit s'adapte à la durée), **HD** (1920 px, 60 images/s) ou **Max** (pleine définition, 60 images/s ; le GIF monte jusqu'à 1200 px). Sous le bouton, une ligne dit ce qui va sortir (« MP4 · 1870 × 1920 · 60 i/s · 12 Mo au plus ») et un avertissement s'affiche au-delà de 10 Mo. Le bouton Télécharger est refait : un liseré de lumière qui tourne, la flèche qui tombe au survol, le bouton qui se remplit pendant l'encodage, puis une coche verte. Si ton navigateur ne sait pas encoder ainsi, la vidéo est filmée comme avant.
- **Studio Flex : de nouveaux fonds, de nouveaux sons, et tous tes imports gardés.** Sept fonds animés refaits : Club (des lasers et un stroboscope sur le temps), Or (de la poussière d'or et des éclats de diamant), Holo (du chrome irisé), Fumée, Soie, Hyperespace et Équaliseur. Quatre sons composés pour RoNote, dans l'esprit trap et drill ralenties : Slowed, Drill, Love (guitare espagnole) et Hyper (hyperpop). Tout ce que tu importes reste dans ta bibliothèque, en tête de la galerie et des sons, au lieu de remplacer le précédent ; une croix au survol en retire un. Glisse des fichiers n'importe où sur le Studio pour les importer (plusieurs à la fois : les images et vidéos vont aux fonds, les sons aux sons), et une vidéo lâchée sur le bloc Son donne sa musique. **Importer un pack** : un .zip (ou un dossier glissé sur la page) plein d'images, de vidéos et de sons, jusqu'à 40 de chaque ; une barre d'avancement compte les fichiers, et la fin dit combien sont entrés et combien ont été écartés. Chaque import a sa petite vignette, pour qu'une galerie de 80 fonds reste légère. Un fond qui bouge (vidéo, GIF, fond animé) ne se télécharge plus en image : l'export passe tout seul en vidéo. Les vignettes de la galerie apparaissent de nouveau en douceur à l'ouverture.
- **Popup : le RAP à côté de la value, et des boutons qui répondent.** Sur chaque trade (Reçus, Envoyés), l'écart au RAP s'affiche en première étiquette sous les items (« RAP +12k +87,9 % »), à sa propre couleur ; la pastille du haut garde ton gain en value. Les boutons Contre-offre, Refuser et Accepter d'une carte ne ratent plus : si la liste se redessinait pendant le clic (une carte qui arrive, un relevé), le clic tombait sur la carte et ouvrait le trade, ou le second clic de Refuser se perdait ; la liste attend maintenant que le bouton soit relâché. La pastille des onglets ne se décale plus en passant de Reçus à Envoyés ou Terminés : elle se mesure au pixel près et suit chaque onglet qui change de largeur (un compteur, la barre de défilement).
- **Trades reçus et envoyés : les items partis en pointillés rouges.** Quand un item d'un trade ouvert n'est plus dans l'inventaire de son propriétaire (le tien ou celui du joueur), RoNote l'entoure de pointillés rouges, comme Roblox le fait dans l'éditeur de contre-offre, avec « Cet objet n'est plus dans l'inventaire » au survol. Les inventaires sont relus une fois par trade affiché (et gardés une minute) ; un inventaire privé ne marque rien.
- **Mass send : Smart en value, en RAP, ou les deux.** Dans le Projected flip, le prix Smart d'un projected dit maintenant ce que tu gagnes. **Value** (comme avant) : le plus de value possible, jusqu'à +40 %, tant que le joueur voit au moins +5 % au RAP. **RAP** : le plus de RAP possible, jusqu'à +40 %, et le joueur voit un trade égal en value (à 3 % près). **Value et RAP** : un gain sur les deux à la fois, jusqu'à +10 % chacun ; RoNote pousse le plus petit des deux au plus haut pour garder un trade équilibré, et reste sur un petit écart puisque le joueur ne voit de gain nulle part.
- **Mass send : modèles Elite.** Projected flip, Projected flip habillé et Free upgrade sont réservés à RoNote Elite (badge « Elite »). Sans Elite, on peut monter et régler ces scénarios, mais ni les tester, ni en faire un aperçu, ni les lancer ; le service worker refuse aussi un scénario monté à la main qui en utilise les blocs (projecteds à leur prix, stratégie Free upgrade).
- **Mass send : Free upgrade.** Nouveau modèle et nouvelle stratégie : plusieurs de tes items RAP (sans value), tirés au hasard, contre un item à value dont le RAP est plus bas que ta mise. Pour le joueur, c'est un overpay au RAP ; pour toi, un gain en value (bloc Profit). Tu règles le minimum d'items RAP par trade (2 par défaut), le maximum (4) et le gain au RAP que le joueur doit voir.
- **Extension plus légère, partout.** Sur roblox.com, moins de travail en continu : les comptes à rebours de la liste des trades ne relancent plus l'analyse, la page d'un trade ne relit plus deux fois tout son texte à chaque passage, l'éditeur d'avatar n'est plus scanné à chaque image, et le diagnostic n'est plus réécrit à chaque frappe dans le champ Robux. Le service worker ne réécrit plus tout le cache des trades toutes les 5 minutes quand rien n'a changé, et le popup redessine ses recherches une fois la frappe finie.
- **Inventaires plus rapides.** RoNote lit les inventaires Roblox par pages de 100 exemplaires au lieu de 50 : deux fois moins de requêtes, et environ 40 % de temps en moins (mesuré : 540 exemplaires en 0,9 s au lieu de 1,4 s). Ça vaut partout : popup, Mass send, fenêtre de trade.
- **Mass send : Projected flip habillé.** Nouveau modèle, et une case « Habiller l'offre » dans Items donnés (mode Mes projecteds) : ton projected part noyé parmi quelques-uns de tes items, contre plusieurs items de son côté. RoNote choisit lui-même l'accompagnement : des items qui se revendent bien, jamais un projected ni un rare, pas plus de la moitié du projected, et jamais un item de tes exclusions. Le prix du projected (perte, égal, overpay, Smart) vaut pour tout le trade, et les offres à plusieurs items de chaque côté passent devant.
- **Mass send : chaque trade simulé arrive sur Discord en carte image.** Au lieu d'un bloc de texte : le joueur et ton bilan en grand (vert si tu gagnes, rouge si tu perds), les items des deux côtés avec leur vignette, leur value et leur RAP (les projecteds marqués), les totaux, puis deux barres qui comparent les côtés, en value (ce que tu gagnes) et en RAP (ce que le joueur voit). Le texte du message garde l'essentiel pour la notification ; si la carte ne peut pas être dessinée, l'ancien message part à la place.
- **Mass send : les tests sur ton Discord.** Le bouton Discord à côté de « Tester » branche un webhook de ton salon (deux étapes expliquées, l'URL à coller, un message d'essai pour vérifier). Ensuite, chaque trade simulé y arrive en direct : le joueur (lien vers son profil), ce que tu donnes et ce que tu reçois avec la value et le RAP de chaque item, ton bilan en value et ce que le joueur voit au RAP, en vert ou en rouge ; et à la fin du test, le total. Seuls les tests y vont, jamais de mention, et « Débrancher » coupe tout. L'accès à discord.com n'est demandé qu'au branchement.
- **Mass send : le mode test, et le prix Smart.** Nouveau bouton **Tester** à côté d'Aperçu : l'envoi tourne pour de vrai (vraies cibles, vrais inventaires, mêmes vérifications, même nombre de trades), mais s'arrête juste avant d'envoyer. Rien ne part, et aucun joueur n'est marqué « déjà contacté ». Le suivi affiche « Test » et un bouton **Voir les trades simulés** : une carte par trade, avec chaque item des deux côtés (value et RAP), ton bilan en value et ce que le joueur voit au RAP, mise à jour en direct. **Copier pour Discord** met le tout en texte, prêt à coller. Dans Projected flip, un 4e prix par projected, **Smart** : RoNote vise le plus de value possible pour toi (jusqu'à +40 %), tant que le joueur voit un gain d'au moins 5 % au RAP, donc l'offre a l'air d'une win pour lui.
- **Mass send : le Projected flip, chaque projected à son prix.** Nouveau modèle **Projected flip** et nouveau choix dans Items donnés, « Mes projecteds, chacun à son prix » : tous tes projecteds s'affichent (vignette, value, RAP), « Tout prendre » ou une case par item, et pour chacun tu dis ce que tu veux : **Perte** (« je suis prêt à perdre 2 000 dessus »), **Égal** (à 3 % près) ou **Overpay** (au moins tant en plus), compté en **Value** ou en **RAP**. Une phrase dit tout de suite ce que tu recevras (« Tu reçois de 7 200 à 9 200 en Value »). Un projected part par trade : pour chaque joueur, RoNote prend celui dont le prix tombe le mieux, contre des items qui se revendent (bonne demande, pas en baisse, pas projected). Les garde-fous restent : le trade est relu juste avant l'envoi au prix de ce projected, et « Annuler tout seul » suit ce même prix.
- **Mass send : la fiche d'un bloc, au centre, et un guide.** Un clic choisit un bloc (une petite barre « Régler » apparaît au-dessus) ; un double-clic, Entrée ou « Régler » ouvre sa fiche **au milieu de l'écran**, la toile assombrie derrière, au lieu du panneau serré sur la droite. En haut, ce que fait le bloc en une phrase et les étapes du scénario (un point rouge sur celles à régler, un clic pour y passer) ; en bas, « En bref » résume le réglage, et **Précédent** / **Suivant : …** enchaînent les blocs dans l'ordre. Les réglages rarement utiles sont rangés dans **Réglages avancés**, replié, qui dit combien sont changés. Le bouton **Guide** (et la touche ?) ouvre un petit manuel : ce qu'est le Mass send, ton premier envoi pas à pas, comment ça marche (la chaîne, les vérifications, les pauses), le dictionnaire de chaque bloc avec ses réglages expliqués, un lexique (value, RAP, projected, hold…) et les raccourcis, avec une recherche. Il s'ouvre tout seul la première fois, et le « ? » d'une fiche mène droit au bloc dans le guide. Une liaison choisie n'ouvre plus de panneau : son × ou Suppr la coupe.
- **Mass send : la toile refaite, plus vivante et au clavier.** Glisse le fond pour **choisir plusieurs blocs** d'un coup (ou Maj+clic) : déplace-les ensemble, aux flèches ou à la souris, et une barre flottante au-dessus propose **Dupliquer**, **Aligner** et **Retirer**. Copier-coller (Ctrl+C, Ctrl+V, aussi d'un scénario à l'autre), Ctrl+D pour dupliquer (une source dupliquée se relie toute seule au Compte), Ctrl+A pour tout choisir. Double-clic sur le fond (ou la touche A) : un menu pour ajouter un bloc à cet endroit, avec une recherche (Entrée prend le premier). Deux modes, comme dans les logiciels de dessin : Sélection (V) et Main (H) ; Espace + glisser se déplace toujours. Une **mini-carte** (M), Tab pour passer d'un bloc au suivant, F pour tout voir, 0 / + / − pour le zoom, L pour ranger, P pour l'aperçu, et **?** ouvre la liste de tous les raccourcis. Un bloc qu'on déplace **s'aimante** sur les autres (bords, milieux, et le haut des cartes pour des liaisons bien droites) et un guide bleu le montre ; Alt enfoncé pour le poser librement. Un groupe se déplace aussi par son cadre en pointillés. Côté visuel, les blocs apparaissent en douceur et prennent la couleur de leur étape au survol ; pendant un déplacement, rien ne s'anime pour rester fluide.
- **Code 2FA automatique : en un clic, depuis le popup.** Un cadenas en haut du popup (un point vert quand la clé est ouverte). Pas encore activé : « Activer à côté de Roblox ». Verrouillé : ton mot de passe RoNote, et RoNote affiche le code du moment et le remplit ensuite tout seul. Déverrouillé : le code en grand avec **Copier**, et **Verrouiller**. Plus besoin d'aller dans les réglages.
- **Code 2FA automatique : l'activation à côté de Roblox.** « Ouvrir Roblox, l'assistant à côté » (dans les réglages, le popup ou le Mass send) ouvre la page Sécurité de Roblox dans un onglet et l'assistant de RoNote dans la barre latérale : tu actives l'application d'authentification chez Roblox, colles la clé et tapes le code de confirmation sans passer d'une page à l'autre. Sans barre latérale (Arc…), l'assistant s'ouvre dans une petite fenêtre.
- **Mass send : le bloc Authentificateur.** Posé juste après le Compte, il lie ton code 2FA automatique à l'envoi : ton mot de passe RoNote une fois (rien à taper s'il est déjà déverrouillé), puis chaque fois que Roblox demande le code, RoNote le remplit et l'envoi continue au lieu de se mettre en pause. La clé reste dans la mémoire du navigateur, seulement pour le Mass send, et s'efface à la fin de l'envoi (ou avec « Délier »). Si elle n'est plus liée (navigateur relancé), l'envoi en pause propose « Lier et reprendre ».
- **Flex : le Studio Flex, refait de zéro.** Les trois Flex (Portefeuille, Bilan du mois et Trade Flex sur roblox.com) s'ouvrent maintenant dans un onglet à eux : l'aperçu en grand, qui s'incline doucement sous la souris avec un reflet, posé sur son propre fond flouté en ambiance derrière toute la page, et les réglages dans un panneau de verre. Nouvelle galerie de fonds : trois photos (Cash, Golden hour, Minuit), trois vidéos (Liasses, Dirigeable, Rooftop), deux fonds animés propres à RoNote (Terminal, un écran de trader avec ses bougies et ses cours qui défilent, et R$, un R$ géant en caractères), plus Aurore, Synthwave, Pluie de R$ (des pièces dorées qui tombent en tournant), Or (des bulles de lumière dorée), Carbone (fibre et reflet) et Nuit ; au survol, une vignette s'anime, s'incline vers le curseur avec un reflet et de la profondeur, et sa pastille (vidéo ou animé) dit son nom. Tu peux importer une image, un GIF ou une vidéo (MP4, WebM). Les blocs de la carte passent en verre dépoli pour rester lisibles sur n'importe quel fond, avec la police Onest et le vrai logo. Réglages d'ambiance (assombrir, flou). Export en image PNG, en vidéo (MP4 ou WebM, une boucle du fond) ou en GIF. Le GIF est bien plus net qu'avant : jusqu'à 760 px et 20 images/s, couleurs fines et tramage léger (plus de dégradés en escalier), textes lissés, et toujours sous 10 Mo pour passer sur Discord ; sur un fond vidéo, il bouge enfin (il répétait la même image). Ctrl+S télécharge, Ctrl+C copie, Échap ferme (et te ramène à l'onglet d'où tu l'as ouvert). La carte du Portefeuille suit la période du popup (1s … Tout) : change-la d'un côté, l'autre suit en direct ; un nouveau relevé met la carte à jour. Ouverture rapide : la galerie ne charge que de petites vignettes, les vidéos seulement au survol. Ni pseudo ni serial sur la carte, rien ne quitte ton ordinateur.
- **Flex : de la musique sur tes vidéos.** En export Vidéo, choisis un son : quatre musiques libres de droit fournies (Trap, Lo-fi, Beat, Chill ; un clic pour les écouter), ou importe le tien (MP3, WAV, OGG, M4A ou la piste son d'un MP4, 8 Mo au plus). Une **timeline** montre la forme d'onde du morceau : glisse la fenêtre de 20 s sur le passage que tu veux (l'écoute part de là, une tête de lecture avance dedans), et règle le **volume** sur la barre verticale à côté. La vidéo dure alors 20 s, le fond tourne en boucle dessous et la musique s'éteint en fondu à la fin. Ton son reste sur ton ordinateur. La vidéo marche aussi sur un **fond fixe** (une photo, avec ta musique : 20 s, ou 5 s sans son). Nouveau format **TikTok · 9:16** (1080 × 1920), pour l'image, la vidéo et le GIF : ton fond en plein écran, flou, qui respire lentement, des poussières de lumière qui montent, un halo de la couleur de ton résultat derrière la carte qui flotte, un reflet qui la traverse, et la signature RoNote en bas, hors des zones que TikTok recouvre. Sur toutes les cartes, la date, le pseudo et la mention Rolimon's du bas sont posés sur une bande de verre sombre (ils disparaissaient sur une photo claire), le verre et les petits textes sont plus contrastés. L'en-tête du Studio ne garde que « Studio Flex ». Nouvelle option **Afficher mon pseudo** (désactivée par défaut, jamais sur une carte anonyme) : ton @pseudo en bas de la carte, et sous le titre en format TikTok. Passer d'Image à Vidéo déplie le bloc Son en douceur au lieu de le faire apparaître d'un coup. Le panneau du Studio tient aussi de nouveau sur un petit écran : la galerie défile et le bouton Télécharger reste visible.
- **Studio Avatar : ton studio photo, et ta miniature Roblox.** La pastille bleue **Studio** posée sur l'aperçu de l'avatar (roblox.com/my/avatar), en miroir du bouton « 3D » de Roblox, « déclenche » au survol et ouvre un Studio dans un onglet, comme le Flex ; l'arrivée y est une prise de vue (mise au point, viseur, flash). Dessous, l'encart **Porté** est refait : accessoires d'abord, chaque vignette ouvre l'item, une jauge des accessoires sur 10, et plus de clignotement quand tu changes de tenue. Onglet **Studio photo**, pour te faire une photo de profil, une bannière ou une story : ton avatar en 3D sous l'angle que tu veux (tourne autour à la souris ou avec Maj + glisser, élévation, objectif, angles tout prêts : face, trois-quarts, profil, dos, plongée, contre-plongée), éclairé (couleur, direction, puissance), ou dans la **pose d'une emote** : « + Emote », choisis-la parmi tes emotes équipées ou tape son ID, Roblox la dessine, et ta miniature Roblox est remise comme avant juste après. Chaque pose prise reste en puce à côté de « De base » (sans emote) et « Ma miniature » : un clic pour passer de l'une à l'autre. En cadrage Tête, le buste est posé sur le bas du cadre, sans coupe en plein milieu. Les réglages sont rangés en sections qui se replient, avec un résumé de chacune. Avec aura, rayons, étincelles, contour lumineux, ombre au sol, reflet, rotation à 360° et flottement. Huit looks en un clic (Studio, Néon, Or, Glace, Ombre, Feu, Rétro, Rich) et un look au hasard ; filtres photo (Néon, N&B, Chaud, Froid, Rétro, Cinéma), vignettage et grain. Importe tes images (stickers, logos, items) : glisse-les sur la carte, molette pour la taille, un angle, devant ou derrière l'avatar ; elles restent pour la prochaine fois. Formats Profil (aperçu en rond, comme Discord et Roblox l'affichent), Carré, Portrait, Story et Bannière, sur n'importe quel fond de la galerie, le tien, ou le nouveau fond Studio. L'avatar se place à la souris, glisse en douceur et ne sort jamais du cadre. Export en image, vidéo ou GIF. Rien de ton studio ne part chez Roblox ni ailleurs. Onglet **Miniature Roblox** : corps entier ou tête, six cadrages, ta pose parmi tes emotes, champ de vision, rotation et distance, aperçu 3D ou vrai rendu, puis « Enregistrer sur Roblox ». L'ancienne fenêtre dans la page, lente et capricieuse, est partie, et l'éditeur de Roblox n'est plus ralenti par RoNote.
- **Studio Flex : le fond animé « R$ » ne fige plus la page.** Il redessinait des milliers de caractères un par un à chaque image (11 images par seconde, tout le Studio ramait) ; il tourne maintenant à ~55. Dans le Studio Avatar, la grille des fonds ne déborde plus sur « Ambiance ».
- **Contre-offre : pas de Robux sans Premium.** Si le joueur n'a pas Roblox Premium, la case R$ de son côté est remplacée par « Impossible d'ajouter des Robux : ce joueur n'a pas Roblox Premium. » (et de ton côté si c'est toi qui ne l'as pas) : Roblox refuserait le trade.
- **Studio Flex : un nom de fichier par téléchargement.** Chaque image, vidéo ou GIF porte la date et l'heure à la seconde (`ronote-trade-flex-2026-12-08_145512.png`) : plus de fichiers qui s'appellent pareil.
- **Trade Flex : les serials sont sur les vignettes.** Le nom d'un objet ne commence plus par « #75733#75733 » : le serial est maintenant une pastille sur la vignette, comme sur Roblox. L'interrupteur « Serials » du Studio les retire.
- **Code 2FA automatique : il se remplit tout seul.** Avec l’option « Remplir le code tout seul » (allumée d’office ; jusqu’à la fermeture du navigateur, 8 h ou 1 h), tu tapes ton mot de passe RoNote une fois, puis RoNote met le code tout seul : dans RoNote (la fenêtre du code ne s'ouvre même plus, et le Mass send passe la vérification) et dans la fenêtre de vérification de Roblox sur roblox.com. La clé reste dans la mémoire du navigateur, jamais sur le disque ; « Verrouiller » la referme. Le code de « Tester » a un bouton **Copier**.
- **Code 2FA automatique : activation refaite en étapes, et aussi sur ton téléphone.** Chaque champ de mot de passe a un petit œil pour voir ce que tu tapes, dans les réglages comme dans la fenêtre du code. Une fois activé, tout tient dans une carte : ton mot de passe, « Tester » (le code en grand) et « Sur mon téléphone ». Un assistant te guide : ouvrir Roblox, coller la clé (reconnue tout de suite), choisir ton mot de passe (les règles se cochent en direct). Ensuite, RoNote affiche le code à taper chez Roblox pour finir l'activation, et la clé en QR code : scanne-le avec Google Authenticator, Microsoft Authenticator ou Authy, et ton téléphone donne les mêmes codes. Plus tard, « Sur mon téléphone » (avec ton mot de passe RoNote) le réaffiche. Le QR est dessiné sur ton PC, rien n'est envoyé, et il disparaît au bout de 90 secondes.
- **Compteur des trades envoyés corrigé.** Les contre-offres ne comptent plus dans les 100 trades par 24 h (Roblox ne les compte pas), qu'elles soient faites dans RoNote, sur la page Roblox ou sur ton téléphone. Celles déjà comptées sortent toutes seules du compteur.
- **Synchro entre tes PC, refaite.** Avec « Synchroniser mes appareils », chaque réglage voyage maintenant seul : deux PC qui changent deux réglages différents gardent les deux, et un PC resté éteint qui change un réglage n'écrase plus ce que tu as changé ailleurs (avant, il renvoyait tous ses vieux réglages). Un réglage n'arrive plus à moitié (l'autre PC pouvait garder les anciens réglages), un changement fait juste avant que RoNote s'endorme part au réveil suivant au lieu d'être perdu, et un PC dont l'horloge retarde ne défait plus un changement plus récent. Deux joueurs ajoutés en favoris (ou ignorés, ou à la Watchlist) sur deux PC en même temps restent tous les deux, et un retrait se propage. Une très longue liste de joueurs ignorés passe compressée. Une remise à zéro sur un PC n'efface plus les autres quand tu réactives la synchro. Chaque PC note ses notifications dans sa propre case : un trade ne sonne pas deux fois, et une notification fermée sur un PC disparaît des autres. **Remplissage auto** (Deals, Profils) devient un vrai réglage : synchronisé entre tes PC et gardé dans l'export des réglages (ton choix actuel est repris). Les anciennes données de synchro sont converties toutes seules.
- **Code 2FA automatique.** Plus besoin de sortir ton téléphone quand Roblox demande le code de ton application d'authentification. Dans Réglages › Envoyer des trades, enregistre une fois la clé secrète que Roblox affiche sous le QR code, avec un mot de passe RoNote (12 caractères au moins). Ensuite, quand une vérification tombe en acceptant un trade, en contre-offre ou en vente depuis RoNote, la fenêtre te demande ce mot de passe : RoNote calcule le code et le valide. Un lien « Taper le code à la place » reste là. Un bouton Tester affiche le code du moment pour le comparer avec ton téléphone. Avec **Sur tous mes PC** (coché d'office), la clé suit sur tes autres ordinateurs par la synchro de ton navigateur (même compte Google, Microsoft ou Firefox) : rien à refaire, tu tapes le même mot de passe ; décoché, elle reste sur ce PC. La clé est toujours chiffrée (AES-GCM, mot de passe étiré par PBKDF2), n'est jamais envoyée à RoNote ni à Neuronal, n'est pas dans l'export des réglages, et le mot de passe n'est gardé nulle part. « Retirer » (en deux clics) l'efface sur tous tes PC. Un coffre par compte Roblox.
- **Profils roblox.com : la carte RoNote refaite.** Elle reprend le style de Roblox (ses surfaces translucides, ses boutons ronds, sa police) au lieu de son bloc violet à part, et suit le thème clair comme le sombre. En haut, sur une ligne : RoNote, les Limiteds et les objets différents en gros chiffres, puis Favori, Plus tard, Trade et Rolimon's. La courbe de value est plus grande (elle prend la hauteur du panneau voisin), avec un point lumineux sur le dernier relevé, des repères discrets et le RAP en pointillés ; la variation est dans une pastille verte ou rouge. Les derniers trades donnent d'abord le partenaire, puis quand, le gain en pastille, et des vignettes plus grandes. Les huit plus gros limiteds sont en tuiles sur une ligne, sous le titre « Ses plus gros limiteds » ; « Voir son inventaire » ouvre la grille complète avec sa recherche. Un abonné Neuronal garde son liseré aux couleurs de son rang.
- **roblox.com : un chat qui ne prend plus la place.** Ouvert, il poussait toute la page de 300 px (les trades s'écrasaient, des onglets se coupaient) : c'est maintenant une carte qui flotte en bas à droite, entre en glissant, et se replie toute seule au premier clic ailleurs. Chaque page s'ouvre chat replié, en pastille sur le bord. Les pages que Roblox a refaites (l'éditeur d'avatar) l'ont aussi rangé, et les photos des conversations repliées restent rondes (plus de carré ni de contour vert ou bleu).
- **Accueil : le compteur des trades envoyés sur 24 h.** Roblox bloque l'envoi de trades vers 100 par 24 h, sans afficher de compteur. La nouvelle tuile « Trades envoyés · 24 h », en haut de l'accueil, montre où tu en es (37 / 100), combien il en reste, et dans combien de temps la prochaine place se libère. La barre passe en orange à 10 places restantes, en rouge à la limite. Les envois depuis RoNote, roblox.com, une contre-offre ou le Mass send comptent tout de suite ; ceux faits depuis un autre appareil, au passage suivant. Un compteur par compte Roblox, rien ne quitte l'ordinateur. Sur roblox.com, la page d'envoi d'un trade affiche le même compteur au bout du titre « Trade with … » (« 37 / 100 envois · 63 restants »).
- **roblox.com/trades : le compteur à côté du titre.** « Trades  58 / 100 », dans une pastille du style des boutons Received / Sent de Roblox. Au survol : combien il en reste et quand la prochaine place se libère. Un point orange à 10 places restantes, rouge à la limite. Rien de plus n'est demandé à Roblox.
- **Roblox ne se relance plus tout seul.** Une page de lancement de jeu restée ouverte (un lien Discord, un ancien jeu rapide) relançait le jeu à chaque fois qu'elle se rechargeait, et RoNote rechargeait les onglets Roblox à chaque mise à jour. RoNote ne recharge plus jamais une page de jeu, et une page de lancement rechargée (F5, onglet restauré, sortie de veille) devient la simple page du jeu : seul un vrai clic lance le jeu.
- **Jeux rapides : un jeu favori ne se relance plus tout seul.** Un clic ouvrait la page de lancement de Roblox, qui relance le jeu à chaque rechargement de l'onglet (sortie de veille, onglets restaurés au démarrage) : le jeu se rouvrait toutes les quelques minutes. Le clic ouvre maintenant la page du jeu et le lance une seule fois, comme son bouton Play. Même chose pour le bouton ▶ des vignettes quand le lanceur de Roblox tarde.
- **Trade ads : les Robux en plus, bien visibles, avec un bouton Max.** Le champ « Robux en plus » n'est plus caché dans l'éditeur : il est juste sous l'aperçu de l'annonce. Tape un montant, ou clique sur **Max** : RoNote met alors le plus que Rolimon's accepte (50 % du RAP offert), recalculé à chaque envoi, donc ça marche aussi avec le modèle Aléatoire. Sous le champ, RoNote dit combien ces items permettent, et prévient si ton montant dépasse (il est ramené au maximum à l'envoi). Rolimon's seulement : RoUtility n'a pas de champ Robux.
- **Messages privés : plus d'alerte pour un vieux message.** RoNote ne lit que les 30 conversations les plus récentes, et Roblox les réordonne souvent (une conversation d'ami remonte sans nouveau message). Une vieille conversation non lue sortait de la liste, RoNote l'oubliait, puis elle revenait et était notifiée comme neuve, parfois des mois après. RoNote se souvient maintenant des conversations sorties de la liste, et ne notifie jamais un message écrit avant qu'il surveille tes messages. Un message reçu pendant que ton PC était éteint est toujours notifié au rallumage.

## v2.19.12 : trade ads réparés, mode anonyme complet, Mes items

- **Trade ads : « Connecte-toi d'abord » alors que tu es connecté, c'est réparé.** RoNote ne voyait pas la session Rolimon's quand le site la pose pour tout son domaine : il demande maintenant l'accès à rolimons.com au clic sur « Se connecter » ou « Sur le serveur » (une question, une fois). Helium, Brave, Opera ou Firefox strict (cookies bloqués ou isolés), navigation privée et conteneurs Firefox sont couverts aussi. Si un site coché n'a pas de session, RoNote le dit, avec un code à donner au support. En mode « Ici », un envoi refusé faute de session alors que tu es connecté est refait une fois avec ta session. Juste après « Se connecter », RoNote dit si ton navigateur bloque les cookies du site. Si l'accès de RoNote au site a été retiré, il est redemandé au clic, et les messages disent quel site manque et quoi faire.
- **Mass send : déplacer un bloc n'ouvre plus ses réglages.** Le panneau s'ouvre seulement quand tu cliques vraiment sur le bloc. Un bloc se pose là où tu le lâches, sans aimant qui le fait sauter.
- **Mass send : une toile plus fluide.** Seuls les blocs qui changent sont redessinés (taper dans un réglage ne redessine plus toute la toile, et les blocs ne sont plus remesurés à chaque fois), ombres allégées, pas de saut d'image entre deux états.
- **Mes items : tes items déjà en vente au meilleur prix se voient.** Après une mise en vente depuis RoNote, la ligne n'offre plus « Vendre » : elle montre ton prix avec « Meilleur prix ✓ » et un simple lien « Modifier le prix ». Si quelqu'un passe en dessous, la ligne devient « Dépassé » (en orange) et « Modifier le prix » propose directement 1 R$ sous le nouveau best price. Si toutes tes copies sont déjà en vente, Vendre change le prix au lieu de bloquer.
- **Mes items : une fenêtre de prix plus claire.** Les repères (meilleur prix, RAP, value) en tuiles cliquables, une jauge qui place ton prix par rapport à eux, et des boutons rapides sous le meilleur prix : −1 R$, −5 %, −10 %, −15 %, −20 %. Un prix choisi par un bouton ne demande plus de second clic (seul un prix sous le RAP le demande encore).
- **Mass send : la toile refaite sur React Flow.** Mêmes blocs, mêmes réglages, mêmes scénarios (rien à refaire), sur un vrai moteur de toile : déplacement et zoom plus fluides, barre de zoom avec curseur, ronds qui virent au vert quand une liaison peut s'y poser (au rouge sinon), × sur la liaison choisie, et le bout d'arrivée d'une liaison se déplace vers un autre bloc (lâché dans le vide, il la détache). Annuler, rétablir et Ranger passent dans la barre du bas.
- **Mass send : un envoi plus sobre et plus malin.** « Peut-on échanger avec lui ? » est vérifié avant de lire son inventaire, ce qui épargne une requête lourde par joueur aux trades fermés (l'Aperçu le montre aussi). Un joueur qui a déjà un trade de toi en attente est sauté, sans requête. Si Roblox refuse parce qu'un de ses items est parti, l'offre est remontée sur son inventaire relu et repart une fois. Un refus dû à ses réglages de trade n'est plus compté comme une erreur. Quand Roblox freine plusieurs fois de suite, la pause s'allonge (10, 20, 40 puis 60 min) au lieu de retaper toutes les 10 min.
- **Mass send : le suivi d'un envoi plus parlant.** Le rythme réel (trades par heure), l'heure de fin estimée et les trois raisons de saut les plus fréquentes s'affichent pendant l'envoi.
- **Éditeur d'avatar : plus de 3 accessoires par type, à nouveau.** Roblox a refait la page avatar (décembre 2026) et RoNote ne levait plus la limite de 3 chapeaux et 1 par type. Tu peux de nouveau en empiler jusqu'à 10, la limite du serveur.
- **Mode anonyme : à nouveau complet sur roblox.com.** Roblox a refait son menu de gauche (décembre 2026) : ton pseudo et ton @nom y restaient visibles malgré le mode anonyme. Ils sont de nouveau remplacés par « Anonyme », et le solde de Robux du menu déroulant de la barre du haut est masqué lui aussi (sauf si tu gardes les Robux visibles dans les réglages).
- **Mass send : la colonne de gauche en onglets.** Blocs, Scénarios et Modèles ne s'empilent plus : un seul panneau à la fois, la recherche de blocs reste en haut, la barre de défilement n'apparaît qu'au survol. La note « Rien ne part sans Lancer » passe dans l'Aide.
- **Mass send : des garde-fous contre les mistrades.** Juste avant chaque envoi, ton inventaire est relu : un item parti ou passé en hold ne part plus (avant, l'envoi échouait). Un item sans value Rolimon's n'entre plus dans une offre, et un trade ne perd jamais plus de value que ton profit minimum, même comparé au RAP. Sans values Rolimon's à jour, l'envoi se met en pause. Un refus de Roblox parce que son item est parti n'est plus compté comme une panne, et un item qui fait échouer deux envois est mis de côté. Enfin, un trade envoyé qui devient perdant parce que les values ont bougé est annulé tout seul (case dans le bloc Profit, cochée par défaut).
- **Mass send : la liste de joueurs s'importe et s'exporte.** Dans le bloc Liste définie, colle une liste telle quelle (pseudos, IDs, liens de profil, @pseudo, listes à puces ou numérotées, CSV, JSON) ou importe un fichier .txt/.csv/.json. Les doublons, ton propre compte et les comptes bannis sont écartés, et on te dit qui n'a pas été trouvé. Les joueurs sont vérifiés par lots de 100 (une requête au lieu d'une par joueur, 500 joueurs au plus). Boutons Copier, Exporter (.txt relisible), Nettoyer (retire les comptes bannis ou supprimés et met à jour les pseudos) et Tout retirer.
- **Mass send : le modèle Flip refait, et un Profit en R$.** Le bloc Profit peut compter en R$ de value au lieu de % : « au pire −15,000, au mieux −10,000 ». Une phrase dit la fourchette en clair sur ton lot (« Ton lot vaut 60,000 : tu demandes entre 45,000 et 50,000 en échange ») et prévient si tu acceptes de perdre plus de la moitié. Le modèle Flip devient : tu choisis l'item à écouler, la perte acceptée en R$, et RoNote demande jusqu'à 4 items qui se revendent (bonne demande, tendance pas en baisse, pas projected). Tes items sans value Rolimon's (souvent les projecteds) peuvent de nouveau partir, comptés à leur RAP. Jamais plus de 90 % de perte sur un trade. Le journal montre l'écart en R$ à côté du %.
- **Mass send : le panneau de réglages d'un bloc refait.** En-tête aux couleurs du bloc avec un résumé qui suit tes réglages en direct, réglages rangés en cartes titrées (par exemple Qui, Filtres, Limite), gros contrôles, boutons − / + sur les nombres, et une barre du bas toujours visible (Retirer ce bloc · Terminé). L'explication du bloc passe dans le « ? » de l'en-tête.
- **Mass send : un vrai sélecteur d'items.** « Ajouter un de tes items » ouvre un sélecteur plein écran : recherche, grille avec photo, value, RAP et étiquettes (projected, RAP seul, hold, rare, numéro de série), tri par value, RAP ou nom, et des groupes tout faits avec leur compte (Avec value, RAP seulement, Projecteds, Bonne demande, Rares, En hold). « Tout ajouter » prend tout le groupe affiché (4 au plus pour un lot fixe). Et « Tout mon inventaire » peut se limiter à un groupe : « Seulement les projecteds » suit ton inventaire, un projected reçu demain en fera partie tout seul.
- **Mass send : Partenaires récents, enfin réglable.** Tu choisis qui compte comme partenaire (trades conclus, offres reçues, offres envoyées), la période (7, 30, 90, 365 jours ou un nombre précis), un minimum de trades pour ne garder que tes habitués, l'ordre (les plus récents ou les plus fréquents) et un plafond. Un aperçu liste les joueurs qui correspondent, avec leur nombre de trades et leur dernier échange. Un ancien bloc garde son comportement (tout le journal).
- **Mass send : nouveau bloc « Ne pas contacter ».** Les joueurs à qui RoNote n'envoie jamais rien, quelle que soit la source : ta liste (coller, importer, exporter, nettoyer, comme la liste définie) et, cochés d'office, les bots de trade connus de Neuronal. Il se pose en rouge dans la colonne des sources.

## v2.19.11 : palette par question, moins de blocs

- **La colonne des blocs est rangée par question** : « À qui envoyer ? » (les 6 sources, avec leur provenance), « Quoi échanger ? », « À quelles conditions ? ». Un champ cherche un bloc. Une étape déjà dans le scénario porte une coche : la cliquer l'ouvre au lieu d'en ajouter une seconde.
- **Items donnés : « Tout mon inventaire »**, avec des **exclusions** (les items qui ne partent jamais) : rien à choisir, une offre différente à chaque joueur. Les autres modes : « Parmi ces items » et « Ces items exactement ». Smart y apparaît, marqué *Bientôt*. Le bloc Items aléatoires disparaît, remplacé par ce mode.
- **Moins de blocs, plus de réglages** : Demande minimale, Valeur par item et Exclusions deviennent la section « Ce que tu refuses de recevoir » d'Items demandés ; Base de calcul devient « Comparer sur » dans Stratégie. On passe de 19 blocs à 11.
- Tes scénarios enregistrés sont convertis tout seuls, réglages compris. Un bloc Items demandés neuf refuse les projecteds par défaut.

## v2.19.10 : photos des items, blocs qui se relient seuls, corrections en un clic

- **Des photos au lieu des noms.** Partout où tu choisis des items (Items donnés, exceptions d'Items aléatoires, Propriétaires d'un item, Trade ads), la sélection s'affiche en vignettes avec la photo et le RAP. Les branches sous les blocs montrent aussi les photos.
- **Un bloc glissé se relie tout seul** à la bonne place de la chaîne (une source avant Compte, Profit après Je demande…), avec un petit message « Relié à … ».
- **Trade ads : choisis les items.** « Il propose » : seulement les annonces qui offrent un item que tu veux recevoir. « Il demande » : seulement celles qui cherchent un item que tu peux donner.
- **« À régler avant de lancer » plus clair** : chaque problème a l'icône de son bloc et un bouton qui le règle (Ajouter, Relier, Ouvrir).
- **Panneau de droite retravaillé** : titre avec l'étape du bloc, bouton fermer propre (plus de bout de barre latérale qui dépassait), « Retirer ce bloc » en bas. Le bloc Compte montre tes items échangeables, ceux en hold, ton RAP échangeable et tes plus gros items.
- « Joueurs pris, au plus » devient « Joueurs contactés, au plus », avec une explication. Le bouton **Aide** est maintenant en haut, à côté d'Aperçu.

## v2.19.9 : items aléatoires, source Trade ads, branches en arbre

- **Nouveau choix des items donnés.** Fini la grille de grandes vignettes : ce que tu donnes s'affiche en lignes fines (vignette, nom, RAP, ×) et un champ « Ajouter un de tes items » cherche dans ton inventaire (Entrée prend le premier résultat, les items en hold sont grisés).
- **Bloc Items aléatoires** (dans « Je donne ») : RoNote tire au hasard dans tout ton inventaire échangeable, une offre différente à chaque joueur, toujours dans ta fourchette de profit. Tu ajoutes des **exceptions**, les items qui ne partent jamais. Le choisir quand Items donnés est déjà là le remplace à sa place (Ctrl+Z pour revenir).
- **Bloc Smart** dans la palette, marqué *Bientôt* : RoNote choisira lui-même quoi donner, joueur par joueur.
- **Source Trade ads (Deals)** : les joueurs qui viennent de poster un trade ad, tels que l'onglet Deals les montre. Réglages : période (15 min à 3 h), note du deal (S, A, B), valeur offerte minimale, vendeurs contre des Robux, nombre de joueurs. Avec « L'item qu'il possède », RoNote demande à chaque auteur ce que propose son annonce.
- **Branches en arbre** : sous un bloc, chaque réglage a sa branche (les paliers « rookie · novice » sur une, « inventaire ≥ 10k » sur une autre), au lieu d'une seule rangée de pastilles.

## v2.19.8 : annuler / rétablir, Mass send dans les outils

- **Mass send : annuler et rétablir.** Ctrl+Z annule le dernier changement (bloc ajouté, liaison, réglage, déplacement…), Ctrl+Y ou Ctrl+Maj+Z le rétablit, et deux flèches en bas de la toile font pareil. 100 pas par scénario ; taper dans un champ ne compte que pour un pas.
- **Le Mass send passe dans les Outils du menu du compte**, en tête, avec une ligne qui dit à quoi il sert ; il quitte l'en-tête du popup, où « Envoyer un trade » prend l'icône d'envoi.
- **RoNote Premium est mis en avant** dans ce même menu : une ligne dorée sous les outils, avec ce qu'il apporte.

## v2.19.7 : réglages en branches, « Envoyer un trade »

- **Mass send : chaque réglage choisi sort en branche sous son bloc.** Paliers, liste, inventaire minimum, marge, délai… : une pastille par réglage, attachée au bloc par un petit coude ; son × l'enlève sans ouvrir l'inspecteur. Seuls les réglages changés apparaissent, et *Ranger* tient compte de la hauteur des branches.
- *Comment ça marche* ne s'ouvre plus en grand : un petit **?** en bas à gauche de la toile l'affiche dans une bulle, qui se ferme d'un clic ailleurs ou avec Échap.
- **Envoyer un trade depuis le popup.** Un nouveau bouton dans l'en-tête (ou la touche **T**) : tu tapes le pseudo ou l'ID d'un joueur et l'éditeur de trade de RoNote s'ouvre avec lui. Si l'éditeur est coupé dans les réglages, la page d'échange de Roblox s'ouvre à la place.

## v2.19.6 : mass send sur une toile, avec ses sources

- **Le mass send devient une toile, comme n8n.** Les blocs se posent où tu veux et tu **tires toi-même les liaisons**, du rond de droite d'un bloc (sa sortie) à l'entrée du suivant. Lâchée dans le vide, une liaison propose les blocs qui peuvent suivre ; tirée depuis une entrée reliée, elle se détache ; un clic la sélectionne pour la couper. Glisser un bloc de la colonne *Blocs* le pose sur la toile, le cliquer l'insère à sa place, déjà relié. Molette pour zoomer, glisser le fond pour se déplacer, *Ranger* et *Tout voir* en bas à gauche. Seuls les blocs reliés à la chaîne du Compte comptent : un bloc posé sans liaison est signalé et ignoré, une liaison à contresens est refusée avec la raison. Les scénarios déjà enregistrés sont reliés tout seuls.
- **On choisit sa source de joueurs.** Nouvelles sources, à brancher sur le Compte (plusieurs à la fois) : *Liste définie* (pseudos ou ID collés), **Derniers owners actifs (Rolimons)** (les propriétaires d'un item vus en ligne le plus récemment, d'après le registre des copies de Rolimon's : en ligne depuis N jours, copie reçue depuis N jours, nombre de joueurs), **Profile discovery** (les profils repérés par Neuronal, filtrés par palier : ghost, rookie, novice… ; inventaire minimum ; comptes de stockage exclus), en plus des propriétaires Roblox et des partenaires récents.
- L'inspecteur glisse par-dessus la toile quand un bloc ou une liaison est choisi ; *Comment ça marche* (le « ? ») explique la toile.
- Le Mass send et l'annonce de mise à jour sont traduits en allemand.

## v2.19.5 : mass send en blocs, mise à jour en un clic

- **Mass send, monté avec des blocs.** Nouvelle page (bouton d'envoi en haut du popup) : un scénario est une chaîne de blocs qu'on assemble comme dans n8n, en beaucoup plus simple. *Compte* → *Items donnés* (un lot fixe, ou une réserve où RoNote choisit la meilleure combinaison) → *Cibles* (propriétaires d'un item, liste de joueurs, partenaires récents) → *Méthode* (stratégie Standard, Projected mass, Flip, Upgrade, Downgrade ; base Value, RAP ou les deux) → *Items demandés* (le meilleur de son inventaire, ou l'item qu'il possède) → *Règles* (profit min et max, un minimum négatif = perte maximale ; demande minimale ; valeur par item ; exclusions) → *Rythme* (délai, nombre de trades, pas de relance avant N jours). La chaîne signale ce qui manque ou est mal placé, *Réordonner* la remet d'aplomb, trois modèles sont prêts. *Aperçu* monte les offres des premières cibles sans rien envoyer ; *Lancer* envoie un trade à la fois depuis ta session Roblox, avec un journal en direct, pause, reprise et arrêt. L'envoi se met en pause tout seul sur la vérification en deux étapes, ralentit 10 min sur une limite de Roblox et ne relance pas un joueur déjà contacté. Les scénarios sont gardés sur le PC.
- **Mise à jour disponible.** Le popup annonce une nouvelle version : installée depuis un store, elle est téléchargée et attend que l'extension soit au repos ; *Installer maintenant* la lance tout de suite. Installée depuis le zip GitHub, un lien mène à la dernière release.

## v2.19.4 : envois plus directs

- **Envoyer, contre-offrir, accepter : une requête de moins.** Quand Roblox refuse une écriture faite depuis le service worker (il lui manque l'en-tête signé du site) puis l'accepte depuis un onglet roblox.com, RoNote s'en souvient pour la session : les envois suivants passent tout de suite par l'onglet, sans la tentative vouée à l'échec. Sans onglet ouvert, rien ne change.
- Le relais par l'onglet ne réessaie plus deux fois un onglet simplement inaccessible.

## v2.19.3 : plus de vieilles notifications après une mise à jour

- **Mise à jour depuis une 2.18 : plus de rafale de vieux trades.** Depuis la 2.19.0, RoNote lit les 100 derniers trades terminés au lieu de 25 (un trade créé il y a quelques jours et conclu aujourd'hui n'était pas vu). Les trades 26 à 100, jamais lus avant, passaient pour nouveaux et étaient tous notifiés au premier passage. Chaque flux retient maintenant combien de trades il lit : ceux qu'une liste plus longue fait apparaître pour la première fois sont enregistrés sans alerte, comme au premier lancement. Les vrais nouveaux trades, même loin dans la liste, notifient toujours.

## v2.19.2 : des Robux dans les trade ads automatiques

- **Trade ads automatiques : offrir des Robux en plus des items.** Nouveau champ « Robux offerts en plus » dans l'éditeur de l'annonce (Trade ads › Choisir les items, le message…). Le montant part avec chaque annonce Rolimon's (`offer_robux`, le même champ que le site), et il est gardé dans les configurations enregistrées et exportées. Rolimon's refuse plus de 50 % du RAP offert : au-delà, RoNote envoie le maximum permis. RoUtility n'a pas de champ Robux : l'annonce y part sans. Le montant s'affiche à côté de la value offerte (masqué en mode anonyme).

## v2.19.1 : l'envoi de trade remarche après la mise à jour de Roblox

- **Envoyer un trade, contre-offrir, accepter depuis RoNote** : Roblox a refait sa page de trade et signe désormais les écritures de ses API (en-tête `x-bound-auth-token`, lié au navigateur). Quand l'envoi passe par un onglet roblox.com, RoNote demande cette signature au site lui-même (sa propre fonction, dans la page) et joint le jeton CSRF de la page : la requête est la même que celle du bouton « Send » de Roblox. RoNote ne voit jamais la clé.
- **La nouvelle vérification des trades** : Roblox demande maintenant la vérification en deux étapes d'un trade par un code d'erreur (23) au lieu des en-têtes de défi. RoNote affiche le champ du code (application, e-mail ou SMS), valide le défi des trades chez Roblox, puis renvoie le trade. Avant, l'envoi échouait avec un message incompréhensible.
- **Compte bloqué par Roblox** : quand Roblox refuse un trade pour une restriction temporaire (il répond « OK » sans créer le trade), RoNote le dit, avec la durée restante, au lieu d'annoncer un trade envoyé qui n'existe pas.
- Le numéro d'un trade envoyé est relu sous son nouveau nom (`tradeId`) : le trade entre de nouveau tout de suite dans les « Envoyés ».

## v2.19.0 : RoNote en allemand, grand ménage

- **RoNote parle allemand** : popup, réglages, notifications, page d'accueil et textes ajoutés sur roblox.com (cartes de profil, RoOp, page d'un trade, historique d'envoi…). « Automatique » choisit l'allemand pour un navigateur en allemand ; sur roblox.com, les ajouts suivent la langue de Roblox. Une phrase pas encore traduite s'affiche en anglais, jamais en français. Le vocabulaire du trading reste en anglais (Trade, Value, RAP, Projected…), comme dans la communauté.
- **Réglages plus nets** : un clic dans le menu de gauche allume tout de suite la bonne section et la garde pendant le défilement (avant, la pastille glissait sur chaque section traversée) ; la section lue est calculée exactement, y compris tout en bas de la page, pendant une recherche et en fenêtre étroite (la section ne finit plus sous la barre du haut) ; l'adresse suit sans remplir l'historique. « Sur rolimons.com » rejoint « Roblox et Rolimon's », à côté des autres ajouts aux pages ; « Quoi de neuf » montre les 8 dernières versions (et toutes celles arrivées depuis ta version), les autres derrière un bouton.
- **Grand ménage de fond (audit complet de l'extension).** Les petits défauts corrigés :
  - **Trades** : accepter un trade qui contient un objet en hold est bloqué (Roblox le refuserait) et l'objet porte une horloge ; les contre-offres envoyées depuis RoNote ou roblox.com sont de nouveau suivies automatiquement (refus, contre, acceptation notifiés) ; un trade conclu ailleurs vide le cache des inventaires (l'éditeur ne propose plus d'objets déjà partis).
  - **Notifications** : pendant une limite de débit Roblox, un trade reçu n'est plus notifié vide (sans items ni values) puis oublié : il attend la fin de la pause ; la watchlist respecte les heures silencieuses ; le « ! » d'erreur sur l'icône ne s'efface plus aussitôt ; plus aucune entrée du journal perdue quand deux actions tombent en même temps.
  - **Éditeur de trade** : Échap dans la recherche vide le champ au lieu de tout fermer, et ne ferme plus pendant un envoi ; taper des Robux met le bouton d'envoi à jour tout de suite ; les prix suivent ta base de valeur (value, RAP, prudente) ; le remplissage auto dit aussi quels objets n'ont pas été trouvés.
  - **Pages Roblox** : l'ajout rapide ne confond plus deux items aux noms proches (« Valkyrie Helm » / « Ice Valkyrie Helm ») ; les pastilles de la liste des trades ne vont plus sur la ligne d'un pseudo voisin ; le menu ⋯ d'un ami et le ▶ d'un jeu visent toujours le bon ; les pages en `/fr/` sont reconnues partout ; après une mise à jour, plus de bouton Proof ni de ligne Value fantôme, et la liste des trades reste cliquable.
  - **Mode anonyme** : Mes items et Trade ads masquent aussi les montants.
  - **Réglages** : le bouton « Écouter » des sons ne jouait plus rien (il tentait de lancer un jeu rapide à la place) ; la clé Premium tapée n'est plus effacée sur une erreur ; la watchlist garde le focus quand on passe d'une cible à l'autre.
  - **Textes** : plusieurs messages restaient en français en anglais (erreurs de l'éditeur, notification d'erreur Roblox, journal, « Anonyme », « Lien »).
- **Plus économe et plus rapide** : l'auto-post des trade ads ne lit plus inventaire, catalogue et Premium chaque minute quand aucun site n'est dû (une fois toutes les ~25 min) et n'écrase plus un réglage changé pendant un envoi ; chaque requête a un délai maximal jusqu'à la fin de la réponse (`AbortSignal.timeout`), une réponse coupée ne bloque plus les vérifications ; la page d'envoi ne relit plus le stockage toutes les 1,2 s ; les longues listes du popup ne dessinent que ce qui est visible (`content-visibility`) et chargent leurs vignettes à la demande ; les messages privés n'écrivent plus le stockage toutes les 30 s sans changement. Le renouvellement Premium ne part plus si la permission Neuronal a été retirée.
- **Plusieurs exemplaires du même item** : dans les derniers trades de la carte de profil (roblox.com) et de RoOp, un item donné ou reçu en plusieurs exemplaires porte « ×2 », « ×3 »… (avant, une seule vignette, sans le dire).

## v2.18.19 : plus jamais d’objet en hold, mises à jour propres

- **Remplissage auto (bouton Trade de Profils et Deals) : plus jamais d'item en hold.** Quand tous les exemplaires d'un item étaient en hold (de ton côté ou de celui du joueur), l'éditeur en mettait un quand même : l'envoi restait bloqué, ou Roblox refusait tout le trade. Seuls les exemplaires échangeables sont ajoutés ; ceux en hold sont laissés de côté et nommés (« En hold, pas ajouté : … »). Sur la page d'échange de Roblox, le message dit aussi « en hold » au lieu de « pas dans l'inventaire ».
- **Envoi rapide (objets récents sur la page d'échange) : les items en hold sont grisés.** Un item dont tous tes exemplaires sont en hold porte l'étiquette « HOLD » et ne s'ajoute plus au clic (avant, RoNote le cherchait dans ton inventaire pour rien). L'état vient de ton inventaire échangeable, celui que l'éditeur de trade garde déjà en cache.
- **Page d'accueil : une vidéo plus naturelle.** La souris ne file plus en ligne droite : elle part vite, ralentit à l'approche, suit un léger arc, dépasse à peine sa cible puis s'y pose, comme une vraie main. Les boutons ne s'allument que quand elle passe dessus (avant, l'épingle s'éclairait avant son arrivée), le menu reste ouvert après l'épingle comme dans Chrome, et la boucle repart en fondu au lieu de téléporter la souris.
- **Mise à jour plus propre** : « Quoi de neuf » déplie toutes les versions sautées depuis la tienne (marquées « Nouveau »), pas seulement les deux dernières. Les onglets rolimons.com ouverts sont rechargés comme ceux de roblox.com (en arrière-plan ; l'onglet regardé garde son bandeau « Recharger »), la page profil de Rolimon's ne lève plus d'erreur avec l'ancien script, et les recherches de l'ancien RoOp sont effacées du stockage.
- **Jeux rapides : plus de jeu qui se relance tout seul.** La page de lancement de Roblox restait ouverte, et Chrome la rechargeait parfois (onglet mis en veille puis réactivé, onglets restaurés au démarrage) : le jeu repartait sans qu'on ait rien demandé. Elle se ferme maintenant dès qu'on passe à un autre onglet.

## v2.18.18 : messages privés, trade ads, RoOp refait

- **RoOp refait pour le web** (chat de roblox.com) : plus de commandes Discord ni de cartes recopiées. Une seule barre de recherche : un item, un joueur, ou « vs joueur » pour te comparer (« bob vs alice » pour deux autres). Les suggestions s'affichent pendant la frappe, avec les vignettes. **Fiche item** : value, RAP, best price, demande, « tu en as N », courbe value/RAP (1 mois à tout l'historique, valeur au survol), onglets Revendeurs, Réseau Neuronal (détenteurs, exemplaires, derniers trades), Ventes et Prix $, boutons Watchlist, Roblox, Rolimon's. **Fiche joueur** : présence, âge du compte, value, RAP, rang, courbe, inventaire en vignettes, trades prouvés, partenaires, et **Envoyer un trade**, **Comparer avec moi**, Favori. L'accueil garde ta fiche, tes recherches récentes et les outils du réseau (top projected, offsales, derniers trades, Adurite). Retirés : /help, /crypto, /proof, /higherlower et la syntaxe « nom:valeur » (taper « /commande » marche toujours).
- **« Trop de demandes » chez Neuronal** : l'extension compte maintenant ses requêtes avant de les envoyer (30 par minute et par IP côté serveur). Les badges des pages Roblox n'en prennent que 20, pour laisser de la marge à ce que tu ouvres, et après un refus plus rien ne part avant la fin de la pause annoncée par le serveur (avant, chaque nouvel essai la prolongeait).
- **Trade ads plus fluides** : un clic (item, tag, modèle, réglage) s'affiche tout de suite, sans attendre l'enregistrement. L'écran n'est plus redessiné en entier : la liste des items reste où tu l'as fait défiler (elle remontait en haut à chaque clic), les vignettes ne clignotent plus, et le curseur reste où il était dans la recherche. Les items s'allument en fondu, et une case qui se remplit apparaît en douceur.
- **Trade ads : plusieurs exemplaires du même item** : un item que tu possèdes en plusieurs exemplaires peut être offert plusieurs fois dans la même annonce. Chaque clic dans la liste en ajoute un (« ×2/4 » à côté du nom), jusqu'à ce que tu n'en aies plus ou que les 4 cases soient pleines ; un clic de plus les retire tous. Un clic sur une case de l'annonce retire un seul exemplaire. Si tu en vends un entre-temps, l'envoi n'offre que ceux qui te restent.
- **Notifications des messages privés Roblox** : chaque message reçu sur le chat de Roblox arrive en notification bureau, avec la photo de l'expéditeur, son nom, le texte et le nombre de non-lus (une notification par conversation, qui réapparaît au message suivant). Un son à part (Réglages › Son › Message privé) et un interrupteur dans Réglages › Trades surveillés. Une requête par vérification, rien ne quitte le navigateur ; les heures silencieuses sont respectées.

## v2.18.17 : profils Neuronal et Flex refait

- **Flex du portefeuille, graphique refait** : comme un graphique de cours. La ligne du début de la période traverse la courbe, l'aire au-dessus est verte (gagné), en dessous rouge (perdu). Le plus haut et le plus bas de la période sont posés sur la courbe avec leur montant et leur jour, le dernier relevé est étiqueté sur l'axe de droite (montant exact, ou % en carte anonyme), des dates en abscisse, et chaque courbe affiche sa variation dans la légende. « Gain sur depuis le début » devient « Gain depuis le début ».
- **Cartes de profil** : le Discord et le rang Neuronal d'un joueur ne s'affichaient jamais (la requête partait sans l'en-tête que le site exige et se faisait refuser).
- **Échanges avec Neuronal plus économes** : une fiche joueur ou objet relue après un trade se revalide (304 si rien n'a changé) au lieu de revenir périmée du cache du navigateur ; la liste des best prices et les Deals par période ne sont plus recopiés en entier dans le stockage de session à chaque minute.

## v2.18.16 : Value changes et miniatures de l’avatar

- **Miniatures de l'avatar (roblox.com/my/avatar)** : sous la carte « Porté », « Personnaliser les miniatures » ouvre un panneau pour le corps entier et la tête : la pose (une de tes emotes, ou un ID), le champ de vision, la rotation et la distance de la caméra. L'aperçu est l'avatar **en 3D, en direct** (le modèle publié par Roblox, dessiné en WebGL) : glisser pour tourner, molette pour la distance, chaque valeur se tape aussi au clavier et ↺ la ramène à celle enregistrée. « Rendu Roblox » montre l'image que Roblox a vraiment produite, affichée dès qu'elle est prête après Enregistrer. Réinitialiser remet le cadrage de Roblox. Aperçu : `tools/preview/avatar.html` (`?m3d=` pour un vrai modèle).
- **Onglet Value changes** (menu du compte, ou « Values » dans le sélecteur Profils | Deals…) : les dernières révisions de values, Rolimon's d'office et RoUtility d'un clic, rangées par jour. Filtres Hausses / Baisses / À moi, recherche par nom, initiales ou id. Tes objets sont marqués « à toi » avec ce que la révision te fait gagner ou perdre. Aucun appel de plus à Rolimon's : RoNote compare chaque nouvelle table à la précédente (≥ 3 %, sur 7 jours). Pour RoUtility, il faut avoir autorisé routility.io dans les réglages.
- **Menu du compte plus clair** : les vues (Journal, Profils, Deals, Value changes, Trade ads, Pile ou face) en tuiles, trois par ligne ; anonyme, pause, Premium et profil Roblox en lignes dessous.

## v2.18.15 : jeux rapides et values plus fraîches

- **Compteurs du jour (accueil)** : « Reçus aujourd'hui » et « Conclus aujourd'hui » oubliaient des trades. Le popup ne recevait que les 100 derniers événements du journal (trades filtrés et réévaluations compris), et le journal lui-même coupait à sa taille (100 à 1 000). Les événements du jour (de minuit à minuit, heure locale) ne sont plus jamais coupés. Et la liste « Completed » de Roblox, triée par date de création, est lue sur 100 trades au lieu de 25 : un vieux trade conclu aujourd'hui n'y échappe plus.
- **Values plus fraîches** : la table Rolimon's est relue toutes les 5 min au lieu de 15. Les trades se recalculent et les alertes de réévaluation partent plus tôt.
- **En-tête** : « 2.7k cotes · il y a 6 min » devient « Values il y a 6 min » (l'heure du dernier relevé des values Rolimon's) ; le nombre d'objets cotés est dans l'infobulle.
- **Jeux rapides (pied du popup)** : trois emplacements pour lancer un jeu en un clic. « + » ajoute le jeu de l'onglet ouvert s'il est sur une page de jeu Roblox, sinon demande un lien ou un ID ; × retire.

## v2.18.14 : contre-offres sans objet en hold

- **Envoyer un trade (Profils, Deals)** : l'éditeur demande d'abord à Roblox si le joueur accepte les trades (`can-trade-with`). S'il les refuse (ses réglages, compte limité) ou si ton compte ne peut pas échanger, c'est dit tout de suite et le bouton passe à « Trade impossible », au lieu de laisser composer un trade qui échouera.
- **Aperçu d'un trade (clic sur une carte)** : les objets s'affichent en tuiles, comme dans l'éditeur (vignette, série, value, RAP), quatre par ligne ; les Robux ont leur tuile, le côté reçu est teinté de vert et une flèche sépare les deux côtés.
- **Contre-offre : objets en hold**. Quand plusieurs exemplaires d'un objet sont dans l'inventaire, RoNote reprenait le **premier** rendu par Roblox (`tradableItems`, trié du plus récent au plus ancien) : c'est justement celui qui vient d'arriver par un trade, donc le plus souvent en **hold**. Roblox refusait alors la contre-offre entière avec « One or more items in the trade are invalid », sans dire lequel — alors que le même trade composé sur le site passait. Désormais l'éditeur choisit un exemplaire échangeable (à série égale d'abord), et si tous sont en hold l'objet est marqué dans l'éditeur et l'envoi est bloqué avec le vrai motif.

## v2.18.13 : écran de counter plus fluide

- **Page de composition (counter, envoi)** : le diagnostic ne s'écrit plus toutes les 4 s (des centaines de mesures forcées et une écriture de stockage à chaque fois), la mise à jour ne repart plus toutes les 2 s sans raison, la frontière sous le bandeau n'est remesurée que si le bandeau ou ses voisins changent, et un item sans value est redemandé de plus en plus rarement (jusqu'à 10 min). Mesuré sur la capture de la vraie page : 756 → 30 mises en page forcées en 8 s au repos.

## v2.18.12 : pages Roblox plus légères

- **Chargement des pages** : le chat rhabillé poussait la page avec une règle CSS `body:has(…)`, qui faisait recalculer le style de toute la page à chaque changement du DOM (des milliers pendant le chargement d'une page Roblox). Un attribut sur `<html>`, mis à jour par le script quand le chat s'ouvre, se replie ou s'élargit, le remplace : même rendu, pages fluides.

## v2.18.11 : RoOp refait

- **Chat RoOp** : le panneau passe de 300 à 420 px quand RoOp est ouvert. Un accueil range les commandes en tuiles par thème (prix des items, joueurs et trades, autres) avec les dernières recherches ; chaque commande s'ouvre en formulaire (un champ par paramètre, sa description en exemple, les obligatoires marqués), RoNote compose « nom:valeur » lui-même. La barre du bas propose les commandes dès « / » (flèches, Entrée, Tab) ; taper toute la commande marche toujours. Chaque réponse garde sa question, en clair (« /fair Dominus Empyreus · 45k »), avec ↻ pour la relancer ; une commande mal remplie rouvre son formulaire.
- Aperçu : `tools/preview/chat.html` (faux RoOp, `?lang=fr`).

## v2.18.10 : RoUtility sur tous les trades

- **Values RoUtility** (mode « les deux ») : l'écart RoUtility s'affiche sur tous les trades, comme avant la 2.18.4. RoUtility ne cote qu'environ 700 objets (les gros) : sur un trade de petits objets, aucun n'était coté et la ligne disparaissait. Un objet que RoUtility ne cote pas compte à sa value Rolimon's.

## v2.18.9 : RoUtility de retour, plus compact

- **Values RoUtility** : l'écart RoUtility revient sur les trades terminés (et partout) dès que RoUtility cote un objet du trade, même au prix de Rolimon's (la 2.18.4 le cachait alors). Les fiches déjà calculées sont refaites.
- **Plus compact** : sur la page d'un trade, la value RoUtility se met sur la ligne de celle de Rolimon's, sous chaque objet (à la ligne seulement s'il manque la place), et les totaux tiennent en une ligne « Values : Rolimon's · RoUtility ». Dans le popup, RoUtility n'apparaît plus qu'une fois par trade (l'écart), plus dans les totaux de chaque côté.

## v2.18.8 : Trade ads, un seul endroit

- **Trade ads** : le choix Arrêté / Ici / Sur le serveur est aussi en haut de la vue serveur (Ici reprend la main, Arrêté reprend puis coupe), il n'y a plus de bouton « Reprendre ici » à part. Les réglages passent derrière une petite roue en haut de l'onglet : les sites en puces, le rythme et la durée sur le serveur, en trois lignes.

## v2.18.7 : Aléatoire en une tuile

- **Trade ads** : en mode Aléatoire, le côté « Tu offres » montre une grande tuile (4 items tirés à chaque envoi, parmi combien d'items) au lieu des items du dernier tirage, qui changent de toute façon. Les annonces partent toujours avec de vrais items.

## v2.18.6 : Trade ads refaits

- **Trade ads** : un seul choix d'envoi en haut (Arrêté, Ici, Sur le serveur) remplace l'interrupteur et la carte « Pendant que tu dors » ; l'en-tête montre le prochain envoi de chaque site avec sa barre et son compteur du jour ; l'éditeur de l'annonce et les réglages (sites, rythme, durée sur le serveur) se replient et restent ouverts d'un clic à l'autre ; une lune marque dans le journal ce que le serveur a publié.
- **Rythme malin** : RoUtility toutes les 24 min. Sa limite est de 60 annonces par 24 h : à une toutes les 15 min, tout bloquait 9 h par jour.

## v2.18.5 : Trade ads sur le serveur, accessoires empilés

- **Trade ads sur le serveur** : l'annonce part dès « Continuer sur le serveur » (le bouton montre le chargement, un seul clic compte). Pendant le relais, l'onglet devient une vue à part en lecture seule : prochain envoi par site avec sa barre, compteur du jour sur la limite, annonce en ligne, journal ; seul « Reprendre ici » rend la main. Le serveur relit l'inventaire chaque heure (plus d'items déjà tradés dans les tirages). Mode malin : Rolimon's toutes les 26 min 11 s, les 55 annonces du jour.

- **Chat de Roblox** : le panneau Chat s'ouvre en bas à droite (560 px au plus, la page se pousse, rien n’est recouvert ; replié, une pastille discrète en bas du bord, et les conversations repliées s'empilent au-dessus avec la photo du joueur), RoOp a sa photo de profil Discord, plus sobre et plus léger : rangées compactes, la présence en anneau autour de l'avatar (plus rien ne se chevauche), textes coupés proprement, rangées hors écran jamais dessinées.
- **RoOp dans le chat (premium)** : le bot de trade de Neuronal est épinglé en tête du chat. On lui tape les mêmes commandes que sur Discord (`/value`, `/fair`, `/inventory`, `/compare`, `/trades`, `/partners`, `/help`…) et il répond avec les mêmes cartes. Contact local : rien ne part vers Roblox. Taper `/value pseudo` dans la recherche d'amis l'ouvre aussi.
- **Éditeur d'avatar** : les accessoires s'empilent directement dans l'éditeur de Roblox (jusqu'à 10 au lieu de 3 chapeaux et 1 par type). Le panneau RoNote sous l'avatar est retiré.

## v2.18.4 : Proof sans Robux

- **Proof** : « Cacher les Robux » montre le trade comme s'il n'en avait pas : ligne Robux cachée, totaux et values sans Robux, texte du proof sans Robux.

## v2.18.3 : Projected check dans RoNote, best price

- **Projected (Elite)** : survoler le badge projected d'une page de trade, ou cliquer pour l'épingler, ouvre une carte avec le même conseil que `/projected check` sur Discord : combien donner en RAP (Fair), où commencer (Lowball), ne jamais dépasser (Max), et une jauge de ce qu'il vaut face au RAP affiché. Les chiffres viennent de Neuronal ; sans réponse, RoNote refait le même calcul sur l'historique Rolimon's : la base est le RAP d'avant le pump, les ventes d'après pump disent où l'item retombe.
- **Fiche d'un item** (popup) : le grand chiffre est le prix d'une pièce (le total de tes copies passe dessous) ; la carte projected donne ce même conseil pour Elite ; une tuile Best price donne le prix le plus bas en vente et son écart, et déplie les 5 revendeurs les moins chers.
- **Best price** : lu par la route actuelle de Roblox (l'ancienne ne répond plus).

## v2.18.1 : Clés d'essai et premium

- **Clés d'essai** : le staff Neuronal peut offrir des clés d'essai Insider ou Elite (de 3 heures à 3 jours) ; elles s'utilisent dans Réglages › Neuronal et Premium, et l'accès se ferme tout seul à la fin.
- **Premium** : la Watchlist au-delà de 3 items, les Deals Rolimon's en direct, le profit sur Rolimon's et le proof en lot demandent Insider ou Elite.

## v2.18.0 : Watchlist, Deals Rolimon's et synchro

- **Éditeur d'avatar** : sous l'avatar, ce que tu portes, tes accessoires à porter sans la limite de 3 par type (jusqu'à 10) et tes tenues RoNote.
- **Bouton Proof** : sous un trade terminé, un bouton « Proof » au style de Decline ouvre le panneau de proof.
- **Watchlist** : ajoute les items que tu veux avec un prix cible : RoNote te prévient dès que quelqu'un en vend un moins cher.
- **Deals de Rolimon's** : une nouvelle vue reprend rolimons.com/deals en direct : les items vendus sous leur RAP ou leur value.
- **Mon profit sur Rolimon's** : sur ta page joueur Rolimon's, sous chaque item : ce que tu y as gagné ou perdu depuis que tu l'as.
- **My items** : totaux en haut (revente, profit possible), recherche, tri par prix ou value, et les items que personne ne vend, prêts à mettre en vente.
- **Synchroniser mes appareils** : réglages, joueurs suivis et Watchlist partagés entre tes PC ; un trade notifié sur l'un ne sonne pas sur l'autre.
- **Composer un trade dans RoNote** : le bouton Trade des Profils et des Deals ouvre l'éditeur de RoNote : les deux inventaires, l'écart en direct, l'envoi en deux clics (ou Ctrl+Entrée).
- **Envoyés, tout de suite** : un trade envoyé, depuis RoNote ou depuis Roblox, apparaît aussitôt dans Envoyés, avec un bandeau « Trade envoyé · Voir ».
- **Vérification en deux étapes** : quand Roblox demande ton code (contre-offre, Accepter, envoi), tu le tapes dans RoNote et le trade part tout seul.
- **Réglages réorganisés** : le menu est rangé par familles (Alertes, Trading, Affichage, Compte), avec une section « Sur roblox.com » pour tout ce que RoNote ajoute au site.
- **Recherche de joueur** : le pseudo exact d'un joueur tapé dans la recherche Roblox apparaît en tête, avec présence, value, RAP, rang et vos trades, puis Profil, Trade et Rolimon's en un clic.
- **Bouton Jouer** : un bouton Jouer dans le coin de chaque jeu sur roblox.com lance le jeu sans ouvrir sa page.
- **Menu des amis** : un menu ⋯ sur chaque ami : trade, Rolimon's, favori, copier le pseudo, retirer ou bloquer (avec confirmation).
- **Comptes de stockage** : dans Profils, les comptes de stockage portent un badge, et un filtre permet de les exclure.
- **Page d'accueil** : À l'installation, une page d'accueil montre en vidéo comment épingler RoNote.
- **roblox.com plus fluide** : RoNote ne surveille plus les pages qui ne le concernent pas (jeux, avatar, accueil).

## v2.17.32 : Relais sans limite

- « Continuer sur le serveur » tourne par défaut sans limite : jusqu'à ce que tu reprennes ici ou que le site te déconnecte.

## v2.17.31 : Trade ads pendant que tu dors

- « Continuer sur le serveur » : le serveur Neuronal publie ton annonce avec les mêmes règles pendant que ton PC est éteint (4 à 24 h).
- « Reprendre ici » récupère le journal et les derniers tirages ; tes sessions Rolimon's et RoUtility sont effacées du serveur.

## v2.17.30 : Trade ads : demande aléatoire, RoUtility réparé

- Demande aléatoire : des items tirés au hasard qui valent ce que tu offres, plus l'overpay choisi (0 à 50 %), nouveaux à chaque envoi.
- RoUtility publie de nouveau après la mise à jour du site, et sa limite du jour est respectée.
- Après une mise à jour de RoNote : l'auto-post repart tout seul, les onglets Roblox en arrière-plan se rechargent, l'onglet ouvert propose « Recharger ».
- Liste « Mes items » plus rapide sur les gros inventaires.

## v2.17.29 : Popup plus vivant

- Micro-animations : icônes qui réagissent au survol, boutons qui s'enfoncent, cartes qui se soulèvent, Profils et Deals qui entrent en cascade.
- Focus clavier visible partout ; tout se coupe si le système demande moins d'animations.

## v2.17.28 : Nouvelles icônes

- Toutes les icônes de l'extension viennent maintenant de Lucide : plus fines et plus cohérentes.

## v2.17.27 : Filtres réparés

- Filtres : une case vide ne recouvre plus « Les deux / Possède / Cherche ».
- L'onglet Deals a le style des autres onglets ; la value d'inventaire est une pastille « Inv. ».

## v2.17.26 : Deals plus faciles à trouver

- Un onglet « Deals » bien visible dans la barre, à la place de la petite icône.
- Filtres dépliés rangés : un panneau, une section par ligne avec son titre, plus rien de coupé.

## v2.17.25 : Profils et Deals plus clairs

- Cartes Profils et Deals refaites : nom lisible, value de l'inventaire, « Tu donnes / Tu reçois », logo Rolimon's.
- Remplissage auto : une case dans les filtres décide si le bouton Trade remplit le trade.
- Les objets récents ne s'affichent plus que quand on compose un trade ou un counter.

## v2.17.24 : Badge Verified de Rolimon's

- Profils : « Non vérifié » sur les joueurs qui n'ont pas le badge Verified sur leur profil Rolimon's.

## v2.17.23 : Items surveillés : Discord + RoNote

- Le filtre par items de Profils est ton filtre « RoNote » de Profile discovery sur Discord : la même liste ici et là-bas, et tu reçois les DM quand un joueur correspond.

## v2.17.22 : Popup plus léger

- Le popup s'ouvre plus vite : pile ou face, trade ads, le partage d'image et la contre-offre ne se chargent qu'au moment où tu les ouvres.

## v2.17.21 : Déjà tradé avec lui

- Profils et Deals : une pastille « Tradé ×n » (ou « Contacté ×n ») sur les joueurs que tu connais déjà, avec ton bilan au survol.

## v2.17.20 : Préparer le trade

- Deals et Profils : le bouton d'envoi ouvre la page d'échange avec les items déjà ajoutés des deux côtés (ce que tu donnes, ce que tu reçois).
- L'envoi rapide apparaît aussi sur l'écran de counter d'un trade reçu (/trades/…/counter).

## v2.17.19 : Filtrer par items

- Profils, Deals et Robux : choisis un ou plusieurs items (suggestions du catalogue avec vignette et value) et le côté où ils doivent être (tu reçois / tu donnes, possède / cherche).
- Les items choisis restent visibles en puces sous la barre, même filtres repliés ; un clic les retire.

## v2.17.18 : Cartes plus compactes

- Cartes de trades plus compactes : l'écart en valeur et en % dans la pastille d'en-tête, une ligne d'objets, les étiquettes sur une ligne. Le détail complet reste dans le zoom.
- Profils et Deals : filtres repliés derrière un bouton « Filtres » (avec le nombre de filtres actifs), fiches d'une ligne d'en-tête avec les actions en petits boutons, vignettes plus petites.

## v2.17.17 : Envoi rapide

- Plusieurs copies : chaque clic en ajoute une de plus, un clic droit en retire une ; un compteur vert dit combien sont dans ton offre.
- Plus rapide : des clics rapides s'enchaînent sans relancer la recherche.
- Aussi quand tu contres un trade : la ligne de tes objets récents apparaît sur l'écran de counter, et le counter envoyé rejoint la liste.
- Les vignettes portent un mini badge Projected (à la couleur de tes réglages) et une marque pour un objet rare ; nom, value et nombre de fois s'affichent dans la ligne au survol.
- Un objet déjà dans ton offre est coché et atténué ; un second clic le retire.
- La liste reprend aussi tes trades déjà envoyés (en cours, refusés, expirés), pas seulement ceux envoyés depuis l'activation.
- Un clic ajoute l'objet même s'il n'est pas sur la page affichée de ton inventaire : RoNote le cherche pour toi.
- Insider et Elite : sous « Trade with … », une ligne discrète avec tes objets récents (ceux que tu as mis de ton côté dans tes derniers envois) ; un clic les remet dans ton offre. Désactivé par défaut (Réglages › Page d'un trade).

## v2.17.10 : Courbe, derniers trades et réglages du profil

- Profil Roblox : la courbe Rolimon's de la value et du RAP (30 j, 90 j, 1 an, tout), survol pour lire un relevé.
- Insider et Elite : les derniers trades prouvés du joueur, vus par Neuronal, sur sa carte.
- Réglages › Profil d'un joueur : en-tête, panneau, courbe et trades s'activent un par un.

## v2.17.9 : Dernière connexion sous le pseudo

- Profil Roblox : dernière connexion (pastille verte, orange ou grise) et âge du compte sous le @pseudo.

## v2.17.8 : Value et rang dans l’en-tête du profil

- Profil Roblox : le badge d'abonné, la value, le RAP, le rang Rolimon's et le Discord s'affichent à droite de « Friends · Followers », dans l'espace libre.

## v2.17.7 : Carte plus nette, boutique complète

- Carte du profil sur fond sombre, lisible partout ; le rang d'abonné n'est plus qu'un liseré et un badge.
- Onglet Store : toute la boutique du joueur (et plus seulement 6 articles), page par page, avec un lien vers le catalogue Roblox.

## v2.17.6 : Ton Discord sur ton profil, panneau refait

- Connecté à RoNote premium : ton Discord et ton rang apparaissent sur ton propre profil Roblox, tout de suite.
- Panneau du profil refait : photo cerclée aux couleurs du rang, value et RAP, onglets avec le nombre d'objets, tuiles en cartes.

## v2.17.5 : Le profil Roblox rangé dans un panneau

- Tenue, Store, Jeux et Collections passent dans un panneau à onglets, ouvert d'un clic sur l'avatar ou un raccourci de la carte ; Amis, Favoris, Communautés et Badges restent sur la page. ← → changent d'onglet, Échap ferme.
- Logo RoNote encore plus grand.

## v2.17.3 : La tenue dans un panneau

- Profil Roblox : « Currently Wearing » quitte la page et s'ouvre dans un panneau à droite quand tu cliques sur l'avatar (ou « Sa tenue »). Échap ferme.
- Logo RoNote plus grand sur la carte.

## v2.17.2 : Le rang Neuronal et plus d’infos sur les profils

- Les abonnés Neuronal ont leur badge (Elite, Insider, Tracker) et une carte aux couleurs de leur rang, comme sur le site.
- Âge du compte (alerte si moins de 30 jours), dernière connexion et tes trades avec ce joueur, gain net compris.
- Inventaire déplié : une recherche pour retrouver un objet.

## v2.17.1 : La carte RoNote sur les profils Roblox

- Sur le profil Roblox d'un joueur : sa value, son RAP, son rang Rolimon's et un aperçu de ses limiteds les plus chers, dépliable.
- RoNote premium : montre ton Discord sur ton profil Roblox aux autres utilisateurs de RoNote (Réglages › Premium).

## v2.17.0 : trade ads automatiques et nouveau logo

- **Nouveau logo et nouveau nom** : un grimoire aux deux flèches de RoNote, et « RoNote: Trade Alerts &
  Values for Roblox ». La barre d'outils garde les deux flèches, lisibles en petit.
- **Trade ads automatiques, la page refaite** : l'état en grand avec son interrupteur, quatre chiffres
  (offert, demandé, publiées aujourd'hui, dernière), l'annonce juste dessous. Les interrupteurs tiennent
  du premier coup (un site coché revenait décoché et bloquait l'interrupteur principal).
- **Smart Upgrade** remplace Upgrade : tes trois plus gros items, chacun au moins le quart du premier.
  Aucun modèle ne propose plus d'œuf ni d'item à moins de 5 % de ton plus gros.
- **Deals** : recherche d'items (nom, initiales ou id) et période au choix, de 5 min à 3 h.
- **Contre-offre** : triangle projected et numéros de série dans les deux grilles, recherche par #série.
- La fiche d'un objet projected n'affiche plus un triangle géant.
- Avec aussi tout ce qui était prévu en 2.16.13 (demande bien à sa place, visages et bundles) et ce qui suit.

- **Trade ads automatiques** (fondations, menu du compte) : compose une annonce (jusqu'à 4 items de ton
  inventaire, jusqu'à 4 items ou tags demandés), choisis l'intervalle et les sites, et RoNote la publie
  tout seul sur Rolimon's et RoUtility avec la session que tu y as ouverte, jamais plus d'une fois toutes
  les 15 min par site. Aucun mot de passe. État de connexion par site, « Publier maintenant », journal des
  derniers envois.
- **Trade Flex refait** (le trophée d'un trade terminé) : une fenêtre en deux colonnes, l'aperçu en grand et
  les réglages à côté. Deux formats : la carte **complète** ou une carte **compacte** (1200 × 640, une ligne
  par objet). Cinq fonds (Nuit, Violet, Émeraude, Coucher de soleil, Carbone) ou ton image, qu'on peut
  assombrir **et flouter**. On choisit ce qui s'affiche (montant de chaque objet, comparateur RAP / Value,
  Robux, date) et on écrit sa **légende** sous WIN / LOSS. Tout est retenu d'une fois sur l'autre, ton image
  comprise (elle reste sur l'ordinateur). Télécharger, Copier, et **Partager** quand le système le permet ;
  Ctrl+S télécharge, Ctrl+C copie, Échap ferme.
- **Panneau proof refait** : plus sobre et plus clair, en deux cartes (« Masquer la liste », « Le proof ») et
  une barre d'actions toujours visible en bas. Nouveau masque **Flou** à côté de Points / Rien / Image,
  flou des numéros de série en un interrupteur, zone de capture au choix (le trade seul, ou avec la liste ;
  retenue d'une fois sur l'autre). Pour tout le monde : **Télécharger l'image** (la capture recadrée, en PNG,
  rien ne part) et **Copier le texte** ; l'envoi en MP reste réservé aux Elite. Au clavier : Échap ferme,
  Ctrl+Entrée envoie. Le flou est aussi proposé dans Réglages › Apparence › Mode proof.
- **Demande au dixième** : la note n'est plus un entier mais une note comme « 3,7/5 », et la dernière
  barre se remplit en partie. Le rang Neuronal donne une note continue (plus de paliers) ; pour un objet
  qui a une demande Rolimon's, il l'affine d'un demi-point au plus (« High » va de 3,5 à 4,5).
- **Mode proof** (trades terminés) : un bouclier vert à côté de Trade Flex cache les autres trades de la
  liste de gauche (pseudo, avatar, date, gains) ; seul le trade ouvert reste visible, pour une capture.
  Réglages › Apparence › Mode proof : des points, rien, ou ta propre image à la place ; sur les autres
  trades seulement ou sur toute la liste.
- **Demande** : la ligne « Demande » ne se double plus sous les totaux après un changement de trade.
- **Contre-offre** : les inventaires viennent maintenant de la liste « objets échangeables » de Roblox (v2,
  celle de son propre éditeur de trade) : les visages ne passent plus « plus dans l'inventaire » à tort,
  les limiteds UGC et chaque doublon apparaissent (avant, Verdant Crown ×5 ou Quadri-Skull ×8 manquaient),
  et la contre-offre part par l'API v2, qui sait envoyer les visages.
- **Partager un proof** (Elite Neuronal) : sur un trade terminé, le bouclier du mode proof ouvre un
  panneau à droite (la liste de gauche se cache). Les cinq lignes que Rolimons demande (Item(s), Values,
  Sender, Receiver, Date) sont pré-remplies, objets en acronymes, et modifiables ; *Envoyer dans mes MP*
  capture le trade (et au choix la liste) et RoOp Tracker t'envoie le tout en MP Discord, prêt pour
  #proofs. La capture : « Autoriser les captures » une fois (permission facultative, acceptée dans la
  fenêtre de Chrome), sinon un clic sur l'icône de RoNote, sinon le partage d'onglet de Chrome. Les
  réglages du mode proof (points, rien, ton image, portée) sont aussi dans le panneau.

## v2.16.13 : demande bien à sa place

- **Demande** : la ligne sous la value ne passe plus sous « Total Value » quand elle ne déborde que
  de quelques pixels : RoNote regarde ses quatre coins et fait exactement la place qui manque.
- **Nom de l'objet sur une ligne** (« XXL Basketball… », le nom entier au survol) quand la demande
  est affichée : la ligne gagnée accueille la demande sous la value, sans rien pousser.
- **Visages et bundles** : leur demande Neuronal est trouvée (elle affichait « aucun trade en 30 jours »).

## v2.16.12 : demande mieux placée

- **Demande** : de nouveau sur sa propre ligne sous la value ; si la carte de Roblox est trop basse,
  RoNote lui fait la place au lieu de la laisser passer sous les totaux. Icône par défaut : les barres
  façon signal (les autres restent au choix). La table Neuronal est revalidée à chaque lecture : un
  changement côté serveur (objets dès 400, comme Kuddle E. Koala ou Ultimate Victory) se voit tout de suite.
- **Mode anonyme** : le pseudo et le portrait du menu de gauche de Roblox sont masqués aussi.

## v2.16.11 : demande des objets

- **Demande des objets** (page de trade) : une note sur 5 sur la ligne de la value Rolimon's de chaque
  objet. C'est la demande publiée par Rolimon's (Terrible = 1 … Amazing = 5) ; pour un objet sans
  demande Rolimon's, avec les Fiches Neuronal, son rang dans le classement Neuronal des objets les plus
  tradés sur 30 jours. N/A pour les projected et les eggs à 200-300. Sous chaque total, la demande
  moyenne du côté, pondérée par la value. L'infobulle dit d'où vient la note.
- **Icône de la demande** (Réglages › Apparence) : flamme, étoile, éclair, losange, cœur, courbe,
  point ou aucune, ou ta propre image.
- **Mode anonyme sur roblox.com** : ton pseudo et ton solde de Robux de la barre du haut sont masqués aussi.

## v2.16.10 : visages et bundles

- **Visages et bundles** : leur image s'affiche dans Deals, Profils et les cartes Neuronal (deux
  lettres à la place jusqu'ici), et leur lien Rolimon's mène à leur page `/bundle/` (fiche d'objet,
  page de l'objet sur Roblox, pastilles de la page de trade).

## v2.16.9 : message d'erreur de connexion

- Premium : une connexion non confirmée (Discord ou Roblox) le dit sans accuser Discord à tort.
  Côté Neuronal, « Se connecter avec Roblox » n'expire plus après « Confirm and Give Access ».

## v2.16.8 : se connecter avec Roblox

- **Se connecter avec Roblox** (Réglages › Premium) : pour vérifier ton compte
  Roblox, la page d'autorisation officielle de Roblox (OAuth 2.0, identifiant et
  pseudo seulement) remplace le code à coller dans la description. Le code reste
  en secours tant que l'application RoNote n'est pas publiée par Roblox.
- Si Roblox confirme un autre compte que celui suivi par RoNote, rien n'est lié.

## v2.16.7 : RoNote premium

- **Premium** (nouveau, Réglages › Premium) : les Fiches Neuronal, les Profils
  et les Deals sont réservés aux abonnés du Discord Neuronal. Tout le reste de
  RoNote reste gratuit.
- **Connecter Discord** en un clic (page de connexion de Discord, portée
  `identify` seulement), ou **J'ai une clé** : la clé reçue en DM à
  l'abonnement, ou avec `/key` sur le Discord.
- Le compte Roblox est **vérifié** : un code de quatre mots à coller dans la
  description du profil, relu par Neuronal sur la page publique. Un compte
  Roblox par abonnement, changeable tous les 7 jours.
- Le verrou est sur le serveur : sans jeton signé par Neuronal, rien n'est
  rendu, et l'abonnement est revérifié à chaque appel. Le jeton (24 h) se
  renouvelle tout seul.
- Dans le popup, une fonction verrouillée dit pourquoi (pas connecté,
  abonnement terminé, compte Roblox à vérifier) avec Débloquer et S'abonner ;
  « Premium » dans le menu du compte.
- Nouvelle permission `identity` (seulement pour Connecter Discord), politique
  de confidentialité mise à jour. La contribution au réseau reste un choix à part.

## v2.16.6 : contre-offre fiable

- **Contre-offre** : un objet n'est plus annoncé « plus dans l'inventaire » à
  tort. Un objet que l'inventaire chargé ne montre pas (bundle, inventaire de
  plus de 500 objets, page perdue sur une limite de débit) est vérifié auprès
  de Roblox ; sans réponse, il reste dans le trade et Roblox tranche à l'envoi.
- Affichage : série de chaque exemplaire, objet non vérifié signalé, Robux
  inclus dans le total, chargement en squelette et bouton Recharger.
- Plus rapide : les inventaires restent une minute en cache, mon inventaire et
  celui du partenaire se chargent en parallèle avec les réglages.

## v2.16.5 : Découvrir, Profils et Deals

- **Deals** (nouveau) : le Deal Sniper de Neuronal dans le popup. Les trade ads
  des 15 dernières minutes notées sur 100 (paliers S, A, B), ce qu'on donne et
  ce qu'on reçoit en vignettes, le gain et les raisons. Une seconde liste,
  **Robux**, montre les joueurs qui vendent contre des Robux, avec le RAP et le
  prix le plus bas du catalogue Roblox. Filtres palier et taille à plusieurs,
  tri meilleurs ou récents, relu chaque minute.
- **Profils** : plusieurs paliers à la fois, et les nouveaux profils entrent en
  haut de la liste en direct.
- **Découvrir** : Profils et Deals sous une seule icône (radar), avec un
  sélecteur en tête ; le **Journal** passe dans le menu du compte (et reste
  accessible par « Tout le journal » sur l'accueil).
- **Pages de trade** : un petit lien Rolimon's au bout de la pastille de value
  de chaque objet, et un bouton **Send again** à côté de Decline qui ouvre un
  nouveau trade avec le même joueur.
- **Moins de données** : une liste inchangée revient en 304 vide, et les grandes
  listes ne sont plus réécrites dans le stockage du navigateur à chaque lecture.

## v2.16.4 : textes plus propres

- Les tirets cadratins disparaissent des textes de l'extension : phrases
  ponctuées avec « : » ou « , », et les cases vides affichent « N/A ».

## v2.16.3 : Profils plus rapides, filtres par liste et par value

- **Profils** : choix de la liste, *Les deux* (mêlées, les plus récentes d'abord),
  *Classique* ou *Neuronal*, et un filtre **Inventaire** (10k+, 50k+, 100k+,
  500k+, 1M+) en plus du palier. Le nombre de profils trouvés s'affiche.
- **Plus rapide** : chaque liste est lue une seule fois (gardée 2 min), les
  filtres trient dans le popup sans rien redemander, et les fiches s'affichent
  par paquets de 15 à mesure qu'on descend.
- Fiches retravaillées : avatar entouré de la couleur du palier, value de
  l'inventaire en haut à droite, la carte du trade ou l'annonce, puis les actions.
  Chargement en silhouettes animées.

## v2.16.2 : Profils comme sur Discord, trades Neuronal en cartes

- **Profils** : chaque fiche montre ce que montre Discord, le trade qui a révélé
  le joueur (Neuronal) ou son annonce *Propose / Cherche* (classique), avec les
  vignettes et les values, son avatar, et un bouton **Envoyer un trade**
  (plus Roblox et Rolimon's). En-tête compact et collant, paliers sur une ligne.
- **Fiches Neuronal** (joueur et objet) : les derniers trades sont dessinés comme
  sur neuronal.live, les deux côtés en vignettes avec leurs totaux et les Robux.
  Un clic sur un objet ouvre sa page Rolimon's.
- **Objets sans value Rolimon's** : la case Value affiche «, » au lieu du RAP,
  et la fiche, les lignes de trade et le portefeuille disent que le chiffre est
  un RAP.
- Barre d'onglets resserrée : elle ne déborde plus avec l'onglet Profils.

## v2.16.1 : Profils

- **Onglet Profils** (l'icône à droite de Journal, ou menu du compte › Profils) : le Profile discovery de Neuronal
  dans le popup. Deux listes, *Classique* (les joueurs repérés par leurs annonces
  Rolimon's) et *Neuronal* (les joueurs vus en train de trader), avec un filtre
  par palier : ghost, rookie, novice, beginner… Les utilisateurs RoNote portent
  l'étiquette « RoNote user ». Lu sur neuronal.live (`GET /ext/v1/profiles`),
  seulement si les Fiches Neuronal sont actives ; seuls la liste et le palier
  choisis sont envoyés, gardés 2 min.

## v2.16.0 : l'interface Neuronal, le réseau, la barre latérale et les animations

**Une nouvelle interface par défaut dans le style du site Neuronal, la
contribution au réseau Neuronal, RoNote dans une barre sur le côté du
navigateur, et du mouvement qui dit quelque chose.**

- **Contribuer au réseau Neuronal** (Réglages › Valeurs, coupé par défaut, même
  permission que les fiches) : le compte apparaît sur la carte de neuronal.live
  avec le cadre RoNote, et ses trades terminés y sont envoyés tels que Roblox
  les a rendus : exemplaires exacts (userAssetId, série) et Robux de chaque
  côté. Seuls les trades dont le détail est déjà en cache partent : aucune
  requête de plus vers Roblox. Présence au plus toutes les 6 h, chaque trade une
  seule fois, pause de 6 h tant que le site n'a pas ouvert la route.
- **« Rejoindre la carte Neuronal ? »** : une carte en haut de l'accueil, à
  l'installation comme à la mise à jour (`neuronalAsked` manque chez les anciens
  utilisateurs), dit ce qui serait envoyé. « Contribuer » demande la permission
  et active la contribution et les fiches ; « Non merci » ne la montre plus.
  Rien n'est activé sans ce clic. Sur Firefox, qui ferme le popup sur la boîte
  de permission, le worker termine l'activation (`neuronalJoinAt`, 2 min).
- **Fiches Neuronal** : drapeau bleu « Utilise RoNote », Robux des trades du
  réseau, étiquette « RoNote » sur les trades confirmés par un utilisateur.
- Lien vers la future page `neuronal.live/ronote` dans les réglages.
- **La page `neuronal.live/ronote` reconnaît RoNote** : sur Chrome par
  `externally_connectable` (`ronote:hello` → version et état de la
  contribution, `ronote:open` → réglages Neuronal), limité à l'origine
  `https://neuronal.live`. Sur Firefox, un content script qui poste les mêmes
  informations à la page, enregistré seulement quand la permission
  `neuronal.live` est accordée (le déclarer dans le manifeste l'aurait rendue
  obligatoire à l'installation).
- **Interface Neuronal** (popup, barre latérale et réglages) : le style du site
  neuronal.live. Des gris neutres au lieu du bleu-nuit teinté, un seul bleu
  franc, des aplats (plus de dégradés ni de halos), la police Onest servie par
  l'extension, des titres en casse normale au lieu des petites capitales, des
  onglets soulignés, et une surface par carte : les tuiles de l'accueil, du
  portefeuille et de l'état des réglages sont regroupées, séparées d'un filet.
  L'ancien style reste là : Réglages › Apparence › **Interface › Classique**.
- **Barre latérale** : le bouton tout à droite de l'entête ouvre RoNote sur le
  côté du navigateur (side panel de Chrome, sidebar de Firefox), qui reste
  ouvert pendant la navigation. Le choix est retenu : l'icône de RoNote rouvre
  ensuite le même mode. Le même réglage existe dans Réglages › Général.
- **Micro-animations**, inspirées de Fluid Functionalism : une pastille glisse
  d'un bouton, d'un onglet ou d'une ligne à l'autre sous le pointeur ; la
  section lue a la sienne dans le menu des réglages ; les pressions et les
  interrupteurs rebondissent ; l'icône de la barre latérale bascule en fondu
  flou. Tout passe par des ressorts courts, sur transform et opacity. Avec le
  réglage système « moins d'animations », seuls les fondus restent.
- **Thème Neuronal sur Roblox**, nouveau thème par défaut : le bandeau des
  écarts, la colonne des listes et le badge « projected » prennent le vert, le
  rouge et l'ambre du site. Le thème **RoNote** garde les couleurs d'avant. Si
  tu n'avais jamais touché à ces couleurs, elles changent avec la mise à jour.
- **Fiches Neuronal** (Réglages › Valeurs, coupées par défaut) : la fiche d'un
  joueur dit s'il est dans la base Neuronal (repéré depuis quand, trades vus,
  partenaires, bilan, bot de trade ou compte terminé) avec ses cinq derniers
  trades prouvés, objets de chaque côté ; la fiche d'un objet du portefeuille
  montre ses trades dans le réseau et combien de joueurs suivis le détiennent.
  À l'activation, le navigateur demande l'accès à `neuronal.live` (permission
  optionnelle : aucune réapprobation à la mise à jour). Seul l'identifiant du
  joueur ou de l'objet ouvert est envoyé, sans cookie ; la route du site ne
  fait que lire. La politique de confidentialité le dit désormais.
- **Accepter et contre-offre** (trades reçus) : sur chaque carte et dans le détail,
  à côté de Refuser. Accepter se fait en deux clics, le second dans les 5 s :
  accepter transfère des objets et ne se défait pas. Le trade accepté est marqué
  vu (pas d'alerte de ton propre geste), mais un rejet ultérieur de Roblox reste
  signalé. Si Roblox exige une vérification en deux étapes, RoNote ne la
  contourne pas et ouvre le trade sur roblox.com. La politique de
  confidentialité et les README le disent.
- **Contre-offre dans le popup** : l'éditeur reprend le trade reçu (ce que tu
  donnes, ce que tu demandes) et montre les deux inventaires Roblox, exemplaire
  par exemplaire, cotés et illustrés. Un clic ajoute ou retire un objet (quatre
  par côté, les objets en hold grisés), des Robux s'ajoutent de chaque côté, et
  l'écart se recalcule à chaque geste avec les règles des cartes (base de cote,
  Robux reçus nets de taxe) : on simule avant d'envoyer. L'envoi se confirme en
  deux clics ; une vérification exigée par Roblox ouvre le trade sur roblox.com.
- **Cartes allégées** : le « Détail des objets » dépliable sous chaque carte (et
  son réglage) disparaît ; cliquer un objet ouvre sa fiche complète.
- **Entête du compte** : le logo et le nom de RoNote laissent la place à ton
  portrait, ton nom et ton @pseudo (le contour passe à l'ambre en pause). Un clic
  ouvre le menu du compte : les autres comptes déjà vus sur ce navigateur, le mode
  anonyme (H), la pause, pile ou face et ton profil Roblox. RoNote ne garde ni
  cookie ni jeton : la bascule se fait avec le sélecteur de comptes de roblox.com.
  L'entête ne garde que Vérifier, Réglages et Barre latérale ; pile ou face quitte
  la barre d'onglets pour le menu.
- **Changement de compte sans rafale de notifications** : l'identité du compte
  n'était redemandée que toutes les 15 min ; entre-temps, les trades du nouveau
  compte, comparés aux ids vus de l'ancien, passaient tous pour neufs. RoNote
  revérifie désormais l'identité avant de notifier quoi que ce soit, et une page
  roblox.com signale tout de suite le compte qui y est connecté. Le journal
  n'affiche que les entrées du compte suivi.
- **Trades rejetés par Roblox, en entier** : une ligne du journal (ou de la fiche
  d'un joueur) s'ouvre dans le popup avec les deux colonnes d'objets, le
  partenaire et l'issue : pour une erreur Roblox, ce qu'elle veut dire.
- **Le son dit si le trade est bon** (Réglages › Son, actif par défaut) : cinq
  notes, de très mauvais à très bon, pour un trade reçu ou conclu, aux mêmes
  seuils que le verdict. Un trade sans cote garde le son choisi.
- **Portefeuille** : quand le profil Rolimon's ne répond pas (page anti-robot),
  l'inventaire s'affiche quand même, value et RAP additionnés depuis le catalogue
  et marqués « estimé », au lieu d'un « Chargement » sans fin.
- **Discord Neuronal** : un bouton pour rejoindre le serveur (discord.gg/neuronal),
  le même que sur le site, au pied du popup et en haut des réglages.

## v2.15.1 : le Flex du portefeuille, et un vrai mode anonyme

**Le Flex du portefeuille refait, dans le style de Trade Flex, et un mode
anonyme qui ne laisse plus rien passer.**

- **Flex** (Portefeuille, à côté de l'œil) : une carte en paysage, dans le style
  de Trade Flex. Le **gain** en vedette (« GAIN SUR 1 MOIS », +52 370, ▲ +2,9 %),
  la value du compte à côté, le graphique Rolimon's et une barre RAP · Rang ·
  Objets. Plus d'objets sous la carte, et plus de choix Inventaire / Bilan : un
  bouton, une carte. Le bilan du mois reste dans le Journal.
- **Les chiffres de Rolimon's** : la carte prend la courbe publiée par
  Rolimon's, sur la période et avec les courbes choisies dans le Portefeuille.
- **Périodes comptées comme sur Rolimon's** : 1m part du même jour le mois
  précédent (24 août → 24 sept.), 3m / 6m / 1a en mois du calendrier, depuis le
  dernier point de la courbe. Avant, RoNote comptait 30 jours depuis
  maintenant, et la variation ne tombait pas sur celle du site.
- **Mode anonyme** (l'œil de l'entête, ou la touche H) : chaque montant devient
  un faux nombre fixe, flouté : il n'y a plus rien du vrai dans la page, pas
  même son nombre de chiffres. Rang, objectif et pseudo sont masqués aussi ; les
  pourcentages restent lisibles.
- **Carte Flex anonyme** : le % à la place du gain, UP / DOWN / FLAT, variations
  de la value et du RAP, sans un seul montant ni rang.

## v2.15.0 : Roblox à ton image

**RoNote va plus loin sur roblox.com et devient personnalisable.** Les écarts
s'affichent sur les listes de trades, la value apparaît sur la page d'un
limited, et l'apparence se règle d'un coup avec des thèmes, fond compris.

- **Listes de trades** (Reçus, Envoyés, Terminés) : l'écart de RAP et de Value
  de chaque trade à droite de sa ligne, sans l'ouvrir.
- **Page d'un limited** : une rangée « Value » sous « Best Price », avec la
  demande, la tendance et un lien direct vers sa fiche Rolimon's.
- **Ton image en fond de roblox.com**, avec un voile de la couleur de ton thème
  Roblox pour garder le texte lisible, et un flou au choix.
- **Thèmes** : RoNote, Minimal, Néon, Sunset, Océan et Casino règlent d'un coup
  le bandeau, les listes, le badge « projected » et le fond. Un thème s'exporte
  dans un fichier pour être partagé.
- **Flex mon inventaire** (Portefeuille) : une carte avec la value du compte, sa
  courbe et les six plus gros objets, à copier ou télécharger.
- **Bilan du mois** (Journal et Portefeuille) : value gagnée en trade, taux de
  victoire, meilleur trade et évolution du compte, sur une carte à partager.
- **Fonds des cartes Flex** : des images fournies (Néon, Sunset, Océan, Casino),
  des fonds animés (Aurore, Étoiles, Synthwave, Bokeh), ou ton image ou ton GIF.
  Une carte animée se télécharge en **GIF**.
- **La carte Flex suit le graphique** : même période (7 jours… depuis le début)
  et même courbe (Value, RAP ou collectibles) que le Portefeuille.
- **Objectif** (Portefeuille) : une value ou un objet à atteindre, avec ou sans
  date limite. Progression, rythme actuel, rythme nécessaire et date estimée.
- **Tes sons** pour les notifications : importe un MP3, WAV, OGG ou M4A et
  choisis-le pour n'importe quel type d'événement.
- **Pile ou face** (nouvel onglet du popup) : un jeton vert R$ ou orange T pour
  trancher un trade qui fait hésiter.
- **Repères** : un diamant sur les objets « rares » de Rolimon's, un chat doré
  sur l'exemplaire tiré par le Lucky Cat.
- **Réglages refaits** : moins de sections, une recherche (touche /), une
  section Apparence avec aperçus en direct, la sauvegarde des réglages dans un
  fichier, et les réglages sans effet grisés.
- **Plus fluide** : les scripts de trade ne travaillent plus sur les autres
  pages de Roblox (défilement, pages de jeux), et les cotes Rolimon's sont
  relues toutes les 15 minutes au lieu de 3 heures.

## v2.14.0 : les visages, Rolimon's est à jour

**Rolimon's compte enfin les visages correctement.** Depuis sa mise à jour de
septembre 2026, il les compte d'après les bundles réellement possédés : un
visage échangé ne traîne plus dans l'inventaire de son ancien propriétaire, un
visage reçu y apparaît. Vérifié sur des comptes réels : la valeur du profil est
exactement la somme des objets comptés, et chaque visage compté correspond à un
bundle possédé.

La correction que RoNote faisait depuis la v2.1 (valeur Rolimon's − visages
fantômes + visages absents) n'a donc plus lieu d'être. Elle aurait même pris le
simple retard de scan de Rolimon's, juste après un trade, pour une erreur de
comptage.

- **La valeur du compte est celle de Rolimon's**, telle quelle. Le panneau
  « Réconciliation des visages », la ligne « RoNote corrige de… » et le réglage
  « Corriger les visages passés en bundles » disparaissent.
- **Plus léger** : le portefeuille et la fiche joueur ne demandent plus la liste
  des bundles à Roblox (jusqu'à 8 pages). Deux appels à Rolimon's par
  rafraîchissement, aucun à Roblox.
- **Les visages restent reconnus** : Rolimon's les liste toujours sous leur ancien
  identifiant d'asset ; RoNote les rattache à leur bundle, pour la cote, la
  vignette et les alertes de réévaluation.
- **Fiche joueur** : la liste de ses bundles reste, l'onglet « Qu'il n'a plus » et
  la ligne de correction disparaissent.
- **Alertes de réévaluation** : elles ne dépendent plus que du suivi de la valeur
  du compte.
- Le « Quoi de neuf » des réglages et de l'accueil couvre de nouveau les
  dernières versions (il s'arrêtait à la v2.11.1).

**Trade Flex refait.** Carte rendue en 2× (nette une fois partagée), verdict
lumineux, écarts RAP et value côte à côte autour d'un rond ⇄, value étiquetée
sous chaque objet, badge sur les objets projected, date en pied de carte. La
fenêtre gagne des commandes segmentées (fond, résultat mis en avant), un vrai
bouton **Copier** (presse-papiers), et la carte tient entière à l'écran. Le bouton
n'apparaît plus que sur un **trade terminé** : on flexe un trade conclu, pas une
offre en attente ou tombée à l'eau. L'état se lit dans le titre des offres
(« Items you gave » contre « Items you will give »), l'onglet Terminés de l'URL
sert de repli.

**Pages de trade : les boutons ont une place fixe.** Roblox tronque le titre
« Trade with … @pseudo » avec « … » : les boutons #, Rolimon's et Trade Flex,
posés à la suite du pseudo, passaient dessous avec un nom long, et bougeaient à
chaque changement de trade. Ils sont maintenant calés au bord droit du titre,
leur place réservée une fois pour toutes : le « … » de Roblox coupe le nom avant
eux, et ils ne bougent plus. Le bouton Trade Flex (trade terminé seulement) se
place à gauche, sans décaler les deux autres, avec une icône dessinée à la place
de l'emoji. Tout est rendu tel quel en quittant la page.

**Pages de trade : fini le bandeau grisé jusqu'au rafraîchissement.** Quand la
première réponse arrivait incomplète (table des cotes en cours de chargement,
trade réaffiché par Roblox depuis son propre cache sans nouvelle requête), le
calcul n'était redemandé qu'une minute plus tard. Il l'est maintenant après
1,5 s, puis 3, 6, 12 et 25 s, et tout de suite au retour sur l'onglet.

**Pages de trade : chiffres groupés par milliers.** La cote Rolimon's sous chaque
objet, les totaux par offre et les cotes des inventaires s'affichent comme les
chiffres de Roblox : « 14 996 » en français, « 14,996 » en anglais, au lieu de
« 14996 ».

**Fini les « Extension context invalidated » en rafale.** Recharger ou mettre à
jour l'extension laisse l'ancienne copie de ses scripts tourner dans les onglets
Roblox ouverts, coupée de l'extension : chaque vérification (toutes les 2 s,
et à chaque changement de la page) levait une erreur. Cette copie orpheline le
détecte maintenant, retire tout ce qu'elle avait posé sur la page et s'arrête ;
les messages restés sans `.catch` dans `relay.js` et `scrape.js` sont couverts
aussi. Recharger l'onglet réinstalle la nouvelle version.

## v2.13.0 : Trade Flex personnalisable

- Carte inspirée des offres Roblox : grilles de vignettes, donné/reçu, totaux et comparateur central.
- Résultat WIN / LOSS / EVEN, pourcentage et bordure colorée selon le RAP ou la Value sélectionnée.
- Fonds Nuit, Violet ou image personnelle PNG/JPEG/WebP, avec réglage d'assombrissement. Import traité localement, conservé pendant la session de page.
- Export PNG et copie de l'image par clic droit conservés.

## v2.12.1 : Trade Flex

- Bouton trophée après le profil Rolimon’s : génère une image PNG du trade, copiable par clic droit ou téléchargeable.
- Deux colonnes donné/reçu, objets, totaux et écarts RAP / Value. Pseudos et serials omis de l'image.
- Miniatures affichées quand disponibles, avec un symbole de remplacement si leur chargement échoue.

## v2.12.0 : affichage des trades et confidentialité

- Refonte des bandeaux RAP / Value et harmonisation de l'affichage des valeurs sur les pages de trade.
- Valeurs Rolimon’s sous les objets et totaux par offre ; RAP utilisé pour les objets sans cote publiée.
- Raccourci vers le profil Rolimon’s du partenaire et bouton « # » pour flouter les serials.
- Gains RAP / Value séparés par des virgules pour les milliers.
- Liens vers l'historique des exemplaires identifiés par leur serial.

**Limite connue :** le clic sur les étoiles des objets sans serial ne retrouve pas encore systématiquement l'historique. Ce point reste en attente de correction.

## v2.11.1 : les limites de débit, et le refus qui ne partait pas

**Corrigé : le refus en deux clics depuis une carte pouvait ne jamais partir.**
L'état « armé » du bouton vivait dans la page seule : un rafraîchissement de
fond reconstruisait la liste et le remettait au repos sans prévenir, si bien
que le second clic ne faisait que le réarmer. Le trade restait là.

**Les trades suivis se voient enfin, et se retirent.** Le compteur annonçait
« 19 trades suivis » alors que l'onglet Envoyés n'en montrait aucun : ceux qui
ne sont plus dans les 100 derniers envois n'étaient affichés nulle part, donc
impossibles à désépingler. Ils ont maintenant leur bloc en bas de l'onglet, avec
le partenaire, depuis quand ils sont suivis, et de quoi les retirer : un par un
ou tous d'un coup. Un suivi posé automatiquement s'abandonne désormais au bout
d'une semaine, au lieu d'un mois comme une épingle posée à la main.

**Les courbes suivaient avec un train de retard.** À l'accueil comme dans l'onglet
Portefeuille, elles ne montraient que les relevés de Rolimon's, qui ne rescanne un
compte que quelques fois par jour : le solde affiché juste au-dessus avait bougé,
la courbe non. Elles se terminent maintenant sur le dernier relevé de RoNote, et
la note sous celle du portefeuille le dit.

**La cause principale : les trades suivis.** La liste des trades envoyés
s'arrête à 100 entrées. Un trade suivi plus ancien que ces 100-là, mais toujours
ouvert, n'y figure plus : RoNote redemandait alors son détail à chaque
vérification, six par passage, indéfiniment. Avec une vingtaine de trades
suivis, cela suffisait à tenir la limite de débit de Roblox allumée en
permanence. Désormais un même trade suivi n'est plus redemandé avant dix
minutes, et son issue arrive le plus souvent sans aucun appel : les listes
Terminés et Inactifs la portent déjà, et retirent le suivi elles-mêmes : au
passage, plus de risque de double notification.

**Un plafond de cadence, qui s'apprend.** Limiter le nombre d'appels en vol ne
limite pas leur cadence. RoNote se tient maintenant sous un plafond en requêtes
par minute, par service ; chaque refus le divise par deux, et il remonte d'un
cran après dix minutes sans refus. L'extension s'ajuste donc au quota réel de
ton compte au lieu de le découvrir à chaque fois.

**Une seule porte de sortie.** Au plus 5 requêtes Roblox et 3 Rolimon's à la
fois, toutes origines confondues : la vérification de fond, le popup qui défile
et une fiche joueur ouverte respectaient chacune « sa » limite sans rien savoir
des autres, et leurs salves s'additionnaient. Une limite de débit ferme
désormais la porte du service concerné pour tout le monde, au lieu que chaque
appel suivant aille la chercher à son tour. Et la pause s'écarte si la limite
revient : 30 s, puis 60, puis 90, plafonné à 5 min.

**Beaucoup moins de « HTTP 429 ».** RoNote provoquait lui-même la limite de
débit de Roblox : un lot de cent vignettes refusé était rejoué image par image,
toutes en même temps et chacune avec son propre réessai. La limite se
prolongeait toute seule, et c'est la vérification des trades : innocente, qui
récoltait l'erreur et allumait le point rouge.

- plus de reprise une par une sur une limite de débit ; hors limite, quatre à
  la fois au lieu de cent ;
- le délai demandé par Roblox (`Retry-After`) est respecté au lieu d'être
  plafonné à 5 s ;
- les 429 sur le détail d'un trade posent enfin une pause, au lieu d'enchaîner
  dix appels condamnés d'avance ;
- « vérifier maintenant » ne contourne plus la pause d'une limite de débit :   le réflexe devant le point rouge la prolongeait ;
- les appels Rolimon's de la fiche joueur et du portefeuille ont eux aussi un
  réessai et un délai ;
- le message dit ce qui se passe et pour combien de temps, au lieu de
  « HTTP 429 ».

**Les listes ne clignotent plus pendant le chargement.** Elles étaient réécrites
en entier après chaque lot de six évaluations : jusqu'à cinq fois de suite pour
vingt-cinq trades, et autant de fois où toutes les vignettes étaient détruites
puis rechargées. Une carte prête remplace maintenant sa silhouette sur place.

**Le reste du rendu.** L'infobulle des courbes était mesurée après avoir été
écrite, à chaque image du survol ; la fiche d'un joueur recalculait deux fois la
même chronologie et se reconstruisait à chaque réponse reçue.

**Au clavier et au lecteur d'écran.** La barre d'onglets est un vrai `tablist` :
l'onglet actif est annoncé, les flèches gauche et droite le parcourent. Les
fiches et le zoom prennent le focus, le gardent tant qu'ils sont ouverts, et le
rendent en partant : le clavier restait derrière eux. L'attribut `lang` du
document suit la langue choisie.

**Réglages.** Quand le service worker ne répond pas, la page le dit au lieu de
rester figée ; une réponse vide n'écrase plus les réglages affichés.

---

## v2.11.0 : l'onglet Portefeuille refait

**L'onglet Bénéfice devient Portefeuille**, pensé comme une appli de portefeuille :

- **le solde en grand**, avec sa variation sur la période ;
- **des courbes superposables** : value, RAP et nombre de collectibles, seules ou
  empilées sur le même graphique. Au survol, une infobulle donne la valeur de
  chacune au jour pointé ; le plus haut et le plus bas de la période sont marqués ;
- **l'œil masque les montants** (jamais les pourcentages), pratique en partage d'écran ;
- quatre tuiles : l'autre chiffre, le rang, le nombre d'objets et l'effet des
  **réévaluations des 7 derniers jours** ;
- **la répartition** : le poids de tes 5 plus gros objets ;
- **Mes collectibles** : chaque objet avec vignette, quantité, cote, demande,
  tendance, et les marques rare, projected et visage. Recherche, tri, filtres
  (visages, rares, projetés, réévalués), vue liste ou galerie ; un clic ouvre la
  fiche de l'objet, **avec sa propre courbe** (value, RAP, meilleur prix, chaque
  révision de cote marquée) et ses liens Rolimon's et Roblox ;
- la réconciliation des visages reste là, repliée ;
- **tout est fluide** : entrée en cascade, courbes qui se tracent, solde qui défile
  jusqu'à sa valeur, fiche qui monte du bas. Rien ne bouge au rafraîchissement de
  fond, et tout se coupe si le système demande moins d'animations.

La liste suit l'inventaire réel : un visage possédé n'y figure qu'une fois, un
visage fantôme jamais. Elle est préparée par le service worker avec le reste du
portefeuille : ouvrir l'onglet ne déclenche aucun appel. Seule l'ouverture de la
fiche d'un objet charge son historique public chez Rolimon's, gardé 6 heures.

**Tous les onglets refaits dans le même style.**

- **En-tête** en verre et **barre d'onglets en pilules**, dont la pastille glisse
  d'un onglet à l'autre ;
- **Reçus, Envoyés, Terminés** : un bandeau en tête (combien, combien de gagnants
  et de perdants, le meilleur trade ou le bilan), des filtres en pastilles, et des
  cartes refaites : anneau de couleur autour de l'avatar selon le verdict, et
  l'écart toujours en grand sur fond vert ou rouge ;
- **le zoom sur un trade** monte du bas, verdict et écart en grand ;
- **le Journal** se lit comme un relevé : groupé par jour (Aujourd'hui, Hier…),
  une icône de couleur par type d'événement, l'heure, des filtres et le résumé des
  dernières 24 heures ; un clic ouvre le trade ;
- les cartes arrivent en cascade à l'ouverture d'un onglet, et une à une à mesure
  qu'elles sont évaluées : jamais au rafraîchissement de fond.

**Les onglets s'ouvrent plus vite.**

- un trade déjà vu n'est plus redemandé à Roblox toutes les 10 minutes : son
  contenu ne change jamais, il est gardé 7 jours et seule son analyse est refaite
  quand les cotes bougent : sans réseau ;
- les trades encore inconnus se chargent trois à la fois au lieu d'un par un ;
- en ouvrant le popup, les deux autres listes se préparent en arrière-plan : changer
  d'onglet montre des cartes prêtes ;
- l'ouverture lit tout en parallèle, et le rafraîchissement de fond ne redessine
  plus un onglet (et ses vignettes) quand rien n'a changé.

**La page de réglages refaite dans le même style.** Un menu fixe à gauche, avec une
icône par section, qui suit la lecture et y fait défiler en douceur ; l'état de
l'extension en tuiles dans un bandeau en tête ; de vrais interrupteurs à la place des
cases ; « Enregistré » en petit message qui glisse en bas à droite. Sur une fenêtre
étroite, le menu passe en barre horizontale. Le pied de page affiche enfin la vraie
version (il était resté bloqué sur 2.9.0). Aucun réglage ne change.

**Des icônes dessinées pour RoNote à la place des emojis.** Popup et réglages
utilisent désormais un seul jeu d'icônes au trait : même rendu sur Windows, macOS
et Linux, taille calée sur le texte, et couleur du verdict (une flamme verte pour
un excellent trade, une tête de mort rouge pour un très mauvais). Les
notifications du système gardent leurs emojis : Windows n'y affiche que du texte.

**La fiche d'un joueur.** Un clic sur l'avatar d'un partenaire, dans une carte ou
dans le zoom d'un trade, ouvre sa fiche **à côté du popup** : le popup s'élargit
vers la gauche, et la liste reste à droite, utilisable. Un second clic sur le même
avatar, la croix ou Échap la referment :

- la valeur de son inventaire, son RAP et son rang Rolimon's, avec **la courbe de
  son inventaire** : value, RAP et collectibles superposables, d'un mois à tout
  l'historique, comme pour ton portefeuille ;
- l'âge de son compte, **signalé s'il a moins de 30 jours**, et s'il est banni,
  vérifié ou vu en ligne récemment ;
- **entre vous** : les offres qu'il t'a envoyées et les tiennes, les trades conclus
  et leur bilan, et surtout **ce que ses offres te rapportent en moyenne** : un
  habitué des offres perdantes se repère d'un coup d'œil, et l'anneau de son avatar
  en prend la couleur ;
- **ses bundles** : ceux qu'il possède vraiment, y compris ceux que Rolimon's ne
  voit pas : et, dans un second onglet, **ceux qu'il n'a plus** mais que Rolimon's
  lui compte encore, avec sa value corrigée ; la même réconciliation que ton
  portefeuille, faite sur son compte ;
- la liste de vos échanges, du plus récent au plus ancien ; un clic rouvre le trade ;
- ses profils Roblox et Rolimon's, et un bouton pour l'ignorer (ou ne plus
  l'ignorer) sans passer par les réglages.

Ses profils publics ne sont demandés qu'à l'ouverture de la fiche et gardés 30
minutes, son historique 6 heures. Si une source ne répond pas, la fiche dit
laquelle et pourquoi, au lieu d'un simple « indisponible ». La politique de
confidentialité le mentionne.

**L'onglet Accueil.** Le popup s'ouvre désormais sur le résumé du jour :

- ton portefeuille, sa variation sur 24 heures et sa courbe de la semaine ;
- les trades reçus et conclus aujourd'hui (avec leur bilan), les alertes filtrées
  et les réévaluations (avec leur effet) ;
- **à traiter** : les trades en attente et la meilleure offre, l'offre qui expire
  le plus tôt dans les 24 heures, les trades suivis : un clic y mène ;
- les quatre derniers événements du journal.

Rien n'est demandé au réseau : l'accueil lit ce que le popup a déjà.

**Quoi de neuf, dans les réglages.** Chaque version, de la plus récente à la plus
ancienne, en français ou en anglais, la version installée marquée. Après une mise
à jour, un bandeau de l'accueil y mène, une fois.

**Tous tes trades, pas seulement les 25 derniers.** Reçus, Envoyés et Terminés
chargent la suite en arrivant en bas de la liste, 50 trades à la fois, jusqu'au
bout. Pour ne pas bombarder Roblox, un trade de la suite n'est évalué qu'en
approchant de l'écran. Avec un filtre actif (Gagnants, Perdants…), la suite se
charge au clic, et les trades déjà chargés sont tous évalués pour que le filtre
soit juste.

**Plus léger en arrière-plan, et deux bugs corrigés.**

- **Corrigé :** un clic sur une notification pouvait ne rien ouvrir. Sa destination
  était écrasée par la vérification en cours ; elle a maintenant sa propre place.
- **Corrigé :** le cache des trades déjà vus pouvait être effacé au réveil de
  l'extension, et chaque carte redemandée à Roblox à l'ouverture suivante.
- Un refus, un suivi ou une remise à zéro faits pendant une vérification ne sont
  plus écrasés par elle.
- **Beaucoup moins d'appels à Roblox et Rolimon's :**
  - le suivi des trades envoyés vérifie quelques trades par passage, à tour de rôle,
    et abandonne un suivi introuvable depuis un mois ;
  - le relais par un onglet Roblox est gardé pour les vrais échecs ;
  - une limite de débit arrête la vérification tout de suite au lieu de la prolonger ;
  - Rolimon's en panne est réessayé de plus en plus espacé (5 à 30 min) ;
  - la page d'historique n'est relue que quand un nouveau relevé existe ;
  - une erreur passagère n'est plus retenue comme « objet sans cote » pendant des jours.
- Le popup ne redemande plus tout au service worker à chaque vérification, et
  « il y a 3 min » avance sans reconstruire la liste. La page de réglages ne réveille
  plus l'extension toutes les 20 s, et ne remet plus à zéro un champ en cours de saisie.
- Les scripts ne tournent plus que sur www.roblox.com, et seulement sur la page
  des trades pour la lecture de l'écran. Les permissions Rolimon's se limitent aux
  deux adresses réellement utilisées.

**Politique de confidentialité corrigée.** Elle affirmait que Rolimon's ne reçoit
rien te concernant. C'est vrai pour la table des valeurs et les historiques
d'objets, mais le suivi du portefeuille interroge Rolimon's avec ton identifiant
Roblox (public) : c'est désormais écrit.

## v2.10.0 : les alertes de trades reçus réparées, et l'alerte de réévaluation

**Corrigé : les trades reçus ne déclenchaient presque plus d'alerte.** Roblox
numérote ses trades sans ordre, alors que RoNote les croyait croissants : tout
nouveau trade dont le numéro était plus petit que le plus grand déjà vu était
écarté sans un mot. Les trades complétés, suivis autrement, alertaient toujours : d'où une panne difficile à remarquer. RoNote se fie désormais aux trades déjà vus
et à leur date de création. Le suivi automatique des trades envoyés, touché par le
même défaut, est réparé du même coup.

**Nouveau : l'alerte de réévaluation.** Rolimon's révise ses cotes régulièrement,
parfois de plusieurs dizaines de pourcents d'un coup. RoNote te prévient désormais
quand la cote d'un objet de ton inventaire bouge d'au moins 10 % : seuil réglable,
à la hausse comme à la baisse :

- une seule notification par vérification, du plus gros impact au plus petit, avec
  l'ancienne et la nouvelle cote et l'effet sur la valeur de ton compte ;
- une ligne par objet dans le journal, et une sonnerie à part (**Pièces** par
  défaut) ;
- un visage possédé en bundle n'alerte qu'une fois, même quand Rolimon's publie sa
  révision sous ses deux identifiants ;
- aucune avalanche à l'activation : les révisions déjà connues sont ignorées.

**Firefox, prêt pour addons.mozilla.org.** Identifiant définitif
(`ronote@cpu-alt.github.io`) et déclaration « aucune donnée collectée », obligatoire
pour toute nouvelle extension depuis novembre 2025. Guide : `docs/publication-firefox.md`.

**Sous le capot.**

- `hook.js`, le seul script de contenu sans test, est testé avec `relay.js` : le
  jeton CSRF ne vise que l'origine de la page, et le relais refuse tout le reste.
  `check.py` refuse désormais tout `postMessage` vers « * » ;
- les restes de l'ancien panneau sur la page Roblox (retiré en 2.8.0) sont partis :
  traductions orphelines, un paramètre jamais utilisé, des passages de doc ;
- l'export CSV du journal gagne les colonnes des réévaluations.

## v2.9.2 : le nom de l'extension suit la langue du navigateur

Le Chrome Web Store tire le titre et le résumé **du paquet**, pas de la fiche :
une fiche en anglais affichait quand même « RoNote : Alertes de trades Roblox ».
Les deux manifestes passent donc par `_locales/`, avec l'anglais en langue de
repli.

- `src/_locales/en/messages.json` et `src/_locales/fr/messages.json` portent le
  nom, le résumé et l'infobulle du bouton ;
- les manifestes référencent `__MSG_appName__`, `__MSG_appDesc__` et
  `__MSG_actionTitle__`, avec `"default_locale": "en"`.

Un navigateur en français affiche le nom français, tous les autres l'anglais.
L'interface, elle, était déjà bilingue depuis la v2.4.

## v2.9.1 : le jeton CSRF n'est plus diffusé à la cantonade

Correctif d'hygiène, sans changement visible.

- `hook.js` transmettait le détail des trades et le jeton CSRF avec
  `postMessage(..., '*')` : le navigateur les livrait donc quelle que soit
  l'origine. Le message est désormais adressé à `location.origin`, et
  `relay.js` vérifie l'origine en plus de la fenêtre source.

Ça ne bouchait aucune fuite : n'importe quel script de la page peut déjà lire
ce jeton dans `meta[name="csrf-token"]`, et c'est d'ailleurs le repli qu'utilise
`relay.js`. Mais diffuser plus large que nécessaire n'a aucune raison d'être,
surtout dans une extension qui part en revue manuelle.

## v2.9.0 : le son ne se perd plus, et un son par événement

« Des fois je reçois la notification, des fois non. » Quatre causes trouvées,
quatre corrections :

- **le son manquait une fois sur deux.** Chrome ferme de lui-même le document
  audio (offscreen) après 30 s de silence ; RoNote croyait l'avoir encore et
  lui parlait dans le vide. Le service worker demande maintenant au
  navigateur, à chaque son, si le document existe encore : et le recrée sinon,
  avec deux tentatives puis un document neuf ;
- **un cycle de vérification pouvait rester bloqué pour de bon.** Aucun appel
  réseau n'avait de délai : une requête que Roblox ne terminait jamais gardait
  le verrou du cycle, et plus rien ne passait jusqu'au redémarrage du
  navigateur. Tous les appels ont un délai (20 s), et le verrou se périme au
  bout de 2 minutes ;
- **une étape qui échouait avalait ses trades.** Si la lecture d'une page
  réussissait puis que l'étape plantait, les trades tout juste découverts
  étaient déjà marqués « vus » : jamais notifiés. Le flux est remis dans son
  état d'avant, le passage suivant les reprend ;
- **le portrait du partenaire faisait échouer la notification riche.** Chrome
  n'accepte pas une URL du CDN Roblox comme icône ; la notification repartait
  en version dégradée après un délai. Le portrait est téléchargé et embarqué.

Et ce qui se voit :

- **un son par famille d'événement** : trade reçu, trade accepté, refusé /
  contré / expiré, erreur Roblox : chacun avec sa sonnerie, réglable dans la
  page de réglages avec un bouton ▶ pour l'écouter. Deux nouvelles sonneries :
  **Fanfare** (arpège ascendant, par défaut pour un trade accepté) et
  **Descendant** ;
- **« Ton trade a été accepté »** : un trade que tu as envoyé et qui aboutit
  est annoncé comme tel (et joue la fanfare), au lieu d'un neutre « trade
  complété ». Le point de vue de la notification suit : *tu as reçu / tu as
  donné* ;
- le son part **en parallèle** des notifications, plus après ;
- le diagnostic des réglages compte les trades écartés comme « antérieurs au
  suivi », pour repérer un jour un identifiant qui ne serait pas croissant.

Windows, lui, coupe les notifications tout seul en plein écran ou en jeu
(« Ne pas déranger » automatique) : le son de RoNote joue quand même, et la
page de réglages le rappelle.

## v2.8.0 : plus rien sur la page Roblox

L'overlay (bloc d'écart entre les listes, cotes sous les objets, verdicts sur
la liste, fiche au survol, évaluation de l'offre en composition) est
**retiré**, avec tout ce qui ne servait qu'à lui : `content/overlay.js`,
`overlay.css`, `lib.js`, `common/appraise.js`, les quatre messages du service
worker, les deux réglages, l'aperçu `preview-trade.html` et ses tests. Le
popup, les notifications, le portefeuille et le refus depuis le popup sont
inchangés. Ce qui reste sur roblox.com ne fait que LIRE : `hook.js` (capture
du détail du trade que la page reçoit) et `scrape.js` (lecture de la page en
repli quand l'API refuse un trade).

## v2.7.2 : la page ne rame plus

Chaque mutation de la page Roblox (et elle en fait en continu) relançait des
balayages quadratiques. Trois causes, trois corrections :

- **un seul balayage, par les nœuds texte.** Lire `textContent` sur chaque
  élément relisait chaque texte autant de fois qu'il a d'ancêtres. Un
  `TreeWalker` sur les nœuds texte lit chaque texte une fois ; tous les
  repérages (noms du catalogue, objets du trade, lignes `Total`, noms de la
  liste) passent par lui ;
- **plus de `innerText`** pour trouver le pseudo du partenaire : il force un
  calcul de mise en page de toute la page : remplacé par `textContent` ;
- **on n'écoute que `main`** : le tchat, les bandeaux et les menus bougent en
  permanence et n'ont rien à nous dire. La composition balaie le catalogue une
  fois au lieu d'une fois par niveau ; la mesure des vignettes est mémorisée
  le temps d'une passe.

Chaque passe est chronométrée : au-delà de 40 ms, la console l'écrit
(`[RoNote] peinture du trade : 62 ms`). C'est le premier chiffre à regarder
quand « c'est lent ».

## v2.7.1

- **`overlay.js` réécrit de zéro**, même contrat avec le service worker : un
  seul point d'entrée pour décorer un objet (`decorateItem`), idempotent :   il retire d'abord ce que RoNote avait posé dans le bloc, puis pose **une**
  ligne et **une** pastille. Fini les étiquettes *projected* empilées quand
  la page se redessinait. Toute écriture dans la page passe par `paused()`
  (observateur coupé), et chaque cycle a sa signature.
- La ligne de RAP de Roblox est aussi reconnue à son **icône Robux** quand le
  nombre ne colle pas (RAP qui a bougé entre Rolimon's et la page).

## v2.7.0

- **L'écart se calcule pendant qu'on compose un trade**, avant même de
  l'envoyer : les deux offres sont lues à l'écran, le bloc se pose au-dessus
  d'elles et se met à jour à chaque objet ajouté ou retiré. → *Pendant la
  composition*
- **Les inventaires ouverts pour composer** reçoivent la value et la pastille
  *projected* sous chaque objet, comme le trade affiché : et les pages
  `/trades/new`, `/users/{id}/trade` sont couvertes.
- **Plus jamais d'espace dans un nombre** : `1,836,950` partout, comme Roblox
  l'écrit lui-même. Le format français (espaces fines) ressortait avec des
  espaces tantôt larges, tantôt doubles selon la police.
- **La liste, sur la page comme dans le popup** : le pourcentage d'écart en
  badge, et un bouton **✕** pour refuser ou annuler en deux clics, sans ouvrir
  le trade.

## v2.6.0

- **Le bloc d'écart retrouve ses barres** (verdict à gauche, value et RAP à
  droite, zéro au milieu) : la version en cartouches de la 2.5.0 n'a pas
  convaincu. La mention « N visages » disparaît : elle n'apportait rien.
- **Le verdict sur chaque ligne de la liste des trades** : flèche, pourcentage,
  couleur : on sait quels trades valent d'être ouverts avant de les ouvrir.
  → *Sur la liste*
- **La value sous tout objet reconnu, où qu'il soit** : y compris dans les deux
  inventaires quand on compose un trade. → *Partout ailleurs : le catalogue*
- **Une fiche au survol** de chaque cote, à la place de l'infobulle brute :
  value en grand, RAP, ratio, demande, tendance, série, alertes. → *La fiche*
- **Des nombres plus propres** : un pourcentage au-delà de 100 perd sa
  décimale (`+3,482%` plutôt que `+3482.1%`).

## v2.5.0

- **Le bloc d'écart ressemble à celui de Roblox** : deux cartouches côte à
  côte, `▲ +33 RAP (+5%)` et `▲ +33 Value (+5%)`. Plus de barre, plus de
  verdict écrit : la flèche et la couleur disent tout. → *Le panneau sur la
  page Roblox*
- **Plus rien ne flotte.** Le panneau de repli en bas à droite et le rappel
  sur le bord de l'écran sont retirés : ils ressemblaient à des alertes.
  Quand le trade n'est pas identifié, la raison va dans la console, pas dans
  la page.
- **Le journal suit en direct.** Il est écrit avant le rafraîchissement du
  portefeuille (plusieurs secondes) et non après, et le popup écoute le
  stockage au lieu de relire toutes les 15 s : l'entrée apparaît en même temps
  que la notification. → *Le journal suit en direct*
- Le repérage des objets et des totaux dans la page se limite au contenu
  principal (`main`) : moins d'éléments balayés à chaque rendu.

## v2.4.3

- **Les deux totaux sont repris, pas juxtaposés.** Le nombre de Roblox est
  cloné dans un conteneur à nous, le nôtre à côté : l'espacement et
  l'alignement des deux cessent de dépendre d'une marge qu'on ne maîtrise pas.

## v2.4.2

- **L'alignement des deux lignes se fait par la MESURE**, plus par le calcul :
  la ligne est posée, on regarde où notre nombre est tombé par rapport à celui
  de Roblox, et on corrige l'écart. Quelle que soit la façon dont ils écrivent
  leur ligne, les deux nombres commencent au même x.
- **Le verdict passe en tête**, à gauche, avec la base sur laquelle il est pris.

## v2.4.1

- **Le total Rolimon's s'affiche même quand un objet n'est pas reconnu à
  l'écran** : un **visage**, dont le nom affiché ne ressemble pas à celui de
  l'API, privait tout son côté de total.
- **Le panneau ne disparaît plus** dans ce cas : il repart en flottant au lieu
  de rester bloqué par la garde anti-répétition.

## v2.4.0

- **Le gain ou la perte s'affiche entre les deux listes**, sur la page Roblox :
  value et RAP, nombre complet, pourcentage, et une **barre depuis le milieu**.
  Le `rbx-divider` de Roblox lui cède sa place. → *Le panneau sur la page Roblox*
- **Un rappel latéral** quand le bloc sort de l'écran : verdict et deux écarts,
  sur le bord droit, jamais en double.
- **Sous chaque objet, sa value**, accordée à la ligne de RAP de Roblox : même
  police, même taille : avec le **vrai logo Rolimon's** qui ouvre sa fiche.
- **Une pastille sur la vignette** : `!` projected, `?` sans cote, `↑` cote
  spéculative, `~` cote révisée. Aucun emoji, nulle part.
- **Rien à lire dans la page, et ça marche quand même.** La refonte de Roblox a
  supprimé les liens sur les objets : le trade est identifié par l'URL, par la
  réponse que la page reçoit ou par le pseudo (tronqué) du partenaire, puis
  évalué comme dans le popup : sans un appel réseau de plus.

## v2.2.0

- **Zoom sur un trade.** Un clic sur une carte l'ouvre en grand : chaque objet avec
  sa vignette en 44 px, sa série, sa value et son RAP. → *Le zoom*
- **Refuser / annuler un trade** depuis l'extension, en deux clics volontaires.
  → *Refuser ou annuler un trade*
- **Français / English**, au choix ou d'après le navigateur. → *Les langues*

## v2.1.0

- **Les trades contenant un visage s'affichent enfin.** L'API v2 range l'identifiant
  de l'objet dans `itemTarget`, pas à la racine : tous les objets d'un tel trade
  sortaient sans cote ni vignette. → *Trades contenant un bundle : API v2*
- **Les visages ont leur vraie image.** Un pont entre les deux catalogues Rolimon's
  retrouve l'ancien visage de chaque bundle, sans un seul appel réseau.
  → *Visages, bundles et UGC limiteds*
- **Ta valeur réelle, pas celle de Rolimon's.** Les visages échangés qu'ils comptent
  encore sont retirés, ceux que tu possèdes et qu'ils ignorent sont ajoutés, chaque
  ligne détaillée. → *Onglet Bénéfice*
- **Interface refondue** autour de la value, avec le détail objet par objet.
- **Robux comptés nets** des 30 % prélevés par Roblox.
- Build, vérifications et tests **sans Node**.

