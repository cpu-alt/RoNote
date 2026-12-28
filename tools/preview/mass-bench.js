/**
 * Aperçu de la page Mass send, alimentée par un faux service worker. C'est la
 * vraie page (mass.html, .css, .js) ; le moteur aussi (common/mass.js) :
 * l'aperçu des offres est calculé pour de vrai sur des inventaires inventés.
 *   ?lang=en   interface en anglais
 *   ?run=1     un envoi en cours, avec son journal
 *   ?tpl=flip  ouvre un modèle
 *   ?fb=1      un bloc Plan B après la Stratégie
 *   ?promo=1   captures et GIF : compte de démo, vrais limiteds (cotes et vignettes des fixtures), envoi prêt, guide fermé
 */
const M = await import('../../src/common/mass.js');
const q = new URLSearchParams(location.search);
const settings = { lang: q.get('lang') || 'fr', neuronalLookup: q.get('neuronal') !== '0' };
const it = (n, uaid, name, value, rap, extra = {}) => ({ uaid, assetId: 1000 + n, name, value, rap, demand: 3, trend: 2, thumb: null, ...extra });
const mine = [
  it(1, 'u1', 'Sparkle Time Fedora', 52000, 50500), it(2, 'u2', 'Dominus Messor', 41000, 43800), it(3, 'u3', 'Bluesteel Bathelm', 9200, 14800, { projected: true }),
  it(4, 'u4', 'Red Sparkle Time Fedora', 7400, 7100), it(5, 'u5', 'Clockwork’s Shades', 3900, 4100, { onHold: true }), it(6, 'u6', 'Shaggy', 2650, 2650, { noValue: true }),
  it(7, 'u7', 'Rainbow Shaggy', 1700, 1900, { rare: true, serial: 42 }), it(8, 'u8', 'Purple Banded Top Hat', 1200, 2600, { projected: true })
];
// promo=1 : rien de faux à l'œil d'un trader. Les objets viennent du catalogue des fixtures, par leur nom.
const PROMO = q.get('promo') === '1';
let thumbs = {};
if (PROMO) {
  const [raw, th] = await Promise.all(['rolimons-itemdetails', 'thumbs'].map(f => fetch(`../fixtures/${f}.json`).then(r => r.json())));
  thumbs = th;
  const byName = Object.fromEntries(Object.entries(raw.items).map(([id, e]) => [e[0].trim(), { assetId: Number(id), name: e[0].trim(), rap: e[2], value: e[3] > 0 ? e[3] : e[2], demand: e[5], trend: e[6] }]));
  globalThis.real = (name) => byName[name] || console.error('objet de démo absent :', name);
  mine.splice(0, mine.length, ...['Supa Fly Cap', '8-Bit Royal Crown', 'Golden Crown', 'Bucket', 'Adurite Antlers', 'Rubber Duckie', '8-Bit HP Bar', 'Pretty Pretty Princess']
    .map((n, k) => ({ uaid: 'u' + (k + 1), ...real(n), thumb: thumbs[real(n).assetId] || null })));
  localStorage.setItem('ronote.mass.guideSeen', '1');
}
const theirs = (uid) => PROMO ? ['Adurite Fedora with Black Iron Accent', 'Tentacles Junior', 'Beast Mode', 'Scissors'].map((n, k) => ({ uaid: 't' + uid + k, ...real(n), thumb: null })) : [it(20, 't' + uid + 'a', 'Valkyrie Helm', 47000, 46000), it(21, 't' + uid + 'b', 'Gold Clockwork Headphones', 8300, 8800),
  it(22, 't' + uid + 'c', 'Dark Ice Crown', 4400, 4200, { demand: 4 }), it(23, 't' + uid + 'd', 'Telamon’s Chicken Suit', 2100, 1900, { demand: 1 })];
let flows = [];
const now = Date.now();
// Un stockage en mémoire qui prévient ses écouteurs, comme le vrai (local : réglages et coffre ; session : la clé ouverte).
const local = { settings }, session = {}, listeners = [];
const area = (mem) => ({
  get: async (k) => (k === null ? { ...mem } : Object.fromEntries([k].flat().filter(x => x in mem).map(x => [x, mem[x]]))),
  set: async (obj) => { const ch = {}; for (const [k, v] of Object.entries(obj)) { ch[k] = { newValue: v }; mem[k] = v; } listeners.forEach(fn => fn(ch, mem === session ? 'session' : 'local')); },
  remove: async (k) => { const ch = {}; for (const x of [k].flat()) { ch[x] = { oldValue: mem[x] }; delete mem[x]; } listeners.forEach(fn => fn(ch, mem === session ? 'session' : 'local')); }
});
const flow = M.fromTemplate('projected');
M.findBlock(flow, 'give').items = mine.filter(i => i.projected);
// ?fb=1 : un Plan B (Free upgrade puis Downgrade RAP) sur le « Sinon » de la Stratégie. ?alt=1 : en plus, un second Profit et un Trade composé en « Sinon ».
if (q.has('fb') || q.has('alt')) {
  const at = (t) => M.findBlock(flow, t), up = (t, dy = 190) => ({ x: at(t).x, y: at(t).y - dy });
  const fb = { ...M.newBlock('fallback', up('strategy')), kinds: ['freeup', 'downgrade'] };
  let f = M.connect({ ...flow, blocks: [...flow.blocks, fb] }, at('strategy').id, fb.id, true);
  if (q.has('alt')) {
    const mg = { ...M.newBlock('margin', up('margin')), min: 0, max: 60 }, co = { ...M.newBlock('compose', up('give', 330)), items: mine.slice(0, 2), wants: mine.slice(2, 3), robux: 500 };
    f = M.connect(M.connect({ ...f, blocks: [...f.blocks, mg, co] }, at('margin').id, mg.id, true), at('give').id, co.id, true);
  }
  Object.assign(flow, f); flows = [flow];
}
// L'envoi des GIF : un downgrade (un item contre plusieurs, avec 5 à 15 % d'overpay), des joueurs écartés pour de vraies raisons.
const sent = (ago, uid, name, give, get, tradeId, extra = {}) => { const g = give.map(real), t = get.map(real), gv = g.reduce((s, i) => s + i.value, 0), tv = t.reduce((s, i) => s + i.value, 0);
  return { at: now - ago, kind: 'sent', uid, name, give, get, gi: g.map(i => ({ a: i.assetId })), ti: t.map(i => ({ a: i.assetId })), giveValue: gv, getValue: tv, margin: Math.round((tv - gv) / gv * 1000) / 10, tradeId, ...extra }; };
if (PROMO) {
  const want = ['Green Queen of the Night', 'Super Super Happy Face', 'Beast Mode', 'Supa Dupa Fly Cap'].map(n => { const r = real(n); return { ...r, id: r.assetId, thumb: thumbs[r.assetId] || null }; });
  Object.assign(flow, M.ensureGraph({ id: 'fpromo', name: 'Downgrade for overpay', blocks: [['rolimons', { items: want }], ['account'],
    ['give', { mode: 'all', max: 1 }], ['strategy', { kind: 'downgrade' }], ['request', { max: 3, demand: 2 }], ['margin', { min: 5, max: 15 }], ['pace']].map(([t, o]) => ({ ...M.newBlock(t), ...(o || {}) })) }));
  flows = [flow];
}
// Des downgrades crédibles : ce que le compte donne, ce qu'un propriétaire de l'item visé peut rendre.
const DEALS = [
  [['Pretty Pretty Princess'], ['Green Queen of the Night', 'From the Vault: Kawaii Cat']],
  [['Supa Fly Cap'], ['Supa Dupa Fly Cap', '8-Bit HP Bar']],
  [['8-Bit Royal Crown'], ['ROBLOX Madness Face', 'Frosty Fedora']],
  [['Adurite Antlers'], ['Heart Gaze - Zara Larsson', '8-Bit Roblox Coin']],
  [['Pretty Pretty Princess'], ['Death Metal Headphones', 'Beast Mode']],
  [['Golden Crown'], ['8-Bit Extra Life', 'Frosty Fedora']],
  [['Supa Fly Cap'], ['Tentacles Junior', 'Miss Scarlet']],
  [['8-Bit HP Bar'], ['Silverthorn Antlers', 'Green Wistful Wink']]
];
const promoJob = PROMO && {
  name: flow.name, flowId: flow.id, flow: structuredClone(flow), status: 'running', cfg: M.compileFlow(flow), nextAt: now + 41000, pauseUntil: 0,
  stats: { sent: 7, skipped: 24, examined: 31, errors: 0, spared: 3, why: { 'no-match': 13, private: 6, recent: 2, 'cannot-trade': 3 } }, sentAt: [now - 412000, now - 268000, now - 20000],
  log: [
    sent(20000, 55, 'k1ngcoby', ...DEALS[0], 7123),
    { at: now - 24000, kind: 'skip', uid: 56, name: 'Robotarsooooo', reason: 'private' },
    { at: now - 31000, kind: 'skip', uid: 57, name: 'AgeOldSilence', reason: 'no-match', near: { m: 2.4, min: 5, max: 15, unit: 'pct' } },
    { at: now - 44000, kind: 'skip', uid: 60, name: 'vexxo_tr', reason: 'recent' },
    sent(268000, 58, 'yeahwayne', ...DEALS[1], 7122),
    { at: now - 290000, kind: 'skip', uid: 61, name: 'noobmaster_tr', reason: 'cannot-trade' },
    sent(412000, 59, 'Zyphr', ...DEALS[2], 7121)
  ]
};
let job = PROMO ? (q.get('run') ? promoJob : null) : q.get('run') ? {
  name: 'Projected mass', status: 'running', cfg: M.compileFlow(flow), nextAt: now + 41000, pauseUntil: 0,
  stats: { sent: 7, skipped: 12, examined: 19, errors: 0, spared: 3, why: { 'no-match': 5, private: 4, recent: 2, 'cannot-trade': 1 } }, sentAt: [now - 300000, now - 85000, now - 20000],
  log: [
    { at: now - 20000, kind: 'sent', uid: 55, name: 'k1ngcoby', give: ['Bluesteel Bathelm'], get: ['Gold Clockwork Headphones'], gi: [{ a: 1, p: 1 }], ti: [{ a: 2 }], giveValue: 12600, getValue: 13840, margin: 9.8, tradeId: 7123 },
    { at: now - 22000, kind: 'skip', uid: 56, name: 'Robotarsooooo', reason: 'private' },
    { at: now - 25000, kind: 'skip', uid: 57, name: 'AgeOldSilence', reason: 'no-match', near: { m: 2, min: 5, max: 30, unit: 'pct' } },
    { at: now - 44000, kind: 'skip', uid: 60, name: 'vexxo_tr', reason: 'recent' },
    { at: now - 85000, kind: 'sent', uid: 58, name: 'yeahwayne', give: ['Purple Banded Top Hat', 'Bluesteel Bathelm'], get: ['Dark Ice Crown', 'Shaggy'], gi: [{ a: 3 }, { a: 1, p: 1 }], ti: [{ a: 4 }, { a: 5 }], giveValue: 13900, getValue: 14760, margin: 6.2, tradeId: 7122, alt: 'freeup', asked: 1 },
    { at: now - 150000, kind: 'limited', msg: 'Roblox freine : pause de 60 s' },
    { at: now - 190000, kind: 'skip', uid: 61, name: 'noobmaster_tr', reason: 'cannot-trade' },
    { at: now - 300000, kind: 'sent', uid: 59, name: 'Zyphr', give: ['Bluesteel Bathelm'], get: ['Shaggy', 'Red Grind'], giveValue: 12600, getValue: 14500, margin: 12.4, tradeId: 7121 }
  ]
} : null;

const mock = {
  runtime: {
    getURL: (p) => p, getManifest: () => ({ version: '2.19.5' }),
    async sendMessage(msg) {
      if (msg.type === 'ronote:headshot' && thumbs.u1234567890) return { url: thumbs.u1234567890 };
      if (msg.type === 'ronote:headshot') return { url: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' fill='%23f2c94c'/%3E%3Ccircle cx='14' cy='16' r='3'/%3E%3Ccircle cx='26' cy='16' r='3'/%3E%3Cpath d='M12 26q8 7 16 0' fill='none' stroke='%23000' stroke-width='2.5'/%3E%3C/svg%3E" };
      if (msg.type !== 'ronote:mass') return { ok: true };
      switch (msg.op) {
        case 'state': return { flows, jobs: [job, job && /two=1/.test(location.search) ? { ...job, id: 'j2', slot: 1, name: 'Projected flip', status: 'paused', reason: 'confirm', confirm: true, ask: { uid: 77, name: 'Builderman', at: now, items: { give: [{ n: 'Bluesteel Bathelm', v: 9200, r: 15000, p: 1 }], get: [{ n: 'Shaggy', v: 9800, r: 9900 }] } } } : null], me: 2778878982, meName: PROMO ? 'DemoTrader' : 'wars_choing', elite: !/elite=0/.test(location.search) };   // ?elite=0 : sans Elite
        case 'save': flows = [msg.flow, ...flows.filter(f => f.id !== msg.flow.id)]; return { flow: msg.flow, flows };
        case 'delete': flows = flows.filter(f => f.id !== msg.id); return { flows };
        case 'pics': { const faces = Object.keys(thumbs).filter(k => /^u\d/.test(k)).sort().map(k => thumbs[k]);
          if (PROMO) return { items: msg.items.map(i => thumbs[i.a] || ''), users: Object.fromEntries(msg.users.map(u => [u, faces[u % faces.length]])) };
          const sq = (c) => `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 4 4'%3E%3Crect width='4' height='4' fill='%23${c}'/%3E%3C/svg%3E`;
          return { items: msg.items.map(i => sq(['2b3550', '4a3d1d', '3a2c55', '1f4436', '4a2433'][(i.a || 0) % 5])), users: Object.fromEntries(msg.users.map(u => [u, sq(['f2c94c', '7aa7ff', 'e88fb1'][u % 3])])) }; }
        case 'my-items': return { items: mine };
        // Faux journal : quelques partenaires, trades conclus, reçus ou envoyés, sur 6 mois.
        case 'partners': return { list: [['TradeKing', [[1, 'in', 1], [3, 'in', 0], [20, 'out', 0]]], ['lunaRoblox', [[2, 'out', 0]]], ['Zyphr', [[5, 'in', 1], [40, 'in', 1], [41, 'in', 0], [60, 'out', 1]]],
          ['oldFriend', [[120, 'in', 1]]], ['quickflip_99', [[0, 'in', 0], [8, 'in', 0]]]].map(([name, ts], n) => ({ id: 900 + n, name, trades: ts.map(([d, dir, done]) => ({ at: now - d * 86400e3, dir, done: !!done })) })) };
        case 'bots': return { n: 214 };
        case 'catalog': return { items: [{ id: 1029025, name: 'The Classic ROBLOX Fedora', acronym: 'CF', value: 12000, rap: 11800 }, { id: 1031429, name: 'Domino Crown', acronym: 'DC', value: 5200000, rap: 4900000 }]
          .filter(i => i.name.toLowerCase().includes(String(msg.q).toLowerCase())) };
        case 'users': {
          // Faux Roblox : un pseudo contenant « ban » ou l'ID 13 n'existent pas.
          const users = [], missing = [];
          for (const id of msg.ids || []) id === 13 ? missing.push(String(id)) : users.push({ id, name: 'Player' + id });
          for (const n of msg.names || []) /ban/i.test(n) ? missing.push(n) : users.push({ id: [...n].reduce((h, c) => h * 31 + c.charCodeAt(0), 7) % 1e8, name: n });
          return { users, missing };
        }
        case 'preview': {
          const cfg = M.compileFlow(msg.flow);
          const log = [55, 56, 57, 58].map((uid, n) => {
            const p = M.planOffer(mine, n === 1 ? [] : theirs(uid), cfg, null);
            return p.skip ? { at: now, kind: 'skip', uid, name: 'player' + uid, reason: n === 1 ? 'private' : p.skip }
              : { at: now, kind: 'offer', uid, name: 'player' + uid, give: p.give.map(i => i.name), get: p.get.map(i => i.name), margin: p.margin };
          });
          return { ok: true, log, queued: 12, more: true };
        }
        case 'start': {
          if (PROMO) { job = promoJob; return { ok: true, job }; }   // l'envoi de démonstration, déjà en route
          // Mode test : des trades simulés, comme background/mass.js les journalise (chaque item avec value et RAP).
          const cfg = M.compileFlow(msg.flow);
          const side = (l) => l.map(i => ({ n: i.name, v: i.value, r: i.rap, p: i.projected ? 1 : undefined }));
          const varied = (uid) => theirs(uid).map(i => ({ ...i, value: Math.round(i.value * (0.92 + (uid % 7) / 25)), rap: Math.round(i.rap * (0.85 + (uid % 5) / 18)) }));
          const sims = msg.test ? [55, 57, 58, 61, 63, 64].map(uid => [uid, M.planOffer(mine, varied(uid), cfg, null)]).filter(([, p]) => !p.skip)
            .map(([uid, p], n) => ({ at: now - n * 31000, kind: 'sim', uid, name: 'player' + uid, give: p.give.map(i => i.name), get: p.get.map(i => i.name), margin: p.margin,
              items: { give: side(p.give), get: side(p.get) } })) : [];
          job = { name: msg.flow.name, status: 'running', test: !!msg.test, cfg, nextAt: now + 60000, sentAt: [],
            stats: { sent: sims.length, skipped: 0, examined: sims.length }, log: sims };
          return { ok: true, job };
        }
        case 'update': if (job) Object.assign(job, { cfg: M.compileFlow(msg.flow), flow: msg.flow, name: msg.flow.name }); return { ok: true, job };
        case 'control': if (job) { job.status = msg.action === 'pause' ? 'paused' : msg.action === 'resume' ? 'running' : 'stopped'; if (msg.action === 'resume') job.reason = null; } return { job };
        default: return {};
      }
    }
  },
  windows: { getCurrent: async () => ({ id: 1 }), create: ({ url }) => console.log('fenêtre', url) },
  tabs: { create: ({ url }) => console.log('ouvrirait', url) },
  sidePanel: { open: async () => console.log('barre latérale') },
  permissions: { request: async () => true },
  storage: { local: area(local), session: area(session), onChanged: { addListener: (fn) => listeners.push(fn) } }
};
// ?vault=1 : un coffre de code 2FA automatique (clé de démonstration, mot de passe « motdepasse-demo »).
// ?pause2sv=1 : un envoi avec Authentificateur, en pause parce que Roblox a demandé le code.
if (q.has('vault')) {
  const { seal } = await import('../../src/common/totp.js');
  local['autoCode:2778878982'] = { box: await seal('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', 'motdepasse-demo'), name: 'wars_choing', at: now };
}
// ?auth=1 : un scénario prêt à lancer, avec le bloc Authentificateur (pas encore lié).
if (q.has('auth')) {
  flows = [M.ensureGraph({ id: 'fauth', name: 'Avec Authentificateur', blocks: [['list', { users: [{ id: 55, name: 'k1ngcoby' }] }], ['account'], ['auth'],
    ['give', { mode: 'all' }], ['request'], ['margin'], ['pace']].map(([t, o]) => ({ ...M.newBlock(t), ...(o || {}) })) })];
}
if (q.has('pause2sv')) {
  const f = M.fromTemplate('projected');
  const acc = f.blocks.find(b => b.type === 'account');
  const auth = M.newBlock('auth');
  f.blocks.push(auth);
  const next = f.links.find(l => l.from === acc.id);
  f.links = [...f.links.filter(l => l !== next), { from: acc.id, to: auth.id }, { from: auth.id, to: next.to }];
  job = { name: 'Avec Authentificateur', status: 'paused', reason: '2sv', tsv: { key: 'demo', media: 'authenticator', userId: 2778878982 }, cfg: M.compileFlow(f), nextAt: now, stats: { sent: 3, skipped: 4, examined: 7, errors: 0 }, log: [] };
}
// ?scen=1 (avec ?run=1) : plusieurs scénarios, dont celui qui tourne, plus un modèle à soi.
if (q.has('scen')) {
  flow.id = 'frun'; flow.name = 'Projected flip';
  const other = M.fromTemplate('flip'); other.id = 'fflip'; other.name = 'Projected flip 2';
  flows = [M.starterFlow('Mon mass send'), other, flow];
  if (job) { job.flowId = 'frun'; job.flow = structuredClone(flow); }
  // ?edit=1 : le scénario modifié pendant son envoi (barre « Modifications pas encore appliquées ») ; ?edit=bad : et incomplet.
  if (q.has('edit')) { M.findBlock(flow, 'pace').delay = 95; if (q.get('edit') === 'bad') M.findBlock(flow, 'give').items = []; }
  local.massPresets = [{ id: 'p1', name: 'Mon flip du soir', flow: M.fromTemplate('flip'), at: now }];
}
// La démo du site : un joueur de plus est examiné à chaque appel, un sur trois reçoit une offre (accéléré : en vrai, 120 s
// au moins séparent deux trades). Le journal garde ses 7 lignes ; à la fin des 25 trades prévus, le compteur repart.
let turn = 0;
mock.demoStep = () => {
  if (!job || job.status !== 'running') return;
  const names = ['midnight_rap', 'QuietSwapper', 'northwind_7', 'lunaRoblox', 'pixel_hoarder', 'oldFriend', 'vintageval', 'dominoTheo', 'saltedRAP'], k = turn++;
  const who = [100 + k, names[k % names.length]], at = Date.now(), st = job.stats, why = ['no-match', 'private', 'no-match', 'cannot-trade', 'recent'][k % 5];
  const deal = DEALS[(3 + Math.floor(k / 3)) % DEALS.length];
  const go = k % 3 === 0;
  if (st.sent >= 25) st.sent = 0;
  const line = go ? { ...sent(0, ...who, ...deal, 7124 + k), at } : { at, kind: 'skip', uid: who[0], name: who[1], reason: why, ...(why === 'no-match' ? { near: { m: [2.4, -1.8, 3.6, 0.9][k % 4], min: 5, max: 15, unit: 'pct' } } : {}) };
  job = { ...job, nextAt: at + 41000, sentAt: go ? [...job.sentAt, at] : job.sentAt, log: [line, ...job.log].slice(0, 7),
    stats: { ...st, examined: st.examined + 1, sent: st.sent + (go ? 1 : 0), skipped: st.skipped + (go ? 0 : 1), why: go ? st.why : { ...st.why, [why]: (st.why[why] || 0) + 1 } } };
  mock.storage.local.set({ massJob: job });
};
window.__ronoteMock = mock;
const base = new URL('../../src/mass/', location.href).href;
let html = await fetch('../../src/mass/mass.html').then(r => r.text());
html = html.replace('<head>', `<head><base href="${base}"><script>globalThis.browser = globalThis.chrome = parent.__ronoteMock;</script>`);
const frame = document.getElementById('f');
frame.contentWindow.browser = frame.contentWindow.chrome = mock;
if (q.get('tpl')) history.replaceState(null, '', location.pathname + location.search);
const doc = frame.contentDocument;
doc.open(); doc.write(html); doc.close();
