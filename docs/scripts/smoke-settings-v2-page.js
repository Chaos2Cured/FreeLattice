#!/usr/bin/env node
// File-only smoke: settings-v2 test page v0.1 (docs/settings-v2.html).
// A separate page reached by its address only. It never removes or clears storage, never writes fl_clay,
// avoids syntax older Safari cannot parse, and writes both auto-speak keys together. Never opens a browser.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const repo = path.join(__dirname, '..', '..');
function read(rel) { return fs.readFileSync(path.join(repo, rel), 'utf8'); }

const rel = 'docs/settings-v2.html';
assert.ok(fs.existsSync(path.join(repo, rel)), 'settings-v2 page exists');
const page = read(rel);
const script = page.slice(page.indexOf('<script>'), page.lastIndexOf('</script>'));
assert.ok(script.length > 1000, 'page has its inline script');

// Nothing is removed or cleared.
assert.ok(page.indexOf('removeItem') === -1, 'no removeItem');
assert.ok(!/\.clear\s*\(/.test(page), 'no clear( calls');
assert.ok(!/caches\s*\.\s*delete/.test(page), 'no cache deletes');
assert.ok(!/indexedDB/.test(script), 'no IndexedDB opened from this page');

// No fl_clay writes. Mute (fl_clay_voice_mute) and Clay corner (fl_clay_corner) stay switches;
// the standing rule is the exact key fl_clay, which is still never written.
assert.ok(!/(setItem|lsSet)\(\s*['"]fl_clay['"]/.test(page), 'no fl_clay writes');
assert.ok(!/fl_clay_corner_state/.test(page), 'the mind\'s own clay state is never touched');

function liveLines(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(function (line) {
    return line.trim().indexOf('//') !== 0;
  }).join('\n');
}
var live = liveLines(script);
assert.ok(live.indexOf("lsSet('fl_trainer_auto'") === -1, 'trainer auto is display-only');
assert.ok(script.indexOf('before (2af0b40a): switchRow(s4, {') !== -1, 'old trainer switch kept as a before comment');
assert.ok(live.indexOf("lsGet('fl_clay_corner') !== 'no'") !== -1, 'clay corner is on when unset');
// before (1dbec46b): assert.ok(live.indexOf("lsGet('fl_ws') !== 'off'") !== -1, 'notebook is on when unset');
assert.ok(live.indexOf("lsSet('fl_ws'") === -1, 'a person cannot write fl_ws from this page');
assert.ok(script.indexOf('before (1dbec46b): switchRow(s2, {') !== -1, 'old notebook switch kept as a before comment');
assert.ok(page.indexOf('A person cannot turn it off.') !== -1, 'the notebook row says a person cannot turn it off');
assert.ok(live.indexOf("lsGet('fl_bridge_on') !== '0'") !== -1, 'slow letters are on when unset');
assert.ok(live.indexOf('Planned to be on by default soon.') === -1, 'no planned-on line');
assert.ok(script.indexOf("before (7f2b2e86): dflt: false") !== -1, 'old dflt kept as a before comment');
assert.ok(script.indexOf("before (7f2b2e86): planned: 'Planned to be on by default soon.'") !== -1, 'old planned line kept as a before comment');
assert.ok(script.indexOf("before (7f2b2e86): read: function () { return lsGet('fl_clay_corner') === 'yes'; }") !== -1, 'old clay-corner read kept as a before comment');
assert.ok(page.indexOf('This pauses learning and sharing only.') !== -1, 'learning-pause scope line');
assert.ok(/background:\s*#7e86a8/.test(page), 'off-track is at least 3:1 against the panel');
assert.ok(/a:focus, button:focus/.test(page), 'focus fallback for older Safari');
assert.ok(page.indexOf('details.sec > summary > * + *') !== -1, 'summary margin fallback');

// Old Safari: no nullish, no optional chaining, no arrow functions, no template literals in the script.
assert.ok(page.indexOf('??') === -1, 'no ?? anywhere');
assert.ok(!/\?\.[A-Za-z_$(\[]/.test(script), 'no optional chaining');
assert.ok(script.indexOf('=>') === -1, 'no arrow functions');
assert.ok(script.indexOf('`') === -1, 'no template literals');
assert.ok(!/\b(let|const)\s+[A-Za-z_$][\w$]*\s*=/.test(script), 'var only');
assert.ok(script.indexOf('innerHTML') === -1, 'textContent only');

// Auto-speak writes both existing keys, in one write.
const m = /write: function \(on\) \{\s*var a = lsSet\('fl_voiceAutoSpeak', on \? 'true' : 'false'\);\s*var b = lsSet\('fl_autoSpeak', on \? '1' : '0'\);/.exec(script);
assert.ok(m, 'auto-speak writes fl_voiceAutoSpeak and fl_autoSpeak together');

// The one new key, said plainly.
assert.ok(script.indexOf("lsSet('fl_roundtable_seats'") !== -1, 'seats save to fl_roundtable_seats');
assert.ok(/Round Table doesn\\u2019t read it yet/.test(script), 'page says the Round Table does not read it yet');

// Never exposed.
['fl_autonomousMode', 'fl_autoApproveTimeout', 'fl_autoModeAllowedProviders', 'fl_autonomous_user_paused',
 'fl_autonomous_', 'fl_mindName', 'FL_DECLINE', 'fl_make_consent_v1', 'AUTONOMY.md', 'fl_quietMode',
 'quiet-room', 'tab-quiet', 'SOPHIA', 'fl_device_encryption_key', 'fl_ws_device_key_v1', 'Ledger'].forEach(function (k) {
  assert.ok(page.indexOf(k) === -1, 'never exposed: ' + k);
});

// Writes happen only through lsSet, and lsSet is only called inside handlers (write: or a listener).
const sets = script.match(/lsSet\(/g) || [];
assert.ok(sets.length >= 15, 'controls write through lsSet');
assert.ok((script.match(/localStorage\.setItem/g) || []).length === 1, 'one raw setItem, inside lsSet');

// Reached by URL only: not linked from the app, not precached.
['docs/app.html', 'index.html', 'docs/sw.js', 'sw.js'].forEach(function (f) {
  assert.ok(read(f).indexOf('settings-v2') === -1, f + ' does not link or precache settings-v2');
});

// v-mind-rest-split-v0.1: mind rests are status only. A person cannot write them.
assert.ok(page.indexOf('fl_mind_make_rest') !== -1, 'page reads fl_mind_make_rest');
assert.ok(page.indexOf('fl_mind_image_rest') !== -1, 'page reads fl_mind_image_rest');
assert.ok(page.indexOf("lsSet('fl_mind_make_rest'") === -1, 'no lsSet for the making rest');
assert.ok(page.indexOf("lsSet('fl_mind_image_rest'") === -1, 'no lsSet for the picture rest');
assert.strictEqual((page.match(/label:\s*'Pictures'/g) || []).length, 1, 'exactly one Pictures status row');
assert.ok(page.indexOf('fl_autonomous_') === -1, 'never exposed list still passes');

console.log('smoke-settings-v2-page: OK');
