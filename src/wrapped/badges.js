/**
 * MON ANNÉE : LES ROLIBADGES
 *
 * L'API de Rolimon's donne l'identifiant et la date d'un badge ; leurs dessins et leurs noms sont sur la page publique
 * /rolibadges, sans identifiant. `badgeTitle` fait le lien. Un badge inconnu garde un nom lisible et une médaille simple.
 */
const NAMES = {
  verified: 'Verified', own_lucky_cat_uaid: 'Lucky Cat', own_all_asset_types: 'Accessorized',
  own_1_serial_1: 'Serial #1', own_1_serial_1337: 'L337', own_1_serial_1_to_9: 'Low Serial', own_1_dominus: 'Dominator',
  own_1_valued_federation_item: 'Federated', own_1_immortal_sword: 'Enduring', own_5_noob: 'Noob', own_15_noob: 'Noobie',
  create_10_trade_ads: 'Trade Advertiser', create_100_trade_ads: 'Frequent Trader', create_1000_trade_ads: 'Active Trader', create_10000_trade_ads: 'Boundless Trader',
  own_10_items: 'Collector', own_100_items: 'Devout Collector', own_1000_items: 'Incurable Collector',
  own_10_of_1_item: 'Mini Hoarder', own_50_of_1_item: 'Hoarder', own_100_of_1_item: 'Mega Hoarder'
};
export function badgeTitle(id) {
  const v = /^value_(\d+)([kmb])$/.exec(id);
  return NAMES[id] || (v ? v[1] + v[2].toUpperCase() + '+' : id.replace(/^own_(1_)?/, '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()));
}

const RANKS = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'artifact'];
/** La page /rolibadges → { titre: { svg, rank } }. `rank` : de 0 (commun) à 5. */
export function parseBadges(html) {
  const out = {};
  for (const part of String(html).split(/class="[^"]*badge_inner_container/).slice(1)) {
    const svg = /<svg[\s\S]*?<\/svg>/.exec(part.slice(part.indexOf('roli_badge')))?.[0], title = /class="badge_title">([^<]+)</.exec(part)?.[1];
    if (svg && title) out[title.trim()] = { svg, rank: Math.max(0, RANKS.indexOf(/^[^"]*border_top_(\w+)/.exec(part)?.[1])) };
  }
  return out;
}
