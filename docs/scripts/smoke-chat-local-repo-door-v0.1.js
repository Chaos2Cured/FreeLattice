#!/usr/bin/env node
// The local repo door: three read tags, a closed made-up path, wrappers that
// return the original result, and a door that is on unless fl_localRepoDoor is off.
'use strict';

var crypto = require('crypto');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var repo = path.join(__dirname, '..', '..');
var failed = false;
function fail(msg) { failed = true; console.error('FAIL ' + msg); }
function read(rel) { return fs.readFileSync(path.join(repo, rel)); }

var app = read('docs/app.html');
var index = read('index.html');
if (!app.equals(index)) fail('pages differ');
if (!read('sw.js').equals(read('docs/sw.js'))) fail('workers differ');
var appText = app.toString('utf8');
var learnAt = appText.indexOf('modules/learn-choice.js');
var doorAt = appText.indexOf('modules/chat-local-repo.js');
if (learnAt < 0 || doorAt < learnAt) fail('script tag is not after learn-choice');
// before (3382578a): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (7f9b6ae8): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (70a96fe4): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (79454de3): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (9ab5847b): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(read('sw.js').toString('utf8'))) fail('cache');
// before (b31ab882): if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(read('sw.js').toString('utf8'))) fail('cache');
if (!/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(read('sw.js').toString('utf8'))) fail('cache');
var autonomy = crypto.createHash('md5').update(read('docs/library/AUTONOMY.md')).digest('hex');
if (autonomy !== '09a4f1a286226e37089a93df42df0106') fail('AUTONOMY.md changed');
var polish = crypto.createHash('md5').update(read('docs/modules/chat-polish.js')).digest('hex');
// before (3382578a): if (polish !== '5462f19b76ba9141668d1bcd101596d0') fail('chat-polish changed');
// before (3382578a): if (polish !== '17caef2da57521fcacf063b909217881') fail('chat-polish changed');
if (polish !== '4f7366fa576471293ee66cc382e23366') fail('chat-polish changed');
var bridge = crypto.createHash('md5').update(read('tools/agent-bridge.js')).digest('hex');
if (bridge !== 'bb5a920eb8d2e5162da87db331c8f256') fail('agent-bridge changed');
var src = read('docs/modules/chat-local-repo.js').toString('utf8');
if (src.indexOf('var FL_LOCAL_REPO_CLOSED_PATHS = [/quiet/i, /sophia/i];') === -1) fail('closed list');
if (src.indexOf("method: 'GET'") === -1) fail('not limited to GET');
if (/\bPOST\b/.test(src)) fail('module mentions POST');
['[FL_LOCAL_LIST:', '[FL_LOCAL_SEARCH:', '[FL_LOCAL_READ:', 'fl_localRepoDoor', 'That room stays closed.'].forEach(function (needle) {
  if (src.indexOf(needle) === -1) fail('missing ' + needle);
});

function el() {
  return {
    className: '',
    classList: { contains: function (name) { return this._c === name; }, _c: '' },
    textContent: '',
    style: {},
    dataset: {},
    parentNode: null,
    nextSibling: null,
    appendChild: function (child) { child.parentNode = this; this.nextSibling = this.nextSibling || child; return child; },
    insertBefore: function (child) { child.parentNode = this; return child; },
    addEventListener: function () {},
    set classNameSet(v) { this.className = v; if (v) this.classList._c = v.split(' ')[0]; }
  };
}

var store = {};
var notes = [];
var calls = [];
var span = el();
span.parentNode = el();
var marker = { id: 'original-return' };
var tailMarker = 'original-tails';
var sentMarker = 'KEEP:hello';

var sandbox = {
  window: {},
  document: {
    readyState: 'complete',
    head: { appendChild: function () {} },
    documentElement: { appendChild: function () {} },
    getElementById: function (id) {
      if (id === 'flSettingsChatControls' || id === 'flSettingsLearnSlot') return el();
      return null;
    },
    createElement: function () {
      var node = el();
      var real = node;
      Object.defineProperty(node, 'className', {
        set: function (v) { real._class = v; real.classList._c = String(v).split(' ')[0]; },
        get: function () { return real._class || ''; }
      });
      Object.defineProperty(node, 'textContent', {
        set: function (v) { real._text = String(v); if (String(v)) notes.push(String(v)); },
        get: function () { return real._text || ''; }
      });
      return node;
    },
    addEventListener: function () {},
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; }
  },
  localStorage: {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  },
  setTimeout: function (fn) { fn(); },
  Promise: Promise,
  console: console,
  encodeURIComponent: encodeURIComponent,
  decodeURIComponent: decodeURIComponent
};
sandbox.window = sandbox;
sandbox.window.flProcessAssistantSentinels = function (text) {
  calls.push('sentinel');
  return 'KEEP:' + text;
};
sandbox.window.addChatMessage = function () {
  calls.push('add');
  return marker;
};
sandbox.window.flMindPromptTails = function () {
  calls.push('tails');
  return tailMarker;
};
sandbox.window.FLAgentBridge = {
  status: function () { return Promise.resolve({ up: true }); },
  fetch: function (url) {
    calls.push('fetch ' + url);
    if (String(url).indexOf('/code/') === 0 || String(url).indexOf('http://127.0.0.1:3141/code/') === 0) {
      return Promise.resolve({
        ok: true,
        status: 200,
        text: function () { return Promise.resolve(JSON.stringify([{ name: 'web-tool.js', type: 'file', path: 'docs/modules/web-tool.js', size: 10 }])); }
      });
    }
    return Promise.reject(new Error('unexpected ' + url));
  }
};
sandbox.window.renderMessageContent = function (node, text) { node.textContent = text; };

vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(repo, 'docs/modules/chat-local-repo.js'), 'utf8'), sandbox);

var api = sandbox.window.FLChatLocalRepo;
if (!api) fail('api missing');
if (!api.doorOn()) fail('door should be on');
store.fl_localRepoDoor = 'off';
if (api.doorOn()) fail('door should be off');
store.fl_localRepoDoor = 'on';

if (!api.pathClosed('docs/quiet-test-name.md')) fail('made-up closed path was opened');
if (!api.pathClosed('docs/%71uiet-test.md')) fail('encoded closed path was opened');
if (!api.pathClosed('docs/modules/../../docs/quiet-test-name.md')) fail('dot segments slipped through');
if (api.pathClosed('docs/modules/web-tool.js')) fail('ordinary code path was closed');
if (api.pathClosed('.')) fail('repo root was closed');

var fenced = '```\n[FL_LOCAL_READ: docs/quiet-test-name.md]\n```\nplain line';
if (api.parseTags(fenced).length !== 0) fail('fenced tag ran');
var three = '[FL_LOCAL_LIST: docs/modules]\n[FL_LOCAL_SEARCH: fl_searchEnabled | path: .]\n[FL_LOCAL_READ: docs/modules/web-tool.js | lines: 260-278]\n[FL_LOCAL_LIST: docs/extra]\n';
var parsed = api.parseTags(three);
if (parsed.length !== 3) fail('expected 3 tags, got ' + parsed.length);
if (parsed[0].kind !== 'list' || parsed[1].kind !== 'search' || parsed[2].kind !== 'read') fail('tag order ' + JSON.stringify(parsed));

var original = 'Hello\n[FL_LOCAL_LIST: docs/quiet-test-name.md]\n';
var returned = sandbox.window.flProcessAssistantSentinels(original, span);
if (returned !== 'KEEP:' + original) fail('sentinel return changed: ' + returned);
if (calls[0] !== 'sentinel') fail('original sentinel was not called first');

var added = sandbox.window.addChatMessage('assistant', original, false, {});
if (added !== marker) fail('addChatMessage return changed');

var skipped = sandbox.window.addChatMessage('assistant', '[FL_LOCAL_READ: docs/modules/web-tool.js]', false, { _skipToolProcessing: true });
if (skipped !== marker) fail('skip flag return changed');
if (calls.filter(function (c) { return c.indexOf('fetch ') === 0; }).length !== 0) fail('a fetch ran for a closed path or a skipped follow-up');

setTimeout(function () {
  var tails = sandbox.window.flMindPromptTails();
  if (tails === tailMarker) fail('door line missing from tails');
  if (String(tails).indexOf(tailMarker) !== 0) fail('tails did not keep the original');
  if (String(tails).indexOf('Read-only.') === -1) fail('tails line');
  var again = sandbox.window.flMindPromptTails();
  if (String(again).indexOf('Read-only.') === -1) fail('tails lost the line');
  if (notes.join('\n').indexOf('That room stays closed.') === -1) fail('closed receipt missing ' + notes.join(' | '));
  if (failed) process.exit(1);
  console.log('SMOKE_OK chat local repo door v0.1');
}, 30);
