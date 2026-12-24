/**
 * Le styliste : une tenue tirée au sort dans l'inventaire, mais qui se tient. Un thème (les mots des items),
 * une couleur (leurs vignettes) ou n'importe quoi, assumé. Tout se calcule ici, rien n'est envoyé.
 */
export const TOPS = new Set([2, 11, 64, 65, 67, 68]), BOTTOMS = new Set([12, 66, 69, 72]);
/** Emplacement → chance d'être rempli. Le deuxième chapeau est un petit plus. */
const SLOTS = [[8, 1], [41, .9], [42, .8], [46, .8], [44, .6], [43, .5], [45, .4], [47, .35], [8, .25]];
const THEMES = [   // titre (traduit par la page), mots cherchés dans le nom
  ['Père Noël en intérim', /santa|christmas|xmas|festive|holiday|reindeer|candy cane|snow|gift|\belf\b|jolly/i],
  ['Barbecue raté', /fire|flame|lava|inferno|burn|magma|ember|blaz/i],
  ['Congélateur ambulant', /\bic[ey]\b|frost|frozen|crystal|winter|glaci|arctic/i],
  ['Stagiaire des ténèbres', /dark|shadow|void|midnight|night|corrupt|doom/i],
  ['Roi du loyer impayé', /crown|\bking|queen|royal|gold|dominus|tiara|emperor|prince/i],
  ['Buffet à volonté', /cake|burger|pizza|cookie|carrot|donut|taco|banana|cheese|baked|\bpie\b|waffle|bread|fries|ramen|sushi|apple|egg\b/i],
  ['Évadé du zoo', /\bcat|\bdog|bear|bunny|wolf|fox|frog|duck|\bowl\b|panda|shark|dino|rex\b|tiger|lion|monkey|bird|\bpet\b|\bpup/i],
  ['Monstre en pause café', /skull|skele|ghost|zombie|demon|devil|horn|spook|pumpkin|hallow|vampire|monster|witch/i],
  ['Touriste intergalactique', /space|galax|\bstar|alien|cosmic|astro|moon|nebula|planet/i],
  ['Wi-Fi sur pattes', /robot|cyber|tech|neon|headphone|gamer|gaming|pixel|keyboard|\bled\b|digital|glitch/i],
  ['Boss de fin du couloir', /sword|blade|katana|\bgun|sniper|knight|ninja|armou?r|\baxe|dagger|warrior|samurai|rifle/i]
];
const HUES = [[20, 'rouge'], [48, 'orange'], [70, 'jaune'], [165, 'vert'], [255, 'bleu'], [290, 'violet'], [335, 'rose'], [361, 'rouge']];

/** Une couleur comme un point : teinte et saturation autour du gris, clarté en hauteur. */
export function tint(r, g, b) {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, d = max - min;
  const h = !d ? 0 : max === r / 255 ? ((g - b) / 255 / d + 6) % 6 : max === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
  return [d * Math.cos(h * Math.PI / 3), d * Math.sin(h * Math.PI / 3), max * .8];
}
export const near = (a, b) => (a && b ? Math.max(0, 1 - Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / .9) : .4);
export function hueName([x, y, l]) {
  if (Math.hypot(x, y) < .16) return l < .3 ? 'noir' : l > .62 ? 'blanc' : 'gris';
  const h = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  return HUES.find(([to]) => h < to)[1];
}
const pick = (l, rnd) => l[Math.floor(rnd() * l.length)];

/** Des items à regarder de plus près : `n` par emplacement, au hasard. Leurs vignettes donnent les couleurs. */
export function sample(items, n, rnd = Math.random) {
  const by = new Map();
  for (const a of items) { const k = TOPS.has(a.type) ? 'top' : BOTTOMS.has(a.type) ? 'bottom' : a.type; by.has(k) ? by.get(k).push(a) : by.set(k, [a]); }
  return [...by.values()].flatMap(l => { const c = [...l], out = []; while (c.length && out.length < n) out.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return out; });
}

/**
 * Tire une tenue. `colors` : id → tint ; `recent` : ids des derniers tirages, évités.
 * Rend { accs, top, bottom, title, color } ; `title` vide : une tenue d'une seule couleur, `color`.
 */
export function roll(items, colors, recent = new Set(), rnd = Math.random) {
  // L'item de départ : un accessoire, pas déjà sorti au dernier tirage si possible.
  const starts = (l) => { const a = l.filter(x => SLOTS.some(([k]) => k === x.type)), fresh = a.filter(x => !recent.has(x.id)); return fresh.length ? fresh : a; };
  const themes = THEMES.map(([title, re]) => ({ title, hit: new Set(items.filter(a => re.test(a.name || '')).map(a => a.id)) }))
    .filter(x => new Set(starts(items.filter(a => x.hit.has(a.id))).map(a => a.type)).size >= 3);   // un thème vit sur trois emplacements au moins
  const seen = starts(items.filter(a => colors.has(a.id))), dice = rnd();
  const vivid = seen.filter(a => hueName(colors.get(a.id)) !== 'gris');   // un « total look gris » n'amuse personne
  const theme = dice < .5 && themes.length ? pick(themes, rnd) : null, chaos = !theme && (dice > .82 || !seen.length);
  const lead = chaos ? null : pick(theme ? starts(items.filter(a => theme.hit.has(a.id))) : vivid.length ? vivid : seen, rnd), tone = lead && colors.get(lead.id);
  const score = (a) => (recent.has(a.id) ? -1 : 0) + (theme?.hit.has(a.id) ? 1.2 : 0) + (chaos ? 0 : near(colors.get(a.id), tone)) + rnd() * (chaos ? 1 : .3);
  const best = (l) => { let b = null, s = -Infinity; for (const a of l) { const v = score(a); if (v > s) { s = v; b = a; } } return b; };
  const accs = [];
  for (const [type, chance] of SLOTS) {
    const a = lead?.type === type && !accs.includes(lead) ? lead : rnd() < (chaos ? 1 : chance) && best(items.filter(x => x.type === type && !accs.includes(x)));
    // Un emplacement vide vaut mieux qu'un intrus.
    if (a && (chaos || a === lead || theme?.hit.has(a.id) || near(colors.get(a.id), tone) > .55)) accs.push(a);
  }
  return { accs, top: best(items.filter(a => TOPS.has(a.type) && a.type !== 2)), bottom: best(items.filter(a => BOTTOMS.has(a.type))),
    title: theme ? theme.title : chaos ? 'Habillé dans le noir' : '', color: tone && !theme ? hueName(tone) : '' };
}
