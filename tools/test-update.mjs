// Tests de « mise à jour disponible » (background/update.js) : la version téléchargée par le store
// est proposée puis installée (runtime.reload), un zip GitHub est comparé à la dernière release,
// les recherches sont espacées, une info périmée s'efface. Aucun réseau. Usage : node tools/test-update.mjs
const store = new Map();
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
let installType = 'normal', version = '2.19.5', reloaded = 0, checks = 0, opened = [];
globalThis.chrome = {
  storage: { local: {
    async get(k) { return store.has(k) ? { [k]: clone(store.get(k)) } : {}; },
    async set(o) { for (const [k, v] of Object.entries(o)) store.set(k, clone(v)); },
    async remove(k) { for (const x of [].concat(k)) store.delete(x); }
  } },
  runtime: {
    getManifest: () => ({ version }), reload: () => { reloaded++; },
    requestUpdateCheck: async () => { checks++; return { status: 'update_available', version: '2.19.9' }; }
  },
  management: { getSelf: async () => ({ installType }) },
  tabs: { create: async (o) => { opened.push(o.url); } }
};
const U = await import('../src/background/update.js');
let passed = 0, failed = 0;
const check = (l, ok) => { if (ok) { passed++; console.log('  ✓ ' + l); } else { failed++; console.error('  ✗ ' + l); } };

const a = await U.checkForUpdate({ now: 1e12 });
check('store : une version plus récente est signalée, en téléchargement', a?.version === '2.19.9' && !a.ready && !a.manual);
await U.checkForUpdate({ now: 1e12 + 60e3 });
check('deux recherches rapprochées : une seule demandée au navigateur', checks === 1);
await U.onUpdateAvailable({ version: '2.19.9' });
check('téléchargée : prête à installer', (await U.updateInfo())?.ready === true);
const r = await U.installNow();
await new Promise(res => setTimeout(res, 200));
check('« Installer maintenant » redémarre l\'extension', r.reloading && reloaded === 1);
version = '2.19.9';
check('une fois installée, l\'info s\'efface', (await U.updateInfo()) === null);

store.clear(); installType = 'development'; version = '2.19.5';
const gh = async (url) => ({ ok: url === U.RELEASES_API, json: async () => ({ tag_name: 'v2.20.0', html_url: 'https://github.com/cpu-alt/RoNote/releases/tag/v2.20.0' }) });
const m = await U.checkForUpdate({ now: 2e12, fetcher: gh });
check('zip GitHub : la dernière release est proposée en téléchargement', m?.manual && m.version === '2.20.0');
await U.installNow();
check('« Télécharger » ouvre la page de la release, sans redémarrer', opened[0]?.includes('v2.20.0') && reloaded === 1);
store.clear();
const same = await U.checkForUpdate({ now: 3e12, fetcher: async () => ({ ok: true, json: async () => ({ tag_name: 'v2.19.5' }) }) });
check('même version que la release : rien à signaler', same === null);

console.log(`\n${passed} réussis, ${failed} échoué(s)`);
if (failed) process.exit(1);
