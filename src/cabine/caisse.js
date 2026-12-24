/**
 * Le passage en caisse : le panier de Roblox, rempli avec les items essayés, dans une petite fenêtre roblox.com.
 * RoNote n'achète rien : c'est le bouton « Acheter » de Roblox, et c'est le joueur qui clique dessus.
 */
import { B } from '../common/shim.js';
import { sleep } from '../common/utils.js';

/** Roblox prend cet item dans son panier ? Non : vendu seulement en jeu, retiré de la vente, ou vieux limited (chaque copie a son vendeur). */
export const inCart = (d) => !!d && !d.isOffSale && cost(d) != null && (d.saleLocationType !== 'ExperiencesDevApiOnly' || !!d.hasResellers)
  && (!!d.collectibleItemId || !(d.itemRestrictions || []).some(r => r === 'Limited' || r === 'LimitedUnique'));
/** Le prix que Roblox demandera (même règle que son panier). */
export const cost = (d) => (d.saleLocationType === 'ExperiencesDevApiOnly' && d.hasResellers ? d.lowestResalePrice : d.lowestPrice ?? d.price) ?? null;

/** Tourne DANS la page de Roblox, avant ses scripts : son panier est dans son stockage local (format relevé le 24/12). */
function fill(user, items) {
  const key = 'Roblox.AvatarMarketplace.Cart:' + user, by = (v) => Object.fromEntries(items.map(d => [d.id, v(d)]));
  let was = {};
  try { was = JSON.parse(localStorage.getItem(key)) || {}; } catch { /* illisible : on repart d'un panier vide */ }
  // Ce que le joueur y avait déjà reste dans son panier, mais décoché : seule la tenue est à payer.
  const kept = (was.items || []).filter(i => !items.some(d => d.id === i.itemId));
  localStorage.setItem(key, JSON.stringify({ ...was, totalPrice: null, currentUserBalance: null, purchaseParams: {},
    items: [...items.map(d => ({ itemId: d.id, itemType: 'Asset', itemName: d.name, collectibleItemId: d.collectibleItemId, addedToCardAt: Date.now() })), ...kept],
    selectedItems: Object.fromEntries(items.map(d => ['asset' + d.id, true])),
    resellers: { ...was.resellers, ...by(() => []) }, itemDetails: { ...was.itemDetails, ...by(d => d) } }));
  // Roblox l'annonce à sa barre du haut quand des Robux viennent d'être dépensés.
  addEventListener('navigation-update-user-currency', () => { try { chrome.runtime.sendMessage({ type: 'ronote:cabine-paid' }).catch(() => {}); } catch { /* extension rechargée */ } });
  let n = 0;
  const open = setInterval(() => {
    const b = document.querySelector('.shopping-cart-btn');
    if (b && !document.querySelector('.shopping-cart-modal')) b.click();
    if (b || ++n > 200) clearInterval(open);
  }, 100);
}

/** Ouvre la fenêtre. Rend `{ focus, close }`, ou null si le panier n'a pas pu être rempli. */
export async function checkout(user, items, closed) {
  const w = Math.min(1040, screen.availWidth), h = Math.min(820, screen.availHeight), url = 'https://www.roblox.com/catalog/' + items[0].id;
  const win = B.windows?.create ? await B.windows.create({ url, type: 'popup', width: w, height: h, left: Math.round(screenX + (outerWidth - w) / 2), top: Math.round(screenY + Math.max(0, outerHeight - h) / 2) }).catch(() => B.windows.create({ url, type: 'popup' })) : null;
  const tab = win ? win.tabs?.[0] || (await B.tabs.query({ windowId: win.id }))[0] : await B.tabs.create({ url });
  const gone = (id) => { if (id !== tab.id) return; B.tabs.onRemoved.removeListener(gone); closed(); };
  B.tabs.onRemoved.addListener(gone);
  const till = { focus: () => (win ? B.windows.update(win.id, { focused: true }) : B.tabs.update(tab.id, { active: true })).catch(() => {}), close: () => B.tabs.remove(tab.id).catch(() => {}) };
  // Dès que la page est la bonne : l'onglet s'ouvre vide une fraction de seconde.
  for (let i = 0; i < 300; i++) {
    const at = await B.tabs.get(tab.id).catch(() => null);
    if (!at) return null;
    if (/^https:\/\/www\.roblox\.com\//.test(at.url || '')) {
      const ok = await B.scripting.executeScript({ target: { tabId: tab.id }, injectImmediately: true, func: fill, args: [user, items] }).then(() => true, () => false);
      if (ok) return till;
    }
    await sleep(50);
  }
  B.tabs.onRemoved.removeListener(gone);   // ce n'est pas le joueur qui ferme : la page doit le dire
  till.close();
  return null;
}
