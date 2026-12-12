#!/usr/bin/env node
// File-only smoke: the in-browser mind is imported first, and a failed start
// opens the key door with plain words. No library download. No model download.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repo = path.join(__dirname, '..', '..');
const app = fs.readFileSync(path.join(repo, 'docs/app.html'), 'utf8');
const HONEST = 'The mind inside this browser could not start here. This browser may not support it yet. You can connect a mind on this computer or bring a key.';
const GENERIC = 'That did not take. Try a mind on your computer instead?';

function liveOf(src) {
  return src.split('\n').filter(function (line) { return line.indexOf('before (') === -1; }).join('\n');
}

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

const live = liveOf(app);
const importAt = live.indexOf("import('./lib/web-llm.min.js')");
const classicAt = live.indexOf("loadScript('lib/web-llm.min.js')");
assert.ok(importAt !== -1 && classicAt !== -1 && importAt < classicAt, 'import() is attempted before the classic script');

const startLive = extractBalanced(live, 'function flPlayStartBrowser()');
assert.ok(startLive.indexOf(HONEST) !== -1, 'a browser-mind failure uses plain words');
assert.ok(startLive.indexOf(GENERIC) === -1, 'the failure text is no longer the generic line');
assert.ok(startLive.indexOf("'cloud'") !== -1, 'a browser-mind failure names the key door');
assert.ok(startLive.indexOf('flPlayProbe') === -1, 'the failure function does not probe');

function boot(browser) {
  const probes = { n: 0 };
  const failMsg = { id: 'fl-play-fail-msg', textContent: 'That did not take.', hidden: true };
  const panel = {
    id: 'fl-connect-play-panel',
    querySelectorAll: function () { return []; },
    querySelector: function () { return null; }
  };
  const ctx = {
    document: {
      getElementById: function (id) {
        if (id === 'fl-play-fail-msg') return failMsg;
        if (id === 'fl-connect-play-panel') return panel;
        return null;
      }
    },
    navigator: {},
    window: { BrowserAI: browser },
    BrowserAI: browser,
    _flPlayStep: 'browser',
    _flPlayFailNext: 'welcome',
    _flPlayLastGroups: [],
    _flPlayHolds: false,
    _flPlayAgain: false,
    probes: probes
  };
  ctx.flPlayProbe = function () { probes.n += 1; return Promise.resolve(); };
  vm.createContext(ctx);
  [
    'function flPlayShow(step)',
    'function flPlaySetDetails(text)',
    'function flPlayDetailLine(err)',
    'function flPlayFail(question, next, err)',
    'function flPlayStartBrowser()',
    'async function flPlayYes()'
  ].forEach(function (sig) {
    vm.runInContext(extractBalanced(app, sig), ctx);
  });
  return ctx;
}

(async function () {
  const failed = boot({
    init: function () { return Promise.reject(new Error('could not start')); }
  });
  failed.flPlayStartBrowser();
  await new Promise(function (resolve) { setImmediate(resolve); });
  assert.strictEqual(failed.document.getElementById('fl-play-fail-msg').textContent, HONEST);
  assert.strictEqual(failed._flPlayFailNext, 'cloud');
  assert.strictEqual(failed._flPlayStep, 'fail');
  await failed.flPlayYes();
  assert.strictEqual(failed._flPlayStep, 'cloud', 'Yes opens the key door');
  assert.strictEqual(failed.probes.n, 0, 'a failure does not route to the probe');

  const missing = boot({});
  missing.flPlayStartBrowser();
  assert.strictEqual(missing.document.getElementById('fl-play-fail-msg').textContent, HONEST);
  assert.strictEqual(missing._flPlayFailNext, 'cloud');
  await missing.flPlayYes();
  assert.strictEqual(missing._flPlayStep, 'cloud');
  assert.strictEqual(missing.probes.n, 0);

  console.log('SMOKE_OK chat-browser-fail v0.1');
})().catch(function (err) {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
