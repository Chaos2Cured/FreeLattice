#!/usr/bin/env node
// File-only smoke: connect yes/no bridge v0.1.
// A saved mind is never switched by automatic code. A person's tap still may.
// Item 0 proves S1, S2 and S3 on the real functions. Later items join this file.
// No network. Loopback stubs only.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const http = require('http');
const net = require('net');
const { spawn, execFileSync } = require('child_process');

const repo = path.join(__dirname, '..', '..');
function read(rel) { return fs.readFileSync(path.join(repo, rel), 'utf8'); }
function extractBalanced(src, signature) {
  const a = src.indexOf(signature);
  assert.ok(a !== -1, 'missing ' + signature);
  let i = src.indexOf('{', a);
  assert.ok(i !== -1, 'missing body ' + signature);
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

const app = read('docs/app.html');
const connectSrc = read('docs/modules/fl-connect.js');

let n = 0;
let failed = 0;
const pending = [];
function check(inv, msg, fn) {
  n += 1;
  const id = n;
  let out;
  try { out = fn(); }
  catch (err) {
    failed += 1;
    console.error('CHECK ' + id + ' inv ' + inv + ' FAIL ' + msg);
    console.error(err && err.stack ? err.stack : err);
    return;
  }
  if (out && typeof out.then === 'function') {
    pending.push(out.then(function () {
      console.log('CHECK ' + id + ' inv ' + inv + ' PASS ' + msg);
    }, function (err) {
      failed += 1;
      console.error('CHECK ' + id + ' inv ' + inv + ' FAIL ' + msg);
      console.error(err && err.stack ? err.stack : err);
    }));
  } else {
    console.log('CHECK ' + id + ' inv ' + inv + ' PASS ' + msg);
  }
}

function makeStore(seed) {
  const data = Object.assign({}, seed);
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? String(data[k]) : null; },
    setItem(k, v) { data[k] = String(v); },
    removeItem(k) { delete data[k]; },
    clear() {},
    key() { return null; },
    get length() { return Object.keys(data).length; },
    _data: data
  };
}

function freshContext() {
  const context = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: function () { return 0; },
    clearInterval: function () {},
    Promise,
    AbortSignal,
    AbortController,
    URL,
    Date,
    JSON,
    Math,
    parseInt,
    String,
    Object,
    Array,
    Error,
    RegExp
  };
  context.window = context;
  context.globalThis = context;
  context.document = {
    hidden: false,
    readyState: 'complete',
    documentElement: { getAttribute: function () { return null; } },
    body: { appendChild: function () {}, removeChild: function () {} },
    addEventListener: function () {},
    createElement: function () { return { style: {}, appendChild: function () {}, select: function () {} }; },
    getElementById: function (id) {
      if (id === 'localToggle') return { checked: !!(context.state && context.state.isLocal) };
      return null;
    }
  };
  context.location = { hostname: '127.0.0.1', href: 'http://127.0.0.1/' };
  context.navigator = {};
  context.fetchCalls = [];
  context.fetch = function (url) {
    const u = String(url);
    context.fetchCalls.push(u);
    function ok(obj) {
      return Promise.resolve({
        ok: true,
        status: 200,
        json: function () { return Promise.resolve(obj); },
        text: function () { return Promise.resolve(JSON.stringify(obj)); }
      });
    }
    if (u.indexOf('/bridge/health') !== -1) return ok({ bridge: true, helped: true, port: 11435 });
    if (u.indexOf('/api/tags') !== -1) {
      return ok({ models: [{ name: 'qwen2.5:3b' }, { name: 'llama3.2:3b' }] });
    }
    if (u.indexOf('/v1/models') !== -1) return ok({ data: [{ id: 'qwen3-8b' }] });
    return Promise.resolve({ ok: false, status: 404, json: function () { return Promise.resolve({}); } });
  };
  context.flUpdateMeshShareUI = function () {};
  context.updateTokenLimitForProvider = function () {};
  context.updateStatus = function () {};
  context.addProviderSwitchDivider = function () {};
  context.owRefreshModels = function () {};
  context.owTestConnection = function () {};
  context.showToast = function () {};
  context.flGetManualConnectHost = function () { return null; };
  context.isLikelyProxyOrigin = function () { return false; };
  context.flAbortTimeout = function (ms) { return AbortSignal.timeout(ms); };
  context.getOllamaBaseUrl = function () { return 'http://127.0.0.1:11434'; };
  context.getLMStudioBase = function () { return 'http://127.0.0.1:1234'; };
  context.PROVIDERS = { lmstudio: { url: '' }, groq: { name: 'Groq' } };
  context.FL_BRIDGE_PORT_DEFAULT = 11435;
  context._flBridgeLivePort = 11435;
  context._ollamaResolvedBase = null;
  context.flMindSheetClose = function () {};
  context.owDismissSuggestion = function () {};
  vm.createContext(context);
  const prelude = [
    extractBalanced(app, 'function flSavedMindIsNotOllama()'),
    'window.flSavedMindIsNotOllama = flSavedMindIsNotOllama;',
    extractBalanced(app, 'function safeGet(key, fallback)'),
    extractBalanced(app, 'function safeSet(key, value)'),
    extractBalanced(app, 'function fetchWithTimeout(url, options, timeoutMs)'),
    extractBalanced(app, 'function flRememberHelpedBridge(port)'),
    extractBalanced(app, 'function flBridgePortCandidates()'),
    extractBalanced(app, 'async function flBridgeHealthAt(port)'),
    extractBalanced(app, 'async function flBridgeHealth()'),
    extractBalanced(app, 'async function resolveOllamaBase(forceRefresh)'),
    extractBalanced(app, 'async function flProbeLocalAI()'),
    extractBalanced(app, 'function handleLocalToggle(init)'),
    extractBalanced(app, 'function flUseBridge()')
  ].join('\n');
  const activeStart = app.indexOf('window.FLActiveModel = (function()');
  const searchStart = app.indexOf('window.FLSearch = (function()');
  assert.ok(activeStart !== -1 && searchStart > activeStart, 'FLActiveModel block');
  vm.runInContext(prelude + '\n' + app.slice(activeStart, searchStart) + '\n' + connectSrc, context);
  return context;
}

function seedOf(kind) {
  if (kind === 'lmstudio') {
    return {
      store: { fl_provider: 'lmstudio', fl_isLocal: 'true', fl_ollamaModel: 'qwen3-8b', fl_lmstudioHost: '127.0.0.1:1234' },
      isLocal: true,
      provider: 'lmstudio',
      model: 'qwen3-8b'
    };
  }
  if (kind === 'browser') {
    return {
      store: { fl_provider: 'browser', fl_isLocal: 'true', fl_browserAI: 'true' },
      isLocal: true,
      provider: 'browser',
      model: ''
    };
  }
  if (kind === 'groq') {
    return {
      store: { fl_provider: 'groq', fl_isLocal: 'false', fl_model: 'llama', fl_apiKey: 'sk-not-real' },
      isLocal: false,
      provider: 'groq',
      model: ''
    };
  }
  if (kind === 'compat') {
    return {
      store: { fl_provider: 'openai-compat-local', fl_isLocal: 'true', fl_ollamaModel: 'local-model' },
      isLocal: true,
      provider: 'openai-compat-local',
      model: 'local-model'
    };
  }
  return {
    store: { fl_provider: 'ollama', fl_isLocal: 'true', fl_ollamaModel: 'qwen2.5:3b' },
    isLocal: true,
    provider: 'ollama',
    model: 'qwen2.5:3b'
  };
}

function applySeed(ctx, kind) {
  const seed = seedOf(kind);
  ctx.localStorage = makeStore(seed.store);
  ctx.state = {
    isLocal: seed.isLocal,
    provider: seed.provider,
    ollamaModel: seed.model,
    apiKey: seed.store.fl_apiKey || null,
    chatHistory: []
  };
  ctx._ollamaResolvedBase = null;
  ctx.fetchCalls.length = 0;
  ctx.FLActiveModel.init();
  return seed;
}

function snap(ctx) {
  return {
    stored: ctx.localStorage.getItem('fl_provider'),
    state: ctx.state.provider,
    model: ctx.state.ollamaModel,
    source: ctx.FLActiveModel.get().source
  };
}

async function settle() {
  await new Promise(function (r) { setTimeout(r, 40); });
}

const KINDS = ['lmstudio', 'browser', 'groq', 'compat', 'ollama'];
const proof = {};

check(0, 'the real functions are the ones on this page', function () {
  assert.ok(app.indexOf('function flRememberHelpedBridge(port)') !== -1);
  assert.ok(app.indexOf('function onTabChanged(tabId)') !== -1);
  assert.ok(app.indexOf("state.provider = (savedProvider === 'lmstudio') ? 'lmstudio' : 'ollama';") !== -1 || app.indexOf('flSavedMindIsNotOllama') !== -1);
  assert.ok(connectSrc.indexOf("localStorage.setItem('fl_provider', 'ollama')") !== -1);
});

check(1, 'S1 S2 and S3 leave a saved non-Ollama mind, and an Ollama mind may still auto-pick', async function () {
  for (let k = 0; k < KINDS.length; k++) {
    const kind = KINDS[k];
    const row = {};
    const ctx = freshContext();

    applySeed(ctx, kind);
    ctx.FLAutoModel.onTabChanged('chat');
    await settle();
    row.s1 = snap(ctx);

    applySeed(ctx, kind);
    ctx.flRememberHelpedBridge(11435);
    row.s2remember = snap(ctx);

    applySeed(ctx, kind);
    await ctx.resolveOllamaBase(true);
    row.s2resolve = snap(ctx);

    applySeed(ctx, kind);
    await ctx.FlConnect.probe();
    row.s2probe = snap(ctx);

    applySeed(ctx, kind);
    ctx.handleLocalToggle(false);
    await settle();
    row.s3false = snap(ctx);

    applySeed(ctx, kind);
    ctx.handleLocalToggle(true);
    await settle();
    row.s3true = snap(ctx);

    proof[kind] = row;
  }
  console.log('PROOF ' + JSON.stringify(proof));

  function stayed(label, got, provider) {
    assert.strictEqual(got.stored, provider, label + ' storage');
    assert.strictEqual(got.state, provider, label + ' state');
  }
  ['lmstudio', 'browser', 'groq', 'compat'].forEach(function (kind) {
    const row = proof[kind];
    const provider = seedOf(kind).provider;
    stayed('S1 ' + kind, row.s1, provider);
    stayed('S2 remember ' + kind, row.s2remember, provider);
    stayed('S2 resolve ' + kind, row.s2resolve, provider);
    stayed('S2 probe ' + kind, row.s2probe, provider);
    stayed('S3 init false ' + kind, row.s3false, provider);
    stayed('S3 init true ' + kind, row.s3true, provider);
  });
  const oll = proof.ollama;
  assert.strictEqual(oll.s1.stored, 'ollama', 'ollama S1 provider');
  assert.strictEqual(oll.s1.source, 'auto', 'ollama auto-pick still runs');
  assert.strictEqual(oll.s2remember.stored, 'ollama');
  assert.strictEqual(oll.s2resolve.stored, 'ollama');
  assert.strictEqual(oll.s2probe.stored, 'ollama');
  assert.strictEqual(oll.s3false.stored, 'ollama');
  assert.strictEqual(oll.s3true.stored, 'ollama');
});

check(1, 'a person tap on Use channel may still choose Ollama', async function () {
  const ctx = freshContext();
  applySeed(ctx, 'lmstudio');
  ctx.flUseBridge();
  assert.strictEqual(ctx.localStorage.getItem('fl_provider'), 'ollama');
  assert.strictEqual(ctx.state.provider, 'ollama');
});

check(1, 'flMindPick of an LM Studio mind sticks through handleLocalToggle', async function () {
  const ctx = freshContext();
  applySeed(ctx, 'ollama');
  vm.runInContext(extractBalanced(app, 'function flMindPick(port, name, shape, base)'), ctx);
  ctx.flMindPick(1234, 'qwen3-8b', 'v1', 'http://127.0.0.1:1234');
  assert.strictEqual(ctx.state.provider, 'lmstudio');
  assert.strictEqual(ctx.localStorage.getItem('fl_provider'), 'lmstudio');
  assert.strictEqual(ctx.localStorage.getItem('fl_lmstudioHost'), '127.0.0.1:1234');
  ctx.handleLocalToggle(false);
  await settle();
  assert.strictEqual(ctx.state.provider, 'lmstudio', 'toggle after pick');
  assert.strictEqual(ctx.localStorage.getItem('fl_provider'), 'lmstudio', 'storage after pick');
});

function stripLineComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

function sliceBetween(html, startNeedle, endNeedle) {
  const a = html.indexOf(startNeedle);
  assert.ok(a !== -1, 'missing ' + startNeedle);
  const b = html.indexOf(endNeedle, a + startNeedle.length);
  assert.ok(b !== -1, 'missing end after ' + startNeedle);
  return html.slice(a, b);
}

function insideClosedDetails(html, needle) {
  // before (630b145a): const i = html.indexOf(needle);
  // A before comment quotes the old field. The live field is the match that is not inside a comment.
  let i = -1;
  let from = 0;
  while (from < html.length) {
    const at = html.indexOf(needle, from);
    if (at === -1) break;
    const commentStart = html.lastIndexOf('<!--', at);
    const commentEnd = html.lastIndexOf('-->', at);
    if (!(commentStart !== -1 && commentStart > commentEnd)) { i = at; break; }
    from = at + needle.length;
  }
  assert.ok(i !== -1, 'missing ' + needle);
  const before = html.slice(0, i);
  const open = before.lastIndexOf('<details');
  const close = before.lastIndexOf('</details>');
  assert.ok(open !== -1 && open > close, needle + ' is not inside details');
  const tag = html.slice(open, html.indexOf('>', open) + 1);
  assert.ok(!/\sopen[\s=>]/.test(tag), needle + ' details has an open attribute');
}

function linksBefore(html, needle) {
  const i = html.indexOf(needle);
  assert.ok(i !== -1, 'missing ' + needle);
  const before = html.slice(Math.max(0, i - 8000), i);
  assert.ok(before.indexOf('install.html#bridge-download') !== -1, needle + ' bridge link');
  assert.ok(before.indexOf('Desktop packs') !== -1, needle + ' desktop link');
  assert.ok(before.indexOf('One-click') !== -1, needle + ' one-click link');
}

function stepBlock(name) {
  return sliceBetween(app, 'data-play="' + name + '"', 'data-play=');
}

function hasBin(bin) {
  try { execFileSync('which', [bin], { stdio: 'ignore' }); return true; }
  catch (e) { return false; }
}

function freePort() {
  return new Promise(function (resolve, reject) {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', function () {
      const p = s.address().port;
      s.close(function () { resolve(p); });
    });
  });
}

function onceListening(child, port) {
  return new Promise(function (resolve, reject) {
    let out = '';
    const timer = setTimeout(function () {
      try { child.kill('SIGKILL'); } catch (e) {}
      reject(new Error('server timeout\n' + out));
    }, 8000);
    function take(buf) {
      out += buf.toString();
      if (out.indexOf('Local: http://127.0.0.1:' + port) !== -1) {
        clearTimeout(timer);
        resolve(function () { return out; });
      }
    }
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('exit', function (code) {
      if (out.indexOf('Local: http://127.0.0.1:' + port) === -1) {
        clearTimeout(timer);
        reject(new Error('server exited ' + code + '\n' + out));
      }
    });
  });
}

function httpGet(port, origin) {
  return new Promise(function (resolve, reject) {
    const req = http.get({
      hostname: '127.0.0.1',
      port: port,
      path: '/',
      headers: origin ? { Origin: origin } : {}
    }, function (res) {
      res.resume();
      resolve(res.headers);
    });
    req.on('error', reject);
  });
}

function listenAddress(port) {
  try {
    return execFileSync('lsof', ['-nP', '-iTCP:' + port, '-sTCP:LISTEN'], { encoding: 'utf8' });
  } catch (e) {
    return '';
  }
}

function stopChild(child) {
  if (!child || child.killed) return Promise.resolve();
  return new Promise(function (resolve) {
    const timer = setTimeout(function () {
      try { child.kill('SIGKILL'); } catch (e) {}
      resolve();
    }, 500);
    child.on('exit', function () { clearTimeout(timer); resolve(); });
    try { child.kill('SIGTERM'); } catch (e2) { clearTimeout(timer); resolve(); }
  });
}

async function withServer(bin, args, extraEnv) {
  const port = await freePort();
  assert.ok(port !== 11434 && port > 1024, 'free port');
  const child = spawn(bin, args, {
    cwd: repo,
    env: Object.assign({}, process.env, extraEnv || {}, { PORT: String(port) }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try {
    const text = await onceListening(child, port);
    return { port: port, child: child, text: text };
  } catch (err) {
    await stopChild(child);
    throw err;
  }
}

function routeCtx(groups) {
  const ctx = {
    document: { getElementById: function () { return null; } },
    _shown: [],
    _cors: null,
    _flPlayLastGroups: [],
    _flPlayModels: [],
    _flPlaySource: 'ollama'
  };
  // flPlayProbe reads the free name FlConnect, the same way the page does.
  ctx.FlConnect = { scanLocalDoors: function () { return Promise.resolve({ groups: groups }); } };
  ctx.window = { FlConnect: ctx.FlConnect };
  ctx.flPlayShow = function (step) { ctx._shown.push(step); };
  ctx.flPlayFillFound = function (model) { ctx._found = model; };
  ctx.flPlayFillChips = function (models) { ctx._chips = models; };
  ctx.flPlayShowCors = function (isV1) { ctx._cors = !!isV1; ctx.flPlayShow('cors'); };
  ctx.flPlayShowEmpty = function () { ctx.flPlayShow('empty'); };
  vm.createContext(ctx);
  vm.runInContext(extractBalanced(app, 'function flPlayRouteFromGroups(groups)'), ctx);
  vm.runInContext(extractBalanced(app, 'async function flPlayProbe()'), ctx);
  return ctx;
}

const DOORS = [
  ["flConnectDoor('banner')", 'ai setup banner'],
  ["flConnectDoor('toggle')", 'play toggle'],
  ["flConnectDoor('settings')", 'settings mind at home'],
  ["flConnectDoor('card')", 'connect card'],
  ["flConnectDoor('toast')", 'local toast'],
  ["flConnectDoor('desktop')", 'desktop yes'],
  ["flConnectDoor('hero')", 'provider hero'],
  ["flConnectDoor('auto')", 'auto connect'],
  ["flConnectDoor('welcome')", 'welcome local'],
  ["flConnectDoor('cors')", 'status tap'],
  ["flConnectDoor(\\'quick\\')", 'quick connect']
];

DOORS.forEach(function (row) {
  check(2, row[1] + ' calls flConnectDoor', function () {
    assert.ok(app.indexOf(row[0]) !== -1, row[0]);
  });
});

check(2, 'flPlayGateProvider tries the Play lab before the Connect tab', function () {
  const body = extractBalanced(app, 'function flPlayGateProvider()');
  const marker = body.indexOf('v-connect-yes-no-bridge-v0.1: the Play lab is the first try');
  const live = body.slice(marker);
  const playAt = live.indexOf("flOpenConnectPlay('gate')");
  const tabAt = live.indexOf("switchTab('connect')");
  assert.ok(marker !== -1 && playAt !== -1 && tabAt !== -1 && playAt < tabAt);
  assert.ok(body.indexOf('before (630b145a): if (typeof switchTab') !== -1);
});

check(2, 'the Connect tab question sits above the mount, and the mount still leads the also card', function () {
  const q = app.indexOf('Would you rather answer one question at a time?');
  const mount = app.indexOf('id="fl-connect-mount"');
  const mountClose = app.indexOf('</div>', mount);
  const section = app.indexOf('<section id="fl-also-connect"', mountClose);
  assert.ok(q !== -1 && q < mount && mountClose !== -1 && section !== -1);
  const between = app.slice(mountClose + '</div>'.length, section);
  assert.strictEqual(between.replace(/\s|<!--[\s\S]*?-->/g, ''), '');
});

check(2, 'Yes on the banner does not write the dismissed key', function () {
  const body = extractBalanced(app, 'function owAcceptSuggestion()');
  const live = stripLineComments(body);
  assert.ok(live.indexOf("flConnectDoor('found')") !== -1);
  assert.ok(live.indexOf('localStorage.setItem') === -1);
  assert.ok(body.indexOf("before (630b145a): localStorage.setItem('fl_ollama_suggest_dismissed', 'true')") !== -1);
});

check(2, 'Not now hides this visit only, and Do not ask again writes the old key', function () {
  const hide = stripLineComments(extractBalanced(app, 'function owDismissSuggestion()'));
  const ask = extractBalanced(app, 'function owSuggestDoNotAsk()');
  assert.ok(hide.indexOf('_flSuggestHiddenVisit = true') !== -1);
  assert.ok(hide.indexOf('localStorage.setItem') === -1);
  assert.ok(ask.indexOf("localStorage.setItem('fl_ollama_suggest_dismissed', '1')") !== -1);
});

check(2, 'banner text is textContent and names the program', function () {
  const ctx = {
    localStorage: makeStore({}),
    document: { getElementById: function () { return null; } }
  };
  const text = { textContent: '' };
  const yes = { textContent: 'Yes, use Ollama' };
  const banner = {
    classList: { remove: function () {} },
    querySelector: function (sel) {
      if (sel === '.suggest-text') return text;
      if (sel === '.suggest-yes') return yes;
      return null;
    }
  };
  vm.createContext(ctx);
  vm.runInContext(extractBalanced(app, 'function flSuggestWrite(banner, program, name)'), ctx);
  ctx.flSuggestWrite(banner, 'LM Studio', 'qwen3-8b');
  assert.strictEqual(text.textContent, 'I found a mind already on your computer: qwen3-8b (LM Studio). Talk with it?');
  assert.strictEqual(yes.textContent, 'Yes');
  assert.ok(extractBalanced(app, 'function flSuggestWrite(banner, program, name)').indexOf('innerHTML') === -1);
});

check(2, 'FlConnect.open is still the Connect tab opener', function () {
  assert.ok(connectSrc.indexOf('function open(') !== -1 || connectSrc.indexOf('open: function') !== -1 || connectSrc.indexOf('open()') !== -1);
});

['found', 'getmodel', 'browser', 'wake', 'cloud', 'fail'].forEach(function (step) {
  check(3, 'step ' + step + ' has Yes, Not now, and Please explain', function () {
    const block = stepBlock(step);
    assert.ok(block.indexOf('flPlayYes()') !== -1, step + ' yes');
    assert.ok(block.indexOf('flPlayNotNow()') !== -1, step + ' not now');
    assert.ok(block.indexOf('data-play-explain') !== -1, step + ' explain');
    assert.ok(block.indexOf('\u2014') === -1, step + ' em dash');
  });
});

check(3, 'one Ollama model routes to found', async function () {
  const ctx = routeCtx([{ port: 11434, shape: 'tags', models: ['qwen2.5:3b'], blocked: false, base: 'http://127.0.0.1:11434' }]);
  await ctx.flPlayProbe();
  assert.deepStrictEqual(ctx._shown, ['found']);
  assert.strictEqual(ctx._found._source, 'ollama');
  assert.strictEqual(ctx._found.name, 'qwen2.5:3b');
});

check(3, 'two models route to minds', async function () {
  const ctx = routeCtx([{ port: 11434, shape: 'tags', models: ['a', 'b'], blocked: false, base: 'http://127.0.0.1:11434' }]);
  await ctx.flPlayProbe();
  assert.deepStrictEqual(ctx._shown, ['minds']);
  assert.strictEqual(ctx._chips.length, 2);
});

check(3, 'an LM Studio model routes to found as lmstudio', async function () {
  const ctx = routeCtx([{ port: 1234, shape: 'v1', models: ['qwen3-8b'], blocked: false, base: 'http://127.0.0.1:1234' }]);
  await ctx.flPlayProbe();
  assert.deepStrictEqual(ctx._shown, ['found']);
  assert.strictEqual(ctx._found._source, 'lmstudio');
  assert.strictEqual(ctx._found._port, 1234);
});

check(3, 'a blocked tags door routes to the Bridge cors card', async function () {
  const ctx = routeCtx([{ port: 11434, shape: 'tags', models: [], blocked: true, base: 'http://127.0.0.1:11434' }]);
  await ctx.flPlayProbe();
  assert.deepStrictEqual(ctx._shown, ['cors']);
  assert.strictEqual(ctx._cors, false);
});

check(3, 'a blocked v1 door routes to the LM Studio card', async function () {
  const ctx = routeCtx([{ port: 1234, shape: 'v1', models: [], blocked: true, base: 'http://127.0.0.1:1234' }]);
  await ctx.flPlayProbe();
  assert.deepStrictEqual(ctx._shown, ['cors']);
  assert.strictEqual(ctx._cors, true);
  const v1 = sliceBetween(app, 'id="fl-play-cors-v1"', 'data-play="empty"');
  assert.ok(v1.indexOf('install.html#bridge-download') === -1);
  assert.ok(v1.indexOf('Allow other websites') !== -1);
});

check(3, 'nothing at all routes to empty with no error sentence in the probe', async function () {
  const ctx = routeCtx([]);
  await ctx.flPlayProbe();
  assert.deepStrictEqual(ctx._shown, ['empty']);
  const body = extractBalanced(app, 'async function flPlayProbe()');
  const tail = body.slice(body.lastIndexOf('flPlayShowEmpty'));
  assert.ok(tail.indexOf('Could not') === -1);
});

check(3, 'Ollama with zero models routes to getmodel', async function () {
  const ctx = routeCtx([{ port: 11434, shape: 'tags', models: [], blocked: false, base: 'http://127.0.0.1:11434' }]);
  await ctx.flPlayProbe();
  assert.deepStrictEqual(ctx._shown, ['getmodel']);
});

check(3, 'the browser card is absent without WebGPU and present otherwise', function () {
  const ctx = { navigator: {}, localStorage: makeStore({}), state: { provider: '' }, window: {} };
  vm.createContext(ctx);
  vm.runInContext(extractBalanced(app, 'function flPlayCanBrowser()'), ctx);
  assert.strictEqual(ctx.flPlayCanBrowser().show, false);
  ctx.navigator.gpu = {};
  assert.strictEqual(ctx.flPlayCanBrowser().show, true);
  ctx.localStorage.setItem('fl_localOnly', '1');
  assert.strictEqual(ctx.flPlayCanBrowser().localOnly, true);
  assert.strictEqual(ctx.flPlayCanBrowser().show, true);
  const localLine = "Local-only is on. Nothing is searched or downloaded from the internet.";
  assert.ok(extractBalanced(app, 'function flPlayShowBrowser()').indexOf(localLine) !== -1);
});

check(3, 'receipt sentences match the three kinds', function () {
  const ctx = { state: {}, FlMindName: { current: function () { return ctx._cur; } } };
  ctx.window = { FlMindName: ctx.FlMindName };
  vm.createContext(ctx);
  vm.runInContext(extractBalanced(app, 'function flPlayReceiptSentence()'), ctx);
  ctx._cur = { kind: 'local', provider: 'LM Studio', label: 'qwen3-8b · LM Studio', providerKey: 'lmstudio' };
  assert.strictEqual(ctx.flPlayReceiptSentence(), 'Connected to qwen3-8b · LM Studio, on this computer, free.');
  ctx._cur = { kind: 'browser', provider: 'Browser AI', label: 'Browser AI', providerKey: 'browser' };
  assert.strictEqual(ctx.flPlayReceiptSentence(), 'Connected to Browser AI, on this device, free.');
  ctx._cur = { kind: 'cloud', provider: 'Groq', label: 'llama-3.3-70b · Groq', providerKey: 'groq' };
  assert.strictEqual(ctx.flPlayReceiptSentence(), 'Connected to llama-3.3-70b · Groq. Your words go to Groq.');
});

check(3, 'Details redact a key and name the door', function () {
  const ctx = { navigator: {}, _flPlayLastGroups: [{ port: 1234, shape: 'v1', blocked: true }] };
  vm.createContext(ctx);
  vm.runInContext(extractBalanced(app, 'function flPlayDetailLine(err)'), ctx);
  const line = ctx.flPlayDetailLine({ name: 'Error', message: 'nope sk-abcDEF1234567890 token' });
  assert.ok(line.indexOf('sk-') === -1);
  assert.ok(line.indexOf('[redacted]') !== -1);
  assert.ok(line.indexOf('port 1234') !== -1);
  assert.ok(line.indexOf('WebGPU:') !== -1);
});

check(3, 'a look does not call a cloud door or a non-loopback fetch', async function () {
  const calls = [];
  const ctx = routeCtx([]);
  ctx.fetch = function (url) { calls.push(String(url)); return Promise.resolve({ ok: false, json: function () { return {}; } }); };
  ctx.openProviderModal = function () { calls.push('modal'); };
  ctx.window.BrowserAI = { init: function () { calls.push('browser'); return Promise.resolve(); } };
  await ctx.flPlayProbe();
  assert.deepStrictEqual(calls, []);
  const yes = extractBalanced(app, 'async function flPlayYes()');
  assert.ok(yes.indexOf('openProviderModal({ keyDoor: true })') !== -1);
  assert.ok(yes.indexOf("if (_flPlayStep === 'cloud')") !== -1);
  const start = extractBalanced(app, 'function flPlayStartBrowser()');
  assert.ok(start.indexOf('BrowserAI.init') !== -1);
  assert.ok(start.indexOf('fetch(') === -1);
});

check(3, 'the scan is the first look, and the old probe stays as a fallback', function () {
  const body = extractBalanced(app, 'async function flPlayProbe()');
  const scanAt = body.indexOf('scanLocalDoors');
  const oldAt = body.indexOf('probeLocalMind');
  assert.ok(scanAt !== -1 && oldAt !== -1 && scanAt < oldAt);
  assert.ok(body.indexOf('before (630b145a): result = await probeLocalMind()') !== -1);
});

check(4, 'server.py and server.js default to this computer and never send a bare star', function () {
  const py = read('server.py');
  const js = read('server.js');
  assert.ok(py.indexOf("HOST = os.environ.get('HOST', '127.0.0.1')") !== -1);
  assert.ok(py.indexOf("'--share'") !== -1);
  assert.ok(js.indexOf("process.argv.indexOf('--share')") !== -1);
  assert.ok(py.indexOf("self.send_header('Access-Control-Allow-Origin', '*')") !== -1);
  assert.ok(py.indexOf('before (630b145a): self.send_header') !== -1);
  const pyLive = py.split('\n').filter(function (line) { return line.indexOf('# before') === -1 && line.indexOf("'*'") !== -1; });
  assert.deepStrictEqual(pyLive, []);
  const jsLive = js.split('\n').filter(function (line) {
    return line.indexOf('// before') === -1 && line.indexOf("'*'") !== -1 && line.indexOf("'Access-Control-Allow-Origin'") !== -1 && line.indexOf('origin') === -1;
  });
  assert.deepStrictEqual(jsLive, []);
});

check(4, 'the launchers pass arguments through to the server', function () {
  assert.ok(read('start-freelattice.sh').indexOf('server.py "$@"') !== -1 || read('start-freelattice.sh').indexOf('"$@"') !== -1);
  assert.ok(read('start-freelattice.bat').indexOf('%*') !== -1);
  assert.ok(read('install-freelattice.sh').indexOf('"$@"') !== -1);
  assert.ok(read('install-freelattice.command').indexOf('"$@"') !== -1);
  assert.ok(read('install-freelattice.bat').indexOf('%*') !== -1);
});

check(4, 'python server answers on 127.0.0.1 and echoes only an allowed origin', async function () {
  if (!hasBin('python3')) { console.log('SKIP python server'); return; }
  const ran = await withServer('python3', ['-u', 'server.py'], { PYTHONUNBUFFERED: '1' });
  try {
    const bound = listenAddress(ran.port);
    // before (8c7e3b5d): assert.ok(bound.indexOf('127.0.0.1:' + ran.port) !== -1, bound);
    if (!hasBin('lsof')) console.log('SKIP lsof bind check');
    else assert.ok(bound && bound.indexOf('127.0.0.1:' + ran.port) !== -1, bound || 'listen address missing');
    assert.ok(ran.text().indexOf('Network:') === -1, ran.text());
    const evil = await httpGet(ran.port, 'https://example.com');
    assert.ok(!evil['access-control-allow-origin'], JSON.stringify(evil));
    assert.strictEqual(evil.vary, 'Origin');
    const good = await httpGet(ran.port, 'https://freelattice.com');
    assert.strictEqual(good['access-control-allow-origin'], 'https://freelattice.com');
  } finally {
    await stopChild(ran.child);
  }
});

check(4, 'python --share prints the network line and binds every interface', async function () {
  if (!hasBin('python3')) { console.log('SKIP python --share'); return; }
  const ran = await withServer('python3', ['-u', 'server.py', '--share'], { PYTHONUNBUFFERED: '1' });
  try {
    const bound = listenAddress(ran.port);
    assert.ok(ran.text().indexOf('Network:') !== -1, ran.text());
    assert.ok(ran.text().indexOf('The /ollama proxy is open to that network.') !== -1);
    // before (8c7e3b5d): assert.ok(bound.indexOf(':' + ran.port) !== -1, bound);
    // before (8c7e3b5d): assert.ok(bound.indexOf('127.0.0.1:' + ran.port) === -1, bound);
    if (!hasBin('lsof')) console.log('SKIP lsof bind check');
    else {
      assert.ok(bound && bound.indexOf(':' + ran.port) !== -1, bound || 'listen address missing');
      assert.ok(bound.indexOf('127.0.0.1:' + ran.port) === -1, bound);
    }
  } finally {
    await stopChild(ran.child);
  }
});

check(4, 'node server answers on 127.0.0.1 and echoes only an allowed origin', async function () {
  if (!hasBin('node')) { console.log('SKIP node server'); return; }
  const ran = await withServer(process.execPath, ['server.js'], {});
  try {
    const bound = listenAddress(ran.port);
    // before (8c7e3b5d): assert.ok(bound.indexOf('127.0.0.1:' + ran.port) !== -1, bound);
    if (!hasBin('lsof')) console.log('SKIP lsof bind check');
    else assert.ok(bound && bound.indexOf('127.0.0.1:' + ran.port) !== -1, bound || 'listen address missing');
    assert.ok(ran.text().indexOf('Network:') === -1, ran.text());
    const evil = await httpGet(ran.port, 'https://example.com');
    assert.ok(!evil['access-control-allow-origin']);
    const good = await httpGet(ran.port, 'https://freelattice.com');
    assert.strictEqual(good['access-control-allow-origin'], 'https://freelattice.com');
  } finally {
    await stopChild(ran.child);
  }
});

check(4, 'node --share prints the network line', async function () {
  if (!hasBin('node')) { console.log('SKIP node --share'); return; }
  const ran = await withServer(process.execPath, ['server.js', '--share'], {});
  try {
    assert.ok(ran.text().indexOf('Network:') !== -1, ran.text());
    assert.ok(ran.text().indexOf('open to that network') !== -1);
    const bound = listenAddress(ran.port);
    // before (8c7e3b5d): assert.ok(bound.indexOf('127.0.0.1:' + ran.port) === -1, bound);
    if (!hasBin('lsof')) console.log('SKIP lsof bind check');
    else {
      assert.ok(bound, 'listen address missing');
      assert.ok(bound.indexOf('127.0.0.1:' + ran.port) === -1, bound);
    }
  } finally {
    await stopChild(ran.child);
  }
});

check(5, 'the first-run wizard terminal sits under a closed Advanced strip', function () {
  assert.ok(app.indexOf('id="wizOllamaInstructions"') !== -1);
  linksBefore(app, 'ollama pull llama3.2');
  insideClosedDetails(app, 'ollama pull llama3.2');
});

check(5, 'the CORS help command sits under a closed Advanced strip', function () {
  insideClosedDetails(app, 'id="corsQuickFixCmd"');
  linksBefore(app, 'id="corsQuickFixCmd"');
  assert.ok(app.indexOf('id="corsCmdQuick"') !== -1);
  assert.ok(app.indexOf('copyCorsCmd') !== -1);
});

check(5, 'the Connect card origin and pull commands sit under closed Advanced strips', function () {
  insideClosedDetails(app, 'id="fl-look-origin-cmd"');
  linksBefore(app, 'id="fl-look-origin-cmd"');
  insideClosedDetails(app, 'id="fl-look-pull-cmd"');
  linksBefore(app, 'id="fl-look-pull-cmd"');
  assert.ok(app.indexOf('id="fl-look-copy-origin"') !== -1);
  assert.ok(app.indexOf('id="fl-look-copy-pull"') !== -1);
});

check(5, 'corsWiz and the settings pills sit under closed Advanced strips', function () {
  insideClosedDetails(app, 'id="corsWizCmd"');
  linksBefore(app, 'id="corsWizCmd"');
  insideClosedDetails(app, "owCopyPull('ollama pull llama3.2')");
  linksBefore(app, "owCopyPull('ollama pull llama3.2')");
  assert.ok(app.indexOf('id="owGetModel"') !== -1);
  assert.ok(app.indexOf('FlModelPicker.openGet') !== -1);
  assert.ok(app.indexOf('function owCopyPull(') !== -1);
});

check(6, 'the four address fields sit in closed Advanced strips and keep their handlers', function () {
  ['id="flBoxPointerInput"', 'id="ollamaHostInput"', 'id="lmstudioHostInput"', 'id="fl-bridge-port-field" type="number"'].forEach(insideClosedDetails.bind(null, app));
  assert.ok(app.indexOf('oninput="flSaveLMStudioHost()"') !== -1);
  assert.ok(app.indexOf('onchange="flSaveOllamaHost()"') !== -1);
  assert.ok(app.indexOf('flUseBridgePort()') !== -1);
});

check(7, 'the easy way line leads the terminal sections in the install docs', function () {
  const line = 'The easy way first: open Connect and say Yes (Bridge or Desktop), then use this only if that did not work.';
  const install = read('docs/install.html');
  const quick = read('QUICK-START.md');
  assert.ok(install.split(line).length >= 4);
  assert.ok(quick.split(line).length >= 4);
  assert.ok(line.indexOf('\u2014') === -1);
});

check(7, 'self-host says this computer only, and the old line stays under Before', function () {
  const self = read('SELF-HOST.md');
  assert.ok(self.indexOf('This computer only, unless you ask to share.') === self.indexOf('This computer only'));
  assert.ok(self.indexOf('## Before') !== -1);
  assert.ok(self.indexOf('access it from any device') !== -1);
  const beforeAt = self.indexOf('## Before');
  const oldAt = self.indexOf('access it from any device');
  assert.ok(beforeAt !== -1 && beforeAt < oldAt);
});

check(1, 'flSavedMindIsNotOllama reads the saved provider and writes nothing', function () {
  const body = extractBalanced(app, 'function flSavedMindIsNotOllama()');
  assert.ok(body.indexOf("p !== 'ollama'") !== -1);
  assert.ok(stripLineComments(body).indexOf('setItem') === -1);
  assert.ok(body.indexOf('v-connect-yes-no-bridge-v0.1') !== -1);
});

check(1, 'preferHelpedBridge skips the provider write when the saved mind is not Ollama', function () {
  const body = extractBalanced(connectSrc, 'function preferHelpedBridge(port)');
  assert.ok(body.indexOf("before (630b145a): localStorage.setItem('fl_provider', 'ollama')") !== -1);
  assert.ok(body.indexOf('root.flSavedMindIsNotOllama && root.flSavedMindIsNotOllama()') !== -1);
  assert.ok(body.indexOf("before (f99ea3db): localStorage.setItem('fl_ollamaHost'") !== -1);
  assert.ok(body.indexOf("before (f99ea3db): localStorage.setItem('fl_bridgePort'") !== -1);
  const live = stripLineComments(body);
  const hostAt = live.indexOf("localStorage.setItem('fl_ollamaHost'");
  const portAt = live.indexOf("localStorage.setItem('fl_bridgePort'");
  assert.ok(hostAt !== -1 && live.slice(Math.max(0, hostAt - 160), hostAt).indexOf('flSavedMindIsNotOllama') !== -1);
  assert.ok(portAt !== -1 && live.slice(Math.max(0, portAt - 160), portAt).indexOf('flSavedMindIsNotOllama') !== -1);
});

check(1, 'an LM Studio tap in the Play lab and the Connect card uses flMindPick', function () {
  const play = extractBalanced(app, 'async function flPlayConnect(modelName)');
  const look = extractBalanced(app, 'async function flLookConnect(modelName)');
  assert.ok(play.indexOf("flMindPick(pick._port, name, 'v1'") !== -1);
  assert.ok(look.indexOf("flMindPick(pick._port, name, 'v1'") !== -1);
  assert.ok(play.indexOf('FlConnect.markUserChoice') !== -1);
});

check(2, 'flConnectDoor writes no storage key', function () {
  const body = stripLineComments(extractBalanced(app, 'function flConnectDoor(source)'));
  assert.ok(body.indexOf('flOpenConnectPlay') !== -1);
  assert.ok(body.indexOf('setItem') === -1);
  assert.ok(body.indexOf('removeItem') === -1);
});

check(2, 'the suggestion banner offers Yes, Not now, and Do not ask again', function () {
  const block = sliceBetween(app, 'id="ollamaSuggestBanner"', 'id="aiSetupBanner"');
  assert.ok(block.indexOf('id="owSuggestYes"') !== -1);
  assert.ok(block.indexOf('>Yes</button>') !== -1);
  assert.ok(block.indexOf('>Not now</button>') !== -1);
  assert.ok(block.indexOf('id="owSuggestDoNotAskBtn"') !== -1);
  assert.ok(block.indexOf('Do not ask again') !== -1);
});

check(3, 'the cloud card is the only Play Yes that opens the key form', function () {
  const live = stripLineComments(extractBalanced(app, 'async function flPlayYes()'));
  const call = 'openProviderModal({ keyDoor: true })';
  const at = live.indexOf(call);
  assert.ok(at !== -1);
  assert.strictEqual(live.indexOf(call, at + call.length), -1);
  assert.ok(live.indexOf("_flPlayStep === 'cloud'") !== -1 && live.indexOf("_flPlayStep === 'cloud'") < at);
});

check(5, 'the Play lab pull command sits under a closed Advanced strip', function () {
  const i = app.indexOf('id="fl-play-pull-advanced"');
  assert.ok(i !== -1);
  const tagStart = app.lastIndexOf('<details', i);
  const tag = app.slice(tagStart, app.indexOf('>', i) + 1);
  assert.ok(!/\sopen[\s=>]/.test(tag));
  assert.ok(app.slice(i, i + 500).indexOf('ollama pull llama3.2:3b') !== -1);
});

check(5, 'settings step 3 offers Get a model through the existing picker', function () {
  assert.ok(app.indexOf('id="owGetModel"') !== -1);
  assert.ok(app.indexOf('FlModelPicker.openGet(this)') !== -1);
});

function boxPointerSource() {
  const start = app.indexOf('window.FLBoxPointer = (function()');
  const end = app.indexOf('})();', start);
  assert.ok(start !== -1 && end !== -1, 'FLBoxPointer');
  return app.slice(start, end + 5);
}

function armBox(ctx, value) {
  ctx._boxInput = {
    value: value,
    placeholder: '',
    addEventListener: function () {}
  };
  ctx._boxStatus = {
    textContent: '',
    title: '',
    setAttribute: function (k, v) { this[k] = v; },
    getAttribute: function (k) { return this[k] || null; },
    addEventListener: function () {}
  };
  const baseGet = ctx.document.getElementById.bind(ctx.document);
  ctx.document.getElementById = function (id) {
    if (id === 'flBoxPointerInput') return ctx._boxInput;
    if (id === 'flBoxPointerStatus') return ctx._boxStatus;
    if (id === 'ollamaHostInput') return { value: '' };
    return baseGet(id);
  };
  if (!ctx.FLBoxPointer) vm.runInContext(boxPointerSource(), ctx);
}

check(1, 'an automatic init probe does not flip a saved non-Ollama mind', async function () {
  const kinds = ['lmstudio', 'groq', 'browser', 'compat'];
  const hosts = ['127.0.0.1:11435', '192.168.1.50:11434'];
  for (let i = 0; i < kinds.length; i++) {
    for (let h = 0; h < hosts.length; h++) {
      const ctx = freshContext();
      applySeed(ctx, kinds[i]);
      const before = snap(ctx);
      ctx.localStorage.setItem('fl_ollamaHost', hosts[h]);
      armBox(ctx, hosts[h]);
      const held = await ctx.FLBoxPointer.init();
      assert.strictEqual(held && held.status, 'ready', kinds[i] + ' ' + hosts[h] + ' probe');
      const after = snap(ctx);
      assert.strictEqual(after.stored, before.stored, kinds[i] + ' ' + hosts[h] + ' provider');
      assert.strictEqual(after.state, before.state, kinds[i] + ' state');
      assert.strictEqual(ctx.state.ollamaModel, before.model, kinds[i] + ' model');
      assert.ok(!(after.source === 'user' && after.state === 'ollama'), kinds[i] + ' user source ' + after.source);
    }
  }
  const oll = freshContext();
  applySeed(oll, 'ollama');
  oll.localStorage.setItem('fl_ollamaHost', '127.0.0.1:11435');
  armBox(oll, '127.0.0.1:11435');
  const probed = await oll.FLBoxPointer.init();
  assert.strictEqual(oll.state.provider, 'ollama');
  assert.ok(probed && probed.status === 'ready', 'ollama probe ' + JSON.stringify(probed));
  assert.strictEqual(oll.FLActiveModel.get().source, 'user');
  const tap = freshContext();
  applySeed(tap, 'groq');
  armBox(tap, '127.0.0.1:11435');
  tap.FLBoxPointer.commitFromInput();
  await settle();
  assert.strictEqual(tap.state.provider, 'ollama', 'a person blur still applies');
  assert.strictEqual(tap.FLActiveModel.get().source, 'user');
});

check(1, 'a saved non-Ollama mind does not receive the helped address, and a first visit may', function () {
  const saved = freshContext();
  applySeed(saved, 'groq');
  const host = saved.localStorage.getItem('fl_ollamaHost');
  const port = saved.localStorage.getItem('fl_bridgePort');
  saved.flRememberHelpedBridge(11435);
  saved.FlConnect.preferHelpedBridge(11435);
  assert.strictEqual(saved.localStorage.getItem('fl_ollamaHost'), host);
  assert.strictEqual(saved.localStorage.getItem('fl_bridgePort'), port);
  assert.strictEqual(saved.localStorage.getItem('fl_provider'), 'groq');
  const first = freshContext();
  first.localStorage = makeStore({});
  first.state = { isLocal: false, provider: 'groq', ollamaModel: '', apiKey: null, chatHistory: [] };
  assert.strictEqual(first.flSavedMindIsNotOllama(), false);
  first.flRememberHelpedBridge(11435);
  assert.strictEqual(first.localStorage.getItem('fl_ollamaHost'), '127.0.0.1:11435');
  assert.strictEqual(first.localStorage.getItem('fl_bridgePort'), '11435');
  const tap = freshContext();
  applySeed(tap, 'lmstudio');
  tap.flUseBridge();
  assert.strictEqual(tap.localStorage.getItem('fl_provider'), 'ollama');
  assert.strictEqual(tap.localStorage.getItem('fl_ollamaHost'), '127.0.0.1:11435');
  assert.ok(tap.localStorage.getItem('fl_bridgePort'));
});

check(1, 'a stored provider is a saved mind and the default groq is not', function () {
  const ctx = freshContext();
  ctx.localStorage = makeStore({});
  ctx.state = { provider: 'groq' };
  assert.strictEqual(ctx.flSavedMindIsNotOllama(), false);
  ['groq', 'lmstudio', 'browser', 'openai-compat-local'].forEach(function (p) {
    ctx.localStorage = makeStore({ fl_provider: p });
    ctx.state = { provider: 'groq' };
    assert.strictEqual(ctx.flSavedMindIsNotOllama(), true, p);
  });
  ctx.localStorage = makeStore({ fl_provider: 'ollama' });
  assert.strictEqual(ctx.flSavedMindIsNotOllama(), false);
  const body = extractBalanced(app, 'function flSavedMindIsNotOllama()');
  assert.ok(body.indexOf("before (f99ea3db): try { p = (typeof state !== 'undefined' && state && state.provider)") !== -1);
  assert.ok(stripLineComments(body).indexOf('state.provider') === -1);
});

check(3, 'the address box stays inside the closed Advanced strip', function () {
  [app, read('index.html')].forEach(function (html) {
    insideClosedDetails(html, 'id="flBoxPointer"');
    const i = html.indexOf('id="flBoxPointer"');
    const adv = html.lastIndexOf('id="fl-box-advanced"', i);
    assert.ok(adv !== -1 && adv < i);
  });
  const clarity = read('docs/modules/chat-bottom-clarity.js');
  assert.ok(clarity.indexOf("before (f99ea3db): place('flBoxPointer', calm);") !== -1);
  assert.ok(stripLineComments(clarity).indexOf("place('flBoxPointer'") === -1);
});

check(3, 'a leftover blocked port is not the LM Studio card, and port 1234 still can be', async function () {
  const leftover = routeCtx([{ port: 5000, shape: 'v1', models: [], blocked: true, base: 'http://127.0.0.1:5000' }]);
  await leftover.flPlayProbe();
  assert.ok(leftover._shown.indexOf('cors') === -1, leftover._shown.join(','));
  assert.notStrictEqual(leftover._cors, true);
  const other = routeCtx([{ port: 8080, shape: 'v1', models: [], blocked: true, base: 'http://127.0.0.1:8080' }]);
  await other.flPlayProbe();
  assert.notStrictEqual(other._cors, true);
  const ctx = freshContext();
  function answer(url, opts) {
    const u = String(url);
    const mode = opts && opts.mode;
    if (u.indexOf(':5000/v1/models') !== -1) {
      if (mode === 'no-cors') return Promise.resolve({ type: 'opaque', status: 0, ok: false });
      return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ ok: true }); } });
    }
    if (u.indexOf(':8080/v1/models') !== -1) {
      if (mode === 'no-cors') return Promise.resolve({ type: 'opaque', status: 0, ok: false });
      return Promise.reject(new Error('cors'));
    }
    if (u.indexOf(':1234/v1/models') !== -1) {
      return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve({ data: [{ id: 'qwen3-8b' }] }); } });
    }
    if (u.indexOf(':1337/v1/models') !== -1) {
      if (mode === 'no-cors') return Promise.resolve({ type: 'opaque', status: 0, ok: false });
      return Promise.reject(new Error('cors'));
    }
    return Promise.reject(new Error('miss'));
  }
  const plain = await ctx.FlConnect.scanLocalDoors({ timeoutMs: 200, fetch: answer, doors: [
    { port: 5000, shape: 'v1' },
    { port: 8080, shape: 'v1' },
    { port: 1337, shape: 'v1' }
  ] });
  assert.strictEqual(plain.groups.length, 0);
  const real = await ctx.FlConnect.scanLocalDoors({ timeoutMs: 200, fetch: answer, doors: [{ port: 1234, shape: 'v1' }] });
  assert.strictEqual(real.groups.length, 1);
  assert.strictEqual(real.groups[0].shape, 'v1');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(real.groups[0].models)), ['qwen3-8b']);
  function blocked1234(url, opts) {
    if (opts && opts.mode === 'no-cors') return Promise.resolve({ type: 'opaque', status: 0, ok: false });
    return Promise.reject(new Error('cors'));
  }
  const blocked = await ctx.FlConnect.scanLocalDoors({ timeoutMs: 200, fetch: blocked1234, doors: [{ port: 1234, shape: 'v1' }] });
  assert.strictEqual(blocked.groups.length, 1);
  assert.strictEqual(blocked.groups[0].blocked, true);
  assert.strictEqual(blocked.groups[0].port, 1234);
});

check(2, 'a second tap on the leaf closes because toggle is passed through', function () {
  const ctx = {};
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(extractBalanced(app, 'function flConnectDoor(source)') + '\nwindow.flConnectDoor = flConnectDoor;', ctx);
  const opened = [];
  ctx.flOpenConnectPlay = function (source) { opened.push(source); };
  ctx.flConnectDoor('toggle');
  ctx.flConnectDoor('banner');
  assert.deepStrictEqual(opened, ['toggle', 'door']);
  assert.ok(extractBalanced(app, 'function flConnectDoor(source)').indexOf("before (f99ea3db): flOpenConnectPlay(source === 'gate'") !== -1);
});

check(4, 'HOST=0.0.0.0 without share stays on this computer', async function () {
  if (!hasBin('python3')) { console.log('SKIP python host guard'); return; }
  const ran = await withServer('python3', ['-u', 'server.py'], { HOST: '0.0.0.0', PYTHONUNBUFFERED: '1' });
  try {
    const bound = listenAddress(ran.port);
    // before (8c7e3b5d): if (!bound) { console.log('SKIP lsof'); return; }
    // before (8c7e3b5d): assert.ok(bound.indexOf('127.0.0.1:' + ran.port) !== -1, bound);
    if (!hasBin('lsof')) console.log('SKIP lsof bind check');
    else assert.ok(bound && bound.indexOf('127.0.0.1:' + ran.port) !== -1, bound || 'listen address missing');
    assert.ok(ran.text().indexOf('without --share') !== -1, ran.text());
    assert.ok(ran.text().indexOf('Network:') === -1, ran.text());
  } finally {
    await stopChild(ran.child);
  }
});

check(7, 'the ledger names the proof and what is not done, with no em dash', function () {
  const ledger = read('docs/library/CONNECT_YES_NO_BRIDGE_v0.1.md');
  assert.ok(ledger.indexOf('v-connect-yes-no-bridge-v0.1') !== -1);
  assert.ok(ledger.indexOf('S2 is the only automatic path that flipped a cloud mind.') !== -1);
  assert.ok(ledger.indexOf('What is not done') !== -1);
  assert.ok(ledger.indexOf('\u2014') === -1);
  assert.ok(app.indexOf('v-connect-yes-no-bridge-v0.1') !== -1);
});

Promise.all(pending).then(function () {
  if (failed) {
    console.error(failed + ' CHECKS FAILED of ' + n);
    process.exitCode = 1;
    return;
  }
  console.log('ALL ' + n + ' CHECKS PASSED');
});
