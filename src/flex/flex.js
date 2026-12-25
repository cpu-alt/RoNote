/**
 * ==========================================================================
 *  STUDIO FLEX
 * --------------------------------------------------------------------------
 *  Un onglet de l'extension où l'on habille et exporte une carte Flex. Refait
 *  le 7 déc. (MYd : « une refonte complète, super stylé, super smooth ») : les
 *  trois Flex (Portefeuille, Bilan du mois, Trade Flex de roblox.com) passent
 *  tous par ici, avec la même galerie de fonds.
 *
 *  Pourquoi un onglet et plus une fenêtre dans la page : sur roblox.com, un
 *  script d'extension ne peut rien charger (politique de sécurité de Roblox),
 *  donc ni les fonds vidéo, ni la police, ni l'encodeur. Ici, tout marche.
 *
 *  La commande arrive par le service worker (`ronote:flex-open`), rangée dans
 *  storage.session sous `flexJobs[id]` (l'id est dans l'adresse, #id) : un
 *  rechargement de l'onglet retrouve sa carte. Rien ne quitte l'ordinateur.
 *
 *  La carte du portefeuille n'est pas une photo : le Studio la calcule (wallet.js)
 *  depuis `portfolio` et `state`, et suit en direct la période choisie dans le
 *  popup (localStorage `ronote:wallet`, commun aux pages de l'extension).
 *
 *  Studio Avatar (kind « avatar », avatar.js) : la carte n'est pas une image
 *  figée mais un calque redessiné à la taille voulue (`S.motion.frame`) : à
 *  celle de l'aperçu pendant qu'on règle, en pleine définition à l'export.
 *
 *  Réglages retenus : `flexStudio` { bg, dim, blur, out, frame, showName, sound, soundAt, soundVol, trade }. Les fonds
 *  et les sons importés vivent dans la bibliothèque (library.js, IndexedDB), tous gardés : `lib:<id>` dans `bg` ou
 *  `sound`. Un fichier se glisse n'importe où sur le Studio.
 * ==========================================================================
 */
import { B } from '../common/shim.js';
import { t, locale } from '../common/i18n.js';
import { $, send, applyLang, REDUCED_MOTION } from '../common/ui.js';
import { ic, fillIcons } from '../common/icons.js';
import { escapeHtml, clamp } from '../common/utils.js';
import { recapStats, recapMonths } from '../popup/recap.js';
import { GALLERY, DEFAULT_BG, loadBackground, compose, assetUrl, paintOf } from './backgrounds.js';
import { drawTrade, drawWallet, drawRecap, FONT, rgba } from './cards.js';
import { GifEncoder, breathe } from './gif.js';
import { muxMp4 } from './mp4.js';
import { EDGES, EDGE_W, cardEdge, strokeEdge, autoLight } from './borders.js';
import { RANGES, WALLET_KEY, walletPrefs, saveWalletPref, walletFlexData } from './wallet.js';
import { listLib, addLib, removeLib, adoptLegacy, libUrl, libThumb, dropUrl, readPack, readDrop, typeOf, genreOf, LIB_MAX } from './library.js';

const LOGO = new URL('../icons/icon128.png', import.meta.url).href;
const TRADE_DEFAULTS = { format: 'card', metric: '', caption: '', show: { grade: true, itemValues: true, serials: true, compare: true, robux: true, date: true } };
const MAX_IMPORT = 8 * 1024 * 1024;
const KIND = { trade: 'Trade Flex', wallet: 'Portfolio Flex', month: 'Bilan du mois', avatar: 'Studio Avatar' };
let AV = null;                                     // avatar.js, chargé pour le Studio Avatar seulement

const S = {
  job: null, prefs: null, lib: { bg: [], sound: [] },
  choice: null, bg: null, fg: document.createElement('canvas'), glass: [],
  anon: false, months: null, at: 0, history: null, images: [],
  busy: false, t0: performance.now(), drawing: 0,
  store: { portfolio: [], state: {} }, wprefs: walletPrefs(),
  motion: null, noTilt: false, tone: '', logo: null,
  light: { a: -0.75 * Math.PI, mouse: null }        // la lumière de la bordure : son angle, et celui de la souris
};

/**
 * La carte à l'instant `tt`, à `w` pixels de large : le calque vivant (Studio Avatar) redessiné à cette
 * taille, ou la carte figée. `glass` est en pixels de ce calque.
 */
const frames = new Map();
function fgAt(tt, w) {
  if (!S.motion) return { fg: S.fg, glass: S.glass };
  w = Math.max(64, Math.round(w));
  let c = frames.get(w);
  if (!c) { if (frames.size > 3) frames.clear(); c = document.createElement('canvas'); frames.set(w, c); }
  const h = Math.round(w * S.fg.height / S.fg.width);
  if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h });
  return { fg: c, glass: S.motion.frame(c, tt).glass };
}
/**
 * Format TikTok (8 déc., refait le même jour : « 100 fois mieux, niveau attraction ») : 1080 × 1920.
 * Le fond en plein cadre, flou, qui respire lentement (Ken Burns) ; des poussières de lumière qui
 * montent ; un halo de la couleur du résultat (vert, rouge, gris) derrière la carte, qui flotte ;
 * un reflet passe sur la carte au début de chaque boucle. En haut, ton pseudo si tu le montres (pas de
 * titre, retiré à la demande de MYd), en bas la signature RoNote, hors des zones que TikTok recouvre (onglets en haut, légende
 * et boutons en bas). Tout dépend de `tt` (0 → 1) : la vidéo et le GIF bouclent sans couture, l'image
 * fixe est prise à `tt` = 0. Le Studio Avatar a déjà ses formats (Story) : pas pour lui.
 */
const TIKTOK = { w: 1080, h: 1920 };
const tiktok = () => S.prefs.frame === 'tiktok' && S.job?.kind !== 'avatar';
const outSize = () => (tiktok() ? TIKTOK : { w: S.fg.width, h: S.fg.height });
const NO_CARD = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });   // compose() du fond seul
const inner = document.createElement('canvas');
const back = Object.assign(document.createElement('canvas'), { width: 270, height: 480 });   // le fond en petit : le flou cache la définition
const TAU = Math.PI * 2;
// Les poussières : position, taille et vitesse fixes (graine), elles montent d'un nombre entier d'écrans par boucle.
const DUST = Array.from({ length: 34 }, (_, i) => {
  const r = (n) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  return { x: r(1), y: r(2), s: 1.5 + r(3) * 3.5, laps: 1 + Math.floor(r(4) * 2), ph: r(5), a: 0.25 + r(6) * 0.5 };
});
function renderTiktok(out, tt, bg, light) {
  const W = out.width, H = out.height, u = W / 1080, g = out.getContext('2d');
  const wave = Math.sin(tt * TAU), tone = S.tone || '#3d8eff';

  // 1. Le fond : petit, flou, assombri, puis agrandi ; il respire (zoom lent).
  compose(back, NO_CARD, bg, tt, { dim: Math.max(S.prefs.dim, 32), blur: 18 });
  g.save();
  g.clearRect(0, 0, W, H);
  const z = 1.1 + 0.035 * wave;
  g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2);
  g.imageSmoothingQuality = 'high';
  g.drawImage(back, 0, 0, W, H);
  g.restore();

  // 2. Vignette, et un voile en haut et en bas pour que les textes se lisent sur n'importe quel fond.
  const vig = g.createRadialGradient(W / 2, H * 0.5, W * 0.25, W / 2, H * 0.5, H * 0.72);
  vig.addColorStop(0, 'rgba(4,6,12,0)'); vig.addColorStop(1, 'rgba(4,6,12,.8)');
  g.fillStyle = vig; g.fillRect(0, 0, W, H);
  const veil = g.createLinearGradient(0, 0, 0, H);
  veil.addColorStop(0, 'rgba(4,6,12,.75)'); veil.addColorStop(0.24, 'rgba(4,6,12,0)');
  veil.addColorStop(0.72, 'rgba(4,6,12,0)'); veil.addColorStop(1, 'rgba(4,6,12,.8)');
  g.fillStyle = veil; g.fillRect(0, 0, W, H);

  // 3. Les poussières de lumière.
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const d of DUST) {
    const y = ((d.y - tt * d.laps) % 1 + 1) % 1, x = d.x + Math.sin((tt * d.laps + d.ph) * TAU) * 0.015;
    const a = d.a * (0.55 + 0.45 * Math.sin((tt * 2 + d.ph) * TAU));
    const R = d.s * 4 * u, dot = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, R);
    dot.addColorStop(0, `rgba(255,255,255,${a})`); dot.addColorStop(0.35, rgba(tone, a * 0.5)); dot.addColorStop(1, rgba(tone, 0));
    g.fillStyle = dot; g.fillRect(x * W - R, y * H - R, R * 2, R * 2);
  }
  g.restore();

  // 4. La carte : à 94 % de la largeur (moins si elle est haute). Titre, carte et signature forment un bloc
  //    centré dans la zone que TikTok laisse libre (de 150 à 1560 px) ; la carte y flotte.
  let cw = W * 0.94, ch = cw * S.fg.height / S.fg.width;
  const room = H * 0.6;
  if (ch > room) { cw *= room / ch; ch = room; }
  cw = Math.round(cw); ch = Math.round(ch);
  const name = myName(), headH = (name ? 96 : 0) * u, block = headH + ch + 84 * u + 76 * u;
  const top0 = Math.max(170 * u, 860 * u - block / 2);
  const x = (W - cw) / 2, y = top0 + headH + wave * 9 * u, r = cw * 0.035;

  // Le halo, qui pulse avec la boucle.
  const halo = g.createRadialGradient(W / 2, y + ch / 2, 0, W / 2, y + ch / 2, Math.max(cw, ch) * 0.95);
  halo.addColorStop(0, rgba(tone, 0.55 + 0.12 * wave)); halo.addColorStop(0.5, rgba(tone, 0.16)); halo.addColorStop(1, rgba(tone, 0));
  g.fillStyle = halo; g.fillRect(0, 0, W, H);

  if (inner.width !== cw || inner.height !== ch) Object.assign(inner, { width: cw, height: ch });
  const { fg, glass } = fgAt(tt, cw);
  // Dans la carte, le fond se calme (un peu plus sombre et flou) : le plein écran derrière montre déjà la photo.
  compose(inner, fg, bg, tt, { dim: Math.max(S.prefs.dim, 40), blur: Math.max(S.prefs.blur, 3) }, glass);
  g.save();
  g.beginPath(); g.roundRect(x, y, cw, ch, r);
  Object.assign(g, { shadowColor: 'rgba(0,0,0,.7)', shadowBlur: 70 * u, shadowOffsetY: 26 * u, fillStyle: '#0b0d12' });
  g.fill();
  g.shadowColor = 'transparent';
  g.save();
  g.clip();
  g.drawImage(inner, x, y);
  if (S.prefs.shine) shine(g, x, y, cw, ch, tt);
  g.restore();
  // La bordure choisie, au bord de la carte qui flotte (une fois et demie plus épaisse : la carte est plus petite).
  strokeEdge(g, { x, y, w: cw, h: ch, r }, (EDGE_W[S.prefs.edgeW] || 2) * 1.5 * u, tt, S.prefs.border, tone, light ?? autoLight(tt));
  g.restore();

  // 5. Ton pseudo au-dessus de la carte, si tu le montres (pas de titre : la carte dit déjà ce qu'elle est).
  if (name) {
    g.save();
    Object.assign(g, { textAlign: 'center', textBaseline: 'alphabetic', font: `800 ${46 * u}px ${FONT}`, fillStyle: '#fff',
      shadowColor: 'rgba(0,0,0,.6)', shadowBlur: 20 * u, shadowOffsetY: 3 * u });
    g.fillText(`@${name}`, W / 2, top0 + 56 * u);
    g.restore();
  }

  // 6. La signature, sous la carte, au-dessus de la légende de TikTok.
  const sy = Math.min(H - 380 * u, y - wave * 9 * u + ch + 84 * u + 38 * u), label = t('Fait avec RoNote');
  g.save();
  g.font = `700 ${30 * u}px ${FONT}`;
  const lw = g.measureText(label).width, ls = 46 * u, pw = ls + 18 * u + lw + 56 * u, px = (W - pw) / 2;
  g.beginPath(); g.roundRect(px, sy - 38 * u, pw, 76 * u, 38 * u);
  g.fillStyle = 'rgba(255,255,255,.08)'; g.fill();
  g.lineWidth = 1.5 * u; g.strokeStyle = 'rgba(255,255,255,.16)'; g.stroke();
  if (S.logo) { g.save(); g.beginPath(); g.roundRect(px + 22 * u, sy - ls / 2, ls, ls, 12 * u); g.clip(); g.drawImage(S.logo, px + 22 * u, sy - ls / 2, ls, ls); g.restore(); }
  g.fillStyle = 'rgba(255,255,255,.9)'; g.textBaseline = 'middle';
  g.fillText(label, px + 22 * u + ls + 18 * u, sy + 2 * u);
  g.restore();
}

/** L'image finale à l'instant `tt` : le fond, la carte, puis la retouche du studio photo (filtre, grain). */
/** `light` : l'angle de la lumière sur la bordure (l'aperçu suit la souris) ; absent, elle tourne avec la boucle (exports). */
function render(out, tt, bg = S.bg, light) {
  if (tiktok()) return renderTiktok(out, tt, bg, light);
  const { fg, glass } = fgAt(tt, out.width);
  compose(out, fg, bg, tt, S.prefs, glass);
  if (S.motion) return S.motion.post?.(out);          // le Studio Avatar a ses propres looks
  cardEdge(out, S.cardW, tt, S.prefs.border, S.prefs.edgeW, S.tone || '#a9b8d0', light);
  if (S.prefs.shine) shine(out.getContext('2d'), 0, 0, out.width, out.height, tt);
}
/** Le reflet : une bande de lumière en biais qui traverse la carte au début de chaque boucle (rien à tt = 0 : le PNG reste net). */
function shine(g, x, y, w, h, tt) {
  const k = tt / 0.3;
  if (k <= 0 || k >= 1) return;
  const bx = x - w * 0.4 + k * w * 1.8, band = g.createLinearGradient(bx - w * 0.18, y, bx + w * 0.18, y + h * 0.4);
  band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.5, 'rgba(255,255,255,.16)'); band.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = band; g.fillRect(x, y, w, h);
}
/** Quelque chose bouge dans l'aperçu : le fond, l'avatar, ou le cadre et le reflet de la carte. */
const moving = () => anim() || (!S.motion && (S.prefs.border !== 'none' || S.prefs.shine));   // la lumière de la bordure bouge toujours
/** Quelque chose bouge (le fond, ou l'avatar) : vidéo et GIF possibles. */
const anim = () => !!(S.bg?.animated || S.motion?.animated);
const periodOf = () => (S.bg?.animated ? S.bg.period : S.motion?.animated ? S.motion.period : 0);

const card = $('#card'), tilt = $('#tilt'), stage = $('#stage'), ambient = $('#ambient');

/* ================================ démarrage =============================== */

async function loadJob() {
  if (globalThis.__RONOTE_FLEX_JOB) return globalThis.__RONOTE_FLEX_JOB;   // tools/preview/flex.html
  const id = location.hash.slice(1);
  const area = B.storage.session ?? B.storage.local;
  const { flexJobs } = await area.get('flexJobs').catch(() => ({}));
  return id && flexJobs?.[id] || null;
}

async function loadPrefs() {
  const got = await B.storage.local.get(['flexStudio', 'flexPrefs', 'flexBg', 'flexBgCustom', 'flexBackground', 'flexSoundCustom']).catch(() => ({}));
  // Les réglages des anciennes fenêtres (Trade Flex : flexPrefs, popup : flexBg) sont repris une fois.
  const old = got.flexPrefs || {};
  const prefs = got.flexStudio || {
    bg: GALLERY.some(b => b.id === got.flexBg?.id) ? got.flexBg.id : DEFAULT_BG,
    dim: 22, blur: 0, out: 'image', v: 2,
    trade: { format: old.format, metric: old.metric, caption: old.caption, show: old.show }
  };
  if (prefs.v !== 2) { prefs.dim = Math.min(prefs.dim ?? 22, 22); prefs.v = 2; }   // 7 déc. : « qu'on voie mieux l'image derrière »
  if (!QUALITY[prefs.quality]) prefs.quality = 'hd';
  prefs.trade = { ...TRADE_DEFAULTS, ...prefs.trade, show: { ...TRADE_DEFAULTS.show, ...prefs.trade?.show } };
  // 10 déc. : la bibliothèque des imports ; l'import unique d'avant y passe une fois.
  const moved = await adoptLegacy(B, { bg: got.flexBgCustom || got.flexBackground, sound: got.flexSoundCustom }).catch(() => ({}));
  [S.lib.bg, S.lib.sound] = await Promise.all([listLib('bg'), listLib('sound')]).catch(() => [[], []]);
  if (prefs.bg === 'custom') prefs.bg = moved.bg ? `lib:${moved.bg.id}` : DEFAULT_BG;
  if (prefs.sound === 'custom') {
    prefs.sound = moved.sound ? `lib:${moved.sound.id}` : '';
    if (moved.sound && prefs.soundAt?.custom) prefs.soundAt[prefs.sound] = prefs.soundAt.custom;
  }
  await loadPersoSounds();
  prefs.soundVol ??= 60;                              // 8 déc. : « c'est un peu fort »
  prefs.soundAt ||= {};                               // le début choisi, par son
  prefs.frame ||= 'card';                             // 'card' ou 'tiktok'
  prefs.showName ??= false;                           // le pseudo sur la carte : seulement si on le demande
  if (!EDGES.some(e => e.id === prefs.border)) prefs.border = 'tone';     // 11 déc. : la bordure de la carte et son épaisseur
  if (!EDGE_W[prefs.edgeW]) prefs.edgeW = 'normal';
  prefs.shine ??= true;                               // le reflet qui passe sur la carte en vidéo
  prefs.sound = '';                                   // 11 déc. : le Studio s'ouvre sans son (MYd : le son d'avant partait d'office)
  if (!libItem(prefs.bg) && !GALLERY.some(b => b.id === prefs.bg)) prefs.bg = DEFAULT_BG;   // un import retiré, un fond dessiné d'avant le 10 déc.
  return prefs;
}
/** Une entrée de la bibliothèque, par son identifiant de réglage (`lib:<id>`). */
const libItem = (key) => [...S.lib.bg, ...S.lib.sound].find(x => `lib:${x.id}` === key) || null;
/** Le choix d'un fond : un fond de la galerie, ou une entrée de la bibliothèque (son adresse et son type). */
function choiceOf(id) {
  const it = libItem(id);
  return it ? { id, data: libUrl(it), type: it.type } : { id };
}
const savePrefs = () => B.storage.local.set({ flexStudio: S.prefs }).catch(() => {});

async function start() {
  $('#close').addEventListener('click', closeStudio);
  const [{ settings } = {}, job, prefs, store] = await Promise.all([
    B.storage.local.get('settings').catch(() => ({})), loadJob(), loadPrefs(),
    B.storage.local.get(['portfolio', 'state']).catch(() => ({})),
    document.fonts.load('800 20px "Onest"').catch(() => {})
  ]);
  applyLang(settings?.lang);
  fillIcons(document);
  Object.assign(S, { job, prefs, store: { portfolio: store?.portfolio || [], state: store?.state || {} } });
  if (!S.job) {
    document.body.classList.remove('loading');
    tilt.hidden = true; $('#panel').hidden = true; $('#empty').hidden = false;
    return;
  }
  document.title = S.job.kind === 'avatar' ? `${t('Studio Avatar')} · RoNote` : `${t(KIND[S.job.kind] || 'Flex')} · ${t('Studio Flex')}`;
  if (S.job.kind === 'avatar') await setupAvatar();
  if (S.job.kind === 'wallet') S.anon = !!S.job.wallet?.anon;
  if (S.job.kind === 'trade') setupTrade();
  if (S.job.kind === 'wallet') setupWallet();
  setupLook();
  if (S.job.kind !== 'avatar') { setupBorders(); setupStretch(); }
  setupExport();
  setupSound();
  renderGallery();
  document.body.classList.remove('loading');
  // Le fond et la carte se préparent ensemble ; la carte apparaît dès que les deux sont là.
  const [, images] = await Promise.all([
    pick(choiceOf(S.prefs.bg), false),
    S.job.kind === 'trade' ? Promise.all((S.job.trade?.images || []).map(loadImg)) : null
  ]);
  if (images) S.images = images;
  S.logo = await loadImg(LOGO);
  await drawCard();
  tilt.classList.add('ready');
  // Studio Avatar : l'entrée est une prise de vue (mise au point, puis le flash de l'appareil).
  if (S.job.kind === 'avatar') tilt.classList.add('shot');
  requestAnimationFrame(loop);
}

/** Le Studio Avatar : ses deux onglets (Studio photo, Miniature Roblox), et les gestes sur l'aperçu. */
async function setupAvatar() {
  AV = await import('./avatar.js');
  const panel = $('#panel');
  for (const id of ['#av-tabs', '#av-top', '#av-roblox', '#av-scene', '#av-foot']) $(id).hidden = false;
  const relayout = (flash = false) => {
    if (!S.job || !S.bg) return;
    drawCard().then(() => { syncAvatarStage(); syncExport(); if (flash) swapFlash(); });
  };
  // paint : l'avatar change sur place (rien à remesurer) ; la vidéo et le GIF suivent s'il se met à bouger.
  let queued = 0;                                   // un glisser envoie plus d'événements que d'images : une par image
  const repaint = () => { queued ||= requestAnimationFrame(() => { queued = 0; if (S.bg && S.fg.width > 1) { paint(true); syncExport(); syncAvatarStage(); } }); };
  await AV.setup({ redraw: relayout, paint: repaint, pickBg: (id) => pick({ id }), toast, segment });
  panel.dataset.tab = AV.tab();
  fillIcons(panel); fillIcons($('#av-view'));
  segment($('#av-tabs'), AV.tab(), (v) => { AV.setTab(v); });
  // Les gestes sur l'aperçu : avatar.js décide de ce qu'ils font (placer, tourner, une image importée…).
  let drag = null;
  const at = (e) => { const r = card.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r]; };
  card.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const [fx, fy, r] = at(e), h = AV.grab(fx, fy, e.shiftKey);
    if (!h) return;
    drag = { h, x: e.clientX, y: e.clientY, r };
    S.noTilt = true;
    card.setPointerCapture(e.pointerId);
  });
  card.addEventListener('pointermove', (e) => { if (drag) drag.h.move((e.clientX - drag.x) / drag.r.width, (e.clientY - drag.y) / drag.r.height); });
  const drop = () => { drag?.h.end(); drag = null; syncAvatarStage(); };
  card.addEventListener('pointerup', drop);
  card.addEventListener('pointercancel', drop);
  card.addEventListener('dblclick', () => AV.dblclick());
  card.addEventListener('wheel', (e) => { const [fx, fy] = at(e); if (AV.wheel(fx, fy, -Math.sign(e.deltaY))) e.preventDefault(); }, { passive: false });
}
function syncAvatarStage() {
  if (!AV) return;
  const bar = AV.toolbar(), roblox = AV.tab() === 'roblox';
  $('#av-view').hidden = !bar;
  for (const el of document.querySelectorAll('#av-view [data-for]')) el.hidden = el.dataset.for !== bar;
  stage.classList.toggle('drag', !roblox || AV.previewMode() === '3d');
  tilt.classList.toggle('round', AV.round());
  S.noTilt = roblox;
}

/** Ferme CET onglet, et revient à celui d'où le Flex a été ouvert. */
async function closeStudio() {
  try {
    const tab = await B.tabs?.getCurrent?.();
    if (tab?.id) {
      if (tab.openerTabId) await B.tabs.update(tab.openerTabId, { active: true }).catch(() => {});
      await B.tabs.remove(tab.id);
      return;
    }
  } catch { /* pas dans un onglet (aperçu) */ }
  window.close();
}

/** La série du compte prolongée jusqu'au relevé du moment (comme le popup, walletSeries). */
function accountSeries() {
  const scanned = S.store.portfolio || [], live = S.store.state?.portfolioLast, tail = scanned[scanned.length - 1];
  if (!live?.v || !live.at || live.at <= (tail?.at || 0)) return scanned;
  return [...scanned, { at: live.at, v: live.v, r: live.r || 0, n: tail?.n || S.store.state?.collectibles || 0 }];
}

const loadImg = (src) => new Promise((res) => {
  if (!src) return res(null);
  const i = new Image();
  i.onload = () => res(i); i.onerror = () => res(null); i.src = src;
});

/* ================================= la carte =============================== */

/** Ton pseudo Roblox, si tu as choisi de le montrer (jamais sur une carte anonyme). */
const myName = () => (S.prefs.showName && !(S.job.kind === 'wallet' && S.anon) ? S.store.state.userLogin || '' : '');

/** Redessine la carte (sur fond transparent), puis l'aperçu. */
async function drawCard() {
  const run = ++S.drawing;
  const fg = document.createElement('canvas');
  let res, note = '';
  if (S.job.kind === 'avatar') {
    // Le calque se redessine à chaque image : S.fg ne donne que la taille (×2) de la carte.
    const { W, H } = AV.size();
    Object.assign(fg, { width: W * 2, height: H * 2 });
    S.motion ||= { get animated() { return AV.animated(); }, settling: AV.settling, period: AV.PERIOD, frame: (c, tt) => AV.draw(c, tt), post: AV.post };
    res = { glass: [] };
    note = AV.note();
  } else if (S.job.kind === 'trade') {
    res = await drawTrade(fg, { sides: S.job.trade.sides, images: S.images, at: S.job.at, name: myName() }, S.prefs.trade, LOGO);
    note = S.prefs.trade.show.serials ? t('Ton pseudo ne figure jamais sur la carte ; les serials, tant que « Serials » est allumé.')
      : t('Pseudos et serials ne figurent jamais sur la carte.');
  } else if (S.job.kind === 'wallet') {
    res = await drawWallet(fg, { ...walletFlexData(S.store.portfolio, S.store.state, S.wprefs, S.anon), name: myName() }, LOGO);
    note = S.anon ? t("Carte anonyme : aucun montant ni rang, seulement tes variations et ta courbe. Aucun pseudo.")
      : t("Le graphique Rolimon's de ton Portefeuille, sur la période choisie ici ou dans le popup. Aucun pseudo n'apparaît dessus.");
  } else {
    if (!S.history) {
      const r = await send({ type: 'ronote:history' }).catch(() => null);
      S.history = r?.history || [];
      S.months = recapMonths(S.history, accountSeries());
    }
    const [y, m] = S.months[S.at];
    const stats = recapStats(S.history, accountSeries(), y, m);
    res = await drawRecap(fg, { ...stats, name: myName() }, LOGO);
    const label = new Date(y, m, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
    $('#month').hidden = false;
    $('#month-label').textContent = label.charAt(0).toUpperCase() + label.slice(1);
    $('[data-step="1"]').disabled = S.at >= S.months.length - 1;
    $('[data-step="-1"]').disabled = S.at <= 0;
    const oldest = S.history.length ? Math.min(...S.history.map(h => h.at)) : Date.now();
    note = oldest > stats.from && S.history.length >= (S.job.month?.historyLimit || 300)
      ? t('Ton journal ne remonte pas au début de ce mois : le bilan peut être incomplet. Sa taille se règle dans les réglages.')
      : t("D'après ton journal RoNote. Aucun pseudo n'apparaît sur la carte.");
  }
  if (run !== S.drawing) return;
  S.fg = fg; S.glass = res.glass; S.tone = res.color || ''; S.cardW = res.width || fg.width / 2;
  $('#edges')?.style.setProperty('--tone', S.tone || '#a9b8d0');
  $('#note').textContent = myName() ? t('Ton pseudo @{n} apparaît sur la carte.', { n: myName() }) : note;
  fit();
  paint(true);
  syncExport();     // la ligne sous le bouton donne la taille de la carte
}

/** L'aperçu tient dans la scène, à la résolution de l'écran. */
function fit() {
  const box = stage.getBoundingClientRect();
  const room = { w: box.width - 72, h: box.height - 56 - ($('#month').hidden && $('#av-view').hidden ? 0 : 54) - 30 };
  const O = outSize();
  const k = Math.min(room.w / O.w, room.h / O.h);
  const w = Math.max(240, Math.floor(O.w * k)), h = Math.round(w * O.h / O.w);
  const dpr = Math.min(2, devicePixelRatio || 1);
  card.style.width = w + 'px'; card.style.height = h + 'px';
  const pw = Math.min(O.w, Math.round(w * dpr)), ph = Math.round(pw * O.h / O.w);
  if (card.width !== pw || card.height !== ph) Object.assign(card, { width: pw, height: ph });
}
new ResizeObserver(() => { if (S.prefs && S.fg.width > 1) { fit(); paint(true); } }).observe(stage);

/** Où en est le fond animé dans sa boucle, de 0 à 1. */
function phase(now = performance.now()) {
  const bg = S.bg;
  if (!moving() || REDUCED_MOTION) return 0;
  if (bg?.animated && bg.kind === 'video') return bg.video.duration ? bg.video.currentTime / bg.video.duration : 0;
  return ((now - S.t0) / (periodOf() || STILL_MS)) % 1;
}

const amb = ambient.getContext('2d');
function paint(force = false, now = performance.now()) {
  if (!S.bg || S.busy === 'gif') return;
  if (!force && !(moving() && !REDUCED_MOTION) && !S.motion?.settling()) return;
  const tt = phase(now);
  render(card, tt, S.bg, S.motion ? undefined : S.light.a);
  if (force || now - ambAt > 120) {
    ambAt = now;
    amb.filter = 'blur(3px)';
    S.bg.draw(amb, ambient.width, ambient.height, tt);
    amb.filter = 'none';
  }
}
let ambAt = 0;

/* ================================= l'image ================================ */

let last = 0;
const tiltState = { x: 0, y: 0, tx: 0, ty: 0 };
/**
 * L'étirement (11 déc., MYd : « garder la souris appuyée sur la carte et l'étirer, mais pas trop ») : un ressort.
 * Tenue, la carte suit la souris avec une résistance qui grandit (elle ne dépasse jamais ~5 % de sa taille) et
 * s'allonge vers elle, le bord opposé presque fixe ; lâchée, elle revient en oscillant un peu.
 */
const stretch = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, press: 1, held: false };
const rubber = (d, max) => Math.sign(d) * max * (1 - 1 / (Math.abs(d) / max * 0.8 + 1));
function stretchTransform() {
  const r = tilt.offsetWidth || 1, h = tilt.offsetHeight || 1, ax = Math.abs(stretch.x) / r, ay = Math.abs(stretch.y) / h;
  const kx = (1 + ax * 0.6 - ay * 0.15) * stretch.press, ky = (1 + ay * 0.6 - ax * 0.15) * stretch.press;
  return `translate(${(stretch.x * 0.35).toFixed(3)}px, ${(stretch.y * 0.35).toFixed(3)}px) scale(${kx.toFixed(5)}, ${ky.toFixed(5)})`;
}
let prevFrame = 0;
/** Un lissage exponentiel indépendant de la fréquence de l'écran : `k` est la part parcourue en 1/60 s. */
const ease = (k, dt) => 1 - Math.pow(1 - k, dt * 60);
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, (now - (prevFrame || now)) / 1000)); prevFrame = now;
  if (document.hidden) return;
  // L'inclinaison suit la souris avec un ressort ; le reflet suit aussi.
  if (S.noTilt) { tiltState.tx = 0; tiltState.ty = 0; }
  // Le ressort de l'étirement, en temps réel (pas par image : à 144 Hz il était deux fois plus sec, d'où les à-coups).
  // Tenue, il est presque critique (il suit sans trembler) ; lâchée, il est plus souple : un seul petit rebond.
  const W = 13, Z = stretch.held ? 0.95 : 0.62;
  for (let k = 0; k < 2; k++) {                       // deux demi-pas : stable même quand une image traîne
    const h = dt / 2;
    stretch.vx += (W * W * (stretch.tx - stretch.x) - 2 * Z * W * stretch.vx) * h; stretch.x += stretch.vx * h;
    stretch.vy += (W * W * (stretch.ty - stretch.y) - 2 * Z * W * stretch.vy) * h; stretch.y += stretch.vy * h;
  }
  stretch.press += ((stretch.held ? 0.993 : 1) - stretch.press) * ease(0.15, dt);
  const springing = Math.abs(stretch.x) + Math.abs(stretch.y) > 0.03 || Math.abs(stretch.vx) + Math.abs(stretch.vy) > 1 || Math.abs(stretch.press - 1) > 0.0003;
  if (!REDUCED_MOTION && (springing || stretch.moved || Math.abs(tiltState.tx - tiltState.x) > 0.01 || Math.abs(tiltState.ty - tiltState.y) > 0.01)) {
    tiltState.x += (tiltState.tx - tiltState.x) * ease(0.12, dt);
    tiltState.y += (tiltState.ty - tiltState.y) * ease(0.12, dt);
    tilt.style.transform = `${stretchTransform()} rotateX(${tiltState.x.toFixed(2)}deg) rotateY(${tiltState.y.toFixed(2)}deg)`;
    stretch.moved = springing;                          // une image de plus après l'arrêt : le transform revient pile au repos
  }
  // La lumière de la bordure glisse vers la souris (ou, sans elle, tourne avec la boucle), par le plus court chemin.
  const aim = S.light.mouse ?? autoLight(phase(now)), da = Math.atan2(Math.sin(aim - S.light.a), Math.cos(aim - S.light.a));
  S.light.a += da * ease(0.14, dt);
  if (now - last < 33) return;                          // ~30 images/s : un fond vidéo est à 24
  last = now;
  paint(false, now);
}
stage.addEventListener('pointermove', (e) => {
  const r = card.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  S.light.mouse = Math.atan2((y - 0.5) * r.height, (x - 0.5) * r.width);   // la lumière vient du côté de la souris
  if (stretch.held) { stretch.tx = rubber(e.clientX - stretch.x0, r.width * 0.035); stretch.ty = rubber(e.clientY - stretch.y0, r.height * 0.035); }
  tiltState.ty = clamp((x - 0.5) * 9, -6, 6);
  tiltState.tx = clamp((0.5 - y) * 7, -5, 5);
  tilt.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
  tilt.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
});
stage.addEventListener('pointerleave', () => { tiltState.tx = 0; tiltState.ty = 0; S.light.mouse = null; });
/** L'étirement : seulement sur les cartes (le Studio Avatar se sert déjà du glisser sur l'aperçu). */
function setupStretch() {
  stage.classList.add('stretchy');
  card.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || REDUCED_MOTION) return;
    Object.assign(stretch, { held: true, x0: e.clientX, y0: e.clientY, tx: 0, ty: 0 });
    stage.classList.add('stretching');
    card.setPointerCapture(e.pointerId);
  });
  const release = () => { if (!stretch.held) return; stretch.held = false; stretch.tx = 0; stretch.ty = 0; stage.classList.remove('stretching'); };
  card.addEventListener('pointerup', release);
  card.addEventListener('pointercancel', release);
  card.addEventListener('lostpointercapture', release);
}

function swapFlash() {
  tilt.classList.remove('swap');
  void tilt.offsetWidth;                                // relance l'animation
  tilt.classList.add('swap');
}

/* ================================= le fond ================================ */

async function pick(choice, flash = true) {
  if (S.busy) return;                       // pendant un export, le fond est figé : on annule pour changer
  const next = await loadBackground(choice).catch(() => null) || await loadBackground({ id: DEFAULT_BG });
  S.bg?.dispose?.();
  S.bg = next;
  S.choice = choice;
  S.t0 = performance.now();
  S.bg.play?.();
  S.prefs.bg = choice.id;
  savePrefs();
  for (const el of document.querySelectorAll('.tile[data-id]')) el.setAttribute('aria-selected', String(el.dataset.id === choice.id));
  syncExport();
  if (flash) swapFlash();
  if (S.fg.width > 1) paint(true);
}

function renderGallery() {
  // Tes imports d'abord (le plus récent en tête), puis la galerie fournie.
  const list = [...S.lib.bg.map(it => ({ id: `lib:${it.id}`, name: it.name || t('Ton image'), lib: it.id, pic: libThumb(it),
    custom: /^video\//.test(it.type) ? 'video' : it.type === 'image/gif' ? 'gif' : 'photo', choice: choiceOf(`lib:${it.id}`) })),
  ...GALLERY.map(b => ({ ...b, choice: { id: b.id } }))];
  const gal = $('#gallery');
  gal.innerHTML = list.map((b, n) => {
    const moving = b.video || b.period || b.custom === 'video' || b.custom === 'gif';
    // Une icône seule ; son nom se déplie au survol.
    const badge = !moving ? '' : b.paint ? `<i class="badge paint">${ic('wave')}<b>${escapeHtml(t('Animé'))}</b></i>`
      : `<i class="badge video">${ic('play')}<b>${b.custom === 'gif' ? 'GIF' : escapeHtml(t('Vidéo'))}</b></i>`;
    return `<button type="button" class="tile" role="option" data-id="${b.id}" style="--n:${Math.min(n, 24)}" aria-selected="${b.id === S.prefs.bg}" title="${escapeHtml(t(b.name))}">
      <span class="glare" aria-hidden="true"></span><span class="name">${escapeHtml(b.lib ? b.name : t(b.name))}</span>${badge}<i class="check">${ic('check')}</i>${b.lib
        ? `<span class="del" role="button" tabindex="0" data-del="${b.lib}" title="${escapeHtml(t('Retirer de tes fonds'))}" aria-label="${escapeHtml(t('Retirer de tes fonds'))}">${ic('x')}</span>` : ''}</button>`;
  }).join('');
  // L'import en tête : c'est là qu'arrivent tes fonds.
  gal.insertAdjacentHTML('afterbegin', `<button type="button" class="tile add" id="add" style="--n:0" title="${escapeHtml(t('Importer des images, des GIF ou des vidéos (ou glisse-les sur la page)'))}">${ic('upload')}<span>${escapeHtml(t('Importer'))}</span></button>`
    + `<button type="button" class="tile add" id="add-pack" style="--n:0" title="${escapeHtml(t('Un .zip plein d\'images, de vidéos et de sons : jusqu\'à {n} de chaque (un dossier se glisse sur la page).', { n: LIB_MAX }))}">${ic('box')}<span>${escapeHtml(t('Importer un pack'))}</span></button>`);

  list.forEach((b) => {
    const el = gal.querySelector(`[data-id="${b.id}"]`);
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-del]')) { e.stopPropagation(); return forgetBg(b.lib); }
      pick(b.choice);
    });
    el.querySelector('[data-del]')?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); forgetBg(b.lib); } });
    if (b.thumb || b.pic || b.custom === 'photo' || b.custom === 'gif') {
      el.prepend(Object.assign(new Image(), { src: b.thumb ? assetUrl(b.thumb) : b.pic || b.choice.data, alt: '', decoding: 'async', loading: 'lazy' }));
    }
    if (b.video || b.custom === 'video') {
      // La vidéo ne se charge qu'au premier survol, par-dessus sa vignette.
      let v = null;
      const mount = () => {
        v = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'metadata', src: b.video ? assetUrl(b.video) : b.choice.data });
        const img = el.querySelector('img');
        img ? img.after(v) : el.prepend(v);           // par-dessus la vignette, sous le nom
      };
      if (!b.thumb && !b.pic) mount();                // vidéo importée avant le 10 déc. : pas de vignette, sa première image en tient lieu
      el.addEventListener('pointerenter', () => {
        if (REDUCED_MOTION) return;
        if (!v) mount();
        v.play().catch(() => {});
      });
      el.addEventListener('pointerleave', () => v?.pause());
    } else if (b.paint) {
      // Fond dessiné : une petite toile, animée au survol.
      const c = Object.assign(document.createElement('canvas'), { width: 192, height: 132 });
      const g = c.getContext('2d'), paintFn = paintOf(b.id);
      paintFn(g, c.width, c.height, 0.15);
      el.prepend(c);
      let raf = 0, at = 0;
      const t0 = performance.now();
      const run = (now) => {
        raf = requestAnimationFrame(run);
        if (now - at < 33) return;                     // 30 images/s suffisent à une vignette
        at = now;
        paintFn(g, c.width, c.height, ((now - t0) / (b.period || 4000) + 0.15) % 1);
      };
      if (b.period) {
        el.addEventListener('pointerenter', () => { if (!REDUCED_MOTION) raf = requestAnimationFrame(run); });
        el.addEventListener('pointerleave', () => cancelAnimationFrame(raf));
      }
    }
  });
  $('#add').addEventListener('click', () => $('#file').click());
  $('#add-pack').addEventListener('click', () => $('#pack-file').click());
}

/**
 * La profondeur au survol : une seule écoute pour toute la galerie, une écriture par image au plus.
 * La vignette s'incline vers le curseur ; le CSS fait le reste (parallaxe, reflet, ombre).
 */
{
  const gal = $('#gallery');
  let tile = null, raf = 0, ev = null;
  const leave = () => {
    if (!tile) return;
    tile.classList.remove('hover');
    for (const k of ['--rx', '--ry', '--px', '--py']) tile.style.removeProperty(k);
    tile = null;
  };
  const apply = () => {
    raf = 0;
    const el = ev.target.closest?.('.tile');
    if (el !== tile) { leave(); tile = el; tile?.classList.add('hover'); }
    if (!tile || REDUCED_MOTION) return;
    const r = tile.getBoundingClientRect();
    const x = clamp((ev.clientX - r.left) / r.width, 0, 1), y = clamp((ev.clientY - r.top) / r.height, 0, 1);
    const st = tile.style;
    st.setProperty('--rx', `${((0.5 - y) * 14).toFixed(2)}deg`);
    st.setProperty('--ry', `${((x - 0.5) * 16).toFixed(2)}deg`);
    st.setProperty('--px', ((x - 0.5) * 2).toFixed(3));
    st.setProperty('--py', ((y - 0.5) * 2).toFixed(3));
    st.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
    st.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
  };
  gal.addEventListener('pointermove', (e) => { ev = e; raf ||= requestAnimationFrame(apply); });
  gal.addEventListener('pointerleave', () => { cancelAnimationFrame(raf); raf = 0; leave(); });
}

/** Un fond importé : rangé dans la bibliothèque. null (et un message) s'il ne va pas. */
/** La vignette d'un fond importé (260 px, WebP) : 40 photos en pleine taille dans la galerie prendraient des centaines de Mo.
 *  Pour une vidéo, c'est aussi la preuve qu'elle se lit : null sinon. */
async function thumbOf(blob) {
  let src = null, url = '';
  if (/^video\//.test(blob.type)) {
    url = URL.createObjectURL(blob);
    const v = Object.assign(document.createElement('video'), { muted: true, preload: 'auto', src: url });
    const ready = await new Promise((ok) => { v.onloadeddata = () => ok(true); v.onerror = () => ok(false); setTimeout(() => ok(false), 10000); });
    if (ready) {
      await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 3000); v.currentTime = Math.min(0.5, (v.duration || 2) / 4); });
      if (v.videoWidth) src = v;
    }
  } else src = await createImageBitmap(blob).catch(() => null);
  let out = null;
  if (src) {
    const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height, k = Math.min(1, 260 / Math.max(sw, sh));
    const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(sw * k)), height: Math.max(1, Math.round(sh * k)) });
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    out = await new Promise(ok => c.toBlob(ok, 'image/webp', 0.8));
  }
  src?.close?.();
  if (url) URL.revokeObjectURL(url);
  return out;
}
/** Un fond importé : rangé dans la bibliothèque. null s'il ne va pas ; `say` dit pourquoi (muet dans un pack : on compte). */
async function importBg(file, say = (m) => toast(m, true)) {
  if (!/^(image\/(png|jpeg|webp|gif)|video\/(mp4|webm))$/.test(file.type)) { say(t('Format non pris en charge : image, GIF, MP4 ou WebM.')); return null; }
  if (file.size > MAX_IMPORT) { say(t('Fichier trop lourd (8 Mo maximum).')); return null; }
  let blob = file;
  if (/^image\/(png|jpeg|webp)$/.test(file.type)) {
    // Une photo est ramenée à la taille d'une carte ; un GIF ou une vidéo gardent toutes leurs images.
    const bmp = await createImageBitmap(file).catch(() => null);
    if (!bmp) { say(t('Image illisible.')); return null; }
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
  }
  const thumb = await thumbOf(blob);
  if (!thumb) { say(t(/^video\//.test(file.type) ? 'Vidéo illisible.' : 'Image illisible.')); return null; }
  const it = await addLib('bg', blob, file.name, thumb).catch(() => null);
  if (!it) { say(t('Impossible de garder ce fichier.')); return null; }
  S.lib.bg = await listLib('bg').catch(() => [it, ...S.lib.bg]);
  return it;
}
/** Un son importé : le navigateur doit savoir le décoder (le seul contrôle qui dise si l'export marchera). */
async function importSound(file, say = (m) => toast(m, true)) {
  if (file.size > MAX_IMPORT) { say(t('Fichier trop lourd (8 Mo maximum).')); return null; }
  const ctx = new AudioContext();
  const fine = await file.arrayBuffer().then(b => ctx.decodeAudioData(b)).then(() => true, () => false);
  ctx.close();
  if (!fine) { say(t('Son illisible : choisis un MP3, WAV, OGG ou M4A.')); return null; }
  const it = await addLib('sound', file, file.name).catch(() => null);
  if (!it) { say(t('Impossible de garder ce fichier.')); return null; }
  S.lib.sound = await listLib('sound').catch(() => [it, ...S.lib.sound]);
  return it;
}
/**
 * Des fichiers à importer, un seul ou tout un pack ({ name, size, file() }, de readPack ou readDrop) ; un .zip est ouvert.
 * Un son va aux sons, une image ou une vidéo aux fonds (`asSound` : une vidéo lâchée sur le bloc Son donne sa piste son).
 * Au plus LIB_MAX de chaque genre par import. Le dernier fond importé est choisi ; un son seulement s'il vient seul.
 */
async function importEntries(entries, asSound = false) {
  if (S.importing) return toast(t('Un import est déjà en cours.'), true);
  S.importing = true;
  try {
    const all = [];
    for (const en of entries) {
      if (!/\.zip$/i.test(en.name)) { all.push(en); continue; }
      const inner = await en.file().then(readPack).catch(() => null);
      if (inner) all.push(...inner); else toast(t('Pack illisible : choisis un fichier .zip.'), true);
    }
    const files = all.filter(en => typeOf(en.name));
    if (all.length && !files.length) return toast(t('Rien à importer : des images, des GIF, des vidéos (MP4, WebM) ou des sons.'), true);
    const pack = files.length > 1, per = { image: 0, video: 0, sound: 0 };
    let bg = null, snd = null, nb = 0, ns = 0, skipped = 0, done = 0;
    for (const en of files) {
      const type = typeOf(en.name), genre = /^audio\//.test(type) || (asSound && /^video\//.test(type)) ? 'sound' : genreOf('bg', type);
      if (pack) toast(t('Import du pack… {n} / {total}', { n: ++done, total: files.length }));
      if (per[genre] >= LIB_MAX || en.size > MAX_IMPORT) { skipped++; continue; }
      const f = await en.file().catch(() => null);
      const say = pack ? () => {} : (m) => toast(m, true);
      const it = f && (genre === 'sound' ? await importSound(f, say) : await importBg(f, say));
      if (!it) { skipped++; continue; }
      per[genre]++;
      if (genre === 'sound') { snd = it; ns++; } else { bg = it; nb++; }
    }
    if (bg) { renderGallery(); await pick(choiceOf(`lib:${bg.id}`)); }
    if (snd) {
      renderSounds();
      if (!pack) {
        S.prefs.sound = `lib:${snd.id}`;
        S.prefs.soundAt[S.prefs.sound] = 0;
        savePrefs(); renderSounds(); syncExport(); cueSound(); playPreview();
      }
    }
    if (pack) toast(t('Pack importé : {b} fonds, {s} sons.', { b: nb, s: ns }) + (skipped ? ' ' + t('{n} ignorés (trop lourds, illisibles, ou au-delà de {max} par genre).', { n: skipped, max: LIB_MAX }) : ''), !nb && !ns);
    else if (bg || snd) toast(t(bg ? 'Ton fond est prêt. Il reste sur ton ordinateur.' : 'Ton son est prêt. Il reste sur ton ordinateur.'));
  } finally { S.importing = false; }
}
const asEntries = (files) => [...files].map(f => ({ name: f.name, size: f.size, file: async () => f }));
async function forgetBg(id) {
  await removeLib(id).catch(() => {});
  dropUrl(id);
  S.lib.bg = S.lib.bg.filter(x => x.id !== id);
  const was = S.prefs.bg === `lib:${id}`;
  renderGallery();
  if (was) await pick({ id: DEFAULT_BG });
  toast(t('Fond retiré.'));
}
async function forgetSound(id) {
  await removeLib(id).catch(() => {});
  dropUrl(id);
  S.lib.sound = S.lib.sound.filter(x => x.id !== id);
  if (S.prefs.sound === `lib:${id}`) { stopPreview(); S.prefs.sound = ''; savePrefs(); syncExport(); cueSound(); }
  renderSounds();
  toast(t('Son retiré.'));
}

for (const id of ['#file', '#pack-file']) {
  $(id).addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (files.length) await importEntries(asEntries(files));
  });
}

/* Glisser-déposer : un fichier lâché n'importe où sur le Studio ; sur le bloc Son, une vidéo donne sa piste son. */
{
  let depth = 0;
  const has = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragenter', (e) => { if (!has(e) || !S.job) return; e.preventDefault(); if (depth++ === 0) document.body.classList.add('dropping'); });
  addEventListener('dragleave', (e) => { if (!has(e)) return; if (--depth <= 0) { depth = 0; document.body.classList.remove('dropping'); } });
  addEventListener('dragover', (e) => {
    if (!has(e) || !S.job) return;
    e.preventDefault();
    document.body.classList.toggle('drop-sound', !!e.target.closest?.('#sound'));
  });
  addEventListener('drop', (e) => {
    if (!has(e)) return;
    e.preventDefault();
    depth = 0; document.body.classList.remove('dropping', 'drop-sound');
    const asSound = !!e.target.closest?.('#sound');
    if (S.busy) { toast(t("Un export est en cours : annule-le pour changer quoi que ce soit."), true); return; }
    if (S.job) readDrop(e.dataTransfer).then(list => importEntries(list, asSound), () => toast(t('Impossible de lire ces fichiers.'), true));
  });
}

/* ================================ réglages ================================ */

/** Un segment : la pastille glisse sous le choix. */
function segment(root, value, onPick) {
  let pill = root.querySelector('.pill');
  if (!pill) { pill = document.createElement('span'); pill.className = 'pill'; root.prepend(pill); }
  const place = () => {
    const on = root.querySelector('button[aria-pressed="true"]');
    if (!on) { pill.style.width = '0'; return; }
    pill.style.width = on.offsetWidth + 'px';
    pill.style.transform = `translateX(${on.offsetLeft}px)`;
  };
  const set = (v) => { for (const b of root.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === v)); place(); };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    set(b.dataset.v); onPick(b.dataset.v);
  });
  set(value);
  new ResizeObserver(place).observe(root);
  return set;
}

function setupLook() {
  if (S.job.kind !== 'avatar') {
    $('#frame').hidden = false;
    segment($('#frame'), S.prefs.frame, (v) => { S.prefs.frame = v; savePrefs(); fit(); paint(true); swapFlash(); syncExport(); });
    // Le pseudo : proposé seulement si on le connaît.
    const box = $('#show-name');
    $('#sw-name').hidden = !S.store.state.userLogin;
    box.checked = S.prefs.showName;
    box.addEventListener('change', () => { S.prefs.showName = box.checked; savePrefs(); drawCard().then(swapFlash); });
  }
  for (const key of ['dim', 'blur']) {
    const input = $('#' + key), out = $(`#${key}-out`);
    const show = () => {
      out.textContent = input.value;
      input.style.setProperty('--v', `${(input.value - input.min) / (input.max - input.min) * 100}%`);
    };
    input.value = S.prefs[key];
    show();
    input.addEventListener('input', () => { S.prefs[key] = Number(input.value); show(); paint(true); });
    input.addEventListener('change', savePrefs);
  }
}

/** La bordure de la carte : son style (une pastille avec son aperçu), son épaisseur, et le reflet qui passe. */
function setupBorders() {
  $('#opts-border').hidden = false;
  const root = $('#edges'), width = $('#edge-w');
  root.innerHTML = EDGES.map(e => `<button type="button" data-v="${e.id}"><i class="ed" data-e="${e.id}" aria-hidden="true"></i>${escapeHtml(t(e.name))}</button>`).join('');
  const sync = () => {
    for (const b of root.children) b.setAttribute('aria-pressed', String(b.dataset.v === S.prefs.border));
    width.classList.toggle('off', S.prefs.border === 'none');
  };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.dataset.v === S.prefs.border) return;
    S.prefs.border = b.dataset.v; savePrefs(); sync(); paint(true);
  });
  segment(width, S.prefs.edgeW, (v) => { S.prefs.edgeW = v; savePrefs(); paint(true); });
  sync();
  const box = $('#shine');
  box.checked = S.prefs.shine;
  box.addEventListener('change', () => { S.prefs.shine = box.checked; savePrefs(); paint(true); });
}

function setupTrade() {
  $('#opts-trade').hidden = false;
  const o = S.prefs.trade, sides = S.job.trade.sides;
  const hasValue = Number.isFinite(sides[0].value) && Number.isFinite(sides[1].value);
  if (!hasValue || !o.metric) o.metric = hasValue ? 'value' : 'rap';
  $('#metric [data-v="value"]').disabled = !hasValue;
  const redraw = () => { savePrefs(); drawCard().then(swapFlash); };
  const syncCompare = () => $('#sw-compare').classList.toggle('off', o.format === 'compact');
  segment($('#format'), o.format, (v) => { o.format = v; syncCompare(); redraw(); });
  segment($('#metric'), o.metric, (v) => { o.metric = v; redraw(); });
  syncCompare();
  for (const input of document.querySelectorAll('[data-show]')) {
    input.checked = !!o.show[input.dataset.show];
    input.addEventListener('change', () => { o.show[input.dataset.show] = input.checked; redraw(); });
  }
  const caption = $('#caption');
  caption.placeholder = t('Mon trade, en un regard');
  caption.value = o.caption || '';
  let timer = 0;
  caption.addEventListener('input', () => {
    o.caption = caption.value.trim();
    clearTimeout(timer); timer = setTimeout(() => { savePrefs(); drawCard(); }, 120);
  });
}

function setupWallet() {
  $('#opts-wallet').hidden = false;
  const box = $('#anon');
  box.checked = S.anon;
  box.addEventListener('change', () => { S.anon = box.checked; drawCard().then(swapFlash); });
  $('#range').innerHTML = RANGES.map(r => `<button type="button" data-v="${r.key}">${escapeHtml(t(r.label))}</button>`).join('');
  const setRange = segment($('#range'), S.wprefs.range, (v) => {
    S.wprefs.range = v;
    saveWalletPref('range', v);                     // le popup l'aura aussi
    drawCard().then(swapFlash);
  });
  // Changée dans le popup pendant que le Studio est ouvert : la carte suit.
  addEventListener('storage', (e) => {
    if (e.key !== WALLET_KEY) return;
    const next = walletPrefs();
    if (next.range === S.wprefs.range && next.series.join() === S.wprefs.series.join()) return;
    S.wprefs = next; setRange(next.range); drawCard().then(swapFlash);
  });
}

// Un nouveau relevé (portefeuille, état) pendant que le Studio est ouvert : la carte suit.
B.storage?.onChanged?.addListener((ch, area) => {
  if (area !== 'local' || !S.job || S.job.kind === 'trade' || !(ch.portfolio || ch.state)) return;
  if (ch.portfolio) S.store.portfolio = ch.portfolio.newValue || [];
  if (ch.state) S.store.state = ch.state.newValue || {};
  if (S.job.kind === 'month') S.months = recapMonths(S.history || [], accountSeries());
  drawCard();
});

for (const b of document.querySelectorAll('#month [data-step]')) {
  b.addEventListener('click', () => {
    if (!S.months) return;
    S.at = clamp(S.at + Number(b.dataset.step), 0, S.months.length - 1);
    drawCard().then(swapFlash);
  });
}

/* ================================= export ================================= */

let setOut = () => {};
function setupExport() {
  setOut = segment($('#out'), S.prefs.out, (v) => { S.prefs.out = v; savePrefs(); syncExport(); });
  segment($('#quality'), S.prefs.quality, (v) => { S.prefs.quality = v; savePrefs(); syncExport(); });
  $('#save').addEventListener('click', save);
  $('#save-cancel').addEventListener('click', () => S.abort?.abort());
  $('#copy').addEventListener('click', copy);
}

/** Le GIF demande un fond qui bouge ; la vidéo marche aussi sur une image fixe (pour y mettre de la musique).
 *  Un fond qui bouge ne se télécharge pas en image (10 déc., MYd : « pas très logique ») : vidéo ou GIF. */
const STILL_MS = 5000;
function syncExport() {
  if (S.busy) return;                       // la ligne sous le bouton compte les images pendant l'export
  const img = $('#out [data-v="image"]');
  img.disabled = anim();
  img.title = anim() ? t('Ce fond bouge : télécharge-le en vidéo ou en GIF.') : '';
  const out = outKind();
  setOut(out);
  swapText($('#save-label'), { image: t('Télécharger l\'image'), video: t('Télécharger la vidéo'), gif: t('Télécharger le GIF') }[out]);
  const row = $('#quality-row');
  row.classList.toggle('shut', out === 'image');
  row.inert = out === 'image';
  for (const b of $('#quality').querySelectorAll('button')) b.querySelector('[data-sub]').textContent = qualitySub(out, b.dataset.v);
  swapText($('#save-meta'), exportMeta(out));
  // Le bloc Son se déplie (et se replie) au lieu d'apparaître d'un coup ; inert : hors du clavier une fois replié.
  const sound = $('#sound');
  sound.classList.toggle('shut', out !== 'video');
  sound.inert = out !== 'video';
  if (out !== 'video') stopPreview();
  const heavy = out !== 'image' && estimateMb(out) > 10;
  $('#hint').classList.toggle('warn', heavy);
  swapText($('#hint'), heavy ? t('Plus de 10 Mo : Nitro requis sur Discord.')
    : out === 'video' ? (!globalThis.VideoEncoder ? t('Une boucle du fond, en temps réel : garde cet onglet ouvert.')
      : S.prefs.sound ? t('20 s avec le son, encodées image par image : aucune saccade.') : anim() ? t('Une boucle du fond, encodée image par image : aucune saccade.')
        : t('Ta photo prend vie : un zoom lent, 5 s (20 s avec un son).'))
    : out === 'gif' ? t('GIF de 6 s au plus.') : t('PNG en haute définition, prêt pour Discord.'));
}

/**
 * La qualité de la vidéo et du GIF (11 déc., MYd : « un choix de qualité »). Discord : sous 10 Mo, ce que
 * Discord accepte sans Nitro (le débit s'ajuste à la durée). HD et Max : 60 images/s, plus lourds.
 * `side` : le plus grand côté de la vidéo ; `gif` : le premier cran essayé et le poids à ne pas dépasser.
 */
const QUALITY = {
  discord: { video: { side: 1920, fps: 30, mbps: 10, fit: 9.4e6 }, gif: { side: 760, budget: 9.5e6 } },
  hd: { video: { side: 1920, fps: 60, mbps: 16 }, gif: { side: 960, budget: 24e6 } },
  max: { video: { side: 4096, fps: 60, mbps: 32 }, gif: { side: 1200, budget: 48e6 } },
};
const AUDIO_BPS = 192e3;
const even = (n) => Math.max(2, Math.round(n / 2) * 2);   // les encodeurs vidéo veulent des tailles paires
/** Bits par pixel et par image sous lesquels le H.264 se met à baver (aplats, dégradés en marches). */
const BPP = 0.08;
/** La taille de la vidéo pour une qualité : la carte réduite, jamais agrandie. En Discord, le débit est compté :
 *  la définition suit ce qu'il peut nourrir (5 s : ~1900 px ; 20 s avec un son : ~1200 px), 720 px au moins. */
function videoSize(q, bps) {
  const O = outSize(), big = Math.max(O.w, O.h);
  let k = Math.min(1, q.side / big);
  if (q.fit) k = Math.max(Math.min(1, 720 / big), Math.min(k, Math.sqrt(bps / (q.fps * BPP) / (O.w * O.h))));
  return { w: even(O.w * k), h: even(O.h * k) };
}
/** Durée de la vidéo en ms, avant de lire le son : 20 s avec un son, une boucle du fond sinon. */
const videoMs = () => (S.prefs.sound ? CLIP * 1000 : Math.min(periodOf() || STILL_MS, CLIP * 1000));
/** Débit vidéo : fixe en HD et Max ; en Discord, ce qui tient sous `fit` octets pour cette durée. */
function videoBps(q, ms, sound) {
  const max = q.mbps * 1e6;
  return q.fit ? Math.round(Math.max(1.5e6, Math.min(max, q.fit * 8 / (ms / 1000) - (sound ? AUDIO_BPS : 0)))) : max;
}
function estimateMb(out) {
  const q = QUALITY[S.prefs.quality];
  if (out === 'gif') return q.gif.budget / 1e6;
  const ms = videoMs(), sound = !!S.prefs.sound;
  return (videoBps(q.video, ms, sound) + (sound ? AUDIO_BPS : 0)) * ms / 8e9;
}
const mb = (n) => Number(n < 10 ? n.toFixed(1) : Math.round(n)).toLocaleString(locale());
function qualitySub(out, key) {
  const q = QUALITY[key];
  if (out === 'gif') return t('≤ {n} Mo', { n: Math.round(q.gif.budget / 1e6 + 0.5) });
  if (q.video.fit) return t('≤ {n} Mo', { n: 10 });
  return t('{fps} i/s', { fps: q.video.fps });
}
/** La ligne sous le bouton : ce qui va sortir. */
function exportMeta(out) {
  const O = outSize();
  if (out === 'image') return `PNG · ${O.w} × ${O.h}`;
  const q = QUALITY[S.prefs.quality];
  if (out === 'gif') return t('GIF · {w} px · {n} Mo au plus', { w: Math.min(q.gif.side, O.w), n: Math.round(q.gif.budget / 1e6 + 0.5) });
  const ms = videoMs(), { w, h } = videoSize(q.video, videoBps(q.video, ms, !!S.prefs.sound));
  // Un plafond : l'encodeur reste sous le débit visé (6 s d'un fond animé en HD : 7,6 Mo pour 12 annoncés).
  return t('MP4 · {w} × {h} · {fps} i/s · {n} Mo au plus', { w, h, fps: q.video.fps, n: mb(estimateMb('video')) });
}

/** Change un texte en fondu (seulement s'il change : sinon rien ne bouge). */
function swapText(el, text) {
  if (el.textContent === text) return;
  el.textContent = text;
  el.classList.remove('swap-in'); void el.offsetWidth; el.classList.add('swap-in');
}
// Le choix est gardé tel quel : revenir à un fond fixe rend l'image, si c'était elle.
const outKind = () => (S.prefs.out === 'image' && anim() ? 'video' : S.prefs.out);
// Un nom par téléchargement (MYd : « chaque fois elles ont le même nom ») : la date et l'heure locales, à la seconde.
const fileName = (ext) => {
  const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
  if (S.job.kind === 'month') { const [y, m] = S.months[S.at]; return `ronote-bilan-${y}-${p2(m + 1)}_${stamp}.${ext}`; }
  if (S.job.kind === 'avatar') return `${AV.fileBase()}-${stamp}.${ext}`;
  return `ronote-${S.job.kind === 'trade' ? 'trade-flex' : 'portfolio-flex'}-${stamp}.${ext}`;
};
const download = (blob, name) => {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
};

/** La carte en pleine définition, à l'instant affiché. */
function fullFrame() {
  const out = Object.assign(document.createElement('canvas'), { width: outSize().w, height: outSize().h });
  render(out, phase());
  return out;
}
const png = () => new Promise((ok, ko) => fullFrame().toBlob(b => (b ? ok(b) : ko(new Error('png'))), 'image/png'));

const progress = (p, label, detail) => {
  $('#save').style.setProperty('--p', p.toFixed(4));
  if (label) $('#save-label').textContent = label;
  if (detail) $('#save-meta').textContent = detail;
};
/** « Image 214 / 360 · 3 s restantes » : ce que l'encodage a fait, et ce qu'il lui reste. */
function frameDetail(i, n, t0) {
  const left = Math.ceil((performance.now() - t0) / i * (n - i) / 1000);
  return t('Image {i} / {n} · {s} s restantes', { i, n, s: left });
}
/** Annulé (bouton ×, Échap) : chaque boucle d'export s'arrête à la prochaine image. */
const checkAbort = () => { if (S.abort?.signal.aborted) throw new DOMException('cancel', 'AbortError'); };

/**
 * Pendant un export, tout ce qui changerait la carte est figé (11 déc., MYd : « qu'on soit obligé d'annuler pour
 * changer ») : le panneau sauf le bouton, l'aperçu, les formats. Un changement de fond en plein encodage cassait l'export.
 */
function lock(on) {
  document.body.classList.toggle('exporting', on);
  for (const el of document.querySelectorAll('#panel > :not(.export), #stage .month, #out, #quality-row, #sound, #copy')) el.inert = on;
  $('#save-cancel').tabIndex = on ? 0 : -1;  // au déverrouillage, save() appelle syncExport() (Son, Qualité) après « Enregistrée ! »
}

/** Un fond fixe en vidéo ou en GIF (11 déc., MYd : « que les images, on puisse les télécharger en vidéo ») : il
 *  flotte une fois par boucle, au lieu d'une image figée. L'image PNG reste fixe.
 *  12 déc., MYd : le zoom de 7 % qui pompait faisait « IA ». Une dérive en ellipse (vitesse constante, jamais de
 *  demi-tour) et 1 % de zoom ; le zoom de base (1,025) couvre la dérive, donc aucun bord vide. */
function exportBg() {
  const bg = S.bg;
  if (bg.animated) return bg;
  // Avec un avatar qui bouge (Studio Avatar), la boucle garde sa période : sinon elle ne se raccorde plus.
  return { ...bg, animated: true, period: S.motion?.animated ? S.motion.period : STILL_MS, draw: (g, w, h, tt) => {
    const a = tt * TAU, z = 1.025 + 0.01 * (0.5 - 0.5 * Math.cos(a));
    g.save();
    g.translate(w / 2 + Math.sin(a) * w * 0.004, h / 2 + Math.cos(a) * h * 0.003); g.scale(z, z); g.translate(-w / 2, -h / 2);
    bg.draw(g, w, h, tt);
    g.restore();
  } };
}

async function save() {
  if (S.busy) return;
  const kind = outKind(), btn = $('#save');
  S.busy = kind;
  S.abort = new AbortController();
  btn.classList.add('busy');
  if (kind !== 'image') lock(true);
  let blob = null, cancelled = false;
  try {
    if (kind === 'image') download(blob = await png(), fileName('png'));
    else if (kind === 'video') { const r = await recordVideo(); download(blob = r.blob, fileName(r.ext)); }
    else download(blob = await makeGif(), fileName('gif'));
    btn.classList.add('done');
    progress(1, t('Enregistrée !'), t('{n} Mo · dans tes téléchargements', { n: mb(blob.size / 1e6) }));
    if (kind !== 'image') swapFlash();
  } catch (e) {
    cancelled = e?.name === 'AbortError';
    if (cancelled) toast(t('Export annulé.'));
    else toast(e?.message === 'recorder' ? t("Ton navigateur ne sait pas enregistrer de vidéo : choisis le GIF.") : t("L'export a échoué. Réessaie."), true);
  } finally {
    S.busy = false;
    S.abort = null;
    S.bg.play?.();
    lock(false);
    const reset = () => { btn.classList.remove('busy', 'done'); progress(0); syncExport(); };
    if (cancelled) reset(); else setTimeout(reset, 1800);
  }
}

/** MP4 si le navigateur sait (Chrome récent), sinon WebM : les deux se lisent dans Discord. Avec du son : AAC ou Opus. */
function recorderType(audio) {
  const withSound = audio ? ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'] : [];
  for (const m of [...withSound, 'video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']) {
    if (globalThis.MediaRecorder?.isTypeSupported?.(m)) return m;
  }
  return '';
}

/**
 * La vidéo : une boucle complète du fond (20 s au plus). Avec un son, elle dure le son (20 s au plus, le fond
 * tourne en boucle dessous) et la musique s'éteint en fondu à la fin.
 * 11 déc. : encodée image par image (WebCodecs, H.264 + AAC, mp4.js) : aucune image sautée, 60 i/s possibles, le
 * débit de la qualité choisie. Un navigateur sans WebCodecs (ou sans encodeur AAC, s'il y a un son) la filme
 * encore en temps réel (MediaRecorder).
 */
async function recordVideo() {
  stopPreview();
  const q = QUALITY[S.prefs.quality].video, src = soundSrc(S.prefs.sound);
  const ctx = src ? new AudioContext() : null;
  try {
    const buf = src && await decodeSound(ctx, src);
    const off = buf ? Math.min(soundAt(), Math.max(0, buf.duration - 1)) : 0;
    const bg = exportBg(), period = bg.period;
    const dur = Math.min(buf ? Math.max(period, (buf.duration - off) * 1000) : period, CLIP * 1000);
    const bps = videoBps(q, dur, !!buf), size = videoSize(q, bps);
    const vCfg = await videoConfig(size, q.fps, bps), aCfg = buf ? await audioConfig() : null;
    if (vCfg && (!buf || aCfg)) {
      try { return { blob: await encodeVideo(vCfg, aCfg, buf, { bg, off, period, dur, fps: q.fps }), ext: 'mp4' }; } catch (e) {
        if (e?.name === 'AbortError') throw e;
        console.warn('[RoNote] WebCodecs', e);
      }
    }
    const mime = recorderType(!!buf);
    if (!mime) throw new Error('recorder');
    return await recordWith(mime, ctx, buf, { bg, off, period, dur, size, bps });
  } finally { ctx?.close(); }
}
const decodeSound = (ctx, src) => fetch(src).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b));

/** H.264, du profil le plus exigeant au plus simple : le premier que l'encodeur du navigateur accepte à cette taille. */
const AVC = ['avc1.640034', 'avc1.640033', 'avc1.64002A', 'avc1.4D0034', 'avc1.42E034'];
async function videoConfig({ w, h }, fps, bitrate) {
  if (!globalThis.VideoEncoder || !globalThis.VideoFrame) return null;
  for (const codec of AVC) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps, bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' } };
    if ((await VideoEncoder.isConfigSupported(cfg).catch(() => null))?.supported) return cfg;
  }
  return null;
}
async function audioConfig() {
  const cfg = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: AUDIO_BPS };
  return globalThis.AudioEncoder && (await AudioEncoder.isConfigSupported(cfg).catch(() => null))?.supported ? cfg : null;
}
const bytes = (chunk) => { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); return d; };

async function encodeVideo(vCfg, aCfg, buf, { bg, off, period, dur, fps }) {
  const audio = buf ? await encodeAudio(aCfg, buf, off, dur) : null;   // le son d'abord : quelques dixièmes de seconde
  const out = Object.assign(document.createElement('canvas'), { width: vCfg.width, height: vCfg.height });
  const samples = [];
  let description = null, failed = null;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description) description = new Uint8Array(meta.decoderConfig.description);
      samples.push({ data: bytes(chunk), dur: 1000, key: chunk.type === 'key' });
    },
    error: (e) => { failed = e; },
  });
  enc.configure(vCfg);
  const video = bg.kind === 'video', frames = Math.max(1, Math.round(dur / 1000 * fps)), t0 = performance.now();
  bg.pause?.();
  try {
    for (let i = 0; i < frames; i++) {
      if (failed) throw failed;
      checkAbort();
      const tt = ((i * 1000 / fps) / period) % 1;
      if (video) await bg.seek(tt);
      render(out, tt, bg);
      const frame = new VideoFrame(out, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      enc.encode(frame, { keyFrame: i % (fps * 2) === 0 });   // une image clé toutes les 2 s
      frame.close();
      while (enc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 4));
      progress((i + 1) / frames * 0.96, t('Encodage…'), frameDetail(i + 1, frames, t0));
      if (i % 3 === 2) await breathe();
    }
    await enc.flush();
  } finally { if (enc.state !== 'closed') enc.close(); }
  if (failed || !description || !samples.length) throw failed || new Error('encoder');
  const tracks = [{ kind: 'video', width: vCfg.width, height: vCfg.height, timescale: fps * 1000, description, samples }];
  if (audio) tracks.push(audio);
  return muxMp4(tracks);
}

/** Le son de la vidéo, mixé hors temps réel (départ, boucle, volume, fondu de fin), puis encodé en AAC. */
async function encodeAudio(cfg, buf, off, dur) {
  const sr = cfg.sampleRate, len = Math.ceil(sr * dur / 1000), end = dur / 1000, vol = S.prefs.soundVol / 100;
  const mix = new OfflineAudioContext(2, len, sr);
  const src = Object.assign(mix.createBufferSource(), { buffer: buf, loop: true }), gain = mix.createGain();
  src.connect(gain).connect(mix.destination);
  gain.gain.setValueAtTime(vol, 0);
  gain.gain.setValueAtTime(vol, Math.max(0, end - 0.8));
  gain.gain.linearRampToValueAtTime(0, end);
  src.start(0, off);
  const pcm = await mix.startRendering();
  const samples = [];
  let description = null, failed = null;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description) description = new Uint8Array(meta.decoderConfig.description);
      samples.push({ data: bytes(chunk), dur: Math.round((chunk.duration || 1024 / sr * 1e6) * sr / 1e6) || 1024 });
    },
    error: (e) => { failed = e; },
  });
  enc.configure(cfg);
  for (let at = 0; at < len; at += sr) {
    const n = Math.min(sr, len - at), data = new Float32Array(n * 2);
    data.set(pcm.getChannelData(0).subarray(at, at + n), 0);
    data.set(pcm.getChannelData(1).subarray(at, at + n), n);
    const chunk = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(at / sr * 1e6), data });
    enc.encode(chunk);
    chunk.close();
  }
  await enc.flush();
  enc.close();
  if (failed || !description) throw failed || new Error('aac');
  return { kind: 'audio', channels: 2, timescale: sr, bitrate: cfg.bitrate, description, samples };
}

/** Le secours : la vidéo filmée en temps réel (MediaRecorder), à la taille et au débit de la qualité choisie. */
async function recordWith(mime, ctx, buf, { bg, off, period, dur, size, bps }) {
  const out = Object.assign(document.createElement('canvas'), { width: size.w, height: size.h });
  const video = bg.kind === 'video';
  if (video) { await bg.seek(0); bg.play(); }
  const draw = (tt) => render(out, tt, bg);
  draw(0);
  const stream = out.captureStream(30);
  let music = null;
  if (buf) {
    const dest = ctx.createMediaStreamDestination(), gain = ctx.createGain();
    music = Object.assign(ctx.createBufferSource(), { buffer: buf, loop: true });
    music.connect(gain).connect(dest);
    stream.addTrack(dest.stream.getAudioTracks()[0]);
    await ctx.resume();
    const end = ctx.currentTime + dur / 1000, vol = S.prefs.soundVol / 100;
    gain.gain.value = vol;
    gain.gain.setValueAtTime(vol, end - 0.8);
    gain.gain.linearRampToValueAtTime(0, end);
  }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bps });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise((ok) => { rec.onstop = ok; });
  rec.start(250);
  music?.start(0, off);
  const t0 = performance.now();
  await new Promise((done) => {
    const step = (now) => {
      const el = now - t0;
      if (el >= dur || S.abort?.signal.aborted) return done();
      draw(video ? bg.video.currentTime / bg.video.duration : (el / period) % 1);
      progress(el / dur, t('Enregistrement… {p} %', { p: Math.round(el / dur * 100) }));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  rec.stop();
  await stopped;
  checkAbort();
  const type = mime.split(';')[0];
  return { blob: new Blob(chunks, { type }), ext: type === 'video/mp4' ? 'mp4' : 'webm' };
}

/* ================================== son =================================== */

// Composés par RoNote (tools/flex-sounds.py, 10 déc.), dans le style que MYd écoute : 25 à 35 s, la vidéo en prend 20.
const SOUNDS = [{ id: 'slowed', name: 'Slowed' }, { id: 'drill', name: 'Drill' }, { id: 'love', name: 'Love' }, { id: 'hyper', name: 'Hyper' }];
/** Les sons perso de MYd (sounds/perso/, ignoré par git, jamais dans un paquet publié) passent devant, s'ils sont là. */
async function loadPersoSounds() {
  const list = await fetch(assetUrl('sounds/perso/list.json')).then(r => (r.ok ? r.json() : []), () => []).catch(() => []);
  SOUNDS.unshift(...list.map(s => ({ id: `perso-${s.id}`, name: s.name, src: assetUrl(`sounds/perso/${s.file}`) })));
}
const CLIP = 20;                                    // secondes : la vidéo avec un son
const preview = new Audio();
/** Le début choisi pour ce son, ramené dans le morceau (il reste toujours 20 s de musique, si le morceau les a). */
const soundAt = () => Math.max(0, Math.min(S.prefs.soundAt[S.prefs.sound] || 0, (TL?.dur || Infinity) - CLIP));
preview.addEventListener('pause', () => { $('#sounds .playing')?.classList.remove('playing'); $('#tl-head').classList.remove('on'); });
function soundSrc(id) {
  if (String(id).startsWith('lib:')) { const it = libItem(id); return it ? libUrl(it) : ''; }
  const s = SOUNDS.find(x => x.id === id);
  return s ? s.src || assetUrl(`sounds/${id}.mp3`) : '';
}
const stopPreview = () => preview.pause();

function renderSounds() {
  const mine = S.lib.sound.map(it => ({ id: `lib:${it.id}`, name: it.name || t('Ton son'), lib: it.id }));
  const list = [{ id: '', name: t('Aucun') }, ...mine, ...SOUNDS];
  $('#sounds').innerHTML = list.map(s => `<button type="button" data-v="${s.id}" aria-pressed="${s.id === S.prefs.sound}"${s.lib ? ' class="mine"' : ''}>${escapeHtml(s.name)}${s.lib
      ? `<span class="del" role="button" tabindex="0" data-sdel="${s.lib}" title="${escapeHtml(t('Retirer de tes sons'))}" aria-label="${escapeHtml(t('Retirer de tes sons'))}">${ic('x')}</span>` : ''}</button>`).join('')
    + `<button type="button" class="add" data-add title="${escapeHtml(t('Des fichiers audio de ton ordinateur, 8 Mo maximum chacun (ou glisse-les ici).'))}">${ic('plus')}<span>${escapeHtml(t('Importer un son'))}</span></button>`;
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** La forme d'onde d'un son (160 pics) et sa durée, décodée une fois. La durée vient du décodage :
 *  un m4a « fragmenté » (téléchargé d'un site de streaming) peut annoncer moins à un <audio>. */
const WAVES = new Map();
function waveOf(src) {
  if (!WAVES.has(src)) {
    WAVES.set(src, fetch(src).then(r => r.arrayBuffer()).then(b => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b)).then((buf) => {
      const d = buf.getChannelData(0), n = 160, step = Math.max(1, Math.floor(d.length / n)), peaks = [];
      for (let i = 0; i < n; i++) {
        let m = 0;
        for (let j = i * step, end = Math.min(d.length, j + step); j < end; j += 16) m = Math.max(m, Math.abs(d[j]));
        peaks.push(m);
      }
      return { peaks, dur: buf.duration };
    }).catch(() => null));
  }
  return WAVES.get(src);
}
let TL = null;                                        // { peaks, dur } du son affiché

function drawTimeline() {
  const cv = $('#tl-wave'), box = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  if (!box.width) return;
  const W = Math.round(box.width * dpr), H = Math.round(box.height * dpr);
  if (cv.width !== W || cv.height !== H) Object.assign(cv, { width: W, height: H });
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  const dur = TL?.dur || 0, at = soundAt();
  const a = dur ? at / dur : 0, z = dur ? Math.min(1, (at + CLIP) / dur) : 1;
  const peaks = TL?.peaks || [], top = Math.max(0.01, ...peaks), bw = W / (peaks.length || 1);
  peaks.forEach((p, i) => {
    const f = (i + 0.5) / peaks.length, h = Math.max(2 * dpr, (p / top) * H * 0.8);
    g.fillStyle = f >= a && f <= z ? '#6aaeff' : 'rgba(255, 255, 255, .2)';
    g.beginPath(); g.roundRect(i * bw + bw * 0.2, (H - h) / 2, bw * 0.6, h, bw * 0.3); g.fill();
  });
  Object.assign($('#tl-win').style, { left: `${a * 100}%`, width: `${(z - a) * 100}%` });
  $('#tl-at').textContent = dur ? `${mmss(at)} → ${mmss(Math.min(dur, at + CLIP))}` : '…';
  $('#tl-len').textContent = dur ? mmss(dur) : '';
  const tl = $('#tl');
  tl.classList.toggle('fixed', dur <= CLIP);
  tl.setAttribute('aria-valuemax', String(Math.max(0, Math.floor(dur - CLIP))));
  tl.setAttribute('aria-valuenow', String(Math.round(at)));
  tl.setAttribute('aria-valuetext', mmss(at));
}

function showVolume() {
  const v = S.prefs.soundVol;
  $('#vol-fill').style.height = `${v}%`;
  $('#vol-val').textContent = v;
  $('#vol').setAttribute('aria-valuenow', String(v));
  preview.volume = v / 100;
}

/** La timeline et le volume du son choisi ; la forme d'onde arrive dès qu'elle est décodée. */
async function showSoundOpts() {
  const src = soundSrc(S.prefs.sound);
  $('#sound-opts').hidden = !src;
  showVolume();
  if (!src) return;
  TL = null; drawTimeline();
  const wave = await waveOf(src);
  if (soundSrc(S.prefs.sound) !== src) return;
  TL = wave; drawTimeline();
}

/** Prépare le son choisi sans le jouer. */
function cueSound() {
  const src = soundSrc(S.prefs.sound);
  stopPreview();
  if (src && preview.src !== src) preview.src = src;
  showSoundOpts();
}

/** Écoute le son depuis le début choisi, la tête de lecture avance dans la fenêtre ; l'écoute s'arrête où s'arrêtera la vidéo. */
function playPreview() {
  if (!soundSrc(S.prefs.sound)) return;
  preview.currentTime = soundAt();
  preview.play().then(() => {
    $(`#sounds [data-v="${S.prefs.sound}"]`)?.classList.add('playing');
    const head = $('#tl-head');
    head.classList.add('on');
    const tick = () => {
      if (preview.paused) return;
      const p = (preview.currentTime - soundAt()) / CLIP;
      if (p >= 1) return stopPreview();
      head.style.left = `${Math.max(0, p) * 100}%`;
      requestAnimationFrame(tick);
    };
    tick();
  }).catch(() => {});
}

/** Glisser la fenêtre sur la timeline (ou cliquer : la fenêtre s'y centre), flèches au clavier. */
function setupTimeline() {
  const tl = $('#tl');
  const setAt = (sec) => {
    S.prefs.soundAt[S.prefs.sound] = Math.round(Math.max(0, Math.min(sec, (TL?.dur || 0) - CLIP)) * 2) / 2;
    drawTimeline();
  };
  const timeAt = (e) => { const r = tl.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * (TL?.dur || 0); };
  let grab = null;
  tl.addEventListener('pointerdown', (e) => {
    if (!TL || TL.dur <= CLIP) return;
    const t0 = timeAt(e), at = soundAt();
    grab = t0 >= at && t0 <= at + CLIP ? t0 - at : CLIP / 2;
    tl.setPointerCapture(e.pointerId);
    stopPreview();
    setAt(t0 - grab);
  });
  tl.addEventListener('pointermove', (e) => { if (grab !== null) setAt(timeAt(e) - grab); });
  const drop = () => { if (grab === null) return; grab = null; savePrefs(); playPreview(); };
  tl.addEventListener('pointerup', drop);
  tl.addEventListener('pointercancel', drop);
  tl.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 5 : 1;
    const to = { ArrowLeft: soundAt() - step, ArrowRight: soundAt() + step, Home: 0, End: Infinity }[e.key];
    if (to === undefined || !TL) return;
    e.preventDefault();
    setAt(to); savePrefs();
    if (!preview.paused) preview.currentTime = soundAt();
  });
  new ResizeObserver(drawTimeline).observe(tl);
}

/** La barre de volume : glisser (ou cliquer) de bas en haut, molette, flèches. */
function setupVolume() {
  const vol = $('#vol');
  const set = (v) => { S.prefs.soundVol = Math.round(Math.max(0, Math.min(100, v))); showVolume(); };
  const fromY = (e) => { const r = vol.getBoundingClientRect(); set(((r.bottom - e.clientY) / r.height) * 100); };
  let on = false;
  vol.addEventListener('pointerdown', (e) => { on = true; vol.setPointerCapture(e.pointerId); fromY(e); });
  vol.addEventListener('pointermove', (e) => { if (on) fromY(e); });
  const drop = () => { if (on) { on = false; savePrefs(); } };
  vol.addEventListener('pointerup', drop);
  vol.addEventListener('pointercancel', drop);
  vol.addEventListener('wheel', (e) => { e.preventDefault(); set(S.prefs.soundVol - Math.sign(e.deltaY) * 5); savePrefs(); }, { passive: false });
  vol.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key];
    if (!d) return;
    e.preventDefault(); set(S.prefs.soundVol + d); savePrefs();
  });
}

function setupSound() {
  renderSounds();
  setupTimeline();
  setupVolume();
  cueSound();
  $('#sounds').addEventListener('click', (e) => {
    const del = e.target.closest('[data-sdel]');
    if (del) { e.stopPropagation(); return forgetSound(del.dataset.sdel); }
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-add')) return $('#sound-file').click();
    if (b.dataset.v === S.prefs.sound && !preview.paused) return stopPreview();
    S.prefs.sound = b.dataset.v;
    savePrefs(); renderSounds(); syncExport(); cueSound(); playPreview();
  });
  $('#sounds').addEventListener('keydown', (e) => {
    const del = e.target.closest?.('[data-sdel]');
    if (del && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); forgetSound(del.dataset.sdel); }
  });
  $('#sound-file').addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (files.length) await importEntries(asEntries(files), true);
  });
}

/**
 * Le GIF : une boucle entière si elle tient en 6 s, et le plus net qui reste sous 9,5 Mo (Discord
 * refuse plus de 10 Mo sans Nitro). La carte ne bouge pas : seul le fond est réécrit d'une image à
 * l'autre (gif.js). Un fond dessiné tient d'office en 760 px et 20 images/s ; une vidéo qui bouge
 * partout descend d'un cran : un essai sur quelques images dit lequel.
 */
const GIF_STEPS = [{ side: 1200, ms: 30 }, { side: 960, ms: 40 }, { side: 760, ms: 50 }, { side: 680, ms: 60 }, { side: 600, ms: 70 }, { side: 520, ms: 80 }, { side: 440, ms: 100 }];
async function makeGif() {
  const bg = exportBg(), period = bg.period, dur = Math.min(period, 6000);
  const { side: top, budget } = QUALITY[S.prefs.quality].gif, steps = GIF_STEPS.filter(s => s.side <= top);   // 11 déc. : selon la qualité
  const say = (p) => progress(p, t('Préparation… {p} %', { p: Math.round(p * 100) }));
  const canvasFor = (side) => {
    const O = outSize(), k = Math.min(1, side / O.w, (side * 1.1) / O.h);
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(O.w * k), height: Math.round(O.h * k) });
    return { c, g: c.getContext('2d', { willReadFrequently: true }) };
  };
  const shot = async ({ c, g }, tt) => {
    checkAbort();
    await bg.seek?.(tt);
    render(c, tt, bg);
    return g.getImageData(0, 0, c.width, c.height);
  };
  const at = (i, frames) => (i / frames) * (dur / period);
  bg.pause?.();

  // 1. La palette, d'après 30 images en petit (les couleurs ne dépendent pas de la taille).
  const small = canvasFor(360), sample = [];
  for (let i = 0; i < 30; i++) { sample.push(await shot(small, at(i, 30))); say(i / 30 * 0.12); await breathe(); }
  const ref = new GifEncoder(small.c.width, small.c.height);
  ref.palette(sample);
  sample.length = 0;

  // 2. Le cran : trois paires d'images voisines, prises en trois points de la boucle, donnent le poids
  // d'une image (seul ce qui change entre deux images voisines est écrit). 10 % de marge.
  let step = steps[steps.length - 1];
  for (const s of steps) {
    const frames = Math.max(8, Math.round(dur / s.ms)), cv = canvasFor(s.side);
    const probe = new GifEncoder(cv.c.width, cv.c.height);
    probe.palette(null, ref.colors);
    let first = 0, delta = 0;
    for (const k of [0, Math.round(frames / 3), Math.round(frames * 2 / 3)]) {
      await probe.add(await shot(cv, at(k, frames)), s.ms);
      if (!first) first = probe.size;
      const before = probe.size;
      await probe.add(await shot(cv, at(k + 1, frames)), s.ms);
      delta += probe.size - before;
    }
    if ((first + delta / 3 * (frames - 1)) * 1.1 <= budget) { step = s; break; }
    say(0.12 + 0.03 * (steps.indexOf(s) + 1));
  }

  // 3. Chaque image, encodée dès qu'elle est dessinée (en garder 120 en mémoire coûterait des centaines de Mo).
  const frames = Math.max(8, Math.round(dur / step.ms)), cv = canvasFor(step.side);
  const enc = new GifEncoder(cv.c.width, cv.c.height);
  enc.palette(null, ref.colors);
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) {
    await enc.add(await shot(cv, at(i, frames)), dur / frames);
    progress(0.27 + (i + 1) / frames * 0.73, t('Encodage…'), frameDetail(i + 1, frames, t0));
  }
  return enc.finish();
}

async function copy() {
  try {
    // Le presse-papiers n'accepte que le PNG : une carte animée y part figée.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]);
    toast(t('Image copiée : colle-la dans Discord.'));
  } catch {
    toast(t('Copie refusée par le navigateur.'), true);
  }
}

/* ================================ divers ================================== */

let toastTimer = 0;
function toast(text, err = false) {
  const el = $('#toast');
  el.innerHTML = `${ic(err ? 'alert' : 'check-circle')}<span>${escapeHtml(text)}</span>`;
  el.classList.toggle('err', err);
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 2600);
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (S.busy) S.abort?.abort(); else closeStudio(); return; }
  if (e.target.closest?.('input[type=text]')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !getSelection()?.toString()) { e.preventDefault(); copy(); }
  else if (S.months && !S.busy && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) $(`#month [data-step="${e.key === 'ArrowLeft' ? 1 : -1}"]`)?.click();
});
document.addEventListener('visibilitychange', () => { if (!S.busy) document.hidden ? S.bg?.pause?.() : S.bg?.play?.(); });

start().catch((e) => {
  console.error('[RoNote] Studio Flex', e);
  document.body.classList.remove('loading');
  $('#empty').hidden = false; tilt.hidden = true;
});
