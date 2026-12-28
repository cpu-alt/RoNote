/**
 * ==========================================================================
 *  L'ARRIÈRE-PLAN (réglages › Apparence, à droite des thèmes)
 * --------------------------------------------------------------------------
 *  Une image derrière RoNote et derrière roblox.com, avec n'importe quel
 *  thème : une de la galerie (assets/fonds, dessinées par tools/fonds), une
 *  des tiennes, ou une couleur. L'aperçu se tire pour cadrer ; la page
 *  derrière suit en direct.
 *
 *  `pageBgImage` porte l'image en place (data: URL), d'où qu'elle vienne : les
 *  pages n'ont qu'une chose à lire. `bgLibrary` garde les tiennes, pour les
 *  retrouver après en avoir essayé une autre. Les réglages `pageBg…` disent
 *  comment la poser ; le dessin du calque est dans common/skin.js (`photo`).
 * ==========================================================================
 */
import { DEFAULTS } from '../common/defaults.js';
import { ic } from '../common/icons.js';
import { t } from '../common/i18n.js';
import { escapeHtml } from '../common/utils.js';

/** La galerie : fichier, nom, et le voile qui lui va. */
export const FONDS = [['neon', 'Néon', 35], ['nuit', 'Nuit', 30], ['aurore', 'Aurore', 30], ['braise', 'Braise', 35], ['prune', 'Prune', 35],
  ['graphite', 'Graphite', 20], ['bonbon', 'Bonbon', 45], ['ciel', 'Ciel', 45]];
const SLIDERS = [['pageBgDim', 'Voile', 0, 90, '%'], ['pageBgBlur', 'Flou', 0, 24, ' px'], ['pageBgSat', 'Couleurs', 0, 200, '%'], ['pageBgZoom', 'Zoom', 100, 300, '%']];
export const FOND_KEYS = [...SLIDERS.map(s => s[0]), 'pageBgX', 'pageBgY'];
const KEEP = 8;                                                   // images gardées ; la plus ancienne laisse sa place
const CENTER = { pageBgX: 50, pageBgY: 50, pageBgZoom: 100 };
const picture = (v) => typeof v === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,/.test(v);

/** La bibliothèque avec `image` en tête, sans double, sans dépasser `KEEP`. */
export const shelve = (list, image) => [image, ...(Array.isArray(list) ? list : []).filter(v => picture(v) && v !== image)].slice(0, KEEP);

/**
 * `now()` : { settings, image } en place. `set(patch)` : enregistre des réglages. `hang(image)` : pose une image ('' : aucune).
 * `convert(file)` : un fichier en data: URL. Rend `paint()`, à rappeler quand quelque chose a changé.
 */
export function mountFond({ now, set, hang, convert, say, store }) {
  const $ = (s) => document.querySelector(s), stage = $('#bg-preview'), lib = $('#bg-lib'), tune = $('#bg-tune');
  let mine = [], shown = null, draft = {}, later = 0;

  tune.innerHTML = SLIDERS.map(([k, label, min, max]) => `<label class="bg-slide"><span>${escapeHtml(t(label))}</span><input type="range" id="${k}" min="${min}" max="${max}"><output></output></label>`).join('');
  stage.innerHTML = `<i class="bg-pic"></i><span class="bg-mock" aria-hidden="true"><i></i><span><i></i><i></i></span></span><span class="bg-hint">${ic('upload')}<span>${escapeHtml(t('Dépose une image ici'))}</span></span>`;
  const pic = stage.querySelector('.bg-pic');

  const look = () => ({ ...now().settings, ...draft });
  const value = (k) => Number(look()[k] ?? DEFAULTS[k]) || 0;

  /** Pendant un geste : tout suit à l'écran, l'enregistrement attend qu'il ralentisse. */
  function live(patch) {
    Object.assign(draft, patch); show();
    clearTimeout(later); later = setTimeout(keep, 250);
  }
  function keep() { clearTimeout(later); const patch = draft; draft = {}; if (Object.keys(patch).length) set(patch); }

  function show() {
    const { image } = now(), s = look();
    // L'aperçu est une petite fenêtre : son flou aussi.
    pic.style.cssText = image ? globalThis.rnBackdrop.photo(image, { ...s, pageBgBlur: value('pageBgBlur') * stage.clientWidth / 1400 }, 'var(--bg)', false) : '';
    stage.classList.toggle('has', !!image);
    globalThis.rnFond?.(image, s);
    for (const [k, , min, max, unit] of SLIDERS) {
      const input = $('#' + k), v = value(k);
      input.value = v; input.disabled = !image;
      input.style.setProperty('--v', `${(v - min) / (max - min) * 100}%`);
      input.nextElementSibling.textContent = `${v}${unit}`;
    }
  }

  function paint() {
    const { image, settings } = now(), name = image ? settings.pageBgName || '' : 'theme', own = picture(image) && !name && !mine.includes(image) ? [image, ...mine] : mine;
    const key = JSON.stringify([name, own.map(v => v.length), own.indexOf(image)]);
    if (key !== shown) {
      shown = key;
      const tile = (id, label, face, on, more = '') => `<span class="bg-tile">${`<button type="button" data-fond="${id}" aria-pressed="${on}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" style="${face}">${id === 'theme' ? ic('palette') : ''}${on ? `<b>${ic('check')}</b>` : ''}</button>`}${more}</span>`;
      lib.innerHTML = tile('theme', t('Celui du thème'), '', name === 'theme')
        + FONDS.map(([id, label]) => tile(id, t(label), `background-image:url(../assets/fonds/${id}.webp)`, name === id)).join('')
        + own.map((v, i) => tile(`mine-${i}`, t('Mon image {n}', { n: i + 1 }), '', !name && v === image, `<button type="button" class="bg-del" data-del="${i}" aria-label="${escapeHtml(t("Retirer l'image"))}">${ic('x')}</button>`)).join('')
        + `<span class="bg-tile"><label class="bg-color${name.startsWith('#') ? ' on' : ''}" title="${escapeHtml(t('Une couleur'))}"><input type="color" id="bg-color" aria-label="${escapeHtml(t('Une couleur'))}" value="${/^#[\da-f]{6}$/i.test(name) ? name : '#1d2433'}"></label></span>`
        + `<span class="bg-tile"><label class="bg-add" for="bg-file" tabindex="0" title="${escapeHtml(t('Importer une image'))}">${ic('plus')}</label></span>`;
      own.forEach((v, i) => { lib.querySelector(`[data-fond="mine-${i}"]`).style.backgroundImage = `url("${v}")`; });
      lib.own = own;
    }
    show();
  }

  /** Une image prend la place ; son voile, si elle vient de la galerie, est celui qui lui va. */
  async function pick(image, name, more = {}) {
    keep();
    await hang(image);
    set({ pageBgName: name, ...CENTER, ...more });
    paint();
  }
  async function shelf(list) { mine = list; await store.set({ bgLibrary: list }).catch(() => {}); }
  async function bring(file) {
    if (!file?.type?.startsWith('image/')) return;
    try {
      say(t("Préparation de l'image…"));
      const image = await convert(file);
      await shelf(shelve(mine, image));
      await pick(image, '');
      say(t('Image posée. Fais glisser l’aperçu pour la cadrer.'));
    } catch (err) { say(err?.message || t('Image illisible.'), true); }
  }

  lib.addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]'), b = e.target.closest('[data-fond]');
    if (del) {
      const gone = lib.own[del.dataset.del];
      await shelf(mine.filter(v => v !== gone));
      if (gone === now().image) await pick('', ''); else paint();
      return;
    }
    if (!b) return;
    const id = b.dataset.fond, found = FONDS.find(f => f[0] === id);
    say('');
    if (id === 'theme') return pick('', '');
    if (id.startsWith('mine-')) return pick(lib.own[id.slice(5)], '');
    try {
      const file = await (await fetch(new URL(`../assets/fonds/${id}.webp`, import.meta.url))).blob();
      const image = await new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(new Blob([file], { type: 'image/webp' })); });
      await pick(image, id, { pageBgDim: found[2], pageBgBlur: 0, pageBgSat: 100 });
    } catch { say(t('Image illisible.'), true); }
  });
  lib.addEventListener('change', (e) => {
    if (e.target.id !== 'bg-color') return;
    const c = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }), g = c.getContext('2d');
    g.fillStyle = e.target.value; g.fillRect(0, 0, 8, 8);
    pick(c.toDataURL(), e.target.value, { pageBgDim: 0, pageBgBlur: 0, pageBgSat: 100 });
  });
  lib.addEventListener('keydown', (e) => { if (e.target.matches('.bg-add') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('#bg-file').click(); } });
  $('#bg-file').addEventListener('change', (e) => { const file = e.target.files?.[0]; e.target.value = ''; bring(file); });
  tune.addEventListener('input', (e) => live({ [e.target.id]: Number(e.target.value) }));
  tune.addEventListener('change', keep);

  // Tirer l'aperçu : l'image vient avec la main. Au clavier, les flèches.
  const cut = (v) => Math.max(0, Math.min(100, Math.round(v * 10) / 10));
  const move = (dx, dy) => live({ pageBgX: cut(value('pageBgX') - dx), pageBgY: cut(value('pageBgY') - dy) });
  stage.addEventListener('pointerdown', (e) => {
    if (!now().image || e.button) return;
    e.preventDefault(); stage.setPointerCapture(e.pointerId); stage.classList.add('grab');
    let x = e.clientX, y = e.clientY;
    const drag = (m) => { const k = 160 / (value('pageBgZoom') / 100); move((m.clientX - x) / stage.clientWidth * k, (m.clientY - y) / stage.clientHeight * k); x = m.clientX; y = m.clientY; };
    stage.addEventListener('pointermove', drag);
    stage.addEventListener('lostpointercapture', () => { stage.removeEventListener('pointermove', drag); stage.classList.remove('grab'); keep(); }, { once: true });
  });
  stage.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [4, 0], ArrowRight: [-4, 0], ArrowUp: [0, 4], ArrowDown: [0, -4] }[e.key];
    if (step && now().image) { e.preventDefault(); move(...step); }
  });
  // Déposer une image n'importe où sur la carte, ou la coller.
  const row = $('#bg-row');
  let over = 0;
  const lit = (d) => { over = Math.max(0, over + d); row.classList.toggle('drop', over > 0); };
  row.addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); lit(1); } });
  row.addEventListener('dragleave', () => lit(-1));
  row.addEventListener('dragover', (e) => { if (over) e.preventDefault(); });
  row.addEventListener('drop', (e) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); lit(-9); bring(e.dataTransfer.files[0]); });
  document.addEventListener('paste', (e) => {
    const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
    if (file && row.offsetParent) { e.preventDefault(); bring(file); }
  });

  store.get('bgLibrary').then(got => { mine = (Array.isArray(got?.bgLibrary) ? got.bgLibrary : []).filter(picture); if (now().settings) paint(); }).catch(() => {});
  return { paint, empty: () => shelf([]) };
}
