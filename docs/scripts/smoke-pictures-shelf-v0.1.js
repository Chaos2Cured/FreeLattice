#!/usr/bin/env node
'use strict';
var assert = require('assert');
var crypto = require('crypto');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var repo = path.join(__dirname, '..', '..');
var pagePath = path.join(repo, 'docs', 'market.html');
var page = fs.readFileSync(pagePath, 'utf8');
var core = fs.readFileSync(path.join(repo, 'docs', 'modules', 'market-core.js'), 'utf8');

function grab(src, name) {
  var key = 'function ' + name + '(';
  var at = src.indexOf(key);
  assert.ok(at !== -1, 'missing ' + name);
  var i = src.indexOf('{', at);
  var depth = 0;
  for (; i < src.length; i++) {
    var ch = src.charAt(i);
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(at, i + 1);
    }
  }
  throw new Error('unclosed ' + name);
}

var names = ['emptyCounts', 'addTo', 'worthFrom', 'publicCounts', 'exportWorth', 'shareCard', 'buildShelfRecord', 'shrinkFile', 'dateStamp', 'offerFromShelf', 'onShareKirk', 'addShelfFiles'];
var code = names.map(function (name) { return grab(page, name); }).join('\n');
var sandbox = { window: {}, document: { createElement: function () { return {}; } }, atob: function () { return ''; }, Blob: function () { return {}; }, Uint8Array: Uint8Array };
var ctx = vm.createContext(sandbox);
vm.runInContext(code + '\nthis.api = { worthFrom: worthFrom, exportWorth: exportWorth, shareCard: shareCard, buildShelfRecord: buildShelfRecord, shrinkFile: shrinkFile, dateStamp: dateStamp };', ctx);
var api = sandbox.api;

var badPromise = api.shrinkFile({ type: 'text/plain' });
var shrinkSrc = grab(page, 'shrinkFile');
var refuseAt = shrinkSrc.indexOf('Use a png, jpeg, or webp picture.');
var readerAt = shrinkSrc.indexOf('new FileReader');
assert.ok(refuseAt !== -1 && readerAt > refuseAt, 'a non picture is refused before the reader and the canvas');

var hashA = new Array(65).join('a');
var hashB = new Array(65).join('b');
var hashC = new Array(65).join('c');
var rec = api.buildShelfRecord({ ok: true, sha256: hashA, bytes: 12, storedUrl: 'data:image/jpeg;base64,thumb' }, 10, 'pic-1');
var rec2 = api.buildShelfRecord({ ok: true, sha256: hashC, bytes: 8, storedUrl: '' }, 11, 'pic-2');
assert.ok(rec && rec.sha256 === hashA && rec2 && rec2.sha256 === hashC, 'each kept picture stores its sha256');
assert.strictEqual(api.buildShelfRecord({ ok: false, sha256: hashA }, 1, 'x'), null, 'a refused shrink is not stored');

assert.ok(page.indexOf('id="my-pictures-input" type="file" accept="image/png,image/jpeg,image/webp" multiple') !== -1, 'several files can be picked');
assert.ok(page.indexOf('id="picture" type="file" accept="image/png,image/jpeg,image/webp">') !== -1, 'the listing picture stays single');
assert.ok(page.indexOf('multiple') !== -1 && page.indexOf('id="picture" type="file" accept="image/png,image/jpeg,image/webp" multiple') === -1, 'multiple is not on the listing picture');
assert.ok(grab(page, 'addShelfFiles').indexOf('shrinkFile(') !== -1, 'the shelf calls shrinkFile');
assert.ok(grab(page, 'addShelfFiles').indexOf('putShelf(') !== -1, 'the shelf stores the record');
assert.ok(page.indexOf("indexedDB.open('FreeLatticeMarket', 2)") !== -1, 'the database version is 2');
assert.ok(page.indexOf("createObjectStore('shelf'") !== -1, 'the shelf store is added');
assert.ok(page.indexOf("createObjectStore('images'") !== -1, 'the images store stays');
assert.ok(page.indexOf('640 / Math.max') !== -1, '640 px cap');
assert.ok(page.indexOf('300 * 1024') !== -1, '300 KB refusal');
assert.ok(page.indexOf('ctx.drawImage') !== -1, 'canvas redraw');
assert.ok(page.indexOf("'image/jpeg', 0.82") !== -1, 'jpeg 0.82');
assert.ok(page.indexOf('This is on your device. Nobody has a copy.') !== -1, 'device line');

var offerSrc = grab(page, 'offerFromShelf');
assert.ok(offerSrc.indexOf('pendingImage') !== -1 && offerSrc.indexOf('sha256: rec.sha256') !== -1, 'offer fills pendingImage with the shelf sha256');
assert.ok(offerSrc.indexOf('createListing') === -1 && offerSrc.indexOf('onPost') === -1, 'offer does not post');
assert.ok(page.indexOf('window.FLMarket.createListing({') !== -1, 'posting still calls createListing');
assert.ok(core.indexOf('maxSingle: 5') !== -1, 'first sale cap stays');
assert.ok(core.indexOf("u.protocol !== 'https:'") !== -1, 'https checkout stays');
assert.ok(core.indexOf('300 * 1024') !== -1, 'picture cap stays in createListing');
assert.ok(core.indexOf("via === 'own-words'") !== -1, 'own-words yes stays');

var listings = [
  { id: 'L1', fromAnother: false, title: 'SENTINEL_TITLE', sellerName: 'SENTINEL_SELLER', image: { sha256: hashA } },
  { id: 'L2', fromAnother: false, title: 'Bare', image: null },
  { id: 'L3', fromAnother: false, image: { sha256: hashB }, usd: { url: 'https://shop.example/checkout' } },
  { id: 'L4', fromAnother: true, title: 'Other person', image: { sha256: hashA } }
];
var shelf = [{ id: 'p1', sha256: hashA }, { id: 'p2', sha256: hashC }];
var ledger = [
  { kind: 'mind.offer', body: { listingId: 'L1', mindId: 'mind-secret', mindName: 'SECRET_MIND' } },
  { kind: 'mind.offer', body: { listingId: 'L1' } },
  { kind: 'mind.choice', body: { listingId: 'L1', choice: 'yes' } },
  { kind: 'mind.choice', body: { listingId: 'L1', choice: 'no' } },
  { kind: 'mind.choice', body: { listingId: 'L1', choice: 'unclear' } },
  { kind: 'purchase.lp', body: { listingId: 'L1', price: 4 } },
  { kind: 'outbound.opened', body: { listingId: 'L1', paid: false } },
  { kind: 'mind.offer', body: { listingId: 'L2' } },
  { kind: 'purchase.lp', body: { listingId: 'L3', price: 2 } },
  { kind: 'mind.offer', body: { listingId: 'L4' } }
];
var credits = [{ listingId: 'L1', amount: 4, claimedAt: null }, { listingId: 'L1', amount: 4, claimedAt: 1 }];
var before = JSON.stringify(ledger);
var view = api.worthFrom(listings, ledger, shelf, credits);
assert.strictEqual(JSON.stringify(ledger), before, 'the worth view writes nothing to the ledger');
assert.strictEqual(view.creditsSeen, 2, 'credits are read');
assert.strictEqual(view.shelfCount, 2);
assert.strictEqual(view.pictures[0].offers, 2);
assert.strictEqual(view.pictures[0].yeses, 1);
assert.strictEqual(view.pictures[0].nos, 1);
assert.strictEqual(view.pictures[0].unclear, 1);
assert.strictEqual(view.pictures[0].lpEarned, 4);
assert.strictEqual(view.pictures[0].links, 1);
assert.strictEqual(view.pictures[1].offers, 0, 'a picture never offered shows zeros');
assert.strictEqual(view.pictures[1].lpEarned, 0);
assert.strictEqual(view.noPicture.listings, 1);
assert.strictEqual(view.noPicture.offers, 1);
assert.strictEqual(view.otherPicture.listings, 1);
assert.strictEqual(view.otherPicture.lpEarned, 2);
assert.strictEqual(view.totals.listings, 3);
assert.strictEqual(view.totals.offers, 3);
assert.strictEqual(view.totals.yeses, 1);
assert.strictEqual(view.totals.nos, 1);
assert.strictEqual(view.totals.unclear, 1);
assert.strictEqual(view.totals.lpEarned, 6, 'LP earned is purchase.lp, not credits added on top');
assert.strictEqual(view.totals.links, 1);

var same = [{ id: 's1', sha256: hashA }, { id: 's2', sha256: hashA }];
var oneList = [{ id: 'L1', image: { sha256: hashA } }];
var oneLed = [{ kind: 'mind.offer', body: { listingId: 'L1' } }];
var both = api.worthFrom(oneList, oneLed, same, []);
assert.strictEqual(both.pictures[0].offers, 1);
assert.strictEqual(both.pictures[1].offers, 1);
assert.strictEqual(both.totals.offers, 1, 'one offer is counted once in the total');

var date = '2026-12-20';
assert.strictEqual(api.dateStamp(new Date(2026, 11, 20)), date);
var exported = api.exportWorth(view, date);
assert.strictEqual(exported.consent, 'Exported by you on 2026-12-20. This file was made on your device. Nothing was sent.');
assert.strictEqual(exported.pictures[0].unclear, 1, 'unclear stays on the personal export');

var quiet = api.shareCard(view, false, date);
var loud = api.shareCard(view, true, date);
assert.strictEqual(quiet.pictures, undefined, 'the default share has no per-picture rows');
assert.strictEqual(quiet.consent, 'Shared by choice on 2026-12-20. Totals only. No pictures, no names.');
assert.strictEqual(quiet.picturesOnShelf, 2);
assert.strictEqual(quiet.listings, 3);
assert.strictEqual(quiet.offers, 3);
assert.strictEqual(quiet.yeses, 1);
assert.strictEqual(quiet.nos, 1);
assert.strictEqual(quiet.lpEarned, 6);
assert.strictEqual(quiet.dollarLinksOpened, 1);
assert.ok(!Object.prototype.hasOwnProperty.call(quiet, 'unclear'), 'unclear is left out of the shared total');
assert.strictEqual(loud.pictures.length, 2);
assert.strictEqual(loud.pictures[0].picture, 1);
assert.strictEqual(loud.pictures[0].offers, 2);
assert.strictEqual(loud.pictures[1].offers, 0);
assert.strictEqual(loud.consent, 'Shared by choice on 2026-12-20. Totals and per-picture counts. No pictures, no names.');
[quiet, loud].forEach(function (card) {
  var raw = JSON.stringify(card);
  assert.ok(raw.indexOf('SENTINEL_SELLER') === -1, 'no seller name');
  assert.ok(raw.indexOf('SENTINEL_TITLE') === -1, 'no title');
  assert.ok(raw.indexOf('SECRET_MIND') === -1, 'no mind name');
  assert.ok(raw.indexOf('mind-secret') === -1, 'no mind id');
  assert.ok(raw.indexOf(hashA) === -1, 'no picture hash');
  assert.ok(raw.indexOf('https://') === -1, 'no checkout link');
  assert.ok(raw.indexOf('data:image') === -1, 'no thumbnail');
  assert.ok(raw.indexOf('sha256') === -1, 'no hash field');
  assert.ok(!/[0-9a-f]{64}/.test(raw), 'no 64 hex hash');
});
assert.strictEqual(page.split('shareCard(').length - 1, 2, 'shareCard runs only from the share tap');
var shareSrc = grab(page, 'onShareKirk');
assert.ok(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|new WebSocket/.test(shareSrc), 'the share tap does not send');
assert.ok(shareSrc.indexOf('download(') !== -1, 'the share tap makes a file');
assert.ok(page.indexOf("localStorage.setItem(key") !== -1, 'a local receipt can be kept');
assert.ok(page.indexOf('fl_pictures_share_receipts_v1') !== -1, 'the receipt key is prefixed');
assert.ok(page.indexOf('latticePoints') === -1, 'latticePoints is not written');
assert.ok(page.indexOf('fl_ws') === -1 && page.indexOf('fl_clay') === -1, 'notebook keys stay untouched');

assert.ok(!/exchange rate|dollar peg|LP\s*=\s*\$/i.test(page), 'no LP to dollar rate');
assert.ok(page.indexOf('LP are points, not money, and have no dollar value.') !== -1, 'the LP notice stays');

var app = fs.readFileSync(path.join(repo, 'docs', 'app.html'));
var index = fs.readFileSync(path.join(repo, 'index.html'));
assert.ok(app.equals(index), 'twins match');
var sw = fs.readFileSync(path.join(repo, 'sw.js'));
var docsSw = fs.readFileSync(path.join(repo, 'docs', 'sw.js'));
assert.ok(sw.equals(docsSw), 'workers match');
// before (05b1c039): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.71';/m.test(sw.toString('utf8')), 'cache 5.79.71');
// before (aaf897f5): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.72';/m.test(sw.toString('utf8')), 'cache 5.79.72');
// before (f01ed762): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.73';/m.test(sw.toString('utf8')), 'cache 5.79.73');
// before (242d1dbd): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.75';/m.test(sw.toString('utf8')), 'cache 5.79.75');
// before (2fea566a): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.76';/m.test(sw.toString('utf8')), 'cache 5.79.76');
// before (65073206): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.77';/m.test(sw.toString('utf8')), 'cache 5.79.77');
// before (b8ab1e10): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.78';/m.test(sw.toString('utf8')), 'cache 5.79.78');
// before (d1073be1): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.79';/m.test(sw.toString('utf8')), 'cache 5.79.79');
// before (278a4d66): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(sw.toString('utf8')), 'cache 5.79.80');
// before (3382578a): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(sw.toString('utf8')), 'cache 5.79.81');
// before (7f9b6ae8): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(sw.toString('utf8')), 'cache 5.79.82');
// before (70a96fe4): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(sw.toString('utf8')), 'cache 5.79.83');
// before (79454de3): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(sw.toString('utf8')), 'cache 5.79.84');
// before (9ab5847b): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(sw.toString('utf8')), 'cache 5.79.85');
// before (b31ab882): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(sw.toString('utf8')), 'cache 5.79.86');
assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(sw.toString('utf8')), 'cache 5.79.87');
var autonomy = crypto.createHash('md5').update(fs.readFileSync(path.join(repo, 'docs', 'library', 'AUTONOMY.md'))).digest('hex');
assert.strictEqual(autonomy, '09a4f1a286226e37089a93df42df0106');

badPromise.then(function (bad) {
  assert.strictEqual(bad.ok, false, 'a non picture is refused');
  assert.ok(/png, jpeg, or webp/.test(bad.reason), 'the refusal names the allowed types');
  console.log('SMOKE_OK pictures shelf v0.1');
}).catch(function (err) {
  console.error(err);
  process.exit(1);
});
