import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { pageDetail, samePageOffers, analyzePage, addKnownInstances, demandOf, demandAverage, rankScore, goneItems } from '../src/common/page-trade.js';

// Trade ouvert : un objet parti de l'inventaire de son propriétaire (pointillés rouges sur la page).
{
  const inv = [{ assetId: 1, serialNumber: 12 }, { assetId: 2, serialNumber: null }, { bundleId: 9 }];
  assert.deepEqual(goneItems([{ assetId: 1, serial: '12' }, { assetId: 1, serial: '13' }], inv), [false, true], 'a known serial must be the same copy');
  assert.deepEqual(goneItems([{ assetId: 2 }, { assetId: 2 }], inv), [false, true], 'without serial, enough copies are needed');
  assert.deepEqual(goneItems([{ bundleId: 9 }, { assetId: 3 }, { name: 'X' }], inv), [false, true, false], 'bundles count, an item read by name is never gone');
  assert.deepEqual(goneItems([{ assetId: 1 }, { assetId: 1, serial: '12' }], inv), [true, false], 'serials reserve their copy first');
  // 13 déc. : l'exemplaire exact (détail v2 du trade). Le propriétaire garde deux autres copies : le trade est mort quand même.
  const A = 'aaaaaaaa-0000-4000-8000-000000000001', B = 'aaaaaaaa-0000-4000-8000-000000000002', C = 'aaaaaaaa-0000-4000-8000-000000000003';
  const copies = [{ id: B, assetId: 5 }, { id: C, assetId: 5 }];
  assert.deepEqual(goneItems([{ assetId: 5 }], copies), [false], 'without the exact copy, any copy counts (old behaviour)');
  assert.deepEqual(goneItems([{ assetId: 5 }], copies, [{ id: A, assetId: 5 }]), [true], 'the exact copy left: gone, whatever the other copies');
  assert.deepEqual(goneItems([{ assetId: 5 }, { assetId: 5 }], copies, [{ id: A, assetId: 5 }, { id: B, assetId: 5 }]).filter(Boolean).length, 1, 'two copies in the trade, one left');
  assert.deepEqual(goneItems([{ assetId: 5, uaid: B }, { assetId: 5 }], copies), [false, false], 'a pinned copy reserves its inventory entry, the other still finds C');
}

import { analyze, netRobux, resolveItem } from '../src/common/analysis.js';

// 18 déc. : l'ancien asset d'un visage que la table v3 ne cote plus se retrouve par le pont (trade ads : demander un visage).
{
  const cat = { assets: {}, bundles: { 900: ['Super Super Happy Face', 'SSHF', 104664, 55000] }, faceOf: { 900: '300' }, bundleOf: { 300: '900' } };
  const i = resolveItem({ assetId: 300 }, cat);
  assert.equal(i.bundleId, 900, 'old face asset id resolves to its bundle');
  assert.equal(i.name, 'Super Super Happy Face');
  assert.equal(resolveItem({ assetId: 301 }, cat).bundleId, 0, 'an unknown asset stays unknown');
}

// La demande Neuronal : note du classement, N/A pour un projected ou un petit objet.
{
  const table = { days: 30, rated: 1965, min_value: 1000, items: { 10159600649: [5904, 1, 5], 77: [3, 1500, 1] } };
  assert.deepEqual(demandOf(table, { assetId: 10159600649, value: 32000 }), { of: 1965, days: 30, n: 5904, rank: 1, score: 5 });
  assert.deepEqual(demandOf(table, { assetId: 5, value: 9000, projected: true }), { na: 'projected' });
  assert.deepEqual(demandOf(table, { assetId: 5, value: 200 }), { na: 'small' });
  assert.equal(demandOf(table, { assetId: 5, value: 5000 }).score, 1, 'valued item never traded: lowest demand');
  assert.equal(demandOf(table, { assetId: 5 }), null, 'unknown price: no demand');
  assert.equal(demandOf(null, { assetId: 77, value: 2000 }), null);
  // Rang 1500 sur 1965 : part 0,763 → 1,6 ; « High » (4) descend donc à 4 + (1,6 − 3) / 4 = 3,7.
  assert.deepEqual(demandOf(table, { assetId: 77, value: 2000, demand: 3 }),
    { of: 1965, days: 30, n: 3, rank: 1500, roli: 3, score: 3.7 }, "Rolimon's demand first, refined by Neuronal");
  assert.deepEqual(demandOf(table, { assetId: 6, value: 2000, demand: 3 }), { roli: 3, score: 4 }, 'not ranked: Rolimon alone');
  assert.equal(demandOf(table, { assetId: 10159600649, value: 32000, demand: 4 }).score, 5, 'never above 5');
  assert.deepEqual(demandOf(null, { assetId: 9, value: 2000, demand: 0 }), { roli: 0, score: 1 }, 'works without Neuronal');
  assert.equal(demandOf(table, { assetId: 77, value: 2000, demand: -1 }).score, 1.6, 'no Rolimon demand: Neuronal rank');
  assert.equal(demandOf({ ...table, items: { 158380697314856: [525, 65, 5] } },
    { assetId: 0, bundleId: 158380697314856, legacyAssetId: 494291269, value: 70000, demand: -1 }).score, 4.8, 'faces: found by bundle id');
  // La courbe : les anciens paliers restent la note arrondie, entre eux la note glisse.
  assert.deepEqual([1, 50, 197, 393, 590, 1081, 1572, 1965].map(r => rankScore(r, 1965)), [5, 4.9, 4.5, 4, 3.5, 2.5, 1.5, 1]);
  assert.equal(rankScore(1, 1), 5);
  assert.equal(demandAverage([{ demand: { score: 5 }, value: 30000 }, { demand: { score: 1 }, value: 1000 },
    { demand: { na: 'small' }, value: 200 }]), 4.9, 'average weighted by value, N/A left out');
  assert.equal(demandAverage([{ demand: { na: 'small' }, value: 200 }]), null);
}

const page = { tradeId: '42', sides: [
  { userIds: [2], items: [{ assetId: 20 }] },
  { userIds: [1], items: [{ assetId: 10 }] }
] };
const detail = pageDetail(page, 1);
assert.equal(detail.offers[1].user.id, 1);
assert.equal(pageDetail(page, 3), null);
assert.equal(pageDetail({ sides: [page.sides[0], page.sides[0]] }, 2), null);
assert.equal(pageDetail({ sides: [{ ...page.sides[0], userIds: [1, 2] }, page.sides[1]] }, 1), null);
assert.equal(pageDetail({ sides: [{ ...page.sides[0], items: [{ assetId: -1 }] }, page.sides[1]] }, 1), null);
const captured = { offers: detail.offers.map((o, i) => ({ ...o, robux: 100,
  userAssets: o.userAssets.map(a => ({ ...a, recentAveragePrice: i ? 100 : 90 })) })) };
assert.equal(samePageOffers(detail, captured), true);
assert.equal(samePageOffers(detail, { offers: [captured.offers[0], captured.offers[0]] }), false);
assert.equal(samePageOffers(detail, { offers: captured.offers.map(o => ({ ...o, userAssets: [] })) }), false);
const a = analyze({ ...captured, offers: captured.offers.map(o => ({ ...o, robux: 0 })) }, 1);
assert.equal(a.deltaRap, -10);
assert.equal(a.pctRap, -10);
assert.equal(a.hasValues, false);
assert.deepEqual([1, 2, 5, 10].map(netRobux), [0, 1, 3, 7], 'Robux tax always produces whole Robux');
const labeled = { sides: [
  { role: 'get', items: [{assetId:20,rap:900}], userIds: [], rapTotal: 1336, robux:436,robuxNet:true },
  { role: 'give', items: [{assetId:10,rap:1000}], userIds: [], rapTotal:1000 }
] };
const ld = pageDetail(labeled, null);
assert.equal(ld.mine, 1, 'headings determine ownership, never column order');
const la = analyzePage(labeled, ld, {ready:true,assets:{10:['a','',1,1200],20:['b','',1,1400]}});
assert.equal(la.deltaRap, 336);
assert.equal(la.deltaValue, 636, 'net Robux are added once');
assert.equal(la.valueAvailable, true);
const lr = analyzePage(labeled, ld, {ready:true,ru:true,assets:{10:['a','',1,1200,0,0,0,0,1500],20:['b','',1,1400]}});
assert.deepEqual([lr.showRu, lr.pageTotalsRu, lr.pageItems[1][0].ru], [true, [1400 + 436, 1500], 1500], 'RoUtility : totals and items');
assert.equal(analyzePage(labeled,ld,null).rapAvailable, true);
assert.equal(analyzePage(labeled,ld,null).valueAvailable, false);
const withIds = { offers: ld.offers.map((o, index) => ({ ...o, userAssets: o.userAssets.map(i => ({ ...i, id: 900 + index, serialNumber: 123 + index })) })) };
const identity = analyzePage(labeled, ld, null, withIds);
assert.equal(identity.pageItems[0][0].instances[0].uaid, 900, 'UAIDs retain displayed side order');
assert.equal(identity.pageItems[1][0].instances[0].serial, 124);
const noSerialDetails = { offers: withIds.offers.map(o => ({ ...o, userAssets: o.userAssets.map(i => ({ ...i, serialNumber: null })) })) };
assert.equal(analyzePage(labeled, ld, null, noSerialDetails).pageItems[0][0].matchedUaid, 900, 'copy ID available without serial from matched trade');
assert.equal(analyzePage(labeled, ld, null).pageItems[0][0].matchedUaid, null, 'no guessed copy without matched trade');
const independentHistory = addKnownInstances(analyzePage(labeled, ld, null), [noSerialDetails]);
assert.equal(independentHistory.pageItems[0][0].matchedUaid, '900', 'unserialed copy resolved without user identity or capturedForPage');
const differentCopy = {offers:noSerialDetails.offers.map(o=>({...o,userAssets:o.userAssets.map(i=>({...i,id:i.id+10}))}))};
addKnownInstances(independentHistory, [noSerialDetails,differentCopy]);
assert.equal(independentHistory.pageItems[0][0].matchedUaid, null, 'identical baskets with different copies remain ambiguous');
const withoutOwners = analyzePage(labeled, ld, null);
addKnownInstances(withoutOwners, withIds.offers.map(o => ({ offers: [o] })));
assert.equal(withoutOwners.pageItems[0][0].instances[0].uaid, '900', 'serial history does not require complete offer matching');
assert.equal(withoutOwners.pageItems[1][0].instances[0].serial, '124');
const conflict = { offers: [{ userAssets: [{ assetId: 20, id: 901, serialNumber: 123 }] }] };
addKnownInstances(withoutOwners, [withIds, conflict]);
assert.equal(withoutOwners.pageItems[0][0].instances.length, 0, 'conflicting copy IDs are never guessed');

// Exercise the real content script: delayed requests, SPA navigation, rerenders.
class Node {
  constructor() {
    this.attrs = new Map(); this.listeners = new Map();
    this.children = []; this.dataset = {}; this.isConnected = true;
    const properties = new Map();
    this.style = { setProperty: (k,v,p) => properties.set(k,[v,p]),
      getPropertyValue: k => properties.get(k)?.[0] || '',
      getPropertyPriority: k => properties.get(k)?.[1] || '', removeProperty: k => properties.delete(k) };
  }
  get nextElementSibling() { return this.parentElement?.children[this.parentElement.children.indexOf(this)+1]; }
  get previousElementSibling() { return this.parentElement?.children[this.parentElement.children.indexOf(this)-1]; }
  get firstElementChild() { return this.children[0]; }
  get lastElementChild() { return this.children.at(-1); }
  append(...nodes) { for (const n of nodes) { n.parentElement = this; this.children.push(n); } }
  after(n) { const i = this.parentElement.children.indexOf(this); n.parentElement = this.parentElement; this.parentElement.children.splice(i + 1, 0, n); }
  prepend(...nodes) { for (const n of [...nodes].reverse()) { n.parentElement = this; this.children.unshift(n); } }
  contains(n) { return this === n || this.children.some(c => c.contains(n)); }
  getBoundingClientRect() { return { left: 0, right: 100, top: 0, bottom: 20, width: 100, height: 20 }; }
  insertBefore(n, anchor) { if(n.parentElement) n.parentElement.children = n.parentElement.children.filter(c => c !== n); n.parentElement = this; this.children.splice(this.children.indexOf(anchor), 0, n); }
  remove() { this.isConnected = false; if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(c => c !== this); }
  before(n) { this.parentElement.insertBefore(n, this); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  removeAttribute(k) { this.attrs.delete(k); }
  addEventListener(k, fn) { this.listeners.set(k, fn); }
  removeEventListener(k) { this.listeners.delete(k); }
  get childNodes() { return this.children.length ? this.children : this.textContent ? [{ nodeType: 3, textContent: this.textContent }] : []; }
  attachShadow() { this.shadow = new Node(); return this.shadow; }
}
const parent = new Node(), left = new Node(), right = new Node();
const leftPrice = new Node(), rightPrice = new Node();
left.append(leftPrice); right.append(rightPrice);
const divider = new Node(); divider.className = 'trade-divider'; divider.style.setProperty('display','block','');
parent.append(left, divider, right);
const timers = [], requests = [], docListeners = {}, globalListeners = {};
let shown = { ...page, ok: true, sides: page.sides.map((s, i) => ({ ...s, root: i ? right : left,
  items: s.items.map(item=>({...item,card:i?right:left,priceEl:i?rightPrice:leftPrice})) })) };
a.pageItems = [[{assetId:20,value:5000}],[{assetId:10,value:4000}]];
const context = vm.createContext({
  console, Intl, Date, navigator: { language: 'fr' },
  location: { pathname: '/trades', href: 'https://www.roblox.com/trades' },
  document: { documentElement: { lang: 'fr' }, head: new Node(), body: new Node(), hidden: false,
    createElement: () => new Node(), querySelectorAll: () => [], querySelector: () => null, addEventListener: (type, fn) => { docListeners[type] = fn; } },
  chrome: { runtime: { id: 'test', getURL: path => 'chrome-extension://test/' + path,
    // Le Lucky Cat a sa propre question, hors du compte des analyses.
    sendMessage: msg => msg.type === 'ronote:lucky-cat' ? Promise.resolve({ luckyCat: null })
      : new Promise(resolve => requests.push({ msg, resolve })) } },
  RoNoteOthers: { scan: () => false, alien: el => !!el?.closest?.('[data-rn]'), added: () => [], text: el => el?.textContent || '', solo: () => false },
  RoNoteDom: { readTradePage: () => shown, signatureOf: p => p.tradeId + ':' + p.sides.map(s => s.robux || 0).join(','), plain: p => p,
    phaseOf: t => /would have/i.test(t) ? 'inactive' : /gave|received/i.test(t) ? 'done' : t ? 'open' : '' },
  MutationObserver: class { observe() {} disconnect() {} }, addEventListener(type, fn) { globalListeners[type] = fn; },
  getComputedStyle: () => ({ overflowX: 'visible', overflowY: 'visible', display: 'block', flexDirection: 'row' }),
  setTimeout: fn => { timers.push(fn); return timers.length; }, setInterval: fn => { context.poll = fn; return 1; },
  clearTimeout: () => {}, clearInterval: () => {}
});
vm.runInContext(readFileSync(new URL('../src/content/trade-delta.js', import.meta.url), 'utf8'), context);
const flush = async () => { while (timers.length) timers.shift()(); await new Promise(r => setImmediate(r)); };
const host = () => parent.children.find(n => n.dataset.rn === 'delta');
await flush();
assert.equal(requests.length, 1);
const stableHost = host();
assert.equal(parent.children.indexOf(stableHost), 1, 'bars sit between both offers');
assert.equal(stableHost.nextElementSibling, divider, 'bars occupy the actual divider slot');
assert.equal(divider.style.getPropertyValue('display'), 'none', 'Roblox div separator is hidden');
shown = { ...shown, tradeId: '43' };
context.location.href += '?tradeId=43';
context.poll(); await flush();
assert.equal(requests.length, 2);
assert.equal(host(), stableHost, 'selection reuses the same bar');
assert.equal(divider.style.getPropertyValue('display'), 'none', 'divider remains hidden after selection');
requests[0].resolve({ analysis: a }); await flush();
assert.equal(host()._row.children[0].children[1].textContent, 'RAP · N/A');
requests[1].resolve({ analysis: a }); await flush();
assert.equal(host()._row.children[0].children[1].textContent, '−10 (−10%)');
assert.equal(host()._row.children[1].children[1].textContent, 'Value · N/A');
assert.equal(left.children[1].shadow.children[1].children[0].textContent,'','Value uses a small Robux icon instead of a label');
assert.equal(left.children[1].shadow.children[1].children[1].textContent,'5 000','value sits below the matching RAP row');
assert.equal(right.children[1].shadow.children[1].children[1].textContent,'4 000','opposite offer retains its own value');
shown.sides[0].items[0].rap = 1234;
a.pageItems[0][0] = { assetId: 20, value: null, noValue: true };
docListeners.scroll(); await flush();
assert.equal(left.children[1].shadow.children[1].children[1].textContent, '1 234', 'unvalued item displays current page RAP');
a.pageItems[0][0] = { assetId: 20, value: 5000 };
docListeners.scroll(); await flush();
assert.equal(left.children[1].shadow.children[1].children[1].textContent, '5 000', 'published value takes priority over RAP');
context.poll(); await flush();
assert.equal(requests.length, 2, 'unchanged trade does not refetch');
assert.equal(left.children.length,2,'no duplicate item labels');
shown = { ...shown, sides: shown.sides.map((s, i) => i ? { ...s, robux: 5 } : s) };
docListeners.input({ target: { matches: selector => selector === 'input' } }); await flush();
assert.equal(requests.length,3,'editing Robux recalculates immediately');
requests[2].resolve({ analysis: a }); await flush();
// Roblox can rebuild totals without changing the trade's data or signature.
const totalRows = [new Node(), new Node()], totalLabels = [new Node(), new Node()];
for (const [i, side] of shown.sides.entries()) {
  totalRows[i].append(totalLabels[i]); side.root.append(totalRows[i]); side.totalLabel = totalLabels[i];
}
a.valueAvailable = true; a.pageTotals = [5000, 4000];
docListeners.scroll(); await flush();
assert.equal(totalRows[0].nextElementSibling?.dataset.rn, 'total-value', 'totals restored on unchanged trade');
assert.equal(totalRows[0].nextElementSibling.children[1].children[1].textContent, '5 000');
totalRows[0].nextElementSibling.remove();
docListeners.scroll(); await flush();
assert.equal(totalRows[0].nextElementSibling?.dataset.rn, 'total-value', 'removed total reattached without refetch');
const heading = new Node();
parent.append(heading); shown.tradeHeading = heading; shown.partnerId = 123;
docListeners.scroll(); await flush();
const bar = () => heading.children[0];
assert.equal(bar().dataset.rn, 'trade-tools', 'icons grouped in one bar inside the heading');
assert.match(bar().style.cssText, /position:absolute/, 'icons pinned to a fixed place in the heading');
assert.match(heading.style.getPropertyValue('padding-right'), /px$/, 'room reserved for the icons');
assert.equal(bar().children[1].href, 'https://www.rolimons.com/player/123', 'profile shortcut works outside composer');
assert.equal(bar().children[0].dataset.rn, 'serial-toggle', 'privacy button precedes profile link');
// Trade Flex only for a completed trade, read from the offer headings.
context.RoNoteFlex = { open() {}, close() {} };
docListeners.scroll(); await flush();
assert.equal(bar().children.length, 2, 'no Flex button on a pending trade');
shown.sides[0].heading = { textContent: 'Items you gave' }; shown.sides[1].heading = { textContent: 'Items you received' };
docListeners.scroll(); await flush();
assert.equal(bar().children[0]?.dataset.rn, 'trade-flex', 'Flex button on a completed trade, first so the others never move');
assert.deepEqual(bar().children.map(c => c.dataset.rn), ['trade-flex', 'serial-toggle', 'rolimons-profile']);
docListeners.scroll(); await flush();
assert.deepEqual(bar().children.map(c => c.dataset.rn), ['trade-flex', 'serial-toggle', 'rolimons-profile'], 'proof button keeps its place');
shown.sides[0].heading = { textContent: 'Items you would have given' };
docListeners.scroll(); await flush();
assert.equal(bar().children.length, 2, 'Flex button removed on a trade that fell through');
delete shown.sides[0].heading; delete shown.sides[1].heading; delete context.RoNoteFlex;
const serial = new Node(); serial.textContent = '#123'; serial.closest = () => null;
const serialLeaf = new Node(); serialLeaf.textContent = '#123'; serialLeaf.closest = () => null;
const star = new Node(); star.textContent = ''; star.closest = () => null;   // l'étoile (ou le ruban LIMITED) à côté du numéro
serial.append(star, serialLeaf);
for (const n of [serial, star, serialLeaf]) n.querySelectorAll = () => n.children;
serial.querySelector = selector => selector === 'button' ? null : new Node(); // image star inside badge
left.querySelectorAll = selector => selector === '*' || selector.includes('serial') ? [serialLeaf] : [];
a.pageItems[0][0].instances = [{ uaid: 99999, serial: 123 }];
const opened = []; context.window = { open: (...args) => opened.push(args) };
docListeners.scroll(); await flush();
bar().children[0].listeners.get('click')();
assert.deepEqual([serialLeaf, serial, star].map(n => n.style.filter), ['blur(5px)', undefined, undefined], 'privacy toggle blurs the number only, never the limited badge');
assert.equal(bar().children[0].getAttribute('aria-pressed'), 'true');
serial.listeners.get('click')({ preventDefault() {}, stopImmediatePropagation() {} });
assert.equal(opened[0][0], 'https://www.rolimons.com/uaid/99999', 'serial opens matching copy');
bar().children[0].listeners.get('click')();
assert.equal(serialLeaf.style.filter, undefined, 'second click restores serial');
serial.textContent = serialLeaf.textContent = '#456'; docListeners.scroll(); await flush();
serial.listeners.get('click')({ preventDefault() {}, stopImmediatePropagation() {} });
assert.equal(opened.length, 1, 'different serial must not open the wrong copy');
globalListeners['ronote:detail-ready'](); await flush();
const nextAnalysis = { ...a, pageItems: [[{ ...a.pageItems[0][0], instances: [{ serial: 456, uaid: 88888 }] }], a.pageItems[1]] };
requests.at(-1).resolve({ analysis: nextAnalysis }); await flush();
serial.listeners.get('click')({ preventDefault() {}, stopImmediatePropagation() {} });
assert.equal(opened.at(-1)[0], 'https://www.rolimons.com/uaid/88888', 'next trade refreshes history on reused badge without URL navigation');
serial.textContent = serialLeaf.textContent = '';
left.querySelectorAll = selector => selector === '*' || selector.includes('serial') ? [serial] : [];
shown.tradeId = '';
globalListeners['ronote:detail-ready'](); await flush();
requests.at(-1).resolve({analysis:{...a,pageItems:[[{...a.pageItems[0][0],matchedUaid:77777,instances:[]}],a.pageItems[1]]}}); await flush();
serial.listeners.get('click')({preventDefault(){},stopImmediatePropagation(){}});
assert.equal(opened.at(-1)[0], 'https://www.rolimons.com/uaid/77777', 'star without serial works without a trade ID in URL');
let prevented = false, stopped = false;
docListeners.click({ composedPath: () => [serial, left], preventDefault(){prevented=true;}, stopImmediatePropagation(){stopped=true;} });
assert.ok(prevented && stopped, 'capture handler blocks enclosing catalog link');
assert.equal(opened.at(-1)[0], 'https://www.rolimons.com/uaid/77777');
assert.equal(serial.style.pointerEvents, 'auto', 'badge receives clicks over the thumbnail');
delete left.querySelectorAll;
a.get.rap = a.give.rap + 1000000;
docListeners.input({target:{matches:()=>true}}); await flush();
requests.at(-1).resolve({analysis:a}); await flush();
assert.match(host().shadow.children[1].children[0].children[1].textContent, /1,000,000/);
shown.partnerId = 456;
docListeners.scroll(); await flush();
assert.equal(heading.children.length, 1, 'still a single icon bar after switching player');
assert.equal(bar().children.length, 2, 'one privacy button and profile shortcut after switching player');
assert.equal(bar().children[1].href, 'https://www.rolimons.com/player/456');
for (const row of totalRows) row.remove();
const residualLine = new Node();
residualLine.getBoundingClientRect = () => ({ left: 0, right: 100, top: 24, bottom: 25, width: 100, height: 1 });
host().after(residualLine);
docListeners.scroll(); await flush();
assert.equal(residualLine.style.getPropertyValue('display'), 'none', 'plain one-pixel line below calculator is hidden');
// An incomplete answer (catalogue still loading) is asked again within
// seconds: waiting a minute left the banner grey until the page was reloaded.
shown = { ...shown, sides: shown.sides.map((s, i) => i ? { ...s, robux: 7 } : s) };
docListeners.input({ target: { matches: () => true } }); await flush();
const sent = requests.length;
requests.at(-1).resolve({ analysis: { ...a, valueAvailable: false, valueMissing: 'catalog' } }); await flush();
context.poll(); await flush();
assert.equal(requests.length, sent, 'incomplete answer is not re-asked on the spot');
await new Promise(r => setTimeout(r, 1600));
context.poll(); await flush();
assert.equal(requests.length, sent + 1, 'incomplete answer re-asked after 1.5 s, not a minute');
requests.at(-1).resolve({ analysis: a }); await flush();
// Extension reloaded while the tab stays open: this copy is cut off from it.
// It must clean the page and stop, instead of throwing on every chrome.* call.
assert.ok(host(), 'bars shown before the reload');
delete context.chrome.runtime.id;
const beforeReload = requests.length;
context.poll(); await flush();
assert.equal(host(), undefined, 'orphaned script removes its bars');
assert.equal(left.children.length, 1, 'orphaned script removes item values');
assert.equal(divider.style.getPropertyValue('display'), 'block', 'orphaned script restores the separator');
docListeners.scroll(); context.poll(); await flush();
assert.equal(requests.length, beforeReload, 'orphaned script sends nothing more');
context.chrome.runtime.id = 'test';
context.location.pathname = '/home'; context.location.href = 'https://www.roblox.com/home';
context.poll(); await flush();
assert.equal(host(), undefined, 'navigation removes the bars');
assert.equal(left.children.length,1,'navigation removes item values');
assert.equal(divider.style.getPropertyValue('display'), 'block', 'original separator restored on navigation');
assert.equal(residualLine.style.getPropertyValue('display'), '', 'extra separator restored on navigation');
// Le numéro de série tel que Roblox l'écrit : « # » et « 2128 » dans deux éléments, le bloc qui les réunit au-dessus.
const { serialOf, isLucky } = context.RoNoteMarks ?? (vm.runInContext(readFileSync(new URL('../src/content/item-marks.js', import.meta.url), 'utf8'), context), context.RoNoteMarks);
const cardOf = (...texts) => ({ querySelectorAll: () => texts.map(textContent => ({ textContent })) });
assert.equal(serialOf(cardOf('#2128 Crimson Bloom 1,240', '#2128', '#', '2128')), '2128', 'serial split over two spans');
assert.equal(serialOf(cardOf('Gucci 351', '#', '', '351')), '', 'a price is never a serial');
const draw = { uaid: 34394841923, assetId: 2830411358, serial: 2128 };
assert.equal(isLucky(draw, { uaid: '0e07e2fe-1919-4200-a856-7b85e5591d35', assetId: 2830411358, serial: '2128' }), true, 'v2 copy id falls back to asset + serial');
assert.equal(isLucky(draw, { assetId: 2830411358, serial: '2129' }), false, 'another copy is not lucky');
console.log('Page trade: headings, site totals, net Robux, stable middle placement, stale responses and navigation passed.');
