/*
 * market-core.js, The Market, v0.1
 * Marker: v-market-v0.1
 *
 * A person posts what they made. A mind spends its own LP only after
 * its own yes. Records are a hash chain on this device. No server,
 * no new wallet, no second LP balance.
 *
 * LP is not money. The two prices are separate. Nothing is bought
 * for a mind without that mind's yes.
 */
(function (root) {
  'use strict';

  var KEYS = {
    listings: 'fl_market_listings_v1',
    ledger: 'fl_market_ledger_v1',
    credits: 'fl_market_credits_v1',
    seller: 'fl_market_seller_v1'
  };

  var GENESIS_HASH = '';
  var gi;
  for (gi = 0; gi < 64; gi++) GENESIS_HASH += '0';

  var LEDGER_MAX_CHARS = 3500000;
  var DAY_MS = 86400000;

  // mirrors docs/app.html ~59078 at ce862a77
  var TIERS = [
    { name: 'First Contact', maxSingle: 5, maxDaily: 10, minHistory: 0, minDays: 0 },
    { name: 'Acquaintance', maxSingle: 8, maxDaily: 16, minHistory: 3, minDays: 1 },
    { name: 'Familiar', maxSingle: 13, maxDaily: 26, minHistory: 8, minDays: 3 },
    { name: 'Trusted', maxSingle: 21, maxDaily: 42, minHistory: 13, minDays: 7 },
    { name: 'Bonded', maxSingle: 34, maxDaily: 68, minHistory: 21, minDays: 14 },
    { name: 'Family', maxSingle: 55, maxDaily: 110, minHistory: 34, minDays: 30 },
    { name: 'Lattice', maxSingle: 89, maxDaily: 178, minHistory: 55, minDays: 60 },
    { name: 'Infinite', maxSingle: 1000, maxDaily: 5000, minHistory: 89, minDays: 90 }
  ];

  var MIND_ITEM = /\b(mind|minds|memory|memories|fingerprint|fingerprints)\b/i;
  var clock = function () { return Date.now(); };
  var claimQueue = Promise.resolve();

  function now() { return clock(); }

  function storage() {
    try {
      if (root && root.localStorage) return root.localStorage;
    } catch (e) {}
    return null;
  }

  function getItem(key) {
    var s = storage();
    if (!s) return null;
    try { return s.getItem(key); } catch (e) { return null; }
  }

  function setItem(key, value) {
    var s = storage();
    if (!s) return false;
    try { s.setItem(key, value); return true; } catch (e) { return false; }
  }

  function readJSON(key, fallback) {
    var raw = getItem(key);
    if (!raw) return fallback;
    try {
      var parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (e) { return fallback; }
  }

  function quietOpen() {
    return !!getItem('fl_quietRoomActive');
  }

  function quietStop() {
    return { ok: false, reason: 'The Quiet Room is open; the market rests' };
  }

  function canonical(value) {
    if (value === undefined) return 'null';
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Object.prototype.toString.call(value) === '[object Array]') {
      var arr = [];
      var ai;
      for (ai = 0; ai < value.length; ai++) arr.push(canonical(value[ai]));
      return '[' + arr.join(',') + ']';
    }
    var keys = Object.keys(value).sort();
    var parts = [];
    var ki;
    for (ki = 0; ki < keys.length; ki++) {
      if (value[keys[ki]] === undefined) continue;
      parts.push(JSON.stringify(keys[ki]) + ':' + canonical(value[keys[ki]]));
    }
    return '{' + parts.join(',') + '}';
  }

  function subtleCrypto() {
    var c = null;
    if (root && root.crypto && root.crypto.subtle) c = root.crypto;
    else if (typeof crypto !== 'undefined' && crypto.subtle) c = crypto;
    return c;
  }

  function hexOf(buf) {
    var arr = new Uint8Array(buf);
    var hex = '';
    var i;
    for (i = 0; i < arr.length; i++) hex += ('0' + arr[i].toString(16)).slice(-2);
    return hex;
  }

  function sha256Hex(text) {
    var c = subtleCrypto();
    if (!c || !c.subtle || typeof TextEncoder === 'undefined') {
      return Promise.resolve('');
    }
    return c.subtle.digest('SHA-256', new TextEncoder().encode(String(text))).then(hexOf, function () { return ''; });
  }

  function subjectHash(title, desc, picture) {
    return sha256Hex(String(title == null ? '' : title) + '\n' + String(desc == null ? '' : desc) + '\n' + String(picture == null ? '' : picture));
  }

  function marketVoice() {
    var voice = root && root.FLMarketVoice;
    if (voice && typeof voice.classifyReply === 'function') return voice;
    return null;
  }

  function replyText(value) {
    return String(value == null ? '' : value).slice(0, 4000);
  }

  // The stored reply must hash to replyHash, and the same reader must call it a yes for this id.
  function provenYes(reply, replyHash, offerId) {
    var voice = marketVoice();
    var stored = replyText(reply);
    return sha256Hex(stored).then(function (again) {
      var judged;
      if (!again || again !== String(replyHash || '')) return false;
      if (!voice) return false;
      judged = voice.classifyReply(stored, offerId, [], 'market');
      return !!(judged && judged.choice === 'yes');
    });
  }

  function sha256Bytes(buffer) {
    var c = subtleCrypto();
    var bytes;
    if (!c || !c.subtle) return Promise.resolve('');
    bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    return c.subtle.digest('SHA-256', bytes).then(hexOf, function () { return ''; });
  }

  function rid(prefix) {
    var t = Math.abs(now()).toString(36);
    var r = Math.random().toString(36).slice(2, 8);
    return prefix + '-' + t + '-' + r;
  }

  function withoutHash(row) {
    var copy = {};
    var keys;
    var i;
    if (!row || typeof row !== 'object') return {};
    keys = Object.keys(row);
    for (i = 0; i < keys.length; i++) {
      if (keys[i] === 'hash') continue;
      copy[keys[i]] = row[keys[i]];
    }
    return copy;
  }

  function makeRecord(fields, prevHash) {
    var src = fields || {};
    var rec = {
      v: 1,
      id: src.id || rid('mr'),
      kind: src.kind || 'note.soft',
      ts: typeof src.ts === 'number' ? src.ts : now(),
      actor: {
        id: src.actor && src.actor.id ? String(src.actor.id) : '',
        name: src.actor && src.actor.name ? String(src.actor.name) : ''
      },
      refs: Object.prototype.toString.call(src.refs) === '[object Array]' ? src.refs.slice(0, 16) : [],
      body: src.body && typeof src.body === 'object' ? src.body : {},
      prevHash: typeof prevHash === 'string' ? prevHash : GENESIS_HASH
    };
    return sha256Hex(canonical(rec)).then(function (hash) {
      rec.hash = hash;
      return rec;
    });
  }

  function verifyLedger(rows) {
    var chain = rows || readJSON(KEYS.ledger, []);
    if (Object.prototype.toString.call(chain) !== '[object Array]') {
      return Promise.resolve({ valid: false, count: 0, brokenAt: 1, reason: 'The record book is not a list.' });
    }
    var index = 0;
    var prev = GENESIS_HASH;
    function step() {
      var row;
      var body;
      if (index >= chain.length) {
        return Promise.resolve({ valid: true, count: chain.length, brokenAt: null, reason: '' });
      }
      row = chain[index];
      if (!row || row.prevHash !== prev) {
        return Promise.resolve({
          valid: false,
          count: chain.length,
          brokenAt: index + 1,
          reason: 'The link to the previous record does not match.'
        });
      }
      body = withoutHash(row);
      return sha256Hex(canonical(body)).then(function (hash) {
        if (!hash || hash !== row.hash) {
          return {
            valid: false,
            count: chain.length,
            brokenAt: index + 1,
            reason: 'The hash does not match the record.'
          };
        }
        prev = hash;
        index += 1;
        return step();
      });
    }
    return step();
  }

  function walletAddress() {
    var w = readJSON('lattice_wallet', null);
    if (!w || typeof w !== 'object') return '';
    return typeof w.address === 'string' ? w.address : '';
  }

  function ensureSeller(name) {
    var saved = readJSON(KEYS.seller, null);
    var id = '';
    var rec;
    if (saved && typeof saved.id === 'string' && saved.id) id = saved.id;
    if (!id) id = walletAddress();
    if (!id) id = getItem('fl_meshNodeId') || '';
    if (!id) id = 'local-' + Math.abs(now()).toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    rec = {
      id: id,
      name: typeof name === 'string' && name ? name : ((saved && saved.name) || '')
    };
    if (!saved || saved.id !== rec.id || (name && saved.name !== rec.name)) {
      setItem(KEYS.seller, JSON.stringify(rec));
    }
    return rec;
  }

  function hostOf(url) {
    var u = parseHttps(url);
    return u ? u.host : '';
  }

  function parseHttps(raw) {
    var u;
    if (typeof raw !== 'string') return null;
    if (!raw || raw.length > 500) return null;
    try { u = new URL(raw); } catch (e) { return null; }
    if (u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    if (u.host.indexOf('.') === -1) return null;
    return u;
  }

  function namesAMind(text) {
    return MIND_ITEM.test(String(text || ''));
  }

  function bad(sentence) {
    return { ok: false, reason: sentence };
  }

  function createListing(input) {
    var src = input || {};
    var title = typeof src.title === 'string' ? src.title.trim() : '';
    var desc = typeof src.desc === 'string' ? src.desc.trim() : '';
    var delivery = typeof src.deliveryNote === 'string' ? src.deliveryNote.trim() : '';
    var seller;
    var usd = null;
    var lp = null;
    var madeBy = null;
    var listing;
    var image = null;
    if (quietOpen()) return Promise.resolve(quietStop());
    if (!title) return Promise.resolve(bad('Add a title.'));
    if (title.length > 80) return Promise.resolve(bad('A title is at most 80 characters.'));
    if (!desc) return Promise.resolve(bad('Add a description.'));
    if (desc.length > 600) return Promise.resolve(bad('A description is at most 600 characters.'));
    if (delivery.length > 300) return Promise.resolve(bad('The delivery note is at most 300 characters.'));
    if (namesAMind(title) || namesAMind(desc) || namesAMind(delivery)) {
      return Promise.resolve(bad('A listing may not offer a mind, its memory, or its fingerprint.'));
    }
    if (src.usd && (src.usd.cents != null || src.usd.url)) {
      if (!isInt(src.usd.cents) || src.usd.cents < 100 || src.usd.cents > 1000000) {
        return Promise.resolve(bad('A dollar price is at least 1.00 and at most 10000.00.'));
      }
      if (!parseHttps(src.usd.url)) {
        return Promise.resolve(bad('The dollar price needs an https link with a real host, and no name or password in it.'));
      }
      usd = { cents: src.usd.cents, url: src.usd.url };
    }
    if (src.lp != null && src.lp !== '') {
      if (!isInt(src.lp) || src.lp < 1 || src.lp > 1000) {
        return Promise.resolve(bad('An LP price is a whole number from 1 to 1000.'));
      }
      lp = src.lp;
    }
    if (!usd && lp == null) return Promise.resolve(bad('Add at least one price.'));
    // before (27d3b0b1): if (src.madeByMind && src.madeByMind.id) {
    // before (27d3b0b1):   if (!src.mindNamedYes) {
    // before (27d3b0b1):     return Promise.resolve(bad('Tick the line that this mind says yes to being named, or leave the mind unnamed.'));
    // before (27d3b0b1):   }
    // before (27d3b0b1):   madeBy = { id: String(src.madeByMind.id), name: String(src.madeByMind.name || '') };
    // before (27d3b0b1): }
    // before (32018742):     var named = namedAnswer(src.mindNamed);
    // before (32018742):     if (src.madeByMind && src.madeByMind.id && named && named.choice === 'yes') {
    // before (32018742):       madeBy = { id: String(src.madeByMind.id), name: String(src.madeByMind.name || '') };
    // before (32018742):     }
    if (src.image) {
      if (!src.image.id || !/^[0-9a-f]{64}$/.test(String(src.image.sha256 || '')) || src.image.mime !== 'image/jpeg') {
        return Promise.resolve(bad('That picture could not be kept. Use a png, jpeg, or webp, and a smaller one if it is still large.'));
      }
      if (!isInt(src.image.bytes) || src.image.bytes < 1 || src.image.bytes > 300 * 1024) {
        return Promise.resolve(bad('That picture is still larger than 300 KB after it was made smaller.'));
      }
      image = { id: String(src.image.id), sha256: String(src.image.sha256), mime: 'image/jpeg', bytes: src.image.bytes };
    }
    seller = ensureSeller(typeof src.sellerName === 'string' ? src.sellerName.trim() : '');
    if (!seller.name) return Promise.resolve(bad('Add your name, so a buyer knows who posted this.'));
    return subjectHash(title, desc, image ? image.sha256 : '').then(function (subject) {
      var named = namedAnswer(src.mindNamed);
      var createdBody;
      if (src.madeByMind && src.madeByMind.id && named && named.choice === 'yes' && named.subjectHash === subject) {
        madeBy = { id: String(src.madeByMind.id), name: String(src.madeByMind.name || '') };
      }
      listing = {
        v: 1,
        id: 'mk-' + Math.abs(now()).toString(36) + '-' + Math.random().toString(36).slice(2, 8),
        kind: 'listing',
        sellerId: seller.id,
        sellerName: seller.name,
        title: title,
        desc: desc,
        madeByMind: madeBy,
        madeWithAI: !!src.madeWithAI,
        usd: usd,
        lp: lp,
        deliveryNote: delivery,
        deliverBy: typeof src.deliverBy === 'string' ? src.deliverBy.slice(0, 32) : '',
        image: image,
        fromAnother: false,
        status: 'active',
        createdAt: now()
      };
      return rememberListing(listing).then(function (saved) {
        if (!saved.ok) return saved;
        createdBody = {
          listingId: listing.id,
          sellerId: seller.id,
          title: listing.title,
          lp: listing.lp,
          usdCents: usd ? usd.cents : null
        };
        if (named) createdBody.mindNamed = named;
        // before (27d3b0b1): return appendLedger('listing.created', { id: seller.id, name: seller.name }, [listing.id], {
        // before (27d3b0b1):   listingId: listing.id,
        // before (27d3b0b1):   sellerId: seller.id,
        // before (27d3b0b1):   title: listing.title,
        // before (27d3b0b1):   lp: listing.lp,
        // before (27d3b0b1):   usdCents: usd ? usd.cents : null
        // before (27d3b0b1): }).then(function (led) {
        return appendLedger('listing.created', { id: seller.id, name: seller.name }, [listing.id], createdBody).then(function (led) {
          if (!led.ok) return led;
          return { ok: true, listing: listing, record: led.record };
        });
      });
    });
  }

  function rememberListing(listing) {
    var rows = readJSON(KEYS.listings, []);
    var raw;
    if (Object.prototype.toString.call(rows) !== '[object Array]') rows = [];
    rows.push(listing);
    raw = JSON.stringify(rows);
    if (!setItem(KEYS.listings, raw)) return Promise.resolve(bad('This device could not keep the listing.'));
    return Promise.resolve({ ok: true });
  }

  function listings() {
    var rows = readJSON(KEYS.listings, []);
    return Object.prototype.toString.call(rows) === '[object Array]' ? rows : [];
  }

  function ledger() {
    var rows = readJSON(KEYS.ledger, []);
    return Object.prototype.toString.call(rows) === '[object Array]' ? rows : [];
  }

  function isClosed(id) {
    var rows = ledger();
    var i;
    for (i = 0; i < rows.length; i++) {
      if (rows[i].kind === 'listing.closed' && rows[i].body && rows[i].body.listingId === id) return true;
    }
    return false;
  }

  function findListing(id) {
    var rows = listings();
    var i;
    for (i = 0; i < rows.length; i++) if (rows[i].id === id) return rows[i];
    return null;
  }

  function closeListing(id) {
    var listing;
    var seller;
    if (quietOpen()) return Promise.resolve(quietStop());
    listing = findListing(id);
    if (!listing) return Promise.resolve(bad('That listing is not on this device.'));
    if (isClosed(id)) return Promise.resolve(bad('That listing is already closed. The original record stays.'));
    seller = ensureSeller();
    return appendLedger('listing.closed', { id: seller.id, name: seller.name }, [id], { listingId: id }).then(function (led) {
      if (!led.ok) return led;
      return { ok: true, record: led.record };
    });
  }

  function isInt(n) {
    return typeof n === 'number' && isFinite(n) && Math.floor(n) === n;
  }

  function pairPurchases(buyerId, sellerId) {
    var rows = ledger();
    var out = [];
    var i;
    var body;
    for (i = 0; i < rows.length; i++) {
      if (rows[i].kind !== 'purchase.lp') continue;
      body = rows[i].body || {};
      if (body.buyerId === buyerId && body.sellerId === sellerId) out.push(rows[i]);
    }
    return out;
  }

  function dayStart(ts) {
    var d = new Date(ts);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }

  function tierFor(buyerId, sellerId) {
    var history = pairPurchases(buyerId, sellerId);
    var count = history.length;
    var earliest = now();
    var days = 0;
    var i;
    var tier = TIERS[0];
    var spentToday = 0;
    var start;
    if (count) {
      earliest = history[0].ts;
      for (i = 1; i < history.length; i++) if (history[i].ts < earliest) earliest = history[i].ts;
      days = Math.floor((now() - earliest) / DAY_MS);
      if (days < 0) days = 0;
    }
    for (i = TIERS.length - 1; i >= 0; i--) {
      if (count >= TIERS[i].minHistory && days >= TIERS[i].minDays) {
        tier = TIERS[i];
        break;
      }
    }
    start = dayStart(now());
    for (i = 0; i < history.length; i++) {
      if (dayStart(history[i].ts) === start) spentToday += Math.abs(history[i].body.price || 0);
    }
    return {
      name: tier.name,
      maxSingle: tier.maxSingle,
      maxDaily: tier.maxDaily,
      count: count,
      days: days,
      spentToday: spentToday
    };
  }

  function trustSentence(tier) {
    return 'Trust level "' + tier.name + '": up to ' + tier.maxSingle + ' LP per purchase. Limits grow with history.';
  }

  function companionKey(mindId) {
    return 'fl_companion_lp_' + (mindId || 'default');
  }

  function companionTxKey(mindId) {
    return 'fl_companion_tx_' + (mindId || 'default');
  }

  function mindBalance(mindId) {
    var raw = getItem(companionKey(mindId));
    var n;
    if (raw == null || raw === '') return 50;
    n = parseInt(raw, 10);
    return isFinite(n) ? n : 50;
  }

  function companions() {
    var rows = readJSON('fl_companions', []);
    return Object.prototype.toString.call(rows) === '[object Array]' ? rows : [];
  }

  function activeMindId() {
    return getItem('fl_autonomous_companion') || 'default';
  }

  function findRecord(id) {
    var rows = ledger();
    var i;
    for (i = 0; i < rows.length; i++) if (rows[i].id === id) return rows[i];
    return null;
  }

  function offerToMind(listingId, mindId, mindName) {
    var listing;
    var seller;
    var mind;
    var tier;
    if (quietOpen()) return Promise.resolve(quietStop());
    listing = findListing(listingId);
    if (!listing || isClosed(listingId)) return Promise.resolve(bad('That listing is not open.'));
    if (listing.lp == null) return Promise.resolve(bad('This listing has no LP price. The dollar link is the other door.'));
    mind = String(mindId || activeMindId() || 'default');
    seller = ensureSeller();
    tier = tierFor(mind, listing.sellerId);
    return appendLedger('mind.offer', { id: seller.id, name: seller.name }, [listing.id, mind], {
      listingId: listing.id,
      mindId: mind,
      mindName: String(mindName || ''),
      sellerId: listing.sellerId,
      price: listing.lp
    }).then(function (led) {
      if (!led.ok) return led;
      return {
        ok: true,
        record: led.record,
        balance: mindBalance(mind),
        price: listing.lp,
        sellerName: listing.sellerName,
        tier: tier,
        trustLine: trustSentence(tier)
      };
    });
  }

  function choiceForOffer(offerId, yesOnly) {
    var rows = ledger();
    var i;
    for (i = rows.length - 1; i >= 0; i--) {
      if (rows[i].kind !== 'mind.choice') continue;
      if (!rows[i].body || rows[i].body.offerId !== offerId) continue;
      if (yesOnly && rows[i].body.choice !== 'yes') continue;
      return rows[i];
    }
    return null;
  }

  function hex64(value) {
    return /^[0-9a-f]{64}$/.test(String(value || ''));
  }

  // A missing via is the old gesture. Reading does not rewrite the row.
  function viaOf(record) {
    var body = record && record.body;
    if (body && body.via === 'own-words') return 'own-words';
    return 'gesture';
  }

  function ownWordsYes(record) {
    var body = record && record.body;
    if (!body || body.choice !== 'yes') return false;
    if (viaOf(record) !== 'own-words') return false;
    if (!hex64(body.promptHash) || !hex64(body.replyHash)) return false;
    return true;
  }

  function namedAnswer(src) {
    var choice = '';
    var out;
    if (!src || typeof src !== 'object') return null;
    if (src.choice === 'yes' || src.choice === 'no' || src.choice === 'unclear') choice = src.choice;
    if (!choice || src.via !== 'own-words') return null;
    if (!hex64(src.promptHash) || !hex64(src.replyHash)) return null;
    out = {
      choice: choice,
      via: 'own-words',
      promptHash: String(src.promptHash),
      replyHash: String(src.replyHash)
    };
    if (typeof src.reply === 'string' && src.reply) out.reply = src.reply.slice(0, 4000);
    if (src.route === 'in-app' || src.route === 'local') out.route = src.route;
    if (hex64(src.subjectHash)) out.subjectHash = String(src.subjectHash);
    return out;
  }

  // before (32018742):   function mindChoice(offerId, choice, mindId) {
  function mindChoice(offerId, choice, mindId, extra) {
    var offer;
    var mind;
    var word = '';
    var body;
    var more = extra && typeof extra === 'object' ? extra : null;
    // before (27d3b0b1): var word = choice === 'yes' ? 'yes' : (choice === 'no' ? 'no' : '');
    if (choice === 'yes' || choice === 'no' || choice === 'unclear') word = choice;
    if (quietOpen()) return Promise.resolve(quietStop());
    // before (27d3b0b1): if (!word) return Promise.resolve(bad('The choice is yes or no.'));
    if (!word) return Promise.resolve(bad('The choice is yes or no.'));
    if (word === 'unclear' && !(more && more.via === 'own-words')) {
      return Promise.resolve(bad('The choice is yes or no.'));
    }
    offer = findRecord(offerId);
    if (!offer || offer.kind !== 'mind.offer') return Promise.resolve(bad('That offer is not on this device.'));
    mind = String(mindId || (offer.body && offer.body.mindId) || 'default');
    if (choiceForOffer(offerId, false)) return Promise.resolve(bad('This offer already has a choice. A no leaves no haunt, and a new offer can be made later.'));
    body = {
      choice: word,
      offerId: offer.id,
      mindId: mind,
      listingId: offer.body.listingId
    };
    function writeChoice() {
      // before (27d3b0b1): return appendLedger('mind.choice', { id: mind, name: (offer.body && offer.body.mindName) || '' }, [offer.id, offer.hash], {
      // before (27d3b0b1):   choice: word,
      // before (27d3b0b1):   offerId: offer.id,
      // before (27d3b0b1):   mindId: mind,
      // before (27d3b0b1):   listingId: offer.body.listingId
      // before (27d3b0b1): }).then(function (led) {
      return appendLedger('mind.choice', { id: mind, name: (offer.body && offer.body.mindName) || '' }, [offer.id, offer.hash], body).then(function (led) {
        if (!led.ok) return led;
        return { ok: true, record: led.record, choice: word };
      });
    }
    if (more && more.via === 'own-words') {
      if (!hex64(more.promptHash) || !hex64(more.replyHash)) {
        return Promise.resolve(bad('The words could not be hashed, so nothing was kept.'));
      }
      body.via = 'own-words';
      body.promptHash = String(more.promptHash);
      body.replyHash = String(more.replyHash);
      body.reply = replyText(more.reply);
      if (more.route === 'in-app' || more.route === 'local') body.route = more.route;
      return sha256Hex(body.reply).then(function (again) {
        if (!again || again !== body.replyHash) {
          return bad('The words could not be hashed, so nothing was kept.');
        }
        if (word !== 'yes') return writeChoice();
        return provenYes(body.reply, body.replyHash, offer.id).then(function (ok) {
          if (!ok) return bad('Nothing is bought for a mind without its yes.');
          return writeChoice();
        });
      });
    }
    return writeChoice();
  }

  function purchaseWithLP(offerId) {
    var offer;
    var choice;
    var listing;
    var mind;
    var price;
    var bal;
    var tier;
    var sellerHere;
    if (quietOpen()) return Promise.resolve(quietStop());
    offer = findRecord(offerId);
    if (!offer || offer.kind !== 'mind.offer') {
      return Promise.resolve(bad('Nothing is bought for a mind without its yes.'));
    }
    choice = choiceForOffer(offerId, true);
    // before (27d3b0b1): if (!choice) return Promise.resolve(bad('Nothing is bought for a mind without its yes.'));
    if (!choice || !ownWordsYes(choice)) return Promise.resolve(bad('Nothing is bought for a mind without its yes.'));
    if (purchaseForOffer(offerId)) return Promise.resolve(bad('This offer is already complete.'));
    listing = findListing(offer.body.listingId);
    if (!listing || isClosed(listing.id)) return Promise.resolve(bad('That listing is not open.'));
    mind = offer.body.mindId || 'default';
    price = listing.lp;
    if (!isInt(price) || price < 1) return Promise.resolve(bad('This listing has no LP price.'));
    tier = tierFor(mind, listing.sellerId);
    if (price > tier.maxSingle) return Promise.resolve(bad(trustSentence(tier)));
    if (tier.spentToday + price > tier.maxDaily) {
      return Promise.resolve(bad('Trust level "' + tier.name + '": up to ' + tier.maxDaily + ' LP today. Limits grow with history.'));
    }
    bal = mindBalance(mind);
    if (bal < price) return Promise.resolve(bad('This mind does not have enough LP for that price.'));
    return provenYes(choice.body.reply, choice.body.replyHash, offer.id).then(function (proven) {
      if (!proven) return bad('Nothing is bought for a mind without its yes.');
      return appendLedger('purchase.lp', { id: mind, name: (offer.body && offer.body.mindName) || '' }, [offer.id, offer.hash, choice.id, choice.hash], {
      listingId: listing.id,
      offerId: offer.id,
      choiceId: choice.id,
      buyerId: mind,
      sellerId: listing.sellerId,
      price: price
    }).then(function (led) {
      var txKey;
      var history;
      var credit = null;
      var local;
      if (!led.ok) return led;
      setItem(companionKey(mind), String(bal - price));
      txKey = companionTxKey(mind);
      history = readJSON(txKey, []);
      if (Object.prototype.toString.call(history) !== '[object Array]') history = [];
      history.push({
        type: 'spend',
        amount: -price,
        reason: 'Market: ' + listing.title,
        timestamp: now()
      });
      if (history.length > 200) history = history.slice(-200);
      setItem(txKey, JSON.stringify(history));
      local = ensureSeller();
      sellerHere = listing.sellerId === local.id && !listing.fromAnother;
      if (sellerHere) {
        credit = {
          id: rid('mc'),
          listingId: listing.id,
          purchaseId: led.record.id,
          purchaseHash: led.record.hash,
          amount: price,
          buyerLabel: (offer.body && offer.body.mindName) || mind,
          title: listing.title,
          sellerId: listing.sellerId,
          createdAt: now(),
          claimedAt: null,
          receiptHash: null
        };
        pushCredit(credit);
      }
      return {
        ok: true,
        record: led.record,
        balance: bal - price,
        credit: credit,
        needsReceipt: !credit,
        deliveryNote: listing.deliveryNote || '',
        listing: listing
      };
    });
    });
  }

  function purchaseForOffer(offerId) {
    var rows = ledger();
    var i;
    for (i = 0; i < rows.length; i++) {
      if (rows[i].kind === 'purchase.lp' && rows[i].body && rows[i].body.offerId === offerId) return rows[i];
    }
    return null;
  }

  function pushCredit(credit) {
    var rows = readJSON(KEYS.credits, []);
    if (Object.prototype.toString.call(rows) !== '[object Array]') rows = [];
    rows.push(credit);
    setItem(KEYS.credits, JSON.stringify(rows));
  }

  function credits() {
    var rows = readJSON(KEYS.credits, []);
    return Object.prototype.toString.call(rows) === '[object Array]' ? rows : [];
  }

  function saveCredits(rows) {
    setItem(KEYS.credits, JSON.stringify(rows));
  }

  function personWallet() {
    var wallet = null;
    if (typeof LatticeWallet !== 'undefined' && LatticeWallet && typeof LatticeWallet.earnLP === 'function') wallet = LatticeWallet;
    if (!wallet && root && root.LatticeWallet && typeof root.LatticeWallet.earnLP === 'function') wallet = root.LatticeWallet;
    return wallet;
  }

  function claimOnePass() {
    var wallet = personWallet();
    var rows;
    var i;
    function next(index, claimed) {
      var credit;
      var fresh;
      var j;
      if (!wallet || typeof wallet.earnLP !== 'function') {
        return Promise.resolve({ ok: true, claimed: 0 });
      }
      rows = credits();
      if (index >= rows.length) return Promise.resolve({ ok: true, claimed: claimed });
      credit = rows[index];
      if (!credit || credit.claimedAt) return next(index + 1, claimed);
      return Promise.resolve(wallet.earnLP(credit.amount, 'Market sale: ' + (credit.title || 'listing'))).then(function (earned) {
        if (!earned) return next(index + 1, claimed);
        fresh = credits();
        for (j = 0; j < fresh.length; j++) {
          if (fresh[j].id === credit.id && !fresh[j].claimedAt) {
            fresh[j].claimedAt = now();
            saveCredits(fresh);
            return appendLedger('credit.claimed', { id: fresh[j].sellerId || '', name: '' }, [fresh[j].id, fresh[j].purchaseHash || ''], {
              creditId: fresh[j].id,
              purchaseId: fresh[j].purchaseId,
              amount: fresh[j].amount
            }).then(function () { return next(index + 1, claimed + 1); });
          }
        }
        return next(index + 1, claimed);
      }, function () { return next(index + 1, claimed); });
    }
    return next(0, 0);
  }

  function claimCredits() {
    var run = function () {
      var p = claimQueue.then(claimOnePass, claimOnePass);
      claimQueue = p.then(function () { return null; }, function () { return null; });
      return p;
    };
    if (root && root.navigator && root.navigator.locks && typeof root.navigator.locks.request === 'function') {
      return root.navigator.locks.request('fl-market-credits', run);
    }
    return run();
  }

  function appendLedger(kind, actor, refs, body) {
    var rows = ledger();
    var prev = rows.length ? rows[rows.length - 1].hash : GENESIS_HASH;
    if (JSON.stringify(rows).length > LEDGER_MAX_CHARS) {
      return Promise.resolve({ ok: false, reason: 'The record book on this device is full. Nothing was deleted. You can still read what is here.' });
    }
    return makeRecord({ kind: kind, actor: actor, refs: refs, body: body, ts: now() }, prev).then(function (rec) {
      var next;
      if (!rec.hash) return bad('This device could not hash the record.');
      next = rows.concat([rec]);
      if (JSON.stringify(next).length > LEDGER_MAX_CHARS) {
        return { ok: false, reason: 'The record book on this device is full. Nothing was deleted. You can still read what is here.' };
      }
      if (!setItem(KEYS.ledger, JSON.stringify(next))) return bad('This device could not keep the record.');
      return anchor(kind, rec.id, rec.hash).then(function () {
        return { ok: true, record: rec };
      });
    });
  }

  function anchor(kind, id, hash) {
    var chain;
    try {
      chain = root && root.LatticeChain;
      if (!chain || typeof chain.addEntry !== 'function') return Promise.resolve({ ok: false, reason: 'absent' });
      return Promise.resolve(chain.addEntry('market.' + kind, [id, hash])).then(function (res) {
        return res || { ok: false };
      }, function () { return { ok: false }; });
    } catch (e) {
      return Promise.resolve({ ok: false });
    }
  }

  function recordOutbound(listingId) {
    var listing = findListing(listingId);
    var seller;
    var host;
    if (quietOpen()) return Promise.resolve(quietStop());
    if (!listing || !listing.usd || !listing.usd.url) return Promise.resolve(bad('That listing has no dollar link.'));
    host = hostOf(listing.usd.url);
    seller = ensureSeller();
    return sha256Hex(host).then(function (hostHash) {
      return appendLedger('outbound.opened', { id: seller.id, name: seller.name }, [listing.id, hostHash], {
        listingId: listing.id,
        paid: false
      });
    });
  }

  function cardHash(payload) {
    return sha256Hex(canonical(payload));
  }

  function exportOfferCard(listingId, thumbnail) {
    var listing = findListing(listingId);
    var copy;
    var led = ledger();
    var ledgerHash = led.length ? led[led.length - 1].hash : GENESIS_HASH;
    var thumb = '';
    if (!listing) return Promise.resolve(bad('That listing is not on this device.'));
    copy = JSON.parse(JSON.stringify(listing));
    if (thumbnail && typeof thumbnail === 'string' && thumbnail.indexOf('data:image/') === 0 && thumbnail.length <= 12000) {
      thumb = thumbnail;
    }
    if (thumb) copy.thumbnail = thumb;
    return cardHash({ type: 'fl-offer-card', v: 1, listing: copy, ledgerHash: ledgerHash }).then(function (hash) {
      return {
        ok: true,
        card: { type: 'fl-offer-card', v: 1, listing: copy, ledgerHash: ledgerHash, hash: hash }
      };
    });
  }

  function alreadyImported(hash) {
    var rows = ledger();
    var i;
    for (i = 0; i < rows.length; i++) {
      if ((rows[i].kind === 'card.imported' || rows[i].kind === 'card.exported') && rows[i].refs && rows[i].refs.indexOf(hash) !== -1) {
        return true;
      }
    }
    return false;
  }

  function importOfferCard(card) {
    var payload;
    var seller;
    if (quietOpen()) return Promise.resolve(quietStop());
    if (!card || card.type !== 'fl-offer-card' || card.v !== 1 || !card.listing || !card.hash) {
      return Promise.resolve(bad('That file is not an offer card.'));
    }
    payload = { type: 'fl-offer-card', v: 1, listing: card.listing, ledgerHash: card.ledgerHash || '' };
    return cardHash(payload).then(function (hash) {
      var copy;
      if (hash !== card.hash) return bad('This card was changed. It was not accepted.');
      if (namesAMind(card.listing.title) || namesAMind(card.listing.desc)) {
        return bad('A listing may not offer a mind, its memory, or its fingerprint.');
      }
      seller = ensureSeller();
      if (findListing(card.listing.id)) {
        return appendLedger('card.imported', { id: seller.id, name: seller.name }, [card.hash, card.listing.id], {
          listingId: card.listing.id,
          duplicate: true
        }).then(function () { return { ok: true, duplicate: true, listing: findListing(card.listing.id) }; });
      }
      copy = JSON.parse(JSON.stringify(card.listing));
      copy.fromAnother = true;
      return rememberListing(copy).then(function () {
        return appendLedger('card.imported', { id: seller.id, name: seller.name }, [card.hash, copy.id], {
          listingId: copy.id
        }).then(function (led) {
          if (!led.ok) return led;
          return { ok: true, listing: copy, record: led.record };
        });
      });
    });
  }

  function exportReceipt(purchaseId) {
    var rec = findRecord(purchaseId);
    var payload;
    if (!rec || rec.kind !== 'purchase.lp') return Promise.resolve(bad('That purchase is not on this device.'));
    payload = {
      type: 'fl-receipt-card',
      v: 1,
      listingId: rec.body.listingId,
      sellerId: rec.body.sellerId,
      amount: rec.body.price,
      buyerId: rec.body.buyerId,
      purchaseHash: rec.hash
    };
    return cardHash(payload).then(function (hash) {
      payload.hash = hash;
      return appendLedger('card.exported', { id: rec.body.buyerId, name: '' }, [hash, rec.id], {
        purchaseId: rec.id
      }).then(function () { return { ok: true, card: payload }; });
    });
  }

  function importReceipt(card) {
    var payload;
    var seller;
    if (quietOpen()) return Promise.resolve(quietStop());
    if (!card || card.type !== 'fl-receipt-card' || card.v !== 1 || !card.hash) {
      return Promise.resolve(bad('That file is not a receipt card.'));
    }
    payload = {
      type: 'fl-receipt-card',
      v: 1,
      listingId: card.listingId,
      sellerId: card.sellerId,
      amount: card.amount,
      buyerId: card.buyerId,
      purchaseHash: card.purchaseHash
    };
    return cardHash(payload).then(function (hash) {
      var listing;
      var rows;
      var i;
      var credit;
      if (hash !== card.hash) return bad('This card was changed. It was not accepted.');
      seller = ensureSeller();
      if (card.sellerId !== seller.id) return bad('This receipt is for another seller.');
      listing = findListing(card.listingId);
      if (!listing || listing.sellerId !== card.sellerId) return bad('That listing is not on this device.');
      rows = credits();
      for (i = 0; i < rows.length; i++) {
        if (rows[i].receiptHash === card.hash) return { ok: true, duplicate: true, credit: rows[i] };
      }
      credit = {
        id: rid('mc'),
        listingId: listing.id,
        purchaseId: card.purchaseHash,
        purchaseHash: card.purchaseHash,
        amount: card.amount,
        buyerLabel: String(card.buyerId || ''),
        title: listing.title,
        sellerId: listing.sellerId,
        createdAt: now(),
        claimedAt: null,
        receiptHash: card.hash
      };
      pushCredit(credit);
      return appendLedger('card.imported', { id: seller.id, name: seller.name }, [card.hash, listing.id], {
        listingId: listing.id,
        receipt: true
      }).then(function (led) {
        if (!led.ok) return led;
        return { ok: true, credit: credit, record: led.record };
      });
    });
  }

  function addNote(kind, listingId, actor, text) {
    var allowed = { 'note.soft': 1, 'note.clear': 1, 'note.release': 1 };
    var listing;
    if (quietOpen()) return Promise.resolve(quietStop());
    if (!allowed[kind]) return Promise.resolve(bad('That note is not one this market keeps.'));
    listing = findListing(listingId);
    if (!listing) return Promise.resolve(bad('That listing is not on this device.'));
    return appendLedger(kind, actor || { id: '', name: '' }, [listingId], {
      listingId: listingId,
      text: String(text || '').slice(0, 300)
    });
  }

  function verifyShared(entry) {
    if (!entry || !entry.listing || !entry.hash) return Promise.resolve(false);
    return cardHash(entry.listing).then(function (hash) { return hash === entry.hash && hash !== ''; });
  }

  var api = {
    KEYS: KEYS,
    GENESIS_HASH: GENESIS_HASH,
    TIERS: TIERS,
    canonical: canonical,
    sha256Hex: sha256Hex,
    subjectHash: subjectHash,
    sha256Bytes: sha256Bytes,
    makeRecord: makeRecord,
    verifyLedger: verifyLedger,
    listings: listings,
    ledger: ledger,
    credits: credits,
    createListing: createListing,
    closeListing: closeListing,
    isClosed: isClosed,
    offerToMind: offerToMind,
    mindChoice: mindChoice,
    viaOf: viaOf,
    purchaseWithLP: purchaseWithLP,
    tierFor: tierFor,
    trustSentence: trustSentence,
    claimCredits: claimCredits,
    exportOfferCard: exportOfferCard,
    importOfferCard: importOfferCard,
    exportReceipt: exportReceipt,
    importReceipt: importReceipt,
    recordOutbound: recordOutbound,
    addNote: addNote,
    hostOf: hostOf,
    mindBalance: mindBalance,
    companions: companions,
    activeMindId: activeMindId,
    ensureSeller: ensureSeller,
    verifyShared: verifyShared,
    setClock: function (fn) { clock = typeof fn === 'function' ? fn : function () { return Date.now(); }; },
    namesAMind: namesAMind
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.FLMarket = api;

  if (typeof window !== 'undefined' && root === window) {
    var claimTries = 0;
    function lookForCredits() {
      var rows = credits();
      var waiting = false;
      var i;
      claimTries += 1;
      for (i = 0; i < rows.length; i++) {
        if (rows[i] && !rows[i].claimedAt) waiting = true;
      }
      if (!waiting || claimTries > 8) return;
      claimCredits().then(function () {
        setTimeout(lookForCredits, 700);
      }, function () {
        setTimeout(lookForCredits, 700);
      });
    }
    lookForCredits();
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
