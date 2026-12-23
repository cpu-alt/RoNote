// Le code 2FA automatique (src/common/totp.js) : vecteurs officiels de la RFC 6238 (SHA-1),
// lecture de la clé collée, et le coffre : bon mot de passe → la clé, mauvais → null.
// Deux faux stockages (local, sync) : `syncDown` fait échouer la synchro comme un quota plein.
const area = (name) => ({ mem: {}, async get(k) { if (k === null) return structuredClone(this.mem); return k in this.mem ? { [k]: structuredClone(this.mem[k]) } : {}; },
  async set(o) { if (name === 'sync' && globalThis.syncDown) throw new Error('QUOTA'); Object.assign(this.mem, structuredClone(o)); },
  async remove(k) { for (const x of [k].flat()) delete this.mem[x]; } });
globalThis.chrome = { storage: { local: area('local'), sync: area('sync'), session: area('session') } };
const { parseSecret, totp, seal, unseal, secondsLeft, vaultOf, saveVault, dropVault, codeFromPassword, secretFromPassword, otpauthUrl,
  keepChoice, setKeepChoice, keepSlide, setKeepSlide, useOpen, openSecret, openUntil, lockAll, listVaults, placeVaults, unlock, massSecret, releaseMass } = await import('../src/common/totp.js');
const { local, sync } = globalThis.chrome.storage;

let ok = 0, ko = 0;
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { ok++; console.log('  ✓', name); } else { ko++; console.log('  ✗', name, '→', got, '≠', want); }
};

// « 12345678901234567890 » en base32 ; la RFC donne 8 chiffres, on garde les 6 derniers.
const RFC = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
for (const [s, want] of [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130']]) {
  eq(`RFC 6238 à t=${s}`, await totp(RFC, s * 1000), want);
}

eq('clé en minuscules avec espaces', parseSecret('gezd gnbv gy3t qojq gezd gnbv gy3t qojq'), RFC);
eq('lien otpauth://', parseSecret(`otpauth://totp/Roblox:moi?secret=${RFC}&issuer=Roblox`), RFC);
eq('clé trop courte refusée', parseSecret('ABCDEF'), '');
eq('caractère hors base32 refusé', parseSecret('GEZDGNBVGY3TQOJ1GEZDGNBV'), '');
eq('secondes restantes', secondsLeft(61000), 29);

const box = await seal(RFC, 'un mot de passe solide');
eq('bon mot de passe', await unseal(box, 'un mot de passe solide'), RFC);
eq('mauvais mot de passe', await unseal(box, 'un mot de passe solidE'), null);
eq('rien en clair dans le coffre', JSON.stringify(box).includes(RFC), false);
// Un coffre enregistré par la 2.19.12, figé ici : chaque mise à jour doit encore l'ouvrir. Si ce test casse,
// les utilisateurs perdraient leur code automatique à la mise à jour : ajouter une conversion, pas changer ce coffre.
const OLD_BOX = { v: 1, iter: 600000, salt: 'TSHgxgzS02hCLHLBbRWsZw==', iv: 'CL4Cu8EUfq5/xzUQ', ct: 'kWkXpGzN0zstgr5iptwJO5Y+O/3lklie1InFO1aGfLn1YxX9TRFpHhMe1eciPngo' };
eq('mise à jour : un coffre de la 2.19.12 s’ouvre toujours', await unseal(OLD_BOX, 'coffre de la 2.19.12'), RFC);

// Le coffre : un seul endroit à la fois, une clé par compte.
const K = (id) => 'autoCode:' + id;
eq('pas de coffre', await vaultOf(7), null);
eq('sur tous mes PC → synchro', await saveVault(7, 'moi', box, true), true);
eq('… rangé dans sync', !!sync.mem[K(7)] && !local.mem[K(7)], true);
eq('… lu comme synchronisé', (await vaultOf('7')).synced, true);
eq('le code depuis le mot de passe', await codeFromPassword(7, 'un mot de passe solide'), await totp(RFC));
eq('mauvais mot de passe → null', await codeFromPassword(7, 'faux'), null);
eq('vers le téléphone : la clé, seulement avec le bon mot de passe', [await secretFromPassword(7, 'un mot de passe solide'), await secretFromPassword(7, 'faux')], [RFC, null]);
eq('… le lien du QR redonne la même clé', parseSecret(otpauthUrl(RFC, 'moi & toi')), RFC);
eq('ce PC seulement → local', await saveVault(7, 'moi', box, false), false);
eq('… retiré de la synchro', !sync.mem[K(7)] && !!local.mem[K(7)], true);
globalThis.syncDown = true;
eq('synchro en panne → gardé ici', await saveVault(8, 'autre', box, true), false);
eq('… et lisible', (await vaultOf(8))?.synced, false);
globalThis.syncDown = false;
eq('un compte n’écrase pas l’autre', !!(await vaultOf(7)) && !!(await vaultOf(8)), true);
// Deux PC : la synchro apporte un coffre plus récent, fait avec un autre mot de passe ; le vieux mot de passe marche encore.
sync.mem[K(7)] = { box: await seal(RFC, 'mot de passe du PC B'), name: 'moi', at: Date.now() + 5 };
eq('les deux ont un coffre : le plus récent gagne', (await vaultOf(7)).synced, true);
eq('… le mot de passe de l’autre PC marche', await codeFromPassword(7, 'mot de passe du PC B'), await totp(RFC));
eq('… celui d’ici aussi (sa copie locale)', await codeFromPassword(7, 'un mot de passe solide'), await totp(RFC));
// 14 déc. : Réglages › Synchronisation range tous les coffres d'un coup, tels quels (toujours chiffrés).
eq('la liste des coffres : un par compte, la copie la plus récente', (await listVaults()).map(v => [v.userId, v.synced]).sort(), [[7, true], [8, false]]);
eq('tous sur ce PC : 1 déplacé', await placeVaults(false), 1);
eq('… plus rien dans la synchro, le coffre récent gardé', [Object.keys(sync.mem).filter(k => k.startsWith('autoCode:')).length, await codeFromPassword(7, 'mot de passe du PC B')], [0, await totp(RFC)]);
eq('tous sur tous mes PC : 2 déplacés, lisibles', [await placeVaults(true), (await listVaults()).every(v => v.synced)], [2, true]);
// Garder déverrouillé : le bon mot de passe ouvre la clé en mémoire de session, selon le choix.
const { session } = globalThis.chrome.storage;
eq('déverrouillé : par défaut jusqu’à la fermeture du navigateur', [await keepChoice(), await openSecret(7), await openUntil(7)], ['session', RFC, 0]);
eq('… jamais dans le stockage du disque', JSON.stringify(local.mem).includes(RFC) || JSON.stringify(sync.mem).includes(RFC), false);
await setKeepChoice('1h');
const u = await openUntil(7);
eq('passer à 1 h raccourcit aussi la clé déjà ouverte', u > Date.now() + 3500e3 && u <= Date.now() + 3600e3, true);
// Prolonger à chaque code : un code rempli fait repartir l'heure ; sans l'option, l'heure ne bouge pas.
session.mem['autoCodeOpen:7'].until = Date.now() + 60e3;
await useOpen(7);
eq('sans « prolonger », remplir un code ne repousse rien', session.mem['autoCodeOpen:7'].until < Date.now() + 61e3, true);
await setKeepSlide(true);
await useOpen(7);
eq('avec « prolonger », 1 h repart du dernier code', [await keepSlide(), (await openUntil(7)) > Date.now() + 3500e3], [true, true]);
await setKeepSlide(false);
session.mem['autoCodeOpen:7'].until = Date.now() - 1;
eq('expirée : refermée et effacée', [await openSecret(7), 'autoCodeOpen:7' in session.mem], [null, false]);
await codeFromPassword(7, 'faux');
eq('un mauvais mot de passe n’ouvre rien', await openSecret(7), null);
await codeFromPassword(7, 'mot de passe du PC B');
await lockAll();
eq('Verrouiller referme tout', await openSecret(7), null);
await setKeepChoice('off');
await codeFromPassword(7, 'mot de passe du PC B');
eq('« Non » : rien ne reste ouvert', await openSecret(7), null);
eq('« Non » : même pendant un Mass send, la clé n’est pas gardée', [(await unlock(7, 'mot de passe du PC B', { mass: true })).open, await massSecret(7)], [false, null]);
await setKeepChoice('15m');
eq('mot de passe tapé pendant un Mass send : gardé pour RoNote et pour l’envoi', [(await unlock(7, 'mot de passe du PC B', { mass: true })).open, await massSecret(7)], [true, RFC]);
session.mem['autoCodeOpen:7'].until = Date.now() - 1;
eq('… la durée passe : l’envoi a encore son code, le reste est refermé', [await openSecret(7), await massSecret(7)], [null, RFC]);
await releaseMass();
eq('… envoi fini : plus rien', await massSecret(7), null);
eq('mot de passe faux : rien ne s’ouvre', await unlock(7, 'faux', { mass: true }), null);
await setKeepChoice('session');
await codeFromPassword(7, 'mot de passe du PC B');
await dropVault(7);
eq('retirer efface ici et dans la synchro, et referme', [!!local.mem[K(7)], !!sync.mem[K(7)], await vaultOf(7), await openSecret(7)], [false, false, null, null]);
eq('… sans toucher l’autre compte', !!(await vaultOf(8)), true);

console.log(`\n${ok} réussis, ${ko} échoués.`);
if (ko) process.exit(1);
