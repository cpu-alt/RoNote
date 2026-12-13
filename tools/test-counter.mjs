// Contre-offre : un objet du trade n'est déclaré « plus là » que si c'est sûr.
// Usage : node tools/test-counter.mjs
import { adopt, adoptTradable, pinInstances } from '../src/common/counter-match.js';

let passed = 0, failed = 0;
const check = (label, ok) => { if (ok) { passed++; console.log('  ✓ ' + label); } else { failed++; console.error('  ✗ ' + label); } };

console.log('\nRetrouver le trade dans l\'inventaire');
{
  const inv = [{ uaid: 11, assetId: 100, serial: 5 }, { uaid: 12, assetId: 100, serial: 9 }, { uaid: 13, assetId: 200 }];
  // Le bug : inventaire tronqué (plus de 500 objets) ou bundle absent de l'API
  // des collectibles : l'objet était déclaré parti alors qu'il était là.
  const r = adopt([{ uaid: 99, assetId: 300, name: 'Dominus' }], { items: inv, complete: false });
  check('inventaire incomplet : non retrouvé ≠ parti', !r[0].gone && r[0].unsure);
  // Inventaire v2 : les visages (bundles) y sont, sous leur identifiant d'exemplaire UUID.
  const face = { uaid: '0e07e2fe-1919-4200-a856-7b85e5591d35', assetId: 0, bundleId: 77, serial: null };
  check('visage (bundle) retrouvé par son exemplaire v2', adopt([{ ...face, uaid: '0e07e2fe-1919-4200-a856-7b85e5591d35' }], { items: [...inv, face], complete: true })[0] === face);
  check('visage d’un trade v1 retrouvé par son bundle', adopt([{ uaid: 5, assetId: 0, bundleId: 77 }], { items: [...inv, face], complete: true })[0] === face);
  check('visage absent d’une liste complète : parti', adopt([{ uaid: 'x', bundleId: 77 }], { items: inv, complete: true })[0].gone === true);
  const twoFaces = adopt([{ uaid: 1, bundleId: 77 }, { uaid: 2, bundleId: 77 }],
    { items: [face, { ...face, uaid: 'aaaaaaaa-1919-4200-a856-7b85e5591d35' }], complete: true });
  check('deux exemplaires du même visage : deux objets distincts', twoFaces[0].uaid !== twoFaces[1].uaid && !twoFaces.some(f => f.gone));
  check('inventaire complet et Roblox confirme l\'absence : parti',
    adopt([{ uaid: 99, assetId: 300 }], { items: inv, complete: true, absent: ['a300'] })[0].gone === true);
  check('inventaire complet sans l\'objet : parti', adopt([{ uaid: 99, assetId: 300 }], { items: inv, complete: true })[0].gone === true);
  check('série en texte (v2) contre série en nombre', adopt([{ uaid: 'x', assetId: 100, serial: '9' }], { items: inv })[0].uaid === 12);
  check('assetId en texte retrouvé', adopt([{ uaid: 'x', assetId: '200' }], { items: inv })[0].uaid === 13);
  check('uaid en texte retrouvé exactement', adopt([{ uaid: '11', assetId: 100 }], { items: inv })[0].uaid === 11);
  const two = adopt([{ uaid: 'v2a', assetId: 100 }, { uaid: 12, assetId: 100 }], { items: inv });
  check('un doublon ne vole pas l\'exemplaire exact de l\'autre', two[0].uaid === 11 && two[1].uaid === 12);
  check('ancien format (tableau) toujours accepté', adopt([{ uaid: 13, assetId: 200 }], inv)[0].uaid === 13);
  check('inventaire vide et non vérifié : rien ne change', !adopt([{ uaid: 1, assetId: 1 }], { items: [] })[0].gone);
  // 2 dec. : l'exemplaire le plus recent est le premier de l'inventaire v2, et c'est
  // celui qui sort d'un trade, donc le plus souvent en hold. Le prendre faisait refuser
  // toute la contre-offre (« One or more items in the trade are invalid »).
  const held = [{ uaid: 'h1', assetId: 400, onHold: true }, { uaid: 'h2', assetId: 400 }];
  check('doublon en hold : on prend l’exemplaire libre',
    adopt([{ uaid: 7, assetId: 400 }], { items: held, complete: true })[0].uaid === 'h2');
  check('serie demandee en hold : un libre plutot qu’un refus de Roblox',
    adopt([{ uaid: 7, assetId: 400, serial: 3 }],
      { items: [{ uaid: 'h3', assetId: 400, serial: 3, onHold: true }, ...held], complete: true })[0].uaid === 'h2');
  check('tous en hold : l’objet reste, marque en hold (l’editeur bloque l’envoi)',
    adopt([{ uaid: 7, assetId: 400 }], { items: [held[0]], complete: true })[0].onHold === true);
  // Remplissage auto (nouveau trade) : un objet en hold n'est jamais mis dans le trade.
  const af = adoptTradable([{ assetId: 400 }, { assetId: 400 }], { items: held, complete: true });
  check('remplissage auto : deux demandés, un libre, un en hold : seul le libre entre',
    af.items.map(i => i.uaid).join() === 'h2' && af.held.map(i => i.uaid).join() === 'h1');
  check('remplissage auto : tout en hold : rien n’entre, tout est signalé',
    adoptTradable([{ assetId: 400 }], { items: [held[0]], complete: true }).items.length === 0);

  const again = adopt(adopt([{ uaid: 99, assetId: 300 }], { items: inv }), { items: [...inv, { uaid: 99, assetId: 300 }] });
  check('rechargé : l\'état « non vérifié » s\'efface', again[0].uaid === 99 && !again[0].unsure);
}

// 13 déc. : l'exemplaire EXACT. Trois copies du même objet : celle du trade est partie, les deux autres ne la remplacent pas.
{
  const A = 'aaaaaaaa-0000-4000-8000-000000000001', B = 'aaaaaaaa-0000-4000-8000-000000000002', C = 'aaaaaaaa-0000-4000-8000-000000000003';
  const inv = { complete: true, items: [{ uaid: B, assetId: 500 }, { uaid: C, assetId: 500 }] };
  const pinned = pinInstances([{ uaid: 77, assetId: 500 }], [{ id: A, assetId: 500, serialNumber: null }]);
  check('le trade lu en v1 reçoit son exemplaire v2', pinned[0].uaid === A);
  check('exemplaire exact parti, doublons présents : marqué parti', adopt(pinned, inv)[0].gone === true);
  check('exemplaire exact présent : gardé tel quel', adopt(pinned, { complete: true, items: [{ uaid: A, assetId: 500 }, ...inv.items] })[0].uaid === A);
  check('inventaire tronqué : non vérifié, pas parti', adopt(pinned, { complete: false, items: inv.items })[0].unsure === true);
  check('sans exemplaire connu (v1 seul) : un doublon fait encore l’affaire', adopt([{ uaid: 77, assetId: 500 }], inv)[0].uaid === B);
  const serials = pinInstances([{ uaid: 1, assetId: 500 }, { uaid: 2, assetId: 500, serial: 9 }],
    [{ id: A, assetId: 500, serialNumber: 9 }, { id: B, assetId: 500, serialNumber: 4 }]);
  check('la série choisit son exemplaire avant un objet sans série', serials[1].uaid === A && serials[0].uaid === B);
  check('sans détail v2, rien ne change', pinInstances([{ uaid: 77, assetId: 500 }], null)[0].uaid === 77);
}

console.log(`\n${passed} ok, ${failed} échec(s)`);
if (failed) process.exit(1);
