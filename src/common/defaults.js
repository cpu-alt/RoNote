/** Jeux favoris du popup, au plus. */
export const QUICK_MAX = 12;

export const DEFAULTS = {
  enabled: true,
  lang: 'auto',               // auto (langue du navigateur) | fr | en
  sidePanel: false,           // l'icone ouvre une barre laterale au lieu du popup
  uiTheme: 'neuronal',        // style du popup et des reglages : neuronal | classic | retro | y2017 | neko | glass | void (common/skin.js)
  glassSound: true,           // Liquid Glass : les petits bruits au clic (common/glass-core.js)
  themeCursor: true,          // la flèche et la main du thème (common/skin.js, rnCursor)
  syncSettings: true,         // synchro : les réglages (propre à chaque appareil, common/sync.js)
  syncLists: true,            // synchro : joueurs favoris, ignorés, plus tard, et la watchlist
  syncNotifs: true,           // synchro : une alerte montrée ou fermée sur un PC ne ressonne pas ailleurs
  syncDevices: false,         // (a activer sur chaque appareil) reglages et notifications partages entre mes appareils (stockage synchronise du navigateur, common/sync.js)
  neuronalLookup: false,      // fiches joueur / objet : ce que Neuronal en sait (permission optionnelle)
  neuronalShare: false,       // contribuer au reseau : presence du compte + trades termines (meme permission)
  neuronalShareInv: false,    // en plus : les inventaires d'autres joueurs deja lus (editeur de trade, Mass send), sans le compte
  neuronalAsked: false,       // la question « rejoindre la carte Neuronal ? » a eu sa reponse (installation ou mise a jour)
  neuronalJoinAt: 0,          // « Contribuer » cliqué : le worker finit le travail si le popup s'est ferme sur la demande de permission

  pollSeconds: 10,            // l'alarme MV3 ne garantit que 30 s ; entre deux, le worker reste eveille par ses propres lectures
  pollV: 2,                   // 28 dec. : la cadence d'office passe de 30 a 10 s (withDefaults) ; un 30 choisi ensuite est garde

  // --- Flux surveilles ---------------------------------------------------
  watchInbound: true,         // nouveaux trades recus
  watchCompleted: true,       // trades finalises
  watchOutbound: true,        // suivi de mes trades envoyes (onglet Outbound)
  watchRejectedError: true,   // "Rejected due to an error" (onglet Inactive)
  notifyMessages: true,       // messages privés Roblox : une notif bureau par message reçu (background/messages.js)

  // --- Suivi des trades envoyes -----------------------------------------
  autoTrackOutbound: false,   // suivre automatiquement TOUS les trades envoyes
  autoTrackCounters: true,    // suivre automatiquement les trades que JE contre
  notifyUntrackedOutbound: false, // alerter aussi pour les envoyes non suivis
  notifyOutbound: {
    accepted: true,
    declined: true,
    countered: true,
    expired: false,
    error: true
  },
  counterWindowMinutes: 90,   // fenetre de rapprochement d'une contre-offre

  // --- Notifications -----------------------------------------------------
  desktopNotifications: true,
  requireInteraction: false,  // la notif reste a l'ecran jusqu'au clic
  showItems: true,            // detail des objets dans la notif
  openOnClick: true,
  maxNotificationsPerPoll: 5, // au-dela -> une notif resume
  badge: true,
  // Le jugement d'une notification de trade (common/notif-score.js, 12 déc.) :
  projectedKeep: 50,          // un projected REÇU sans value compte pour ce % de son RAP gonflé (100 = comme avant)
  smallWin: 1000,             // un gain sous ce montant est un « petit gain » : son neutre, pas « Bon gain » (0 = aucun)
  notifySales: 'limited',     // ventes de mes items (background/sales.js) : off | limited (limiteds seulement) | all (UGC compris)
  // Deals Rolimon's en notification (background/deal-alerts.js) : un limited mis en vente sous sa value.
  dealAlerts: false,
  dealMinPct: 20,             // remise minimum sous la value (le RAP pour un item sans value), en %
  dealMinValue: 1000,         // value minimum de l'item
  dealMaxPrice: 0,            // prix maximum, en R$ (0 = sans plafond)
  dealSkipProjected: true,    // jamais un projected

  // --- Son ---------------------------------------------------------------
  sound: true,
  // Un son par famille d'evenement (cle de SOUNDS, `none` = silence).
  // L'ancien reglage unique `soundName` est migre vers `sounds.inbound`.
  sounds: {
    inbound:  'chime',        // trade recu, contre-offre
    accepted: 'success',      // trade accepte / complete
    declined: 'ping',         // refuse, contre, expire
    error:    'alert',        // « Rejected due to an error », intervention Roblox
    revalued: 'coins',        // objet possede reevalue par Rolimon's
    message:  'ping',         // message prive Roblox
    sale:     'coins',        // un de mes items vendu
    deal:     'ping',         // deal Rolimon's sous mes criteres
    watch:    'ping'          // watchlist : best price qui bouge, item vendu (14 déc.)
  },
  volume: 0.6,
  // Trade recu ou conclu : le son dit sa qualite (5 notes, du tres mauvais au
  // tres bon) a la place du son choisi. Un trade sans cote garde le sien.
  soundByQuality: true,
  gradeSound: 'transpose',   // ... avec quels sons : variantes du son de la ligne : transpose | mood (retombe / brille) | grow (moins / plus de notes), common/tones.js

  // --- Valeurs / analyse -------------------------------------------------
  useRolimons: true,          // cotes Rolimon's (repli RAP si indispo)
  rolimonsProfit: true,       // ma page joueur Rolimon's : profit de chaque item depuis que je l'ai (content/rolimons-profit.js)
  rolimonsAds: true,          // trade ads de rolimons.com : trade ads publiées, value, RAP, rang et dernière connexion de chaque joueur (content/rolimons-ads.js)
  robloxPrefetch: true,       // roblox.com plus fluide (content/smooth.js) : la page d'un lien survolé se télécharge d'avance
  robloxLazyRender: true,     // … les cartes du catalogue hors de l'écran ne sont pas dessinées
  robloxLight: false,         // … ni animations, ni flous, ni vidéos qui démarrent seules
  rolimonsAdFree: true,       // rolimons.com sans les pubs NitroPay (content/rolimons-adfree.js)
  routilityAdFree: false,     // routility.io sans les pubs NitroPay (content/routility-adfree.js) ; permission demandée en cochant
  valueSource: 'rolimons',    // values RoUtility : rolimons (off) | both (côte à côte) | routility (remplace)
  valueBasis: 'value',        // base de calcul : value | rap | prudent
  speculativeRatio: 1.6,      // value >= N x RAP -> cote signalee comme speculative
  robuxTax: true,             // compter les Robux recus nets des 30 % preleves par Roblox
  trackPortfolio: true,       // suivre la valeur totale du compte (profil Rolimon's)
  // Reevaluation des objets possedes : prevenir quand Rolimon's revise la
  // cote d'un objet de l'inventaire d'au moins ce pourcentage.
  revalAlerts: true,
  revalMinPercent: 10,

  // --- Reperes sur les objets (popup et pages Roblox) ---------------------
  showRare: true,             // petit diamant sur les objets « rares » de Rolimon's
  showLuckyCat: true,         // l'exemplaire tire par le Lucky Cat de Rolimon's

  // --- Mode anonyme (le pseudo est toujours masqué) -----------------------
  anonShowValues: false,      // garder value, RAP, rang et gains visibles
  anonShowRobux: false,       // garder le solde de Robux visible sur roblox.com

  // --- Apparence sur roblox.com -------------------------------------------
  pageDelta: true,            // ecarts RAP / Value et cote des objets sur la page des trades Roblox
  pageItemValues: true,       // cote Rolimon's sous chaque objet et total des deux offres
  hideDoubles: false,         // cacher les values de RoPro et RoValk là où la nôtre est affichée (page des trades)
  // Ton image en fond (cle `pageBgImage`, options/fond.js) : sur roblox.com, dans RoNote ; son voile en %, son flou en px, la force
  // de ses couleurs et son zoom en %, le point qu'on garde au centre, et son nom si elle vient de la galerie.
  pageBgRoblox: true, pageBgApp: true,
  pageBgDim: 60, pageBgBlur: 0, pageBgSat: 100, pageBgZoom: 100, pageBgX: 50, pageBgY: 50, pageBgName: '',
  itemPageValue: true,        // value et lien Rolimon's sur la page d'un limited Roblox
  dayTransactions: true,      // le même item sur une ligne par jour, page Transactions de Roblox
  quickSell: true,            // vente rapide de mes copies sur la page d'un limited Roblox
  profileCard: true,          // value, RAP, aperçu d'inventaire et Discord sur le profil Roblox d'un joueur
  profileHeader: true,        // pastilles value / RAP / rang à côté de « Friends » et dernière connexion sous le pseudo
  profilePanel: true,         // Tenue, Store, Jeux, Collections rangés dans un panneau (clic sur l'avatar)
  profileChart: true,         // courbe Rolimon's de la value sur la carte
  profileTrades: true,        // derniers trades du joueur (RoNote premium Insider / Elite)
  sentHistory: false,         // page d'envoi d'un trade : mes derniers objets envoyes (Insider / Elite, desactive par defaut)
  bannerGain: '#3fbf7f',      // bandeau des ecarts sur la page Roblox : couleur d'un gain (theme Neuronal)
  bannerLoss: '#f0565e',      // ... d'une perte
  bannerStyle: 'soft',        // soft | vivid | neon | solid | glass
  bannerSize: 'm',            // s | m | l
  bannerShow: 'both',         // both | value | rap
  bannerFormat: 'full',       // full (+2 345) | short (+2,3k)
  bannerPct: true,            // le pourcentage entre parentheses
  tradeAutoFill: false,       // « Remplissage auto » (Deals, Profils) : le bouton Trade met déjà les items de l'annonce (popup/deals.js) ; avant le 8 déc. dans le localStorage du popup, donc ni synchronisé ni exporté
  composeInPopup: true,       // le bouton Trade (Profils, Deals) ouvre l'éditeur de RoNote (popup/counter.js)
  gamePlayButton: true,       // bouton ▶ sur les vignettes de jeux de roblox.com (content/play-button.js)
  listBadges: true,           // ecarts RAP / Value sur chaque ligne des listes de trades Roblox
  listShow: 'both',           // both | value | rap
  listFormat: 'full',         // full (+2 345) | short (+2,3k) | pct (+12 %)
  listStyle: 'text',          // text | soft | vivid | neon | solid (les styles du bandeau)
  listSize: 'm',              // s | m | l
  listLabels: true,           // les libelles « RAP » / « Value » devant les chiffres
  listGain: '',               // couleurs propres a la colonne ; vide = celles du bandeau
  listLoss: '',
  projectedColor: '#e3b04b',  // fond du badge « projected » sur la page Roblox
  projectedSize: 'm',         // s | m | l ; l'image importee est a part (cle projectedIcon)
  projectedShape: 'rounded',  // rounded | circle | square
  projectedCorner: 'left',    // left | right : coin haut de la vignette
  demandIcon: 'bars',          // icone de la note de demande (content/demand-icons.js) ; image importee a part (cle demandIconImage)
  proofMask: 'dots',           // mode proof (page des trades) : 'dots' | 'blur' | 'blank' | 'image' (image importee, cle proofImage)
  proofZone: 'trade',          // ce que la capture du panneau proof prend : 'trade' (le trade seul) | 'list' (avec la liste)
  proofScope: 'others',        // ce que le mode proof cache : 'others' (les autres trades) | 'list' (toute la liste)

  // --- Filtres (uniquement pour les trades RECUS) ------------------------
  onlyWins: false,            // ne notifier que si gain de valeur
  minGainPercent: 0,          // gain minimum en % pour notifier
  minTheirValue: 0,           // valeur minimum de ce qu'on me propose
  minGainValue: 0,            // gain minimum en value (0 = désactivé) : un +40 % sur un trade de 2k ne sonne plus
  ignoreProjected: false,     // ignorer les trades contenant un item "projected"
  ignoredUsers: [],           // [{id, name}]
  favUsers: [],               // joueurs favoris [{id, name, at}]
  laterUsers: [],             // joueurs à qui envoyer un trade plus tard [{id, name, at}]
  pinnedTools: [],            // outils du sommaire Premium épinglés sur le rail du popup (4 au plus, popup.js renderPins)
  // Jeux à rejoindre d'un clic, pied du popup [{placeId, name, thumb}] (QUICK_MAX au plus, popup/quickjoin.js). D'office, les trois
  // de MYd (21 déc.) ; leur image est lue au premier affichage (les liens rbxcdn expirent, pas de lien figé ici).
  quickJoins: [
    { placeId: 70501379, name: 'Trade Hangout', thumb: '' },
    { placeId: 136550328711171, name: 'Neuronal - Trade Tracker', thumb: '' },
    { placeId: 72767310945608, name: 'Flex Avenue 💎', thumb: '' }
  ],
  watchPriceAlerts: true,     // watchlist : alerte quand le best price bouge nettement (background/watchlist.js)
  watchMoveMin: 25,           // … d'au moins ce % du RAP depuis la dernière alerte (25 = comme Discord)
  watchSaleAlerts: true,      // watchlist : alerte à chaque vente de l'item (son RAP Rolimon's a bougé)
  watchList: [],              // watchlist : items voulus [{id, kind: 'asset'|'bundle', name, target}] (background/watchlist.js)
  alwaysNotifyCounters: true, // une contre-offre passe outre les filtres

  // --- Heures silencieuses -----------------------------------------------
  quietHours: { enabled: false, start: '23:00', end: '08:00', stillNotify: false },

  historyLimit: 300
};

/**
 * Le reseau Neuronal (neuronal.live) : la route de lecture que le bot ouvre a
 * l'extension (/ext/v1, voir background/neuronal.js) et l'origine a demander
 * en permission optionnelle. Aucune autre adresse de Neuronal n'est appelee.
 */
export const NEURONAL = {
  site: 'https://neuronal.live/network',
  ronote: 'https://neuronal.live/ronote',
  rafk: 'https://neuronal.live/rafk',
  api: 'https://neuronal.live/ext/v1/',
  origins: ['https://neuronal.live/*']
};

export const SOUNDS = {
  chime:   'Carillon',
  ping:    'Ping',
  coins:   'Pièces',
  alert:   'Alerte',
  success: 'Fanfare',
  down:    'Descendant',
  none:    'Aucun'
};

/** Familles de son, dans l'ordre ou elles sont jouees quand plusieurs tombent ensemble. */
export const SOUND_GROUPS = ['inbound', 'accepted', 'sale', 'deal', 'watch', 'error', 'declined', 'revalued', 'message'];

const GROUP_OF = {
  sale: 'sale', deal: 'deal', watch: 'watch',
  inbound: 'inbound', counter: 'inbound',
  completed: 'accepted', outbound_accepted: 'accepted',
  outbound_declined: 'declined', outbound_countered: 'declined', outbound_expired: 'declined',
  trade_error: 'error',
  revalued: 'revalued',
  message: 'message'
};

/** Famille de son d'un type d'evenement (inconnu -> comme un trade recu). */
export const soundGroupOf = (kind) => GROUP_OF[kind] || 'inbound';
