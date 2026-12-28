// Jeux favoris : lecture d'un lien, relecture de la liste, réponses de Roblox. Usage : node tools/test-games.mjs
import assert from 'node:assert';
globalThis.chrome = { runtime: { id: 'x', getURL: (p) => p, sendMessage: async () => null }, storage: { local: { get: async () => ({}), set: async () => {} } }, i18n: { getUILanguage: () => 'fr' }, tabs: {} };
const { placeIdOf, refreshed, sameGame } = await import('../src/popup/quickjoin.js');
const { sanitizeSettings } = await import('../src/common/state.js');
const { QUICK_MAX } = await import('../src/common/defaults.js');
const api = await import('../src/common/api.js');

assert.deepEqual(['https://www.roblox.com/games/70501379/Trade-Hangout', 'roblox.com/fr/games/70501379', 'https://www.roblox.com/games/start?placeId=70501379', ' 70501379 ', 'trade hangout', '12', ''].map(placeIdOf),
  [70501379, 70501379, 70501379, 70501379, 0, 0, 0]);
const list = [{ placeId: 1, name: 'A', thumb: '' }, { placeId: 2, universeId: 20, name: 'B', thumb: 'b' }];
assert.equal(refreshed(list, [{ placeId: 2, universeId: 20, name: 'B', thumb: 'b', playing: 5 }]), list, 'rien de neuf : rien à enregistrer');
assert.deepEqual(refreshed(list, [{ placeId: 1, universeId: 10, name: 'A2', thumb: 'a' }]), [{ placeId: 1, universeId: 10, name: 'A2', thumb: 'a' }, list[1]]);
assert.equal(refreshed(list, [{ placeId: 2, universeId: 20, name: '', thumb: '' }]), list, 'une réponse vide n’efface ni le nom ni l’image');
assert.ok(sameGame({ placeId: 1, universeId: 9 }, { placeId: 2, universeId: 9 }) && !sameGame({ placeId: 1 }, { placeId: 2 }));

const many = sanitizeSettings({ quickJoins: [{ placeId: 'x' }, ...Array.from({ length: 20 }, (_, n) => ({ placeId: n + 1, universeId: n, thumb: n ? 'https://tr.rbxcdn.com/a' : 'https://evil.example/a', junk: 1 }))] }).quickJoins;
assert.equal(many.length, QUICK_MAX);
assert.deepEqual(many.slice(0, 2), [{ placeId: 1, name: '', thumb: '' }, { placeId: 2, universeId: 1, name: '', thumb: 'https://tr.rbxcdn.com/a' }]);

const asked = [];
const answers = [
  [/places\/70501379\/universe/, { universeId: 26216381 }], [/places\/5\/universe/, { universeId: null }],
  [/v1\/games\?universeIds=/, { data: [{ id: 26216381, name: 'Échange Hangout', playing: 900 }, { id: 7, name: 'Vrai', playing: 3 }] }],
  [/universes\/multiget/, { data: [{ id: 26216381, name: 'Trade Hangout' }] }],
  [/games\/icons/, { data: [{ targetId: 26216381, state: 'Completed', imageUrl: 'https://tr.rbxcdn.com/i' }, { targetId: 7, state: 'Blocked', imageUrl: '' }] }],
  [/omni-search/, { searchResults: [{ contentGroupType: 'User', contents: [{}] }, { contentGroupType: 'Game', contents: [{ universeId: 8, rootPlaceId: 80, name: 'Pub', isSponsored: true }] },
    { contentGroupType: 'Game', contents: [{ universeId: 7, rootPlaceId: 70, name: 'Vrai', playerCount: 3 }] }] }],
  [/favorite\/games/, { data: [{ id: 26216381, rootPlace: { id: 70501379 } }, { id: 9, rootPlace: null }] }]
];
globalThis.fetch = async (url) => {
  asked.push(String(url));
  const hit = answers.find(([re]) => re.test(String(url)));
  return new Response(JSON.stringify(hit?.[1] ?? {}), { status: hit ? 200 : 404, headers: { 'content-type': 'application/json' } });
};
const hangout = { placeId: 70501379, universeId: 26216381, name: 'Trade Hangout', playing: 900, thumb: 'https://tr.rbxcdn.com/i' };
assert.deepEqual(await api.getGames([{ placeId: 70501379 }, { placeId: 5 }, { placeId: 'x' }]), [hangout], 'un jeu introuvable est laissé de côté');
assert.deepEqual(await api.searchGames('trade & co'), [{ placeId: 70, universeId: 7, name: 'Vrai', playing: 3, thumb: '' }], 'sans les annonces ni les joueurs');
assert.ok(asked.some(u => u.includes('searchQuery=trade+%26+co')));
assert.deepEqual(await api.favoriteGames(1), [hangout]);
console.log('Jeux favoris : liens, relecture, réglages et réponses de Roblox : OK');
process.exit(0);
