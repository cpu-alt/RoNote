// La synchro entre appareils (src/common/sync.js) : deux PC simulés, chacun son stockage local, un
// stockage synchronisé commun. On rejoue les cas qui cassaient l'ancienne synchro (un PC éteint qui
// écrase tout, des changements perdus, des horloges en désaccord) et ceux qui ne doivent jamais casser.
const area = (name) => ({
  name, mem: {}, fail: false,
  async get(k) {
    if (k === null) return structuredClone(this.mem);
    const keys = Array.isArray(k) ? k : [k];
    return Object.fromEntries(keys.filter(x => x in this.mem).map(x => [x, structuredClone(this.mem[x])]));
  },
  async set(o) { if (this.fail) throw new Error('QUOTA_BYTES'); Object.assign(this.mem, structuredClone(o)); },
  async remove(k) { for (const x of [k].flat()) delete this.mem[x]; }
});
const cloud = area('sync');
const pcA = area('A'), pcB = area('B');
globalThis.chrome = { storage: { local: pcA, sync: cloud } };
const use = (pc) => { globalThis.chrome.storage.local = pc; };

const sync = await import('../src/common/sync.js');
const state = await import('../src/common/state.js');
const { saveSettings, getSettings, cleanSettings } = state;
const syncNow = () => sync.syncNow(cleanSettings);

let ok = 0, ko = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { ok++; console.log('  ✓', name); } else { ko++; console.log('  ✗', name, '→', JSON.stringify(got), '≠', JSON.stringify(want)); }
};
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let clockShift = 0;
const realNow = Date.now;
Date.now = () => realNow() + clockShift;
// Les deux PC à l'heure, sauf quand un test décale l'un d'eux.
const onPc = async (pc, fn, shift = 0) => { use(pc); clockShift = shift; try { return await fn(); } finally { clockShift = 0; } };

/* --------------------------- le cœur, sans stockage --------------------------- */
{
  const r = sync.reconcile({ a: 1, b: 2 }, { a: 10, b: 10 }, { a: { v: 5, at: 20 }, b: { v: 2, at: 5 } }, true);
  eq('cœur : la valeur la plus récente gagne, l’égale ne bouge pas', [r.adopt, r.push], [{ a: 5 }, {}]);
  const r2 = sync.reconcile({ a: 1 }, { a: 30 }, { a: { v: 5, at: 20 } }, true);
  eq('cœur : un changement d’ici plus récent part', r2.push, { a: { v: 1, at: 30 } });
  const r3 = sync.reconcile({ a: 1 }, { a: 99 }, { a: { v: 5, at: 1 } }, false);
  eq('cœur : un appareil qui rejoint adopte la synchro', r3.adopt, { a: 5 });
  const x = sync.reconcile({ a: 'x' }, { a: 7 }, { a: { v: 'y', at: 7 } }, true);
  const y = sync.reconcile({ a: 'y' }, { a: 7 }, { a: { v: 'x', at: 7 } }, true);
  eq('cœur : même date, deux valeurs → les deux PC choisissent la même', [x.adopt.a ?? 'x', y.adopt.a ?? 'y'], ['y', 'y']);
  eq('cœur : horloge hybride, jamais avant une date vue', sync.nextStamp(5000, 1000), 5001);
}

/* ------------------------------- deux PC ------------------------------- */
await onPc(pcA, async () => {
  await saveSettings({ syncDevices: true, lang: 'en', pollSeconds: 45 });
  await syncNow();
});
eq('A rejoint une synchro vide : ses réglages partent', [cloud.mem['cfg:lang']?.v, cloud.mem['cfg:pollSeconds']?.v], ['en', 45]);
eq('le consentement Neuronal et l’option ne partent jamais', ['cfg:syncDevices', 'cfg:neuronalShare'].filter(k => k in cloud.mem), []);

await onPc(pcB, async () => {
  await saveSettings({ lang: 'de', neuronalShare: true });
  await saveSettings({ syncDevices: true });
  await syncNow();
});
const b1 = await onPc(pcB, getSettings);
eq('B rejoint : il adopte ce que la synchro a, garde son consentement', [b1.lang, b1.pollSeconds, b1.neuronalShare], ['en', 45, true]);

// Chacun change un réglage différent sans avoir vu l'autre : les deux restent.
await onPc(pcA, () => saveSettings({ composeInPopup: false }));                  // par défaut : true
await onPc(pcB, () => saveSettings({ historyLimit: 777 }));
await onPc(pcA, syncNow); await onPc(pcB, syncNow); await onPc(pcA, syncNow);
const [a2, b2] = [await onPc(pcA, getSettings), await onPc(pcB, getSettings)];
eq('deux réglages changés sur deux PC : les deux gardés partout', [a2.composeInPopup, a2.historyLimit, b2.composeInPopup, b2.historyLimit], [false, 777, false, 777]);

// Le bug d'avant : B reste éteint, A change plusieurs réglages ; B change ensuite UN réglage → il n'écrase rien.
await onPc(pcA, async () => { await saveSettings({ lang: 'fr', pollSeconds: 60 }); await syncNow(); });
await onPc(pcB, () => saveSettings({ quietHours: { enabled: true } }));
await onPc(pcB, syncNow); await onPc(pcA, syncNow);
const [a3, b3] = [await onPc(pcA, getSettings), await onPc(pcB, getSettings)];
eq('PC resté éteint : il reçoit les changements d’A et n’écrase rien', [b3.lang, b3.pollSeconds, b3.quietHours.enabled, a3.quietHours.enabled, a3.lang], ['fr', 60, true, true, 'fr']);

// Même réglage, horloge de B en retard d'une heure : le changement fait APRÈS avoir reçu celui d'A gagne quand même.
await onPc(pcA, async () => { await saveSettings({ historyLimit: 300 }); await syncNow(); });
await onPc(pcB, async () => { await syncNow(); await saveSettings({ historyLimit: 900 }); await syncNow(); }, -3600e3);
await onPc(pcA, syncNow);
eq('horloges décalées : le dernier changement gagne', [(await onPc(pcA, getSettings)).historyLimit, (await onPc(pcB, getSettings)).historyLimit], [900, 900]);

// Une vignette rafraîchie ne date pas la liste : elle ne passe pas devant un ajout fait sur l'autre PC.
await onPc(pcA, async () => { await saveSettings({ favUsers: [{ id: 1, name: 'un' }] }); await syncNow(); });
await onPc(pcB, syncNow);
await onPc(pcA, async () => { await saveSettings({ favUsers: [{ id: 1, name: 'un' }, { id: 2, name: 'deux' }] }); await syncNow(); });
await onPc(pcB, () => saveSettings({ favUsers: [{ id: 1, name: 'un', thumb: 'https://tr.rbxcdn.com/x' }] }));
await onPc(pcB, syncNow);
const fb = (await onPc(pcB, getSettings)).favUsers;
eq('vignette rafraîchie ici, joueur ajouté là-bas : l’ajout arrive, la vignette reste', [fb.map(u => u.id), fb[0].thumb], [[1, 2], 'https://tr.rbxcdn.com/x']);

// Le service worker s'endort, ou la synchro refuse (quota) : rien n'est perdu, ça repart au réveil.
await onPc(pcA, () => saveSettings({ pollSeconds: 90 }));
cloud.fail = true;
await onPc(pcA, () => syncNow().catch(() => {}));
eq('synchro en échec : le changement reste à envoyer', [(await onPc(pcA, () => chrome.storage.local.get('cfgDirty'))).cfgDirty, cloud.mem['cfg:pollSeconds'].v], [true, 60]);
cloud.fail = false;
await onPc(pcA, syncNow);
eq('… et part au réveil suivant', [(await onPc(pcA, () => chrome.storage.local.get('cfgDirty'))).cfgDirty, cloud.mem['cfg:pollSeconds'].v], [false, 90]);

// Un changement fait pendant qu'une synchro tourne n'est jamais écrasé par elle (le verrou).
await onPc(pcB, async () => {
  const run = syncNow();
  const save = saveSettings({ lang: 'en' });
  await Promise.all([run, save]);
});
eq('changement pendant une synchro : gardé', (await onPc(pcB, getSettings)).lang, 'en');
await wait(1700);                               // l'envoi groupé (1,5 s) part de lui-même
eq('… et envoyé tout seul après 1,5 s', cloud.mem['cfg:lang'].v, 'en');

// Une très longue liste passe compressée ; une valeur mal formée dans la synchro est ignorée.
const many = Array.from({ length: 400 }, (_, i) => ({ id: 1000 + i, name: 'joueur_' + i, at: 1733000000000 + i }));
await onPc(pcA, async () => { await saveSettings({ ignoredUsers: many }); await syncNow(); });
eq('400 joueurs ignorés : compressés sous 8 Ko', [typeof cloud.mem['cfg:ignoredUsers'].z, JSON.stringify(cloud.mem['cfg:ignoredUsers']).length < 8000], ['string', true]);
await onPc(pcB, syncNow);
eq('… et retrouvés à l’identique sur B', (await onPc(pcB, getSettings)).ignoredUsers.length, 400);
cloud.mem['cfg:lang'] = { garbage: true };
await onPc(pcB, syncNow);
eq('valeur illisible dans la synchro : ignorée, rien ne casse', (await onPc(pcB, getSettings)).lang, 'en');

// Couper la synchro sur B : plus rien n'en sort ni n'y entre.
await onPc(pcB, () => saveSettings({ syncDevices: false }));
await onPc(pcB, () => sync.leaveSync());
await onPc(pcA, async () => { await saveSettings({ historyLimit: 123 }); await syncNow(); });
await onPc(pcB, syncNow);
eq('synchro coupée sur B : il ne reçoit plus', (await onPc(pcB, getSettings)).historyLimit !== 123, true);

/* ------------------------- cas trouvés à la relecture ------------------------- */
await onPc(pcB, async () => { await saveSettings({ syncDevices: true }); await syncNow(); });
await onPc(pcA, syncNow);

// Deux ajouts dans la même liste, sur deux PC, avant que l'un ait vu l'autre : les deux restent.
await onPc(pcA, () => saveSettings({ favUsers: [] }));
await onPc(pcA, syncNow); await onPc(pcB, syncNow);
await onPc(pcA, () => saveSettings(cur => ({ favUsers: [...cur.favUsers, { id: 11, name: 'onze' }] })));
await onPc(pcB, () => saveSettings(cur => ({ favUsers: [...cur.favUsers, { id: 22, name: 'vingt-deux' }] })));
await onPc(pcA, syncNow); await onPc(pcB, syncNow); await onPc(pcA, syncNow);
const ids = async (pc) => (await onPc(pc, getSettings)).favUsers.map(u => u.id).sort();
eq('deux ajouts simultanés dans les favoris : les deux gardés', [await ids(pcA), await ids(pcB)], [[11, 22], [11, 22]]);

// Les deux envoient au même instant (la synchro garde la dernière écriture) : l'ajout écrasé revient au tour suivant.
await onPc(pcA, () => saveSettings(cur => ({ favUsers: [...cur.favUsers, { id: 33, name: 'trente-trois' }] })));
await onPc(pcB, () => saveSettings(cur => ({ favUsers: [...cur.favUsers, { id: 44, name: 'quarante-quatre' }] })));
const snapshot = structuredClone(cloud.mem);
await onPc(pcA, syncNow);                         // A écrit [11,22,33]…
cloud.mem = snapshot;                             // … mais B avait lu avant, et l'écrase
await onPc(pcB, syncNow);                         // B écrit [11,22,44]
await onPc(pcA, syncNow); await onPc(pcB, syncNow);
eq('deux envois au même instant : aucun ajout perdu', [await ids(pcA), await ids(pcB)], [[11, 22, 33, 44], [11, 22, 33, 44]]);

// Un retrait se propage, un ajout fait en même temps ailleurs reste.
await onPc(pcA, () => saveSettings(cur => ({ favUsers: cur.favUsers.filter(u => u.id !== 11) })));
await onPc(pcB, () => saveSettings(cur => ({ favUsers: [...cur.favUsers, { id: 55, name: 'cinquante-cinq' }] })));
await onPc(pcA, syncNow); await onPc(pcB, syncNow); await onPc(pcA, syncNow);
eq('retrait ici, ajout là-bas : les deux appliqués', [await ids(pcA), await ids(pcB)], [[22, 33, 44, 55], [22, 33, 44, 55]]);

// Remise à zéro sur B (la synchro s'y coupe), puis réactivation : A n'est pas effacé, B reprend tout.
await onPc(pcB, () => state.replaceSettings({}));
await onPc(pcB, async () => { await saveSettings({ syncDevices: true }); await syncNow(); });
await onPc(pcA, syncNow);
eq('remise à zéro puis réactivation : rien d’effacé ailleurs', [await ids(pcA), await ids(pcB), (await onPc(pcB, getSettings)).historyLimit === (await onPc(pcA, getSettings)).historyLimit], [[22, 33, 44, 55], [22, 33, 44, 55], true]);

// Une très longue liste aux pseudos non latins (le navigateur compte en octets) : découpée, et les autres réglages passent.
let seed = 7;
const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const wide = Array.from({ length: 500 }, (_, i) => ({ id: 5000 + rnd(9e8), name: Array.from({ length: 12 }, () => String.fromCodePoint(0x4e00 + rnd(20000))).join(''), at: 1733000000000 + rnd(9e9) }));
await onPc(pcA, async () => { await saveSettings({ ignoredUsers: wide, pollSeconds: 120 }); await syncNow(); });
const oversized = Object.entries(cloud.mem).filter(([k, v]) => new TextEncoder().encode(k + JSON.stringify(v)).length > 8192);
eq('liste non latine : aucune clé au-dessus de 8 192 octets', oversized.map(([k]) => k), []);
eq('… découpée en morceaux', Number(cloud.mem['cfg:ignoredUsers']?.zp) > 1, true);
await onPc(pcB, syncNow);
const bw = await onPc(pcB, getSettings);
eq('… retrouvée en entier sur B, avec le reste', [bw.ignoredUsers.length, bw.ignoredUsers[499].name, bw.pollSeconds], [500, wide[499].name, 120]);
// Le morceau principal arrivé, pas encore les autres : on attend, rien n'est adopté ni renvoyé de travers.
const head = cloud.mem['cfg:ignoredUsers'], part0 = cloud.mem['cfg:ignoredUsers#0'];
await onPc(pcA, async () => { await saveSettings({ ignoredUsers: wide.slice(0, 450) }); await syncNow(); });
const newHead = cloud.mem['cfg:ignoredUsers'];
cloud.mem['cfg:ignoredUsers#0'] = part0;          // B reçoit la tête neuve avec un vieux morceau
await onPc(pcB, syncNow);
eq('morceaux pas encore tous arrivés : B garde l’ancienne liste', (await onPc(pcB, getSettings)).ignoredUsers.length, 500);
await onPc(pcA, syncNow);                         // A renvoie : la synchro redevient complète
cloud.mem['cfg:ignoredUsers'] = newHead;
await onPc(pcA, async () => { await saveSettings({ ignoredUsers: wide.slice(0, 449) }); await syncNow(); });
await onPc(pcB, syncNow);
eq('… puis prend la bonne quand tout est là', (await onPc(pcB, getSettings)).ignoredUsers.length, 449);
// La liste redevient courte : ses morceaux sont retirés.
await onPc(pcA, async () => { await saveSettings({ ignoredUsers: [] }); await syncNow(); });
eq('liste vidée : plus aucun morceau dans la synchro', Object.keys(cloud.mem).filter(k => k.includes('#')), []);
void head;

/* ----------------------------- ancien format ----------------------------- */
{
  const c2 = area('sync2'), pcC = area('C');
  globalThis.chrome.storage.sync = c2;
  const old = JSON.stringify({ lang: 'de', pollSeconds: 75 });
  c2.mem = { cfgMeta: { n: 2, at: Date.now() - 1000, dev: 'vieux' }, cfg0: old.slice(0, 10), cfg1: old.slice(10), notifSync: {} };
  await onPc(pcC, async () => { await saveSettings({ syncDevices: true }); await syncNow(); });
  const c = await onPc(pcC, getSettings);
  eq('ancien format : ses réglages sont repris', [c.lang, c.pollSeconds], ['de', 75]);
  eq('… convertis en une clé par réglage, l’ancien effacé', [c2.mem['cfg:lang']?.v, 'cfgMeta' in c2.mem, 'cfg0' in c2.mem, 'notifSync' in c2.mem], ['de', false, false, false]);
  globalThis.chrome.storage.sync = cloud;
}

/* ----------------------------- notifications ----------------------------- */
{
  const on = { syncDevices: true };
  await onPc(pcA, () => sync.shareNotifs(['ronote:inbound:1'], on));
  eq('notification montrée sur A : B ne la sonne pas', (await onPc(pcB, () => sync.notifiedElsewhere(on))).has('ronote:inbound:1'), true);
  eq('… A ne se bloque pas lui-même', (await onPc(pcA, () => sync.notifiedElsewhere(on))).has('ronote:inbound:1'), false);
  // B ferme la notification : A reçoit le changement de la clé de B et la retire de son écran.
  const keyB = 'notif:' + (await onPc(pcB, () => chrome.storage.local.get('deviceId'))).deviceId;
  const before = structuredClone(cloud.mem[keyB] || {});
  await onPc(pcB, () => sync.shareNotifs(['ronote:inbound:1'], on, true));
  const closed = await onPc(pcA, () => sync.closedElsewhere({ [keyB]: { oldValue: before, newValue: cloud.mem[keyB] } }, 'sync'));
  eq('fermée sur B : A la retire', closed, ['ronote:inbound:1']);
  eq('chaque PC écrit sa propre clé', Object.keys(cloud.mem).filter(k => k.startsWith('notif:')).length, 2);
  // Deux fermetures au même instant sur A : les deux arrivent.
  await onPc(pcA, () => Promise.all([sync.shareNotifs(['ronote:inbound:7'], on, true), sync.shareNotifs(['ronote:inbound:8'], on, true)]));
  const keyA = 'notif:' + (await onPc(pcA, () => chrome.storage.local.get('deviceId'))).deviceId;
  eq('deux fermetures simultanées : aucune perdue', [cloud.mem[keyA]?.['ronote:inbound:7']?.done, cloud.mem[keyA]?.['ronote:inbound:8']?.done], [1, 1]);
  // La clé d'un PC parti depuis plus de 3 h est retirée par le suivant qui note une notification.
  cloud.mem['notif:vieuxpc'] = { 'ronote:inbound:9': { at: Date.now() - 4 * 3600e3 } };
  await onPc(pcA, () => sync.shareNotifs(['ronote:inbound:2'], on));
  eq('… la clé d’un PC parti est nettoyée', 'notif:vieuxpc' in cloud.mem, false);
}

/* ------- 14 déc. : ce qui voyage se choisit, et un PC en ancienne version suit toujours ------- */
{
  const pcC = area('C'), pcD = area('D');
  for (const k of Object.keys(cloud.mem)) delete cloud.mem[k];
  // C : à jour, coupe la synchro des listes. D : « ancienne version » = tout synchronisé (les défauts).
  await onPc(pcC, async () => { await saveSettings({ syncDevices: true, syncLists: false, lang: 'en', favUsers: [{ id: 1, name: 'c' }] }); await syncNow(); });
  eq('liste coupée : la liste de C ne part pas, ses réglages oui', ['cfg:favUsers' in cloud.mem, cloud.mem['cfg:lang']?.v], [false, 'en']);
  eq('les nouveaux interrupteurs ne partent jamais', ['cfg:syncLists', 'cfg:syncSettings', 'cfg:syncNotifs'].filter(k => k in cloud.mem), []);
  await onPc(pcD, async () => { await saveSettings({ syncDevices: true, favUsers: [{ id: 2, name: 'd' }] }); await syncNow(); });
  await onPc(pcC, syncNow);
  const c = await onPc(pcC, getSettings), d = await onPc(pcD, getSettings);
  eq('… la liste de D n’est pas adoptée par C, les réglages de C le sont par D', [c.favUsers.map(u => u.id), d.lang], [[1], 'en']);
  // C rallume la liste : il rejoint ce que la synchro a, sans rien perdre.
  await onPc(pcC, async () => { await saveSettings({ syncLists: true }); await syncNow(); });
  await onPc(pcD, syncNow);
  const c2 = await onPc(pcC, getSettings);
  eq('liste rallumée : C reçoit celle de D', c2.favUsers.map(u => u.id).includes(2), true);
  // Notifications coupées sur C : il n'écrit rien et ignore les autres.
  const offN = { syncDevices: true, syncNotifs: false };
  await onPc(pcD, () => sync.shareNotifs(['ronote:inbound:42'], { syncDevices: true }));
  const seen = await onPc(pcC, () => sync.notifiedElsewhere(offN));
  await onPc(pcC, () => sync.shareNotifs(['ronote:inbound:43'], offN));
  eq('notifications coupées : rien lu, rien écrit', [seen.size, Object.values(cloud.mem).some(m => m && typeof m === 'object' && 'ronote:inbound:43' in m)], [0, false]);
}

Date.now = realNow;
console.log(`\n${ok} réussis, ${ko} échoués.`);
if (ko) process.exit(1);
