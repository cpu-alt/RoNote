/**
 * Le guide du Mass send : ce que c'est, un premier envoi pas à pas, comment ça marche, le
 * dictionnaire des blocs et le lexique. Les textes sont en français, traduits par i18n.js à
 * l'affichage (mass.js les passe à t()). Un réglage = [nom, ce qu'il fait].
 */
export const GUIDE_SECTIONS = [
  ['intro', 'Le Mass send', 'workflow'],
  ['start', 'Premier envoi', 'play'],
  ['how', 'Comment ça marche', 'refresh'],
  ['blocks', 'Les blocs', 'grid'],
  ['words', 'Lexique', 'journal'],
  ['keys', 'Raccourcis clavier', 'tool']
];

export const INTRO = [
  'Le Mass send envoie des offres de trade à beaucoup de joueurs, une par une, depuis ta session Roblox. Tu décris une fois ce que tu veux (à qui, quoi donner, quoi demander, à quel prix) et RoNote monte une offre adaptée à chaque joueur.',
  'Un scénario se construit avec des blocs reliés, de gauche à droite : d’abord à qui envoyer (les sources), puis ton Compte, ce que tu donnes, ce que tu demandes, tes règles de profit et le rythme.',
  'Rien ne part sans le bouton « Lancer », et « Aperçu » montre d’abord ce qui partirait. Tu peux mettre en pause ou arrêter à tout moment.'
];

export const START = [
  ['Pars d’un modèle', 'Onglet Modèles, à gauche : un scénario tout prêt (derniers owners d’un item, projected mass, flip). Ou garde le scénario de base.'],
  ['Choisis à qui envoyer', 'Ajoute une source depuis la colonne Blocs : des joueurs précis, les owners d’un item, des profils repérés… Elle se relie toute seule au Compte.'],
  ['Dis ce que tu donnes', 'Ouvre Items donnés : tout ton inventaire (sauf tes exclusions), une réserve où RoNote choisit, ou un lot fixe.'],
  ['Dis ce que tu demandes', 'Ouvre Items demandés : le meilleur de son inventaire, ou l’item de la source.'],
  ['Fixe ton profit', 'Ouvre Profit : la fourchette que chaque offre doit respecter, par exemple de 5 % à 30 % en ta faveur.'],
  ['Vérifie, puis lance', 'L’encart « À régler », en haut à gauche, liste ce qui manque. Fais un Aperçu, puis Lancer. Le suivi s’affiche en haut : pause, reprise, arrêt.']
];

export const HOW = [
  ['La chaîne', 'Seuls les blocs reliés à la chaîne du Compte comptent. Une liaison part du rond de droite d’un bloc vers le bloc suivant ; un bloc grisé n’est pas relié.'],
  ['Les « Sinon »', 'Le rond en haut d’un bloc de l’offre (Items donnés, Trade composé, Stratégie, Items demandés, Profit) est sa sortie « Sinon ». Relie-la à un autre bloc du même genre, ou à un Plan B : quand RoNote ne trouve aucune offre pour un joueur, il réessaie avec ce bloc à la place, le reste de la chaîne gardé. Un remplaçant a son propre « Sinon » : ils s’essaient dans l’ordre.'],
  ['Pour chaque joueur', 'RoNote prend le joueur suivant des sources (sans ceux de « Ne pas contacter » ni ceux contactés récemment), lit son inventaire, monte l’offre qui tient dans ta fourchette de profit, la vérifie, l’envoie, puis attend le délai du bloc Limites.'],
  ['Les vérifications', 'Toujours actifs : juste avant chaque envoi, ton inventaire est relu (item parti ou en hold : il ne part pas), chaque item que tu reçois doit avoir une value Rolimon’s (les tiens sans value comptent à leur RAP), et le trade ne perd jamais plus de value que ton minimum, même comparé au RAP. Sans values Rolimon’s fraîches, l’envoi se met en pause.'],
  ['Les pauses', 'L’envoi se met en pause tout seul si Roblox freine (trop de requêtes), s’il demande le code 2FA sans bloc Authentificateur, ou s’il manque des values fraîches. Reprends quand tu veux.'],
  ['Après l’envoi', 'Avec « Annuler tout seul » (bloc Profit), un trade envoyé qui devient perdant quand les values bougent est annulé avant que le joueur ne l’accepte.'],
  ['Prudence', 'Envoyer beaucoup de trades est une automatisation que Roblox peut freiner ou sanctionner : garde un rythme raisonnable et un nombre de trades modeste.']
];

/** Pour chaque bloc : ses réglages expliqués (le « à quoi il sert » est le `hint` de common/mass.js). */
export const BLOCK_DOC = {
  list: [['Joueurs', 'Colle des pseudos, des IDs ou des liens de profil, un par ligne, ou importe un fichier texte. RoNote vérifie chaque compte.']],
  rolimons: [
    ['Item', 'L’item dont tu veux contacter les propriétaires.'],
    ['Vus en ligne depuis moins de', 'Laisse de côté les comptes inactifs.'],
    ['Ont reçu leur copie depuis moins de', 'Seulement ceux qui viennent de l’obtenir (0 = peu importe).'],
    ['Limite', 'Combien de joueurs, au plus.']],
  discovery: [
    ['Liste', 'Classique, Neuronal, ou les deux.'],
    ['Paliers', 'Le niveau de trader que Neuronal attribue à un profil, de ghost à expert. Aucun choisi : tous.'],
    ['Inventaire minimum', 'Seulement les profils qui possèdent au moins cette valeur.'],
    ['Exclure les comptes de stockage', 'Ils gardent des items sans vraiment trader et répondent rarement.']],
  deals: [
    ['Annonces des', 'L’âge des annonces à prendre.'],
    ['Note du deal', 'La note que Neuronal donne à l’annonce, comme dans l’onglet Deals.'],
    ['Valeur offerte, au moins', 'Ignore les petites annonces.'],
    ['Il propose · Il demande', 'Seulement les annonces qui contiennent un de ces items.']],
  owners: [['Item', 'Seuls les inventaires publics donnent leur propriétaire. Les visages (bundles) ne se listent pas.']],
  partners: [
    ['Qui compte comme partenaire', 'Trades conclus, offres reçues, offres envoyées : coche ce qui compte.'],
    ['Période et fréquence', 'Sur combien de jours, et combien de trades au moins avec la même personne.'],
    ['Contacter d’abord', 'Les plus récents ou les plus fréquents.']],
  deny: [['Ta liste · les bots', 'Tes joueurs à ne jamais contacter, et les bots de trade connus de Neuronal. Relie-le comme une source.']],
  account: [['Rien à régler', 'Le compte connecté sur roblox.com. Pour en changer, connecte-toi à un autre compte puis recharge la page.']]
  // Le 2FA est une case du Compte depuis le 18 déc. (l'ancien bloc Authentificateur y est converti).
  .concat([['Code 2FA', "Roblox demande parfois le code 2FA pendant un envoi : RoNote le remplit avec ton code 2FA automatique, et l'envoi continue sans toi."]]),
  auth: [['Lier', 'Ton mot de passe RoNote une fois : la clé reste dans la mémoire du navigateur le temps de l’envoi, puis s’efface.']],
  give: [
    ['Tout mon inventaire', 'RoNote pioche dans tout ton inventaire échangeable, sauf tes exclusions : une offre différente à chaque joueur.'],
    ['Parmi ces items', 'Tu choisis une réserve, RoNote monte la meilleure offre avec.'],
    ['Ces items exactement', 'Le même lot part à chaque joueur.'],
    ['Mes projecteds, chacun à son prix', 'Un projected par trade : pour chacun, la perte que tu acceptes, l’égalité ou l’overpay voulu, en value ou en RAP.'],
    ['Habiller l’offre', 'Ton projected part avec des items à côté. Ils se règlent dans le bloc Habillage, branché sous celui-ci.'],
    ['Par trade', 'Combien de tes items, au plus, dans une offre (4 au maximum chez Roblox).'],
    ['Exclusions', 'Les items qui ne partent jamais.']],
  dress: [
    ['Avec', 'L’Habillage se branche sous Items donnés, sur sa sortie « Avec »'],
    ['Items ajoutés à côté du projected, au plus', 'Le prix du projected vaut pour tout le trade.'],
    ['Jamais le projected seul', 'Sans item à mettre à côté, le joueur est sauté au lieu de recevoir ton projected seul.'],
    ['Ce qui peut partir', 'Les items de ton inventaire qui ont le droit d’accompagner le projected. Jamais un autre projected ni un rare.'],
    ['Ceux que RoNote prend', 'Parmi eux, RoNote en tire quelques-uns au hasard pour chaque joueur : tes offres ne se ressemblent pas. Si aucune offre ne tient avec eux, il essaie avec les autres.'],
    ['Exclusions', 'Les items qui ne partent jamais.']],
  strategy: [
    ['Standard', 'La marge se calcule sur la base choisie, rien de plus.'],
    ['Projected mass', 'Tu donnes tes projecteds : le joueur gagne au RAP, toi à la value.'],
    ['Free upgrade', 'Plusieurs de tes items RAP (sans value) contre un item à value : le joueur gagne au RAP, toi à la value.'],
    ['Flip', 'Tu écoules tes items (projecteds compris) contre des items qui se revendent : bonne demande, tendance pas en baisse, pas projected.'],
    ['Upgrade', 'Plusieurs de tes items contre un seul plus gros.'],
    ['Downgrade', 'Un de tes items contre plusieurs plus petits.'],
    ['Comparer sur', 'Value, RAP, ou les deux à la fois.']],
  fallback: [
    ['Plans B, dans l’ordre', 'Free upgrade, Downgrade RAP, ou les deux : essayés l’un après l’autre pour un joueur où la stratégie ne trouve rien.'],
    ['Free upgrade', 'Combien de tes items RAP, au moins et au plus, contre un item à value.'],
    ['Downgrade RAP', 'Combien de ses items, au plus, contre un de tes gros items RAP.'],
    ['Profit visé avec un plan B', 'Le même que le bloc Profit, ou une fourchette à lui.']],
  request: [
    ['Le meilleur de son inventaire', 'RoNote choisit chez lui ce qui passe tes règles.'],
    ['L\'item qu\'il possède', 'Seulement l’item de la source (Rolimons ou Roblox).'],
    ['Par trade', 'Combien de ses items, au plus, dans une offre.'],
    ['Ce que tu refuses de recevoir', 'Demande minimale, valeur minimale ou maximale, projecteds, rares, items en baisse.']],
  margin: [
    ['Compter en', '% de ton lot, ou R$ de value.'],
    ['Au pire · Au mieux', 'Ce que chaque offre doit te rapporter. Un minimum négatif = une perte maximale acceptée.'],
    ['Annuler tout seul', 'Un trade envoyé qui devient perdant est annulé avant que le joueur ne l’accepte.']],
  pace: [
    ['Attendre au moins', '2 min au moins. L’attente varie de ±20 % pour ne pas tomber pile. Elle suit un trade parti : les joueurs sautés s’enchaînent sans elle.'],
    ['Trades par heure', 'Tes trades faits à la main et tes autres envois comptent aussi. Au-delà d’une quinzaine par heure, Roblox bloque et redemande le code 2FA.'],
    ['Quand l’envoi s’arrête', 'À la première limite atteinte, ou quand il n’y a plus personne à contacter. Tu peux l’arrêter à tout moment.'],
    ['Trades sur 24 h', 'Roblox en accepte 100, ceux faits à la main compris. Baisse cette limite pour garder des trades pour toi : une fois atteinte, l’envoi attend qu’une place se libère.'],
    ['Ne pas le relancer avant', 'Un joueur déjà contacté par un mass send est sauté pendant ce temps.']]
};

export const WORDS = [
  ['Value', 'Le prix d’un item estimé par Rolimon’s : le chiffre de référence pour juger un trade.'],
  ['RAP', 'Recent Average Price : la moyenne des dernières ventes de l’item sur Roblox.'],
  ['Projected', 'Un item dont le RAP a été gonflé artificiellement : il vaut moins que son RAP.'],
  ['Rare', 'Un item qui existe en très peu de copies.'],
  ['Demande', 'À quel point un item s’échange facilement, de Terrible à Très élevée (Rolimon’s).'],
  ['Hold', 'Un item reçu récemment que Roblox bloque quelques jours : il ne peut pas partir.'],
  ['Lot', 'Les items que tu donnes dans un trade.'],
  ['Réserve', 'Les items parmi lesquels RoNote choisit ton lot, joueur par joueur.'],
  ['Fourchette de profit', 'Le gain minimum et maximum accepté pour chaque offre : sous le minimum, l’offre ne part pas ; au-dessus du maximum, le joueur refuse presque toujours.'],
  ['Source', 'Un bloc qui fournit des joueurs à contacter.'],
  ['Chaîne', 'Les blocs reliés à partir du Compte : les seuls qui comptent.'],
  ['Trade ad', 'Une annonce postée sur Rolimon’s par un joueur qui cherche à échanger.'],
  ['Palier', 'Le niveau de trader que Neuronal attribue à un profil, de ghost à expert.'],
  ['Compte de stockage', 'Un compte qui garde des items sans vraiment trader : il répond rarement.'],
  ['2FA', 'La vérification en deux étapes de Roblox : un code à 6 chiffres que Roblox peut demander avant un trade.'],
  ['Neuronal', 'Le service lié à RoNote qui fournit Deals, Profile discovery et la liste des bots.']
];
