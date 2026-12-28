# Publier RoNote sur Microsoft Edge Add-ons

Document de travail, vérifié sur la documentation de Microsoft le 28 décembre 2026. Retour au [README](../README.md).
Le paquet est **celui de Chrome**, sans changement : essayé dans Edge 159 (popup, barre latérale, réglages, pages de trade, son, notifications, Mass send).

## 1. Le compte (gratuit)

- <https://partner.microsoft.com/dashboard/microsoftedge/public/login>, avec un compte Microsoft **personnel** (Outlook, Hotmail, Live, ou créé par GitHub).
  Un compte d'école ou de travail tombe sur « We don't recognize the program you are trying to enroll in » : le déconnecter, ou passer par une fenêtre privée.
- Type **Individual**. Le type et le pays ne se changent plus ensuite. Le nom d'éditeur est **public**.

## 2. Le formulaire

| Champ | Valeur |
|---|---|
| Paquet | `ronote-chrome-vX.Y.Z.zip` de la Release GitHub (pas celui de `dist/`, qui peut contenir du travail en cours) |
| Visibility / Markets | Public / tous |
| Category | *Productivity* |
| Website / Support | `https://neuronal.live/ronote` / `https://github.com/cpu-alt/RoNote/issues` |
| Privacy policy | `https://cpu-alt.github.io/RoNote/privacy.html` |
| Single purpose, permissions, données | [publication-web-store.md](publication-web-store.md), §2 à §4 ; pour `offscreen`, le texte ci-dessous |
| Remote code | No |
| Description (anglais, 250 à 10 000 caractères) | [publication-web-store.md](publication-web-store.md), §1 |
| Logo | `store-assets/logo-300x300.png` |
| Captures (6 au plus) | `ronote-trades`, `ronote-flex`, `ronote-inbound`, `ronote-stats`, `ronote-player`, `ronote-home` (1280 × 800) |
| Vignettes | `promo-small-440x280.png`, `promo-marquee-1400x560.png` |
| Search terms (7 au plus, 21 mots au total) | `roblox trade`, `roblox limiteds`, `trade value`, `trade alerts`, `rap value`, `trade ads`, `roblox trading` |

`offscreen` :

```
Play the alert sound. An extension service worker cannot produce audio; the offscreen document is the API the browser provides for exactly this.
```

**Notes for certification** (obligatoires à chaque envoi, moins de 2 000 caractères) : [notes-reviewer-edge.txt](notes-reviewer-edge.txt), repris tel quel par l'envoi automatique.

Pièges du formulaire : une seule justification pour tous les sites (1 000 caractères) ; une langue sans fiche bloque l'envoi, la retirer (elle se rajoute) ;
l'étape *Store listings* ne passe au vert qu'après un nouvel enregistrement de la fiche anglaise ; captures à déposer une par une ; zip de plus de 10 Mo à glisser à la main.

## 3. Après la première publication

- 2.22.0 envoyée le 29 décembre 2026, en vérification (7 jours ouvrés annoncés). Identifiant Edge : `jnjijpociihicbjbjgobkhbglkfiokpn`, Product ID : `fa5ed242-dab7-4459-a935-4bb8fcd83eb3`.
- Secrets de l'envoi automatique : [publication-auto.md](publication-auto.md), §4.
- L'identifiant de l'extension n'est pas celui de Chrome. À reprendre côté Neuronal : `RONOTE_CHROME_ID` (la page /ronote ne reconnaît que lui),
  un bouton Edge, et `ronote_ext_redirects` s'il est rempli (il est vide : toute adresse d'extension est acceptée).
- Quelqu'un qui installe les deux versions reçoit ses alertes en double : le bouton Edge doit remplacer celui de Chrome sur Edge, pas s'y ajouter.
