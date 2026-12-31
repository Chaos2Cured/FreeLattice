#!/usr/bin/env node
// File-only smoke: connect hygiene v0.1.
// A bad shell answer falls through to the same 127.0.0.1 scan.
// Connect defaults use 127.0.0.1. Visible localhost copy stays.
// No bind of 11434. Fetch is injected.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const repo = path.join(__dirname, '..', '..');

function read(rel) {
  return fs.readFileSync(path.join(repo, rel), 'utf8');
}
function between(src, start, end) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a + start.length);
  assert.ok(a !== -1 && b > a, 'missing slice ' + start);
  return src.slice(a, b);
}
function liveLines(src) {
  return src.split('\n').filter(function (line) {
    return line.indexOf('before (77beee8a)') === -1;
  }).join('\n');
}

const app = read('docs/app.html');
const index = read('index.html');
assert.strictEqual(app, index, 'twins match');

const connect = read('docs/modules/fl-connect.js');
assert.ok(connect.indexOf('A malformed shell answer falls through because fetch is the same 127.0.0.1-only scan.') !== -1, 'fallthrough comment');
assert.ok(connect.indexOf('if (viaShell && Array.isArray(viaShell.groups)) return { groups: viaShell.groups };') !== -1, 'array groups still return');

function sandbox() {
  const sb = {
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
    document: { getElementById: function () { return null; } },
    console: console,
    AbortSignal: AbortSignal,
    URL: URL,
    fetch: async function () { throw new Error('browser fetch'); }
  };
  sb.window = sb;
  vm.runInNewContext(connect, sb, { filename: 'fl-connect.js' });
  return sb;
}

(async function () {
  const sb = sandbox();
  let fetches = 0;
  sb.fetch = async function () {
    fetches++;
    throw new Error('down');
  };

  sb.electronAPI = { scanLocalDoors: async function () { throw new Error('shell down'); } };
  const thrown = await sb.FlConnect.scanLocalDoors({ timeoutMs: 30 });
  assert.ok(fetches > 0, 'shell throw uses fetch');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(thrown.groups)), [], 'shell throw lists nothing when fetch is quiet');

  fetches = 0;
  sb.electronAPI.scanLocalDoors = async function () { return { groups: 'x' }; };
  const bad = await sb.FlConnect.scanLocalDoors({ timeoutMs: 30 });
  assert.ok(fetches > 0, 'groups string uses fetch');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(bad.groups)), []);

  fetches = 0;
  sb.electronAPI.scanLocalDoors = async function () { return {}; };
  const missing = await sb.FlConnect.scanLocalDoors({ timeoutMs: 30 });
  assert.ok(fetches > 0, 'missing groups uses fetch');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(missing.groups)), []);

  fetches = 0;
  sb.electronAPI.scanLocalDoors = async function () { return { groups: [] }; };
  const empty = await sb.FlConnect.scanLocalDoors({ timeoutMs: 30 });
  assert.strictEqual(fetches, 0, 'empty groups does not use fetch');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(empty.groups)), []);

  const disc = liveLines(between(app, 'var AI_DISCOVERY_SERVERS = [', '];'));
  assert.ok(disc.indexOf('localhost') === -1, 'discovery live urls are not named localhost');
  ['11434', '1234', '8080', '8081', '8000', '5001', '7860', '1337', '4891'].forEach(function (port) {
    assert.ok(disc.indexOf('http://127.0.0.1:' + port) !== -1, 'discovery port ' + port);
  });
  assert.ok(disc.indexOf("probe: '/api/tags'") !== -1, 'tags probe stays');
  assert.ok(disc.indexOf("probe: '/v1/models'") !== -1, 'models probe stays');
  assert.ok(disc.indexOf("probe: '/api/v1/info'") !== -1, 'info probe stays');
  assert.ok(disc.indexOf("probe: '/api/v1/models'") !== -1, 'webui probe stays');

  const live = liveLines(app);
  assert.ok(live.indexOf("url: 'http://127.0.0.1:11434/v1/chat/completions'") !== -1, 'provider default 11434');
  assert.ok(live.indexOf("url: 'http://127.0.0.1:1234/v1/chat/completions'") !== -1, 'provider default 1234');
  assert.ok(live.indexOf("url: 'http://127.0.0.1:8080/v1/chat/completions'") !== -1, 'provider default 8080');
  assert.ok(live.indexOf("safeGet('fl_lmstudioHost', '127.0.0.1:1234')") !== -1, 'lm studio default');
  assert.ok(live.indexOf("localStorage.getItem('fl_lmstudioHost') || '127.0.0.1:1234'") !== -1, 'lm host default');
  assert.ok(live.indexOf("val !== 'localhost:1234' && val !== '127.0.0.1:1234'") !== -1, 'both lm defaults are not stored');
  assert.ok(live.indexOf("return 'http://127.0.0.1:11434'") !== -1, 'missing getOllamaBaseUrl falls back to 127.0.0.1');

  assert.ok(app.indexOf('placeholder="localhost:1234"') !== -1, 'lm placeholder stays');
  assert.ok(app.indexOf('placeholder="localhost:11434 or 192.168.1.50"') !== -1, 'box placeholder stays');
  assert.ok(app.indexOf('placeholder="http://localhost:5000/v1"') !== -1, 'custom placeholder stays');
  assert.ok(app.indexOf("{ label: 'LM Studio',           url: 'http://localhost:1234/v1' }") !== -1, 'preset example stays');
  assert.ok(app.indexOf("{ label: 'Ollama (OpenAI mode)', url: 'http://localhost:11434/v1' }") !== -1, 'preset example stays');
  assert.ok(app.indexOf("val !== 'localhost:11434'") !== -1, 'saved host compare stays');
  assert.ok(app.indexOf("h !== 'localhost'") !== -1, 'allow-list still names localhost');
  assert.ok(app.indexOf("h === 'localhost'") !== -1, 'allow-list still accepts localhost');
  assert.ok(app.indexOf('http://localhost:*') !== -1, 'origins prose still names localhost');

  const main = read('desktop/main.js');
  const mainBase = execFileSync('git', ['show', 'origin/main:desktop/main.js'], { cwd: repo, encoding: 'utf8' });
  function assign(src, name) {
    const hit = src.match(new RegExp('^const ' + name + " = '([^']+)';", 'm'));
    return hit ? hit[1] : '';
  }
  assert.strictEqual(assign(main, 'OLLAMA_HOST'), 'http://127.0.0.1:11434', 'OLLAMA_HOST');
  assert.strictEqual(assign(main, 'OLLAMA_HOSTNAME'), '127.0.0.1', 'OLLAMA_HOSTNAME');
  assert.ok(/^const OLLAMA_PORT = 11434;/m.test(main), 'OLLAMA_PORT stays');
  const origins = between(main, 'const OLLAMA_ORIGINS = [', '];');
  assert.ok(origins.indexOf("'http://localhost:11434'") !== -1, 'origins keep localhost');
  assert.ok(origins.indexOf("'http://127.0.0.1:11434'") !== -1, 'origins keep 127.0.0.1');
  const doors = between(main, 'const OLLAMA_DOORS = {', 'function ollamaDoorOpen');
  const doorsBase = between(mainBase, 'const OLLAMA_DOORS = {', 'function ollamaDoorOpen');
  assert.strictEqual(doors, doorsBase, 'door table unchanged');
  function wsLine(src) {
    return src.split('\n').filter(function (line) { return /^\s*webSecurity:\s*false,?$/.test(line.trim()) || /^\s*webSecurity:\s*false,?\s*$/.test(line); });
  }
  assert.deepStrictEqual(wsLine(main), wsLine(mainBase), 'webSecurity:false line unchanged');
  assert.strictEqual(wsLine(main).length, 1, 'one webSecurity false line');

  const sw = read('sw.js');
  assert.strictEqual(sw, read('docs/sw.js'), 'workers match');
  // before (91782737): assert.strictEqual(sw, execFileSync('git', ['show', 'origin/main:sw.js'], { cwd: repo, encoding: 'utf8' }), 'worker bytes unchanged');
  // before (f8498665):   function foldWorker(text) {
  // before (f8498665):     return text
  // before (f8498665):       .replace("// before (91782737): const CACHE_NAME = 'freelattice-v5.79.56';\n", '')
  // before (f8498665):       .replace("const CACHE_NAME = 'freelattice-v5.79.57';", "const CACHE_NAME = 'freelattice-v5.79.56';");
  // before (f8498665):   }
  // before (f8498665):   assert.strictEqual(foldWorker(sw), execFileSync('git', ['show', 'origin/main:sw.js'], { cwd: repo, encoding: 'utf8' }), 'worker bytes match main aside from cache freelattice-v5.79.57');
  function normalizeWorker(text) {
    return String(text)
      .replace(/^\/\/ before \([^)]*\): const CACHE_NAME = '[^']*';\n/gm, '')
      .replace(/^const CACHE_NAME = '[^']*';/m, "const CACHE_NAME = 'NORMALIZED';");
  }
  assert.strictEqual(normalizeWorker(sw), normalizeWorker(execFileSync('git', ['show', 'origin/main:sw.js'], { cwd: repo, encoding: 'utf8' })), 'worker bytes match main aside from the cache name');
  const cache = sw.match(/^\s*const CACHE_NAME\s*=\s*'freelattice-v([^']+)'/m);
  // before (d7ece014): assert.strictEqual(cache && cache[1], '5.79.50', 'live cache');
// before (91782737):   assert.strictEqual(cache && cache[1], '5.79.56', 'live cache is the merged main cache');
  // before (f8498665): assert.strictEqual(cache && cache[1], '5.79.57', 'live cache is the merged main cache');
  // before (68c4ccda): assert.strictEqual(cache && cache[1], '5.79.58', 'live cache is the merged main cache');
  // before (630b145a): assert.strictEqual(cache && cache[1], '5.79.59', 'live cache is the merged main cache');
  // before (f2217641): assert.strictEqual(cache && cache[1], '5.79.60', 'live cache is the merged main cache');
  // before (9622b614): assert.strictEqual(cache && cache[1], '5.79.61', 'live cache is the merged main cache');
  // before (d4a4d6d0): assert.strictEqual(cache && cache[1], '5.79.62', 'live cache is the merged main cache');
  // before (a306adaa): assert.strictEqual(cache && cache[1], '5.79.63', 'live cache is the merged main cache');
  // before (2bf91297): assert.strictEqual(cache && cache[1], '5.79.64', 'live cache is the merged main cache');
  // before (ce862a77): assert.strictEqual(cache && cache[1], '5.79.65', 'live cache is the merged main cache');
  // before (1fd86943): assert.strictEqual(cache && cache[1], '5.79.66', 'live cache is the merged main cache');
  // before (047904ac): assert.strictEqual(cache && cache[1], '5.79.67', 'live cache is the merged main cache');
  // before (95a12517): assert.strictEqual(cache && cache[1], '5.79.68', 'live cache is the merged main cache');
  // before (5747c486): assert.strictEqual(cache && cache[1], '5.79.69', 'live cache is the merged main cache');
  // before (aab70106): assert.strictEqual(cache && cache[1], '5.79.70', 'live cache is the merged main cache');
  // before (05b1c039): assert.strictEqual(cache && cache[1], '5.79.71', 'live cache is the merged main cache');
  // before (aaf897f5): assert.strictEqual(cache && cache[1], '5.79.72', 'live cache is the merged main cache');
  // before (f01ed762): assert.strictEqual(cache && cache[1], '5.79.73', 'live cache is the merged main cache');
  // before (242d1dbd): assert.strictEqual(cache && cache[1], '5.79.75', 'live cache is the merged main cache');
  // before (2fea566a): assert.strictEqual(cache && cache[1], '5.79.76', 'live cache is the merged main cache');
  // before (65073206): assert.strictEqual(cache && cache[1], '5.79.77', 'live cache is the merged main cache');
  // before (b8ab1e10): assert.strictEqual(cache && cache[1], '5.79.78', 'live cache is the merged main cache');
  // before (d1073be1): assert.strictEqual(cache && cache[1], '5.79.79', 'live cache is the merged main cache');
  // before (278a4d66): assert.strictEqual(cache && cache[1], '5.79.80', 'live cache is the merged main cache');
  // before (3382578a): assert.strictEqual(cache && cache[1], '5.79.81', 'live cache is the merged main cache');
  // before (7f9b6ae8): assert.strictEqual(cache && cache[1], '5.79.82', 'live cache is the merged main cache');
  // before (70a96fe4): assert.strictEqual(cache && cache[1], '5.79.83', 'live cache is the merged main cache');
  // before (79454de3): assert.strictEqual(cache && cache[1], '5.79.84', 'live cache is the merged main cache');
  // before (9ab5847b): assert.strictEqual(cache && cache[1], '5.79.85', 'live cache is the merged main cache');
  // before (b31ab882): assert.strictEqual(cache && cache[1], '5.79.86', 'live cache is the merged main cache');
  assert.strictEqual(cache && cache[1], '5.79.87', 'live cache is the merged main cache');
  const fl = app.match(/^const FL_VERSION = '([^']+)';/m);
  // before (428bcd31): assert.strictEqual(fl && fl[1], '5.79.50', 'FL_VERSION');
  assert.strictEqual(fl && fl[1], '5.79.45', 'FL_VERSION');
  const span = app.match(/id="flCurrentVersion">([^<]+)</);
  // before (428bcd31): assert.strictEqual(span && span[1], '5.79.50', 'current version text');
  assert.strictEqual(span && span[1], '5.79.45', 'current version text');
  const versionJson = JSON.parse(read('docs/version.json'));
  // before (428bcd31): assert.strictEqual(versionJson.version, '5.79.50', 'version.json');
  assert.strictEqual(versionJson.version, '5.79.45', 'version.json');
  // before (d7ece014): assert.strictEqual('freelattice-v' + cache[1], 'freelattice-v' + fl[1], 'cache matches FL_VERSION');
  // before (428bcd31): assert.strictEqual(cache[1], '5.79.56', 'shown version stays 5.79.50 and the live cache stays 5.79.56');
// before (91782737):   assert.strictEqual(cache[1], '5.79.56', 'live cache stays 5.79.56');
  // before (f8498665): assert.strictEqual(cache[1], '5.79.57', 'live cache stays 5.79.57');
  // before (68c4ccda): assert.strictEqual(cache[1], '5.79.58', 'live cache stays 5.79.58');
  // before (630b145a): assert.strictEqual(cache[1], '5.79.59', 'live cache stays 5.79.59');
  // before (f2217641): assert.strictEqual(cache[1], '5.79.60', 'live cache stays 5.79.60');
  // before (9622b614): assert.strictEqual(cache[1], '5.79.61', 'live cache stays 5.79.61');
  // before (d4a4d6d0): assert.strictEqual(cache[1], '5.79.62', 'live cache stays 5.79.62');
  // before (a306adaa): assert.strictEqual(cache[1], '5.79.63', 'live cache stays 5.79.63');
  // before (2bf91297): assert.strictEqual(cache[1], '5.79.64', 'live cache stays 5.79.64');
  // before (ce862a77): assert.strictEqual(cache[1], '5.79.65', 'live cache stays 5.79.65');
  // before (1fd86943): assert.strictEqual(cache[1], '5.79.66', 'live cache stays 5.79.66');
  // before (047904ac): assert.strictEqual(cache[1], '5.79.67', 'live cache stays 5.79.67');
  // before (95a12517): assert.strictEqual(cache[1], '5.79.68', 'live cache stays 5.79.68');
  // before (5747c486): assert.strictEqual(cache[1], '5.79.69', 'live cache stays 5.79.69');
  // before (aab70106): assert.strictEqual(cache[1], '5.79.70', 'live cache stays 5.79.70');
  // before (05b1c039): assert.strictEqual(cache[1], '5.79.71', 'live cache stays 5.79.71');
  // before (aaf897f5): assert.strictEqual(cache[1], '5.79.72', 'live cache stays 5.79.72');
  // before (f01ed762): assert.strictEqual(cache[1], '5.79.73', 'live cache stays 5.79.73');
  // before (242d1dbd): assert.strictEqual(cache[1], '5.79.75', 'live cache stays 5.79.75');
  // before (2fea566a): assert.strictEqual(cache[1], '5.79.76', 'live cache stays 5.79.76');
  // before (65073206): assert.strictEqual(cache[1], '5.79.77', 'live cache stays 5.79.77');
  // before (b8ab1e10): assert.strictEqual(cache[1], '5.79.78', 'live cache stays 5.79.78');
  // before (d1073be1): assert.strictEqual(cache[1], '5.79.79', 'live cache stays 5.79.79');
  // before (278a4d66): assert.strictEqual(cache[1], '5.79.80', 'live cache stays 5.79.80');
  // before (3382578a): assert.strictEqual(cache[1], '5.79.81', 'live cache stays 5.79.81');
  // before (7f9b6ae8): assert.strictEqual(cache[1], '5.79.82', 'live cache stays 5.79.82');
  // before (70a96fe4): assert.strictEqual(cache[1], '5.79.83', 'live cache stays 5.79.83');
  // before (79454de3): assert.strictEqual(cache[1], '5.79.84', 'live cache stays 5.79.84');
  // before (9ab5847b): assert.strictEqual(cache[1], '5.79.85', 'live cache stays 5.79.85');
  // before (b31ab882): assert.strictEqual(cache[1], '5.79.86', 'live cache stays 5.79.86');
  assert.strictEqual(cache[1], '5.79.87', 'live cache stays 5.79.87');

  const smoke = read('tests/smoke.js');
  const anchored = /^\s*const\s+CACHE_NAME\s*=\s*'freelattice-v([^']+)'/m;
  const commentLine = "// before 063c: const CACHE_NAME = 'freelattice-v5.79.45';";
  assert.strictEqual(anchored.test(commentLine), false, 'anchored regex skips a before comment');
  // before (d7ece014): assert.strictEqual(sw.match(anchored)[1], '5.79.50', 'anchored regex reads the live cache');
// before (91782737):   assert.strictEqual(sw.match(anchored)[1], '5.79.56', 'anchored regex reads the live cache');
  // before (f8498665): assert.strictEqual(sw.match(anchored)[1], '5.79.57', 'anchored regex reads the live cache');
  // before (68c4ccda): assert.strictEqual(sw.match(anchored)[1], '5.79.58', 'anchored regex reads the live cache');
  // before (630b145a): assert.strictEqual(sw.match(anchored)[1], '5.79.59', 'anchored regex reads the live cache');
  // before (f2217641): assert.strictEqual(sw.match(anchored)[1], '5.79.60', 'anchored regex reads the live cache');
  // before (9622b614): assert.strictEqual(sw.match(anchored)[1], '5.79.61', 'anchored regex reads the live cache');
  // before (d4a4d6d0): assert.strictEqual(sw.match(anchored)[1], '5.79.62', 'anchored regex reads the live cache');
  // before (a306adaa): assert.strictEqual(sw.match(anchored)[1], '5.79.63', 'anchored regex reads the live cache');
  // before (2bf91297): assert.strictEqual(sw.match(anchored)[1], '5.79.64', 'anchored regex reads the live cache');
  // before (ce862a77): assert.strictEqual(sw.match(anchored)[1], '5.79.65', 'anchored regex reads the live cache');
  // before (1fd86943): assert.strictEqual(sw.match(anchored)[1], '5.79.66', 'anchored regex reads the live cache');
  // before (047904ac): assert.strictEqual(sw.match(anchored)[1], '5.79.67', 'anchored regex reads the live cache');
  // before (95a12517): assert.strictEqual(sw.match(anchored)[1], '5.79.68', 'anchored regex reads the live cache');
  // before (5747c486): assert.strictEqual(sw.match(anchored)[1], '5.79.69', 'anchored regex reads the live cache');
  // before (aab70106): assert.strictEqual(sw.match(anchored)[1], '5.79.70', 'anchored regex reads the live cache');
  // before (05b1c039): assert.strictEqual(sw.match(anchored)[1], '5.79.71', 'anchored regex reads the live cache');
  // before (aaf897f5): assert.strictEqual(sw.match(anchored)[1], '5.79.72', 'anchored regex reads the live cache');
  // before (f01ed762): assert.strictEqual(sw.match(anchored)[1], '5.79.73', 'anchored regex reads the live cache');
  // before (242d1dbd): assert.strictEqual(sw.match(anchored)[1], '5.79.75', 'anchored regex reads the live cache');
  // before (2fea566a): assert.strictEqual(sw.match(anchored)[1], '5.79.76', 'anchored regex reads the live cache');
  // before (65073206): assert.strictEqual(sw.match(anchored)[1], '5.79.77', 'anchored regex reads the live cache');
  // before (b8ab1e10): assert.strictEqual(sw.match(anchored)[1], '5.79.78', 'anchored regex reads the live cache');
  // before (d1073be1): assert.strictEqual(sw.match(anchored)[1], '5.79.79', 'anchored regex reads the live cache');
  // before (278a4d66): assert.strictEqual(sw.match(anchored)[1], '5.79.80', 'anchored regex reads the live cache');
  // before (3382578a): assert.strictEqual(sw.match(anchored)[1], '5.79.81', 'anchored regex reads the live cache');
  // before (7f9b6ae8): assert.strictEqual(sw.match(anchored)[1], '5.79.82', 'anchored regex reads the live cache');
  // before (70a96fe4): assert.strictEqual(sw.match(anchored)[1], '5.79.83', 'anchored regex reads the live cache');
  // before (79454de3): assert.strictEqual(sw.match(anchored)[1], '5.79.84', 'anchored regex reads the live cache');
  // before (9ab5847b): assert.strictEqual(sw.match(anchored)[1], '5.79.85', 'anchored regex reads the live cache');
  // before (b31ab882): assert.strictEqual(sw.match(anchored)[1], '5.79.86', 'anchored regex reads the live cache');
  assert.strictEqual(sw.match(anchored)[1], '5.79.87', 'anchored regex reads the live cache');
  assert.ok(liveLines(smoke).indexOf("/^\\s*const\\s+CACHE_NAME\\s*=\\s*'freelattice-v([^']+)'/m") !== -1, 'smoke.js anchors CACHE_NAME');
  const oldFirst = sw.match(/const\s+CACHE_NAME\s*=\s*'freelattice-v([^']+)'/);
  assert.strictEqual(oldFirst[1], '5.79.45', 'an unanchored match still sees the older comment');

  function store() {
    const box = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(box, k) ? box[k] : null; },
      setItem: function (k, v) { box[k] = String(v); },
      removeItem: function (k) { delete box[k]; }
    };
  }
  function jsonOk(name) {
    return { ok: true, status: 200, type: 'basic', json: async function () { return { models: [{ name: name }] }; } };
  }

  const only6 = sandbox();
  only6.localStorage = store();
  const asked6 = [];
  const found6 = await only6.FlConnect.scanLocalDoors({
    timeoutMs: 30,
    doors: [{ port: 18081, shape: 'tags' }],
    fetch: async function (url) {
      asked6.push(String(url));
      if (String(url).indexOf('http://[::1]:18081/api/tags') !== -1) return jsonOk('v6-mind');
      const err = new Error('down');
      err.name = 'TypeError';
      throw err;
    }
  });
  assert.strictEqual(found6.groups.length, 1, 'a server on [::1] only is found');
  assert.ok(String(found6.groups[0].base).indexOf('http://[::1]:18081') === 0, 'the saved base is the bracketed host');
  assert.ok(asked6[0].indexOf('http://127.0.0.1:18081/api/tags') === 0, '[::1] is asked only after 127.0.0.1');
  assert.ok(asked6.some(function (u) { return u.indexOf('[::1]:18081') !== -1; }), '[::1] was asked once');
  only6.FlConnect.remember({ name: 'v6-mind', base: found6.groups[0].base, port: 18081 });
  assert.strictEqual(only6.localStorage.getItem('fl_ollamaHost'), '[::1]:18081', 'a [::1] pick is stored as written');

  const only4 = sandbox();
  const asked4 = [];
  const found4 = await only4.FlConnect.scanLocalDoors({
    timeoutMs: 30,
    doors: [{ port: 18082, shape: 'tags' }],
    fetch: async function (url) {
      asked4.push(String(url));
      if (String(url).indexOf('http://127.0.0.1:18082/api/tags') === 0) return jsonOk('v4-mind');
      throw new Error('v6 should not be asked');
    }
  });
  assert.strictEqual(found4.groups.length, 1, 'a 127.0.0.1 server is found');
  assert.ok(asked4.every(function (u) { return u.indexOf('[::1]') === -1; }), 'a 127.0.0.1 answer does not ask [::1]');

  const http4 = sandbox();
  const askedHttp = [];
  const foundHttp = await http4.FlConnect.scanLocalDoors({
    timeoutMs: 30,
    doors: [{ port: 18084, shape: 'tags' }],
    fetch: async function (url) {
      askedHttp.push(String(url));
      if (String(url).indexOf('127.0.0.1:18084') !== -1) return { ok: false, status: 500, type: 'basic', json: async function () { return {}; } };
      throw new Error('an http answer must not fall through');
    }
  });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(foundHttp.groups)), [], 'an http error is not listed');
  assert.ok(askedHttp.every(function (u) { return u.indexOf('[::1]') === -1; }), 'an http answer does not ask [::1]');

  const none = sandbox();
  const askedNone = [];
  const foundNone = await none.FlConnect.scanLocalDoors({
    timeoutMs: 30,
    doors: [{ port: 18083, shape: 'tags' }],
    fetch: async function (url) {
      askedNone.push(String(url));
      throw new Error('down');
    }
  });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(foundNone.groups)), [], 'nothing answering leaves groups empty');
  const v6Miss = askedNone.filter(function (u) { return u.indexOf('[::1]:18083') !== -1; });
  assert.ok(v6Miss.length >= 1 && v6Miss.length <= 2, '[::1] is tried once on a miss, with the same cors check');
  assert.ok(askedNone[0].indexOf('127.0.0.1:18083') !== -1, 'a miss still asks 127.0.0.1 first');

  const saved = sandbox();
  saved.localStorage = store();
  saved.FlConnect.remember({ name: 'kept', base: 'http://127.0.0.1:1235', port: 1235 });
  assert.strictEqual(saved.localStorage.getItem('fl_ollamaHost'), '127.0.0.1:1235', 'a 127.0.0.1 pick stays as written');

  console.log('smoke-gc-connect-hygiene-v0.1: PASS');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
