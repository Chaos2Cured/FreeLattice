#!/usr/bin/env node
// File-only smoke: One Mind chip v0.1.
// The scan lists minds already on this computer. A pick sticks.
// The chip opens the sheet, stays 44px, and does not open Connect.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const repo = path.join(__dirname, '..', '..');

function read(rel) {
  return fs.readFileSync(path.join(repo, rel), 'utf8');
}
function between(src, start, end) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a + start.length);
  assert.ok(a !== -1 && b !== -1, 'missing slice ' + start);
  return src.slice(a, b);
}

const app = read('docs/app.html');
const index = read('index.html');
assert.strictEqual(app, index, 'twins match');
assert.ok(app.indexOf('id="modelSwitcherDropdown" style="display:none !important;"') !== -1, 'old list stays hidden');
assert.ok(app.indexOf('function flWelcomeChat') !== -1, 'welcome door stays');
assert.ok(app.indexOf('id="lmstudioHostInput"') !== -1, 'custom host field stays');
assert.ok(app.indexOf('function flTestLMStudio') !== -1, 'existing host test stays');

const btn = between(app, '.model-switcher-btn {', '}');
assert.ok(/min-height:\s*44px/.test(btn), 'chip is 44px at the base rule');
const baseAt = app.indexOf('.model-switcher-btn {');
const narrowChip = app.indexOf('.model-switcher-btn { min-height: 44px; }');
assert.ok(baseAt !== -1 && narrowChip > baseAt, '44px is on the base rule, and the narrow query still has it');

const chip = between(app, "var chip = document.getElementById('modelSwitcherBtn');", '// Close on outside click');
assert.ok(/flMindSheetToggle\(\)/.test(chip), 'chip opens the sheet');
assert.ok(chip.indexOf('openProviderModal') === -1, 'chip does not call openProviderModal');
assert.ok(chip.indexOf("switchTab('connect')") === -1, 'chip does not open Connect');
assert.ok(chip.indexOf('flPlayGateProvider') === -1, 'chip does not use the play gate');
assert.ok(chip.indexOf('hasLocalMind') === -1, 'chip opens with no mind connected');

const pick = between(app, 'function flMindPick', 'function flMindSheetFill');
assert.ok(pick.indexOf('FlConnect.remember') !== -1, 'pick calls remember');
assert.ok(pick.indexOf('FlConnect.markUserChoice') !== -1, 'pick calls markUserChoice');
assert.ok(pick.indexOf('removeItem') === -1, 'pick clears no storage');
assert.ok(pick.indexOf('fl_apiKey') === -1, 'pick clears no key');
assert.ok(pick.indexOf('fl_clay') === -1, 'pick does not touch clay');
assert.ok(pick.indexOf('/api/pull') === -1, 'pick does not pull');

const toggle = between(app, 'function flMindSheetToggle', 'window.flMindSheetToggle');
assert.ok(toggle.indexOf('openProviderModal') === -1, 'toggle does not open the provider modal');
assert.ok(toggle.indexOf("switchTab('connect')") === -1, 'toggle does not open Connect');
assert.ok(toggle.indexOf('flPlayGateProvider') === -1, 'toggle does not use the play gate');
assert.ok(app.indexOf('Scan again') !== -1, 'scan again stays');
assert.ok(app.indexOf('This door is on. This site cannot read it yet. Allow this site in that program, then scan again.') !== -1, 'a blocked door keeps a plain line');
assert.ok(app.indexOf('A saved key') !== -1, 'a saved key row stays');
const sheet = between(app, 'function flMindSheetEl', 'window.flMindSheetToggle');
assert.ok(sheet.indexOf('\u2014') === -1, 'new sheet copy has no em dash');
assert.ok(sheet.indexOf('removeItem') === -1 && sheet.indexOf('fl_clay') === -1 && sheet.indexOf('fl_apiKey') === -1, 'sheet clears nothing');

const connect = read('docs/modules/fl-connect.js');
assert.ok(connect.indexOf('scanLocalDoors') !== -1, 'scan is on FlConnect');
assert.ok(connect.indexOf('/api/pull') === -1, 'scan source has no pull');
for (const port of [11434, 11435, 11445, 1234, 8080, 8000, 5001, 5000, 1337, 4891]) {
  assert.ok(connect.indexOf(String(port)) !== -1, 'door ' + port + ' is listed');
}

function loadConnect(extra) {
  const store = {};
  const sb = {
    localStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem: function (k, v) { store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    },
    document: { getElementById: function () { return null; } },
    console: console,
    AbortSignal: AbortSignal,
    URL: URL,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    fetch: async function () { throw new Error('no network'); }
  };
  Object.assign(sb, extra || {});
  sb.window = sb;
  vm.runInNewContext(connect, sb, { filename: 'fl-connect.js' });
  sb._store = store;
  return sb;
}

function host(v) {
  return JSON.parse(JSON.stringify(v));
}

const focusState = { el: null };
function fakeEl(tag) {
  const node = {
    tag: tag,
    id: '',
    className: '',
    hidden: false,
    textContent: '',
    type: '',
    children: [],
    attrs: {},
    listeners: {},
    parentNode: null,
    setAttribute: function (k, v) { this.attrs[k] = String(v); },
    getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    appendChild: function (c) { c.parentNode = this; this.children.push(c); return c; },
    removeChild: function (c) {
      const i = this.children.indexOf(c);
      if (i >= 0) this.children.splice(i, 1);
    },
    addEventListener: function (type, fn) {
      (this.listeners[type] = this.listeners[type] || []).push(fn);
    },
    focus: function () { focusState.el = this; },
    querySelectorAll: function (sel) {
      const out = [];
      function walk(n) {
        n.children.forEach(function (c) {
          if (sel === 'button' && c.tag === 'button') out.push(c);
          walk(c);
        });
      }
      walk(this);
      return out;
    }
  };
  Object.defineProperty(node, 'firstChild', {
    get: function () { return node.children[0] || null; }
  });
  return node;
}
function findId(node, id) {
  if (node.id === id) return node;
  for (let i = 0; i < node.children.length; i++) {
    const hit = findId(node.children[i], id);
    if (hit) return hit;
  }
  return null;
}

(async function () {
  const seen = [];
  const recording = loadConnect({
    fetch: async function (url) {
      seen.push(String(url));
      throw new Error('down');
    }
  });
  const empty = await recording.FlConnect.scanLocalDoors({ timeoutMs: 30, fetch: recording.fetch });
  assert.deepStrictEqual(host(empty.groups), [], 'a quiet computer lists nothing');
  const urls = seen.join('\n');
  assert.ok(urls.indexOf('http://127.0.0.1:11434/api/tags') !== -1, 'asks 11434 for tags');
  assert.ok(urls.indexOf('http://127.0.0.1:11435/bridge/health') !== -1, 'asks Bridge health first');
  assert.ok(urls.indexOf('http://127.0.0.1:11445/bridge/health') !== -1, 'asks the last Bridge port');
  for (const port of [1234, 8080, 8000, 5001, 5000, 1337, 4891]) {
    assert.ok(urls.indexOf('http://127.0.0.1:' + port + '/v1/models') !== -1, 'asks port ' + port);
  }
  assert.ok(urls.indexOf('/api/pull') === -1, 'scan never pulls');
  // before (d7ece014): assert.ok(!/https?:\/\/(?!127\.0\.0\.1)/.test(urls), 'scan stays on this computer');
  assert.ok(!/https?:\/\/(?!127\.0\.0\.1|\[::1\])/.test(urls), 'scan stays on this computer');

  function routes(map) {
    return async function (url, opts) {
      const hit = map[String(url)];
      if (!hit) throw new Error('down');
      if (hit.blocked && (!opts || opts.mode !== 'no-cors')) throw new Error('cors');
      if (hit.blocked) return { type: 'opaque', status: 0, ok: false };
      return { ok: true, status: 200, type: 'basic', json: async function () { return hit.json; } };
    };
  }
  const found = loadConnect();
  const listed = await found.FlConnect.scanLocalDoors({
    timeoutMs: 30,
    doors: [
      { port: 11434, shape: 'tags' },
      { port: 11436, shape: 'bridge' },
      { port: 1234, shape: 'v1' },
      { port: 8080, shape: 'v1' },
      { port: 9, shape: 'tags', host: '8.8.8.8' }
    ],
    fetch: routes({
      'http://127.0.0.1:11434/api/tags': { json: { models: [{ name: 'quiet' }, { name: 'quiet' }, { name: 'spark' }] } },
      'http://127.0.0.1:11436/bridge/health': { json: { bridge: true, helped: true } },
      'http://127.0.0.1:11436/api/tags': { json: { models: [{ name: 'bridge-mind' }] } },
      'http://127.0.0.1:1234/v1/models': { json: { data: [{ id: 'local-one' }] } },
      'http://127.0.0.1:8080/v1/models': { blocked: true }
    })
  });
  const groups = host(listed.groups);
  // before (8c7e3b5d): assert.strictEqual(groups.length, 4, 'four doors answered');
  assert.strictEqual(groups.length, 3, 'three doors answered');
  assert.strictEqual(groups[0].label, 'on this computer, port 11434');
  assert.deepStrictEqual(groups[0].models, ['quiet', 'spark']);
  assert.strictEqual(groups[1].label, 'on this computer, port 11436');
  assert.deepStrictEqual(groups[1].models, ['bridge-mind']);
  assert.strictEqual(groups[2].label, 'on this computer, port 1234');
  assert.deepStrictEqual(groups[2].models, ['local-one']);
  // before (8c7e3b5d): assert.strictEqual(groups[3].blocked, true, 'a blocked door stays');
  // before (8c7e3b5d): assert.deepStrictEqual(groups[3].models, []);
  assert.ok(!groups.some(function (g) { return g.port === 8080; }), 'a blocked leftover port is omitted');
  assert.ok(!groups.some(function (g) { return g.port === 9; }), 'a public host is skipped');

  const studioScan = loadConnect();
  const studio = await studioScan.FlConnect.scanLocalDoors({
    timeoutMs: 30,
    doors: [{ port: 1234, shape: 'v1' }],
    fetch: routes({ 'http://127.0.0.1:1234/v1/models': { blocked: true } })
  });
  const studioGroups = host(studio.groups);
  assert.strictEqual(studioGroups.length, 1, 'a blocked 1234 is listed');
  assert.strictEqual(studioGroups[0].blocked, true);
  assert.strictEqual(studioGroups[0].port, 1234);

  const stick = loadConnect();
  stick.FlConnect.remember({ name: 'quiet', base: 'http://127.0.0.1:11434', port: 11434 });
  stick.FlConnect.markUserChoice('quiet', 'ollama');
  assert.strictEqual(stick._store.fl_ollamaModel, 'quiet', 'the choice sticks');
  // before (77beee8a): assert.strictEqual(stick._store.fl_isLocal, 'true', 'local stays on');
  assert.strictEqual(stick._store.fl_isLocal, 'true', 'local stays on');
  assert.strictEqual(stick._store.fl_provider, 'ollama', 'provider is ollama');
  assert.strictEqual(stick._store.fl_ollamaHost, '127.0.0.1:11434', 'host is the door that was remembered');
  assert.ok(!Object.prototype.hasOwnProperty.call(stick._store, 'fl_apiKey'), 'no key written');
  assert.ok(!Object.prototype.hasOwnProperty.call(stick._store, 'fl_clay'), 'clay untouched');

  const chosen = [];
  const sourced = loadConnect({
    FLActiveModel: {
      set: function (name, provider, source) {
        chosen.push({ name: name, provider: provider, source: source });
      }
    }
  });
  sourced.FlConnect.remember({ name: 'quiet', base: 'http://127.0.0.1:11434', port: 11434 });
  assert.strictEqual(chosen.length, 1, 'remember marks the choice');
  assert.strictEqual(chosen[0].name, 'quiet', 'marked name');
  assert.strictEqual(chosen[0].provider, 'ollama', 'marked provider');
  assert.strictEqual(chosen[0].source, 'user', 'FLActiveModel source is user');
  assert.strictEqual(sourced._store.fl_provider, 'ollama', 'remembered provider');
  assert.strictEqual(sourced._store.fl_isLocal, 'true', 'remembered local');
  assert.strictEqual(sourced._store.fl_ollamaModel, 'quiet', 'remembered model');
  assert.strictEqual(sourced._store.fl_ollamaHost, '127.0.0.1:11434', 'remembered host');

  const sheetSrc = between(app, 'var flMindSheetOpen = false;', 'const BrowseModels');
  const store = {};
  const ls = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  };
  const connectSb = loadConnect();
  connectSb.localStorage = ls;
  const rememberLog = [];
  const realRemember = connectSb.FlConnect.remember;
  connectSb.FlConnect.remember = function (mind) {
    rememberLog.push(mind);
    return realRemember.call(connectSb, mind);
  };
  const active = [];
  connectSb.FLActiveModel = {
    set: function (name, provider, source) { active.push({ name: name, provider: provider, source: source }); }
  };
  const dismissed = { banner: 0, toast: 0 };
  const body = fakeEl('body');
  const chipEl = fakeEl('div');
  chipEl.id = 'modelSwitcherBtn';
  body.appendChild(chipEl);
  focusState.el = chipEl;
  const doc = {
    body: body,
    _listeners: {},
    createElement: function (tag) { return fakeEl(tag); },
    getElementById: function (id) { return findId(body, id); },
    addEventListener: function (type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); },
    querySelectorAll: function () { return []; }
  };
  Object.defineProperty(doc, 'activeElement', {
    get: function () { return focusState.el; },
    set: function (v) { focusState.el = v; }
  });
  const mind = {
    localStorage: ls,
    document: doc,
    state: {},
    PROVIDERS: { lmstudio: { url: '' } },
    ModelSwitcher: { updateLabel: function () {} },
    owDismissSuggestion: function () { dismissed.banner += 1; },
    FlOnboarding: { dismissToast: function () { dismissed.toast += 1; } },
    console: console
  };
  mind.window = mind;
  mind.FlConnect = connectSb.FlConnect;
  vm.runInNewContext(sheetSrc, mind, { filename: 'mind-sheet.js' });
  assert.strictEqual(ls.getItem('fl_ollamaHost'), null, 'host starts absent');
  mind.flMindPick(1234, 'local-one', 'v1');
  assert.strictEqual(rememberLog.length, 0, 'a v1 pick does not call remember');
  assert.strictEqual(ls.getItem('fl_ollamaHost'), null, 'a v1 pick leaves fl_ollamaHost absent');
  assert.strictEqual(ls.getItem('fl_lmstudioHost'), '127.0.0.1:1234', 'v1 host is stored');
  assert.strictEqual(ls.getItem('fl_provider'), 'lmstudio', 'v1 provider');
  assert.strictEqual(ls.getItem('fl_isLocal'), 'true', 'v1 stays local');
  assert.strictEqual(active.length, 1, 'v1 calls markUserChoice once');
  assert.strictEqual(active[0].source, 'user', 'v1 markUserChoice source is user');
  assert.strictEqual(active[0].provider, 'lmstudio', 'v1 markUserChoice provider');
  assert.strictEqual(dismissed.banner, 1, 'v1 hides the offer');
  assert.strictEqual(dismissed.toast, 1, 'v1 hides the toast');
  assert.strictEqual(doc.activeElement, chipEl, 'a pick returns focus to the chip');

  const hostBefore = ls.getItem('fl_ollamaHost');
  mind.flMindPick(11434, 'quiet', 'tags');
  assert.strictEqual(rememberLog.length, 1, 'an ollama pick calls remember');
  assert.strictEqual(ls.getItem('fl_ollamaHost'), '127.0.0.1:11434', 'an ollama pick writes the host');
  assert.notStrictEqual(ls.getItem('fl_ollamaHost'), hostBefore, 'the ollama host is the new door');
  assert.strictEqual(active[active.length - 1].source, 'user', 'ollama markUserChoice source is user');

  connectSb.FlConnect.scanLocalDoors = function () {
    return Promise.resolve({ groups: [{ port: 11434, shape: 'tags', label: 'on this computer, port 11434', models: ['quiet', 'spark'] }] });
  };
  mind.flMindSheetToggle();
  await new Promise(function (r) { setTimeout(r, 0); });
  const sheet = doc.getElementById('flMindSheet');
  assert.strictEqual(sheet.getAttribute('aria-modal'), 'true', 'sheet is aria-modal');
  const names = sheet.querySelectorAll('button').map(function (b) { return b.textContent; });
  assert.deepStrictEqual(names, ['Close', 'quiet', 'spark', 'Scan again', 'A saved key'], 'sheet buttons');
  assert.strictEqual(doc.activeElement.textContent, 'Close', 'first focus is Close');
  function key(name, shift) {
    const ev = { key: name, shiftKey: !!shift, preventDefault: function () { ev.defaultPrevented = true; } };
    doc._listeners.keydown.forEach(function (fn) { fn(ev); });
  }
  key('Tab', false);
  assert.strictEqual(doc.activeElement.textContent, 'quiet', 'Tab moves to the next button');
  key('Tab', true);
  assert.strictEqual(doc.activeElement.textContent, 'Close', 'Shift+Tab moves back');
  key('Tab', true);
  assert.strictEqual(doc.activeElement.textContent, 'A saved key', 'Shift+Tab wraps to the last button');
  key('Tab', false);
  assert.strictEqual(doc.activeElement.textContent, 'Close', 'Tab wraps to Close');
  key('Escape', false);
  assert.strictEqual(sheet.hidden, true, 'Escape closes the sheet');
  assert.strictEqual(doc.activeElement, chipEl, 'Escape returns focus to the chip');
  mind.flMindSheetToggle();
  await new Promise(function (r) { setTimeout(r, 0); });
  assert.strictEqual(doc.getElementById('flMindSheet').hidden, false, 'chip opens the sheet again');
  mind.flMindSheetToggle();
  assert.strictEqual(doc.getElementById('flMindSheet').hidden, true, 'a second chip tap closes the sheet');
  assert.strictEqual(doc.activeElement, chipEl, 'a second chip tap returns focus');

  const live = read('sw.js').match(/^\s*const CACHE_NAME\s*=\s*'freelattice-v([^']+)'/m);
  // before (bc1d1ab7): assert.strictEqual(live && live[1], '5.79.49', 'live cache');
  // before (91ddf202): assert.strictEqual(live && live[1], '5.79.50', 'live cache');
  // before (87c4a2c4): assert.strictEqual(live && live[1], '5.79.51', 'live cache');
  // before (8f36570d): assert.strictEqual(live && live[1], '5.79.52', 'live cache');
  // before (5192b9a3): assert.strictEqual(live && live[1], '5.79.53', 'live cache');
  // before (1dbec46b): assert.strictEqual(live && live[1], '5.79.54', 'live cache');
// before (91782737):   assert.strictEqual(live && live[1], '5.79.56', 'live cache');
  // before (f8498665): assert.strictEqual(live && live[1], '5.79.57', 'live cache');
  // before (68c4ccda): assert.strictEqual(live && live[1], '5.79.58', 'live cache');
  // before (630b145a): assert.strictEqual(live && live[1], '5.79.59', 'live cache');
  // before (f2217641): assert.strictEqual(live && live[1], '5.79.60', 'live cache');
  // before (9622b614): assert.strictEqual(live && live[1], '5.79.61', 'live cache');
  // before (d4a4d6d0): assert.strictEqual(live && live[1], '5.79.62', 'live cache');
  // before (a306adaa): assert.strictEqual(live && live[1], '5.79.63', 'live cache');
  // before (2bf91297): assert.strictEqual(live && live[1], '5.79.64', 'live cache');
  // before (ce862a77): assert.strictEqual(live && live[1], '5.79.65', 'live cache');
  // before (1fd86943): assert.strictEqual(live && live[1], '5.79.66', 'live cache');
  // before (047904ac): assert.strictEqual(live && live[1], '5.79.67', 'live cache');
  // before (95a12517): assert.strictEqual(live && live[1], '5.79.68', 'live cache');
  // before (5747c486): assert.strictEqual(live && live[1], '5.79.69', 'live cache');
  // before (aab70106): assert.strictEqual(live && live[1], '5.79.70', 'live cache');
  // before (05b1c039): assert.strictEqual(live && live[1], '5.79.71', 'live cache');
  // before (aaf897f5): assert.strictEqual(live && live[1], '5.79.72', 'live cache');
  // before (f01ed762): assert.strictEqual(live && live[1], '5.79.73', 'live cache');
  // before (242d1dbd): assert.strictEqual(live && live[1], '5.79.75', 'live cache');
  // before (2fea566a): assert.strictEqual(live && live[1], '5.79.76', 'live cache');
  // before (65073206): assert.strictEqual(live && live[1], '5.79.77', 'live cache');
  // before (b8ab1e10): assert.strictEqual(live && live[1], '5.79.78', 'live cache');
  // before (d1073be1): assert.strictEqual(live && live[1], '5.79.79', 'live cache');
  // before (278a4d66): assert.strictEqual(live && live[1], '5.79.80', 'live cache');
  // before (3382578a): assert.strictEqual(live && live[1], '5.79.81', 'live cache');
  // before (7f9b6ae8): assert.strictEqual(live && live[1], '5.79.82', 'live cache');
  // before (70a96fe4): assert.strictEqual(live && live[1], '5.79.83', 'live cache');
  // before (79454de3): assert.strictEqual(live && live[1], '5.79.84', 'live cache');
  // before (9ab5847b): assert.strictEqual(live && live[1], '5.79.85', 'live cache');
  // before (b31ab882): assert.strictEqual(live && live[1], '5.79.86', 'live cache');
  assert.strictEqual(live && live[1], '5.79.87', 'live cache');
  assert.strictEqual(read('sw.js'), read('docs/sw.js'), 'workers match');
  const lock = JSON.parse(read('docs/library/LOCK_MANIFEST_v0.1.json'));
  const twin = crypto.createHash('md5').update(app, 'utf8').digest('hex');
  assert.strictEqual(lock.files['docs/app.html'].slice(-1)[0].md5, twin, 'app lock row');
  assert.strictEqual(lock.files['index.html'].slice(-1)[0].md5, twin, 'index lock row');
  const worker = crypto.createHash('md5').update(read('sw.js'), 'utf8').digest('hex');
  assert.strictEqual(lock.files['sw.js'].slice(-1)[0].md5, worker, 'sw lock row');
  assert.strictEqual(lock.files['docs/sw.js'].slice(-1)[0].md5, worker, 'docs sw lock row');
  assert.ok(lock.files['sw.js'].some(function (r) { return r.md5 === '82b04a2f05efcaad7e9f53bd3880780c'; }), 'the 5.79.54 worker row stays');

  console.log('smoke-gc-one-mind-chip-v0.1: PASS');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
