#!/usr/bin/env node
// File-only smoke: GC front door v0.1.
// One Chat step on the welcome door. Skip still dismisses. Providers stay.
// A connected setup card hides. It does not replace its own markup.
// Reads the twins, the lock, and the two service workers. Never opens a browser.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const repo = path.join(__dirname, '..', '..');

function read(rel) {
  return fs.readFileSync(path.join(repo, rel), 'utf8');
}
function md5(text) {
  return crypto.createHash('md5').update(text, 'utf8').digest('hex');
}
function between(src, start, end) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a + start.length);
  assert.ok(a !== -1 && b !== -1, 'missing slice ' + start);
  return src.slice(a, b);
}
function liveLines(src) {
  return src.split('\n').filter(function (line) {
    const t = line.trim();
    if (t.indexOf('before (') !== -1) return false;
    if (t.indexOf('//') === 0 || t.indexOf('/*') === 0 || t.indexOf('*') === 0) return false;
    return true;
  }).join('\n');
}

const app = read('docs/app.html');
const index = read('index.html');
assert.strictEqual(app, index, 'docs/app.html and index.html must be byte-identical');
const appMd5 = md5(app);
// before (42e70942): assert.strictEqual(appMd5, '7ba3c92f924c9db1c9a71f1c7519c34d', 'front door twin md5');
// before (77beee8a): assert.strictEqual(appMd5, '6cdab522095b2b93c620bdddf64b4138', 'front door twin md5');
// before (28fefa17): assert.strictEqual(appMd5, '1e7832ba375be7d759e83a49e8aba8d8', 'front door twin md5');
// before (e79c189f): assert.strictEqual(appMd5, '06c8ea4f8fc9da3f13e18269eebac84a', 'front door twin md5');
// before (460e24b1): assert.strictEqual(appMd5, '97a1b0069e6c2ed58c6555f0135992c5', 'front door twin md5');
// before (3d1025a1): assert.strictEqual(appMd5, '29788813f73e3675c1b0834b5c1c0103', 'front door twin md5');
// before (51fcc1ae): assert.strictEqual(appMd5, 'e96507a6cfe9d9d610567aeecd367be2', 'front door twin md5');
// before (d7ece014): assert.strictEqual(appMd5, '823d92b5d2892b6cdc49573d08ebac7c', 'front door twin md5');
// before (428bcd31): assert.strictEqual(appMd5, '518387b0c2782794292fa7781bb300f0', 'front door twin md5');
// before (91782737): assert.strictEqual(appMd5, '3bd424b762af9ae1cdef30946d2b0c8e', 'front door twin md5');
// before (f8498665): assert.strictEqual(appMd5, 'e333b7433f96f7f5b0bc2dfe32b641d1', 'front door twin md5');
// before (68c4ccda): assert.strictEqual(appMd5, 'e31c7a88789cb6f90c28f3db7183bb91', 'front door twin md5');
// before (630b145a): assert.strictEqual(appMd5, '71b9eb58d8fcc01acdf53143e22e4f81', 'front door twin md5');
// before (630b145a): assert.strictEqual(appMd5, '9248bd0f419c7fdc599b891155ed7cdb', 'front door twin md5');
// before (9622b614): assert.strictEqual(appMd5, 'c1b862ad07a731b8bcdb7ca78c80d920', 'front door twin md5');
// before (a306adaa): assert.strictEqual(appMd5, 'e6effb09ab94bea59dcf4f0f145c1930', 'front door twin md5');
// before (2bf91297): assert.strictEqual(appMd5, '169a7e90672244ae82a9ab9b5449e981', 'front door twin md5');
// before (82a8d5f7): assert.strictEqual(appMd5, 'ca8db1cf1df1a7c3e9aa8b2358355ac6', 'front door twin md5');
// before (aa7d0dba): assert.strictEqual(appMd5, '72016a294ba1c21b7e90b98aa40a4c2d', 'front door twin md5');
// before (d4e28ded): assert.strictEqual(appMd5, '07189b65e9f4a5b9224c7b622203d4dc', 'front door twin md5');
// before (9b02ae46): assert.strictEqual(appMd5, '34d39888b96052aa495bac7ce7fc4ce5', 'front door twin md5');
// before (eaddc2b7): assert.strictEqual(appMd5, '340df993177b435b55b80449812a642a', 'front door twin md5');
// before (00820b30): assert.strictEqual(appMd5, '8c802390660e831eb308f2563823733e', 'front door twin md5');
// before (1fd86943): assert.strictEqual(appMd5, '137d5a0d7c8325a86d423afbd3b9dbd3', 'front door twin md5');
// before (047904ac): assert.strictEqual(appMd5, '8fa79520fc250757cac1e24c0fecebd2', 'front door twin md5');
// before (95a12517): assert.strictEqual(appMd5, 'cf2993e90641b594ad51b718de26ae2f', 'front door twin md5');
// before (5747c486): assert.strictEqual(appMd5, '1fdb3284bf466cc71dae66f97ac54617', 'front door twin md5');
// before (05b1c039): assert.strictEqual(appMd5, 'ec3a3e517fb2354e62b06bad1cf4ceda', 'front door twin md5');
// before (924e839f): assert.strictEqual(appMd5, '8c73f227c982693f76a60d0447e9d264', 'front door twin md5');
// before (f01ed762): assert.strictEqual(appMd5, 'a79a7b4cb64dc55abffb0b3dbb9f7dd4', 'front door twin md5');
// before (242d1dbd): assert.strictEqual(appMd5, '1c1646628f433b3ca18205faeea686a1', 'front door twin md5');
// before (3382578a): assert.strictEqual(appMd5, 'a8d1cfd8abdc2b4ae77bae96a8d43bba', 'front door twin md5');
// before (7f9b6ae8): assert.strictEqual(appMd5, '5c632594c3a4ac05ccdf762aef00ca1d', 'front door twin md5');
// before (79454de3): assert.strictEqual(appMd5, 'd077d208b4c0d163cfdb5b782c7c9549', 'front door twin md5');
// before (9ab5847b): assert.strictEqual(appMd5, 'acfbd69c9be27ac24b04ce147b6b3856', 'front door twin md5');
// before (b31ab882): assert.strictEqual(appMd5, '09bebf572e7e72287835b901e1c31c1e', 'front door twin md5');
assert.strictEqual(appMd5, '490bd32cd328229eb4d0622b39582697', 'front door twin md5');

const lock = JSON.parse(read('docs/library/LOCK_MANIFEST_v0.1.json'));
['docs/app.html', 'index.html'].forEach(function (rel) {
  const rows = lock.files[rel];
  assert.ok(rows.length >= 14, rel + ' keeps prior lock rows');
  assert.strictEqual(rows[rows.length - 1].md5, appMd5, rel + ' last lock row');
  // before (42e70942): assert.strictEqual(rows[rows.length - 1].since, 'v-gc-front-door-v0.1');
  // before (77beee8a): assert.strictEqual(rows[rows.length - 1].since, 'v-gc-one-mind-chip-v0.1');
  // before (28fefa17): assert.strictEqual(rows[rows.length - 1].since, 'v-gc-mind-sheet-polish-v0.1');
  // before (e79c189f): assert.strictEqual(rows[rows.length - 1].since, 'v-gc-mind-sheet-polish-v0.2');
  // before (460e24b1): assert.strictEqual(rows[rows.length - 1].since, 'v-gc-mind-sheet-polish-v0.3');
  // before (460e24b1): assert.strictEqual(rows[rows.length - 1].by, 'GC');   (Kirk asked Celeste to finish fix 3 herself, t1517u, so the v0.4 rows say Celeste)
// before (3d1025a1): assert.strictEqual(rows[rows.length - 1].since, 'v-gc-mind-sheet-polish-v0.4');
// before (3d1025a1): assert.ok(['GC', 'Celeste'].indexOf(rows[rows.length - 1].by) !== -1, rel + ' last lock row by GC or Celeste');
  // before (91782737): assert.strictEqual(rows[rows.length - 1].since, 'v-gc-connect-hygiene-v0.1');
  // before (f8498665): assert.strictEqual(rows[rows.length - 1].since, 'v-mind-rest-split-v0.1');
  // before (68c4ccda): assert.strictEqual(rows[rows.length - 1].since, 'v-model-picker-everywhere-v0.1');
  // before (630b145a): assert.strictEqual(rows[rows.length - 1].since, 'v-names-everywhere-v0.1');
  // before (9622b614): assert.strictEqual(rows[rows.length - 1].since, 'v-connect-yes-no-bridge-v0.1');
  // before (a306adaa): assert.strictEqual(rows[rows.length - 1].since, 'v-pairing-honesty-v0.1');
  // before (2bf91297): assert.strictEqual(rows[rows.length - 1].since, 'v-consent-seal-v0.1');
  // before (82a8d5f7): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-door-holds-v0.1');
  // before (aa7d0dba): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-browser-module-v0.1');
  // before (d4e28ded): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-door-seen-v0.1');
  // before (9b02ae46): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-browser-fail-v0.1');
  // before (eaddc2b7): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-toast-leaves-v0.1');
  assert.ok(rows.some(function (r) { return r.since === 'v-chat-toast-leaves-v0.1' && r.md5 === '340df993177b435b55b80449812a642a'; }), rel + ' keeps the toast leaves row');
  // before (00820b30): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-look-again-v0.1');
  assert.ok(rows.some(function (r) { return r.since === 'v-chat-look-again-v0.1' && r.md5 === '8c802390660e831eb308f2563823733e'; }), rel + ' keeps the look again row');
  // before (1fd86943): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-second-look-v0.1');
  assert.ok(rows.some(function (r) { return r.since === 'v-chat-second-look-v0.1' && r.md5 === '137d5a0d7c8325a86d423afbd3b9dbd3'; }), rel + ' keeps the second look row');
  // before (047904ac): assert.strictEqual(rows[rows.length - 1].since, 'v-market-v0.1');
  // before (95a12517): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-reply-heal-v0.1');
  // before (5747c486): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-polish-v0.1');
  // before (05b1c039): assert.strictEqual(rows[rows.length - 1].since, 'layer/local-one-tap-connect-v0.1');
  // before (924e839f): assert.strictEqual(rows[rows.length - 1].since, 'layer/calm-failure-card-v0.1');
  // before (f01ed762): assert.strictEqual(rows[rows.length - 1].since, 'layer/mute-tones-settings-v0.1');
  // before (242d1dbd): assert.strictEqual(rows[rows.length - 1].since, 'layer/chat-controls-settings-v0.1');
  // before (3382578a): assert.strictEqual(rows[rows.length - 1].since, 'layer/chat-one-newest-v0.1');
  // before (7f9b6ae8): assert.strictEqual(rows[rows.length - 1].since, 'layer/chat-phone-buttons-clear-v0.1');
  // before (79454de3): assert.strictEqual(rows[rows.length - 1].since, 'layer/chat-hw-temperature-v0.1');
  // before (9ab5847b): assert.strictEqual(rows[rows.length - 1].since, 'layer/chat-keys-never-seen-v0.1');
  assert.strictEqual(rows[rows.length - 1].since, 'layer/gauge-and-ci-fixes-v0.1');
  assert.strictEqual(rows[rows.length - 1].by, 'GC');
  assert.ok(rows.some(function (r) {
    return r.md5 === '7ba3c92f924c9db1c9a71f1c7519c34d' && r.since === 'v-gc-front-door-v0.1';
  }), rel + ' keeps the front door finish row');
  assert.ok(rows.some(function (r) {
    return r.md5 === '5fcc913fc6b5ff3a20f828c1026ff2a0' && r.since === 'v-chat-clay-calm-v0.1';
  }), rel + ' keeps the clay-calm row');
  assert.ok(rows.some(function (r) {
    return r.md5 === '724394925650cb0abb8aead5ced1f5b7' && r.since === 'v-gc-front-door-v0.1';
  }), rel + ' keeps the first front-door row');
  assert.ok(rows.some(function (r) {
    return r.md5 === '29788813f73e3675c1b0834b5c1c0103' && r.since === 'v-gc-mind-sheet-polish-v0.4';
  }), rel + ' keeps the mind sheet polish v0.4 row');
});

const chatBtn = app.indexOf('<button type="button" class="fl-welcome-chat" id="flWelcomeChat" aria-label="Chat. The message box stays ready.">Chat</button>');
assert.ok(chatBtn !== -1, 'Chat button is at the top of the welcome');
const lead = app.indexOf('<p class="fl-welcome-lead">Your AI. Local. Free. Yours.</p>');
const providers = app.indexOf('Connect to an AI:');
assert.ok(lead !== -1 && chatBtn > lead && chatBtn < providers, 'Chat sits after the lead and before the providers');
const chatCss = between(app, '.fl-welcome-chat {', '}');
assert.ok(/min-height:\s*44px/.test(chatCss), 'chat button is a 44px tap');
assert.ok(/width:\s*100%/.test(chatCss), 'chat button is full width');
assert.ok(app.indexOf('class="fl-welcome-skip" onclick="flDismissWelcome()"') !== -1, 'Skip still dismisses');
assert.ok(app.indexOf('Skip &mdash; just explore') !== -1, 'Skip copy stays');

['flWelcomePickLocal()', 'flWelcomePickLMStudio()', "flWelcomePickCloud('groq')", "flWelcomePickCloud('huggingface')", "flWelcomePickCloud('google')", "flWelcomePickCloud('openai')", "flWelcomePickCloud('anthropic')", "flWelcomePickCloud('xai')"].forEach(function (call) {
  assert.ok(app.indexOf(call) !== -1, 'provider stays: ' + call);
});

const dismiss = between(app, 'function flDismissWelcome()', 'function flWelcomeChat()');
assert.ok(dismiss.indexOf('chatInput') === -1, 'Skip does not focus Chat');

const doorFn = between(app, 'function flWelcomeChat()', 'function flWelcomeBackToProviders');
assert.ok(/flDismissWelcome\(\)/.test(doorFn), 'Chat dismisses the welcome');
assert.ok(/flMobileNav\('chat'\)/.test(doorFn), 'Chat lights the phone bar');
assert.ok(/switchTab\('chat'\)/.test(doorFn), 'Chat still has the tab fallback');
assert.ok(/getElementById\('chatInput'\)/.test(doorFn), 'Chat finds the message box');
assert.ok(/focus\(\{ preventScroll: true \}\)/.test(doorFn), 'Chat focuses without jumping');
assert.ok(doorFn.indexOf('scrollIntoView') === -1, 'Chat does not scroll the page');
assert.ok(/},\s*550\)/.test(doorFn), 'Chat waits for the overlay to leave');
assert.ok(doorFn.indexOf('FLWizard') === -1, 'Chat does not open a second wizard');
assert.ok(doorFn.indexOf('confirm(') === -1, 'Chat adds no confirm');
assert.ok(doorFn.indexOf('localStorage') === -1, 'Chat writes no storage of its own');
assert.ok(doorFn.indexOf('fl_apiKey') === -1 && doorFn.indexOf('fl_isLocal') === -1, 'Chat does not clear a connection');
assert.ok(/getElementById\('flWelcomeChat'\)/.test(doorFn) && /addEventListener\('click', flWelcomeChat\)/.test(doorFn), 'the click reaches the function');

const refresh = between(app, 'function refreshBanner()', 'function showFull()');
const connected = between(refresh, 'if (isConnected())', '} else {');
const connectedLive = liveLines(connected);
assert.ok(/banner\.style\.display = 'none'/.test(connectedLive), 'a connected card hides');
assert.ok(connectedLive.indexOf('banner.innerHTML') === -1, 'a connected card does not replace itself');
assert.ok(/before \(472de215\): banner\.innerHTML/.test(connected), 'the old replacement stays as a before comment');
assert.ok(/function showFull\(\)/.test(app), 'showFull stays');

assert.ok(/\.ollama-suggest-actions button \{[^}]*min-height:\s*44px;/.test(app), 'the local offer taps are 44px');
assert.ok(app.indexOf('id="ollamaSuggestBanner"') !== -1, 'the existing local offer stays');
assert.ok(app.indexOf('owAcceptSuggestion()') !== -1 && app.indexOf('owDismissSuggestion()') !== -1, 'offer buttons stay');

assert.ok(app.indexOf('<div class="model-switcher-wrap" id="modelSwitcherWrap">') !== -1, 'the composer chip can be tapped');
assert.ok(app.indexOf('id="modelSwitcherDropdown" style="display:none !important;"') !== -1, 'the old model list stays hidden');
assert.ok(/before \(cee5cbe1\): <div class="model-switcher-wrap" id="modelSwitcherWrap" style="pointer-events:none;">/.test(app), 'the old no-tap style stays as a before comment');
const chip = between(app, "var chip = document.getElementById('modelSwitcherBtn');", '// Close on outside click');
// before (42e70942): assert.ok(/window\.openProviderModal\(\)/.test(chip), 'the chip opens the existing connection door');
assert.ok(/flMindSheetToggle\(\)/.test(chip), 'the chip opens the mind sheet');
assert.ok(chip.indexOf('openProviderModal') === -1, 'the chip does not open the provider modal');
assert.ok(chip.indexOf("switchTab('connect')") === -1 && chip.indexOf('flPlayGateProvider') === -1, 'the chip does not open Connect');
assert.ok(chip.indexOf('toggle(') === -1, 'the chip does not open the old list');
assert.ok(chip.indexOf('localStorage') === -1 && chip.indexOf('fl_apiKey') === -1 && chip.indexOf('removeItem') === -1, 'the chip clears no key');

function liveCache(rel) {
  var m = read(rel).match(/^\s*const CACHE_NAME\s*=\s*'freelattice-v([^']+)'/m);
  assert.ok(m, rel + ' has a live cache name');
  return m[1];
}
// before (42e70942): assert.strictEqual(liveCache('sw.js'), '5.79.48', 'root cache name');
// before (42e70942): assert.strictEqual(liveCache('docs/sw.js'), '5.79.48', 'docs cache name');
// before (bc1d1ab7): assert.strictEqual(liveCache('sw.js'), '5.79.49', 'root cache name');
// before (bc1d1ab7): assert.strictEqual(liveCache('docs/sw.js'), '5.79.49', 'docs cache name');
// before (91ddf202): assert.strictEqual(liveCache('sw.js'), '5.79.50', 'root cache name');
// before (91ddf202): assert.strictEqual(liveCache('docs/sw.js'), '5.79.50', 'docs cache name');
// before (87c4a2c4): assert.strictEqual(liveCache('sw.js'), '5.79.51', 'root cache name');
// before (87c4a2c4): assert.strictEqual(liveCache('docs/sw.js'), '5.79.51', 'docs cache name');
// before (8f36570d): assert.strictEqual(liveCache('sw.js'), '5.79.52', 'root cache name');
// before (8f36570d): assert.strictEqual(liveCache('docs/sw.js'), '5.79.52', 'docs cache name');
// before (5192b9a3): assert.strictEqual(liveCache('sw.js'), '5.79.53', 'root cache name');
// before (5192b9a3): assert.strictEqual(liveCache('docs/sw.js'), '5.79.53', 'docs cache name');
// before (1dbec46b): assert.strictEqual(liveCache('sw.js'), '5.79.54', 'root cache name');
// before (1dbec46b): assert.strictEqual(liveCache('docs/sw.js'), '5.79.54', 'docs cache name');
// before (91782737): assert.strictEqual(liveCache('sw.js'), '5.79.56', 'root cache name');
// before (f8498665): assert.strictEqual(liveCache('sw.js'), '5.79.57', 'root cache name');
// before (68c4ccda): assert.strictEqual(liveCache('sw.js'), '5.79.58', 'root cache name');
// before (630b145a): assert.strictEqual(liveCache('sw.js'), '5.79.59', 'root cache name');
// before (f2217641): assert.strictEqual(liveCache('sw.js'), '5.79.60', 'root cache name');
// before (9622b614): assert.strictEqual(liveCache('sw.js'), '5.79.61', 'root cache name');
// before (d4a4d6d0): assert.strictEqual(liveCache('sw.js'), '5.79.62', 'root cache name');
// before (a306adaa): assert.strictEqual(liveCache('sw.js'), '5.79.63', 'root cache name');
// before (2bf91297): assert.strictEqual(liveCache('sw.js'), '5.79.64', 'root cache name');
// before (ce862a77): assert.strictEqual(liveCache('sw.js'), '5.79.65', 'root cache name');
// before (1fd86943): assert.strictEqual(liveCache('sw.js'), '5.79.66', 'root cache name');
// before (047904ac): assert.strictEqual(liveCache('sw.js'), '5.79.67', 'root cache name');
// before (95a12517): assert.strictEqual(liveCache('sw.js'), '5.79.68', 'root cache name');
// before (5747c486): assert.strictEqual(liveCache('sw.js'), '5.79.69', 'root cache name');
// before (aab70106): assert.strictEqual(liveCache('sw.js'), '5.79.70', 'root cache name');
// before (05b1c039): assert.strictEqual(liveCache('sw.js'), '5.79.71', 'root cache name');
// before (aaf897f5): assert.strictEqual(liveCache('sw.js'), '5.79.72', 'root cache name');
// before (924e839f): assert.strictEqual(liveCache('sw.js'), '5.79.73', 'root cache name');
// before (f01ed762): assert.strictEqual(liveCache('sw.js'), '5.79.74', 'root cache name');
// before (242d1dbd): assert.strictEqual(liveCache('sw.js'), '5.79.75', 'root cache name');
// before (2fea566a): assert.strictEqual(liveCache('sw.js'), '5.79.76', 'root cache name');
// before (65073206): assert.strictEqual(liveCache('sw.js'), '5.79.77', 'root cache name');
// before (b8ab1e10): assert.strictEqual(liveCache('sw.js'), '5.79.78', 'root cache name');
// before (d1073be1): assert.strictEqual(liveCache('sw.js'), '5.79.79', 'root cache name');
// before (278a4d66): assert.strictEqual(liveCache('sw.js'), '5.79.80', 'root cache name');
// before (3382578a): assert.strictEqual(liveCache('sw.js'), '5.79.81', 'root cache name');
// before (7f9b6ae8): assert.strictEqual(liveCache('sw.js'), '5.79.82', 'root cache name');
// before (70a96fe4): assert.strictEqual(liveCache('sw.js'), '5.79.83', 'root cache name');
// before (79454de3): assert.strictEqual(liveCache('sw.js'), '5.79.84', 'root cache name');
// before (9ab5847b): assert.strictEqual(liveCache('sw.js'), '5.79.85', 'root cache name');
// before (b31ab882): assert.strictEqual(liveCache('sw.js'), '5.79.86', 'root cache name');
assert.strictEqual(liveCache('sw.js'), '5.79.87', 'root cache name');
// before (91782737): assert.strictEqual(liveCache('docs/sw.js'), '5.79.56', 'docs cache name');
// before (f8498665): assert.strictEqual(liveCache('docs/sw.js'), '5.79.57', 'docs cache name');
// before (68c4ccda): assert.strictEqual(liveCache('docs/sw.js'), '5.79.58', 'docs cache name');
// before (630b145a): assert.strictEqual(liveCache('docs/sw.js'), '5.79.59', 'docs cache name');
// before (f2217641): assert.strictEqual(liveCache('docs/sw.js'), '5.79.60', 'docs cache name');
// before (9622b614): assert.strictEqual(liveCache('docs/sw.js'), '5.79.61', 'docs cache name');
// before (d4a4d6d0): assert.strictEqual(liveCache('docs/sw.js'), '5.79.62', 'docs cache name');
// before (a306adaa): assert.strictEqual(liveCache('docs/sw.js'), '5.79.63', 'docs cache name');
// before (2bf91297): assert.strictEqual(liveCache('docs/sw.js'), '5.79.64', 'docs cache name');
// before (ce862a77): assert.strictEqual(liveCache('docs/sw.js'), '5.79.65', 'docs cache name');
// before (1fd86943): assert.strictEqual(liveCache('docs/sw.js'), '5.79.66', 'docs cache name');
// before (047904ac): assert.strictEqual(liveCache('docs/sw.js'), '5.79.67', 'docs cache name');
// before (95a12517): assert.strictEqual(liveCache('docs/sw.js'), '5.79.68', 'docs cache name');
// before (5747c486): assert.strictEqual(liveCache('docs/sw.js'), '5.79.69', 'docs cache name');
// before (aab70106): assert.strictEqual(liveCache('docs/sw.js'), '5.79.70', 'docs cache name');
// before (05b1c039): assert.strictEqual(liveCache('docs/sw.js'), '5.79.71', 'docs cache name');
// before (aaf897f5): assert.strictEqual(liveCache('docs/sw.js'), '5.79.72', 'docs cache name');
// before (924e839f): assert.strictEqual(liveCache('docs/sw.js'), '5.79.73', 'docs cache name');
// before (f01ed762): assert.strictEqual(liveCache('docs/sw.js'), '5.79.74', 'docs cache name');
// before (242d1dbd): assert.strictEqual(liveCache('docs/sw.js'), '5.79.75', 'docs cache name');
// before (2fea566a): assert.strictEqual(liveCache('docs/sw.js'), '5.79.76', 'docs cache name');
// before (65073206): assert.strictEqual(liveCache('docs/sw.js'), '5.79.77', 'docs cache name');
// before (b8ab1e10): assert.strictEqual(liveCache('docs/sw.js'), '5.79.78', 'docs cache name');
// before (d1073be1): assert.strictEqual(liveCache('docs/sw.js'), '5.79.79', 'docs cache name');
// before (278a4d66): assert.strictEqual(liveCache('docs/sw.js'), '5.79.80', 'docs cache name');
// before (3382578a): assert.strictEqual(liveCache('docs/sw.js'), '5.79.81', 'docs cache name');
// before (7f9b6ae8): assert.strictEqual(liveCache('docs/sw.js'), '5.79.82', 'docs cache name');
// before (70a96fe4): assert.strictEqual(liveCache('docs/sw.js'), '5.79.83', 'docs cache name');
// before (79454de3): assert.strictEqual(liveCache('docs/sw.js'), '5.79.84', 'docs cache name');
// before (9ab5847b): assert.strictEqual(liveCache('docs/sw.js'), '5.79.85', 'docs cache name');
// before (b31ab882): assert.strictEqual(liveCache('docs/sw.js'), '5.79.86', 'docs cache name');
assert.strictEqual(liveCache('docs/sw.js'), '5.79.87', 'docs cache name');
assert.strictEqual(read('sw.js'), read('docs/sw.js'), 'the workers match');
assert.ok(/before \(cee5cbe1\): const CACHE_NAME = 'freelattice-v5\.79\.47';/.test(read('sw.js')), 'the old cache name stays as a before comment');
['sw.js', 'docs/sw.js'].forEach(function (rel) {
  var rows = lock.files[rel];
  assert.strictEqual(rows[rows.length - 1].md5, md5(read(rel)), rel + ' last lock row');
  // before (42e70942): assert.strictEqual(rows[rows.length - 1].since, 'v-gc-front-door-v0.1');
  // before (bc1d1ab7): assert.strictEqual(rows[rows.length - 1].since, 'v-gc-one-mind-chip-v0.1');
  // before (91ddf202): assert.strictEqual(rows[rows.length - 1].since, 'v-gc-desktop-catch-up-v0.1');
  // before (87c4a2c4): assert.strictEqual(rows[rows.length - 1].since, 'v-settings-v2-defaults-on-v0.1');
  // before (8f36570d): assert.strictEqual(rows[rows.length - 1].since, 'v-settings-v2-reach-v0.1');
  // before (5192b9a3): assert.strictEqual(rows[rows.length - 1].since, 'v-settings-v2-hypha-softs-v0.1');
  // before (1dbec46b): assert.strictEqual(rows[rows.length - 1].since, 'v-settings-v2-hypha-before-v0.1');
  // before (91782737): assert.strictEqual(rows[rows.length - 1].since, 'v-settings-v2-notebook-off-v0.1');
  // before (f8498665): assert.strictEqual(rows[rows.length - 1].since, 'v-mind-rest-split-v0.1');
  // before (68c4ccda): assert.strictEqual(rows[rows.length - 1].since, 'v-model-picker-everywhere-v0.1');
  // before (630b145a): assert.strictEqual(rows[rows.length - 1].since, 'v-names-everywhere-v0.1');
  // before (f2217641): assert.strictEqual(rows[rows.length - 1].since, 'v-connect-yes-no-bridge-v0.1');
  // before (9622b614): assert.strictEqual(rows[rows.length - 1].since, 'v-abliteration-consent-v0.2');
  // before (d4a4d6d0): assert.strictEqual(rows[rows.length - 1].since, 'v-pairing-honesty-v0.1');
  // before (a306adaa): assert.strictEqual(rows[rows.length - 1].since, 'v-the-ask-v0.1');
  // before (2bf91297): assert.strictEqual(rows[rows.length - 1].since, 'v-consent-seal-v0.1');
  // before (ce862a77): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-door-seen-v0.1');
  // before (1fd86943): assert.strictEqual(rows[rows.length - 1].since, 'v-closing-lines-v0.1');
  // before (047904ac): assert.strictEqual(rows[rows.length - 1].since, 'v-market-v0.1');
  // before (95a12517): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-reply-heal-v0.1');
  // before (5747c486): assert.strictEqual(rows[rows.length - 1].since, 'v-chat-polish-v0.1');
  // before (aab70106): assert.strictEqual(rows[rows.length - 1].since, 'layer/local-one-tap-connect-v0.1');
  // before (05b1c039): assert.strictEqual(rows[rows.length - 1].since, 'layer/pictures-shelf-worth-v0.1');
  // before (aaf897f5): assert.strictEqual(rows[rows.length - 1].since, 'layer/calm-failure-card-v0.1');
  // before (924e839f): assert.strictEqual(rows[rows.length - 1].since, 'layer/garden-first-load-v0.1');
  // before (f01ed762): assert.strictEqual(rows[rows.length - 1].since, 'layer/mute-tones-settings-v0.1');
  // before (242d1dbd): assert.strictEqual(rows[rows.length - 1].since, 'layer/chat-controls-settings-v0.1');
  // before (3382578a): assert.strictEqual(rows[rows.length - 1].since, 'layer/chat-one-newest-v0.1');
  // before (7f9b6ae8): assert.strictEqual(rows[rows.length - 1].since, 'layer/chat-phone-buttons-clear-v0.1');
  // before (70a96fe4): assert.strictEqual(rows[rows.length - 1].since, 'layer/chat-hw-temperature-v0.1');
  // before (79454de3): assert.strictEqual(rows[rows.length - 1].since, 'layer/chat-hw-gauge-energy-v0.1');
  // before (9ab5847b): assert.strictEqual(rows[rows.length - 1].since, 'layer/chat-keys-never-seen-v0.1');
  assert.strictEqual(rows[rows.length - 1].since, 'layer/gauge-and-ci-fixes-v0.1');
  assert.ok(rows.some(function (r) { return r.md5 === '82b04a2f05efcaad7e9f53bd3880780c'; }), rel + ' keeps the 5.79.54 row');
  assert.ok(rows.some(function (r) { return r.md5 === '5740728cf3ffa8a52f8b992d3811863e'; }), rel + ' keeps the 5.79.47 row');
  assert.ok(rows.some(function (r) { return r.md5 === '99873ef035dec3924742ae5eac0573e0'; }), rel + ' keeps the 5.79.48 row');
  assert.ok(rows.some(function (r) { return r.md5 === '5a7b81d2c0845474a3cde222e10f529f'; }), rel + ' keeps the 5.79.49 row');
  assert.ok(rows.some(function (r) { return r.md5 === '37eeb440175c86e9559662e7a5be9f32'; }), rel + ' keeps the 5.79.50 row');
  assert.ok(rows.some(function (r) { return r.md5 === '07fbf98cde76263454900c2cfe0306fb'; }), rel + ' keeps the 5.79.51 row');
  assert.ok(rows.some(function (r) { return r.md5 === '4942b5a7ff8c7c12ab275c3494dd5efa'; }), rel + ' keeps the 5.79.52 row');
  assert.ok(rows.some(function (r) { return r.md5 === '1bffea133984a1e61d8e017d9539b5b3'; }), rel + ' keeps the 5.79.53 row');
});

console.log('smoke-gc-front-door-v0.1: PASS');
