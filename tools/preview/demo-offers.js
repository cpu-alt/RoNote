/**
 * Les trades de la démo publique, communs au popup (popup.js, promo=1) et à la page de trades (demo-trade.js).
 *
 * Ce qu'un trader voit vraiment passer : un downgrade avec 8 % d'overpay, un projected au RAP gonflé qui a l'air d'un cadeau
 * et fait perdre, un lowball avec un peu de Robux. Les objets sont écrits par leur nom : cotes et vignettes viennent du catalogue.
 */
export const INBOUND = [
  { who: [26, 'ValkFlipper'], minutes: 3, give: ['Pretty Pretty Princess'], get: ['Green Queen of the Night', 'Super Super Happy Face', 'Rubber Duckie'] },
  { who: [24, 'midnight_rap'], minutes: 42, counter: true, give: ['Super Super Happy Face'], get: ['Crimson Destiny Turban'] },
  { who: [21, 'QuietSwapper'], minutes: 130, give: ['Supa Fly Cap'], get: ['Playful Vampire', 'Bighead'], robux: 1500 }
];
/** Envoyés, en attente : le premier est celui que le partenaire finit par accepter dans la démo. */
export const OUTBOUND = [
  { who: [28, 'yeahwayne'], minutes: 74, give: ['8-Bit Royal Crown'], get: ['Supa Dupa Fly Cap', 'Bighead'] },
  { who: [22, 'lunaRoblox'], minutes: 260, give: ['Adurite Antlers', 'Golden Crown'], get: ['Playful Vampire'] }
];
/** Terminés, du plus récent au plus ancien ; la liste se répète au-delà, avec d'autres partenaires. */
export const COMPLETED = [
  [['Supa Fly Cap'], ['8-Bit Royal Crown', '8-Bit Tabby Cat']],
  [['Beast Mode'], ['Supa Dupa Fly Cap', 'Adurite Fedora with Black Iron Accent']],
  [['Golden Crown', '8-Bit HP Bar'], ['Adurite Fedora with Black Iron Accent']],
  [['Valkyrie Helm'], ['Blue Queen of the Night', 'Death Metal Headphones']],
  [['Pretty Pretty Princess'], ['Black Iron Horns', 'Blizzard Beast Mode']],
  [['From the Vault: Kawaii Cat'], ['Super Super Happy Face']],
  [['Green Queen of the Night'], ['Super Super Happy Face', 'ROBLOX Madness Face']],
  [['Black Iron Antlers'], ['Silverthorn Antlers', 'Beautiful Hair for Beautiful Space People']],
  [['Playful Vampire'], ['Miss Scarlet', 'Catching Snowflakes']],
  [['8-Bit Tabby Cat'], ['Perfectly Legitimate Business Hat', 'Frosty Fedora']],
  [['Adurite Antlers', 'Rubber Duckie'], ['Evil Skeptic']]
];
export const PARTNERS = [[26, 'ValkFlipper'], [22, 'lunaRoblox'], [27, 'shadow_lim'], [24, 'midnight_rap'], [25, 'vintageval'], [28, 'yeahwayne'], [21, 'QuietSwapper']];
