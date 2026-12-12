#!/usr/bin/env node
// File-only smoke: the local Browser AI file is imported as a module.
// The stub never downloads the library or a model.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repo = path.join(__dirname, '..', '..');
const app = fs.readFileSync(path.join(repo, 'docs/app.html'), 'utf8');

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

const live = app.split('\n').filter(function (line) { return line.indexOf('before (') === -1; }).join('\n');
const localAt = live.indexOf("loadScript('lib/web-llm.min.js')");
const importAt = live.indexOf("import('./lib/web-llm.min.js')");
const cdnAt = live.indexOf('cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.74/lib/index.min.js');
const unpkgAt = live.indexOf('unpkg.com/@mlc-ai/web-llm@0.2.74/lib/index.min.js');
assert.ok(localAt !== -1 && importAt !== -1 && cdnAt !== -1 && unpkgAt !== -1, 'local import and both fallbacks stay');
// before (d4e28ded): assert.ok(localAt < importAt && importAt < cdnAt && cdnAt < unpkgAt, 'module import sits between the classic tag and the fallbacks');
assert.ok(importAt < localAt && localAt < cdnAt && cdnAt < unpkgAt, 'the module import runs before the classic tag');
assert.ok(live.indexOf("modelId: 'Llama-3.2-1B-Instruct-q4f16_1-MLC'") !== -1, 'model id stays');
assert.ok(app.indexOf('before (2bf91297): } catch(eLocal) {') !== -1, 'the old classic-only catch stays as a before comment');

const block = extractBalanced(live, 'if (!window.webllm)');
const stub = block.replace("await import('./lib/web-llm.min.js')", "await fakeImport('./lib/web-llm.min.js')");
assert.ok(stub.indexOf('import(') === -1, 'the eval stub does not import the library');

function runCase(opts) {
  const calls = [];
  const ctx = {
    window: {},
    loading: true,
    calls: calls,
    loadScript: function (src) {
      calls.push(src);
      if (opts.fail && opts.fail[src]) return Promise.reject(new Error('fail ' + src));
      if (opts.setOn && opts.setOn[src]) ctx.window.webllm = opts.setOn[src];
      return Promise.resolve();
    },
    fakeImport: function (src) {
      calls.push('import:' + src);
      if (opts.importFail) return Promise.reject(new Error('import fail'));
      return Promise.resolve(opts.mod || { CreateMLCEngine: function () { return 'engine'; } });
    }
  };
  vm.createContext(ctx);
  vm.runInContext('var run = async function () {\n' + stub + '\n};', ctx);
  return ctx.run().then(function () { return ctx; }, function (err) { ctx.err = err; return ctx; });
}

(async function () {
  // before (d4e28ded): const classicMiss = await runCase({});
  const imported = await runCase({});
  // before (d4e28ded): assert.strictEqual(classicMiss.err, undefined);
  assert.strictEqual(imported.err, undefined);
  // before (d4e28ded): assert.deepStrictEqual(classicMiss.calls, ["lib/web-llm.min.js", 'import:./lib/web-llm.min.js']);
  assert.deepStrictEqual(imported.calls, ['import:./lib/web-llm.min.js']);
  // before (d4e28ded): assert.strictEqual(typeof classicMiss.window.webllm.CreateMLCEngine, 'function');
  assert.strictEqual(typeof imported.window.webllm.CreateMLCEngine, 'function');

  // before (d4e28ded): const classicHit = await runCase({ setOn: { 'lib/web-llm.min.js': { CreateMLCEngine: function () { return 'from-tag'; } } } });
  const classicHit = await runCase({
    importFail: true,
    setOn: { 'lib/web-llm.min.js': { CreateMLCEngine: function () { return 'from-tag'; } } }
  });
  assert.strictEqual(classicHit.err, undefined);
  // before (d4e28ded): assert.deepStrictEqual(classicHit.calls, ['lib/web-llm.min.js']);
  assert.deepStrictEqual(classicHit.calls, ['import:./lib/web-llm.min.js', 'lib/web-llm.min.js']);
  assert.strictEqual(classicHit.window.webllm.CreateMLCEngine(), 'from-tag');

  const cdn = await runCase({
    importFail: true,
    setOn: { 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.74/lib/index.min.js': { CreateMLCEngine: function () { return 'cdn'; } } }
  });
  assert.strictEqual(cdn.err, undefined);
  assert.ok(cdn.calls.indexOf('https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.74/lib/index.min.js') !== -1);
  assert.ok(cdn.calls.indexOf('https://unpkg.com/@mlc-ai/web-llm@0.2.74/lib/index.min.js') === -1);
  assert.strictEqual(cdn.window.webllm.CreateMLCEngine(), 'cdn');

  const none = await runCase({ importFail: true, fail: {
    'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.74/lib/index.min.js': true,
    'https://unpkg.com/@mlc-ai/web-llm@0.2.74/lib/index.min.js': true
  } });
  assert.ok(none.err && none.err.message.indexOf('Could not load Browser AI') !== -1);
  assert.strictEqual(none.loading, false);

  console.log('SMOKE_OK chat-browser-module v0.1');
})().catch(function (err) {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
