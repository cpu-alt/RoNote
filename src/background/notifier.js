import { B, HAS_OFFSCREEN, IS_FIREFOX, safe } from '../common/shim.js';
import { playToneInPage, playAudioInPage, CUSTOM_MAX_MS, GRADE_TONES } from '../common/tones.js';
import { SOUND_GROUPS, soundGroupOf } from '../common/defaults.js';
import { fmtNum, fmtFull, fmtPct, fmtSigned, inQuietHours, sleep, serialQueue } from '../common/utils.js';
import { tradeScore } from '../common/notif-score.js';
import { TRADE_URL, TAB_URL, ASSET_URL, BUNDLE_URL } from '../common/api.js';
import { BASIS_SHORT } from '../common/roli.js';
import { t, p as plural } from '../common/i18n.js';

const FALLBACK_ICON = B.runtime.getURL('icons/icon128.png');

/* ------------------------ ce qu'ouvre un clic ------------------------- */

/**
 * La destination de chaque notification, pour le clic et ses boutons.
 *
 * Elle a sa propre cle de stockage. Elle vivait dans `state`, que la
 * verification relit au debut et reecrit a la fin : les entrees ajoutees entre
 * les deux par les notifications de ce meme passage etaient ecrasees, et le
 * clic n'ouvrait plus rien. Une file d'attente evite aussi que deux
 * notifications simultanees se volent leur entree.
 */
const NOTIF_KEY = 'notifMap';
const NOTIF_KEEP = 24 * 60 * 60 * 1000;
const notifQueue = serialQueue();

function editNotifMap(fn) {
  return notifQueue(async () => {
    const { [NOTIF_KEY]: stored } = await B.storage.local.get(NOTIF_KEY);
    const map = stored && typeof stored === 'object' ? stored : {};
    if (fn(map) === false) return;
    await B.storage.local.set({ [NOTIF_KEY]: map });
  });
}

function rememberNotif(id, rec) {
  return editNotifMap((map) => {
    const now = Date.now();
    map[id] = { ...rec, at: now };
    for (const [k, v] of Object.entries(map)) {
      if (now - (v?.at || 0) > NOTIF_KEEP) delete map[k];
    }
  });
}

export async function notifTarget(id) {
  const { [NOTIF_KEY]: map } = await B.storage.local.get(NOTIF_KEY);
  return map?.[id] || null;
}

export function forgetNotif(id) {
  return editNotifMap((map) => {
    if (!map[id]) return false;
    delete map[id];
  });
}

/* ------------------------------- son ---------------------------------- */

const OFFSCREEN_URL = 'offscreen/offscreen.html';
let creating = null;   // creation en cours : deux sons rapproches ne la doublent pas

/** Le document offscreen existe-t-il ENCORE ? (null = impossible a savoir) */
async function hasOffscreen() {
  try {
    const ctxs = await chrome.runtime.getContexts?.({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    return Array.isArray(ctxs) ? ctxs.length > 0 : null;
  } catch { return null; }
}

/**
 * Chrome FERME de lui-meme un document offscreen ouvert pour de l'audio des
 * qu'il n'a rien joue pendant 30 s. L'ancien drapeau « deja cree » restait
 * vrai apres cette fermeture : le message partait dans le vide, et le son
 * manquait une fois sur deux. On demande donc au navigateur, a chaque fois,
 * si le document est toujours la : et on le recree sinon.
 */
async function ensureOffscreen({ recreate = false } = {}) {
  if (!HAS_OFFSCREEN) return false;
  const present = await hasOffscreen();
  if (present && !recreate) return true;
  if (present) await safe(() => chrome.offscreen.closeDocument());
  if (!creating) {
    creating = chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: ['AUDIO_PLAYBACK'],
      justification: "Jouer le son d'alerte lors d'un evenement de trade."
    }).then(
      () => true,
      (e) => String(e?.message || e).includes('Only a single offscreen')
    ).finally(() => { creating = null; });
  }
  return creating;
}

async function playOffscreen(sound, volume, data = null) {
  const msg = { type: 'ronote:play-sound', sound, volume, data };
  for (let attempt = 0; attempt < 3; attempt++) {
    // Dernier essai : on repart d'un document neuf, au cas ou l'existant
    // serait la sans ecouter (script pas charge, page en erreur).
    if (!(await ensureOffscreen({ recreate: attempt === 2 }))) return false;
    const r = await safe(() => B.runtime.sendMessage(msg), null);
    if (r?.ok) return true;
    // Document tout juste cree : son ecouteur n'est pas encore en place.
    await sleep(250 * (attempt + 1));
  }
  return false;
}

/** Repli quand offscreen n'existe pas (Firefox) : on joue le son dans un onglet. */
async function playViaTab(sound, volume, data = null) {
  if (!B.tabs?.query || !B.scripting?.executeScript) return false;
  const tabs = await safe(() => B.tabs.query({ url: ['*://*.roblox.com/*', 'http://*/*', 'https://*/*'] }), []);
  const candidates = (tabs || []).filter(t => t.id && !t.discarded).sort((a, b) => {
    const ra = /roblox\.com/.test(a.url || '') ? 0 : 1;
    const rb = /roblox\.com/.test(b.url || '') ? 0 : 1;
    return ra - rb || (b.active ? 1 : 0) - (a.active ? 1 : 0);
  });
  for (const t of candidates.slice(0, 3)) {
    const r = await safe(() => B.scripting.executeScript(data
      ? { target: { tabId: t.id }, args: [data, volume, CUSTOM_MAX_MS], func: playAudioInPage }
      : { target: { tabId: t.id }, args: [sound, volume], func: playToneInPage }
    ), null);
    if (r?.[0]?.result) return true;
  }
  return false;
}

/**
 * Joue UN son. Sans `name`, celui des trades recus.
 * `force` : jouer meme si le son est desactive (bouton d'ecoute des reglages).
 * @returns true si un son est reellement parti.
 */
export async function playSound(settings, name = null, { force = false } = {}) {
  if (!settings.sound && !force) return false;
  let sound = name || settings.sounds?.inbound || 'chime';
  if (sound === 'none') return false;
  const vol = settings.volume ?? 0.6;
  // Un son importe (Reglages > Son) : « custom:<id> ». Supprime ou illisible,
  // on joue le carillon plutot que rien.
  let data = null;
  const custom = /^custom:([a-z0-9]+)$/i.exec(sound);
  if (custom) {
    const got = await safe(() => B.storage.local.get('customSounds'), {});
    data = (got?.customSounds || []).find(x => x.id === custom[1])?.data || null;
    sound = 'chime';
    if (data && (await playOffscreen(sound, vol, data) || await playViaTab(sound, vol, data))) return true;
  }
  if (await playOffscreen(sound, vol)) return true;
  return playViaTab(sound, vol);
}

/** Familles dont le son peut dire la qualite du trade. */
const GRADED = new Set(['inbound', 'accepted']);

/**
 * Le son d'une famille pour ce passage. Avec `soundByQuality`, un trade recu
 * ou conclu joue la note de sa qualite ; plusieurs dans le meme passage : la
 * meilleure, celle qui merite qu'on se leve. Un trade sans cote garde le son
 * choisi. Une famille coupee (`none`) reste muette.
 */
export function soundFor(group, events, settings) {
  const chosen = settings.sounds?.[group] || 'none';
  if (chosen === 'none' || !settings.soundByQuality || !GRADED.has(group)) return chosen;
  // La note du trade jugé comme la notification (projected ramené à sa place, petit gain neutre).
  const best = Math.max(0, ...events.filter(e => soundGroupOf(e.kind) === group).map(e => tradeScore(e.analysis, settings)?.grade || 0));
  return best ? GRADE_TONES[best - 1] : chosen;
}

/**
 * Les sons d'un passage : une famille = un son, joues a la suite dans un
 * ordre fixe (recu, accepte, erreur, refuse). Un trade recu et un trade
 * accepte dans le meme passage donnent donc deux sons distincts.
 * `events` : les cartes du passage (ou de simples types, comme avant).
 */
export async function playSoundsFor(events, settings) {
  if (!settings.sound) return 0;
  const list = (events || []).map(e => (typeof e === 'string' ? { kind: e } : e));
  const groups = new Set(list.map(e => soundGroupOf(e.kind)));
  let played = 0;
  for (const g of SOUND_GROUPS) {
    if (!groups.has(g)) continue;
    const sound = soundFor(g, list, settings);
    if (sound === 'none') continue;
    if (played) await sleep(1100);
    if (await playSound(settings, sound)) played++;
  }
  return played;
}

/* ------------------------------ icones -------------------------------- */

const ICON_CAP = 60;
const iconCache = new Map();   // url -> data: URL (ou null si irrecuperable)

/**
 * Chrome n'accepte pour icone qu'une ressource de l'extension, un blob ou un
 * data: URL. Donner l'URL du portrait sur le CDN Roblox faisait echouer la
 * creation « riche » de la notification, qui repartait alors en version
 * degradee (icone generique, sans boutons) : quand elle ne prenait pas
 * plusieurs secondes a echouer. On telecharge donc le portrait nous-memes.
 */
async function iconData(url) {
  if (!url) return null;
  if (iconCache.has(url)) return iconCache.get(url);
  const data = await safe(async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) return null;
      const buf = new Uint8Array(await r.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      }
      return `data:${r.headers.get('content-type') || 'image/png'};base64,${btoa(bin)}`;
    } finally { clearTimeout(timer); }
  }, null);
  if (iconCache.size >= ICON_CAP) iconCache.delete(iconCache.keys().next().value);
  iconCache.set(url, data);
  return data;
}

/* --------------------------- notifications ----------------------------- */

async function create(id, opts) {
  // Firefox refuse les proprietes qu'il ne connait pas : on degrade proprement.
  const base = {
    type: 'basic',
    iconUrl: opts.iconUrl || FALLBACK_ICON,
    title: opts.title,
    message: opts.message
  };
  const rich = IS_FIREFOX ? base : {
    ...base,
    contextMessage: opts.contextMessage,
    requireInteraction: !!opts.requireInteraction,
    silent: true,                 // on gere le son nous-memes
    priority: opts.priority ?? 1,
    buttons: opts.buttons
  };
  try {
    await B.notifications.create(id, rich);
    return true;
  } catch (e) {
    console.debug('[RoNote] notification riche refusée :', e?.message || e);
    try {
      await B.notifications.create(id, { ...base, iconUrl: FALLBACK_ICON });
      return true;
    } catch (e2) {
      console.warn('[RoNote] notification impossible :', e2?.message || e2);
      return false;
    }
  }
}

/**
 * Chaque type d'evenement : icone, titre, et point de vue a afficher.
 * `mine` = ce que je donne, `theirs` = ce que je recois.
 */
export const KIND_META = {
  inbound:            { icon: '📥', title: 'Nouveau trade reçu',      prio: 2 },
  counter:            { icon: '🔄', title: 'Contre-offre reçue',      prio: 2 },
  completed:          { icon: '✅', title: 'Trade complété',          prio: 1 },
  outbound_accepted:  { icon: '🎉', title: 'Ton trade a été accepté', prio: 2 },
  outbound_declined:  { icon: '❌', title: 'Ton trade a été refusé',  prio: 1 },
  outbound_countered: { icon: '🔄', title: 'Ton trade a été contré',  prio: 2 },
  outbound_expired:   { icon: '⏳', title: 'Ton trade a expiré',      prio: 1 },
  trade_error:        { icon: '⚠️', title: 'Trade rejeté (erreur Roblox)', prio: 2 }
};

/** Ce qui se juge au gain : le titre porte l'écart (+4,2k, +32 %) au lieu du type, rappelé dessous. */
const WITH_GAIN = new Set(['inbound', 'counter', 'completed', 'outbound_accepted']);

function itemsLine(side, max = 3) {
  const names = side.items.map(i => i.unknown ? `${i.name} ❔` : i.name);
  const shown = names.slice(0, max).join(', ');
  const rest = names.length > max ? ` +${names.length - max}` : '';
  const rbx = side.robux > 0 ? `${names.length ? ' + ' : ''}R$ ${fmtNum(side.robux)}` : '';
  return (shown + rest + rbx) || 'N/A';
}

/**
 * @param card {kind, tradeId, partner, headshot, analysis, url, counterTo, round}
 */
export async function notifyTrade(card, settings) {
  if (!settings.desktopNotifications) return null;
  if (inQuietHours(settings.quietHours) && !settings.quietHours.stillNotify) return null;

  const meta = KIND_META[card.kind] || KIND_META.inbound;
  const a = card.analysis;
  const s = a ? tradeScore(a, settings) : null;
  const v = s?.verdict;
  const partner = card.partner?.displayName || card.partner?.name || t('Joueur inconnu');
  const id = `ronote:${card.kind}:${card.tradeId}`;
  const done = card.kind === 'outbound_accepted' || card.kind === 'completed';
  // Le gain en titre, là où l'œil tombe : pour ce qui arrive ou se conclut, pas pour un refus.
  const gainTitle = s && !a.incomplete && WITH_GAIN.has(card.kind);

  const lines = [];
  if (s?.cut > 0) {
    lines.push('⚠️ ' + t('Projected reçu compté à {n} % : {names} (brut {pct})',
      { n: settings.projectedKeep ?? 50, names: s.traps.slice(0, 2).join(', '), pct: fmtPct(a.pctMain) }));
  }
  if (a && settings.showItems) {
    const received = t(done ? 'Tu as reçu' : 'Il donne');
    const given = t(done ? 'Tu as donné' : 'Vous donnez');
    lines.push(`${received} : ${itemsLine(a.get)}`);
    lines.push(`${given} : ${itemsLine(a.give)}`);
  } else {
    lines.push(t('Trade #{id} avec {who}', { id: card.tradeId, who: partner }));
  }
  if (card.counterTo) {
    lines.push(card.round > 1
      ? t('↩ {n}ᵉ contre-offre de la négociation (trade #{id})', { n: card.round, id: card.counterTo })
      : t('↩ En réponse à ton trade #{id}', { id: card.counterTo }));
  }

  let contextMessage;
  if (a && a.incomplete) {
    // Une cote manque (visage, objet de bundle...) : on annonce l'incertitude
    // au lieu de presenter un ecart calcule sur des totaux amputes.
    contextMessage = `${v.icon} ${t(v.label)} : ` +
      t('total incomplet · connu : reçu {a} vs donné {b}', { a: fmtNum(a.mainGet), b: fmtNum(a.mainGive) });
  } else if (a && a.divergent) {
    // La cote communautaire et les ventes reelles se contredisent : on montre
    // les deux plutot que d'en choisir une.
    contextMessage = `${v.icon} ${t(v.label)} · ` +
      t('Value {a} vs RAP {b}', { a: fmtPct(a.pctValue), b: fmtPct(a.pctRap) });
  } else if (a) {
    const flags = [
      a.projectedIncoming && !s.cut ? '⚠️ ' + t('projected') : null,
      a.speculativeIncoming ? '📈 ' + t('cote spéculative : très au-dessus des ventes réelles') : null,
      a.movedItems?.length ? '🔁 ' + t('cote révisée') : null,
      a.valueStale ? '⏳ ' + t('Cotes non actualisées') : null
    ].filter(Boolean);
    const rapAside = a.hasValues && a.basis === 'value' ? ` · RAP ${fmtPct(a.pctRap)}` : '';
    contextMessage = (gainTitle ? `${t(meta.title)} · ` : '')
      + `${v.icon} ${t(v.label)} · ${t(BASIS_SHORT[a.basis] || 'Value')} ${fmtNum(s.get)} vs ${fmtNum(s.give)} (${fmtPct(s.pct)})${rapAside}`
      + (flags.length ? ' · ' + flags.join(' · ') : '');
  } else {
    contextMessage = card.statusLabel ? t(card.statusLabel) : undefined;
  }

  const buttons = card.kind === 'inbound' || card.kind === 'counter'
    ? [{ title: t('Ouvrir le trade') }, { title: t('Ignorer {who}', { who: partner }) }]
    : [{ title: t('Ouvrir le trade') }];

  // Firefox n'a pas de permission sur rbxcdn : on garde l'icone locale.
  const icon = IS_FIREFOX ? null : await iconData(card.headshot);

  await create(id, {
    title: gainTitle
      ? `${meta.icon} ${partner} · ${v.icon} ${fmtSigned(s.delta)} (${fmtPct(s.pct)})`
      : `${meta.icon} ${t(meta.title)}, ${partner}`,
    message: lines.join('\n'),
    contextMessage,
    iconUrl: icon || FALLBACK_ICON,
    requireInteraction: settings.requireInteraction,
    priority: meta.prio,
    buttons
  });

  await rememberNotif(id, {
    url: card.url || TRADE_URL(card.tradeId),
    userId: card.partner?.id ?? null,
    userName: partner
  });
  return id;
}

const SUMMARY_TAB = {
  inbound: 'Inbound', counter: 'Inbound', completed: 'Completed',
  outbound_accepted: 'Completed', outbound_declined: 'Inactive',
  outbound_countered: 'Inactive', outbound_expired: 'Inactive', trade_error: 'Inactive'
};

export async function notifySummary(kind, count, settings) {
  if (!settings.desktopNotifications) return;
  if (inQuietHours(settings.quietHours) && !settings.quietHours.stillNotify) return;
  const meta = KIND_META[kind] || KIND_META.inbound;
  const id = `ronote:summary:${kind}:${Date.now()}`;
  await create(id, {
    title: `${meta.icon} ` + t('{n} événements', { n: count }),
    message: t('{n} × « {what} » depuis la dernière vérification.',
      { n: count, what: t(meta.title) }),
    iconUrl: FALLBACK_ICON,
    requireInteraction: false,
    priority: 1
  });
  await rememberNotif(id, { url: TAB_URL(SUMMARY_TAB[kind] || 'Inbound') });
}

/** Le récap d'absence compte ses événements par famille, dans cet ordre. */
const AWAY_LINES = [
  [['inbound'], '{n} trade reçu', '{n} trades reçus'],
  [['counter'], '{n} contre-offre', '{n} contre-offres'],
  [['outbound_accepted', 'completed'], '{n} complété', '{n} complétés'],
  [['outbound_countered'], '{n} contré', '{n} contrés'],
  [['outbound_declined'], '{n} refusé', '{n} refusés'],
  [['outbound_expired'], '{n} expiré', '{n} expirés'],
  [['trade_error'], '{n} erreur Roblox', '{n} erreurs Roblox']
];

/**
 * 12 déc. : au rallumage (Brave fermé la journée), RoNote rattrapait tout d'un coup : 15 trades reçus, des
 * refus, des contres, une erreur… soit une quinzaine de notifications et de sons pour des trades vieux de
 * plusieurs heures. À la place : UNE notification qui résume l'absence et nomme le meilleur trade reçu.
 * @param cards   événements du passage (hors réévaluations) ; @param awayMs  durée de l'absence
 * @param best    le meilleur trade reçu (notifié à part par l'appelant), ou null
 */
export async function notifyAway(cards, awayMs, best, settings) {
  if (!settings.desktopNotifications) return null;
  if (inQuietHours(settings.quietHours) && !settings.quietHours.stillNotify) return null;
  const counts = AWAY_LINES.map(([kinds, one, many]) => {
    const n = cards.filter(c => kinds.includes(c.kind)).length;
    return n ? plural(n, one, many) : null;
  }).filter(Boolean);
  const mins = Math.round(awayMs / 60000);
  const id = `ronote:away:${Date.now()}`;
  const s = best ? tradeScore(best.analysis, settings) : null;
  const who = best?.partner?.displayName || best?.partner?.name || t('Joueur inconnu');
  await create(id, {
    title: `📬 ${t('Pendant ton absence ({d})', { d: mins < 60 ? `${mins} min` : `${Math.round(mins / 60)} h` })}`,
    message: counts.join(' · '),
    contextMessage: s ? t('Meilleur reçu : {who} · {v}', { who, v: `${s.verdict.icon} ${fmtSigned(s.delta)} (${fmtPct(s.pct)})` }) : undefined,
    iconUrl: FALLBACK_ICON,
    requireInteraction: settings.requireInteraction,
    priority: 2
  });
  await rememberNotif(id, { url: TAB_URL(cards.some(c => c.kind === 'inbound' || c.kind === 'counter') ? 'Inbound' : 'Inactive') });
  return id;
}

/**
 * Objets possedes reevalues par Rolimon's : UNE notification par passage, du
 * plus gros impact au plus petit. Les revisions arrivent par lots, a chaque
 * rafraichissement de la table : une notification par objet serait du bruit.
 *
 * @param hits  rendu de detectRevaluations (revalue.js), deja trie
 */
export async function notifyRevaluations(hits, settings) {
  if (!hits?.length || !settings.desktopNotifications) return null;
  if (inQuietHours(settings.quietHours) && !settings.quietHours.stillNotify) return null;

  const arrow = (n) => (n >= 0 ? '📈' : '📉');
  const total = hits.reduce((s, h) => s + h.delta, 0);
  const top = hits[0];
  const line = (h) => `${arrow(h.pct)} ${h.name}${h.count > 1 ? ` ×${h.count}` : ''} : `
    + `${fmtNum(h.from)} → ${fmtNum(h.to)} (${fmtPct(h.pct)})`;
  const shown = hits.slice(0, 3).map(line);
  if (hits.length > 3) shown.push(t('+{n} autres', { n: hits.length - 3 }));

  const id = `ronote:revalued:${Date.now()}`;
  await create(id, {
    title: hits.length === 1
      ? `${arrow(top.pct)} ${t('Un de tes objets a été réévalué')}`
      : `${arrow(total)} ${t('{n} de tes objets ont été réévalués', { n: hits.length })}`,
    message: shown.join('\n'),
    contextMessage: t('Impact sur ton compte : {v}', { v: fmtSigned(total) }),
    iconUrl: FALLBACK_ICON,
    requireInteraction: settings.requireInteraction,
    priority: 1
  });

  await rememberNotif(id, { url: top.kind === 'bundle' ? BUNDLE_URL(top.id) : ASSET_URL(top.id) });
  return id;
}

/**
 * Un message privé Roblox : une notification par conversation. Effacée puis recréée, elle
 * réapparaît au message suivant (sinon Chrome la mettrait à jour sans la montrer).
 */
export async function notifyMessage(m, settings) {
  const id = `ronote:msg:${m.convId}`;
  const icon = IS_FIREFOX ? null : await iconData(m.headshot);
  await safe(() => B.notifications.clear(id));
  await create(id, {
    title: `💬 ${m.name || t('Joueur inconnu')}`,
    message: m.text || t('Nouveau message'),
    contextMessage: plural(m.unread, '{n} message non lu', '{n} messages non lus'),
    iconUrl: icon || FALLBACK_ICON,
    requireInteraction: settings.requireInteraction,
    priority: 2
  });
  await rememberNotif(id, { url: 'https://www.roblox.com/home' });
}

/** Un item de la watchlist sous sa cible : un clic ouvre sa page Roblox. */
export async function notifyWatch(title, message, url) {
  const id = `ronote:watch:${Date.now()}`;
  await create(id, { title, message, iconUrl: FALLBACK_ICON, priority: 2, requireInteraction: false });
  await rememberNotif(id, { url });
}

/**
 * Un de mes items vendu (background/sales.js). `sale` : { key, name, amount (R$ touchés), buyer, url, pending,
 * value, rap, count } ; `count` > 1 = plusieurs exemplaires du même item dans le passage.
 */
export async function notifySale(sale, settings) {
  const id = `ronote:sale:${sale.key}`;
  // Un limited sans value (Rolimon's ne le cote pas) garde au moins son RAP.
  const worth = (sale.value > 0 ? ` · ${t('Value {v}', { v: fmtNum(sale.value) })}` : '') + (sale.rap > 0 ? ` · RAP ${fmtNum(sale.rap)}` : '');
  await create(id, {
    title: `💰 ${t('Vendu : {name}', { name: sale.name })}${sale.count > 1 ? ` ×${sale.count}` : ''}`,
    message: sale.buyer ? t('{n} R$ pour toi · acheté par {who}', { n: fmtNum(sale.amount), who: sale.buyer })
      : t('{n} R$ pour toi', { n: fmtNum(sale.amount) }),
    contextMessage: (sale.pending ? t('Robux en attente (Pending)') : t('Robux crédités')) + worth,
    iconUrl: FALLBACK_ICON,
    requireInteraction: settings.requireInteraction,
    priority: 2
  });
  await rememberNotif(id, { url: sale.url });
}

/** Un deal Rolimon's sous mes critères (background/deal-alerts.js) : un clic ouvre l'item pour l'acheter. */
export async function notifyDeal(deal, settings) {
  const id = `ronote:deal:${deal.key}:${deal.bp}`;
  const icon = IS_FIREFOX ? null : await iconData(deal.thumb);
  await create(id, {
    title: `🏷️ ${t('Deal : {name} à {n} R$', { name: deal.name, n: fmtFull(deal.bp) })}`,
    message: (deal.ref === 'rap' ? t('−{pct} % sous le RAP ({v})', { pct: deal.off, v: fmtFull(deal.worth) })
      : t('−{pct} % sous la value ({v})', { pct: deal.off, v: fmtFull(deal.worth) }))
      + (deal.rap > 0 && deal.ref !== 'rap' ? ` · RAP ${fmtNum(deal.rap)}` : ''),
    contextMessage: t("Clique pour l'acheter avant les autres."),
    iconUrl: icon || FALLBACK_ICON,
    requireInteraction: settings.requireInteraction,
    priority: 2
  });
  await rememberNotif(id, { url: deal.url });
}

export async function notifySystem(title, message, tag = 'sys') {
  await create(`ronote:${tag}:${Date.now()}`, {
    title, message, iconUrl: FALLBACK_ICON, priority: 2, requireInteraction: false
  });
}

/* ------------------------------- badge --------------------------------- */

let lastBadge = '';   // pastille posee en dernier, pour cette vie du worker

export async function setBadge(count, settings, error = false) {
  if (!B.action?.setBadgeText) return;
  const text = error ? '!' : (settings.badge && count > 0 ? String(count > 99 ? '99+' : count) : '');
  const color = error ? '#b3261e' : '#00a2ff';
  // Appelee a chaque verification : inchangee, elle ne coute plus trois appels.
  if (text + color === lastBadge) return;
  lastBadge = text + color;
  await safe(() => B.action.setBadgeText({ text }));
  await safe(() => B.action.setBadgeBackgroundColor({ color }));
  if (B.action.setBadgeTextColor) await safe(() => B.action.setBadgeTextColor({ color: '#ffffff' }));
}
