/**
 * ==========================================================================
 *  TRADE FLEX (côté roblox.com)
 * --------------------------------------------------------------------------
 *  Le bouton Flex d'un trade terminé fige le trade affiché (objets, RAP,
 *  values, Robux, vignettes) et l'envoie au Studio Flex, un onglet de
 *  l'extension (src/flex/) : la carte s'y dessine et s'y exporte, avec la
 *  galerie de fonds, vidéos comprises.
 *
 *  Refait le 7 déc. : la fenêtre dessinée dans la page ne pouvait rien
 *  charger de l'extension (politique de sécurité de Roblox), donc ni fonds
 *  vidéo, ni police, ni export animé. Ni pseudo ni serial ne part au Studio.
 *
 *  Script classique : seul point d'entrée, globalThis.RoNoteFlex.open(page, analysis).
 * ==========================================================================
 */
(() => {
  const fr = (document.documentElement.lang || navigator.language || '').startsWith('fr');
  const L = (f, e, d) => fr ? f : globalThis.RoNoteDE?.(e, d) ?? e;
  const B = globalThis.browser ?? globalThis.chrome;

  /** Tout est figé avant d'attendre les vignettes : changer de trade ne mélange jamais deux offres. */
  function snapshot(page, analysis) {
    return ['give', 'get'].map(role => {
      const side = page.sides.find(s => s.role === role);
      if (!side) throw new Error('sides');
      const index = page.sides.indexOf(side);
      return {
        role, robux: side.robux || 0,
        rap: analysis?.[role]?.rap ?? side.rapTotal,
        value: analysis?.valueAvailable ? analysis?.[role]?.value : null,
        items: (side.items || []).map((item, i) => {
          const info = analysis?.pageItems?.[index]?.[i];
          return {
            name: item.name || 'Item', serial: item.serial || 0, rap: item.rap,
            value: info?.value ?? (info?.noValue ? item.rap : null),
            projected: !!info?.projected,
            src: item.card?.querySelector('img:not([data-rn])')?.src
          };
        })
      };
    });
  }

  /** La vignette d'un objet, recopiée en PNG : le Studio n'a pas à la redemander à Roblox. */
  function thumb(src) {
    return new Promise(resolve => {
      if (!src || !/^https:\/\/[^/]*rbxcdn\.com\//i.test(src)) return resolve(null);
      const img = new Image(); img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => resolve(null), 2500);
      img.onload = () => {
        clearTimeout(timer);
        try {
          const k = Math.min(1, 160 / Math.max(img.width, img.height));
          const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/png'));
        } catch { resolve(null); }
      };
      img.onerror = () => { clearTimeout(timer); resolve(null); };
      img.src = src;
    });
  }

  /** Un petit message en bas de la page, qui part tout seul. */
  function say(text) {
    const host = document.createElement('div');
    host.dataset.rn = 'flex-toast';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>div{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483647;padding:10px 16px;border-radius:99px;
      font:600 13px system-ui,sans-serif;color:#fff;background:rgba(20,22,28,.94);border:1px solid rgba(255,255,255,.14);box-shadow:0 12px 34px rgba(0,0,0,.5)}</style><div></div>`;
    root.querySelector('div').textContent = text;
    document.body.append(host);
    setTimeout(() => host.remove(), 3200);
  }

  let busy = false;
  async function open(page, analysis) {
    if (busy) return;
    busy = true;
    try {
      const sides = snapshot(page, analysis);
      const images = await Promise.all(sides.flatMap(s => s.items).map(i => thumb(i.src)));
      for (const s of sides) for (const i of s.items) delete i.src;
      const res = await B.runtime.sendMessage({ type: 'ronote:flex-open', job: { kind: 'trade', trade: { sides, images } } });
      if (!res?.ok) throw new Error(res?.error || 'flex');
    } catch (e) {
      say(e?.message === 'sides'
        ? L('Attends que les deux offres soient chargées, puis réessaie.', 'Wait for both offers to load and try again.')
        : L("Le Studio Flex ne s'est pas ouvert : recharge la page.", "The Flex Studio didn't open: reload the page."));
    } finally { busy = false; }
  }

  globalThis.RoNoteFlex = { open, close() {} };
})();
