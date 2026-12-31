#!/usr/bin/env node
// File-only smoke: Desktop catch-up v0.1.
// The shell lists minds already on this computer. The browser keeps fetch.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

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

const note = read('docs/notes/desktop-gap-2026-11-27.md');
assert.ok(note.indexOf('desktop/main.js') !== -1 && note.indexOf('LIVE_URL') !== -1, 'gap note cites the live address');
assert.ok(note.indexOf('startLocalServer') !== -1, 'gap note cites the offline server');
assert.ok(note.indexOf('DESKTOP_PACKS_WIN_LINUX_v0.1.md') !== -1, 'gap note cites the pack page');
assert.ok(note.indexOf('/library/DESKTOP_PACKS_WIN_LINUX_v0.1.md') !== -1, 'gap note names the live library path');
assert.ok(note.indexOf('\u2014') === -1, 'gap note has no em dash');

const pack = read('desktop/build-and-release.sh');
assert.ok(pack.indexOf('committed_cp docs/app.html app/app.html') !== -1, 'pack script still copies the site app');
assert.ok(pack.indexOf('committed_cp docs/sw.js app/sw.js') !== -1, 'pack script still copies the site worker');
assert.ok(pack.indexOf('git -C .. ls-files -- "docs/$d"') !== -1, 'pack script still copies tracked docs files');

const pkg = JSON.parse(read('desktop/package.json'));
assert.strictEqual(pkg.version, '5.8.3', 'desktop pack version stays');
assert.ok(pkg.build.files.indexOf('local-scan.js') !== -1, 'the packed app includes the scan');
assert.strictEqual(pkg.build.publish, null, 'publish settings stay');

const main = read('desktop/main.js');
const preload = read('desktop/preload.js');
assert.ok(main.indexOf("const localScan = require('./local-scan');") !== -1, 'main loads the local scan');
assert.ok(main.indexOf("ipcMain.handle('scan-local-doors'") !== -1, 'main exposes the scan');
const handler = between(main, "ipcMain.handle('scan-local-doors'", 'ipcMain.handle(');
assert.ok(handler.indexOf('localScan.scanLocalDoors({ timeoutMs: 700 })') !== -1, 'the handler uses the fixed door list');
assert.ok(handler.indexOf('event') === -1, 'the handler does not read a host from the page');
assert.ok(preload.indexOf("scanLocalDoors: () => ipcRenderer.invoke('scan-local-doors')") !== -1, 'preload offers the scan');
assert.ok(preload.indexOf('getOllamaStatus:') !== -1, 'the yes/no check stays');

const doors = between(main, 'const OLLAMA_DOORS = {', 'function ollamaDoorOpen');
const mainDoors = between(execFileSync('git', ['show', 'origin/main:desktop/main.js'], { cwd: repo, encoding: 'utf8' }), 'const OLLAMA_DOORS = {', 'function ollamaDoorOpen');
assert.strictEqual(doors, mainDoors, 'the proxy door table stays');
assert.ok(main.indexOf('function checkOllama()') !== -1, 'the yes/no probe stays');

const scanSrc = read('desktop/local-scan.js');
assert.ok(scanSrc.indexOf('/api/pull') === -1, 'the scan does not pull');
assert.ok(scanSrc.indexOf('latticeImportToOllama') === -1 && scanSrc.indexOf('latticeSwarmStart') === -1, 'the scan does not import or swarm');
assert.ok(scanSrc.indexOf('removeItem') === -1 && scanSrc.indexOf('fl_clay') === -1 && scanSrc.indexOf('fl_apiKey') === -1, 'the scan clears nothing');

const localScan = require(path.join(repo, 'desktop/local-scan.js'));
const ports = localScan.defaultLocalDoors().map(function (d) { return d.port + ':' + d.shape; });
assert.deepStrictEqual(ports.slice(0, 2), ['11434:tags', '11435:bridge']);
assert.ok(ports.indexOf('11445:bridge') !== -1, 'last bridge port');
['1234:v1', '8080:v1', '8000:v1', '5001:v1', '5000:v1', '1337:v1', '4891:v1'].forEach(function (row) {
  assert.ok(ports.indexOf(row) !== -1, 'door ' + row);
});

function routes(map) {
  return async function (url) {
    const hit = map[String(url)];
    if (!hit) throw new Error('down');
    return { ok: true, status: 200, json: async function () { return hit; } };
  };
}

(async function () {
  const seen = [];
  const empty = await localScan.scanLocalDoors({
    timeoutMs: 30,
    fetch: async function (url) { seen.push(String(url)); throw new Error('down'); }
  });
  assert.deepStrictEqual(empty.groups, [], 'a quiet computer lists nothing');
  const urls = seen.join('\n');
  assert.ok(urls.indexOf('http://127.0.0.1:11434/api/tags') !== -1, 'asks 11434 for tags');
  assert.ok(urls.indexOf('http://127.0.0.1:11435/bridge/health') !== -1, 'asks bridge health');
  assert.ok(urls.indexOf('http://127.0.0.1:11445/bridge/health') !== -1, 'asks the last bridge port');
  for (const port of [1234, 8080, 8000, 5001, 5000, 1337, 4891]) {
    assert.ok(urls.indexOf('http://127.0.0.1:' + port + '/v1/models') !== -1, 'asks port ' + port);
  }
  assert.ok(urls.indexOf('/api/pull') === -1, 'scan never pulls');
  assert.ok(!/https?:\/\/(?!127\.0\.0\.1)/.test(urls), 'scan stays on this computer');

  const listed = await localScan.scanLocalDoors({
    timeoutMs: 30,
    doors: [
      { port: 11434, shape: 'tags' },
      { port: 11436, shape: 'bridge' },
      { port: 1234, shape: 'v1' },
      { port: 8080, shape: 'v1' },
      { port: 9, shape: 'tags', host: '8.8.8.8' }
    ],
    fetch: routes({
      'http://127.0.0.1:11434/api/tags': { models: [{ name: 'quiet' }, { name: 'quiet' }, { name: 'spark' }] },
      'http://127.0.0.1:11436/bridge/health': { bridge: true },
      'http://127.0.0.1:11436/api/tags': { models: [{ name: 'bridge-mind' }] },
      'http://127.0.0.1:1234/v1/models': { data: [{ id: 'local-one' }] }
    })
  });
  assert.strictEqual(listed.groups.length, 3, 'three doors answered');
  assert.strictEqual(listed.groups[0].label, 'on this computer, port 11434');
  assert.deepStrictEqual(listed.groups[0].models, ['quiet', 'spark']);
  assert.deepStrictEqual(listed.groups[1].models, ['bridge-mind']);
  assert.deepStrictEqual(listed.groups[2].models, ['local-one']);
  assert.ok(!listed.groups.some(function (g) { return g.port === 9 || g.port === 8080; }), 'a public host and a closed door stay off the list');

  const connect = read('docs/modules/fl-connect.js');
  assert.ok(connect.indexOf('electronAPI.scanLocalDoors') !== -1, 'FlConnect prefers the shell scan');
  assert.ok(connect.indexOf('/api/pull') === -1, 'FlConnect still has no pull');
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
    fetch: async function () { throw new Error('browser fetch'); }
  };
  let shellCalls = 0;
  sb.electronAPI = {
    scanLocalDoors: async function () {
      shellCalls++;
      return { groups: [{ port: 1234, shape: 'v1', label: 'on this computer, port 1234', models: ['local-one'], blocked: false }] };
    }
  };
  sb.window = sb;
  vm.runInNewContext(connect, sb, { filename: 'fl-connect.js' });
  const via = await sb.FlConnect.scanLocalDoors({ timeoutMs: 30 });
  assert.strictEqual(shellCalls, 1, 'the shell was asked');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(via.groups[0].models)), ['local-one']);

  shellCalls = 0;
  const fetched = [];
  const direct = await sb.FlConnect.scanLocalDoors({
    timeoutMs: 30,
    doors: [{ port: 11434, shape: 'tags' }],
    fetch: async function (url) {
      fetched.push(String(url));
      return { ok: true, status: 200, type: 'basic', json: async function () { return { models: [{ name: 'quiet' }] }; } };
    }
  });
  assert.strictEqual(shellCalls, 0, 'a caller fetch does not ask the shell');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(direct.groups[0].models)), ['quiet']);
  assert.ok(fetched[0].indexOf('127.0.0.1:11434/api/tags') !== -1, 'browser path still asks this computer');

  let fell = 0;
  sb.fetch = async function () { fell++; throw new Error('down'); };
  sb.electronAPI.scanLocalDoors = async function () { throw new Error('shell down'); };
  const fellBack = await sb.FlConnect.scanLocalDoors({ timeoutMs: 30 });
  assert.ok(fell > 0, 'a broken shell still lets the browser ask');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(fellBack.groups)), [], 'a quiet fallthrough lists nothing');

  fell = 0;
  sb.electronAPI.scanLocalDoors = async function () { return { groups: [] }; };
  const quietShell = await sb.FlConnect.scanLocalDoors({ timeoutMs: 30 });
  assert.strictEqual(fell, 0, 'an empty shell answer is kept');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(quietShell.groups)), []);

  const live = read('sw.js').match(/^\s*const CACHE_NAME\s*=\s*'freelattice-v([^']+)'/m);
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
  const worker = crypto.createHash('md5').update(read('sw.js'), 'utf8').digest('hex');
  assert.strictEqual(lock.files['sw.js'].slice(-1)[0].md5, worker, 'sw lock row');
  assert.strictEqual(lock.files['docs/sw.js'].slice(-1)[0].md5, worker, 'docs sw lock row');
  // before (91ddf202): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-gc-desktop-catch-up-v0.1', 'worker since');
  // before (87c4a2c4): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-settings-v2-defaults-on-v0.1', 'worker since');
  // before (8f36570d): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-settings-v2-reach-v0.1', 'worker since');
  // before (5192b9a3): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-settings-v2-hypha-softs-v0.1', 'worker since');
  // before (1dbec46b): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-settings-v2-hypha-before-v0.1', 'worker since');
  // before (91782737): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-settings-v2-notebook-off-v0.1', 'worker since');
  // before (f8498665): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-mind-rest-split-v0.1', 'worker since');
  // before (68c4ccda): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-model-picker-everywhere-v0.1', 'worker since');
  // before (630b145a): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-names-everywhere-v0.1', 'worker since');
  // before (f2217641): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-connect-yes-no-bridge-v0.1', 'worker since');
  // before (9622b614): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-abliteration-consent-v0.2', 'worker since');
  // before (d4a4d6d0): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-pairing-honesty-v0.1', 'worker since');
  // before (a306adaa): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-the-ask-v0.1', 'worker since');
  // before (2bf91297): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-consent-seal-v0.1', 'worker since');
  // before (ce862a77): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-chat-door-seen-v0.1', 'worker since');
  // before (1fd86943): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-closing-lines-v0.1', 'worker since');
  // before (047904ac): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-market-v0.1', 'worker since');
  // before (95a12517): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-chat-reply-heal-v0.1', 'worker since');
  // before (5747c486): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'v-chat-polish-v0.1', 'worker since');
  // before (aab70106): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'layer/local-one-tap-connect-v0.1', 'worker since');
  // before (05b1c039): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'layer/pictures-shelf-worth-v0.1', 'worker since');
  // before (aaf897f5): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'layer/calm-failure-card-v0.1', 'worker since');
  // before (f01ed762): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'layer/garden-first-load-v0.1', 'worker since');
  // before (242d1dbd): assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'layer/chat-controls-settings-v0.1', 'worker since');
  assert.strictEqual(lock.files['sw.js'].slice(-1)[0].since, 'layer/chat-one-newest-v0.1', 'worker since');
  assert.ok(lock.files['sw.js'].some(function (r) { return r.md5 === '82b04a2f05efcaad7e9f53bd3880780c'; }), 'the 5.79.54 worker row stays');
  assert.ok(lock.files['sw.js'].some(function (r) { return r.md5 === '5a7b81d2c0845474a3cde222e10f529f'; }), 'the chip worker row stays');
  assert.ok(lock.files['sw.js'].some(function (r) { return r.md5 === '37eeb440175c86e9559662e7a5be9f32'; }), 'the desktop catch-up worker row stays');
  assert.ok(lock.files['sw.js'].some(function (r) { return r.md5 === '07fbf98cde76263454900c2cfe0306fb'; }), 'the defaults-on worker row stays');
  assert.ok(lock.files['sw.js'].some(function (r) { return r.md5 === '4942b5a7ff8c7c12ab275c3494dd5efa'; }), 'the reach worker row stays');
  assert.ok(lock.files['sw.js'].some(function (r) { return r.md5 === '1bffea133984a1e61d8e017d9539b5b3'; }), 'the hypha-softs worker row stays');

  console.log('smoke-gc-desktop-catch-up-v0.1: PASS');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
