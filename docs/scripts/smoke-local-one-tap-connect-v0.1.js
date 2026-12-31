#!/usr/bin/env node
// File-only smoke: the found-mind banner Yes connects in one tap.
// A mocked scan stands in for a mind on this computer. No localhost. No download.
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repo = path.join(__dirname, '..', '..');
const app = fs.readFileSync(path.join(repo, 'docs/app.html'), 'utf8');
const index = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');
const LM_LINE = 'LM Studio is on, but no model is loaded yet. Load one in LM Studio, then tap Yes.';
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

function makeEl(id) {
  const kids = [];
  return {
    id: id,
    hidden: false,
    textContent: '',
    className: '',
    style: {},
    _attrs: {},
    _kids: kids,
    get firstChild() { return kids[0] || null; },
    setAttribute: function (k, v) { this._attrs[k] = String(v); },
    getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this._attrs, k) ? this._attrs[k] : null; },
    appendChild: function (child) { kids.push(child); return child; },
    removeChild: function (child) {
      const at = kids.indexOf(child);
      if (at >= 0) kids.splice(at, 1);
    },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    classList: { add: function () {}, remove: function () {} },
    addEventListener: function () {}
  };
}

function boot(groups, opts) {
  opts = opts || {};
  const store = makeStore();
  const nodes = {};
  ['fl-connect-play', 'fl-connect-play-panel', 'fl-connect-play-toggle', 'fl-play-chips', 'fl-play-minds-count', 'fl-play-found-msg', 'fl-play-done-msg', 'fl-play-empty-msg', 'fl-play-empty-browser', 'fl-play-cors-bridge', 'fl-play-cors-v1', 'fl-play-details', 'fl-play-details-text', 'fl-play-lmempty-msg', 'fl-play-calm', 'fl-play-calm-msg', 'fl-play-calm-again', 'localToggle', 'statusText', 'settingsStatusDot', 'settingsStatusText'].forEach(function (id) {
    nodes[id] = makeEl(id);
  });
  nodes['fl-play-empty-msg'].textContent = 'Nothing answered on this computer.';
  nodes['fl-play-empty-browser'].hidden = true;
  const buttons = [];
  const doc = {
    nodes: nodes,
    getElementById: function (id) { return nodes[id] || null; },
    createElement: function (tag) {
      const el = makeEl(tag);
      if (tag === 'button') buttons.push(el);
      el.addEventListener = function (type, fn) { if (type === 'click') el._click = fn; };
      return el;
    }
  };
  const scans = { n: 0 };
  const picks = [];
  const ctx = {
    document: doc,
    localStorage: store,
    navigator: {
      permissions: {
        query: function () { return Promise.resolve({ state: opts.perm || 'granted' }); }
      },
      gpu: opts.gpu ? {} : undefined,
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
    FL_PLAY_HOLDS_LINE: 'held',
    FL_PLAY_AGAIN_LINE: AGAIN,
    FL_CALM_A: "Ollama isn't running. Open it, then tap Try again.",
    FL_CALM_B: LM_LINE,
    FL_CALM_C: 'Your mind is still getting ready. Give it a moment, then tap Try again.',
    FL_CALM_D: 'Your browser is not letting this page reach your mind on this computer. Allow local network access for this page (the icon at the left of the address bar), then tap Try again.',
    FL_CALM_F: 'That did not work yet. Tap Try again.',
    FL_CALM_SLOW: 'Your mind may still be getting ready. The first reply can take a while.',
    FL_CALM_DOORS: 'Other doors, if you want them later: Double-click Bridge, Desktop, One-click, or Advanced terminal.',
    scans: scans,
    picks: picks,
    buttons: buttons,
    connects: []
  };
  ctx.window = ctx;
  ctx.FlConnect = {
    scanLocalDoors: function () {
      scans.n += 1;
      if (opts.scanThrows) return Promise.reject(new Error('scan failed'));
      return Promise.resolve({ groups: groups });
    },
    markUserChoice: function () {}
  };
  ctx.flMindPick = function (port, name, shape, base) { picks.push({ port: port, name: name, shape: shape, base: base }); };
  ctx.probeLocalMind = function () {
    return Promise.resolve(opts.fallback || { state: '2c', models: [] });
  };
  vm.createContext(ctx);
  [
    'function flIsLoopbackBase(base)',
    'async function flPermissionState(base)',
    'function flPlaySetOpen(open)',
    'function flPlayShow(step)',
    'function flPlayCanBrowser()',
    'function flPlayBrowserAsleep()',
    'function flHasOneMindConnected()',
    'function flOpenConnectPlay(source)',
    'function flConnectDoor(source)',
    'function flPlayFillChips(models)',
    'function flPlayRouteFromGroups(groups)',
    'function flPlayReceiptSentence()',
    'function flPlayShowReceipt()',
    'function flPlaySetDetails(text)',
    'function flPlayDetailLine(err)',
    'function flPlayFillFound(model)',
    'function flPlayShowCors(isV1)',
    'function flPlayShowEmpty()',
    'async function flPlayDoorHeld(stateName)',
    'function flPlayShowBrowserHolds()',
    'function flPlayShowLookAgain()',
    'async function flPlayPermNow()',
    'function flPlayGoNextEmpty()',
    'function flCalmHostPort(address)',
    'function flCalmWords(kind, address)',
    'function flCalmDetail(kind, technical)',
    'function flCalmScrollCard(card)',
    'function flCalmShow(kind, detail, address)',
    'function flCalmTryAgain(fromBtn)',
    'async function flPlayProbe()',
    'async function flPlayConnect(modelName)',
    'async function flPlayYes()'
  ].forEach(function (sig) {
    vm.runInContext(extractBalanced(app, sig), ctx);
  });
  const realConnect = ctx.flPlayConnect;
  ctx.flPlayConnect = async function (name) {
    ctx.connects.push(name);
    if (opts.connectFails) {
      ctx._flPlayModels = [];
      return;
    }
    return realConnect.apply(this, arguments);
  };
  return ctx;
}

async function settle() {
  for (let i = 0; i < 16; i++) await Promise.resolve();
}

function one(name, source, port) {
  return [{
    port: port || 11434,
    shape: source === 'lmstudio' ? 'v1' : 'tags',
    models: [name],
    blocked: false,
    base: 'http://127.0.0.1:' + (port || 11434)
  }];
}

(async function () {
  assert.strictEqual(app, index, 'docs/app.html and index.html are byte-identical');
  const sw = fs.readFileSync(path.join(repo, 'sw.js'), 'utf8');
  const swDocs = fs.readFileSync(path.join(repo, 'docs/sw.js'), 'utf8');
  assert.strictEqual(sw, swDocs, 'both workers are byte-identical');
  // before (aab70106): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.70';/m.test(sw), 'root cache is freelattice-v5.79.70');
  // before (aab70106): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.70';/m.test(swDocs), 'docs cache is freelattice-v5.79.70');
  // before (05b1c039): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.71';/m.test(sw), 'root cache is freelattice-v5.79.71');
  // before (05b1c039): assert.ok(/^\s*const CACHE_NAME = 'freelattice-v5\.79\.71';/m.test(swDocs), 'docs cache is freelattice-v5.79.71');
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
  assert.ok(sw.indexOf("// before (5747c486): const CACHE_NAME = 'freelattice-v5.79.69';") !== -1, 'old cache line stays');
  assert.strictEqual(md5('docs/library/AUTONOMY.md'), '09a4f1a286226e37089a93df42df0106', 'AUTONOMY.md md5 stays');
  assert.ok(app.indexOf(LM_LINE) !== -1, 'the empty LM Studio sentence is on the page');
  assert.strictEqual((app.match(/flConnectDoor\('found'\)/g) || []).length, 1, 'only the banner Yes opens the found door');
  assert.strictEqual((app.match(/_flPlayBannerTap = true/g) || []).length, 1, 'only the found door sets the banner flag');
  const auto = extractBalanced(app, 'async function owAutoDetect()');
  assert.strictEqual(auto.indexOf('flConnectDoor'), -1, 'page load does not open the connect door');
  assert.strictEqual(auto.indexOf('flPlayConnect'), -1, 'page load does not connect');
  assert.strictEqual(auto.indexOf('flPlayProbe'), -1, 'page load does not look through the play probe');
  const accept = extractBalanced(app, 'function owAcceptSuggestion()');
  const acceptLive = accept.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.strictEqual(acceptLive.indexOf('setItem'), -1, 'banner Yes does not write dismiss storage');
  assert.ok(accept.indexOf("flConnectDoor('found')") !== -1, 'banner Yes is the found door');

  const bannerOne = boot(one('llama3.2'));
  bannerOne.flConnectDoor('found');
  await settle();
  assert.deepStrictEqual(bannerOne.connects, ['llama3.2'], 'one mind connects once, with that name');
  assert.strictEqual(bannerOne._flPlayStep, 'done', 'the receipt step shows');
  assert.ok(bannerOne.document.nodes['fl-play-done-msg'].textContent.indexOf('Connected to llama3.2, on this computer, free.') !== -1, 'the receipt names the mind');
  assert.strictEqual(bannerOne._flPlayBannerTap, false, 'the banner flag is cleared');
  assert.strictEqual(bannerOne.localStorage.getItem('fl_ollama_suggest_dismissed'), null, 'banner Yes does not dismiss forever');
  assert.strictEqual(bannerOne.scans.n, 1, 'one look');

  const studio = boot(one('studio-mind', 'lmstudio', 1234));
  studio.flConnectDoor('found');
  await settle();
  assert.deepStrictEqual(studio.connects, ['studio-mind']);
  assert.strictEqual(studio.state.provider, 'lmstudio');
  assert.strictEqual(studio.picks.length, 1, 'an LM Studio mind still uses the existing pick');
  assert.strictEqual(studio.picks[0].name, 'studio-mind');
  assert.strictEqual(studio._flPlayStep, 'done');

  const two = boot([
    { port: 11434, shape: 'tags', models: ['alpha', 'beta'], blocked: false, base: 'http://127.0.0.1:11434' }
  ]);
  two.flConnectDoor('found');
  await settle();
  assert.deepStrictEqual(two.connects, [], 'two minds do not connect on the banner Yes');
  assert.strictEqual(two._flPlayStep, 'minds', 'the chips show');
  assert.strictEqual(two.localStorage.getItem('fl_ollamaModel'), null);
  assert.ok(two.buttons.length >= 2, 'a chip for each mind');
  two.buttons[0]._click({ currentTarget: two.buttons[0] });
  await settle();
  assert.deepStrictEqual(two.connects, ['alpha'], 'a chip tap connects that mind');
  assert.strictEqual(two._flPlayStep, 'done');

  const none = boot([]);
  none.flConnectDoor('found');
  await settle();
  assert.deepStrictEqual(none.connects, []);
  // before (05b1c039): assert.strictEqual(none._flPlayStep, 'empty');
  // before (05b1c039): assert.strictEqual(none.document.nodes['fl-play-empty-msg'].textContent, AGAIN, 'nothing answering shows the look-again line');
  assert.strictEqual(none._flPlayStep, 'calm');
  assert.strictEqual(none.document.nodes['fl-play-calm-msg'].textContent, "Ollama isn't running. Open it, then tap Try again.");
  assert.ok(app.indexOf(AGAIN) !== -1, 'the older look-again line stays on the page');

  const cors = boot([{ port: 11434, shape: 'tags', models: [], blocked: true, base: 'http://127.0.0.1:11434' }]);
  cors.flConnectDoor('found');
  await settle();
  assert.deepStrictEqual(cors.connects, []);
  // before (05b1c039): assert.strictEqual(cors._flPlayStep, 'cors');
  assert.strictEqual(cors._flPlayStep, 'calm');
  assert.strictEqual(cors.document.nodes['fl-play-calm-msg'].textContent, "Your browser is not letting this page reach your mind on this computer. Allow local network access for this page (the icon at the left of the address bar), then tap Try again.");

  const emptyOllama = boot([{ port: 11434, shape: 'tags', models: [], blocked: false, base: 'http://127.0.0.1:11434' }]);
  emptyOllama.flConnectDoor('found');
  await settle();
  assert.deepStrictEqual(emptyOllama.connects, []);
  assert.strictEqual(emptyOllama._flPlayStep, 'getmodel');

  const bothEmpty = boot([
    { port: 11434, shape: 'tags', models: [], blocked: false, base: 'http://127.0.0.1:11434' },
    { port: 1234, shape: 'v1', models: [], blocked: false, empty: true, base: 'http://127.0.0.1:1234' }
  ]);
  bothEmpty.flConnectDoor('found');
  await settle();
  assert.strictEqual(bothEmpty._flPlayStep, 'getmodel', 'an empty Ollama still wins');
  assert.deepStrictEqual(bothEmpty.connects, []);

  ['toggle', 'door', 'card', 'settings', 'gate', 'toast'].forEach(function (source) {
    const door = boot(one('llama3.2'));
    door.flConnectDoor(source);
    assert.strictEqual(door._flPlayStep, 'welcome', source + ' still shows welcome first');
    assert.deepStrictEqual(door.connects, [], source + ' does not connect');
    assert.strictEqual(door.scans.n, 0, source + ' does not look yet');
  });

  const direct = boot(one('llama3.2'));
  await direct.flPlayProbe();
  assert.deepStrictEqual(direct.connects, [], 'a look that is not the banner Yes does not connect');
  assert.strictEqual(direct._flPlayStep, 'found');

  const loaded = boot(one('llama3.2'));
  assert.deepStrictEqual(loaded.connects, [], 'page load with a mind available does not connect');
  assert.strictEqual(loaded.localStorage.getItem('fl_ollamaModel'), null);
  assert.strictEqual(loaded._flPlayStep, 'welcome');
  assert.strictEqual(loaded.scans.n, 0);

  const lmEmpty = boot([{ port: 1234, shape: 'v1', models: [], blocked: false, empty: true, base: 'http://127.0.0.1:1234' }]);
  lmEmpty.flConnectDoor('found');
  await settle();
  assert.deepStrictEqual(lmEmpty.connects, []);
  // before (05b1c039): assert.strictEqual(lmEmpty._flPlayStep, 'lmempty');
  assert.strictEqual(lmEmpty._flPlayStep, 'calm');
  assert.strictEqual(lmEmpty.document.nodes['fl-play-calm-msg'].textContent, LM_LINE);
  assert.strictEqual(lmEmpty.document.nodes['fl-play-calm-again'].textContent, 'Yes');
  const stepHtml = app.slice(app.indexOf('data-play="lmempty"'), app.indexOf('data-play="calm"'));
  assert.ok(stepHtml.indexOf(LM_LINE) !== -1, 'the new step carries the sentence');
  assert.strictEqual(stepHtml.indexOf('Download'), -1, 'that step offers no download');
  const beforeYes = lmEmpty.scans.n;
  await lmEmpty.flPlayYes();
  assert.ok(lmEmpty.scans.n === beforeYes + 1, 'Yes on the empty LM Studio step looks again');
  // before (05b1c039): assert.strictEqual(lmEmpty._flPlayStep, 'lmempty');
  assert.strictEqual(lmEmpty._flPlayStep, 'calm');
  assert.deepStrictEqual(lmEmpty.connects, []);

  const failed = boot(one('llama3.2'), { connectFails: true });
  failed.flConnectDoor('found');
  await settle();
  assert.deepStrictEqual(failed.connects, ['llama3.2']);
  assert.strictEqual(failed._flPlayStep, 'found', 'a connect that cannot finish falls back to the found step');

  const connectSrc = fs.readFileSync(path.join(repo, 'docs/modules/fl-connect.js'), 'utf8');
  const host = {
    window: {},
    document: { hidden: false, documentElement: { getAttribute: function () { return null; } }, addEventListener: function () {} },
    location: { hostname: '127.0.0.1' },
    localStorage: makeStore(),
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    AbortSignal: AbortSignal,
    fetch: function () { return Promise.reject(new Error('no real fetch')); },
    console: console
  };
  host.window = host;
  vm.createContext(host);
  vm.runInContext(connectSrc, host);
  const scanned = await host.FlConnect.scanLocalDoors({
    timeoutMs: 50,
    doors: [{ port: 1234, shape: 'v1' }, { port: 8080, shape: 'v1' }],
    fetch: function (url) {
      if (String(url).indexOf(':1234/') !== -1 || String(url).indexOf(':8080/') !== -1) {
        return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ data: [] }); } });
      }
      return Promise.reject(new Error('miss'));
    }
  });
  assert.strictEqual(scanned.groups.length, 1, 'only the empty port 1234 row is kept');
  assert.strictEqual(scanned.groups[0].port, 1234);
  assert.strictEqual(scanned.groups[0].empty, true);
  assert.deepStrictEqual(Array.from(scanned.groups[0].models), []);

  const filled = await host.FlConnect.scanLocalDoors({
    timeoutMs: 50,
    doors: [{ port: 1234, shape: 'v1' }],
    fetch: function () {
      return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ data: [{ id: 'loaded-mind' }] }); } });
    }
  });
  assert.strictEqual(filled.groups.length, 1);
  assert.deepStrictEqual(Array.from(filled.groups[0].models), ['loaded-mind']);
  assert.ok(!filled.groups[0].empty, 'a loaded model is not marked empty');

  console.log('SMOKE_OK local-one-tap-connect v0.1');
})().catch(function (err) {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
