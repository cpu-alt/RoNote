/**
 * Ce que les pièces de la démo publique partagent : le catalogue et les trades par leur nom, le jugement de RoNote, et la notification
 * qu'il enverrait. À importer une fois le faux `chrome` posé : shim.js le lit en se chargeant.
 */
import * as roli from '../../src/common/roli.js';
import { analyze } from '../../src/common/analysis.js';
import { pageDetail, analyzePage } from '../../src/common/page-trade.js';

/** Vraies cotes et vraies vignettes des fixtures ; `trade()` lit une offre de demo-offers.js. */
export async function catalogue(json) {
  const [v3, v1, thumbs] = await Promise.all(['rolimons-v3-itemdetails.json', 'rolimons-itemdetails.json', 'thumbs.json'].map(json));
  const catalog = { ...roli.mergeSources(roli.parseItems(v3), roli.parseItems(v1)), ratio: 1.6, changes: {}, ready: true, ts: Date.now(), stale: false };
  const byName = new Map(Object.entries(catalog.assets).map(([id, e]) => { const r = roli.readEntry(e); return [r.name.trim(), { id, ...r }]; }));
  const item = (name) => {
    const r = byName.get(name);
    if (!r) throw new Error('demo item missing from the catalogue: ' + name);
    return { id: r.id, name, rap: r.rap, value: r.value ?? r.rap, projected: !!r.projected };
  };
  return { catalog, thumbs, item, trade: ({ who, give, get, robux = 0 }) => ({ who, robux, give: give.map(item), get: get.map(item) }) };
}
export const rap = (list) => list.reduce((s, i) => s + i.rap, 0);
/** Un trade jugé comme les alertes le font, Robux compris. */
export const weigh = (t, catalog) => analyze({ id: 0, offers: [[1, t.give, 0], [2, t.get, t.robux]].map(([id, list, robux]) =>
  ({ user: { id }, robux, userAssets: list.map(i => ({ assetId: Number(i.id), name: i.name, recentAveragePrice: i.rap })) })) }, 1, catalog);
/** Le même, lu sur la page de Roblox. */
export function judge(t, catalog) {
  const side = (role, list, robux) => ({ role, robux, rapTotal: rap(list) + Math.floor(robux * .7), robuxNet: false, items: list.map(i => ({ assetId: Number(i.id), name: i.name, rap: i.rap })) });
  const page = { sides: [side('give', t.give, 0), side('get', t.get, t.robux)] };
  return analyzePage(page, pageDetail(page, null), catalog);
}

const sent = {};
/** La notification de ce trade, écrite par RoNote lui-même (notifyTrade) : seule sa pose par le système est attrapée au passage. */
export async function notice({ kind, tradeId = 0, who, analysis }) {
  const [{ notifyTrade }, { setLang }, { DEFAULTS }] = await Promise.all([import('../../src/background/notifier.js'), import('../../src/common/i18n.js'), import('../../src/common/defaults.js')]);
  globalThis.chrome.notifications = { create: async (id, o) => { sent[id] = o; } };
  setLang('en');
  const id = await notifyTrade({ kind, tradeId, partner: { name: who, displayName: who }, analysis }, { ...structuredClone(DEFAULTS), desktopNotifications: true, quietHours: { enabled: false } });
  const o = sent[id];
  return o ? { title: o.title, message: o.message, context: o.contextMessage || '', buttons: (o.buttons || []).map(b => b.title) } : null;
}
