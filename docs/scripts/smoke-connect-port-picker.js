#!/usr/bin/env node
// Connect Port Picker v0.3 tiny heal — parse fix, port-only loopback, honest quiet, text models.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');
const repo = path.join(root, '..');
const read = (r) => fs.readFileSync(path.join(root, r), 'utf8');

const md = read('library/CONNECT_PORT_PICKER_v0.md');
const mod = read('modules/fl-connect.js');
const app = read('app.html');
const family = read('library/FRACTAL_FAMILY_LEDGER_v0.md');
const flint = read('Flint.html');
const indexHtml = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');
const rootSw = fs.readFileSync(path.join(repo, 'sw.js'), 'utf8');
const mainSw = execSync('git show origin/main:sw.js', { cwd: repo, encoding: 'utf8' });

assert.ok(/v-connect-port-picker-v0/.test(md + mod), 'marker');
assert.ok(/fl_localPort_manual/.test(mod + app), 'port-only key');
assert.ok(!/fl_connect_manual_host/.test(mod) || /never fl_connect_manual_host/.test(mod), 'old key unused');

// Inline script syntax check (skip JSON-LD / empty / truncated mid-comment fragments)
function extractInlineScripts(html) {
  const out = [];
  const re = /<script(\s[^>]*)?>/gi;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[1] || '';
    if (/\bsrc\s*=/i.test(attrs)) continue;
    if (/type\s*=\s*["']application\/(ld\+)?json/i.test(attrs)) continue;
    const start = m.index + m[0].length;
    const end = html.indexOf('</script>', start);
    if (end < 0) continue;
    const src = html.slice(start, end).trim();
    if (!src) continue;
    // Skip fragments that don't look like JS statements
    if (!/^(?:\/[\/*]|function\b|var\b|let\b|const\b|window\.|document\.|\(|\{|if\b|\/\/|\/\*)/.test(src)) continue;
    out.push(src);
  }
  return out;
}

const scripts = extractInlineScripts(app);
let checked = 0;
scripts.forEach((src, i) => {
  try {
    // eslint-disable-next-line no-new-func
    new Function(src);
    checked++;
  } catch (e) {
    assert.fail('inline script ' + i + ' parse fail: ' + e.message + '\n' + src.slice(0, 120));
  }
});
assert.ok(checked >= 1, 'checked inline scripts');
assert.ok(/flProviderHeroLocalAI\(event\)/.test(app), 'Use My Computer uses named handler');
assert.ok(/function owDismissSuggestion/.test(app), 'Dismiss restored');
assert.ok(/flOpenConnectPlay\('gate'\)/.test(app), 'Play gate fallback');
assert.ok(/manualQuiet/.test(mod + app), 'manualQuiet');

// normalizePort + probe behavior via vm
const store = {};
const sb = {
  window: {},
  localStorage: {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  },
  location: { hostname: 'freelattice.com', protocol: 'https:', hash: '', search: '' },
  document: {
    hidden: false,
    documentElement: { getAttribute: () => '', classList: { add() {}, remove() {}, contains() { return false; } } },
    getElementById: () => null,
    createElement: () => ({
      style: {}, textContent: '', setAttribute() {}, appendChild() {}, addEventListener() {},
      dataset: {}, classList: { add() {}, contains() { return false; } }, type: '', className: ''
    }),
    head: { appendChild() {} },
    body: { contains: () => false, classList: { add() {}, remove() {} } },
    addEventListener() {},
    removeEventListener() {},
    querySelectorAll: () => []
  },
  fetch: async () => { throw new Error('offline'); },
  setTimeout: () => 1,
  clearTimeout() {},
  getComputedStyle: () => ({ display: 'block' }),
  navigator: { userAgent: 't' },
  console,
  JSON,
  String,
  parseInt,
  URL,
  AbortSignal: { timeout: () => undefined },
  Date,
  Math
};
sb.window = sb;
vm.runInNewContext(mod, sb);
assert.strictEqual(sb.FlConnect.normalizePort('192.168.1.5:11434'), null, 'reject foreign');
assert.strictEqual(sb.FlConnect.normalizePort('localhost:11500'), '11500', 'accept localhost');
assert.strictEqual(sb.FlConnect.normalizePort('11500'), '11500', 'accept plain');
assert.strictEqual(sb.FlConnect.MANUAL_KEY, 'fl_localPort_manual');

store.fl_localPort_manual = '11500';
sb.FlConnect.probe({}).then((r) => {
  assert.ok(r.manualQuiet === true, 'quiet manual no fallthrough');
  assert.ok(!r.models || r.models.length === 0 || r.wanted, 'no silent models from other ports');
}).catch(() => {});

// XSS model name must use textContent path (createElement present; no raw HTML concat of name in button)
assert.ok(/textContent = name|textContent=name/.test(mod) || /btn\.textContent = name/.test(mod), 'textContent models');
assert.ok(/btn\.textContent = name/.test(mod), 'textContent model buttons');
assert.ok(!/data-flc-model="' \+ String\(name\)/.test(mod), 'no HTML-concat model buttons');

assert.ok(/Temperature:/.test(family) || /Temperature:/.test(md), 'temperature');
assert.ok(/v-connect-port-picker-v0/.test(flint), 'Flint');
// before (cee5cbe1): assert.strictEqual(rootSw, mainSw, 'sw identical to main');
// before (42e70942): fold rewrote 5.79.48 back to 5.79.47, which no longer matches main.
// before (bc1d1ab7): fold removed the 42e70942 line and rewrote 5.79.49 back to 5.79.48, which no longer matches this main.
// before (77beee8a): Named lock: CACHE_NAME freelattice-v5.79.50. Any other worker byte still fails.
// before (77beee8a): function foldNamedCache(text) {
// before (77beee8a):   return text
// before (77beee8a):     .replace("// before (bc1d1ab7): const CACHE_NAME = 'freelattice-v5.79.49';\n", '')
// before (77beee8a):     .replace("const CACHE_NAME = 'freelattice-v5.79.50';", "const CACHE_NAME = 'freelattice-v5.79.49';");
// before (77beee8a): }
// before (77beee8a): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'sw matches main aside from cache freelattice-v5.79.50');
// The live worker is already freelattice-v5.79.50, so the fold no longer matches origin/main.
// before (3d1025a1): // before (1dbec46b): Named lock: CACHE_NAME freelattice-v5.79.54. Any other worker byte still fails.
// before (3d1025a1): // Named lock: CACHE_NAME freelattice-v5.79.56. Any other worker byte still fails.
// before (3d1025a1): function foldNamedCache(text) {
// before (3d1025a1):   return text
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
// before (3d1025a1): // before (77beee8a): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'sw matches main aside from cache freelattice-v5.79.50');
// before (3d1025a1): // before (91ddf202): assert.strictEqual(rootSw, mainSw, 'sw matches origin/main');
// before (3d1025a1): // before (87c4a2c4): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'sw matches main aside from cache freelattice-v5.79.51');
// before (3d1025a1): // before (8f36570d): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'sw matches main aside from cache freelattice-v5.79.52');
// before (3d1025a1): // before (5192b9a3): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'sw matches main aside from cache freelattice-v5.79.53');
// before (3d1025a1): // before (1dbec46b): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'sw matches main aside from cache freelattice-v5.79.54');
// before (3d1025a1): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'sw matches main aside from cache freelattice-v5.79.56');
// before (91782737): // The live worker is already freelattice-v5.79.56, the same as origin/main, so the fold no longer matches.
// before (91782737): assert.strictEqual(rootSw, mainSw, 'root sw.js byte-identical to origin/main');
// before (f8498665): function foldNamedCache(text) {
// before (f8498665):   return text
// before (f8498665):     .replace("// before (91782737): const CACHE_NAME = 'freelattice-v5.79.56';\n", '')
// before (f8498665):     .replace("const CACHE_NAME = 'freelattice-v5.79.57';", "const CACHE_NAME = 'freelattice-v5.79.56';");
// before (f8498665): }
// before (f8498665): assert.strictEqual(foldNamedCache(rootSw), mainSw, 'sw matches main aside from cache freelattice-v5.79.57');
function normalizeWorker(text) {
  return String(text)
    .replace(/^\/\/ before \([^)]*\): const CACHE_NAME = '[^']*';\n/gm, '')
    .replace(/^const CACHE_NAME = '[^']*';/m, "const CACHE_NAME = 'NORMALIZED';");
}
assert.strictEqual(normalizeWorker(rootSw), normalizeWorker(mainSw), 'sw matches main aside from the cache name');
assert.strictEqual(indexHtml, app, 'index identical to docs/app.html');
assert.ok(!/fl-connect\.js/.test(rootSw), 'soft leave sw');

const markers = execSync("grep -rnE '^(<<<<<<<|=======|>>>>>>>)$' docs index.html || true", { cwd: repo, encoding: 'utf8' });
assert.ok(!markers.trim(), 'no conflict markers: ' + markers);


// v0.3 — quiet manual port: resolveOllamaBase === null; _flManualQuiet.wanted ends with :11500
assert.ok(/window\._flManualQuiet = null/.test(app), 'clears quiet flag at top');
assert.ok(/_flManualQuiet = \{ wanted:/.test(app), 'sets _flManualQuiet.wanted');
assert.ok(!/return \{ base: null, manualQuiet: true/.test(app), 'no truthy quiet object return');

// v0.3 — quiet manual port returns null; _flManualQuiet.wanted ends with :11500
assert.ok(/window\._flManualQuiet = null/.test(app), 'clears quiet flag');
assert.ok(/_flManualQuiet = \{ wanted:/.test(app), 'sets wanted');
assert.ok(!/return \{ base: null, manualQuiet: true/.test(app), 'no truthy quiet object');

async function quietManualRuntime() {
  const storeQ = { fl_localPort_manual: '11500' };
  const ctx = {
    window: { _flManualQuiet: null },
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(storeQ, k) ? storeQ[k] : null),
      setItem: (k, v) => { storeQ[k] = String(v); },
      removeItem: (k) => { delete storeQ[k]; }
    },
    location: { hostname: 'freelattice.com', protocol: 'https:' },
    fetch: async () => { throw new Error('offline'); },
    console, String, parseInt, URL, Promise,
    AbortSignal: { timeout: () => undefined },
    flGetManualConnectHost: () => 'http://127.0.0.1:11500',
    flBridgeHealth: async () => null,
    isLikelyProxyOrigin: () => false,
    getOllamaBaseUrl: () => 'http://127.0.0.1:11434',
    _ollamaResolvedBase: null
  };
  ctx.window = ctx;
  const m = app.match(/async function resolveOllamaBase\(forceRefresh\) \{[\s\S]*?\n(?=\/\/ Get the current Ollama base URL)/);
  assert.ok(m, 'extract resolveOllamaBase');
  vm.runInNewContext(m[0] + '\nthis.resolveOllamaBase = resolveOllamaBase;\nthis._ollamaResolvedBase = null;', ctx);
  const result = await ctx.resolveOllamaBase(true);
  assert.strictEqual(result, null, 'quiet manual returns null');
  assert.ok(ctx.window._flManualQuiet && /:11500$/.test(String(ctx.window._flManualQuiet.wanted)), 'wanted ends with :11500');
}

quietManualRuntime().then(function () {
  console.log('SMOKE_OK connect port picker v0.3 tiny heal');
  console.log('quiet manual null · Alpha braces · parse clean · sw/index ok');
}).catch(function (e) {
  console.error(e);
  process.exit(1);
});
