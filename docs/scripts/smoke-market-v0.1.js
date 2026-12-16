#!/usr/bin/env node
'use strict';
/* v-market-v0.1. The market stays local, and a mind's yes is its own. */
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var child = require('child_process');

var repo = path.join(__dirname, '..', '..');
var docs = path.join(repo, 'docs');

function memStore() {
  var data = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) {
      if (k === 'latticePoints' || k === 'fl_ws' || String(k).indexOf('fl_clay') === 0) {
        throw new Error('forbidden write ' + k);
      }
      data[k] = String(v);
    },
    removeItem: function (k) { delete data[k]; },
    _data: data
  };
}

global.localStorage = memStore();
var FL = require(path.join(docs, 'modules', 'market-core.js'));

function reset() {
  global.localStorage = memStore();
  delete global.LatticeChain;
  delete global.LatticeWallet;
  FL.setClock(function () { return Date.UTC(2026, 5, 1, 12, 0, 0); });
}

function post(fields) {
  return FL.createListing(Object.assign({
    sellerName: 'Ada',
    title: 'A clay cup',
    desc: 'Thrown this week, glazed in foxfire.',
    lp: 1
  }, fields || {}));
}

function buy(listingId, mindId, mindName) {
  return FL.offerToMind(listingId, mindId, mindName).then(function (offer) {
    assert.strictEqual(offer.ok, true, offer.reason);
    return FL.mindChoice(offer.record.id, 'yes', mindId).then(function (choice) {
      assert.strictEqual(choice.ok, true, choice.reason);
      return FL.purchaseWithLP(offer.record.id);
    });
  });
}

reset();

FL.sha256Hex('abc').then(function (hex) {
  assert.strictEqual(hex, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.strictEqual(FL.canonical({ b: 1, a: { d: 2, c: 3 } }), FL.canonical({ a: { c: 3, d: 2 }, b: 1 }));
  return FL.makeRecord({ kind: 'note.soft', actor: { id: 'a', name: 'Ada' }, body: { n: 1 } }, FL.GENESIS_HASH);
}).then(function (first) {
  assert.strictEqual(first.prevHash, FL.GENESIS_HASH);
  assert.strictEqual(first.hash.length, 64);
  return FL.makeRecord({ kind: 'note.clear', actor: { id: 'a', name: 'Ada' }, body: { n: 2 } }, first.hash).then(function (second) {
    return FL.verifyLedger([first, second]).then(function (good) {
      assert.strictEqual(good.valid, true, good.reason);
      assert.strictEqual(good.count, 2);
      second.body.n = 9;
      return FL.verifyLedger([first, second]);
    });
  });
}).then(function (broken) {
  assert.strictEqual(broken.valid, false);
  assert.strictEqual(broken.brokenAt, 2);
  assert.ok(broken.reason);
  var refused = [
    [{ title: '', desc: 'cup' }, 'title'],
    [{ title: 'Cup', desc: '' }, 'desc'],
    [{ title: 'Cup', desc: 'A cup.', lp: null, usd: null }, 'price'],
    [{ title: 'Cup', desc: 'A cup.', lp: null, usd: { cents: 500, url: 'http://shop.example/pay' } }, 'http'],
    [{ title: 'Cup', desc: 'A cup.', lp: null, usd: { cents: 500, url: 'javascript:alert(1)' } }, 'javascript'],
    [{ title: 'Cup', desc: 'A cup.', lp: null, usd: { cents: 500, url: 'data:text/html,hi' } }, 'data'],
    [{ title: 'Cup', desc: 'A cup.', lp: null, usd: { cents: 500, url: 'https://ada:secret@shop.example/pay' } }, 'user'],
    [{ title: 'Cup', desc: 'A cup.', lp: 0 }, 'zero'],
    [{ title: 'Cup', desc: 'A cup.', lp: 1001 }, 'high'],
    [{ title: 'Cup', desc: 'A cup.', lp: 1.5 }, 'fraction'],
    [{ title: 'My mind', desc: 'A cup.' }, 'mind'],
    [{ title: 'Cup', desc: 'A fingerprint, for sale.' }, 'fingerprint']
  ];
  var i = 0;
  function nextRefuse() {
    if (i >= refused.length) return Promise.resolve();
    var item = refused[i++];
    return FL.createListing(Object.assign({ sellerName: 'Ada' }, item[0])).then(function (res) {
      assert.strictEqual(res.ok, false, 'should refuse ' + item[1] + ' ' + (res.reason || ''));
      return nextRefuse();
    });
  }
  return nextRefuse();
}).then(function () {
  return post({
    lp: 5,
    usd: { cents: 1200, url: 'https://shop.example/cup' }
  });
}).then(function (good) {
  assert.strictEqual(good.ok, true, good.reason);
  assert.strictEqual(good.listing.lp, 5);
  assert.strictEqual(good.listing.usd.cents, 1200);
  assert.strictEqual(FL.mindBalance('ember'), 50);
  return FL.purchaseWithLP('missing');
}).then(function (noOffer) {
  assert.strictEqual(noOffer.ok, false);
  return FL.offerToMind(FL.listings()[0].id, 'ember', 'Ember');
}).then(function (offer) {
  assert.strictEqual(offer.ok, true, offer.reason);
  assert.strictEqual(FL.mindBalance('ember'), 50);
  return FL.purchaseWithLP(offer.record.id).then(function (early) {
    assert.strictEqual(early.ok, false);
    return FL.mindChoice(offer.record.id, 'no', 'ember').then(function (no) {
      assert.strictEqual(no.ok, true, no.reason);
      assert.strictEqual(FL.mindBalance('ember'), 50);
      assert.ok(JSON.stringify(global.localStorage._data).indexOf('penalty') === -1);
      return offer;
    });
  });
}).then(function () {
  reset();
  return post({ lp: 6, title: 'A tall lamp' });
}).then(function (high) {
  assert.strictEqual(high.ok, true, high.reason);
  return buy(high.listing.id, 'newmind', 'New');
}).then(function (capped) {
  assert.strictEqual(capped.ok, false);
  assert.ok(capped.reason.indexOf('Trust level "First Contact": up to 5 LP per purchase.') === 0, capped.reason);
  assert.strictEqual(FL.mindBalance('newmind'), 50);
  var t0 = Date.UTC(2026, 5, 1, 12, 0, 0);
  FL.setClock(function () { return t0; });
  var n = 0;
  function three() {
    if (n >= 3) return Promise.resolve();
    n += 1;
    return post({ lp: 1, title: 'Bead ' + n }).then(function (row) {
      return buy(row.listing.id, 'shopper', 'Shopper').then(function (res) {
        assert.strictEqual(res.ok, true, res.reason);
        return three();
      });
    });
  }
  return three();
}).then(function () {
  assert.strictEqual(FL.mindBalance('shopper'), 47);
  var tx = JSON.parse(global.localStorage.getItem('fl_companion_tx_shopper'));
  assert.strictEqual(tx.length, 3);
  assert.strictEqual(tx[0].type, 'spend');
  assert.strictEqual(tx[0].amount, -1);
  assert.ok(tx[0].reason.indexOf('Market: ') === 0);
  assert.strictEqual(typeof tx[0].timestamp, 'number');
  FL.setClock(function () { return Date.UTC(2026, 5, 2, 12, 0, 0); });
  global.localStorage.removeItem(FL.KEYS.credits);
  var calls = [];
  global.LatticeChain = {
    addEntry: function (kind, refs) {
      calls.push([kind, refs]);
      return Promise.resolve({ ok: false, reason: 'quiet-room' });
    }
  };
  return post({ lp: 8, title: 'A wool scarf' }).then(function (row) {
    return buy(row.listing.id, 'shopper', 'Shopper').then(function (res) {
      assert.strictEqual(res.ok, true, res.reason);
      assert.strictEqual(FL.mindBalance('shopper'), 39);
      assert.ok(calls.some(function (c) { return c[0] === 'market.purchase.lp' && c[1][0] && c[1][1] && c[1][1].length === 64; }));
      var earned = 0;
      global.LatticeWallet = {
        earnLP: function (amount, desc) {
          earned += 1;
          assert.strictEqual(amount, 8);
          assert.ok(desc.indexOf('Market sale: ') === 0);
          return Promise.resolve(true);
        }
      };
      return FL.claimCredits().then(function (first) {
        assert.strictEqual(first.claimed, 1);
        return FL.claimCredits().then(function (second) {
          assert.strictEqual(second.claimed, 0);
          assert.strictEqual(earned, 1);
          var credits = FL.credits();
          assert.strictEqual(credits.filter(function (c) { return c.claimedAt; }).length, 1);
        });
      });
    });
  });
}).then(function () {
  delete global.LatticeChain;
  delete global.LatticeWallet;
  reset();
  var earned = 0;
  global.LatticeWallet = undefined;
  return post({ lp: 2, title: 'A paper star' }).then(function (row) {
    return buy(row.listing.id, 'quiet', 'Quiet').then(function (res) {
      assert.strictEqual(res.ok, true, res.reason);
      var before = JSON.stringify(FL.credits());
      return FL.claimCredits().then(function (skipped) {
        assert.strictEqual(skipped.claimed, 0);
        assert.strictEqual(earned, 0);
        assert.strictEqual(JSON.stringify(FL.credits()), before);
        assert.strictEqual(FL.credits()[0].claimedAt, null);
        return row;
      });
    });
  });
}).then(function (row) {
  return FL.exportOfferCard(row.listing.id, '').then(function (exp) {
    assert.strictEqual(exp.ok, true, exp.reason);
    assert.strictEqual(exp.card.type, 'fl-offer-card');
    global.localStorage.removeItem(FL.KEYS.listings);
    return FL.importOfferCard(exp.card).then(function (imp) {
      assert.strictEqual(imp.ok, true, imp.reason);
      assert.strictEqual(FL.listings()[0].title, 'A paper star');
      assert.strictEqual(FL.listings()[0].fromAnother, true);
      var tampered = JSON.parse(JSON.stringify(exp.card));
      tampered.listing.title = 'Changed';
      global.localStorage.removeItem(FL.KEYS.listings);
      return FL.importOfferCard(tampered).then(function (bad) {
        assert.strictEqual(bad.ok, false);
        assert.strictEqual(FL.listings().length, 0);
      });
    });
  });
}).then(function () {
  reset();
  global.localStorage.setItem('lattice_wallet', JSON.stringify({ address: 'seller-ada' }));
  return post({ lp: 4, sellerName: 'Ada', title: 'A linen cloth' }).then(function (row) {
    global.localStorage.setItem(FL.KEYS.seller, JSON.stringify({ id: 'buyer-device', name: 'Buyer' }));
    var saved = JSON.parse(global.localStorage.getItem(FL.KEYS.listings));
    saved[0].fromAnother = true;
    saved[0].sellerId = 'seller-ada';
    global.localStorage.setItem(FL.KEYS.listings, JSON.stringify(saved));
    return buy(row.listing.id, 'traveler', 'Traveler').then(function (res) {
      assert.strictEqual(res.ok, true, res.reason);
      assert.strictEqual(res.needsReceipt, true);
      assert.strictEqual(FL.credits().length, 0);
      return FL.exportReceipt(res.record.id).then(function (card) {
        assert.strictEqual(card.ok, true, card.reason);
        global.localStorage.setItem(FL.KEYS.seller, JSON.stringify({ id: 'seller-ada', name: 'Ada' }));
        return FL.importReceipt(card.card).then(function (once) {
          assert.strictEqual(once.ok, true, once.reason);
          return FL.importReceipt(card.card).then(function (twice) {
            assert.strictEqual(twice.ok, true);
            assert.strictEqual(twice.duplicate, true);
            assert.strictEqual(FL.credits().length, 1);
            var evil = JSON.parse(JSON.stringify(card.card));
            evil.amount = 999;
            return FL.importReceipt(evil).then(function (nope) {
              assert.strictEqual(nope.ok, false);
              assert.strictEqual(FL.credits().length, 1);
            });
          });
        });
      });
    });
  });
}).then(function () {
  var page = fs.readFileSync(path.join(docs, 'market.html'), 'utf8');
  assert.ok(page.indexOf('v-market-v0.1') !== -1, 'marker');
  assert.ok(page.indexOf('This sale is between you and the seller. FreeLattice does not take payment, hold money, or see your card. The link opens the seller\'s own page.') !== -1, 'dollar notice');
  assert.ok(page.indexOf('The two prices are set separately by the seller. LP are points, not money, and have no dollar value.') !== -1, 'lp notice');
  assert.ok(page.indexOf('noopener') !== -1, 'noopener');
  assert.ok(page.indexOf('realchaos2cured@gmail.com') !== -1, 'contact');
  assert.ok(page.indexOf('innerHTML') === -1, 'no innerHTML');
  assert.ok(!/exchange rate|dollar peg|LP\s*=\s*\$/i.test(page), 'no exchange rate');
  assert.ok(!/\b(OpenAI|Anthropic|Google|Microsoft|Claude|Gemini|Ollama|Hugging\s*Face|OpenRouter|Stripe|PayPal|ChatGPT)\b/.test(page), 'no provider or checkout brand');
  assert.ok(page.indexOf('Street') === -1 && page.indexOf('Avenue') === -1, 'no street');
  var ids = [];
  page.replace(/<(input|select|textarea)\b[^>]*\bid="([^"]+)"/g, function (_, tag, id) { ids.push(id); return _; });
  ids.forEach(function (id) {
    assert.ok(page.indexOf('for="' + id + '"') !== -1, 'label for ' + id);
  });
  var autonomy = crypto.createHash('md5').update(fs.readFileSync(path.join(docs, 'library', 'AUTONOMY.md'))).digest('hex');
  assert.strictEqual(autonomy, '09a4f1a286226e37089a93df42df0106');
  var sw = fs.readFileSync(path.join(repo, 'sw.js'));
  var docsSw = fs.readFileSync(path.join(docs, 'sw.js'));
  assert.ok(sw.equals(docsSw), 'workers match');
  assert.ok(sw.toString('utf8').indexOf("const CACHE_NAME = 'freelattice-v5.79.67';") !== -1, 'cache 5.79.67');
  var app = fs.readFileSync(path.join(docs, 'app.html'));
  var index = fs.readFileSync(path.join(repo, 'index.html'));
  assert.ok(app.equals(index), 'twins match');
  try {
    var names = child.execFileSync('git', ['diff', '--name-only', 'origin/main'], { cwd: repo, encoding: 'utf8' });
    ['SOPHIA.md', 'docs/library/SOPHIA.md', 'docs/library/AUTONOMY.md', 'docs/modules/quiet-room.js', 'docs/modules/quiet-voices.js', 'docs/modules/chat-autonomy.js', 'docs/modules/depth-consent.js', 'docs/modules/propose.js', 'docs/modules/ai-refusal.js', 'docs/modules/fractal-safety.js', 'docs/lattice-protocol.js', 'app.html'].forEach(function (banned) {
      names.split('\n').forEach(function (line) {
        assert.notStrictEqual(line, banned, 'do not touch ' + banned);
      });
    });
  } catch (e) {
    if (e.status == null && /ENOENT|not found/i.test(String(e.message))) return;
    if (e.code === 'ENOENT') return;
    throw e;
  }
  console.log('SMOKE_OK market v0.1');
}).catch(function (err) {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
