/**
 * ==========================================================================
 *  QUOI DE NEUF
 * --------------------------------------------------------------------------
 *  Les nouveautés de chaque version, telles que la page de réglages les
 *  affiche : courtes, du point de vue de l'utilisateur, dans les deux langues.
 *  Le détail complet reste dans CHANGELOG.md.
 *
 *  De la plus récente à la plus ancienne. `version: null` = la version en
 *  préparation : lui donner son numéro au moment de la publier (le test
 *  tools/test-changelog.mjs vérifie que la version du manifeste est là).
 * ==========================================================================
 */

import { MASS_SEND } from './flags.js';

const item = (fr, en) => ({ fr, en });

// isNewer vit dans utils.js : le service worker s'en sert sans charger tout l'historique (113 Ko) à chaque réveil.
export { isNewer } from './utils.js';

const ALL_RELEASES = [
  {
    version: null,
    title: item('Tout le trade à l’écran', 'The whole trade on screen'),
    items: [
      item('Refuse plusieurs trades à la suite : ils partent un par un. Si Roblox te limite, RoNote affiche combien de temps patienter, puis continue tout seul.', 'Decline several trades in a row: they go out one by one. If Roblox limits you, RoNote shows how long to wait, then carries on by itself.'),
      item('Cacher les numéros de série ne floute plus que le numéro : l’icône et l’étiquette LIMITED restent nettes, dans tous les thèmes.', 'Hiding serial numbers now blurs only the number: the icon and the LIMITED tag stay sharp, in every theme.'),
      item('Thème Neuronal plus léger : l’arbre animé demande environ deux fois moins de travail à ton PC, et s’arrête après une minute sans y toucher.', 'Lighter Neuronal theme: the animated tree takes about half the work from your PC, and rests after a minute without any input.'),
      item('Notifications refaites : les contre-offres sont reconnues à coup sûr et annoncées une seule fois, « Trade complété » arrive aussi quand tu acceptes depuis RoNote, et une alerte ne se perd plus quand Roblox est lent.', 'Notifications rebuilt: counter-offers are reliably recognized and announced once, “Trade completed” also arrives when you accept from RoNote, and an alert is no longer lost when Roblox is slow.'),
      item('Plus besoin de défiler ni de dézoomer pour décider : les deux côtés, les écarts et les boutons Accept, Counter, Decline tiennent sur ton écran, dans tous les thèmes.', 'No more scrolling or zooming out to decide: both sides, the difference and the Accept, Counter, Decline buttons fit on your screen, in every theme.'),
      item('Chaque côté du trade a son cadre, avec les écarts de RAP et de Value entre les deux. Pareil quand tu composes un trade.', 'Each side of the trade has its own frame, with the RAP and Value difference in between. Same when you build a trade.'),
      item('Ton image de fond est maintenant une seule grande image, partagée entre Roblox et la barre latérale : même cadrage, même teinte, et elle ne bouge pas quand tu ouvres ou fermes la barre.', 'Your background image is now one big picture shared between Roblox and the side panel: same framing, same tint, and it stays still when you open or close the panel.'),
      item('Jeux favoris refaits : cherche un jeu par son nom, ajoute-le d’un clic, jusqu’à 12. Grandes icônes, joueurs en ce moment, et tu les ranges en les glissant.', 'Favorite games redone: search a game by name, add it in one click, up to 12. Big icons, live player counts, and you sort them by dragging.'),
      item('La page d’un jeu est refaite : tout l’en-tête dans un seul cadre, puis une carte par partie, au style de ton thème. Plus de texte posé sur ton image de fond.', 'The game page is redone: the whole header in one frame, then one card per section, in your theme’s style. No more text sitting on your background image.'),
      item('Page d’un item, communautés et transactions : chaque partie a sa carte, les vendeurs sont mieux rangés et le graphique des prix est lisible dans tous les thèmes.', 'Item page, communities and transactions: every section has its card, resellers are tidier and the price chart is readable in every theme.'),
      item('Neuronal et Classique, avec une image de fond : le texte des pages Roblox n’est plus posé sur l’image, chaque partie a sa carte.', 'Neuronal and Classic, with a background image: text on Roblox pages no longer sits on the picture, every section has its card.'),
      item('RAFK dans les Réglages : le programme Windows qui garde ta partie active pendant ton absence.', 'RAFK in Settings: the Windows program that keeps your game active while you are away.'),
      item('Nouvelles bulles de chat : rondes, avec la photo, les messages non lus, la présence, et une croix pour fermer au survol.', 'New chat bubbles: round, with the photo, unread messages, presence, and a cross to close on hover.'),
    ],
  },
  {
    version: '2.22.0',
    title: item('Sept thèmes, un nouveau logo et quatre langues de plus', 'Seven themes, a new logo and four more languages'),
    items: [
      item('Quatre langues de plus : portugais (Brésil), espagnol, italien et indonésien, dans RoNote et sur Roblox. Réglages › Général › Langue.', 'Four more languages: Brazilian Portuguese, Spanish, Italian and Indonesian, in RoNote and on Roblox. Settings › General › Language.'),
      item('Un nouveau logo, un par thème : l’icône de RoNote dans la barre du navigateur change avec ton thème.', 'A new logo, one per theme: RoNote’s icon in your browser bar changes with your theme.'),
      item('Une souris dessinée pour chaque thème : patte de chat pour Neko, gros pixels pour Roblox 2008, trous noirs pour Void… Et les oreilles de Neko prennent la couleur de chaque avatar.', 'A mouse drawn for each theme: a cat paw for Neko, chunky pixels for Roblox 2008, black holes for Void… And Neko’s ears take the color of each avatar.'),
      item('Le thème Neuronal ressemble enfin à neuronal.live : son arbre de trades derrière chaque titre, ses gros chiffres, ses cartes et ses boutons.', 'The Neuronal theme finally looks like neuronal.live: its trade tree behind every title, its big numbers, its cards and its buttons.'),
      item('Roblox 2017 refait d’après le vrai site d’avril 2017 : sa police, ses couleurs, sa page d’item, ses barres de votes.', 'Roblox 2017 redone from the real April 2017 site: its font, its colors, its item page, its vote bars.'),
      item('Sept thèmes refaits, dans RoNote et sur Roblox : Liquid Glass, Void, Neko et ses oreilles de chat, Neuronal, Classique, Roblox 2017 et Roblox 2008. Et ton image en arrière-plan. Réglages › Apparence.', 'Seven themes, all new, in RoNote and on Roblox: Liquid Glass, Void, Neko and its cat ears, Neuronal, Classic, Roblox 2017 and Roblox 2008. Plus your own picture as a background. Settings › Appearance.'),
      item('Trade ads : les bundles sans visage (The Jade Catseye, Signature Kicks) s’offrent et se demandent dans ton annonce. Rolimon’s les accepte côté demande depuis le 27 décembre ; RoUtility reçoit l’annonce sans eux.', 'Trade ads: bundles without a face (The Jade Catseye, Signature Kicks) can be offered and requested in your ad. Rolimon’s takes them on the request side since December 27; RoUtility gets the ad without them.'),
      item('Accès revus. Elite gagne la vente en lot, les Deals Rolimon’s en direct, le profit par item, les derniers trades sur les profils et les trade ads PC éteint. Insider et Elite : Mass send sans limite de notre part. Gratuit et Tracker : 50 offres par 24 h.', 'Roles reworked. Elite gets bulk sell, live Rolimon’s deals, profit per item, latest trades on profiles and trade ads with your PC off. Insider and Elite: Mass send with no limit from us. Free and Tracker: 50 offers per 24 h.'),
      item('Tracker (Tracker et Elite) : tes comptes suivis dans RoNote. Leur value jour après jour, leurs trades, leurs ventes, leurs items en trade hold, et comment ce joueur trade : à quelle heure, s’il paie en plus. Ajoute un compte ou règle ses alertes Discord d’un clic.', 'Tracker (Tracker and Elite): your tracked accounts in RoNote. Their value day by day, trades, sales, items on trade hold, and how that player trades: at what time, whether they overpay. Add an account or set its Discord alerts in one click.'),
      item('RoPro et RoValk : leurs chiffres ne faussent plus ceux de RoNote. Un RAP de 930 suivi de leur value 410 pouvait être lu 930 410. Et plus rien ne se chevauche dans la liste des trades ni autour du bandeau.', 'RoPro and RoValk: their numbers no longer throw off RoNote’s. A RAP of 930 followed by their value 410 could be read as 930,410. And nothing overlaps anymore in the trade list or around the banner.'),
      item('Nouvelle case « Masquer les values en double » (Réglages, Sur Roblox et Rolimon’s) : les values de RoPro et RoValk s’effacent là où RoNote affiche les siennes.', 'New “Hide duplicate values” box (Settings, On Roblox and Rolimon’s): RoPro and RoValk values are hidden wherever RoNote shows its own.'),
      item('Contribuer au réseau : tes trades passent en premier. RoNote les envoie dès qu’ils sont conclus, avant que le bot de Neuronal ne les cherche, même si l’alerte « trade terminé » est coupée.', 'Contribute to the network: your trades go first. RoNote sends them as soon as they complete, before Neuronal’s bot looks for them, even with the “trade completed” alert off.'),
      item('Contribuer au réseau : une nouvelle case, « Signaler les inventaires qui ont bougé ». Les inventaires des autres joueurs que RoNote lit pour tes trades aident Neuronal à repérer plus vite leurs trades. Ni ton compte ni ton inventaire n’y sont. Coupée si tu contribuais déjà.', 'Contribute to the network: a new box, “Report inventories that changed”. Other players’ inventories that RoNote reads for your trades help Neuronal spot their trades sooner. Neither your account nor your inventory is in there. Off if you already contributed.'),
      item('Contribuer au réseau : plus aucun trade oublié. RoNote partage tes 100 derniers trades conclus au lieu de 25, même ceux acceptés des jours après leur envoi.', 'Contribute to the network: no more missed trades. RoNote shares your last 100 completed trades instead of 25, even those accepted days after they were sent.'),
      item('Contribuer au réseau : les meilleurs prix ne sont plus envoyés, Neuronal relit déjà tout le catalogue.', 'Contribute to the network: lowest prices are no longer sent, Neuronal already re-reads the whole catalog.')
    ]
  },
  {
    version: '2.21.0',
    title: item('Ton année de trade, et la vente en lot', 'Your year in trades, and bulk selling'),
    items: [
      item('Mon année : ton année de trade mise en scène, en plein écran et en musique. Tes Robux dépensés, ton heure de pointe, ton plus beau trade et le pire, tes partenaires, ton style, et une carte à partager à la fin. Tout démarre en quelques secondes.', 'My year: your year of trades brought to life, full screen and with music. Robux spent, your peak hour, your best trade and the worst, your partners, your style, and a card to share at the end. It all starts within seconds.'),
      item('Mes items : la vente en lot. Tout ton inventaire du plus petit au plus gros : coche, choisis un prix pour tous ou une règle, et tout part en vente d’un coup. Un clic retire un item de la vente.', 'My items: bulk sell. Your whole inventory, smallest first: tick, pick one price for all or a rule, and everything goes on sale at once. One click takes an item off sale.'),
      item('Page d’un limited sur Roblox (Elite) : la vente rapide. Une quantité, un prix, et toutes tes copies partent en vente ; repasse sous le moins cher ou retire-les en un clic.', 'Limited pages on Roblox (Elite): quick sell. A quantity, a price, and all your copies go on sale; go back below the cheapest or take them off in one click.'),
      item('Page d’un limited sur Roblox : sa value et son lien Rolimon’s sur une ligne, juste au-dessus de « Best Price ».', 'Limited pages on Roblox: its value and Rolimon’s link on one row, right above “Best Price”.'),
      item('Vente rapide : bien moins de requêtes vers Roblox, et les numéros rares (les 100 premiers, 777, 1234…) marqués d’une étoile, jamais vendus avec le lot.', 'Quick sell: far fewer requests to Roblox, and rare serial numbers (the first 100, 777, 1234…) get a star and never go with the lot.'),
      item('Les values s’affichent sans attendre sur les pages Roblox : celles déjà connues tout de suite, puis la mise à jour de Rolimon’s et RoUtility derrière.', 'Values show without waiting on Roblox pages: the known ones right away, then the Rolimon’s and RoUtility update behind them.'),
      item('Page des trades : les photos de profil que Roblox laisse en gris reviennent toutes seules.', 'Trades page: profile pictures Roblox leaves greyed out now come back on their own.'),
      item('Code 2FA : RoNote n’oublie plus la demande pendant que tu prends ton téléphone, un code débloque tous les trades en attente, et un code automatique refusé est retenté avec le suivant avant de te déranger.', '2FA code: RoNote no longer forgets the request while you grab your phone, one code unblocks every waiting trade, and a refused automatic code is retried with the next one before bothering you.'),
      item('Mass send : ton mot de passe RoNote une seule fois par envoi, au lancement ou en cours de route, et rien du tout si le code est déjà déverrouillé. Une seule fenêtre de code à la fois.', 'Mass send: your RoNote password just once per run, at launch or along the way, and not at all if the code is already unlocked. Only one code window at a time.'),
      item('Mass send : 15 trades par heure au plus (réglable) et 2 minutes au moins entre deux trades, pour tout ton compte. Trop de trades à la suite, et Roblox bloquait puis redemandait le code 2FA.', 'Mass send: 15 trades per hour at most (adjustable) and at least 2 minutes between trades, across your whole account. Too many trades in a row made Roblox block you and ask for the 2FA code again.'),
      item('Les comptes nommés d’office par Roblox (roblox_user_182559943…) ne sont plus refusés : Mass send, recherche de joueurs et page de trade.', 'Accounts named by Roblox itself (roblox_user_182559943…) are no longer rejected: Mass send, player search and the trade page.'),
      item('Auto-post : la page Trade ads s’adapte à la taille du popup et de la barre latérale, et « Derniers envois » remplit la place qui reste.', 'Auto-post: the Trade ads page fits the size of the popup and side panel, and “Recent posts” fills the space left.'),
      item('Éditeur d’avatar : l’aperçu 3D se rafraîchit plus vite. Une tenue déjà vue revient tout de suite, les accessoires déjà vus se combinent sans attendre, et l’avatar reste à l’écran pendant que Roblox dessine une nouvelle tenue.', 'Avatar editor: the 3D preview refreshes faster. An outfit you already saw comes back at once, accessories you already saw combine without waiting, and your avatar stays on screen while Roblox draws a new one.'),
      item('Éditeur d’avatar : une recherche dans tout ton inventaire, par mot ou par catégorie. Un clic met l’item, un autre le retire.', 'Avatar editor: search your whole inventory, by word or by category. One click puts an item on, another takes it off.'),
      item('Éditeur d’avatar : ton avatar et ta tenue restent à l’écran, avec tes 10 places d’accessoires, Annuler, Vider et la value de ce que tu portes.', 'Avatar editor: your avatar and outfit stay on screen, with your 10 accessory slots, Undo, Clear and the value of what you wear.'),
      item('Éditeur d’avatar : le bouton Studio revient sur l’aperçu affiché en 3D, et le compteur d’accessoires ne sort plus de son encart.', 'Avatar editor: the Studio button is back on the preview when it shows in 3D, and the accessory counter no longer spills out of its card.'),
      item('Photo de profil : elle suit ton avatar quelques secondes après un changement sur Roblox, pour tous les comptes du menu à l’ouverture du popup.', 'Profile picture: it follows your avatar a few seconds after a change on Roblox, and every account in the menu is refreshed when the popup opens.'),
      item('Mon profit sur Rolimon’s : affiché d’un coup sur tout ton inventaire, avec depuis combien de jours tu as chaque item. Les visages devenus bundles y sont aussi.', 'My profit on Rolimon’s: shown at once on your whole inventory, with how many days you have had each item. Faces turned into bundles are included too.'),
      item('Tenue surprise : un clic, et RoNote t’habille au hasard avec tes propres items, corps et visage compris, par thème ou par couleur. Et l’éditeur d’avatar prend toute la largeur, avec l’avatar et la recherche toujours à l’écran.', 'Surprise outfit: one click and RoNote dresses you at random from your own items, body and face included, by theme or by color. And the avatar editor uses the full width, with your avatar and the search always on screen.'),
      item('Garde-robe : essaie tout le catalogue de Roblox sur ton avatar, un clic par accessoire, sans attendre. Rien n’est enregistré avant la fin. S’il te manque des items, le panier de Roblox s’ouvre déjà rempli, tu confirmes l’achat là-bas, et ta tenue s’enregistre toute seule. Grand bouton sous ton avatar, dans l’éditeur.', 'Wardrobe: try the whole Roblox catalog on your avatar, one click per accessory, no waiting. Nothing is saved until you say so. Missing some items? Roblox\'s own cart opens already filled, you confirm there, and your outfit saves itself. Big button under your avatar, in the editor.'),
      item('Éditeur d’avatar : un accessoire jamais porté apparaît sur ton avatar 3D sans attendre le dessin de Roblox (cheveux et vêtements restent dessinés par Roblox).', 'Avatar editor: an accessory you never wore shows up on your 3D avatar without waiting for Roblox to draw it (hair and clothing are still drawn by Roblox).'),
      item('Roblox plus fluide : une page commence à se télécharger dès que ta souris s’arrête sur son lien, le catalogue est plus léger, et un mode léger (à activer) coupe animations et vidéos automatiques sur un PC lent.', 'Smoother Roblox: a page starts downloading as soon as your mouse rests on its link, the catalog is lighter, and a light mode (off by default) stops animations and autoplay videos on a slow PC.'),
      item('RoUtility sans pubs : une nouvelle option dans les réglages, à côté de celle de Rolimon’s.', 'Ad-free RoUtility: a new option in the settings, next to the Rolimon’s one.'),
      item('Projected avec une value : son vrai prix est maintenant sa value Rolimon’s, comme sur Discord.', 'Projected with a value: its real price is now its Rolimon’s value, same as on Discord.')
    ]
  },
  {
    version: '2.20.2',
    title: item('Le Mass send arrive, l’onglet Premium refait', 'Mass send arrives, the Premium tab redone'),
    items: [
      item('Rail : un appui long sur un outil épinglé le décroche ; fais-le glisser pour choisir l’ordre des épinglés.', 'Rail: long-press a pinned tool to pick it up, then drag it to set the order of your pinned tools.'),
      item('Popup, onglet Premium refait : trois rubriques, une ligne par outil avec son état à droite (deals en ce moment, auto-post, mass send en cours…), sur toute la hauteur.', 'Popup, Premium tab redone: three sections, one row per tool with its status on the right (live deals, auto-post, running mass send…), using the full height.'),
      item('Mass send : Profile discovery, Trade ads, la liste des bots de Neuronal et les stratégies Projected mass, Flip, Downgrade et Free upgrade passent en RoNote Elite. La Liste, les owners d’un item, tes partenaires, le Trade composé et les stratégies Standard et Upgrade restent libres.', 'Mass send: Profile discovery, Trade ads, the Neuronal bot list and the Projected mass, Flip, Downgrade and Free upgrade strategies move to RoNote Elite. The List, an item’s owners, your partners, Trade composé and the Standard and Upgrade strategies stay free.'),
      item('Jeux favoris : Trade Hangout, Neuronal - Trade Tracker et Flex Avenue sont là d’office, à rejoindre en un clic.', 'Favorite games: Trade Hangout, Neuronal - Trade Tracker and Flex Avenue are there from the start, one click to join.'),
      item('Mass send : un projected que tu as flippé, ou que Rolimon’s ne compte plus comme tel, sort tout seul de « Tes projecteds », avec un petit message. Et « Ajouter un autre item » y met un item sans l’étiquette projected, à son prix.', 'Mass send: a projected you flipped, or that Rolimon’s no longer counts as one, leaves « Your projecteds » on its own, with a short message. And « Add another item » puts an item without the projected tag there, at its own price.'),
      item('Mass send : le journal des envois devient un fil dans le temps. Un gros point par trade parti (tête du joueur, items en image, gain), une petite ligne par joueur sauté, et à côté les raisons des joueurs sautés en barres, la plus fréquente en haut.', 'Mass send: the send log becomes a timeline. A big dot per trade sent (player head, item pictures, gain), a small line per skipped player, and next to it the reasons players are skipped as bars, most frequent first.'),
      item('Mass send : les liaisons se font toutes seules. Un scénario rouvert ne retrouve plus son Plan B ou son Habillage « non reliés », une liaison tirée de n’importe quel rond trouve son genre (« Avec », « Sinon »), et un bloc resté sans attache se rebranche seul ou d’un clic sur « Relier ». La phrase sous le nom du scénario n’est plus coupée.', 'Mass send: wiring takes care of itself. A reopened scenario no longer finds its Plan B or Dressing "unwired", a wire dragged from any dot picks its own kind ("With", "Otherwise"), and a loose block plugs itself back in, or in one click on "Link". The sentence under the scenario name is no longer cut off.'),
      item('Mass send : le bloc Rythme devient « Limites ». Le délai est un minimum (« Attendre au moins »), la fiche donne le rythme réel de l’envoi au lieu de promettre un trade toutes les 60 s, et deux limites arrivent : une durée maximale et un plafond de trades sur 24 h. Le Repli s’appelle maintenant « Plan B ».', 'Mass send: the Pace block becomes "Limits". The delay is a minimum ("Wait at least"), the sheet gives the real pace of the run instead of promising a trade every 60 s, and two limits arrive: a maximum duration and a cap on trades per 24 h. The Fallback is now called "Plan B".'),
      item('Mass send : la fiche de l’Habillage se lit en deux étapes (ce qui peut partir, puis ceux que RoNote prend), la demande gagne le choix « Toutes », et la fiche du Plan B dit pour chaque plan B ce que tu donnes et ce que tu reçois.', 'Mass send: the Dressing sheet now reads in two steps (what can go, then the ones RoNote takes), demand gains an "Any" choice, and the Plan B sheet says for each plan B what you give and what you get.'),
      item('Mass send : l’Habillage devient un bloc, branché sous Items donnés par sa sortie « Avec ». Il montre les items de ton inventaire qui peuvent partir à côté du projected, et se règle plus finement : poids de chaque item (25, 50 ou 75 % du projected), demande minimale, genre d’items. Et l’accompagnement est tiré au hasard pour chaque joueur parmi tous tes items qui conviennent, au lieu de toujours proposer les mêmes (« Les plus gros » remet l’ancien choix).', 'Mass send: the Dressing is now a block, plugged under Items given through its "With" output. It shows which items of your inventory can go alongside the projected, with finer settings: weight of each item (25, 50 or 75% of the projected), minimum demand, kind of items. And the companion items are drawn at random for each player among all your items that fit, instead of always offering the same ones ("Biggest first" brings the old choice back).'),
      item('Mass send : le code 2FA sans y penser. Ton mot de passe RoNote puis Entrée, et c’est lié ; les envois suivants se lient tout seuls tant que le code reste déverrouillé, et sinon le mot de passe est demandé au lancement.', 'Mass send: the 2FA code without thinking about it. Your RoNote password then Enter, and it is linked; later sends link by themselves while the code stays unlocked, otherwise the password is asked for at launch.'),
      item('Mass send : le bloc Compte montre l’avatar et le pseudo du compte connecté. Dans la fiche, passer d’un bloc à l’autre se fait en douceur (l’étape se replie, la suivante s’ouvre, le contenu glisse). Et l’étiquette « Sinon » ne chevauche plus le bord du bloc.', 'Mass send: the Account block shows the avatar and username of the signed-in account. In the panel, moving from one block to another is now smooth (the step folds, the next one opens, the content slides). And the “Otherwise” label no longer overlaps the block’s edge.'),
      item('Popup : un trade terminé ne montre plus l’interdit « plus dans l’inventaire » ni l’horloge du hold sur ses items. Elles restent sur les trades encore ouverts.', 'Popup: a completed trade no longer shows the “no longer in the inventory” mark or the hold clock on its items. Both stay on trades that are still open.'),
      item('Mass send : les « Sinon ». Le rond en haut d’un bloc de l’offre (Items donnés, Trade composé, Stratégie, Items demandés, Profit) se tire vers un autre bloc du même genre, ou vers un Plan B : quand aucune offre n’est trouvée pour un joueur, RoNote réessaie avec ce bloc à la place. Le Plan B se branche désormais là (tes scénarios sont convertis).', 'Mass send: "Otherwise" branches. The dot at the top of an offer block (Items given, Composed trade, Strategy, Items requested, Profit) can be dragged to another block of the same kind, or to a Plan B: when no offer is found for a player, RoNote tries again with that block instead. The Plan B now plugs in there (your scenarios are converted).'),
      item('Mass send : une icône par scénario (16 icônes, ou l’image d’un de ses items), choisie devant son nom et affichée dans la liste. Et dans la fiche d’un bloc, « Terminé » est toujours là : plus besoin de passer chaque bloc.', 'Mass send: an icon for each scenario (16 icons, or the picture of one of its items), picked in front of its name and shown in the list. And in a block’s panel, "Done" is always there: no need to go through every block.'),
      item('Mass send : les liaisons arrivent pile sur les ronds des blocs, au lieu de s’accrocher un peu dessous.', 'Mass send: links now land exactly on the blocks’ dots instead of attaching slightly below them.'),
      item('Mass send : pendant un envoi, la page n’annonce plus des « réglages modifiés » à tort (après un rafraîchissement, ou juste après les avoir appliqués), et appliquer des modifications ne fait plus repartir les sources de zéro.', 'Mass send: while a run is going, the page no longer reports "settings changed" by mistake (after a refresh, or right after applying them), and applying changes no longer restarts the sources from scratch.'),
      item('Mass send : dans « Habiller l’offre », la case « Jamais le projected seul » saute le joueur quand il n’y a rien à mettre à côté. Et avec plusieurs fois le même item, chaque trade part avec un exemplaire différent : un trade accepté n’invalide plus les autres.', 'Mass send: in "Dress the offer", the "Never the projected alone" switch skips the player when there is nothing to put next to it. And with several copies of the same item, each trade goes out with a different copy: one accepted trade no longer invalidates the others.'),
      item('Mass send : modifier un scénario pendant son envoi, refait. Une barre sur la toile (Annuler, Appliquer à l’envoi) remplace la ligne orange, et l’en-tête dit l’état : Envoi à jour, Appliquer les modifications, ou le réglage à corriger, qui ouvre le bloc en cause.', 'Mass send: editing a scenario while it runs, redone. A bar on the canvas (Cancel, Apply to the run) replaces the orange line, and the header shows the state: Run up to date, Apply changes, or the setting to fix, which opens the block at fault.'),
      item('Mass send : une offre calculée ne donne plus un item contre le même item, même avec d’autres items autour.', 'Mass send: a calculated offer no longer gives an item for the same item, even with other items around it.'),
      item('Mass send : les items sortent du bloc. Un tiroir sous le bloc les montre en grandes tuiles (une rangée « Tu donnes », une rangée « Tu demandes » pour le Trade composé), un item en plusieurs exemplaires s’empile avec son nombre, et les réglages poussent dessous en branches, une ligne par réglage.', 'Mass send: items now come out of the block. A drawer under the block shows them as large tiles (a “You give” row and a “You ask” row for the Composed trade), copies of the same item stack with their count, and settings grow below as branches, one line per setting.'),
      item('Mass send : des fiches refaites. Un réglage par ligne avec son icône, l’explication au petit « i », et des extensions à ajouter d’un clic (limite de joueurs, exclusions, demande minimale…).', 'Mass send: redesigned block panels. One setting per line with its icon, the explanation behind a small “i”, and extensions you add in one click (player limit, exclusions, minimum demand…).'),
      item('Mass send : des blocs plus lisibles (titre en entier, réglages en lignes), une petite barre d’icônes sur le bloc choisi, et à gauche des onglets à icônes et des tuiles rangées par étape, l’aide derrière un « ? ».', 'Mass send: easier-to-read blocks (full title, settings as lines), a small icon bar on the selected block, and on the left icon tabs and tiles grouped by step, with help behind a “?”.'),
      item('Mass send refait : le code 2FA est une case du Compte. Une phrase résume le scénario sous son nom, et deux lancements distincts : Valider chaque trade, ou Envoi automatique. Tes scénarios sont convertis tout seuls.', 'Mass send redone: the 2FA code is a checkbox on the Account. A sentence sums up the scenario under its name, and there are two distinct launches: Approve each trade, or Automatic sending. Your scenarios are converted automatically.'),
      item('Mass send : nouveau bloc Trade composé. Tu écris le trade toi-même (tes items, des Robux si tu veux, contre les items que tu demandes) et RoNote l’envoie tel quel à chaque joueur qui a tout. Branché sur Derniers owners actifs sans item choisi, il vise les owners des items demandés. Nouveau modèle du même nom.', 'Mass send: new Composed trade block. You write the trade yourself (your items, Robux if you want, for the items you ask for) and RoNote sends it as is to every player who has them all. Plugged into Latest active owners with no item picked, it targets the owners of the items you ask for. New template of the same name.'),
      item('Mass send : les confirmations et les erreurs s’ouvrent dans une fenêtre RoNote, plus dans la popup du navigateur. Une erreur dit ce qui se passe et quoi faire ; le détail technique reste à un clic.', 'Mass send: confirmations and errors open in a RoNote window instead of the browser popup. An error says what happened and what to do; the technical detail is one click away.'),
      item('Trade ads : l’annonce part sur Rolimon’s par sa nouvelle API, où un visage est un bundle. Tes visages s’offrent et se demandent correctement, se cherchent à la main, et la demande aléatoire peut en tirer.', 'Trade ads: your ad goes to Rolimon’s through its new API, where a face is a bundle. Your faces are offered and requested correctly, can be searched by hand, and the random request can pick them.'),
      item('Trade ads : quand la vérification Rolimon’s manque, RoNote te demande de te reconnecter au lieu d’afficher une erreur.', 'Trade ads: when your Rolimon’s verification is missing, RoNote asks you to reconnect instead of showing an error.'),
      item('Mass send : un bloc Plan B, à part de la Stratégie : Free upgrade et Downgrade RAP dans l’ordre voulu, combien d’items de chaque côté, et sa propre fourchette de profit. Tes scénarios existants sont convertis tout seuls.', 'Mass send: a Plan B block, separate from Strategy: Free upgrade and RAP downgrade in the order you want, how many items on each side, and its own profit range. Your existing scenarios are converted automatically.'),
      item('Mass send : modifier un scénario pendant son envoi affiche un avertissement ; « Continuer avec les nouveaux réglages » les applique sans repartir de zéro.', 'Mass send: editing a scenario while it runs shows a warning; “Continue with the new settings” applies them without starting over.'),
      item('Mass send : dès 2 copies d’un item choisies, ses autres copies s’encadrent en bleu et « Toutes les copies » les prend d’un clic ; nouveau groupe « En plusieurs exemplaires ».', 'Mass send: once 2 copies of an item are picked, its other copies get a blue outline and “All copies” takes them in one click; new “Multiple copies” group.'),
      item('Smart en value ne descend plus sous l’égalité (il tolérait −3 %).', 'Smart on value never goes below even anymore (it allowed −3%).')
    ]
  },
  {
    version: '2.20.1',
    title: item('Des scénarios qu’on retrouve', 'Scenarios you can find again'),
    items: [
      item('Mes modèles : enregistre un scénario réglé et repars de lui en un clic.', 'My presets: save a tuned scenario and start from it in one click.'),
      item('« En cours » ou « En pause » sur chaque scénario ; la page s’ouvre sur celui qui tourne.', '“Running” or “Paused” on each scenario; the page opens on the one that is running.'),
      item('Chaque scénario dit ce qu’il fait, prend un nom libre, et se duplique d’un clic.', 'Each scenario says what it does, gets a free name, and can be duplicated in one click.')
    ]
  },
  {
    version: '2.20.0',
    title: item('Le Mass send passe en pilote automatique', 'Mass send goes on autopilot'),
    items: [
      item("Flip de projecteds en Smart repensé : ta win en value, sa win au RAP, avec un curseur « partage du gain ».",
        "Smart projected flips reworked: your win in value, their win in RAP, with a “gain split” slider."),
      item("Replis automatiques : Free upgrade puis Downgrade RAP quand le flip ne trouve rien. Smart relâche ses exigences plutôt que de sauter un joueur.",
        "Automatic fallbacks: Free upgrade then RAP downgrade when the flip finds nothing. Smart relaxes rather than skipping a player."),
      item("Profile discovery en continu, limite Roblox de 100 trades par jour gérée, code 2FA dans une fenêtre.",
        "Continuous Profile discovery, Roblox's 100 trades a day handled, 2FA code in a window."),
      item("Tri par Rolimon's avant Roblox : beaucoup moins de « HTTP 429 » et de joueurs sautés.",
        "Rolimon's pre-sort before Roblox: far fewer “HTTP 429” and skipped players."),
      item("Stats du jour, et un journal qui explique chaque joueur sauté.",
        "Today's stats, and a log that explains every skipped player."),
      item("L'extension s'appelle simplement « RoNote » ; popup plus propre au clavier.",
        "The extension is now simply “RoNote”; cleaner popup keyboard handling.")
    ]
  },
  {
    version: '2.19.13',
    title: item('Le compteur des trades envoyés, et le Studio Flex', 'The sent trades counter, and the Flex Studio'),
    items: [
      item("Mass send : deux envois en parallèle avec RoNote Elite, un onglet par envoi. Ils se relaient sur ton compte, ne contactent pas le même joueur et font pause ensemble si Roblox freine.",
        "Mass send: two runs at once with RoNote Elite, one tab per run. They take turns on your account, never contact the same player, and pause together if Roblox slows you down."),
      item("Mass send : rien ne part sans le « oui » de Roblox. Un joueur que Roblox ne confirme pas est sauté ; un refus qui vient de ton compte met l'envoi en pause, avec l'explication.",
        "Mass send: nothing goes out without Roblox's OK. A player Roblox doesn't confirm is skipped; a refusal that comes from your own account pauses the run, with the reason."),
      item("Mass send : tes projecteds tournent. Parmi ceux qui collent à ton prix, RoNote envoie celui qu'il a le moins envoyé, au lieu du même à tout le monde.",
        "Mass send: your projecteds take turns. Among those that fit your price, RoNote sends the one it has sent least, instead of the same one to everyone."),
      item("Mass send : « Le même prix pour tous mes projecteds », un seul réglage pour tous (coché d'office) ; décoché, chacun a le sien.",
        "Mass send: “Same price for all my projecteds”, one setting for all of them (on by default); untick it to price each one."),
      item("Mass send : « Lancer en confirmant » (mode développeur). Chaque trade attend ton clic sur « Envoyer » ou « Passer » avant de partir. Le bouton Tester est retiré.",
        "Mass send: “Launch with confirmation” (developer mode). Every trade waits for you to click “Send” or “Skip” before it goes out. The Test button is gone."),
      item("Mass send : la source « Derniers owners actifs » et son réglage « vus en ligne depuis moins de N jours » sont visibles d'emblée.",
        "Mass send: the “Latest active owners” source and its “seen online within N days” setting are visible right away."),
      item("Zoom d'un trade : « Copier l'image » pour le coller dans Discord, « Vous donnez » au-dessus, et plus d'expiration sur un trade terminé.",
        "Trade zoom: “Copy the image” to paste it into Discord, “You give” on top, and no more expiry on a finished trade."),
      item("Mass send : Stop et Pause obéissent tout de suite, même au milieu d'un tour : plus aucun trade ne part après Stop.",
        "Mass send: Stop and Pause take effect at once, even mid-round: no trade goes out after Stop anymore."),
      item("Réglages : les nombres se règlent avec − et +, avec leur unité ; l'interface se choisit en deux boutons ; Sauvegarde rangée en trois blocs.",
        "Settings: numbers are set with − and +, with their unit; the interface is picked with two buttons; Backup sorted into three blocks."),
      item("Réglages › Valeurs refait : la base de calcul en trois cartes et le seuil spéculatif au curseur.",
        "Settings › Values redone: the calculation basis as three cards and the speculative threshold as a slider."),
      item("Code 2FA automatique : une pastille Verrouillé / Ouvert, et tu choisis quand il se reverrouille (15 min à la fermeture du navigateur), avec l'option de prolonger à chaque code.",
        "Automatic 2FA code: a Locked / Open badge, and you choose when it locks again (15 min up to browser close), with the option to extend with each code."),
      item("Réglages sur toute la largeur : le menu collé à gauche, les cartes sur deux colonnes quand l'écran le permet, et des lignes qui s'adaptent à l'écran, au zoom et au panneau latéral.",
        "Settings use the full width: the menu sticks to the left, cards sit in two columns when the screen allows, and lines adapt to the screen, the zoom and the side panel."),
      item("Réglages › Alertes : chaque alerte a son son sur sa ligne, une seule ligne Son en haut (volume, Tester, tout couper), et la watchlist a maintenant son son.",
        "Settings › Alerts: each alert has its sound on its own line, a single Sound line at the top (volume, Test, mute all), and the watchlist now has its own sound."),
      item("Les cinq notes d'un trade : une jauge du rouge au vert à la place de 1 à 5, et des notes tirées du son choisi pour l'alerte, en trois familles au choix.",
        "A trade's five ratings: a red-to-green gauge instead of 1 to 5, and ratings that are variants of the alert's own sound, in three families to pick from."),
      item("Vérification toutes les 5 secondes : les trades reçus sont lus à chaque fois, le reste toutes les 15 s, pour autant de requêtes qu'à 10 s.",
        "Check every 5 seconds: received trades are read every time, the rest every 15 s, for as many requests as at 10 s."),
      item("Réglages : une section Synchronisation, où l'on choisit ce qui voyage entre tes PC (réglages, joueurs et watchlist, notifications, authentificateur). Une mise à jour garde tout comme avant.",
        "Settings: a Sync section, where you choose what travels between your PCs (settings, players and watchlist, notifications, authenticator). Updating keeps everything as before."),
      item("Réglages : l'état de RoNote en haut de la page est plus lisible, avec une ligne d'état, quatre chiffres et les détails techniques repliés.",
        "Settings: RoNote's status at the top of the page is easier to read, with a status line, four numbers and the technical details folded away."),
      item("Watchlist : comme sur Discord, plus de prix cible. Une notification part quand le best price d'un item bouge nettement, à la hausse comme à la baisse, et à chaque vente de l'item. Les deux se règlent dans les réglages.",
        "Watchlist: like on Discord, no more target price. You get a notification when an item's best price moves clearly, up or down, and on every sale of the item. Both can be set in the settings."),
      item("Contribution Neuronal : un trade refusé ne fait plus perdre son lot, les trades sans détail partent aussi, l'envoi reprend vite après une coupure, et les meilleurs prix déjà lus sont partagés (item et prix seulement).",
        "Neuronal contribution: a rejected trade no longer loses its whole batch, trades without a detail are sent too, sending resumes quickly after an outage, and the lowest prices already read are shared (item and price only)."),
      item("Outils Premium : en défilant, les fiches ne passent plus au-dessus ni à travers l'en-tête de la liste.",
        "Premium tools: while scrolling, cards no longer show above or through the list header."),
      item("Filtres de Profils et de Deals refaits : une feuille flottante qui s'ouvre en douceur, des interrupteurs, et une puce par filtre actif (un clic le retire).",
        "Profiles and Deals filters redone: a floating sheet that opens smoothly, switches, and one chip per active filter (one click removes it)."),
      item("Popup : le menu « Plus » disparaît : la pause et la barre latérale sont des boutons de l'en-tête, le mode anonyme et « Mes trades » sont dans la feuille du compte.",
        "Popup: the “More” menu is gone: pause and the side panel are header buttons, anonymous mode and “My trades” are in the account sheet."),
      item("Popup : l'état de la surveillance et l'heure des values descendent dans le pied, devenu barre d'état.",
        "Popup: the monitoring status and the values time move down to the footer, now a status bar."),
      item("Outils Premium : la rangée des six onglets en tête de chaque outil devient « ‹ Premium / nom de l'outil », qui ramène au sommaire.",
        "Premium tools: the row of six tabs at the top of each tool becomes “‹ Premium / tool name”, which leads back to the overview."),
      item("Popup : une poignée, tout à gauche du bandeau, s'ouvre en bouton quand on l'approche et replie le rail : ses entrées filent vers le bouton, la page glisse à sa place. Un second clic le ressort.",
        "Popup: a handle at the far left of the band opens into a button as you approach and folds the rail: its entries fly to the button and the page slides into its place. A second click brings it back."),
      item("Popup : le bandeau et le rail forment un seul cadre en L autour de la page, avec un coin arrondi.",
        "Popup: the band and the rail form a single L-shaped frame around the page, with a rounded corner."),
      item("Trade ads et Pile ou face rejoignent le sommaire Premium (épinglables comme les autres) ; le bloc « Outils » de l'accueil disparaît.",
        "Trade ads and Coin flip join the Premium overview (pinnable like the others); the “Tools” block on Home is gone."),
      item("Accueil : « Portefeuille › » au coin de la carte de ta valeur ouvre l'onglet Portefeuille.",
        "Home: “Portfolio ›” at the corner of your value card opens the Portfolio tab."),
      item("Pied du popup : le bouton Discord devient « Rejoins le Discord », en bleu plein.",
        "Popup footer: the Discord button becomes “Join the Discord”, in solid blue."),
      item("Premium : une épingle sur chaque carte du sommaire range l'outil sur le rail, dans un tiroir sous l'étoile (quatre au plus). Une flèche replie et déplie le tiroir.",
        "Premium: a pin on each card of the overview puts the tool on the rail, in a drawer under the star (four at most). An arrow folds and unfolds the drawer."),
      item("Premium : le sommaire prend les couleurs de ton rang Neuronal (Elite, Insider, Tracker), et la pastille de chaque icône dit si l'outil est Premium (pleine), Freemium (cerclée) ou gratuit (neutre).",
        "Premium: the overview takes the colours of your Neuronal rank (Elite, Insider, Tracker), and each icon tile says whether the tool is Premium (filled), Freemium (ringed) or free (plain)."),
      item("Mass send est marqué « Freemium » (pastille cerclée) : il s'utilise sans abonnement, certains modèles sont réservés à Elite.",
        "Mass send is marked “Freemium” (ringed tile): it works without a subscription, some templates are Elite only."),
      item("Popup : le pied ne répète plus le nombre de trades suivis, déjà sur la pastille d'Envoyés.",
        "Popup: the footer no longer repeats the number of tracked trades, already on the Sent badge."),
      item("Popup : un bandeau en haut sur toute la largeur, avec ton compte (portrait, pseudo) dans une capsule qui ouvre les comptes.",
        "Popup: a full-width band at the top, with your account (portrait, username) in a capsule that opens the accounts."),
      item("Jeux favoris sur le rail : un jeu montre sa vignette, plusieurs se groupent dans un carré qui s'ouvre pour choisir, ajouter ou retirer.",
        "Favorite games on the rail: one game shows its thumbnail, several group into a square that opens to pick, add or remove."),
      item("Un objet qui n'est plus dans l'inventaire de son propriétaire est marqué sur la carte du trade (pointillés rouges) et dans le zoom (« Parti »), plus seulement dans la contre-offre.",
        "An item that is no longer in its owner's inventory is marked on the trade card (red dashes) and in the zoom (“Gone”), not only in the counter-offer."),
      item("Accueil : trois compteurs sur les dernières 24 h (Reçus, Envoyés, Terminés). Celui que tu touches choisit le bloc dessous : l'offre à traiter, la limite d'envois et tes trades suivis, ou les derniers trades conclus.",
        "Home: three counters over the last 24 h (Inbound, Outbound, Completed). The one you tap picks the block below: the offer to handle, the send limit and your tracked trades, or the latest completed trades."),
      item("Mass send se range dans Premium, sous les six outils : il quitte le rail et le menu.",
        "Mass send now lives in Premium, below the six tools: it leaves the rail and the menu."),
      item("Premium : un sommaire en six cartes (Profils, Deals, Mes items, Value changes, Watchlist, Rolimon's), avec une phrase par outil, une étoile pour ceux des abonnés et « Gratuit » pour les autres.",
        "Premium: a six-card overview (Profiles, Deals, My items, Value changes, Watchlist, Rolimon's), one line per tool, a star for subscriber tools and “Free” for the others."),
      item("Popup : la navigation passe sur un rail à gauche (Accueil, Reçus, Envoyés, Terminés, Portefeuille, Premium, puis Plus, Journal et Réglages). Le popup s'élargit pour lui, les pages gardent leur largeur.",
        "Popup: navigation moves to a rail on the left (Home, Inbound, Outbound, Completed, Portfolio, Premium, then More, Journal and Settings). The popup widens for it, pages keep their width."),
      item("Un trade qui arrive pendant que le popup est ouvert glisse dans la liste avec un halo, au lieu d'apparaître d'un coup.",
        "A trade that arrives while the popup is open slides into the list with a glow, instead of popping in."),
      item("Popup rangé : le menu ne garde que ce qui n'a pas d'onglet (Outils, puis RoNote avec Réglages et la barre latérale) ; Profils, Deals et Values sont dans l'onglet « Premium » ; l'en-tête n'a plus que Vérifier et Envoyer un trade.",
        "Tidier popup: the menu only keeps what has no tab (Tools, then RoNote with Settings and the sidebar); Profiles, Deals and Values live in the “Premium” tab; the header only has Check now and Send a trade."),
      item("Contre-offre : chaque côté dans son cadre, avec ses Robux en pied et ce que tu touches après la taxe. Un objet parti est repéré par son exemplaire exact : marqué en rouge même si le joueur en garde d'autres copies.",
        "Counter-offer: each side in its own frame, with its Robux at the bottom and what you get after the fee. A gone item is spotted by its exact copy: marked red even when the player still holds other copies."),
      item("Réglages : une page par rubrique au lieu d'un long défilement, et toutes les alertes sur une seule page : une ligne par événement, avec son interrupteur, son son et ses options juste dessous.",
        "Settings: one page per section instead of one long scroll, and every alert on a single page: one line per event, with its switch, its sound and its options right below."),
      item("Accueil : la meilleure offre en attente en vraie carte sous le portefeuille, et une section Outils (Mass send, Journal, Profils, Deals, Trade ads…) sans rien à déplier. Un bouton Menu en haut à droite explique chaque outil en une ligne.",
        "Home: the best pending offer as a real card under your portfolio, and a Tools section (Mass send, Journal, Profiles, Deals, Trade ads…) with nothing to unfold. A Menu button at the top right explains each tool in one line."),
      item("Notifications : un projected reçu ne compte plus à son RAP gonflé (« Piège projected ») ; un petit gain sonne neutre ; filtre Gain minimum ; une alerte quand un de tes items est vendu ; les deals Rolimon's sous tes critères en notification.",
        "Notifications: a projected received no longer counts at its inflated RAP (“Projected trap”); a small win sounds neutral; a Minimum gain filter; an alert when one of your items sells; Rolimon's deals matching your criteria as notifications."),
      item("Plus léger : un passage sans nouveauté n'écrit presque plus rien, un nouveau trade n'écrit que sa fiche ; avec la synchro, une vente ou un deal déjà montré sur l'autre PC ne sonne plus deux fois.",
        "Lighter: a check with nothing new writes almost nothing, a new trade writes only its own card; with sync on, a sale or deal already shown on your other PC no longer rings twice."),
      item("Portefeuille calculé depuis ton inventaire Roblox : un limited que Rolimon's ne cote pas compte maintenant au RAP. Moins de requêtes quand Rolimon's ne connaît pas ton compte.",
        "Portfolio computed from your Roblox inventory: a limited Rolimon's does not rate now counts at its RAP. Fewer requests when Rolimon's does not know your account."),
      item("Portefeuille : la value et le RAP s'affichent ensemble d'office. Deals : le compteur ne sort plus du cadre, des cartes plus sobres, et le pseudo du vendeur n'est plus coupé sur les ventes contre Robux.",
        "Portfolio: value and RAP are shown together by default. Deals: the counter no longer overflows, cleaner cards, and the seller's name is no longer cut off on Robux sales."),
      item("Code de vérification : si ton code est accepté mais que Roblox refuse le trade pour une autre raison, le message le dit (« Ton code est bon, mais Roblox refuse le trade : … »).",
        "Verification code: if your code is accepted but Roblox refuses the trade for another reason, the message says so (“Your code is fine, but Roblox refuses the trade: …”)."),
      item("Portefeuille : il s'affiche tout de suite après l'installation. Si Rolimon's ne connaît pas encore ton compte (ou si ton inventaire est privé), RoNote le calcule depuis ton inventaire Roblox, au lieu d'afficher « N/A ».",
        "Portfolio: it shows up right after installing. If Rolimon's doesn't know your account yet (or your inventory is private), RoNote computes it from your Roblox inventory instead of showing “N/A”."),
      item("Visages et bundles : des items comme les autres. Plus de contour violet, de pastille « N visages » ni de filtre « Visages » ; leur cote et leur vignette ne changent pas.",
        "Faces and bundles: items like any other. No more purple outline, “N faces” chip or “Faces” filter; their value and thumbnail are unchanged."),
      item("Studio Flex : des vidéos bien plus nettes, encodées image par image (60 images/s, sans saccade), un choix de qualité (Discord sous 10 Mo, HD, Max) et un nouveau bouton Télécharger.",
        "Flex Studio: much sharper videos, encoded frame by frame (60 fps, no stutter), a quality choice (Discord under 10 MB, HD, Max) and a new Download button."),
      item("Studio Flex : la bordure de la carte au choix (Résultat, Verre, Or, Holo, Chroma, Éclat, Aucune) en trois épaisseurs, avec une lumière qui suit ta souris ; attrape la carte pour l'étirer ; la note du trade de S+ à F ; le Studio s'ouvre sans son.",
        "Flex Studio: pick the card border (Result, Glass, Gold, Holo, Chroma, Spark, None) in three thicknesses, with a light that follows your mouse; grab the card to stretch it; the trade grade from S+ to F; the Studio opens with no sound."),
      item("Studio Flex : tes photos se téléchargent aussi en vidéo ou en GIF (un léger flottement qui boucle), l'export s'annule d'une croix et fige le Studio le temps qu'il tourne ; le bouton trace sa progression tout autour de lui.",
        "Flex Studio: your photos also download as a video or a GIF (a gentle looping drift), the export can be cancelled with a cross and locks the Studio while it runs; the button traces its progress all around itself."),
      item("Studio Flex : Néon retiré, Hyperespace et Équaliseur refaits, et les quatre sons chantent un refrain, dans un mix plus proche du rap actuel.",
        "Flex Studio: Neon removed, Hyperspace and Equalizer redone, and the four sounds sing a hook, in a mix closer to today's rap."),
      item("Studio Flex : sept fonds animés refaits (Club, Or, Holo…), quatre sons composés pour RoNote, et tous tes imports gardés ; glisse des fichiers sur le Studio pour les importer, ou tout un pack (.zip ou dossier, 40 images, 40 vidéos et 40 sons).",
        "Flex Studio: seven redone animated backgrounds (Club, Gold, Holo…), four sounds made for RoNote, and all your imports kept; drop files on the Studio to import them, or a whole pack (.zip or folder, 40 images, 40 videos and 40 sounds)."),
      item("Studio Flex : un fond qui bouge se télécharge en vidéo ou en GIF, plus en image.", "Flex Studio: a moving background downloads as a video or a GIF, no longer as an image."),
      item("Popup : l'écart au RAP en étiquette sur chaque trade, des boutons Contre-offre et Refuser qui ne ratent plus, et la pastille des onglets qui ne se décale plus.",
        "Popup: the RAP gap as a tag on every trade, Counter and Decline buttons that no longer miss, and a tab highlight that no longer drifts."),
      item("Trades reçus et envoyés : un item qui n'est plus dans l'inventaire de son propriétaire est entouré de pointillés rouges.",
        "Inbound and outbound trades: an item no longer in its owner's inventory gets a red dashed outline."),
      item("Mass send : le prix Smart du Projected flip te fait gagner en value, en RAP, ou les deux à la fois.",
        "Mass send: the Projected flip Smart price wins you value, RAP, or both at once."),
      item("Mass send : Projected flip et Free upgrade deviennent des modèles RoNote Elite.", "Mass send: Projected flip and Free upgrade become RoNote Elite presets."),
      item("Mass send : Free upgrade. Plusieurs de tes items RAP contre un item à value : un overpay au RAP pour lui, un gain en value pour toi.",
        "Mass send: Free upgrade. Several of your RAP items for one valued item: an overpay on RAP for them, a value win for you."),
      item("Extension plus légère : moins de travail en continu sur roblox.com, moins de réécritures du stockage, recherches du popup plus fluides.",
        "Lighter extension: less constant work on roblox.com, fewer storage rewrites, smoother popup searches."),
      item("Inventaires plus rapides : deux fois moins de requêtes à Roblox pour les lire.", "Faster inventories: half as many Roblox requests to read them."),
      item("Mass send : Projected flip habillé. Ton projected part avec quelques-uns de tes items, choisis par RoNote (hors exclusions), contre plusieurs items de son côté ; son prix vaut pour tout le trade.",
        "Mass send: dressed Projected flip. Your projected goes out with a few of your items, picked by RoNote (minus exclusions), against several items on their side; its price applies to the whole trade."),
      item("Mass send : sur Discord, chaque trade simulé devient une carte image : vignettes des items, value et RAP de chaque côté, ton bilan en grand et deux barres pour comparer.",
        "Mass send: on Discord, every simulated trade becomes an image card: item thumbnails, value and RAP on each side, your result in large and two bars to compare."),
      item("Mass send : branche un webhook Discord (bouton à côté de Tester) et chaque trade simulé arrive en direct dans ton salon, avec ses chiffres, puis le total à la fin du test.",
        "Mass send: connect a Discord webhook (button next to Test) and every simulated trade arrives live in your channel, with its numbers, then the total at the end of the test."),
      item("Mass send : bouton Tester. L'envoi tourne pour de vrai mais n'envoie rien : chaque trade qui serait parti s'affiche en carte (value et RAP de chaque item, ton bilan, ce que le joueur voit au RAP), à copier pour Discord. Projected flip : nouveau prix Smart, le plus de value pour toi tant que le joueur gagne au RAP.",
        "Mass send: Test button. The run goes for real but sends nothing: every trade that would have gone out shows as a card (value and RAP of each item, your result, what the player sees in RAP), to copy for Discord. Projected flip: new Smart price, the most value for you as long as the player wins in RAP."),
      item("Mass send : nouveau modèle Projected flip. Tous tes projecteds s'affichent, et pour chacun tu choisis : perte acceptée (ex. 2 000), égal ou overpay, en value ou en RAP. RoNote envoie un projected par trade, à son prix.",
        "Mass send: new Projected flip template. All your projecteds are listed, and for each you choose: accepted loss (e.g. 2,000), even or overpay, in value or in RAP. RoNote sends one projected per trade, at its price."),
      item("Mass send : la fiche d'un bloc s'ouvre au centre (double-clic, Entrée ou « Régler »), avec les étapes du scénario, Précédent / Suivant et les réglages rarement utiles repliés. Nouveau Guide : ce qu'est le Mass send, un premier envoi pas à pas, chaque bloc expliqué, un lexique et les raccourcis.",
        "Mass send: a block's panel opens in the centre (double-click, Enter or “Settings”), with the scenario's steps, Previous / Next and the rarely used settings folded away. New Guide: what Mass send is, a first send step by step, every block explained, a glossary and the shortcuts."),
      item("Mass send : la toile refaite. Glisse le fond pour choisir plusieurs blocs, puis déplace-les, duplique-les, aligne-les ou retire-les ensemble. Copier-coller, double-clic pour ajouter un bloc, mini-carte, et ? pour tous les raccourcis clavier.",
        "Mass send: the canvas reworked. Drag the background to pick several blocks, then move, duplicate, align or remove them together. Copy and paste, double-click to add a block, a minimap, and ? for every keyboard shortcut."),
      item("Code 2FA automatique en un clic : le cadenas en haut du popup déverrouille la clé avec ton mot de passe RoNote, affiche le code du moment (Copier) et la reverrouille, sans passer par les réglages.",
        "Automatic 2FA code in one click: the lock at the top of the popup unlocks the key with your RoNote password, shows the current code (Copy) and locks it again, without going to the settings."),
      item("Activer le code 2FA à côté de Roblox : la page Sécurité de Roblox s'ouvre dans un onglet et l'assistant de RoNote dans la barre latérale, pour faire les deux en même temps.",
        "Set up the 2FA code next to Roblox: Roblox's Security page opens in a tab and RoNote's assistant in the side panel, so you do both at the same time."),
      item("Mass send : nouveau bloc Authentificateur. Lié une fois avec ton mot de passe RoNote, il remplit le code 2FA quand Roblox le demande, et l'envoi continue au lieu de se mettre en pause.",
        "Mass send: new Authenticator block. Linked once with your RoNote password, it fills in the 2FA code when Roblox asks, and the run goes on instead of pausing."),
      item("Flex refait de zéro : un Studio dans un onglet, pour le Portefeuille, le Bilan du mois et Trade Flex. Aperçu en grand qui s'incline sous la souris, fond flouté en ambiance, blocs en verre dépoli.",
        "Flex rebuilt from scratch: a Studio in its own tab, for the Portfolio, the Monthly recap and Trade Flex. A big preview that tilts under the mouse, a blurred ambient background, frosted-glass panels."),
      item("Nouvelle galerie de fonds : photos, vidéos, des fonds animés propres à RoNote (Terminal, R$, Pluie de R$, Or, Carbone), et l'import d'une image, d'un GIF ou d'une vidéo. Les vignettes prennent de la profondeur au survol.",
        "New background gallery: photos, videos, animated backgrounds unique to RoNote (Terminal, R$, R$ rain, Gold, Carbon), and importing an image, a GIF or a video. Thumbnails gain depth on hover."),
      item("Export en image, en vidéo (MP4 ou WebM) ou en GIF. Le GIF est bien plus net (jusqu'à 760 px, 20 images/s, dégradés sans escaliers) et reste sous 10 Mo pour Discord.",
        "Export as an image, a video (MP4 or WebM) or a GIF. The GIF is much sharper (up to 760 px, 20 fps, smooth gradients) and stays under 10 MB for Discord."),
      item("De la musique sur les vidéos Flex : quatre sons libres de droit fournis, ou le tien (MP3, WAV, OGG, M4A), en choisissant le passage sur une timeline et le volume. La vidéo dure alors 20 s, avec un fondu à la fin. Ça marche aussi sur un fond fixe.",
        "Music on Flex videos: four royalty-free tracks included, or your own (MP3, WAV, OGG, M4A), picking the part on a timeline and the volume. The video then lasts 20 s, with a fade-out at the end. Works on a still background too."),
      item("Nouveau format TikTok · 9:16 (1080 × 1920) : le fond en plein écran qui bouge, un halo, un reflet, ta carte au milieu sous un grand titre.",
        "New TikTok · 9:16 format (1080 × 1920): a moving full-screen background, a glow, a shine, your card in the middle under a big title."),
      item("Option « Afficher mon pseudo » sur la carte (désactivée par défaut, jamais sur une carte anonyme).",
        "“Show my username” option on the card (off by default, never on an anonymous card)."),
      item("La carte du Portefeuille suit la période choisie dans le popup, en direct, et se choisit aussi dans le Studio.",
        "The Portfolio card follows the period picked in the popup, live, and can be picked in the Studio too."),
      item("Roblox ne se relance plus tout seul : une page de lancement de jeu restée ouverte relançait le jeu à chaque rechargement (et à chaque mise à jour de RoNote). Seul un vrai clic lance un jeu.",
        "Roblox no longer relaunches by itself: a game launch page left open relaunched the game on every reload (and on every RoNote update). Only a real click launches a game."),
      item("Studio Flex : le fond animé « R$ » ne fait plus ramer toute la page, et la grille des fonds ne déborde plus dans le Studio Avatar.",
        "Flex Studio: the animated “R$” background no longer slows the whole page down, and the background grid no longer overflows in the Avatar Studio."),
      item("Contre-offre : si le joueur n'a pas Roblox Premium, RoNote le dit à la place de la case Robux de son côté.",
        "Counter offer: if the player doesn't have Roblox Premium, RoNote says so instead of showing the Robux box on their side."),
      item("Studio Flex : chaque téléchargement a son propre nom (date et heure).",
        "Flex Studio: every download gets its own name (date and time)."),
      item("Trade Flex : le serial n'est plus collé au nom de l'objet, il est en pastille sur la vignette (interrupteur « Serials » dans le Studio).",
        "Trade Flex: the serial is no longer glued to the item name, it sits as a badge on the thumbnail (“Serials” switch in the Studio)."),
      item("Code 2FA automatique : il se remplit tout seul. Option « Remplir le code tout seul » : tape ton mot de passe une fois, puis RoNote met le code dans RoNote et sur roblox.com. Bouton Copier sur le code de « Tester ».",
        "Automatic 2FA code: it fills itself in. “Fill in the code by itself” option: type your password once, then RoNote enters the code in RoNote and on roblox.com. Copy button on the “Test” code."),
      item("Code 2FA automatique : activation refaite en étapes guidées, avec le code à taper chez Roblox et un QR code pour mettre la clé aussi sur ton téléphone.",
        "Automatic 2FA code: setup rebuilt as guided steps, with the code to type at Roblox and a QR code to put the key on your phone too."),
      item("Compteur des trades envoyés corrigé : les contre-offres ne comptent plus dans les 100 par 24 h.",
        "Sent trades counter fixed: counter offers no longer count toward the 100 per 24 h."),
      item("Synchro entre tes PC refaite : chaque réglage voyage seul, un PC resté éteint n'écrase plus tes changements faits ailleurs, rien ne se perd si RoNote s'endort. « Remplissage auto » se synchronise aussi.",
        "Sync between your PCs rebuilt: each setting travels on its own, a PC that was off no longer overwrites changes made elsewhere, nothing is lost if RoNote falls asleep. “Auto fill” syncs too."),
      item("Code 2FA automatique : enregistre la clé de ton application d'authentification avec un mot de passe RoNote, et quand Roblox demande le code, tape ce mot de passe au lieu de sortir ton téléphone. La clé, toujours chiffrée, peut suivre sur tes autres PC par la synchro du navigateur.",
        "Automatic 2FA code: save your authenticator app's key with a RoNote password, and when Roblox asks for the code, type that password instead of reaching for your phone. The key, always encrypted, can follow you to your other PCs through the browser's sync."),
      item("Profils roblox.com : la carte RoNote refaite, aux couleurs de Roblox. Chiffres clés et boutons sur une ligne, courbe de value plus grande avec son point final, derniers trades plus lisibles, et ses plus gros limiteds en vignettes nettes. Suit le thème clair comme le sombre.",
        "roblox.com profiles: the RoNote card redone in Roblox's own style. Key numbers and buttons on one line, a bigger value chart with its end point, easier-to-read latest trades, and the top limiteds as crisp tiles. Follows the light theme as well as the dark one."),
      item("Le chat ne pousse plus la page : ouvert, il flotte en carte en bas à droite et se replie au premier clic ailleurs. Rangé aussi sur les pages que Roblox a refaites (l'éditeur d'avatar).",
        "The chat no longer pushes the page: when open it floats as a card in the bottom right and folds away on the first click elsewhere. Also tidied on the pages Roblox redid (the avatar editor)."),
      item("Studio Avatar : un studio photo pour ton avatar (photo de profil, bannière, story). Caméra 3D libre, la pose d'une emote (liste ou ID) ou celle de base, lumière, aura, étincelles, reflet, looks en un clic, filtres, tes propres images, export en image, vidéo ou GIF. Et la miniature Roblox se règle à côté.",
        "Avatar Studio: a photo studio for your avatar (profile picture, banner, story). Free 3D camera, an emote pose (list or ID) or the default one, lighting, aura, sparkles, reflection, one-click looks, filters, your own images, export as an image, video or GIF. Your Roblox thumbnail can be tuned next to it."),
      item("Accueil : une tuile « Trades envoyés · 24 h » montre où tu en es face à la limite de Roblox (100 par 24 h), combien il en reste et quand la prochaine place se libère.",
        "Home: a “Trades sent · 24 h” tile shows where you stand against Roblox's limit (100 per 24 h), how many are left and when the next slot frees up."),
      item("Sur roblox.com, la page d'envoi d'un trade montre le même compteur à côté du titre « Trade with … ».",
        "On roblox.com, the trade sending page shows the same counter next to the “Trade with …” title."),
      item("roblox.com/trades : le même compteur à côté du titre « Trades » (58 / 100), dans le style des boutons de Roblox.",
        "roblox.com/trades: the same counter next to the “Trades” title (58 / 100), styled like Roblox's own buttons."),
      item("Jeux rapides : un jeu favori ne se relance plus tout seul quand l'onglet se recharge. Le clic ouvre la page du jeu et le lance une seule fois.",
        "Quick games: a favourite game no longer relaunches by itself when the tab reloads. The click opens the game page and launches it once."),
      item("Trade ads : le champ Robux est sous l'aperçu de l'annonce, avec un bouton Max (50 % du RAP offert, le plafond de Rolimon's, recalculé à chaque envoi).",
        "Trade ads: the Robux field sits under the ad preview, with a Max button (50% of the offered RAP, Rolimon's cap, worked out again on every post)."),
      item("Messages privés : plus d'alerte pour un vieux message non lu qui revenait dans la liste des conversations de Roblox. Un message reçu PC éteint l'est toujours au rallumage.",
        "Private messages: no more alert for an old unread message coming back into Roblox's conversation list. A message received while the PC was off is still notified on restart.")
    ]
  },
  {
    version: '2.19.12',
    title: item('Trade ads réparés, mode anonyme complet', 'Trade ads fixed, full anonymous mode'),
    items: [
      item("Trade ads : « Connecte-toi d'abord » alors que tu es connecté, c'est réparé. RoNote demande l'accès à rolimons.com au clic pour voir ta session, sur tous les navigateurs (Chrome, Edge, Helium, Brave, Opera, Firefox), et dit quel site manque.",
        "Trade ads: “Sign in first” while you are signed in is fixed. RoNote asks for access to rolimons.com on click to see your session, on every browser (Chrome, Edge, Helium, Brave, Opera, Firefox), and says which site is missing."),
      item('Mass send : déplacer un bloc n’ouvre plus ses réglages, seul un vrai clic le fait. La toile est plus fluide : seuls les blocs qui changent sont redessinés.',
        'Mass send: moving a block no longer opens its settings, only a real click does. The canvas is smoother: only the blocks that change are redrawn.'),
      item('Mes items : un item déjà en vente au meilleur prix affiche ton prix avec « Meilleur prix ✓ » et un simple « Modifier le prix », au lieu de Vendre. Dépassé par quelqu’un, la ligne passe en orange et propose 1 R$ sous le nouveau best price.',
        'My items: an item already on sale at the best price shows your price with "Best price ✓" and a simple "Edit price", instead of Sell. If someone undercuts you, the row turns orange and suggests 1 R$ below the new best price.'),
      item('Mes items : une fenêtre de prix plus claire, avec une jauge (RAP, value, meilleur prix, ton prix) et des boutons rapides sous le meilleur prix : −1 R$, −5 %, −10 %, −15 %, −20 %.',
        'My items: a clearer price window, with a gauge (RAP, value, best price, your price) and quick buttons below the best price: −1 R$, −5%, −10%, −15%, −20%.'),
      item('Mass send : la toile refaite sur React Flow. Déplacement et zoom plus fluides, ronds verts ou rouges pendant qu’on relie, liaison déplaçable par son bout, barre de zoom avec curseur. Tes scénarios restent tels quels.',
        'Mass send: the canvas rebuilt on React Flow. Smoother moving and zooming, green or red ports while linking, links you can move by their end, a zoom bar with a slider. Your scenarios stay as they are.'),
      item("Mass send : un envoi plus sobre. Les trades fermés sont repérés avant de lire l'inventaire, un joueur qui a déjà un trade de toi en attente est sauté, une offre refusée parce que son item est parti est remontée une fois, et la pause s'allonge si Roblox freine encore. Le suivi montre le rythme, l'heure de fin et pourquoi des joueurs sont sautés.",
        "Mass send: leaner sending. Closed trades are spotted before reading the inventory, a player who already has a pending trade from you is skipped, an offer refused because their item was gone is rebuilt once, and the pause grows if Roblox keeps slowing down. The progress view shows the pace, the end time and why players were skipped."),
      item("Éditeur d'avatar : plus de 3 accessoires par type, à nouveau (jusqu'à 10). Roblox avait refait la page et la limite était revenue.",
        "Avatar editor: more than 3 accessories per type again (up to 10). Roblox had rebuilt the page and the limit was back."),
      item("Mode anonyme : ton pseudo et ton @nom ne restent plus visibles dans le nouveau menu de gauche de Roblox, et le solde du menu Robux est masqué aussi.",
        "Anonymous mode: your username and @name no longer show in Roblox's new left menu, and the balance in the Robux menu is hidden too."),
      item('Mass send : la colonne de gauche en onglets (Blocs, Scénarios, Modèles), sans barre de défilement envahissante.',
        'Mass send: the left column now uses tabs (Blocks, Scenarios, Presets), without an intrusive scrollbar.'),
      item("Mass send : des garde-fous contre les mistrades. Inventaire relu avant chaque envoi (plus d'item en hold), jamais de perte de value au-delà de ton minimum, pause sans values Rolimon's, et un trade envoyé qui devient perdant est annulé tout seul.",
        "Mass send: safeguards against mistrades. Inventory re-read before each send (no more items on hold), never a value loss beyond your minimum, a pause without Rolimon's values, and a sent trade that becomes a loss is cancelled automatically."),
      item("Mass send : la liste de joueurs se colle telle quelle (pseudos, IDs, liens, CSV, JSON), s'importe depuis un fichier, se copie, s'exporte et se nettoie des comptes bannis.",
        "Mass send: the player list can be pasted as is (usernames, IDs, links, CSV, JSON), imported from a file, copied, exported and cleaned of banned accounts."),
      item("Mass send : le modèle Flip refait. Tu choisis l'item à écouler et la perte acceptée en R$ (au pire / au mieux), une phrase dit ce que tu demandes en échange. Le bloc Profit compte en % ou en R$.",
        "Mass send: the Flip preset reworked. You pick the item to offload and the loss you accept in R$ (at worst / at best), and a sentence says what you ask for in return. The Profit block counts in % or in R$."),
      item('Mass send : le panneau de réglages d’un bloc refait, en cartes, avec un résumé en direct et des boutons − / +.',
        'Mass send: the block settings panel redesigned, in cards, with a live summary and − / + buttons.'),
      item("Mass send : un sélecteur d'items plein écran, avec recherche, tri et groupes tout faits (projecteds, avec value, RAP seulement…). « Tout mon inventaire » peut se limiter à un groupe.",
        'Mass send: a full-screen item picker, with search, sorting and ready-made groups (projecteds, with value, RAP only…). “All my inventory” can be limited to a group.'),
      item("Mass send : Partenaires récents se règle (genres de trade, période, minimum de trades, ordre, plafond) et montre qui correspond.",
        'Mass send: Recent partners is now configurable (kinds of trade, period, minimum trades, order, cap) and shows who matches.'),
      item("Mass send : nouveau bloc « Ne pas contacter » : ta liste de joueurs à éviter, et les bots de trade de Neuronal d'office.",
        'Mass send: new “Do not contact” block: your list of players to avoid, plus Neuronal’s trading bots by default.')
    ]
  },
  {
    version: '2.19.11',
    title: item('Palette par question', 'Palette by question'),
    items: [
      item("Mass send : les blocs rangés par question (à qui, quoi, à quelles conditions), et 11 blocs au lieu de 19.",
        "Mass send: blocks sorted by question (who, what, on what terms), and 11 blocks instead of 19."),
      item("Items donnés : « Tout mon inventaire » avec des exclusions. Les filtres de ce que tu reçois sont dans Items demandés.",
        "Items given: “My whole inventory” with exclusions. Filters on what you receive now live in Items requested.")
    ]
  },
  {
    version: '2.19.10',
    title: item('Photos des items et liaisons auto', 'Item photos and auto-linking'),
    items: [
      item("Mass send : les items choisis s'affichent en photos, et un bloc glissé se relie tout seul à la bonne place.",
        "Mass send: chosen items show as photos, and a dropped block links itself in the right place."),
      item("Trade ads : filtre par item proposé ou demandé. Chaque problème avant lancement a son bouton pour le régler.",
        "Trade ads: filter by offered or wanted item. Each pre-launch problem has a button to fix it.")
    ]
  },
  {
    version: '2.19.9',
    title: item('Items aléatoires et Trade ads', 'Random items and Trade ads'),
    items: [
      item("Mass send : un choix d'items plus compact (lignes fines + « Ajouter »), et un bloc Items aléatoires avec ses exceptions.",
        "Mass send: a more compact item picker (slim rows + “Add”), and a Random items block with exceptions."),
      item("Nouvelle source Trade ads (Deals), et des branches en arbre : une par réglage.",
        "New Trade ads (Deals) source, and tree branches: one per setting.")
    ]
  },
  {
    version: '2.19.8',
    title: item('Annuler / rétablir', 'Undo / redo'),
    items: [
      item("Mass send : Ctrl+Z annule, Ctrl+Y rétablit, avec deux flèches en bas de la toile.",
        "Mass send: Ctrl+Z undoes, Ctrl+Y redoes, with two arrows at the bottom of the canvas."),
      item("Le Mass send est dans les Outils du menu du compte, et Premium y est mis en avant.",
        "Mass send now sits in the account menu's Tools, with Premium highlighted there.")
    ]
  },
  {
    version: '2.19.7',
    title: item('Réglages en branches, Envoyer un trade', 'Settings as branches, Send a trade'),
    items: [
      item("Mass send : chaque réglage choisi sort en branche sous son bloc, et son × l'enlève. « Comment ça marche » tient dans un petit « ? ».",
        "Mass send: each setting you pick branches out under its block, and its × removes it. “How it works” now sits behind a small “?”."),
      item("Envoyer un trade : un bouton dans l'en-tête du popup (ou la touche T), tu tapes un pseudo et l'éditeur s'ouvre avec ce joueur.",
        "Send a trade: a button in the popup header (or the T key), type a username and the editor opens with that player.")
    ]
  },
  {
    version: '2.19.6',
    title: item('Mass send sur une toile', 'Mass send on a canvas'),
    items: [
      item("Mass send : les blocs se posent sur une toile et tu tires les liaisons toi-même, comme dans n8n.",
        "Mass send: blocks sit on a canvas and you draw the links yourself, like in n8n."),
      item("Choisis ta source de joueurs : liste définie, derniers owners actifs d'un item (Rolimons), Profile discovery par palier (ghost, rookie…) et valeur minimale.",
        "Pick your player source: a set list, an item's latest active owners (Rolimons), Profile discovery by tier (ghost, rookie…) and minimum value.")
    ]
  },
  {
    version: '2.19.5',
    title: item('Mass send en blocs', 'Block-built mass send'),
    items: [
      item("Mass send : une page où tu assembles ton envoi en blocs (items donnés, cibles, stratégie Projected mass ou Flip, value / RAP, profit min et max, rythme), avec un aperçu avant de lancer.",
        "Mass send: a page where you build your run from blocks (items given, targets, Projected mass or Flip strategy, value / RAP, min and max profit, pace), with a preview before launching."),
      item("Pendant l'envoi : un trade à la fois, journal en direct, pause, reprise et arrêt ; pause automatique sur la vérification en deux étapes ou une limite de Roblox.",
        "While sending: one trade at a time, live log, pause, resume and stop; automatic pause on two-step verification or a Roblox rate limit."),
      item("Une nouvelle version de RoNote s'annonce dans le popup, avec « Installer maintenant ».",
        "A new RoNote version shows up in the popup, with “Install now”.")
    ]
  },
  {
    version: '2.19.4',
    title: item('Envois plus directs', 'More direct sends'),
    items: [
      item("Envoyer, contre-offrir ou accepter un trade : après le premier envoi, RoNote passe tout de suite par l'onglet roblox.com, sans requête perdue.",
        "Sending, countering or accepting a trade: after the first send, RoNote goes straight through the roblox.com tab, with no wasted request.")
    ]
  },
  {
    version: '2.19.3',
    title: item('Plus de vieilles notifications', 'No more old notifications'),
    items: [
      item("Après une mise à jour depuis une 2.18, RoNote ne notifie plus d'un coup des dizaines de vieux trades terminés.",
        "After updating from a 2.18 version, RoNote no longer notifies dozens of old completed trades at once.")
    ]
  },
  {
    version: '2.19.2',
    title: item('Des Robux dans les trade ads', 'Robux in trade ads'),
    items: [
      item("Trade ads automatiques : tu peux offrir des Robux en plus des items (Rolimon's, 50 % du RAP offert au plus).",
        "Automatic trade ads: you can offer Robux on top of your items (Rolimon's, at most 50% of the offered RAP).")
    ]
  },
  {
    version: '2.19.1',
    title: item("L'envoi de trade remarche", 'Sending trades works again'),
    items: [
      item("Roblox a changé sa page de trade : envoyer, contre-offrir et accepter depuis RoNote remarchent, avec la même requête que le bouton de Roblox.",
        "Roblox changed its trade page: sending, countering and accepting from RoNote work again, with the same request as Roblox's own button."),
      item("La nouvelle vérification en deux étapes des trades est prise en charge : RoNote demande le code puis renvoie le trade.",
        "Roblox's new two-step verification for trades is supported: RoNote asks for the code, then sends the trade again."),
      item("Si Roblox bloque tes trades pour un temps, RoNote le dit avec la durée restante au lieu d'annoncer un envoi réussi.",
        "If Roblox blocks your trades for a while, RoNote says so with the time left instead of reporting a successful send.")
    ]
  },
  {
    version: '2.19.0',
    title: item('RoNote en allemand, grand ménage', 'RoNote in German, big cleanup'),
    items: [
      item("RoNote parle allemand : popup, réglages, notifications et textes ajoutés sur roblox.com. À choisir dans Réglages › Général › Langue.",
        "RoNote speaks German: popup, settings, notifications and the texts added on roblox.com. Pick it in Settings › General › Language."),
      item("Réglages : le menu de gauche va pile à la bonne section, sans glisser par les autres ; « Sur rolimons.com » rejoint « Roblox et Rolimon's » ; « Quoi de neuf » plus court.",
        "Settings: the left menu goes straight to the right section without sliding through the others; “On rolimons.com” joins “Roblox and Rolimon's”; shorter “What's new”."),
      item("Derniers trades (carte de profil et RoOp) : un item en plusieurs exemplaires affiche « ×2 », « ×3 »…",
        "Latest trades (profile card and RoOp): an item traded in several copies shows “×2”, “×3”…"),
      item("Accepter un trade qui contient un objet en hold est bloqué : Roblox le refuserait. L'objet porte une horloge.",
        "Accepting a trade with an item on hold is blocked: Roblox would decline it. The item shows a clock."),
      item("Tes contre-offres sont de nouveau suivies automatiquement : refus, contre et acceptation te sont notifiés.",
        "Your counter-offers are tracked automatically again: declines, counters and accepts are notified."),
      item("Pendant une limite de débit Roblox, un trade reçu n'est plus notifié vide puis oublié : il attend la fin de la pause.",
        "During a Roblox rate limit, an incoming trade is no longer notified empty and then forgotten: it waits for the pause to end."),
      item("Dizaines de petites corrections : bouton « Écouter » des sons, Échap dans l'éditeur, ajout rapide qui confondait deux noms proches, mode anonyme dans Mes items et Trade ads, watchlist et heures silencieuses, textes anglais.",
        "Dozens of small fixes: the sound “Play” button, Escape in the editor, quick add confusing similar names, anonymous mode in My items and Trade ads, watchlist and quiet hours, English texts."),
      item("Plus économe : les trade ads ne réveillent plus tout chaque minute, chaque requête a un délai maximal, les longues listes du popup ne dessinent que ce qui est visible.",
        "Lighter: trade ads no longer wake everything every minute, every request has a time limit, long popup lists only draw what is visible.")
    ]
  },
  {
    version: '2.18.19',
    title: item('Plus jamais d’objet en hold, mises à jour propres', 'No more held items, clean updates'),
    items: [
      item("Envoi rapide : un objet récent dont tous tes exemplaires sont en hold est grisé (« HOLD ») et ne s'ajoute plus au trade.",
        "Quick add: a recent item whose copies are all on hold is greyed out (“HOLD”) and can no longer be added to the trade."),
      item("Remplissage auto : seuls les items échangeables sont ajoutés au trade. Un item en hold est laissé de côté et signalé, au lieu de bloquer l'envoi.",
        "Auto fill: only tradable items are added to the trade. An item on hold is left out and named, instead of blocking the send."),
      item("Page d'accueil : la vidéo est plus naturelle. La souris se déplace comme une vraie main, les boutons s'allument à son passage, et la boucle repart en fondu.",
        "Welcome page: the video feels more natural. The mouse moves like a real hand, buttons light up as it passes, and the loop restarts with a fade."),
      item("Mise à jour plus propre : « Quoi de neuf » déplie toutes les versions sautées depuis la tienne, et les onglets Rolimon's ouverts sont rechargés comme ceux de Roblox.",
        "Cleaner updates: “What's new” expands every version you skipped since yours, and open Rolimon's tabs are reloaded like Roblox ones."),
      item("Jeux rapides : le jeu ne se relance plus tout seul. La page de lancement de Roblox se ferme dès qu'on change d'onglet.",
        "Quick joins: the game no longer relaunches on its own. Roblox's launch page closes as soon as you switch tabs.")
    ]
  },
  {
    version: '2.18.18',
    title: item('Messages privés, trade ads, RoOp refait', 'Private messages, trade ads, RoOp rebuilt'),
    items: [
      item("RoOp refait pour le web : une barre de recherche (item, joueur, « vs joueur »), des fiches avec courbe, onglets et actions (envoyer un trade, comparer avec moi, watchlist), sans commandes Discord.",
        "RoOp rebuilt for the web: one search bar (item, player, “vs player”), cards with a chart, tabs and actions (send a trade, compare with me, watchlist), no Discord commands."),
      item("Moins de « Trop de demandes » chez Neuronal : les requêtes sont comptées avant de partir, et après un refus l'extension attend la fin de la pause.",
        "Fewer “Too many requests” from Neuronal: requests are counted before they go out, and after a refusal the extension waits for the pause to end."),
      item("Trade ads plus fluides : chaque clic s'affiche tout de suite, la liste des items ne remonte plus en haut, les vignettes ne clignotent plus.",
        "Smoother trade ads: every click shows at once, the item list no longer jumps back to the top, thumbnails no longer flicker."),
      item("Trade ads : un item possédé en plusieurs exemplaires peut être offert plusieurs fois dans la même annonce (chaque clic en ajoute un, « ×2/4 » à côté du nom).",
        "Trade ads: an item you own several copies of can be offered several times in the same ad (each click adds one, “×2/4” next to the name)."),
      item("Messages privés Roblox en notification bureau : photo, nom, texte et nombre de non-lus, avec leur propre son (Réglages › Son) et un interrupteur (Réglages › Trades surveillés).",
        "Roblox private messages as desktop notifications: picture, name, text and unread count, with their own sound (Settings › Sound) and a switch (Settings › Watched trades).")
    ]
  },
  {
    version: '2.18.17',
    title: item('Profils Neuronal et Flex refait', 'Neuronal profiles and a new Flex'),
    items: [
      item("Onglet Profils : nouveau palier « expert » pour les joueurs Neuronal à plus de 500 annonces, qui n'avaient pas de fiche jusqu'ici.",
        "Profiles tab: a new expert tier for Neuronal players with more than 500 trade ads, who had no card until now."),
      item("Flex du portefeuille : le graphique devient un vrai graphique de cours (gagné en vert, perdu en rouge, plus haut et plus bas, dernier relevé sur l'axe, dates).",
        "Portfolio Flex: the chart becomes a real price chart (gains in green, losses in red, high and low, latest reading on the axis, dates)."),
      item("Cartes de profil : le Discord et le rang Neuronal d'un joueur s'affichent enfin.",
        "Profile cards: a player's Discord and Neuronal tier finally show up.")
    ]
  },
  {
    version: '2.18.16',
    title: item('Value changes et miniatures de l’avatar', 'Value changes and avatar thumbnails'),
    items: [
      item("Nouvel onglet Value changes : les dernières values revues par Rolimon's ou RoUtility, par jour, avec tes objets marqués.",
        "New Value changes tab: the latest values revised by Rolimon's or RoUtility, by day, with your items marked."),
      item("Menu du compte rangé : les vues en tuiles, les réglages du moment dessous.",
        "Tidier account menu: views as tiles, quick settings below."),
      item("Page avatar : personnalise la miniature de ton avatar (pose, champ de vision, rotation, distance), corps entier et tête.",
        "Avatar page: customize your avatar thumbnail (pose, field of view, rotation, distance), full body and head.")
    ]
  },
  {
    version: '2.18.15',
    title: item('Jeux rapides et values plus fraîches', 'Quick joins and fresher values'),
    items: [
      item("Reçus et conclus aujourd'hui : plus aucun trade de la journée oublié, même un jour chargé.",
        "Received and completed today: no trade of the day is missed anymore, even on a busy day."),
      item("Values Rolimon's relues toutes les 5 min au lieu de 15 : trades et alertes de réévaluation plus réactifs.",
        "Rolimon's values reloaded every 5 min instead of 15: trades and revaluation alerts react faster."),
      item("Jeux rapides : trois emplacements dans le pied du popup pour lancer un jeu en un clic.",
        "Quick join: three slots in the popup footer to launch a game in one click.")
    ]
  },
  {
    version: '2.18.14',
    title: item('Contre-offres sans objet en hold', 'Counter-offers without held items'),
    items: [
      item("Envoyer un trade : si le joueur n'accepte pas les trades, RoNote le dit tout de suite au lieu de te laisser composer pour rien.",
        "Sending a trade: if the player doesn't accept trades, RoNote says so right away instead of letting you build it for nothing."),
      item("L'aperçu d'un trade montre ses objets en tuiles, comme l'éditeur.",
        "A trade's preview shows its items as tiles, like the editor."),
      item("Contre-offre : quand tu as plusieurs exemplaires d'un objet, RoNote en prend un qui n'est pas en hold. Avant, c'est le plus récent qui partait — souvent celui qui sort d'un trade, donc bloqué — et Roblox refusait tout l'envoi (« One or more items in the trade are invalid »). Si tous les exemplaires sont en hold, l'objet est signalé et l'envoi attend.",
        "Counter-offer: when you own several copies of an item, RoNote now picks one that is not on hold. It used to send the newest copy — often the one just received in a trade, so held — and Roblox rejected the whole offer (“One or more items in the trade are invalid”). If every copy is on hold, the item is flagged and sending waits.")
    ]
  },
  {
    version: '2.18.13',
    title: item('Counter plus fluide', 'Smoother counters'),
    items: [
      item("L'écran de counter et d'envoi de Roblox ne rame plus : RoNote arrête de remesurer toute la page en boucle quand rien ne bouge.",
        "Roblox's counter and send screen no longer lags: RoNote stops re-measuring the whole page in a loop when nothing changes.")
    ]
  },
  {
    version: '2.18.12',
    title: item('Pages Roblox plus légères', 'Lighter Roblox pages'),
    items: [
      item("Les pages de Roblox chargent de nouveau vite : le chat rhabillé faisait recalculer toute la page à chaque changement, ce n'est plus le cas.",
        "Roblox pages load fast again: the restyled chat made the whole page recompute its styles on every change, it no longer does.")
    ]
  },
  {
    version: '2.18.11',
    title: item('RoOp refait', 'RoOp redone'),
    items: [
      item("Chat RoOp refait : le panneau s'élargit à l'ouverture, un accueil range les commandes en tuiles par thème (prix des items, joueurs et trades) avec tes dernières recherches, et chaque commande s'ouvre en formulaire (un champ par paramètre, avec un exemple) : plus besoin de connaître la syntaxe. En bas, « / » propose les commandes (flèches, Entrée). Chaque réponse garde sa question, avec ↻ pour la relancer.",
        "RoOp chat redone: the panel widens when it opens, a home screen lays out the commands as tiles by theme (item prices, players and trades) with your recent searches, and each command opens as a form (one field per parameter, with an example): no syntax to remember. At the bottom, “/” suggests commands (arrows, Enter). Each answer keeps its question, with ↻ to run it again.")
    ]
  },
  {
    version: '2.18.10',
    title: item('RoUtility sur tous les trades', 'RoUtility on every trade'),
    items: [
      item("Values RoUtility (mode « les deux ») : l'écart RoUtility s'affiche sur tous les trades, y compris ceux dont aucun objet n'est coté par RoUtility (il ne cote qu'environ 700 objets, les gros) ; un tel objet compte à sa value Rolimon's.",
        "RoUtility values (“both” mode): the RoUtility difference shows on every trade, including those where RoUtility values none of the items (it only values about 700, the big ones); such an item counts at its Rolimon's value.")
    ]
  },
  {
    version: '2.18.9',
    title: item('RoUtility de retour, plus compact', 'RoUtility back, more compact'),
    items: [
      item("Values RoUtility : l'écart RoUtility revient sur les trades terminés et partout où RoUtility cote un objet, même au prix de Rolimon's. Plus compact : sur la page d'un trade, la value RoUtility se met sur la ligne de celle de Rolimon's (sous chaque objet, et une seule ligne « Values » par côté) ; dans le popup, une seule fois par trade.",
        "RoUtility values: the RoUtility difference is back on completed trades and wherever RoUtility values an item, even at Rolimon's price. More compact: on a trade page the RoUtility value sits on the Rolimon's line (under each item, and a single “Values” line per side); in the popup, once per trade.")
    ]
  },
  {
    version: '2.18.8',
    title: item('Trade ads : un seul endroit', 'Trade ads: one place'),
    items: [
      item("Trade ads : le choix Arrêté / Ici / Sur le serveur est aussi en haut de la vue serveur (Ici reprend la main, Arrêté reprend puis coupe) : plus de bouton « Reprendre ici » à part. Les réglages passent derrière une petite roue en haut : sites en puces, rythme et durée sur le serveur, trois lignes.",
        "Trade ads: the Off / Here / On the server choice is also at the top of the server view (Here takes back over, Off takes back over then stops): no separate “Resume here” button any more. Settings sit behind a small gear at the top: sites as chips, pace and time on the server, three lines.")
    ]
  },
  {
    version: '2.18.7',
    title: item('Aléatoire en une tuile', 'Random as one tile'),
    items: [
      item("Trade ads : en mode Aléatoire, le côté « Tu offres » montre une grande tuile (4 items tirés à chaque envoi, parmi combien d'items) au lieu des items du dernier tirage, qui changent de toute façon. Les annonces partent toujours avec de vrais items.",
        "Trade ads: in Random mode, the “You offer” side shows one big tile (4 items drawn on every post, out of how many items) instead of the last draw's items, which change anyway. Ads still go out with real items.")
    ]
  },
  {
    version: '2.18.6',
    title: item('Trade ads refaits', 'Trade ads redone'),
    items: [
      item("Trade ads : un seul choix d'envoi en haut (Arrêté, Ici, Sur le serveur) à la place de l'interrupteur et de la carte « Pendant que tu dors », le prochain envoi de chaque site avec sa barre, l'éditeur de l'annonce et les réglages repliés (ils restent ouverts d'un clic à l'autre), une lune dans le journal pour ce que le serveur a publié.",
        "Trade ads: one sending choice at the top (Off, Here, On the server) instead of the switch and the “While you sleep” card, each site's next post with its bar, the ad editor and settings folded away (they stay open between clicks), a moon in the log for what the server posted."),
      item("Rythme malin : RoUtility toutes les 24 min (sa limite est de 60 annonces par jour : à 15 min, tout bloquait 9 h).",
        "Smart pace: RoUtility every 24 min (its limit is 60 ads a day: at 15 min everything was blocked for 9 h).")
    ]
  },
  {
    version: '2.18.5',
    title: item("Trade ads sur le serveur, accessoires empilés", "Trade ads on the server, stacked accessories"),
    items: [
      item("Trade ads sur le serveur : l'annonce part dès « Continuer sur le serveur » (le bouton montre le chargement), l'onglet devient une vue à part en lecture seule (prochain envoi par site, compteur du jour, annonce en ligne, journal) et seul « Reprendre ici » rend la main. Rythme malin : Rolimon's toutes les 26 min, les 55 annonces du jour.",
        "Trade ads on the server: your ad goes out as soon as you press “Continue on server” (the button shows it loading), the tab becomes its own read-only view (next post per site, today's count, live ad, log) and only “Resume here” hands it back. Smart pace: Rolimon's every 26 min, all 55 daily ads."),
      item("Chat de Roblox : le panneau s'ouvre en bas à droite (560 px au plus, la page se pousse, rien n'est recouvert ; replié, une pastille discrète en bas du bord, et les conversations repliées s'empilent au-dessus avec la photo du joueur), RoOp a sa photo de profil Discord, plus sobre et plus léger : rangées compactes, la présence en anneau autour de l'avatar (plus rien ne se chevauche), textes coupés proprement.",
        "Roblox chat: the panel opens at the bottom right (560 px at most, the page makes room, nothing is covered; folded, a discreet tab at the bottom of the edge, with folded conversations stacked above it showing the player's picture), RoOp shows its Discord profile picture, quieter and lighter: compact rows, presence as a ring around the avatar (nothing overlaps any more), text cut cleanly."),
      item("RoOp dans le chat (premium) : le bot de trade de Neuronal est épinglé en tête du chat ; on lui tape les mêmes commandes que sur Discord (/value, /fair, /inventory, /compare, /trades, /partners, /help…) et il répond avec les mêmes cartes. Contact local : rien ne part vers Roblox.",
        "RoOp in the chat (premium): Neuronal's trading bot is pinned at the top of the chat; type it the same commands as on Discord (/value, /fair, /inventory, /compare, /trades, /partners, /help…) and it answers with the same cards. A local contact: nothing goes to Roblox."),
      item("Éditeur d'avatar : les accessoires s'empilent directement dans l'éditeur de Roblox (jusqu'à 10 au lieu de 3 chapeaux et 1 par type). Le panneau RoNote sous l'avatar est retiré.",
        "Avatar editor: accessories stack right in Roblox's own editor (up to 10 instead of 3 hats and 1 per type). The RoNote panel under the avatar is removed.")
    ]
  },
  {
    version: '2.18.4',
    title: item('Proof sans Robux', 'Proof without Robux'),
    items: [
      item("Proof : « Cacher les Robux » montre le trade comme s'il n'en avait pas : ligne Robux cachée, totaux et values sans Robux, texte du proof sans Robux.",
        "Proof: “Hide Robux” shows the trade as if it had none: Robux line hidden, totals and values without Robux, proof text without Robux.")
    ]
  },
  {
    version: '2.18.3',
    title: item('Projected check dans RoNote, best price', 'Projected check in RoNote, best price'),
    items: [
      item("Projected (Elite) : survoler le badge projected d'une page de trade, ou cliquer pour l'épingler, donne le même conseil que /projected check sur Discord : combien donner en RAP, où commencer, ne jamais dépasser, avec une jauge face au RAP affiché.",
        "Projected (Elite): hover the projected badge on a trade page, or click to pin it, for the same advice as /projected check on Discord: how much RAP to give, where to start, never above, with a gauge against the RAP shown."),
      item("Fiche d'un item : le grand chiffre est le prix d'une pièce, la carte projected donne ce même conseil pour Elite, et une tuile Best price donne le prix le plus bas en vente avec les 5 revendeurs les moins chers.",
        "Item sheet: the big number is the price of one copy, the projected card gives that same advice for Elite, and a Best price tile gives the lowest price on sale with the 5 cheapest resellers.")
    ]
  },
  {
    version: '2.18.1',
    title: item("Clés d'essai et premium", "Trial keys and premium"),
    items: [
      item("Clés d'essai : le staff Neuronal peut offrir des clés d'essai Insider ou Elite (de 3 heures à 3 jours) ; elles s'utilisent dans Réglages › Neuronal et Premium, et l'accès se ferme tout seul à la fin.",
        "Trial keys: the Neuronal staff can give Insider or Elite trial keys (3 hours to 3 days); use them in Settings › Neuronal and Premium, and the access closes on its own at the end."),
      item("Premium : la Watchlist au-delà de 3 items, les Deals Rolimon's en direct, le profit sur Rolimon's et le proof en lot demandent Insider ou Elite.",
        "Premium: the Watchlist beyond 3 items, live Rolimon's deals, the profit on Rolimon's and batch proofs need Insider or Elite.")
    ]
  },
  {
    version: '2.18.0',
    title: item("Watchlist, Deals Rolimon's et synchro", "Watchlist, Rolimon's deals and sync"),
    items: [
      item("Éditeur d'avatar : sous l'avatar, ce que tu portes, tes accessoires à porter sans la limite de 3 par type (jusqu'à 10) et tes tenues RoNote.",
        "Avatar editor: under the avatar, what you wear, your accessories to wear without the 3-per-type limit (up to 10) and your RoNote outfits."),
      item("Bouton Proof : sous un trade terminé, un bouton « Proof » au style de Decline ouvre le panneau de proof.",
        "Proof button: under a completed trade, a “Proof” button styled like Decline opens the proof panel."),
      item("Watchlist : ajoute les items que tu veux avec un prix cible : RoNote te prévient dès que quelqu'un en vend un moins cher.",
        "Watchlist: add the items you want with a target price: RoNote tells you as soon as someone sells one for less."),
      item("Deals de Rolimon's : une nouvelle vue reprend rolimons.com/deals en direct : les items vendus sous leur RAP ou leur value.",
        "Rolimon's deals: a new view brings rolimons.com/deals live: items sold below their RAP or value."),
      item("Mon profit sur Rolimon's : sur ta page joueur Rolimon's, sous chaque item : ce que tu y as gagné ou perdu depuis que tu l'as.",
        "My profit on Rolimon's: on your Rolimon's player page, under each item: what you gained or lost on it since you got it."),
      item("My items : totaux en haut (revente, profit possible), recherche, tri par prix ou value, et les items que personne ne vend, prêts à mettre en vente.",
        "My items: totals on top (resale, possible profit), search, sort by price or value, and the items nobody sells, ready to list."),
      item("Synchroniser mes appareils : réglages, joueurs suivis et Watchlist partagés entre tes PC ; un trade notifié sur l'un ne sonne pas sur l'autre.",
        "Sync my devices: settings, followed players and Watchlist shared between your PCs; a trade notified on one doesn't ring on the other."),
      item("Composer un trade dans RoNote : le bouton Trade des Profils et des Deals ouvre l'éditeur de RoNote : les deux inventaires, l'écart en direct, l'envoi en deux clics (ou Ctrl+Entrée).",
        "Compose a trade in RoNote: the Trade button in Profiles and Deals opens RoNote's editor: both inventories, the live balance, sent in two clicks (or Ctrl+Enter)."),
      item("Envoyés, tout de suite : un trade envoyé, depuis RoNote ou depuis Roblox, apparaît aussitôt dans Envoyés, avec un bandeau « Trade envoyé · Voir ».",
        "Outbound, right away: a sent trade, from RoNote or from Roblox, shows up in Outbound at once, with a “Trade sent · View” banner."),
      item("Vérification en deux étapes : quand Roblox demande ton code (contre-offre, Accepter, envoi), tu le tapes dans RoNote et le trade part tout seul.",
        "Two-step verification: when Roblox asks for your code (counter, Accept, send), type it in RoNote and the trade goes through on its own."),
      item("Réglages réorganisés : le menu est rangé par familles (Alertes, Trading, Affichage, Compte), avec une section « Sur roblox.com » pour tout ce que RoNote ajoute au site.",
        "Settings reorganized: the menu is grouped into families (Alerts, Trading, Display, Account), with an “On roblox.com” section for everything RoNote adds to the site."),
      item("Recherche de joueur : le pseudo exact d'un joueur tapé dans la recherche Roblox apparaît en tête, avec présence, value, RAP, rang et vos trades, puis Profil, Trade et Rolimon's en un clic.",
        "Player search: a player's exact username typed in the Roblox search shows first, with presence, value, RAP, rank and your trades, then Profile, Trade and Rolimon's in one click."),
      item("Bouton Jouer : un bouton Jouer dans le coin de chaque jeu sur roblox.com lance le jeu sans ouvrir sa page.",
        "Play button: a Play button in the corner of every game on roblox.com launches it without opening its page."),
      item("Menu des amis : un menu ⋯ sur chaque ami : trade, Rolimon's, favori, copier le pseudo, retirer ou bloquer (avec confirmation).",
        "Friends menu: a ⋯ menu on each friend: trade, Rolimon's, favorite, copy the username, unfriend or block (with confirmation)."),
      item("Comptes de stockage : dans Profils, les comptes de stockage portent un badge, et un filtre permet de les exclure.",
        "Storage accounts: in Profiles, storage accounts carry a badge, and a filter can hide them."),
      item("Page d'accueil : À l'installation, une page d'accueil montre en vidéo comment épingler RoNote.",
        "Welcome page: on install, a welcome page shows in a short video how to pin RoNote."),
      item("roblox.com plus fluide : RoNote ne surveille plus les pages qui ne le concernent pas (jeux, avatar, accueil).",
        "Smoother roblox.com: RoNote no longer watches the pages it has nothing to do on (games, avatar, home).")
    ]
  },
  {
    version: '2.17.32',
    title: item('Relais sans limite', 'Relay with no limit'),
    items: [
      item("« Continuer sur le serveur » tourne par défaut sans limite : jusqu'à ce que tu reprennes ici ou que le site te déconnecte.",
        "“Continue on server” now runs with no limit by default: until you resume here or the site signs you out.")
    ]
  },
  {
    version: '2.17.31',
    title: item('Trade ads pendant que tu dors', 'Trade ads while you sleep'),
    items: [
      item("« Continuer sur le serveur » : le serveur Neuronal publie ton annonce avec les mêmes règles pendant que ton PC est éteint (4 à 24 h).",
        "“Continue on server”: the Neuronal server posts your ad with the same rules while your PC is off (4 to 24 h)."),
      item("« Reprendre ici » récupère le journal et les derniers tirages ; tes sessions Rolimon's et RoUtility sont effacées du serveur.",
        "“Resume here” brings back the log and latest draws; your Rolimon's and RoUtility sessions are erased from the server.")
    ]
  },
  {
    version: '2.17.30',
    title: item('Trade ads : demande aléatoire, RoUtility réparé', 'Trade ads: random request, RoUtility fixed'),
    items: [
      item("Demande aléatoire : des items tirés au hasard qui valent ce que tu offres, plus l'overpay choisi (0 à 50 %), nouveaux à chaque envoi.",
        "Random request: random items worth what you offer, plus the overpay you pick (0 to 50%), new ones on every post."),
      item("RoUtility publie de nouveau après la mise à jour du site, et sa limite du jour est respectée.",
        "RoUtility posts again after the site's update, and its daily limit is respected."),
      item("Après une mise à jour de RoNote : l'auto-post repart tout seul, les onglets Roblox en arrière-plan se rechargent, l'onglet ouvert propose « Recharger ».",
        "After a RoNote update: auto-post restarts on its own, background Roblox tabs reload, the open tab offers “Reload”."),
      item("Liste « Mes items » plus rapide sur les gros inventaires.", "Faster “My items” list on big inventories.")
    ]
  },
  {
    version: '2.17.29',
    title: item('Popup plus vivant', 'Livelier popup'),
    items: [
      item("Micro-animations : icônes qui réagissent au survol, boutons qui s'enfoncent, cartes qui se soulèvent, Profils et Deals qui entrent en cascade.",
        "Micro-animations: icons react on hover, buttons press in, cards lift, Profiles and Deals cascade in."),
      item("Focus clavier visible partout ; tout se coupe si le système demande moins d'animations.",
        "Visible keyboard focus everywhere; all of it turns off when the system asks for reduced motion.")
    ]
  },
  {
    version: '2.17.28',
    title: item('Nouvelles icônes', 'New icons'),
    items: [
      item("Toutes les icônes de l'extension viennent maintenant de Lucide : plus fines et plus cohérentes.",
        "Every icon in the extension now comes from Lucide: cleaner and more consistent.")
    ]
  },
  {
    version: '2.17.27',
    title: item('Filtres réparés', 'Filters fixed'),
    items: [
      item("Filtres : une case vide ne recouvre plus « Les deux / Possède / Cherche ».",
        "Filters: an empty box no longer covers « Both / Owns / Looking for »."),
      item("L'onglet Deals a le style des autres onglets ; la value d'inventaire est une pastille « Inv. ».",
        "The Deals tab looks like the other tabs; the inventory value is an « Inv. » pill.")
    ]
  },
  {
    version: '2.17.26',
    title: item('Deals plus faciles à trouver', 'Deals easier to find'),
    items: [
      item("Un onglet « Deals » bien visible dans la barre, à la place de la petite icône.",
        "A clearly visible « Deals » tab in the bar, instead of the small icon."),
      item("Filtres dépliés rangés : un panneau, une section par ligne avec son titre, plus rien de coupé.",
        "Expanded filters tidied: one panel, one titled section per line, nothing cut off.")
    ]
  },
  {
    version: '2.17.25',
    title: item('Profils et Deals plus clairs', 'Clearer Profiles and Deals'),
    items: [
      item("Cartes Profils et Deals refaites : nom lisible, value de l'inventaire, « Tu donnes / Tu reçois », logo Rolimon's.",
        "Profiles and Deals cards redone: readable name, inventory value, « You give / You get », Rolimon's logo."),
      item("Remplissage auto : une case dans les filtres décide si le bouton Trade remplit le trade.",
        "Auto fill: a box in the filters decides whether the Trade button fills the trade."),
      item("Les objets récents ne s'affichent plus que quand on compose un trade ou un counter.",
        "Recent items now only show while composing a trade or a counter.")
    ]
  },
  {
    version: '2.17.24',
    title: item("Badge Verified de Rolimon's", "Rolimon's Verified badge"),
    items: [
      item("Profils : « Non vérifié » sur les joueurs qui n'ont pas le badge Verified sur leur profil Rolimon's.",
        "Profiles: « Unverified » on players without the Verified badge on their Rolimon's profile.")
    ]
  },
  {
    version: '2.17.23',
    title: item('Items surveillés : Discord + RoNote', 'Watched items: Discord + RoNote'),
    items: [
      item("Le filtre par items de Profils est ton filtre « RoNote » de Profile discovery sur Discord : la même liste ici et là-bas, et tu reçois les DM quand un joueur correspond.",
        "The Profiles item filter is your « RoNote » Profile discovery filter on Discord: the same list here and there, and you get DMs when a player matches.")
    ]
  },
  {
    version: '2.17.22',
    title: item('Popup plus léger', 'Lighter popup'),
    items: [
      item("Le popup s'ouvre plus vite : pile ou face, trade ads, le partage d'image et la contre-offre ne se chargent qu'au moment où tu les ouvres.",
        "The popup opens faster: coin flip, trade ads, image sharing and the counter offer only load when you open them.")
    ]
  },
  {
    version: '2.17.21',
    title: item('Déjà tradé avec lui', 'Already traded with them'),
    items: [
      item("Profils et Deals : une pastille « Tradé ×n » (ou « Contacté ×n ») sur les joueurs que tu connais déjà, avec ton bilan au survol.",
        "Profiles and Deals: a « Traded ×n » (or « Contacted ×n ») badge on players you already know, with your net on hover.")
    ]
  },
  {
    version: '2.17.20',
    title: item('Préparer le trade', 'Prepare the trade'),
    items: [
      item("Deals et Profils : le bouton d'envoi ouvre la page d'échange avec les items déjà ajoutés des deux côtés (ce que tu donnes, ce que tu reçois).",
        "Deals and Profiles: the send button opens the trade page with the items already added on both sides (what you give, what you get)."),
      item("L'envoi rapide apparaît aussi sur l'écran de counter d'un trade reçu (/trades/…/counter).",
        "Quick add also shows on the counter screen of a received trade (/trades/…/counter).")
    ]
  },
  {
    version: '2.17.19',
    title: item('Filtrer par items', 'Filter by items'),
    items: [
      item("Profils, Deals et Robux : choisis un ou plusieurs items (suggestions du catalogue avec vignette et value) et le côté où ils doivent être (tu reçois / tu donnes, possède / cherche).",
        "Profiles, Deals and Robux: pick one or more items (catalog suggestions with thumbnail and value) and the side they must be on (you get / you give, owns / looks for)."),
      item("Les items choisis restent visibles en puces sous la barre, même filtres repliés ; un clic les retire.",
        "Picked items stay visible as chips under the bar, even with filters folded; one click removes them.")
    ]
  },
  {
    version: '2.17.18',
    title: item('Cartes plus compactes', 'Tighter cards'),
    items: [
      item("Cartes de trades plus compactes : l'écart en valeur et en % dans la pastille d'en-tête, une ligne d'objets, les étiquettes sur une ligne. Le détail complet reste dans le zoom.",
        "Tighter trade cards: the gap in value and % in the header pill, one row of items, tags on one line. The full detail stays in the zoom."),
      item("Profils et Deals : filtres repliés derrière un bouton « Filtres » (avec le nombre de filtres actifs), fiches d'une ligne d'en-tête avec les actions en petits boutons, vignettes plus petites.",
        "Profiles and Deals: filters folded behind a « Filters » button (with the number of active filters), one-line card headers with the actions as small buttons, smaller tiles.")
    ]
  },
  {
    version: '2.17.17',
    title: item('Envoi rapide', 'Quick add'),
    items: [
      item("Plusieurs copies : chaque clic en ajoute une de plus, un clic droit en retire une ; un compteur vert dit combien sont dans ton offre.",
        "Several copies: each click adds one more, a right-click removes one; a green counter shows how many are in your offer."),
      item("Plus rapide : des clics rapides s'enchaînent sans relancer la recherche.",
        "Faster: quick clicks chain without searching again."),
      item("Aussi quand tu contres un trade : la ligne de tes objets récents apparaît sur l'écran de counter, et le counter envoyé rejoint la liste.",
        "Also when you counter a trade: your recent items row shows on the counter screen, and the sent counter joins the list."),
      item("Les vignettes portent un mini badge Projected (à la couleur de tes réglages) et une marque pour un objet rare ; nom, value et nombre de fois s'affichent dans la ligne au survol.",
        "Tiles carry a mini Projected badge (in your settings' colour) and a mark for a rare item; name, value and count show in the row on hover."),
      item("Un objet déjà dans ton offre est coché et atténué ; un second clic le retire.",
        "An item already in your offer is ticked and dimmed; a second click removes it."),
      item("La liste reprend aussi tes trades déjà envoyés (en cours, refusés, expirés), pas seulement ceux envoyés depuis l'activation.",
        "The list now also picks up the trades you already sent (open, declined, expired), not just those sent since you turned it on."),
      item("Un clic ajoute l'objet même s'il n'est pas sur la page affichée de ton inventaire : RoNote le cherche pour toi.",
        "One click adds the item even when it isn't on the shown page of your inventory: RoNote searches for it."),
      item("Insider et Elite : sous « Trade with … », une ligne discrète avec tes objets récents (ceux que tu as mis de ton côté dans tes derniers envois) ; un clic les remet dans ton offre. Désactivé par défaut (Réglages › Page d'un trade).",
        "Insider and Elite: under « Trade with … », a discreet row with your recent items (the ones you put on your side in your latest sends); one click puts them back in your offer. Off by default (Settings › Trade page).")
    ]
  },
  {
    version: '2.17.10',
    title: item('Courbe, derniers trades et réglages du profil', 'Chart, latest trades and profile settings'),
    items: [
      item("Profil Roblox : la courbe Rolimon's de la value et du RAP (30 j, 90 j, 1 an, tout), survol pour lire un relevé.",
        "Roblox profile: the Rolimon’s value and RAP chart (30d, 90d, 1y, all), hover to read a scan."),
      item("Insider et Elite : les derniers trades prouvés du joueur, vus par Neuronal, sur sa carte.",
        "Insider and Elite: the player’s latest proven trades, seen by Neuronal, on their card."),
      item("Réglages › Profil d'un joueur : en-tête, panneau, courbe et trades s'activent un par un.",
        "Settings › A player’s profile: header, panel, chart and trades toggle one by one.")
    ]
  },
  {
    version: '2.17.9',
    title: item('Dernière connexion sous le pseudo', 'Last online under the username'),
    items: [
      item("Profil Roblox : dernière connexion (pastille verte, orange ou grise) et âge du compte sous le @pseudo.",
        "Roblox profile: last online (green, amber or grey dot) and account age under the @username.")
    ]
  },
  {
    version: '2.17.8',
    title: item('Value et rang dans l’en-tête du profil', 'Value and rank in the profile header'),
    items: [
      item("Profil Roblox : le badge d'abonné, la value, le RAP, le rang Rolimon's et le Discord s'affichent à droite de « Friends · Followers », dans l'espace libre.",
        "Roblox profile: subscriber badge, value, RAP, Rolimon’s rank and Discord now sit to the right of “Friends · Followers”, in the free space.")
    ]
  },
  {
    version: '2.17.7',
    title: item('Carte plus nette, boutique complète', 'Cleaner card, full store'),
    items: [
      item("Carte du profil sur fond sombre, lisible partout ; le rang d'abonné n'est plus qu'un liseré et un badge.",
        "Profile card on a dark surface, readable everywhere; the subscriber rank is now just a border and a badge."),
      item("Onglet Store : toute la boutique du joueur (et plus seulement 6 articles), page par page, avec un lien vers le catalogue Roblox.",
        "Store tab: the player’s whole store (not just 6 items), page by page, with a link to the Roblox catalog.")
    ]
  },
  {
    version: '2.17.6',
    title: item('Ton Discord sur ton profil, panneau refait', 'Your Discord on your profile, panel redesigned'),
    items: [
      item("Connecté à RoNote premium : ton Discord et ton rang apparaissent sur ton propre profil Roblox, tout de suite.",
        "Signed in to RoNote premium: your Discord and rank show on your own Roblox profile right away."),
      item("Panneau du profil refait : photo cerclée aux couleurs du rang, value et RAP, onglets avec le nombre d'objets, tuiles en cartes.",
        "Profile panel redesigned: photo ringed in the rank’s colors, value and RAP, tabs with item counts, tiles as cards.")
    ]
  },
  {
    version: '2.17.5',
    title: item('Le profil Roblox rangé dans un panneau', 'The Roblox profile tidied into a panel'),
    items: [
      item("Tenue, Store, Jeux et Collections passent dans un panneau à onglets, ouvert d'un clic sur l'avatar ou un raccourci de la carte ; Amis, Favoris, Communautés et Badges restent sur la page. ← → changent d'onglet, Échap ferme.",
        "Outfit, Store, Games and Collections move into a tabbed panel, opened by clicking the avatar or a shortcut on the card; Friends, Favorites, Communities and Badges stay on the page. ← → switch tabs, Esc closes."),
      item("Logo RoNote encore plus grand.", "An even bigger RoNote logo.")
    ]
  },
  {
    version: '2.17.3',
    title: item('La tenue dans un panneau', 'The outfit in a side panel'),
    items: [
      item("Profil Roblox : « Currently Wearing » quitte la page et s'ouvre dans un panneau à droite quand tu cliques sur l'avatar (ou « Sa tenue »). Échap ferme.",
        "Roblox profile: “Currently Wearing” leaves the page and opens in a side panel when you click the avatar (or “Outfit”). Esc closes."),
      item("Logo RoNote plus grand sur la carte.", "Bigger RoNote logo on the card.")
    ]
  },
  {
    version: '2.17.2',
    title: item('Le rang Neuronal et plus d’infos sur les profils', 'Neuronal rank and more on profiles'),
    items: [
      item("Les abonnés Neuronal ont leur badge (Elite, Insider, Tracker) et une carte aux couleurs de leur rang, comme sur le site.",
        "Neuronal subscribers get their badge (Elite, Insider, Tracker) and a card in their rank’s colors, like on the website."),
      item("Âge du compte (alerte si moins de 30 jours), dernière connexion et tes trades avec ce joueur, gain net compris.",
        "Account age (warning under 30 days), last online and your trades with this player, net gain included."),
      item("Inventaire déplié : une recherche pour retrouver un objet.",
        "Expanded inventory: a search box to find an item.")
    ]
  },
  {
    version: '2.17.1',
    title: item('La carte RoNote sur les profils Roblox', 'The RoNote card on Roblox profiles'),
    items: [
      item("Sur le profil Roblox d'un joueur : sa value, son RAP, son rang Rolimon's et un aperçu de ses limiteds les plus chers, dépliable.",
        "On a player’s Roblox profile: their value, RAP, Rolimon’s rank and a preview of their most valuable limiteds, expandable."),
      item("RoNote premium : montre ton Discord sur ton profil Roblox aux autres utilisateurs de RoNote (Réglages › Premium).",
        "RoNote premium: show your Discord on your Roblox profile to other RoNote users (Settings › Premium).")
    ]
  },
  {
    version: '2.17.0',
    title: item('Trade ads automatiques et nouveau logo', 'Automatic trade ads and a new logo'),
    items: [
      item("Nouveau logo (un grimoire aux flèches de RoNote) et nouveau nom : « RoNote: Trade Alerts & Values for Roblox ».",
        "New logo (a grimoire with RoNote’s arrows) and a new name: “RoNote: Trade Alerts & Values for Roblox”."),
      item("Trade ads automatiques : page refaite, interrupteurs qui tiennent du premier coup, modèle Smart Upgrade (tes vrais gros items, plus d'œufs).",
        "Automatic trade ads: redesigned page, switches that stick on the first click, a Smart Upgrade preset (your real big items, no more eggs)."),
      item("Deals : recherche d'items et période au choix, de 5 min à 3 h.",
        "Deals: item search and a period of your choice, 5 min to 3 h."),
      item("Trade ads automatiques (menu du compte) : ton annonce publiée toute seule sur Rolimon's et RoUtility, avec la session que tu y as ouverte, toutes les 15 min au plus.",
        "Automatic trade ads (account menu): your ad posted on its own on Rolimon’s and RoUtility, with the session you opened there, at most every 15 min."),
      item("La note de demande est plus fine : « 3,7/5 » plutôt que « 4/5 », et la dernière barre se remplit en partie.",
        "The demand score is finer: “3.7/5” instead of “4/5”, and the last bar fills partly."),
      item("Une demande Rolimon's est affinée d'un demi-point au plus par le classement Neuronal des trades.",
        "A Rolimon’s demand is refined by up to half a point with Neuronal’s trade ranking."),
      item("Mode proof sur un trade terminé : le bouclier vert cache les autres trades de la liste (pseudo, avatar, date, gains), remplacés par des points, rien ou ton image (Réglages › Apparence).",
        "Proof mode on a completed trade: the green shield hides the other trades in the list (username, avatar, date, gains), replaced by dots, nothing or your image (Settings › Appearance)."),
      item("Trade Flex refait : aperçu en grand et réglages à côté, format complet ou compact, cinq fonds ou ton image (assombrie, floutée), ce qu'on affiche, ta légende ; tout est retenu. Ctrl+S télécharge, Ctrl+C copie.",
        "Trade Flex redesigned: big preview with settings beside it, full or compact format, five backgrounds or your image (dimmed, blurred), what to show, your caption; everything is remembered. Ctrl+S downloads, Ctrl+C copies."),
      item("Panneau proof refait : plus clair, masque « Flou », séries floutées en un clic, zone de capture au choix, et pour tous « Télécharger l'image » et « Copier le texte ». Échap ferme, Ctrl+Entrée envoie.",
        "Proof panel redesigned: clearer, a “Blur” mask, serials blurred in one click, a choice of screenshot area, and for everyone “Download image” and “Copy text”. Esc closes, Ctrl+Enter sends."),
      item("La ligne « Demande » ne se double plus sous les totaux.",
        "The “Demand” line no longer shows twice under the totals."),
      item("Contre-offre : les visages ne passent plus « plus dans l'inventaire » à tort, et les limiteds UGC et doublons apparaissent tous.",
        "Counter offers: faces no longer show as “no longer in inventory” by mistake, and every UGC limited and duplicate is listed."),
      item("Partager un proof (Elite) : le bouclier du mode proof ouvre un panneau qui prépare le format de Rolimons ; RoOp Tracker t'envoie le texte et la capture en MP.",
        "Share a proof (Elite): the proof mode shield opens a panel that fills in the Rolimons format; RoOp Tracker DMs you the text and the screenshot.")
    ]
  },
  {
    version: '2.16.13',
    title: item('Demande bien à sa place', 'Demand in its place'),
    items: [
      item("La note de demande ne passe plus sous « Total Value », même quand il ne manque que quelques pixels.",
        "The demand score no longer slips under “Total Value”, even when only a few pixels are missing."),
      item("Le nom d'un objet tient sur une ligne (le nom entier au survol) : la demande se place juste dessous.",
        "Item names fit on one line (full name on hover): the demand score sits right below."),
      item("Visages et bundles : leur demande est trouvée (au lieu de « aucun trade en 30 jours »).",
        "Faces and bundles: their demand is found (instead of “no trade in 30 days”).")
    ]
  },
  {
    version: '2.16.12',
    title: item('Demande mieux placée', 'Better placed demand'),
    items: [
      item("La note de demande revient sous la value, sans passer sous les totaux ; icône en barres par défaut.",
        "The demand score is back under the value, never hidden by the totals; bars icon by default."),
      item("Mode anonyme : le pseudo du menu de gauche de Roblox est masqué aussi.",
        "Anonymous mode: the username in Roblox's left menu is hidden too.")
    ]
  },
  {
    version: '2.16.11',
    title: item('Demande des objets', 'Item demand'),
    items: [
      item("Page de trade : une note de demande sur 5 à côté de la value de chaque objet (celle de Rolimon's, sinon le classement Neuronal des trades sur 30 jours), et la moyenne de chaque côté sous son total.",
        "Trade page: a demand score out of 5 next to each item's value (Rolimon's demand, otherwise Neuronal's 30-day trade ranking), and each side's average under its total."),
      item("Réglages › Apparence : choisis l'icône de la demande, ou importe ta propre image.",
        "Settings › Appearance: pick the demand icon, or import your own image."),
      item("Mode anonyme : ton pseudo et ton solde de Robux sont aussi masqués dans la barre du haut de Roblox.",
        "Anonymous mode: your username and Robux balance are also hidden in Roblox's top bar.")
    ]
  },
  {
    version: '2.16.10',
    title: item('Visages et bundles', 'Faces and bundles'),
    items: [
      item("Les visages et les bundles montrent leur image dans Deals, Profils et les cartes Neuronal, et leur lien Rolimon's ouvre la bonne page.",
        "Faces and bundles show their picture in Deals, Profiles and Neuronal cards, and their Rolimon's link opens the right page.")
    ]
  },
  {
    version: '2.16.9',
    title: item('Connexion plus claire', 'Clearer sign-in'),
    items: [
      item("Premium : « Se connecter avec Roblox » aboutit après « Confirm and Give Access », et une connexion non confirmée le dit clairement.",
        "Premium: Sign in with Roblox completes after Confirm and Give Access, and an unconfirmed sign-in says so clearly.")
    ]
  },
  {
    version: '2.16.8',
    title: item('Se connecter avec Roblox', 'Sign in with Roblox'),
    items: [
      item("Premium : ton compte Roblox se vérifie en un clic sur la page officielle de Roblox, sans code à coller dans ta description (le code reste en secours).",
        "Premium: verify your Roblox account in one click on Roblox's official page, no code to paste in your description (the code stays as a fallback).")
    ]
  },
  {
    version: '2.16.7',
    title: item('RoNote premium', 'RoNote premium'),
    items: [
      item("Premium (Réglages › Premium) : les Fiches Neuronal, les Profils et les Deals sont réservés aux abonnés du Discord Neuronal. Le reste de RoNote reste gratuit.",
        "Premium (Settings › Premium): Neuronal lookups, Profiles and Deals are for Neuronal Discord subscribers. The rest of RoNote stays free."),
      item("Connecter Discord en un clic, ou entrer la clé reçue en DM (ou avec /key sur le Discord).",
        "Connect Discord in one click, or enter the key you got by DM (or with /key on the Discord)."),
      item("Ton compte Roblox est vérifié par un code à coller dans la description de ton profil. Un compte par abonnement, changeable tous les 7 jours.",
        "Your Roblox account is verified with a code pasted in your profile description. One account per subscription, switchable every 7 days."),
      item("Une fonction verrouillée dit pourquoi, avec Débloquer et S'abonner ; Premium dans le menu du compte.",
        "A locked feature says why, with Unlock and Subscribe; Premium in the account menu.")
    ]
  },
  {
    version: '2.16.6',
    title: item('Contre-offre fiable', 'Reliable counter-offers'),
    items: [
      item("Contre-offre : un objet toujours présent n'est plus annoncé comme parti. Ce que l'inventaire ne montre pas est vérifié auprès de Roblox.",
        "Counter-offer: an item you still own is no longer reported as gone. Anything the inventory doesn't show is checked with Roblox."),
      item("Contre-offre plus lisible : série de chaque exemplaire, objet non vérifié signalé, Robux dans le total, bouton Recharger.",
        "Clearer counter-offer: each copy's serial, unchecked items flagged, Robux in the total, a Reload button."),
      item("Plus rapide : les inventaires restent une minute en cache.", "Faster: inventories stay cached for a minute.")
    ]
  },
  {
    version: '2.16.5',
    title: item('Découvrir : Profils et Deals', 'Discover: Profiles and Deals'),
    items: [
      item("Nouvel onglet Deals : le Deal Sniper de Neuronal (deals notés S, A, B avec leurs raisons) et les ventes contre des Robux, en direct, filtrables par palier et par taille.",
        "New Deals tab: Neuronal's Deal Sniper (deals graded S, A, B with their reasons) and Robux sales, live, filterable by tier and size."),
      item("Profils : plusieurs paliers à la fois (Ghost + Rookie + Novice…), et les nouveaux profils arrivent tout seuls.",
        "Profiles: several tiers at once (Ghost + Rookie + Novice…), and new profiles show up on their own."),
      item("Profils et Deals sous une seule icône ; le Journal passe dans le menu du compte.",
        "Profiles and Deals share one icon; the Journal moves to the account menu."),
      item("Sur les trades : un lien Rolimon's au bout de la value de chaque objet, et un bouton Send again à côté de Decline.",
        "On trades: a Rolimon's link at the end of each item's value, and a Send again button next to Decline."),
      item("Moins de données échangées : une liste qui n'a pas changé n'est plus renvoyée.",
        "Less data transferred: a list that hasn't changed is no longer sent again.")
    ]
  },
  {
    version: '2.16.4',
    title: item('Textes plus propres', 'Cleaner text'),
    items: [
      item("Les textes de l'extension sont réécrits sans tirets cadratins ; une case vide affiche N/A.",
        "The extension's text is rewritten without em dashes; an empty cell shows N/A.")
    ]
  },
  {
    version: '2.16.3',
    title: item('Profils plus rapides et filtrables', 'Faster, filterable profiles'),
    items: [
      item("Profils : Les deux / Classique / Neuronal, et un filtre de value d'inventaire (10k+ à 1M+) en plus du palier.",
        "Profiles: Both / Classic / Neuronal, plus an inventory value filter (10k+ to 1M+) on top of the tier."),
      item("Les filtres sont instantanés : chaque liste n'est lue qu'une fois, et les fiches s'affichent à mesure qu'on descend.",
        "Filters are instant: each list is read once, and cards appear as you scroll.")
    ]
  },
  {
    version: '2.16.2',
    title: item('Profils comme sur Discord, trades en cartes', 'Discord-style profiles, trades as cards'),
    items: [
      item("Profils : le dernier trade (Neuronal) ou l'annonce Propose / Cherche (classique) de chaque joueur, en vignettes, et un bouton Envoyer un trade.",
        "Profiles: each player's latest trade (Neuronal) or Offering / Looking for ad (classic), as thumbnails, and a Send a trade button."),
      item("Fiches Neuronal : les trades sont dessinés comme sur neuronal.live, les deux côtés en vignettes avec leurs totaux.",
        "Neuronal sheets: trades are drawn like on neuronal.live, both sides as thumbnails with their totals."),
      item("Un objet sans value Rolimon's n'affiche plus son RAP comme une value.",
        "An item without a Rolimon's value no longer shows its RAP as a value.")
    ]
  },
  {
    version: '2.16.1',
    title: item('Profils', 'Profiles'),
    items: [
      item("Onglet Profils (l'icône à droite de Journal, ou le menu du compte) : les joueurs du Profile discovery de Neuronal, classiques ou vus en train de trader, filtrables par palier (ghost, rookie, novice…). Les utilisateurs RoNote portent leur étiquette.",
        "Profiles tab (the icon right of Journal, or the account menu): the players from Neuronal's Profile discovery, classic or seen trading, filterable by tier (ghost, rookie, novice…). RoNote users carry their tag.")
    ]
  },
  {
    version: '2.16.0',
    title: item('Réseau Neuronal, interface, barre latérale et animations', 'Neuronal network, interface, sidebar and animations'),
    items: [
      item("Contribuer au réseau Neuronal (Réglages › Valeurs, coupé par défaut) : ton compte apparaît sur la carte de neuronal.live avec le cadre bleu RoNote, et tes trades terminés y sont envoyés avec les objets exacts et les Robux. Le réseau n'a plus à les deviner. Aucune requête de plus vers Roblox.",
        "Contribute to the Neuronal network (Settings › Values, off by default): your account shows up on the neuronal.live map with the blue RoNote frame, and your completed trades are sent there with the exact items and Robux. The network no longer has to guess them. No extra request to Roblox."),
      item("Fiches Neuronal : un joueur qui utilise RoNote est signalé en bleu, les Robux d'un trade du réseau s'affichent, et les trades confirmés par RoNote portent son étiquette.",
        "Neuronal lookups: a player using RoNote is flagged in blue, the Robux of a network trade are shown, and trades confirmed by RoNote carry its tag."),
      item("Au premier lancement, et une fois après cette mise à jour, l'accueil demande « Rejoindre la carte Neuronal ? » et dit exactement ce qui serait envoyé. Rien ne part sans ton « Contribuer ».",
        "On first launch, and once after this update, the home tab asks \"Join the Neuronal map?\" and says exactly what would be sent. Nothing is sent without your \"Contribute\"."),
      item("La page neuronal.live/ronote reconnaît RoNote : elle sait s'il est installé et si tu contribues, et son bouton ouvre directement les réglages Neuronal.",
        "The neuronal.live/ronote page recognises RoNote: it knows whether it is installed and whether you contribute, and its button opens the Neuronal settings directly."),
      item("Nouvelle interface par défaut, dans le style du site neuronal.live : gris neutres, un seul bleu, des aplats, la police Onest, des onglets soulignés et des titres en casse normale. L'ancienne reste disponible : Réglages › Apparence › Interface › Classique.",
        'New default interface, in the style of the neuronal.live website: neutral greys, a single blue, flat surfaces, the Onest font, underlined tabs and normal-case titles. The old one is still there: Settings › Appearance › Interface › Classic.'),
      item("Barre latérale : le bouton tout à droite de l'entête ouvre RoNote sur le côté du navigateur, où il reste ouvert pendant que tu navigues. Le même bouton ramène au popup.",
        'Sidebar: the button on the far right of the header opens RoNote on the side of the browser, where it stays open while you browse. The same button brings back the popup.'),
      item("Micro-animations : une pastille glisse d'un bouton, d'un onglet ou d'une ligne à l'autre sous le pointeur, les pressions rebondissent, l'icône de la barre latérale bascule en fondu. Le réglage système « moins d'animations » est respecté.",
        "Micro-animations: a highlight glides between buttons, tabs and rows under the pointer, presses spring back, the sidebar icon cross-fades. The system's reduced-motion setting is respected."),
      item("Thème Neuronal sur Roblox (nouveau thème par défaut) : les écarts et le badge « projected » prennent le vert, le rouge et l'ambre du site. Le thème RoNote garde les couleurs d'avant.",
        "Neuronal theme on Roblox (new default theme): differences and the \"projected\" badge use the website's green, red and amber. The RoNote theme keeps the previous colours."),
      item("Fiches Neuronal (Réglages › Valeurs, coupées par défaut) : la fiche d'un joueur dit s'il est dans la base Neuronal, avec ses derniers trades, et celle d'un objet ses derniers trades dans le réseau. Seul l'identifiant du joueur ou de l'objet est envoyé à neuronal.live.",
        "Neuronal lookups (Settings › Values, off by default): a player's sheet shows whether they are in the Neuronal database, with their latest trades, and an item's sheet its latest trades in the network. Only the player's or item's ID is sent to neuronal.live."),
      item("Trades reçus : Accepter (deux clics, comme Refuser) et Contre-offre, sur chaque carte et dans le détail. Si Roblox demande une vérification, le trade s'ouvre sur roblox.com.",
        'Inbound trades: Accept (two clicks, like Decline) and Counter, on each card and in the detail view. If Roblox asks for a verification, the trade opens on roblox.com.'),
      item("Contre-offre dans le popup : les deux inventaires, un clic pour ajouter ou retirer un objet, des Robux de chaque côté, et l'écart recalculé à chaque changement. On simule, puis on envoie en deux clics.",
        'Counter-offers in the popup: both inventories, one click to add or remove an item, Robux on each side, and the difference recalculated on every change. Simulate, then send in two clicks.'),
      item("Cartes allégées : le détail dépliable des objets disparaît, cliquer un objet ouvre déjà sa fiche complète.",
        'Lighter cards: the expandable item list is gone, clicking an item already opens its full sheet.'),
      item("Entête : ton portrait et ton pseudo à la place du logo. Un clic ouvre le menu du compte : tes autres comptes déjà vus, le mode anonyme, la pause, pile ou face et ton profil.",
        'Header: your avatar and username instead of the logo. One click opens the account menu: your other accounts already seen, anonymous mode, pause, coin flip and your profile.'),
      item("Changement de compte sur roblox.com : RoNote le voit tout de suite et repart de zéro en silence, au lieu de notifier en rafale les trades du nouveau compte.",
        "Switching accounts on roblox.com: RoNote notices right away and starts over silently, instead of firing a burst of notifications for the new account's trades."),
      item("Journal : un trade rejeté par Roblox (ou expiré, refusé…) s'ouvre en entier dans le popup, avec les objets des deux côtés, le partenaire et ce qui s'est passé.",
        'Log: a trade rejected by Roblox (or expired, declined…) opens in full in the popup, with the items on both sides, the partner and what happened.'),
      item("Le son dit si le trade est bon : cinq notes, de très mauvais à très bon, pour un trade reçu ou conclu (Réglages › Son).",
        'The sound tells you if the trade is good: five notes, from very bad to very good, for a received or completed trade (Settings › Sound).'),
      item("Portefeuille : l'inventaire se charge de nouveau quand le profil Rolimon's ne répond pas ; la value est alors additionnée depuis le catalogue et marquée « estimé ».",
        "Portfolio: the inventory loads again when the Rolimon's profile doesn't answer; the value is then summed from the catalogue and marked \"estimated\"."),
      item("Un bouton pour rejoindre le Discord Neuronal, au pied du popup et en haut des réglages.",
        'A button to join the Neuronal Discord, at the bottom of the popup and at the top of the settings.')
    ]
  },
  {
    version: '2.15.1',
    title: item('Le Flex du portefeuille, et un vrai mode anonyme', 'Portfolio Flex, and a real anonymous mode'),
    items: [
      item("Flex (Portefeuille, à côté de l'œil) : une carte dans le style de Trade Flex, avec le gain en vedette, la value du compte, le graphique Rolimon's et une barre RAP · Rang · Objets.",
        'Flex (Portfolio, next to the eye): a card in the Trade Flex style, with the gain up front, the account value, the Rolimon\'s chart and a RAP · Rank · Items bar.'),
      item("Les périodes du graphique sont comptées comme sur Rolimon's : 1m part du même jour le mois précédent, depuis le dernier point de la courbe.",
        "Chart periods are counted like on Rolimon's: 1m starts on the same day the previous month, from the curve's last point."),
      item("Mode anonyme (l'œil de l'entête, ou la touche H) : montants remplacés par un faux nombre flouté, rang, objectif et pseudo masqués, pourcentages visibles.",
        'Anonymous mode (the eye in the header, or the H key): amounts replaced by a blurred fake number, rank, goal and username hidden, percentages visible.'),
      item('Carte Flex anonyme : le % à la place du gain, UP / DOWN / FLAT, sans un seul montant ni rang.',
        'Anonymous Flex card: the % instead of the gain, UP / DOWN / FLAT, without a single amount or rank.'),
      item('Le bilan du mois se retrouve dans le Journal ; le Portefeuille garde un seul bouton Flex.',
        'The monthly recap lives in the Journal; the Portfolio keeps a single Flex button.')
    ]
  },
  {
    version: '2.15.0',
    title: item('Écarts sur les listes, réglages refaits', 'Differences on the lists, settings redone'),
    items: [
      item("Listes de trades Roblox (Reçus, Envoyés, Terminés) : l'écart de RAP et de Value de chaque trade s'affiche à droite de sa ligne, sans l'ouvrir. La date passe sous le pseudo.",
        "Roblox trade lists (Inbound, Outbound, Completed): each trade's RAP and Value difference shows on the right of its row, without opening it. The date moves under the username."),
      item("Réglages réorganisés en moins de sections, avec une recherche (touche /). Un réglage sans effet, parce qu'il dépend d'un autre qui est coupé, apparaît grisé.",
        'Settings reorganised into fewer sections, with a search box (/ key). A setting that has no effect, because it depends on another one that is off, is greyed out.'),
      item("Nouvelle section Apparence : pour le bandeau, la colonne des listes et le badge « projected », contenu, format, style, taille, couleurs, forme et coin, avec un aperçu en direct.",
        'New Appearance section: content, format, style, size, colours, shape and corner for the banner, the list column and the "projected" badge, with a live preview.'),
      item("Un petit diamant signale les objets que Rolimon's classe « rares », dans le popup et sur les pages de trade Roblox.",
        'A small diamond marks items Rolimon\'s rates as "rare", in the popup and on Roblox trade pages.'),
      item("Page d'un limited sur Roblox : une rangée « Value » sous « Best Price », avec la demande, la tendance et un lien direct vers sa fiche Rolimon's.",
        "A limited's page on Roblox: a \"Value\" row under \"Best Price\", with demand, trend and a direct link to its Rolimon's page."),
      item("Thèmes RoNote (Réglages › Apparence) : RoNote, Minimal, Néon, Sunset, Océan et Casino règlent d'un coup le bandeau, les listes, le badge et le fond de Roblox. Ton thème s'exporte dans un fichier pour le partager.",
        "RoNote themes (Settings › Appearance): RoNote, Minimal, Neon, Sunset, Ocean and Casino set the banner, lists, badge and Roblox background in one go. Your theme can be exported to a file to share it."),
      item("Bilan du mois (onglets Journal et Portefeuille) : value gagnée, taux de victoire, meilleur trade et évolution du compte, sur une carte à copier ou télécharger.",
        'Monthly recap (Journal and Portfolio tabs): value gained, win rate, best trade and account trend, on a card to copy or download.'),
      item("Pile ou face (onglet pièce du popup) : choisis ton jeton, vert R$ ou orange T, et laisse le hasard trancher un trade qui te fait hésiter.",
        "Coin flip (coin tab in the popup): pick your chip, green R$ or orange T, and let luck settle a trade you can't decide on."),
      item("Flex mon inventaire (onglet Portefeuille) : une carte avec la value de ton compte, sa courbe et tes six plus gros objets, calée sur la période et la courbe du graphique.",
        "Flex my inventory (Portfolio tab): a card with your account value, its curve and your six biggest items, matching the chart's period and curve."),
      item("Fonds des cartes Flex : images fournies, fonds animés, ou ton image ou ton GIF. Une carte animée se télécharge en GIF.",
        "Flex card backgrounds: built-in images, animated backgrounds, or your own image or GIF. An animated card downloads as a GIF."),
      item("Objectif (onglet Portefeuille) : une value ou un objet à atteindre, avec ou sans date limite, et le rythme qu'il te faut.",
        "Goal (Portfolio tab): a value or an item to reach, with or without a deadline, and the pace you need."),
      item("Tes sons : importe un fichier audio et choisis-le pour n'importe quelle notification.",
        "Your sounds: import an audio file and use it for any notification."),
      item("Ton image en fond de roblox.com (Réglages › Apparence), avec un voile de la couleur de ton thème pour garder le texte lisible, et un flou au choix.",
        "Your own image as the roblox.com background (Settings › Appearance), with a veil in your theme's colour to keep text readable, and optional blur."),
      item("Lucky Cat de Rolimon's : l'exemplaire tiré (celui qui donne le RoliBadge) porte un chat doré, dans le popup et sur les pages de trade. Le tirage est relu toutes les 10 minutes.",
        "Rolimon's Lucky Cat: the drawn copy (the one that gives the RoliBadge) wears a golden cat, in the popup and on trade pages. The draw is re-read every 10 minutes."),
      item("La cote Rolimon's sous chaque objet peut être masquée, sans couper le bandeau des écarts.",
        "The Rolimon's value under each item can be hidden, without turning off the difference banner."),
      item("Sauvegarde : exporte tes réglages dans un fichier, importe-les ailleurs, ou remets tout par défaut en un clic.",
        'Backup: export your settings to a file, import them elsewhere, or reset everything to default in one click.'),
      item("Un joueur peut être ignoré à la main, par son pseudo ou son identifiant.",
        'A player can be ignored by hand, by username or ID.'),
      item("La taille du journal se règle (100 à 1 000 événements), et l'export CSV contient bien tout le journal, plus seulement les 100 derniers événements.",
        'The journal size can be set (100 to 1,000 events), and the CSV export now holds the whole journal, not just the last 100 events.'),
      item("Les cotes Rolimon's sont relues toutes les 15 minutes au lieu de 3 heures, et une nouvelle table met à jour les onglets Roblox ouverts.",
        "Rolimon's values are read every 15 minutes instead of 3 hours, and a new table updates the open Roblox tabs.")
    ]
  },
  {
    version: '2.14.0',
    title: item("Visages : Rolimon's est à jour", "Faces: Rolimon's is up to date"),
    items: [
      item("Rolimon's compte désormais les visages d'après les bundles réellement possédés : plus de visages fantômes, plus de visages reçus oubliés. La valeur de ton compte est celle de Rolimon's, sans correction.",
        "Rolimon's now counts faces from the bundles actually owned: no more ghost faces, no more forgotten received faces. Your account value is Rolimon's own, with no correction."),
      item("Le panneau « Réconciliation des visages » et le réglage qui l'activait disparaissent, devenus inutiles.",
        'The "Face reconciliation" panel and the setting that turned it on are gone, now that they are no longer needed.'),
      item("Portefeuille et fiche joueur plus légers : deux appels à Rolimon's et plus aucun à Roblox à chaque rafraîchissement, au lieu de jusqu'à dix.",
        "Lighter portfolio and player cards: two calls to Rolimon's and none to Roblox on each refresh, instead of up to ten."),
      item("La fiche d'un joueur liste ses bundles tels que Rolimon's les compte ; l'onglet « Qu'il n'a plus » disparaît.",
        "A player's card lists their bundles as Rolimon's counts them; the \"No longer owned\" tab is gone."),
      item("Les alertes de réévaluation ne dépendent plus que du suivi de la valeur du compte.",
        'Revaluation alerts now only depend on account value tracking.'),
      item("Trade Flex refait : une carte plus nette (rendue en haute définition), les écarts RAP et value côte à côte, les objets projected signalés, et un vrai bouton Copier.",
        'Trade Flex redesigned: a sharper card (rendered in high definition), RAP and value gaps side by side, projected items flagged, and a real Copy button.'),
      item("Trade Flex n'est proposé que sur un trade terminé (onglet Terminés) : plus de carte pour une offre encore en attente ou tombée à l'eau.",
        'Trade Flex is only offered on a completed trade (Completed tab): no more card for an offer still pending or one that fell through.'),
      item("Pages de trade : les boutons Trade Flex, # et Rolimon's ont une place fixe, calée à droite du titre. Ils ne bougent plus et ne disparaissent plus derrière les « … » d'un pseudo long.",
        "Trade pages: the Trade Flex, # and Rolimon's buttons have a fixed place at the right of the title. They no longer move, and no longer vanish behind a long username's \"…\"."),
      item("Pages de trade : les écarts RAP et value ne restent plus grisés jusqu'au rafraîchissement de la page. Une réponse incomplète est redemandée après quelques secondes au lieu d'une minute.",
        'Trade pages: the RAP and value gaps no longer stay grey until the page is refreshed. An incomplete answer is asked again after a few seconds instead of a minute.'),
      item("Pages de trade : la cote Rolimon's sous chaque objet et les totaux sont groupés par milliers, comme les chiffres de Roblox (14 996).",
        "Trade pages: the Rolimon's value under each item and the totals are grouped by thousands, like Roblox's own figures (14,996)."),
      item("Après une mise à jour de l'extension, un onglet Roblox resté ouvert n'accumule plus les erreurs « Extension context invalidated » : l'ancienne copie retire ses éléments et s'arrête. Recharge l'onglet pour retrouver RoNote.",
        'After an extension update, a Roblox tab left open no longer piles up "Extension context invalidated" errors: the old copy removes its elements and stops. Reload the tab to get RoNote back.')
    ]
  },
  {
    version: '2.13.0',
    title: item('Trade Flex personnalisable', 'Customizable Trade Flex'),
    items: [
      item("Carte inspirée des offres Roblox : vignettes, donné et reçu, totaux, et résultat WIN, LOSS ou EVEN selon le RAP ou la value.",
        'A card styled like Roblox offers: thumbnails, given and received, totals, and a WIN, LOSS or EVEN result by RAP or value.'),
      item("Fonds Nuit, Violet ou ta propre image, avec un réglage d'assombrissement. L'image importée reste sur ton ordinateur.",
        'Night, Purple or your own image as background, with a dim slider. The imported image stays on your computer.')
    ]
  },
  {
    version: '2.12.1',
    title: item('Trade Flex', 'Trade Flex'),
    items: [
      item("Un bouton trophée sur la page d'un trade en fait une image PNG à partager, copiable par clic droit ou téléchargeable. Pseudos et serials n'y figurent pas.",
        "A trophy button on a trade page turns it into a PNG image to share, copied with a right-click or downloaded. Names and serials are left out.")
    ]
  },
  {
    version: '2.12.0',
    title: item('Pages de trade refaites', 'Redesigned trade pages'),
    items: [
      item("Nouveaux bandeaux RAP et value entre les deux offres, et la cote Rolimon's sous chaque objet avec un total par offre.",
        "New RAP and value banners between the two offers, and Rolimon's value under each item with a total per offer."),
      item("Un raccourci vers le profil Rolimon's de l'autre joueur, et un bouton « # » pour flouter les serials.",
        "A shortcut to the other player's Rolimon's profile, and a # button to blur serial numbers.")
    ]
  },
  {
    version: '2.11.1',
    title: item('Limites de debit et confirmation de refus', 'Rate limits and decline confirmation'),
    items: [
      item("Corrige : le refus en deux clics depuis une carte pouvait ne jamais partir. Un rafraichissement de fond remettait le bouton au repos, et le second clic ne faisait que le rearmer.",
        'Fixed: the two-click decline on a card could never go through. A background refresh reset the button, so the second click only re-armed it.'),
      item("Les trades suivis qui ne sont plus dans les 100 derniers envois apparaissent enfin, en bas de l'onglet Envoyes : avec leur partenaire, depuis quand ils sont suivis, et de quoi les retirer un par un ou tous d'un coup. Le compteur en annoncait sans que rien ne les montre.",
        "Tracked trades that are no longer among the last 100 outbound ones finally show up, at the bottom of the Outbound tab: with their partner, how long they have been tracked, and a way to remove them one by one or all at once. The counter used to include them with nothing on screen."),
      item("Un suivi pose automatiquement s'abandonne au bout d'une semaine, au lieu d'un mois : une epingle posee a la main garde son mois.",
        'A trade tracked automatically is dropped after a week instead of a month : a pin you placed yourself keeps its month.'),
      item("Les courbes de l'accueil et du portefeuille se terminent sur le dernier releve de RoNote, au lieu de s'arreter au dernier scan de Rolimon's : elles ne retardent plus sur le solde affiche juste au-dessus.",
        "The Home and Portfolio curves now end on RoNote's latest reading instead of stopping at Rolimon's last scan: they no longer lag behind the balance shown right above them."),
      item("Corrige la cause principale des « HTTP 429 » : les trades suivis tombes hors de la liste des 100 derniers envois etaient redemandes a chaque verification, sans fin. Un meme trade suivi n'est plus redemande avant dix minutes, et son issue arrive le plus souvent sans aucun appel.",
        'Fixed the main cause of "HTTP 429" errors: tracked trades that fell outside the list of the last 100 outbound trades were re-fetched on every check, endlessly. The same tracked trade is no longer re-fetched within ten minutes, and its outcome usually arrives without any call at all.'),
      item("RoNote se tient sous un plafond de requetes par minute, et l'ajuste tout seul : chaque refus le divise par deux, il remonte apres dix minutes sans refus.",
        'RoNote now keeps under a requests-per-minute ceiling and tunes it by itself: every refusal halves it, and it climbs back after ten minutes without one.'),
      item("Une seule porte de sortie : au plus 5 requetes Roblox et 3 Rolimon's a la fois, toutes origines confondues. Une limite de debit met en pause tout ce qui parle a ce service, et le message dit lequel des deux limite.",
        "A single way out: at most 5 Roblox and 3 Rolimon's requests at a time, from every source combined. A rate limit now pauses everything talking to that service, and the message says which of the two is limiting."),
      item("Beaucoup moins d'erreurs « HTTP 429 » : RoNote provoquait lui-meme la limite de debit de Roblox en reprenant les vignettes une par une. Le message dit maintenant ce qui se passe et pour combien de temps, et « verifier maintenant » n'aggrave plus la pause.",
        "Far fewer 'HTTP 429' errors: RoNote was triggering Roblox's rate limit itself by retrying thumbnails one by one. The message now says what is happening and for how long, and 'check now' no longer makes the pause worse."),
      item('Les listes ne clignotent plus pendant le chargement : une carte evaluee remplace sa silhouette sans redessiner tout le reste.',
        'Lists no longer flicker while loading: an evaluated card replaces its placeholder without redrawing everything else.'),
      item("Survol des courbes plus fluide, et la fiche d'un joueur ne se reconstruit plus trois fois a l'ouverture.",
        'Smoother curve hovering, and a player card no longer rebuilds three times when it opens.'),
      item("Au clavier : les fleches parcourent les onglets, et les fiches gardent le focus tant qu'elles sont ouvertes.",
        'Keyboard: arrow keys move through the tabs, and open cards keep the focus while they are open.'),
      item("Reglages : quand l'extension ne repond pas, la page le dit au lieu de rester figee.",
        "Settings: when the extension does not answer, the page says so instead of freezing.")
    ]
  },
  {
    version: '2.11.0',
    title: item('Accueil, portefeuille refait et fiche joueur', 'Home, redesigned portfolio and player cards'),
    items: [
      item("Nouvel onglet Accueil : le résumé du jour dès l'ouverture, ton portefeuille, l'activité du jour et ce qui attend une action.",
        "New Home tab: today's summary as soon as you open RoNote, your portfolio, today's activity and what needs your attention."),
      item("L'onglet Bénéfice devient Portefeuille : solde en grand, courbes value, RAP et collectibles superposables, et la liste de tes collectibles avec recherche, tri et filtres.",
        'The Profit tab becomes Portfolio: big balance, stackable value, RAP and collectibles curves, and your collectibles list with search, sort and filters.'),
      item('Chaque objet a sa fiche, avec sa propre courbe et ses révisions de cote.',
        'Every item has its own card, with its own curve and value revisions.'),
      item("Un clic sur l'avatar d'un joueur ouvre sa fiche à côté du popup : son inventaire et sa courbe, l'âge de son compte, ce que ses offres te rapportent, ses bundles et ceux qu'il n'a plus.",
        "Clicking a player's avatar opens their card beside the popup: their inventory and its curve, account age, what their offers earn you, their bundles and the ones they no longer own."),
      item('Tous les onglets et la page de réglages refaits dans le même style, avec des icônes dessinées pour RoNote à la place des emojis.',
        'Every tab and the settings page redesigned in the same style, with icons drawn for RoNote instead of emojis.'),
      item("Les onglets s'ouvrent plus vite : un trade déjà vu n'est plus redemandé à Roblox.",
        'Tabs open faster: a trade already seen is no longer fetched again from Roblox.'),
      item('Reçus, Envoyés et Terminés ne s’arrêtent plus aux 25 derniers trades : la suite se charge en faisant défiler la liste.',
        'Inbound, Outbound and Completed no longer stop at the last 25 trades: older ones load as you scroll.'),
      item("Plus léger en arrière-plan : beaucoup moins d'appels à Roblox et Rolimon's. Corrigé : un clic sur une notification pouvait ne rien ouvrir.",
        "Lighter in the background: far fewer calls to Roblox and Rolimon's. Fixed: clicking a notification could open nothing."),
      item('Cette liste des nouveautés, dans les réglages.', 'This list of what is new, in the settings.')
    ]
  },
  {
    version: '2.10.0',
    title: item('Alertes de trades reçus réparées', 'Inbound trade alerts fixed'),
    items: [
      item("Corrigé : la plupart des trades reçus ne déclenchaient plus d'alerte, parce que Roblox ne numérote pas ses trades dans l'ordre.",
        "Fixed: most inbound trades no longer triggered an alert, because Roblox doesn't number its trades in order."),
      item("Nouveau : une alerte quand la cote d'un objet de ton inventaire bouge d'au moins 10 % (seuil réglable).",
        'New: an alert when the value of an item in your inventory moves by at least 10% (adjustable).'),
      item('Firefox : prêt pour addons.mozilla.org.', 'Firefox: ready for addons.mozilla.org.'),
      item("L'export CSV du journal inclut les réévaluations.", 'The log CSV export includes revaluations.')
    ]
  },
  {
    version: '2.9.2',
    date: '2026-09-09',
    title: item("Le nom de l'extension suit la langue du navigateur", 'Extension name follows the browser language'),
    items: [
      item('Nom et description en français dans un navigateur en français, en anglais partout ailleurs.',
        'Name and description in French in a French browser, in English everywhere else.')
    ]
  },
  {
    version: '2.9.1',
    date: '2026-09-09',
    title: item('Correctif de sécurité', 'Security fix'),
    items: [
      item("Le jeton CSRF de Roblox n'est plus transmis qu'à la page Roblox elle-même.",
        "Roblox's CSRF token is now only passed to the Roblox page itself.")
    ]
  },
  {
    version: '2.9.0',
    date: '2026-09-08',
    title: item('Le son ne se perd plus', 'Sound no longer gets lost'),
    items: [
      item("Le son d'alerte ne manque plus une fois sur deux.", 'The alert sound no longer fails every other time.'),
      item('Une vérification bloquée ne fige plus RoNote jusqu\'au redémarrage du navigateur.',
        'A stuck check no longer freezes RoNote until the browser restarts.'),
      item("Un son par type d'événement, à écouter depuis les réglages, et deux nouvelles sonneries.",
        'One sound per event type, previewable from the settings, and two new ringtones.'),
      item('« Ton trade a été accepté » quand un trade que tu as envoyé aboutit.',
        '“Your trade was accepted” when a trade you sent goes through.')
    ]
  },
  {
    version: '2.8.0',
    title: item('Plus rien sur la page Roblox', 'Nothing added to the Roblox page anymore'),
    items: [
      item('Les ajouts sur la page des trades Roblox sont retirés : tout se passe dans le popup et les notifications.',
        'The additions on the Roblox trades page are removed: everything happens in the popup and notifications.')
    ]
  },
  {
    version: '2.7.2',
    title: item('La page Roblox ne rame plus', 'The Roblox page no longer lags'),
    items: [
      item('Fini les ralentissements de la page Roblox causés par RoNote.', 'No more slowdowns of the Roblox page caused by RoNote.')
    ]
  },
  {
    version: '2.7.1',
    title: item('Étiquettes en double corrigées', 'Duplicate labels fixed'),
    items: [
      item('Plus d\'étiquettes « projected » en double quand la page se redessine.',
        'No more duplicated “projected” labels when the page redraws.')
    ]
  },
  {
    version: '2.7.0',
    title: item('Le gain pendant la composition', 'Gain while building a trade'),
    items: [
      item("L'écart se calcule pendant que tu composes un trade, avant même de l'envoyer.",
        'The gain is computed while you build a trade, before you even send it.'),
      item('Les nombres s\'écrivent comme sur Roblox : 1,836,950.', 'Numbers are written the way Roblox does: 1,836,950.'),
      item('Refuser ou annuler un trade en deux clics, depuis la liste.', 'Decline or cancel a trade in two clicks, from the list.')
    ]
  },
  {
    version: '2.6.0',
    title: item('Le verdict sur la liste des trades', 'Verdict on the trade list'),
    items: [
      item('Chaque ligne de la liste des trades affiche son verdict.', 'Every row of the trade list shows its verdict.'),
      item('Une fiche au survol de chaque cote : value, RAP, demande, tendance.',
        'A hover card on every value: value, RAP, demand, trend.')
    ]
  },
  {
    version: '2.5.0',
    title: item('Le journal en direct', 'Live log'),
    items: [
      item('Le journal se met à jour en même temps que la notification.', 'The log updates at the same time as the notification.'),
      item('Plus aucun panneau flottant sur la page Roblox.', 'No more floating panels on the Roblox page.')
    ]
  },
  {
    version: '2.4.3',
    title: item('Le gain affiché sur la page Roblox', 'Gain shown on the Roblox page'),
    items: [
      item('Le gain ou la perte entre les deux listes du trade, et la value sous chaque objet.',
        'The gain or loss between the two sides of the trade, and the value under every item.'),
      item("Corrections d'alignement et des visages non reconnus (2.4.1 à 2.4.3).",
        'Alignment fixes and unrecognized faces fixed (2.4.1 to 2.4.3).')
    ]
  },
  {
    version: '2.2.0',
    title: item('Zoom sur un trade', 'Trade zoom'),
    items: [
      item('Un clic sur une carte ouvre le trade en grand.', 'Clicking a card opens the trade in full.'),
      item("Refuser ou annuler un trade depuis l'extension.", 'Decline or cancel a trade from the extension.'),
      item('Interface en français et en anglais.', 'Interface in French and English.')
    ]
  },
  {
    version: '2.1.0',
    title: item('Les visages enfin reconnus', 'Faces finally recognized'),
    items: [
      item('Les trades contenant des visages s\'affichent, avec leurs vraies images.',
        'Trades with faces are displayed, with their real images.'),
      item('Ta valeur réelle : les visages passés en bundles sont corrigés.',
        'Your real value: faces converted to bundles are corrected.'),
      item('Les Robux sont comptés nets des 30 % de taxe.', 'Robux are counted net of the 30% tax.')
    ]
  }
];

/**
 * Un paquet construit sans Mass send (flags.js) n'en parle pas : ses lignes sont retirées, une version qui
 * ne parlait que de lui disparaît, et un titre qui le nomme devient « Corrections et améliorations ».
 */
const aboutMass = (x) => /mass send/i.test(x.fr) || /mass send/i.test(x.en);
export const withoutMass = (releases) => releases
  .map(r => ({ ...r, items: r.items.filter(i => !aboutMass(i)),
    title: aboutMass(r.title) ? item('Corrections et améliorations', 'Fixes and improvements') : r.title }))
  .filter(r => r.items.length);
export const RELEASES = MASS_SEND ? ALL_RELEASES : withoutMass(ALL_RELEASES);
