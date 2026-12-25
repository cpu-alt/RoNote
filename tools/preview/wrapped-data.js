// Une année d'exemple pour tools/preview/wrapped.html : de vrais limiteds, des trades tirés au sort (toujours les mêmes).
const ITEMS = [[1365767, 'Valkyrie Helm', 180000], [1029025, 'The Classic ROBLOX Fedora', 260000], [48545806, 'Dominus Frigidus', 0], [20573078, 'Shaggy', 60000],
  [1235488, 'Clockwork\'s Headphones', 270000], [11748356, 'Clockwork\'s Shades', 215000], [21070012, 'Dominus Empyreus', 0], [439945661, 'Neon Green Beautiful Hair', 12000],
  [1285307, 'Sparkle Time Fedora', 150000], [1031429, 'Domino Crown', 95000]];   // ces deux-là : seulement dans les deux derniers trades, pour la vitrine
export const flexCat = { ready: true, bundles: {}, faceOf: {}, bundleOf: {}, assets: Object.fromEntries(ITEMS.map(([id, n, v]) => [id, [n, '', Math.round(v * .9), v, 3, 2, 0, 0]])) };
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export function flexTrades(year, lite) {
  seed = 7;
  const pool = ITEMS.filter(x => x[2]).slice(0, 6), names = ['BuildWithMax', 'pixelcrow', 'LimitedLena', 'tradeur_du_93'], out = [];
  for (let i = 0; i < 164; i++) {
    const at = new Date(year, 0, 3 + Math.floor(Math.pow(rnd(), .8) * 340), 15).getTime(), k = rnd() < .16 ? 0 : Math.floor(rnd() * 60);
    const hour = [21, 22, 20, 23, 18, 19, 0, 1, 13, 16, 21, 22, 9, 17][Math.floor(rnd() * 14)];
    const pick = (n) => Array.from({ length: n }, () => pool[3 + Math.floor(rnd() * (pool.length - 3))] || pool[5]).map((x, k) => ({ assetId: x[0], name: x[1], serialNumber: (i * 37 + k * 11) % 9000 + 7 }));
    out.push({ id: i, at: at + (hour - 15) * 36e5, partner: { id: 100 + k, name: names[k] || 'joueur_' + k }, d: lite({ offers: [{ user: { id: 1 }, robux: 0, userAssets: pick(1 + Math.floor(rnd() * 3)) }, { user: { id: 2 }, robux: rnd() < .2 ? 500 : 0, userAssets: pick(1 + Math.floor(rnd() * 2)) }] }, 1) });
  }
  const it = (n) => ({ assetId: ITEMS[n][0], name: ITEMS[n][1] }), best = new Date(year, 7, 14, 18).getTime();
  out.push({ id: 900, at: best, partner: { id: 100, name: names[0] }, d: lite({ offers: [{ user: { id: 1 }, robux: 2500, userAssets: [it(3), it(3), it(7)] }, { user: { id: 2 }, robux: 0, userAssets: [it(4), it(7)] }] }, 1) });
  out.push({ id: 901, at: new Date(year, 1, 9, 18).getTime(), partner: { id: 101, name: names[1] }, d: lite({ offers: [{ user: { id: 1 }, robux: 0, userAssets: [it(1)] }, { user: { id: 2 }, robux: 0, userAssets: [it(3), it(3), it(3), it(3)] }] }, 1) });
  out.push({ id: 902, at: new Date(year, 4, 20, 18).getTime(), partner: { id: 102, name: names[2] }, d: lite({ offers: [{ user: { id: 1 }, robux: 0, userAssets: [it(4)] }, { user: { id: 2 }, robux: 0, userAssets: [it(8), it(0)] }] }, 1) });
  out.push({ id: 903, at: new Date(year, 5, 2, 18).getTime(), partner: { id: 103, name: names[3] }, d: lite({ offers: [{ user: { id: 1 }, robux: 0, userAssets: [it(0)] }, { user: { id: 2 }, robux: 0, userAssets: [it(9)] }] }, 1) });
  return out;
}
/** Mes annonces réglées dans RoNote : celle du moment, puis une enregistrée (les items par leur numéro). */
export const flexAds = [{ offer: [1235488, 11748356, 1029025, 20573078], items: [1365767, 1285307], tags: ['upgrade', 'demand'], robux: 0 }, { offer: [1031429], items: [], tags: ['any', 'adds'], robux: 2500 }];
export const flexWallet = (year) => Array.from({ length: 300 }, (_, i) => ({ at: new Date(year - 1, 11, 25 + i * 1.2).getTime(), v: Math.round(420000 + i * 1300 + Math.sin(i / 14) * 60000 + Math.sin(i / 3) * 9000 - (i > 262 ? (i - 262) * 2400 : 0)) }));
/** Le résumé des transactions, tel que Roblox le rend. */
export const flexTx = { purchasesTotal: -184320, tradeSystemCostsTotal: -61500, adSpendTotal: -4200, individualToGroupTotal: -900, outgoingRobuxTotal: -250920,
  currencyPurchasesTotal: 118000, salesTotal: 74210, tradeSystemEarningsTotal: 32900, premiumStipendsTotal: 26400, incomingRobuxTotal: 251510 };
/** Des prix qui montent dans l'année : le trade le plus beau au jour dit n'est pas celui d'aujourd'hui. */
export const flexPx = (year) => Object.fromEntries(ITEMS.filter(x => x[2]).map(([id, , v], k) => [id, Array.from({ length: 24 }, (_, i) => [new Date(year, 0, 1 + i * 15).getTime(), Math.round(v * (0.62 + 0.38 * i / 23 + (k % 3) * 0.05) / 500) * 500, Math.round(v * 0.8)])]));
/** Un profil Rolimon's d'exemple : annonces, rang, badges datés. */
export const flexRoli = (year) => ({ ads: 25902, rank: 1786, badges: ['value_1m', 'own_5_noob', 'verified', 'value_500k', 'own_1_dominus', 'own_50_of_1_item', 'own_lucky_cat_uaid', 'own_1_serial_1_to_9', 'own_1_immortal_sword', 'create_10000_trade_ads']
  .map((id, i) => ({ id, at: new Date(id === 'verified' ? year - 4 : year, i, 12).getTime() })) });
