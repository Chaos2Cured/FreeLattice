#!/usr/bin/env node
// File-only smoke: one calm card when a local mind cannot be used.
// A stubbed look stands in for the computer. No network. No quiet room.
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repo = path.join(__dirname, '..', '..');
const app = fs.readFileSync(path.join(repo, 'docs/app.html'), 'utf8');
const index = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');
const A = "Ollama isn't running. Open it, then tap Try again.";
const B = 'LM Studio is on, but no model is loaded yet. Load one in LM Studio, then tap Yes.';
const C = 'Your mind is still getting ready. Give it a moment, then tap Try again.';
const D = 'Your browser is not letting this page reach your mind on this computer. Allow local network access for this page (the icon at the left of the address bar), then tap Try again.';
const E = 'Nothing answered at the address saved for your mind (127.0.0.1:11500). Check the port in Settings, then tap Try again.';
const F = 'That did not work yet. Tap Try again.';
const SLOW = 'Your mind may still be getting ready. The first reply can take a while.';
const DOORS = 'Other doors, if you want them later: Double-click Bridge, Desktop, One-click, or Advanced terminal.';

function extractBalanced(src, signature) {
  const a = src.indexOf(signature);
  assert.ok(a !== -1, 'missing ' + signature);
  let i = src.indexOf('{', a);
  let depth = 0;
  let quote = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '/' && src[i + 1] === '/') { const nl = src.indexOf('\n', i); i = nl === -1 ? src.length : nl; continue; }
    if (c === '/' && src[i + 1] === '*') { const end = src.indexOf('*/', i + 2); i = end === -1 ? src.length : end + 1; continue; }
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return src.slice(a, i + 1);
    }
  }
  assert.fail('unbalanced ' + signature);
}

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

function md5(rel) {
  return crypto.createHash('md5').update(fs.readFileSync(path.join(repo, rel))).digest('hex');
}

function makeStore() {
  const data = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? String(data[k]) : null; },
    setItem: function (k, v) { data[k] = String(v); },
    removeItem: function (k) { delete data[k]; },
    _data: data
  };
}

function classNames(el) {
  return String(el.className || '').split(/\s+/).filter(Boolean);
}

function makeEl(id) {
  const kids = [];
  const el = {
    id: id,
    hidden: false,
    textContent: '',
    className: '',
    disabled: false,
    style: {},
    _attrs: {},
    _kids: kids,
    get firstChild() { return kids[0] || null; },
    classList: { add: function () {}, remove: function () {} },
    addEventListener: function () {},
    setAttribute: function (k, v) { this._attrs[k] = String(v); },
    getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null; },
    appendChild: function (child) { kids.push(child); child.parentNode = this; return child; },
    removeChild: function (child) {
      const at = kids.indexOf(child);
      if (at >= 0) kids.splice(at, 1);
      child.parentNode = null;
    },
    querySelector: function (sel) { return el.querySelectorAll(sel)[0] || null; },
    querySelectorAll: function (sel) {
      const out = [];
      function walk(node) {
        (node._kids || []).forEach(function (kid) {
          const names = classNames(kid);
          if (sel === '.fl-calm-slow' && names.indexOf('fl-calm-slow') !== -1) out.push(kid);
          if (sel === '.fl-calm-line' && names.indexOf('fl-calm-line') !== -1) out.push(kid);
          if (sel === '.fl-calm-card' && names.indexOf('fl-calm-card') !== -1) out.push(kid);
          if (sel === 'pre' && kid.id === 'pre') out.push(kid);
          walk(kid);
        });
      }
      if (sel === '.chat-message.assistant:last-child') {
        for (let i = kids.length - 1; i >= 0; i--) {
          if (classNames(kids[i]).indexOf('assistant') !== -1) return [kids[i]];
        }
        return [];
      }
      walk(el);
      return out;
    }
  };
  return el;
}

function boot(groups, opts) {
  opts = opts || {};
  const store = makeStore();
  const nodes = {};
  ['fl-connect-play', 'fl-connect-play-panel', 'fl-connect-play-toggle', 'fl-play-chips', 'fl-play-minds-count', 'fl-play-found-msg', 'fl-play-done-msg', 'fl-play-empty-msg', 'fl-play-details', 'fl-play-details-text', 'fl-play-calm', 'fl-play-calm-msg', 'fl-play-calm-again', 'chatMessages', 'localToggle', 'settingsStatusDot', 'settingsStatusText'].forEach(function (id) {
    nodes[id] = makeEl(id);
  });
  const doc = {
    nodes: nodes,
    getElementById: function (id) { return nodes[id] || null; },
    createElement: function (tag) {
      const el = makeEl(tag);
      return el;
    }
  };
  const scans = { n: 0 };
  const ctx = {
    document: doc,
    localStorage: store,
    navigator: {
      permissions: { query: function () { return Promise.resolve({ state: opts.perm || 'granted' }); } },
      gpu: undefined,
      userAgent: ''
    },
    URL: URL,
    console: console,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    Promise: Promise,
    state: { isLocal: false, provider: '', ollamaModel: '', apiKey: null },
    _flPlayStep: 'welcome',
    _flPlayModels: [],
    _flPlaySource: 'ollama',
    _flPlayChosen: null,
    _flPlayLastGroups: [],
    _flPlayFailNext: 'welcome',
    _flPlayEmptyNext: 'cloud',
    _flPlayHolds: false,
    _flPlayAgain: false,
    _flPlaySecondLook: false,
    _flPlayBannerTap: false,
    _flPlayFromBanner: false,
    _flCalmFromChat: false,
    _flCalmLooking: false,
    _flCalmCase: '',
    _flCalmSlowTimer: null,
    FL_CALM_A: A,
    FL_CALM_B: B,
    FL_CALM_C: C,
    FL_CALM_D: D,
    FL_CALM_F: F,
    FL_CALM_SLOW: SLOW,
    FL_CALM_DOORS: DOORS,
    FL_PLAY_HOLDS_LINE: 'held',
    FL_PLAY_AGAIN_LINE: 'again',
    scans: scans,
    connects: []
  };
  ctx.window = ctx;
  ctx.FlConnect = {
    scanLocalDoors: function () {
      scans.n += 1;
      if (opts.scanThrows) return Promise.reject(new Error('scan failed'));
      return Promise.resolve({ groups: groups });
    },
    markUserChoice: function () {},
    getManualPort: function () { return store.getItem('fl_localPort_manual'); }
  };
  ctx.probeLocalMind = function () {
    return Promise.resolve(opts.fallback || { state: '2c', models: [] });
  };
  vm.createContext(ctx);
  [
    'function flPlaySetOpen(open)',
    'function flPlayShow(step)',
    'function flPlayCanBrowser()',
    'function flPlayRouteFromGroups(groups)',
    'function flPlayReceiptSentence()',
    'function flPlayShowReceipt()',
    'function flPlaySetDetails(text)',
    'function flPlayDetailLine(err)',
    'function flPlayFillFound(model)',
    'function flPlayFillChips(models)',
    'function flHasOneMindConnected()',
    'function flOpenConnectPlay(source)',
    'function flConnectDoor(source)',
    'function flIsLoopbackBase(base)',
    'async function flPermissionState(base)',
    'async function flPlayDoorHeld(stateName)',
    'async function flPlayPermNow()',
    'function flPlayGoNextEmpty()',
    'function flCalmHostPort(address)',
    'function flCalmWords(kind, address)',
    'function flCalmSavedAddress()',
    'function flCalmCase(info)',
    'function flCalmDetail(kind, technical)',
    'function flCalmScrollCard(card)',
    'function flCalmShow(kind, detail, address)',
    'function flCalmTryAgain(fromBtn)',
    'function flCalmChatTryAgain(fromBtn)',
    'function flCalmShowInChat(kind, detail, address)',
    'function flCalmFromSend(err, info)',
    'function flCalmClearSlowNote()',
    'function flCalmArmSlowNote()',
    'async function flPlayProbe()',
    'async function flPlayConnect(modelName)',
    'async function flPlayYes()'
  ].forEach(function (sig) {
    vm.runInContext(extractBalanced(app, sig), ctx);
  });
  const realConnect = ctx.flPlayConnect;
  ctx.flPlayConnect = async function (name) {
    ctx.connects.push(name);
    return realConnect.apply(this, arguments);
  };
  return ctx;
}

async function settle() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

function face(ctx) {
  return ctx.document.nodes['fl-play-calm-msg'].textContent;
}

function details(ctx) {
  return ctx.document.nodes['fl-play-details-text'].textContent;
}

(async function () {
  assert.strictEqual(app, index, 'docs/app.html and index.html are byte-identical');
  const sw = fs.readFileSync(path.join(repo, 'sw.js'), 'utf8');
  const swDocs = fs.readFileSync(path.join(repo, 'docs/sw.js'), 'utf8');
  assert.strictEqual(sw, swDocs, 'both workers are byte-identical');
  // before (aaf897f5): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.72';/m.test(sw), 'root cache is freelattice-v5.79.72');
  // before (aaf897f5): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.72';/m.test(swDocs), 'docs cache is freelattice-v5.79.72');
  // before (f01ed762): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.73';/m.test(sw), 'root cache is freelattice-v5.79.73');
  // before (f01ed762): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.73';/m.test(swDocs), 'docs cache is freelattice-v5.79.73');
  // before (242d1dbd): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.75';/m.test(sw), 'root cache is freelattice-v5.79.75');
  // before (242d1dbd): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.75';/m.test(swDocs), 'docs cache is freelattice-v5.79.75');
  // before (2fea566a): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.76';/m.test(sw), 'root cache is freelattice-v5.79.76');
  // before (65073206): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.77';/m.test(sw), 'root cache is freelattice-v5.79.77');
  // before (b8ab1e10): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.78';/m.test(sw), 'root cache is freelattice-v5.79.78');
  // before (d1073be1): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.79';/m.test(sw), 'root cache is freelattice-v5.79.79');
  // before (278a4d66): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(sw), 'root cache is freelattice-v5.79.80');
  // before (3382578a): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(sw), 'root cache is freelattice-v5.79.81');
  // before (7f9b6ae8): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(sw), 'root cache is freelattice-v5.79.82');
  // before (70a96fe4): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(sw), 'root cache is freelattice-v5.79.83');
  // before (79454de3): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(sw), 'root cache is freelattice-v5.79.84');
  // before (9ab5847b): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(sw), 'root cache is freelattice-v5.79.85');
  // before (b31ab882): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(sw), 'root cache is freelattice-v5.79.86');
  assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(sw), 'root cache is freelattice-v5.79.87');
  // before (2fea566a): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.76';/m.test(swDocs), 'docs cache is freelattice-v5.79.76');
  // before (65073206): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.77';/m.test(swDocs), 'docs cache is freelattice-v5.79.77');
  // before (b8ab1e10): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.78';/m.test(swDocs), 'docs cache is freelattice-v5.79.78');
  // before (d1073be1): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.79';/m.test(swDocs), 'docs cache is freelattice-v5.79.79');
  // before (278a4d66): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.80';/m.test(swDocs), 'docs cache is freelattice-v5.79.80');
  // before (3382578a): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.81';/m.test(swDocs), 'docs cache is freelattice-v5.79.81');
  // before (7f9b6ae8): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.82';/m.test(swDocs), 'docs cache is freelattice-v5.79.82');
  // before (70a96fe4): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.83';/m.test(swDocs), 'docs cache is freelattice-v5.79.83');
  // before (79454de3): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.84';/m.test(swDocs), 'docs cache is freelattice-v5.79.84');
  // before (9ab5847b): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.85';/m.test(swDocs), 'docs cache is freelattice-v5.79.85');
  // before (b31ab882): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.86';/m.test(swDocs), 'docs cache is freelattice-v5.79.86');
  assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.87';/m.test(swDocs), 'docs cache is freelattice-v5.79.87');
  assert.ok(sw.indexOf("// before (05b1c039): const CACHE_NAME = 'freelattice-v5.79.71';") !== -1, 'old cache line stays');
  assert.strictEqual(md5('docs/library/AUTONOMY.md'), '09a4f1a286226e37089a93df42df0106', 'AUTONOMY.md md5 stays');

  const calmHtml = app.slice(app.indexOf('data-play="calm"'), app.indexOf('data-play="browser"'));
  assert.ok(calmHtml.indexOf('Try again') !== -1, 'the card has Try again');
  assert.ok(calmHtml.indexOf('Not now') !== -1, 'the card has Not now');
  assert.ok(calmHtml.indexOf('min-height:44px') !== -1, 'Try again is at least 44px');
  assert.strictEqual(/error|danger|alarm|#[fF]{2}0000|\bred\b/i.test(calmHtml), false, 'the card face has no alarm styling');
  const calmCss = app.slice(app.indexOf('#fl-play-calm,'), app.indexOf('.fl-connect-play-panel [data-play] p'));
  assert.ok(calmCss.indexOf('scroll-margin-top: 64px') !== -1, 'the card keeps its top below the floating buttons');
  assert.strictEqual(/#f{2}0000|color:\s*red|background:\s*red/i.test(calmCss), false, 'the card colors stay soft');

  const none = boot([]);
  none.flConnectDoor('found');
  await settle();
  assert.strictEqual(none._flPlayStep, 'calm');
  assert.strictEqual(face(none), A, 'nothing answered is case A');
  assert.strictEqual((face(none).match(/Try again/g) || []).length, 1, 'one next step');
  assert.ok(face(none).indexOf('Bridge') === -1, 'the card does not list the older doors');

  const lm = boot([{ port: 1234, shape: 'v1', models: [], blocked: false, empty: true, base: 'http://127.0.0.1:1234' }]);
  lm.flConnectDoor('found');
  await settle();
  assert.strictEqual(face(lm), B, 'LM Studio empty keeps the #407 words');
  assert.strictEqual(lm.document.nodes['fl-play-calm-again'].textContent, 'Yes', 'the LM Studio button says Yes');

  const loading = boot([]);
  const loaded = loading.flCalmFromSend(new Error('model is loading'), { status: 503, elapsedClass: 'error', elapsedMs: 40 });
  assert.strictEqual(loaded.kind, 'C');
  assert.strictEqual(loaded.words, C);
  loading.flCalmShow('C', 'HTTP 503 model is loading');
  assert.strictEqual(face(loading), C);
  assert.ok(face(loading).indexOf('503') === -1, 'the card hides the status');
  assert.ok(details(loading).indexOf('503') !== -1, 'Details keeps the technical line');

  const blocked = boot([{ port: 11434, shape: 'tags', models: [], blocked: true, base: 'http://127.0.0.1:11434' }]);
  blocked.flConnectDoor('found');
  await settle();
  assert.strictEqual(face(blocked), D);
  assert.strictEqual((face(blocked).match(/then tap Try again/g) || []).length, 1, 'one step on a blocked door');
  assert.ok(details(blocked).indexOf(DOORS) !== -1, 'the older doors stay under Details');

  const blockedV1 = boot([{ port: 1234, shape: 'v1', models: [], blocked: true, base: 'http://127.0.0.1:1234' }]);
  blockedV1.flConnectDoor('found');
  await settle();
  assert.strictEqual(face(blockedV1), D);

  const held = boot([], { perm: 'denied' });
  held.flConnectDoor('found');
  await settle();
  assert.strictEqual(face(held), D, 'a held door is case D');

  const saved = boot([]);
  saved.localStorage.setItem('fl_ollamaHost', 'http://127.0.0.1:11500');
  saved.flConnectDoor('found');
  await settle();
  assert.strictEqual(face(saved), A, 'a connect look with nothing answering stays case A');
  assert.strictEqual(saved.localStorage.getItem('fl_ollamaHost'), 'http://127.0.0.1:11500', 'the saved address is not cleared');
  const chatE = saved.flCalmFromSend(new Error('Failed to fetch'), {
    elapsedClass: 'unreachable',
    elapsedMs: 20,
    fetchFail: true,
    savedAddress: saved.flCalmSavedAddress()
  });
  assert.strictEqual(chatE.kind, 'E');
  assert.strictEqual(chatE.words, E);
  const chatD = saved.flCalmFromSend(new Error('Failed to fetch'), {
    elapsedClass: 'cors-blocked',
    elapsedMs: 400,
    fetchFail: true,
    savedAddress: '127.0.0.1:11500'
  });
  assert.strictEqual(chatD.kind, 'D');
  const other = saved.flCalmFromSend(new Error('the reply stopped short'), { elapsedClass: 'error', elapsedMs: 800 });
  assert.strictEqual(other.kind, 'F');
  assert.strictEqual(other.words, F);

  const shown = boot([]);
  shown.flCalmShow('A', 'TypeError: Failed to fetch');
  assert.ok(face(shown).indexOf('Error') === -1, 'the card does not say Error');
  assert.ok(face(shown).indexOf('TypeError') === -1, 'the card does not show a stack name');
  assert.ok(details(shown).indexOf('TypeError: Failed to fetch') !== -1, 'Details holds the technical line');
  assert.strictEqual(/#[fF]{2}0000|\bred\b/.test(shown.document.nodes['fl-play-calm'].className), false);

  const again = boot([]);
  again.flConnectDoor('found');
  await settle();
  const before = again.scans.n;
  const pending = again.flCalmTryAgain();
  again.flCalmTryAgain();
  await pending;
  await settle();
  assert.strictEqual(again.scans.n, before + 1, 'Try again looks once, and a second tap does nothing');
  assert.ok(extractBalanced(app, 'function flCalmTryAgain(fromBtn)').indexOf('location.reload') === -1, 'Try again does not reload');

  const back = [];
  const banner = boot(back);
  banner.flConnectDoor('found');
  await settle();
  back.push({ port: 11434, shape: 'tags', models: ['llama3.2'], blocked: false, base: 'http://127.0.0.1:11434' });
  await banner.flCalmTryAgain();
  await settle();
  assert.deepStrictEqual(banner.connects, ['llama3.2'], 'banner Try again connects the one mind');
  assert.strictEqual(banner._flPlayStep, 'done', 'the receipt shows');

  const manyGroups = [];
  const many = boot(manyGroups);
  many.flConnectDoor('found');
  await settle();
  manyGroups.push({ port: 11434, shape: 'tags', models: ['alpha', 'beta'], blocked: false, base: 'http://127.0.0.1:11434' });
  await many.flCalmTryAgain();
  await settle();
  assert.deepStrictEqual(many.connects, [], 'two minds do not connect');
  assert.strictEqual(many._flPlayStep, 'minds', 'two minds show chips');

  const otherGroups = [];
  const door = boot(otherGroups);
  await door.flPlayProbe();
  await settle();
  assert.strictEqual(door._flPlayStep, 'calm');
  otherGroups.push({ port: 11434, shape: 'tags', models: ['llama3.2'], blocked: false, base: 'http://127.0.0.1:11434' });
  await door.flCalmTryAgain();
  await settle();
  assert.deepStrictEqual(door.connects, [], 'another door stops on the found step');
  assert.strictEqual(door._flPlayStep, 'found');

  const auto = extractBalanced(app, 'async function owAutoDetect()');
  assert.strictEqual(auto.indexOf('flPlayProbe'), -1, 'page load does not look');
  assert.strictEqual(auto.indexOf('flCalmShow'), -1, 'page load does not draw the card');
  assert.strictEqual(auto.indexOf('flCalmArmSlowNote'), -1, 'page load does not arm a note');
  const showSrc = extractBalanced(app, 'function flCalmShow(kind, detail, address)');
  assert.strictEqual(showSrc.indexOf('fetch('), -1, 'the card makes no request');
  assert.strictEqual(showSrc.indexOf('scanLocalDoors'), -1, 'the card does not look by itself');
  assert.strictEqual(showSrc.indexOf('setInterval'), -1, 'the card has no timer');
  const arm = extractBalanced(app, 'function flCalmArmSlowNote()');
  assert.ok(arm.indexOf('20000') !== -1, 'the slow note waits about 20 seconds');
  assert.strictEqual(arm.indexOf('fetch('), -1, 'the slow note makes no request');
  assert.strictEqual(arm.indexOf('flPlayProbe'), -1, 'the slow note does not look');
  assert.strictEqual((app.match(/flCalmArmSlowNote\(/g) || []).length, 2, 'the note is armed only from a send');

  const slow = boot([]);
  let scheduled = null;
  slow.setTimeout = function (fn, ms) { scheduled = { fn: fn, ms: ms }; return 7; };
  slow.clearTimeout = function () { scheduled = null; };
  slow.flCalmArmSlowNote();
  assert.ok(scheduled && scheduled.ms === 20000, 'one gentle wait');
  scheduled.fn();
  const slowText = slow.document.nodes.chatMessages.textContent + slow.document.nodes.chatMessages._kids.map(function (k) { return k.textContent; }).join('');
  assert.ok(slowText.indexOf(SLOW) !== -1, 'the slow line is calm');
  slow.flCalmClearSlowNote();
  const afterClear = slow.document.nodes.chatMessages._kids.map(function (k) { return k.textContent; }).join('');
  assert.strictEqual(afterClear.indexOf(SLOW), -1, 'the slow line leaves when the reply starts');

  const chat = boot([]);
  let helped = 0;
  chat.showCorsHelp = function () { helped += 1; };
  const card = chat.flCalmShowInChat('A', 'TypeError: Failed to fetch', '');
  assert.ok(card, 'Chat shows the card');
  assert.strictEqual(card._kids[0].textContent, A);
  assert.strictEqual(card._kids[1]._kids[0].textContent, 'Try again');
  assert.ok(card._kids[2]._kids[1].textContent.indexOf('TypeError') !== -1, 'Chat Details holds the technical line');
  assert.strictEqual(card._kids[0].textContent.indexOf('Error'), -1);
  assert.strictEqual(helped, 0, 'drawing the card does not open the overlay');
  const chatTry = extractBalanced(app, 'function flCalmChatTryAgain(fromBtn)');
  assert.ok(chatTry.indexOf('flPlayProbe') === -1 || chatTry.indexOf('flCalmTryAgain') !== -1, 'Chat Try again looks again');
  assert.strictEqual(chatTry.indexOf('sendMessage'), -1, 'Chat Try again does not resend the message');

  const send = stripComments(extractBalanced(app, 'async function sendMessage()'));
  assert.strictEqual(send.indexOf('showCorsHelp'), -1, 'a local failure does not open the overlay');
  assert.strictEqual(send.indexOf('Could not connect to Ollama'), -1, 'the CORS lines are not added');
  assert.ok(send.indexOf('flCalmShowInChat') !== -1, 'a local failure shows the card');
  assert.ok(send.indexOf('friendlyErrorMessage') !== -1, 'cloud failures keep today\'s message');
  assert.ok(send.indexOf('Stopped') !== -1, 'a user Stop stays');
  assert.ok(send.indexOf('fetchWithTimeout') === -1, 'a send still has no timeout');
  const stopAt = send.indexOf('_userStopped');
  const cardAt = send.indexOf('flCalmShowInChat');
  assert.ok(stopAt !== -1 && cardAt > stopAt, 'Stop is handled before the card');

  console.log('SMOKE_OK calm failure card v0.1');
})().catch(function (err) {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
