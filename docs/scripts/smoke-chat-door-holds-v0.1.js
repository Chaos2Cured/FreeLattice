#!/usr/bin/env node
// File-only smoke: when the browser holds the door, say so, and Yes looks again.
// A granted look with one mind still shows the found card. No network. No model download.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repo = path.join(__dirname, '..', '..');
const app = fs.readFileSync(path.join(repo, 'docs/app.html'), 'utf8');
const HOLDS = 'Your browser is not letting this page look for a mind on this computer. Click the icon at the left of the address bar, open Site settings, set Local network access to Allow, then press Yes again.';
const AGAIN = 'I could not find a mind on this computer yet. If one is running, press Yes again.';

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

function makeDoc() {
  const nodes = {};
  function node(id) {
    const el = {
      id: id,
      hidden: true,
      textContent: '',
      querySelectorAll: function () { return []; },
      querySelector: function () { return null; }
    };
    nodes[id] = el;
    return el;
  }
  node('fl-connect-play-panel');
  node('fl-play-empty-msg').textContent = 'Nothing answered on this computer.';
  node('fl-play-empty-browser').hidden = true;
  node('fl-play-found-msg');
  node('fl-play-calm-msg');
  node('fl-play-calm-again');
  return {
    nodes: nodes,
    getElementById: function (id) { return nodes[id] || null; }
  };
}

function makeStore() {
  const data = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? String(data[k]) : null; },
    setItem: function (k, v) { data[k] = String(v); }
  };
}

function boot(permState, groups, scanThrows) {
  const doc = makeDoc();
  const queries = [];
  const scans = { n: 0 };
  const ctx = {
    document: doc,
    localStorage: makeStore(),
    navigator: {
      permissions: {
        query: function (desc) {
          queries.push(desc && desc.name);
          return Promise.resolve({ state: permState });
        }
      }
    },
    URL: URL,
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
    FL_PLAY_HOLDS_LINE: HOLDS,
    FL_PLAY_AGAIN_LINE: 'I could not find a mind on this computer yet. If one is running, press Yes again.',
    queries: queries,
    scans: scans
  };
  if (permState === 'unsupported') ctx.navigator = {};
  ctx.FlConnect = {
    scanLocalDoors: function () {
      scans.n += 1;
      if (scanThrows) return Promise.reject(new Error('scan failed'));
      return Promise.resolve({ groups: groups });
    }
  };
  ctx.window = { FlConnect: ctx.FlConnect };
  ctx.probeLocalMind = function () {
    return Promise.resolve({ state: ctx._probeState || '2c', models: [] });
  };
  var calmA = app.match(/var FL_CALM_A = "((?:\\.|[^"\\])*)"/);
  var calmD = app.match(/var FL_CALM_D = '([^']*)'/);
  var calmDoors = app.match(/var FL_CALM_DOORS = '([^']*)'/);
  assert.ok(calmA && calmD && calmDoors, 'calm card words are on the page');
  ctx.FL_CALM_A = calmA[1];
  ctx.FL_CALM_D = calmD[1];
  ctx.FL_CALM_DOORS = calmDoors[1];
  vm.createContext(ctx);
  [
    'function flIsLoopbackBase(base)',
    'async function flPermissionState(base)',
    'function flPlayCanBrowser()',
    'function flPlayShow(step)',
    'function flPlayShowEmpty()',
    'async function flPlayDoorHeld(stateName)',
    'function flPlayShowBrowserHolds()',
    'function flPlayShowLookAgain()',
    'async function flPlayPermNow()',
    'function flPlayBrowserSizeWords()',
    'function flPlayShowBrowser()',
    'function flPlaySetOpen(open)',
    'function flPlayGoNextEmpty()',
    'function flPlayRouteFromGroups(groups)',
    'function flPlayFillFound(model)',
    'function flPlaySetDetails(text)',
    'function flPlayDetailLine(err)',
    'function flCalmWords(kind, address)',
    'function flCalmDetail(kind, technical)',
    'function flCalmScrollCard(card)',
    'function flCalmShow(kind, detail, address)',
    'function flCalmTryAgain(fromBtn)',
    'async function flPlayProbe()',
    'async function flPlayYes()'
  ].forEach(function (sig) {
    vm.runInContext(extractBalanced(app, sig), ctx);
  });
  return ctx;
}

const oneMind = [{ port: 11434, shape: 'tags', models: ['llama3.2'], blocked: false, base: 'http://127.0.0.1:11434' }];

(async function () {
  assert.ok(app.indexOf(HOLDS) !== -1, 'the holds line is on the page');
  assert.ok(app.indexOf('id="fl-play-empty-browser"') !== -1, 'the second door is on the empty panel');
  const empty = app.slice(app.indexOf('data-play="empty"'), app.indexOf('data-play="found"'));
  assert.ok(empty.indexOf('onclick="flPlayYes()"') !== -1, 'Yes stays on the empty panel');
  assert.ok(empty.indexOf('A mind inside this browser') !== -1, 'the in-browser door stays a second option');
  const heldFn = extractBalanced(app, 'async function flPlayDoorHeld(stateName)');
  const showFn = extractBalanced(app, 'function flPlayShowBrowserHolds()');
  assert.ok(heldFn.indexOf('setItem') === -1 && showFn.indexOf('setItem') === -1, 'the holds path does not write storage');
  assert.ok(heldFn.indexOf('removeItem') === -1 && showFn.indexOf('removeItem') === -1, 'the holds path does not remove storage');

  const denied = boot('denied', [], false);
  await denied.flPlayProbe();
  assert.deepStrictEqual(denied.queries, ['loopback-network']);
  // before (9ab5847b): assert.strictEqual(denied.document.nodes['fl-play-empty-msg'].textContent, HOLDS);
  // before (9ab5847b): assert.strictEqual(denied.document.nodes['fl-play-empty-browser'].hidden, false);
  // before (9ab5847b): assert.strictEqual(denied._flPlayStep, 'empty');
  // before (9ab5847b): assert.strictEqual(denied._flPlayHolds, true);
  assert.strictEqual(denied._flPlayStep, 'calm');
  assert.strictEqual(denied.document.nodes['fl-play-calm-msg'].textContent, denied.FL_CALM_D);
  const before = denied.scans.n;
  // before (9ab5847b): await denied.flPlayYes();
  // before (9ab5847b): assert.ok(denied.scans.n === before + 1, 'Yes looks again');
  // before (9ab5847b): assert.strictEqual(denied.document.nodes['fl-play-empty-msg'].textContent, HOLDS);
  await denied.flPlayYes();
  assert.ok(denied.scans.n === before + 1, 'Try again looks again');
  assert.strictEqual(denied._flPlayStep, 'calm');
  assert.strictEqual(denied.document.nodes['fl-play-calm-msg'].textContent, denied.FL_CALM_D);

  const granted = boot('granted', oneMind, false);
  await granted.flPlayProbe();
  assert.strictEqual(granted._flPlayStep, 'found');
  assert.ok(granted.document.nodes['fl-play-found-msg'].textContent.indexOf('llama3.2') !== -1);
  assert.ok(granted.document.nodes['fl-play-empty-msg'].textContent.indexOf(HOLDS) === -1);
  assert.strictEqual(granted.document.nodes['fl-play-empty-browser'].hidden, true);

  const prompt = boot('prompt', [], false);
  await prompt.flPlayProbe();
  // before (9ab5847b): assert.strictEqual(prompt.document.nodes['fl-play-empty-msg'].textContent, AGAIN, 'an empty prompt asks to look again');
  // before (9ab5847b): assert.ok(prompt.document.nodes['fl-play-empty-msg'].textContent.indexOf(HOLDS) === -1, 'a prompt is not called a denial');
  // before (00820b30): assert.strictEqual(prompt.document.nodes['fl-play-empty-browser'].hidden, true);
  // before (9ab5847b): assert.strictEqual(prompt.document.nodes['fl-play-empty-browser'].hidden, false, 'look-again keeps the browser mind visible');
  // before (9ab5847b): assert.strictEqual(prompt._flPlayAgain, true);
  assert.strictEqual(prompt._flPlayStep, 'calm');
  assert.strictEqual(prompt.document.nodes['fl-play-calm-msg'].textContent, prompt.FL_CALM_A, 'an empty prompt is calm A');
  assert.notStrictEqual(prompt.document.nodes['fl-play-calm-msg'].textContent, prompt.FL_CALM_D, 'a prompt is not called a held door');
  const promptBefore = prompt.scans.n;
  await prompt.flPlayYes();
  assert.ok(prompt.scans.n === promptBefore + 1, 'Try again scans again after an empty prompt');
  // before (9ab5847b): assert.strictEqual(prompt._flPlayStep, 'cloud', 'a second empty look with no WebGPU opens the key door');
  // before (9ab5847b): assert.strictEqual(prompt._flPlayAgain, false);
  assert.strictEqual(prompt._flPlayStep, 'calm', 'a second empty look stays on calm A');
  assert.strictEqual(prompt.document.nodes['fl-play-calm-msg'].textContent, prompt.FL_CALM_A);

  const unsupported = boot('unsupported', [], false);
  await unsupported.flPlayProbe();
  // before (eaddc2b7): assert.ok(unsupported.document.nodes['fl-play-empty-msg'].textContent.indexOf('Try a cloud mind instead?') !== -1);
  // before (9ab5847b): assert.strictEqual(unsupported.document.nodes['fl-play-empty-msg'].textContent, AGAIN, 'an empty look with no permission API asks to look again');
  // before (9ab5847b): assert.ok(unsupported.document.nodes['fl-play-empty-msg'].textContent.indexOf(HOLDS) === -1);
  // before (00820b30): assert.strictEqual(unsupported.document.nodes['fl-play-empty-browser'].hidden, true);
  // before (9ab5847b): assert.strictEqual(unsupported.document.nodes['fl-play-empty-browser'].hidden, false, 'look-again keeps the browser mind visible');
  // before (9ab5847b): assert.strictEqual(unsupported._flPlayAgain, true);
  assert.strictEqual(unsupported._flPlayStep, 'calm');
  assert.strictEqual(unsupported.document.nodes['fl-play-calm-msg'].textContent, unsupported.FL_CALM_A, 'an empty look with no permission API is calm A');
  assert.notStrictEqual(unsupported.document.nodes['fl-play-calm-msg'].textContent, unsupported.FL_CALM_D);

  const grantedEmpty = boot('granted', [], false);
  await grantedEmpty.flPlayProbe();
  // before (9ab5847b): assert.strictEqual(grantedEmpty.document.nodes['fl-play-empty-msg'].textContent, AGAIN, 'an empty granted look asks to look again');
  // before (9ab5847b): assert.ok(grantedEmpty.document.nodes['fl-play-empty-msg'].textContent.indexOf(HOLDS) === -1);
  // before (9ab5847b): assert.strictEqual(grantedEmpty.document.nodes['fl-play-empty-browser'].hidden, false, 'a granted empty look keeps the browser mind visible');
  assert.strictEqual(grantedEmpty._flPlayStep, 'calm');
  assert.strictEqual(grantedEmpty.document.nodes['fl-play-calm-msg'].textContent, grantedEmpty.FL_CALM_A, 'an empty granted look is calm A');
  assert.notStrictEqual(grantedEmpty.document.nodes['fl-play-calm-msg'].textContent, grantedEmpty.FL_CALM_D);

  // before (eaddc2b7): const AGAIN = 'I could not find a mind on this computer yet. If one is running, press Yes again.';
  const webkit = boot('unsupported', [], true);
  webkit._probeState = '2c';
  await webkit.flPlayProbe();
  // before (d4e28ded): assert.strictEqual(webkit.document.nodes['fl-play-empty-msg'].textContent, HOLDS, 'a browser gate with no permission still says the door is held');
  // before (9ab5847b): assert.strictEqual(webkit.document.nodes['fl-play-empty-msg'].textContent, AGAIN, 'a slow look with no permission API is not called a held door');
  // before (9ab5847b): assert.ok(webkit.document.nodes['fl-play-empty-msg'].textContent.indexOf(HOLDS) === -1);
  // before (9ab5847b): assert.strictEqual(webkit._flPlayAgain, true);
  assert.strictEqual(webkit._flPlayStep, 'calm');
  assert.strictEqual(webkit.document.nodes['fl-play-calm-msg'].textContent, webkit.FL_CALM_A, 'a slow look with no permission API is calm A');
  assert.notStrictEqual(webkit.document.nodes['fl-play-calm-msg'].textContent, webkit.FL_CALM_D);
  const slowBefore = webkit.scans.n;
  await webkit.flPlayYes();
  assert.ok(webkit.scans.n === slowBefore + 1, 'Try again scans again after a slow miss');
  assert.strictEqual(webkit.document.nodes['fl-play-calm-msg'].textContent, webkit.FL_CALM_A);

  const deniedSlow = boot('denied', [], true);
  deniedSlow._probeState = '2c';
  await deniedSlow.flPlayProbe();
  // before (9ab5847b): assert.strictEqual(deniedSlow.document.nodes['fl-play-empty-msg'].textContent, HOLDS, 'a real denial still says the door is held');
  assert.strictEqual(deniedSlow._flPlayStep, 'calm');
  assert.strictEqual(deniedSlow.document.nodes['fl-play-calm-msg'].textContent, deniedSlow.FL_CALM_D, 'a real denial still says the door is held');

  const webkitOpen = boot('granted', [], true);
  webkitOpen._probeState = '2c';
  await webkitOpen.flPlayProbe();
  // before (eaddc2b7): assert.ok(webkitOpen.document.nodes['fl-play-empty-msg'].textContent.indexOf(HOLDS) === -1, 'a granted look keeps today\'s empty line');
  // before (9ab5847b): assert.strictEqual(webkitOpen.document.nodes['fl-play-empty-msg'].textContent, AGAIN, 'a slow granted look asks to look again');
  // before (9ab5847b): assert.ok(webkitOpen.document.nodes['fl-play-empty-msg'].textContent.indexOf(HOLDS) === -1);
  assert.strictEqual(webkitOpen._flPlayStep, 'calm');
  assert.strictEqual(webkitOpen.document.nodes['fl-play-calm-msg'].textContent, webkitOpen.FL_CALM_A, 'a slow granted look is calm A');
  assert.notStrictEqual(webkitOpen.document.nodes['fl-play-calm-msg'].textContent, webkitOpen.FL_CALM_D);

  const down = boot('unsupported', [], true);
  down._probeState = '2d';
  await down.flPlayProbe();
  // before (9ab5847b): assert.ok(down.document.nodes['fl-play-empty-msg'].textContent.indexOf(HOLDS) === -1, 'nothing running is not called a held door');
  assert.strictEqual(down._flPlayStep, 'calm');
  assert.strictEqual(down.document.nodes['fl-play-calm-msg'].textContent, down.FL_CALM_A, 'nothing running is calm A');
  assert.notStrictEqual(down.document.nodes['fl-play-calm-msg'].textContent, down.FL_CALM_D, 'nothing running is not called a held door');

  const student = boot('granted', [], false);
  student.navigator.gpu = {};
  await student.flPlayProbe();
  // before (9ab5847b): assert.strictEqual(student.document.nodes['fl-play-empty-msg'].textContent, AGAIN, 'a student with WebGPU and nothing running is asked to look again');
  // before (9ab5847b): assert.strictEqual(student.document.nodes['fl-play-empty-browser'].hidden, false, 'that look-again keeps the browser mind visible');
  // before (9ab5847b): assert.strictEqual(student._flPlayEmptyNext, 'browser');
  // before (9ab5847b): assert.strictEqual(student._flPlayStep, 'empty');
  assert.strictEqual(student._flPlayStep, 'calm');
  assert.strictEqual(student.document.nodes['fl-play-calm-msg'].textContent, student.FL_CALM_A, 'a student with nothing running is calm A');
  assert.notStrictEqual(student.document.nodes['fl-play-calm-msg'].textContent, student.FL_CALM_D);
  const studentBefore = student.scans.n;
  await student.flPlayYes();
  assert.ok(student.scans.n === studentBefore + 1, 'Try again scans again');
  // before (9ab5847b): assert.strictEqual(student._flPlayStep, 'browser', 'a second empty look opens the browser mind');
  // before (9ab5847b): assert.strictEqual(student._flPlayAgain, false);
  assert.strictEqual(student._flPlayStep, 'calm', 'a second empty look stays calm A');
  assert.strictEqual(student.document.nodes['fl-play-calm-msg'].textContent, student.FL_CALM_A);

  const foundLater = boot('granted', [], false);
  foundLater.navigator.gpu = {};
  await foundLater.flPlayProbe();
  foundLater.FlConnect.scanLocalDoors = function () {
    foundLater.scans.n += 1;
    return Promise.resolve({ groups: oneMind });
  };
  await foundLater.flPlayYes();
  assert.strictEqual(foundLater._flPlayStep, 'found', 'a second look that finds a mind shows that mind');

  console.log('SMOKE_OK chat-door-holds v0.1');
})().catch(function (err) {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
