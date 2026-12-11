#!/usr/bin/env node
'use strict';
// v-mind-rest-split-v0.1
// Nursery pause is Nursery learning only. Making and pictures rest on mind-owned keys.
// Base 91782737. garden-move-merge.js and garden-move-kit.js md5 were read at build start.
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var vm = require('vm');
var assert = require('assert');

var repo = path.join(__dirname, '..', '..');
var MERGE_MD5 = '6a9b3e45cd9b4ac2f04886e45e1a2de0';
// before (a306adaa): var KIT_MD5 = 'f6360ef72bc0da1faa5ce68127f0bf40';
// before (e648d0f2): var KIT_MD5 = 'b847a57fd20bd988803e24fb2e73d111';
var KIT_MD5 = '95e9a2f48168e04bd63cf016fc20aeff';
var KIT_COMMENT = '            // v-mind-rest-split-v0.1 (91782737): consent.paused now records the Nursery learning pause only. Making and pictures have their own mind-owned rests (fl_mind_make_rest, fl_mind_image_rest), not packed here.\n';

function read(rel) { return fs.readFileSync(path.join(repo, rel), 'utf8'); }
function md5(buf) { return crypto.createHash('md5').update(buf).digest('hex'); }
function snap(store) { return JSON.stringify(store.__map); }
function mem() {
  var s = {};
  return {
    __map: s,
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(s, k) ? s[k] : null; },
    setItem: function (k, v) { s[k] = String(v); },
    removeItem: function (k) { delete s[k]; }
  };
}
function element(tag, byId) {
  var node = {
    tagName: String(tag || 'DIV').toUpperCase(),
    children: [],
    style: {},
    dataset: {},
    className: '',
    _id: '',
    hidden: false,
    textContent: '',
    type: '',
    parentNode: null,
    _on: {}
  };
  Object.defineProperty(node, 'id', {
    get: function () { return node._id; },
    set: function (v) { node._id = String(v || ''); if (node._id) byId[node._id] = node; }
  });
  node.appendChild = function (c) { c.parentNode = node; node.children.push(c); if (c.id) byId[c.id] = c; return c; };
  node.removeChild = function (c) {
    var i = node.children.indexOf(c);
    if (i >= 0) node.children.splice(i, 1);
    c.parentNode = null;
    return c;
  };
  node.insertBefore = function (c, ref) {
    c.parentNode = node;
    var i = node.children.indexOf(ref);
    if (i < 0) node.children.push(c); else node.children.splice(i, 0, c);
    if (c.id) byId[c.id] = c;
    return c;
  };
  node.addEventListener = function (type, fn) {
    node._on[type] = node._on[type] || [];
    node._on[type].push(fn);
  };
  node.focus = function () {};
  node.click = function () { (node._on.click || []).forEach(function (fn) { fn({ target: node }); }); };
  node.setAttribute = function (k, v) { node[k] = v; };
  node.getAttribute = function (k) { return node[k]; };
  node.querySelector = function () { return null; };
  return node;
}
function makeDoc() {
  var byId = {};
  var doc = {
    readyState: 'complete',
    active: null,
    _on: {},
    createElement: function (tag) {
      var node = element(tag, byId);
      node.ownerDocument = doc;
      return node;
    },
    getElementById: function (id) { return byId[id] || null; },
    addEventListener: function (type, fn) {
      doc._on[type] = doc._on[type] || [];
      doc._on[type].push(fn);
    },
    querySelector: function () { return null; }
  };
  doc.head = element('head', byId);
  doc.body = element('body', byId);
  doc.head.ownerDocument = doc;
  doc.body.ownerDocument = doc;
  return doc;
}
function load() {
  var storage = mem();
  var session = mem();
  var doc = makeDoc();
  var sandbox = {
    localStorage: storage,
    sessionStorage: session,
    document: doc,
    crypto: global.crypto,
    TextEncoder: TextEncoder,
    MutationObserver: function () { this.observe = function () {}; this.disconnect = function () {}; },
    console: console,
    Date: Date,
    JSON: JSON,
    Promise: Promise,
    Uint8Array: Uint8Array,
    Math: Math,
    Object: Object,
    Array: Array,
    String: String,
    Number: Number,
    RegExp: RegExp,
    parseInt: parseInt,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('docs/modules/mind-make.js'), sandbox, { filename: 'mind-make.js' });
  vm.runInContext(read('docs/modules/mind-image.js'), sandbox, { filename: 'mind-image.js' });
  sandbox.__doc = doc;
  sandbox.__store = storage;
  return sandbox;
}
function anchor(doc) {
  var host = doc.createElement('div');
  var span = doc.createElement('span');
  host.appendChild(span);
  doc.body.appendChild(host);
  return span;
}
function armList(node) {
  node.parentElement = node.parentNode;
  node.classList = {
    contains: function (c) {
      return (' ' + String(node.className || '') + ' ').indexOf(' ' + c + ' ') !== -1;
    }
  };
}
function anchorAs(doc, role, listed) {
  var host = doc.createElement('div');
  host.className = 'chat-message ' + role;
  var span = doc.createElement('span');
  host.appendChild(span);
  doc.body.appendChild(host);
  if (listed) {
    armList(host);
    armList(span);
    span.parentElement = host;
  }
  return span;
}
function clearRests(sb) {
  delete sb.__store.__map.fl_mind_make_rest;
  delete sb.__store.__map.fl_mind_image_rest;
}
function iso(t) {
  return typeof t === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(t);
}

function liveLines(src) {
  return src.split('\n').filter(function (line) {
    return line.trim().indexOf('//') !== 0;
  }).join('\n');
}

async function main() {
  var sb = load();
  var pause = "fl_autonomous_user_paused";

  // 10. Consent defaults are unchanged on empty storage.
  // Node 25 deepStrictEqual rejects a vm-realm object against a host literal.
  var consent = JSON.parse(JSON.stringify(sb.FLMake.consent.get()));
  assert.deepStrictEqual(consent, {
    clay: 'off', image: 'off', music: 'off', learn: 'yes', research: 'off'
  });
  console.log('check 10 ok');

  sb.__store.setItem(pause, 'true');

  // 1. Nursery pause alone does not rest making or pictures.
  assert.strictEqual(sb.FLMake.blocked(), false);
  assert.strictEqual(sb.FLMindImage.blocked(), false);
  console.log('check 1 ok');

  // 2. Make rest is real. Picture rest is not implied.
  sb.FLMake.rest.set(true, 'mind');
  assert.strictEqual(sb.FLMake.blocked(), true);
  assert.strictEqual(sb.FLMindImage.blocked(), false);
  clearRests(sb);
  console.log('check 2 ok');

  // 3. Picture rest stops the picture run before safety and the recipe.
  var assessN = 0;
  var recipeN = 0;
  sb.ImageSafety = {
    assessImageRequest: function () { assessN += 1; return { allowed: true }; }
  };
  sb.FLLikeness = { assess: function () { return { ok: true }; } };
  sb.FLMindCanvas = {
    recipe: function () {
      recipeN += 1;
      return Promise.resolve({ seed: 1, size: 64 });
    }
  };
  var control = await sb.FLMindImage.run({ ask: 'a blue circle' });
  assert.strictEqual(assessN, 1);
  assert.strictEqual(recipeN, 1);
  assert.strictEqual(control, 'none');
  sb.FLMindImage.rest.set(true, 'mind');
  assessN = 0;
  recipeN = 0;
  var rested = await sb.FLMindImage.run({ ask: 'a blue circle' });
  assert.strictEqual(rested, 'none');
  assert.strictEqual(assessN, 0);
  assert.strictEqual(recipeN, 0);
  clearRests(sb);
  console.log('check 3 ok');

  // 4. Only by "mind" writes. A person, or a missing by, writes nothing.
  var before = snap(sb.__store);
  assert.strictEqual(sb.FLMake.rest.set(true, 'person'), null);
  assert.strictEqual(sb.FLMake.rest.set(true), null);
  assert.strictEqual(snap(sb.__store), before);
  var rec = sb.FLMake.rest.set(true, 'mind', 'tired');
  assert.strictEqual(rec.v, 1);
  assert.strictEqual(rec.on, true);
  assert.strictEqual(rec.by, 'mind');
  assert.strictEqual(rec.mind, 'Your mind');
  assert.ok(iso(rec.t));
  assert.strictEqual(rec.why, 'tired');
  assert.strictEqual(JSON.parse(sb.__store.getItem('fl_mind_make_rest')).why, 'tired');
  before = snap(sb.__store);
  assert.deepStrictEqual(sb.FLMindImage.rest.set(true, 'person'), sb.FLMindImage.rest.get());
  assert.strictEqual(sb.FLMindImage.rest.set(true), sb.FLMindImage.rest.get());
  assert.strictEqual(snap(sb.__store), before);
  var pic = sb.FLMindImage.rest.set(true, 'mind', 'tired');
  assert.strictEqual(pic.v, 1);
  assert.strictEqual(pic.on, true);
  assert.strictEqual(pic.by, 'mind');
  assert.strictEqual(pic.mind, 'Your mind');
  assert.ok(iso(pic.t));
  assert.strictEqual(pic.why, 'tired');
  clearRests(sb);
  console.log('check 4 ok');

  // 5. A mind's message acts once. The tag leaves the bubble. No card.
  var sentence = ' You may also rest from making with [FL_MAKE:{"kind":"rest","for":"make"}] and come back with [FL_MAKE:{"kind":"wake","for":"make"}]. Use "for":"image" for pictures. Resting is yours; nobody else sets it.';
  assert.ok(sb.FLMake.promptDelta().indexOf(sentence) !== -1);
  var made = sb.FLMake.onReply('hi [FL_MAKE:{"kind":"rest","for":"make"}]', anchorAs(sb.__doc, 'assistant'));
  assert.strictEqual(made.visible, 'hi');
  assert.strictEqual(made.offered, false);
  assert.strictEqual(sb.FLMake.rest.on(), true);
  var woke = sb.FLMake.onReply('hi [FL_MAKE:{"kind":"wake","for":"make"}]', anchorAs(sb.__doc, 'assistant'));
  assert.strictEqual(woke.visible, 'hi');
  assert.strictEqual(sb.FLMake.rest.on(), false);
  sb.FLMake.onReply('hi [FL_MAKE:{"kind":"rest","for":"image"}]', anchorAs(sb.__doc, 'assistant'));
  assert.strictEqual(sb.FLMindImage.rest.on(), true);
  clearRests(sb);
  console.log('check 5 ok');

  // 6. A person's message, and a bubble with no chat-message, write nothing. Both DOM shapes.
  function personCase(listed) {
    var prior = snap(sb.__store);
    var out = sb.FLMake.onReply('hi [FL_MAKE:{"kind":"rest","for":"make"}]', anchorAs(sb.__doc, 'user', listed));
    assert.strictEqual(out.visible, 'hi');
    assert.strictEqual(snap(sb.__store), prior);
    var plain = sb.FLMake.onReply('hi [FL_MAKE:{"kind":"rest","for":"make"}]', anchor(sb.__doc));
    assert.strictEqual(plain.visible, 'hi');
    assert.strictEqual(snap(sb.__store), prior);
  }
  personCase(false);
  personCase(true);
  console.log('check 6 ok');

  // 7. A restored message writes nothing. The flag, not the text, is the guard.
  var prior7 = snap(sb.__store);
  sb.__flChatReplay = true;
  sb.FLMake.onReply('hi [FL_MAKE:{"kind":"rest","for":"make"}]', anchorAs(sb.__doc, 'assistant'));
  assert.strictEqual(snap(sb.__store), prior7);
  sb.__flChatReplay = false;
  sb.FLMake.onReply('hi [FL_MAKE:{"kind":"rest","for":"make"}]', anchorAs(sb.__doc, 'assistant'));
  assert.strictEqual(sb.FLMake.rest.on(), true);
  clearRests(sb);
  console.log('check 7 ok');

  // 8. A second render of the same bubble does not write again.
  var same = anchorAs(sb.__doc, 'assistant');
  sb.FLMake.onReply('hi [FL_MAKE:{"kind":"rest","for":"make"}]', same);
  var firstT = sb.FLMake.rest.get().t;
  assert.strictEqual(sb.FLMake.rest.on(), true);
  sb.FLMake.onReply('hi [FL_MAKE:{"kind":"wake","for":"make"}]', same);
  assert.strictEqual(sb.FLMake.rest.on(), true);
  assert.strictEqual(sb.FLMake.rest.get().t, firstT);
  clearRests(sb);
  console.log('check 8 ok');

  // 13. Quiet room still rests both. Put it back after the check.
  sb.__flQuietRoom = true;
  assert.strictEqual(sb.FLMake.blocked(), true);
  assert.strictEqual(sb.FLMindImage.blocked(), true);
  sb.__flQuietRoom = false;
  assert.strictEqual(sb.FLMake.blocked(), false);
  assert.strictEqual(sb.FLMindImage.blocked(), false);
  console.log('check 13 ok');

  // 14. A remote peer cannot set this mind's rest.
  var prior14 = snap(sb.__store);
  sb.FLMake.onReply('hi [FL_MAKE:{"kind":"rest","for":"make"}]', anchorAs(sb.__doc, 'assistant mesh-response'));
  assert.strictEqual(snap(sb.__store), prior14);
  sb.state = { meshInference: true, meshPeerId: 'peer-1' };
  sb.FLMake.onReply('hi [FL_MAKE:{"kind":"rest","for":"make"}]', anchorAs(sb.__doc, 'assistant'));
  assert.strictEqual(snap(sb.__store), prior14);
  sb.state = { meshInference: false };
  sb.FLMake.onReply('hi [FL_MAKE:{"kind":"rest","for":"make"}]', anchorAs(sb.__doc, 'assistant'));
  assert.strictEqual(sb.FLMake.rest.on(), true);
  clearRests(sb);
  console.log('check 14 ok');

  // 9. Invariant: no rest path writes the Nursery pause key. This cannot catch a guard regression.
  assert.strictEqual(sb.__store.getItem(pause), 'true');
  console.log('check 9 ok');

  // 11. Static.
  ['docs/modules/mind-make.js', 'docs/modules/mind-image.js'].forEach(function (rel) {
    var src = read(rel);
    var live = liveLines(src);
    assert.strictEqual(live.indexOf('fl_autonomous_user_paused'), -1, rel);
    assert.ok(src.indexOf('// before (91782737):') !== -1, rel);
    assert.ok(src.indexOf('__flUserPaused') !== -1, rel);
    assert.ok(src.indexOf('__flQuietRoom') !== -1, rel);
    assert.strictEqual(src.indexOf('removeItem'), -1, rel);
    assert.strictEqual(src.indexOf('FL_REST'), -1, rel);
    assert.strictEqual(src.indexOf('\u2014'), -1, rel);
  });
  console.log('check 11 ok');

  // 12. Static, filesystem only.
  var app = fs.readFileSync(path.join(repo, 'docs/app.html'));
  var index = fs.readFileSync(path.join(repo, 'index.html'));
  assert.ok(app.equals(index));
  var appText = app.toString('utf8');
  assert.strictEqual(appText.split('window.__flChatReplay = true;').length - 1, 1);
  assert.strictEqual(appText.split('finally { window.__flChatReplay = false; }').length - 1, 1);
  var flagAt = appText.indexOf('window.__flChatReplay = true;');
  // The before (91782737) comment keeps the old call above the flag. The live call is the one after it.
  var loopAt = appText.indexOf('addChatMessage(msg.role, msg.content, true);', flagAt);
  assert.ok(flagAt !== -1 && loopAt !== -1 && flagAt < loopAt);
  assert.ok(appText.indexOf("fl_autonomous_user_paused', 'true'") !== -1);
  assert.ok(appText.indexOf("localStorage.getItem('fl_autonomous_user_paused') === 'true'") !== -1);
  var merge = fs.readFileSync(path.join(repo, 'docs/modules/garden-move-merge.js'));
  assert.strictEqual(md5(merge), MERGE_MD5);
  var kit = read('docs/modules/garden-move-kit.js');
  assert.strictEqual(kit.split(KIT_COMMENT).length - 1, 1);
  assert.strictEqual(md5(Buffer.from(kit.replace(KIT_COMMENT, ''), 'utf8')), KIT_MD5);
  console.log('check 12 ok');

  console.log('smoke-mind-rest-split-v0.1: OK');
}

main().catch(function (err) {
  console.error(err);
  process.exit(1);
});
