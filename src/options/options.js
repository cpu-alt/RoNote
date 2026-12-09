import { B } from '../common/shim.js';
import { SOUNDS, DEFAULTS, NEURONAL } from '../common/defaults.js';
import { timeAgo, escapeHtml } from '../common/utils.js';
import { t, currentLang, locale } from '../common/i18n.js';
import { ic, fillIcons } from '../common/icons.js';
import { RELEASES, isNewer } from '../common/changelog.js';
import { $, send, ask, applyLang, onStoredChange } from '../common/ui.js';
import { THEMES, THEME_KEYS, matchTheme, paintBackground, themeFromFile } from './themes.js';
import { fluidHover } from '../common/fluid.js';
import { mountPremium, repaintPremium } from './premium.js';
import { parseSecret, seal, totp, secondsLeft, vaultOf, saveVault, dropVault, secretFromPassword, otpauthUrl, MIN_PASSWORD, VAULT_PREFIX,
  keepChoice, setKeepChoice, keepOpen, openUntil, lockAll, canKeepOpen, OPEN_PREFIX } from '../common/totp.js';
import { qrSvg } from '../common/qr.js';
import { pwField } from '../common/pwfield.js';

/** Le bandeau de diagnostic sert aussi a annoncer qu'on n'a pas pu repondre. */
function showUnreachable() {
  const el = $('#diag');
  if (el) {
    el.innerHTML = `<div><div class="k">${t('État')}</div><div class="v err">${t('Injoignable')}</div>`
      + `<div class="k">${t("l'extension n'a pas répondu : recharge la page")}</div></div>`;
  }
}

/* Chaque reglage vit dans un champ du meme nom : les interrupteurs, les
   listes (texte ou nombre) et les champs numeriques bornes. */
const BOOLS = ['enabled', 'watchInbound', 'watchCompleted', 'notifyMessages', 'watchOutbound', 'watchRejectedError',
  'autoTrackOutbound', 'autoTrackCounters', 'notifyUntrackedOutbound',
  'desktopNotifications', 'showItems', 'requireInteraction', 'openOnClick', 'badge',
  'sound', 'soundByQuality', 'useRolimons', 'rolimonsProfit', 'rolimonsAdFree', 'trackPortfolio', 'robuxTax', 'revalAlerts',
  'onlyWins', 'ignoreProjected', 'alwaysNotifyCounters',
  'showRare', 'showLuckyCat', 'pageDelta', 'pageItemValues', 'itemPageValue', 'profileCard', 'profileHeader', 'profilePanel', 'profileChart', 'profileTrades', 'sentHistory', 'bannerPct', 'listBadges', 'gamePlayButton', 'composeInPopup', 'listLabels', 'sidePanel', 'syncDevices',
  'anonShowValues', 'anonShowRobux'];
const SELECTS = ['lang', 'uiTheme', 'valueBasis', 'bannerShow', 'bannerFormat', 'bannerStyle', 'bannerSize',
  'listShow', 'listFormat', 'listStyle', 'listSize', 'projectedSize', 'projectedShape', 'projectedCorner', 'demandIcon', 'proofMask', 'proofScope'];
const NUM_SELECTS = ['pollSeconds', 'historyLimit', 'pageBgDim', 'pageBgBlur'];
// [min, max, décimales] : une saisie hors bornes est ramenée dedans.
const NUMS = {
  maxNotificationsPerPoll: [1, 20, 0], counterWindowMinutes: [5, 1440, 0],
  minGainPercent: [-100, 500, 0], minTheirValue: [0, 1e9, 0],
  speculativeRatio: [1, 10, 1],
  // En dessous de 3 %, roli.js ne retient meme pas la revision.
  revalMinPercent: [3, 100, 0]
};
const OUTCOME_KEYS = ['accepted', 'declined', 'countered', 'expired', 'error'];
// Ce qui redessine un aperçu dès que ça change, sans attendre la relecture.
const LOOK_KEYS = new Set(['bannerShow', 'bannerFormat', 'bannerStyle', 'bannerSize', 'bannerPct',
  'listShow', 'listFormat', 'listStyle', 'listSize', 'listLabels', 'projectedSize', 'projectedShape', 'projectedCorner', 'demandIcon', 'proofMask', 'proofScope', 'showLuckyCat', 'pageBgDim', 'pageBgBlur', ...THEME_KEYS]);

let settings = null;
let state = null;
let counts = {};
let newest = {};
let belowMark = {};

/* ---------------------------- dépendances ----------------------------- */

/**
 * `data-needs="a b"` : la ligne n'a de sens que si les réglages a et b sont
 * actifs. Sinon elle est grisée et ses champs désactivés : on voit pourquoi
 * un réglage est sans effet au lieu de le chercher.
 */
const flag = (k) => (k === 'qh-enabled' ? settings.quietHours?.enabled : settings[k]);
function applyNeeds() {
  for (const row of document.querySelectorAll('[data-needs]')) {
    const off = row.dataset.needs.split(' ').some(k => !flag(k));
    row.classList.toggle('off', off);
    for (const el of row.querySelectorAll('input, select, button, label.btn')) {
      if (el.matches('label.btn')) el.classList.toggle('disabled', off);
      else el.disabled = off;
    }
  }
}

/* ------------------------------- rendu -------------------------------- */

/* Le badge « projected » de la page Roblox : couleur, taille, forme, coin,
   image importée. Le dessin lui-même vient de content/projected-badge.js, le
   même que sur la page : l'aperçu ne peut pas mentir. */
const PROJ_COLORS = [
  ['#ffc400', 'Jaune'], ['#ff8a00', 'Orange'], ['#ff3b4a', 'Rouge'], ['#ff4fd8', 'Rose'],
  ['#9b5cff', 'Violet'], ['#1ed6ff', 'Cyan'], ['#2ee06f', 'Vert']
];
const PROJ_MAX_FILE = 8 * 1024 * 1024;    // au-delà, refusé avant même de le lire
const PROJ_GIF_KEEP = 400 * 1024;         // un GIF léger garde son animation
const PROJ_PX = 96;                       // le reste est ramené à 96 px de côté
let projectedIcon = '';
let demandIconImage = '';
let proofImage = '';
// Ton image en fond de roblox.com (content/page-bg.js), à part des réglages : trop lourde pour eux.
let pageBgImage = '';
const BG_MAX_FILE = 20 * 1024 * 1024;    // au-delà, refusé avant même de le lire
const BG_PX = 1920;                      // plus grand côté, assez pour un écran large
const BG_QUALITY = 0.82;

const GAIN_COLORS = [['#22e57a', 'Vert'], ['#00e0b8', 'Turquoise'], ['#3ea8ff', 'Bleu'], ['#b6ff3b', 'Citron'], ['#ffc400', 'Jaune'], ['#ffffff', 'Blanc']];
const LOSS_COLORS = [['#ff4d5e', 'Rouge'], ['#ff7a1a', 'Orange'], ['#ff3fb4', 'Rose'], ['#b05cff', 'Violet'], ['#ffc400', 'Jaune'], ['#8e9cb3', 'Gris']];
const previewColor = {};                  // couleur en cours de choix dans une roue, par réglage
const live = () => ({ ...settings, ...previewColor });

/** Une rangée de pastilles + une roue « autre couleur », pour le réglage `key`. */
function renderSwatches(box, colors, key, current) {
  if (!box.childElementCount) {
    box.innerHTML = colors.map(([c, name]) =>
      `<button type="button" class="swatch" data-key="${key}" data-color="${c}" style="background:${c}" title="${t(name)}" aria-label="${t(name)}"></button>`).join('') +
      `<label class="swatch custom" title="${t('Autre couleur')}"><input type="color" data-key="${key}" aria-label="${t('Autre couleur')}"></label>`;
  }
  const preset = colors.some(([c]) => c === current);
  for (const b of box.querySelectorAll('[data-color]')) b.setAttribute('aria-pressed', String(b.dataset.color === current));
  const custom = box.querySelector('.swatch.custom');
  custom.setAttribute('aria-pressed', String(!preset));
  custom.style.background = preset ? '' : current;
  const picker = custom.querySelector('input');
  if (document.activeElement !== picker) picker.value = current;
}

/** Clics, roue en direct et roue validée : même câblage pour toutes les rangées. */
function wireSwatches(box, onPreview) {
  const pick = (key, color) => {
    delete previewColor[key];
    settings = { ...settings, [key]: color };
    onPreview();
    save({ [key]: color });
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-color]');
    if (b && !b.disabled) pick(b.dataset.key, b.dataset.color);
  });
  box.addEventListener('input', e => {
    if (e.target.type !== 'color') return;
    previewColor[e.target.dataset.key] = e.target.value;
    onPreview();
  });
  box.addEventListener('change', e => {
    if (e.target.type === 'color') pick(e.target.dataset.key, e.target.value);
  });
}

function renderBanner() {
  const lib = globalThis.RoNoteBanner;
  const box = $('#banner-preview');
  if (!lib || !box) return;
  const cur = live();
  const o = lib.normalize(cur);
  if (!box.shadowRoot) {
    const root = box.attachShadow({ mode: 'open' });
    root.innerHTML = `<style></style><div class="row">
      <div class="cell" data-tone="up" data-metric="RAP"><span class="arrow" aria-hidden="true"></span><span></span></div>
      <div class="cell" data-tone="down" data-metric="Value"><span class="arrow down" aria-hidden="true"></span><span></span></div></div>`;
  }
  const root = box.shadowRoot;
  root.querySelector('style').textContent = lib.css(cur);
  const [up, down] = root.querySelectorAll('.cell > span:last-child');
  up.textContent = lib.amount(2480, 35.2, cur);
  down.textContent = lib.amount(-1490, -4.1, cur);
  renderSwatches($('#gain-swatches'), GAIN_COLORS, 'bannerGain', o.gain);
  renderSwatches($('#loss-swatches'), LOSS_COLORS, 'bannerLoss', o.loss);
  for (const [id, v] of [['bannerStyle', o.style], ['bannerSize', o.size], ['bannerShow', o.show], ['bannerFormat', o.format]]) $('#' + id).value = v;
  $('#bannerPct').checked = o.pct;
  // Les couleurs du bandeau sont aussi, par défaut, celles de la colonne des listes.
  renderListLook();
}

/* Deux lignes de liste Roblox, dessinées avec le même code que la vraie page
   (content/list-look.js) : l'aperçu ne peut pas mentir. */
const LIST_DEMO = [
  { name: 'Builderman', status: 'Open · 9/23/2026', a: { deltaRap: 2345, deltaValue: 1809, pctRap: 18.2, pctValue: 12.4 } },
  { name: 'Stickmasterluke', status: 'Completed · 9/22/2026', a: { deltaRap: -980, deltaValue: -1532, pctRap: -8.3, pctValue: -6.1 } }
];
const LIST_PREVIEW_CSS = `
  :host{display:block}
  .list{border-radius:12px;overflow:hidden;background:linear-gradient(145deg,#3a1f66,#2a0f55);border:1px solid rgba(255,255,255,.08);
    font-family:"Builder Sans","Gotham SSm",Arial,sans-serif}
  .tile{display:flex;align-items:center;gap:12px;padding:12px 14px}
  .tile+.tile{border-top:1px solid rgba(255,255,255,.08)}
  .av{width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.14);flex:none}
  .txt{flex:1;min-width:0;display:flex;flex-direction:column}
  .name{font-weight:700;font-size:15px;line-height:20px;color:#fff}
  .status,.ronote-lb{font-weight:500;font-size:12px;line-height:15px;color:rgb(228,227,233)}`;

function renderListLook() {
  const look = globalThis.RoNoteListLook;
  const box = $('#list-preview');
  if (!look || !box || !settings) return;
  const o = look.normalize(live());
  if (!box.shadowRoot) box.attachShadow({ mode: 'open' });
  const root = box.shadowRoot;
  root.innerHTML = `<style>${LIST_PREVIEW_CSS}${look.CSS}</style><div class="list"></div>`;
  for (const d of LIST_DEMO) {
    const tile = document.createElement('div');
    tile.className = 'tile';
    tile.innerHTML = '<span class="av"></span><span class="txt"><span class="name"></span><span class="status"></span></span>';
    tile.querySelector('.name').textContent = d.name;
    tile.querySelector('.status').textContent = d.status;
    const col = look.build(d.a, o);
    col.style.fontSize = 12 * look.SIZES[o.size] + 'px';
    // Comme sur la page : en texte seul et taille normale, chaque ligne est à
    // la hauteur de celle d'en face (pseudo, puis statut).
    if (o.style === 'text' && o.size === 'm') {
      col.children[0].style.height = '20px';
      if (col.children[1]) col.children[1].style.height = '15px';
    }
    tile.append(col);
    root.querySelector('.list').append(tile);
  }
  for (const [id, v] of [['listShow', o.show], ['listFormat', o.format], ['listStyle', o.style], ['listSize', o.size]]) $('#' + id).value = v;
  $('#listLabels').checked = o.labels;
  $('#listColors').value = o.ownColors ? 'own' : 'banner';
  $('#list-own').hidden = !o.ownColors;
  if (o.ownColors) {
    renderSwatches($('#list-gain-swatches'), GAIN_COLORS, 'listGain', o.gain);
    renderSwatches($('#list-loss-swatches'), LOSS_COLORS, 'listLoss', o.loss);
  }
}

/** L'aperçu de la note de demande : l'icône choisie ou l'image importée, en 4/5 puis N/A. */
function renderDemandIcon() {
  const box = $('#demand-preview');
  if (!box) return;
  const name = settings.demandIcon || 'bars';
  const path = globalThis.RoNoteDemandIcons?.[name];
  const bars = (color, n) => '<svg viewBox="0 0 14 12" style="width:18px" aria-hidden="true">' + [3, 5, 7, 9, 11]
    .map((h, k) => `<rect x="${k * 3}" y="${12 - h}" width="2" height="${h}" rx=".5" fill="${k < n ? color : 'currentColor'}"${k < n ? '' : ' opacity=".25"'}/>`).join('') + '</svg>';
  const icon = (color, n) => demandIconImage ? `<img src="${demandIconImage}" alt="">`
    : name === 'bars' ? bars(color, n)
    : path ? `<svg viewBox="0 0 12 12" aria-hidden="true"><path fill="${color}" d="${path}"/></svg>` : '';
  box.innerHTML = `<span>${icon('#8fd14f', 4)}<b>4/5</b></span><span class="na">${icon('currentColor', 0)}<b>N/A</b></span>`;
  $('#demandIcon').disabled = !!demandIconImage;
  $('#demand-clear').hidden = !demandIconImage;
}

/** L'aperçu du mode proof : quatre lignes, la deuxième est le trade ouvert. */
function renderProof() {
  const box = $('#proof-preview');
  if (!box) return;
  const image = settings.proofMask === 'image' && proofImage;
  const all = settings.proofScope === 'list';
  const mark = settings.proofMask === 'dots' ? '••••••' : '';
  box.classList.toggle('img', !!image);
  box.style.backgroundImage = image ? `url("${proofImage}")` : '';
  const blur = settings.proofMask === 'blur';
  box.innerHTML = [0, 1, 2, 3].map(k => k === 1 && !all ? '<i class="sel">WAugust</i>' : blur ? '<i class="blur">WAugust</i>' : `<i class="hid">${mark}</i>`).join('');
  $('#proof-clear').hidden = !proofImage;
}

function renderProjected() {
  const badge = globalThis.RoNoteBadge;
  const box = $('#proj-preview');
  if (!badge || !box) return;
  const color = previewColor.projectedColor || settings.projectedColor || badge.DEFAULT_COLOR;
  const shape = badge.SHAPES?.[settings.projectedShape] ? settings.projectedShape : 'rounded';
  const corner = settings.projectedCorner === 'right' ? 'right' : 'left';
  if (!box.shadowRoot) box.attachShadow({ mode: 'open' });
  badge.fill(box.shadowRoot, { color, size: settings.projectedSize || 'm', shape, image: projectedIcon });
  box.classList.toggle('right', corner === 'right');

  renderSwatches($('#proj-swatches'), PROJ_COLORS, 'projectedColor', color);
  $('#projectedSize').value = settings.projectedSize || 'm';
  $('#projectedShape').value = shape;
  $('#projectedCorner').value = corner;
  $('#proj-clear').hidden = !projectedIcon;
}

/* Les repères d'un objet (content/item-marks.js), et le tirage en cours. */
let luckyCat = null;
function renderMarks() {
  const marks = globalThis.RoNoteMarks;
  if (!marks) return;
  for (const el of document.querySelectorAll('[data-mark]')) {
    if (!el.childElementCount) el.innerHTML = el.dataset.mark === 'rare' ? marks.inline.rare() : marks.inline.lucky(null);
  }
  const box = $('#lucky-now');
  box.hidden = !luckyCat?.uaid || settings?.showLuckyCat === false;
  if (!box.hidden) {
    box.textContent = t('Tirage en cours : {item}, tiré {ago}.', {
      item: `${luckyCat.name || '?'}${luckyCat.serial ? ' #' + luckyCat.serial : ''}`,
      ago: luckyCat.since ? timeAgo(luckyCat.since) : 'N/A'
    });
  }
}

let shownBg = null;
function renderBg() {
  const box = $('#bg-preview');
  if (!box) return;
  // L'image fait des centaines de Ko : la reposer à chaque redessin des
  // aperçus faisait réanalyser tout ce texte à chaque clic.
  if (shownBg !== pageBgImage) { shownBg = pageBgImage; box.style.setProperty('--bg-img', pageBgImage ? `url("${pageBgImage}")` : 'none'); }
  box.style.setProperty('--bg-dim', pageBgImage ? String((Number(settings.pageBgDim ?? DEFAULTS.pageBgDim) || 0) / 100) : '0');
  // L'aperçu est ~8 fois plus petit que la page : son flou aussi.
  box.style.setProperty('--bg-blur', `${(Number(settings.pageBgBlur ?? DEFAULTS.pageBgBlur) || 0) / 3}px`);
  $('#bg-clear').hidden = !pageBgImage;
}

/** Les tuiles des thèmes, avec celui qui correspond aux réglages actuels. */
function renderThemes() {
  const box = $('#themes');
  if (!box) return;
  const active = matchTheme(settings)?.id || '';
  box.innerHTML = THEMES.map(th => {
    const s = th.settings;
    return `<button class="theme" type="button" role="listitem" data-theme="${th.id}" aria-pressed="${th.id === active}">
      <span class="th-sw" style="background:${th.swatch}">
        <span class="th-pill"><b style="color:${s.bannerGain}">+2 480</b><b style="color:${s.bannerLoss}">−310</b></span>
        <i class="th-badge" style="background:${s.projectedColor};border-radius:${s.projectedShape === 'circle' ? '50%' : s.projectedShape === 'square' ? '2px' : '4px'}"></i>
      </span>
      <span class="th-name">${escapeHtml(t(th.name))}${th.id === active ? ic('check') : ''}</span>
      <small>${escapeHtml(t(th.desc))}</small>
    </button>`;
  }).join('') + (active ? '' : `<span class="th-custom">${ic('palette')}${t('Thème perso : tes propres réglages.')}</span>`);
}

let applyingTheme = false;
async function applyTheme(id) {
  const th = THEMES.find(x => x.id === id);
  // Un double clic peindrait deux fonds et enverrait deux fois les réglages.
  if (!th || applyingTheme) return;
  applyingTheme = true;
  try { await applyThemeNow(th); } finally { applyingTheme = false; }
}
async function applyThemeNow(th) {
  message('#theme-msg', t('Application du thème…'));
  // Laisse le message s'afficher avant de peindre le fond (≈ 100 ms de calcul).
  await new Promise(r => setTimeout(r, 30));
  forgetPreview(THEME_KEYS);
  // Le fond fait partie du thème : peint à la volée, ou retiré pour un thème sans fond.
  pageBgImage = th.bg ? paintBackground(th.bg) : '';
  await storeImage('pageBgImage', pageBgImage);
  await set({ ...th.settings });
  renderLooks();
  message('#theme-msg', t('Thème « {name} » appliqué aux onglets Roblox ouverts.', { name: t(th.name) }));
  flashSaved();
}

function renderLooks() {
  renderThemes();
  renderBg();
  renderMarks();
  renderProjected();
  renderDemandIcon();
  renderProof();
  renderBanner();       // redessine aussi la colonne des listes
}

function message(sel, text, err = false) {
  const el = $(sel);
  el.textContent = text;
  el.classList.toggle('err', err);
}

const readAsDataUrl = (file) => new Promise((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(String(r.result));
  r.onerror = () => fail(r.error);
  r.readAsDataURL(file);
});

/** Une image que le navigateur sait lire, sous `max` octets ; sinon l'erreur à afficher. */
function checkImage(file, max, tooBig) {
  if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) throw new Error(t('Format non pris en charge : PNG, JPG, GIF ou WebP.'));
  if (file.size > max) throw new Error(tooBig);
}

/** L'image importée, prête à stocker : carrée, légère, en data: URL. */
async function toProjectedIcon(file) {
  checkImage(file, PROJ_MAX_FILE, t('Image trop lourde (8 Mo maximum).'));
  if (file.type === 'image/gif' && file.size <= PROJ_GIF_KEEP) return readAsDataUrl(file);
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PROJ_PX;
  // Recadrée au centre, comme la vignette d'un objet.
  canvas.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, PROJ_PX, PROJ_PX);
  bmp.close?.();
  return canvas.toDataURL('image/png');
}
/** L'image de fond, prête à stocker : 1920 px au plus, en JPEG. */
async function toPageBg(file) {
  checkImage(file, BG_MAX_FILE, t('Image trop lourde (20 Mo maximum).'));
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, BG_PX / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * k));
  canvas.height = Math.max(1, Math.round(bmp.height * k));
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  return canvas.toDataURL('image/jpeg', BG_QUALITY);
}
const validIcon = (v) => typeof v === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,/.test(v) && v.length < 2e6;

const SOUND_KEYS = ['inbound', 'accepted', 'declined', 'error', 'revalued', 'message'];

/* Les sons importés (clé `customSounds`) : [{ id, name, data }], joués par
   le service worker sous le nom « custom:<id> ». */
let customSounds = [];
const SND_MAX_FILE = 1024 * 1024;
const SND_MAX_COUNT = 8;

function fillSounds() {
  const builtIn = Object.entries(SOUNDS)
    .map(([k, v]) => `<option value="${k}">${t(v)}</option>`).join('');
  const mine = customSounds.length
    ? `<optgroup label="${t('Tes sons')}">${customSounds.map(s =>
      `<option value="custom:${s.id}">${escapeHtml(s.name)}</option>`).join('')}</optgroup>` : '';
  for (const k of SOUND_KEYS) {
    const el = $('#snd-' + k);
    el.innerHTML = builtIn + mine;
    if (settings) el.value = settings.sounds?.[k] || 'none';
  }
  renderCustomSounds();
}

function renderCustomSounds() {
  const box = $('#custom-sounds');
  if (!box) return;
  box.innerHTML = customSounds.map(s => `<span class="snd-chip">
    <button class="icon" type="button" data-snd-play="${s.id}" title="${t('Écouter')}">${ic('play')}</button>
    <span>${escapeHtml(s.name)}</span>
    <button class="icon" type="button" data-snd-del="${s.id}" title="${t('Supprimer')}">${ic('x')}</button></span>`).join('');
}

/** Un fichier audio lisible, en data: URL. Refuse ce que le navigateur ne sait pas jouer. */
async function toCustomSound(file) {
  if (!/^audio\//.test(file.type)) throw new Error(t('Format non pris en charge : MP3, WAV, OGG ou M4A.'));
  if (file.size > SND_MAX_FILE) throw new Error(t('Son trop lourd (1 Mo maximum).'));
  const data = await readAsDataUrl(file);
  await new Promise((ok, ko) => {
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = ok;
    a.onerror = () => ko(new Error(t('Ce fichier audio est illisible.')));
    a.src = data;
  });
  const name = file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 32) || t('Son');
  return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, data };
}

const showVolume = (v) => { $('#volume-out').textContent = Math.round(Number(v) * 100) + ' %'; };

function render() {
  // La langue du gabarit (voir `common/ui.js`) : changer de langue en cours de
  // route repart d'une page neuve, et il n'y a alors plus rien a dessiner.
  if (!applyLang(settings.lang)) return;

  // La page se redessine aussi quand le service worker ecrit : un nombre ou
  // une heure en cours de saisie ne doit pas etre remis a l'ancienne valeur.
  const focused = document.activeElement;
  const typing = focused?.matches?.('input[type=number], input[type=text], input[type=time]') ? focused.value : null;
  try { fill(); } finally { if (typing !== null) focused.value = typing; }
}

function fill() {
  document.documentElement.dataset.ui = settings.uiTheme || DEFAULTS.uiTheme;
  $('#neuronalLookup').checked = !!settings.neuronalLookup;
  $('#neuronalShare').checked = !!settings.neuronalShare;
  $('#nwRonoteLink').href = NEURONAL.ronote;
  showShareState();
  for (const k of BOOLS) { const el = $('#' + k); if (el) el.checked = !!settings[k]; }
  for (const k of SELECTS) { const el = $('#' + k); if (el) el.value = String(settings[k] ?? DEFAULTS[k]); }
  for (const r of document.querySelectorAll('input[name="valueSource"]')) r.checked = r.value === (settings.valueSource || DEFAULTS.valueSource);
  for (const k of NUM_SELECTS) { const el = $('#' + k); if (el) el.value = String(settings[k] ?? DEFAULTS[k]); }
  for (const k of Object.keys(NUMS)) { const el = $('#' + k); if (el) el.value = settings[k] ?? DEFAULTS[k]; }
  for (const k of OUTCOME_KEYS) { const el = $('#no-' + k); if (el) el.checked = !!settings.notifyOutbound?.[k]; }
  for (const k of SOUND_KEYS) $('#snd-' + k).value = settings.sounds?.[k] || 'none';
  $('#volume').value = settings.volume;
  showVolume(settings.volume);
  $('#qh-enabled').checked = !!settings.quietHours.enabled;
  $('#qh-start').value = settings.quietHours.start;
  $('#qh-end').value = settings.quietHours.end;
  $('#qh-still').checked = !!settings.quietHours.stillNotify;
  renderIgnored();
  renderDiag();
  renderNews();
  renderLooks();
  renderAutoCode();
  applyNeeds();
}

/* ------------------------- code 2FA automatique -------------------------
   Le coffre (src/common/totp.js), un par compte Roblox. Trois vues :
   - l'assistant (pas de coffre) : 1 Roblox, 2 la clé, 3 le mot de passe, chaque étape cochée quand elle
     est bonne, la suivante déverrouillée ensuite ;
   - « Dernière étape », juste après l'activation : le QR pour le téléphone et le code à taper chez Roblox
     pour finir son activation (la clé reste en mémoire 15 min au plus, le temps de faire ces deux gestes) ;
   - activé : tester, réafficher le QR (mot de passe demandé), la synchro, retirer.
   Redessiné seulement si le compte, le coffre ou la vue changent (la page se redessine à chaque écriture du
   service worker : un formulaire à moitié rempli serait effacé). Un coffre qui arrive d'un autre PC par la
   synchro du navigateur s'affiche tout seul. */
let autoDrawn = '', autoSeq = 0, autoMsg = null;
let finishing = null;                            // { secret, until, synced, login } : l'écran « Dernière étape »
let liveTimer = null, phoneTimer = null;
const FINISH_MS = 15 * 60e3;
const ROBLOX_SECURITY = 'https://www.roblox.com/my/account#!/security';
const fmtCode = (c) => `${c.slice(0, 3)} ${c.slice(3)}`;
const fmtKey = (s) => s.match(/.{1,4}/g).join(' ');
B.storage?.onChanged?.addListener((changes, area) => {
  if (Object.keys(changes).some(k => k.startsWith(VAULT_PREFIX))) renderAutoCode();
  if (area === 'session' && Object.keys(changes).some(k => k.startsWith(OPEN_PREFIX))) paintOpen();
});

/* Copier un code d'un clic (« Tester », la dernière étape) : sans les espaces, prêt à coller chez Roblox. */
const copyBtn = (code) => `<button class="btn ac-copy" type="button" data-copy="${escapeHtml(code)}">${ic('copy')}<span>${t('Copier')}</span></button>`;
document.addEventListener('click', async (e) => {
  const b = e.target.closest?.('[data-copy]');
  if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copy.replace(/\s/g, '')); } catch { return; }
  b.classList.add('done');
  b.innerHTML = `${ic('check')}<span>${t('Copié')}</span>`;
  setTimeout(() => { if (b.isConnected) { b.classList.remove('done'); b.innerHTML = `${ic('copy')}<span>${t('Copier')}</span>`; } }, 1500);
});

/* « Remplir le code tout seul » : ouvert ou fermé en ce moment, avec de quoi le refermer. */
async function paintOpen() {
  const el = $('#ac-open'), id = Number(state?.userId) || 0;
  if (!el || !id) return;
  const until = await openUntil(id).catch(() => null);
  el.dataset.open = until === null ? '' : '1';
  el.innerHTML = until === null
    ? `${ic('lock')}<span>${t('Verrouillé : tape ton mot de passe une fois (ici, ou quand Roblox demande le code) pour que RoNote remplisse ensuite le code tout seul.')}</span>`
    : `${ic('check')}<span>${until ? t('Déverrouillé jusqu’à {h} : RoNote remplit le code tout seul.', { h: new Date(until).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) })
      : t('Déverrouillé jusqu’à la fermeture du navigateur : RoNote remplit le code tout seul.')}</span>
      <button class="btn" type="button" id="ac-lock">${t('Verrouiller')}</button>`;
  $('#ac-lock')?.addEventListener('click', async () => { await lockAll(); paintOpen(); });
}

/* Le QR de la clé (le même lien otpauth:// que celui de Roblox), dessiné ici : la clé ne part nulle part. */
const qrBlock = (secret, login) => `<div class="ac-phone"><div class="qr">${qrSvg(otpauthUrl(secret, login), 168)}</div>
  <div class="txt"><small>${t('Dans l’application d’authentification de ton téléphone (Google Authenticator, Microsoft Authenticator, Authy…) : ajoute un compte, puis scanne ce QR code. Ou saisis la clé à la main :')}</small>
    <code class="key">${escapeHtml(fmtKey(secret))}</code>
    <small>${t('Ne montre ce QR à personne : il donne tes codes.')}</small></div></div>`;

function hidePhone() {
  clearInterval(phoneTimer);
  const box = $('#ac-phone');
  if (box) box.innerHTML = '';
}
/** Le QR, vue « activé » : après le mot de passe, 90 s au plus, retiré dès que la page passe derrière. */
function showPhone(secret, login) {
  const box = $('#ac-phone');
  if (!box) return;
  clearInterval(phoneTimer);
  let left = 90;
  box.innerHTML = `${qrBlock(secret, login)}<div class="ac-foot"><small id="ac-phone-left"></small>
    <button class="btn" type="button" id="ac-phone-close">${t('Masquer le QR')}</button></div>`;
  const tick = () => {
    if (!box.isConnected || left <= 0) return hidePhone();
    const el = $('#ac-phone-left');
    if (el) el.textContent = t('Se masque dans {s} s.', { s: left });
    left--;
  };
  tick();
  phoneTimer = setInterval(tick, 1000);
  $('#ac-phone-close').addEventListener('click', hidePhone);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  hidePhone();
  // « Dernière étape » : le QR se replie (on part sur Roblox taper le code), le code du moment reste.
  const qr = $('#ac-qr');
  if (qr && finishing) qr.innerHTML = `<button class="btn" type="button" id="ac-qr-again">${t('Réafficher le QR')}</button>`;
});

document.addEventListener('click', (e) => {
  if (e.target.closest?.('#ac-qr-again') && finishing) $('#ac-qr').innerHTML = qrBlock(finishing.secret, finishing.login);
});

const step = (n, state, title, body) => `<li class="ac-step ${state}"><span class="n">${state === 'done' ? ic('check') : n}</span>
  <div class="bd"><b>${title}</b>${body}</div></li>`;

async function renderAutoCode(msg) {
  const box = $('#autocode');
  if (!box) return;
  if (msg !== undefined) { autoMsg = msg; autoDrawn = ''; }
  const seq = ++autoSeq;
  const id = Number(state?.userId) || 0;
  const v = id ? await vaultOf(id).catch(() => null) : null;
  if (seq !== autoSeq) return;                  // un rendu plus récent est parti
  if (finishing && (!v || Date.now() > finishing.until)) finishing = null;
  const view = !id ? 'login' : !v ? 'setup' : finishing ? 'finish' : 'on';
  const sig = `${id}|${v?.at || 0}|${v?.synced}|${view}`;
  if (sig === autoDrawn) return;
  autoDrawn = sig;
  clearInterval(liveTimer); hidePhone();
  const shown = autoMsg; autoMsg = null;
  const loginRaw = state?.userLogin || state?.userName || String(id);
  const login = escapeHtml(loginRaw);
  const out = `<small class="mute-msg${shown?.err ? ' err' : ''}" id="ac-msg">${shown?.html || ''}</small>`;
  const syncRow = (on) => `<label class="row switch ac-sync"><input type="checkbox" id="ac-sync" ${on ? 'checked' : ''}>
      <span><b>${t('Sur tous mes PC')}</b><small>${t('Le navigateur porte la clé, toujours chiffrée, à tes autres PC connectés au même compte Google, Microsoft ou Firefox (comme la synchro de ses extensions). Sur l’autre PC, tu tapes le même mot de passe RoNote. Décoché : ce PC seulement.')}</small></span></label>`;
  // La synchro du navigateur accepte l'écriture même coupée (Chrome sans compte) : on dit ce qu'on sait, pas plus.
  const where = (synced) => synced
    ? t('Confiée à la synchro de ton navigateur : elle arrive sur tes autres PC connectés au même compte, si la synchro des extensions y est active.')
    : t('Gardée sur ce PC seulement.');

  if (view === 'login') {
    box.innerHTML = `<p class="hint">${t('Connecte-toi à roblox.com pour l’activer.')}</p>`;
    return;
  }

  if (view === 'setup') {
    box.innerHTML = `<ol class="ac-steps">
      ${step(1, 'now', t('Ouvre la sécurité de ton compte Roblox'), `
        <small>${t('Active « Application d’authentification ». Déjà activée ? Désactive-la puis réactive-la : Roblox ne montre la clé qu’à l’activation (supprime ensuite l’ancienne entrée Roblox de ton téléphone, elle ne marchera plus).')}</small>
        <a class="btn" href="${ROBLOX_SECURITY}" target="_blank" rel="noopener noreferrer">${t('Ouvrir Roblox')} ${ic('external')}</a>`)}
      ${step(2, 'now', t('Copie la clé et colle-la ici'), `
        <small>${t('Sous le QR code, Roblox propose de la saisir à la main : ce sont ces lettres et ces chiffres. Garde la fenêtre de Roblox ouverte, on y revient à la fin.')}</small>
        <input type="text" id="ac-secret" autocomplete="off" spellcheck="false" placeholder="ABCD EFGH IJKL MNOP …">
        <small class="ac-state" id="ac-key-st"></small>`)}
      ${step(3, 'lock', t('Choisis ton mot de passe RoNote'), `
        <small>${t('Il verrouille ta clé : sans lui, elle est illisible, sur ce PC comme dans la synchro. C’est lui que tu taperas à la place du code quand Roblox le demandera. RoNote ne le garde nulle part : oublié, il faudra refaire l’activation.')}</small>
        <p class="ac-warn">${ic('alert')}<span>${t('N’utilise pas ton mot de passe Roblox, ni un mot de passe que tu as déjà ailleurs : si quelqu’un l’apprenait, il aurait à la fois ton compte et ta 2FA, et la 2FA ne servirait plus à rien.')}</span></p>
        <span class="ac-pw-pair">
          ${pwField(`<input type="password" id="ac-pw" autocomplete="new-password" spellcheck="false" placeholder="${escapeHtml(t('Mot de passe'))}" disabled>`)}
          ${pwField(`<input type="password" id="ac-pw2" autocomplete="new-password" spellcheck="false" placeholder="${escapeHtml(t('Confirmer'))}" disabled>`)}</span>
        <ul class="ac-rules">
          <li data-r="len">${t('{n} caractères au moins', { n: MIN_PASSWORD })}</li>
          <li data-r="mix">${t('6 caractères différents')}</li>
          <li data-r="same">${t('Les deux sont identiques')}</li></ul>
        ${syncRow(true)}`)}
      </ol>
      <div class="ac-foot">${out}<button class="btn pm-main" type="button" id="ac-save" disabled>${t('Activer pour @{n}', { n: login })}</button></div>`;

    const steps = box.querySelectorAll('.ac-step');
    const mark = (li, st, n) => {
      li.className = `ac-step ${st}`;
      li.querySelector('.n').innerHTML = st === 'done' ? ic('check') : String(n);
    };
    const check = () => {
      const raw = $('#ac-secret').value.trim(), secret = parseSecret(raw);
      const ks = $('#ac-key-st');
      ks.textContent = secret ? t('Clé reconnue.') : raw ? t('Clé illisible : les lettres (A à Z) et chiffres (2 à 7) que Roblox affiche sous le QR code.') : '';
      ks.dataset.tone = secret ? 'ok' : raw ? 'err' : '';
      mark(steps[1], secret ? 'done' : 'now', 2);
      if (secret) mark(steps[0], 'done', 1);      // la clé est là : Roblox a été fait
      const pw = $('#ac-pw').value, pw2 = $('#ac-pw2').value;
      const rules = { len: pw.length >= MIN_PASSWORD, mix: new Set(pw).size >= 6, same: !!pw && pw === pw2 };
      for (const [r, okRule] of Object.entries(rules)) box.querySelector(`[data-r="${r}"]`).classList.toggle('ok', okRule);
      const pwOk = rules.len && rules.mix && rules.same;
      $('#ac-pw').disabled = $('#ac-pw2').disabled = !secret;
      mark(steps[2], !secret ? 'lock' : pwOk ? 'done' : 'now', 3);
      $('#ac-save').disabled = !(secret && pwOk);
      return secret && pwOk ? secret : '';
    };
    box.querySelectorAll('#ac-secret, #ac-pw, #ac-pw2').forEach(i => i.addEventListener('input', check));
    box.querySelector('.ac-steps a.btn').addEventListener('click', () => mark(steps[0], 'done', 1));
    $('#ac-pw2').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !$('#ac-save').disabled) $('#ac-save').click(); });
    $('#ac-save').addEventListener('click', async () => {
      const secret = check();
      if (!secret) return;
      const btn = $('#ac-save');
      btn.disabled = true;
      try {
        const synced = await saveVault(id, loginRaw, await seal(secret, $('#ac-pw').value), $('#ac-sync').checked);
        await keepOpen(id, secret);
        // La clé vient d'être tapée : le QR et le code pour Roblox sans redemander le mot de passe, 15 min au plus.
        finishing = { secret, until: Date.now() + FINISH_MS, synced, login: loginRaw };
        renderAutoCode({ html: '' });
      } catch { btn.disabled = false; $('#ac-msg').textContent = t('Enregistrement impossible : réessaie.'); $('#ac-msg').classList.add('err'); }
    });
    return;
  }

  if (view === 'finish') {
    const { secret } = finishing;
    box.innerHTML = `<div class="ac-on"><span class="ac-badge">${ic('check')}</span><div><b>${t('Activé pour @{n}', { n: login })}</b>
        <small>${where(finishing.synced ?? v.synced)}</small></div></div>
      <ol class="ac-steps">
      ${step(4, 'now', t('Mets la clé sur ton téléphone'), `
        <small>${t('Conseillé : ton téléphone reste ta sauvegarde si tu perds ce PC. Déjà fait avec le QR de Roblox ? Passe à la suite.')}</small>
        <div id="ac-qr">${qrBlock(secret, loginRaw)}</div>`)}
      ${step(5, 'now', t('Termine l’activation chez Roblox'), `
        <small>${t('Retourne sur la fenêtre de Roblox : elle demande un code pour confirmer. Tape celui-ci :')}</small>
        <div class="ac-live"><b class="code" id="ac-live"></b><small id="ac-live-left"></small>${copyBtn('')}</div>`)}
      ${step(6, 'now', t('Garde les codes de secours de Roblox'), `
        <small>${t('Roblox te les donne à la fin : note-les sur papier ou dans un gestionnaire de mots de passe, pas dans RoNote. Ils servent si tu perds ton téléphone et ce PC.')}</small>`)}
      </ol>
      <div class="ac-foot">${out}<button class="btn pm-main" type="button" id="ac-finish">${t('C’est fait')}</button></div>`;
    let shownStep = -1;
    const live = async () => {
      if (!box.isConnected || !finishing) return clearInterval(liveTimer);
      if (Date.now() > finishing.until) { finishing = null; return renderAutoCode({ html: '' }); }
      const stepNow = Math.floor(Date.now() / 30000);
      if (stepNow !== shownStep) {
        shownStep = stepNow;
        const c = await totp(secret), el = $('#ac-live'), cp = box.querySelector('.ac-live [data-copy]');
        if (el) el.textContent = fmtCode(c);
        if (cp) cp.dataset.copy = c;
      }
      const el = $('#ac-live-left');
      if (el) el.textContent = t('encore {s} s', { s: secondsLeft() });
    };
    live();
    liveTimer = setInterval(live, 1000);
    $('#ac-finish').addEventListener('click', () => {
      finishing = null;
      renderAutoCode({ html: t('Tout est prêt. Quand Roblox demandera le code dans RoNote, tape ton mot de passe RoNote.') });
    });
    return;
  }

  // view === 'on' : la carte (état, mot de passe, résultat), puis les réglages, puis Retirer à part.
  box.innerHTML = `<div class="ac-card">
      <div class="ac-on"><span class="ac-badge">${ic('check')}</span><div><b>${t('Activé pour @{n}', { n: login })}</b>
        <small>${t('Quand Roblox demande le code dans RoNote, tape ton mot de passe RoNote au lieu de sortir ton téléphone.')}</small></div>
        <span class="ac-where">${ic(v.synced ? 'refresh' : 'lock')}${v.synced ? t('Sur tous mes PC') : t('Ce PC seulement')}</span></div>
      <div class="ac-unlock">
        <label for="ac-test-pw">${t('Mot de passe RoNote')}</label>
        <div class="ac-unlock-row">
          ${pwField(`<input type="password" id="ac-test-pw" autocomplete="off" spellcheck="false" placeholder="${escapeHtml(t('Ton mot de passe RoNote'))}">`)}
          <button class="btn" type="button" id="ac-test">${t('Tester')}</button>
          <button class="btn" type="button" id="ac-phone-btn">${t('Sur mon téléphone')}</button></div>
        <small class="ac-hint">${t('« Tester » affiche le code du moment, à comparer avec ton téléphone ; « Sur mon téléphone » réaffiche le QR code.')}</small>
        ${out}<div id="ac-phone"></div>
      </div>
      ${canKeepOpen() ? `<label class="row switch ac-keep"><input type="checkbox" id="ac-auto">
          <span><b>${t('Remplir le code tout seul')}</b>
          <small>${t('Tape ton mot de passe une fois : ensuite, RoNote remplit le code tout seul, dans RoNote et sur roblox.com. Pendant ce temps, la clé reste dans la mémoire du navigateur, jamais sur le disque.')}</small></span></label>
        <div class="ac-keep-for" id="ac-keep-for" hidden><span>${t('Après ton mot de passe, pendant')}</span>
          <select id="ac-keep">
            <option value="session">${t('Jusqu’à la fermeture du navigateur')}</option>
            <option value="8h">${t('8 heures')}</option>
            <option value="1h">${t('1 heure')}</option></select></div>
        <div class="ac-open" id="ac-open" hidden></div>` : ''}</div>
    ${syncRow(v.synced)}
    <div class="row ac-danger"><span><b>${t('Retirer')}</b>
        <small>${t('Efface la clé de ce PC et de la synchro : RoNote redemandera le code de ton téléphone.')}</small></span>
      <button class="btn danger" type="button" id="ac-drop">${t('Retirer')}</button></div>`;
  const say = (html, err = false) => { const m = $('#ac-msg'); if (m) { m.innerHTML = html; m.classList.toggle('err', err); } };
  const failed = () => say(t('Enregistrement impossible : réessaie.'), true);
  const unlock = async (btn) => {
    const pw = $('#ac-test-pw');
    btn.disabled = true;
    const secret = await secretFromPassword(id, pw.value).catch(() => null);
    btn.disabled = false;
    pw.value = '';
    if (!secret) say(t('Mot de passe incorrect.'), true);
    else { await keepOpen(id, secret); paintOpen(); }
    return secret;
  };
  $('#ac-test').addEventListener('click', async (e) => {
    const secret = await unlock(e.currentTarget);
    if (!secret) return;
    hidePhone();
    const code = await totp(secret);
    say(`<span class="ac-live"><b class="code">${fmtCode(code)}</b><small>${t('encore {s} s', { s: secondsLeft() })} · ${t('le même que sur ton téléphone ?')}</small>${copyBtn(code)}</span>`);
  });
  $('#ac-phone-btn').addEventListener('click', async (e) => {
    const secret = await unlock(e.currentTarget);
    if (!secret) return;
    say('');
    showPhone(secret, loginRaw);
  });
  $('#ac-test-pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#ac-test').click(); });
  if ($('#ac-auto')) {
    // L'interrupteur = « off » ou une durée ; la durée choisie revient quand on le rallume.
    const show = (v) => {
      const on = v !== 'off';
      $('#ac-auto').checked = on;
      $('#ac-keep-for').hidden = !on;
      $('#ac-open').hidden = !on;
      if (on) $('#ac-keep').value = v;
    };
    keepChoice().then(show);
    $('#ac-auto').addEventListener('change', async (e) => {
      const v = e.target.checked ? $('#ac-keep').value || 'session' : 'off';
      await setKeepChoice(v); show(v); paintOpen();
    });
    $('#ac-keep').addEventListener('change', async (e) => { await setKeepChoice(e.target.value); paintOpen(); });
    paintOpen();
  }
  // Retirer en deux clics : refaire la clé oblige à repasser par les réglages de Roblox.
  $('#ac-drop').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    if (!b.dataset.sure) {
      b.dataset.sure = '1'; b.textContent = t('Sûr ? Clique encore');
      setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = t('Retirer'); } }, 4000);
      return;
    }
    try { await dropVault(id); } catch { return failed(); }
    renderAutoCode({ html: t('Retiré de ce PC et de la synchro : RoNote redemande le code de ton téléphone.') });
  });
  // La case déplace le même coffre chiffré, sans redemander le mot de passe.
  $('#ac-sync').addEventListener('change', async (e) => {
    const on = e.target.checked;
    e.target.disabled = true;
    let synced;
    try { synced = await saveVault(id, v.name, v.box, on); } catch { e.target.disabled = false; e.target.checked = !on; return failed(); }
    // Décocher retire la clé de la synchro : les autres PC qui n'avaient qu'elle la perdent, on le dit.
    renderAutoCode({ html: on ? where(synced) : t('Retirée de la synchro : gardée sur ce PC seulement ; tes autres PC ne l’ont plus.'), err: on && !synced });
  });
}

/**
 * Quoi de neuf : chaque version, de la plus récente à la plus ancienne. Les
 * deux premières sont dépliées, la version installée est marquée. Après une
 * mise à jour qui en saute plusieurs, toutes celles depuis l'ancienne version
 * (`updatedFrom`, posé par le worker) sont dépliées et marquées « Nouveau ».
 * Rendu une fois par langue : la liste ne change pas d'une relecture à l'autre.
 */
let updatedFrom = '';
B.storage.local.get('updatedFrom').then((r) => {
  updatedFrom = String(r?.updatedFrom || '');
  const box = $('#news');
  if (updatedFrom && box?.dataset.lang) { delete box.dataset.lang; renderNews(); }   // déjà rendue sans elle
}).catch(() => {});
function renderNews() {
  const box = $('#news');
  if (!box || box.dataset.lang === currentLang()) return;
  box.dataset.lang = currentLang();
  const pick = (s) => (currentLang() === 'fr' ? s.fr : s.en);   // l'historique n'existe qu'en FR/EN : l'allemand lit l'anglais
  const installed = B.runtime.getManifest?.().version || '';
  let keep = 8;     // 76 versions dépliables faisaient de cette section un tiers de la page
  const rels = RELEASES.map((r, n) => {
    const fresh = !!r.version && !!updatedFrom && isNewer(r.version, updatedFrom) && r.version !== installed;
    if (fresh) keep = Math.max(keep, n + 1);    // tout ce qui est arrivé depuis ta version reste visible
    const tag = !r.version ? `<span class="rel-tag dev">${t('En préparation')}</span>`
      : r.version === installed ? `<span class="rel-tag">${t('Version installée')}</span>`
        : fresh ? `<span class="rel-tag">${t('Nouveau')}</span>` : '';
    const date = r.date
      ? `<span class="rel-date">${new Date(r.date + 'T12:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })}</span>`
      : '';
    return `<details class="rel"${n < 2 || fresh ? ' open' : ''}>
      <summary>
        <span class="rel-v">${r.version ? 'v' + escapeHtml(r.version) : escapeHtml(t('Prochaine version'))}</span>
        <span class="rel-t">${escapeHtml(pick(r.title))}</span>
        ${tag}${date}
        <i class="rel-chev">${ic('chevron')}</i>
      </summary>
      <ul>${r.items.map(i => `<li>${escapeHtml(pick(i))}</li>`).join('')}</ul>
    </details>`;
  });
  const old = rels.length - keep;
  box.innerHTML = rels.slice(0, keep).join('') + (old > 0
    ? `<div class="news-old" hidden>${rels.slice(keep).join('')}</div>
      <button type="button" class="btn ghost news-more">${escapeHtml(t('Voir les {n} versions plus anciennes', { n: old }))}</button>` : '');
  box.querySelector('.news-more')?.addEventListener('click', (e) => {
    box.querySelector('.news-old').hidden = false;
    e.currentTarget.remove();
  });
}

function renderIgnored() {
  const box = $('#ignored');
  if (!settings.ignoredUsers.length) {
    box.innerHTML = `<span class="hint">${t('Aucun utilisateur ignoré.')}</span>`;
    return;
  }
  box.innerHTML = settings.ignoredUsers.map(u =>
    `<span class="chip"><a href="https://www.roblox.com/users/${Number(u.id)}/profile" target="_blank" rel="noopener">${escapeHtml(u.name || ('#' + u.id))}</a>`
    + `<button type="button" data-id="${Number(u.id)}" title="${t('Retirer')}" aria-label="${t('Retirer')}">${ic('x')}</button></span>`
  ).join('');
}

function renderDiag() {
  const conn = state?.lastError
    ? { v: t('Erreur'), cls: 'err', sub: state.lastError.message }
    : state?.lastOkAt ? { v: t('Connecté'), cls: 'ok', sub: '@' + (state.userName || '?') }
    : { v: t('En attente'), cls: 'warn', sub: t('aucune vérification réussie') };

  const tracked = Object.keys(state?.tracked || {});
  const cell = (k, v, cls = '', sub = '') =>
    `<div><div class="k">${k}</div><div class="v ${cls}">${escapeHtml(v)}</div>${sub ? `<div class="k">${escapeHtml(sub)}</div>` : ''}</div>`;

  $('#diag').innerHTML = [
    cell(t('État'), conn.v, conn.cls, conn.sub),
    cell(t('Dernière vérif.'), state?.lastOkAt ? timeAgo(state.lastOkAt) : 'N/A'),
    cell(t('Trades en attente'), String(state?.inboundCount ?? 0)),
    cell(t('Trades suivis'), String(tracked.length), tracked.length ? 'warn' : '',
      tracked.length ? '#' + tracked.slice(0, 4).join(', #') : t('aucun')),
    cell(t('IDs mémorisés'), String(Object.values(counts).reduce((a, b) => a + b, 0)), '',
      t('reçus {a} · envoyés {b} · finis {c} · inactifs {d}', {
        a: counts.inbound || 0, b: counts.outbound || 0,
        c: counts.completed || 0, d: counts.inactive || 0
      })),
    cell(t("Cotes Rolimon's"),
      state?.valueCount ? String(state.valueCount) : t(settings.useRolimons ? 'aucune' : 'désactivé'),
      settings.useRolimons && !state?.valueCount ? 'err' : (state?.valueStale ? 'warn' : ''),
      state?.valueStale ? t('table non actualisée')
        : state?.valueTs ? t('à jour {ago}', { ago: timeAgo(state.valueTs) }) : ''),
    settings.valueSource === 'routility' || settings.valueSource === 'both'
      ? cell(t('Cotes RoUtility'), state?.ruCount ? String(state.ruCount) : t('aucune'),
        state?.ruCount ? (state?.ruError ? 'warn' : '') : 'err',
        state?.ruError ? t('routility.io injoignable : {e}', { e: state.ruError }) : '') : '',
    cell(t('Dernier trade reçu'), newest.inbound ? timeAgo(newest.inbound) : 'N/A',
      belowMark.inbound ? 'warn' : '',
      belowMark.inbound ? t('{n} trade(s) plus ancien(s) que le suivi, jamais notifié(s)', { n: belowMark.inbound }) : '')
  ].join('');
}

/* ------------------------------ recherche ----------------------------- */

const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Filtre les réglages : ne restent que les lignes qui contiennent le texte
 * tapé (sans tenir compte des accents), et les sections qui en ont. Une
 * section dont le titre correspond reste entière.
 */
function runSearch() {
  const q = fold($('#search').value.trim());
  // Chaque mot tapé doit commencer un mot du réglage, et un mot court doit
  // l'être en entier : « son » trouve le son, pas « raison » ni « sont ».
  const words = q.split(/\s+/).filter(Boolean)
    .map(w => new RegExp('(?:^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (w.length <= 3 ? '(?![a-z0-9])' : '')));
  const matches = (text) => words.every(re => re.test(text));
  $('.main').classList.toggle('searching', !!q);
  let hits = 0;
  for (const sec of document.querySelectorAll('main section.card')) {
    const whole = !q || matches(fold(sec.querySelector('h2').textContent));
    let any = whole;
    for (const row of sec.querySelectorAll('.row')) {
      const hit = whole || matches(fold(row.textContent + ' ' + (row.dataset.keys || '')));
      row.classList.toggle('miss', !hit);
      if (hit) { any = true; if (q) row.closest('details.advanced')?.setAttribute('open', ''); }
    }
    sec.hidden = !any;
    if (any && q) hits++;
    const link = document.querySelector(`#nav a[href="#${sec.id}"]`);
    if (link) link.hidden = !any;
  }
  $('#no-hit').hidden = !q || hits > 0;
  // Un titre de famille du menu sans lien visible se cache avec eux.
  for (const g of document.querySelectorAll('#nav .nav-group')) {
    let n = g.nextElementSibling, any = false;
    while (n && !n.classList.contains('nav-group')) { if (n.matches('a') && !n.hidden) any = true; n = n.nextElementSibling; }
    g.hidden = !any;
  }
  // Un lien masqué sous le pointeur n'envoie pas de `pointerout` : la pastille
  // du survol resterait seule dans le vide.
  document.querySelector('#nav > .fh')?.classList.remove('on');
  placeNavInd();
  spyNav();          // la section allumée a pu disparaître du filtre
}

/* ------------------------------ sauvegarde ---------------------------- */

let savedTimer = null;
function flashSaved() {
  const el = $('#saved');
  el.classList.add('show');
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => el.classList.remove('show'), 1200);
}

async function save(patch) {
  const r = await ask({ type: 'ronote:settings', patch });
  // Sans reponse, garder les anciens reglages : les ecraser par `undefined`
  // cassait tous les rendus suivants, bien apres l'echec.
  if (!r?.settings) { showUnreachable(); return; }
  settings = r.settings;
  flashSaved();
  applyNeeds();
  renderDiag();
}

/** Un changement local : l'aperçu et les dépendances suivent tout de suite. */
function set(patch) {
  settings = { ...settings, ...patch };
  if (patch.uiTheme) document.documentElement.dataset.ui = patch.uiTheme;   // l'interface change à l'instant
  applyNeeds();
  if (Object.keys(patch).some(k => LOOK_KEYS.has(k))) renderLooks();
  return save(patch);
}

function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const today = () => new Date().toISOString().slice(0, 10);

/** Réglages remplacés d'un bloc (import, remise à zéro) : tout se redessine. */
async function replaceAll(next, keep, icon) {
  const r = await ask({ type: 'ronote:settings-replace', settings: next, keep });
  if (!r?.settings) { showUnreachable(); return false; }
  if (icon !== undefined) {
    projectedIcon = icon;
    await storeImage('projectedIcon', icon);
  }
  forgetPreview(Object.keys(previewColor));
  settings = r.settings;
  render();
  flashSaved();
  return true;
}

/**
 * Un champ fichier : `fn` reçoit le fichier choisi. Le champ est vidé aussitôt,
 * pour que choisir deux fois le même fichier relance bien l'import.
 */
function onFile(sel, fn) {
  $(sel).addEventListener('change', e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) fn(file);
  });
}

/** Les images importées (badge, fond) vivent à part des réglages : trop lourdes pour eux. */
const storeImage = (key, value) => B.storage.local.set({ [key]: value }).catch(() => {});

/** Les couleurs en cours de choix dans une roue cèdent la place aux vraies. */
const forgetPreview = (keys) => { for (const k of keys) delete previewColor[k]; };

function wire() {
  for (const k of BOOLS) $('#' + k)?.addEventListener('change', e => set({ [k]: e.target.checked }));
  for (const k of SELECTS) $('#' + k)?.addEventListener('change', e => set({ [k]: e.target.value }));
  for (const r of document.querySelectorAll('input[name="valueSource"]')) r.addEventListener('change', () => set({ valueSource: r.value }));
  // Neuronal : la permission sur neuronal.live n'est demandée qu'ici, au moment
  // d'activer (le navigateur exige que la demande parte du geste, avant tout
  // await). Refusée, l'option reste décochée ; coupée, la permission est rendue.
  // Les deux options partagent la permission : elle n'est rendue qu'une fois les deux coupées.
  for (const key of ['neuronalLookup', 'neuronalShare']) {
    $('#' + key)?.addEventListener('change', async (e) => {
      const box = e.target;
      if (box.checked) {
        const ok = await B.permissions.request({ origins: NEURONAL.origins }).catch(() => false);
        if (!ok) { box.checked = false; return; }
      } else if (!$('#neuronalLookup').checked && !$('#neuronalShare').checked) {
        B.permissions.remove({ origins: NEURONAL.origins }).catch(() => {});
      }
      set(key === 'neuronalShare' ? { neuronalShare: box.checked, neuronalAsked: true } : { [key]: box.checked });
    });
  }
  for (const k of NUM_SELECTS) $('#' + k)?.addEventListener('change', e => set({ [k]: Number(e.target.value) }));
  for (const [k, [min, max, dec]] of Object.entries(NUMS)) {
    $('#' + k)?.addEventListener('change', e => {
      const raw = Number(String(e.target.value).replace(',', '.'));
      const fallback = settings[k] ?? DEFAULTS[k];
      const f = 10 ** dec;
      const v = Number.isFinite(raw) && e.target.value !== '' ? Math.min(max, Math.max(min, Math.round(raw * f) / f)) : fallback;
      e.target.value = v;
      set({ [k]: v });
    });
  }
  for (const k of OUTCOME_KEYS) {
    $('#no-' + k)?.addEventListener('change', e => save({ notifyOutbound: { [k]: e.target.checked } }));
  }

  // --- apparence ---------------------------------------------------------
  wireSwatches($('#proj-swatches'), renderProjected);
  wireSwatches($('#gain-swatches'), renderBanner);
  wireSwatches($('#loss-swatches'), renderBanner);
  wireSwatches($('#list-gain-swatches'), renderListLook);
  wireSwatches($('#list-loss-swatches'), renderListLook);
  $('#listColors').addEventListener('change', e => {
    // Des couleurs propres partent de celles du bandeau : rien ne saute à l'œil.
    const b = globalThis.RoNoteBanner?.normalize(settings);
    const patch = e.target.value === 'own'
      ? { listGain: b?.gain || '#22e57a', listLoss: b?.loss || '#ff4d5e' }
      : { listGain: '', listLoss: '' };
    forgetPreview(['listGain', 'listLoss']);
    set(patch);
    renderListLook();
  });
  const resetter = (id, patch) => $(id).addEventListener('click', () => {
    forgetPreview(Object.keys(patch));
    set(patch);
    renderLooks();
  });
  const defaultsOf = (keys) => Object.fromEntries(keys.map(k => [k, DEFAULTS[k]]));
  resetter('#banner-reset', defaultsOf(['bannerGain', 'bannerLoss', 'bannerStyle', 'bannerSize', 'bannerShow', 'bannerFormat', 'bannerPct']));
  resetter('#list-reset', defaultsOf(['listShow', 'listFormat', 'listStyle', 'listSize', 'listLabels', 'listGain', 'listLoss']));
  resetter('#bg-reset', defaultsOf(['pageBgDim', 'pageBgBlur']));
  resetter('#proj-reset', defaultsOf(['projectedColor', 'projectedSize', 'projectedShape', 'projectedCorner']));

  for (const id of ['proof-file', 'proj-file', 'bg-file', 'theme-file', 'settings-file', 'snd-file']) {
    $(`label[for="${id}"]`).addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#' + id).click(); }
    });
  }
  // Badge et fond : même import, chacun sa conversion et son aperçu.
  const importImage = (input, msg, convert, apply) => onFile(input, async file => {
    try {
      message(msg, t("Préparation de l'image…"));
      apply(await convert(file));
      message(msg, t('Image appliquée aux onglets Roblox ouverts.'));
      flashSaved();
    } catch (err) {
      message(msg, err?.message || t('Image illisible.'), true);
    }
  });
  importImage('#demand-file', '#demand-msg', toProjectedIcon, (icon) => {
    demandIconImage = icon;
    storeImage('demandIconImage', icon);
    renderDemandIcon();
  });
  // L'image du mode proof : importée, elle devient le masque choisi.
  importImage('#proof-file', '#proof-msg', toPageBg, (image) => {
    proofImage = image;
    storeImage('proofImage', image);
    if (settings.proofMask !== 'image') set({ proofMask: 'image' });
    renderProof();
  });
  importImage('#proj-file', '#proj-msg', toProjectedIcon, (icon) => {
    projectedIcon = icon;
    storeImage('projectedIcon', icon);
    renderProjected();
  });
  importImage('#bg-file', '#bg-msg', toPageBg, (image) => {
    pageBgImage = image;
    storeImage('pageBgImage', image);
    renderBg();
  });
  $('#themes').addEventListener('click', e => {
    const b = e.target.closest('button[data-theme]');
    if (b) applyTheme(b.dataset.theme);
  });
  $('#theme-export').addEventListener('click', async () => {
    const got = await B.storage.local.get(['pageBgImage', 'projectedIcon']).catch(() => ({}));
    const file = {
      app: 'RoNote', kind: 'ronote-theme', name: matchTheme(settings)?.name || t('Mon thème'),
      exportedAt: new Date().toISOString(),
      settings: Object.fromEntries(THEME_KEYS.map(k => [k, settings[k] ?? DEFAULTS[k]])),
      pageBgImage: got?.pageBgImage || '',
      projectedIcon: got?.projectedIcon || ''
    };
    download(`ronote-theme-${today()}.json`, new Blob([JSON.stringify(file)], { type: 'application/json' }));
    message('#theme-msg', t('Thème exporté : envoie le fichier à qui tu veux.'));
  });
  onFile('#theme-file', async file => {
    let theme = null;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('size');
      theme = themeFromFile(JSON.parse(await file.text()));
    } catch { theme = null; }
    if (!theme) { message('#theme-msg', t("Ce fichier n'est pas un thème RoNote."), true); return; }
    forgetPreview(THEME_KEYS);
    if (theme.pageBgImage !== undefined) { pageBgImage = theme.pageBgImage; await storeImage('pageBgImage', pageBgImage); }
    if (theme.projectedIcon !== undefined) { projectedIcon = theme.projectedIcon; await storeImage('projectedIcon', projectedIcon); }
    await set(theme.settings);
    renderLooks();
    message('#theme-msg', theme.name ? t('Thème « {name} » importé.', { name: theme.name }) : t('Thème importé.'));
    flashSaved();
  });
  $('#bg-clear').addEventListener('click', async () => {
    pageBgImage = '';
    await storeImage('pageBgImage', '');
    renderBg();
    message('#bg-msg', t('Fond de Roblox rétabli.'));
    flashSaved();
  });
  // Partager un proof (Elite) : la capture de l'onglet sans clic préalable sur l'icône. Chrome ne la
  // permet qu'avec activeTab ou <all_urls> : cette permission facultative, demandée ici, une fois.
  const CAPTURE = { origins: ['<all_urls>'] };
  const paintCapture = async () => {
    const ok = await Promise.resolve(B.permissions?.contains?.(CAPTURE)).catch(() => false) || false;
    $('#proof-capture').disabled = ok;
    $('#proof-capture').lastChild.textContent = t(ok ? 'Captures autorisées' : 'Autoriser les captures');
  };
  paintCapture();
  $('#proof-capture').addEventListener('click', async () => {
    const ok = await B.permissions.request(CAPTURE).catch(() => false);
    message('#proof-msg', t(ok ? 'Captures autorisées : le panneau proof envoie maintenant sans rien demander.'
      : 'Permission refusée : le panneau proposera le partage d’onglet de Chrome.'), !ok);
    paintCapture();
  });
  $('#proof-clear').addEventListener('click', async () => {
    proofImage = '';
    await storeImage('proofImage', '');
    if (settings.proofMask === 'image') await set({ proofMask: 'dots' });
    renderProof();
    flashSaved();
  });
  $('#demand-clear').addEventListener('click', async () => {
    demandIconImage = '';
    await storeImage('demandIconImage', '');
    renderDemandIcon();
    flashSaved();
  });
  $('#proj-clear').addEventListener('click', async () => {
    projectedIcon = '';
    // Une valeur vide plutot qu'un remove : les onglets Roblox recoivent le
    // meme evenement de changement, et le triangle revient aussitot.
    await storeImage('projectedIcon', '');
    renderProjected();
    message('#proj-msg', t('Retour au triangle.'));
    flashSaved();
  });

  // --- son ---------------------------------------------------------------
  onFile('#snd-file', async file => {
    if (customSounds.length >= SND_MAX_COUNT) { message('#snd-msg', t('{n} sons au maximum : supprimes-en un d\'abord.', { n: SND_MAX_COUNT }), true); return; }
    try {
      const snd = await toCustomSound(file);
      customSounds = [...customSounds, snd];
      await B.storage.local.set({ customSounds });
      fillSounds();
      message('#snd-msg', t('« {name} » ajouté : choisis-le dans une des listes ci-dessus.', { name: snd.name }));
      flashSaved();
    } catch (err) {
      message('#snd-msg', err?.message || t('Ce fichier audio est illisible.'), true);
    }
  });
  $('#custom-sounds').addEventListener('click', async e => {
    const play = e.target.closest('[data-snd-play]');
    if (play) { send({ type: 'ronote:play', sound: 'custom:' + play.dataset.sndPlay }).catch(() => {}); return; }
    const del = e.target.closest('[data-snd-del]');
    if (!del) return;
    const id = del.dataset.sndDel;
    customSounds = customSounds.filter(s => s.id !== id);
    await B.storage.local.set({ customSounds });
    // Un événement qui jouait ce son revient à son son d'origine.
    const back = {};
    for (const k of SOUND_KEYS) if (settings.sounds?.[k] === 'custom:' + id) back[k] = DEFAULTS.sounds[k];
    if (Object.keys(back).length) await save({ sounds: back });
    fillSounds();
    message('#snd-msg', t('Son supprimé.'));
  });
  for (const k of SOUND_KEYS) {
    $('#snd-' + k).addEventListener('change', e => save({ sounds: { [k]: e.target.value } }));
  }
  // Ecouter une sonnerie avant de la choisir : le service worker la joue par
  // le meme chemin qu'une vraie alerte, ce qui teste aussi ce chemin.
  document.querySelectorAll('button[data-play]').forEach(b => b.addEventListener('click', async () => {
    const sound = $('#snd-' + b.dataset.play).value;
    b.classList.add('busy');
    const r = await send({ type: 'ronote:play', sound }).catch(() => null);
    b.classList.remove('busy');
    b.title = r?.ok ? t('Écouter') : t('Aucun son n\'est parti : vérifie le volume et que le navigateur n\'est pas coupé.');
  }));
  // Les cinq notes de la qualite d'un trade, a ecouter une a une.
  document.querySelectorAll('button[data-grade]').forEach(b => b.addEventListener('click', async () => {
    b.classList.add('busy');
    await send({ type: 'ronote:play', sound: 'grade-' + b.dataset.grade }).catch(() => null);
    b.classList.remove('busy');
  }));
  $('#volume').addEventListener('input', e => showVolume(e.target.value));
  $('#volume').addEventListener('change', e => save({ volume: Number(e.target.value) }));

  // --- heures silencieuses ----------------------------------------------
  const qh = () => {
    const quietHours = {
      enabled: $('#qh-enabled').checked,
      start: $('#qh-start').value || '23:00',
      end: $('#qh-end').value || '08:00',
      stillNotify: $('#qh-still').checked
    };
    settings = { ...settings, quietHours };
    applyNeeds();
    save({ quietHours });
  };
  ['#qh-enabled', '#qh-start', '#qh-end', '#qh-still'].forEach(s => $(s).addEventListener('change', qh));

  $('#btn-test').addEventListener('click', () => send({ type: 'ronote:test' }));

  // --- utilisateurs ignorés ---------------------------------------------
  const mute = async () => {
    const input = $('#mute-name');
    const query = input.value.trim();
    if (!query) { input.focus(); return; }
    const btn = $('#btn-mute');
    btn.disabled = true;
    message('#mute-msg', t('Recherche…'));
    const r = await ask({ type: 'ronote:mute', query });
    btn.disabled = false;
    if (r?.settings) {
      settings = r.settings;
      renderIgnored();
      input.value = '';
      message('#mute-msg', '');
      flashSaved();
    } else if (r?.error === 'unknown' || r?.error === 'identifiant invalide') {
      message('#mute-msg', t('Aucun joueur Roblox ne porte ce nom.'), true);
    } else {
      message('#mute-msg', t('Roblox ne répond pas, réessaie dans un instant.'), true);
    }
  };
  $('#btn-mute').addEventListener('click', mute);
  $('#mute-name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); mute(); } });
  $('#ignored').addEventListener('click', async e => {
    const b = e.target.closest('button[data-id]');
    if (!b) return;
    const r = await ask({ type: 'ronote:unmute', userId: Number(b.dataset.id) });
    if (!r?.settings) { showUnreachable(); return; }
    settings = r.settings;
    renderIgnored();
    flashSaved();
  });

  // --- sauvegarde des réglages ------------------------------------------
  $('#btn-settings-export').addEventListener('click', async () => {
    const got = await B.storage.local.get('projectedIcon').catch(() => ({}));
    const file = {
      app: 'RoNote',
      version: B.runtime.getManifest?.().version || '',
      exportedAt: new Date().toISOString(),
      settings,
      ...(validIcon(got?.projectedIcon) ? { projectedIcon: got.projectedIcon } : {})
    };
    download(`ronote-reglages-${today()}.json`, new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
    message('#backup-msg', t('Réglages exportés.'));
  });
  onFile('#settings-file', async file => {
    const bad = () => message('#backup-msg', t("Ce fichier n'est pas un export de réglages RoNote."), true);
    let data;
    try {
      if (file.size > 3 * 1024 * 1024) throw new Error('size');
      data = JSON.parse(await file.text());
    } catch { bad(); return; }
    const next = data?.settings && typeof data.settings === 'object' ? data.settings : data;
    if (!next || typeof next !== 'object' || Array.isArray(next)) { bad(); return; }
    if (!confirm(t('Remplacer tous tes réglages par ceux de ce fichier ?'))) return;
    // Un fichier sans liste d'ignorés ne vide pas la tienne.
    const keep = Array.isArray(next.ignoredUsers) ? [] : ['ignoredUsers'];
    const icon = 'projectedIcon' in data ? (validIcon(data.projectedIcon) ? data.projectedIcon : '') : undefined;
    if (await replaceAll(next, keep, icon)) message('#backup-msg', t('Réglages importés.'));
  });
  $('#btn-settings-reset').addEventListener('click', async () => {
    if (!confirm(t("Remettre tous les réglages par défaut ?\n\nLa langue et les utilisateurs ignorés sont gardés. Les images importées (badge, fond) sont retirées."))) return;
    if (await replaceAll({}, ['lang', 'ignoredUsers'], '')) {
      pageBgImage = '';
      await storeImage('pageBgImage', '');
      renderBg();
      message('#backup-msg', t('Réglages remis par défaut.'));
    }
  });

  // --- données ------------------------------------------------------------
  $('#btn-reset').addEventListener('click', async (e) => {
    if (!confirm(t("Réinitialiser le suivi ?\n\nLes trades actuellement présents seront enregistrés comme « déjà vus » et ne déclencheront aucune notification. Les trades épinglés seront désépinglés."))) return;
    e.target.textContent = '…';
    // Worker injoignable : le bouton ne reste pas sur « … », la page le dit.
    const r = await ask({ type: 'ronote:reset-dedup' });
    if (r) await load(); else showUnreachable();
    e.target.textContent = t('Réinitialiser');
  });

  // Chrome rend { status, version } ; Firefox [status, details]. Une version trouvée s'installe au rechargement.
  $('#btn-update').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const r = await Promise.resolve(B.runtime.requestUpdateCheck?.()).catch(() => null);
    const [status, info] = Array.isArray(r) ? r : [r?.status, r?.details || r];
    btn.disabled = false;
    if (status === 'update_available') {
      btn.textContent = t('Version {v} trouvée : installation…', { v: info?.version || '' });
      setTimeout(() => B.runtime.reload(), 1500);
    } else {
      btn.textContent = t(status === 'no_update' ? 'RoNote est à jour' : status === 'throttled' ? 'Trop de demandes, réessaie plus tard' : 'Vérification impossible ici');
    }
  });

  $('#btn-clear').addEventListener('click', async () => {
    if (!confirm(t('Vider le journal ?'))) return;
    await send({ type: 'ronote:history-clear' });
    flashSaved();
  });

  $('#btn-export').addEventListener('click', async () => {
    const history = (await ask({ type: 'ronote:history' }))?.history;
    if (!history) { showUnreachable(); return; }
    const rows = [['date', 'type', 'tradeId', 'statut', 'partenaire', 'partenaireId',
      'valeur_donnee', 'valeur_recue', 'ecart_pct', 'objets_sans_cote', 'reponse_au_trade', 'notifie', 'filtre',
      'objet', 'cote_avant', 'cote_apres', 'quantite', 'impact']];
    for (const h of history) {
      rows.push([new Date(h.at).toISOString(), h.kind, h.tradeId ?? '', h.status ?? '', h.partner ?? '', h.partnerId ?? '',
        h.give ?? '', h.get ?? '', h.pct == null ? '' : h.pct.toFixed(2), h.unknown ?? '', h.counterTo ?? '',
        h.notified ? 'oui' : 'non', h.skipped ?? '',
        h.name ?? '', h.from ?? '', h.to ?? '', h.count ?? '', h.delta ?? '']);
    }
    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    download(`ronote-journal-${today()}.csv`, new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  });

  // --- dépannage ----------------------------------------------------------
  $('#btn-diag').addEventListener('click', async (e) => {
    const id = ($('#diag-id').value || '').replace(/[^0-9]/g, '');
    if (!id) { $('#diag-id').focus(); return; }
    const out = $('#diag-out');
    e.target.textContent = '…';
    out.hidden = false;
    out.textContent = t('Test en cours…');
    const r = await send({ type: 'ronote:diagnose', tradeId: id });
    out.textContent = `Trade #${id}\n\n` + (r?.report || [])
      .map(l => Object.entries(l).map(([k, v]) => `  ${k}: ${v}`).join('\n'))
      .join('\n\n');
    e.target.textContent = t('Diagnostiquer');
    $('#btn-diag-copy').hidden = false;
  });

  $('#btn-diag-copy').addEventListener('click', async (e) => {
    await navigator.clipboard.writeText($('#diag-out').textContent);
    e.target.innerHTML = ic('check') + ' ' + escapeHtml(t('Copié'));
    setTimeout(() => { e.target.textContent = t('Copier'); }, 1500);
  });

  $('#btn-page-diag').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const { pageDiag } = await B.storage.local.get('pageDiag').catch(() => ({}));
    if (!pageDiag) { btn.textContent = t('Ouvre d\'abord un trade à créer'); return; }
    const text = 'RoNote page diagnostic\n' + JSON.stringify({ ...pageDiag, skeleton: undefined }, null, 1) + '\n\n' + pageDiag.skeleton;
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = t('Copié !');
    } catch {
      btn.textContent = t('Copie refusée');
    }
    setTimeout(() => { btn.textContent = t('Copier'); }, 2500);
  });

  // --- recherche ----------------------------------------------------------
  $('#search').addEventListener('input', runSearch);
  $('#search').addEventListener('keydown', e => { if (e.key === 'Escape') { e.target.value = ''; runSearch(); } });
  // Ctrl+F reste celui du navigateur ; « / » va droit à la recherche.
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !e.target.matches?.('input, select, textarea')) { e.preventDefault(); $('#search').focus(); }
  });
}

/* -------------------------------- menu -------------------------------- */

/**
 * Le menu suit la lecture : la section à l'écran est surlignée. Les cartes
 * arrivent en cascade au chargement, pas à chaque relecture des réglages.
 */
function wireNav() {
  const links = [...document.querySelectorAll('#nav a')];
  const sections = [...document.querySelectorAll('main section[id]')];
  sections.forEach((s, i) => s.style.setProperty('--i', i));
  links[0]?.classList.add('on');   // en haut de page, avant tout défilement
  setNavOn = (href) => { links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === href)); placeNavInd(); };
  // La section lue : la dernière dont le haut a passé la ligne de lecture (sous la barre collante en fenêtre
  // étroite) ; tout en bas de la page, la dernière visible, sinon une courte section finale ne s'allumerait jamais.
  spyNav = () => {
    if (navLock) return;
    const shown = sections.filter(s => !s.hidden);
    const line = (narrow.matches ? $('.side').getBoundingClientRect().bottom : 0) + 110;
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    let cur = shown[0];
    for (const s of shown) {
      const top = s.getBoundingClientRect().top;
      if (top <= line || (atEnd && top < innerHeight - 80)) cur = s;
    }
    if (cur) setNavOn('#' + cur.id);
  };
  let raf = 0;
  addEventListener('scroll', () => { if (!navLock && !raf) raf = requestAnimationFrame(() => { raf = 0; spyNav(); }); }, { passive: true });
  // Le défilement lancé par un clic est fini (ou repris en main) : la section choisie reste allumée
  // jusqu'au prochain défilement de l'utilisateur.
  const unlock = () => { navLock = false; clearTimeout(lockTimer); };
  addEventListener('scrollend', unlock);
  for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, unlock, { passive: true });
  $('#nav').addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    goToSection(a.getAttribute('href'));
  });
  // La pastille de la section lue glisse d'un lien à l'autre, et le survol a
  // la sienne, plus discrète (common/fluid.js).
  $('#nav').insertAdjacentHTML('afterbegin', '<span class="nav-ind" aria-hidden="true"></span>');
  fluidHover($('#nav'), 'a');
  addEventListener('resize', placeNavInd);
  document.fonts?.ready?.then(placeNavInd);
  placeNavInd();
  // La version vient du manifeste : le pied de page ne peut plus prendre de retard.
  $('#version').textContent = 'RoNote v' + (B.runtime.getManifest?.().version || '');
}

let navLock = false, lockTimer = 0, setNavOn = () => {}, spyNav = () => {};
const narrow = matchMedia('(max-width: 900px)');

/**
 * Va à une section (ou à un sous-titre, `#s-quiet`) : son lien s'allume tout de suite et le reste pendant le
 * défilement, au lieu que la pastille glisse sur chaque section traversée. L'adresse suit sans ajouter
 * d'entrée à l'historique.
 */
function goToSection(hash, smooth = true) {
  const el = document.getElementById(decodeURIComponent(String(hash).slice(1)));
  const sec = el?.closest('section[id]');
  if (!sec || sec.hidden) return;
  setNavOn('#' + sec.id);
  navLock = true;
  clearTimeout(lockTimer);
  lockTimer = setTimeout(() => { navLock = false; }, 2500);   // filet : pas de `scrollend` si rien n'a défilé
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: smooth && !still ? 'smooth' : 'instant', block: 'start' });
  history.replaceState(null, '', hash);
  // Le clavier repart de là (Tab), comme avec un lien d'ancre natif.
  el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}

/** Pose la pastille sur le lien actif. Première pose sans glissade. */
function placeNavInd() {
  const ind = document.querySelector('.nav-ind');
  const on = document.querySelector('#nav a.on:not([hidden])');
  if (!ind) return;
  ind.classList.toggle('gone', !on);
  if (!on) return;
  ind.style.width = on.offsetWidth + 'px';
  ind.style.height = on.offsetHeight + 'px';
  ind.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
  if (!ind.classList.contains('ready')) requestAnimationFrame(() => ind.classList.add('ready'));
  // Fenêtre étroite : le menu est une ligne qui défile ; le lien allumé reste en vue.
  if (narrow.matches) $('#nav').scrollTo({ left: on.offsetLeft - ($('#nav').clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
}

let hashDone = false;

async function load() {
  const r = await ask({ type: 'ronote:get' });
  if (!r?.settings) { showUnreachable(); return; }
  settings = r.settings;
  state = r.state;
  counts = r.counts || {};
  newest = r.newest || {};
  belowMark = r.belowMark || {};
  render();
  repaintPremium();                 // ses textes suivent la langue qui vient d'être appliquée
  // Le bandeau « nouveautés » du popup ouvre la page sur #s-news : la liste
  // n'existe qu'une fois rendue, le défilement natif est donc passé trop tôt.
  if (!hashDone && location.hash) {
    hashDone = true;
    requestAnimationFrame(() => goToSection(location.hash, false));
  }
}

fillIcons(document);
fillSounds();
if (globalThis.RoNoteMarks) document.head.append(Object.assign(document.createElement('style'), { textContent: globalThis.RoNoteMarks.INLINE_CSS }));
wire();
wireNav();
mountPremium($('#premium'));
load();

/**
 * La page se met a jour quand le stockage change, pas a intervalle fixe : la
 * relecture periodique reveillait le service worker tant que l'onglet restait
 * ouvert. Les ecritures d'un passage arrivent en rafale, on les regroupe.
 */
onStoredChange(['settings', 'state', 'streams'], 300, () => load());
onStoredChange(['neuronalShare'], 300, () => showShareState());

/** Sous l'option de contribution : le dernier envoi au réseau, ou pourquoi il n'a pas abouti. */
async function showShareState() {
  const el = $('#nwShareState');
  if (!el) return;
  const { neuronalShare: m } = await B.storage.local.get('neuronalShare').catch(() => ({}));
  const last = m?.last;
  el.hidden = !settings?.neuronalShare || !last;
  if (el.hidden) return;
  const ago = timeAgo(last.at);
  el.textContent = last.ok
    ? t('Dernier contact {ago} · {n} trades partagés', { ago, n: last.total || 0 })
    : last.why === 'unavailable' ? t("Neuronal n'accepte pas encore les contributions : nouvel essai dans quelques heures.")
    : t('Envoi en échec {ago}, nouvel essai bientôt.', { ago });
}
/** Une clé du stockage lue une fois, puis suivie : `apply` reçoit sa valeur à chaque changement. */
function follow(key, apply) {
  B.storage.local.get(key).then(got => apply(got?.[key])).catch(() => {});
  onStoredChange([key], 100, (v) => apply(v[key]));
}
follow('projectedIcon', (v) => { projectedIcon = v || ''; if (settings) renderProjected(); });
follow('demandIconImage', (v) => { demandIconImage = v || ''; if (settings) renderDemandIcon(); });
follow('proofImage', (v) => { proofImage = v || ''; if (settings) renderProof(); });
follow('pageBgImage', (v) => { pageBgImage = v || ''; if (settings) renderBg(); });
follow('customSounds', (v) => { customSounds = Array.isArray(v) ? v : []; fillSounds(); });
const setLuckyCat = (v) => { luckyCat = v?.uaid ? v : null; if (settings) renderMarks(); };
follow('luckyCat', setLuckyCat);
send({ type: 'ronote:lucky-cat' }).then(r => { if (r?.luckyCat) setLuckyCat(r.luckyCat); }).catch(() => {});
// Les « il y a 3 min » du diagnostic avancent sans rien relire.
setInterval(() => { if (!document.hidden && state) renderDiag(); }, 30000);
