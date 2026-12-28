# Privacy Policy : RoNote

**Last updated: 26 December 2026 · Covers version 2.20.2 and the next one**

*[Version française](PRIVACY.fr.md)*

RoNote is a browser extension that follows your Roblox trades. It works **on your own
computer**, with the Roblox session already open in your browser.

## In short

- **By default, nothing about you goes to RoNote's author.** RoNote only talks to Roblox and Rolimon's.
- **Some options do send data**, to Neuronal, Discord or the trade-ad sites. All of them are off until you turn them on, and [listed below](#options-that-send-data).
- **Never read, never sent: your Roblox password and your Roblox session cookie.**
- No ads, no telemetry, no audience tracking. Your data is never sold.

## What RoNote reads

From your browser, while you are signed in to Roblox:

- **your account**: Roblox ID, username, avatar, and whether you have Premium;
- **your trades**: players, items, Robux, dates, status;
- **your inventory**: for the portfolio, the trade editor and the alerts about your items;
- **your Robux purchases of the year**, only for "My year": they stay in your browser;
- **your latest sales**: to tell you when an item sells. Can be turned off;
- **your Robux transactions** (sales, purchases, trades, transfers, payouts): when you open Roblox's Transactions page, to show them day by day: date, amount, and the item, never its buyer's name; for a trade, a transfer or a payout, the name of the player or community. Kept on your computer. Can be turned off;
- **your latest private messages on Roblox**: the sender and the start of the text, only to show the notification. RoNote keeps the message's ID so it doesn't ring twice, never its text. Can be turned off;
- **your Robux balance**: only when the Wardrobe shows what a purchase would leave you. It isn't kept;
- **your Robux transaction summary**: your totals spent and received over twelve months, by category, for "My year", and over the period you choose on the Transactions page. Kept on your computer;
- **other players' public information**: profile, online status, tradable items, when you open their card or prepare a trade.

## Where it is stored

In your browser's **local storage**, on your computer: settings, trade tracking, account value
history, log, completed trades read for "My year" (items, serials, date and partner; read ahead in
December and January) and Robux totals, imported images and
sounds, and which of RoPro, RoValk and BTRoblox were recognized on Roblox pages (never sent).

**Sync my devices (off by default).** Your browser's own sync (Google, Microsoft or Mozilla) then
carries to your other devices: your settings, your Watchlist, the players you follow, ignore or
saved for later, and for 3 hours the IDs of the notifications already shown. A random identifier
tells your devices apart. Your trades, portfolio, log, images and sounds are never copied.

**To erase everything:** uninstall RoNote. The *Reset* buttons in the settings only reset your settings or the
trade tracking. For data an option sent elsewhere, see [Deleting your data](#deleting-your-data).

## Connections by default

| Site | Why | What it receives |
|---|---|---|
| Roblox (`roblox.com` and its image servers) | Trades, items, profiles, prices, sales, messages, avatar | The request, with the Roblox session of your browser, as when you browse the site |
| Rolimon's (`rolimons.com`) | Item values, price histories, deals, public player profiles | The page requested. For a profile, the player's public Roblox ID: yours for the portfolio and "My year", theirs for a card |

Rolimon's can be **turned off** in the settings: RoNote then uses the RAP given by Roblox.

**Pages ready on hover.** When your mouse rests on a roblox.com link, your browser asks Roblox for
that page before you click (12 a minute at most). Can be turned off.

**Installed from the GitHub zip?** RoNote reads the latest version number on `api.github.com`,
every 6 hours at most, without sending anything about you. A store install doesn't do this.

## Options that send data

Nothing in this table happens until you turn it on or click.

| Option | What is sent | To |
|---|---|---|
| Neuronal lookups | The Roblox ID of the player or item you look at; yours in "My year" | Neuronal |
| Contribute to the network | Your account, your completed trades | Neuronal |
| Report inventories that changed | Other players' inventories, already read for your trades | Neuronal |
| RoNote premium | Your Discord ID and name, your Roblox ID and username | Neuronal |
| Show my Discord | Your choice to show your Discord on your Roblox profile | Neuronal, then RoNote users |
| Share proof | A screenshot of the trade and five lines of text | Neuronal, then your Discord DMs |
| RoOp in the chat | The command you type to RoOp | Neuronal |
| Automatic trade ads | Your ad and your Roblox ID | Rolimon's, RoUtility |
| Continue on server | Your ad and your Rolimon's and RoUtility sessions | Neuronal |
| Mass send tests | The simulated trades | Your Discord channel |
| RoUtility values | Nothing about you: a public table is downloaded | RoUtility |

**Neuronal** (`neuronal.live`) is the trade network run by RoNote's author. Your browser asks for
your permission before RoNote can contact it. RoNote never sends it a cookie, except the two site
sessions of *Continue on server*.

### Neuronal lookups

When you open a player's or an item's sheet, RoNote sends **its Roblox ID** and receives what the
network knows. Other lists (demand, deals, profiles, best prices, trading bots) are downloaded without
sending anything about you. If you are a subscriber, your premium token goes with the request, to check
your access. Looking someone up never adds them to the network; if they are
already in it, Neuronal re-reads their public inventory sooner, without recording who opened the page.

When you open a Roblox profile, RoNote also sends **that player's ID** to get their Neuronal rank and,
if they chose to show it, their Discord. Their Discord picture then loads from Discord's servers.

### Contribute to the network

RoNote sends two things:

- **your account**, every 6 hours at most: Roblox ID, username, display name, RoNote version, and inventory value if the portfolio is on;
- **your completed trades**, once each: date, items with their copy and serial numbers, Robux, and the other player's Roblox ID and username.

**This is meant to be public**: your account can appear on the Neuronal map as a RoNote user, and
once verified your trades join those the network shows. Turning the option off stops it at once.

**Report inventories that changed** is a separate box that only works with the contribution. When RoNote reads another
player's inventory for the trade editor or Mass send, it also sends the list: that player's Roblox ID, their items and how many,
and the time. Your account and your own inventory are not in it. Neuronal compares the list with what it knows to decide whether
to check that player again, then forgets it: it is neither kept nor shown. Accepting the "Join the Neuronal map?" card turns it
on too; if you already contributed, it stays off until you tick it.

### RoNote premium

You sign in with **Discord**, which gives Neuronal your Discord ID and name (no e-mail, no servers,
no messages), or with a **key**. To link your Roblox account, you sign in on Roblox's own page, which
gives your ID and username, or paste a short code in your public Roblox description.

Neuronal keeps your Discord ID, your linked Roblox account and the dates of your sessions, to check your
subscription. RoNote keeps a signed token valid 24 hours. *Sign out* closes the session and deletes it.

Some premium tools send what they need to answer:

- **My profit on Rolimon's**: the IDs of your items and the date you got each one. Not stored;
- **Real price of a projected**: the IDs of the items shown;
- **Item filter in Profiles**: the items you picked. Neuronal keeps them: it is the same filter as on Discord;
- **Tracker**: the username you add, the alerts you turn on or off. Neuronal keeps them, as if you had set them on Discord;
- **Trial key**: the key and the IDs of the Roblox accounts RoNote follows, kept to prevent abuse.

### Show my Discord on my Roblox profile

Other RoNote users then see your Discord name, username and picture on your Roblox profile. Turning
it off removes them at once.

### Share proof

Only when you click *Send to my DMs*, RoNote takes a screenshot of the tab, cuts it to the trade (or
to the trade list if you choose that) and sends it with the five lines you reviewed. Neuronal sends
them back **to you** on Discord and does not keep the image.

### RoOp in the chat

RoOp is a contact added by RoNote in Roblox's chat panel. What you type to it goes to Neuronal, never to
Roblox or another player. Neuronal counts commands, it does not keep their text.

### Automatic trade ads

RoNote posts the ad you composed on the sites you ticked, every 15 minutes at most, with the session
**you** opened there. It never asks for a password.

If you allow the optional `cookies` permission, RoNote can read your Rolimon's and RoUtility cookies, never
Roblox's: to check that you are signed in, and to retry a post the site refused. They then stay in your browser.

### Continue on server

To keep posting while your PC is off, RoNote sends Neuronal your ad, its settings, the list of your
tradable items, and **your Rolimon's and RoUtility session cookies**. Neuronal stores these sessions
**encrypted** and uses them only to post your ad. They are **erased** when you click *Resume here*, when
the time you chose runs out, when a site refuses them, or when your access ends.

### Mass send tests on Discord

If you connect your own Discord webhook, each **test** (no real trade is sent) posts there the username
and Roblox ID of the targeted player, the items on both sides and the result. The webhook address stays in
your browser; *Disconnect* erases it.

## What RoNote can do on your Roblox account

RoNote acts only when you ask it to:

| Action | How you confirm |
|---|---|
| Accept, decline or cancel a trade, send a counter-offer | Two clicks |
| Send trades with **Mass send** | You launch it and confirm, then it sends by itself |
| Put an item on sale, or change its price | You type the price and confirm; a second click below RAP or the best price. In bulk: you tick the items, then confirm a summary; a single item goes in one click, two below RAP. Same on a limited's Roblox page: two clicks for several copies |
| Take an item off sale | One click on that item, or on the items you ticked |
| Unfriend or block a player | Two clicks |
| Change what your avatar wears | One click: an item in the editor, or *Save to Roblox* in the Wardrobe |

**Mass send** follows the scenario you built: at least 2 minutes between trades, 15 an hour by default
(30 at most), 200 per launch. You can pause or stop it at any time. To find players it reads public owner lists
and public inventories. Your scenarios and the list of players contacted stay on your PC.

**The Wardrobe** never buys anything: it fills Roblox's own cart, and you pay on Roblox. The outfits you try
on are drawn by Roblox without being saved.

**Two-step verification** is never bypassed. If Roblox asks for a code, you type it in RoNote, which passes it
to Roblox, or you finish on roblox.com.

## Automatic 2FA code

Off until you save your authenticator key. RoNote then fills in the 6-digit code when Roblox asks for it.

- The key is **encrypted** with a RoNote password only you know (AES-GCM 256, PBKDF2-SHA256, 600,000 rounds). That password is stored nowhere.
- With *On all my PCs* (ticked by default), the encrypted key goes through your browser's sync. Otherwise it stays on this PC.
- Once unlocked, the key stays in the browser's memory for the time you choose, or until the Mass send in progress ends. It is never written unencrypted to disk, and web pages can't read it.
- Only the 6-digit code is sent, to Roblox. The key never goes to Roblox, Neuronal or anyone else.
- *On my phone* shows the key on screen for 90 seconds, drawn on your PC.

**Keep in mind:** your key and your Roblox session are then on the same computer. Choose a strong password you
use nowhere else. *Remove* erases the key on all your PCs.

## Permissions

| Permission | What it is for |
|---|---|
| `storage`, `unlimitedStorage` | Keep your settings, log and history |
| `alarms` | Check your trades regularly |
| `notifications` | Show the alerts |
| `scripting` | Read a trade shown on screen when Roblox doesn't give its detail, fill Roblox's cart from the Wardrobe |
| `offscreen`, `sidePanel` (Chrome) | Play sounds, open RoNote in the sidebar |
| `identity` | Open the Discord or Roblox sign-in page, when you click |
| `activeTab` | Take the *Share proof* screenshot |
| `declarativeNetRequestWithHostAccess` | Set the headers of RoNote's own requests, which Roblox would otherwise refuse. Your browsing is not changed |
| `roblox.com`, `rolimons.com` | The two sites RoNote works with |
| `neuronal.live` (optional) | The Neuronal options above |
| `routility.io` (optional) | RoUtility values, trade ads, or hiding the site's ads |
| `cookies` (optional) | Automatic trade ads and *Continue on server* only. Never a Roblox cookie |
| All sites (optional) | *Allow screenshots* for Share proof. Your browser asks for `discord.com` alone for Mass send tests |

**The neuronal.live site can ask RoNote two things only:** whether it is installed (its version, and whether you
contribute), and to open its Neuronal settings. It gets no account, trade or setting.

## Deleting your data

- **On your computer**: uninstall RoNote.
- **Synced by your browser**: delete it from your Google, Microsoft or Mozilla account.
- **Neuronal**: turning an option off stops the sending, but what was already sent stays. To have your account and the trades you contributed deleted, ask the staff on the Neuronal Discord.
- **Discord, Rolimon's, RoUtility**: what was posted there follows their own rules.

## Children

RoNote asks for no age, real name, e-mail or address. The options that send data are off by default,
whatever the user's age.

## No affiliation

RoNote is an independent project. It is **not affiliated with, endorsed by, or sponsored by Roblox
Corporation or Rolimon's**. "Roblox" is a trademark of Roblox Corporation.

## Changes and contact

Any change is published on this page, with its date. The code is open: every change can be checked in the
[repository history](https://github.com/cpu-alt/RoNote/commits/main/PRIVACY.md).

A question? Open an [issue on GitHub](https://github.com/cpu-alt/RoNote/issues). Issues are public: don't put
personal information in them.
