# Publier RoNote sur le Chrome Web Store

Document de travail. Les consignes sont en français, **tous les blocs à copier-coller
sont en anglais** : c'est la langue de la fiche et celle que lisent les reviewers.
Retour au [README](../README.md).

---

## 0. Avant de commencer

| Étape | Détail |
|---|---|
| Compte développeur | 5 $ une fois, sur <https://chrome.google.com/webstore/devconsole> |
| Vérification | Google demande une adresse e-mail vérifiée et une identité |
| Paquet à téléverser | `dist/ronote-chrome-v2.16.0.zip`, produit par `python tools/build.py` |
| URL de confidentialité | `https://cpu-alt.github.io/RoNote/privacy.html` (en ligne) |

> **Choisis « Unlisted » au premier envoi.** L'installation se fait par lien, les mises
> à jour sont automatiques, mais l'extension n'apparaît pas dans la recherche. Tu
> pourras passer en « Public » plus tard, sans repasser par la case départ.

---

## 1. Store listing

> **Le nom et le résumé ne se saisissent pas.** La console les affiche en
> « Titre issu du package » / « Résumé issu du package » : ils viennent du
> manifeste, via `_locales/`. Depuis la 2.20.0, le nom est « RoNote » dans
> toutes les langues : l'en-tête du panneau latéral de Chrome affiche ce nom, et
> l'ancien (« RoNote : alertes et values de trades pour Roblox ») le chargeait.
> Les mots-clés (alertes, values, trades, Roblox) restent dans le résumé et la
> description. Rien à faire ici.

**Detailed description**

```
Know if a Roblox trade is a W or an L before you hit Accept. RoNote values every offer item by item at Rolimon's value, not RAP, flags projecteds, and alerts you the moment anything moves in your trades.

NO FALSE ALERTS
Tracking is based on the unique trade ID, never on the other player's username, a position in the list or a trade count. Decline one trade and the one below it will not notify again.

VALUE, NOT RAP
Every trade is evaluated item by item: value, RAP, and Robux counted net of the 30% Roblox tax. RoNote flags the usual traps: projected items, quotes sitting far above real sales, faces and bundle items with no value. A trade can look like a W on RAP and be an L on value: RoNote shows you both.

ON ROBLOX TRADE PAGES
Open any trade on roblox.com and RoNote adds:
• The RAP and Value gap between the two offers, green for a W, red for an L
• Rolimon's value and demand under every item, and a total for each side
• A warning badge on projected items
• A shortcut to the other player's Rolimon's profile, and a button to blur serial numbers
• Trade Flex: turn a completed trade into a shareable WIN / LOSS card, with names and serials left out

WHAT YOU GET
• Desktop notifications for inbound, completed, countered, accepted, declined and expired trades, with a sound per event
• Home: your portfolio's 24-hour move, today's offers and revaluations at a glance
• Portfolio: your account value over time, Value, RAP and collectibles on one chart, every item with its value, demand and trend
• Player cards: click an avatar to see that player's inventory value, account age, last time online and your trades together
• Revaluation alerts when Rolimon's revises the value of an item you own
• Filters: value threshold, ignored players, quiet hours
• English, French, German, Spanish, Italian, Portuguese and Indonesian, detected automatically

OPTIONAL EXTRAS (off by default)
• Automatic trade ads: compose one ad (up to 4 items you own, up to 4 items or tags you want) and RoNote posts it for you on Rolimon's and RoUtility, with the session you opened on those sites yourself, within each site's limits. No password is ever asked.
• Neuronal (neuronal.live): look up what the Neuronal trade network knows about a player or an item, and optionally contribute your own completed trades to make values more accurate.
• Share a proof (Neuronal Elite): send a screenshot of a completed trade to yourself as a Discord DM.
• Mass send: build an offer and a list of players, try it in test mode, then start it yourself. It is paced, limited per day, and can be stopped at any time.

PAID FEATURES
RoNote is free. Some extras need a paid membership of the Neuronal Discord server (Insider or Elite), which is not sold inside the extension: Neuronal lookups, Profiles and Deals, live Rolimon's deals, listing items in bulk, trade proofs, and Mass send beyond the free daily limit.

WHAT RONOTE WILL NOT DO
RoNote never sends a trade or lists an item unless you start it yourself, from a screen that shows exactly what will happen, and you can stop at any time. Accepting an inbound trade takes two deliberate clicks (the second within 5 seconds), because accepting transfers items and cannot be undone. If Roblox asks for two-step verification, RoNote asks you for the code; it never gets around it.

PRIVACY
No telemetry, no ads, no account to create. RoNote reads Roblox's public APIs and Rolimon's public value table. Nothing about you is sent anywhere unless you turn on an optional extra above: Neuronal, automatic trade ads (your ad goes to the sites you ticked) or Share a proof. Your Roblox session cookie and passwords are never read. Full policy: https://cpu-alt.github.io/RoNote/privacy.html

The code is open and verifiable: https://github.com/cpu-alt/RoNote

RoNote is an independent project, not affiliated with or endorsed by Roblox Corporation or Rolimon's.
```

**Category** : Tools · **Language** : English

---

## 2. Single purpose

Google exige une phrase décrivant *un seul* objectif.

```
RoNote has a single purpose: to help the user trade Roblox limited items, by alerting them about changes in their own trades and showing the value analysis of those trades. The optional features serve that same purpose: automatic trade ads post the trade ad the user composed (items they own, items they want) on the trade-ad sites they ticked, Rolimon's and RoUtility, with the session they opened there; Neuronal lookups ask the Neuronal network what it knows about the player or item the user opened; the Neuronal contribution, off until the user turns it on, sends that network the user's own completed trades and the lowest resale prices already read, which makes the displayed values more accurate.
```

---

## 3. Justification des permissions

Une justification par permission, **courte et concrète** : les réponses vagues
rallongent la revue.

| Permission | Justification à coller |
|---|---|
| `storage` | Keep the user's settings and trade tracking state across browser restarts. Local storage only; `storage.sync` is used only if the user turns on *Sync my devices* (off by default), to copy their settings and the ids of shown notifications to their own other devices through their browser account. |
| `unlimitedStorage` | Hold the portfolio history (one point per day) and the trade log, which outgrow the 5 MB quota of `storage.local` over months of use. Everything stays on the user's machine; nothing is synced. |
| `alarms` | Trigger the periodic trade check. A Manifest V3 service worker is suspended after a few seconds, so `alarms` is the only reliable way to wake it. |
| `notifications` | Display the desktop notifications announcing trade changes. This is the extension's core function. |
| `scripting` | Read the trade displayed in the active tab when the Roblox API does not return its detail (the case for declined trades). The script is injected only on `roblox.com`, to read content already visible on screen. In the Wardrobe, when the user clicks "Buy on Roblox", a second script puts the items they tried on into Roblox's own cart and opens it; it never clicks the purchase button, the user confirms on Roblox. |
| `offscreen` | Play the alert sound. A Chrome service worker cannot produce audio; the offscreen document is the API Chrome provides for exactly this. |
| `sidePanel` | Open RoNote in the browser's side panel, as an alternative to the popup, so it stays visible while the user browses roblox.com. The panel loads the extension's own page (`popup/popup.html?panel=1`); no remote page is ever loaded into it. |
| `identity` | Used only for *Connect Discord* (RoNote premium, for subscribers of the Neuronal Discord): `identity.launchWebAuthFlow` opens Discord's own OAuth page (scope `identify`), or Roblox's own OAuth page (scopes `openid profile`, to verify which Roblox account uses the access), when the user clicks the button. The resulting token is kept in local storage and sent only to `neuronal.live`, only on the premium requests (Neuronal lookups, Profiles, Deals). |
| `activeTab` | Used only for *Share proof* (RoNote premium, Neuronal Elite): on a completed Roblox trade, the user opens the proof panel and clicks *Send to my DMs*; `tabs.captureVisibleTab` then takes one screenshot of that tab (allowed once the user has clicked the extension's icon in it), cut to the trade, sent with the five proof lines to `neuronal.live` and returned to the same user as a Discord DM. Nothing is captured without that click, and no other tab is ever read. Without `activeTab`, the panel offers the browser's own tab sharing prompt instead. |
| Host access `<all_urls>` (optional) | Declared as an **optional** host permission and requested only when the user clicks *Allow screenshots* (Settings › Appearance › Proof mode). `tabs.captureVisibleTab` requires `activeTab` or `<all_urls>`; this lets *Share proof* capture the Roblox trade tab the user is on without first clicking the toolbar icon. The extension uses it for that screenshot, never to read or modify any page, and only after the user clicks *Send*. It also lets the user connect their **own Discord webhook** (Mass send page): RoNote then requests `https://discord.com/*` and, only during a test run that sends no trade, posts each simulated trade to that webhook. Nothing is posted without that explicit setup. |
| `declarativeNetRequestWithHostAccess` | Roblox rejects (403) authenticated requests whose `Origin` header is not its own. A session rule rewrites `Origin` and `Referer` **only for requests issued by the extension itself** (`tabIds: [-1]`, outside any tab), and only towards `roblox.com`. The user's own browsing is never modified. |
| Host access `*.roblox.com` | Read trades, items, thumbnails and public profiles from the Roblox APIs : the extension's data source. The user's own latest sales (`apis.roblox.com/transaction-records`, sales only, at most once a minute) are read to notify them when one of their items sells. When the user opens their own sales on Roblox's Transactions page, the number and total of their sales per day over the past year (`apis.roblox.com/transaction-history-api`) are read for the calendar shown there, and kept on their computer. When the user opens "My year" (or in December and January, when it is prepared ahead), their own Robux purchases of the year and twelve-month totals are read from the same source; nothing of this is sent anywhere. On `roblox.com/my/avatar`, and only when the user clicks, the avatar panel also changes what the user's own avatar wears (`avatar.roblox.com`), reading their accessories (`inventory.roblox.com`) to offer them. When the user picks copies of an item they own and confirms a price, those copies are put on sale, repriced or taken off sale (`apis.roblox.com/marketplace-sales`), one request per copy. |
| Host access `*.rolimons.com` | Download the public item value table and public item price histories, identical for every user. Look up public Rolimon's profiles by Roblox user ID, which is already public: the user's own for portfolio tracking, and another player's when the user opens that player's card. Nothing else is transmitted. This source can be disabled in the settings. On `rolimons.com/player/*` a content script runs only on the user's own player page, to show under each item what it gained since they got it (read from that page and from public price histories). On `rolimons.com/trades` and `rolimons.com/itemtrades/*`, another content script shows next to each trade ad author on screen how many ads they posted, their value, RAP, rank and when they were last online, from their public profile (can be turned off). The *Rolimon's deals* view reads the public `rolimons.com/deals` page and its public `dealactivity` API; with the optional deal alerts on, the background reads them too (the page at most every 15 minutes, the activity at most once a minute). |
| Host access `routility.io` (optional) | Requested at runtime only when the user ticks RoUtility in *Automatic trade ads* (off by default), from a click in the popup, or *Ad-free RoUtility* in the settings (off by default), which registers one packaged script on that site to hide its ads and reads nothing. The trade ads use it for two calls only: `GET /api/auth/me` (is the user signed in on routility.io) and `POST /api/ads/` (post the ad the user composed), both with the session the user opened themselves on routility.io. No password is ever asked or typed, and no cookie is read by the extension. |
| Host access `rolimons.com` (optional) | Requested at runtime, from a click on *Sign in* or *Continue on server* in *Automatic trade ads* (RoNote premium, off by default). Rolimon's sets its verification cookie for the whole `.rolimons.com` domain, and `chrome.cookies.getAll` only returns such a cookie when the extension has access to `rolimons.com` itself (access to `www.` and `api.` is not enough: the list comes back empty). Used only to read that session cookie; no page of the site is read or modified. Optional so that the update does not disable the extension. |
| `cookies` (optional) | Requested at runtime only when the user clicks *Sign in* (to check locally that the session exists after the OAuth window closes; nothing is sent) or *Continue on server* in *Automatic trade ads* (RoNote premium, off by default). Reads only the user's session on those two trade-ad sites: the cookies the browser would send to `https://api.rolimons.com/tradeads/v1/createad` and `https://routility.io/api/ads/`, or, when the browser stored them apart (third-party cookies blocked or partitioned, as in Helium or Brave), the `_RoliVerification` cookie of `rolimons.com` and the cookies of `routility.io`; never a Roblox cookie, never another site and sends them, with the ad, to `neuronal.live`, which keeps posting the ad while the user's computer is off, for the duration they pick or until they resume. Stored encrypted, never returned, erased when the user resumes, on expiry, on the site's first refusal, or when access ends. Once granted, it is also used locally: when a site answers "sign in again" although the user is signed in, the post is retried once with that session attached by a temporary declarativeNetRequest session rule on the extension's own requests to that site's API (removed right after; nothing leaves the browser). |
| Host access `neuronal.live` (optional) | Declared as an **optional** host permission: it is requested at runtime only if the user turns on Neuronal lookups or the Neuronal contribution, both off by default, and it is given back when they turn them off. A lookup sends only the Roblox ID of the player or the item whose sheet is open, with no cookie, and the endpoint only reads. The contribution sends the user's own account presence, their completed trades and the lowest resale prices the extension has already read (item ID and price only, no account data) : declared under Privacy practices below. |
| `externally_connectable` (not a permission, but reviewers ask) | Only `https://neuronal.live/*` may send a message to the extension, and it can ask exactly two things: whether RoNote is installed, with its version and whether the contribution is on, and to open RoNote's Neuronal settings page. No account data, no trade and no setting value is ever returned to the page. |

**Are you using remote code?** → **No**. All scripts ship inside the package; the
extension neither loads nor evaluates any external code.

---

## 4. Privacy practices

**URL de la politique** : l'anglaise est la version par défaut :

```
https://cpu-alt.github.io/RoNote/privacy.html
```

*(la française reste disponible sur `https://cpu-alt.github.io/RoNote/privacy.fr.html`)*

**Data usage** : depuis la 2.16.0, « non partout » est faux : l'option
*Contribuer au réseau Neuronal* transmet. Elle est coupée par défaut, mais le
formulaire se remplit sur ce que l'extension **peut** envoyer, pas sur le réglage
par défaut. Deux cases passent à *oui*, avec la précision à coller dans le champ
de description :

| Question du formulaire | Réponse |
|---|---|
| Personally identifiable information | **Yes** : `Only when the user turns on the Neuronal contribution (off by default): the Roblox user ID, username and display name of their own account, and the Roblox user ID and username of the other player in each completed trade. With the separate option Report inventories that changed (off by default), the Roblox user ID of other players whose inventory RoNote already read for a trade. These are public Roblox account identifiers. Separately, when a premium user redeems a trial key, the Roblox user IDs of the accounts signed in to RoNote on that browser are sent to neuronal.live, to refuse a key used by its own creator. No email address, no postal address, no age, no real name.` |
| Health information | No |
| Financial and payment information | No : `Robux amounts in a trade are in-game currency. RoNote never sees a payment method, a card or a real-money transaction.` |
| Authentication information | **Yes, only with Continue on server** : `the Roblox session cookie stays managed by the browser and is never read. Only if the user clicks Continue on server (off by default) are their Rolimon's and RoUtility session cookies sent, encrypted, to neuronal.live to keep posting their trade ad until they resume or the duration they picked ends; erased when they resume, on expiry or on refusal. No password is ever seen. Separately, the optional Automatic 2FA code (off by default) keeps the user's authenticator secret key, encrypted with a password only they know (PBKDF2 + AES-GCM), in the browser's storage (synced storage if the user ticks On all my PCs, so the browser vendor carries the encrypted blob to their other computers; local storage otherwise); it is never sent to the developer or any server of ours, and is used only to fill the code Roblox asks for. With Fill in the code by itself (can be switched off), the decrypted key stays in `chrome.storage.session` (memory only, cleared when the browser closes or on Lock) so the code can be filled automatically, in RoNote and in Roblox's own 2-step verification window; the roblox.com page only receives the 6-digit code.` |
| Personal communications | No |
| Location | No |
| Web history | No |
| User activity (clicks, mouse, keystrokes) | No |
| Website content | **Yes** : `Only when the user turns on the Neuronal contribution (off by default): each completed trade as the Roblox API returned it, item IDs, copy IDs (userAssetId), serial numbers, item names and the Robux on each side. With the separate option Report inventories that changed (off by default), the item IDs and counts of the other players' inventories already read for the trade editor or Mass send, without the user's account, compared by the server and not kept. Nothing else from the page or from the user's browsing. With the option off, trade data is read, displayed and kept locally, and never transmitted. Separately, with *Share a proof* (premium, Neuronal Elite), a screenshot of the completed trade the user is viewing and five proof lines they reviewed, only when they click Send, returned to them as a Discord DM and not kept by the server. With *Automatic trade ads* (off by default), the ad the user composed (item IDs they own, item IDs or tags they want, an optional note) is posted to the trade-ad sites they ticked (Rolimon's, RoUtility) with their own session on those sites.` |

**Les trois certifications à cocher** : toutes vraies pour RoNote :

- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

> **La première est celle à relire.** La contribution envoie des données à
> `neuronal.live`, site tenu par l'auteur de RoNote : ce n'est pas une revente, et
> l'envoi sert l'objectif déclaré au §2 (la justesse des values affichées), ce qui
> entre dans les *approved use cases*. C'est pour que cette lecture tienne que le
> §2 mentionne désormais les options Neuronal : si l'objectif unique n'en parle
> pas, la deuxième certification devient fausse.

---

## 5. Éléments graphiques

| Élément | Format | État |
|---|---|---|
| Icône du magasin | 128 × 128 PNG | ✅ `src/icons/icon128.png` |
| Captures d'écran | 1280 × 800, 1 à 5 | ✅ `store-assets/ronote-*.png` (interface en anglais) |
| Petite vignette promo | 440 × 280 | ✅ `store-assets/promo-small-440x280.png` |
| Vignette marquee | 1400 × 560 | ✅ `store-assets/promo-marquee-1400x560.png` |

**Ordre de téléversement des captures** (le Store les affiche dans cet ordre) :

1. `ronote-trades.png` : pages de trade Roblox : win / loss et objet projected
2. `ronote-flex.png` : Trade Flex
3. `ronote-inbound.png` : trades reçus évalués
4. `ronote-stats.png` : onglet Portefeuille
5. `ronote-player.png` : fiche joueur

En réserve, hors limite des 5 : `ronote-home.png` (onglet Accueil).

Pour les régénérer après un changement d'interface :

```bash
python tools/serve.py
```

puis, dans un autre terminal, Chrome en headless (`--window-size=1280,800
--virtual-time-budget=12000 --screenshot=…`) sur :

| Capture | URL (sous `http://127.0.0.1:8777/tools/preview/`) |
|---|---|
| `ronote-trades.png` | `_shot-trades.html?lang=en` (`--virtual-time-budget=14000`) |
| `ronote-flex.png` | `_shot-flex.html?lang=en` |
| `ronote-inbound.png` | `_shot.html?tab=inbound&lang=en&promo=1` |
| `ronote-stats.png` | `_shot.html?tab=stats&lang=en&promo=1&series=v,r,n&scrub=0.72` |
| `ronote-player.png` | `_shot.html?tab=inbound&player=1&lang=en&promo=1` |
| `ronote-home.png` | `_shot.html?tab=home&lang=en&promo=1` |

`promo=1` décale la courbe de démo pour qu'elle finisse en hausse et fait
annoncer la version du manifeste par l'accueil. Les deux vignettes viennent de
`_promo.html?size=small` (440 × 280) et `_promo.html?size=marquee` (1400 × 560) ;
le marquee découpe `ronote-home.png` et `ronote-flex.png`, donc on le
régénère **après** les captures.

> **Anonymise** : aucune capture ne doit montrer ton pseudo, ton identifiant Roblox ni
> ceux d'autres joueurs. Les captures actuelles utilisent le compte fictif
> `@DemoTrader`.

---

## 6. Points de vigilance

**Un envoi accepté, une soumission refusée.** Le 1er novembre 2026, la 2.16.0 a
été téléversée sans problème, puis `publish` a répondu « Your submission does not
meet the requirements to be published in the store. Check the Developer
Dashboard. » : le paquet est en brouillon sur l'item, c'est le dashboard qui
réclame des champs : typiquement les justifications des permissions nouvelles de
la version (ici `sidePanel` et `neuronal.live`) et le formulaire *Data usage*
quand ce qui est transmis change. Une fois le dashboard en règle, **ne pas
relancer le workflow complet** : le store refuse deux fois le même numéro de
version. La relance qui ne refait que la soumission :

```bash
gh workflow run release.yml -f tag=v2.16.0 -f cws_publish_only=true
```

**Délai de revue.** Compte plusieurs jours. Le trio « interception réseau en monde
MAIN + réécriture d'en-têtes + POST authentifié » déclenche généralement une revue
manuelle. Les justifications du §3 sont écrites pour la désamorcer.

**La marque Roblox dans le nom.** `RoNote: Trade Alerts & Values for Roblox` cite une marque
déposée. Usage descriptif, généralement toléré, mais c'est le motif de refus le plus
probable. Repli : `RoNote` tout court, Roblox seulement dans la description.

**Les conditions d'utilisation de Roblox.** Elles interdisent les programmes tiers non
autorisés qui accèdent au service ou automatisent des actions de compte. Refuser un
trade via l'API avec la session de l'utilisateur entre dans cette description. Ce
n'est pas un problème pour Google, mais Roblox peut demander un retrait : et le risque
retombe aussi sur les utilisateurs. C'est la raison principale de commencer en
« Unlisted ».

**Mass send (2.19.5).** La page Mass send envoie des trades en série depuis la session
de l'utilisateur : c'est l'automatisation la plus visible de l'extension. Garde-fous à
citer si un relecteur pose la question : rien ne part sans un clic sur *Lancer* puis une
confirmation ; un trade toutes les 30 s au plus (±20 %) ; un plafond par lancement (200) ;
arrêt sur la première limite de Roblox (429) ou vérification en deux étapes, que RoNote ne
contourne jamais ; pause et arrêt à tout moment. Aucune permission nouvelle (les lectures
passent par `*.roblox.com`, déjà déclaré) et aucune donnée nouvelle transmise hors de Roblox.
2.19.6 : deux sources de joueurs en plus, sans permission nouvelle ni donnée envoyée : la page
publique d'un item sur `www.rolimons.com` (déjà déclaré, déjà lue pour le graphique d'une fiche)
et les listes Profile discovery de Neuronal (la requête existante de l'onglet Profils, soumise au
même consentement « Fiches Neuronal »).
Côté Roblox, le risque des conditions d'utilisation ci-dessus est ici le plus fort :
l'utilisateur en est prévenu dans l'interface.

**« Mise à jour disponible » (2.19.5).** `runtime.onUpdateAvailable` et
`runtime.requestUpdateCheck` (aucune permission) ; `management.getSelf` (aucune
permission) distingue une installation en mode développeur, seule à lire
`api.github.com/repos/cpu-alt/RoNote/releases/latest` (réponse publique, CORS ouvert,
sans permission d'hôte).

---

## 7. Après publication

- ✅ README : fait le 1er novembre 2026. Les deux README ouvrent sur « Depuis le
  Chrome Web Store (recommandé) » et son lien d'installation ; la Release reste
  documentée en dessous, pour Firefox et pour une version que le store n'a pas
  encore publiée
- Créer une Release GitHub taguée pour chaque version publiée
- Toute nouvelle version repasse par une revue : incrémenter `version` dans
  `src/manifest.json` **et** dans `package.json`, ils doivent rester synchronisés
