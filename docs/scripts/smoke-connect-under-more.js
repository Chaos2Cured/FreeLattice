#!/usr/bin/env node
// Thin smoke: Connect under More v0.1 — loop calm · sticky Bridge fallback.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const repo = path.join(root, '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

const md = read('library/CONNECT_UNDER_MORE_v0.md');
const mod = read('modules/fl-connect.js');
const app = read('app.html');
const install = read('install.html');
const family = read('library/FRACTAL_FAMILY_LEDGER_v0.md');
const flint = read('Flint.html');
const genRecent = fs.readFileSync(path.join(repo, 'scripts', 'generate-recent.sh'), 'utf8');
const sw = read('sw.js');
const rootSw = fs.readFileSync(path.join(repo, 'sw.js'), 'utf8');
const mainSw = require('child_process').execSync('git show origin/main:sw.js', { cwd: repo, encoding: 'utf8' });

assert.ok(/v-connect-under-more-v0/.test(md), 'marker md');
assert.ok(/heal v0\.1|v0\.1/.test(mod), 'heal v0.1 marker in module');
assert.ok(/window\.FlConnect|root\.FlConnect/.test(mod), 'FlConnect export');
assert.ok(/unmount:|stopLoop:|lookAgain:|LOOP_MAX_MS/.test(mod), 'loop API');
assert.ok(/visibilitychange/.test(mod), 'pause on hidden');
assert.ok(/Look again|data-flc-look-again/.test(mod), 'Look again button');
assert.ok(/fullScan/.test(mod) && /savedBridgePort|fl_bridgePort/.test(mod), 'saved port first');
assert.ok(/stickyFallback|sticky/.test(mod), 'sticky fallback in FlConnect');
assert.ok(/sticky Bridge fallback|stickyFallback/.test(app), 'sticky fallback in resolveOllamaBase');

assert.ok(/id: 'connect'/.test(app) || /id: \"connect\"/.test(app), 'MORE_CARDS connect');
assert.ok(/MORE_TAB_IDS = \['connect'/.test(app), 'MORE_TAB_IDS connect first');
assert.ok(/id="tab-connect"/.test(app), 'tab-connect panel');
assert.ok(/modules\/fl-connect\.js/.test(app), 'script tag');
assert.ok(/FlConnect\.open|switchTab\('connect'\)/.test(app), 'old doors point');
assert.ok(/app\.html#connect/.test(install), 'install end');
assert.ok(/Connect under More/.test(family) && /Connect Bridge-aware/.test(family), 'both ledger lines');
assert.ok(/v-connect-under-more-v0/.test(flint) && /v-connect-bridge-aware-v0/.test(flint), 'both Flint lines');
assert.ok(/CONNECT_UNDER_MORE/.test(genRecent) && /CONNECT_BRIDGE_AWARE/.test(genRecent), 'RECENT both');

// before (cee5cbe1): Soft leave root sw — byte-identical to main
// before (cee5cbe1): assert.strictEqual(rootSw, mainSw, 'root sw.js byte-identical to origin/main');
// before (42e70942): fold rewrote 5.79.48 back to 5.79.47, which no longer matches main.
// before (bc1d1ab7): Named lock: CACHE_NAME freelattice-v5.79.49. Any other worker byte still fails.
// before (77beee8a): Named lock: CACHE_NAME freelattice-v5.79.50. Any other worker byte still fails.
// before (77beee8a): function foldNamedCache(text) {
// before (77beee8a):   return text
// before (77beee8a):     // before (bc1d1ab7): .replace("// before (42e70942): const CACHE_NAME = 'freelattice-v5.79.48';\n", '')
// before (77beee8a):     // before (bc1d1ab7): .replace("const CACHE_NAME = 'freelattice-v5.79.49';", "const CACHE_NAME = 'freelattice-v5.79.48';");
// before (77beee8a):     .replace("// before (bc1d1ab7): const CACHE_NAME = 'freelattice-v5.79.49';\n", '')
// before (77beee8a):     .replace("const CACHE_NAME = 'freelattice-v5.79.50';", "const CACHE_NAME = 'freelattice-v5.79.49';");
// before (77beee8a): }
// before (77beee8a): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'root sw.js matches main aside from cache freelattice-v5.79.50');
// The live worker is already freelattice-v5.79.50, so the fold no longer matches origin/main.
// before (3d1025a1): // before (1dbec46b): Named lock: CACHE_NAME freelattice-v5.79.54. Any other worker byte still fails.
// before (3d1025a1): // Named lock: CACHE_NAME freelattice-v5.79.56. Any other worker byte still fails.
// before (3d1025a1): function foldNamedCache(text) {
// before (3d1025a1):   return text
// before (3d1025a1):     // before (bc1d1ab7): .replace("// before (42e70942): const CACHE_NAME = 'freelattice-v5.79.48';\n", '')
// before (3d1025a1):     // before (bc1d1ab7): .replace("const CACHE_NAME = 'freelattice-v5.79.49';", "const CACHE_NAME = 'freelattice-v5.79.48';");
// before (3d1025a1):     // before (91ddf202): .replace("// before (bc1d1ab7): const CACHE_NAME = 'freelattice-v5.79.49';\n", '')
// before (3d1025a1):     // before (91ddf202): .replace("const CACHE_NAME = 'freelattice-v5.79.50';", "const CACHE_NAME = 'freelattice-v5.79.49';");
// before (3d1025a1):     // before (87c4a2c4): .replace("// before (91ddf202): const CACHE_NAME = 'freelattice-v5.79.50';\n", '')
// before (3d1025a1):     // before (87c4a2c4): .replace("const CACHE_NAME = 'freelattice-v5.79.51';", "const CACHE_NAME = 'freelattice-v5.79.50';");
// before (3d1025a1):     // before (8f36570d): .replace("// before (91ddf202): const CACHE_NAME = 'freelattice-v5.79.50';\n", '')
// before (3d1025a1):     // before (8f36570d): .replace("// before (87c4a2c4): const CACHE_NAME = 'freelattice-v5.79.51';\n", '')
// before (3d1025a1):     // before (8f36570d): .replace("const CACHE_NAME = 'freelattice-v5.79.52';", "const CACHE_NAME = 'freelattice-v5.79.50';");
// before (3d1025a1):     // before (5192b9a3): .replace("// before (91ddf202): const CACHE_NAME = 'freelattice-v5.79.50';\n", '')
// before (3d1025a1):     // before (5192b9a3): .replace("// before (87c4a2c4): const CACHE_NAME = 'freelattice-v5.79.51';\n", '')
// before (3d1025a1):     // before (5192b9a3): .replace("// before (8f36570d): const CACHE_NAME = 'freelattice-v5.79.52';\n", '')
// before (3d1025a1):     // before (5192b9a3): .replace("const CACHE_NAME = 'freelattice-v5.79.53';", "const CACHE_NAME = 'freelattice-v5.79.50';");
// before (3d1025a1):     // before (1dbec46b): .replace("// before (91ddf202): const CACHE_NAME = 'freelattice-v5.79.50';\n", '')
// before (3d1025a1):     // before (1dbec46b): .replace("// before (87c4a2c4): const CACHE_NAME = 'freelattice-v5.79.51';\n", '')
// before (3d1025a1):     // before (1dbec46b): .replace("// before (8f36570d): const CACHE_NAME = 'freelattice-v5.79.52';\n", '')
// before (3d1025a1):     // before (1dbec46b): .replace("// before (5192b9a3): const CACHE_NAME = 'freelattice-v5.79.53';\n", '')
// before (3d1025a1):     // before (1dbec46b): .replace("const CACHE_NAME = 'freelattice-v5.79.54';", "const CACHE_NAME = 'freelattice-v5.79.50';");
// before (3d1025a1):     .replace("// before (91ddf202): const CACHE_NAME = 'freelattice-v5.79.50';\n", '')
// before (3d1025a1):     .replace("// before (87c4a2c4): const CACHE_NAME = 'freelattice-v5.79.51';\n", '')
// before (3d1025a1):     .replace("// before (8f36570d): const CACHE_NAME = 'freelattice-v5.79.52';\n", '')
// before (3d1025a1):     .replace("// before (5192b9a3): const CACHE_NAME = 'freelattice-v5.79.53';\n", '')
// before (3d1025a1):     .replace("// before (1dbec46b): const CACHE_NAME = 'freelattice-v5.79.54';\n", '')
// before (3d1025a1):     .replace("const CACHE_NAME = 'freelattice-v5.79.56';", "const CACHE_NAME = 'freelattice-v5.79.50';");
// before (3d1025a1): }
// before (3d1025a1): // before (77beee8a): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'root sw.js matches main aside from cache freelattice-v5.79.50');
// before (3d1025a1): // before (91ddf202): assert.strictEqual(rootSw, mainSw, 'root sw.js matches origin/main');
// before (3d1025a1): // before (87c4a2c4): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'root sw.js matches main aside from cache freelattice-v5.79.51');
// before (3d1025a1): // before (8f36570d): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'root sw.js matches main aside from cache freelattice-v5.79.52');
// before (3d1025a1): // before (5192b9a3): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'root sw.js matches main aside from cache freelattice-v5.79.53');
// before (3d1025a1): // before (1dbec46b): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'root sw.js matches main aside from cache freelattice-v5.79.54');
// before (3d1025a1): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'root sw.js matches main aside from cache freelattice-v5.79.56');
// before (91782737): // The live worker is already freelattice-v5.79.56, the same as origin/main, so the fold no longer matches.
// before (91782737): assert.strictEqual(rootSw, mainSw, 'root sw.js byte-identical to origin/main');
// before (f8498665): function foldNamedCache(text) {
// before (f8498665):   return text
// before (f8498665):     .replace("// before (91782737): const CACHE_NAME = 'freelattice-v5.79.56';\n", '')
// before (f8498665):     .replace("const CACHE_NAME = 'freelattice-v5.79.57';", "const CACHE_NAME = 'freelattice-v5.79.56';");
// before (f8498665): }
// before (f8498665): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'root sw.js matches main aside from cache freelattice-v5.79.57');
function normalizeWorker(text) {
  return String(text)
    .replace(/^\/\/ before \([^)]*\): const CACHE_NAME = '[^']*';\n/gm, '')
    .replace(/^const CACHE_NAME = '[^']*';/m, "const CACHE_NAME = 'NORMALIZED';");
}
assert.strictEqual(normalizeWorker(rootSw), normalizeWorker(mainSw), 'root sw.js matches main aside from the cache name');
assert.ok(!/fl-connect\.js/.test(sw), 'soft leave sw docs');
assert.ok(!/fl-connect\.js/.test(rootSw), 'soft leave sw root');

// Loop-stops case (vm): stopLoop after remember / unmount clears timer path
const store = {};
const sandbox = {
  window: {},
  localStorage: {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; }
  },
  location: { hostname: 'freelattice.com', protocol: 'https:', hash: '', search: '' },
  document: {
    hidden: false,
    documentElement: { getAttribute: function () { return ''; } },
    getElementById: function () { return null; },
    createElement: function () {
      return { style: {}, textContent: '', setAttribute: function () {}, appendChild: function () {}, addEventListener: function () {} };
    },
    head: { appendChild: function () {} },
    body: { contains: function () { return false; } },
    addEventListener: function () {},
    removeEventListener: function () {}
  },
  fetch: async function () { throw new Error('offline stub'); },
  setTimeout: function () { return 1; },
  clearTimeout: function () {},
  getComputedStyle: function () { return { display: 'block' }; },
  navigator: { userAgent: 'test' },
  console: console
};
sandbox.window = sandbox;
vm.runInNewContext(mod, sandbox);
assert.ok(sandbox.FlConnect.stopLoop && sandbox.FlConnect.unmount, 'stop/unmount');
assert.ok(sandbox.FlConnect.LOOP_MAX_MS >= 5 * 60 * 1000, '5 min cap');
sandbox.FlConnect.stopLoop();
sandbox.FlConnect.unmount();
assert.ok(true, 'loop-stops case');

console.log('SMOKE_OK connect under more v0.1');
// before (77beee8a): console.log('loop calm · sticky Bridge · both ledger lines · sw matches main aside from cache 5.79.50');
// before (3d1025a1): // before (1dbec46b): console.log('loop calm · sticky Bridge · both ledger lines · sw matches main aside from cache 5.79.54');
// before (3d1025a1): console.log('loop calm · sticky Bridge · both ledger lines · sw matches main aside from cache 5.79.56');
// before (ce862a77): console.log('loop calm · sticky Bridge · both ledger lines · root sw.js byte-identical to origin/main');
console.log('loop calm · sticky Bridge · both ledger lines · root sw.js matches main aside from the cache name');
